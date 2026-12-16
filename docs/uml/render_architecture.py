"""Render the diagrams of HYMA-Architecture.mdj to PNG (architecture/), in StarUML's black-and-white UML style.

Run from the repository root:  backend\\.venv\\Scripts\\python.exe docs/uml/render_architecture.py
Reads the views that build_architecture.py wrote. Node = 3D box, Component = box with the two-tab component icon, Artifact =
box with the folded-page icon, Dependency = dashed line with an open arrowhead, Communication path = solid line. Containers are
drawn first, then lines, then the parts inside, so a line ends cleanly on the border it points at. Twice the diagram size.
"""
import json
from pathlib import Path
from xml.sax.saxutils import escape

from PIL import ImageFont
from playwright.sync_api import sync_playwright

HERE = Path(__file__).parent
SOURCE = HERE / 'HYMA-Architecture.mdj'
OUT = HERE / 'architecture'
BOLD = ImageFont.truetype('C:/Windows/Fonts/arialbd.ttf', 13)
MARGIN, LINE_H, DEPTH = 20, 15, 10
SHADOW = '#e6e6e6'

def wrap(text, limit):
    lines, current = [], ''
    for word in text.split():
        trial = f'{current} {word}'.strip()
        if current and BOLD.getlength(trial) > limit:
            lines.append(current)
            current = word
        else:
            current = trial
    return lines + ([current] if current else [])

def text_lines(lines, cx, first_baseline):
    return ''.join(f'<text x="{cx:.1f}" y="{first_baseline + i * LINE_H:.1f}" text-anchor="middle" font-weight="bold">{escape(line)}</text>'
                   for i, line in enumerate(lines))

def shape(view, name, container):
    x, y, w, h = view['left'], view['top'], view['width'], view['height']
    kind = view['_type']
    if kind == 'UMLNodeView':
        d = DEPTH
        lines = wrap(name, w - 44)
        return (f'<rect x="{x + 4}" y="{y + d + 4}" width="{w - d}" height="{h - d}" fill="{SHADOW}"/>'
                f'<polygon points="{x},{y + d} {x + d},{y} {x + w},{y} {x + w - d},{y + d}" fill="#fff" stroke="#000"/>'
                f'<polygon points="{x + w - d},{y + d} {x + w},{y} {x + w},{y + h - d} {x + w - d},{y + h}" fill="#fff" stroke="#000"/>'
                f'<rect x="{x}" y="{y + d}" width="{w - d}" height="{h - d}" fill="#fff" stroke="#000"/>'
                + text_lines(lines, x + (w - d) / 2, y + d + 18))
    if container:
        lines, first, centre = wrap(name, w - 60), y + 19, x + w / 2
    else:
        # Text block shifted left of centre so it keeps clear of the icon in the top-right corner (same width as the builder uses).
        lines = wrap(name, w - 46)
        first, centre = y + h / 2 - (len(lines) - 1) * LINE_H / 2 + 4.5, x + (w - 20) / 2
    body = f'<rect x="{x + 4}" y="{y + 4}" width="{w}" height="{h}" fill="{SHADOW}"/><rect x="{x}" y="{y}" width="{w}" height="{h}" fill="#fff" stroke="#000"/>'
    if kind == 'UMLComponentView':
        ix, iy = x + w - 20, y + 6
        icon = (f'<rect x="{ix}" y="{iy}" width="13" height="16" fill="#fff" stroke="#000"/>'
                f'<rect x="{ix - 4}" y="{iy + 3}" width="8" height="4" fill="#fff" stroke="#000"/>'
                f'<rect x="{ix - 4}" y="{iy + 9}" width="8" height="4" fill="#fff" stroke="#000"/>')
    else:  # artifact: page with a folded corner
        ix, iy = x + w - 19, y + 6
        icon = (f'<path d="M{ix},{iy} H{ix + 8} L{ix + 12},{iy + 4} V{iy + 16} H{ix} Z" fill="#fff" stroke="#000"/>'
                f'<path d="M{ix + 8},{iy} V{iy + 4} H{ix + 12}" fill="none" stroke="#000"/>')
    return body + icon + text_lines(lines, centre, first)

def edge(view, name):
    points = [tuple(float(v) for v in p.split(':')) for p in view['points'].split(';')]
    path = 'M' + ' L'.join(f'{x},{y}' for x, y in points)
    if view['_type'] == 'UMLDependencyView':
        drawn = f'<path d="{path}" fill="none" stroke="#000" stroke-dasharray="5 3" marker-end="url(#open)"/>'
    else:
        drawn = f'<path d="{path}" fill="none" stroke="#000"/>'
    label = ''
    if name:
        item = next(sub for sub in view['subViews'] if sub['_id'] == view['nameLabel']['$ref'])
        cx, base = item['left'] + item['width'] / 2, item['top'] + 11
        label = f'<text class="label" x="{cx:.1f}" y="{base:.1f}" text-anchor="middle">{escape(name)}</text>'
    return drawn, label, points

def render(diagram, names):
    by_id = {view['_id']: view for view in diagram['ownedViews']}

    def depth(view):
        level = 0
        while view.get('containerView'):
            view = by_id[view['containerView']['$ref']]
            level += 1
        return level
    boxes = [v for v in diagram['ownedViews'] if 'points' not in v]
    containers = {v['containerView']['$ref'] for v in boxes if v.get('containerView')}
    lines, labels, extent = [], [], []
    for view in diagram['ownedViews']:
        if 'points' in view:
            drawn, label, points = edge(view, names.get(view['model']['$ref'], ''))
            lines.append(drawn)
            labels.append(label)
            extent += [(x, y, x, y) for x, y in points]
            if label:
                item = next(sub for sub in view['subViews'] if sub['_id'] == view['nameLabel']['$ref'])
                extent.append((item['left'] - 4, item['top'], item['left'] + item['width'] + 4, item['top'] + 16))
    back = [shape(v, names.get(v['model']['$ref'], ''), True) for v in sorted((v for v in boxes if v['_id'] in containers), key=depth)]
    front = [shape(v, names.get(v['model']['$ref'], ''), False) for v in boxes if v['_id'] not in containers]
    extent += [(v['left'], v['top'], v['left'] + v['width'] + 4, v['top'] + v['height'] + 4) for v in boxes]
    left = min(e[0] for e in extent) - MARGIN
    top = min(e[1] for e in extent) - MARGIN
    width = max(e[2] for e in extent) + MARGIN - left
    height = max(e[3] for e in extent) + MARGIN - top
    return (f'<svg xmlns="http://www.w3.org/2000/svg" width="{width:.0f}" height="{height:.0f}" viewBox="{left:.0f} {top:.0f} {width:.0f} {height:.0f}" '
            'font-family="Arial, Helvetica, sans-serif" font-size="13">'
            '<style>.label{paint-order:stroke;stroke:#fff;stroke-width:5px;stroke-linejoin:round}</style>'
            '<defs><marker id="open" viewBox="0 0 12 12" refX="11" refY="6" markerWidth="11" markerHeight="11" markerUnits="userSpaceOnUse" orient="auto">'
            '<path d="M1,1 L11,6 L1,11" fill="none" stroke="#000" stroke-width="1.2"/></marker></defs>'
            f'<rect x="{left:.0f}" y="{top:.0f}" width="{width:.0f}" height="{height:.0f}" fill="#fff"/>'
            + ''.join(back) + ''.join(lines) + ''.join(front) + ''.join(labels) + '</svg>'), (width, height)

def main():
    project = json.loads(SOURCE.read_text(encoding='utf-8'))
    names, diagrams = {}, []

    def walk(item):
        if isinstance(item, dict):
            if 'name' in item and '_id' in item:
                names[item['_id']] = item['name']
            if item.get('_type') in ('UMLComponentDiagram', 'UMLDeploymentDiagram'):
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
            svg, (width, height) = render(diagram, names)
            page = browser.new_page(viewport={'width': int(width) + 1, 'height': int(height) + 1}, device_scale_factor=2)
            page.set_content(f'<html><body style="margin:0">{svg}</body></html>')
            target = OUT / f"{diagram['name']}.png"
            page.locator('svg').screenshot(path=str(target))
            page.close()
            fitted = 13 * min(1, 586 / width, 794 / height) * 0.75
            print(f'{target.name}: {int(width) * 2} × {int(height) * 2} px, chữ ≈ {fitted:.1f} pt khi chèn vào báo cáo')
        browser.close()

if __name__ == '__main__':
    main()
