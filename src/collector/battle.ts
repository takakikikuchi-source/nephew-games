// たたかいの けいさん（画面とは はなして、自動テストでも使えるように）。
// 1ターンぶんの できごとを「イベント」の ならびで かえし、画面は それを じゅんばんに 見せる。
import { DETONATE_OF, MOVES, type MoveDef, type StageKey } from './data/moves';
import { SPECIES } from './data/species';
import { TRAITS, type Trait } from './data/traits';
import { TYPES, typeMult, type PoisonKind, type TypeId } from './data/types';
import { addWp, maxPP, spOf, upOf, type Mon, type UpId } from './mon';

export type Side = 'p' | 'e';
export type Rng = () => number;

export interface Fighter {
  mon: Mon;
  stages: Record<StageKey, number>;
  stacks: number;
  chiPoison: boolean; // ちのどく：毒ダメージ1.5倍
  turnsOut: number; // 場に出てからの ターン
  evadeNext: boolean;
  evadeTurns: number;
  guard: { pct: number; turns: number } | null;
  regen: { pct: number; turns: number } | null;
  rally: { mult: number; turns: number } | null;
  critUp: number;
  sleep: number;
  next: MoveDef['next'] | null;
  ambush: 0 | 1 | 2; // いわにばける：1=よける待ち 2=つぎ2倍
  charging: string | null;
  bind: { turns: number; dmg: number } | null;
  trapped: boolean;
  contact: number;
  skipNext: boolean; // しびれて うごけない
  counter: boolean;
  rollout: number;
  endureUsed: boolean;
  evadeFirstUsed: boolean;
  pinchEvadeUsed: boolean;
  absorbBoost: boolean;
  itamiCount: number;
  typeNow: TypeId; // キメラは かわる
}

export type BEvent =
  | { t: 'msg'; text: string }
  | { t: 'move'; side: Side; move: string }
  | { t: 'hit'; side: Side; dmg: number; hp: number; eff: number; crit: boolean; n?: number }
  | { t: 'miss'; side: Side }
  | { t: 'psn'; side: Side; stacks: number }
  | { t: 'tick'; side: Side; dmg: number; hp: number }
  | { t: 'heal'; side: Side; n: number; hp: number }
  | { t: 'stage'; side: Side; key: StageKey; n: number }
  | { t: 'trait'; side: Side; name: string; text: string }
  | { t: 'faint'; side: Side }
  | { t: 'type'; side: Side; type: TypeId }
  | { t: 'wp'; side: Side; ready: boolean };

// ボスの こうげきの つよさ（あそんでみて 調整）
export const BOSS_POW = 1.2;

export interface BattleOpts {
  boss?: boolean;
  chimera?: boolean;
  wild?: boolean;
}

export function newFighter(mon: Mon): Fighter {
  return {
    mon, stages: { atk: 0, def: 0, spd: 0, acc: 0, eva: 0 }, stacks: 0, chiPoison: false, turnsOut: 0,
    evadeNext: false, evadeTurns: 0, guard: null, regen: null, rally: null, critUp: 0, sleep: 0, next: null, ambush: 0,
    charging: null, bind: null, trapped: false, contact: 0, skipNext: false, counter: false, rollout: 0,
    endureUsed: false, evadeFirstUsed: false, pinchEvadeUsed: false, absorbBoost: false, itamiCount: 0,
    typeNow: spOf(mon).type,
  };
}

const traitOf = (f: Fighter): Trait | undefined => TRAITS[spOf(f.mon).trait];
const nameOf = (f: Fighter): string => spOf(f.mon).name;
const stageMul = (s: number) => (s >= 0 ? 1 + 0.25 * s : 1 / (1 + 0.25 * -s));
const clampStage = (n: number) => Math.max(-3, Math.min(3, n));
const up = (f: Fighter, id: string, u: UpId): number => upOf(f.mon.moves.find((x) => x.id === id), u);

export function effSpeed(f: Fighter): number {
  let s = f.mon.stats.spd * stageMul(f.stages.spd);
  if (traitOf(f)?.kind === 'spdUp') s *= 1.25;
  return s;
}

export class Battle {
  p: Fighter;
  e: Fighter;
  rng: Rng;
  opts: BattleOpts;
  over: Side | null = null; // かったほう
  constructor(p: Mon, e: Mon, opts: BattleOpts = {}, rng: Rng = Math.random) {
    this.p = newFighter(p);
    this.e = newFighter(e);
    this.rng = rng;
    this.opts = opts;
  }

  f(side: Side): Fighter {
    return side === 'p' ? this.p : this.e;
  }
  other(side: Side): Side {
    return side === 'p' ? 'e' : 'p';
  }

  // 出たときの 特ちょう
  entry(side: Side): BEvent[] {
    const ev: BEvent[] = [];
    const f = this.f(side);
    const o = this.f(this.other(side));
    const tr = traitOf(f);
    if (tr?.kind === 'entryAtkDown') {
      o.stages.atk = clampStage(o.stages.atk - 1);
      ev.push({ t: 'trait', side, name: tr.name, text: `${nameOf(o)}の こうげきが さがった！` }, { t: 'stage', side: this.other(side), key: 'atk', n: -1 });
    } else if (tr?.kind === 'entryAccDown') {
      o.stages.acc = clampStage(o.stages.acc - 1);
      ev.push({ t: 'trait', side, name: tr.name, text: `${nameOf(o)}の めいちゅうが さがった！` }, { t: 'stage', side: this.other(side), key: 'acc', n: -1 });
    }
    return ev;
  }

  switchIn(side: Side, mon: Mon): BEvent[] {
    const nf = newFighter(mon);
    if (side === 'p') this.p = nf;
    else this.e = nf;
    return this.entry(side);
  }

  usable(side: Side): number[] {
    const f = this.f(side);
    return f.mon.moves.map((m, i) => (m.pp > 0 || MOVES[m.id].pp === 0 ? i : -1)).filter((i) => i >= 0);
  }

  // 野生・ボスの わざえらび
  aiPick(side: Side): string {
    const f = this.f(side);
    const o = this.f(this.other(side));
    if (f.charging) return f.charging;
    const ids = this.usable(side).map((i) => f.mon.moves[i].id);
    if (!ids.length) return 'taiatari';
    const score = (id: string): number => {
      const m = MOVES[id];
      if (m.kind === 'det') return o.stacks >= 5 ? 6 : o.stacks >= 3 ? 2 : 0.2;
      if (m.kind === 'psn') return o.stacks >= 8 ? 0.4 : 2.2;
      if (m.kind === 'sta') {
        if (m.cure || m.heal || m.regen || m.sleep) return f.stacks >= 5 || f.mon.hp < f.mon.stats.hp * 0.4 ? 2 : 0.15;
        return f.turnsOut === 0 ? 0.8 : 0.25;
      }
      return 1.6 * typeMult(m.type, o.typeNow) * ((m.power ?? 40) / 50);
    };
    const w = ids.map(score);
    let r = this.rng() * w.reduce((a, b) => a + b, 0);
    for (let i = 0; i < ids.length; i++) {
      r -= w[i];
      if (r <= 0) return ids[i];
    }
    return ids[ids.length - 1];
  }

  // どちらが先に うごくか
  order(pMove: string | null, eMove: string): Side[] {
    const pr = (side: Side, id: string | null): number => {
      if (!id) return 10; // こうたい・どうぐは 先
      const f = this.f(side);
      const tr = traitOf(f)?.kind;
      if (tr === 'slowStrong') return -5;
      if (MOVES[id]?.prio || this.rng() < 0.25 * up(f, id, 'fast') || tr === 'alwaysFirst' || (tr === 'firstTurnPrio' && f.turnsOut === 0)) return 1;
      return 0;
    };
    const a = pr('p', pMove);
    const b = pr('e', eMove);
    if (a !== b) return a > b ? ['p', 'e'] : ['e', 'p'];
    const sp = effSpeed(this.p);
    const se = effSpeed(this.e);
    if (sp !== se) return sp > se ? ['p', 'e'] : ['e', 'p'];
    return this.rng() < 0.5 ? ['p', 'e'] : ['e', 'p'];
  }

  // キメラ：ターンごとに タイプが かわる（つぎの タイプは 1ターン前に わかる）
  chimeraNext: TypeId = 'rep';
  chimeraRoll(): BEvent[] {
    if (!this.opts.chimera) return [];
    const list: TypeId[] = ['rep', 'spi', 'amp'];
    const now = this.chimeraNext;
    this.e.typeNow = now;
    this.chimeraNext = list[Math.floor(this.rng() * list.length)];
    return [{ t: 'type', side: 'e', type: now }, { t: 'msg', text: `キメラの からだが ${TYPES[now].name}に かわった！ つぎは ${TYPES[this.chimeraNext].name}…` }];
  }

  // 1ターン。pMove = わざid（null なら プレイヤーは わざを つかわない：どうぐ・こうたい）
  turn(pMove: string | null, eMove: string = this.aiPick('e')): BEvent[] {
    const ev: BEvent[] = [];
    if (this.over) return ev;
    const order = this.order(pMove, eMove);
    for (const side of order) {
      const id = side === 'p' ? pMove : eMove;
      if (!id) continue;
      if (this.f(side).mon.hp <= 0 || this.f(this.other(side)).mon.hp <= 0) continue;
      ev.push(...this.act(side, id));
      if (this.over) return ev;
      // キメラの いかり：HPが半分を きると 2回うごく
      if (side === 'e' && this.opts.chimera && this.e.mon.hp > 0 && this.e.mon.hp < this.e.mon.stats.hp / 2 && this.p.mon.hp > 0) {
        ev.push({ t: 'msg', text: 'キメラは いかって もう いちど うごいた！' });
        ev.push(...this.act('e', this.aiPick('e')));
        if (this.over) return ev;
      }
    }
    for (const side of ['p', 'e'] as Side[]) {
      ev.push(...this.endOfTurn(side));
      if (this.over) return ev;
    }
    return ev;
  }

  private act(side: Side, id: string): BEvent[] {
    const ev: BEvent[] = [];
    const f = this.f(side);
    const oSide = this.other(side);
    const o = this.f(oSide);
    if (f.sleep > 0) {
      f.sleep--;
      ev.push({ t: 'msg', text: `${nameOf(f)}は ねむっている…` });
      return ev;
    }
    if (f.skipNext) {
      f.skipNext = false;
      ev.push({ t: 'msg', text: `${nameOf(f)}は しびれて うごけない！` });
      return ev;
    }
    const mv = MOVES[id] ?? MOVES.taiatari;
    // ためわざ（1ターン目）
    if (mv.charge && f.charging !== id) {
      this.spendPP(f, id);
      f.charging = id;
      f.evadeNext = true;
      const txt = mv.charge === 'fly' ? 'そらへ まいあがった！' : mv.charge === 'dig' ? 'つちに もぐった！' : 'すなに もぐった！';
      ev.push({ t: 'move', side, move: id }, { t: 'msg', text: `${nameOf(f)}は ${txt}` });
      return ev;
    }
    if (mv.charge) {
      f.charging = null;
      f.evadeNext = false;
    } else this.spendPP(f, id);
    ev.push({ t: 'move', side, move: id });
    // わざポイント（プレイヤーだけ）
    if (side === 'p' && !mv.struggle) {
      const eff = mv.kind !== 'sta' ? typeMult(mv.type, o.typeNow) : 1;
      if (addWp(f.mon, id, eff >= 2 ? 2 : 1)) ev.push({ t: 'wp', side, ready: true });
    }
    if (mv.kind === 'sta') return ev.concat(this.status(side, mv));
    return ev.concat(this.attack(side, mv));
  }

  private spendPP(f: Fighter, id: string): void {
    const m = f.mon.moves.find((x) => x.id === id);
    if (m && MOVES[id].pp > 0 && !(this.rng() < 0.25 * up(f, id, 'save'))) m.pp = Math.max(0, m.pp - 1);
  }

  private status(side: Side, mv: MoveDef): BEvent[] {
    const ev: BEvent[] = [];
    const f = this.f(side);
    const oSide = this.other(side);
    const o = this.f(oSide);
    const boost = 1 + 0.3 * up(f, mv.id, 'sta');
    const long = up(f, mv.id, 'long');
    if (mv.foe) {
      if (o.evadeNext && !mv.prio) {
        // かくれている 相手には きかない
        ev.push({ t: 'miss', side }, { t: 'msg', text: 'しかし うまく きまらなかった！' });
      } else {
        for (const [k, n] of Object.entries(mv.foe) as [StageKey, number][]) {
          const nn = Math.round(n * (boost >= 1.6 ? 1.5 : 1));
          o.stages[k] = clampStage(o.stages[k] + nn);
          ev.push({ t: 'stage', side: oSide, key: k, n: nn }, { t: 'msg', text: `${nameOf(o)}の ${STAGE_NAME[k]}が ${nn <= -2 ? 'おおきく ' : ''}さがった！` });
        }
      }
    }
    if (mv.trap) o.trapped = true;
    if (mv.self)
      for (const [k, n] of Object.entries(mv.self) as [StageKey, number][]) {
        f.stages[k] = clampStage(f.stages[k] + n);
        ev.push({ t: 'stage', side, key: k, n }, { t: 'msg', text: `${nameOf(f)}の ${STAGE_NAME[k]}が あがった！` });
      }
    if (mv.cure && f.stacks > 0) {
      f.stacks = 0;
      f.chiPoison = false;
      ev.push({ t: 'psn', side, stacks: 0 }, { t: 'msg', text: `${nameOf(f)}の {毒|どく}が きえた！` });
    }
    if (mv.heal) ev.push(...this.heal(side, Math.round(f.mon.stats.hp * mv.heal * boost)));
    if (mv.sleep) {
      ev.push(...this.heal(side, f.mon.stats.hp));
      f.stacks = 0;
      f.sleep = 2;
      ev.push({ t: 'psn', side, stacks: 0 }, { t: 'msg', text: `${nameOf(f)}は ねむりはじめた…` });
    }
    if (mv.evade) {
      f.evadeNext = true;
      ev.push({ t: 'msg', text: `${nameOf(f)}は みを かくした！` });
    }
    if (mv.evadeTurns) {
      f.evadeTurns = mv.evadeTurns + long;
      ev.push({ t: 'msg', text: `${nameOf(f)}は こうげきを よけやすく なった！` });
    }
    if (mv.ambushNext) {
      f.ambush = 1;
      f.evadeNext = true;
      ev.push({ t: 'msg', text: `${nameOf(f)}は いわに ばけた！` });
    }
    if (mv.counter) {
      f.counter = true;
      ev.push({ t: 'msg', text: `${nameOf(f)}は あなで まちぶせている！` });
    }
    if (mv.guard) {
      f.guard = { pct: Math.min(0.75, mv.guard.pct * boost), turns: mv.guard.turns + long };
      ev.push({ t: 'msg', text: `${nameOf(f)}の まもりが かたく なった！` });
    }
    if (mv.regen) {
      f.regen = { pct: mv.regen.pct * boost, turns: mv.regen.turns + long };
      ev.push({ t: 'msg', text: `${nameOf(f)}の からだが {少|すこ}しずつ なおりはじめた！` });
    }
    if (mv.rally) {
      f.rally = { ...mv.rally, turns: mv.rally.turns + long };
      ev.push({ t: 'msg', text: `なかまが あつまってきた！ こうげきが あがった！` });
    }
    if (mv.critUp) {
      f.critUp = mv.critUp + long;
      ev.push({ t: 'msg', text: `${nameOf(f)}は きあいを ためた！` });
    }
    if (mv.next) {
      f.next = mv.next;
      ev.push({ t: 'msg', text: mv.next === 'double' ? `${nameOf(f)}は ちからを ためた！` : mv.next === 'psn3' ? `${nameOf(f)}の キバに {毒|どく}が しみこんだ！` : `${nameOf(f)}は ねらいを さだめた！` });
    }
    if (mv.contact) {
      f.contact = mv.contact + long;
    }
    return ev;
  }

  private heal(side: Side, n: number): BEvent[] {
    const f = this.f(side);
    const before = f.mon.hp;
    f.mon.hp = Math.min(f.mon.stats.hp, f.mon.hp + n);
    const d = f.mon.hp - before;
    return d > 0 ? [{ t: 'heal', side, n: d, hp: f.mon.hp }] : [];
  }

  private attack(side: Side, mv: MoveDef): BEvent[] {
    const ev: BEvent[] = [];
    const f = this.f(side);
    const oSide = this.other(side);
    const o = this.f(oSide);
    const ftr = traitOf(f);
    const otr = traitOf(o);
    // めいちゅう
    const sure = f.next === 'sure' || f.next === 'sure15' || f.next === 'sure2' || ftr?.kind === 'sureHit';
    if (o.evadeNext && !sure) {
      o.evadeNext = false;
      if (o.ambush === 1) o.ambush = 2;
      ev.push({ t: 'miss', side }, { t: 'msg', text: `${nameOf(o)}は こうげきを よけた！` });
      return ev;
    }
    if (!sure && otr?.kind === 'evadeFirst' && !o.evadeFirstUsed) {
      o.evadeFirstUsed = true;
      ev.push({ t: 'trait', side: oSide, name: otr.name, text: `${nameOf(o)}は こうげきを よけた！` }, { t: 'miss', side });
      return ev;
    }
    if (!sure && otr?.kind === 'pinchEvade' && !o.pinchEvadeUsed && o.mon.hp < o.mon.stats.hp / 4) {
      o.pinchEvadeUsed = true;
      ev.push({ t: 'trait', side: oSide, name: otr.name, text: `${nameOf(o)}は しんだ ふりを して よけた！` }, { t: 'miss', side });
      return ev;
    }
    if (!sure && mv.acc != null) {
      const eva = o.stages.eva + (o.evadeTurns > 0 ? 2 : 0);
      const acc = (mv.acc + 5 * up(f, mv.id, 'acc')) * stageMul(f.stages.acc) / stageMul(eva);
      if (this.rng() * 100 >= acc) {
        ev.push({ t: 'miss', side }, { t: 'msg', text: `${nameOf(f)}の こうげきは はずれた！` });
        f.rollout = 0;
        return ev;
      }
    }
    const eff = typeMult(mv.type, o.typeNow);
    let hits = 1;
    if (mv.hits) hits = mv.hits[0] + Math.floor(this.rng() * (mv.hits[1] - mv.hits[0] + 1));
    let doubleTrait = false;
    if (hits === 1 && mv.kind === 'atk' && ftr?.kind === 'doubleHit') {
      hits = 2;
      doubleTrait = true;
    }
    let total = 0;
    let anyCrit = false;
    let n = 0;
    for (let i = 0; i < hits && o.mon.hp > 0; i++) {
      const { dmg, crit } = this.damage(f, o, mv, doubleTrait ? 0.6 : 1);
      anyCrit = anyCrit || crit;
      total += this.applyDamage(oSide, dmg, ev);
      n++;
      if (mv.kind === 'psn' && o.mon.hp > 0) ev.push(...this.addPoison(side, mv));
      if (mv.kind !== 'det' && (otr?.kind === 'contactAlways' || o.contact > 0) && f.mon.hp > 0) {
        f.stacks = Math.min(10, f.stacks + 1);
        ev.push({ t: 'psn', side, stacks: f.stacks });
        if (otr?.kind === 'contactAlways' && i === 0) ev.push({ t: 'trait', side: oSide, name: otr.name, text: `${nameOf(f)}に {毒|どく}が うつった！` });
      }
    }
    ev.push({ t: 'hit', side: oSide, dmg: total, hp: o.mon.hp, eff, crit: anyCrit, n });
    if (hits > 1) ev.push({ t: 'msg', text: `${n}{回|かい} あたった！` });
    if (anyCrit) ev.push({ t: 'msg', text: 'きゅうしょに あたった！' });
    if (eff >= 2) ev.push({ t: 'msg', text: 'こうかは ばつぐんだ！' });
    else if (eff < 1) ev.push({ t: 'msg', text: 'こうかは いまひとつだ…' });
    if (mv.kind === 'det') {
      o.stacks = 0;
      o.chiPoison = false;
      ev.push({ t: 'psn', side: oSide, stacks: 0 });
    }
    if (mv.foe && o.mon.hp > 0)
      for (const [k, v] of Object.entries(mv.foe) as [StageKey, number][]) {
        o.stages[k] = clampStage(o.stages[k] + v);
        ev.push({ t: 'stage', side: oSide, key: k, n: v }, { t: 'msg', text: `${nameOf(o)}の ${STAGE_NAME[k]}が さがった！` });
      }
    if (mv.trap) o.trapped = true;
    if (mv.bind && o.mon.hp > 0) {
      o.bind = { turns: mv.bind, dmg: Math.max(1, Math.round(total * 0.6)) };
      o.trapped = true;
    }
    if (mv.rollout) f.rollout = Math.min(4, f.rollout + 1);
    else f.rollout = 0;
    if (f.next) f.next = null;
    if (f.ambush === 2) f.ambush = 0;
    // あなで まちぶせ：やりかえす
    if (o.counter && o.mon.hp > 0 && total > 0) {
      o.counter = false;
      ev.push({ t: 'msg', text: `${nameOf(o)}の まちぶせ！ やりかえした！` });
      ev.push({ t: 'move', side: oSide, move: 'anamachi' });
      this.applyDamage(side, Math.round(total * 2), ev);
      ev.push({ t: 'hit', side, dmg: Math.round(total * 2), hp: f.mon.hp, eff: 1, crit: false });
    }
    if (side === 'p' && o.mon.hp <= 0 && !mv.struggle && addWp(f.mon, mv.id, 1)) ev.push({ t: 'wp', side, ready: true });
    if (ftr?.kind === 'koHeal' && o.mon.hp <= 0) ev.push({ t: 'trait', side, name: ftr.name, text: 'たべて げんきが でた！' }, ...this.heal(side, Math.round(f.mon.stats.hp * 0.2)));
    if (this.p.mon.hp <= 0 || this.e.mon.hp <= 0) this.checkOver(ev);
    return ev;
  }

  private damage(f: Fighter, o: Fighter, mv: MoveDef, scale: number): { dmg: number; crit: boolean } {
    const ftr = traitOf(f);
    const otr = traitOf(o);
    const lv = f.mon.lv;
    let power = mv.power ?? 0;
    if (mv.kind === 'det') {
      power = 15 + o.stacks * 18;
      if (spOf(f.mon).poison.includes('kowashi')) power *= 1.3;
      power *= 1 + 0.2 * up(f, mv.id, 'det');
    }
    if (mv.rollout) power *= 1 + 0.5 * f.rollout;
    const useTox = mv.kind === 'psn' || mv.kind === 'det';
    const A = (useTox ? f.mon.stats.tox : f.mon.stats.atk) * stageMul(useTox ? 0 : f.stages.atk);
    const D = o.mon.stats.def * stageMul(o.stages.def);
    let d = (((2 * lv) / 5 + 2) * power * (A / Math.max(1, D))) / 50 + 2;
    d *= typeMult(mv.type, o.typeNow);
    if (mv.vs && o.typeNow === mv.vs.type) d *= mv.vs.mult;
    if (ftr?.kind === 'vsType' && ftr.type && ([] as TypeId[]).concat(ftr.type).includes(o.typeNow)) d *= 1.5;
    if (ftr?.kind === 'atkMul') d *= 1.2;
    if (ftr?.kind === 'slowStrong') d *= 1.3;
    if (ftr?.kind === 'firstTurnX2' && f.turnsOut === 0) d *= 2;
    if (ftr?.kind === 'psnPower' && mv.kind === 'psn') d *= 1.5;
    if (mv.kind === 'atk' || mv.kind === 'psn') d *= 1 + 0.15 * up(f, mv.id, 'pow');
    if (f.rally) d *= f.rally.mult;
    if (f.next === 'double') d *= 2;
    if (f.next === 'sure15') d *= 1.5;
    if (f.next === 'sure2') d *= 2;
    if (f.ambush === 2) d *= 2;
    let critP = 0.06 + 0.08 * up(f, mv.id, 'crit') + (f.critUp > 0 ? 0.25 : 0) + (ftr?.kind === 'crit' ? 0.15 : 0);
    if (mv.kind === 'det') critP = 0;
    const crit = this.rng() < critP;
    if (crit) d *= 2;
    if (o.guard) d *= 1 - o.guard.pct;
    if (otr?.kind === 'dmgTaken') d *= 0.8;
    if (otr?.kind === 'pinchGuard' && o.mon.hp < o.mon.stats.hp / 3) d *= 0.5;
    if (this.opts.chimera && o === this.e) d *= 0.85;
    if (this.opts.wild && f === this.e) d *= 0.75; // 野生は すこし よわめ
    if (this.opts.boss && !this.opts.chimera && f === this.e) d *= BOSS_POW; // ボスは すこし つよめ
    d *= 0.9 + this.rng() * 0.1;
    d *= scale;
    return { dmg: Math.max(1, Math.round(d)), crit };
  }

  private applyDamage(side: Side, dmg: number, ev: BEvent[]): number {
    const f = this.f(side);
    let d = Math.min(dmg, f.mon.hp);
    if (f.mon.hp - d <= 0 && traitOf(f)?.kind === 'endure' && !f.endureUsed && f.mon.hp > 1) {
      f.endureUsed = true;
      d = f.mon.hp - 1;
      ev.push({ t: 'trait', side, name: traitOf(f)!.name, text: `${nameOf(f)}は もちこたえた！` });
    }
    f.mon.hp -= d;
    return d;
  }

  private addPoison(side: Side, mv: MoveDef): BEvent[] {
    const ev: BEvent[] = [];
    const f = this.f(side);
    const oSide = this.other(side);
    const o = this.f(oSide);
    let n = mv.stacks ?? 0;
    if (mv.steal) n = Math.min(4, Math.ceil(o.stacks / 2));
    if (traitOf(f)?.kind === 'stacksPlus') n++;
    n += up(f, mv.id, 'psn');
    if (f.absorbBoost) n++;
    if (f.next === 'psn3') n += 3;
    if (o.mon.stats.res > f.mon.stats.tox + 4 && n > 1) n--;
    if (this.opts.boss && o === this.e && n > 1 && (traitOf(o)?.kind === 'dmgTaken')) n--;
    if (n <= 0) return ev;
    const before = o.stacks;
    o.stacks = Math.min(10, o.stacks + n);
    ev.push({ t: 'psn', side: oSide, stacks: o.stacks });
    ev.push({ t: 'msg', text: o.stacks === before ? '{毒|どく}は もう これいじょう たまらない！' : `${nameOf(o)}に {毒|どく}が ${o.stacks - before} たまった！` });
    if (traitOf(o)?.kind === 'absorbPoison') o.absorbBoost = true;
    const kinds: PoisonKind[] = spOf(f.mon).poison;
    if (kinds.includes('chi')) o.chiPoison = true;
    if (kinds.includes('shibire') || mv.para) {
      const p = mv.para ? 0.5 : 0.25;
      if (this.rng() < p) {
        o.skipNext = true;
        ev.push({ t: 'msg', text: `${nameOf(o)}は しびれた！` });
      }
    }
    if (kinds.includes('itami') && o.itamiCount < 2) {
      o.itamiCount++;
      o.stages.atk = clampStage(o.stages.atk - 1);
      ev.push({ t: 'stage', side: oSide, key: 'atk', n: -1 }, { t: 'msg', text: `いたくて ${nameOf(o)}の こうげきが さがった！` });
    }
    return ev;
  }

  private endOfTurn(side: Side): BEvent[] {
    const ev: BEvent[] = [];
    const f = this.f(side);
    if (f.mon.hp <= 0) return ev;
    f.turnsOut++;
    if (f.stacks > 0) {
      // 毒の ダメージは「あいての どくりょく」と「じぶんの どくたいせい」の くらべっこ
      const tox = this.f(this.other(side)).mon.stats.tox;
      const resF = Math.max(0.35, Math.min(1.4, (1.6 * tox) / (tox + f.mon.stats.res)));
      const d = Math.max(1, Math.floor(f.mon.stats.hp * 0.03 * f.stacks * (f.chiPoison ? 1.5 : 1) * resF));
      const dd = this.applyDamage(side, d, ev);
      ev.push({ t: 'tick', side, dmg: dd, hp: f.mon.hp }, { t: 'msg', text: `${nameOf(f)}は {毒|どく}で ${dd}の ダメージ！` });
      if (f.mon.hp <= 0) {
        this.checkOver(ev);
        return ev;
      }
    }
    if (f.bind) {
      const dd = this.applyDamage(side, f.bind.dmg, ev);
      ev.push({ t: 'tick', side, dmg: dd, hp: f.mon.hp }, { t: 'msg', text: `${nameOf(f)}は しめつけられている！` });
      if (--f.bind.turns <= 0) f.bind = null;
      if (f.mon.hp <= 0) {
        this.checkOver(ev);
        return ev;
      }
    }
    if (traitOf(f)?.kind === 'regen') ev.push(...this.heal(side, Math.max(1, Math.round(f.mon.stats.hp / 16))));
    if (f.regen) {
      ev.push(...this.heal(side, Math.max(1, Math.round(f.mon.stats.hp * f.regen.pct))));
      if (--f.regen.turns <= 0) f.regen = null;
    }
    if (f.guard && --f.guard.turns <= 0) f.guard = null;
    if (f.rally && --f.rally.turns <= 0) f.rally = null;
    if (f.critUp > 0) f.critUp--;
    if (f.evadeTurns > 0) f.evadeTurns--;
    if (f.contact > 0) f.contact--;
    f.counter = false;
    return ev;
  }

  private checkOver(ev: BEvent[]): void {
    for (const side of ['e', 'p'] as Side[]) {
      const f = this.f(side);
      if (f.mon.hp <= 0) {
        ev.push({ t: 'faint', side }, { t: 'msg', text: `${side === 'e' && this.opts.wild ? 'やせいの ' : ''}${nameOf(f)}は たおれた！` });
        if (!this.over) this.over = this.other(side);
      }
    }
  }

  // プレイヤーが こうたい・どうぐ を つかった ターン
  playerSkip(): BEvent[] {
    return this.turn(null);
  }
}

const STAGE_NAME: Record<StageKey, string> = { atk: 'こうげき', def: 'ぼうぎょ', spd: 'はやさ', acc: 'めいちゅう', eva: 'すばやさ' };

// つかまえやすさ（%）：のこりHPと★で きまる表 ＋ 毒1つごとに +2%
const CATCH_TABLE: Record<1 | 2 | 3, number[]> = { 1: [20, 40, 60, 80], 2: [10, 25, 45, 65], 3: [5, 15, 30, 45] };
export function catchChance(f: Fighter, good = false, boss = false): number {
  const r = f.mon.hp / f.mon.stats.hp;
  const star = boss ? 3 : SPECIES[f.mon.sp].star;
  const row = CATCH_TABLE[star];
  const base = r > 0.5 ? row[0] : r > 0.25 ? row[1] : r > 0.1 ? row[2] : row[3];
  let p = base + Math.min(20, f.stacks * 2);
  if (good) p *= 1.5;
  return Math.min(95, Math.round(p));
}

export function struggleIfEmpty(b: Battle, side: Side): string | null {
  return b.usable(side).length === 0 ? 'taiatari' : null;
}

export function detonateOf(type: TypeId): string {
  return DETONATE_OF[type] ?? 'crash';
}

export { maxPP };
