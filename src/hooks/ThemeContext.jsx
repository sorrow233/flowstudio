import React, { createContext, useContext, useEffect, useLayoutEffect, useState } from 'react';
import { useSync } from '../features/sync/SyncContext';
import { useSyncedMap } from '../features/sync/useSyncStore';
import { activeThemeLock, MANUAL_THEME_LOCK_MS, readLocalLock, saveTheme, writeTheme } from './themeUtils';

const ThemeContext = createContext(null);
const media = () => window.matchMedia?.('(prefers-color-scheme: dark)');
const systemTheme = () => media()?.matches ? 'dark' : 'light';

export function useTheme() {
    const context = useContext(ThemeContext);
    if (!context) throw new Error('useTheme must be used within a ThemeProvider');
    return context;
}

export function ThemeProvider({ children }) {
    const { doc } = useSync();
    const { data } = useSyncedMap(doc, 'user_preferences');
    const [lock, setLock] = useState(readLocalLock);
    const [system, setSystem] = useState(systemTheme);
    const theme = lock?.theme || system;

    // A first empty render, a remote update or a clock expiry must never enqueue an upload.
    useEffect(() => {
        if (data.themeOverride !== undefined) setLock(activeThemeLock(data));
    }, [data.theme, data.themeOverride, data.themeManualUntil]);

    useEffect(() => {
        if (!lock) return;
        const timer = setTimeout(() => setLock(null), Math.max(0, lock.until - Date.now()));
        return () => clearTimeout(timer);
    }, [lock]);

    useLayoutEffect(() => {
        const root = document.documentElement;
        root.classList.remove('light', 'dark');
        root.classList.add(theme);
        saveTheme(theme, lock?.until || 0);
    }, [theme, lock]);

    useEffect(() => {
        const query = media();
        const refresh = () => {
            setSystem(systemTheme());
            setLock(current => current && current.until > Date.now() ? current : null);
        };
        query?.addEventListener?.('change', refresh);
        window.addEventListener('pageshow', refresh);
        return () => {
            query?.removeEventListener?.('change', refresh);
            window.removeEventListener('pageshow', refresh);
        };
    }, []);

    const setTheme = next => {
        const until = next === 'system' ? 0 : Date.now() + MANUAL_THEME_LOCK_MS;
        setLock(until ? { theme: next, until } : null);
        writeTheme(doc, until ? next : system, until);
    };
    const value = {
        theme, isDark: theme === 'dark', isManualThemeLocked: !!lock, manualThemeLockUntil: lock?.until || 0,
        setTheme, toggleTheme: () => setTheme(theme === 'dark' ? 'light' : 'dark'),
        useSystemTheme: () => setTheme('system'),
    };
    return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export default ThemeContext;
