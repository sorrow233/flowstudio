import React, { createContext, useContext, useState, useEffect } from 'react';
import { useSync } from '../features/sync/SyncContext';
import { useSyncedMap } from '../features/sync/useSyncStore';

const STORAGE_KEY = 'flow_settings_advanced';
const IMAGE_WEBP_COMPRESSION_STORAGE_KEY = 'flow_settings_image_webp_compression';

function cacheSetting(key, value) {
    try { localStorage.setItem(key, value); } catch { /* Settings still live in the document. */ }
}

const SettingsContext = createContext();

export const useSettings = () => {
    const context = useContext(SettingsContext);
    if (!context) {
        throw new Error('useSettings must be used within a SettingsProvider');
    }
    return context;
};

export const SettingsProvider = ({ children }) => {
    // Sync
    const { doc } = useSync();
    const { data: preferences, set } = useSyncedMap(doc, 'user_preferences');

    // Local state as fallback/optimistic
    const [localShow, setLocalShow] = useState(() => {
        try {
            const saved = localStorage.getItem(STORAGE_KEY);
            return saved ? JSON.parse(saved) : false;
        } catch {
            return false;
        }
    });
    const [localCompressImagesToWebp, setLocalCompressImagesToWebp] = useState(() => {
        try {
            const saved = localStorage.getItem(IMAGE_WEBP_COMPRESSION_STORAGE_KEY);
            return saved ? JSON.parse(saved) : true;
        } catch {
            return true;
        }
    });

    // Determine effective value: Sync takes precedence if available
    const showAdvancedFeatures = preferences?.showAdvancedFeatures ?? localShow;
    const compressImagesToWebp = preferences?.compressImagesToWebp ?? localCompressImagesToWebp;

    // Sync from cloud to local
    useEffect(() => {
        if (preferences?.showAdvancedFeatures !== undefined) {
            setLocalShow(preferences.showAdvancedFeatures);
            cacheSetting(STORAGE_KEY, JSON.stringify(preferences.showAdvancedFeatures));
        }
    }, [preferences?.showAdvancedFeatures]);

    useEffect(() => {
        if (preferences?.compressImagesToWebp !== undefined) {
            setLocalCompressImagesToWebp(preferences.compressImagesToWebp);
            cacheSetting(
                IMAGE_WEBP_COMPRESSION_STORAGE_KEY,
                JSON.stringify(preferences.compressImagesToWebp)
            );
        }
    }, [preferences?.compressImagesToWebp]);

    const toggleAdvancedFeatures = () => {
        const newValue = !showAdvancedFeatures;
        setLocalShow(newValue);
        cacheSetting(STORAGE_KEY, JSON.stringify(newValue));
        if (doc) {
            set('showAdvancedFeatures', newValue);
        }
    };

    const toggleCompressImagesToWebp = () => {
        const newValue = !compressImagesToWebp;
        setLocalCompressImagesToWebp(newValue);
        cacheSetting(IMAGE_WEBP_COMPRESSION_STORAGE_KEY, JSON.stringify(newValue));
        if (doc) {
            set('compressImagesToWebp', newValue);
        }
    };

    const value = {
        showAdvancedFeatures,
        toggleAdvancedFeatures,
        compressImagesToWebp,
        toggleCompressImagesToWebp,
    };

    return (
        <SettingsContext.Provider value={value}>
            {children}
        </SettingsContext.Provider>
    );
};

export default SettingsContext;
