// FLEET-02: compares simulated ship counts with the sourced benchmarks (historical_data/navy/naval_counts_by_class.csv,
// ChatGPT CG-152). Counts only principal combatants (fleet.ts principalRole). Blank source cells are skipped, never 0.
// Usage: npx tsx tools/navy-calib.ts [seed]
import { readFileSync } from 'node:fs';
import { parseCsv } from './lib/csv';
import { loadNodeData } from '../src/engine/node';
import { createGame } from '../src/engine/init';
import { stepMonth } from '../src/engine/simulation';
import { principalRole } from '../src/engine/systems/fleet';

const ENTITY: Record<string, string[]> = {
  'Russian Empire': ['RUS'], 'Soviet Union': ['RUS', 'N_USSR'], Russia: ['RUS'], Britain: ['GBR'], 'United Kingdom': ['GBR'], France: ['FRA'],
  'Ottoman Empire': ['TUR'], 'Türkiye (modern Ottoman-geography proxy)': ['TUR'], 'United States': ['USA'],
  'German Empire': ['GER', 'PRU'], Germany: ['GER', 'PRU'], 'Empire of Japan': ['JAP'], Japan: ['JAP'], Italy: ['ITA', 'SAR'],
};
const rows = parseCsv(readFileSync('historical_data/navy/naval_counts_by_class.csv', 'utf8')).slice(1);
const bench = new Map<string, number>(); // year|entity -> principal combatants
for (const r of rows) {
  const [year, , ent, cls, count, , , , , subsetOf] = r; const y = Number(year);
  if (!count || subsetOf || !principalRole(cls, y)) continue;
  bench.set(`${y}|${ent}`, (bench.get(`${y}|${ent}`) ?? 0) + Number(count));
}
const years = [...new Set([...bench.keys()].map((k) => Number(k.split('|')[0])))].sort((a, b) => a - b);
loadNodeData();
const st = createGame({ mode: 'historical', seed: Number(process.argv[2] ?? 1), player: null });
for (const y of years) {
  while (st.date.y < y) stepMonth(st);
  for (const [k, real] of bench) {
    const [yy, ent] = k.split('|'); if (Number(yy) !== y) continue;
    const id = (ENTITY[ent] ?? []).find((i) => st.countries[i]?.alive);
    const sim = id ? st.countries[id].navy.strength : NaN;
    console.log(`${y}\t${ent}\t${id ?? '-'}\tsource ${real}\tsim ${Number.isFinite(sim) ? sim.toFixed(0) : '-'}\tratio ${Number.isFinite(sim) ? (sim / real).toFixed(2) : '-'}`);
  }
}
