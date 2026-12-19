import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { getDefaultTemplate } from '../src/data/defaultTemplate.js';

// Test pure URL detection logic matching src/features/i18n/LanguageContext.jsx
const detectLanguageFromUrl = (pathname = '', search = '') => {
    const supported = new Set(['zh', 'en', 'ja', 'ko']);
    if (search) {
        const params = new URLSearchParams(search);
        const shortParam = String(params.get('lang') || '').trim().toLowerCase().split('-')[0];
        if (supported.has(shortParam)) return shortParam;
    }
    const first = String(pathname || '').split('/').filter(Boolean)[0]?.toLowerCase() || '';
    return supported.has(first) ? first : null;
};

test('URL 语言探测支持 /ja、/ja/data 与 ?lang=ja', () => {
    assert.equal(detectLanguageFromUrl('/ja'), 'ja');
    assert.equal(detectLanguageFromUrl('/ja/data'), 'ja');
    assert.equal(detectLanguageFromUrl('/ja/blueprint'), 'ja');
    assert.equal(detectLanguageFromUrl('/inspiration', '?lang=ja'), 'ja');
    assert.equal(detectLanguageFromUrl('/inspiration', '?lang=ja-JP'), 'ja');
    assert.equal(detectLanguageFromUrl('/inspiration'), null);
});

test('日语初始模板包含完整演示数据且无简体中文残留', () => {
    const tpl = getDefaultTemplate('ja', 1766140800000);
    assert.equal(tpl.inspirations.length, 8);
    assert.equal(tpl.commands.length, 3);
    assert.ok(tpl.inspirations.some((x) => x.category === 'note'));
    assert.ok(tpl.inspirations.some((x) => x.category === 'todo'));
    assert.ok(tpl.inspirations.some((x) => x.category === 'emotion'));
    assert.ok(tpl.inspirations.every((x) => x.templateLang === 'ja'));
    assert.ok(tpl.commands.every((x) => x.templateLang === 'ja'));

    const serialized = JSON.stringify(tpl);
    assert.doesNotMatch(serialized, /你好|随记|代办|待办|记录|团队|创作|未分类|主次矛盾|青写真/);
});

test('ja.js 词典无常见简体中文错字或重复关键文案', () => {
    const source = fs.readFileSync(new URL('../src/features/i18n/locales/ja.js', import.meta.url), 'utf8');
    assert.doesNotMatch(source, /记录|待办|随记|创作|团队|未分类|主次矛盾|青写真|Ember/);
    assert.match(source, /ブループリント/);
    assert.match(source, /タスク管理/);
    assert.match(source, /記録リズム/);
});
