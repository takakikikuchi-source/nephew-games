import { AREA_MAPS, TOWER_MAPS } from './areas';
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
  wild?: { lv?: [number, number]; pool: 'center' | 'tower' | AreaId; dungeon?: boolean };
  dark?: boolean;
  theme?: 'desert' | 'beach' | 'jungle';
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
      { k: 'stall', x: 14, y: 9.5, solid: [14, 10, 5, 4] },
      { k: 'sign', x: 11, y: 15, solid: [11, 15, 1, 1], text: ['かんばん「みなみ：まんなかの {野原|のはら}」', '{弱|よわ}い {生|い}き{物|もの}が すんでいる。まずは ここで なかまを ふやそう！'] },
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
      { x: 9, y: 17, to: 'field0', tx: 9, ty: 1, dir: 0 },
      { x: 10, y: 17, to: 'field0', tx: 10, ty: 1, dir: 0 },
      { x: 12, y: 0, to: 'mori_town', tx: 7, ty: 14, dir: 2 },
      { x: 13, y: 0, to: 'mori_town', tx: 8, ty: 14, dir: 2 },
      { x: 0, y: 8, to: 'jungle_town', tx: 7, ty: 14, dir: 2 },
      { x: 0, y: 9, to: 'jungle_town', tx: 8, ty: 14, dir: 2 },
      { x: 19, y: 8, to: 'sabaku_town', tx: 7, ty: 14, dir: 2 },
      { x: 19, y: 9, to: 'sabaku_town', tx: 8, ty: 14, dir: 2 },
    ],
  };
}

// ---------------- まんなかの 野原（町の みなみ） ----------------
function field0(): GameMap {
  const W = 22;
  const H = 26;
  const g = grid(W, H);
  border(g, [[9, 0], [10, 0], [9, 25], [10, 25]]);
  rect(g, 9, 21, 10, 24, '_');
  rect(g, 9, 1, 10, 5, '_');
  rect(g, 10, 5, 10, 20, '_');
  rect(g, 2, 3, 6, 8, ',');
  rect(g, 13, 2, 19, 6, ',');
  rect(g, 2, 12, 8, 17, ',');
  rect(g, 13, 10, 19, 15, ',');
  rect(g, 4, 20, 9, 23, ',');
  rect(g, 13, 19, 16, 23, ',');
  rect(g, 17, 18, 20, 24, '~');
  rect(g, 16, 17, 20, 17, 'w');
  rect(g, 16, 18, 16, 24, 'w');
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
      { x: 9, y: 25, to: 'umi_town', tx: 7, ty: 14, dir: 2 },
      { x: 10, y: 25, to: 'umi_town', tx: 8, ty: 14, dir: 2 },
    ],
  };
}

// ---------------- 北：もり ----------------
function moriTown(): GameMap {
  const g = grid(16, 16);
  border(g, [[7, 0], [8, 0], [7, 15], [8, 15]]);
  rect(g, 7, 1, 8, 14, '_');
  rect(g, 3, 7, 13, 7, '_');
  rect(g, 9, 13, 14, 13, '_');
  for (const x of [10, 11, 13, 14]) g[12][x] = 'x';
  for (const [x, y] of [[2, 12], [5, 13], [10, 3]]) g[y][x] = 'f';
  return {
    id: 'mori_town', name: 'もりの{町|まち}', area: 'mori', rows: rows(g), town: true, bg: 'forest', heal: { x: 3, y: 7 },
    objs: [
      { k: 'house1', x: 0.6, y: 1.9, solid: [1, 2, 5, 4], door: { x: 3, y: 6, act: 'heal' } },
      { k: 'house2', x: 10.6, y: 1.9, solid: [11, 2, 5, 4], door: { x: 13, y: 6, act: 'box' } },
      { k: 'stall', x: 10, y: 7.5, solid: [10, 8, 5, 4] },
      { k: 'sign', x: 6, y: 12, solid: [6, 12, 1, 1], text: ['かんばん「もりの {町|まち}」', 'きたの もりの おくに「{大木|たいぼく}の どうくつ」が ある。', 'どうくつの いちばん おくには、マングースが いるらしい。'] },
    ],
    npcs: [
      { id: 'shop', x: 12, y: 12, dir: 0, look: 'hue-rotate(140deg)', act: 'shop' },
      { id: 'old', x: 4, y: 10, dir: 1, look: 'hue-rotate(60deg) brightness(.8)', talk: ['「マングースは ヘビの {毒|どく}に つよいんじゃ。{毒|どく}が たまりにくいぞ」', '「マングースは ほにゅう{類|るい}。クモ・サソリや {鳥|とり}の わざが よく きくはずじゃ」'] },
    ],
    warps: [
      { x: 7, y: 15, to: 'town', tx: 12, ty: 1, dir: 0 },
      { x: 8, y: 15, to: 'town', tx: 13, ty: 1, dir: 0 },
      { x: 7, y: 0, to: 'mori_field', tx: 10, ty: 26, dir: 2 },
      { x: 8, y: 0, to: 'mori_field', tx: 11, ty: 26, dir: 2 },
    ],
  };
}

function moriField(): GameMap {
  const g = grid(22, 28);
  border(g, [[10, 27], [11, 27]]);
  rect(g, 10, 4, 11, 26, '_');
  rect(g, 2, 2, 8, 7, ',');
  rect(g, 14, 3, 19, 9, ',');
  rect(g, 2, 11, 7, 16, ',');
  rect(g, 14, 13, 20, 18, ',');
  rect(g, 2, 20, 8, 25, ',');
  rect(g, 14, 22, 19, 25, ',');
  rect(g, 3, 9, 6, 10, '~');
  rect(g, 3, 9, 6, 9, 'w');
  rect(g, 16, 19, 19, 20, '~');
  rect(g, 16, 19, 19, 19, 'w');
  for (const [x, y] of [[1, 9], [8, 10], [8, 11], [9, 15], [12, 11], [13, 12], [12, 20], [9, 21], [13, 7], [8, 17], [1, 18], [20, 11]]) g[y][x] = '#';
  for (const [x, y] of [[12, 16], [9, 8], [5, 18]]) g[y][x] = 'f';
  g[14][12] = 'r';
  return {
    id: 'mori_field', name: '{北|きた}：もり', area: 'mori', rows: rows(g), bg: 'forest',
    wild: { pool: 'mori' },
    objs: [
      { k: 'cave', x: 9.5, y: 0.6, solid: [10, 1, 2, 2], door: { x: 10, y: 3, act: 'go:mori_d1:9:18:2' } },
      { k: 'sign', x: 12, y: 24, solid: [12, 24, 1, 1], text: ['かんばん「{北|きた}：もり」', 'みちの さきに「{大木|たいぼく}の どうくつ」。', 'どうくつの なかの {生|い}き{物|もの}は、すこし {強|つよ}いぞ。'] },
    ],
    npcs: [{ id: 'boy', x: 12, y: 18, dir: 3, look: 'hue-rotate(200deg)', talk: ['「もりには {虫|むし}や クモが いっぱい！ {両生類|りょうせいるい}の わざが よく きくよ」'] }],
    warps: [
      { x: 10, y: 27, to: 'mori_town', tx: 7, ty: 1, dir: 0 },
      { x: 11, y: 27, to: 'mori_town', tx: 8, ty: 1, dir: 0 },
    ],
  };
}

function moriDungeon1(): GameMap {
  const g = grid(19, 20, '#');
  rect(g, 8, 15, 10, 18, '_');
  rect(g, 3, 13, 15, 15, '_');
  rect(g, 3, 4, 5, 13, ',');
  rect(g, 13, 6, 15, 13, ',');
  rect(g, 3, 3, 15, 5, '_');
  rect(g, 8, 6, 10, 9, ',');
  rect(g, 9, 1, 10, 3, '_');
  g[10][9] = '_';
  return {
    id: 'mori_d1', name: '{大木|たいぼく}の どうくつ 1かい', area: 'mori', rows: rows(g), bg: 'forest', dark: true,
    wild: { pool: 'mori', dungeon: true },
    objs: [
      { k: 'crates', x: 3, y: 15, solid: [3, 15, 1, 1], door: { x: 3, y: 15, act: 'chest:mori1' } },
      { k: 'crates', x: 15, y: 4, solid: [15, 4, 1, 1], door: { x: 15, y: 4, act: 'chest:mori2' } },
      { k: 'cave', x: 8.5, y: -1.4, solid: [9, 0, 2, 1], door: { x: 9, y: 1, act: 'go:mori_d2:9:14:2' } },
    ],
    npcs: [],
    warps: [{ x: 9, y: 19, to: 'mori_field', tx: 10, ty: 4, dir: 0 }, { x: 8, y: 19, to: 'mori_field', tx: 10, ty: 4, dir: 0 }, { x: 10, y: 19, to: 'mori_field', tx: 11, ty: 4, dir: 0 }],
  };
}

function moriDungeon2(): GameMap {
  const g = grid(19, 17, '#');
  rect(g, 6, 3, 12, 14, '_');
  rect(g, 3, 8, 15, 11, '_');
  rect(g, 3, 9, 5, 11, ',');
  rect(g, 13, 9, 15, 11, ',');
  rect(g, 8, 15, 10, 16, '_');
  return {
    id: 'mori_d2', name: '{大木|たいぼく}の どうくつ 2かい', area: 'mori', rows: rows(g), bg: 'forest', dark: true,
    wild: { pool: 'mori', dungeon: true },
    objs: [
      { k: 'fountain', x: 12.5, y: 11.4, solid: [13, 12, 2, 2], door: { x: 13, y: 12, act: 'spring' } },
      { k: 'sign', x: 6, y: 12, solid: [6, 12, 1, 1], text: ['「この おくに ボスの マングースが いる。いずみで なかまを げんきに してから いこう！」'] },
    ],
    npcs: [{ id: 'boss', x: 9, y: 4, dir: 0, look: 'boss:mongoose', act: 'boss:mongoose' }],
    warps: [{ x: 8, y: 16, to: 'mori_d1', tx: 9, ty: 2, dir: 0 }, { x: 9, y: 16, to: 'mori_d1', tx: 9, ty: 2, dir: 0 }, { x: 10, y: 16, to: 'mori_d1', tx: 10, ty: 2, dir: 0 }],
  };
}

export const MAPS: Record<string, GameMap> = { town: town(), field0: field0(), mori_town: moriTown(), mori_field: moriField(), mori_d1: moriDungeon1(), mori_d2: moriDungeon2() };
for (const m of [...AREA_MAPS, ...TOWER_MAPS]) MAPS[m.id] = m;

export const SOLID = new Set(['#', '~', 'r', 'x', 'k']);
export const HABITAT = new Set([',', '=', 'w', ':']);
