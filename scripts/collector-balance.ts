// ベノム・コレクター2：すすみかたに あわせた つよさの チェック
//   node scripts/run-ts.mjs scripts/collector-balance.ts
import { Battle } from '../src/collector/battle';
import { BOSSES, CHIMERA_LV, bossMon } from '../src/collector/bosses';
import { ROUTE_POOL, SPECIES, SPECIES_IDS, STARTERS, spotOf, type AreaId } from '../src/collector/data/species';
import { makeMon, type Mon } from '../src/collector/mon';

let seed = 4242;
const rng = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
const pick = <T,>(a: T[]) => a[Math.floor(rng() * a.length)];
const ri = (a: number, b: number) => a + Math.floor(rng() * (b - a + 1));
const NORMAL = SPECIES_IDS.filter((id) => !id.startsWith('b_'));

// 1たい1。p の HP は もちこす（つづけて たたかう）
function fight(p: Mon, e: Mon, opts: { wild?: boolean; boss?: boolean; chimera?: boolean }): { won: boolean; turns: number } {
  const b = new Battle(p, e, opts, rng);
  b.entry('p');
  b.entry('e');
  let t = 0;
  while (!b.over && t < 80) {
    b.turn(b.aiPick('p'));
    t++;
  }
  return { won: b.over === 'p', turns: t };
}

function wildRow(label: string, pLv: [number, number], pool: () => { sp: string; lv: number }, n = 1500) {
  let win = 0, turns = 0, hp = 0;
  for (let i = 0; i < n; i++) {
    const p = makeMon(pick(NORMAL.filter((id) => SPECIES[id].star <= 2)), ri(...pLv), rng);
    const f = pool();
    const e = makeMon(f.sp, f.lv, rng);
    const r = fight(p, e, { wild: true });
    if (r.won) { win++; hp += p.hp / p.stats.hp; }
    turns += r.turns;
  }
  console.log(`${label.padEnd(22)} かち ${Math.round((win / n) * 100)}%  ${(turns / n).toFixed(1)}ターン  かったとき のこりHP ${Math.round((hp / Math.max(1, win)) * 100)}%`);
}

const areaPool = (area: AreaId, lo: number, hi: number, stars: number[]) => () => {
  const l = NORMAL.filter((id) => SPECIES[id].area === area && spotOf(SPECIES[id]) === 'grass' && stars.includes(SPECIES[id].star));
  return { sp: pick(l.length ? l : NORMAL), lv: ri(lo, hi) };
};

if (!process.argv.includes('boss')) {
console.log('--- 野生（なかま1ぴき ★〜★★ vs 野生）---');
for (const st of STARTERS) {
  let w = 0; const n = 1000;
  const pool = ROUTE_POOL.filter((id) => spotOf(SPECIES[id]) === 'grass');
  const worst: number[] = [];
  for (const e0 of pool) {
    let ww = 0;
    for (let i = 0; i < n / pool.length; i++) { const p = makeMon(st, 5, rng); const r = fight(p, makeMon(e0, ri(3, 7), rng), { wild: true }); if (r.won) { w++; ww++; } }
    worst.push(Math.round((ww / (n / pool.length)) * 100));
  }
  console.log(`はじめ ${SPECIES[st].name.padEnd(8)} Lv5 vs 野原  かち ${Math.round((w / n) * 100)}%  いちばん にがて ${Math.min(...worst)}%`);
}
wildRow('野原 ボス0', [5, 8], () => ({ sp: pick(ROUTE_POOL.filter((id) => spotOf(SPECIES[id]) === 'grass')), lv: ri(3, 7) }));
wildRow('もり 段階1 ボス0', [9, 12], areaPool('mori', 8, 12, [1, 1, 1, 2]));
wildRow('さばく 段階1 ボス1', [13, 16], areaPool('sabaku', 12, 16, [1, 1, 2]));
wildRow('ジャングル ボス3 dun', [22, 25], areaPool('jungle', 22, 26, [1, 2, 2, 3]));
}

function team(lv: [number, number], size: number): Mon[] {
  return Array.from({ length: size }, () => makeMon(pick(NORMAL.filter((id) => SPECIES[id].star >= 2)), ri(...lv), rng));
}
function bossRow(label: string, id: string, lv: number, tLv: [number, number], size: number, n = 600) {
  let win = 0, used = 0;
  for (let i = 0; i < n; i++) {
    const boss = bossMon(id, lv, rng);
    const t = team(tLv, size);
    let k = 0;
    for (const m of t) {
      k++;
      const r = fight(m, boss, { boss: true, chimera: id === 'chimera' });
      if (r.won) { win++; break; }
    }
    used += k;
  }
  console.log(`${label.padEnd(26)} かち ${Math.round((win / n) * 100)}%  つかった なかま ${(used / n).toFixed(1)}ひき`);
}
console.log('--- ボス（なかま ★★〜★★★ を じゅんばんに だす）---');
if (!process.argv.includes('chimera')) for (const id of ['mongoose', 'hebikui', 'umigame', 'mitsuanaguma']) bossRow(`${BOSSES[id].name} Lv14 vs Lv12-15×4`, id, 14, [12, 15], 4);
bossRow('4たいめ Lv26 vs Lv23-27×5', 'mitsuanaguma', 26, [23, 27], 5);
bossRow(`キメラ Lv${CHIMERA_LV} vs Lv30-34×6`, 'chimera', CHIMERA_LV, [30, 34], 6);
bossRow(`キメラ Lv${CHIMERA_LV} vs Lv34-38×6`, 'chimera', CHIMERA_LV, [34, 38], 6);
