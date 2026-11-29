// たたかいの 画面。battle.ts の イベントを じゅんばんに 見せる。
import { rb } from '../common/text';
import { noise, tone } from '../common/sound';
import { Battle, catchChance, type BEvent, type Side } from './battle';
import { MOVES } from './data/moves';
import { SPECIES } from './data/species';
import { TRAITS } from './data/traits';
import { TYPES, typeMult } from './data/types';
import { gainExp, offerUpgrades, upgradeReady } from './growth';
import { expNeed, maxPP, spOf, stageOf, upsOnMove, type Mon } from './mon';
import { monSpriteURL } from './sprites';
import { music } from './music';
import { ITEMS, addCaught, type ItemId, type Save } from './state';
import { tameBoss } from './bosses';
import { $, chip, choose, hpColor, say, sleep, stars, type Choice } from './ui';

export type BattleResult = 'win' | 'lose' | 'run' | 'catch';
export interface BattleSetup {
  foe: Mon;
  wild: boolean;
  boss?: string; // ボスid
  bossName?: string;
  chimera?: boolean;
  canCatch?: boolean;
  bg: string;
}

const GENDER = (m: Mon) => (m.gender === 'm' ? '<span class="g m">♂</span>' : m.gender === 'f' ? '<span class="g f">♀</span>' : '');
const pips = (n: number) => `<div class="pips">${Array.from({ length: 10 }, (_, i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('')}</div>`;

export class BattleView {
  s: Save;
  setup: BattleSetup;
  b!: Battle;
  root!: HTMLElement;
  pi = 0; // いま たたかっている なかま
  used = new Set<string>(); // たたかいに 出た なかま（けいけんち）

  constructor(s: Save, setup: BattleSetup) {
    this.s = s;
    this.setup = setup;
  }

  me(): Mon {
    return this.s.party[this.pi];
  }

  async run(): Promise<BattleResult> {
    this.pi = Math.max(0, this.s.party.findIndex((m) => m.hp > 0));
    this.s.seen[this.setup.foe.sp] = 1;
    this.b = new Battle(this.me(), this.setup.foe, { wild: this.setup.wild, boss: !!this.setup.boss, chimera: this.setup.chimera });
    this.used.add(this.me().uid);
    this.build();
    music.play(this.setup.chimera ? 'chimera' : this.setup.boss ? 'boss' : 'battle');
    $('#cmd').innerHTML = '';
    await this.flash();
    this.root.hidden = false;
    await this.renderSide('e', true);
    const foeName = spOf(this.setup.foe).name;
    if (this.setup.boss) await say(`${this.setup.bossName ?? foeName}が あらわれた！`);
    else await say(`やせいの ${foeName}（${'★'.repeat(SPECIES[this.setup.foe.sp].star)}）が とびだしてきた！`);
    await this.renderSide('p', true);
    await say(`ゆけっ！ ${spOf(this.me()).name}！`, { auto: 700 });
    await this.play([...this.b.entry('e'), ...this.b.entry('p')]);
    let result: BattleResult | null = null;
    while (!result) {
      if (this.setup.chimera) await this.play(this.b.chimeraRoll());
      result = await this.playerTurn();
    }
    this.root.hidden = true;
    $('#cmd').innerHTML = '';
    return result;
  }

  build(): void {
    this.root = $('#battle');
    this.root.className = `battle bg-${this.setup.bg}`;
    this.root.innerHTML = `
      <div class="mon foe" id="b-e"><div class="plat"></div><img alt=""></div>
      <div class="mon me" id="b-p"><div class="plat"></div><img alt=""></div>
      <div class="info foe" id="i-e"></div>
      <div class="info me" id="i-p"></div>
      <div class="pop" id="b-pop" hidden></div>`;
  }

  async flash(): Promise<void> {
    const f = $('#flash');
    f.classList.remove('on');
    void f.offsetWidth;
    f.classList.add('on');
    tone(220, 0.15, 'square', 0.1);
    tone(330, 0.15, 'square', 0.1, 0.15);
    tone(440, 0.2, 'square', 0.1, 0.3);
    await sleep(700);
    f.classList.remove('on');
  }

  async renderSide(side: Side, appear = false): Promise<void> {
    const f = this.b.f(side);
    const m = f.mon;
    const el = $(side === 'e' ? '#b-e' : '#b-p');
    const img = el.querySelector('img')!;
    img.src = await monSpriteURL(m.sp, stageOf(m.lv), 64, side === 'p');
    img.className = appear ? (side === 'e' ? 'appear' : 'appear-l') : '';
    img.style.opacity = '';
    this.renderInfo(side);
  }

  // 相手の 特ちょうは、その生き物を 1回でも つかまえたことが あるときだけ わかる
  traitKnown(side: Side): boolean {
    return side === 'p' || !!this.s.caught[this.b.f(side).mon.sp];
  }

  renderInfo(side: Side): void {
    const f = this.b.f(side);
    const m = f.mon;
    const s = spOf(m);
    const tr = TRAITS[s.trait];
    const r = m.hp / m.stats.hp;
    const el = $(side === 'e' ? '#i-e' : '#i-p');
    const tname = this.traitKnown(side) ? tr?.name ?? '' : '？？？';
    el.innerHTML = rb(`<div class="nm"><b>${s.name}${GENDER(m)}</b><span>Lv${m.lv}</span></div>
      <div class="tg">${chip(f.typeNow)}${stars(this.setup.boss && side === 'e' ? 3 : s.star)}<button class="trait" data-side="${side}">✦ ${tname}</button></div>
      <div class="bar"><b>HP</b><div class="t"><i style="width:${r * 100}%;background:${hpColor(r)}"></i></div></div>
      ${side === 'p' ? `<div class="hpn">${m.hp} / ${m.stats.hp}</div>` : ''}
      <div class="bar"><b>{毒|どく}</b>${pips(f.stacks)}</div>
      ${side === 'p' ? `<div class="bar xp"><b>EXP</b><div class="t"><i style="width:${(m.exp / expNeed(m.lv)) * 100}%"></i></div></div>` : ''}`);
    el.querySelector<HTMLButtonElement>('.trait')!.onclick = () => this.popTrait(side);
  }

  popTrait(side: Side, text?: string): void {
    const s = spOf(this.b.f(side).mon);
    const tr = TRAITS[s.trait];
    const p = $('#b-pop');
    p.hidden = false;
    p.className = `pop ${side}`;
    p.innerHTML = this.traitKnown(side)
      ? rb(`✦ ${tr?.name}<small>${text ?? tr?.desc ?? ''}</small>`)
      : rb(`✦ ？？？<small>つかまえたことが ないので、まだ わからない</small>`);
    p.style.animation = 'none';
    void p.offsetWidth;
    p.style.animation = '';
    clearTimeout((p as unknown as { _t?: number })._t);
    (p as unknown as { _t?: number })._t = window.setTimeout(() => (p.hidden = true), 2200);
  }

  anim(side: Side, cls: string, ms: number): Promise<void> {
    const img = $(side === 'e' ? '#b-e img' : '#b-p img');
    img.classList.remove(cls);
    void img.offsetWidth;
    img.classList.add(cls);
    return sleep(ms).then(() => img.classList.remove(cls));
  }

  async play(ev: BEvent[]): Promise<void> {
    for (const e of ev) {
      switch (e.t) {
        case 'msg':
          await say(e.text, { auto: 900 });
          break;
        case 'move': {
          const mv = MOVES[e.move];
          void this.anim(e.side, e.side === 'p' ? 'lunge-r' : 'lunge-l', 280);
          tone(mv.kind === 'psn' ? 300 : 500, 0.08, 'square', 0.08);
          await say(`${spOf(this.b.f(e.side).mon).name}の ${rb(mv.name)}！`, { auto: 750 });
          break;
        }
        case 'hit':
          if (e.dmg > 0) {
            noise(0.12, 0.12);
            void this.anim(e.side, 'hit', 420);
          }
          this.renderInfo(e.side);
          await sleep(350);
          break;
        case 'miss':
          tone(200, 0.1, 'sine', 0.08);
          break;
        case 'psn':
          this.renderInfo(e.side);
          if (e.stacks > 0) void this.anim(e.side, 'psnhit', 500);
          break;
        case 'tick':
          void this.anim(e.side, 'psnhit', 500);
          this.renderInfo(e.side);
          break;
        case 'heal':
          tone(784, 0.1, 'triangle', 0.08);
          this.renderInfo(e.side);
          await say(`${spOf(this.b.f(e.side).mon).name}の HPが ${e.n} かいふくした！`, { auto: 800 });
          break;
        case 'stage':
          this.renderInfo(e.side);
          break;
        case 'trait': {
          // 相手の 特ちょうは ポップアップで 出さない。わからないときは 名前も 出さない
          const nm = spOf(this.b.f(e.side).mon).name;
          tone(990, 0.08, 'square', 0.08);
          if (e.side === 'p') {
            this.popTrait(e.side, e.text);
            await say(`${nm}の ${e.name}！ ${e.text}`, { auto: 1100 });
          } else if (this.traitKnown('e')) await say(`${nm}の ${e.name}！ ${e.text}`, { auto: 1100 });
          else await say(`${nm}の ふしぎな ちから！ ${e.text}`, { auto: 1100 });
          break;
        }
        case 'faint': {
          const img = $(e.side === 'e' ? '#b-e img' : '#b-p img');
          img.classList.add('faint');
          tone(300, 0.4, 'sawtooth', 0.08, 0, 80);
          await sleep(450);
          break;
        }
        case 'type':
          this.renderInfo(e.side);
          break;
        case 'wp':
          break;
      }
    }
  }

  // ---------------- プレイヤーの ばん ----------------
  async playerTurn(): Promise<BattleResult | null> {
    const act = await this.chooseAction();
    $('#cmd').innerHTML = '';
    if (act.t === 'move') {
      await this.play(this.b.turn(act.id));
      return this.afterTurn();
    }
    if (act.t === 'run') {
      const ok = Math.random() < Math.min(0.95, 0.6 + (this.me().stats.spd - this.setup.foe.stats.spd) * 0.04) && !this.b.p.trapped;
      if (ok) {
        await say('うまく にげきれた！');
        return 'run';
      }
      await say(this.b.p.trapped ? 'つかまっていて にげられない！' : 'にげられなかった！');
      await this.play(this.b.playerSkip());
      return this.afterTurn();
    }
    if (act.t === 'switch') {
      await say(`もどれ、${spOf(this.me()).name}！`, { auto: 700 });
      this.pi = act.i;
      this.used.add(this.me().uid);
      const ev = this.b.switchIn('p', this.me());
      await this.renderSide('p', true);
      await say(`ゆけっ！ ${spOf(this.me()).name}！`, { auto: 700 });
      await this.play(ev);
      await this.play(this.b.playerSkip());
      return this.afterTurn();
    }
    // どうぐ
    const it = act.id;
    this.s.items[it]--;
    if (it === 'bin' || it === 'iibin') {
      if (await this.throwBottle(it === 'iibin')) return 'catch';
      await this.play(this.b.playerSkip());
      return this.afterTurn();
    }
    const m = this.me();
    if (it === 'kizu' || it === 'sugoikizu') {
      const n = Math.min(m.stats.hp - m.hp, it === 'kizu' ? Math.ceil(m.stats.hp * 0.4) : m.stats.hp);
      m.hp += n;
      this.renderInfo('p');
      tone(784, 0.15, 'triangle', 0.1);
      await say(`${ITEMS[it].name}を つかった。HPが ${n} かいふくした！`);
    } else if (it === 'dokukeshi') {
      this.b.p.stacks = 0;
      this.b.p.chiPoison = false;
      this.renderInfo('p');
      await say(`どくけしを つかった。${spOf(m).name}の {毒|どく}が きえた！`);
    } else if (it === 'wazakusuri') {
      for (const x of m.moves) x.pp = maxPP(m, x.id);
      await say(`わざのくすりを つかった。わざの {回数|かいすう}が ぜんぶ もどった！`);
    }
    await this.play(this.b.playerSkip());
    return this.afterTurn();
  }

  chooseAction(): Promise<{ t: 'move'; id: string } | { t: 'run' } | { t: 'switch'; i: number } | { t: 'item'; id: ItemId }> {
    const f = this.b.p;
    const m = f.mon;
    const panel = $('#cmd');
    return new Promise((res) => {
      const main = () => {
        $('#msg').hidden = false;
        $('#msg').classList.remove('more');
        $('#msg').innerHTML = rb(`${spOf(m).name}は どうする？`);
        if (f.charging) {
          setTimeout(() => res({ t: 'move', id: f.charging! }), 300);
          panel.innerHTML = '';
          return;
        }
        const usable = this.b.usable('p');
        const o = this.b.e;
        const btns = usable.length
          ? m.moves
              .map((x, i) => {
                const mv = MOVES[x.id];
                const eff = mv.kind === 'sta' ? 1 : typeMult(mv.type, o.typeNow);
                const mark = eff >= 2 ? '<span class="eff up">◎</span>' : eff < 1 ? '<span class="eff dn">△</span>' : '';
                const pp = mv.pp ? `${x.pp}/${maxPP(m, x.id)}` : '';
                const n = upsOnMove(x);
                const color = mv.type === 'none' ? '#8a8296' : TYPES[mv.type].color;
                return `<button class="mv" data-i="${i}" style="--tc:${color}" ${usable.includes(i) ? '' : 'disabled'}><span class="nmrow"><b>${rb(mv.name)}</b>${mark}${n ? `<span class="ups">${'★'.repeat(n)}</span>` : ''}<em>${pp}</em></span><span class="s">${rb(mv.desc || `いりょく ${mv.power}`)}</span></button>`;
              })
              .join('')
          : `<button class="mv" data-s="1" style="--tc:#8a8296"><span class="nmrow"><b>たいあたり</b></span><span class="s">わざが ぜんぶ なくなった！</span></button>`;
        panel.innerHTML = `<div class="moves">${btns}</div><div class="subcmd"><button data-c="item">どうぐ<small>ビン ${this.s.items.bin}</small></button><button data-c="party">なかま<small>${this.s.party.filter((x) => x.hp > 0).length}ぴき</small></button><button data-c="run" ${this.setup.boss ? 'disabled' : ''}>にげる</button></div>`;
        panel.querySelectorAll<HTMLButtonElement>('.mv').forEach((b) => {
          b.onclick = () => res({ t: 'move', id: b.dataset.s ? 'taiatari' : m.moves[Number(b.dataset.i)].id });
        });
        panel.querySelector<HTMLButtonElement>('[data-c=item]')!.onclick = items;
        panel.querySelector<HTMLButtonElement>('[data-c=party]')!.onclick = party;
        panel.querySelector<HTMLButtonElement>('[data-c=run]')!.onclick = () => res({ t: 'run' });
      };
      const items = async () => {
        const canCatch = this.setup.canCatch !== false;
        const list: Choice<ItemId | 'back'>[] = (['bin', 'iibin', 'kizu', 'sugoikizu', 'dokukeshi', 'wazakusuri'] as ItemId[])
          .filter((id) => this.s.items[id] > 0 || id === 'bin')
          .map((id) => ({
            label: `${ITEMS[id].name} ×${this.s.items[id]}`,
            sub: id === 'bin' || id === 'iibin' ? (canCatch ? ITEMS[id].desc : 'この あいては つかまえられない') : ITEMS[id].desc,
            value: id,
            disabled: this.s.items[id] <= 0 || ((id === 'bin' || id === 'iibin') && !canCatch),
          }));
        list.push({ label: 'もどる', value: 'back', cls: 'back' });
        const v = await choose<ItemId | 'back'>('どの どうぐを つかう？', list, panel);
        if (v === 'back') return main();
        res({ t: 'item', id: v });
      };
      const party = async () => {
        const list: Choice<number>[] = this.s.party.map((x, i) => ({
          label: `${spOf(x).name} Lv${x.lv}`,
          sub: `HP ${x.hp}/${x.stats.hp}${i === this.pi ? '（たたかいちゅう）' : ''}`,
          value: i,
          disabled: x.hp <= 0 || i === this.pi,
        }));
        list.push({ label: 'もどる', value: -1, cls: 'back' });
        const v = await choose<number>('だれと こうたいする？', list, panel);
        if (v < 0) return main();
        res({ t: 'switch', i: v });
      };
      main();
    });
  }

  async throwBottle(good: boolean): Promise<boolean> {
    const p = catchChance(this.b.e, good, !!this.setup.boss) / 100;
    const each = Math.pow(p, 1 / 3);
    await say(`${good ? 'いいビン' : 'ビン'}を なげた！`, { auto: 600 });
    const eImg = $('#b-e img');
    await this.anim('e', 'shrink', 350);
    eImg.style.opacity = '0';
    const jar = document.createElement('div');
    jar.className = 'jar';
    $('#b-e').appendChild(jar);
    let ok = true;
    for (let i = 0; i < 3; i++) {
      await sleep(250);
      jar.classList.remove('wob');
      void jar.offsetWidth;
      jar.classList.add('wob');
      tone(300 + i * 60, 0.1, 'triangle', 0.1);
      await sleep(600);
      if (Math.random() > each) {
        ok = false;
        break;
      }
    }
    if (!ok) {
      jar.remove();
      eImg.style.opacity = '';
      await this.anim('e', 'appear', 400);
      await say('ああっ！ ビンから でてきて しまった！');
      return false;
    }
    tone(784, 0.12, 'square', 0.12);
    tone(988, 0.12, 'square', 0.12, 0.12);
    tone(1318, 0.3, 'square', 0.12, 0.24);
    const foe = this.setup.foe;
    await say(`やった！ ${spOf(foe).name}を つかまえた！`);
    foe.hp = Math.max(1, foe.hp);
    if (this.setup.boss) {
      foe.boss = this.setup.boss;
      tameBoss(foe);
    }
    await this.giveExp(true);
    jar.remove();
    const where = addCaught(this.s, foe);
    await say(where === 'party' ? `${spOf(foe).name}が なかまに くわわった！` : `なかまが いっぱいなので、${spOf(foe).name}は あずけ{屋|や}さんに おくられた。`);
    return true;
  }

  // ---------------- ターンの あと ----------------
  async afterTurn(): Promise<BattleResult | null> {
    if (this.b.e.mon.hp <= 0) {
      await this.giveExp(false);
      return 'win';
    }
    if (this.me().hp <= 0) {
      const alive = this.s.party.findIndex((x) => x.hp > 0);
      if (alive < 0) {
        await say('たたかえる なかまが いなくなった…');
        await say('めのまえが まっくらに なった！');
        return 'lose';
      }
      const v = await choose<number>(
        'つぎに だす なかまを えらんでね',
        this.s.party.map((x, i) => ({ label: `${spOf(x).name} Lv${x.lv}`, sub: `HP ${x.hp}/${x.stats.hp}`, value: i, disabled: x.hp <= 0 })),
      );
      this.pi = v;
      this.used.add(this.me().uid);
      const ev = this.b.switchIn('p', this.me());
      this.b.over = null;
      await this.renderSide('p', true);
      await say(`ゆけっ！ ${spOf(this.me()).name}！`, { auto: 700 });
      await this.play(ev);
    }
    return null;
  }

  async giveExp(caught: boolean): Promise<void> {
    const foe = this.setup.foe;
    const star = this.setup.boss ? 3 : SPECIES[foe.sp].star;
    const base = Math.floor(foe.lv * (8 + star * 4) * (this.setup.boss ? 1.5 : 1));
    const pts = foe.lv * star * 5 * (this.setup.boss ? 5 : 1);
    music.play('victory');
    this.s.points += pts;
    tone(660, 0.1, 'square', 0.08);
    await say(`${pts} ポイント もらった！`, { auto: 900 });
    const me = this.me();
    if (me.hp > 0) {
      await say(`${spOf(me).name}は けいけんちを ${base} もらった！`, { auto: 900 });
      await gainExp(me, base);
      this.renderInfo('p');
    }
    for (const m of this.s.party) {
      if (m === me || m.hp <= 0) continue;
      await gainExp(m, Math.floor(base / 2));
    }
    for (const m of this.s.party) if (upgradeReady(m)) await offerUpgrades(m);
    if (caught) return;
  }
}
