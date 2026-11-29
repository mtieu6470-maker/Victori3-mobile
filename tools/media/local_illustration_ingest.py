#!/usr/bin/env python3
"""MEDIA-ILL-03: ingest an illustration from a LOCAL original file when the repository blocks this environment
(Wikimedia answered HTTP 429). The person supplying the file downloads the repository's Original file; this tool
checks pixel size (and SHA-1 when the repository's value is known) against the request, crops to 16:9 (cover around
`focus`, optional `inset`), writes WebP 1280x720 + 480x270 and records provenance in illustration_assets.json.
The licence is taken from the request (transcribed from the repository page) and marked as NOT re-checked through
the repository API, so it can be re-verified later. Idempotent by id (replaces the entry).

Usage: python3 -I tools/media/local_illustration_ingest.py <requests.json>
Request: {"type", "subject", "name_vi", "file" (local path), "expect_size": [w, h], "expect_sha1"?, "inset"?, "focus"?, "fit"? ("cover" | "contain"),
 "source": {repository, file, page, original_url}, "license_short", "license_url"?, "author", "date", "description",
 "supplied_by", "note"}
"""
import hashlib, json, sys
from pathlib import Path
from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parents[2]
ASSETS = ROOT / 'historical_data/assets/illustration_assets.json'
DIRS = {'illustration_building': 'buildings', 'illustration_good': 'goods'}


def crop(img, inset, focus, w, h):
    l, t, r, b = inset
    img = img.crop((round(img.width * l), round(img.height * t), round(img.width * (1 - r)), round(img.height * (1 - b))))
    s = max(w / img.width, h / img.height)
    img = img.resize((max(w, round(img.width * s)), max(h, round(img.height * s))), Image.LANCZOS)
    x = min(max(0, round(img.width * focus[0] - w / 2)), img.width - w); y = min(max(0, round(img.height * focus[1] - h / 2)), img.height - h)
    return img.crop((x, y, x + w, y + h))


def contain(img, inset, w, h):
    """Whole image fitted inside w x h over a blurred cover-scaled copy of itself (for very wide or tall originals)."""
    l, t, r, b = inset
    img = img.crop((round(img.width * l), round(img.height * t), round(img.width * (1 - r)), round(img.height * (1 - b))))
    bg = crop(img, [0, 0, 0, 0], [0.5, 0.5], w, h).filter(ImageFilter.GaussianBlur(radius=w / 40))
    s = min(w / img.width, h / img.height) * 0.96
    img = img.resize((round(img.width * s), round(img.height * s)), Image.LANCZOS)
    bg.paste(img, ((w - img.width) // 2, (h - img.height) // 2)); return bg


def main(path):
    raw = ASSETS.read_text(); data = json.loads(raw); assets = data['assets']
    for r in json.loads(Path(path).read_text())['requests']:
        f = Path(r['file']); b = f.read_bytes()
        img = Image.open(f); img.load()
        if list(img.size) != r['expect_size']: print(f"REFUSED {r['subject']}: size {img.size} != {r['expect_size']}"); continue
        sha1 = hashlib.sha1(b).hexdigest()
        if r.get('expect_sha1') and sha1 != r['expect_sha1']: print(f"REFUSED {r['subject']}: sha1 {sha1} != {r['expect_sha1']}"); continue
        img = img.convert('RGB'); inset = r.get('inset', [0, 0, 0, 0]); focus = r.get('focus', [0.5, 0.5])
        d = ROOT / 'public/content/illustrations' / DIRS[r['type']]; d.mkdir(parents=True, exist_ok=True)
        fit = r.get('fit', 'cover'); make = (lambda W, H: contain(img, inset, W, H)) if fit == 'contain' else (lambda W, H: crop(img, inset, focus, W, H))
        make(1280, 720).save(d / f"{r['subject']}.webp", 'WEBP', quality=82, method=6)
        make(480, 270).save(d / f"{r['subject']}_480.webp", 'WEBP', quality=80, method=6)
        rel = f"content/illustrations/{DIRS[r['type']]}/{r['subject']}"
        aid = f"ill_{'good_' if r['type'] == 'illustration_good' else ''}{r['subject']}"
        rec = {
            'id': aid, 'type': r['type'], 'subject': r['subject'], 'name': r['name_vi'], 'description': r['description'],
            'path': rel + '.webp', 'thumbnail_path': rel + '_480.webp', 'width': 1280, 'height': 720,
            'period': {'from': 1836, 'to': None}, 'quality': r.get('quality', 'supported'), 'date': r['date'],
            'source': {**r['source'], 'statement': f"MEDIA-ILL-03: original file supplied by {r['supplied_by']}; size{' and SHA-1' if r.get('expect_sha1') else ''} match the repository page; licence as shown on the page, NOT re-checked through the API (HTTP 429)",
                       'source_pixels': list(img.size), 'sha1': sha1, 'sha256': hashlib.sha256(b).hexdigest(), 'crop': {'fit': fit, 'inset': inset, 'focus': focus}},
            'license': {'short': r['license_short'], 'url': r.get('license_url'), 'attribution_required': False, 'api_verified': False},
            'author': r['author'], 'credit': r.get('credit') or f"{r['author']} / {r['source']['repository']}", 'review_note': r.get('note'),
        }
        assets[:] = [a for a in assets if a['id'] != aid] + [rec]
        print('ok', aid, img.size, sha1)
    ASSETS.write_text(json.dumps(data, ensure_ascii=False, indent=2) + ('\n' if raw.endswith('\n') else ''))


if __name__ == '__main__':
    main(sys.argv[1])
