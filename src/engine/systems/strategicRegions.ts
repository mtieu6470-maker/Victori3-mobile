// MIL-05c: strategic regions and headquarters (V3 reference: armies are stationed at the HQ of a strategic region;
// original grouping and names). Regions are grouped by latitude/longitude boxes, tested in order (specific boxes first),
// so every region belongs to exactly one strategic region. A country has one HQ per strategic region in which it owns
// land: its most populous region there. Read-only; deterministic.
import type { Country, GameState } from '../types';
import { data } from '../data/db';

export interface StrategicRegion { id: string; vi: string; box: [number, number, number, number] } // [latMin, latMax, lonMin, lonMax]
export const STRATEGIC_REGIONS: StrategicRegion[] = [
  { id: 'british_isles', vi: 'Quần đảo Anh', box: [49.5, 61.5, -11, 2] },
  { id: 'iberia', vi: 'Iberia', box: [35.5, 43.5, -32, 3.2] }, // with the Azores
  { id: 'scandinavia', vi: 'Bắc Âu', box: [54.5, 72, 4, 32] },
  { id: 'scandinavia', vi: 'Bắc Âu', box: [62, 67.5, -25, -12] }, // Iceland
  { id: 'italy', vi: 'Italia', box: [36, 46.3, 6.5, 19] },
  { id: 'balkans', vi: 'Balkan', box: [35, 46.5, 13, 30] },
  { id: 'western_europe', vi: 'Tây Âu', box: [42, 53.5, -5, 8] },
  { id: 'central_europe', vi: 'Trung Âu', box: [45.5, 55.5, 5.5, 19] },
  { id: 'caucasus', vi: 'Kavkaz', box: [38, 45, 37, 50] },
  { id: 'russia', vi: 'Nga', box: [50.5, 72, 32, 60] }, // Moscow, the Volga and the north; Ukraine and Poland stay in Eastern Europe
  { id: 'eastern_europe', vi: 'Đông Âu', box: [44, 72, 19, 60] },
  { id: 'north_africa', vi: 'Bắc Phi', box: [20, 32, 24.5, 34.2] }, // Egypt, before the Levant box
  { id: 'anatolia_levant', vi: 'Tiểu Á và Levant', box: [29, 42.5, 25, 48] },
  { id: 'persia', vi: 'Ba Tư', box: [25, 40, 44, 63] },
  { id: 'arabia', vi: 'Ả Rập', box: [12, 30, 34, 60] },
  { id: 'central_asia', vi: 'Trung Á', box: [35, 56, 46, 90] },
  { id: 'siberia', vi: 'Siberia', box: [48, 80, 60, 180] },
  { id: 'south_asia', vi: 'Nam Á', box: [5, 37, 60, 92] },
  { id: 'indochina', vi: 'Đông Dương', box: [5, 28, 92, 110] },
  { id: 'east_asia', vi: 'Đông Bắc Á', box: [33, 56, 120, 150] },
  { id: 'china', vi: 'Trung Hoa', box: [18, 56, 73, 135] },
  { id: 'east_indies', vi: 'Đông Ấn', box: [-11, 21, 95, 142] },
  { id: 'oceania', vi: 'Châu Đại Dương', box: [-50, 0, 110, 180] },
  { id: 'oceania', vi: 'Châu Đại Dương', box: [-30, 25, -180, -140] }, // Hawaii and the South Seas
  { id: 'north_africa', vi: 'Bắc Phi', box: [18, 38, -18, 25] }, // Maghreb and Libya
  { id: 'west_africa', vi: 'Tây Phi', box: [0, 18, -27, 15] }, // with Cape Verde
  { id: 'east_africa', vi: 'Đông Phi', box: [-12, 18, 31, 52] },
  { id: 'central_africa', vi: 'Trung Phi', box: [-12, 16, 8, 31] }, // with the Sahel sultanates
  { id: 'southern_africa', vi: 'Nam Phi', box: [-36, -12, 10, 60] }, // with the Mascarenes
  { id: 'central_america', vi: 'Trung Mỹ và Caribe', box: [7, 24, -118, -59] },
  { id: 'north_america_east', vi: 'Đông Bắc Mỹ', box: [24, 72, -100, -50] },
  { id: 'north_america_west', vi: 'Tây Bắc Mỹ', box: [24, 72, -170, -100] },
  { id: 'south_america_north', vi: 'Bắc Nam Mỹ', box: [-12, 13, -82, -34] },
  { id: 'south_america_south', vi: 'Nam Nam Mỹ', box: [-56, -12, -82, -34] },
];
const OTHER: StrategicRegion = { id: 'pacific_and_other', vi: 'Thái Bình Dương và nơi khác', box: [-90, 90, -180, 180] };
/** One entry per id (an id may have several boxes; the first gives the name). */
export const STRATEGIC_BY_ID: Record<string, StrategicRegion> = Object.fromEntries([...STRATEGIC_REGIONS, OTHER].reverse().map((r) => [r.id, r]));

let cache: Map<string, string> | null = null; let cacheDb: unknown = null;
/** Strategic region id of a region (by its coordinates). */
export function strategicRegionOf(regionId: string): string {
  const d = data();
  if (!cache || cacheDb !== d.db) {
    cache = new Map(); cacheDb = d.db;
    for (const r of d.db.regions) {
      const hit = STRATEGIC_REGIONS.find((s) => r.lat >= s.box[0] && r.lat <= s.box[1] && r.lon >= s.box[2] && r.lon <= s.box[3]);
      cache.set(r.id, (hit ?? OTHER).id);
    }
  }
  return cache.get(regionId) ?? OTHER.id;
}

export interface HQ { sr: string; vi: string; region: string }
/** The country's HQs: one per strategic region where it owns land, at its most populous region there. */
export function countryHQs(st: GameState, c: Country): HQ[] {
  const best = new Map<string, { id: string; pop: number }>();
  for (const r of st.regions) {
    if (r.owner !== c.id) continue;
    const sr = strategicRegionOf(r.id); const b = best.get(sr);
    if (!b || r.pop > b.pop || (r.pop === b.pop && r.id < b.id)) best.set(sr, { id: r.id, pop: r.pop });
  }
  // the capital's strategic region uses the capital itself
  const capSr = strategicRegionOf(c.capital);
  if (best.has(capSr) && st.regions.some((r) => r.id === c.capital && r.owner === c.id)) best.set(capSr, { id: c.capital, pop: Infinity });
  return [...best.entries()].map(([sr, b]) => ({ sr, vi: STRATEGIC_BY_ID[sr].vi, region: b.id })).sort((a, b) => (a.region === c.capital ? -1 : b.region === c.capital ? 1 : a.vi.localeCompare(b.vi)));
}
/** The HQ that a formation's headquarters region belongs to. */
export function hqOfRegion(st: GameState, c: Country, region: string): HQ | undefined {
  const sr = strategicRegionOf(region); return countryHQs(st, c).find((h) => h.sr === sr);
}
