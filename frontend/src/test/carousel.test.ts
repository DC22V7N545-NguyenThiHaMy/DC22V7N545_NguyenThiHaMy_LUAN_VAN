import { describe, expect, it } from 'vitest';
import { OvalRail, Spin, Swing, coastDistance, loopDelta, railFor, wrap } from '../three/carouselMotion';

/** Run the spin until it rests (or give up after `seconds`), at 60 frames a second. */
function settle(spin: Spin, seconds = 6) {
  for (let t = 0; t < seconds && !spin.resting; t += 1 / 60) spin.step(1 / 60);
  return spin;
}

describe('oval rail', () => {
  const rail = new OvalRail(4, 2.7);

  it('measures the loop by arc length (Ramanujan: about 21.25 for 4 × 2.7)', () => {
    expect(rail.length).toBeCloseTo(21.25, 1);
    expect(railFor(21.1).length).toBeCloseTo(21.1, 1);
  });

  it('starts at the front centre facing the viewer and runs to the right', () => {
    const front = rail.at(0);
    expect(front.x).toBeCloseTo(0);
    expect(front.z).toBeCloseTo(2.7);
    expect(front.normal).toBeCloseTo(0);
    const right = rail.at(rail.length / 4);
    expect(right.x).toBeCloseTo(4, 1);
    expect(right.normal).toBeCloseTo(Math.PI / 2, 1);
    // The ends of an oval bend far tighter than its front.
    expect(right.radius).toBeLessThan(front.radius);
  });

  it('wraps any arc length onto the loop', () => {
    expect(rail.at(rail.length * 3 + 1).x).toBeCloseTo(rail.at(1).x);
    expect(rail.at(-1).x).toBeCloseTo(-rail.at(1).x);
    expect(wrap(-1, 10)).toBe(9);
    expect(loopDelta(9, 1, 10)).toBe(2);
    expect(loopDelta(1, 9, 10)).toBe(-2);
  });
});

describe('spin of the rail', () => {
  const spacing = 1.8;

  it('follows the hand exactly while held', () => {
    const spin = new Spin(spacing);
    spin.grab(0);
    spin.drag(0.7, 16);
    expect(spin.position).toBe(0.7);
    spin.step(1);
    expect(spin.position).toBe(0.7);
  });

  it('keeps a flick going, then stops exactly on a garment further along', () => {
    const spin = new Spin(spacing);
    spin.grab(0);
    for (let t = 16; t <= 96; t += 16) spin.drag(t * 0.01, t); // 10 units/s
    spin.release(100);
    expect(spin.velocity).toBeCloseTo(10, 0);
    settle(spin);
    expect(spin.resting).toBe(true);
    expect(spin.position).toBeGreaterThan(0.96 + coastDistance(10) - spacing / 2);
    expect(spin.position / spacing).toBeCloseTo(Math.round(spin.position / spacing), 6);
  });

  it('throws nothing when the hand stopped before letting go, and pulls back onto the nearest garment', () => {
    const spin = new Spin(spacing);
    spin.grab(0);
    for (let t = 16; t <= 96; t += 16) spin.drag(t * 0.01 * (0.7 / 0.96), t);
    spin.release(400);
    expect(spin.velocity).toBe(0);
    settle(spin);
    expect(spin.position).toBe(0);
  });

  it('turns one garment per arrow press, and presses add up', () => {
    const spin = new Spin(spacing);
    spin.push(-1);
    settle(spin);
    expect(spin.position).toBeCloseTo(-spacing, 6);
    spin.push(1);
    spin.step(0.1);
    spin.push(1);
    settle(spin);
    expect(spin.position).toBeCloseTo(spacing, 6);
  });

  it('stops under a hand that catches it mid-spin', () => {
    const spin = new Spin(spacing);
    spin.push(-4);
    spin.step(0.2);
    const where = spin.position;
    expect(spin.grab(200)).toBeGreaterThan(1);
    spin.step(0.5);
    expect(spin.position).toBe(where);
  });
});

describe('garment swinging on its hook', () => {
  it('lags behind when the rail pulls away, then swings back to hanging straight', () => {
    const swing = new Swing();
    for (let i = 0; i < 12; i++) swing.step(1 / 60, 8);
    expect(swing.angle).toBeLessThan(-0.05);
    for (let i = 0; i < 60 * 8; i++) swing.step(1 / 60, 0);
    expect(Math.abs(swing.angle)).toBeLessThan(0.01);
  });
});
