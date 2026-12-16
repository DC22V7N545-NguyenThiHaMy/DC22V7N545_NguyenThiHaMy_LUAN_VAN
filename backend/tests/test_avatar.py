import io
import pytest
from fastapi.testclient import TestClient
from PIL import Image
from app.core.config import ROOT
from app.main import app

def encoded(image, kind='PNG', **options):
    buffer = io.BytesIO()
    image.save(buffer, kind, **options)
    return buffer.getvalue()

def upload(client, data, name='anh.png', mime='image/png'):
    return client.post('/api/profile/avatar', files={'file': (name, data, mime)})

def stored(path):
    return ROOT / 'app' / path.lstrip('/')

@pytest.fixture
def signed_in(user):
    """The seeded user, with any photo and its file removed afterwards so tests touch nothing else in uploads."""
    yield user
    assert user.delete('/api/profile/avatar').status_code == 200

def test_new_user_has_no_avatar(user):
    assert user.get('/api/auth/me').json()['avatar'] is None

def test_upload_stores_a_square_jpeg_and_keeps_it_after_reload(signed_in):
    result = upload(signed_in, encoded(Image.new('RGB', (40, 60), (200, 120, 90))))
    assert result.status_code == 200
    path = result.json()['avatar']
    assert path.startswith('/static/uploads/avatars/') and path.endswith('.jpg')
    assert signed_in.get('/api/auth/me').json()['avatar'] == path
    assert signed_in.get(path).status_code == 200
    with Image.open(stored(path)) as image:
        assert image.format == 'JPEG' and image.size == (512, 512)

def test_changing_the_photo_removes_the_old_file(signed_in):
    first = upload(signed_in, encoded(Image.new('RGB', (40, 40), 'red'))).json()['avatar']
    second = upload(signed_in, encoded(Image.new('RGB', (40, 40), 'blue'))).json()['avatar']
    assert first != second
    assert not stored(first).exists() and stored(second).is_file()

def test_delete_removes_the_file_and_can_repeat(user):
    path = upload(user, encoded(Image.new('RGB', (40, 40), 'red'))).json()['avatar']
    result = user.delete('/api/profile/avatar')
    assert result.status_code == 200 and result.json()['avatar'] is None
    assert not stored(path).exists()
    assert user.delete('/api/profile/avatar').status_code == 200

def test_wide_photo_is_cropped_from_the_centre_not_squashed(signed_in):
    photo = Image.new('RGB', (400, 100), (0, 0, 255))
    photo.paste((255, 0, 0), (150, 0, 250, 100))
    path = upload(signed_in, encoded(photo)).json()['avatar']
    with Image.open(stored(path)) as image:
        red, _, blue = image.getpixel((20, 20))
    assert red > 200 and blue < 60  # squashed, this corner would be blue

def test_sideways_phone_photo_is_turned_upright(signed_in):
    # Left half red, right half blue, flagged "rotate 90° clockwise": upright it is red on top, blue below.
    photo = Image.new('RGB', (200, 100), (255, 0, 0))
    photo.paste((0, 0, 255), (100, 0, 200, 100))
    exif = Image.Exif()
    exif[0x0112] = 6
    data = encoded(photo, 'JPEG', exif=exif, quality=95)
    path = upload(signed_in, data, 'phone.jpg', 'image/jpeg').json()['avatar']
    with Image.open(stored(path)) as image:
        top, bottom = image.getpixel((256, 100)), image.getpixel((256, 400))
        assert not image.getexif()  # metadata such as GPS is not kept
    assert top[0] > top[2] and bottom[2] > bottom[0]

def test_bad_files_are_refused_and_the_current_photo_stays(signed_in):
    path = upload(signed_in, encoded(Image.new('RGB', (40, 40), 'red'))).json()['avatar']
    assert upload(signed_in, b'hello', 'x.txt', 'text/plain').status_code == 415
    assert upload(signed_in, b'not an image', 'x.png').status_code == 422
    assert upload(signed_in, b'x' * (5 * 1024 * 1024 + 1), 'big.png').status_code == 413
    assert signed_in.get('/api/auth/me').json()['avatar'] == path
    assert stored(path).is_file()

def test_anonymous_cannot_change_a_photo(client):
    assert upload(client, encoded(Image.new('RGB', (40, 40), 'red'))).status_code == 401
    assert client.delete('/api/profile/avatar').status_code == 401

def test_cross_site_upload_is_blocked(signed_in):
    response = signed_in.post('/api/profile/avatar', headers={'origin': 'https://evil.example'}, files={'file': ('a.png', encoded(Image.new('RGB', (40, 40))), 'image/png')})
    assert response.status_code == 403

def test_a_photo_only_changes_its_owner(signed_in):
    with TestClient(app) as other:
        assert other.post('/api/auth/login', json={'email': 'admin@hyma.vn', 'password': 'Hyma@12345'}).status_code == 200
        upload(signed_in, encoded(Image.new('RGB', (40, 40), 'red')))
        assert other.get('/api/auth/me').json()['avatar'] is None

def test_transparent_png_gets_a_white_background_not_its_hidden_colour(signed_in):
    # A cut-out PNG often hides green or black under its transparent pixels; dropping alpha would show them.
    photo = Image.new('RGBA', (100, 100), (0, 200, 0, 0))
    photo.paste((255, 0, 0, 255), (40, 40, 60, 60))
    path = upload(signed_in, encoded(photo)).json()['avatar']
    with Image.open(stored(path)) as image:
        corner, centre = image.getpixel((10, 10)), image.getpixel((256, 256))
    assert min(corner) > 240 and centre[0] > 200 and centre[1] < 60
