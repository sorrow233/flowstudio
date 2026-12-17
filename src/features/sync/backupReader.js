import { readFirestoreRoom } from './firestoreRoom.js';
import { syncFailure } from './syncErrors.js';

function unpack(fields) {
    if (!fields) throw new Error('备用通道缺少文档');
    const number = key => {
        const raw = fields[key]?.integerValue ?? fields[key]?.doubleValue;
        return raw == null ? undefined : Number(raw);
    };
    return {
        version: number('version'), index: number('index'), value: fields.value?.stringValue,
        state: fields.state?.stringValue, stateEncoding: fields.stateEncoding?.stringValue,
        stateChunkCount: number('stateChunkCount'),
        delta: fields.delta?.stringValue, deltaVersion: number('deltaVersion'),
    };
}

export async function readBackup(room, known, send) {
    const read = async part => {
        const url = '/api/sync?docId=' + encodeURIComponent(room) + '&part=' + part;
        let result;
        try {
            result = await send(url);
        } catch (error) {
            if (![401, 403].includes(error.status)) throw error;
            result = await send(url, true);
        }
        return { exists: () => !result.missing, data: () => unpack(result.fields) };
    };
    try {
        const head = await read('head');
        return await readFirestoreRoom(room, head, (_id, index) => read(index), known);
    } catch (error) {
        throw error.stage ? error : syncFailure('读取云端快照及备用通道', error);
    }
}
