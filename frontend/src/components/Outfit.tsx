import { useState } from 'react';
import { useApp } from '../context';
import { money } from '../format';
import { Icon } from '../icons';
import type { Tracking } from '../track';
import type { Outfit, OutfitSlot } from '../types';
import { A, useTracking } from './common';
import { Img } from './Img';
import { LookBag } from './Looks';

const TRACKING: Tracking = { slot: 'outfit', method: 'outfit' };

function Piece({ slot, choice, position, onSwap, onQuick }: { slot: OutfitSlot; choice: number; position: number; onSwap: () => void; onQuick: (id: number) => void }) {
  const item = slot.options[choice];
  const { ref, onClickCapture } = useTracking(TRACKING, item.id, position);
  return (
    <article className="outfit-piece" ref={ref} onClickCapture={onClickCapture}>
      <span className="outfit-slot">{slot.slot}</span>
      <A href={`/san-pham/${item.id}`} className="outfit-photo" aria-label={`Xem ${item.name}`}>
        <Img src={item.thumbnail} alt={item.name} width={300} height={400} sizes="(max-width: 700px) 45vw, 220px" />
      </A>
      <A href={`/san-pham/${item.id}`} className="outfit-name">{item.name}</A>
      <b className="outfit-price">{money(item.price)}</b>
      <ul className="outfit-notes">{item.notes.slice(0, 2).map(note => <li key={note}>{note}</li>)}</ul>
      <div className="outfit-actions">
        {slot.options.length > 1 && (
          <button type="button" className="outfit-swap" onClick={onSwap} aria-label={`Đổi ${slot.slot.toLowerCase()} khác (${choice + 1}/${slot.options.length})`}>
            <Icon name="return" /> Đổi món <small>{choice + 1}/{slot.options.length}</small>
          </button>
        )}
        <button type="button" className="outfit-add" onClick={() => onQuick(item.id)} aria-label={`Chọn kích thước và thêm ${item.name}`}><Icon name="bag" /></button>
      </div>
    </article>
  );
}

export function OutfitBuilder({ outfit, onQuick }: { outfit: Outfit; onQuick: (id: number) => void }) {
  const { showModal } = useApp();
  const [choices, setChoices] = useState<number[]>(() => outfit.slots.map(() => 0));
  if (!outfit.slots.length) return null;
  const total = outfit.anchor.price + outfit.slots.reduce((sum, slot, i) => sum + slot.options[choices[i]].price, 0);
  return (
    <section className="outfit-section" aria-labelledby="outfit-title">
      <div className="section-heading">
        <div>
          <span className="small-label">MUA TRỌN BỘ · AI PHỐI ĐỒ</span>
          <h2 id="outfit-title">Mặc cùng <em>thế nào?</em></h2>
          <p>{outfit.message}</p>
        </div>
      </div>
      <div className="outfit-board">
        <article className="outfit-piece outfit-anchor">
          <span className="outfit-slot">Món bạn đang xem</span>
          <div className="outfit-photo"><Img src={outfit.anchor.thumbnail} alt={outfit.anchor.name} width={300} height={400} sizes="(max-width: 700px) 45vw, 220px" /></div>
          <span className="outfit-name">{outfit.anchor.name}</span>
          <b className="outfit-price">{money(outfit.anchor.price)}</b>
        </article>
        {outfit.slots.map((slot, i) => (
          <Piece key={slot.slot} slot={slot} choice={choices[i]} position={i} onQuick={onQuick}
            onSwap={() => setChoices(current => current.map((c, j) => (j === i ? (c + 1) % slot.options.length : c)))} />
        ))}
      </div>
      <div className="outfit-total">
        <span>Trọn set {outfit.slots.length + 1} món</span>
        <b>{money(total)}</b>
        <small>Điểm phối = 55% tương đồng thẩm mỹ CLIP + 30% hài hòa màu + 15% cùng phong cách</small>
        {/* Shop the look: the pieces as chosen right now (after any "Đổi món"), each with a size, into the bag at once. */}
        <button type="button" className="button outfit-buy" onClick={() => showModal(
          <LookBag items={[{ ...outfit.anchor, slot: 'Món bạn đang xem' }, ...outfit.slots.map((slot, i) => ({ ...slot.options[choices[i]], slot: slot.slot }))]} />,
          false, 'Mua trọn bộ')}>
          <Icon name="bag" /> Thêm cả bộ vào giỏ
        </button>
      </div>
    </section>
  );
}
