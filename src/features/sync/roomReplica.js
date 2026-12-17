import * as Y from 'yjs';
import { base64ToUint8Array, uint8ArrayToBase64 } from './syncStateCodec.js';

export function decodeRoom(state) {
    const room = new Y.Doc();
    if (state) Y.applyUpdate(room, base64ToUint8Array(state));
    assertComplete(room);
    return room;
}

function assertComplete(room) {
    if (room.store.pendingStructs || room.store.pendingDs) throw new Error('云端数据不完整');
}

// Keep a separate confirmed replica. A state vector alone cannot detect delete-only edits.
export class RoomReplica {
    constructor(local) {
        this.local = local;
        this.confirmed = null;
        this.version = null;
    }

    get dirty() {
        return this.confirmed && !Y.equalSnapshots(Y.snapshot(this.local), Y.snapshot(this.confirmed));
    }

    accept({ version, state, delta, unchanged }) {
        if (!Number.isSafeInteger(version) || version < 0) throw new Error('云端版本无效');
        if (this.confirmed && version < this.version) return false;
        if (unchanged) {
            if (version !== this.version) throw new Error('需要重新拉取云端数据');
            return true;
        }
        let next;
        if (state || (version === 0 && state === null)) {
            next = decodeRoom(state);
            Y.applyUpdate(this.local, Y.encodeStateAsUpdate(next), 'remote');
        } else {
            if (!this.confirmed || !delta || version !== this.version + 1) throw new Error('需要读取完整分片');
            // Fast path for an adjacent version. Do not re-encode the entire room for one note.
            const update = base64ToUint8Array(delta);
            next = this.confirmed;
            try {
                Y.applyUpdate(next, update);
                assertComplete(next);
                Y.applyUpdate(this.local, update, 'remote');
            } catch (error) {
                this.confirmed = null;
                this.version = null;
                throw error;
            }
        }
        this.confirmed = next;
        this.version = version;
        return true;
    }

    pendingUpdate() {
        return uint8ArrayToBase64(Y.encodeStateAsUpdate(this.local, Y.encodeStateVector(this.confirmed)));
    }
}
