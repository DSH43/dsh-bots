/**
 * dsh-bots（人才市场）的 Host 半边。
 *
 * 启动时读取 `~/.dsh/dsh-bots/bots/*.json`，把每个 bot 注册成同名 agent preset，
 * 并且提供市场页使用的同源 HTTP 接口。内置招聘官/培训师也在启动时注册。
 */

import { createTalentManager } from './manager.js'
import { clearTalentManager, setTalentManager } from './runtime.js'
import { DEFAULT_TOOLS, TalentError, TOOL_KEYS } from './store.js'

export const name = 'dsh-bots'
export const inject = ['webServer', 'agentPresets']

const BASE_PATH = '/plugins/dsh-bots'
const BOTS_ROUTE = BASE_PATH + '/bots'
const CREATE_ROUTE = BASE_PATH + '/bots/create'
const UPDATE_ROUTE = BASE_PATH + '/bots/update'
const CHAT_SET_ROUTE = BASE_PATH + '/chats/set'
const CHAT_FORGET_ROUTE = BASE_PATH + '/chats/forget'
const CHAT_DELETE_ROUTE = BASE_PATH + '/chats/delete'

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload)
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'Content-Length': Buffer.byteLength(body),
  })
  res.end(body)
}

function sendFailure(res, status, error, code) {
  sendJson(res, status, { ok: false, error, code })
}

function errorMessage(error) {
  return error instanceof Error ? error.message : String(error)
}

function respondError(res, error) {
  if (error instanceof TalentError) {
    sendFailure(res, 400, error.message, error.code)
    return
  }
  console.error('[dsh-bots]', error)
  sendFailure(res, 500, errorMessage(error), 'talent/internal')
}

function authorized(req) {
  if (req.headers['x-dsh-bots'] !== '1') return false
  const site = req.headers['sec-fetch-site']
  return site === undefined || site === 'same-origin' || site === 'none'
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let total = 0
    const limit = 2 * 1024 * 1024
    req.on('data', chunk => {
      const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
      total += buffer.length
      if (total > limit) {
        reject(new TalentError('请求体太大（最多 2 MB）', 'talent/body-too-large'))
        req.destroy()
        return
      }
      chunks.push(buffer)
    })
    req.on('end', () => {
      try {
        const text = Buffer.concat(chunks).toString('utf8')
        const parsed = text.trim() === '' ? {} : JSON.parse(text)
        if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
          reject(new TalentError('请求体必须是一个 JSON 对象', 'talent/body-invalid'))
          return
        }
        resolve(parsed)
      } catch {
        reject(new TalentError('请求体不是合法 JSON', 'talent/body-invalid'))
      }
    })
    req.on('error', reject)
  })
}

async function handleList(manager, req, res) {
  if (req.method !== 'GET') {
    sendFailure(res, 405, '只支持 GET', 'talent/method')
    return
  }
  sendJson(res, 200, {
    ok: true,
    bots: manager.listBots(),
    tools: TOOL_KEYS,
    defaultTools: DEFAULT_TOOLS,
    chats: manager.chats(),
    dataDir: manager.dataDir,
    errors: manager.errors(),
  })
}

async function handleCreate(manager, req, res) {
  if (req.method !== 'POST') {
    sendFailure(res, 405, '只支持 POST', 'talent/method')
    return
  }
  const body = await readJsonBody(req)
  const bot = await manager.createBot(body)
  sendJson(res, 200, { ok: true, bot })
}

async function handleUpdate(manager, req, res) {
  if (req.method !== 'POST') {
    sendFailure(res, 405, '只支持 POST', 'talent/method')
    return
  }
  const body = await readJsonBody(req)
  const bot = await manager.updateBot(body)
  sendJson(res, 200, { ok: true, bot })
}

async function handleChatSet(manager, req, res) {
  if (req.method !== 'POST') {
    sendFailure(res, 405, '只支持 POST', 'talent/method')
    return
  }
  const body = await readJsonBody(req)
  const saved = manager.setChat(body.botId, body.sessionId)
  sendJson(res, 200, { ok: true, ...saved })
}

async function handleChatForget(manager, req, res) {
  if (req.method !== 'POST') {
    sendFailure(res, 405, '只支持 POST', 'talent/method')
    return
  }
  const body = await readJsonBody(req)
  const removed = manager.forgetChat(body.botId, body.sessionId)
  sendJson(res, 200, { ok: true, ...removed })
}

async function handleChatDelete(ctx, manager, req, res) {
  if (req.method !== 'POST') {
    sendFailure(res, 405, '只支持 POST', 'talent/method')
    return
  }
  const body = await readJsonBody(req)
  const botId = typeof body.botId === 'string' ? body.botId.trim() : ''
  const sessionId = typeof body.sessionId === 'string' ? body.sessionId.trim() : ''
  if (botId === '' || manager.getBot(botId) === null) {
    throw new TalentError(`bot 不存在：${body.botId}`, 'talent/not-found')
  }
  if (sessionId === '') throw new TalentError('sessionId 不能为空', 'talent/session-invalid')
  if (!manager.hasChat(botId, sessionId)) {
    throw new TalentError('这条聊天不在这个 bot 的列表里', 'talent/chat-not-found')
  }
  const purge = ctx.get('sessionPurge')
  if (purge === undefined || purge === null || typeof purge.purge !== 'function') {
    throw new TalentError('删除聊天需要 dsh-session-kit 插件', 'talent/purge-unavailable')
  }
  try {
    await purge.purge(sessionId)
  } catch (error) {
    if (error && error.code === 'session/invalid-id') {
      throw new TalentError('会话 id 不合法', 'talent/session-invalid')
    }
    if (error && error.code === 'session/live') {
      throw new TalentError('这条会话还在运行，暂时删不掉', 'talent/session-live')
    }
    if (error && error.code === 'session/not-found') {
      // 磁盘上已经没有了，继续清掉映射。
    } else {
      throw error
    }
  }
  const removed = manager.forgetChat(botId, sessionId)
  sendJson(res, 200, { ok: true, ...removed })
}

/**
 * @param {import('@deepseek-ai/cordis').Context} ctx - Host 上下文。
 * @param {unknown} config - loader 传入的配置；支持 `dataDir`（绝对路径）。
 */
export async function apply(ctx, config) {
  const manager = createTalentManager(ctx, config, {
    personaUrl: new URL('./bot-persona.js', import.meta.url).href,
    hrToolsUrl: new URL('./hr-tools.js', import.meta.url).href,
    platform: process.platform,
  })

  // 招聘官/培训师工具插件通过 runtime.js 取 manager；先放进去再注册 preset。
  setTalentManager(manager)
  // 注销顺序跟着 effect 反着走：先停 manager（注销全部 preset），再清共享入口。
  ctx.effect(() => async () => {
    try {
      await manager.stop()
    } finally {
      clearTalentManager(manager)
    }
  }, 'dsh-bots: presets')

  await manager.start()

  const webServer = ctx.get('webServer')
  if (webServer === undefined) {
    console.warn('[dsh-bots] webServer 服务不可用，跳过 HTTP 路由')
    return
  }

  const routes = [
    [BOTS_ROUTE, (req, res) => handleList(manager, req, res)],
    [CREATE_ROUTE, (req, res) => handleCreate(manager, req, res)],
    [UPDATE_ROUTE, (req, res) => handleUpdate(manager, req, res)],
    [CHAT_SET_ROUTE, (req, res) => handleChatSet(manager, req, res)],
    [CHAT_FORGET_ROUTE, (req, res) => handleChatForget(manager, req, res)],
    [CHAT_DELETE_ROUTE, (req, res) => handleChatDelete(ctx, manager, req, res)],
  ]

  for (const [path, handler] of routes) {
    ctx.effect(() => webServer.register({
      kind: 'exact',
      path,
      handler: (req, res) => {
        if (!authorized(req)) {
          sendFailure(res, 403, 'forbidden', 'talent/forbidden')
          return
        }
        Promise.resolve()
          .then(() => handler(req, res))
          .catch(error => respondError(res, error))
      },
    }), 'dsh-bots: route ' + path)
  }
}
