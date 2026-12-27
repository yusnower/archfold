# Archfold v0.0.1 jsd 语言规范

本文定义单个 `jsd` 代码块的受限声明式 JavaScript 子集，是手写、AI 生成和 AST 白名单解释的完整依据。代码表面采用 JavaScript 语法，但不执行任意逻辑、控制流或外部 I/O。

## 目录

- 两阶段求值
- 语法白名单与红线
- `card` / `card.preset`
- `field` / `slot`
- `.to` / `.call` / `.self`
- `step`
- 错误码
- 图拓扑与正反例

## 一、执行模型与两阶段求值

### Pass 1：声明收集与表达式树求值

- 自上而下扫描顶层语句，无全局隐式阶段游标。
- 求值字面量、`card.preset(...)`、`card(...)` 和 `fields` 槽位树骨架；将左值变量名绑定为卡片稳定 `id`。
- 求值 `.to()` / `.self()`，生成不可变 `FlowChain`；`step(title, ...chains)` 显式聚合有序阶段。未被 `step` 消费的顶层独立流转链归入隐式单阶段。
- 遇到无参箭头 `() => <RefExpr>` 时不求值，只记录表达式引用与词法作用域。

### Pass 2：延迟引用消解与图拓扑校验

- 所有顶层变量绑定完成后，统一求值挂起的延迟引用。
- 建立 `in` 容器父子树，消解 `field(...)` 引用目标。
- 校验非法包含环、祖先—后代流转边、同字段自环和无基础类型的字段引用死循环。

直接引用只能指向此前已声明的目标；同卡自引用、跨卡前向或双向引用使用延迟箭头。流转不支持延迟目标，必须放在相关卡片声明之后。

## 二、语法白名单与红线

### 2.1 顶层仅允许三类语句

| 类别 | 合法形式 | 边界 |
| --- | --- | --- |
| 变量绑定 | `name = <Expr>`、`const name = <Expr>`、`let name = <Expr>` | 每个标识符只能绑定一次，重复报 `DUPLICATE_BINDING`；禁止解构；左值不能为 `card`、`field`、`slot`、`step`；不支持 `var`。 |
| 流程表达式 | `step("① ...", a.to(...).to(...))`、`step("② ...", a.self(...), b.to(...))`、独立的 `a.to("https", b)` | 推荐显式 `step`；单独写匿名 `card({...})`、空 `step("...")` 或字面量语句非法。 |
| 注释 | `// ...`、`/* ... */` | 可位于任意空白位置，不参与求值。 |

其他顶层语句报 `UNSUPPORTED_STATEMENT`。代码块至少声明一张卡片，否则报 `EMPTY_MODEL`。

### 2.2 表达式白名单

1. **基础字面量**
   - 单引号、双引号字符串，以及不含 `${...}` 的纯静态模板字符串。
   - 十进制有限数值，如 `0`、`3`、`3.14`、`-1`；拒绝 `NaN`、`Infinity`、`BigInt`。
   - `true`、`false`、`null`；可选参数直接省略，不建议显式传 `undefined`。
2. **静态数组 `[e1, e2, ...arr]`**：元素须为白名单表达式；展开目标须为已声明的静态数组变量。
3. **静态对象 `{ k: v, shorthand, ...obj }`**：键只能是静态标识符、字符串或数字字面量，禁止计算键；任何层级禁止 `__proto__`、`prototype`、`constructor`（`BLOCKED_PROPERTY`）。展开目标须为已声明的普通静态对象；禁止展开 `Card`、`FieldPort`、`PresetFn`。公共字段可这样复用：
   ```js
   const timestamps = { createdAt: field("timestamptz") }
   ```
4. **静态属性与下标访问**：支持 `a.b.c`、`a["b"]`，用于字段锚点；下标必须是静态字符串字面量，拒绝 `a[i]`。特殊字符字段可写 `headers["x-trace-id"]`。
5. **受限延迟箭头 `() => <RefExpr>`**：必须零参数、无 `async`、无花括号块体，主体只能是指向 `Card` 或 `FieldPort` 的引用表达式；只能出现在 `field(typeOrRef)` 第 1 参数或 `card({ in })` 的 `in`（含兼容别名 `cluster`）位置，不能绑定为顶层自定义函数。
6. **受限调用**：仅允许 `card(...)`、`card.preset(...)`、`field(...)` / `slot(...)`、`step(...)`、预设返回的 `PresetFn(...)`，以及卡片/流转链的 `.to(...)`、`.call(...)`、`.self(...)` 和卡片的 `.$(path)`。所有函数调用参数禁止 `...args` 展开；`step` 的变参和 `FlowChain[]` 形式除外于“传入多个链”的语义，但仍不能写 `step(title, ...chains)` 动态展开数组。

### 2.3 红线

以下语法即使在 JavaScript 中合法也一律拒绝：

- 控制流和分支：`if / else`、`switch`、`for / while`、`try / catch`、三元运算符、逻辑短路 `&& / || / ??`。
- 自定义逻辑和状态修改：`function`、`class`、`new`、`this`、`async / await`、算术或字符串拼接运算符 `+ - * / %`、模板插值、对象属性动态写入。
- 外部模块和宿主环境：`import / export`、`require`、`window`、`globalThis`、`process`、`eval`、`Function`。
- 动态计算属性、动态下标、非白名单函数调用、参数展开、危险属性键。

## 三、`card(options)` 与 `card.preset(defaults)`

### 3.1 位置、绑定和参数个数

`card(...)` 和 `PresetFn(...)` 必须绑定顶层变量。匿名内联到其他参数（如 `a.to("https", card({...}))`、`in: card({...})`）报 `INLINE_CARD_FORBIDDEN`。

`card(options)` 必须且只能传入一个普通对象。省略 `id` 时使用左值变量名；省略 `name` 时回退到 `id`。显式 `id` 全局唯一，且匹配：

```text
^[A-Za-z_$][A-Za-z0-9_$.-]{0,63}$
```

### 3.2 `CardOptions` 全表

| 属性 | 类型 | 必填 | 边界 |
| --- | --- | --- | --- |
| `id` | `string` | 否 | 稳定 ID，符合上述正则且全局唯一；重复报 `DUPLICATE_CARD_ID`。 |
| `name` | `string` | 否 | 显示主标题，去空白后 1～80 字符。 |
| `kind` | `string` | 否 | 分类短签，1～32 字符；不设固定业务枚举。 |
| `in` | `Card \| (() => Card)` | 否 | 父容器。可引用上方卡片或用 `() => parent` 指向下方卡片；不能为字段、字符串、自身或形成包含环。 |
| `cluster` | 同 `in` | 否 | `in` 的历史兼容别名。 |
| `badges` | `string[]` | 否 | 每项均为非空字符串；数字也须写成字符串，如 `["×3"]`。 |
| `fields` | `FieldsTree` | 否 | 显式结构槽位树；传入非空对象时渲染为结构卡。 |
| `desc` | `string` | 否 | 副标题或职责简述，1～120 字符。 |
| `footer` | `string` | 否 | 底栏约束或状态文本，1～120 字符。 |
| `tone` | `ToneName` | 否 | 仅 `blue`、`indigo`、`purple`、`emerald`、`amber`、`rose`、`cyan`、`slate`，否则 `INVALID_TONE`。 |
| `container` | `boolean` | 否 | 默认 `false`；有子卡时自动成为容器，仅在需要空容器时显式设 `true`。 |

不允许其他顶层属性，报 `UNKNOWN_CARD_OPTION`。例如 `id: field("uuid")` 不能直接放在 `card` 顶层，必须移入 `fields`。

### 3.3 `fields` 结构树

- 每个值只能是 `field(...)` 描述符（叶子）或非空普通对象（嵌套分组）。嵌套分组最多 6 层，超出报 `MAX_FIELD_DEPTH_EXCEEDED`；空分组报 `EMPTY_NESTED_FIELD_GROUP`。
- 裸字符串、数组、`Card` 等不能作为字段值，报 `INVALID_FIELD_ENTRY`；`fields` 自身必须是普通对象，否则报 `INVALID_FIELDS_TREE`。
- 字段锚点支持叶子和分组行，如 `comment.id`、`doc.snapshot`、`doc.snapshot.clientIp`。
- `to`、`call`、`self`、`$` 是卡片保留成员。它们仍可在 `fields` 中声明，但外部必须写 `card.$("to")`、`card.$("payload.to")` 获取锚点。
- `field(...)` 返回无状态描述符；挂载到卡片时才实例化为该卡独立的 `FieldPort`。因此普通对象中的公共字段可展开到多张卡，锚点彼此隔离。

### 3.4 `card.preset(defaults)`

- 必须传一个普通对象，只允许 `kind`、`in`、`cluster`、`badges`、`tone`、`container`、`desc`、`footer`。
- 禁止预设 `id`、`name`、`fields` 或其他未知属性，报 `PRESET_INVALID_OPTION`。
- 返回 `PresetFn(options?)`，其调用仍须绑定顶层变量；`options` 遵循 `CardOptions`。
- 合并时 `badges` 按 `[...defaults.badges, ...options.badges]` 拼接，其余同名属性由 `options` 覆盖 `defaults`。

## 四、`field(typeOrRef, options?)`（别名 `slot`）

接受 1～2 个参数。第 2 参数若存在必须是普通对象。

### 4.1 第 1 参数的四种形态

| 形态 | 示例 | 规则 |
| --- | --- | --- |
| 类型描述字符串 | `field("uuid")`、`field("string[]")`、`field("decimal(10,2)")` | 去首尾空白后长度 1～64；不限定数据库方言；不产生引用线；空串报 `INVALID_FIELD_TYPE`。 |
| 直接字段锚点 | `field(comment.id)`、`field(doc.snapshot.ip)`、`field(msg.$("to"))` | 目标卡已在此前声明且路径存在；可引用叶子或分组；生成当前字段到目标字段的引用线；不存在报 `MISSING_FIELD_REF`。 |
| 直接整卡引用 | `field(userService)`、`field(comment)` | 目标卡已在此前声明；有字段时默认锚定首行，无字段时锚定卡片边缘；不能引用含子节点的容器，否则 `CONTAINER_FIELD_REF_FORBIDDEN`。 |
| 延迟引用箭头 | `field(() => reply.id)`、`field(() => post.id)` | 用于同卡自引用、跨卡前向或双向引用；Pass 2 必须求得 `FieldPort` 或非容器 `Card`。 |

箭头返回字符串报 `INVALID_LAZY_REF`；带参数、使用块体或不符合单表达式形式报 `INVALID_ARROW_SYNTAX`；求值为 `undefined` 报 `MISSING_FIELD_REF`。

数值、布尔、`null`、数组、普通对象、`PresetFn` 等其他第 1 参数统一报 `INVALID_FIELD_SOURCE`。嵌套对象直接写在 `fields` 内，不能外包 `field()`。

### 4.2 引用语义边界

1. **同卡不同字段合法**：如 `reply.parentReplyId = field(() => reply.id)`；同卡同一字段引用自身报 `SELF_FIELD_CYCLE`。
2. **跨卡表级循环可合法**：引用链最终能落到基础类型字符串即可。若 `a.x = field(() => b.y)` 与 `b.y = field(() => a.x)` 形成无基础类型死循环，报 `FIELD_TYPE_CYCLE`。
3. **不继承目标约束**：引用带 `key` / `badge` / `optional` / `default` 的目标字段，不会让当前字段继承这些配置；当前字段约束只由自己的第 2 参数决定。
4. `optional: true` 的引用线渲染为虚线，强引用为实线。

### 4.3 `FieldOptions`

| 属性 | 类型 | 边界 |
| --- | --- | --- |
| `key` | `boolean` | `true` 时高亮该行；未显式传 `badge` 时默认显示 `PK`。 |
| `optional` | `boolean` | `true` 时字段名追加 `?`；引用线自动为虚线。 |
| `default` | `string \| number \| boolean \| null` | 仅基础标量；对象或数组报 `INVALID_DEFAULT_VALUE`。 |
| `badge` | `string` | 0～12 字符；空串可取消默认 `PK` 或 `REF`。 |
| `desc` | `string` | 字段简述，1～60 字符。 |

未知属性报 `UNKNOWN_FIELD_OPTION`。

## 五、`a.to` / `a.call` 与 `a.self`

### 5.1 起点与返回值

- 起点 `a` 必须是已声明的 `Card`；禁止从 `FieldPort` 发起。
- `.to()` 返回不可变 `FlowChain`，记录之前各跳，链尾为目标所属卡片；继续 `.to()` 时自动以该卡片为起点。目标即使是字段锚点，链尾仍是所属卡片。
- `.self()` 返回 `FlowChain`，链尾保持当前卡片，可在链中穿插：`client.to("https", api).self("本地校验").to("write", db)`。
- 同一 `FlowChain` 只能被消费一次：继续延长会消费旧链并产生新链，或将最终链交给一个 `step`；重复交给多个 `step` 报 `CHAIN_ALREADY_CONSUMED`。

### 5.2 `a.to(tag, target, noteOrOptions?)`

参数个数为 2～3，`.call` 完全等价。

| 参数 | 类型 | 边界 |
| --- | --- | --- |
| `tag` | `string` | 0～24 字符；空串时胶囊只显示步骤编号。 |
| `target` | `Card \| FieldPort` | 必须已声明；可精准指向字段行；不支持延迟箭头，否则 `LAZY_FLOW_TARGET_FORBIDDEN`。 |
| `noteOrOptions` | `string \| ToOptions` | 字符串等价于 `{ note: str }`，备注 1～60 字符。 |

`ToOptions` 只允许：

- `note?: string`：备注，1～60 字符。
- `dashed?: boolean`：`true` 时渲染虚线，常用于 MQ、Webhook、回调。
- `tone?: ToneName`：覆盖本跳颜色。

禁止 `a.to(..., a)` 和 `a.to(..., a.someField)`，报 `SELF_EDGE_USE_SELF`，改用 `.self()`。若 `B` 直接或间接 `in: A`，则 `A` 与 `B` 之间双向 `.to()` 均报 `ANCESTOR_DESCENDANT_EDGE`。

### 5.3 `a.self(note, options?)`

参数个数为 1～2：

- `note`：非空字符串，1～60 字符，描述卡片内部处理。
- `options`：仅 `{ tone?: ToneName }`。

## 六、`step(titleOrConfig, ...chains)`

`step` 是顶层独立流程表达式，参数总数至少为 2。

- `titleOrConfig`：非空标题字符串（1～60 字符），或 `{ title: string, tone?: ToneName, desc?: string }`。标题首字符若为 `①`～`⑳`，提取为阶段短标；否则按出现顺序自动分配。
- 后续可传一条或多条 `FlowChain`，也可传单个 `FlowChain[]`；数组至少含一条。空阶段报 `EMPTY_STEP`。
- 动作只能是 `.to()` / `.call()` / `.self()` 返回的 `FlowChain`；裸 `Card`、字符串等报 `INVALID_STEP_ACTION`。
- 同一阶段内按链参数顺序、链内书写顺序为每跳编号 `<阶段短标>.1`、`.2`……。
- 完全不写 `step` 时，顶层未消费独立链归入隐式无阶段流，按 `1`、`2`、`3`……编号。

```js
// 片段示例：假设 user、orderSvc、order、db、apple、mq、callback 已在前文声明
step("① 生成预订单",
  user.to("https", orderSvc).to("route", order).to("write", db, "写 PENDING")
)

step({ title: "② 等待成功结果", tone: "amber", desc: "先到先得" },
  order.self("本地校验判定成功"),
  apple.to("mq", mq, { dashed: true }).to("deliver", callback, { dashed: true })
)
```

## 七、错误码表

| 错误码 | 触发条件 |
| --- | --- |
| `UNSUPPORTED_STATEMENT` | 顶层出现三类白名单之外的语句。 |
| `DUPLICATE_BINDING` | 同一标识符被重复绑定。 |
| `RESERVED_IDENTIFIER` | 绑定覆盖 `card`、`field`、`slot`、`step`。 |
| `BLOCKED_PROPERTY` | 任意对象层级出现 `__proto__`、`prototype`、`constructor`。 |
| `EMPTY_MODEL` | 代码块未声明任何卡片。 |
| `INLINE_CARD_FORBIDDEN` | `card` 或预设构造器未绑定顶层变量，包括匿名内联。 |
| `DUPLICATE_CARD_ID` | 显式或推导出的卡片 ID 重复。 |
| `INVALID_CARD_ARGS` | `card` / 预设调用参数个数或普通对象形态错误。 |
| `UNKNOWN_CARD_OPTION` | 卡片顶层含未知属性，或把字段摊平到顶层。 |
| `INVALID_CARD_OPTION_TYPE` | 卡片字符串选项类型错误。 |
| `INVALID_BADGES` | `badges` 不是非空字符串组成的数组。 |
| `INVALID_PRESET_ARGS` | `card.preset` 未收到一个普通对象。 |
| `PRESET_INVALID_OPTION` | 预设包含 `id`、`name`、`fields` 或其他未允许属性。 |
| `INVALID_FIELDS_TREE` | `fields` 不是普通键值对象。 |
| `INVALID_FIELD_ENTRY` | 字段值不是 `field` 描述符或非空嵌套对象。 |
| `EMPTY_NESTED_FIELD_GROUP` | 嵌套字段分组为空对象。 |
| `MAX_FIELD_DEPTH_EXCEEDED` | 嵌套分组超过 6 层。 |
| `INVALID_CONTAINER_REF` | `in` / `cluster` 未求得卡片。 |
| `SELF_CONTAINMENT` | 卡片 `in` 指向自身。 |
| `CONTAINMENT_CYCLE` | 容器归属形成循环。 |
| `INVALID_FIELD_TYPE` | 类型字符串为空或超过 64 字符。 |
| `INVALID_FIELD_SOURCE` | `field` 第 1 参数不属于四种合法形态。 |
| `MISSING_FIELD_REF` | 直接或间接字段引用路径不存在，求值为 `undefined`。 |
| `INVALID_LAZY_REF` | 延迟箭头返回的不是卡片或字段锚点。 |
| `INVALID_ARROW_SYNTAX` | 延迟箭头有参数、块体或其他非法形态。 |
| `CONTAINER_FIELD_REF_FORBIDDEN` | 字段引用含子节点的容器。 |
| `SELF_FIELD_CYCLE` | 字段引用同卡的同一字段行。 |
| `FIELD_TYPE_CYCLE` | 字段引用链成环且没有任何基础类型。 |
| `INVALID_FIELD_OPTIONS` | `field` 第 2 参数不是普通对象。 |
| `UNKNOWN_FIELD_OPTION` | 字段配置含未知属性。 |
| `INVALID_DEFAULT_VALUE` | 字段默认值不是基础标量。 |
| `INVALID_ARITY` | 原语或链式方法参数个数不符。 |
| `INVALID_TAG` | `.to()` 的 `tag` 不是字符串。 |
| `MISSING_TARGET` | `.to()` 目标缺失或为 `undefined`。 |
| `INVALID_TARGET` | `.to()` 目标不是卡片或字段锚点。 |
| `LAZY_FLOW_TARGET_FORBIDDEN` | `.to()` 目标使用延迟箭头。 |
| `INVALID_TO_OPTIONS` | `.to()` 第 3 参数不是备注字符串或普通配置对象。 |
| `UNKNOWN_TO_OPTION` | `.to()` 配置含 `note`、`dashed`、`tone` 以外属性。 |
| `INVALID_SELF_NOTE` | `.self()` 备注不是合法非空字符串。 |
| `SELF_EDGE_USE_SELF` | 使用 `.to()` 连接同一张卡片或其字段。 |
| `ANCESTOR_DESCENDANT_EDGE` | 祖先容器与直接或间接后代之间发生流转。 |
| `EMPTY_STEP` | `step` 未提供任何流转链。 |
| `INVALID_STEP_ACTION` | `step` 动作不是 `FlowChain`。 |
| `INVALID_STEP_TITLE` | 阶段标题缺失、为空或首参形态错误。 |
| `CHAIN_ALREADY_CONSUMED` | 同一流转链被重复消费。 |
| `INVALID_TONE` | 卡片、预设、流转或阶段使用非白名单色系。 |

实现可增加更精确的类型诊断，但不能放宽上述语义边界。

## 八、图拓扑合法性汇总

| 拓扑 | 判定 | 结果 |
| --- | --- | --- |
| 同卡不同字段自引用 | 合法 | 右侧自引用回环。 |
| 同卡同一字段自引用 | 错误 | `SELF_FIELD_CYCLE`。 |
| 跨卡双向表级引用，终点有基础类型 | 合法 | 双向字段引用线。 |
| 无基础类型的纯字段引用环 | 错误 | `FIELD_TYPE_CYCLE`。 |
| 多层容器树 | 合法 | 自内向外嵌套。 |
| 自包含或循环包含 | 错误 | `SELF_CONTAINMENT` / `CONTAINMENT_CYCLE`。 |
| 祖先容器与后代之间 `.to()` | 错误 | `ANCESTOR_DESCENDANT_EDGE`。 |
| 业务流回环 | 合法 | 反向回传边可避障路由。 |
| 同对卡片多次 `.to()` | 合法 | 不合并，保留编号并平行分轨。 |
| `.to()` 指向本卡或本卡字段 | 错误 | `SELF_EDGE_USE_SELF`。 |
| 空 `step` | 错误 | `EMPTY_STEP`。 |
| `step` 接收非流转链 | 错误 | `INVALID_STEP_ACTION`。 |
| 无卡片 | 错误 | `EMPTY_MODEL`。 |

## 九、正反例速查

### 合法：字段、复用、自引用与特殊字段名

```jsd
const timestamps = {
  createdAt: field("timestamptz"),
  updatedAt: field("timestamptz", { optional: true }),
}

user = card({
  kind: "PG · TABLE",
  fields: {
    id: field("uuid", { key: true }),
    to: field("text"),
  },
})

message = card({
  kind: "MONGO · JSON",
  fields: {
    id: field("ObjectId", { key: true }),
    senderId: field(user.id),
    receiverTo: field(user.$("to")),
    replyToId: field(() => message.id, { optional: true }),
    ownerCard: field(user),
    payload: {
      text: field("string"),
      tags: field("string[]"),
    },
    ...timestamps,
  },
})
```

### 非法：字段和预设

```js
bad1 = card({
  id: field("uuid"),                 // UNKNOWN_CARD_OPTION：漏写 fields
})

bad2 = card({
  fields: {
    a: "uuid",                       // INVALID_FIELD_ENTRY
    b: field(() => "uuid"),          // INVALID_LAZY_REF
    c: field({ sub: field("int") }), // INVALID_FIELD_SOURCE
    d: field(() => bad2.d),          // SELF_FIELD_CYCLE
  },
})

BadPreset = card.preset({
  fields: { id: field("uuid") },     // PRESET_INVALID_OPTION
})
```

### 合法：前向容器、链中内部处理和字段目标

```jsd
api = card({ name: "订单服务", kind: "service", in: () => cluster })
db = card({
  name: "pre_order",
  kind: "PG · TABLE",
  in: () => cluster,
  fields: {
    id: field("uuid", { key: true }),
    status: field("text", { default: "PENDING" }),
  },
})
cluster = card({ name: "生产集群", kind: "k8s.cluster" })
client = card({ name: "手机端", kind: "client" })

step("① 下单落表",
  client.to("https", api).self("校验签名与库存").to("write", db.status, "写 PENDING")
)
```

### 非法：流程和拓扑

```js
step("① 孤立阶段")                    // EMPTY_STEP
step("① 错误参数", client)            // INVALID_STEP_ACTION
client.to("https", card({ name: "匿名网关" })) // INLINE_CARD_FORBIDDEN
api.to("self_check", api)             // SELF_EDGE_USE_SELF
cluster.to("dispatch", api)           // ANCESTOR_DESCENDANT_EDGE
db.status.to("notify", api)           // 字段锚点不能作为起点
```
