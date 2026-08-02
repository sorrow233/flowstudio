const DAY_MS = 24 * 60 * 60 * 1000;
const SEARCH_TEXT_LIMIT = 12000;

const normalizeSearchText = (value = '') => String(value || '')
    .normalize('NFKC')
    .toLocaleLowerCase()
    .replace(/```/g, ' ')
    .replace(/#![^:]+:([^#]+)#/g, '$1')
    .replace(/\*\*/g, '')
    .replace(/\s+/g, ' ')
    .trim();

export const normalizeIdeaSearchQuery = (value = '') => normalizeSearchText(value);

const compactSearchText = (value = '') => value.replace(/[\s\p{P}\p{S}]+/gu, '');

const getValidIdeaDate = (idea) => {
    const timestamp = Number(idea?.timestamp);
    if (!Number.isFinite(timestamp) || timestamp <= 0) return null;

    const date = new Date(timestamp);
    return Number.isNaN(date.getTime()) ? null : date;
};

const getLocalWeekStart = (date) => {
    const start = new Date(date.getFullYear(), date.getMonth(), date.getDate());
    const day = start.getDay();
    start.setDate(start.getDate() - (day === 0 ? 6 : day - 1));
    start.setHours(0, 0, 0, 0);
    return start;
};

const formatIdeaSearchDate = (date) => {
    if (!date) return '';
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day} ${year}年${Number(month)}月${Number(day)}日`;
};

const getSubcategoryLabel = (idea, subcategoryLabels) => {
    const subcategoryId = String(idea?.subcategory || '').trim();
    if (!subcategoryId) return '';
    return subcategoryLabels.get(subcategoryId) || subcategoryId;
};

const createSearchDocument = (idea, subcategoryLabels) => {
    const date = getValidIdeaDate(idea);
    const source = [
        idea?.content,
        idea?.note,
        Array.isArray(idea?.tags) ? idea.tags.join(' ') : idea?.tags,
        getSubcategoryLabel(idea, subcategoryLabels),
        idea?.aiAssistClass,
        idea?.conflictClass,
        idea?.completed ? '已完成 completed' : '未完成 pending',
        formatIdeaSearchDate(date),
    ].filter(Boolean).join(' ');
    const normalizedText = normalizeSearchText(source).slice(0, SEARCH_TEXT_LIMIT);

    return {
        idea,
        normalizedText,
        compactText: compactSearchText(normalizedText),
        words: normalizedText.split(/[\s\p{P}\p{S}]+/u).filter(Boolean),
    };
};

export const buildIdeaSearchIndex = (ideas = [], subcategories = []) => {
    const subcategoryLabels = new Map(
        subcategories.map((subcategory) => [subcategory.id, subcategory.label])
    );
    return ideas.map((idea) => createSearchDocument(idea, subcategoryLabels));
};

const getSubsequenceScore = (term, text) => {
    if (term.length < 2 || !text) return 0;

    let termIndex = 0;
    let matchStart = -1;
    let matchEnd = -1;

    for (let textIndex = 0; textIndex < text.length && termIndex < term.length; textIndex += 1) {
        if (text[textIndex] !== term[termIndex]) continue;
        if (matchStart === -1) matchStart = textIndex;
        matchEnd = textIndex;
        termIndex += 1;
    }

    if (termIndex !== term.length) return 0;
    const span = matchEnd - matchStart + 1;
    const allowedGap = Math.max(2, Math.floor(term.length * 0.4));
    if (span > term.length + allowedGap) return 0;
    return 58 - (span - term.length) * 5;
};

const getApproximateWindowScore = (term, text) => {
    if (term.length < 3 || !text || text.length < term.length) return 0;
    const maxErrors = term.length >= 8 ? 2 : 1;

    for (let start = 0; start <= text.length - term.length; start += 1) {
        let errors = 0;
        for (let offset = 0; offset < term.length; offset += 1) {
            if (term[offset] === text[start + offset]) continue;
            errors += 1;
            if (errors > maxErrors) break;
        }
        if (errors <= maxErrors) return 50 - errors * 8;
    }

    return 0;
};

const scoreSearchTerm = (term, document) => {
    const compactTerm = compactSearchText(term);
    if (!compactTerm) return 0;

    const exactIndex = document.normalizedText.indexOf(term);
    if (exactIndex !== -1) return 180 - Math.min(40, exactIndex / 20);

    const compactIndex = document.compactText.indexOf(compactTerm);
    if (compactIndex !== -1) return 150 - Math.min(35, compactIndex / 24);

    if (document.words.some((word) => word.startsWith(term))) return 105;

    const subsequenceScore = getSubsequenceScore(compactTerm, document.compactText);
    if (subsequenceScore > 0) return subsequenceScore;

    return getApproximateWindowScore(compactTerm, document.compactText);
};

export const searchIdeaIndex = (index = [], query = '') => {
    const normalizedQuery = normalizeIdeaSearchQuery(query);
    if (!normalizedQuery) return index.map((entry) => entry.idea);

    const terms = normalizedQuery.split(' ').filter(Boolean);
    const matches = [];

    index.forEach((document, sourceIndex) => {
        let score = 0;
        for (const term of terms) {
            const termScore = scoreSearchTerm(term, document);
            if (termScore <= 0) return;
            score += termScore;
        }

        matches.push({
            idea: document.idea,
            score,
            sourceIndex,
            timestamp: Number(document.idea?.timestamp) || 0,
        });
    });

    return matches
        .sort((left, right) => (
            right.score - left.score
            || right.timestamp - left.timestamp
            || left.sourceIndex - right.sourceIndex
        ))
        .map((match) => match.idea);
};

const createYearNode = (year) => ({
    year,
    count: 0,
    months: new Map(),
});

const createMonthNode = (year, month) => ({
    year,
    month,
    count: 0,
    weeks: new Map(),
});

const createWeekNode = (year, month, weekStart) => {
    const weekEnd = new Date(weekStart.getTime() + 6 * DAY_MS);
    return {
        year,
        month,
        weekStart: weekStart.getTime(),
        weekEnd: weekEnd.getTime(),
        count: 0,
    };
};

export const buildIdeaTimeline = (ideas = []) => {
    const years = new Map();
    let datedCount = 0;

    ideas.forEach((idea) => {
        const date = getValidIdeaDate(idea);
        if (!date) return;

        datedCount += 1;
        const year = date.getFullYear();
        const month = date.getMonth() + 1;
        const weekStart = getLocalWeekStart(date);
        const weekKey = weekStart.getTime();

        if (!years.has(year)) years.set(year, createYearNode(year));
        const yearNode = years.get(year);
        yearNode.count += 1;

        if (!yearNode.months.has(month)) {
            yearNode.months.set(month, createMonthNode(year, month));
        }
        const monthNode = yearNode.months.get(month);
        monthNode.count += 1;

        if (!monthNode.weeks.has(weekKey)) {
            monthNode.weeks.set(weekKey, createWeekNode(year, month, weekStart));
        }
        monthNode.weeks.get(weekKey).count += 1;
    });

    return {
        totalCount: ideas.length,
        datedCount,
        years: Array.from(years.values())
            .sort((left, right) => right.year - left.year)
            .map((yearNode) => ({
                ...yearNode,
                months: Array.from(yearNode.months.values())
                    .sort((left, right) => right.month - left.month)
                    .map((monthNode) => ({
                        ...monthNode,
                        weeks: Array.from(monthNode.weeks.values())
                            .sort((left, right) => right.weekStart - left.weekStart),
                    })),
            })),
    };
};

export const createTimelinePeriodKey = (period) => {
    if (!period) return 'all';
    return [period.level, period.year, period.month || '', period.weekStart || ''].join(':');
};

export const filterIdeasByTimelinePeriod = (ideas = [], period = null) => {
    if (!period) return ideas;

    return ideas.filter((idea) => {
        const date = getValidIdeaDate(idea);
        if (!date || date.getFullYear() !== period.year) return false;
        if (period.level === 'year') return true;
        if (date.getMonth() + 1 !== period.month) return false;
        if (period.level === 'month') return true;
        return getLocalWeekStart(date).getTime() === period.weekStart;
    });
};

export const getTimelineWeekOrdinal = (year, month, weekStartTimestamp) => {
    const monthStart = new Date(year, month - 1, 1);
    const firstWeekStart = getLocalWeekStart(monthStart);
    const elapsedWeeks = Math.round(
        (weekStartTimestamp - firstWeekStart.getTime()) / (7 * DAY_MS)
    );
    return Math.max(1, elapsedWeeks + 1);
};

export const formatTimelineWeekLabel = (year, month, weekStartTimestamp, weekLabels = []) => {
    const ordinal = getTimelineWeekOrdinal(year, month, weekStartTimestamp);
    return weekLabels[ordinal - 1] || `第${ordinal}周`;
};

export const formatTimelinePeriodLabel = (period, allTimeLabel = '全部时间', weekLabels = []) => {
    if (!period) return allTimeLabel;
    if (period.level === 'year') return `${period.year}`;
    if (period.level === 'month') return `${period.year}.${String(period.month).padStart(2, '0')}`;
    return `${period.year}.${String(period.month).padStart(2, '0')} · ${formatTimelineWeekLabel(
        period.year,
        period.month,
        period.weekStart,
        weekLabels
    )}`;
};
