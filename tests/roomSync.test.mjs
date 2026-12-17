import test from 'node:test';
import assert from 'node:assert/strict';
import * as Y from 'yjs';
import { RoomReplica, decodeRoom } from '../src/features/sync/roomReplica.js';
import { safeLegacyUpdate, storageName } from '../src/features/sync/localRooms.js';
import { SyncEngine } from '../src/features/sync/SyncEngine.js';
import { uint8ArrayToBase64, base64ToUint8Array } from '../src/features/sync/syncStateCodec.js';
import { getSyncedArrayStore } from '../src/features/sync/hooks/syncedArrayStore.js';

const pack = doc => uint8ArrayToBase64(Y.encodeStateAsUpdate(doc));
const notes = doc => doc.getArray('all_projects');
const add = (doc, id) => notes(doc).insert(0, [new Y.Map([['id', id]])]);
const ids = doc => notes(doc).toJSON().map(note => note.id).sort();

test('旧版退出清空后时钟相同但内容不同，重新登录不能继承删除记录', () => {
    const phone = new Y.Doc();
    add(phone, 'mobile');
    const legacy = decodeRoom(pack(phone));
    notes(legacy).delete(0);
    Y.applyUpdate(legacy, Y.encodeStateAsUpdate(phone));
    assert.deepEqual(Y.encodeStateVector(legacy), Y.encodeStateVector(phone));
    assert.deepEqual(ids(legacy), []);
    add(legacy, 'other');
    assert.equal(safeLegacyUpdate(legacy, phone), null);
    const session = new RoomReplica(new Y.Doc());
    session.accept({ version: 37, state: pack(phone) });
    assert.deepEqual(ids(session.local), ['mobile']);
    assert.equal(session.dirty, false);
    assert.notEqual(storageName('r', 'a'), storageName('r', 'b'));
    assert.notEqual(storageName('r', 'a'), storageName('r', null));
});

test('旧库仅合并同源增量，保留两端独有的项目，拒绝其他账号', () => {
    const server = new Y.Doc();
    add(server, 'both');
    const desktop = decodeRoom(pack(server));
    add(server, 'mobile');
    add(desktop, 'desktop');
    assert.equal(safeLegacyUpdate(desktop, new Y.Doc()), null);
    Y.applyUpdate(server, safeLegacyUpdate(desktop, server));
    assert.deepEqual(ids(server), ['both', 'desktop', 'mobile']);
});

test('仅删除的离线改动也会补传，跨版本增量须重新读取完整快照', () => {
    const server = new Y.Doc();
    add(server, 'one');
    const replica = new RoomReplica(decodeRoom(pack(server)));
    notes(replica.local).delete(0);
    replica.accept({ version: 1, state: pack(server) });
    assert.ok(replica.dirty);
    const delta = replica.pendingUpdate();
    assert.throws(() => replica.accept({ version: 3, delta }));
    replica.accept({ version: 2, delta });
    assert.equal(replica.dirty, false);
    assert.equal(replica.accept({ version: 1, state: pack(server) }), false);
    assert.deepEqual(ids(replica.local), []);
});

function setup(t, overrides = {}) {
    globalThis.window = new EventTarget();
    globalThis.document = new EventTarget();
    let notify, unavailable;
    const transport = {
        watch(next, offline) { notify = next; unavailable = offline; return () => {}; },
        pull: async () => ({ version: 0, state: null }),
        ...overrides
    };
    const engine = new SyncEngine('room', 'uid', transport, () => ({
        load: async () => null, close() {},
    }));
    t.after(() => engine.destroy());
    return { engine, notify, unavailable };
}

test('实时监听判离线时自动走独立读取，失败不显示成功，恢复后列表更新', async t => {
    let fail = true;
    const phone = new Y.Doc();
    add(phone, 'from-phone');
    const { engine, unavailable } = setup(t, {
        async pull() {
            if (fail) throw new Error('client offline');
            return { version: 7, state: pack(phone) };
        }
    });
    const list = getSyncedArrayStore(engine.doc, 'all_projects');
    t.after(() => list.release());
    assert.equal((await engine.forceSync()).ok, false);
    assert.equal(engine.status, 'error');
    assert.equal(engine.lastSyncedAt, undefined);
    fail = false;
    unavailable(false);
    await new Promise(resolve => setTimeout(resolve, 35));
    assert.equal(engine.status, 'synced');
    assert.equal(list.getSnapshot().items[0].id, 'from-phone');
    assert.equal(engine.snapshot().cloudCount, 1);
    fail = true;
    assert.equal((await engine.forceSync()).ok, false);
    assert.equal(engine.status, 'error');
});

test('上传中继续编辑，第一批确认后仍须发送第二批', async t => {
    const server = new Y.Doc();
    let release;
    const { engine, notify } = setup(t, {
        async pull() { return { version: 0, state: null }; },
        async push(base, update) {
            Y.applyUpdate(server, base64ToUint8Array(update));
            if (!base) await new Promise(resolve => { release = resolve; });
            return { version: base + 1 };
        }
    });
    await engine.forceSync();
    add(engine.doc, 'a');
    const writing = engine.sync();
    add(engine.doc, 'b');
    release();
    await writing;
    assert.equal(engine.status, 'syncing');
    await engine.sync();
    assert.deepEqual(ids(server), ['a', 'b']);
    assert.equal(engine.status, 'synced');
    notify({ version: 3, stateEncoding: 'chunked-base64' });
    assert.notEqual(engine.status, 'synced');
    engine.destroy();
    add(server, 'late');
    notify({ version: 4, state: pack(server) });
    assert.deepEqual(ids(engine.doc), ['a', 'b']);
});

test('两台设备并发写，冲突重拉后双向合并，同一版本收敛', async t => {
    const server = new Y.Doc();
    let version = 1;
    add(server, 'existing');
    const transport = {
        async pull() { return { version, state: pack(server) }; },
        async push(base, delta) {
            if (base !== version) throw Object.assign(new Error(), { status: 409 });
            Y.applyUpdate(server, base64ToUint8Array(delta));
            return { version: ++version };
        }
    };
    const mobile = setup(t, transport).engine;
    const desktop = setup(t, transport).engine;
    await Promise.all([mobile.forceSync(), desktop.forceSync()]);
    add(mobile.doc, 'mobile');
    add(desktop.doc, 'desktop');
    await mobile.sync();
    assert.equal(await desktop.sync(), false);
    assert.notEqual(desktop.status, 'synced');
    await desktop.sync();
    await mobile.forceSync();
    assert.deepEqual(ids(server), ['desktop', 'existing', 'mobile']);
    assert.deepEqual(ids(mobile.doc), ids(desktop.doc));
    assert.equal(mobile.snapshot().cloudVersion, desktop.snapshot().cloudVersion);
});
