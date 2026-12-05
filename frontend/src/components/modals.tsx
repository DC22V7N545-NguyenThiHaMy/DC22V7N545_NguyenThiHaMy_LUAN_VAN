import { useId, useState } from 'react';
import { api, errorMessage } from '../api';
import { useApp } from '../context';
import { Icon } from '../icons';
import { colorHex } from '../format';
import { SIZE_TABLE, adviseSize, saveMeasurements, useMeasurements } from '../fit';
import { saveGuestPreferences } from '../guestPrefs';
import { REC_GLOSSARY } from '../recGlossary';
import { Img } from './Img';
import type { User } from '../types';

export function ZoomPhoto({ src, alt, caption }: { src: string; alt: string; caption: string }) {
  return <div className="zoom-photo"><Img src={src} alt={alt} sizes="(max-width: 900px) 100vw, 900px" /><span>{caption}</span></div>;
}

/** Size advice from two measurements (owner's PDP table, 03/12/2026: "Size Recommendation"). It reads the size table
 *  above; the numbers stay in this browser and the product page shows the advised size beside its size picker. */
function SizeAdvisor() {
  const saved = useMeasurements();
  const titleId = useId();
  const [error, setError] = useState('');
  const advice = saved ? adviseSize(saved) : null;
  return (
    <form className="size-advisor" aria-labelledby={titleId} onSubmit={event => {
      event.preventDefault();
      const form = new FormData(event.currentTarget);
      const chest = Number(form.get('chest'));
      const waist = Number(form.get('waist'));
      if (!(chest >= 60 && chest <= 140 && waist >= 50 && waist <= 130)) { setError('Nhập vòng ngực 60–140 cm và vòng eo 50–130 cm.'); return; }
      setError('');
      saveMeasurements({ chest, waist });
    }}>
      <h3 id={titleId}>Gợi ý size theo số đo của bạn</h3>
      <div className="size-advisor-fields">
        <label>Vòng ngực (cm)<input name="chest" type="number" inputMode="decimal" min={60} max={140} step={0.5} required defaultValue={saved?.chest ?? ''} key={`c${saved?.chest}`} /></label>
        <label>Vòng eo (cm)<input name="waist" type="number" inputMode="decimal" min={50} max={130} step={0.5} required defaultValue={saved?.waist ?? ''} key={`w${saved?.waist}`} /></label>
        <button type="submit" className="button primary small">Gợi ý size</button>
      </div>
      {error && <p className="form-error" role="alert">{error}</p>}
      {advice && (
        <div className="size-advisor-result" aria-live="polite">
          <b>{advice.size ? <>Size gợi ý: <span className="size-advisor-size">{advice.size}</span></> : 'Chưa có size phù hợp'}</b>
          <p>{advice.reason}</p>
          <button type="button" className="text-button" onClick={() => saveMeasurements(null)}>Xóa số đo đã lưu</button>
        </div>
      )}
      <p className="form-hint">Chỉ áp dụng cho quần áo. Số đo chỉ lưu trên trình duyệt này, không gửi lên máy chủ.</p>
    </form>
  );
}

/** `heading={false}` on the size page, whose own title already says "Tìm kích thước vừa vặn". */
export function SizeGuide({ heading = true, advise = true }: { heading?: boolean; advise?: boolean }) {
  return (
    <div className="size-guide">
      {heading && <><span className="small-label">Một thiết kế, vừa vặn với bạn</span>
      <h2>Tìm kích thước vừa vặn</h2></>}
      <p>Số đo tham khảo cho trang phục trong catalog mẫu. Hãy so sánh với món đồ bạn đang mặc thoải mái; bảng kích thước có thể khác nhau giữa các nhãn hàng.</p>
      <table>
        <thead><tr><th>Kích thước</th><th>Vòng ngực</th><th>Vòng eo</th></tr></thead>
        <tbody>
          {SIZE_TABLE.map(({ size, chest, waist }) => (
            <tr key={size}><td>{size}</td><td>{chest[0]}–{chest[1]} cm</td><td>{waist[0]}–{waist[1]} cm</td></tr>
          ))}
        </tbody>
      </table>
      {advise && <SizeAdvisor />}
      <p className="form-hint">Giày và phụ kiện sử dụng kích thước hiển thị riêng trên từng sản phẩm; bảng trên dành cho trang phục, không phải bảng quy đổi giày.</p>
      <div className="size-measuring-note"><Icon name="user" /> Đo ở tư thế tự nhiên, giữ thước vừa sát và không kéo quá chặt.</div>
    </div>
  );
}

type QuizKey = 'gender' | 'style' | 'color' | 'budget';
// [value, title, hint]. Colours are the four most common in the catalog, plus "any colour" (no colour preference).
const QUIZ_STEPS: { label: string; title: string; key: QuizKey; options: [string | number, string, string][] }[] = [
  // Women's fashion only (owner, 25/11/2026): the first step asks what kind of piece, not who it is for.
  { label: 'Mở đầu từ bạn', title: 'Hôm nay bạn tìm gì?', key: 'gender', options: [['Nữ', 'Quần áo', 'Nét riêng của nàng'], ['Phụ kiện', 'Giày, túi & phụ kiện', 'Một chi tiết. Rất riêng.'], ['', 'Cả hai', 'Trọn bộ từ đầu đến chân']] },
  { label: 'Một chút về gu', title: 'Điều gì khiến bạn rung động?', key: 'style', options: [['Tối giản', 'Tối giản', 'Ít hơn, nhưng có chủ đích'], ['Thanh lịch', 'Thanh lịch', 'Chỉn chu, không gắng gượng'], ['Nữ tính', 'Nữ tính', 'Nhẹ nhàng và đầy cảm hứng'], ['Năng động', 'Năng động', 'Thoải mái theo từng nhịp sống'], ['Đường phố', 'Đường phố', 'Phóng khoáng, đậm cá tính'], ['Cổ điển', 'Cổ điển', 'Hoài niệm, có câu chuyện riêng']] },
  { label: 'Gam màu', title: 'Gam màu bạn hay chọn?', key: 'color', options: [['', 'Màu nào cũng được', 'Không ưu tiên màu'], ['Đen', 'Đen', 'Dễ phối, luôn đúng'], ['Trắng', 'Trắng', 'Sáng và nhẹ'], ['Nâu', 'Nâu', 'Ấm và trầm'], ['Xanh dương', 'Xanh dương', 'Tươi và thoáng']] },
  { label: 'Vừa gu, vừa túi tiền', title: 'Một khoảng giá thoải mái?', key: 'budget', options: [[700000, 'Dưới 700.000đ', 'Mỗi thiết kế'], [1000000, 'Dưới 1.000.000đ', 'Mỗi thiết kế'], [1500000, 'Dưới 1.500.000đ', 'Mỗi thiết kế'], [3000000, 'Dưới 3.000.000đ', 'Mỗi thiết kế']] },
];

/**
 * Four-step taste quiz (AI-01). Signed in: the answers go to the profile. Guest: they stay in this browser (guestPrefs.ts).
 * With `onDone` (the "for you" page) the list is re-ranked in place; otherwise the filtered catalog opens.
 */
export function StyleQuiz({ onDone }: { onDone?: () => void } = {}) {
  const { user, setUser, toast, closeModal, go } = useApp();
  const [stepIndex, setStepIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<QuizKey, string | number>>({
    gender: user?.preferences.gender || 'Nữ', style: user?.preferences.style || 'Thanh lịch', color: user?.preferences.color || '', budget: 1500000,
  });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const step = QUIZ_STEPS[stepIndex];
  const last = stepIndex === QUIZ_STEPS.length - 1;

  async function finish() {
    setBusy(true);
    try {
      if (user) {
        const saved = await api<User>('/profile', { method: 'PUT', body: { full_name: user.full_name, ...user.preferences, ...answers } });
        setUser(saved);
      } else {
        saveGuestPreferences({ gender: String(answers.gender), style: String(answers.style), color: String(answers.color), budget: Number(answers.budget) });
      }
      closeModal();
      if (onDone) {
        onDone();
        toast(user ? 'Đã lưu gu của bạn. Gợi ý đã được xếp lại theo sở thích này.' : 'Đã ghi nhớ sở thích trên trình duyệt này. Gợi ý đã được xếp lại.');
      } else {
        toast(user ? 'Đã lưu gu của bạn. Cảm hứng mới đang chờ.' : 'Đã ghi nhớ sở thích trên trình duyệt này.');
        go('/san-pham?' + new URLSearchParams({ gender: String(answers.gender), style: String(answers.style), max_price: String(answers.budget) }));
      }
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  }

  return (
    <div className="style-quiz">
      <div className="quiz-progress">{QUIZ_STEPS.map((_, i) => <span key={i} className={i <= stepIndex ? 'active' : ''} />)}</div>
      <span className="small-label">{step.label} · {stepIndex + 1}/{QUIZ_STEPS.length}</span>
      <h2>{step.title}</h2>
      <p>Không có lựa chọn đúng sai. Chỉ có điều bạn thích.</p>
      <div className="quiz-options">
        {step.options.map(([value, title, hint]) => (
          <button key={String(value)} className={`quiz-option ${String(answers[step.key]) === String(value) ? 'selected' : ''}`} data-quiz-key={step.key} data-quiz-value={value}
            aria-pressed={String(answers[step.key]) === String(value)} onClick={() => setAnswers(current => ({ ...current, [step.key]: step.key === 'budget' ? +value : value }))}>
            <span>{step.key === 'color' && value ? <i className="quiz-swatch" style={{ background: colorHex[String(value)] }} aria-hidden="true" /> : null}{title}</span><small>{hint}</small><i><Icon name="check" /></i>
          </button>
        ))}
      </div>
      <div className="quiz-actions">
        {stepIndex ? <button className="text-button" data-quiz-back onClick={() => setStepIndex(i => i - 1)}>← Quay lại</button> : <span className="form-hint">Chỉ mất khoảng 30 giây</span>}
        <button className="button primary round" data-quiz-next disabled={busy} onClick={() => (last ? void finish() : setStepIndex(i => i + 1))}>
          {last ? (onDone ? 'Xếp lại gợi ý' : 'Tìm thiết kế của tôi') : 'Tiếp tục'} <Icon name="arrow" />
        </button>
      </div>
      <div className="form-error" id="quiz-error">{error}</div>
    </div>
  );
}

/** The four ways HỲ.MA picks designs, in the same words as every label in the shop and the admin pages (recGlossary.ts). */
export function MuseExplainer() {
  return (
    <div className="muse-explainer">
      <span className="small-label">Cách HỲ.MA gợi ý</span>
      <h2>Bốn cách chọn,<br />luôn ghi rõ cách nào.</h2>
      <p>Mỗi danh sách gợi ý ghi nó đến từ đâu, và mỗi thẻ ghi vì sao món đó xuất hiện.</p>
      {REC_GLOSSARY.map(g => <div key={g.key}><Icon name={g.icon} /><section><h3>{g.name}</h3><p>{g.customer}</p></section></div>)}
      <small>Gợi ý đổi ở lần tải tiếp theo sau khi bạn xem, lưu hoặc mua khi đã đăng nhập; không cập nhật tức thì. “Không quan tâm” ẩn món đó khỏi gợi ý của bạn cho tới khi bạn hoàn tác, và không được dùng để huấn luyện mô hình. Điểm xếp hạng không phải xác suất bạn sẽ thích sản phẩm.</small>
    </div>
  );
}
