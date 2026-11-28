// WARGOAL-02: further war goals, enforced by the same rule after a war or a crisis back-down.
import { describe, expect, it } from 'vitest';
import { loadNodeData } from '../src/engine/node';
import { createGame } from '../src/engine/init';
import { enforceGoal } from '../src/engine/systems/military';
import { warInfamy } from '../src/engine/systems/diplomacy';
import { goalTextVi } from '../src/engine/systems/diplomaticPlays';
import { makeSubject } from '../src/engine/world';

loadNodeData();
const fresh = () => createGame({ mode: 'sandbox', seed: 1, player: null });

describe('WARGOAL-02 war goals', () => {
  it('reparations: a payment now and a five-year drain on the loser', () => {
    const st = fresh(); const a = st.countries.GBR, t = st.countries.FRA;
    t.treasury = 1e6; t.income = 1e5; const before = a.treasury;
    enforceGoal(st, 'test', ['GBR'], { by: 'GBR', type: 'reparations', target: 'FRA' }, true);
    expect(a.treasury).toBeGreaterThan(before);
    expect(t.modifiers?.some((m) => m.id === 'reparations_GBR')).toBe(true);
  });

  it('treaty port: a coastal region passes and a closed market opens', () => {
    const st = fresh(); const t = st.countries.QNG; t.laws.trade = 'isolationism';
    const port = st.regions.find((r) => r.owner === 'QNG' && r.coastal && r.id !== t.capital)!.id;
    enforceGoal(st, 'test', ['GBR'], { by: 'GBR', type: 'treaty_port', target: 'QNG', regions: [port] }, true);
    expect(st.regions.find((r) => r.id === port)!.owner).toBe('GBR');
    expect(t.laws.trade).toBe('protectionism');
  });

  it('regime change, protectorate, cut down to size, ban slavery, contain threat', () => {
    const st = fresh();
    enforceGoal(st, 'test', ['USA'], { by: 'USA', type: 'regime_change', target: 'MEX' }, true);
    expect(st.countries.MEX.laws.governance).toBe(st.countries.USA.laws.governance);
    enforceGoal(st, 'test', ['FRA'], { by: 'FRA', type: 'make_protectorate', target: 'TUN' }, true);
    if (st.countries.TUN) expect(st.countries.TUN.overlord).toBe('FRA');
    const army = st.countries.RUS.army.target;
    enforceGoal(st, 'test', ['GBR'], { by: 'GBR', type: 'cut_down_to_size', target: 'RUS' }, true);
    expect(st.countries.RUS.army.target).toBeLessThan(army);
    expect(st.countries.RUS.modifiers?.some((m) => m.id === 'cut_down_to_size' && m.effects.army < 0)).toBe(true);
    st.countries.BRA.laws.labor = 'slavery';
    enforceGoal(st, 'test', ['GBR'], { by: 'GBR', type: 'ban_slavery', target: 'BRA' }, true);
    expect(st.countries.BRA.laws.labor).toBe('free_labor');
    enforceGoal(st, 'test', ['GBR'], { by: 'GBR', type: 'contain_threat', target: 'RUS' }, true);
    expect(st.countries.RUS.truce?.with).toBe('GBR');
  });

  it('transfer and liberate a subject', () => {
    const st = fresh();
    makeSubject(st, 'HAN', 'PRU', 'protectorate');
    enforceGoal(st, 'test', ['AUS'], { by: 'AUS', type: 'transfer_subject', target: 'PRU', subject: 'HAN' }, true);
    expect(st.countries.HAN.overlord).toBe('AUS');
    enforceGoal(st, 'test', ['FRA'], { by: 'FRA', type: 'liberate_subject', target: 'AUS', subject: 'HAN' }, true);
    expect(st.countries.HAN.overlord).toBeNull();
  });

  it('a lost war enforces nothing; goals have infamy and names', () => {
    const st = fresh(); const army = st.countries.RUS.army.target;
    enforceGoal(st, 'test', ['GBR'], { by: 'GBR', type: 'cut_down_to_size', target: 'RUS' }, false);
    expect(st.countries.RUS.army.target).toBe(army);
    expect(warInfamy(st, [{ by: 'GBR', type: 'regime_change', target: 'RUS' }])).toBeGreaterThan(warInfamy(st, [{ by: 'GBR', type: 'reparations', target: 'RUS' }]));
    expect(goalTextVi(st, { by: 'GBR', type: 'reparations', target: 'RUS' })).toContain('Bồi thường');
  });
});
