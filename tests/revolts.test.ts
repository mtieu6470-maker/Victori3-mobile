// REVOLT-01: local uprisings from radicalism, poverty and hunger.
import { describe, expect, it } from 'vitest';
import { loadNodeData } from '../src/engine/node';
import { createGame } from '../src/engine/init';
import { execute } from '../src/engine/commands';
import { serialize, deserialize } from '../src/engine/save';
import { validateNestedState } from '../src/engine/stateContract';
import { refreshPopulationState } from '../src/engine/systems/populationCohorts';
import { REVOLT, revoltChance, revoltFactor, revoltsMonth, revoltsOf, causeOf, concessionCost } from '../src/engine/systems/revolts';

loadNodeData();
const hot = (st: ReturnType<typeof createGame>, id: string) => { const r = st.regions.find((x) => x.owner === id && x.id !== st.countries[id].capital)!; r.radical = 0.9; r.sol = 0.1; (r as any).famine = 0.5; return r; };
const until = (st: ReturnType<typeof createGame>, c: string, n = 60) => { for (let i = 0; i < n && !revoltsOf(st, c).length; i++) { st.tick++; revoltsMonth(st); } return revoltsOf(st, c)[0]; };

describe('REVOLT-01 uprisings', () => {
  it('the chance is zero when calm and grows with radicals, hunger and poverty; the cause follows the state', () => {
    const st = createGame({ mode: 'sandbox', seed: 1, player: null }); const r = st.regions[0];
    r.radical = REVOLT.threshold; expect(revoltChance(r)).toBe(0);
    r.radical = 0.5; r.sol = 0.6; (r as any).famine = 0; const a = revoltChance(r);
    r.sol = 0.1; const b = revoltChance(r); (r as any).famine = 0.5; const c = revoltChance(r); r.radical = 0.8; const d = revoltChance(r);
    expect(a).toBeGreaterThan(0); expect(b).toBeGreaterThan(a); expect(c).toBeGreaterThan(b); expect(d).toBeGreaterThan(c);
    expect(causeOf(r)).toBe('hunger'); (r as any).famine = 0; r.nationalism = 0.6; expect(causeOf(r)).toBe('nationalist');
  });
  it('a hot state rises; output falls; the AI answers; the game\'s random stream is untouched', () => {
    const st = createGame({ mode: 'sandbox', seed: 3, player: null }); const r = hot(st, 'FRA'); const rng = JSON.stringify(st.rng);
    const v = until(st, 'FRA'); expect(v).toBeDefined(); expect(v.region).toBe(r.id);
    expect(JSON.stringify(st.rng)).toBe(rng);
    expect(revoltFactor(st, r.id)).toBeLessThan(1); expect(revoltFactor(st, st.countries.FRA.capital)).toBe(1);
    refreshPopulationState(st); // stepMonth does this at the end of every month
    expect(() => validateNestedState(JSON.parse(JSON.stringify(st)))).not.toThrow();
    const fresh = createGame({ mode: 'sandbox', seed: 3, player: null }); fresh.revolts = [{ ...v }]; // a clean clock for the save round trip
    expect(deserialize(serialize(fresh)).revolts?.[0].id).toBe(v.id);
    st.tick++; revoltsMonth(st); expect(revoltsOf(st, 'FRA').find((x) => x.id === v.id)).toBeUndefined(); // answered
  });
  it('the player concedes (money, calmer state) or represses (people, legitimacy, angrier neighbours); unanswered, the local forces repress', () => {
    const st = createGame({ mode: 'sandbox', seed: 3, player: 'FRA' }); const c = st.countries.FRA; const r = hot(st, 'FRA'); c.treasury = 1e12;
    const v = until(st, 'FRA'); const t0 = c.treasury, rad0 = r.radical;
    expect(execute(st, { type: 'answer_revolt', revolt: v.id, how: 'concede' }).ok).toBe(true);
    expect(c.treasury).toBeCloseTo(t0 - concessionCost(c), 0); expect(r.radical).toBeLessThan(rad0); expect(revoltsOf(st, 'FRA')).toHaveLength(0);
    r.radical = 0.9; const w = until(st, 'FRA'); const pop0 = r.pop, leg0 = c.legitimacy;
    expect(execute(st, { type: 'answer_revolt', revolt: w.id, how: 'repress' }).ok).toBe(true);
    expect(r.pop).toBeLessThan(pop0); expect(c.legitimacy).toBeLessThan(leg0);
    expect(execute(st, { type: 'answer_revolt', revolt: 'nope', how: 'repress' }).ok).toBe(false);
    r.radical = 0.9; const x = until(st, 'FRA'); for (let i = 0; i < REVOLT.playerGrace; i++) { st.tick++; revoltsMonth(st); }
    expect(revoltsOf(st, 'FRA').find((y) => y.id === x.id)).toBeUndefined();
  });
});
