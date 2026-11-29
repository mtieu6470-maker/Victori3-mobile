// AI-MECH-02: Sandbox AI uses fleets and naval missions (FLEET-03) and mobilisation options (MIL-05), like the player.
// Historical Mode AI never does, so its calibrated history is unchanged. Deterministic: plain rules, ids sorted, no
// random draws.
import type { Country, GameState } from '../types';
import { BLOCKADE, createFleet, fleetPower, fleets, navyDefence, updateFleet, deleteFleet } from '../systems/fleets';
import { MOB_OPTIONS, mobOptions, setMobOption } from '../systems/mobilization';

/** Design parameters: smallest navy that forms a fleet; superiority needed to blockade; months of income of debt
 * above which the AI does not pay for mobilisation options. */
export const AI_MIL = { minShips: 10, blockadeEdge: 1.5, debtNoOptions: 4 } as const;
void BLOCKADE;

const enemiesOf = (st: GameState, id: string) => [...new Set(st.wars.flatMap((w) => w.attackers.members.includes(id) ? w.defenders.members : w.defenders.members.includes(id) ? w.attackers.members : []))]
  .filter((e) => st.countries[e]?.alive && st.regions.some((r) => r.owner === e && r.coastal)).sort();

export function aiMilitaryMechanicsMonth(st: GameState, c: Country): void {
  if (st.mode !== 'sandbox' || c.id === st.player || c.decentralized || !c.alive) return;
  // --- fleets
  const foes = enemiesOf(st, c.id);
  if (!foes.length || c.navy.strength < AI_MIL.minShips) { for (const f of [...fleets(c)]) deleteFleet(c, f.id); }
  else {
    if (!fleets(c).length) createFleet(c, 'Hạm đội chủ lực');
    const main = fleets(c)[0];
    const target = [...foes].sort((a, b) => st.countries[b].gdp - st.countries[a].gdp || a.localeCompare(b))[0];
    const t = st.countries[target];
    const asIfAll = { ...main, share: 1 };
    const blockade = fleetPower(st, c, asIfAll, 'blockade'), raid = fleetPower(st, c, asIfAll, 'raid');
    const mission = blockade >= navyDefence(st, t) * AI_MIL.blockadeEdge ? 'blockade' : raid > 0 ? 'raid' : 'patrol';
    if (main.mission !== mission || main.target !== (mission === 'patrol' ? undefined : target)) updateFleet(st, c, main.id, { mission, target: mission === 'patrol' ? null : target });
    // an escort fleet while our convoys are raided
    const esc = fleets(c).find((f) => f.mission === 'escort');
    if ((c.raided ?? 0) > 0 && !esc) { if (!createFleet(c, 'Hạm đội hộ tống')) updateFleet(st, c, fleets(c)[fleets(c).length - 1].id, { mission: 'escort' }); }
    else if (!(c.raided ?? 0) && esc) deleteFleet(c, esc.id);
  }
  // --- mobilisation options: all unlocked ones while mobilised and solvent; none otherwise
  const solvent = c.debt / Math.max(1, c.income) < AI_MIL.debtNoOptions;
  if (c.army.mobilized && solvent) { for (const id of Object.keys(MOB_OPTIONS).sort()) if (!mobOptions(c).includes(id)) setMobOption(c, id, true); }
  else for (const id of [...mobOptions(c)]) setMobOption(c, id, false);
}
