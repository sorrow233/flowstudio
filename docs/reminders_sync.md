# Flow 待办与 macOS 提醒事项同步

本地脚本会把 Flow Studio 当前未完成待办镜像到 macOS 提醒事项列表 `flow`。

## 运行方式

预览当前将要同步的内容：

```bash
node scripts/sync-flow-reminders.mjs --dry-run
```

实际同步：

```bash
node scripts/sync-flow-reminders.mjs
```

同步策略：

- 读取 Flow 当前未完成待办。
- 创建或复用提醒事项列表 `flow`。
- 清空 `flow` 列表中已有提醒。
- 按当前未完成待办重新创建提醒。

因为 `flow` 是专用镜像列表，所以清空旧提醒是预期行为，用来避免已完成待办残留。

## 权限链路

脚本通过 Node 调用：

```bash
/usr/bin/osascript -l JavaScript scripts/lib/syncReminders.jxa
```

因此 macOS 需要允许当前终端或自动化执行环境控制“提醒事项”。

已验证：

- Node 脚本可以读取 Flow 未完成待办。
- JXA 可以创建/刷新 `flow` 列表。
- Reminders 反查可以读到 `flow` 列表内的提醒数量。

## 自动运行

现有 LaunchAgent：

```text
~/Library/LaunchAgents/com.flowstudio.todo-classifier.plist
```

每天 1 点和 12 点执行：

```bash
node scripts/classify-flow-todos.mjs
node scripts/sync-flow-reminders.mjs
```

也就是先完成 AI 分类，再同步当前未完成待办到提醒事项。
