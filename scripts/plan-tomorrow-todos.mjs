import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { loadFlowTodos } from './lib/flowTodoSnapshot.mjs';
import { ensureDir } from './lib/flowScriptConfig.mjs';
import { createGeminiJsonClient } from './lib/geminiJsonClient.mjs';

const DEFAULT_OUTPUT_ROOT = '/Users/kang/Library/Mobile Documents/iCloud~md~obsidian/Documents/绝对唯物/AI 管理/AI 待办规划';
const DEFAULT_CLASSIFY_DATA_DIR = '/Users/kang/Documents/info/data/flow_todo_classification';
const DEFAULT_REQUIRED_CONTEXT_PATH = '/Users/kang/Library/Mobile Documents/iCloud~md~obsidian/Documents/绝对唯物/AI 管理/AI 必读数据库/AI 规划生活必读文件.md';
const OUTPUT_ROOT = process.env.FLOW_PLANNER_OUTPUT_ROOT || DEFAULT_OUTPUT_ROOT;
const REQUIRED_CONTEXT_PATH = process.env.FLOW_PLANNER_REQUIRED_CONTEXT_PATH || DEFAULT_REQUIRED_CONTEXT_PATH;
const CLASSIFY_CACHE_PATH = process.env.FLOW_CLASSIFY_CACHE_PATH || path.join(
    process.env.FLOW_CLASSIFY_DATA_DIR || DEFAULT_CLASSIFY_DATA_DIR,
    'cache.json'
);
const HISTORY_LIMIT = Number.parseInt(process.env.FLOW_PLANNER_HISTORY_LIMIT || '700', 10);
const MAX_OUTPUT_TOKENS = Number.parseInt(process.env.FLOW_PLANNER_MAX_OUTPUT_TOKENS || '16384', 10);

const args = new Set(process.argv.slice(2));
const isDryRun = args.has('--dry-run');
const dateArg = process.argv.find((arg) => arg.startsWith('--date='));
const energyArg = process.argv.find((arg) => arg.startsWith('--energy='));

const ENERGY_MODES = {
    high: {
        value: 'high',
        label: '高精力',
        instruction: '用户明天精力较高，可以安排更完整、更有推进力的一天。上午、下午、晚上可以接近满负荷，但仍要现实，避免过量堆砌。',
        structure: '上午、下午、晚上各 2 到 3 条；必须完成 4 到 5 条。',
    },
    medium: {
        value: 'medium',
        label: '中度精力',
        instruction: '用户明天精力中等，计划要有推进力，但不能太重。优先保证主要事项完成，允许保留恢复和缓冲。',
        structure: '上午、下午、晚上各 1 到 3 条；必须完成 3 到 4 条。',
    },
    low: {
        value: 'low',
        label: '低精力',
        instruction: '用户明天精力偏低，计划必须克制，只保留最关键的保底动作。不要安排复杂、多地点、高切换成本任务。',
        structure: '上午、下午、晚上各 1 到 2 条；必须完成 2 到 3 条。',
    },
};

function normalizeEnergyMode(value) {
    const rawValue = String(value || '').trim().toLowerCase();
    const aliases = {
        高: 'high',
        高精力: 'high',
        high: 'high',
        h: 'high',
        中: 'medium',
        中度: 'medium',
        中等: 'medium',
        中精力: 'medium',
        中度精力: 'medium',
        medium: 'medium',
        mid: 'medium',
        m: 'medium',
        低: 'low',
        低精力: 'low',
        low: 'low',
        l: 'low',
    };
    return ENERGY_MODES[aliases[rawValue] || rawValue] || ENERGY_MODES.medium;
}

const energyMode = normalizeEnergyMode(energyArg ? energyArg.slice('--energy='.length) : process.env.FLOW_PLANNER_ENERGY_MODE);

function pad2(value) {
    return String(value).padStart(2, '0');
}

function formatDate(date) {
    return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

function formatMonthDay(date) {
    return `${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

function formatMonthFolder(date) {
    return `${date.getMonth() + 1} 月`;
}

function formatDayFilePrefix(date) {
    return pad2(date.getDate());
}

function formatDateTime(date) {
    return `${formatDate(date)} ${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
}

function addDays(date, days) {
    const next = new Date(date);
    next.setDate(next.getDate() + days);
    return next;
}

function parseLocalDate(value) {
    const match = String(value || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!match) return null;
    return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
}

function getTargetDate() {
    if (dateArg) {
        const parsed = parseLocalDate(dateArg.slice('--date='.length));
        if (!parsed || Number.isNaN(parsed.getTime())) {
            throw new Error(`Invalid --date value: ${dateArg}`);
        }
        return parsed;
    }
    return addDays(new Date(), 1);
}

function isCompleted(todo) {
    const value = todo?.completed;
    return value === true || value === 1 || value === '1' || value === 'true';
}

function truncate(value, limit = 220) {
    const text = String(value || '').replace(/\s+/g, ' ').trim();
    return text.length > limit ? `${text.slice(0, limit - 1)}...` : text;
}

function timestampToDate(value) {
    const numeric = Number(value);
    if (!Number.isFinite(numeric)) return '';
    return formatDate(new Date(numeric));
}

function timestampToDateTime(value) {
    const numeric = Number(value);
    if (!Number.isFinite(numeric)) return '';
    return formatDateTime(new Date(numeric));
}

function compactTodo(todo, index) {
    return {
        n: index + 1,
        id: todo.id,
        text: truncate(todo.normalizedContent || todo.content, 180),
        completed: isCompleted(todo),
        aiAssistClass: todo.aiAssistClass || 'unclassified',
        conflictClass: todo.conflictClass || 'conflict_unclassified',
        createdAt: timestampToDate(todo.createdAt || todo.timestamp),
        createdAtTime: timestampToDateTime(todo.createdAt || todo.timestamp),
        note: truncate(todo.note, 140),
    };
}

function buildStats(todos) {
    const pending = todos.filter((todo) => !isCompleted(todo));
    const stats = {
        total: todos.length,
        pending: pending.length,
        completed: todos.length - pending.length,
        pendingMajor: 0,
        pendingMinor: 0,
        pendingAiDone: 0,
        pendingAiInvolved: 0,
        pendingUserDone: 0,
    };

    pending.forEach((todo) => {
        if (todo.conflictClass === 'major_conflict') stats.pendingMajor += 1;
        if (todo.conflictClass === 'minor_conflict') stats.pendingMinor += 1;
        if (todo.aiAssistClass === 'ai_done') stats.pendingAiDone += 1;
        if (todo.aiAssistClass === 'ai_involved') stats.pendingAiInvolved += 1;
        if (todo.aiAssistClass === 'user_done') stats.pendingUserDone += 1;
    });

    return stats;
}

function readHistoryFrame() {
    if (!fs.existsSync(CLASSIFY_CACHE_PATH)) return null;
    try {
        return JSON.parse(fs.readFileSync(CLASSIFY_CACHE_PATH, 'utf8'))?.historyFrame || null;
    } catch {
        return null;
    }
}

function readRequiredContext() {
    if (!fs.existsSync(REQUIRED_CONTEXT_PATH)) {
        throw new Error(`Missing required planner context file: ${REQUIRED_CONTEXT_PATH}`);
    }
    return fs.readFileSync(REQUIRED_CONTEXT_PATH, 'utf8');
}

function buildSystemPrompt() {
    return `你是用户的每日待办规划器。你必须基于 Flow Studio 的完整历史待办、未完成待办、AI介入分类、主次矛盾分类，为用户生成第二天的待办清单规划。

规划原则：
1. 使用毛泽东《矛盾论》的主要矛盾方法：先抓当前阶段最能推动人生局面的任务，再安排次要维护任务。
2. 明天计划必须现实、可执行，不要堆砌愿望。任务过多时必须主动舍弃。
3. 用户会在必读文件里持续更新希望 AI 知道的长期信息、临时状态、偏好和约束；每天规划时必须优先结合这份必读文件。
4. 输出必须是严格 JSON，不要输出 Markdown、解释或代码块。`;
}

function buildUserPrompt({ targetDate, todos, stats, historyFrame, selectedEnergyMode, requiredContext }) {
    const sortedTodos = [...todos]
        .sort((a, b) => {
            const aPending = isCompleted(a) ? 1 : 0;
            const bPending = isCompleted(b) ? 1 : 0;
            if (aPending !== bPending) return aPending - bPending;
            const aMajor = a.conflictClass === 'major_conflict' ? 0 : 1;
            const bMajor = b.conflictClass === 'major_conflict' ? 0 : 1;
            if (aMajor !== bMajor) return aMajor - bMajor;
            return (b.timestamp || b.createdAt || 0) - (a.timestamp || a.createdAt || 0);
        })
        .slice(0, Number.isFinite(HISTORY_LIMIT) ? HISTORY_LIMIT : 700)
        .map(compactTodo);

    return JSON.stringify({
        task: '生成第二天的待办清单规划。只输出 JSON。',
        targetDate,
        requiredContext: {
            sourcePath: REQUIRED_CONTEXT_PATH,
            content: requiredContext,
        },
        energyMode: {
            value: selectedEnergyMode.value,
            label: selectedEnergyMode.label,
            instruction: selectedEnergyMode.instruction,
            structure: selectedEnergyMode.structure,
        },
        output_schema: {
            targetDate: 'YYYY-MM-DD',
            title: 'string',
            mainLine: '明天最重要的一句话主线',
            morning: ['上午必须推进的动作，数量按 energyMode.structure 控制'],
            afternoon: ['下午必须推进的动作，数量按 energyMode.structure 控制'],
            evening: ['晚上必须推进的动作，数量按 energyMode.structure 控制'],
            mustDo: [
                {
                    content: '待办动作',
                    sourceTodoId: '对应 Flow todo id，没有则为空字符串',
                    why: '为什么明天必须做',
                    doneCriteria: '完成标准',
                },
            ],
        },
        current_stats: stats,
        cached_history_frame: historyFrame,
        todos: sortedTodos,
    });
}

function listItems(items, renderItem) {
    const values = Array.isArray(items) ? items : [];
    if (values.length === 0) return '- 暂无\n';
    return values.map(renderItem).join('\n') + '\n';
}

function renderTodoItem(item) {
    const lines = [`- [ ] ${item.content || '未命名任务'}`];
    if (item.why) lines.push(`  - 原因：${item.why}`);
    if (item.doneCriteria) lines.push(`  - 完成标准：${item.doneCriteria}`);
    return lines.join('\n');
}

function renderMarkdown(plan, { targetDate, generatedAt }) {
    const date = parseLocalDate(targetDate);
    const monthDay = date ? formatMonthDay(date) : targetDate.slice(5);

    return `# ${monthDay} 明日待办规划

生成时间：${formatDateTime(generatedAt)}
规划日期：${targetDate}

## 明天主线

${plan.mainLine || plan.title || '先抓主要矛盾，少做低杠杆动作。'}

## 上午

${listItems(plan.morning, (item) => `- [ ] ${item}`)}
## 下午

${listItems(plan.afternoon, (item) => `- [ ] ${item}`)}
## 晚上

${listItems(plan.evening, (item) => `- [ ] ${item}`)}
## 必须完成

${listItems(plan.mustDo, renderTodoItem)}
`;
}

function getOutputPath(targetDate) {
    const date = parseLocalDate(targetDate);
    const monthFolder = formatMonthFolder(date);
    const fileName = `${formatDayFilePrefix(date)} 待办规划.md`;
    return path.join(OUTPUT_ROOT, monthFolder, fileName);
}

async function main() {
    const targetDate = formatDate(getTargetDate());
    const generatedAt = new Date();
    const todos = await loadFlowTodos({ mode: 'all' });
    const stats = buildStats(todos);
    const historyFrame = readHistoryFrame();
    const requiredContext = readRequiredContext();
    const client = createGeminiJsonClient();

    console.log(`[planner] todos=${todos.length} pending=${stats.pending} targetDate=${targetDate} energy=${energyMode.value} contextBytes=${Buffer.byteLength(requiredContext, 'utf8')} model=${client.model} keyCount=${client.keyCount} keyKind=${client.keyKind} dryRun=${isDryRun}`);

    const plan = await client.callJson({
        system: buildSystemPrompt(),
        user: buildUserPrompt({ targetDate, todos, stats, historyFrame, selectedEnergyMode: energyMode, requiredContext }),
        label: 'tomorrow planning',
        temperature: 0.7,
        maxOutputTokens: MAX_OUTPUT_TOKENS,
    });

    const markdown = renderMarkdown(plan, { targetDate, generatedAt });
    const outputPath = getOutputPath(targetDate);

    if (!isDryRun) {
        ensureDir(path.dirname(outputPath));
        fs.writeFileSync(outputPath, markdown, 'utf8');
    }

    console.log(JSON.stringify({
        success: true,
        dryRun: isDryRun,
        targetDate,
        energyMode: energyMode.value,
        energyLabel: energyMode.label,
        requiredContextPath: REQUIRED_CONTEXT_PATH,
        requiredContextBytes: Buffer.byteLength(requiredContext, 'utf8'),
        outputPath,
        pending: stats.pending,
        pendingMajor: stats.pendingMajor,
        pendingMinor: stats.pendingMinor,
        wroteFile: !isDryRun,
    }, null, 2));

    if (isDryRun) {
        console.log('\n--- markdown preview ---\n');
        console.log(markdown);
    }
}

main().catch((error) => {
    console.error(error);
    process.exit(1);
});
