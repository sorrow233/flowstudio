import { withTimeout } from './syncLogic.js';
import { syncFailure } from './syncErrors.js';

// Time out an idle connection, not an active large download.
export async function fetchJson(url, token, idleMs = 10000) {
    const controller = new AbortController();
    let timer;
    const reset = () => {
        clearTimeout(timer);
        timer = setTimeout(() => controller.abort(), idleMs);
    };
    reset();
    try {
        const response = await fetch(url, {
            method: 'GET',
            cache: 'no-store', signal: controller.signal, redirect: 'error',
            headers: { Authorization: 'Bearer ' + token },
        });
        if (!response.ok) throw Object.assign(new Error('HTTP ' + response.status), { status: response.status });
        if (!response.body?.getReader) return await response.json();
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let text = '';
        for (;;) {
            reset();
            const { value, done } = await reader.read();
            if (done) return JSON.parse(text + decoder.decode());
            text += decoder.decode(value, { stream: true });
        }
    } finally {
        clearTimeout(timer);
    }
}

export function authenticatedRequest(auth, uid) {
    return async (url, refresh = false) => {
        const user = auth.currentUser;
        if (user?.uid !== uid) throw syncFailure('检查当前账号', new Error());
        let token;
        try {
            token = await withTimeout(user.getIdToken(refresh), 10000);
        } catch (error) {
            throw syncFailure('刷新登录凭证', error);
        }
        if (auth.currentUser?.uid !== uid) throw syncFailure('检查当前账号', new Error());
        return fetchJson(url, token);
    };
}
