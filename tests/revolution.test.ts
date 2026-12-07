// REVOLT-01: revolutions run on a clock and are fought as civil wars by a revolutionary state; the 1836 civil wars end
// as recorded in Historical Mode and are fought out in Sandbox.
import { describe, expect, it } from 'vitest';
import { loadNodeData } from '../src/engine/node';
import { createGame } from '../src/engine/init';
import { stepMonth } from '../src/engine/simulation';
import { REVOLT, civilWarOf, programme, revolutionCause, revolutionMonth, revolutionPressure, revolutionRegions, startRevolution, revolutionTriumphs } from '../src/engine/systems/revolution';
import { bordersOf } from '../src/engine/cache';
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

describe('POL-CAL-01 causes of revolution', () => {
  /** A calm France (no popular pressure) with a strong liberal movement demanding a free press. */
  function liberalFrance(st: GameState) {
    const c = st.countries.FRA;
    c.radicalism = 0.05; c.legitimacy = 55; c.reform = null;
    for (const g of Object.keys(c.igs) as (keyof typeof c.igs)[]) c.igs[g].approval = 3;
    c.laws.press = 'limited_press';
    c.lawMovements = [{ id: 'liberal', group: 'press', value: 'free_press', support: 0.25, strength: 1 }];
    return c;
  }

  it('a strong ignored movement turns revolutionary when an angry group wants its demand; debating it stops that', () => {
    const st = game(); const c = liberalFrance(st);
    expect(revolutionCause(c)).toBeUndefined(); // nobody angry
    c.igs.intelligentsia = { clout: 0.1, approval: -5 };
    const x = revolutionCause(c)!;
    expect(x.kind).toBe('movement');
    expect(x.demand).toEqual(['press', 'free_press']);
    expect(x.backers).toEqual(['intelligentsia']);
    // moveRate × activism 1 × anger 0.1·4 × legitimacy factor (75−55)/25
    expect(x.speed).toBeCloseTo(REVOLT.moveRate * 0.4 * 0.8, 9);
    // a weaker movement drives it more slowly; one at the threshold not at all
    c.lawMovements![0].strength = 0.8;
    expect(revolutionCause(c)!.speed).toBeCloseTo(REVOLT.moveRate * 0.5 * 0.4 * 0.8, 9);
    // the demand under debate: the movement waits (only the elites' anger is left)
    c.lawMovements![0].strength = 1;
    c.reform = { group: 'press', value: 'free_press', progress: 0.1, startedTick: 0 };
    expect(revolutionCause(c)?.kind).toBe('elite');
    // an angry group that does not want the demand does not back the movement
    c.reform = null; c.igs.intelligentsia.approval = 3; c.igs.clergy = { clout: 0.3, approval: -5 };
    expect(revolutionCause(c)?.kind).toBe('elite');
    expect(revolutionCause(c)?.backers).toEqual(['clergy']);
  });

  it('a movement-led revolution fights for the movement\'s demand', () => {
    const st = game(); const c = liberalFrance(st);
    c.igs.intelligentsia = { clout: 0.1, approval: -5 };
    expect(programme(st, c, ['intelligentsia'], ['press', 'free_press']).filter(([g]) => g === 'press')).toEqual([['press', 'free_press']]);
    expect(programme(st, c, ['intelligentsia'], ['press', 'free_press'])[0]).toEqual(['press', 'free_press']);
    revolutionMonth(st);
    expect(c.revolution?.progress).toBeCloseTo(revolutionCause(c)!.speed, 9);
    expect(st.log.some((e) => e.type === 'revolution' && /Liberal movement turns revolutionary/.test(e.text ?? ''))).toBe(true);
    c.revolution!.progress = 0.999;
    revolutionMonth(st);
    const w = civilWarOf(st, 'FRA')!;
    expect(w).toBeDefined();
    expect(st.countries[w.attackers.leader].laws.press).toBe('free_press');
  });

  it('the organised anger of the elites drives a reaction even without popular radicalism; the army\'s does not', () => {
    const st = game(); const c = liberalFrance(st);
    c.lawMovements = []; c.legitimacy = 45;
    c.igs.landowners = { clout: 0.4, approval: -6 };
    const x = revolutionCause(c)!;
    expect(x.kind).toBe('elite');
    expect(x.speed).toBeCloseTo(REVOLT.eliteRate * (0.4 * 5 - REVOLT.eliteAt) * 1, 9);
    expect(Object.fromEntries(programme(st, c, x.backers))).toMatchObject({ power: 'autocracy', press: 'censorship' });
    // little anger: no elite cause; anger just above the threshold drives no clock either (slower than minSpeed)
    c.igs.landowners = { clout: 0.04, approval: -2 };
    expect(revolutionCause(c)).toBeUndefined();
    c.igs.landowners = { clout: 0.12, approval: -2 };
    expect(REVOLT.eliteRate * (0.12 - REVOLT.eliteAt)).toBeLessThan(REVOLT.minSpeed);
    expect(revolutionCause(c)).toBeUndefined();
    // an angry army stages coups, not revolutions
    c.igs.landowners.approval = 3; c.igs.armed_forces = { clout: 0.6, approval: -8 };
    expect(revolutionCause(c)).toBeUndefined();
  });

  it('an outbreak pushes the running clocks of the neighbours on, short of their own outbreak', () => {
    const st = game(); const c = st.countries.FRA;
    ripe(c);
    const [a, b] = [...bordersOf(st, 'FRA')].filter((id) => st.countries[id]?.alive && st.countries[id].kind !== 'rebel');
    st.countries[a].revolution = { progress: 0.3, since: 0 };
    st.countries[b].revolution = { progress: 0.95, since: 0 };
    expect(startRevolution(st, c, ['intelligentsia'])).toBeTruthy();
    expect(st.countries[a].revolution!.progress).toBeCloseTo(0.3 + REVOLT.contagion, 9);
    expect(st.countries[b].revolution!.progress).toBeCloseTo(0.99, 9);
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
