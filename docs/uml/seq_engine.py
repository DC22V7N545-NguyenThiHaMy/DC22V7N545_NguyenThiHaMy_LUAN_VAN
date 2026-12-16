"""Write StarUML 7 sequence diagrams (.mdj) and have StarUML itself draw them as SVG.

Used by build_sequence.py (one diagram per feature) and build_flows.py (several features per diagram). A diagram is data:
lifeline keys and steps. A step is a message (source, target, kind, text) or a combined fragment made with alt(), opt(),
loop() or section(). Message kinds: '>' synchronous call, '<' reply (dashed), '~' asynchronous (open arrow), '@' call to
itself (the target is ignored).

StarUML recomputes most geometry when it opens or exports a file (message ends, activation left, label positions from
alpha/distance), so this module only decides what StarUML keeps: the y of every message, activation heights, lifeline
and fragment boxes, and the alpha/distance that put each label where it is wanted (label_polar, as in build_usecase.py).
"""
import base64
import json
import os
import shutil
import subprocess
import tempfile
from pathlib import Path

from PIL import ImageFont

from build_usecase import label_polar

STARUML = Path(r'C:\Program Files\StarUML\StarUML.exe')

# StarUML measures labels in Arial 13 px; Pillow with the same font is within about 1 % of it.
_REGULAR = ImageFont.truetype('arial.ttf', 13)
_BOLD = ImageFont.truetype('arialbd.ttf', 13)

def text_width(text, bold=False):
    return (_BOLD if bold else _REGULAR).getlength(text)

# Lifelines used across diagrams (short key -> name), so every diagram names things the same way.
P = {
    'kv': 'Khách vãng lai', 'kh': 'Khách hàng', 'qt': 'Quản trị viên', 'scr': 'Script thí nghiệm',
    'ui': 'Giao diện React', 'br': 'Trình duyệt (localStorage)', 'gl': 'WebGL (three.js)', 'api': 'FastAPI (routes)',
    'mig': 'Alembic migrations', 'auth': 'Dịch vụ xác thực', 'com': 'Dịch vụ thương mại', 'pts': 'Dịch vụ điểm thưởng',
    'ret': 'Dịch vụ đổi trả', 'war': 'Dịch vụ bảo hành', 'inv': 'Dịch vụ kho', 'ast': 'Dịch vụ trợ lý', 'job': 'Tác vụ nền',
    'exp': 'Dịch vụ A/B', 'sem': 'Tìm kiếm ngữ nghĩa', 'rec': 'Bộ gợi ý Hybrid', 'cf': 'Mô hình hành vi (CF/ALS/EASE/RP3β)',
    'eval': 'Đánh giá mô hình', 'clip': 'Bộ mã hóa CLIP', 'ana': 'Thống kê', 'xlsx': 'Bộ ghi Excel', 'db': 'CSDL PostgreSQL',
    'npz': 'Kho embedding .npz', 'amz': 'Dữ liệu Amazon Fashion', 'mail': 'Dịch vụ email (SMTP)', 'oauth': 'Google / Facebook OAuth',
    'payos': 'payOS', 'bank': 'Ngân hàng (VietQR)', 'llm': 'Dịch vụ LLM (NVIDIA)',
}
ACTORS = {'kv', 'kh', 'qt'}  # drawn as a stick figure

# --- steps ----------------------------------------------------------------------------------------------------------

def alt(*operands):
    """alt(('điều kiện', [bước, ...]), ('điều kiện khác', [...]))"""
    return ('alt', [(guard, list(steps)) for guard, steps in operands], '')

def opt(guard, *steps):
    return ('opt', [(guard, list(steps))], '')

def loop(guard, *steps):
    return ('loop', [(guard, list(steps))], '')

def section(name, steps):
    """One feature inside a flow diagram: a 'seq' fragment that carries the feature's name."""
    return ('seq', [('', list(steps))], name)

def is_message(step):
    return len(step) == 4

def messages_of(steps):
    for step in steps:
        if is_message(step):
            yield step
        else:
            for _, sub in step[1]:
                yield from messages_of(sub)

# --- layout ---------------------------------------------------------------------------------------------------------

FRAME = 8            # the diagram frame (sd …) starts here
LIFE_TOP = 48        # top of the lifeline heads, under the frame's tab
HEAD = 40            # lifeline head height
ACTOR_HEAD = 70      # an actor's head: figure and name
FIRST = LIFE_TOP + ACTOR_HEAD + 40
ROW = 44             # one message to the next
SELF_EXTRA = 8       # a call to itself needs a little more (its loop is 20 px high)
HEADER = 23          # a fragment's operator tab: 5 + 13 + 5
GUARD_ROOM = 50      # operand top to its first message when the operand shows a guard
PLAIN_ROOM = 30      # ... and when it does not
MIN_GAP = 120        # centre to centre of two lifelines
GUARD_CAP = 170      # the widest guard the lifeline spacing makes room for
EDGE_GAP = 26        # a fragment's left edge, right of the lifeline before its first one (clear of its activation)
ACT = 7              # half an activation's width

def guard_text(guard):
    return f'[{guard}]' if guard else ''

class Layout:
    """Places the steps top to bottom, follows who is active (call stacks), then spaces the lifelines so labels fit."""

    def __init__(self, keys, steps):
        self.keys = keys
        self.index = {key: i for i, key in enumerate(keys)}
        self.messages, self.fragments = [], []
        self.stacks = [[]]
        self.number = 0
        y, bottom = self.place(steps, FIRST, 0, None)
        for stack in self.stacks:
            self.unwind(stack, 0)
        self.bottom = bottom
        self.columns()
        self.boxes()

    # vertical ---------------------------------------------------------------------------------------------------
    def place(self, steps, y, depth, parent):
        bottom = y
        for step in steps:
            if is_message(step):
                y, bottom = self.message(step, y, parent)
            else:
                y, bottom = self.fragment(step, y, depth, parent)
        return y, bottom

    def message(self, step, y, parent):
        source, target, kind, text = step
        if kind == '@':
            target = source
        assert source in self.index and target in self.index, (source, target, text)
        self.number += 1
        m = {'source': source, 'target': target, 'kind': kind, 'text': text, 'y': y, 'number': self.number, 'parent': parent}
        self.messages.append(m)
        self.activate(m)
        f = parent
        while f:
            f['keys'].update((source, target))
            f = f['parent']
        if kind == '@':
            return y + ROW + SELF_EXTRA, y + 46
        return y + ROW, y + 26

    def fragment(self, step, y, depth, parent):
        op, operands, name = step
        f = {'op': op, 'name': name, 'depth': depth, 'parent': parent, 'top': y - 14, 'operands': [], 'keys': set(), 'children': []}
        if parent:
            parent['children'].append(f)
        self.fragments.append(f)
        saved = self.snapshot()
        cursor = f['top'] + HEADER
        for k, (guard, sub) in enumerate(operands):
            if k:
                self.restore(saved)
            operand = {'guard': guard, 'top': cursor}
            f['operands'].append(operand)
            _, bottom = self.place(sub, cursor + (GUARD_ROOM if guard else PLAIN_ROOM), depth + 1, f)
            cursor = bottom + 8
            operand['bottom'] = cursor
        f['bottom'] = cursor + 2
        return f['bottom'] + 30, f['bottom']

    # activations --------------------------------------------------------------------------------------------------
    # A synchronous call opens an activation on its target that lasts until the target replies to its caller (or, with no
    # reply, a little after the target last acts). Each alternative of a fragment starts from the same call stacks.
    def snapshot(self):
        return [list(stack) for stack in self.stacks]

    def restore(self, saved):
        kept = {id(frame) for stack in saved for frame in stack}
        for stack in self.stacks:  # activations the previous alternative opened end with it
            for frame in reversed(stack):
                if id(frame) not in kept:
                    self.close(frame, frame['last'] + 16)
        self.stacks = [list(stack) for stack in saved]

    @staticmethod
    def close(frame, end):
        frame['end'] = max(frame.get('end', 0), end, frame['start'] + 25)

    def unwind(self, stack, k):
        """End the activations stack[k:] (innermost first, each a little after its last act and never before what it
        called), remove them, and return where the outermost one ended."""
        running = 0
        for frame in reversed(stack[k:]):
            self.close(frame, max(frame['last'] + 16, running))
            running = frame['end']
        del stack[k:]
        return running

    def stack_of(self, who, caller=None):
        """The stack and position of who's most recently opened activation (called by caller, if given)."""
        found = [(stack[k]['start'], n, k) for n, stack in enumerate(self.stacks) for k in range(len(stack))
                 if stack[k]['who'] == who and (caller is None or stack[k]['caller'] == caller)]
        if not found:
            return None, None
        _, n, k = max(found)
        return self.stacks[n], k

    def activate(self, m):
        source, target, kind, y = m['source'], m['target'], m['kind'], m['y']
        if kind == '<':
            stack, k = self.stack_of(source, target)
            if stack is None:
                stack, k = self.stack_of(source)
            if stack is not None:
                stack[k]['last'] = max(stack[k]['last'], self.unwind(stack, k + 1), y - 16)
                self.unwind(stack, k)
                if stack:
                    stack[-1]['last'] = max(stack[-1]['last'], y)
            m['nest'] = 0
            return
        stack, k = self.stack_of(source)
        if stack is not None:  # calls the source made and got no answer to have ended
            stack[k]['last'] = max(stack[k]['last'], self.unwind(stack, k + 1) - 16)
        elif source in ACTORS:  # a person starts something new
            stack = self.stacks[0]
            self.unwind(stack, 0)
        else:  # an object nobody called acts on its own
            stack = []
            self.stacks.append(stack)
        # how deep the source's own activation is where the message leaves (for a call to itself)
        m['nest'] = sum(1 for frame in stack if frame['who'] == source)
        if stack:
            stack[-1]['last'] = max(stack[-1]['last'], y + (46 if kind == '@' else 0))
        if kind == '>':
            frame = {'who': target, 'caller': source, 'start': y, 'last': y}
            stack.append(frame)
            m['frame'] = frame
        elif kind == '~':
            frame = {'who': target, 'caller': source, 'start': y, 'last': y}
            self.stacks.append([frame])  # the target runs on its own (a thread, a webhook)
            m['frame'] = frame
        else:  # '@': a short activation on top of the caller's, under the loop
            m['frame'] = {'start': y + 20, 'end': y + 45}

    # horizontal ---------------------------------------------------------------------------------------------------
    def label(self, m):
        return f"{m['number']} : {m['text']}"

    def columns(self):
        n = len(self.keys)
        self.head_w = [max(96, int(text_width(P[k], bold=True)) + 24) for k in self.keys]
        gaps = [max(MIN_GAP, (self.head_w[i] + self.head_w[i + 1]) / 2 + 26) for i in range(n - 1)]
        first = FRAME + 14 + self.head_w[0] / 2
        needs = []  # (i, j, distance): centre j - centre i >= distance; i = -1 means from the diagram's left edge
        for m in self.messages:
            i, j = self.index[m['source']], self.index[m['target']]
            w = text_width(self.label(m))
            if i == j:
                if i + 1 < n:
                    needs.append((i, i + 1, ACT * (m['nest'] + 1) + 30 + 10 + w + 18))
            else:
                needs.append((min(i, j), max(i, j), w + 2 * ACT + 26))
        for f in self.fragments:
            lo = min(self.index[k] for k in f['keys'])
            f['lo'] = lo
            widest = max([min(text_width(guard_text(o['guard'])), GUARD_CAP) for o in f['operands']] + [0])
            room = 10 * f['depth'] + 20 + widest + 10 + ACT + 6  # fragment edge, guard, activation on lifeline lo
            if lo == 0:
                needs.append((-1, 0, FRAME + 12 + room))
            else:
                needs.append((lo - 1, lo, EDGE_GAP + room))
        for _ in range(3):
            for i, j, need in sorted(needs, key=lambda x: x[1] - x[0]):
                have = (first if i < 0 else 0) + sum(gaps[max(i, 0):j])
                if have < need:
                    if i < 0:
                        first += need - have
                    else:
                        for k in range(i, j):
                            gaps[k] += (need - have) / (j - i)
        self.centre = {}
        x = first
        for k, key in enumerate(self.keys):
            self.centre[key] = round(x)
            if k < n - 1:
                x += gaps[k]

    def boxes(self):
        right_edge = max(self.centre[k] + self.head_w[i] / 2 for i, k in enumerate(self.keys))
        self.self_right = {}
        for m in self.messages:
            if m['kind'] == '@':
                x0 = self.centre[m['source']] + ACT * m['nest'] + 1
                m['label_right'] = x0 + 30 + 10 + text_width(self.label(m))
                right_edge = max(right_edge, m['label_right'])
        for f in reversed(self.fragments):  # children before their parents
            lo = f['lo']
            hi = max(self.index[k] for k in f['keys'])
            base = FRAME + 12 if lo == 0 else self.centre[self.keys[lo - 1]] + EDGE_GAP
            widest = max([text_width(guard_text(o['guard'])) for o in f['operands']] + [0])
            # the guard ends before the activation on the fragment's first lifeline
            fit = self.centre[self.keys[lo]] - ACT - 10 - widest - 20
            left = max(min(base + 10 * f['depth'], fit), FRAME + 6 + 10 * f['depth'])
            for child in f['children']:
                left = min(left, child['left'] - 10)
            f['left'] = round(left)
            right = self.centre[self.keys[hi]] + 34
            for o in f['operands']:
                right = max(right, f['left'] + 20 + text_width(guard_text(o['guard'])) + 14)
            right = max(right, f['left'] + text_width(f['op'], bold=True) + text_width(f['name']) + 40)
            for m in self.messages:
                g = m['parent']
                while g and g is not f:
                    g = g['parent']
                if g is f and m['kind'] == '@':
                    right = max(right, m['label_right'] + 8)
            for child in f['children']:
                right = max(right, child['right'] + 10)
            f['right'] = round(right)
            right_edge = max(right_edge, f['right'])
        self.width = round(right_edge + 22)
        self.height = round(self.bottom + 50)

# --- StarUML .mdj -----------------------------------------------------------------------------------------------------

def new_id():
    return base64.b64encode(os.urandom(15)).decode()

def ref(element):
    return {'$ref': element['_id']}

STYLE = {'visible': True, 'enabled': True, 'lineColor': '#000000', 'fillColor': '#ffffff', 'fontColor': '#000000', 'font': 'Arial;13;0',
         'parentStyle': False, 'containerChangeable': False, 'containerExtending': False}

def label(parent, visible=True, model=None, **extra):
    view = {'_type': 'LabelView', '_id': new_id(), '_parent': ref(parent), **STYLE, 'visible': visible, 'parentStyle': True,
            'left': 0, 'top': 0, 'width': 0, 'height': 13, 'autoResize': False, 'underline': False, 'horizontalAlignment': 2, 'verticalAlignment': 5, **extra}
    if model:
        view['model'] = ref(model)
    return view

def edge_label(parent, model, alpha, distance, visible):
    return {'_type': 'EdgeLabelView', '_id': new_id(), '_parent': ref(parent), 'model': ref(model), **STYLE, 'visible': visible,
            'left': 0, 'top': 0, 'width': 0, 'height': 13, 'autoResize': False, 'alpha': alpha, 'distance': distance, 'hostEdge': ref(parent),
            'edgePosition': 1, 'horizontalAlignment': 2, 'verticalAlignment': 5}

def frame_view(parent, model, left, top, width, height, view_type='UMLFrameView', **extra):
    view = {'_type': view_type, '_id': new_id(), '_parent': ref(parent), 'model': ref(model), 'subViews': [], **STYLE,
            'left': left, 'top': top, 'width': width, 'height': height, 'autoResize': False, **extra}
    name, kind = label(view, left=left + 5, top=top + 5), label(view, font='Arial;13;1', left=left + 5, top=top + 5)
    view['subViews'] = [name, kind]
    view.update(nameLabel=ref(name), frameTypeLabel=ref(kind))
    return view

def safe_file_name(title):
    return ''.join('-' if ch in '\\/:*?"<>|' else ch for ch in title).strip()

class Project:
    """A StarUML project: one collaboration per group, one interaction with one sequence diagram per entry."""

    def __init__(self, name):
        self.project = {'_type': 'Project', '_id': new_id(), 'name': name, 'ownedElements': []}
        self.model = {'_type': 'UMLModel', '_id': new_id(), '_parent': ref(self.project), 'name': 'HỲ.MA', 'ownedElements': []}
        self.project['ownedElements'].append(self.model)
        self.actors = {}
        self.count = 0

    def actor(self, key):
        if key not in self.actors:
            self.actors[key] = {'_type': 'UMLActor', '_id': new_id(), '_parent': ref(self.model), 'name': P[key]}
            self.model['ownedElements'].append(self.actors[key])
        return self.actors[key]

    def group(self, name):
        collaboration = {'_type': 'UMLCollaboration', '_id': new_id(), '_parent': ref(self.model), 'name': name, 'ownedElements': [], 'attributes': []}
        self.model['ownedElements'].append(collaboration)
        return collaboration

    def diagram(self, collaboration, file_name, title, keys, steps):
        """Add one sequence diagram. file_name names the diagram (and the exported image); title is the frame's text."""
        used = {k for m in messages_of(steps) for k in (m[0], m[1]) if k != '@'}
        assert used <= set(keys), (file_name, used - set(keys))
        assert set(keys) <= used, (file_name, 'unused lifelines', set(keys) - used)
        layout = Layout(keys, steps)
        interaction = {'_type': 'UMLInteraction', '_id': new_id(), '_parent': ref(collaboration), 'name': title, 'ownedElements': [],
                       'messages': [], 'participants': [], 'fragments': []}
        diagram = {'_type': 'UMLSequenceDiagram', '_id': new_id(), '_parent': ref(interaction), 'name': safe_file_name(file_name), 'ownedViews': [],
                   'showSequenceNumber': True, 'sequenceNumbering': 'auto', 'showSignature': True, 'showActivation': True}
        interaction['ownedElements'].append(diagram)
        collaboration['ownedElements'].append(interaction)
        diagram['ownedViews'].append(frame_view(diagram, diagram, FRAME, FRAME, layout.width - 2 * FRAME, layout.height - 2 * FRAME))
        life_bottom = layout.height - FRAME - 14
        lifelines, lines = {}, {}
        for i, key in enumerate(keys):
            name = P[key]
            role = {'_type': 'UMLAttribute', '_id': new_id(), '_parent': ref(collaboration), 'name': name, 'type': ref(self.actor(key)) if key in ACTORS else ''}
            collaboration['attributes'].append(role)
            lifeline = {'_type': 'UMLLifeline', '_id': new_id(), '_parent': ref(interaction), 'name': name, 'represent': ref(role), 'isMultiInstance': False}
            interaction['participants'].append(lifeline)
            width, centre = layout.head_w[i], layout.centre[key]
            left = round(centre - width / 2)
            head = ACTOR_HEAD if key in ACTORS else HEAD
            top = LIFE_TOP + (0 if key in ACTORS else ACTOR_HEAD - HEAD)
            view = {'_type': 'UMLSeqLifelineView', '_id': new_id(), '_parent': ref(diagram), 'model': ref(lifeline), 'subViews': [], **STYLE,
                    'containerChangeable': True, 'left': left, 'top': top, 'width': width, 'height': life_bottom - top, 'autoResize': False,
                    'stereotypeDisplay': 'icon' if key in ACTORS else 'label', 'showVisibility': True, 'showNamespace': False,
                    'showProperty': True, 'showType': False, 'wordWrap': False}
            compartment = {'_type': 'UMLNameCompartmentView', '_id': new_id(), '_parent': ref(view), 'model': ref(lifeline), 'subViews': [], **STYLE,
                           'left': left, 'top': top, 'width': width, 'height': head, 'autoResize': False, 'wordWrap': False}
            labels = [label(compartment, visible=False), label(compartment, text=name, font='Arial;13;1', left=left + 5, top=top + head - 26, width=width - 10),
                      label(compartment, visible=False), label(compartment, visible=False)]
            compartment['subViews'] = labels
            compartment.update(stereotypeLabel=ref(labels[0]), nameLabel=ref(labels[1]), namespaceLabel=ref(labels[2]), propertyLabel=ref(labels[3]))
            line = {'_type': 'UMLLinePartView', '_id': new_id(), '_parent': ref(view), 'model': ref(lifeline), **STYLE,
                    'left': centre, 'top': top + head, 'width': 1, 'height': life_bottom - top - head, 'autoResize': False}
            view['subViews'] = [compartment, line]
            view.update(nameCompartment=ref(compartment), linePart=ref(line))
            diagram['ownedViews'].append(view)
            lifelines[key], lines[key] = lifeline, line
        for f in layout.fragments:
            self.fragment_views(interaction, diagram, f)
        for m in layout.messages:
            self.message_view(interaction, diagram, layout, m, lifelines, lines)
        self.count += 1
        return layout

    def fragment_views(self, interaction, diagram, f):
        model = {'_type': 'UMLCombinedFragment', '_id': new_id(), '_parent': ref(interaction), 'name': f['name'], 'interactionOperator': f['op'], 'operands': []}
        interaction['fragments'].append(model)
        left, top, width, height = f['left'], f['top'], f['right'] - f['left'], f['bottom'] - f['top']
        view = frame_view(diagram, model, left, top, width, height, 'UMLCombinedFragmentView')
        compartment = {'_type': 'UMLInteractionOperandCompartmentView', '_id': new_id(), '_parent': ref(view), 'model': ref(model), 'subViews': [], **STYLE,
                       'parentStyle': True, 'left': left, 'top': top + HEADER, 'width': width, 'height': height - HEADER, 'autoResize': False}
        for k, o in enumerate(f['operands'], start=1):
            operand = {'_type': 'UMLInteractionOperand', '_id': new_id(), '_parent': ref(model), 'name': f'Operand{k}', 'guard': o['guard']}
            model['operands'].append(operand)
            o_view = {'_type': 'UMLInteractionOperandView', '_id': new_id(), '_parent': ref(compartment), 'model': ref(operand), 'subViews': [], **STYLE,
                      'parentStyle': True, 'left': left, 'top': o['top'], 'width': width, 'height': o['bottom'] - o['top'], 'autoResize': False}
            guard = label(o_view, text=guard_text(o['guard']), left=left + 20, top=o['top'] + 15, visible=bool(o['guard']))
            o_view['subViews'] = [guard]
            o_view['guardLabel'] = ref(guard)
            compartment['subViews'].append(o_view)
        view['subViews'].append(compartment)
        view['operandCompartment'] = ref(compartment)
        diagram['ownedViews'].append(view)

    def message_view(self, interaction, diagram, layout, m, lifelines, lines):
        sort = {'>': 'synchCall', '<': 'reply', '~': 'asynchCall', '@': 'synchCall'}[m['kind']]
        message = {'_type': 'UMLMessage', '_id': new_id(), '_parent': ref(interaction), 'name': m['text'], 'source': ref(lifelines[m['source']]),
                   'target': ref(lifelines[m['target']]), 'messageSort': sort}
        interaction['messages'].append(message)
        y = m['y']
        x1, x2 = layout.centre[m['source']], layout.centre[m['target']]
        if m['kind'] == '@':
            x0 = x1 + ACT * m['nest'] + 1
            path = [(x0, y), (x0 + 30, y), (x0 + 30, y + 20), (x0 + ACT, y + 20)]
            centre = (x0 + 30 + 10 + text_width(layout.label(m)) / 2, y + 10)
            points = ';'.join(f'{x}:{yy}' for x, yy in path)
        else:
            path = [(x1, y), (x2, y)]
            centre = ((x1 + x2) / 2, y - 10)  # above the arrow, whichever way it points
            points = f'{x1}:{y};{x2}:{y}'
        alpha, distance = label_polar(path, centre)
        view = {'_type': 'UMLSeqMessageView', '_id': new_id(), '_parent': ref(diagram), 'model': ref(message), 'subViews': [], **STYLE,
                'head': ref(lines[m['target']]), 'tail': ref(lines[m['source']]), 'lineStyle': 0, 'points': points, 'showProperty': True, 'showType': True}
        labels = [edge_label(view, message, alpha, distance, True), edge_label(view, message, 1.5707963267948966, 25, False),
                  edge_label(view, message, -1.5707963267948966, 10, False)]
        frame = m.get('frame')
        top = frame['start'] if frame else y
        height = (frame['end'] - frame['start']) if frame else 25
        activation = {'_type': 'UMLActivationView', '_id': new_id(), '_parent': ref(view), 'model': ref(message), **STYLE,
                      'visible': m['kind'] != '<', 'left': x2 - ACT, 'top': top, 'width': 2 * ACT, 'height': max(25, round(height)), 'autoResize': False}
        view['subViews'] = labels + [activation]
        view.update(nameLabel=ref(labels[0]), stereotypeLabel=ref(labels[1]), propertyLabel=ref(labels[2]), activation=ref(activation))
        diagram['ownedViews'].append(view)

    def write(self, path):
        Path(path).write_text(json.dumps(self.project, ensure_ascii=False, indent=1), encoding='utf-8')

# --- export: StarUML draws the pictures -----------------------------------------------------------------------------

def export_svg(mdj, out_dir):
    """Run StarUML's own exporter in a separate process (an open StarUML window is not touched), then make out_dir hold
    exactly the new pictures. Returns the file names."""
    if not STARUML.exists():
        raise SystemExit(f'Không thấy StarUML ở {STARUML}; tệp .mdj đã ghi, hãy xuất ảnh bằng tay (README.md).')
    env = {k: v for k, v in os.environ.items() if k != 'ELECTRON_RUN_AS_NODE'}  # else StarUML starts as plain Node.js
    with tempfile.TemporaryDirectory(prefix='hyma-uml-') as tmp:
        subprocess.run([str(STARUML), 'image', str(mdj), '-f', 'svg', '-o', str(Path(tmp) / '<%= element.name %>.svg')],
                       env=env, check=True, timeout=900, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        made = sorted(Path(tmp).glob('*.svg'))
        if not made:
            raise SystemExit('StarUML không xuất được ảnh nào.')
        out_dir = Path(out_dir)
        out_dir.mkdir(parents=True, exist_ok=True)
        for old in out_dir.glob('*.svg'):
            old.unlink()  # the folder mirrors the current diagram list exactly
        for svg in made:
            shutil.move(str(svg), out_dir / svg.name)
    return [svg.name for svg in made]
