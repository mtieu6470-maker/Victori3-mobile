#!/usr/bin/env python3
"""MEDIA-FLAG-02: add period flags from Wikimedia Commons to historical_data/assets/identity_assets.json.

Input: a JSON request file {"requests": [{"entity", "file", "from", "to", "quality", "name_vi", "note"?}]}.
For each request the Commons API gives the licence, author and a 300 px PNG rendering; the image is
saved as public/content/identity/flags/<ENTITY>_<n>.webp and an asset record with provenance is
appended. Only licences in the content pipeline's allow-list are accepted (public domain, CC0, CC BY,
CC BY-SA); anything else is reported and skipped. Idempotent: a (entity, file, period) already present
is skipped. Requests are paced (Commons rate limits).

Usage: python3 -I tools/media/flag_ingest.py historical_data/assets/flag_requests_2026-11-29.json
"""
import io, json, re, sys, time, urllib.parse, urllib.request
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
ASSETS = ROOT / 'historical_data/assets/identity_assets.json'
OUT = ROOT / 'public/content/identity/flags'
UA = {'User-Agent': 'HistoricalGameAssetIngest/1.0 (public-domain flag licensing; offline game)'}
ALLOWED = re.compile(r'^(public domain|pd\b|pd-|cc0|cc[ -]by(-sa)?[ -]\d|cc[ -]by(-sa)?$)', re.I)


def get(url, tries=5):
    for i in range(tries):
        try:
            return urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60).read()
        except urllib.error.HTTPError as e:
            if e.code != 429 or i == tries - 1:
                raise
            time.sleep(60 * (i + 1))


def strip(html):
    return re.sub(r'\s+', ' ', re.sub(r'<[^>]+>', '', html or '')).strip()


def main(req_path):
    reqs = json.loads(Path(req_path).read_text())['requests']
    data = json.loads(ASSETS.read_text())
    assets = data['assets']
    done, skipped = [], []
    for r in reqs:
        e, f = r['entity'], r['file']
        if any(a['type'] == 'flag' and a['entity'] == e and a['source']['file'] == f and a['period'] == {'from': r['from'], 'to': r['to']} for a in assets):
            skipped.append(f'{e}: already present'); continue
        time.sleep(10)
        q = urllib.parse.urlencode({'action': 'query', 'titles': 'File:' + f, 'prop': 'imageinfo', 'iiprop': 'url|size|mime|extmetadata', 'iiurlwidth': 300, 'format': 'json', 'redirects': 1})
        page = next(iter(json.loads(get('https://commons.wikimedia.org/w/api.php?' + q))['query']['pages'].values()))
        if 'missing' in page or 'imageinfo' not in page:
            skipped.append(f'{e}: missing on Commons: {f}'); continue
        title = page['title'][5:]
        ii = page['imageinfo'][0]; m = ii.get('extmetadata', {})
        lic = strip(m.get('LicenseShortName', {}).get('value'))
        if not ALLOWED.match(lic):
            skipped.append(f'{e}: licence not allowed ({lic}): {title}'); continue
        time.sleep(2)
        img = Image.open(io.BytesIO(get(ii['thumburl']))).convert('RGBA')
        n = 0
        while (OUT / f'{e}_{n}.webp').exists() or any(a['id'] == f'flag.{e}.{n}' for a in assets):
            n += 1
        OUT.mkdir(parents=True, exist_ok=True)
        dest = OUT / f'{e}_{n}.webp'
        img.save(dest, 'WEBP', quality=90, method=6)
        assets.append({
            'id': f'flag.{e}.{n}', 'type': 'flag', 'entity': e, 'name': r['name_vi'], 'description': strip(m.get('ImageDescription', {}).get('value'))[:300] or title,
            'period': {'from': r['from'], 'to': r['to']}, 'quality': r.get('quality', 'supported'), 'rank': 'normal', 'review_note': r.get('note'),
            'source': {'repository': 'Wikimedia Commons', 'file': title, 'page': ii['descriptionurl'], 'statement': 'MEDIA-FLAG-02 request (Claude, Commons API licence check)'},
            'license': {'short': lic, 'url': strip(m.get('LicenseUrl', {}).get('value')) or None, 'attribution_required': not lic.lower().startswith(('public domain', 'pd', 'cc0'))},
            'author': strip(m.get('Artist', {}).get('value'))[:200] or None, 'credit': strip(m.get('Credit', {}).get('value'))[:200] or None, 'restrictions': 'insignia',
            'original': {'width': ii.get('width'), 'height': ii.get('height'), 'mime': ii.get('mime')},
            'path': f'content/identity/flags/{e}_{n}.webp', 'width': img.width, 'height': img.height, 'bytes': dest.stat().st_size, 'format': 'webp', 'fallback': 'emblem',
        })
        done.append(f'{e}_{n}: {title} ({lic})')
        ASSETS.write_text(json.dumps(data, ensure_ascii=False, indent=1))
    print('added', len(done)); print('\n'.join(done))
    print('skipped', len(skipped)); print('\n'.join(skipped))


if __name__ == '__main__':
    main(sys.argv[1])
