/**
 * dsh-bots 客户端模块：人才市场 + Talents 对话列表 + 多列工作台。
 *
 * 侧栏标题下拉在 Workspaces / Talents 之间切换；市场页列出所有 bot，能招聘、
 * 培训、直接对话；工作台在主区域横向排多个独立 bot 聊天，每列各自保留
 * SessionReference，共用同一套 conversation.content。
 */
window.__ModuleLoader__.load({
  id: 'dsh-bots',
  factory: function (require) {
    var React = require('react')
    var h = React.createElement
    var useState = React.useState
    var useEffect = React.useEffect
    var useRef = React.useRef

    var NS = 'talent'
    var BASE = '/plugins/dsh-bots'
    var MARKET_PANEL = 'dsh-bots-market'
    var WORKBENCH_PANEL = 'dsh-bots-workbench'
    var COLUMNS_KEY = 'dsh-bots.workbench.v1'
    var WORKSPACE_KEY = 'dsh-bots.workspace'
    var CURRENT_SESSION_KEY = 'dsh.sessions.current'
    var TALENTS_MODE_KEY = 'dsh-bots:talents-mode'
    var BOTS_CHANGED_EVENT = 'dsh-bots:chats-changed'
    var DEFAULT_TOOLS_FALLBACK = ['shell', 'files', 'search', 'skills']
    var BOT_SESSION_PENDING = {}

    var STRINGS = {
      zh: {
        'panel.market': '人才市场',
        'panel.workbench': '工作台',
        'market.title': '人才市场',
        'market.subtitle': '招聘、培训 bot，点「对话」直接和它聊天；多个 bot 也可以在工作台并排聊。',
        'market.recruit': '招聘',
        'market.workbench': '工作台',
        'market.loading': '加载中…',
        'market.loadFailed': '加载失败：{message}',
        'market.retry': '重试',
        'market.empty': '人才市场还没有 bot；点「招聘」招第一个。',
        'market.loadErrors': '启动时有部分配置没加载成功：{message}',
        'market.refreshFailed': '刷新失败：{message}',
        'market.dataDir': '配置目录：{path}',
        'badge.builtin': '内置',
        'card.broken': '预设激活失败：{message}',
        'card.chat': '对话',
        'card.train': '培训',
        'card.hrTools': '人才市场工具',
        'card.noTools': '没有挂工具',
        'workbench.title': '工作台',
        'workbench.workspace': '工作区',
        'workbench.noWorkspace': '没有可用工作区',
        'workbench.addColumn': '加一列',
        'workbench.emptyTitle': '工作台还是空的',
        'workbench.emptyHint': '点右上角「加一列」，选一个 bot 把它的对话开成一列；每列都是和这个 bot 的聊天，可以同时聊。',
        'workbench.untitled': '新会话',
        'workbench.open': '打开',
        'workbench.openHint': '把这一列作为独立会话打开',
        'workbench.remove': '移除',
        'workbench.removeHint': '从工作台移除这一列；会话还留在侧栏',
        'workbench.columnError': '这条会话打不开：{message}',
        'workbench.loading': '正在打开会话…',
        'workbench.unavailable': '当前 DSH 版本没有提供多列会话需要的插槽。',
        'workbench.loadFailed': '读取 bot 列表失败：{message}',
        'status.working': '工作中',
        'status.waiting': '等你处理',
        'status.approval': '需要授权',
        'status.review': '待确认计划',
        'status.question': '待回答',
        'status.idle': '空闲',
        'dialog.close': '关闭',
        'dialog.recruitTitle': '招聘新 bot',
        'dialog.trainTitle': '培训 {name}',
        'dialog.addColumnTitle': '加一列',
        'field.name': '名字',
        'field.nameHint': '给人看的名字。',
        'field.id': 'ID',
        'field.idHint': '小写字母、数字、连字符；创建后不能改。也是会话用的 preset 名。',
        'field.idAutoHint': '小写字母、数字、连字符；默认随机生成，可以改成好记的；创建后不能改。',
        'field.title': '角色',
        'field.titleHint': '卡片上的短标签，例如 研究员、文案助手。',
        'field.emoji': '头像',
        'field.emojiHint': '一个 emoji，可空。',
        'field.description': '简介',
        'field.descriptionHint': '一句话说清它能做什么。',
        'field.persona': '人设',
        'field.personaHint': '第二人称写清职责、工作步骤、输出要求和边界。',
        'field.memory': '培训记忆',
        'field.memoryHint': '培训积累的规则、偏好和背景，接在人设后面注入。',
        'field.tools': '工具',
        'field.toolsHint': '默认带 shell、files、search、skills；用不上就别勾。',
        'field.skillDirs': '额外技能目录',
        'field.skillDirsHint': '每行一个绝对路径；只有勾了 skills 才生效。',
        'form.nameRequired': '名字不能为空。',
        'form.personaRequired': '人设不能为空。',
        'form.save': '保存',
        'form.saveBusy': '保存中…',
        'form.create': '招聘',
        'form.createBusy': '招聘中…',
        'form.cancel': '取消',
        'form.effectHint': '人设和培训记忆立刻生效；工具和技能目录的改动从下个新对话开始生效。',
        'form.saveFailed': '保存失败：{message}',
        'start.bot': 'bot',
        'start.noBot': '还没有可用的 bot，先去市场招聘一个。',
        'start.noWorkspace': '没有可用工作区，先在侧栏添加一个工作区。',
        'tool.shell': '终端',
        'tool.files': '文件',
        'tool.search': '搜索',
        'tool.skills': '技能',
        'tool.web': '联网',
        'tool.ask': '提问',
        'tool.desc.shell': '执行命令',
        'tool.desc.files': '读写文件',
        'tool.desc.search': '按文件名和内容查找',
        'tool.desc.skills': '加载本地技能',
        'tool.desc.web': '搜索和抓取网页',
        'tool.desc.ask': '需要时向用户提问',
        'market.chatFailed': '打开对话失败：{message}',
        'dialog.addColumnHint': '选一个 bot，把它的对话开成一列；点开这一列就能直接聊。',
        'dialog.add': '添加',
        'dialog.addBusy': '添加中…',
        'dialog.addFailed': '加列失败：{message}',
        'talents.toggle': '人才',
        'talents.toggleHint': '在「工作区」和「人才」对话列表之间切换',
        'talents.workspaces': '工作区',
        'talents.switchView': '切换侧栏视图',
        'talents.title': '人才',
        'talents.manage': '招聘 / 培训 bot',
        'talents.loading': '正在加载 bot…',
        'talents.empty': '还没有 bot。去人才市场招聘一个。',
        'talents.noChat': '还没有对话',
        'talents.opening': '正在打开…',
        'talents.untitled': '未命名对话',
        'talents.newChat': '新对话',
        'talents.newChatHint': '和这个 bot 开一个新对话；旧对话还留在列表里。',
        'talents.deleteChat': '删除对话',
        'talents.deleteTitle': '删除这条对话？',
        'talents.deleteBody': '“{title}”的聊天记录会永久删除，不能恢复。{bot} 的其他对话不受影响。',
        'talents.deleteConfirm': '删除',
        'talents.deleteBusy': '删除中…',
        'talents.deleteUnavailable': '删除对话需要 dsh-session-kit 插件。',
        'talents.deleteLive': '这条对话还在运行，暂时删不掉。',
        'talents.deleteMissing': '这条对话已经不在列表里。',
      },
      en: {
        'panel.market': 'Talent market',
        'panel.workbench': 'Workbench',
        'market.title': 'Talent market',
        'market.subtitle': 'Recruit and train bots, then click Chat to talk with one. The workbench lets several bots chat side by side.',
        'market.recruit': 'Recruit',
        'market.workbench': 'Workbench',
        'market.loading': 'Loading…',
        'market.loadFailed': 'Could not load: {message}',
        'market.retry': 'Retry',
        'market.empty': 'No bots yet. Click Recruit to hire the first one.',
        'market.loadErrors': 'Some files failed to load at startup: {message}',
        'market.refreshFailed': 'Refresh failed: {message}',
        'market.dataDir': 'Config directory: {path}',
        'badge.builtin': 'Built-in',
        'card.broken': 'Preset failed to activate: {message}',
        'card.chat': 'Chat',
        'card.train': 'Train',
        'card.hrTools': 'Talent market tools',
        'card.noTools': 'No tools',
        'workbench.title': 'Workbench',
        'workbench.workspace': 'Workspace',
        'workbench.noWorkspace': 'No workspace available',
        'workbench.addColumn': 'Add column',
        'workbench.emptyTitle': 'The workbench is empty',
        'workbench.emptyHint': 'Click Add column and pick a bot to open its chat in a column. Each column is a chat with that bot, and several can run at once.',
        'workbench.untitled': 'New session',
        'workbench.open': 'Open',
        'workbench.openHint': 'Open this column as a full session',
        'workbench.remove': 'Remove',
        'workbench.removeHint': 'Remove this column from the workbench; the session stays in the sidebar',
        'workbench.columnError': 'Could not open this session: {message}',
        'workbench.loading': 'Opening session…',
        'workbench.unavailable': 'This DSH version does not provide the conversation slot needed for columns.',
        'workbench.loadFailed': 'Could not load bots: {message}',
        'status.working': 'Working',
        'status.waiting': 'Needs you',
        'status.approval': 'Approval',
        'status.review': 'Plan review',
        'status.question': 'Question',
        'status.idle': 'Idle',
        'dialog.close': 'Close',
        'dialog.recruitTitle': 'Recruit a bot',
        'dialog.trainTitle': 'Train {name}',
        'dialog.addColumnTitle': 'Add a column',
        'field.name': 'Name',
        'field.nameHint': 'A name people will recognize.',
        'field.id': 'ID',
        'field.idHint': 'Lowercase letters, digits, and hyphens; cannot change after creation. Also the preset name used by sessions.',
        'field.idAutoHint': 'Lowercase letters, digits, and hyphens. A random one is filled in; change it to something memorable. Cannot change after creation.',
        'field.title': 'Role',
        'field.titleHint': 'Short label on the card, such as Researcher or Copywriter.',
        'field.emoji': 'Avatar',
        'field.emojiHint': 'One emoji, optional.',
        'field.description': 'Summary',
        'field.descriptionHint': 'One sentence on what it can do.',
        'field.persona': 'Persona',
        'field.personaHint': 'Second-person instructions: responsibilities, workflow, output rules, and limits.',
        'field.memory': 'Training memory',
        'field.memoryHint': 'Rules, preferences, and background from training. Appended after the persona.',
        'field.tools': 'Tools',
        'field.toolsHint': 'Defaults to shell, files, search, and skills; uncheck what it does not need.',
        'field.skillDirs': 'Extra skill directories',
        'field.skillDirsHint': 'One absolute path per line; only used when skills is checked.',
        'form.nameRequired': 'Name is required.',
        'form.personaRequired': 'Persona is required.',
        'form.save': 'Save',
        'form.saveBusy': 'Saving…',
        'form.create': 'Recruit',
        'form.createBusy': 'Recruiting…',
        'form.cancel': 'Cancel',
        'form.effectHint': 'Persona and training memory apply immediately; tool and skill directory changes apply to new chats.',
        'form.saveFailed': 'Save failed: {message}',
        'start.bot': 'Bot',
        'start.noBot': 'No usable bot yet. Recruit one in the market first.',
        'start.noWorkspace': 'No workspace available. Add a workspace in the sidebar first.',
        'tool.shell': 'Shell',
        'tool.files': 'Files',
        'tool.search': 'Search',
        'tool.skills': 'Skills',
        'tool.web': 'Web',
        'tool.ask': 'Ask',
        'tool.desc.shell': 'Run commands',
        'tool.desc.files': 'Read and write files',
        'tool.desc.search': 'Find files by name or content',
        'tool.desc.skills': 'Load local skills',
        'tool.desc.web': 'Search and fetch web pages',
        'tool.desc.ask': 'Ask the user when needed',
        'market.chatFailed': 'Could not open the chat: {message}',
        'dialog.addColumnHint': 'Pick a bot and open its chat as a column. You can talk to it right there.',
        'dialog.add': 'Add',
        'dialog.addBusy': 'Adding…',
        'dialog.addFailed': 'Could not add the column: {message}',
        'talents.toggle': 'Talents',
        'talents.toggleHint': 'Switch the sidebar between Workspaces and Talents',
        'talents.workspaces': 'Workspaces',
        'talents.switchView': 'Switch sidebar view',
        'talents.title': 'Talents',
        'talents.manage': 'Recruit or train bots',
        'talents.loading': 'Loading bots…',
        'talents.empty': 'No bots yet. Recruit one in the talent market.',
        'talents.noChat': 'No conversation yet',
        'talents.opening': 'Opening…',
        'talents.untitled': 'Untitled chat',
        'talents.newChat': 'New chat',
        'talents.newChatHint': 'Start a new chat with this bot; older chats stay in the list.',
        'talents.deleteChat': 'Delete chat',
        'talents.deleteTitle': 'Delete this chat?',
        'talents.deleteBody': 'The chat “{title}” will be permanently deleted. This cannot be undone. Other chats with {bot} are not affected.',
        'talents.deleteConfirm': 'Delete',
        'talents.deleteBusy': 'Deleting…',
        'talents.deleteUnavailable': 'Deleting chats requires the dsh-session-kit plugin.',
        'talents.deleteLive': 'This chat is still running and cannot be deleted right now.',
        'talents.deleteMissing': 'This chat is no longer in the list.',
      },
    }

    function fallbackT(key, params) {
      var lang = typeof document !== 'undefined' && String(document.documentElement.lang || '').toLowerCase().indexOf('zh') === 0 ? 'zh' : 'en'
      var dict = STRINGS[lang] || STRINGS.en
      var template = dict[key] !== undefined ? dict[key] : STRINGS.en[key]
      if (typeof template !== 'string') return key
      if (params === undefined) return template
      return template.replace(/\{(\w+)\}/g, function (_, name) {
        return params[name] !== undefined ? String(params[name]) : ''
      })
    }

    function messageOf(error) {
      return error && typeof error.message === 'string' && error.message !== '' ? error.message : String(error)
    }

    function toolLabel(t, key) {
      var value = t('tool.' + key)
      return value && value !== 'tool.' + key ? value : key
    }

    function toolDesc(t, key) {
      var value = t('tool.desc.' + key)
      return value && value !== 'tool.desc.' + key ? value : ''
    }

    function avatarText(bot) {
      var emoji = bot && typeof bot.emoji === 'string' ? bot.emoji.trim() : ''
      if (emoji !== '') return emoji
      var name = bot && typeof bot.name === 'string' ? bot.name.trim() : ''
      return name !== '' ? name.slice(0, 1) : '?'
    }

    function readLocal(key) {
      try {
        return typeof localStorage === 'undefined' ? null : localStorage.getItem(key)
      } catch (error) {
        return null
      }
    }

    function writeLocal(key, value) {
      try {
        if (typeof localStorage !== 'undefined') localStorage.setItem(key, value)
      } catch (error) {
        // 隐私模式或超配额：界面状态退化成不持久化。
      }
    }

    // ── 同源 HTTP ──────────────────────────────────────────────────────────

    function requestJson(path, options) {
      var init = options || {}
      var headers = { 'Content-Type': 'application/json', 'X-DSH-Bots': '1' }
      var request = {
        method: init.method || 'GET',
        headers: headers,
      }
      if (init.body !== undefined) request.body = JSON.stringify(init.body)
      return fetch(BASE + path, request).then(function (response) {
        return response.json().catch(function () { return {} }).then(function (payload) {
          if (!response.ok || payload.ok === false) {
            var error = new Error(payload.error || ('HTTP ' + response.status))
            error.code = payload.code
            throw error
          }
          return payload
        })
      })
    }

    function createBotRequest(payload) {
      return requestJson('/bots/create', { method: 'POST', body: payload })
    }

    function updateBotRequest(payload) {
      return requestJson('/bots/update', { method: 'POST', body: payload })
    }

    function setBotChatRequest(botId, sessionId) {
      return requestJson('/chats/set', { method: 'POST', body: { botId: botId, sessionId: sessionId } })
    }

    function deleteBotChatRequest(botId, sessionId) {
      return requestJson('/chats/delete', { method: 'POST', body: { botId: botId, sessionId: sessionId } })
    }

    function forgetBotChatRequest(botId, sessionId) {
      return requestJson('/chats/forget', { method: 'POST', body: { botId: botId, sessionId: sessionId } })
    }

    function fetchBots() {
      return requestJson('/bots')
    }

    // ── 全局小状态：bot 缓存、工作台列、提示条 ──────────────────────────────

    var BOTS_CACHE = null

    function notifyBotsChanged() {
      if (typeof window === 'undefined' || typeof window.dispatchEvent !== 'function') return
      if (typeof CustomEvent !== 'function') return
      try {
        window.dispatchEvent(new CustomEvent(BOTS_CHANGED_EVENT))
      } catch (error) {
        // 页面已经卸载时忽略
      }
    }

    function mappedChatIds(value) {
      var raw = Array.isArray(value) ? value : typeof value === 'string' ? [value] : []
      var ids = []
      for (var i = 0; i < raw.length; i++) {
        var item = raw[i]
        if (typeof item !== 'string') continue
        var id = item.trim()
        if (id === '' || ids.indexOf(id) !== -1) continue
        ids.push(id)
      }
      return ids
    }

    function useBots(pollMs) {
      var state = useState(function () {
        return BOTS_CACHE || {
          status: 'loading',
          bots: [],
          toolKeys: [],
          defaultTools: DEFAULT_TOOLS_FALLBACK.slice(),
          chats: {},
          dataDir: '',
          errors: [],
          error: '',
        }
      })
      var data = state[0]
      var setData = state[1]
      var alive = useRef(true)
      var hadCache = useRef(BOTS_CACHE !== null)

      function refresh(showLoading) {
        if (showLoading) {
          setData(function (previous) {
            return Object.assign({}, previous, { status: 'loading', error: '' })
          })
        }
        return fetchBots().then(function (payload) {
          var next = {
            status: 'ready',
            bots: Array.isArray(payload.bots) ? payload.bots : [],
            toolKeys: Array.isArray(payload.tools) ? payload.tools : [],
            defaultTools: Array.isArray(payload.defaultTools) ? payload.defaultTools : DEFAULT_TOOLS_FALLBACK.slice(),
            chats: payload.chats && typeof payload.chats === 'object' && !Array.isArray(payload.chats) ? payload.chats : {},
            dataDir: typeof payload.dataDir === 'string' ? payload.dataDir : '',
            errors: Array.isArray(payload.errors) ? payload.errors : [],
            error: '',
          }
          BOTS_CACHE = next
          if (alive.current) setData(next)
          return next
        }, function (error) {
          if (alive.current) {
            setData(function (previous) {
              var next = Object.assign({}, previous, { error: messageOf(error) })
              if (previous.bots.length === 0) next.status = 'error'
              return next
            })
          }
          throw error
        })
      }

      useEffect(function () {
        alive.current = true
        var showLoading = !hadCache.current
        refresh(showLoading).catch(function () {})
        var timer = null
        var onChatsChanged = function () {
          refresh(false).catch(function () {})
        }
        if (pollMs > 0 && typeof setInterval === 'function') {
          timer = setInterval(function () {
            if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return
            refresh(false).catch(function () {})
          }, pollMs)
        }
        if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
          window.addEventListener(BOTS_CHANGED_EVENT, onChatsChanged)
        }
        return function () {
          alive.current = false
          if (timer !== null) clearInterval(timer)
          if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
            window.removeEventListener(BOTS_CHANGED_EVENT, onChatsChanged)
          }
        }
      }, [])

      return { data: data, refresh: refresh }
    }

    var COLUMN_STATE = null
    var COLUMN_LISTENERS = new Set()

    function readColumns() {
      var raw = readLocal(COLUMNS_KEY)
      if (raw === null || raw === '') return []
      try {
        var parsed = JSON.parse(raw)
        if (!Array.isArray(parsed)) return []
        var result = []
        for (var i = 0; i < parsed.length; i++) {
          var item = parsed[i]
          if (item === null || typeof item !== 'object') continue
          if (typeof item.sessionId !== 'string' || item.sessionId === '') continue
          var duplicate = result.some(function (existing) { return existing.sessionId === item.sessionId })
          if (duplicate) continue
          result.push({
            sessionId: item.sessionId,
            botId: typeof item.botId === 'string' ? item.botId : '',
          })
        }
        return result
      } catch (error) {
        return []
      }
    }

    function columnsSnapshot() {
      if (COLUMN_STATE === null) COLUMN_STATE = readColumns()
      return COLUMN_STATE
    }

    function notifyColumns() {
      COLUMN_LISTENERS.forEach(function (listener) {
        try {
          listener()
        } catch (error) {
          console.warn('[dsh-bots] column listener failed', error)
        }
      })
    }

    function saveColumns(next) {
      COLUMN_STATE = next
      writeLocal(COLUMNS_KEY, JSON.stringify(next))
      notifyColumns()
    }

    function addColumn(column) {
      var current = columnsSnapshot()
      if (current.some(function (item) { return item.sessionId === column.sessionId })) return current
      var next = current.concat([{
        sessionId: column.sessionId,
        botId: typeof column.botId === 'string' ? column.botId : '',
      }])
      saveColumns(next)
      return next
    }

    function removeColumn(sessionId) {
      var next = columnsSnapshot().filter(function (item) { return item.sessionId !== sessionId })
      saveColumns(next)
      return next
    }

    function subscribeColumns(listener) {
      COLUMN_LISTENERS.add(listener)
      return function () { COLUMN_LISTENERS.delete(listener) }
    }

    function useColumns() {
      var state = useState(columnsSnapshot())
      var set = state[1]
      useEffect(function () {
        return subscribeColumns(function () { set(columnsSnapshot()) })
      }, [])
      return state[0]
    }

    // ── Talents 侧栏模式 ────────────────────────────────────────────────────

    var TALENTS_STATE = { mode: false, headerMenu: false }
    var TALENTS_LISTENERS = new Set()
    var TALENTS_MOUNT = { on: null, off: null }
    var TALENTS_VIEW_MENU = null

    function talentsNotify() {
      TALENTS_LISTENERS.forEach(function (listener) {
        try {
          listener()
        } catch (error) {
          console.warn('[dsh-bots] talents listener failed', error)
        }
      })
    }

    function talentsSet(patch) {
      var next = Object.assign({}, TALENTS_STATE, patch)
      if (next.mode === TALENTS_STATE.mode && next.headerMenu === TALENTS_STATE.headerMenu) return
      TALENTS_STATE = next
      talentsNotify()
    }

    function talentsHeaderMenuSet(on) {
      talentsSet({ headerMenu: Boolean(on) })
    }

    function talentsModeSet(on) {
      var next = Boolean(on)
      if (TALENTS_STATE.mode === next) return
      try {
        if (next) {
          if (typeof TALENTS_MOUNT.on === 'function' && TALENTS_MOUNT.on() === false) return
        } else if (typeof TALENTS_MOUNT.off === 'function') {
          TALENTS_MOUNT.off()
        }
      } catch (error) {
        console.warn('[dsh-bots] talents mode mount failed', error)
        return
      }
      TALENTS_STATE = Object.assign({}, TALENTS_STATE, { mode: next })
      writeLocal(TALENTS_MODE_KEY, next ? '1' : '0')
      talentsNotify()
    }

    function useTalentsState() {
      var state = useState(TALENTS_STATE)
      var set = state[1]
      useEffect(function () {
        var listener = function () { set(TALENTS_STATE) }
        TALENTS_LISTENERS.add(listener)
        listener()
        return function () { TALENTS_LISTENERS.delete(listener) }
      }, [])
      return state[0]
    }

    function talentsViewMenuClose() {
      if (TALENTS_VIEW_MENU === null) return
      TALENTS_VIEW_MENU.close()
    }

    /**
     * 侧栏分区标题的视图菜单。标题所在分区会裁剪溢出，菜单只能按按钮位置挂到
     * body 上；点外面、滚动、Esc 都收起。
     */
    function talentsViewMenuOpen(anchor, t, onPick) {
      if (TALENTS_VIEW_MENU !== null && TALENTS_VIEW_MENU.anchor === anchor) {
        talentsViewMenuClose()
        return
      }
      talentsViewMenuClose()
      var current = TALENTS_STATE.mode
      var rect = anchor.getBoundingClientRect()
      var width = 150
      var menu = document.createElement('div')
      menu.className = 'dt-mode-menu'
      menu.setAttribute('role', 'menu')
      menu.style.minWidth = width + 'px'
      menu.style.left = Math.max(8, Math.min(rect.left, window.innerWidth - width - 8)) + 'px'
      menu.style.top = (rect.bottom + 4) + 'px'
      var closed = false
      var menuEntry = null
      function close() {
        if (closed) return
        closed = true
        if (TALENTS_VIEW_MENU === menuEntry) TALENTS_VIEW_MENU = null
        window.removeEventListener('keydown', onKey, true)
        window.removeEventListener('pointerdown', onOutside, true)
        window.removeEventListener('resize', close)
        window.removeEventListener('scroll', close, true)
        if (menu.parentNode) menu.parentNode.removeChild(menu)
      }
      function onKey(event) {
        if (event.key !== 'Escape') return
        if (typeof event.preventDefault === 'function') event.preventDefault()
        close()
        try { anchor.focus() } catch (error) { /* 锚点已经不在 */ }
      }
      function onOutside(event) {
        if (menu.contains(event.target)) return
        if (anchor.contains && anchor.contains(event.target)) return
        close()
      }
      var options = [
        { mode: false, label: t('talents.workspaces') },
        { mode: true, label: t('talents.title') },
      ]
      options.forEach(function (option) {
        var item = document.createElement('button')
        item.type = 'button'
        item.className = 'dt-mode-item' + (option.mode === current ? ' is-active' : '')
        item.setAttribute('role', 'menuitemradio')
        item.setAttribute('aria-checked', option.mode === current ? 'true' : 'false')
        var label = document.createElement('span')
        label.textContent = option.label
        item.appendChild(label)
        if (option.mode === current) {
          var check = document.createElement('span')
          check.className = 'dt-mode-check'
          check.textContent = '✓'
          item.appendChild(check)
        }
        item.addEventListener('click', function () {
          close()
          onPick(option.mode)
        })
        menu.appendChild(item)
      })
      document.body.appendChild(menu)
      window.addEventListener('keydown', onKey, true)
      window.addEventListener('pointerdown', onOutside, true)
      window.addEventListener('resize', close)
      window.addEventListener('scroll', close, true)
      menuEntry = { anchor: anchor, close: close }
      TALENTS_VIEW_MENU = menuEntry
    }

    function shortTime(value) {
      var date = new Date(value)
      if (isNaN(date.getTime())) return ''
      var pad = function (n) { return n < 10 ? '0' + n : String(n) }
      var now = new Date()
      var time = pad(date.getHours()) + ':' + pad(date.getMinutes())
      if (date.getFullYear() !== now.getFullYear()) {
        return date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate())
      }
      if (date.getMonth() !== now.getMonth() || date.getDate() !== now.getDate()) {
        return pad(date.getMonth() + 1) + '-' + pad(date.getDate())
      }
      return time
    }

    function actionErrorText(t, error) {
      if (error && error.code === 'talent/no-workspace') return t('start.noWorkspace')
      if (error && error.code === 'talent/purge-unavailable') return t('talents.deleteUnavailable')
      if (error && error.code === 'talent/session-live') return t('talents.deleteLive')
      if (error && error.code === 'talent/chat-not-found') return t('talents.deleteMissing')
      return messageOf(error)
    }

    // ── 工作区辅助 ──────────────────────────────────────────────────────────

    function workspaceLabel(item) {
      if (item === null || typeof item !== 'object') return ''
      if (typeof item.title === 'string' && item.title !== '') return item.title
      if (typeof item.path === 'string' && item.path !== '') return item.path
      return typeof item.workspaceId === 'string' ? item.workspaceId : ''
    }

    function workspaceExists(snapshot, id) {
      if (id === '' || snapshot === null || typeof snapshot !== 'object') return false
      var items = Array.isArray(snapshot.items) ? snapshot.items : []
      return items.some(function (item) { return item && item.workspaceId === id })
    }

    function currentMainSessionId() {
      var raw = readLocal(CURRENT_SESSION_KEY)
      if (raw === null || raw === '') return ''
      try {
        var parsed = JSON.parse(raw)
        return parsed && typeof parsed.sessionId === 'string' ? parsed.sessionId : ''
      } catch (error) {
        return ''
      }
    }

    function defaultWorkspaceId(snapshot) {
      var items = snapshot && Array.isArray(snapshot.items) ? snapshot.items : []
      if (items.length === 0) return ''
      var saved = readLocal(WORKSPACE_KEY)
      if (saved !== null && workspaceExists(snapshot, saved)) return saved
      var current = currentMainSessionId()
      if (current !== '') {
        for (var i = 0; i < items.length; i++) {
          var ids = items[i] && Array.isArray(items[i].sessionIds) ? items[i].sessionIds : []
          if (ids.indexOf(current) !== -1) return items[i].workspaceId
        }
      }
      return items[0].workspaceId || ''
    }

    function useEmptyWorkspaces() {
      return { items: [] }
    }

    function useNoSessions() {
      return undefined
    }

    // ── 通用界面组件 ────────────────────────────────────────────────────────

    function Modal(props) {
      var closeRef = useRef(props.onRequestClose)
      closeRef.current = props.onRequestClose
      useEffect(function () {
        function onKey(event) {
          if (event.key === 'Escape' || event.key === 'Esc') {
            if (typeof closeRef.current === 'function') closeRef.current()
          }
        }
        window.addEventListener('keydown', onKey)
        return function () { window.removeEventListener('keydown', onKey) }
      }, [])
      return h('div', {
        className: 'dt-modal-backdrop',
        onMouseDown: function (event) {
          if (event.target === event.currentTarget && typeof closeRef.current === 'function') closeRef.current()
        },
      },
        h('div', {
          className: 'dt-modal' + (props.dialogClass ? ' ' + props.dialogClass : ''),
          role: 'dialog',
          'aria-modal': 'true',
          'aria-label': props.title,
        },
          h('div', { className: 'dt-modal-head' },
            h('div', { className: 'dt-modal-title' }, props.title),
            h('button', {
              type: 'button',
              className: 'dt-icon-btn',
              title: props.t('dialog.close'),
              'aria-label': props.t('dialog.close'),
              onClick: function () {
                if (typeof closeRef.current === 'function') closeRef.current()
              },
            }, '×')),
          props.children))
    }

    function BotSummary(props) {
      var bot = props.bot
      var t = props.t
      if (!bot) return null
      var showTitle = bot.title && bot.title !== bot.name
      return h('div', { className: 'dt-bot-summary' },
        h('div', { className: 'dt-avatar', 'aria-hidden': 'true' }, avatarText(bot)),
        h('div', { className: 'dt-bot-summary-text' },
          h('div', { className: 'dt-bot-summary-name' },
            h('span', null, bot.name),
            bot.builtin ? h('span', { className: 'dt-badge' }, t('badge.builtin')) : null),
          showTitle ? h('div', { className: 'dt-bot-summary-title' }, bot.title) : null,
          bot.description ? h('div', { className: 'dt-bot-summary-desc' }, bot.description) : null))
    }

    function Field(props) {
      return h('div', { className: 'dt-field' + (props.wide ? ' is-wide' : '') },
        h('label', { className: 'dt-label', htmlFor: props.forId }, props.label),
        props.control,
        props.hint ? h('div', { className: 'dt-hint' }, props.hint) : null)
    }

    function BotForm(props) {
      var t = props.t
      var editing = props.editing === true
      var bot = props.bot || null
      var toolKeys = Array.isArray(props.toolKeys) ? props.toolKeys : []
      var state = useState(function () {
        return {
          id: bot ? bot.id : 'bot-' + Math.random().toString(36).slice(2, 8),
          name: bot ? bot.name : '',
          title: bot ? bot.title : '',
          description: bot ? bot.description : '',
          emoji: bot ? bot.emoji : '',
          persona: bot ? bot.persona : '',
          memory: bot ? bot.memory : '',
          tools: bot && Array.isArray(bot.tools)
            ? bot.tools.slice()
            : (Array.isArray(props.defaultTools) ? props.defaultTools.slice() : DEFAULT_TOOLS_FALLBACK.slice()),
          skillDirs: bot && Array.isArray(bot.skillDirs) ? bot.skillDirs.join('\n') : '',
        }
      })
      var fields = state[0]
      var setFields = state[1]
      var busyState = useState(false)
      var busy = busyState[0]
      var setBusy = busyState[1]
      var errorState = useState('')
      var error = errorState[0]
      var setError = errorState[1]

      function setField(key, value) {
        setFields(function (previous) {
          var next = Object.assign({}, previous)
          next[key] = value
          return next
        })
      }

      function toggleTool(key) {
        setFields(function (previous) {
          var next = Object.assign({}, previous)
          var has = next.tools.indexOf(key) !== -1
          next.tools = has
            ? next.tools.filter(function (item) { return item !== key })
            : next.tools.concat([key])
          return next
        })
      }

      function requestClose() {
        if (busy) return
        if (typeof props.onCancel === 'function') props.onCancel()
      }

      function submit(event) {
        if (event && typeof event.preventDefault === 'function') event.preventDefault()
        if (busy) return
        var name = fields.name.trim()
        var persona = fields.persona
        if (name === '') {
          setError(t('form.nameRequired'))
          return
        }
        if (persona.trim() === '') {
          setError(t('form.personaRequired'))
          return
        }
        var generated = 'bot-' + Math.random().toString(36).slice(2, 8)
        var id = editing ? fields.id : (fields.id.trim() !== '' ? fields.id.trim() : generated)
        var dirs = fields.skillDirs.split(/\r?\n/).map(function (line) { return line.trim() }).filter(function (line) { return line !== '' })
        var payload = {
          id: id,
          name: name,
          title: fields.title.trim(),
          description: fields.description.trim(),
          emoji: fields.emoji.trim(),
          persona: persona.trim(),
          memory: fields.memory.trim(),
          tools: fields.tools.slice(),
          skillDirs: dirs,
        }
        setBusy(true)
        setError('')
        Promise.resolve().then(function () { return props.onSave(payload) }).then(function () {
          // 父组件成功后关闭弹窗并卸载本组件。
        }, function (failure) {
          setBusy(false)
          setError(t('form.saveFailed', { message: messageOf(failure) }))
        })
      }

      function textInput(key, options) {
        var extra = options || {}
        return h('input', {
          id: 'dt-bot-' + key,
          name: key,
          className: 'dt-input',
          type: 'text',
          value: fields[key],
          placeholder: extra.placeholder || '',
          autoFocus: extra.autoFocus === true,
          disabled: extra.disabled === true || busy,
          onChange: function (event) { setField(key, event.target.value) },
        })
      }

      function textArea(key, extra) {
        var options = extra || {}
        return h('textarea', {
          id: 'dt-bot-' + key,
          name: key,
          className: 'dt-textarea' + (options.tall ? ' is-tall' : ''),
          value: fields[key],
          rows: options.rows || 3,
          placeholder: options.placeholder || '',
          disabled: busy,
          onChange: function (event) { setField(key, event.target.value) },
        })
      }

      var toolBoxes = toolKeys.length === 0
        ? h('div', { className: 'dt-hint' }, t('card.noTools'))
        : h('div', { className: 'dt-tools-grid' }, toolKeys.map(function (key) {
          var description = toolDesc(t, key)
          return h('label', { className: 'dt-tool', key: key },
            h('input', {
              type: 'checkbox',
              checked: fields.tools.indexOf(key) !== -1,
              disabled: busy,
              onChange: function () { toggleTool(key) },
            }),
            h('span', { className: 'dt-tool-text' },
              h('span', { className: 'dt-tool-name' }, toolLabel(t, key)),
              description !== '' ? h('span', { className: 'dt-tool-desc' }, description) : null))
        }))

      return h(Modal, {
        t: t,
        title: editing ? t('dialog.trainTitle', { name: bot ? bot.name : '' }) : t('dialog.recruitTitle'),
        onRequestClose: requestClose,
      }, h('form', { className: 'dt-form', onSubmit: submit },
        h('div', { className: 'dt-modal-body' },
          h('div', { className: 'dt-form-grid' },
            h(Field, {
              label: t('field.name'),
              forId: 'dt-bot-name',
              hint: t('field.nameHint'),
              control: textInput('name', { autoFocus: true }),
            }),
            h(Field, {
              label: t('field.id'),
              forId: 'dt-bot-id',
              hint: editing ? t('field.idHint') : t('field.idAutoHint'),
              control: textInput('id', { disabled: editing }),
            }),
            h(Field, {
              label: t('field.title'),
              forId: 'dt-bot-title',
              hint: t('field.titleHint'),
              control: textInput('title'),
            }),
            h(Field, {
              label: t('field.emoji'),
              forId: 'dt-bot-emoji',
              hint: t('field.emojiHint'),
              control: textInput('emoji'),
            }),
            h(Field, {
              label: t('field.description'),
              forId: 'dt-bot-description',
              hint: t('field.descriptionHint'),
              wide: true,
              control: textArea('description', { rows: 2 }),
            }),
            h(Field, {
              label: t('field.persona'),
              forId: 'dt-bot-persona',
              hint: t('field.personaHint'),
              wide: true,
              control: textArea('persona', { rows: 8, tall: true }),
            }),
            h(Field, {
              label: t('field.memory'),
              forId: 'dt-bot-memory',
              hint: t('field.memoryHint'),
              wide: true,
              control: textArea('memory', { rows: 5 }),
            }),
            h(Field, {
              label: t('field.tools'),
              hint: t('field.toolsHint'),
              wide: true,
              control: toolBoxes,
            }),
            h(Field, {
              label: t('field.skillDirs'),
              forId: 'dt-bot-skillDirs',
              hint: t('field.skillDirsHint'),
              wide: true,
              control: textArea('skillDirs', { rows: 3 }),
            })),
          h('div', { className: 'dt-note' }, t('form.effectHint')),
          error !== '' ? h('div', { className: 'dt-error', role: 'alert' }, error) : null),
        h('div', { className: 'dt-modal-foot' },
          h('button', { type: 'button', className: 'dt-btn', disabled: busy, onClick: requestClose }, t('form.cancel')),
          h('button', { type: 'submit', className: 'dt-btn dt-btn-primary', disabled: busy },
            editing
              ? (busy ? t('form.saveBusy') : t('form.save'))
              : (busy ? t('form.createBusy') : t('form.create'))))))
    }

    function AddColumnDialog(props) {
      var t = props.t
      var bots = Array.isArray(props.bots)
        ? props.bots.filter(function (bot) { return bot && !bot.broken })
        : []
      var state = useState(function () { return bots.length > 0 ? bots[0].id : '' })
      var botId = state[0]
      var setBotId = state[1]
      var busyState = useState(false)
      var busy = busyState[0]
      var setBusy = busyState[1]
      var errorState = useState('')
      var error = errorState[0]
      var setError = errorState[1]

      var chosenBotId = bots.some(function (bot) { return bot.id === botId })
        ? botId
        : (bots.length > 0 ? bots[0].id : '')
      var chosenBot = bots.find(function (bot) { return bot.id === chosenBotId }) || null

      function requestClose() {
        if (busy) return
        if (typeof props.onCancel === 'function') props.onCancel()
      }

      function submit(event) {
        if (event && typeof event.preventDefault === 'function') event.preventDefault()
        if (busy) return
        if (chosenBotId === '') {
          setError(t('start.noBot'))
          return
        }
        setBusy(true)
        setError('')
        Promise.resolve().then(function () {
          return props.onAdd({ botId: chosenBotId })
        }).then(function () {
          // 父组件成功后关闭弹窗并卸载本组件。
        }, function (failure) {
          setBusy(false)
          setError(t('dialog.addFailed', { message: actionErrorText(t, failure) }))
        })
      }

      var botField = bots.length === 0
        ? h('div', { className: 'dt-error' },
          props.loadError ? t('market.loadFailed', { message: props.loadError }) : t('start.noBot'))
        : h('div', { className: 'dt-field' },
          h('label', { className: 'dt-label', htmlFor: 'dt-start-bot' }, t('start.bot')),
          h('select', {
            id: 'dt-start-bot',
            name: 'bot',
            className: 'dt-select',
            value: chosenBotId,
            disabled: busy,
            onChange: function (event) { setBotId(event.target.value) },
          }, bots.map(function (bot) {
            return h('option', { key: bot.id, value: bot.id }, bot.name + ' · ' + bot.id)
          })),
          h(BotSummary, { bot: chosenBot, t: t }))

      return h(Modal, {
        t: t,
        title: t('dialog.addColumnTitle'),
        onRequestClose: requestClose,
      }, h('form', { className: 'dt-form', onSubmit: submit },
        h('div', { className: 'dt-modal-body' },
          h('div', { className: 'dt-hint' }, t('dialog.addColumnHint')),
          botField,
          error !== '' ? h('div', { className: 'dt-error', role: 'alert' }, error) : null),
        h('div', { className: 'dt-modal-foot' },
          h('button', { type: 'button', className: 'dt-btn', disabled: busy, onClick: requestClose }, t('form.cancel')),
          h('button', { type: 'submit', className: 'dt-btn dt-btn-primary', disabled: busy || chosenBotId === '' },
            busy ? t('dialog.addBusy') : t('dialog.add')))))
    }

    function DeleteChatDialog(props) {
      var t = props.t
      var busyState = useState(false)
      var busy = busyState[0]
      var setBusy = busyState[1]
      var errorState = useState('')
      var error = errorState[0]
      var setError = errorState[1]

      function requestClose() {
        if (busy) return
        props.onCancel()
      }

      function submit(event) {
        if (event && typeof event.preventDefault === 'function') event.preventDefault()
        if (busy) return
        setBusy(true)
        setError('')
        Promise.resolve().then(function () { return props.onConfirm() }).then(function () {
          props.onDone()
        }, function (failure) {
          setBusy(false)
          setError(actionErrorText(t, failure))
        })
      }

      return h(Modal, {
        t: t,
        title: t('talents.deleteTitle'),
        dialogClass: 'dt-modal-sm',
        onRequestClose: requestClose,
      }, h('form', { className: 'dt-form', onSubmit: submit },
        h('div', { className: 'dt-modal-body' },
          h('div', { className: 'dt-hint' }, t('talents.deleteBody', { title: props.chatTitle, bot: props.botName })),
          error !== '' ? h('div', { className: 'dt-error', role: 'alert' }, error) : null),
        h('div', { className: 'dt-modal-foot' },
          h('button', {
            type: 'button',
            className: 'dt-btn',
            disabled: busy,
            autoFocus: true,
            onClick: requestClose,
          }, t('form.cancel')),
          h('button', { type: 'submit', className: 'dt-btn dt-btn-danger', disabled: busy },
            busy ? t('talents.deleteBusy') : t('talents.deleteConfirm')))))
    }

    // ── 工作台列：保留 SessionReference + 嵌入会话 ──────────────────────────

    function FixedChatConversationView(props) {
      return props.renderSlot('conversation.session', { view: 'chat' })
    }

    function ColumnConversation(props) {
      var session = props.useSession(function (value) { return value })
      var conversation = props.useConversation(function (value) { return value })
      var sessionsSnapshot = props.useSessions(function (value) { return value })
      var active = conversation.activeTargets.size > 0
        || (!session.blank && !session.awaitingFirstTurn)
        || session.running
      var shellPhase = active ? 'active' : session.promptAttempted ? 'engaging' : 'blank'
      var summaryBlank = sessionsSnapshot && sessionsSnapshot.byId && sessionsSnapshot.byId[props.sessionId]
        ? sessionsSnapshot.byId[props.sessionId].blank
        : undefined
      var settling = shellPhase === 'blank' && session.openState === 'loading' && summaryBlank !== true
      var hero = shellPhase === 'blank' && (session.openState === 'open' || summaryBlank === true)
      var phase = settling ? 'settling' : hero ? 'hero' : 'active'
      return props.renderFactorySlot('conversation.content', {
        variant: 'embedded',
        phase: phase,
        hero: hero,
        onWorkspaceSelected: props.openWorkspace,
      }, {
        slots: { views: FixedChatConversationView },
      })
    }

    function WorkbenchColumn(props) {
      var t = props.t
      var face = props.face
      var useSessions = typeof props.useSessions === 'function' ? props.useSessions : useNoSessions
      var useSessionStatus = typeof props.useSessionStatus === 'function' ? props.useSessionStatus : useNoSessions
      var summary = useSessions(function (state) {
        return state && state.byId ? state.byId[props.sessionId] : undefined
      })
      var status = useSessionStatus(function (snapshot) {
        return snapshot && typeof snapshot.get === 'function' ? snapshot.get(props.sessionId) : undefined
      })
      var refState = useState(null)
      var reference = refState[0]
      var setReference = refState[1]
      var errorState = useState('')
      var openError = errorState[0]
      var setOpenError = errorState[1]

      useEffect(function () {
        var cancelled = false
        var owned = null
        setOpenError('')
        try {
          owned = face.retainSession(props.sessionId)
        } catch (error) {
          setOpenError(messageOf(error))
          return function () {}
        }
        if (cancelled) {
          try { owned.release() } catch (error) { /* 已经结束 */ }
          return function () {}
        }
        setReference(owned)
        if (owned && owned.ready && typeof owned.ready.catch === 'function') {
          owned.ready.catch(function (error) {
            if (!cancelled) setOpenError(messageOf(error))
          })
        }
        return function () {
          cancelled = true
          if (owned) {
            try {
              owned.release()
            } catch (error) {
              console.warn('[dsh-bots] release session reference failed', error)
            }
          }
        }
      }, [props.sessionId])

      var bot = props.bot
      var botId = props.botId || ''
      var botName = bot ? bot.name : (botId !== '' ? botId : 'bot')
      var botEmojiSource = bot || { name: botName }
      var title = summary && typeof summary.title === 'string' && summary.title !== ''
        ? summary.title
        : t('workbench.untitled')

      var statusKind = 'idle'
      var statusLabel = t('status.idle')
      if (status && status.pendingInteraction) {
        statusKind = 'waiting'
        var kind = status.pendingInteraction.kind
        if (kind === 'approval') statusLabel = t('status.approval')
        else if (kind === 'plan-review') statusLabel = t('status.review')
        else if (kind === 'question') statusLabel = t('status.question')
        else statusLabel = t('status.waiting')
      } else if ((status && status.running === true) || (!status && summary && summary.running === true)) {
        statusKind = 'running'
        statusLabel = t('status.working')
      }

      function openColumn() {
        try {
          face.openSession(props.sessionId)
        } catch (error) {
          console.warn('[dsh-bots] open session failed', error)
        }
      }

      function removeFromWorkbench() {
        removeColumn(props.sessionId)
      }

      var body
      if (openError !== '') {
        body = h('div', { className: 'dt-column-error' }, t('workbench.columnError', { message: openError }))
      } else if (reference && typeof props.SessionProvider === 'function' && typeof props.renderSlot === 'function') {
        body = h(props.SessionProvider, { session: reference },
          props.renderSlot('talent.column', {}))
      } else if (typeof props.SessionProvider !== 'function' || typeof props.renderSlot !== 'function') {
        body = h('div', { className: 'dt-column-error' }, t('workbench.unavailable'))
      } else {
        body = h('div', { className: 'dt-column-loading' }, t('workbench.loading'))
      }

      return h('section', { className: 'dt-column', 'data-bot': botId, 'data-session': props.sessionId },
        h('header', { className: 'dt-column-head' },
          h('div', { className: 'dt-avatar', 'aria-hidden': 'true' }, avatarText(botEmojiSource)),
          h('div', { className: 'dt-column-meta' },
            h('div', { className: 'dt-column-name', title: botName }, botName),
            h('div', { className: 'dt-column-title', title: title }, title)),
          h('span', { className: 'dt-column-status is-' + statusKind },
            h('span', { className: 'dt-dot is-' + statusKind, 'aria-hidden': 'true' }),
            statusLabel),
          h('div', { className: 'dt-column-actions' },
            h('button', {
              type: 'button',
              className: 'dt-btn dt-btn-ghost',
              title: t('workbench.openHint'),
              onClick: openColumn,
            }, t('workbench.open')),
            h('button', {
              type: 'button',
              className: 'dt-btn dt-btn-ghost',
              title: t('workbench.removeHint'),
              'aria-label': t('workbench.removeHint'),
              onClick: removeFromWorkbench,
            }, t('workbench.remove')))),
        h('div', { className: 'dt-column-body' },
          h('div', { className: 'dt-column-conv' }, body)))
    }

    function WorkbenchPage(props) {
      var t = props.t
      var face = props.face
      var useWorkspaces = typeof props.useWorkspaces === 'function' ? props.useWorkspaces : useEmptyWorkspaces
      var workspaces = useWorkspaces(function (state) { return state })
      var columns = useColumns()
      var botsHook = useBots(5000)
      var data = botsHook.data
      var savedState = useState(function () {
        var saved = readLocal(WORKSPACE_KEY)
        return saved === null ? '' : saved
      })
      var savedWorkspace = savedState[0]
      var setSavedWorkspace = savedState[1]
      var dialogState = useState(null)
      var dialog = dialogState[0]
      var setDialog = dialogState[1]

      var items = workspaces && Array.isArray(workspaces.items) ? workspaces.items : []
      var fallbackWorkspace = defaultWorkspaceId(workspaces)
      var effectiveWorkspace = savedWorkspace !== '' && workspaceExists(workspaces, savedWorkspace)
        ? savedWorkspace
        : fallbackWorkspace

      var botsById = {}
      ;(data.bots || []).forEach(function (bot) { botsById[bot.id] = bot })

      function onWorkspaceChange(event) {
        var id = event.target.value
        setSavedWorkspace(id)
        writeLocal(WORKSPACE_KEY, id)
      }

      function openAddDialog() {
        botsHook.refresh(false).catch(function () {})
        setDialog({ kind: 'add' })
      }

      function handleAddColumn(payload) {
        return face.addBotColumn(payload.botId, effectiveWorkspace).then(function (result) {
          setDialog(null)
          return result
        })
      }

      return h('div', { className: 'dt-workbench' },
        h('div', { className: 'dt-wb-head' },
          h('div', { className: 'dt-wb-title' }, t('workbench.title')),
          h('div', { className: 'dt-wb-spacer' }),
          items.length > 0
            ? h('label', { className: 'dt-wb-ws' },
              h('span', { className: 'dt-wb-ws-label' }, t('workbench.workspace')),
              h('select', {
                className: 'dt-select dt-wb-select',
                value: effectiveWorkspace,
                'aria-label': t('workbench.workspace'),
                onChange: onWorkspaceChange,
              }, items.map(function (item) {
                return h('option', { key: item.workspaceId, value: item.workspaceId }, workspaceLabel(item))
              })))
            : h('span', { className: 'dt-note' }, t('workbench.noWorkspace')),
          h('button', { type: 'button', className: 'dt-btn dt-btn-primary', onClick: openAddDialog }, t('workbench.addColumn'))),
        columns.length === 0
          ? h('div', { className: 'dt-empty' },
            h('div', { className: 'dt-empty-title' }, t('workbench.emptyTitle')),
            h('div', null, t('workbench.emptyHint')))
          : h('div', { className: 'dt-columns' }, columns.map(function (column) {
            return h(WorkbenchColumn, {
              key: column.sessionId,
              t: t,
              face: face,
              sessionId: column.sessionId,
              botId: column.botId,
              bot: botsById[column.botId] || null,
              SessionProvider: props.SessionProvider,
              renderSlot: props.renderSlot,
              useSessions: props.useSessions,
              useSessionStatus: props.useSessionStatus,
            })
          })),
        dialog && dialog.kind === 'add'
          ? h(AddColumnDialog, {
            key: 'add',
            t: t,
            bots: data.bots || [],
            loadError: data.error || '',
            onCancel: function () { setDialog(null) },
            onAdd: handleAddColumn,
          })
          : null)
    }

    function MarketPage(props) {
      var t = props.t
      var face = props.face
      var botsHook = useBots(4000)
      var data = botsHook.data
      var dialogState = useState(null)
      var dialog = dialogState[0]
      var setDialog = dialogState[1]
      var actionErrorState = useState('')
      var actionError = actionErrorState[0]
      var setActionError = actionErrorState[1]

      var bots = Array.isArray(data.bots) ? data.bots : []

      function openRecruit() {
        if (data.status !== 'ready') return
        setDialog({ kind: 'create' })
      }

      function openChat(bot) {
        if (!bot || bot.broken) return
        setActionError('')
        Promise.resolve().then(function () {
          return face.openBotChat(bot.id)
        }).catch(function (error) {
          setActionError(actionErrorText(t, error))
        })
      }

      function openEdit(bot) {
        if (!bot || bot.builtin) return
        setDialog({ kind: 'edit', bot: bot })
      }

      function handleSave(payload) {
        var request = dialog && dialog.kind === 'edit' ? updateBotRequest(payload) : createBotRequest(payload)
        return request.then(function (result) {
          setDialog(null)
          botsHook.refresh(false).catch(function () {})
          return result
        })
      }

      var content
      if (data.status === 'loading' && bots.length === 0) {
        content = h('div', { className: 'dt-empty' }, t('market.loading'))
      } else if (data.status === 'error' && bots.length === 0) {
        content = h('div', { className: 'dt-banner is-error' },
          h('span', { className: 'dt-banner-text' }, t('market.loadFailed', { message: data.error })),
          h('button', {
            type: 'button',
            className: 'dt-btn',
            onClick: function () { botsHook.refresh(false).catch(function () {}) },
          }, t('market.retry')))
      } else if (bots.length === 0) {
        content = h('div', { className: 'dt-empty' }, t('market.empty'))
      } else {
        content = h('div', { className: 'dt-card-grid' }, bots.map(function (bot) {
          var showTitle = bot.title && bot.title !== bot.name
          var chips
          if (bot.builtin) {
            chips = [h('span', { className: 'dt-chip', key: 'hr' }, t('card.hrTools'))]
          } else if (Array.isArray(bot.tools) && bot.tools.length > 0) {
            chips = bot.tools.map(function (key) {
              return h('span', { className: 'dt-chip', key: key }, toolLabel(t, key))
            })
          } else {
            chips = [h('span', { className: 'dt-chip', key: 'none' }, t('card.noTools'))]
          }
          return h('article', { className: 'dt-card', key: bot.id, 'data-bot': bot.id },
            h('div', { className: 'dt-card-head' },
              h('div', { className: 'dt-avatar', 'aria-hidden': 'true' }, avatarText(bot)),
              h('div', { className: 'dt-card-name-wrap' },
                h('div', { className: 'dt-card-name' },
                  h('span', { className: 'dt-card-name-text' }, bot.name),
                  bot.builtin ? h('span', { className: 'dt-badge' }, t('badge.builtin')) : null),
                showTitle ? h('div', { className: 'dt-card-title' }, bot.title) : null,
                h('div', { className: 'dt-card-id', title: bot.id }, bot.id))),
            bot.description ? h('p', { className: 'dt-card-desc' }, bot.description) : null,
            bot.broken ? h('div', { className: 'dt-card-warn' }, t('card.broken', { message: bot.broken })) : null,
            h('div', { className: 'dt-card-tools' }, chips),
            h('div', { className: 'dt-card-actions' },
              h('button', {
                type: 'button',
                className: 'dt-btn dt-btn-primary',
                disabled: Boolean(bot.broken),
                onClick: function () { openChat(bot) },
              }, t('card.chat')),
              bot.builtin
                ? null
                : h('button', {
                  type: 'button',
                  className: 'dt-btn',
                  onClick: function () { openEdit(bot) },
                }, t('card.train'))))
        }))
      }

      return h('div', { className: 'dt-page' },
        h('div', { className: 'dt-head' },
          h('div', { className: 'dt-head-text' },
            h('h1', { className: 'dt-title' }, t('market.title')),
            h('p', { className: 'dt-sub' }, t('market.subtitle'))),
          h('div', { className: 'dt-head-actions' },
            h('button', { type: 'button', className: 'dt-btn', onClick: face.openWorkbench }, t('market.workbench')),
            h('button', {
              type: 'button',
              className: 'dt-btn dt-btn-primary',
              disabled: data.status !== 'ready',
              onClick: openRecruit,
            }, t('market.recruit')))),
        data.error !== '' && bots.length > 0
          ? h('div', { className: 'dt-banner is-error' },
            h('span', { className: 'dt-banner-text' }, t('market.refreshFailed', { message: data.error })),
            h('button', {
              type: 'button',
              className: 'dt-btn',
              onClick: function () { botsHook.refresh(false).catch(function () {}) },
            }, t('market.retry')))
          : null,
        data.errors && data.errors.length > 0
          ? h('div', { className: 'dt-banner is-warn' },
            h('span', { className: 'dt-banner-text' }, t('market.loadErrors', { message: data.errors.join('；') })))
          : null,
        actionError !== ''
          ? h('div', { className: 'dt-banner is-error' },
            h('span', { className: 'dt-banner-text' }, t('market.chatFailed', { message: actionError })))
          : null,
        content,
        data.dataDir !== ''
          ? h('div', { className: 'dt-foot' }, t('market.dataDir', { path: data.dataDir }))
          : null,
        dialog && (dialog.kind === 'create' || dialog.kind === 'edit')
          ? h(BotForm, {
            key: dialog.kind + ':' + (dialog.kind === 'edit' ? dialog.bot.id : 'new'),
            t: t,
            editing: dialog.kind === 'edit',
            bot: dialog.kind === 'edit' ? dialog.bot : null,
            toolKeys: data.toolKeys,
            defaultTools: data.defaultTools,
            onCancel: function () { setDialog(null) },
            onSave: handleSave,
          })
          : null)
    }

    // ── 侧栏面板列表图标 ────────────────────────────────────────────────────

    function MarketIcon(props) {
      var size = props && props.size ? props.size : 16
      return h('svg', {
        width: size, height: size, viewBox: '0 0 24 24', fill: 'none',
        stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round', strokeLinejoin: 'round',
        'aria-hidden': 'true',
      },
        h('circle', { key: 'a', cx: 9, cy: 8, r: 3.2 }),
        h('path', { key: 'b', d: 'M3.5 19c0-3 2.4-5 5.5-5s5.5 2 5.5 5' }),
        h('circle', { key: 'c', cx: 17.5, cy: 9, r: 2.4 }),
        h('path', { key: 'd', d: 'M16.5 14.3c2.4.2 4 1.8 4 4.2' }))
    }

    function WorkbenchIcon(props) {
      var size = props && props.size ? props.size : 16
      return h('svg', {
        width: size, height: size, viewBox: '0 0 24 24', fill: 'none',
        stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round', strokeLinejoin: 'round',
        'aria-hidden': 'true',
      },
        h('rect', { key: 'a', x: 3, y: 4, width: 18, height: 16, rx: 2.5 }),
        h('path', { key: 'b', d: 'M9 4v16' }),
        h('path', { key: 'c', d: 'M15 4v16' }))
    }

    function TalentsIcon(props) {
      var size = props && props.size ? props.size : 16
      return h('svg', {
        width: size, height: size, viewBox: '0 0 24 24', fill: 'none',
        stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round', strokeLinejoin: 'round',
        'aria-hidden': 'true',
      },
        h('path', { key: 'a', d: 'M4 6.5A2.5 2.5 0 0 1 6.5 4h11A2.5 2.5 0 0 1 20 6.5v6A2.5 2.5 0 0 1 17.5 15H10l-4.5 3.5V15A2.5 2.5 0 0 1 4 12.5z' }))
    }

    function PlusIcon(props) {
      var size = props && props.size ? props.size : 14
      return h('svg', {
        width: size, height: size, viewBox: '0 0 24 24', fill: 'none',
        stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round',
        'aria-hidden': 'true',
      },
        h('path', { key: 'v', d: 'M12 5v14' }),
        h('path', { key: 'h', d: 'M5 12h14' }))
    }

    function ChevronDownIcon(props) {
      var size = props && props.size ? props.size : 12
      return h('svg', {
        width: size, height: size, viewBox: '0 0 24 24', fill: 'none',
        stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round',
        'aria-hidden': 'true',
      },
        h('path', { key: 'c', d: 'M6 9l6 6 6-6' }))
    }

    function TrashIcon(props) {
      var size = props && props.size ? props.size : 13
      return h('svg', {
        width: size, height: size, viewBox: '0 0 24 24', fill: 'none',
        stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round',
        'aria-hidden': 'true',
      },
        h('path', { key: 'lid', d: 'M4 7h16' }),
        h('path', { key: 'top', d: 'M9 7V5h6v2' }),
        h('path', { key: 'body', d: 'M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12' }),
        h('path', { key: 'line1', d: 'M10 11v6' }),
        h('path', { key: 'line2', d: 'M14 11v6' }))
    }

    function TalentsToggle(props) {
      var state = useTalentsState()
      var t = props.t || fallbackT
      if (state.headerMenu) return null
      var active = state.mode
      return h('button', {
        type: 'button',
        className: 'dt-talents-toggle' + (active ? ' is-active' : ''),
        title: t('talents.toggleHint'),
        'aria-label': t('talents.toggle'),
        'aria-pressed': active ? 'true' : 'false',
        onClick: function () { talentsModeSet(!active) },
      },
        h(TalentsIcon, { size: 14 }),
        props.wide === false ? null : h('span', { className: 'dt-talents-toggle-name' }, t('talents.toggle')))
    }

    /** 宽态标题：点「Workspaces / Talents」打开视图菜单。 */
    function TalentsViewLabel(props) {
      var t = props.t || fallbackT
      var wide = props.wide !== false
      var state = useTalentsState()
      useEffect(function () {
        talentsHeaderMenuSet(true)
        return function () {
          talentsHeaderMenuSet(false)
          talentsViewMenuClose()
        }
      }, [])
      var fallback = state.mode ? t('talents.title') : t('talents.workspaces')
      var text = typeof props.text === 'string' && props.text !== '' ? props.text : fallback
      return h('button', {
        type: 'button',
        className: 'dt-view-label' + (wide ? '' : ' is-rail'),
        title: t('talents.switchView'),
        'aria-label': t('talents.switchView'),
        'aria-haspopup': 'menu',
        onClick: function (event) {
          if (event && typeof event.stopPropagation === 'function') event.stopPropagation()
          talentsViewMenuOpen(event.currentTarget, t, function (next) {
            if (next !== TALENTS_STATE.mode) talentsModeSet(next)
          })
        },
      },
        h('span', { className: 'dt-view-label-text' }, text),
        h(ChevronDownIcon, { size: 12 }))
    }

    /** 折叠成图标条时，标题不渲染，这里给一个图标开关。 */
    function TalentsRailSwitch(props) {
      var t = props.t || fallbackT
      var wide = props.wide !== false
      useEffect(function () {
        if (wide) return undefined
        talentsHeaderMenuSet(true)
        return function () {
          talentsHeaderMenuSet(false)
          talentsViewMenuClose()
        }
      }, [wide])
      if (wide) return null
      return h('button', {
        type: 'button',
        className: 'dt-mode-trigger is-rail',
        title: t('talents.switchView'),
        'aria-label': t('talents.switchView'),
        'aria-haspopup': 'menu',
        onClick: function (event) {
          if (event && typeof event.stopPropagation === 'function') event.stopPropagation()
          talentsViewMenuOpen(event.currentTarget, t, function (next) {
            if (next !== TALENTS_STATE.mode) talentsModeSet(next)
          })
        },
      }, h(TalentsIcon, { size: 16 }))
    }

    function TalentsBrowser(props) {
      var t = props.t
      var face = props.face
      var wide = props.wide !== false
      var useSessions = typeof props.useSessions === 'function' ? props.useSessions : useNoSessions
      var useWorkspaces = typeof props.useWorkspaces === 'function' ? props.useWorkspaces : useEmptyWorkspaces
      var useSessionStatus = typeof props.useSessionStatus === 'function' ? props.useSessionStatus : useNoSessions
      var sessionsSnapshot = useSessions(function (state) { return state })
      var statusSnapshot = useSessionStatus(function (snapshot) { return snapshot })
      var workspacesSnapshot = useWorkspaces(function (state) { return state })
      var botsHook = useBots(5000)
      var data = botsHook.data
      var errorState = useState('')
      var openError = errorState[0]
      var setOpenError = errorState[1]
      var openingState = useState('')
      var openingBot = openingState[0]
      var setOpeningBot = openingState[1]
      var deleteState = useState(null)
      var deleteTarget = deleteState[0]
      var setDeleteTarget = deleteState[1]

      var archived = {}
      if (workspacesSnapshot && Array.isArray(workspacesSnapshot.archivedSessionIds)) {
        workspacesSnapshot.archivedSessionIds.forEach(function (id) { archived[id] = true })
      }
      var bestByBot = {}
      if (sessionsSnapshot && sessionsSnapshot.byId) {
        var byId = sessionsSnapshot.byId
        for (var id in byId) {
          if (!Object.prototype.hasOwnProperty.call(byId, id)) continue
          var row = byId[id]
          if (!row) continue
          if (row.parentId || row.origin === 'subagent') continue
          if (archived[id]) continue
          var preset = row.projectionValues && row.projectionValues.agentPreset
          if (typeof preset !== 'string' || preset === '') continue
          var at = typeof row.updatedAt === 'number' ? row.updatedAt : 0
          var currentBest = bestByBot[preset]
          if (!currentBest || at > currentBest.at) {
            bestByBot[preset] = { id: id, row: row, at: at }
          }
        }
      }

      var bots = Array.isArray(data.bots) ? data.bots : []
      var chats = data.chats && typeof data.chats === 'object' ? data.chats : {}

      function openBot(bot) {
        if (!bot || bot.broken) return
        if (openingBot !== '') return
        setOpenError('')
        setOpeningBot(bot.id)
        Promise.resolve().then(function () {
          return face.openBotChat(bot.id)
        }).then(function () {
          setOpeningBot('')
          botsHook.refresh(false).catch(function () {})
        }, function (error) {
          setOpeningBot('')
          setOpenError(actionErrorText(t, error))
        })
      }

      function startNewChat(bot) {
        if (!bot || bot.broken) return
        if (openingBot !== '') return
        setOpenError('')
        setOpeningBot(bot.id)
        Promise.resolve().then(function () {
          return face.newBotChat(bot.id)
        }).then(function () {
          setOpeningBot('')
          botsHook.refresh(false).catch(function () {})
        }, function (error) {
          setOpeningBot('')
          setOpenError(actionErrorText(t, error))
        })
      }

      function openMappedSession(sessionId) {
        try {
          face.openSession(sessionId)
          setOpenError('')
        } catch (error) {
          setOpenError(actionErrorText(t, error))
        }
      }

      function chatTitleForEntry(entry) {
        if (entry && entry.row && typeof entry.row.title === 'string' && entry.row.title !== '') return entry.row.title
        return t('talents.untitled')
      }

      function requestDelete(bot, entry) {
        if (!bot || !entry) return
        if (openingBot !== '') return
        setOpenError('')
        setDeleteTarget({
          botId: bot.id,
          botName: bot.name,
          sessionId: entry.id,
          chatTitle: chatTitleForEntry(entry),
        })
      }

      function entryMeta(entry) {
        var sessionId = entry.id
        var row = entry.row
        var status = sessionId !== '' && statusSnapshot && typeof statusSnapshot.get === 'function'
          ? statusSnapshot.get(sessionId)
          : undefined
        var statusKind = ''
        var statusHint = ''
        if (status && status.pendingInteraction) {
          statusKind = 'waiting'
          var kind = status.pendingInteraction.kind
          if (kind === 'approval') statusHint = t('status.approval')
          else if (kind === 'plan-review') statusHint = t('status.review')
          else if (kind === 'question') statusHint = t('status.question')
          else statusHint = t('status.waiting')
        } else {
          // status 表还没观测到这个会话时，退回会话摘要里的 running，和原生侧栏
          // 一样判断进行中，避免把正在跑的对话当成没有状态。
          var running = status && status.running !== undefined
            ? status.running === true
            : Boolean(row && row.running === true)
          if (running) {
            statusKind = 'running'
            statusHint = t('status.working')
          }
        }
        var current = Boolean(row && row.retainedBy && Number(row.retainedBy.mainView) > 0)
        var time = row && typeof row.updatedAt === 'number' && row.updatedAt > 0 ? shortTime(row.updatedAt) : ''
        return { statusKind: statusKind, statusHint: statusHint, current: current, time: time }
      }

      function chatEntriesFor(bot) {
        var entries = []
        var included = {}
        var ids = mappedChatIds(chats[bot.id])
        for (var i = 0; i < ids.length; i++) {
          var sessionId = ids[i]
          if (included[sessionId]) continue
          var row = sessionsSnapshot && sessionsSnapshot.byId ? sessionsSnapshot.byId[sessionId] : undefined
          if (!row) continue
          if (row.parentId || row.origin === 'subagent') continue
          if (archived[sessionId]) continue
          included[sessionId] = true
          entries.push({
            id: sessionId,
            row: row,
            at: typeof row.updatedAt === 'number' ? row.updatedAt : 0,
          })
        }
        if (entries.length === 0 && bestByBot[bot.id]) {
          entries.push({
            id: bestByBot[bot.id].id,
            row: bestByBot[bot.id].row,
            at: bestByBot[bot.id].at,
          })
        }
        entries.sort(function (left, right) { return right.at - left.at })
        return entries
      }

      var entriesByBot = {}
      bots.forEach(function (bot) {
        entriesByBot[bot.id] = chatEntriesFor(bot)
      })
      // 按活跃度排序：最近有对话更新的 bot 排前面；还没有对话的 bot 保持
      // 人才市场返回的顺序（内置 bot 优先，其余按名字），相对顺序不变。
      var orderedBots = bots.map(function (bot, index) {
        var entries = entriesByBot[bot.id] || []
        return {
          bot: bot,
          index: index,
          at: entries.length > 0 ? entries[0].at : 0,
        }
      }).sort(function (left, right) {
        if (right.at !== left.at) return right.at - left.at
        return left.index - right.index
      })

      var rows = orderedBots.map(function (item) {
        var bot = item.bot
        var entries = entriesByBot[bot.id] || []
        var opening = openingBot === bot.id
        var summary = ''
        if (bot.broken) summary = t('card.broken', { message: bot.broken })
        else if (typeof bot.description === 'string' && bot.description !== '') summary = bot.description
        else if (typeof bot.title === 'string' && bot.title !== '') summary = bot.title
        var header = h('div', {
          className: 'dt-chat dt-bot-head' + (bot.broken ? ' is-broken' : '') + (opening ? ' is-opening' : ''),
          'data-bot': bot.id,
          title: bot.description || bot.name,
        },
          h('button', {
            type: 'button',
            className: 'dt-chat-open',
            'aria-label': bot.name + (summary !== '' ? ' — ' + summary : ''),
            'aria-disabled': bot.broken ? 'true' : undefined,
            onClick: function () { openBot(bot) },
          },
            h('div', { className: 'dt-chat-avatar', 'aria-hidden': 'true' }, avatarText(bot)),
            h('div', { className: 'dt-chat-main' },
              h('div', { className: 'dt-chat-top' },
                h('span', { className: 'dt-chat-name' }, bot.name)),
              (opening || summary !== '')
                ? h('div', { className: 'dt-chat-preview' },
                  h('span', { className: 'dt-chat-preview-text' }, opening ? t('talents.opening') : summary))
                : null)),
          !bot.broken
            ? h('button', {
              type: 'button',
              className: 'dt-chat-new',
              title: t('talents.newChatHint'),
              'aria-label': t('talents.newChat'),
              onClick: function (event) {
                if (event && typeof event.stopPropagation === 'function') event.stopPropagation()
                startNewChat(bot)
              },
            }, h(PlusIcon, { size: 13 }))
            : null)
        var sessions = entries.length > 0
          ? h('div', { className: 'dt-subchats' },
            entries.map(function (entry) {
              var meta = entryMeta(entry)
              var label = chatTitleForEntry(entry)
              return h('div', {
                key: entry.id,
                className: 'dt-subchat' + (meta.current ? ' is-current' : ''),
                'data-bot': bot.id,
                'data-session': entry.id,
                title: label,
              },
                h('button', {
                  type: 'button',
                  className: 'dt-subchat-open',
                  'aria-label': bot.name + ' — ' + label,
                  onClick: function () { openMappedSession(entry.id) },
                },
                  h('span', { className: 'dt-subchat-preview' },
                    meta.statusKind === 'running'
                      ? h('span', {
                        className: 'dt-chat-spinner',
                        role: 'img',
                        title: meta.statusHint,
                        'aria-label': meta.statusHint,
                      }, h('svg', {
                        viewBox: '0 0 12 12',
                        width: 12,
                        height: 12,
                        'aria-hidden': 'true',
                        focusable: 'false',
                      },
                        h('circle', { className: 'dt-chat-spinner-track', cx: 6, cy: 6, r: 5 }),
                        h('circle', { className: 'dt-chat-spinner-arc', cx: 6, cy: 6, r: 5 })))
                      : (meta.statusKind !== '' ? h('span', {
                        className: 'dt-chat-dot is-' + meta.statusKind,
                        title: meta.statusHint,
                        'aria-label': meta.statusHint,
                      }) : null),
                    h('span', { className: 'dt-subchat-title' }, label)),
                  meta.time !== '' ? h('span', { className: 'dt-subchat-time' }, meta.time) : null),
                h('button', {
                  type: 'button',
                  className: 'dt-subchat-delete',
                  title: t('talents.deleteChat'),
                  'aria-label': t('talents.deleteChat') + ' — ' + label,
                  onClick: function (event) {
                    if (event && typeof event.stopPropagation === 'function') event.stopPropagation()
                    requestDelete(bot, entry)
                  },
                }, h(TrashIcon, { size: 12 })))
            }))
          : null
        return h('div', { key: bot.id, className: 'dt-bot-group' }, header, sessions)
      })

      var listContent
      if (bots.length === 0) {
        if (data.status === 'error') {
          listContent = h('div', { className: 'dt-talents-empty' },
            h('span', null, t('market.loadFailed', { message: data.error || '' })),
            h('button', {
              type: 'button',
              className: 'dt-talents-link',
              onClick: function () { botsHook.refresh(false).catch(function () {}) },
            }, t('market.retry')))
        } else if (data.status === 'loading') {
          listContent = h('div', { className: 'dt-talents-empty' }, t('talents.loading'))
        } else {
          listContent = h('div', { className: 'dt-talents-empty' },
            h('span', null, t('talents.empty')),
            h('button', {
              type: 'button',
              className: 'dt-talents-link',
              onClick: function () { face.openMarket() },
            }, t('talents.manage')))
        }
      } else {
        listContent = h('div', { className: 'dt-chat-list' }, rows)
      }

      return h('div', { className: 'dt-talents' + (wide ? '' : ' is-rail') },
        h('div', { className: 'dt-talents-head' },
          h('h2', { className: 'dt-talents-title' },
            wide
              ? h(TalentsViewLabel, { t: t, text: t('talents.title'), wide: true })
              : h(TalentsRailSwitch, { t: t, wide: false })),
          h('button', {
            type: 'button',
            className: 'dt-talents-action',
            title: t('talents.manage'),
            'aria-label': t('talents.manage'),
            onClick: function () {
              try {
                face.openMarket()
              } catch (error) {
                console.warn('[dsh-bots] open market failed', error)
              }
            },
          }, h(PlusIcon, { size: 14 }))),
        openError !== ''
          ? h('div', { className: 'dt-talents-error' },
            h('span', null, openError),
            h('button', {
              type: 'button',
              className: 'dt-talents-link',
              onClick: function () { setOpenError('') },
            }, t('dialog.close')))
          : null,
        listContent,
        deleteTarget !== null
          ? h(DeleteChatDialog, {
            t: t,
            botName: deleteTarget.botName,
            chatTitle: deleteTarget.chatTitle,
            onCancel: function () { setDeleteTarget(null) },
            onConfirm: function () { return face.deleteBotChat(deleteTarget.botId, deleteTarget.sessionId) },
            onDone: function () {
              setDeleteTarget(null)
              botsHook.refresh(false).catch(function () {})
            },
          })
          : null)
    }

    function injectStyles(ctx) {
      var styleId = 'dsh-bots/styles'
      ctx.effect(function () {
        var stale = document.getElementById(styleId)
        if (stale !== null) stale.remove()
        var element = document.createElement('style')
        element.id = styleId
        element.textContent = CSS
        document.head.appendChild(element)
        return function () { element.remove() }
      }, 'dsh-bots: styles')
    }

    // ── 运行时动作（需要 ctx 的部分） ───────────────────────────────────────

    function createFace(ctx) {
      function service(name) {
        try {
          return ctx.get(name)
        } catch (error) {
          return undefined
        }
      }

      function sdk() {
        var sessions = service('sessions')
        if (sessions === undefined || sessions === null || typeof sessions.create !== 'function') {
          throw new Error('会话服务不可用')
        }
        return sessions
      }

      var reconciledMain = currentMainSessionId()
      var reconcilePendingMain = ''
      var reconcileAttempts = 0
      var reconcileRunning = false

      function workspaceSnapshot() {
        var workspaces = service('workspaces')
        if (workspaces === undefined || workspaces === null || !workspaces.list) return null
        try {
          return workspaces.list.getSnapshot()
        } catch (error) {
          return null
        }
      }

      function usableBotSession(sessionId, botId) {
        var sessions = service('sessions')
        var snapshot = sessions && sessions.list ? sessions.list.getSnapshot() : null
        if (!snapshot || !snapshot.byId) return null
        var row = snapshot.byId[sessionId]
        if (!row) return null
        if (row.parentId || row.origin === 'subagent') return null
        var ws = workspaceSnapshot()
        if (ws && Array.isArray(ws.archivedSessionIds) && ws.archivedSessionIds.indexOf(sessionId) !== -1) return null
        // 映射才是归谁管的依据。会话当前切到 standard 模式也照样算这个 bot 的聊天，
        // 不能因为投影不同就当作没聊过、反过来再新建一条。
        return row
      }

      /**
       * 没有持久化映射时的兜底：会话还连着时摘要可能带 agentPreset 投影。
       * 冷会话的摘要默认不带这个投影，所以真正可靠的是 chats.json 映射。
       */
      function latestProjectedBotSession(botId) {
        var sessions = service('sessions')
        var snapshot = sessions && sessions.list ? sessions.list.getSnapshot() : null
        if (!snapshot || !snapshot.byId) return ''
        var ws = workspaceSnapshot()
        var archived = {}
        if (ws && Array.isArray(ws.archivedSessionIds)) {
          ws.archivedSessionIds.forEach(function (id) { archived[id] = true })
        }
        var byId = snapshot.byId
        var best = ''
        var bestTime = -Infinity
        for (var id in byId) {
          if (!Object.prototype.hasOwnProperty.call(byId, id)) continue
          var row = byId[id]
          if (!row) continue
          if (row.parentId || row.origin === 'subagent') continue
          if (archived[id]) continue
          var preset = row.projectionValues && row.projectionValues.agentPreset
          if (preset !== botId) continue
          var at = typeof row.updatedAt === 'number' ? row.updatedAt : 0
          if (at > bestTime) {
            bestTime = at
            best = id
          }
        }
        return best
      }

      function primaryMappedBotSession(botId) {
        var sessionIds = mappedChatIds(BOTS_CACHE && BOTS_CACHE.chats ? BOTS_CACHE.chats[botId] : undefined)
        var best = ''
        var bestTime = -Infinity
        for (var i = 0; i < sessionIds.length; i++) {
          var id = sessionIds[i]
          var row = usableBotSession(id, botId)
          if (row === null) continue
          var at = typeof row.updatedAt === 'number' ? row.updatedAt : 0
          if (best === '' || at > bestTime) {
            best = id
            bestTime = at
          }
        }
        return best
      }

      /**
       * 这个 bot 有聊天时，新建对话优先待在它最近聊天的那个工作区，
       * 让 hero 里换过的目录成为这个 bot 之后的默认目录。
       */
      function targetWorkspaceIdForBot(botId, snapshot) {
        var latest = primaryMappedBotSession(botId)
        if (latest === '') return ''
        var items = snapshot && Array.isArray(snapshot.items) ? snapshot.items : []
        for (var i = 0; i < items.length; i++) {
          var item = items[i]
          if (!item || !Array.isArray(item.sessionIds)) continue
          if (item.sessionIds.indexOf(latest) === -1) continue
          return typeof item.workspaceId === 'string' ? item.workspaceId : ''
        }
        return ''
      }

      function rememberChat(botId, sessionId) {
        if (BOTS_CACHE) {
          if (!BOTS_CACHE.chats || typeof BOTS_CACHE.chats !== 'object') BOTS_CACHE.chats = {}
          var existing = mappedChatIds(BOTS_CACHE.chats[botId])
          BOTS_CACHE.chats[botId] = [sessionId].concat(existing.filter(function (id) { return id !== sessionId }))
        }
        return setBotChatRequest(botId, sessionId).catch(function (error) {
          console.warn('[dsh-bots] remember chat failed', error)
        })
      }

      function createBotSession(botId, workspaceId) {
        var sessions
        try {
          sessions = sdk()
        } catch (error) {
          return Promise.reject(error)
        }
        var snapshot = workspaceSnapshot()
        var target = workspaceId
        if (typeof target !== 'string' || target === '') target = targetWorkspaceIdForBot(botId, snapshot)
        if (typeof target !== 'string' || target === '') target = defaultWorkspaceId(snapshot)
        if (target === '') {
          var missing = new Error('没有可用工作区')
          missing.code = 'talent/no-workspace'
          return Promise.reject(missing)
        }
        return Promise.resolve().then(function () {
          return sessions.create({ workspaceId: target, agentPreset: botId })
        }).then(function (sessionId) {
          try {
            if (typeof sessions.refresh === 'function') {
              void Promise.resolve(sessions.refresh()).catch(function () {})
            }
          } catch (error) {
            // 列表会通过 Host 事件更新
          }
          return rememberChat(botId, sessionId).then(function () { return sessionId })
        })
      }

      function ensureBotSession(botId, workspaceId) {
        if (BOT_SESSION_PENDING[botId] !== undefined) return BOT_SESSION_PENDING[botId]
        var promise
        var primary = primaryMappedBotSession(botId)
        if (primary !== '') {
          promise = Promise.resolve(primary)
        } else {
          var projected = latestProjectedBotSession(botId)
          if (projected !== '') {
            promise = rememberChat(botId, projected).then(function () { return projected })
          } else {
            promise = createBotSession(botId, workspaceId)
          }
        }
        BOT_SESSION_PENDING[botId] = promise
        var clear = function () {
          if (BOT_SESSION_PENDING[botId] === promise) delete BOT_SESSION_PENDING[botId]
        }
        promise.then(clear, clear)
        return promise
      }

      function openChatSession(sessionId) {
        var workspace = service('uiWorkspace')
        if (workspace === undefined || workspace === null || typeof workspace.openSession !== 'function') {
          throw new Error('工作区服务不可用')
        }
        workspace.openSession(sessionId)
      }

      function storeChatSessions(botId, sessions) {
        if (!BOTS_CACHE) return
        if (!BOTS_CACHE.chats || typeof BOTS_CACHE.chats !== 'object' || Array.isArray(BOTS_CACHE.chats)) {
          BOTS_CACHE.chats = {}
        }
        var next = mappedChatIds(sessions)
        if (next.length > 0) BOTS_CACHE.chats[botId] = next
        else delete BOTS_CACHE.chats[botId]
      }

      function currentPresetFor(snapshot, sessionId) {
        if (!snapshot || !snapshot.byId) return ''
        var row = snapshot.byId[sessionId]
        if (!row) return ''
        var value = row.projectionValues ? row.projectionValues.agentPreset : undefined
        if (typeof value === 'string' && value !== '') return value
        var projections = snapshot.projectionsBySession ? snapshot.projectionsBySession[sessionId] : null
        value = projections && projections.values ? projections.values.agentPreset : undefined
        return typeof value === 'string' && value !== '' ? value : ''
      }

      function adoptBotChat(botId, sessionId) {
        return setBotChatRequest(botId, sessionId).then(function (payload) {
          storeChatSessions(botId, payload && Array.isArray(payload.sessions) ? payload.sessions : [sessionId])
        })
      }

      function forgetBotChat(botId, sessionId) {
        return forgetBotChatRequest(botId, sessionId).then(function (payload) {
          storeChatSessions(botId, payload && Array.isArray(payload.sessions) ? payload.sessions : [])
          removeColumn(sessionId)
          return payload
        })
      }

      /**
       * Hero 里换工作区会由 DSH 新建（或复用）一条 blank 会话，preset 跟着过去。
       * 这里把新会话归到这个 bot；如果旧会话是同一个 bot 还没开始聊的空会话，
       * 只从 Talents 映射里拿掉，不删除磁盘上的会话。
       */
      function reconcileMainSession() {
        if (reconcileRunning) return Promise.resolve()
        var main = currentMainSessionId()
        if (main === '' || main === reconciledMain) return Promise.resolve()
        if (main !== reconcilePendingMain) {
          reconcilePendingMain = main
          reconcileAttempts = 0
        }
        reconcileAttempts += 1
        var sessions = service('sessions')
        var snapshot = sessions && sessions.list ? sessions.list.getSnapshot() : null
        var rows = snapshot && snapshot.byId ? snapshot.byId : null
        var row = rows ? rows[main] : null
        var preset = currentPresetFor(snapshot, main)
        if (!row || preset === '') {
          if (reconcileAttempts >= 20) {
            reconciledMain = main
            reconcilePendingMain = ''
            reconcileAttempts = 0
          }
          return Promise.resolve()
        }
        if (row.parentId || row.origin === 'subagent') {
          reconciledMain = main
          reconcilePendingMain = ''
          reconcileAttempts = 0
          return Promise.resolve()
        }
        var workspaces = workspaceSnapshot()
        if (workspaces && Array.isArray(workspaces.archivedSessionIds)
          && workspaces.archivedSessionIds.indexOf(main) !== -1) {
          reconciledMain = main
          reconcilePendingMain = ''
          reconcileAttempts = 0
          return Promise.resolve()
        }
        var oldMain = reconciledMain
        reconcileRunning = true
        return fetchBots().then(function (data) {
          var bots = Array.isArray(data.bots) ? data.bots : []
          var known = false
          for (var i = 0; i < bots.length; i++) {
            if (bots[i] && bots[i].id === preset) {
              known = true
              break
            }
          }
          if (!known) return undefined
          var chats = data.chats && typeof data.chats === 'object' && !Array.isArray(data.chats) ? data.chats : {}
          if (mappedChatIds(chats[preset]).indexOf(main) !== -1) return undefined
          var oldRow = oldMain !== '' && rows ? rows[oldMain] : null
          var oldPreset = oldMain !== '' ? currentPresetFor(snapshot, oldMain) : ''
          var replaceOld = oldMain !== '' && oldMain !== main
            && mappedChatIds(chats[preset]).indexOf(oldMain) !== -1
            && oldRow !== null && oldRow.blank === true && row.blank === true
            && oldPreset === preset
          return adoptBotChat(preset, main).then(function () {
            if (!replaceOld) return undefined
            return forgetBotChat(preset, oldMain)
          }).then(function () {
            notifyBotsChanged()
          })
        }).then(function () {
          reconciledMain = main
          reconcilePendingMain = ''
          reconcileAttempts = 0
        }, function (error) {
          console.warn('[dsh-bots] reconcile bot chat failed', error)
          if (reconcileAttempts >= 20) {
            reconciledMain = main
            reconcilePendingMain = ''
            reconcileAttempts = 0
          }
        }).finally(function () {
          reconcileRunning = false
        })
      }

      return {
        ensureBotSession: ensureBotSession,
        openBotChat: function (botId) {
          return ensureBotSession(botId).then(function (sessionId) {
            openChatSession(sessionId)
            return { sessionId: sessionId }
          })
        },
        newBotChat: function (botId) {
          return createBotSession(botId).then(function (sessionId) {
            openChatSession(sessionId)
            return { sessionId: sessionId }
          })
        },
        deleteBotChat: function (botId, sessionId) {
          return deleteBotChatRequest(botId, sessionId).then(function (payload) {
            if (BOTS_CACHE) {
              if (!BOTS_CACHE.chats || typeof BOTS_CACHE.chats !== 'object') BOTS_CACHE.chats = {}
              var sessions = payload && Array.isArray(payload.sessions)
                ? payload.sessions
                : mappedChatIds(BOTS_CACHE.chats[botId]).filter(function (id) { return id !== sessionId })
              if (sessions.length > 0) BOTS_CACHE.chats[botId] = sessions.slice()
              else delete BOTS_CACHE.chats[botId]
            }
            removeColumn(sessionId)
            return payload
          })
        },
        addBotColumn: function (botId, workspaceId) {
          return ensureBotSession(botId, workspaceId).then(function (sessionId) {
            var before = columnsSnapshot().length
            addColumn({ sessionId: sessionId, botId: botId })
            return { sessionId: sessionId, added: columnsSnapshot().length > before }
          })
        },
        retainSession: function (sessionId) {
          var sessions = sdk()
          if (typeof sessions.retain !== 'function') throw new Error('会话服务不可用')
          return sessions.retain(sessionId, {
            source: 'talentWorkbench',
            facets: { conversation: true },
          })
        },
        openSession: openChatSession,
        openWorkbench: function () {
          var layout = service('layout')
          if (layout && typeof layout.selectPanel === 'function') layout.selectPanel(WORKBENCH_PANEL)
        },
        openMarket: function () {
          var layout = service('layout')
          if (layout && typeof layout.selectPanel === 'function') layout.selectPanel(MARKET_PANEL)
        },
        openWorkspace: function (workspaceId, adopt) {
          var workspace = service('uiWorkspace')
          if (workspace === undefined || workspace === null || typeof workspace.openWorkspace !== 'function') {
            return Promise.reject(new Error('工作区服务不可用'))
          }
          return workspace.openWorkspace(workspaceId, adopt)
        },
        reconcileMainSession: reconcileMainSession,
      }
    }

    // ── 样式 ────────────────────────────────────────────────────────────────

    var CSS = [
      '.dt-page{display:flex;flex-direction:column;height:100%;min-height:0;overflow:auto;box-sizing:border-box;',
      '  background:var(--dsw-alias-bg-base,#1b1b1b);color:var(--dsw-alias-label-primary,#ededed);',
      '  font-size:13px;line-height:1.55}',
      '.dt-page *,.dt-workbench *,.dt-talents *{box-sizing:border-box}',
      '.dt-head{display:flex;align-items:flex-start;gap:16px;padding:20px 24px 14px;flex:none}',
      '.dt-head-text{min-width:0;flex:1}',
      '.dt-title{margin:0;font-size:20px;line-height:1.3;font-weight:600}',
      '.dt-sub{margin:4px 0 0;color:var(--dsw-alias-label-secondary,#b8b8b8);font-size:13px}',
      '.dt-head-actions{display:flex;gap:8px;flex:none;align-items:center}',
      '.dt-btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;min-height:30px;padding:5px 12px;',
      '  border:1px solid var(--dsw-alias-border-l2,#3a3a3a);border-radius:8px;background:transparent;',
      '  color:var(--dsw-alias-label-primary,#ededed);font:inherit;font-size:12px;line-height:18px;cursor:pointer;white-space:nowrap}',
      '.dt-btn:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover,rgba(255,255,255,.06))}',
      '.dt-btn:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary,#2f6bff);outline-offset:2px}',
      '.dt-btn:disabled{opacity:.5;cursor:not-allowed}',
      '.dt-btn-primary{background:var(--dsw-alias-button-primary-fill,#2f6bff);border-color:transparent;',
      '  color:var(--dsw-alias-label-primary-foreground,#ffffff);font-weight:600}',
      '.dt-btn-primary:hover:not(:disabled){background:var(--dsw-alias-button-primary-hover,#2456d8)}',
      '.dt-btn-danger{background:var(--dsw-alias-state-error-primary,#f2555a);border-color:transparent;',
      '  color:var(--dsw-alias-label-primary-foreground,#ffffff);font-weight:600}',
      '.dt-btn-danger:hover:not(:disabled){filter:brightness(.94)}',
      '.dt-btn-ghost{border-color:transparent;min-height:26px;padding:3px 8px;font-size:11px;color:var(--dsw-alias-label-secondary,#b8b8b8)}',
      '.dt-btn-ghost:hover:not(:disabled){color:var(--dsw-alias-label-primary,#ededed)}',
      '.dt-card-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(290px,1fr));gap:14px;padding:4px 24px 20px}',
      '.dt-card{display:flex;flex-direction:column;gap:10px;min-width:0;padding:16px;',
      '  border:1px solid var(--dsw-alias-border-l2,#3a3a3a);border-radius:var(--dsw-radius-lg,14px);',
      '  background:var(--dsw-alias-bg-layer-1,#1f1f1f)}',
      '.dt-card-head{display:flex;align-items:center;gap:12px;min-width:0}',
      '.dt-avatar{flex:none;display:inline-flex;align-items:center;justify-content:center;width:40px;height:40px;',
      '  border-radius:50%;background:var(--dsw-alias-interactive-bg-hover,rgba(255,255,255,.08));',
      '  color:var(--dsw-alias-label-primary,#ededed);font-size:20px;line-height:1}',
      '.dt-card-name-wrap{flex:1;min-width:0}',
      '.dt-card-name{display:flex;align-items:center;gap:8px;min-width:0;font-size:15px;font-weight:600}',
      '.dt-card-name-text{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '.dt-badge{flex:none;padding:1px 6px;border:1px solid var(--dsw-alias-border-l2,#3a3a3a);border-radius:999px;',
      '  color:var(--dsw-alias-label-secondary,#b8b8b8);font-size:10px;font-weight:400;line-height:16px}',
      '.dt-card-title{margin-top:2px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;',
      '  color:var(--dsw-alias-label-secondary,#b8b8b8);font-size:12px}',
      '.dt-card-id{margin-top:2px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;',
      '  color:var(--dsw-alias-label-tertiary,#8b8b8b);font-size:11px;',
      '  font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace}',
      '.dt-card-desc{margin:0;color:var(--dsw-alias-label-secondary,#b8b8b8);font-size:13px;line-height:1.55;',
      '  white-space:pre-wrap;overflow-wrap:anywhere}',
      '.dt-card-warn{color:var(--dsw-alias-state-error-primary,#f2555a);font-size:12px;overflow-wrap:anywhere}',
      '.dt-card-tools{display:flex;flex-wrap:wrap;gap:6px}',
      '.dt-chip{padding:2px 8px;border-radius:999px;background:var(--dsw-alias-interactive-bg-hover,rgba(255,255,255,.08));',
      '  color:var(--dsw-alias-label-secondary,#b8b8b8);font-size:11px;line-height:16px}',
      '.dt-card-actions{display:flex;gap:8px;margin-top:auto;padding-top:2px}',
      '.dt-banner{display:flex;align-items:center;gap:10px;margin:0 24px 12px;padding:9px 12px;border-radius:10px;',
      '  border:1px solid var(--dsw-alias-border-l2,#3a3a3a);font-size:12px;line-height:1.5;overflow-wrap:anywhere}',
      '.dt-banner.is-error{color:var(--dsw-alias-state-error-primary,#f2555a);',
      '  border-color:color-mix(in srgb,var(--dsw-alias-state-error-primary,#f2555a) 35%,transparent)}',
      '.dt-banner.is-warn{color:var(--dsw-alias-state-warn-primary,#d98a00);',
      '  border-color:color-mix(in srgb,var(--dsw-alias-state-warn-primary,#d98a00) 35%,transparent)}',
      '.dt-banner-text{flex:1;min-width:0}',
      '.dt-empty{padding:48px 24px;text-align:center;color:var(--dsw-alias-label-secondary,#b8b8b8)}',
      '.dt-empty-title{margin-bottom:6px;color:var(--dsw-alias-label-primary,#ededed);font-size:15px;font-weight:600}',
      '.dt-foot{padding:0 24px 20px;color:var(--dsw-alias-label-tertiary,#8b8b8b);font-size:11px;overflow-wrap:anywhere}',
      '.dt-note{color:var(--dsw-alias-label-tertiary,#8b8b8b);font-size:11px;line-height:1.5}',
      '.dt-error{color:var(--dsw-alias-state-error-primary,#f2555a);font-size:12px;line-height:1.5;overflow-wrap:anywhere}',
      '.dt-modal-backdrop{position:fixed;inset:0;z-index:2147483500;display:flex;align-items:center;justify-content:center;',
      '  padding:24px;background:rgba(0,0,0,.45)}',
      '.dt-modal{display:flex;flex-direction:column;width:min(720px,100%);max-height:min(90vh,920px);min-height:0;',
      '  border:1px solid var(--dsw-alias-border-l2,#3a3a3a);border-radius:16px;',
      '  background:var(--dsw-alias-bg-layer-2,#252525);color:var(--dsw-alias-label-primary,#ededed);',
      '  box-shadow:0 18px 50px rgba(0,0,0,.45);overflow:hidden}',
      '.dt-modal-sm{width:min(440px,100%)}',
      '.dt-modal-head{display:flex;align-items:center;gap:12px;flex:none;padding:14px 18px;',
      '  border-bottom:1px solid var(--dsw-alias-border-l2,#3a3a3a)}',
      '.dt-modal-title{flex:1;min-width:0;font-size:15px;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '.dt-form{display:flex;flex-direction:column;flex:1;min-height:0}',
      '.dt-modal-body{display:flex;flex-direction:column;gap:14px;flex:1;min-height:0;overflow:auto;padding:18px 20px}',
      '.dt-modal-foot{display:flex;justify-content:flex-end;gap:8px;flex:none;padding:12px 20px;',
      '  border-top:1px solid var(--dsw-alias-border-l2,#3a3a3a);background:var(--dsw-alias-bg-layer-1,#1f1f1f)}',
      '.dt-icon-btn{display:inline-flex;align-items:center;justify-content:center;flex:none;width:28px;height:28px;',
      '  padding:0;border:0;border-radius:8px;background:transparent;color:var(--dsw-alias-label-secondary,#b8b8b8);',
      '  font:inherit;font-size:18px;line-height:1;cursor:pointer}',
      '.dt-icon-btn:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(255,255,255,.08));',
      '  color:var(--dsw-alias-label-primary,#ededed)}',
      '.dt-icon-btn:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary,#2f6bff);outline-offset:2px}',
      '.dt-form-grid{display:grid;grid-template-columns:1fr 1fr;gap:12px 14px}',
      '.dt-field{display:flex;flex-direction:column;gap:5px;min-width:0}',
      '.dt-field.is-wide{grid-column:1/-1}',
      '.dt-label{color:var(--dsw-alias-label-secondary,#b8b8b8);font-size:12px;font-weight:600}',
      '.dt-hint{color:var(--dsw-alias-label-tertiary,#8b8b8b);font-size:11px;line-height:1.5}',
      '.dt-input,.dt-textarea,.dt-select{width:100%;font:inherit;color:var(--dsw-alias-label-primary,#ededed);',
      '  background:var(--dsw-alias-bg-base,#1b1b1b);border:1px solid var(--dsw-alias-border-l2,#3a3a3a);',
      '  border-radius:8px;padding:7px 9px;outline:none}',
      '.dt-input:focus,.dt-textarea:focus,.dt-select:focus{border-color:var(--dsw-alias-state-business-primary,#2f6bff);',
      '  box-shadow:0 0 0 3px color-mix(in srgb,var(--dsw-alias-state-business-primary,#2f6bff) 18%,transparent)}',
      '.dt-input:disabled,.dt-textarea:disabled,.dt-select:disabled{opacity:.6}',
      '.dt-textarea{min-height:70px;line-height:1.5;resize:vertical}',
      '.dt-textarea.is-tall{min-height:170px}',
      '.dt-tools-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(190px,1fr));gap:8px}',
      '.dt-tool{display:flex;align-items:flex-start;gap:8px;padding:8px 10px;',
      '  border:1px solid var(--dsw-alias-border-l2,#3a3a3a);border-radius:8px;cursor:pointer}',
      '.dt-tool:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(255,255,255,.06))}',
      '.dt-tool input{margin:2px 0 0;flex:none}',
      '.dt-tool-text{display:flex;flex-direction:column;gap:2px;min-width:0}',
      '.dt-tool-name{font-size:12px;font-weight:600}',
      '.dt-tool-desc{color:var(--dsw-alias-label-tertiary,#8b8b8b);font-size:11px}',
      '.dt-bot-summary{display:flex;align-items:flex-start;gap:10px;min-width:0;padding:10px 12px;',
      '  border:1px solid var(--dsw-alias-border-l2,#3a3a3a);border-radius:10px;',
      '  background:var(--dsw-alias-bg-layer-1,#1f1f1f)}',
      '.dt-bot-summary .dt-avatar{width:32px;height:32px;font-size:16px}',
      '.dt-bot-summary-text{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px}',
      '.dt-bot-summary-name{display:flex;align-items:center;gap:8px;font-size:13px;font-weight:600}',
      '.dt-bot-summary-title{color:var(--dsw-alias-label-secondary,#b8b8b8);font-size:12px}',
      '.dt-bot-summary-desc{color:var(--dsw-alias-label-secondary,#b8b8b8);font-size:12px;line-height:1.5;',
      '  white-space:pre-wrap;overflow-wrap:anywhere}',
      '.dt-workbench{display:flex;flex-direction:column;height:100%;min-height:0;',
      '  background:var(--dsw-alias-bg-base,#1b1b1b);color:var(--dsw-alias-label-primary,#ededed);',
      '  font-size:13px;line-height:1.55}',
      '.dt-wb-head{display:flex;align-items:center;gap:12px;flex:none;padding:10px 16px;',
      '  border-bottom:1px solid var(--dsw-alias-border-l2,#3a3a3a)}',
      '.dt-wb-title{flex:none;font-size:16px;font-weight:600;white-space:nowrap}',
      '.dt-wb-spacer{flex:1;min-width:0}',
      '.dt-wb-ws{display:flex;align-items:center;gap:8px;min-width:0;color:var(--dsw-alias-label-secondary,#b8b8b8);font-size:12px}',
      '.dt-wb-select{width:auto;max-width:240px;padding:5px 8px;font-size:12px}',
      '.dt-notice{display:flex;align-items:flex-start;gap:10px;flex:none;padding:8px 16px;',
      '  border-bottom:1px solid color-mix(in srgb,var(--dsw-alias-state-error-primary,#f2555a) 28%,transparent);',
      '  background:color-mix(in srgb,var(--dsw-alias-state-error-primary,#f2555a) 8%,transparent);',
      '  color:var(--dsw-alias-state-error-primary,#f2555a);font-size:12px;line-height:1.5;overflow-wrap:anywhere}',
      '.dt-notice-text{flex:1;min-width:0}',
      '.dt-columns{display:flex;align-items:stretch;gap:12px;flex:1;min-height:0;overflow-x:auto;padding:12px}',
      '.dt-column{display:flex;flex-direction:column;flex:1 1 420px;min-width:380px;min-height:0;overflow:hidden;',
      '  border:1px solid var(--dsw-alias-border-l2,#3a3a3a);border-radius:12px;background:var(--dsw-alias-bg-layer-1,#1f1f1f)}',
      '.dt-column-head{display:flex;align-items:center;gap:8px;flex:none;min-width:0;padding:8px 10px;',
      '  border-bottom:1px solid var(--dsw-alias-border-l2,#3a3a3a)}',
      '.dt-column .dt-avatar{width:28px;height:28px;font-size:15px}',
      '.dt-column-meta{display:flex;flex-direction:column;flex:1;min-width:0}',
      '.dt-column-name{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:12px;font-weight:600}',
      '.dt-column-title{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;',
      '  color:var(--dsw-alias-label-tertiary,#8b8b8b);font-size:11px}',
      '.dt-column-status{display:inline-flex;align-items:center;gap:5px;flex:none;',
      '  color:var(--dsw-alias-label-secondary,#b8b8b8);font-size:11px;white-space:nowrap}',
      '.dt-dot{display:inline-block;flex:none;width:7px;height:7px;border-radius:50%;',
      '  background:var(--dsw-alias-state-idle-primary,#8b8b8b)}',
      '.dt-dot.is-running{background:var(--dsw-alias-state-business-primary,#2f6bff)}',
      '.dt-dot.is-waiting{background:var(--dsw-alias-state-warn-primary,#d98a00)}',
      '.dt-column-actions{display:flex;gap:4px;flex:none}',
      '.dt-column-body{display:flex;flex:1;min-height:0}',
      '.dt-column-conv{display:flex;flex:1;min-width:0;min-height:0}',
      '.dt-column-conv>*{flex:1;min-width:0;min-height:0}',
      '.dt-column-error{padding:16px;color:var(--dsw-alias-state-error-primary,#f2555a);font-size:12px;line-height:1.5;overflow-wrap:anywhere}',
      '.dt-column-loading{padding:16px;color:var(--dsw-alias-label-tertiary,#8b8b8b);font-size:12px}',
      '.dt-view-label{display:inline-flex;align-items:center;gap:3px;max-width:100%;min-width:0;margin:0;padding:0;',
      '  border:none;border-radius:var(--dsw-radius-sm);background:transparent;color:inherit;font:inherit;line-height:inherit;',
      '  cursor:pointer;white-space:nowrap}',
      '.dt-view-label-text{min-width:0;overflow:hidden;text-overflow:ellipsis}',
      '@media (hover:hover){.dt-view-label:hover{color:var(--dsw-alias-label-primary)}}',
      '.dt-view-label:focus-visible{outline:var(--dsw-focus-ring-width,2px) solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:1px}',
      '.dt-mode-trigger{display:inline-flex;align-items:center;gap:3px;flex:none;height:20px;padding:0 5px;box-sizing:border-box;',
      '  border:none;border-radius:var(--dsw-radius-sm);background:transparent;color:var(--dsw-alias-label-tertiary);',
      '  font:inherit;font-size:11px;line-height:16px;cursor:pointer;white-space:nowrap}',
      '@media (hover:hover){.dt-mode-trigger:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}}',
      '.dt-mode-trigger:focus-visible{outline:var(--dsw-focus-ring-width,2px) solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:1px}',
      '.dt-mode-trigger.is-rail{width:36px;height:36px;padding:0;justify-content:center;border-radius:999px}',
      '.dt-mode-menu{position:fixed;z-index:2147483600;display:flex;flex-direction:column;gap:1px;padding:4px;',
      '  background:var(--dsw-alias-bg-layer-1);border:0.5px solid var(--dsw-alias-border-l2);',
      '  border-radius:var(--dsw-radius-md);box-shadow:0 8px 24px rgba(0,0,0,.28)}',
      '.dt-mode-item{display:flex;align-items:center;justify-content:space-between;gap:10px;height:28px;padding:0 8px;',
      '  box-sizing:border-box;border:none;border-radius:var(--dsw-radius-sm);background:transparent;',
      '  color:var(--dsw-alias-label-primary);font:inherit;font-size:12px;line-height:18px;cursor:pointer;text-align:left;white-space:nowrap}',
      '@media (hover:hover){.dt-mode-item:hover{background:var(--dsw-alias-interactive-bg-hover)}}',
      '.dt-mode-item.is-active{color:var(--dsw-alias-state-business-primary)}',
      '.dt-mode-check{flex:none;font-size:11px;line-height:16px}',
      '.dt-talents-toggle{display:inline-flex;align-items:center;gap:6px;height:28px;padding:0 7px;box-sizing:border-box;',
      '  border:none;border-radius:var(--dsw-radius-sm);background:transparent;color:var(--dsw-alias-label-secondary);',
      '  font:inherit;font-size:12px;line-height:18px;cursor:pointer;white-space:nowrap}',
      '.dt-talents-toggle.is-active{color:var(--dsw-alias-state-business-primary)}',
      '@media (hover:hover){.dt-talents-toggle:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}}',
      '.dt-talents-toggle:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:2px}',
      '.dt-talents-toggle-name{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0;max-width:140px;line-height:18px}',
      '.dt-talents{display:flex;flex-direction:column;height:100%;min-height:0;box-sizing:border-box;padding:6px 8px 12px;overflow:auto}',
      '.dt-talents-head{display:flex;align-items:center;gap:4px;flex:none;padding:2px 0 6px;min-width:0}',
      '.dt-talents-title{display:flex;align-items:center;flex:1;min-width:0;margin:0;font-size:12px;line-height:18px;font-weight:600;',
      '  color:var(--dsw-alias-label-secondary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '.dt-talents.is-rail{padding:4px 4px 8px}',
      '.dt-talents.is-rail .dt-talents-head{gap:2px;justify-content:center}',
      '.dt-talents.is-rail .dt-talents-title{flex:none;justify-content:center}',
      '.dt-talents.is-rail .dt-talents-action{display:none}',
      '.dt-talents.is-rail .dt-chat{justify-content:center}',
      '.dt-talents.is-rail .dt-chat-open{justify-content:center;padding:6px 0}',
      '.dt-talents.is-rail .dt-chat-main,.dt-talents.is-rail .dt-chat-new{display:none}',
      '.dt-talents.is-rail .dt-subchats{display:none}',
      '.dt-talents.is-rail .dt-talents-empty{padding:8px 2px;font-size:10px;line-height:1.4}',
      '.dt-talents-action{display:inline-flex;align-items:center;justify-content:center;flex:none;width:24px;height:24px;',
      '  padding:0;border:none;border-radius:var(--dsw-radius-sm);background:transparent;',
      '  color:var(--dsw-alias-label-secondary);cursor:pointer}',
      '@media (hover:hover){.dt-talents-action:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}}',
      '.dt-talents-action:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:1px}',
      '.dt-chat-list{display:flex;flex-direction:column;gap:2px;flex:none}',
      '.dt-bot-group{display:flex;flex-direction:column;min-width:0}',
      '.dt-subchats{display:flex;flex-direction:column;gap:1px;margin:1px 0 2px 24px;padding-left:12px;',
      '  border-left:1px solid var(--dsw-alias-border-l2)}',
      '.dt-subchat{display:flex;align-items:center;min-width:0;min-height:28px;border-radius:var(--dsw-radius-sm)}',
      '@media (hover:hover){.dt-subchat:hover{background:var(--dsw-alias-interactive-bg-hover)}}',
      '.dt-subchat.is-current{background:var(--dsw-alias-interactive-bg-active);box-shadow:inset 2px 0 0 var(--dsw-alias-state-business-primary)}',
      '.dt-subchat-open{display:flex;align-items:center;justify-content:space-between;gap:8px;flex:1;min-width:0;',
      '  padding:4px 8px;border:none;border-radius:inherit;background:transparent;color:inherit;font:inherit;',
      '  text-align:left;cursor:pointer;outline:none}',
      '.dt-subchat-open:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:-2px}',
      '.dt-subchat-delete{display:inline-flex;align-items:center;justify-content:center;flex:none;width:24px;height:24px;',
      '  margin-right:3px;padding:0;border:none;border-radius:var(--dsw-radius-sm);background:transparent;',
      '  color:var(--dsw-alias-label-tertiary);cursor:pointer;opacity:0;transition:opacity .12s ease}',
      '.dt-subchat:hover .dt-subchat-delete,.dt-subchat:focus-within .dt-subchat-delete{opacity:1}',
      '@media (hover:hover){.dt-subchat-delete:hover{background:var(--dsw-alias-state-error-bg,rgba(242,85,90,.14));',
      '  color:var(--dsw-alias-state-error-primary)}}',
      '.dt-subchat-delete:focus-visible{opacity:1;outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:-2px}',
      '@media (hover:none){.dt-subchat-delete{opacity:1}}',
      '.dt-subchat-preview{display:flex;align-items:center;gap:6px;flex:1;min-width:0;overflow:hidden}',
      '.dt-subchat-title{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;',
      '  color:var(--dsw-alias-label-secondary);font-size:12px;line-height:17px}',
      '.dt-subchat-time{flex:none;color:var(--dsw-alias-label-tertiary);font-size:10.5px;line-height:15px;font-variant-numeric:tabular-nums}',
      '.dt-chat{display:flex;align-items:center;gap:2px;border-radius:var(--dsw-radius-sm);min-width:0}',
      '@media (hover:hover){.dt-chat:hover{background:var(--dsw-alias-interactive-bg-hover)}}',
      '.dt-chat-open{display:flex;align-items:center;gap:10px;flex:1;min-width:0;padding:8px;border:none;border-radius:inherit;',
      '  background:transparent;color:inherit;font:inherit;text-align:left;cursor:pointer;outline:none}',
      '.dt-chat-open:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:-2px}',
      '.dt-chat.is-current{background:var(--dsw-alias-interactive-bg-active);box-shadow:inset 2px 0 0 var(--dsw-alias-state-business-primary)}',
      '.dt-chat.is-broken{opacity:.55;cursor:default}',
      '.dt-chat.is-broken .dt-chat-open{cursor:default}',
      '.dt-chat.is-opening{opacity:.75}',
      '.dt-chat-new{display:inline-flex;align-items:center;justify-content:center;flex:none;width:26px;height:26px;margin-right:4px;',
      '  padding:0;border:none;border-radius:var(--dsw-radius-sm);background:transparent;color:var(--dsw-alias-label-tertiary);',
      '  cursor:pointer;opacity:0;transition:opacity .12s ease}',
      '.dt-chat:hover .dt-chat-new,.dt-chat:focus-within .dt-chat-new{opacity:1}',
      '@media (hover:hover){.dt-chat-new:hover{background:var(--dsw-alias-interactive-bg-active);color:var(--dsw-alias-label-primary)}}',
      '.dt-chat-new:focus-visible{opacity:1;outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:-2px}',
      '@media (hover:none){.dt-chat-new{opacity:1}}',
      '.dt-bot-head .dt-chat-new{opacity:1}',
      '.dt-chat-avatar{flex:none;display:inline-flex;align-items:center;justify-content:center;width:36px;height:36px;',
      '  border-radius:50%;background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary);font-size:18px;line-height:1}',
      '.dt-chat-main{display:flex;flex-direction:column;gap:2px;flex:1;min-width:0}',
      '.dt-chat-top{display:flex;align-items:baseline;gap:6px;min-width:0}',
      '.dt-chat-name{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;',
      '  font-size:13px;line-height:18px;font-weight:600;color:var(--dsw-alias-label-primary)}',
      '.dt-chat-time{flex:none;font-size:10.5px;line-height:15px;color:var(--dsw-alias-label-tertiary);font-variant-numeric:tabular-nums}',
      '.dt-chat-preview{display:flex;align-items:center;gap:5px;min-width:0;overflow:hidden;',
      '  color:var(--dsw-alias-label-tertiary);font-size:12px;line-height:17px}',
      '.dt-chat-preview-text{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '.dt-chat-dot{display:inline-block;flex:none;width:6px;height:6px;border-radius:50%;background:var(--dsw-alias-state-idle-primary)}',
      '.dt-chat-dot.is-waiting{background:var(--dsw-alias-state-warn-primary)}',
      '.dt-chat-spinner{display:inline-flex;align-items:center;justify-content:center;flex:none;width:12px;height:12px;',
      '  color:var(--dsw-alias-label-tertiary);transform-origin:center;animation:dt-chat-spin 1.2s linear infinite}',
      // 圆环用 SVG 画：非整数 DPR / 缩放下，CSS border 圆环会被像素取整成椭圆。
      '.dt-chat-spinner svg{display:block;width:100%;height:100%;overflow:visible}',
      '.dt-chat-spinner circle{fill:none;stroke:currentColor;stroke-width:1.5;shape-rendering:geometricPrecision}',
      '.dt-chat-spinner-track{opacity:.25}',
      '.dt-chat-spinner-arc{stroke-linecap:round;stroke-dasharray:23.56 7.86}',
      '@keyframes dt-chat-spin{to{transform:rotate(360deg)}}',
      '@media (prefers-reduced-motion:reduce){.dt-chat-spinner{animation-duration:6s}}',
      '.dt-talents-empty{display:flex;flex-direction:column;gap:6px;padding:18px 10px;color:var(--dsw-alias-label-tertiary);',
      '  font-size:11.5px;line-height:17px;text-align:center;overflow-wrap:anywhere}',
      '.dt-talents-error{display:flex;align-items:flex-start;gap:8px;flex:none;padding:8px 8px 6px;',
      '  color:var(--dsw-alias-state-error-primary);font-size:11.5px;line-height:17px;overflow-wrap:anywhere}',
      '.dt-talents-link{display:inline-flex;align-items:center;justify-content:center;align-self:center;min-height:24px;',
      '  padding:0 6px;border:none;border-radius:var(--dsw-radius-sm);background:transparent;',
      '  color:var(--dsw-alias-state-business-primary);font:inherit;font-size:11.5px;line-height:17px;cursor:pointer;white-space:nowrap}',
      '@media (hover:hover){.dt-talents-link:hover{background:var(--dsw-alias-interactive-bg-hover)}}',
      '@media (max-width:720px){.dt-head{flex-direction:column}.dt-head-actions{align-self:stretch}.dt-form-grid{grid-template-columns:1fr}',
      '  .dt-columns{padding:8px;gap:8px}.dt-column{min-width:min(360px,90vw);flex-basis:min(420px,90vw)}}',
    ].join('\n')

    // ── 入口 ────────────────────────────────────────────────────────────────

    return {
      name: 'dsh-bots',
      inject: ['slots'],
      apply: function (ctx) {
        var t = fallbackT
        var locale = ctx.get('locale')
        if (locale !== undefined && locale !== null && typeof locale.register === 'function') {
          try {
            ctx.effect(function () { return locale.register(NS, STRINGS) }, 'dsh-bots: dictionaries')
            if (typeof locale.bind === 'function') t = locale.bind(NS)
          } catch (error) {
            // HMR 重挂时词典已经在了，沿用现有注册
          }
        }

        injectStyles(ctx)
        var face = createFace(ctx)
        var faceInjected = function () { return { face: face } }

        ctx.effect(function () {
          if (typeof setInterval !== 'function') return function () {}
          var timer = setInterval(function () {
            try {
              var pending = face.reconcileMainSession()
              if (pending && typeof pending.catch === 'function') {
                pending.catch(function (error) { console.warn('[dsh-bots] reconcile tick failed', error) })
              }
            } catch (error) {
              console.warn('[dsh-bots] reconcile tick failed', error)
            }
          }, 1000)
          return function () { clearInterval(timer) }
        }, 'dsh-bots: main session reconciliation')

        // Talents 侧栏：标题下拉或底部开关决定是否用人才对话列表盖住工作区浏览器。
        var talentsBrowserDispose = null
        function installTalentsBrowser() {
          if (talentsBrowserDispose !== null) return true
          var failed = false
          var dispose = ctx.slots.inject('sidebar.workspaces', function () {
            try {
              return ctx.slots.register({
                name: 'sidebar.workspaces',
                priority: -1,
                locale: NS,
                inject: faceInjected,
              }, TalentsBrowser)
            } catch (error) {
              failed = true
              console.warn('[dsh-bots] talents browser mount failed', error)
              return function () {}
            }
          })
          if (failed) {
            talentsBrowserDispose = null
            return false
          }
          talentsBrowserDispose = dispose
          return true
        }
        function uninstallTalentsBrowser() {
          if (talentsBrowserDispose === null) return true
          try {
            talentsBrowserDispose()
          } catch (error) {
            console.warn('[dsh-bots] talents browser unmount failed', error)
          }
          talentsBrowserDispose = null
          return true
        }
        TALENTS_MOUNT.on = installTalentsBrowser
        TALENTS_MOUNT.off = uninstallTalentsBrowser
        ctx.effect(function () {
          return function () {
            uninstallTalentsBrowser()
            TALENTS_MOUNT.on = null
            TALENTS_MOUNT.off = null
            TALENTS_STATE = { mode: false, headerMenu: false }
            talentsViewMenuClose()
          }
        }, 'dsh-bots: talents mode teardown')

        // 工作台列内容：绑定在列所属的 SessionProvider 上。
        ctx.effect(function () {
          return ctx.slots.inject('talent.column', function () {
            return ctx.slots.register({
              name: 'talent.column',
              locale: NS,
              inject: function () { return { openWorkspace: face.openWorkspace } },
            }, ColumnConversation)
          })
        }, 'dsh-bots: workbench column')

        ctx.effect(function () {
          return ctx.slots.inject('main', function () {
            return ctx.slots.register({
              name: 'main',
              key: MARKET_PANEL,
              locale: NS,
              inject: faceInjected,
            }, MarketPage)
          })
        }, 'dsh-bots: market panel')

        ctx.effect(function () {
          return ctx.slots.inject('main', function () {
            return ctx.slots.register({
              name: 'main',
              key: WORKBENCH_PANEL,
              locale: NS,
              inject: faceInjected,
              children: { 'talent.column': { kind: 'single', scope: 'session' } },
            }, WorkbenchPage)
          })
        }, 'dsh-bots: workbench panel')

        ctx.effect(function () {
          return ctx.slots.inject('sidebar.panellist', function () {
            return ctx.slots.register({
              name: 'sidebar.panellist',
              id: MARKET_PANEL,
              order: 30,
              label: function () { return t('panel.market') },
              locale: NS,
            }, MarketIcon)
          })
        }, 'dsh-bots: market sidebar entry')

        ctx.effect(function () {
          return ctx.slots.inject('sidebar.panellist', function () {
            return ctx.slots.register({
              name: 'sidebar.panellist',
              id: WORKBENCH_PANEL,
              order: 31,
              label: function () { return t('panel.workbench') },
              locale: NS,
            }, WorkbenchIcon)
          })
        }, 'dsh-bots: workbench sidebar entry')

        // 侧栏标题的下拉入口；没有这两个槽的 dsh 版本会自动退回底部开关。
        ctx.effect(function () {
          return ctx.slots.inject('sidebar.workspaces.header.label', function () {
            return ctx.slots.register({
              name: 'sidebar.workspaces.header.label',
              locale: NS,
            }, function (props) {
              return h(TalentsViewLabel, Object.assign({}, props, { t: t }))
            })
          })
        }, 'dsh-bots: talents view label')

        ctx.effect(function () {
          return ctx.slots.inject('sidebar.workspaces.header.action', function () {
            return ctx.slots.register({
              name: 'sidebar.workspaces.header.action',
              id: 'dsh-bots-talents-view-switch',
              order: 20,
              locale: NS,
            }, function (props) {
              return h(TalentsRailSwitch, Object.assign({}, props, { t: t }))
            })
          })
        }, 'dsh-bots: talents view switch')

        ctx.effect(function () {
          return ctx.slots.inject('sidebar.footer.action', function () {
            return ctx.slots.register({
              name: 'sidebar.footer.action',
              id: 'dsh-bots-talents',
              order: 10,
              label: function () { return t('talents.toggle') },
              locale: NS,
            }, TalentsToggle)
          })
        }, 'dsh-bots: talents toggle')

        try {
          if (readLocal(TALENTS_MODE_KEY) === '1') talentsModeSet(true)
        } catch (error) {
          console.warn('[dsh-bots] restore talents mode failed', error)
        }
      },
    }
  },
})
