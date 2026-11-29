import { border, rect, rows, grid } from './mapkit';
import { buildWorld } from './world';
// マップ。1マス16ドット。文字で地面を書き、建物・人・出口は べつに ならべる。
// '.' くさ  ',' くさむら（生き物がいる）  '_' みち  's' いしだたみ  '~' みず（とおれない）
// '=' あさせ（うみの生き物がいる）  'w' 川や池の あさせ  '#' き（とおれない）  'f' はな  'r' いわ（とおれない）  'x' かべ（見えない・とおれない）
// 'd' すな  ':' かれくさ（生き物がいる）  'k' いしの かべ  'b' しげみ（とおれない）
import type { AreaId } from './data/species';

export type ObjKind = 'house1' | 'house2' | 'stall' | 'fountain' | 'tower' | 'cave' | 'sign' | 'crates' | 'log' | 'stump' | 'warpstone';
export interface MapObj {
  k: ObjKind;
  x: number; // 絵の左上（マス）
  y: number;
  solid: [number, number, number, number]; // x, y, w, h（マス）
  door?: { x: number; y: number; act: string };
  text?: string[];
  land?: { x: number; y: number }; // ワープで ついたときに 立つ ばしょ
}
export interface Npc {
  id: string;
  x: number;
  y: number;
  dir: 0 | 1 | 2 | 3;
  look: string; // CSS filter
  talk?: string[];
  act?: string;
}
export interface Warp {
  x: number;
  y: number;
  to: string;
  tx: number;
  ty: number;
  dir: 0 | 1 | 2 | 3;
  lock?: string; // とおれないときの メッセージ
  cave?: boolean; // つくるときだけ：そとの どうくつの 入口の まえへ
}
export interface GameMap {
  id: string;
  name: string;
  area?: AreaId | 'center';
  rows: string[];
  objs: MapObj[];
  npcs: Npc[];
  warps: Warp[];
  wild?: { lv?: [number, number]; pool: 'center' | 'route' | 'tower' | AreaId; dungeon?: boolean };
  dark?: boolean;
  theme?: 'forest' | 'desert' | 'beach' | 'jungle';
  heal?: { x: number; y: number }; // たおれたときに もどる ばしょ
  bg: string; // たたかいの はいけい
  town?: boolean;
}


// ---------------- まんなかの 町 ----------------
function town(): GameMap {
  const W = 20;
  const H = 18;
  const g = grid(W, H);
  border(g, [[12, 0], [13, 0], [9, 17], [10, 17], [0, 8], [0, 9], [19, 8], [19, 9]]);
  rect(g, 6, 8, 13, 13, 's');
  rect(g, 9, 6, 10, 7, '_');
  rect(g, 12, 1, 13, 7, '_');
  rect(g, 9, 14, 10, 16, '_');
  rect(g, 1, 8, 5, 9, '_');
  rect(g, 14, 8, 18, 9, '_');
  rect(g, 2, 7, 3, 7, '_');
  rect(g, 16, 7, 16, 7, '_');
  // おみせへの みち（カウンターの まえに 立って はなしかける）
  rect(g, 11, 14, 13, 14, '_');
  rect(g, 11, 15, 18, 15, '_');
  for (const x of [14, 15, 17, 18]) g[14][x] = 'x';
  for (const [x, y] of [[2, 12], [3, 13], [5, 15], [6, 3], [14, 16]]) g[y][x] = 'f';
  return {
    id: 'town',
    name: 'まんなかの{町|まち}',
    area: 'center',
    rows: rows(g),
    town: true,
    bg: 'town',
    heal: { x: 3, y: 8 },
    objs: [
      { k: 'tower', x: 8.5, y: -0.6, solid: [8, 1, 4, 5], door: { x: 9, y: 6, act: 'tower' } },
      { k: 'house1', x: 0.6, y: 1.9, solid: [1, 2, 5, 4], door: { x: 3, y: 6, act: 'heal' } },
      { k: 'house2', x: 13.6, y: 1.9, solid: [14, 2, 5, 4], door: { x: 16, y: 6, act: 'box' } },
      { k: 'fountain', x: 8.5, y: 9.4, solid: [9, 10, 2, 2] },
      { k: 'warpstone', x: 12, y: 12, solid: [12, 12, 1, 1], door: { x: 12, y: 12, act: 'warpstone' }, land: { x: 12, y: 13 } },
      { k: 'stall', x: 14, y: 9.5, solid: [14, 10, 5, 4] },
      { k: 'sign', x: 11, y: 15, solid: [11, 15, 1, 1], text: ['かんばん「まんなかの {町|まち}」', '{北|きた}：もり　{東|ひがし}：さばく　{南|みなみ}：うみ　{西|にし}：ジャングル', 'どの {野原|のはら}にも {弱|よわ}い {生|い}き{物|もの}が すんでいる。まずは {野原|のはら}で なかまを ふやそう！'] },
    ],
    npcs: [
      { id: 'shop', x: 16, y: 14, dir: 0, look: 'hue-rotate(140deg)', act: 'shop' },
      { id: 'master', x: 7, y: 13, dir: 0, look: 'hue-rotate(60deg) saturate(.6) brightness(.9)', act: 'master' },
      { id: 'heal', x: 2, y: 7, dir: 0, look: 'hue-rotate(300deg)', act: 'heal' },
      { id: 'boxlady', x: 17, y: 7, dir: 0, look: 'hue-rotate(200deg)', act: 'box' },
      { id: 'kid', x: 5, y: 11, dir: 1, look: 'hue-rotate(250deg) saturate(1.3)', talk: ['「くさむらに いる {生|い}き{物|もの}は、ちかづくと おいかけて くるよ！」', '「よわらせて、{毒|どく}を ためると ビンで つかまえやすいんだって」'] },
      { id: 'man', x: 6, y: 6, dir: 0, look: 'hue-rotate(20deg) brightness(.85)', talk: ['「まんなかの タワーには、すごく {強|つよ}い キメラが いるらしい…」', '「4つの エリアの ボスを たおさないと、とびらは ひらかないんだ」'] },
    ],
    warps: [
      { x: 9, y: 17, to: 'route_s', tx: 9, ty: 1, dir: 0 },
      { x: 10, y: 17, to: 'route_s', tx: 10, ty: 1, dir: 0 },
      { x: 12, y: 0, to: 'route_n', tx: 10, ty: 1, dir: 0 },
      { x: 13, y: 0, to: 'route_n', tx: 9, ty: 1, dir: 0 },
      { x: 0, y: 8, to: 'route_w', tx: 9, ty: 1, dir: 0 },
      { x: 0, y: 9, to: 'route_w', tx: 10, ty: 1, dir: 0 },
      { x: 19, y: 8, to: 'route_e', tx: 10, ty: 1, dir: 0 },
      { x: 19, y: 9, to: 'route_e', tx: 9, ty: 1, dir: 0 },
    ],
  };
}

export const MAPS: Record<string, GameMap> = {};
for (const m of buildWorld([town()])) MAPS[m.id] = m;

export const SOLID = new Set(['#', '~', 'r', 'x', 'k', 'b']);
export const HABITAT = new Set([',', '=', 'w', ':']);

// セーブの ばしょが いまの マップで あるける ところか
export function posOk(p: { map: string; x: number; y: number }): boolean {
  const m = MAPS[p.map];
  if (!m) return false;
  const c = m.rows[p.y]?.[p.x];
  if (c === undefined || SOLID.has(c)) return false;
  const inObj = m.objs.some((o) => {
    const [sx, sy, w, h] = o.solid;
    return (p.x >= sx && p.x < sx + w && p.y >= sy && p.y < sy + h) || (o.door?.x === p.x && o.door?.y === p.y);
  });
  return !inObj && !m.npcs.some((n) => n.x === p.x && n.y === p.y);
}
