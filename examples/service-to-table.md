# 服务调用穿透库表字段

该范本将入口服务、订单服务、PostgreSQL 预订单表和 Redis 幂等锁放在一张混合图中。动态调用从服务卡发起，箭头直达 `preOrder.status` 或 `idemLock.lockState`；`idemLock.orderId` 的静态引用线则连接到预订单主键。

```jsd
cluster = card({ name: "生产集群", kind: "k8s.cluster" })
const K8s = card.preset({ in: cluster, tone: "blue" })

client = card({ name: "客户端", kind: "client" })
api = K8s({ name: "订单 API", kind: "k8s.service" })
orderSvc = K8s({
  name: "订单服务",
  kind: "k8s.deployment",
  badges: ["×3 Pods"],
})

preOrder = K8s({
  name: "预订单表",
  kind: "PG · TABLE",
  tone: "indigo",
  fields: {
    id: field("uuid", { key: true }),
    userId: field("uuid"),
    status: field("text", { default: "PENDING" }),
    source: field("text", { desc: "local / apple" }),
  },
})

idemLock = K8s({
  name: "sub:idem:{orderId}",
  kind: "REDIS",
  tone: "rose",
  badges: ["TTL 24h"],
  fields: {
    orderId: field(preOrder.id, { badge: "REF" }),
    lockState: field("string", { default: "LOCKED" }),
  },
})

step("① 预下单直写字段",
  client.to("https", api)
        .to("rpc", orderSvc)
        .to("write", preOrder.status, "初始化 PENDING")
)

step("② 幂等锁校验并改状态",
  orderSvc.to("setnx", idemLock.lockState, "防重校验"),
  orderSvc.to("write", preOrder.status, "更新 SUCCESS")
)
```

字段锚点只能作为 `.to()` 的目标，不能作为调用起点。缓存到主键的关联由 `field(preOrder.id)` 表达，服务对缓存的实时动作由 `.to()` 表达。
