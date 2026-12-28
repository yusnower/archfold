# Archfold

[![Install via skills.sh](https://img.shields.io/badge/skills.sh-install-green)](https://skills.sh/yusnower/archfold)
[![npm @archfold/jsd](https://img.shields.io/badge/npm-%40archfold%2Fjsd-cb3837)](packages/jsd)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

用 Markdown 中的 `jsd` 代码块描述架构图。`jsd` 采用受限声明式 JavaScript 子集，以卡片、字段、连线与阶段四类原语统一表达数据模型、服务拓扑与业务流程，既适合由 AI 编程工具通过 Agent Skill 稳定生成，也支持通过 `@archfold/jsd` NPM 包在 IDE 中单文件 / 多文件编写全量架构并获得完整代码提示。

## 开源能力一览

- **`@archfold/jsd` 导出包（`packages/jsd`）**：零运行时依赖，支持 `npm` / `pnpm` / `yarn` / `bun` 安装；提供 `card`、`field`、`slot`、`step` 运行时原语、与规范对齐的 TypeScript 类型提示、`stripJsdModuleSyntax` / `composeJsdSources` / `formatJsdMarkdown` 以及 `archfold-jsd` CLI。
- **`archfold-doc` Agent Skill（`skills/archfold-doc`）**：可通过 `npx skills` 安装，附带完整 `jsd` 语法规范与常见建模范式。
- **类型声明与范本**：提供独立类型声明 `types/archfold-jsd.d.ts`，以及多模数据、K8S 订阅、服务穿透库表字段和单文件 TypeScript 完整架构示例。

---

## 安装 `@archfold/jsd` 导出包（推荐用于代码编写与智能提示）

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

### 方式一：单文件直接 `import` 撰写全量架构（完整代码提示）

在任意 `.ts` 或 `.js` 文件中直接引入原语，IDE 会自动补全卡片选项、8 种色系、字段类型、`user.id` / `card.$("path")` 字段锚点与 `.to()` / `.self()` 流转链（完整示例见 [examples/full-architecture.ts](examples/full-architecture.ts)）：

```ts
// architecture.ts
import { card, field, step } from '@archfold/jsd'

const table = card.preset({ kind: 'PG · TABLE', tone: 'indigo' })

const user = table({
  name: '用户',
  fields: {
    id: field('uuid', { key: true }),
    email: field('text'),
  },
})

const order = table({
  name: '订单',
  fields: {
    id: field('uuid', { key: true }),
    userId: field(user.id, { badge: 'FK' }),
    status: field('text', { default: 'PENDING' }),
  },
})

const api = card({ name: '订单服务', kind: 'K8S · SERVICE', tone: 'blue' })

step(
  '① 创建订单',
  api.self('校验参数').to('write', order.status, '写入 PENDING'),
)
```

写完后可直接用内置 CLI 导出纯 `jsd` 或 Markdown（` ```jsd `）：

```bash
# 导出纯 jsd（可直接粘贴到 Archfold）
npx archfold-jsd emit architecture.ts

# 导出带标题的 Markdown 文档
npx archfold-jsd emit architecture.ts --title "订单系统架构" -o docs/architecture.md
```

### 方式二：零 `import` 单文件全局提示（写完直接粘贴）

在纯 `.js` 文件顶部加一行三斜杠引用（或在 `tsconfig.json` 的 `compilerOptions.types` 加入 `"@archfold/jsd/globals"`）：

```js
// @ts-check
/// <reference types="@archfold/jsd/globals" />

const user = card({
  name: '用户',
  kind: 'PG · TABLE',
  tone: 'indigo',
  fields: {
    id: field('uuid', { key: true }),
    name: field('text'),
  },
})
```

### 方式三：多文件模块化拆分与拓扑合图

大型项目可按 `models/`、`services/`、`flows/` 拆分多个文件并通过相对 `import` 引用彼此，再一键按依赖拓扑合并为单份 `jsd`：

```bash
npx archfold-jsd compose ./arch --title "全量系统架构" -o docs/architecture.md
```

完整 API 与 CLI 说明见 [packages/jsd/README.md](packages/jsd/README.md)。

---

## 安装 Skill

### 推荐：通过 `npx skills` 安装

使用 [skills CLI](https://github.com/vercel-labs/skills)（[skills.sh](https://skills.sh) 生态，Node.js 22.20+）安装，自动识别或选择 Claude Code、Codex、Cursor、OpenCode、Kimi Code 等支持的 AI 编程工具：

```bash
# 交互式安装（推荐）：选择 archfold-doc 与目标 Agent、安装范围
npx skills add yusnower/archfold

# 只安装 archfold-doc 并指定目标 Agent
npx skills add yusnower/archfold --skill archfold-doc -a codex
npx skills add yusnower/archfold --skill archfold-doc -a claude-code
npx skills add yusnower/archfold --skill archfold-doc -a cursor
npx skills add yusnower/archfold --skill archfold-doc -a opencode

# 安装到用户级全局（跨项目可用）
npx skills add yusnower/archfold --skill archfold-doc -g

# 仅预览仓库中的 Skill，不安装
npx skills add yusnower/archfold --list
```

安装后项目内通常位于 `.agents/skills/archfold-doc/`（或对应工具的 skills 目录），全局安装位于用户级 skills 目录；CLI 会写入 `skills-lock.json` 便于复现。之后可让 AI 新开会话，再提出“用 Archfold 设计评论系统数据模型”或“生成 K8S 三阶段订阅架构图”等请求。

```bash
# 检查与更新已安装 Skill
npx skills check
npx skills update

# 卸载
npx skills remove archfold-doc
```

> 安装后的 Skill 包自包含 `SKILL.md` 与 `references/`；仓库根目录的 `examples/`、`types/` 与 `packages/jsd/` 仍可在 GitHub 查阅。

### 离线或手动安装

从本仓库复制或符号链接整个 `archfold-doc` 目录到所用 AI 编程工具的 skills 目录（保留 `SKILL.md` 与 `references/` 相对结构）：

```bash
# 复制（将 <TOOL_SKILLS_DIR> 换成工具的 skills 目录）
cp -R skills/archfold-doc <TOOL_SKILLS_DIR>/

# 或在仓库根目录建立符号链接
ln -s "$(pwd)/skills/archfold-doc" <TOOL_SKILLS_DIR>/archfold-doc

# 已克隆本仓库后，也可从本地路径安装（把 <archfold> 换成克隆目录）
npx skills add <archfold>/skills --skill archfold-doc -a codex
```

常见 skills 目录包括 `~/.agents/skills`、`~/.claude/skills` 或项目级 `.agents/skills` / `.claude/skills`；以具体工具文档为准。

安装后让工具重新发现 skills，再提出“用 Archfold 设计评论系统数据模型”或“生成 K8S 三阶段订阅架构图”等请求。AI 应加载 Skill，输出 Markdown 说明和 ` ```jsd ` 代码块。完整规则见 [jsd 语言规范](skills/archfold-doc/references/jsd-spec.md)。

## 仓库结构

```text
archfold/
├── README.md
├── LICENSE
├── package.json                      # pnpm workspace 根脚本
├── pnpm-workspace.yaml
├── .github/workflows/
│   ├── validate-skill.yml            # CI：Skill 校验 + @archfold/jsd 构建与测试
│   └── publish-jsd.yml               # CD：推送版本 tag 自动发布 @archfold/jsd 到 npm
├── packages/jsd/                     # 可发布至 npm 的 @archfold/jsd 导出包
│   ├── package.json
│   ├── README.md
│   ├── globals.d.ts
│   ├── src/
│   │   ├── index.ts
│   │   ├── types.ts
│   │   ├── runtime.ts
│   │   ├── compose.ts
│   │   └── cli.ts
│   └── test/
├── scripts/
│   └── validate-skill.mjs            # Skill 结构与引用校验
├── skills/archfold-doc/
│   ├── SKILL.md
│   └── references/
│       ├── jsd-spec.md
│       └── patterns.md
├── types/archfold-jsd.d.ts
└── examples/
    ├── full-architecture.ts          # 单文件 import @archfold/jsd 全量架构范本
    ├── comment-data-model.md
    ├── subscription-flow.md
    └── service-to-table.md
```

## 快速示例（Markdown `jsd` 代码块）

````markdown
```jsd
const table = card.preset({ kind: "PG · TABLE", tone: "indigo" })

user = table({
  name: "用户",
  fields: {
    id: field("uuid", { key: true }),
    name: field("text"),
  },
})

comment = table({
  name: "评论",
  fields: {
    id: field("uuid", { key: true }),
    authorId: field(user.id, { badge: "FK" }),
    parentId: field(() => comment.id, { optional: true }),
    content: field("text"),
  },
})
```
````

## 示例与规范

- [单文件 TypeScript 全量架构示例](examples/full-architecture.ts)：直接 `import { card, field, step } from '@archfold/jsd'`，完整代码提示并可一键导出纯 `jsd` / Markdown。
- [评论系统多模数据建模](examples/comment-data-model.md)：PostgreSQL、Redis、MongoDB、公共字段展开与自引用。
- [K8S 订阅三阶段流程](examples/subscription-flow.md)：容器归属、预设、内部处理、异步回传与字段写入。
- [服务调用穿透库表字段](examples/service-to-table.md)：服务流转直达字段锚点，并保留字段引用线。
- [完整 jsd 规范](skills/archfold-doc/references/jsd-spec.md)：求值语义、白名单、参数边界、错误码与正反例。
- [常见建模范式](skills/archfold-doc/references/patterns.md)：场景选择、建模要点与易错点。
- [TypeScript 类型声明](types/archfold-jsd.d.ts)：供 IDE 与 AI 查阅接口形态。

## 开发、校验与发布

```bash
# 安装依赖并构建、类型检查、运行测试与 Skill 校验
pnpm install
pnpm run validate

# 单独校验 SKILL.md 元数据、相对引用与示例围栏
node scripts/validate-skill.mjs

# 预览将发布到 npm 的包内容
cd packages/jsd && npm pack --dry-run

# 自动发版（推荐）：更新版本号、提交并推送 tag，触发 GitHub Actions 自动发布 npm 与 GitHub Release
pnpm --filter @archfold/jsd exec npm version patch --no-git-tag-version
git add packages/jsd/package.json && git commit -m "chore(jsd): release v0.1.1"
git tag v0.1.1 && git push && git push origin v0.1.1
```

修改 `SKILL.md`、`references/`、示例或 `packages/jsd` 后请运行 `pnpm run validate`；CI 会在 push / PR 时自动执行全部检查（`.github/workflows/validate-skill.yml`）。

## 许可

本项目采用 [MIT License](LICENSE)，版权所有 © 2026 yusnower。
