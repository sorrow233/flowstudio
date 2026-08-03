export const CATEGORY_COLOR_PRESETS = Object.freeze([
    { key: 'pink', color: 'bg-pink-400', dotColor: 'bg-pink-400', textColor: 'text-pink-400', hex: '#f472b6' },
    { key: 'rose', color: 'bg-rose-400', dotColor: 'bg-rose-400', textColor: 'text-rose-400', hex: '#fb7185' },
    { key: 'red', color: 'bg-red-400', dotColor: 'bg-red-400', textColor: 'text-red-400', hex: '#f87171' },
    { key: 'orange', color: 'bg-orange-400', dotColor: 'bg-orange-400', textColor: 'text-orange-400', hex: '#fb923c' },
    { key: 'amber', color: 'bg-amber-400', dotColor: 'bg-amber-400', textColor: 'text-amber-400', hex: '#fbbf24' },
    { key: 'yellow', color: 'bg-yellow-400', dotColor: 'bg-yellow-400', textColor: 'text-yellow-400', hex: '#facc15' },
    { key: 'lime', color: 'bg-lime-400', dotColor: 'bg-lime-400', textColor: 'text-lime-400', hex: '#a3e635' },
    { key: 'green', color: 'bg-green-400', dotColor: 'bg-green-400', textColor: 'text-green-400', hex: '#4ade80' },
    { key: 'emerald', color: 'bg-emerald-400', dotColor: 'bg-emerald-400', textColor: 'text-emerald-400', hex: '#34d399' },
    { key: 'teal', color: 'bg-teal-400', dotColor: 'bg-teal-400', textColor: 'text-teal-400', hex: '#2dd4bf' },
    { key: 'cyan', color: 'bg-cyan-400', dotColor: 'bg-cyan-400', textColor: 'text-cyan-400', hex: '#22d3ee' },
    { key: 'sky', color: 'bg-sky-400', dotColor: 'bg-sky-400', textColor: 'text-sky-400', hex: '#38bdf8' },
    { key: 'blue', color: 'bg-blue-400', dotColor: 'bg-blue-400', textColor: 'text-blue-400', hex: '#60a5fa' },
    { key: 'indigo', color: 'bg-indigo-400', dotColor: 'bg-indigo-400', textColor: 'text-indigo-400', hex: '#818cf8' },
    { key: 'violet', color: 'bg-violet-400', dotColor: 'bg-violet-400', textColor: 'text-violet-400', hex: '#a78bfa' },
    { key: 'purple', color: 'bg-purple-400', dotColor: 'bg-purple-400', textColor: 'text-purple-400', hex: '#c084fc' },
    { key: 'fuchsia', color: 'bg-fuchsia-400', dotColor: 'bg-fuchsia-400', textColor: 'text-fuchsia-400', hex: '#e879f9' },
    { key: 'slate', color: 'bg-slate-400', dotColor: 'bg-slate-400', textColor: 'text-slate-400', hex: '#94a3b8' },
    { key: 'stone', color: 'bg-stone-400', dotColor: 'bg-stone-400', textColor: 'text-stone-400', hex: '#a8a29e' },
    { key: 'zinc', color: 'bg-zinc-400', dotColor: 'bg-zinc-400', textColor: 'text-zinc-400', hex: '#a1a1aa' },
]);

export const PROTECTED_INSPIRATION_CATEGORY_IDS = Object.freeze(['todo']);

const CATEGORY_UPDATE_FIELDS = new Set([
    'label',
    'color',
    'dotColor',
    'textColor',
    'subcategories',
    'sortOrder',
]);

const hasFiniteSortOrder = (category) => (
    category?.sortOrder !== null
    && category?.sortOrder !== ''
    && Number.isFinite(Number(category?.sortOrder))
);

export const isProtectedInspirationCategory = (categoryId) => (
    PROTECTED_INSPIRATION_CATEGORY_IDS.includes(String(categoryId || ''))
);

export const getCategoryColorFields = (preset = CATEGORY_COLOR_PRESETS[0]) => ({
    color: preset.color,
    dotColor: preset.dotColor,
    textColor: preset.textColor,
});

export const findCategoryColorPreset = (category) => (
    CATEGORY_COLOR_PRESETS.find((preset) => (
        preset.color === category?.color
        || preset.dotColor === category?.dotColor
        || preset.textColor === category?.textColor
    )) || CATEGORY_COLOR_PRESETS[0]
);

export const getSuggestedCategoryColorPreset = (categories = []) => {
    const usage = new Map(CATEGORY_COLOR_PRESETS.map((preset) => [preset.key, 0]));

    categories.forEach((category) => {
        const preset = findCategoryColorPreset(category);
        usage.set(preset.key, (usage.get(preset.key) || 0) + 1);
    });

    return CATEGORY_COLOR_PRESETS.reduce((best, preset) => (
        (usage.get(preset.key) || 0) < (usage.get(best.key) || 0) ? preset : best
    ), CATEGORY_COLOR_PRESETS[0]);
};

export const sanitizeCategoryUpdates = (updates = {}) => Object.fromEntries(
    Object.entries(updates).filter(([key, value]) => CATEGORY_UPDATE_FIELDS.has(key) && value !== undefined)
);

export const sortCategoriesByOrder = (categories = []) => categories
    .map((category, sourceIndex) => ({ category, sourceIndex }))
    .sort((left, right) => {
        const leftOrder = hasFiniteSortOrder(left.category)
            ? Number(left.category.sortOrder)
            : left.sourceIndex;
        const rightOrder = hasFiniteSortOrder(right.category)
            ? Number(right.category.sortOrder)
            : right.sourceIndex;

        return leftOrder - rightOrder || left.sourceIndex - right.sourceIndex;
    })
    .map(({ category }) => category);

export const getNextCategorySortOrder = (categories = []) => {
    const highestOrder = categories.reduce((highest, category, sourceIndex) => {
        const order = hasFiniteSortOrder(category) ? Number(category.sortOrder) : sourceIndex;
        return Math.max(highest, order);
    }, -1);

    return highestOrder + 1;
};

export const buildCategoryOrderUpdates = (categories = [], orderedIds = []) => {
    const categoryIds = categories.map((category) => category?.id).filter(Boolean);
    const validIds = new Set(categoryIds);
    const seen = new Set();
    const normalizedOrder = [];

    orderedIds.forEach((categoryId) => {
        if (!validIds.has(categoryId) || seen.has(categoryId)) return;
        seen.add(categoryId);
        normalizedOrder.push(categoryId);
    });

    categoryIds.forEach((categoryId) => {
        if (seen.has(categoryId)) return;
        seen.add(categoryId);
        normalizedOrder.push(categoryId);
    });

    return normalizedOrder.map((id, sortOrder) => ({ id, sortOrder }));
};
