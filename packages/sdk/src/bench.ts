import {
  defaultsOf,
  flattenScreens,
  isEnvelope,
  PROTOCOL_VERSION,
  wrap,
  type Cause,
  type FieldMap,
  type FieldValue,
  type Manifest,
  type ManifestNode,
  type ManifestScreen,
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
  private readonly listeners = new Set<() => void>();
  private snapshot: Snapshot;
  private stopFns: (() => void)[] = [];

  constructor(config: BenchConfig<G>, options: BenchOptions = {}) {
    this.config = config;
    this.manifest = buildManifest(config);
    this.screensById = new Map(flattenScreens(this.manifest.tree).map((s) => [s.id, s]));
    this.transport = options.transport === undefined ? windowTransport() : options.transport;
    this.embedded = this.transport !== null;
    this.snapshot = this.initialSnapshot(null);
  }

  // -- reading -------------------------------------------------------------

  getSnapshot = (): Snapshot => this.snapshot;

  subscribe = (listener: () => void): (() => void) => {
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
    this.commit(
      { screen, global: { ...base.global, ...snapshot.global }, screens: structuredClone(screens) },
      { kind: 'restore' },
    );
    if (screen) this.config.navigate?.(screen);
  }

  /** Back to the entry screen with every value at its default. */
  restart(): void {
    this.commit(this.initialSnapshot(this.manifest.entry), { kind: 'restart' });
    this.config.navigate?.(this.manifest.entry);
  }

  // -- internals -------------------------------------------------------------

  private applyGlobal(key: string, value: unknown, via: Via): void {
    if (!(key in this.manifest.global)) {
      console.warn(`[prototypebench] unknown global value "${key}"`);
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
      console.warn(`[prototypebench] unknown value "${key}" on screen "${screen}"`);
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

  private commit(next: Snapshot, cause: Cause): void {
    this.snapshot = next;
    // Post before notifying: a listener may change state again, and its newer
    // snapshot must reach the workbench after this one, not before it.
    this.transport?.post({ type: 'snapshot', snapshot: next, cause });
    for (const listener of [...this.listeners]) listener();
  }

  private sendHello(): void {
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

  return { protocol: PROTOCOL_VERSION, app: config.app, entry: config.entry, global, tree };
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

function windowTransport(): Transport | null {
  if (typeof window === 'undefined' || window.parent === window) return null;
  let targetOrigin = '*';
  return {
    post(message) {
      window.parent.postMessage(wrap(message), targetOrigin);
    },
    listen(handler) {
      const onMessage = (event: MessageEvent) => {
        if (event.source !== window.parent || !isEnvelope(event.data)) return;
        if (event.data.type === 'connect' && event.origin && event.origin !== 'null') targetOrigin = event.origin;
        handler(event.data as unknown as ToPrototype);
      };
      window.addEventListener('message', onMessage);
      return () => window.removeEventListener('message', onMessage);
    },
  };
}
