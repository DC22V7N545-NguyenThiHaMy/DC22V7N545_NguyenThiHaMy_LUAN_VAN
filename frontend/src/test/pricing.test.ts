import { describe, expect, it } from 'vitest';
import { countdown } from '../components/FlashSaleBand';
import { priceNow, saleDiscounted, saleOff, wasPrice } from '../lib/format';

describe('prices with a sale program (plan 2026-12-05-admin-l3-sales-campaigns)', () => {
  it('rounds down to a thousand like the server (services/pricing.discounted)', () => {
    expect(saleDiscounted(1_234_567, 30)).toBe(864_000);
    expect(saleDiscounted(450_000, 10)).toBe(405_000);
    expect(saleDiscounted(999_000, 90)).toBe(99_000);
  });

  it('shows the price now and strikes through the shop price during a program', () => {
    const p = { price: 500_000, original_price: null, current_price: 350_000 };
    expect(priceNow(p)).toBe(350_000);
    expect(wasPrice(p)).toBe(500_000);
    expect(saleOff(p)).toBe(30);
  });

  it('strikes through the original price when there is one above the shop price', () => {
    const p = { price: 500_000, original_price: 700_000, current_price: 350_000 };
    expect(wasPrice(p)).toBe(700_000);
    expect(saleOff(p)).toBe(50);
  });

  it('keeps the old behaviour without a program or a current price', () => {
    expect(priceNow({ price: 400_000 })).toBe(400_000);
    expect(wasPrice({ price: 400_000, original_price: null })).toBeNull();
    expect(saleOff({ price: 400_000, original_price: 500_000 })).toBe(20);
    expect(saleOff({ price: 400_000, original_price: 400_000, current_price: 400_000 })).toBe(0);
  });

  it('counts down in hours, and in days past one day', () => {
    expect(countdown(2 * 3_600_000 + 5 * 60_000 + 9_000)).toBe('02:05:09');
    expect(countdown(3 * 86_400_000 + 60_000)).toBe('3 ngày 00:01:00');
    expect(countdown(-5)).toBe('00:00:00');
  });
});
