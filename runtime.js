/**
 * Host 插件和 preset 里的 HR 工具插件之间的共享入口。
 *
 * 不用 Cordis 服务是因为 HR 工具装在 preset 作用域里，HMR 重载后注入的
 * 服务在某些时序下取不到；globalThis + Symbol.for 在模块被重新加载后也还是
 * 同一个 manager。
 */

const MANAGER_KEY = Symbol.for('dsh-bots.talent-manager')

export function setTalentManager(manager) {
  globalThis[MANAGER_KEY] = manager
}

export function currentTalentManager() {
  return globalThis[MANAGER_KEY]
}

export function clearTalentManager(manager) {
  if (globalThis[MANAGER_KEY] === manager) delete globalThis[MANAGER_KEY]
}
