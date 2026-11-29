// まんなかの町の まわりの せかい。
//   まんなかの町 →（野原）→ エリアの町 → エリアの モンスターエリア → ダンジョン（2かい）→ ボス
// 東へ すすめば つぎの マップには 西から 入る、のように 向きを そろえるため、
// 野原と モンスターエリアは「下から入って 上へ ぬける」形で 1つ つくり、すすむ 向きに あわせて まわす。
// 'd' すな  ':' かれくさ（さばくの 生き物）  'k' いしの かべ  'b' しげみ（とおれない）
import type { AreaId } from './data/species';
import type { GameMap, MapObj, Warp } from './maps';
import { border, dots, grid, rect, rows } from './mapkit';

type Turn = 0 | 1 | 2 | 3; // みぎまわりに 90° × n
type Way = 'n' | 'e' | 's' | 'w';
type Theme = 'forest' | 'desert' | 'beach' | 'jungle';
interface Built {
  m: GameMap;
  t: Turn;
  ground?: string;
}

const SOLIDISH = new Set(['#', '~', 'r', 'x', 'k', 'b', ',', ':', '=', 'w', 'f']);

const ROLE = {
  heal: 'hue-rotate(300deg)',
  box: 'hue-rotate(200deg)',
  shop: 'hue-rotate(140deg)',
  old: 'hue-rotate(60deg) brightness(.8)',
  spring: 'hue-rotate(170deg) saturate(.7) brightness(1.1)',
};

// ---------------- 野原（まんなかの町と エリアの町の あいだ） ----------------
// この 形は「上から入って 下へ ぬける」向き（みなみの 野原と おなじ）。
function meadowGrid(way: Way): string[][] {
  const g = grid(22, 26);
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
  dots(g, [[8, 9], [12, 8], [3, 10], [18, 8], [7, 19], [12, 24]], 'f');
  dots(g, [[1, 10], [1, 11], [20, 10], [11, 12], [8, 10]], '#');
  g[16][11] = 'r';
  g[9][16] = 'r';
  // ぬける がわ（下の ほう）を、つぎの エリアに すこし にせる
  const near = (fn: (x: number, y: number, c: string) => string | void) => {
    for (let y = 18; y <= 24; y++)
      for (let x = 1; x <= 8; x++) {
        const c = fn(x, y, g[y][x]);
        if (c) g[y][x] = c;
      }
  };
  if (way === 'e') {
    near((_x, _y, c) => (c === '.' ? 'd' : c === ',' ? ':' : c === 'f' ? 'd' : undefined));
    dots(g, [[2, 19], [8, 24], [12, 21]], 'r');
  } else if (way === 'w') {
    dots(g, [[1, 18], [2, 18], [1, 19], [3, 24], [1, 24], [2, 24], [8, 18], [12, 19], [12, 22], [3, 19]], '#');
  } else if (way === 'n') {
    dots(g, [[1, 20], [1, 21], [3, 19], [12, 20], [12, 21], [8, 24]], 'b');
    dots(g, [[2, 24], [6, 19], [3, 22]], 'f');
  } else {
    near((_x, y, c) => (y >= 23 && c === '.' ? 'd' : undefined));
  }
  return g;
}

interface RouteCfg {
  id: string;
  way: Way;
  name: string;
  back: [number, number][]; // 町の どこへ もどるか（[9,0] と [10,0] の ぶん）
  backDir: 0 | 1 | 2 | 3;
  to: string;
  fwd: [number, number][];
  fwdDir: 0 | 1 | 2 | 3;
  sign: string[];
  talk: string[];
}
const TURN: Record<Way, Turn> = { n: 0, e: 1, s: 2, w: 3 };

function route(c: RouteCfg): Built {
  const g = meadowGrid(c.way);
  return {
    t: ((TURN[c.way] + 2) % 4) as Turn,
    m: {
      id: c.id, name: c.name, area: 'center', rows: rows(g), bg: 'field',
      wild: { pool: 'route' },
      objs: [{ k: 'sign', x: 11, y: 3, solid: [11, 3, 1, 1], text: c.sign }],
      npcs: [{ id: 'girl', x: 12, y: 18, dir: 3, look: 'hue-rotate(320deg) saturate(1.4)', talk: c.talk }],
      warps: [
        { x: 9, y: 0, to: 'town', tx: c.back[0][0], ty: c.back[0][1], dir: c.backDir },
        { x: 10, y: 0, to: 'town', tx: c.back[1][0], ty: c.back[1][1], dir: c.backDir },
        { x: 9, y: 25, to: c.to, tx: c.fwd[0][0], ty: c.fwd[0][1], dir: c.fwdDir },
        { x: 10, y: 25, to: c.to, tx: c.fwd[1][0], ty: c.fwd[1][1], dir: c.fwdDir },
      ],
    },
  };
}

const NOHARA = 'まんなかの町の まわりの {野原|のはら}には、どこにでも いる {生|い}き{物|もの}が すんでいる。';
const ROUTES: RouteCfg[] = [
  {
    id: 'route_n', way: 'n', name: '{北|きた}の {野原|のはら}', back: [[13, 1], [12, 1]], backDir: 0, to: 'mori_town', fwd: [[8, 14], [7, 14]], fwdDir: 2,
    sign: ['かんばん「{北|きた}の {野原|のはら}」', 'この さきに「もりの {町|まち}」。', NOHARA],
    talk: ['「この さきは もり。ハチや クモが いっぱい いるんだって」', '「キラキラ ひかっている {生|い}き{物|もの}は ★★★！ めったに いないんだよ」'],
  },
  {
    id: 'route_e', way: 'e', name: '{東|ひがし}の {野原|のはら}', back: [[18, 9], [18, 8]], backDir: 3, to: 'sabaku_town', fwd: [[1, 9], [1, 8]], fwdDir: 1,
    sign: ['かんばん「{東|ひがし}の {野原|のはら}」', 'この さきに「さばくの {町|まち}」。', NOHARA],
    talk: ['「ひがしへ いくほど すなが ふえてくるよ。さばくは もうすぐ！」'],
  },
  {
    id: 'route_s', way: 's', name: '{南|みなみ}の {野原|のはら}', back: [[9, 16], [10, 16]], backDir: 2, to: 'umi_town', fwd: [[7, 1], [8, 1]], fwdDir: 0,
    sign: ['かんばん「{南|みなみ}の {野原|のはら}」', 'この さきに「うみの {町|まち}」。', NOHARA, 'たたかって よわらせたら「どうぐ」→「ビン」で つかまえよう！'],
    talk: ['「キラキラ ひかっている {生|い}き{物|もの}は ★★★！ めったに いないんだよ」', '「いけの みずべには イモリが いるよ」'],
  },
  {
    id: 'route_w', way: 'w', name: '{西|にし}の {野原|のはら}', back: [[1, 8], [1, 9]], backDir: 1, to: 'jungle_town', fwd: [[18, 8], [18, 9]], fwdDir: 3,
    sign: ['かんばん「{西|にし}の {野原|のはら}」', 'この さきに「ジャングルの {町|まち}」。', NOHARA],
    talk: ['「にしの ジャングルは きが いっぱいで くらいんだ。まいごに ならないでね」'],
  },
];

// ---------------- エリア ----------------
interface AreaCfg {
  id: AreaId;
  way: Way;
  label: string;
  townName: string;
  dunName: string;
  boss: string;
  bossName: string;
  theme: Theme;
  route: string; // もどる 野原
  hint: string[];
  ftalk?: string[];
}
const AREAS: AreaCfg[] = [
  {
    id: 'mori', way: 'n', label: '{北|きた}：もり', townName: 'もりの{町|まち}', dunName: '{大木|たいぼく}の どうくつ', boss: 'mongoose', bossName: 'マングース', theme: 'forest', route: 'route_n',
    hint: ['「マングースは ヘビの {毒|どく}に つよいんじゃ。{毒|どく}が たまりにくいぞ」', '「マングースは ほにゅう{類|るい}。クモ・サソリや {鳥|とり}の わざが よく きくはずじゃ」'],
    ftalk: ['「もりには {虫|むし}や クモが いっぱい！ {両生類|りょうせいるい}の わざが よく きくよ」'],
  },
  {
    id: 'sabaku', way: 'e', label: '{東|ひがし}：さばく', townName: 'さばくの{町|まち}', dunName: 'いせき', boss: 'hebikui', bossName: 'ヘビクイワシ', theme: 'desert', route: 'route_e',
    hint: ['「ヘビクイワシは ながい あしで ヘビを けるんじゃ。{爬虫類|はちゅうるい}は にがてじゃぞ」', '「ヘビクイワシは {鳥類|ちょうるい}。クモ・サソリや {海|うみ}の{生|い}き{物|もの}の わざが よく きくはずじゃ」'],
  },
  {
    id: 'umi', way: 's', label: '{南|みなみ}：うみ', townName: 'うみの{町|まち}', dunName: '{海|うみ}の どうくつ', boss: 'umigame', bossName: 'アカウミガメ', theme: 'beach', route: 'route_s',
    hint: ['「{海|うみ}の{生|い}き{物|もの}は あさせに いるよ。くさむらには いないんだ」', '「アカウミガメは こうらが かたい {爬虫類|はちゅうるい}。ほにゅう{類|るい}や {昆虫|こんちゅう}の わざが よく きくよ」'],
  },
  {
    id: 'jungle', way: 'w', label: '{西|にし}：ジャングル', townName: 'ジャングルの{町|まち}', dunName: '{滝|たき}の うらの いせき', boss: 'mitsuanaguma', bossName: 'ミツアナグマ', theme: 'jungle', route: 'route_w',
    hint: ['「ミツアナグマは コブラに かまれても へいきな こわいもの しらずじゃ」', '「ミツアナグマは ほにゅう{類|るい}。クモ・サソリや {鳥類|ちょうるい}の わざが よく きくはずじゃ」'],
  },
];
const WAY_WORD: Record<Way, string> = { n: 'きた', e: 'ひがし', s: 'みなみ', w: 'にし' };

// 町の 人（かいふく・あずけ屋・おみせ には かならず 人が いる）
function townPeople(c: AreaCfg, heal: [number, number], box: [number, number], shop: [number, number], old: [number, number]) {
  return [
    { id: 'heal', x: heal[0], y: heal[1], dir: 0 as const, look: ROLE.heal, act: 'heal' },
    { id: 'boxlady', x: box[0], y: box[1], dir: 0 as const, look: ROLE.box, act: 'box' },
    { id: 'shop', x: shop[0], y: shop[1], dir: 0 as const, look: ROLE.shop, act: 'shop' },
    { id: 'old', x: old[0], y: old[1], dir: 1 as const, look: ROLE.old, talk: c.hint },
  ];
}
function townSign(c: AreaCfg): string[] {
  return [`かんばん「${c.townName}」`, `${WAY_WORD[c.way]}へ すすむと ${c.label}。おくの「${c.dunName}」に ${c.bossName}が いるらしい。`, 'かいふくは ひだりの いえ、あずけ屋さんは みぎの いえ。'];
}

// たての 町（もり：下から入って 上へ／うみ：上から入って 下へ）
function vTown(c: AreaCfg): GameMap {
  const g = grid(16, 16);
  border(g, [[7, 0], [8, 0], [7, 15], [8, 15]]);
  rect(g, 7, 1, 8, 14, '_');
  rect(g, 3, 7, 13, 7, '_');
  rect(g, 9, 13, 14, 13, '_');
  for (const x of [10, 11, 13, 14]) g[12][x] = 'x';
  dots(g, [[2, 12], [5, 13], [10, 3]], 'f');
  if (c.theme === 'forest') dots(g, [[1, 9], [1, 10], [14, 14], [3, 14]], 'b');
  const inTop = c.way === 's';
  const field = `${c.id}_field`;
  // 町 → モンスターエリア（モンスターエリアの「下から入る」形の ざひょう）
  const toField = (x: number, y: number, fx: number): Warp => ({ x, y, to: field, tx: fx, ty: 26, dir: 2 });
  const toRoute = (x: number, y: number, rx: number): Warp => ({ x, y, to: c.route, tx: rx, ty: 24, dir: 2 });
  const warps: Warp[] = inTop
    ? [toRoute(7, 0, 9), toRoute(8, 0, 10), toField(7, 15, 11), toField(8, 15, 10)]
    : [toRoute(7, 15, 10), toRoute(8, 15, 9), toField(7, 0, 10), toField(8, 0, 11)];
  return {
    id: `${c.id}_town`, name: c.townName, area: c.id, rows: rows(g), town: true, bg: c.theme, theme: c.theme, heal: { x: 3, y: 7 },
    objs: [
      { k: 'house1', x: 0.6, y: 1.9, solid: [1, 2, 5, 4], door: { x: 3, y: 6, act: 'heal' } },
      { k: 'house2', x: 10.6, y: 1.9, solid: [11, 2, 5, 4], door: { x: 13, y: 6, act: 'box' } },
      { k: 'stall', x: 10, y: 7.5, solid: [10, 8, 5, 4] },
      { k: 'sign', x: 6, y: 12, solid: [6, 12, 1, 1], text: townSign(c) },
      { k: 'warpstone', x: 5, y: 9, solid: [5, 9, 1, 1], door: { x: 5, y: 9, act: 'warpstone' }, land: { x: 5, y: 8 } },
    ],
    npcs: townPeople(c, [2, 7], [14, 7], [12, 12], [4, 10]),
    warps,
  };
}

// よこの 町（さばく：西から入って 東へ／ジャングル：東から入って 西へ）
function hTown(c: AreaCfg): GameMap {
  const g = grid(20, 17);
  border(g, [[0, 8], [0, 9], [19, 8], [19, 9]]);
  rect(g, 1, 8, 18, 9, '_');
  rect(g, 4, 7, 4, 7, '_');
  rect(g, 15, 7, 15, 7, '_');
  rect(g, 7, 10, 7, 15, '_');
  rect(g, 7, 15, 13, 15, '_');
  for (const x of [8, 9, 11, 12]) g[14][x] = 'x';
  dots(g, [[2, 12], [16, 14], [17, 5], [3, 14]], 'f');
  if (c.theme === 'desert') dots(g, [[1, 1], [18, 1], [1, 15], [18, 15], [15, 12]], 'r');
  if (c.theme === 'jungle') dots(g, [[1, 11], [1, 12], [2, 15], [18, 11], [18, 12], [17, 15], [14, 15]], '#');
  const inLeft = c.way === 'e';
  const field = `${c.id}_field`;
  const toField = (x: number, y: number, fx: number): Warp => ({ x, y, to: field, tx: fx, ty: 26, dir: 2 });
  const toRoute = (x: number, y: number, rx: number): Warp => ({ x, y, to: c.route, tx: rx, ty: 24, dir: 2 });
  const warps: Warp[] = inLeft
    ? [toRoute(0, 8, 10), toRoute(0, 9, 9), toField(19, 8, 10), toField(19, 9, 11)]
    : [toRoute(19, 8, 9), toRoute(19, 9, 10), toField(0, 8, 11), toField(0, 9, 10)];
  return {
    id: `${c.id}_town`, name: c.townName, area: c.id, rows: rows(g), town: true, bg: c.theme, theme: c.theme, heal: { x: 4, y: 7 },
    objs: [
      { k: 'house1', x: 1.6, y: 1.9, solid: [2, 2, 5, 4], door: { x: 4, y: 6, act: 'heal' } },
      { k: 'house2', x: 12.6, y: 1.9, solid: [13, 2, 5, 4], door: { x: 15, y: 6, act: 'box' } },
      { k: 'stall', x: 8, y: 9.5, solid: [8, 10, 5, 4] },
      { k: 'sign', x: 5, y: 11, solid: [5, 11, 1, 1], text: townSign(c) },
      { k: 'warpstone', x: 3, y: 11, solid: [3, 11, 1, 1], door: { x: 3, y: 11, act: 'warpstone' }, land: { x: 3, y: 10 } },
    ],
    npcs: townPeople(c, [3, 7], [16, 7], [10, 14], [15, 11]),
    warps,
  };
}

// ---------------- モンスターエリア（下から入って、上の どうくつへ） 22×28 ----------------
function forestField(): string[][] {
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
  dots(g, [[1, 9], [8, 10], [8, 11], [9, 15], [12, 11], [13, 12], [12, 20], [9, 21], [13, 7], [8, 17], [1, 18], [20, 11]], '#');
  dots(g, [[9, 3], [9, 4], [12, 3], [12, 4], [13, 5], [8, 13], [8, 14], [13, 15], [13, 16], [9, 24], [9, 25], [12, 24], [20, 21], [1, 13]], 'b');
  dots(g, [[12, 16], [9, 8], [5, 18], [15, 11], [7, 19], [20, 10]], 'f');
  g[14][12] = 'r';
  return g;
}
function desertField(): string[][] {
  const g = grid(22, 28, 'd');
  border(g, [[10, 27], [11, 27]], '#', 'd');
  rect(g, 10, 4, 11, 26, '_');
  rect(g, 2, 2, 8, 7, ':');
  rect(g, 14, 3, 19, 9, ':');
  rect(g, 2, 11, 7, 16, ':');
  rect(g, 14, 13, 20, 18, ':');
  rect(g, 2, 20, 8, 25, ':');
  rect(g, 14, 22, 19, 25, ':');
  rect(g, 16, 10, 18, 11, '~'); // オアシス
  dots(g, [[1, 9], [8, 10], [12, 11], [9, 15], [13, 20], [8, 18], [20, 11], [5, 18]], '#');
  dots(g, [[12, 14], [12, 8], [3, 9], [9, 6], [13, 17], [19, 20]], 'r');
  return g;
}
function beachField(): string[][] {
  const g = grid(22, 28, 'd');
  border(g, [[10, 27], [11, 27]], '#', 'd');
  rect(g, 10, 4, 11, 26, '_');
  rect(g, 14, 1, 20, 26, '~'); // ふかい うみ
  rect(g, 13, 2, 16, 25, '='); // あさせ
  rect(g, 2, 3, 7, 8, ',');
  rect(g, 2, 13, 6, 18, ',');
  rect(g, 2, 21, 7, 25, ',');
  rect(g, 13, 10, 13, 13, 'd');
  dots(g, [[1, 10], [8, 11], [8, 19], [1, 20]], '#');
  dots(g, [[8, 16], [4, 10], [12, 20]], 'r');
  return g;
}
function jungleField(): string[][] {
  const g = grid(22, 28);
  border(g, [[10, 27], [11, 27]]);
  rect(g, 10, 4, 11, 26, '_');
  rect(g, 2, 2, 8, 8, ',');
  rect(g, 13, 2, 20, 8, ',');
  rect(g, 2, 10, 8, 14, ',');
  rect(g, 13, 10, 20, 14, ',');
  rect(g, 2, 21, 8, 25, ',');
  rect(g, 13, 21, 20, 25, ',');
  rect(g, 1, 16, 20, 19, '~'); // ふとい 川
  rect(g, 10, 16, 11, 19, '_'); // はし
  // みっしり しげった き（すきまから 入る）
  for (let y = 2; y <= 25; y++) {
    if (y >= 15 && y <= 20) continue;
    if (y % 3 !== 0) {
      g[y][9] = '#';
      g[y][12] = '#';
    }
  }
  dots(g, [[3, 4], [6, 7], [15, 3], [18, 6], [4, 12], [17, 11], [5, 23], [18, 24], [15, 22], [1, 9], [20, 9], [1, 15], [20, 20], [2, 20], [6, 15]], '#');
  return g;
}

function areaField(c: AreaCfg): Built {
  const g = c.theme === 'forest' ? forestField() : c.theme === 'desert' ? desertField() : c.theme === 'beach' ? beachField() : jungleField();
  const back: Warp[] =
    c.way === 'n' ? [{ x: 10, y: 27, to: `${c.id}_town`, tx: 7, ty: 1, dir: 0 }, { x: 11, y: 27, to: `${c.id}_town`, tx: 8, ty: 1, dir: 0 }]
    : c.way === 's' ? [{ x: 10, y: 27, to: `${c.id}_town`, tx: 8, ty: 14, dir: 2 }, { x: 11, y: 27, to: `${c.id}_town`, tx: 7, ty: 14, dir: 2 }]
    : c.way === 'e' ? [{ x: 10, y: 27, to: `${c.id}_town`, tx: 18, ty: 8, dir: 3 }, { x: 11, y: 27, to: `${c.id}_town`, tx: 18, ty: 9, dir: 3 }]
    : [{ x: 10, y: 27, to: `${c.id}_town`, tx: 1, ty: 9, dir: 1 }, { x: 11, y: 27, to: `${c.id}_town`, tx: 1, ty: 8, dir: 1 }];
  const objs: MapObj[] = [
    { k: 'cave', x: 9.5, y: 0.6, solid: [10, 1, 2, 2], door: { x: 10, y: 3, act: `go:${c.id}_d1:9:18:2` } },
    { k: 'sign', x: 12, y: 25, solid: [12, 25, 1, 1], text: [`かんばん「${c.label}」`, `みちの さきに「${c.dunName}」。なかの {生|い}き{物|もの}は すこし {強|つよ}いぞ。`] },
  ];
  if (c.theme === 'forest') {
    objs.push(
      { k: 'log', x: 3, y: 18, solid: [3, 18, 3, 1] },
      { k: 'log', x: 13, y: 20.0, solid: [13, 20, 3, 1] },
      { k: 'stump', x: 15.6, y: 9.6, solid: [16, 10, 2, 1] },
      { k: 'stump', x: 2.6, y: 0.9, solid: [3, 1, 2, 1] },
    );
  }
  return {
    t: TURN[c.way],
    ground: c.theme === 'desert' || c.theme === 'beach' ? 'd' : '.',
    m: {
      id: `${c.id}_field`, name: c.label, area: c.id, rows: rows(g), bg: c.theme, theme: c.theme,
      wild: { pool: c.id },
      objs,
      npcs: c.ftalk ? [{ id: 'boy', x: 12, y: 18, dir: 3, look: 'hue-rotate(200deg)', talk: c.ftalk }] : [],
      warps: back,
    },
  };
}

// ---------------- ダンジョン（なかは まわさない） ----------------
function dunLook(c: AreaCfg) {
  const forest = c.theme === 'forest';
  return {
    wall: forest ? '#' : 'k',
    floor: forest ? '_' : c.theme === 'beach' ? 'd' : 's',
    hab: c.theme === 'beach' ? '=' : c.theme === 'desert' ? ':' : ',',
  };
}
function areaDun1(c: AreaCfg): GameMap {
  const { wall, floor, hab } = dunLook(c);
  const g = grid(19, 20, wall);
  rect(g, 8, 15, 10, 18, floor);
  rect(g, 3, 13, 15, 15, floor);
  rect(g, 3, 4, 5, 13, hab);
  rect(g, 13, 6, 15, 13, hab);
  rect(g, 3, 3, 15, 5, floor);
  rect(g, 8, 6, 10, 9, hab);
  rect(g, 9, 1, 10, 3, floor);
  g[10][9] = floor;
  return {
    id: `${c.id}_d1`, name: `${c.dunName} 1かい`, area: c.id, rows: rows(g), bg: c.theme === 'forest' ? 'forest' : c.theme, theme: c.theme, dark: true,
    wild: { pool: c.id, dungeon: true },
    objs: [
      { k: 'crates', x: 3, y: 15, solid: [3, 15, 1, 1], door: { x: 3, y: 15, act: `chest:${c.id}1` } },
      { k: 'crates', x: 15, y: 4, solid: [15, 4, 1, 1], door: { x: 15, y: 4, act: `chest:${c.id}2` } },
      { k: 'cave', x: 8.5, y: -1.4, solid: [9, 0, 2, 1], door: { x: 9, y: 1, act: `go:${c.id}_d2:9:14:2` } },
    ],
    npcs: [],
    // そとの どうくつの 入口の まえに もどる（cave: まわした あとの 入口の まえ）
    warps: [8, 9, 10].map((x) => ({ x, y: 19, to: `${c.id}_field`, tx: 10, ty: 4, dir: 0 as const, cave: true })),
  };
}
function areaDun2(c: AreaCfg): GameMap {
  const { wall, floor, hab } = dunLook(c);
  const g = grid(19, 17, wall);
  rect(g, 6, 3, 12, 14, floor);
  rect(g, 3, 8, 15, 11, floor);
  rect(g, 3, 9, 5, 11, hab);
  rect(g, 13, 9, 15, 11, hab);
  rect(g, 8, 15, 10, 16, floor);
  return {
    id: `${c.id}_d2`, name: `${c.dunName} 2かい`, area: c.id, rows: rows(g), bg: c.theme === 'forest' ? 'forest' : c.theme, theme: c.theme, dark: true,
    wild: { pool: c.id, dungeon: true },
    objs: [
      { k: 'fountain', x: 12.5, y: 11.4, solid: [13, 12, 2, 2], door: { x: 13, y: 12, act: 'spring' } },
      { k: 'sign', x: 6, y: 12, solid: [6, 12, 1, 1], text: [`「この おくに ボスの ${c.bossName}が いる。いずみで なかまを げんきに してから いこう！」`] },
    ],
    npcs: [
      { id: 'boss', x: 9, y: 4, dir: 0, look: `boss:${c.boss}`, act: `boss:${c.boss}` },
      { id: 'spring', x: 12, y: 13, dir: 0, look: ROLE.spring, act: 'spring' },
    ],
    warps: [8, 9, 10].map((x) => ({ x, y: 16, to: `${c.id}_d1`, tx: x < 10 ? 9 : 10, ty: 2, dir: 0 as const })),
  };
}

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
    npcs: [{ id: 'spring', x: 11, y: 11, dir: 0, look: ROLE.spring, act: 'spring' }],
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
    npcs: [
      { id: 'boss', x: 9, y: 4, dir: 0, look: 'boss:chimera', act: 'boss:chimera' },
      { id: 'spring', x: 12, y: 13, dir: 0, look: ROLE.spring, act: 'spring' },
    ],
    warps: [8, 9, 10].map((x) => ({ x, y: 15, to: 'tower1', tx: 9, ty: 2, dir: 0 as const })),
  };
}

// ---------------- まわす ----------------
function rotPt(x: number, y: number, w: number, h: number, t: number): [number, number] {
  for (let i = 0; i < t; i++) {
    [x, y] = [h - 1 - y, x];
    [w, h] = [h, w];
  }
  return [x, y];
}
const rotDir = (d: number, t: number) => ((d + 3 * t) % 4) as 0 | 1 | 2 | 3;

interface Placed {
  w: number; // まわす まえの はば・たかさ
  h: number;
  t: Turn;
  cave?: { x: number; y: number; dir: 0 | 1 | 2 | 3 }; // どうくつから もどる ばしょ
}

function rotateOwn(b: Built): Placed {
  const m = b.m;
  const w = m.rows[0].length;
  const h = m.rows.length;
  const t = b.t;
  const info: Placed = { w, h, t };
  if (t === 0) {
    const cave = m.objs.find((o) => o.k === 'cave' && o.door?.act.startsWith('go:'));
    if (cave && m.wild && m.id.endsWith('_field')) info.cave = { x: cave.door!.x, y: cave.door!.y + 1, dir: 0 };
    return info;
  }
  const [nw, nh] = t % 2 ? [h, w] : [w, h];
  const g = grid(nw, nh);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const [nx, ny] = rotPt(x, y, w, h, t);
      g[ny][nx] = m.rows[y][x];
    }
  const P = (x: number, y: number) => rotPt(x, y, w, h, t);
  for (const wp of m.warps) [wp.x, wp.y] = P(wp.x, wp.y);
  for (const n of m.npcs) {
    [n.x, n.y] = P(n.x, n.y);
    n.dir = rotDir(n.dir, t);
  }
  const ground = b.ground ?? '.';
  for (const o of m.objs) {
    if (o.k === 'cave' && o.door) {
      const [dx, dy] = P(o.door.x, o.door.y);
      o.door = { ...o.door, x: dx, y: dy };
      o.solid = [dx, dy - 2, 2, 2];
      o.x = dx - 0.5;
      o.y = dy - 2.4;
      // どうくつの まわりを あける
      for (let y = dy - 3; y <= dy - 1; y++)
        for (let x = dx - 1; x <= dx + 2; x++) if (y > 0 && x > 0 && y < nh - 1 && x < nw - 1 && SOLIDISH.has(g[y][x])) g[y][x] = ground;
      for (let y = dy - 2; y <= dy - 1; y++) for (let x = dx; x <= dx + 1; x++) g[y][x] = ground;
      if (t === 2) {
        // 上から くるので、よこを まわって 下から 入る
        rect(g, dx - 1, dy - 3, dx - 1, dy + 1, '_');
        rect(g, dx - 1, dy + 1, dx, dy + 1, '_');
        info.cave = { x: dx, y: dy + 1, dir: 0 };
      } else if (t === 1) info.cave = { x: dx - 1, y: dy, dir: 3 };
      else info.cave = { x: dx + 1, y: dy, dir: 1 };
      continue;
    }
    const [sx, sy, sw, sh] = o.solid;
    const [ax, ay] = P(sx, sy);
    const [bx, by] = P(sx + sw - 1, sy + sh - 1);
    const x0 = Math.min(ax, bx);
    const y0 = Math.min(ay, by);
    const ox = o.x - sx;
    const oy = o.y - sy;
    o.solid = [x0, y0, Math.abs(bx - ax) + 1, Math.abs(by - ay) + 1];
    o.x = x0 + ox;
    o.y = y0 + oy;
    if (o.door) {
      const [dx, dy] = P(o.door.x, o.door.y);
      o.door = { ...o.door, x: dx, y: dy };
    }
  }
  if (m.heal) {
    const [hx, hy] = P(m.heal.x, m.heal.y);
    m.heal = { x: hx, y: hy };
  }
  m.rows = rows(g);
  return info;
}

// ほかの マップへの いきさき（まわす まえの ざひょうで かいてある）を なおす
function fixTargets(maps: GameMap[], placed: Record<string, Placed>): void {
  const fix = (to: string, x: number, y: number, d: number, cave?: boolean): [number, number, 0 | 1 | 2 | 3] => {
    const p = placed[to];
    if (!p) return [x, y, d as 0];
    if (cave && p.cave) return [p.cave.x, p.cave.y, p.cave.dir];
    const [nx, ny] = rotPt(x, y, p.w, p.h, p.t);
    return [nx, ny, rotDir(d, p.t)];
  };
  for (const m of maps) {
    for (const w of m.warps) {
      [w.tx, w.ty, w.dir] = fix(w.to, w.tx, w.ty, w.dir, w.cave);
      delete w.cave;
    }
    for (const o of m.objs) {
      if (!o.door?.act.startsWith('go:')) continue;
      const [, to, x, y, d] = o.door.act.split(':');
      const [nx, ny, nd] = fix(to, Number(x), Number(y), Number(d));
      o.door.act = `go:${to}:${nx}:${ny}:${nd}`;
    }
  }
}

// まんなかの町（まわさない）も いっしょに うけとって、いきさきを なおす
export function buildWorld(center: GameMap[]): GameMap[] {
  const built: Built[] = [
    ...center.map((m) => ({ m, t: 0 as Turn })),
    ...ROUTES.map(route),
    ...AREAS.flatMap((c) => [
      { m: c.way === 'n' || c.way === 's' ? vTown(c) : hTown(c), t: 0 as Turn },
      areaField(c),
      { m: areaDun1(c), t: 0 as Turn },
      { m: areaDun2(c), t: 0 as Turn },
    ]),
    { m: tower1(), t: 0 },
    { m: tower2(), t: 0 },
  ];
  const placed: Record<string, Placed> = {};
  for (const b of built) placed[b.m.id] = rotateOwn(b);
  const maps = built.map((b) => b.m);
  fixTargets(maps, placed);
  return maps;
}
