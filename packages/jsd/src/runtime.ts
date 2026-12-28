import type {
  CardFn,
  CardHandle,
  CardOptions,
  CommonCardKind,
  CommonFieldType,
  CommonFlowTag,
  FieldDescriptor,
  FieldFn,
  FieldOptions,
  FieldPort,
  FieldTargetRef,
  FieldTree,
  FlowChain,
  FlowSelfOptions,
  FlowToOptions,
  PresetFactory,
  PresetOptions,
  RefTarget,
  StepFn,
  StepHandle,
  StepOptions,
  ToneName,
} from './types.js'

/** All 8 built-in Archfold color tones as a runtime tuple. */
export const JSD_TONES = [
  'blue',
  'indigo',
  'purple',
  'emerald',
  'amber',
  'rose',
  'cyan',
  'slate',
] as const satisfies readonly ToneName[]

/** Common DB/API field types for quick reference or code generation. */
export const COMMON_FIELD_TYPES = [
  'uuid',
  'text',
  'varchar',
  'int',
  'bigint',
  'numeric',
  'decimal',
  'boolean',
  'timestamptz',
  'timestamp',
  'date',
  'jsonb',
  'json',
  'string',
  'string[]',
  'ObjectId',
  'enum',
] as const satisfies readonly CommonFieldType[]

/** Common card kind tags for quick reference or code generation. */
export const COMMON_CARD_KINDS = [
  'PG · TABLE',
  'MYSQL · TABLE',
  'MONGO · DOC',
  'MONGO · JSON',
  'REDIS',
  'MQ · TOPIC',
  'K8S · SERVICE',
  'K8S · CLUSTER',
  'K8S · DEPLOYMENT',
  'GATEWAY',
  'WORKER',
  'CLIENT',
  'EXTERNAL',
] as const satisfies readonly CommonCardKind[]

/** Common flow tags for `.to(tag, target)` / `.call(tag, target)`. */
export const COMMON_FLOW_TAGS = [
  'https',
  'http',
  'grpc',
  'rpc',
  'mq',
  'event',
  'write',
  'read',
  'cache',
  'sql',
  'webhook',
  'stream',
  'route',
  'deliver',
] as const satisfies readonly CommonFlowTag[]

let runtimeCardSeq = 0

function createFlowChain(): FlowChain {
  const chain: FlowChain = {
    __jsdKind: 'flowChain',
    to: (_tag: CommonFlowTag, _target: RefTarget, _noteOrOptions?: string | FlowToOptions) =>
      createFlowChain(),
    call: (_tag: CommonFlowTag, _target: RefTarget, _noteOrOptions?: string | FlowToOptions) =>
      createFlowChain(),
    self: (_note: string, _options?: FlowSelfOptions) => createFlowChain(),
  }
  return chain
}

function createPortProxy(cardId: string, path: string): FieldPort {
  const base: FieldPort = { __jsdKind: 'fieldPort', cardId, path }
  return new Proxy(base, {
    get(target, prop, receiver) {
      if (typeof prop === 'symbol' || prop in target) {
        return Reflect.get(target, prop, receiver)
      }
      return createPortProxy(cardId, path ? `${path}.${prop}` : prop)
    },
  })
}

function createCardHandle<TFields extends FieldTree | undefined>(
  options?: CardOptions<TFields>,
): CardHandle<TFields> {
  runtimeCardSeq += 1
  const cardId = options?.id?.trim() || `card_${runtimeCardSeq}`

  const base = {
    __jsdKind: 'card' as const,
    __jsdId: cardId,
    to: (_tag: CommonFlowTag, _target: RefTarget, _noteOrOptions?: string | FlowToOptions) =>
      createFlowChain(),
    call: (_tag: CommonFlowTag, _target: RefTarget, _noteOrOptions?: string | FlowToOptions) =>
      createFlowChain(),
    self: (_note: string, _options?: FlowSelfOptions) => createFlowChain(),
    $: (path: string) => createPortProxy(cardId, path),
  }

  return new Proxy(base, {
    get(target, prop, receiver) {
      if (typeof prop === 'symbol' || prop in target) {
        return Reflect.get(target, prop, receiver)
      }
      return createPortProxy(cardId, prop)
    },
  }) as unknown as CardHandle<TFields>
}

const cardImpl = (<const TFields extends FieldTree | undefined = undefined>(
  options: CardOptions<TFields>,
): CardHandle<TFields> => createCardHandle(options)) as CardFn

cardImpl.preset = (defaults: PresetOptions): PresetFactory => {
  return <const TFields extends FieldTree | undefined = undefined>(
    overrides?: CardOptions<TFields>,
  ): CardHandle<TFields> =>
    createCardHandle({
      ...defaults,
      ...overrides,
      badges:
        defaults.badges || overrides?.badges
          ? [...(defaults.badges ?? []), ...(overrides?.badges ?? [])]
          : undefined,
    } as CardOptions<TFields>)
}

/** Declare a service, container, or schema card in Archfold `jsd`. */
export const card: CardFn = cardImpl

/** Declare a typed field or reference field inside `card({ fields })`. */
export const field: FieldFn = (
  typeOrRef: CommonFieldType | FieldTargetRef,
  options?: FieldOptions,
): FieldDescriptor => ({
  __jsdKind: 'field',
  typeOrRef,
  options,
})

/** Alias of `field(...)`. */
export const slot: FieldFn = field

/** Group one or more `.to()` / `.self()` flow chains into a named architecture stage. */
export const step: StepFn = (
  titleOrConfig: string | StepOptions,
  ..._rest: unknown[]
): StepHandle => ({
  __jsdKind: 'step',
  title: typeof titleOrConfig === 'string' ? titleOrConfig : titleOrConfig.title,
})
