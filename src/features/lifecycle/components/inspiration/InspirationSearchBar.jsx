import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Search, X } from 'lucide-react';
import { hexToRgba } from './categoryThemeUtils';
import './inspiration-discovery.css';

const replaceCount = (template, count) => String(template || '').replace('{count}', count);

const InspirationSearchBar = ({
    accentHex = '#f472b6',
    closeLabel,
    isSearching,
    matchCount,
    onChange,
    openLabel,
    placeholder,
    query,
    resultLabel,
    totalCount,
}) => {
    const [isExpanded, setIsExpanded] = useState(false);
    const inputRef = useRef(null);
    const prefersReducedMotion = useReducedMotion();

    const expandSearch = useCallback(() => {
        setIsExpanded(true);
    }, []);

    const collapseSearch = useCallback(() => {
        onChange('');
        setIsExpanded(false);
    }, [onChange]);

    useEffect(() => {
        if (!isExpanded) return undefined;
        const frameId = window.requestAnimationFrame(() => inputRef.current?.focus());
        return () => window.cancelAnimationFrame(frameId);
    }, [isExpanded]);

    useEffect(() => {
        const handleKeyDown = (event) => {
            const target = event.target;
            const isEditing = (
                target instanceof HTMLInputElement
                || target instanceof HTMLTextAreaElement
                || target?.isContentEditable
            );

            if (event.key === '/' && !event.metaKey && !event.ctrlKey && !event.altKey && !isEditing) {
                event.preventDefault();
                if (isExpanded) {
                    inputRef.current?.focus();
                } else {
                    expandSearch();
                }
                return;
            }

            if (event.key === 'Escape' && isExpanded) {
                event.preventDefault();
                collapseSearch();
            }
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [collapseSearch, expandSearch, isExpanded]);

    const motionTransition = prefersReducedMotion
        ? { duration: 0 }
        : { type: 'spring', stiffness: 430, damping: 34, mass: 0.78 };
    const resolvedPlaceholder = replaceCount(placeholder, totalCount);

    return (
        <motion.div
            layout
            initial={false}
            transition={motionTransition}
            data-expanded={isExpanded ? 'true' : 'false'}
            className={`inspiration-search-shell relative flex h-10 min-w-0 items-center overflow-hidden rounded-full border backdrop-blur-md ${isExpanded
                ? 'flex-1 bg-white/80 dark:bg-gray-900/75'
                : 'w-10 flex-none'
                }`}
            style={{
                '--inspiration-search-accent': accentHex,
                borderColor: hexToRgba(accentHex, isExpanded ? 0.22 : 0.16),
                backgroundColor: isExpanded ? undefined : hexToRgba(accentHex, 0.09),
                boxShadow: isExpanded ? `0 8px 28px ${hexToRgba(accentHex, 0.08)}` : 'none',
            }}
        >
            <motion.button
                type="button"
                onClick={() => {
                    if (isExpanded) {
                        inputRef.current?.focus();
                        return;
                    }
                    expandSearch();
                }}
                whileHover={prefersReducedMotion ? undefined : { scale: 1.06, rotate: -4 }}
                whileTap={prefersReducedMotion ? undefined : { scale: 0.9 }}
                transition={motionTransition}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-current/25"
                style={{ color: accentHex }}
                aria-label={openLabel}
                aria-expanded={isExpanded}
                title={`${openLabel} · /`}
            >
                <Search size={16} strokeWidth={1.8} />
            </motion.button>

            <AnimatePresence initial={false}>
                {isExpanded && (
                    <motion.div
                        key="expanded-search"
                        initial={prefersReducedMotion ? false : { opacity: 0, x: 12 }}
                        animate={{ opacity: 1, x: 0 }}
                        exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, x: 8 }}
                        transition={prefersReducedMotion ? { duration: 0 } : { duration: 0.2, ease: 'easeOut' }}
                        className="flex min-w-0 flex-1 items-center pr-2"
                    >
                        <input
                            ref={inputRef}
                            type="search"
                            value={query}
                            onChange={(event) => onChange(event.target.value)}
                            placeholder={resolvedPlaceholder}
                            className="inspiration-search-input h-9 min-w-0 flex-1 bg-transparent pr-2 text-sm font-light text-gray-700 outline-none placeholder:text-gray-400 dark:text-gray-200 dark:placeholder:text-gray-600"
                            aria-label={resolvedPlaceholder}
                        />

                        {query && (
                            <span className="hidden shrink-0 whitespace-nowrap text-[10px] font-medium tabular-nums text-gray-400 sm:inline">
                                {isSearching ? '…' : replaceCount(resultLabel, matchCount)}
                            </span>
                        )}

                        <motion.button
                            type="button"
                            onClick={collapseSearch}
                            whileHover={prefersReducedMotion ? undefined : { scale: 1.08 }}
                            whileTap={prefersReducedMotion ? undefined : { scale: 0.9 }}
                            className="ml-1.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-gray-300 outline-none transition-colors hover:bg-gray-100/80 hover:text-gray-500 focus-visible:ring-2 focus-visible:ring-current/20 dark:text-gray-600 dark:hover:bg-gray-800 dark:hover:text-gray-300"
                            aria-label={closeLabel}
                        >
                            <X size={14} />
                        </motion.button>
                    </motion.div>
                )}
            </AnimatePresence>
        </motion.div>
    );
};

export default React.memo(InspirationSearchBar);
