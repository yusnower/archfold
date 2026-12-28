/**
 * @archfold/jsd — Type-safe DSL definitions matching Archfold's `jsd` specification.
 *
 * Every option, nesting limit, tone name, and method mirrors `skills/archfold-doc/references/jsd-spec.md`
 * so editors (VS Code / WebStorm / Cursor / Neovim) provide accurate IntelliSense for both
 * TypeScript (`.ts`) and JavaScript (`.js` with `// @ts-check` or `@archfold/jsd/globals`).
 */

/** The 8 built-in Archfold color tones. */
export type ToneName =
  | 'blue'
  | 'indigo'
  | 'purple'
  | 'emerald'
  | 'amber'
  | 'rose'
  | 'cyan'
  | 'slate'

/** Common field types offered for IDE autocomplete (any 1–64 char string is allowed). */
export type CommonFieldType =
  | 'uuid'
  | 'text'
  | 'varchar'
  | 'int'
  | 'bigint'
  | 'numeric'
  | 'decimal'
  | 'boolean'
  | 'timestamptz'
  | 'timestamp'
  | 'date'
  | 'jsonb'
  | 'json'
  | 'string'
  | 'string[]'
  | 'ObjectId'
  | 'enum'
  | (string & {})

/** Common card kind tags offered for IDE autocomplete (any 1–32 char string is allowed). */
export type CommonCardKind =
  | 'PG · TABLE'
  | 'MYSQL · TABLE'
  | 'MONGO · DOC'
  | 'MONGO · JSON'
  | 'REDIS'
  | 'MQ · TOPIC'
  | 'K8S · SERVICE'
  | 'K8S · CLUSTER'
  | 'K8S · DEPLOYMENT'
  | 'k8s.cluster'
  | 'k8s.service'
  | 'k8s.deployment'
  | 'GATEWAY'
  | 'WORKER'
  | 'CLIENT'
  | 'EXTERNAL'
  | (string & {})

/** Common protocol / action tags for `.to(tag, target)` (0–24 chars). */
export type CommonFlowTag =
  | 'https'
  | 'http'
  | 'grpc'
  | 'rpc'
  | 'mq'
  | 'event'
  | 'write'
  | 'read'
  | 'cache'
  | 'sql'
  | 'webhook'
  | 'stream'
  | 'route'
  | 'deliver'
  | (string & {})

/** Scalar literals allowed as `field(..., { default })`. */
export type FieldDefaultValue = string | number | boolean | null

/** A declared field descriptor created by `field(...)` or `slot(...)`. */
export interface FieldDescriptor {
  readonly __jsdKind: 'field'
  readonly typeOrRef: CommonFieldType | FieldTargetRef
  readonly options?: FieldOptions
}

type NextDepth<D extends readonly unknown[]> = [...D, unknown]

/**
 * Depth-bounded schema tree accepted by `card({ fields })`.
 * Matches the Archfold `jsd` specification limit of at most 6 nested field group levels.
 */
export type FieldsLevel<D extends readonly unknown[] = []> = D['length'] extends 6
  ? never
  : {
      readonly [key: string]: FieldDescriptor | FieldsLevel<NextDepth<D>>
    }

/** Nested schema tree accepted by `card({ fields })` (up to 6 nesting levels). */
export type FieldTree = FieldsLevel<[]>

/** A port pointing to a specific field row or nested field group on a card (e.g. `user.id`). */
export interface FieldPort {
  readonly __jsdKind: 'fieldPort'
  readonly cardId: string
  readonly path: string
}

/** Target that can be referenced by `field(ref)` or `.to(tag, target)`. */
export type RefTarget = AnyCardHandle | FieldPort

/** Reference expression accepted by `field(...)` (direct or lazy arrow for forward/self refs). */
export type FieldTargetRef = RefTarget | (() => RefTarget)

/** Container reference accepted by `card({ in })` (direct or lazy arrow). */
export type ContainerRef = AnyCardHandle | (() => AnyCardHandle)

/** Configuration options for `field(typeOrRef, options?)` and `slot(...)`. */
export interface FieldOptions {
  /** Highlight as primary/partition key (auto-adds `PK` badge unless `badge` is set). */
  key?: boolean
  /** Mark field as nullable/optional (renders `?` suffix and dashed reference lines). */
  optional?: boolean
  /** Default scalar literal (`string | number | boolean | null`). */
  default?: FieldDefaultValue
  /** Compact inline badge label (0–12 characters, e.g. `"PK"`, `"FK"`, `"REF"`, `""` to suppress). */
  badge?: string
  /** Short field description (1–60 characters). */
  desc?: string
}

/** Configuration options for `card.preset(defaults)`. */
export interface PresetOptions {
  /** Card classification tag (1–32 chars, e.g. `"PG · TABLE"`, `"K8S · SERVICE"`). */
  kind?: CommonCardKind
  /** Parent container card (or lazy arrow `() => containerCard`). */
  in?: ContainerRef
  /** Legacy alias for `in` (cannot be specified together with `in`). */
  cluster?: ContainerRef
  /** Header badges shown next to the card title (non-empty strings, e.g. `["×3 Pods"]`). */
  badges?: string[]
  /** One of the 8 built-in Archfold color tones. */
  tone?: ToneName
  /** Mark card as a container boundary that groups child cards. */
  container?: boolean
  /** Description text shown inside the card (1–120 chars). */
  desc?: string
  /** Footer summary line shown at the bottom of the card (1–120 chars). */
  footer?: string
}

/** Configuration options for `card(options)`. */
export interface CardOptions<TFields extends FieldTree | undefined = FieldTree | undefined>
  extends PresetOptions {
  /** Explicit stable identifier (`^[A-Za-z_$][A-Za-z0-9_$.-]{0,63}$`, defaults to variable name). */
  id?: string
  /** Display title (1–80 chars, defaults to `id`). */
  name?: string
  /** Non-empty field tree turning this card into a Schema / ER table card. */
  fields?: TFields
}

/** Options for `.to(tag, target, options)` / `.call(...)`. */
export interface FlowToOptions {
  /** Explanatory label attached to the edge pill (1–60 chars). */
  note?: string
  /** Render edge as dashed (useful for async callbacks / MQ / webhooks). */
  dashed?: boolean
  /** Override edge color tone. */
  tone?: ToneName
}

/** Options for `.self(note, options?)`. */
export interface FlowSelfOptions {
  /** Override self-loop color tone. */
  tone?: ToneName
}

/** Options object form for `step({ title, tone?, desc? }, ...chains)`. */
export interface StepOptions {
  /** Stage legend title (1–60 chars, e.g. `"① Create Pre-Order"`). */
  title: string
  /** Stage color tone (applied to all edges in this stage unless overridden). */
  tone?: ToneName
  /** Optional stage description. */
  desc?: string
}

/** Reserved card members that cannot be accessed directly as top-level field ports (use `card.$("to")` instead). */
export type ReservedCardMember = 'to' | 'call' | 'self' | '$' | '__jsdKind' | '__jsdId'

type ReservedPortMember = '__jsdKind' | 'cardId' | 'path'

/** Recursive dot-path union extracted from a card's `fields` tree for `card.$("...")` autocomplete. */
export type FieldPath<T, D extends readonly unknown[] = []> = D['length'] extends 6
  ? never
  : T extends FieldTree
    ? {
        [K in keyof T & string]: T[K] extends FieldDescriptor
          ? K
          : T[K] extends FieldTree
            ? K | `${K}.${FieldPath<T[K], NextDepth<D>>}`
            : never
      }[keyof T & string]
    : string

type NestedFieldPortsOf<T, D extends readonly unknown[] = []> = D['length'] extends 6
  ? Record<never, never>
  : T extends FieldTree
    ? {
        readonly [K in Exclude<keyof T, ReservedPortMember>]: T[K] extends FieldDescriptor
          ? FieldPort
          : T[K] extends FieldTree
            ? FieldPort & NestedFieldPortsOf<T[K], NextDepth<D>>
            : never
      }
    : Record<never, never>

/**
 * Recursive projection turning `fields` keys into strongly-typed `FieldPort` properties.
 * Top-level fields colliding with reserved card methods (`to`, `call`, `self`, `$`) are omitted
 * from direct property access and remain accessible via `card.$("to")` with autocomplete.
 */
export type FieldPortsOf<T> = T extends FieldTree
  ? {
      readonly [K in Exclude<keyof T, ReservedCardMember>]: T[K] extends FieldDescriptor
        ? FieldPort
        : T[K] extends FieldTree
          ? FieldPort & NestedFieldPortsOf<T[K], [unknown]>
          : never
    }
  : Record<never, never>

/** Chainable flow expression returned by `.to()`, `.call()`, and `.self()`. */
export interface FlowChain {
  readonly __jsdKind: 'flowChain'
  /** Connect the current tail card to another card or specific field port. */
  to(tag: CommonFlowTag, target: RefTarget, noteOrOptions?: string | FlowToOptions): FlowChain
  /** Alias of `.to()`. */
  call(tag: CommonFlowTag, target: RefTarget, noteOrOptions?: string | FlowToOptions): FlowChain
  /** Attach an internal self-action loop to the current tail card. */
  self(note: string, options?: FlowSelfOptions): FlowChain
}

/** Stage grouping handle returned by `step(...)`. */
export interface StepHandle {
  readonly __jsdKind: 'step'
  readonly title: string
}

/** Base methods available on every declared card handle. */
export interface CardHandleBase<TFields extends FieldTree | undefined = undefined> {
  readonly __jsdKind: 'card'
  readonly __jsdId: string
  /** Connect this card to another card or field port (e.g. `api.to('write', order.status)`). */
  to(tag: CommonFlowTag, target: RefTarget, noteOrOptions?: string | FlowToOptions): FlowChain
  /** Alias of `.to()`. */
  call(tag: CommonFlowTag, target: RefTarget, noteOrOptions?: string | FlowToOptions): FlowChain
  /** Add a self-processing step loop below this card. */
  self(note: string, options?: FlowSelfOptions): FlowChain
  /** Look up a field port by dot-path (required when a top-level field name collides with `to` / `call` / `self` / `$`). */
  $(path: TFields extends FieldTree ? FieldPath<TFields> | (string & {}) : string): FieldPort
}

/** Strongly-typed card handle combining base methods and projected field ports. */
export type CardHandle<TFields extends FieldTree | undefined = undefined> =
  CardHandleBase<TFields> & (TFields extends FieldTree ? FieldPortsOf<TFields> : unknown)

/** Erased card handle used for references (`in`, `field(ref)`, `.to(tag, target)`). */
export type AnyCardHandle = CardHandleBase<FieldTree | undefined>

/** Reusable card factory returned by `card.preset(defaults)`. */
export interface PresetFactory {
  <const TFields extends FieldTree | undefined = undefined>(
    options?: CardOptions<TFields>,
  ): CardHandle<TFields>
}

/** Primary `card(...)` primitive with `.preset(...)` factory builder. */
export interface CardFn {
  <const TFields extends FieldTree | undefined = undefined>(
    options: CardOptions<TFields>,
  ): CardHandle<TFields>
  /** Create a reusable preset factory with shared `kind / in / badges / tone / container / desc / footer`. */
  preset(defaults: PresetOptions): PresetFactory
}

/** Field declaration primitive (`field` / `slot`). */
export interface FieldFn {
  (typeOrRef: CommonFieldType | FieldTargetRef, options?: FieldOptions): FieldDescriptor
}

/** Stage grouping primitive (`step`). Requires at least one `FlowChain` (`EMPTY_STEP` otherwise). */
export interface StepFn {
  (titleOrConfig: string | StepOptions, chain: FlowChain, ...chains: FlowChain[]): StepHandle
  (titleOrConfig: string | StepOptions, chains: readonly [FlowChain, ...FlowChain[]]): StepHandle
}

/** Input file descriptor for multi-file architecture composition. */
export interface JsdSourceFile {
  /** Logical path such as `"models/user.js"` or `"flows/checkout.ts"`. */
  path: string
  /** Raw JS/TS source code of the module. */
  content: string
}

/** Options for `stripJsdModuleSyntax`. */
export interface StripJsdOptions {
  /** Strip leading `// @ts-check` / `// @ts-nocheck` directives (default `true`). */
  stripTsCheck?: boolean
}

/** Options for `composeJsdSources`. */
export interface ComposeJsdOptions extends StripJsdOptions {
  /** Include `// --- <path> ---` section header comments between merged modules (default `true`). */
  includeFileHeaders?: boolean
}

/** Options for `formatJsdMarkdown`. */
export interface FormatMarkdownOptions {
  /** Optional Markdown `# Heading` prepended above the `jsd` code fence. */
  title?: string
  /** Optional introductory paragraph placed between the title and the code fence. */
  description?: string
}
