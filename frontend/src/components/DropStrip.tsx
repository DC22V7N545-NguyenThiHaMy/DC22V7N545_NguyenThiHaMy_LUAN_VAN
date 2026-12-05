/**
 * The running strip (owner's spec image, 22/11/2026): mono capitals with an italic serif word, red dots between. It runs
 * under the home banner and, on every other page, above the footer ("đồng bộ giống dòng chữ chạy dưới banner"), so both
 * are this one component. Each phrase is [text, italic?] parts. The strip is drawn four times so the loop never shows a
 * gap; screen readers get the phrases once, from the hidden line.
 */
const STRIP: [string, boolean?][][] = [
  // Restored to the owner's original strip on 02/12/2026 ("y như trước"), then SINCE 2016 changed to SINCE 2026 at the owner's request (same day).
  [['MADE'], ['in', true], ['VIETNAM']],
  [['SINCE'], ['2026', true]],
  // The season in Vietnamese (owner, 26/11/2026).
  [['THU ĐÔNG 2026'], ['mới về', true]],
  [['PREMIUM'], ['streetwear', true]],
];
const STRIP_TEXT = 'Made in Vietnam · Since 2026 · Thu Đông 2026 mới về · Premium streetwear';

export function DropStrip({ className = '' }: { className?: string }) {
  const run = (copy: number) => (
    <div className="drop-strip-run" key={copy}>
      {STRIP.map((phrase, i) => (
        <span className="drop-strip-item" key={i}>
          {phrase.map(([text, italic], k) => italic ? <em key={k}>{text}</em> : <b key={k}>{text}</b>)}
          <i className="drop-strip-dot" />
        </span>
      ))}
    </div>
  );
  return (
    <div className={`drop-strip ${className}`.trim()}>
      <p className="visually-hidden">{STRIP_TEXT}</p>
      <div className="drop-strip-track" aria-hidden="true">{[0, 1, 2, 3].map(run)}</div>
    </div>
  );
}
