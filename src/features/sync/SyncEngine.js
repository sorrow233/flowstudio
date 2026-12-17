import * as Y from 'yjs';
import { describeSyncFailure, syncFailure } from './syncErrors.js';
import { pendingParts, compatiblePending } from './roomIntegrity.js';
import { RoomReplica } from './roomReplica.js';
import { openLocalRoom, safeLegacyUpdate, sharesHistory } from './localRooms.js';
import { getRetryDelayMs, shouldIgnoreUpdateOrigin, withTimeout } from './syncLogic.js';

const online = () => navigator.onLine !== false;
const visible = () => document.visibilityState !== 'hidden';

export class SyncEngine {
    constructor(room, uid, cloud, open = openLocalRoom) {
        this.doc = new Y.Doc();
        this.replica = new RoomReplica(this.doc);
        this.cloud = cloud;
        this.listeners = new Set();
        this.events = new AbortController();
        this.local = open(room, uid, this.doc);
        this.target = 0;
        this.retries = 0;
        this.doc.on('update', (_, origin) => {
            if (!cloud || this.stopped || shouldIgnoreUpdateOrigin(origin, this.local.provider)) return;
            this.dirty = true;
            this.emit();
            this.schedule(300);
        });
        this.loading = this.load();
        if (cloud) this.start();
    }

    async load() {
        try {
            this.legacy = await withTimeout(this.local.load(), 15000, '本机数据打开超时');
            if (this.stopped) return;
            this.loaded = true;
            this.reconcile();
        } catch (error) {
            console.error('Local sync storage failed', error);
            this.storageError = '本机缓存读取失败，请保留站点数据并重试';
            this.emit();
        }
    }

    reconcile() {
        if (this.loaded && this.replica.confirmed) {
            if (this.legacy) {
                const update = safeLegacyUpdate(this.legacy, this.replica.confirmed);
                const remoteIds = new Set(this.replica.confirmed.getArray('all_projects').toJSON().map(item => item?.id));
                const hasMissing = this.legacy.getArray('all_projects').toJSON().some(item => item?.id && !remoteIds.has(item.id));
                if (hasMissing && sharesHistory(this.legacy, this.replica.confirmed)) this.legacyBackup = this.legacy;
                this.legacy = null;
                if (update) Y.applyUpdate(this.doc, update, 'remote');
                if (!this.legacyBackup || update) void this.local.migrated().catch(console.warn);
            }
            this.dirty = this.replica.dirty;
            if (this.dirty && !this.running) this.schedule(50);
        }
        this.emit();
    }

    start() {
        const options = { signal: this.events.signal };
        const resume = () => {
            if (!visible() || !online()) return;
            this.listen();
            this.schedule(0, true);
        };
        const flush = () => {
            if (this.dirty && online()) void this.sync();
        };
        window.addEventListener('offline', () => { this.live = false; this.needsConfirmation = true; this.emit(); }, options);
        for (const event of ['focus', 'online', 'pageshow']) window.addEventListener(event, resume, options);
        window.addEventListener('pagehide', flush, options);
        document.addEventListener('visibilitychange', () => visible() ? resume() : flush(), options);
        this.listen();
        this.schedule(350);
    }

    listen() {
        if (this.unsubscribe || this.stopped || !online()) return;
        this.unsubscribe = this.cloud.watch(data => {
            if (this.stopped) return;
            this.live = true;
            this.target = Math.max(this.target, data.version || 0);
            if (this.replica.confirmed && data.version <= this.replica.version) return;
            try {
                this.accept(data);
            } catch {
                // An out-of-order delta or a chunked initial state needs a consistent full read.
                this.emit();
                this.schedule(0, true);
            }
        }, terminal => {
            if (this.stopped) return;
            this.live = false;
            this.needsConfirmation = true;
            this.emit();
            if (terminal) this.unsubscribe = null;
            this.schedule(0, true);
        });
    }

    accept(data) {
        if (this.stopped) return;
        let accepted;
        try {
            accepted = this.replica.accept(data);
        } catch (error) {
            throw error.stage ? error : syncFailure('合并云端数据', error);
        }
        if (!accepted) {
            if (data.version < this.replica.version) this.poll();
            return;
        }
        this.needsConfirmation = false;
        this.lastSyncedAt = Date.now();
        this.lastError = null;
        this.reconcile();
        if (!this.dirty) this.retries = 0;
        this.poll();
    }

    poll() {
        clearTimeout(this.pollTimer);
        if (this.stopped || !this.cloud) return;
        // A silent stream must not leave an open desktop tab stale indefinitely.
        this.pollTimer = setTimeout(() => {
            if (!online() || !visible()) return;
            this.listen();
            void this.sync({ pull: true });
        }, this.live ? 12000 : 1800);
    }

    schedule(delay, pull = false) {
        if (this.stopped || !this.cloud || !online()) return;
        this.needPull ||= pull;
        const due = Date.now() + delay;
        if (this.timer && this.due <= due) return;
        clearTimeout(this.timer);
        this.due = due;
        this.timer = setTimeout(() => {
            this.timer = null;
            void this.sync();
        }, delay);
    }

    immediateSync() { this.schedule(16); }

    async sync({ pull = false, full = false } = {}) {
        if (!this.cloud || !online() || this.stopped) return false;
        if (this.running) {
            this.needPull ||= pull;
            this.needFull ||= full;
            return this.running;
        }
        this.running = this.run(pull, full);
        try {
            return await this.running;
        } finally {
            this.running = null;
            if (!this.stopped) {
                this.emit();
                if (!this.storageError && (this.needPull || this.needFull || (this.dirty && this.loaded))) {
                    this.schedule(this.lastError ? getRetryDelayMs(this.retries - 1) : 25);
                }
            }
        }
    }

    async run(pull, full) {
        try {
            const replica = this.replica;
            if (pull || full || this.needPull || this.needFull || !replica.confirmed || this.target > replica.version) {
                const known = full || this.needFull ? null : replica.version;
                this.needPull = this.needFull = false;
                this.accept(await this.cloud.pull(known));
            }
            if (this.stopped || !this.loaded || this.storageError || !replica.confirmed) return false;
            if (this.target > replica.version) throw new Error('正在重新获取最新版本');
            if (this.dirty) {
                if (!compatiblePending(pendingParts(replica.confirmed), this.doc)) {
                    throw syncFailure('等待本机历史记录补齐，暂停上传以保护云端数据', new Error());
                }
                const base = replica.version;
                const delta = replica.pendingUpdate();
                const { version } = await this.cloud.push(base, delta, this.doc);
                if (this.stopped) return false;
                if (version !== base + 1) throw new Error('云端确认版本不匹配');
                // Only acknowledge the bytes sent. Edits made while awaiting the commit stay dirty.
                if (replica.version === base) this.accept({ version, delta });
                else this.reconcile();
            }
            return true;
        } catch (error) {
            if (this.stopped) return false;
            this.needPull = true;
            this.retries++;
            if (error.status === 409) this.needFull = true;
            this.lastError = describeSyncFailure(error);
            clearTimeout(this.pollTimer);
            clearTimeout(this.timer);
            this.timer = null;
            if (error.status === 409 && this.retries <= 2) this.schedule(100, true);
            return false;
        }
    }

    async forceSync() {
        await this.loading;
        if (this.running) await this.running;
        const ok = await this.sync({ full: true });
        if (ok && this.status === 'synced') return { ok: true };
        return { ok: false, error: this.snapshot().lastError || '尚未完成云端核对' };
    }

    async flushBeforeLogout(timeout = 4000) {
        if (!this.loaded || this.storageError) return { flushed: false };
        if (!this.dirty && this.replica.confirmed) return { flushed: true };
        const ok = await withTimeout(this.forceSync(), timeout).catch(() => null);
        return { flushed: Boolean(ok?.ok) };
    }

    get status() {
        if (this.storageError) return 'error';
        if (!this.cloud || !online()) return 'offline';
        if (this.lastError) return 'error';
        if (this.needsConfirmation || this.dirty || !this.loaded || !this.replica.confirmed || this.target > this.replica.version) return 'syncing';
        return this.replica.incomplete ? 'partial' : 'synced';
    }

    snapshot() {
        return {
            status: this.status, pendingCount: this.dirty ? 1 : 0,
            isReady: Boolean(this.loaded && (!this.cloud || this.replica.confirmed)),
            lastSyncedAt: this.lastSyncedAt, lastError: this.storageError || this.lastError ||
                (this.replica.incomplete ? '已显示可读取的项目。仍有历史变更缺少前序数据，已保留，等待其他设备补齐。' : null),
            cloudVersion: this.replica.version, legacyBackup: this.legacyBackup,
            cloudCount: this.replica.confirmed?.getArray('all_projects').length,
        };
    }

    subscribe(listener) {
        this.listeners.add(listener);
        listener(this.snapshot());
        return () => this.listeners.delete(listener);
    }

    emit() {
        if (!this.stopped) this.listeners.forEach(listener => listener(this.snapshot()));
    }

    destroy() {
        this.stopped = true;
        clearTimeout(this.timer);
        clearTimeout(this.pollTimer);
        this.events.abort();
        this.unsubscribe?.();
        this.listeners.clear();
        void this.local.close();
    }
}
