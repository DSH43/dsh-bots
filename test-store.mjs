/**
 * store.js 的纯逻辑测试：id 校验、规范化、序列化、preset 组合。
 */

import assert from 'node:assert/strict'
import { homedir } from 'node:os'
import {
  BUILTIN_BOTS,
  DEFAULT_TOOLS,
  TalentError,
  TOOL_KEYS,
  botView,
  composePersona,
  isValidBotId,
  normalizeBotInput,
  presetForBot,
  serializeBotFile,
  validateBotId,
} from './store.js'

let failures = 0
async function test(name, fn) {
  try {
    await fn()
    console.log('ok   ' + name)
  } catch (error) {
    failures += 1
    console.log('FAIL ' + name)
    console.log(error?.stack ?? String(error))
  }
}

function baseInput(extra = {}) {
  return {
    id: 'writer',
    name: '写作助手',
    title: '文案',
    description: '写文案',
    emoji: '✍️',
    persona: '你是写作助手，负责把想法写成短文案。',
    memory: '',
    ...extra,
  }
}

const URLS = {
  persona: 'file:///tmp/dsh-bots/bot-persona.js',
  hrTools: 'file:///tmp/dsh-bots/hr-tools.js',
}

await test('id 规则接受常见 slug，拒绝大小写/下划线/保留名', () => {
  for (const id of ['xuan', 'writer-zh', 'bot-2', 'a']) assert.equal(isValidBotId(id), true, id)
  for (const id of ['', 'Xuan', 'bot_x', 'bot-', '-bot', '1bot', 'a'.repeat(49)]) {
    assert.equal(isValidBotId(id), false, id)
  }
  assert.throws(() => validateBotId('standard'), error => error instanceof TalentError && error.code === 'talent/id-reserved')
  assert.throws(() => validateBotId('recruiter'), error => error instanceof TalentError && error.code === 'talent/id-reserved')
  assert.throws(() => validateBotId('Bad'), error => error instanceof TalentError && error.code === 'talent/id-invalid')
})

await test('新建默认带默认工具；名字/人设/id 必填', () => {
  const bot = normalizeBotInput(baseInput(), { now: '2026-01-01T00:00:00.000Z' })
  assert.equal(bot.id, 'writer')
  assert.deepEqual(bot.tools, DEFAULT_TOOLS)
  assert.deepEqual(bot.skillDirs, [])
  assert.equal(bot.createdAt, '2026-01-01T00:00:00.000Z')
  assert.equal(bot.updatedAt, '2026-01-01T00:00:00.000Z')
  assert.throws(() => normalizeBotInput({ ...baseInput(), name: '  ' }), error => error.code === 'talent/invalid')
  assert.throws(() => normalizeBotInput({ ...baseInput(), persona: '' }), error => error.code === 'talent/invalid')
  assert.throws(() => normalizeBotInput({ ...baseInput(), id: '' }), error => error.code === 'talent/id-required')
})

await test('工具只接受白名单，技能目录必须绝对路径且展开 ~', () => {
  const bot = normalizeBotInput(baseInput({ tools: ['skills', 'web', 'skills'], skillDirs: ['~/my-skills', '/opt/skills'] }))
  assert.deepEqual(bot.tools, ['skills', 'web'])
  assert.deepEqual(bot.skillDirs, [homedir() + '/my-skills', '/opt/skills'])
  assert.throws(() => normalizeBotInput(baseInput({ tools: ['bogus'] })), error => error.code === 'talent/invalid')
  assert.throws(() => normalizeBotInput(baseInput({ skillDirs: ['relative/path'] })), error => error.code === 'talent/invalid')
  assert.deepEqual(TOOL_KEYS, ['shell', 'files', 'search', 'skills', 'web', 'ask'])
})

await test('修改保留未传字段、原 createdAt 和 id', () => {
  const original = normalizeBotInput(baseInput(), { now: '2026-01-01T00:00:00.000Z' })
  const next = normalizeBotInput({ id: 'writer', memory: '记得用短句。' }, {
    existing: original,
    now: '2026-02-02T00:00:00.000Z',
  })
  assert.equal(next.name, original.name)
  assert.equal(next.persona, original.persona)
  assert.deepEqual(next.tools, original.tools)
  assert.equal(next.memory, '记得用短句。')
  assert.equal(next.createdAt, original.createdAt)
  assert.equal(next.updatedAt, '2026-02-02T00:00:00.000Z')
  assert.throws(() => normalizeBotInput({ id: 'other', name: 'x', persona: 'y' }, { existing: original }), /不能修改/)
})

await test('从磁盘加载保留时间戳，并拒绝保留 id', () => {
  const bot = normalizeBotInput({
    ...baseInput(),
    createdAt: '2025-01-01T00:00:00.000Z',
    updatedAt: '2025-06-01T00:00:00.000Z',
  }, { keepTimestamps: true })
  assert.equal(bot.createdAt, '2025-01-01T00:00:00.000Z')
  assert.equal(bot.updatedAt, '2025-06-01T00:00:00.000Z')
  assert.throws(() => normalizeBotInput(baseInput({ id: 'standard' }), { keepTimestamps: true }), error => error.code === 'talent/id-reserved')
})

await test('序列化后可原样读回，且不写内置标记', () => {
  const bot = normalizeBotInput(baseInput({ memory: '培训记忆' }), { now: '2026-01-01T00:00:00.000Z' })
  const serialized = serializeBotFile(bot)
  assert.equal(serialized.includes('builtin'), false)
  const parsed = JSON.parse(serialized)
  const loaded = normalizeBotInput(parsed, { keepTimestamps: true })
  assert.deepEqual(loaded, bot)
  const view = botView(bot)
  assert.equal(view.presetId, bot.id)
  assert.equal(view.builtin, false)
  assert.equal(view.persona, bot.persona)
})

await test('培训记忆接在人设后面', () => {
  const bot = normalizeBotInput(baseInput({ memory: '回答不超过三句。' }))
  const persona = composePersona(bot)
  assert.match(persona, /回答不超过三句。/)
  assert.match(persona, /## 培训记忆/)
  assert.equal(composePersona(normalizeBotInput(baseInput({ memory: '  ' }))), bot.persona)
})

await test('普通 bot 的 preset 按工具生成插件行', () => {
  const bot = normalizeBotInput(baseInput({
    tools: ['shell', 'files', 'search', 'skills', 'web', 'ask'],
    skillDirs: ['/opt/skills'],
  }))
  const preset = presetForBot(bot, URLS, 'darwin')
  assert.equal(preset.id, 'writer')
  assert.equal(preset.name, '写作助手')
  assert.equal(preset.order, 100)
  assert.equal(preset.description, '文案 — 写文案')
  const rows = Object.fromEntries(preset.plugins.map(row => [row.id, row]))
  assert.equal(rows.persona.name, URLS.persona)
  assert.deepEqual(rows.persona.config, { botId: bot.id })
  assert.equal(rows['tool-shell'].name, '@deepseek-ai/dsh-tool-bash')
  assert.equal(rows['tool-fs'].name, '@deepseek-ai/dsh-tool-fs')
  assert.equal(rows['tool-fs-search'].name, '@deepseek-ai/dsh-tool-fs-search')
  assert.deepEqual(rows['tool-fs-search'].config, { sampleOverCapGlobResults: false })
  assert.equal(rows['skill-filesystem'].name, '@deepseek-ai/dsh-skill-filesystem')
  assert.deepEqual(rows['skill-filesystem'].config, { customSkillDirs: ['/opt/skills'] })
  assert.equal(rows['tool-skill'].name, '@deepseek-ai/dsh-tool-skill')
  assert.equal(rows['tool-web'].name, '@deepseek-ai/dsh-tool-web')
  assert.equal(rows['tool-ask-user'].name, '@deepseek-ai/dsh-tool-ask-user')
  assert.equal(rows['talent-tools'], undefined)
})

await test('只选部分工具时不生成多余行；Windows 用 pwsh；技能目录为空时不写 config', () => {
  const bot = normalizeBotInput(baseInput({ tools: ['search'] }))
  const preset = presetForBot(bot, URLS, 'win32')
  const ids = preset.plugins.map(row => row.id)
  assert.deepEqual(ids, ['persona', 'tool-fs-search'])

  const shellBot = normalizeBotInput(baseInput({ id: 'sheller', tools: ['shell'] }))
  assert.equal(presetForBot(shellBot, URLS, 'win32').plugins[1].name, '@deepseek-ai/dsh-tool-pwsh')
  assert.equal(presetForBot(shellBot, URLS, 'linux').plugins[1].name, '@deepseek-ai/dsh-tool-bash')

  const skillsBot = normalizeBotInput(baseInput({ id: 'skiller', tools: ['skills'] }))
  const skillRow = presetForBot(skillsBot, URLS, 'darwin').plugins.find(row => row.id === 'skill-filesystem')
  assert.equal(skillRow.config, undefined)
})

await test('内置 bot 只挂人设和人才市场工具，不挂普通工具', () => {
  assert.deepEqual(BUILTIN_BOTS.map(bot => bot.id), ['recruiter', 'trainer'])
  for (const bot of BUILTIN_BOTS) {
    assert.equal(bot.builtin, true)
    assert.deepEqual(bot.tools, [])
    const preset = presetForBot(bot, URLS, 'darwin')
    assert.deepEqual(preset.plugins.map(row => row.id), ['persona', 'talent-tools'])
    assert.equal(preset.plugins[1].name, URLS.hrTools)
    assert.equal(preset.id, bot.id)
  }
})

if (failures > 0) {
  console.error(failures + ' test(s) failed')
  process.exit(1)
}
console.log('all store tests passed')
