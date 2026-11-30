// トラック・まわりの 車・パトカー
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { truckLogoTex } from './tex';

const std = (p: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial(p);
const ni = (g: THREE.BufferGeometry) => (g.index ? g.toNonIndexed() : g);

// ---------------- 乗用車 ----------------
export type CarKind = 'sedan' | 'kei' | 'van' | 'police' | 'bus';
const glass = std({ color: '#1b2430', roughness: 0.08, metalness: 0.9 });
const tire = std({ color: '#151515', roughness: 0.9 });
// 車の ガラスと タイヤは 1つの 材料（頂点の 色で ぬりわけ）、ライトは 光る 材料 1つ
const partsMat = std({ vertexColors: true, roughness: 0.25, metalness: 0.6 });
const lightMat = new THREE.MeshBasicMaterial({ vertexColors: true });
export const carLights = {
  set(night: boolean) {
    lightMat.color.setScalar(night ? 1.8 : 0.9);
  },
};
const paints = new Map<string, THREE.MeshStandardMaterial>();
const paint = (c: string) => {
  let m = paints.get(c);
  if (!m) {
    m = std({ color: c, metalness: 0.55, roughness: 0.28 });
    paints.set(c, m);
  }
  return m;
};
function colored(g: THREE.BufferGeometry, hex: string): THREE.BufferGeometry {
  const n = ni(g);
  const col = new THREE.Color(hex);
  const arr = new Float32Array(n.getAttribute('position').count * 3);
  for (let i = 0; i < arr.length; i += 3) col.toArray(arr, i);
  n.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  for (const k of Object.keys(n.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) n.deleteAttribute(k);
  if (!n.getAttribute('uv')) n.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(n.getAttribute('position').count * 2), 2));
  return n;
}
const strip = (g: THREE.BufferGeometry) => {
  const n = ni(g);
  for (const k of Object.keys(n.attributes)) if (!['position', 'normal', 'uv'].includes(k)) n.deleteAttribute(k);
  return n;
};
const geoCache = new Map<CarKind, { paint: THREE.BufferGeometry; parts: THREE.BufferGeometry; lights: THREE.BufferGeometry }>();
function carGeos(kind: CarKind) {
  let g = geoCache.get(kind);
  if (g) return g;
  if (kind === 'bus') {
    g = busGeos();
    geoCache.set(kind, g);
    return g;
  }
  const L = kind === 'kei' ? 3.4 : kind === 'van' ? 4.7 : 4.5;
  const W = kind === 'kei' ? 1.48 : 1.75;
  const bodyH = kind === 'van' ? 1.0 : 0.72;
  const cabL = kind === 'kei' ? 2.4 : kind === 'van' ? 3.6 : 2.4;
  const cabH = kind === 'kei' ? 0.75 : kind === 'van' ? 0.85 : 0.62;
  const cabZ = kind === 'van' ? 0.35 : kind === 'kei' ? 0.15 : 0.2;
  const body = new RoundedBoxGeometry(W, bodyH, L, 3, 0.18).translate(0, 0.35 + bodyH / 2, 0);
  const cab = new RoundedBoxGeometry(W - 0.12, cabH, cabL, 3, 0.16).translate(0, 0.35 + bodyH + cabH / 2 - 0.04, cabZ);
  const win = new RoundedBoxGeometry(W - 0.08, cabH * 0.62, cabL - 0.18, 2, 0.1).translate(0, 0.35 + bodyH + cabH * 0.45, cabZ);
  const wheel = new THREE.CylinderGeometry(0.33, 0.33, 0.24, 14).rotateZ(Math.PI / 2);
  const parts: THREE.BufferGeometry[] = [colored(win, '#1b2430')];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) parts.push(colored(wheel.clone().translate(sx * (W / 2 - 0.1), 0.33, sz * (L / 2 - 0.8)), '#141414'));
  const lights: THREE.BufferGeometry[] = [];
  for (const sx of [-1, 1]) {
    lights.push(colored(new THREE.BoxGeometry(0.38, 0.14, 0.06).translate(sx * (W / 2 - 0.3), 0.35 + bodyH * 0.72, -L / 2 - 0.01), '#fff6dc'));
    lights.push(colored(new THREE.BoxGeometry(0.38, 0.14, 0.06).translate(sx * (W / 2 - 0.3), 0.35 + bodyH * 0.72, L / 2 + 0.01), '#e3261a'));
  }
  g = { paint: mergeGeometries([strip(body), strip(cab)])!, parts: mergeGeometries(parts)!, lights: mergeGeometries(lights)! };
  geoCache.set(kind, g);
  return g;
}
export const CAR_LEN: Record<CarKind, number> = { sedan: 4.5, kei: 3.4, van: 4.7, police: 4.5, bus: 10.5 };
export const CAR_HW: Record<CarKind, number> = { sedan: 0.9, kei: 0.78, van: 0.9, police: 0.9, bus: 1.25 };

// 路線バス（白に 青の 線、前に 行き先の 表示）
function busGeos() {
  const L = 10.5;
  const W = 2.45;
  const body = new RoundedBoxGeometry(W, 2.6, L, 3, 0.22).translate(0, 0.3 + 1.3, 0);
  const parts: THREE.BufferGeometry[] = [
    colored(new THREE.BoxGeometry(W + 0.02, 0.95, L - 2.2).translate(0, 2.05, 0.5), '#1b2430'),
    colored(new THREE.BoxGeometry(W - 0.2, 1.5, 0.06).translate(0, 1.85, -L / 2 - 0.01), '#1b2430'),
    colored(new THREE.BoxGeometry(W + 0.03, 0.32, L - 0.3).translate(0, 1.15, 0), '#1c7ed6'),
    colored(new THREE.BoxGeometry(W + 0.03, 0.1, L - 0.3).translate(0, 1.42, 0), '#74c0fc'),
    // 前の ドア
    colored(new THREE.BoxGeometry(0.04, 2.0, 1.1).translate(-W / 2 - 0.01, 1.4, -L / 2 + 1.4), '#2b3540'),
    colored(new THREE.BoxGeometry(0.04, 2.0, 1.1).translate(-W / 2 - 0.01, 1.4, 0.6), '#2b3540'),
  ];
  const wheel = new THREE.CylinderGeometry(0.5, 0.5, 0.3, 16).rotateZ(Math.PI / 2);
  for (const sx of [-1, 1]) for (const z of [-L / 2 + 2.2, L / 2 - 2.6]) parts.push(colored(wheel.clone().translate(sx * (W / 2 - 0.18), 0.5, z), '#141414'));
  const lights: THREE.BufferGeometry[] = [colored(new THREE.BoxGeometry(1.7, 0.32, 0.05).translate(0, 2.68, -L / 2 - 0.02), '#ffb020')];
  for (const sx of [-1, 1]) {
    lights.push(colored(new THREE.BoxGeometry(0.4, 0.2, 0.06).translate(sx * (W / 2 - 0.35), 0.75, -L / 2 - 0.01), '#fff6dc'));
    lights.push(colored(new THREE.BoxGeometry(0.3, 0.4, 0.06).translate(sx * (W / 2 - 0.3), 1.0, L / 2 + 0.01), '#e3261a'));
  }
  return { paint: strip(body), parts: mergeGeometries(parts)!, lights: mergeGeometries(lights)! };
}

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
    add(g.paint, paint('#16181c'));
    const bar = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.16, 0.36), std({ color: '#5a0a08', emissive: '#ff1a10', emissiveIntensity: 0 }));
    bar.position.set(0, 0.35 + 0.72 + 0.62 + 0.04, 0.2);
    bar.name = 'bar';
    grp.add(bar);
    const top = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.6, 2.4), paint('#f4f4f2'));
    top.position.set(0, 1.36, 0.2);
    const door = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.42, 1.9), paint('#f4f4f2'));
    door.position.set(0, 0.8, 0.1);
    grp.add(top, door);
  } else add(g.paint, paint(color));
  add(g.parts, partsMat);
  add(g.lights, lightMat, false);
  return grp;
}

// 動かない ものを、材料ごとに 1つに まとめる（とまっている トラックなど）
export function freeze(group: THREE.Object3D): THREE.Group {
  group.updateMatrixWorld(true);
  const byMat = new Map<THREE.Material, THREE.BufferGeometry[]>();
  group.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || Array.isArray(m.material)) return;
    for (let p: THREE.Object3D | null = m; p; p = p.parent) if (!p.visible) return;
    const g = strip(m.geometry.clone()).applyMatrix4(m.matrixWorld);
    if (!g.getAttribute('uv')) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.getAttribute('position').count * 2), 2));
    if (!g.getAttribute('normal')) g.computeVertexNormals();
    const arr = byMat.get(m.material) ?? [];
    arr.push(g);
    byMat.set(m.material, arr);
  });
  const out = new THREE.Group();
  for (const [mat, geos] of byMat) {
    const g = mergeGeometries(geos);
    if (!g) continue;
    const mesh = new THREE.Mesh(g, mat);
    mesh.castShadow = mesh.receiveShadow = true;
    out.add(mesh);
  }
  return out;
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
export type TruckSize = '2t' | '4t';
export const TRUCK_DIMS: Record<TruckSize, { halfL: number; halfW: number; wheelBase: number; acc: number }> = {
  '2t': { halfL: 3.15, halfW: 1.02, wheelBase: 3.4, acc: 1 },
  '4t': { halfL: 4.05, halfW: 1.12, wheelBase: 4.6, acc: 0.8 },
};
// いま 乗っている トラックの 大きさ（のりかえると かわる）
export const TRUCK = { ...TRUCK_DIMS['2t'] };

export function makeTruck(logo = true, size: TruckSize = '2t'): Truck {
  const g = new THREE.Group();
  const ext = size === '4t' ? 1.8 : 0; // 荷台を うしろへ のばす
  const bw = size === '4t' ? 2.24 : 2.04;
  const bh = size === '4t' ? 2.45 : 2.1;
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
  mesh(new THREE.BoxGeometry(1.2, 0.3, 5.9 + ext), dark, 0, 0.62, 0.1 + ext / 2);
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
  const by = 0.95 + bh / 2;
  const box = mesh(new THREE.BoxGeometry(bw, bh, 4.4 + ext), white, 0, by, 0.92 + ext / 2);
  box.castShadow = true;
  if (logo) {
    const lt = truckLogoTex();
    lt.anisotropy = 8;
    const lm = std({ map: lt, roughness: 0.35, metalness: 0.2 });
    for (const sx of [-1, 1]) {
      const p = mesh(new THREE.PlaneGeometry(4.3 + ext * 0.6, 1.6 + ext * 0.15), lm, sx * (bw / 2 + 0.005), by, 0.92 + ext / 2, false);
      p.rotation.y = sx * Math.PI / 2;
      if (sx < 0) p.scale.x = 1;
    }
  }
  // うしろの とびら
  const rz = 3.125 + ext;
  const doors = mesh(new THREE.PlaneGeometry(bw - 0.06, bh - 0.1), std({ color: '#e4e6e3', metalness: 0.4, roughness: 0.4 }), 0, by, rz, false);
  void doors;
  mesh(new THREE.BoxGeometry(0.03, bh - 0.1, 0.02), dark, 0, by, rz + 0.005, false);
  for (const sx of [-0.5, 0.5]) mesh(new THREE.BoxGeometry(0.04, bh - 0.3, 0.05), chrome, sx, by, rz + 0.015, false);
  const brakeMat = std({ color: '#6e120d', emissive: '#ff2a1a', emissiveIntensity: 0.2 });
  const reverseMat = std({ color: '#d6d6d6', emissive: '#ffffff', emissiveIntensity: 0 });
  for (const sx of [-1, 1]) {
    mesh(new THREE.BoxGeometry(0.3, 0.22, 0.05), brakeMat, sx * 0.8, 0.82, 3.13 + ext, false);
    mesh(new THREE.BoxGeometry(0.14, 0.12, 0.05), reverseMat, sx * 0.5, 0.82, 3.13 + ext, false);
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
      rw.position.set(sx * (0.7 + dx), 0.42, 1.3 + (size === '4t' ? 1.2 : 0));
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
  // よこの ドアと 窓わく（首を ふって よこを 見た ときに 見える）
  const doorMat = std({ color: '#3a3e46', roughness: 0.8 });
  const trimMat = std({ color: '#26282d', roughness: 0.7 });
  for (const sx of [-1, 1]) {
    const x = sx * 0.9;
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.8, 1.55), doorMat);
    door.position.set(x, 1.33, -2.3);
    const sill = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.07, 1.55), trimMat);
    sill.position.set(x - sx * 0.02, 1.75, -2.3);
    const top = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.1, 1.55), trimMat);
    top.position.set(x, 2.33, -2.3);
    const bp = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.62, 0.12), trimMat);
    bp.position.set(x, 2.04, -1.58);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.06, 0.5), trimMat);
    arm.position.set(x - sx * 0.07, 1.55, -2.15);
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.16), std({ color: '#9aa0a6', metalness: 0.8, roughness: 0.3 }));
    handle.position.set(x - sx * 0.05, 1.62, -2.55);
    cockpit.add(door, sill, top, bp, arm, handle);
  }
  // うしろの かべ（運転席の うしろ）
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.05, 0.05), doorMat);
  backWall.position.set(0, 1.45, -1.42);
  cockpit.add(backWall);
  cockpit.traverse((o) => ((o as THREE.Mesh).castShadow = false));
  g.add(cockpit);
  // ヘッドライト（夜）
  const headLight = new THREE.SpotLight('#fff1d6', 0, 80, 0.42, 0.6, 1.4);
  headLight.position.set(0, 1.1, -3.2);
  headLight.target.position.set(0, 0, -30);
  g.add(headLight, headLight.target);
  // まんなかが 原点に なるように ずらす
  const shift = -ext / 2;
  for (const ch of g.children) ch.position.z += shift;
  const eye = new THREE.Vector3(0.45, 2.06, -2.42 + shift);
  mirrorL.z += shift;
  mirrorR.z += shift;
  return {
    group: g, cockpit, wheel, frontWheels, headLight, brakeMat, reverseMat, blinkMats: { L: blinkL, R: blinkR },
    eye, mirrorL, mirrorR, rear: new THREE.Vector3(0, 0.95 + bh + 0.0, 3.15 + ext + shift),
  };
}

