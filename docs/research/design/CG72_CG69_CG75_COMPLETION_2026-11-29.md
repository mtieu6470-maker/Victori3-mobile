# ChatGPT handoff — CG72 / CG69 / CG75 (2026-11-29)

## Delivered packages

| Package | ZIP SHA-256 | Contents |
|---|---|---|
| `CG72_buildings_goods_UPDATED_2026-11-29.zip` | `34616863554864ca50b0a30f677eb652d3e6151a12ec43bd1607327be0999e76` | 51 buildings, 153 production methods, 50 goods, 101 Commons filename candidates |
| `CG69_laws_1836_UPDATED_2026-11-29.zip` | `94296d53de4f674245d61b6e2ced0bca976835c211ed88b475763f4ea03c267f` | 451 starting-law rows across 41 country IDs; 20 dated law changes retained |
| `CG75_politics_UPDATED_2026-11-29.zip` | `7027d812758219d7ac65eacf3a5caac238fd3cbc8e5ca8d7f41b6cc067e1b27c` | 80 historical agitators retained; 31 current political leaders; 115 party records across 29 country IDs |

Each ZIP contains `README_VI.md` and `MANIFEST.csv`.

## CG72 — Commons filenames

- Both `buildings_selection.json` and `goods_selection.json` now provide a concrete Commons file title and a file-page URL for every entry: 51/51 buildings and 50/50 goods.
- The 101 selections resolve to 48 distinct filenames. Match-quality labels: 59 `direct`, 23 `direct_candidate`, 19 `context_proxy`.
- These are filename candidates, **not a claim that 101 assets are rights-cleared**. Every item must be re-read by the ingest gate for title, author, date, exact license, attribution, commercial use and redistribution. The package explicitly flags CC BY / CC BY-SA, modern photographs, uncertain copyright and contextual proxies. In particular, the undetermined-copyright transmission-factory image is research-only.
- `commons_asset_audit.csv`, `commons_verified_page_notes.csv` and `IMAGE_CANDIDATES_NOTES.md` record the mapping and limitations.

## CG69 — 1836 law-confidence review

- Preserved the 440 source rows, added the missing 11 law groups for USA, and retained the 20 original dated law-change records.
- 15 existing country/group records now have stronger source support or a more accurate enum mapping: GBR (3), FRA (3), PRU (1), AUS/Austria (1), USA (1), JAP (1), RUS (1), QNG (3), SPA (1).
- USA now has 11 groups; 3 are confidence B and 8 remain C. No A rating was assigned.
- Japan's migration value changes from `closed_borders` to `migration_controls`: Tokugawa Japan maintained limited, controlled external trade, so “closed borders” overstated isolation.
- Turkey's proposed bureaucracy evidence concerns an institution created on 13 March 1836, after the 1 January 1836 scenario date. It remains C rather than backdating a later event.
- Other uncertain groups remain C; see `CONFIDENCE_REVIEW_MAJOR_POWERS.md` for each source and scope limitation.

## CG75 — politics through 2026

- The original 80 historical agitators and portrait candidates are preserved.
- Added `political_leaders_2026.csv` with 31 current office-holders / executive representatives across 31 registry IDs.
- Expanded `parties_by_country.csv` from 43 to 115 records across 29 registry IDs.
- Corrected a critical polity-code issue: registry ID `AUS` means Austrian Empire/Austria, not Australia. The current leader is therefore Christian Stocker, and the five party additions are Austrian parties; Australian names were removed from that ID. Australia is not inserted under a mismatched code.
- Corrected Anutin Charnvirakul's appointment date to 2025-09-07. Takaichi's 2026-02-18 value is the start of her current 105th-PM term.
- The modern leaders file is deliberately separate from agitators. This package is a current-leadership and party-history extension, **not a complete catalogue of every political activist, opposition leader or agitator from 1950–2026**.

## Sources for notable corrections

- Austrian Federal Chancellery — Christian Stocker, sworn in 3 March 2025: https://www.bundeskanzleramt.gv.at/en/federal-chancellery/federal-chancellor-christian-stocker.html
- Austrian Federal Chancellery CV — date of birth and office: https://www.bundeskanzleramt.gv.at/dam/jcr%3A81546266-d375-42f1-8008-7ce08abdc746/cv_hbk_stocker_en.pdf
- Thailand Government Public Relations Department — Anutin appointed 7 September 2025: https://thailand.prd.go.th/en/content/category/detail/id/48/iid/421551
- Japan Prime Minister's Office — Takaichi's 105th term begins 18 February 2026: https://japan.kantei.go.jp/105/meibo/daijin/index.html
- Oxford Research Encyclopedia — Tokugawa Japan's limited, controlled foreign trade: https://academic.oup.com/edited-volume/61799/chapter-abstract/546293695

## Import instructions

Claude should unzip each package in a temporary workspace, read its README and MANIFEST, then validate schema and rights before importing. Do not treat Commons filenames as automatic license approval. For CG69, preserve the confidence notes and the explicit 1836-01-01 temporal cutoff. For CG75, do not ingest current office-holders as agitators without a deliberate schema mapping.
