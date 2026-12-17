import * as Y from 'yjs';
import { hasGaps, pendingParts, compatiblePending } from './roomIntegrity.js';
import { syncFailure } from './syncErrors.js';
import { base64ToUint8Array, uint8ArrayToBase64 } from './syncStateCodec.js';

function parseSnapshot(state) {
    try {
        const room = new Y.Doc();
        const bytes = base64ToUint8Array(state);
        if (state && !bytes.length) throw new Error('空快照');
        if (bytes.length) Y.applyUpdate(room, bytes);
        return { room, bytes };
    } catch (error) {
        throw syncFailure('解码云端快照', error);
    }
}

export function decodeRoom(state) {
    return parseSnapshot(state).room;
}

// Keep a separate confirmed replica. A state vector alone cannot detect delete-only edits.
export class RoomReplica {
    constructor(local) {
        this.local = local;
        this.confirmed = null;
        this.version = null;
    }

    get incomplete() {
        return hasGaps(this.confirmed) || hasGaps(this.local);
    }

    get dirty() {
        return this.confirmed && !Y.equalSnapshots(Y.snapshot(this.local), Y.snapshot(this.confirmed));
    }

    accept({ version, state, delta, unchanged }) {
        if (!Number.isSafeInteger(version) || version < 0) throw new Error('云端版本无效');
        if (this.confirmed && version < this.version) return false;
        if (unchanged) {
            if (version !== this.version) throw new Error('需要重新拉取云端数据');
            return true;
        }
        let next;
        if (state || (version === 0 && state === null)) {
            const { room, bytes } = parseSnapshot(state);
            next = room;
            // Apply original bytes, including retained dependencies, once the snapshot decodes.
            if (bytes.length) Y.applyUpdate(this.local, bytes, 'remote');
        } else {
            if (!this.confirmed || !delta || version !== this.version + 1) throw new Error('需要读取完整分片');
            // Fast path for an adjacent version. Do not re-encode the entire room for one note.
            const update = base64ToUint8Array(delta);
            next = this.confirmed;
            try {
                const pending = pendingParts(next);
                Y.applyUpdate(next, update);
                if (!compatiblePending(pending, next)) throw new Error('增量缺少前序数据');
                Y.applyUpdate(this.local, update, 'remote');
            } catch (error) {
                this.confirmed = null;
                this.version = null;
                throw error;
            }
        }
        this.confirmed = next;
        this.version = version;
        return true;
    }

    pendingUpdate() {
        return uint8ArrayToBase64(Y.encodeStateAsUpdate(this.local, Y.encodeStateVector(this.confirmed)));
    }
}
