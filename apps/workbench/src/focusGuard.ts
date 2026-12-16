/** How long after a command the prototype may not take the focus. */
export const GUARD_MS = 400;
/** Frames to keep checking after a blur, for browsers that finish moving the focus late. */
const RETRY_FRAMES = 3;
/** How long others wait after a blur before they trust that the focus really left. */
export const FOCUS_SETTLE_MS = 80;

interface Host {
  doc: Pick<Document, 'activeElement' | 'addEventListener' | 'removeEventListener'>;
  win: Pick<Window, 'focus' | 'addEventListener' | 'removeEventListener' | 'requestAnimationFrame' | 'setTimeout'>;
  /** The prototype's iframe; reloading replaces it. */
  iframe: () => Element | null;
  now?: () => number;
}

export interface FocusGuard {
  /** Keep the focus on the workbench control that has it now, for `ms`. */
  arm: (ms?: number) => void;
  /** Start listening; returns a function that stops it. */
  attach: () => () => void;
}

/**
 * Keeps the keyboard in the workbench while it drives the prototype. A state
 * that renders `<input autoFocus>` or calls `.focus()` pulls the focus into the
 * iframe, and the next arrow key no longer reaches the control being used.
 *
 * Only a move right after a command counts as taken. One the person made, with
 * Tab or by moving the mouse into the prototype, is left alone.
 */
export function createFocusGuard({ doc, win, iframe, now = () => performance.now() }: Host): FocusGuard {
  let target: HTMLElement | null = null;
  let until = 0;
  let tabbing = false;
  let pointerCameIn = false;

  const control = (el: unknown): HTMLElement | null => {
    const node = el as HTMLElement | null;
    return node && node !== iframe() && typeof node.focus === 'function' && !/^(BODY|HTML|IFRAME)$/.test(node.tagName) ? node : null;
  };

  const restore = (): void => {
    if (!target || tabbing || pointerCameIn || doc.activeElement !== iframe()) return;
    // Gone, or disabled by the very change that was sent: nothing to go back to.
    if (!target.isConnected || target.matches(':disabled')) return;
    win.focus();
    target.focus({ preventScroll: true });
  };

  const onBlur = () => {
    if (now() >= until) return;
    // Not from inside this event: the browser is still moving the focus. Doing it
    // here changes `activeElement`, yet the keys keep going to the iframe.
    win.setTimeout(restore, 0);
    const again = (left: number) => {
      win.requestAnimationFrame(() => {
        restore();
        if (left > 1) again(left - 1);
      });
    };
    again(RETRY_FRAMES);
  };
  const onKeyDown = (e: Event) => {
    tabbing = (e as KeyboardEvent).key === 'Tab';
    // The keyboard is in use: a mouse resting on the prototype is not about to click it.
    pointerCameIn = false;
  };
  const onFocusIn = (e: Event) => {
    const el = control(e.target);
    if (!el) return;
    // Tab landed on another workbench control, so it did not lead into the prototype.
    tabbing = false;
    if (now() < until) target = el;
  };
  // Entering the iframe is the last the workbench hears of the mouse before a click in it.
  const onPointerOver = (e: Event) => {
    pointerCameIn = e.target === iframe();
  };

  return {
    arm(ms = GUARD_MS) {
      // The prototype already has the focus: a restore may be under way, so keep its target.
      if (doc.activeElement !== iframe()) target = control(doc.activeElement);
      until = now() + ms;
    },
    attach() {
      win.addEventListener('blur', onBlur);
      doc.addEventListener('keydown', onKeyDown, true);
      doc.addEventListener('focusin', onFocusIn, true);
      doc.addEventListener('pointerover', onPointerOver, true);
      return () => {
        win.removeEventListener('blur', onBlur);
        doc.removeEventListener('keydown', onKeyDown, true);
        doc.removeEventListener('focusin', onFocusIn, true);
        doc.removeEventListener('pointerover', onPointerOver, true);
      };
    },
  };
}
