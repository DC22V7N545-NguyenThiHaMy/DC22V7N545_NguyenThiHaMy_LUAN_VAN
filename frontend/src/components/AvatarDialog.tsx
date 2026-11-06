import { useEffect, useRef, useState, type ChangeEvent, type KeyboardEvent, type PointerEvent } from 'react';
import { api, errorMessage } from '../api';
import { useApp } from '../context';
import { centredOffset, clampOffset, CROP_STAGE, cropScale, cropSource, MAX_ZOOM, zoomOffset, type Offset } from '../crop';
import { Icon } from '../icons';
import type { User } from '../types';

const ACCEPTED = ['image/jpeg', 'image/png', 'image/webp'];
const OUTPUT_SIZE = 512;
const KEY_STEP = 8;
const KEY_MOVES: Record<string, Offset> = {
  ArrowLeft: { x: -KEY_STEP, y: 0 }, ArrowRight: { x: KEY_STEP, y: 0 }, ArrowUp: { x: 0, y: -KEY_STEP }, ArrowDown: { x: 0, y: KEY_STEP },
};

interface Photo { image: HTMLImageElement; url: string; width: number; height: number }

function Cropper({ photo, busy, onSave, onPickAgain }: { photo: Photo; busy: boolean; onSave: (blob: Blob) => void; onPickAgain: () => void }) {
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState(() => centredOffset(photo));
  const stage = useRef<HTMLDivElement>(null);
  // Only the finger that started the drag moves the photo; a second finger is ignored.
  const drag = useRef<{ id: number; pointer: Offset; start: Offset } | null>(null);
  const scale = cropScale(photo, zoom);
  const percent = (value: number) => `${(value / CROP_STAGE) * 100}%`;

  // The button that opened this step is gone, so focus moves here for keyboard users.
  useEffect(() => { stage.current?.focus(); }, []);

  function startDrag(event: PointerEvent<HTMLDivElement>) {
    if (drag.current) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { id: event.pointerId, pointer: { x: event.clientX, y: event.clientY }, start: offset };
  }
  function endDrag(event: PointerEvent<HTMLDivElement>) {
    if (drag.current?.id === event.pointerId) drag.current = null;
  }
  function moveDrag(event: PointerEvent<HTMLDivElement>) {
    if (drag.current?.id !== event.pointerId) return;
    const ratio = CROP_STAGE / event.currentTarget.clientWidth;
    setOffset(clampOffset({
      x: drag.current.start.x + (event.clientX - drag.current.pointer.x) * ratio,
      y: drag.current.start.y + (event.clientY - drag.current.pointer.y) * ratio,
    }, photo, zoom));
  }
  function moveByKey(event: KeyboardEvent<HTMLDivElement>) {
    const move = KEY_MOVES[event.key];
    if (!move) return;
    event.preventDefault();
    setOffset(current => clampOffset({ x: current.x + move.x, y: current.y + move.y }, photo, zoom));
  }
  function changeZoom(event: ChangeEvent<HTMLInputElement>) {
    const next = +event.target.value;
    setOffset(current => zoomOffset(current, photo, zoom, next));
    setZoom(next);
  }
  function save() {
    const source = cropSource(offset, photo, zoom);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = OUTPUT_SIZE;
    const context = canvas.getContext('2d')!;
    context.fillStyle = '#ffffff'; // transparent PNGs get a white ground, not a black one, in the JPEG
    context.fillRect(0, 0, OUTPUT_SIZE, OUTPUT_SIZE);
    context.imageSmoothingQuality = 'high';
    context.drawImage(photo.image, source.x, source.y, source.side, source.side, 0, 0, OUTPUT_SIZE, OUTPUT_SIZE);
    canvas.toBlob(blob => { if (blob) onSave(blob); }, 'image/jpeg', 0.92);
  }

  return (
    <>
      <p className="modal-note avatar-dialog-note" id="avatar-crop-hint">Kéo ảnh để đặt vào khung tròn<span className="avatar-keys-hint">, hoặc dùng các phím mũi tên</span>.</p>
      <div className="avatar-stage" ref={stage} tabIndex={0} role="group" aria-label="Vùng cắt ảnh" aria-describedby="avatar-crop-hint"
        onPointerDown={startDrag} onPointerMove={moveDrag} onPointerUp={endDrag} onPointerCancel={endDrag} onKeyDown={moveByKey}>
        <img src={photo.url} alt="" draggable={false} style={{ left: percent(offset.x), top: percent(offset.y), width: percent(photo.width * scale), height: percent(photo.height * scale) }} />
      </div>
      <div className="avatar-zoom">
        <label htmlFor="avatar-zoom">Thu phóng</label>
        <input id="avatar-zoom" type="range" min={1} max={MAX_ZOOM} step={0.01} value={zoom} onChange={changeZoom} />
      </div>
      <div className="avatar-dialog-actions">
        <button className="button primary" type="button" disabled={busy} onClick={save}>{busy ? 'Đang lưu…' : 'Lưu ảnh'}</button>
        <button className="button outline" type="button" disabled={busy} onClick={onPickAgain}>Chọn ảnh khác</button>
      </div>
    </>
  );
}

export function AvatarDialog() {
  const { user, setUser, toast, closeModal } = useApp();
  const [photo, setPhoto] = useState<Photo | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => () => { if (photo) URL.revokeObjectURL(photo.url); }, [photo]);

  if (!user) return null;

  function pick(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = ''; // choosing the same file again must still fire a change
    if (!file) return;
    setError('');
    if (!ACCEPTED.includes(file.type)) { setError('Vui lòng chọn ảnh JPG, PNG hoặc WebP.'); return; }
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => setPhoto({ image, url, width: image.naturalWidth, height: image.naturalHeight });
    image.onerror = () => { URL.revokeObjectURL(url); setError('Không thể đọc ảnh. Vui lòng chọn ảnh khác.'); };
    image.src = url;
  }

  async function run(request: () => Promise<User>, done: string) {
    setError('');
    setBusy(true);
    try {
      setUser(await request());
      toast(done);
      closeModal();
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  }
  function save(blob: Blob) {
    const body = new FormData();
    body.append('file', blob, 'avatar.jpg');
    void run(() => api<User>('/profile/avatar', { method: 'POST', body }), 'Đã lưu ảnh đại diện.');
  }
  const remove = () => void run(() => api<User>('/profile/avatar', { method: 'DELETE' }), 'Đã xóa ảnh đại diện.');

  return (
    <div className="avatar-dialog">
      <h2>Ảnh đại diện</h2>
      <input ref={input} type="file" accept={ACCEPTED.join(',')} hidden onChange={pick} />
      {photo ? (
        <Cropper key={photo.url} photo={photo} busy={busy} onSave={save} onPickAgain={() => input.current?.click()} />
      ) : (
        <>
          <div className="avatar avatar-preview" aria-hidden="true">{user.avatar ? <img src={user.avatar} alt="" /> : user.full_name[0]}</div>
          <p className="modal-note avatar-dialog-note">Chọn ảnh JPG, PNG hoặc WebP, rồi chỉnh lại cho vừa khung tròn.</p>
          <div className="avatar-dialog-actions">
            <button className="button primary" type="button" disabled={busy} onClick={() => input.current?.click()}><Icon name="upload" /> {user.avatar ? 'Chọn ảnh khác' : 'Chọn ảnh'}</button>
            {user.avatar && <button className="button outline" type="button" disabled={busy} onClick={remove}>Xóa ảnh</button>}
          </div>
        </>
      )}
      <div className="form-error" role="alert">{error}</div>
    </div>
  );
}
