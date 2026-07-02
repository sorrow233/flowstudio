# Flow 待办与 macOS 提醒事项同步

本地脚本会把 Flow Studio 当前未完成待办与 macOS 提醒事项列表 `flow` 对齐。

同步方向不是单向覆盖，而是：

1. 先读取 Apple 提醒事项里已经打勾完成的 Flow 待办。
2. 把这些完成状态写回 Flow 云端，设置为 `completed=true`。
3. 再从 Flow 云端重新读取当前未完成待办。
4. 用当前未完成待办刷新 Apple 提醒事项列表 `flow`。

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

- 读取 Apple `flow` 列表中已完成的提醒。
- 通过本地映射文件或旧版本备注中的 Flow ID 找到对应云端待办。
- 将 Apple 已完成的待办同步回 Flow 云端。
- 重新读取 Flow 当前未完成待办。
- 创建或复用提醒事项列表 `flow`。
- 清空 `flow` 列表中已有提醒。
- 按当前未完成待办重新创建提醒。

因为 `flow` 是专用同步列表，所以清空旧提醒是预期行为，用来避免已完成待办残留。提醒事项里不再显示 Flow ID、AI 分类、矛盾分类等调试信息；这些映射关系保存到本地文件：

```text
/Users/kang/Documents/info/data/flow_todo_classification/reminders-map.json
```

这能让 Apple 提醒事项保持干净，同时仍然支持“在 Apple 里点完成 -> Flow 云端也完成”。

为了适合长期每天使用，脚本会先判断 Apple 列表是否已经与 Flow 云端未完成待办一致：

- 如果没有本地完成项，并且列表内容已经一致，就跳过重建提醒事项。
- 如果 Apple 有完成项、Flow 有新增/删除/改名，才刷新 `flow` 列表。

这样日常 1 点和 12 点对齐时，大多数情况下只做读取和校验，不会反复删除创建所有提醒。

## 权限链路

脚本通过 Node 调用 macOS 自动化能力：

- AppleScript：批量读取 `flow` 列表、识别已完成项、读取 Apple reminder id。
- JXA：快速清空并重建提醒事项列表。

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

也就是：

1. 凌晨 1 点自动对齐一次。
2. 中午 12 点自动对齐一次。
3. 每次先完成 AI 分类。
4. 再执行 Apple Reminders 与 Flow 云端的完成状态对齐。
5. 最后刷新 Apple `flow` 列表为当前未完成待办。

这个定时逻辑是长期使用逻辑，不是一次性脚本。
