import { describe, expect, it } from 'vitest';
import { adviseSize, careFor, saveMeasurements, savedMeasurements } from '../lib/fit';

describe('adviseSize', () => {
  it('names the size both measurements fall in', () => {
    expect(adviseSize({ chest: 88, waist: 70 }).size).toBe('M');
    expect(adviseSize({ chest: 92, waist: 74 }).size).toBe('L');
  });

  it('gives a value on a shared edge to the larger size', () => {
    expect(adviseSize({ chest: 86, waist: 66 }).size).toBe('M');
    expect(adviseSize({ chest: 98, waist: 80 }).size).toBe('XL');
  });

  it('takes the larger size when chest and waist disagree, and says why', () => {
    const advice = adviseSize({ chest: 84, waist: 74 });
    expect(advice.size).toBe('L');
    expect(advice.reason).toContain('lớn hơn');
  });

  it('keeps the smallest size for small measurements and gives none above the table', () => {
    expect(adviseSize({ chest: 76, waist: 60 }).size).toBe('S');
    const big = adviseSize({ chest: 104, waist: 78 });
    expect(big.size).toBeNull();
    expect(big.reason).toContain('lớn hơn bảng size');
  });
});

describe('careFor', () => {
  it('matches the catalog materials by word', () => {
    expect(careFor('Da tổng hợp').label).toBe('da');
    expect(careFor('Da lộn').label).toBe('da');
    expect(careFor('Lụa & ren').label).toBe('vải mỏng, mềm');
    expect(careFor('Voan').label).toBe('vải mỏng, mềm');
    expect(careFor('Knit lông mềm').label).toBe('len / dạ');
    expect(careFor('Denim').label).toBe('denim / kaki');
    expect(careFor('Cotton 2 chiều').label).toBe('cotton và sợi tự nhiên');
    expect(careFor('Bạc 925').label).toBe('trang sức bạc');
    expect(careFor('Cao su').label).toBe('nhựa / cao su');
  });

  it('falls back to the gentle synthetic rules', () => {
    expect(careFor('Chất liệu tổng hợp').label).toBe('vải tổng hợp');
    expect(careFor('Vải dù').label).toBe('vải tổng hợp');
    expect(careFor(null).label).toBe('vải tổng hợp');
  });
});

describe('measurements storage', () => {
  it('saves, reads back and clears', () => {
    saveMeasurements({ chest: 88, waist: 70 });
    expect(savedMeasurements()).toEqual({ chest: 88, waist: 70 });
    saveMeasurements(null);
    expect(savedMeasurements()).toBeNull();
  });
});
