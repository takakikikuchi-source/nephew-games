// マップ。1マス16ドット。文字で地面を書き、建物・人・出口は べつに ならべる。
// '.' くさ  ',' くさむら（生き物がいる）  '_' みち  's' いしだたみ  '~' みず（とおれない）
// '=' あさせ（うみの生き物がいる）  '#' き（とおれない）  'f' はな  'r' いわ（とおれない）  'x' かべ（見えない・とおれない）
import type { AreaId } from './data/species';

export type ObjKind = 'house1' | 'house2' | 'stall' | 'fountain' | 'tower' | 'cave' | 'sign' | 'crates';
export interface MapObj {
  k: ObjKind;
  x: number; // 絵の左上（マス）
  y: number;
  solid: [number, number, number, number]; // x, y, w, h（マス）
  door?: { x: number; y: number; act: string };
  text?: string[];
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
}
export interface GameMap {
  id: string;
  name: string;
  area?: AreaId | 'center';
  rows: string[];
  objs: MapObj[];
  npcs: Npc[];
  warps: Warp[];
  wild?: { lv: [number, number]; pool: 'center' | AreaId };
  heal?: { x: number; y: number }; // たおれたときに もどる ばしょ
  bg: string; // たたかいの はいけい
  town?: boolean;
}

function grid(w: number, h: number, fill = '.'): string[][] {
  return Array.from({ length: h }, () => Array.from({ length: w }, () => fill));
}
function rect(g: string[][], x0: number, y0: number, x1: number, y1: number, c: string): void {
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (g[y]?.[x] !== undefined) g[y][x] = c;
}
function border(g: string[][], gates: [number, number][]): void {
  const h = g.length;
  const w = g[0].length;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) if (x === 0 || y === 0 || x === w - 1 || y === h - 1) g[y][x] = '#';
  for (const [x, y] of gates) g[y][x] = '_';
}
const rows = (g: string[][]) => g.map((r) => r.join(''));

// ---------------- まんなかの 町 ----------------
function town(): GameMap {
  const W = 20;
  const H = 18;
  const g = grid(W, H);
  border(g, [[9, 0], [10, 0], [9, 17], [10, 17], [0, 8], [0, 9], [19, 8], [19, 9]]);
  rect(g, 6, 8, 13, 13, 's');
  rect(g, 9, 1, 10, 7, '_');
  rect(g, 9, 14, 10, 16, '_');
  rect(g, 1, 8, 5, 9, '_');
  rect(g, 14, 8, 18, 9, '_');
  rect(g, 2, 7, 3, 7, '_');
  rect(g, 16, 7, 16, 7, '_');
  for (const [x, y] of [[2, 12], [3, 13], [5, 15], [12, 2], [6, 3], [17, 15], [14, 16]]) g[y][x] = 'f';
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
      { k: 'stall', x: 14, y: 10.2, solid: [14, 11, 5, 3] },
      { k: 'crates', x: 12.4, y: 13, solid: [13, 13, 1, 1] },
      { k: 'sign', x: 11, y: 15, solid: [11, 15, 1, 1], text: ['かんばん「みなみ：まんなかの {野原|のはら}」', '{弱|よわ}い {生|い}き{物|もの}が すんでいる。まずは ここで なかまを ふやそう！'] },
    ],
    npcs: [
      { id: 'shop', x: 16, y: 14, dir: 0, look: 'hue-rotate(140deg)', act: 'shop' },
      { id: 'master', x: 7, y: 13, dir: 0, look: 'hue-rotate(60deg) saturate(.6) brightness(.9)', act: 'master' },
      { id: 'heal', x: 2, y: 7, dir: 0, look: 'hue-rotate(300deg)', act: 'heal' },
      { id: 'boxlady', x: 17, y: 7, dir: 0, look: 'hue-rotate(200deg)', act: 'box' },
      { id: 'kid', x: 5, y: 11, dir: 1, look: 'hue-rotate(250deg) saturate(1.3)', talk: ['「くさむらに いる {生|い}き{物|もの}は、ちかづくと おいかけて くるよ！」', '「よわらせて、{毒|どく}を ためると ビンで つかまえやすいんだって」'] },
      { id: 'man', x: 13, y: 6, dir: 0, look: 'hue-rotate(20deg) brightness(.85)', talk: ['「まんなかの タワーには、すごく {強|つよ}い キメラが いるらしい…」', '「4つの エリアの ボスを たおさないと、とびらは ひらかないんだ」'] },
      { id: 'gateN', x: 9, y: 1, dir: 0, look: 'hue-rotate(100deg) brightness(.8)', talk: ['「この さきは {北|きた}の もり。いまは みちを なおしているんだ。もう すこし まってね！」'] },
    ],
    warps: [
      { x: 9, y: 17, to: 'field0', tx: 9, ty: 1, dir: 0 },
      { x: 10, y: 17, to: 'field0', tx: 10, ty: 1, dir: 0 },
      { x: 9, y: 0, to: 'town', tx: 9, ty: 1, dir: 0, lock: 'みちを なおしているよ。もう すこし まってね！' },
      { x: 10, y: 0, to: 'town', tx: 10, ty: 1, dir: 0, lock: 'みちを なおしているよ。もう すこし まってね！' },
      { x: 0, y: 8, to: 'town', tx: 1, ty: 8, dir: 1, lock: '{西|にし}の ジャングルへの みちは、まだ つくっているよ。' },
      { x: 0, y: 9, to: 'town', tx: 1, ty: 9, dir: 1, lock: '{西|にし}の ジャングルへの みちは、まだ つくっているよ。' },
      { x: 19, y: 8, to: 'town', tx: 18, ty: 8, dir: 3, lock: '{東|ひがし}の さばくへの みちは、まだ つくっているよ。' },
      { x: 19, y: 9, to: 'town', tx: 18, ty: 9, dir: 3, lock: '{東|ひがし}の さばくへの みちは、まだ つくっているよ。' },
    ],
  };
}

// ---------------- まんなかの 野原（町の みなみ） ----------------
function field0(): GameMap {
  const W = 22;
  const H = 26;
  const g = grid(W, H);
  border(g, [[9, 0], [10, 0]]);
  rect(g, 9, 1, 10, 5, '_');
  rect(g, 10, 5, 10, 20, '_');
  rect(g, 2, 3, 6, 8, ',');
  rect(g, 13, 2, 19, 6, ',');
  rect(g, 2, 12, 8, 17, ',');
  rect(g, 13, 10, 19, 15, ',');
  rect(g, 4, 20, 9, 23, ',');
  rect(g, 13, 19, 16, 23, ',');
  rect(g, 17, 18, 20, 24, '~');
  rect(g, 16, 17, 20, 17, '~');
  for (const [x, y] of [[8, 9], [12, 8], [3, 10], [18, 8], [7, 19], [12, 24]]) g[y][x] = 'f';
  for (const [x, y] of [[1, 10], [1, 11], [20, 10], [11, 12], [8, 10]]) g[y][x] = '#';
  g[16][11] = 'r';
  g[9][16] = 'r';
  return {
    id: 'field0',
    name: 'まんなかの{野原|のはら}',
    area: 'center',
    rows: rows(g),
    bg: 'field',
    wild: { lv: [2, 6], pool: 'center' },
    objs: [{ k: 'sign', x: 11, y: 3, solid: [11, 3, 1, 1], text: ['かんばん「まんなかの {野原|のはら}」', 'こい みどりの くさむらに {生|い}き{物|もの}が いる。', 'たたかって よわらせたら「どうぐ」→「ビン」で つかまえよう！'] }],
    npcs: [{ id: 'girl', x: 12, y: 18, dir: 3, look: 'hue-rotate(320deg) saturate(1.4)', talk: ['「キラキラ ひかっている {生|い}き{物|もの}は ★★★！ めったに いないんだよ」'] }],
    warps: [
      { x: 9, y: 0, to: 'town', tx: 9, ty: 16, dir: 2 },
      { x: 10, y: 0, to: 'town', tx: 10, ty: 16, dir: 2 },
    ],
  };
}

export const MAPS: Record<string, GameMap> = { town: town(), field0: field0() };

export const SOLID = new Set(['#', '~', 'r', 'x']);
export const HABITAT = new Set([',', '=']);
