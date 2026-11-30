// SOL-EFFECT-01: a standard of living with its causes and effects (owner: no bare numbers).
import type { GameState, Region } from '../../engine/types';
import { solExplainFor } from '../../engine/systems/solContext';
import { fmt } from '../i18n/vi';

export function SolExplainBlock({ st, r }: { st: GameState; r: Region }) {
  const e = solExplainFor(st, r); if (!e) return null;
  return (
    <div>
      <div class="kv"><span class="k">Mức sống</span><span class="v num"><b>{fmt(e.level, 1)}</b> · {e.label}</span></div>
      <div class="sub-t" style="margin-top:6px">Vì sao</div>
      {e.drivers.map((d, i) => <div class="kv" key={i}><span class="k" style="white-space:normal">{d.label}</span><span class={`v num ${i === 0 ? '' : d.level < 0 ? 'neg' : 'pos'}`}>{i === 0 ? fmt(d.level, 1) : `${d.level >= 0 ? '+' : '−'}${fmt(Math.abs(d.level), 1)}`}</span></div>)}
      <div class="sub-t" style="margin-top:6px">Tác động</div>
      {e.effects.map((x, i) => <div class="kv" key={i}><span class="k" style="white-space:normal">{x.label}</span><span class={`v num ${x.good === true ? 'pos' : x.good === false ? 'neg' : 'dim'}`}>{x.value}</span></div>)}
      <div class="note">Mức sống tính từ thu nhập so với giá giỏ nhu cầu (lương thực, quần áo, chất đốt, đồ kích thích); mỗi lần thu nhập thực gấp đôi +5 bậc. Các tác động trên là đúng hệ số mô phỏng đang dùng.</div>
    </div>
  );
}
