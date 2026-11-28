// おぼえる順：タイプごとに 5つの型（A そっこう／B どくため／C きばく／D まもり／E くせもの）。
// 生き物ごとに どれか1つを使う。Lv1 は 2つ おぼえている。
import type { TypeId } from './types';

export type Pattern = 'A' | 'B' | 'C' | 'D' | 'E';
export const PATTERN_NAMES: Record<Pattern, string> = { A: 'そっこう', B: 'どくため', C: 'きばく', D: 'まもり', E: 'くせもの' };
const LV: Record<Pattern, number[]> = {
  A: [1, 1, 3, 6, 9, 13, 17, 22, 28],
  B: [1, 1, 4, 7, 11, 15, 19, 24, 30],
  C: [1, 1, 5, 8, 10, 14, 18, 23, 29],
  D: [1, 1, 4, 8, 12, 16, 20, 25, 31],
  E: [1, 1, 3, 7, 11, 14, 19, 24, 29],
};

type Row = Record<Pattern, string[]>;
const T: Record<Exclude<TypeId, 'chimera'>, Row> = {
  rep: {
    A: ['kamitsuku', 'dokunokiba', 'fuiuchi', 'shippo', 'zutsuki', 'tobikakaru', 'kiaidame', 'crash', 'moudokukiba'],
    B: ['kamitsuku', 'dokunokiba', 'niramu', 'dokuwohaku', 'kiaidame', 'makitsuku', 'moudokukiba', 'gedoku', 'crash'],
    C: ['kamitsuku', 'dokunokiba', 'shippo', 'crash', 'nagaikiba', 'shimeageru', 'tame', 'moudokukiba', 'tobikakaru'],
    D: ['kamitsuku', 'marukunaru', 'dokunokiba', 'dappi', 'shimeageru', 'gedoku', 'crash', 'tobikakaru', 'nemuru'],
    E: ['kamitsuku', 'dokunokiba', 'niramu', 'moyou', 'yorunokari', 'makitsuku', 'kakureru', 'crash', 'moudokukiba'],
  },
  amp: {
    A: ['bero', 'dokunoshiru', 'fuiuchi', 'tobihaneru', 'mizudeppou', 'noshikakaru', 'kiaidame', 'burst', 'mimisen'],
    B: ['bero', 'dokunoshiru', 'keikoku', 'dokunoawa', 'doro', 'mimisen', 'tobihaneru', 'gedoku', 'burst'],
    C: ['bero', 'dokunoshiru', 'mizudeppou', 'burst', 'dokunoawa', 'tame', 'mimisen', 'noshikakaru', 'saisei'],
    D: ['bero', 'marukunaru', 'dokunoshiru', 'nebaneba', 'saisei', 'gedoku', 'burst', 'noshikakaru', 'nemuru'],
    E: ['bero', 'dokunoshiru', 'nakigoe', 'doro', 'kakuremino', 'keikoku', 'tobihaneru', 'burst', 'mimisen'],
  },
  ins: {
    A: ['surudoiago', 'dokubari', 'fuiuchi', 'hanekaze', 'kamikudaku', 'renzokusashi', 'nakama', 'finish', 'mure'],
    B: ['surudoiago', 'dokubari', 'niramu', 'chikuchiku', 'gisan', 'dokunoke', 'cantharidin', 'gedoku', 'finish'],
    C: ['surudoiago', 'dokubari', 'habataku', 'finish', 'gisan', 'tame', 'cantharidin', 'renzokusashi', 'arinogyouretsu'],
    D: ['surudoiago', 'marukunaru', 'dokubari', 'tadareru', 'kakureru', 'gedoku', 'finish', 'kamikudaku', 'nemuru'],
    E: ['surudoiago', 'dokubari', 'habataku', 'hanekaze', 'kumogari', 'arinogyouretsu', 'nakama', 'finish', 'mure'],
  },
  spi: {
    A: ['tsukami', 'kumokiba', 'shinobi', 'takusannoashi', 'tobitsuku', 'ooago', 'kiaidame', 'amibaku', 'shinkei'],
    B: ['tsukami', 'kumokiba', 'niramu', 'ito', 'sasoribari', 'ami', 'shinkei', 'gedoku', 'amibaku'],
    C: ['tsukami', 'kumokiba', 'shinobi', 'amibaku', 'sasoribari', 'tame', 'shinkei', 'nidangami', 'tobitsuku'],
    D: ['tsukami', 'marukunaru', 'kumokiba', 'karawonugu', 'anamachi', 'gedoku', 'amibaku', 'nidangami', 'nemuru'],
    E: ['tsukami', 'kumokiba', 'ito', 'burasagaru', 'ami', 'takusannoashi', 'anamachi', 'amibaku', 'shinkei'],
  },
  sea: {
    A: ['uzushio', 'togehire', 'fuiuchi', 'shiofuki', 'kurage', 'oonami', 'kiaidame', 'impact', 'morinoha'],
    B: ['uzushio', 'togehire', 'niramu', 'higetoge', 'sumi', 'shokushu', 'morinoha', 'gedoku', 'impact'],
    C: ['uzushio', 'togehire', 'shiofuki', 'impact', 'shokushu', 'tame', 'nusunda', 'oonami', 'morinoha'],
    D: ['uzushio', 'marukunaru', 'togehire', 'togetoge', 'fukuramu', 'gedoku', 'impact', 'awa', 'nemuru'],
    E: ['uzushio', 'togehire', 'sumi', 'iwanibakeru', 'sunanimoguru', 'nusunda', 'awa', 'impact', 'kurage'],
  },
  mam: {
    A: ['hikkaku', 'kezume', 'subayakami', 'fuiuchi', 'korogaru', 'mizunitobikomu', 'kiaidame', 'zumebaku', 'yodare'],
    B: ['hikkaku', 'kezume', 'niramu', 'yodare', 'hanadesagasu', 'tamekomu', 'kewosakadateru', 'gedoku', 'zumebaku'],
    C: ['hikkaku', 'kezume', 'subayakami', 'zumebaku', 'yodare', 'tame', 'kiaidame', 'horikaesu', 'korogaru'],
    D: ['hikkaku', 'marukunaru', 'kezume', 'tamekomu', 'kewosakadateru', 'gedoku', 'zumebaku', 'horikaesu', 'nemuru'],
    E: ['hikkaku', 'kezume', 'hanadesagasu', 'horikaesu', 'kakureru', 'mizunitobikomu', 'kewosakadateru', 'zumebaku', 'yodare'],
  },
  bird: {
    A: ['tsutsuku', 'dokunohane', 'fuiuchi', 'tsuibamu', 'tsubasa', 'kick', 'kiaidame', 'hanebaku', 'maiagaru'],
    B: ['tsutsuku', 'dokunohane', 'niramu', 'dokumushi', 'habatakikaze', 'tsuibamu', 'sunaabi', 'gedoku', 'hanebaku'],
    C: ['tsutsuku', 'dokunohane', 'tsuibamu', 'hanebaku', 'dokumushi', 'tame', 'maiagaru', 'kick', 'tsubasa'],
    D: ['tsutsuku', 'marukunaru', 'dokunohane', 'sunaabi', 'habatakikaze', 'gedoku', 'hanebaku', 'tsubasa', 'nemuru'],
    E: ['tsutsuku', 'dokunohane', 'habatakikaze', 'maiagaru', 'kakureru', 'tsuibamu', 'sunaabi', 'hanebaku', 'kick'],
  },
};

export interface LearnEntry {
  lv: number;
  move: string;
}

export function learnset(type: TypeId, pattern: Pattern, special: LearnEntry[] = []): LearnEntry[] {
  const t = type === 'chimera' ? 'rep' : type;
  const list = T[t][pattern].map((move, i) => ({ lv: LV[pattern][i], move }));
  return [...list, ...special].sort((a, b) => a.lv - b.lv);
}

// 進化したとき（Lv8・Lv18）は、型の「つぎに おぼえる わざ」を すぐ おぼえる
export function nextLearnAfter(type: TypeId, pattern: Pattern, lv: number): LearnEntry | undefined {
  return learnset(type, pattern).find((e) => e.lv > lv);
}
