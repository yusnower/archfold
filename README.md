# Archfold

Archfold 用 Markdown 中的 `jsd` 代码块描述架构图。`jsd` 采用受限声明式 JavaScript 子集，以卡片、字段、连线和阶段四类原语统一表达数据模型、服务拓扑与业务流程，适合由 AI 编程工具稳定生成。

## v0.0.1 范围

- 提供可安装的 `archfold-doc` Agent Skill、完整语法规范与常见建模范式。
- 提供 TypeScript 类型声明，以及多模数据、K8S 订阅、服务穿透库表字段三个范本。
- 聚焦单篇 Markdown 内的自包含 `jsd` 代码块。

本版本不包含多文档项目合图、跨文档引用、流程分组扩展、多人协同、自由拖拽编辑器或图形渲染引擎实现。

## 仓库结构

```text
archfold/
├── README.md
├── LICENSE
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

## 安装 Skill

将整个 `skills/archfold-doc` 目录复制或符号链接到所用 AI 编程工具的 skills 目录，保留其中的 `SKILL.md` 与 `references/` 相对结构。目标目录名称以具体工具为准，常见形式包括 `~/.codex/skills`、`~/.claude/skills` 或项目级 `.agents/skills`。

```bash
# 复制（将 <TOOL_SKILLS_DIR> 换成工具的 skills 目录）
cp -R skills/archfold-doc <TOOL_SKILLS_DIR>/

# 或建立符号链接（建议在仓库根目录执行，使用绝对路径更稳妥）
ln -s "$(pwd)/skills/archfold-doc" <TOOL_SKILLS_DIR>/archfold-doc
```

安装后让工具重新发现 skills，再提出“用 Archfold 设计评论系统数据模型”或“生成 K8S 三阶段订阅架构图”等请求。AI 应加载 Skill，输出 Markdown 说明和 ` ```jsd ` 代码块。完整规则见 [jsd 语言规范](skills/archfold-doc/references/jsd-spec.md)。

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

## 许可

本项目采用 [MIT License](LICENSE)，版权所有 © 2026 yusnower。
