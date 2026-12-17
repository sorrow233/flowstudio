import * as Y from 'yjs';
import { authenticateFlowDataRequest } from './_flowData/auth.js';
import { commitEncodedState, fetchFirestoreDoc, getStateMeta, loadBase64State } from './_flowData/firestoreRest.js';
import { base64ToUint8Array } from '../../src/features/sync/syncStateCodec.js';

const reply = (body, status = 200) => Response.json(body, {
    status, headers: { 'Cache-Control': 'private, no-store' }
});

// Firestore validates the caller's own ID token and applies the existing per-user rules.
// Use REST independently of the browser's Firestore watch stream.
export async function onRequest({ request, waitUntil }) {
    if (!['GET', 'POST'].includes(request.method)) return reply({}, 405);
    if (!/^Bearer /i.test(request.headers.get('Authorization') || '')) return reply({}, 401);
    try {
        const { userId, firestoreToken, docId } = await authenticateFlowDataRequest(request);
        if (!/^[\w-]{1,128}$/.test(userId) || docId !== 'flowstudio_v1') return reply({}, 400);
        const scope = { userId, token: firestoreToken, roomId: docId };
        const read = request.method === 'GET';
        const known = new URL(request.url).searchParams.get('known');
        const fields = read && known !== null ? ['version'] : [];
        let stateDoc = await fetchFirestoreDoc({ ...scope, fields });
        if (fields.length && String(getStateMeta(stateDoc).version) === known) {
            return reply({ version: Number(known), unchanged: true });
        }
        if (fields.length) stateDoc = await fetchFirestoreDoc(scope);
        const previousMeta = getStateMeta(stateDoc);
        const { version } = previousMeta;
        const input = read ? null : await request.json();
        if (!read && input?.base !== version) return reply({ version }, 409);
        const state = stateDoc ? await loadBase64State({ ...scope, stateDoc, verifyVersion: true }) : null;
        if (stateDoc && !state) return reply({}, 502);
        if (read) {
            // Classify full fallback reads only. Never log auth, IDs or user content.
            if (state && known === null && waitUntil) {
                waitUntil(Promise.resolve().then(() => {
                    try {
                        const copy = new Y.Doc();
                        Y.applyUpdate(copy, base64ToUint8Array(state));
                        if (copy.store.pendingDs || copy.store.pendingStructs) console.warn('sync:legacy-pending');
                        else console.info('sync:legacy-decodable');
                    } catch {
                        console.warn('sync:legacy-invalid');
                    }
                }));
            }
            return reply({ version, state });
        }
        if (!input.update || typeof input.update !== 'string' || input.update.length > 10000000) return reply({}, 400);

        // Rebuild from the authoritative state. A client never replaces a room with its cache.
        const room = new Y.Doc();
        if (state) Y.applyUpdate(room, base64ToUint8Array(state));
        Y.applyUpdate(room, base64ToUint8Array(input.update));
        if (room.store.pendingStructs || room.store.pendingDs) return reply({}, 409);
        const result = await commitEncodedState({
            ...scope, previousMeta, encodedState: Y.encodeStateAsUpdate(room),
            sessionId: 'ember-sync', delta: input.update
        });
        return reply({ version: result.version });
    } catch (error) {
        return reply({}, error.status || (error.code === 'chunk-mismatch' ? 409 : 502));
    }
}
