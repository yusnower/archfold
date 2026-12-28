# @archfold/jsd

[![npm version](https://img.shields.io/npm/v/%40archfold%2Fjsd?color=cb3837)](https://www.npmjs.com/package/@archfold/jsd)
[![GitHub](https://img.shields.io/badge/GitHub-yusnower%2Farchfold-181717?logo=github)](https://github.com/yusnower/archfold)
[![Install Skill via skills.sh](https://img.shields.io/badge/skills.sh-archfold--doc-green)](https://skills.sh/yusnower/archfold)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://github.com/yusnower/archfold/blob/main/LICENSE)

**Archfold `jsd`** 官方开源导出包：提供类型安全的架构图 DSL 原语、完整 IDE 代码提示（IntelliSense）、单文件纯 `jsd` 导出器、多文件拓扑合图工具与 `archfold-jsd` CLI。

> Official TypeScript/JavaScript SDK for **[Archfold](https://github.com/yusnower/archfold)** — author entire system architectures (data models, container topology, service flows, and stages) in `.ts` / `.js` files with full IDE autocomplete, then emit clean `jsd` or Markdown (` ```jsd `) with one command.

## 什么是 Archfold？

[Archfold](https://github.com/yusnower/archfold) 是一套用 Markdown `jsd` 代码块描述系统架构的受限声明式 JavaScript 子集，以 **卡片（`card`）**、**字段（`field` / `slot`）**、**连线（`.to()` / `.self()`）** 与 **阶段（`step`）** 四类原语统一表达：

- **多模数据模型 / ER 图**：PostgreSQL、MySQL、MongoDB、Redis 字段级外键引用与嵌套结构；
- **基础设施与服务拓扑**：K8s 集群容器归属、预设复用（`card.preset`）、服务节点与标签；
- **分阶段业务流程**：同步调用、异步 MQ / Webhook 虚线回调、内部处理环与服务穿透库表字段。

使用 `@archfold/jsd`，你可以在自己的代码仓库里通过一个 `.ts` / `.js` 文件（或拆分多个模块文件）维护全量架构信息，享受 VS Code / Cursor / WebStorm / Neovim 的完整自动补全与静态类型检查。

## 相关链接

- GitHub 开源仓库：<https://github.com/yusnower/archfold>
- 完整 `jsd` 语法规范：<https://github.com/yusnower/archfold/blob/main/skills/archfold-doc/references/jsd-spec.md>
- 常见建模范式：<https://github.com/yusnower/archfold/blob/main/skills/archfold-doc/references/patterns.md>
- 单文件全量架构示例：<https://github.com/yusnower/archfold/blob/main/examples/full-architecture.ts>
- 更多 Markdown 示例：<https://github.com/yusnower/archfold/tree/main/examples>
- 问题反馈与建议：<https://github.com/yusnower/archfold/issues>

---

## 安装

```bash
# npm
npm install -D @archfold/jsd

# pnpm
pnpm add -D @archfold/jsd

# yarn
yarn add -D @archfold/jsd

# bun
bun add -d @archfold/jsd
```

零运行时依赖，同时支持 ESM（`import`）与 CommonJS（`require`），兼容 TypeScript 与纯 JavaScript（`// @ts-check`）。

---

## 使用方式

### 方式一：单文件直接 `import` 撰写全量架构（推荐）

在任意 `.ts` 或 `.js` 文件中引入原语，IDE 会自动补全卡片配置、8 种色系、字段类型、`user.id` / `card.$("to")` 字段锚点与 `.to()` / `.self()` 流转链：

```ts
// architecture.ts
import { card, field, step } from '@archfold/jsd'

const cluster = card({
  name: '生产集群',
  kind: 'K8S · CLUSTER',
  tone: 'blue',
  container: true,
})

const K8s = card.preset({ in: cluster, tone: 'blue' })
const PgTable = card.preset({ in: cluster, kind: 'PG · TABLE', tone: 'indigo' })

const client = card({ name: '客户端', kind: 'CLIENT' })
const api = K8s({ name: '订单 API', kind: 'K8S · SERVICE' })
const orderSvc = K8s({
  name: '订单服务',
  kind: 'K8S · DEPLOYMENT',
  badges: ['×3 Pods'],
})

const user = PgTable({
  name: '用户表',
  fields: {
    id: field('uuid', { key: true }),
    email: field('text'),
  },
})

const preOrder = PgTable({
  name: '预订单表',
  fields: {
    id: field('uuid', { key: true }),
    userId: field(user.id, { badge: 'FK' }),
    status: field('text', { default: 'PENDING' }),
  },
})

step(
  { title: '① 预下单直写字段', tone: 'blue' },
  client
    .to('https', api)
    .to('grpc', orderSvc, '校验与落库')
    .self('幂等检查')
    .to('write', preOrder.status, '初始化 PENDING'),
)
```

使用内置 CLI 一键导出纯 `jsd` 或 Markdown（` ```jsd `）文档：

```bash
# 输出纯 jsd 到标准输出
npx archfold-jsd emit architecture.ts

# 导出带标题的 Markdown 文档
npx archfold-jsd emit architecture.ts --title "订单系统架构" -o docs/architecture.md
```

> **提示（TypeScript 严格模式下的同卡自引用）**：若卡片需要在自身 `fields` 内引用自己（如 `parentId: field(() => comment.id)`），可使用 `.js` + `// @ts-check`，或在 `.ts` 中标注 `const comment: AnyCardHandle = card({ ... })` 并使用 `comment.$('id')`——`archfold-jsd emit` 会自动剥离顶层 `: AnyCardHandle` 类型标注。

### 方式二：零 `import` 单文件全局提示（直接复制粘贴）

在纯 `.js` 文件顶部添加一行三斜杠引用（或在 `tsconfig.json` 的 `compilerOptions.types` 加入 `"@archfold/jsd/globals"`）：

```js
// @ts-check
/// <reference types="@archfold/jsd/globals" />

const user = card({
  name: '用户',
  kind: 'PG · TABLE',
  tone: 'indigo',
  fields: {
    id: field('uuid', { key: true }),
    email: field('text'),
  },
})

const order = card({
  name: '订单',
  kind: 'PG · TABLE',
  tone: 'blue',
  fields: {
    id: field('uuid', { key: true }),
    userId: field(user.id, { badge: 'FK' }),
  },
})

step('① 下单', user.to('https', order, '创建订单'))
```

### 方式三：多文件模块化拆分与拓扑合图

大型系统可按 `cluster.ts`、`models/user.ts`、`models/order.ts`、`flows/checkout.ts` 拆分，使用标准 ES `import` / `export` 获得跨文件类型推导，再通过 CLI 或 API 按依赖拓扑合并为单份 `jsd`：

```bash
npx archfold-jsd compose ./arch --title "全量系统架构" -o docs/architecture.md
```

```ts
import { composeJsdSources, formatJsdMarkdown } from '@archfold/jsd'

const jsd = composeJsdSources({
  'cluster.ts': clusterSource,
  'models/user.ts': userSource,
  'models/order.ts': orderSource,
  'flows/checkout.ts': checkoutSource,
})

const markdown = formatJsdMarkdown(jsd, { title: '全量系统架构' })
```

---

## API 与 CLI 速查

### DSL 原语
- `card(options)` — 声明服务、库表、容器等卡片。
- `card.preset(defaults)` — 创建可复用的预设构造器（`kind`、`in`、`cluster`、`badges`、`tone`、`container`、`desc`、`footer`）。
- `field(typeOrRef, options?)` / `slot(typeOrRef, options?)` — 声明基础类型字段或卡片/字段引用。
- `step(titleOrConfig, chain, ...chains)` / `step(titleOrConfig, [chain, ...chains])` — 聚合一条或多条流转链为有序阶段。

### 源码导出与合并工具
- `stripJsdModuleSyntax(source, options?)` — 剥离 `import`、`export`、`/// <reference />`、`// @ts-check` 与顶层 TS 变量类型标注，输出纯 `jsd`。
- `composeJsdSources(files, options?)` — 按相对导入拓扑排序并合并多份 JS/TS 模块源码。
- `extractRelativeImports(source)` — 提取模块内的相对路径导入列表。
- `formatJsdMarkdown(jsdSource, options?)` — 将纯 `jsd` 包装为带可选标题与说明的 Markdown ` ```jsd ` 代码块。

### 常量与子路径导出
- `JSD_TONES`、`COMMON_FIELD_TYPES`、`COMMON_CARD_KINDS`、`COMMON_FLOW_TAGS`
- `@archfold/jsd/types` — 仅类型导出，包含全部 TypeScript 接口与工具类型。
- `@archfold/jsd/globals` — 全局类型声明（`card`、`field`、`slot`、`step`）。

### CLI（`archfold-jsd`）
- `archfold-jsd emit <file> [-o <out>] [--markdown] [--title <title>] [--keep-ts-check]`
- `archfold-jsd compose <file-or-dir...> [-o <out>] [--markdown] [--title <title>] [--no-headers]`

---

## 配合 AI 编程工具（Agent Skill）

如果你也在使用 Claude Code、Codex、Cursor、OpenCode 等 AI 编程工具，可以同时安装 Archfold 官方 Agent Skill：

```bash
npx skills add yusnower/archfold
```

详见 [Archfold GitHub 仓库](https://github.com/yusnower/archfold)。

## License

[MIT](https://github.com/yusnower/archfold/blob/main/LICENSE) © 2026 [yusnower](https://github.com/yusnower)
