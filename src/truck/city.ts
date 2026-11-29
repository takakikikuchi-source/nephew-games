// 越谷っぽい 街（見本）：片側2車線の 幹線道路、信号の 交差点、高架の 高速道路、こしがや運送の センター
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import grassUrl from '../shinkansen/assets/grass.jpg';
import {
  asphaltTex, canvasTex, concreteTex, corrugatedTex, darumaFaceTex, facadeTex, guideSignTex, paverTex, rng, roofTileTex, shutterTex, signTex, speedSignTex, type Facade,
} from './tex';

export type Rect = [number, number, number, number]; // x0, z0, x1, z1

// 道の 大きさ（m）
export const MAIN_HW = 6.5; // 幹線道路の 車道の はば の半分（片側2車線）
export const LANE = 3.25;
export const SIDE = 3; // 歩道
export const CROSS_Z = -120; // 交差する 道
export const CROSS_HW = 3.5;
export const Z_MIN = -500;
export const Z_MAX = 300;
export const HWY_Z = -420; // 高速道路（高架）
export const HWY_Y = 11.5;
export const YARD: Rect = [-55, 175, -MAIN_HW, 250];

// 信号で とまる 線（車の 向きごと）
export const STOP = {
  north: CROSS_Z + CROSS_HW + 4 + 8.5 - 0.5, // 北へ 進む 車（z が へっていく）は z = -107.5 で とまる
  south: CROSS_Z - CROSS_HW - 4 - 8.5 + 0.5, // -132.5
  east: -16,
  west: 16,
};

export interface City {
  drivable: Rect[];
  lampPos: THREE.Vector3[];
  setSignals(main: 'g' | 'y' | 'r', cross: 'g' | 'y' | 'r'): void;
  setNight(k: number): void;
  hwyLanes: { z: number; dir: 1 | -1 }[];
}

const texLoader = new THREE.TextureLoader();

function std(p: THREE.MeshStandardMaterialParameters): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial(p);
}

// 箱の UV を「m」に あわせる（窓の 大きさが どの ビルでも おなじに なる）
function boxParts(cx: number, y0: number, cz: number, w: number, h: number, d: number, tw: number, th: number, alignTop = false) {
  const g = new THREE.BoxGeometry(w, h, d).toNonIndexed();
  const uv = g.getAttribute('uv') as THREE.BufferAttribute;
  const dims: [number, number][] = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  g.groups.forEach((gr, i) => {
    const [fw, fh] = dims[i];
    for (let k = gr.start; k < gr.start + gr.count; k++) {
      uv.setX(k, uv.getX(k) * (fw / tw));
      uv.setY(k, alignTop ? 1 - (1 - uv.getY(k)) * (fh / th) : uv.getY(k) * (fh / th));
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

// 切妻屋根（三角の 屋根）
function gableGeo(cx: number, y: number, cz: number, w: number, d: number, rh: number, alongX: boolean): { roof: THREE.BufferGeometry; ends: THREE.BufferGeometry } {
  const o = 0.5;
  const P: number[] = [];
  const U: number[] = [];
  const E: number[] = [];
  const quad = (a: number[], b: number[], c: number[], e: number[], len: number, slope: number) => {
    P.push(...a, ...b, ...c, ...a, ...c, ...e);
    U.push(0, 0, len / 3, 0, len / 3, slope / 3, 0, 0, len / 3, slope / 3, 0, slope / 3);
  };
  if (alongX) {
    const x0 = cx - w / 2 - o;
    const x1 = cx + w / 2 + o;
    const z0 = cz - d / 2 - o;
    const z1 = cz + d / 2 + o;
    const sl = Math.hypot(d / 2 + o, rh);
    quad([x0, y, z1], [x1, y, z1], [x1, y + rh, cz], [x0, y + rh, cz], x1 - x0, sl);
    quad([x1, y, z0], [x0, y, z0], [x0, y + rh, cz], [x1, y + rh, cz], x1 - x0, sl);
    E.push(cx - w / 2, y, cz + d / 2, cx - w / 2, y + rh, cz, cx - w / 2, y, cz - d / 2);
    E.push(cx + w / 2, y, cz - d / 2, cx + w / 2, y + rh, cz, cx + w / 2, y, cz + d / 2);
  } else {
    const x0 = cx - w / 2 - o;
    const x1 = cx + w / 2 + o;
    const z0 = cz - d / 2 - o;
    const z1 = cz + d / 2 + o;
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

// まとめて 1つの メッシュに する（描く 回数を へらして iPhone を かるく）
class Batch {
  private parts = new Map<string, { mat: THREE.Material; geos: THREE.BufferGeometry[]; cast: boolean }>();
  add(key: string, mat: THREE.Material, g: THREE.BufferGeometry, cast = true): void {
    let p = this.parts.get(key);
    if (!p) {
      p = { mat, geos: [], cast };
      this.parts.set(key, p);
    }
    p.geos.push(g);
  }
  build(scene: THREE.Scene): void {
    for (const p of this.parts.values()) {
      const g = mergeGeometries(p.geos.map((x) => (x.index ? x.toNonIndexed() : x)), false);
      if (!g) continue;
      const m = new THREE.Mesh(g, p.mat);
      m.castShadow = p.cast;
      m.receiveShadow = true;
      m.matrixAutoUpdate = false;
      scene.add(m);
    }
  }
}

function inst(scene: THREE.Scene, geo: THREE.BufferGeometry, mat: THREE.Material, mats: THREE.Matrix4[], cast = true): THREE.InstancedMesh {
  const m = new THREE.InstancedMesh(geo, mat, Math.max(1, mats.length));
  mats.forEach((mm, i) => m.setMatrixAt(i, mm));
  m.count = mats.length;
  m.castShadow = cast;
  m.receiveShadow = true;
  scene.add(m);
  return m;
}
const M = (x: number, y: number, z: number, ry = 0, sx = 1, sy = 1, sz = 1) =>
  new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)), new THREE.Vector3(sx, sy, sz));

export function buildCity(scene: THREE.Scene, aniso: number): City {
  const r = rng(20261129);
  const night: { m: THREE.MeshStandardMaterial; on: number }[] = [];
  const glow = (m: THREE.MeshStandardMaterial, on: number) => (night.push({ m, on }), m);
  const batch = new Batch();

  // ---------------- 地面 ----------------
  const grass = texLoader.load(grassUrl);
  grass.wrapS = grass.wrapT = THREE.RepeatWrapping;
  grass.repeat.set(300, 300);
  grass.colorSpace = THREE.SRGBColorSpace;
  grass.anisotropy = aniso;
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(3000, 3000), std({ map: grass, color: '#9dbb78', roughness: 1 }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.35;
  ground.receiveShadow = true;
  scene.add(ground);
  const lotTex = concreteTex();
  lotTex.repeat.set(60, 160);
  const lots = new THREE.Mesh(new THREE.PlaneGeometry(260, 800), std({ map: lotTex, color: '#9a978f', roughness: 0.95 }));
  lots.rotation.x = -Math.PI / 2;
  lots.position.set(0, -0.12, (Z_MIN + Z_MAX) / 2);
  lots.receiveShadow = true;
  scene.add(lots);

  // ---------------- 道路 ----------------
  const asph = asphaltTex();
  asph.anisotropy = aniso;
  const roadMat = std({ map: asph, roughness: 0.92, color: '#b9b9b9' });
  const plane = (w: number, d: number, x: number, y: number, z: number, mat: THREE.Material, rep?: [THREE.Texture, number]) => {
    const g = new THREE.PlaneGeometry(w, d);
    g.rotateX(-Math.PI / 2);
    if (rep) {
      const uv = g.getAttribute('uv') as THREE.BufferAttribute;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (w / rep[1]), uv.getY(i) * (d / rep[1]));
    }
    g.translate(x, y, z);
    const m = new THREE.Mesh(g, mat);
    m.receiveShadow = true;
    scene.add(m);
    return m;
  };
  plane(MAIN_HW * 2, Z_MAX - Z_MIN, 0, 0.01, (Z_MIN + Z_MAX) / 2, roadMat, [asph, 9]);
  plane(600, CROSS_HW * 2, 0, 0.02, CROSS_Z, roadMat, [asph, 9]);
  plane(YARD[2] - YARD[0] + 3, YARD[3] - YARD[1], (YARD[0] + YARD[2]) / 2 - 1.5, 0.0, (YARD[1] + YARD[3]) / 2, roadMat, [asph, 9]);

  // 歩道（すこし 高い）
  const pav = paverTex();
  pav.anisotropy = aniso;
  const sideMat = std({ map: pav, roughness: 0.9 });
  const curbMat = std({ color: '#9d9a93', roughness: 0.8 });
  const walk = (x0: number, z0: number, x1: number, z1: number) => {
    const w = x1 - x0;
    const d = z1 - z0;
    const p = boxParts((x0 + x1) / 2, 0, (z0 + z1) / 2, w, 0.16, d, 3, 3);
    batch.add('walk', sideMat, p.top, false);
    batch.add('curb', curbMat, p.side, false);
  };
  const cz0 = CROSS_Z - CROSS_HW;
  const cz1 = CROSS_Z + CROSS_HW;
  for (const s of [-1, 1]) {
    const x0 = s > 0 ? MAIN_HW : -MAIN_HW - SIDE;
    const x1 = x0 + SIDE;
    walk(x0, Z_MIN, x1, cz0);
    if (s > 0) walk(x0, cz1, x1, Z_MAX);
    else {
      walk(x0, cz1, x1, YARD[1]);
      walk(x0, YARD[3], x1, Z_MAX);
    }
    // 交差する 道の 歩道
    const ax0 = s > 0 ? MAIN_HW : -300;
    const ax1 = s > 0 ? 300 : -MAIN_HW;
    walk(ax0, cz0 - 2.5, ax1, cz0);
    walk(ax0, cz1, ax1, cz1 + 2.5);
  }

  // 白線・横断歩道・止まれの線（1つの まとめた メッシュ）
  const white: THREE.Matrix4[] = [];
  const yellow: THREE.Matrix4[] = [];
  const line = (arr: THREE.Matrix4[], x0: number, z0: number, x1: number, z1: number) =>
    arr.push(new THREE.Matrix4().compose(new THREE.Vector3((x0 + x1) / 2, 0.045, (z0 + z1) / 2), new THREE.Quaternion(), new THREE.Vector3(x1 - x0, 1, z1 - z0)));
  const nCross = CROSS_Z - CROSS_HW - 4 - 3; // 北の 横断歩道の さらに 北
  const sCross = CROSS_Z + CROSS_HW + 4 + 3;
  const mainSegs: [number, number][] = [[Z_MIN, nCross - 3], [sCross + 3, Z_MAX]];
  for (const [a, b] of mainSegs) {
    line(white, -MAIN_HW + 0.2, a, -MAIN_HW + 0.35, b);
    line(white, MAIN_HW - 0.35, a, MAIN_HW - 0.2, b);
    line(yellow, -0.15, a, -0.03, b);
    line(yellow, 0.03, a, 0.15, b);
    for (let z = a; z < b - 5; z += 10) {
      line(white, -LANE - 0.07, z, -LANE + 0.07, z + 5);
      line(white, LANE - 0.07, z, LANE + 0.07, z + 5);
    }
  }
  // 横断歩道（しま もよう）
  for (const zc of [CROSS_Z + CROSS_HW + 4 + 0.5, CROSS_Z - CROSS_HW - 4 - 0.5]) for (let x = -MAIN_HW + 0.5; x < MAIN_HW - 0.3; x += 0.9) line(white, x, zc - 2, x + 0.45, zc + 2);
  for (const xc of [12, -12]) for (let z = cz0 + 0.5; z < cz1 - 0.3; z += 0.9) line(white, xc - 2, z, xc + 2, z + 0.45);
  // 止まれの線
  line(white, -MAIN_HW, STOP.north - 0.45, 0, STOP.north);
  line(white, 0, STOP.south, MAIN_HW, STOP.south + 0.45);
  line(white, STOP.east - 0.45, cz0, STOP.east, CROSS_Z);
  line(white, STOP.west, CROSS_Z, STOP.west + 0.45, cz1);
  // 交差する 道の センターラインと はしの線
  for (const [a, b] of [[-300, STOP.east - 1], [STOP.west + 1, 300]]) {
    line(white, a, CROSS_Z - 0.07, b, CROSS_Z + 0.07);
    line(white, a, cz0 + 0.2, b, cz0 + 0.35);
    line(white, a, cz1 - 0.35, b, cz1 - 0.2);
  }
  const unit = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  inst(scene, unit, std({ color: '#ecece6', roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -2 }), white, false).receiveShadow = true;
  inst(scene, unit, std({ color: '#e7b326', roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -2 }), yellow, false).receiveShadow = true;

  // ---------------- 建物 ----------------
  const fac = new Map<string, { f: Facade; mat: THREE.MeshStandardMaterial; tw: number; th: number }>();
  const facade = (kind: 'office' | 'apart' | 'house' | 'shop' | 'mansion', wall: string) => {
    const key = `${kind}:${wall}`;
    let e = fac.get(key);
    if (!e) {
      const f = facadeTex(kind, fac.size * 13 + 5, wall);
      f.map.anisotropy = aniso;
      const mat = glow(std({ map: f.map, emissiveMap: f.emissive, emissive: '#ffffff', emissiveIntensity: 0, roughness: kind === 'office' ? 0.45 : 0.85, metalness: kind === 'office' ? 0.15 : 0 }), kind === 'office' ? 1.3 : 1.1);
      e = { f, mat, tw: kind === 'office' ? 14 : 12, th: kind === 'office' ? 14 : 12 };
      fac.set(key, e);
    }
    return e;
  };
  const roofFlat = std({ color: '#8f8d88', roughness: 0.95 });
  const roofTiles = ['#4a4f58', '#6b3b2e', '#3e4a3c', '#5c5f64'].map((c, i) => {
    const t = roofTileTex(c, i + 40);
    return std({ map: t, roughness: 0.8 });
  });
  const gableEnd = std({ color: '#e6e0d3', roughness: 0.9 });
  const houseWalls = ['#ece7dc', '#e0d6c4', '#d9dde0', '#cdbfa8', '#f2efe8'];
  const apartWalls = ['#e9e5dc', '#d7d1c4', '#c9bfb0', '#dfe3e6'];
  const officeWalls = ['#c9cdd2', '#b9bec4', '#d8d4cb'];

  // お店の 看板（ひとつの 絵に まとめる）
  const SHOP_NAMES = ['ラーメン', 'パン屋', 'くすり', '花屋', 'クリーニング', 'ケーキ', 'やおや', 'すし'];
  const SHOP_COLORS = ['#c62828', '#8d5a2b', '#1565c0', '#2e7d32', '#00838f', '#ad1457', '#558b2f', '#283593'];
  const atlas = canvasTex(1024, 512, (g) => {
    SHOP_NAMES.forEach((n, i) => {
      const x = (i % 2) * 512;
      const y = Math.floor(i / 2) * 128;
      g.fillStyle = SHOP_COLORS[i];
      g.fillRect(x, y, 512, 128);
      g.fillStyle = 'rgba(255,255,255,.18)';
      g.fillRect(x, y, 512, 14);
      g.fillStyle = '#fff';
      g.font = `800 74px "Hiragino Sans","BIZ UDPGothic","Yu Gothic","Meiryo",sans-serif`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(n, x + 256, y + 68);
    });
  });
  const signMat = glow(std({ map: atlas, emissiveMap: atlas, emissive: '#ffffff', emissiveIntensity: 0, roughness: 0.5 }), 0.9);
  const sign = (i: number, cx: number, y: number, cz: number, w: number, face: 'x+' | 'x-' | 'z+' | 'z-') => {
    const g = new THREE.PlaneGeometry(w, w / 4);
    const uv = g.getAttribute('uv') as THREE.BufferAttribute;
    const u0 = (i % 2) * 0.5;
    const v0 = 1 - (Math.floor(i / 2) + 1) * 0.25;
    for (let k = 0; k < uv.count; k++) uv.setXY(k, u0 + uv.getX(k) * 0.5, v0 + uv.getY(k) * 0.25);
    const ry = face === 'x+' ? Math.PI / 2 : face === 'x-' ? -Math.PI / 2 : face === 'z+' ? 0 : Math.PI;
    g.rotateY(ry);
    g.translate(cx, y, cz);
    batch.add('sign', signMat, g, false);
  };

  type Face = 'x+' | 'x-' | 'z+' | 'z-';
  // 1つの 区画に 建物を たてる（front = 道に 向いている 面）
  const building = (x0: number, z0: number, x1: number, z1: number, front: Face, zone: 'center' | 'town' | 'back') => {
    const w = x1 - x0;
    const d = z1 - z0;
    const cx = (x0 + x1) / 2;
    const cz = (z0 + z1) / 2;
    const roll = r();
    if (zone === 'back') {
      const kind = roll < 0.5 ? 'office' : 'mansion';
      const fl = 5 + Math.floor(r() * (kind === 'office' ? 9 : 7));
      const e = facade(kind, (kind === 'office' ? officeWalls : apartWalls)[Math.floor(r() * 3)]);
      const h = fl * (kind === 'office' ? 3.5 : 3);
      const p = boxParts(cx, 0, cz, w, h, d, e.tw, e.th);
      batch.add(`f:${kind}:${e.f.map.id}`, e.mat, p.side);
      batch.add('roofFlat', roofFlat, p.top);
      return;
    }
    if (roll < (zone === 'center' ? 0.12 : 0.45)) {
      // 一戸建て
      const hw = Math.min(w - 2, 8 + r() * 3);
      const hd = Math.min(d - 3, 7 + r() * 3);
      const fl = r() < 0.8 ? 2 : 1;
      const e = facade('house', houseWalls[Math.floor(r() * houseWalls.length)]);
      const hx = cx + (r() - 0.5) * (w - hw - 2);
      const hz = cz + (r() - 0.5) * (d - hd - 2);
      const p = boxParts(hx, 0, hz, hw, fl * 3, hd, e.tw, e.th);
      batch.add(`f:house:${e.f.map.id}`, e.mat, p.side);
      const g = gableGeo(hx, fl * 3, hz, hw, hd, 1.8 + r() * 0.8, hw > hd);
      const ri = Math.floor(r() * 4);
      batch.add(`roof:${ri}`, roofTiles[ri], g.roof);
      batch.add('gableEnd', gableEnd, g.ends);
      return;
    }
    if (roll < (zone === 'center' ? 0.5 : 0.7)) {
      // お店（1階が ガラス、看板つき）
      const fl = 2 + Math.floor(r() * 3);
      const e = facade('shop', apartWalls[Math.floor(r() * apartWalls.length)]);
      const p = boxParts(cx, 0, cz, w - 1, fl * 3, d - 1, e.tw, e.th);
      batch.add(`f:shop:${e.f.map.id}`, e.mat, p.side);
      batch.add('roofFlat', roofFlat, p.top);
      const si = Math.floor(r() * SHOP_NAMES.length);
      const sw = Math.min(w - 2, 8);
      if (front === 'x-') sign(si, x0 + 0.45, 3.4, cz, sw, 'x-');
      if (front === 'x+') sign(si, x1 - 0.45, 3.4, cz, sw, 'x+');
      if (front === 'z+') sign(si, cx, 3.4, z1 - 0.45, sw, 'z+');
      if (front === 'z-') sign(si, cx, 3.4, z0 + 0.45, sw, 'z-');
      return;
    }
    // マンション・ビル
    const kind = zone === 'center' && r() < 0.5 ? 'office' : 'apart';
    const fl = kind === 'office' ? 4 + Math.floor(r() * 6) : 3 + Math.floor(r() * 4);
    const e = facade(kind, (kind === 'office' ? officeWalls : apartWalls)[Math.floor(r() * 3)]);
    const h = fl * (kind === 'office' ? 3.5 : 3);
    const p = boxParts(cx, 0, cz, w - 1, h, d - 1, e.tw, e.th);
    batch.add(`f:${kind}:${e.f.map.id}`, e.mat, p.side);
    batch.add('roofFlat', roofFlat, p.top);
  };

  // 道に そって 区画を ならべる
  const skip = (a: number, b: number, spans: [number, number][]) => spans.some(([s, e]) => b > s && a < e);
  const mainSkip: [number, number][] = [[-150, -95], [HWY_Z - 14, HWY_Z + 14]];
  for (const s of [-1, 1] as const) {
    let z = Z_MAX - 5;
    while (z > Z_MIN + 10) {
      const front = 9 + r() * 12;
      const a = z - front;
      const spans = s < 0 ? [...mainSkip, [YARD[1] - 20, YARD[3] + 8] as [number, number]] : mainSkip;
      if (!skip(a, z, spans)) {
        const near = Math.abs(z - CROSS_Z) < 120;
        const x0 = MAIN_HW + SIDE + 0.5 + r() * 2;
        const dep = 12 + r() * 10;
        if (r() < 0.1) {
          // 空き地・駐車場
        } else if (s > 0) building(x0, a, x0 + dep, z - 1, 'x-', near ? 'center' : 'town');
        else building(-x0 - dep, a, -x0, z - 1, 'x+', near ? 'center' : 'town');
        // うしろの 高い 建物
        if (r() < 0.55) {
          const bx = MAIN_HW + SIDE + 30 + r() * 25;
          const bw = 14 + r() * 12;
          if (s > 0) building(bx, a, bx + bw, z - 2, 'x-', 'back');
          else if (!skip(a, z, [[YARD[1] - 30, YARD[3] + 15]])) building(-bx - bw, a, -bx, z - 2, 'x+', 'back');
        }
      }
      z = a - 1 - r() * 2;
    }
  }
  for (const s of [-1, 1] as const) {
    let x = 16;
    while (x < 260) {
      const front = 9 + r() * 12;
      for (const side of [-1, 1] as const) {
        if (s > 0 && side < 0 && x < 30) continue; // だるまの ひろば
        const dep = 12 + r() * 8;
        const zf = side < 0 ? cz0 - 2.5 - 0.5 - r() * 2 : cz1 + 2.5 + 0.5 + r() * 2;
        const xa = s > 0 ? x : -x - front;
        const xb = xa + front;
        if (r() < 0.12) continue;
        if (side < 0) building(xa, zf - dep, xb, zf, 'z+', x < 80 ? 'center' : 'town');
        else building(xa, zf, xb, zf + dep, 'z-', x < 80 ? 'center' : 'town');
      }
      x += front + 1 + r() * 2;
    }
  }

  // ---------------- こしがや運送 越谷センター ----------------
  {
    const wx0 = -100;
    const wx1 = YARD[0] - 3;
    const wz0 = YARD[1] - 12;
    const wz1 = YARD[3] + 6;
    const wallTex = corrugatedTex('#c9ced3');
    wallTex.repeat.set(1, 1);
    const p = boxParts((wx0 + wx1) / 2, 0, (wz0 + wz1) / 2, wx1 - wx0, 11, wz1 - wz0, 4, 11);
    const wm = new THREE.Mesh(p.side, std({ map: wallTex, roughness: 0.6, metalness: 0.3 }));
    wm.castShadow = wm.receiveShadow = true;
    scene.add(wm);
    batch.add('roofFlat', roofFlat, p.top);
    // 荷物を 出し入れする シャッター
    const sh = shutterTex();
    const shm = std({ map: sh, roughness: 0.5, metalness: 0.4 });
    for (let i = 0; i < 5; i++) {
      const g = new THREE.PlaneGeometry(5, 4.6);
      g.rotateY(Math.PI / 2);
      g.translate(wx1 + 0.05, 2.3, wz0 + 14 + i * 16);
      const m = new THREE.Mesh(g, shm);
      scene.add(m);
      // 荷物を つむ ところの 台
      const dock = new THREE.Mesh(new THREE.BoxGeometry(2.5, 1.1, 7), std({ color: '#8c8a85', roughness: 0.9 }));
      dock.position.set(wx1 + 1.25, 0.55, wz0 + 14 + i * 16);
      dock.castShadow = dock.receiveShadow = true;
      scene.add(dock);
    }
    const big = signTex(2048, 320, '#ffffff', '#1d5fb8', [
      { t: 'こしがや運送 越谷センター', size: 180, y: 150 },
    ]);
    const bigSign = new THREE.Mesh(new THREE.PlaneGeometry(30, 4.7), glow(std({ map: big, emissiveMap: big, emissive: '#fff', emissiveIntensity: 0, roughness: 0.5 }), 0.7));
    bigSign.rotation.y = Math.PI / 2;
    bigSign.position.set(wx1 + 0.06, 8, (wz0 + wz1) / 2);
    scene.add(bigSign);
    // 入口の 看板
    const gate = signTex(512, 256, '#1d5fb8', '#ffffff', [
      { t: 'こしがや運送', size: 76, y: 100 },
      { t: '入口', size: 60, y: 190, color: '#ffe066' },
    ]);
    const gp = new THREE.Mesh(new THREE.BoxGeometry(0.25, 5, 0.25), std({ color: '#777', metalness: 0.6, roughness: 0.4 }));
    gp.position.set(-MAIN_HW - SIDE - 1, 2.5, YARD[3] + 2);
    scene.add(gp);
    const gs = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 1.6), std({ map: gate, roughness: 0.5 }));
    gs.rotation.y = Math.PI / 2;
    gs.position.set(-MAIN_HW - SIDE - 0.85, 4.2, YARD[3] + 2);
    scene.add(gs);
  }

  // ---------------- 電柱・電線・街灯・歩道の さく・街路樹 ----------------
  const poleM: THREE.Matrix4[] = [];
  const armM: THREE.Matrix4[] = [];
  const lampPoleM: THREE.Matrix4[] = [];
  const lampHeadM: THREE.Matrix4[] = [];
  const lampPos: THREE.Vector3[] = [];
  const fenceM: THREE.Matrix4[] = [];
  const trunkM: THREE.Matrix4[] = [];
  const crownM: THREE.Matrix4[] = [];
  const wirePts: number[] = [];
  const nearCross = (z: number) => z > CROSS_Z - 20 && z < CROSS_Z + 20;
  for (const s of [-1, 1]) {
    const px = s * (MAIN_HW + SIDE - 0.4);
    let prev: THREE.Vector3 | null = null;
    for (let z = Z_MAX - 10; z > Z_MIN + 5; z -= 32) {
      if (nearCross(z) || Math.abs(z - HWY_Z) < 12 || (s < 0 && z > YARD[1] - 4 && z < YARD[3] + 4)) {
        prev = null;
        continue;
      }
      poleM.push(M(px, 5.5, z, 0, 1, 1, 1));
      armM.push(M(px, 10.2, z));
      armM.push(M(px, 9.4, z));
      const cur = new THREE.Vector3(px, 10.3, z);
      if (prev) {
        for (const [dx, dy] of [[-0.6, 0], [0.6, 0], [0, -0.8]]) {
          const n = 8;
          for (let i = 0; i < n; i++) {
            const t0 = i / n;
            const t1 = (i + 1) / n;
            const sag = (t: number) => -1.1 * 4 * t * (1 - t);
            wirePts.push(prev.x + dx, prev.y + dy + sag(t0), prev.z + (cur.z - prev.z) * t0, cur.x + dx, cur.y + dy + sag(t1), prev.z + (cur.z - prev.z) * t1);
          }
        }
      }
      prev = cur;
      // 街灯（電柱の あいだ）
      const lz = z - 16;
      if (!nearCross(lz) && Math.abs(lz - HWY_Z) > 12 && lz > Z_MIN + 5 && !(s < 0 && lz > YARD[1] - 4 && lz < YARD[3] + 4)) {
        lampPoleM.push(M(s * (MAIN_HW + 0.5), 4, lz));
        const hx = s * (MAIN_HW + 0.5) - s * 1.6;
        lampHeadM.push(M(hx, 7.9, lz, 0));
        lampPos.push(new THREE.Vector3(hx, 7.6, lz));
      }
      // 街路樹
      if (z % 64 < 32 && !(s < 0 && z > YARD[1] - 10 && z < YARD[3] + 10)) {
        const tz = z - 8;
        const sc = 0.8 + r() * 0.5;
        trunkM.push(M(s * (MAIN_HW + 1.6), 1.6 * sc, tz, 0, sc, sc, sc));
        crownM.push(M(s * (MAIN_HW + 1.6), 4.6 * sc, tz, r() * 6, sc * (0.9 + r() * 0.3), sc, sc * (0.9 + r() * 0.3)));
      }
    }
    // 歩道の さく（車道との さかい）
    for (let z = Z_MAX - 4; z > Z_MIN + 4; z -= 2) {
      if (nearCross(z) || (s < 0 && z > YARD[1] - 2 && z < YARD[3] + 2) || Math.abs(z - HWY_Z) < 4) continue;
      fenceM.push(M(s * (MAIN_HW + 0.25), 0.16, z));
    }
  }
  const concrete = std({ map: concreteTex(), color: '#bdbab3', roughness: 0.85 });
  inst(scene, new THREE.CylinderGeometry(0.16, 0.2, 11, 10), concrete, poleM);
  inst(scene, new THREE.BoxGeometry(0.12, 0.12, 1.8), std({ color: '#55534f', roughness: 0.6, metalness: 0.4 }), armM);
  const wires = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(wirePts, 3)), new THREE.LineBasicMaterial({ color: '#1d1d1f' }));
  scene.add(wires);
  const steel = std({ color: '#8f9398', roughness: 0.45, metalness: 0.7 });
  inst(scene, new THREE.CylinderGeometry(0.09, 0.12, 8, 8), steel, lampPoleM);
  const headGeo = new THREE.BoxGeometry(0.9, 0.22, 0.45);
  const lampHeadMat = glow(std({ color: '#d7d9dc', emissive: '#ffe2b0', emissiveIntensity: 0, roughness: 0.4 }), 3);
  inst(scene, headGeo, lampHeadMat, lampHeadM, false);
  // 街灯の うで
  const armGeo = new THREE.BoxGeometry(1.7, 0.08, 0.08);
  inst(scene, armGeo, steel, lampHeadM.map((m) => m.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0.18, 0))), false);
  // さく（ポール＋横の パイプ を 1つの 形に）
  const fenceGeo = mergeGeometries([
    new THREE.BoxGeometry(0.06, 0.9, 0.06).translate(0, 0.45, 0).toNonIndexed(),
    new THREE.BoxGeometry(0.05, 0.05, 2).translate(0, 0.85, -1).toNonIndexed(),
    new THREE.BoxGeometry(0.05, 0.05, 2).translate(0, 0.45, -1).toNonIndexed(),
  ])!;
  inst(scene, fenceGeo, std({ color: '#e9ecee', roughness: 0.5, metalness: 0.3 }), fenceM, false);
  inst(scene, new THREE.CylinderGeometry(0.12, 0.18, 3.2, 7), std({ color: '#5a4636', roughness: 0.95 }), trunkM);
  inst(scene, new THREE.IcosahedronGeometry(2.2, 1), std({ color: '#4f7d3a', roughness: 0.9, flatShading: true }), crownM);

  // ---------------- 信号 ----------------
  const lampMats = {
    main: { g: std({ color: '#103a2a', emissive: '#19ffb2' }), y: std({ color: '#3a2c06', emissive: '#ffb81a' }), r: std({ color: '#3a0c08', emissive: '#ff2a1a' }) },
    cross: { g: std({ color: '#103a2a', emissive: '#19ffb2' }), y: std({ color: '#3a2c06', emissive: '#ffb81a' }), r: std({ color: '#3a0c08', emissive: '#ff2a1a' }) },
  };
  const housing = std({ color: '#2c2f33', roughness: 0.5, metalness: 0.4 });
  const signal = (px: number, pz: number, hx: number, hz: number, face: number, grp: 'main' | 'cross') => {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.16, 6.2, 10), steel);
    pole.position.set(px, 3.1, pz);
    pole.castShadow = true;
    scene.add(pole);
    const len = Math.hypot(hx - px, hz - pz);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, len), steel);
    arm.position.set((px + hx) / 2, 5.9, (pz + hz) / 2);
    arm.lookAt(hx, 5.9, hz);
    arm.castShadow = true;
    scene.add(arm);
    const head = new THREE.Group();
    const box = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.42, 0.3), housing);
    box.castShadow = true;
    head.add(box);
    const lm = lampMats[grp];
    ([['g', -0.4], ['y', 0], ['r', 0.4]] as const).forEach(([k, x]) => {
      const lamp = new THREE.Mesh(new THREE.CircleGeometry(0.15, 20), lm[k]);
      lamp.position.set(x, 0, 0.16);
      const visor = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.18, 14, 1, true, Math.PI * 0.5, Math.PI), housing);
      visor.rotation.x = Math.PI / 2;
      visor.position.set(x, 0, 0.24);
      head.add(lamp, visor);
    });
    head.position.set(hx, 5.7, hz);
    head.rotation.y = face;
    scene.add(head);
  };
  signal(-MAIN_HW - 1.5, cz0 - 5, -2.5, cz0 - 5, 0, 'main'); // 北へ 進む 車に 見える
  signal(MAIN_HW + 1.5, cz1 + 5, 2.5, cz1 + 5, Math.PI, 'main'); // 南へ
  signal(10, cz0 - 1.5, 10, CROSS_Z - 1.2, -Math.PI / 2, 'cross'); // 東へ
  signal(-10, cz1 + 1.5, -10, CROSS_Z + 1.2, Math.PI / 2, 'cross'); // 西へ
  const setSignals = (main: 'g' | 'y' | 'r', cross: 'g' | 'y' | 'r') => {
    for (const [grp, st] of [['main', main], ['cross', cross]] as const)
      for (const k of ['g', 'y', 'r'] as const) lampMats[grp][k].emissiveIntensity = st === k ? 2.6 : 0.04;
  };

  // ---------------- 標識 ----------------
  {
    const gt = guideSignTex();
    gt.anisotropy = aniso;
    const gm = glow(std({ map: gt, roughness: 0.45, emissiveMap: gt, emissive: '#fff', emissiveIntensity: 0 }), 0.35);
    const z = -60;
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 7.4, 12), steel);
    post.position.set(-MAIN_HW - 1.6, 3.7, z);
    post.castShadow = true;
    scene.add(post);
    const beam = new THREE.Mesh(new THREE.BoxGeometry(7.4, 0.25, 0.25), steel);
    beam.position.set(-3.9, 7, z);
    scene.add(beam);
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 2.7), gm);
    panel.position.set(-3.4, 5.4, z + 0.15);
    panel.castShadow = true;
    scene.add(panel);
    const back = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 2.7), std({ color: '#7c8085', metalness: 0.5, roughness: 0.5 }));
    back.position.set(-3.4, 5.4, z + 0.1);
    back.rotation.y = Math.PI;
    scene.add(back);
    // 速度の 標識
    const sp = new THREE.Mesh(new THREE.CircleGeometry(0.42, 28), std({ map: speedSignTex(40), roughness: 0.5 }));
    for (const z2 of [150, -250]) {
      const pp = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.6, 8), steel);
      pp.position.set(-MAIN_HW - 0.6, 1.3, z2);
      scene.add(pp);
      const s2 = sp.clone();
      s2.position.set(-MAIN_HW - 0.6, 2.7, z2 + 0.06);
      scene.add(s2);
    }
  }

  // ---------------- だるまの ひろば ----------------
  {
    const dx = 18;
    const dz = cz0 - 14;
    const base = new THREE.Mesh(new THREE.CylinderGeometry(3, 3.3, 0.8, 32), concrete);
    base.position.set(dx, 0.4, dz);
    base.receiveShadow = base.castShadow = true;
    scene.add(base);
    const face = darumaFaceTex();
    const body = new THREE.Mesh(new THREE.SphereGeometry(2.2, 40, 28), std({ map: face, roughness: 0.25, metalness: 0.05 }));
    body.scale.set(1, 1.08, 0.95);
    body.position.set(dx, 3.1, dz);
    body.rotation.y = (3 * Math.PI) / 4; // かおを 交差点に むける
    body.castShadow = true;
    scene.add(body);
    const plaza = new THREE.Mesh(new THREE.PlaneGeometry(22, 22).rotateX(-Math.PI / 2), sideMat);
    plaza.position.set(dx, 0.02, dz);
    plaza.receiveShadow = true;
    scene.add(plaza);
  }

  // ---------------- 高速道路（高架） ----------------
  {
    const deck = new THREE.Mesh(new THREE.BoxGeometry(1000, 1.2, 18), std({ map: lotTex.clone(), color: '#b4b2ab', roughness: 0.9 }));
    deck.position.set(0, HWY_Y - 0.6, HWY_Z);
    deck.castShadow = deck.receiveShadow = true;
    scene.add(deck);
    plane(1000, 17, 0, HWY_Y + 0.01, HWY_Z, roadMat, [asph, 9]);
    const hm: THREE.Matrix4[] = [];
    for (let x = -480; x <= 480; x += 32) if (Math.abs(x) > 14) hm.push(M(x, (HWY_Y - 1.2) / 2, HWY_Z, 0, 1, HWY_Y - 1.2, 1));
    inst(scene, new THREE.BoxGeometry(2.2, 1, 3.2), concrete, hm);
    inst(scene, new THREE.BoxGeometry(2.6, 1.4, 17), concrete, hm.map((m) => new THREE.Matrix4().makeTranslation(new THREE.Vector3().setFromMatrixPosition(m).x, HWY_Y - 1.9, HWY_Z)));
    // 防音かべ（すけて 見える）
    const wallMat = std({ color: '#b9d3e2', transparent: true, opacity: 0.45, roughness: 0.1, metalness: 0.1, depthWrite: false });
    for (const s of [-1, 1]) {
      const w = new THREE.Mesh(new THREE.PlaneGeometry(1000, 2.6), wallMat);
      w.position.set(0, HWY_Y + 1.3, HWY_Z + s * 8.6);
      scene.add(w);
      const rail = new THREE.Mesh(new THREE.BoxGeometry(1000, 0.9, 0.35), concrete);
      rail.position.set(0, HWY_Y + 0.45, HWY_Z + s * 8.6);
      rail.castShadow = true;
      scene.add(rail);
    }
    const hl: THREE.Matrix4[] = [];
    for (let x = -500; x < 500; x += 20) {
      hl.push(new THREE.Matrix4().compose(new THREE.Vector3(x, HWY_Y + 0.03, HWY_Z - 4), new THREE.Quaternion(), new THREE.Vector3(8, 1, 0.15)));
      hl.push(new THREE.Matrix4().compose(new THREE.Vector3(x, HWY_Y + 0.03, HWY_Z + 4), new THREE.Quaternion(), new THREE.Vector3(8, 1, 0.15)));
    }
    hl.push(new THREE.Matrix4().compose(new THREE.Vector3(0, HWY_Y + 0.03, HWY_Z), new THREE.Quaternion(), new THREE.Vector3(1000, 1, 0.3)));
    inst(scene, unit, std({ color: '#ecece6', roughness: 0.7 }), hl, false);
    // 高速の 緑の 看板
    const hs = signTex(1024, 256, '#1b7f3a', '#fff', [{ t: '東京外環自動車道', size: 96, y: 128 }], '#fff');
    const hsm = new THREE.Mesh(new THREE.PlaneGeometry(12, 3), std({ map: hs, roughness: 0.5 }));
    hsm.position.set(-22, HWY_Y + 4.2, HWY_Z + 9.3);
    scene.add(hsm);
  }

  batch.build(scene);

  const setNight = (k: number) => {
    for (const n of night) n.m.emissiveIntensity = n.on * k;
  };
  setSignals('g', 'r');
  return {
    drivable: [
      [-MAIN_HW, Z_MIN, MAIN_HW, Z_MAX],
      [-300, cz0, 300, cz1],
      YARD,
    ],
    lampPos,
    setSignals,
    setNight,
    hwyLanes: [
      { z: HWY_Z - 5.8, dir: 1 },
      { z: HWY_Z - 2.2, dir: 1 },
      { z: HWY_Z + 2.2, dir: -1 },
      { z: HWY_Z + 5.8, dir: -1 },
    ],
  };
}
