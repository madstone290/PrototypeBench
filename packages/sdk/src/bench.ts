import {
  defaultsOf,
  fieldStateOf,
  flattenScreens,
  isEnvelope,
  PROTOCOL_VERSION,
  wrap,
  type Cause,
  type FieldMap,
  type FieldStates,
  type FieldUiState,
  type FieldValue,
  type FieldValues,
  type Manifest,
  type ManifestNode,
  type ManifestScreen,
  type Scope,
  type Snapshot,
  type ToPrototype,
  type ToWorkbench,
  type Values,
  type Via,
} from './protocol';
import { CUSTOM_PRESET, isSame, PRESET_KEY, ScreenPresets, withPresetField, type PresetDef } from './presets';

// ---------------------------------------------------------------------------
// Adapter configuration
// ---------------------------------------------------------------------------

export interface ScreenDef {
  id: string;
  title: string;
  description?: string;
  /** Values of this screen the workbench can change. */
  state?: FieldMap;
  /**
   * Combinations of those values to choose from in one go. Adds a `preset`
   * value in front, which follows along when single values change. The first
   * one is how the screen starts.
   */
  presets?: PresetDef[];
  /** Screens reachable from this one. */
  links?: string[];
  /** Global values to apply when the workbench jumps straight here (e.g. `{ loggedIn: true }`). */
  enterWith?: Values;
  /**
   * Marks a screen people can open from outside the app besides the entry
   * screen, such as a deep link or a push notification. `true`, or a short
   * label saying how (e.g. `'푸시 알림'`).
   */
  entryPoint?: true | string;
}

export interface GroupDef {
  id: string;
  title: string;
  children: NodeDef[];
}

export type NodeDef = ScreenDef | GroupDef;

/** What `fieldStates` returns: `FieldStates` with the global keys checked. */
export interface BenchFieldStates<G extends FieldMap> {
  global?: { [K in keyof G]?: FieldUiState };
  screens?: Record<string, Record<string, FieldUiState>>;
}

export interface BenchConfig<G extends FieldMap> {
  app: { name: string; description?: string };
  /** The screen the app starts on. */
  entry: string;
  /** Values that belong to the whole app and survive screen changes. */
  global?: G;
  /** The screen tree shown on the left of the workbench. */
  screens: NodeDef[];
  /**
   * Move the prototype's own router to a screen. When omitted, the SDK keeps
   * track of the current screen itself, starting on `entry`, and the app
   * renders from `getSnapshot().screen`.
   */
  navigate?: (screen: string) => void;
  /** Record clicks on buttons and links in the workbench history. Default `true`. */
  captureClicks?: boolean;
  /**
   * Save and bring back state the declared values do not cover, so history
   * "go back" restores exactly what was on screen. `save` must return
   * structured-clone friendly data (no functions). When `load` is given, it
   * replaces `navigate` for restores and must move the prototype itself.
   */
  persist?: { save: () => unknown; load: (data: unknown, snapshot: Snapshot) => void };
  /**
   * Which fields the settings panel disables (preferably with a reason) or
   * hides, worked out from the current state. Runs after every change, so keep
   * it quick and free of side effects. The panel cannot set a disabled or
   * hidden field; the prototype's own code still can.
   *
   * ```ts
   * fieldStates: (s) => ({
   *   global: { userName: { disabled: !s.global.loggedIn && '로그인 상태에서만 쓸 수 있어요' } },
   * })
   * ```
   */
  fieldStates?(snapshot: Snapshot & { global: FieldValues<NoInfer<G>> }): BenchFieldStates<NoInfer<G>> | undefined;
  /**
   * Work out `fieldStates` again when the window is resized, for fields that
   * depend on the width. Default `true`; does nothing without `fieldStates`.
   */
  refreshOnResize?: boolean;
  /** Problems the adapter found in its own declaration; listed in the workbench. */
  warnings?: string[];
  /**
   * Origins allowed to drive the prototype. When omitted, the first origin
   * that connects is the only one accepted afterwards.
   */
  allowedOrigins?: string[];
}

/** How the SDK talks to the workbench. The default uses `window.parent.postMessage`. */
export interface Transport {
  post(message: ToWorkbench): void;
  listen(handler: (message: ToPrototype) => void): () => void;
}

export interface BenchOptions {
  /** Override the transport; `null` disables messaging (standalone mode). */
  transport?: Transport | null;
}

/** What to change on the way to a screen. */
export interface GoOptions {
  /** A preset of that screen; the values below are applied on top of it. */
  preset?: string;
  /** Values of that screen. */
  state?: Values;
  global?: Values;
}

// ---------------------------------------------------------------------------
// Bench
// ---------------------------------------------------------------------------

export class Bench<G extends FieldMap = FieldMap> {
  readonly manifest: Manifest;
  readonly embedded: boolean;

  private readonly config: BenchConfig<G>;
  private readonly screensById: Map<string, ManifestScreen>;
  private readonly presetsById: Map<string, ScreenPresets>;
  private readonly transport: Transport | null;
  private readonly listeners = new Set<(cause: Cause) => void>();
  private snapshot: Snapshot;
  private stopFns: (() => void)[] = [];
  /** `fieldStates` problems already reported since the last hello. */
  private readonly reported = new Set<string>();

  constructor(config: BenchConfig<G>, options: BenchOptions = {}) {
    this.config = config;
    this.transport = options.transport === undefined ? windowTransport(config.allowedOrigins) : options.transport;
    try {
      this.manifest = buildManifest(config);
    } catch (error) {
      // Tell the workbench why instead of leaving it waiting for a hello.
      this.transport?.post({ type: 'error', message: error instanceof Error ? error.message : String(error) });
      throw error;
    }
    this.screensById = new Map(flattenScreens(this.manifest.tree).map((s) => [s.id, s]));
    this.presetsById = presetsByScreen(config.screens);
    this.embedded = this.transport !== null;
    this.snapshot = this.initialSnapshot(this.initialScreen());
  }

  // -- reading -------------------------------------------------------------

  getSnapshot = (): Snapshot => this.snapshot;

  /** Called after every change with its cause (who changed what). */
  subscribe = (listener: (cause: Cause) => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  global<K extends keyof G & string>(key: K): FieldValue<G[K]> {
    return this.snapshot.global[key] as FieldValue<G[K]>;
  }

  screenState<V extends Values = Values>(screen: string): V {
    this.requireScreen(screen);
    return (this.snapshot.screens[screen] ?? {}) as V;
  }

  // -- writing (from the prototype's own code) -----------------------------

  setGlobal<K extends keyof G & string>(key: K, value: FieldValue<G[K]>): void {
    this.applyGlobal(key, value, 'app');
  }

  setScreenState(screen: string, key: string, value: unknown): void {
    this.applyScreen(screen, key, value, 'app');
  }

  /** Change several values of a screen as one step. */
  setScreenStates(screen: string, patch: Values): void {
    this.requireScreen(screen);
    this.change(screen, { state: patch }, 'app');
  }

  /** Choose one of the screen's presets, as the settings panel does. */
  applyPreset(screen: string, preset: string): void {
    this.applyScreen(screen, PRESET_KEY, preset, 'app');
  }

  /**
   * Navigate inside the prototype (a button the user pressed, a redirect…),
   * setting values along the way as part of the same step. On the screen that
   * is already current, `options` only change the values.
   */
  go(screen: string, options?: GoOptions): void {
    this.requireScreen(screen);
    const from = this.snapshot.screen;
    if (options && from === screen) {
      this.change(screen, options, 'app');
      return;
    }
    if (options) this.commit({ ...this.patched(screen, options).snapshot, screen }, { kind: 'navigate', screen, from, via: 'app', jump: false });
    else this.moveTo(screen, 'app', false);
    this.config.navigate?.(screen);
  }

  /**
   * Tell the SDK the prototype's own router moved (browser back, a link…).
   * Calls for the screen that is already current are ignored.
   */
  reportScreen(screen: string): void {
    if (!this.screensById.has(screen) || screen === this.snapshot.screen) return;
    this.moveTo(screen, 'app', false);
  }

  /** Record a user action in the workbench history. */
  action(label: string): void {
    this.transport?.post({ type: 'action', label, screen: this.snapshot.screen });
  }

  /**
   * Re-save the adapter state (`persist.save`) and work out `fieldStates` again
   * after the prototype changed something no declared value covers, such as
   * opening a sheet. Call it after the prototype re-renders.
   */
  refresh(): void {
    const { persist, fieldStates } = this.config;
    const next = this.withFieldStates(persist ? { ...this.snapshot, extra: this.saveExtra() } : this.snapshot);
    if (next === this.snapshot) return;
    this.snapshot = next;
    this.transport?.post({
      type: 'extra',
      ...(persist ? { extra: next.extra } : {}),
      ...(fieldStates ? { fieldStates: next.fieldStates } : {}),
    });
  }

  /** Show a problem to the person using the workbench. */
  warn(message: string): void {
    console.warn(`[prototypebench] ${message}`);
    this.transport?.post({ type: 'warning', message });
  }

  // -- lifecycle -----------------------------------------------------------

  /** Start talking to the workbench. Returns a function that stops it. */
  start(): () => void {
    if (this.stopFns.length > 0) return () => this.stop();
    if (this.transport) {
      this.stopFns.push(this.transport.listen((m) => this.handle(m)));
      if (this.config.captureClicks !== false && typeof document !== 'undefined') {
        const onClick = (e: MouseEvent) => {
          const label = clickLabel(e.target);
          if (label) this.action(label);
        };
        document.addEventListener('click', onClick, true);
        this.stopFns.push(() => document.removeEventListener('click', onClick, true));
      }
      if (this.config.fieldStates && this.config.refreshOnResize !== false && typeof window !== 'undefined') {
        const onResize = () => this.refreshFieldStates();
        window.addEventListener('resize', onResize);
        this.stopFns.push(() => window.removeEventListener('resize', onResize));
      }
      this.sendHello();
    }
    return () => this.stop();
  }

  stop(): void {
    for (const fn of this.stopFns) fn();
    this.stopFns = [];
  }

  // -- workbench commands ----------------------------------------------------

  private handle(message: ToPrototype): void {
    switch (message.type) {
      case 'connect':
        this.sendHello();
        break;
      case 'jump':
        this.jump(message.screen);
        break;
      case 'set':
        // Only the panel is held back: the prototype's own code may still change
        // the value, and reset, restore and restart replace the state as a whole.
        if (this.isLocked(message.scope, message.key, message.screen)) break;
        if (message.scope === 'global') this.applyGlobal(message.key, message.value, 'workbench');
        else if (message.screen) this.applyScreen(message.screen, message.key, message.value, 'workbench');
        break;
      case 'reset-screen':
        this.resetScreen(message.screen);
        break;
      case 'restore':
        this.restore(message.snapshot);
        break;
      case 'restart':
        this.restart();
        break;
    }
  }

  /** Go straight to a screen with its default values, as the workbench tree does. */
  jump(screen: string): void {
    const def = this.requireScreen(screen);
    const from = this.snapshot.screen;
    this.commit(
      {
        screen,
        global: { ...this.snapshot.global, ...structuredClone({ ...def.enterWith, ...this.firstPreset(def)?.global }) },
        screens: { ...this.snapshot.screens, [screen]: defaultsOf(def.fields) },
      },
      { kind: 'navigate', screen, from, via: 'workbench', jump: true },
    );
    this.config.navigate?.(screen);
  }

  resetScreen(screen: string): void {
    const def = this.requireScreen(screen);
    this.commit(
      { ...this.snapshot, screens: { ...this.snapshot.screens, [screen]: defaultsOf(def.fields) } },
      { kind: 'screen-reset', screen },
    );
  }

  /** Replace the whole state with an earlier snapshot (history "go back"). */
  restore(snapshot: Snapshot): void {
    const base = this.initialSnapshot(snapshot.screen);
    const screens: Record<string, Values> = {};
    for (const id of Object.keys(base.screens)) {
      screens[id] = { ...base.screens[id], ...snapshot.screens[id] };
    }
    const screen = snapshot.screen && this.screensById.has(snapshot.screen) ? snapshot.screen : this.initialScreen();
    const next: Snapshot = { screen, global: { ...base.global, ...snapshot.global }, screens: structuredClone(screens) };
    // A snapshot saved before the presets were declared, or changed, does not name the right one.
    for (const [id, presets] of this.presetsById) {
      const values = next.screens[id]!;
      values[PRESET_KEY] = presets.detect(values, next.global, values[PRESET_KEY]);
    }
    if (snapshot.extra !== undefined) next.extra = snapshot.extra;
    this.commit(next, { kind: 'restore' }, false);
    if (this.config.persist && snapshot.extra !== undefined) this.config.persist.load(snapshot.extra, next);
    else if (screen) this.config.navigate?.(screen);
  }

  /** Back to the entry screen with every value at its default. */
  restart(): void {
    this.commit(this.initialSnapshot(this.manifest.entry), { kind: 'restart' });
    this.config.navigate?.(this.manifest.entry);
  }

  // -- internals -------------------------------------------------------------

  private applyGlobal(key: string, value: unknown, via: Via): void {
    if (!(key in this.manifest.global)) {
      this.warn(`선언하지 않은 전역 값 "${key}"을 바꾸려고 했어요.`);
      return;
    }
    if (isSame(this.snapshot.global[key], value)) return;
    this.commit(
      { ...this.snapshot, global: { ...this.snapshot.global, [key]: value } },
      { kind: 'state', scope: 'global', key, value, via },
    );
  }

  private applyScreen(screen: string, key: string, value: unknown, via: Via): void {
    this.requireScreen(screen);
    this.change(screen, { state: { [key]: value } }, via);
  }

  /** Change values of a screen, and app-wide ones with them, in one commit. */
  private change(screen: string, options: GoOptions, via: Via): void {
    const { snapshot, changed } = this.patched(screen, options);
    if (changed) this.commit(snapshot, { kind: 'state', ...changed, via });
  }

  /**
   * The snapshot with these changes, and the one to name as their cause: the
   * chosen preset, else the first value that differs.
   */
  private patched(
    screen: string,
    { preset: presetId, state = {}, global = {} }: GoOptions,
  ): { snapshot: Snapshot; changed: { scope: Scope; screen?: string; key: string; value: unknown } | null } {
    const def = this.requireScreen(screen);
    const presets = this.presetsById.get(screen);
    const before = this.snapshot.screens[screen] ?? {};
    const patch = { ...state };
    if (presets && PRESET_KEY in patch) {
      // Part of the values when someone passes them all back: only a different one is a choice.
      if (patch[PRESET_KEY] !== before[PRESET_KEY] || Object.keys(patch).length === 1) presetId ??= patch[PRESET_KEY] as string;
      delete patch[PRESET_KEY];
    }

    const chosen = presetId === undefined || presetId === CUSTOM_PRESET ? undefined : presets?.get(presetId);
    if (!chosen && presetId !== undefined && presetId !== CUSTOM_PRESET) this.warn(`화면 "${screen}"에 선언하지 않은 프리셋 "${presetId}"을 고르려고 했어요.`);

    const declared = (values: Values, fields: FieldMap, where: string): Values =>
      Object.fromEntries(
        Object.entries(values).filter(([key]) => {
          if (key in fields) return true;
          this.warn(`${where} "${key}"을 바꾸려고 했어요.`);
          return false;
        }),
      );
    const screenPatch = declared(patch, def.fields, `화면 "${screen}"에 선언하지 않은 값`);
    const globalPatch = declared(global, this.manifest.global, '선언하지 않은 전역 값');

    const nextGlobal = { ...this.snapshot.global, ...structuredClone(chosen?.global), ...globalPatch };
    const nextValues = { ...(chosen ? presets!.valuesOf(chosen) : before), ...screenPatch };
    const firstChange = (a: Values, b: Values, keys: string[]) => keys.find((key) => !isSame(a[key], b[key]));
    const screenKey = firstChange(before, nextValues, [...Object.keys(screenPatch), ...Object.keys(nextValues)]);
    const globalKey = firstChange(this.snapshot.global, nextGlobal, Object.keys(nextGlobal));
    if (screenKey === undefined && globalKey === undefined) return { snapshot: this.snapshot, changed: null };
    if (presets && screenKey !== undefined) nextValues[PRESET_KEY] = presets.detect(nextValues, nextGlobal, chosen?.id);

    return {
      snapshot: { ...this.snapshot, global: nextGlobal, screens: { ...this.snapshot.screens, [screen]: nextValues } },
      changed: chosen
        ? { scope: 'screen', screen, key: PRESET_KEY, value: nextValues[PRESET_KEY] }
        : screenKey !== undefined
          ? { scope: 'screen', screen, key: screenKey, value: nextValues[screenKey] }
          : { scope: 'global', key: globalKey!, value: nextGlobal[globalKey!] },
    };
  }

  private moveTo(screen: string, via: Via, jump: boolean): void {
    const from = this.snapshot.screen;
    if (from === screen) return;
    this.commit({ ...this.snapshot, screen }, { kind: 'navigate', screen, from, via, jump });
  }

  private commit(next: Snapshot, cause: Cause, saveExtra = true): void {
    if (saveExtra && this.config.persist) next = { ...next, extra: this.saveExtra() };
    next = this.withFieldStates(next);
    this.snapshot = next;
    // Post before notifying: a listener may change state again, and its newer
    // snapshot must reach the workbench after this one, not before it.
    this.transport?.post({ type: 'snapshot', snapshot: next, cause });
    for (const listener of [...this.listeners]) listener(cause);
  }

  private saveExtra(): unknown {
    try {
      return this.config.persist!.save();
    } catch (error) {
      this.warn(`persist.save()가 실패했어요: ${error instanceof Error ? error.message : String(error)}`);
      return undefined;
    }
  }

  private isLocked(scope: Scope, key: string, screen?: string): boolean {
    const state = fieldStateOf(this.snapshot, scope, key, screen);
    return Boolean(state.disabled || state.hidden);
  }

  /** The snapshot with up-to-date `fieldStates`; the same object when nothing changed. */
  private withFieldStates(snapshot: Snapshot): Snapshot {
    if (!this.config.fieldStates) return snapshot;
    const { fieldStates: before, ...state } = snapshot;
    const fieldStates = this.computeFieldStates(state);
    return isSame(before, fieldStates) ? snapshot : { ...state, fieldStates };
  }

  /** Run the adapter's callback and keep only what matters: declared fields that are disabled or hidden. */
  private computeFieldStates(snapshot: Snapshot): FieldStates {
    const out: FieldStates = {};
    try {
      const raw = this.config.fieldStates!(snapshot as Snapshot & { global: FieldValues<G> }) ?? {};
      const global = this.cleanStates(raw.global, this.manifest.global, '전역 값');
      if (global) out.global = global;
      for (const [id, states] of Object.entries(raw.screens ?? {})) {
        const def = this.screensById.get(id);
        if (!def) {
          this.warnOnce(`fieldStates에 선언하지 않은 화면 "${id}"이 있어요.`);
          continue;
        }
        const screen = this.cleanStates(states, def.fields, `화면 "${id}"의 값`);
        if (screen) (out.screens ??= {})[id] = screen;
      }
    } catch (error) {
      // A mistake here must not lock anyone out of the panel.
      this.warnOnce(`fieldStates()가 실패해서 모든 값을 활성으로 둬요: ${error instanceof Error ? error.message : String(error)}`);
      return {};
    }
    return out;
  }

  private cleanStates(states: Record<string, FieldUiState | undefined> | undefined, fields: FieldMap, where: string): Record<string, FieldUiState> | null {
    const out: Record<string, FieldUiState> = {};
    for (const [key, state] of Object.entries(states ?? {})) {
      if (!(key in fields)) {
        this.warnOnce(`fieldStates에 선언하지 않은 ${where} "${key}"이 있어요.`);
        continue;
      }
      const clean: FieldUiState = {};
      if (state?.disabled) clean.disabled = typeof state.disabled === 'string' ? state.disabled : true;
      if (state?.hidden) clean.hidden = true;
      if (clean.disabled || clean.hidden) out[key] = clean;
    }
    return Object.keys(out).length > 0 ? out : null;
  }

  private warnOnce(message: string): void {
    if (this.reported.has(message)) return;
    this.reported.add(message);
    this.warn(message);
  }

  /** Like `refresh`, for `fieldStates` alone: the saved adapter state may be large, and resizing fires often. */
  private refreshFieldStates(): void {
    const next = this.withFieldStates(this.snapshot);
    if (next === this.snapshot) return;
    this.snapshot = next;
    this.transport?.post({ type: 'extra', fieldStates: next.fieldStates });
  }

  private sendHello(): void {
    this.reported.clear();
    this.snapshot = this.withFieldStates(this.snapshot);
    this.transport?.post({ type: 'hello', manifest: this.manifest, snapshot: this.snapshot });
  }

  /** An app with its own router says where it is (`reportScreen`, `go`); without one, it starts on the entry. */
  private initialScreen(): string | null {
    return this.config.navigate ? null : this.manifest.entry;
  }

  private firstPreset(def: ManifestScreen): PresetDef | undefined {
    return this.presetsById.get(def.id)?.get(def.fields[PRESET_KEY]?.default);
  }

  private initialSnapshot(screen: string | null): Snapshot {
    const screens: Record<string, Values> = {};
    for (const s of this.screensById.values()) screens[s.id] = defaultsOf(s.fields);
    return { screen, global: defaultsOf(this.manifest.global), screens };
  }

  private requireScreen(screen: string): ManifestScreen {
    const def = this.screensById.get(screen);
    if (!def) throw new Error(`[prototypebench] unknown screen "${screen}"`);
    return def;
  }
}

export function createBench<G extends FieldMap>(config: BenchConfig<G>, options?: BenchOptions): Bench<G> {
  return new Bench(config, options);
}

// ---------------------------------------------------------------------------
// helpers
// ---------------------------------------------------------------------------

function isGroup(node: NodeDef): node is GroupDef {
  return 'children' in node;
}

function presetsByScreen(nodes: NodeDef[], out = new Map<string, ScreenPresets>()): Map<string, ScreenPresets> {
  for (const node of nodes) {
    if (isGroup(node)) presetsByScreen(node.children, out);
    else if (node.presets?.length) out.set(node.id, new ScreenPresets(node.presets, node.state ?? {}));
  }
  return out;
}

/** Turn the adapter config into the manifest, checking it for mistakes. */
export function buildManifest<G extends FieldMap>(config: BenchConfig<G>): Manifest {
  const ids = new Set<string>();
  const global = config.global ?? ({} as G);

  const convert = (nodes: NodeDef[]): ManifestNode[] =>
    nodes.map((node) => {
      if (ids.has(node.id)) throw new Error(`[prototypebench] duplicate id "${node.id}"`);
      ids.add(node.id);
      if (isGroup(node)) return { kind: 'group', id: node.id, title: node.title, children: convert(node.children) };
      for (const key of Object.keys(node.enterWith ?? {})) {
        if (!(key in global)) {
          throw new Error(`[prototypebench] screen "${node.id}" enterWith uses unknown global value "${key}"`);
        }
      }
      return {
        kind: 'screen',
        id: node.id,
        title: node.title,
        ...(node.description ? { description: node.description } : {}),
        fields: withPresetField(node.id, node.state ?? {}, node.presets ?? [], global),
        links: node.links ?? [],
        enterWith: node.enterWith ?? {},
        ...(node.id === config.entry
          ? { entryPoint: typeof node.entryPoint === 'string' ? node.entryPoint : '앱 시작' }
          : node.entryPoint
            ? { entryPoint: node.entryPoint === true ? '외부 진입' : node.entryPoint }
            : {}),
      };
    });

  const tree = convert(config.screens);
  const screens = flattenScreens(tree);
  const screenIds = new Set(screens.map((s) => s.id));
  if (!screenIds.has(config.entry)) throw new Error(`[prototypebench] entry screen "${config.entry}" is not declared`);
  for (const s of screens) {
    for (const link of s.links) {
      if (!screenIds.has(link)) throw new Error(`[prototypebench] screen "${s.id}" links to unknown screen "${link}"`);
    }
  }

  return { protocol: PROTOCOL_VERSION, app: config.app, entry: config.entry, global, tree, warnings: [...(config.warnings ?? []), ...lintScreens(screens, config.entry)] };
}

/** Declaration smells that are not fatal: repeated links, screens no entry point reaches. */
function lintScreens(screens: ManifestScreen[], entry: string): string[] {
  const warnings: string[] = [];
  const byId = new Map(screens.map((s) => [s.id, s]));
  for (const s of screens) {
    const dup = s.links.filter((l, i) => s.links.indexOf(l) !== i);
    if (dup.length > 0) warnings.push(`화면 "${s.id}"의 links에 같은 화면이 두 번 있어요: ${[...new Set(dup)].join(', ')}`);
  }
  const roots = screens.filter((s) => s.id === entry || s.entryPoint !== undefined).map((s) => s.id);
  const seen = new Set(roots);
  const queue = [...roots];
  while (queue.length > 0) {
    for (const link of byId.get(queue.shift()!)?.links ?? []) {
      if (!seen.has(link)) {
        seen.add(link);
        queue.push(link);
      }
    }
  }
  const unreachable = screens.filter((s) => !seen.has(s.id)).map((s) => s.id);
  if (unreachable.length > 0) warnings.push(`진입점에서 링크로 닿을 수 없는 화면이 있어요: ${unreachable.join(', ')}. links나 entryPoint가 빠졌는지 확인하세요.`);
  return warnings;
}

function clickLabel(target: EventTarget | null): string | null {
  if (!(target instanceof Element)) return null;
  const el = target.closest('[data-bench-action], button, a, [role="button"]');
  if (!el) return null;
  // innerText keeps the gaps between block/flex children that textContent drops.
  const text = el instanceof HTMLElement && typeof el.innerText === 'string' ? el.innerText : (el.textContent ?? '');
  const label = el.getAttribute('data-bench-action') ?? el.getAttribute('aria-label') ?? text.replace(/\s+/g, ' ').trim();
  if (!label) return null;
  return label.length > 40 ? `${label.slice(0, 39)}…` : label;
}

/**
 * Messages only from the parent window. Commands are accepted from
 * `allowedOrigins` when given; otherwise the first origin that connects is
 * locked in and others are ignored.
 */
function windowTransport(allowedOrigins?: string[]): Transport | null {
  if (typeof window === 'undefined' || window.parent === window) return null;
  let targetOrigin = '*';
  let lockedOrigin: string | null = null;
  let warnedVersion = false;
  const accepts = (origin: string) =>
    allowedOrigins ? allowedOrigins.includes(origin) : lockedOrigin === null || origin === lockedOrigin;
  return {
    post(message) {
      window.parent.postMessage(wrap(message), targetOrigin);
    },
    listen(handler) {
      const onMessage = (event: MessageEvent) => {
        if (event.source !== window.parent || !isEnvelope(event.data)) return;
        if (!accepts(event.origin)) {
          console.warn(`[prototypebench] ignored a command from ${event.origin}`);
          return;
        }
        if (event.data.protocol !== PROTOCOL_VERSION && !warnedVersion) {
          warnedVersion = true;
          console.warn(`[prototypebench] workbench protocol ${String(event.data.protocol)} differs from SDK protocol ${PROTOCOL_VERSION}`);
        }
        if (event.data.type === 'connect' && event.origin && event.origin !== 'null') {
          lockedOrigin ??= event.origin;
          targetOrigin = event.origin;
        }
        handler(event.data as unknown as ToPrototype);
      };
      window.addEventListener('message', onMessage);
      return () => window.removeEventListener('message', onMessage);
    },
  };
}
