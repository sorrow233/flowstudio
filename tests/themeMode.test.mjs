import test from 'node:test';
import assert from 'node:assert/strict';
import * as Y from 'yjs';
import { activeThemeLock, MANUAL_THEME_LOCK_MS, writeTheme, readLocalLock, saveTheme } from '../src/hooks/themeUtils.js';

test('恢复五小时手动切换，旧锁到期自动失效，保留其他偏好和灵感', () => {
    const doc = new Y.Doc();
    doc.getArray('all_projects').push([{ id: 'keep' }]);
    const map = doc.getMap('user_preferences');
    map.set('themeMode', 'light');
    let writes = 0;
    doc.on('update', () => writes++);
    assert.equal(activeThemeLock(map.toJSON()), null);
    const until = 100 + MANUAL_THEME_LOCK_MS;
    assert.equal(until, 18000100);
    writeTheme(doc, 'dark', until);
    writeTheme(doc, 'dark', until);
    assert.deepEqual(activeThemeLock(map.toJSON(), 101), { theme: 'dark', until });
    assert.equal(activeThemeLock(map.toJSON(), until), null);
    assert.equal(map.get('themeMode'), 'light');
    assert.equal(writes, 1);
    assert.deepEqual(doc.getArray('all_projects').toJSON(), [{ id: 'keep' }]);
});

test('本机存储不可用时仍可切换主题', () => {
    assert.equal(readLocalLock(), null);
    assert.doesNotThrow(() => saveTheme('light', 100));
});
