// 東：さばく ／ 南：うみ ／ 西：ジャングル の マップ。
// 'd' すな  ':' かれくさ（さばくの 生き物が いる）  'k' いしの かべ（とおれない）
import type { GameMap } from './maps';

function grid(w: number, h: number, fill = '.'): string[][] {
  return Array.from({ length: h }, () => Array.from({ length: w }, () => fill));
}
function rect(g: string[][], x0: number, y0: number, x1: number, y1: number, c: string): void {
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (g[y]?.[x] !== undefined) g[y][x] = c;
}
function border(g: string[][], c: string, gates: [number, number][], gateFill = '_'): void {
  const h = g.length;
  const w = g[0].length;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (x === 0 || y === 0 || x === w - 1 || y === h - 1) g[y][x] = c;
  for (const [x, y] of gates) g[y][x] = gateFill;
}
const rows = (g: string[][]) => g.map((r) => r.join(''));

interface AreaCfg {
  id: 'sabaku' | 'umi' | 'jungle';
  label: string; // {東|ひがし}：さばく
  townName: string;
  dunName: string;
  boss: string;
  bossName: string;
  theme: 'desert' | 'beach' | 'jungle';
  back: { to: string; tx: number; ty: number; dir: 0 | 1 | 2 | 3 }[]; // 町の みなみの 出口の もどりさき
  hint: string[];
}

function areaTown(c: AreaCfg): GameMap {
  const g = grid(16, 16);
  border(g, '#', [[7, 0], [8, 0], [7, 15], [8, 15]]);
  rect(g, 7, 1, 8, 14, '_');
  rect(g, 3, 7, 13, 7, '_');
  rect(g, 9, 13, 14, 13, '_');
  for (const x of [10, 11, 13, 14]) g[12][x] = 'x';
  for (const [x, y] of [[2, 12], [5, 13], [10, 3]]) g[y][x] = 'f';
  return {
    id: `${c.id}_town`, name: c.townName, area: c.id, rows: rows(g), town: true, bg: c.theme, theme: c.theme, heal: { x: 3, y: 7 },
    objs: [
      { k: 'house1', x: 0.6, y: 1.9, solid: [1, 2, 5, 4], door: { x: 3, y: 6, act: 'heal' } },
      { k: 'house2', x: 10.6, y: 1.9, solid: [11, 2, 5, 4], door: { x: 13, y: 6, act: 'box' } },
      { k: 'stall', x: 10, y: 7.5, solid: [10, 8, 5, 4] },
      { k: 'sign', x: 6, y: 12, solid: [6, 12, 1, 1], text: [`かんばん「${c.townName}」`, `きたへ すすむと ${c.label}。おくの「${c.dunName}」に ${c.bossName}が いるらしい。`] },
    ],
    npcs: [
      { id: 'shop', x: 12, y: 12, dir: 0, look: 'hue-rotate(140deg)', act: 'shop' },
      { id: 'old', x: 4, y: 10, dir: 1, look: 'hue-rotate(60deg) brightness(.8)', talk: c.hint },
    ],
    warps: [
      { x: 7, y: 15, to: c.back[0].to, tx: c.back[0].tx, ty: c.back[0].ty, dir: c.back[0].dir },
      { x: 8, y: 15, to: c.back[1].to, tx: c.back[1].tx, ty: c.back[1].ty, dir: c.back[1].dir },
      { x: 7, y: 0, to: `${c.id}_field`, tx: 10, ty: 26, dir: 2 },
      { x: 8, y: 0, to: `${c.id}_field`, tx: 11, ty: 26, dir: 2 },
    ],
  };
}

function desertField(): string[][] {
  const g = grid(22, 28, 'd');
  border(g, '#', [[10, 27], [11, 27]], 'd');
  rect(g, 10, 4, 11, 26, '_');
  rect(g, 2, 2, 8, 7, ':');
  rect(g, 14, 3, 19, 9, ':');
  rect(g, 2, 11, 7, 16, ':');
  rect(g, 14, 13, 20, 18, ':');
  rect(g, 2, 20, 8, 25, ':');
  rect(g, 14, 22, 19, 25, ':');
  rect(g, 16, 10, 18, 11, '~'); // オアシス
  for (const [x, y] of [[1, 9], [8, 10], [12, 11], [9, 15], [13, 20], [8, 18], [20, 11], [5, 18]]) g[y][x] = '#';
  g[14][12] = 'r';
  g[8][12] = 'r';
  return g;
}
function beachField(): string[][] {
  const g = grid(22, 28, 'd');
  border(g, '#', [[10, 27], [11, 27]], 'd');
  rect(g, 10, 4, 11, 26, '_');
  rect(g, 14, 1, 20, 26, '~'); // ふかい うみ
  rect(g, 13, 2, 16, 25, '='); // あさせ
  rect(g, 2, 3, 7, 8, ',');
  rect(g, 2, 13, 6, 18, ',');
  rect(g, 2, 21, 7, 25, ',');
  rect(g, 13, 10, 13, 13, 'd');
  for (const [x, y] of [[1, 10], [8, 11], [8, 19], [1, 20]]) g[y][x] = '#';
  g[16][8] = 'r';
  return g;
}
function jungleField(): string[][] {
  const g = grid(22, 28);
  border(g, '#', [[10, 27], [11, 27]]);
  rect(g, 10, 4, 11, 26, '_');
  rect(g, 2, 2, 8, 8, ',');
  rect(g, 14, 2, 20, 8, ',');
  rect(g, 2, 11, 8, 17, ',');
  rect(g, 14, 12, 20, 17, ',');
  rect(g, 2, 20, 8, 25, ',');
  rect(g, 14, 20, 20, 25, ',');
  rect(g, 1, 18, 20, 19, '~'); // 川
  rect(g, 1, 18, 20, 18, 'w');
  rect(g, 10, 18, 11, 19, '_'); // はし
  for (const [x, y] of [[9, 8], [12, 6], [9, 13], [12, 14], [13, 9], [8, 10], [12, 22], [9, 23], [13, 25]]) g[y][x] = '#';
  return g;
}

function areaField(c: AreaCfg): GameMap {
  const g = c.theme === 'desert' ? desertField() : c.theme === 'beach' ? beachField() : jungleField();
  return {
    id: `${c.id}_field`, name: c.label, area: c.id, rows: rows(g), bg: c.theme, theme: c.theme,
    wild: { pool: c.id },
    objs: [
      { k: 'cave', x: 9.5, y: 0.6, solid: [10, 1, 2, 2], door: { x: 10, y: 3, act: `go:${c.id}_d1:9:18:2` } },
      { k: 'sign', x: 12, y: 24, solid: [12, 24, 1, 1], text: [`かんばん「${c.label}」`, `みちの さきに「${c.dunName}」。なかの {生|い}き{物|もの}は すこし {強|つよ}いぞ。`] },
    ],
    npcs: [],
    warps: [
      { x: 10, y: 27, to: `${c.id}_town`, tx: 7, ty: 1, dir: 0 },
      { x: 11, y: 27, to: `${c.id}_town`, tx: 8, ty: 1, dir: 0 },
    ],
  };
}

function areaDun1(c: AreaCfg): GameMap {
  const wall = 'k';
  const g = grid(19, 20, wall);
  const floor = c.theme === 'beach' ? 'd' : 's';
  const hab = c.theme === 'beach' ? '=' : c.theme === 'desert' ? ':' : ',';
  rect(g, 8, 15, 10, 18, floor);
  rect(g, 3, 13, 15, 15, floor);
  rect(g, 3, 4, 5, 13, hab);
  rect(g, 13, 6, 15, 13, hab);
  rect(g, 3, 3, 15, 5, floor);
  rect(g, 8, 6, 10, 9, hab);
  rect(g, 9, 1, 10, 3, floor);
  g[10][9] = floor;
  return {
    id: `${c.id}_d1`, name: `${c.dunName} 1かい`, area: c.id, rows: rows(g), bg: c.theme, theme: c.theme, dark: true,
    wild: { pool: c.id, dungeon: true },
    objs: [
      { k: 'crates', x: 3, y: 15, solid: [3, 15, 1, 1], door: { x: 3, y: 15, act: `chest:${c.id}1` } },
      { k: 'crates', x: 15, y: 4, solid: [15, 4, 1, 1], door: { x: 15, y: 4, act: `chest:${c.id}2` } },
      { k: 'cave', x: 8.5, y: -1.4, solid: [9, 0, 2, 1], door: { x: 9, y: 1, act: `go:${c.id}_d2:9:14:2` } },
    ],
    npcs: [],
    warps: [8, 9, 10].map((x) => ({ x, y: 19, to: `${c.id}_field`, tx: x < 10 ? 10 : 11, ty: 4, dir: 0 as const })),
  };
}

function areaDun2(c: AreaCfg): GameMap {
  const g = grid(19, 17, 'k');
  const floor = c.theme === 'beach' ? 'd' : 's';
  const hab = c.theme === 'beach' ? '=' : c.theme === 'desert' ? ':' : ',';
  rect(g, 6, 3, 12, 14, floor);
  rect(g, 3, 8, 15, 11, floor);
  rect(g, 3, 9, 5, 11, hab);
  rect(g, 13, 9, 15, 11, hab);
  rect(g, 8, 15, 10, 16, floor);
  return {
    id: `${c.id}_d2`, name: `${c.dunName} 2かい`, area: c.id, rows: rows(g), bg: c.theme, theme: c.theme, dark: true,
    wild: { pool: c.id, dungeon: true },
    objs: [
      { k: 'fountain', x: 12.5, y: 11.4, solid: [13, 12, 2, 2], door: { x: 13, y: 12, act: 'spring' } },
      { k: 'sign', x: 6, y: 12, solid: [6, 12, 1, 1], text: [`「この おくに ボスの ${c.bossName}が いる。いずみで なかまを げんきに してから いこう！」`] },
    ],
    npcs: [{ id: 'boss', x: 9, y: 4, dir: 0, look: `boss:${c.boss}`, act: `boss:${c.boss}` }],
    warps: [8, 9, 10].map((x) => ({ x, y: 16, to: `${c.id}_d1`, tx: x < 10 ? 9 : 10, ty: 2, dir: 0 as const })),
  };
}

const CFG: AreaCfg[] = [
  {
    id: 'sabaku', label: '{東|ひがし}：さばく', townName: 'さばくの{町|まち}', dunName: 'いせき', boss: 'hebikui', bossName: 'ヘビクイワシ', theme: 'desert',
    back: [{ to: 'town', tx: 18, ty: 8, dir: 3 }, { to: 'town', tx: 18, ty: 9, dir: 3 }],
    hint: ['「ヘビクイワシは ながい あしで ヘビを けるんじゃ。{爬虫類|はちゅうるい}は にがてじゃぞ」', '「ヘビクイワシは {鳥類|ちょうるい}。クモ・サソリや {海|うみ}の{生|い}き{物|もの}の わざが よく きくはずじゃ」'],
  },
  {
    id: 'umi', label: '{南|みなみ}：うみ', townName: 'うみの{町|まち}', dunName: '{海|うみ}の どうくつ', boss: 'umigame', bossName: 'アカウミガメ', theme: 'beach',
    back: [{ to: 'field0', tx: 9, ty: 24, dir: 2 }, { to: 'field0', tx: 10, ty: 24, dir: 2 }],
    hint: ['「{海|うみ}の{生|い}き{物|もの}は あさせに いるよ。くさむらには いないんだ」', '「アカウミガメは こうらが かたい {爬虫類|はちゅうるい}。ほにゅう{類|るい}や {昆虫|こんちゅう}の わざが よく きくよ」'],
  },
  {
    id: 'jungle', label: '{西|にし}：ジャングル', townName: 'ジャングルの{町|まち}', dunName: '{滝|たき}の うらの いせき', boss: 'mitsuanaguma', bossName: 'ミツアナグマ', theme: 'jungle',
    back: [{ to: 'town', tx: 1, ty: 8, dir: 1 }, { to: 'town', tx: 1, ty: 9, dir: 1 }],
    hint: ['「ミツアナグマは コブラに かまれても へいきな こわいもの しらずじゃ」', '「ミツアナグマは ほにゅう{類|るい}。クモ・サソリや {鳥類|ちょうるい}の わざが よく きくはずじゃ」'],
  },
];

export const AREA_MAPS: GameMap[] = CFG.flatMap((c) => [areaTown(c), areaField(c), areaDun1(c), areaDun2(c)]);

// ---------------- まんなかの タワー（ボス4体を たおすと ひらく） ----------------
function tower1(): GameMap {
  const g = grid(19, 20, 'k');
  rect(g, 3, 3, 15, 17, 's');
  rect(g, 4, 5, 7, 9, ',');
  rect(g, 11, 5, 14, 9, ',');
  rect(g, 4, 12, 7, 15, ',');
  rect(g, 11, 12, 14, 15, ',');
  rect(g, 8, 18, 10, 19, 's');
  rect(g, 9, 1, 9, 2, 's');
  return {
    id: 'tower1', name: 'キメラの タワー', rows: rows(g), bg: 'tower', dark: true,
    wild: { pool: 'tower' },
    objs: [
      { k: 'cave', x: 8, y: -1.4, solid: [9, 0, 1, 1], door: { x: 9, y: 1, act: 'go:tower2:9:13:2' } },
      { k: 'fountain', x: 8.5, y: 9.6, solid: [9, 10, 2, 2], door: { x: 9, y: 10, act: 'spring' } },
    ],
    npcs: [],
    warps: [8, 9, 10].map((x) => ({ x, y: 19, to: 'town', tx: 9, ty: 7, dir: 0 as const })),
  };
}
function tower2(): GameMap {
  const g = grid(19, 16, 'k');
  rect(g, 4, 2, 14, 14, 's');
  rect(g, 8, 15, 10, 15, 's');
  return {
    id: 'tower2', name: 'タワーの てっぺん', rows: rows(g), bg: 'tower', dark: true,
    objs: [{ k: 'fountain', x: 12.5, y: 11.4, solid: [13, 12, 2, 2], door: { x: 13, y: 12, act: 'spring' } }],
    npcs: [{ id: 'boss', x: 9, y: 4, dir: 0, look: 'boss:chimera', act: 'boss:chimera' }],
    warps: [8, 9, 10].map((x) => ({ x, y: 15, to: 'tower1', tx: 9, ty: 2, dir: 0 as const })),
  };
}
export const TOWER_MAPS: GameMap[] = [tower1(), tower2()];
