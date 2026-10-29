import { motionAllowed } from '../format';

// A route change waits for the new page to report it is ready, so the visitor never sees an empty shell.
// With WebGL the fitting-room curtain is drawn shut, the route changes behind it, and it opens on the finished page;
// otherwise a View Transition cross-fades the old page into the new one.
let armed: { from: string; done: () => void } | null = null;
let running = false;

export const transitionRunning = () => running;

export interface CurtainControl { close: () => Promise<void>; open: () => Promise<void> }
let curtain: CurtainControl | null = null;

/** The curtain registers itself once its WebGL scene is ready; until then (or without WebGL) View Transitions are used. */
export function registerCurtain(control: CurtainControl | null) {
  curtain = control;
}

/** Called by pages (usePageReady / error states) once their content is on screen. */
export function notifyPageReady() {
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

async function throughCurtain(control: CurtainControl, navigate: () => void) {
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

/** Runs `navigate` behind the curtain, inside a view transition, or immediately when motion is off. */
export function navigateWithTransition(navigate: () => void) {
  // Nothing to animate with (no curtain, no View Transitions), a move already in progress, or reduced motion: go straight there.
  if (running || (!curtain && !('startViewTransition' in document)) || !motionAllowed()) {
    navigate();
    return;
  }
  if (curtain) {
    void throughCurtain(curtain, navigate);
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
