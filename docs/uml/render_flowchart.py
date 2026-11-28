"""Render the flowcharts of HYMA-Flowchart.mdj to PNG (flowchart/), drawn the way StarUML's Flowchart extension draws them.

Run from the repository root:  .venv\\Scripts\\python.exe docs/uml/render_flowchart.py
Reads the views that build_flowchart.py wrote (shape, position, size, text, flow waypoints and labels), so the pictures always
match the .mdj. Shapes copy StarUML's drawing code: Terminator is a rounded box with radius min(w, h)/2, Decision a diamond,
Database a cylinder whose ellipse height is h/8, Flow a rounded rectilinear line with a solid arrowhead. Black and white,
Arial 13, twice the diagram size. Needs Playwright with Chrome and Arial from Windows, like render_usecase.py.
"""
import json
from pathlib import Path
from xml.sax.saxutils import escape

from PIL import ImageFont
from playwright.sync_api import sync_playwright

HERE = Path(__file__).parent
SOURCE = HERE / 'HYMA-Flowchart.mdj'
OUT = HERE / 'flowchart'
FONT = ImageFont.truetype('C:/Windows/Fonts/arial.ttf', 13)
MARGIN, LINE_H, RADIUS = 20, 15, 6
SHADOW = '#e6e6e6'

def wrap(text, limit):
    lines, current = [], ''
    for word in text.split():
        trial = f'{current} {word}'.strip()
        if current and FONT.getlength(trial) > limit:
            lines.append(current)
            current = word
        else:
            current = trial
    return lines + ([current] if current else [])

def text_block(lines, cx, cy):
    first = cy - (len(lines) - 1) * LINE_H / 2 + 4.5
    return ''.join(f'<text x="{cx:.1f}" y="{first + i * LINE_H:.1f}" text-anchor="middle">{escape(line)}</text>' for i, line in enumerate(lines))

def node(view, name):
    x, y, w, h = view['left'], view['top'], view['width'], view['height']
    cx, cy = x + w / 2, y + h / 2
    kind = view['_type']
    if kind == 'FCDecisionView':
        lines = wrap(name, w / 2)
        diamond = lambda dx: f'{x + dx},{cy + dx} {cx + dx},{y + dx} {x + w + dx},{cy + dx} {cx + dx},{y + h + dx}'
        return f'<polygon points="{diamond(4)}" fill="{SHADOW}"/><polygon points="{diamond(0)}" fill="#fff" stroke="#000"/>' + text_block(lines, cx, cy)
    lines = wrap(name, w - 20)
    if kind == 'FCTerminatorView':
        r = min(w, h) / 2
        shape = lambda d: f'<rect x="{x + d}" y="{y + d}" width="{w}" height="{h}" rx="{r}" ry="{r}" '
        return shape(4) + f'fill="{SHADOW}"/>' + shape(0) + 'fill="#fff" stroke="#000"/>' + text_block(lines, cx, cy)
    if kind == 'FCDatabaseView':
        g = h // 8
        k = 0.5522848
        ox, oy = w / 2 * k, g * k
        def body(d):
            x1, y1, x2, y2 = x + d, y + d, x + w + d, y + h + d
            return (f'M{x1},{y1 + g} C{x1},{y1 + g - oy} {cx + d - ox},{y1} {cx + d},{y1} C{cx + d + ox},{y1} {x2},{y1 + g - oy} {x2},{y1 + g} '
                    f'L{x2},{y2 - g} C{x2},{y2 - g + oy} {cx + d + ox},{y2} {cx + d},{y2} C{cx + d - ox},{y2} {x1},{y2 - g + oy} {x1},{y2 - g} Z')
        rim = f'M{x},{y + g} C{x},{y + g + oy} {cx - ox},{y + 2 * g} {cx},{y + 2 * g} C{cx + ox},{y + 2 * g} {x + w},{y + g + oy} {x + w},{y + g}'
        return (f'<path d="{body(4)}" fill="{SHADOW}"/><path d="{body(0)}" fill="#fff" stroke="#000"/><path d="{rim}" fill="none" stroke="#000"/>'
                + text_block(lines, cx, cy + g / 2))
    return (f'<rect x="{x + 4}" y="{y + 4}" width="{w}" height="{h}" fill="{SHADOW}"/>'
            f'<rect x="{x}" y="{y}" width="{w}" height="{h}" fill="#fff" stroke="#000"/>' + text_block(lines, cx, cy))

def polyline(points):
    """Rounded rectilinear path (StarUML's lineStyle 2) ending a little short of the head so the arrowhead tip touches the border."""
    d = f'M{points[0][0]},{points[0][1]}'
    for i in range(1, len(points) - 1):
        (ax, ay), (bx, by), (cx, cy) = points[i - 1], points[i], points[i + 1]
        r1 = min(RADIUS, abs(bx - ax) / 2 + abs(by - ay) / 2)
        r2 = min(RADIUS, abs(cx - bx) / 2 + abs(cy - by) / 2)
        r = min(r1, r2)
        ux, uy = (bx - ax) / (abs(bx - ax) + abs(by - ay) or 1), (by - ay) / (abs(bx - ax) + abs(by - ay) or 1)
        vx, vy = (cx - bx) / (abs(cx - bx) + abs(cy - by) or 1), (cy - by) / (abs(cx - bx) + abs(cy - by) or 1)
        d += f' L{bx - ux * r},{by - uy * r} Q{bx},{by} {bx + vx * r},{by + vy * r}'
    d += f' L{points[-1][0]},{points[-1][1]}'
    return d

def edge(view, name):
    points = [tuple(float(v) for v in p.split(':')) for p in view['points'].split(';')]
    dash = ' stroke-dasharray="4 3"' if view.get('lineMode') == 'dot' else ''
    drawn = f'<path d="{polyline(points)}" fill="none" stroke="#000"{dash} marker-end="url(#arrow)"/>'
    label = ''
    if name:
        (x0, y0), (x1, y1) = points[0], points[1]
        width = FONT.getlength(name)
        if len(points) == 4 and abs(y1 - y0) < 1 and abs(points[2][0] - x1) < 1 and width > 60:
            # A long label on a lane (a loop back): beside the lane's vertical run, on the outer side.
            outer = 1 if x1 > x0 else -1
            ly = (points[1][1] + points[2][1]) / 2 + 4
            anchor = 'start' if outer > 0 else 'end'
            label = f'<text class="label" x="{x1 + outer * 6:.1f}" y="{ly:.1f}" text-anchor="{anchor}">{escape(name)}</text>'
        elif abs(y1 - y0) < 1:  # leaves sideways: label above the line, next to the shape it leaves
            step = 1 if x1 > x0 else -1
            lx = x0 + step * (width / 2 + 8)
            label = f'<text class="label" x="{lx:.1f}" y="{y0 - 6:.1f}" text-anchor="middle">{escape(name)}</text>'
        else:  # leaves downwards or upwards: label right of the line, just past the shape
            step = 1 if y1 > y0 else -1
            label = f'<text class="label" x="{x0 + 6:.1f}" y="{y0 + step * 14 + (0 if step > 0 else 4):.1f}">{escape(name)}</text>'
    return drawn, label, points

def render(diagram, names):
    shapes, lines, labels, extent = [], [], [], []
    for view in diagram['ownedViews']:
        name = names.get(view.get('model', {}).get('$ref'), '')
        if view['_type'] == 'FCFlowView':
            drawn, label, points = edge(view, name)
            lines.append(drawn)
            labels.append(label)
            extent += [(x - 2, y - 2, x + 2, y + 2) for x, y in points]
            if label:
                for x, y in points[:2]:
                    extent.append((x - FONT.getlength(name) - 12, y - 20, x + FONT.getlength(name) + 12, y + 20))
        else:
            shapes.append(node(view, name))
            extent.append((view['left'], view['top'], view['left'] + view['width'] + 4, view['top'] + view['height'] + 4))
    left = min(e[0] for e in extent) - MARGIN
    top = min(e[1] for e in extent) - MARGIN
    width = max(e[2] for e in extent) + MARGIN - left
    height = max(e[3] for e in extent) + MARGIN - top
    return (f'<svg xmlns="http://www.w3.org/2000/svg" width="{width:.0f}" height="{height:.0f}" viewBox="{left:.0f} {top:.0f} {width:.0f} {height:.0f}" '
            'font-family="Arial, Helvetica, sans-serif" font-size="13">'
            '<style>.label{paint-order:stroke;stroke:#fff;stroke-width:5px;stroke-linejoin:round}</style>'
            '<defs><marker id="arrow" viewBox="0 0 12 10" refX="12" refY="5" markerWidth="12" markerHeight="10" markerUnits="userSpaceOnUse" orient="auto">'
            '<path d="M0,0 L12,5 L0,10 z" fill="#000"/></marker></defs>'
            f'<rect x="{left:.0f}" y="{top:.0f}" width="{width:.0f}" height="{height:.0f}" fill="#fff"/>'
            + ''.join(lines) + ''.join(shapes) + ''.join(labels) + '</svg>'), (width, height)

def main():
    project = json.loads(SOURCE.read_text(encoding='utf-8'))
    names, diagrams = {}, []

    def walk(item):
        if isinstance(item, dict):
            if 'name' in item and '_id' in item:
                names[item['_id']] = item['name']
            if item.get('_type') == 'FCFlowchartDiagram':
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
            # Font size once the figure is fitted into the report's text area (15.5 cm × 21 cm at 96 px per inch).
            fitted = 13 * min(1, 586 / width, 794 / height) * 0.75
            print(f'{target.name}: {int(width) * 2} × {int(height) * 2} px, chữ ≈ {fitted:.1f} pt khi chèn vào báo cáo')
        browser.close()

if __name__ == '__main__':
    main()
