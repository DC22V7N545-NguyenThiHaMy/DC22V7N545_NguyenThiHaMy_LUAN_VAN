import { motionAllowed } from '../format';

// A route change waits for the new page to report it is ready, so the visitor never sees an empty shell.
// With the page veil (Opening.tsx) the page fades into its own background colour, the route changes behind it, and the
// finished page reveals itself; otherwise a View Transition cross-fades the old page into the new one.
let armed: { from: string; done: () => void } | null = null;
let running = false;

export const transitionRunning = () => running;

export interface VeilControl { close: () => Promise<void>; open: () => Promise<void> }
let veil: VeilControl | null = null;

/** The page veil registers itself on mount; without it (or without motion) View Transitions or an instant move are used. */
export function registerVeil(control: VeilControl | null) {
  veil = control;
}

// The first page of a visit: the loading veil in react.html lifts once it has content (Layout.tsx).
let firstPageReady = false;
const readyListeners = new Set<() => void>();

/** Calls `listener` once the first page has reported its content (at once if it already has). Returns an unsubscribe. */
export function onFirstPageReady(listener: () => void) {
  if (firstPageReady) {
    listener();
    return () => undefined;
  }
  readyListeners.add(listener);
  return () => { readyListeners.delete(listener); };
}

/** Called by pages (usePageReady / error states) once their content is on screen. */
export function notifyPageReady() {
  if (!firstPageReady) {
    firstPageReady = true;
    readyListeners.forEach(listener => listener());
    readyListeners.clear();
  }
  if (armed && location.pathname !== armed.from) {
    armed.done();
    armed = null;
  }
}

function waitForPage() {
  let done!: () => void;
  const ready = new Promise<void>(resolve => { done = resolve; });
  armed = { from: location.pathname, done };
  const timeout = setTimeout(done, 2500); // never leave the page covered if a page forgets to report in
  return ready.finally(() => clearTimeout(timeout));
}

async function throughVeil(control: VeilControl, navigate: () => void) {
  running = true;
  try {
    await control.close();
    const ready = waitForPage();
    navigate();
    await ready;
    await control.open();
  } finally {
    running = false;
    armed = null;
  }
}

/** Runs `navigate` behind the veil, inside a view transition, or immediately when motion is off. */
export function navigateWithTransition(navigate: () => void) {
  // Nothing to animate with (no veil, no View Transitions), a move already in progress, or reduced motion: go straight there.
  if (running || (!veil && !('startViewTransition' in document)) || !motionAllowed()) {
    navigate();
    return;
  }
  if (veil) {
    void throughVeil(veil, navigate);
    return;
  }
  const ready = waitForPage();
  running = true;
  const transition = document.startViewTransition(async () => {
    navigate();
    await ready;
  });
  void transition.finished.finally(() => {
    running = false;
    armed = null;
  });
}
