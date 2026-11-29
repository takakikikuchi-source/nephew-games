// コレクター2で ふえた 30しゅるいの 絵。
// ベノムモンスターの 絵の「型」に いろ・もようを つけたものと、あたらしく 描いた 型（とり・トガリネズミ・こうちゅう・アリ・
// ハコクラゲ・ウニ・ウミウシ・ゴンズイ）で できている。陰影（立体に みえる 光）は ベノムモンスターと おなじ しくみ。
import {
  both, caterpillar, centipede, cobra, coil, fishBody, frog, larva, lighten, newt, shade, soften, spider, stonefish, tadpole, uid, wasp, wrap,
  type Ground, type Mat, type Pal,
} from '../venom/art';

// ---------------- とり（よこから・ひだりむき） ----------------
function bird(stage: number, adult: Pal): string {
  const p = soften(adult, stage);
  const g = uid('bd');
  const neck = !!adult.neck && stage > 1;
  const hx = neck ? 66 : 80;
  const hy = neck ? 62 : 98;
  const hr = neck ? 22 : stage === 1 ? 32 : 28;
  const tail = adult.tail === 'short' ? 'M168 126 L206 116 L200 140 Z' : 'M166 124 L224 104 L218 148 Z';
  return wrap(
    `<defs><radialGradient id="${g}" cx="40%" cy="30%" r="80%"><stop offset="0" stop-color="${lighten(p.body, 0.25)}"/><stop offset="1" stop-color="${p.body}"/></radialGradient></defs>
    <path d="M114 170 L110 204 M110 204 L98 210 M110 204 L118 212 M136 170 L140 204 M140 204 L130 212 M140 204 L150 210" stroke="${p.leg}" stroke-width="5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="${tail}" fill="${p.tailc}" stroke="${p.line}" stroke-width="2"/>
    <ellipse cx="128" cy="136" rx="${stage === 1 ? 46 : 54}" ry="${stage === 1 ? 42 : 40}" fill="url(#${g})" stroke="${p.line}" stroke-width="2"/>
    <ellipse cx="112" cy="154" rx="36" ry="20" fill="${p.belly}"/>
    ${neck ? `<path d="M104 124 Q76 100 ${hx} ${hy + 10}" stroke="${p.neckc ?? p.body}" stroke-width="26" fill="none" stroke-linecap="round"/>` : ''}
    <path d="M104 118 Q150 102 190 134 Q162 158 118 148 Q100 136 104 118 Z" fill="${p.wing}" stroke="${p.line}" stroke-width="2"/>
    ${p.streak ? [0, 1, 2, 3].map((i) => `<path d="M${120 + i * 16} ${122 + i * 3} q8 6 16 4" stroke="${p.streak}" stroke-width="3" fill="none" stroke-linecap="round"/>`).join('') : ''}
    ${p.spur && stage > 1 ? `<path d="M110 120 L96 110 L108 130 Z" fill="${p.spur}" stroke="${p.line}" stroke-width="1.5"/>` : ''}
    <circle cx="${hx}" cy="${hy}" r="${hr}" fill="${p.head}" stroke="${p.line}" stroke-width="2"/>
    ${p.cap ? `<path d="M${hx - hr + 4} ${hy - 6} Q${hx} ${hy - hr - 10} ${hx + hr - 2} ${hy - 4} Q${hx} ${hy - 12} ${hx - hr + 4} ${hy - 6} Z" fill="${p.cap}"/>` : ''}
    ${p.cheek ? `<ellipse cx="${hx + 4}" cy="${hy + 8}" rx="${hr * 0.55}" ry="${hr * 0.4}" fill="${p.cheek}"/>` : ''}
    <path d="M${hx - hr + 4} ${hy - 4} L${hx - hr - (neck ? 22 : 16)} ${hy + 3} L${hx - hr + 4} ${hy + 8} Z" fill="${p.beak}" stroke="${p.line}" stroke-width="1.5"/>
    <circle cx="${hx - hr * 0.35}" cy="${hy - 4}" r="${stage === 1 ? 6 : 5}" fill="#111"/><circle cx="${hx - hr * 0.35 - 1.5}" cy="${hy - 6}" r="1.8" fill="#fff"/>`,
    'とり',
  );
}

// ---------------- トガリネズミ（よこから・ひだりむき） ----------------
function shrew(stage: number, adult: Pal): string {
  const p = soften(adult, stage);
  const g = uid('sh');
  const snout = adult.snout === 'long' ? 34 : 22;
  const tailEnd = adult.tailLen === 'long' ? 'Q214 150 232 128' : 'Q196 156 210 146';
  return wrap(
    `<defs><radialGradient id="${g}" cx="45%" cy="30%" r="80%"><stop offset="0" stop-color="${p.fur}"/><stop offset="1" stop-color="${p.fur2}"/></radialGradient></defs>
    <path d="M176 148 ${tailEnd}" stroke="${p.tail}" stroke-width="${adult.tailLen === 'long' ? 9 : 11}" fill="none" stroke-linecap="round"/>
    <path d="M96 164 l-6 16 M118 168 l-2 16 M150 166 l2 16 M168 160 l6 16" stroke="${p.foot}" stroke-width="7" stroke-linecap="round"/>
    ${adult.claw ? `<path d="M84 182 l-8 4 M88 182 l-6 7 M110 186 l-8 4" stroke="${p.claw}" stroke-width="3" stroke-linecap="round"/>` : ''}
    <ellipse cx="132" cy="140" rx="${stage === 1 ? 46 : 54}" ry="${stage === 1 ? 32 : 34}" fill="url(#${g})" stroke="${p.line}" stroke-width="2"/>
    <ellipse cx="128" cy="160" rx="40" ry="12" fill="${p.belly}" opacity=".9"/>
    <path d="M92 124 Q74 118 ${80 - snout} 138 Q74 156 94 156 Z" fill="url(#${g})" stroke="${p.line}" stroke-width="2"/>
    <circle cx="${80 - snout}" cy="138" r="5" fill="${p.nose}"/>
    ${[-6, 0, 6].map((dy) => `<path d="M${84 - snout + 8} ${138 + dy / 2} l-16 ${dy}" stroke="${p.line}" stroke-width="1.2" opacity=".7"/>`).join('')}
    <circle cx="96" cy="128" r="3.2" fill="#0a0a0a"/>
    <path d="M106 118 Q112 108 120 116" stroke="${p.fur2}" stroke-width="5" fill="none" stroke-linecap="round"/>`,
    'トガリネズミ',
  );
}

// ---------------- こうちゅう（上から） ----------------
function beetle(stage: number, adult: Pal): string {
  const p = soften(adult, stage);
  const rove = adult.kind === 'rove';
  const legs = ['M108 96 L88 86 L80 74', 'M106 116 L84 120 L74 136', 'M108 134 L88 152 L84 172'];
  const body = rove
    ? `<rect x="104" y="128" width="32" height="20" rx="6" fill="${p.elytra}" stroke="${p.line}" stroke-width="2"/>
       ${[0, 1, 2, 3, 4].map((i) => `<rect x="${106 + i}" y="${148 + i * 13}" width="${28 - i * 2}" height="14" rx="5" fill="${i >= 3 ? p.tip : p.abd}" stroke="${p.line}" stroke-width="1.5"/>`).join('')}`
    : `<path d="M98 120 Q96 200 120 214 Q144 200 142 120 Z" fill="${p.elytra}" stroke="${p.line}" stroke-width="2.5"/>
       <path d="M120 120 L120 212" stroke="${p.line}" stroke-width="2"/>
       ${p.stripe ? `<path d="M106 128 Q104 180 116 204 M134 128 Q136 180 124 204" stroke="${p.stripe}" stroke-width="4" fill="none"/>` : ''}`;
  return wrap(
    `${legs.map((d) => both(d, `stroke="${p.leg}" stroke-width="7" fill="none" stroke-linecap="round" stroke-linejoin="round"`)).join('')}
    ${both('M112 64 Q100 46 90 34', `stroke="${p.leg}" stroke-width="3" fill="none" stroke-linecap="round"`)}
    ${body}
    <ellipse cx="120" cy="106" rx="${rove ? 16 : 20}" ry="16" fill="${p.thorax}" stroke="${p.line}" stroke-width="2"/>
    <ellipse cx="120" cy="76" rx="${rove ? 14 : 17}" ry="15" fill="${p.head}" stroke="${p.line}" stroke-width="2"/>
    <circle cx="110" cy="70" r="3.5" fill="#111"/><circle cx="130" cy="70" r="3.5" fill="#111"/>
    <ellipse cx="112" cy="${rove ? 136 : 150}" rx="5" ry="12" fill="#fff" opacity=".2"/>`,
    'こうちゅう',
  );
}

// ---------------- アリ（上から） ----------------
function ant(stage: number, adult: Pal): string {
  const p = soften(adult, stage);
  const big = adult.bighead === '1';
  const legs = ['M112 106 L86 90 L72 70', 'M110 112 L82 116 L60 132', 'M112 118 L90 144 L80 176'];
  return wrap(
    `${legs.map((d) => both(d, `stroke="${p.leg}" stroke-width="7" fill="none" stroke-linecap="round" stroke-linejoin="round"`)).join('')}
    ${both('M110 56 L96 40 L80 44', `stroke="${p.leg}" stroke-width="3.5" fill="none" stroke-linecap="round" stroke-linejoin="round"`)}
    <ellipse cx="120" cy="168" rx="28" ry="36" fill="${p.gaster}" stroke="${p.line}" stroke-width="2"/>
    ${[154, 168, 182].map((y) => `<path d="M96 ${y} Q120 ${y + 6} 144 ${y}" stroke="${p.line}" stroke-width="1.6" fill="none" opacity=".6"/>`).join('')}
    <circle cx="120" cy="128" r="7" fill="${p.body}" stroke="${p.line}" stroke-width="2"/>
    <ellipse cx="120" cy="110" rx="12" ry="14" fill="${p.body}" stroke="${p.line}" stroke-width="2"/>
    <ellipse cx="120" cy="${big ? 70 : 76}" rx="${big ? 26 : 20}" ry="${big ? 24 : 19}" fill="${p.head}" stroke="${p.line}" stroke-width="2"/>
    <path d="M108 ${big ? 50 : 60} Q100 44 106 36 M132 ${big ? 50 : 60} Q140 44 134 36" stroke="${p.line}" stroke-width="5" fill="none" stroke-linecap="round"/>
    <circle cx="106" cy="${big ? 66 : 72}" r="3.5" fill="#111"/><circle cx="134" cy="${big ? 66 : 72}" r="3.5" fill="#111"/>
    ${big ? both('M100 78 l-10 4 M102 86 l-8 6', `stroke="${p.line}" stroke-width="1.5"`) : ''}
    <ellipse cx="110" cy="158" rx="6" ry="14" fill="#fff" opacity=".2"/>`,
    'アリ',
  );
}

// ---------------- ハコクラゲ ----------------
function boxJelly(stage: number, adult: Pal): string {
  const p = soften(adult, stage);
  const corners = [70, 96, 144, 170];
  const tents = corners
    .flatMap((x, ci) => [0, 1, 2].map((k) => `<path d="M${x + (k - 1) * 4} 142 q${ci % 2 ? 8 : -8} 22 0 44 q${ci % 2 ? -8 : 8} 22 0 44" stroke="${p.tent}" stroke-width="5" fill="none" opacity=".95"/>`))
    .join('');
  return wrap(
    `${tents}
    <path d="M66 70 Q120 40 174 70 L178 140 Q120 154 62 140 Z" fill="${p.bell}" opacity=".8" stroke="${p.edge}" stroke-width="2.5"/>
    <path d="M96 66 L92 140 M144 66 L148 140" stroke="${p.edge}" stroke-width="2" opacity=".7"/>
    <ellipse cx="120" cy="104" rx="20" ry="24" fill="${p.inner}" opacity=".7"/>
    <ellipse cx="98" cy="80" rx="16" ry="8" fill="#fff" opacity=".45"/>`,
    'ハコクラゲ',
  );
}

// ---------------- ウニ ----------------
function urchin(stage: number, adult: Pal): string {
  const p = soften(adult, stage);
  const n = 26;
  const len = stage === 1 ? 50 : stage === 2 ? 72 : 92;
  let spines = '';
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const x2 = 120 + Math.cos(a) * len;
    const y2 = 140 + Math.sin(a) * len * 0.85;
    spines += `<path d="M${(120 + Math.cos(a) * 30).toFixed(1)} ${(140 + Math.sin(a) * 26).toFixed(1)} L${x2.toFixed(1)} ${y2.toFixed(1)}" stroke="${p.spine}" stroke-width="6" stroke-linecap="round"/>`;
  }
  return wrap(
    `${spines}
    <ellipse cx="120" cy="146" rx="42" ry="34" fill="${p.body}" stroke="${p.line}" stroke-width="2"/>
    ${[[100, 132], [140, 132], [92, 152], [148, 152], [120, 162]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="4" fill="${p.spot}"/>`).join('')}
    <circle cx="120" cy="136" r="9" fill="none" stroke="${p.ring}" stroke-width="4"/>`,
    'ウニ',
  );
}

// ---------------- アオミノウミウシ（うかんでいる） ----------------
function nudibranch(stage: number, adult: Pal): string {
  const p = soften(adult, stage);
  const cluster = (cx: number, cy: number, s: number) =>
    [-50, -25, 0, 25, 50]
      .map((deg) => {
        const a = ((deg - 90) * Math.PI) / 180;
        const x = cx + Math.cos(a) * 30 * s;
        const y = cy + Math.sin(a) * 30 * s;
        return `<path d="M${cx} ${cy} L${x.toFixed(1)} ${y.toFixed(1)}" stroke="${p.dark}" stroke-width="${6 * s}" stroke-linecap="round"/><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${4 * s}" fill="${p.light}"/>`;
      })
      .join('');
  const flip = (svg: string) => `<g transform="translate(0 260) scale(1 -1)">${svg}</g>`;
  const arms = [[86, 118, 0.9], [126, 116, 1.1], [168, 120, 0.9]] as const;
  return wrap(
    `${arms.map(([x, y, s]) => cluster(x, y, s) + flip(cluster(x, y + 24, s))).join('')}
    <path d="M30 130 Q60 112 120 114 Q190 118 222 134 Q190 146 120 146 Q60 146 30 130 Z" fill="${p.body}" stroke="${p.dark}" stroke-width="2"/>
    <path d="M44 130 Q120 124 208 134" stroke="${p.belly}" stroke-width="6" fill="none" stroke-linecap="round" opacity=".9"/>
    <path d="M36 126 L22 116 M36 134 L22 142" stroke="${p.dark}" stroke-width="3" stroke-linecap="round"/>`,
    'アオミノウミウシ',
  );
}

// ---------------- ゴンズイ（よこから） ----------------
function gonzuiFish(stage: number, adult: Pal): string {
  const p = soften(adult, stage);
  const stripes = `<path d="M44 116 Q120 106 196 118" stroke="${p.stripe}" stroke-width="6" fill="none" stroke-linecap="round"/>
    <path d="M48 130 Q120 124 194 128" stroke="${p.stripe}" stroke-width="5" fill="none" stroke-linecap="round"/>`;
  const barbels = [[-14, -6], [-18, 2], [-14, 10], [-8, 16]].map(([dx, dy]) => `<path d="M34 126 q${dx / 2} ${dy / 2} ${dx} ${dy}" stroke="${p.line}" stroke-width="2.5" fill="none" stroke-linecap="round"/>`).join('');
  const fins = `<path d="M92 104 L96 80 L110 104 Z" fill="${p.fin}" stroke="${p.line}" stroke-width="1.5"/><path d="M100 140 L88 162 L116 144 Z" fill="${p.fin}"/>`;
  return fishBody(p, fins + stripes + barbels, 'M30 124 Q44 100 100 102 Q170 106 204 120 Q170 140 100 146 Q44 148 30 124 Z', [56, 116]);
}

// ---------------- 30しゅるいの 絵 ----------------
type Art = { draw: (stage: number) => string; mat: Mat; ground?: Ground };
const A = (draw: (stage: number) => string, mat: Mat, ground?: Ground): Art => ({ draw, mat, ground });

const NEW_ART: Record<string, Art> = {
  // とり
  uzura: A((s) => bird(s, { body: '#9a6b3c', belly: '#d8b98a', head: '#7a5430', wing: '#6e4a28', tailc: '#5a3a1e', tail: 'short', beak: '#3a3028', leg: '#d0a878', streak: '#f2e2c2', cheek: '#e8d0a0', line: '#3a2410' }), 'fur'),
  tsumebagan: A((s) => bird(s, { body: '#262a32', belly: '#f2f2ee', head: '#2a2e36', wing: '#15181d', tailc: '#101214', beak: '#d63a2a', leg: '#e07a5a', cheek: '#f2f2ee', spur: '#f0e8d8', neck: '1', neckc: '#2a2e36', line: '#08090b' }), 'fur'),
  chimedori: A((s) => bird(s, { body: '#d9902a', belly: '#ebbc68', head: '#d9902a', cap: '#1c3a8a', wing: '#a86a1c', tailc: '#8a5414', beak: '#1a1a1a', leg: '#4a3a2a', line: '#4a2a08' }), 'fur'),
  pitohui: A((s) => bird(s, { body: '#d9701c', belly: '#ea8c2c', head: '#161616', wing: '#181818', tailc: '#161616', beak: '#161616', leg: '#3a3030', line: '#0a0604' }), 'fur'),
  // トガリネズミの なかま
  burarina: A((s) => shrew(s, { fur: '#4a4a54', fur2: '#26262c', belly: '#62626a', nose: '#c88a8a', tail: '#2e2e34', foot: '#c8a0a0', line: '#141418' }), 'fur'),
  mizutogari: A((s) => shrew(s, { fur: '#2a2a30', fur2: '#101012', belly: '#dcdce0', nose: '#d09a9a', tail: '#2a2a2e', tailLen: 'long', foot: '#c8a0a0', line: '#060608' }), 'fur'),
  solenodon: A((s) => shrew(s, { fur: '#9a6838', fur2: '#5a3518', belly: '#c08a5a', nose: '#e0a0a0', tail: '#d8b0a0', snout: 'long', foot: '#d8b0a0', claw: '#efe8da', line: '#2a1606' }), 'fur'),
  // りょうせいるい
  zarahada: A((s) => newt(s, { back: '#5a4026', belly: '#f0a020', line: '#2a1a0c', wart: '#3a2814' }), 'wart'),
  madara: A((s) => newt(s, { back: '#151515', belly: '#2a2a2a', line: '#000000', spot: '#f5c518' }), 'skin'),
  oohiki: A((s) => (s === 1 ? tadpole('#3b3026') : frog(s, { b1: '#a8925e', b2: '#5e4a2c', leg: '#7a6644', pad: '#5e4a2c', spot: '#3a2c18' }, true)), 'wart'),
  ichigo: A((s) => (s === 1 ? tadpole('#5a1a14') : frog(s, { b1: '#ff5a44', b2: '#c0141a', leg: '#2b62d6', pad: '#1a3f9c', spot: '#5a0a0a' })), 'skin'),
  // むし
  chadoku: A((s) => caterpillar(s, { body: '#e8dc8a', dark: '#9a8a3a', saddle: 'none', spine: '#fbf8e8', dot: '#1a1a1a' }), 'skin'),
  hanekakushi: A((s) => (s === 1 ? larva() : beetle(s, { kind: 'rove', head: '#161616', thorax: '#e8601c', elytra: '#1a2a7a', abd: '#e8601c', tip: '#161616', leg: '#2a2a2a', line: '#080808' })), 'chitin'),
  hanmyou: A((s) => (s === 1 ? larva() : beetle(s, { head: '#d0281c', thorax: '#1a1a1a', elytra: '#1c1c22', stripe: '#6a6a72', leg: '#1a1a1a', line: '#000000' })), 'chitin'),
  hiari: A((s) => (s === 1 ? larva() : ant(s, { head: '#b04820', body: '#b04820', gaster: '#4a1c0c', leg: '#8a3416', line: '#2a0c04' })), 'chitin'),
  bekko: A((s) => (s === 1 ? larva() : wasp(s, { head: '#141a3a', eye: '#06080e', thorax: '#162044', abd: '#1e2a58', band: '#0e1430', leg: '#121a36', line: '#06080e', wing: 'rgba(235,125,30,.8)' })), 'chitin'),
  maricopa: A((s) => (s === 1 ? larva() : ant(s, { head: '#c0501c', body: '#c85a20', gaster: '#b04a18', leg: '#9a3e14', line: '#3a1404', bighead: '1' })), 'chitin'),
  // クモ・ムカデ
  kurogoke: A((s) => spider(s, { abd: '#2a2a30', abd2: '#040406', stripe: '#e8201c', leg: '#0c0c0e', ceph: '#121214', mark: 'hourglass', legW: '7' }), 'chitin'),
  dokuito: A((s) => spider(s, { abd: '#b08a5c', abd2: '#7a5a36', stripe: '#4a3018', leg: '#9a7a50', ceph: '#a07e52', mark: 'violin', legW: '7' }), 'chitin'),
  dokushibo: A((s) => spider(s, { abd: '#8a7258', abd2: '#4e3e2c', stripe: '#2e2418', leg: '#6a5640', ceph: '#7a644c', mark: 'none', bands: '#2a2016', legW: '8' }), 'chitin'),
  oomukade: A((s) => centipede(s, { head: '#1a0e0a', body: '#8a1c14', leg: '#f0c030', line: '#2a0806' }), 'chitin'),
  // うみ
  chironex: A((s) => boxJelly(s, { bell: '#d8ecff', edge: '#8ab8e8', tent: '#8cb8e8', inner: '#f0d8e8' }), 'jelly', 'water'),
  oniokoze: A((s) => stonefish(s, { top: '#b0603a', belly: '#d8a070', fin: '#a05030', line: '#5a2a14' }), 'wart', 'water'),
  gonzui: A((s) => gonzuiFish(s, { top: '#3e2c22', belly: '#6a5444', fin: '#3a2a20', line: '#1a120c', stripe: '#f2d040' }), 'skin', 'water'),
  gangaze: A((s) => urchin(s, { body: '#2a1a30', spine: '#141018', spot: '#3a8aff', ring: '#f08a20', line: '#0a060c' }), 'shell', 'water'),
  aomino: A((s) => nudibranch(s, { body: '#2a66d0', light: '#a8d0ff', belly: '#e8f0ff', dark: '#123a8a' }), 'jelly', 'water'),
  // ヘビ
  dokuhaki: A((s) => cobra(s, { base: '#4a4540', band: '#9a8a78', hood: '#5a524a', throat: '#e8a8a0', eye: '#d0a050' }), 'scale'),
  sango: A((s) => coil(s, { base: '#d62820', pat: '#1a0a08', head: '#151515', dash: '22 14', band: '#f5d33a', ring2: '#111111', dash2: '14 22', off2: '-4' }), 'scale'),
  gabon: A((s) => coil(s, { base: '#cdb08a', pat: '#2a1a24', head: '#dcc8a6', dash: '10 8', band: '#5a3048' }), 'scale'),
  amagasa: A((s) => coil(s, { base: '#151518', pat: '#050506', head: '#18181b', dash: '8 16', band: '#f2f2ee' }), 'scale'),
};

export const hasNewArt = (id: string) => !!NEW_ART[id];
export function newArtSvg(id: string, stage: number, flip = false): string {
  const a = NEW_ART[id];
  return shade(a.draw(stage), a.mat, a.ground ?? 'ground', flip);
}
