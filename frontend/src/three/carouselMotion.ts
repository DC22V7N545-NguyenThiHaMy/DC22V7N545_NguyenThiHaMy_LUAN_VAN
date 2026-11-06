/**
 * Motion for the home-page carousel, free of three.js so it can be unit-tested.
 *
 * - OvalRail: an elliptical clothes rail measured by arc length, so garments hang evenly around it.
 * - Spin: how the rail travels under a hand. It follows the finger exactly and keeps the speed of a flick. Then it
 *   slows under bearing friction and stops on a garment, never between two.
 * - Swing: one garment on its hook, a damped pendulum pushed by the rail's acceleration.
 *
 * Units are scene units (a garment is about 2 tall) and seconds.
 */

const TAU = Math.PI * 2;

export const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
/** `value` folded into [0, period). */
export const wrap = (value: number, period: number) => ((value % period) + period) % period;
/** Signed shortest step from `from` to `to` around a loop of length `period`. */
export function loopDelta(from: number, to: number, period: number) {
  const d = wrap(to - from, period);
  return d > period / 2 ? d - period : d;
}

export interface RailPoint {
  x: number;
  z: number;
  /** Yaw that turns a panel facing +z to face outwards from the rail. */
  normal: number;
  /** Radius of curvature here: tight at the ends of the oval, wide at the front. */
  radius: number;
}

export class OvalRail {
  readonly length: number;
  private readonly lengths: Float64Array;

  constructor(readonly rx: number, readonly rz: number, private readonly samples = 720) {
    this.lengths = new Float64Array(samples + 1);
    let px = 0;
    let pz = rz;
    let total = 0;
    for (let i = 1; i <= samples; i++) {
      const t = (i / samples) * TAU;
      const x = rx * Math.sin(t);
      const z = rz * Math.cos(t);
      total += Math.hypot(x - px, z - pz);
      this.lengths[i] = total;
      px = x;
      pz = z;
    }
    this.length = total;
  }

  /** Ellipse parameter at arc length `s`: 0 is the front centre, growing towards the viewer's right. Any real `s`. */
  param(s: number) {
    const target = wrap(s, this.length);
    let lo = 0;
    let hi = this.samples;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (this.lengths[mid] <= target) lo = mid; else hi = mid;
    }
    const span = this.lengths[hi] - this.lengths[lo];
    return ((lo + (span > 0 ? (target - this.lengths[lo]) / span : 0)) / this.samples) * TAU;
  }

  at(s: number): RailPoint {
    const t = this.param(s);
    const sin = Math.sin(t);
    const cos = Math.cos(t);
    const { rx, rz } = this;
    return {
      x: rx * sin,
      z: rz * cos,
      normal: Math.atan2(sin / rx, cos / rz),
      radius: Math.pow(rx * rx * cos * cos + rz * rz * sin * sin, 1.5) / (rx * rz),
    };
  }
}

/** Oval with this front-to-back ratio and this circumference (Ramanujan's approximation, inverted). */
export function railFor(length: number, ratio = 0.68) {
  const perimeterPerRx = Math.PI * (3 * (1 + ratio) - Math.sqrt((3 + ratio) * (1 + 3 * ratio)));
  const rx = length / perimeterPerRx;
  return new OvalRail(rx, rx * ratio);
}

// Bearing friction: a constant part (the rail always stops in the end) plus a part that grows with speed (a fast spin
// dies away quickly at first). A flick is then braked just enough to stop on a garment instead of between two.
const DRAG = 3.0;          // units/s²
const AIR = 2.0;           // 1/s
const MAX_SPEED = 14;      // units/s: a boutique display turns slowly, however hard it is flicked
const FLICK_WINDOW = 100;  // ms of pointer history that tells how fast the hand was moving
const STALE = 60;          // ms: a hand that stood still this long before letting go throws nothing
// The detent that pulls the rail back onto a garment when it was let go short of halfway to the next one.
const DETENT = 60;         // 1/s²
const DETENT_DAMP = 12.4;  // ≈0.8 of critical: one small, real overshoot

/** Distance a free spin at `speed` travels before it stops. */
export function coastDistance(speed: number) {
  const v = Math.abs(speed);
  return v / AIR - (DRAG / (AIR * AIR)) * Math.log(1 + (AIR * v) / DRAG);
}

type SpinMode = 'held' | 'glide' | 'detent' | 'rest';

export class Spin {
  position: number;
  velocity = 0;
  private mode: SpinMode = 'rest';
  private target: number;
  private brake = 1;
  private trail: { time: number; position: number }[] = [];

  constructor(readonly spacing: number, start = 0) {
    this.position = start;
    this.target = start;
  }

  get holding() { return this.mode === 'held'; }
  get resting() { return this.mode === 'rest'; }

  /** The slot the rail will stop on if nobody touches it. */
  get destination() {
    if (this.mode === 'glide' || this.mode === 'detent' || this.mode === 'rest') return this.target;
    return this.slot(this.position);
  }

  slot(position: number) {
    return Math.round(position / this.spacing) * this.spacing;
  }

  /** A hand lands on the rail and it stops under the hand. Returns how fast it was turning. */
  grab(time: number) {
    const speed = Math.abs(this.velocity);
    this.mode = 'held';
    this.velocity = 0;
    this.trail = [{ time, position: this.position }];
    return speed;
  }

  drag(position: number, time: number) {
    if (this.mode !== 'held') return;
    this.position = position;
    this.trail.push({ time, position });
    while (this.trail.length > 2 && time - this.trail[0].time > FLICK_WINDOW) this.trail.shift();
  }

  /** The hand lets go: the rail keeps the speed of the last ~100 ms of the gesture, none if the hand had stopped. */
  release(time: number) {
    if (this.mode !== 'held') return;
    const first = this.trail[0];
    const last = this.trail[this.trail.length - 1];
    const span = last.time - first.time;
    const speed = time - last.time <= STALE && span > 8 ? (last.position - first.position) / (span / 1000) : 0;
    this.trail = [];
    this.throw(clamp(speed, -MAX_SPEED, MAX_SPEED));
  }

  /** Push the rail so it coasts `slots` garments past where it is heading now (arrow buttons, idle turning). */
  push(slots: number) {
    this.pushTo(this.destination + slots * this.spacing);
  }

  /** Push the rail so it coasts to `position` and stops there. */
  pushTo(position: number) {
    if (this.mode === 'held') return;
    const distance = position - this.position;
    // A shove that is about right for the distance; the brake below makes it land exactly. A rail already turning that
    // way faster keeps its speed, so pressing the arrow again never jerks it.
    const shove = 1.4 + 1.6 * Math.abs(distance);
    const carried = Math.sign(this.velocity) === Math.sign(distance) ? Math.abs(this.velocity) : 0;
    this.velocity = clamp(Math.sign(distance) * Math.max(shove, carried), -MAX_SPEED, MAX_SPEED);
    this.settle(this.slot(position));
  }

  private throw(speed: number) {
    this.velocity = speed;
    this.settle(this.slot(this.position + Math.sign(speed) * coastDistance(speed)));
  }

  /** Choose how to reach `target`: coast and brake onto it when moving towards it, otherwise let the detent pull. */
  private settle(target: number) {
    this.target = target;
    const ahead = target - this.position;
    if (Math.abs(ahead) < 1e-6 && Math.abs(this.velocity) < 1e-3) {
      this.mode = 'rest';
      this.position = target;
      this.velocity = 0;
    } else if (ahead * this.velocity > 0) {
      // Scaling both friction terms by k divides the coasting distance by k.
      this.brake = coastDistance(this.velocity) / Math.abs(ahead);
      this.mode = 'glide';
    } else {
      this.mode = 'detent';
    }
  }

  step(dt: number) {
    if (dt <= 0 || this.mode === 'held' || this.mode === 'rest') return;
    const n = Math.ceil(dt * 240);
    const h = dt / n;
    for (let i = 0; i < n && !this.resting; i++) {
      if (this.mode === 'glide') {
        const direction = Math.sign(this.velocity);
        const next = this.velocity - direction * this.brake * (DRAG + AIR * Math.abs(this.velocity)) * h;
        const position = this.position + next * h;
        // Stopped, or reached the garment: the rail rests there.
        if (next * direction <= 0 || (this.target - position) * direction <= 0) this.stop();
        else { this.velocity = next; this.position = position; }
      } else {
        this.velocity += (-DETENT * (this.position - this.target) - DETENT_DAMP * this.velocity) * h;
        this.position += this.velocity * h;
        if (Math.abs(this.position - this.target) < 1e-4 && Math.abs(this.velocity) < 1e-3) this.stop();
      }
    }
  }

  private stop() {
    this.mode = 'rest';
    this.position = this.target;
    this.velocity = 0;
  }
}

// A garment about 1.2 units from hook to centre of mass, in a gravity scaled to the scene: one swing every ~1.7 s.
const SWING_FREQ = 3.6;    // rad/s
const SWING_DAMP = 1.5;    // 1/s: cloth in air loses most of a swing within a few periods
const HANG = 1.2;          // units
const SWING_LIMIT = 0.55;  // rad

export class Swing {
  angle = 0;
  speed = 0;

  /**
   * Advance by `dt` while the hook accelerates at `accel` along the swing's axis. The hem lags behind: a hook pushed
   * towards +x tips the garment to negative angles.
   */
  step(dt: number, accel: number) {
    if (dt <= 0) return;
    const n = Math.ceil(dt * 240);
    const h = dt / n;
    for (let i = 0; i < n; i++) {
      const a = -SWING_FREQ * SWING_FREQ * Math.sin(this.angle) - SWING_DAMP * this.speed - (accel / HANG) * Math.cos(this.angle);
      this.speed += a * h;
      this.angle += this.speed * h;
      if (Math.abs(this.angle) > SWING_LIMIT) {
        this.angle = Math.sign(this.angle) * SWING_LIMIT;
        this.speed *= -0.3;
      }
    }
  }
}
