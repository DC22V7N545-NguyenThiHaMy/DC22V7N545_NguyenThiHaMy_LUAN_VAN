"""Reason codes: why a design is on a list, named after the signal that actually ranked it, so a reason can be checked.

Every recommendation response carries `reason_code` on each item. The shopper sees the matching sentence (`reason`);
raw scores, other shoppers and their purchases are never shown. The admin page "Phương pháp & bằng chứng" lists this table.
"""

REASONS = {
    'based_on_your_interactions': {
        'label': 'Dựa trên tương tác của bạn',
        'rule': 'Phần hành vi (CF và chuỗi lựa chọn) đóng góp nhiều nhất vào điểm của món này, tính từ lượt xem, lưu, giỏ, mua của chính người dùng hoặc các món vừa xem trong phiên.',
        'where': 'Dành cho bạn, trang chủ, gợi ý theo phiên',
    },
    'similar_style': {
        'label': 'Phong cách tương tự',
        'rule': 'Độ gần CLIP (ảnh + mô tả) đóng góp nhiều nhất: gần với món người dùng đã quan tâm, món đang xem hoặc ảnh vừa tải lên.',
        'where': 'Dành cho bạn, trang chi tiết, tìm bằng ảnh',
    },
    'also_interested': {
        'label': 'Người có sở thích tương tự cũng quan tâm',
        'rule': 'CF item–item: cosine giữa cột của món đang xem và cột của món này trong ma trận người dùng × sản phẩm. Không nêu ai đã xem hay mua gì.',
        'where': 'Trang chi tiết',
    },
    'selected_preferences': {
        'label': 'Theo sở thích bạn chọn',
        'rule': 'Chưa có lịch sử: món khớp giới tính, phong cách, màu hoặc ngân sách đã chọn (hồ sơ tài khoản, hoặc trình duyệt với khách) được cộng điểm cố định trên thứ tự phổ biến. Không dùng CLIP, không dùng lịch sử mua.',
        'where': 'Dành cho bạn, trang chủ',
    },
    'popular_fallback': {
        'label': 'Phổ biến',
        'rule': 'Không đủ tín hiệu cá nhân (khách, chưa có lịch sử, thiếu embedding hoặc mô hình lỗi): xếp theo tổng trọng số tương tác, giống nhau với mọi người.',
        'where': 'Khách mới, cold-start, khi AI tạm lỗi',
    },
    'same_category': {
        'label': 'Cùng danh mục',
        'rule': 'Món đang xem chưa có embedding CLIP hợp lệ nên hiện các món cùng danh mục, theo thứ tự catalog.',
        'where': 'Trang chi tiết',
    },
    'catalog_fill': {
        'label': 'Bổ sung cho đủ danh sách',
        'rule': 'Danh sách cá nhân còn thiếu chỗ nhưng món này không có tín hiệu nào (điểm 0); xếp theo id sản phẩm.',
        'where': 'Hiếm gặp; chỉ khi catalog có ít món liên quan',
    },
}
