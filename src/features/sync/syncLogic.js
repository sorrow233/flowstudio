export const RETRY_BACKOFF_MS = [700, 1500, 3000, 5000, 8000, 10000];

export function getRetryDelayMs(attempt = 0) {
    const safeAttempt = Number.isFinite(attempt) ? Math.max(0, Math.floor(attempt)) : 0;
    return RETRY_BACKOFF_MS[Math.min(safeAttempt, RETRY_BACKOFF_MS.length - 1)];
}

export function classifySyncError(error) {
    const code = typeof error?.code === 'string' ? error.code : '';
    const message = typeof error?.message === 'string' ? error.message : String(error || '');

    const isPermission = code === 'permission-denied'
        || code === 'unauthenticated'
        || /permission|unauthenticated|missing or insufficient permissions/i.test(message);

    const isSizeLimit = code === 'invalid-argument'
        && /longer than|1048487|exceeds the maximum/i.test(message);

    return {
        isPermission,
        isSizeLimit,
        isTransient: !isSizeLimit,
        code,
        message,
    };
}

export function shouldSkipOwnSnapshot({
    data,
    sessionId,
    localVersion = 0,
    inFlightVersion = 0,
} = {}) {
    if (!data || data.sessionId !== sessionId) return false;
    const incomingVersion = Number.isInteger(data.version) ? data.version : 0;
    if (incomingVersion <= 0) return false;
    return incomingVersion === localVersion || (inFlightVersion > 0 && incomingVersion === inFlightVersion);
}

export function validateChunkVersion(chunkData, expectedVersion = 0) {
    if (!Number.isInteger(expectedVersion) || expectedVersion <= 0) {
        return true;
    }
    const chunkVersion = chunkData?.version;
    if (!Number.isInteger(chunkVersion) || chunkVersion <= 0) {
        return true;
    }
    return chunkVersion === expectedVersion;
}

export function computePostPushDirtyState({ currentGeneration = 0, pushedGeneration = 0 } = {}) {
    const safeCurrent = Number.isFinite(currentGeneration) ? Math.max(0, currentGeneration) : 0;
    const safePushed = Number.isFinite(pushedGeneration) ? Math.max(0, pushedGeneration) : 0;
    const syncedGeneration = Math.min(safeCurrent, safePushed);
    return {
        syncedGeneration,
        isDirty: safeCurrent > syncedGeneration,
    };
}

export function withTimeout(promise, timeoutMs, message = '操作超时') {
    if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) {
        return promise;
    }

    let timer = null;
    const timeoutPromise = new Promise((_, reject) => {
        timer = setTimeout(() => {
            const error = new Error(message);
            error.code = 'deadline-exceeded';
            reject(error);
        }, timeoutMs);
    });

    return Promise.race([promise, timeoutPromise]).finally(() => {
        clearTimeout(timer);
    });
}

export function shouldIgnoreUpdateOrigin(origin, localProvider = null) {
    if (origin === 'remote' || origin === 'local-cleanup') {
        return true;
    }

    return Boolean(localProvider && origin === localProvider);
}

export function hasStatusSnapshotChanged(prev, next) {
    if (!prev || !next) return true;

    return (
        prev.status !== next.status
        || prev.pendingCount !== next.pendingCount
        || Boolean(prev.ready) !== Boolean(next.ready)
        || (prev.lastSyncedAt || null) !== (next.lastSyncedAt || null)
        || (prev.lastError || null) !== (next.lastError || null)
    );
}

export function shouldReconnectListener({
    hasActiveListener = false,
    isListenerAlive = false,
    listenerConnectedAt = 0,
    now = Date.now(),
    stallMs = 15000,
} = {}) {
    if (!hasActiveListener) {
        return true;
    }

    if (!isListenerAlive && listenerConnectedAt > 0 && now - listenerConnectedAt >= stallMs) {
        return true;
    }

    return false;
}
