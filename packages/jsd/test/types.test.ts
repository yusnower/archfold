import { card, field, slot, step } from '../dist/esm/index.js'
import type { AnyCardHandle, CardHandle, FieldPort, FlowChain, ToneName } from '../dist/esm/index.js'

// 1. Basic cards, presets, shared fields, and typed field ports
const timestamps = {
  createdAt: field('timestamptz'),
  updatedAt: field('timestamptz', { optional: true }),
}

const prod = card({
  name: '生产集群',
  kind: 'K8S · CLUSTER',
  tone: 'blue',
  container: true,
})

const PgTable = card.preset({
  kind: 'PG · TABLE',
  in: prod,
  tone: 'indigo',
  badges: ['Primary'],
})

const user = PgTable({
  name: '用户表',
  badges: ['PII'],
  fields: {
    id: field('uuid', { key: true }),
    email: field('text'),
    to: field('text'), // collides with reserved card method `.to()`
    profile: {
      nickname: slot('text'),
      meta: {
        ip: field('text', { optional: true }),
      },
    },
    ...timestamps,
  },
})

// Direct field port inference
const _userId: FieldPort = user.id
const _userCreated: FieldPort = user.createdAt
const _profileGroup: FieldPort = user.profile
const _profileIp: FieldPort = user.profile.meta.ip

// Reserved member `to` stays a method, while `$('to')` accesses the field port
const _userToPort: FieldPort = user.$('to')
const _nestedPathPort: FieldPort = user.$('profile.meta.ip')

// 2. Foreign key references, whole-card reference, and nested fields
const order = PgTable({
  name: '订单表',
  fields: {
    id: field('uuid', { key: true }),
    userId: field(user.id, { badge: 'FK' }),
    ownerCard: field(user),
    status: field('text', { default: 'PENDING' }),
    payload: {
      to: field('text'), // inside nested group, `.to` does NOT collide with card method
    },
  },
})

const _nestedToPort: FieldPort = order.payload.to

// 3. Forward reference & self-reference via lazy arrow
const api = card({
  name: '订单服务',
  kind: 'K8S · SERVICE',
  in: () => clusterLater,
  tone: 'emerald',
})

const clusterLater = card({
  name: 'K8S 集群',
  kind: 'k8s.cluster',
  container: true,
})

const comment: AnyCardHandle = card({
  name: '评论',
  kind: 'PG · TABLE',
  fields: {
    id: field('uuid', { key: true }),
    parentId: field(() => comment.$('id'), { optional: true }),
  },
})

// 4. Flow chains and steps (variadic and tuple array forms)
const chain1: FlowChain = api
  .to('https', user, '查询用户')
  .self('本地鉴权', { tone: 'amber' })
  .call('write', order.status, { note: '写入 PENDING', dashed: true, tone: 'emerald' })

step('① 下单流程', chain1)
step({ title: '② 批量阶段', tone: 'rose', desc: '并行分支' }, [
  api.to('read', order.id),
  api.self('记录日志'),
])

// 5. Negative type checks (@ts-expect-error)

// Invalid tone
// @ts-expect-error invalid tone name
const _badTone: ToneName = 'magenta'

// Exceeding 6 levels of nested field groups
card({
  name: 'Too Deep',
  fields: {
    l1: {
      l2: {
        l3: {
          l4: {
            l5: {
              l6: {
                // @ts-expect-error MAX_FIELD_DEPTH_EXCEEDED: max 6 levels
                l7: field('text'),
              },
            },
          },
        },
      },
    },
  },
})

card({
  name: 'Bad Tone',
  // @ts-expect-error tone must be one of the 8 built-in tones
  tone: 'orange',
})

// Preset cannot set id / name / fields
card.preset({
  // @ts-expect-error preset cannot specify fields
  fields: { id: field('uuid') },
})

// step() requires at least one FlowChain
// @ts-expect-error EMPTY_STEP: at least one FlowChain is required
step('① 空阶段')

// @ts-expect-error EMPTY_STEP: empty tuple array is forbidden
step('① 空数组', [])

// FieldPort cannot start a flow chain
// @ts-expect-error FieldPort does not have .to()
order.status.to('notify', api)

// Invalid field default (object is not a scalar)
field('jsonb', {
  // @ts-expect-error default must be scalar (string | number | boolean | null)
  default: { a: 1 },
})

// Unused check helpers
void [_userId, _userCreated, _profileGroup, _profileIp, _userToPort, _nestedPathPort, _nestedToPort, comment, _badTone]
export type _CheckCardHandle = CardHandle<undefined>
