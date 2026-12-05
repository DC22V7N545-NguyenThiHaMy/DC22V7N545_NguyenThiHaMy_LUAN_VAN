import { useEffect, useRef, useState } from 'react';
import { motionAllowed } from '../format';
import { Icon } from '../icons';
import { A } from './common';
import { Img } from './Img';

/**
 * The shop's short film above the journal (owner, 29/11/2026, after a picture of a brand page: a tall upright film beside
 * an italic kicker, a big title and a paragraph). The film stands on the left with no words over it; the words on the
 * right say what HỲ.MA is. The film plays (silent, looped) only while it is on screen; until then, and with reduced
 * motion, its still frame shows. A button pauses it, since moving content longer than 5 s must be stoppable.
 */
const FILM = '/static/video/home-film-bag.mp4';
const STILL = '/static/images/home-film-bag.jpg';
const FILM_ALT = 'Phim ngắn: chiếc túi da màu nâu bò đặt trên nóc một chiếc TV cũ; trên màn hình, người mẫu đội chiếc túi lên đầu';
/** The two links under the text, as two TV channels (owner, 29/11/2026: the plain links were "đơn điệu"). */
const CHANNELS: [href: string, channel: string, icon: string, title: string, note: string][] = [
  ['/danh-rieng-cho-ban', '01', 'sparkles', 'Dành riêng cho bạn', 'Gợi ý theo gu, kèm lý do'],
  ['/tim-bang-anh', '02', 'camera', 'Tìm bằng ảnh', 'Chụp một tấm, ra món tương tự'],
];

export function HomeFilms({ total }: { total: number }) {
  const video = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(motionAllowed);
  const [shown, setShown] = useState(false);   // the film covers the still once its first frame plays
  useEffect(() => {
    const film = video.current;
    if (!film) return;
    if (!playing) { film.pause(); return; }
    // preload="none": the 7 MB film loads only when it comes near, and stops when it scrolls away.
    const watch = new IntersectionObserver(([entry]) => { if (entry.isIntersecting) film.play().catch(() => {}); else film.pause(); }, { threshold: 0.25 });
    watch.observe(film);
    return () => watch.disconnect();
  }, [playing]);

  return (
    <section className="container section home-film-story" aria-labelledby="home-film-title">
      <div className="home-film">
        <Img src={STILL} alt="" className="home-film-media" loading="lazy" sizes="(max-width: 700px) 100vw, 520px" />
        <video ref={video} className={`home-film-media home-film-video${shown ? ' is-shown' : ''}`} src={FILM} muted loop playsInline preload="none"
          aria-label={FILM_ALT} onPlaying={() => setShown(true)} />
        <button type="button" className="home-film-toggle" aria-label={playing ? 'Tạm dừng video' : 'Phát video'} onClick={() => setPlaying(p => !p)}>
          <Icon name={playing ? 'pause' : 'play'} />
        </button>
      </div>
      <div className="home-film-copy">
        <span className="home-film-kicker">Lên sóng —</span>
        <h2 className="home-film-title" id="home-film-title">HỲ.MA: đúng gu của bạn</h2>
        <p>
          HỲ.MA gom {total} thiết kế áo, quần, đầm váy, túi và giày cho mùa Thu Đông 2026. Mỗi lần bạn xem, thả tim hay thêm
          vào giỏ, mục Dành riêng cho bạn lại hiểu thêm gu của bạn và nói rõ vì sao một món được gợi ý. Gặp món nào ưng ngoài
          đời, chụp một tấm ảnh là tìm được thiết kế tương tự.
        </p>
        <div className="home-film-links">
          {CHANNELS.map(([href, channel, icon, title, note]) => (
            <A key={href} href={href} className="film-channel">
              <span className="film-channel-top"><b>CH {channel}</b><i aria-hidden="true">ON AIR</i></span>
              <span className="film-channel-main"><Icon name={icon} /><strong>{title}</strong><span className="film-channel-arrow"><Icon name="arrow-diagonal" /></span></span>
              <small>{note}</small>
            </A>
          ))}
        </div>
      </div>
    </section>
  );
}
