// エリアの ボス（毒生物の 天敵）。はじめて たおすまでは つかまえられない。
import type { AreaId } from './data/species';
import { SPECIES, type Species } from './data/species';
import { makeMon, maxPP, type Mon } from './mon';
import type { Save } from './state';

export interface BossDef {
  id: string;
  name: string;
  area: AreaId | 'tower';
  moves: string[];
  intro: string[];
}

export const BOSSES: Record<string, BossDef> = {
  chimera: {
    id: 'chimera', name: 'キメラ', area: 'tower',
    moves: ['tobikakaru', 'sasoribari', 'mimisen', 'crash'],
    intro: ['タワーの てっぺんに、みたことのない {生|い}き{物|もの}が いた…', 'コブラの あたま、サソリの しっぽ、クモの あし、ヤドクガエルのような ひふ。ほんとうには いない、つくりものの {生|い}き{物|もの}だ！', 'キメラ「グオオオ……！」', 'キメラは ターンごとに タイプが かわる。つぎの タイプを みて、なかまを こうたいしよう！'],
  },
  mongoose: {
    id: 'mongoose', name: 'マングース', area: 'mori',
    moves: ['subayakami', 'hikkaku', 'kewosakadateru', 'horikaesu'],
    intro: ['マングース「キキッ！ {毒|どく}ヘビだって こわくないぞ！」', 'マングースは {毒|どく}に つよい からだを もっている。{毒|どく}が たまりにくいぞ！'],
  },
  hebikui: {
    id: 'hebikui', name: 'ヘビクイワシ', area: 'sabaku',
    moves: ['kick', 'tsutsuku', 'tsubasa', 'maiagaru'],
    intro: ['ヘビクイワシが ながい あしで じめんを けった！', 'ヘビを キックで しとめる とりだ。{爬虫類|はちゅうるい}は とくに きをつけて！'],
  },
  umigame: {
    id: 'umigame', name: 'アカウミガメ', area: 'umi',
    moves: ['kamitsuku', 'shimeageru', 'marukunaru', 'oonami'],
    intro: ['アカウミガメが うみから あがってきた！', 'カツオノエボシも へいきで たべる。こうらが かたいぞ！'],
  },
  mitsuanaguma: {
    id: 'mitsuanaguma', name: 'ミツアナグマ', area: 'jungle',
    moves: ['hikkaku', 'korogaru', 'kewosakadateru', 'tamekomu'],
    intro: ['ミツアナグマ「フーッ！」', 'コブラに かまれても へいきな、せかいで いちばん こわいもの しらずの どうぶつだ！'],
  },
};

// ボスも 生き物と おなじ しくみで うごかす（図鑑には のらない）
const BOSS_SPECIES: Species[] = [
  { id: 'b_mongoose', name: 'マングース', type: 'mam', star: 3, area: 'mori', poison: [], trait: 'dokunitsuyoi', pattern: 'A', art: 'boss:mongoose', facts: ['ヘビを たべる どうぶつ。{毒|どく}ヘビに かまれても たおれにくい。'], growth: { hp: 70, atk: 65, def: 50, spd: 70, tox: 30, res: 85 }, base: { hp: 30, atk: 8, def: 6, spd: 8, tox: 4, res: 8 } },
  { id: 'b_hebikui', name: 'ヘビクイワシ', type: 'bird', star: 3, area: 'sabaku', poison: [], trait: 'kick', pattern: 'A', art: 'boss:hebikui', facts: ['ながい あしで ヘビを けって しとめる アフリカの とり。'], growth: { hp: 65, atk: 75, def: 45, spd: 65, tox: 30, res: 70 }, base: { hp: 30, atk: 9, def: 5, spd: 8, tox: 4, res: 7 } },
  { id: 'b_umigame', name: 'アカウミガメ', type: 'rep', star: 3, area: 'umi', poison: [], trait: 'kataikoura', pattern: 'D', art: 'boss:umigame', facts: ['クラゲを たべる うみの カメ。カツオノエボシも たべてしまう。'], growth: { hp: 85, atk: 55, def: 80, spd: 30, tox: 30, res: 80 }, base: { hp: 34, atk: 7, def: 9, spd: 4, tox: 4, res: 8 } },
  { id: 'b_mitsuanaguma', name: 'ミツアナグマ', type: 'mam', star: 3, area: 'jungle', poison: [], trait: 'dokunitsuyoi', pattern: 'D', art: 'boss:mitsuanaguma', facts: ['ハチの すも コブラも おそう、こわいもの しらずの どうぶつ。'], growth: { hp: 80, atk: 70, def: 65, spd: 50, tox: 30, res: 90 }, base: { hp: 34, atk: 9, def: 8, spd: 6, tox: 4, res: 9 } },
];
BOSS_SPECIES.push({ id: 'b_chimera', name: 'キメラ', type: 'chimera', star: 3, area: 'mori', poison: ['shibire', 'chi', 'itami', 'kowashi'], trait: 'henshin', pattern: 'C', art: 'boss:chimera', facts: ['ほんとうには いない、ゲームの なかだけの {生|い}き{物|もの}。{毒|どく}の {生|い}き{物|もの}を まぜあわせて つくられた。'], growth: { hp: 95, atk: 80, def: 70, spd: 65, tox: 85, res: 90 }, base: { hp: 44, atk: 11, def: 9, spd: 8, tox: 11, res: 10 } });
for (const s of BOSS_SPECIES) SPECIES[s.id] = s;

export function bossLevel(s: Save, id: string): number {
  const rec = s.bosses[id];
  if (rec?.beaten) return rec.lv; // 再戦は はじめて たおしたときと おなじ つよさ
  if (id === 'chimera') return CHIMERA_LV;
  const n = Object.values(s.bosses).filter((b) => b.beaten).length;
  return 14 + 4 * n;
}

// ボスは HPが おおい（なかまを じゅんばんに だして たおす あいて）
export const BOSS_HP = 2.2;
export const CHIMERA_HP = 1.0;
export const CHIMERA_LV = 34; // シミュレーション：Lv30-34の なかま6ひきで 7%、Lv34-38で 45%（AIどうし）
export function bossMon(id: string, lv: number, rng: () => number = Math.random): Mon {
  const m = makeMon(`b_${id}`, lv, rng, { noGender: true });
  m.stats.hp = Math.round(m.stats.hp * (id === 'chimera' ? CHIMERA_HP : BOSS_HP));
  m.hp = m.stats.hp;
  m.moves = BOSSES[id].moves.map((mv) => ({ id: mv, pp: 0 }));
  for (const mv of m.moves) mv.pp = maxPP(m, mv.id);
  return m;
}

// つかまえた ボスは ふつうの HPに もどす
export function tameBoss(m: Mon): void {
  const id = m.sp.slice(2);
  m.stats.hp = Math.round(m.stats.hp / (id === 'chimera' ? CHIMERA_HP : BOSS_HP));
  m.hp = Math.min(m.hp, m.stats.hp);
}

export function makeBoss(s: Save, id: string): Mon {
  const lv = bossLevel(s, id);
  return bossMon(id, lv);
}

// エリアの 野生の レベル（強さの段階と、たおした ボスの数で きまる）
export function areaLevels(s: Save, area: AreaId, dungeon: boolean): [number, number] {
  const n = Object.values(s.bosses).filter((b) => b.beaten).length;
  const stage = s.stage[area];
  let lo = stage === 2 ? 12 + 4 * n : 8 + 4 * n;
  if (dungeon) lo += 2;
  return [lo, lo + 4];
}

// 野原の 野生の レベル（たおした ボスの 数で 上がる）
export function routeLevels(s: Save): [number, number] {
  const n = Object.values(s.bosses).filter((b) => b.beaten).length;
  return [3 + 3 * n, 7 + 3 * n];
}

// ★ごとの 出やすさ
export function starRoll(stage: 1 | 2, dungeon: boolean): 1 | 2 | 3 {
  const t = stage === 1 ? (dungeon ? [70, 27, 3] : [85, 14, 1]) : dungeon ? [45, 42, 13] : [60, 33, 7];
  const r = Math.random() * 100;
  return r < t[0] ? 1 : r < t[0] + t[1] ? 2 : 3;
}
