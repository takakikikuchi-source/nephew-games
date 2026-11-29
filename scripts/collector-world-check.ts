import { MAPS, SOLID } from '../src/collector/maps';
let bad = 0;
const err = (s: string) => { bad++; console.log('NG', s); };
function walk(id: string, x: number, y: number) {
  const m = MAPS[id];
  const blocked = (x: number, y: number) => {
    const c = m.rows[y]?.[x];
    if (c === undefined || SOLID.has(c)) return true;
    if (m.objs.some((o) => { const [sx, sy, w, h] = o.solid; return x >= sx && x < sx + w && y >= sy && y < sy + h; })) return true;
    if (m.objs.some((o) => o.door?.x === x && o.door?.y === y)) return true;
    return m.npcs.some((n) => n.x === x && n.y === y);
  };
  const seen = new Set<string>();
  const q = [[x, y]];
  if (blocked(x, y) && !m.warps.some((w) => w.x === x && w.y === y)) err(`${id} start ${x},${y} blocked (${m.rows[y]?.[x]})`);
  seen.add(`${x},${y}`);
  while (q.length) {
    const [cx, cy] = q.pop()!;
    for (const [dx, dy] of [[0, 1], [1, 0], [0, -1], [-1, 0]]) {
      const nx = cx + dx, ny = cy + dy, k = `${nx},${ny}`;
      if (seen.has(k)) continue;
      if (m.warps.some((w) => w.x === nx && w.y === ny)) { seen.add(k); continue; }
      if (blocked(nx, ny)) continue;
      seen.add(k); q.push([nx, ny]);
    }
  }
  return { seen, m };
}
const adj = (seen: Set<string>, x: number, y: number) => [[0, 1], [1, 0], [0, -1], [-1, 0]].some(([dx, dy]) => seen.has(`${x + dx},${y + dy}`));
for (const m of Object.values(MAPS)) {
  const W = m.rows[0].length;
  if (m.rows.some((r) => r.length !== W)) err(`${m.id} ragged`);
  for (const w of m.warps) {
    const t = MAPS[w.to];
    if (!t) { err(`${m.id} warp -> missing ${w.to}`); continue; }
    const { seen } = walk(w.to, w.tx, w.ty);
    // そこから もどれる？ と ほかの 出口・とびら・人に いける？
    for (const w2 of t.warps) if (!seen.has(`${w2.x},${w2.y}`)) err(`${w.to} from ${w.tx},${w.ty}: warp ${w2.x},${w2.y}->${w2.to} unreachable`);
    for (const o of t.objs) if (o.door && !adj(seen, o.door.x, o.door.y)) err(`${w.to}: door ${o.door.act} unreachable`);
    for (const n of t.npcs) if (!adj(seen, n.x, n.y)) err(`${w.to}: npc ${n.id} unreachable`);
    // かえりの 出口が ちゃんと もとの マップに つながっている？
  }
  for (const o of m.objs) if (o.door?.act.startsWith('go:')) {
    const [, to, x, y] = o.door.act.split(':');
    if (!MAPS[to]) err(`${m.id} go -> missing ${to}`); else walk(to, +x, +y);
  }
}
// ワープの いし：ついた ばしょから いしに さわれて、出口へも いける
for (const m of Object.values(MAPS)) for (const o of m.objs) if (o.k === 'warpstone') {
  if (!o.land) { err(m.id + ' stone without land'); continue; }
  const { seen } = walk(m.id, o.land.x, o.land.y);
  if (!adj(seen, o.door!.x, o.door!.y) && Math.abs(o.land.x - o.door!.x) + Math.abs(o.land.y - o.door!.y) !== 1) err(m.id + ' stone unreachable');
  for (const w of m.warps) if (!seen.has(w.x + ',' + w.y)) err(m.id + ' from stone: warp ' + w.x + ',' + w.y + ' unreachable');
}
console.log('stones:', Object.values(MAPS).filter((m) => m.objs.some((o) => o.k === 'warpstone')).map((m) => m.id).join(' '));
// ルートの むき
const dir = (m: string, to: string) => { const w = MAPS[m].warps.filter((w) => w.to === to); const W = MAPS[m].rows[0].length, H = MAPS[m].rows.length; return w.map((w) => w.y === 0 ? 'N' : w.y === H - 1 ? 'S' : w.x === 0 ? 'W' : w.x === W - 1 ? 'E' : '?').join(''); };
for (const [a, b] of [['town', 'route_n'], ['route_n', 'town'], ['route_n', 'mori_town'], ['mori_town', 'route_n'], ['mori_town', 'mori_field'], ['mori_field', 'mori_town'],
  ['town', 'route_e'], ['route_e', 'town'], ['route_e', 'sabaku_town'], ['sabaku_town', 'route_e'], ['sabaku_town', 'sabaku_field'], ['sabaku_field', 'sabaku_town'],
  ['town', 'route_s'], ['route_s', 'town'], ['route_s', 'umi_town'], ['umi_town', 'route_s'], ['umi_town', 'umi_field'], ['umi_field', 'umi_town'],
  ['town', 'route_w'], ['route_w', 'town'], ['route_w', 'jungle_town'], ['jungle_town', 'route_w'], ['jungle_town', 'jungle_field'], ['jungle_field', 'jungle_town']]) console.log(`${a} -> ${b}: ${dir(a, b)}`);
for (const id of ['sabaku_field', 'umi_field', 'jungle_field', 'mori_field', 'route_e', 'route_n']) { console.log(id); console.log(MAPS[id].rows.join('\n')); }
console.log(bad ? `${bad} problems` : 'all ok');
