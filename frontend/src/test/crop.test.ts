import { describe, expect, it } from 'vitest';
import { centredOffset, clampOffset, CROP_STAGE, cropSource, zoomOffset } from '../lib/crop';

const wide = { width: 1000, height: 500 };

describe('avatar crop geometry', () => {
  it('starts centred, showing the middle square of the photo', () => {
    const source = cropSource(centredOffset(wide), wide, 1);
    expect(source.side).toBeCloseTo(500);
    expect(source.x).toBeCloseTo(250);
    expect(source.y).toBeCloseTo(0);
  });

  it('never lets the photo leave an empty edge', () => {
    expect(clampOffset({ x: 50, y: 50 }, wide, 1)).toEqual({ x: 0, y: 0 });
    expect(clampOffset({ x: -9999, y: -9999 }, wide, 1)).toEqual({ x: -CROP_STAGE, y: 0 });
  });

  it('keeps the centre of the stage in place while zooming', () => {
    const before = cropSource(centredOffset(wide), wide, 1);
    const after = cropSource(zoomOffset(centredOffset(wide), wide, 1, 2), wide, 2);
    expect(after.side).toBeCloseTo(250);
    expect(after.x + after.side / 2).toBeCloseTo(before.x + before.side / 2);
    expect(after.y + after.side / 2).toBeCloseTo(before.y + before.side / 2);
  });

  it('pulls the photo back inside when zooming out from an edge', () => {
    const edge = clampOffset({ x: -9999, y: -9999 }, wide, 3);
    const source = cropSource(zoomOffset(edge, wide, 3, 1), wide, 1);
    expect(source.x + source.side).toBeLessThanOrEqual(wide.width + 1e-6);
    expect(source.y + source.side).toBeLessThanOrEqual(wide.height + 1e-6);
  });

  it('selects the square that was dragged to', () => {
    const source = cropSource({ x: -CROP_STAGE, y: 0 }, wide, 1);
    expect(source.x).toBeCloseTo(500);
    expect(source.x + source.side).toBeCloseTo(wide.width);
  });
});
