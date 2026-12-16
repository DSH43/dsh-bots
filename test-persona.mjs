/**
 * bot-persona 插件测试：文本每次组装时读取当前 manager，培训后即时生效。
 */

import assert from 'node:assert/strict'
import { apply } from './bot-persona.js'
import { clearTalentManager, setTalentManager } from './runtime.js'

const sections = new Map()
const ctx = {
  systemPrompt: {
    section(definition) {
      sections.set(definition.name, definition)
      return () => sections.delete(definition.name)
    },
    getSectionOrder(name) {
      return name === 'DEPLOYMENT_PERSONA_PREFIX' ? 0 : 10200
    },
  },
}

let current = '你是旧版。'
const manager = {
  personaFor(id) {
    return id === 'demo' ? current : ''
  },
}

setTalentManager(manager)
apply(ctx, { botId: 'demo' })

const prefix = sections.get('deployment:persona-prefix')
const suffix = sections.get('deployment:persona-suffix')
assert.equal(prefix.interpolate, false)
assert.equal(typeof prefix.text, 'function')
assert.equal(prefix.text({}), '你是旧版。')
assert.equal(suffix.text, '')

current = '你是新版。'
assert.equal(prefix.text({}), '你是新版。')

// manager 暂时不可用（重载中）时退回注册时的文本，不让请求丢掉人格。
clearTalentManager(manager)
assert.equal(prefix.text({}), '你是旧版。')

// 重新装回 manager 后继续读实时配置。
current = '你是改版。'
setTalentManager(manager)
assert.equal(prefix.text({}), '你是改版。')
clearTalentManager(manager)

console.log('all persona tests passed')
