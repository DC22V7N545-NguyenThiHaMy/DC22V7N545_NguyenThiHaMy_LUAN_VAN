"""Repeat the shop-preset time split from a verified dump, without connecting to PostgreSQL."""
import argparse
import hashlib
import json
import os
import re
import subprocess
import sys
from datetime import datetime
from pathlib import Path
from types import SimpleNamespace

ROOT = Path(__file__).resolve().parents[1]
CUTS = (0.70, 0.80, 0.90)
TABLES = ('alembic_version', 'categories', 'products', 'product_embeddings', 'users', 'interactions', 'settings')
ESCAPES = {'b': '\b', 'f': '\f', 'n': '\n', 'r': '\r', 't': '\t', 'v': '\v', '\\': '\\'}
COPY_HEADER = re.compile(r'COPY public\.([a-z_]+) \(([^)]+)\) FROM stdin;')


def unescape(value):
    if value == r'\N':
        return None

    def decode(match):
        token = match[1]
        if token[0] in '01234567':
            return chr(int(token, 8))
        if token.startswith('x') and len(token) > 1:
            return chr(int(token[1:], 16))
        return ESCAPES.get(token, token)

    return re.sub(r'\\([0-7]{1,3}|x[0-9a-fA-F]{1,2}|.)', decode, value)


def read_dump(dump, pg_restore):
    # Export plain COPY blocks to stdout. No --dbname, credentials, or SQL execution.
    command = [pg_restore, '--file=-', '--data-only', '--schema=public', '--no-owner', '--no-privileges',
               *(f'--table={table}' for table in TABLES), str(dump)]
    env = {key: value for key, value in os.environ.items() if not key.upper().startswith('PG')}
    result = subprocess.run(command, env=env, capture_output=True, check=True, encoding='utf-8')
    tables = {}
    table = None
    columns = []
    for line in result.stdout.split('\n'):
        if table is not None:
            if line == r'\.':
                table = None
                continue
            fields = line.split('\t')
            if len(fields) != len(columns):
                raise ValueError('Khối COPY có số cột không khớp.')
            tables[table].append(dict(zip(columns, map(unescape, fields))))
        elif (header := COPY_HEADER.fullmatch(line)):
            table, column_list = header.groups()
            columns = column_list.split(', ')
            if table not in TABLES or table in tables:
                raise ValueError('Tệp sao lưu có khối COPY không đúng danh sách.')
            tables[table] = []
    if table is not None or set(tables) != set(TABLES):
        raise ValueError('Tệp sao lưu thiếu bảng để đối chiếu.')
    return tables


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--dump', required=True, type=Path)
    parser.add_argument('--sha256', required=True, help='SHA-256 đã kiểm chứng của tệp dump.')
    parser.add_argument('--pg-restore', default='pg_restore')
    parser.add_argument('--output', required=True, type=Path, help='Tệp JSON mới.')
    args = parser.parse_args()
    if args.output.exists():
        parser.error('Tệp kết quả đã tồn tại.')
    dump_hash = hashlib.sha256(args.dump.read_bytes()).hexdigest()
    if dump_hash != args.sha256.lower():
        parser.error('SHA-256 không khớp với bản sao lưu đã kiểm chứng.')
    tables = read_dump(args.dump, args.pg_restore)

    sys.path.insert(0, str(ROOT))
    os.environ.update(DATABASE_URL='sqlite:///:memory:', CLIP_MODEL='openai/clip-vit-base-patch32', CLIP_WARMUP='false',
                      HF_HUB_OFFLINE='1', TRANSFORMERS_OFFLINE='1')
    from app.ai import evaluation
    from app.ai.content_recommender import fused_embeddings
    from app.ai.model_config import PRESETS, get_config

    categories = {int(r['id']): SimpleNamespace(name=r['name']) for r in tables['categories']}
    products = sorted(
        [SimpleNamespace(**{**r, 'id': int(r['id']), 'price': int(r['price']), 'category': categories[int(r['category_id'])]})
         for r in tables['products'] if r['active'] == 't'], key=lambda product: product.id)
    ids = [p.id for p in products]
    valid = set(ids)
    metas = [SimpleNamespace(**{**r, 'product_id': int(r['product_id'])})
             for r in tables['product_embeddings'] if int(r['product_id']) in valid]
    admins = {int(u['id']) for u in tables.pop('users') if u['role'] == 'admin'}
    rows = sorted([
        SimpleNamespace(id=int(r['id']), user_id=int(r['user_id']), product_id=int(r['product_id']),
                        interaction_type=r['interaction_type'], interaction_weight=float(r['interaction_weight']),
                        created_at=datetime.fromisoformat(r['created_at']), simulated=r['simulated'] == 't')
        for r in tables['interactions'] if int(r['user_id']) not in admins], key=lambda r: (r.created_at, r.id))
    snapshot_settings = {r['key']: r['value'] for r in tables['settings'] if r['key'] in ('model_config', 'alpha')}
    config, alpha, k = PRESETS['shop'], 0.75, 10
    stored_config = get_config(SimpleNamespace(get=lambda model, key: SimpleNamespace(value=snapshot_settings[key])))
    if float(snapshot_settings['alpha']) != alpha or stored_config != config:
        raise ValueError('Cấu hình trong bản sao không khớp preset cửa hàng đã cố định.')
    vectors = fused_embeddings(SimpleNamespace(scalars=lambda statement: metas), products, config['image_weight'])
    if not ids or len(vectors) != len(ids):
        raise ValueError('Cần bộ vector CLIP khớp toàn bộ sản phẩm đang bán của bản sao.')

    runs = [evaluation.global_split_check(rows, ids, products, vectors, config, alpha, k, quantile=cut) for cut in CUTS]
    if any(run is None for run in runs):
        raise ValueError('Có mốc không đủ 3 người dùng hợp lệ. Cần báo cáo riêng trước khi diễn giải.')
    vector_hash = hashlib.sha256()
    for pid in ids:
        vector_hash.update(vectors[pid].astype('<f4').tobytes())
    reference = json.loads((ROOT / 'artifacts/evaluation-2026-12-07-global-rp3beta.json').read_text(encoding='utf-8'))
    prev = reference['global_split']
    latest = runs[-1]
    same_input = (reference['snapshot']['backup_sha256'] == dump_hash
                  and reference['snapshot']['vectors_sha256'] == vector_hash.hexdigest())
    if same_input:
        if any(latest[key] != prev[key] for key in ('cutoff', 'users', 'train_interactions', 'k')):
            raise ValueError('Mốc 90% không khớp bản kiểm chứng trước.')
        if any(abs(latest['methods'][method][metric] - value) > 1e-10
               for method, metrics in prev['methods'].items() for metric, value in metrics.items()):
            raise ValueError('Kết quả mốc 90% không khớp với cùng dữ liệu trước đó.')
    report = {
        'protocol': 'Ba phân vị đã định trước trên cùng một bản sao, dùng cùng catalog và cấu hình. Các mốc có thể dùng trùng người kiểm thử.',
        'snapshot': {'revision': tables['alembic_version'][0]['version_num'], 'backup_sha256': dump_hash,
                     'catalog': len(ids), 'interactions': len(rows), 'simulated': sum(row.simulated for row in rows),
                     'clip_vectors': len(vectors), 'vectors_sha256': vector_hash.hexdigest()},
        'evaluation_source_sha256': hashlib.sha256(Path(evaluation.__file__).read_bytes()).hexdigest(),
        'config': config, 'alpha': alpha, 'k': k, 'cutoff_quantiles': list(CUTS), 'matched_previous_90pct': same_input, 'runs': runs,
    }
    with args.output.open('x', encoding='utf-8', newline='\n') as file:
        json.dump(report, file, ensure_ascii=False, indent=2, allow_nan=False)
        file.write('\n')
    for run in runs:
        print(run['cutoff'], run['users'], {name: round(run['methods'][name]['ndcg_at_k'], 5) for name in ('hybrid', 'rp3beta', 'popular')})


if __name__ == '__main__':
    main()
