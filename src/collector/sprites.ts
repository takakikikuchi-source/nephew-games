// 生き物の イラスト（SVG）を ドット絵に かえる。いちど作ったものは とっておく。
import { bossSvg, creatureSvg } from '../venom/art';
import type { BossId } from '../venom/data';
import { SPECIES } from './data/species';

const cache = new Map<string, Promise<HTMLCanvasElement>>();

function loadImg(src: string): Promise<HTMLImageElement> {
  return new Promise((res, rej) => {
    const i = new Image();
    i.onload = () => res(i);
    i.onerror = rej;
    i.src = src;
  });
}

async function pixelize(svg: string, N: number, hue = 0): Promise<HTMLCanvasElement> {
  const img = await loadImg('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg));
  const c = document.createElement('canvas');
  c.width = N;
  c.height = N;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.imageSmoothingQuality = 'high';
  if (hue) g.filter = `hue-rotate(${hue}deg)`;
  g.drawImage(img, 0, 0, N, N);
  g.filter = 'none';
  const d = g.getImageData(0, 0, N, N);
  const a = d.data;
  const op = new Uint8Array(N * N);
  for (let i = 0; i < N * N; i++) {
    if (a[i * 4 + 3] > 110) {
      op[i] = 1;
      a[i * 4 + 3] = 255;
      for (let k = 0; k < 3; k++) a[i * 4 + k] = Math.min(255, Math.round(a[i * 4 + k] / 20) * 20);
    } else a[i * 4 + 3] = 0;
  }
  // 1ドットの くろい ふち
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const i = y * N + x;
      if (op[i]) continue;
      const near = (x > 0 && op[i - 1]) || (x < N - 1 && op[i + 1]) || (y > 0 && op[i - N]) || (y < N - 1 && op[i + N]);
      if (near) {
        a[i * 4] = 28;
        a[i * 4 + 1] = 20;
        a[i * 4 + 2] = 36;
        a[i * 4 + 3] = 255;
      }
    }
  g.putImageData(d, 0, 0);
  return c;
}

function svgOf(sp: string, stage: number, flip: boolean): { svg: string; hue: number } {
  const s = SPECIES[sp];
  if (s.art.startsWith('boss:')) {
    let svg = bossSvg(s.art.slice(5) as BossId);
    if (flip) svg = svg.replace('<g filter', '<g transform="matrix(-1 0 0 1 240 0)"><g filter').replace(/<\/svg>$/, '</g></svg>');
    return { svg, hue: s.hue ?? 0 };
  }
  return { svg: creatureSvg(s.art, stage, flip), hue: s.hue ?? 0 };
}

export function monSprite(sp: string, stage: number, size: number, flip = false): Promise<HTMLCanvasElement> {
  const key = `${sp}:${stage}:${size}:${flip ? 1 : 0}`;
  let p = cache.get(key);
  if (!p) {
    const { svg, hue } = svgOf(sp, stage, flip);
    p = pixelize(svg, size, hue);
    cache.set(key, p);
  }
  return p;
}

export function bossSprite(id: BossId, size: number, flip = false): Promise<HTMLCanvasElement> {
  const key = `boss:${id}:${size}:${flip ? 1 : 0}`;
  let p = cache.get(key);
  if (!p) {
    let svg = bossSvg(id);
    if (flip) svg = svg.replace('<g filter', '<g transform="matrix(-1 0 0 1 240 0)"><g filter').replace(/<\/svg>$/, '</g></svg>');
    p = pixelize(svg, size);
    cache.set(key, p);
  }
  return p;
}

// <img> で つかうための data URL
export async function monSpriteURL(sp: string, stage: number, size: number, flip = false): Promise<string> {
  return (await monSprite(sp, stage, size, flip)).toDataURL();
}
