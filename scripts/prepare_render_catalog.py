"""Restore a verified public catalog snapshot into the Render build."""
import argparse
from hashlib import file_digest
import json
import os
from pathlib import Path, PurePosixPath
import re
from shutil import copyfileobj
from urllib.parse import urlsplit
from urllib.error import URLError
from urllib.request import Request, urlopen
from zipfile import ZipFile


ROOT = Path(__file__).resolve().parents[1]
SECRET = 'hyma-catalog-fetch.json'
ARCHIVE_NAME = 'catalog-snapshot.zip'


def sha256(path):
    with path.open('rb') as source:
        return file_digest(source, 'sha256').hexdigest()


def cached_archive(root):
    secret = Path('/etc/secrets') / SECRET
    if not secret.is_file():
        secret = root / SECRET
    config = json.loads(secret.read_text(encoding='utf-8'))
    url = urlsplit(config['url'])
    digest = config['sha256']
    trusted_relay = re.fullmatch(r'hyma-catalog-stage-[a-f0-9]{8}\.onrender\.com', url.hostname or '')
    if url.scheme != 'https' or not trusted_relay or url.path != '/catalogue.zip' or not re.fullmatch(r'[a-f0-9]{64}', digest):
        raise ValueError('Cấu hình tải danh mục không hợp lệ.')

    cache = Path(os.environ['XDG_CACHE_HOME']) / 'hyma-public-catalog'
    cache.mkdir(parents=True, exist_ok=True)
    archive = cache / f'{digest}.zip'
    if archive.is_file() and sha256(archive) == digest:
        return archive
    partial = archive.with_suffix('.part')
    requests = [Request(config['url'], headers={'Authorization': 'Bearer ' + config['token']})]
    if origin := os.environ.get('RENDER_EXTERNAL_URL'):
        requests.append(Request(f"{origin.rstrip('/')}/static/{ARCHIVE_NAME}"))
    for request in requests:
        try:
            with urlopen(request, timeout=120) as data, partial.open('wb') as target:
                copyfileobj(data, target, length=1024 * 1024)
            if sha256(partial) == digest:
                partial.replace(archive)
                return archive
        except URLError:
            continue
        finally:
            partial.unlink(missing_ok=True)
    raise ValueError('Không tìm thấy bản sao danh mục khớp mã kiểm tra.')


def unpack(archive, root):
    static = (root / 'app' / 'static').resolve()
    with ZipFile(archive) as bundle:
        entries = bundle.infolist()
        if len({entry.filename for entry in entries}) != len(entries):
            raise ValueError('Bản sao có tệp trùng.')
        content = bundle.read('catalogue.json')
        catalog = json.loads(content)
        if catalog['format'] != 1 or len(catalog['products']) < 2 or not re.fullmatch(r'[a-f0-9]{16}', catalog['version']):
            raise ValueError('Bản sao danh mục không hợp lệ.')
        media = []
        for entry in entries:
            if entry.filename == 'catalogue.json':
                continue
            relative = PurePosixPath(entry.filename)
            if (entry.is_dir() or relative.parts[:2] not in (('media', 'images'), ('media', 'uploads'))
                    or '..' in relative.parts or '\\' in entry.filename or ':' in entry.filename
                    or relative.suffix.lower() not in ('.jpg', '.jpeg', '.png', '.webp', '.avif', '.gif', '.svg')):
                raise ValueError(f'Ảnh nằm ngoài đường dẫn cho phép: {entry.filename}')
            target = (static / PurePosixPath(*relative.parts[1:])).resolve()
            if not target.is_relative_to(static):
                raise ValueError('Ảnh nằm ngoài thư mục giao diện.')
            media.append((entry, target))
        for entry, target in media:
            target.parent.mkdir(parents=True, exist_ok=True)
            with bundle.open(entry) as source, target.open('wb') as output:
                copyfileobj(source, output)
        snapshot = root / 'data' / 'render-catalog.json'
        snapshot.parent.mkdir(parents=True, exist_ok=True)
        snapshot.write_bytes(content)
    with archive.open('rb') as source, (static / ARCHIVE_NAME).open('wb') as target:
        copyfileobj(source, target)
    print(f'Đã chuẩn bị {len(catalog["products"])} sản phẩm và {len(media)} ảnh cho bản demo HTTPS.')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--archive', type=Path)
    parser.add_argument('--root', type=Path, default=ROOT)
    args = parser.parse_args()
    unpack(args.archive or cached_archive(args.root), args.root)
