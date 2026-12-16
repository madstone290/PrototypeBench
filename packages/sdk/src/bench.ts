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

// ---------------------------------------------------------------------------
// Adapter configuration
// ---------------------------------------------------------------------------

export interface ScreenDef {
  id: string;
  title: string;
  description?: string;
  /** Values of this screen the workbench can change. */
  state?: FieldMap;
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
   * track of the current screen itself and the app renders from
   * `getSnapshot().screen`.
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

// ---------------------------------------------------------------------------
// Bench
// ---------------------------------------------------------------------------

export class Bench<G extends FieldMap = FieldMap> {
  readonly manifest: Manifest;
  readonly embedded: boolean;

  private readonly config: BenchConfig<G>;
  private readonly screensById: Map<string, ManifestScreen>;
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
    this.embedded = this.transport !== null;
    this.snapshot = this.initialSnapshot(null);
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

  /** Navigate inside the prototype (a button the user pressed, a redirect…). */
  go(screen: string): void {
    this.requireScreen(screen);
    this.moveTo(screen, 'app', false);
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
        global: { ...this.snapshot.global, ...structuredClone(def.enterWith) },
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
    const screen = snapshot.screen && this.screensById.has(snapshot.screen) ? snapshot.screen : null;
    const next: Snapshot = { screen, global: { ...base.global, ...snapshot.global }, screens: structuredClone(screens) };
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
    const def = this.requireScreen(screen);
    if (!(key in def.fields)) {
      this.warn(`화면 "${screen}"에 선언하지 않은 값 "${key}"을 바꾸려고 했어요.`);
      return;
    }
    const current = this.snapshot.screens[screen] ?? {};
    if (isSame(current[key], value)) return;
    this.commit(
      { ...this.snapshot, screens: { ...this.snapshot.screens, [screen]: { ...current, [key]: value } } },
      { kind: 'state', scope: 'screen', screen, key, value, via },
    );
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

  private sendHello(): void {
    this.reported.clear();
    this.snapshot = this.withFieldStates(this.snapshot);
    this.transport?.post({ type: 'hello', manifest: this.manifest, snapshot: this.snapshot });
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
        fields: node.state ?? {},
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

function isSame(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a === 'object' && typeof b === 'object' && a !== null && b !== null) {
    return JSON.stringify(a) === JSON.stringify(b);
  }
  return false;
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
