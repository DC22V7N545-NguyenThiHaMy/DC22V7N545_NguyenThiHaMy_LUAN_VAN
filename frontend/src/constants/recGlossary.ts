/**
 * One set of definitions for the four ways HỲ.MA picks designs (document §9). The shop's explainer shows `customer`;
 * the admin page "Phương pháp & bằng chứng" and its export show input / output / where. Change wording here only.
 */
export interface GlossaryEntry { key: 'cf' | 'clip' | 'hybrid' | 'fallback'; icon: string; name: string; customer: string; input: string; output: string; where: string }

export const REC_GLOSSARY: GlossaryEntry[] = [
  {
    key: 'cf', icon: 'heart', name: 'CF · lọc cộng tác',
    customer: 'Những món thường được quan tâm cùng các món bạn đã chọn, học từ lượt xem, lưu, thêm giỏ và mua của mọi người. HỲ.MA không cho biết ai đã xem hay mua gì.',
    input: 'Tương tác hợp lệ người dùng × sản phẩm: xem, yêu thích, thêm giỏ, mua (trọng số 1/3/4/5, gộp trùng theo ngày).',
    output: 'Điểm quan tâm theo hành vi: món hay được quan tâm cùng những món người dùng đã tương tác.',
    where: '“Người có sở thích tương tự cũng quan tâm” ở trang chi tiết; nhánh hành vi của Hybrid.',
  },
  {
    key: 'clip', icon: 'eye', name: 'CLIP · hình ảnh và mô tả',
    customer: 'So sánh hình ảnh và mô tả sản phẩm để tìm thiết kế có phong cách tương tự, kể cả món mới chưa ai xem, và tìm theo ảnh bạn tải lên. CLIP chỉ so sản phẩm với sản phẩm; với gợi ý riêng, nó so với những món bạn đã quan tâm.',
    input: 'Ảnh và mô tả sản phẩm, mã hóa thành vector trong cùng một không gian; ảnh truy vấn khi tìm bằng ảnh.',
    output: 'Độ gần về nội dung; dùng được cho món mới chưa có tương tác. Hồ sơ người dùng chỉ có khi đã có lịch sử.',
    where: '“Có phong cách tương tự”, Tìm bằng ảnh, nhánh nội dung của Hybrid.',
  },
  {
    key: 'hybrid', icon: 'sparkles', name: 'Hybrid · kết hợp',
    customer: 'Khi bạn đã có lịch sử: kết hợp hai cách trên thành một thứ hạng chung. Người mới có ít lịch sử được nghiêng về phần hình ảnh và mô tả.',
    input: 'Điểm CF và điểm CLIP của cùng một người dùng, mỗi nhánh đưa về [0, 1].',
    output: 'Một thứ hạng chung α · CF + (1 − α) · CLIP (α là trọng số của CF), lọc rồi lấy Top-K.',
    where: 'Trang chủ cá nhân hóa, “Dành riêng cho bạn”.',
  },
  {
    key: 'fallback', icon: 'grid', name: 'Dự phòng · khám phá',
    customer: 'Khi chưa đủ tín hiệu (bạn chưa đăng nhập, chưa có lịch sử, hoặc hệ thống AI tạm lỗi): những thiết kế được quan tâm nhiều, giống nhau với mọi người, hoặc ưu tiên sở thích bạn đã chọn. Luôn ghi rõ là chưa cá nhân hóa.',
    input: 'Khách mới, người chưa có lịch sử, thiếu embedding hoặc mô hình tạm lỗi; sở thích đã chọn nếu có.',
    output: 'Danh sách phổ biến (popular_fallback) hoặc phổ biến có ưu tiên sở thích (selected_preferences), có nhãn đúng.',
    where: 'Khách, người mới, khi hệ thống AI tạm lỗi.',
  },
];

