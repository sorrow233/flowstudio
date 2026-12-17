import { getStateChunkDocId, normalizeStateMeta, splitStateIntoChunks, STATE_ENCODING_CHUNKED,
    STATE_ENCODING_INLINE, uint8ArrayToBase64 } from './syncStateCodec.js';

const conflict = () => Object.assign(new Error('云端版本变化'), { status: 409 });

// Restore the pre-December protocol. The parent document is the version fence for all chunks.
export async function readFirestoreRoom(room, snapshot, read, known = null) {
    if (snapshot.metadata?.fromCache || snapshot.metadata?.hasPendingWrites) {
        throw new Error('尚未收到服务端快照');
    }
    if (!snapshot.exists()) return { version: 0, state: null };
    const data = snapshot.data();
    const version = data.version ?? 0;
    if (!Number.isSafeInteger(version) || version < 0) throw new Error('版本无效');
    if (known === version) return { version, unchanged: true };
    if (known != null && version === known + 1 && data.delta && data.deltaVersion === version) {
        return { version, delta: data.delta };
    }
    const { encoding, chunkCount } = normalizeStateMeta(data);
    if (encoding !== STATE_ENCODING_CHUNKED) {
        if (!data.state) throw new Error('云端快照为空');
        return { version, state: data.state };
    }
    if (!chunkCount || chunkCount > 64) throw conflict();
    const parts = await Promise.all(Array.from({ length: chunkCount }, async (_, index) => {
        const chunk = await read(getStateChunkDocId(room, index), index);
        const part = chunk.data();
        if (chunk.metadata?.fromCache || chunk.metadata?.hasPendingWrites ||
            !part?.value || part.version !== version || part.index !== index) throw conflict();
        return part.value;
    }));
    return { version, state: parts.join('') };
}

export async function writeFirestoreRoom(transaction, ref, room, userId, base, bytes, timestamp, delta = null) {
    const parent = ref(room);
    const snapshot = await transaction.get(parent);
    const data = snapshot.data() || {};
    // A changed base needs a fresh merge before retrying. Never overwrite a concurrent edit.
    if ((data.version ?? 0) !== base) throw conflict();
    const version = base + 1;
    const state = uint8ArrayToBase64(bytes);
    if (!state) throw new Error('无法编码空文档');
    const chunks = splitStateIntoChunks(state);
    const count = chunks.length > 1 ? chunks.length : 0;
    transaction.set(parent, {
        ...(count ? {} : { state }),
        ...(count && delta && delta.length <= 96000 ? { delta, deltaVersion: version } : {}),
        stateEncoding: count ? STATE_ENCODING_CHUNKED : STATE_ENCODING_INLINE,
        stateChunkCount: count, version, updatedAt: timestamp, userId,
    });
    for (let index = 0; index < count; index++) {
        transaction.set(ref(getStateChunkDocId(room, index)), {
            value: chunks[index], index, version, updatedAt: timestamp,
        });
    }
    const previous = normalizeStateMeta(data);
    if (previous.encoding === STATE_ENCODING_CHUNKED) {
        for (let index = count; index < previous.chunkCount; index++) {
            transaction.delete(ref(getStateChunkDocId(room, index)));
        }
    }
    return { version };
}
