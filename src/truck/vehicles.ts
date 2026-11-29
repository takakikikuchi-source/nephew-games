// トラック・まわりの 車・パトカー
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { CROSS_Z, HWY_Y, STOP, Z_MAX, Z_MIN, type City } from './city';
import { truckLogoTex, rng } from './tex';

const std = (p: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial(p);
const ni = (g: THREE.BufferGeometry) => (g.index ? g.toNonIndexed() : g);

// ---------------- 乗用車 ----------------
type CarKind = 'sedan' | 'kei' | 'van' | 'police';
const glass = std({ color: '#1b2430', roughness: 0.08, metalness: 0.9 });
const tire = std({ color: '#151515', roughness: 0.9 });
const headMat = std({ color: '#f4f1e6', emissive: '#fff4d6', emissiveIntensity: 0.15 });
const tailMat = std({ color: '#7a1410', emissive: '#ff2a1a', emissiveIntensity: 0.25 });
export const carLights = { head: headMat, tail: tailMat };
const paints = new Map<string, THREE.MeshStandardMaterial>();
const paint = (c: string) => {
  let m = paints.get(c);
  if (!m) {
    m = std({ color: c, metalness: 0.55, roughness: 0.28 });
    paints.set(c, m);
  }
  return m;
};
const geoCache = new Map<CarKind, { body: THREE.BufferGeometry; cab: THREE.BufferGeometry; win: THREE.BufferGeometry; wheels: THREE.BufferGeometry; head: THREE.BufferGeometry; tail: THREE.BufferGeometry }>();
function carGeos(kind: CarKind) {
  let g = geoCache.get(kind);
  if (g) return g;
  const L = kind === 'kei' ? 3.4 : kind === 'van' ? 4.7 : 4.5;
  const W = kind === 'kei' ? 1.48 : 1.75;
  const bodyH = kind === 'van' ? 1.0 : 0.72;
  const cabL = kind === 'kei' ? 2.4 : kind === 'van' ? 3.6 : 2.4;
  const cabH = kind === 'kei' ? 0.75 : kind === 'van' ? 0.85 : 0.62;
  const cabZ = kind === 'van' ? 0.35 : kind === 'kei' ? 0.15 : 0.2;
  const body = new RoundedBoxGeometry(W, bodyH, L, 3, 0.18).translate(0, 0.35 + bodyH / 2, 0);
  const cab = new RoundedBoxGeometry(W - 0.12, cabH, cabL, 3, 0.16).translate(0, 0.35 + bodyH + cabH / 2 - 0.04, cabZ);
  const win = new RoundedBoxGeometry(W - 0.08, cabH * 0.62, cabL - 0.18, 2, 0.1).translate(0, 0.35 + bodyH + cabH * 0.45, cabZ);
  const wheel = new THREE.CylinderGeometry(0.33, 0.33, 0.24, 16).rotateZ(Math.PI / 2);
  const wl: THREE.BufferGeometry[] = [];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) wl.push(ni(wheel.clone().translate(sx * (W / 2 - 0.1), 0.33, sz * (L / 2 - 0.8))));
  const lamp = (z: number) => {
    const ls: THREE.BufferGeometry[] = [];
    for (const sx of [-1, 1]) ls.push(ni(new THREE.BoxGeometry(0.38, 0.14, 0.06).translate(sx * (W / 2 - 0.3), 0.35 + bodyH * 0.72, z)));
    return mergeGeometries(ls)!;
  };
  g = { body: ni(body), cab: ni(cab), win: ni(win), wheels: mergeGeometries(wl)!, head: lamp(-L / 2 - 0.01), tail: lamp(L / 2 + 0.01) };
  geoCache.set(kind, g);
  return g;
}
export const CAR_LEN: Record<CarKind, number> = { sedan: 4.5, kei: 3.4, van: 4.7, police: 4.5 };

export function carMesh(kind: CarKind, color: string): THREE.Group {
  const g = carGeos(kind);
  const grp = new THREE.Group();
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, cast = true) => {
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = cast;
    grp.add(m);
    return m;
  };
  if (kind === 'police') {
    add(g.body, paint('#16181c'));
    add(g.cab, paint('#f4f4f2'));
    const bar = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.16, 0.36), std({ color: '#5a0a08', emissive: '#ff1a10', emissiveIntensity: 0 }));
    bar.position.set(0, 0.35 + 0.72 + 0.62 + 0.04, 0.2);
    bar.name = 'bar';
    grp.add(bar);
    // 白い ドア
    const door = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.42, 1.9), paint('#f4f4f2'));
    door.position.set(0, 0.8, 0.1);
    grp.add(door);
  } else {
    add(g.body, paint(color));
    add(g.cab, paint(color));
  }
  add(g.win, glass, false);
  add(g.wheels, tire);
  add(g.head, headMat, false);
  add(g.tail, tailMat, false);
  return grp;
}

// ---------------- トラック（2トンの 箱車） ----------------
export interface Truck {
  group: THREE.Group;
  cockpit: THREE.Group; // 運転席から見える ダッシュボードなど
  wheel: THREE.Object3D; // ハンドル（まわる）
  frontWheels: THREE.Object3D[];
  headLight: THREE.SpotLight;
  brakeMat: THREE.MeshStandardMaterial;
  reverseMat: THREE.MeshStandardMaterial;
  blinkMats: { L: THREE.MeshStandardMaterial; R: THREE.MeshStandardMaterial };
  eye: THREE.Vector3; // 運転席の 目の 位置（トラックの中）
  mirrorL: THREE.Vector3;
  mirrorR: THREE.Vector3;
  rear: THREE.Vector3;
}
export const TRUCK = { halfL: 3.15, halfW: 1.02, wheelBase: 3.4 };

export function makeTruck(logo = true): Truck {
  const g = new THREE.Group();
  const white = std({ color: '#f2f3f0', metalness: 0.35, roughness: 0.32 });
  const blue = std({ color: '#1d5fb8', metalness: 0.3, roughness: 0.4 });
  const dark = std({ color: '#1c1d20', roughness: 0.7 });
  const chrome = std({ color: '#d9dde1', metalness: 1, roughness: 0.18 });
  const mesh = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, cast = true) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = cast;
    m.receiveShadow = true;
    g.add(m);
    return m;
  };
  // シャーシ
  mesh(new THREE.BoxGeometry(1.2, 0.3, 5.9), dark, 0, 0.62, 0.1);
  // キャビン（前が -z）
  mesh(new RoundedBoxGeometry(1.94, 1.75, 1.75, 4, 0.2), white, 0, 1.5, -2.25);
  mesh(new THREE.BoxGeometry(1.96, 0.18, 1.6), blue, 0, 1.0, -2.25);
  // フロントガラス（少し ななめ）
  const ws = mesh(new THREE.PlaneGeometry(1.72, 0.82), glass, 0, 1.92, -3.13, false);
  ws.rotation.x = -0.12;
  ws.rotation.y = Math.PI;
  for (const sx of [-1, 1]) {
    const sw = mesh(new THREE.PlaneGeometry(1.1, 0.7), glass, sx * 0.975, 1.9, -2.35, false);
    sw.rotation.y = sx * Math.PI / 2;
  }
  // グリル・バンパー・ライト
  mesh(new THREE.BoxGeometry(1.5, 0.32, 0.06), dark, 0, 1.15, -3.13);
  mesh(new THREE.BoxGeometry(2.0, 0.28, 0.25), std({ color: '#6c7076', metalness: 0.6, roughness: 0.4 }), 0, 0.7, -3.18);
  const hl = std({ color: '#f6f3ea', emissive: '#fff3d0', emissiveIntensity: 0.1, metalness: 0.2, roughness: 0.15 });
  for (const sx of [-1, 1]) mesh(new THREE.BoxGeometry(0.36, 0.2, 0.05), hl, sx * 0.72, 1.0, -3.15, false);
  const blinkL = std({ color: '#7a4a08', emissive: '#ffa21a', emissiveIntensity: 0 });
  const blinkR = blinkL.clone();
  mesh(new THREE.BoxGeometry(0.14, 0.12, 0.05), blinkL, -0.96, 1.0, -3.15, false);
  mesh(new THREE.BoxGeometry(0.14, 0.12, 0.05), blinkR, 0.96, 1.0, -3.15, false);
  // サイドミラー（うで＋かがみ）
  const mirrorL = new THREE.Vector3(-1.28, 1.95, -2.95);
  const mirrorR = new THREE.Vector3(1.28, 1.95, -2.95);
  for (const p of [mirrorL, mirrorR]) {
    const s = Math.sign(p.x);
    mesh(new THREE.BoxGeometry(0.32, 0.04, 0.04), dark, p.x - s * 0.18, 2.2, p.z + 0.02);
    mesh(new THREE.BoxGeometry(0.1, 0.48, 0.24), dark, p.x, p.y, p.z);
  }
  // 荷台（箱）
  const box = mesh(new THREE.BoxGeometry(2.04, 2.1, 4.4), white, 0, 2.0, 0.92);
  box.castShadow = true;
  if (logo) {
    const lt = truckLogoTex();
    lt.anisotropy = 8;
    const lm = std({ map: lt, roughness: 0.35, metalness: 0.2 });
    for (const sx of [-1, 1]) {
      const p = mesh(new THREE.PlaneGeometry(4.3, 1.6), lm, sx * 1.025, 2.0, 0.92, false);
      p.rotation.y = sx * Math.PI / 2;
      if (sx < 0) p.scale.x = 1;
    }
  }
  // うしろの とびら
  const doors = mesh(new THREE.PlaneGeometry(1.98, 2.0), std({ color: '#e4e6e3', metalness: 0.4, roughness: 0.4 }), 0, 2.0, 3.125, false);
  void doors;
  mesh(new THREE.BoxGeometry(0.03, 2.0, 0.02), dark, 0, 2.0, 3.13, false);
  for (const sx of [-0.5, 0.5]) mesh(new THREE.BoxGeometry(0.04, 1.8, 0.05), chrome, sx, 2.0, 3.14, false);
  const brakeMat = std({ color: '#6e120d', emissive: '#ff2a1a', emissiveIntensity: 0.2 });
  const reverseMat = std({ color: '#d6d6d6', emissive: '#ffffff', emissiveIntensity: 0 });
  for (const sx of [-1, 1]) {
    mesh(new THREE.BoxGeometry(0.3, 0.22, 0.05), brakeMat, sx * 0.8, 0.82, 3.13, false);
    mesh(new THREE.BoxGeometry(0.14, 0.12, 0.05), reverseMat, sx * 0.5, 0.82, 3.13, false);
  }
  // タイヤ（前1本、うしろ2本ずつ）
  const tireGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.28, 18).rotateZ(Math.PI / 2);
  const hub = std({ color: '#9aa0a6', metalness: 0.8, roughness: 0.3 });
  const frontWheels: THREE.Object3D[] = [];
  for (const sx of [-1, 1]) {
    const fw = new THREE.Group();
    fw.position.set(sx * 0.85, 0.42, -2.1);
    const t = new THREE.Mesh(tireGeo, tire);
    t.castShadow = true;
    const h = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.29, 12).rotateZ(Math.PI / 2), hub);
    fw.add(t, h);
    g.add(fw);
    frontWheels.push(fw);
    for (const dx of [0, 0.3]) {
      const rw = new THREE.Mesh(tireGeo, tire);
      rw.position.set(sx * (0.7 + dx), 0.42, 1.3);
      rw.castShadow = true;
      g.add(rw);
    }
  }
  // ---- 運転席の 中（運転席の 景色の ときだけ 見える） ----
  const cockpit = new THREE.Group();
  const dashMat = std({ color: '#23252a', roughness: 0.85 });
  const dash = new THREE.Mesh(new RoundedBoxGeometry(1.9, 0.32, 0.6, 3, 0.08), dashMat);
  dash.position.set(0, 1.4, -2.8);
  cockpit.add(dash);
  const hood = new THREE.Mesh(new RoundedBoxGeometry(0.5, 0.1, 0.26, 3, 0.04), dashMat);
  hood.position.set(0.45, 1.6, -2.72);
  cockpit.add(hood);
  for (const sx of [-1, 1]) {
    const pil = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.0, 0.06), dashMat);
    pil.position.set(sx * 0.93, 2.05, -3.0);
    pil.rotation.x = -0.12;
    cockpit.add(pil);
  }
  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.95, 0.12, 0.5), std({ color: '#cfccc4', roughness: 0.9 }));
  roof.position.set(0, 2.38, -2.75);
  cockpit.add(roof);
  const wheel = new THREE.Group();
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.025, 10, 32), dashMat);
  const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.03, 0.02), dashMat);
  const spoke2 = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.2, 0.02), dashMat);
  spoke2.position.y = -0.1;
  const logoDot = new THREE.Mesh(new THREE.CircleGeometry(0.045, 16), std({ color: '#1d5fb8', roughness: 0.4 }));
  logoDot.position.z = 0.012;
  wheel.add(rim, spoke, spoke2, logoDot);
  const wheelMount = new THREE.Group();
  wheelMount.position.set(0.45, 1.62, -2.5);
  wheelMount.rotation.x = -0.95;
  wheelMount.add(wheel);
  cockpit.add(wheelMount);
  cockpit.traverse((o) => ((o as THREE.Mesh).castShadow = false));
  g.add(cockpit);
  // ヘッドライト（夜）
  const headLight = new THREE.SpotLight('#fff1d6', 0, 80, 0.42, 0.6, 1.4);
  headLight.position.set(0, 1.1, -3.2);
  headLight.target.position.set(0, 0, -30);
  g.add(headLight, headLight.target);
  return {
    group: g, cockpit, wheel, frontWheels, headLight, brakeMat, reverseMat, blinkMats: { L: blinkL, R: blinkR },
    eye: new THREE.Vector3(0.45, 2.06, -2.42), mirrorL, mirrorR, rear: new THREE.Vector3(0, 3.05, 3.15),
  };
}

// ---------------- まわりの 車 ----------------
interface Lane {
  axis: 'x' | 'z';
  fixed: number;
  dir: 1 | -1;
  from: number;
  to: number;
  stop?: number;
  sig?: 'main' | 'cross';
  vmax: number;
  y: number;
}
interface Car {
  mesh: THREE.Group;
  lane: Lane;
  s: number;
  v: number;
  len: number;
}
export interface Obstacle {
  x: number;
  z: number;
}

export class Traffic {
  cars: Car[] = [];
  private lanes: Lane[];
  constructor(scene: THREE.Scene, city: City) {
    const r = rng(77);
    const COLORS = ['#f4f4f2', '#f4f4f2', '#1a1b1e', '#b8bcc2', '#8a8f96', '#a3241f', '#1f4e8c', '#d7cdb8', '#2d5a3d', '#e7c93a', '#7fb3d5'];
    this.lanes = [
      { axis: 'z', fixed: -4.9, dir: -1, from: Z_MAX - 5, to: Z_MIN + 5, stop: STOP.north, sig: 'main', vmax: 12, y: 0 },
      { axis: 'z', fixed: -1.6, dir: -1, from: Z_MAX - 5, to: Z_MIN + 5, stop: STOP.north, sig: 'main', vmax: 13, y: 0 },
      { axis: 'z', fixed: 1.6, dir: 1, from: Z_MIN + 5, to: Z_MAX - 5, stop: STOP.south, sig: 'main', vmax: 13, y: 0 },
      { axis: 'z', fixed: 4.9, dir: 1, from: Z_MIN + 5, to: Z_MAX - 5, stop: STOP.south, sig: 'main', vmax: 12, y: 0 },
      { axis: 'x', fixed: CROSS_Z - 1.75, dir: 1, from: -295, to: 295, stop: STOP.east, sig: 'cross', vmax: 10, y: 0 },
      { axis: 'x', fixed: CROSS_Z + 1.75, dir: -1, from: 295, to: -295, stop: STOP.west, sig: 'cross', vmax: 10, y: 0 },
      ...city.hwyLanes.map((h) => ({ axis: 'x' as const, fixed: h.z, dir: h.dir, from: h.dir > 0 ? -495 : 495, to: h.dir > 0 ? 495 : -495, vmax: 22, y: HWY_Y })),
    ];
    const counts = [5, 4, 4, 5, 3, 3, 3, 2, 2, 3];
    this.lanes.forEach((lane, i) => {
      const n = counts[i];
      const span = Math.abs(lane.to - lane.from);
      for (let k = 0; k < n; k++) {
        const kind = r() < 0.2 ? 'kei' : r() < 0.25 ? 'van' : 'sedan';
        const mesh = carMesh(kind, COLORS[Math.floor(r() * COLORS.length)]);
        scene.add(mesh);
        const s = lane.from + lane.dir * (span * (k + r() * 0.5)) / n;
        this.cars.push({ mesh, lane, s, v: lane.vmax * 0.8, len: CAR_LEN[kind] });
      }
    });
  }

  // 信号 main / cross ： 'g' | 'y' | 'r'
  update(dt: number, sig: { main: string; cross: string }, obstacles: Obstacle[]): void {
    for (const c of this.cars) {
      const L = c.lane;
      // 前の 車・トラックとの きょり
      let gap = 1e9;
      for (const o of this.cars) {
        if (o === c || o.lane !== L) continue;
        const d = (o.s - c.s) * L.dir - (o.len + c.len) / 2;
        if (d > -1 && d < gap) gap = d;
      }
      const px = L.axis === 'z' ? L.fixed : c.s;
      const pz = L.axis === 'z' ? c.s : L.fixed;
      if (L.y === 0)
        for (const o of obstacles) {
          const along = L.axis === 'z' ? (o.z - pz) * L.dir : (o.x - px) * L.dir;
          const lat = L.axis === 'z' ? Math.abs(o.x - px) : Math.abs(o.z - pz);
          if (along > 0 && lat < 2.4) gap = Math.min(gap, along - c.len / 2 - 3.4);
        }
      // 信号
      if (L.stop !== undefined && L.sig) {
        const st = L.sig === 'main' ? sig.main : sig.cross;
        const d = (L.stop - c.s) * L.dir - c.len / 2 - 0.5;
        if (st !== 'g' && d > -0.5 && d < 60 && !(st === 'y' && d < c.v * c.v / 8)) gap = Math.min(gap, d);
      }
      const want = Math.min(L.vmax, Math.sqrt(Math.max(0, 2 * 4 * (gap - 2))));
      c.v += Math.max(-7 * dt, Math.min(2.2 * dt, want - c.v));
      if (gap < 0.3) c.v = Math.min(c.v, 0);
      c.v = Math.max(0, c.v);
      c.s += c.v * L.dir * dt;
      if ((c.s - L.to) * L.dir > 0) {
        // はしまで いったら、はじめに もどる（前が あいている とき）
        const blocked = this.cars.some((o) => o !== c && o.lane === L && Math.abs(o.s - L.from) < 12);
        if (!blocked) c.s = L.from;
        else c.s = L.to;
      }
      const x = L.axis === 'z' ? L.fixed : c.s;
      const z = L.axis === 'z' ? c.s : L.fixed;
      c.mesh.position.set(x, L.y, z);
      c.mesh.rotation.y = L.axis === 'z' ? (L.dir < 0 ? 0 : Math.PI) : L.dir > 0 ? -Math.PI / 2 : Math.PI / 2;
    }
  }

  // トラックが ぶつかるか
  hits(x: number, z: number, cosY: number, sinY: number): boolean {
    for (const c of this.cars) {
      if (c.lane.y !== 0) continue;
      const dx = c.mesh.position.x - x;
      const dz = c.mesh.position.z - z;
      if (dx * dx + dz * dz > 100) continue;
      // トラックの 向きで 見た きょり
      const fwd = -(dx * -sinY + dz * -cosY) * -1;
      const side = dx * cosY - dz * sinY;
      const carHalfL = c.len / 2;
      const along = c.lane.axis === 'z' ? Math.abs(cosY) : Math.abs(sinY);
      const reachF = 3.15 + carHalfL * along + 0.9 * (1 - along);
      const reachS = 1.0 + 0.9 * along + carHalfL * (1 - along);
      if (Math.abs(fwd) < reachF && Math.abs(side) < reachS) return true;
    }
    return false;
  }
}
