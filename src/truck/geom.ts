// 形を つくる 道具（箱・屋根・まとめて 描く しくみ）
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const std = (p: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial(p);

// 箱の UV を「m」に あわせる（窓の 大きさが どの 建物でも おなじ）
export function boxParts(cx: number, y0: number, cz: number, w: number, h: number, d: number, tw: number, th: number) {
  const g = new THREE.BoxGeometry(w, h, d).toNonIndexed();
  const uv = g.getAttribute('uv') as THREE.BufferAttribute;
  const dims: [number, number][] = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  g.groups.forEach((gr, i) => {
    const [fw, fh] = dims[i];
    for (let k = gr.start; k < gr.start + gr.count; k++) {
      uv.setX(k, uv.getX(k) * (fw / tw));
      uv.setY(k, uv.getY(k) * (fh / th));
    }
  });
  g.translate(cx, y0 + h / 2, cz);
  const slice = (ids: number[]) => {
    const out = new THREE.BufferGeometry();
    for (const name of ['position', 'normal', 'uv']) {
      const a = g.getAttribute(name) as THREE.BufferAttribute;
      const arr: number[] = [];
      for (const i of ids) {
        const gr = g.groups[i];
        for (let k = gr.start; k < gr.start + gr.count; k++) for (let c = 0; c < a.itemSize; c++) arr.push(a.array[k * a.itemSize + c]);
      }
      out.setAttribute(name, new THREE.Float32BufferAttribute(arr, a.itemSize));
    }
    return out;
  };
  return { side: slice([0, 1, 4, 5]), top: slice([2]) };
}

// 切妻屋根
export function gableGeo(cx: number, y: number, cz: number, w: number, d: number, rh: number, alongX: boolean): { roof: THREE.BufferGeometry; ends: THREE.BufferGeometry } {
  const o = 0.5;
  const P: number[] = [];
  const U: number[] = [];
  const E: number[] = [];
  const quad = (a: number[], b: number[], c: number[], e: number[], len: number, slope: number) => {
    P.push(...a, ...b, ...c, ...a, ...c, ...e);
    U.push(0, 0, len / 3, 0, len / 3, slope / 3, 0, 0, len / 3, slope / 3, 0, slope / 3);
  };
  const x0 = cx - w / 2 - o;
  const x1 = cx + w / 2 + o;
  const z0 = cz - d / 2 - o;
  const z1 = cz + d / 2 + o;
  if (alongX) {
    const sl = Math.hypot(d / 2 + o, rh);
    quad([x0, y, z1], [x1, y, z1], [x1, y + rh, cz], [x0, y + rh, cz], x1 - x0, sl);
    quad([x1, y, z0], [x0, y, z0], [x0, y + rh, cz], [x1, y + rh, cz], x1 - x0, sl);
    E.push(cx - w / 2, y, cz + d / 2, cx - w / 2, y + rh, cz, cx - w / 2, y, cz - d / 2);
    E.push(cx + w / 2, y, cz - d / 2, cx + w / 2, y + rh, cz, cx + w / 2, y, cz + d / 2);
  } else {
    const sl = Math.hypot(w / 2 + o, rh);
    quad([x0, y, z0], [x0, y, z1], [cx, y + rh, z1], [cx, y + rh, z0], z1 - z0, sl);
    quad([x1, y, z1], [x1, y, z0], [cx, y + rh, z0], [cx, y + rh, z1], z1 - z0, sl);
    E.push(cx - w / 2, y, cz - d / 2, cx, y + rh, cz - d / 2, cx + w / 2, y, cz - d / 2);
    E.push(cx + w / 2, y, cz + d / 2, cx, y + rh, cz + d / 2, cx - w / 2, y, cz + d / 2);
  }
  const roof = new THREE.BufferGeometry();
  roof.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  roof.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  roof.computeVertexNormals();
  const ends = new THREE.BufferGeometry();
  ends.setAttribute('position', new THREE.Float32BufferAttribute(E, 3));
  ends.setAttribute('uv', new THREE.Float32BufferAttribute(new Array((E.length / 3) * 2).fill(0), 2));
  ends.computeVertexNormals();
  return { roof, ends };
}

// 地面に はる 長方形（UV は m 単位）
export function flatRect(x0: number, z0: number, x1: number, z1: number, y: number, tile: number): THREE.BufferGeometry {
  const w = x1 - x0;
  const d = z1 - z0;
  const g = new THREE.PlaneGeometry(w, d);
  g.rotateX(-Math.PI / 2);
  const uv = g.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (x0 + uv.getX(i) * w) / tile, (z0 + (1 - uv.getY(i)) * d) / tile);
  g.translate((x0 + x1) / 2, y, (z0 + z1) / 2);
  return g.toNonIndexed();
}

// 同じ 材料の 形を 場所（区画）ごとに まとめる。遠くは 描かないで すむ。
const CHUNK = 640;
export class Batch {
  private parts = new Map<string, { mat: THREE.Material; geos: THREE.BufferGeometry[]; cast: boolean; receive: boolean }>();
  add(key: string, mat: THREE.Material, g: THREE.BufferGeometry, cast = true, receive = true): void {
    g.computeBoundingBox();
    const c = g.boundingBox!.getCenter(new THREE.Vector3());
    const k = `${key}|${Math.floor(c.x / CHUNK)},${Math.floor(c.z / CHUNK)}`;
    let p = this.parts.get(k);
    if (!p) {
      p = { mat, geos: [], cast, receive };
      this.parts.set(k, p);
    }
    p.geos.push(g.index ? g.toNonIndexed() : g);
  }
  build(scene: THREE.Scene): number {
    let n = 0;
    for (const p of this.parts.values()) {
      const norm = p.geos.map((g) => {
        if (!g.getAttribute('normal')) g.computeVertexNormals();
        if (!g.getAttribute('uv')) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.getAttribute('position').count * 2), 2));
        for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
        return g;
      });
      const g = mergeGeometries(norm, false);
      if (!g) continue;
      const m = new THREE.Mesh(g, p.mat);
      m.castShadow = p.cast;
      m.receiveShadow = p.receive;
      m.matrixAutoUpdate = false;
      scene.add(m);
      n++;
    }
    this.parts.clear();
    return n;
  }
}

export function inst(scene: THREE.Scene, geo: THREE.BufferGeometry, mat: THREE.Material, mats: THREE.Matrix4[], cast = true): THREE.InstancedMesh {
  const m = new THREE.InstancedMesh(geo, mat, Math.max(1, mats.length));
  mats.forEach((mm, i) => m.setMatrixAt(i, mm));
  m.count = mats.length;
  m.castShadow = cast;
  m.receiveShadow = true;
  m.computeBoundingSphere();
  scene.add(m);
  return m;
}
export const M = (x: number, y: number, z: number, ry = 0, sx = 1, sy = 1, sz = 1) =>
  new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)), new THREE.Vector3(sx, sy, sz));

// ---------------- 線（道の まん中の 線）と、それに そった 形 ----------------
export class Path {
  pts: [number, number][];
  cum: number[];
  len: number;
  constructor(pts: [number, number][]) {
    this.pts = pts;
    this.cum = [0];
    for (let i = 1; i < pts.length; i++) this.cum.push(this.cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    this.len = this.cum[this.cum.length - 1];
  }
  // 細かく 打ちなおす
  static resample(pts: [number, number][], step: number): Path {
    const p = new Path(pts);
    const out: [number, number][] = [];
    const n = Math.max(1, Math.ceil(p.len / step));
    for (let i = 0; i <= n; i++) {
      const a = p.at((p.len * i) / n);
      out.push([a.x, a.z]);
    }
    return new Path(out);
  }
  at(s: number): { x: number; z: number; dx: number; dz: number } {
    s = Math.max(0, Math.min(this.len, s));
    let lo = 0;
    let hi = this.cum.length - 1;
    while (hi - lo > 1) {
      const m = (lo + hi) >> 1;
      if (this.cum[m] <= s) lo = m;
      else hi = m;
    }
    const a = this.pts[lo];
    const b = this.pts[hi];
    const l = this.cum[hi] - this.cum[lo] || 1;
    const t = (s - this.cum[lo]) / l;
    return { x: a[0] + (b[0] - a[0]) * t, z: a[1] + (b[1] - a[1]) * t, dx: (b[0] - a[0]) / l, dz: (b[1] - a[1]) / l };
  }
  // 左（進む 向きの 左）に v だけ ずらした 点
  off(s: number, v: number): [number, number] {
    const a = this.at(s);
    return [a.x + a.dz * v, a.z - a.dx * v];
  }
  // いちばん 近い 点
  nearest(x: number, z: number, i0 = 0, i1 = this.pts.length - 1): { s: number; d: number; v: number } {
    let best = { s: 0, d: 1e9, v: 0 };
    for (let i = Math.max(0, i0); i < Math.min(i1, this.pts.length - 1); i++) {
      const [ax, az] = this.pts[i];
      const [bx, bz] = this.pts[i + 1];
      const dx = bx - ax;
      const dz = bz - az;
      const l2 = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2));
      const px = ax + dx * t;
      const pz = az + dz * t;
      const d = Math.hypot(x - px, z - pz);
      if (d < best.d) {
        const l = Math.sqrt(l2);
        best = { s: this.cum[i] + t * l, d, v: ((x - px) * (dz / l) - (z - pz) * (dx / l)) };
      }
    }
    return best;
  }
}

// 線に そった 平らな 帯（v0..v1 は 左が +）。y は s の 関数
export function ribbon(p: Path, s0: number, s1: number, step: number, v0: number, v1: number, yf: (s: number) => number, tile = 9, yoff = 0): THREE.BufferGeometry {
  const P: number[] = [];
  const U: number[] = [];
  const n = Math.max(1, Math.ceil((s1 - s0) / step));
  for (let i = 0; i < n; i++) {
    const sa = s0 + ((s1 - s0) * i) / n;
    const sb = s0 + ((s1 - s0) * (i + 1)) / n;
    const [ax0, az0] = p.off(sa, v0);
    const [ax1, az1] = p.off(sa, v1);
    const [bx0, bz0] = p.off(sb, v0);
    const [bx1, bz1] = p.off(sb, v1);
    const ya = yf(sa) + yoff;
    const yb = yf(sb) + yoff;
    // v1 が 左（+）なので、上から 見て 反時計まわりに なるように
    P.push(ax0, ya, az0, bx0, yb, bz0, bx1, yb, bz1, ax0, ya, az0, bx1, yb, bz1, ax1, ya, az1);
    U.push(v0 / tile, sa / tile, v0 / tile, sb / tile, v1 / tile, sb / tile, v0 / tile, sa / tile, v1 / tile, sb / tile, v1 / tile, sa / tile);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  g.computeVertexNormals();
  // 上を 向いて いなければ 裏返す
  const nrm = g.getAttribute('normal');
  if (nrm.count && nrm.getY(0) < 0) {
    for (let i = 0; i < P.length; i += 9) for (let k = 0; k < 3; k++) [P[i + 3 + k], P[i + 6 + k]] = [P[i + 6 + k], P[i + 3 + k]];
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.computeVertexNormals();
  }
  return g;
}

// 線に そった かべ（v の 位置、高さ h）。両面
export function wallRibbon(p: Path, s0: number, s1: number, step: number, v: number, h: number, yf: (s: number) => number, base = 0, thick = 0.3): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const n = Math.max(1, Math.ceil((s1 - s0) / step));
  for (let i = 0; i < n; i++) {
    const sa = s0 + ((s1 - s0) * i) / n;
    const sb = s0 + ((s1 - s0) * (i + 1)) / n;
    const [ax, az] = p.off(sa, v);
    const [bx, bz] = p.off(sb, v);
    const len = Math.hypot(bx - ax, bz - az);
    const y = (yf(sa) + yf(sb)) / 2;
    const g = new THREE.BoxGeometry(thick, h, len + 0.05).toNonIndexed();
    g.rotateX(-Math.atan2(yf(sb) - yf(sa), len));
    g.rotateY(Math.atan2(bx - ax, bz - az));
    g.translate((ax + bx) / 2, y + base + h / 2, (az + bz) / 2);
    parts.push(g);
  }
  return mergeGeometries(parts)!;
}
