import React, { useEffect, useState } from 'react';
import { Reorder, useDragControls } from 'framer-motion';
import {
    Check,
    Edit2,
    GripVertical,
    Layers2,
    LockKeyhole,
    Trash2,
    X,
} from 'lucide-react';
import CategoryColorPicker from './CategoryColorPicker';
import InspirationSubcategoryEditor from './InspirationSubcategoryEditor';
import { normalizeInspirationSubcategories } from './inspirationSubcategoryUtils';
import {
    findCategoryColorPreset,
    getCategoryColorFields,
    isProtectedInspirationCategory,
} from '../../domain/inspirationCategoryDefinitions';
import { useTranslation } from '../../../i18n';

const CategoryManagerRow = ({
    category,
    categoryCount,
    isExpanded,
    onToggleExpanded,
    onUpdate,
    onRemove,
    onMoveByKeyboard,
    onOrderCommit,
}) => {
    const { t } = useTranslation();
    const dragControls = useDragControls();
    const [isEditing, setIsEditing] = useState(false);
    const [editLabel, setEditLabel] = useState(category.label || '');
    const [editColor, setEditColor] = useState(() => findCategoryColorPreset(category));
    const [isDeleteConfirming, setIsDeleteConfirming] = useState(false);
    const isProtected = isProtectedInspirationCategory(category.id);
    const subcategoryCount = normalizeInspirationSubcategories(category.subcategories).length;

    useEffect(() => {
        if (isEditing) return;
        setEditLabel(category.label || '');
        setEditColor(findCategoryColorPreset(category));
    }, [category, isEditing]);

    const startEdit = () => {
        setEditLabel(category.label || '');
        setEditColor(findCategoryColorPreset(category));
        setIsDeleteConfirming(false);
        setIsEditing(true);
    };

    const cancelEdit = () => {
        setIsEditing(false);
        setEditLabel(category.label || '');
        setEditColor(findCategoryColorPreset(category));
    };

    const saveEdit = () => {
        const label = editLabel.trim();
        if (!label) return;

        onUpdate(category.id, {
            label,
            ...getCategoryColorFields(editColor),
        });
        setIsEditing(false);
    };

    const handleEditKeyDown = (event) => {
        if (event.key === 'Enter') saveEdit();
        if (event.key === 'Escape') cancelEdit();
    };

    return (
        <Reorder.Item
            as="div"
            value={category}
            dragListener={false}
            dragControls={dragControls}
            dragElastic={0.06}
            onDragEnd={onOrderCommit}
            layout
            whileDrag={{ scale: 1.015, zIndex: 20 }}
            className="group relative overflow-hidden rounded-2xl border border-transparent bg-gray-50/90 transition-colors hover:border-gray-200 dark:bg-gray-800/55 dark:hover:border-gray-700"
        >
            <div className="flex items-center gap-2.5 p-3">
                <button
                    type="button"
                    onPointerDown={(event) => {
                        if (!isEditing) dragControls.start(event);
                    }}
                    onKeyDown={(event) => {
                        if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
                        event.preventDefault();
                        onMoveByKeyboard(category.id, event.key === 'ArrowUp' ? -1 : 1);
                    }}
                    disabled={isEditing}
                    className="touch-none cursor-grab rounded-lg p-1 text-gray-300 transition-colors hover:bg-white hover:text-gray-500 active:cursor-grabbing disabled:cursor-default disabled:opacity-30 dark:hover:bg-gray-900 dark:hover:text-gray-300"
                    title={t('categoryManager.dragHint', 'Drag to reorder')}
                    aria-label={category.label}
                >
                    <GripVertical size={16} />
                </button>

                {isEditing ? (
                    <div className="min-w-0 flex-1 space-y-3">
                        <div className="flex items-center gap-2">
                            <input
                                autoFocus
                                maxLength={24}
                                value={editLabel}
                                onChange={(event) => setEditLabel(event.target.value)}
                                onKeyDown={handleEditKeyDown}
                                className="min-w-0 flex-1 rounded-xl border border-sky-200 bg-white px-3 py-2 text-sm text-gray-700 outline-none transition-shadow focus:ring-2 focus:ring-sky-100 dark:border-sky-800 dark:bg-gray-900 dark:text-gray-200 dark:focus:ring-sky-900/40"
                                aria-label={t('categoryManager.newCategoryPlaceholder', 'Category name')}
                            />
                            <button type="button" onClick={saveEdit} className="rounded-lg p-2 text-emerald-500 transition-colors hover:bg-emerald-50 dark:hover:bg-emerald-900/20" title={t('common.save', 'Save')}>
                                <Check size={16} />
                            </button>
                            <button type="button" onClick={cancelEdit} className="rounded-lg p-2 text-gray-400 transition-colors hover:bg-white dark:hover:bg-gray-900" title={t('common.cancel', 'Cancel')}>
                                <X size={16} />
                            </button>
                        </div>
                        <CategoryColorPicker value={editColor} onChange={setEditColor} />
                    </div>
                ) : (
                    <>
                        <span className={`h-3 w-3 shrink-0 rounded-full ${category.dotColor || category.color || 'bg-gray-400'}`} />
                        <span className="min-w-0 flex-1 truncate text-sm font-medium text-gray-700 dark:text-gray-300">
                            {category.label}
                        </span>

                        <div className="flex items-center gap-0.5 opacity-100 transition-opacity sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
                            {isDeleteConfirming ? (
                                <>
                                    <span className="mr-1 text-[11px] font-medium text-red-500">{t('categoryManager.confirmDeleteShort', 'Delete?')}</span>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            onRemove(category.id);
                                            setIsDeleteConfirming(false);
                                        }}
                                        className="rounded-lg p-1.5 text-red-500 transition-colors hover:bg-red-50 dark:hover:bg-red-900/20"
                                        title={t('categoryManager.confirmDelete', 'Confirm delete')}
                                    >
                                        <Check size={14} />
                                    </button>
                                    <button type="button" onClick={() => setIsDeleteConfirming(false)} className="rounded-lg p-1.5 text-gray-400 transition-colors hover:bg-white dark:hover:bg-gray-900" title={t('common.cancel', 'Cancel')}>
                                        <X size={14} />
                                    </button>
                                </>
                            ) : (
                                <>
                                    <button
                                        type="button"
                                        onClick={onToggleExpanded}
                                        className={`inline-flex items-center gap-1 rounded-lg px-1.5 py-1.5 text-gray-400 transition-colors hover:bg-sky-50 hover:text-sky-500 dark:hover:bg-sky-900/20 ${isExpanded ? 'bg-sky-50 text-sky-500 dark:bg-sky-900/20 dark:text-sky-300' : ''}`}
                                        title={t('categoryManager.manageSubcategories', 'Manage subcategories')}
                                    >
                                        <Layers2 size={14} />
                                        {subcategoryCount > 0 && <span className="text-[10px] font-semibold">{subcategoryCount}</span>}
                                    </button>
                                    <button type="button" onClick={startEdit} className="rounded-lg p-1.5 text-gray-400 transition-colors hover:bg-sky-50 hover:text-sky-500 dark:hover:bg-sky-900/20" title={t('categoryManager.editNameColor', 'Edit name and color')}>
                                        <Edit2 size={14} />
                                    </button>
                                    {isProtected ? (
                                        <span className="rounded-lg p-1.5 text-gray-300 dark:text-gray-600" title={t('categoryManager.protectedTodo', 'Cannot delete protected category')}>
                                            <LockKeyhole size={14} />
                                        </span>
                                    ) : categoryCount > 1 ? (
                                        <button type="button" onClick={() => setIsDeleteConfirming(true)} className="rounded-lg p-1.5 text-gray-400 transition-colors hover:bg-red-50 hover:text-red-500 dark:hover:bg-red-900/20" title={t('categoryManager.deleteCategory', 'Delete category')}>
                                            <Trash2 size={14} />
                                        </button>
                                    ) : null}
                                </>
                            )}
                        </div>
                    </>
                )}
            </div>

            {isExpanded && !isEditing && (
                <InspirationSubcategoryEditor category={category} onUpdate={onUpdate} />
            )}
        </Reorder.Item>
    );
};

export default CategoryManagerRow;
