import { useState, useEffect, useCallback, useRef } from 'react';
import { useAuth } from '../auth/AuthContext';
import { SyncEngine } from './SyncEngine';
import { createCloudTransport } from './cloudTransport';

export { useSyncedMap } from './hooks/useSyncedMap';
export { useSyncedProjects, useProjectMigration } from './hooks/useSyncedProjects';
export { useDataMigration } from './hooks/useDataMigration';
export { useSyncedCategories } from './hooks/useSyncedCategories';

export const useSyncStore = (docId) => {
    const uid = useAuth().user?.uid;
    const current = useRef(null);
    const [state, setState] = useState(null);

    useEffect(() => {
        const engine = new SyncEngine(docId, uid, uid ? createCloudTransport(uid, docId) : null);
        current.current = engine;
        const unsubscribe = engine.subscribe(snapshot => setState({ ...snapshot, doc: engine.doc }));
        return () => {
            unsubscribe();
            engine.destroy();
            current.current = null;
        };
    }, [docId, uid]);

    const update = useCallback((key, value) => current.current?.doc.getMap('data').set(key, value), []);
    const immediateSync = useCallback(() => current.current?.immediateSync(), []);
    const forceSync = useCallback(() => current.current?.forceSync(), []);
    const flushBeforeLogout = useCallback(ms => current.current?.flushBeforeLogout(ms), []);

    return { ...state, update, immediateSync, forceSync, flushBeforeLogout };
};
