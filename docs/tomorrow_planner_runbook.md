# 本地运行明日待办规划

这个文档用于手动调用 AI 生成第二天待办规划。

## 输出位置

```text
/Users/kang/Library/Mobile Documents/iCloud~md~obsidian/Documents/绝对唯物/AI 管理/AI 待办规划
```

命名规则：

```text
AI 待办规划/
  7 月/
    05 待办规划.md
```

## 输出格式

AI 以后固定按这个结构输出：

```md
# 07-05 明日待办规划

生成时间：YYYY-MM-DD HH:mm
规划日期：YYYY-MM-DD

## 明天主线

...

## 上午

- [ ] ...
  - 来源：Flow 原待办 ... / AI 必读文件原文 ... / AI 推断（无对应原文；完成时只勾选这份规划，不回写原待办）

## 下午

- [ ] ...
  - 来源：Flow 原待办 ... / AI 必读文件原文 ... / AI 推断（无对应原文；完成时只勾选这份规划，不回写原待办）

## 晚上

- [ ] ...
  - 来源：Flow 原待办 ... / AI 必读文件原文 ... / AI 推断（无对应原文；完成时只勾选这份规划，不回写原待办）

## 必须完成

- [ ] ...
  - 来源：...
  - 原因：...
  - 完成标准：...
```

没有对应原文的任务会明确显示为 AI 推断。完成这类任务时，只勾选这份 Obsidian 规划本身，不会回写或假装完成某条 Flow 原待办。

不输出分类、不输出次要顺手做、不输出不要做、不输出睡前复盘、不输出待办池统计。

## AI 每次必读文件

每次生成规划前，脚本都会读取这个文件，并作为上下文传给 AI：

```text
/Users/kang/Library/Mobile Documents/iCloud~md~obsidian/Documents/绝对唯物/AI 管理/AI 必读数据库/AI 规划生活必读文件.md
```

你可以随时把希望 AI 知道的信息写进去。下一次运行时，AI 会自动读取最新内容。

## 三种精力模式

### 高精力

适合明天状态很好，可以安排更多推进动作。

```bash
npm run plan:tomorrow:high
```

等价于：

```bash
node scripts/plan-tomorrow-todos.mjs --energy=high
```

### 中度精力

默认模式。适合正常一天，有推进也有缓冲。

```bash
npm run plan:tomorrow
```

等价于：

```bash
node scripts/plan-tomorrow-todos.mjs --energy=medium
```

### 低精力

适合身体差、睡眠差、精神差，只保留保底事项。

```bash
npm run plan:tomorrow:low
```

等价于：

```bash
node scripts/plan-tomorrow-todos.mjs --energy=low
```

## 指定日期

生成指定日期的规划：

```bash
node scripts/plan-tomorrow-todos.mjs --date=2026-07-05 --energy=medium
```

## 只预览不写入

```bash
node scripts/plan-tomorrow-todos.mjs --dry-run --energy=medium
```

## 定时运行

本机每天晚上 10 点自动运行一次：

```text
~/Library/LaunchAgents/com.flowstudio.tomorrow-planner.plist
```

定时任务默认使用中度精力模式。

## 日志

```text
/Users/kang/Documents/info/data/flow_todo_classification/tomorrow-planner.out.log
/Users/kang/Documents/info/data/flow_todo_classification/tomorrow-planner.err.log
```
