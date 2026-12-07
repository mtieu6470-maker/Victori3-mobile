// REVOLT-02: risings recorded in history. In Historical Mode the Taiping Heavenly Kingdom rises in Guangxi in January
// 1851, takes Nanjing (Jiangsu) as its capital in March 1853, loses it in July 1864 and is defeated in February 1866,
// as recorded; the fighting in between is the ordinary war. Sandbox Mode has no recorded risings.
import { describe, expect, it } from 'vitest';
import { loadNodeData } from '../src/engine/node';
import { createGame } from '../src/engine/init';
import { dateToTick, tickToDate } from '../src/engine/core';
import { risingMilestone, risingWar, risingsMonth, startRecordedRising } from '../src/engine/systems/risings';
import { militaryMonth, recordedStand } from '../src/engine/systems/military';
import { eventsMonth } from '../src/engine/systems/events';
import { validateCountryRecord, validateNestedState } from '../src/engine/stateContract';
import type { GameState } from '../src/engine/types';

const d = loadNodeData();
const game = (mode: 'historical' | 'sandbox' = 'historical'): GameState => createGame({ mode, seed: 1, player: null as unknown as string });
const region = (st: GameState, id: string) => st.regions[d.regionIndex.get(id)!];
const taiping = () => d.db.risings!.find((x) => x.id === 'rising_taiping')!;
const at = (st: GameState, iso: string) => { st.tick = dateToTick(iso); st.date = tickToDate(st.tick); };

describe('REVOLT-02 the recorded civil wars of 1836', () => {
  it('Historical Mode: the rebel stronghold holds until the recorded end (Carlists, Ragamuffins); Sandbox: fought out', () => {
    const st = game();
    for (const [war, rebel, cap, end] of [['war_carlist_1', 'CAR', 'SPA_BAS', '1840-07-15'], ['war_farroupilha', 'RGS', 'BRA_RGS', '1845-03-01']] as const) {
      const w = st.wars.find((x) => x.id === war)!;
      expect(st.countries[rebel].capital).toBe(cap);
      at(st, '1839-06-01'); expect(recordedStand(st, w, rebel, cap)).toBe(true);
      at(st, end); expect(recordedStand(st, w, rebel, cap)).toBe(false);
    }
    const sb = game('sandbox');
    expect(recordedStand(sb, sb.wars.find((x) => x.id === 'war_carlist_1')!, 'CAR', 'SPA_BAS')).toBe(false);
  });
});

describe('REVOLT-02 recorded risings: data', () => {
  it('the Taiping Rebellion is recorded with sources, ordered dates and a winner', () => {
    const x = taiping();
    expect(x.country).toBe('QNG');
    expect(x.regions).toEqual(['QNG_GXI']);
    expect(x.start).toBe('1851-01-11');
    expect(x.milestones!.map((m) => [m.date, m.type, m.region])).toEqual([['1853-03-19', 'capital_taken', 'QNG_JSU'], ['1864-07-19', 'capital_lost', 'QNG_JSU']]);
    expect([x.end, x.winner]).toEqual(['1866-02-09', 'defenders']);
    const raw = (d.db as unknown as { risings: { sources: { id: string }[] }[] }).risings[0];
    expect(raw.sources.map((s) => s.id)).toEqual(expect.arrayContaining(['wikipedia_en', 'cow_intrastate_v41']));
  });
});

describe('REVOLT-02 the Taiping Heavenly Kingdom', () => {
  it('rises in Guangxi as a theocratic rebel state under the Heavenly King and fights the Qing', () => {
    const st = game(); at(st, '1851-01-11');
    const manpower = st.countries.QNG.army.manpower;
    const id = startRecordedRising(st, taiping())!;
    const t = st.countries[id];
    expect(t.name).toBe('Taiping Heavenly Kingdom');
    expect(t.nameVi).toBe('Thái Bình Thiên Quốc');
    expect([t.kind, t.rebelOf, t.capital]).toEqual(['rebel', 'QNG', 'QNG_GXI']);
    expect([t.laws.governance, t.laws.power]).toEqual(['theocracy', 'theocracy']);
    expect(t.leader).toMatchObject({ name: 'Hong Xiuquan', born: 1814, historical: true, diesOn: '1864-06-01', title: 'Heavenly King', titleVi: 'Thiên Vương' });
    expect(t.heir).toMatchObject({ name: 'Hong Tianguifu', born: 1849 });
    const gx = region(st, 'QNG_GXI');
    expect([gx.owner, gx.controller]).toEqual(['QNG', id]);
    const run = risingWar(st, 'rising_taiping')!;
    expect(run.rebel.id).toBe(id);
    expect([run.w.name, run.w.kind, run.w.historicalSeed, run.w.defenders.members]).toEqual(['Taiping Rebellion', 'civil', true, ['QNG']]);
    expect(t.army.manpower).toBeGreaterThan(0);
    expect(st.countries.QNG.army.manpower).toBeLessThanOrEqual(manpower);
    expect(st.log.some((e) => (e.text ?? '').startsWith(`Taiping Rebellion in ${st.countries.QNG.name}! Taiping Heavenly Kingdom takes Guangxi`))).toBe(true);
  });

  it('breaks out once, on its date, in Historical Mode only', () => {
    const st = game(); at(st, '1850-12-01');
    risingsMonth(st);
    expect(risingWar(st, 'rising_taiping')).toBeUndefined();
    at(st, '1851-01-11');
    risingsMonth(st); risingsMonth(st);
    expect(st.wars.filter((w) => w.id === 'rising_taiping')).toHaveLength(1);
    expect(st.firedEvents).toContain('rising_taiping');
  });

  it('does not break out where the Qing no longer hold Guangxi', () => {
    const st = game(); at(st, '1851-01-11');
    region(st, 'QNG_GXI').owner = 'GBR';
    expect(startRecordedRising(st, taiping())).toBeNull();
    expect(risingWar(st, 'rising_taiping')).toBeUndefined();
    expect(st.log.some((e) => /Taiping Rebellion does not break out/.test(e.text ?? ''))).toBe(true);
  });

  it('takes Nanjing as its capital in March 1853 and loses it in July 1864', () => {
    const st = game(); at(st, '1851-01-11');
    const id = startRecordedRising(st, taiping())!;
    const [taken, lost] = taiping().milestones!;
    at(st, taken.date);
    expect(risingMilestone(st, taiping(), taken)).toBe(true);
    const js = region(st, 'QNG_JSU');
    expect([js.owner, js.controller, st.countries[id].capital]).toEqual(['QNG', id, 'QNG_JSU']);
    at(st, lost.date);
    expect(risingMilestone(st, taiping(), lost)).toBe(true);
    expect(js.controller).toBe('QNG');
    expect(st.countries[id].capital).toBe('QNG_GXI'); // it rules on from the region it still holds
    expect(risingMilestone(st, taiping(), lost)).toBe(false); // nothing left to take
  });

  it('Historical Mode: its capital holds out until the record says it falls, however worn down the rebels are', () => {
    const st = game(); at(st, '1851-01-11');
    const id = startRecordedRising(st, taiping())!;
    const w = risingWar(st, 'rising_taiping')!.w;
    expect(recordedStand(st, w, id, 'QNG_GXI')).toBe(true); // the first capital: until the recorded end
    const [taken, lost] = taiping().milestones!;
    at(st, taken.date); risingMilestone(st, taiping(), taken);
    at(st, '1860-01-01');
    st.countries[id].warExhaustion = 100; // far past REVOLT.stand
    for (let m = 0; m < 6; m++) militaryMonth(st);
    expect(w.battles).toBeGreaterThan(0);
    expect(region(st, 'QNG_JSU').controller).toBe(id);
    expect(recordedStand(st, w, id, 'QNG_JSU')).toBe(true);
    at(st, lost.date);
    expect(recordedStand(st, w, id, 'QNG_JSU')).toBe(false);
    expect(recordedStand(st, w, 'QNG', 'QNG_JSU')).toBe(false); // only the rebels' own capital
    st.mode = 'sandbox'; at(st, '1860-01-01');
    expect(recordedStand(st, w, id, 'QNG_JSU')).toBe(false);
  });

  it('rebels who hold no ground once their capital has fallen as recorded are beaten then', () => {
    const st = game(); at(st, '1851-01-11');
    const id = startRecordedRising(st, taiping())!;
    const [taken, lost] = taiping().milestones!;
    at(st, taken.date); risingMilestone(st, taiping(), taken);
    region(st, 'QNG_GXI').controller = 'QNG'; // retaken by the Qing in the fighting
    at(st, lost.date); risingMilestone(st, taiping(), lost);
    militaryMonth(st);
    expect(risingWar(st, 'rising_taiping')).toBeUndefined();
    expect(st.countries[id].alive).toBe(false);
    expect(st.log.some((e) => /Taiping Rebellion ends \(defenders victorious, the rebels hold no ground\)/.test(e.text ?? ''))).toBe(true);
  });

  it('is defeated as recorded in February 1866 (no peace before), and the rebel state is gone', () => {
    const st = game(); at(st, '1851-01-11');
    const id = startRecordedRising(st, taiping())!;
    at(st, '1866-01-01');
    militaryMonth(st);
    expect(risingWar(st, 'rising_taiping')).toBeDefined();
    at(st, '1866-02-09');
    militaryMonth(st);
    expect(st.wars.find((w) => w.id === 'rising_taiping')).toBeUndefined();
    expect(st.countries[id].alive).toBe(false);
    expect(st.log.some((e) => /Taiping Rebellion ends \(defenders victorious, as recorded\)/.test(e.text ?? ''))).toBe(true);
    expect(st.log.some((e) => e.text === `The revolution in ${st.countries.QNG.name} is crushed.`)).toBe(true);
    expect(region(st, 'QNG_GXI').controller).toBe('QNG');
  });

  it('a game in the middle of the rising passes the save contract', () => {
    const st = game(); at(st, '1851-01-11');
    const id = startRecordedRising(st, taiping())!;
    expect(() => validateCountryRecord(id, st.countries[id], `countries.${id}`)).not.toThrow();
    expect(() => validateNestedState(st)).not.toThrow();
  });

  it('comes from the events system in Historical Mode; Sandbox Mode has no recorded rising', () => {
    for (const mode of ['historical', 'sandbox'] as const) {
      const st = game(mode); at(st, '1851-01-11');
      eventsMonth(st, () => null);
      expect(!!risingWar(st, 'rising_taiping')).toBe(mode === 'historical');
    }
  });
});
