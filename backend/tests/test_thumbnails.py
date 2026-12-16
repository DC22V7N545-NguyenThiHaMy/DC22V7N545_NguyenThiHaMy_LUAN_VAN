"""Smaller WebP copies of product photos and cut-outs (/thumb/<width>/<folder>/<name>, 09/12/2026)."""
import io
import os

from PIL import Image

from app.services.catalog import thumbnails


def photo(path, size=(1000, 1500), mode='RGB'):
    Image.new(mode, size, (200, 30, 30, 128) if mode == 'RGBA' else (200, 30, 30)).save(path)


def test_thumbnails_are_smaller_cached_and_follow_the_photo(client, tmp_path, monkeypatch):
    uploads, cutouts, cache = tmp_path / 'uploads', tmp_path / 'cutout', tmp_path / 'thumbs'
    for folder in (uploads, uploads / 'reviews', cutouts): folder.mkdir()
    monkeypatch.setattr(thumbnails, 'SOURCES', {'uploads': uploads, 'cutout': cutouts})
    monkeypatch.setattr(thumbnails, 'CACHE', cache)
    photo(uploads / 'sp1-1.jpg'); photo(uploads / 'reviews' / 'r1.jpg'); photo(cutouts / 'sp1-1.webp', (540, 1400), 'RGBA')

    first = client.get('/thumb/360/uploads/sp1-1.jpg')
    assert first.status_code == 200 and first.headers['content-type'] == 'image/webp' and first.headers['cache-control'] == 'no-cache'
    assert Image.open(io.BytesIO(first.content)).size == (360, 540)
    assert (cache / 'uploads' / 'sp1-1-360.webp').is_file()
    assert client.get('/thumb/360/uploads/sp1-1.jpg', headers={'If-None-Match': first.headers['etag']}).status_code == 304
    # Never wider than the photo; transparency is kept for the cut-outs.
    cut = Image.open(io.BytesIO(client.get('/thumb/960/cutout/sp1-1.webp').content))
    assert cut.size == (540, 1400) and cut.mode == 'RGBA'

    # A photo replaced under the same name gets a fresh copy.
    photo(uploads / 'sp1-1.jpg', (800, 800))
    later = (cache / 'uploads' / 'sp1-1-360.webp').stat().st_mtime + 5
    os.utime(uploads / 'sp1-1.jpg', (later, later))
    assert Image.open(io.BytesIO(client.get('/thumb/360/uploads/sp1-1.jpg').content)).size == (360, 360)

    for url in ('/thumb/999/uploads/sp1-1.jpg', '/thumb/360/other/sp1-1.jpg', '/thumb/360/uploads/missing.jpg',
                '/thumb/360/uploads/..%2F..%2Fsecret.jpg', '/thumb/360/uploads/reviews%2Fr1.jpg', '/thumb/360/uploads/notes.txt'):
        assert client.get(url).status_code == 404, url
