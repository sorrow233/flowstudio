import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, Reorder } from 'framer-motion';
import { Check, Plus, Sparkles, X } from 'lucide-react';
import { MAX_INSPIRATION_CATEGORIES } from './categoryManagerConstants';
import CategoryColorPicker from './CategoryColorPicker';
import CategoryManagerRow from './CategoryManagerRow';
import {
    CATEGORY_COLOR_PRESETS,
    getCategoryColorFields,
    getSuggestedCategoryColorPreset,
} from '../../domain/inspirationCategoryDefinitions';
import { useTranslation } from '../../../i18n';

const CategoryManager = ({
    isOpen,
    onClose,
    categories,
    onAdd,
    onUpdate,
    onRemove,
    onReorder,
    onOpenAiCategoryTransfer,
}) => {
    const { t } = useTranslation();
    const [orderedCategories, setOrderedCategories] = useState(categories);
    const orderedCategoriesRef = useRef(categories);
    const [isAdding, setIsAdding] = useState(false);
    const [newLabel, setNewLabel] = useState('');
    const [newColor, setNewColor] = useState(CATEGORY_COLOR_PRESETS[0]);
    const [expandedCategoryId, setExpandedCategoryId] = useState(null);

    useEffect(() => {
        setOrderedCategories(categories);
        orderedCategoriesRef.current = categories;
    }, [categories]);

    const updateLocalOrder = (nextCategories) => {
        orderedCategoriesRef.current = nextCategories;
        setOrderedCategories(nextCategories);
    };

    const commitOrder = () => {
        onReorder?.(orderedCategoriesRef.current.map((category) => category.id));
    };

    const moveCategoryByKeyboard = (categoryId, direction) => {
        const current = orderedCategoriesRef.current;
        const currentIndex = current.findIndex((category) => category.id === categoryId);
        const nextIndex = currentIndex + direction;
        if (currentIndex < 0 || nextIndex < 0 || nextIndex >= current.length) return;

        const next = [...current];
        [next[currentIndex], next[nextIndex]] = [next[nextIndex], next[currentIndex]];
        updateLocalOrder(next);
        onReorder?.(next.map((category) => category.id));
    };

    const openAddForm = () => {
        setNewColor(getSuggestedCategoryColorPreset(categories));
        setIsAdding(true);
    };

    const cancelAdd = () => {
        setNewLabel('');
        setIsAdding(false);
    };

    const handleAdd = () => {
        const label = newLabel.trim();
        if (!label || categories.length >= MAX_INSPIRATION_CATEGORIES) return;

        onAdd({
            label,
            ...getCategoryColorFields(newColor),
        });
        setNewLabel('');
        setNewColor(getSuggestedCategoryColorPreset([
            ...categories,
            getCategoryColorFields(newColor),
        ]));
        setIsAdding(false);
    };

    const handleOpenAiCategoryTransfer = () => {
        onClose?.();
        setTimeout(() => onOpenAiCategoryTransfer?.(), 0);
    };

    return (
        <AnimatePresence>
            {isOpen && (
                <div className="fixed inset-0 z-[150] flex items-center justify-center p-4 sm:p-6">
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        onClick={onClose}
                        className="absolute inset-0 bg-black/40 backdrop-blur-sm"
                    />

                    <motion.div
                        initial={{ opacity: 0, scale: 0.96, y: 18 }}
                        animate={{ opacity: 1, scale: 1, y: 0 }}
                        exit={{ opacity: 0, scale: 0.96, y: 18 }}
                        transition={{ type: 'spring', stiffness: 360, damping: 30 }}
                        className="relative flex max-h-[84vh] w-full max-w-lg flex-col overflow-hidden rounded-[26px] border border-gray-100 bg-white shadow-2xl dark:border-gray-800 dark:bg-gray-900"
                        onClick={(event) => event.stopPropagation()}
                    >
                        <div className="flex items-start justify-between gap-3 border-b border-gray-100 px-5 py-4 dark:border-gray-800">
                            <div>
                                <h3 className="text-lg font-semibold text-gray-900 dark:text-white">{t('categoryManager.title', 'Categories')}</h3>
                                <p className="mt-1 text-xs text-gray-400">{t('categoryManager.subtitle', 'Drag to reorder, edit name and color')}</p>
                            </div>
                            <div className="flex items-center gap-2">
                                <button
                                    type="button"
                                    onClick={handleOpenAiCategoryTransfer}
                                    className="inline-flex items-center gap-1.5 rounded-full border border-sky-100 bg-sky-50 px-3 py-1.5 text-xs font-medium text-sky-500 transition-colors hover:bg-sky-100 dark:border-sky-800 dark:bg-sky-900/20 dark:text-sky-300 dark:hover:bg-sky-900/35"
                                    title={t('categoryManager.aiClassifyTooltip', 'AI Classify')}
                                >
                                    <Sparkles size={12} />
                                    {t('categoryManager.aiClassify', 'AI Classify')}
                                </button>
                                <button type="button" onClick={onClose} className="rounded-full p-2 transition-colors hover:bg-gray-100 dark:hover:bg-gray-800" title={t('common.close', 'Close')}>
                                    <X size={20} className="text-gray-500" />
                                </button>
                            </div>
                        </div>

                        <div className="flex-1 overflow-y-auto p-4 sm:p-5">
                            <Reorder.Group
                                as="div"
                                axis="y"
                                values={orderedCategories}
                                onReorder={updateLocalOrder}
                                className="space-y-2"
                            >
                                {orderedCategories.map((category) => (
                                    <CategoryManagerRow
                                        key={category.id}
                                        category={category}
                                        categoryCount={orderedCategories.length}
                                        isExpanded={expandedCategoryId === category.id}
                                        onToggleExpanded={() => setExpandedCategoryId((current) => (
                                            current === category.id ? null : category.id
                                        ))}
                                        onUpdate={onUpdate}
                                        onRemove={(categoryId) => {
                                            onRemove(categoryId);
                                            setExpandedCategoryId((current) => (current === categoryId ? null : current));
                                        }}
                                        onMoveByKeyboard={moveCategoryByKeyboard}
                                        onOrderCommit={commitOrder}
                                    />
                                ))}
                            </Reorder.Group>

                            {isAdding ? (
                                <div className="mt-3 space-y-3 rounded-2xl border border-sky-100 bg-sky-50/45 p-4 dark:border-sky-800 dark:bg-sky-900/10">
                                    <div className="flex items-center gap-2">
                                        <input
                                            autoFocus
                                            maxLength={24}
                                            placeholder={t('categoryManager.newCategoryPlaceholder', 'Category name...')}
                                            value={newLabel}
                                            onChange={(event) => setNewLabel(event.target.value)}
                                            onKeyDown={(event) => {
                                                if (event.key === 'Enter') handleAdd();
                                                if (event.key === 'Escape') cancelAdd();
                                            }}
                                            className="min-w-0 flex-1 rounded-xl border border-sky-200 bg-white px-3 py-2 text-sm text-gray-700 outline-none transition-shadow focus:ring-2 focus:ring-sky-100 dark:border-sky-800 dark:bg-gray-900 dark:text-gray-200 dark:focus:ring-sky-900/40"
                                        />
                                        <button type="button" onClick={handleAdd} className="rounded-lg p-2 text-sky-500 transition-colors hover:bg-sky-100 dark:hover:bg-sky-900/30" title={t('common.add', 'Add')}>
                                            <Check size={16} />
                                        </button>
                                        <button type="button" onClick={cancelAdd} className="rounded-lg p-2 text-gray-400 transition-colors hover:bg-white dark:hover:bg-gray-900" title={t('common.cancel', 'Cancel')}>
                                            <X size={16} />
                                        </button>
                                    </div>
                                    <CategoryColorPicker value={newColor} onChange={setNewColor} label={t('categoryManager.newCategoryColor', 'Color')} />
                                </div>
                            ) : categories.length < MAX_INSPIRATION_CATEGORIES ? (
                                <button
                                    type="button"
                                    onClick={openAddForm}
                                    className="mt-3 flex w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-gray-200 py-3 text-sm font-medium text-gray-500 transition-all hover:border-sky-200 hover:bg-sky-50/50 hover:text-sky-500 dark:border-gray-700 dark:hover:border-sky-800 dark:hover:bg-sky-900/10"
                                >
                                    <Plus size={16} />
                                    {t('categoryManager.addCategory', 'Add category')}
                                </button>
                            ) : (
                                <div className="mt-3 w-full py-3 text-center text-xs text-gray-400">
                                    {t('categoryManager.maxReached', 'Max reached ({max})').replace('{max}', String(MAX_INSPIRATION_CATEGORIES))}
                                </div>
                            )}
                        </div>
                    </motion.div>
                </div>
            )}
        </AnimatePresence>
    );
};

export default CategoryManager;
