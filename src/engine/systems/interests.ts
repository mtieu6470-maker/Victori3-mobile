// INTEREST-01: strategic regions and declared interests (V3 reference: the world is divided into strategic regions;
// a country has an interest in its home region and may declare a limited number of others — great powers more;
// interests decide where a country takes a stake in crises). Original division: latitude/longitude boxes over the
// map's region centroids, first match wins. Original effects:
//   - in a crisis, a great power with an interest in the disputed region is not treated as a distant bystander;
//   - a war against a country outside one's interests (and not a neighbour) costs more infamy;
//   - an AI country is not 'disinterested' in a country whose region it has an interest in.
import { influenceBlocker, influenceTable, interestRoom } from './influence';
import { data } from '../data/db';
import type { Country, GameState } from '../types';
import { hash } from './commanders';
import { allied, greatPowers, rivals } from './diplomacy';

interface Box { id: string; vi: string; lat: [number, number]; lon: [number, number] }
/** Order matters: the first box containing a region's centroid is its strategic region. */
export const STRATEGIC_REGIONS: Box[] = [
  { id: 'north_america', vi: 'Bắc Mỹ', lat: [24, 90], lon: [-170, -50] },
  { id: 'central_america', vi: 'Trung Mỹ & Caribe', lat: [7, 24], lon: [-120, -58] },
  { id: 'south_america', vi: 'Nam Mỹ', lat: [-60, 13], lon: [-92, -30] },
  { id: 'western_europe', vi: 'Tây Âu', lat: [35, 60], lon: [-11, 8] },
  { id: 'northern_europe', vi: 'Bắc Âu', lat: [54, 90], lon: [-25, 28] },
  { id: 'central_europe', vi: 'Trung Âu', lat: [45, 55], lon: [8, 24] },
  { id: 'southern_europe', vi: 'Nam Âu & Balkan', lat: [35, 47], lon: [6, 30] },
  { id: 'middle_east', vi: 'Trung Đông', lat: [35, 43], lon: [26, 34] }, // Anatolia
  { id: 'eastern_europe', vi: 'Đông Âu', lat: [44, 70], lon: [22, 50] },
  { id: 'middle_east', vi: 'Trung Đông', lat: [12, 44], lon: [34, 63] },
  { id: 'north_africa', vi: 'Bắc Phi', lat: [18, 38], lon: [-18, 34] },
  { id: 'west_africa', vi: 'Tây Phi', lat: [0, 20], lon: [-18, 16] },
  { id: 'east_africa', vi: 'Đông Phi', lat: [-12, 15], lon: [28, 52] },
  { id: 'central_africa', vi: 'Trung Phi', lat: [-15, 16], lon: [8, 32] },
  { id: 'southern_africa', vi: 'Nam Phi', lat: [-36, -10], lon: [10, 60] },
  { id: 'central_asia', vi: 'Trung Á', lat: [35, 56], lon: [50, 90] },
  { id: 'siberia', vi: 'Siberia', lat: [50, 90], lon: [50, 180] },
  { id: 'east_asia', vi: 'Triều Tiên & Nhật Bản', lat: [33, 43], lon: [124, 131] }, // Korea
  { id: 'east_asia', vi: 'Triều Tiên & Nhật Bản', lat: [30, 46], lon: [129, 146] }, // Japan
  { id: 'india', vi: 'Ấn Độ', lat: [5, 30], lon: [60, 98] },
  { id: 'india', vi: 'Ấn Độ', lat: [5, 37], lon: [60, 80] },
  { id: 'china', vi: 'Trung Hoa', lat: [18, 54], lon: [73, 135] },
  { id: 'southeast_asia', vi: 'Đông Nam Á', lat: [-11, 23], lon: [92, 141] },
  { id: 'oceania', vi: 'Châu Đại Dương', lat: [-50, 0], lon: [110, 180] },
  { id: 'pacific', vi: 'Thái Bình Dương', lat: [-50, 30], lon: [-180, -120] },
];
const OTHER: Box = { id: 'other', vi: 'Khác', lat: [-90, 90], lon: [-180, 180] };
export const STRATEGIC_BY_ID: Record<string, Box> = Object.fromEntries([...STRATEGIC_REGIONS, OTHER].reverse().map((b) => [b.id, b]));
/** The distinct strategic region ids (boxes may repeat an id). */
export const STRATEGIC_IDS: string[] = [...new Set(STRATEGIC_REGIONS.map((b) => b.id))];

/** Design parameters: declared-interest slots, extra infamy outside one's interests. */
export const INTEREST = { greatPowerSlots: 4, otherSlots: 1, infamy: 0.25 } as const;

let cache: Map<string, string> | null = null; let cacheDb: unknown = null;
/** The strategic region of a map region. */
export function strategicRegionOf(regionId: string): string {
  const db = data().db;
  if (!cache || cacheDb !== db) {
    cache = new Map(); cacheDb = db;
    for (const r of db.regions) cache.set(r.id, (STRATEGIC_REGIONS.find((b) => r.lat >= b.lat[0] && r.lat <= b.lat[1] && r.lon >= b.lon[0] && r.lon <= b.lon[1]) ?? OTHER).id);
  }
  return cache.get(regionId) ?? 'other';
}
/** A country's home strategic region (that of its capital). */
export const homeRegion = (c: Country) => strategicRegionOf(c.capital);

export const interestSlots = (st: GameState, c: Country) => (greatPowers(st).includes(c.id) ? INTEREST.greatPowerSlots : INTEREST.otherSlots);

/** Whether `who` has an interest (home or declared) in strategic region `sr`. */
export function hasInterest(st: GameState, who: string, sr: string): boolean {
  const c = st.countries[who];
  if (!c?.alive) return false;
  return homeRegion(c) === sr || !!c.interests?.includes(sr);
}
/** Whether `who` has an interest in the strategic region of country `to`. */
export const interestedIn = (st: GameState, who: string, to: string) => !!st.countries[to] && hasInterest(st, who, homeRegion(st.countries[to]));

export function declareInterest(st: GameState, c: Country, sr: string): string | null {
  if (!STRATEGIC_BY_ID[sr] || sr === 'other') return 'Unknown strategic region';
  if (c.decentralized) return 'A decentralized nation has no interests';
  if (hasInterest(st, c.id, sr)) return 'Already an interest';
  if ((c.interests?.length ?? 0) >= interestSlots(st, c)) return 'No free interest slot';
  const inf = influenceBlocker(st, c.id, 'interest'); if (inf) return inf; // INFLUENCE-01
  (c.interests ??= []).push(sr);
  return null;
}
export function revokeInterest(c: Country, sr: string): void {
  if (!c.interests) return;
  c.interests = c.interests.filter((x) => x !== sr);
  if (!c.interests.length) delete c.interests;
}

/**
 * How much `c` cares about strategic region `sr`: its own regions there, foreign regions there that border its own,
 * and allies, subjects and rivals whose home region it is.
 */
function stake(st: GameState, c: Country, sr: string): number {
  const d = data();
  let s = 0; const borderRegions = new Set<number>();
  st.regions.forEach((r, i) => {
    if (r.owner !== c.id) return;
    if (strategicRegionOf(r.id) === sr) s += 0.5;
    for (const n of d.landNeighbors[i]) { const j = d.regionIndex.get(n); if (j !== undefined && st.regions[j].owner !== c.id && strategicRegionOf(n) === sr) borderRegions.add(j); }
  });
  s += 0.5 * borderRegions.size;
  for (const o of Object.values(st.countries)) {
    if (!o.alive || o.id === c.id || homeRegion(o) !== sr) continue;
    if (o.overlord === c.id) s += 3;
    if (allied(st, c.id, o.id)) s += 2;
    if (rivals(st, c.id, o.id)) s += 2;
  }
  return s;
}

/** Yearly (staggered): trims interests beyond the slots; AI countries declare interests where their stake is largest. */
export function interestsMonth(st: GameState): void {
  let inf: ReturnType<typeof influenceTable> | undefined; // INFLUENCE-01: interests fit beside the other commitments
  for (const c of Object.values(st.countries)) {
    if (!c.alive || c.decentralized) { if (c.interests) delete c.interests; continue; }
    if ((st.tick + hash(`${c.id}|interest`)) % 12 !== 0) continue;
    const slots = interestSlots(st, c);
    if (c.interests) { c.interests = c.interests.filter((x) => x !== homeRegion(c)).slice(0, slots); if (!c.interests.length) delete c.interests; }
    if (c.id === st.player) continue;
    const ranked = STRATEGIC_IDS.filter((sr) => sr !== homeRegion(c)).map((sr) => ({ sr, s: stake(st, c, sr) })).filter((x) => x.s >= 2).sort((a, b) => b.s - a.s || a.sr.localeCompare(b.sr)).slice(0, Math.min(slots, interestRoom(st, c, inf ??= influenceTable(st)))).map((x) => x.sr);
    if (ranked.length) c.interests = ranked; else delete c.interests;
  }
}
