import { normalizeIdeaTextForExport } from './categoryTransferUtils';
import {
    TODO_AI_CLASS_DEFINITIONS,
    TODO_CONFLICT_CLASS_DEFINITIONS,
} from '../../domain/todoClassificationDefinitions';

export const TODO_AI_CLASS_UNCLASSIFIED = 'unclassified';
export const TODO_CONFLICT_CLASS_UNCLASSIFIED = 'conflict_unclassified';
export const TODO_AI_FILTER_PENDING = 'pending';

export const TODO_AI_CLASS_OPTIONS = [
    ...TODO_AI_CLASS_DEFINITIONS.map(({ value, label }) => ({ value, label })),
];

export const TODO_AI_FILTER_OPTIONS = [
    { value: 'all', label: '全部' },
    { value: TODO_AI_FILTER_PENDING, label: '所有未完成' },
    { value: TODO_AI_CLASS_UNCLASSIFIED, label: '未分类' },
    ...TODO_AI_CLASS_OPTIONS,
];

export const TODO_CONFLICT_CLASS_OPTIONS = [
    ...TODO_CONFLICT_CLASS_DEFINITIONS.map(({ value, label }) => ({ value, label })),
];

export const TODO_CONFLICT_FILTER_OPTIONS = [
    ...TODO_CONFLICT_CLASS_OPTIONS,
];

const TODO_AI_ASSIST_META = {
    [TODO_AI_CLASS_UNCLASSIFIED]: {
        label: '未分类',
        shortLabel: '未分类',
        dotClassName: 'bg-slate-300 dark:bg-slate-500',
    },
    ai_done: {
        label: 'AI完成',
        shortLabel: 'AI完成',
        dotClassName: 'bg-emerald-300 dark:bg-emerald-400',
    },
    ai_involved: {
        label: 'AI介入',
        shortLabel: 'AI介入',
        dotClassName: 'bg-sky-300 dark:bg-sky-400',
    },
    user_done: {
        label: '自己完成',
        shortLabel: '自己完成',
        dotClassName: 'bg-amber-300 dark:bg-amber-400',
    },
};

const TODO_CONFLICT_META = {
    [TODO_CONFLICT_CLASS_UNCLASSIFIED]: {
        label: '矛盾未分',
        shortLabel: '矛盾未分',
        dotClassName: 'bg-slate-300 dark:bg-slate-500',
    },
    major_conflict: {
        label: '主要矛盾',
        shortLabel: '主矛盾',
        dotClassName: 'bg-rose-300 dark:bg-rose-400',
    },
    minor_conflict: {
        label: '次要矛盾',
        shortLabel: '次矛盾',
        dotClassName: 'bg-violet-300 dark:bg-violet-400',
    },
};

const EMPTY_PLACEHOLDER = '（空）';

const formatTodoTimestamp = (timestamp) => {
    const numericValue = Number(timestamp);
    const date = new Date(Number.isFinite(numericValue) ? numericValue : timestamp);
    if (Number.isNaN(date.getTime())) return '未知时间';

    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    const hour = String(date.getHours()).padStart(2, '0');
    const minute = String(date.getMinutes()).padStart(2, '0');

    return `${year}-${month}-${day} ${hour}:${minute}`;
};

const normalizeClipboardLineText = (value = '') => {
    return normalizeIdeaTextForExport(value)
        .replace(/\r\n?/g, '\n')
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean)
        .join(' / ');
};

export const normalizeTodoAiAssistClass = (value = TODO_AI_CLASS_UNCLASSIFIED) => {
    if (value === 'ai_high' || value === 'ai_mid') return 'ai_involved';
    if (value === 'self') return 'user_done';
    if (Object.hasOwn(TODO_AI_ASSIST_META, value)) return value;
    return TODO_AI_CLASS_UNCLASSIFIED;
};

export const normalizeTodoConflictClass = (value = TODO_CONFLICT_CLASS_UNCLASSIFIED, fallbackValue) => {
    const rawValue = value || fallbackValue || TODO_CONFLICT_CLASS_UNCLASSIFIED;
    if (rawValue === TODO_AI_CLASS_UNCLASSIFIED) return TODO_CONFLICT_CLASS_UNCLASSIFIED;
    if (rawValue === 'major_conflict' || rawValue === 'minor_conflict') return rawValue;
    return TODO_CONFLICT_CLASS_UNCLASSIFIED;
};

export const getTodoAiAssistClass = (idea = {}) => {
    return normalizeTodoAiAssistClass(idea?.aiAssistClass);
};

export const getTodoConflictClass = (idea = {}) => {
    return normalizeTodoConflictClass(idea?.conflictClass, idea?.aiAssistClass);
};

export const getTodoAiAssistMeta = (value = TODO_AI_CLASS_UNCLASSIFIED) => {
    const normalizedValue = normalizeTodoAiAssistClass(value);
    return TODO_AI_ASSIST_META[normalizedValue] || TODO_AI_ASSIST_META[TODO_AI_CLASS_UNCLASSIFIED];
};

export const getTodoConflictMeta = (value = TODO_CONFLICT_CLASS_UNCLASSIFIED) => {
    const normalizedValue = normalizeTodoConflictClass(value);
    return TODO_CONFLICT_META[normalizedValue] || TODO_CONFLICT_META[TODO_CONFLICT_CLASS_UNCLASSIFIED];
};

export const buildFullTodoClipboardText = ({
    title = '待办清单',
    ideas = [],
    includeCompleted = false,
} = {}) => {
    const sortedIdeas = [...ideas]
        .filter((idea) => includeCompleted || !idea?.completed)
        .sort((a, b) => (a?.timestamp || 0) - (b?.timestamp || 0));

    if (sortedIdeas.length === 0) return '';

    const blocks = sortedIdeas.map((idea, index) => {
        const content = normalizeClipboardLineText(idea?.content || '') || EMPTY_PLACEHOLDER;
        const note = normalizeClipboardLineText(idea?.note || '');
        const aiMeta = getTodoAiAssistMeta(getTodoAiAssistClass(idea));
        const conflictMeta = getTodoConflictMeta(getTodoConflictClass(idea));
        const status = idea?.completed ? '已完成' : '未完成';
        const createdAt = formatTodoTimestamp(idea?.timestamp || idea?.createdAt);
        const subcategory = normalizeClipboardLineText(idea?.subcategory || '') || '未分组';
        const source = normalizeClipboardLineText(idea?.source || '') || '手动/未知';
        const id = normalizeClipboardLineText(idea?.id || '') || '无';

        const lines = [
            `${index + 1}. ${content}`,
            `   状态：${status}`,
            `   添加时间：${createdAt}`,
            `   子分类：${subcategory}`,
            `   AI介入分类：${aiMeta.label}（${getTodoAiAssistClass(idea)}）`,
            `   主次矛盾分类：${conflictMeta.label}（${getTodoConflictClass(idea)}）`,
            `   来源：${source}`,
            `   ID：${id}`,
        ];

        if (note) {
            lines.push(`   随记：${note}`);
        }

        return lines.join('\n');
    });

    return `${title}\n数量：${sortedIdeas.length}\n\n${blocks.join('\n\n')}`;
};
