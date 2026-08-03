import { CATEGORY_COLOR_PRESETS } from '../../domain/inspirationCategoryDefinitions';

const COLOR_HEX_MAP = Object.fromEntries(
    CATEGORY_COLOR_PRESETS.flatMap((preset) => (
        [preset.color, preset.dotColor, preset.textColor]
            .flatMap((value) => String(value || '').split(/\s+/))
            .filter(Boolean)
            .map((token) => [token.replace(/^(?:bg|text)-/, ''), preset.hex])
    ))
);

const DEFAULT_ACCENT_HEX = '#f472b6';

const extractHexFromToken = (token) => {
    if (!token) return null;

    const directHexMatch = token.match(/^(?:bg|text)-\[(#[0-9a-fA-F]{6})\]$/);
    if (directHexMatch) return directHexMatch[1];

    const paletteMatch = token.match(/^(?:bg|text)-([a-z]+-\d{3})$/);
    if (!paletteMatch) return null;

    return COLOR_HEX_MAP[paletteMatch[1]] || null;
};

export const resolveCategoryAccentHex = (category) => {
    if (!category) return DEFAULT_ACCENT_HEX;

    const sources = [category.color, category.dotColor, category.textColor]
        .filter(Boolean)
        .flatMap((value) => String(value).split(/\s+/).filter(Boolean));

    for (const token of sources) {
        const hex = extractHexFromToken(token);
        if (hex) return hex;
    }

    return DEFAULT_ACCENT_HEX;
};

export const hexToRgba = (hex, alpha = 1) => {
    if (!hex || typeof hex !== 'string') {
        return `rgba(244, 114, 182, ${alpha})`;
    }

    const normalized = hex.replace('#', '');
    if (normalized.length !== 6) {
        return `rgba(244, 114, 182, ${alpha})`;
    }

    const r = parseInt(normalized.slice(0, 2), 16);
    const g = parseInt(normalized.slice(2, 4), 16);
    const b = parseInt(normalized.slice(4, 6), 16);

    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
};
