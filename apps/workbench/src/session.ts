import { flattenScreens, type Cause, type Manifest, type Snapshot, type ToWorkbench } from '@prototypebench/sdk';

/** Which history entry a "go back" returned to. */
export interface RestoreTarget {
  id: number;
  time: number;
  screen: string | null;
}

export type HistoryEvent =
  | Exclude<Cause, { kind: 'restore' }>
  | { kind: 'restore'; target?: RestoreTarget }
  | { kind: 'connect' }
  | { kind: 'reload' }
  | { kind: 'action'; label: string };

export interface HistoryEntry {
  id: number;
  time: number;
  event: HistoryEvent;
  /** The prototype's state right after this entry; "go back" restores it. */
  snapshot: Snapshot;
}

/** `idle`: no address to connect to. */
export type Status = 'idle' | 'loading' | 'connected' | 'timeout' | 'error';

export interface Session {
  /** The prototype address this session belongs to. */
  owner: string | null;
  status: Status;
  /** Loading the same address again, not connecting to it for the first time. */
  reloading: boolean;
  /** Why the adapter could not start, when status is 'error'. */
  error: string | null;
  manifest: Manifest | null;
  snapshot: Snapshot | null;
  history: HistoryEntry[];
  nextId: number;
  /** Warnings the adapter sent while running (declaration warnings live in the manifest). */
  runtimeWarnings: string[];
  /** A "go back" the workbench asked for and the prototype has not confirmed yet. */
  pendingRestore: RestoreTarget | null;
}

/** History kept for a prototype address across reloads and switching. */
export interface KeptHistory {
  history: HistoryEntry[];
  nextId: number;
}

export type SessionAction =
  | { type: 'load'; owner: string; keep?: KeptHistory; reload?: boolean }
  | { type: 'timeout' }
  | { type: 'clear-history' }
  | { type: 'restore-request'; entry: HistoryEntry }
  | { type: 'message'; message: ToWorkbench; time: number };

/** Typing in a field sends a change per keystroke; merge those into one entry. */
export const MERGE_WINDOW_MS = 1500;
/** A value the prototype sets right after moving belongs to that move, not a new entry. */
export const ARRIVAL_WINDOW_MS = 800;
/** Changes this soon after a click are its result: the click entry restores to them. */
export const ACTION_SETTLE_MS = 500;

export function initialSession(owner: string | null = null, keep?: KeptHistory): Session {
  return {
    owner,
    status: owner === '' ? 'idle' : 'loading',
    reloading: false,
    error: null,
    manifest: null,
    snapshot: null,
    history: keep?.history ?? [],
    nextId: keep?.nextId ?? 1,
    runtimeWarnings: [],
    pendingRestore: null,
  };
}

export function reduceSession(session: Session, action: SessionAction): Session {
  switch (action.type) {
    case 'load':
      return { ...initialSession(action.owner, action.keep), reloading: action.reload ?? false };
    case 'timeout':
      return session.status === 'loading' ? { ...session, status: 'timeout' } : session;
    case 'clear-history':
      return { ...session, history: [] };
    case 'restore-request':
      return { ...session, pendingRestore: { id: action.entry.id, time: action.entry.time, screen: action.entry.snapshot.screen } };
    case 'message':
      return onMessage(session, action.message, action.time);
  }
}

function onMessage(session: Session, message: ToWorkbench, time: number): Session {
  switch (message.type) {
    case 'hello': {
      if (session.status === 'connected' && session.manifest) {
        // The SDK says hello on start and again when we connect: ignore the echo,
        // but note a real reload of the prototype page (state or declaration changed).
        if (sameState(session.snapshot, message.snapshot) && sameJson(session.manifest, message.manifest)) {
          // Which fields are disabled or hidden is not state: take it over without a history entry.
          if (sameJson(session.snapshot?.fieldStates, message.snapshot.fieldStates)) return session;
          return { ...session, snapshot: { ...session.snapshot!, fieldStates: message.snapshot.fieldStates } };
        }
        return push({ ...session, manifest: message.manifest, snapshot: message.snapshot }, { kind: 'reload' }, message.snapshot, time);
      }
      // History kept from an earlier connection to this address carries on.
      return push(
        { ...session, status: 'connected', reloading: false, error: null, manifest: message.manifest, snapshot: message.snapshot },
        { kind: session.reloading ? 'reload' : 'connect' },
        message.snapshot,
        time,
      );
    }
    case 'snapshot': {
      if (!session.manifest) return session;
      const next = { ...session, snapshot: message.snapshot };
      const last = session.history[session.history.length - 1];
      if (message.cause.kind === 'restore') {
        return push({ ...next, pendingRestore: null }, { kind: 'restore', ...(session.pendingRestore ? { target: session.pendingRestore } : {}) }, message.snapshot, time);
      }
      if (last && message.cause.kind === 'state' && sameState(session.snapshot, message.snapshot)) {
        // No declared value changed, only what comes with it (fieldStates, extra): nothing to log.
        return { ...next, history: settleAction([...session.history.slice(0, -1), { ...last, snapshot: message.snapshot }], message.snapshot, time) };
      }
      if (last && canMerge(last, message.cause, time)) {
        const merged = { ...last, time, event: message.cause, snapshot: message.snapshot };
        return { ...next, history: settleAction([...session.history.slice(0, -1), merged], message.snapshot, time) };
      }
      if (last && isArrival(last, message.cause, time)) {
        return { ...next, history: settleAction([...session.history.slice(0, -1), { ...last, snapshot: message.snapshot }], message.snapshot, time) };
      }
      const pushed = push(next, message.cause, message.snapshot, time);
      return { ...pushed, history: settleAction(pushed.history, message.snapshot, time) };
    }
    case 'extra': {
      // The prototype changed something no declared value covers (a sheet opened, a
      // field became unavailable…): the latest entry is what is on screen now.
      if (!session.snapshot) return session;
      const change: Partial<Snapshot> = {
        ...('extra' in message ? { extra: message.extra } : {}),
        ...(message.fieldStates ? { fieldStates: message.fieldStates } : {}),
      };
      const snapshot = { ...session.snapshot, ...change };
      const last = session.history[session.history.length - 1];
      const history = last ? [...session.history.slice(0, -1), { ...last, snapshot: { ...last.snapshot, ...change } }] : session.history;
      return { ...session, snapshot, history: settleAction(history, snapshot, time) };
    }
    case 'action': {
      if (!session.manifest || !session.snapshot) return session;
      return push(session, { kind: 'action', label: message.label }, session.snapshot, time);
    }
    case 'warning':
      return session.runtimeWarnings.includes(message.message) ? session : { ...session, runtimeWarnings: [...session.runtimeWarnings, message.message] };
    case 'error':
      return { ...session, status: 'error', error: message.message };
  }
}

/**
 * A click is recorded as the button is pressed, before its effect. Give the
 * latest click entry the state its effect produced, so "go back" to the click
 * shows what the click did.
 */
function settleAction(history: HistoryEntry[], snapshot: Snapshot, time: number): HistoryEntry[] {
  for (let i = history.length - 1; i >= 0; i--) {
    const entry = history[i]!;
    if (time - entry.time > ACTION_SETTLE_MS) return history;
    if (entry.event.kind === 'action') {
      const copy = [...history];
      copy[i] = { ...entry, snapshot };
      return copy;
    }
  }
  return history;
}

function push(session: Session, event: HistoryEvent, snapshot: Snapshot, time: number): Session {
  const entry: HistoryEntry = { id: session.nextId, time, event, snapshot };
  return { ...session, history: [...session.history, entry], nextId: session.nextId + 1 };
}

function canMerge(last: HistoryEntry, cause: Cause, time: number): boolean {
  const prev = last.event;
  return (
    prev.kind === 'state' &&
    cause.kind === 'state' &&
    prev.scope === cause.scope &&
    prev.screen === cause.screen &&
    prev.key === cause.key &&
    prev.via === cause.via &&
    time - last.time < MERGE_WINDOW_MS
  );
}

/** The prototype setting a value of the screen it just moved to, as part of the move. */
function isArrival(last: HistoryEntry, cause: Cause, time: number): boolean {
  const prev = last.event;
  return (
    prev.kind === 'navigate' &&
    cause.kind === 'state' &&
    cause.via === 'app' &&
    prev.via === 'app' &&
    cause.scope === 'screen' &&
    cause.screen === prev.screen &&
    time - last.time < ARRIVAL_WINDOW_MS
  );
}

function sameJson(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

/** Same declared state; adapter-owned `extra` and the derived `fieldStates` may differ. */
function sameState(a: Snapshot | null, b: Snapshot | null): boolean {
  const declared = (s: Snapshot | null) => s && { ...s, extra: undefined, fieldStates: undefined };
  return sameJson(declared(a), declared(b));
}

// ---------------------------------------------------------------------------
// Derived data
// ---------------------------------------------------------------------------

/** Screens the user has been on in this session. */
export function visitedScreens(session: Session): Set<string> {
  const visited = new Set<string>();
  for (const entry of session.history) if (entry.snapshot.screen) visited.add(entry.snapshot.screen);
  if (session.snapshot?.screen) visited.add(session.snapshot.screen);
  return visited;
}

/** Screen-to-screen moves the user made by using the prototype ("from->to"). */
export function traversedLinks(session: Session): Set<string> {
  const links = new Set<string>();
  for (const { event } of session.history) {
    if (event.kind === 'navigate' && !event.jump && event.from) links.add(`${event.from}->${event.screen}`);
  }
  return links;
}

/** Moves made in the prototype that the adapter did not declare as links ("from->to"). */
export function undeclaredLinks(session: Session): Set<string> {
  const out = new Set<string>();
  if (!session.manifest) return out;
  const links = new Map(flattenScreens(session.manifest.tree).map((s) => [s.id, s.links]));
  for (const key of traversedLinks(session)) {
    const [from, to] = key.split('->') as [string, string];
    if (!links.get(from)?.includes(to)) out.add(key);
  }
  return out;
}

/** Declared links in the shape an adapter writes them, with observed moves added. */
export function linksWithObserved(manifest: Manifest, observed: Set<string>): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const s of flattenScreens(manifest.tree)) out[s.id] = [...s.links];
  for (const key of observed) {
    const [from, to] = key.split('->') as [string, string];
    if (out[from] && !out[from].includes(to)) out[from].push(to);
  }
  return out;
}
