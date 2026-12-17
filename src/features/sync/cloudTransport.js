import { doc, onSnapshot } from 'firebase/firestore';
import { auth, db } from '../../lib/firebase.js';
import { withTimeout } from './syncLogic.js';

export function createCloudTransport(uid, room) {
    const endpoint = '/api/sync?docId=' + encodeURIComponent(room);
    async function request({ known, body }, refresh = false) {
        const user = auth.currentUser;
        if (!user || user.uid !== uid) throw new Error('账号已切换');
        const token = await withTimeout(user.getIdToken(refresh), 7000, '登录凭证刷新超时');
        if (auth.currentUser?.uid !== uid) throw new Error('账号已切换');
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 12000);
        try {
            const response = await fetch(endpoint + (known == null ? '' : '&known=' + known), {
                method: body ? 'POST' : 'GET',
                cache: 'no-store', signal: controller.signal,
                headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
                body: body && JSON.stringify(body),
            });
            if ([401, 403].includes(response.status) && !refresh) return request({ known, body }, true);
            if (!response.ok) throw Object.assign(new Error('云端请求失败 ' + response.status), { status: response.status });
            const data = await response.json();
            if (!Number.isSafeInteger(data.version) || data.version < 0) throw new Error('云端版本无效');
            return data;
        } finally {
            clearTimeout(timer);
        }
    }
    return {
        pull: known => request({ known }),
        push: (base, update) => request({ body: { base, update } }),
        watch(onData, onUnavailable) {
            return onSnapshot(doc(db, 'users', uid, 'rooms', room), { includeMetadataChanges: true }, snap => {
                if (snap.metadata.hasPendingWrites) return;
                if (snap.metadata.fromCache) return onUnavailable(false);
                const data = snap.exists() ? snap.data() : { version: 0, state: null };
                // Writers from older API releases can leave an unrelated delta on a room.
                if (data.deltaVersion !== data.version || data.sessionId !== 'ember-sync') delete data.delta;
                onData(data);
            }, () => onUnavailable(true));
        }
    };
}
