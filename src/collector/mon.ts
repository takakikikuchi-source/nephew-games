// つかまえた 生き物 1ぴき ぶんの データと、レベルアップ・わざ・アップグレード。
import { learnset, nextLearnAfter, type LearnEntry } from './data/learnsets';
import { MOVES, type StatKey } from './data/moves';
import { SPECIES, type Species } from './data/species';

export const STAT_KEYS: StatKey[] = ['hp', 'atk', 'def', 'spd', 'tox', 'res'];
export const STAT_NAMES: Record<StatKey, string> = { hp: 'HP', atk: 'こうげき', def: 'ぼうぎょ', spd: 'はやさ', tox: 'どくりょく', res: 'どくたいせい' };

export type UpId = 'atk' | 'psn' | 'det' | 'type' | 'acc' | 'crit' | 'spd' | 'pp' | 'sta' | 'res';
export const UPGRADES: Record<UpId, { name: string; desc: string }> = {
  atk: { name: 'こうげきアップ', desc: 'こうげきわざの いりょく +10%' },
  psn: { name: 'どくアップ', desc: 'どくわざで たまる{毒|どく} +1' },
  det: { name: 'きばくアップ', desc: 'きばくの いりょく +20%' },
  type: { name: 'タイプいっち', desc: '{自分|じぶん}と おなじ タイプの わざの いりょく +10%' },
  acc: { name: 'ねらいうち', desc: 'めいちゅう +5%' },
  crit: { name: 'きゅうしょ', desc: 'きゅうしょ（ダメージ2ばい）に {当|あ}たる かくりつ +5%' },
  spd: { name: 'すばやさ', desc: 'はやさ +10%' },
  pp: { name: 'たくさん つかえる', desc: 'すべての わざの つかえる{回数|かいすう} +20%' },
  sta: { name: 'へんかアップ', desc: 'へんかわざの {回復|かいふく}・まもり・よわらせる こうか +30%' },
  res: { name: 'どくに つよい', desc: '{自分|じぶん}が うける{毒|どく}の ダメージ −20%' },
};
export const UP_IDS = Object.keys(UPGRADES) as UpId[];
export const UP_COST = [20, 40, 70, 110, 160];
export const UP_MAX_EACH = 3;
export const LV_MAX = 50;
export const EVOLVE_LV = [8, 18];

export interface MonMove {
  id: string;
  pp: number;
}

export interface Mon {
  uid: string;
  sp: string;
  lv: number;
  exp: number;
  gender: 'm' | 'f' | null;
  stats: Record<StatKey, number>;
  hp: number;
  moves: MonMove[];
  wp: number; // わざポイント
  ups: Partial<Record<UpId, number>>;
  upCount: number;
  eggBonus: number; // 上がりやすさ +%
  miss: Record<StatKey, number>; // つづけて 上がらなかった回数
  fromEgg?: boolean;
  boss?: string; // ボスを つかまえたとき
}

export const spOf = (m: Mon): Species => SPECIES[m.sp];
export const stageOf = (lv: number): number => (lv >= EVOLVE_LV[1] ? 3 : lv >= EVOLVE_LV[0] ? 2 : 1);
export const expNeed = (lv: number): number => Math.floor(2.2 * lv * lv + 10);

export function maxPP(m: Mon, id: string): number {
  const base = MOVES[id].pp;
  if (base === 0) return 0;
  return Math.round(base * (1 + 0.2 * (m.ups.pp ?? 0)));
}

export function learnsetOf(m: Mon): LearnEntry[] {
  const s = spOf(m);
  return learnset(s.type, s.pattern, s.special);
}

let uidSeq = 0;
export function newUid(): string {
  return `m${Date.now().toString(36)}${(uidSeq++).toString(36)}${Math.floor(Math.random() * 1e4).toString(36)}`;
}

type Rng = () => number;

// 野生・ボス・たまご：レベルまで そだった すがたで つくる
export function makeMon(sp: string, lv: number, rng: Rng = Math.random, opts: { gender?: 'm' | 'f' | null; eggBonus?: number; noGender?: boolean } = {}): Mon {
  const s = SPECIES[sp];
  const m: Mon = {
    uid: newUid(),
    sp,
    lv: 1,
    exp: 0,
    gender: opts.noGender ? null : opts.gender ?? (rng() < 0.5 ? 'm' : 'f'),
    stats: { ...s.base },
    hp: s.base.hp,
    moves: [],
    wp: 0,
    ups: {},
    upCount: 0,
    eggBonus: opts.eggBonus ?? 0,
    miss: { hp: 0, atk: 0, def: 0, spd: 0, tox: 0, res: 0 },
  };
  for (const e of learnsetOf(m)) if (e.lv <= 1) addMoveAuto(m, e.move);
  while (m.lv < lv) levelUp(m, rng);
  for (const e of learnsetOf(m)) if (e.lv <= m.lv && !m.moves.some((x) => x.id === e.move)) addMoveAuto(m, e.move);
  m.hp = m.stats.hp;
  return m;
}

// 野生の生き物は おぼえている わざの うち 新しい4つを もつ
function addMoveAuto(m: Mon, id: string): void {
  if (m.moves.some((x) => x.id === id)) return;
  if (m.moves.length >= 4) m.moves.shift();
  m.moves.push({ id, pp: maxPP(m, id) });
}

export interface LevelResult {
  lv: number;
  gains: Partial<Record<StatKey, number>>;
  all: boolean;
  bonus: StatKey[]; // ボーナスチャンスで 上がった
  evolved?: number; // 新しい stage
  learn: string[]; // おぼえたい わざ
}

export function growthChance(m: Mon, k: StatKey): number {
  const g = spOf(m).growth[k] + m.eggBonus;
  const miss = m.miss[k];
  const bonus = miss >= 5 ? 30 + 15 * (miss - 5) : 0;
  return Math.min(100, g + bonus);
}

export function levelUp(m: Mon, rng: Rng = Math.random): LevelResult {
  const before = stageOf(m.lv);
  m.lv++;
  const gains: Partial<Record<StatKey, number>> = {};
  const bonus: StatKey[] = [];
  for (const k of STAT_KEYS) {
    const inBonus = m.miss[k] >= 5;
    if (rng() * 100 < growthChance(m, k)) {
      gains[k] = k === 'hp' ? 3 : 1;
      if (inBonus) bonus.push(k);
      m.miss[k] = 0;
    } else m.miss[k]++;
  }
  if (Object.keys(gains).length === 0) {
    // ひとつも 上がらなかったら、どれか1つは かならず上げる
    const k = STAT_KEYS[Math.floor(rng() * STAT_KEYS.length)];
    gains[k] = k === 'hp' ? 3 : 1;
    m.miss[k] = 0;
  }
  const all = STAT_KEYS.every((k) => gains[k]);
  const after = stageOf(m.lv);
  let evolved: number | undefined;
  if (after > before) {
    evolved = after;
    for (const k of STAT_KEYS) gains[k] = (gains[k] ?? 0) + (k === 'hp' ? 5 : 2);
  }
  for (const k of STAT_KEYS) {
    const g = gains[k] ?? 0;
    m.stats[k] += g;
    if (k === 'hp') m.hp += g;
  }
  const learn = learnsetOf(m)
    .filter((e) => e.lv === m.lv)
    .map((e) => e.move);
  if (evolved) {
    const nx = nextLearnAfter(spOf(m).type, spOf(m).pattern, m.lv);
    if (nx && !learn.includes(nx.move)) learn.push(nx.move);
  }
  return { lv: m.lv, gains, all, bonus, evolved, learn: learn.filter((id) => !m.moves.some((x) => x.id === id)) };
}

export function canLearn(m: Mon, id: string): boolean {
  return !m.moves.some((x) => x.id === id);
}

export function learnMove(m: Mon, id: string, replaceIndex?: number): void {
  const mv = { id, pp: maxPP(m, id) };
  if (m.moves.length < 4) m.moves.push(mv);
  else if (replaceIndex != null) m.moves[replaceIndex] = mv;
}

// わざポイント
export function nextUpCost(m: Mon): number | null {
  return m.upCount >= UP_COST.length ? null : UP_COST[m.upCount];
}
export function addWp(m: Mon, n: number): boolean {
  if (nextUpCost(m) == null) return false;
  m.wp += n;
  return m.wp >= (nextUpCost(m) ?? Infinity);
}
export function upgradeOffers(m: Mon, rng: Rng = Math.random): UpId[] {
  const pool = UP_IDS.filter((u) => (m.ups[u] ?? 0) < UP_MAX_EACH);
  const out: UpId[] = [];
  while (out.length < 3 && pool.length) out.push(pool.splice(Math.floor(rng() * pool.length), 1)[0]);
  return out;
}
export function applyUpgrade(m: Mon, u: UpId): void {
  const cost = nextUpCost(m);
  if (cost == null) return;
  m.wp -= cost;
  m.upCount++;
  m.ups[u] = (m.ups[u] ?? 0) + 1;
  if (u === 'pp') for (const mv of m.moves) mv.pp = Math.min(maxPP(m, mv.id), mv.pp + Math.ceil(MOVES[mv.id].pp * 0.2));
}

export function healMon(m: Mon): void {
  m.hp = m.stats.hp;
  for (const mv of m.moves) mv.pp = maxPP(m, mv.id);
}

// たまごボーナス：両親の レベル平均の 1/5 ＋ 親の ボーナスの 半分（さいだい +20）
export function eggBonusOf(a: Mon, b: Mon): number {
  return Math.min(20, Math.floor((a.lv + b.lv) / 2 / 5) + Math.floor((a.eggBonus + b.eggBonus) / 2 / 2));
}
