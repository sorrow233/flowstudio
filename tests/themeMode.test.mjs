import test from 'node:test';
import assert from 'node:assert/strict';
import {
    THEME_MODE_STORAGE_KEY,
    getNextThemeMode,
    normalizeThemeMode,
    readStoredThemeMode,
    resolveSyncedThemeMode,
    resolveTheme,
} from '../src/hooks/themeUtils.js';

function createMemoryStorage(initial = {}) {
    const store = new Map(Object.entries(initial));
    return {
        getItem(key) {
            return store.has(key) ? store.get(key) : null;
        },
        setItem(key, value) {
            store.set(key, String(value));
        },
        removeItem(key) {
            store.delete(key);
        },
    };
}

test('normalizeThemeMode only accepts system, light, dark', () => {
    assert.equal(normalizeThemeMode('system'), 'system');
    assert.equal(normalizeThemeMode('light'), 'light');
    assert.equal(normalizeThemeMode('dark'), 'dark');
    assert.equal(normalizeThemeMode('auto'), null);
    assert.equal(normalizeThemeMode(undefined), null);
});

test('resolveTheme resolves explicit light/dark and falls back to systemTheme for system mode', () => {
    assert.equal(resolveTheme('system', 'dark'), 'dark');
    assert.equal(resolveTheme('system', 'light'), 'light');
    assert.equal(resolveTheme('light', 'dark'), 'light');
    assert.equal(resolveTheme('dark', 'light'), 'dark');
    assert.equal(resolveTheme(null, 'dark'), 'dark');
});

test('readStoredThemeMode respects ember_theme_mode and ignores stale legacy non-override keys', () => {
    const freshStorage = createMemoryStorage();
    assert.equal(readStoredThemeMode(freshStorage, 1000), 'system');

    const newKeyStorage = createMemoryStorage({
        [THEME_MODE_STORAGE_KEY]: 'dark',
        theme: 'light',
    });
    assert.equal(readStoredThemeMode(newKeyStorage, 1000), 'dark');

    // Old stale `theme` without active manual lock must NOT block follow-system
    const staleLegacyStorage = createMemoryStorage({
        theme: 'dark',
    });
    assert.equal(readStoredThemeMode(staleLegacyStorage, 1000), 'system');

    // Expired legacy 5h lock must return to system
    const expiredOverrideStorage = createMemoryStorage({
        theme: 'dark',
        'theme-override': 'true',
        'theme-manual-until': '500',
    });
    assert.equal(readStoredThemeMode(expiredOverrideStorage, 1000), 'system');

    // Still-active legacy override migrates cleanly once
    const activeOverrideStorage = createMemoryStorage({
        theme: 'dark',
        'theme-override': 'true',
        'theme-manual-until': '5000',
    });
    assert.equal(readStoredThemeMode(activeOverrideStorage, 1000), 'dark');
});

test('resolveSyncedThemeMode reads themeMode and ignores legacy preferences.theme', () => {
    assert.equal(resolveSyncedThemeMode({ theme: 'dark', themeOverride: false }), null);
    assert.equal(resolveSyncedThemeMode({ themeMode: 'system', theme: 'dark' }), 'system');
    assert.equal(resolveSyncedThemeMode({ themeMode: 'dark' }), 'dark');
    assert.equal(resolveSyncedThemeMode({ themeMode: 'light' }), 'light');
});

test('getNextThemeMode cycles cleanly with immediate first-tap flip in daytime and nighttime', () => {
    // Daytime (system === light): system -> dark -> light -> system
    assert.equal(getNextThemeMode('system', 'light'), 'dark');
    assert.equal(getNextThemeMode('dark', 'light'), 'light');
    assert.equal(getNextThemeMode('light', 'light'), 'system');

    // Nighttime (system === dark): system -> light -> dark -> system
    assert.equal(getNextThemeMode('system', 'dark'), 'light');
    assert.equal(getNextThemeMode('light', 'dark'), 'dark');
    assert.equal(getNextThemeMode('dark', 'dark'), 'system');
});
