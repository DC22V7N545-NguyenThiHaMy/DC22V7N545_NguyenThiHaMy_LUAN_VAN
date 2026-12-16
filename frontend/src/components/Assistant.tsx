import { useEffect, useLayoutEffect, useRef, useState, type FormEvent, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { useLocation } from 'react-router';
import { api, errorMessage } from '../api/api';
import { money, priceNow } from '../lib/format';
import { Icon } from './icons';
import { invalidPhoto, PHOTO_TYPES, type PhotoSearchResult } from '../lib/photo';
import { recentlyViewed } from '../api/track';
import type { AssistantReply, Product, ProductPage } from '../types';
import { useApp } from '../context';
import { A } from './common';
import { Img } from './Img';
import { useQuickView } from './ProductDetail';

/**
 * The shop assistant (plan 2026-12-02-shop-assistant-chatbot, stage 1): a round button in the corner opens a chat that
 * answers from the shop's own data. This tab keeps the transcript and an ID for the temporary server-side filters.
 *
 * Redesigned 03/12/2026 after the chat widgets shoppers already know (Intercom-style messengers, Amazon's shopping
 * assistant): an ink header with the assistant's mark, a welcome screen with grouped starter questions, bubbles with the
 * mark and the time, follow-up questions right under the latest answer, a typing indicator, a growing message field
 * (Enter sends, Shift+Enter breaks the line) and, on a computer, a larger panel.
 */
type Message = {
  from: 'me' | 'bot'; text: string; products?: Product[]; links?: AssistantReply['links']; actions?: AssistantReply['actions'];
  at?: number; source?: AssistantReply['source'] | 'claude'; private?: boolean; numbered?: boolean;
  // A photo the shopper sent (plan 2026-12-10-assistant-photo-search): a blob: URL kept in memory only, never in the
  // saved transcript; `notes` are the image search's hints, such as a photo too small to read well.
  photo?: string; notes?: string[];
};
type Conversation = { owner: number | null; id: string | null; messages: Message[]; chips: string[] };
const REPLY_LABEL = { rules: 'Trợ lý', gemini: 'Trợ lý · Gemini soạn', nvidia: 'Trợ lý · NVIDIA soạn', claude: 'Trợ lý · Claude soạn' };
const PROVIDER_NOTICE = {
  rules: 'Cuộc trò chuyện này do trợ lý tự động của HỲ.MA trả lời từ dữ liệu cửa hàng và có thể có sai sót.',
  gemini: 'Trợ lý tra cứu sản phẩm, chính sách và đơn hàng từ dữ liệu HỲ.MA.',
  nvidia: 'NVIDIA diễn đạt lại câu trả lời dựa trên dữ liệu công khai của cửa hàng. Yêu cầu về đơn hàng được xử lý tại HỲ.MA.',
};

const STORE = 'hyma_assistant';
// The speech bubble beside the launcher shows once per visit; closing it or opening the chat puts it away for the tab.
const HINT_OFF = 'hyma_assistant_hint_off';
const HINT_TEXT = 'Cần tìm mẫu, chọn size hay xem đơn hàng? Hỏi mình nhé!';
// The shopper can put the launcher away (owner, 10/12/2026: "nút có thể ẩn chatbot và có thể nhấn để nó hiện trở ra"): it
// leaves a small tab with the assistant's face on the right edge, and the choice holds on every page and the next visit.
const HIDDEN = 'hyma_assistant_hidden';
const KEEP = 30;
const LIMIT = 500;
const WELCOME: Message = {
  from: 'bot',
  text: 'Chào bạn, mình là trợ lý tự động của HỲ.MA. Bạn cứ hỏi về sản phẩm, giá, size, giao hàng, đổi trả hoặc đơn hàng.',
};
// The first questions in the row over the field; after an answer the row holds the server's follow-ups.
const FIRST_CHIPS = ['Đơn hàng của tôi', 'Đổi trả thế nào?', 'Phí giao hàng', 'Đầm dưới 1 triệu', 'Áo khoác màu be', 'Gợi ý cho tôi'];
const WELCOME_CATEGORIES = ['Đầm dạo phố', 'Quần jeans', 'Túi'];  // the welcome polaroids: a dress, a top with jeans, a bag
// A photo turn: what the shopper's bubble says beside the photo, and in its place once the page reloads (the photo is not kept).
const PHOTO_ASK = 'Tìm mẫu giống ảnh này';
const PHOTO_SENT = 'Ảnh đã gửi';
const PHOTO_CARDS = 6;  // owner, 10/12/2026: six cards fit the chat; the image search page has the full twelve and filters

function loadConversation(owner: number | null): Conversation {
  try {
    const saved = JSON.parse(sessionStorage.getItem(STORE) || 'null');
    if (saved?.owner === owner && Array.isArray(saved.messages) && saved.messages.length) {
      return { owner, id: typeof saved.id === 'string' ? saved.id : null,
        messages: saved.messages.slice(-KEEP), chips: Array.isArray(saved.chips) ? saved.chips : FIRST_CHIPS };
    }
  } catch { /* The chat can run in memory when storage is blocked. */ }
  return { owner, id: null, messages: [WELCOME], chips: FIRST_CHIPS };
}

const clock = (at: number) => new Date(at).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });

const AVATAR = '/static/images/brand/hyma-assistant.webp';

function Mark({ className = '' }: { className?: string }) {
  return <span className={`assistant-avatar ${className}`.trim()} aria-hidden="true"><img src={AVATAR} alt="" width={48} height={48} decoding="async" /></span>;
}

export function Assistant() {
  const { user, ready } = useApp();
  const owner = user?.id ?? null;
  return ready ? <AssistantPanel key={owner ?? 'guest'} owner={owner} /> : null;
}

function AssistantPanel({ owner }: { owner: number | null }) {
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const [wide, setWide] = useState(false);
  const [initial] = useState(() => loadConversation(owner));
  const [messages, setMessages] = useState(initial.messages);
  const [chips, setChips] = useState(initial.chips);
  const [conversationId, setConversationId] = useState(initial.id);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [hint, setHint] = useState(false);
  // The bubble steps away while the footer is on screen: it sat on the newsletter's "Đăng ký" (plan 2026-12-10-ui-polish, L5).
  const [atFooter, setAtFooter] = useState(false);
  const [hidden, setHidden] = useState(() => { try { return localStorage.getItem(HIDDEN) === '1'; } catch { return false; } });
  // The welcome screen's photos, fetched the first time the panel opens: the most viewed dress, jeans (worn with a top) and
  // bag, so the greeting shows clothes and a bag (owner, 09/12/2026); the most viewed designs fill any gap.
  const [picks, setPicks] = useState<Product[]>([]);
  const input = useRef<HTMLTextAreaElement>(null);
  const photoInput = useRef<HTMLInputElement>(null);
  // The photos' blob: URLs, let go when the chat restarts or the panel goes away.
  const photoUrls = useRef<string[]>([]);
  const launcher = useRef<HTMLButtonElement>(null);
  const tab = useRef<HTMLButtonElement>(null);
  // After hiding or showing the launcher, focus moves to what took its place (not on the first render).
  const swapFocus = useRef(false);
  const log = useRef<HTMLDivElement>(null);
  const requestVersion = useRef(0);
  const resetThrough = useRef(0);
  const inFlight = useRef(false);
  // The launcher hides while the panel is open, so focus goes back to it once it shows again.
  const returnFocus = useRef(false);
  const { favorites, toggleFavorite, providers, user, categories, toast, requireLogin } = useApp();
  const provider = providers.assistant_provider ?? (providers.assistant_llm ? 'gemini' : 'rules');
  const openQuick = useQuickView();
  // Only the greeting so far: the welcome screen with the starters stands in for the conversation.
  const fresh = messages.length === 1 && messages[0].from === 'bot' && messages[0].text === WELCOME.text;
  const choose = (id: number, size?: string | null) => {
    setOpen(false);
    void openQuick(id, size);
  };

  useEffect(() => {
    const kept = messages.filter(m => !m.private).slice(-KEEP).map(({ photo, ...m }) => (photo ? { ...m, text: PHOTO_SENT } : m));
    const saved: Conversation = { owner, id: conversationId, messages: kept, chips };
    try { sessionStorage.setItem(STORE, JSON.stringify(saved)); } catch { /* storage blocked: the chat still works in memory */ }
  }, [owner, conversationId, messages, chips]);
  useEffect(() => () => { requestVersion.current += 1; }, []);
  useEffect(() => () => { photoUrls.current.forEach(url => URL.revokeObjectURL(url)); }, []);
  // A link followed from the chat opens its page; on a phone the full-screen chat would hide it, so it closes.
  useEffect(() => { setOpen(false); }, [pathname]);
  useEffect(() => {
    if (!open || picks.length || !categories.length) return;  // the categories come with the app's first load
    let alive = true;
    const ids = WELCOME_CATEGORIES.map(name => categories.find(c => c.name === name)?.id).filter((id): id is number => id !== undefined);
    const top = (query: string) => api<ProductPage>(`/products?sort=popular&${query}`).then(page => page.items.filter(p => p.thumbnail)).catch(() => [] as Product[]);
    Promise.all([...ids.map(id => top(`category=${id}&limit=3`)), top('limit=6')])
      .then(lists => {
        if (!alive) return;
        const chosen: Product[] = [];
        for (const list of lists.slice(0, -1)) { const p = list.find(item => !chosen.some(c => c.id === item.id)); if (p) chosen.push(p); }
        for (const p of lists[lists.length - 1]) if (chosen.length < 3 && !chosen.some(c => c.id === p.id)) chosen.push(p);
        setPicks(chosen.slice(0, 3));
      });
    return () => { alive = false; };
  }, [open, picks.length, categories]);
  useEffect(() => {
    let off = false;
    try { off = sessionStorage.getItem(HINT_OFF) === '1'; } catch { /* storage blocked: show it */ }
    if (off) return;
    const timer = window.setTimeout(() => setHint(true), 1200);
    return () => window.clearTimeout(timer);
  }, []);
  useEffect(() => {
    const footer = document.querySelector('.footer-pro');
    if (!hint || !footer || typeof IntersectionObserver !== 'function') return;
    const watch = new IntersectionObserver(([entry]) => setAtFooter(entry.isIntersecting));
    watch.observe(footer);
    return () => watch.disconnect();
  }, [hint, pathname]);
  useEffect(() => {
    if (open) { input.current?.focus(); putHintAway(); }
    else if (returnFocus.current) { returnFocus.current = false; launcher.current?.focus(); }
  }, [open]);
  useEffect(() => {
    if (!swapFocus.current) return;
    swapFocus.current = false;
    (hidden ? tab : launcher).current?.focus();
  }, [hidden]);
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

  function putHintAway() {
    setHint(false);
    try { sessionStorage.setItem(HINT_OFF, '1'); } catch { /* storage blocked: hidden until the next load */ }
  }

  function close() {
    returnFocus.current = true;
    setOpen(false);
  }

  function setLauncherHidden(next: boolean) {
    swapFocus.current = true;
    setHidden(next);
    try { if (next) localStorage.setItem(HIDDEN, '1'); else localStorage.removeItem(HIDDEN); } catch { /* storage blocked: for this page only */ }
    if (next) toast('Đã ẩn trợ lý. Bấm vào ảnh trợ lý ở mép phải màn hình để hiện lại.');
  }

  async function send(message: string) {
    const question = message.trim();
    if (!question || inFlight.current) return;
    const version = ++requestVersion.current;
    inFlight.current = true;
    const sent: Message = { from: 'me', text: question, at: Date.now(), private: true };
    setText('');
    setMessages(list => [...list, sent]);
    setBusy(true);
    try {
      const answer = await api<AssistantReply>('/assistant', { method: 'POST', body: {
        message: question.slice(0, LIMIT), viewed: recentlyViewed(), conversation_id: conversationId,
      } });
      if (version !== requestVersion.current) {
        if (version <= resetThrough.current && answer.conversation_id) void forget(answer.conversation_id);
        return;
      }
      const privateTurn = answer.intent === 'order';
      const bot: Message = { from: 'bot', text: answer.reply, products: answer.products, links: answer.links,
        actions: answer.actions, at: Date.now(), source: answer.source, private: privateTurn,
        numbered: ['product', 'suggest', 'compare'].includes(answer.intent) };
      setConversationId(answer.conversation_id ?? null);
      setMessages(list => [...(answer.conversation_reset ? [WELCOME] : list.slice(0, -1)), { ...sent, private: privateTurn }, bot]);
      setChips(answer.chips);
    } catch (err) {
      if (version === requestVersion.current) {
        setMessages(list => [...list, { from: 'bot', text: errorMessage(err), at: Date.now() }]);
        setText(current => current || question);
      }
    } finally {
      if (version === requestVersion.current) {
        inFlight.current = false;
        setBusy(false);
        input.current?.focus();
      }
    }
  }
  // A photo goes to the CLIP image search, the same as on /tim-bang-anh: never to the language model, never into the
  // server's conversation. It needs an account, like that page (owner's choice, 10/12/2026).
  function pickPhoto() {
    if (busy || inFlight.current || !requireLogin()) return;
    photoInput.current?.click();
  }
  async function sendPhoto(file: File | undefined) {
    if (!file || inFlight.current) return;
    const problem = invalidPhoto(file);
    if (problem) { toast(problem, true); return; }
    const version = ++requestVersion.current;
    inFlight.current = true;
    const photo = URL.createObjectURL(file);
    photoUrls.current.push(photo);
    setMessages(list => [...list, { from: 'me', text: PHOTO_ASK, photo, at: Date.now() }]);
    setBusy(true);
    const form = new FormData();
    form.append('file', file);
    try {
      const result = await api<PhotoSearchResult>('/recommendations/image-search', { method: 'POST', body: form });
      if (version !== requestVersion.current) return;
      const found = result.items.slice(0, PHOTO_CARDS);
      setMessages(list => [...list, found.length
        ? { from: 'bot', text: `Mình tìm được ${found.length} mẫu giống ảnh của bạn.`, products: found, notes: result.notes,
            links: [{ label: 'Mở trang Tìm bằng ảnh để lọc thêm', href: '/tim-bang-anh' }], at: Date.now() }
        : { from: 'bot', text: 'Mình chưa tìm thấy mẫu nào giống ảnh này. Bạn thử ảnh rõ hơn, chụp gần món đồ nhé.', notes: result.notes, at: Date.now() }]);
    } catch (err) {
      if (version === requestVersion.current) setMessages(list => [...list, { from: 'bot', text: errorMessage(err), at: Date.now() }]);
    } finally {
      if (version === requestVersion.current) {
        inFlight.current = false;
        setBusy(false);
      }
    }
  }
  const submit = (event: FormEvent) => { event.preventDefault(); void send(text); };
  // Enter sends and Shift+Enter breaks the line; not while an input method (Vietnamese Telex, VNI) is still composing a letter.
  const onFieldKey = (event: ReactKeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); void send(text); }
  };
  const restart = () => {
    resetThrough.current = requestVersion.current;
    requestVersion.current += 1;
    inFlight.current = false;
    if (conversationId) void forget(conversationId);
    setConversationId(null);
    setMessages([WELCOME]);
    photoUrls.current.forEach(url => URL.revokeObjectURL(url));
    photoUrls.current = [];
    setChips(FIRST_CHIPS);
    setText('');
    setBusy(false);
    input.current?.focus();
  };

  return (
    <>
      {hidden && !open ? (
        <button ref={tab} type="button" className="assistant-tab" aria-label="Hiện trợ lý HỲ.MA" title="Hiện trợ lý HỲ.MA" onClick={() => setLauncherHidden(false)}>
          <img src={AVATAR} alt="" width={36} height={36} decoding="async" />
        </button>
      ) : (
        <>
          {/* One way to close while the panel is open (its own ×): the launcher steps aside instead of turning into a second close. */}
          <button ref={launcher} type="button" className={`assistant-launcher ${open ? 'is-open' : ''}`.trim()} aria-expanded={open} aria-controls="assistant-panel" title="Hỏi trợ lý" onClick={() => setOpen(true)}>
            <img className="assistant-launcher-face" src={AVATAR} alt="" width={84} height={84} decoding="async" />
            <span className="assistant-launcher-name"><i aria-hidden="true" />Trợ lý HỲ.MA</span>
          </button>
          {!open && <button type="button" className="assistant-hide" aria-label="Ẩn trợ lý HỲ.MA" title="Ẩn trợ lý" onClick={() => setLauncherHidden(true)}><Icon name="close" /></button>}
        </>
      )}
      {hint && !open && !hidden && !atFooter && (
        <div className="assistant-hint">
          <button type="button" className="assistant-hint-text" onClick={() => setOpen(true)}>{HINT_TEXT}</button>
          <button type="button" className="assistant-hint-close" aria-label="Ẩn lời nhắc của trợ lý" title="Ẩn" onClick={putHintAway}><Icon name="close" /></button>
        </div>
      )}
      {/* Glass panel (06/12/2026, after the owner's reference): sign-in or the assistant's name on the left, restart / size /
          minimise on the right, a greeting beside polaroids of the most viewed designs, the note, a row of questions and one
          wide field. The same layout grows to most of the window when made larger. */}
      <section className={`assistant-panel${wide ? ' is-wide' : ''}`} id="assistant-panel" role="dialog" aria-modal="false" aria-labelledby="assistant-title" hidden={!open}>
        <header className="assistant-head">
          <h2 id="assistant-title" className="visually-hidden">Trợ lý HỲ.MA</h2>
          {user
            ? <span className="assistant-who"><Mark />Trợ lý HỲ.MA</span>
            : <A href="/tai-khoan" className="assistant-login">Đăng nhập</A>}
          <span className="assistant-head-tools">
            {!fresh && (
              <button type="button" className="assistant-head-btn assistant-restart" onClick={restart} aria-label="Bắt đầu cuộc trò chuyện mới" title="Bắt đầu lại">
                <Icon name="restore" />
              </button>
            )}
            <button type="button" className="assistant-head-btn assistant-size" onClick={() => setWide(v => !v)} aria-pressed={wide}
              aria-label={wide ? 'Thu nhỏ khung trò chuyện' : 'Phóng to khung trò chuyện'} title={wide ? 'Thu nhỏ' : 'Phóng to'}>
              <Icon name={wide ? 'shrink' : 'expand'} />
            </button>
            <button type="button" className="assistant-head-btn assistant-close" aria-label="Thu gọn trợ lý" title="Thu gọn" onClick={close}><Icon name="minus" /></button>
          </span>
        </header>
        <div className="assistant-log" ref={log} aria-live="polite">
          {fresh ? (
            <div className="assistant-welcome">
              <div className="assistant-welcome-text">
                <h3>Xin chào!</h3>
              </div>
              {picks.length > 0 && (
                <div className={`assistant-polaroids has-${picks.length}`} role="group" aria-label="Thiết kế đang được xem nhiều">
                  {picks.map((p, i) => (
                    <A key={p.id} href={`/san-pham/${p.id}`} className={`assistant-polaroid is-${i + 1}`}>
                      <Img src={p.thumbnail} alt="" sizes="(max-width: 600px) 120px, 200px" />
                      <span>{p.name}</span>
                    </A>
                  ))}
                </div>
              )}
            </div>
          ) : messages.map((m, i) => (
            <div key={i} className={`assistant-msg from-${m.from}`}>
              {m.from === 'bot' && <Mark />}
              <div className="assistant-msg-body">
                {m.photo && <img className="assistant-photo" src={m.photo} alt="Ảnh bạn gửi" />}
                <p>{m.text}</p>
                {m.notes?.map(note => <small key={note} className="assistant-note">{note}</small>)}
                {!!m.products?.length && (
                  // Cards to act on (owner, 02/12/2026: "AI Stylist có thẻ sản phẩm tương tác"): photo and name open the design,
                  // "Chọn size" opens the quick view to put it in the bag, the heart saves it.
                  <div className="assistant-products">
                    {m.products.map((p, index) => (
                      <article key={p.id} className="assistant-card">
                        <A href={`/san-pham/${p.id}`} className="assistant-card-photo" tabIndex={-1} aria-hidden="true"><Img src={p.thumbnail} alt="" sizes="150px" /></A>
                        <A href={`/san-pham/${p.id}`} className="assistant-card-name">{m.numbered ? `${index + 1}. ` : ''}{p.name}</A>
                        <span className="assistant-card-price">{money(priceNow(p))}{p.stock === 0 ? ' · Hết hàng' : ''}</span>
                        {p.reason && <small className="assistant-reason">{p.reason}</small>}
                        <div className="assistant-card-actions">
                          <button type="button" className="assistant-card-buy add-to-cart" disabled={p.stock === 0}
                            onClick={() => choose(p.id, m.actions?.find(action => action.product_id === p.id)?.size ?? null)}
                            aria-label={`Chọn size và thêm ${p.name} vào giỏ`}>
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
                {m.at && <time className="assistant-time" dateTime={new Date(m.at).toISOString()}>{m.from === 'bot' ? `${REPLY_LABEL[m.source ?? 'rules']} · ${clock(m.at)}` : clock(m.at)}</time>}
              </div>
            </div>
          ))}
          {busy && (
            <div className="assistant-msg from-bot is-typing" role="status">
              <Mark />
              <div className="assistant-msg-body"><p><span className="assistant-dots" aria-hidden="true"><i /><i /><i /></span><span className="visually-hidden">Trợ lý đang trả lời…</span></p></div>
            </div>
          )}
        </div>
        <p className="assistant-foot">
          <span data-assistant-notice>{PROVIDER_NOTICE[provider]}
            {' '}Xem <A href="/thong-tin/bao-mat">chính sách bảo mật</A>.</span>
          {text.length > LIMIT - 100 && <span className="assistant-count">{text.length}/{LIMIT}</span>}
        </p>
        {!busy && (fresh ? FIRST_CHIPS : chips).length > 0 && (
          <div className="assistant-chips" role="group" aria-label="Câu hỏi gợi ý">
            {(fresh ? FIRST_CHIPS : chips).map(c => <button key={c} type="button" onClick={() => void send(c)}>{c}</button>)}
          </div>
        )}
        <form className="assistant-form" onSubmit={submit}>
          <label className="visually-hidden" htmlFor="assistant-input">Câu hỏi cho trợ lý</label>
          <button type="button" className="assistant-photo-btn" onClick={pickPhoto} disabled={busy}
            aria-label="Gửi ảnh để tìm mẫu giống" title="Gửi ảnh để tìm mẫu giống"><Icon name="photo" /></button>
          {/* No `capture`: a phone then offers both the camera and the photo library. */}
          <input ref={photoInput} type="file" accept={PHOTO_TYPES.join(',')} hidden data-assistant-photo
            onChange={event => { void sendPhoto(event.target.files?.[0]); event.target.value = ''; }} />
          <textarea ref={input} id="assistant-input" rows={1} value={text} onChange={event => setText(event.target.value)} onKeyDown={onFieldKey}
            maxLength={LIMIT} autoComplete="off" placeholder="Hỏi bất kỳ điều gì…" />
          <button type="submit" disabled={busy || !text.trim()} aria-label="Gửi câu hỏi"><Icon name="send" /></button>
        </form>
      </section>
    </>
  );
}

function forget(id: string) {
  return api(`/assistant/conversations/${encodeURIComponent(id)}`, { method: 'DELETE' }).catch(() => undefined);
}
