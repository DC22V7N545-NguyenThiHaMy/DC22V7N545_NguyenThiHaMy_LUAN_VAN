import { useEffect, useRef, useState, type DragEvent } from 'react';
import { api, errorMessage } from '../api';
import { Breadcrumb, ProductGrid, Skeletons } from '../components/common';
import { Img } from '../components/Img';
import { useQuickView } from '../components/ProductDetail';
import { useApp } from '../context';
import { usePageReady } from '../hooks/usePageReady';
import { Icon } from '../icons';
import type { Product } from '../types';

interface SearchResult { items: Product[]; method: string; model?: string; notes?: string[] }
type Output = { preview: string; status: 'loading' } | { preview: string; status: 'done'; result: SearchResult } | { preview: string; status: 'error'; message: string };

const modelLabel = (model?: string) => (!model || model === 'openai/clip-vit-base-patch32' ? 'CLIP ViT-B/32' : model.split('/').at(-1));

/** Street and studio photos to try the search without a photo of one's own (they come from the catalogue's own shoots). */
const SAMPLES: [string, string][] = [
  ['fashion-city', 'Áo khoác đỏ rượu'], ['hero-editorial', 'Trench xanh trên phố'], ['denim', 'Jeans năng động'], ['mens-suit', 'Vest xanh navy'],
];

const TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_MB = 5;

/** Why a file cannot be searched, in words, or '' when it can. The server checks again (type, size, 25 megapixel). */
function invalid(file: File) {
  if (!TYPES.includes(file.type)) return `“${file.name}” không phải ảnh JPG, PNG hoặc WebP.`;
  if (file.size > MAX_MB * 1024 * 1024) return `Ảnh nặng ${(file.size / 1024 / 1024).toFixed(1).replace('.', ',')} MB; tối đa ${MAX_MB} MB.`;
  return '';
}

/**
 * Where the search is (redesign 08/11/2026): pick a photo, check it, CLIP encodes and matches it, similar designs. One
 * request does the encoding and the matching, so those two are one step; nothing pretends to know a percentage.
 */
function ClipSteps({ picked, output }: { picked: boolean; output: Output | null }) {
  const status = output?.status;
  const steps: [string, 'done' | 'active' | 'todo' | 'error'][] = [
    ['Chọn ảnh', picked || output ? 'done' : 'active'],
    ['Xem trước', output ? 'done' : picked ? 'active' : 'todo'],
    ['CLIP mã hóa & so khớp', status === 'loading' ? 'active' : status === 'done' ? 'done' : status === 'error' ? 'error' : 'todo'],
    ['Kết quả tương đồng', status === 'done' ? 'done' : 'todo'],
  ];
  return (
    <ol className="clip-steps" aria-label="Các bước tìm bằng hình ảnh">
      {steps.map(([label, state], i) => (
        <li key={label} className={state} aria-current={state === 'active' ? 'step' : undefined}>
          <span aria-hidden="true">{state === 'done' ? '✓' : state === 'error' ? '!' : i + 1}</span>{label}
          {state === 'error' && <span className="visually-hidden"> (chưa thành công)</span>}
        </li>
      ))}
    </ol>
  );
}

export default function ImageSearch() {
  const { requireLogin, toast } = useApp();
  const openQuick = useQuickView();
  // A chosen photo stays in the browser until the shopper confirms the search; nothing is uploaded on pick.
  const [picked, setPicked] = useState<{ file: File; preview: string } | null>(null);
  const [pickError, setPickError] = useState('');
  const [output, setOutput] = useState<Output | null>(null);
  const [dragging, setDragging] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const [touch] = useState(() => typeof window !== 'undefined' && matchMedia('(pointer: coarse)').matches);
  usePageReady(true, '/tim-bang-anh');
  useEffect(() => () => { if (picked) URL.revokeObjectURL(picked.preview); }, [picked]);

  function pick(file: File | undefined) {
    if (!file) return;
    const problem = invalid(file);
    setPickError(problem);
    if (problem) return;
    setOutput(null);
    setPicked({ file, preview: URL.createObjectURL(file) });
  }
  function clear() { setPicked(null); setOutput(null); setPickError(''); }

  async function submit(file: File | undefined, preview = picked?.preview) {
    if (!requireLogin() || !file || !preview) return;
    setOutput({ preview, status: 'loading' });
    const form = new FormData();
    form.append('file', file);
    try {
      const result = await api<SearchResult>('/recommendations/image-search', { method: 'POST', body: form });
      setOutput({ preview, status: 'done', result });
    } catch (err) {
      setOutput({ preview, status: 'error', message: errorMessage(err) });
    }
  }

  async function trySample(name: string) {
    if (!requireLogin()) return;
    try {
      // A sample is one of the shop's own photos, so choosing it is the confirmation.
      const blob = await (await fetch(`/static/images/${name}.jpg`)).blob();
      const file = new File([blob], `${name}.jpg`, { type: blob.type || 'image/jpeg' });
      const preview = URL.createObjectURL(file);
      setPicked({ file, preview });
      await submit(file, preview);
    } catch (err) {
      toast(errorMessage(err), true);
    }
  }

  const onDrag = (active: boolean) => (event: DragEvent) => { event.preventDefault(); setDragging(active); };
  return (
    <section className="container page-space">
      <Breadcrumb label="Tìm bằng hình ảnh" />
      <div className="page-intro">
        <span className="small-label">TÌM BẰNG HÌNH ẢNH</span>
        <h1>Cảm hứng đến từ một tấm ảnh.</h1>
        <p>Tải một ảnh bạn thích; CLIP so ảnh đó với hình ảnh từng thiết kế và trả về những món có dáng, màu, chất liệu gần nhất.</p>
      </div>
      <ClipSteps picked={!!picked} output={output} />
      <div className="image-search-start">
      {/* Once there is a search, its panel (with "Tìm bằng ảnh khác") replaces the large drop area. */}
      {output ? null : picked ? (
        <div className="upload-area upload-confirm">
          <img src={picked.preview} alt="Ảnh bạn vừa chọn" className="image-preview" />
          <p>Ảnh <b>{picked.file.name}</b> vẫn ở trên máy bạn. Bấm tìm để gửi ảnh tới NÉRA; ảnh chỉ được xử lý trong bộ nhớ và không được lưu.</p>
          <div className="upload-actions">
            <button type="button" className="button primary" onClick={() => void submit(picked.file)}><Icon name="search" /> Tìm thiết kế tương tự</button>
            <button type="button" className="button outline small" onClick={() => fileInput.current?.click()}>Đổi ảnh</button>
            <button type="button" className="underlined" onClick={clear}>Xóa ảnh</button>
          </div>
        </div>
      ) : (
        <label className={`upload-area ${dragging ? 'dragover' : ''}`.trim()} id="image-drop" htmlFor="image-file"
          onDragEnter={onDrag(true)} onDragOver={onDrag(true)} onDragLeave={onDrag(false)}
          onDrop={event => { onDrag(false)(event); pick(event.dataTransfer.files[0]); }}>
          <Icon name="camera" />
          <h2>Cho chúng mình xem cảm hứng của bạn.</h2>
          <p>Kéo thả ảnh vào đây hoặc nhấn để chọn ảnh. Bạn sẽ xem lại ảnh trước khi tìm.</p>
          <span className="button outline small"><Icon name="upload" /> Chọn hình ảnh</span>
          <span className="form-hint">JPG, PNG, WebP · Tối đa {MAX_MB} MB · 25 megapixel</span>
        </label>
      )}
      {touch && !picked && <label className="button outline camera-button" htmlFor="image-camera"><Icon name="camera" /> Chụp ảnh bằng camera</label>}
      {pickError && <p className="form-error" role="alert">{pickError}</p>}
      {!output && !picked && (
        <section className="image-samples" aria-labelledby="samples-title">
          <h2 id="samples-title">Chưa có ảnh trong tay? Thử một ảnh mẫu</h2>
          <p>Ảnh mẫu là ảnh của NÉRA; bấm vào một ảnh để tìm ngay.</p>
          <ul>
            {SAMPLES.map(([name, label]) => (
              <li key={name}><button type="button" onClick={() => void trySample(name)}><Img src={`/static/images/${name}.jpg`} alt="" width={160} height={200} sizes="160px" /><span>{label}</span></button></li>
            ))}
          </ul>
          <ol className="showcase-steps">
            <li><span><b>Ảnh nào cũng được:</b> ảnh chụp màn hình, ảnh đường phố, ảnh sản phẩm.</span></li>
            <li><span><b>So theo hình ảnh,</b> không theo tên: dáng, màu, họa tiết, chất liệu.</span></li>
            <li><span><b>Đây là tìm kiếm theo nội dung bằng CLIP,</b> không dùng lịch sử của bạn; mỗi kết quả có độ tương đồng hình ảnh.</span></li>
          </ol>
        </section>
      )}
      </div>
      <input id="image-file" ref={fileInput} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={event => { pick(event.target.files?.[0]); event.target.value = ''; }} />
      <input id="image-camera" type="file" accept="image/*" capture="environment" hidden onChange={event => { pick(event.target.files?.[0]); event.target.value = ''; }} />
      <div id="image-search-output">
        {output && (
          <div className="image-search-layout">
            <div>
              <span className="small-label">CẢM HỨNG CỦA BẠN</span><img src={output.preview} className="image-preview" alt="Ảnh bạn vừa tải lên" style={{ marginTop: 15 }} />
              <div className="upload-actions"><button type="button" className="button outline small" onClick={() => fileInput.current?.click()}>Tìm bằng ảnh khác</button><button type="button" className="underlined" onClick={clear}>Xóa ảnh</button></div>
            </div>
            <div className="image-search-results">
              {output.status === 'loading' && <><p className="recommendation-note clip-working" role="status"><span className="clip-bar" aria-hidden="true" /> CLIP đang mã hóa ảnh thành vector đặc trưng và so khớp (cosine) với vector của từng thiết kế…</p><Skeletons n={4} /></>}
              {output.status === 'done' && <><p className="recommendation-note">{output.result.items.length} thiết kế tương đồng hình ảnh · tìm theo nội dung bằng {modelLabel(output.result.model)}, không dùng lịch sử của bạn</p>{output.result.notes?.map(note => <p key={note} className="form-hint image-search-note" role="note"><Icon name="camera" /> {note}</p>)}<ProductGrid items={output.result.items} score source="clipImage" onQuick={openQuick} /></>}
              {output.status === 'error' && (
                <div className="rec-error" role="alert"><p><b>Chưa tìm được.</b> {output.message}</p><button type="button" className="button primary small" onClick={() => void submit(picked?.file, output.preview)}>Thử lại</button></div>
              )}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
