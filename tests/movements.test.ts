// MOVE-01: political movements demand the next step of a law; strength speeds that reform, sways the AI and,
// when ignored, adds radicalism.
import { describe, expect, it } from 'vitest';
import { loadNodeData } from '../src/engine/node';
import { createGame } from '../src/engine/init';
import { MOVE, movementFrustration, movementPush, movementsMonth, movementsOf } from '../src/engine/systems/movements';
import { politicsMonth } from '../src/engine/systems/politics';
import { reformUtility } from '../src/engine/ai/ai';
import { validateNestedState } from '../src/engine/stateContract';
import { serialize, deserialize } from '../src/engine/save';

loadNodeData();

describe('MOVE-01 political movements', () => {
  it('movements arise from unmet demands, follow the law ladder and vanish when the law passes', () => {
    const st = createGame({ mode: 'historical', seed: 1, player: 'RUS' });
    const rus = st.countries.RUS;
    rus.laws.labor = 'serfdom';
    const ms = movementsOf(st, rus);
    const land = ms.find((m) => m.id === 'land_reform')!;
    expect(land).toMatchObject({ group: 'labor', value: 'traditional_tenancy' });
    expect(land.support).toBeGreaterThan(0);
    expect(land.strength).toBeGreaterThan(0);
    expect(land.strength).toBeLessThanOrEqual(1);
    // the press ladder: censorship → limited press
    rus.laws.press = 'censorship';
    expect(movementsOf(st, rus).find((m) => m.id === 'liberal')).toMatchObject({ group: 'press', value: 'limited_press' });
    // the demand is met: the land reform movement disappears
    rus.laws.labor = 'traditional_tenancy';
    expect(movementsOf(st, rus).some((m) => m.id === 'land_reform')).toBe(false);
    // the labour movement needs socialist thought
    rus.techs = rus.techs.filter((t) => t !== 'socialist_thought');
    expect(movementsOf(st, rus).some((m) => m.id === 'labour')).toBe(false);
  });

  it('a strong movement speeds its reform, sways the AI and radicalises when ignored; deterministic and saved', () => {
    const st = createGame({ mode: 'historical', seed: 1, player: 'GBR' });
    const rus = st.countries.RUS;
    rus.laws.labor = 'serfdom';
    const rng0 = JSON.stringify(st.rng);
    movementsMonth(st);
    expect(JSON.stringify(st.rng)).toBe(rng0);
    const land = rus.lawMovements!.find((m) => m.id === 'land_reform')!;
    land.strength = 1;
    expect(movementPush(rus, 'labor', 'traditional_tenancy')).toBe(1);
    expect(movementPush(rus, 'labor', 'free_labor')).toBe(0);
    // AI utility grows by the movement's weight
    const with_ = reformUtility(st, rus, 'labor', 'traditional_tenancy');
    const saved = rus.lawMovements; rus.lawMovements = [];
    expect(with_ - reformUtility(st, rus, 'labor', 'traditional_tenancy')).toBeCloseTo(MOVE.utility, 9);
    rus.lawMovements = saved;
    // frustration while not debated, none while debated
    rus.reform = null;
    expect(movementFrustration(rus)).toBeGreaterThan(0);
    rus.reform = { group: 'labor', value: 'traditional_tenancy', progress: 0, startedTick: st.tick };
    const others = (rus.lawMovements ?? []).filter((m) => m.id !== 'land_reform' && m.strength > MOVE.radicalAt).length;
    if (!others) expect(movementFrustration(rus)).toBe(0);
    // the reform progresses faster with the movement
    const run = (push: boolean) => {
      const s = deserialize(serialize(st)); const r = s.countries.RUS;
      if (!push) r.lawMovements = [];
      r.reform = { group: 'labor', value: 'traditional_tenancy', progress: 0, startedTick: s.tick };
      politicsMonth(s);
      return r.reform?.progress ?? 1;
    };
    expect(run(true)).toBeGreaterThan(run(false));
    expect(() => validateNestedState(st)).not.toThrow();
    expect(deserialize(serialize(st)).countries.RUS.lawMovements).toEqual(rus.lawMovements);
  });
});

describe('AGIT-01 agitators', () => {
  it('strong movements find agitators who boost them; exile costs legitimacy; exiles can be invited elsewhere', async () => {
    const { AGIT, agitatorBoost, spawnAgitators, exileAgitator, inviteAgitator } = await import('../src/engine/systems/movements');
    const { execute } = await import('../src/engine/commands');
    const st = createGame({ mode: 'historical', seed: 1, player: 'RUS' });
    const rus = st.countries.RUS; const date0 = { ...st.date };
    rus.laws.labor = 'serfdom';
    movementsMonth(st);
    const land = rus.lawMovements!.find((m) => m.id === 'land_reform')!;
    expect(land.strength).toBeGreaterThanOrEqual(AGIT.appearAt);
    // hash-gated yearly: some year within a decade brings an agitator; no RNG draws
    const rng0 = JSON.stringify(st.rng);
    for (let y = 0; y < 10 && !rus.agitators?.some((a) => a.movement === 'land_reform'); y++) { st.date.y++; spawnAgitators(st, rus); }
    expect(JSON.stringify(st.rng)).toBe(rng0);
    const a = rus.agitators!.find((x) => x.movement === 'land_reform')!;
    expect(a.name.length).toBeGreaterThan(0);
    expect(agitatorBoost(rus, 'land_reform')).toBeCloseTo(AGIT.boost * (AGIT.press[rus.laws.press] ?? 1), 12);
    const before = movementsOf(st, rus).find((m) => m.id === 'land_reform')!.support;
    const saved = rus.agitators; rus.agitators = undefined;
    expect(movementsOf(st, rus).find((m) => m.id === 'land_reform')!.support).toBeLessThan(before);
    rus.agitators = saved;
    // the player exiles the agitator
    const leg = rus.legitimacy;
    expect(execute(st, { type: 'exile_agitator', id: 'nope' }).ok).toBe(false);
    expect(execute(st, { type: 'exile_agitator', id: a.id }).ok).toBe(true);
    expect(rus.legitimacy).toBeCloseTo(Math.max(0, leg - AGIT.exileLegitimacy), 9);
    expect(st.exiles?.[0]).toMatchObject({ id: a.id, from: 'RUS', movement: 'land_reform' });
    // they cannot return; another country with the movement can invite them
    expect(inviteAgitator(st, rus, a.id)).not.toBeNull();
    const aus = st.countries.AUS; aus.laws.labor = 'serfdom'; movementsMonth(st);
    expect(aus.lawMovements?.some((m) => m.id === 'land_reform')).toBe(true);
    aus.agitators = aus.agitators?.filter((x) => x.movement !== 'land_reform');
    expect(inviteAgitator(st, aus, a.id)).toBeNull();
    expect(aus.agitators?.some((x) => x.id === a.id)).toBe(true);
    expect(st.exiles?.some((x) => x.id === a.id)).toBe(false);
    // the movement's demand is met: its agitator leaves into exile at the new year
    aus.laws.labor = 'traditional_tenancy'; st.date.m = 1; movementsMonth(st);
    expect(aus.agitators?.some((x) => x.id === a.id) ?? false).toBe(false);
    expect(st.exiles?.some((x) => x.id === a.id && x.from === 'AUS')).toBe(true);
    expect(exileAgitator(st, aus, 'nope', true)).not.toBeNull();
    st.date = date0; // the test moved the calendar by hand
    expect(() => validateNestedState(st)).not.toThrow();
    expect(deserialize(serialize(st)).exiles).toEqual(st.exiles);
  });
});
