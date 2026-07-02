import fs from 'node:fs';
import * as Y from 'yjs';
import {
    commitEncodedState,
    fetchFirestoreDoc,
    getStateMeta,
    loadBase64State,
    sleep,
} from '../../functions/api/_flowData/firestoreRest.js';
import {
    formatTodoItem,
    listTodosFromDoc,
    restoreYDoc,
    updateTodo,
} from '../../functions/api/_flowData/todoDomain.js';

const DEFAULT_INFO_ENV_PATH = '/Users/kang/Documents/info/.env';
const DEFAULT_FIREBASE_WEB_API_KEY = 'AIzaSyA20FrNmdIPE2Sb9r97s7cj2w6MLYgcB_M';
const DEFAULT_FLOW_DOC_ID = 'flowstudio_v1';
const MAX_WRITE_ATTEMPTS = 4;

export function loadEnvFile(filePath = process.env.INFO_ENV_PATH || DEFAULT_INFO_ENV_PATH) {
    if (!fs.existsSync(filePath)) return;

    const text = fs.readFileSync(filePath, 'utf8');
    text.split(/\r?\n/).forEach((rawLine) => {
        let line = rawLine.trim();
        if (!line || line.startsWith('#')) return;
        if (line.startsWith('export ')) line = line.slice('export '.length).trim();

        const splitIndex = line.indexOf('=');
        if (splitIndex < 1) return;

        const key = line.slice(0, splitIndex).trim();
        const value = line.slice(splitIndex + 1).trim().replace(/^['"]|['"]$/g, '');
        if (key && process.env[key] === undefined) process.env[key] = value;
    });
}

export function requireConfig(name, fallbackNames = []) {
    const names = [name, ...fallbackNames];
    for (const key of names) {
        const value = process.env[key];
        if (value && value.trim()) return value.split(',')[0].trim();
    }
    throw new Error(`Missing required config: ${names.join(' or ')}`);
}

async function exchangeFlowAiKey(flowKey) {
    const firebaseWebApiKey = process.env.FIREBASE_WEB_API_KEY || DEFAULT_FIREBASE_WEB_API_KEY;
    const response = await fetch(
        `https://securetoken.googleapis.com/v1/token?key=${encodeURIComponent(firebaseWebApiKey)}`,
        {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: new URLSearchParams({
                grant_type: 'refresh_token',
                refresh_token: flowKey,
            }).toString(),
        }
    );

    const payload = await response.json().catch(() => ({}));
    if (!response.ok || !payload.id_token || !payload.user_id) {
        throw new Error(payload?.error?.message || 'Failed to exchange Flow AI key.');
    }

    return {
        firestoreToken: payload.id_token,
        userId: payload.user_id,
    };
}

function isConflictError(error) {
    return (
        error?.status === 409 ||
        error?.status === 412 ||
        error?.code === 'ABORTED' ||
        error?.code === 'FAILED_PRECONDITION' ||
        /precondition|conflict|concurrent/i.test(error?.message || '')
    );
}

export async function loadFlowSnapshot({ mode = 'pending' } = {}) {
    loadEnvFile();

    const flowKey = requireConfig('FLOW_AI_KEY');
    const docId = process.env.FLOW_DOC_ID || process.env.FLOW_AI_DOC_ID || DEFAULT_FLOW_DOC_ID;
    const auth = await exchangeFlowAiKey(flowKey);
    const stateDoc = await fetchFirestoreDoc({
        token: auth.firestoreToken,
        userId: auth.userId,
        roomId: docId,
    });
    const base64State = stateDoc
        ? await loadBase64State({
            token: auth.firestoreToken,
            userId: auth.userId,
            roomId: docId,
            stateDoc,
        })
        : '';

    const yDoc = restoreYDoc(base64State);
    return {
        ...auth,
        docId,
        yDoc,
        todos: listTodosFromDoc(yDoc, mode).map((todo, index) => formatTodoItem(todo, index)),
        meta: stateDoc ? getStateMeta(stateDoc) : {
            encoding: 'inline-base64',
            chunkCount: 0,
            version: 0,
            updateTime: '',
        },
    };
}

export async function loadFlowTodos({ mode = 'pending' } = {}) {
    const snapshot = await loadFlowSnapshot({ mode });
    return snapshot.todos;
}

async function commitSnapshot(snapshot, sessionId) {
    const encodedState = Y.encodeStateAsUpdate(snapshot.yDoc);
    return commitEncodedState({
        token: snapshot.firestoreToken,
        userId: snapshot.userId,
        roomId: snapshot.docId,
        encodedState,
        previousMeta: snapshot.meta,
        sessionId,
    });
}

export async function markFlowTodosCompleted(ids = []) {
    const uniqueIds = Array.from(new Set(ids.map((id) => String(id || '').trim()).filter(Boolean)));
    if (uniqueIds.length === 0) {
        return { updated: 0, ids: [] };
    }

    let lastError = null;
    for (let attempt = 1; attempt <= MAX_WRITE_ATTEMPTS; attempt += 1) {
        try {
            const snapshot = await loadFlowSnapshot({ mode: 'all' });
            const allTodosById = new Map(snapshot.todos.map((todo) => [todo.id, todo]));
            const idsToUpdate = uniqueIds.filter((id) => {
                const todo = allTodosById.get(id);
                return todo && !todo.completed;
            });

            if (idsToUpdate.length === 0) {
                return { updated: 0, ids: [] };
            }

            idsToUpdate.forEach((id) => {
                updateTodo(snapshot.yDoc, id, { completed: true });
            });
            await commitSnapshot(snapshot, 'flow-reminders-sync');
            return { updated: idsToUpdate.length, ids: idsToUpdate };
        } catch (error) {
            lastError = error;
            if (isConflictError(error) && attempt < MAX_WRITE_ATTEMPTS) {
                await sleep(250 * attempt);
                continue;
            }
            throw error;
        }
    }

    throw lastError || new Error('Failed to mark Flow todos completed.');
}
