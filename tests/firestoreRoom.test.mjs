import test from 'node:test';
import assert from 'node:assert/strict';
import * as Y from 'yjs';
import { readFirestoreRoom, writeFirestoreRoom } from '../src/features/sync/firestoreRoom.js';
import { fetchJson } from '../src/features/sync/transferHttp.js';
import { RoomReplica, decodeRoom } from '../src/features/sync/roomReplica.js';
import { hasGaps, compatiblePending, pendingParts } from '../src/features/sync/roomIntegrity.js';
import { describeSyncFailure } from '../src/features/sync/syncErrors.js';
import { base64ToUint8Array, uint8ArrayToBase64 } from '../src/features/sync/syncStateCodec.js';

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

test('慢速响应持续传输时不被总时长截断，停滞才中止', async t => {
    let stalled = false;
    t.mock.method(globalThis, 'fetch', async (_, { signal }) => new Response(new ReadableStream({
        start(controller) {
            signal.addEventListener('abort', () => controller.error(signal.reason));
            if (stalled) return;
            return (async () => {
                for (const part of ['{"v', 'ers', 'ion', '":', '8}']) {
                    await sleep(28);
                    controller.enqueue(new TextEncoder().encode(part));
                }
                controller.close();
            })();
        }
    })));
    assert.equal((await fetchJson('/sync', 'test', 100)).version, 8);
    stalled = true;
    await assert.rejects(fetchJson('/sync', 'test', 25), { name: 'AbortError' });
});

test('历史删除缺少前序记录时仍可读取其他项目，新增时保留缺口，前序补齐后恢复', () => {
    const server = new Y.Doc(), missing = new Y.Doc();
    server.getArray('all_projects').push([{ id: 'normal' }]);
    missing.getArray('all_projects').push([{ id: 'deleted' }]);
    const original = Y.encodeStateAsUpdate(missing);
    const vector = Y.encodeStateVector(missing);
    missing.getArray('all_projects').delete(0);
    const pending = pendingParts(server);
    Y.applyUpdate(server, Y.encodeStateAsUpdate(missing, vector));
    assert.equal(compatiblePending(pending, server), false);
    const view = new RoomReplica(new Y.Doc());
    view.accept({ version: 10, state: uint8ArrayToBase64(Y.encodeStateAsUpdate(server)) });
    assert.equal(view.incomplete, true);
    assert.deepEqual(view.local.getArray('all_projects').toJSON(), [{ id: 'normal' }]);
    view.local.getArray('all_projects').push([{ id: 'new' }]);
    const before = pendingParts(server);
    const delta = view.pendingUpdate();
    Y.applyUpdate(server, base64ToUint8Array(delta));
    assert.equal(compatiblePending(before, server), true);
    view.accept({ version: 11, delta });
    assert.equal(view.incomplete, true);
    assert.ok(hasGaps(decodeRoom(uint8ArrayToBase64(Y.encodeStateAsUpdate(server)))));
    view.accept({ version: 12, delta: uint8ArrayToBase64(original) });
    assert.equal(view.incomplete, false);
    assert.equal(view.dirty, false);
    assert.deepEqual(view.local.getArray('all_projects').toJSON(), [{ id: 'normal' }, { id: 'new' }]);
});

test('损坏的快照不会确认版本或泄露内容，错误定位到解码阶段', () => {
    const view = new RoomReplica(new Y.Doc());
    assert.throws(() => view.accept({ version: 4, state: '!secret!' }), error => {
        const message = describeSyncFailure(error);
        return message.includes('解码云端快照') && !message.includes('secret');
    });
    assert.equal(view.version, null);
});

test('原生 Firestore 事务兼容旧分片协议，并发时拒绝过期覆盖', async () => {
    const docs = new Map();
    const ref = id => id;
    const get = async id => ({ exists: () => docs.has(id), data: () => docs.get(id) });
    const transaction = { get, set: (key, value) => docs.set(key, value), delete: key => docs.delete(key) };
    const room = 'flowstudio_v1';
    const local = new Y.Doc();
    local.getArray('all_projects').push([{ id: 'one', text: 'a'.repeat(540000) }]);
    const bytes = Y.encodeStateAsUpdate(local);
    const push = (base, data) => writeFirestoreRoom(transaction, ref, room, 'uid', base, data, 123);
    assert.deepEqual(await push(0, bytes), { version: 1 });
    assert.equal(docs.size, 3);
    assert.equal(docs.get(room).stateEncoding, 'chunked-base64');
    const pull = async known => readFirestoreRoom(room, await get(room), get, known);
    assert.deepEqual(await pull(), { version: 1, state: uint8ArrayToBase64(bytes) });
    assert.deepEqual(await pull(1), { version: 1, unchanged: true });
    await assert.rejects(push(0, bytes), { status: 409 });
    const part = docs.get('__chunk__flowstudio_v1__0000');
    part.version = 2;
    await assert.rejects(pull(), { status: 409 });
    part.version = 1;
    local.getArray('all_projects').delete(0);
    await push(1, Y.encodeStateAsUpdate(local));
    assert.equal(docs.size, 1);
    assert.equal(docs.get(room).stateEncoding, 'inline-base64');
    assert.equal(decodeRoom((await pull()).state).getArray('all_projects').length, 0);
});

test('缓存结果或未确认写入不能当作首次云端读取成功', async () => {
    for (const metadata of [{ fromCache: true }, { hasPendingWrites: true }]) {
        await assert.rejects(readFirestoreRoom('flowstudio_v1', { metadata }), /服务端快照/);
    }
});

test('单条灵感增量随事务发布，相邻版本直接读取，首次加载仍取完整快照', async () => {
    const docs = new Map();
    const get = async id => ({ exists: () => docs.has(id), data: () => docs.get(id) });
    const tx = { get, set: (id, data) => docs.set(id, data) };
    const room = 'flowstudio_v1';
    const doc = new Y.Doc();
    doc.getArray('all_projects').push([{ id: 'one', text: 'x'.repeat(550000) }]);
    const replica = new RoomReplica(new Y.Doc());
    const push = (base, delta) => writeFirestoreRoom(tx, id => id, room, 'me', base, Y.encodeStateAsUpdate(doc), 0, delta);
    await push(0);
    replica.accept(await readFirestoreRoom(room, await get(room), get));
    const before = Y.encodeStateVector(doc);
    doc.getArray('all_projects').push([{ id: 'two' }]);
    const delta = uint8ArrayToBase64(Y.encodeStateAsUpdate(doc, before));
    await push(1, delta);
    replica.accept(await readFirestoreRoom(room, await get(room), assert.fail, 1));
    assert.equal(replica.local.getArray('all_projects').length, 2);
    for (const known of [null, 0]) assert.ok((await readFirestoreRoom(room, await get(room), get, known)).state);
});

test('仅 Firestore 请求禁用环境 Cookie，保留令牌并兼容 XHR 复用', async () => {
    const { installFirestoreRequests } = await import('../src/lib/firestoreRequests.js');
    class Xhr { open() {} send() { return this.withCredentials; } }
    const scope = { fetch: (input, init) => new Request(input, init), XMLHttpRequest: Xhr };
    installFirestoreRequests(scope);
    installFirestoreRequests(scope);
    const url = 'https://firestore.googleapis.com/v1/test';
    const req = new Request(url, { credentials: 'include', headers: { Authorization: 'Bearer test' } });
    assert.equal(scope.fetch(req).credentials, 'omit');
    assert.equal(scope.fetch(req).headers.get('Authorization'), 'Bearer test');
    assert.equal(scope.fetch('https://other.invalid/', { credentials: 'include' }).credentials, 'include');
    const xhr = new Xhr();
    xhr.open('GET', url);
    xhr.withCredentials = true;
    assert.equal(xhr.send(), false);
    xhr.open('GET', 'https://other.invalid/');
    xhr.withCredentials = true;
    assert.equal(xhr.send(), true);
});
