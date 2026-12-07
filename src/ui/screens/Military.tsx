// Military window: Forces (army and navy status against targets, effective strength, force targets for the
// player, comparison with the strongest armies, yearly army size) and Wars (each war with sides, war goals, score,
// exhaustion, battles, occupation and the actions the engine allows).
import { WS, memberSupport, warSupportParts } from '../../engine/systems/warSupport';
import { useState } from 'preact/hooks';
import type { GameState, War } from '../../engine/types';
import { armyStrength, navalStrength, goalPrice, peaceAcceptance } from '../../engine/systems/military';
import { GOAL_NAMES } from '../../engine/systems/diplomaticPlays';
import { RANK_VI, TRAITS } from '../../engine/systems/commanders';
import { frontAdvantage, frontsOf, orderOf } from '../../engine/systems/fronts';
import { NAVY } from '../../engine/systems/navalWar';
import { DOCTRINES, MOBILIZE, MOB_OPTIONS, armyFactors, mobActive, mobCostShare, mobOptionAvailable, unitType, type MobOption } from '../../engine/systems/armyComposition';
import { Sec, Metric, DBar, Bar, LineChart, useWidth, modals } from '../components/ui';
import { Icon } from '../components/icons';
import { fmt, pct, compact } from '../i18n/vi';
import { shortName } from '../game/names';
import { viewedId, canCommand, send, CountryLink, Flag, focusRegion, regionName } from './common';

const KIND: Record<string, string> = { conquest: 'Chiến tranh xâm chiếm', civil: 'Nội chiến', colonial: 'Chiến tranh thuộc địa', independence: 'Chiến tranh giành độc lập', great: 'Đại chiến' };
const GOAL: Record<string, string> = { conquer: 'Chiếm vùng', annex_region: 'Sáp nhập vùng', colonize: 'Thuộc địa hóa', subjugate: 'Chư hầu hóa', force_open_market: 'Mở cửa thị trường', independence: 'Giành độc lập', unify: 'Thống nhất', liberate: 'Giải phóng' };

export function MilitaryScreen({ st, tab }: { st: GameState; tab: string }) {
  if (tab === 'wars') return <Wars st={st} />;
  return <Forces st={st} />;
}

function Forces({ st }: { st: GameState }) {
  const id = viewedId(st); const c = st.countries[id]; const mine = canCommand(st, id); const h = st.history[id] ?? [];
  const [army, setArmy] = useState(Math.round(c.army.target)); const [navy, setNavy] = useState(Math.round(c.navy.target));
  const [ref, w] = useWidth<HTMLDivElement>();
  const rivalsTop = Object.values(st.countries).filter((x) => x.alive && !x.decentralized).sort((a, b) => armyStrength(st, b) - armyStrength(st, a));
  const top = rivalsTop.slice(0, 8); if (!top.some((x) => x.id === id)) top.push(c);
  const maxS = armyStrength(st, top[0]) || 1;
  const f = c.finance;
  return (
    <div class="pad" ref={ref}>
      <div class="metrics">
        <Metric label="Lục quân" icon="army" value={compact(c.army.manpower)} d={<span class="dim">mục tiêu {compact(c.army.target)}</span>} spark={h.map((x) => x.army)} />
        <Metric label="Sức mạnh hiệu dụng" icon="military" value={compact(armyStrength(st, c))} d={<span class="dim">hạng #{rivalsTop.findIndex((x) => x.id === id) + 1}</span>} tip={{ title: 'Sức mạnh hiệu dụng', lines: [['Quân số', compact(c.army.manpower)], ['Chất lượng', fmt(c.army.quality, 2)], ['Tinh thần', pct(c.army.morale)], ['Tiếp tế', pct(c.army.supply)]], note: 'Quân số × chất lượng × tiếp tế × tinh thần, cộng hiệu ứng công nghệ.' }} />
        <Metric label="Hải quân" icon="navy" value={`${fmt(c.navy.strength)} tàu`} d={<span class="dim">mục tiêu {fmt(c.navy.target)}</span>} />
        <Metric label="Chi quân sự / tháng" icon="treasury" value={f ? `¤ ${compact(f.army + f.navy)}` : '—'} d={f && c.expense ? <span class="dim">{pct((f.army + f.navy) / c.expense)} tổng chi</span> : <span class="dim">sau tháng đầu</span>} />
      </div>
      <div class="cols c2">
        <Sec title="Lục quân">
          <div class="kv"><span class="k">Quân số / mục tiêu</span><span class="v num">{compact(c.army.manpower)} / {compact(c.army.target)}</span></div>
          <div class="gauge"><span>Chất lượng</span><Bar frac={c.army.quality / 2} /><b class="num">{fmt(c.army.quality, 2)}</b></div>
          <div class="gauge"><span>Tinh thần</span><Bar frac={c.army.morale} color="var(--pos)" /><b class="num">{pct(c.army.morale)}</b></div>
          <div class="gauge"><span>Tiếp tế</span><Bar frac={c.army.supply} color="var(--info)" /><b class="num">{pct(c.army.supply)}</b></div>
          <div class="kv"><span class="k">Mệt mỏi chiến tranh</span><span class="v num">{fmt(c.warExhaustion)}</span></div>
        </Sec>
        <Sec title="Hải quân">
          <div class="kv"><span class="k">Số tàu / mục tiêu</span><span class="v num">{fmt(c.navy.strength)} / {fmt(c.navy.target)}</span></div>
          <div class="gauge"><span>Chất lượng</span><Bar frac={c.navy.quality / 2} /><b class="num">{fmt(c.navy.quality, 2)}</b></div>
          <div class="kv"><span class="k">Sức mạnh hải quân</span><span class="v num">{fmt(navalStrength(c))}</span></div>
          <div class="kv"><span class="k">Chi hải quân / tháng</span><span class="v num">{f ? `¤ ${compact(f.navy)}` : '—'}</span></div>
        </Sec>
      </div>
      {mine && (
        <Sec title="Mục tiêu lực lượng">
          <div class="slider-row"><div class="lab"><span>Quân số mục tiêu</span><b class="num">{compact(army)}</b></div>
            <input type="range" aria-label="Quân số mục tiêu" min={0} max={Math.max(50000, Math.round(c.stats.pop * 0.03))} step={1000} value={army} onInput={(e) => setArmy(Number((e.target as HTMLInputElement).value))} onChange={() => send({ type: 'set_army_target', manpower: army }, `Quân số mục tiêu: ${compact(army)}`)} /></div>
          <div class="slider-row"><div class="lab"><span>Số tàu mục tiêu</span><b class="num">{fmt(navy)}</b></div>
            <input type="range" aria-label="Số tàu mục tiêu" min={0} max={Math.max(50, Math.round(c.navy.strength * 3 + 50))} step={1} value={navy} onInput={(e) => setNavy(Number((e.target as HTMLInputElement).value))} onChange={() => send({ type: 'set_navy_target', ships: navy }, `Số tàu mục tiêu: ${fmt(navy)}`)} /></div>
          <div class="note">Lực lượng tăng hoặc giảm dần về mục tiêu mỗi tháng; chi phí trả từ ngân khố.</div>
        </Sec>
      )}
      <Sec title="Binh chủng & huy động" x={DOCTRINES[c.army.doctrine ?? 'balanced']?.vi} icon="army">
        <table class="dt"><thead><tr><th>Binh chủng</th><th>Loại hiện có</th><th class="r">Tỉ lệ</th></tr></thead><tbody>
          {(['infantry', 'artillery', 'cavalry'] as const).map((a) => <tr key={a} style="cursor:default"><td>{a === 'infantry' ? 'Bộ binh' : a === 'artillery' ? 'Pháo binh' : 'Kỵ binh'}</td><td>{unitType(c, a).vi}</td><td class="r num">{pct((DOCTRINES[c.army.doctrine ?? 'balanced'] ?? DOCTRINES.balanced).mix[a])}</td></tr>)}
        </tbody></table>
        {(() => { const f = armyFactors(c); return <div class="kv"><span class="k">Tấn công · phòng thủ · chi phí</span><span class="v num">×{fmt(f.off, 2)} · ×{fmt(f.def, 2)} · ×{fmt(f.cost, 2)}</span></div>; })()}
        <div class="kv"><span class="k">Huy động</span><span class={`v ${c.army.mobilized ? 'warn' : ''}`}>{c.army.mobilized ? `Đang huy động (sức mạnh ×${MOBILIZE.strength}, chi quân sự ×1,4)` : 'Thời bình'}</span></div>
        {mine && <div class="btns" style="margin-top:6px;flex-wrap:wrap">
          {Object.entries(DOCTRINES).map(([k, d]) => <button key={k} class={`btn sm${(c.army.doctrine ?? 'balanced') === k ? ' on' : ''}`} onClick={() => send({ type: 'set_doctrine', doctrine: k }, `Học thuyết: ${d.vi}`)}>{d.vi}</button>)}
          <button class={`btn sm${c.army.mobilized ? ' danger' : ''}`} onClick={() => send({ type: 'mobilize', on: !c.army.mobilized }, c.army.mobilized ? 'Đã giải ngũ' : 'Đã tổng động viên')}>{c.army.mobilized ? 'Giải ngũ' : 'Tổng động viên'}</button>
        </div>}
        <div class="kv"><span class="k">Lựa chọn động viên</span><span class="v">{(c.army.mobOptions ?? []).map((o) => MOB_OPTIONS[o]?.vi).join(', ') || 'Không'}{c.army.mobilized && mobCostShare(c) > 0 ? ` · chi quân sự +${pct(mobCostShare(c))}` : ''}</span></div>
        {(Object.keys(MOB_OPTIONS) as MobOption[]).map((o) => { const m = MOB_OPTIONS[o]; const on = !!c.army.mobOptions?.includes(o); const ok = mobOptionAvailable(c, o); return (
          <div key={o} class="kv"><span class="k">{m.vi}<div class="sub">{m.note} Chi phí +{pct(m.cost)}.{ok ? '' : ' Cần công nghệ.'}{on && !mobActive(c, o) && ok ? ' Chỉ có hiệu lực khi huy động.' : ''}</div></span>
            {mine ? <button class={`btn sm${on ? ' on' : ''}`} disabled={!ok && !on} onClick={() => send({ type: 'mob_option', option: o, on: !on }, on ? `Bỏ ${m.vi}` : `Chọn ${m.vi}`)}>{on ? 'Bỏ' : 'Chọn'}</button> : <span class="v">{on ? 'Có' : '—'}</span>}</div>
        ); })}
        <div class="note">Loại đơn vị nâng cấp theo công nghệ (súng trường, súng máy, pháo bắn nhanh, xe tăng…). Pháo binh mạnh cả công lẫn thủ nhưng đắt; kỵ binh đánh mạnh, giữ yếu. Huy động tăng sức mạnh và trần quân số trong khủng hoảng hoặc chiến tranh, đổi lại tốn ngân khố. AI tự huy động khi vào khủng hoảng hoặc chiến tranh.</div>
      </Sec>
      <Sec title="Tướng lĩnh" x={`${c.generals?.length ?? 0} người`} icon="army">
        {(c.generals ?? []).length ? <table class="dt"><thead><tr><th>Tướng</th><th>Đặc điểm</th><th class="r">Trận (thắng)</th></tr></thead><tbody>
          {[...(c.generals ?? [])].sort((a, b) => b.rank - a.rank || b.xp - a.xp).map((g) => (
            <tr key={g.id} style="cursor:default"><td><div class="nm">{g.name}{g.historical ? <span class="dim"> · lịch sử</span> : null}</div><div class="sub">{RANK_VI[g.rank]} · {st.date.y - g.born} tuổi</div></td>
              <td style="white-space:normal">{g.traits.map((t) => <span key={t} class={`tag ${(TRAITS[t]?.off ?? 0) + (TRAITS[t]?.def ?? 0) >= 0 ? 'up' : 'down'}`} style="margin-right:6px">{TRAITS[t]?.vi ?? t}</span>)}</td>
              <td class="r num">{g.battles} ({g.wins})</td></tr>))}
        </tbody></table> : <div class="empty sm">Chưa có tướng.</div>}
        <div class="note">Số tướng theo quy mô lục quân (1 tướng / 80 nghìn quân, tối đa 8). Tướng giỏi nhất chỉ huy mỗi trận; đặc điểm tăng hiệu quả tấn công hoặc phòng thủ và thay đổi thương vong. Thắng trận tích kinh nghiệm và được thăng cấp.</div>
      </Sec>
      <Sec title="Đô đốc" x={`${c.admirals?.length ?? 0} người`} icon="navy">
        {(c.admirals ?? []).length ? <table class="dt"><thead><tr><th>Đô đốc</th><th>Đặc điểm</th><th class="r">Hải chiến (thắng)</th></tr></thead><tbody>
          {[...(c.admirals ?? [])].sort((a, b) => b.rank - a.rank || b.xp - a.xp).map((g) => (
            <tr key={g.id} style="cursor:default"><td><div class="nm">{g.name}{g.historical ? <span class="dim"> · lịch sử</span> : null}</div><div class="sub">{ADM_RANK_VI[g.rank]} · {st.date.y - g.born} tuổi</div></td>
              <td style="white-space:normal">{g.traits.map((t) => <span key={t} class={`tag ${(TRAITS[t]?.off ?? 0) + (TRAITS[t]?.def ?? 0) >= 0 ? 'up' : 'down'}`} style="margin-right:6px">{TRAITS[t]?.vi ?? t}</span>)}</td>
              <td class="r num">{g.battles} ({g.wins})</td></tr>))}
        </tbody></table> : <div class="empty sm">Chưa có đô đốc (cần ít nhất {NAVY.minShips} tàu).</div>}
        <div class="note">1 đô đốc / {NAVY.shipsPerAdmiral} tàu, tối đa {NAVY.maxAdmirals}. Đô đốc giỏi nhất chỉ huy hạm đội trong hải chiến. Bên làm chủ biển phong tỏa bờ biển đối phương: giảm năng lực thương mại, thu thuế quan, tăng mệt mỏi chiến tranh và cộng điểm chiến tranh.</div>
      </Sec>
      <Sec title="Các lục quân mạnh nhất" x="sức mạnh hiệu dụng">
        <table class="dt">
          <thead><tr><th>Quốc gia</th><th>Sức mạnh</th>{w >= 420 && <th class="r">Quân số</th>}<th class="r">Tàu</th></tr></thead>
          <tbody>{top.map((x) => (
            <tr key={x.id} class={x.id === id ? 'on' : ''} style="cursor:default">
              <td><span class="cell-ic"><Flag c={x} sm /><span class="nm">{shortName(st, x.id)}</span></span></td>
              <td style="min-width:110px"><div class="bal"><span class="bar" style="width:64px"><i style={`width:${(armyStrength(st, x) / maxS) * 100}%`} /></span><span class="num">{compact(armyStrength(st, x))}</span></div></td>
              {w >= 420 && <td class="r num">{compact(x.army.manpower)}</td>}<td class="r num">{fmt(x.navy.strength)}</td>
            </tr>))}</tbody>
        </table>
      </Sec>
      <Sec title="Lục quân theo năm"><LineChart years={h.map((x) => x.y)} series={[{ name: 'Lục quân', color: '#b98a7a', values: h.map((x) => x.army) }]} fmtY={compact} height={110} /></Sec>
    </div>
  );
}

function Wars({ st }: { st: GameState }) {
  const id = viewedId(st);
  const inv = (w: War) => w.attackers.members.includes(id) || w.defenders.members.includes(id);
  const wars = [...st.wars].sort((a, b) => Number(inv(b)) - Number(inv(a)) || a.start - b.start);
  if (!wars.length) return <div class="pad"><div class="empty">Thế giới đang hòa bình.</div></div>;
  return <div class="pad">{wars.map((w) => <WarCard key={w.id} st={st} w={w} ours={inv(w)} />)}</div>;
}
/** WS-01: what moves a side's war support, and what happens when it collapses. */
function SupportBreakdown({ st, w, side }: { st: GameState; w: War; side: 'a' | 'd' }) {
  const p = warSupportParts(st, w, side);
  const parts: [string, number][] = [['mệt mỏi', p.exhaustion], ['bị chiếm đóng', p.occupation], ['mất thủ đô', p.capital], ['cục diện', p.course], ['thời gian', p.duration], ['bảo vệ quê hương', p.homeland]];
  const sg = (v: number) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${fmt(Math.abs(v))}`;
  return <div class="note">Ủng hộ chiến tranh ({side === 'a' ? 'bên tấn công' : 'bên phòng thủ'}): 100 {parts.filter(([, v]) => Math.abs(v) >= 0.5).map(([k, v]) => `${sg(v)} ${k}`).join(' ')} = <b>{fmt(p.total)}</b>. Dưới 0: dân chúng cấp tiến hơn, sĩ khí giảm; từ {WS.capitulate} trở xuống mà đang thua rõ (điểm chiến tranh quá {WS.losingScore}) thì phải đầu hàng; một thành viên (không phải nước dẫn đầu) có mức ủng hộ riêng tụt tới mức đó sẽ ký hòa ước riêng và rút khỏi chiến tranh.</div>;
}
function WarCard({ st, w, ours }: { st: GameState; w: War; ours: boolean }) {
  const id = viewedId(st); const mine = canCommand(st, id);
  const months = st.tick - w.start; const years = Math.floor(months / 12);
  const sideOf = (x: string): 'a' | 'd' => w.defenders.members.includes(x) ? 'd' : 'a';
  const side = (members: string[], leader: string, ex: number, label: string, sup?: number) => (
    <div class="side">
      <div class="sl">{label}</div>
      {members.map((m) => <div key={m} class="sm-row"><CountryLink st={st} id={m} />{m === leader ? <span class="dim"> · dẫn đầu</span> : !w.nominal?.includes(m) && <span class="dim"> · ủng hộ {fmt(memberSupport(st, w, m).total)}</span>}</div>)}
      <div class="gauge"><span>Mệt mỏi</span><Bar frac={ex / 100} color="var(--neg)" /><b class="num">{fmt(ex)}</b></div>
      {sup !== undefined && <div class="gauge"><span>Ủng hộ</span><Bar frac={(sup + 100) / 200} color={sup < 0 ? 'var(--neg)' : 'var(--info)'} /><b class="num">{fmt(sup)}</b></div>}
    </div>
  );
  return (
    <section class={`warcard${ours ? ' ours' : ''}`}>
      <header><Icon name="military" /><h4>{w.name}</h4><span class="ctx">{KIND[w.kind] ?? w.kind}{ours ? ' · ta tham chiến' : ''}</span></header>
      <div class="sides">
        {side(w.attackers.members, w.attackers.leader, w.exhaustion.a, 'Tấn công', w.support?.a)}
        {side(w.defenders.members, w.defenders.leader, w.exhaustion.d, 'Phòng thủ', w.support?.d)}
      </div>
      <SupportBreakdown st={st} w={w} side={sideOf(id)} />
      <div class="score">
        <span class="num">{w.score > 0 ? '+' : ''}{fmt(w.score)}</span>
        <DBar v={w.score / 100} w={180} />
        <span class="s">{w.score > 10 ? 'bên tấn công thắng thế' : w.score < -10 ? 'bên phòng thủ thắng thế' : 'giằng co'}</span>
      </div>
      <div class="kv"><span class="k">Mục tiêu chiến tranh</span><span class="v" style="white-space:normal">{w.goals.length ? w.goals.map((g, i) => <span key={i}>{i > 0 && '; '}{shortName(st, g.by)}: {GOAL[g.type] ?? g.type.replace(/_/g, ' ')} {shortName(st, g.target)}{g.regions?.length ? ` (${g.regions.slice(0, 3).map(regionName).join(', ')}${g.regions.length > 3 ? '…' : ''})` : ''}</span>) : '—'}</span></div>
      <div class="kv"><span class="k">Thời gian · trận đánh</span><span class="v num">{years} năm {months % 12} tháng · {w.battles} trận</span></div>
      {w.occupied.length > 0 && <div class="kv"><span class="k">Vùng bị chiếm ({w.occupied.length})</span><span class="v links">{w.occupied.slice(0, 8).map((r) => <a key={r} class="lnk" onClick={() => focusRegion(r)}>{regionName(r)}</a>)}{w.occupied.length > 8 ? '…' : ''}</span></div>}
      <FrontsBlock st={st} w={w} />
      <NavalBlock st={st} w={w} />
      {(w.reports ?? []).length > 0 && <div style="margin-top:6px"><div class="sub">Trận đánh gần đây</div>
        {[...(w.reports ?? [])].reverse().slice(0, 5).map((r, i) => (
          <div class="kv" key={i}><span class="k">Trận {regionName(r.region)} · {1836 + Math.floor(r.tick / 12)}</span><span class="v" style="white-space:normal"><b class={r.winner === 'a' ? 'pos' : 'neg'}>{shortName(st, r.winner === 'a' ? r.att : r.def)} thắng</b> · {r.attGen ?? '—'} vs {r.defGen ?? '—'} · thương vong {compact(r.attLoss)} / {compact(r.defLoss)}</span></div>))}
      </div>}
      {ours && mine && <div class="btns" style="margin-top:8px"><button class="btn sm" onClick={() => send({ type: 'offer_white_peace', war: w.id }, 'Đã gửi đề nghị hòa trắng')}>Đề nghị hòa trắng</button>{!w.scripted && <button class="btn sm" onClick={() => modals.open(`Hòa ước: ${w.name}`, () => <PeaceDialog st={st} w={w} />)}>Đàm phán hòa ước…</button>}</div>}
    </section>
  );
}
/** FRONT-01: fronts of a war, the front order of each side and (for the war leader) the order buttons. */
const ORDER_VI: Record<string, string> = { advance: 'Tấn công', balanced: 'Cân bằng', defend: 'Phòng thủ' };
function FrontsBlock({ st, w }: { st: GameState; w: War }) {
  const fs = frontsOf(st, w); const me = st.player;
  const side = me && w.attackers.members.includes(me) ? 'a' : me && w.defenders.members.includes(me) ? 'd' : null;
  const leader = side && (side === 'a' ? w.attackers.leader : w.defenders.leader) === me;
  return (
    <div style="margin-top:6px">
      <div class="sub">Mặt trận ({fs.length}) · lệnh: tấn công {ORDER_VI[orderOf(w, 'a')]} / phòng thủ {ORDER_VI[orderOf(w, 'd')]}</div>
      {fs.slice(0, 6).map((f, i) => (
        <div class="kv" key={i}><span class="k">{shortName(st, f.a)} – {shortName(st, f.d)}</span><span class="v" style="white-space:normal">{(() => { const fa = frontAdvantage(st, w, f); const ours = side === 'd' ? -fa.adv : fa.adv; return <b class={ours >= 0 ? 'pos' : 'neg'}>{side ? (ours >= 0 ? 'ta ưu thế ' : 'ta bất lợi ') : (fa.adv >= 0 ? 'bên tấn công ưu thế ' : 'bên phòng thủ ưu thế ')}{fmt(Math.abs(side ? ours : fa.adv) * 100)}%</b>; })()} · {f.contact} điểm tiếp giáp · chiếm {f.occupiedByA}/{f.occupiedByD} vùng · {f.genA ?? '—'} vs {f.genD ?? '—'}</span></div>))}
      {!fs.length && <div class="dim" style="font-size:13px">Không có mặt trận trên bộ (chiến sự trên biển hoặc đổ bộ).</div>}
      {leader && side && <div class="btns" style="margin-top:4px">{(['advance', 'balanced', 'defend'] as const).map((o) => <button key={o} class={`btn sm${orderOf(w, side) === o ? ' on' : ''}`} onClick={() => send({ type: 'front_order', war: w.id, order: o }, `Lệnh mặt trận: ${ORDER_VI[o]}`)}>{ORDER_VI[o]}</button>)}</div>}
      {leader && <div class="note">Tấn công: phe ta chủ động đánh nhiều hơn, đòn tấn công mạnh hơn nhưng thương vong cao hơn. Phòng thủ: ít chủ động, giữ đất tốt hơn, ít thương vong.</div>}
    </div>
  );
}

/** PEACE-01: choose which war goals the peace enforces; the enemy's answer comes from the engine's own rule. */
function PeaceDialog({ st, w }: { st: GameState; w: War }) {
  const me = st.player!; const [sel, setSel] = useState<number[]>([]);
  const a = peaceAcceptance(st, w, me, sel);
  const ourSide = (by: string) => (w.attackers.members.includes(by) || w.attackers.leader === by) === w.attackers.members.includes(me);
  return (
    <div>
      <div class="kv"><span class="k">Điểm chiến tranh phe ta</span><span class={`v num ${a.score >= 0 ? 'pos' : 'neg'}`}>{a.score >= 0 ? '+' : ''}{fmt(a.score)}</span></div>
      {w.goals.map((g, i) => (
        <label class="row" key={i}><input type="checkbox" checked={sel.includes(i)} onChange={() => setSel(sel.includes(i) ? sel.filter((x) => x !== i) : [...sel, i])} />
          <span class="grow">{ourSide(g.by) ? 'Ta đòi' : 'Ta nhượng'}: {GOAL_NAMES[g.type]?.[0] ?? g.type}{g.regions?.length ? ` (${g.regions.map(regionName).join(', ')})` : ''} <span class="dim">· {shortName(st, g.by)}</span></span>
          <span class="num">{ourSide(g.by) ? '' : '−'}{fmt(goalPrice(g))}</span></label>))}
      <div class="kv"><span class="k">Giá yêu cầu (điểm)</span><span class="v num">{fmt(a.price)}</span></div>
      <div class={`note ${a.accept ? '' : 'warnbox'}`}>{a.accept ? 'Đối phương sẽ chấp nhận các điều khoản này.' : 'Đối phương sẽ từ chối: điểm chiến tranh chưa đủ cho các yêu cầu (hoặc nhượng bộ chưa đủ).'} Mỗi mục tiêu có giá theo điểm chiến tranh; đối phương mệt mỏi nặng chấp nhận dễ hơn.</div>
      <button class="btn" style="width:100%;margin-top:8px" disabled={!a.accept} onClick={() => void send({ type: 'negotiate_peace', war: w.id, goals: sel }, 'Hòa ước đã ký').then((ok) => { if (ok) modals.close(); })}>Ký hòa ước</button>
    </div>
  );
}
export const MILITARY_TABS: [string, string][] = [['forces', 'Lực lượng'], ['wars', 'Chiến tranh']];

/** NAVY-01: the war at sea — sea control, blockade and naval battles. */
const ADM_RANK_VI = ['', 'Chuẩn đô đốc', 'Phó đô đốc', 'Đô đốc'] as const;
function NavalBlock({ st, w }: { st: GameState; w: War }) {
  const n = w.naval; if (!n) return null;
  const who = n.control > 0.05 ? 'bên tấn công' : n.control < -0.05 ? 'bên phòng thủ' : 'không bên nào';
  return (
    <div style="margin-top:6px">
      <div class="sub">Trên biển · {n.battles} trận hải chiến</div>
      <div class="score"><span class="num">{n.control > 0 ? '+' : ''}{fmt(n.control * 100)}%</span><DBar v={n.control} w={180} /><span class="s">{who} làm chủ biển</span></div>
      <div class="kv"><span class="k">Phong tỏa</span><span class="v" style="white-space:normal">{n.blockade ? <b class="warn">{n.blockade === 'a' ? 'Bên tấn công' : 'Bên phòng thủ'} phong tỏa bờ biển đối phương · cường độ {fmt((n.intensity ?? 0) * 100)}%</b> : 'Không'}</span></div>
      {(w.invasions ?? []).map((v) => (
        <div class="kv" key={v.side}><span class="k">Đổ bộ ({v.side === 'a' ? 'bên tấn công' : 'bên phòng thủ'})</span><span class="v" style="white-space:normal"><a class="lnk" onClick={() => focusRegion(v.region)}>{regionName(v.region)}</a> · {st.tick >= v.ready ? 'sẵn sàng, chờ đổ bộ' : `chuẩn bị còn ${v.ready - st.tick} tháng`}</span></div>))}
      <InvasionPlanner st={st} w={w} />
      {[...(n.reports ?? [])].reverse().slice(0, 3).map((r, i) => (
        <div class="kv" key={i}><span class="k">Hải chiến · {1836 + Math.floor(r.tick / 12)}</span><span class="v" style="white-space:normal"><b class={r.winner === 'a' ? 'pos' : 'neg'}>{shortName(st, r.winner === 'a' ? r.att : r.def)} thắng</b> · {r.attAdm ?? '—'} vs {r.defAdm ?? '—'} · tàu mất {fmt(r.attLoss)} / {fmt(r.defLoss)}</span></div>))}
    </div>
  );
}

/** NAVY-02: the war leader picks an enemy-held coastal region to invade (needs clear sea superiority to sail). */
function InvasionPlanner({ st, w }: { st: GameState; w: War }) {
  const me = st.player; const side = me && w.attackers.members.includes(me) ? 'a' : me && w.defenders.members.includes(me) ? 'd' : null;
  const [sel, setSel] = useState('');
  if (!side || (side === 'a' ? w.attackers.leader : w.defenders.leader) !== me) return null;
  const foes = new Set(side === 'a' ? w.defenders.members : w.attackers.members);
  const coast = st.regions.filter((r) => r.coastal && foes.has(r.controller)).sort((a, b) => b.pop - a.pop).slice(0, 30);
  if (!coast.length) return null;
  const planned = w.invasions?.find((x) => x.side === side);
  return (
    <div class="btns" style="margin-top:4px;flex-wrap:wrap">
      <select aria-label="Vùng đổ bộ" value={sel} onChange={(e) => setSel((e.target as HTMLSelectElement).value)}>
        <option value="">Chọn vùng đổ bộ…</option>
        {coast.map((r) => <option key={r.id} value={r.id}>{regionName(r.id)} ({shortName(st, r.controller)})</option>)}
      </select>
      <button class="btn sm" disabled={!sel} onClick={() => send({ type: 'naval_invasion', war: w.id, region: sel }, `Chuẩn bị đổ bộ: ${regionName(sel)}`)}>Lên kế hoạch đổ bộ</button>
      {planned && <button class="btn sm danger" onClick={() => send({ type: 'naval_invasion', war: w.id, region: null }, 'Đã hủy đổ bộ')}>Hủy</button>}
      <div class="note">Đổ bộ cần {NAVY.invasionPrep} tháng chuẩn bị và ưu thế hải quân áp đảo (gấp 3 lần đối phương) khi không có mặt trận trên bộ; quân đổ bộ đánh với {Math.round(NAVY.landing * 100)}% sức mạnh. Mất quyền làm chủ biển thì kế hoạch bị hủy.</div>
    </div>
  );
}
