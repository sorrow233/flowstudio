import { getStateChunkDocId } from '../../../src/features/sync/syncStateCodec.js';
import { getFirestoreDocUrl } from './firestoreRest.js';

// Forward one bounded Firestore document without parsing or rebuilding the user's Y.Doc.
export async function streamRoom({ userId, token, roomId }, part) {
    if (part !== 'head' && !/^(?:[0-9]|[1-5][0-9]|6[0-3])$/.test(part)) {
        return new Response(null, { status: 400 });
    }
    const id = part === 'head' ? roomId : getStateChunkDocId(roomId, Number(part));
    const response = await fetch(getFirestoreDocUrl(userId, id), {
        headers: { Authorization: 'Bearer ' + token }, redirect: 'error',
    });
    const headers = { 'Content-Type': 'application/json', 'Cache-Control': 'private, no-store' };
    if (response.status === 404 && part === 'head') return Response.json({ missing: true }, { headers });
    if (!response.ok) return new Response(null, { status: response.status === 404 ? 409 : response.status, headers });
    return new Response(response.body, { headers });
}
