# 明日待办规划自动化

每天晚上 10 点，本机 LaunchAgent 会读取 Flow Studio 的完整待办数据，用 AI 生成第二天的待办清单规划，并写入 Obsidian。

## 输出位置

```text
/Users/kang/Library/Mobile Documents/iCloud~md~obsidian/Documents/绝对唯物/AI 管理/AI 待办规划
```

文件按月份分组，例如：

```text
AI 待办规划/
  7 月/
    05 待办规划.md
```

文件夹只使用月份，文件名只使用日期，便于在 Obsidian 中快速扫描。

规划文件只输出以下内容：

- 明天主线
- 上午
- 下午
- 晚上
- 必须完成

每一条任务都会输出来源。来源可能是 Flow 原待办、AI 必读文件原文，或明确标记为 `AI 推断（无对应原文；完成时只勾选这份规划，不回写原待办）`。

`必须完成` 中只保留任务、来源、原因和完成标准，不输出分类、次要顺手做、不要做、睡前复盘和待办池统计。

## 数据来源

脚本读取 Flow Studio 背后的同一份 Firestore/Yjs 待办数据，而不是抓取网页页面。

读取内容包括：

- AI 规划生活必读文件：
  `/Users/kang/Library/Mobile Documents/iCloud~md~obsidian/Documents/绝对唯物/AI 管理/AI 必读数据库/AI 规划生活必读文件.md`
- 全部历史待办
- 当前未完成待办
- AI 介入分类：`ai_done`、`ai_involved`、`user_done`
- 矛盾分类：`major_conflict`、`minor_conflict`
- 最近一次自动分类缓存中的人生阶段与主要矛盾判断框架

必读文件会在每次运行时重新读取。你可以随时修改里面的内容，下一次规划会自动带入最新上下文。

## 定时任务

本机 LaunchAgent：

```text
~/Library/LaunchAgents/com.flowstudio.tomorrow-planner.plist
```

每天运行时间：

```text
22:00
```

执行命令：

```bash
node scripts/plan-tomorrow-todos.mjs --energy=medium
```

## 手动运行

只预览，不写入文件：

```bash
node scripts/plan-tomorrow-todos.mjs --dry-run
```

生成指定日期的规划：

```bash
node scripts/plan-tomorrow-todos.mjs --date=2026-07-05
```

指定精力模式：

```bash
node scripts/plan-tomorrow-todos.mjs --energy=high
node scripts/plan-tomorrow-todos.mjs --energy=medium
node scripts/plan-tomorrow-todos.mjs --energy=low
```

也可以使用中文：

```bash
node scripts/plan-tomorrow-todos.mjs --energy=高精力
node scripts/plan-tomorrow-todos.mjs --energy=中度精力
node scripts/plan-tomorrow-todos.mjs --energy=低精力
```

默认精力模式是 `medium`。

## 日志

```text
/Users/kang/Documents/info/data/flow_todo_classification/tomorrow-planner.out.log
/Users/kang/Documents/info/data/flow_todo_classification/tomorrow-planner.err.log
```
