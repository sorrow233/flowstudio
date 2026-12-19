/**
 * Flow Studio 多语言初始演示模板
 */

export const DEFAULT_TEMPLATE_SOURCE = 'default-template';

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

const buildZhTemplate = (now = Date.now()) => ({
    inspirations: [
        {
            id: 'welcome-001',
            systemSource: DEFAULT_TEMPLATE_SOURCE,
            templateLang: 'zh',
            category: 'note',
            content: '#!pale-pink:你好啊，这里是 Flow Studio 团队#',
            colorIndex: 0,
            timestamp: now,
        },
        {
            id: 'guide-inspiration',
            systemSource: DEFAULT_TEMPLATE_SOURCE,
            templateLang: 'zh',
            category: 'note',
            content: '#!pale-pink:Inspiration 可以收集你的想法，感动。（左滑删除卡片）#',
            colorIndex: 0,
            timestamp: now - 60000,
        },
        {
            id: 'guide-blueprint',
            systemSource: DEFAULT_TEMPLATE_SOURCE,
            templateLang: 'zh',
            category: 'note',
            content: '#!sky-blue:Blueprint 每次不可承受之重，都会变成下一次的轻盈（点击卡片复制）#',
            colorIndex: 5,
            timestamp: now - 120000,
        },
        {
            id: 'start-journey',
            systemSource: DEFAULT_TEMPLATE_SOURCE,
            templateLang: 'zh',
            category: 'note',
            content: '#!pale-pink:现在，祝你开启创作之旅#',
            colorIndex: 0,
            timestamp: now - 180000,
        },
    ],
    commands: [],
    customCategories: [],
});

const buildJaTemplate = (now = Date.now()) => ({
    inspirations: [
        {
            id: 'welcome-001',
            systemSource: DEFAULT_TEMPLATE_SOURCE,
            templateLang: 'ja',
            category: 'note',
            content: '#!pale-pink:Flow Studio へようこそ# — 思考の記録・ワークフロー管理・継続データの可視化をひとつに統合した、オフライン優先の軽量ワークスペースです。ログイン不要のまま、カードの追加・編集・検索や各タブの操作をお試しいただけます。',
            note: 'データはブラウザ内（IndexedDB / CRDT）に自動保存され、クラウド同期を有効にすると複数端末間でリアルタイムに同期されます。',
            colorIndex: 0,
            timestamp: now,
        },
        {
            id: 'guide-inspiration',
            systemSource: DEFAULT_TEMPLATE_SOURCE,
            templateLang: 'ja',
            category: 'note',
            content: '#!sky-blue:軽量DXの設計原則# — 小規模な店舗や個人チームでは、高機能なシステムより「入力の手間が3秒以内」「回線が不安定でも止まらない」「維持コストを極小化する」ことのほうが継続率に直結する。',
            note: '機能追加の前に認知負荷を下げるUI設計を優先する。',
            colorIndex: 5,
            timestamp: now - 1 * DAY,
        },
        {
            id: 'guide-blueprint',
            systemSource: DEFAULT_TEMPLATE_SOURCE,
            templateLang: 'ja',
            category: 'note',
            content: '#!mint:定型ワークフローの再利用（ブループリント）# — 上部メニューの「ブループリント」では、調査・開発・執筆で繰り返し使う手順やテンプレートを段階別に整理し、ワンクリックでコピーできます。',
            colorIndex: 3,
            timestamp: now - 2 * DAY,
        },
        {
            id: 'start-journey',
            systemSource: DEFAULT_TEMPLATE_SOURCE,
            templateLang: 'ja',
            category: 'note',
            content: '#!lavender:可視化と振り返り（データセンター）# — 記録の文字数・タスク完了率・推移グラフはすべてローカルで自動集計されます。上部メニューの「データ」を開き、総文字数カードをダブルクリックすると推移グラフを確認できます。',
            colorIndex: 7,
            timestamp: now - 4 * DAY,
        },
        {
            id: 'ja-todo-001',
            systemSource: DEFAULT_TEMPLATE_SOURCE,
            templateLang: 'ja',
            category: 'todo',
            completed: true,
            conflictClass: 'major_conflict',
            aiAssistClass: 'ai_involved',
            content: 'オフライン環境でのローカル保存と自動再同期の動作確認',
            colorIndex: 5,
            timestamp: now - 2 * DAY,
        },
        {
            id: 'ja-todo-002',
            systemSource: DEFAULT_TEMPLATE_SOURCE,
            templateLang: 'ja',
            category: 'todo',
            completed: false,
            conflictClass: 'major_conflict',
            aiAssistClass: 'user_done',
            content: '小規模店舗における軽量データ記録の現場ヒアリング項目を整理する',
            colorIndex: 5,
            timestamp: now - 1 * DAY,
        },
        {
            id: 'ja-todo-003',
            systemSource: DEFAULT_TEMPLATE_SOURCE,
            templateLang: 'ja',
            category: 'todo',
            completed: false,
            conflictClass: 'minor_conflict',
            aiAssistClass: 'ai_done',
            content: '週次レポート用の集計テンプレートをブループリントへ登録する',
            colorIndex: 5,
            timestamp: now - 3 * HOUR,
        },
        {
            id: 'ja-reflect-001',
            systemSource: DEFAULT_TEMPLATE_SOURCE,
            templateLang: 'ja',
            category: 'emotion',
            content: 'ツールを作るだけでなく「毎日迷わず使い続けられる構造」を設計して初めて、データ蓄積と業務改善の循環が回り始める。',
            colorIndex: 7,
            timestamp: now - 3 * DAY,
        },
    ],
    commands: [
        {
            id: 'ja-cmd-001',
            systemSource: DEFAULT_TEMPLATE_SOURCE,
            templateLang: 'ja',
            title: '要件定義・課題構造化チェックリスト',
            content: '1. 対象現場のボトルネックを1文で定義する\n2. 既存の代替手段と導入コストを比較する\n3. 最小構成（MVP）で検証する定量指標（KPI）を3つ決める',
            type: 'utility',
            category: 'general',
            stageIds: [1],
            createdAt: now - 2 * DAY,
        },
        {
            id: 'ja-cmd-002',
            systemSource: DEFAULT_TEMPLATE_SOURCE,
            templateLang: 'ja',
            title: '文献・事例メモ整理フォーマット',
            content: '【出典】\n【問い・仮説】\n【手法・データ】\n【現場導入への示唆】',
            type: 'utility',
            category: 'general',
            stageIds: [1],
            createdAt: now - 1 * DAY,
        },
        {
            id: 'ja-cmd-003',
            systemSource: DEFAULT_TEMPLATE_SOURCE,
            templateLang: 'ja',
            title: 'オフライン優先・ビルド検証コマンド',
            content: 'npm test && npm run build',
            type: 'utility',
            category: 'general',
            stageIds: [1],
            createdAt: now - 4 * HOUR,
        },
    ],
    customCategories: [],
});

const buildEnTemplate = (now = Date.now()) => ({
    inspirations: [
        {
            id: 'welcome-001',
            systemSource: DEFAULT_TEMPLATE_SOURCE,
            templateLang: 'en',
            category: 'note',
            content: '#!pale-pink:Welcome to Flow Studio# — A lightweight, offline-first workspace uniting idea capture, reusable workflows, and progress analytics.',
            note: 'Your notes stay saved locally in IndexedDB (CRDT) and sync across devices when cloud sync is enabled.',
            colorIndex: 0,
            timestamp: now,
        },
        {
            id: 'guide-blueprint',
            systemSource: DEFAULT_TEMPLATE_SOURCE,
            templateLang: 'en',
            category: 'note',
            content: '#!sky-blue:Blueprint# — Organize recurring templates, checklists, and commands by stage for one-click copy.',
            colorIndex: 5,
            timestamp: now - 1 * DAY,
        },
    ],
    commands: [],
    customCategories: [],
});

const buildKoTemplate = (now = Date.now()) => ({
    inspirations: [
        {
            id: 'welcome-001',
            systemSource: DEFAULT_TEMPLATE_SOURCE,
            templateLang: 'ko',
            category: 'note',
            content: '#!pale-pink:Flow Studio에 오신 것을 환영합니다# — 아이디어 기록, 워크플로우 관리, 데이터 시각화를 하나로 묶은 오프라인 우선 경량 워크스페이스입니다.',
            colorIndex: 0,
            timestamp: now,
        },
    ],
    commands: [],
    customCategories: [],
});

export function getDefaultTemplate(language = 'zh', now = Date.now()) {
    switch (language) {
        case 'ja':
            return buildJaTemplate(now);
        case 'en':
            return buildEnTemplate(now);
        case 'ko':
            return buildKoTemplate(now);
        case 'zh':
        default:
            return buildZhTemplate(now);
    }
}

export const ALL_DEFAULT_TEMPLATE_IDS = new Set([
    ...['zh', 'ja', 'en', 'ko'].flatMap((lang) => {
        const tpl = getDefaultTemplate(lang, 0);
        return [
            ...(tpl.inspirations || []).map((item) => item?.id),
            ...(tpl.commands || []).map((item) => item?.id),
        ].filter(Boolean);
    }),
]);

export const DEFAULT_TEMPLATE = getDefaultTemplate('zh');
