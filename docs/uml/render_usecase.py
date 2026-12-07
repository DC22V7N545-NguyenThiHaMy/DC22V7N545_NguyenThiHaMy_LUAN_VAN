"""Render the use case diagrams of HYMA-UseCase.mdj to PNG (usecase/), in StarUML's black-and-white style, without StarUML.

Run from the repository root:  .venv\\Scripts\\python.exe docs/uml/render_usecase.py
Reads the views that build_usecase.py wrote (positions and sizes of the system box, actors and use cases, and which views
each relationship joins), so the pictures always match the .mdj. Lines are clipped at the shape borders as StarUML draws
them. Output is twice the diagram size, sharp enough for a printed thesis. Needs Playwright with Chrome (already used by
the project's browser checks) and Arial from Windows.
"""
import json
import math
from pathlib import Path
from xml.sax.saxutils import escape

from PIL import ImageFont
from playwright.sync_api import sync_playwright

HERE = Path(__file__).parent
SOURCE = HERE / 'HYMA-UseCase.mdj'
OUT = HERE / 'usecase'
FONT = ImageFont.truetype('C:/Windows/Fonts/arialbd.ttf', 13)
MARGIN = 24
SHADOW = '#e6e6e6'

def width_of(text):
    return FONT.getlength(text)

def wrap(text, limit):
    """Word wrap measured with Arial Bold 13, the font StarUML draws names in. Two lines are balanced (the split with the
    shorter longest line), so a name never ends on a lone short word such as "ý" or "tự"."""
    lines, current = [], ''
    for word in text.split():
        trial = f'{current} {word}'.strip()
        if current and width_of(trial) > limit:
            lines.append(current)
            current = word
        else:
            current = trial
    lines += [current] if current else []
    if len(lines) == 2:
        words = text.split()
        splits = [(' '.join(words[:i]), ' '.join(words[i:])) for i in range(1, len(words))]
        lines = list(min((s for s in splits if max(width_of(s[0]), width_of(s[1])) <= limit * 1.08) or splits,
                         key=lambda s: max(width_of(s[0]), width_of(s[1]))))
    return lines

def text_block(lines, cx, cy, line_height=15):
    first = cy - (len(lines) - 1) * line_height / 2 + 4.5
    return ''.join(f'<text x="{cx:.1f}" y="{first + i * line_height:.1f}" text-anchor="middle" font-weight="bold">{escape(line)}</text>'
                   for i, line in enumerate(lines))

def box(view):
    """The drawn area: for an actor that is the figure and the name under it, so lines and arrows stop below the name."""
    if view['_type'] == 'UMLActorView':
        lines = len(wrap(view['_name'], view['width'] + 14))
        return view['left'] - 10, view['top'], view['width'] + 20, 80 + lines * 15
    return view['left'], view['top'], view['width'], view['height']

def centre(view):
    x, y, w, h = box(view)
    return x + w / 2, y + h / 2

def clip(view, towards):
    """Where the straight line from the view's centre towards a point leaves the shape (ellipse for a use case, box otherwise)."""
    cx, cy = centre(view)
    dx, dy = towards[0] - cx, towards[1] - cy
    if not dx and not dy:
        return cx, cy
    _, _, w, h = box(view)
    if view['_type'] == 'UMLUseCaseView':
        t = 1 / math.sqrt((dx / (w / 2)) ** 2 + (dy / (h / 2)) ** 2)
    else:
        t = min((w / 2) / abs(dx) if dx else math.inf, (h / 2) / abs(dy) if dy else math.inf)
    return cx + dx * t, cy + dy * t

def actor(view):
    x, y, w = view['left'], view['top'], view['width']
    cx = x + w / 2
    name = wrap(view['_name'], w + 14)
    parts = [f'<circle cx="{cx}" cy="{y + 11}" r="10" fill="#ffffff" stroke="#000"/>',
             f'<path d="M{cx},{y + 21} V{y + 44} M{cx - 15},{y + 29} H{cx + 15} M{cx},{y + 44} L{cx - 12},{y + 64} M{cx},{y + 44} L{cx + 12},{y + 64}" fill="none" stroke="#000"/>']
    parts.append(text_block(name, cx, y + 80 + (len(name) - 1) * 7.5))
    return ''.join(parts), (x - 10, y, x + w + 10, y + 80 + len(name) * 15)

def use_case(view):
    x, y, w, h = box(view)
    cx, cy = centre(view)
    return (f'<ellipse cx="{cx + 4}" cy="{cy + 4}" rx="{w / 2}" ry="{h / 2}" fill="{SHADOW}"/>'
            f'<ellipse cx="{cx}" cy="{cy}" rx="{w / 2}" ry="{h / 2}" fill="#ffffff" stroke="#000"/>' + text_block(wrap(view['_name'], w * 0.72), cx, cy))

def edge_points(view, views):
    tail, head = views[view['tail']['$ref']], views[view['head']['$ref']]
    turns = [tuple(map(float, pair.split(':'))) for pair in view['points'].split(';')[1:-1]]
    return [clip(tail, turns[0] if turns else centre(head)), *turns,
            clip(head, turns[-1] if turns else centre(tail))]

def edge(view, views):
    points = edge_points(view, views)
    start, end = points[0], points[-1]
    kind = view['_type']
    if kind == 'UMLAssociationView':
        coords = ' '.join(f'{x:.1f},{y:.1f}' for x, y in points)
        return f'<polyline points="{coords}" fill="none" stroke="#000"/>'
    if kind == 'UMLGeneralizationView':
        return f'<line x1="{start[0]:.1f}" y1="{start[1]:.1f}" x2="{end[0]:.1f}" y2="{end[1]:.1f}" stroke="#000" marker-end="url(#triangle)"/>'
    # «include» / «extend»: dotted line, open arrow at the target, the stereotype on the middle of its own line with a white
    # halo, so where several lines fan out from one use case each label stays with its line.
    word = '«include»' if kind == 'UMLIncludeView' else '«extend»'
    mx, my = (start[0] + end[0]) / 2, (start[1] + end[1]) / 2
    return (f'<line x1="{start[0]:.1f}" y1="{start[1]:.1f}" x2="{end[0]:.1f}" y2="{end[1]:.1f}" stroke="#000" stroke-dasharray="4 3" marker-end="url(#open)"/>',
            f'<text class="stereotype" x="{mx:.1f}" y="{my + 4:.1f}" text-anchor="middle">{word}</text>')

problems = []

def crossings(view, views, diagram):
    """Use cases (other than its two ends) that a relationship line passes through, sampled along the line."""
    tail, head = views[view['tail']['$ref']], views[view['head']['$ref']]
    points = edge_points(view, views)
    hit = []
    for other in diagram['ownedViews']:
        if other['_type'] != 'UMLUseCaseView' or other is tail or other is head:
            continue
        cx, cy = centre(other)
        a, b = other['width'] / 2, other['height'] / 2
        if any(((start[0] + (end[0] - start[0]) * i / 200 - cx) / a) ** 2 + ((start[1] + (end[1] - start[1]) * i / 200 - cy) / b) ** 2 < 1
               for start, end in zip(points, points[1:]) for i in range(201)):
            hit.append(other['_name'])
    return hit

def render(diagram, names):
    views = {}
    for view in diagram['ownedViews']:
        model = view.get('model', {}).get('$ref')
        view['_name'] = names.get(model, '')
        views[view['_id']] = view
    shapes, lines, labels, extent = [], [], [], []
    for view in diagram['ownedViews']:
        kind = view['_type']
        if kind == 'UMLUseCaseSubjectView':
            x, y, w, h = box(view)
            shapes.insert(0, f'<rect x="{x + 5}" y="{y + 5}" width="{w}" height="{h}" fill="{SHADOW}"/><rect x="{x}" y="{y}" width="{w}" height="{h}" fill="#ffffff" stroke="#000"/>'
                             f'<text x="{x + w / 2}" y="{y + 20}" text-anchor="middle" font-weight="bold">{escape(view["_name"])}</text>')
            extent.append((x, y, x + w + 5, y + h + 5))
        elif kind == 'UMLUseCaseView':
            shapes.append(use_case(view))
            x, y, w, h = box(view)
            extent.append((x, y, x + w + 4, y + h + 4))
        elif kind == 'UMLActorView':
            drawn, bounds = actor(view)
            shapes.append(drawn)
            extent.append(bounds)
        elif kind.endswith('View') and 'tail' in view:
            drawn = edge(view, views)
            if isinstance(drawn, tuple):
                lines.append(drawn[0]); labels.append(drawn[1])
            else:
                lines.append(drawn)
            crossed = crossings(view, views, diagram)
            if crossed:
                problems.append(f"{diagram['name']}: {views[view['tail']['$ref']]['_name']} → {views[view['head']['$ref']]['_name']} cắt qua {', '.join(crossed)}")
    left = min(e[0] for e in extent) - MARGIN
    top = min(e[1] for e in extent) - MARGIN
    width = max(e[2] for e in extent) + MARGIN - left
    height = max(e[3] for e in extent) + MARGIN - top
    return (f'<svg xmlns="http://www.w3.org/2000/svg" width="{width:.0f}" height="{height:.0f}" viewBox="{left:.0f} {top:.0f} {width:.0f} {height:.0f}" '
            'font-family="Arial, Helvetica, sans-serif" font-size="13">'
            '<style>.stereotype{fill:#333;paint-order:stroke;stroke:#ffffff;stroke-width:6px;stroke-linejoin:round}</style>'
            '<defs><marker id="open" viewBox="0 0 12 12" refX="11" refY="6" markerWidth="11" markerHeight="11" orient="auto">'
            '<path d="M1,1 L11,6 L1,11" fill="none" stroke="#000" stroke-width="1.2"/></marker>'
            '<marker id="triangle" viewBox="0 0 14 14" refX="13" refY="7" markerWidth="15" markerHeight="15" orient="auto">'
            '<path d="M1,1 L13,7 L1,13 z" fill="#ffffff" stroke="#000" stroke-width="1.1"/></marker></defs>'
            f'<rect x="{left:.0f}" y="{top:.0f}" width="{width:.0f}" height="{height:.0f}" fill="#ffffff"/>'
            # Shapes first, then relationships, so lines meet the shape borders cleanly; actors are drawn last on top.
            + ''.join(shapes[:1]) + ''.join(lines) + ''.join(shapes[1:]) + ''.join(labels) + '</svg>'), (width, height)

def main():
    project = json.loads(SOURCE.read_text(encoding='utf-8'))
    names, diagrams = {}, []

    def walk(node):
        if isinstance(node, dict):
            if 'name' in node and '_id' in node:
                names[node['_id']] = node['name']
            if node.get('_type') == 'UMLUseCaseDiagram':
                diagrams.append(node)
            for value in node.values():
                walk(value)
        elif isinstance(node, list):
            for value in node:
                walk(value)
    walk(project)
    OUT.mkdir(exist_ok=True)
    with sync_playwright() as p:
        browser = p.chromium.launch(channel='chrome', headless=True)
        for diagram in diagrams:
            svg, (width, height) = render(diagram, names)
            page = browser.new_page(viewport={'width': int(width), 'height': int(height)}, device_scale_factor=2)
            page.set_content(f'<html><body style="margin:0">{svg}</body></html>')
            target = OUT / f"{diagram['name']}.png"
            page.locator('svg').screenshot(path=str(target))
            page.close()
            print(f'{target.name}: {int(width) * 2} × {int(height) * 2} px')
        browser.close()
    print('Đường nối cắt qua use case khác:', problems or 'không có')

if __name__ == '__main__':
    main()
