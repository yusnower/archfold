import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import {
  COMMON_CARD_KINDS,
  COMMON_FIELD_TYPES,
  COMMON_FLOW_TAGS,
  JSD_TONES,
  card,
  composeJsdSources,
  extractRelativeImports,
  field,
  formatJsdMarkdown,
  slot,
  step,
  stripJsdModuleSyntax,
} from '../dist/esm/index.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const cliPath = path.resolve(__dirname, '../dist/esm/cli.js')
const require = createRequire(import.meta.url)

test('ESM runtime proxies support cards, presets, field ports, $(), and flow chains', () => {
  assert.equal(JSD_TONES.length, 8)
  assert.ok(COMMON_FIELD_TYPES.includes('uuid'))
  assert.ok(COMMON_CARD_KINDS.includes('PG · TABLE'))
  assert.ok(COMMON_FLOW_TAGS.includes('https'))

  const PgTable = card.preset({ kind: 'PG · TABLE', tone: 'indigo', badges: ['Primary'] })
  const user = PgTable({
    id: 'user',
    name: '用户',
    badges: ['PII'],
    fields: {
      id: field('uuid', { key: true }),
      profile: {
        email: slot('text'),
      },
    },
  })

  assert.equal(user.__jsdKind, 'card')
  assert.equal(user.__jsdId, 'user')
  assert.equal(user.id.__jsdKind, 'fieldPort')
  assert.equal(user.id.cardId, 'user')
  assert.equal(user.id.path, 'id')
  assert.equal(user.profile.email.path, 'profile.email')
  assert.equal(user.$('profile.email').path, 'profile.email')
  assert.equal(user.$('to').path, 'to')

  const order = card({
    id: 'order',
    name: '订单',
    fields: {
      id: field('uuid', { key: true }),
      userId: field(user.id, { badge: 'FK' }),
    },
  })

  const chain = user.to('https', order, 'Create order').self('Validate').call('write', order.id)
  assert.equal(chain.__jsdKind, 'flowChain')

  const stage = step({ title: '① 下单', tone: 'blue' }, chain)
  assert.equal(stage.__jsdKind, 'step')
  assert.equal(stage.title, '① 下单')
})

test('CJS require("@archfold/jsd") works identically to ESM import', () => {
  const cjs = require('../dist/cjs/index.js')
  assert.equal(typeof cjs.card, 'function')
  assert.equal(typeof cjs.card.preset, 'function')
  assert.equal(typeof cjs.field, 'function')
  assert.equal(typeof cjs.slot, 'function')
  assert.equal(typeof cjs.step, 'function')
  assert.equal(typeof cjs.stripJsdModuleSyntax, 'function')
  assert.equal(typeof cjs.composeJsdSources, 'function')
  assert.equal(typeof cjs.formatJsdMarkdown, 'function')

  const svc = cjs.card({ id: 'svc', name: 'Service' })
  assert.equal(svc.__jsdKind, 'card')
  assert.equal(svc.$('status').path, 'status')
})

test('stripJsdModuleSyntax removes imports, exports, reference directives, and @ts-check without touching string literals', () => {
  const input = `// @ts-check
/// <reference types="@archfold/jsd/globals" />
import {
  card,
  field,
  step,
} from '@archfold/jsd'
import type { ToneName } from '@archfold/jsd/types'
import '@archfold/jsd/globals' // side effect comment

export const user = card({
  name: "import from 'fake'",
  desc: "export default should stay untouched inside string",
  fields: {
    id: field('uuid', { key: true }),
  },
})

export const api: AnyCardHandle = card({
  name: 'API',
  kind: 'GATEWAY',
})

step('① Read', api.to('sql', user.id, 'fetch user'))

export { user, api }
export default {
  user,
  api,
}
`

  const stripped = stripJsdModuleSyntax(input)
  assert.doesNotMatch(stripped, /^\s*import\b/m)
  assert.doesNotMatch(stripped, /^\s*export\b/m)
  assert.doesNotMatch(stripped, /@ts-check/)
  assert.doesNotMatch(stripped, /<reference/)
  assert.doesNotMatch(stripped, /AnyCardHandle/)
  assert.match(stripped, /const user = card\(/)
  assert.match(stripped, /const api = card\(/)
  assert.match(stripped, /name: "import from 'fake'"/)
  assert.match(stripped, /desc: "export default should stay untouched inside string"/)
  assert.match(stripped, /step\('① Read', api\.to\('sql', user\.id, 'fetch user'\)\)/)

  // Verify stripTsCheck: false preserves // @ts-check
  const kept = stripJsdModuleSyntax('// @ts-check\nconst a = card({ name: "A" })\n', {
    stripTsCheck: false,
  })
  assert.match(kept, /^\/\/ @ts-check/)
})

test('extractRelativeImports ignores non-relative imports, comments, and strings', () => {
  const src = `
// import { nope } from './commented.js'
import { card } from '@archfold/jsd'
import { prod } from '../cluster.js'
import { user } from './user.ts'
import './side-effect.js'
const note = "import { x } from './in-string.js'"
`
  assert.deepEqual(extractRelativeImports(src), ['../cluster.js', './user.ts', './side-effect.js'])
})

test('composeJsdSources orders modules topologically by relative imports', () => {
  const combined = composeJsdSources({
    'flows/checkout.ts': `
import { step } from '@archfold/jsd'
import { gateway } from '../services/gateway.js'
import { order } from '../models/order.js'

step('① 下单', gateway.to('write', order.status, '写入 PENDING'))
`,
    'models/order.ts': `
import { card, field } from '@archfold/jsd'
import { user } from './user.js'
import { prod } from '../cluster.js'

export const order = card({
  name: '订单表',
  kind: 'PG · TABLE',
  in: prod,
  fields: {
    id: field('uuid', { key: true }),
    userId: field(user.id),
    status: field('text', { default: 'PENDING' }),
  },
})
`,
    'services/gateway.ts': `
import { card } from '@archfold/jsd'
import { prod } from '../cluster.js'

export const gateway = card({
  name: 'API 网关',
  kind: 'GATEWAY',
  in: prod,
  tone: 'emerald',
})
`,
    'models/user.ts': `
import { card, field } from '@archfold/jsd'
import { prod } from '../cluster.js'

export const user = card({
  name: '用户表',
  kind: 'PG · TABLE',
  in: prod,
  fields: {
    id: field('uuid', { key: true }),
    email: field('text'),
  },
})
`,
    'cluster.ts': `
import { card } from '@archfold/jsd'

export const prod = card({
  name: '生产集群',
  kind: 'K8S · CLUSTER',
  container: true,
})
`,
  })

  assert.ok(combined.indexOf('cluster.ts') < combined.indexOf('models/user.ts'))
  assert.ok(combined.indexOf('models/user.ts') < combined.indexOf('models/order.ts'))
  assert.ok(combined.indexOf('models/order.ts') < combined.indexOf('flows/checkout.ts'))
  assert.doesNotMatch(combined, /^\s*import\b/m)
  assert.doesNotMatch(combined, /^\s*export\b/m)
})

test('formatJsdMarkdown wraps pure jsd in a fenced code block', () => {
  const md = formatJsdMarkdown('const a = card({ name: "A" })', {
    title: '系统架构',
    description: '核心服务拓扑',
  })
  assert.equal(
    md,
    '# 系统架构\n\n核心服务拓扑\n\n```jsd\nconst a = card({ name: "A" })\n```\n',
  )
})

test('CLI emit and compose commands produce clean jsd and markdown files', () => {
  const tmpDir = mkdtempSync(path.join(os.tmpdir(), 'archfold-jsd-cli-'))
  try {
    const singleFile = path.join(tmpDir, 'architecture.ts')
    writeFileSync(
      singleFile,
      `import { card, field, step } from '@archfold/jsd'

const user = card({
  name: '用户',
  kind: 'PG · TABLE',
  fields: { id: field('uuid', { key: true }) },
})
const api = card({ name: 'API', kind: 'GATEWAY' })
step('① 查询', api.to('sql', user.id))
`,
      'utf8',
    )

    const emitted = execFileSync(process.execPath, [cliPath, 'emit', singleFile], {
      encoding: 'utf8',
    })
    assert.doesNotMatch(emitted, /import\s+\{/)
    assert.match(emitted, /const user = card\(/)
    assert.match(emitted, /step\('① 查询', api\.to\('sql', user\.id\)\)/)

    const mdOut = path.join(tmpDir, 'out/architecture.md')
    execFileSync(
      process.execPath,
      [cliPath, 'emit', singleFile, '--title', '完整架构', '-o', mdOut],
      { encoding: 'utf8' },
    )
    const mdContent = readFileSync(mdOut, 'utf8')
    assert.match(mdContent, /^# 完整架构\n\n```jsd\n/)
    assert.match(mdContent, /\n```\n$/)

    // Multi-file compose directory test
    const modDir = path.join(tmpDir, 'arch')
    execFileSync('mkdir', ['-p', modDir])
    writeFileSync(
      path.join(modDir, 'flow.ts'),
      `import { step } from '@archfold/jsd'\nimport { a, b } from './cards.js'\nstep('① Call', a.to('https', b))\n`,
      'utf8',
    )
    writeFileSync(
      path.join(modDir, 'cards.ts'),
      `import { card } from '@archfold/jsd'\nexport const a = card({ name: 'A' })\nexport const b = card({ name: 'B' })\n`,
      'utf8',
    )

    const composed = execFileSync(process.execPath, [cliPath, 'compose', modDir, '--no-headers'], {
      encoding: 'utf8',
    })
    assert.ok(composed.indexOf("const a = card({ name: 'A' })") < composed.indexOf("step('① Call'"))
  } finally {
    rmSync(tmpDir, { recursive: true, force: true })
  }
})
