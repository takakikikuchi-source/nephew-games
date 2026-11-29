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
