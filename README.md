# dsh-bots（人才市场）

把 DSH 里的 bot 当成可以招聘、培训、直接聊天的同事。

一个 bot 是一份持久化配置、一个同名的 agent preset，再加它的一组聊天会话。配置存在
`~/.dsh/dsh-bots/bots/<id>.json`（可用 `dataDir` 改到别的绝对路径）；每个 bot 的
聊天会话列表存在 `<dataDir>/chats.json`。

人设和培训记忆在每次组装提示词时从当前配置读取，所以培训完**已经开着的聊天立刻
生效**。工具和技能目录的改动从新开的聊天开始生效。

## 界面

### 侧栏：Workspaces / Talents

侧栏标题本身就是下拉：**Workspaces ⌄** 点开切到 Talents，Talents 标题上也能切回
Workspaces；折叠成图标条时用图标开关。Talents 是一个聊天列表，像微信对话：

- Talent 行只是 bot 的分组标题，不是某一条会话：头像是 bot、名字、简介，右边是
  加号。所有会话都列在下面，包括当前正在聊的那条和还没命名的；会话行显示标题
  （没有标题就写未命名）、时间和状态点。bot 分组按活跃度排序：最近有对话更新的
  bot 排前面，还没聊过的 bot 按人才市场的默认顺序排在后面。进行中的对话前面显示
  转圈指示器，等待用户处理（授权、计划确认、提问）时显示黄点。
- 点会话行直接打开；当前会话会高亮。点 bot 标题行打开它最近活跃的会话，还没聊过
  就新建一条。
- 点 bot 标题行右边的加号开新对话；旧对话继续留在下面，不会从 Talents 消失。
- 每条会话悬停时末尾还有 **删除对话**：确认后永久删除这条会话，并从 bot 的列表里
  移除。bot 和它的其他对话不受影响。
- 顶部的 **＋** 打开人才市场卡片页。

Talents 里新建 bot 对话的目录顺序：这个 bot 最近聊天的工作区 → 工作台最近选的工作区 →
当前会话的工作区 → 第一个工作区。所以给某个 bot 在对话 hero 里换过工作区后，它之后的
新对话也会留在那个目录。

在 hero 里换工作区时，DSH 会打开或新建目标工作区的空白会话。补丁会让它沿用当前 agent
preset（不会变成 Standard）；插件会把新会话归到这个 bot，并把同一 bot 旧的那条还没开始
的空会话从 Talents 列表里移出（磁盘上的会话文件不删）。

删除会话用 `dsh-session-kit` 提供的 `sessionPurge` 服务；没装这个插件时删除会提示
不可用，其他功能照常。

标题下拉依赖 dsh 的 `ui-workspace` 补丁，换工作区保 preset 依赖 dsh 的
`ui-conversation` 补丁（两块都在[DSH 补丁](#dsh-补丁)里）。标题插槽没打补丁时会退回
侧栏底部的 Talents 开关，其他功能照常。

### 人才市场

侧栏面板列表里的 **Talent market / 人才市场** 是 bot 卡片页：

- **Chat / 对话**：直接打开这个 bot 最近活跃的聊天，不弹任务框，也不会创建后台任务。
- **Train / 培训**：改名字、角色、头像、简介、人设、培训记忆、工具和技能目录。
- **Recruit / 招聘**：新建 bot。内置招聘官 / 培训师不能培训。

### 工作台

**Workbench / 工作台** 把多个 bot 的聊天并排开成多列。每列嵌入共享的会话界面，
有自己的输入框，可以同时和几个 bot 聊。

- **Add column / 加一列**：只选 bot，不填任务。已经聊过的 bot 直接打开它最近活跃的
  会话，没聊过的建一条新会话。
- 列和列之间互不影响；移除列只把这一列从工作台拿走，会话还在。
- **Open / 打开**：把这一列作为主区域的对话打开。
- 顶部工作区选择只决定「还没有对话的 bot」把新会话建在哪。

## 内置 HR bot

启动时自动注册两个内置 bot，也按普通 bot 的用法出现在 Talents 里：

- **招聘官**（`recruiter`）：用对话问清需求，调用 `talent_create_bot` 创建新 bot。
- **培训师**（`trainer`）：读已有配置，用 `talent_update_bot` 改人设、培训记忆或工具。

它们通过包内的共享运行时拿到人才市场 manager，和市场页表单走同一套校验与落盘
逻辑。两者不能修改自己或对方。

## 工具与技能

每个 bot 可以从以下工具里选（默认为 `shell`、`files`、`search`、`skills`）：

| 键 | 作用 |
| --- | --- |
| `shell` | 执行命令（macOS/Linux 是 bash，Windows 是 pwsh） |
| `files` | 读写文件 |
| `search` | 按文件名和内容查找 |
| `skills` | 加载本地技能，可另配技能根目录 |
| `web` | 搜索和抓取网页 |
| `ask` | 需要时向用户提问 |

人设和培训记忆原样注入系统提示词（`interpolate: false`），正文里写 `{{` 不会把
请求打崩。培训记忆接在人设后面。

## DSH 补丁

两块补丁都由 `npm run patch` 打入。标题插槽那块是可选的（缺了退回底部 Talents 开关）；
hero 换工作区保 preset 那块是让目录选择不改 agent 角色的关键。

```sh
npm run patch
```

默认打 `/Users/leeo/Code/deepseek-harness`，也可以在命令后传 checkout 路径。打完要重建
两个 client bundle：

```sh
pnpm --filter @deepseek-ai/dsh-client-ui-workspace run bundle
pnpm --filter @deepseek-ai/dsh-client-ui-conversation run bundle
```

或者全量 `pnpm run build`。再刷新页面。升级 dsh 后需要重打。

### 侧栏标题插槽

标题上的两个插槽上游没有，靠 `patch/ui-workspace-sidebar-header.patch` 补出来。

### hero 换工作区保 preset

`ConversationMainPanel` 把当前会话的 `agentPreset` 传给 `openWorkspace`。没有这个补丁时，
在 hero 里换工作区会新建或复用一条按 Host 默认 preset 跑的空白会话，bot 会变成
Standard。补丁文件是 `patch/ui-conversation-workspace-preset.patch`。详见
[patch/README.md](patch/README.md)。

## 数据与接口

- `GET /plugins/dsh-bots/bots`：bot 列表、可用工具键、默认工具、`chats` 会话列表、
  数据目录和加载错误。
- `POST /plugins/dsh-bots/bots/create`：新建 bot。
- `POST /plugins/dsh-bots/bots/update`：修改 bot。
- `POST /plugins/dsh-bots/chats/set`：把一个会话加到这个 bot 的聊天列表最前面；旧会话
  保留，同一会话重复设置会移到最前面。
- `POST /plugins/dsh-bots/chats/forget`：只把一个会话从 bot 的聊天列表里移出，不删除
  会话。hero 换工作区时用它换掉同一 bot 的旧空白会话。
- `POST /plugins/dsh-bots/chats/delete`：永久删除一条会话，并把它从 bot 的聊天列表里
  移除（通过 `dsh-session-kit` 的 `sessionPurge`）。

请求必须带同源头 `x-dsh-bots: 1`。这些路由只服务本机页面。

启动时如果某个 bot 的 preset 激活失败，不阻塞启动；失败信息会出现在列表接口的
`errors` 里，卡片上也会显示。激活审计放在 Host Loader 稳定之后执行，避免和插件
自己的激活互相等待。

## 开发

```sh
npm test
```

- `test-store.mjs`：数据校验、序列化、preset 组合。
- `test-persona.mjs`：人设插件每次组装提示词时读取当前配置。
- `test-host.mjs`：假 Context 下跑通动态注册、HTTP 路由、每个 bot 保留多条对话、移出映射和删除。
- `test-client.mjs`：客户端注册、Talents 侧栏标记、标题下拉、换工作区自动归类和补丁存在性检查。
