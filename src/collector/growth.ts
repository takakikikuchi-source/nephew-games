// レベルアップ・わざを おぼえる・進化・アップグレードの 画面。
import { rb } from '../common/text';
import { tone } from '../common/sound';
import { MOVES } from './data/moves';
import { chip, choose, modal, say, sleep } from './ui';
import {
  STAT_KEYS, STAT_NAMES, UPGRADES, applyUpgrade, expNeed, growthChance, learnMove, levelUp, nextUpCost, spOf, stageOf, upgradeOffers,
  type LevelResult, type Mon, type UpId,
} from './mon';
import { monSpriteURL } from './sprites';
import { LV_MAX } from './mon';

const STAGE_NAMES = ['たまご', 'あかちゃん', 'こども', 'おとな'];

// けいけんちを もらって、上がった レベルの 画面を ぜんぶ 見せる
export async function gainExp(m: Mon, amount: number, opts: { quiet?: boolean } = {}): Promise<{ evolved: boolean }> {
  m.exp += amount;
  let evolved = false;
  while (m.lv < LV_MAX && m.exp >= expNeed(m.lv)) {
    m.exp -= expNeed(m.lv);
    const before = { ...m.stats };
    const r = levelUp(m);
    if (!opts.quiet) await showLevelUp(m, r, before);
    if (r.evolved) {
      evolved = true;
      await showEvolve(m, r.evolved);
    }
    for (const id of r.learn) await offerMove(m, id);
  }
  return { evolved };
}

export async function showLevelUp(m: Mon, r: LevelResult, before: Mon['stats']): Promise<void> {
  tone(660, 0.12, 'square', 0.1);
  tone(880, 0.18, 'square', 0.1, 0.12);
  const name = spOf(m).name;
  const el = modal(
    `<div class="lvup"><h3>${name}は レベル${r.lv}に あがった！</h3>
    <table>${STAT_KEYS.map((k) => `<tr data-k="${k}"><th>${STAT_NAMES[k]}${m.miss[k] >= 5 ? '<span class="bonusmark" title="ボーナスチャンス">★</span>' : ''}</th><td class="v">${before[k]}</td><td class="g"></td></tr>`).join('')}</table>
    <p class="all" hidden>すごい！ ぜんぶ アップ！</p><p class="tap">タップで つぎへ</p></div>`,
    'center',
  );
  for (const k of STAT_KEYS) {
    const g = r.gains[k];
    await sleep(160);
    if (!g) continue;
    const row = el.querySelector<HTMLElement>(`tr[data-k="${k}"]`)!;
    row.classList.add('up');
    row.querySelector('.v')!.textContent = String(m.stats[k]);
    row.querySelector('.g')!.innerHTML = `↑+${g}${r.bonus.includes(k) ? ' <span class="bonus">ボーナス！</span>' : ''}`;
    tone(520 + STAT_KEYS.indexOf(k) * 70, 0.08, 'triangle', 0.1);
  }
  if (r.all) {
    el.querySelector<HTMLElement>('.all')!.hidden = false;
    tone(1046, 0.3, 'square', 0.12);
  }
  await waitTap(el);
  el.remove();
}

function waitTap(el: HTMLElement): Promise<void> {
  return new Promise((res) => {
    const done = () => {
      el.removeEventListener('click', done);
      document.removeEventListener('keydown', key);
      window.removeEventListener('pad-a', done as EventListener);
      res();
    };
    const key = (e: KeyboardEvent) => {
      if (['Enter', ' ', 'z', 'Z', 'Escape', 'x', 'X'].includes(e.key)) done();
    };
    setTimeout(() => {
      el.addEventListener('click', done);
      document.addEventListener('keydown', key);
      window.addEventListener('pad-a', done as EventListener);
    }, 250);
  });
}

export async function showEvolve(m: Mon, stage: number): Promise<void> {
  const before = await monSpriteURL(m.sp, stage - 1, 96);
  const after = await monSpriteURL(m.sp, stage, 96);
  const el = modal(`<div class="evo"><h3>おや？ ${spOf(m).name}の ようすが…</h3><img class="ev-img" src="${before}" alt=""><p class="evo-t"></p></div>`, 'center evo-bg');
  const im = el.querySelector<HTMLImageElement>('.ev-img')!;
  for (let i = 0; i < 6; i++) {
    im.classList.toggle('flash');
    tone(400 + i * 80, 0.1, 'triangle', 0.1);
    await sleep(260 - i * 25);
  }
  im.src = after;
  im.classList.remove('flash');
  tone(784, 0.15, 'square', 0.12);
  tone(1046, 0.35, 'square', 0.12, 0.15);
  el.querySelector('.evo-t')!.innerHTML = rb(`${spOf(m).name}は「${STAGE_NAMES[stage]}」に しんかした！<br>のうりょくが ぜんぶ +2 された！`);
  await waitTap(el);
  el.remove();
}

// あたらしい わざ
export async function offerMove(m: Mon, id: string): Promise<void> {
  const mv = MOVES[id];
  const name = spOf(m).name;
  if (m.moves.length < 4) {
    learnMove(m, id);
    tone(880, 0.2, 'square', 0.1);
    await say(`${name}は「${mv.name}」を おぼえた！`);
    return;
  }
  await say(`${name}は「${mv.name}」を おぼえたい！<br><small>${chip(mv.type)} ${rb(mv.desc || `いりょく${mv.power}`)}</small>`);
  const pick = await choose<number>(
    `わざは 4つまで。どれを わすれる？`,
    [
      ...m.moves.map((x, i) => ({ label: MOVES[x.id].name, sub: MOVES[x.id].desc || `いりょく${MOVES[x.id].power}`, value: i })),
      { label: `「${mv.name}」を あきらめる`, value: -1, cls: 'back' },
    ],
  );
  if (pick < 0) {
    await say(`${name}は「${mv.name}」を おぼえなかった。`);
    return;
  }
  const old = MOVES[m.moves[pick].id].name;
  learnMove(m, id, pick);
  tone(880, 0.2, 'square', 0.1);
  await say(`${name}は「${old}」を わすれて、「${mv.name}」を おぼえた！`);
}

// アップグレード：3まいから 1まい えらぶ
export async function offerUpgrade(m: Mon): Promise<void> {
  while (nextUpCost(m) != null && m.wp >= (nextUpCost(m) ?? Infinity)) {
    const offers = upgradeOffers(m);
    if (!offers.length) return;
    tone(988, 0.12, 'square', 0.1);
    tone(1318, 0.25, 'square', 0.1, 0.1);
    const img = await monSpriteURL(m.sp, stageOf(m.lv), 64);
    const el = modal(
      `<div class="upg"><h3><img src="${img}" alt=""> ${spOf(m).name}の アップグレード！</h3><p>わざポイントが たまった！ 1まい えらんでね（${m.upCount + 1}/5かいめ）</p>
      <div class="cards">${offers
        .map((u: UpId) => `<button class="card" data-u="${u}"><b>${UPGRADES[u].name}</b><span>${UPGRADES[u].desc}</span><i>いま ${m.ups[u] ?? 0}/3</i></button>`)
        .join('')}</div></div>`,
      'center',
    );
    const u = await new Promise<UpId>((res) => {
      el.querySelectorAll<HTMLButtonElement>('.card').forEach((b, i) => {
        b.onclick = () => res(b.dataset.u as UpId);
        if (i === 0) b.focus();
      });
    });
    applyUpgrade(m, u);
    el.remove();
    tone(1046, 0.3, 'square', 0.12);
    await say(`${spOf(m).name}は「${UPGRADES[u].name}」を みにつけた！`);
  }
}

export function growthHint(m: Mon): string {
  return STAT_KEYS.map((k) => `${STAT_NAMES[k]} ${growthChance(m, k)}%`).join('・');
}
