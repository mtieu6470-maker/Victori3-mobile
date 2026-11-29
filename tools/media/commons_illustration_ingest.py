#!/usr/bin/env python3
"""MEDIA-ILL-02: building and good illustrations from Wikimedia Commons (CG72 candidates).

Input: JSON {"requests": [{"type": "illustration_building"|"illustration_good", "subject", "file", "name_vi",
"quality"?, "note"?}]}. For each request the Commons API supplies the licence, author and a 1280 px rendering; the
licence must be public domain, CC0, CC BY or CC BY-SA (otherwise skipped). The image is cropped to 16:9 (cover,
centred), saved as public/content/illustrations/<buildings|goods>/<subject>.webp (1280x720) plus a 480 px variant,
and a record with provenance is appended to historical_data/assets/illustration_assets.json. Idempotent by id.

Usage: python3 -I tools/media/commons_illustration_ingest.py <requests.json>
"""
import io, json, re, sys, time, urllib.error, urllib.parse, urllib.request
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
ASSETS = ROOT / 'historical_data/assets/illustration_assets.json'
UA = {'User-Agent': 'HistoricalGameAssetIngest/1.0 (public-domain illustration licensing; offline game)'}
ALLOWED = re.compile(r'^(public domain|pd\b|pd-|cc0|cc[ -]by(-sa)?[ -]\d|cc[ -]by(-sa)?$)', re.I)
DIRS = {'illustration_building': 'buildings', 'illustration_good': 'goods'}


def get(url):
    """One request; HTTP 429 aborts the whole run (Wikimedia robot policy: back off, never hammer)."""
    try:
        return urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60).read()
    except urllib.error.HTTPError as e:
        if e.code == 429:
            print('Wikimedia answered 429: stopping this run. Retry later (hours, not minutes).'); sys.exit(2)
        raise


def strip(html):
    return re.sub(r'\s+', ' ', re.sub(r'<[^>]+>', '', html or '')).strip()


def cover(img, w, h):
    s = max(w / img.width, h / img.height)
    img = img.resize((max(w, round(img.width * s)), max(h, round(img.height * s))), Image.LANCZOS)
    x, y = (img.width - w) // 2, (img.height - h) // 2
    return img.crop((x, y, x + w, y + h))


def main(path):
    reqs = json.loads(Path(path).read_text())['requests']
    raw = ASSETS.read_text(); data = json.loads(raw); assets = data['assets']
    done, skipped = [], []
    for r in reqs:
        aid = f"ill_{'good_' if r['type'] == 'illustration_good' else ''}{r['subject']}"
        if any(a['id'] == aid for a in assets):
            skipped.append(f'{aid}: already present'); continue
        time.sleep(12)
        q = urllib.parse.urlencode({'action': 'query', 'titles': 'File:' + r['file'], 'prop': 'imageinfo', 'iiprop': 'url|size|extmetadata', 'iiurlwidth': 1280, 'format': 'json', 'redirects': 1})
        try:
            page = next(iter(json.loads(get('https://commons.wikimedia.org/w/api.php?' + q))['query']['pages'].values()))
        except urllib.error.HTTPError as e:
            skipped.append(f'{aid}: HTTP {e.code}'); continue
        if 'missing' in page or 'imageinfo' not in page:
            skipped.append(f'{aid}: missing on Commons: {r["file"]}'); continue
        ii = page['imageinfo'][0]; m = ii.get('extmetadata', {})
        lic = strip(m.get('LicenseShortName', {}).get('value'))
        if not ALLOWED.match(lic):
            skipped.append(f'{aid}: licence not allowed ({lic})'); continue
        time.sleep(6)
        try:
            img = Image.open(io.BytesIO(get(ii.get('thumburl') or ii['url']))).convert('RGB')
        except Exception as e:  # noqa: BLE001 - report and continue
            skipped.append(f'{aid}: fetch failed {e}'); continue
        d = ROOT / 'public/content/illustrations' / DIRS[r['type']]; d.mkdir(parents=True, exist_ok=True)
        big = cover(img, 1280, 720); small = cover(img, 480, 270)
        p1 = d / f"{r['subject']}.webp"; p2 = d / f"{r['subject']}_480.webp"
        big.save(p1, 'WEBP', quality=82, method=6); small.save(p2, 'WEBP', quality=80, method=6)
        rel = f"content/illustrations/{DIRS[r['type']]}/{r['subject']}"
        assets.append({
            'id': aid, 'type': r['type'], 'subject': r['subject'], 'name': r['name_vi'],
            'description': strip(m.get('ImageDescription', {}).get('value'))[:300] or page['title'][5:],
            'path': rel + '.webp', 'thumbnail_path': rel + '_480.webp', 'width': 1280, 'height': 720,
            'period': {'from': 1836, 'to': None}, 'quality': r.get('quality', 'supported'),
            'date': strip(m.get('DateTimeOriginal', {}).get('value'))[:60] or None,
            'source': {'repository': 'Wikimedia Commons', 'file': page['title'][5:], 'page': ii['descriptionurl'], 'statement': 'MEDIA-ILL-02 (CG72 candidate; licence checked through the Commons API at ingest)', 'title': page['title'][5:], 'source_pixels': [ii.get('width'), ii.get('height')], 'crop': {'fit': 'cover', 'focus': [0.5, 0.5]}},
            'license': {'short': lic, 'url': strip(m.get('LicenseUrl', {}).get('value')) or None, 'attribution_required': not lic.lower().startswith(('public domain', 'pd', 'cc0'))},
            'author': strip(m.get('Artist', {}).get('value'))[:200] or None,
            'credit': strip(m.get('Credit', {}).get('value'))[:200] or 'Wikimedia Commons',
            'review_note': r.get('note'),
        })
        done.append(f'{aid}: {page["title"][5:]} ({lic})')
        ASSETS.write_text(json.dumps(data, ensure_ascii=False, indent=2) + ('\n' if raw.endswith('\n') else ''))
    print('added', len(done)); print('\n'.join(done)); print('skipped', len(skipped)); print('\n'.join(skipped))


if __name__ == '__main__':
    main(sys.argv[1])
