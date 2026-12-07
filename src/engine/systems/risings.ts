// REVOLT-02: risings recorded in history (Historical Mode only; data: historical_events.json `recorded_risings`).
//
// On its recorded date a rising breaks out as a REVOLT-01 revolution does, but where and as what the record says: a
// rebel state with the recorded name, programme and leader takes the recorded regions of the government's country
// and fights a civil war against it. The fighting is the ordinary war. Dated milestones give the rebels a new capital
// (they take the region from the government) or take their capital from them. In Historical Mode (military.ts) the
// rebels' capital holds out until the record says it falls (`recordedStand`), and the war ends on the recorded date
// with the recorded winner, with no AI peace before, as for the recorded civil wars of 1836; a war the government won
// ends earlier only if the rebels hold no ground. Sandbox Mode has no recorded risings: its revolutions come from the
// REVOLT-01 clock.
import { data } from '../data/db';
import type { LawGroup, RecordedRising } from '../data/dbTypes';
import type { GameState } from '../types';
import { clamp, dateToTick, log } from '../core';
import { coreNationOf } from './population';
import { raiseRebels } from './revolution';

/** The rebel state of a running recorded rising, with its war (undefined once the war is over). */
export function risingWar(st: GameState, id: string) {
  const w = st.wars.find((x) => x.id === id && x.kind === 'civil');
  const rebel = w ? st.countries[w.attackers.leader] : undefined;
  return w && rebel?.alive && rebel.kind === 'rebel' ? { w, rebel } : undefined;
}

export function startRecordedRising(st: GameState, x: RecordedRising): string | null {
  const c = st.countries[x.country];
  if (!c?.alive) return null;
  const regs = x.regions.map((id) => st.regions[data().regionIndex.get(id) ?? -1]).filter((r) => r && r.owner === c.id && r.controller === c.id);
  const nation = coreNationOf(st, c);
  if (!regs.length || !nation) {
    log(st, { type: 'revolution', text: `${x.name} does not break out: ${c.name} no longer holds the regions where it began.`, textVi: `${x.name} không nổ ra: ${c.nameVi} không còn giữ vùng nơi nó bắt đầu.`, actors: [c.id] });
    return null;
  }
  const laws = (Object.entries(x.rebel.laws) as [LawGroup, string][]).filter(([g, v]) => c.laws[g] !== v);
  const L = x.rebel.leader;
  return raiseRebels(st, c, regs, nation, laws, {
    id: x.id, war: x.name, names: { en: x.rebel.name_en, vi: x.rebel.name_vi },
    leader: L ? { name: L.name, born: L.born, since: st.date.y, historical: true, diesOn: L.died ?? null, ...(L.title_en ? { title: L.title_en } : {}), ...(L.title_vi ? { titleVi: L.title_vi } : {}) } : undefined,
    heir: x.rebel.heir ? { name: x.rebel.heir.name, born: x.rebel.heir.born, female: !!x.rebel.heir.female } : undefined,
  });
}

/** A dated milestone of a running rising: the rebels take a region from the government and make it their capital,
 * or the government retakes their capital (they then rule from the most populous region they still hold). */
export function risingMilestone(st: GameState, x: RecordedRising, m: NonNullable<RecordedRising['milestones']>[number]): boolean {
  const run = risingWar(st, x.id);
  const r = st.regions[data().regionIndex.get(m.region) ?? -1];
  if (!run || !r) return false;
  const { rebel } = run; const c = st.countries[x.country];
  const name = data().region.get(r.id)?.name ?? r.id;
  if (m.type === 'capital_taken') {
    if (r.owner !== x.country || r.controller !== x.country) return false;
    r.controller = rebel.id; rebel.capital = r.id;
    r.devastation = clamp(r.devastation + 0.08, 0, 0.6); // as a region taken in battle
    log(st, { type: 'war', text: `${rebel.name} takes ${name} from ${c?.name ?? x.country} and makes it its capital.`, textVi: `${rebel.nameVi} chiếm ${name} của ${c?.nameVi ?? x.country} và lấy làm kinh đô.`, actors: [rebel.id, x.country] });
    return true;
  }
  if (r.controller !== rebel.id) return false;
  r.controller = r.owner;
  r.devastation = clamp(r.devastation + 0.08, 0, 0.6);
  const left = st.regions.filter((o) => o.controller === rebel.id).sort((a, b) => b.pop - a.pop);
  if (rebel.capital === r.id && left.length) rebel.capital = left[0].id;
  log(st, { type: 'war', text: `${c?.name ?? x.country} retakes ${name}, the capital of ${rebel.name}.`, textVi: `${c?.nameVi ?? x.country} chiếm lại ${name}, kinh đô của ${rebel.nameVi}.`, actors: [x.country, rebel.id] });
  return true;
}

/** Monthly (events system, Historical Mode): risings that break out this month and milestones that fall in it. */
export function risingsMonth(st: GameState): void {
  for (const x of data().db.risings ?? []) {
    if (dateToTick(x.start) === st.tick && !st.firedEvents.includes(x.id)) {
      st.firedEvents.push(x.id);
      startRecordedRising(st, x);
    }
    for (const m of x.milestones ?? []) if (dateToTick(m.date) === st.tick) risingMilestone(st, x, m);
  }
}
