// CULT-01: cultural acceptance and discrimination (V3 reference: the citizenship law decides which cultures are
// accepted; discriminated pops earn less, are more radical and turn to nationalism). Original rules:
//   ethnostate — only the primary (core-nation) culture; national supremacy — the primary culture's family;
//   cultural exclusion — its family or its religion; multicultural — everyone.
import { data } from '../data/db';
import type { Country, GameState, Region } from '../types';
import { coreNationOf } from './population';

export type Acceptance = 'primary' | 'accepted' | 'discriminated';
export const ACCEPT_VI: Record<Acceptance, string> = { primary: 'Văn hóa chính', accepted: 'Được chấp nhận', discriminated: 'Bị phân biệt' };
/** Effects on a fully discriminated region: SoL, radicalism and nationalism targets (design parameters). */
export const DISCRIMINATION = { sol: -0.03, radical: 0.03, nationalism: 0.05 } as const;

let fam: Map<string, string> | null = null;
const familyOf = (culture: string) => { if (!fam) fam = new Map(data().db.cultures.map((x) => [x.id, x.family])); return fam.get(culture); };

/** The capital's culture and religion (the reference for acceptance). */
function primaryOf(st: GameState, c: Country): { nation?: string; culture?: string; religion?: string } {
  const i = data().regionIndex.get(c.capital); const cap = i === undefined ? undefined : st.regions[i];
  return { nation: coreNationOf(st, c), culture: cap?.culture, religion: cap?.religion };
}

export function acceptanceOf(st: GameState, c: Country, culture: string, religion: string): Acceptance {
  const p = primaryOf(st, c);
  if (!p.culture || data().cultureNation.get(culture) === p.nation || culture === p.culture) return 'primary';
  const law = c.laws.citizenship ?? 'national_supremacy';
  if (law === 'multicultural') return 'accepted';
  if (law === 'ethnostate') return 'discriminated';
  const sameFamily = !!familyOf(culture) && familyOf(culture) === familyOf(p.culture);
  if (sameFamily) return 'accepted';
  if (law === 'cultural_exclusion' && religion === p.religion) return 'accepted';
  return 'discriminated';
}

/** Share of a region's population that is discriminated (main and secondary culture). */
export function discriminatedShare(st: GameState, c: Country | undefined, r: Region): number {
  if (!c || c.decentralized) return 0;
  let s = acceptanceOf(st, c, r.culture, r.religion) === 'discriminated' ? 1 - r.c2 : 0;
  if (r.culture2 && acceptanceOf(st, c, r.culture2, r.religion) === 'discriminated') s += r.c2;
  return s;
}
