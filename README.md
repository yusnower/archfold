# Archfold

[![Install via skills.sh](https://img.shields.io/badge/skills.sh-install-green)](https://skills.sh/yusnower/archfold)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

用 Markdown 中的 `jsd` 代码块描述架构图。`jsd` 采用受限声明式 JavaScript 子集，以卡片、字段、连线与阶段四类原语统一表达数据模型、服务拓扑与业务流程，适合由 AI 编程工具通过 Agent Skill 稳定生成。

## v0.0.1 范围

- 提供可安装的 `archfold-doc` Agent Skill、完整语法规范与常见建模范式。
- 提供 TypeScript 类型声明，以及多模数据、K8S 订阅、服务穿透库表字段三个范本。
- 聚焦单篇 Markdown 内的自包含 `jsd` 代码块。

本版本不包含多文档项目合图、跨文档引用、流程分组扩展、多人协同、自由拖拽编辑器或图形渲染引擎实现。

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

> 安装后的 Skill 包自包含 `SKILL.md` 与 `references/`；仓库根目录的 `examples/` 与 `types/` 仍可在 GitHub 查阅。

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

常见 skills 目录包括 `~/.codex/skills`、`~/.claude/skills`、`~/.agents/skills` 或项目级 `.agents/skills` / `.claude/skills`；以具体工具文档为准。

安装后让工具重新发现 skills，再提出“用 Archfold 设计评论系统数据模型”或“生成 K8S 三阶段订阅架构图”等请求。AI 应加载 Skill，输出 Markdown 说明和 ` ```jsd ` 代码块。完整规则见 [jsd 语言规范](skills/archfold-doc/references/jsd-spec.md)。

## 仓库结构

```text
archfold/
├── README.md
├── LICENSE
├── .github/workflows/
│   └── validate-skill.yml            # CI：Skill 结构校验 + npx 发现验证
├── scripts/
│   └── validate-skill.mjs            # Skill 结构与引用校验
├── skills/archfold-doc/
│   ├── SKILL.md
│   └── references/
│       ├── jsd-spec.md
│       └── patterns.md
├── types/archfold-jsd.d.ts
└── examples/
    ├── comment-data-model.md
    ├── subscription-flow.md
    └── service-to-table.md
```

## 快速示例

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

- [评论系统多模数据建模](examples/comment-data-model.md)：PostgreSQL、Redis、MongoDB、公共字段展开与自引用。
- [K8S 订阅三阶段流程](examples/subscription-flow.md)：容器归属、预设、内部处理、异步回传与字段写入。
- [服务调用穿透库表字段](examples/service-to-table.md)：服务流转直达字段锚点，并保留字段引用线。
- [完整 jsd 规范](skills/archfold-doc/references/jsd-spec.md)：求值语义、白名单、参数边界、错误码与正反例。
- [常见建模范式](skills/archfold-doc/references/patterns.md)：场景选择、建模要点与易错点。
- [TypeScript 类型声明](types/archfold-jsd.d.ts)：供 IDE 与 AI 查阅接口形态。

## 校验与贡献

```bash
# 校验 SKILL.md 元数据、相对引用与示例围栏
node scripts/validate-skill.mjs
```

修改 `SKILL.md`、`references/` 或示例后请运行上述脚本；确保每个 `jsd` 代码块至少声明一张卡片，且所有相对链接存在。CI 会在 push / PR 时执行同一检查（`.github/workflows/validate-skill.yml`）。

## 许可

本项目采用 [MIT License](LICENSE)，版权所有 © 2026 yusnower。
