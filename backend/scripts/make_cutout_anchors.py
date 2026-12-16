"""Where the numbered dots go on each line-up model of /phoi-do (owner's spec screenshot, 23/11/2026).

The lookbook marks every piece of an open look with a numbered dot on the model: the main piece on the garment, a jacket
on the chest, shoes at the feet, a bag or accessory at the hand. This script reads each cut-out in
app/static/images/cutout/ with the same clothes segmentation model as make_cutouts.py and writes, in % of the cut-out
picture, the centre of the head, the upper body, the lower garment, the feet and the lower hand, plus the picture's size:
frontend/src/data/cutoutAnchors.json. Only that file is written. Run after make_cutouts.py.
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent))
from make_cutouts import MODEL, OUT  # noqa: E402

ROOT = Path(__file__).resolve().parents[1]
TARGET = ROOT.parent / 'frontend' / 'src' / 'data' / 'cutoutAnchors.json'
# Points the model finds in the wrong place, set by eye (in %, 10/12/2026). On the long pink puffer the lowest hand is the
# one folded on the chest, above the jacket's centre, so the bag she carries on her arm was numbered before the jacket.
# On the red knit set the lower garment, the hand and the feet fell on the socks and the skirt's hem: the set's dot went
# below its bag; they now sit on the skirt, the bag and the boots. On the long peach puffer the feet fell on the socks,
# on the red striped cardigan at the edge of a sock, on the yellow sweater between the shoes under the trousers' hem.
# On the cream puffer the head's centre is her face; the beanie's dot goes on the beanie, where the owner marked it.
FIXED = {'sp695-1': {'hand': [22.0, 44.5]},
         'sp559-1': {'lower': [45.0, 53.0], 'hand': [18.6, 68.6], 'feet': [44.0, 95.5]},
         'sp693-1': {'feet': [56.0, 96.0]}, 'sp555-1': {'feet': [27.0, 96.0]},
         'sp556-1': {'feet': [19.0, 97.4]}, 'sp697-1': {'head': [61.5, 7.5]}}


def centre(mask: np.ndarray):
    ys, xs = np.nonzero(mask)
    return (float(xs.mean()), float(ys.mean())) if len(xs) > 30 else None


def main() -> None:
    import torch
    from transformers import AutoModelForSemanticSegmentation, SegformerImageProcessor
    processor = SegformerImageProcessor.from_pretrained(MODEL)
    model = AutoModelForSemanticSegmentation.from_pretrained(MODEL).eval()
    anchors = {}
    for path in sorted(OUT.glob('*.webp')):
        cut = Image.open(path).convert('RGBA')
        flat = Image.new('RGB', cut.size, (255, 255, 255)); flat.paste(cut, mask=cut.split()[3])
        with torch.no_grad():
            logits = model(**processor(images=flat, return_tensors='pt')).logits
        labels = torch.nn.functional.interpolate(logits, size=flat.size[::-1], mode='bilinear', align_corners=False).argmax(dim=1)[0].numpy()
        labels[np.array(cut.split()[3]) < 128] = 0
        w, h = cut.size
        person = labels != 0
        ys, xs = np.nonzero(person)
        top, bottom = ys.min(), ys.max()
        dress = labels == 7
        upper = labels == 4
        lower = np.isin(labels, [5, 6])
        # Upper body: the top or shirt; a dress's top third otherwise.
        up = centre(upper) or (centre(dress & (np.arange(h)[:, None] < top + (bottom - top) * 0.42)) if dress.any() else None)
        # Lower garment: trousers or skirt; a dress's lower part otherwise.
        low = centre(lower) or (centre(dress & (np.arange(h)[:, None] > top + (bottom - top) * 0.5)) if dress.any() else None)
        feet = centre(np.isin(labels, [9, 10])) or (float(xs[ys > bottom - 0.04 * h].mean()), float(bottom - 0.02 * h))
        head = centre(np.isin(labels, [1, 2, 11]))
        # The hand that hangs lowest: the bottom tenth of the lower arm; a bag if the model holds one.
        hand = centre(labels == 16)
        if not hand:
            arms = [np.nonzero(labels == k) for k in (14, 15)]
            arms = [(a[0], a[1]) for a in arms if len(a[0]) > 30]
            if arms:
                ay, ax = max(arms, key=lambda a: a[0].max())
                low_part = ay > ay.max() - (ay.max() - ay.min()) * 0.15
                hand = (float(ax[low_part].mean()), float(ay[low_part].mean()))
        pct = lambda p: None if p is None else [round(100 * p[0] / w, 1), round(100 * p[1] / h, 1)]
        anchors[path.stem] = {'size': [w, h], 'head': pct(head), 'upper': pct(up), 'lower': pct(low), 'feet': pct(feet),
                              'hand': pct(hand), **FIXED.get(path.stem, {})}
        print(path.stem, anchors[path.stem])
    TARGET.write_text(json.dumps(anchors, separators=(',', ':')), encoding='utf-8')


if __name__ == '__main__':
    main()
