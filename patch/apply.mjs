#!/usr/bin/env node
// 把 dsh-bots 的两块 DSH 源码补丁打进一份 checkout，重复跑不会叠加。
//
// 用法：
//   node patch/apply.mjs                       默认找 /Users/leeo/Code/deepseek-harness
//   node patch/apply.mjs /path/to/dsh-checkout
//   DSH_REPO=/path/to/dsh-checkout node patch/apply.mjs
//
// 退出码：0 已应用（这次打的或本来就在），1 打不上（打印手工处理办法），2 用法/环境不对。
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))

const PATCHES = [
  {
    label: '侧栏标题插槽',
    file: 'ui-workspace-sidebar-header.patch',
    files: [
      'packages/client/ui-workspace/src/client/contract/slots.ts',
      'packages/client/ui-workspace/src/client/index.ts',
      'packages/client/ui-workspace/src/client/rows/WorkspaceBrowser.tsx',
    ],
    markerFile: 'packages/client/ui-workspace/src/client/contract/slots.ts',
    marker: 'sidebar.workspaces.header.label',
  },
  {
    label: 'hero 换工作区保留 preset',
    file: 'ui-conversation-workspace-preset.patch',
    files: [
      'packages/client/ui-conversation/src/client/apply.ts',
      'packages/client/ui-conversation/src/client/contract/slots.ts',
      'packages/client/ui-conversation/src/client/skeleton/ConversationMainPanel.tsx',
    ],
    markerFile: 'packages/client/ui-conversation/src/client/contract/slots.ts',
    marker: 'keeps the current Session\'s agent role when the pick has to create or reuse another blank Session',
  },
]

const target = resolve(process.argv[2] ?? process.env.DSH_REPO ?? '/Users/leeo/Code/deepseek-harness')

function environmentFailure(message) {
  console.error(`[dsh-bots] ${message}`)
  process.exit(2)
}

for (const patch of PATCHES) {
  if (!existsSync(join(here, patch.file))) {
    environmentFailure(`找不到补丁文件：${join(here, patch.file)}`)
  }
}
for (const packageDir of ['packages/client/ui-workspace', 'packages/client/ui-conversation']) {
  if (!existsSync(join(target, packageDir))) {
    environmentFailure(`${target} 看着不像 dsh 源码仓库（没有 ${packageDir}）`)
  }
}

const git = (...args) => execFileSync('git', args, { cwd: target, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })

function hasMarker(patch) {
  const file = join(target, patch.markerFile)
  return existsSync(file) && readFileSync(file, 'utf8').includes(patch.marker)
}

const missing = PATCHES.filter(patch => !hasMarker(patch))
if (missing.length === 0) {
  console.log(`[dsh-bots] 补丁都已经在 ${target} 里了，不用再打。`)
} else {
  for (const patch of missing) {
    console.log(`[dsh-bots] 正在打：${patch.label}（${patch.file}）`)
    const patchFile = join(here, patch.file)
    /** 先试三方合并（上游漂移时靠它吃掉上下文差异），不行再试老实应用。 */
    const attempts = [
      { label: 'git apply --3way', args: ['apply', '--3way', '--whitespace=nowarn', patchFile] },
      { label: 'git apply', args: ['apply', '--whitespace=nowarn', patchFile] },
    ]
    const errors = []
    let applied = false
    for (const attempt of attempts) {
      try {
        git(...attempt.args)
        // --3way 把结果写进 index；退回来，让补丁以普通的未暂存改动留在工作区，状态看得懂。
        if (attempt.args.includes('--3way')) git('reset', '-q', '--', ...patch.files)
        if (!hasMarker(patch)) {
          throw new Error(`git apply 成功了，但 ${patch.markerFile} 里找不到用来判重的 marker`)
        }
        console.log(`[dsh-bots] 已打入 ${patch.file}（${attempt.label}）。`)
        applied = true
        break
      } catch (error) {
        errors.push(`${attempt.label}:\n${String(error.stderr ?? error.message).trim()}`)
      }
    }
    if (!applied) {
      console.error(`[dsh-bots] 补丁打不上：${patch.file}（${patch.label}）`)
      console.error('')
      console.error(`  1. cd ${target}`)
      console.error(`  2. git apply --3way --reject ${patchFile}`)
      console.error('     会留下 .rej 文件，逐块手工合进目标文件；合并后删掉 .rej，再重新构建。')
      console.error('')
      console.error(errors.join('\n\n'))
      process.exit(1)
    }
  }
}

console.log('[dsh-bots] 接着要重新构建，否则跑的还是旧代码：')
console.log(`  cd ${target} && pnpm --filter @deepseek-ai/dsh-client-ui-workspace run bundle`)
console.log(`  pnpm --filter @deepseek-ai/dsh-client-ui-conversation run bundle`)
console.log('  或者全量：pnpm run build')
process.exit(0)
