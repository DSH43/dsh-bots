/**
 * Host 侧集成测试：假 Context + 假 preset 注册表 + 假 webServer，跑通
 * 启动注册、文件加载、HTTP 路由、修改和回滚。
 */

import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Readable } from 'node:stream'
import { apply } from './index.js'
import { currentTalentManager } from './runtime.js'
import { normalizeBotInput, serializeBotFile } from './store.js'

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

class FakeRegistry {
  constructor() {
    this.definitions = new Map()
    this.broken = new Map()
    this.disposed = []
  }

  async register(definition) {
    if (this.definitions.has(definition.id)) {
      throw new Error(`Duplicate agent preset: ${definition.id}`)
    }
    this.definitions.set(definition.id, definition)
    let done = false
    return async () => {
      if (done) return
      done = true
      this.definitions.delete(definition.id)
      this.disposed.push(definition.id)
    }
  }

  async list() {
    return [...this.definitions.values()].map(definition => ({
      id: definition.id,
      name: definition.name,
      description: definition.description,
      order: definition.order,
      ...(this.broken.has(definition.id) ? { broken: this.broken.get(definition.id) } : {}),
    }))
  }
}

function response() {
  return {
    status: 0,
    headers: {},
    body: '',
    writeHead(status, headers) {
      this.status = status
      this.headers = headers ?? {}
    },
    end(chunk) {
      if (chunk !== undefined) this.body += String(chunk)
    },
  }
}

function request(method, body, headers) {
  const req = Readable.from(body === undefined ? [] : [Buffer.from(JSON.stringify(body))])
  req.method = method
  req.headers = Object.assign({ 'x-dsh-bots': '1', 'sec-fetch-site': 'same-origin' }, headers ?? {})
  return req
}

async function waitFor(predicate, timeoutMs = 2000) {
  const started = Date.now()
  while (Date.now() - started < timeoutMs) {
    if (predicate()) return
    await new Promise(resolve => setTimeout(resolve, 5))
  }
  throw new Error('timed out waiting for response')
}

const root = mkdtempSync(join(tmpdir(), 'dsh-bots-host-'))
const dataDir = join(root, 'data')
const botsDir = join(dataDir, 'bots')
mkdirSync(botsDir, { recursive: true })

const xuan = normalizeBotInput({
  id: 'xuan',
  name: '玄学师傅',
  title: '命理',
  description: '先排盘再解。',
  persona: '你是玄学师傅，先排盘再开口。',
  tools: ['shell', 'files', 'skills'],
})
writeFileSync(join(botsDir, 'xuan.json'), serializeBotFile(xuan), 'utf8')
writeFileSync(join(botsDir, 'bad.json'), '{ broken json', 'utf8')
writeFileSync(join(botsDir, 'standard.json'), serializeBotFile(normalizeBotInput({
  id: 'reserved',
  name: '保留名',
  persona: '不该加载',
})).replace('"reserved"', '"standard"'), 'utf8')

const registry = new FakeRegistry()
const routes = new Map()
const effects = []
const purgedSessions = []
const services = {
  agentPresets: registry,
  sessionPurge: {
    canPurge() { return true },
    async purge(sessionId) {
      purgedSessions.push(sessionId)
      return { removed: true, detached: 1, released: true }
    },
  },
  webServer: {
    register(options) {
      routes.set(options.path, options.handler)
      return () => routes.delete(options.path)
    },
    tapIndex() {
      return () => {}
    },
  },
}
const ctx = {
  get(name) {
    return services[name]
  },
  provide(name, value) {
    services[name] = value
    return () => { delete services[name] }
  },
  effect(fn, label) {
    const dispose = fn()
    effects.push({ label, dispose })
    return dispose
  },
}

await test('启动时注册内置 bot 和有效 bot，坏文件只记录不阻断', async () => {
  await apply(ctx, { dataDir })
  assert.equal(registry.definitions.has('recruiter'), true)
  assert.equal(registry.definitions.has('trainer'), true)
  assert.equal(registry.definitions.has('xuan'), true)
  const manager = currentTalentManager()
  assert.ok(manager)
  assert.equal(manager.listBots().length, 3)
  const errors = manager.errors()
  assert.equal(errors.length, 2)
  assert.match(errors.join('\n'), /bad\.json/)
  assert.match(errors.join('\n'), /standard\.json/)
  const xuanPreset = registry.definitions.get('xuan')
  const personaRow = xuanPreset.plugins.find(row => row.id === 'persona')
  assert.match(personaRow.name, /bot-persona\.js$/)
  assert.deepEqual(personaRow.config, { botId: 'xuan' })
  const recruiter = registry.definitions.get('recruiter')
  assert.ok(recruiter.plugins.some(row => row.id === 'talent-tools' && /hr-tools\.js$/.test(row.name)))
})

async function call(path, method, body, headers) {
  const handler = routes.get(path)
  assert.equal(typeof handler, 'function', 'route missing: ' + path)
  const res = response()
  handler(request(method, body, headers), res)
  await waitFor(() => res.body !== '')
  return { status: res.status, json: JSON.parse(res.body) }
}

await test('GET /bots 返回完整列表、工具表、默认工具和加载错误', async () => {
  const result = await call('/plugins/dsh-bots/bots', 'GET')
  assert.equal(result.status, 200)
  assert.equal(result.json.ok, true)
  assert.deepEqual(result.json.bots.map(bot => bot.id), ['recruiter', 'trainer', 'xuan'])
  assert.deepEqual(result.json.tools, ['shell', 'files', 'search', 'skills', 'web', 'ask'])
  assert.deepEqual(result.json.defaultTools, ['shell', 'files', 'search', 'skills'])
  assert.equal(result.json.dataDir, dataDir)
  assert.equal(result.json.errors.length, 2)
  const xuanView = result.json.bots.find(bot => bot.id === 'xuan')
  assert.equal(xuanView.presetId, 'xuan')
  assert.equal(xuanView.builtin, false)
})

await test('同源头校验失败时拒绝请求', async () => {
  const result = await call('/plugins/dsh-bots/bots', 'GET', undefined, { 'x-dsh-bots': '0' })
  assert.equal(result.status, 403)
  assert.equal(result.json.code, 'talent/forbidden')
})

await test('POST chats/set 保存 bot 对话映射，GET /bots 能读回', async () => {
  const empty = await call('/plugins/dsh-bots/bots', 'GET')
  assert.deepEqual(empty.json.chats, {})
  const saved = await call('/plugins/dsh-bots/chats/set', 'POST', {
    botId: 'xuan',
    sessionId: 'session-test-chat',
  })
  assert.equal(saved.status, 200)
  assert.equal(saved.json.botId, 'xuan')
  assert.equal(saved.json.sessionId, 'session-test-chat')
  assert.deepEqual(saved.json.sessions, ['session-test-chat'])
  const listed = await call('/plugins/dsh-bots/bots', 'GET')
  assert.deepEqual(listed.json.chats, { xuan: ['session-test-chat'] })
  const file = JSON.parse(readFileSync(join(dataDir, 'chats.json'), 'utf8'))
  assert.deepEqual(file, { xuan: ['session-test-chat'] })
  assert.equal(currentTalentManager().chatFor('xuan'), 'session-test-chat')
  assert.equal(currentTalentManager().chatFor('trainer'), '')
  const missingBot = await call('/plugins/dsh-bots/chats/set', 'POST', {
    botId: 'nobody',
    sessionId: 'session-test-chat',
  })
  assert.equal(missingBot.status, 400)
  assert.equal(missingBot.json.code, 'talent/not-found')
  const badSession = await call('/plugins/dsh-bots/chats/set', 'POST', {
    botId: 'xuan',
    sessionId: '',
  })
  assert.equal(badSession.status, 400)
  assert.equal(badSession.json.code, 'talent/session-invalid')
})

await test('chats/set 保留同一个 bot 的旧会话，最新在前，不重复', async () => {
  const second = await call('/plugins/dsh-bots/chats/set', 'POST', {
    botId: 'xuan',
    sessionId: 'session-test-chat-2',
  })
  assert.equal(second.status, 200)
  assert.deepEqual(second.json.sessions, ['session-test-chat-2', 'session-test-chat'])
  let listed = await call('/plugins/dsh-bots/bots', 'GET')
  assert.deepEqual(listed.json.chats.xuan, ['session-test-chat-2', 'session-test-chat'])
  let file = JSON.parse(readFileSync(join(dataDir, 'chats.json'), 'utf8'))
  assert.deepEqual(file.xuan, ['session-test-chat-2', 'session-test-chat'])
  assert.equal(currentTalentManager().chatFor('xuan'), 'session-test-chat-2')

  const reselect = await call('/plugins/dsh-bots/chats/set', 'POST', {
    botId: 'xuan',
    sessionId: 'session-test-chat',
  })
  assert.equal(reselect.status, 200)
  assert.deepEqual(reselect.json.sessions, ['session-test-chat', 'session-test-chat-2'])

  const trainer = await call('/plugins/dsh-bots/chats/set', 'POST', {
    botId: 'trainer',
    sessionId: 'session-trainer-chat',
  })
  assert.equal(trainer.status, 200)
  listed = await call('/plugins/dsh-bots/bots', 'GET')
  assert.deepEqual(listed.json.chats, {
    xuan: ['session-test-chat', 'session-test-chat-2'],
    trainer: ['session-trainer-chat'],
  })
  file = JSON.parse(readFileSync(join(dataDir, 'chats.json'), 'utf8'))
  assert.deepEqual(file, {
    xuan: ['session-test-chat', 'session-test-chat-2'],
    trainer: ['session-trainer-chat'],
  })
  assert.equal(currentTalentManager().chatFor('trainer'), 'session-trainer-chat')
})

await test('POST chats/delete 永久删除会话，并从 bot 的会话列表移除', async () => {
  const before = purgedSessions.length
  const result = await call('/plugins/dsh-bots/chats/delete', 'POST', {
    botId: 'xuan',
    sessionId: 'session-test-chat-2',
  })
  assert.equal(result.status, 200)
  assert.equal(result.json.removed, true)
  assert.deepEqual(result.json.sessions, ['session-test-chat'])
  assert.equal(purgedSessions.length, before + 1)
  assert.equal(purgedSessions.at(-1), 'session-test-chat-2')
  const listed = await call('/plugins/dsh-bots/bots', 'GET')
  assert.deepEqual(listed.json.chats.xuan, ['session-test-chat'])
  const file = JSON.parse(readFileSync(join(dataDir, 'chats.json'), 'utf8'))
  assert.deepEqual(file.xuan, ['session-test-chat'])

  const notMapped = await call('/plugins/dsh-bots/chats/delete', 'POST', {
    botId: 'xuan',
    sessionId: 'not-in-list',
  })
  assert.equal(notMapped.status, 400)
  assert.equal(notMapped.json.code, 'talent/chat-not-found')
  const missingBot = await call('/plugins/dsh-bots/chats/delete', 'POST', {
    botId: 'nobody',
    sessionId: 'session-test-chat',
  })
  assert.equal(missingBot.status, 400)
  assert.equal(missingBot.json.code, 'talent/not-found')
  assert.equal(purgedSessions.length, before + 1)
})

await test('chats/delete 在会话删不掉时保留原来的会话列表', async () => {
  const saved = services.sessionPurge
  try {
    services.sessionPurge = undefined
    const unavailable = await call('/plugins/dsh-bots/chats/delete', 'POST', {
      botId: 'trainer',
      sessionId: 'session-trainer-chat',
    })
    assert.equal(unavailable.status, 400)
    assert.equal(unavailable.json.code, 'talent/purge-unavailable')
    let listed = await call('/plugins/dsh-bots/bots', 'GET')
    assert.deepEqual(listed.json.chats.trainer, ['session-trainer-chat'])

    services.sessionPurge = {
      canPurge: () => false,
      purge: async () => {
        const error = new Error('session is live')
        error.code = 'session/live'
        throw error
      },
    }
    const live = await call('/plugins/dsh-bots/chats/delete', 'POST', {
      botId: 'trainer',
      sessionId: 'session-trainer-chat',
    })
    assert.equal(live.status, 400)
    assert.equal(live.json.code, 'talent/session-live')
    listed = await call('/plugins/dsh-bots/bots', 'GET')
    assert.deepEqual(listed.json.chats.trainer, ['session-trainer-chat'])
  } finally {
    services.sessionPurge = saved
  }
})

await test('POST chats/forget 只去掉映射，不删除会话', async () => {
  const before = purgedSessions.length
  const forgotten = await call('/plugins/dsh-bots/chats/forget', 'POST', {
    botId: 'xuan',
    sessionId: 'session-test-chat',
  })
  assert.equal(forgotten.status, 200)
  assert.equal(forgotten.json.removed, true)
  assert.deepEqual(forgotten.json.sessions, [])
  assert.equal(purgedSessions.length, before)
  let listed = await call('/plugins/dsh-bots/bots', 'GET')
  assert.equal(listed.json.chats.xuan, undefined)

  const again = await call('/plugins/dsh-bots/chats/forget', 'POST', {
    botId: 'xuan',
    sessionId: 'session-test-chat',
  })
  assert.equal(again.status, 200)
  assert.equal(again.json.removed, false)
  assert.deepEqual(again.json.sessions, [])

  const missingBot = await call('/plugins/dsh-bots/chats/forget', 'POST', {
    botId: 'nobody',
    sessionId: 'session-test-chat',
  })
  assert.equal(missingBot.status, 400)
  assert.equal(missingBot.json.code, 'talent/not-found')
  const badSession = await call('/plugins/dsh-bots/chats/forget', 'POST', {
    botId: 'xuan',
    sessionId: '',
  })
  assert.equal(badSession.status, 400)
  assert.equal(badSession.json.code, 'talent/session-invalid')

  const restored = await call('/plugins/dsh-bots/chats/set', 'POST', {
    botId: 'xuan',
    sessionId: 'session-test-chat',
  })
  assert.deepEqual(restored.json.sessions, ['session-test-chat'])
  listed = await call('/plugins/dsh-bots/bots', 'GET')
  assert.deepEqual(listed.json.chats.xuan, ['session-test-chat'])
})

await test('POST create 落盘并注册 preset，生成对应工具行', async () => {
  const result = await call('/plugins/dsh-bots/bots/create', 'POST', {
    id: 'writer',
    name: '写作助手',
    title: '文案',
    description: '写文案',
    emoji: '✍️',
    persona: '你是写作助手。',
    memory: '',
    tools: ['files', 'skills'],
    skillDirs: [],
  })
  assert.equal(result.status, 200)
  assert.equal(result.json.bot.id, 'writer')
  assert.equal(existsSync(join(botsDir, 'writer.json')), true)
  assert.equal(registry.definitions.has('writer'), true)
  const preset = registry.definitions.get('writer')
  assert.deepEqual(preset.plugins.map(row => row.id), ['persona', 'tool-fs', 'skill-filesystem', 'tool-skill'])
  const saved = JSON.parse(readFileSync(join(botsDir, 'writer.json'), 'utf8'))
  assert.equal(saved.name, '写作助手')
})

await test('重复 id、保留 id、未知工具都返回 400', async () => {
  const duplicate = await call('/plugins/dsh-bots/bots/create', 'POST', {
    id: 'writer', name: '重复', persona: '重复的',
  })
  assert.equal(duplicate.status, 400)
  assert.equal(duplicate.json.code, 'talent/duplicate')

  const reserved = await call('/plugins/dsh-bots/bots/create', 'POST', {
    id: 'standard', name: '保留', persona: '保留的',
  })
  assert.equal(reserved.status, 400)
  assert.equal(reserved.json.code, 'talent/id-reserved')

  const badTool = await call('/plugins/dsh-bots/bots/create', 'POST', {
    id: 'bad-tool', name: '坏工具', persona: '测试', tools: ['nope'],
  })
  assert.equal(badTool.status, 400)
  assert.equal(badTool.json.code, 'talent/invalid')
  assert.equal(existsSync(join(botsDir, 'bad-tool.json')), false)
})

await test('POST update 改配置、保留 createdAt，并更新注册的 preset', async () => {
  const before = JSON.parse(readFileSync(join(botsDir, 'writer.json'), 'utf8'))
  const result = await call('/plugins/dsh-bots/bots/update', 'POST', {
    id: 'writer',
    memory: '记得用短句。',
    tools: ['files', 'skills', 'ask'],
  })
  assert.equal(result.status, 200)
  assert.equal(result.json.bot.memory, '记得用短句。')
  assert.equal(result.json.bot.persona, '你是写作助手。')
  assert.equal(result.json.bot.createdAt, before.createdAt)
  const preset = registry.definitions.get('writer')
  assert.deepEqual(preset.plugins.map(row => row.id), ['persona', 'tool-fs', 'skill-filesystem', 'tool-skill', 'tool-ask-user'])
  assert.deepEqual(preset.plugins[0].config, { botId: 'writer' })
  const persona = currentTalentManager().personaFor('writer')
  assert.match(persona, /培训记忆/)
  assert.match(persona, /记得用短句。/)
  const saved = JSON.parse(readFileSync(join(botsDir, 'writer.json'), 'utf8'))
  assert.equal(saved.memory, '记得用短句。')
})

await test('内置 bot 不能修改，不存在的 bot 返回 not-found', async () => {
  const builtin = await call('/plugins/dsh-bots/bots/update', 'POST', {
    id: 'recruiter', memory: '改一下',
  })
  assert.equal(builtin.status, 400)
  assert.equal(builtin.json.code, 'talent/builtin')
  const missing = await call('/plugins/dsh-bots/bots/update', 'POST', {
    id: 'nobody', memory: '改一下',
  })
  assert.equal(missing.status, 400)
  assert.equal(missing.json.code, 'talent/not-found')
})

await test('激活失败时回滚到旧配置和旧 preset', async () => {
  const before = readFileSync(join(botsDir, 'writer.json'), 'utf8')
  registry.broken.set('writer', 'test activation failure')
  const result = await call('/plugins/dsh-bots/bots/update', 'POST', {
    id: 'writer', memory: '这次不该保存成功',
  })
  assert.equal(result.status, 400)
  assert.equal(result.json.code, 'talent/activation')
  assert.equal(readFileSync(join(botsDir, 'writer.json'), 'utf8'), before)
  const preset = registry.definitions.get('writer')
  assert.ok(preset, 'old preset should be restored')
  assert.equal(currentTalentManager().personaFor('writer').includes('这次不该保存成功'), false)
  registry.broken.delete('writer')
})

await test('错误方法返回 405', async () => {
  const result = await call('/plugins/dsh-bots/bots/create', 'GET')
  assert.equal(result.status, 405)
  assert.equal(result.json.code, 'talent/method')
})

await test('卸载时 manager.stop 注销全部 preset', async () => {
  const entry = effects.find(item => item.label === 'dsh-bots: presets')
  assert.ok(entry)
  await entry.dispose()
  assert.equal(registry.definitions.size, 0)
  assert.equal(currentTalentManager(), undefined)
})

rmSync(root, { recursive: true, force: true })

if (failures > 0) {
  console.error(failures + ' test(s) failed')
  process.exit(1)
}
console.log('all host tests passed')
