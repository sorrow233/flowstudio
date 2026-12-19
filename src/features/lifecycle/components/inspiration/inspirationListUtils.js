const RECENT_IDEA_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

const toSafeTimestamp = (timestamp) => {
    const value = Number(timestamp);
    return Number.isFinite(value) && value > 0 ? value : Date.now();
};

const getWeekRange = (timestamp) => {
    const date = new Date(toSafeTimestamp(timestamp));
    const weekStart = new Date(date.getTime());
    const day = weekStart.getDay();
    const diff = weekStart.getDate() - day + (day === 0 ? -6 : 1);
    weekStart.setDate(diff);
    weekStart.setHours(0, 0, 0, 0);

    const weekEnd = new Date(weekStart.getTime());
    weekEnd.setDate(weekEnd.getDate() + 6);
    weekEnd.setHours(23, 59, 59, 999);

    return {
        start: weekStart,
        end: weekEnd,
        key: weekStart.getTime(),
    };
};

export const splitIdeasByRecencyAndWeek = (ideas = [], now = Date.now()) => {
    const recentIdeas = [];
    const weekGroupMap = new Map();

    ideas.forEach((idea) => {
        const timestamp = toSafeTimestamp(idea?.timestamp);
        if (now - timestamp < RECENT_IDEA_WINDOW_MS) {
            recentIdeas.push(idea);
            return;
        }

        const week = getWeekRange(timestamp);
        if (!weekGroupMap.has(week.key)) {
            weekGroupMap.set(week.key, {
                ...week,
                ideas: [],
            });
        }
        weekGroupMap.get(week.key).ideas.push(idea);
    });

    return {
        recentIdeas,
        weeklyIdeaGroups: Array.from(weekGroupMap.values()).sort((a, b) => b.start - a.start),
    };
};

export const groupTodoIdeasByDay = (ideas = []) => {
    const groups = new Map();

    ideas.forEach((idea) => {
        const date = new Date(toSafeTimestamp(idea?.timestamp));
        const dateKey = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

        if (!groups.has(dateKey)) {
            groups.set(dateKey, {
                date: new Date(date.getFullYear(), date.getMonth(), date.getDate()),
                dateKey,
                ideas: [],
            });
        }

        groups.get(dateKey).ideas.push(idea);
    });

    return Array.from(groups.values())
        .map((group) => ({
            ...group,
            ideas: [...group.ideas].sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0)),
        }))
        .filter((group) => group.ideas.length > 0)
        .sort((a, b) => b.date.getTime() - a.date.getTime());
};

export const limitTodoDayGroups = (dayGroups = [], limit = 0) => {
    let remaining = Math.max(0, limit);
    const visibleGroups = [];

    for (const group of dayGroups) {
        if (remaining <= 0) break;

        const visibleIdeas = group.ideas.slice(0, remaining);
        if (visibleIdeas.length > 0) {
            visibleGroups.push({
                ...group,
                ideas: visibleIdeas,
            });
            remaining -= visibleIdeas.length;
        }
    }

    return visibleGroups;
};

export const limitRecentAndWeeklyIdeaGroups = ({
    recentIdeas = [],
    weeklyIdeaGroups = [],
    limit = 0,
}) => {
    let remaining = Math.max(0, limit);
    const visibleRecentIdeas = recentIdeas.slice(0, remaining);
    remaining -= visibleRecentIdeas.length;

    const visibleWeeklyIdeaGroups = [];
    for (const group of weeklyIdeaGroups) {
        if (remaining <= 0) break;

        const visibleIdeas = group.ideas.slice(0, remaining);
        if (visibleIdeas.length > 0) {
            visibleWeeklyIdeaGroups.push({
                ...group,
                ideas: visibleIdeas,
            });
            remaining -= visibleIdeas.length;
        }
    }

    return {
        visibleRecentIdeas,
        visibleWeeklyIdeaGroups,
    };
};

export const formatTodoDayLabel = (date, now = new Date(), options = {}) => {
    const { language = 'zh', t } = options;
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const targetDay = new Date(date.getFullYear(), date.getMonth(), date.getDate());
    const diffDays = Math.floor((today - targetDay) / (24 * 60 * 60 * 1000));

    if (diffDays === 0) return t ? t('inspiration.today', '今天') : (language === 'ja' ? '今日' : language === 'en' ? 'Today' : '今天');
    if (diffDays === 1) return t ? t('inspiration.yesterday', '昨天') : (language === 'ja' ? '昨日' : language === 'en' ? 'Yesterday' : '昨天');
    if (diffDays < 7) {
        const defaultWeekdays = language === 'ja'
            ? ['日', '月', '火', '水', '木', '金', '土']
            : language === 'en'
                ? ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
                : ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
        const translated = t ? t('inspiration.weekdays') : null;
        const weekdays = Array.isArray(translated) && translated.length === 7 ? translated : defaultWeekdays;
        return weekdays[date.getDay()];
    }
    const intlLocale = language === 'ja' ? 'ja-JP' : language === 'ko' ? 'ko-KR' : language === 'en' ? 'en-US' : 'zh-CN';
    if (date.getFullYear() === now.getFullYear()) {
        return date.toLocaleDateString(intlLocale, { month: 'long', day: 'numeric' });
    }
    return date.toLocaleDateString(intlLocale, { year: 'numeric', month: 'long', day: 'numeric' });
};
