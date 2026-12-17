import React, { createContext, useContext } from 'react';
import { useSyncStore, useDataMigration, useProjectMigration } from './useSyncStore';
import { useAuth } from '../auth/AuthContext';
import { useLocalBackup } from './LocalBackupService';

const SyncContext = createContext(null);
const legacyArrays = ['inspiration', 'final_projects'];

function RoomProvider({ children, docId, signedIn }) {
    const store = useSyncStore(docId);
    const { doc, isReady } = store;
    useDataMigration(doc, signedIn, isReady);
    useLocalBackup(isReady ? doc : null);
    useProjectMigration(isReady ? doc : null, 'all_projects', legacyArrays);
    if (!doc) return <div role="status" className="p-6">正在打开本机数据…</div>;
    return <SyncContext.Provider value={store}>{children}</SyncContext.Provider>;
}

export function SyncProvider({ children, docId = 'flowstudio_v1' }) {
    const { user } = useAuth();
    // A new identity must never inherit a previous user's document or its delete set.
    return (
        <RoomProvider key={JSON.stringify([docId, user?.uid])} docId={docId} signedIn={!!user}>
            {children}
        </RoomProvider>
    );
}

export const useSync = () => {
    const context = useContext(SyncContext);
    if (!context) throw new Error('useSync must be used within a SyncProvider');
    return context;
};
