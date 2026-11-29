// 絵の素材（すべてプログラムで描く。写真は新幹線と同じ CC0 の草だけ）
import * as THREE from 'three';

export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function canvasTex(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, opts: { repeat?: boolean; srgb?: boolean } = {}): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  if (opts.srgb !== false) t.colorSpace = THREE.SRGBColorSpace;
  if (opts.repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

const FONT = '"Hiragino Sans","Hiragino Kaku Gothic ProN","BIZ UDPGothic","Yu Gothic","Meiryo",sans-serif';

function noise(g: CanvasRenderingContext2D, w: number, h: number, n: number, base: number, spread: number, seed: number, size = 2): void {
  const r = rng(seed);
  for (let i = 0; i < n; i++) {
    const v = base + Math.floor((r() - 0.5) * spread);
    g.fillStyle = `rgb(${v},${v},${v + 2})`;
    g.fillRect(r() * w, r() * h, size, size);
  }
}

// アスファルト（ざらざら、少しのつぎはぎ）
export function asphaltTex(): THREE.CanvasTexture {
  return canvasTex(
    512,
    512,
    (g) => {
      g.fillStyle = '#4a4c50';
      g.fillRect(0, 0, 512, 512);
      noise(g, 512, 512, 26000, 76, 40, 3, 2);
      const r = rng(9);
      for (let i = 0; i < 6; i++) {
        g.fillStyle = `rgba(30,30,34,${0.08 + r() * 0.1})`;
        g.fillRect(r() * 512, r() * 512, 60 + r() * 160, 40 + r() * 120);
      }
      g.strokeStyle = 'rgba(25,25,28,.35)';
      g.lineWidth = 1.5;
      for (let i = 0; i < 5; i++) {
        g.beginPath();
        let x = r() * 512;
        let y = r() * 512;
        g.moveTo(x, y);
        for (let k = 0; k < 8; k++) {
          x += (r() - 0.5) * 40;
          y += r() * 30;
          g.lineTo(x, y);
        }
        g.stroke();
      }
    },
    { repeat: true },
  );
}

// 歩道（インターロッキングブロック）
export function paverTex(): THREE.CanvasTexture {
  return canvasTex(
    256,
    256,
    (g) => {
      const r = rng(11);
      const cols = ['#b9b2a6', '#c4bdb1', '#aea79b', '#bdb6aa', '#9c968b'];
      for (let y = 0; y < 8; y++)
        for (let x = 0; x < 4; x++) {
          const ox = y % 2 ? 32 : 0;
          g.fillStyle = cols[Math.floor(r() * cols.length)];
          g.fillRect(x * 64 + ox - 64 + 1, y * 32 + 1, 62, 30);
          g.fillRect(x * 64 + ox + 1, y * 32 + 1, 62, 30);
        }
      noise(g, 256, 256, 3000, 170, 40, 12, 1);
      g.fillStyle = 'rgba(80,76,70,.6)';
      for (let y = 0; y <= 8; y++) g.fillRect(0, y * 32, 256, 1.5);
    },
    { repeat: true },
  );
}

export function concreteTex(): THREE.CanvasTexture {
  return canvasTex(
    256,
    256,
    (g) => {
      g.fillStyle = '#a7a7a2';
      g.fillRect(0, 0, 256, 256);
      noise(g, 256, 256, 9000, 160, 36, 21, 2);
      g.fillStyle = 'rgba(70,70,70,.35)';
      g.fillRect(0, 126, 256, 2);
      g.fillRect(126, 0, 2, 256);
    },
    { repeat: true },
  );
}

// ビルの かべ（窓あり）。夜用に、明かりのついた窓だけを描いた絵も作る
export interface Facade {
  map: THREE.CanvasTexture;
  emissive: THREE.CanvasTexture;
}
export function facadeTex(kind: 'office' | 'apart' | 'house' | 'shop' | 'mansion', seed: number, wall: string): Facade {
  // 1枚 = よこ 4 窓 × たて 4 階
  const W = 256;
  const H = 256;
  const lit: [number, number, number, number][] = [];
  const map = canvasTex(
    W,
    H,
    (g) => {
      const r = rng(seed);
      g.fillStyle = wall;
      g.fillRect(0, 0, W, H);
      noise(g, W, H, 2500, 200, 30, seed + 1, 2);
      g.globalAlpha = 1;
      for (let fy = 0; fy < 4; fy++)
        for (let fx = 0; fx < 4; fx++) {
          const cx = fx * 64;
          const cy = fy * 64;
          let x = 0;
          let y = 0;
          let w = 0;
          let h = 0;
          if (kind === 'office') {
            x = cx + 3;
            y = cy + 14;
            w = 58;
            h = 38;
            g.fillStyle = r() < 0.2 ? '#7d93a8' : '#3c5266';
            g.fillRect(x, y, w, h);
            g.fillStyle = 'rgba(255,255,255,.18)';
            g.fillRect(x, y, w, 6);
            g.fillStyle = 'rgba(0,0,0,.25)';
            g.fillRect(x + 28, y, 2, h);
          } else if (kind === 'apart' || kind === 'mansion') {
            x = cx + 10;
            y = cy + 12;
            w = 44;
            h = 34;
            g.fillStyle = r() < 0.3 ? '#8aa0b4' : '#4b5d6e';
            g.fillRect(x, y, w, h);
            if (r() < 0.6) {
              g.fillStyle = r() < 0.5 ? '#e7e0cf' : '#cfd9e3';
              g.fillRect(x + 2, y + 2, w * 0.3, h - 4);
            }
            // ベランダの てすり
            g.fillStyle = kind === 'mansion' ? '#d7d3ca' : '#8d8b86';
            g.fillRect(cx + 4, cy + 40, 56, 3);
            g.fillStyle = kind === 'mansion' ? 'rgba(200,210,220,.85)' : 'rgba(120,118,112,.9)';
            g.fillRect(cx + 4, cy + 43, 56, 14);
            g.fillStyle = 'rgba(0,0,0,.25)';
            g.fillRect(cx + 4, cy + 57, 56, 3);
          } else if (kind === 'house') {
            x = cx + 16;
            y = cy + 16;
            w = 30;
            h = 28;
            g.fillStyle = '#e9e6de';
            g.fillRect(x - 3, y - 3, w + 6, h + 6);
            g.fillStyle = r() < 0.3 ? '#8b9cab' : '#47586a';
            g.fillRect(x, y, w, h);
            g.fillStyle = '#e9e6de';
            g.fillRect(x + w / 2 - 1, y, 2, h);
            // 横の すじ（サイディング）
            g.fillStyle = 'rgba(0,0,0,.06)';
            for (let k = 0; k < 64; k += 6) g.fillRect(cx, cy + k, 64, 1);
          } else {
            // shop：1階は ガラス、2階より上は 窓
            if (fy === 3) {
              x = cx + 2;
              y = cy + 8;
              w = 60;
              h = 50;
              g.fillStyle = '#5a6f80';
              g.fillRect(x, y, w, h);
              g.fillStyle = 'rgba(255,255,255,.15)';
              g.fillRect(x, y, w, 8);
            } else {
              x = cx + 12;
              y = cy + 16;
              w = 40;
              h = 30;
              g.fillStyle = '#4b5d6e';
              g.fillRect(x, y, w, h);
            }
          }
          if (r() < (kind === 'office' ? 0.55 : 0.4)) lit.push([x, y, w, h]);
        }
    },
    { repeat: true },
  );
  const emissive = canvasTex(
    W,
    H,
    (g) => {
      g.fillStyle = '#000';
      g.fillRect(0, 0, W, H);
      const r = rng(seed + 7);
      for (const [x, y, w, h] of lit) {
        const warm = r() < 0.6;
        g.fillStyle = warm ? '#ffcf8a' : '#d8ecff';
        g.fillRect(x + 1, y + 1, w - 2, h - 2);
      }
    },
    { repeat: true },
  );
  return { map, emissive };
}

export function roofTileTex(color: string, seed: number): THREE.CanvasTexture {
  return canvasTex(
    128,
    128,
    (g) => {
      g.fillStyle = color;
      g.fillRect(0, 0, 128, 128);
      const r = rng(seed);
      for (let y = 0; y < 16; y++) {
        g.fillStyle = 'rgba(0,0,0,.28)';
        g.fillRect(0, y * 8 + 6, 128, 2);
        for (let x = 0; x < 16; x++) {
          g.fillStyle = `rgba(255,255,255,${r() * 0.08})`;
          g.fillRect(x * 8 + (y % 2) * 4, y * 8, 7, 6);
        }
      }
    },
    { repeat: true },
  );
}

// 文字の 看板
export function signTex(w: number, h: number, bg: string, fg: string, lines: { t: string; size: number; y: number; x?: number; align?: CanvasTextAlign; color?: string; weight?: number }[], border?: string): THREE.CanvasTexture {
  return canvasTex(w, h, (g) => {
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);
    if (border) {
      g.strokeStyle = border;
      g.lineWidth = Math.max(4, h * 0.03);
      const m = g.lineWidth;
      g.beginPath();
      g.roundRect(m, m, w - 2 * m, h - 2 * m, h * 0.06);
      g.stroke();
    }
    for (const l of lines) {
      g.fillStyle = l.color ?? fg;
      g.font = `${l.weight ?? 800} ${l.size}px ${FONT}`;
      g.textAlign = l.align ?? 'center';
      g.textBaseline = 'middle';
      g.fillText(l.t, l.x ?? w / 2, l.y);
    }
  });
}

// 青い 案内標識（行き先と 矢印）
export function guideSignTex(): THREE.CanvasTexture {
  return canvasTex(1024, 384, (g) => {
    g.fillStyle = '#1f4fa8';
    g.fillRect(0, 0, 1024, 384);
    g.strokeStyle = '#fff';
    g.lineWidth = 8;
    g.strokeRect(10, 10, 1004, 364);
    g.fillStyle = '#fff';
    g.font = `800 92px ${FONT}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    // まっすぐ
    g.fillText('草加', 210, 110);
    g.font = `700 40px ${FONT}`;
    g.fillText('Soka', 210, 175);
    g.beginPath();
    g.moveTo(210, 230);
    g.lineTo(170, 290);
    g.lineTo(196, 290);
    g.lineTo(196, 360);
    g.lineTo(224, 360);
    g.lineTo(224, 290);
    g.lineTo(250, 290);
    g.closePath();
    g.fill();
    // 右
    g.font = `800 92px ${FONT}`;
    g.fillText('越谷IC', 690, 110);
    g.font = `700 40px ${FONT}`;
    g.fillText('Koshigaya I.C.', 690, 175);
    g.fillStyle = '#1b7f3a';
    g.fillRect(560, 215, 260, 66);
    g.fillStyle = '#fff';
    g.font = `800 46px ${FONT}`;
    g.fillText('外環道', 690, 249);
    g.beginPath();
    g.moveTo(980, 330);
    g.lineTo(920, 290);
    g.lineTo(920, 316);
    g.lineTo(860, 316);
    g.lineTo(860, 344);
    g.lineTo(920, 344);
    g.lineTo(920, 370);
    g.closePath();
    g.fill();
  });
}

export function speedSignTex(n: number): THREE.CanvasTexture {
  return canvasTex(128, 128, (g) => {
    g.fillStyle = '#fff';
    g.beginPath();
    g.arc(64, 64, 62, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = '#d32222';
    g.lineWidth = 12;
    g.beginPath();
    g.arc(64, 64, 54, 0, Math.PI * 2);
    g.stroke();
    g.fillStyle = '#1d3f8f';
    g.font = `800 58px ${FONT}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(String(n), 64, 68);
  });
}

// トラックの 荷台の 横の ロゴ
export function truckLogoTex(): THREE.CanvasTexture {
  return canvasTex(1024, 384, (g) => {
    g.fillStyle = '#f4f5f2';
    g.fillRect(0, 0, 1024, 384);
    noise(g, 1024, 384, 6000, 238, 10, 31, 2);
    g.fillStyle = '#1d5fb8';
    g.fillRect(0, 300, 1024, 34);
    g.fillStyle = '#e8402f';
    g.fillRect(0, 338, 1024, 12);
    g.fillStyle = '#1d5fb8';
    g.font = `800 120px ${FONT}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('こしがや運送', 512, 140);
    g.fillStyle = '#e8402f';
    g.font = `800 58px ${FONT}`;
    g.fillText('にっぽん便', 512, 240);
    // だるまの マーク
    g.fillStyle = '#d0281b';
    g.beginPath();
    g.ellipse(110, 150, 62, 70, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#f6efe2';
    g.beginPath();
    g.ellipse(110, 130, 36, 30, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#111';
    g.beginPath();
    g.arc(97, 128, 7, 0, Math.PI * 2);
    g.arc(123, 128, 7, 0, Math.PI * 2);
    g.fill();
  });
}

export function shutterTex(): THREE.CanvasTexture {
  return canvasTex(
    128,
    128,
    (g) => {
      g.fillStyle = '#b7bcc1';
      g.fillRect(0, 0, 128, 128);
      for (let y = 0; y < 128; y += 8) {
        g.fillStyle = 'rgba(0,0,0,.25)';
        g.fillRect(0, y + 6, 128, 2);
        g.fillStyle = 'rgba(255,255,255,.25)';
        g.fillRect(0, y, 128, 1);
      }
    },
    { repeat: true },
  );
}

export function corrugatedTex(color: string): THREE.CanvasTexture {
  return canvasTex(
    128,
    128,
    (g) => {
      g.fillStyle = color;
      g.fillRect(0, 0, 128, 128);
      for (let x = 0; x < 128; x += 8) {
        g.fillStyle = 'rgba(0,0,0,.12)';
        g.fillRect(x + 5, 0, 3, 128);
        g.fillStyle = 'rgba(255,255,255,.15)';
        g.fillRect(x, 0, 2, 128);
      }
    },
    { repeat: true },
  );
}

// だるまの かお
export function darumaFaceTex(): THREE.CanvasTexture {
  return canvasTex(512, 256, (g) => {
    g.fillStyle = '#c8201a';
    g.fillRect(0, 0, 512, 256);
    // 正面は u=0.75 あたり（SphereGeometry の +z）
    const cx = 384;
    g.fillStyle = '#f6efe2';
    g.beginPath();
    g.ellipse(cx, 100, 64, 52, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#111';
    g.beginPath();
    g.arc(cx - 26, 92, 13, 0, Math.PI * 2);
    g.arc(cx + 26, 92, 13, 0, Math.PI * 2);
    g.fill();
    g.lineWidth = 6;
    g.strokeStyle = '#111';
    g.beginPath();
    g.arc(cx - 26, 70, 22, Math.PI * 1.15, Math.PI * 1.85);
    g.stroke();
    g.beginPath();
    g.arc(cx + 26, 70, 22, Math.PI * 1.15, Math.PI * 1.85);
    g.stroke();
    g.fillStyle = '#e0b021';
    g.font = `800 40px ${FONT}`;
    g.textAlign = 'center';
    g.fillText('福', cx, 190);
  });
}
