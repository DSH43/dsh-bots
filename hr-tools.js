/**
 * 只挂在内置招聘官/培训师上的工具插件。
 *
 * 工具直接调用 Host 的 talent 服务，跟市场页的表单走同一套校验和落盘逻辑。
 */

import { TOOL_KEYS } from './store.js'
import { currentTalentManager } from './runtime.js'

export const name = 'talent-hr-tools'
export const inject = ['tools']

const TEXT_OUTPUT = {
  schema: { type: 'string' },
  render(_args, value) {
    return [{ type: 'text', text: typeof value === 'string' ? value : JSON.stringify(value) }]
  },
}

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function stringArg(args, key, required = false) {
  const value = args[key]
  if (value === undefined || value === null) {
    if (required) throw new Error(`缺少参数 ${key}`)
    return undefined
  }
  if (typeof value !== 'string') throw new Error(`参数 ${key} 必须是文本`)
  if (required && value.trim() === '') throw new Error(`参数 ${key} 不能为空`)
  return value
}

function stringListArg(args, key) {
  const value = args[key]
  if (value === undefined || value === null) return undefined
  if (!Array.isArray(value) || value.some(item => typeof item !== 'string')) {
    throw new Error(`参数 ${key} 必须是字符串列表`)
  }
  return value
}

function payloadFromArgs(args, create) {
  if (!isObject(args)) throw new Error('参数必须是一个对象')
  const payload = {}
  for (const key of ['id', 'name', 'title', 'description', 'emoji', 'persona', 'memory']) {
    const value = stringArg(args, key, key === 'id')
    if (value !== undefined) payload[key] = value
  }
  for (const key of ['tools', 'skillDirs']) {
    const value = stringListArg(args, key)
    if (value !== undefined) payload[key] = value
  }
  if (!create) {
    const changed = Object.keys(payload).filter(key => key !== 'id')
    if (changed.length === 0) throw new Error('没有要修改的字段')
  }
  return payload
}

const FIELDS = {
  name: { type: 'string', description: '名字，例如 研究员、文案助手。' },
  title: { type: 'string', description: '角色短标签，显示在市场卡片上；可空。' },
  description: { type: 'string', description: '一句话简介，写清它能做什么；可空。' },
  emoji: { type: 'string', description: '一个 emoji 作为头像；可空。' },
  persona: { type: 'string', description: '第二人称的完整人设：职责、工作步骤、输出要求、边界。' },
  memory: { type: 'string', description: '培训记忆：后续培训积累的规则、偏好和背景；可空。' },
  tools: {
    type: 'array',
    items: { type: 'string', enum: [...TOOL_KEYS] },
    description: `完整工具列表，可选：${TOOL_KEYS.join('、')}。`,
  },
  skillDirs: {
    type: 'array',
    items: { type: 'string' },
    description: '额外技能根目录的绝对路径列表；可空。',
  },
}

export function apply(ctx) {
  function talent() {
    const manager = currentTalentManager()
    if (manager === undefined || manager === null) throw new Error('人才市场服务不可用')
    return manager
  }
  // 注册前先确认 Host 插件已经把 manager 放好。
  talent()

  ctx.tools.register({
    name: 'talent_list_bots',
    description: '列出人才市场里的 bot 摘要：id、名字、角色、简介、工具、是否内置。找目标 bot 时先调用它。',
    parameters: { type: 'object', properties: {}, additionalProperties: false },
    output: TEXT_OUTPUT,
    host: 'independent',
    async execute() {
      const bots = talent().listBots().map(bot => ({
        id: bot.id,
        name: bot.name,
        title: bot.title,
        description: bot.description,
        emoji: bot.emoji,
        tools: bot.tools,
        builtin: bot.builtin,
        presetId: bot.presetId,
        ...(bot.broken ? { broken: bot.broken } : {}),
      }))
      return JSON.stringify(bots, null, 2)
    },
  })

  ctx.tools.register({
    name: 'talent_read_bot',
    description: '读取一个 bot 的完整配置：人设、培训记忆、工具、技能目录和内置标记。',
    parameters: {
      type: 'object',
      properties: { id: { type: 'string', description: 'bot 的 id。' } },
      required: ['id'],
      additionalProperties: false,
    },
    output: TEXT_OUTPUT,
    host: 'independent',
    async execute(args) {
      if (!isObject(args)) throw new Error('参数必须是一个对象')
      const id = stringArg(args, 'id', true).trim()
      const bot = talent().getBot(id)
      if (bot === null) throw new Error(`bot 不存在：${id}`)
      return JSON.stringify(bot, null, 2)
    },
  })

  ctx.tools.register({
    name: 'talent_create_bot',
    description: '在人才市场招聘一个新 bot：写入配置并立刻注册成可调用的 preset。id 同时是 preset id，只能用一个小写字母开头的字母/数字/连字符组合；不能用 standard、chat、ptc、minimal、cordis、recruiter、trainer。新 bot 默认带 shell、files、search、skills 工具，可用 tools 参数覆盖。',
    parameters: {
      type: 'object',
      properties: {
        id: { type: 'string', description: 'bot id，也是 preset id，例如 researcher、writer-zh。' },
        ...FIELDS,
      },
      required: ['id', 'name', 'persona'],
      additionalProperties: false,
    },
    output: TEXT_OUTPUT,
    host: 'independent',
    async execute(args) {
      const bot = await talent().createBot(payloadFromArgs(args, true))
      return JSON.stringify(bot, null, 2)
    },
  })

  ctx.tools.register({
    name: 'talent_update_bot',
    description: '修改一个已有 bot 的配置：可以改名字、角色、简介、头像、人设、培训记忆、工具列表和技能目录。只传要改的字段，工具列表要传完整新列表。修改对新会话生效；内置 bot 不能改。',
    parameters: {
      type: 'object',
      properties: {
        id: { type: 'string', description: '要修改的 bot id。' },
        ...FIELDS,
      },
      required: ['id'],
      additionalProperties: false,
    },
    output: TEXT_OUTPUT,
    host: 'independent',
    async execute(args) {
      const bot = await talent().updateBot(payloadFromArgs(args, false))
      return JSON.stringify(bot, null, 2)
    },
  })
}
