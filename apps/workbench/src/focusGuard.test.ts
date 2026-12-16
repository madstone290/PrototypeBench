import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createFocusGuard, GUARD_MS, type FocusGuard } from './focusGuard';

/** Just enough of an element, document and window to move the focus around. */
class FakeTarget {
  private handlers = new Map<string, Set<(e: object) => void>>();
  addEventListener = (type: string, fn: (e: object) => void) => {
    this.handlers.set(type, (this.handlers.get(type) ?? new Set()).add(fn));
  };
  removeEventListener = (type: string, fn: (e: object) => void) => void this.handlers.get(type)?.delete(fn);
  emit = (type: string, event: object = {}) => this.handlers.get(type)?.forEach((fn) => fn(event));
}
class FakeElement {
  isConnected = true;
  disabled = false;
  focus = vi.fn(() => {
    doc.activeElement = this;
    doc.emit('focusin', { target: this });
  });
  constructor(readonly tagName: string) {}
  matches = () => this.disabled;
}
class FakeDocument extends FakeTarget {
  activeElement: FakeElement | null = null;
}
class FakeWindow extends FakeTarget {
  focus = vi.fn();
  private tasks: (() => void)[] = [];
  private frames: (() => void)[] = [];
  setTimeout = (fn: () => void) => this.tasks.push(fn);
  requestAnimationFrame = (fn: () => void) => this.frames.push(fn);
  runTasks = () => {
    while (this.tasks.length > 0) this.tasks.shift()!();
  };
  runFrames = () => {
    while (this.frames.length > 0) this.frames.shift()!();
  };
  /** Everything that follows an event. */
  settle = () => {
    this.runTasks();
    this.runFrames();
  };
}

let doc: FakeDocument;
let win: FakeWindow;
let time: number;
let iframe: FakeElement;
let select: FakeElement;
let guard: FocusGuard;
let detach: () => void;

/** The focus moves into the prototype, by its own code or by the person. */
const focusIframe = () => {
  doc.activeElement = iframe;
  win.emit('blur');
};
const press = (key: string) => doc.emit('keydown', { key });

beforeEach(() => {
  doc = new FakeDocument();
  win = new FakeWindow();
  time = 1000;
  iframe = new FakeElement('IFRAME');
  select = new FakeElement('SELECT');
  doc.activeElement = select;
  guard = createFocusGuard({ doc: doc as never, win: win as never, iframe: () => iframe as never, now: () => time });
  detach = guard.attach();
});

describe('focus guard', () => {
  it('takes the focus back when the prototype grabs it after a command', () => {
    press('ArrowDown');
    guard.arm();
    time += 100;
    focusIframe();
    win.runTasks();
    expect(win.focus).toHaveBeenCalled();
    expect(select.focus).toHaveBeenCalledWith({ preventScroll: true });
    expect(doc.activeElement).toBe(select);
  });

  it('waits for the blur event to end: restoring inside it leaves the keys in the iframe', () => {
    guard.arm();
    focusIframe();
    expect(select.focus).not.toHaveBeenCalled();
    win.runTasks();
    expect(select.focus).toHaveBeenCalledTimes(1);
  });

  it('tries again on the next frames when the browser finishes moving the focus late', () => {
    guard.arm();
    win.emit('blur');
    win.runTasks();
    doc.activeElement = iframe;
    win.runFrames();
    expect(doc.activeElement).toBe(select);
  });

  it('holds against a prototype that grabs it more than once', () => {
    guard.arm();
    focusIframe();
    win.settle();
    time += 200;
    focusIframe();
    win.settle();
    expect(doc.activeElement).toBe(select);
  });

  it('keeps its target when another command goes out while the prototype has the focus', () => {
    guard.arm();
    doc.activeElement = iframe;
    guard.arm();
    win.emit('blur');
    win.settle();
    expect(doc.activeElement).toBe(select);
  });

  it('does nothing once the guard has run out', () => {
    guard.arm();
    time += GUARD_MS;
    focusIframe();
    win.settle();
    expect(doc.activeElement).toBe(iframe);
  });

  it('does nothing when no command was sent', () => {
    focusIframe();
    win.settle();
    expect(doc.activeElement).toBe(iframe);
  });

  it('lets Tab lead into the prototype', () => {
    guard.arm();
    press('Tab');
    focusIframe();
    win.settle();
    expect(doc.activeElement).toBe(iframe);
  });

  it('protects the control Tab landed on in the workbench', () => {
    guard.arm();
    const next = new FakeElement('INPUT');
    press('Tab');
    next.focus();
    focusIframe();
    win.settle();
    expect(doc.activeElement).toBe(next);
  });

  it('lets a mouse that moved into the prototype click there', () => {
    guard.arm();
    doc.emit('pointerover', { target: iframe });
    focusIframe();
    win.settle();
    expect(doc.activeElement).toBe(iframe);
  });

  it('is not fooled by a mouse resting on the prototype while the keyboard is used', () => {
    doc.emit('pointerover', { target: iframe });
    press('ArrowDown');
    guard.arm();
    focusIframe();
    win.settle();
    expect(doc.activeElement).toBe(select);
  });

  it.each([
    ['disabled', () => (select.disabled = true)],
    ['removed', () => (select.isConnected = false)],
  ])('skips a control that was %s', (_, change) => {
    guard.arm();
    change();
    focusIframe();
    win.settle();
    expect(select.focus).not.toHaveBeenCalled();
    expect(doc.activeElement).toBe(iframe);
  });

  it('has nothing to restore when only the page body had the focus', () => {
    doc.activeElement = new FakeElement('BODY');
    guard.arm();
    focusIframe();
    win.settle();
    expect(doc.activeElement).toBe(iframe);
  });

  it('protects a control focused while the page is loading', () => {
    doc.activeElement = new FakeElement('BODY');
    guard.arm(5000);
    time += 2000;
    select.focus();
    time += 1000;
    focusIframe();
    win.settle();
    expect(doc.activeElement).toBe(select);
  });

  it('leaves the focus alone when the person switches to another window', () => {
    guard.arm();
    win.emit('blur');
    win.settle();
    expect(win.focus).not.toHaveBeenCalled();
    expect(select.focus).not.toHaveBeenCalled();
  });

  it('stops listening when detached', () => {
    detach();
    guard.arm();
    focusIframe();
    win.settle();
    expect(doc.activeElement).toBe(iframe);
  });
});
