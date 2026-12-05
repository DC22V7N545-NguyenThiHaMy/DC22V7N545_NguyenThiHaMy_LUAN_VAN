import { useEffect, useState } from 'react';
import { api } from './api';
import defaults from '../../app/services/site_content_default.json';

/* The running strip, the campaign banner and the footer's policy links, editable in Quản trị › Nội dung website (plan
   2026-12-05-admin-l4-site-content). Read once per visit. Until it arrives, or if it cannot, the shop shows the defaults:
   the same JSON file the server falls back to, so there is one copy of the words the site always had and no flash. */
export interface ContentLink { label: string; href: string }
export interface HeroSlide { image: string; alt: string; kicker: string; title: string; mark: string; text: string; cta: ContentLink; second: ContentLink; tags: ContentLink[] }
export interface SiteContent { ticker: ContentLink[]; slides: HeroSlide[]; footer_policies: ContentLink[] }
export const SITE_CONTENT_DEFAULT: SiteContent = defaults;

let pending: Promise<SiteContent> | null = null;
/** Forget the copy read this visit, so the shop shows what the admin just saved. */
export const refreshSiteContent = () => { pending = null; };

export function useSiteContent() {
  const [content, setContent] = useState<SiteContent>(SITE_CONTENT_DEFAULT);
  useEffect(() => {
    let live = true;
    pending ??= api<SiteContent>('/site-content').catch(() => SITE_CONTENT_DEFAULT);
    void pending.then(value => { if (live) setContent(value); });
    return () => { live = false; };
  }, []);
  return content;
}

/** A journal cover: the first articles keep a bare file name in /static/images; new ones keep the full path. */
export const journalImage = (image: string) => (image.startsWith('/') ? image : '/static/images/' + image);
