import test from 'node:test';
import assert from 'node:assert/strict';
import {
    RETRY_BACKOFF_MS,
    classifySyncError,
    computePostPushDirtyState,
    getRetryDelayMs,
    hasStatusSnapshotChanged,
    shouldIgnoreUpdateOrigin,
    shouldReconnectListener,
    shouldSkipOwnSnapshot,
    validateChunkVersion,
    withTimeout,
} from '../src/features/sync/syncLogic.js';

test('getRetryDelayMs backs off smoothly and caps without abandoning retries', () => {
    assert.equal(getRetryDelayMs(0), RETRY_BACKOFF_MS[0]);
    assert.equal(getRetryDelayMs(2), RETRY_BACKOFF_MS[2]);
    assert.equal(getRetryDelayMs(5), RETRY_BACKOFF_MS[5]);
    assert.equal(getRetryDelayMs(99), RETRY_BACKOFF_MS.at(-1));
    assert.equal(getRetryDelayMs(-3), RETRY_BACKOFF_MS[0]);
});

test('computePostPushDirtyState preserves concurrent edits made during an in-flight push', () => {
    assert.deepEqual(
        computePostPushDirtyState({ currentGeneration: 5, pushedGeneration: 5 }),
        { syncedGeneration: 5, isDirty: false }
    );
    assert.deepEqual(
        computePostPushDirtyState({ currentGeneration: 7, pushedGeneration: 5 }),
        { syncedGeneration: 5, isDirty: true }
    );
});

test('validateChunkVersion detects torn chunk reads across concurrent versions', () => {
    assert.equal(validateChunkVersion({ value: 'abc', version: 12 }, 12), true);
    assert.equal(validateChunkVersion({ value: 'abc', version: 11 }, 12), false);
    assert.equal(validateChunkVersion({ value: 'abc', version: 13 }, 12), false);
    assert.equal(validateChunkVersion({ value: 'abc' }, 12), true);
    assert.equal(validateChunkVersion({ value: 'abc', version: 12 }, 0), true);
});

test('shouldSkipOwnSnapshot only skips exact matching own echoes', () => {
    assert.equal(
        shouldSkipOwnSnapshot({
            data: { sessionId: 's1', version: 5 },
            sessionId: 's1',
            localVersion: 5,
            inFlightVersion: 0,
        }),
        true
    );
    assert.equal(
        shouldSkipOwnSnapshot({
            data: { sessionId: 's1', version: 6 },
            sessionId: 's1',
            localVersion: 5,
            inFlightVersion: 6,
        }),
        true
    );
    assert.equal(
        shouldSkipOwnSnapshot({
            data: { sessionId: 's2', version: 6 },
            sessionId: 's1',
            localVersion: 5,
            inFlightVersion: 6,
        }),
        false
    );
    assert.equal(
        shouldSkipOwnSnapshot({
            data: { sessionId: 's1', version: 7 },
            sessionId: 's1',
            localVersion: 5,
            inFlightVersion: 6,
        }),
        false
    );
});

test('classifySyncError separates permission, deterministic payload limits, and transient errors', () => {
    assert.equal(classifySyncError({ code: 'permission-denied', message: 'Denied' }).isPermission, true);
    assert.equal(classifySyncError({ code: 'unauthenticated', message: 'Expired' }).isPermission, true);
    assert.equal(
        classifySyncError({ code: 'invalid-argument', message: 'Document exceeds the maximum allowed size' }).isSizeLimit,
        true
    );
    assert.equal(classifySyncError({ code: 'invalid-argument', message: 'Exceeds' }).isTransient, true);
    assert.equal(classifySyncError({ code: 'unavailable', message: 'Network timeout' }).isTransient, true);
});

test('shouldIgnoreUpdateOrigin ignores remote, local-cleanup, and IndexedDB hydration updates', () => {
    const localProvider = { name: 'indexeddb' };
    assert.equal(shouldIgnoreUpdateOrigin('remote', localProvider), true);
    assert.equal(shouldIgnoreUpdateOrigin('local-cleanup', localProvider), true);
    assert.equal(shouldIgnoreUpdateOrigin(localProvider, localProvider), true);
    assert.equal(shouldIgnoreUpdateOrigin(null, localProvider), false);
    assert.equal(shouldIgnoreUpdateOrigin('local', localProvider), false);
});

test('hasStatusSnapshotChanged detects field updates even when status remains unchanged', () => {
    const base = { status: 'syncing', pendingCount: 1, ready: false, lastSyncedAt: null, lastError: null };
    assert.equal(hasStatusSnapshotChanged(null, base), true);
    assert.equal(hasStatusSnapshotChanged(base, { ...base }), false);
    assert.equal(hasStatusSnapshotChanged(base, { ...base, lastError: 'network timeout' }), true);
    assert.equal(hasStatusSnapshotChanged(base, { ...base, lastSyncedAt: 123456 }), true);
    assert.equal(hasStatusSnapshotChanged(base, { ...base, ready: true }), true);
});

test('shouldReconnectListener avoids killing a freshly connecting listener during rapid focus bursts', () => {
    assert.equal(shouldReconnectListener({ hasActiveListener: false, isListenerAlive: false, listenerConnectedAt: 1000, now: 1200 }), true);
    assert.equal(shouldReconnectListener({ hasActiveListener: true, isListenerAlive: true, listenerConnectedAt: 1000, now: 50000 }), false);
    assert.equal(shouldReconnectListener({ hasActiveListener: true, isListenerAlive: false, listenerConnectedAt: 1000, now: 2000, stallMs: 15000 }), false);
    assert.equal(shouldReconnectListener({ hasActiveListener: true, isListenerAlive: false, listenerConnectedAt: 1000, now: 20000, stallMs: 15000 }), true);
});

test('withTimeout rejects hung promises with deadline-exceeded and passes fast resolutions through', async () => {
    const fast = await withTimeout(Promise.resolve('ok'), 200, 'timeout');
    assert.equal(fast, 'ok');

    await assert.rejects(
        () => withTimeout(new Promise(() => {}), 20, '云端拉取超时'),
        (err) => err?.code === 'deadline-exceeded' && err?.message === '云端拉取超时'
    );
});
