// Restore the November Firestore transport behavior. Firebase uses bearer tokens,
// so the watch stream does not need ambient Google cookies.
const installed = new WeakSet();
function isFirestore(url) {
    try { return new URL(url).origin === 'https://firestore.googleapis.com'; }
    catch { return false; }
}

export function installFirestoreRequests(scope) {
    if (!scope || installed.has(scope)) return;
    installed.add(scope);
    const fetch = scope.fetch;
    if (fetch) {
        scope.fetch = function (input, init) {
            const url = typeof input === 'string' ? input : input?.url || input?.href;
            if (!isFirestore(url)) return fetch.call(this, input, init);
            return fetch.call(this, input, { ...init, credentials: 'omit' });
        };
    }
    const xhr = scope.XMLHttpRequest?.prototype;
    if (!xhr) return;
    const targets = new WeakSet();
    const { open, send } = xhr;
    xhr.open = function (method, url, ...args) {
        if (isFirestore(url)) targets.add(this);
        else targets.delete(this);
        return open.call(this, method, url, ...args);
    };
    xhr.send = function (...args) {
        if (targets.has(this) && this.withCredentials) this.withCredentials = false;
        return send.apply(this, args);
    };
}
