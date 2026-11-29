// タイプ（生き物のなかま分け）と相性。とくいな相手には1.5倍、にがてな相手には0.75倍。
export type TypeId = 'rep' | 'amp' | 'bird' | 'ins' | 'spi' | 'sea' | 'mam' | 'chimera';
export type MoveType = TypeId | 'none';

export const TYPE_IDS: TypeId[] = ['rep', 'amp', 'bird', 'ins', 'spi', 'sea', 'mam'];

export const TYPES: Record<TypeId, { name: string; short: string; color: string }> = {
  rep: { name: '{爬虫類|はちゅうるい}', short: 'はちゅう', color: '#6f7f22' },
  amp: { name: '{両生類|りょうせいるい}', short: 'りょうせい', color: '#c94a62' },
  bird: { name: '{鳥類|ちょうるい}', short: 'とり', color: '#3f72c4' },
  ins: { name: '{昆虫|こんちゅう}', short: 'こんちゅう', color: '#b57f06' },
  spi: { name: 'クモ・サソリ', short: 'クモ', color: '#7a4fb0' },
  sea: { name: '{海|うみ}の{生|い}き{物|もの}', short: 'うみ', color: '#17857f' },
  mam: { name: 'ほにゅう{類|るい}', short: 'ほにゅう', color: '#a0522d' },
  chimera: { name: 'キメラ', short: 'キメラ', color: '#2b1b3d' },
};

// とくいな相手（1.5倍）
export const STRONG: Record<Exclude<TypeId, 'chimera'>, TypeId[]> = {
  rep: ['amp', 'sea'],
  amp: ['ins', 'spi'],
  bird: ['ins', 'mam'],
  ins: ['spi', 'rep'],
  spi: ['bird', 'mam'],
  sea: ['bird', 'amp'],
  mam: ['rep', 'sea'],
};

export const WHY: string[] = [
  '{爬虫類|はちゅうるい} → {両生類|りょうせいるい}・{海|うみ}：ヘビは カエルを たべ、ウミガメは クラゲを たべる。',
  '{両生類|りょうせいるい} → {昆虫|こんちゅう}・クモ：カエルは {虫|むし}や クモを たべる。',
  '{鳥類|ちょうるい} → {昆虫|こんちゅう}・ほにゅう{類|るい}：{鳥|とり}は {虫|むし}を たべ、ワシや タカは ネズミを とる。',
  '{昆虫|こんちゅう} → クモ・{爬虫類|はちゅうるい}：ベッコウバチは クモを かり、ヒアリは トカゲや ヘビの {子|こ}を おそう。',
  'クモ・サソリ → {鳥類|ちょうるい}・ほにゅう{類|るい}：{大|おお}きな クモは {小鳥|ことり}を たべる。ジョウゴグモの {毒|どく}は {人|ひと}や サルに よく きく。',
  '{海|うみ}の{生|い}き{物|もの} → {鳥類|ちょうるい}・{両生類|りょうせいるい}：{鳥|とり}は {水|みず}の なかでは {手|て}が だせず、{両生類|りょうせいるい}は {海|うみ}の {水|みず}に よわい。',
  'ほにゅう{類|るい} → {爬虫類|はちゅうるい}・{海|うみ}：マングースは ヘビを たべ、ラッコは タコや {貝|かい}を たべる。',
];

export function typeMult(atk: MoveType, def: TypeId): number {
  if (atk === 'none' || atk === 'chimera' || def === 'chimera') return 1;
  if (STRONG[atk].includes(def)) return 1.5;
  if ((STRONG as Record<string, TypeId[]>)[def]?.includes(atk)) return 0.75;
  return 1;
}

export type PoisonKind = 'shibire' | 'chi' | 'itami' | 'kowashi';
export const POISON_NAMES: Record<PoisonKind, string> = {
  shibire: 'しびれ',
  chi: 'ち',
  itami: 'いたみ',
  kowashi: 'こわし',
};
export const POISON_DESC: Record<PoisonKind, string> = {
  shibire: '4{回|かい}に1{回|かい}、{相手|あいて}は つぎの ターン うごけない',
  chi: 'たまった{毒|どく}の ダメージが 1.5ばい',
  itami: '{相手|あいて}の こうげきが さがる（2{回|かい}まで）',
  kowashi: 'きばくの いりょくが 1.3ばい',
};
