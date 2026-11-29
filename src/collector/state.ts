// セーブデータ（名前ごと）。
import { load, save } from '../common/storage';
import { healMon, makeMon, type Mon } from './mon';
import type { AreaId } from './data/species';

export const SAVE_VERSION = 1;
export const PARTY_MAX = 6;

export type ItemId = 'bin' | 'iibin' | 'kizu' | 'sugoikizu' | 'dokukeshi' | 'wazakusuri';
export const ITEMS: Record<ItemId, { name: string; price: number; desc: string; unlock: number }> = {
  bin: { name: 'ビン', price: 30, desc: '{生|い}き{物|もの}を つかまえる', unlock: 0 },
  kizu: { name: 'キズぐすり', price: 40, desc: 'HPを たくさん かいふく', unlock: 0 },
  dokukeshi: { name: 'どくけし', price: 30, desc: '{自分|じぶん}の {毒|どく}を すべて けす', unlock: 0 },
  wazakusuri: { name: 'わざのくすり', price: 60, desc: '1ぴきの わざの {回数|かいすう}を ぜんぶ もどす', unlock: 0 },
  iibin: { name: 'いいビン', price: 100, desc: 'ふつうの ビンより つかまえやすい', unlock: 1 },
  sugoikizu: { name: 'すごいキズぐすり', price: 150, desc: 'HPを ぜんぶ かいふく', unlock: 2 },
};
export const ITEM_IDS = Object.keys(ITEMS) as ItemId[];

export interface Pos {
  map: string;
  x: number;
  y: number;
  dir: 0 | 1 | 2 | 3; // した・みぎ・うえ・ひだり
}

export interface Egg {
  sp: string;
  bonus: number;
  steps: number;
  need: number;
  inherit?: string;
}

export interface Save {
  v: number;
  started: boolean;
  party: Mon[];
  box: Mon[];
  eggs: Egg[]; // つれて あるいている たまご（6ぴきの わくを つかう）
  daycare: { a: Mon | null; b: Mon | null; battles: number; ready: Egg | null; told?: boolean };
  items: Record<ItemId, number>;
  books: Record<string, number>; // わざの本
  points: number;
  pos: Pos;
  lastHeal: Pos;
  visited: string[]; // いったことの ある 町（ワープ）
  stage: Record<AreaId, 1 | 2>;
  bosses: Record<string, { beaten: boolean; lv: number; caught: boolean }>;
  seen: Record<string, 1>;
  caught: Record<string, 1>;
  adult: Record<string, 1>; // おとなまで そだてた
  eggBorn: Record<string, 1>;
  flags: Record<string, boolean>;
  steps: number;
  playMs: number;
}

export const START_POS: Pos = { map: 'town', x: 10, y: 14, dir: 2 };

export function newSave(): Save {
  return {
    v: SAVE_VERSION,
    started: false,
    party: [],
    box: [],
    eggs: [],
    daycare: { a: null, b: null, battles: 0, ready: null },
    items: { bin: 5, kizu: 2, dokukeshi: 0, wazakusuri: 0, iibin: 0, sugoikizu: 0 },
    books: {},
    points: 100,
    pos: { ...START_POS },
    lastHeal: { ...START_POS },
    visited: ['town'],
    stage: { mori: 1, sabaku: 1, umi: 1, jungle: 1 },
    bosses: {},
    seen: {},
    caught: {},
    adult: {},
    eggBorn: {},
    flags: {},
    steps: 0,
    playMs: 0,
  };
}

const key = (pid: string) => `collector.${pid}`;

export function loadSave(pid: string): Save {
  const raw = load<Save | null>(key(pid), null);
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.party)) return newSave();
  const s = { ...newSave(), ...raw };
  s.items = { ...newSave().items, ...(raw.items ?? {}) };
  s.stage = { ...newSave().stage, ...(raw.stage ?? {}) };
  s.daycare = { ...newSave().daycare, ...(raw.daycare ?? {}) };
  s.books = { ...(raw.books ?? {}) };
  return s;
}

export function writeSave(pid: string, s: Save): void {
  save(key(pid), s);
}

export function bossesBeaten(s: Save): number {
  return Object.values(s.bosses).filter((b) => b.beaten).length;
}

export function healAll(s: Save): void {
  for (const m of [...s.party, ...s.box]) healMon(m);
}

export function addCaught(s: Save, m: Mon): 'party' | 'box' {
  s.seen[m.sp] = 1;
  s.caught[m.sp] = 1;
  if (s.party.length + s.eggs.length < PARTY_MAX) {
    s.party.push(m);
    return 'party';
  }
  s.box.push(m);
  return 'box';
}

export function startWith(s: Save, sp: string): Mon {
  const m = makeMon(sp, 5);
  s.party = [m];
  s.seen[sp] = 1;
  s.caught[sp] = 1;
  s.started = true;
  return m;
}
