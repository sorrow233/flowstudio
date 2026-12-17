import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8');
const origin = 'https://example.invalid';
const html = () => new Response('<html>', { headers: { 'Content-Type': 'text/html' } });
const js = () => new Response('export default 1', { headers: { 'Content-Type': 'application/javascript; charset=utf-8' } });

function setup(fetch) {
    const stores = new Map();
    const caches = { open: async name => {
        if (!stores.has(name)) {
            const store = new Map();
            store.match = store.get.bind(store);
            store.put = store.set.bind(store);
            stores.set(name, store);
        }
        return stores.get(name);
    }};
    const context = { fetch, caches, Response, URL, self: { location: { origin }, addEventListener() {} } };
    const worker = vm.runInNewContext(source + '\n;({cacheFirst, fetchAsset, SHELL_CACHE, RUNTIME_CACHE})', context);
    return { ...worker, caches };
}

test('脚本缓存和网络均为 200 HTML 时绕过旧地址重试，之后离线复用正确脚本', async () => {
    let calls = 0;
    const sw = setup(async url => {
        calls++;
        if (calls === 1) return html();
        assert.match(url, /asset-retry=/);
        return js();
    });
    const request = new Request(origin + '/assets/firebase-firestore-vendor-T5FZ8jRV.js');
    for (const key of [sw.SHELL_CACHE, sw.RUNTIME_CACHE]) (await sw.caches.open(key)).put(request, html());
    for (let i = 0; i < 2; i++) {
        const result = await sw.cacheFirst(request, sw.RUNTIME_CACHE);
        assert.equal(await result.clone().text(), 'export default 1');
    }
    assert.equal(calls, 2);
});

test('预缓存和运行时均拒绝把连续 HTML 响应作为脚本或样式', async () => {
    const sw = setup(async () => html());
    for (const path of ['/assets/app.js', '/assets/app.css']) {
        const result = await sw.fetchAsset(path, path);
        assert.equal(result.status, 502);
        assert.equal(result.headers.get('cache-control'), 'no-store');
    }
    assert.equal((await sw.caches.open(sw.RUNTIME_CACHE)).size, 0);
});
