// 单文件全量架构示例：直接 import `@archfold/jsd`，享受完整代码提示与类型检查。
// 导出纯 jsd：npx archfold-jsd emit examples/full-architecture.ts
// 导出 Markdown：npx archfold-jsd emit examples/full-architecture.ts --title "订单与订阅全量架构" -o architecture.md

import { card, field, step } from '@archfold/jsd'

// 公共字段片段（展开到多张表时，各表的字段锚点彼此隔离）
const timestamps = {
  createdAt: field('timestamptz'),
  updatedAt: field('timestamptz', { optional: true }),
}

// 1. 容器与预设
const prod = card({
  name: '生产 K8S 集群',
  kind: 'K8S · CLUSTER',
  tone: 'blue',
  container: true,
})

const K8sSvc = card.preset({ in: prod, kind: 'K8S · SERVICE', tone: 'blue' })
const PgTable = card.preset({ in: prod, kind: 'PG · TABLE', tone: 'indigo' })

// 2. 接入层与服务
const client = card({ name: '客户端', kind: 'CLIENT', tone: 'slate' })
const gateway = K8sSvc({ name: 'API 网关', kind: 'GATEWAY', tone: 'emerald' })
const orderSvc = K8sSvc({
  name: '订单服务',
  kind: 'K8S · DEPLOYMENT',
  badges: ['×3 Pods'],
})
const billingMq = card({
  name: 'billing.events',
  kind: 'MQ · TOPIC',
  in: prod,
  tone: 'amber',
})
const notifyWorker = K8sSvc({
  name: '通知消费者',
  kind: 'WORKER',
  tone: 'purple',
})

// 3. 数据模型（字段级引用自动补全）
const user = PgTable({
  name: '用户表',
  fields: {
    id: field('uuid', { key: true }),
    email: field('text'),
    ...timestamps,
  },
})

const order = PgTable({
  name: '订单表',
  fields: {
    id: field('uuid', { key: true }),
    userId: field(user.id, { badge: 'FK' }),
    status: field('text', { default: 'PENDING' }),
    payload: {
      sku: field('text'),
      amount: field('numeric', { desc: '单位：分' }),
    },
    ...timestamps,
  },
})

const idemLock = card({
  name: 'order:idem:{orderId}',
  kind: 'REDIS',
  in: prod,
  tone: 'rose',
  badges: ['TTL 24h'],
  fields: {
    orderId: field(order.id, { badge: 'REF' }),
    lockState: field('string', { default: 'LOCKED' }),
  },
})

// 4. 分阶段业务流转（服务直达库表与缓存字段）
step(
  { title: '① 创建预订单', tone: 'blue' },
  client
    .to('https', gateway, 'POST /orders')
    .to('grpc', orderSvc, '参数校验')
    .self('幂等与库存预占')
    .to('write', order.status, '写入 PENDING'),
)

step(
  { title: '② 异步履约与通知', tone: 'emerald' },
  orderSvc
    .to('cache', idemLock.lockState, '加防重锁')
    .to('mq', billingMq, { note: '发布 OrderCreated', dashed: true })
    .to('deliver', notifyWorker, { note: '触发履约通知', dashed: true }),
)
