// わざの本（店で かう）と、師匠の「わざを おもいだす」。
import { tone } from '../common/sound';
import { rb } from '../common/text';
import { MOVES } from './data/moves';
import { TYPES } from './data/types';
import { offerMove } from './growth';
import { learnsetOf, spOf, type Mon } from './mon';
import { bossesBeaten, type Save } from './state';
import { chip, choose, say } from './ui';

export interface BookDef {
  move: string;
  price: number;
  need: number; // たおした ボスの 数
}
// タイプごとに 3さつ（200P／400P／600P）。タイプなしの 本は だれでも おぼえられる。
const SHELF: [string, string, string][] = [
  ['gedoku', 'kiaidame', 'nemuru'],
  ['dokuwohaku', 'moudokukiba', 'tobikakaru'],
  ['doro', 'mimisen', 'noshikakaru'],
  ['dokunoke', 'cantharidin', 'kamikudaku'],
  ['ito', 'shinkei', 'tobitsuku'],
  ['sumi', 'morinoha', 'oonami'],
  ['hanadesagasu', 'yodare', 'horikaesu'],
  ['sunaabi', 'dokumushi', 'maiagaru'],
];
const TIERS = [
  { price: 200, need: 0 },
  { price: 400, need: 1 },
  { price: 600, need: 3 },
];
export const BOOKS: BookDef[] = TIERS.flatMap((t, i) => SHELF.map((row) => ({ move: row[i], ...t })));
export const bookOf = (move: string) => BOOKS.find((b) => b.move === move);

export function canRead(m: Mon, move: string): 'ok' | 'type' | 'known' {
  const t = MOVES[move].type;
  if (m.moves.some((x) => x.id === move)) return 'known';
  if (t !== 'none' && t !== spOf(m).type) return 'type';
  return 'ok';
}

const bookName = (move: string) => `わざの本「${MOVES[move].name}」`;

// 本を つかう。つかったら true
export async function readBook(s: Save, move: string): Promise<boolean> {
  const mv = MOVES[move];
  const i = await choose<number>(`${bookName(move)}<br>${chip(mv.type)} ${rb(mv.desc || `いりょく${mv.power}`)}<br>だれに おしえる？`, [
    ...s.party.map((m, i) => {
      const r = canRead(m, move);
      return { label: `${spOf(m).name} Lv${m.lv}`, sub: r === 'ok' ? 'おぼえられる！' : r === 'known' ? 'もう おぼえている' : 'タイプが ちがうので おぼえられない', value: i, disabled: r !== 'ok' };
    }),
    { label: 'やめる', value: -1, cls: 'back' },
  ]);
  if (i < 0) return false;
  const m = s.party[i];
  const before = m.moves.map((x) => x.id).join();
  await offerMove(m, move);
  if (m.moves.map((x) => x.id).join() === before) return false; // あきらめた
  return true;
}

// 店の 本だな（まず タイプを えらんで、つぎに 本を えらぶ）
const SHELF_TYPES = ['none', 'rep', 'amp', 'ins', 'spi', 'sea', 'mam', 'bird'] as const;
const shelfName = (t: string) => (t === 'none' ? 'ふつう（だれでも）' : TYPES[t as keyof typeof TYPES].name);
export async function bookShop(s: Save): Promise<void> {
  const beaten = bossesBeaten(s);
  const list = BOOKS.filter((b) => b.need <= beaten);
  const more = BOOKS.some((b) => b.need > beaten);
  for (;;) {
    const t = await choose<string>(
      `みせの人「わざの本は、本に かいてある タイプの {生|い}き{物|もの}なら おぼえられるよ。どの タイプの 本？」<br>もっている ポイント：<b>${s.points}</b>${more ? '（ボスを たおすと、本が ふえるよ）' : ''}`,
      [
        ...SHELF_TYPES.map((t) => {
          const bs = list.filter((b) => MOVES[b.move].type === t);
          const mine = s.party.filter((m) => t === 'none' || spOf(m).type === t).length;
          return { label: shelfName(t), sub: `${bs.length}さつ${mine ? `・なかまで おぼえられる ${mine}ひき` : ''}`, value: t as string };
        }),
        { label: 'やめる', value: 'back', cls: 'back' },
      ],
    );
    if (t === 'back') return;
    for (;;) {
      const v = await choose<string>(`${shelfName(t)}の 本　もっている ポイント：<b>${s.points}</b>`, [
        ...list.filter((b) => MOVES[b.move].type === t).map((b) => ({ label: `${MOVES[b.move].name}　${b.price}P`, sub: `${MOVES[b.move].desc || `いりょく${MOVES[b.move].power}`}${s.books[b.move] ? `（もっている ${s.books[b.move]}さつ）` : ''}`, value: b.move, disabled: s.points < b.price })),
        { label: 'もどる', value: 'back', cls: 'back' },
      ]);
      if (v === 'back') break;
      const bk = bookOf(v)!;
      s.points -= bk.price;
      s.books[v] = (s.books[v] ?? 0) + 1;
      tone(988, 0.08, 'square', 0.1);
      tone(1318, 0.15, 'square', 0.1, 0.08);
      await say(`${bookName(v)}を かった！ のこり ${s.points}ポイント`);
      const now = await choose<boolean>('いま なかまに おしえる？', [
        { label: 'おしえる', value: true },
        { label: 'あとで', sub: 'メニューの「どうぐ」から つかえる', value: false, cls: 'back' },
      ]);
      if (now && (await readBook(s, v))) s.books[v]--;
    }
  }
}

// 師匠：わすれた わざを おもいださせる（むりょう）
export function forgotten(m: Mon): string[] {
  const known = new Set(m.moves.map((x) => x.id));
  const out: string[] = [];
  for (const e of learnsetOf(m)) if (e.lv <= m.lv && !known.has(e.move) && !out.includes(e.move)) out.push(e.move);
  return out;
}

export async function recallMove(s: Save): Promise<void> {
  const i = await choose<number>('{師匠|ししょう}「わすれた わざを おもいださせて やろう。おかねは いらんぞ。だれじゃ？」', [
    ...s.party.map((m, i) => {
      const n = forgotten(m).length;
      return { label: `${spOf(m).name} Lv${m.lv}`, sub: n ? `おもいだせる わざ ${n}こ` : 'おもいだせる わざは ない', value: i, disabled: !n };
    }),
    { label: 'やめる', value: -1, cls: 'back' },
  ]);
  if (i < 0) return;
  const m = s.party[i];
  const id = await choose<string>('どの わざを おもいだす？（ポイントと アップグレードは ゼロから）', [
    ...forgotten(m).map((id) => ({ label: MOVES[id].name, sub: MOVES[id].desc || `いりょく${MOVES[id].power}`, value: id })),
    { label: 'やめる', value: 'back', cls: 'back' },
  ]);
  if (id === 'back') return;
  await offerMove(m, id);
}
