// HIST-FIX-01: treaties the territorial audit found missing from the record (Kashmir 1846, Lucca 1847, Hohenzollern 1850,
// Nagpur 1853, Awadh 1856, Savoy and Nice 1860, Schleswig and Holstein 1864-66, the Prussian annexations of 1866,
// Alsace 1871, Madagascar 1896) apply in Historical Mode on their dates, spare the player, and leave Sandbox alone.
import { describe, expect, it } from 'vitest';
import { loadNodeData } from '../src/engine/node';
import { createGame } from '../src/engine/init';
import { settlementsMonth } from '../src/engine/systems/settlements';
import { data } from '../src/engine/data/db';
import { validateNestedState } from '../src/engine/stateContract';

loadNodeData();
type St = ReturnType<typeof createGame>;
const at = (st: St, y: number, m: number) => { st.date = { y, m }; st.tick = (y - 1836) * 12 + m - 1; };
const owner = (st: St, r: string) => st.regions[data().regionIndex.get(r)!].owner;
const IDS = ['SIK_KASHMIR_1846', 'TUS_LUCCA_1847', 'PRU_HOHENZOLLERN_1850', 'EIC_NAGPUR_1853', 'EIC_AWADH_1856', 'FRA_SAVOY_NICE_1860', 'PRU_ANNEXATIONS_1866', 'GER_ALSACE_1871', 'FRA_MADAGASCAR_1896'];

describe('HIST-FIX-01 recorded treaties', () => {
  it('the record holds each treaty with its date and sources', () => {
    const list = data().db.settlements ?? [];
    for (const id of IDS) {
      const s = list.find((x) => x.id === id);
      expect(s, id).toBeTruthy();
      expect(s!.noPlayerActor).toBe(true);
      expect((s as unknown as { sources?: string[] }).sources?.length).toBeGreaterThan(0);
    }
    const dates = list.map((s) => s.date);
    expect(dates).toEqual([...dates].sort()); // the record stays in date order
  });

  it('each treaty applies on its date in Historical Mode', () => {
    const st = createGame({ mode: 'historical', seed: 1, player: null as unknown as string });
    const pru = () => owner(st, 'PRU_BRA'), eic = () => owner(st, 'EIC_BEN'), fra = () => owner(st, 'FRA_IDF');
    at(st, 1846, 3); settlementsMonth(st);
    // Kashmir and Jammu pass to a princely state, so the Punjab annexation of 1849 leaves them out
    expect([owner(st, 'SIK_KAS'), owner(st, 'SIK_JAM')]).toEqual(['PRI', 'PRI']);
    at(st, 1847, 9); settlementsMonth(st);
    expect(owner(st, 'LUC_LUC')).toBe('LUC');
    at(st, 1847, 10); settlementsMonth(st);
    expect(owner(st, 'LUC_LUC')).toBe('TUS');
    at(st, 1849, 3); settlementsMonth(st);
    expect(owner(st, 'SIK_LAH')).toBe(eic());
    expect(owner(st, 'SIK_KAS')).toBe('PRI');
    at(st, 1850, 2); settlementsMonth(st);
    expect(owner(st, 'HHE_HEC')).not.toBe(pru());
    at(st, 1850, 3); settlementsMonth(st);
    expect([owner(st, 'HHE_HEC'), owner(st, 'HSI_SIG')]).toEqual([pru(), pru()]);
    expect(st.countries.HHE.alive).toBe(false);
    at(st, 1853, 12); settlementsMonth(st);
    expect(owner(st, 'NAG_NAG')).toBe(eic());
    at(st, 1856, 2); settlementsMonth(st);
    expect(owner(st, 'AWA_LKO')).toBe(eic());
    at(st, 1860, 5); settlementsMonth(st);
    expect(owner(st, 'SAR_SAV')).toBe(owner(st, 'SAR_PIE'));
    at(st, 1860, 6); settlementsMonth(st);
    expect([owner(st, 'SAR_SAV'), owner(st, 'SAR_NIC')]).toEqual([fra(), fra()]);
    expect(owner(st, 'SAR_PIE')).not.toBe(fra());
    at(st, 1864, 10); settlementsMonth(st);
    expect([owner(st, 'DEN_SCH'), owner(st, 'DEN_HOL')]).toEqual([pru(), owner(st, 'AUS_VIE')]);
    at(st, 1866, 8); settlementsMonth(st);
    expect(owner(st, 'HAN_HAN')).not.toBe(pru());
    at(st, 1866, 9); settlementsMonth(st);
    for (const r of ['HAN_HAN', 'HKA_KAS', 'NAS_WIE', 'FRK_FRA', 'HHO_HOM', 'DEN_HOL']) expect(owner(st, r), r).toBe(pru());
    expect(owner(st, 'BAV_MUN')).not.toBe(pru()); // the southern states join only in 1871
    at(st, 1871, 5); settlementsMonth(st);
    expect(owner(st, 'FRA_ALS')).toBe(pru());
    expect(owner(st, 'FRA_LOR')).toBe(fra());
    expect(fra()).toBe('FRA');
    expect(st.countries.FRA.claims).not.toContain('FRA_ALS'); // renounced by treaty
    at(st, 1896, 7); settlementsMonth(st);
    expect(owner(st, 'MER_CEN')).not.toBe(fra());
    at(st, 1896, 8); settlementsMonth(st);
    for (const r of ['MER_CEN', 'MER_EAS', 'DZ_SAKALAVA']) expect(owner(st, r), r).toBe(fra());
    expect(st.countries.MER.alive).toBe(false);
    expect(() => validateNestedState(st)).not.toThrow();
  });

  it('the player keeps its land and decides its own course; Sandbox follows no record', () => {
    const fr = createGame({ mode: 'historical', seed: 1, player: 'FRA' });
    at(fr, 1872, 1); settlementsMonth(fr);
    expect(owner(fr, 'FRA_ALS')).toBe('FRA'); // Germany takes no land from the player in peacetime
    expect(owner(fr, 'SAR_SAV')).not.toBe('FRA'); // France is the player: its own annexation is not imposed
    const han = createGame({ mode: 'historical', seed: 1, player: 'HAN' });
    at(han, 1867, 1); settlementsMonth(han);
    expect(owner(han, 'HAN_HAN')).toBe('HAN');
    expect(owner(han, 'HKA_KAS')).toBe(owner(han, 'PRU_BRA'));
    const pru = createGame({ mode: 'historical', seed: 1, player: 'PRU' });
    at(pru, 1867, 1); settlementsMonth(pru);
    expect(owner(pru, 'HAN_HAN')).toBe('HAN');
    const den = createGame({ mode: 'historical', seed: 1, player: 'DEN' });
    at(den, 1867, 1); settlementsMonth(den);
    expect([owner(den, 'DEN_SCH'), owner(den, 'DEN_HOL')]).toEqual(['DEN', 'DEN']);
    const mer = createGame({ mode: 'historical', seed: 1, player: 'MER' });
    at(mer, 1897, 1); settlementsMonth(mer);
    expect(owner(mer, 'MER_CEN')).toBe('MER');
    const sb = createGame({ mode: 'sandbox', seed: 1, player: null as unknown as string });
    at(sb, 1872, 1); settlementsMonth(sb);
    expect([owner(sb, 'SAR_SAV'), owner(sb, 'FRA_ALS'), owner(sb, 'NAG_NAG')]).toEqual(['SAR', 'FRA', 'NAG']);
  });
});
