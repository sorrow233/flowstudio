export const THEME_MODES = ['system', 'light', 'dark'];
export const THEME_MODE_STORAGE_KEY = 'ember_theme_mode';
export const LEGACY_THEME_KEYS = ['theme', 'theme-override', 'theme-manual-until'];
export const THEME_META_COLORS = {
    light: '#fdf2f8',
    dark: '#030712',
};

export const normalizeThemeMode = (value) => (
    value === 'system' || value === 'light' || value === 'dark' ? value : null
);

export const normalizeResolvedTheme = (value) => (
    value === 'light' || value === 'dark' ? value : null
);

export const resolveTheme = (mode, systemTheme = 'light') => {
    const normalizedMode = normalizeThemeMode(mode);
    if (normalizedMode === 'light' || normalizedMode === 'dark') {
        return normalizedMode;
    }
    return normalizeResolvedTheme(systemTheme) || 'light';
};

export const readStoredThemeMode = (storage, now = Date.now()) => {
    if (!storage || typeof storage.getItem !== 'function') {
        return 'system';
    }

    const storedMode = normalizeThemeMode(storage.getItem(THEME_MODE_STORAGE_KEY));
    if (storedMode) {
        return storedMode;
    }

    const hasLegacyOverride = storage.getItem('theme-override') === 'true';
    const legacyManualUntil = Number(storage.getItem('theme-manual-until'));
    const legacyTheme = normalizeResolvedTheme(storage.getItem('theme'));

    if (hasLegacyOverride && Number.isFinite(legacyManualUntil) && legacyManualUntil > now && legacyTheme) {
        return legacyTheme;
    }

    return 'system';
};

export const resolveSyncedThemeMode = (preferences) => (
    normalizeThemeMode(preferences?.themeMode)
);

export const getNextThemeMode = (currentMode, systemTheme = 'light') => {
    const sys = normalizeResolvedTheme(systemTheme) || 'light';
    const opposite = sys === 'dark' ? 'light' : 'dark';
    const normalizedCurrent = normalizeThemeMode(currentMode) || 'system';

    if (normalizedCurrent === 'system') return opposite;
    if (normalizedCurrent === opposite) return sys;
    return 'system';
};
