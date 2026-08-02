import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { CalendarDays, RotateCcw, X } from 'lucide-react';
import {
    createTimelinePeriodKey,
    formatTimelinePeriodLabel,
    formatTimelineWeekLabel,
} from './ideaDiscoveryUtils';
import './inspiration-discovery.css';

const getYearPeriod = (year) => ({ level: 'year', year });
const getMonthPeriod = (year, month) => ({ level: 'month', year, month });
const getWeekPeriod = (week) => ({
    level: 'week',
    year: week.year,
    month: week.month,
    weekStart: week.weekStart,
});

const TimelineButton = ({ active, count, label, level, onClick }) => {
    const lineWidths = {
        year: active ? 'w-9' : 'w-5 group-hover:w-8',
        month: active ? 'w-7' : 'w-3 group-hover:w-6',
        week: active ? 'w-5' : 'w-2 group-hover:w-4',
    };
    const labelSizes = {
        year: 'text-[13px] tracking-[0.18em]',
        month: 'text-[11px] tracking-[0.12em]',
        week: 'text-[10px] tracking-[0.08em]',
    };

    return (
        <button
            type="button"
            onClick={onClick}
            aria-current={active ? 'true' : 'false'}
            className={`group flex min-h-8 w-full items-center text-left transition-colors ${active
                ? 'text-pink-500 dark:text-pink-300'
                : 'text-gray-400 hover:text-gray-700 dark:text-gray-600 dark:hover:text-gray-300'
                }`}
        >
            <span
                aria-hidden="true"
                className={`inspiration-timeline-line h-px flex-none bg-current transition-[width] duration-300 ${lineWidths[level]}`}
            />
            <span className={`inspiration-timeline-label ml-2 whitespace-nowrap font-mono ${labelSizes[level]}`}>
                {label}
            </span>
            <span className="ml-1.5 font-mono text-[9px] tabular-nums opacity-45">{count}</span>
        </button>
    );
};

const TimelineTree = ({ activePeriod, allTimeLabel, monthSuffix, timeline, onSelect }) => {
    const activeYear = activePeriod?.year;
    const activeMonth = activePeriod?.month;
    const activeKey = createTimelinePeriodKey(activePeriod);

    return (
        <div className="space-y-1">
            <button
                type="button"
                onClick={() => onSelect(null)}
                className={`mb-2 flex items-center gap-2 text-[10px] font-medium tracking-[0.12em] transition-colors ${!activePeriod
                    ? 'text-pink-500 dark:text-pink-300'
                    : 'text-gray-400 hover:text-gray-700 dark:text-gray-600 dark:hover:text-gray-300'
                    }`}
            >
                <RotateCcw size={11} />
                <span>{allTimeLabel}</span>
                <span className="font-mono opacity-50">{timeline.totalCount}</span>
            </button>

            {timeline.years.map((yearNode) => {
                const yearPeriod = getYearPeriod(yearNode.year);
                const yearExpanded = activeYear === yearNode.year;
                const yearActive = activeKey === createTimelinePeriodKey(yearPeriod);

                return (
                    <div key={yearNode.year}>
                        <TimelineButton
                            active={yearActive}
                            count={yearNode.count}
                            label={yearNode.year}
                            level="year"
                            onClick={() => onSelect(yearPeriod)}
                        />

                        <AnimatePresence initial={false}>
                            {yearExpanded && (
                                <motion.div
                                    initial={{ height: 0, opacity: 0 }}
                                    animate={{ height: 'auto', opacity: 1 }}
                                    exit={{ height: 0, opacity: 0 }}
                                    transition={{ duration: 0.18, ease: 'easeOut' }}
                                    className="overflow-hidden pl-2"
                                >
                                    {yearNode.months.map((monthNode) => {
                                        const monthPeriod = getMonthPeriod(yearNode.year, monthNode.month);
                                        const monthExpanded = activeMonth === monthNode.month;
                                        const monthActive = activeKey === createTimelinePeriodKey(monthPeriod);

                                        return (
                                            <div key={monthNode.month}>
                                                <TimelineButton
                                                    active={monthActive}
                                                    count={monthNode.count}
                                                    label={`${monthNode.month}${monthSuffix}`}
                                                    level="month"
                                                    onClick={() => onSelect(monthPeriod)}
                                                />

                                                <AnimatePresence initial={false}>
                                                    {monthExpanded && (
                                                        <motion.div
                                                            initial={{ height: 0, opacity: 0 }}
                                                            animate={{ height: 'auto', opacity: 1 }}
                                                            exit={{ height: 0, opacity: 0 }}
                                                            transition={{ duration: 0.16, ease: 'easeOut' }}
                                                            className="overflow-hidden pl-2"
                                                        >
                                                            {monthNode.weeks.map((week) => {
                                                                const weekPeriod = getWeekPeriod(week);
                                                                return (
                                                                    <TimelineButton
                                                                        key={week.weekStart}
                                                                        active={activeKey === createTimelinePeriodKey(weekPeriod)}
                                                                        count={week.count}
                                                                        label={formatTimelineWeekLabel(week.weekStart)}
                                                                        level="week"
                                                                        onClick={() => onSelect(weekPeriod)}
                                                                    />
                                                                );
                                                            })}
                                                        </motion.div>
                                                    )}
                                                </AnimatePresence>
                                            </div>
                                        );
                                    })}
                                </motion.div>
                            )}
                        </AnimatePresence>
                    </div>
                );
            })}
        </div>
    );
};

const InspirationTimelineRail = ({
    activePeriod,
    accentHex,
    allTimeLabel,
    categoryLabel,
    closeLabel,
    monthSuffix,
    timeline,
    timelineLabel,
    onSelect,
}) => {
    const [isMobileOpen, setIsMobileOpen] = useState(false);
    const closeButtonRef = useRef(null);
    const activeLabel = useMemo(
        () => formatTimelinePeriodLabel(activePeriod, allTimeLabel),
        [activePeriod, allTimeLabel]
    );

    useEffect(() => {
        if (!isMobileOpen) return undefined;
        closeButtonRef.current?.focus();

        const handleKeyDown = (event) => {
            if (event.key === 'Escape') setIsMobileOpen(false);
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [isMobileOpen]);

    const handleMobileSelect = (period) => {
        onSelect(period);
        if (period?.level === 'week' || !period) setIsMobileOpen(false);
    };

    if (timeline.years.length === 0) return null;

    return (
        <>
            <button
                type="button"
                onClick={() => setIsMobileOpen(true)}
                className="inspiration-timeline-mobile-trigger h-10 shrink-0 items-center gap-2 rounded-full border border-gray-100/80 bg-white/75 px-3 text-xs font-medium text-gray-500 shadow-sm backdrop-blur-md transition-colors hover:text-pink-500 dark:border-gray-800 dark:bg-gray-900/70 dark:text-gray-400 dark:hover:text-pink-300"
                aria-label={`${timelineLabel}：${activeLabel}`}
            >
                <CalendarDays size={15} style={{ color: accentHex }} />
                <span className="max-w-[7rem] truncate">{activeLabel}</span>
            </button>

            {typeof document !== 'undefined' && createPortal(
                <>
                    <aside
                        className="inspiration-timeline-desktop fixed right-6 top-1/2 z-30 max-h-[min(68vh,620px)] w-32 -translate-y-1/2 flex-col overflow-y-auto py-4 pr-2 no-scrollbar 2xl:right-[max(2rem,calc((100vw-80rem)/2))]"
                        aria-label={`${categoryLabel} · ${timelineLabel}`}
                    >
                        <p className="mb-3 pl-0.5 text-[9px] font-medium uppercase tracking-[0.22em] text-gray-300 dark:text-gray-700">
                            {timelineLabel}
                        </p>
                        <TimelineTree
                            activePeriod={activePeriod}
                            allTimeLabel={allTimeLabel}
                            monthSuffix={monthSuffix}
                            timeline={timeline}
                            onSelect={onSelect}
                        />
                    </aside>

                    <AnimatePresence>
                        {isMobileOpen && (
                            <motion.div
                                initial={{ opacity: 0 }}
                                animate={{ opacity: 1 }}
                                exit={{ opacity: 0 }}
                                className="fixed inset-0 z-[110] flex items-end bg-gray-950/20 p-3 backdrop-blur-sm md:items-center md:justify-center"
                                onClick={() => setIsMobileOpen(false)}
                            >
                                <motion.div
                                    role="dialog"
                                    aria-modal="true"
                                    aria-label={`${categoryLabel} · ${timelineLabel}`}
                                    initial={{ opacity: 0, y: 28, scale: 0.98 }}
                                    animate={{ opacity: 1, y: 0, scale: 1 }}
                                    exit={{ opacity: 0, y: 28, scale: 0.98 }}
                                    transition={{ duration: 0.2, ease: 'easeOut' }}
                                    className="max-h-[78dvh] w-full max-w-sm overflow-hidden rounded-[2rem] border border-white/70 bg-white/95 shadow-2xl dark:border-gray-800 dark:bg-gray-950/95"
                                    onClick={(event) => event.stopPropagation()}
                                >
                                    <div className="flex items-start justify-between border-b border-gray-100 px-6 py-5 dark:border-gray-800">
                                        <div>
                                            <p className="text-[10px] font-medium uppercase tracking-[0.2em] text-gray-400">{timelineLabel}</p>
                                            <h3 className="mt-1 text-lg font-light text-gray-900 dark:text-white">{categoryLabel}</h3>
                                        </div>
                                        <button
                                            ref={closeButtonRef}
                                            type="button"
                                            onClick={() => setIsMobileOpen(false)}
                                            className="rounded-full p-2 text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-700 dark:hover:bg-gray-800 dark:hover:text-gray-200"
                                            aria-label={closeLabel}
                                        >
                                            <X size={18} />
                                        </button>
                                    </div>
                                    <div className="max-h-[calc(78dvh-88px)] overflow-y-auto px-6 py-5 custom-scrollbar">
                                        <TimelineTree
                                            activePeriod={activePeriod}
                                            allTimeLabel={allTimeLabel}
                                            monthSuffix={monthSuffix}
                                            timeline={timeline}
                                            onSelect={handleMobileSelect}
                                        />
                                    </div>
                                </motion.div>
                            </motion.div>
                        )}
                    </AnimatePresence>
                </>,
                document.body
            )}
        </>
    );
};

export default React.memo(InspirationTimelineRail);
