import * as Y from 'yjs';
import { ALL_DEFAULT_TEMPLATE_IDS, DEFAULT_TEMPLATE_SOURCE } from '../../data/defaultTemplate.js';

const readValue = (value) => {
    if (value instanceof Y.Map) {
        return value.toJSON();
    }

    return value;
};

const isPlainObject = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value);

export const isDefaultTemplateItem = (value) => {
    const item = readValue(value);

    if (!isPlainObject(item)) {
        return false;
    }

    if (item.systemSource === DEFAULT_TEMPLATE_SOURCE) {
        return true;
    }

    return typeof item.id === 'string' && ALL_DEFAULT_TEMPLATE_IDS.has(item.id);
};

export const getDefaultTemplateItemIndexes = (doc, arrayName = 'all_projects') => {
    if (!doc) return [];

    const yArray = doc.getArray(arrayName);
    const indexes = [];

    yArray.toArray().forEach((item, index) => {
        if (isDefaultTemplateItem(item)) {
            indexes.push(index);
        }
    });

    return indexes;
};

export const removeDefaultTemplateItemsFromArray = (doc, arrayName) => {
    const indexes = getDefaultTemplateItemIndexes(doc, arrayName);

    if (indexes.length === 0) {
        return 0;
    }

    const yArray = doc.getArray(arrayName);
    doc.transact(() => {
        indexes
            .sort((a, b) => b - a)
            .forEach((index) => {
                yArray.delete(index, 1);
            });
    });

    return indexes.length;
};

export const removeDefaultTemplateItems = (doc, arrayName) => {
    if (arrayName) {
        return removeDefaultTemplateItemsFromArray(doc, arrayName);
    }
    return (
        removeDefaultTemplateItemsFromArray(doc, 'all_projects')
        + removeDefaultTemplateItemsFromArray(doc, 'all_commands')
    );
};
