// 生き物 60種類。前の30種類は ベノムモンスターの 絵と 豆知識を そのまま使う。
import { SPECIES as VENOM, type PType } from '../../venom/data';
import type { LearnEntry, Pattern } from './learnsets';
import type { StatKey } from './moves';
import type { PoisonKind, TypeId } from './types';
import { TRAITS } from './traits';

export type AreaId = 'mori' | 'sabaku' | 'umi' | 'jungle';
export type Star = 1 | 2 | 3;

export interface Species {
  id: string;
  name: string;
  type: TypeId;
  star: Star;
  area: AreaId;
  poison: PoisonKind[];
  trait: string;
  pattern: Pattern;
  art: string; // ベノムの生き物id、または 'boss:xxx'（新しい絵ができるまでの かり）
  hue?: number; // かりの絵の 色かえ
  facts: string[];
  special?: LearnEntry[];
  growth: Record<StatKey, number>;
  base: Record<StatKey, number>;
  isNew?: boolean;
  habitat?: string; // field / town / forest / river / sea / desert / rainforest / jungle / okinawa
  where?: string; // ほんとうに すんでいる ところ
}

// どこに 出るか：うみの生き物は うみの あさせ、川や 池の生き物は みずべ、ほかは くさむら
export type Spot = 'grass' | 'sea' | 'fresh';
export function spotOf(s: Species): Spot {
  if (s.habitat === 'sea') return 'sea';
  if (s.habitat === 'river') return 'fresh';
  return 'grass';
}
// まんなかの 野原に 出る（{日本|にほん}の 野原や 森に いるような 生き物だけ）
export const CENTER_HABITATS = ['field', 'town', 'forest', 'river'];
// 野原（まんなかの町と エリアの町の あいだ）に いる、どこにでも いる ★と ★★の 生き物
export const ROUTE_POOL = ['mamushi', 'yamakagashi', 'hikigaeru', 'mitsubachi', 'kabaki', 'uzura', 'hanmyou', 'chadoku', 'imori', 'mizutogari', 'tsumebagan', 'zarahada', 'madara'];

const NEW_INFO: Record<string, [string, string]> = {
  uzura: ['field', 'ヨーロッパから アフリカの {草原|そうげん}や {畑|はたけ}'],
  tsumebagan: ['field', 'アフリカの {川|かわ}や {沼|ぬま}の ちかくの {草原|そうげん}'],
  chimedori: ['rainforest', 'ニューギニアの {山|やま}の {森|もり}'],
  pitohui: ['rainforest', 'ニューギニアの {森|もり}'],
  burarina: ['forest', '{北|きた}アメリカの {森|もり}や くさむら'],
  mizutogari: ['river', 'ヨーロッパから アジアの {川|かわ}や {池|いけ}'],
  solenodon: ['rainforest', 'キューバの {森|もり}'],
  zarahada: ['river', '{北|きた}アメリカ {西部|せいぶ}の {森|もり}の {池|いけ}や {川|かわ}'],
  madara: ['forest', 'ヨーロッパの しめった {森|もり}'],
  oohiki: ['field', '{中南米|ちゅうなんべい}（オーストラリアにも ひろがった）'],
  ichigo: ['rainforest', '{中米|ちゅうべい}の あつい {森|もり}'],
  chadoku: ['town', '{日本|にほん}の にわや こうえんの ツバキ'],
  hanekakushi: ['field', '{日本|にほん}の {田|た}んぼや くさむら'],
  hanmyou: ['field', '{日本|にほん}の {畑|はたけ}や くさむら'],
  hiari: ['field', '{南米|なんべい}から せかいじゅうに ひろがった'],
  bekko: ['desert', 'アメリカの かわいた {土地|とち}'],
  maricopa: ['desert', 'アメリカの さばく'],
  kurogoke: ['desert', '{北|きた}アメリカの かわいた {土地|とち}や いえの まわり'],
  dokuito: ['desert', 'アメリカの いえの すきまや {物置|ものおき}'],
  dokushibo: ['rainforest', '{南米|なんべい}の あつい {森|もり}'],
  oomukade: ['rainforest', '{南米|なんべい}の あつい {森|もり}や どうくつ'],
  chironex: ['sea', 'オーストラリアの まわりの {海|うみ}'],
  oniokoze: ['sea', '{日本|にほん}の {海|うみ}の すなや いわの そこ'],
  gonzui: ['sea', '{日本|にほん}の {海|うみ}の いわば'],
  gangaze: ['sea', 'あたたかい {海|うみ}の いわば'],
  aomino: ['sea', 'せかいの あたたかい {海|うみ}の {水面|すいめん}'],
  dokuhaki: ['desert', 'アフリカの かわいた {草原|そうげん}'],
  sango: ['desert', 'アメリカ {南部|なんぶ}の かわいた {土地|とち}や {森|もり}'],
  gabon: ['rainforest', 'アフリカの あつい {森|もり}'],
  amagasa: ['jungle', '{東南|とうなん}アジアや {中国|ちゅうごく}の {森|もり}や {田|た}んぼ'],
};

type Raw = [id: string, name: string, type: TypeId, star: Star, area: AreaId, poison: PoisonKind[], trait: string, pattern: Pattern, art?: string, hue?: number, fact?: string];

const OLD: Raw[] = [
  ['mamushi', 'ニホンマムシ', 'rep', 1, 'mori', ['chi'], 'machibuse', 'A'],
  ['yamakagashi', 'ヤマカガシ', 'rep', 1, 'mori', ['chi'], 'kaerudoku', 'B'],
  ['garagara', 'ガラガラヘビ', 'rep', 2, 'sabaku', ['chi', 'kowashi'], 'ikaku', 'E'],
  ['gila', 'アメリカドクトカゲ', 'rep', 2, 'sabaku', ['itami'], 'eiyou', 'D'],
  ['taipan', 'ナイリクタイパン', 'rep', 3, 'sabaku', ['shibire', 'chi'], 'moudoku', 'C'],
  ['erabu', 'エラブウミヘビ', 'rep', 2, 'umi', ['shibire'], 'moguru', 'D'],
  ['habu', 'ハブ', 'rep', 2, 'jungle', ['kowashi', 'itami'], 'machibuse', 'A'],
  ['cobra', 'キングコブラ', 'rep', 3, 'jungle', ['shibire'], 'hebi', 'C'],
  ['mamba', 'ブラックマンバ', 'rep', 3, 'jungle', ['shibire'], 'subayai', 'A'],
  ['imori', 'アカハライモリ', 'amp', 1, 'mori', ['shibire'], 'saisei', 'D'],
  ['hikigaeru', 'ニホンヒキガエル', 'amp', 1, 'mori', ['kowashi'], 'dokuhifu', 'B'],
  ['yadoku', 'ヤドクガエル', 'amp', 2, 'jungle', ['shibire'], 'moudoku', 'C'],
  ['suzumebachi', 'オオスズメバチ', 'ins', 1, 'mori', ['itami', 'kowashi'], 'ooago', 'A'],
  ['mitsubachi', 'ミツバチ', 'ins', 1, 'mori', ['itami'], 'mure', 'E'],
  ['iraga', 'イラガ', 'ins', 1, 'mori', ['itami'], 'dokotoge', 'B'],
  ['seaka', 'セアカゴケグモ', 'spi', 1, 'mori', ['shibire'], 'dokodemo', 'B'],
  ['kabaki', 'カバキコマチグモ', 'spi', 1, 'mori', ['itami'], 'hanoie', 'D'],
  ['shidoni', 'シドニージョウゴグモ', 'spi', 2, 'mori', ['shibire'], 'hanasanai', 'A'],
  ['tobizu', 'トビズムカデ', 'spi', 1, 'mori', ['itami'], 'ashi', 'E'],
  ['sasori', 'サソリ', 'spi', 1, 'sabaku', ['shibire'], 'katai', 'D'],
  ['deathstalker', 'デスストーカー', 'spi', 2, 'sabaku', ['shibire'], 'moudoku', 'C'],
  ['minokasago', 'ミノカサゴ', 'sea', 1, 'umi', ['itami'], 'dokotoge', 'B'],
  ['akaei', 'アカエイ', 'sea', 1, 'umi', ['itami'], 'sunakakure', 'E'],
  ['torafugu', 'トラフグ', 'sea', 1, 'umi', ['shibire'], 'fukuramu', 'D'],
  ['hyoumon', 'ヒョウモンダコ', 'sea', 2, 'umi', ['shibire'], 'moudoku', 'C'],
  ['onidaruma', 'オニダルマオコゼ', 'sea', 2, 'umi', ['itami', 'kowashi'], 'gitai', 'E'],
  ['katsuo', 'カツオノエボシ', 'sea', 2, 'umi', ['itami'], 'shokushu', 'B'],
  ['anboina', 'アンボイナ', 'sea', 2, 'umi', ['shibire'], 'yari', 'C'],
  ['kamonohashi', 'カモノハシ', 'mam', 3, 'umi', ['itami'], 'denki', 'C'],
  ['loris', 'スローロリス', 'mam', 3, 'jungle', ['itami'], 'yukkuri', 'E'],
];

const NEW: Raw[] = [
  ['uzura', 'ヨーロッパウズラ', 'bird', 1, 'mori', ['shibire'], 'hayaashi', 'A', 'boss:hebikui', 25, '{毒|どく}のある くさの タネを たべた ウズラの {肉|にく}を {人|ひと}が たべると、ぐあいが わるく なることが ある。'],
  ['tsumebagan', 'ツメバガン', 'bird', 2, 'umi', ['kowashi'], 'kezume', 'D', 'boss:hebikui', 200, 'アフリカの {大|おお}きな ガン。つばさに するどい けづめが ある。{毒虫|どくむし}を たべて、その{毒|どく}を からだに ためる。'],
  ['chimedori', 'ズアオチメドリ', 'bird', 2, 'jungle', ['shibire'], 'dokuhane', 'B', 'boss:hebikui', 90, 'ニューギニアの {小鳥|ことり}。はねと ひふに、ヤドクガエルと おなじ {毒|どく}を もつ。'],
  ['pitohui', 'ズグロモリモズ', 'bird', 3, 'jungle', ['shibire'], 'moudoku', 'C', 'boss:hebikui', 330, 'せかいで はじめて「{毒|どく}の ある {鳥|とり}」と たしかめられた {鳥|とり}。はねに さわると しびれることが ある。'],
  ['burarina', 'ブラリナトガリネズミ', 'mam', 1, 'mori', ['shibire'], 'harapeko', 'A', 'boss:mongoose', 340, 'だえきに {毒|どく}が ある ネズミの なかま。いつも おなかが すいていて、{毒|どく}で うごけなくした {虫|むし}を たくわえる。'],
  ['mizutogari', 'ユーラシアミズトガリネズミ', 'mam', 1, 'umi', ['shibire'], 'mizunonaka', 'B', 'boss:mongoose', 190, '{水|みず}に もぐって さかなや カエルを とる。だえきに {毒|どく}が ある。'],
  ['solenodon', 'キューバソレノドン', 'mam', 3, 'jungle', ['shibire'], 'ikinokori', 'D', 'boss:mongoose', 30, 'きょうりゅうの じだいから すがたが あまり かわらない めずらしい いきもの。したの まえばから {毒|どく}を ながす。'],
  ['zarahada', 'ザラハダイモリ', 'amp', 2, 'mori', ['shibire'], 'moudoku', 'B', 'imori', 25, 'きたアメリカの イモリ。1ぴきで {人|ひと}を {死|し}なせるほどの フグ{毒|どく}を もつ ものも いる。'],
  ['madara', 'マダラサラマンドラ', 'amp', 2, 'mori', ['shibire'], 'keikokumoyou', 'E', 'imori', 45, 'ヨーロッパの くろと きいろの サンショウウオ。せなかから {毒|どく}を とばす。'],
  ['oohiki', 'オオヒキガエル', 'amp', 1, 'jungle', ['kowashi'], 'dokuhifu', 'D', 'hikigaeru', 15, 'みみの うしろから {毒|どく}を だす {大|おお}きな カエル。オーストラリアでは ふえすぎて こまっている。'],
  ['ichigo', 'イチゴヤドクガエル', 'amp', 2, 'jungle', ['shibire'], 'kosodate', 'A', 'yadoku', 140, 'まっかな {小|ちい}さい カエル。おかあさんが おたまじゃくしを せなかに のせて はこび、{自分|じぶん}の たまごを たべさせて そだてる。'],
  ['chadoku', 'チャドクガ', 'ins', 1, 'mori', ['itami'], 'dokotoge', 'B', 'iraga', 330, 'ツバキに つく けむし。{目|め}に {見|み}えない {毒|どく}の けが {何十万本|なんじゅうまんぼん}も ある。'],
  ['hanekakushi', 'アオバアリガタハネカクシ', 'ins', 1, 'mori', ['kowashi'], 'sawaruto', 'E', 'iraga', 120, 'つぶすと ひふが ただれる {毒|どく}を もつ {小|ちい}さな {虫|むし}。さわらずに そっと にがそう。'],
  ['hanmyou', 'マメハンミョウ', 'ins', 1, 'mori', ['kowashi'], 'shinimane', 'D', 'iraga', 200, 'からだに カンタリジンという {毒|どく}を もつ {甲虫|こうちゅう}。'],
  ['hiari', 'ヒアリ', 'ins', 1, 'sabaku', ['itami'], 'mure', 'A', 'mitsubachi', 330, 'さされると やけるように いたい アリ。みなみアメリカから せかいじゅうに ひろがった。'],
  ['bekko', 'オオベッコウバチ', 'ins', 2, 'sabaku', ['itami'], 'kumogari', 'C', 'suzumebachi', 180, 'タランチュラを かる {大|おお}きな ハチ。さされると とても いたい。'],
  ['maricopa', 'マリコパシュウカクアリ', 'ins', 3, 'sabaku', ['itami'], 'moudoku', 'C', 'mitsubachi', 320, '{毒|どく}の つよさでは {昆虫|こんちゅう}で いちばんと いわれる さばくの アリ。'],
  ['kurogoke', 'クロゴケグモ', 'spi', 2, 'sabaku', ['shibire'], 'aminomachi', 'B', 'seaka', 0, 'まっくろで おなかに あかい もようが ある クモ。しびれる {毒|どく}を もつ。'],
  ['dokuito', 'ドクイトグモ', 'spi', 1, 'sabaku', ['kowashi'], 'kakuresumu', 'C', 'kabaki', 20, 'いえの すきまに かくれすむ クモ。かまれると ひふが こわれて なかなか なおらない。'],
  ['dokushibo', 'ブラジルドクシボグモ', 'spi', 3, 'jungle', ['shibire'], 'samayou', 'A', 'shidoni', 30, 'あみを はらずに あるきまわって えものを さがす。せかいで いちばん {毒|どく}の つよい クモの ひとつ。'],
  ['oomukade', 'ペルーオオムカデ', 'spi', 2, 'jungle', ['itami'], 'koumori', 'E', 'tobizu', 40, '30センチにも なる {大|おお}きな ムカデ。コウモリを つかまえて たべることも ある。'],
  ['chironex', 'キロネックス', 'sea', 3, 'umi', ['itami', 'kowashi'], 'moudoku', 'C', 'katsuo', 150, 'はこの かたちの クラゲ。ながい しょくしゅに とても つよい {毒|どく}が ある。'],
  ['oniokoze', 'オニオコゼ', 'sea', 1, 'umi', ['itami'], 'gitai', 'D', 'onidaruma', 30, 'いわや すなに そっくりの さかな。せびれの トゲに {毒|どく}が ある。'],
  ['gonzui', 'ゴンズイ', 'sea', 1, 'umi', ['itami'], 'gonzuidama', 'A', 'minokasago', 200, 'わかい ゴンズイは たくさん あつまって ボールのように およぐ。ヒレに {毒|どく}の トゲが ある。'],
  ['gangaze', 'ガンガゼ', 'sea', 1, 'umi', ['itami'], 'togekarada', 'D', 'katsuo', 250, 'ながい トゲの ウニ。トゲが ささると おれて なかに のこり、とても いたい。'],
  ['aomino', 'アオミノウミウシ', 'sea', 2, 'umi', ['itami'], 'itadaku', 'E', 'katsuo', 60, 'カツオノエボシを たべて、その {毒|どく}の はりを {自分|じぶん}の からだに ためて つかう。'],
  ['dokuhaki', 'ドクハキコブラ', 'rep', 2, 'sabaku', ['shibire', 'kowashi'], 'dokuhaki', 'E', 'cobra', 30, '{相手|あいて}の {目|め}を ねらって {毒|どく}を とばす コブラ。'],
  ['sango', 'テキサスサンゴヘビ', 'rep', 1, 'sabaku', ['shibire'], 'keikokushima', 'B', 'erabu', 150, 'あか・きいろ・くろの しまもようの ヘビ。はでな いろは「{毒|どく}が あるぞ」の あいず。'],
  ['gabon', 'ガボンアダー', 'rep', 2, 'jungle', ['kowashi', 'chi'], 'nagaikiba', 'C', 'habu', 40, 'せかいで いちばん ながい キバを もつ ヘビ。おちばに まぎれる もようが ある。'],
  ['amagasa', 'アマガサヘビ', 'rep', 2, 'jungle', ['shibire'], 'yorunokari', 'E', 'erabu', 0, 'くろと しろの しまの ヘビ。よるに うごきまわって ほかの ヘビを たべる。'],
];

const SPECIALS: Record<string, LearnEntry[]> = {
  mamushi: [{ lv: 8, move: 'pit' }],
  habu: [{ lv: 8, move: 'pit' }],
  garagara: [{ lv: 8, move: 'pit' }, { lv: 12, move: 'garagara' }],
  cobra: [{ lv: 8, move: 'hood' }],
  dokuhaki: [{ lv: 8, move: 'hood' }],
  loris: [{ lv: 8, move: 'hiji' }],
  kamonohashi: [{ lv: 8, move: 'denki' }],
};

// 上がりやすさ：型ごとの かたむき × ★の合計（★300・★★335・★★★370）
const SUM: Record<Star, number> = { 1: 300, 2: 335, 3: 370 };
const KEYS: StatKey[] = ['hp', 'atk', 'def', 'spd', 'tox', 'res'];
const LEAN: Record<Pattern, number[]> = {
  A: [1.0, 1.3, 0.75, 1.25, 0.95, 0.75],
  B: [1.0, 0.85, 0.9, 0.9, 1.3, 1.05],
  C: [0.95, 1.1, 0.8, 0.95, 1.3, 0.9],
  D: [1.25, 0.8, 1.3, 0.7, 0.85, 1.1],
  E: [0.95, 0.9, 0.95, 1.25, 0.95, 1.0],
};
const OVERRIDE: Record<string, number[]> = {
  mamushi: [55, 50, 40, 45, 60, 50],
  suzumebachi: [45, 65, 30, 65, 45, 50],
  sasori: [50, 45, 70, 30, 55, 50],
  cobra: [70, 65, 50, 55, 70, 60],
};

function growthOf(id: string, star: Star, p: Pattern): Record<StatKey, number> {
  const o = OVERRIDE[id];
  if (o) return Object.fromEntries(KEYS.map((k, i) => [k, o[i]])) as Record<StatKey, number>;
  const w = LEAN[p];
  const tot = w.reduce((a, b) => a + b, 0);
  const g = w.map((x) => Math.round(((SUM[star] * x) / tot) / 5) * 5);
  return Object.fromEntries(KEYS.map((k, i) => [k, g[i]])) as Record<StatKey, number>;
}
// Lv1 の能力：HPは 16〜、ほかは 4〜。型と★で すこし ちがう
function baseOf(star: Star, p: Pattern, trait: string): Record<StatKey, number> {
  const w = LEAN[p];
  const r = star - 1;
  const b: Record<StatKey, number> = {
    hp: Math.round(22 + 4 * w[0] + r * 3),
    atk: Math.round(4 + 2 * w[1] + r),
    def: Math.round(4 + 2 * w[2] + r),
    spd: Math.round(4 + 2 * w[3] + r),
    tox: Math.round(4 + 2 * w[4] + r),
    res: Math.round(3 + 2 * w[5] + r),
  };
  if (TRAITS[trait]?.kind === 'hpUp') b.hp = Math.round(b.hp * 1.2);
  return b;
}

function make(r: Raw, isNew: boolean): Species {
  const [id, name, type, star, area, poison, trait, pattern, art, hue, fact] = r;
  const v = VENOM[id];
  const facts = v ? v.facts.slice() : fact ? [fact] : [];
  return {
    id, name, type, star, area, poison, trait, pattern,
    art: art ?? id,
    hue,
    facts,
    special: SPECIALS[id],
    growth: growthOf(id, star, pattern),
    base: baseOf(star, pattern, trait),
    isNew,
    habitat: v ? v.habitat : NEW_INFO[id]?.[0],
    where: v ? v.where : NEW_INFO[id]?.[1],
  };
}

const LIST: Species[] = [...OLD.map((r) => make(r, false)), ...NEW.map((r) => make(r, true))];
export const SPECIES: Record<string, Species> = Object.fromEntries(LIST.map((s) => [s.id, s]));
export const SPECIES_IDS = LIST.map((s) => s.id);
export const STARTERS = ['mamushi', 'imori', 'suzumebachi', 'tobizu'];

// ベノムモンスターの 毒の種類 → こちらの 毒の種類（同じ名前）
export const toPoisonKind = (p: PType): PoisonKind => p;

export function venomInfo(id: string) {
  return VENOM[id];
}
