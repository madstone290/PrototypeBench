import type { Cause, Manifest, Snapshot, ToWorkbench } from '@prototypebench/sdk';

export type HistoryEvent =
  | Cause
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

export type Status = 'loading' | 'connected' | 'timeout';

export interface Session {
  status: Status;
  manifest: Manifest | null;
  snapshot: Snapshot | null;
  history: HistoryEntry[];
  nextId: number;
}

export type SessionAction =
  | { type: 'load' }
  | { type: 'timeout' }
  | { type: 'clear-history' }
  | { type: 'message'; message: ToWorkbench; time: number };

/** Typing in a field sends a change per keystroke; merge those into one entry. */
export const MERGE_WINDOW_MS = 1500;

export function initialSession(): Session {
  return { status: 'loading', manifest: null, snapshot: null, history: [], nextId: 1 };
}

export function reduceSession(session: Session, action: SessionAction): Session {
  switch (action.type) {
    case 'load':
      return initialSession();
    case 'timeout':
      return session.status === 'loading' ? { ...session, status: 'timeout' } : session;
    case 'clear-history':
      return { ...session, history: [] };
    case 'message':
      return onMessage(session, action.message, action.time);
  }
}

function onMessage(session: Session, message: ToWorkbench, time: number): Session {
  switch (message.type) {
    case 'hello': {
      if (session.status === 'connected' && session.manifest) {
        // The SDK says hello on start and again when we connect: ignore the echo,
        // but note a real reload of the prototype page.
        if (sameJson(session.snapshot, message.snapshot)) return session;
        return push({ ...session, manifest: message.manifest, snapshot: message.snapshot }, { kind: 'reload' }, message.snapshot, time);
      }
      return push(
        { ...session, status: 'connected', manifest: message.manifest, snapshot: message.snapshot, history: [] },
        { kind: 'connect' },
        message.snapshot,
        time,
      );
    }
    case 'snapshot': {
      if (!session.manifest) return session;
      const next = { ...session, snapshot: message.snapshot };
      const last = session.history[session.history.length - 1];
      if (last && canMerge(last, message.cause, time)) {
        const merged = { ...last, time, event: message.cause, snapshot: message.snapshot };
        return { ...next, history: [...session.history.slice(0, -1), merged] };
      }
      return push(next, message.cause, message.snapshot, time);
    }
    case 'action': {
      if (!session.manifest || !session.snapshot) return session;
      return push(session, { kind: 'action', label: message.label }, session.snapshot, time);
    }
  }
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

function sameJson(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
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
