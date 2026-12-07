// Politics window: Government (regime, ruler, legitimacy, reform in progress, clout structure), Interest groups
// (ledger of clout, approval and law preferences from the engine's IG_PREFS) and Laws (three domains; each law
// opens a detail window comparing every option's support with the current law, using the engine's reform rule).
import { checkpointOdds, nextCheckpoint } from '../../engine/systems/lawEnactment';
import { lobbyEffect } from '../../engine/systems/lobbies';
import { shortName } from '../game/names';
import type { GameState, IG } from '../../engine/types';
import { IGS } from '../../engine/types';
import type { LawGroup } from '../../engine/data/dbTypes';
import { IG_PREFS, igApproval, reformSupport } from '../../engine/systems/politics';
import { Sec, Metric, Bar, Donut, Mdl, details, useWidth, Tip } from '../components/ui';
import { Icon } from '../components/icons';
import { lawUnlocked, LAW_TECH } from '../../engine/laws';
import { LAW_MODS } from '../../engine/lawsExtended';
import { IDEOLOGIES, type IGLeader } from '../../engine/systems/igLeaders';
import { GOV, RESHUFFLE, coupRisk, partyName, reshuffleBlocker, voteShareOf } from '../../engine/systems/government';
import { civilWarOf, revolutionBackers, revolutionCause, revolutionPressure } from '../../engine/systems/revolution';
import { useState } from 'preact/hooks';
import { INSTITUTIONS, INSTITUTION_IDS, institutionCap, institutionCostShare, institutionLevel } from '../../engine/systems/institutions';
import { leaderTitle } from '../../engine/systems/politics';
import { IG_VI, GROUP_VI, LAW_OPTIONS, techName, titleVi, lawVi, govVi, fmt, pct } from '../i18n/vi';
import { viewedId, canCommand, send, IG_COL, leaderName } from './common';
import { ui } from '../game/ui';
import { AGIT, MOVE, MOVEMENTS } from '../../engine/systems/movements';
import { IGACT, IGACT_VI, authorityOf, authorityUsed, type IgAction } from '../../engine/systems/decrees';
import { SOL_SHOCK, igHardship } from '../../engine/systems/hardship';
import { regionsOf } from '../../engine/cache';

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
      <div class="metrics">
        <Metric label="Chính danh" icon="legitimacy" value={fmt(c.legitimacy)} spark={h.map((x) => x.legitimacy)} tip={{ title: 'Chính danh', note: 'Thang 0–100. Giảm khi nhóm có ảnh hưởng bất mãn, khi thua trận hoặc vỡ nợ; thấp kéo dài làm tăng nguy cơ cách mạng.' }} />
        <Metric label="Dân cực đoan" icon="radical" value={pct(c.radicalism)} d={<span class="dim">tỷ lệ dân số</span>} />
        <Metric label="Quyền lực" icon="crown" value={`${fmt(authorityUsed(c))}/${fmt(authorityOf(c))}`} d={<span class="dim">{c.decrees?.length ?? 0} sắc lệnh · {Object.keys(c.igActions ?? {}).length} lệnh nhóm lợi ích</span>} tip={{ title: 'Quyền lực', note: 'Đến từ luật (chuyên chế, quân chủ, mật vụ, quan lại bổ nhiệm) và thể chế Nội vụ; mỗi sắc lệnh ở một vùng tốn quyền lực (ban hành từ thẻ vùng); củng cố hay đàn áp một nhóm lợi ích cũng giữ quyền lực (thẻ Nhóm lợi ích).' }} />
        <Metric label="Nhóm phẫn nộ" icon="people" value={fmt(angry.length)} d={<span class="dim">{angry.length ? angry.map((g) => IG_VI[g]).join(', ') : 'không có'}</span>} />
      </div>
      <GovernmentSec st={st} c={c} />
      <div class="cols c2">
        <Sec title="Nguyên thủ" icon="crown">
          <div class="kv"><span class="k">Chức danh</span><span class="v">{c.leader.titleVi ?? titleVi(leaderTitle(c))}</span></div>
          <div class="kv"><span class="k">Họ tên</span><span class="v">{leaderName(c.leader.name)}</span></div>
          <div class="kv"><span class="k">Nguồn gốc</span><span class="v">{c.leader.historical ? 'Nhân vật lịch sử' : 'Nhân vật mô phỏng'}</span></div>
          <div class="kv"><span class="k">Tại vị từ</span><span class="v num">{c.leader.since}</span></div>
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
              {(() => { const o = checkpointOdds(reformSupport(c, c.reform.group, c.reform.value)); const last = c.reform.lastCheck; return ( // LAW-02
                <div class="s dim">Mốc tranh luận tiếp theo tháng {(nextCheckpoint(st, c)! % 12) + 1}/{year(nextCheckpoint(st, c)!)}: tiến triển {pct(o.advance)} · đình trệ {pct(o.stall)} · tiếp tục tranh luận {pct(o.debate)}{last ? ` · mốc trước: ${last === 'advance' ? 'tiến triển' : last === 'stall' ? 'đình trệ' : 'tranh luận'}` : ''}</div>
              ); })()}
            </div>
          ) : <div class="empty sm">Không có cải cách nào đang tiến hành.</div>}
        </Sec>
      </div>
      <MovementsSec st={st} c={c} />
      <LobbiesSec st={st} c={c} />
      <Sec title="Cơ cấu ảnh hưởng" icon="people" x="tỷ trọng ảnh hưởng (clout)" go={() => ui.tab('politics', 'igs')}>
        <Donut parts={igs.map((g) => ({ label: `${IG_VI[g]}${c.igs[g].approval <= -5 ? ' — phẫn nộ' : c.igs[g].approval >= 5 ? ' — hài lòng' : ''}`, v: c.igs[g].clout, c: IG_COL[g] }))} size={120} center={pct(c.igs[igs[0]].clout)} sub={IG_VI[igs[0]].toUpperCase()} />
      </Sec>
    </div>
  );
}

/** LOBBY-01: foreign-policy lobbies and how present policy pleases or angers their members. */
function LobbiesSec({ st, c }: { st: GameState; c: GameState['countries'][string] }) {
  const ls = c.lobbies ?? [];
  return (
    <Sec title="Nhóm vận động đối ngoại" icon="diplomacy" x={ls.length ? `${ls.length} nhóm` : undefined}>
      {ls.length === 0 ? <div class="empty sm">Chưa có nhóm vận động nào.</div> : (
        <table class="dt"><thead><tr><th>Nhóm · thành viên</th><th class="r">Ảnh hưởng</th><th class="r">Hài lòng</th></tr></thead><tbody>
          {ls.map((l) => { const eff = lobbyEffect(st, c, l); return (
            <tr key={`${l.target}${l.pro}`} style="cursor:default">
              <td><div class="nm"><span class={`tag ${l.pro ? 'up' : 'down'}`}>{l.pro ? 'Thân' : 'Chống'}</span> {shortName(st, l.target)}</div><div class="sub">{l.igs.map((g) => IG_VI[g]).join(', ')}</div></td>
              <td class="r num">{pct(l.clout)}</td>
              <td class={`r num ${eff > 0 ? 'pos' : eff < 0 ? 'neg' : ''}`}>{eff > 0 ? '+' : ''}{fmt(eff, 1)}</td>
            </tr>
          ); })}
        </tbody></table>
      )}
      <div class="s dim" style="margin-top:6px">Nhóm thân một nước phật ý khi ta gây chiến hay thù địch với nước đó; nhóm chống phật ý khi ta liên minh với nước đó. Nhóm vận động cũng tác động đến việc ta chấp nhận liên minh.</div>
    </Sec>
  );
}

/** MOVE-01: political movements — who demands which law, how strongly, and whether they are radicalising. */
function MovementsSec({ st, c }: { st: GameState; c: GameState['countries'][string] }) {
  const ms = c.lawMovements ?? [];
  const mine = canCommand(st, c.id);
  return (
    <Sec title="Phong trào chính trị" icon="radical" x={ms.length ? `${ms.length} phong trào` : undefined}>
      {ms.length === 0 ? <div class="empty sm">Không có phong trào nào đòi thay đổi luật.</div> : (
        <table class="dt"><thead><tr><th>Phong trào</th><th>Yêu cầu</th><th class="r">Ủng hộ</th><th>Sức mạnh</th><th /></tr></thead><tbody>
          {ms.map((m) => {
            const debating = c.reform?.group === m.group && c.reform.value === m.value;
            const angry = m.strength > MOVE.radicalAt && !debating;
            return (
              <tr key={m.id} style="cursor:default">
                <td>{MOVEMENTS[m.id]?.vi ?? m.id}{angry && <span class="tag down" style="margin-left:6px">bất mãn</span>}
                  {(() => { const a = c.agitators?.find((x) => x.movement === m.id); return a ? <div class="s dim">Người kích động: {a.name} (từ {a.since}){mine && <button class="btn sm" style="margin-left:6px" onClick={() => send({ type: 'exile_agitator', id: a.id }, `Đã trục xuất ${a.name}`)}>Trục xuất</button>}</div> : null; })()}</td>
                <td>{GROUP_VI[m.group]}: {lawVi(m.value)}</td>
                <td class="r num">{pct(m.support)}</td>
                <td style="min-width:80px"><Bar frac={m.strength} /></td>
                <td>{debating ? <span class="dim">đang tranh luận</span> : mine && !c.reform ? <button class="btn sm" onClick={() => send({ type: 'start_reform', group: m.group, value: m.value }, `Bắt đầu cải cách: ${lawVi(m.value)}`)}>Cải cách</button> : null}</td>
              </tr>
            );
          })}
        </tbody></table>
      )}
      {mine && (st.exiles ?? []).some((e) => e.from !== c.id && ms.some((m) => m.id === e.movement) && !c.agitators?.some((a) => a.movement === e.movement)) && (
        <div style="margin-top:6px"><div class="s">Người kích động lưu vong có thể mời:</div>
          {(st.exiles ?? []).filter((e) => e.from !== c.id && ms.some((m) => m.id === e.movement) && !c.agitators?.some((a) => a.movement === e.movement)).map((e) => (
            <div class="kv" key={e.id}><span class="k">{e.name} · {MOVEMENTS[e.movement]?.vi} · bị {st.countries[e.from]?.nameVi ?? e.from} trục xuất</span><span class="v"><button class="btn sm" onClick={() => send({ type: 'invite_agitator', id: e.id }, `Đã mời ${e.name}`)}>Mời</button></span></div>
          ))}
        </div>
      )}
      <div class="s dim" style="margin-top:6px">Người kích động làm phong trào mạnh thêm {pct(AGIT.boost - 1)} (tùy luật báo chí); trục xuất tốn {AGIT.exileLegitimacy} chính danh. Phong trào mạnh giúp cải cách luật nó đòi tiến nhanh hơn. Phong trào mạnh trên {pct(MOVE.radicalAt)} mà luật nó đòi không được đưa ra tranh luận thì làm dân cực đoan hơn.</div>
    </Sec>
  );
}

/** GOV-02: the player picks the groups that form the government. */
function ReshuffleBox({ st, c }: { st: GameState; c: GameState['countries'][string] }) {
  const g = c.government!; const [sel, setSel] = useState<IG[]>(g.igs);
  const cand = IGS.filter((ig) => c.igs[ig].clout > RESHUFFLE.minGroupClout);
  const why = reshuffleBlocker(st, c, sel); const same = sel.length === g.igs.length && sel.every((x) => g.igs.includes(x));
  const WHY: Record<string, string> = { 'No majority from the last election': `các đảng của nhóm đã chọn chưa đủ ${pct(GOV.majority)} phiếu bầu`, 'Too little clout to rule': `cần ít nhất ${pct(RESHUFFLE.minClout)} ảnh hưởng`, 'The government was reshuffled recently': `chỉ được cải tổ ${RESHUFFLE.cooldown} tháng một lần`, 'Invalid government': `chọn 1–${RESHUFFLE.maxGroups} nhóm` };
  return (
    <div style="margin:8px 0">
      <div class="sub">Cải tổ chính phủ</div>
      <div class="row" style="gap:4px;flex-wrap:wrap;margin:4px 0">{cand.map((ig) => { const on = sel.includes(ig); return <button key={ig} class={`btn sm${on ? ' on' : ''}`} onClick={() => setSel(on ? sel.filter((x) => x !== ig) : [...sel, ig])}>{IG_VI[ig]} {pct(c.igs[ig].clout)}</button>; })}</div>
      <div class="s dim">{g.elections ? `Phiếu của các đảng đã chọn: ${pct(voteShareOf(c, sel))} (cần ${pct(GOV.majority)}). Bầu cử kế tiếp sẽ thay chính phủ này.` : `Ảnh hưởng của các nhóm đã chọn: ${pct(sel.reduce((s, x) => s + c.igs[x].clout, 0))} (cần ${pct(RESHUFFLE.minClout)}). Chính phủ giữ nguyên tới khi ta đổi.`} Cải tổ làm giảm {RESHUFFLE.legitimacy} chính danh.</div>
      <button class="btn sm" style="margin-top:4px" disabled={!!why || same} onClick={() => void send({ type: 'reshuffle_government', igs: sel }, 'Đã cải tổ chính phủ')}>{same ? 'Chính phủ hiện tại' : why ? `Không thể: ${WHY[why] ?? why}` : 'Thành lập chính phủ'}</button>
    </div>
  );
}

/** POL-03: the interest groups in government, parties and elections, and the risks to the regime. */
function GovernmentSec({ st, c }: { st: GameState; c: GameState['countries'][string] }) {
  const g = c.government; if (!g) return null;
  const votes = g.votes ? Object.entries(g.votes).sort((a, b) => b[1] - a[1]) : [];
  const coupP = coupRisk(st, c);
  // REVOLT-01: the revolution clock, its monthly progress and backers, or the civil war under way
  const cw = civilWarOf(st, c.id), clock = c.revolution, cause = revolutionCause(c), press = cause?.speed ?? 0;
  const running = press > 0;
  // POL-CAL-01: what drives the clock — popular discontent, a movement turned revolutionary, or the angry elites
  const causeVi = !cause ? '' : cause.kind === 'movement' ? `${MOVEMENTS[cause.movement!]?.vi ?? cause.movement} (đòi ${GROUP_VI[cause.demand![0]]}: ${lawVi(cause.demand![1])})` : cause.kind === 'elite' ? 'Giới tinh hoa bất mãn' : 'Dân chúng cực đoan, chính danh thấp';
  const yrs = (t: number) => `${Math.floor(t / 12) + 1836}`;
  return (
    <Sec title="Chính phủ" x={g.elections ? `bầu cử kế tiếp ${yrs(g.nextElection)}` : 'không có bầu cử'} icon="politics">
      <div class="kv"><span class="k">Nhóm cầm quyền</span><span class="v">{g.igs.map((ig) => IG_VI[ig]).join(', ')} <span class="dim">({pct(g.igs.reduce((s2, ig) => s2 + c.igs[ig].clout, 0))} ảnh hưởng)</span></span></div>
      {g.party && <div class="kv"><span class="k">Đảng lãnh đạo</span><span class="v">{partyName(st, c, g.party)}</span></div>}
      {votes.length > 0 && <div style="margin:6px 0"><div class="sub">Kết quả bầu cử {yrs(g.since)}</div>{votes.map(([p, v]) => <div class="gauge" key={p}><span>{partyName(st, c, p)}</span><Bar frac={v} /><b class="num">{pct(v)}</b></div>)}</div>}
      {canCommand(st, c.id) && <ReshuffleBox st={st} c={c} />}
      {cw ? <div class="kv"><span class="k">Nội chiến</span><span class="v neg">{cw.name}</span></div>
        : <div class="kv"><span class="k">Đồng hồ cách mạng</span><span class={`v num ${clock || running ? 'neg' : ''}`}>{clock ? `${fmt(clock.progress * 100, 0)}% ${running ? `(+${fmt(press * 100, 1)}%/tháng)` : '(đang lắng xuống)'}` : running ? `bắt đầu chạy (+${fmt(press * 100, 1)}%/tháng)` : revolutionPressure(c) > 0 ? (revolutionBackers(c).length ? 'áp lực còn quá yếu' : 'chưa nhóm lợi ích nào ủng hộ') : 'không chạy'}</span></div>}
      {!cw && running && <div class="kv"><span class="k">Động lực cách mạng</span><span class="v">{causeVi}</span></div>}
      {!cw && running && <div class="kv"><span class="k">Nhóm ủng hộ cách mạng</span><span class="v">{cause!.backers.map((g) => IG_VI[g]).join(', ')}</span></div>}
      <div class="kv"><span class="k">Nguy cơ đảo chính</span><span class={`v num ${coupP > 0 ? 'neg' : ''}`}>{coupP > 0 ? `${fmt(coupP * 100, 1)}%/tháng` : 'thấp'}</span></div>
      <div class="note">Nhóm trong chính phủ hài lòng hơn (+1,5) và đẩy nhanh cải cách họ ủng hộ; nhóm đối lập kìm lại. {g.elections ? 'Bầu cử 4 năm một lần: phiếu theo ảnh hưởng và thái độ của từng nhóm; đảng của nhóm được tạo từ hệ tư tưởng lãnh đạo.' : 'Không có bầu cử: người cầm quyền dựa vào các nhóm mạnh nhất không chống đối.'} Quân đội bất mãn, mạnh mà bị gạt khỏi chính phủ có thể đảo chính. Cách mạng: khi có nhóm lợi ích bất mãn, đồng hồ cách mạng chạy theo động lực mạnh nhất: dân chúng cực đoan với chính danh dưới 50, một phong trào mạnh bị phớt lờ mà nhóm bất mãn cũng muốn luật nó đòi, hoặc giới tinh hoa bất mãn nặng. Đầy 100% thì phe cách mạng chiếm các vùng cực đoan nhất, kéo theo một phần quân đội, và nội chiến nổ ra; cách mạng nổ ra ở nước láng giềng đẩy đồng hồ đang chạy nhanh thêm. Đưa luật phong trào đòi ra tranh luận, xoa dịu các nhóm, hạ cực đoan hoặc nâng chính danh làm đồng hồ lùi lại.</div>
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
  const id = viewedId(st); const c = st.countries[id]; const [ref, w] = useWidth<HTMLDivElement>(); const mine = canCommand(st, id);
  const igs = [...IGS].sort((a, b) => c.igs[b].clout - c.igs[a].clout); const wide = w >= 560;
  const hard = igHardship(regionsOf(st, id)); // SOL-SHOCK-01
  const free = authorityOf(c) - authorityUsed(c);
  // IGACT-01: bolster or suppress with authority
  const act = (g: IG, a: IgAction) => { const on = c.igActions?.[g] === a; void send({ type: 'ig_action', ig: g, action: on ? null : a }, `${IG_VI[g]}: ${on ? `bỏ ${IGACT_VI[a].toLowerCase()}` : IGACT_VI[a].toLowerCase()}`); };
  return (
    <div class="pad" ref={ref}>
      <table class="dt">
        <thead><tr><th>Nhóm lợi ích</th><th>Ảnh hưởng</th><th class="r">Thái độ</th>{wide && <th>Ủng hộ</th>}{wide && <th>Phản đối</th>}</tr></thead>
        <tbody>{igs.map((g) => { const ig = c.igs[g]; const [m, cls] = mood(ig.approval); const p = prefsOf(g); const pro = p.filter((x) => (x[1] ?? 0) > 0).slice(0, 3).map((x) => lawVi(x[0])).join(', ') || '—'; const con = p.filter((x) => (x[1] ?? 0) < 0).slice(-3).map((x) => lawVi(x[0])).join(', ') || '—'; return (
          <tr key={g} style="cursor:default">
            <td><span class="cell-ic"><span class="sw" style={`background:${IG_COL[g]}`} /><span><div class="nm">{IG_VI[g]}</div>{c.igLeaders?.[g] && <div class="sub"><Tip c={leaderTip(c.igLeaders[g]!)}><span>Lãnh đạo: {c.igLeaders[g]!.name}{c.igLeaders[g]!.historical ? ' (lịch sử)' : ''} · <b>{IDEOLOGIES[c.igLeaders[g]!.ideology]?.vi}</b></span></Tip></div>}{!wide && <div class="sub" style="white-space:normal">+ {pro} · − {con}</div>}{(mine || c.igActions?.[g]) && <div class="row" style="gap:4px;margin-top:4px">{(['bolster', 'suppress'] as const).map((a) => { const on = c.igActions?.[g] === a; return <button key={a} class={`btn sm${on ? ' on' : ''}`} disabled={!mine || (!on && !c.igActions?.[g] && free < IGACT.cost)} onClick={() => act(g, a)}>{IGACT_VI[a]}{on ? ' ✓' : ''}</button>; })}</div>}</span></span></td>
            <td style="min-width:92px"><div class="bal"><span class="bar" style="width:52px"><i style={`width:${ig.clout * 100}%;background:${IG_COL[g]}`} /></span><span class="num">{pct(ig.clout)}</span></div></td>
            <td class="r"><span class={`tag ${cls}`}>{m}</span><div class="sub num">{ig.approval >= 0 ? '+' : '−'}{fmt(Math.abs(ig.approval), 1)}</div>{(hard[g] ?? 0) * SOL_SHOCK.approval >= 0.5 && <div class="sub num neg">khó khăn −{fmt((hard[g] ?? 0) * SOL_SHOCK.approval, 1)}</div>}</td>
            {wide && <td class="muted" style="white-space:normal;font-size:13px">{pro}</td>}
            {wide && <td class="muted" style="white-space:normal;font-size:13px">{con}</td>}
          </tr>); })}</tbody>
      </table>
      <div class="note">Ảnh hưởng phụ thuộc cơ cấu dân cư và luật quyền lực; thái độ (−10…+10) tính theo luật hiện hành và mức sống; khi mức sống nơi thành viên của nhóm sinh sống tụt dưới mức họ đã quen, nhóm mất thêm thái độ (dòng «khó khăn»). Ủng hộ/phản đối là sở thích luật của nhóm trong mô phỏng. Củng cố (ảnh hưởng ×{IGACT.bolster}, thái độ +{IGACT.bolsterApproval}) hoặc đàn áp (ảnh hưởng ×{IGACT.suppress}, thái độ {IGACT.suppressApproval}) mỗi nhóm giữ {IGACT.cost} quyền lực; còn trống {fmt(free)}/{fmt(authorityOf(c))}.</div>
    </div>
  );
}

function LawsTab({ st }: { st: GameState }) {
  const id = viewedId(st); const c = st.countries[id]; const mine = canCommand(st, id); const sel = details.use()?.key;
  const open = (g: LawGroup) => details.toggle({ key: `law:${g}`, title: GROUP_VI[g], ctx: `hiện hành: ${lawVi(c.laws[g])}`, body: () => <LawDetail st={st} id={id} g={g} /> });
  return (
    <div class="pad">
      {c.reform && <div class="banner"><Icon name="laws" /><div class="grow"><b>Đang cải cách {GROUP_VI[c.reform.group].toLowerCase()} → {lawVi(c.reform.value)}</b><Bar frac={c.reform.progress} /></div><span class="num">{pct(c.reform.progress)}</span></div>}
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
            {!isCur && !lawUnlocked(c, v) && <div class="s">Cần công nghệ: {techName(LAW_TECH[v])}</div>}
            {!isCur && mine && <div style="margin-top:6px"><button class="btn sm" disabled={!!c.reform || !lawUnlocked(c, v)} onClick={() => { void send({ type: 'start_reform', group: g, value: v }, `Bắt đầu cải cách: ${lawVi(v)}`).then((ok) => { if (ok) details.close(); }); }}>Bắt đầu cải cách</button></div>}
          </div>
        );
      })}
      {c.reform && mine && <div class="note">Đang có một cải cách khác; mỗi lần chỉ tiến hành một cải cách.</div>}
    </div>
  );
}
export const POLITICS_TABS: [string, string][] = [['gov', 'Chính phủ'], ['igs', 'Nhóm lợi ích'], ['laws', 'Luật pháp'], ['institutions', 'Thể chế']];
