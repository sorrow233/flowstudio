import React from 'react';
import { Check } from 'lucide-react';
import { CATEGORY_COLOR_PRESETS } from '../../domain/inspirationCategoryDefinitions';
import { useTranslation } from '../../../i18n';

const CategoryColorPicker = ({ value, onChange, label }) => {
    const { t } = useTranslation();
    const resolvedLabel = label || t('categoryManager.selectColor', 'Color');
    return (
    <div className="space-y-2" aria-label={resolvedLabel}>
        <div className="flex items-center justify-between text-[11px] text-gray-400 dark:text-gray-500">
            <span>{resolvedLabel}</span>
            <span>{t('categoryManager.colorCount', '20 colors')}</span>
        </div>
        <div className="flex flex-wrap gap-2">
            {CATEGORY_COLOR_PRESETS.map((preset) => {
                const isSelected = value?.key === preset.key;

                return (
                    <button
                        key={preset.key}
                        type="button"
                        onClick={() => onChange(preset)}
                        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${preset.dotColor} transition-transform hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-gray-900 ${isSelected ? 'scale-110 ring-2 ring-gray-800 ring-offset-2 dark:ring-white dark:ring-offset-gray-900' : ''}`}
                        title={preset.key}
                        aria-label={`${resolvedLabel}: ${preset.key}`}
                        aria-pressed={isSelected}
                    >
                        {isSelected && <Check size={12} strokeWidth={3} className="text-white drop-shadow-sm" />}
                    </button>
                );
            })}
        </div>
    </div>
    );
};

export default CategoryColorPicker;
