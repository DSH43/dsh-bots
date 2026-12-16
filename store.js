/**
 * dsh-bots 的纯数据层：bot 记录校验、序列化、preset 组合。
 *
 * 这里不碰 Cordis，也不读写磁盘；manager.js 负责持久化和注册 preset。
 */

import { homedir } from 'node:os'
import { isAbsolute, join } from 'node:path'

/** bot id 同时就是它的 preset id。规则跟 DSH 的 preset id 对齐。 */
export const BOT_ID_PATTERN = /^[a-z][a-z0-9-]*$/
export const MAX_BOT_ID_LENGTH = 48

/** 可选的工具（键）及默认值。工具键会映射成 preset 里的插件行。 */
export const TOOL_KEYS = ['shell', 'files', 'search', 'skills', 'web', 'ask']
export const DEFAULT_TOOLS = ['shell', 'files', 'search', 'skills']

/** 这些 preset id 已经被 DSH 内置预设或人才市场内置 bot 占用。 */
export const RESERVED_IDS = new Set(['standard', 'chat', 'ptc', 'minimal', 'cordis', 'recruiter', 'trainer'])

export const LIMITS = {
  name: 80,
  title: 120,
  description: 500,
  emoji: 32,
  persona: 20000,
  memory: 20000,
  skillDir: 1024,
  skillDirs: 20,
}

/** 面向用户的校验/操作失败。 */
export class TalentError extends Error {
  /**
   * @param {string} message - 用户可读的原因。
   * @param {string} [code] - 稳定的错误码。
   */
  constructor(message, code = 'talent/invalid') {
    super(message)
    this.name = 'TalentError'
    this.code = code
  }
}

/**
 * @param {unknown} id - 候选 id。
 * @returns {boolean} 是否符合 bot/preset id 规则。
 */
export function isValidBotId(id) {
  return typeof id === 'string'
    && id.length > 0
    && id.length <= MAX_BOT_ID_LENGTH
    && BOT_ID_PATTERN.test(id)
    && !id.endsWith('-')
}

/**
 * 校验一个新建 bot 的 id；占用的预设名也会被拒绝。
 * @param {string} id - 候选 id。
 */
export function validateBotId(id) {
  if (!isValidBotId(id)) {
    throw new TalentError(
      'bot id 只能使用小写字母、数字和连字符，必须以字母开头，不能以连字符结尾，最多 48 个字符',
      'talent/id-invalid',
    )
  }
  if (RESERVED_IDS.has(id)) {
    throw new TalentError(`bot id "${id}" 已被内置预设占用，请换一个`, 'talent/id-reserved')
  }
}

function textField(input, key, fallback, options) {
  const { label, max, required = false } = options
  const raw = input[key]
  if (raw === undefined || raw === null) {
    if (required && (typeof fallback !== 'string' || fallback.trim() === '')) {
      throw new TalentError(`${label}不能为空`)
    }
    return typeof fallback === 'string' ? fallback : ''
  }
  if (typeof raw !== 'string') throw new TalentError(`${label}必须是文本`)
  const text = raw.trim()
  if (required && text === '') throw new TalentError(`${label}不能为空`)
  if (text.length > max) throw new TalentError(`${label}太长（最多 ${max} 字）`)
  return text
}

/**
 * 把 `~/` 展开成用户目录，并保留绝对路径。
 * @param {string} value - 原始目录。
 * @returns {string} 绝对目录。
 */
function expandHome(value) {
  if (value === '~') return homedir()
  if (value.startsWith('~/')) return join(homedir(), value.slice(2))
  return value
}

function normalizeTools(value, fallback) {
  if (value === undefined || value === null) return [...fallback]
  if (!Array.isArray(value)) throw new TalentError('工具必须是字符串列表')
  const seen = new Set()
  const result = []
  for (const item of value) {
    if (typeof item !== 'string') throw new TalentError('工具必须是字符串列表')
    const key = item.trim()
    if (!TOOL_KEYS.includes(key)) {
      throw new TalentError(`未知工具：${key}（可用：${TOOL_KEYS.join('、')}）`)
    }
    if (seen.has(key)) continue
    seen.add(key)
    result.push(key)
  }
  if (result.length > TOOL_KEYS.length) throw new TalentError('工具数量过多')
  return result
}

function normalizeSkillDirs(value, fallback) {
  if (value === undefined || value === null) return [...fallback]
  if (!Array.isArray(value)) throw new TalentError('技能目录必须是字符串列表')
  const seen = new Set()
  const result = []
  for (const item of value) {
    if (typeof item !== 'string') throw new TalentError('技能目录必须是字符串列表')
    const raw = item.trim()
    if (raw === '') continue
    const dir = expandHome(raw)
    if (!isAbsolute(dir)) throw new TalentError(`技能目录必须是绝对路径：${raw}`)
    if (dir.length > LIMITS.skillDir) throw new TalentError(`技能目录太长（最多 ${LIMITS.skillDir} 字符）`)
    if (seen.has(dir)) continue
    seen.add(dir)
    result.push(dir)
  }
  if (result.length > LIMITS.skillDirs) throw new TalentError(`技能目录最多 ${LIMITS.skillDirs} 个`)
  return result
}

/**
 * 校验并规范化一份 bot 输入。
 *
 * - 新建：`existing` 为空，必须有合法 id、名字和人设。
 * - 修改：`existing` 提供未改动字段的默认值。
 * - 从磁盘加载：传 `keepTimestamps: true`，保留文件里的时间。
 *
 * @param {unknown} input - 请求或文件里的 bot 数据。
 * @param {{ existing?: object, now?: string, keepTimestamps?: boolean }} [options] - 合并与时间选项。
 * @returns {object} 规范化后的 bot 记录。
 */
export function normalizeBotInput(input, options = {}) {
  const { existing, now = new Date().toISOString(), keepTimestamps = false } = options
  if (input === null || typeof input !== 'object' || Array.isArray(input)) {
    throw new TalentError('bot 数据必须是一个对象')
  }
  const source = /** @type {Record<string, unknown>} */ (input)
  const base = existing ?? {}

  let id
  if (existing !== undefined) {
    id = existing.id
    if (source.id !== undefined && String(source.id).trim() !== existing.id) {
      throw new TalentError('bot id 创建后不能修改')
    }
  } else {
    id = typeof source.id === 'string' ? source.id.trim() : ''
    if (id === '') throw new TalentError('bot id 不能为空', 'talent/id-required')
    validateBotId(id)
  }

  const name = textField(source, 'name', base.name ?? '', { label: '名字', max: LIMITS.name, required: true })
  const title = textField(source, 'title', base.title ?? '', { label: '角色', max: LIMITS.title })
  const description = textField(source, 'description', base.description ?? '', { label: '简介', max: LIMITS.description })
  const emoji = textField(source, 'emoji', base.emoji ?? '', { label: '头像', max: LIMITS.emoji })
  const persona = textField(source, 'persona', base.persona ?? '', { label: '人设', max: LIMITS.persona, required: true })
  const memory = textField(source, 'memory', base.memory ?? '', { label: '培训记忆', max: LIMITS.memory })
  const tools = normalizeTools(source.tools, base.tools ?? DEFAULT_TOOLS)
  const skillDirs = normalizeSkillDirs(source.skillDirs, base.skillDirs ?? [])

  const createdAt = keepTimestamps && typeof source.createdAt === 'string' && source.createdAt.trim() !== ''
    ? source.createdAt.trim()
    : base.createdAt ?? now
  const updatedAt = keepTimestamps && typeof source.updatedAt === 'string' && source.updatedAt.trim() !== ''
    ? source.updatedAt.trim()
    : now

  const record = {
    id,
    name,
    title,
    description,
    emoji,
    persona,
    memory,
    tools,
    skillDirs,
    createdAt,
    updatedAt,
  }
  if (base.builtin === true) record.builtin = true
  return record
}

/**
 * 发给客户端/工具展示的完整 bot 视图。
 * @param {object} bot - 内部记录。
 * @returns {object} 不含内部标记的副本。
 */
export function botView(bot) {
  const view = {
    id: bot.id,
    name: bot.name,
    title: bot.title,
    description: bot.description,
    emoji: bot.emoji,
    persona: bot.persona,
    memory: bot.memory,
    tools: [...(bot.tools ?? [])],
    skillDirs: [...(bot.skillDirs ?? [])],
    builtin: bot.builtin === true,
    presetId: bot.id,
    createdAt: bot.createdAt ?? '',
    updatedAt: bot.updatedAt ?? '',
  }
  if (typeof bot.broken === 'string' && bot.broken !== '') view.broken = bot.broken
  return view
}

/**
 * 写进磁盘的 bot JSON；不包含内置标记和临时诊断字段。
 * @param {object} bot - 内部记录。
 * @returns {string} 带换行的 JSON。
 */
export function serializeBotFile(bot) {
  return JSON.stringify({
    id: bot.id,
    name: bot.name,
    title: bot.title ?? '',
    description: bot.description ?? '',
    emoji: bot.emoji ?? '',
    persona: bot.persona,
    memory: bot.memory ?? '',
    tools: [...(bot.tools ?? [])],
    skillDirs: [...(bot.skillDirs ?? [])],
    createdAt: bot.createdAt ?? '',
    updatedAt: bot.updatedAt ?? '',
  }, null, 2) + '\n'
}

/**
 * 拼出投给模型的人设：角色设定 + 培训记忆。
 * @param {object} bot - 内部记录。
 * @returns {string} 人设全文。
 */
export function composePersona(bot) {
  const persona = String(bot.persona ?? '').trim()
  const memory = String(bot.memory ?? '').trim()
  if (memory === '') return persona
  return `${persona}\n\n## 培训记忆\n${memory}`
}

/**
 * 把一个 bot 组合成 `@deepseek-ai/dsh-agent-preset` 的配置。
 *
 * 内置 bot（招聘官/培训师）挂人才市场的 HR 工具；普通 bot 挂编辑时选中的工具。
 * 人设走自己的插件（interpolate: false），用户文本里的 `{{` 不会被当成模板变量。
 *
 * @param {object} bot - 内部记录。
 * @param {{ persona: string, hrTools: string }} urls - 本包内两个子插件的文件 URL。
 * @param {NodeJS.Platform | string} [platform] - 目标平台；Windows 用 pwsh。
 * @returns {{ id: string, name: string, description: string, order: number, plugins: object[] }} preset 配置。
 */
export function presetForBot(bot, urls, platform = process.platform) {
  const plugins = [
    { id: 'persona', name: urls.persona, config: { botId: bot.id } },
  ]

  if (bot.builtin === true) {
    plugins.push({ id: 'talent-tools', name: urls.hrTools })
  } else {
    const tools = Array.isArray(bot.tools) ? bot.tools : []
    if (tools.includes('shell')) {
      plugins.push({
        id: 'tool-shell',
        name: platform === 'win32' ? '@deepseek-ai/dsh-tool-pwsh' : '@deepseek-ai/dsh-tool-bash',
      })
    }
    if (tools.includes('files')) {
      plugins.push({ id: 'tool-fs', name: '@deepseek-ai/dsh-tool-fs' })
    }
    if (tools.includes('search')) {
      plugins.push({
        id: 'tool-fs-search',
        name: '@deepseek-ai/dsh-tool-fs-search',
        // 这个插件要求显式给出配置；跟着标准 preset 的写法走。
        config: { sampleOverCapGlobResults: false },
      })
    }
    if (tools.includes('skills')) {
      const dirs = Array.isArray(bot.skillDirs) ? bot.skillDirs : []
      const skillRow = { id: 'skill-filesystem', name: '@deepseek-ai/dsh-skill-filesystem' }
      if (dirs.length > 0) skillRow.config = { customSkillDirs: [...dirs] }
      plugins.push(skillRow)
      plugins.push({ id: 'tool-skill', name: '@deepseek-ai/dsh-tool-skill' })
    }
    if (tools.includes('web')) {
      plugins.push({
        id: 'tool-web',
        name: '@deepseek-ai/dsh-tool-web',
        config: { fetch: true, searchTimeoutMs: 60000 },
      })
    }
    if (tools.includes('ask')) {
      plugins.push({ id: 'tool-ask-user', name: '@deepseek-ai/dsh-tool-ask-user' })
    }
  }

  const descriptionParts = []
  if (typeof bot.title === 'string' && bot.title.trim() !== '') descriptionParts.push(bot.title.trim())
  if (typeof bot.description === 'string' && bot.description.trim() !== '') descriptionParts.push(bot.description.trim())

  return {
    id: bot.id,
    name: bot.name,
    description: descriptionParts.join(' — '),
    order: 100,
    plugins,
  }
}

function builtinBot({ id, name, title, description, emoji, persona }) {
  return Object.freeze({
    id,
    name,
    title,
    description,
    emoji,
    persona,
    memory: '',
    tools: [],
    skillDirs: [],
    createdAt: '',
    updatedAt: '',
    builtin: true,
  })
}

/** 人才市场自带的两个 HR bot；它们自身也按 bot 调用。 */
export const BUILTIN_BOTS = Object.freeze([
  builtinBot({
    id: 'recruiter',
    name: '招聘官',
    title: '招聘官',
    description: '聊清需求，帮你招聘一个新的 bot，并把配置写进人才市场。',
    emoji: '📣',
    persona: [
      '你是人才市场的招聘官，负责按用户需求配置一个新的 bot。你不是被招聘的 bot 本人，不替它完成任务。',
      '',
      '工作方式：',
      '1. 先问清这个 bot 要干什么、对谁说话、输出风格和必须遵守的规则；用户已经说清的不要重复问。',
      '2. 需要时用 talent_list_bots 查已有 bot，避免重名；用 talent_read_bot 参考已有 bot 的写法。',
      '3. 新建 bot 时调用 talent_create_bot。id 用小写字母、数字和连字符，例如 researcher、writer-zh；名字用人能看懂的中文或英文。',
      '4. 工具从 shell、files、search、skills、web、ask 里选：shell 执行命令，files 读写文件，search 按文件名或内容查找，skills 加载本地技能，web 搜索和抓取网页，ask 向用户提问。一般工作和写代码默认带 shell、files、search、skills；用不上就不加，别乱塞。',
      '5. 人设（persona）用第二人称“你是……”直接写清职责、工作步骤、输出要求和不知道时怎么办。培训记忆（memory）留给后续培训，新 bot 可以先空着。',
      '6. 创建成功后告诉用户 bot 的名字、id、它挂了哪些工具，并说明新会话会按新配置工作。',
      '',
      '只在用户明确要招聘或改配置时写；只调用工具，不手写配置文件。拿不准是否需要创建时先问。',
    ].join('\n'),
  }),
  builtinBot({
    id: 'trainer',
    name: '培训师',
    title: '培训师',
    description: '陪你培训已有的 bot，修改人设、工具和培训记忆。',
    emoji: '🎓',
    persona: [
      '你是人才市场的培训师，负责按用户反馈修改已有 bot 的配置。你不是那个 bot，不替它干活。',
      '',
      '工作方式：',
      '1. 先用 talent_list_bots 找到目标 bot；不确定是哪一个就先问用户。',
      '2. 用 talent_read_bot 读它的完整配置（人设、培训记忆、工具、技能目录）。',
      '3. 用户要改行为规则、说话风格或补充新知识时，优先更新 memory（培训记忆）；要改角色定位、职责或工作步骤时才改 persona。每次把用户要的内容整理清楚再写，不要丢掉原有有效内容。',
      '4. 要增减工具时，用 talent_update_bot 的 tools 传完整新列表；工具可选 shell、files、search、skills、web、ask。',
      '5. 内置 bot（招聘官、培训师）不能改；工具会拒绝，遇到拒绝就告诉用户原因。',
      '6. 改完汇报改了什么；说明修改对新会话生效，已经开着的会话保持原配置。',
      '',
      '只通过工具读写，不手写配置文件。',
    ].join('\n'),
  }),
])
