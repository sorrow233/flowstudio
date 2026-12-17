import * as Y from 'yjs';
import { doc, getDocFromServer, onSnapshot, runTransaction, serverTimestamp } from 'firebase/firestore';
import { auth, db } from '../../lib/firebase.js';
import { readFirestoreRoom, writeFirestoreRoom } from './firestoreRoom.js';
import { authenticatedRequest } from './transferHttp.js';
import { syncFailure } from './syncErrors.js';
import { withTimeout } from './syncLogic.js';

export function createCloudTransport(uid, room) {
    const ref = id => doc(db, 'users', uid, 'rooms', id);
    const read = id => getDocFromServer(ref(id));
    const send = authenticatedRequest(auth, uid);
    let latest;
    let watching = true;

    async function pull(known) {
        try {
            const snapshot = latest && latest.data().version > (known ?? -1) ? latest : null;
            latest = null;
            const load = async () => readFirestoreRoom(room, snapshot || await read(room), read, known);
            return await withTimeout(load(), watching ? 4500 : 1400);
        } catch (error) {
            if (error.status === 409) {
                latest = null;
                throw error;
            }
            // Independent read-only fallback for devices on which the SDK reports offline.
            const url = '/api/sync?docId=' + encodeURIComponent(room) + (known == null ? '' : '&known=' + known);
            try {
                return await send(url);
            } catch (fallback) {
                if ([401, 403].includes(fallback.status)) return send(url, true);
                throw fallback.stage ? fallback : syncFailure('读取云端快照及备用通道', fallback);
            }
        }
    }

    return {
        pull,
        async push(base, _delta, local) {
            // Capture exactly the edits being acknowledged before the first await.
            const bytes = Y.encodeStateAsUpdate(local);
            try {
                return await runTransaction(db, transaction => {
                    if (auth.currentUser?.uid !== uid) throw new Error('账号已切换');
                    return writeFirestoreRoom(transaction, ref, room, uid, base, bytes, serverTimestamp());
                });
            } catch (error) {
                throw syncFailure('写入 Firestore', error);
            }
        },
        watch(onData, onUnavailable) {
            return onSnapshot(ref(room), { includeMetadataChanges: true }, snapshot => {
                if (snapshot.metadata.hasPendingWrites) return;
                if (snapshot.metadata.fromCache) {
                    watching = false;
                    latest = null;
                    return onUnavailable(false);
                }
                watching = true;
                const data = snapshot.exists() ? snapshot.data() : { version: 0, state: null };
                latest = data.stateChunkCount > 0 ? snapshot : null;
                // Always load the actual chunks from the version published by the writer.
                onData(latest ? { version: data.version } : data);
            }, () => {
                watching = false;
                latest = null;
                onUnavailable(true);
            });
        },
    };
}
