// 越谷の 街（道の あみめ・建物・駅・神社・レイクタウン・こしがや運送 センター）
import * as THREE from 'three';
import grassUrl from '../shinkansen/assets/grass.jpg';
import { Batch, boxParts, flatRect, gableGeo, inst, M, std } from './geom';
import { asphaltTex, canvasTex, concreteTex, corrugatedTex, darumaFaceTex, facadeTex, guideSignTex, paverTex, rng, roofTileTex, shutterTex, signTex, speedSignTex, type Facade } from './tex';

export type Rect = [number, number, number, number]; // x0, z0, x1, z1
export type Axis = 'x' | 'z';
export type Light = 'g' | 'y' | 'r';

export interface RNode {
  id: number;
  x: number;
  z: number;
  edges: number[];
  hx: number; // 交差点の 箱の はんぶん（x の 向き）
  hz: number;
  sig: boolean;
  stop: boolean; // 「止まれ」（たての 道から 来る ほう）
  off: number; // 信号の ずれ
}
export interface REdge {
  id: number;
  a: number;
  b: number;
  axis: Axis; // 道が のびる 向き
  major: boolean;
  hw: number; // 車道の はば の はんぶん
  lanes: number; // かた がわの 車線
  side: number; // 歩道
  len: number;
  name: string;
}
export interface Spot {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
  cx: number;
  cz: number;
  back: [number, number]; // うしろを むける 向き（建物の ほう）
}
export interface Place {
  id: string;
  name: string; // ナビに 出る 名前
  kana: string; // ひらがな
  color: string;
  spot: Spot;
  edge: number; // 入口の ある 道
  entry: [number, number]; // 道の 上の 入口
  dock?: boolean;
}

export const LANE = 3.25;
const XS = [-600, -420, -240, 0, 200, 380, 560];
const ZS = [440, 260, 80, -120, -300, -480, -660];
const XMAJ = new Set([0, 560]);
const ZMAJ = new Set([-120]);
export const RAIL_X = -120;
const MAJOR = { hw: 6.5, lanes: 2, side: 3 };
const MINOR = { hw: 3.5, lanes: 1, side: 2 };
const ROAD_NAMES: Record<string, string> = { 'x0': '日光街道', 'x560': 'レイクタウン通り', 'z-120': '越谷県道' };

export interface World {
  nodes: RNode[];
  edges: REdge[];
  places: Place[];
  depot: Place[]; // ドック
  start: { x: number; z: number; yaw: number };
  drivable(x: number, z: number): boolean;
  light(node: RNode, axis: Axis): Light;
  stopOffset(node: RNode, axis: Axis): number; // 交差点の まん中から 止まれの 線まで
  update(t: number): void;
  setNight(k: number): void;
  lampPos: THREE.Vector3[];
  bounds: Rect;
  blocks: { r: Rect; kind: string }[];
  rail: Rect;
  lake: Rect;
  train: THREE.Group;
  areas: { r: Rect; color: string; label?: string }[];
}

const texLoader = new THREE.TextureLoader();

export function buildWorld(scene: THREE.Scene, aniso: number): World {
  const r = rng(20261129);
  const batch = new Batch();
  const night: { m: THREE.MeshStandardMaterial; on: number }[] = [];
  const glow = <T extends THREE.MeshStandardMaterial>(m: T, on: number) => (night.push({ m, on }), m);

  // ---------------- 道の あみめ ----------------
  const nodes: RNode[] = [];
  const nodeAt = new Map<string, RNode>();
  const removed = new Set(['380,-120|380,-300', '380,-300|380,-480', '380,-300|560,-300']);
  for (const z of ZS)
    for (const x of XS) {
      if (x === 380 && z === -300) continue;
      const n: RNode = { id: nodes.length, x, z, edges: [], hx: 0, hz: 0, sig: false, stop: false, off: r() * 40 };
      nodes.push(n);
      nodeAt.set(`${x},${z}`, n);
    }
  const edges: REdge[] = [];
  const addEdge = (a: RNode, b: RNode, axis: Axis) => {
    const key = `${a.x},${a.z}|${b.x},${b.z}`;
    if (removed.has(key)) return;
    const major = axis === 'z' ? XMAJ.has(a.x) : ZMAJ.has(a.z);
    const spec = major ? MAJOR : MINOR;
    const e: REdge = { id: edges.length, a: a.id, b: b.id, axis, major, ...spec, len: Math.hypot(b.x - a.x, b.z - a.z), name: (axis === 'z' ? ROAD_NAMES[`x${a.x}`] : ROAD_NAMES[`z${a.z}`]) ?? '' };
    edges.push(e);
    a.edges.push(e.id);
    b.edges.push(e.id);
  };
  for (const x of XS)
    for (let j = 0; j < ZS.length - 1; j++) {
      const a = nodeAt.get(`${x},${ZS[j]}`);
      const b = nodeAt.get(`${x},${ZS[j + 1]}`);
      if (a && b) addEdge(a, b, 'z');
    }
  for (const z of ZS)
    for (let i = 0; i < XS.length - 1; i++) {
      const a = nodeAt.get(`${XS[i]},${z}`);
      const b = nodeAt.get(`${XS[i + 1]},${z}`);
      if (a && b) addEdge(a, b, 'x');
    }
  for (const n of nodes) {
    const es = n.edges.map((id) => edges[id]);
    n.hx = Math.max(0, ...es.filter((e) => e.axis === 'z').map((e) => e.hw)) || Math.max(...es.map((e) => e.hw));
    n.hz = Math.max(0, ...es.filter((e) => e.axis === 'x').map((e) => e.hw)) || Math.max(...es.map((e) => e.hw));
    n.sig = es.some((e) => e.major) && es.length >= 3;
    n.stop = !n.sig && es.length >= 3;
  }
  const other = (e: REdge, id: number) => nodes[e.a === id ? e.b : e.a];

  // ---------------- 走れる ところ ----------------
  const rects: Rect[] = [];
  const addDrive = (x0: number, z0: number, x1: number, z1: number) => rects.push([Math.min(x0, x1), Math.min(z0, z1), Math.max(x0, x1), Math.max(z0, z1)]);
  const roadRect = (e: REdge): Rect => {
    const A = nodes[e.a];
    const B = nodes[e.b];
    if (e.axis === 'z') {
      const zs = [A.z, B.z].sort((p, q) => p - q);
      const lo = zs[0] === A.z ? A : B;
      const hi = lo === A ? B : A;
      return [A.x - e.hw, zs[0] + lo.hz, A.x + e.hw, zs[1] - hi.hz];
    }
    const xs = [A.x, B.x].sort((p, q) => p - q);
    const lo = xs[0] === A.x ? A : B;
    const hi = lo === A ? B : A;
    return [xs[0] + lo.hx, A.z - e.hw, xs[1] - hi.hx, A.z + e.hw];
  };
  for (const e of edges) addDrive(...roadRect(e));
  for (const n of nodes) addDrive(n.x - n.hx, n.z - n.hz, n.x + n.hx, n.z + n.hz);

  // ---------------- 素材 ----------------
  const asph = asphaltTex();
  asph.anisotropy = aniso;
  const roadMat = std({ map: asph, roughness: 0.92, color: '#b9b9b9' });
  const pav = paverTex();
  pav.anisotropy = aniso;
  const walkMat = std({ map: pav, roughness: 0.9 });
  const curbMat = std({ color: '#9d9a93', roughness: 0.8 });
  const lotTex = concreteTex();
  const lotMat = std({ map: lotTex, color: '#9a978f', roughness: 0.95 });
  const concrete = std({ map: concreteTex(), color: '#bdbab3', roughness: 0.85 });
  const steel = std({ color: '#8f9398', roughness: 0.45, metalness: 0.7 });
  const roofFlat = std({ color: '#8f8d88', roughness: 0.95 });
  const grassMat = (() => {
    const t = texLoader.load(grassUrl);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = aniso;
    return std({ map: t, color: '#9dbb78', roughness: 1 });
  })();

  // 地面
  const ground = new THREE.Mesh(flatRect(-2000, -2000, 2000, 2000, -0.35, 12), grassMat);
  ground.receiveShadow = true;
  scene.add(ground);
  const bounds: Rect = [XS[0] - 40, ZS[ZS.length - 1] - 40, XS[XS.length - 1] + 40, ZS[0] + 40];
  batch.add('lot', lotMat, flatRect(bounds[0], bounds[1], bounds[2], bounds[3], -0.12, 6), false);

  // 道路の 面と 歩道
  for (const e of edges) {
    const [x0, z0, x1, z1] = roadRect(e);
    batch.add('road', roadMat, flatRect(x0, z0, x1, z1, 0.01, 9), false);
    for (const s of [-1, 1]) {
      const w = e.side;
      const p = e.axis === 'z'
        ? boxParts(e.hw * s + (s > 0 ? w / 2 : -w / 2) + nodes[e.a].x, 0, (z0 + z1) / 2, w, 0.16, z1 - z0, 3, 3)
        : boxParts((x0 + x1) / 2, 0, nodes[e.a].z + e.hw * s + (s > 0 ? w / 2 : -w / 2), x1 - x0, 0.16, w, 3, 3);
      batch.add('walk', walkMat, p.top, false);
      batch.add('curb', curbMat, p.side, false);
    }
  }
  for (const n of nodes) {
    batch.add('road', roadMat, flatRect(n.x - n.hx, n.z - n.hz, n.x + n.hx, n.z + n.hz, 0.012, 9), false);
    // 角の 歩道
    const sw = Math.max(...n.edges.map((id) => edges[id].side));
    for (const sx of [-1, 1])
      for (const sz of [-1, 1]) {
        const cx = n.x + sx * (n.hx + sw / 2);
        const cz = n.z + sz * (n.hz + sw / 2);
        const p = boxParts(cx, 0, cz, sw, 0.16, sw, 3, 3);
        batch.add('walk', walkMat, p.top, false);
      }
  }

  // ---------------- 白線・横断歩道・止まれ ----------------
  const white: THREE.Matrix4[] = [];
  const yellow: THREE.Matrix4[] = [];
  const line = (arr: THREE.Matrix4[], x0: number, z0: number, x1: number, z1: number) =>
    arr.push(new THREE.Matrix4().compose(new THREE.Vector3((x0 + x1) / 2, 0.045, (z0 + z1) / 2), new THREE.Quaternion(), new THREE.Vector3(Math.abs(x1 - x0), 1, Math.abs(z1 - z0))));
  // 道の 向きで 線を ひく（u = 道に そって、v = 道の よこ）
  const lineUV = (arr: THREE.Matrix4[], e: REdge, u0: number, u1: number, v0: number, v1: number) => {
    const A = nodes[e.a];
    if (e.axis === 'z') line(arr, A.x + v0, u0, A.x + v1, u1);
    else line(arr, u0, A.z + v0, u1, A.z + v1);
  };
  const stopTexts: THREE.Matrix4[] = [];
  const stopOffset = (n: RNode, axis: Axis) => (axis === 'z' ? n.hz : n.hx) + (n.sig ? 5.5 : 1.2);
  for (const e of edges) {
    const A = nodes[e.a];
    const B = nodes[e.b];
    const ca = e.axis === 'z' ? A.z : A.x;
    const cb = e.axis === 'z' ? B.z : B.x;
    const lo = Math.min(ca, cb);
    const hi = Math.max(ca, cb);
    const nLo = lo === ca ? A : B;
    const nHi = nLo === A ? B : A;
    const u0 = lo + stopOffset(nLo, e.axis);
    const u1 = hi - stopOffset(nHi, e.axis);
    // はしの 線
    lineUV(white, e, u0, u1, -e.hw + 0.2, -e.hw + 0.35);
    lineUV(white, e, u0, u1, e.hw - 0.35, e.hw - 0.2);
    if (e.major) {
      lineUV(yellow, e, u0, u1, -0.16, -0.04);
      lineUV(yellow, e, u0, u1, 0.04, 0.16);
      for (let u = u0 + 2; u < u1 - 6; u += 10) {
        lineUV(white, e, u, u + 5, -LANE - 0.07, -LANE + 0.07);
        lineUV(white, e, u, u + 5, LANE - 0.07, LANE + 0.07);
      }
    } else for (let u = u0 + 2; u < u1 - 4; u += 9) lineUV(white, e, u, u + 5, -0.06, 0.06);
    // 交差点の 手前： 横断歩道・止まれの 線
    for (const [n, dir] of [[nLo, 1], [nHi, -1]] as [RNode, number][]) {
      const c = e.axis === 'z' ? n.z : n.x;
      const half = e.axis === 'z' ? n.hz : n.hx;
      if (n.sig) {
        const cw0 = c + dir * (half + 0.5);
        const cw1 = c + dir * (half + 4.5);
        for (let v = -e.hw + 0.4; v < e.hw - 0.3; v += 0.9) lineUV(white, e, Math.min(cw0, cw1), Math.max(cw0, cw1), v, v + 0.45);
      }
      // 止まれの 線は 左がわ（日本は 左側通行）。この 道を n に むかって 走る 車の 左
      const travel = -dir; // n に むかう 向き（u が へる なら -1）
      const sl = c + dir * stopOffset(n, e.axis);
      const leftSign = e.axis === 'z' ? (travel < 0 ? -1 : 1) : travel > 0 ? -1 : 1;
      // z の 道で 北(-z)へ 進む 車の 左は -x。x の 道で 東(+x)へ 進む 車の 左は -z
      const v0 = leftSign < 0 ? -e.hw : 0;
      const v1 = leftSign < 0 ? 0 : e.hw;
      if (n.sig || (n.stop && e.axis === 'z')) lineUV(white, e, Math.min(sl, sl - dir * 0.45), Math.max(sl, sl - dir * 0.45), v0, v1);
      if (n.stop && e.axis === 'z') {
        const u = sl - dir * 3.2;
        const vx = (v0 + v1) / 2;
        const x = e.axis === 'z' ? nodes[e.a].x + vx : u;
        const z = e.axis === 'z' ? u : nodes[e.a].z + vx;
        stopTexts.push(M(x, 0.05, z, travel < 0 ? 0 : Math.PI));
      }
    }
  }
  const unit = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  inst(scene, unit, std({ color: '#ecece6', roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -2 }), white, false);
  inst(scene, unit, std({ color: '#e7b326', roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -2 }), yellow, false);
  {
    const t = canvasTex(512, 512, (g) => {
      g.clearRect(0, 0, 512, 512);
      g.fillStyle = '#eeeee8';
      g.font = '900 150px "Hiragino Sans","BIZ UDPGothic","Yu Gothic","Meiryo",sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.save();
      g.scale(1, 3);
      g.fillText('止まれ', 256, 86);
      g.restore();
    });
    const geo = new THREE.PlaneGeometry(3, 5.4).rotateX(-Math.PI / 2);
    inst(scene, geo, std({ map: t, transparent: true, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -2 }), stopTexts, false);
  }

  // ---------------- 区画（ブロック） ----------------
  const reserved: Rect[] = [];
  const areas: { r: Rect; color: string; label?: string }[] = [];
  const overlaps = (a: Rect, b: Rect) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
  const freeRect = (q: Rect) => !reserved.some((p) => overlaps(p, q));
  const blocks: { r: Rect; kind: string }[] = [];
  const xHW = (x: number) => (XMAJ.has(x) ? MAJOR.hw + MAJOR.side : MINOR.hw + MINOR.side);
  const zHW = (z: number) => (ZMAJ.has(z) ? MAJOR.hw + MAJOR.side : MINOR.hw + MINOR.side);
  const rail: Rect = [RAIL_X - 8, ZS[ZS.length - 1] - 80, RAIL_X + 8, ZS[0] + 80];
  const lake: Rect = [380 + 12, -660 + 12, 560 - 18, -480 - 12];
  reserved.push(rail);

  // ---------------- 建物の 材料 ----------------
  const fac = new Map<string, { f: Facade; mat: THREE.MeshStandardMaterial; tw: number; th: number }>();
  type Kind = 'office' | 'apart' | 'house' | 'shop' | 'mansion';
  const facade = (kind: Kind, wall: string) => {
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
  const roofTiles = ['#4a4f58', '#6b3b2e'].map((c, i) => std({ map: roofTileTex(c, i + 40), roughness: 0.8 }));
  const gableEnd = std({ color: '#e6e0d3', roughness: 0.9 });
  const houseWalls = ['#ece7dc', '#d9dde0', '#cdbfa8'];
  const apartWalls = ['#e9e5dc', '#c9bfb0', '#dfe3e6'];
  const officeWalls = ['#c9cdd2', '#d8d4cb'];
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
      g.font = '800 74px "Hiragino Sans","BIZ UDPGothic","Yu Gothic","Meiryo",sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(n, x + 256, y + 68);
    });
  });
  const signMat = glow(std({ map: atlas, emissiveMap: atlas, emissive: '#ffffff', emissiveIntensity: 0, roughness: 0.5 }), 0.9);
  type Face = 'x+' | 'x-' | 'z+' | 'z-';
  const faceRot = (f: Face) => (f === 'x+' ? Math.PI / 2 : f === 'x-' ? -Math.PI / 2 : f === 'z+' ? 0 : Math.PI);
  const shopSign = (i: number, cx: number, y: number, cz: number, w: number, face: Face) => {
    const g = new THREE.PlaneGeometry(w, w / 4);
    const uv = g.getAttribute('uv') as THREE.BufferAttribute;
    const u0 = (i % 2) * 0.5;
    const v0 = 1 - (Math.floor(i / 2) + 1) * 0.25;
    for (let k = 0; k < uv.count; k++) uv.setXY(k, u0 + uv.getX(k) * 0.5, v0 + uv.getY(k) * 0.25);
    g.rotateY(faceRot(face));
    g.translate(cx, y, cz);
    batch.add('sign', signMat, g, false);
  };
  const frontEdge = (x0: number, z0: number, x1: number, z1: number, f: Face): [number, number] =>
    f === 'x-' ? [x0, (z0 + z1) / 2] : f === 'x+' ? [x1, (z0 + z1) / 2] : f === 'z+' ? [(x0 + x1) / 2, z1] : [(x0 + x1) / 2, z0];
  const box = (key: string, mat: THREE.Material, cx: number, cz: number, w: number, h: number, d: number, tw: number, th: number, roof: THREE.Material = roofFlat) => {
    const p = boxParts(cx, 0, cz, w, h, d, tw, th);
    batch.add(key, mat, p.side);
    batch.add('roofFlat', roof, p.top);
  };
  const house = (x0: number, z0: number, x1: number, z1: number) => {
    const w = x1 - x0;
    const d = z1 - z0;
    const hw = Math.min(w - 2, 7 + r() * 3);
    const hd = Math.min(d - 2.5, 7 + r() * 3);
    if (hw < 5 || hd < 5) return;
    const fl = r() < 0.8 ? 2 : 1;
    const e = facade('house', houseWalls[Math.floor(r() * houseWalls.length)]);
    const hx = (x0 + x1) / 2 + (r() - 0.5) * (w - hw - 2);
    const hz = (z0 + z1) / 2 + (r() - 0.5) * (d - hd - 2);
    const p = boxParts(hx, 0, hz, hw, fl * 3, hd, e.tw, e.th);
    batch.add(`f:${e.f.map.id}`, e.mat, p.side);
    const g = gableGeo(hx, fl * 3, hz, hw, hd, 1.8 + r() * 0.8, hw > hd);
    const ri = Math.floor(r() * 2);
    batch.add(`roof:${ri}`, roofTiles[ri], g.roof);
    batch.add('gableEnd', gableEnd, g.ends);
  };
  const building = (x0: number, z0: number, x1: number, z1: number, front: Face, zone: 'center' | 'town') => {
    if (!freeRect([x0, z0, x1, z1])) return;
    reserved.push([x0, z0, x1, z1]);
    const w = x1 - x0;
    const d = z1 - z0;
    const cx = (x0 + x1) / 2;
    const cz = (z0 + z1) / 2;
    const roll = r();
    if (roll < (zone === 'center' ? 0.1 : 0.5)) return house(x0, z0, x1, z1);
    if (roll < (zone === 'center' ? 0.5 : 0.72)) {
      const fl = 2 + Math.floor(r() * 3);
      const e = facade('shop', apartWalls[Math.floor(r() * apartWalls.length)]);
      box(`f:${e.f.map.id}`, e.mat, cx, cz, w - 1, fl * 3, d - 1, e.tw, e.th);
      const [fx, fz] = frontEdge(x0 + 0.5, z0 + 0.5, x1 - 0.5, z1 - 0.5, front);
      const o = 0.05;
      const sx = front === 'x-' ? -o : front === 'x+' ? o : 0;
      const sz = front === 'z-' ? -o : front === 'z+' ? o : 0;
      shopSign(Math.floor(r() * SHOP_NAMES.length), fx + sx, 3.4, fz + sz, Math.min((front[0] === 'x' ? d : w) - 2, 8), front);
      return;
    }
    const kind: Kind = zone === 'center' && r() < 0.5 ? 'office' : 'apart';
    const fl = kind === 'office' ? 4 + Math.floor(r() * 6) : 3 + Math.floor(r() * 3);
    const e = facade(kind, (kind === 'office' ? officeWalls : apartWalls)[Math.floor(r() * 2)]);
    box(`f:${e.f.map.id}`, e.mat, cx, cz, w - 1, fl * (kind === 'office' ? 3.5 : 3), d - 1, e.tw, e.th);
  };

  // ---------------- お店・とどけ先 ----------------
  const places: Place[] = [];
  const depot: Place[] = [];
  const edgeOn = (axis: Axis, line: number, along: number) =>
    edges.find((e) => e.axis === axis && (axis === 'z' ? nodes[e.a].x === line : nodes[e.a].z === line) && along > Math.min(axis === 'z' ? nodes[e.a].z : nodes[e.a].x, axis === 'z' ? nodes[e.b].z : nodes[e.b].x) && along < Math.max(axis === 'z' ? nodes[e.a].z : nodes[e.a].x, axis === 'z' ? nodes[e.b].z : nodes[e.b].x))!;
  // 道の わきに 駐車場（入口つき）。sideSign = 道から 見て ブロックが ある がわ
  const lot = (axis: Axis, line: number, sideSign: number, c: number, w: number, d: number, spots: number) => {
    const e = edgeOn(axis, line, c);
    const near = line + sideSign * (e.hw + e.side);
    const far = near + sideSign * d;
    const q: Rect = axis === 'z' ? [Math.min(near, far), c - w / 2, Math.max(near, far), c + w / 2] : [c - w / 2, Math.min(near, far), c + w / 2, Math.max(near, far)];
    reserved.push(q);
    addDrive(...q);
    batch.add('road', roadMat, flatRect(q[0], q[1], q[2], q[3], 0.02, 9), false);
    // 入口（歩道を 低く）
    const dw = Math.min(9, w - 2);
    const dq: Rect = axis === 'z' ? [Math.min(line + sideSign * e.hw, near), c - dw / 2, Math.max(line + sideSign * e.hw, near), c + dw / 2] : [c - dw / 2, Math.min(line + sideSign * e.hw, near), c + dw / 2, Math.max(line + sideSign * e.hw, near)];
    addDrive(...dq);
    batch.add('road', roadMat, flatRect(dq[0], dq[1], dq[2], dq[3], 0.18, 9), false);
    const out: Spot[] = [];
    const sw = 3.6;
    for (let k = 0; k < spots; k++) {
      const off = (k - (spots - 1) / 2) * (sw + 0.4);
      const depthMid = near + sideSign * (d / 2 + 0.6);
      const s: Spot = axis === 'z'
        ? { x0: depthMid - 4.1, z0: c + off - sw / 2, x1: depthMid + 4.1, z1: c + off + sw / 2, cx: depthMid, cz: c + off, back: [sideSign, 0] }
        : { x0: c + off - sw / 2, z0: depthMid - 4.1, x1: c + off + sw / 2, z1: depthMid + 4.1, cx: c + off, cz: depthMid, back: [0, sideSign] };
      out.push(s);
      paintSpot(s);
    }
    const entry: [number, number] = axis === 'z' ? [line + sideSign * (e.hw - LANE / 2), c] : [c, line + sideSign * (e.hw - LANE / 2)];
    return { e, q, spots: out, entry, far };
  };
  const spotLines: THREE.Matrix4[] = [];
  const paintSpot = (s: Spot) => {
    const t = 0.15;
    for (const [x0, z0, x1, z1] of [[s.x0, s.z0, s.x1, s.z0 + t], [s.x0, s.z1 - t, s.x1, s.z1], [s.x0, s.z0, s.x0 + t, s.z1], [s.x1 - t, s.z0, s.x1, s.z1]] as Rect[])
      spotLines.push(new THREE.Matrix4().compose(new THREE.Vector3((x0 + x1) / 2, 0.06, (z0 + z1) / 2), new THREE.Quaternion(), new THREE.Vector3(x1 - x0, 1, z1 - z0)));
  };
  const addPlace = (id: string, name: string, kana: string, color: string, L: ReturnType<typeof lot>, dock = false) => {
    const p: Place = { id, name, kana, color, spot: L.spots[0], edge: L.e.id, entry: L.entry, dock };
    places.push(p);
    return p;
  };
  // 建物（とどけ先の お店）を 駐車場の おくに
  const storeBuilding = (L: ReturnType<typeof lot>, axis: Axis, sideSign: number, c: number, w: number, d: number, h: number, wall: string, signText: string, signBg: string, signFg = '#ffffff') => {
    const near = L.far + sideSign * 0.5;
    const far = near + sideSign * d;
    const q: Rect = axis === 'z' ? [Math.min(near, far), c - w / 2, Math.max(near, far), c + w / 2] : [c - w / 2, Math.min(near, far), c + w / 2, Math.max(near, far)];
    reserved.push(q);
    const e = facade('shop', wall);
    box(`f:${e.f.map.id}`, e.mat, (q[0] + q[2]) / 2, (q[1] + q[3]) / 2, q[2] - q[0], h, q[3] - q[1], e.tw, e.th);
    const st = signTex(1024, 192, signBg, signFg, [{ t: signText, size: 120, y: 100 }]);
    const sm = glow(std({ map: st, emissiveMap: st, emissive: '#fff', emissiveIntensity: 0, roughness: 0.5 }), 0.9);
    const sg = new THREE.Mesh(new THREE.PlaneGeometry(Math.min(w - 2, 16), Math.min(w - 2, 16) * 0.1875), sm);
    const face: Face = axis === 'z' ? (sideSign > 0 ? 'x-' : 'x+') : sideSign > 0 ? 'z-' : 'z+';
    sg.rotation.y = faceRot(face);
    if (axis === 'z') sg.position.set(near - sideSign * 0.06, h - 1.4, c);
    else sg.position.set(c, h - 1.4, near - sideSign * 0.06);
    scene.add(sg);
  };

  // ---- こしがや運送 越谷センター（日光街道の 東がわ） ----
  {
    const x0 = XS[3] + xHW(XS[3]);
    const z0 = ZS[1] + zHW(ZS[1]);
    const z1 = ZS[0] - zHW(ZS[0]);
    const yard: Rect = [x0, z0, 138, z1];
    areas.push({ r: [x0, z0, 194, z1], color: '#d5e1f2', label: 'こしがや運送' });
    reserved.push(yard);
    batch.add('road', roadMat, flatRect(yard[0], yard[1], yard[2], yard[3], 0.02, 9), false);
    for (const gz of [300, 400]) {
      const dq: Rect = [MAJOR.hw, gz - 5, x0, gz + 5];
      addDrive(...dq);
      batch.add('road', roadMat, flatRect(dq[0], dq[1], dq[2], dq[3], 0.18, 9), false);
    }
    // 倉庫
    const wx0 = 140;
    const wx1 = 194;
    const wallTex = corrugatedTex('#c9ced3');
    const wp = boxParts((wx0 + wx1) / 2, 0, (z0 + z1) / 2, wx1 - wx0, 11, z1 - z0, 4, 11);
    const wm = new THREE.Mesh(wp.side, std({ map: wallTex, roughness: 0.6, metalness: 0.3 }));
    wm.castShadow = wm.receiveShadow = true;
    scene.add(wm);
    batch.add('roofFlat', roofFlat, wp.top);
    reserved.push([wx0, z0, wx1, z1]);
    const shm = std({ map: shutterTex(), roughness: 0.5, metalness: 0.4 });
    const dockMat = std({ color: '#8c8a85', roughness: 0.9 });
    const numTex = (n: number) => signTex(128, 128, '#ffd21f', '#222', [{ t: String(n), size: 96, y: 68 }]);
    for (let k = 0; k < 6; k++) {
      const z = z0 + 18 + k * 26;
      const g = new THREE.PlaneGeometry(4.6, 4.4).rotateY(-Math.PI / 2);
      g.translate(wx0 - 0.03, 2.2, z);
      scene.add(new THREE.Mesh(g, shm));
      const dock = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.1, 6), dockMat);
      dock.position.set(wx0 - 0.6, 0.55, z);
      dock.castShadow = dock.receiveShadow = true;
      scene.add(dock);
      const num = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 1.2).rotateY(-Math.PI / 2), std({ map: numTex(k + 1), roughness: 0.6 }));
      num.position.set(wx0 - 0.05, 5.4, z);
      scene.add(num);
      const s: Spot = { x0: wx0 - 1.2 - 8.4, z0: z - 1.9, x1: wx0 - 1.2, z1: z + 1.9, cx: wx0 - 1.2 - 4.2, cz: z, back: [1, 0] };
      paintSpot(s);
      depot.push({ id: `dock${k + 1}`, name: `センター ${k + 1}ばん`, kana: `${k + 1}ばん`, color: '#1d5fb8', spot: s, edge: edgeOn('z', 0, 350).id, entry: [MAJOR.hw - LANE / 2, 350], dock: true });
    }
    const big = signTex(2048, 320, '#ffffff', '#1d5fb8', [{ t: 'こしがや運送 越谷センター', size: 180, y: 150 }]);
    const bigSign = new THREE.Mesh(new THREE.PlaneGeometry(36, 5.6), glow(std({ map: big, emissiveMap: big, emissive: '#fff', emissiveIntensity: 0, roughness: 0.5 }), 0.7));
    bigSign.rotation.y = -Math.PI / 2;
    bigSign.position.set(wx0 - 0.08, 8.2, (z0 + z1) / 2);
    scene.add(bigSign);
    // 事務所
    const e = facade('office', '#dfe3e6');
    box(`f:${e.f.map.id}`, e.mat, 40, z1 - 12, 40, 10.5, 16, e.tw, e.th);
    reserved.push([20, z1 - 20, 60, z1 - 4]);
    addDrive(x0, z0, 138, z1 - 21);
    addDrive(62, z1 - 21, 138, z1);
    // 入口の 看板
    const gate = signTex(512, 256, '#1d5fb8', '#ffffff', [{ t: 'こしがや運送', size: 76, y: 100 }, { t: '入口', size: 60, y: 190, color: '#ffe066' }]);
    for (const gz of [300, 400]) {
      const gp = new THREE.Mesh(new THREE.BoxGeometry(0.25, 5, 0.25), steel);
      gp.position.set(x0 + 0.6, 2.5, gz + 6.5);
      scene.add(gp);
      const gs = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 1.6), std({ map: gate, roughness: 0.5 }));
      gs.rotation.y = -Math.PI / 2;
      gs.position.set(x0 + 0.45, 4.2, gz + 6.5);
      scene.add(gs);
    }
  }

  // ---- とどけ先 ----
  {
    // 1 コンビニ（北西）
    const L = lot('z', XS[1], -1, -560, 22, 14, 2);
    storeBuilding(L, 'z', -1, -560, 22, 16, 4.6, '#f2f2ee', 'こしがやマート', '#1d8f4e');
    addPlace('konbini', 'こしがやマート', 'こんびに', '#1d8f4e', L);
  }
  {
    // 2 スーパー
    const L = lot('x', ZS[2], -1, 290, 40, 22, 3);
    storeBuilding(L, 'x', -1, 290, 46, 30, 8, '#efe7d6', 'スーパー やおや', '#d9480f');
    addPlace('super', 'スーパー やおや', 'すーぱー', '#d9480f', L);
  }
  {
    // 3 レイクタウン（にもつの 入口は 東の 道）
    const L = lot('z', XS[6], -1, -400, 26, 16, 2);
    addPlace('mall', 'レイクタウン', 'れいくたうん', '#c2255c', L);
    // 大きな お店と 駐車場
    const mx0 = 394;
    const mx1 = L.far - 2;
    const mz0 = -470;
    const mz1 = -228;
    reserved.push([mx0, mz0, mx1, mz1], [380, -480, 560, -120]);
    areas.push({ r: [mx0, mz0, mx1, mz1], color: '#f3d3e0', label: 'レイクタウン' });
    const e = facade('office', '#ece9e2');
    box(`f:${e.f.map.id}`, e.mat, (mx0 + mx1) / 2, (mz0 + mz1) / 2, mx1 - mx0, 18, mz1 - mz0, e.tw, e.th);
    const mt = signTex(2048, 256, '#c2255c', '#fff', [{ t: 'こしがや レイクタウン', size: 170, y: 132 }]);
    const ms = new THREE.Mesh(new THREE.PlaneGeometry(70, 8.75), glow(std({ map: mt, emissiveMap: mt, emissive: '#fff', emissiveIntensity: 0, roughness: 0.5 }), 1));
    ms.position.set((mx0 + mx1) / 2, 13, mz1 + 0.08);
    scene.add(ms);
    const pk: Rect = [mx0, mz1 + 2, 552, -120 - zHW(-120)];
    addDrive(...pk);
    batch.add('road', roadMat, flatRect(pk[0], pk[1], pk[2], pk[3], 0.02, 9), false);
    for (const dx of [430, 510]) {
      const dq: Rect = [dx - 5, -120 + MAJOR.hw, dx + 5, pk[3]];
      addDrive(...dq);
      batch.add('road', roadMat, flatRect(dq[0], dq[1], dq[2], dq[3], 0.18, 9), false);
    }
    for (let x = mx0 + 4; x < 548; x += 2.7) {
      spotLines.push(new THREE.Matrix4().compose(new THREE.Vector3(x, 0.06, mz1 + 6), new THREE.Quaternion(), new THREE.Vector3(0.12, 1, 5.5)));
      spotLines.push(new THREE.Matrix4().compose(new THREE.Vector3(x, 0.06, pk[3] - 5), new THREE.Quaternion(), new THREE.Vector3(0.12, 1, 5.5)));
    }
  }
  {
    // 4 駅前の パン屋
    const L = lot('x', ZS[1], -1, -60, 24, 14, 2);
    storeBuilding(L, 'x', -1, -60, 24, 14, 7, '#e8dcc6', 'パン屋 こむぎ', '#8d5a2b');
    addPlace('bakery', 'パン屋 こむぎ（駅前）', 'ぱんや', '#8d5a2b', L);
  }
  {
    // 5 だるまや（だるまの ひろばの となり）
    const L = lot('x', ZS[4], 1, 120, 24, 14, 2);
    storeBuilding(L, 'x', 1, 120, 24, 14, 7, '#efe7d6', 'だるまや', '#c8201a');
    addPlace('daruma', 'だるまや おみやげ', 'だるまや', '#c8201a', L);
  }
  {
    // 6 小学校（げんかんの まえ）
    const L = lot('z', XS[2], -1, -210, 26, 14, 2);
    addPlace('school', 'こしがや小学校', 'しょうがっこう', '#2b8a3e', L);
    const sx1 = L.far - 2;
    const sx0 = sx1 - 30;
    const e = facade('apart', '#efede6');
    box(`f:${e.f.map.id}`, e.mat, (sx0 + sx1) / 2, -210, sx1 - sx0, 13, 70, e.tw, e.th);
    reserved.push([sx0, -245, sx1, -175], [-405, -290, sx0 - 2, -130]);
    areas.push({ r: [-405, -290, sx1, -130], color: '#ead9b8', label: '小学校' });
    batch.add('field', std({ color: '#c8ad7f', roughness: 1 }), flatRect(-405, -290, sx0 - 4, -130, 0.03, 8), false);
    const st = signTex(1024, 192, '#ffffff', '#2b8a3e', [{ t: 'こしがや小学校', size: 120, y: 100 }]);
    const sg = new THREE.Mesh(new THREE.PlaneGeometry(14, 2.6), std({ map: st, roughness: 0.5 }));
    sg.rotation.y = Math.PI / 2;
    sg.position.set(sx1 + 0.06, 10.5, -210);
    scene.add(sg);
  }
  {
    // 7 神社の ちかくの おうち
    const L = lot('z', XS[1], 1, -400, 18, 12, 1);
    const near = L.far + 0.5;
    house(near, -409, near + 14, -391);
    reserved.push([near, -409, near + 14, -391]);
    addPlace('house', 'たなかさんの おうち', 'おうち', '#e67700', L);
  }
  {
    // 8 公園の 売店
    const L = lot('x', ZS[5], 1, 290, 24, 14, 2);
    addPlace('park', 'こしがや公園', 'こうえん', '#2f9e44', L);
  }
  inst(scene, unit, std({ color: '#f1f1ec', roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -3 }), spotLines, false);

  // ---------------- 神社・公園・池・だるま ----------------
  const trunkM: THREE.Matrix4[] = [];
  const crownM: THREE.Matrix4[] = [];
  const tree = (x: number, z: number, s = 1, dark = false) => {
    trunkM.push(M(x, 1.6 * s, z, 0, s, s, s));
    crownM.push(new THREE.Matrix4().compose(new THREE.Vector3(x, 4.6 * s, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, r() * 6, 0)), new THREE.Vector3(s * (0.9 + r() * 0.3) * (dark ? 1.3 : 1), s * (dark ? 1.3 : 1), s * (0.9 + r() * 0.3) * (dark ? 1.3 : 1))));
  };
  {
    // 神社（森の 中）
    const b: Rect = [-600 + xHW(-600) + 2, -480 + zHW(-480) + 2, -420 - xHW(-420) - 2, -300 - zHW(-300) - 2];
    reserved.push(b);
    areas.push({ r: b, color: '#b5d6a0', label: '神社' });
    for (let x = b[0] + 3; x < b[2]; x += 7) for (let z = b[1] + 3; z < b[3]; z += 7) if (Math.abs(x - (b[0] + b[2]) / 2) > 6 || z > b[3] - 70) tree(x + (r() - 0.5) * 3, z + (r() - 0.5) * 3, 1.2 + r() * 0.5, true);
    const cx = (b[0] + b[2]) / 2;
    const red = std({ color: '#c8331f', roughness: 0.6 });
    const torii = (z: number) => {
      for (const sx of [-1, 1]) {
        const p = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.4, 6.4, 12), red);
        p.position.set(cx + sx * 2.6, 3.2, z);
        p.castShadow = true;
        scene.add(p);
      }
      const k = new THREE.Mesh(new THREE.BoxGeometry(8.6, 0.45, 0.7), red);
      k.position.set(cx, 6.4, z);
      const k2 = new THREE.Mesh(new THREE.BoxGeometry(9, 0.3, 0.8), std({ color: '#222', roughness: 0.7 }));
      k2.position.set(cx, 6.75, z);
      const nk = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.4, 0.4), red);
      nk.position.set(cx, 5.2, z);
      for (const m of [k, k2, nk]) {
        m.castShadow = true;
        scene.add(m);
      }
    };
    torii(b[3] - 4);
    torii(b[3] - 26);
    batch.add('walk', walkMat, flatRect(cx - 3, b[1] + 30, cx + 3, b[3], 0.03, 3), false);
    const hall = boxParts(cx, 1, b[1] + 22, 20, 6, 16, 4, 6);
    const hm = std({ color: '#7a3f22', roughness: 0.8 });
    batch.add('hall', hm, hall.side);
    const g = gableGeo(cx, 7, b[1] + 22, 20, 16, 5, true);
    batch.add('roof:0', roofTiles[0], g.roof);
    batch.add('hallEnd', hm, g.ends);
    batch.add('walk', walkMat, boxParts(cx, 0, b[1] + 22, 24, 1, 20, 3, 3).top, false);
    batch.add('curb', curbMat, boxParts(cx, 0, b[1] + 22, 24, 1, 20, 3, 3).side, false);
  }
  {
    // 公園
    const b: Rect = [200 + xHW(200) + 1, -480 + zHW(-480) + 16, 380 - 4, -300 - zHW(-300) - 1];
    reserved.push(b);
    areas.push({ r: b, color: '#c4e3ad', label: '公園' });
    batch.add('park', grassMat, flatRect(b[0], b[1], b[2], b[3], 0.02, 12), false);
    for (let i = 0; i < 40; i++) tree(b[0] + 4 + r() * (b[2] - b[0] - 8), b[1] + 4 + r() * (b[3] - b[1] - 8), 0.9 + r() * 0.6);
    const kiosk = facade('shop', '#f2efe8');
    box(`f:${kiosk.f.map.id}`, kiosk.mat, 290, -480 + zHW(-480) + 14 + 7, 12, 4, 6, kiosk.tw, kiosk.th);
  }
  {
    // 大相模調節池っぽい 池
    const w = new THREE.Mesh(flatRect(lake[0], lake[1], lake[2], lake[3], -0.25, 20), std({ color: '#2f6680', roughness: 0.08, metalness: 0.2 }));
    w.receiveShadow = true;
    scene.add(w);
    reserved.push([380, -660, 560, -480]);
    areas.push({ r: lake, color: '#9ccbee', label: '池' });
    batch.add('park', grassMat, flatRect(380 + 4, -660 + 4, lake[0], -480 - 4, 0.02, 12), false);
    batch.add('park', grassMat, flatRect(lake[2], -660 + 4, 560 - 8, -480 - 4, 0.02, 12), false);
    for (let x = lake[0] + 6; x < lake[2]; x += 14) tree(x, -480 - 8, 1.1);
  }
  {
    // だるまの ひろば（日光街道と 県道の 角）
    const dx = MAJOR.hw + MAJOR.side + 14;
    const dz = -120 - MAJOR.hw - MAJOR.side - 14;
    reserved.push([dx - 14, dz - 14, dx + 14, dz + 14]);
    batch.add('walk', walkMat, flatRect(dx - 14, dz - 14, dx + 14, dz + 14, 0.03, 3), false);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(3, 3.3, 0.8, 32), concrete);
    base.position.set(dx, 0.4, dz);
    base.castShadow = base.receiveShadow = true;
    scene.add(base);
    const body = new THREE.Mesh(new THREE.SphereGeometry(2.2, 40, 28), std({ map: darumaFaceTex(), roughness: 0.25, metalness: 0.05 }));
    body.scale.set(1, 1.08, 0.95);
    body.position.set(dx, 3.1, dz);
    body.rotation.y = (3 * Math.PI) / 4;
    body.castShadow = true;
    scene.add(body);
  }

  // ---------------- 駅と 高架の 線路 ----------------
  const STATION_Z = 170;
  const train = new THREE.Group();
  {
    const deckY = 9;
    const deck = new THREE.Mesh(new THREE.BoxGeometry(11, 1.2, rail[3] - rail[1]), concrete);
    deck.position.set(RAIL_X, deckY - 0.6, (rail[1] + rail[3]) / 2);
    deck.castShadow = deck.receiveShadow = true;
    scene.add(deck);
    const pm: THREE.Matrix4[] = [];
    for (let z = rail[1] + 5; z < rail[3]; z += 24) if (ZS.every((zz) => Math.abs(z - zz) > 12)) pm.push(M(RAIL_X, (deckY - 1.2) / 2, z, 0, 1, deckY - 1.2, 1));
    inst(scene, new THREE.BoxGeometry(3, 1, 2), concrete, pm);
    const railM: THREE.Matrix4[] = [];
    for (const dx of [-3.3, -1.9, 1.9, 3.3]) railM.push(new THREE.Matrix4().compose(new THREE.Vector3(RAIL_X + dx, deckY + 0.08, (rail[1] + rail[3]) / 2), new THREE.Quaternion(), new THREE.Vector3(0.1, 0.16, rail[3] - rail[1])));
    inst(scene, new THREE.BoxGeometry(1, 1, 1), steel, railM, false);
    for (const s of [-1, 1]) {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(0.3, 1.3, rail[3] - rail[1]), concrete);
      wall.position.set(RAIL_X + s * 5.4, deckY + 0.65, (rail[1] + rail[3]) / 2);
      wall.castShadow = true;
      scene.add(wall);
    }
    // ホームと 屋根
    const plat = new THREE.Mesh(new THREE.BoxGeometry(6, 1, 120), concrete);
    plat.position.set(RAIL_X + 8, deckY + 0.5, STATION_Z);
    scene.add(plat);
    const roofP = new THREE.Mesh(new THREE.BoxGeometry(7, 0.3, 110), std({ color: '#7e8a96', metalness: 0.5, roughness: 0.4 }));
    roofP.position.set(RAIL_X + 8, deckY + 4.6, STATION_Z);
    roofP.castShadow = true;
    scene.add(roofP);
    // 駅の 建物（高架の 下）
    const e = facade('office', '#d9d7d1');
    box(`f:${e.f.map.id}`, e.mat, RAIL_X + 14, STATION_Z, 18, 8, 60, e.tw, e.th);
    reserved.push([RAIL_X + 5, STATION_Z - 30, RAIL_X + 23, STATION_Z + 30]);
    areas.push({ r: [RAIL_X - 6, STATION_Z - 60, RAIL_X + 23, STATION_Z + 60], color: '#cfd4dc', label: '越谷駅' });
    const ns = signTex(1024, 192, '#1c3f94', '#fff', [{ t: '越谷駅', size: 130, y: 100 }]);
    const nsm = new THREE.Mesh(new THREE.PlaneGeometry(10, 1.9), glow(std({ map: ns, emissiveMap: ns, emissive: '#fff', emissiveIntensity: 0, roughness: 0.5 }), 1));
    nsm.rotation.y = Math.PI / 2;
    nsm.position.set(RAIL_X + 23.1, 6.4, STATION_Z);
    scene.add(nsm);
    // 電車（6両）
    const tt = canvasTex(256, 64, (g) => {
      g.fillStyle = '#f4f5f4';
      g.fillRect(0, 0, 256, 64);
      g.fillStyle = '#1d4fa8';
      g.fillRect(0, 44, 256, 6);
      g.fillStyle = '#f08c00';
      g.fillRect(0, 51, 256, 3);
      g.fillStyle = '#2a3a4a';
      for (let x = 10; x < 256; x += 28) g.fillRect(x, 14, 18, 18);
    });
    const tm = std({ map: tt, metalness: 0.4, roughness: 0.35 });
    for (let i = 0; i < 6; i++) {
      const c = new THREE.Mesh(new THREE.BoxGeometry(2.8, 3.4, 19.6), [tm, tm, std({ color: '#d7dade' }), tm, tm, tm]);
      c.position.set(0, 1.9, i * 20);
      c.castShadow = true;
      train.add(c);
    }
    train.position.set(RAIL_X - 2.6, deckY, rail[3]);
    scene.add(train);
  }

  // ---------------- ふつうの 区画を うめる ----------------
  const isCenter = (x: number, z: number) => Math.hypot(x - RAIL_X, z - STATION_Z) < 280 || Math.abs(x) < 60 || Math.abs(z + 120) < 60;
  for (let i = 0; i < XS.length - 1; i++)
    for (let j = 0; j < ZS.length - 1; j++) {
      const bx0 = XS[i] + xHW(XS[i]) + 0.5;
      const bx1 = XS[i + 1] - xHW(XS[i + 1]) - 0.5;
      const bz0 = ZS[j + 1] + zHW(ZS[j + 1]) + 0.5;
      const bz1 = ZS[j] - zHW(ZS[j]) - 0.5;
      blocks.push({ r: [bx0, bz0, bx1, bz1], kind: 'town' });
      // まわりの 道ぞい（道に 向く）
      const front = (axis: Axis, along0: number, along1: number, sideFix: number, dir: number, face: Face) => {
        let a = along0 + 2;
        while (a < along1 - 8) {
          const wl = 10 + r() * 12;
          const dep = 13 + r() * 9;
          const b = Math.min(a + wl, along1 - 1);
          const zone = isCenter(axis === 'z' ? sideFix : (a + b) / 2, axis === 'z' ? (a + b) / 2 : sideFix) ? 'center' : 'town';
          if (b - a > 8 && r() > 0.08) {
            if (axis === 'z') building(Math.min(sideFix, sideFix + dir * dep), a, Math.max(sideFix, sideFix + dir * dep), b, face, zone);
            else building(a, Math.min(sideFix, sideFix + dir * dep), b, Math.max(sideFix, sideFix + dir * dep), face, zone);
          }
          a = b + 1 + r() * 2;
        }
      };
      front('z', bz0, bz1, bx0, 1, 'x-');
      front('z', bz0, bz1, bx1, -1, 'x+');
      front('x', bx0, bx1, bz0, 1, 'z-');
      front('x', bx0, bx1, bz1, -1, 'z+');
      // 中は 家・アパート・駐車場・畑
      for (let x = bx0 + 24; x < bx1 - 26; x += 15)
        for (let z = bz0 + 24; z < bz1 - 26; z += 16) {
          const q: Rect = [x, z, x + 13, z + 14];
          if (!freeRect(q)) continue;
          const roll = r();
          if (roll < 0.72) {
            reserved.push(q);
            house(q[0], q[1], q[2], q[3]);
          } else if (roll < 0.82 && freeRect([x, z, x + 28, z + 14])) {
            const e = facade('apart', apartWalls[Math.floor(r() * 3)]);
            reserved.push([x, z, x + 28, z + 14]);
            box(`f:${e.f.map.id}`, e.mat, x + 14, z + 7, 26, 9, 12, e.tw, e.th);
          } else if (roll < 0.9) {
            reserved.push(q);
            batch.add('field', std({ color: '#7d6a4d', roughness: 1 }), flatRect(q[0], q[1], q[2], q[3], 0.03, 2), false);
          } else tree(x + 6, z + 7, 0.9 + r() * 0.4);
        }
    }

  // ---------------- 電柱・電線・街灯・街路樹・信号 ----------------
  const poleM: THREE.Matrix4[] = [];
  const armM: THREE.Matrix4[] = [];
  const lampPoleM: THREE.Matrix4[] = [];
  const lampHeadM: THREE.Matrix4[] = [];
  const lampPos: THREE.Vector3[] = [];
  const wirePts: number[] = [];
  const fenceM: THREE.Matrix4[] = [];
  const driveRects = () => rects;
  const onDrive = (x: number, z: number) => driveRects().some(([x0, z0, x1, z1]) => x > x0 - 0.3 && x < x1 + 0.3 && z > z0 - 0.3 && z < z1 + 0.3);
  for (const e of edges) {
    const A = nodes[e.a];
    const B = nodes[e.b];
    const ca = e.axis === 'z' ? A.z : A.x;
    const cb = e.axis === 'z' ? B.z : B.x;
    const lo = Math.min(ca, cb);
    const hi = Math.max(ca, cb);
    const pt = (u: number, v: number): [number, number] => (e.axis === 'z' ? [A.x + v, u] : [u, A.z + v]);
    for (const s of e.major ? [-1, 1] : [1]) {
      const v = s * (e.hw + e.side - 0.4);
      let prev: THREE.Vector3 | null = null;
      for (let u = lo + 22; u < hi - 14; u += 32) {
        const [x, z] = pt(u, v);
        const [ox, oz] = pt(u, s * (e.hw + e.side + 1.5));
        if (onDrive(ox, oz) || onDrive(x, z) || (Math.abs(x - RAIL_X) < 9)) {
          prev = null;
          continue;
        }
        poleM.push(M(x, 5.5, z));
        armM.push(M(x, 10.2, z, e.axis === 'z' ? 0 : Math.PI / 2));
        const cur = new THREE.Vector3(x, 10.3, z);
        if (prev) {
          for (const dv of [-0.6, 0.6, 0]) {
            const n = 6;
            for (let k = 0; k < n; k++) {
              const t0 = k / n;
              const t1 = (k + 1) / n;
              const sag = (t: number) => -1 * 4 * t * (1 - t);
              const ox2 = e.axis === 'x' ? 0 : dv;
              const oz2 = e.axis === 'z' ? 0 : dv;
              const yy = dv === 0 ? -0.8 : 0;
              wirePts.push(prev.x + ox2 + (cur.x - prev.x) * t0, prev.y + yy + sag(t0), prev.z + oz2 + (cur.z - prev.z) * t0, prev.x + ox2 + (cur.x - prev.x) * t1, prev.y + yy + sag(t1), prev.z + oz2 + (cur.z - prev.z) * t1);
            }
          }
        }
        prev = cur;
        if (e.major) {
          const [lx, lz] = pt(u - 16, s * (e.hw + 0.5));
          const [hx, hz] = pt(u - 16, s * (e.hw - 1.1));
          const [ox3, oz3] = pt(u - 16, s * (e.hw + e.side + 1.5));
          if (!onDrive(ox3, oz3) && u - 16 > lo + 20) {
            lampPoleM.push(M(lx, 4, lz));
            lampHeadM.push(M(hx, 7.9, hz, e.axis === 'z' ? 0 : Math.PI / 2));
            lampPos.push(new THREE.Vector3(hx, 7.6, hz));
          }
          const [tx, tz] = pt(u - 8, s * (e.hw + 1.6));
          const [ox4, oz4] = pt(u - 8, s * (e.hw + e.side + 1.5));
          if (!onDrive(ox4, oz4) && Math.abs(tx - RAIL_X) > 9) tree(tx, tz, 0.85 + r() * 0.4);
        }
      }
      // 歩道の さく
      if (e.major)
        for (let u = lo + 20; u < hi - 20; u += 2) {
          const [x, z] = pt(u, s * (e.hw + 0.25));
          const [ox, oz] = pt(u, s * (e.hw + e.side + 1.5));
          if (onDrive(ox, oz) || onDrive(x + (e.axis === 'x' ? 0 : s * 1.5), z + (e.axis === 'z' ? 0 : s * 1.5))) continue;
          fenceM.push(M(x, 0.16, z, e.axis === 'z' ? 0 : Math.PI / 2));
        }
    }
  }
  inst(scene, new THREE.CylinderGeometry(0.16, 0.2, 11, 10), concrete, poleM);
  inst(scene, new THREE.BoxGeometry(0.12, 0.12, 1.8).rotateY(Math.PI / 2), std({ color: '#55534f', roughness: 0.6, metalness: 0.4 }), armM);
  scene.add(new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(wirePts, 3)), new THREE.LineBasicMaterial({ color: '#1d1d1f' })));
  inst(scene, new THREE.CylinderGeometry(0.09, 0.12, 8, 8), steel, lampPoleM);
  const lampHeadMat = glow(std({ color: '#d7d9dc', emissive: '#ffe2b0', emissiveIntensity: 0, roughness: 0.4 }), 3);
  inst(scene, new THREE.BoxGeometry(0.45, 0.22, 0.9), lampHeadMat, lampHeadM, false);
  const fenceGeo = new THREE.BoxGeometry(0.06, 0.9, 0.06).translate(0, 0.45, 0);
  inst(scene, fenceGeo, std({ color: '#e9ecee', roughness: 0.5, metalness: 0.3 }), fenceM, false);
  const railGeo = new THREE.BoxGeometry(0.05, 0.05, 2).translate(0, 0.85, -1);
  inst(scene, railGeo, std({ color: '#e9ecee', roughness: 0.5, metalness: 0.3 }), fenceM, false);

  // 信号（ランプは まとめて 1つで 描いて、色だけ かえる）
  const housing = std({ color: '#2c2f33', roughness: 0.5, metalness: 0.4 });
  const lampList: { node: RNode; axis: Axis; c: Light }[] = [];
  const lampMats: THREE.Matrix4[] = [];
  for (const n of nodes) {
    if (!n.sig) continue;
    for (const id of n.edges) {
      const e = edges[id];
      const o = other(e, n.id);
      const dx = Math.sign(n.x - o.x);
      const dz = Math.sign(n.z - o.z);
      const lx = dz;
      const lz = -dx;
      const far = (e.axis === 'z' ? n.hz : n.hx) + 3.5;
      const px = n.x + dx * far + lx * (e.hw + 1.4);
      const pz = n.z + dz * far + lz * (e.hw + 1.4);
      const hx = n.x + dx * far + lx * (e.hw * 0.45);
      const hz = n.z + dz * far + lz * (e.hw * 0.45);
      const pole = boxParts(px, 0, pz, 0.28, 6.2, 0.28, 1, 1);
      batch.add('steel', steel, pole.side);
      const armLen = Math.hypot(hx - px, hz - pz) + 0.3;
      const arm = boxParts((px + hx) / 2, 5.85, (pz + hz) / 2, Math.abs(lx) > 0 ? armLen : 0.12, 0.12, Math.abs(lz) > 0 ? armLen : 0.12, 1, 1);
      batch.add('steel', steel, arm.side);
      const rot = Math.atan2(-dx, -dz);
      const hb = new THREE.BoxGeometry(1.3, 0.42, 0.3).rotateY(rot).translate(hx, 5.6, hz);
      batch.add('housing', housing, hb);
      const ax: Axis = e.axis;
      ([['g', 0.4], ['y', 0], ['r', -0.4]] as const).forEach(([c, off]) => {
        lampList.push({ node: n, axis: ax, c });
        lampMats.push(new THREE.Matrix4().compose(new THREE.Vector3(hx + lx * off - dx * 0.16, 5.6, hz + lz * off - dz * 0.16), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, rot, 0)), new THREE.Vector3(1, 1, 1)));
      });
    }
  }
  const lamps = new THREE.InstancedMesh(new THREE.CircleGeometry(0.15, 18), new THREE.MeshBasicMaterial({ toneMapped: false }), lampMats.length);
  lampMats.forEach((m, i) => lamps.setMatrixAt(i, m));
  scene.add(lamps);
  const ON: Record<Light, THREE.Color> = { g: new THREE.Color('#21ffb5').multiplyScalar(1.6), y: new THREE.Color('#ffc21a').multiplyScalar(1.6), r: new THREE.Color('#ff2a1a').multiplyScalar(1.6) };
  const OFF: Record<Light, THREE.Color> = { g: new THREE.Color('#0d2a22'), y: new THREE.Color('#2a2208'), r: new THREE.Color('#2a0c08') };

  // 標識（青い 案内・速度）
  {
    const gt = guideSignTex();
    gt.anisotropy = aniso;
    const gm = glow(std({ map: gt, roughness: 0.45, emissiveMap: gt, emissive: '#fff', emissiveIntensity: 0 }), 0.35);
    const z = 30;
    const pole = boxParts(-MAJOR.hw - 1.6, 0, z, 0.45, 7.4, 0.45, 1, 1);
    batch.add('steel', steel, pole.side);
    batch.add('steel', steel, boxParts(-3.9, 6.9, z, 7.4, 0.25, 0.25, 1, 1).side);
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 2.7), gm);
    panel.position.set(-3.4, 5.4, z + 0.15);
    scene.add(panel);
    const sp = speedSignTex(40);
    const spm = std({ map: sp, roughness: 0.5 });
    for (const [x, zz] of [[-MAJOR.hw - 0.6, 220], [MAJOR.hw + 0.6, -300], [-MAJOR.hw - 0.6, -500]]) {
      batch.add('steel', steel, boxParts(x, 0, zz, 0.08, 2.6, 0.08, 1, 1).side);
      const s = new THREE.Mesh(new THREE.CircleGeometry(0.42, 28), spm);
      s.position.set(x, 2.7, zz + (x < 0 ? 0.06 : -0.06));
      if (x > 0) s.rotation.y = Math.PI;
      scene.add(s);
    }
  }

  inst(scene, new THREE.CylinderGeometry(0.12, 0.18, 3.2, 7), std({ color: '#5a4636', roughness: 0.95 }), trunkM);
  inst(scene, new THREE.IcosahedronGeometry(2.2, 1), std({ color: '#4f7d3a', roughness: 0.9, flatShading: true }), crownM);
  batch.build(scene);

  // ---------------- 走れるか（はやく しらべる ための 区分け） ----------------
  const CELL = 40;
  const grid = new Map<string, Rect[]>();
  for (const q of rects)
    for (let cx = Math.floor(q[0] / CELL); cx <= Math.floor(q[2] / CELL); cx++)
      for (let cz = Math.floor(q[1] / CELL); cz <= Math.floor(q[3] / CELL); cz++) {
        const k = `${cx},${cz}`;
        let a = grid.get(k);
        if (!a) grid.set(k, (a = []));
        a.push(q);
      }
  const drivable = (x: number, z: number) => {
    const a = grid.get(`${Math.floor(x / CELL)},${Math.floor(z / CELL)}`);
    if (!a) return false;
    const tol = 0.35;
    return a.some((q) => x >= q[0] - tol && x <= q[2] + tol && z >= q[1] - tol && z <= q[3] + tol);
  };

  // ---------------- 信号の 色 ----------------
  const light = (n: RNode, axis: Axis): Light => {
    if (!n.sig) return 'g';
    const t = (sigT + n.off) % 40;
    if (axis === 'z') return t < 15 ? 'g' : t < 18 ? 'y' : 'r';
    return t >= 20 && t < 35 ? 'g' : t >= 35 && t < 38 ? 'y' : 'r';
  };
  let sigT = 0;
  let lampTimer = 0;
  let trainZ = rail[3];
  let trainWait = 0;
  const update = (t: number) => {
    const dt = t - sigT;
    sigT = t;
    lampTimer -= dt;
    if (lampTimer <= 0) {
      lampTimer = 0.15;
      lampList.forEach((l, i) => lamps.setColorAt(i, light(l.node, l.axis) === l.c ? ON[l.c] : OFF[l.c]));
      if (lamps.instanceColor) lamps.instanceColor.needsUpdate = true;
    }
    // 電車： 北へ はしって 駅で とまる
    if (trainWait > 0) trainWait -= dt;
    else {
      const prevZ = trainZ;
      trainZ -= 18 * Math.max(0, dt);
      if (prevZ > STATION_Z + 50 && trainZ <= STATION_Z + 50) trainWait = 14;
      if (trainZ < rail[1] - 150) trainZ = rail[3] + 40;
    }
    train.position.z = trainZ - 50;
  };
  const setNight = (k: number) => {
    for (const n of night) n.m.emissiveIntensity = n.on * k;
  };

  // さいしょは センターの まえ
  const start = { x: 70, z: 300, yaw: 0 };
  return { nodes, edges, places, depot, start, drivable, light, stopOffset, update, setNight, lampPos, bounds, blocks, rail, lake, train, areas };
}
