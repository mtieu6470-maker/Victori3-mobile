// Soak run (STAB-01): full campaign 1836-2026; every 5 years checks NaN/Infinity, the state contract and a save round-trip.
// Usage: npx tsx tools/soak-campaign.ts <historical|sandbox> [seed] [player]
import { loadNodeData } from '../src/engine/node';
import { createGame } from '../src/engine/init';
import { stepMonth } from '../src/engine/simulation';
import { validateNestedState } from '../src/engine/stateContract';
import { serialize, deserialize } from '../src/engine/save';
loadNodeData();
const mode = process.argv[2] as 'historical' | 'sandbox'; const seed = Number(process.argv[3] ?? 1); const player = process.argv[4] ?? null;
const st0 = createGame({ mode, seed, player });
let st = st0;
const bad = (o: unknown, path: string, out: string[], depth = 0) => {
  if (out.length > 15 || depth > 7) return;
  if (typeof o === 'number') { if (!Number.isFinite(o)) out.push(`${path}=${o}`); return; }
  if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) bad(v, `${path}.${k}`, out, depth + 1);
};
let t = Date.now(); let lastY = st.date.y;
try {
  while (st.date.y < 2027 && !(st.date.y === 2026 && st.date.m === 12)) {
    stepMonth(st);
    if (st.date.y !== lastY && st.date.m === 1) {
      lastY = st.date.y;
      if (st.date.y % 5 === 0) {
        const out: string[] = []; bad(st.countries, 'countries', out); bad(st.regions.slice(0, 662), 'regions', out);
        let err = ''; try { validateNestedState(st); } catch (e) { err = String(e).slice(0, 300); }
        let rt = ''; try { const s = serialize(st); st = deserialize(s); rt = `save ${(s.length / 1e6).toFixed(1)}MB`; } catch (e) { rt = 'SAVE FAIL ' + String(e).slice(0, 200); }
        const alive = Object.values(st.countries).filter((c) => c.alive);
        console.log(`${st.date.y} ${((Date.now() - t) / 5000).toFixed(1)}s/yr alive=${alive.length} wars=${st.wars.length} ${rt} nan=${out.length ? out.slice(0, 5).join(',') : 0} ${err ? 'CONTRACT ' + err : ''}`);
        t = Date.now();
      }
    }
  }
  console.log('DONE', st.date.y, st.date.m);
} catch (e) { console.log('CRASH at', st.date.y, st.date.m, (e as Error).stack?.slice(0, 1500)); }
