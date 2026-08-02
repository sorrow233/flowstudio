import test from 'node:test';
import assert from 'node:assert/strict';
import {
    buildIdeaSearchIndex,
    buildIdeaTimeline,
    filterIdeasByTimelinePeriod,
    formatTimelineWeekLabel,
    getTimelineWeekOrdinal,
    searchIdeaIndex,
} from '../src/features/lifecycle/components/inspiration/ideaDiscoveryUtils.js';

const localTimestamp = (year, month, day, hour = 12) => (
    new Date(year, month - 1, day, hour, 0, 0, 0).getTime()
);

test('搜索覆盖正文、随记、标签与子分类名称', () => {
    const ideas = [
        {
            id: 'idea-1',
            content: '整理旧照片',
            note: '记得联系摄影师',
            tags: ['生活记录'],
            subcategory: 'memory',
            timestamp: localTimestamp(2026, 8, 2),
        },
        {
            id: 'idea-2',
            content: '更新产品路线图',
            timestamp: localTimestamp(2026, 7, 20),
        },
    ];
    const index = buildIdeaSearchIndex(ideas, [{ id: 'memory', label: '回忆档案' }]);

    assert.deepEqual(searchIdeaIndex(index, '摄影师').map((idea) => idea.id), ['idea-1']);
    assert.deepEqual(searchIdeaIndex(index, '生活记录').map((idea) => idea.id), ['idea-1']);
    assert.deepEqual(searchIdeaIndex(index, '回忆档案').map((idea) => idea.id), ['idea-1']);
});

test('模糊搜索支持缺字和单字误写，并要求多个关键词都匹配', () => {
    const ideas = [
        { id: 'idea-1', content: '完成年度旅行计划', note: '京都赏枫', timestamp: 3 },
        { id: 'idea-2', content: '完成季度财务计划', note: '检查预算', timestamp: 2 },
        { id: 'idea-3', content: '阅读旅行摄影文章', timestamp: 1 },
    ];
    const index = buildIdeaSearchIndex(ideas);

    assert.equal(searchIdeaIndex(index, '旅计划')[0]?.id, 'idea-1');
    assert.equal(searchIdeaIndex(index, '旅形计划')[0]?.id, 'idea-1');
    assert.deepEqual(searchIdeaIndex(index, '旅行 京都').map((idea) => idea.id), ['idea-1']);
});

test('时间目录按分类数据生成降序的年、月、周和准确数量', () => {
    const ideas = [
        { id: 'a', timestamp: localTimestamp(2026, 8, 2) },
        { id: 'b', timestamp: localTimestamp(2026, 8, 3) },
        { id: 'c', timestamp: localTimestamp(2026, 7, 28) },
        { id: 'd', timestamp: localTimestamp(2025, 12, 31) },
        { id: 'undated', timestamp: null },
    ];
    const timeline = buildIdeaTimeline(ideas);

    assert.equal(timeline.totalCount, 5);
    assert.equal(timeline.datedCount, 4);
    assert.deepEqual(timeline.years.map((year) => year.year), [2026, 2025]);
    assert.equal(timeline.years[0].count, 3);
    assert.deepEqual(timeline.years[0].months.map((month) => month.month), [8, 7]);
    assert.equal(timeline.years[0].months[0].weeks.length, 2);
});

test('周筛选同时限定所属月份，跨月周不会混入相邻月份内容', () => {
    const julyIdea = { id: 'july', timestamp: localTimestamp(2026, 7, 31) };
    const augustIdea = { id: 'august', timestamp: localTimestamp(2026, 8, 1) };
    const ideas = [julyIdea, augustIdea];
    const timeline = buildIdeaTimeline(ideas);
    const august = timeline.years[0].months.find((month) => month.month === 8);
    const period = {
        level: 'week',
        year: 2026,
        month: 8,
        weekStart: august.weeks[0].weekStart,
    };

    assert.deepEqual(filterIdeasByTimelinePeriod(ideas, period).map((idea) => idea.id), ['august']);
});

test('五千条分类数据只构建一次索引，搜索仍能命中最旧内容', () => {
    const ideas = Array.from({ length: 5000 }, (_, index) => ({
        id: `idea-${index}`,
        content: index === 4999 ? '多年前记录的北欧极光路线' : `普通记录 ${index}`,
        timestamp: localTimestamp(2026, 8, 2) - index,
    }));
    const index = buildIdeaSearchIndex(ideas);

    assert.deepEqual(searchIdeaIndex(index, '极光路綫').map((idea) => idea.id), ['idea-4999']);
    assert.equal(buildIdeaTimeline(ideas).years[0].count, 5000);
});

test('月份内的跨月周按第一周、第二周顺序命名', () => {
    const julyFirstWeek = localTimestamp(2026, 6, 29, 0);
    const julyFifthWeek = localTimestamp(2026, 7, 27, 0);
    const labels = ['第一周', '第二周', '第三周', '第四周', '第五周', '第六周'];

    assert.equal(getTimelineWeekOrdinal(2026, 7, julyFirstWeek), 1);
    assert.equal(getTimelineWeekOrdinal(2026, 7, julyFifthWeek), 5);
    assert.equal(getTimelineWeekOrdinal(2026, 8, julyFifthWeek), 1);
    assert.equal(formatTimelineWeekLabel(2026, 7, julyFifthWeek, labels), '第五周');
});
