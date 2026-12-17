export const MANUAL_THEME_LOCK_MS = 5 * 60 * 60 * 1000;

export function activeThemeLock(preferences, now = Date.now()) {
    const { theme, themeOverride, themeManualUntil } = preferences;
    const until = Number(themeManualUntil);
    if (themeOverride !== true || !Number.isFinite(until) || until <= now ||
        (theme !== 'light' && theme !== 'dark')) return null;
    return { theme, until };
}

export function readLocalLock() {
    try {
        return activeThemeLock({
            theme: localStorage.getItem('theme'),
            themeOverride: localStorage.getItem('theme-override') === 'true',
            themeManualUntil: localStorage.getItem('theme-manual-until'),
        });
    } catch {
        return null;
    }
}

export function saveTheme(theme, until) {
    try {
        localStorage.setItem('theme', theme);
        if (until) {
            localStorage.setItem('theme-override', 'true');
            localStorage.setItem('theme-manual-until', String(until));
        } else {
            localStorage.removeItem('theme-override');
            localStorage.removeItem('theme-manual-until');
        }
    } catch { /* Safari may deny storage. The current page still works. */ }
}

// Keep the original three preferences in one transaction. Only explicit changes write.
export function writeTheme(doc, theme, until) {
    const map = doc.getMap('user_preferences');
    doc.transact(() => {
        for (const [key, value] of Object.entries({ theme, themeOverride: !!until, themeManualUntil: until })) {
            if (map.get(key) !== value) map.set(key, value);
        }
    });
}
