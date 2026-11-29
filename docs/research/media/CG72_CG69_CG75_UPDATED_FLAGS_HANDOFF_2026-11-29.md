# Rebuilt CG72 / CG69 / CG75 packages with 1836 flag visuals

Date: 2026-11-29
Branch: `claude/cg72-phase-2-continue-9pzx7p`

## Deliverables

The three packages below are rebuilt from the **previous UPDATED 2026-11-29 packages**, not from the newly re-uploaded base ZIPs. This preserves prior data improvements and adds the common `flags_1836/` folder to every ZIP.

| Package | SHA-256 | Bytes |
|---|---|---:|
| `CG72_buildings_goods_UPDATED_FLAGS_2026-11-29.zip` | `cce3395a682f5758d0e40a76bed1c2f4ace314d53eed272e74706b2cc949b7d4` | 274523 |
| `CG69_laws_1836_UPDATED_FLAGS_2026-11-29.zip` | `1b709b5cddbf96714a4bf5034bc970d0f4701d02a424bb33bdba219e5807f742` | 255520 |
| `CG75_politics_UPDATED_FLAGS_2026-11-29.zip` | `4fee18304155c0cb4ec9826befc5b056e0a44c4d86589ae5a5edf99e2f58a695` | 255090 |

All three archives passed ZIP CRC validation and include identical `flags_1836/` files.

## Preserved dataset coverage

- CG72: 51 buildings, 153 production methods, 50 goods, 51 building Commons selections and 50 goods Commons selections.
- CG69: 451 start-law rows across 41 polity IDs and the prior dated-law dataset.
- CG75: 80 historical figures, 31 current-leader rows, and 115 political-party rows.

## New `flags_1836/` folder

- `commons_flags.csv`: 20 source rows with exact Commons titles/page URLs, period, license, source status and notes.
- `README_VI.md`, `NOT_FOUND_OR_NOT_CONFIRMED_VI.md`, internal `MANIFEST.csv`.
- 7 local SVG preview redraws and 8 PNGs including a contact sheet. These are **local visual previews, not the original Commons binary downloads**. The CSV identifies each source file separately and labels its local preview status. The importer must replace local previews with exact Commons originals after it fetches and re-checks the file page/license.
- Preview redraws cover Wallachia 1834, Savoyard state/war ensign, Hawaii 1816, Mohammad Shah Qajar (low-confidence reconstruction), Bolivia Bandera Mayor, Ethiopia pennants (not a national flag), and Buganda c.1860 (later-only reference).
- No fabricated 1836 flag is supplied for Vietnam (Nguyễn), Sokoto, Ashanti, Khiva, Buganda, or Yemen. Ethiopia has pennants only, not a verified standardized national flag before 1875. Qajar and Afghanistan candidates are explicitly low-confidence/reconstruction where historical evidence is unsettled.
- Commons flag licenses do not prove historical accuracy. Fictional, speculative, unsourced, or wrong-period files are marked reject/reference only.

## Sardegna filename correction

Commons' category currently lists:
`File:State Flag and War Ensign of the Savoyard States (1816-1848).svg`
Page URL:
https://commons.wikimedia.org/wiki/File:State_Flag_and_War_Ensign_of_the_Savoyard_States_(1816-1848).svg

The legacy page title with “Kingdom of Sardinia” has appeared in file-page metadata/redirect discussion; do not construct an `upload.wikimedia.org` URL from the title. Open the Commons file page and use its current Original file link. Note that the design is described as representing the Savoyard monarchy generally and must not be over-described as only the island kingdom.

## Required Claude import handling

1. Unzip each package into its own staging folder.
2. Read both root README/MANIFEST and `flags_1836/README_VI.md`.
3. Treat preview PNG/SVG files as preview assets only. Fetch exact Commons originals from the corresponding CSV page URLs; validate title, dimensions, file history, license, attribution and allowed redistribution.
4. Keep `NO_VERIFIED_FLAG`, `REJECT_*`, `REFERENCE_ONLY`, `PENNANTS_ONLY`, and wrong-period records out of the 1836 national-flag selection. Do not fill those gaps with modern flags or conjectural artwork.
5. Record final imported binary SHA-256 and attribution in the game's asset manifest.

The local source runtime could not download Commons binary files, so this handoff does not claim that the original Commons binaries are embedded. The packages contain visible preview images plus exact source references and verification status.
