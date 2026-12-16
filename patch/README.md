# dsh-bots 的 DSH 源码补丁（可选）

共两块，都由 `patch/apply.mjs` 管理，重复跑不会叠加：

1. `ui-workspace-sidebar-header.patch`：给侧栏「Workspaces / Talents」标题加下拉插槽。
   可选。没打时插件退回侧栏底部的 Talents 开关，其他功能照常。
2. `ui-conversation-workspace-preset.patch`：hero 里换工作区时把当前会话的
   `agentPreset` 传给 `openWorkspace`。没有它，换目录会把 bot 变成 Standard。

## 1. 侧栏标题插槽

### 为什么非要改源码

dsh 的侧栏分区标题在 `ui-workspace` 里是写死的一行文字，没留槽。插件能挂的座位
`sidebar.workspaces` 是 `single`，已经给 `WorkspaceBrowser` 占着；`ui-slots` 只对 `hoc`
类型的座位开外部包装层，这个座位不是。所以公开面里没有任何位置能插进标题那一行。

补丁补的就是这两个槽：

| 槽 | 类型 | owner props | 用途 |
| --- | --- | --- | --- |
| `sidebar.workspaces.header.label` | `single` | `{ wide, text }` | 占住就替掉「工作区 / 会话」那行文字；`text` 是原本要显示的字，占位者可以照抄 |
| `sidebar.workspaces.header.action` | `list` | `{ wide }` | 标题和搜索按钮之间，按 `order` 排的额外控件；折叠成图标条时只有它还在 |

影响三个文件，四十多行，没有插件占标题槽时行为不变：

- `packages/client/ui-workspace/src/client/contract/slots.ts`
  两个 owner props 接口、`SlotMap` 两条、`PropsRenderSlots` 联合里加两个键。
- `packages/client/ui-workspace/src/client/index.ts`
  `sidebar.workspaces` 条目的 children 表登记这两个槽。
- `packages/client/ui-workspace/src/client/rows/WorkspaceBrowser.tsx`
  标题那行改走 `renderSlot`（带 fallback），搜索框之前在它后面渲染 action 槽。

`slot-catalog.ts` 不在补丁里。它是 `scripts/gen-client-catalog.ts` 生成的，改了 slots 之后
要更新就跑 `pnpm run gen-client-catalog`，别手工合。

## 2. hero 换工作区保 preset

### 问题

空白会话的 hero 里选工作区，dsh 会复用/新建目标工作区的空白会话。
`ConversationMainPanel` 原来只传 `(workspaceId, adopt)`，没把当前会话的 preset 带下去。
Host 新建或复用空白会话时没有指定 preset，就会跑默认的 Standard。结果就是目录换了，
bot 的角色也换了。

### 改动

- `packages/client/ui-conversation/src/client/contract/slots.ts`
  `WorkspaceSelectedHandler` 增加可选的 `{ agentPreset }` 参数。
- `packages/client/ui-conversation/src/client/apply.ts`
  把可选的 preset 参数转发给 `workspaceNavigation.openWorkspace`。
- `packages/client/ui-conversation/src/client/skeleton/ConversationMainPanel.tsx`
  从当前会话的 summary 读 `agentPreset`，在 `onWorkspaceSelected` 里带上。

只影响 hero 换工作区的路径；普通会话新建和已有会话打开不变。

## 安装和构建

```sh
cd /path/to/dsh-bots
npm run patch                                         # 默认 /Users/leeo/Code/deepseek-harness
node patch/apply.mjs /path/to/dsh-checkout            # 或者指定
DSH_REPO=/path/to/dsh-checkout node patch/apply.mjs
```

脚本先试 `git apply --3way`，不行退回老实 `git apply`；已经打过的块会跳过。两块补丁
分别判重，不会叠加。

打完要重新构建两个 client bundle：

```sh
cd /path/to/dsh-checkout
pnpm --filter @deepseek-ai/dsh-client-ui-workspace run bundle
pnpm --filter @deepseek-ai/dsh-client-ui-conversation run bundle
```

或者全量 `pnpm run build`。然后刷新页面；客户端仍不更新再重启 `dsh web`。

## 不打补丁会怎样

- 侧栏标题补丁缺失：`client.js` 里两个入口用 `ctx.slots.inject` 等槽出现，槽永远不出现，
  回调不会跑，也不报错；标题保持原样，底部 Talents 开关接管。补丁可选。
- hero 换工作区补丁缺失：换目录时新会话仍按 Host 默认 preset 跑，bot 会变成 Standard；
  插件只按 bot preset 认会话，所以这条新会话也不会自动归到这个 bot。其他功能照常。

## 升级 dsh 之后要重放

`git checkout` 新 tag 会把补丁丢掉——它不在上游。升级完重新跑一次 `apply.mjs` 再构建。

两块补丁的行锚点都挑的是上游少动的地方；小版本漂移时通常还能打上。真打不上时脚本会
打印用 `git apply --3way --reject` 手工处理的步骤。

## 验证

1. 构建通过，`dsh web` 起来。
2. 侧栏标题变成「Workspaces ⌄」；切到 Talents 后标题变成「Talents ⌄」，列表换成 bot
   聊天列表；再点能切回 Workspaces。
3. 收起侧栏成图标条，标题不渲染，右边出现图标开关。
4. 打开一个 bot 的空白聊天，在 hero 里换一个工作区：角色 chip 仍是这个 bot，不是
   Standard；会话日志里不应出现 `agent-preset/selected` 切到 standard；新会话出现在该
   bot 的 Talents 列表里。
5. 换完目录后点这个 bot 的加号新建对话，新会话仍在该目录。
6. 没打补丁时再确认一遍侧栏底部开关还在（标题补丁缺失的回归）。

## 回滚

```sh
cd /path/to/dsh-checkout
git apply -R /path/to/dsh-bots/patch/ui-workspace-sidebar-header.patch
git apply -R /path/to/dsh-bots/patch/ui-conversation-workspace-preset.patch
pnpm run build
```

只打了其中一块时，只反向那一块。

## 长期

这两块都是本地补丁，每次升级都要重放，不好受。侧栏标题插槽和 hero 换工作区带 preset
的改动都很小、向后兼容；上游合了之后，patch 目录可以删掉，`client.js` 不用改。
