// AMPHIB-01: amphibious assaults (V3 reference: landings need transport capacity, and marines fight better from the
// sea; original rules and numbers). A battle for a region the attacker cannot reach by land is an amphibious assault;
// an attacker with landing ships (technology amphibious_warfare) gets `landingShips`, and one fielding marine infantry
// as its infantry type gets `marines` on top. Applies to the player and to Sandbox AI only, so Historical Mode AI
// battles are unchanged. Deterministic.
import type { Country, GameState } from '../types';
import { fieldedUnit } from './armyComposition';

export const AMPHIB = { landingShips: 1.25, marines: 1.15 } as const;

export function amphibiousFactor(st: GameState, c: Country | undefined): number {
  if (!c || !(st.mode === 'sandbox' || c.id === st.player)) return 1;
  let f = 1;
  if (c.techs.includes('amphibious_warfare')) f *= AMPHIB.landingShips;
  if (fieldedUnit(c, 'infantry').id === 'marine_infantry') f *= AMPHIB.marines;
  return f;
}
