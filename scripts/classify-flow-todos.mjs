import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import * as Y from 'yjs';
import {
    commitEncodedState,
    fetchFirestoreDoc,
    getStateMeta,
    loadBase64State,
} from '../functions/api/_flowData/firestoreRest.js';
import {
    formatTodoItem,
    listTodosFromDoc,
    restoreYDoc,
    updateTodo,
} from '../functions/api/_flowData/todoDomain.js';
import { TODO_CLASSIFICATION_SYSTEM_PROMPT } from '../src/features/lifecycle/domain/todoClassificationDefinitions.js';

const INFO_ENV_PATH = process.env.INFO_ENV_PATH || '/Users/kang/Documents/info/.env';
const DATA_DIR = process.env.FLOW_CLASSIFY_DATA_DIR || '/Users/kang/Documents/info/data/flow_todo_classification';
const CACHE_PATH = process.env.FLOW_CLASSIFY_CACHE_PATH || path.join(DATA_DIR, 'cache.json');
const REPORT_DIR = process.env.FLOW_CLASSIFY_REPORT_DIR || path.join(DATA_DIR, 'runs');
const FIREBASE_WEB_API_KEY = process.env.FIREBASE_WEB_API_KEY || 'AIzaSyA20FrNmdIPE2Sb9r97s7cj2w6MLYgcB_M';
const FLOW_DOC_ID = process.env.FLOW_DOC_ID || process.env.FLOW_AI_DOC_ID || 'flowstudio_v1';
const GOOGLE_BASE = process.env.GOOGLE_VERTEX_BASE || 'https://aiplatform.googleapis.com/v1/publishers/google';
const MODEL = process.env.FLOW_CLASSIFY_MODEL || 'gemini-3.5-flash';
const BATCH_SIZE = Number.parseInt(process.env.FLOW_CLASSIFY_BATCH_SIZE || '80', 10);
const CONCURRENCY = Number.parseInt(process.env.FLOW_CLASSIFY_CONCURRENCY || '5', 10);
const MAX_RETRIES = Number.parseInt(process.env.FLOW_CLASSIFY_MAX_RETRIES || '4', 10);
const REQUEST_TIMEOUT_MS = Number.parseInt(process.env.FLOW_CLASSIFY_REQUEST_TIMEOUT_MS || '180000', 10);
const HISTORY_MAX_OUTPUT_TOKENS = Number.parseInt(process.env.FLOW_CLASSIFY_HISTORY_MAX_OUTPUT_TOKENS || '16384', 10);
const BATCH_MAX_OUTPUT_TOKENS = Number.parseInt(process.env.FLOW_CLASSIFY_BATCH_MAX_OUTPUT_TOKENS || '16384', 10);
const EXPLICIT_THINKING_BUDGET = process.env.FLOW_CLASSIFY_THINKING_BUDGET === undefined
    ? null
    : Number.parseInt(process.env.FLOW_CLASSIFY_THINKING_BUDGET, 10);

const args = new Set(process.argv.slice(2));
const isDryRun = args.has('--dry-run');
const reclassifyAll = args.has('--reclassify-all');
const skipHistoryRefresh = args.has('--skip-history-refresh');
const resetClassifications = args.has('--reset-classifications');
const sampleSizeArg = process.argv.find((arg) => arg.startsWith('--sample-size='));
const sampleSize = sampleSizeArg
    ? Number.parseInt(sampleSizeArg.split('=')[1], 10)
    : Number.parseInt(process.env.FLOW_CLASSIFY_SAMPLE_SIZE || '0', 10);
let firestoreAuthCache = null;

function loadEnvFile(filePath) {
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

function requireConfig(name, fallbackNames = []) {
    const names = [name, ...fallbackNames];
    for (const key of names) {
        const value = process.env[key];
        if (value && value.trim()) return value.split(',')[0].trim();
    }
    throw new Error(`Missing required config: ${names.join(' or ')}`);
}

function getConfigList(name, fallbackNames = []) {
    const names = [name, ...fallbackNames];
    for (const key of names) {
        const value = process.env[key];
        const items = String(value || '').split(',').map((item) => item.trim()).filter(Boolean);
        if (items.length > 0) return items;
    }
    return [];
}

function getCredentialKind(value = '') {
    if (value.startsWith('AQ.')) return 'vertex-api-key';
    if (value.startsWith('AIza')) return 'google-api-key';
    if (value.startsWith('ya29.')) return 'oauth-token';
    if (value.startsWith('sk-')) return 'openai-compatible-key';
    return 'unknown';
}

function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

function stableHash(value) {
    return crypto.createHash('sha256').update(JSON.stringify(value)).digest('hex');
}

function chunkArray(items, size) {
    const chunks = [];
    for (let index = 0; index < items.length; index += size) chunks.push(items.slice(index, index + size));
    return chunks;
}

function ensureDir(dirPath) {
    fs.mkdirSync(dirPath, { recursive: true });
}

function readCache() {
    if (!fs.existsSync(CACHE_PATH)) return { version: 1, items: {}, historyFrame: null };
    try {
        return JSON.parse(fs.readFileSync(CACHE_PATH, 'utf8'));
    } catch {
        return { version: 1, items: {}, historyFrame: null };
    }
}

function writeCache(cache) {
    ensureDir(path.dirname(CACHE_PATH));
    fs.writeFileSync(CACHE_PATH, JSON.stringify(cache, null, 2), 'utf8');
}

async function fetchJsonWithRetry(url, init = {}, label = 'request') {
    let lastError = null;
    for (let attempt = 1; attempt <= MAX_RETRIES; attempt += 1) {
        try {
            const response = await fetch(url, {
                ...init,
                signal: init.signal || AbortSignal.timeout(REQUEST_TIMEOUT_MS),
            });
            const text = await response.text();
            let data = {};
            try {
                data = text ? JSON.parse(text) : {};
            } catch (error) {
                lastError = new Error(`${label} returned non-JSON HTTP ${response.status}: ${text.slice(0, 500)}`);
                if (![429, 500, 502, 503, 504].includes(response.status)) break;
                await sleep(750 * attempt);
                continue;
            }
            if (response.ok) return data;
            lastError = new Error(`${label} failed HTTP ${response.status}: ${text.slice(0, 500)}`);
            if (![409, 412, 429, 500, 502, 503, 504].includes(response.status)) break;
        } catch (error) {
            lastError = error;
        }
        const isQuotaError = /429|RESOURCE_EXHAUSTED|exhausted/i.test(lastError?.message || '');
        await sleep(isQuotaError ? Math.min(60_000, 12_000 * attempt) : 750 * attempt);
    }
    throw lastError || new Error(`${label} failed`);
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

async function getFirestoreAuth(flowKey) {
    if (
        firestoreAuthCache?.flowKey === flowKey &&
        firestoreAuthCache?.expiresAt > Date.now() + 60_000
    ) {
        return firestoreAuthCache;
    }

    const data = await fetchJsonWithRetry(
        `https://securetoken.googleapis.com/v1/token?key=${encodeURIComponent(FIREBASE_WEB_API_KEY)}`,
        {
            method: 'POST',
            headers: {
                'Content-Type': 'application/x-www-form-urlencoded',
            },
            body: new URLSearchParams({
                grant_type: 'refresh_token',
                refresh_token: flowKey,
            }).toString(),
        },
        'exchange Flow AI key'
    );

    if (!data.id_token || !data.user_id) {
        throw new Error('Flow AI key exchange did not return Firebase credentials.');
    }

    firestoreAuthCache = {
        flowKey,
        firestoreToken: data.id_token,
        userId: data.user_id,
        docId: FLOW_DOC_ID,
        expiresAt: Date.now() + Math.max(60, Number(data.expires_in) || 3600) * 1000,
    };
    return firestoreAuthCache;
}

async function loadTodoSnapshot(flowKey) {
    const auth = await getFirestoreAuth(flowKey);
    const stateDoc = await fetchFirestoreDoc({
        token: auth.firestoreToken,
        userId: auth.userId,
        roomId: auth.docId,
    });

    const base64State = stateDoc
        ? await loadBase64State({
            token: auth.firestoreToken,
            userId: auth.userId,
            roomId: auth.docId,
            stateDoc,
        })
        : '';

    const yDoc = restoreYDoc(base64State);
    const todos = listTodosFromDoc(yDoc, 'all').map((todo, index) => formatTodoItem(todo, index));

    return {
        ...auth,
        stateDoc,
        yDoc,
        todos,
        meta: stateDoc ? getStateMeta(stateDoc) : {
            encoding: 'inline-base64',
            chunkCount: 0,
            version: 0,
            updateTime: '',
        },
    };
}

async function fetchAllTodos(flowKey) {
    const snapshot = await loadTodoSnapshot(flowKey);
    return snapshot.todos;
}

function textOf(item) {
    return String(item.normalizedContent || item.content || '').replace(/\s+/g, ' ').trim();
}

function isCompleted(item) {
    const value = item.completed;
    return value === true || value === 1 || value === '1' || value === 'true';
}

function normalizeAiClass(value) {
    if (value === 'ai_high' || value === 'ai_mid') return 'ai_involved';
    if (value === 'self') return 'user_done';
    if (['ai_done', 'ai_involved', 'user_done'].includes(value)) return value;
    return 'unclassified';
}

function normalizeConflictClass(value) {
    if (value === 'major_conflict' || value === 'minor_conflict') return value;
    return 'conflict_unclassified';
}

function normalizeModelAiClass(value) {
    const rawValue = String(value || '').trim();
    if (rawValue === 'AI完成' || rawValue === 'ai_done') return 'ai_done';
    if (rawValue === 'AI介入' || rawValue === 'AI接触' || rawValue === 'ai_involved') return 'ai_involved';
    if (rawValue === '自己完成' || rawValue === 'user_done') return 'user_done';
    return '';
}

function normalizeModelConflictClass(value) {
    const rawValue = String(value || '').trim();
    if (rawValue === '主要矛盾' || rawValue === 'major_conflict') return 'major_conflict';
    if (rawValue === '次要矛盾' || rawValue === 'minor_conflict') return 'minor_conflict';
    return '';
}

function todoFingerprint(item) {
    return stableHash({
        content: textOf(item),
        note: item.note || '',
        completed: isCompleted(item),
        subcategory: item.subcategory || '',
    });
}

function compactTodo(item, index) {
    return {
        n: index + 1,
        id: item.id,
        done: isCompleted(item),
        ai: normalizeAiClass(item.aiAssistClass),
        conflict: normalizeConflictClass(item.conflictClass || item.aiAssistClass),
        text: textOf(item),
    };
}

function historyFingerprint(todos) {
    return stableHash(todos.map((item, index) => ({
        n: index + 1,
        id: item.id,
        done: isCompleted(item),
        text: textOf(item),
        note: item.note || '',
        subcategory: item.subcategory || '',
        createdAt: item.createdAt || null,
        timestamp: item.timestamp || null,
    })));
}

function selectTodosForClassification(todos, cache) {
    if (reclassifyAll) return todos;

    return todos.filter((item) => {
        const cached = cache.items?.[item.id];
        const fingerprint = todoFingerprint(item);
        if (!cached || cached.fingerprint !== fingerprint) return true;
        if (normalizeAiClass(item.aiAssistClass) === 'unclassified') return true;
        if (normalizeConflictClass(item.conflictClass) === 'conflict_unclassified') return true;
        return false;
    });
}

function applySampleSize(targets) {
    if (!Number.isFinite(sampleSize) || sampleSize <= 0 || targets.length <= sampleSize) return targets;
    return targets.slice(-sampleSize);
}

function extractGeminiText(data) {
    const texts = [];
    for (const candidate of data.candidates || []) {
        for (const part of candidate.content?.parts || []) {
            if (part?.text) texts.push(part.text);
        }
    }
    return texts.join('').trim();
}

function parseJsonText(text) {
    const cleaned = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '');
    try {
        return JSON.parse(cleaned);
    } catch {
        const start = cleaned.indexOf('{');
        const end = cleaned.lastIndexOf('}');
        if (start >= 0 && end > start) return JSON.parse(cleaned.slice(start, end + 1));
        throw new Error(`Model did not return JSON: ${cleaned.slice(0, 300)}`);
    }
}

async function callGemini({ googleKey, system, user, maxOutputTokens = 8192, label }) {
    const url = `${GOOGLE_BASE}/models/${encodeURIComponent(MODEL)}:generateContent`;
    let lastError = null;

    for (let attempt = 1; attempt <= MAX_RETRIES; attempt += 1) {
        try {
            const generationConfig = {
                temperature: 1.0,
                maxOutputTokens,
                responseMimeType: 'application/json',
            };
            if (Number.isFinite(EXPLICIT_THINKING_BUDGET)) {
                generationConfig.thinkingConfig = { thinkingBudget: EXPLICIT_THINKING_BUDGET };
            }

            const data = await fetchJsonWithRetry(url, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'x-goog-api-key': googleKey,
                },
                body: JSON.stringify({
                    systemInstruction: { parts: [{ text: system }] },
                    contents: [{ role: 'user', parts: [{ text: user }] }],
                    generationConfig,
                }),
            }, label);
            const text = extractGeminiText(data);
            if (!text) throw new Error(`${label} returned empty text`);
            return parseJsonText(text);
        } catch (error) {
            lastError = error;
            if (attempt < MAX_RETRIES) {
                console.warn(`[retry] ${label} attempt=${attempt}: ${error.message}`);
                const isQuotaError = /429|RESOURCE_EXHAUSTED|exhausted/i.test(error?.message || '');
                await sleep(isQuotaError ? Math.min(90_000, 20_000 * attempt) : 1200 * attempt);
            }
        }
    }
    throw lastError || new Error(`${label} failed`);
}

function buildSystemPrompt() {
    return TODO_CLASSIFICATION_SYSTEM_PROMPT;
}

async function buildHistoryFrame({ googleKey, todos, cache }) {
    const currentHistoryFingerprint = historyFingerprint(todos);
    const cachedHistoryIsCurrent = Boolean(
        cache.historyFrame
        && (!cache.historyFingerprint || cache.historyFingerprint === currentHistoryFingerprint)
    );
    if (skipHistoryRefresh && cachedHistoryIsCurrent) {
        return {
            historyFrame: cache.historyFrame,
            historyFingerprint: currentHistoryFingerprint,
            usedCachedHistory: true,
        };
    }

    const user = JSON.stringify({
        task: '读取用户完整历史待办，提炼本次自动分类需要依据的人生阶段、主要矛盾判断标准、次要矛盾判断标准、AI介入判断标准。只输出 JSON。',
        output_schema: {
            lifeStage: 'string',
            principalContradiction: 'string',
            majorSignals: ['string'],
            minorSignals: ['string'],
            aiDoneSignals: ['string'],
            aiInvolvedSignals: ['string'],
            userDoneSignals: ['string'],
            cautions: ['string'],
        },
        todos: todos.map(compactTodo),
    });

    try {
        const historyFrame = await callGemini({
            googleKey,
            system: buildSystemPrompt(),
            user,
            maxOutputTokens: HISTORY_MAX_OUTPUT_TOKENS,
            label: 'history frame',
        });
        return {
            historyFrame,
            historyFingerprint: currentHistoryFingerprint,
            usedCachedHistory: false,
        };
    } catch (error) {
        const isQuotaError = /429|RESOURCE_EXHAUSTED|exhausted/i.test(error?.message || '');
        if (isQuotaError && cachedHistoryIsCurrent) {
            console.warn('[history] using cached full-history frame after quota error');
            return {
                historyFrame: cache.historyFrame,
                historyFingerprint: currentHistoryFingerprint,
                usedCachedHistory: true,
            };
        }
        throw error;
    }
}

async function classifyBatchOnce({ googleKey, historyFrame, batch, offset, total }) {
    const expectedIds = new Set(batch.map((item) => item.id));
    const user = JSON.stringify({
        task: '根据完整历史分析框架，对本批待办逐条输出 AI 介入程度和主次矛盾分类。',
        historyFrame,
        output_schema: {
            items: [
                {
                    id: 'todo id',
                    aiAssistClass: 'ai_done | ai_involved | user_done',
                    conflictClass: 'major_conflict | minor_conflict',
                },
            ],
        },
        batch: { offset, count: batch.length, total },
        todos: batch.map((item, index) => compactTodo(item, offset + index)),
    });

    const parsed = await callGemini({
        googleKey,
        system: buildSystemPrompt(),
        user,
        maxOutputTokens: BATCH_MAX_OUTPUT_TOKENS,
        label: `classify ${offset}`,
    });

    const parsedItems = Array.isArray(parsed)
        ? parsed
        : parsed.items || parsed.classifications || parsed.results || parsed.todos;
    if (!Array.isArray(parsedItems)) {
        throw new Error(`classify ${offset} missing items array; keys=${Object.keys(parsed || {}).join(',')}`);
    }

    const result = new Map();
    parsedItems.forEach((row) => {
        const id = String(row?.id || '').trim();
        const aiAssistClass = normalizeModelAiClass(row?.aiAssistClass || row?.aiClass || row?.ai || row?.aiCategory);
        const conflictClass = normalizeModelConflictClass(row?.conflictClass || row?.contradictionClass || row?.conflict || row?.contradiction);
        if (
            expectedIds.has(id)
            && ['ai_done', 'ai_involved', 'user_done'].includes(aiAssistClass)
            && ['major_conflict', 'minor_conflict'].includes(conflictClass)
        ) {
            result.set(id, { aiAssistClass, conflictClass });
        }
    });

    if (result.size !== expectedIds.size) {
        throw new Error(`classify ${offset} returned ${result.size}/${expectedIds.size} valid ids`);
    }

    console.log(`[classified] offset=${offset} count=${batch.length}`);
    return result;
}

async function classifyBatch(options) {
    let lastError = null;
    for (let attempt = 1; attempt <= MAX_RETRIES; attempt += 1) {
        try {
            return await classifyBatchOnce(options);
        } catch (error) {
            lastError = error;
            if (attempt < MAX_RETRIES) {
                console.warn(`[retry] classify ${options.offset} validation attempt=${attempt}: ${error.message}`);
                await sleep(1500 * attempt);
                continue;
            }
            throw error;
        }
    }
    if (options.batch.length > 1) {
        const midpoint = Math.ceil(options.batch.length / 2);
        const leftBatch = options.batch.slice(0, midpoint);
        const rightBatch = options.batch.slice(midpoint);
        console.warn(`[split] classify ${options.offset} size=${options.batch.length}: ${lastError?.message || 'validation failed'}`);
        const leftResult = await classifyBatch({
            ...options,
            batch: leftBatch,
        });
        const rightResult = await classifyBatch({
            ...options,
            batch: rightBatch,
            offset: options.offset + leftBatch.length,
        });
        return new Map([...leftResult, ...rightResult]);
    }
    throw lastError || new Error(`classify ${options.offset} failed`);
}

async function mapConcurrent(items, limit, mapper) {
    const results = new Array(items.length);
    let nextIndex = 0;

    async function worker() {
        for (;;) {
            const index = nextIndex;
            nextIndex += 1;
            if (index >= items.length) return;
            results[index] = await mapper(items[index], index);
        }
    }

    await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
    return results;
}

async function writeClassifications({ flowKey, classifications }) {
    const operations = Array.from(classifications.entries()).map(([id, updates]) => ({
        type: 'update',
        id,
        updates,
    }));

    let updated = 0;
    const chunks = chunkArray(operations, 50);
    for (let index = 0; index < chunks.length; index += 1) {
        let lastError = null;
        for (let attempt = 1; attempt <= MAX_RETRIES; attempt += 1) {
            try {
                const snapshot = await loadTodoSnapshot(flowKey);
                let chunkUpdated = 0;
                chunks[index].forEach((operation) => {
                    updateTodo(snapshot.yDoc, operation.id, operation.updates);
                    chunkUpdated += 1;
                });

                const encodedState = Y.encodeStateAsUpdate(snapshot.yDoc);
                await commitEncodedState({
                    token: snapshot.firestoreToken,
                    userId: snapshot.userId,
                    roomId: snapshot.docId,
                    encodedState,
                    previousMeta: snapshot.meta,
                    sessionId: 'flow-ai-classifier',
                });

                updated += chunkUpdated;
                console.log(`[updated] batch=${index} count=${chunkUpdated}`);
                lastError = null;
                break;
            } catch (error) {
                lastError = error;
                if (isConflictError(error) && attempt < MAX_RETRIES) {
                    console.warn(`[retry] write ${index} conflict attempt=${attempt}: ${error.message}`);
                    await sleep(350 * attempt);
                    continue;
                }
                if (attempt < MAX_RETRIES && /fetch|network|timeout|503|429/i.test(error?.message || '')) {
                    console.warn(`[retry] write ${index} attempt=${attempt}: ${error.message}`);
                    await sleep(750 * attempt);
                    continue;
                }
                throw error;
            }
        }

        if (lastError) throw lastError;
    }
    return updated;
}

function buildResetClassifications(todos) {
    return new Map(todos.map((todo) => [
        todo.id,
        {
            aiAssistClass: 'unclassified',
            conflictClass: 'conflict_unclassified',
        },
    ]));
}

function buildStats(todos) {
    const stats = {
        total: todos.length,
        completed: 0,
        pending: 0,
        aiDone: 0,
        aiInvolved: 0,
        userDone: 0,
        aiUnclassified: 0,
        major: 0,
        minor: 0,
        conflictUnclassified: 0,
    };

    todos.forEach((todo) => {
        if (isCompleted(todo)) stats.completed += 1;
        else stats.pending += 1;

        const ai = normalizeAiClass(todo.aiAssistClass);
        if (ai === 'ai_done') stats.aiDone += 1;
        else if (ai === 'ai_involved') stats.aiInvolved += 1;
        else if (ai === 'user_done') stats.userDone += 1;
        else stats.aiUnclassified += 1;

        const conflict = normalizeConflictClass(todo.conflictClass || todo.aiAssistClass);
        if (conflict === 'major_conflict') stats.major += 1;
        else if (conflict === 'minor_conflict') stats.minor += 1;
        else stats.conflictUnclassified += 1;
    });

    const classified = stats.major + stats.minor;
    stats.majorRatio = classified > 0 ? Number(((stats.major / classified) * 100).toFixed(2)) : 0;
    stats.minorRatio = classified > 0 ? Number(((stats.minor / classified) * 100).toFixed(2)) : 0;
    return stats;
}

function updateCache({ cache, todos, classifications, historyFrame, historyFingerprint: nextHistoryFingerprint }) {
    const nextItems = {};
    todos.forEach((todo) => {
        const modelUpdates = classifications.get(todo.id);
        nextItems[todo.id] = {
            fingerprint: todoFingerprint(todo),
            aiAssistClass: modelUpdates?.aiAssistClass || normalizeAiClass(todo.aiAssistClass),
            conflictClass: modelUpdates?.conflictClass || normalizeConflictClass(todo.conflictClass || todo.aiAssistClass),
            seenAt: new Date().toISOString(),
        };
    });

    return {
        ...cache,
        version: 2,
        updatedAt: new Date().toISOString(),
        model: MODEL,
        historyFrame,
        historyFingerprint: nextHistoryFingerprint,
        items: nextItems,
    };
}

function writeReport(report) {
    ensureDir(REPORT_DIR);
    const reportPath = path.join(REPORT_DIR, `${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
    fs.writeFileSync(reportPath, JSON.stringify(report, null, 2), 'utf8');
    return reportPath;
}

function buildClassifiedPreview(todos, classifications, limit = 100) {
    return todos
        .filter((todo) => classifications.has(todo.id))
        .slice(0, limit)
        .map((todo) => ({
            id: todo.id,
            completed: isCompleted(todo),
            content: textOf(todo),
            ...classifications.get(todo.id),
        }));
}

async function main() {
    loadEnvFile(INFO_ENV_PATH);
    const flowKey = requireConfig('FLOW_AI_KEY');
    const cache = readCache();

    const todos = await fetchAllTodos(flowKey);

    if (resetClassifications) {
        const resetUpdates = buildResetClassifications(todos);
        console.log(`[reset] todos=${todos.length} dryRun=${isDryRun}`);
        const updated = isDryRun ? 0 : await writeClassifications({ flowKey, classifications: resetUpdates });
        const finalTodos = isDryRun
            ? todos.map((todo) => ({ ...todo, ...(resetUpdates.get(todo.id) || {}) }))
            : await fetchAllTodos(flowKey);

        if (!isDryRun) {
            writeCache({
                ...cache,
                version: 2,
                updatedAt: new Date().toISOString(),
                model: MODEL,
                historyFrame: null,
                historyFingerprint: null,
                items: {},
            });
        }

        const report = {
            ranAt: new Date().toISOString(),
            model: MODEL,
            dryRun: isDryRun,
            resetClassifications: true,
            totalTodos: todos.length,
            updated,
            stats: buildStats(finalTodos),
        };
        const reportPath = writeReport(report);
        console.log(JSON.stringify({ reset: true, updated, stats: report.stats, reportPath }, null, 2));
        return;
    }

    const googleKeys = getConfigList('GOOGLE_API_KEYS', ['GEMINI_API_KEYS', 'GOOGLE_API_KEY', 'GEMINI_API_KEY', 'AI_API_KEY']);
    const googleKey = googleKeys[0];
    if (!googleKey) throw new Error('Missing required config: GOOGLE_API_KEYS or GEMINI_API_KEYS or GOOGLE_API_KEY or GEMINI_API_KEY or AI_API_KEY');
    const rawTargets = selectTodosForClassification(todos, cache);
    const targets = applySampleSize(rawTargets);
    console.log(`[fetch] todos=${todos.length} targets=${targets.length}/${rawTargets.length} model=${MODEL} keyCount=${googleKeys.length} keyKind=${getCredentialKind(googleKey)} concurrency=${CONCURRENCY} batchSize=${BATCH_SIZE} sampleSize=${sampleSize || 0} dryRun=${isDryRun} reclassifyAll=${reclassifyAll}`);

    const historyResult = await buildHistoryFrame({ googleKey, todos, cache });
    const { historyFrame, historyFingerprint: nextHistoryFingerprint, usedCachedHistory } = historyResult;
    console.log(`[history] ${usedCachedHistory ? 'cached ' : ''}${historyFrame.principalContradiction || 'ready'}`);
    if (!isDryRun) {
        writeCache({
            ...cache,
            version: 2,
            updatedAt: new Date().toISOString(),
            model: MODEL,
            historyFrame,
            historyFingerprint: nextHistoryFingerprint,
            items: cache.items || {},
        });
    }

    const classifications = new Map();
    if (targets.length > 0) {
        const batches = chunkArray(targets, BATCH_SIZE);
        const batchResults = await mapConcurrent(batches, CONCURRENCY, (batch, index) => (
            classifyBatch({
                googleKey,
                historyFrame,
                batch,
                offset: index * BATCH_SIZE,
                total: targets.length,
            })
        ));
        batchResults.forEach((result) => result.forEach((value, key) => classifications.set(key, value)));
    }

    if (classifications.size !== targets.length) {
        throw new Error(`classification size mismatch: ${classifications.size}/${targets.length}`);
    }

    let updated = 0;
    if (!isDryRun && classifications.size > 0) {
        updated = await writeClassifications({ flowKey, classifications });
    }

    const finalTodos = isDryRun
        ? todos.map((todo) => ({ ...todo, ...(classifications.get(todo.id) || {}) }))
        : await fetchAllTodos(flowKey);

    if (!isDryRun) {
        writeCache(updateCache({
            cache,
            todos: finalTodos,
            classifications,
            historyFrame,
            historyFingerprint: nextHistoryFingerprint,
        }));
    }

    const report = {
        ranAt: new Date().toISOString(),
        model: MODEL,
        dryRun: isDryRun,
        reclassifyAll,
        sampleSize: sampleSize || 0,
        rawTargets: rawTargets.length,
        totalTodos: todos.length,
        classifiedTargets: targets.length,
        updated,
        usedCachedHistory,
        historyFrame,
        stats: buildStats(finalTodos),
        classifiedPreview: buildClassifiedPreview(finalTodos, classifications),
    };
    const reportPath = writeReport(report);
    console.log(JSON.stringify({ updated, targets: targets.length, rawTargets: rawTargets.length, usedCachedHistory, stats: report.stats, reportPath }, null, 2));
}

main().catch((error) => {
    console.error(error);
    process.exit(1);
});
