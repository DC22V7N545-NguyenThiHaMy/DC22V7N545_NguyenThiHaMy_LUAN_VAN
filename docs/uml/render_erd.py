"""Render the ER diagram of HYMA-ERD.mdj to PNG (erd/), drawn the way StarUML's ERD extension draws it.

Run from the repository root:  .venv\\Scripts\\python.exe docs/uml/render_erd.py
Entity = box with the name in bold, a rule under it and a key column (PK, FK, N, U) split from the column names by a vertical
rule. Relationship = line ending in crow's foot marks: '1' two bars, '0..1' circle and bar, '1..*' bar and crow's foot,
'0..*' circle and crow's foot; dashed when non-identifying, solid when identifying. Twice the diagram size.
"""
import json
import math
from pathlib import Path
from xml.sax.saxutils import escape

from PIL import ImageFont
from playwright.sync_api import sync_playwright

HERE = Path(__file__).parent
SOURCE = HERE / 'HYMA-ERD.mdj'
OUT = HERE / 'erd'
FONT = ImageFont.truetype('C:/Windows/Fonts/arial.ttf', 13)
MARGIN, PAD, ROW, HEAD = 20, 5, 15, 23
SHADOW = '#e6e6e6'

def entity(view, model):
    x, y, w, h = view['left'], view['top'], view['width'], view['height']
    columns = model['columns']
    keys = [','.join(k for k, on in (('PK', c['primaryKey']), ('FK', c['foreignKey']),
                                     ('N', not c['primaryKey'] and c['nullable']), ('U', not c['primaryKey'] and c['unique'])) if on) for c in columns]
    key_w = max(FONT.getlength(k) for k in keys)
    split = x + PAD + key_w + PAD
    parts = [f'<rect x="{x + 5}" y="{y + 5}" width="{w}" height="{h}" fill="{SHADOW}"/>',
             f'<rect x="{x}" y="{y}" width="{w}" height="{h}" fill="#fff" stroke="#000"/>',
             f'<text x="{x + w / 2:.1f}" y="{y + PAD + 11}" text-anchor="middle" font-weight="bold">{escape(model["name"])}</text>',
             f'<line x1="{x}" y1="{y + HEAD}" x2="{x + w}" y2="{y + HEAD}" stroke="#000"/>',
             f'<line x1="{split:.1f}" y1="{y + HEAD}" x2="{split:.1f}" y2="{y + h}" stroke="#000"/>']
    for i, (key, column) in enumerate(zip(keys, columns)):
        base = y + HEAD + PAD + i * ROW + 11
        parts.append(f'<text x="{x + PAD}" y="{base}">{key}</text><text x="{split + PAD:.1f}" y="{base}">{escape(column["name"])}</text>')
    return ''.join(parts)

def mark(point, toward, cardinality):
    """Crow's foot mark at `point` (on the entity border); `toward` is the next point along the line, away from the entity."""
    (px, py), (qx, qy) = point, toward
    length = math.hypot(qx - px, qy - py) or 1
    ux, uy = (qx - px) / length, (qy - py) / length       # along the line, away from the entity
    vx, vy = -uy, ux                                       # across the line
    at = lambda d, s=0: (px + ux * d + vx * s, py + uy * d + vy * s)
    bar = lambda d: '<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="#000"/>' % (*at(d, -6), *at(d, 6))
    circle = lambda d: '<circle cx="%.1f" cy="%.1f" r="4" fill="#fff" stroke="#000"/>' % at(d)
    crow = ('<path d="M%.1f,%.1f L%.1f,%.1f L%.1f,%.1f" fill="none" stroke="#000"/>' % (*at(0, -7), *at(12), *at(0, 7))
            + '<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="#000"/>' % (*at(0), *at(12)))
    return {'1': bar(7) + bar(12), '0..1': bar(7) + circle(17), '1..*': crow + bar(16), '0..*': crow + circle(17)}[cardinality]

def relationship(view, model):
    points = [tuple(float(v) for v in p.split(':')) for p in view['points'].split(';')]
    dash = '' if model.get('identifying') else ' stroke-dasharray="5 3"'
    path = 'M' + ' L'.join(f'{x},{y}' for x, y in points)
    return (f'<path d="{path}" fill="none" stroke="#000"{dash}/>'
            + mark(points[0], points[1], model['end1']['cardinality']) + mark(points[-1], points[-2], model['end2']['cardinality'])), points

def render(diagram, models):
    shapes, lines, extent = [], [], []
    for view in diagram['ownedViews']:
        model = models[view['model']['$ref']]
        if view['_type'] == 'ERDEntityView':
            shapes.append(entity(view, model))
            extent.append((view['left'], view['top'], view['left'] + view['width'] + 5, view['top'] + view['height'] + 5))
        elif view['_type'] == 'ERDRelationshipView':
            drawn, points = relationship(view, model)
            lines.append(drawn)
            extent += [(x - 8, y - 8, x + 8, y + 8) for x, y in points]
    left = min(e[0] for e in extent) - MARGIN
    top = min(e[1] for e in extent) - MARGIN
    width = max(e[2] for e in extent) + MARGIN - left
    height = max(e[3] for e in extent) + MARGIN - top
    return (f'<svg xmlns="http://www.w3.org/2000/svg" width="{width:.0f}" height="{height:.0f}" viewBox="{left:.0f} {top:.0f} {width:.0f} {height:.0f}" '
            'font-family="Arial, Helvetica, sans-serif" font-size="13">'
            f'<rect x="{left:.0f}" y="{top:.0f}" width="{width:.0f}" height="{height:.0f}" fill="#fff"/>'
            + ''.join(lines) + ''.join(shapes) + '</svg>'), (width, height)

def main():
    project = json.loads(SOURCE.read_text(encoding='utf-8'))
    models, diagrams = {}, []

    def walk(item):
        if isinstance(item, dict):
            if '_id' in item:
                models[item['_id']] = item
            if item.get('_type') == 'ERDDiagram':
                diagrams.append(item)
            for value in item.values():
                walk(value)
        elif isinstance(item, list):
            for value in item:
                walk(value)
    walk(project)
    OUT.mkdir(exist_ok=True)
    with sync_playwright() as p:
        browser = p.chromium.launch(channel='chrome', headless=True)
        for diagram in diagrams:
            svg, (width, height) = render(diagram, models)
            page = browser.new_page(viewport={'width': int(width) + 1, 'height': int(height) + 1}, device_scale_factor=2)
            page.set_content(f'<html><body style="margin:0">{svg}</body></html>')
            target = OUT / f"{diagram['name']}.png"
            page.locator('svg').screenshot(path=str(target))
            page.close()
            portrait = 13 * min(1, 586 / width, 831 / height) * 0.75  # figure may fill 15.5 × 22 cm of the page
            print(f'{target.name}: {int(width) * 2} × {int(height) * 2} px, chữ ≈ {portrait:.1f} pt khi chèn vào báo cáo')
        browser.close()

if __name__ == '__main__':
    main()
