// コレクター2の 音楽（BGM）。音の ファイルは つかわず、ゲームの なかで その場で 鳴らす（ゲーム機ふう）。
// 曲は 文字で 書く： "c5:4 e5:2 r:2" → ド（4ぶ）・ミ（2ぶ）・やすみ（2ぶ）。1ぶ＝16分音符。
// たいこは 1小節16文字："k...s...k.k.s..." k=バスドラム s=スネア h=ハイハット c=シンバル t=わだいこ T=ひくい たいこ o=タム .=なし
import { audioCtx, getSoundSettings } from '../common/sound';

type Wave = OscillatorType | 'pulse';
interface Voice {
  notes: string;
  wave: Wave;
  vol: number;
  oct?: number; // オクターブ ずらし
  rel?: number; // 音の のこり（0〜1）
  detune?: number;
}
interface Section {
  voices: Voice[];
  drums?: string[]; // 小節ごとに くりかえす
  drumVol?: number;
}
export interface Song {
  name: string;
  bpm: number;
  key: number; // 主音（0=ド）
  intro?: Section;
  loop: Section;
  fx?: 'birds' | 'jungle' | 'sea' | 'none';
  once?: boolean; // ループしない
}

const NOTE: Record<string, number> = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };
interface Ev {
  step: number;
  len: number;
  midi: number;
}
export function parse(src: string): { evs: Ev[]; len: number } {
  const evs: Ev[] = [];
  let step = 0;
  for (const tok of src.trim().split(/\s+/)) {
    const [n, l] = tok.split(':');
    const len = Number(l);
    if (n !== 'r') {
      const m = /^([a-g])([#b]?)(\d)$/.exec(n);
      if (m) {
        const midi = 12 * (Number(m[3]) + 1) + NOTE[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
        evs.push({ step, len, midi });
      }
    }
    step += len;
  }
  return { evs, len: step };
}

// ---------------- 曲 ----------------
const v = (notes: string, wave: Wave, vol: number, more: Partial<Voice> = {}): Voice => ({ notes, wave, vol, ...more });

// 真ん中の 町：はじまり
const START: Song = {
  name: 'start', bpm: 112, key: 0,
  loop: {
    voices: [
      v('c5:4 e5:2 g5:2 c6:4 b5:2 a5:2 g5:6 e5:2 f5:4 d5:4 e5:4 g5:2 c6:2 d6:4 c6:2 b5:2 c6:12 r:4 a5:4 g5:2 f5:2 e5:4 d5:2 c5:2 d5:6 e5:2 f5:4 a5:4 g5:4 f5:2 e5:2 d5:4 g4:2 b4:2 c5:12 r:4', 'pulse', 0.05),
      v('e4:8 g4:8 d4:8 b3:8 g4:8 g4:8 e4:8 g4:8 f4:8 e4:8 f4:8 a4:8 d4:8 f4:8 e4:12 r:4', 'triangle', 0.035),
      v('c3:4 g3:4 c3:4 g3:4 c3:4 g3:4 g2:4 b2:4 c3:4 g3:4 e3:4 g3:4 f3:4 a3:4 c4:4 a3:4 f3:4 c4:4 c3:4 e3:4 d3:4 a3:4 f3:4 a3:4 g2:4 d3:4 g2:4 b2:4 c3:4 g3:4 c3:8', 'triangle', 0.07),
    ],
    drums: ['k...h.s.k.k.h.s.'],
    drumVol: 0.5,
  },
};

// 野原：のんびり
const MEADOW: Song = {
  name: 'meadow', bpm: 92, key: 5,
  loop: {
    voices: [
      v('f5:4 a5:4 c6:6 a5:2 g5:4 f5:4 d5:8 e5:4 g5:4 bb5:6 g5:2 a5:4 g5:4 f5:8 d6:4 c6:2 a5:2 bb5:4 g5:4 a5:2 g5:2 f5:4 c5:8 d5:4 e5:4 f5:4 a5:4 g5:8 f5:8', 'triangle', 0.06),
      v('f3:4 c4:4 f3:4 c4:4 bb2:4 f3:4 bb2:4 f3:4 c3:4 g3:4 c3:4 g3:4 f3:4 c4:4 f3:4 c4:4 bb2:4 f3:4 g2:4 d3:4 f3:4 c4:4 f3:4 a3:4 bb2:4 f3:4 c3:4 g3:4 c3:4 e3:4 f3:8', 'triangle', 0.06),
    ],
    drums: ['k.......h...h...'],
    drumVol: 0.3,
  },
};

// もりの 町：小鳥が 鳴いている しずかな もり
const MORI: Song = {
  name: 'mori', bpm: 76, key: 7, fx: 'birds',
  loop: {
    voices: [
      v('d5:8 b4:4 g4:4 a4:8 b4:4 d5:4 e5:8 d5:4 b4:4 a4:16 g4:4 a4:4 b4:4 d5:4 e5:8 g5:8 f#5:4 e5:4 d5:4 a4:4 g4:16', 'sine', 0.06, { rel: 0.9 }),
      v('b3:16 a3:16 g3:16 f#3:16 e3:16 g3:8 e3:8 a3:16 b3:16', 'triangle', 0.025),
      v('g2:16 d3:16 e3:16 d3:16 c3:16 e3:8 c3:8 d3:16 g2:16', 'sine', 0.06),
    ],
  },
};

// さばくの 町：たいこ
const SABAKU: Song = {
  name: 'sabaku', bpm: 100, key: 2,
  loop: {
    voices: [
      v('d5:4 f5:2 g5:2 a5:4 g5:4 f5:2 g5:2 f5:2 d5:2 c5:8 d5:4 f5:2 g5:2 a5:4 c6:4 a5:2 g5:2 f5:2 g5:2 a5:8 c6:4 a5:2 g5:2 a5:4 f5:4 g5:2 f5:2 d5:4 c5:8 d5:2 f5:2 g5:4 f5:2 d5:2 c5:4 d5:16', 'pulse', 0.045),
      v('d3:8 a2:8 d3:8 c3:8 d3:8 a2:8 d3:8 a2:8 f3:8 c3:8 d3:8 c3:8 d3:8 a2:8 d3:16', 'triangle', 0.07),
    ],
    drums: ['t.....t.T.o.T...', 't..o..t.T.oo...o'],
    drumVol: 0.7,
  },
};

// うみの 町：かいぞく（6/8）
const UMI: Song = {
  name: 'umi', bpm: 132, key: 9, fx: 'sea',
  loop: {
    voices: [
      v('a4:2 c5:2 e5:2 a5:4 g5:2 f5:2 e5:2 d5:2 e5:6 a4:2 c5:2 e5:2 a5:4 b5:2 c6:2 b5:2 a5:2 e5:6 f5:2 g5:2 a5:2 g5:2 f5:2 e5:2 d5:2 e5:2 f5:2 e5:6 c5:2 d5:2 e5:2 b4:2 c5:2 d5:2 a4:12', 'square', 0.04),
      v('a2:6 e3:6 d3:6 a2:6 a2:6 e3:6 a2:6 e3:6 d3:6 f3:6 e3:6 g#3:6 a2:6 e3:6 a2:12', 'triangle', 0.07),
    ],
    drums: ['k....s'.padEnd(12, '.'), 'k..k.s......'],
    drumVol: 0.45,
  },
};

// ジャングルの 町：ふかい ジャングル、どうぶつの なきごえ
const JUNGLE: Song = {
  name: 'jungle', bpm: 84, key: 4, fx: 'jungle',
  loop: {
    voices: [
      v('e5:6 g5:2 f#5:8 d5:6 e5:2 b4:8 e5:4 g5:4 a5:4 b5:4 a5:6 g5:2 e5:8 d6:6 b5:2 a5:8 g5:4 f#5:4 e5:8 d5:4 e5:4 f#5:4 d5:4 e5:16', 'sine', 0.055, { rel: 0.85 }),
      v('e2:8 b2:8 d2:8 a2:8 c3:8 g2:8 a2:8 b2:8 g2:8 d3:8 c3:8 b2:8 a2:8 b2:8 e2:16', 'triangle', 0.08),
    ],
    drums: ['T...o.T.T...o.o.'],
    drumVol: 0.55,
  },
};

// たたかい：はじめの 2びょうは あせる → そのあとは「たたかうぞ」の 曲を くりかえす
const ALARM = 'e5:1 d#5:1 e5:1 d#5:1 e5:1 d#5:1 e5:1 b4:1 c5:1 b4:1 c5:1 b4:1 c5:1 d5:1 d#5:2';
const BATTLE_LOOP: Voice[] = [
  v('e5:4 b4:2 e5:2 g5:4 f#5:2 e5:2 d5:4 a4:2 d5:2 f#5:8 e5:4 b4:2 e5:2 g5:4 a5:2 b5:2 a5:4 g5:2 f#5:2 g5:8 c6:6 b5:2 a5:4 g5:4 a5:6 g5:2 f#5:4 d5:4 e5:2 f#5:2 g5:2 a5:2 b5:4 a5:2 f#5:2 e5:12 r:4', 'pulse', 0.05),
  v('b4:8 g4:8 a4:8 f#4:8 b4:8 g4:8 c5:8 b4:8 e5:8 c5:8 d5:8 a4:8 b4:8 c#5:8 b4:16', 'triangle', 0.03),
  v('e2:2 e2:2 e3:2 e2:2 e2:2 e2:2 e3:2 e2:2 d2:2 d2:2 d3:2 d2:2 d2:2 d2:2 d3:2 d2:2 e2:2 e2:2 e3:2 e2:2 e2:2 e2:2 e3:2 e2:2 c2:2 c2:2 c3:2 c2:2 c2:2 c2:2 c3:2 c2:2 a1:2 a1:2 a2:2 a1:2 a1:2 a1:2 a2:2 a1:2 d2:2 d2:2 d3:2 d2:2 d2:2 d2:2 d3:2 d2:2 b1:2 b1:2 b2:2 b1:2 b1:2 b1:2 b2:2 b1:2 e2:2 e2:2 e3:2 e2:2 e2:2 e2:2 e3:2 e2:2', 'triangle', 0.08),
];
const BATTLE: Song = {
  name: 'battle', bpm: 128, key: 4,
  intro: {
    voices: [v(ALARM, 'pulse', 0.05), v('e2:1 e2:1 e2:1 e2:1 e2:1 e2:1 e2:1 e2:1 e2:1 e2:1 e2:1 e2:1 e2:1 e2:1 e2:1 e2:1', 'triangle', 0.07)],
    drums: ['k.k.k.k.s.s.ssss'],
    drumVol: 0.55,
  },
  loop: { voices: BATTLE_LOOP, drums: ['k...s...k.k.s..h'], drumVol: 0.5 },
};

// ボス戦：おそく・おもく。つよさと こわさ
const BOSS: Song = {
  name: 'boss', bpm: 96, key: 4,
  intro: {
    voices: [
      v('e4:2 e4:2 e4:2 f4:2 e4:8', 'square', 0.05),
      v('e3:2 e3:2 e3:2 f3:2 e3:8', 'sawtooth', 0.02),
      v('e1:16', 'triangle', 0.1),
    ],
    drums: ['c...t...t.t.tooo'],
    drumVol: 0.7,
  },
  loop: {
    voices: [
      v('e5:6 f5:2 e5:4 b4:4 c5:4 b4:4 a#4:8 e5:6 f5:2 g5:4 f5:4 e5:12 r:4 g5:6 a5:2 b5:4 c6:4 b5:4 a5:4 g5:4 f5:4 e5:4 f5:4 g5:2 f5:2 e5:2 d#5:2 e5:16', 'square', 0.045),
      v('e4:6 f4:2 e4:4 b3:4 c4:4 b3:4 a#3:8 e4:6 f4:2 g4:4 f4:4 e4:12 r:4 g4:6 a4:2 b4:4 c5:4 b4:4 a4:4 g4:4 f4:4 e4:4 f4:4 g4:2 f4:2 e4:2 d#4:2 e4:16', 'sawtooth', 0.018),
      v('e3:16 c3:8 a#2:8 e3:16 e3:16 g3:16 f3:16 c3:8 b2:8 e3:16', 'sawtooth', 0.014, { detune: 8 }),
      v('e2:4 e2:4 e2:4 e2:4 c2:4 c2:4 a#1:4 a#1:4 e2:4 e2:4 e2:4 e2:4 e2:4 b1:4 e2:4 f2:4 g2:4 g2:4 a2:4 a2:4 b1:4 b1:4 f2:4 f2:4 c2:4 c2:4 b1:4 b1:4 e2:8 e1:8', 'triangle', 0.1),
    ],
    drums: ['t...k...t.k.s...', 't...k...t.k.s.oo'],
    drumVol: 0.65,
  },
};

// キメラ戦：こわい
const CHIMERA: Song = {
  name: 'chimera', bpm: 138, key: 0,
  intro: {
    voices: [
      v('c4:8 f#4:8 c4:8 b3:8', 'sawtooth', 0.03),
      v('c#4:8 g4:8 c#4:8 c4:8', 'sawtooth', 0.025, { detune: 12 }),
      v('c2:16 c2:16', 'triangle', 0.09),
    ],
    drums: ['k..k............', 'k..k....k..k.ooo'],
    drumVol: 0.7,
  },
  loop: {
    voices: [
      v('c5:2 gb5:2 f5:4 c5:2 db5:2 c5:4 eb5:2 d5:2 db5:2 c5:2 b4:8 c5:2 gb5:2 g5:4 ab5:2 g5:2 gb5:4 f5:2 eb5:2 d5:2 db5:2 c5:8 c6:4 b5:4 bb5:4 a5:4 ab5:4 g5:4 gb5:4 f5:4 eb5:2 gb5:2 c6:2 gb5:2 eb5:2 c5:2 gb4:4 c5:16', 'pulse', 0.045),
      v(`${'c2:2 c2:2 db2:2 c2:2 g1:2 c2:2 gb1:2 c2:2 '.repeat(8)}`, 'triangle', 0.09),
      v('c4:16 db4:16 c4:16 b3:16 c4:16 db4:16 gb3:16 c4:16', 'sawtooth', 0.018, { detune: 9 }),
    ],
    drums: ['k..k....s..k..s.', 'k..k....s..k.ooo'],
    drumVol: 0.6,
  },
};

// かったとき：「やったー！」と かけあがって → おなじ 音いろの まま、ゆっくり おりてきて ほっと する
const VICTORY: Song = {
  name: 'victory', bpm: 138, key: 0,
  intro: {
    voices: [
      v('c5:1 e5:1 g5:1 c6:1 e6:4 r:2 c6:2 d6:2 e6:2 f6:2 e6:2 d6:2 c6:2 e6:2 g6:6', 'pulse', 0.06),
      v('r:4 c6:4 r:2 a5:2 b5:2 c6:2 d6:2 c6:2 b5:2 a5:2 c6:2 e6:6', 'square', 0.03),
      v('c3:4 g3:4 c3:4 g3:4 f3:4 g3:4 c3:8', 'triangle', 0.09),
    ],
    drums: ['c...s...k.k.s.ss', 'k.k.ssssk.k.c...'],
    drumVol: 0.6,
  },
  loop: {
    voices: [
      v('e6:4 d6:2 c6:2 g5:8 a5:4 b5:2 c6:2 d6:8 e6:4 f6:2 e6:2 d6:4 c6:2 b5:2 c6:16', 'pulse', 0.045),
      v('c6:4 b5:2 a5:2 e5:8 f5:4 g5:2 a5:2 b5:8 c6:4 d6:2 c6:2 b5:4 a5:2 g5:2 e5:16', 'square', 0.02),
      v('c3:4 g3:4 e3:4 g3:4 f3:4 c4:4 g3:4 b3:4 c3:4 a3:4 g3:4 g2:4 c3:8 g2:8', 'triangle', 0.07),
    ],
    drums: ['k.......h.......'],
    drumVol: 0.35,
  },
};

// エンディング：ベノム感
const ENDING: Song = {
  name: 'ending', bpm: 104, key: 2,
  loop: {
    voices: [
      v('d5:2 f5:2 a5:4 g#5:2 a5:2 f5:4 e5:2 f5:2 g5:2 a5:2 bb5:4 a5:4 d6:4 c#6:2 d6:2 a5:4 f5:4 g5:2 f5:2 e5:2 c#5:2 d5:8 f5:2 a5:2 d6:4 c6:2 bb5:2 a5:4 g5:2 bb5:2 d6:4 c#6:4 a5:4 bb5:4 a5:2 g5:2 f5:4 e5:4 d5:16', 'pulse', 0.05),
      v(`${'d2:2 a2:2 d3:2 a2:2 '.repeat(2)}${'bb1:2 f2:2 bb2:2 f2:2 '.repeat(2)}${'d2:2 a2:2 d3:2 a2:2 '.repeat(2)}${'a1:2 e2:2 a2:2 e2:2 '.repeat(2)}${'d2:2 a2:2 d3:2 a2:2 '.repeat(2)}${'g1:2 d2:2 g2:2 d2:2 '.repeat(2)}${'a1:2 e2:2 a2:2 e2:2 '.repeat(2)}${'d2:2 a2:2 d3:2 a2:2 '.repeat(2)}`, 'triangle', 0.08),
      v('a4:16 bb4:16 a4:16 g4:8 a4:8 a4:16 bb4:16 g4:8 e4:8 f4:16', 'sawtooth', 0.015, { detune: 7 }),
    ],
    drums: ['k..hs.h.k.khs.h.'],
    drumVol: 0.5,
  },
};

// ---------------- 町の曲 → モンスターエリア（きんちょう）・ダンジョン（くらい） ----------------
function minorize(midi: number, key: number): number {
  const rel = (((midi - key) % 12) + 12) % 12;
  return rel === 4 || rel === 9 || rel === 11 ? midi - 1 : midi;
}
function mapVoices(sec: Section, f: (vc: Voice, i: number) => Voice): Section {
  return { ...sec, voices: sec.voices.map(f) };
}
function transformNotes(notes: string, fn: (midi: number) => number): string {
  return notes
    .trim()
    .split(/\s+/)
    .map((tok) => {
      const [n, l] = tok.split(':');
      if (n === 'r') return tok;
      const m = /^([a-g])([#b]?)(\d)$/.exec(n);
      if (!m) return tok;
      const midi = fn(12 * (Number(m[3]) + 1) + NOTE[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0));
      const names = ['c', 'c#', 'd', 'd#', 'e', 'f', 'f#', 'g', 'g#', 'a', 'a#', 'b'];
      return `${names[midi % 12]}${Math.floor(midi / 12) - 1}:${l}`;
    })
    .join(' ');
}
// ベースを 8分の きざみに する
function pulseBass(notes: string, unit = 2): string {
  return notes
    .trim()
    .split(/\s+/)
    .map((tok) => {
      const [n, l] = tok.split(':');
      const len = Number(l);
      if (n === 'r' || len <= unit) return tok;
      return Array.from({ length: Math.floor(len / unit) }, () => `${n}:${unit}`).join(' ') + (len % unit ? ` r:${len % unit}` : '');
    })
    .join(' ');
}
function tense(s: Song): Song {
  const sec = mapVoices(s.loop, (vc, i) => {
    const notes = transformNotes(vc.notes, (m) => minorize(m, s.key));
    const isBass = i === s.loop.voices.length - 1;
    return { ...vc, notes: isBass ? pulseBass(notes, 4) : notes, vol: isBass ? vc.vol * 0.9 : vc.vol * 0.75 };
  });
  const umi = s.name === 'umi';
  return {
    ...s,
    name: `${s.name}-tense`,
    bpm: s.bpm,
    loop: { ...sec, drums: umi ? ['T.....T.....'] : s.loop.drums ?? ['T.......T.......'], drumVol: (s.loop.drumVol ?? 0.45) * 0.8 },
    fx: s.fx,
  };
}
function dark(s: Song): Song {
  const sec = mapVoices(s.loop, (vc, i) => {
    const isBass = i === s.loop.voices.length - 1;
    const notes = transformNotes(vc.notes, (m) => minorize(m, s.key) - (isBass ? 0 : 12));
    return { ...vc, notes: isBass ? pulseBass(notes) : notes, wave: isBass ? vc.wave : 'triangle', vol: vc.vol * (isBass ? 1 : 1.1) };
  });
  return { ...s, name: `${s.name}-dark`, bpm: Math.round(s.bpm * 0.92), loop: { ...sec, drums: [s.name === 'umi' ? 'T.....o.....' : 'T.......o.......'], drumVol: 0.5 }, fx: 'none' };
}

export const SONGS: Record<string, Song> = {
  start: START,
  meadow: MEADOW,
  mori: MORI,
  sabaku: SABAKU,
  umi: UMI,
  jungle: JUNGLE,
  'mori-tense': tense(MORI),
  'sabaku-tense': tense(SABAKU),
  'umi-tense': tense(UMI),
  'jungle-tense': tense(JUNGLE),
  'mori-dark': dark(MORI),
  'sabaku-dark': dark(SABAKU),
  'umi-dark': dark(UMI),
  'jungle-dark': dark(JUNGLE),
  tower: dark(START),
  battle: BATTLE,
  boss: BOSS,
  chimera: CHIMERA,
  victory: VICTORY,
  ending: ENDING,
};

// ---------------- ならす しくみ ----------------
let pulseWave: PeriodicWave | null = null;
function pulse(ctx: AudioContext): PeriodicWave {
  if (pulseWave) return pulseWave;
  // 25%パルス（ファミコンふうの 音）
  const n = 32;
  const re = new Float32Array(n);
  const im = new Float32Array(n);
  for (let k = 1; k < n; k++) im[k] = (2 / (k * Math.PI)) * Math.sin(k * Math.PI * 0.25);
  pulseWave = ctx.createPeriodicWave(re, im);
  return pulseWave;
}
let noiseBuf: AudioBuffer | null = null;
function noiseBuffer(ctx: AudioContext): AudioBuffer {
  if (noiseBuf) return noiseBuf;
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return noiseBuf;
}

interface Built {
  map: Map<number, { ev: Ev; vc: Voice }[]>;
  drums: string[];
  drumVol: number;
  len: number;
  barLen: number;
}
function build(sec: Section, barLen: number): Built {
  const map = new Map<number, { ev: Ev; vc: Voice }[]>();
  let len = 0;
  for (const vc of sec.voices) {
    const p = parse(vc.notes);
    len = Math.max(len, p.len);
    for (const ev of p.evs) {
      const arr = map.get(ev.step) ?? [];
      arr.push({ ev, vc });
      map.set(ev.step, arr);
    }
  }
  return { map, drums: sec.drums ?? [], drumVol: sec.drumVol ?? 0.4, len, barLen };
}

class Player {
  private bus: GainNode | null = null;
  private timer: number | null = null;
  private fxTimer: number | null = null;
  current: string | null = null;
  private wanted: string | null = null;

  play(name: string): void {
    this.wanted = name;
    if (this.current === name && this.timer != null) return;
    this.stop(0.35);
    const song = SONGS[name];
    const a = audioCtx();
    if (!song || !a || !getSoundSettings().bgm) return;
    this.current = name;
    const { ctx, out } = a;
    const bus = ctx.createGain();
    bus.gain.setValueAtTime(0.0001, ctx.currentTime);
    bus.gain.exponentialRampToValueAtTime(0.9, ctx.currentTime + 0.4);
    bus.connect(out);
    this.bus = bus;
    const barLen = name.startsWith('umi') ? 12 : 16;
    const intro = song.intro ? build(song.intro, barLen) : null;
    const loop = build(song.loop, barLen);
    const stepDur = 60 / song.bpm / 4;
    const t0 = ctx.currentTime + 0.1;
    let cursor = 0;
    const tick = () => {
      if (this.bus !== bus) return;
      const horizon = ctx.currentTime + 0.3;
      while (t0 + cursor * stepDur < horizon) {
        const t = t0 + cursor * stepDur;
        let sec: Built;
        let step: number;
        if (intro && cursor < intro.len) {
          sec = intro;
          step = cursor;
        } else {
          const c = cursor - (intro?.len ?? 0);
          if (song.once && c >= loop.len) return;
          sec = loop;
          step = c % loop.len;
        }
        for (const { ev, vc } of sec.map.get(step) ?? []) this.note(ctx, bus, ev, vc, t, stepDur);
        if (sec.drums.length) {
          const bar = Math.floor(step / sec.barLen);
          const pat = sec.drums[bar % sec.drums.length];
          const ch = pat[step % sec.barLen] ?? '.';
          if (ch !== '.') this.drum(ctx, bus, ch, t, sec.drumVol);
        }
        cursor++;
      }
      this.timer = window.setTimeout(tick, 60);
    };
    tick();
    if (song.fx && song.fx !== 'none') this.startFx(song.fx, ctx, bus);
  }

  private note(ctx: AudioContext, bus: GainNode, ev: Ev, vc: Voice, t: number, stepDur: number): void {
    const o = ctx.createOscillator();
    if (vc.wave === 'pulse') o.setPeriodicWave(pulse(ctx));
    else o.type = vc.wave;
    o.frequency.value = 440 * Math.pow(2, (ev.midi + 12 * (vc.oct ?? 0) - 69) / 12);
    if (vc.detune) o.detune.value = vc.detune;
    const g = ctx.createGain();
    const dur = ev.len * stepDur;
    const rel = vc.rel ?? 0.92;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vc.vol, t + 0.012);
    g.gain.setValueAtTime(vc.vol * 0.8, t + Math.min(dur * 0.4, 0.15));
    g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(0.05, dur * rel));
    o.connect(g).connect(bus);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  private drum(ctx: AudioContext, bus: GainNode, ch: string, t: number, vol: number): void {
    const tone = (f0: number, f1: number, dur: number, v: number) => {
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.setValueAtTime(f0, t);
      o.frequency.exponentialRampToValueAtTime(f1, t + dur);
      const g = ctx.createGain();
      g.gain.setValueAtTime(v, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g).connect(bus);
      o.start(t);
      o.stop(t + dur + 0.02);
    };
    const nz = (type: BiquadFilterType, freq: number, dur: number, v: number) => {
      const s = ctx.createBufferSource();
      s.buffer = noiseBuffer(ctx);
      const f = ctx.createBiquadFilter();
      f.type = type;
      f.frequency.value = freq;
      const g = ctx.createGain();
      g.gain.setValueAtTime(v, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      s.connect(f).connect(g).connect(bus);
      s.start(t, Math.random() * 0.5);
      s.stop(t + dur + 0.02);
    };
    if (ch === 'k') tone(150, 45, 0.18, 0.5 * vol);
    else if (ch === 's') nz('bandpass', 1800, 0.12, 0.22 * vol);
    else if (ch === 'h') nz('highpass', 7000, 0.04, 0.08 * vol);
    else if (ch === 't') {
      tone(95, 50, 0.5, 0.65 * vol);
      nz('lowpass', 400, 0.15, 0.2 * vol);
    } else if (ch === 'T') tone(80, 45, 0.35, 0.5 * vol);
    else if (ch === 'o') tone(170, 110, 0.22, 0.35 * vol);
    else if (ch === 'c') nz('highpass', 5000, 0.9, 0.16 * vol);
  }

  // まわりの 音（小鳥・どうぶつ・なみ）
  private startFx(kind: 'birds' | 'jungle' | 'sea', ctx: AudioContext, bus: GainNode): void {
    const sweep = (type: OscillatorType, f0: number, f1: number, at: number, dur: number, v: number) => {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.setValueAtTime(f0, at);
      o.frequency.exponentialRampToValueAtTime(f1, at + dur);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, at);
      g.gain.exponentialRampToValueAtTime(v, at + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
      o.connect(g).connect(bus);
      o.start(at);
      o.stop(at + dur + 0.02);
    };
    const once = () => {
      if (this.bus !== bus) return;
      const t = ctx.currentTime + 0.05;
      if (kind === 'birds') {
        // ちゅんちゅん・ぴーちく
        const n = 2 + Math.floor(Math.random() * 3);
        const base = 2400 + Math.random() * 1400;
        for (let i = 0; i < n; i++) sweep('sine', base, base * 1.35, t + i * 0.12, 0.07, 0.035);
        if (Math.random() < 0.4) sweep('sine', base * 1.2, base * 0.8, t + n * 0.12 + 0.1, 0.25, 0.03);
      } else if (kind === 'jungle') {
        const r = Math.random();
        if (r < 0.4) {
          // サルの こえ（ホー ホー ホー）
          for (let i = 0; i < 3 + Math.floor(Math.random() * 3); i++) sweep('triangle', 420, 820, t + i * 0.28, 0.24, 0.05);
        } else if (r < 0.75) {
          // とりの さけびごえ
          sweep('sawtooth', 1300, 700, t, 0.3, 0.018);
          sweep('sawtooth', 1300, 700, t + 0.38, 0.3, 0.015);
        } else {
          // カエル（ゲコゲコ）
          for (let i = 0; i < 4; i++) sweep('square', 180, 120, t + i * 0.16, 0.08, 0.025);
        }
      } else {
        // うみねこ（みゃー）と なみ
        if (Math.random() < 0.6) sweep('sine', 1500, 1050, t, 0.35, 0.03);
        const s = ctx.createBufferSource();
        s.buffer = noiseBuffer(ctx);
        const f = ctx.createBiquadFilter();
        f.type = 'lowpass';
        f.frequency.value = 600;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(0.05, t + 1.2);
        g.gain.linearRampToValueAtTime(0.0001, t + 2.6);
        s.loop = true;
        s.connect(f).connect(g).connect(bus);
        s.start(t);
        s.stop(t + 2.7);
      }
      this.fxTimer = window.setTimeout(once, 1800 + Math.random() * 3500);
    };
    this.fxTimer = window.setTimeout(once, 800);
  }

  stop(fade = 0.3): void {
    if (this.timer != null) clearTimeout(this.timer);
    if (this.fxTimer != null) clearTimeout(this.fxTimer);
    this.timer = null;
    this.fxTimer = null;
    const a = audioCtx();
    const bus = this.bus;
    if (bus && a) {
      bus.gain.cancelScheduledValues(a.ctx.currentTime);
      bus.gain.setValueAtTime(Math.max(0.0001, bus.gain.value), a.ctx.currentTime);
      bus.gain.exponentialRampToValueAtTime(0.0001, a.ctx.currentTime + fade);
      setTimeout(() => bus.disconnect(), fade * 1000 + 100);
    }
    this.bus = null;
    this.current = null;
  }

  // おとを オン・オフ したあと
  refresh(): void {
    const w = this.wanted;
    this.stop(0.1);
    if (w && getSoundSettings().bgm) this.play(w);
  }
}

export const music = new Player();

// マップ → 曲
export function songForMap(id: string): string {
  if (id === 'town') return 'start';
  if (id.startsWith('route_')) return 'meadow';
  if (id.startsWith('tower')) return 'tower';
  const m = /^(mori|sabaku|umi|jungle)_(town|field|d1|d2)$/.exec(id);
  if (!m) return 'meadow';
  const [, area, kind] = m;
  return kind === 'town' ? area : kind === 'field' ? `${area}-tense` : `${area}-dark`;
}
