// わざの一覧（110）。いりょく・めいちゅう・回数は案。あそんでみて調整する。
import type { MoveType, TypeId } from './types';

export type MoveKind = 'atk' | 'psn' | 'det' | 'sta';
export type StatKey = 'hp' | 'atk' | 'def' | 'spd' | 'tox' | 'res';
export type StageKey = 'atk' | 'def' | 'spd' | 'acc' | 'eva';

export interface MoveDef {
  id: string;
  name: string;
  type: MoveType;
  kind: MoveKind;
  power?: number; // 1回あたり
  hits?: [number, number]; // れんぞく
  acc?: number; // めいちゅう%（なし＝かならず当たる）
  pp: number; // 0 = いくらでも
  stacks?: number; // どく：ためる数（1回あたり）
  prio?: boolean; // かならず先に動く
  contact?: number; // ○ターン、さわった相手に毒+1
  foe?: Partial<Record<StageKey, number>>; // 相手のだんかい
  self?: Partial<Record<StageKey, number>>; // 自分のだんかい
  heal?: number; // 自分のHP回復（割合）
  cure?: boolean; // 自分の毒をけす
  bind?: number; // しめつけ（ターン）
  trap?: boolean; // にげられない
  vs?: { type: TypeId; mult: number };
  charge?: 'dig' | 'fly' | 'sand'; // 1ターン かくれて つぎに こうげき
  next?: 'double' | 'sure' | 'sure15' | 'sure2' | 'psn3'; // つぎの こうげき
  evade?: boolean; // つぎの こうげきを 1回よける
  evadeTurns?: number; // ○ターン よけやすい
  counter?: boolean; // そのターン こうげきされたら 2倍で やりかえす
  guard?: { pct: number; turns: number }; // うけるダメージを へらす
  regen?: { pct: number; turns: number };
  rally?: { mult: number; turns: number }; // こうげきが ○倍
  critUp?: number; // ○ターン きゅうしょ アップ
  sleep?: boolean; // HPぜんぶ回復して 2ターン ねむる
  rollout?: boolean; // 当たるたびに 強くなる
  steal?: boolean; // 相手の毒の半分だけ さらに ためる
  para?: boolean; // しびれやすい
  ambushNext?: boolean; // つぎの こうげきを よけて、その次が2倍
  struggle?: boolean; // たいあたり（わざが なくなったとき）
  special?: boolean; // 専用わざ
  desc: string;
}

const A = (id: string, name: string, type: MoveType, power: number, acc: number, pp: number, desc = '', more: Partial<MoveDef> = {}): MoveDef => ({ id, name, type, kind: 'atk', power, acc, pp, desc, ...more });
const P = (id: string, name: string, type: MoveType, power: number, acc: number, pp: number, stacks: number, desc: string, more: Partial<MoveDef> = {}): MoveDef => ({ id, name, type, kind: 'psn', power, acc, pp, stacks, desc, ...more });
const S = (id: string, name: string, type: MoveType, pp: number, desc: string, more: Partial<MoveDef> = {}): MoveDef => ({ id, name, type, kind: 'sta', pp, desc, ...more });
const D = (id: string, name: string, type: MoveType): MoveDef => ({ id, name, type, kind: 'det', power: 15, acc: 100, pp: 10, desc: 'たまった{毒|どく}を {一気|いっき}に ばくはつ（たまった {毒|どく}が おおいほど つよい）' });

const LIST: MoveDef[] = [
  // ---- タイプなし ----
  A('taiatari', 'たいあたり', 'none', 35, 100, 0, 'わざが ぜんぶ なくなったときの わざ', { struggle: true }),
  A('fuiuchi', 'ふいうち', 'none', 30, 100, 20, 'かならず {先|さき}に うごく', { prio: true }),
  S('gedoku', 'げどく', 'none', 15, '{自分|じぶん}の {毒|どく}を けし、HPを すこし かいふく', { cure: true, heal: 0.15 }),
  S('kakureru', 'かくれる', 'none', 10, 'つぎの こうげきを 1{回|かい} よける', { evade: true }),
  S('tame', 'ちからをためる', 'none', 10, 'つぎの こうげきが とても つよくなる', { next: 'double' }),
  S('niramu', 'にらむ', 'none', 20, '{相手|あいて}の こうげきを さげる', { acc: 100, foe: { atk: -1 } }),
  S('marukunaru', 'まるくなる', 'none', 20, '{自分|じぶん}の ぼうぎょを あげる', { self: { def: 1 } }),
  S('kiaidame', 'きあいだめ', 'none', 15, '3ターン、きゅうしょ（とても いたい ところ）に {当|あ}たりやすい', { critUp: 3 }),
  S('nemuru', 'ねむる', 'none', 5, 'HPが ぜんぶ もどるが、2ターン ねむって うごけない', { sleep: true }),

  // ---- 爬虫類 ----
  A('kamitsuku', 'かみつく', 'rep', 50, 100, 25),
  A('shippo', 'しっぽではらう', 'rep', 40, 100, 20, '{相手|あいて}の はやさを さげる', { foe: { spd: -1 } }),
  A('zutsuki', 'ずつき', 'rep', 55, 95, 20),
  A('yorunokari', 'よるのかり', 'rep', 45, 100, 15, 'かならず {先|さき}に うごく', { prio: true }),
  A('shimeageru', 'しめあげる', 'rep', 35, 100, 15, '{相手|あいて}の はやさを さげる', { foe: { spd: -1 } }),
  A('makitsuku', 'まきつく', 'rep', 20, 90, 15, '3ターン しめつける。そのあいだ {相手|あいて}は にげられない', { bind: 3, trap: true }),
  A('tobikakaru', 'とびかかる', 'rep', 75, 90, 10),
  P('dokunokiba', 'どくのキバ', 'rep', 15, 100, 20, 2, '{毒|どく}+2'),
  P('dokuwohaku', 'どくをはく', 'rep', 10, 100, 15, 2, '{毒|どく}+2、{相手|あいて}の めいちゅうを さげる', { foe: { acc: -1 } }),
  P('nagaikiba', 'ながいキバ', 'rep', 40, 90, 10, 2, '{毒|どく}+2'),
  P('moudokukiba', 'もうどくのキバ', 'rep', 25, 90, 5, 4, '{毒|どく}+4'),
  S('moyou', 'もようでおどす', 'rep', 20, '{相手|あいて}の こうげきを さげる', { acc: 100, foe: { atk: -1 } }),
  S('dappi', 'だっぴ', 'rep', 5, 'HPを たくさん かいふくし、{毒|どく}を けす', { heal: 0.3, cure: true }),
  S('pit', 'ピットでねらう', 'rep', 15, 'つぎの こうげきが かならず {当|あ}たり、つよくなる', { next: 'sure15', special: true }),
  S('hood', 'フードをひろげる', 'rep', 10, '{相手|あいて}の こうげきを おおきく さげる', { acc: 100, foe: { atk: -2 }, special: true }),
  S('garagara', 'ガラガラならす', 'rep', 15, '{相手|あいて}の こうげきを さげ、{自分|じぶん}の はやさを あげる', { acc: 100, foe: { atk: -1 }, self: { spd: 1 }, special: true }),
  D('crash', 'どくがクラッシュ', 'rep'),

  // ---- 両生類 ----
  A('bero', 'ベロでつかまえる', 'amp', 40, 100, 25, 'かならず {先|さき}に うごく', { prio: true }),
  A('mizudeppou', 'みずでっぽう', 'amp', 45, 100, 25),
  A('tobihaneru', 'とびはねる', 'amp', 60, 95, 15),
  A('noshikakaru', 'のしかかる', 'amp', 65, 95, 10),
  P('dokunoshiru', 'どくのしる', 'amp', 10, 100, 20, 2, '{毒|どく}+2。3ターン、さわった{相手|あいて}にも{毒|どく}+1', { contact: 3 }),
  P('dokunoawa', 'どくのあわ', 'amp', 10, 100, 15, 1, '2{回|かい} {当|あ}たる。{当|あ}たるたびに{毒|どく}+1', { hits: [2, 2] }),
  P('mimisen', 'みみせんのどく', 'amp', 20, 95, 10, 3, '{毒|どく}+3'),
  S('keikoku', 'けいこくしょく', 'amp', 20, '{相手|あいて}の こうげきを さげる', { acc: 100, foe: { atk: -1 } }),
  S('nakigoe', 'なきごえ', 'amp', 20, '{相手|あいて}の はやさを さげる', { acc: 100, foe: { spd: -1 } }),
  S('doro', 'どろをかける', 'amp', 15, '{相手|あいて}の めいちゅうを さげる', { acc: 100, foe: { acc: -1 } }),
  S('kakuremino', 'かくれみの', 'amp', 10, '2ターン、こうげきを よけやすい', { evadeTurns: 2 }),
  S('nebaneba', 'ねばねばのひふ', 'amp', 10, '3ターン、うけるダメージが へる', { guard: { pct: 0.3, turns: 3 } }),
  S('saisei', 'さいせいする', 'amp', 5, '3ターン、まいターン HPが すこし もどる', { regen: { pct: 0.1, turns: 3 } }),
  D('burst', 'どくせんバースト', 'amp'),

  // ---- 昆虫 ----
  A('surudoiago', 'するどいアゴ', 'ins', 50, 100, 25),
  A('hanekaze', 'はねかぜ', 'ins', 40, 100, 25),
  A('kamikudaku', 'かみくだく', 'ins', 65, 95, 10),
  A('kumogari', 'クモがり', 'ins', 50, 100, 15, 'クモ・サソリに とても よく きく', { vs: { type: 'spi', mult: 2 } }),
  A('renzokusashi', 'れんぞくさし', 'ins', 18, 95, 10, '2〜4{回|かい} {当|あ}たる', { hits: [2, 4] }),
  A('arinogyouretsu', 'ありのぎょうれつ', 'ins', 15, 90, 10, '2〜5{回|かい} {当|あ}たる', { hits: [2, 5] }),
  A('mure', 'むれでおそう', 'ins', 20, 90, 5, '3{回|かい} {当|あ}たる', { hits: [3, 3] }),
  P('dokubari', 'どくばり', 'ins', 15, 100, 20, 2, '{毒|どく}+2'),
  P('chikuchiku', 'ちくちくのけ', 'ins', 8, 100, 20, 1, '2{回|かい} {当|あ}たる。{当|あ}たるたびに{毒|どく}+1', { hits: [2, 2] }),
  P('gisan', 'ぎさんをかける', 'ins', 15, 100, 20, 2, '{毒|どく}+2、{相手|あいて}の ぼうぎょを さげる', { foe: { def: -1 } }),
  P('dokunoke', 'どくのけ', 'ins', 10, 100, 15, 2, '{毒|どく}+2。3ターン、さわった{相手|あいて}にも{毒|どく}+1', { contact: 3 }),
  P('tadareru', 'ただれるえき', 'ins', 10, 100, 15, 2, '{毒|どく}+2。3ターン、さわった{相手|あいて}にも{毒|どく}+1', { contact: 3 }),
  P('cantharidin', 'カンタリジン', 'ins', 25, 90, 5, 3, '{毒|どく}+3'),
  S('habataku', 'はばたく', 'ins', 20, '{自分|じぶん}の はやさを あげる', { self: { spd: 1 } }),
  S('nakama', 'なかまをよぶ', 'ins', 5, '3ターン、こうげきが つよくなる', { rally: { mult: 1.5, turns: 3 } }),
  D('finish', 'どくばりフィニッシュ', 'ins'),

  // ---- クモ・サソリ ----
  A('tsukami', 'つかみかかる', 'spi', 45, 100, 20, '{相手|あいて}は にげられない', { trap: true }),
  A('shinobi', 'しのびよる', 'spi', 35, 100, 20, 'かならず {先|さき}に うごく', { prio: true }),
  A('takusannoashi', 'たくさんのあし', 'spi', 25, 100, 20, '2{回|かい} {当|あ}たる', { hits: [2, 2] }),
  A('nidangami', 'にだんがみ', 'spi', 30, 95, 15, '2{回|かい} {当|あ}たる', { hits: [2, 2] }),
  A('ooago', 'おおあごでかむ', 'spi', 55, 100, 15),
  A('tobitsuku', 'とびつく', 'spi', 60, 95, 15),
  P('kumokiba', 'クモのどくキバ', 'spi', 15, 100, 20, 2, '{毒|どく}+2'),
  P('sasoribari', 'サソリのどくばり', 'spi', 20, 95, 15, 3, '{毒|どく}+3'),
  P('shinkei', 'しんけいどくのキバ', 'spi', 25, 90, 10, 3, '{毒|どく}+3、しびれやすい', { para: true }),
  S('ito', 'いとでしばる', 'spi', 15, '{相手|あいて}の はやさを おおきく さげる', { acc: 95, foe: { spd: -2 } }),
  S('ami', 'あみをはる', 'spi', 10, '{相手|あいて}の はやさを さげ、にげられなくする', { acc: 100, foe: { spd: -1 }, trap: true }),
  S('burasagaru', 'いとでぶらさがる', 'spi', 10, '2ターン、こうげきを よけやすい', { evadeTurns: 2 }),
  S('anamachi', 'あなでまちぶせ', 'spi', 10, 'そのターンに こうげきされたら、とても つよく やりかえす', { counter: true, prio: true }),
  S('karawonugu', 'からをぬぐ', 'spi', 5, 'HPを たくさん かいふくし、{毒|どく}を けす', { heal: 0.3, cure: true }),
  D('amibaku', 'どくのあみばくはつ', 'spi'),

  // ---- 海の生き物 ----
  A('uzushio', 'うずしお', 'sea', 45, 100, 25),
  A('shiofuki', 'しおふき', 'sea', 50, 100, 20),
  A('oonami', 'おおなみ', 'sea', 75, 90, 10),
  A('sunanimoguru', 'すなにもぐる', 'sea', 70, 100, 10, '1ターン もぐって よけ、つぎの ターンに こうげき', { charge: 'sand' }),
  P('togehire', 'トゲのヒレ', 'sea', 15, 100, 20, 2, '{毒|どく}+2'),
  P('higetoge', 'ひげのトゲ', 'sea', 15, 100, 20, 2, '{毒|どく}+2'),
  P('shokushu', 'しょくしゅでさす', 'sea', 10, 95, 10, 2, '2{回|かい} {当|あ}たる。{毒|どく}+3', { hits: [2, 2] }),
  P('kurage', 'くらげのむれ', 'sea', 10, 90, 10, 1, '3{回|かい} {当|あ}たる。{当|あ}たるたびに{毒|どく}+1', { hits: [3, 3] }),
  P('nusunda', 'ぬすんだどく', 'sea', 15, 100, 10, 0, '{相手|あいて}に たまった{毒|どく}を まねして、さらに ためる', { steal: true }),
  P('morinoha', 'もりのようなは', 'sea', 30, 85, 5, 4, '{毒|どく}+4'),
  S('sumi', 'すみをはく', 'sea', 15, '{相手|あいて}の めいちゅうを さげる', { acc: 100, foe: { acc: -1 } }),
  S('iwanibakeru', 'いわにばける', 'sea', 10, 'つぎの こうげきを 1{回|かい}よけ、その つぎの こうげきが とても つよくなる', { ambushNext: true }),
  S('togetoge', 'トゲトゲのからだ', 'sea', 10, '3ターン、ぼうぎょが あがり、さわった{相手|あいて}に{毒|どく}+1', { contact: 3, self: { def: 1 } }),
  S('awa', 'あわでつつむ', 'sea', 15, '3ターン、うけるダメージが へる', { guard: { pct: 0.3, turns: 3 } }),
  S('fukuramu', 'ふくらむ', 'sea', 10, '3ターン、うけるダメージが とても へる', { guard: { pct: 0.5, turns: 3 } }),
  D('impact', 'どくしおインパクト', 'sea'),

  // ---- ほにゅう類 ----
  A('hikkaku', 'ひっかく', 'mam', 45, 100, 25),
  A('subayakami', 'すばやいかみつき', 'mam', 40, 100, 25, 'かならず {先|さき}に うごく', { prio: true }),
  A('mizunitobikomu', 'みずにとびこむ', 'mam', 50, 100, 15, '{海|うみ}の{生|い}き{物|もの}に よく きく', { vs: { type: 'sea', mult: 1.5 } }),
  A('korogaru', 'ころがる', 'mam', 20, 90, 15, '{当|あ}たるたびに {強|つよ}くなる（5{回|かい}まで）', { rollout: true }),
  A('horikaesu', 'ほりかえす', 'mam', 70, 100, 10, '1ターン {土|つち}に もぐって よけ、つぎの ターンに こうげき', { charge: 'dig' }),
  P('kezume', 'けづめ', 'mam', 20, 100, 15, 2, '{毒|どく}+2'),
  P('yodare', 'どくのよだれ', 'mam', 20, 100, 15, 2, '{毒|どく}+2、しびれやすい', { para: true }),
  S('hanadesagasu', 'はなでさがす', 'mam', 20, 'つぎの こうげきが かならず {当|あ}たる', { next: 'sure' }),
  S('kewosakadateru', 'けをさかだてる', 'mam', 15, '{相手|あいて}の こうげきを さげる', { acc: 100, foe: { atk: -1 } }),
  S('tamekomu', 'ためこむ', 'mam', 10, 'HPを すこし かいふくし、ぼうぎょを あげる', { heal: 0.2, self: { def: 1 } }),
  S('hiji', 'ひじのどくをなめる', 'mam', 10, 'つぎの こうげきに {毒|どく}+3 が つく', { next: 'psn3', special: true }),
  S('denki', 'でんきでさがす', 'mam', 15, 'つぎの こうげきが かならず {当|あ}たり、とても つよくなる', { next: 'sure2', special: true }),
  D('zumebaku', 'どくづめバースト', 'mam'),

  // ---- 鳥類 ----
  A('tsutsuku', 'つつく', 'bird', 45, 100, 25),
  A('tsuibamu', 'ついばむ', 'bird', 15, 95, 15, '2〜4{回|かい} {当|あ}たる', { hits: [2, 4] }),
  A('tsubasa', 'つばさでうつ', 'bird', 55, 100, 15),
  A('kick', 'キック', 'bird', 70, 95, 10, '{爬虫類|はちゅうるい}に よく きく', { vs: { type: 'rep', mult: 1.5 } }),
  A('maiagaru', 'まいあがる', 'bird', 70, 95, 10, '1ターン {空|そら}へ にげて よけ、つぎの ターンに こうげき', { charge: 'fly' }),
  P('dokunohane', 'どくのはね', 'bird', 15, 100, 20, 2, '{毒|どく}+2'),
  P('dokumushi', 'どくむしをたべる', 'bird', 20, 95, 10, 3, '{毒|どく}+3'),
  S('habatakikaze', 'はばたきかぜ', 'bird', 15, '{相手|あいて}の めいちゅうを さげる', { acc: 100, foe: { acc: -1 } }),
  S('sunaabi', 'すなあび', 'bird', 10, '{毒|どく}を けし、HPを すこし かいふく', { cure: true, heal: 0.15 }),
  D('hanebaku', 'どくばねバースト', 'bird'),
];

export const MOVES: Record<string, MoveDef> = Object.fromEntries(LIST.map((m) => [m.id, m]));
export const MOVE_IDS = LIST.map((m) => m.id);
export const DETONATE_OF: Record<string, string> = { rep: 'crash', amp: 'burst', ins: 'finish', spi: 'amibaku', sea: 'impact', mam: 'zumebaku', bird: 'hanebaku' };

export function moveName(id: string): string {
  return MOVES[id]?.name ?? id;
}
