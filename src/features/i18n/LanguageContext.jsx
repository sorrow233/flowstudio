import React, { createContext, useContext, useState, useEffect } from 'react';
import zh from './locales/zh';
import en from './locales/en';
import ja from './locales/ja';
import ko from './locales/ko';

export const LANGUAGE_STORAGE_KEY = 'flowstudio_language';
export const SUPPORTED_LANGUAGES = ['zh', 'en', 'ja', 'ko'];

// 可用语言
const locales = { zh, en, ja, ko };

// 默认语言
const DEFAULT_LANGUAGE = 'zh';

// 语言上下文
const LanguageContext = createContext(null);

/**
 * 从 URL 查询参数或路径前缀识别语言
 * 支持 ?lang=ja 与 /ja、/ja/data 等路径
 */
export const detectLanguageFromUrl = (pathname = '', search = '') => {
    try {
        if (search) {
            const params = new URLSearchParams(search);
            const langParam = String(params.get('lang') || '').trim().toLowerCase();
            const shortParam = langParam.split('-')[0];
            if (locales[shortParam]) {
                return shortParam;
            }
        }
    } catch {
        // Ignore invalid query string
    }

    const segments = String(pathname || '').split('/').filter(Boolean);
    const first = String(segments[0] || '').trim().toLowerCase();
    if (locales[first]) {
        return first;
    }

    return null;
};

/**
 * 检测语言优先级：URL (/ja 或 ?lang=ja) > localStorage > navigator.language > 默认中文
 * @returns {string} 语言代码 (zh | en | ja | ko)
 */
export const detectLanguage = () => {
    if (typeof window !== 'undefined') {
        const urlLang = detectLanguageFromUrl(window.location.pathname, window.location.search);
        if (urlLang && locales[urlLang]) {
            return urlLang;
        }

        try {
            const saved = localStorage.getItem(LANGUAGE_STORAGE_KEY);
            if (saved && locales[saved]) {
                return saved;
            }
        } catch {
            // Ignore storage errors
        }
    }

    const browserLang = (typeof navigator !== 'undefined' && (navigator.language || navigator.userLanguage)) || '';
    const lower = String(browserLang).toLowerCase();

    if (lower.startsWith('zh')) return 'zh';
    if (lower.startsWith('en')) return 'en';
    if (lower.startsWith('ja')) return 'ja';
    if (lower.startsWith('ko')) return 'ko';

    return DEFAULT_LANGUAGE;
};

/**
 * 获取嵌套对象中的值
 */
const getNestedValue = (obj, path) => {
    const keys = path.split('.');
    let result = obj;

    for (const key of keys) {
        if (result && typeof result === 'object' && key in result) {
            result = result[key];
        } else {
            return undefined;
        }
    }

    return result;
};

const persistLanguage = (lang) => {
    if (typeof window === 'undefined' || !locales[lang]) return;
    try {
        localStorage.setItem(LANGUAGE_STORAGE_KEY, lang);
    } catch {
        // Ignore storage errors
    }
    if (typeof document !== 'undefined') {
        document.documentElement.lang = lang;
    }
    try {
        window.dispatchEvent(new CustomEvent('flowstudio:language-change', { detail: lang }));
    } catch {
        // Ignore event dispatch errors
    }
};

/**
 * 语言提供者组件
 */
export const LanguageProvider = ({ children }) => {
    const [language, setLanguageState] = useState(() => {
        const initial = detectLanguage();
        if (typeof window !== 'undefined') {
            const urlLang = detectLanguageFromUrl(window.location.pathname, window.location.search);
            if (urlLang) {
                try {
                    localStorage.setItem(LANGUAGE_STORAGE_KEY, urlLang);
                } catch {
                    // Ignore storage errors
                }
            }
            if (typeof document !== 'undefined') {
                document.documentElement.lang = initial;
            }
        }
        return initial;
    });

    useEffect(() => {
        persistLanguage(language);
    }, [language]);

    const setLanguage = (lang) => {
        if (locales[lang]) {
            persistLanguage(lang);
            setLanguageState(lang);
        } else {
            console.warn(`[i18n] Unsupported language: ${lang}`);
        }
    };

    const toggleLanguage = () => {
        setLanguageState(prev => {
            const next = prev === 'zh' ? 'en' : prev === 'en' ? 'ja' : prev === 'ja' ? 'ko' : 'zh';
            persistLanguage(next);
            return next;
        });
    };

    const t = (key, fallback) => {
        const translations = locales[language];
        const value = getNestedValue(translations, key);

        if (value !== undefined) {
            return value;
        }

        if (fallback !== undefined) {
            return fallback;
        }

        console.warn(`[i18n] Missing translation: ${key}`);
        return key;
    };

    const value = {
        language,
        setLanguage,
        toggleLanguage,
        t,
        translations: locales[language],
    };

    return (
        <LanguageContext.Provider value={value}>
            {children}
        </LanguageContext.Provider>
    );
};

export const useLanguage = () => {
    const context = useContext(LanguageContext);
    if (!context) {
        throw new Error('useLanguage must be used within a LanguageProvider');
    }
    return context;
};

export const useTranslation = () => {
    const { t, language, toggleLanguage, setLanguage } = useLanguage();
    return { t, language, toggleLanguage, setLanguage };
};

export default LanguageContext;
