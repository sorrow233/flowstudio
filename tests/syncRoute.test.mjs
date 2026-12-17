import test from 'node:test';
import assert from 'node:assert/strict';
import * as Y from 'yjs';
import { onRequest } from '../functions/api/sync.js';
import { decodeRoom, RoomReplica } from '../src/features/sync/roomReplica.js';

const identity = 'test-user';
const bearer = 'Bearer fake.' + Buffer.from(JSON.stringify({ sub: identity })).toString('base64url') + '.fake';
const send = (body, query = '', token = bearer) => onRequest({
    request: new Request('https://example.invalid/api/sync' + query, {
        method: body ? 'POST' : 'GET', headers: { Authorization: token },
        body: body && JSON.stringify(body)
    })
});

test('缺少凭证和非同步文档不能通过接口读取', async () => {
    assert.equal((await send(null, '', '')).status, 401);
    assert.equal((await send(null, '?docId=other')).status, 400);
});

test('同源接口校验写入前提，支持分片、增量、版本查询，拒绝错位分片', async t => {
    const docs = new Map();
    let writes = 0;
    t.mock.method(globalThis, 'fetch', async (url, options) => {
        assert.equal(options.headers.Authorization, bearer);
        if (options.method === 'POST') {
            const batch = JSON.parse(options.body).writes;
            assert.deepEqual(batch[0].currentDocument, writes ? { updateTime: String(writes) } : { exists: false });
            writes++;
            for (const { update } of batch) {
                assert.ok(update.name.includes('/users/test-user/rooms/'));
                docs.set(update.name.split('/').pop(), { fields: update.fields, updateTime: String(writes) });
            }
            return Response.json({});
        }
        const entry = docs.get(new URL(url).pathname.split('/').pop());
        return entry ? Response.json(entry) : Response.json({}, { status: 404 });
    });
    const local = new Y.Doc();
    const replica = new RoomReplica(local);
    replica.accept(await (await send()).json());
    local.getArray('all_projects').push([{ id: 'a', content: 'x'.repeat(540000) }]);
    const first = { base: 0, update: replica.pendingUpdate() };
    assert.deepEqual(await (await send(first)).json(), { version: 1 });
    assert.equal((await send(first)).status, 409);
    assert.equal(docs.size, 3);
    assert.deepEqual(await (await send(null, '?known=1')).json(), { version: 1, unchanged: true });
    replica.accept(await (await send()).json());
    local.getArray('all_projects').push([{ id: 'b' }]);
    const second = { base: 1, update: replica.pendingUpdate() };
    assert.deepEqual(await (await send(second)).json(), { version: 2 });
    assert.equal(docs.get('flowstudio_v1').fields.delta.stringValue, second.update);
    const result = await send(null, '?known=1');
    assert.match(result.headers.get('cache-control'), /no-store/);
    assert.equal(decodeRoom((await result.json()).state).getArray('all_projects').length, 2);
    docs.get('__chunk__flowstudio_v1__0000').fields.version.integerValue = '3';
    assert.equal((await send()).status, 409);
    assert.equal(writes, 2);
});
