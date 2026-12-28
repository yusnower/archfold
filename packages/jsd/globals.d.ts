import type { CardFn, FieldFn, StepFn } from './dist/esm/types.js'

declare global {
  /** Declare a service, container, or schema card in Archfold `jsd`. */
  const card: CardFn
  /** Declare a typed field or reference field inside `card({ fields })`. */
  const field: FieldFn
  /** Alias of `field(...)`. */
  const slot: FieldFn
  /** Group `.to()` / `.self()` flow chains into a named architecture stage. */
  const step: StepFn
}

export {}
