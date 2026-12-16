import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { isEnvelope, wrap, type ToPrototype, type ToWorkbench } from '@prototypebench/sdk';
import { initialSession, reduceSession, type HistoryEntry } from './session';
import { createFocusGuard } from './focusGuard';
import { forgetHistory, loadHistory, saveHistory } from './historyStore';

const CONNECT_TIMEOUT_MS = 5000;

function originOf(url: string): string {
  try {
    const { origin, protocol } = new URL(url, window.location.href);
    // A file on disk cannot be named as a target, whatever `origin` says
    // (`null` by the standard, `file://` in Chrome).
    return /^https?:$/.test(protocol) ? origin : '*';
  } catch {
    return '*';
  }
}

/**
 * Owns the iframe connection: session state, the send function and reload.
 * An empty address means no prototype is connected.
 */
export function usePrototype(url: string) {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const [session, dispatch] = useReducer(reduceSession, null, () => initialSession(url === '' ? '' : null));
  const [loadKey, setLoadKey] = useState(0);
  const lastLoadKey = useRef(loadKey);
  const [focusGuard] = useState(() => createFocusGuard({ doc: document, win: window, iframe: () => iframeRef.current }));
  useEffect(() => focusGuard.attach(), [focusGuard]);

  useEffect(() => {
    if (url === '') {
      dispatch({ type: 'load', owner: '' });
      return;
    }
    // The first screen may take the focus while the page is still loading, before
    // `connect` is sent: guard from here on, until that command takes over.
    focusGuard.arm(CONNECT_TIMEOUT_MS);
    // Keep this address's history across reloads and switching prototypes.
    dispatch({ type: 'load', owner: url, keep: loadHistory(url), reload: loadKey !== lastLoadKey.current });
    lastLoadKey.current = loadKey;
    const timer = window.setTimeout(() => dispatch({ type: 'timeout' }), CONNECT_TIMEOUT_MS);
    return () => window.clearTimeout(timer);
  }, [url, loadKey, focusGuard]);

  useEffect(() => {
    if (url !== '' && session.owner === url) saveHistory(url, { history: session.history, nextId: session.nextId });
  }, [url, session.owner, session.history, session.nextId]);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.source !== iframeRef.current?.contentWindow || !isEnvelope(event.data)) return;
      dispatch({ type: 'message', message: event.data as unknown as ToWorkbench, time: Date.now() });
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, []);

  const send = useCallback(
    (message: ToPrototype) => {
      focusGuard.arm();
      iframeRef.current?.contentWindow?.postMessage(wrap(message), originOf(url));
    },
    [url, focusGuard],
  );

  const onFrameLoad = useCallback(() => send({ type: 'connect' }), [send]);
  const reload = useCallback(() => setLoadKey((k) => k + 1), []);
  const clearHistory = useCallback(() => {
    forgetHistory(url);
    dispatch({ type: 'clear-history' });
  }, [url]);
  const restore = useCallback(
    (entry: HistoryEntry) => {
      dispatch({ type: 'restore-request', entry });
      send({ type: 'restore', snapshot: entry.snapshot });
    },
    [send],
  );

  return { iframeRef, frameKey: `${url}#${loadKey}`, session, send, onFrameLoad, reload, clearHistory, restore };
}
