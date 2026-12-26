# K8S 订阅三阶段流程

订单入口、订阅服务、回调队列、消费者与订单表归属同一 K8S 集群。预设统一注入 `in: cluster`，外部用户与 Apple 服务保持在集群边界之外。

第一阶段创建预订单；第二阶段并行表达本地成功判定与 Apple 异步回传；第三阶段幂等更新状态。虚线仅用于异步投递和消费，字段锚点用于精确表达状态列写入。

```jsd
cluster = card({
  name: "生产集群",
  kind: "k8s.cluster",
  desc: "订单与支付回调工作负载",
})

const K8s = card.preset({
  in: cluster,
  tone: "blue",
})

user = card({ name: "用户手机", kind: "client", desc: "发起订阅" })
apple = card({ name: "Apple 服务器", kind: "external", desc: "异步通知支付结果" })

orderSvc = K8s({
  name: "订单服务入口",
  kind: "k8s.service",
  desc: "稳定访问入口",
})

order = K8s({
  name: "订阅订单服务",
  kind: "k8s.deployment",
  badges: ["×3 Pods"],
  desc: "创建预订单并汇合成功结果",
})

mq = K8s({
  name: "支付回调队列",
  kind: "queue",
  tone: "amber",
})

callback = K8s({
  name: "支付回调消费者",
  kind: "k8s.deployment",
  badges: ["×2 Pods"],
})

db = K8s({
  name: "订阅订单表",
  kind: "PG · TABLE",
  tone: "indigo",
  fields: {
    id: field("uuid", { key: true }),
    userId: field("uuid"),
    status: field("text", { default: "PENDING" }),
    source: field("text", { desc: "local / apple" }),
  },
})

step("① 生成预订单",
  user.to("https", orderSvc)
      .to("route", order)
      .to("write", db.status, "写 PENDING")
)

step("② 等待成功结果（先到先得）",
  order.self("本地校验判定成功"),
  apple.to("mq", mq, { dashed: true })
       .to("deliver", callback, { dashed: true })
       .to("rpc", orderSvc, "交付成功结果")
       .to("route", order)
)

step({ title: "③ 订阅生效", tone: "emerald", desc: "任一成功结果触发，更新保持幂等" },
  order.to("write", db.status, "改 SUCCESS")
)
```

同卡内部判定用 `.self()`，不能写成 `order.to(..., order)`。服务之间及表字段之间的流转均不经过集群容器，避免祖先—后代连线。
