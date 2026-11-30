// UI-OUTLINER-01: V3-style outliner — a column on the right of the map with collapsible sections (journal, market,
// interest groups, political movements, lobbies, treaties, army, navy, companies). Every row opens the window that
// deals with it. Read-only: it only reads the game state and navigates (ui.go).
import { useState } from 'preact/hooks';
import type { VNode } from 'preact';
import type { GameState, IG } from '../../engine/types';
import { IGS } from '../../engine/types';
import { ui } from '../game/ui';
import { shortName } from '../game/names';
import { Flag } from '../screens/common';
import { IG_COL } from '../screens/common';
import { IG_VI, GOOD_VI, fmt, pct } from '../i18n/vi';
import { marketOf, marketOwner } from '../../engine/systems/economy';
import { igApproval } from '../../engine/systems/politics';
import { MOVEMENTS, movementSupport } from '../../engine/systems/politicalMovements';
import { pactsOf } from '../../engine/systems/pacts';
import { BATTALION } from '../../engine/systems/armyComposition';
import { formationBattalions, formationLimit } from '../../engine/systems/formations';
import { fleetShips } from '../../engine/systems/fleets';
import { Icon } from './icons';

type SectionId = 'journal' | 'market' | 'igs' | 'movements' | 'lobbies' | 'treaties' | 'army' | 'navy' | 'companies';
const KEY = 'v3m.outliner';
const DEFAULT_OPEN: Record<SectionId, boolean> = { journal: true, market: true, igs: true, movements: false, lobbies: false, treaties: false, army: true, navy: true, companies: false };
function load(): { open: Record<SectionId, boolean>; hidden: boolean } {
  try { const v = JSON.parse(localStorage.getItem(KEY) ?? 'null'); if (v && v.open) return { open: { ...DEFAULT_OPEN, ...v.open }, hidden: !!v.hidden }; } catch { /* storage unavailable */ }
  return { open: { ...DEFAULT_OPEN }, hidden: false };
}
function save(v: { open: Record<SectionId, boolean>; hidden: boolean }) { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch { /* storage unavailable */ } }

function Row({ onClick, children, warn }: { onClick: () => void; children: VNode | VNode[] | (VNode | string | null | false)[]; warn?: boolean }) {
  return <button class={`ol-row${warn ? ' warn' : ''}`} onClick={onClick}>{children}</button>;
}

export function Outliner({ st, id, journal, x, y, h }: { st: GameState; id: string; journal: VNode[]; x: number; y: number; h: number }) {
  const [cfg, setCfg] = useState(load);
  const toggle = (s: SectionId) => { const v = { ...cfg, open: { ...cfg.open, [s]: !cfg.open[s] } }; setCfg(v); save(v); };
  const hide = (hidden: boolean) => { const v = { ...cfg, hidden }; setCfg(v); save(v); };
  if (cfg.hidden) return <button class="ol-tab hud-fade" style={`top:${y}px`} aria-label="Mở bảng tổng quan" onClick={() => hide(false)}><Icon name="journal" /></button>;
  const c = st.countries[id];

  const sec = (s: SectionId, title: string, count: number | string, rows: VNode[]) => (
    <section class="ol-sec" key={s}>
      <button class="ol-head" onClick={() => toggle(s)} aria-expanded={cfg.open[s]}><span class="ol-car">{cfg.open[s] ? '▾' : '▸'}</span><span class="ol-t">{title}</span><span class="ol-n num">{count}</span></button>
      {cfg.open[s] && rows}
    </section>
  );

  // market
  const mk = marketOf(st, c); const stats = st.marketStats?.[mk] ?? {};
  const short = Object.entries(stats).filter(([, v]) => v.short >= 0.1).sort((a, b) => b[1].short - a[1].short);
  const market = [<Row key="m" onClick={() => ui.go('economy', 'market')}><Flag c={st.countries[marketOwner(st, mk) ?? mk]} sm /><span class="ol-name">{st.countries[mk] ? `Thị trường ${shortName(st, mk)}` : `Thị trường chung · ${shortName(st, marketOwner(st, mk) ?? mk)}`}</span><span class={`ol-v ${short.length ? 'neg' : 'pos'}`}>{short.length ? `thiếu ${short.length}` : 'đủ hàng'}</span></Row>,
    ...short.slice(0, 3).map(([g, v]) => <Row key={g} warn onClick={() => ui.go('economy', 'market')}><span class="ol-name">· {GOOD_VI[g] ?? g}</span><span class="ol-v neg">−{pct(v.short)}</span></Row>)];
  // interest groups by clout
  const igs = [...IGS].filter((g) => (c.igs[g]?.clout ?? 0) >= 0.02).sort((a, b) => c.igs[b].clout - c.igs[a].clout);
  const igRows = igs.map((g: IG) => { const a = igApproval(c, g); return <Row key={g} onClick={() => ui.go('politics', 'igs')}><span class="ol-dot" style={`background:${IG_COL[g]}`} /><span class="ol-name">{IG_VI[g]}</span><span class={`ol-v ${a >= 2 ? 'pos' : a <= -2 ? 'neg' : ''}`}>{a > 0 ? '+' : ''}{fmt(a)}</span><span class="ol-v num">{pct(c.igs[g].clout)}</span></Row>; });
  // movements
  const mv = Object.keys(c.polMovements ?? {}).map((m) => ({ m, s: movementSupport(st, c, m) })).sort((a, b) => b.s - a.s);
  const mvRows = mv.map(({ m, s }) => <Row key={m} onClick={() => ui.go('politics', 'gov')}><span class="ol-name">{MOVEMENTS[m]?.vi ?? m}</span><span class="ol-v num">{pct(s)}</span></Row>);
  // lobbies
  const lbRows = (c.lobbies ?? []).map((l) => <Row key={l.target + l.pro} onClick={() => ui.go('politics', 'gov')}><Flag c={st.countries[l.target]} sm /><span class="ol-name">{l.pro ? 'Thân' : 'Chống'} {shortName(st, l.target)}</span><span class={`ol-v ${l.pro ? 'pos' : 'neg'}`}>{l.igs.length} nhóm</span></Row>);
  // treaties
  const pacts = pactsOf(st, id);
  const trRows = pacts.map((p) => { const o = p.a === id ? p.b : p.a; return <Row key={p.id} onClick={() => ui.go('diplomacy', 'treaties')}><Flag c={st.countries[o]} sm /><span class="ol-name">{shortName(st, o)}</span><span class="ol-v num">{Math.max(0, Math.ceil((p.until - st.tick) / 12))} năm</span></Row>; });
  // army: formations with battalions / command limit (in battalions), or the whole army
  const bat = Math.round(c.army.manpower / BATTALION);
  const armyRows = (c.formations ?? []).length ? c.formations!.map((f) => { const b = formationBattalions(c, f).reduce((s, x) => s + x.count, 0); const lim = Math.round(formationLimit(c, f) / BATTALION); return <Row key={f.id} warn={lim > 0 && b > lim} onClick={() => ui.go('military', 'forces')}><Icon name="army" /><span class="ol-name">{f.name}</span><span class={`ol-v num${lim > 0 && b > lim ? ' neg' : ''}`}>{b}/{lim || '—'}</span></Row>; })
    : [<Row key="all" onClick={() => ui.go('military', 'forces')}><Icon name="army" /><span class="ol-name">Toàn quân (chưa chia quân đoàn)</span><span class="ol-v num">{bat}</span></Row>];
  // navy: fleets with ships, or the whole navy
  const ships = Math.round(c.navy.strength);
  const navyRows = (c.fleets ?? []).length ? c.fleets!.map((f) => { const n = Math.round(Object.values(fleetShips(st, c, f)).reduce((s, x) => s + (x ?? 0), 0)); return <Row key={f.id} onClick={() => ui.go('military', 'forces')}><Icon name="navy" /><span class="ol-name">{f.name}</span><span class="ol-v num">{n}</span></Row>; })
    : ships > 0 ? [<Row key="all" onClick={() => ui.go('military', 'forces')}><Icon name="navy" /><span class="ol-name">Toàn bộ hải quân</span><span class="ol-v num">{ships}</span></Row>] : [];
  // companies
  const cos = Object.values(st.companies ?? {}).filter((x) => x.home === id);
  const coRows = cos.map((x) => <Row key={x.id} onClick={() => ui.go('economy', 'companies')}><span class="ol-name">{x.name}</span><span class={`ol-v ${x.prosperity >= 0 ? 'pos' : 'neg'}`}>{x.prosperity >= 0 ? '+' : ''}{fmt(x.prosperity * 100)}</span></Row>);

  return (
    <aside class="ol hud-fade" style={`left:${x}px;top:${y}px;height:${h}px`} aria-label="Tổng quan">
      <div class="ol-top"><span class="ol-title">Tổng quan</span><button class="ol-x" aria-label="Thu gọn bảng tổng quan" onClick={() => hide(true)}>▸</button></div>
      <div class="ol-body">
        {sec('journal', 'Nhật ký', journal.length, journal)}
        {sec('market', 'Thị trường', short.length ? `−${short.length}` : 1, market)}
        {sec('igs', 'Nhóm lợi ích', igs.length, igRows)}
        {mvRows.length > 0 && sec('movements', 'Phong trào chính trị', mvRows.length, mvRows)}
        {lbRows.length > 0 && sec('lobbies', 'Nhóm hành lang', lbRows.length, lbRows)}
        {trRows.length > 0 && sec('treaties', 'Hiệp ước', trRows.length, trRows)}
        {sec('army', `Lục quân (${bat} tiểu đoàn)`, (c.formations ?? []).length, armyRows)}
        {navyRows.length > 0 && sec('navy', `Hải quân (${ships} tàu)`, (c.fleets ?? []).length, navyRows)}
        {coRows.length > 0 && sec('companies', 'Công ty', coRows.length, coRows)}
      </div>
    </aside>
  );
}
