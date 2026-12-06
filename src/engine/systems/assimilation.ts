// ASSIM-01: cultural assimilation (V3 reference: pops of a non-primary culture slowly adopt the country's primary
// culture; schooling speeds it, a homeland and nationalism slow it). Original rules on the two-culture region model
// (culture + culture2 with share c2):
//   - a primary-culture region sheds its foreign minority (c2 shrinks);
//   - a foreign-culture region gains the primary culture as its minority, and the two swap once it passes half.
// Deterministic arithmetic, no RNG draws, no saved state beyond the region's culture fields.
import { DECREE, promoted } from './decrees';
import { data } from '../data/db';
import { S, type Country, type GameState, type Region } from '../types';
import { acceptanceOf } from './acceptance';
import { coreNationOf } from './population';

/** Monthly share assimilated at full rate (design parameter: ≈0.6% of the foreign population a year). */
export const ASSIM = { base: 0.0005, accepted: 0.5, homeland: 0.5, schools: { no_schools: 0.6, religious_schools: 1, public_schools: 1.4 } as Record<string, number>, minShare: 0.005 } as const;

const capitalCulture = (st: GameState, c: Country) => { const i = data().regionIndex.get(c.capital); return i === undefined ? undefined : st.regions[i].culture; };

/** Monthly assimilation rate of `culture` in region `r` owned by `c` (0 if the culture is primary or the owner is decentralized). */
export function assimilationRate(st: GameState, c: Country | undefined, r: Region, culture: string): number {
  if (!c?.alive || c.decentralized) return 0;
  const acc = acceptanceOf(st, c, culture, r.religion);
  if (acc === 'primary') return 0;
  const i = data().regionIndex.get(r.id);
  const homeland = i !== undefined && data().db.regions[i]?.culture === culture ? ASSIM.homeland : 1;
  const school = ASSIM.schools[c.laws.education ?? 'religious_schools'] ?? 1;
  return ASSIM.base * (0.5 + r.literacy) * school * (acc === 'accepted' ? ASSIM.accepted : 1) * homeland * (1 - r.nationalism) * (promoted(st, r) ? DECREE.assimilation : 1); // DECREE-01
}

export function assimilationMonth(st: GameState): void {
  const nation = data().cultureNation;
  const prim = new Map<string, { nation?: string; culture?: string }>();
  for (const r of st.regions) {
    const c = st.countries[r.owner];
    if (!c?.alive || c.decentralized) continue;
    let p = prim.get(c.id);
    if (!p) { p = { nation: coreNationOf(st, c), culture: capitalCulture(st, c) }; prim.set(c.id, p); }
    if (!p.culture) continue;
    const isPrimary = (cu: string) => cu === p!.culture || (!!p!.nation && nation.get(cu) === p!.nation);
    if (isPrimary(r.culture)) {
      // the foreign minority shrinks
      if (!r.culture2 || isPrimary(r.culture2)) continue;
      r.c2 -= r.c2 * assimilationRate(st, c, r, r.culture2);
      if (r.c2 < ASSIM.minShare) { r.culture2 = null; r.c2 = 0; }
      continue;
    }
    // a foreign majority: the primary culture grows as the minority (only if the minority slot is free or primary)
    if (r.culture2 && !isPrimary(r.culture2)) continue;
    const rate = assimilationRate(st, c, r, r.culture);
    if (rate <= 0) continue;
    if (!r.culture2) { r.culture2 = p.culture; r.c2 = 0; }
    r.c2 += (1 - r.c2) * rate;
    if (r.c2 >= 0.5) { const old = r.culture; r.culture = r.culture2!; r.culture2 = old; r.c2 = 1 - r.c2; }
  }
}

// REL-01: religious conversion (V3 reference: under a state religion, pops slowly convert to it; religious schools and
// a strong clergy speed it). Original rules on the two-religion region model (religion + religion2 with share r2),
// mirroring assimilation: a state-religion region sheds its minority; another region gains the state religion as its
// minority and the two swap past half. Freedom of conscience slows it; secularism stops it.
export const CONVERT = { base: 0.00015, church: { state_religion: 1, freedom_of_conscience: 0.4, secularism: 0 } as Record<string, number>, schools: { religious_schools: 1.3 } as Record<string, number>, clergy: 10, minShare: 0.005 } as const;

const capitalReligion = (st: GameState, c: Country) => { const i = data().regionIndex.get(c.capital); return i === undefined ? undefined : st.regions[i].religion; };

/** Monthly conversion rate of `religion` in region `r` owned by `c` (0 for the state religion or a secular state). */
export function conversionRate(st: GameState, c: Country | undefined, r: Region, religion: string): number {
  if (!c?.alive || c.decentralized || religion === capitalReligion(st, c)) return 0;
  const church = CONVERT.church[c.laws.church ?? 'state_religion'] ?? 0;
  if (!church) return 0;
  const clergy = Math.min(2, 0.5 + r.strata[S.clergy] * CONVERT.clergy);
  return CONVERT.base * church * (CONVERT.schools[c.laws.education] ?? 1) * clergy * (1 - 0.5 * r.nationalism) * (promoted(st, r) ? DECREE.conversion : 1); // DECREE-01
}

export function conversionMonth(st: GameState): void {
  const rel = new Map<string, string | undefined>();
  for (const r of st.regions) {
    const c = st.countries[r.owner];
    if (!c?.alive || c.decentralized) continue;
    if (!rel.has(c.id)) rel.set(c.id, capitalReligion(st, c));
    const state = rel.get(c.id);
    if (!state) continue;
    const r2 = r.r2 ?? 0;
    if (r.religion === state) {
      if (!r.religion2 || r.religion2 === state) continue;
      r.r2 = r2 - r2 * conversionRate(st, c, r, r.religion2);
      if (r.r2 < CONVERT.minShare) { r.religion2 = null; r.r2 = 0; }
      continue;
    }
    if (r.religion2 && r.religion2 !== state) continue;
    const rate = conversionRate(st, c, r, r.religion);
    if (rate <= 0) continue;
    if (!r.religion2) { r.religion2 = state; r.r2 = 0; }
    r.r2 = (r.r2 ?? 0) + (1 - (r.r2 ?? 0)) * rate;
    if (r.r2 >= 0.5) { const old = r.religion; r.religion = r.religion2!; r.religion2 = old; r.r2 = 1 - r.r2; }
  }
}
