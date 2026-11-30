// ECON-PRICE-01: monthly price history for the goods window chart (V3 shows a price graph per good). Recorded on the
// UI side from the snapshots the simulation already sends, so the game state and saves are unchanged. The trade-off:
// the history starts when this session starts (or a save is loaded) and keeps the last PRICE_MONTHS months.
import type { GameState } from '../../engine/types';

export const PRICE_MONTHS = 240;
/** Key used for the world price of a good. */
export const WORLD = '*';

export class PriceHistory {
  private rows = new Map<string, Float32Array>();
  private ticks = new Int32Array(PRICE_MONTHS);
  private n = 0;
  private last: number | null = null;
  private scope = '';

  /** Call on every game change; samples once per month. Time going backwards or another game (mode, seed, player) clears it. */
  record(st: Pick<GameState, 'tick' | 'marketPrices' | 'worldPrices' | 'seed' | 'mode' | 'player'>): boolean {
    const scope = `${st.mode}|${st.seed}|${st.player ?? ''}`;
    if (scope !== this.scope || (this.last !== null && st.tick < this.last)) { this.reset(); this.scope = scope; }
    if (st.tick === this.last) return false;
    const i = this.n % PRICE_MONTHS;
    for (const row of this.rows.values()) row[i] = NaN; // markets that no longer exist show a gap
    const put = (k: string, v: number) => { let row = this.rows.get(k); if (!row) { row = new Float32Array(PRICE_MONTHS).fill(NaN); this.rows.set(k, row); } row[i] = v; };
    for (const [m, prices] of Object.entries(st.marketPrices)) for (const [g, v] of Object.entries(prices)) put(`${m}|${g}`, v);
    for (const [g, v] of Object.entries(st.worldPrices)) put(`${WORLD}|${g}`, v);
    this.ticks[i] = st.tick; this.n++; this.last = st.tick;
    return true;
  }
  reset() { this.rows.clear(); this.n = 0; this.last = null; }
  get samples() { return Math.min(this.n, PRICE_MONTHS); }

  /** Oldest first; months without a value for this market are left out. */
  series(market: string, good: string): { ticks: number[]; values: number[] } {
    const row = this.rows.get(`${market}|${good}`); const ticks: number[] = [], values: number[] = [];
    if (!row) return { ticks, values };
    const len = this.samples, start = this.n > PRICE_MONTHS ? this.n % PRICE_MONTHS : 0;
    for (let k = 0; k < len; k++) { const j = (start + k) % PRICE_MONTHS; const v = row[j]; if (!Number.isNaN(v)) { ticks.push(this.ticks[j]); values.push(v); } }
    return { ticks, values };
  }
  /** Both series on the months where the market has a price (the world price is recorded every month). */
  paired(market: string, good: string): { ticks: number[]; local: number[]; world: number[] } {
    const a = this.series(market, good), w = this.series(WORLD, good); const wm = new Map(w.ticks.map((t, k) => [t, w.values[k]]));
    const ticks: number[] = [], local: number[] = [], world: number[] = [];
    a.ticks.forEach((t, k) => { const wv = wm.get(t); if (wv !== undefined) { ticks.push(t); local.push(a.values[k]); world.push(wv); } });
    return { ticks, local, world };
  }
}
export const priceHistory = new PriceHistory();
/** Month label for a tick (tick 0 = 1/1836). */
export const monthLabel = (t: number) => `${(t % 12) + 1}/${1836 + Math.floor(t / 12)}`;
