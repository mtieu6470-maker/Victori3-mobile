// NAVY-01: admirals, sea control, naval battles and blockades.
import { describe, expect, it } from 'vitest';
import { loadNodeData } from '../src/engine/node';
import { createGame } from '../src/engine/init';
import { declareWar } from '../src/engine/systems/diplomacy';
import { navalWarMonth, sidePower, NAVY, invasionTarget } from '../src/engine/systems/navalWar';
import { execute } from '../src/engine/commands';
import { militaryMonth } from '../src/engine/systems/military';
import { mod } from '../src/engine/mods';
import { stepMonth } from '../src/engine/simulation';
import { validateNestedState } from '../src/engine/stateContract';

loadNodeData();

describe('NAVY-01 war at sea', () => {
  it('navies get admirals in step with their size; historical admirals serve in their time', () => {
    const st = createGame({ mode: 'historical', seed: 1, player: 'GBR' });
    navalWarMonth(st);
    const gbr = st.countries.GBR;
    expect(gbr.navy.strength).toBeGreaterThan(NAVY.minShips);
    expect(gbr.admirals?.length).toBe(Math.min(NAVY.maxAdmirals, Math.ceil(gbr.navy.strength / NAVY.shipsPerAdmiral)));
    // a country without a navy has no admirals
    const noNavy = Object.values(st.countries).find((c) => c.alive && c.navy.strength < 1)!;
    expect(noNavy.admirals).toBeUndefined();
    // USA in 1850: David Farragut (born 1801) is of serving age
    const s2 = createGame({ mode: 'historical', seed: 1, player: 'USA' });
    s2.date.y = 1850; s2.countries.USA.navy.strength = 40;
    navalWarMonth(s2);
    expect(s2.countries.USA.admirals?.some((a) => a.name === 'David Farragut' && a.historical)).toBe(true);
    // he does not serve twice
    delete s2.countries.USA.admirals; navalWarMonth(s2);
    expect((s2.countries.USA.admirals as { name: string }[] | undefined)?.some((a) => a.name === 'David Farragut')).toBe(false);
  });

  it('a dominant navy wins sea control and blockades the enemy coast: trade, tariffs, exhaustion, war score', () => {
    const st = createGame({ mode: 'historical', seed: 1, player: 'GBR' });
    const w = declareWar(st, 'GBR', 'QNG', [{ by: 'GBR', type: 'treaty_port', target: 'QNG' }])!;
    navalWarMonth(st);
    expect(w.naval).toBeDefined();
    expect(w.naval!.control).toBeGreaterThan(NAVY.blockadeAt);
    expect(w.naval!.blockade).toBe('a');
    const q = st.countries.QNG;
    expect(q.warMods?.trade).toBeLessThan(0);
    expect(mod(q, 'tariff')).toBeLessThan(mod(st.countries.GBR, 'tariff'));
    const ex0 = q.warExhaustion; navalWarMonth(st);
    expect(q.warExhaustion).toBeGreaterThan(ex0);
    expect(() => validateNestedState(st)).not.toThrow();
    // peace lifts the blockade
    st.wars = st.wars.filter((x) => x !== w);
    navalWarMonth(st);
    expect(q.warMods).toBeUndefined();
  });

  it('evenly matched fleets fight battles that sink ships and are reported; deterministic, no RNG draws', () => {
    const run = () => {
      const st = createGame({ mode: 'historical', seed: 1, player: 'FRA' });
      st.countries.FRA.navy.strength = st.countries.FRA.navy.target = 40;
      st.countries.GBR.navy.strength = st.countries.GBR.navy.target = 45;
      const w = declareWar(st, 'FRA', 'GBR', [{ by: 'FRA', type: 'humiliate', target: 'GBR' }])!;
      const rng0 = JSON.stringify(st.rng);
      for (let i = 0; i < 24; i++) { st.tick++; navalWarMonth(st); }
      expect(JSON.stringify(st.rng)).toBe(rng0);
      return { battles: w.naval?.battles ?? 0, reports: w.naval?.reports ?? [], fra: st.countries.FRA.navy.strength, gbr: st.countries.GBR.navy.strength, adm: st.countries.FRA.admirals?.[0] };
    };
    const a = run(), b = run();
    expect(a).toEqual(b);
    expect(a.battles).toBeGreaterThan(0);
    expect(a.reports.length).toBeGreaterThan(0);
    expect(a.fra + a.gbr).toBeLessThan(85);
    expect(a.adm?.battles).toBeGreaterThan(0);
  });

  it('the stronger side power includes the admiral; monthly steps keep the state valid', () => {
    const st = createGame({ mode: 'historical', seed: 1, player: 'GBR' });
    declareWar(st, 'GBR', 'QNG', [{ by: 'GBR', type: 'treaty_port', target: 'QNG' }]);
    for (let i = 0; i < 3; i++) stepMonth(st);
    expect(sidePower(st, ['GBR']).power).toBeGreaterThan(sidePower(st, ['QNG']).power);
    expect(() => validateNestedState(st)).not.toThrow();
  }, 120_000);

  it('NAVY-02: an overseas war needs a prepared naval invasion; the player leader plans it by command', () => {
    const st = createGame({ mode: 'historical', seed: 1, player: 'GBR' });
    const w = declareWar(st, 'GBR', 'QNG', [{ by: 'GBR', type: 'treaty_port', target: 'QNG' }])!;
    const t = invasionTarget(st, w, 'a')!;
    expect(st.regions.find((r) => r.id === t)?.coastal).toBe(true);
    expect(execute(st, { type: 'naval_invasion', war: w.id, region: 'nope' }).ok).toBe(false);
    expect(execute(st, { type: 'naval_invasion', war: w.id, region: t }).ok).toBe(true);
    expect(w.invasions?.[0]).toMatchObject({ side: 'a', region: t, ready: st.tick + NAVY.invasionPrep });
    expect(() => validateNestedState(st)).not.toThrow();
    // no landing before the troops are ready
    militaryMonth(st);
    expect(st.regions.find((r) => r.id === t)?.controller).toBe('QNG');
    expect(execute(st, { type: 'naval_invasion', war: w.id, region: null }).ok).toBe(true);
    expect(w.invasions).toBeUndefined();
  });
});
