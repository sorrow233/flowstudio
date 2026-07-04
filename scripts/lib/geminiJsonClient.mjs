import { getConfigList, loadEnvFile } from './flowScriptConfig.mjs';

const DEFAULT_GOOGLE_BASE = 'https://aiplatform.googleapis.com/v1/publishers/google';
const DEFAULT_MODEL = 'gemini-3.5-flash';

function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

function parseNumber(value, fallback) {
    const parsed = Number.parseInt(value, 10);
    return Number.isFinite(parsed) ? parsed : fallback;
}

function getCredentialKind(value = '') {
    if (value.startsWith('AQ.')) return 'vertex-api-key';
    if (value.startsWith('AIza')) return 'google-api-key';
    if (value.startsWith('ya29.')) return 'oauth-token';
    if (value.startsWith('sk-')) return 'openai-compatible-key';
    return 'unknown';
}

function extractGeminiText(data) {
    const texts = [];
    for (const candidate of data?.candidates || []) {
        for (const part of candidate?.content?.parts || []) {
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
        const objectStart = cleaned.indexOf('{');
        if (objectStart >= 0) {
            for (let end = cleaned.lastIndexOf('}'); end > objectStart; end = cleaned.lastIndexOf('}', end - 1)) {
                try {
                    return JSON.parse(cleaned.slice(objectStart, end + 1));
                } catch {
                    // Try the previous closing brace; Gemini can append a second JSON object.
                }
            }
        }

        const arrayStart = cleaned.indexOf('[');
        if (arrayStart >= 0) {
            for (let end = cleaned.lastIndexOf(']'); end > arrayStart; end = cleaned.lastIndexOf(']', end - 1)) {
                try {
                    return JSON.parse(cleaned.slice(arrayStart, end + 1));
                } catch {
                    // Try the previous closing bracket.
                }
            }
        }

        throw new Error(`Model did not return JSON: ${cleaned.slice(0, 300)}`);
    }
}

async function fetchJsonWithRetry(url, init, options) {
    const { label, maxRetries, requestTimeoutMs } = options;
    let lastError = null;

    for (let attempt = 1; attempt <= maxRetries; attempt += 1) {
        try {
            const response = await fetch(url, {
                ...init,
                signal: init.signal || AbortSignal.timeout(requestTimeoutMs),
            });
            const text = await response.text();
            const data = text ? JSON.parse(text) : {};
            if (response.ok) return data;

            lastError = new Error(`${label} failed HTTP ${response.status}: ${text.slice(0, 500)}`);
            if (![429, 500, 502, 503, 504].includes(response.status)) break;
        } catch (error) {
            lastError = error;
        }

        const isQuotaError = /429|RESOURCE_EXHAUSTED|exhausted/i.test(lastError?.message || '');
        await sleep(isQuotaError ? Math.min(90_000, 20_000 * attempt) : 1200 * attempt);
    }

    throw lastError || new Error(`${label} failed`);
}

export function createGeminiJsonClient({
    envPath,
    model = process.env.FLOW_PLANNER_MODEL || process.env.FLOW_CLASSIFY_MODEL || DEFAULT_MODEL,
    googleBase = process.env.GOOGLE_VERTEX_BASE || DEFAULT_GOOGLE_BASE,
    maxRetries = parseNumber(process.env.FLOW_PLANNER_MAX_RETRIES, 4),
    requestTimeoutMs = parseNumber(process.env.FLOW_PLANNER_REQUEST_TIMEOUT_MS, 180000),
    thinkingBudget = process.env.FLOW_PLANNER_THINKING_BUDGET,
} = {}) {
    loadEnvFile(envPath);
    const keys = getConfigList('GOOGLE_API_KEYS', ['GEMINI_API_KEYS', 'GOOGLE_API_KEY', 'GEMINI_API_KEY', 'AI_API_KEY']);
    if (keys.length === 0) {
        throw new Error('Missing required config: GOOGLE_API_KEYS or GEMINI_API_KEYS or GOOGLE_API_KEY or GEMINI_API_KEY or AI_API_KEY');
    }

    async function callJson({
        system,
        user,
        label = 'gemini json',
        temperature = 0.8,
        maxOutputTokens = 16384,
    }) {
        let lastError = null;
        for (let attempt = 1; attempt <= maxRetries; attempt += 1) {
            const key = keys[(attempt - 1) % keys.length];
            try {
                const generationConfig = {
                    temperature,
                    maxOutputTokens,
                    responseMimeType: 'application/json',
                };
                const parsedThinkingBudget = Number.parseInt(thinkingBudget, 10);
                if (Number.isFinite(parsedThinkingBudget)) {
                    generationConfig.thinkingConfig = { thinkingBudget: parsedThinkingBudget };
                }

                const data = await fetchJsonWithRetry(
                    `${googleBase}/models/${encodeURIComponent(model)}:generateContent`,
                    {
                        method: 'POST',
                        headers: {
                            'Content-Type': 'application/json',
                            'x-goog-api-key': key,
                        },
                        body: JSON.stringify({
                            systemInstruction: { parts: [{ text: system }] },
                            contents: [{ role: 'user', parts: [{ text: user }] }],
                            generationConfig,
                        }),
                    },
                    { label, maxRetries: 1, requestTimeoutMs }
                );

                const text = extractGeminiText(data);
                if (!text) throw new Error(`${label} returned empty text`);
                return parseJsonText(text);
            } catch (error) {
                lastError = error;
                if (attempt < maxRetries) {
                    console.warn(`[retry] ${label} attempt=${attempt} key=${getCredentialKind(key)}: ${error.message}`);
                    const isQuotaError = /429|RESOURCE_EXHAUSTED|exhausted/i.test(error?.message || '');
                    await sleep(isQuotaError ? Math.min(90_000, 20_000 * attempt) : 1200 * attempt);
                }
            }
        }

        throw lastError || new Error(`${label} failed`);
    }

    return {
        callJson,
        model,
        keyCount: keys.length,
        keyKind: getCredentialKind(keys[0]),
    };
}
