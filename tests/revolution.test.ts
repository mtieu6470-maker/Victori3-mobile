// REVOLT-01: revolutions run on a clock and are fought as civil wars by a revolutionary state; the 1836 civil wars end
// as recorded in Historical Mode and are fought out in Sandbox.
import { describe, expect, it } from 'vitest';
import { loadNodeData } from '../src/engine/node';
import { createGame } from '../src/engine/init';
import { stepMonth } from '../src/engine/simulation';
import { REVOLT, civilWarOf, programme, revolutionMonth, revolutionPressure, revolutionRegions, startRevolution, revolutionTriumphs } from '../src/engine/systems/revolution';
import { isColonialRegion } from '../src/engine/systems/growth';
import { regionsOf } from '../src/engine/cache';
import { landless, militaryMonth, supplyKm } from '../src/engine/systems/military';
import { answerStory } from '../src/engine/systems/storyEvents';
import { validateCountryRecord } from '../src/engine/stateContract';
import type { Country, GameState } from '../src/engine/types';

const d = loadNodeData();
const game = (mode: 'historical' | 'sandbox' = 'sandbox', player: string | null = null): GameState => createGame({ mode, seed: 1, player: player as unknown as string });
const idx = (id: string) => d.regionIndex.get(id)!;
/** Make France ripe for a liberal revolution: radical, illegitimate, its intelligentsia angry. */
function ripe(c: Country) {
  c.radicalism = 0.3; c.legitimacy = 30;
  c.igs.intelligentsia = { clout: 0.2, approval: -5 };
}

describe('REVOLT-01 revolution clock', () => {
  it('runs while an angry interest group backs a radical movement, can be pushed back by an event, and subsides', () => {
    const st = game('sandbox', 'FRA'); const c = st.countries.FRA;
    ripe(c);
    const p = revolutionPressure(c);
    expect(p).toBeCloseTo((0.3 - 0.14) * (55 - 30) * 0.003, 6);
    revolutionMonth(st);
    expect(c.revolution?.progress).toBeCloseTo(p * REVOLT.speed, 6);
    expect(st.pendingStory?.some((x) => x.event === 'rev_agitation')).toBeFalsy();
    // halfway, the player is asked what to do; a crackdown sets the clock back and costs legitimacy
    c.revolution!.progress = REVOLT.eventAt - 0.01;
    revolutionMonth(st);
    const ps = st.pendingStory?.find((x) => x.event === 'rev_agitation' && x.country === 'FRA');
    expect(ps).toBeDefined();
    const at = c.revolution!.progress;
    expect(answerStory(st, ps!.id, 'crackdown').ok).toBe(true);
    expect(c.revolution?.progress).toBeCloseTo(at - 0.2, 6);
    expect(c.legitimacy).toBe(27);
    // without an angry backer the clock does not run on; it falls back and the movement subsides
    c.revolution!.progress = REVOLT.decay / 2; c.igs.intelligentsia.approval = 0;
    revolutionMonth(st);
    expect(c.revolution).toBeUndefined();
    expect(st.log.some((e) => e.type === 'revolution' && /subsides/.test(e.text ?? '') && e.actors?.includes('FRA'))).toBe(true);
  });

  it('a full clock starts the revolution', () => {
    const st = game(); const c = st.countries.FRA;
    ripe(c);
    c.revolution = { progress: 0.999, since: 0 };
    revolutionMonth(st);
    expect(c.revolution).toBeUndefined();
    expect(civilWarOf(st, 'FRA')).toBeDefined();
  });

  it('the programme follows the interest group that leads the revolution', () => {
    const st = game(); const c = st.countries.FRA;
    const laws = (ig: Parameters<typeof programme>[2][number]) => Object.fromEntries(programme(st, c, [ig]));
    expect(laws('landowners')).toMatchObject({ power: 'autocracy', press: 'censorship' });
    expect(laws('trade_unions').power).toBe('universal_male_suffrage');
    expect(laws('intelligentsia').power).toBe('universal_male_suffrage');
    expect(programme(st, c, [])).toEqual([]);
  });
});

describe('REVOLT-01 outbreak and civil war', () => {
  it('a revolutionary state takes the most radical regions (not the capital) and part of the army, and fights alone', () => {
    const st = game(); const c = st.countries.FRA;
    ripe(c);
    const before = c.army.manpower;
    const id = startRevolution(st, c, ['intelligentsia'])!;
    expect(id).toBeTruthy();
    const r = st.countries[id];
    expect(r.kind).toBe('rebel');
    expect(r.rebelOf).toBe('FRA');
    const held = st.regions.filter((x) => x.controller === id);
    expect(held.length).toBeGreaterThan(0);
    expect(held.every((x) => x.owner === 'FRA' && x.id !== c.capital)).toBe(true);
    expect(held.map((x) => x.id)).toContain(r.capital);
    expect(c.army.manpower).toBeLessThan(before);
    expect(r.army.manpower).toBeGreaterThan(before - c.army.manpower); // defectors and armed radicals
    const w = civilWarOf(st, 'FRA')!;
    expect(w.kind).toBe('civil');
    expect(w.attackers.members).toEqual([id]);
    expect(w.defenders.members).toEqual(['FRA']);
    expect(w.goals[0]).toMatchObject({ by: id, type: 'overthrow', target: 'FRA' });
    expect(landless(st, id)).toBe(true);
    // the rebels are supplied where they rule; the government is not supplied from the regions they hold
    expect(supplyKm(st, id, idx(r.capital), false)).toBe(0);
    expect(supplyKm(st, 'FRA', idx(r.capital), false)).toBeGreaterThan(0);
  });

  it('a revolution rises at home, not in the colonies', () => {
    const st = game(); const c = st.countries.GBR;
    const col = regionsOf(st, 'GBR').filter((r) => isColonialRegion(st, r)).sort((a, b) => b.pop - a.pop)[0];
    col.radical = 0.9; c.radicalism = 0.3;
    const regs = revolutionRegions(st, c);
    expect(regs.length).toBeGreaterThan(0);
    expect(regs.some((r) => isColonialRegion(st, r))).toBe(false);
  });

  it('the rebel stronghold holds out until the rebels are worn down; then the revolution is crushed', () => {
    const st = game('sandbox', 'FRA'); const c = st.countries.FRA; // the player: outcome events wait for an answer
    ripe(c);
    const id = startRevolution(st, c, ['intelligentsia'])!;
    const r = st.countries[id];
    for (const x of st.regions) if (x.controller === id && x.id !== r.capital) x.controller = 'FRA';
    c.army.manpower = 5e6; r.army.manpower = 1000;
    for (let m = 0; m < 2; m++) { r.warExhaustion = 0; militaryMonth(st); }
    expect(st.regions[idx(r.capital)].controller).toBe(id);
    expect(civilWarOf(st, 'FRA')).toBeDefined();
    const radical0 = st.regions[idx(c.capital)].radical, legit0 = c.legitimacy;
    r.warExhaustion = REVOLT.stand;
    for (let m = 0; m < 3 && civilWarOf(st, 'FRA'); m++) militaryMonth(st);
    expect(civilWarOf(st, 'FRA')).toBeUndefined();
    expect(st.countries[id].alive).toBe(false);
    expect(st.regions[idx(c.capital)].radical).toBeCloseTo(radical0 * 0.6, 6);
    expect(c.legitimacy).toBeLessThan(legit0);
    expect(st.log.some((e) => e.type === 'revolution' && /is crushed/.test(e.text ?? ''))).toBe(true);
    expect(st.pendingStory?.some((x) => x.event === 'rev_crushed' && x.country === 'FRA')).toBe(true);
  });

  it('a victorious revolution installs its programme and unsettles the neighbours', () => {
    const st = game(); const c = st.countries.FRA;
    ripe(c);
    const id = startRevolution(st, c, ['intelligentsia'])!;
    const rebel = st.countries[id];
    const nb = st.regions.find((x) => x.owner === 'BEL')!; const nb0 = nb.radical;
    revolutionTriumphs(st, c, rebel);
    expect(c.laws.power).toBe(rebel.laws.power);
    expect(c.laws.press).toBe(rebel.laws.press);
    expect(c.leader.name).toBe(rebel.leader.name);
    expect(c.legitimacy).toBe(55);
    expect(nb.radical).toBeCloseTo(Math.min(0.9, nb0 + 0.04), 6);
  });
});

describe('REVOLT-01 the 1836 civil wars', () => {
  it('rebels start with an army raised in the region they hold', () => {
    const st = game();
    const car = st.countries.CAR, bas = st.regions[idx('SPA_BAS')];
    expect(bas.controller).toBe('CAR');
    expect(car.army.manpower).toBe(Math.round(bas.pop * REVOLT.armyShare));
  });

  it('Historical Mode: the Texas Revolution ends as recorded (April 1836), Texas independent', () => {
    const st = game('historical');
    for (let m = 0; m < 4; m++) stepMonth(st);
    expect(st.wars.find((w) => w.id === 'war_texas')).toBeUndefined();
    expect(st.regions[idx('TEX_TEX')].owner).toBe('TEX');
    expect(st.log.some((e) => /Texas Revolution ends \(attackers victorious, as recorded\)/.test(e.text ?? ''))).toBe(true);
  });

  it('Sandbox: the Carlist war is fought out; the Carlist stronghold still stands after three months', () => {
    const st = game('sandbox');
    for (let m = 0; m < 3; m++) stepMonth(st);
    const w = st.wars.find((x) => x.id === 'war_carlist_1');
    expect(w).toBeDefined();
    expect(w!.battles).toBeGreaterThan(0);
    expect(st.regions[idx('SPA_BAS')].controller).toBe('CAR');
  });
});

describe('REVOLT-01 save contract', () => {
  it('accepts the revolution clock and the rebel link, and rejects malformed ones', () => {
    const st = game(); const c = st.countries.FRA;
    expect(() => validateCountryRecord('FRA', { ...c, revolution: { progress: 0.3, since: 4 }, rebelOf: 'SPA' }, 'countries.FRA')).not.toThrow();
    expect(() => validateCountryRecord('FRA', { ...c, revolution: { progress: 'x', since: 4 } }, 'countries.FRA')).toThrow();
    expect(() => validateCountryRecord('FRA', { ...c, rebelOf: 5 }, 'countries.FRA')).toThrow();
  });
});
