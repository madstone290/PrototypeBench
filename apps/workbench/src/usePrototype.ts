import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { isEnvelope, wrap, type ToPrototype, type ToWorkbench } from '@prototypebench/sdk';
import { initialSession, reduceSession } from './session';

const CONNECT_TIMEOUT_MS = 5000;

function originOf(url: string): string {
  try {
    return new URL(url, window.location.href).origin;
  } catch {
    return '*';
  }
}

/** Owns the iframe connection: session state, the send function and reload. */
export function usePrototype(url: string) {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const [session, dispatch] = useReducer(reduceSession, undefined, initialSession);
  const [loadKey, setLoadKey] = useState(0);

  useEffect(() => {
    dispatch({ type: 'load' });
    const timer = window.setTimeout(() => dispatch({ type: 'timeout' }), CONNECT_TIMEOUT_MS);
    return () => window.clearTimeout(timer);
  }, [url, loadKey]);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.source !== iframeRef.current?.contentWindow || !isEnvelope(event.data)) return;
      dispatch({ type: 'message', message: event.data as unknown as ToWorkbench, time: Date.now() });
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, []);

  const send = useCallback(
    (message: ToPrototype) => iframeRef.current?.contentWindow?.postMessage(wrap(message), originOf(url)),
    [url],
  );

  const onFrameLoad = useCallback(() => send({ type: 'connect' }), [send]);
  const reload = useCallback(() => setLoadKey((k) => k + 1), []);
  const clearHistory = useCallback(() => dispatch({ type: 'clear-history' }), []);

  return { iframeRef, frameKey: `${url}#${loadKey}`, session, send, onFrameLoad, reload, clearHistory };
}
