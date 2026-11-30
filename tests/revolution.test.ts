// REVOLUTION-01: V3-style revolutions from refused movements, ending in a civil war.
import { describe, expect, it } from 'vitest';
import { loadNodeData } from '../src/engine/node';
import { createGame } from '../src/engine/init';
import { execute } from '../src/engine/commands';
import { REVOLUTION, revolutionMonth, revolutionRate, breakOut } from '../src/engine/systems/revolution';
import { movementDemand } from '../src/engine/systems/politicalMovements';

loadNodeData();
/** A country with a strong liberal movement (demand: free press) and some radicals. */
function brewing(player: string | null) {
  const st = createGame({ mode: 'sandbox', seed: 2, player });
  const c = st.countries.FRA; c.laws.press = 'censorship';
  c.igs.intelligentsia.clout = 0.5; c.igs.petty_bourgeoisie.clout = 0.3; c.igs.industrialists.clout = 0.2;
  c.polMovements = { liberal: { activism: 0.9, since: 0 } }; c.radicalism = 0.2; c.legitimacy = 30;
  for (const r of st.regions.filter((x) => x.owner === 'FRA')) r.literacy = 0.6;
  return { st, c };
}
const months = (st: ReturnType<typeof createGame>, n: number) => { for (let i = 0; i < n; i++) { st.tick++; revolutionMonth(st); } };

describe('REVOLUTION-01 revolutions', () => {
  it('a refused movement starts a revolution whose progress grows; it falls back when the demand is met', () => {
    const { st, c } = brewing('FRA');
    expect(movementDemand(c, 'liberal')).toEqual(['press', 'free_press']);
    expect(revolutionRate(st, c, 'liberal')).toBeGreaterThan(REVOLUTION.base);
    months(st, 1); expect(c.revolution?.movement).toBe('liberal');
    const p1 = c.revolution!.progress; months(st, 2); expect(c.revolution!.progress).toBeGreaterThan(p1);
    // every demand of the movement met (its next demand would carry the revolution on otherwise)
    c.laws.press = 'free_press'; (c.laws as Record<string, string>).church = 'freedom_of_conscience'; c.laws.power = 'census_suffrage';
    expect(revolutionRate(st, c, 'liberal')).toBe(-REVOLUTION.decay);
    months(st, 40); expect(c.revolution).toBeUndefined();
  });
  it('the player concedes (law enacted, legitimacy cost) and the revolution ends', () => {
    const { st, c } = brewing('FRA'); months(st, 2); const leg = c.legitimacy;
    expect(execute(st, { type: 'concede_revolution' }).ok).toBe(true);
    expect(c.laws.press).toBe('free_press'); expect(c.legitimacy).toBeLessThan(leg); expect(c.revolution).toBeUndefined();
    expect(execute(st, { type: 'concede_revolution' }).ok).toBe(false);
  });
  it('at 100 % the most radical states break away with the movement\'s law and part of the army; a civil war begins', () => {
    const { st, c } = brewing('FRA'); months(st, 1);
    const regs = st.regions.filter((r) => r.owner === 'FRA'); regs.forEach((r, i) => { r.radical = i === 0 ? 0.9 : 0.1; });
    const men = c.army.manpower;
    c.revolution!.progress = 1; const id = breakOut(st, c)!;
    const rebel = st.countries[id];
    expect(rebel.kind).toBe('rebel'); expect(rebel.laws.press).toBe('free_press'); expect(c.laws.press).toBe('censorship');
    expect(st.regions.find((r) => r.id === regs[0].id)!.owner === id || regs[0].id === c.capital).toBe(true);
    expect(c.army.manpower + rebel.army.manpower).toBeCloseTo(men, 0);
    const war = st.wars.find((w) => w.kind === 'civil' && w.attackers.members.includes(id) && w.defenders.members.includes('FRA'));
    expect(war).toBeDefined(); expect(war!.goals.some((g) => g.type === 'overthrow')).toBe(true);
    expect(st.regions.find((r) => r.id === c.capital)!.owner).toBe('FRA');
  });
  it('Sandbox AI acts at half way (concede, or repress when autocratic); Historical AI has no movement revolutions', () => {
    const { st, c } = brewing(null); months(st, 1); c.revolution!.progress = REVOLUTION.aiAct; c.laws.power = 'census_suffrage';
    months(st, 1); expect(c.revolution).toBeUndefined(); expect(c.laws.press).toBe('free_press');
    const b = brewing(null); b.c.laws.power = 'autocracy'; months(b.st, 1); b.c.revolution!.progress = REVOLUTION.aiAct; months(b.st, 1);
    expect(b.c.polMovements!.liberal.suppressedUntil).toBeGreaterThan(b.st.tick - 1);
    const h = createGame({ mode: 'historical', seed: 2, player: null }); const hc = h.countries.FRA; hc.laws.press = 'censorship'; hc.polMovements = { liberal: { activism: 0.9, since: 0 } };
    months(h, 3); expect(hc.revolution).toBeUndefined();
  });
});
