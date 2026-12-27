# Archfold 常见建模范式

按当前文档的主要表达目标选择范式；语法细节与完整边界见 [jsd-spec.md](jsd-spec.md)。

## 一、SQL / Redis / MongoDB 多模数据建模

### 适用场景

同图解释关系表主外键、缓存键值与热度排序、文档数据库嵌套快照，以及跨存储的逻辑关联。

### 建模要点

- 用 `card.preset` 分别固定 `kind` 与 `tone`，业务语义留在预设层。
- 主键用基础类型字符串和 `key: true`；外键用 `field(target.id)`，跨存储也保持字段级目标。
- 同卡或前向引用使用 `field(() => card.field)`；公共列通过普通对象展开。
- MongoDB 嵌套对象直接作为 `fields` 分组，不外包 `field()`；Redis 的数据形态、TTL 等写入 `badges`。
- 静态数据关系不需要 `step()`。

### 易错点

- 把字段直接摊到 `card` 顶层，或在 `fields` 中写裸类型字符串。
- 用直接引用指向下方声明的卡片，造成未定义目标。
- 用箭头包住类型字符串；为引用字段复制目标主键的 `key` 配置。
- 让嵌套分组为空或超过 6 层。

```jsd
const table = card.preset({ kind: "PG · TABLE", tone: "indigo" })
const redis = card.preset({ kind: "REDIS", tone: "rose" })
const mongo = card.preset({ kind: "MONGO · JSON", tone: "emerald" })
const timestamps = {
  createdAt: field("timestamptz"),
  updatedAt: field("timestamptz", { optional: true }),
}

comment = table({
  name: "评论",
  fields: {
    id: field("uuid", { key: true }),
    parentId: field(() => comment.id, { optional: true }),
    content: field("text"),
    ...timestamps,
  },
})

hotCache = redis({
  name: "comment:hot",
  badges: ["ZSET", "TTL 10m"],
  fields: {
    member: field(comment.id),
    score: field("float64"),
  },
})

auditDoc = mongo({
  name: "评论审计",
  fields: {
    id: field("ObjectId", { key: true }),
    commentId: field(comment.id),
    snapshot: {
      beforeText: field("string"),
      riskTags: field("string[]"),
    },
    ...timestamps,
  },
})
```

## 二、K8S 订阅三阶段流程

### 适用场景

表达客户端发起订阅、服务生成预订单、第三方支付异步回调、消费者汇合结果并最终更新订阅状态。

### 建模要点

- 先声明集群，再用 `card.preset({ in: cluster })` 派生内部节点构造器；也可让 `in: () => cluster` 前向引用。
- 外部客户端、支付服务不放进集群；服务、消费者、队列、数据库通过 `in` 归属集群。
- 用三个 `step` 固化时间顺序；同阶段的独立本地判定与外部回调作为两条链传入。
- 卡片内部确认使用 `.self()`；异步投递和消费回传使用 `{ dashed: true }`。
- 最终状态变更指向 `db.status` 字段锚点，而非只连到整张表。

### 易错点

- 从集群容器直接 `.to()` 到内部服务，形成祖先—后代非法边。
- 用 `order.to(..., order)` 表示内部判定；同卡处理必须用 `.self()`。
- 把第三方支付写成集群子节点，或在卡片声明前写流转。
- 将同一 `FlowChain` 变量重复传给多个 `step`。

```jsd
cluster = card({ name: "生产集群", kind: "k8s.cluster" })
const K8s = card.preset({ in: cluster, tone: "blue" })

user = card({ name: "用户手机", kind: "client" })
apple = card({ name: "Apple 服务器", kind: "external" })
orderSvc = K8s({ name: "订单入口", kind: "k8s.service" })
order = K8s({ name: "订阅订单服务", kind: "k8s.deployment", badges: ["×3 Pods"] })
mq = K8s({ name: "支付回调队列", kind: "queue", tone: "amber" })
callback = K8s({ name: "回调消费者", kind: "k8s.deployment" })
db = K8s({
  name: "订单表",
  kind: "PG · TABLE",
  tone: "indigo",
  fields: {
    id: field("uuid", { key: true }),
    status: field("text", { default: "PENDING" }),
  },
})

step("① 生成预订单",
  user.to("https", orderSvc).to("route", order).to("write", db.status, "写 PENDING")
)

step("② 等待成功结果",
  order.self("本地校验判定成功"),
  apple.to("mq", mq, { dashed: true }).to("deliver", callback, { dashed: true }).to("rpc", orderSvc).to("route", order)
)

step("③ 订阅生效",
  order.to("write", db.status, { note: "幂等改 SUCCESS", tone: "emerald" })
)
```

## 三、服务调用穿透库表字段

### 适用场景

既展示服务、入口、队列等动态调用关系，又要求箭头精确落到状态列、锁记录或主键字段，同时保留数据引用关系。

### 建模要点

- 服务与数据卡都用 `card` 声明；结构卡通过 `fields` 暴露可连接的行锚点。
- `.to()` 的起点保持为服务卡，目标使用 `table.status` 等字段锚点。
- 字段间静态引用仍用 `field(preOrder.id)`，动态写库才用 `.to("write", preOrder.status)`。
- 同阶段并行写缓存与写表时，从同一起点分别建立两条链传入 `step`。
- 引用线表达“数据关联”，流转线表达“动作发生”，两者不要互相替代。

### 易错点

- 从 `preOrder.status` 发起 `.to()`；字段锚点只能作为流转目标。
- 为了指向字段而改用延迟箭头；流转目标必须同步可得。
- 将写入目标停留在整张表，丢失需要表达的状态字段精度。
- 从服务连向自身字段表示内部处理，而不是使用 `.self()`。

```jsd
cluster = card({ name: "生产集群", kind: "k8s.cluster" })
const K8s = card.preset({ in: cluster })

client = card({ name: "客户端", kind: "client" })
api = K8s({ name: "订单 API", kind: "k8s.service" })
orderSvc = K8s({ name: "订单服务", kind: "k8s.deployment" })
preOrder = K8s({
  name: "预订单表",
  kind: "PG · TABLE",
  fields: {
    id: field("uuid", { key: true }),
    status: field("text", { default: "PENDING" }),
  },
})
idemLock = K8s({
  name: "订阅幂等锁",
  kind: "REDIS",
  badges: ["TTL 24h"],
  fields: {
    orderId: field(preOrder.id),
    lockState: field("string", { default: "LOCKED" }),
  },
})

step("① 创建预订单",
  client.to("https", api).to("rpc", orderSvc).to("write", preOrder.status, "初始化 PENDING")
)

step("② 防重并生效",
  orderSvc.to("setnx", idemLock.lockState, "获取幂等锁"),
  orderSvc.to("write", preOrder.status, "更新 SUCCESS")
)
```

完整可复用版本见仓库 [`examples/`](https://github.com/yusnower/archfold/tree/main/examples) 下对应文档。
