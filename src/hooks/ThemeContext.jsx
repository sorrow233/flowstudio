import React, { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useSync } from '../features/sync/SyncContext';
import { useSyncedMap } from '../features/sync/useSyncStore';
import {
    LEGACY_THEME_KEYS,
    THEME_META_COLORS,
    THEME_MODE_STORAGE_KEY,
    getNextThemeMode,
    normalizeThemeMode,
    readStoredThemeMode,
    resolveSyncedThemeMode,
    resolveTheme,
} from './themeUtils';

const ThemeContext = createContext(null);

const getSystemTheme = () => {
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
        return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    }
    return 'light';
};

const persistLocalThemeMode = (mode) => {
    if (typeof window === 'undefined') return;
    try {
        window.localStorage.setItem(THEME_MODE_STORAGE_KEY, mode);
        for (const legacyKey of LEGACY_THEME_KEYS) {
            window.localStorage.removeItem(legacyKey);
        }
    } catch {
        // Ignore storage quota or private-mode restrictions
    }
};

export function useTheme() {
    const context = useContext(ThemeContext);
    if (!context) {
        throw new Error('useTheme must be used within a ThemeProvider');
    }
    return context;
}

function ThemeProviderInner({ children }) {
    const { doc, immediateSync } = useSync();
    const { data: preferences } = useSyncedMap(doc, 'user_preferences');

    const [themeMode, setThemeModeState] = useState(() => {
        try { return readStoredThemeMode(window.localStorage); } catch { return 'system'; }
    });
    const [systemTheme, setSystemTheme] = useState(() => getSystemTheme());

    const resolvedTheme = resolveTheme(themeMode, systemTheme);
    const pendingCloudModeRef = useRef(null);

    const writeCloudThemeMode = useCallback((targetDoc, mode) => {
        if (!targetDoc) return false;
        targetDoc.transact(() => {
            const map = targetDoc.getMap('user_preferences');
            map.set('themeMode', mode);
            map.delete('themeOverride');
            map.delete('themeManualUntil');
            map.delete('theme');
        });
        immediateSync?.();
        return true;
    }, [immediateSync]);

    // Flush any user-initiated theme change triggered before Y.Doc became ready
    useEffect(() => {
        if (!doc || pendingCloudModeRef.current === null) return;
        const queuedMode = pendingCloudModeRef.current;
        pendingCloudModeRef.current = null;
        writeCloudThemeMode(doc, queuedMode);
    }, [doc, writeCloudThemeMode]);

    // Sync Cloud -> Local strictly on preferences?.themeMode (never auto-write on mount)
    useEffect(() => {
        const syncedMode = resolveSyncedThemeMode(preferences);
        if (!syncedMode || pendingCloudModeRef.current !== null) return;

        setThemeModeState((prev) => (prev === syncedMode ? prev : syncedMode));
        persistLocalThemeMode(syncedMode);
    }, [preferences?.themeMode]);

    // Synchronously apply class, data attribute, color-scheme, and Safari theme-color meta
    useLayoutEffect(() => {
        if (typeof document === 'undefined') return;
        const root = document.documentElement;
        root.classList.remove('light', 'dark');
        root.classList.add(resolvedTheme);
        root.dataset.themeMode = themeMode;
        root.style.colorScheme = resolvedTheme;

        const themeMeta = document.getElementById('theme-color-meta')
            || document.querySelector('meta[name="theme-color"]');
        if (themeMeta) {
            themeMeta.setAttribute('content', THEME_META_COLORS[resolvedTheme] || THEME_META_COLORS.light);
        }
    }, [resolvedTheme, themeMode]);

    // Listen to OS day/night changes, foreground resume, and same-browser cross-tab updates
    useEffect(() => {
        if (typeof window === 'undefined') return undefined;

        const syncSystemTheme = () => {
            const nextSystem = getSystemTheme();
            setSystemTheme((prev) => (prev === nextSystem ? prev : nextSystem));
        };

        const mediaQuery = typeof window.matchMedia === 'function'
            ? window.matchMedia('(prefers-color-scheme: dark)')
            : null;

        const handleMediaChange = (event) => {
            const nextSystem = event.matches ? 'dark' : 'light';
            setSystemTheme((prev) => (prev === nextSystem ? prev : nextSystem));
        };

        const handleVisibilityChange = () => {
            if (document.visibilityState === 'visible') {
                syncSystemTheme();
            }
        };

        const handleStorageChange = (event) => {
            if (event.key !== THEME_MODE_STORAGE_KEY) return;
            const nextMode = normalizeThemeMode(event.newValue);
            if (nextMode) {
                setThemeModeState((prev) => (prev === nextMode ? prev : nextMode));
            }
        };

        if (mediaQuery) {
            if (typeof mediaQuery.addEventListener === 'function') {
                mediaQuery.addEventListener('change', handleMediaChange);
            } else if (typeof mediaQuery.addListener === 'function') {
                mediaQuery.addListener(handleMediaChange);
            }
        }

        document.addEventListener('visibilitychange', handleVisibilityChange);
        window.addEventListener('focus', syncSystemTheme);
        window.addEventListener('pageshow', syncSystemTheme);
        window.addEventListener('storage', handleStorageChange);

        return () => {
            if (mediaQuery) {
                if (typeof mediaQuery.removeEventListener === 'function') {
                    mediaQuery.removeEventListener('change', handleMediaChange);
                } else if (typeof mediaQuery.removeListener === 'function') {
                    mediaQuery.removeListener(handleMediaChange);
                }
            }
            document.removeEventListener('visibilitychange', handleVisibilityChange);
            window.removeEventListener('focus', syncSystemTheme);
            window.removeEventListener('pageshow', syncSystemTheme);
            window.removeEventListener('storage', handleStorageChange);
        };
    }, []);

    const commitThemeMode = useCallback((nextMode) => {
        const normalized = normalizeThemeMode(nextMode) || 'system';
        setThemeModeState(normalized);
        persistLocalThemeMode(normalized);

        if (doc) {
            pendingCloudModeRef.current = null;
            writeCloudThemeMode(doc, normalized);
        } else {
            pendingCloudModeRef.current = normalized;
        }

        return normalized;
    }, [doc, writeCloudThemeMode]);

    const toggleTheme = useCallback(() => {
        const nextMode = getNextThemeMode(themeMode, systemTheme);
        return commitThemeMode(nextMode);
    }, [themeMode, systemTheme, commitThemeMode]);

    const useSystemTheme = useCallback(() => commitThemeMode('system'), [commitThemeMode]);

    const value = {
        isDark: resolvedTheme === 'dark',
        theme: resolvedTheme,
        themeMode,
        systemTheme,
        toggleTheme,
        setThemeMode: commitThemeMode,
        setTheme: commitThemeMode,
        useSystemTheme,
    };

    return (
        <ThemeContext.Provider value={value}>
            {children}
        </ThemeContext.Provider>
    );
}

export function ThemeProvider({ children }) {
    return <ThemeProviderInner>{children}</ThemeProviderInner>;
}

export default ThemeContext;
