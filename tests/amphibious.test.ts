// AMPHIB-01: landing ships and marines strengthen amphibious assaults for the player and Sandbox AI only.
import { describe, expect, it } from 'vitest';
import { loadNodeData } from '../src/engine/node';
import { createGame } from '../src/engine/init';
import { execute } from '../src/engine/commands';
import { AMPHIB, amphibiousFactor } from '../src/engine/systems/amphibious';

loadNodeData();

describe('AMPHIB-01 amphibious assaults', () => {
  it('landing ships and marines multiply; Historical AI gets nothing; Sandbox AI does', () => {
    const st = createGame({ mode: 'historical', seed: 1, player: 'USA' }); const usa = st.countries.USA;
    expect(amphibiousFactor(st, usa)).toBe(1);
    usa.techs.push('motorized_logistics', 'amphibious_warfare');
    expect(amphibiousFactor(st, usa)).toBeCloseTo(AMPHIB.landingShips, 9);
    expect(execute(st, { type: 'set_unit_type', arm: 'infantry', unit: 'marine_infantry' }).ok).toBe(true);
    expect(amphibiousFactor(st, usa)).toBeCloseTo(AMPHIB.landingShips * AMPHIB.marines, 9);
    const gbr = st.countries.GBR; gbr.techs.push('motorized_logistics', 'amphibious_warfare');
    expect(amphibiousFactor(st, gbr)).toBe(1); // Historical AI
    const sb = createGame({ mode: 'sandbox', seed: 1, player: null }); sb.countries.GBR.techs.push('motorized_logistics', 'amphibious_warfare');
    expect(amphibiousFactor(sb, sb.countries.GBR)).toBeCloseTo(AMPHIB.landingShips, 9);
  });
});
