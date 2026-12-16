import { describe, expect, it } from 'vitest';
import defaults from '../../../backend/app/services/content/site_content_default.json';
import { journalImage, SITE_CONTENT_DEFAULT } from '../api/siteContent';

describe('site content defaults', () => {
  it('are the server file itself: one copy of the words the shop always had', () => {
    expect(SITE_CONTENT_DEFAULT).toBe(defaults);
    expect(SITE_CONTENT_DEFAULT.ticker).toHaveLength(7);
    expect(SITE_CONTENT_DEFAULT.slides.map(s => s.image)).toEqual(['/static/images/hero-banner-triptych.jpg', '/static/images/hero-campaign.jpg', '/static/images/hero-banner-kitchen.jpg']);
    expect(SITE_CONTENT_DEFAULT.footer_policies).toHaveLength(6);
  });

  it('keep every link inside the shop, as the server requires', () => {
    const links = [...SITE_CONTENT_DEFAULT.ticker, ...SITE_CONTENT_DEFAULT.footer_policies,
      ...SITE_CONTENT_DEFAULT.slides.flatMap(s => [s.cta, s.second, ...s.tags])];
    for (const link of links) expect(link.href).toMatch(/^\/([^/<>"\s]|$)/);
  });

  it('finds a journal cover by name or by path', () => {
    expect(journalImage('journal-care.jpg')).toBe('/static/images/journal-care.jpg');
    expect(journalImage('/static/uploads/abc.jpg')).toBe('/static/uploads/abc.jpg');
  });
});
