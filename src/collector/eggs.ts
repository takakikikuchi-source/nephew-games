// たまご：あずけ屋さんに おなじ しゅるいの ♂と♀を あずけると、たたかいを 10回 したころに たまごが できる。
// たまごは その生き物が すむ エリアを 300歩 あるくと かえる（「こそだて」の カエルは 150歩）。
import { tone } from '../common/sound';
import { learnset } from './data/learnsets';
import { MOVES } from './data/moves';
import { SPECIES } from './data/species';
import { TRAITS } from './data/traits';
import { MAPS } from './maps';
import { eggBonusOf, learnMove, makeMon, spOf, type Mon } from './mon';
import { PARTY_MAX, type Egg, type Save } from './state';
import { choose, say, sayAll } from './ui';

export const EGG_BATTLES = 10;
const AREA_NAME: Record<string, string> = { mori: 'もり', sabaku: 'さばく', umi: 'うみ', jungle: 'ジャングル' };

export function pairOk(a: Mon | null, b: Mon | null): boolean {
  return !!a && !!b && a.sp === b.sp && !!a.gender && !!b.gender && a.gender !== b.gender && !a.boss && !b.boss;
}

function makeEgg(a: Mon, b: Mon): Egg {
  const sp = a.sp;
  const s = SPECIES[sp];
  // 親が おぼえていた わざの うち、この 生き物が おぼえられる いちばん つよい わざを 1つ
  const can = new Set(learnset(s.type, s.pattern, s.special).map((e) => e.move));
  const cands = [...a.moves, ...b.moves].map((m) => m.id).filter((id) => can.has(id));
  cands.sort((x, y) => (MOVES[y].power ?? 30) - (MOVES[x].power ?? 30));
  return { sp, bonus: eggBonusOf(a, b), steps: 0, need: TRAITS[s.trait]?.kind === 'eggFast' ? 150 : 300, inherit: cands[0] };
}

// たたかいの あと（どこで たたかっても）
export function countBattle(s: Save): void {
  const d = s.daycare;
  if (d.ready || !pairOk(d.a, d.b)) return;
  d.battles++;
  if (d.battles >= EGG_BATTLES) {
    d.ready = makeEgg(d.a!, d.b!);
    d.battles = 0;
    d.told = false;
  }
}

// 1歩 あるくたび（その生き物が すむ エリアの ときだけ ふえる）。かえる たまごを かえす
export function tickEggs(s: Save): Egg[] {
  const area = MAPS[s.pos.map]?.area;
  const out: Egg[] = [];
  for (const e of s.eggs) {
    if (SPECIES[e.sp].area !== area) continue;
    e.steps++;
    if (e.steps >= e.need) out.push(e);
  }
  return out;
}

export async function hatch(s: Save, e: Egg): Promise<void> {
  s.eggs = s.eggs.filter((x) => x !== e);
  const m = makeMon(e.sp, 1, Math.random, { eggBonus: e.bonus });
  m.fromEgg = true;
  if (e.inherit && !m.moves.some((x) => x.id === e.inherit)) learnMove(m, e.inherit, m.moves.length >= 4 ? 3 : undefined);
  s.party.push(m);
  s.seen[m.sp] = 1;
  s.caught[m.sp] = 1;
  s.eggBorn[m.sp] = 1;
  tone(784, 0.15, 'triangle', 0.12);
  tone(1046, 0.15, 'triangle', 0.12, 0.15);
  tone(1318, 0.35, 'triangle', 0.12, 0.3);
  await sayAll([
    'おや？ たまごが うごいている…',
    `たまごが かえって、${spOf(m).name}の あかちゃんが うまれた！`,
    ...(e.inherit ? [`おやから「${MOVES[e.inherit].name}」を うけついでいる！`] : []),
    ...(e.bonus ? ['おやの つよさを すこし うけついでいる きがする…'] : []),
  ]);
}

export function eggLine(e: Egg): string {
  const left = Math.max(0, e.need - e.steps);
  return `${SPECIES[e.sp].name}の たまご（${AREA_NAME[SPECIES[e.sp].area]}で あと ${left}{歩|ほ}）`;
}

// あずけ屋さんの「たまごの へや」
export async function eggRoom(s: Save): Promise<void> {
  for (;;) {
    const d = s.daycare;
    const now = [d.a, d.b].map((m) => (m ? `${spOf(m).name}${m.gender === 'm' ? '♂' : '♀'} Lv${m.lv}` : 'あき')).join('　／　');
    const room = s.party.length + s.eggs.length < PARTY_MAX;
    const v = await choose<'get' | 'put' | 'take' | 'back'>(
      `たまごの へや：${now}<br>${d.ready ? '<b>たまごが うまれているよ！</b>' : pairOk(d.a, d.b) ? `なかよく くらしているよ（あと ${EGG_BATTLES - d.battles}{回|かい} たたかうころ）` : 'おなじ しゅるいの ♂と♀を あずけると、たまごが うまれるよ'}`,
      [
        { label: 'たまごを もらう', value: 'get', disabled: !d.ready || !room, sub: !room ? 'つれている なかまが いっぱい' : '' },
        { label: 'あずける', value: 'put', disabled: !!(d.a && d.b) || s.party.length <= 1 },
        { label: 'ひきとる', value: 'take', disabled: !(d.a || d.b) || !room },
        { label: 'もどる', value: 'back', cls: 'back' },
      ],
    );
    if (v === 'back') return;
    if (v === 'get' && d.ready) {
      s.eggs.push(d.ready);
      const e = d.ready;
      d.ready = null;
      tone(988, 0.12, 'square', 0.1);
      await say(`たまごを もらった！ ${AREA_NAME[SPECIES[e.sp].area]}を ${e.need}{歩|ほ} あるくと かえるよ。{生|い}き{物|もの}は すみやすい ところで そだつんだ。`);
    } else if (v === 'put') {
      const i = await choose<number>('だれを あずける？', [
        ...s.party.map((m, i) => ({ label: `${spOf(m).name}${m.gender === 'm' ? '♂' : m.gender === 'f' ? '♀' : ''} Lv${m.lv}`, sub: m.boss ? 'ボスは たまごを つくれない' : '', value: i, disabled: !!m.boss || !m.gender })),
        { label: 'やめる', value: -1, cls: 'back' },
      ]);
      if (i >= 0) {
        const [m] = s.party.splice(i, 1);
        if (!d.a) d.a = m;
        else d.b = m;
        d.battles = 0;
        await say(`${spOf(m).name}を たまごの へやに あずけた。`);
        if (d.a && d.b && !pairOk(d.a, d.b)) await say('この ふたりでは たまごは うまれないみたい…（おなじ しゅるいの ♂と♀が ひつよう）');
      }
    } else if (v === 'take') {
      const list = [d.a, d.b];
      const i = await choose<number>('だれを ひきとる？', [...list.map((m, i) => ({ label: m ? `${spOf(m).name} Lv${m.lv}` : 'あき', value: i, disabled: !m })), { label: 'やめる', value: -1, cls: 'back' }]);
      if (i >= 0 && list[i]) {
        s.party.push(list[i]!);
        if (i === 0) d.a = null;
        else d.b = null;
        d.battles = 0;
        await say(`${spOf(s.party[s.party.length - 1]).name}を ひきとった。`);
      }
    }
  }
}
