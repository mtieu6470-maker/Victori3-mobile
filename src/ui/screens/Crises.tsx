// DIPLO-PLAY-01 UI: Diplomacy › Crises. Every active diplomatic play: phase and escalation, the two sides with their
// mobilised strength, demands (primary first), the third parties leaning each way or on the fence (the engine's own
// stance() rule), and the player's actions — back down, court a country with a promised war goal, or take a side.
import type { GameState } from '../../engine/types';
import { PLAY, goalTextVi, playStrain, playStrength, stance, swayCandidates, swayOffer, type DiplomaticPlay } from '../../engine/systems/diplomaticPlays';
import { Sec } from '../components/ui';
import { compact, fmt } from '../i18n/vi';
import { shortName } from '../game/names';
import { CountryLink, Flag, canCommand, send } from './common';
import { PartyCard } from './Pacts';
import { homePressure } from '../../engine/systems/pacts';

const PHASE_VI: Record<string, string> = { opening: 'Mở màn', maneuvering: 'Vận động', countdown: 'Đếm ngược tới chiến tranh' };

export function CrisesTab({ st }: { st: GameState }) {
  const plays = [...(st.plays ?? [])];
  const me = st.player;
  plays.sort((a, b) => Number(involved(b, me)) - Number(involved(a, me)) || b.escalation - a.escalation);
  if (!plays.length) return <div class="pad"><div class="empty">Không có khủng hoảng ngoại giao nào. Muốn gây áp lực lên một nước: Ngoại giao › chọn nước › Tuyên chiến… (sẽ mở khủng hoảng trước khi có chiến tranh).</div></div>;
  return <div class="pad">{plays.map((p) => <PlayCard key={p.id} st={st} p={p} />)}</div>;
}
const involved = (p: DiplomaticPlay, me: string | null) => !!me && (p.attackers.includes(me) || p.defenders.includes(me));

function PlayCard({ st, p }: { st: GameState; p: DiplomaticPlay }) {
  const me = st.player; const mine = !!me && canCommand(st, me);
  const { a, d } = playStrength(st, p);
  const monthsLeft = Math.max(0, p.phaseEnd - st.tick);
  const leader = me === p.initiator || me === p.target;
  const side: 'a' | 'd' | null = me && p.attackers.includes(me) ? 'a' : me && p.defenders.includes(me) ? 'd' : null;
  const cands = p.phase === 'countdown' ? [] : swayCandidates(st, p);
  const lean = (who: string) => { const sa = stance(st, p, 'a', who), sd = stance(st, p, 'd', who); return sa >= PLAY.leanThreshold * 0.6 && sa > sd ? 'a' : sd >= PLAY.leanThreshold * 0.6 && sd > sa ? 'd' : 'f'; };
  const groups = { a: cands.filter((c) => lean(c) === 'a'), f: cands.filter((c) => lean(c) === 'f'), d: cands.filter((c) => lean(c) === 'd') };
  const strainNote = (who: string) => { const h = homePressure(st, who); const w = [h.fiscal > 0.5 && 'ngân sách thâm hụt', h.unrest > 1 && 'bất ổn trong nước'].filter(Boolean).join(', '); return w ? <div class={`s ${playStrain(st, who) > 0.1 ? 'neg' : 'dim'}`}>Áp lực trong nước: {w}{playStrain(st, who) > 0.1 ? ' — dễ lùi bước' : ''}</div> : null; };
  const Side = ({ ids, lead, label, str }: { ids: string[]; lead: string; label: string; str: number }) => (
    <div style="flex:1;min-width:0">
      <div class="sub">{label}</div>
      <PartyCard st={st} id={lead} />
      <div class="kv"><span class="k">Lục quân (cả phe)</span><span class="v num">{compact(str)}</span></div>
      <div class="kv"><span class="k">Thành viên</span><span class="v num">{ids.length}</span></div>
      <div class="links" style="font-size:12px">{ids.filter((x) => x !== lead).map((x) => <CountryLink key={x} st={st} id={x} />)}{ids.length <= 1 && <span class="dim">Không có nước ủng hộ</span>}</div>
      {strainNote(lead)}
    </div>
  );
  return (
    <Sec title={`Khủng hoảng: ${shortName(st, p.initiator)} – ${shortName(st, p.target)}`} x={`${PHASE_VI[p.phase]} · còn ${monthsLeft} tháng`} icon="diplomacy">
      <div class="hbar" style="height:8px;margin-bottom:6px" title="Leo thang"><i style={`width:${p.escalation}%;background:var(--neg)`} /><i style="flex:1;background:var(--line)" /></div>
      <div class="kv"><span class="k">Leo thang</span><span class="v num">{fmt(p.escalation)}/100 {p.escalation >= 100 ? '— chiến tranh' : ''}</span></div>
      <div class="phases" aria-label="Giai đoạn">{(['opening', 'maneuvering', 'countdown'] as const).map((k) => <span key={k} class={`ph ${p.phase === k ? 'on' : ''}`}>{PHASE_VI[k]}</span>)}</div>
      <div style="display:flex;gap:12px;margin:8px 0" data-testid="play-sides">
        <Side ids={p.attackers} lead={p.initiator} label="Bên khởi xướng" str={a} />
        <div style="align-self:center;text-align:center"><div class="num" style="font-size:18px">{fmt((a / Math.max(1, a + d)) * 100)}%</div><div class="dim" style="font-size:11px">tương quan</div></div>
        <Side ids={p.defenders} lead={p.target} label="Bên mục tiêu" str={d} />
      </div>
      <div class="sub" style="margin-top:4px">Yêu cầu</div>
      {p.goals.map((g, i) => <div class="kv" key={i}><span class="k">{i === 0 ? 'Chính' : 'Phụ'} · {shortName(st, g.by)}</span><span class="v">{goalTextVi(st, g)}</span></div>)}
      <div class="note">Nếu bên mục tiêu lùi bước, chỉ yêu cầu chính được thi hành, không có chiến tranh. Nếu bên khởi xướng lùi bước, họ mất uy tín.</div>
      {p.phase !== 'countdown' && cands.length > 0 && (
        <div style="display:flex;gap:8px;margin-top:8px;font-size:12px">
          {(['a', 'f', 'd'] as const).map((k) => (
            <div key={k} style="flex:1;min-width:0">
              <div class="sub">{k === 'a' ? `Nghiêng về ${shortName(st, p.initiator)}` : k === 'd' ? `Nghiêng về ${shortName(st, p.target)}` : 'Lưỡng lự'}</div>
              <div class="links">{groups[k].slice(0, 10).map((x) => <CountryLink key={x} st={st} id={x} />)}{!groups[k].length && <span class="dim">—</span>}</div>
            </div>
          ))}
        </div>
      )}
      {mine && leader && p.phase === 'maneuvering' && (
        <div style="margin-top:8px">
          <div class="sub">Lôi kéo (hứa phần thưởng nếu phe ta thắng)</div>
          {cands.filter((x) => x !== me).slice(0, 8).map((x) => {
            const s: 'a' | 'd' = me === p.initiator ? 'a' : 'd';
            const off = swayOffer(st, p, s, x); const score = stance(st, p, s, x) + off.value;
            return (
              <div class="row" key={x}><div class="grow"><div class="t sm">{shortName(st, x)}</div><div class="s">Hứa: {goalTextVi(st, off.goal)} · {score >= PLAY.swayThreshold ? 'có khả năng nhận' : 'khó nhận'}</div></div>
                <button class="btn sm" onClick={() => send({ type: 'play_sway', play: p.id, target: x }, `${shortName(st, x)} nhận lời`)}>Đề nghị</button></div>
            );
          })}
        </div>
      )}
      {mine && leader && p.phase !== 'opening' && (
        <button class="btn danger" style="width:100%;margin-top:10px" onClick={() => send({ type: 'play_back_down', play: p.id }, me === p.target ? 'Ta đã nhượng bộ' : 'Ta đã lùi bước')}>
          {me === p.target ? `Lùi bước (chấp nhận: ${goalTextVi(st, p.goals[0])})` : 'Lùi bước (mất uy tín)'}
        </button>
      )}
      {mine && !side && p.phase !== 'countdown' && (
        <div class="btns" style="margin-top:10px">
          <button class="btn sm" onClick={() => send({ type: 'play_join', play: p.id, side: 'a' }, `Ta ủng hộ ${shortName(st, p.initiator)}`)}>Ủng hộ {shortName(st, p.initiator)}</button>
          <button class="btn sm" onClick={() => send({ type: 'play_join', play: p.id, side: 'd' }, `Ta ủng hộ ${shortName(st, p.target)}`)}>Ủng hộ {shortName(st, p.target)}</button>
        </div>
      )}
      {mine && side && !leader && <div class="note">Ta đứng về phía {shortName(st, side === 'a' ? p.initiator : p.target)}{p.sways.find((s) => s.to === me) ? ` (được hứa: ${goalTextVi(st, p.sways.find((s) => s.to === me)!.goal)})` : ''}.</div>}
    </Sec>
  );
}
