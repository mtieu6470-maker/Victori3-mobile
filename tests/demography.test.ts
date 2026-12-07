// DEMO-02: medical knowledge lowers mortality only as far as it reaches people (by literacy); a rising standard of
// living lowers mortality less than before (DEMO2.solDeath), so 19th-century growth stays near the Maddison path.
import { describe, expect, it } from 'vitest';
import { loadNodeData } from '../src/engine/node';
import { createGame } from '../src/engine/init';
import { DEMO2, healthReach, medicalMortality, populationMonth } from '../src/engine/systems/population';
import type { GameState } from '../src/engine/types';

loadNodeData();
const MORTALITY_TECHS = ['anesthesia', 'public_health', 'germ_theory', 'antiseptic_surgery'];

/** Population of one Qing region after a year, at the given literacy, with or without the 19th-century medical techs. */
function grown(literacy: number, techs: boolean): number {
  const st: GameState = createGame({ mode: 'historical', seed: 1, player: null as unknown as string });
  const c = st.countries.QNG;
  if (techs) c.techs = [...new Set([...c.techs, ...MORTALITY_TECHS])];
  else c.techs = c.techs.filter((t) => !MORTALITY_TECHS.includes(t));
  const r = st.regions.find((x) => x.id === 'QNG_HUB')!;
  r.literacy = literacy; r.sol = 0.6; r.devastation = 0; delete (r as { famine?: number }).famine; r.epidemic = null;
  const p0 = r.pop;
  for (let m = 0; m < 12; m++) { r.literacy = literacy; populationMonth(st); }
  return r.pop / p0;
}

describe('DEMO-02 health reach', () => {
  it('the share of medical knowledge that reaches people rises with literacy, from a floor to 1', () => {
    expect(healthReach(0)).toBe(DEMO2.reachFloor);
    expect(healthReach(DEMO2.reachFullAt)).toBe(1);
    expect(healthReach(0.99)).toBe(1);
    expect(healthReach(DEMO2.reachFullAt / 2)).toBeCloseTo(0.5);
  });

  it('the same medical techs add more growth in a literate region than in an illiterate one', () => {
    const gainLow = grown(0.05, true) / grown(0.05, false) - 1;
    const gainHigh = grown(0.5, true) / grown(0.5, false) - 1;
    expect(gainLow).toBeGreaterThanOrEqual(0);
    expect(gainHigh).toBeGreaterThan(gainLow * 3);
  });

  it('mass medicine (antibiotics, vaccines, insecticides) reaches most people whatever their schooling', () => {
    const st = createGame({ mode: 'historical', seed: 1, player: null as unknown as string });
    const c = st.countries.QNG;
    c.techs = c.techs.filter((t) => !MORTALITY_TECHS.includes(t));
    expect(medicalMortality(c, 0.05)).toBe(0);
    c.techs = [...c.techs, 'antibiotics'];
    const low = medicalMortality(c, 0.05), high = medicalMortality(c, 0.95);
    expect(high).toBeLessThan(0);
    expect(low / high).toBeCloseTo(DEMO2.massFloor);
    c.techs = [...c.techs.filter((t) => t !== 'antibiotics'), 'germ_theory'];
    expect(medicalMortality(c, 0) / medicalMortality(c, 0.95)).toBeCloseTo(DEMO2.reachFloor);
  });
});
