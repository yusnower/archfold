---
name: archfold-doc
description: 使用 Archfold 的 jsd 受限声明式语法编写、修订或审查 Markdown 架构文档与架构图，适用于数据模型与 ER/SQL/Redis/MongoDB 建模、K8s 与微服务调用流程、服务拓扑、容器归属、字段级引用和业务流转。当用户要求设计、梳理、生成或更新架构设计文档，并希望用可渲染的 jsd 代码块表达时使用。Use when creating or updating architecture docs and diagrams with jsd (data models, service flows, K8s, schema).
license: MIT
metadata:
  author: yusnower
  version: "0.0.1"
  homepage: "https://github.com/yusnower/archfold"
---

# Archfold 架构文档

在 Markdown 中用说明文字交代背景、取舍与约束，用 ` ```jsd ` 代码块声明架构模型。`jsd` 是受限声明式 JavaScript 子集，只用于描述结构、引用与流转，不生成可执行脚本。

## 何时使用

- 用户要求设计、梳理、生成或修改系统架构文档、数据模型、服务拓扑或业务流程，并希望结果能直接渲染为架构图。
- 需要把 SQL / Redis / MongoDB 数据模型、K8s 工作负载与三阶段调用流程、服务穿透库表字段等统一表达在同一篇 Markdown 中。
- 需要新增或调整 ` ```jsd ` 代码块，或排查 `jsd` 语法错误（如 `UNKNOWN_CARD_OPTION`、`SELF_FIELD_CYCLE`、`EMPTY_STEP`）。

## 不适用

- 普通 Markdown 排版、代码说明、接口文档等不需要架构图的场景。
- v0.0.1 范围外的多文档项目合图、跨文档 `card.ref` / `flow`、多人协同与自由拖拽画布。
- 用户只是询问 JavaScript 语法时，不要把 `jsd` 当作执行型 JS 介绍。

## 输出约定

- 架构模型必须放在语言标识为 `jsd` 的围栏代码块中；普通 JS/TS 示例使用 `js` / `ts`，不要混用。
- 每个 `jsd` 块自包含且至少声明一张顶层绑定卡片；同一篇文档的多个 `jsd` 块独立求值，不跨块引用变量。
- 只使用 `card` / `card.preset`、`field` / `slot`、卡片的 `.to` / `.call` / `.self` / `$` 与 `step`；不写外部模块、控制流、函数或宿主调用。
- 需求信息不足时先说明关键假设，不编造不存在的字段或系统；需要详细边界或错误码时再读取参考文件。

## 写作流程

1. 判断主要表达目标：静态数据关系（数据模型）、有序调用（流程图），或混合图；列出实体、字段、容器归属与关键流转。
2. 需要范式时读取 [references/patterns.md](references/patterns.md)，按场景选择并只保留与当前系统相关的结构。
3. 需要完整的属性白名单、参数边界、错误码或正反例时读取 [references/jsd-spec.md](references/jsd-spec.md)；该文件是唯一语法依据。
4. 先声明公共字段对象、`card.preset` 与全部卡片，再写 `.to()` / `.self()` / `step()`。前向字段引用和下方父容器使用受限延迟箭头 `() => ref`。
5. 输出前按下方自检清单逐项检查；说明文字只解释意图、关键取舍与约束，不复述代码逐行内容。

## 四原语速查

- `card(options)` / `card.preset(defaults)`：声明卡片、字段结构与容器归属；预设仅设置公共外观与 `in` 等属性，派生构造器仍须绑定顶层变量。
- `field(typeOrRef, options?)`（别名 `slot`）：声明基础类型字段，或通过 `FieldPort` / `Card` / `() => ref` 建立引用；`key` / `optional` / `default` / `badge` / `desc` 控制行样式与约束。
- `a.to(tag, target, noteOrOptions?)`（别名 `a.call`）/ `a.self(note, options?)`：返回不可变 `FlowChain`，可继续链式调用；目标可为卡片或字段锚点，同卡内部处理使用 `.self()`。
- `step(titleOrConfig, ...chains)`：把一条或多条流转链归入有序阶段；阶段内按书写顺序自动编号（如 `①.1`、`①.2`）。

## 硬性约束

- 顶层仅允许单次变量绑定、流程表达式和注释；禁止解构、重复绑定和覆盖 `card` / `field` / `slot` / `step`。
- 所有 `card(...)` 与预设构造器调用必须绑定顶层变量，禁止匿名内联卡片。
- 禁止控制流（`if` / `for` / `switch`）、运算符、模板插值、函数 / 类 / `new` / `this`、`async` / `await`、动态属性与下标、外部模块与宿主对象。
- 任意对象层级禁止 `__proto__` / `prototype` / `constructor`；调用参数不使用展开。
- 字段必须放在 `fields` 内：叶子值用 `field(...)`，嵌套分组用非空普通对象（最多 6 层）；保留字段名 `to` / `call` / `self` / `$` 通过 `card.$("path")` 访问。
- `in` 只能指向卡片（可用 `() => parent` 前向引用）；`.to()` 起点必须是卡片，目标只能是已声明的卡片或字段锚点，不支持箭头目标；不得连接同卡（改用 `.self()`）或祖先容器与后代之间连线。
- `step()` 至少消费一条 `FlowChain`；同一链只能被延长或被一个 `step` 消费一次。

## 最小示例

```jsd
const table = card.preset({ kind: "PG · TABLE", tone: "indigo" })

user = table({
  name: "用户",
  fields: {
    id: field("uuid", { key: true }),
    email: field("text"),
  },
})

order = table({
  name: "订单",
  fields: {
    id: field("uuid", { key: true }),
    userId: field(user.id, { badge: "FK" }),
    status: field("text", { default: "PENDING" }),
  },
})
```

## 常见报错与修复

- `EMPTY_MODEL`：块内没有声明卡片；至少添加一张顶层绑定的 `card`。
- `UNKNOWN_CARD_OPTION` / `UNKNOWN_FIELD_OPTION`：出现白名单外属性；先对照 `jsd-spec.md` 的参数表。
- `INVALID_FIELD_ENTRY` / `INVALID_FIELD_SOURCE`：`fields` 内写了裸字符串/数组，或把嵌套对象包进了 `field(...)`。
- `SELF_EDGE_USE_SELF` / `ANCESTOR_DESCENDANT_EDGE`：同卡处理改用 `.self()`；容器与内部后代之间不要直接 `.to()`。
- `SELF_FIELD_CYCLE` / `FIELD_TYPE_CYCLE` / `CONTAINMENT_CYCLE`：检查引用是否指向自身同一行、引用链是否最终落到基础类型、容器归属是否成环。
- `EMPTY_STEP` / `INVALID_STEP_ACTION` / `CHAIN_ALREADY_CONSUMED`：每条 `step` 至少传入一条 `.to()` / `.self()` 链，且同一链不要重复消费。

## 自检清单

- 每个绘图块都标记为 `jsd`，且至少声明一张顶层绑定卡片；没有跨块变量引用。
- 所有选项均在白名单内，字符串长度、参数个数、`tone` 枚举、标量默认值和字段深度合法。
- 所有静态引用路径存在；前向或同卡字段引用使用零参数、单表达式箭头。
- 公共字段通过普通静态对象展开，字段描述符在各卡片独立实例化；没有匿名内联卡片。
- 容器树无自包含或包含环；字段无同一行自环或无基础类型死循环；祖先与后代之间没有流转边。
- 每条流转链的阶段归属明确、编号按书写顺序生成，无空阶段、非法动作或重复消费。

## 参考资料

- [jsd-spec.md](references/jsd-spec.md)：完整语法、白名单、参数边界、错误码与正反例。
- [patterns.md](references/patterns.md)：SQL/Redis/MongoDB 数据建模、K8s 三阶段流程、服务穿透库表字段三种范式。
- 仓库主页：<https://github.com/yusnower/archfold>（完整示例与 TypeScript 类型声明）。
