// POL-02: interest-group leaders and ideologies (V3 reference: each interest group is led by a character whose
// ideology adds stances on laws; original ideologies, names, stances and numbers). Deterministic: leaders are drawn
// from a hash of country, group and succession number — no simulation RNG — so seeded campaigns stay reproducible.
import type { Country, GameState, IG } from '../types';
import { IGS } from '../types';
import { log } from '../core';
import { data } from '../data/db';

export interface IGLeader { name: string; ideology: string; born: number; since: number; n: number; historical?: boolean }

/** Ideologies: stances on law values (+ endorses, − opposes), the interest groups that can hold them, the idea that
 * must be known first, and Vietnamese / English names. */
export const IDEOLOGIES: Record<string, { vi: string; en: string; igs: IG[]; tech?: string; countries?: string[]; stance: Record<string, number> }> = {
  royalist: { vi: 'Bảo hoàng', en: 'Royalist', igs: ['landowners', 'clergy', 'armed_forces', 'rural_folk', 'petty_bourgeoisie'], stance: { monarchy: 2, republic: -2, autocracy: 1, universal_suffrage: -1 } },
  traditionalist: { vi: 'Truyền thống', en: 'Traditionalist', igs: ['landowners', 'clergy', 'rural_folk'], stance: { traditionalism: 2, state_religion: 1, hereditary_bureaucrats: 1, laissez_faire: -1, secularism: -2 } },
  conservative: { vi: 'Bảo thủ', en: 'Conservative', igs: ['landowners', 'industrialists', 'petty_bourgeoisie', 'armed_forces', 'clergy'], stance: { oligarchy: 1, census_suffrage: 1, limited_press: 1, universal_suffrage: -1, graduated_tax: -1 } },
  liberal: { vi: 'Tự do', en: 'Liberal', igs: ['intelligentsia', 'industrialists', 'petty_bourgeoisie'], stance: { census_suffrage: 1, free_press: 2, censorship: -2, freedom_of_conscience: 1, guaranteed_liberties: 2, secret_police: -1 } },
  market_liberal: { vi: 'Tự do kinh tế', en: 'Market liberal', igs: ['industrialists', 'intelligentsia'], stance: { laissez_faire: 2, free_trade: 2, protectionism: -1, interventionism: -1, command_economy: -2 } },
  protectionist: { vi: 'Bảo hộ mậu dịch', en: 'Protectionist', igs: ['industrialists', 'landowners', 'petty_bourgeoisie', 'rural_folk'], stance: { protectionism: 2, free_trade: -2, mercantilism: 1 } },
  republican: { vi: 'Cộng hòa', en: 'Republican', igs: ['intelligentsia', 'petty_bourgeoisie', 'trade_unions', 'armed_forces'], stance: { republic: 2, monarchy: -2, universal_male_suffrage: 1 } },
  abolitionist: { vi: 'Bãi nô', en: 'Abolitionist', igs: ['intelligentsia', 'clergy', 'industrialists', 'rural_folk'], stance: { slavery: -3, serfdom: -2, free_labor: 1 } },
  slaver: { vi: 'Ủng hộ chế độ nô lệ', en: 'Pro-slavery', igs: ['landowners'], stance: { slavery: 3, free_labor: -1 } },
  nationalist: { vi: 'Dân tộc chủ nghĩa', en: 'Nationalist', igs: ['armed_forces', 'petty_bourgeoisie', 'intelligentsia', 'landowners'], tech: 'mass_politics', stance: { national_supremacy: 1, ethnostate: 1, multicultural: -2, mass_conscription: 1, closed_borders: 1 } },
  jingoist: { vi: 'Hiếu chiến', en: 'Jingoist', igs: ['armed_forces', 'industrialists'], stance: { professional_army: 1, mass_conscription: 1, militarized_police: 1, colonial_exploitation: 1 } },
  pacifist: { vi: 'Hòa bình', en: 'Pacifist', igs: ['intelligentsia', 'clergy', 'trade_unions', 'rural_folk'], stance: { mass_conscription: -2, militarized_police: -1, guaranteed_liberties: 1 } },
  reformer: { vi: 'Cải cách', en: 'Reformer', igs: ['intelligentsia', 'petty_bourgeoisie', 'trade_unions', 'rural_folk', 'clergy'], stance: { public_schools: 1, universal_male_suffrage: 1, poor_laws: 1, compulsory_primary_school: 1, public_health_insurance: 1 } },
  agrarian: { vi: 'Nông nghiệp', en: 'Agrarian', igs: ['rural_folk', 'landowners'], stance: { traditional_tenancy: 1, free_labor: 1, land_tax: -1, protectionism: 1, interventionism: 1 } },
  theocrat: { vi: 'Thần quyền', en: 'Theocrat', igs: ['clergy'], stance: { theocracy: 2, state_religion: 2, religious_schools: 2, secularism: -3, censorship: 1 } },
  socialist: { vi: 'Xã hội chủ nghĩa', en: 'Socialist', igs: ['trade_unions', 'intelligentsia'], tech: 'socialist_thought', stance: { interventionism: 2, graduated_tax: 2, wage_subsidies: 2, old_age_pension: 1, laissez_faire: -2, universal_suffrage: 1 } },
  communist: { vi: 'Cộng sản', en: 'Communist', igs: ['trade_unions', 'intelligentsia'], tech: 'socialist_thought', stance: { command_economy: 3, one_party_state: 1, monarchy: -2, laissez_faire: -3, state_religion: -2 } },
  anarchist: { vi: 'Vô chính phủ', en: 'Anarchist', igs: ['trade_unions', 'intelligentsia'], tech: 'socialist_thought', stance: { autocracy: -3, secret_police: -3, no_police: 1, censorship: -2 } },
  feminist: { vi: 'Nữ quyền', en: 'Feminist', igs: ['intelligentsia', 'trade_unions', 'petty_bourgeoisie'], tech: 'feminism', stance: { universal_suffrage: 2, women_in_workplace: 2, women_own_property: 1, legal_guardianship: -2 } },
  // VOTP-01 (V3 Voice of the People reference; original stances from the historical record): plebiscitary authoritarian
  // rule — strong executive confirmed by universal male suffrage plebiscites (1851, 1852, 1870) against the census
  // franchise of the July Monarchy and the 1850 restriction; state-led public works (Haussmann, railways); a
  // professional army; a controlled press. French only.
  bonapartist: { vi: 'Bonaparte', en: 'Bonapartist', igs: ['petty_bourgeoisie', 'armed_forces', 'rural_folk', 'industrialists'], countries: ['FRA'], stance: { autocracy: 2, monarchy: 1, universal_male_suffrage: 1, census_suffrage: -1, interventionism: 2, professional_army: 1, censorship: 1, free_press: -1, command_economy: -2 } },
  fascist: { vi: 'Phát xít', en: 'Fascist', igs: ['armed_forces', 'petty_bourgeoisie', 'industrialists'], tech: 'mass_politics', stance: { one_party_state: 2, secret_police: 2, ethnostate: 2, free_press: -2, universal_suffrage: -1 } },
};

/** Design parameters: weight of the leader's ideology in the group's approval; leaders' terms (years). */
export const IG_LEADER = { weight: 0.5, termMin: 12, termSpan: 14, fascistFrom: 1919, communistFrom: 1890 } as const;

const hash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h; };
const GIVEN = ['A.', 'B.', 'C.', 'D.', 'E.', 'F.', 'G.', 'H.', 'J.', 'K.', 'L.', 'M.', 'N.', 'P.', 'R.', 'S.', 'T.', 'V.'];

function available(st: GameState, c: Country, ig: IG): string[] {
  return Object.entries(IDEOLOGIES).filter(([k, d]) => d.igs.includes(ig) && (!d.tech || c.techs.includes(d.tech)) && (!d.countries || d.countries.includes(c.id))
    && (k !== 'fascist' || st.date.y >= IG_LEADER.fascistFrom) && (k !== 'communist' || st.date.y >= IG_LEADER.communistFrom)
    && (k !== 'slaver' || c.laws.labor === 'slavery') && (k !== 'abolitionist' || c.laws.labor === 'slavery' || c.laws.labor === 'serfdom' || st.date.y < 1870)).map(([k]) => k);
}

/** POL-02b (CG-75): a historical figure of this country and group, alive and of political age, not yet used. */
function historicalFigure(st: GameState, c: Country, ig: IG, n: number): IGLeader | null {
  const y = st.date.y; const used = new Set(c.figuresUsed ?? []);
  const f = (data().db.political?.figures ?? []).filter((x) => x.country === c.id && x.ig === ig && !used.has(x.name) && y - x.born >= 28 && y - x.born <= 75 && (x.died === null || y < x.died) && IDEOLOGIES[x.ideology]).sort((a, b) => a.born - b.born || a.name.localeCompare(b.name))[0];
  if (!f) return null;
  (c.figuresUsed ??= []).push(f.name);
  return { name: f.name, ideology: f.ideology, born: f.born, since: y, n, historical: true };
}

function pick(st: GameState, c: Country, ig: IG, n: number): IGLeader {
  const hf = historicalFigure(st, c, ig, n); if (hf) return hf;
  const opts = available(st, c, ig);
  // ideologies whose stances agree with the current laws are a little likelier (continuity), deterministic
  const h = hash(`${c.id}|${ig}|${n}`);
  const w = opts.map((k) => 1 + Math.max(0, Object.entries(IDEOLOGIES[k].stance).reduce((s, [law, v]) => s + (Object.values(c.laws).includes(law) ? v : 0), 0)) * 0.3);
  let r = (h % 10007) / 10007 * w.reduce((a, x) => a + x, 0); let ideology = opts[0] ?? 'conservative';
  for (let i = 0; i < opts.length; i++) { r -= w[i]; if (r <= 0) { ideology = opts[i]; break; } }
  const surname = c.generals?.length ? c.generals[h % c.generals.length].name.split(' ').slice(-1)[0] : c.name.split(' ')[0];
  return { name: `${GIVEN[h % GIVEN.length]} ${surname}`, ideology, born: st.date.y - 40 - (h % 20), since: st.date.y, n };
}

/** Yearly (January) and at start: each interest group gets a leader; a leader's term ends after some years. */
export function igLeadersMonth(st: GameState): void {
  if (st.date.m !== 1 && st.tick !== 0) return;
  for (const c of Object.values(st.countries)) {
    if (!c.alive || c.decentralized) { if (c.igLeaders) delete c.igLeaders; continue; }
    c.igLeaders ??= {};
    for (const ig of IGS) {
      const cur = c.igLeaders[ig];
      const term = cur ? IG_LEADER.termMin + (hash(`${c.id}|${ig}|${cur.n}|t`) % IG_LEADER.termSpan) : 0;
      const dead = cur?.historical && (data().db.political?.figures ?? []).some((x) => x.name === cur.name && x.died !== null && st.date.y >= x.died);
      if (cur && !dead && st.date.y - cur.since < term) continue;
      const next = pick(st, c, ig, (cur?.n ?? 0) + 1);
      if (cur && next.ideology !== cur.ideology && c.id === st.player) log(st, { type: 'politics', text: `New leader of the ${ig.replace(/_/g, ' ')}: ${next.name} (${IDEOLOGIES[next.ideology].en}).`, textVi: `Lãnh đạo mới của nhóm ${ig}: ${next.name} (${IDEOLOGIES[next.ideology].vi}).`, actors: [c.id] });
      c.igLeaders[ig] = next;
    }
  }
}

/** The leader's ideology stance on one law value (used inside igApproval). */
export function ideologyStance(c: Country, ig: IG, laws: Record<string, string>): number {
  const L = c.igLeaders?.[ig]; if (!L) return 0;
  const st = IDEOLOGIES[L.ideology]?.stance; if (!st) return 0;
  let a = 0; for (const v of Object.values(laws)) a += st[v] ?? 0;
  return a * IG_LEADER.weight;
}
