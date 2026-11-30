// Military window: Forces (army and navy status against targets, effective strength, force targets for the
// player, comparison with the strongest armies, yearly army size) and Wars (each war with sides, war goals, score,
// exhaustion, battles, occupation and the actions the engine allows).
import { useState } from 'preact/hooks';
import type { GameState, War } from '../../engine/types';
import { armyStrength, atWar, manpowerCap, navalStrength, goalPrice, peaceAcceptance } from '../../engine/systems/military';
import { GOAL_NAMES } from '../../engine/systems/diplomaticPlays';
import { ADM_RANK_VI, ADMIRALS, RANK_VI, TRAITS } from '../../engine/systems/commanders';
import { FORMATION, marchMonths, formationEffect, formationFactor, formationGenerals, formationLimit, formationManpower, formationBattalions, formationMix } from '../../engine/systems/formations';
import { frontAdvantage, frontsOf, orderOf } from '../../engine/systems/fronts';
import { BATTALION, DOCTRINES, MOBILIZE, UNIT_TYPES, armyFactors, fieldedUnit, mixFactors, shipClasses, unitType } from '../../engine/systems/armyComposition';
import { ROLE_VI, fleetComposition } from '../../engine/systems/fleet';
import { navalNeed } from '../../engine/systems/navalNeed';
import { countryHQs, hqOfRegion } from '../../engine/systems/strategicRegions';
import { MOB_OPTIONS } from '../../engine/systems/mobilization';
import { amphibiousFactor } from '../../engine/systems/amphibious';
import { BLOCKADE, FLEETS_MAX, MISSION_VI, fleetPower, fleetShips } from '../../engine/systems/fleets';
import { historicalBias } from '../../engine/historical';
import { greatPowers } from '../../engine/systems/diplomacy';
import { marketOf, marketOwner } from '../../engine/systems/economy';
import { WAVE, flagshipClass, flagshipClassVi, flagshipCost, flagshipReady, saleBlock, salePrice, showOfForceBlock } from '../../engine/systems/greatWave';
import { getRel } from '../../engine/core';
import { techName } from '../i18n/vi';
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
          <div class="kv"><span class="k" title="Số tàu chiến chủ lực quy đổi (thiết giáp hạm, tuần dương, khu trục, tàu sân bay, tàu ngầm của thời đại, mỗi loại tính một). Giá một tàu tăng theo thời đại.">Số tàu / mục tiêu</span><span class="v num">{fmt(c.navy.strength)} / {fmt(c.navy.target)}</span></div>
          <div class="gauge"><span>Chất lượng</span><Bar frac={c.navy.quality / 2} /><b class="num">{fmt(c.navy.quality, 2)}</b></div>
          <div class="kv"><span class="k">Sức mạnh hải quân</span><span class="v num">{fmt(navalStrength(c, st.date.y))}</span></div>
          <div class="kv"><span class="k">Lớp tàu</span><span class="v" style="white-space:normal">{shipClasses(c).map((x) => x.vi).reverse().slice(0, 3).join(', ')}</span></div>
          {c.navy.strength >= 1 && (() => { const cl = shipClasses(c); return <div class="kv"><span class="k" title="Ước tính: tỉ lệ vai trò theo các mốc có nguồn (Nga 1836; Anh, Pháp, Đức, Nhật, Mỹ 1914; Mỹ 1930, 1945, 1980; tám hải quân 2026), chỉ trong các vai trò nước này đã có lớp tàu.">Thành phần (ước tính)</span><span class="v" style="white-space:normal">{fleetComposition(c, st.date.y, cl).map((p) => `${ROLE_VI[p.role]} ${fmt(Math.round(p.ships))}${p.lead ? ` (${cl.find((k) => k.id === p.lead)?.vi})` : ''}`).join(' · ')}</span></div>; })()}
          {(() => { const n = navalNeed(st, c, marketOf(st, c), historicalBias(st, c, 'naval'), greatPowers(st)); return <div class="kv"><span class="k" title={n.coastal ? `Phần thu nhập AI dành cho hải quân. Thành phần (0–1): lãnh thổ hải ngoại ${fmt(n.overseas, 2)}, phụ thuộc ngoại thương ${fmt(n.trade, 2)}, chạy đua hải quân ${fmt(n.race, 2)}, cường quốc ${n.greatPower ? 'có' : 'không'}, thiên hướng ${fmt(n.personality, 2)}, ưu tiên lịch sử ${fmt(n.historical, 2)}. Người chơi tự đặt mục tiêu; đây là mức gợi ý.` : 'Không có bờ biển: không cần hải quân.'}>Nhu cầu hải quân</span><span class="v num">{n.coastal ? `${pct(n.share)} thu nhập` : 'không giáp biển'}</span></div>; })()}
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
        {(['infantry', 'artillery', 'cavalry'] as const).map((a) => { const f = fieldedUnit(c, a); const best = unitType(c, a); const all = UNIT_TYPES[a]; return (
          <div class="option" key={a}>
            <div class="oh"><span class="ot">{a === 'infantry' ? 'Bộ binh' : a === 'artillery' ? 'Pháo binh' : 'Kỵ binh'} <span class="dim">· {pct((DOCTRINES[c.army.doctrine ?? 'balanced'] ?? DOCTRINES.balanced).mix[a])} quân số</span></span><span class="tag flat">{f.vi}</span></div>
            <div class="movers">{all.map((u) => { const ok = !u.tech || c.techs.includes(u.tech); return (
              <span key={u.id} class={u.id === f.id ? 'pos' : ok ? '' : 'muted'} style={mine && ok ? 'cursor:pointer' : ''} title={ok ? '' : `Cần công nghệ: ${techName(u.tech!)}`}
                onClick={() => { if (mine && ok && u.id !== f.id) void send({ type: 'set_unit_type', arm: a, unit: u.id === best.id ? null : u.id }, `Loại mặc định: ${u.vi}`); }}>
                {u.vi} <span class="dim">(công {fmt(u.off, 2)} · thủ {fmt(u.def, 2)} · phí ×{fmt(u.cost, 2)}{ok ? '' : ' · khóa'})</span></span>); })}</div>
          </div>); })}
        {(() => { const f = armyFactors(c); return <div class="kv"><span class="k">Tấn công · phòng thủ · chi phí</span><span class="v num">×{fmt(f.off, 2)} · ×{fmt(f.def, 2)} · ×{fmt(f.cost, 2)}</span></div>; })()}
        <div class="kv"><span class="k">Huy động</span><span class={`v ${c.army.mobilized ? 'warn' : ''}`}>{c.army.mobilized ? `Đang huy động (sức mạnh ×${MOBILIZE.strength}, chi quân sự ×1,4)` : 'Thời bình'}</span></div>
        {mine && <div class="btns" style="margin-top:6px;flex-wrap:wrap">
          {Object.entries(DOCTRINES).map(([k, d]) => <button key={k} class={`btn sm${(c.army.doctrine ?? 'balanced') === k ? ' on' : ''}`} onClick={() => send({ type: 'set_doctrine', doctrine: k }, `Học thuyết: ${d.vi}`)}>{d.vi}</button>)}
          <button class={`btn sm${c.army.mobilized ? ' danger' : ''}`} onClick={() => send({ type: 'mobilize', on: !c.army.mobilized }, c.army.mobilized ? 'Đã giải ngũ' : 'Đã tổng động viên')}>{c.army.mobilized ? 'Giải ngũ' : 'Tổng động viên'}</button>
        </div>}
        {(() => { const f = amphibiousFactor(st, c); return <div class="kv"><span class="k" title="Áp dụng cho trận đánh vào vùng chỉ tới được bằng đường biển. Tàu đổ bộ (công nghệ Tác chiến đổ bộ) ×1,25; dùng thủy quân lục chiến làm bộ binh ×1,15. Chỉ người chơi và AI ở Sandbox.">Đổ bộ đường biển</span><span class="v num">{f > 1 ? `×${fmt(f, 2)}` : 'chưa có tàu đổ bộ'}</span></div>; })()}
        <div class="kv" style="margin-top:6px"><span class="k">Lựa chọn khi động viên</span><span class="v dim">{c.army.mobilized ? 'đang có hiệu lực' : 'có hiệu lực khi tổng động viên'}</span></div>
        {Object.entries(MOB_OPTIONS).map(([id, o]) => { const on = (c.mobOptions ?? []).includes(id); const locked = !!o.tech && !c.techs.includes(o.tech); return (
          <div class="kv" key={id}><span class="k" title={o.desc}>{o.vi} <span class="dim">(+{fmt(o.cost * 100)}% chi quân)</span></span><span class="v">{mine ? <button class={`btn sm${on ? ' on' : ''}`} disabled={!on && locked} title={locked ? `Cần công nghệ: ${techName(o.tech!)}` : o.desc} onClick={() => send({ type: 'set_mob_option', id, on: !on }, `${on ? 'Bỏ' : 'Bật'}: ${o.vi}`)}>{on ? 'Đang bật' : locked ? 'Khóa' : 'Bật'}</button> : (on ? 'bật' : '—')}</span></div>); })}
        <div class="note">Mặc định mỗi binh chủng dùng loại đơn vị tốt nhất đã có công nghệ; chạm vào một loại khác (đã mở khóa) để chọn làm loại mặc định — loại cũ yếu hơn nhưng rẻ hơn. Pháo binh mạnh cả công lẫn thủ nhưng đắt; kỵ binh đánh mạnh, giữ yếu. Huy động tăng sức mạnh và trần quân số trong khủng hoảng hoặc chiến tranh, đổi lại tốn ngân khố. AI tự huy động khi vào khủng hoảng hoặc chiến tranh.</div>
      </Sec>
      <Sec title="Hạm đội" x={`${c.fleets?.length ?? 0}/${FLEETS_MAX}`} icon="navy">
        {(c.blockaded || c.raided) ? <div class="kv"><span class="k">Bị đối phương gây sức ép</span><span class="v neg">{c.blockaded ? `phong tỏa −${pct(c.blockaded)} độ mở thị trường` : ''}{c.blockaded && c.raided ? ' · ' : ''}{c.raided ? `cướp tuyến −${pct(c.raided)} đoàn hộ tống` : ''}</span></div> : null}
        {(c.fleets ?? []).map((f) => { const sh = fleetShips(st, c, f); const foes = [...new Set(st.wars.flatMap((w) => w.attackers.members.includes(c.id) ? w.defenders.members : w.defenders.members.includes(c.id) ? w.attackers.members : []))].filter((e) => st.countries[e]?.alive); return (
          <div class="option" key={f.id}>
            <div class="oh"><span class="ot">{f.name}</span><span class="tag flat">{MISSION_VI[f.mission]}{f.target ? `: ${shortName(st, f.target)}` : ''}</span></div>
            <div class="kv"><span class="k">Tàu</span><span class="v" style="white-space:normal">{Object.entries(sh).filter(([, n]) => (n ?? 0) >= 0.5).map(([r, n]) => `${ROLE_VI[r as keyof typeof ROLE_VI]} ${fmt(Math.round(n!))}`).join(' · ') || '—'}</span></div>
            <div class="kv"><span class="k">Sức mạnh phong tỏa · cướp tuyến · hộ tống</span><span class="v num">{fmt(fleetPower(st, c, f, 'blockade'))} · {fmt(fleetPower(st, c, f, 'raid'))} · {fmt(fleetPower(st, c, f, 'escort'))}</span></div>
            {mine && <div class="kv"><span class="k">Tỉ trọng</span><span class="v"><select value={String(f.share)} onChange={(e) => send({ type: 'fleet_update', id: f.id, share: Number((e.target as HTMLSelectElement).value) }, 'Đổi tỉ trọng hạm đội')}>{[0, 1, 2, 3, 4, 5].map((v) => <option key={v} value={v}>{v}</option>)}</select></span></div>}
            {mine && <div class="kv"><span class="k">Nhiệm vụ</span><span class="v"><select value={f.mission === 'blockade' || f.mission === 'raid' ? `${f.mission}:${f.target}` : f.mission} onChange={(e) => { const [m, t] = (e.target as HTMLSelectElement).value.split(':'); void send({ type: 'fleet_update', id: f.id, mission: m, target: t ?? null }, `Nhiệm vụ: ${MISSION_VI[m as keyof typeof MISSION_VI]}`); }}>
              <option value="patrol">{MISSION_VI.patrol}</option><option value="escort">{MISSION_VI.escort}</option>
              {foes.map((e) => <option key={'b' + e} value={`blockade:${e}`}>{MISSION_VI.blockade}: {shortName(st, e)}</option>)}
              {foes.map((e) => <option key={'r' + e} value={`raid:${e}`}>{MISSION_VI.raid}: {shortName(st, e)}</option>)}</select></span></div>}
            {mine && <div class="btns"><button class="btn sm danger" onClick={() => send({ type: 'fleet_delete', id: f.id }, `Giải tán ${f.name}`)}>Giải tán</button></div>}
          </div>); })}
        {mine && (c.fleets?.length ?? 0) < FLEETS_MAX && <div class="btns"><button class="btn sm" onClick={() => send({ type: 'fleet_create', name: '' }, 'Lập hạm đội')}>Lập hạm đội</button></div>}
        <div class="note">Mỗi hạm đội giữ một phần hải quân theo tỉ trọng; số tàu theo vai trò lấy từ thành phần hạm đội. Phong tỏa (chỉ với nước đang chiến tranh) giảm độ mở thị trường của đối phương, tối đa {pct(BLOCKADE.max)}, khi sức mạnh phong tỏa (tàu chủ lực, tuần dương, tàu sân bay) vượt toàn bộ hải quân của họ. Cướp tuyến (tàu ngầm, tuần dương) cắt đoàn hộ tống của đối phương, tối đa {pct(BLOCKADE.raidMax)}, trừ khi hạm đội hộ tống của họ đủ mạnh. AI chưa lập hạm đội.</div>
      </Sec>
      <GreatWaveSec st={st} c={c} mine={mine} />
      <Sec title="Quân đoàn" x={`${c.formations?.length ?? 0}/${FORMATION.max}`} icon="army">
        {(c.formations ?? []).map((f) => <FormationCard key={f.id} st={st} c={c} f={f} mine={mine} />)}
        {mine && (c.formations?.length ?? 0) < FORMATION.max && <div class="btns"><button class="btn sm" onClick={() => send({ type: 'formation_create', name: `Quân đoàn ${(c.formationSeq ?? 0) + 1}`, hq: c.capital }, 'Đã lập quân đoàn')}>+ Lập quân đoàn</button></div>}
        {(c.formations?.length ?? 0) > 0 && <div class="kv"><span class="k">Hiệu quả tổ chức (so với một tướng giỏi nhất)</span><span class={`v num ${formationFactor(c) >= 1 ? 'pos' : 'neg'}`}>×{fmt(formationFactor(c), 2)}</span></div>}
        <div class="note">Chia lục quân thành tối đa {FORMATION.max} quân đoàn; quân số chia theo tỉ phần. Một quân đoàn có thể có nhiều chỉ huy: tướng giỏi nhất cầm quân, mỗi tướng cộng thêm giới hạn {compact(FORMATION.commandLimit[1])} / {compact(FORMATION.commandLimit[2])} / {compact(FORMATION.commandLimit[3])} quân theo cấp. Mỗi chỉ huy phụ cộng +2% (tối đa +10%). Quân đoàn vượt giới hạn hoặc không có chỉ huy đánh kém hơn. Giao quân đoàn cho mặt trận đối đầu từng nước địch; quân đoàn dự bị chi viện mọi mặt trận. Trận trên một mặt trận chỉ dùng quân đoàn giữ mặt trận đó cùng quân dự bị (ít quân thì yếu hơn); mặt trận không có quân đoàn nào đánh ×0,5. Không lập quân đoàn thì cả lục quân do tướng giỏi nhất chỉ huy.</div>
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
      <Sec title="Đô đốc" x={`${c.admirals?.length ?? 0} người`} icon="army">
        {(c.admirals ?? []).length ? <table class="dt"><thead><tr><th>Đô đốc</th><th>Đặc điểm</th><th class="r">Trận (thắng)</th></tr></thead><tbody>
          {[...(c.admirals ?? [])].sort((a, b) => b.rank - a.rank || b.xp - a.xp).map((g) => (
            <tr key={g.id} style="cursor:default"><td><div class="nm">{g.name}{g.historical ? <span class="dim"> · lịch sử</span> : null}</div><div class="sub">{ADM_RANK_VI[g.rank]} · {st.date.y - g.born} tuổi</div></td>
              <td style="white-space:normal">{g.traits.map((t) => <span key={t} class={`tag ${(TRAITS[t]?.off ?? 0) + (TRAITS[t]?.def ?? 0) >= 0 ? 'up' : 'down'}`} style="margin-right:6px">{TRAITS[t]?.vi ?? t}</span>)}</td>
              <td class="r num">{g.battles} ({g.wins})</td></tr>))}
        </tbody></table> : <div class="empty sm">Chưa có đô đốc (cần ít nhất {ADMIRALS.minShips} tàu).</div>}
        <div class="note">Số đô đốc theo số tàu (1 đô đốc / {ADMIRALS.perShips} tàu, tối đa {ADMIRALS.max}). Khi chiến tranh, mỗi tháng hai hạm đội giao chiến một lần; đô đốc giỏi nhất chỉ huy. Bên làm chủ biển đổ bộ dễ hơn; nếu hạm đội lớn gấp rưỡi thì phong tỏa và được cộng điểm chiến tranh.</div>
      </Sec>
      <Sec title="Các lục quân mạnh nhất" x="sức mạnh hiệu dụng">
        <table class="dt">
          <thead><tr><th>Quốc gia</th><th>Sức mạnh</th>{w >= 420 && <th class="r">Quân số</th>}<th class="r">Hạm đội</th></tr></thead>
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
function WarCard({ st, w, ours }: { st: GameState; w: War; ours: boolean }) {
  const id = viewedId(st); const mine = canCommand(st, id);
  const months = st.tick - w.start; const years = Math.floor(months / 12);
  const side = (members: string[], leader: string, ex: number, label: string) => (
    <div class="side">
      <div class="sl">{label}</div>
      {members.map((m) => <div key={m} class="sm-row"><CountryLink st={st} id={m} />{m === leader && <span class="dim"> · dẫn đầu</span>}</div>)}
      <div class="gauge"><span>Mệt mỏi</span><Bar frac={ex / 100} color="var(--neg)" /><b class="num">{fmt(ex)}</b></div>
    </div>
  );
  return (
    <section class={`warcard${ours ? ' ours' : ''}`}>
      <header><Icon name="military" /><h4>{w.name}</h4><span class="ctx">{KIND[w.kind] ?? w.kind}{ours ? ' · ta tham chiến' : ''}</span></header>
      <div class="sides">
        {side(w.attackers.members, w.attackers.leader, w.exhaustion.a, 'Tấn công')}
        {side(w.defenders.members, w.defenders.leader, w.exhaustion.d, 'Phòng thủ')}
      </div>
      <div class="score">
        <span class="num">{w.score > 0 ? '+' : ''}{fmt(w.score)}</span>
        <DBar v={w.score / 100} w={180} />
        <span class="s">{w.score > 10 ? 'bên tấn công thắng thế' : w.score < -10 ? 'bên phòng thủ thắng thế' : 'giằng co'}</span>
      </div>
      <div class="kv"><span class="k">Mục tiêu chiến tranh</span><span class="v" style="white-space:normal">{w.goals.length ? w.goals.map((g, i) => <span key={i}>{i > 0 && '; '}{shortName(st, g.by)}: {GOAL[g.type] ?? g.type.replace(/_/g, ' ')} {shortName(st, g.target)}{g.regions?.length ? ` (${g.regions.slice(0, 3).map(regionName).join(', ')}${g.regions.length > 3 ? '…' : ''})` : ''}</span>) : '—'}</span></div>
      <div class="kv"><span class="k">Thời gian · trận đánh</span><span class="v num">{years} năm {months % 12} tháng · {w.battles} trận</span></div>
      {w.occupied.length > 0 && <div class="kv"><span class="k">Vùng bị chiếm ({w.occupied.length})</span><span class="v links">{w.occupied.slice(0, 8).map((r) => <a key={r} class="lnk" onClick={() => focusRegion(r)}>{regionName(r)}</a>)}{w.occupied.length > 8 ? '…' : ''}</span></div>}
      <FrontsBlock st={st} w={w} />
      {(w.reports ?? []).length > 0 && <div style="margin-top:6px"><div class="sub">Trận đánh gần đây</div>
        {[...(w.reports ?? [])].reverse().slice(0, 5).map((r, i) => (
          <div class="kv" key={i}><span class="k">{r.naval ? 'Hải chiến' : `Trận ${regionName(r.region)}`} · {1836 + Math.floor(r.tick / 12)}</span><span class="v" style="white-space:normal"><b class={r.winner === 'a' ? 'pos' : 'neg'}>{shortName(st, r.winner === 'a' ? r.att : r.def)} thắng</b> · {r.attGen ?? '—'} vs {r.defGen ?? '—'} · {r.naval ? `mất tàu ${fmt(r.attLoss, 1)} / ${fmt(r.defLoss, 1)}` : `thương vong ${compact(r.attLoss)} / ${compact(r.defLoss)}`}</span></div>))}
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

// ---------------------------------------------------------------- MIL-05b: V3-style formation card
const ARM_VI: Record<'infantry' | 'artillery' | 'cavalry', string> = { infantry: 'Bộ binh', artillery: 'Pháo binh', cavalry: 'Kỵ binh' };
/** Mobilisation option groups as in the V3 mobilisation tab (supply, ammunition, transport, medical). */
const MOB_GROUPS: [string, string[]][] = [['Tiếp tế', ['supply_trains']], ['Bổ sung', ['extra_ammunition']], ['Vận tải', ['motorized_transport']], ['Hỗ trợ y tế', ['field_hospitals']]];

function FormationCard({ st, c, f, mine }: { st: GameState; c: GameState['countries'][string]; f: NonNullable<GameState['countries'][string]['formations']>[number]; mine: boolean }) {
  const [tab, setTab] = useState<'info' | 'mob' | 'mods'>('info');
  const hqs = countryHQs(st, c); const hq = hqOfRegion(st, c, f.hq); // MIL-05c strategic-region HQs
  const enemies = [...new Set(st.wars.flatMap((w) => w.attackers.members.includes(c.id) ? w.defenders.members : w.defenders.members.includes(c.id) ? w.attackers.members : []))].filter((e) => st.countries[e]?.alive);
  const gs = formationGenerals(c, f); const n = formationManpower(c, f); const lim = formationLimit(c, f);
  const free = (c.generals ?? []).filter((x) => !(c.formations ?? []).some((o) => o.generals?.includes(x.id)));
  const eff = formationEffect(c, f); const bats = formationBattalions(c, f);
  const cur = Math.round(n / BATTALION); const tgt = f.battalions ? bats.reduce((s, b) => s + (b.target ?? 0), 0) : null; const limB = Math.round(lim / BATTALION);
  const share = (c.formations ?? []).length ? n / Math.max(1, c.army.manpower) : 0;
  const f2 = c.finance; const cost = f2 ? f2.army * share : 0;
  const mix = formationMix(f); const mf = mix ? mixFactors(c, mix) : { off: 1, def: 1 };
  const step = (arm: string, d: number) => send({ type: 'formation_battalions', id: f.id, arm, delta: d }, `${d > 0 ? 'Tuyển' : 'Giải ngũ'} ${Math.abs(d)} tiểu đoàn`);
  return (
    <div class="option fcard">
      <div class="oh"><span class="ot">{f.name} <span class="dim">· {hq ? `${hq.vi} HQ` : regionName(f.hq)}</span></span><span class={`tag ${eff >= 1 ? 'up' : 'down'}`}>×{fmt(eff, 2)}</span></div>
      <div class="fstats">
        <span title="Tiểu đoàn hiện có / mục tiêu / giới hạn chỉ huy"><Icon name="army" /><b class={`num ${limB && (tgt ?? cur) > limB ? 'neg' : ''}`}>{cur}{tgt !== null ? `→${tgt}` : ''}/{limB || '—'}</b></span>
        <span title="Tinh thần"><Icon name="legitimacy" /><b class="num">{pct(c.army.morale)}</b></span>
        <span title="Tiếp tế"><Icon name="coins" /><b class="num">{pct(c.army.supply)}</b></span>
        <span title="Chi phí / tháng"><Icon name="treasury" /><b class="num">¤{compact(cost)}</b></span>
        {f.transitUntil !== undefined && <span class="warn">hành quân, còn {Math.max(0, f.transitUntil - st.tick)} tháng</span>}
      </div>
      <div class="kv"><span class="k">Chỉ huy</span><span class="v" style="white-space:normal">{gs.length ? gs.map((x) => <span key={x.id} style="margin-right:8px">{x.name} <span class="dim">({RANK_VI[x.rank]}, {compact(formationLimit(c, { ...f, generals: [x.id] }))})</span>{mine && <a class="lnk" onClick={() => send({ type: 'formation_update', id: f.id, removeGeneral: x.id }, 'Đã gỡ chỉ huy')}> ✕</a>}</span>) : <span class="neg">không có chỉ huy</span>}
        {mine && free.length > 0 && <select style="margin-left:6px" value="" onChange={(e) => { const v = (e.target as HTMLSelectElement).value; if (v) void send({ type: 'formation_update', id: f.id, addGeneral: v }, 'Đã bổ nhiệm chỉ huy'); }}><option value="">+ chỉ huy</option>{free.map((x) => <option key={x.id} value={x.id}>{x.name} ({RANK_VI[x.rank]})</option>)}</select>}</span></div>
      <div class="ftabs">{([['info', 'Thông tin'], ['mob', 'Động viên'], ['mods', 'Sửa đổi']] as const).map(([k, l]) => <button key={k} class={`ftab${tab === k ? ' on' : ''}`} onClick={() => setTab(k)}>{l}</button>)}</div>
      {tab === 'info' && <div>
        {(() => { const capB = Math.floor(manpowerCap(c, atWar(st, c.id)) / BATTALION); const all = (c.formations ?? []).reduce((s2, x) => s2 + (x.battalions ? Object.values(x.battalions).reduce((a, v) => a + (v ?? 0), 0) : Math.round(formationManpower(c, x) / BATTALION)), 0); return <div class="kv"><span class="k" title="Dân số × tỉ lệ theo luật quân đội; gấp đôi khi chiến tranh, tăng khi tổng động viên. Không tuyển thêm được khi vượt.">Tiểu đoàn toàn quốc / giới hạn tuyển quân</span><span class={`v num ${all > capB ? 'neg' : ''}`}>{all} / {capB}</span></div>; })()}
        {(['infantry', 'artillery', 'cavalry'] as const).map((arm) => { const b = bats.find((x) => x.arm === arm); return (
          <div class="farm" key={arm}>
            <span class="farm-n">{ARM_VI[arm]}</span>
            <span class="farm-u dim">{fieldedUnit(c, arm).vi}</span>
            <b class="num">{b?.count ?? 0}{b?.target !== undefined && b.target !== b.count ? <span class="dim">→{b.target}</span> : null}</b>
            {mine && <span class="farm-b">{[-5, -1, 1, 5].map((d) => <button key={d} class="btn sm" onClick={() => step(arm, d)}>{d > 0 ? `+${d}` : d}</button>)}</span>}
          </div>); })}
        <div class="kv"><span class="k">Tổng hành dinh</span><span class="v">{mine ? <select value={hq?.region ?? f.hq} onChange={(e) => { const v = (e.target as HTMLSelectElement).value; const h = hqs.find((x) => x.region === v); void send({ type: 'formation_move', id: f.id, hq: v }, `Hành quân tới ${h ? `${h.vi} HQ` : regionName(v)} (${marchMonths(f.hq, v)} tháng)`); }}>
          {hqs.map((h) => <option key={h.region} value={h.region}>{h.vi} HQ ({regionName(h.region)})</option>)}{!hq && <option value={f.hq}>{regionName(f.hq)}</option>}</select> : (hq ? `${hq.vi} HQ` : regionName(f.hq))}</span></div>
        <div class="kv"><span class="k">Mặt trận</span><span class="v">{mine ? <select value={f.front ?? ''} onChange={(e) => { const v = (e.target as HTMLSelectElement).value; void send({ type: 'formation_update', id: f.id, front: v || null }, v ? `Giao mặt trận: ${shortName(st, v)}` : 'Chuyển về dự bị'); }}>
          <option value="">Dự bị (mọi mặt trận)</option>{enemies.map((e) => <option key={e} value={e}>Đối đầu {shortName(st, e)}</option>)}</select> : (f.front ? `Đối đầu ${shortName(st, f.front)}` : 'Dự bị')}</span></div>
        {!f.battalions && <div class="kv"><span class="k">Học thuyết riêng</span><span class="v">{mine ? <select value={f.doctrine ?? ''} onChange={(e) => { const v = (e.target as HTMLSelectElement).value; void send({ type: 'formation_update', id: f.id, doctrine: v || null }, v ? `Học thuyết quân đoàn: ${DOCTRINES[v].vi}` : 'Theo học thuyết quốc gia'); }}><option value="">— theo quốc gia —</option>{Object.entries(DOCTRINES).map(([k, d]) => <option key={k} value={k}>{d.vi}</option>)}</select> : (f.doctrine ? DOCTRINES[f.doctrine]?.vi : 'theo quốc gia')}</span></div>}
        {mine && <div class="btns" style="margin-top:4px"><button class="btn sm danger" onClick={() => send({ type: 'formation_delete', id: f.id }, 'Đã giải thể quân đoàn')}>Giải thể</button></div>}
      </div>}
      {tab === 'mob' && <div>
        <div class="kv"><span class="k">Trạng thái</span><span class={`v ${c.army.mobilized ? 'warn' : ''}`}>{c.army.mobilized ? 'Đang tổng động viên' : 'Thời bình'}</span></div>
        <div class="mobgrid">{MOB_GROUPS.map(([g, ids]) => <div class="mobg" key={g}><div class="mobg-t">{g}</div><div class="mobg-r">{ids.map((id) => { const o = MOB_OPTIONS[id]; const on = (c.mobOptions ?? []).includes(id); const locked = !!o.tech && !c.techs.includes(o.tech); return (
          <button key={id} class={`mobo${on ? ' on' : ''}${locked ? ' locked' : ''}`} disabled={!mine || (!on && locked)} title={`${o.vi}: ${o.desc}${locked ? ` — cần công nghệ ${techName(o.tech!)}` : ''}`} onClick={() => send({ type: 'set_mob_option', id, on: !on }, `${on ? 'Bỏ' : 'Bật'}: ${o.vi}`)}>{o.vi}<span class="dim"> +{fmt(o.cost * 100)}%</span></button>); })}</div></div>)}</div>
        {mine && <div class="btns"><button class={`btn sm${c.army.mobilized ? ' danger' : ''}`} onClick={() => send({ type: 'mobilize', on: !c.army.mobilized }, c.army.mobilized ? 'Đã giải ngũ' : 'Đã tổng động viên')}>{c.army.mobilized ? 'Giải ngũ' : 'Tổng động viên'}</button></div>}
        <div class="note">Lựa chọn động viên áp dụng cho toàn quân khi tổng động viên; mỗi lựa chọn tốn thêm chi quân sự và hàng hóa.</div>
      </div>}
      {tab === 'mods' && <div>
        <div class="kv"><span class="k">Chỉ huy (kỹ năng, tham mưu, quá tải)</span><span class="v num">×{fmt(eff, 2)}</span></div>
        <div class="kv"><span class="k">Cơ cấu binh chủng: tấn công · phòng thủ</span><span class="v num">×{fmt(mf.off, 2)} · ×{fmt(mf.def, 2)}</span></div>
        <div class="kv"><span class="k">Chất lượng quân</span><span class="v num">×{fmt(c.army.quality, 2)}</span></div>
        <div class="kv"><span class="k">Tinh thần · tiếp tế</span><span class="v num">{pct(c.army.morale)} · {pct(c.army.supply)}</span></div>
        <div class="kv"><span class="k">Đổ bộ đường biển</span><span class="v num">×{fmt(amphibiousFactor(st, c), 2)}</span></div>
        {f.transitUntil !== undefined && <div class="kv"><span class="k">Đang hành quân</span><span class="v neg">không chiến đấu</span></div>}
      </div>}
    </div>
  );
}

/** WAVE-01: flagships, gunboat diplomacy and selling warships (player commands). */
function GreatWaveSec({ st, c, mine }: { st: GameState; c: GameState['countries'][string]; mine: boolean }) {
  const [name, setName] = useState(''); const [fleet, setFleet] = useState(''); const [target, setTarget] = useState(''); const [buyer, setBuyer] = useState(''); const [n, setN] = useState(1);
  const fl = c.fleets ?? []; const fleetId = fl.some((f) => f.id === fleet) ? fleet : fl[0]?.id ?? '';
  const leads = (id: string) => marketOwner(st, marketOf(st, st.countries[id])) === id;
  const coastalIds = new Set(st.regions.filter((r) => r.coastal).map((r) => r.owner));
  const targets = Object.values(st.countries).filter((x) => x.alive && !x.decentralized && x.id !== c.id && coastalIds.has(x.id) && leads(x.id)).sort((a, b) => a.nameVi.localeCompare(b.nameVi));
  const buyers = Object.values(st.countries).filter((x) => x.alive && x.id !== c.id && getRel(st, c.id, x.id) >= WAVE.minRelations && x.navy.target > x.navy.strength).sort((a, b) => (b.navy.target - b.navy.strength) - (a.navy.target - a.navy.strength)).slice(0, 25);
  const tgt = targets.some((x) => x.id === target) ? target : targets[0]?.id ?? ''; const buy = buyers.some((x) => x.id === buyer) ? buyer : buyers[0]?.id ?? '';
  const forceWhy = fleetId && tgt ? showOfForceBlock(st, c, fleetId, tgt, leads(tgt)) : 'Cần một hạm đội';
  const saleWhy = buy ? saleBlock(st, c, buy, n) : 'Không có nước nào cần mua tàu';
  const fo = c.forcedOpen;
  return (
    <Sec title="Soái hạm và ngoại giao pháo hạm" x={`${c.flagships?.length ?? 0}/${WAVE.maxFlagships} soái hạm`} icon="navy">
      {fo && st.tick < fo.until && <div class="kv"><span class="k">Thị trường bị ép mở</span><span class="v neg">bởi {shortName(st, fo.by)} đến {Math.floor(fo.until / 12) + 1836}</span></div>}
      {(c.flagships ?? []).map((f) => { const ready = flagshipReady(st, f); return (
        <div class="option" key={f.id}>
          <div class="oh"><span class="ot">{f.name}</span><span class={`tag ${ready ? 'up' : 'flat'}`}>{ready ? 'Trong biên chế' : `Đang đóng, xong ${Math.floor(f.ready / 12) + 1836}`}</span></div>
          <div class="kv"><span class="k">Lớp tàu</span><span class="v">{flagshipClassVi(f.cls)}</span></div>
          <div class="kv"><span class="k">Dẫn đầu hạm đội</span><span class="v">{mine ? <select value={f.fleet ?? ''} onChange={(e) => { const v = (e.target as HTMLSelectElement).value; void send({ type: 'flagship_assign', id: f.id, fleet: v || null }, 'Giao soái hạm'); }}><option value="">— không —</option>{fl.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select> : (fl.find((x) => x.id === f.fleet)?.name ?? '—')}</span></div>
        </div>); })}
      {mine && (c.flagships?.length ?? 0) < WAVE.maxFlagships && <div class="kv"><span class="k">Đặt đóng soái hạm ({flagshipClassVi(flagshipClass(c))}) · {compact(flagshipCost(st))}</span><span class="v"><input value={name} placeholder="Tên tàu" maxLength={40} style="width:120px" onInput={(e) => setName((e.target as HTMLInputElement).value)} /> <button class="btn sm" disabled={c.treasury < flagshipCost(st)} onClick={() => { void send({ type: 'flagship_order', name }, 'Đặt đóng soái hạm'); setName(''); }}>Đặt đóng</button></span></div>}
      {mine && <>
        <div class="sub" style="margin-top:8px">Ngoại giao pháo hạm</div>
        <div class="kv"><span class="k">Hạm đội · nước mục tiêu</span><span class="v"><select value={fleetId} onChange={(e) => setFleet((e.target as HTMLSelectElement).value)}>{fl.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select> <select value={tgt} onChange={(e) => setTarget((e.target as HTMLSelectElement).value)}>{targets.map((x) => <option key={x.id} value={x.id}>{x.nameVi}</option>)}</select></span></div>
        <div class="kv"><span class="k">{forceWhy ? <span class="dim">{forceWhy}</span> : `Ép mở cửa ${WAVE.openYears} năm`}</span><span class="v"><button class="btn sm danger" disabled={!!forceWhy} onClick={() => send({ type: 'show_of_force', fleet: fleetId, target: tgt }, 'Phô trương hạm đội')}>Phô trương lực lượng</button></span></div>
        <div class="sub" style="margin-top:8px">Bán chiến hạm</div>
        <div class="kv"><span class="k">Bán cho · số tàu</span><span class="v"><select value={buy} onChange={(e) => setBuyer((e.target as HTMLSelectElement).value)}>{buyers.map((x) => <option key={x.id} value={x.id}>{x.nameVi} (cần {Math.floor(x.navy.target - x.navy.strength)})</option>)}</select> <select value={String(n)} onChange={(e) => setN(Number((e.target as HTMLSelectElement).value))}>{[1, 2, 3, 5, 10].map((v) => <option key={v} value={v}>{v}</option>)}</select></span></div>
        <div class="kv"><span class="k">{saleWhy ? <span class="dim">{saleWhy}</span> : `Giá ${compact(salePrice(st, n))}`}</span><span class="v"><button class="btn sm" disabled={!!saleWhy} onClick={() => send({ type: 'sell_ships', to: buy, n }, `Bán ${n} chiến hạm`)}>Bán</button></span></div>
      </>}
      <div class="note">Soái hạm tốn {WAVE.flagshipShips} lần giá một chiến hạm, đóng trong {WAVE.buildMonths / 12} năm; khi vào biên chế, hạm đội có soái hạm mạnh thêm {pct(WAVE.fleetBonus)} và nước được +{fmt(WAVE.prestige, 2)} uy tín mỗi tháng (tối đa {WAVE.maxFlagships} soái hạm). Phô trương lực lượng: hạm đội phải mạnh ít nhất {fmt(WAVE.forceRatio, 1)} lần toàn bộ hải quân nước mục tiêu (nước có bờ biển, tự quyết thị trường, không đang chiến tranh với ta). Nước đó phải mở thị trường (độ mở tối thiểu {pct(WAVE.openFloor)}) trong {WAVE.openYears} năm, như hạm đội Perry mở cửa Nhật Bản năm 1853–54; họ mất {WAVE.legitimacy} chính danh và quan hệ {WAVE.relations}, ta thêm {WAVE.infamy} tiếng xấu; mỗi {WAVE.restMonths / 12} năm một lần. Bán tàu: {pct(WAVE.salePrice)} giá một chiến hạm mỗi chiếc, cho nước có quan hệ không xấu, đang cần thêm tàu và đủ tiền.</div>
    </Sec>
  );
}
