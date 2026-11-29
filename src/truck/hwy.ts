// 外環道（高架の 高速道路）・越谷IC の ランプ・料金所・川・いなかの 景色
import * as THREE from 'three';
import { Batch, inst, M, Path, ribbon, std, wallRibbon } from './geom';
import { canvasTex, signTex } from './tex';

export const HY = 10; // 高架の 高さ
export const HW_HALF = 8.6; // かた がわ 2車線＋路肩
export const LANE_V = [2.6, 6.1]; // 走る 車線（まん中から）
const RAMP_HW = 3.7;

export interface Strip {
  path: Path;
  hw: number;
  y: (s: number) => number;
}
export interface Toll {
  x: number;
  z: number;
  fx: number;
  fz: number;
  bar: THREE.Object3D;
  open: number;
  name: string;
  exit: boolean;
}
export interface HwyNodeRef {
  x: number;
  z: number;
  id: number;
}
export interface HwyCtx {
  scene: THREE.Scene;
  batch: Batch;
  glow: (m: THREE.MeshStandardMaterial, on: number) => THREE.MeshStandardMaterial;
  roadMat: THREE.Material;
  concrete: THREE.Material;
  steel: THREE.Material;
  addNode: (x: number, z: number, y: number) => HwyNodeRef;
  addEdge: (a: HwyNodeRef, b: HwyNodeRef, kind: 'hwy' | 'ramp', pts: [number, number][], name: string) => void;
  onGround: (x: number, z: number) => boolean;
  strips: Strip[];
  tolls: Toll[];
  lampPos: THREE.Vector3[];
  areas: { r: [number, number, number, number]; color: string; label?: string }[];
  reserved: [number, number, number, number][];
  tree: (x: number, z: number, s?: number, dark?: boolean) => void;
  house: (x0: number, z0: number, x1: number, z1: number) => void;
  r: () => number;
}
export interface Hwy {
  path: Path;
  y: (s: number) => number;
  len: number;
  ic: { sE1: number; sE2: number };
}

export function buildHighway(ctx: HwyCtx, T0: HwyNodeRef, C0: HwyNodeRef, K: { K1: HwyNodeRef; K2: HwyNodeRef; K3: HwyNodeRef; K4: HwyNodeRef }): Hwy {
  const { scene, batch } = ctx;
  // ---------------- まん中の 線 ----------------
  const raw: [number, number][] = [[T0.x, T0.z], [T0.x, 940]];
  for (let i = 1; i <= 16; i++) {
    const t = Math.PI + (Math.PI / 2) * (i / 16);
    raw.push([-1040 + 300 * Math.cos(t), 940 + 300 * Math.sin(t)]);
  }
  raw.push([C0.x, C0.z]);
  const P = Path.resample(raw, 20);
  const L = P.len;
  const y = (s: number) => (s < 40 ? 0 : s < 340 ? ((s - 40) / 300) * HY : s > L - 40 ? 0 : s > L - 340 ? ((L - 40 - s) / 300) * HY : HY);
  ctx.strips.push({ path: P, hw: HW_HALF, y });
  const sOf = (x: number, z: number) => P.nearest(x, z).s;
  const sE1 = sOf(-420, 640);
  const sE2 = sOf(420, 640);

  // ---------------- 道の あみめ（一方通行） ----------------
  const lanePts = (s0: number, s1: number, v: number): [number, number][] => {
    const out: [number, number][] = [];
    const n = Math.max(1, Math.ceil(Math.abs(s1 - s0) / 40));
    for (let i = 0; i <= n; i++) out.push(P.off(s0 + ((s1 - s0) * i) / n, v));
    return out;
  };
  const at = (s: number, v: number) => {
    const [x, z] = P.off(s, v);
    return ctx.addNode(x, z, HY);
  };
  const E1 = at(sE1, 4.4);
  const E2 = at(sE2, 4.4);
  const W1 = at(sE2, -4.4);
  const W2 = at(sE1, -4.4);
  ctx.addEdge(T0, E1, 'hwy', [[T0.x, T0.z], ...lanePts(0, sE1, 4.4).slice(1)], '外環道');
  ctx.addEdge(E1, E2, 'hwy', lanePts(sE1, sE2, 4.4), '外環道');
  ctx.addEdge(E2, C0, 'hwy', [...lanePts(sE2, L, 4.4).slice(0, -1), [C0.x, C0.z]], '外環道');
  ctx.addEdge(C0, W1, 'hwy', [[C0.x, C0.z], ...lanePts(L, sE2, -4.4).slice(1)], '外環道');
  ctx.addEdge(W1, W2, 'hwy', lanePts(sE2, sE1, -4.4), '外環道');
  ctx.addEdge(W2, T0, 'hwy', [...lanePts(sE1, 0, -4.4).slice(0, -1), [T0.x, T0.z]], '外環道');

  // ---------------- ランプ（越谷IC） ----------------
  const rv = HW_HALF + RAMP_HW - 0.6;
  const rampY = (len: number, exit: boolean) => (s: number) => {
    if (exit) return s < 60 ? HY : s > len - 40 ? 0 : HY * (1 - (s - 60) / (len - 100));
    return s < 40 ? 0 : s > len - 60 ? HY : HY * ((s - 40) / (len - 100));
  };
  const ramps: { path: Path; exit: boolean; name: string }[] = [];
  const ramp = (a: HwyNodeRef, b: HwyNodeRef, pts: [number, number][], exit: boolean, name: string) => {
    const path = Path.resample(pts, 6);
    ctx.strips.push({ path, hw: RAMP_HW, y: rampY(path.len, exit) });
    ctx.addEdge(a, b, 'ramp', path.pts.filter((_, i) => i % 4 === 0 || i === path.pts.length - 1), name);
    ramps.push({ path, exit, name });
  };
  const zE = 640 - rv;
  const zW = 640 + rv;
  ramp(E1, K.K1, [[-420, zE], [-360, zE], [-230, 618], [-165, 603], [-135, 600], [K.K1.x, K.K1.z]], true, '越谷IC でぐち');
  ramp(K.K2, E2, [[K.K2.x, K.K2.z], [135, 600], [165, 603], [230, 618], [360, zE], [420, zE]], false, '越谷IC いりぐち');
  ramp(W1, K.K3, [[420, zW], [360, zW], [230, 662], [165, 677], [135, 680], [K.K3.x, K.K3.z]], true, '越谷IC でぐち');
  ramp(K.K4, W2, [[K.K4.x, K.K4.z], [-135, 680], [-165, 677], [-230, 662], [-360, zW], [-420, zW]], false, '越谷IC いりぐち');
  ctx.reserved.push([-440, 590, 440, 690]);

  // ---------------- 見た目：高架 ----------------
  const hroad = ctx.roadMat;
  batch.add('road', hroad, ribbon(P, 0, L, 10, -HW_HALF, HW_HALF, y, 9, 0.02), false);
  const conc = ctx.concrete;
  // かべ（ランプの ところは あける）
  const openings: Record<string, [number, number][]> = { '1': [[sE1 - 2, sE1 + 62], [sE2 - 62, sE2 + 2]], '-1': [[sE2 - 62, sE2 + 2], [sE1 - 2, sE1 + 62]] };
  for (const side of [1, -1]) {
    let s0 = 30;
    const cuts = [...openings[String(side)]].sort((p, q) => p[0] - q[0]);
    const spans: [number, number][] = [];
    for (const [a, b] of cuts) {
      spans.push([s0, a]);
      s0 = b;
    }
    spans.push([s0, L - 30]);
    for (const [a, b] of spans) {
      if (b - a < 4) continue;
      batch.add('conc', conc, wallRibbon(P, a, b, 20, side * (HW_HALF + 0.15), 1.0, y, 0, 0.3));
      batch.add('conc', conc, wallRibbon(P, Math.max(a, 40), Math.min(b, L - 40), 20, side * (HW_HALF + 0.15), 1.5, y, -1.5, 0.3));
    }
  }
  batch.add('conc', conc, wallRibbon(P, 30, L - 30, 20, 0, 0.85, y, 0, 0.6));
  // 防音かべ（越谷の まわり）
  const glass = std({ color: '#b9d3e2', transparent: true, opacity: 0.42, roughness: 0.1, metalness: 0.1, depthWrite: false });
  for (const side of [1, -1])
    for (const [a, b] of [[sOf(-1000, 640), sE1 - 4], [sE2 + 4, sOf(1100, 640)]] as [number, number][]) {
      const m = new THREE.Mesh(wallRibbon(P, a, b, 20, side * (HW_HALF + 0.15), 2.4, y, 1.0, 0.08), glass);
      scene.add(m);
    }
  // 白線
  const lineMat = std({ color: '#ecece6', roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -2 });
  for (const v of [-7.95, -0.8, 0.8, 7.95]) batch.add('hline', lineMat, ribbon(P, 40, L - 40, 20, v - 0.08, v + 0.08, y, 9, 0.05), false);
  for (let s = 50; s < L - 50; s += 20)
    for (const v of [-4.35, 4.35]) batch.add('hline', lineMat, ribbon(P, s, s + 8, 8, v - 0.07, v + 0.07, y, 9, 0.05), false);
  // 橋げた
  const pier: THREE.Matrix4[] = [];
  const cap: THREE.Matrix4[] = [];
  for (let s = 60; s < L - 60; s += 40) {
    const h = y(s);
    if (h < 4) continue;
    const a = P.at(s);
    if (ctx.onGround(a.x, a.z) || ctx.onGround(a.x + a.dz * 2, a.z - a.dx * 2) || ctx.onGround(a.x - a.dz * 2, a.z + a.dx * 2)) continue;
    const ry = Math.atan2(a.dx, a.dz);
    pier.push(M(a.x, (h - 1.4) / 2, a.z, ry, 1, h - 1.4, 1));
    cap.push(M(a.x, h - 1.9, a.z, ry, 1, 1, 1));
  }
  inst(scene, new THREE.BoxGeometry(3.2, 1, 2.4), conc, pier);
  inst(scene, new THREE.BoxGeometry(17.6, 1.1, 2.6), conc, cap);
  // 照明
  const poles: THREE.Matrix4[] = [];
  const heads: THREE.Matrix4[] = [];
  for (let s = 80; s < L - 80; s += 60) {
    const a = P.at(s);
    const h = y(s);
    const ry = Math.atan2(a.dx, a.dz);
    poles.push(M(a.x, h + 5, a.z, ry));
    for (const v of [-2.2, 2.2]) {
      const [x, z] = P.off(s, v);
      heads.push(M(x, h + 9.6, z, ry));
      if (Math.abs(a.x) < 1200 && Math.abs(a.z - 640) < 300) ctx.lampPos.push(new THREE.Vector3(x, h + 9.3, z));
    }
  }
  inst(scene, new THREE.CylinderGeometry(0.12, 0.16, 10, 8), ctx.steel, poles);
  inst(scene, new THREE.BoxGeometry(4.6, 0.1, 0.1).translate(0, 0.2, 0).rotateY(Math.PI / 2), ctx.steel, poles.map((m) => m.clone().multiply(new THREE.Matrix4().makeTranslation(0, 4.6, 0))), false);
  const headMat = ctx.glow(std({ color: '#d7d9dc', emissive: '#ffe2b0', emissiveIntensity: 0, roughness: 0.4 }), 3);
  inst(scene, new THREE.BoxGeometry(0.4, 0.16, 0.8), headMat, heads, false);

  // ---------------- 見た目：ランプと 料金所 ----------------
  for (const rp of ramps) {
    const ry = rampY(rp.path.len, rp.exit);
    const Lr = rp.path.len;
    batch.add('road', hroad, ribbon(rp.path, 0, Lr, 4, -RAMP_HW, RAMP_HW, ry, 9, 0.03), false);
    const par = rp.exit ? [70, Lr] : [0, Lr - 70];
    batch.add('conc', conc, wallRibbon(rp.path, 0, Lr, 6, RAMP_HW + 0.15, 1.0, ry, 0, 0.3));
    batch.add('conc', conc, wallRibbon(rp.path, par[0], par[1], 6, -RAMP_HW - 0.15, 1.0, ry, 0, 0.3));
    for (const v of [-RAMP_HW + 0.3, RAMP_HW - 0.3]) batch.add('hline', lineMat, ribbon(rp.path, 0, Lr, 6, v - 0.08, v + 0.08, ry, 9, 0.05), false);
    const rpier: THREE.Matrix4[] = [];
    for (let s = 10; s < Lr; s += 22) {
      const h = ry(s);
      if (h < 3) continue;
      const a = rp.path.at(s);
      rpier.push(M(a.x, (h - 0.6) / 2, a.z, Math.atan2(a.dx, a.dz), 1, h - 0.6, 1));
    }
    inst(scene, new THREE.BoxGeometry(2, 1, 1.6), conc, rpier);
    // 料金所（ETC）
    const ts = rp.exit ? Lr - 24 : 24;
    const a = rp.path.at(ts);
    const g = new THREE.Group();
    g.position.set(a.x, ry(ts), a.z);
    g.rotation.y = Math.atan2(a.dx, a.dz);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(11, 0.6, 7), std({ color: '#e9ecef', roughness: 0.5 }));
    roof.position.y = 5.4;
    roof.castShadow = true;
    const etcT = signTex(512, 128, '#6f2dbd', '#fff', [{ t: 'ETC 専用', size: 70, y: 66 }]);
    const etc = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 1.05), ctx.glow(std({ map: etcT, emissiveMap: etcT, emissive: '#fff', emissiveIntensity: 0, roughness: 0.5 }), 1));
    etc.position.set(0, 5.4, -3.55);
    etc.rotation.y = Math.PI;
    const nameT = signTex(512, 128, '#1b7f3a', '#fff', [{ t: '越谷 料金所', size: 64, y: 66 }]);
    const nm = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 1.05), std({ map: nameT, roughness: 0.5 }));
    nm.position.set(0, 5.4, 3.55);
    g.add(roof, etc, nm);
    for (const sx of [-1, 1]) {
      const isl = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.1, 6), std({ color: '#f0c419', roughness: 0.6 }));
      isl.position.set(sx * (RAMP_HW + 0.7), 0.55, 0);
      const booth = new THREE.Mesh(new THREE.BoxGeometry(1.1, 2.4, 2.2), std({ color: '#dfe3e6', roughness: 0.4 }));
      booth.position.set(sx * (RAMP_HW + 0.7), 2.3, 0.8);
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.5, 5, 0.5), ctx.steel);
      post.position.set(sx * (RAMP_HW + 0.7), 2.5, -2.4);
      for (const m of [isl, booth, post]) {
        m.castShadow = true;
        g.add(m);
      }
    }
    // ゲートの バー（右がわの 島から のびる）
    const pivot = new THREE.Group();
    pivot.position.set(RAMP_HW + 0.2, 1.05, -1.6);
    const bar = new THREE.Mesh(new THREE.BoxGeometry(RAMP_HW * 2, 0.12, 0.12), std({ color: '#fff', roughness: 0.5 }));
    bar.position.x = -RAMP_HW;
    const stripe = canvasTex(64, 8, (c) => {
      for (let i = 0; i < 8; i++) {
        c.fillStyle = i % 2 ? '#d6331f' : '#ffffff';
        c.fillRect(i * 8, 0, 8, 8);
      }
    });
    (bar.material as THREE.MeshStandardMaterial).map = stripe;
    pivot.add(bar);
    g.add(pivot);
    scene.add(g);
    ctx.tolls.push({ x: a.x, z: a.z, fx: a.dx * (rp.exit ? 1 : 1), fz: a.dz, bar: pivot, open: 0, name: rp.name, exit: rp.exit });
  }

  // ---------------- 高速の おわりの 料金所（東京・千葉） ----------------
  const endToll = (s: number, name: string) => {
    const a = P.at(s);
    const g = new THREE.Group();
    g.position.set(a.x, 0, a.z);
    g.rotation.y = Math.atan2(a.dx, a.dz);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(HW_HALF * 2 + 6, 0.7, 8), std({ color: '#e9ecef', roughness: 0.5 }));
    roof.position.y = 5.6;
    roof.castShadow = true;
    g.add(roof);
    const nameT = signTex(1024, 128, '#1b7f3a', '#fff', [{ t: name, size: 80, y: 66 }]);
    for (const zz of [-4.05, 4.05]) {
      const nm = new THREE.Mesh(new THREE.PlaneGeometry(12, 1.5), ctx.glow(std({ map: nameT, emissiveMap: nameT, emissive: '#fff', emissiveIntensity: 0, roughness: 0.5 }), 0.8));
      nm.position.set(0, 5.6, zz);
      if (zz < 0) nm.rotation.y = Math.PI;
      g.add(nm);
    }
    for (const v of [-HW_HALF - 1.2, -0.0, HW_HALF + 1.2]) {
      const isl = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.1, 7), std({ color: '#f0c419', roughness: 0.6 }));
      isl.position.set(v, 0.55, 0);
      const booth = new THREE.Mesh(new THREE.BoxGeometry(1.2, 2.4, 2.4), std({ color: '#dfe3e6', roughness: 0.4 }));
      booth.position.set(v, 2.3, 0.6);
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.5, 5.3, 0.5), ctx.steel);
      post.position.set(v, 2.65, -3);
      g.add(isl, booth, post);
    }
    scene.add(g);
    // ゲートの バー（それぞれの 向き）
    for (const side of [1, -1]) {
      const pivot = new THREE.Group();
      const [px, pz] = P.off(s, side * HW_HALF);
      pivot.position.set(px, 1.05, pz);
      pivot.rotation.y = Math.atan2(a.dx, a.dz) + (side > 0 ? 0 : Math.PI);
      const bar = new THREE.Mesh(new THREE.BoxGeometry(HW_HALF - 0.4, 0.12, 0.12), std({ color: '#ffffff', roughness: 0.5 }));
      bar.position.x = -(HW_HALF - 0.4) / 2;
      pivot.add(bar);
      scene.add(pivot);
      const [tx, tz] = P.off(s, side * 4.4);
      ctx.tolls.push({ x: tx, z: tz, fx: a.dx * side, fz: a.dz * side, bar: pivot, open: 0, name, exit: false });
    }
  };
  endToll(24, '東京 料金所');
  endToll(L - 24, '千葉 料金所');

  // ---------------- 標識（緑の 案内） ----------------
  const gantry = (s: number, side: 1 | -1, lines: string[]) => {
    const a = P.at(s);
    const h = y(s);
    const t = signTex(1024, 384, '#1b7f3a', '#fff', lines.map((l, i) => ({ t: l, size: i === 0 ? 120 : 84, y: lines.length === 1 ? 192 : 110 + i * 150 })), '#fff');
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(7, 2.6), ctx.glow(std({ map: t, emissiveMap: t, emissive: '#fff', emissiveIntensity: 0, roughness: 0.5 }), 0.4));
    const [px, pz] = P.off(s, side * 4.4);
    panel.position.set(px, h + 7.2, pz);
    // 走って くる 車の ほうを 向く
    const fx = side > 0 ? -a.dx : a.dx;
    const fz = side > 0 ? -a.dz : a.dz;
    panel.rotation.y = Math.atan2(fx, fz);
    scene.add(panel);
    const [qx, qz] = P.off(s, side * (HW_HALF + 0.6));
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.45, 9, 0.45), ctx.steel);
    post.position.set(qx, h + 4.5, qz);
    const [mx, mz] = P.off(s, side * 4.6);
    const beam = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, 9), ctx.steel);
    beam.position.set((qx + mx) / 2, h + 8.7, (qz + mz) / 2);
    beam.rotation.y = Math.atan2(a.dx, a.dz) + Math.PI / 2;
    scene.add(post, beam);
  };
  gantry(sE1 - 700, 1, ['越谷 IC', 'でぐち 700m ↖']);
  gantry(sE1 - 10, 1, ['越谷', 'でぐち ↖']);
  gantry(sE2 + 400, 1, ['千葉', 'この さき 3km']);
  gantry(L - 900, 1, ['千葉', 'もうすぐ 高速の おわり']);
  gantry(sE2 + 700, -1, ['越谷 IC', 'でぐち 700m ↖']);
  gantry(sE2 + 10, -1, ['越谷', 'でぐち ↖']);
  gantry(sE1 - 400, -1, ['東京', 'この さき 3km']);
  gantry(900, -1, ['東京', 'もうすぐ 高速の おわり']);
  {
    const t = canvasTex(128, 128, (g) => {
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
      g.font = '800 58px "Hiragino Sans","BIZ UDPGothic","Meiryo",sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText('80', 64, 68);
    });
    const sm = std({ map: t, roughness: 0.5 });
    for (const [s, side] of [[600, 1], [sE2 + 200, 1], [L - 1500, -1], [sE1 - 200, -1]] as [number, 1 | -1][]) {
      const a = P.at(s);
      const [x, z] = P.off(s, side * (HW_HALF - 0.3));
      const c = new THREE.Mesh(new THREE.CircleGeometry(0.6, 28), sm);
      c.position.set(x, y(s) + 3, z);
      c.rotation.y = Math.atan2(side > 0 ? -a.dx : a.dx, side > 0 ? -a.dz : a.dz);
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 3, 8), ctx.steel);
      p.position.set(x, y(s) + 1.5, z);
      scene.add(c, p);
    }
  }

  // ---------------- 川（荒川・江戸川） ----------------
  const water = std({ color: '#3a6f86', roughness: 0.1, metalness: 0.2 });
  const river = (x0: number, z0: number, x1: number, z1: number, label: string) => {
    const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0).rotateX(-Math.PI / 2).translate((x0 + x1) / 2, -0.25, (z0 + z1) / 2);
    const m = new THREE.Mesh(g, water);
    m.receiveShadow = true;
    scene.add(m);
    ctx.areas.push({ r: [x0, z0, x1, z1], color: '#8cc6ef', label });
    ctx.reserved.push([x0 - 20, z0 - 20, x1 + 20, z1 + 20]);
  };
  river(-1900, 1700, 400, 1790, '荒川');
  river(2150, 150, 2240, 1150, '江戸川');

  // ---------------- いなかの 景色（道の まわり） ----------------
  const free = (x: number, z: number) => !ctx.reserved.some((q) => x > q[0] && x < q[2] && z > q[1] && z < q[3]) && !ctx.onGround(x, z);
  for (let s = 400; s < L - 400; s += 45)
    for (const side of [1, -1]) {
      const d = 30 + ctx.r() * 110;
      const [x, z] = P.off(s, side * d);
      if (!free(x, z) || P.nearest(x, z).d < 22) continue;
      const k = ctx.r();
      if (k < 0.45) for (let i = 0; i < 4; i++) ctx.tree(x + (ctx.r() - 0.5) * 14, z + (ctx.r() - 0.5) * 14, 0.9 + ctx.r() * 0.5);
      else if (k < 0.75 && free(x + 7, z + 7) && free(x - 7, z - 7)) ctx.house(x - 7, z - 7, x + 7, z + 7);
    }
  return { path: P, y, len: L, ic: { sE1, sE2 } };
}
