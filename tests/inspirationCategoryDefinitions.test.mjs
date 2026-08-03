import test from 'node:test';
import assert from 'node:assert/strict';
import * as Y from 'yjs';
import {
    CATEGORY_COLOR_PRESETS,
    buildCategoryOrderUpdates,
    getCategoryColorFields,
    getSuggestedCategoryColorPreset,
    isProtectedInspirationCategory,
    sanitizeCategoryUpdates,
    sortCategoriesByOrder,
} from '../src/features/lifecycle/domain/inspirationCategoryDefinitions.js';
import {
    deleteCategory,
    getAllowedCategoryColorPresets,
    listCategories,
    updateCategory,
} from '../functions/api/_flowData/categoryDomain.js';

test('分类颜色提供且只提供 20 个唯一预设', () => {
    assert.equal(CATEGORY_COLOR_PRESETS.length, 20);
    assert.equal(new Set(CATEGORY_COLOR_PRESETS.map((preset) => preset.key)).size, 20);
    assert.equal(new Set(CATEGORY_COLOR_PRESETS.map((preset) => preset.color)).size, 20);
    assert.deepEqual(
        getAllowedCategoryColorPresets(),
        CATEGORY_COLOR_PRESETS.map((preset) => preset.key)
    );
});

test('保存颜色只生成颜色字段，不会覆盖分类固定 ID', () => {
    const colorFields = getCategoryColorFields(CATEGORY_COLOR_PRESETS[12]);
    assert.deepEqual(Object.keys(colorFields).sort(), ['color', 'dotColor', 'textColor']);

    const safeUpdates = sanitizeCategoryUpdates({
        id: 'blue',
        key: 'blue',
        label: '新的待办名称',
        ...colorFields,
        protected: false,
    });

    assert.equal(safeUpdates.id, undefined);
    assert.equal(safeUpdates.key, undefined);
    assert.equal(safeUpdates.protected, undefined);
    assert.equal(safeUpdates.label, '新的待办名称');
});

test('待办可以移动到任意位置，但身份始终保持 todo', () => {
    const categories = [
        { id: 'note', sortOrder: 0 },
        { id: 'todo', sortOrder: 1 },
        { id: 'emotion', sortOrder: 2 },
    ];
    const updates = buildCategoryOrderUpdates(categories, ['emotion', 'todo', 'note']);
    const orderById = new Map(updates.map(({ id, sortOrder }) => [id, sortOrder]));
    const reordered = sortCategoriesByOrder(categories.map((category) => ({
        ...category,
        sortOrder: orderById.get(category.id),
    })));

    assert.deepEqual(reordered.map((category) => category.id), ['emotion', 'todo', 'note']);
    assert.equal(reordered[1].id, 'todo');
    assert.equal(isProtectedInspirationCategory('todo'), true);
    assert.equal(isProtectedInspirationCategory('note'), false);
});

test('超过 20 个分类时允许复用颜色，并优先建议使用次数最少的颜色', () => {
    const categories = CATEGORY_COLOR_PRESETS.flatMap((preset) => [
        getCategoryColorFields(preset),
        getCategoryColorFields(preset),
    ]);
    categories.push(getCategoryColorFields(CATEGORY_COLOR_PRESETS[0]));

    assert.equal(getSuggestedCategoryColorPreset(categories).key, CATEGORY_COLOR_PRESETS[1].key);
});

test('分类 API 同步 20 色和 sortOrder，并继续保护待办删除', () => {
    const yDoc = new Y.Doc();

    updateCategory(yDoc, 'todo', { colorPreset: 'fuchsia', sortOrder: 0 });
    updateCategory(yDoc, 'emotion', { sortOrder: 1 });
    updateCategory(yDoc, 'note', { sortOrder: 2 });

    const categories = listCategories(yDoc);
    assert.deepEqual(categories.map((category) => category.id), ['todo', 'emotion', 'note']);
    assert.equal(categories[0].color, 'bg-fuchsia-400');
    assert.equal(categories[0].protected, true);
    assert.throws(
        () => deleteCategory(yDoc, 'todo', { moveItemsTo: 'note' }),
        (error) => error?.code === 'protected_category'
    );
});
