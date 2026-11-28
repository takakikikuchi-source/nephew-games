// メニュー（なかま・ずかん・どうぐ・タイプ）と、町の 店・回復・あずけ屋さん。
import { rb } from '../common/text';
import { tone } from '../common/sound';
import { MOVES } from './data/moves';
import { SPECIES, SPECIES_IDS } from './data/species';
import { TRAITS } from './data/traits';
import { POISON_DESC, POISON_NAMES, TYPES, TYPE_IDS, WHY, typeMult } from './data/types';
import { PATTERN_NAMES } from './data/learnsets';
import { STAT_KEYS, STAT_NAMES, UPGRADES, expNeed, growthChance, maxPP, nextUpCost, spOf, stageOf, type Mon } from './mon';
import { monSpriteURL } from './sprites';
import { ITEMS, ITEM_IDS, PARTY_MAX, bossesBeaten, healAll, type ItemId, type Save } from './state';
import { $, chip, choose, hpColor, say, stars } from './ui';

const G = (m: Mon) => (m.gender === 'm' ? '<span class="g m">♂</span>' : m.gender === 'f' ? '<span class="g f">♀</span>' : '');
const STAGE = ['たまご', 'あかちゃん', 'こども', 'おとな'];

async function monRow(m: Mon, extra = ''): Promise<string> {
  const r = m.hp / m.stats.hp;
  const img = await monSpriteURL(m.sp, stageOf(m.lv), 48);
  return `<img src="${img}" alt=""><div class="mn"><div class="t"><b>${spOf(m).name}</b>${G(m)}<span>Lv${m.lv}</span></div>
    <div class="t">${chip(spOf(m).type)}${stars(spOf(m).star)}</div>
    <div class="bar"><div class="t"><i style="width:${r * 100}%;background:${hpColor(r)}"></i></div></div>
    <div class="sub">HP ${m.hp}/${m.stats.hp}　{毒|どく}なし${extra}</div></div>`;
}

// ---------------- メニュー ----------------
export async function openMenu(s: Save, tab: 'party' | 'dex' | 'bag' | 'types' = 'party'): Promise<void> {
  const ov = $('#overlay');
  ov.hidden = false;
  let cur = tab;
  let detail: Mon | null = null;
  return new Promise((done) => {
    const close = () => {
      ov.hidden = true;
      ov.innerHTML = '';
      $('#cmd').innerHTML = '';
      done();
    };
    const render = async () => {
      let body = '';
      if (detail) body = await detailHTML(detail);
      else if (cur === 'party') {
        const rows = await Promise.all(s.party.map(async (m, i) => `<button class="mrow" data-i="${i}">${await monRow(m)}</button>`));
        body = `<h3>つれている なかま<small>${s.party.length}/${PARTY_MAX}ぴき</small></h3><div class="roster">${rows.join('')}</div>
          ${s.eggs.length ? `<h3>たまご</h3>${s.eggs.map((e) => `<div class="egg">🥚 ${SPECIES[e.sp].name}の たまご（${SPECIES[e.sp].area === 'mori' ? 'もり' : SPECIES[e.sp].area}で あと ${Math.max(0, e.need - e.steps)}{歩|ほ}）</div>`).join('')}` : ''}`;
      } else if (cur === 'dex') {
        const seen = Object.keys(s.seen).length;
        const caught = Object.keys(s.caught).length;
        const cells = await Promise.all(
          SPECIES_IDS.map(async (id) => {
            const sn = !!s.seen[id];
            const img = sn ? await monSpriteURL(id, 3, 40) : '';
            return `<button class="dcell ${sn ? '' : 'unseen'}" data-dex="${id}">${sn ? `<img src="${img}" alt="">` : '<span class="q">？</span>'}<span class="dn">${sn ? SPECIES[id].name : '？？？'}</span>${s.caught[id] ? '<i class="got"></i>' : ''}${s.adult[id] ? '<i class="adult">お</i>' : ''}</button>`;
          }),
        );
        body = `<h3>{図鑑|ずかん}<small>みつけた ${seen}/${SPECIES_IDS.length}　つかまえた ${caught}/${SPECIES_IDS.length}</small></h3><div class="dex">${cells.join('')}</div><div id="dexinfo" class="dexinfo">{生|い}き{物|もの}を タップすると せつめいが でるよ</div>`;
      } else if (cur === 'bag') {
        body = `<h3>どうぐ<small>ポイント ${s.points}</small></h3><div class="bag">${ITEM_IDS.map((id) => `<div class="it"><b>${ITEMS[id].name}</b> ×${s.items[id]}<span>${ITEMS[id].desc}</span>${['kizu', 'sugoikizu', 'wazakusuri', 'dokukeshi'].includes(id) && s.items[id] > 0 ? `<button data-use="${id}">つかう</button>` : ''}</div>`).join('')}</div>`;
      } else {
        const t = `<table class="tchart"><tr><th>わざ＼あいて</th>${TYPE_IDS.map((d) => `<th>${TYPES[d].short}</th>`).join('')}</tr>${TYPE_IDS.map(
          (a) => `<tr><th>${TYPES[a].short}</th>${TYPE_IDS.map((d) => {
            const m = typeMult(a, d);
            return `<td class="${m === 2 ? 'up' : m === 0.5 ? 'dn' : ''}">${m === 2 ? '◎' : m === 0.5 ? '△' : '－'}</td>`;
          }).join('')}</tr>`,
        ).join('')}</table>`;
        body = `<h3>タイプ{相性|あいしょう}<small>◎＝2ばい △＝はんぶん</small></h3><div style="overflow-x:auto">${t}</div><ul class="why">${WHY.map((w) => `<li>${w}</li>`).join('')}</ul>
          <h3>{毒|どく}の しゅるい</h3><ul class="why">${(Object.keys(POISON_NAMES) as (keyof typeof POISON_NAMES)[]).map((k) => `<li><b>${POISON_NAMES[k]}どく</b>：${POISON_DESC[k]}</li>`).join('')}</ul>`;
      }
      const tabs: [typeof cur, string][] = [['party', 'なかま'], ['dex', 'ずかん'], ['bag', 'どうぐ'], ['types', 'タイプ']];
      ov.innerHTML = rb(`<div class="menu"><nav class="tabs">${tabs.map(([k, l]) => `<button class="tab ${k === cur && !detail ? 'on' : ''}" data-tab="${k}">${l}</button>`).join('')}</nav><div class="menu-body">${body}</div></div>`);
      $('#cmd').innerHTML = `<div class="choices" style="--cols:1"><button class="cbtn back" id="m-close"><span class="l">${detail ? 'もどる' : 'とじる'}</span></button></div>`;
      $('#m-close').onclick = () => {
        if (detail) {
          detail = null;
          void render();
        } else close();
      };
      ov.querySelectorAll<HTMLButtonElement>('[data-tab]').forEach((b) => (b.onclick = () => ((cur = b.dataset.tab as typeof cur), (detail = null), void render())));
      ov.querySelectorAll<HTMLButtonElement>('.mrow').forEach((b) => (b.onclick = () => ((detail = s.party[Number(b.dataset.i)]), void render())));
      ov.querySelectorAll<HTMLButtonElement>('[data-dex]').forEach(
        (b) =>
          (b.onclick = () => {
            const sp = SPECIES[b.dataset.dex!];
            const info = $('#dexinfo');
            info.innerHTML = s.seen[sp.id]
              ? rb(`<b>${sp.name}</b> ${chip(sp.type)}${stars(sp.star)}${s.caught[sp.id] ? '　つかまえた！' : ''}<br>✦ ${TRAITS[sp.trait].name}：${TRAITS[sp.trait].desc}<br>${sp.facts.join('<br>')}`)
              : rb(`まだ みつけていない {生|い}き{物|もの}。`);
          }),
      );
      ov.querySelectorAll<HTMLButtonElement>('[data-use]').forEach(
        (b) =>
          (b.onclick = async () => {
            const id = b.dataset.use as ItemId;
            const i = await choose<number>(`${ITEMS[id].name}を だれに つかう？`, [...s.party.map((m, i) => ({ label: `${spOf(m).name}`, sub: `HP ${m.hp}/${m.stats.hp}`, value: i })), { label: 'やめる', value: -1, cls: 'back' }]);
            if (i >= 0) {
              const m = s.party[i];
              if (id === 'kizu') m.hp = Math.min(m.stats.hp, m.hp + Math.ceil(m.stats.hp * 0.4));
              if (id === 'sugoikizu') m.hp = m.stats.hp;
              if (id === 'wazakusuri') for (const x of m.moves) x.pp = maxPP(m, x.id);
              s.items[id]--;
              tone(784, 0.15, 'triangle', 0.1);
            }
            void render();
          }),
      );
      ov.querySelectorAll<HTMLButtonElement>('[data-lead]').forEach(
        (b) =>
          (b.onclick = () => {
            const i = s.party.indexOf(detail!);
            if (i > 0) {
              s.party.splice(i, 1);
              s.party.unshift(detail!);
            }
            void render();
          }),
      );
    };
    void render();
  });
}

async function detailHTML(m: Mon): Promise<string> {
  const s = spOf(m);
  const tr = TRAITS[s.trait];
  const img = await monSpriteURL(m.sp, stageOf(m.lv), 96);
  const cost = nextUpCost(m);
  const ups = Object.entries(m.ups).map(([k, n]) => `${UPGRADES[k as keyof typeof UPGRADES].name}×${n}`).join('、') || 'まだ なし';
  return `<div class="detail"><div class="dhead"><img src="${img}" alt=""><div><h3>${s.name}${G(m)} <small>Lv${m.lv}・${STAGE[stageOf(m.lv)]}</small></h3>
    <div>${chip(s.type)}${stars(s.star)} ${s.poison.map((p) => `<span class="pk">${POISON_NAMES[p]}どく</span>`).join('')}</div>
    <div class="trait-l">✦ ${tr.name}：${tr.desc}</div>
    <div class="sub">つぎの レベルまで ${expNeed(m.lv) - m.exp}　わざの{型|かた}：${PATTERN_NAMES[s.pattern]}${m.eggBonus ? `　たまごボーナス +${m.eggBonus}%` : ''}</div>
    <button class="mini" data-lead="1">せんとうに する</button></div></div>
    <table class="stats">${STAT_KEYS.map((k) => `<tr><th>${STAT_NAMES[k]}</th><td>${k === 'hp' ? `${m.hp}/${m.stats.hp}` : m.stats[k]}</td><td class="gr">あがりやすさ ${growthChance(m, k)}%${m.miss[k] >= 5 ? ' <b class="bonusmark">ボーナスチャンス</b>' : ''}</td></tr>`).join('')}</table>
    <h3>わざ</h3><div class="mlist">${m.moves.map((x) => `<div>${chip(MOVES[x.id].type)}<b>${MOVES[x.id].name}</b> <em>${MOVES[x.id].pp ? `${x.pp}/${maxPP(m, x.id)}` : ''}</em><span>${MOVES[x.id].desc || `いりょく ${MOVES[x.id].power}`}</span></div>`).join('')}</div>
    <h3>わざポイント</h3><div class="wp">${cost != null ? `<div class="bar"><div class="t"><i style="width:${Math.min(100, (m.wp / cost) * 100)}%;background:var(--venom)"></i></div></div><span>${m.wp}/${cost}（アップグレード ${m.upCount}/5）</span>` : '<span>アップグレード 5/5 かんりょう！</span>'}</div>
    <div class="sub">みにつけた アップグレード：${ups}</div>
    <h3>まめちしき</h3><div class="facts">${s.facts.join('<br>')}</div></div>`;
}

// ---------------- 町の 店 ----------------
export async function openShop(s: Save): Promise<void> {
  const beaten = bossesBeaten(s);
  for (;;) {
    const list = ITEM_IDS.filter((id) => ITEMS[id].unlock <= beaten);
    const v = await choose<ItemId | 'back'>(
      `みせの人「いらっしゃい！ なにを かう？」<br>もっている ポイント：<b>${s.points}</b>`,
      [...list.map((id) => ({ label: `${ITEMS[id].name}　${ITEMS[id].price}P`, sub: `${ITEMS[id].desc}（いま ${s.items[id]}こ）`, value: id as ItemId | 'back', disabled: s.points < ITEMS[id].price })), { label: 'やめる', value: 'back' as const, cls: 'back' }],
    );
    if (v === 'back') break;
    const price = ITEMS[v].price;
    const n = await choose<number>(
      `${ITEMS[v].name}を いくつ かう？（1こ ${price}P・もっている ${s.points}P）`,
      [1, 5, 10].map((k) => ({ label: `${k}こ　${price * k}P`, sub: s.points >= price * k ? `かったあと ${s.points - price * k}P` : 'ポイントが たりない', value: k, disabled: s.points < price * k })).concat([{ label: 'やめる', sub: '', value: 0, disabled: false }]),
    );
    if (n > 0) {
      s.points -= price * n;
      s.items[v] += n;
      tone(988, 0.08, 'square', 0.1);
      tone(1318, 0.15, 'square', 0.1, 0.08);
      await say(`${ITEMS[v].name}を ${n}こ かった！ のこり ${s.points}ポイント`);
    }
  }
  await say('みせの人「また きてね！」');
}

export async function healHouse(s: Save): Promise<void> {
  await say('「おつかれさま！ なかまを げんきに するね」');
  healAll(s);
  tone(523, 0.12, 'triangle', 0.1);
  tone(659, 0.12, 'triangle', 0.1, 0.13);
  tone(784, 0.25, 'triangle', 0.1, 0.26);
  await say('なかまの HPと わざの {回数|かいすう}が ぜんぶ もどった！');
}

// ---------------- あずけ屋さん（どの町でも おなじ） ----------------
export async function boxHouse(s: Save): Promise<void> {
  for (;;) {
    const v = await choose<'put' | 'take' | 'back'>(`あずけ{屋|や}さん「{生|い}き{物|もの}を あずかるよ。いま ${s.box.length}ぴき あずかっているよ」`, [
      { label: 'あずける', sub: `つれている ${s.party.length}ぴき`, value: 'put', disabled: s.party.length <= 1 },
      { label: 'ひきとる', sub: `あずけている ${s.box.length}ぴき`, value: 'take', disabled: !s.box.length || s.party.length + s.eggs.length >= PARTY_MAX },
      { label: 'やめる', value: 'back', cls: 'back' },
    ]);
    if (v === 'back') break;
    if (v === 'put') {
      const i = await choose<number>('だれを あずける？', [...s.party.map((m, i) => ({ label: `${spOf(m).name} Lv${m.lv}`, sub: `HP ${m.hp}/${m.stats.hp}`, value: i })), { label: 'やめる', value: -1, cls: 'back' }]);
      if (i >= 0) {
        const [m] = s.party.splice(i, 1);
        s.box.push(m);
        await say(`${spOf(m).name}を あずけた。`);
      }
    } else {
      const i = await choose<number>('だれを つれていく？', [...s.box.map((m, i) => ({ label: `${spOf(m).name}${m.gender === 'm' ? '♂' : m.gender === 'f' ? '♀' : ''} Lv${m.lv}`, sub: `${rb(TYPES[spOf(m).type].name)}`, value: i })), { label: 'やめる', value: -1, cls: 'back' }], $('#cmd'), 2);
      if (i >= 0) {
        const [m] = s.box.splice(i, 1);
        s.party.push(m);
        await say(`${spOf(m).name}を つれていくことにした。`);
      }
    }
  }
  await say('あずけ{屋|や}さん「また いつでも きてね」');
}
