// NAVY-CAL-01: AI naval share from strategic needs: landlocked = 0, cap, overseas, naval race, determinism.
import { describe, expect, it } from 'vitest';
import { loadNodeData } from '../src/engine/node';
import { createGame } from '../src/engine/init';
import { stepMonth } from '../src/engine/simulation';
import { NAVAL_NEED, navalNeed, navalRace, overseasShare } from '../src/engine/systems/navalNeed';
import { marketOf } from '../src/engine/systems/economy';
import { greatPowers } from '../src/engine/systems/diplomacy';
import { historicalBias } from '../src/engine/historical';

loadNodeData();
const need = (st: ReturnType<typeof createGame>, id: string) => navalNeed(st, st.countries[id], marketOf(st, st.countries[id]), historicalBias(st, st.countries[id], 'naval'), greatPowers(st));

describe('NAVY-CAL-01 naval need', () => {
  it('landlocked countries want no navy; every share is within the cap', () => {
    const st = createGame({ mode: 'historical', seed: 1, player: null });
    stepMonth(st);
    const landlocked = Object.values(st.countries).filter((c) => c.alive && !c.decentralized && !st.regions.some((r) => r.owner === c.id && r.coastal));
    expect(landlocked.length).toBeGreaterThan(0);
    for (const c of landlocked) expect(need(st, c.id).share).toBe(0);
    for (const c of Object.values(st.countries)) if (c.alive) { const s = need(st, c.id).share; expect(s).toBeGreaterThanOrEqual(0); expect(s).toBeLessThanOrEqual(NAVAL_NEED.cap); }
  });

  it('overseas share counts population unreachable from the capital over own land', () => {
    const st = createGame({ mode: 'historical', seed: 1, player: null });
    expect(overseasShare(st, st.countries.GBR)).toBeGreaterThan(0.1); // Ireland is not reachable by land, nor the colonies
    const land = Object.values(st.countries).find((c) => c.alive && !st.regions.some((r) => r.owner === c.id && r.coastal) && st.regions.filter((r) => r.owner === c.id).length === 1)!;
    expect(overseasShare(st, land)).toBe(0);
  });

  it('a larger rival navy creates race pressure; the leading navy feels none from smaller ones', () => {
    const st = createGame({ mode: 'historical', seed: 1, player: null });
    const gps = greatPowers(st);
    expect(navalRace(st, st.countries.GBR, gps, 1)).toBe(0);
    st.rivalries.push(['FRA', 'GBR'].sort().join('|'));
    expect(navalRace(st, st.countries.FRA, gps, 0)).toBeGreaterThan(0);
  });

  it('is deterministic: two identical games give the same navy targets', () => {
    const a = createGame({ mode: 'historical', seed: 3, player: null }), b = createGame({ mode: 'historical', seed: 3, player: null });
    for (let i = 0; i < 6; i++) { stepMonth(a); stepMonth(b); }
    for (const id of ['GBR', 'FRA', 'USA', 'RUS', 'PRU']) expect(a.countries[id].navy.target).toBe(b.countries[id].navy.target);
  }, 120_000);
});
