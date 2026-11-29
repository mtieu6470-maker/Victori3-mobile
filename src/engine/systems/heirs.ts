// HEIR-01: the heir of a monarchy (V3 reference: the ruler's heir is shown with the ruler). Read-only: the next
// historical ruler of the country's records after the current one, while the country is a monarchy and its current
// ruler is the recorded one. No state change.
import type { Country, GameState } from '../types';
import { data } from '../data/db';

export interface Heir { name: string; born: number | null; accedes: string }

export function heirOf(st: GameState, c: Country): Heir | null {
  if (c.laws.governance !== 'monarchy' || !c.leader?.historical) return null;
  const recs = data().db.leaders[c.id] ?? [];
  // the record in force now (leader names in the state may carry extra given names, e.g. "Minh Mạng (Nguyễn Phúc Đảm)")
  const now = `${st.date.y}-${String(st.date.m).padStart(2, '0')}-01`;
  const i = recs.findIndex((r) => r.from <= now && now < r.to && c.leader.name.startsWith(r.name)); if (i < 0) return null;
  const n = recs[i + 1]; if (!n || n.governance !== 'monarchy' || n.after_regime_change) return null;
  const by = n.born ? Number(n.born.slice(0, 4)) : null;
  if (by !== null && by > st.date.y) return null; // not born yet
  return { name: n.name, born: by, accedes: n.from };
}
