// AI-MECH-02: Sandbox AI forms fleets with missions and pays for mobilisation options; Historical AI never does.
import { describe, expect, it } from 'vitest';
import { loadNodeData } from '../src/engine/node';
import { createGame } from '../src/engine/init';
import { stepMonth } from '../src/engine/simulation';
import { declareWar } from '../src/engine/systems/diplomacy';
import { aiMilitaryMechanicsMonth } from '../src/engine/ai/aiMilitaryMechanics';
import { fleetsMonth } from '../src/engine/systems/fleets';

loadNodeData();
function setup(mode: 'sandbox' | 'historical') {
  const st = createGame({ mode, seed: 1, player: null });
  const foe = Object.values(st.countries).filter((c) => c.alive && !c.decentralized && !c.overlord && c.id !== 'GBR' && c.navy.strength > 0 && st.regions.some((r) => r.owner === c.id && r.coastal)).sort((a, b) => a.navy.strength - b.navy.strength || a.id.localeCompare(b.id))[0];
  expect(declareWar(st, 'GBR', foe.id, [{ by: 'GBR', type: 'humiliate', target: foe.id }])).toBeTruthy();
  return { st, foe: foe.id };
}

describe('AI-MECH-02 Sandbox AI fleets and mobilisation options', () => {
  it('a superior Sandbox navy blockades its enemy; peace disbands the fleets', () => {
    const { st, foe } = setup('sandbox'); const gbr = st.countries.GBR;
    aiMilitaryMechanicsMonth(st, gbr);
    expect(gbr.fleets?.[0].mission).toBe('blockade'); expect(gbr.fleets?.[0].target).toBe(foe);
    fleetsMonth(st); expect(st.countries[foe].blockaded).toBeGreaterThan(0);
    st.wars = [];
    aiMilitaryMechanicsMonth(st, gbr);
    expect(gbr.fleets).toBeUndefined();
  });

  it('a mobilised, solvent Sandbox army switches on its unlocked options and drops them on demobilising', () => {
    const { st } = setup('sandbox'); const gbr = st.countries.GBR;
    gbr.techs.push('railway_mobilization'); gbr.army.mobilized = true; gbr.debt = 0;
    aiMilitaryMechanicsMonth(st, gbr);
    expect(gbr.mobOptions).toContain('supply_trains');
    gbr.army.mobilized = undefined;
    aiMilitaryMechanicsMonth(st, gbr);
    expect(gbr.mobOptions).toBeUndefined();
  });

  it('Historical AI does nothing; a Sandbox campaign runs with them', () => {
    const h = setup('historical'); aiMilitaryMechanicsMonth(h.st, h.st.countries.GBR);
    expect(h.st.countries.GBR.fleets).toBeUndefined();
    const st = createGame({ mode: 'sandbox', seed: 2, player: null });
    for (let i = 0; i < 12; i++) stepMonth(st);
    expect(Object.values(st.countries).every((c) => !c.fleets || c.fleets.every((f) => f.share >= 0))).toBe(true);
  }, 180_000);
});
