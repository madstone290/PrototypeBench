/**
 * Wire format shared by the workbench (parent window) and the adapter SDK
 * running inside the prototype (iframe). Everything here must stay
 * structured-clone friendly: it travels through `postMessage`.
 */

export const PROTOCOL_VERSION = 1;
export const MESSAGE_SOURCE = 'prototypebench';

// ---------------------------------------------------------------------------
// Fields: the values a screen (or the whole app) exposes to the settings panel
// ---------------------------------------------------------------------------

interface FieldBase<K extends string, V> {
  kind: K;
  label: string;
  description?: string;
  default: V;
}

export type BooleanField = FieldBase<'boolean', boolean>;

export interface SelectOption<T extends string = string> {
  value: T;
  label: string;
}

export interface SelectField<T extends string = string> extends FieldBase<'select', T> {
  options: SelectOption<T>[];
}

export interface NumberField extends FieldBase<'number', number> {
  min?: number;
  max?: number;
  step?: number;
}

export interface TextField extends FieldBase<'text', string> {
  multiline?: boolean;
}

export type JsonField<T = unknown> = FieldBase<'json', T>;

export type FieldSpec = BooleanField | SelectField | NumberField | TextField | JsonField;

export type FieldMap = Record<string, FieldSpec>;

/** The runtime value type a field holds. */
export type FieldValue<F> =
  F extends SelectField<infer T> ? T :
  F extends JsonField<infer T> ? T :
  F extends FieldBase<string, infer V> ? V :
  never;

/** The values object a field map describes. */
export type FieldValues<M extends FieldMap> = { [K in keyof M]: FieldValue<M[K]> };

export type Values = Record<string, unknown>;

// ---------------------------------------------------------------------------
// Manifest: what the adapter declares about the prototype
// ---------------------------------------------------------------------------

export interface ManifestScreen {
  kind: 'screen';
  id: string;
  title: string;
  description?: string;
  fields: FieldMap;
  /** Screens this one can move to; drawn as arrows in the flow view. */
  links: string[];
  /** Global values applied when the workbench jumps straight to this screen. */
  enterWith: Values;
  /**
   * How people reach this screen from outside the app (a deep link, a push
   * notification…). Set only on external entry points; the entry screen
   * always counts as one.
   */
  entryPoint?: string;
}

export interface ManifestGroup {
  kind: 'group';
  id: string;
  title: string;
  children: ManifestNode[];
}

export type ManifestNode = ManifestScreen | ManifestGroup;

export interface Manifest {
  protocol: number;
  app: { name: string; description?: string };
  entry: string;
  global: FieldMap;
  tree: ManifestNode[];
  /** Problems found in the adapter declaration, shown to the person in the workbench. */
  warnings: string[];
}

// ---------------------------------------------------------------------------
// Snapshot: the full state of a running prototype at one moment
// ---------------------------------------------------------------------------

/** How the settings panel shows one field right now. Leave it out for a normal field. */
export interface FieldUiState {
  /**
   * The value cannot be changed from the panel. Prefer a short reason
   * ("로그인 상태에서만 쓸 수 있어요") over `true`: the panel shows it next to the
   * field. `false` and `''` mean enabled.
   */
  disabled?: boolean | string;
  /** Leave the field out of the panel. Prefer `disabled` with a reason. */
  hidden?: boolean;
}

/** Panel state per field. Only fields that differ from normal need an entry. */
export interface FieldStates {
  /** Global value key → state. */
  global?: Record<string, FieldUiState>;
  /** Screen id → value key → state. */
  screens?: Record<string, Record<string, FieldUiState>>;
}

export interface Snapshot {
  screen: string | null;
  global: Values;
  screens: Record<string, Values>;
  /**
   * Adapter-owned state beyond the declared values (from `persist.save()`), so
   * history "go back" can bring back exactly what was on screen.
   */
  extra?: unknown;
  /**
   * Which fields the panel disables or hides in this state. Always the whole
   * picture: a field without an entry is enabled and visible, and so is
   * everything when this is missing. Derived from the state, never part of it:
   * a prototype handling `restore` works it out again instead of reading it.
   */
  fieldStates?: FieldStates;
}

export type Scope = 'global' | 'screen';

/** Who started a change: the person using the prototype, or the workbench panel. */
export type Via = 'app' | 'workbench';

export type Cause =
  | { kind: 'navigate'; screen: string; from: string | null; via: Via; jump: boolean }
  | { kind: 'state'; scope: Scope; screen?: string; key: string; value: unknown; via: Via }
  | { kind: 'screen-reset'; screen: string }
  | { kind: 'restore' }
  | { kind: 'restart' };

// ---------------------------------------------------------------------------
// Messages
// ---------------------------------------------------------------------------

/** Prototype (SDK) → workbench. */
export type ToWorkbench =
  | { type: 'hello'; manifest: Manifest; snapshot: Snapshot }
  | { type: 'snapshot'; snapshot: Snapshot; cause: Cause }
  | { type: 'action'; label: string; screen: string | null }
  /**
   * Something changed without a declared value changing (a sheet opened, a field
   * became unavailable). Adds no history entry; a part left out is unchanged.
   */
  | { type: 'extra'; extra?: unknown; fieldStates?: FieldStates }
  | { type: 'warning'; message: string }
  /** The adapter could not start (e.g. a mistake in its declaration). */
  | { type: 'error'; message: string };

/** Workbench → prototype (SDK). */
export type ToPrototype =
  | { type: 'connect' }
  | { type: 'jump'; screen: string }
  | { type: 'set'; scope: Scope; screen?: string; key: string; value: unknown }
  | { type: 'reset-screen'; screen: string }
  | { type: 'restore'; snapshot: Snapshot }
  | { type: 'restart' };

export type Envelope<M> = M & { source: typeof MESSAGE_SOURCE; protocol: number };

export function wrap<M extends object>(message: M): Envelope<M> {
  return { ...message, source: MESSAGE_SOURCE, protocol: PROTOCOL_VERSION };
}

export function isEnvelope(data: unknown): data is Envelope<{ type: string }> {
  return (
    typeof data === 'object' &&
    data !== null &&
    (data as { source?: unknown }).source === MESSAGE_SOURCE &&
    typeof (data as { type?: unknown }).type === 'string'
  );
}

// ---------------------------------------------------------------------------
// Manifest helpers used by both sides
// ---------------------------------------------------------------------------

export function flattenScreens(tree: ManifestNode[]): ManifestScreen[] {
  const out: ManifestScreen[] = [];
  const walk = (nodes: ManifestNode[]) => {
    for (const node of nodes) {
      if (node.kind === 'screen') out.push(node);
      else walk(node.children);
    }
  };
  walk(tree);
  return out;
}

/** The panel state of one field; `screen` is needed for the `'screen'` scope. */
export function fieldStateOf(snapshot: Snapshot, scope: Scope, key: string, screen?: string | null): FieldUiState {
  const states = scope === 'global' ? snapshot.fieldStates?.global : snapshot.fieldStates?.screens?.[screen ?? ''];
  return states?.[key] ?? {};
}

export function defaultsOf(fields: FieldMap): Values {
  const values: Values = {};
  for (const [key, spec] of Object.entries(fields)) values[key] = structuredClone(spec.default);
  return values;
}
