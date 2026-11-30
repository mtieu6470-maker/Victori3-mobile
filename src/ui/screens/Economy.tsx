/** TRADE-01: the viewed country's trade routes; the player opens, levels and closes them (rules in tradeRoutes.ts). */
function RoutesView({ st }: { st: GameState }) {
  const id = viewedId(st); const c = st.countries[id]; const mine = canCommand(st, id); const mk = marketOf(st, c);
  const [good, setGood] = useState<Good>('grain'); const [dir, setDir] = useState<'import' | 'export'>('import'); const [partner, setPartner] = useState('');
  const rs = tradeRoutes(c); const need = convoysNeeded(c); const cap = convoyCapacity(st, c); const eff = convoyEfficiency(st, c);
  const stats = st.marketStats ?? {};
  // candidate partners: for an import, markets with a surplus of the good; for an export, markets short of it
  const cands = Object.keys(stats).filter((m) => m !== mk && st.countries[m]?.alive && stats[m][good] && (dir === 'import' ? stats[m][good].supply > stats[m][good].demand : stats[m][good].demand > stats[m][good].supply))
    .sort((a, b) => (dir === 'import' ? (stats[b][good].supply - stats[b][good].demand) - (stats[a][good].supply - stats[a][good].demand) : (stats[b][good].demand - stats[b][good].supply) - (stats[a][good].demand - stats[a][good].supply)) || a.localeCompare(b)).slice(0, 30);
  const p = cands.includes(partner) ? partner : cands[0] ?? '';
  const why = p ? routeBlock(st, c, good, p, dir, (x) => marketOf(st, x), authorityFree(c), toolOk(st, c, 'trade_route')) : 'Không có thị trường phù hợp';
  return (
    <div>
      <div class="kv"><span class="k">Đoàn hộ tống cần / sẵn có</span><span class={`v num ${eff < 1 ? 'neg' : ''}`}>{need} / {cap} tàu{eff < 1 ? ` · hiệu quả ${pct(eff)}` : ''}</span></div>
      {rs.length ? <table class="dt">
        <thead><tr><th>Hàng</th><th>Đối tác</th><th>Chiều</th><th class="r">Cấp</th>{mine && <th />}</tr></thead>
        <tbody>{rs.map((r) => (
          <tr key={r.good + r.partner} style="cursor:default">
            <td><span class="cell-ic"><GoodIcon g={r.good} /><span class="nm">{GOOD_VI[r.good]}</span></span></td>
            <td><span class="cell-ic"><Flag c={st.countries[r.partner]} sm /><span class="sub">{shortName(st, r.partner)}</span></span></td>
            <td>{r.dir === 'import' ? 'Ta nhập' : 'Ta xuất'}</td>
            <td class="r num">{r.level}/{TRADE_ROUTE.maxLevel}</td>
            {mine && <td class="r"><span class="btns">
              <button class="btn sm" disabled={r.level <= 1} onClick={() => send({ type: 'trade_route_level', good: r.good, partner: r.partner, level: r.level - 1 }, 'Giảm cấp tuyến')}>−</button>
              <button class="btn sm" disabled={r.level >= TRADE_ROUTE.maxLevel} onClick={() => send({ type: 'trade_route_level', good: r.good, partner: r.partner, level: r.level + 1 }, 'Tăng cấp tuyến')}>+</button>
              <button class="btn sm danger" onClick={() => send({ type: 'trade_route_close', good: r.good, partner: r.partner }, `Đóng tuyến ${GOOD_VI[r.good]}`)}>Đóng</button></span></td>}
          </tr>))}</tbody>
      </table> : <div class="empty sm">Chưa có tuyến thương mại.</div>}
      {mine && <div class="option" style="margin-top:8px">
        <div class="oh"><span class="ot">Mở tuyến mới</span><span class="tag flat">{TRADE_ROUTE.authority} thẩm quyền</span></div>
        <div class="kv"><span class="k">Hàng</span><span class="v"><select value={good} onChange={(e) => setGood((e.target as HTMLSelectElement).value as Good)}>{GOODS.map((g) => <option key={g} value={g}>{GOOD_VI[g]}</option>)}</select></span></div>
        <div class="kv"><span class="k">Chiều</span><span class="v"><select value={dir} onChange={(e) => setDir((e.target as HTMLSelectElement).value as 'import' | 'export')}><option value="import">Ta nhập</option><option value="export">Ta xuất</option></select></span></div>
        <div class="kv"><span class="k">Đối tác</span><span class="v"><select value={p} onChange={(e) => setPartner((e.target as HTMLSelectElement).value)}>{cands.map((m) => <option key={m} value={m}>{shortName(st, m)}</option>)}</select></span></div>
        <div class="btns"><button class="btn sm" disabled={!!why} title={why ?? ''} onClick={() => send({ type: 'trade_route_open', good, partner: p, dir }, `Mở tuyến ${GOOD_VI[good]}`)}>Mở tuyến</button>{why && <span class="dim" style="margin-left:6px">{why}</span>}</div>
      </div>}
      <div class="note">Mỗi cấp tuyến tăng độ mở của mặt hàng đó ở cả hai thị trường thêm {fmt(TRADE_ROUTE.openPerLevel * 100)} điểm (tối đa {fmt(TRADE_ROUTE.maxBonus * 100)}), nên có ích nhất cho thị trường bảo hộ hoặc nằm sâu trong nội địa; thị trường mậu dịch tự do ven biển vốn đã giao thương đầy đủ. Mỗi cấp cần {TRADE_ROUTE.shipsPerLevel} tàu hộ tống; sức chở = số tàu + {TRADE_ROUTE.portCapacity} cho mỗi cấp cảng. Thiếu tàu thì tuyến chỉ chạy một phần. Tuyến tự đóng khi chiến tranh với thị trường đối tác hoặc khi theo luật Cô lập. AI không mở tuyến.</div>
    </div>
  );
}

// Economy window: Overview (output, finance, employment, key goods), Market (goods grouped by category with the
// persisted market statistics; detail window per good), Buildings (grouped by sector; detail lists regions),
// Construction (opportunities ranked by the engine's own return estimate) and Budget (the engine's monthly lines).
import { useState } from 'preact/hooks';
import type { GameState, Good, Building, Region } from '../../engine/types';
import { GOODS, BUILDINGS } from '../../engine/types';
import { marketOf, marketOwner, buildCost, buildingReturn, canBuild, RECIPES, LEVEL_WORKERS, recipeFor, orderBookOf } from '../../engine/systems/economy';
import { Icon } from '../components/icons';
import { Illustration } from '../components/Illustration';
import { CompaniesTab } from './Companies';
import { methodsFor, activeMethod, methodUnitCost } from '../../engine/systems/productionMethods';
import { techName } from '../i18n/vi';
import { Sec, Metric, Delta, DBar, Bar, HBars, LineChart, Donut, Seg, modals, details, useWidth, useSort } from '../components/ui';
import { GOOD_VI, GOOD_GROUP, BUILD_VI, SUBJECT_VI, lawVi, fmt, pct, money, compact } from '../i18n/vi';
import { shortName } from '../game/names';
import { viewedId, canCommand, send, CountryLink, monthYear, focusRegion, regionName, Flag } from './common';
import { tradePartners, worldMarketGoods, worldMarketParticipants } from '../../engine/systems/worldMarket';
import { CONSUMPTION_TAX, taxedGoods } from '../../engine/systems/consumptionTax';
import { TOOL_REQ, toolOk } from '../../engine/unlocks';
import { setGoodLens } from '../map/lenses';
import { TRADE_ROUTE, convoyCapacity, convoyEfficiency, convoysNeeded, routeBlock, tradeRoutes } from '../../engine/systems/tradeRoutes';
import { authorityFree } from '../../engine/systems/decrees';
import { ui, useGame } from '../game/ui';
import { marketTiers } from '../../engine/systems/marketTiers';
import { SUBJECT_TYPES } from '../../engine/systems/subjects';
import { TARIFF_RANGE, TARIFF_STEP, goodTariff } from '../../engine/systems/tariffs';
import { priceHistory, monthLabel } from '../game/priceHistory';

const GOOD_BG: Record<string, string> = { grain: '#4d4a2b', cash_crops: '#33502e', cotton: '#4d4c48', timber: '#4f3b25', coal: '#2c2f30', iron: '#3a4148', steel: '#33414d', textiles: '#57323f', tools: '#4a4230', arms: '#552f2a', luxury: '#46335f', opium: '#552c47', clothes: '#5a3a4a', furniture: '#4d3a28', paper: '#4a4a40', chemicals: '#2f4a44', engines: '#3d3f47', electricity: '#4a4520' };
export function GoodIcon({ g }: { g: string }) { return <span class="gico" style={`background:${GOOD_BG[g]};color:#ecd9a8`}><Icon name={g} /></span>; }
const GROUPS: [string, string][] = [['agri', 'Nông sản'], ['raw', 'Nguyên liệu'], ['ind', 'Hàng công nghiệp'], ['cons', 'Hàng tiêu dùng']];
const SECTOR: Record<Building, string> = { plantation: 'Nông nghiệp & khai thác', mine: 'Nông nghiệp & khai thác', logging: 'Nông nghiệp & khai thác', textile_mill: 'Công nghiệp', ironworks: 'Công nghiệp', tool_works: 'Công nghiệp', arms_works: 'Công nghiệp', luxury_workshop: 'Công nghiệp', railway: 'Hạ tầng & giáo dục', university: 'Hạ tầng & giáo dục', clothing_workshop: 'Công nghiệp', furniture_workshop: 'Công nghiệp', paper_mill: 'Công nghiệp', chemical_plant: 'Công nghiệp', motor_industry: 'Công nghiệp', power_plant: 'Hạ tầng & giáo dục' , port: 'Hạ tầng', shipyard: 'Công nghiệp'};
const PRIMARY_OUT: Partial<Record<Building, string>> = { plantation: 'Nông sản hàng hóa, bông hoặc thuốc phiện (theo tài nguyên vùng)', mine: 'Than, sắt hoặc khoáng sản quý (theo tài nguyên vùng)', logging: 'Gỗ', railway: 'Tăng tiếp cận thị trường và sản lượng vùng', university: 'Tăng biết chữ và điểm nghiên cứu' , port: 'Hạ tầng vùng ven biển +3% mỗi cấp (tối đa 5)', shipyard: 'Hạm đội phát triển nhanh hơn, chi phí hải quân thấp hơn'};
const outText = (b: Building) => (RECIPES[b] ? GOOD_VI[RECIPES[b]!.out] : PRIMARY_OUT[b] ?? '—');
const B_ICON = (b: Building) => (b === 'railway' ? 'construction' : b === 'university' ? 'literacy' : 'buildings');

type Row = { g: Good; price: number; world: number; supply: number | null; demand: number | null; ratio: number | null; imports: number | null; short: number | null; exportsU: number | null; usedU: number | null; unsoldU: number | null };
function marketRows(st: GameState, mk: string): Row[] {
  const prices = st.marketPrices[mk] ?? st.worldPrices; const stats = st.marketStats?.[mk];
  return GOODS.map((g) => { const s = stats?.[g]; return { g, price: prices[g], world: st.worldPrices[g], supply: s ? s.supply : null, demand: s ? s.demand : null, ratio: s && s.demand > 0 ? s.supply / s.demand : null, imports: s && s.demand > 0 ? s.imports / s.demand : null, short: s ? s.short : null , exportsU: s?.exports ?? null, usedU: s?.used ?? null, unsoldU: s?.unsold ?? null }; });
}
const status = (r: Row): { label: string; cls: string } | null => {
  if (r.short === null || r.ratio === null) return null;
  if (r.short >= 0.1) return { label: `Thiếu ${pct(r.short)}`, cls: 'down' };
  if (r.ratio >= 1.5) return { label: 'Dư thừa', cls: 'up' };
  return { label: 'Cân bằng', cls: 'flat' };
};

// ---------------------------------------------------------------- overview
function Overview({ st }: { st: GameState }) {
  const id = viewedId(st); const c = st.countries[id]; const regs = st.regions.filter((r) => r.owner === id);
  const h = st.history[id] ?? []; const bal = c.income - c.expense; const mk = marketOf(st, c);
  const emp = BUILDINGS.filter((b) => RECIPES[b] || b === 'plantation' || b === 'mine' || b === 'logging').map((b) => ({ b, v: regs.reduce((s, r) => s + r.buildings[b], 0) * LEVEL_WORKERS })).filter((x) => x.v > 0).sort((a, b) => b.v - a.v);
  const rows = marketRows(st, mk); const short = rows.filter((r) => (r.short ?? 0) >= 0.1).sort((a, b) => (b.short ?? 0) - (a.short ?? 0)); const surplus = rows.filter((r) => (r.ratio ?? 0) >= 1.5).sort((a, b) => (b.ratio ?? 0) - (a.ratio ?? 0));
  const topOut = [...regs].sort((a, b) => b.output - a.output).slice(0, 6); const outSum = regs.reduce((s, r) => s + r.output, 0) || 1;
  return (
    <div class="pad">
      <div class="metrics">
        <Metric label="GDP / năm" icon="gdp" value={money(c.gdp)} spark={h.map((x) => x.gdp)} d={h.length >= 2 ? <Delta v={h[h.length - 1].gdp / h[h.length - 2].gdp - 1} dp={1} suffix="/năm" /> : <span class="dim">chưa đủ mẫu năm</span>} />
        <Metric label="GDP / người" icon="population" value={`¤ ${fmt(c.gdp / Math.max(1, c.stats.pop), 1)}`} d={<span class="dim">công nghiệp {pct(c.stats.industry, 1)}</span>} />
        <Metric label="Cán cân tháng" icon="treasury" value={<span class={bal >= 0 ? 'pos' : 'neg'}>{bal >= 0 ? '+' : '−'}{compact(Math.abs(bal))}</span>} d={<span class="dim">thu {compact(c.income)} · chi {compact(c.expense)}</span>} onClick={() => ui.tab('economy', 'budget')} />
        <Metric label="Ngân khố · nợ" icon="scroll" value={money(c.treasury)} d={<span class={c.debt > 0 ? 'neg' : 'dim'}>nợ {compact(c.debt)}</span>} />
      </div>
      <div class="cols c2">
        <div>
          <Sec title="GDP theo năm" icon="gdp"><LineChart years={h.map((x) => x.y)} series={[{ name: 'GDP', color: '#93c47a', values: h.map((x) => x.gdp) }]} fmtY={compact} height={120} /></Sec>
          <Sec title="Công suất việc làm theo công trình" icon="factory" x="vị trí tối đa">
            {emp.length ? <HBars rows={emp.map((e) => ({ label: BUILD_VI[e.b], v: e.v, key: e.b }))} fmtV={compact} /> : <div class="empty sm">Chưa có công trình sản xuất.</div>}
            <div class="note">Đây là số vị trí tối đa theo cấp công trình, không phải số lao động thực tế. Lao động thực tế còn phụ thuộc lực lượng lao động và mức thiếu nguyên liệu.</div>
          </Sec>
        </div>
        <div>
          <Sec title="Vùng sản lượng lớn nhất" icon="map" x="¤ / tháng">
            {topOut.map((r) => <div class="row tap" key={r.id} onClick={() => focusRegion(r.id)}><div class="grow"><div class="t sm">{regionName(r.id)}</div><Bar frac={r.output / topOut[0].output} /></div><span class="num">¤ {compact(r.output)}</span><span class="num dim" style="width:44px;text-align:right">{pct(r.output / outSum)}</span></div>)}
          </Sec>
          <Sec title="Thị trường" icon="market" x={mk === id ? 'quốc gia' : `chung · ${shortName(st, mk)}`} go={() => ui.tab('economy', 'market')}>
            <div class="kv"><span class="k">Thiếu hụt</span><span class="v">{short.length ? short.slice(0, 4).map((r) => `${GOOD_VI[r.g]} ${pct(r.short ?? 0)}`).join(' · ') : 'Không'}</span></div>
            <div class="kv"><span class="k">Dư thừa</span><span class="v">{surplus.length ? surplus.slice(0, 4).map((r) => GOOD_VI[r.g]).join(' · ') : 'Không'}</span></div>
            <div class="kv"><span class="k">Giá cao nhất so với gốc</span><span class="v">{[...rows].sort((a, b) => b.price - a.price).slice(0, 2).map((r) => `${GOOD_VI[r.g]} ${fmt(r.price, 2)}`).join(' · ')}</span></div>
            <div class="kv"><span class="k">Luật thương mại</span><span class="v">{lawVi(c.laws.trade)}</span></div>
          </Sec>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- market
export function MarketTab({ st }: { st: GameState }) {
  const id = viewedId(st); const c = st.countries[id]; const mk = marketOf(st, c);
  const [filter, setFilter] = useState<'all' | 'short' | 'surplus'>('all');
  const { s: sort, th } = useSort<'g' | 'price' | 'ratio' | 'supply' | 'demand' | 'imports' | 'world'>('price');
  const [ref, w] = useWidth<HTMLDivElement>(); const sel = details.use()?.key;
  let rows = marketRows(st, mk);
  if (filter === 'short') rows = rows.filter((r) => (r.short ?? 0) >= 0.1);
  if (filter === 'surplus') rows = rows.filter((r) => (r.ratio ?? 0) >= 1.5);
  const val = (r: Row) => (sort.k === 'g' ? GOOD_VI[r.g] : (r[sort.k] as number | null) ?? -1);
  rows = [...rows].sort((a, b) => { const x = val(a), y = val(b); return (typeof x === 'string' ? x.localeCompare(y as string) : (x as number) - (y as number)) * sort.dir; });
  const members = Object.values(st.countries).filter((x) => x.alive && marketOf(st, x) === mk).map((x) => x.id);
  const owner = marketOwner(st, mk); // MARKET-01
  const hasStats = !!st.marketStats?.[mk];
  const mid = w >= 470, wide = w >= 600;
  const open = (g: Good) => details.toggle({ key: `good:${g}`, title: GOOD_VI[g], ctx: mk === id ? 'thị trường quốc gia' : `thị trường chung của ${owner ? shortName(st, owner) : '?'}`, body: () => <LiveGoodDetail mk={mk} g={g} fallback={st} /> });
  return (
    <div class="pad" ref={ref}>
      <div class="toolrow">
        <div class="grow"><div class="t-s">{mk === id && members.length <= 1 ? `Thị trường quốc gia ${shortName(st, id)}` : (st.countries[mk] ? `Thị trường ${shortName(st, mk)} và lãnh thổ phụ thuộc` : `Thị trường chung — ${owner ? shortName(st, owner) : '?'} làm chủ`)}</div><div class="s">Luật thương mại: {lawVi(st.countries[owner ?? id]?.laws.trade ?? c.laws.trade)}{owner && owner !== id ? ` (luật của ${shortName(st, owner)})` : ''} · {members.length} thành viên · {monthYear(st)}</div></div>
        <Seg value={filter} onChange={setFilter} options={[['all', 'Tất cả'], ['short', 'Thiếu hụt'], ['surplus', 'Dư thừa']] as const} />
      </div>
      <MarketTiers st={st} mk={mk} members={members} />
      <table class="dt">
        <thead><tr>{th('g', 'Hàng hóa')}{th('price', 'Giá', 'r')}{hasStats && th('ratio', 'Cung / cầu')}{hasStats && mid && th('supply', 'Cung', 'r')}{hasStats && mid && th('demand', 'Cầu', 'r')}{hasStats && wide && th('imports', 'Nhập', 'r')}{wide && th('world', 'Giá TG', 'r')}</tr></thead>
        <tbody>
          {GROUPS.map(([gk, gl]) => { const rs = rows.filter((r) => GOOD_GROUP[r.g] === gk); if (!rs.length) return null; return [
            <tr class="grp" key={gk}><td colSpan={7}>{gl}</td></tr>,
            ...rs.map((r) => { const s = status(r); return (
              <tr key={r.g} class={sel === `good:${r.g}` ? 'on' : ''} onClick={() => open(r.g)}>
                <td><span class="cell-ic"><GoodIcon g={r.g} /><span class="nm">{GOOD_VI[r.g]}</span></span></td>
                <td class="r"><b class="num">{fmt(r.price, 2)}</b><div class="sub"><Delta v={r.price - 1} /></div></td>
                {hasStats && <td><div class="bal">{r.ratio !== null ? <DBar v={Math.max(-1, Math.min(1, r.ratio - 1))} w={56} /> : null}<span class="num">{r.ratio !== null ? pct(r.ratio) : '—'}</span></div>{s && <div class={`sub tag ${s.cls}`}>{s.label}</div>}</td>}
                {hasStats && mid && <td class="r num">{r.supply !== null ? compact(r.supply) : '—'}</td>}
                {hasStats && mid && <td class="r num">{r.demand !== null ? compact(r.demand) : '—'}</td>}
                {hasStats && wide && <td class="r num">{r.imports !== null ? pct(r.imports) : '—'}</td>}
                {wide && <td class="r num muted">{fmt(r.world, 2)}</td>}
              </tr>); })]; })}
        </tbody>
      </table>
      {rows.length === 0 && <div class="empty">Không có mặt hàng nào khớp bộ lọc.</div>}
      <div class="note">Giá là chỉ số (1,00 = giá gốc của mặt hàng). Cung, cầu và nhập khẩu là số liệu tháng gần nhất của mô phỏng, tính theo đơn vị vật lý của từng mặt hàng. {!wide && 'Mở rộng cửa sổ hoặc xoay ngang để xem thêm cột.'}</div>
    </div>
  );
}

/** The detail window outlives the render that opened it, so it reads the current state (a tariff change shows at once). */
function LiveGoodDetail({ mk, g, fallback }: { mk: string; g: Good; fallback: GameState }) { const gm = useGame(); return <GoodDetail st={gm.st ?? fallback} mk={mk} g={g} />; }
function GoodDetail({ st, mk, g }: { st: GameState; mk: string; g: Good }) {
  const r = marketRows(st, mk).find((x) => x.g === g)!; const s = status(r); const id = viewedId(st);
  const makers = (Object.keys(RECIPES) as Building[]).filter((b) => RECIPES[b]!.out === g);
  const users = (Object.keys(RECIPES) as Building[]).filter((b) => RECIPES[b]!.inputs[g]);
  const regs = st.regions.filter((x) => x.owner === id);
  return (
    <div>
      <Illustration kind="good" subject={g} />
      <div class="btns" style="margin:4px 0 8px">
        <button class="btn sm" onClick={() => { setGoodLens(g); ui.set({ lens: 'good_price' }); details.close(); }}>Giá trên bản đồ</button>
        <button class="btn sm" onClick={() => { setGoodLens(g); ui.set({ lens: 'good_production' }); details.close(); }}>Sản xuất trên bản đồ</button>
      </div>
      <div class="metrics">
        <Metric label="Chỉ số giá" value={fmt(r.price, 2)} d={<Delta v={r.price - 1} />} />
        <Metric label="Giá thế giới" value={fmt(r.world, 2)} d={<span class="dim">chênh {r.price >= r.world ? '+' : '−'}{fmt(Math.abs(r.price - r.world), 2)}</span>} />
      </div>
      <div class="metrics">
        <Metric label="Cung / cầu" value={r.ratio !== null ? pct(r.ratio) : '—'} d={s && <span class={`tag ${s.cls}`}>{s.label}</span>} />
        <Metric label="Nhập khẩu" value={r.imports !== null ? pct(r.imports) : '—'} d={<span class="dim">trên nhu cầu</span>} />
      </div>
      <Sec title="Sản lượng tháng" x="đơn vị mô phỏng">
        <div class="kv"><span class="k">Cung trong thị trường</span><span class="v num">{r.supply !== null ? compact(r.supply) : '—'}</span></div>
        <div class="kv"><span class="k">Nhu cầu</span><span class="v num">{r.demand !== null ? compact(r.demand) : '—'}</span></div>
        <div class="kv"><span class="k">Nhập từ thị trường thế giới</span><span class="v num">{r.imports !== null && r.demand ? compact(r.imports * r.demand) : '—'}</span></div>
        <div class="kv"><span class="k">Nhu cầu không được đáp ứng</span><span class="v num">{r.short !== null ? pct(r.short) : '—'}</span></div>
        <div class="kv"><span class="k">Xuất ra thị trường thế giới</span><span class="v num">{r.exportsU !== null ? compact(r.exportsU) : '—'}</span></div>
        <div class="kv"><span class="k">Đã được sử dụng</span><span class="v num">{r.usedU !== null ? compact(r.usedU) : '—'}</span></div>
        <div class="kv"><span class="k">Dư không bán được (chưa có kho)</span><span class="v num">{r.unsoldU !== null ? compact(r.unsoldU) : '—'}</span></div>
      </Sec>
      <PriceSec mk={mk} g={g} />
      <OrdersSec st={st} mk={mk} g={g} />
      <TariffSec st={st} mk={mk} g={g} />
      {(makers.length > 0 || users.length > 0) && (
        <Sec title="Chuỗi sản xuất">
          {makers.map((b) => <div class="kv" key={b}><span class="k">Sản xuất bởi</span><span class="v"><a class="lnk" onClick={() => { ui.tab('economy', 'buildings'); openBuilding(st, b, `economy:buildings:${ui.get().country ?? ''}`); }}>{BUILD_VI[b]} ›</a> · {fmt(regs.reduce((t, x) => t + x.buildings[b], 0))} cấp trong nước</span></div>)}
          {makers.map((b) => Object.entries(RECIPES[b]!.inputs).map(([ig, q]) => <div class="kv" key={b + ig}><span class="k">Đầu vào / đơn vị</span><span class="v">{GOOD_VI[ig]} × {fmt(q as number, 2)}</span></div>))}
          {users.map((b) => <div class="kv" key={b}><span class="k">Nguyên liệu của</span><span class="v"><a class="lnk" onClick={() => { ui.tab('economy', 'buildings'); openBuilding(st, b, `economy:buildings:${ui.get().country ?? ''}`); }}>{BUILD_VI[b]} ›</a> (× {fmt(RECIPES[b]!.inputs[g] as number, 2)})</span></div>)}
        </Sec>
      )}
    </div>
  );
}

/** Building detail window (levels by region, product, inputs). Also opened from a good's production chain. */
export function openBuilding(st: GameState, b: Building, scope?: string) {
  const id = viewedId(st); const regs = st.regions.filter((r) => r.owner === id && r.buildings[b] > 0).sort((x, y) => y.buildings[b] - x.buildings[b]);
  const levels = regs.reduce((s, r) => s + r.buildings[b], 0);
  details.toggle({ key: `bld:${b}`, title: BUILD_VI[b], ctx: `${fmt(levels)} cấp · ${regs.length} vùng`, scope, body: () => (
    <div>
      <Illustration kind="building" subject={b} />
      <div class="kv"><span class="k">Sản phẩm</span><span class="v">{outText(b)}</span></div>
      {RECIPES[b] && <div class="kv"><span class="k">Đầu vào / đơn vị</span><span class="v">{Object.entries(recipeFor(st.countries[id], b)!.inputs).map(([g, q]) => `${GOOD_VI[g]} × ${fmt(q as number, 2)}`).join(' · ')}</span></div>}
      {methodsFor(b).length > 0 && <Sec title="Phương thức sản xuất" icon="buildings">
        {methodsFor(b).map((m) => {
          const c = st.countries[id]; const on = activeMethod(c, b)?.id === m.id; const unlocked = m.requires.every((t) => c.techs.includes(t));
          const prices = st.marketPrices[marketOf(st, c)] ?? st.worldPrices;
          return (
            <div class={`row${on ? ' on' : ''}`} key={m.id}>
              <div class="grow">
                <div class="t sm">{m.name_vi}{on && <span class="chip">Đang dùng{c.pmManual?.[b] ? ' (cố định)' : ''}</span>}</div>
                <div class="s">{Object.entries(m.inputs).map(([g, q]) => `${GOOD_VI[g]} × ${fmt(q as number, 2)}`).join(' · ')} · chi phí đầu vào {fmt(methodUnitCost(m, prices), 2)}/đơn vị</div>
                {!unlocked && <div class="s neg">Cần: {m.requires.filter((t) => !c.techs.includes(t)).map(techName).join(', ')}</div>}
              </div>
              {canCommand(st, id) && unlocked && !on && <button class="btn sm" onClick={() => { void send({ type: 'set_production_method', building: b, method: m.id }, `Đã chuyển sang ${m.name_vi}`); }}>Dùng</button>}
            </div>
          );
        })}
        {canCommand(st, id) && st.countries[id].pmManual?.[b] && <button class="btn sm" onClick={() => { void send({ type: 'set_production_method', building: b, method: null }, 'Phương thức tự động (tiên tiến nhất)'); }}>Tự động</button>}
        <div class="note">Mặc định dùng phương thức tiên tiến nhất đã mở khóa; năng suất của phương thức mới nằm trong hiệu ứng công nghệ.</div>
      </Sec>}
      {b !== 'railway' && b !== 'university' && <div class="kv"><span class="k">Việc làm</span><span class="v num">{compact(levels * LEVEL_WORKERS)}</span></div>}
      <Sec title="Theo vùng" x="chạm để xem trên bản đồ">
        {regs.length ? regs.map((r) => <div class="row tap" key={r.id} onClick={() => focusRegion(r.id)}><div class="grow"><div class="t sm">{regionName(r.id)}</div></div><span class="num">cấp {r.buildings[b]}</span></div>) : <div class="empty sm">Quốc gia chưa có công trình này.</div>}
      </Sec>
    </div>
  ) });
}

// ---------------------------------------------------------------- buildings
export function BuildingsTab({ st }: { st: GameState }) {
  const id = viewedId(st); const regs = st.regions.filter((r) => r.owner === id); const sel = details.use()?.key;
  const [ref, w] = useWidth<HTMLDivElement>();
  const types = BUILDINGS.map((b) => ({ b, levels: regs.reduce((s, r) => s + r.buildings[b], 0), regs: regs.filter((r) => r.buildings[b] > 0).sort((x, y) => y.buildings[b] - x.buildings[b]) })).filter((t) => t.levels > 0);
  if (!types.length) return <div class="pad"><div class="empty">Quốc gia này chưa có công trình nào.</div></div>;
  const sectors = [...new Set(types.map((t) => SECTOR[t.b]))];
  const open = (t: (typeof types)[number]) => openBuilding(st, t.b);
  return (
    <div class="pad" ref={ref}>
      <table class="dt">
        <thead><tr><th>Công trình</th><th class="r">Cấp</th><th class="r">Vùng</th>{w >= 390 && <th class="r">Việc làm</th>}{w >= 540 && <th>Sản phẩm</th>}</tr></thead>
        <tbody>
          {sectors.map((sec) => [
            <tr class="grp" key={sec}><td colSpan={5}>{sec}</td></tr>,
            ...types.filter((t) => SECTOR[t.b] === sec).map((t) => (
              <tr key={t.b} class={sel === `bld:${t.b}` ? 'on' : ''} onClick={() => open(t)}>
                <td><span class="cell-ic"><span class="gico" style="color:var(--accent)"><Icon name={B_ICON(t.b)} /></span><span class="nm">{BUILD_VI[t.b]}</span></span></td>
                <td class="r num"><b>{fmt(t.levels)}</b></td><td class="r num">{t.regs.length}</td>
                {w >= 390 && <td class="r num">{t.b === 'railway' || t.b === 'university' ? '—' : compact(t.levels * LEVEL_WORKERS)}</td>}
                {w >= 540 && <td class="muted ellipsis" style="max-width:220px">{outText(t.b)}</td>}
              </tr>
            )),
          ])}
        </tbody>
      </table>
      <div class="note">Mỗi cấp công trình sản xuất dùng {fmt(LEVEL_WORKERS)} lao động theo quy tắc của mô phỏng.</div>
    </div>
  );
}

// ---------------------------------------------------------------- construction
export function ConstructionTab({ st }: { st: GameState }) {
  const id = viewedId(st); const c = st.countries[id]; const mine = canCommand(st, id);
  const [kind, setKind] = useState<'all' | 'primary' | 'industry' | 'infra'>('all');
  const [ref, w] = useWidth<HTMLDivElement>();
  const queued = (st.constructionProjects ?? [])
    .filter((p) => p.countryId === id)
    .sort((a, b) => a.createdTick - b.createdTick || a.id.localeCompare(b.id));
  const queuedSites = new Set(queued.map((p) => `${p.regionId}|${p.building}`));
  const ops: { r: Region; b: Building; cost: number; ret: number }[] = [];
  for (const r of st.regions) if (r.owner === id) for (const b of BUILDINGS) {
    if (b === 'university' || queuedSites.has(`${r.id}|${b}`) || !canBuild(st, c, r, b)) continue;
    const ret = buildingReturn(st, c, r, b);
    if (ret > 0) ops.push({ r, b, cost: buildCost(c, b, st), ret });
  }
  ops.sort((a, b) => b.ret - a.ret);
  const cat = (b: Building) => (SECTOR[b] === 'Công nghiệp' ? 'industry' : SECTOR[b] === 'Hạ tầng & giáo dục' ? 'infra' : 'primary');
  const shown = ops.filter((o) => kind === 'all' || cat(o.b) === kind).slice(0, 60);
  const maxRet = Math.max(...ops.map((o) => o.ret), 1e-9);
  const statePool = c.statePool ?? 0, privatePool = c.privatePool ?? 0;
  const confirmCancel = (p: (typeof queued)[number]) => modals.open(`Hủy ${BUILD_VI[p.building]}`, () => (
    <div>
      <div class="t-s" style="margin-bottom:6px">{regionName(p.regionId)}</div>
      <div class="kv"><span class="k">Đã đầu tư</span><span class="v num">{money(p.invested)}</span></div>
      <div class="note">Vốn đã đầu tư là chi phí chìm và không được hoàn lại. Phần vốn chưa giải ngân vẫn ở trong quỹ.</div>
      <div class="btns" style="margin-top:10px">
        <button class="btn" onClick={() => modals.close()}>Giữ dự án</button>
        <button class="btn danger" onClick={() => { void send({ type: 'cancel_construction', projectId: p.id }, `Đã hủy ${BUILD_VI[p.building]} tại ${regionName(p.regionId)}`).then((ok) => { if (ok) modals.close(); }); }}>Xác nhận hủy</button>
      </div>
    </div>
  ));
  const confirm = (o: (typeof ops)[number]) => modals.open(`Xếp hàng xây ${BUILD_VI[o.b]}`, () => (
    <div>
      <div class="t-s" style="margin-bottom:6px">{regionName(o.r.id)}</div>
      <Sec title="Vốn đầu tư">
        <div class="kv"><span class="k">Tổng chi phí dự án</span><span class="v num">{money(o.cost)}</span></div>
        <div class="kv"><span class="k">Quỹ xây dựng hiện có</span><span class="v num">{money(statePool)}</span></div>
        <div class="kv"><span class="k">Mức giải ngân mục tiêu / tháng</span><span class="v num">{money(o.cost / 12)}</span></div>
      </Sec>
      <Sec title="Lợi ích dự kiến">
        <div class="kv"><span class="k">Lợi suất năm (ước tính theo giá hiện tại)</span><span class="v num pos">{pct(o.ret, 1)}</span></div>
        {o.b !== 'railway' && <div class="kv"><span class="k">Nhu cầu lao động / cấp</span><span class="v num">{fmt(LEVEL_WORKERS)}</span></div>}
      </Sec>
      <div class="note">Dự án được cấp vốn dần trong tối thiểu 12 tháng. Nếu quỹ chưa đủ mức giải ngân, tiến độ sẽ chậm lại; công trình chỉ xuất hiện khi đầu tư đủ 100% chi phí. Giá thị trường có thể thay đổi trong thời gian xây dựng.</div>
      <div class="btns" style="margin-top:10px">
        <button class="btn" onClick={() => modals.close()}>Để sau</button>
        <button class="btn primary" onClick={() => { void send({ type: 'build', region: o.r.id, building: o.b }, `Đã đưa ${BUILD_VI[o.b]} tại ${regionName(o.r.id)} vào hàng đợi`).then((ok) => { if (ok) modals.close(); }); }}>Xếp hàng</button>
      </div>
    </div>
  ));
  return (
    <div class="pad" ref={ref}>
      <div class="metrics">
        <Metric label="Quỹ xây dựng nhà nước" icon="construction" value={money(statePool)} d={<span class="dim">{pct(c.budget.construction)} thu nhập mỗi tháng</span>} tip={{ title: 'Quỹ xây dựng nhà nước', note: 'Vốn được earmark từ ngân sách. Số dư quỹ không có nghĩa là có thể giải ngân vượt số tiền thực có trong ngân khố.' }} />
        <Metric label="Quỹ đầu tư tư nhân" icon="treasury" value={money(privatePool)} d={<span class="dim">tích lũy từ tiết kiệm tư nhân</span>} tip={{ title: 'Đầu tư tư nhân', note: 'Tiết kiệm của các tầng lớp có tài sản; mức tích lũy phụ thuộc luật kinh tế.' }} />
      </div>

      <Sec title="Dự án đang thi công" icon="construction" x={`${queued.length} dự án`}>
        {queued.length ? (
          <table class="dt">
            <thead><tr><th>Dự án · vùng</th><th>Tiến độ</th><th class="r">Vốn</th>{mine && <th />}</tr></thead>
            <tbody>{queued.map((p) => {
              const progress = p.totalCost > 0 ? Math.max(0, Math.min(1, p.invested / p.totalCost)) : 0;
              const funded = p.funding === 'state' ? 'Nhà nước' : 'Tư nhân';
              return (
                <tr key={p.id} style="cursor:default">
                  <td><div class="nm">{BUILD_VI[p.building]}</div><div class="sub ellipsis" style="max-width:220px">{regionName(p.regionId)} · {funded}</div></td>
                  <td style="min-width:92px"><div class="num">{pct(progress, 1)}</div><Bar frac={progress} /></td>
                  <td class="r num">{compact(p.invested)} / {compact(p.totalCost)}</td>
                  {mine && <td class="r">{p.funding === 'state' ? <button class="btn sm danger" onClick={() => confirmCancel(p)}>Hủy</button> : <span class="dim">Tự động</span>}</td>}
                </tr>
              );
            })}</tbody>
          </table>
        ) : <div class="empty sm">Chưa có dự án nào trong hàng đợi của quốc gia này.</div>}
        <div class="note">Mỗi dòng vốn chỉ giải ngân một dự án tại một thời điểm. Dự án tư nhân do mô phỏng tự quyết định; người chơi không thể hủy.</div>
      </Sec>

      <div class="toolrow" style="margin-top:10px">
        <div class="grow t-s">Cơ hội xây dựng <span class="dim" style="font:13px var(--sans)">{ops.length} lựa chọn</span></div>
        <Seg value={kind} onChange={setKind} options={[['all', 'Tất cả'], ['primary', 'Khai thác'], ['industry', 'Công nghiệp'], ['infra', 'Hạ tầng']] as const} />
      </div>
      {shown.length ? (
        <table class="dt">
          <thead><tr><th>Công trình · vùng</th>{w >= 400 && <th class="r">Chi phí</th>}<th>Lợi suất / năm</th>{mine && <th />}</tr></thead>
          <tbody>{shown.map((o) => (
            <tr key={o.r.id + o.b} style="cursor:default">
              <td><div class="nm">{BUILD_VI[o.b]}</div><div class="sub ellipsis" style="max-width:240px">{regionName(o.r.id)}{w < 400 ? ` · ${money(o.cost)}` : ''}</div></td>
              {w >= 400 && <td class="r num">{money(o.cost)}</td>}
              <td style="min-width:96px"><div class="bal"><span class="bar" style="width:60px"><i style={`width:${(o.ret / maxRet) * 100}%;background:var(--pos)`} /></span><span class="num">{pct(o.ret, 1)}</span></div></td>
              {mine && <td class="r"><button class="btn sm" onClick={() => confirm(o)}>Xây</button></td>}
            </tr>))}</tbody>
        </table>
      ) : <div class="empty">Không có công trình nào sinh lời ở mức giá hiện tại.</div>}
      {!mine && <div class="note">Chỉ xem: bạn không điều khiển quốc gia này.</div>}
    </div>
  );
}

// ---------------------------------------------------------------- budget
export function BudgetTab({ st }: { st: GameState }) {
  const id = viewedId(st); const c = st.countries[id]; const mine = canCommand(st, id); const f = c.finance;
  const bal = c.income - c.expense; const [rate, setRate] = useState(c.taxRate);
  const inc: [string, number][] = f ? [['Thuế', f.tax], ['Thuế quan', f.tariff], ...(f.consumption ? [['Thuế tiêu dùng', f.consumption] as [string, number]] : [])] : [['Thuế', c.income - c.tariffIncome], ['Thuế quan', c.tariffIncome]];
  const exp: [string, number][] = f ? [['Lục quân', f.army], ['Hải quân', f.navy], ['Hành chính', f.admin], ['Giáo dục', f.education], ['Y tế', f.health], ['Xây dựng (vào quỹ)', f.construction], ['Lãi nợ', f.interest]] : [];
  const maxLine = Math.max(...inc.map((x) => x[1]), ...exp.map((x) => x[1]), 1);
  const line = (k: string, v: number, sign: 1 | -1) => <div class="ledger-l" key={k}><span class="k">{k}</span><span class="bar"><i style={`width:${(v / maxLine) * 100}%;background:${sign > 0 ? 'var(--pos)' : 'var(--neg)'}`} /></span><span class={`num ${sign > 0 ? 'pos' : 'neg'}`}>{sign > 0 ? '+' : '−'}{compact(v)}</span></div>;
  const slider = (key: 'education' | 'health' | 'admin' | 'construction', label: string, hint: string) => (
    <div class="slider-row">
      <div class="lab"><span>{label}</span><b class="num">{pct(c.budget[key])}</b></div>
      {mine ? <input type="range" min={0} max={0.4} step={0.01} value={c.budget[key]} aria-label={label} onChange={(e) => send({ type: 'set_budget', key, value: Number((e.target as HTMLInputElement).value) }, `${label}: ${pct(Number((e.target as HTMLInputElement).value))} thu nhập`)} /> : <Bar frac={c.budget[key] / 0.4} />}
      <div class="s">{hint}</div>
    </div>
  );
  return (
    <div class="pad">
      <div class="metrics">
        <Metric label="Ngân khố" icon="treasury" value={money(c.treasury)} />
        <Metric label="Cán cân / tháng" icon="gdp" value={<span class={bal >= 0 ? 'pos' : 'neg'}>{bal >= 0 ? '+' : '−'}{compact(Math.abs(bal))}</span>} />
        <Metric label="Nợ công" icon="scroll" value={money(c.debt)} d={<span class="dim">lãi 5%/năm</span>} />
        <Metric label="Thuế suất" icon="laws" value={pct(c.taxRate, 1)} d={<span class="dim">trên GDP</span>} />
      </div>
      <div class="cols c2">
        <Sec title="Thu tháng" icon="treasury" x={`¤ ${compact(c.income)}`}>{inc.map(([k, v]) => line(k, v, 1))}</Sec>
        <Sec title="Chi tháng" icon="coins" x={`¤ ${compact(c.expense)}`}>{exp.length ? exp.map(([k, v]) => line(k, v, -1)) : <div class="empty sm">Phân rã chi tiêu có sau tháng mô phỏng đầu tiên.</div>}</Sec>
      </div>
      {exp.length > 0 && <Sec title="Cơ cấu chi tiêu" icon="gdp" x="tỷ trọng trong tổng chi tháng">
        <Donut parts={exp.map(([k, v], i) => ({ label: k, v, c: ['#cf6a5c', '#6c9dd0', '#c9a45e', '#5fb3ae', '#8cc46b', '#b48edb', '#9a9a9a'][i] }))} size={124} center={`¤${compact(c.expense)}`} sub="MỖI THÁNG" />
      </Sec>}
      <Sec title="Thuế tiêu dùng" icon="coins" x={`${taxedGoods(c).length} mặt hàng · thẩm quyền còn ${authorityFree(c)}`}>
        {!toolOk(st, c, 'consumption_tax') && <div class="note" style="margin-top:0">🔒 {TOOL_REQ.consumption_tax.vi}.</div>}
        <div class="movers">{GOODS.filter((g) => (st.marketStats?.[marketOf(st, c)]?.[g]?.demand ?? 0) > 0).map((g) => { const on = taxedGoods(c).includes(g); return (
          <span key={g} class={on ? 'pos' : ''} style={mine ? 'cursor:pointer' : ''} onClick={() => { if (mine) void send({ type: 'consumption_tax', good: g, on: !on }, `${on ? 'Bỏ' : 'Thêm'} thuế tiêu dùng: ${GOOD_VI[g]}`); }}>
            {on ? '✓ ' : '+ '}{GOOD_VI[g]}</span>); })}</div>
        {f?.consumption ? <div class="kv"><span class="k">Thu từ thuế tiêu dùng</span><span class="v num">¤ {compact(f.consumption)}/tháng</span></div> : null}
        <div class="note">Mỗi mặt hàng chịu thuế {pct(CONSUMPTION_TAX.rate)} giá trị tiêu thụ của nước ta, tốn {CONSUMPTION_TAX.authority} thẩm quyền và làm mức sống giảm (lương thực, quần áo giảm nhiều hơn). Chạm vào mặt hàng để thêm hoặc bỏ thuế.</div>
      </Sec>
      <Sec title="Chính sách tài khóa" icon="laws">
        <div class="slider-row">
          <div class="lab"><span>Thuế suất trên GDP</span><b class="num">{pct(rate, 1)}</b></div>
          {mine ? <input type="range" min={0.01} max={0.3} step={0.005} value={rate} aria-label="Thuế suất" onInput={(e) => setRate(Number((e.target as HTMLInputElement).value))} onChange={(e) => send({ type: 'set_tax', rate: Number((e.target as HTMLInputElement).value) }, `Thuế suất mới: ${pct(Number((e.target as HTMLInputElement).value), 1)}`)} /> : <Bar frac={c.taxRate / 0.3} />}
          <div class="s">Thu thực tế phụ thuộc hiệu quả hành chính.</div>
        </div>
        <div class="cols c2">
          {slider('admin', 'Hành chính', 'Tăng hiệu quả thu thuế')}{slider('education', 'Giáo dục', 'Tăng biết chữ')}
          {slider('health', 'Y tế', 'Giảm tử vong')}{slider('construction', 'Xây dựng', 'Nạp quỹ xây dựng nhà nước')}
        </div>
      </Sec>
      {!mine && <div class="note">Chỉ xem: bạn không điều khiển quốc gia này.</div>}
    </div>
  );
}

/** WMKT-01: world market — goods (traded volume, balance, price, leading exporter and importer) and participants. */
export function WorldMarketTab({ st }: { st: GameState }) {
  const [view, setView] = useState<'goods' | 'participants' | 'partners' | 'routes'>('goods');
  const { s: sort, th } = useSort<'g' | 'exports' | 'imports' | 'balance' | 'price'>('exports');
  const [ref, w] = useWidth<HTMLDivElement>(); const wide = w >= 520;
  const mine = marketOf(st, st.countries[viewedId(st)]);
  const goods = worldMarketGoods(st);
  const val = (r: (typeof goods)[number]) => (sort.k === 'g' ? GOOD_VI[r.good] : r[sort.k]);
  const rows = [...goods].sort((a, b) => { const x = val(a), y = val(b); return (typeof x === 'string' ? x.localeCompare(y as string) : (x as number) - (y as number)) * sort.dir; });
  const parts = worldMarketParticipants(st, (id) => marketOf(st, st.countries[id]));
  const maxTrade = Math.max(1, ...parts.map((p) => p.importsValue + p.exportsValue));
  const flagOf = (mk: string) => <Flag c={st.countries[mk]} sm />;
  return (
    <div class="pad" ref={ref}>
      <div class="toolrow"><div class="grow"><div class="t-s">Thị trường thế giới</div><div class="s">{parts.length} thị trường giao thương · {monthYear(st)}</div></div>
        <Seg value={view} onChange={setView} options={[['goods', 'Hàng hóa'], ['participants', 'Bên tham gia'], ['partners', 'Đối tác của ta'], ['routes', 'Tuyến thương mại']] as const} /></div>
      {view === 'routes' ? <RoutesView st={st} /> : view === 'partners' ? (() => { const ps = tradePartners(st, mine).slice(0, 25); return ps.length ? <table class="dt">
        <thead><tr><th>Thị trường</th><th class="r">Ta nhập</th><th class="r">Ta xuất</th>{wide && <th>Hàng chính</th>}</tr></thead>
        <tbody>{ps.map((p) => (
          <tr key={p.market} style="cursor:default"><td><span class="cell-ic">{flagOf(p.market)}<span class="nm">{shortName(st, p.market)}</span></span></td>
            <td class="r num">{compact(p.importsValue)}</td><td class="r num">{compact(p.exportsValue)}</td>
            {wide && <td><span class="sub">{p.goods.map((g) => GOOD_VI[g]).join(', ')}</span></td>}</tr>))}</tbody>
      </table> : <div class="empty sm">Thị trường của ta chưa giao thương với ai.</div>; })() : view === 'goods' ? <table class="dt">
        <thead><tr>{th('g', 'Hàng hóa')}{th('exports', 'Xuất', 'r')}{wide && <th>Xuất nhiều nhất</th>}{th('imports', 'Nhập', 'r')}{wide && <th>Nhập nhiều nhất</th>}{th('balance', 'Cân bằng', 'r')}{th('price', 'Giá', 'r')}</tr></thead>
        <tbody>{rows.map((r) => (
          <tr key={r.good} style="cursor:default">
            <td><span class="cell-ic"><GoodIcon g={r.good} /><span class="nm">{GOOD_VI[r.good]}</span></span></td>
            <td class="r num">{compact(r.exports)}{!wide && r.topExporter && <div class="sub">{flagOf(r.topExporter.market)}</div>}</td>
            {wide && <td>{r.topExporter ? <span class="cell-ic">{flagOf(r.topExporter.market)}<span class="sub">{shortName(st, r.topExporter.market)}</span></span> : '—'}</td>}
            <td class="r num">{compact(r.imports)}{!wide && r.topImporter && <div class="sub">{flagOf(r.topImporter.market)}</div>}</td>
            {wide && <td>{r.topImporter ? <span class="cell-ic">{flagOf(r.topImporter.market)}<span class="sub">{shortName(st, r.topImporter.market)}</span></span> : '—'}</td>}
            <td class={`r num ${r.balance >= 0 ? 'pos' : 'neg'}`}>{r.balance >= 0 ? '+' : '−'}{compact(Math.abs(r.balance))}</td>
            <td class="r"><b class="num">{fmt(r.price, 2)}</b><div class="sub"><Delta v={r.vsBase} /></div></td>
          </tr>))}</tbody>
      </table> : <table class="dt">
        <thead><tr><th>Thị trường</th><th class="r">Nhập (giá trị/tháng)</th><th class="r">Xuất (giá trị/tháng)</th>{wide && <th>Hàng chính</th>}</tr></thead>
        <tbody>{parts.map((p) => (
          <tr key={p.market} class={p.market === mine ? 'on' : ''} style="cursor:default">
            <td><span class="cell-ic">{flagOf(p.market)}<span><div class="nm">{shortName(st, p.market)}</div><div class="sub">{p.members.length} thành viên</div></span></span>
              <div class="bal"><span class="bar" style="width:80px"><i style={`width:${((p.importsValue + p.exportsValue) / maxTrade) * 100}%`} /></span></div></td>
            <td class="r num">{compact(p.importsValue)}</td>
            <td class="r num">{compact(p.exportsValue)}</td>
            {wide && <td><span class="sub">Nhập: {p.topImports.map((g) => GOOD_VI[g]).join(', ') || '—'}</span><br /><span class="sub">Xuất: {p.topExports.map((g) => GOOD_VI[g]).join(', ') || '—'}</span></td>}
          </tr>))}</tbody>
      </table>}
      <div class="note">Số liệu tháng gần nhất của mô phỏng. Xuất và nhập là lượng hàng (đơn vị vật lý) đi giữa các thị trường; cân bằng là cung trừ cầu toàn thế giới (âm là thiếu); giá là chỉ số so với giá gốc 1,00. Giá trị của bên tham gia tính theo giá thế giới.</div>
    </div>
  );
}

export function EconomyScreen({ st, tab }: { st: GameState; tab: string }) {
  if (tab === 'market') return <MarketTab st={st} />;
  if (tab === 'world_market') return <WorldMarketTab st={st} />;
  if (tab === 'buildings') return <BuildingsTab st={st} />;
  if (tab === 'construction') return <ConstructionTab st={st} />;
  if (tab === 'companies') return <CompaniesTab st={st} />;
  if (tab === 'budget') return <BudgetTab st={st} />;
  return <Overview st={st} />;
}
export const ECONOMY_TABS: [string, string][] = [['overview', 'Tổng quan'], ['market', 'Thị trường'], ['world_market', 'Thế giới'], ['buildings', 'Công trình'], ['companies', 'Công ty'], ['construction', 'Xây dựng'], ['budget', 'Ngân sách']];
export { CountryLink };

/** ECON-ORDERS-01: who sold and who bought the good in this market last month (V3 goods window). */
const ORDER_VI: Record<string, string> = { small_producers: 'Sản xuất nhỏ, thủ công', imports: 'Nhập khẩu', households: 'Dân cư, quân đội, xây dựng', exports: 'Xuất khẩu' };
function OrdersSec({ st, mk, g }: { st: GameState; mk: string; g: Good }) {
  const ob = orderBookOf(st, mk, g);
  const col = (title: string, side: Record<string, number>) => {
    const rows = Object.entries(side).sort((a, b) => b[1] - a[1]); const tot = rows.reduce((t, [, v]) => t + v, 0);
    return (
      <div class="ordcol"><div class="ordh"><span>{title}</span><b class="num">{compact(tot)}</b></div>
        {rows.map(([k, v]) => <div class="kv" key={k}><span class="k">{ORDER_VI[k] ?? BUILD_VI[k as Building] ?? k}</span><span class="v num">{compact(v)} <span class="dim">{pct(tot > 0 ? v / tot : 0)}</span></span></div>)}
      </div>
    );
  };
  return (
    <Sec title="Đơn bán · Đơn mua" x="tháng trước">
      {ob ? <div class="ordgrid">{col('Bán bởi', ob.sell)}{col('Mua bởi', ob.buy)}</div> : <div class="empty sm">Có số liệu sau tháng mô phỏng tiếp theo.</div>}
    </Sec>
  );
}

/** TARIFF-02: the player's tariff on this good, on top of the trade law (V3 goods window). Only the market leader sets it. */
function TariffSec({ st, mk, g }: { st: GameState; mk: string; g: Good }) {
  const me = st.player; if (!me || !canCommand(st, me)) return null;
  const owner = marketOwner(st, mk); if (!owner) return null;
  if (owner !== me) { // MARKET-01: in a common market the owner sets the tariffs for every member
    const ot = goodTariff(st.countries[owner], g);
    return <Sec title="Thuế quan theo hàng" x="thị trường chung"><div class="kv"><span class="k">Do {shortName(st, owner)} đặt cho cả thị trường</span><span class="v num">{ot === 0 ? 'theo luật' : `${ot > 0 ? '+' : '−'}${Math.round(Math.abs(ot) * 100)}%`}</span></div><div class="note">Thành viên thị trường chung dùng luật thương mại và thuế theo hàng của nước làm chủ.</div></Sec>;
  }
  const c = st.countries[me]; const t = goodTariff(c, g);
  const set = (r: number) => void send({ type: 'set_good_tariff', good: g, rate: r }, r === 0 ? `Bỏ thuế riêng ${GOOD_VI[g]}` : `Thuế ${GOOD_VI[g]}: ${r > 0 ? '+' : '−'}${Math.round(Math.abs(r) * 100)}%`);
  return (
    <Sec title="Thuế quan theo hàng" x={`luật thương mại: ${lawVi(c.laws.trade)}`}>
      <div class="kv"><span class="k">Thuế riêng cho {GOOD_VI[g]}</span><span class={`v num ${t > 0 ? 'neg' : t < 0 ? 'pos' : ''}`}>{t === 0 ? 'theo luật' : `${t > 0 ? '+' : '−'}${Math.round(Math.abs(t) * 100)}%`}</span></div>
      <div class="btns" style="margin-top:4px">
        <button class="btn sm" disabled={t <= TARIFF_RANGE.min + 1e-9} onClick={() => set(t - TARIFF_STEP)}>− 5%</button>
        <button class="btn sm" disabled={t >= TARIFF_RANGE.max - 1e-9} onClick={() => set(t + TARIFF_STEP)}>+ 5%</button>
        <button class="btn sm" disabled={t === 0} onClick={() => set(0)}>Theo luật</button>
      </div>
      <div class="note">Thuế cộng thêm vào mức của luật thương mại: làm thị trường bớt mở với hàng này và tăng thu hải quan trên hàng nhập còn lại. Số âm là trợ giá nhập khẩu (kéo hàng về, tốn tiền). Từ {Math.round(TARIFF_RANGE.min * 100)}% đến +{Math.round(TARIFF_RANGE.max * 100)}%.</div>
    </Sec>
  );
}

/** ECON-PRICE-01: local and world price by month, from the UI-side recorder (starts with this session or the loaded save). */
function PriceSec({ mk, g }: { mk: string; g: Good }) {
  const h = priceHistory.paired(mk, g);
  return (
    <Sec title="Giá theo tháng" x={h.ticks.length ? `${h.ticks.length} tháng` : undefined}>
      <LineChart years={h.ticks.map(monthLabel)} height={130} fmtY={(v) => fmt(v, 2)} empty="Biểu đồ có số liệu từ tháng thứ hai chạy trong phiên này."
        series={[{ name: 'Giá thị trường', color: '#d9bd7c', values: h.local }, { name: 'Giá thế giới', color: '#7fb0c8', values: h.world }]} />
      <div class="note">Giá là chỉ số (1,00 = giá gốc). Lịch sử ghi từ khi mở phiên hoặc nạp bản lưu, tối đa 20 năm; không lưu vào bản lưu.</div>
    </Sec>
  );
}

/** MARKET-01/02: the market in tiers (V3 market panel), one line per tier, from engine `marketTiers`: the owner with its
 * incorporated and unincorporated (colonial) states, customs-union members, subjects in the market by type (and the
 * subject they come through), and subjects of members that keep their own market. */
function MarketTiers({ st, mk, members }: { st: GameState; mk: string; members: string[] }) {
  const t = marketTiers(st, mk); if (!t) return null;
  const gdp = members.reduce((s2, m) => s2 + Math.max(0, st.countries[m].gdp), 0) || 1;
  const share = (ids: string[]) => pct(ids.reduce((s2, m) => s2 + Math.max(0, st.countries[m].gdp), 0) / gdp);
  const Line = ({ label, ids, via }: { label: string; ids: string[]; via?: Record<string, string | null> }) => (
    <div class="mt-row"><span class="lbl">{label}</span><span class="dim num">{ids.length} · {share(ids)}</span>
      <span class="flags">{ids.slice(0, 12).map((m) => <span key={m} class="cm"><CountryLink st={st} id={m} />{via?.[m] && <span class="dim"> (qua {shortName(st, via[m]!)})</span>}</span>)}{ids.length > 12 && <span class="dim">+{ids.length - 12}</span>}</span></div>);
  return (
    <div class="mtiers" data-testid="market-tiers">
      <div class="mt-row own"><span class="lbl">Chủ thị trường</span><span class="dim num">{share([t.owner])}</span><span class="flags"><span class="cm"><CountryLink st={st} id={t.owner} /></span><span class="dim">{t.incorporated} bang đã sáp nhập · {t.unincorporated} bang thuộc địa chưa sáp nhập · thu toàn bộ thuế quan</span></span></div>
      {t.union.length > 0 && <Line label="Liên minh thuế quan" ids={t.union} />}
      {t.subjects.map((g) => <Line key={g.type} label={`${SUBJECT_VI[g.type] ?? g.type} · nộp ${Math.round((SUBJECT_TYPES[g.type]?.pay ?? 0) * 100)}%`} ids={g.members.map((m) => m.id)} via={Object.fromEntries(g.members.map((m) => [m.id, m.via]))} />)}
      {t.outside.length > 0 && <div class="mt-row out"><span class="lbl">Ngoài thị trường</span><span class="flags">{t.outside.map((m) => <span key={m.id} class="cm"><CountryLink st={st} id={m.id} /><span class="dim"> ({SUBJECT_VI[m.type] ?? 'chư hầu'}{SUBJECT_TYPES[m.type]?.pay ? `, nộp ${Math.round(SUBJECT_TYPES[m.type].pay * 100)}%` : ''})</span></span>)}</span></div>}
    </div>
  );
}
