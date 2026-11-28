// ベノム・コレクター2：データの チェックと、たたかいの バランスを しらべる
import { Battle } from '../src/collector/battle';
import { MOVES, MOVE_IDS } from '../src/collector/data/moves';
import { learnset } from '../src/collector/data/learnsets';
import { SPECIES, SPECIES_IDS } from '../src/collector/data/species';
import { TRAITS } from '../src/collector/data/traits';
import { makeMon } from '../src/collector/mon';

let bad = 0;
console.log('わざ', MOVE_IDS.length, ' 生き物', SPECIES_IDS.length);
for (const id of SPECIES_IDS) {
  const s = SPECIES[id];
  if (!TRAITS[s.trait]) { console.log('trait なし', id, s.trait); bad++; }
  for (const e of learnset(s.type, s.pattern, s.special)) if (!MOVES[e.move]) { console.log('わざ なし', id, e.move); bad++; }
}
let seed = 12345;
const rng = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
function duel(pSp: string, pLv: number, eSp: string, eLv: number, n = 300) {
  let win = 0, turns = 0, hpLeft = 0;
  for (let i = 0; i < n; i++) {
    const p = makeMon(pSp, pLv, rng), e = makeMon(eSp, eLv, rng);
    const b = new Battle(p, e, { wild: true }, rng);
    b.entry('p'); b.entry('e');
    let t = 0;
    while (!b.over && t < 60) { b.turn(b.aiPick('p')); t++; }
    if (b.over === 'p') { win++; hpLeft += p.hp / p.stats.hp; }
    turns += t;
  }
  return { win: Math.round((win / n) * 100), turns: +(turns / n).toFixed(1), hp: win ? Math.round((hpLeft / win) * 100) : 0 };
}
const mori1 = SPECIES_IDS.filter((id) => SPECIES[id].area === 'mori' && SPECIES[id].star === 1 && !SPECIES[id].isNew);
for (const st of ['mamushi', 'imori', 'suzumebachi', 'tobizu']) {
  const rows = [[5, 4], [10, 10], [20, 21]].map(([pl, el]) => {
    let w = 0, t = 0, h = 0;
    for (const e of mori1) { const r = duel(st, pl, e, el, 60); w += r.win; t += r.turns; h += r.hp; }
    return `Lv${pl}vsLv${el}: かち${Math.round(w / mori1.length)}% ${(t / mori1.length).toFixed(1)}ターン のこりHP${Math.round(h / mori1.length)}%`;
  });
  console.log(SPECIES[st].name.padEnd(8), rows.join(' | '));
}
const m = makeMon('mamushi', 30, rng);
console.log('マムシLv30', JSON.stringify(m.stats), m.moves.map((x) => x.id).join(','));
const c = makeMon('cobra', 30, rng);
console.log('コブラLv30', JSON.stringify(c.stats));
process.exit(bad ? 1 : 0);
