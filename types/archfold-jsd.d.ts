type ToneName =
  | "blue"
  | "indigo"
  | "purple"
  | "emerald"
  | "amber"
  | "rose"
  | "cyan"
  | "slate";

interface FieldPort {
  readonly __archfoldFieldPort: unique symbol;
}

interface FieldDescriptor {
  readonly __archfoldFieldDescriptor: unique symbol;
}

type NextDepth<D extends readonly unknown[]> = [...D, unknown];

type FieldsLevel<D extends readonly unknown[] = []> = D["length"] extends 6
  ? never
  : {
      readonly [name: string]:
        | FieldDescriptor
        | FieldsLevel<NextDepth<D>>;
    };

type FieldsTree = FieldsLevel<[]>;

type DeferredCard = () => Card<any>;
type DeferredRef = () => Card<any> | FieldPort;
type CardTarget = Card<any> | FieldPort;
type FieldSource = string | CardTarget | DeferredRef;
type Scalar = string | number | boolean | null;

interface CardOptions<F extends FieldsTree = FieldsTree> {
  id?: string;
  name?: string;
  kind?: string;
  in?: Card<any> | DeferredCard;
  cluster?: Card<any> | DeferredCard;
  badges?: string[];
  fields?: F;
  desc?: string;
  footer?: string;
  tone?: ToneName;
  container?: boolean;
}

type PresetDefaults = Pick<
  CardOptions,
  "kind" | "in" | "cluster" | "badges" | "tone" | "container" | "desc" | "footer"
>;

interface FieldOptions {
  key?: boolean;
  optional?: boolean;
  default?: Scalar;
  badge?: string;
  desc?: string;
}

interface ToOptions {
  note?: string;
  dashed?: boolean;
  tone?: ToneName;
}

interface SelfOptions {
  tone?: ToneName;
}

interface StepConfig {
  title: string;
  tone?: ToneName;
  desc?: string;
}

interface FlowChain {
  to(tag: string, target: CardTarget, noteOrOptions?: string | ToOptions): FlowChain;
  call(tag: string, target: CardTarget, noteOrOptions?: string | ToOptions): FlowChain;
  self(note: string, options?: SelfOptions): FlowChain;
}

interface CardMethods {
  to(tag: string, target: CardTarget, noteOrOptions?: string | ToOptions): FlowChain;
  call(tag: string, target: CardTarget, noteOrOptions?: string | ToOptions): FlowChain;
  self(note: string, options?: SelfOptions): FlowChain;
  $(path: string): FieldPort;
}

type ReservedCardMember = "to" | "call" | "self" | "$";

type FieldPorts<F> = {
  readonly [K in Exclude<keyof F, ReservedCardMember>]:
    F[K] extends FieldDescriptor
      ? FieldPort
      : F[K] extends FieldsTree
        ? FieldPort & FieldPorts<F[K]>
        : never;
};

type Card<F extends FieldsTree = FieldsTree> = CardMethods & FieldPorts<F>;

interface PresetFn {
  <F extends FieldsTree = FieldsTree>(options?: CardOptions<F>): Card<F>;
}

interface CardPrimitive {
  <F extends FieldsTree = FieldsTree>(options: CardOptions<F>): Card<F>;
  preset(defaults: PresetDefaults): PresetFn;
}

declare const card: CardPrimitive;
declare function field(typeOrRef: FieldSource, options?: FieldOptions): FieldDescriptor;
declare const slot: typeof field;
declare function step(
  titleOrConfig: string | StepConfig,
  chain: FlowChain,
  ...chains: FlowChain[]
): void;
declare function step(
  titleOrConfig: string | StepConfig,
  chains: [FlowChain, ...FlowChain[]]
): void;
