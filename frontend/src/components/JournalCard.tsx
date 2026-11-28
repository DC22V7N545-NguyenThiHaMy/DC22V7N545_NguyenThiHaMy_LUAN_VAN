import { Icon } from '../icons';
import type { JournalItem } from '../types';
import { A } from './common';
import { Img } from './Img';

/** One article card. Shared by the journal page and the home page, so the home page does not pull in the journal page's code. */
export function JournalCard({ j }: { j: JournalItem }) {
  return (
    <article className="journal-card">
      <A href={`/cam-hung/${j.slug}`} className="journal-photo"><Img src={'/static/images/' + j.image} alt={j.title} loading="lazy" sizes="(max-width: 700px) 100vw, 33vw" /><span>{j.minutes} PHÚT ĐỌC</span></A>
      <span className="small-label">{j.category}</span>
      <h3><A href={`/cam-hung/${j.slug}`}>{j.title}</A></h3>
      <p>{j.intro}</p>
      <A className="underlined" href={`/cam-hung/${j.slug}`}>Đọc câu chuyện <Icon name="arrow-diagonal" /></A>
    </article>
  );
}
