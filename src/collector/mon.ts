// つかまえた 生き物 1ぴき ぶんの データと、レベルアップ・わざ・アップグレード。
import { learnset, nextLearnAfter, type LearnEntry } from './data/learnsets';
import { MOVES, type MoveDef, type StatKey } from './data/moves';
import { SPECIES, type Species } from './data/species';

export const STAT_KEYS: StatKey[] = ['hp', 'atk', 'def', 'spd', 'tox', 'res'];
export const STAT_NAMES: Record<StatKey, string> = { hp: 'HP', atk: 'こうげき', def: 'ぼうぎょ', spd: 'はやさ', tox: 'どくりょく', res: 'どくたいせい' };

// わざごとの アップグレード（わざポイントが たまると 3まいから 1まい）
export type UpId = 'pow' | 'det' | 'psn' | 'acc' | 'crit' | 'pp' | 'save' | 'fast' | 'sta' | 'long';
export const UPGRADES: Record<UpId, { name: string; desc: string; for: (m: MoveDef) => boolean }> = {
  pow: { name: 'いりょくアップ', desc: 'いりょく +15%', for: (m) => m.kind === 'atk' || m.kind === 'psn' },
  det: { name: 'きばくアップ', desc: 'いりょく +20%', for: (m) => m.kind === 'det' },
  psn: { name: 'どくアップ', desc: 'たまる{毒|どく} +1', for: (m) => m.kind === 'psn' },
  acc: { name: 'ねらいうち', desc: 'めいちゅう +5%', for: (m) => m.kind !== 'sta' && (m.acc ?? 100) < 100 },
  crit: { name: 'きゅうしょ', desc: 'きゅうしょ（ダメージ2ばい）に {当|あ}たる かくりつ +8%', for: (m) => m.kind === 'atk' },
  pp: { name: 'たくさん つかえる', desc: 'つかえる{回数|かいすう} +3', for: (m) => m.pp > 0 },
  save: { name: 'とっておき', desc: '4{回|かい}に1{回|かい}、つかっても {回数|かいすう}が へらない', for: (m) => m.pp > 0 },
  fast: { name: 'はやわざ', desc: '4{回|かい}に1{回|かい}、かならず {先|さき}に うごく', for: (m) => (m.kind === 'atk' || m.kind === 'psn') && !m.prio },
  sta: { name: 'へんかアップ', desc: '{回復|かいふく}・まもり・よわらせる こうか +30%', for: (m) => m.kind === 'sta' },
  long: { name: 'ながもち', desc: 'つづく ターン +1', for: (m) => !!(m.guard || m.regen || m.rally || m.evadeTurns || m.critUp || m.contact) },
};
export const UP_IDS = Object.keys(UPGRADES) as UpId[];
export const UP_COST = [20, 40, 70, 110, 160];
export const UP_MAX_EACH = 3;
export const UP_MAX_TOTAL = 5;
export const LV_MAX = 50;
export const EVOLVE_LV = [8, 18];

export interface MonMove {
  id: string;
  pp: number;
  wp?: number; // この わざの わざポイント
  ups?: Partial<Record<UpId, number>>;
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
  eggBonus: number; // 上がりやすさ +%
  miss: Record<StatKey, number>; // つづけて 上がらなかった回数
  fromEgg?: boolean;
  boss?: string; // ボスを つかまえたとき
}

export const spOf = (m: Mon): Species => SPECIES[m.sp];
export const stageOf = (lv: number): number => (lv >= EVOLVE_LV[1] ? 3 : lv >= EVOLVE_LV[0] ? 2 : 1);
export const expNeed = (lv: number): number => Math.floor(2.2 * lv * lv + 10);

export const upOf = (mv: MonMove | undefined, u: UpId): number => mv?.ups?.[u] ?? 0;
export const upsOnMove = (mv: MonMove): number => Object.values(mv.ups ?? {}).reduce((a, b) => a + (b ?? 0), 0);
export const upTotal = (m: Mon): number => m.moves.reduce((a, mv) => a + upsOnMove(mv), 0);

export function maxPP(m: Mon, id: string): number {
  const base = MOVES[id].pp;
  if (base === 0) return 0;
  return base + 3 * upOf(m.moves.find((x) => x.id === id), 'pp');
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
    eggBonus: opts.eggBonus ?? 0,
    miss: { hp: 0, atk: 0, def: 0, spd: 0, tox: 0, res: 0 },
  };
  while (m.lv < lv) levelUp(m, rng);
  m.moves = autoMoves(m).map((id) => ({ id, pp: 0 }));
  for (const x of m.moves) x.pp = maxPP(m, x.id);
  m.hp = m.stats.hp;
  return m;
}

// 野生（と つかまえた ばかり）の 生き物の わざ4つ：おぼえた わざから、
// いちばん つよい こうげき・いちばん つよい どく・きばく・のこりは あたらしい じゅんに えらぶ
export function autoMoves(m: Mon): string[] {
  const known: string[] = [];
  for (const e of learnsetOf(m)) if (e.lv <= m.lv && !known.includes(e.move)) known.push(e.move);
  const best = (kind: MoveDef['kind']) =>
    known
      .filter((id) => MOVES[id].kind === kind && !MOVES[id].struggle)
      .sort((x, y) => (MOVES[y].power ?? 0) * (MOVES[y].stacks ?? 1) - (MOVES[x].power ?? 0) * (MOVES[x].stacks ?? 1))[0];
  const pick: string[] = [];
  const add = (id?: string) => id && !pick.includes(id) && pick.length < 4 && pick.push(id);
  add(best('atk'));
  add(best('psn'));
  add(best('det'));
  // もう1つ こうげきが あれば それを、なければ あたらしい わざ
  add(known.filter((id) => MOVES[id].kind === 'atk' && !pick.includes(id)).pop());
  for (const id of [...known].reverse()) add(id);
  return known.filter((id) => pick.includes(id));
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

// わすれた わざの ポイントと アップグレードは きえる（そのぶん、5回の わくも あく）
export function learnMove(m: Mon, id: string, replaceIndex?: number): void {
  const mv: MonMove = { id, pp: MOVES[id].pp };
  if (m.moves.length < 4) m.moves.push(mv);
  else if (replaceIndex != null) m.moves[replaceIndex] = mv;
}

// わざポイント（わざごと）
export function nextUpCost(m: Mon, mv: MonMove): number | null {
  if (upTotal(m) >= UP_MAX_TOTAL) return null;
  const n = upsOnMove(mv);
  if (n >= UP_COST.length) return null;
  if (!upgradeOffers(mv, () => 0).length) return null;
  return UP_COST[n];
}
export function addWp(m: Mon, id: string, n: number): boolean {
  const mv = m.moves.find((x) => x.id === id);
  if (!mv) return false;
  const cost = nextUpCost(m, mv);
  if (cost == null) return false;
  mv.wp = (mv.wp ?? 0) + n;
  return mv.wp >= cost;
}
export function readyMoves(m: Mon): MonMove[] {
  return m.moves.filter((mv) => {
    const c = nextUpCost(m, mv);
    return c != null && (mv.wp ?? 0) >= c;
  });
}
export function upgradeOffers(mv: MonMove, rng: Rng = Math.random): UpId[] {
  const def = MOVES[mv.id];
  const pool = UP_IDS.filter((u) => UPGRADES[u].for(def) && upOf(mv, u) < UP_MAX_EACH);
  const out: UpId[] = [];
  while (out.length < 3 && pool.length) out.push(pool.splice(Math.floor(rng() * pool.length), 1)[0]);
  return out;
}
export function applyUpgrade(m: Mon, mv: MonMove, u: UpId): void {
  const cost = nextUpCost(m, mv);
  if (cost == null) return;
  mv.wp = (mv.wp ?? 0) - cost;
  mv.ups = { ...(mv.ups ?? {}), [u]: upOf(mv, u) + 1 };
  if (u === 'pp') mv.pp = Math.min(maxPP(m, mv.id), mv.pp + 3);
}

export function healMon(m: Mon): void {
  m.hp = m.stats.hp;
  for (const mv of m.moves) mv.pp = maxPP(m, mv.id);
}

// たまごボーナス：両親の レベル平均の 1/5 ＋ 親の ボーナスの 半分（さいだい +20）
export function eggBonusOf(a: Mon, b: Mon): number {
  return Math.min(20, Math.floor((a.lv + b.lv) / 2 / 5) + Math.floor((a.eggBonus + b.eggBonus) / 2 / 2));
}

