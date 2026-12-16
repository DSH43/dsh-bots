/**
 * 客户端模块的静态与装配形状检查。
 */

import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import vm from 'node:vm'

const here = dirname(fileURLToPath(import.meta.url))
execFileSync(process.execPath, ['--check', join(here, 'client.js')], { stdio: 'inherit' })

const source = readFileSync(join(here, 'client.js'), 'utf8')
const checks = [
  ['registers under the package id', /__ModuleLoader__\.load\(\{\s*\n\s*id: 'dsh-bots'/],
  ['sends the same-origin marker header', /X-DSH-Bots/],
  ['lists bots', /requestJson\('\/bots'\)/],
  ['creates through /bots/create', /requestJson\('\/bots\/create'/],
  ['updates through /bots/update', /requestJson\('\/bots\/update'/],
  ['registers the market main panel', /key: MARKET_PANEL/],
  ['registers the workbench main panel', /key: WORKBENCH_PANEL/],
  ['declares a session-scoped column child', /children: \{ 'talent\.column': \{ kind: 'single', scope: 'session' \} \}/],
  ['registers the column slot', /slots\.inject\('talent\.column'/],
  ['renders the shared conversation factory', /renderFactorySlot\('conversation\.content'/],
  ['uses the embedded conversation variant', /variant: 'embedded'/],
  ['wraps each column in SessionProvider', /h\(props\.SessionProvider, \{ session: reference \}/],
  ['retains a session reference for each column', /source: 'talentWorkbench'/],
  ['retains the conversation facet', /facets: \{ conversation: true \}/],
  ['creates sessions with the bot preset', /agentPreset: botId/],
  ['reuses or creates the bot chat session', /latestProjectedBotSession[\s\S]*ensureBotSession/],
  ['accepts a list of chats per bot', /function mappedChatIds/],
  ['reopens the newest mapped chat by default', /function primaryMappedBotSession/],
  ['prefers the persisted bot chat mapping', /BOTS_CACHE\.chats/],
  ['persists the bot chat mapping on the host', /requestJson\('\/chats\/set'/],
  ['forgets a bot chat mapping without deleting the session', /requestJson\('\/chats\/forget'/],
  ['deletes a bot chat through the host', /requestJson\('\/chats\/delete'/],
  ['adopts a workspace-switched bot chat', /function reconcileMainSession/],
  ['reconciles the current main session', /reconcileMainSession: reconcileMainSession/],
  ['replaces the old empty bot chat mapping', /forgetBotChat\(preset, oldMain\)/],
  ['refreshes bot chat lists after auto-mapping', /BOTS_CHANGED_EVENT/],
  ['starts the main session reconciler', /main session reconciliation/],
  ['opens a bot chat directly', /openBotChat: function/],
  ['starts a new chat for a bot', /newBotChat: function/],
  ['prefers the bot latest chat workspace for new chats', /targetWorkspaceIdForBot/],
  ['adds a chat to the workbench by bot', /addBotColumn: function/],
  ['remembers the workbench workspace', /WORKSPACE_KEY = 'dsh-bots\.workspace'/],
  ['reads the current main session for the default workspace', /CURRENT_SESSION_KEY = 'dsh\.sessions\.current'/],
  ['persists workbench columns', /COLUMNS_KEY = 'dsh-bots\.workbench\.v1'/],
  ['offers the workbench from the market', /onClick: face\.openWorkbench/],
  ['registers a market entry in the sidebar panel list', /id: MARKET_PANEL/],
  ['registers a workbench entry in the sidebar panel list', /id: WORKBENCH_PANEL/],
  ['registers the Talents sidebar toggle', /sidebar\.footer\.action/],
  ['registers the sidebar view label slot', /slots\.inject\('sidebar\.workspaces\.header\.label'/],
  ['registers the sidebar view switch slot', /slots\.inject\('sidebar\.workspaces\.header\.action'/],
  ['shows a view dropdown in the sidebar title', /function TalentsViewLabel/],
  ['opens the Workspaces / Talents menu', /function talentsViewMenuOpen/],
  ['hides the footer toggle when the title menu exists', /if \(state\.headerMenu\) return null/],
  ['shadows the workspace browser in Talents mode', /name: 'sidebar\.workspaces'[\s\S]*priority: -1/],
  ['renders the Talents chat list', /function TalentsBrowser/],
  ['sorts bots by latest chat activity', /orderedBots[\s\S]*right\.at - left\.at/],
  ['falls back to the session summary running flag', /Boolean\(row && row\.running === true\)/],
  ['shows an animated running indicator for active chats', /dt-chat-spinner[\s\S]*dt-chat-spin 1\.2s linear infinite/],
  ['draws the running indicator as an SVG circle', /viewBox: '0 0 12 12'[\s\S]*dt-chat-spinner-track[\s\S]*dt-chat-spinner-arc/],
  ['shows a bot group header', /dt-bot-head/],
  ['has a bot header with avatar and description', /dt-chat-preview-text/],
  ['offers a new chat action on the bot header', /dt-chat-new/],
  ['lists every chat under the bot', /dt-subchats/],
  ['opens a specific session', /function openMappedSession/],
  ['shows a delete action on each session', /dt-subchat-delete/],
  ['confirms before deleting a chat', /function DeleteChatDialog/],
  ['drops deleted sessions from workbench columns', /removeColumn\(sessionId\)/],
  ['persists the Talents sidebar mode', /TALENTS_MODE_KEY = 'dsh-bots:talents-mode'/],
  ['removes the task-based start dialog', /function AddColumnDialog/],
  ['handles the escape key in dialogs', /event\.key === 'Escape'/],
  ['uses the theme layer token', /var\(--dsw-alias-bg-layer-1/],
]

for (const [name, pattern] of checks) {
  assert.match(source, pattern, name)
  console.log('ok   ' + name)
}

// 每个 bot 的会话列表：实际存在的会话都渲染在 bot 标题下面，标题行本身不是会话。
const usableStart = source.indexOf('function usableBotSession')
const usableEnd = usableStart >= 0 ? source.indexOf('\n      }', usableStart) : -1
const usableBody = usableStart >= 0 && usableEnd > usableStart ? source.slice(usableStart, usableEnd) : ''
assert.ok(usableBody !== '', 'could not slice usableBotSession')
assert.doesNotMatch(usableBody, /agentPreset/)
console.log('ok   mapped chats survive a preset/mode switch')
assert.match(source, /entries\.map\(function \(entry\)/)
console.log('ok   every mapped chat is rendered as a session row')

// 运行形状：把模块装进假 window，再调用 factory，确认导出 apply。
let registered = null
const sandbox = {
  window: {
    __ModuleLoader__: {
      load(definition) {
        registered = definition
      },
    },
  },
  console,
}
vm.runInNewContext(source, sandbox, { filename: 'client.js' })
assert.ok(registered, 'module loader was not called')
assert.equal(registered.id, 'dsh-bots')
assert.equal(typeof registered.factory, 'function')

const reactStub = {
  createElement() {},
  useState() {},
  useEffect() {},
  useRef() {},
}
const plugin = registered.factory(name => {
  assert.equal(name, 'react')
  return reactStub
})
assert.equal(plugin.name, 'dsh-bots')
assert.deepEqual(Array.from(plugin.inject), ['slots'])
assert.equal(typeof plugin.apply, 'function')

const pkg = JSON.parse(readFileSync(join(here, 'package.json'), 'utf8'))
assert.equal(pkg.exports['./client'], './client.js')
assert.equal(pkg.exports['./locale/*.json'], './locale/*.json')
assert.equal(pkg.exports['./icon'], './icon.svg')
assert.equal(pkg.dsh.client.platform, 'web')
assert.equal(pkg.dsh.client.immediately, true)
assert.ok(pkg.dsh.client.inject.includes('@deepseek-ai/dsh-client-ui-conversation'))
assert.ok(pkg.dsh.client.inject.includes('@deepseek-ai/dsh-client-ui-workspace'))
for (const file of ['index.js', 'manager.js', 'runtime.js', 'store.js', 'bot-persona.js', 'hr-tools.js', 'client.js', 'cordis.patch.yml', 'icon.svg', 'locale/zh.json', 'locale/en.json', 'README.md']) {
  assert.equal(existsSync(join(here, file)), true, 'missing file: ' + file)
  assert.ok(pkg.files.includes(file) || file.startsWith('locale/') || file === 'README.md', 'not in files: ' + file)
}
const headerPatch = join(here, 'patch/ui-workspace-sidebar-header.patch')
assert.equal(existsSync(headerPatch), true, 'missing sidebar header patch')
assert.match(readFileSync(headerPatch, 'utf8'), /sidebar\.workspaces\.header\.label/)
const presetPatch = join(here, 'patch/ui-conversation-workspace-preset.patch')
assert.equal(existsSync(presetPatch), true, 'missing workspace preset patch')
assert.match(readFileSync(presetPatch, 'utf8'), /keeps the current Session's agent role/)
assert.equal(pkg.scripts.patch, 'node patch/apply.mjs')
assert.ok(pkg.files.includes('patch'), 'patch dir is not shipped')
console.log('ok   package metadata and files')
console.log('all client tests passed')
