import { useEffect, useLayoutEffect, useRef, useState, type FormEvent, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { useLocation } from 'react-router';
import { api, errorMessage } from '../api';
import { money, priceNow } from '../format';
import { Icon } from '../icons';
import { recentlyViewed } from '../track';
import type { AssistantReply, Product } from '../types';
import { useApp } from '../context';
import { A } from './common';
import { Img } from './Img';
import { useQuickView } from './ProductDetail';

/**
 * The shop assistant (plan 2026-12-02-shop-assistant-chatbot, stage 1): a round button in the corner opens a chat that
 * answers from the shop's own data (POST /api/assistant). The conversation lives in this tab only (sessionStorage) and is
 * never stored on the server; a signed-in shopper's orders are read from the session there, never sent from here.
 *
 * Redesigned 03/12/2026 after the chat widgets shoppers already know (Intercom-style messengers, Amazon's shopping
 * assistant): an ink header with the assistant's mark, a welcome screen with grouped starter questions, bubbles with the
 * mark and the time, follow-up questions right under the latest answer, a typing indicator, a growing message field
 * (Enter sends, Shift+Enter breaks the line) and, on a computer, a larger panel.
 */
type Message = { from: 'me' | 'bot'; text: string; products?: Product[]; links?: AssistantReply['links']; at?: number };

const STORE = 'hyma_assistant';
const KEEP = 30;
const LIMIT = 500;
const WELCOME: Message = {
  from: 'bot',
  text: 'Chào bạn, mình là trợ lý tự động của HỲ.MA. Bạn cứ hỏi về sản phẩm, giá, size, giao hàng, đổi trả hoặc đơn hàng.',
};
// The welcome screen's starters, in two groups; until the first answer they are also the follow-up questions.
const STARTERS: { title: string; items: { q: string; icon: string }[] }[] = [
  { title: 'Tìm sản phẩm', items: [{ q: 'Đầm dưới 1 triệu', icon: 'search' }, { q: 'Áo khoác màu be', icon: 'search' }, { q: 'Gợi ý cho tôi', icon: 'sparkles' }] },
  { title: 'Đơn hàng và chính sách', items: [{ q: 'Đơn hàng của tôi', icon: 'box' }, { q: 'Phí giao hàng', icon: 'truck' }, { q: 'Đổi trả thế nào?', icon: 'return' }] },
];
const FIRST_CHIPS = STARTERS.flatMap(group => group.items.map(item => item.q));

function loadMessages(): Message[] {
  try {
    const saved = JSON.parse(sessionStorage.getItem(STORE) || '[]');
    return Array.isArray(saved) && saved.length ? saved.slice(-KEEP) : [WELCOME];
  } catch {
    return [WELCOME];
  }
}

const clock = (at: number) => new Date(at).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });

function Mark({ className = '' }: { className?: string }) {
  return <span className={`assistant-avatar ${className}`.trim()} aria-hidden="true">HỲ</span>;
}

export function Assistant() {
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const [wide, setWide] = useState(false);
  const [messages, setMessages] = useState<Message[]>(loadMessages);
  const [chips, setChips] = useState<string[]>(FIRST_CHIPS);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLTextAreaElement>(null);
  const launcher = useRef<HTMLButtonElement>(null);
  const log = useRef<HTMLDivElement>(null);
  // The launcher hides while the panel is open, so focus goes back to it once it shows again.
  const returnFocus = useRef(false);
  const { favorites, toggleFavorite } = useApp();
  const openQuick = useQuickView();
  // Only the greeting so far: the welcome screen with the starters stands in for the conversation.
  const fresh = messages.length === 1 && messages[0].from === 'bot' && messages[0].text === WELCOME.text;
  // "Chọn size" opens the quick view, where the size is picked and the design goes into the bag. On a phone the chat
  // covers the screen above the dialog, so it closes first; the conversation is kept (sessionStorage).
  const choose = (id: number) => {
    if (window.matchMedia('(max-width: 600px)').matches) setOpen(false);
    void openQuick(id);
  };

  useEffect(() => {
    try { sessionStorage.setItem(STORE, JSON.stringify(messages.slice(-KEEP))); } catch { /* storage blocked: the chat still works in memory */ }
  }, [messages]);
  // A link followed from the chat opens its page; on a phone the full-screen chat would hide it, so it closes.
  useEffect(() => { setOpen(false); }, [pathname]);
  useEffect(() => {
    if (open) input.current?.focus();
    else if (returnFocus.current) { returnFocus.current = false; launcher.current?.focus(); }
  }, [open]);
  useEffect(() => { log.current?.scrollTo({ top: fresh ? 0 : log.current.scrollHeight }); }, [messages, busy, open, fresh]);
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') close(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  // The field grows with the question up to four lines (CSS max-height), then scrolls.
  useLayoutEffect(() => {
    const field = input.current;
    if (!field) return;
    field.style.height = 'auto';
    field.style.height = `${field.scrollHeight}px`;
  }, [text, open]);

  function close() {
    returnFocus.current = true;
    setOpen(false);
  }

  async function send(message: string) {
    const question = message.trim();
    if (!question || busy) return;
    setText('');
    setMessages(list => [...list, { from: 'me', text: question, at: Date.now() }]);
    setBusy(true);
    try {
      const answer = await api<AssistantReply>('/assistant', { method: 'POST', body: { message: question.slice(0, LIMIT), viewed: recentlyViewed() } });
      setMessages(list => [...list, { from: 'bot', text: answer.reply, products: answer.products, links: answer.links, at: Date.now() }]);
      if (answer.chips.length) setChips(answer.chips);
    } catch (err) {
      setMessages(list => [...list, { from: 'bot', text: errorMessage(err), at: Date.now() }]);
    } finally {
      setBusy(false);
      input.current?.focus();
    }
  }
  const submit = (event: FormEvent) => { event.preventDefault(); void send(text); };
  // Enter sends and Shift+Enter breaks the line; not while an input method (Vietnamese Telex, VNI) is still composing a letter.
  const onFieldKey = (event: ReactKeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); void send(text); }
  };
  const restart = () => { setMessages([WELCOME]); setChips(FIRST_CHIPS); setText(''); input.current?.focus(); };

  return (
    <>
      {/* One way to close while the panel is open (its own ×): the launcher steps aside instead of turning into a second close. */}
      <button ref={launcher} type="button" className={`assistant-launcher ${open ? 'is-open' : ''}`.trim()} aria-expanded={open} aria-controls="assistant-panel" title="Hỏi trợ lý" onClick={() => setOpen(true)}>
        <Icon name="chat" /><span>Hỏi trợ lý</span>
      </button>
      <section className={`assistant-panel${wide ? ' is-wide' : ''}`} id="assistant-panel" role="dialog" aria-modal="false" aria-labelledby="assistant-title" hidden={!open}>
        <header className="assistant-head">
          <Mark />
          <div>
            <h2 id="assistant-title">Trợ lý HỲ.MA</h2>
            <p><i className="assistant-live" aria-hidden="true" />Trả lời tức thì</p>
          </div>
          {!fresh && (
            <button type="button" className="assistant-head-btn assistant-restart" onClick={restart} aria-label="Bắt đầu cuộc trò chuyện mới" title="Bắt đầu lại">
              <Icon name="restore" />
            </button>
          )}
          <button type="button" className="assistant-head-btn assistant-size" onClick={() => setWide(v => !v)} aria-pressed={wide}
            aria-label={wide ? 'Thu nhỏ khung trò chuyện' : 'Phóng to khung trò chuyện'} title={wide ? 'Thu nhỏ' : 'Phóng to'}>
            <Icon name={wide ? 'shrink' : 'expand'} />
          </button>
          <button type="button" className="assistant-head-btn assistant-close" aria-label="Đóng trợ lý" title="Đóng" onClick={close}><Icon name="close" /></button>
        </header>
        <div className="assistant-log" ref={log} aria-live="polite">
          {fresh ? (
            <div className="assistant-welcome">
              <Mark className="is-large" />
              <h3>Chào bạn, hôm nay bạn đang tìm gì?</h3>
              <p>Mình là trợ lý tự động của HỲ.MA: tìm thiết kế theo giá, màu, size, xem phí giao hàng, đổi trả và đơn hàng của bạn.</p>
              {STARTERS.map(group => (
                <section key={group.title} className="assistant-starters" aria-label={group.title}>
                  <h4>{group.title}</h4>
                  <ul>
                    {group.items.map(item => (
                      <li key={item.q}>
                        <button type="button" disabled={busy} onClick={() => void send(item.q)}>
                          <Icon name={item.icon} /><span>{item.q}</span><Icon name="arrow" />
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          ) : messages.map((m, i) => (
            <div key={i} className={`assistant-msg from-${m.from}`}>
              {m.from === 'bot' && <Mark />}
              <div className="assistant-msg-body">
                <p>{m.text}</p>
                {!!m.products?.length && (
                  // Cards to act on (owner, 02/12/2026: "AI Stylist có thẻ sản phẩm tương tác"): photo and name open the design,
                  // "Chọn size" opens the quick view to put it in the bag, the heart saves it.
                  <div className="assistant-products">
                    {m.products.map(p => (
                      <article key={p.id} className="assistant-card">
                        <A href={`/san-pham/${p.id}`} className="assistant-card-photo" tabIndex={-1} aria-hidden="true"><Img src={p.thumbnail} alt="" sizes="150px" /></A>
                        <A href={`/san-pham/${p.id}`} className="assistant-card-name">{p.name}</A>
                        <span className="assistant-card-price">{money(priceNow(p))}{p.stock === 0 ? ' · Hết hàng' : ''}</span>
                        {p.reason && <small className="assistant-reason">{p.reason}</small>}
                        <div className="assistant-card-actions">
                          <button type="button" className="assistant-card-buy" disabled={p.stock === 0} onClick={() => choose(p.id)} aria-label={`Chọn size và thêm ${p.name} vào giỏ`}>
                            <Icon name="bag" /> Chọn size
                          </button>
                          <button type="button" className={`assistant-card-fav${favorites.has(p.id) ? ' saved' : ''}`} aria-pressed={favorites.has(p.id)}
                            aria-label={favorites.has(p.id) ? `Bỏ yêu thích ${p.name}` : `Yêu thích ${p.name}`} onClick={() => void toggleFavorite(p.id)}><Icon name="heart" /></button>
                        </div>
                      </article>
                    ))}
                  </div>
                )}
                {!!m.links?.length && <div className="assistant-links">{m.links.map(l => <A key={l.href} href={l.href}>{l.label} <Icon name="arrow" /></A>)}</div>}
                {m.at && <time className="assistant-time" dateTime={new Date(m.at).toISOString()}>{m.from === 'bot' ? `Trợ lý · ${clock(m.at)}` : clock(m.at)}</time>}
              </div>
            </div>
          ))}
          {busy && (
            <div className="assistant-msg from-bot is-typing" role="status">
              <Mark />
              <div className="assistant-msg-body"><p><span className="assistant-dots" aria-hidden="true"><i /><i /><i /></span><span className="visually-hidden">Trợ lý đang trả lời…</span></p></div>
            </div>
          )}
          {!fresh && !busy && chips.length > 0 && (
            <div className="assistant-chips" role="group" aria-label="Câu hỏi gợi ý">
              <span className="assistant-chips-label">Bạn có thể hỏi tiếp</span>
              {chips.map(c => <button key={c} type="button" onClick={() => void send(c)}>{c}</button>)}
            </div>
          )}
        </div>
        <form className="assistant-form" onSubmit={submit}>
          <label className="visually-hidden" htmlFor="assistant-input">Câu hỏi cho trợ lý</label>
          <textarea ref={input} id="assistant-input" rows={1} value={text} onChange={event => setText(event.target.value)} onKeyDown={onFieldKey}
            maxLength={LIMIT} autoComplete="off" placeholder="Hỏi về sản phẩm, size, đơn hàng…" />
          <button type="submit" disabled={busy || !text.trim()} aria-label="Gửi câu hỏi"><Icon name="send" /></button>
        </form>
        <p className="assistant-foot">
          <span>Trợ lý tự động có thể nhầm, hãy xem lại ở trang sản phẩm.</span>
          {text.length > LIMIT - 100 && <span className="assistant-count">{text.length}/{LIMIT}</span>}
        </p>
      </section>
    </>
  );
}
