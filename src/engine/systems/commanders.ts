// MIL-02: generals and battle reports (V3 reference: commanders with traits lead the battles of a front; original
// rules, names and numbers). Generals are deterministic — names and traits come from a hash of the country and a
// counter, never from the simulation RNG — so adding them leaves every seeded campaign's random sequence intact.
import { data } from '../data/db';
import { log } from '../core';
import type { Country, GameState, War } from '../types';

export interface General { id: string; name: string; rank: 1 | 2 | 3; traits: string[]; xp: number; born: number; battles: number; wins: number; historical?: boolean }
export interface BattleReport { tick: number; region: string; naval?: boolean; att: string; def: string; attGen?: string; defGen?: string; attLoss: number; defLoss: number; winner: 'a' | 'd' }

/** Traits: offence and defence bonuses (share of battle effectiveness), casualty factor, rarity weight. */
export const TRAITS: Record<string, { vi: string; en: string; off: number; def: number; cas: number; w: number }> = {
  cautious: { vi: 'Thận trọng', en: 'Cautious', off: -0.03, def: 0.08, cas: 0.9, w: 3 },
  reckless: { vi: 'Liều lĩnh', en: 'Reckless', off: 0.1, def: -0.05, cas: 1.25, w: 3 },
  offensive_doctrine: { vi: 'Sở trường tấn công', en: 'Expert offensive planner', off: 0.1, def: 0, cas: 1, w: 2 },
  defensive_doctrine: { vi: 'Sở trường phòng ngự', en: 'Expert defensive strategist', off: 0, def: 0.1, cas: 1, w: 2 },
  logistician: { vi: 'Bậc thầy hậu cần', en: 'Logistics expert', off: 0.03, def: 0.03, cas: 0.9, w: 2 },
  popular: { vi: 'Được lính mến', en: 'Popular commander', off: 0.04, def: 0.04, cas: 1, w: 2 },
  brilliant: { vi: 'Thiên tài quân sự', en: 'Military genius', off: 0.15, def: 0.12, cas: 0.95, w: 0.5 },
  incompetent: { vi: 'Bất tài', en: 'Incompetent', off: -0.1, def: -0.08, cas: 1.15, w: 1.5 },
  colonial_veteran: { vi: 'Cựu binh thuộc địa', en: 'Colonial veteran', off: 0.05, def: 0.02, cas: 0.95, w: 1.5 },
};

/** Original surname pools by culture family (common names of the period; no specific historical person). */
const NAMES: Record<string, string[]> = {
  germanic: ['Albrecht von Hagen', 'Friedrich Steinmetz', 'Karl Wendt', 'Otto Brandis', 'Heinrich Falk', 'Wilhelm Roth', 'Johann Kessler', 'Thomas Ashby', 'George Whitfield', 'Henry Langley', 'Edward Marsh', 'William Hale', 'Jan de Vries', 'Pieter Bakker', 'Erik Lindqvist'],
  romance: ['Louis Mercier', 'Jean Duval', 'Henri Lacoste', 'Antonio Ferri', 'Giuseppe Lombardi', 'Carlo Rinaldi', 'Diego Navarro', 'Manuel Ortega', 'Francisco Ibarra', 'João Pereira', 'Miguel Sousa', 'Ion Popescu'],
  slavic: ['Ivan Sokolov', 'Pyotr Volkov', 'Nikolai Orlov', 'Mikhail Belov', 'Aleksei Zaitsev', 'Jan Nowak', 'Tomasz Wiśniewski', 'Josef Novák', 'Milan Petrović', 'Stefan Dimitrov'],
  turkic: ['Mehmed Pasha', 'Ali Rıza Pasha', 'Hasan Bey', 'Osman Nuri', 'Ahmed Muhtar', 'Yusuf Ziya', 'Kemal Bey', 'Ismail Hakkı'],
  semitic: ['Ibrahim al-Masri', 'Ahmad Rashid', 'Mahmud Sami', 'Yusuf Kamil', 'Abd al-Qadir', 'Salim Haddad'],
  iranian: ['Mirza Hosein Khan', 'Abbas Qoli Khan', 'Rostam Beg', 'Hasan Ali Khan', 'Mohammad Vali Khan'],
  indo_aryan: ['Ram Singh', 'Gulab Singh', 'Hari Rao', 'Madho Rao', 'Ranjit Singh Sandhu', 'Bhairav Thapa'],
  dravidian: ['Krishna Iyer', 'Venkata Rao', 'Muthu Pillai', 'Ramaswamy Nair'],
  sino_tibetan: ['Zeng Guoliang', 'Li Hongwen', 'Zuo Zongxian', 'Wang Dexiang', 'Liu Mingchuan', 'Feng Zicai', 'Zhang Shuren', 'Hu Linjun'],
  japonic: ['Saigō Tadamichi', 'Yamada Akiyoshi', 'Ōyama Kenji', 'Nogi Masaharu', 'Kuroki Tamemoto', 'Katsura Tarō'],
  koreanic: ['Kim Yun-sik', 'Yi Kyŏng-ha', 'Pak Chŏng-yang', 'Hong Kye-hun'],
  austroasiatic: ['Nguyễn Tri Phúc', 'Hoàng Kế Thành', 'Lê Văn Đức', 'Trần Văn Thành', 'Phạm Văn Nghị', 'Tôn Thất Hiệp', 'Nguyễn Văn Tường', 'Đoàn Văn Thọ'],
  tai: ['Chao Phraya Bodin', 'Phraya Si Sahathep', 'Chao Phraya Mahasena', 'Phraya Surin'],
  austronesian: ['Datu Ampuan', 'Pangeran Suryo', 'Raden Mas Sastro', 'Tengku Hamid', 'Andrés Bonifacio Cruz'],
  niger_congo: ['Kwame Asante', 'Osei Bonsu', 'Mansa Keita', 'Samori Kouyaté', 'Oba Adeyemi', 'Shaka Ndlovu', 'Mbeki Dlamini'],
  cushitic: ['Ras Alula Engida', 'Dejazmach Kassa', 'Fitawrari Habte'],
  generic: ['Commander Alvarez', 'Commander Hassan', 'Commander Okoro', 'Commander Petrov', 'Commander Tanaka', 'Commander Silva'],
};

const hash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h; };
function familyOf(st: GameState, c: Country): string {
  const d = data(); const r = st.regions[d.regionIndex.get(c.capital) ?? -1];
  const fam = r ? d.db.cultures.find((x) => x.id === r.culture)?.family : undefined;
  if (!fam) return 'generic';
  if (fam === 'celtic' || fam === 'uralic' || fam === 'baltic') return 'germanic';
  if (fam === 'hellenic' || fam === 'albanian' || fam === 'armenian' || fam === 'kartvelian' || fam === 'caucasian') return 'slavic';
  if (fam === 'mongolic' || fam === 'tungusic') return 'sino_tibetan';
  if (fam === 'berber' || fam === 'afroasiatic') return 'semitic';
  if (fam === 'nilo_saharan' || fam === 'khoe') return 'niger_congo';
  return NAMES[fam] ? fam : 'generic';
}

/** Design parameters: one general per this many soldiers (at most `max`), retirement age, battle effect scale. */
export const GENERALS = { perManpower: 80000, max: 8, retireAge: 68, effect: 1 } as const;

function newGeneral(st: GameState, c: Country, n: number): General {
  const pool = NAMES[familyOf(st, c)];
  const h = hash(`${c.id}#${n}`);
  const name = pool[h % pool.length];
  const traitIds = Object.keys(TRAITS); const tot = traitIds.reduce((s, t) => s + TRAITS[t].w, 0);
  const pick = (x: number) => { let r = (x % 10000) / 10000 * tot; for (const t of traitIds) { r -= TRAITS[t].w; if (r <= 0) return t; } return traitIds[0]; };
  const t1 = pick(hash(`${c.id}#${n}#t1`)); const t2 = pick(hash(`${c.id}#${n}#t2`));
  const traits = [...new Set([t1, ...(h % 3 === 0 ? [t2] : [])])].filter((t, _, a) => !(t === 'brilliant' && a.includes('incompetent')));
  return { id: `${c.id}_g${n}`, name, rank: 1, traits, xp: 0, born: st.date.y - 38 - (h % 15), battles: 0, wins: 0 };
}

/**
 * MIL-02b (CG-73): a historical commander of this country who is of serving age now and has not served yet
 * (army commanders only; deterministic: the eldest eligible first). Their rank and traits come from the research
 * pack's gameplay hints.
 */
function historicalGeneral(st: GameState, c: Country): General | null {
  const y = st.date.y;
  const used = new Set([...(c.generals ?? []).map((g) => g.name), ...(c.generalsUsed ?? [])]);
  const cand = (data().db.historical_generals ?? []).filter((h) => h.country === c.id && !h.naval && !used.has(h.name) && y - h.born >= 35 && y - h.born < GENERALS.retireAge && (h.died === null || y < h.died)).sort((a, b) => a.born - b.born || a.name.localeCompare(b.name));
  const h = cand[0]; if (!h) return null;
  (c.generalsUsed ??= []).push(h.name);
  const traits = h.traits.filter((t) => TRAITS[t]);
  return { id: `${c.id}_h${(c.generalsUsed.length)}`, name: h.name, rank: Math.min(3, Math.max(1, h.rank - 1)) as 1 | 2 | 3, traits: traits.length ? traits : ['popular'], xp: h.rank >= 3 ? 8 : 3, born: h.born, battles: 0, wins: 0, historical: true };
}

/** Monthly: keep each army's roster in step with its size; retire the old. */
export function commandersMonth(st: GameState): void {
  for (const c of Object.values(st.countries)) {
    if (!c.alive || c.decentralized) { if (c.generals) delete c.generals; if (c.admirals) delete c.admirals; continue; }
    const want = Math.max(1, Math.min(GENERALS.max, Math.ceil(c.army.manpower / GENERALS.perManpower)));
    c.generals ??= [];
    const died = (g: General) => g.historical && (data().db.historical_generals ?? []).some((h) => h.name === g.name && h.died !== null && st.date.y >= h.died);
    c.generals = c.generals.filter((g) => st.date.y - g.born < GENERALS.retireAge && !died(g));
    c.generalSeq ??= 0;
    while (c.generals.length < want) c.generals.push(historicalGeneral(st, c) ?? newGeneral(st, c, ++c.generalSeq));
    if (c.generals.length > want + 2) c.generals = [...c.generals].sort((a, b) => b.xp - a.xp).slice(0, want + 2);
    admiralsMonth(st, c);
  }
}

// NAVY-01: admirals (V3 reference: fleets are led by admirals; original rules and numbers). Same deterministic
// scheme as the generals: historical admirals of CG-73 first, then hash-named officers; no simulation RNG.
/** Design parameters: one admiral per this many ships (at most `max`; none below `minShips`), retirement age. */
export const ADMIRALS = { perShips: 25, max: 4, minShips: 2, retireAge: 70 } as const;

function historicalAdmiral(st: GameState, c: Country): General | null {
  const y = st.date.y;
  const used = new Set([...(c.admirals ?? []).map((g) => g.name), ...(c.admiralsUsed ?? [])]);
  const h = (data().db.historical_generals ?? []).filter((x) => x.country === c.id && x.naval && !used.has(x.name) && y - x.born >= 35 && y - x.born < ADMIRALS.retireAge && (x.died === null || y < x.died)).sort((a, b) => a.born - b.born || a.name.localeCompare(b.name))[0];
  if (!h) return null;
  (c.admiralsUsed ??= []).push(h.name);
  const traits = h.traits.filter((t) => TRAITS[t]);
  return { id: `${c.id}_ha${c.admiralsUsed.length}`, name: h.name, rank: Math.min(3, Math.max(1, h.rank - 1)) as 1 | 2 | 3, traits: traits.length ? traits : ['cautious'], xp: h.rank >= 3 ? 8 : 3, born: h.born, battles: 0, wins: 0, historical: true };
}

function newAdmiral(st: GameState, c: Country, n: number): General {
  const g = newGeneral(st, c, 1000 + n); // distinct hash stream from the generals
  return { ...g, id: `${c.id}_a${n}` };
}

/** Monthly (inside commandersMonth): keep each navy's admirals in step with its size; retire the old. */
export function admiralsMonth(st: GameState, c: Country): void {
  const want = c.navy.strength < ADMIRALS.minShips ? 0 : Math.max(1, Math.min(ADMIRALS.max, Math.ceil(c.navy.strength / ADMIRALS.perShips)));
  if (!want && !c.admirals?.length) return;
  c.admirals ??= [];
  const hist = data().db.historical_generals ?? [];
  c.admirals = c.admirals.filter((g) => st.date.y - g.born < ADMIRALS.retireAge && !(g.historical && hist.some((h) => h.name === g.name && h.died !== null && st.date.y >= h.died)));
  c.admiralSeq ??= 0;
  while (c.admirals.length < want) c.admirals.push(historicalAdmiral(st, c) ?? newAdmiral(st, c, ++c.admiralSeq));
  if (c.admirals.length > want + 1) c.admirals = [...c.admirals].sort((a, b) => b.xp - a.xp || a.id.localeCompare(b.id)).slice(0, want + 1);
}

/** The best admiral among a side's members (deterministic: skill, then id). */
export function leadAdmiral(st: GameState, ids: string[]): { g: General; c: string } | null {
  let best: { g: General; c: string } | null = null;
  for (const id of ids) for (const g of st.countries[id]?.admirals ?? []) if (!best || skill(g) > skill(best.g) || (skill(g) === skill(best.g) && g.id < best.g.id)) best = { g, c: id };
  return best;
}
/** Fleet effectiveness of an admiral (offence and defence traits both count at sea); no admiral fights worse. */
export function admiralFactor(g: General | undefined): number {
  if (!g) return 0.95;
  const t = g.traits.reduce((s, x) => s + ((TRAITS[x]?.off ?? 0) + (TRAITS[x]?.def ?? 0)) / 2, 0);
  return 1 + t + (g.rank - 1) * 0.04;
}

/** Design parameters of a monthly fleet engagement: ships each side needs, loser and winner losses (share of ships). */
export const NAVAL_BATTLE = { minShips: 3, loserLoss: 0.05, winnerLoss: 0.015 } as const;

/**
 * NAVY-01: one fleet engagement per war month when both sides keep a fleet. Deterministic (no RNG): the stronger
 * effective fleet wins; losses scale with how close the fight was. Losses are shared by ship count; navies rebuild
 * toward their targets through militaryMonth. Returns the winning side, or null when no engagement happened.
 */
export function navalEngagement(st: GameState, w: War, A: string[], D: string[], navOf: (c: Country) => number): 'a' | 'd' | null {
  const ships = (ids: string[]) => ids.reduce((s, m) => s + (st.countries[m]?.navy.strength ?? 0), 0);
  if (ships(A) < NAVAL_BATTLE.minShips || ships(D) < NAVAL_BATTLE.minShips) return null;
  const aa = leadAdmiral(st, A), ad = leadAdmiral(st, D);
  const fa = A.reduce((s, m) => s + navOf(st.countries[m]), 0) * admiralFactor(aa?.g);
  const fd = D.reduce((s, m) => s + navOf(st.countries[m]), 0) * admiralFactor(ad?.g);
  if (fa <= 0 && fd <= 0) return null;
  const win: 'a' | 'd' = fa >= fd ? 'a' : 'd';
  const close = Math.min(fa, fd) / Math.max(fa, fd, 1e-9); // 0 = one-sided, 1 = even
  const lose = (ids: string[], share: number) => {
    const tot = ships(ids); let lost = 0;
    for (const m of ids) { const c = st.countries[m]; const x = c.navy.strength * share; c.navy.strength = Math.max(0, c.navy.strength - x); lost += x; }
    return tot > 0 ? lost : 0;
  };
  const lA = lose(A, win === 'a' ? NAVAL_BATTLE.winnerLoss * close : NAVAL_BATTLE.loserLoss * (0.5 + 0.5 * close));
  const lD = lose(D, win === 'd' ? NAVAL_BATTLE.winnerLoss * close : NAVAL_BATTLE.loserLoss * (0.5 + 0.5 * close));
  for (const [g, won] of [[aa?.g, win === 'a'], [ad?.g, win === 'd']] as const) {
    if (!g) continue;
    g.battles++; g.xp += won ? 2 : 1; if (won) g.wins++;
    const next = g.rank === 1 && g.xp >= 8 ? 2 : g.rank === 2 && g.xp >= 20 ? 3 : g.rank;
    if (next !== g.rank) g.rank = next as 1 | 2 | 3;
  }
  (w.reports ??= []).push({ tick: st.tick, region: '', naval: true, att: A[0], def: D[0], attGen: aa?.g.name, defGen: ad?.g.name, attLoss: Math.round(lA * 10) / 10, defLoss: Math.round(lD * 10) / 10, winner: win });
  if (w.reports.length > 12) w.reports.splice(0, w.reports.length - 12);
  w.navalWins = { a: (w.navalWins?.a ?? 0) + (win === 'a' ? 1 : 0), d: (w.navalWins?.d ?? 0) + (win === 'd' ? 1 : 0) };
  return win;
}

/** The best general of a side's lead country for a battle (deterministic: rank, experience, id). */
export function leadGeneral(st: GameState, ids: string[]): { g: General; c: string } | null {
  for (const id of ids) {
    const gs = st.countries[id]?.generals; if (!gs?.length) continue;
    const g = [...gs].sort((a, b) => skill(b) - skill(a) || a.id.localeCompare(b.id))[0];
    return { g, c: id };
  }
  return null;
}
export const skill = (g: General) => g.rank * 0.5 + g.xp * 0.05 + g.traits.reduce((s, t) => s + (TRAITS[t]?.off ?? 0) + (TRAITS[t]?.def ?? 0), 0) * 5;
/** Battle multipliers of a general attacking or defending. */
export function generalFactor(g: General | undefined, attacking: boolean): number {
  if (!g) return 0.95; // an army with no commander fights worse
  const t = g.traits.reduce((s, x) => s + (attacking ? TRAITS[x]?.off ?? 0 : TRAITS[x]?.def ?? 0), 0);
  return 1 + GENERALS.effect * (t + (g.rank - 1) * 0.04);
}
export const casualtyFactor = (g: General | undefined) => (g ? g.traits.reduce((s, x) => s * (TRAITS[x]?.cas ?? 1), 1) : 1.05);

/** After a battle: experience, promotion, and a report kept on the war (latest 12). */
export function recordBattle(st: GameState, w: War, rep: BattleReport, attG?: General, defG?: General): void {
  for (const [g, won] of [[attG, rep.winner === 'a'], [defG, rep.winner === 'd']] as const) {
    if (!g) continue;
    g.battles++; g.xp += won ? 2 : 1; if (won) g.wins++;
    const next = g.rank === 1 && g.xp >= 8 ? 2 : g.rank === 2 && g.xp >= 20 ? 3 : g.rank;
    if (next !== g.rank) { g.rank = next as 1 | 2 | 3; }
  }
  (w.reports ??= []).push(rep);
  if (w.reports.length > 12) w.reports.splice(0, w.reports.length - 12);
  if (st.player && (rep.att === st.player || rep.def === st.player) && (rep.attLoss + rep.defLoss) > 20000) {
    const rn = data().region.get(rep.region)?.name ?? rep.region;
    log(st, { type: 'war', text: `Battle of ${rn}: ${rep.winner === 'a' ? st.countries[rep.att]?.name : st.countries[rep.def]?.name} wins.`, textVi: `Trận ${rn}: ${rep.winner === 'a' ? st.countries[rep.att]?.nameVi : st.countries[rep.def]?.nameVi} thắng.`, actors: [rep.att, rep.def] });
  }
}
export const RANK_VI = ['', 'Thiếu tướng', 'Trung tướng', 'Đại tướng'] as const;
export const ADM_RANK_VI = ['', 'Chuẩn đô đốc', 'Phó đô đốc', 'Đô đốc'] as const;
