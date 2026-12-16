"""Cảm hứng (journal) articles in the database (plan 2026-12-05-admin-l4-site-content, #23). The shop reads the published
ones through /api/journal with the fields it always had; the admin writes, edits, publishes and takes them down.
Plain text only: React escapes it, nothing is rendered as HTML."""
import json
from datetime import timedelta

from fastapi import HTTPException
from sqlalchemy import func, select

from app.core.config import ROOT
from app.models import Article, now
from app.services.catalog.search import slugify

# The three articles that were written in app/routes/storefront.py until 05/12/2026, word for word. They are added
# once, published, when the table is empty (ensure_articles), in this order.
SEED = {
    'tu-do-toi-gian': {'title':'Tủ đồ ít hơn, phong cách nhiều hơn', 'category':'Cẩm nang phong cách', 'image':'journal-minimal.jpg', 'minutes':5,
        'intro':'Một tủ đồ có chủ đích bắt đầu từ những món bạn muốn mặc lại. Không cần chạy theo một con số lý tưởng: hãy bắt đầu từ nhịp sống của chính bạn.',
        'sections':[
            ('Nhìn lại một tuần của bạn','Bạn dành nhiều thời gian ở văn phòng, trên giảng đường hay ở ngoài trời? Chia tủ đồ theo những hoàn cảnh thực sự xuất hiện trong lịch của bạn, rồi ưu tiên nhóm được mặc thường xuyên nhất.'),
            ('Chọn một bảng màu dễ kết nối','Trắng, kem, xanh navy hoặc nâu là những điểm bắt đầu linh hoạt. Chọn hai màu nền mà bạn thích, sau đó thêm một màu nhấn. Mỗi món mới nên phối được với ít nhất hai món bạn đang có.'),
            ('Để phom dáng làm phần việc của mình','Một chiếc áo vừa vai, chiếc quần có độ dài phù hợp và lớp khoác đủ thoải mái thường có ích hơn nhiều món chỉ hợp trong một bức ảnh. Thử ngồi, bước đi và giơ tay khi thử đồ.'),
            ('Mua chậm hơn một chút','Lưu thiết kế vào danh sách yêu thích và quay lại sau một ngày. Nếu vẫn tưởng tượng được mình mặc nó trong nhiều dịp, đó thường là một lựa chọn đáng cân nhắc.')],
        'cta':'Khám phá phong cách tối giản', 'href':'/san-pham?style=Tối giản'},
    'phoi-mau-thanh-lich': {'title':'Nghệ thuật phối màu, từ những điều giản đơn', 'category':'Cảm hứng mỗi ngày', 'image':'journal-colour.jpg', 'minutes':4,
        'intro':'Một bộ đồ hài hòa không nhất thiết phải cùng một màu. Đôi khi, chỉ cần những sắc độ biết nhường chỗ cho nhau.',
        'sections':[
            ('Một màu, nhiều sắc độ','Phối kem cùng be và nâu nhạt tạo chiều sâu mà vẫn dịu mắt. Thay đổi bề mặt chất liệu để các lớp trang phục không bị hòa lẫn: cotton phẳng, len có gân và denim là những ví dụ dễ bắt đầu.'),
            ('Để một điểm nhấn được tỏa sáng','Khi chọn một chiếc váy đỏ hoặc áo khoác xanh nổi bật, hãy để giày và túi đơn giản hơn. Không cần mọi chi tiết cùng lên tiếng trong một bộ trang phục.'),
            ('Lặp lại màu sắc một cách có chủ đích','Một chi tiết nhỏ trên túi hoặc giày có thể nhắc lại màu áo. Sự lặp lại nhẹ nhàng giúp tổng thể có cảm giác được kết nối.'),
            ('Ánh sáng cũng là một phần của bảng màu','Xem trang phục dưới ánh sáng tự nhiên khi có thể. Màn hình có thể hiển thị sắc độ khác nhau, vì vậy đừng coi ảnh sản phẩm là mẫu màu tuyệt đối.')],
        'cta':'Tìm một điểm nhấn mới', 'href':'/san-pham?style=Thanh lịch'},
    'cham-soc-trang-phuc': {'title':'Giữ những món đồ bạn yêu ở lại lâu hơn', 'category':'Chăm sóc tủ đồ', 'image':'journal-care.jpg', 'minutes':6,
        'intro':'Chăm sóc tốt giúp món đồ giữ phom và màu sắc ổn định hơn. Hướng dẫn trên nhãn của từng sản phẩm luôn là thông tin cần ưu tiên.',
        'sections':[
            ('Đọc nhãn trước khi giặt','Phân loại theo màu, chất liệu và ký hiệu giặt. Một hướng dẫn chung không thể thay thế nhãn chăm sóc cụ thể, nhất là với len, lụa, da và sản phẩm có cấu trúc.'),
            ('Nhẹ nhàng với những chất liệu mềm','Đồ mỏng nên được cho vào túi giặt nếu nhãn cho phép giặt máy. Tránh vắt quá mạnh và không treo đồ len ướt lên móc vì trọng lượng nước có thể kéo giãn phom.'),
            ('Cho món đồ một nơi phù hợp','Áo khoác cần móc có bề ngang vừa vai; đồ dệt kim thường phù hợp để gấp. Cất đồ khi đã khô hoàn toàn, ở nơi thoáng và tránh nắng trực tiếp.'),
            ('Kiểm tra trước khi cất','Một chiếc cúc lỏng hoặc đường chỉ nhỏ được sửa sớm có thể giúp món đồ tiếp tục được sử dụng. Sắp xếp để bạn nhìn thấy những món mình có, thay vì quên chúng ở cuối tủ.')],
        'cta':'Tìm thiết kế đồng hành mỗi ngày', 'href':'/san-pham'}
}


def ensure_articles(db):
    """Add the first three articles once, published, newest first in the order above; never when the table has any."""
    if db.scalar(select(func.count(Article.id))):
        return
    start = now()
    for index, (slug, item) in enumerate(SEED.items()):
        db.add(Article(slug=slug, title=item['title'], category=item['category'], image=item['image'], minutes=item['minutes'],
                       intro=item['intro'], sections=json.dumps([list(s) for s in item['sections']], ensure_ascii=False),
                       cta=item['cta'], href=item['href'], status='published', published_at=start - timedelta(seconds=index),
                       created_by_name='HỲ.MA'))
    db.commit()


def sections_of(article):
    return [list(s) for s in json.loads(article.sections or '[]')]


def serialize_item(article):
    """A card in the journal list: the fields /api/journal always had."""
    return {'slug': article.slug, 'title': article.title, 'category': article.category, 'image': article.image,
            'minutes': article.minutes, 'intro': article.intro}


def serialize_article(article):
    """One article for the shop: the card fields plus sections as [heading, text] pairs, the button and its link."""
    return {**serialize_item(article), 'sections': sections_of(article), 'cta': article.cta, 'href': article.href}


def serialize_admin(article):
    return {**serialize_article(article), 'id': article.id, 'status': article.status, 'created_by_name': article.created_by_name,
            'published_at': article.published_at.isoformat() if article.published_at else None,
            'updated_at': article.updated_at.isoformat(), 'created_at': article.created_at.isoformat()}


def published(db):
    return list(db.scalars(select(Article).where(Article.status == 'published').order_by(Article.published_at.desc(), Article.id)))


def published_one(db, slug):
    article = db.scalar(select(Article).where(Article.slug == slug, Article.status == 'published'))
    if not article: raise HTTPException(404, 'Bài viết không tồn tại.')
    return article


def free_slug(db, wanted, title, article_id=None):
    """The slug to use: the one typed (409 if another article has it) or one made from the title, with -2, -3… if taken."""
    def taken(slug):
        return db.scalar(select(Article.id).where(Article.slug == slug, Article.id != article_id) if article_id else select(Article.id).where(Article.slug == slug))
    if wanted:
        if taken(wanted): raise HTTPException(409, 'Đường dẫn này đã có bài viết khác dùng.')
        return wanted
    base = slugify(title, 'bai-viet')
    slug, number = base, 1
    while taken(slug):
        number += 1
        slug = f'{base}-{number}'
    return slug


def check_image(image):
    """The cover must be a picture on the server: a bare name lives in /static/images."""
    path = image if image.startswith('/static/') else '/static/images/' + image
    if not (ROOT / 'app' / path.lstrip('/')).is_file():
        raise HTTPException(422, 'Không tìm thấy ảnh bìa trên máy chủ.')


def apply(db, article, payload):
    """Copy a checked ArticleIn onto the article; the caller commits."""
    check_image(payload.image)
    article.slug = free_slug(db, payload.slug, payload.title, article.id)
    for key in ['title', 'category', 'image', 'minutes', 'intro', 'cta', 'href']:
        setattr(article, key, getattr(payload, key))
    article.sections = json.dumps([[s.heading.strip(), s.text.strip()] for s in payload.sections], ensure_ascii=False)
    article.intro = payload.intro.strip()
