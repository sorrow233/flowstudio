import React, { useEffect, useRef } from 'react';
import { Search, X } from 'lucide-react';

const replaceCount = (template, count) => String(template || '').replace('{count}', count);

const InspirationSearchBar = ({
    isSearching,
    matchCount,
    onChange,
    placeholder,
    query,
    resultLabel,
    totalCount,
    clearLabel,
}) => {
    const inputRef = useRef(null);

    useEffect(() => {
        const handleKeyDown = (event) => {
            if (event.key !== '/' || event.metaKey || event.ctrlKey || event.altKey) return;
            const target = event.target;
            if (
                target instanceof HTMLInputElement
                || target instanceof HTMLTextAreaElement
                || target?.isContentEditable
            ) return;

            event.preventDefault();
            inputRef.current?.focus();
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, []);

    return (
        <div className="relative min-w-0 flex-1">
            <Search
                size={16}
                className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-gray-300 dark:text-gray-600"
            />
            <input
                ref={inputRef}
                type="search"
                value={query}
                onChange={(event) => onChange(event.target.value)}
                placeholder={replaceCount(placeholder, totalCount)}
                className="h-10 w-full rounded-full border border-gray-100/80 bg-white/75 pl-11 pr-24 text-sm font-light text-gray-700 shadow-sm outline-none backdrop-blur-md transition-[border-color,box-shadow,background-color] placeholder:text-gray-400 focus:border-pink-200 focus:bg-white focus:shadow-[0_8px_30px_rgba(244,114,182,0.08)] dark:border-gray-800 dark:bg-gray-900/70 dark:text-gray-200 dark:placeholder:text-gray-600 dark:focus:border-pink-900 dark:focus:bg-gray-900"
                aria-label={replaceCount(placeholder, totalCount)}
            />
            <div className="absolute right-3 top-1/2 flex -translate-y-1/2 items-center gap-2">
                {query && (
                    <span className="hidden whitespace-nowrap font-mono text-[9px] tabular-nums text-gray-400 sm:inline">
                        {isSearching ? '…' : replaceCount(resultLabel, matchCount)}
                    </span>
                )}
                {query ? (
                    <button
                        type="button"
                        onClick={() => onChange('')}
                        className="rounded-full p-1 text-gray-300 transition-colors hover:bg-gray-100 hover:text-gray-600 dark:text-gray-600 dark:hover:bg-gray-800 dark:hover:text-gray-300"
                        aria-label={clearLabel}
                    >
                        <X size={14} />
                    </button>
                ) : (
                    <kbd className="hidden rounded border border-gray-100 bg-white/70 px-1.5 py-0.5 font-mono text-[9px] text-gray-300 dark:border-gray-800 dark:bg-gray-900 dark:text-gray-700 sm:inline">/</kbd>
                )}
            </div>
        </div>
    );
};

export default React.memo(InspirationSearchBar);
