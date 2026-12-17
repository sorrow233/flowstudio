import * as Y from 'yjs';
import { IndexeddbPersistence } from 'y-indexeddb';
import { removeDefaultTemplateItems } from './defaultTemplateUtils.js';

export const storageName = (room, uid) => uid ? room + ':user:' + uid : room + ':guest';

// The old database was shared by every login. Read it without opening a write provider.
export async function readLegacyRoom(name) {
    const db = await new Promise((resolve, reject) => {
        const request = indexedDB.open(name);
        request.onupgradeneeded = () => request.transaction.abort();
        request.onerror = () => request.error?.name === 'AbortError' ? resolve(null) : reject(request.error);
        request.onsuccess = () => resolve(request.result);
    });
    if (!db) return null;
    try {
        const updates = await new Promise((resolve, reject) => {
            const request = db.transaction('updates').objectStore('updates').getAll();
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
        });
        const legacy = new Y.Doc();
        Y.transact(legacy, () => updates.forEach(bytes => Y.applyUpdate(legacy, bytes)));
        return legacy;
    } finally {
        db.close();
    }
}

export function sharesHistory(legacy, confirmed) {
    const clocks = Y.decodeStateVector(Y.encodeStateVector(confirmed));
    const previous = Y.decodeStateVector(Y.encodeStateVector(legacy));
    return [...previous.keys()].some(id => clocks.has(id));
}

export function safeLegacyUpdate(legacy, confirmed) {
    if (!legacy) return null;
    const clocks = Y.decodeStateVector(Y.encodeStateVector(confirmed));
    const previous = Y.decodeStateVector(Y.encodeStateVector(legacy));
    // Never bind an unrelated account's unscoped cache to the current user.
    if (!sharesHistory(legacy, confirmed)) return null;
    if (![...previous].some(([id, n]) => n > (clocks.get(id) || 0))) return null;

    const candidate = new Y.Doc();
    Y.applyUpdate(candidate, Y.encodeStateAsUpdate(confirmed));
    const update = Y.encodeStateAsUpdate(legacy, Y.encodeStateVector(confirmed));
    Y.applyUpdate(candidate, update);
    // Old logout cleared root arrays. Never forward those tombstones to the server.
    for (const key of ['all_projects', 'all_commands', 'command_categories', 'inspiration_categories']) {
        const ids = new Set(candidate.getArray(key).toJSON().map(item => item?.id));
        if (confirmed.getArray(key).toJSON().some(item => !ids.has(item?.id))) return null;
    }
    return update;
}

export function openLocalRoom(room, uid, doc) {
    const provider = new IndexeddbPersistence(storageName(room, uid), doc);
    return {
        provider,
        async load() {
            await provider.whenSynced;
            if (!uid) return null;
            removeDefaultTemplateItems(doc);
            if (await provider.get('legacyChecked')) return null;
            return readLegacyRoom(room).catch(error => {
                // Keep a corrupt legacy database untouched. It must not block fresh cloud reads.
                console.warn('Legacy cache unavailable', error);
                return null;
            });
        },
        async migrated() {
            await provider.set('legacyChecked', true);
        },
        close() { return provider.destroy(); }
    };
}
