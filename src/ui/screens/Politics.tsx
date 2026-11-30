// Politics window: Government (regime, ruler, legitimacy, reform in progress, clout structure), Interest groups
// (ledger of clout, approval and law preferences from the engine's IG_PREFS) and Laws (three domains; each law
// opens a detail window comparing every option's support with the current law, using the engine's reform rule).
import type { GameState, IG } from '../../engine/types';
import { IGS } from '../../engine/types';
import type { LawGroup } from '../../engine/data/dbTypes';
import { IG_PREFS, igApproval, reformSupport } from '../../engine/systems/politics';
import { Sec, Metric, Bar, Donut, Mdl, details, useWidth, Tip } from '../components/ui';
import { Icon } from '../components/icons';
import { lawUnlocked, LAW_TECH } from '../../engine/laws';
import { LAW_MODS } from '../../engine/lawsExtended';
import { IDEOLOGIES, type IGLeader } from '../../engine/systems/igLeaders';
import { coupRisk, partyName, revolutionRisk } from '../../engine/systems/government';
import { INSTITUTIONS, INSTITUTION_IDS, institutionCap, institutionCostShare, institutionLevel } from '../../engine/systems/institutions';
import { leaderTitle } from '../../engine/systems/politics';
import { heirOf } from '../../engine/systems/heirs';
import { PREROGATIVES, ROYAL, isMonarchy, prerogativeBlock, prerogatives } from '../../engine/systems/royal';
import { authorityFree } from '../../engine/systems/decrees';
import { TOOL_REQ, toolOk } from '../../engine/unlocks';
import { LOBBY, lobbyAngry } from '../../engine/systems/lobbies';
import { IG_STANCE, IG_TRAITS, IG_TRAIT_AT, activeTraits } from '../../engine/systems/igTraits';
import { AGITATOR_INVITE, MOVEMENTS, exiledAgitators, movementDemand, movementIdeologyVi, movementSupport } from '../../engine/systems/politicalMovements';
import { IG_VI, GROUP_VI, LAW_OPTIONS, techName, titleVi, lawVi, govVi, fmt, pct } from '../i18n/vi';
import { viewedId, canCommand, send, IG_COL, leaderName } from './common';
import { politicalOverview } from '../../engine/systems/politicalOverview';
import { REVOLUTION, revolutionRate } from '../../engine/systems/revolution';
import { CAUSE_VI, REVOLT, concessionCost, revoltChance, revoltsOf } from '../../engine/systems/revolts';
import { regionName } from './common';
import { PARLIAMENT, electoralSystemOf, governmentSeatShare, parliamentBites, parliamentLegitimacy, parliamentVote, partySeats, passChance, type ElectoralSystem, type UpperKind } from '../../engine/systems/parliament';
import { IG_IDEOLOGIES, STANCE_VI, leaderIdeology, stanceTable, type StanceLevel } from '../../engine/systems/igIdeologies';
import { AssetImg } from '../components/identity';
import { useContent, characterByName } from '../game/content';
import { Monogram } from './Country';
import { ui } from '../game/ui';

const mood = (a: number): [string, string] => (a >= 5 ? ['Hài lòng', 'up'] : a <= -5 ? ['Phẫn nộ', 'down'] : a < -1 ? ['Bất mãn', 'warn'] : ['Trung lập', 'flat']);
const LAW_COLS: [string, LawGroup[]][] = [['Cơ cấu quyền lực', ['governance', 'power', 'bureaucracy', 'internal_security', 'policing', 'army']], ['Kinh tế', ['economy', 'trade', 'taxation', 'labor', 'colonization']], ['Xã hội', ['church', 'press', 'education', 'citizenship', 'migration', 'welfare', 'health', 'women', 'children']]];
const LAW_ICON: Record<LawGroup, string> = { governance: 'legitimacy', power: 'politics', army: 'army', economy: 'economy', trade: 'market', labor: 'people', church: 'scroll', press: 'journal', education: 'literacy',
  taxation: 'economy', internal_security: 'radical', policing: 'army', bureaucracy: 'scroll', citizenship: 'people', migration: 'people', colonization: 'flag', welfare: 'people', health: 'people', women: 'people', children: 'literacy' };
/** LAW-EXT-01: what a law does while in force (engine table LAW_MODS), in plain Vietnamese. */
const EFFECT_VI: Record<string, [string, number, string]> = { tax: ['Hiệu quả thu thuế', 100, '%'], police: ['Kiềm chế cực đoan', 100, '%'], radicalism: ['Cực đoan', 100, ' điểm'], legitimacy: ['Chính danh', 1, ''], reform: ['Tốc độ cải cách', 100, ' điểm/tháng'], research: ['Tiếp thu công nghệ', 100, '%'], attraction: ['Thu hút nhập cư', 100, '%'], literacy: ['Tăng biết chữ', 100, '%'], birth: ['Tăng dân số', 1000, '‰/năm'], trade: ['Thương mại', 100, '%'], prestige: ['Uy tín', 1, '/tháng'] };
function LawEffects({ v }: { v: string }) {
  const m = LAW_MODS[v]; if (!m || !Object.keys(m).length) return null;
  return <div class="s">{Object.entries(m).map(([k, x]) => { const e = EFFECT_VI[k]; if (!e) return null; const val = x * e[1]; const good = k === 'radicalism' || (k === 'birth' && false) ? val < 0 : val > 0; return <span key={k} class={good ? 'pos' : 'neg'} style="margin-right:10px">{e[0]} {val > 0 ? '+' : '−'}{fmt(Math.abs(val), Math.abs(val) < 1 ? 2 : 1)}{e[2]}</span>; })}</div>;
}
const leaderTip = (L: IGLeader) => { const d = IDEOLOGIES[L.ideology]; const e = Object.entries(d?.stance ?? {}); return { title: `${L.name} — ${d?.vi ?? L.ideology}`, lines: [['Ủng hộ', e.filter((x) => x[1] > 0).map((x) => lawVi(x[0])).join(', ') || '—'], ['Phản đối', e.filter((x) => x[1] < 0).map((x) => lawVi(x[0])).join(', ') || '—'], ['Lãnh đạo từ', String(L.since)]] as [string, string][], note: 'Hệ tư tưởng của lãnh đạo thêm lập trường về luật cho cả nhóm; khi lãnh đạo thay, nhóm có thể đổi chiều.' }; };
const prefsOf = (g: IG) => Object.entries(IG_PREFS[g]).sort((a, b) => (b[1] ?? 0) - (a[1] ?? 0));

export function PoliticsScreen({ st, tab }: { st: GameState; tab: string }) {
  if (tab === 'igs') return <IGTab st={st} />;
  if (tab === 'laws') return <LawsTab st={st} />;
  if (tab === 'institutions') return <InstitutionsTab st={st} />;
  const id = viewedId(st); const c = st.countries[id]; const h = st.history[id] ?? [];
  const igs = [...IGS].sort((a, b) => c.igs[b].clout - c.igs[a].clout);
  const angry = igs.filter((g) => c.igs[g].approval <= -5);
  const year = (t: number) => Math.floor(t / 12) + 1836;
  return (
    <div class="pad">
      <div class="banner-top" style="--bc:#7a2c36">
        <Mdl icon="crown" size="lg" color="#ecd39a" />
        <div style="min-width:0"><h3>{govVi(c.govLabel)}</h3><div class="meta">{lawVi(c.laws.governance)} · {lawVi(c.laws.power)} · {lawVi(c.laws.army)}</div>{c.regimeChangedAt !== null && <div class="meta dim">Thay đổi chế độ gần nhất: {year(c.regimeChangedAt)}</div>}</div>
      </div>
      <OverviewSec st={st} c={c} />
      <RevolutionSec st={st} c={c} />
      <RevoltsSec st={st} c={c} />
      <div class="metrics">
        <Metric label="Chính danh" icon="legitimacy" value={fmt(c.legitimacy)} spark={h.map((x) => x.legitimacy)} tip={{ title: 'Chính danh', note: 'Thang 0–100. Giảm khi nhóm có ảnh hưởng bất mãn, khi thua trận hoặc vỡ nợ; thấp kéo dài làm tăng nguy cơ cách mạng.' }} />
        <Metric label="Dân cực đoan" icon="radical" value={pct(c.radicalism)} d={<span class="dim">tỷ lệ dân số</span>} />
        <Metric label="Nhóm phẫn nộ" icon="people" value={fmt(angry.length)} d={<span class="dim">{angry.length ? angry.map((g) => IG_VI[g]).join(', ') : 'không có'}</span>} />
      </div>
      <GovernmentSec st={st} c={c} />
      <MovementsSec st={st} c={c} />
      {isMonarchy(c) && <RoyalSec st={st} c={c} />}
      <LobbiesSec st={st} c={c} />
      <div class="cols c2">
        <Sec title="Nguyên thủ" icon="crown">
          <div class="kv"><span class="k">Chức danh</span><span class="v">{c.leader.titleVi ?? titleVi(leaderTitle(c))}</span></div>
          <div class="kv"><span class="k">Họ tên</span><span class="v">{leaderName(c.leader.name)}</span></div>
          <div class="kv"><span class="k">Nguồn gốc</span><span class="v">{c.leader.historical ? 'Nhân vật lịch sử' : 'Nhân vật mô phỏng'}</span></div>
          <div class="kv"><span class="k">Tại vị từ</span><span class="v num">{c.leader.since}</span></div>
          {(() => { const h = heirOf(st, c); return h ? <div class="kv"><span class="k">Người kế vị</span><span class="v">{h.name}{h.born ? <span class="dim"> · {st.date.y - h.born} tuổi</span> : null}</span></div> : null; })()}
          {c.leader.born && <div class="kv"><span class="k">Năm sinh · tuổi</span><span class="v num">{c.leader.born} · {st.date.y - c.leader.born}</span></div>}
          {c.leader.termEnds && <div class="kv"><span class="k">Hết nhiệm kỳ</span><span class="v num">{c.leader.termEnds.slice(0, 7)}</span></div>}
          <div class="kv"><span class="k">Người kế vị</span><span class="v">{c.heir ? `${c.heir.name}${c.heir.born ? ` (sinh ${c.heir.born})` : ''}` : '—'}</span></div>
        </Sec>
        <Sec title="Cải cách" icon="laws" go={() => ui.tab('politics', 'laws')}>
          {c.reform ? (
            <div>
              <div class="kv"><span class="k">{GROUP_VI[c.reform.group]}</span><span class="v">{lawVi(c.laws[c.reform.group])} → {lawVi(c.reform.value)}</span></div>
              <div style="margin:8px 0 4px"><Bar frac={c.reform.progress} /></div>
              <div class="s">Tiến độ {pct(c.reform.progress)} · bắt đầu {year(c.reform.startedTick)} · ủng hộ hiện tại {fmt(reformSupport(c, c.reform.group, c.reform.value), 2)}</div>
              <ReformVoteLine st={st} c={c} />
            </div>
          ) : <div class="empty sm">Không có cải cách nào đang tiến hành.</div>}
        </Sec>
      </div>
      <Sec title="Cơ cấu ảnh hưởng" icon="people" x="tỷ trọng ảnh hưởng (clout)" go={() => ui.tab('politics', 'igs')}>
        <Donut parts={igs.map((g) => ({ label: `${IG_VI[g]}${c.igs[g].approval <= -5 ? ' — phẫn nộ' : c.igs[g].approval >= 5 ? ' — hài lòng' : ''}`, v: c.igs[g].clout, c: IG_COL[g] }))} size={120} center={pct(c.igs[igs[0]].clout)} sub={IG_VI[igs[0]].toUpperCase()} />
      </Sec>
    </div>
  );
}

/** POL-03: the interest groups in government, parties and elections, and the risks to the regime. */
function GovernmentSec({ st, c }: { st: GameState; c: GameState['countries'][string] }) {
  const g = c.government; if (!g) return null;
  const votes = Object.entries(g.parliament?.votes ?? g.votes ?? {}).filter(([, v]) => v > 0.0005).sort((a, b) => b[1] - a[1]); // PARL-02: the vote that elected the chamber
  const rev = revolutionRisk(c), coupP = coupRisk(st, c);
  const yrs = (t: number) => `${Math.floor(t / 12) + 1836}`;
  return (
    <Sec title="Chính phủ" x={g.elections ? `bầu cử kế tiếp ${yrs(g.nextElection)}` : 'không có bầu cử'} icon="politics">
      <div class="kv"><span class="k">Nhóm cầm quyền</span><span class="v">{g.igs.map((ig) => IG_VI[ig]).join(', ')} <span class="dim">({pct(g.igs.reduce((s2, ig) => s2 + c.igs[ig].clout, 0))} ảnh hưởng)</span></span></div>
      {g.party && <div class="kv"><span class="k">Đảng lãnh đạo</span><span class="v">{partyName(st, c, g.party)}</span></div>}
      {votes.length > 0 && <div style="margin:6px 0"><div class="sub">Kết quả bầu cử {yrs(g.since)}</div>{votes.map(([p, v]) => <div class="gauge" key={p}><span>{partyName(st, c, p)}</span><Bar frac={v} /><b class="num">{pct(v)}</b></div>)}</div>}
      {g.parliament && <ParliamentBlock st={st} c={c} />}
      <div class="kv"><span class="k">Nguy cơ cách mạng</span><span class={`v num ${rev > 0.01 ? 'neg' : ''}`}>{rev > 0 ? `${fmt(rev * 100, 1)}%/tháng` : 'thấp'}</span></div>
      <div class="kv"><span class="k">Nguy cơ đảo chính</span><span class={`v num ${coupP > 0 ? 'neg' : ''}`}>{coupP > 0 ? `${fmt(coupP * 100, 1)}%/tháng` : 'thấp'}</span></div>
      <div class="note">Nhóm trong chính phủ hài lòng hơn (+1,5) và đẩy nhanh cải cách họ ủng hộ; nhóm đối lập kìm lại. {g.elections ? 'Bầu cử 4 năm một lần: phiếu theo ảnh hưởng và thái độ của từng nhóm; đảng của nhóm được tạo từ hệ tư tưởng lãnh đạo.' : 'Không có bầu cử: người cầm quyền dựa vào các nhóm mạnh nhất không chống đối.'} Quân đội bất mãn, mạnh mà bị gạt khỏi chính phủ có thể đảo chính.</div>
    </Sec>
  );
}

/** ROYAL-01: the monarch's prerogatives (rules in systems/royal.ts); the player invokes or ends them. */
function RoyalSec({ st, c }: { st: GameState; c: GameState['countries'][string] }) {
  const mine = canCommand(st, c.id); const on = prerogatives(c); const free = authorityFree(c);
  const date = (t: number) => `${(t % 12) + 1}/${1836 + Math.floor(t / 12)}`;
  return (
    <Sec title="Đặc quyền hoàng gia" x={`${on.length}/${ROYAL.maxActive} đang dùng`} icon="crown">
      {Object.entries(PREROGATIVES).map(([id, d]) => { const p = on.find((x) => x.id === id); const why = p ? null : prerogativeBlock(st, c, id, free); return (
        <div class="option" key={id}>
          <div class="oh"><span class="ot">{d.vi}</span><span class="tag flat">{d.cost} thẩm quyền{d.autocratic ? ' · chuyên chế' : ' · nghi lễ'}</span></div>
          <div class="sub" style="white-space:normal">{d.desc}</div>
          {p && <div class="kv"><span class="k">Hiệu lực đến</span><span class="v num">{date(p.until)}</span></div>}
          {mine && <div class="btns" style="margin-top:4px">{p
            ? <button class="btn sm danger" onClick={() => send({ type: 'end_prerogative', id }, `Kết thúc: ${d.vi}`)}>Kết thúc</button>
            : <><button class="btn sm" disabled={!!why} title={why ?? ''} onClick={() => send({ type: 'invoke_prerogative', id }, `Ban: ${d.vi}`)}>Ban</button>{why && <span class="dim" style="margin-left:6px">{why}</span>}</>}</div>}
        </div>); })}
      <div class="note">Đặc quyền của quân vương áp dụng toàn quốc, mỗi cái có lợi và có hại. Mỗi đặc quyền kéo dài tối đa {ROYAL.duration / 12} năm, sau đó phải nghỉ {ROYAL.cooldown / 12} năm. Đặc quyền "nghi lễ" mở cho mọi nước quân chủ, các đặc quyền còn lại cần chế độ chuyên chế. Tất cả hết hiệu lực khi đổi quân vương. AI không dùng.</div>
    </Sec>
  );
}

/** POL-04: political movements — support, activism, agitator, current demand; the player can answer or repress. */
function MovementsSec({ st, c }: { st: GameState; c: GameState['countries'][string] }) {
  const mine = canCommand(st, c.id);
  const ms = Object.entries(c.polMovements ?? {}).map(([id, m]) => ({ id, m, sup: movementSupport(st, c, id), dem: movementDemand(c, id) })).sort((a, b) => b.sup - a.sup);
  return (
    <Sec title="Phong trào chính trị" x={`${ms.length} phong trào`} icon="people">
      {ms.length ? ms.map(({ id, m, sup, dem }) => {
        const supp = m.suppressedUntil !== undefined && st.tick < m.suppressedUntil;
        return (
          <div class="option" key={id}>
            <div class="oh"><span class="ot">{MOVEMENTS[id].vi}</span><span class="tag flat">{movementIdeologyVi(id)}</span></div>
            <div class="gauge"><span>Ủng hộ</span><Bar frac={sup} /><b class="num">{pct(sup)}</b></div>
            <div class="gauge"><span>Mức hoạt động</span><Bar frac={m.activism} color="var(--neg)" /><b class="num">{pct(m.activism)}</b></div>
            <div class="kv"><span class="k">Đòi hỏi</span><span class="v">{dem ? `${GROUP_VI[dem[0]] ?? dem[0]}: ${lawVi(dem[1])}` : 'đã được đáp ứng'}</span></div>
            <div class="kv"><span class="k">Người cổ động</span><span class="v">{m.agitator ?? 'chưa có người dẫn dắt'}</span></div>
            {supp && <div class="s">Bị đàn áp tới năm {Math.floor(m.suppressedUntil! / 12) + 1836}.</div>}
            {mine && !m.invited && !toolOk(st, c, 'invite_agitator') && <div class="s">🔒 Mời người cổ động lưu vong: {TOOL_REQ.invite_agitator.vi}.</div>}
            {mine && !m.invited && toolOk(st, c, 'invite_agitator') && (() => { const ex = exiledAgitators(st, c, id); return ex.length ? <div class="kv"><span class="k">Mời người cổ động lưu vong</span><span class="v"><select value="" onChange={(e) => { const v = (e.target as HTMLSelectElement).value; if (v) void send({ type: 'invite_agitator', movement: id, name: v }, `Đã mời ${v}`); }}><option value="">— chọn ({AGITATOR_INVITE.authority} thẩm quyền) —</option>{ex.map((x) => <option key={x.name} value={x.name}>{x.name} ({st.countries[x.from]?.nameVi ?? x.from})</option>)}</select></span></div> : null; })()}
            {m.invited && <div class="s">Người cổ động được mời từ {st.countries[m.invited.from]?.nameVi ?? m.invited.from}: ủng hộ +{pct(AGITATOR_INVITE.support)}.</div>}
            {mine && dem && <div class="btns" style="margin-top:6px">
              <button class="btn sm" disabled={!!c.reform} onClick={() => send({ type: 'start_reform', group: dem[0], value: dem[1] }, `Bắt đầu cải cách: ${lawVi(dem[1])}`)}>Đáp ứng (mở cải cách)</button>
              <button class="btn sm danger" disabled={supp} onClick={() => send({ type: 'suppress_movement', id }, `Đàn áp: ${MOVEMENTS[id].vi}`)}>Đàn áp</button>
            </div>}
          </div>);
      }) : <div class="empty sm">Chưa có phong trào đáng kể.</div>}
      <div class="note">Phong trào hình thành quanh một hệ tư tưởng: ủng hộ theo ảnh hưởng của các nhóm lợi ích mang tư tưởng đó (nhiều hơn khi lãnh đạo nhóm theo tư tưởng ấy), theo tỉ lệ biết chữ và độ chín của ý tưởng. Khi đòi hỏi chưa được đáp ứng, mức hoạt động tăng dần, đẩy nhanh cải cách họ đòi nhưng làm tăng cấp tiến. Đàn áp hạ mức hoạt động trong 5 năm, đổi lại mất chính danh và tăng cấp tiến. Trong chế độ Lịch sử, phong trào chỉ gây sức ép lên quốc gia của người chơi.</div>
    </Sec>
  );
}

/** LOBBY-01: political lobbies for or against foreign countries. */
function LobbiesSec({ st, c }: { st: GameState; c: GameState['countries'][string] }) {
  const ls = c.lobbies ?? [];
  return (
    <Sec title="Nhóm hành lang chính trị" x={`${ls.length} nhóm`} icon="diplomacy">
      {ls.length ? ls.map((l) => { const angry = lobbyAngry(st, c, l); return (
        <div class="kv" key={l.target + l.pro}><span class="k">{l.pro ? 'Thân' : 'Chống'} {st.countries[l.target]?.nameVi ?? l.target}<div class="sub">{l.igs.map((g) => IG_VI[g]).join(', ')}</div></span>
          <span class={`v ${angry ? 'neg' : ''}`}>{angry ? 'Bất mãn: chính sách đi ngược' : l.pro ? 'Kéo quan hệ lên' : 'Kéo quan hệ xuống'}</span></div>); }) : <div class="empty sm">Chưa có nhóm hành lang.</div>}
      <div class="note">Nhóm hành lang hình thành mỗi năm theo quan hệ, đồng minh và đối thủ (tối đa {LOBBY.max}). Mỗi tháng chúng kéo quan hệ theo hướng mình muốn; nếu chính phủ gây chiến với nước được ủng hộ, hoặc liên minh hay thân thiện với nước bị chống, các nhóm lợi ích đứng sau mất {LOBBY.angry} thái độ. Trong chế độ Lịch sử, chỉ tác động lên quốc gia của người chơi.</div>
    </Sec>
  );
}

/** INST-01: institutions — investment levels capped by the law in force, their monthly cost and effects. */
function InstitutionsTab({ st }: { st: GameState }) {
  const id = viewedId(st); const c = st.countries[id]; const mine = canCommand(st, id); const inc = Math.max(0, c.income);
  return (
    <div class="pad">
      <Sec title="Giáo dục & y tế" icon="literacy">
        <div class="kv"><span class="k">Giáo dục</span><span class="v">{pct(c.budget.education)} thu nhập · luật: {lawVi(c.laws.education)}</span></div>
        <div class="kv"><span class="k">Y tế</span><span class="v">{pct(c.budget.health)} thu nhập · luật: {lawVi(c.laws.health)}</span></div>
        <div class="note">Điều chỉnh mức chi trong Kinh tế › Ngân sách.</div>
      </Sec>
      {INSTITUTION_IDS.map((k) => { const d = INSTITUTIONS[k]; const cap = institutionCap(c, k); const lv = institutionLevel(c, k); return (
        <Sec key={k} title={d.vi} x={`mức ${lv}/${cap}`} icon="politics">
          <div class="s">{d.desc} Chi phí mỗi mức: {fmt(d.cost * 100, 1)}% thu nhập (¤{fmt(inc * d.cost, 0)}/tháng). Mức tối đa theo luật {GROUP_VI[d.law as LawGroup] ?? d.law}: <b>{lawVi((c.laws as Record<string, string>)[d.law])}</b>.</div>
          <div class="gauge"><span>Đầu tư</span><Bar frac={cap ? lv / 5 : 0} /><b class="num">{lv}</b></div>
          {mine && <div class="btns" style="margin-top:4px">
            <button class="btn sm" disabled={lv <= 0} onClick={() => send({ type: 'set_institution', institution: k, level: lv - 1 }, `${d.vi}: mức ${lv - 1}`)}>−</button>
            <button class="btn sm" disabled={lv >= cap} onClick={() => send({ type: 'set_institution', institution: k, level: lv + 1 }, `${d.vi}: mức ${lv + 1}`)}>+</button>
            {cap === 0 && <span class="dim">Cần đổi luật để mở thể chế này.</span>}
          </div>}
        </Sec>); })}
      <div class="note">Tổng chi thể chế: {pct(institutionCostShare(c))} thu nhập mỗi tháng.</div>
    </div>
  );
}

function IGTab({ st }: { st: GameState }) {
  const id = viewedId(st); const c = st.countries[id]; const mine = canCommand(st, id); const [ref, w] = useWidth<HTMLDivElement>();
  const igs = [...IGS].sort((a, b) => c.igs[b].clout - c.igs[a].clout); const wide = w >= 560;
  return (
    <div class="pad" ref={ref}>
      <table class="dt">
        <thead><tr><th>Nhóm lợi ích</th><th>Ảnh hưởng</th><th class="r">Thái độ</th>{wide && <th>Ủng hộ</th>}{wide && <th>Phản đối</th>}</tr></thead>
        <tbody>{igs.map((g) => { const ig = c.igs[g]; const [m, cls] = mood(ig.approval); const p = prefsOf(g); const pro = p.filter((x) => (x[1] ?? 0) > 0).slice(0, 3).map((x) => lawVi(x[0])).join(', ') || '—'; const con = p.filter((x) => (x[1] ?? 0) < 0).slice(-3).map((x) => lawVi(x[0])).join(', ') || '—'; return (
          <tr key={g} style="cursor:default">
            <td><span class="cell-ic"><span class="sw" style={`background:${IG_COL[g]}`} /><span><div class="nm">{IG_VI[g]}</div>{c.igLeaders?.[g] && <div class="sub"><Tip c={leaderTip(c.igLeaders[g]!)}><span>Lãnh đạo: {c.igLeaders[g]!.name}{c.igLeaders[g]!.historical ? ' (lịch sử)' : ''} · <b>{IDEOLOGIES[c.igLeaders[g]!.ideology]?.vi}</b></span></Tip></div>}{!wide && <div class="sub" style="white-space:normal">+ {pro} · − {con}</div>}</span></span></td>
            <td style="min-width:92px"><div class="bal"><span class="bar" style="width:52px"><i style={`width:${ig.clout * 100}%;background:${IG_COL[g]}`} /></span><span class="num">{pct(ig.clout)}</span></div></td>
            <td class="r"><span class={`tag ${cls}`}>{m}</span><div class="sub num">{ig.approval >= 0 ? '+' : '−'}{fmt(Math.abs(ig.approval), 1)}</div></td>
            {wide && <td class="muted" style="white-space:normal;font-size:13px">{pro}</td>}
            {wide && <td class="muted" style="white-space:normal;font-size:13px">{con}</td>}
          </tr>); })}</tbody>
      </table>
      <div class="note">Ảnh hưởng phụ thuộc cơ cấu dân cư và luật quyền lực; thái độ (−10…+10) tính theo luật hiện hành và mức sống. Ủng hộ/phản đối là sở thích luật của nhóm trong mô phỏng.</div>
      <IdeologiesSec c={c} igs={igs} />
      <Sec title="Đặc điểm và chính sách với các nhóm" x={`${Object.keys(c.igStance ?? {}).length}/${IG_STANCE.max} nhóm được tác động`} icon="people">
        {igs.map((g) => { const a = c.igs[g].approval; const on = new Set(activeTraits(g, a).map((t) => t.id)); const s = c.igStance?.[g]; return (
          <div class="option" key={g}>
            <div class="oh"><span class="ot"><span class="sw" style={`background:${IG_COL[g]};margin-right:6px`} />{IG_VI[g]}</span>{s && <span class={`tag ${s === 'bolster' ? 'up' : 'down'}`}>{s === 'bolster' ? 'Đang nâng đỡ' : 'Đang đàn áp'}</span>}</div>
            <div class="movers">{IG_TRAITS[g].map((t) => <span key={t.id} class={on.has(t.id) ? (t.when === 'angry' ? 'neg' : 'pos') : 'muted'} title={traitText(t)}>{t.vi} <span class="dim">({t.when === 'angry' ? `≤ ${IG_TRAIT_AT.angry}` : `≥ ${IG_TRAIT_AT[t.when]}`}: {traitText(t)})</span></span>)}</div>
            {mine && <div class="btns" style="margin-top:6px">
              <button class={`btn sm${s === 'bolster' ? ' on' : ''}`} onClick={() => send({ type: 'ig_stance', ig: g, stance: s === 'bolster' ? null : 'bolster' }, s === 'bolster' ? 'Thôi nâng đỡ' : `Nâng đỡ: ${IG_VI[g]}`)}>{s === 'bolster' ? 'Thôi nâng đỡ' : 'Nâng đỡ'}</button>
              <button class={`btn sm danger${s === 'suppress' ? ' on' : ''}`} onClick={() => send({ type: 'ig_stance', ig: g, stance: s === 'suppress' ? null : 'suppress' }, s === 'suppress' ? 'Thôi đàn áp' : `Đàn áp: ${IG_VI[g]}`)}>{s === 'suppress' ? 'Thôi đàn áp' : 'Đàn áp'}</button>
            </div>}
          </div>); })}
        <div class="note">Mỗi nhóm có 3 đặc điểm: hai đặc điểm tốt bật khi thái độ ≥ {IG_TRAIT_AT.loyal} và ≥ {IG_TRAIT_AT.devoted}, một đặc điểm xấu bật khi thái độ ≤ {IG_TRAIT_AT.angry} (nhóm có ảnh hưởng dưới 2% không tính). Nâng đỡ tăng ảnh hưởng ×{IG_STANCE.bolster.clout} và thái độ +{IG_STANCE.bolster.approval}; đàn áp giảm ảnh hưởng ×{IG_STANCE.suppress.clout} và thái độ {IG_STANCE.suppress.approval}. Mỗi nhóm bị tác động tốn {IG_STANCE.legitimacyCost} chính danh; tối đa {IG_STANCE.max} nhóm. Trong chế độ Lịch sử, đặc điểm chỉ tác động lên quốc gia của người chơi.</div>
      </Sec>
    </div>
  );
}
const MOD_VI: Record<string, string> = { tax: 'thu thuế', construction: 'xây dựng', research: 'tiếp thu công nghệ', innovation: 'đổi mới', trade: 'thương mại', army: 'chất lượng quân', police: 'cảnh sát', reform: 'tiến độ cải cách', radicalism: 'cấp tiến', legitimacy: 'chính danh', literacy: 'tăng biết chữ', birth: 'tỉ lệ sinh' };
function traitText(t: { mods: Record<string, number> }): string {
  return Object.entries(t.mods).map(([k, v]) => `${MOD_VI[k] ?? k} ${v >= 0 ? '+' : '−'}${k === 'legitimacy' ? fmt(Math.abs(v)) : k === 'birth' ? `${fmt(Math.abs(v) * 1000, 1)}‰` : `${fmt(Math.abs(v) * 100)}%`}`).join(', ');
}

function LawsTab({ st }: { st: GameState }) {
  const id = viewedId(st); const c = st.countries[id]; const mine = canCommand(st, id); const sel = details.use()?.key;
  const open = (g: LawGroup) => details.toggle({ key: `law:${g}`, title: GROUP_VI[g], ctx: `hiện hành: ${lawVi(c.laws[g])}`, body: () => <LawDetail st={st} id={id} g={g} /> });
  return (
    <div class="pad">
      {c.reform && <div class="banner"><Icon name="laws" /><div class="grow"><b>Đang cải cách {GROUP_VI[c.reform.group].toLowerCase()} → {lawVi(c.reform.value)}</b><Bar frac={c.reform.progress} /></div><span class="num">{pct(c.reform.progress)}</span></div>}
      {c.reform && <ReformVoteLine st={st} c={c} />}
      <div class="lawgrid">
        {LAW_COLS.map(([title, groups]) => (
          <div key={title} class="lawcol">
            <h4 class="sec-t">{title}</h4>
            {groups.map((g) => {
              const supporters = IGS.filter((ig) => (IG_PREFS[ig][c.laws[g]] ?? 0) > 0).length, opponents = IGS.filter((ig) => (IG_PREFS[ig][c.laws[g]] ?? 0) < 0).length;
              return (
                <button key={g} class={`lawcell${sel === `law:${g}` ? ' on' : ''}${c.reform?.group === g ? ' reform' : ''}`} onClick={() => open(g)}>
                  <Mdl icon={LAW_ICON[g]} />
                  <span class="txt"><span class="k">{GROUP_VI[g]}</span><span class="v">{lawVi(c.laws[g])}</span><span class="m">{supporters} nhóm ủng hộ · {opponents} phản đối</span></span>
                </button>
              );
            })}
          </div>
        ))}
      </div>
      {!mine && <div class="note">Chỉ xem: bạn không điều khiển quốc gia này.</div>}
    </div>
  );
}

function LawDetail({ st, id, g }: { st: GameState; id: string; g: LawGroup }) {
  const c = st.countries[id]; const mine = canCommand(st, id); const cur = c.laws[g];
  const opts = (LAW_OPTIONS[g] ?? []).includes(cur) ? LAW_OPTIONS[g] : [cur, ...(LAW_OPTIONS[g] ?? [])];
  return (
    <div>
      <div class="note" style="margin-top:0">Mức ủng hộ = tổng (ảnh hưởng × thay đổi thái độ) của các nhóm lợi ích nếu luật được đổi — cùng công thức mô phỏng dùng để tính tiến độ cải cách.</div>
      {opts.map((v) => {
        const isCur = v === cur; const sup = isCur ? 0 : reformSupport(c, g, v);
        const next = { ...c.laws, [g]: v }; const movers = isCur ? [] : IGS.map((ig) => [ig, c.igs[ig].clout * (igApproval(c, ig, next) - igApproval(c, ig))] as const).filter((x) => Math.abs(x[1]) > 0.004).sort((a, b) => b[1] - a[1]);
        return (
          <div class={`option${isCur ? ' cur' : ''}`} key={v}>
            <div class="oh"><span class="ot">{lawVi(v)}</span>{isCur ? <span class="tag flat">Hiện hành</span> : <span class={`num ${sup > 0 ? 'pos' : sup < 0 ? 'neg' : 'muted'}`} style="font-weight:600">{sup >= 0 ? '+' : '−'}{fmt(Math.abs(sup), 2)}</span>}</div>
            {!isCur && (movers.length ? <div class="movers">{movers.map(([ig, d]) => <span key={ig} class={d > 0 ? 'pos' : 'neg'}><i class="sw" style={`background:${IG_COL[ig]}`} />{IG_VI[ig]} {d > 0 ? '+' : '−'}{fmt(Math.abs(d), 2)}</span>)}</div> : <div class="s">Không nhóm nào thay đổi thái độ.</div>)}
            <LawEffects v={v} />
            {!isCur && parliamentBites(st, c) && <VoteForecast c={c} g={g} v={v} />}
            {!isCur && !lawUnlocked(c, v) && <div class="s">Cần công nghệ: {techName(LAW_TECH[v])}</div>}
            {!isCur && mine && <div style="margin-top:6px"><button class="btn sm" disabled={!!c.reform || !lawUnlocked(c, v)} onClick={() => { void send({ type: 'start_reform', group: g, value: v }, `Bắt đầu cải cách: ${lawVi(v)}`).then((ok) => { if (ok) details.close(); }); }}>Bắt đầu cải cách</button></div>}
          </div>
        );
      })}
      {c.reform && mine && <div class="note">Đang có một cải cách khác; mỗi lần chỉ tiến hành một cải cách.</div>}
    </div>
  );
}
/** PARL-01: party colours and their left-to-right order in the chamber. */
const PARTY_ORDER = ['communist', 'social_democrat', 'radical', 'liberal', 'agrarian', 'religious', 'conservative', 'nationalist', 'fascist'];
const PARTY_COL: Record<string, string> = { communist: '#b3202a', social_democrat: '#d9534f', radical: '#e88a3c', liberal: '#e6c440', agrarian: '#6aa84f', religious: '#8e6bb8', conservative: '#3d6fb6', nationalist: '#7a4a2a', fascist: '#3a3a3a' };
const partyRank = (p: string) => { const i = PARTY_ORDER.indexOf(p); return i < 0 ? PARTY_ORDER.length : i; };

/** Seats of a chamber drawn as a half circle, parties from left to right. */
function Hemicycle({ parts, total }: { parts: { color: string; seats: number; label: string }[]; total: number }) {
  const rows = Math.max(3, Math.min(10, Math.round(Math.sqrt(total / 4))));
  const R = 100, r0 = 42, step = (R - r0) / Math.max(1, rows - 1);
  const radii = Array.from({ length: rows }, (_, i) => r0 + i * step); const sumR = radii.reduce((a, b) => a + b, 0);
  const pos: [number, number, number][] = []; let left = total;
  radii.forEach((rad, i) => {
    const n = i === rows - 1 ? left : Math.max(1, Math.round((total * rad) / sumR)); left -= n;
    for (let k = 0; k < n; k++) { const a = Math.PI * (n === 1 ? 0.5 : k / (n - 1)); pos.push([Math.PI - a, 110 + rad * Math.cos(Math.PI - a), 108 - rad * Math.sin(Math.PI - a)]); }
  });
  pos.sort((a, b) => b[0] - a[0]);
  const dot = Math.max(1.6, Math.min(5, (step * 0.42)));
  const colours: string[] = []; for (const p of parts) for (let k = 0; k < p.seats; k++) colours.push(p.color);
  return (
    <svg viewBox="0 0 220 114" style="width:100%;max-width:340px;display:block;margin:4px auto" role="img" aria-label={parts.map((p) => `${p.label} ${p.seats}`).join(', ')}>
      {pos.map(([, x, y], i) => <circle key={i} cx={x.toFixed(1)} cy={y.toFixed(1)} r={dot} fill={colours[i] ?? 'var(--line)'} />)}
      <text x="110" y="104" text-anchor="middle" style="font-size:15px;font-weight:700;fill:var(--text)">{total}</text>
    </svg>
  );
}

const SYSTEM_VI: Record<ElectoralSystem, string> = { fptp: 'Đa số tương đối (khu vực một hay nhiều ghế)', two_round: 'Đa số hai vòng', sntv: 'Phiếu đơn không chuyển nhượng', pr: 'Đại diện tỷ lệ (theo danh sách)', indirect: 'Gián tiếp qua cử tri đoàn', mixed: 'Hỗn hợp đa số và tỷ lệ', preferential: 'Phiếu ưu tiên (xếp hạng)', curial: 'Theo đẳng cấp / tài sản', single_party: 'Đại hội một đảng' };
const SYSTEM_NOTE: Record<ElectoralSystem, string> = { fptp: 'đảng lớn được thưởng ít ghế (ghế ∝ phiếu^1,2, hiệu chỉnh theo Anh 1835/1841)', two_round: 'ghế ∝ phiếu^1,2; đảng Xã hội bị các đảng khác liên kết chống ở vòng hai (phiếu ×0,7; hiệu chỉnh theo Đức 1871/1912)', sntv: 'gần tỷ lệ (ghế ∝ phiếu^1,1)', pr: 'gần tỷ lệ (khu vực nhỏ: ghế ∝ phiếu^1,1)', indirect: 'cử tri đoàn khuếch đại phe đa số (ghế ∝ phiếu^1,5)', mixed: 'ghế ∝ phiếu^1,2', preferential: 'ghế ∝ phiếu^1,3', curial: 'phiếu của địa chủ, nhà công nghiệp, giáo sĩ nặng hơn', single_party: 'mọi ghế thuộc các nhóm cầm quyền; không biểu quyết' };
const UPPER_VI: Record<UpperKind, string> = { hereditary: 'Thượng viện quý tộc cha truyền con nối', appointed: 'Thượng viện do chính phủ bổ nhiệm', indirect: 'Thượng viện do các hội đồng địa phương bầu', elected: 'Thượng viện dân cử (ưu tiên nông thôn)', mixed: 'Thượng viện hỗn hợp (quý tộc, bổ nhiệm và bầu)' };

/** PARL-01: the parliament elected at the last election, the government's seats and (player) the reshuffle. */
function ParliamentBlock({ st, c }: { st: GameState; c: GameState['countries'][string] }) {
  const g = c.government!; const p = g.parliament!; const mine = canCommand(st, c.id);
  const seats = partySeats(st, c).sort((a, b) => partyRank(a.party) - partyRank(b.party));
  const share = governmentSeatShare(c); const bites = parliamentBites(st, c); const leg = parliamentLegitimacy(st, c);
  const wait = g.reshuffledAt !== undefined ? PARLIAMENT.reshuffleMonths - (st.tick - g.reshuffledAt) : 0;
  const sys = p.system ?? 'pr'; const es = electoralSystemOf(st, c);
  const sw = (col: string) => <i class="sw" style={`display:inline-block;vertical-align:middle;margin-right:4px;background:${col}`} />;
  return (
    <div style="margin:8px 0">
      <div class="sub">{sys === 'single_party' ? 'Quốc hội' : 'Hạ viện'} · bầu năm {Math.floor(p.electedAt / 12) + 1836} · {p.total} ghế</div>
      <div class="kv"><span class="k">Cách bầu</span><span class="v">{SYSTEM_VI[sys]}</span></div>
      {p.franchise === 'curial' && <div class="kv"><span class="k">Quyền bầu cử</span><span class="v">theo đẳng cấp / tài sản (phiếu địa chủ, nhà công nghiệp nặng hơn)</span></div>}
      <div class="s">{SYSTEM_NOTE[sys]}{es.note ? (es.verified ? ' · theo bảng lịch sử, có nguồn (CG-154)' : ' · theo bảng lịch sử, chưa kiểm nguồn') : ' · suy từ luật và chính thể'}</div>
      <Hemicycle total={p.total} parts={seats.map((x) => ({ color: PARTY_COL[x.party] ?? '#888', seats: x.seats, label: x.name }))} />
      {seats.map((x) => <div class="kv" key={x.party}><span class="k">{sw(PARTY_COL[x.party] ?? '#888')}{x.name}{x.inGov ? ' · trong chính phủ' : ''}</span><span class="v num">{x.seats} ghế</span></div>)}
      <div class="kv"><span class="k">Ghế của chính phủ</span><span class={`v num ${share > 0.5 ? 'pos' : 'neg'}`}>{Math.round(share * p.total)}/{p.total} · {share > 0.5 ? 'đa số' : 'thiểu số'}{bites ? ` · chính danh ${leg >= 0 ? '+' : '−'}${fmt(Math.abs(leg), 1)}` : ''}</span></div>
      {p.upper && <div style="margin-top:8px">
        <div class="sub">{UPPER_VI[p.upper.kind]} · {p.upper.total} ghế</div>
        <Hemicycle total={p.upper.total} parts={IGS.filter((ig) => (p.upper!.seats[ig] ?? 0) > 0).map((ig) => ({ color: IG_COL[ig], seats: p.upper!.seats[ig]!, label: IG_VI[ig] }))} />
        <div class="movers">{IGS.filter((ig) => (p.upper!.seats[ig] ?? 0) > 0).map((ig) => <span key={ig} style="margin-right:12px;white-space:nowrap">{sw(IG_COL[ig])}{IG_VI[ig]} {p.upper!.seats[ig]}</span>)}</div>
      </div>}
      {mine && <div style="margin-top:6px"><div class="sub">Thành phần nội các{wait > 0 ? ` · đổi lại sau ${wait} tháng` : ''}</div>
        <div class="movers">{IGS.filter((ig) => c.igs[ig].clout > 0.02 || g.igs.includes(ig)).map((ig) => { const inG = g.igs.includes(ig); return (
          <button key={ig} class={`btn sm${inG ? ' on' : ''}`} disabled={wait > 0 || (inG && g.igs.length <= 1)} title={`${IG_VI[ig]}: ${p.seats[ig] ?? 0} ghế`} onClick={() => send({ type: 'government_ig', ig, add: !inG }, `${inG ? 'Loại khỏi' : 'Mời vào'} chính phủ: ${IG_VI[ig]}`)}>{inG ? '✓ ' : '+ '}{IG_VI[ig]} <span class="dim">{p.seats[ig] ?? 0}</span></button>); })}</div></div>}
      <div class="note">{bites ? `Khi cải cách đạt 100 %, dự luật được đọc ở nghị viện: nhóm được lợi bỏ phiếu thuận, nhóm bị thiệt chống; nhóm không bị ảnh hưởng theo chính phủ nếu ở trong nội các, nếu không thì bỏ phiếu trắng. Cần đa số ở hạ viện${p.upper ? ' và thượng viện' : ''}. Bị chống vẫn có cơ hội nhỏ (hạ viện ${pct(PARLIAMENT.lowerUpset)}${p.upper ? `, thượng viện nhượng bộ ${pct(PARLIAMENT.upperYield)}` : ''} × tỷ lệ phiếu thuận ÷ ½ × số lần đọc); bị bác thì quay lại tranh luận (${pct(PARLIAMENT.recommit)}), bị bác ${PARLIAMENT.maxVotes} lần thì thất bại; cải cách được kéo dài tối đa ${PARLIAMENT.deadlineMonths / 12} năm.` : sys === 'single_party' ? 'Quốc hội một đảng không biểu quyết thật: luật do đảng cầm quyền quyết.' : 'Nước AI ở chế độ Lịch sử theo mốc luật đã hiệu chỉnh; nghị viện chỉ hiển thị, không biểu quyết.'} Số ghế hạ viện theo luật căn bậc ba của dân số (Taagepera 1972).</div>
    </div>
  );
}

/** PARL-01: today's forecast of the vote on a law (both houses) and the chance it passes at the next reading. */
function VoteForecast({ c, g, v, readings = 0 }: { c: GameState['countries'][string]; g: LawGroup; v: string; readings?: number }) {
  const t = parliamentVote(c, g, v); if (!t) return null;
  const ch = passChance(t, readings);
  return (
    <div class="s">
      Hạ viện: <span class="pos">{t.yes} thuận</span> · <span class="neg">{t.no} chống</span> · {t.abstain} trắng
      {t.upper && <> · Thượng viện: <span class="pos">{t.upper.yes}</span>/<span class="neg">{t.upper.no}</span>/{t.upper.abstain}</>}
      {' → '}<b class={t.passes ? 'pos' : 'neg'}>{t.passes ? 'thông qua' : `bị chống, cơ hội lần đọc này ${ch < 0.001 ? '< 0,1' : fmt(ch * 100, 1)} %`}</b>
    </div>
  );
}

/** PARL-01: the reform in progress — forecast of its final vote and the last vote held. */
function ReformVoteLine({ st, c }: { st: GameState; c: GameState['countries'][string] }) {
  const r = c.reform; if (!r || !parliamentBites(st, c)) return null;
  const lv = r.lastVote;
  return (
    <div>
      <VoteForecast c={c} g={r.group} v={r.value} readings={r.votes ?? 0} />
      {lv && <div class="s">Lần đọc trước ({Math.floor(lv.tick / 12) + 1836}): hạ viện {lv.yes}/{lv.no}/{lv.abstain} {lv.passed ? 'thông qua' : 'bác'}{lv.upper ? `; thượng viện ${lv.upper.yes}/${lv.upper.no}/${lv.upper.abstain} ${lv.upper.passed ? 'thông qua' : 'bác'}` : ''} · đã bị bác {r.votes ?? 0}/{PARLIAMENT.maxVotes} lần</div>}
    </div>
  );
}

/** PARL-01b: interest-group ideologies (V3 layout): three per group plus the leader's; tap one for its stances. */
function IdeologiesSec({ c, igs }: { c: GameState['countries'][string]; igs: IG[] }) {
  const open = (key: string, title: string, ctx: string, stance: Record<string, number>) => details.toggle({ key, title, ctx, body: () => <StanceWindow stance={stance} /> });
  return (
    <Sec title="Hệ tư tưởng" x="chạm một tư tưởng để xem thái độ với từng luật" icon="people">
      {igs.map((g) => { const L = leaderIdeology(c, g); return (
        <div class="kv" key={g} style="align-items:flex-start">
          <span class="k"><span class="sw" style={`display:inline-block;vertical-align:middle;margin-right:6px;background:${IG_COL[g]}`} />{IG_VI[g]}</span>
          <span class="v"><span class="movers" style="justify-content:flex-end">
            {IG_IDEOLOGIES[g].map((d) => <button key={d.id} class="btn sm" onClick={() => open(`ideo:${d.id}`, d.vi, `tư tưởng của ${IG_VI[g].toLowerCase()}`, d.stance)}>{d.vi}</button>)}
            {L && <button class="btn sm on" onClick={() => open(`ideo:${g}:${L.id}`, L.vi, `tư tưởng của lãnh đạo ${c.igLeaders?.[g]?.name ?? ''}`, L.stance)}>★ {L.vi}</button>}
          </span></span>
        </div>); })}
      <div class="note">Như Victoria 3: mỗi tư tưởng có thái độ với từng luật (rất ủng hộ, ủng hộ, trung lập, phản đối, rất phản đối). Thái độ của nhóm với một luật là tổng các tư tưởng của nhóm cộng tư tưởng của lãnh đạo (★); đó cũng là cách nhóm bỏ phiếu ở nghị viện.</div>
    </Sec>
  );
}
const STANCE_CLS: Record<StanceLevel, string> = { strongly_endorse: 'pos', endorse: 'pos', neutral: 'muted', oppose: 'neg', strongly_oppose: 'neg' };
function StanceWindow({ stance }: { stance: Record<string, number> }) {
  const rows = stanceTable(stance);
  return (
    <div>
      {rows.map((r) => (
        <div key={r.group} style="margin-bottom:8px">
          <div class="sub">Thái độ với {GROUP_VI[r.group].toLowerCase()}</div>
          {(['strongly_endorse', 'endorse', 'neutral', 'oppose', 'strongly_oppose'] as StanceLevel[]).filter((l) => r.levels[l]?.length).map((l) => (
            <div class="s" key={l}><b class={STANCE_CLS[l]}>{STANCE_VI[l]}</b> {r.levels[l]!.map((x) => lawVi(x)).join(', ')}</div>
          ))}
        </div>
      ))}
    </div>
  );
}

export const POLITICS_TABS: [string, string][] = [['gov', 'Chính phủ'], ['igs', 'Nhóm lợi ích'], ['laws', 'Luật pháp'], ['institutions', 'Thể chế']];

/** POL-OVERVIEW-01: one-page overview — head of state, loyalists and radicals, groups, movements, lobbies, election. */
function OverviewSec({ st, c }: { st: GameState; c: GameState['countries'][string] }) {
  useContent();
  const o = politicalOverview(st, c); const ruler = characterByName(c.id, c.leader.name);
  const gov = c.government; const top = o.movements.slice(0, 3);
  return (
    <Sec title="Tổng quan chính trị" icon="politics">
      <div class="pol-ov" data-testid="pol-overview">
        <button class="ruler" disabled={!ruler} aria-label={`Nguyên thủ: ${leaderName(c.leader.name)}`}>
          <AssetImg id={ruler?.portrait} cls="portrait" fallback={<Monogram name={c.leader.name} />} />
          <span class="rt"><span class="lbl">{c.leader.titleVi ?? titleVi(leaderTitle(c))}</span><b>{leaderName(c.leader.name)}</b><span class="s">từ {c.leader.since}{c.leader.historical ? '' : ' · nhân vật mô phỏng'}</span></span>
        </button>
        <div class="pol-split">
          <div class="sub">Trung thành · trung lập · cực đoan <span class="dim">(ước tính theo thái độ các nhóm)</span></div>
          <div class="stack" role="img" aria-label={`Trung thành ${pct(o.loyalists)}, cực đoan ${pct(o.radicals)}`}>
            <i style={`width:${o.loyalists * 100}%;background:#6fae6a`} /><i style={`width:${o.neutral * 100}%;background:#6c6a63`} /><i style={`width:${o.radicals * 100}%;background:#b5443e`} />
          </div>
          <div class="s"><span class="pos">Trung thành {pct(o.loyalists)}</span> · Trung lập {pct(o.neutral)} · <span class="neg">Cực đoan {pct(o.radicals)}</span></div>
        </div>
        <div class="pol-igs">
          {o.groups.map((g) => { const [m, k] = mood(g.approval); return (
            <button key={g.ig} class="pol-ig" onClick={() => ui.tab('politics', 'igs')} title={`${IG_VI[g.ig]}: ảnh hưởng ${pct(g.clout)}, ${m.toLowerCase()}`}>
              <span class="n">{IG_VI[g.ig]}{g.inGovernment ? ' ★' : ''}</span>
              <span class="bar"><i style={`width:${Math.min(100, g.clout * 250)}%;background:${IG_COL[g.ig]}`} /></span>
              <span class={`tag ${k}`}>{m}</span>
            </button>); })}
        </div>
        <div class="kv"><span class="k">Phong trào mạnh nhất</span><span class="v">{top.length ? top.map((m) => `${MOVEMENTS[m.id].vi} ${pct(m.support)}${m.suppressed ? ' (bị đàn áp)' : ''}`).join(' · ') : 'không có'}</span></div>
        <div class="kv"><span class="k">Hành lang bất mãn</span><span class={`v num ${o.angryLobbies ? 'neg' : ''}`}>{o.angryLobbies} / {(c.lobbies ?? []).length}</span></div>
        <div class="kv"><span class="k">Bầu cử kế tiếp</span><span class="v num">{o.electionIn === null ? 'không có bầu cử' : `${Math.floor(o.electionIn / 12)} năm ${o.electionIn % 12} tháng${gov?.party ? ` · đảng cầm quyền ${partyName(st, c, gov.party)}` : ''}`}</span></div>
      </div>
    </Sec>
  );
}

/** REVOLT-01: uprisings under way in our states and the states closest to rising; concessions or repression. */
function RevoltsSec({ st, c }: { st: GameState; c: GameState['countries'][string] }) {
  const mine = canCommand(st, c.id); const vs = revoltsOf(st, c.id);
  const risk = st.regions.filter((r) => r.owner === c.id && !vs.some((v) => v.region === r.id)).map((r) => ({ r, p: revoltChance(r) })).filter((x) => x.p > 0).sort((a, b) => b.p - a.p).slice(0, 3);
  if (!vs.length && !risk.length) return null;
  const cost = concessionCost(c);
  return (
    <Sec title="Nổi loạn" x={vs.length ? `${vs.length} nơi đang nổi dậy` : 'chưa có'} icon="radical">
      {vs.map((v) => (
        <div class="option" key={v.id} data-testid="revolt">
          <div class="oh"><span class="ot">{regionName(v.region)}</span><span class="tag down">{CAUSE_VI[v.cause]}</span></div>
          <div class="gauge"><span>Sức mạnh</span><Bar frac={v.strength} /><b class="num">{pct(v.strength)}</b></div>
          <div class="s">Sản xuất của bang giảm {pct(REVOLT.hit * v.strength)}. {st.player === c.id ? `Nếu không xử lý, quân địa phương sẽ đàn áp sau ${Math.max(0, v.start + REVOLT.playerGrace - st.tick)} tháng.` : ''}</div>
          {mine && <div class="btns" style="margin-top:4px">
            <button class="btn sm" disabled={c.treasury < cost} onClick={() => send({ type: 'answer_revolt', revolt: v.id, how: 'concede' }, `Nhượng bộ ở ${regionName(v.region)}`)}>Nhượng bộ (¤{fmt(cost / 1e6, 1)} tr)</button>
            <button class="btn sm danger" onClick={() => send({ type: 'answer_revolt', revolt: v.id, how: 'repress' }, `Đàn áp ở ${regionName(v.region)}`)}>Đàn áp</button>
          </div>}
        </div>))}
      {risk.length > 0 && <div class="sub" style="margin-top:6px">Nguy cơ nổi dậy (mỗi tháng)</div>}
      {risk.map(({ r, p }) => <div class="kv" key={r.id}><span class="k">{regionName(r.id)} <span class="dim">· cực đoan {pct(r.radical)} · mức sống {fmt(r.sol, 2)}</span></span><span class="v num neg">{fmt(p * 100, 1)}%</span></div>)}
      <div class="note">Bang nổi dậy khi dân cực đoan đông, mức sống thấp hoặc thiếu lương thực; giá lương thực và vải đắt làm mức sống giảm. Nhượng bộ tốn tiền nhưng làm dịu bang; đàn áp mất dân, mất chính danh và làm các bang bên cạnh cực đoan hơn.</div>
    </Sec>
  );
}

/** REVOLUTION-01: a revolution building from a refused movement (V3): progress, demand, and the two answers. */
function RevolutionSec({ st, c }: { st: GameState; c: GameState['countries'][string] }) {
  const r = c.revolution; const mine = canCommand(st, c.id);
  const war = st.wars.find((w) => w.kind === 'civil' && w.defenders.leader === c.id);
  if (!r && !war) return null;
  if (!r && war) return <Sec title="Nội chiến" icon="radical"><div class="kv"><span class="k">{war.name}</span><span class="v">quân cách mạng đang chiến đấu để lật đổ chính phủ</span></div><div class="note">Nếu phe cách mạng thắng, luật và người đứng đầu của họ thay chính phủ hiện tại. Xem Quân sự › Chiến tranh.</div></Sec>;
  const dem = movementDemand(c, r!.movement); const rate = revolutionRate(st, c, r!.movement);
  const months = rate > 0 ? Math.ceil((1 - r!.progress) / rate) : null;
  return (
    <Sec title="Cách mạng" x={`${MOVEMENTS[r!.movement].vi}`} icon="radical">
      <div data-testid="revolution">
        <div class="gauge"><span>Tiến độ</span><Bar frac={r!.progress} /><b class="num">{pct(r!.progress)}</b></div>
        <div class="kv"><span class="k">Yêu cầu</span><span class="v">{dem ? `${GROUP_VI[dem[0]]}: ${lawVi(dem[1])}` : '—'}</span></div>
        <div class="kv"><span class="k">Mỗi tháng</span><span class={`v num ${rate > 0 ? 'neg' : 'pos'}`}>{rate > 0 ? '+' : '−'}{pct(Math.abs(rate))}{months !== null ? ` · nổ ra sau khoảng ${months} tháng` : ' · đang lắng xuống'}</span></div>
        {mine && <div class="btns" style="margin-top:4px">
          <button class="btn sm" disabled={!dem} onClick={() => send({ type: 'concede_revolution' }, 'Đã nhượng bộ phong trào')}>Chấp nhận yêu cầu (chính danh −{REVOLUTION.concedeLegitimacy})</button>
          <button class="btn sm danger" onClick={() => send({ type: 'suppress_movement', id: r!.movement }, 'Đã đàn áp phong trào')}>Đàn áp phong trào</button>
        </div>}
        <div class="note">Phong trào có hoạt động và ủng hộ cao mà yêu cầu bị từ chối sẽ dựng cách mạng. Đến 100%, các bang cực đoan nhất ly khai thành chính phủ cách mạng mang luật họ đòi, lấy {pct(REVOLUTION.armyShare)} quân đội, và nội chiến bắt đầu. Chấp nhận yêu cầu ban hành luật ngay; đàn áp làm hoạt động giảm nhưng tăng cực đoan.</div>
      </div>
    </Sec>
  );
}
