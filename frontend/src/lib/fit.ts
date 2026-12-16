import { useEffect, useState } from 'react';

/* Size advice and care notes for the product page (owner's PDP table, 03/12/2026: "Size Recommendation", "Bảo quản").
   Both work in the browser only: the size advice reads the shop's own size table, and the measurements a shopper types
   stay in this browser (localStorage), never sent to the server. */

/** The clothing size table (cm), the one the size guide shows. A value on a shared edge (86) belongs to the larger size. */
export const SIZE_TABLE: { size: string; chest: [number, number]; waist: [number, number] }[] = [
  { size: 'S', chest: [82, 86], waist: [64, 68] },
  { size: 'M', chest: [86, 90], waist: [68, 72] },
  { size: 'L', chest: [90, 94], waist: [72, 76] },
  { size: 'XL', chest: [94, 98], waist: [76, 80] },
];
export const LETTER_SIZES = SIZE_TABLE.map(row => row.size);

export interface Measurements { chest: number; waist: number }
export interface SizeAdvice { size: string | null; reason: string }

const sizeFor = (value: number, part: 'chest' | 'waist') => {
  const index = SIZE_TABLE.findIndex(row => value < row[part][1]);
  if (index >= 0) return index;
  return value <= SIZE_TABLE[SIZE_TABLE.length - 1][part][1] ? SIZE_TABLE.length - 1 : null;
};

/** The size for a chest and a waist. When the two fall in different sizes the larger one is advised, so it is not tight. */
export function adviseSize({ chest, waist }: Measurements): SizeAdvice {
  const a = sizeFor(chest, 'chest');
  const b = sizeFor(waist, 'waist');
  const last = SIZE_TABLE[SIZE_TABLE.length - 1];
  if (a === null || b === null) {
    return { size: null, reason: `Số đo lớn hơn bảng size hiện có (size ${last.size} đến ngực ${last.chest[1]} cm, eo ${last.waist[1]} cm). Hãy hỏi trợ lý hoặc liên hệ shop để được tư vấn.` };
  }
  const size = SIZE_TABLE[Math.max(a, b)].size;
  const small = chest < SIZE_TABLE[0].chest[0] && waist < SIZE_TABLE[0].waist[0];
  if (small) return { size, reason: `Số đo nhỏ hơn bảng size, size ${size} là size nhỏ nhất; thiết kế có thể hơi rộng.` };
  if (a === b) return { size, reason: `Ngực ${chest} cm và eo ${waist} cm cùng nằm trong size ${size}.` };
  return { size, reason: `Ngực ${chest} cm ứng với size ${SIZE_TABLE[a].size}, eo ${waist} cm ứng với size ${SIZE_TABLE[b].size}: chọn size lớn hơn để không bị chật.` };
}

const KEY = 'hyma_measurements';
const EVENT = 'hyma-measurements';

export function savedMeasurements(): Measurements | null {
  try {
    const value = JSON.parse(localStorage.getItem(KEY) || 'null');
    return value && Number.isFinite(value.chest) && Number.isFinite(value.waist) ? { chest: value.chest, waist: value.waist } : null;
  } catch {
    return null;
  }
}

export function saveMeasurements(value: Measurements | null) {
  try {
    if (value) localStorage.setItem(KEY, JSON.stringify(value));
    else localStorage.removeItem(KEY);
  } catch {
    // Storage blocked: the advice still shows for this visit.
  }
  window.dispatchEvent(new Event(EVENT));
}

/** The measurements saved in this browser, kept in step when the size guide saves new ones. */
export function useMeasurements() {
  const [value, setValue] = useState<Measurements | null>(savedMeasurements);
  useEffect(() => {
    const update = () => setValue(savedMeasurements());
    window.addEventListener(EVENT, update);
    window.addEventListener('storage', update);
    return () => { window.removeEventListener(EVENT, update); window.removeEventListener('storage', update); };
  }, []);
  return value;
}

export interface CareNote { label: string; wash: string; dry: string; iron: string; note: string }

// Checked in order: the first group with a word of the material wins ("Lụa & ren" is silk, "Knit lông mềm" is knit).
const CARE: [string[], CareNote][] = [
  [['bạc'], { label: 'trang sức bạc', wash: 'Không ngâm nước; lau bằng khăn mềm khô sau khi đeo.', dry: 'Cất trong túi kín, tránh nơi ẩm.', iron: 'Không áp dụng.', note: 'Tránh nước hoa, kem dưỡng và hóa chất tẩy rửa để bạc không xỉn màu.' }],
  [['da'], { label: 'da', wash: 'Không giặt nước; lau vết bẩn bằng khăn ẩm vắt kỹ. Da lộn dùng bàn chải mềm chải xuôi một chiều.', dry: 'Để khô tự nhiên nơi thoáng, tránh nắng trực tiếp và máy sấy.', iron: 'Không ủi.', note: 'Nhét giấy giữ form khi cất; da lộn tránh mưa.' }],
  [['nhựa', 'cao'], { label: 'nhựa / cao su', wash: 'Lau bằng khăn ẩm với chút xà phòng nhẹ.', dry: 'Để khô tự nhiên, tránh nắng gắt.', iron: 'Không ủi, tránh để gần nguồn nhiệt.', note: 'Nhiệt cao có thể làm biến dạng.' }],
  [['lụa', 'satin', 'organza', 'tafta', 'voan', 'ren', 'lưới'], { label: 'vải mỏng, mềm', wash: 'Giặt tay nước lạnh hoặc cho vào túi giặt, chế độ nhẹ; không vắt xoắn.', dry: 'Phơi trong bóng râm, trải phẳng hoặc treo móc.', iron: 'Nhiệt thấp, ủi mặt trái hoặc lót một lớp vải.', note: 'Không dùng thuốc tẩy; ren tránh móc vào khóa kéo.' }],
  [['len', 'knit', 'tweed', 'dạ'], { label: 'len / dạ', wash: 'Giặt tay nước lạnh hoặc chế độ len; dạ và tweed nên giặt khô.', dry: 'Phơi nằm ngang để không giãn, không treo khi còn ướt.', iron: 'Ủi hơi nước, không ép bàn ủi trực tiếp.', note: 'Gấp khi cất, không treo lâu ngày.' }],
  [['lông'], { label: 'lông nhân tạo', wash: 'Giặt tay nước lạnh, không chà mạnh.', dry: 'Phơi nằm ngang nơi thoáng, chải nhẹ khi khô.', iron: 'Không ủi.', note: 'Tránh máy sấy để lông không bị bết.' }],
  [['nhung'], { label: 'nhung', wash: 'Lộn trái, giặt tay hoặc chế độ nhẹ, nước lạnh.', dry: 'Treo phơi, không vắt.', iron: 'Chỉ dùng hơi nước từ mặt trái, không ép lên mặt lông.', note: 'Treo khi cất để lông không bị dập.' }],
  [['denim', 'kaki', 'canvas'], { label: 'denim / kaki', wash: 'Lộn trái, giặt nước lạnh, giặt riêng vài lần đầu vì có thể ra màu.', dry: 'Phơi mặt trái, tránh nắng gắt.', iron: 'Nhiệt trung bình, mặt trái.', note: 'Giặt ít lần hơn giúp giữ màu.' }],
  [['cotton', 'lanh', 'thun', 'bamboo', 'viscose', 'waffle', 'nỉ'], { label: 'cotton và sợi tự nhiên', wash: 'Giặt máy chế độ nhẹ, tối đa 30°C, lộn trái.', dry: 'Phơi nơi thoáng; hạn chế máy sấy nóng vì có thể co.', iron: 'Nhiệt trung bình; vải lanh ủi khi còn hơi ẩm.', note: 'Tách màu đậm và màu nhạt khi giặt.' }],
];
const SYNTHETIC: CareNote = { label: 'vải tổng hợp', wash: 'Giặt máy chế độ nhẹ, tối đa 30°C.', dry: 'Phơi nơi thoáng, vải nhanh khô.', iron: 'Nhiệt thấp.', note: 'Tránh để gần nguồn nhiệt cao.' };

/** Care lines for a material name from the catalog; synthetic fabrics and anything unknown take the gentle general rules. */
export function careFor(material: string | null | undefined): CareNote {
  const words = (material || '').toLowerCase().split(/[\s&,/]+/).filter(Boolean);
  const found = CARE.find(([keys]) => keys.some(key => words.includes(key)));
  return found ? found[1] : SYNTHETIC;
}
