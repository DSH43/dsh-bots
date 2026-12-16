/**
 * dsh-bots 的运行时：读写 bot 文件，并让每个 bot 对应一个动态注册的 preset。
 *
 * preset 注册在 Host 的 agentPresets 注册表里。改 bot 配置 = 注销旧 preset、
 * 注册新 preset；已经开着的 Agent 保留旧 revision，新会话使用新配置。
 */

import {
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs'
import { homedir } from 'node:os'
import { isAbsolute, join } from 'node:path'
import {
  BUILTIN_BOTS,
  TalentError,
  botView,
  composePersona,
  normalizeBotInput,
  presetForBot,
  serializeBotFile,
} from './store.js'

function messageOf(error) {
  return error instanceof Error ? error.message : String(error)
}

/**
 * 解析数据目录。默认 `$DSH_HOME/dsh-bots`（没有 DSH_HOME 就是 `~/.dsh/dsh-bots`）。
 * @param {unknown} config - loader 的配置。
 * @returns {string} 绝对目录。
 */
export function resolveDataDir(config) {
  const source = config !== null && typeof config === 'object' ? config : {}
  const configured = typeof source.dataDir === 'string' ? source.dataDir.trim() : ''
  if (configured !== '') {
    if (!isAbsolute(configured)) {
      throw new Error('dsh-bots: dataDir 必须是绝对路径')
    }
    return configured
  }
  const dshHome = typeof process.env.DSH_HOME === 'string' && process.env.DSH_HOME.trim() !== ''
    ? process.env.DSH_HOME.trim()
    : join(homedir(), '.dsh')
  return join(dshHome, 'dsh-bots')
}

/**
 * 创建人才市场运行时。
 *
 * @param {import('@deepseek-ai/cordis').Context} ctx - Host 上下文（需要 agentPresets）。
 * @param {unknown} config - 插件配置。
 * @param {{ registry?: object, platform?: string, personaUrl?: string, hrToolsUrl?: string }} [options] - 测试与装配选项。
 */
export function createTalentManager(ctx, config, options = {}) {
  const dataDir = resolveDataDir(config)
  const botsDir = join(dataDir, 'bots')
  const registry = options.registry ?? ctx.get('agentPresets')
  if (registry === undefined || registry === null || typeof registry.register !== 'function') {
    throw new Error('dsh-bots: 需要 agentPresets 服务')
  }
  if (typeof options.personaUrl !== 'string' || typeof options.hrToolsUrl !== 'string') {
    throw new Error('dsh-bots: 缺少子插件 URL')
  }
  const platform = options.platform ?? process.platform
  const urls = { persona: options.personaUrl, hrTools: options.hrToolsUrl }

  /** @type {Map<string, object>} */
  const bots = new Map()
  /** @type {Map<string, () => Promise<void>>} */
  const disposers = new Map()
  /** bot id → 它的聊天会话 id 列表；持久化在 dataDir/chats.json。 */
  let chats = {}
  let loadErrors = []
  let started = false

  function fileFor(id) {
    return join(botsDir, `${id}.json`)
  }

  function ensureBotsDir() {
    mkdirSync(botsDir, { recursive: true })
  }

  function chatsFile() {
    return join(dataDir, 'chats.json')
  }

  function normalizeChatIds(value) {
    const raw = Array.isArray(value) ? value : typeof value === 'string' ? [value] : []
    const ids = []
    const seen = new Set()
    for (const item of raw) {
      if (typeof item !== 'string') continue
      const id = item.trim()
      if (id === '' || seen.has(id)) continue
      seen.add(id)
      ids.push(id)
    }
    return ids
  }

  function loadChatMap() {
    try {
      const raw = readFileSync(chatsFile(), 'utf8')
      const parsed = JSON.parse(raw)
      const clean = {}
      if (parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed)) {
        for (const [botId, value] of Object.entries(parsed)) {
          if (typeof botId !== 'string') continue
          const ids = normalizeChatIds(value)
          if (ids.length > 0) clean[botId] = ids
        }
      }
      chats = clean
    } catch (error) {
      if (error?.code !== 'ENOENT') {
        const message = `读取 chats.json 失败：${messageOf(error)}`
        loadErrors.push(message)
        console.warn(`[dsh-bots] ${message}`)
      }
    }
  }

  function saveChatMap() {
    try {
      mkdirSync(dataDir, { recursive: true })
      const target = chatsFile()
      const temporary = `${target}.${process.pid}.${Date.now()}.tmp`
      writeFileSync(temporary, JSON.stringify(chats, null, 2) + '\n', 'utf8')
      renameSync(temporary, target)
    } catch (error) {
      throw new TalentError(`保存对话映射失败：${messageOf(error)}`, 'talent/io')
    }
  }

  function chatMap() {
    const copy = {}
    for (const [botId, ids] of Object.entries(chats)) copy[botId] = ids.slice()
    return copy
  }

  function chatFor(botId) {
    const ids = chats[botId]
    return Array.isArray(ids) && ids.length > 0 ? ids[0] : ''
  }

  function setChat(botId, sessionId) {
    if (typeof botId !== 'string' || !bots.has(botId.trim())) {
      throw new TalentError(`bot 不存在：${botId}`, 'talent/not-found')
    }
    const id = botId.trim()
    if (typeof sessionId !== 'string' || sessionId.trim() === '') {
      throw new TalentError('sessionId 不能为空', 'talent/session-invalid')
    }
    const sid = sessionId.trim()
    if (sid.length > 128) throw new TalentError('sessionId 太长', 'talent/session-invalid')
    const current = Array.isArray(chats[id]) ? chats[id] : []
    chats[id] = [sid].concat(current.filter(existing => existing !== sid))
    saveChatMap()
    return { botId: id, sessionId: sid, sessions: chats[id].slice() }
  }

  function hasChat(botId, sessionId) {
    if (typeof botId !== 'string' || typeof sessionId !== 'string') return false
    const ids = chats[botId.trim()]
    return Array.isArray(ids) && ids.includes(sessionId.trim())
  }

  function forgetChat(botId, sessionId) {
    if (typeof botId !== 'string' || !bots.has(botId.trim())) {
      throw new TalentError(`bot 不存在：${botId}`, 'talent/not-found')
    }
    if (typeof sessionId !== 'string' || sessionId.trim() === '') {
      throw new TalentError('sessionId 不能为空', 'talent/session-invalid')
    }
    const id = botId.trim()
    const sid = sessionId.trim()
    const current = Array.isArray(chats[id]) ? chats[id] : []
    const next = current.filter(existing => existing !== sid)
    if (next.length === current.length) {
      return { botId: id, sessionId: sid, sessions: current.slice(), removed: false }
    }
    if (next.length === 0) delete chats[id]
    else chats[id] = next
    saveChatMap()
    return { botId: id, sessionId: sid, sessions: next, removed: true }
  }

  function writeBotFile(bot) {
    try {
      ensureBotsDir()
      const target = fileFor(bot.id)
      const temporary = `${target}.${process.pid}.${Date.now()}.tmp`
      writeFileSync(temporary, serializeBotFile(bot), 'utf8')
      renameSync(temporary, target)
    } catch (error) {
      throw new TalentError(`保存 bot 失败：${messageOf(error)}`, 'talent/io')
    }
  }

  function removeBotFile(id) {
    try {
      unlinkSync(fileFor(id))
    } catch (error) {
      if (error?.code !== 'ENOENT') {
        throw new TalentError(`删除 bot 文件失败：${messageOf(error)}`, 'talent/io')
      }
    }
  }

  async function presetProblem(id) {
    if (typeof registry.list !== 'function') return ''
    try {
      const rows = await registry.list()
      const row = Array.isArray(rows) ? rows.find(entry => entry?.id === id) : undefined
      return row && typeof row.broken === 'string' ? row.broken : ''
    } catch {
      return ''
    }
  }

  async function unregisterPreset(id) {
    const dispose = disposers.get(id)
    if (dispose === undefined) return
    disposers.delete(id)
    try {
      await dispose()
    } catch (error) {
      console.warn(`[dsh-bots] 注销 preset ${id} 失败：${messageOf(error)}`)
    }
  }

  async function registerPreset(bot, audit = true) {
    if (disposers.has(bot.id)) await unregisterPreset(bot.id)
    let dispose
    try {
      dispose = await registry.register(presetForBot(bot, urls, platform))
    } catch (error) {
      throw new TalentError(`注册 bot 预设失败：${messageOf(error)}`, 'talent/activation')
    }
    if (typeof dispose !== 'function') {
      throw new TalentError(`注册 bot 预设失败：${bot.id} 没有拿到注销句柄`, 'talent/activation')
    }
    disposers.set(bot.id, dispose)
    if (!audit) return
    const problem = await presetProblem(bot.id)
    if (problem !== '') {
      bot.broken = problem
      return problem
    }
    delete bot.broken
    return ''
  }

  async function start() {
    if (started) return
    started = true
    loadErrors = []
    ensureBotsDir()
    loadChatMap()

    for (const definition of BUILTIN_BOTS) {
      const bot = {
        ...definition,
        tools: [...(definition.tools ?? [])],
        skillDirs: [...(definition.skillDirs ?? [])],
      }
      bots.set(bot.id, bot)
      try {
        await registerPreset(bot, false)
      } catch (error) {
        bots.delete(bot.id)
        await unregisterPreset(bot.id)
        loadErrors.push(`内置 bot ${bot.id} 注册失败：${messageOf(error)}`)
      }
    }

    let entries = []
    try {
      entries = readdirSync(botsDir).sort()
    } catch (error) {
      loadErrors.push(`读取 bot 目录失败：${messageOf(error)}`)
    }

    for (const name of entries) {
      if (!name.endsWith('.json')) continue
      const fileId = name.slice(0, -5)
      try {
        const raw = readFileSync(join(botsDir, name), 'utf8')
        const parsed = JSON.parse(raw)
        const bot = normalizeBotInput(parsed, { keepTimestamps: true })
        if (bot.id !== fileId) {
          throw new TalentError(`文件名与 bot id 不一致（应为 ${bot.id}.json）`)
        }
        if (bots.has(bot.id)) throw new TalentError(`bot id 重复：${bot.id}`)
        bots.set(bot.id, bot)
        await registerPreset(bot, false)
      } catch (error) {
        bots.delete(fileId)
        await unregisterPreset(fileId)
        const message = `读取 ${name} 失败：${messageOf(error)}`
        loadErrors.push(message)
        console.warn(`[dsh-bots] ${message}`)
      }
    }
    const initialBots = [...bots.values()]
    async function auditInitialPresets() {
      if (typeof registry.list !== 'function') return
      const rows = await registry.list()
      for (const bot of initialBots) {
        if (!started || bots.get(bot.id) !== bot) continue
        const problem = rows.find(row => row?.id === bot.id)?.broken
        if (typeof problem === 'string' && problem) {
          bot.broken = problem
          loadErrors.push(`${bot.builtin ? '内置 bot' : 'bot'} ${bot.id} 激活失败：${problem}`)
        }
      }
    }
    // The global roster can wait for this plugin's activation to finish.
    // Start its audit after the loader settles, outside the activation promise.
    if (ctx.loader) {
      void ctx.loader.await().then(auditInitialPresets).catch(() => {})
    } else {
      await auditInitialPresets()
    }
  }

  async function createBot(input) {
    const bot = normalizeBotInput(input, { now: new Date().toISOString() })
    if (bots.has(bot.id)) {
      throw new TalentError(`bot 已存在：${bot.id}`, 'talent/duplicate')
    }
    writeBotFile(bot)
    bots.set(bot.id, bot)
    try {
      const problem = await registerPreset(bot)
      if (problem !== '') {
        await unregisterPreset(bot.id)
        bots.delete(bot.id)
        removeBotFile(bot.id)
        throw new TalentError(`bot 激活失败：${problem}`, 'talent/activation')
      }
    } catch (error) {
      if (bots.get(bot.id) === bot) {
        await unregisterPreset(bot.id)
        bots.delete(bot.id)
        try {
          removeBotFile(bot.id)
        } catch {
          // 回滚清理失败只影响磁盘上的新文件，不遮盖原始错误。
        }
      }
      throw error
    }
    return botView(bot)
  }

  async function updateBot(input) {
    if (input === null || typeof input !== 'object' || Array.isArray(input)) {
      throw new TalentError('bot 数据必须是一个对象')
    }
    const id = typeof input.id === 'string' ? input.id.trim() : ''
    if (id === '') throw new TalentError('缺少 bot id', 'talent/id-required')
    const existing = bots.get(id)
    if (existing === undefined) throw new TalentError(`bot 不存在：${id}`, 'talent/not-found')
    if (existing.builtin === true) throw new TalentError('内置 bot 不能修改', 'talent/builtin')

    const now = new Date().toISOString()
    const next = normalizeBotInput(input, { existing, now })
    writeBotFile(next)
    try {
      await unregisterPreset(id)
      bots.set(id, next)
      const problem = await registerPreset(next)
      if (problem !== '') throw new TalentError(`bot 激活失败：${problem}`, 'talent/activation')
    } catch (error) {
      await unregisterPreset(id)
      bots.set(id, existing)
      try {
        writeBotFile(existing)
      } catch (writeError) {
        console.warn(`[dsh-bots] 回滚 ${id} 的配置文件失败：${messageOf(writeError)}`)
      }
      try {
        await registerPreset(existing)
      } catch (restoreError) {
        console.warn(`[dsh-bots] 回滚 ${id} 的预设失败：${messageOf(restoreError)}`)
      }
      throw error
    }
    return botView(next)
  }

  async function stop() {
    if (!started) return
    started = false
    for (const id of [...disposers.keys()]) {
      await unregisterPreset(id)
    }
    bots.clear()
    disposers.clear()
    chats = {}
  }

  function listBots() {
    const all = [...bots.values()].map(botView)
    const builtinOrder = new Map(BUILTIN_BOTS.map((bot, index) => [bot.id, index]))
    return all.sort((left, right) => {
      if (left.builtin !== right.builtin) return left.builtin ? -1 : 1
      if (left.builtin && right.builtin) {
        return (builtinOrder.get(left.id) ?? 0) - (builtinOrder.get(right.id) ?? 0)
      }
      return left.name.localeCompare(right.name, 'zh') || left.id.localeCompare(right.id)
    })
  }

  function getBot(id) {
    const bot = bots.get(id)
    return bot === undefined ? null : botView(bot)
  }

  /**
   * 当前人设全文：人设 + 培训记忆。preset 里的 bot-persona 插件每次组装提示词
   * 都会读这里，所以培训改完对已经开着的聊天也立刻生效。
   * @param {string} id - bot id。
   * @returns {string} 人设全文；bot 不存在时为空串。
   */
  function personaFor(id) {
    const bot = bots.get(id)
    return bot === undefined ? '' : composePersona(bot)
  }

  return {
    dataDir,
    botsDir,
    start,
    stop,
    createBot,
    updateBot,
    listBots,
    getBot,
    personaFor,
    chats: chatMap,
    chatFor,
    setChat,
    hasChat,
    forgetChat,
    errors() {
      return [...loadErrors]
    },
  }
}
