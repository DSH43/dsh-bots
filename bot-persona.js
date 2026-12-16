import { currentTalentManager } from './runtime.js'

/**
 * 一个 bot 的人设插件。
 *
 * 不用 @deepseek-ai/dsh-persona 是因为它会严格解析 `{{变量}}`；用户写的人设
 * 里出现花括号会让整次请求失败。这里用 interpolate: false 原样注入。
 *
 * 人设文本每次组装提示词时从当前 manager 读取，所以培训后已经开着的聊天也
 * 能马上用上新配置。manager 暂时不可用（比如插件正在重载）时退回注册时的文本。
 */

export const name = 'talent-bot-persona'
export const inject = ['systemPrompt']

/**
 * @param {import('@deepseek-ai/cordis').Context} ctx - 预设作用域的上下文。
 * @param {{ text?: string }} config - 已经拼好的人设全文。
 */
export function apply(ctx, config) {
  const botId = config !== null && typeof config === 'object' && typeof config.botId === 'string'
    ? config.botId
    : ''
  const initialManager = currentTalentManager()
  const fallback = botId !== '' && initialManager !== undefined && initialManager !== null
    && typeof initialManager.personaFor === 'function'
    ? initialManager.personaFor(botId)
    : (config !== null && typeof config === 'object' && typeof config.text === 'string' ? config.text : '')
  const text = function () {
    if (botId === '') return fallback
    const manager = currentTalentManager()
    if (manager !== undefined && manager !== null && typeof manager.personaFor === 'function') {
      const live = manager.personaFor(botId)
      if (typeof live === 'string' && live !== '') return live
    }
    return fallback
  }
  ctx.systemPrompt.section({
    name: 'deployment:persona-prefix',
    order: ctx.systemPrompt.getSectionOrder('DEPLOYMENT_PERSONA_PREFIX'),
    text,
    interpolate: false,
  })
  // 清掉继承来的 suffix，行为跟 dsh-persona 一致，别让默认后缀混进 bot 人设。
  ctx.systemPrompt.section({
    name: 'deployment:persona-suffix',
    order: ctx.systemPrompt.getSectionOrder('DEPLOYMENT_PERSONA_SUFFIX'),
    text: '',
    interpolate: false,
  })
}
