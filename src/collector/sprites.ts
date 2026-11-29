// 生き物の イラスト（SVG）を ドット絵に かえる。いちど作ったものは とっておく。
import { bossSvg, creatureSvg } from '../venom/art';
import type { BossId } from '../venom/data';
import { SPECIES } from './data/species';
import { CUSTOM_ART } from './art2';
import { hasNewArt, newArtSvg } from './art3';

const bossArt = (id: string): string => (CUSTOM_ART[id] ? CUSTOM_ART[id]() : bossSvg(id as BossId));

const cache = new Map<string, Promise<HTMLCanvasElement>>();

function loadImg(src: string): Promise<HTMLImageElement> {
  return new Promise((res, rej) => {
    const i = new Image();
    i.onload = () => res(i);
    i.onerror = rej;
    i.src = src;
  });
}

// 陰影フィルターの ついた SVG は、SVGの中で はんてんすると 黒く つぶれる。絵に したあとで はんてんする。
function mirror(c: HTMLCanvasElement): HTMLCanvasElement {
  const o = document.createElement('canvas');
  o.width = c.width;
  o.height = c.height;
  const g = o.getContext('2d')!;
  g.translate(c.width, 0);
  g.scale(-1, 1);
  g.drawImage(c, 0, 0);
  return o;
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

export function monSprite(sp: string, stage: number, size: number, flip = false): Promise<HTMLCanvasElement> {
  const key = `${sp}:${stage}:${size}:${flip ? 1 : 0}`;
  let p = cache.get(key);
  if (!p) {
    const s = SPECIES[sp];
    if (hasNewArt(sp)) p = pixelize(newArtSvg(sp, stage, flip), size);
    else if (s.art.startsWith('boss:')) {
      const base = pixelize(bossArt(s.art.slice(5)), size, s.hue ?? 0);
      p = flip ? base.then(mirror) : base;
    } else p = pixelize(creatureSvg(s.art, stage, flip), size, s.hue ?? 0);
    cache.set(key, p);
  }
  return p;
}

export function bossSprite(id: BossId | string, size: number, flip = false): Promise<HTMLCanvasElement> {
  const key = `boss:${id}:${size}:${flip ? 1 : 0}`;
  let p = cache.get(key);
  if (!p) {
    const base = pixelize(bossArt(id), size);
    p = flip ? base.then(mirror) : base;
    cache.set(key, p);
  }
  return p;
}

// <img> で つかうための data URL
export async function monSpriteURL(sp: string, stage: number, size: number, flip = false): Promise<string> {
  return (await monSprite(sp, stage, size, flip)).toDataURL();
}
