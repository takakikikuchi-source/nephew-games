// ベノム・コレクター2：はじまり・画面の きりかえ・そうさ。
import { PROFILE_CSS, renderProfilePicker, type Profile } from '../common/profiles';
import { bindFullscreen, fullscreenButton, registerSW } from '../common/pwa';
import { getSoundSettings, setSoundSettings, tone, unlockAudio } from '../common/sound';
import { music, songForMap } from './music';
import { rb } from '../common/text';
import { COMMON_CSS } from '../common/ui';
import { BattleView } from './battleui';
import { countBattle, hatch, tickEggs } from './eggs';
import { BOSSES, bossLevel, makeBoss } from './bosses';
import { SPECIES, STARTERS } from './data/species';
import { TRAITS } from './data/traits';
import { Field, type WildEnt } from './field';
import { MAPS, posOk, type Npc, type Warp } from './maps';
import { boxHouse, healHouse, openMenu, openShop } from './menus';
import { recallMove } from './books';
import { spOf, type Mon } from './mon';
import { monSpriteURL } from './sprites';
import { bossesBeaten, healAll, loadSave, START_POS, startWith, writeSave, type Save } from './state';
import { $, advance, cancelChoice, chip, choose, hideMsg, say, sayAll, sleep, stars } from './ui';

const style = document.createElement('style');
style.textContent = COMMON_CSS + PROFILE_CSS;
document.head.appendChild(style);
document.documentElement.classList.add('allow-portrait');

let pid = '';
let S: Save;
let field: Field;
let busy = false; // たたかい・会話ちゅう

function show(id: string): void {
  document.querySelectorAll('.screen').forEach((e) => e.classList.toggle('on', e.id === id));
}
function mode(m: 'field' | 'battle' | 'talk' | 'menu'): void {
  document.body.dataset.mode = m;
}
function persist(): void {
  if (S?.started) writeSave(pid, S);
}

// ---------------- はじまり ----------------
function boot(): void {
  registerSW();
  show('s-profile');
  renderProfilePicker(
    $('#s-profile'),
    (p: Profile) => {
      unlockAudio();
      pid = p.id;
      S = loadSave(pid);
      void start();
    },
    () => {
      unlockAudio();
      tone(880, 0.05, 'square', 0.06);
    },
  );
  $('#s-profile').insertAdjacentHTML('afterbegin', `<h1 class="logo">ベノム・コレクター<b>2</b></h1>${fullscreenButton()}`);
  bindFullscreen($('#s-profile'));
}

async function start(): Promise<void> {
  show('s-game');
  music.play('start');
  if (!S.started) {
    await intro();
  }
  // せかいの 形が かわる まえの セーブは、まんなかの 町から はじめる
  if (!S.flags.world2 || !posOk(S.pos)) {
    S.pos = { ...START_POS };
    S.flags.world2 = true;
  }
  if (!posOk(S.lastHeal)) S.lastHeal = { ...START_POS };
  field = new Field($('#field') as HTMLCanvasElement, S, { onWild, onAct, onTalk, onWarp, onStep });
  await field.init();
  updateTop();
  banner();
  toField();
}

async function intro(): Promise<void> {
  mode('talk');
  $('#field').hidden = true;
  $('#stage').classList.add('intro');
  await sayAll([
    'ようこそ、{毒|どく}の {生|い}き{物|もの}の せかいへ！',
    'わしは この{町|まち}の {師匠|ししょう}。{毒|どく}の ある {生|い}き{物|もの}を あつめる「ベノム・コレクター」を そだてておる。',
    'くさむらの {生|い}き{物|もの}と たたかって、よわらせて、ビンで つかまえるのじゃ。',
    'まずは さいしょの あいぼうを 1ぴき えらびなさい。',
  ]);
  const cards = await Promise.all(
    STARTERS.map(async (id) => {
      const sp = SPECIES[id];
      return { id, img: await monSpriteURL(id, 1, 64), sp };
    }),
  );
  const ov = $('#overlay');
  ov.hidden = false;
  let pick = '';
  const grid = () =>
    (ov.innerHTML = rb(`<div class="pick"><h2>さいしょの あいぼうを えらぼう</h2><div class="pick-grid">${cards
      .map((c) => `<button class="pcard ${pick === c.id ? 'on' : ''}" data-id="${c.id}"><img src="${c.img}" alt=""><b>${c.sp.name}</b>${chip(c.sp.type)}</button>`)
      .join('')}</div></div>`));
  for (;;) {
    grid();
    $('#cmd').innerHTML = '';
    const box = $('#msg');
    box.hidden = false;
    box.classList.remove('more');
    box.innerHTML = rb('{生|い}き{物|もの}を タップしてね');
    const id = await new Promise<string>((res) => ov.querySelectorAll<HTMLButtonElement>('.pcard').forEach((b) => (b.onclick = () => res(b.dataset.id!))));
    tone(880, 0.05, 'square', 0.06);
    pick = id;
    grid(); // えらんだ 生き物に わくを つける
    const sp = SPECIES[id];
    const tr = TRAITS[sp.trait];
    const ok = await choose<boolean>(`<b>${sp.name}</b> ${chip(sp.type)}${stars(1)}<br>✦ ${tr.name}：${tr.desc}<br>${sp.facts[0] ?? ''}`, [
      { label: `${sp.name}に する！`, value: true },
      { label: 'ほかのも みる', value: false, cls: 'back' },
    ]);
    if (ok) break;
  }
  ov.hidden = true;
  ov.innerHTML = '';
  $('#cmd').innerHTML = '';
  const m = startWith(S, pick);
  persist();
  await sayAll([
    `${spOf(m).name}が なかまに なった！`,
    '{師匠|ししょう}「よし。ビンを 5ほん、キズぐすりを 2こ わたしておこう。ポイントは 100 じゃ」',
    '{師匠|ししょう}「{町|まち}の みなみの {野原|のはら}に、よわい {生|い}き{物|もの}が すんでおる。まずは なかまを ふやすのじゃ！」',
  ]);
  $('#field').hidden = false;
  $('#stage').classList.remove('intro');
}

// ---------------- フィールド ----------------
function toField(): void {
  busy = false;
  music.play(songForMap(S.pos.map));
  mode('field');
  hideMsg();
  shortcuts();
  updateTop();
  field.active = true;
}

function shortcuts(): void {
  $('#cmd').innerHTML = `<div class="shortcuts"><button data-m="party">なかま</button><button data-m="dex">ずかん</button><button data-m="bag">どうぐ</button><button data-m="types">タイプ</button></div>`;
  $('#cmd')
    .querySelectorAll<HTMLButtonElement>('[data-m]')
    .forEach((b) => (b.onclick = () => void menu(b.dataset.m as 'party')));
}

async function menu(tab: 'party' | 'dex' | 'bag' | 'types' = 'party'): Promise<void> {
  if (busy || !field.active) return;
  busy = true;
  field.active = false;
  field.held = null;
  mode('menu');
  await openMenu(S, tab);
  persist();
  toField();
}

function updateTop(): void {
  $('#area').innerHTML = rb(MAPS[S.pos.map].name);
  $('#pts').textContent = `${S.points}P`;
}

function banner(): void {
  const b = $('#banner');
  b.innerHTML = rb(MAPS[S.pos.map].name);
  b.hidden = false;
  b.style.animation = 'none';
  void b.offsetWidth;
  b.style.animation = '';
  clearTimeout((b as unknown as { _t?: number })._t);
  (b as unknown as { _t?: number })._t = window.setTimeout(() => (b.hidden = true), 2400);
}

function onTalk(lines: string[]): void {
  void (async () => {
    busy = true;
    mode('talk');
    $('#cmd').innerHTML = '';
    await sayAll(lines);
    toField();
  })();
}

function onAct(act: string, npc?: Npc): void {
  void (async () => {
    busy = true;
    mode('talk');
    $('#cmd').innerHTML = '';
    if (act === 'shop') await openShop(S);
    else if (act === 'heal') {
      await healHouse(S);
      S.lastHeal = { ...S.pos };
    } else if (act === 'box') await boxHouse(S);
    else if (act === 'tower') {
      if (bossesBeaten(S) >= 4) {
        await say('4ひきの ボスの ちからで、タワーの とびらが ひらいた！');
        onWarp({ x: 0, y: 0, to: 'tower1', tx: 9, ty: 17, dir: 2 });
        return;
      }
      await sayAll(['とびらは かたく しまっている…', `4つの エリアの ボスを たおすと、ひらくらしい。（いま ${bossesBeaten(S)}/4）`]);
    }
    else if (act === 'master') await masterTalk();
    else if (act === 'warpstone') {
      const here = S.pos.map;
      const list = S.visited.filter((id) => id !== here && MAPS[id]?.town);
      if (!list.length) await sayAll(['ワープの いしが あおく ひかっている。', 'いったことの ある {町|まち}へ ワープ できる いしだ。ほかの {町|まち}にも ある みたい。']);
      else {
        const to = await choose<string>('ワープの いし「どの {町|まち}へ いく？」', [
          ...list.map((id) => ({ label: rb(MAPS[id].name), value: id })),
          { label: 'やめる', value: 'back', cls: 'back' },
        ]);
        const st = MAPS[to]?.objs.find((o) => o.k === 'warpstone');
        if (st?.land) {
          tone(660, 0.1, 'triangle', 0.1);
          tone(990, 0.2, 'triangle', 0.1, 0.1);
          onWarp({ x: 0, y: 0, to, tx: st.land.x, ty: st.land.y, dir: 0 });
          return;
        }
      }
    }
    else if (act.startsWith('go:')) {
      const [, map, x, y, d] = act.split(':');
      onWarp({ x: 0, y: 0, to: map, tx: Number(x), ty: Number(y), dir: Number(d) as 0 });
      return;
    } else if (act.startsWith('chest:')) await openChest(act.slice(6));
    else if (act === 'spring') {
      healAll(S);
      tone(523, 0.12, 'triangle', 0.1);
      tone(784, 0.25, 'triangle', 0.1, 0.13);
      await say('いずみの みずを のんだ。なかまの HPと わざの {回数|かいすう}が ぜんぶ もどった！');
    } else if (act.startsWith('boss:')) {
      await bossFight(act.slice(5));
      return;
    }
    void npc;
    persist();
    toField();
  })();
}

const CHESTS: Record<string, { items?: Partial<Record<'bin' | 'kizu' | 'dokukeshi' | 'wazakusuri' | 'iibin', number>>; points?: number }> = {
  mori1: { items: { bin: 3, kizu: 1 } },
  mori2: { items: { wazakusuri: 1 }, points: 150 },
  sabaku1: { items: { bin: 3, kizu: 2 } },
  sabaku2: { items: { iibin: 2 }, points: 200 },
  umi1: { items: { bin: 3, dokukeshi: 2 } },
  umi2: { items: { wazakusuri: 2 }, points: 250 },
  jungle1: { items: { iibin: 2, kizu: 2 } },
  jungle2: { items: { wazakusuri: 2 }, points: 300 },
};
async function openChest(id: string): Promise<void> {
  const key = `chest:${id}`;
  if (S.flags[key]) {
    await say('はこは からっぽだ。');
    return;
  }
  S.flags[key] = true;
  const c = CHESTS[id] ?? { points: 50 };
  const got: string[] = [];
  const NAMES: Record<string, string> = { bin: 'ビン', kizu: 'キズぐすり', dokukeshi: 'どくけし', wazakusuri: 'わざのくすり', iibin: 'いいビン' };
  for (const [k, n] of Object.entries(c.items ?? {})) {
    S.items[k as 'bin'] += n as number;
    got.push(`${NAMES[k]}×${n}`);
  }
  if (c.points) {
    S.points += c.points;
    got.push(`${c.points}ポイント`);
  }
  tone(988, 0.1, 'square', 0.1);
  tone(1318, 0.2, 'square', 0.1, 0.1);
  await say(`はこを あけた！ ${got.join('と')}を てにいれた！`);
}

async function bossFight(id: string): Promise<void> {
  const def = BOSSES[id];
  const rec = S.bosses[id];
  if (rec?.caught) {
    await say(`ここには もう ${def.name}は いない。（なかまに なった！）`);
    toField();
    return;
  }
  await sayAll(def.intro);
  const go = await choose<boolean>(
    rec?.beaten ? `もういちど たたかう？（Lv${bossLevel(S, id)}。かったら つかまえられる かも！）` : `${def.name}と たたかう？（Lv${bossLevel(S, id)}・にげられない）`,
    [{ label: 'たたかう！', value: true }, { label: 'まだ やめておく', value: false, cls: 'back' }],
  );
  $('#cmd').innerHTML = '';
  if (!go) {
    toField();
    return;
  }
  mode('battle');
  hideMsg();
  const foe = makeBoss(S, id);
  const lv = foe.lv;
  const bv = new BattleView(S, { foe, wild: false, boss: id, bossName: def.name, canCatch: !!rec?.beaten, chimera: id === 'chimera', bg: MAPS[S.pos.map].bg });
  const r = await bv.run();
  if (r !== 'lose') await afterBattle();
  if (r === 'lose') {
    await lose();
  } else if (r === 'catch') {
    S.bosses[id] = { beaten: true, lv: rec?.lv ?? lv, caught: true };
  } else if (r === 'win' && !rec?.beaten && id === 'chimera') {
    S.bosses[id] = { beaten: true, lv, caught: false };
    S.flags.cleared = true;
    persist();
    await ending();
  } else if (r === 'win' && !rec?.beaten && def.area !== 'tower') {
    S.bosses[id] = { beaten: true, lv, caught: false };
    S.stage[def.area] = 2;
    tone(784, 0.15, 'square', 0.12);
    tone(1046, 0.15, 'square', 0.12, 0.15);
    tone(1318, 0.4, 'square', 0.12, 0.3);
    await sayAll([
      `${def.name}を たおした！`,
      'エリア ぜんたいの {強|つよ}さが 1だんかい あがった！ あたらしい {生|い}き{物|もの}や、こども・おとなの すがたの {生|い}き{物|もの}が でるように なった！',
      `もういちど ここへ くると、${def.name}を つかまえる チャンスが あるぞ！`,
    ]);
  }
  persist();
  toField();
}

async function ending(): Promise<void> {
  music.play('ending');
  tone(523, 0.2, 'square', 0.12);
  tone(659, 0.2, 'square', 0.12, 0.2);
  tone(784, 0.2, 'square', 0.12, 0.4);
  tone(1046, 0.6, 'square', 0.12, 0.6);
  const caught = Object.keys(S.caught).filter((k) => !k.startsWith('b_')).length;
  const ov = $('#overlay');
  ov.hidden = false;
  ov.innerHTML = rb(`<div class="ending"><h2>おめでとう！</h2><p>キメラを たおした！</p><p>きみは りっぱな<br><b>ベノム・コレクター マスター</b>だ！</p><p>つかまえた {生|い}き{物|もの}　${caught} しゅるい</p></div>`);
  await sayAll([
    '{師匠|ししょう}「ようやった！ わしの でしの なかで いちばんじゃ！」',
    '{師匠|ししょう}「でも {毒|どく}の {生|い}き{物|もの}の せかいは まだまだ ひろい。{図鑑|ずかん}を ぜんぶ うめてみせよ！」',
    'もういちど タワーへ くると、キメラを つかまえる チャンスが あるぞ！',
  ]);
  ov.hidden = true;
  ov.innerHTML = '';
}

async function masterTalk(): Promise<void> {
  const tips = [
    '{師匠|ししょう}「{毒|どく}わざで {毒|どく}を ためて、きばくで いっきに ばくはつさせるのじゃ」',
    '{師匠|ししょう}「HPが すくなく、{毒|どく}が たまった {相手|あいて}ほど、ビンで つかまえやすいぞ」',
    '{師匠|ししょう}「わざを つかうと わざポイントが たまる。たまると アップグレードが えらべるぞ」',
    '{師匠|ししょう}「タイプ{相性|あいしょう}は メニューの『タイプ』で みられる。◎の わざは 1.5ばいじゃ」',
  ];
  const v = await choose<'tip' | 'recall' | 'back'>('{師匠|ししょう}「おお、きたか。なんの ようじゃ？」', [
    { label: 'はなしを きく', value: 'tip' },
    { label: 'わざを おもいだす', sub: 'わすれた わざを もういちど おぼえる（むりょう）', value: 'recall' },
    { label: 'またね', value: 'back', cls: 'back' },
  ]);
  if (v === 'tip') await say(tips[Math.floor(Math.random() * tips.length)]);
  else if (v === 'recall') await recallMove(S);
}

function onWarp(w: Warp): void {
  void (async () => {
    busy = true;
    const fade = $('#fade');
    fade.classList.add('on');
    await sleep(220);
    S.pos = { map: w.to, x: w.tx, y: w.ty, dir: w.dir };
    if (MAPS[w.to].town && !S.visited.includes(w.to)) S.visited.push(w.to);
    field.enter(w.to);
    persist();
    fade.classList.remove('on');
    banner();
    toField();
  })();
}

function onStep(): void {
  S.steps++;
  if (S.steps % 25 === 0) persist();
  updateTop();
  const born = tickEggs(S);
  if (born.length) {
    field.active = false;
    field.held = null;
    void (async () => {
      busy = true;
      mode('talk');
      $('#cmd').innerHTML = '';
      for (const e of born) await hatch(S, e);
      persist();
      toField();
    })();
  }
}

// たたかいの あと：たまごの へやの カウント
async function afterBattle(): Promise<void> {
  countBattle(S);
  const d = S.daycare;
  if (d.ready && !d.told) {
    d.told = true;
    await say('あずけ{屋|や}さんから ことづて：「たまごが うまれたよ！ どこの {町|まち}の あずけ{屋|や}さんでも わたせるよ」');
  }
}

function onWild(w: WildEnt): void {
  void (async () => {
    busy = true;
    mode('battle');
    hideMsg();
    const bv = new BattleView(S, { foe: w.mon, wild: true, bg: MAPS[S.pos.map].bg });
    const r = await bv.run();
    field.removeWild(w);
    if (r === 'lose') await lose();
    else await afterBattle();
    persist();
    toField();
  })();
}

async function lose(): Promise<void> {
  const fade = $('#fade');
  fade.classList.add('on');
  await sleep(400);
  healAll(S);
  S.pos = { ...S.lastHeal };
  field.enter(S.pos.map);
  fade.classList.remove('on');
  mode('talk');
  await say('{町|まち}で めを さました。なかまは げんきに なっている。');
}

// ---------------- そうさ ----------------
const KEYDIR: Record<string, number> = { ArrowDown: 0, ArrowRight: 1, ArrowUp: 2, ArrowLeft: 3, s: 0, d: 1, w: 2, a: 3, S: 0, D: 1, W: 2, A: 3 };

function pressA(): void {
  window.dispatchEvent(new Event('pad-a'));
  if (advance()) return;
  if (field?.active) field.interact();
}
function pressB(): void {
  if (cancelChoice()) return;
  if (advance()) return;
  if (field?.active) void menu();
}

document.addEventListener('keydown', (e) => {
  if ((e.target as HTMLElement).closest?.('input,textarea')) return;
  const d = KEYDIR[e.key];
  if (d != null && field?.active) {
    e.preventDefault();
    field.held = d;
    return;
  }
  if (e.key === 'Enter' || e.key === ' ' || e.key === 'z' || e.key === 'Z') {
    e.preventDefault();
    if (e.repeat) return;
    // ボタンが えらばれていたら それを おす
    const f = document.activeElement as HTMLElement | null;
    if (f && f.tagName === 'BUTTON' && f.closest('#cmd, #overlay, .modal') && !advance()) {
      f.click();
      return;
    }
    pressA();
    return;
  }
  if (e.key === 'Escape' || e.key === 'x' || e.key === 'X') {
    e.preventDefault();
    pressB();
    return;
  }
  if (/^[1-9]$/.test(e.key)) {
    const bs = [...document.querySelectorAll<HTMLButtonElement>('#cmd button')].filter((b) => !b.disabled);
    const b = bs[Number(e.key) - 1];
    if (b) {
      e.preventDefault();
      b.click();
    }
  }
});
document.addEventListener('keyup', (e) => {
  const d = KEYDIR[e.key];
  if (d != null && field && field.held === d) field.held = null;
});
window.addEventListener('blur', () => field && (field.held = null));

function bindPad(): void {
  document.querySelectorAll<HTMLButtonElement>('.dpad button').forEach((b) => {
    const d = Number(b.dataset.dir);
    b.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      b.setPointerCapture(e.pointerId);
      if (field?.active) field.held = d;
    });
    const up = () => field && field.held === d && (field.held = null);
    b.addEventListener('pointerup', up);
    b.addEventListener('pointercancel', up);
  });
  $('#pad-a').addEventListener('pointerdown', (e) => {
    e.preventDefault();
    pressA();
  });
  $('#pad-b').addEventListener('pointerdown', (e) => {
    e.preventDefault();
    pressB();
  });
  $('#stage').addEventListener('click', (e) => {
    if ((e.target as HTMLElement).closest('button')) return;
    advance();
  });
  $('#btn-menu').onclick = () => void menu();
  const snd = $('#btn-snd');
  const showSnd = () => (snd.textContent = getSoundSettings().bgm ? '♪' : '♪×');
  showSnd();
  snd.onclick = () => {
    unlockAudio();
    setSoundSettings({ bgm: !getSoundSettings().bgm });
    showSnd();
    music.refresh();
  };
}

// ゲームパッド
let padPrev: boolean[] = [];
function pollPad(): void {
  requestAnimationFrame(pollPad);
  const gp = navigator.getGamepads?.().find((g) => g);
  if (!gp) return;
  const b = gp.buttons.map((x) => x.pressed);
  const ax = gp.axes[0] ?? 0;
  const ay = gp.axes[1] ?? 0;
  let dir: number | null = null;
  if (b[12] || ay < -0.5) dir = 2;
  else if (b[13] || ay > 0.5) dir = 0;
  else if (b[14] || ax < -0.5) dir = 3;
  else if (b[15] || ax > 0.5) dir = 1;
  if (field?.active) field.held = dir;
  if (b[0] && !padPrev[0]) {
    const f = document.activeElement as HTMLElement | null;
    if (f && f.tagName === 'BUTTON' && f.closest('#cmd, #overlay, .modal') && !advance()) f.click();
    else pressA();
  }
  if (b[1] && !padPrev[1]) pressB();
  // メニューの ボタンを 十字キーで えらぶ
  if (!field?.active && dir != null && !padPrev[100 + dir]) moveFocus(dir);
  padPrev = b;
  for (let i = 0; i < 4; i++) padPrev[100 + i] = dir === i;
}
function moveFocus(dir: number): void {
  const bs = [...document.querySelectorAll<HTMLButtonElement>('.modal button, #overlay button, #cmd button')].filter((x) => !x.disabled && x.offsetParent);
  if (!bs.length) return;
  const i = bs.indexOf(document.activeElement as HTMLButtonElement);
  const next = i < 0 ? 0 : (i + (dir === 0 || dir === 1 ? 1 : -1) + bs.length) % bs.length;
  bs[next].focus();
}

bindPad();
pollPad();
boot();

export type { Mon };
