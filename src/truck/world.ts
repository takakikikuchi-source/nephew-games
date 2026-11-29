// 越谷の 街（道の あみめ・建物・駅・神社・レイクタウン・こしがや運送 センター）
import * as THREE from 'three';
import grassUrl from '../shinkansen/assets/grass.jpg';
import { Batch, boxParts, flatRect, gableGeo, inst, M, Path, std } from './geom';
import { buildHighway, HY, type Hwy, type Strip, type Toll } from './hwy';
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
  y: number; // 高さ（高速道路の 上は 10）
  town: string;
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
  kind: 'road' | 'hwy' | 'ramp';
  pts: [number, number][]; // 道の 線（ナビで 使う）
  oneway: boolean; // a から b だけ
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
  town?: string;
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
// 東京と 千葉（Z は 南（大きい）から 北へ）
const XS_T = [-1660, -1500, -1340, -1180, -1020];
const ZS_T = [3140, 2980, 2820, 2660, 2500];
const XS_C = [2900, 3060, 3220, 3380];
const ZS_C = [880, 760, 640, 520, 440];
export const TOWN_NAMES: Record<string, string> = { koshigaya: '越谷', tokyo: '東京', chiba: '千葉' };

export interface World {
  nodes: RNode[];
  edges: REdge[];
  places: Place[];
  depot: Place[]; // ドック
  start: { x: number; z: number; yaw: number };
  drivable(x: number, z: number): boolean;
  surfaceY(x: number, z: number, y: number): number | null; // 走れる 面の 高さ（走れなければ null）
  hwy: Hwy;
  tolls: Toll[];
  towns: { name: string; r: Rect }[];
  busStops: { e: number; to: number; s: number }[];
  zones: { r: Rect; e: number; to: number }[]; // 道路工事（この 車線は 走れない）
  setWet(k: number): void;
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

  // ---------------- 道の あみめ（3つの 街と、街を つなぐ 下道） ----------------
  const nodes: RNode[] = [];
  const nodeAt = new Map<string, RNode>();
  const edges: REdge[] = [];
  const addNode = (x: number, z: number, y = 0, town = ''): RNode => {
    const k = `${x},${z}`;
    const ex = nodeAt.get(k);
    if (ex && y === 0) return ex;
    const n: RNode = { id: nodes.length, x, z, y, edges: [], hx: 0, hz: 0, sig: false, stop: false, off: r() * 40, town };
    nodes.push(n);
    if (y === 0) nodeAt.set(k, n);
    return n;
  };
  const addRoad = (a: RNode, b: RNode, major: boolean, name: string) => {
    const axis: Axis = a.x === b.x ? 'z' : 'x';
    const spec = major ? MAJOR : MINOR;
    const e: REdge = { id: edges.length, a: a.id, b: b.id, axis, major, ...spec, len: Math.hypot(b.x - a.x, b.z - a.z), name, kind: 'road', pts: [[a.x, a.z], [b.x, b.z]], oneway: false };
    edges.push(e);
    a.edges.push(e.id);
    b.edges.push(e.id);
    return e;
  };
  interface TownCfg {
    id: string;
    XS: number[];
    ZS: number[];
    xmaj: number[];
    zmaj: number[];
    removed?: string[];
    skip?: string[];
    names: Record<string, string>;
  }
  const TOWNS: TownCfg[] = [
    { id: 'koshigaya', XS, ZS, xmaj: [0, 560], zmaj: [-120], removed: ['380,-120|380,-300', '380,-300|380,-480', '380,-300|560,-300'], skip: ['380,-300'], names: ROAD_NAMES },
    { id: 'tokyo', XS: XS_T, ZS: ZS_T, xmaj: [-1340], zmaj: [2820], names: { 'x-1340': '中央通り', 'z2820': '東京 大通り' } },
    { id: 'chiba', XS: XS_C, ZS: ZS_C, xmaj: [3060], zmaj: [640], names: { 'x3060': '千葉 大通り', 'z640': '千葉街道' } },
  ];
  for (const T of TOWNS) {
    for (const z of T.ZS) for (const x of T.XS) if (!T.skip?.includes(`${x},${z}`)) addNode(x, z, 0, T.id);
    const rm = new Set(T.removed ?? []);
    for (const x of T.XS)
      for (let j = 0; j < T.ZS.length - 1; j++) {
        const a = nodeAt.get(`${x},${T.ZS[j]}`);
        const b = nodeAt.get(`${x},${T.ZS[j + 1]}`);
        if (a && b && !rm.has(`${a.x},${a.z}|${b.x},${b.z}`)) addRoad(a, b, T.xmaj.includes(x), T.names[`x${x}`] ?? '');
      }
    for (const z of T.ZS)
      for (let i = 0; i < T.XS.length - 1; i++) {
        const a = nodeAt.get(`${T.XS[i]},${z}`);
        const b = nodeAt.get(`${T.XS[i + 1]},${z}`);
        if (a && b && !rm.has(`${a.x},${a.z}|${b.x},${b.z}`)) addRoad(a, b, T.zmaj.includes(z), T.names[`z${z}`] ?? '');
      }
  }
  // 越谷IC への 道と、東京・千葉へ 行く 下道
  const N600 = addNode(0, 600, 0, 'koshigaya');
  const N680 = addNode(0, 680, 0, 'koshigaya');
  addRoad(nodeAt.get('0,440')!, N600, true, '日光街道');
  addRoad(N600, N680, true, '日光街道');
  const K1 = addNode(-90, 600, 0, 'koshigaya');
  const K2 = addNode(90, 600, 0, 'koshigaya');
  const K3 = addNode(90, 680, 0, 'koshigaya');
  const K4 = addNode(-90, 680, 0, 'koshigaya');
  addRoad(K1, N600, false, 'IC通り');
  addRoad(N600, K2, false, 'IC通り');
  addRoad(K4, N680, false, 'IC通り');
  addRoad(N680, K3, false, 'IC通り');
  const N2500 = addNode(0, 2500);
  addRoad(N680, N2500, true, '日光街道（東京へ）');
  addRoad(N2500, nodeAt.get('-1020,2500')!, true, '日光街道（東京へ）');
  addRoad(nodeAt.get('560,440')!, nodeAt.get('2900,440')!, true, '千葉への 道');
  const roadsOf = (n: RNode) => n.edges.map((id) => edges[id]).filter((e) => e.kind === 'road');
  for (const n of nodes) {
    const es = roadsOf(n);
    if (!es.length) continue;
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
  for (const e of edges) if (e.kind === 'road') addDrive(...roadRect(e));
  for (const n of nodes) if (roadsOf(n).length) addDrive(n.x - n.hx, n.z - n.hz, n.x + n.hx, n.z + n.hz);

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
  const ground = new THREE.Mesh(flatRect(-2600, -1400, 4600, 3900, -0.35, 12), grassMat);
  ground.receiveShadow = true;
  scene.add(ground);
  const towns = TOWNS.map((T) => ({ name: T.id, r: [Math.min(...T.XS) - 40, Math.min(...T.ZS) - 40, Math.max(...T.XS) + 40, Math.max(...T.ZS) + 40] as Rect }));
  const bounds: Rect = towns[0].r;
  for (const t of towns) batch.add('lot', lotMat, flatRect(t.r[0], t.r[1], t.r[2], t.r[3], -0.12, 6), false);

  // 道路の 面と 歩道
  for (const e of edges) {
    if (e.kind !== 'road') continue;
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
    if (!roadsOf(n).length) continue;
    batch.add('road', roadMat, flatRect(n.x - n.hx, n.z - n.hz, n.x + n.hx, n.z + n.hz, 0.012, 9), false);
    // 角の 歩道
    const sw = Math.max(...roadsOf(n).map((e) => e.side));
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
    if (e.kind !== 'road') continue;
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
  let ferris: THREE.Group | null = null;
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
  const building = (x0: number, z0: number, x1: number, z1: number, front: Face, zone: 'center' | 'town' | 'city') => {
    if (!freeRect([x0, z0, x1, z1])) return;
    reserved.push([x0, z0, x1, z1]);
    const w = x1 - x0;
    const d = z1 - z0;
    const cx = (x0 + x1) / 2;
    const cz = (z0 + z1) / 2;
    const roll = r();
    if (roll < (zone === 'city' ? 0 : zone === 'center' ? 0.1 : 0.5)) return house(x0, z0, x1, z1);
    if (roll < (zone === 'city' ? 0.28 : zone === 'center' ? 0.5 : 0.72)) {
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
    const kind: Kind = (zone === 'center' && r() < 0.5) || (zone === 'city' && r() < 0.8) ? 'office' : 'apart';
    const fl = kind === 'office' ? (zone === 'city' ? 8 + Math.floor(r() * 14) : 4 + Math.floor(r() * 6)) : zone === 'city' ? 6 + Math.floor(r() * 6) : 3 + Math.floor(r() * 3);
    const e = facade(kind, (kind === 'office' ? officeWalls : apartWalls)[Math.floor(r() * 2)]);
    box(`f:${e.f.map.id}`, e.mat, cx, cz, w - 1, fl * (kind === 'office' ? 3.5 : 3), d - 1, e.tw, e.th);
  };

  // ---------------- お店・とどけ先 ----------------
  const places: Place[] = [];
  const depot: Place[] = [];
  const edgeOn = (axis: Axis, line: number, along: number) =>
    edges.find((e) => e.kind === 'road' && e.axis === axis && (axis === 'z' ? nodes[e.a].x === line : nodes[e.a].z === line) && along > Math.min(axis === 'z' ? nodes[e.a].z : nodes[e.a].x, axis === 'z' ? nodes[e.b].z : nodes[e.b].x) && along < Math.max(axis === 'z' ? nodes[e.a].z : nodes[e.a].x, axis === 'z' ? nodes[e.b].z : nodes[e.b].x))!;
  // 道の わきに 駐車場（入口つき）。sideSign = 道から 見て ブロックが ある がわ
  const lot = (axis: Axis, line: number, sideSign: number, c: number, w: number, d: number, spots: number) => {
    const e = edgeOn(axis, line, c);
    const near = line + sideSign * (e.hw + e.side);
    const far = near + sideSign * d;
    const q: Rect = axis === 'z' ? [Math.min(near, far), c - w / 2, Math.max(near, far), c + w / 2] : [c - w / 2, Math.min(near, far), c + w / 2, Math.max(near, far)];
    if (!freeRect(q)) console.warn('lot overlap', axis, line, c);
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
    const sy = Math.min(h - 1.4, 7.5);
    if (axis === 'z') sg.position.set(near - sideSign * 0.06, sy, c);
    else sg.position.set(c, sy, near - sideSign * 0.06);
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

  // ---------------- 東京 ----------------
  {
    // 高い タワー
    const tx = -1100;
    const tz = 2900;
    reserved.push([tx - 40, tz - 40, tx + 40, tz + 40]);
    areas.push({ r: [tx - 40, tz - 40, tx + 40, tz + 40], color: '#d8dbe8', label: 'タワー' });
    const lat = canvasTex(64, 256, (g) => {
      g.fillStyle = '#eef1f4';
      g.fillRect(0, 0, 64, 256);
      g.strokeStyle = '#aab3bd';
      g.lineWidth = 3;
      for (let y = 0; y < 256; y += 32) {
        g.beginPath();
        g.moveTo(0, y);
        g.lineTo(64, y + 32);
        g.moveTo(64, y);
        g.lineTo(0, y + 32);
        g.stroke();
      }
    }, { repeat: true });
    lat.repeat.set(12, 20);
    const tm = std({ map: lat, metalness: 0.5, roughness: 0.4 });
    const body = new THREE.Mesh(new THREE.CylinderGeometry(5, 22, 340, 24, 1, true), tm);
    body.position.set(tx, 170, tz);
    body.castShadow = true;
    scene.add(body);
    const deckMat = glow(std({ color: '#cfd6de', emissive: '#7fc8ff', emissiveIntensity: 0, metalness: 0.4, roughness: 0.3 }), 1.4);
    for (const [yy, rr, hh] of [[220, 17, 14], [290, 11, 9]]) {
      const d = new THREE.Mesh(new THREE.CylinderGeometry(rr, rr, hh, 24), deckMat);
      d.position.set(tx, yy, tz);
      d.castShadow = true;
      scene.add(d);
    }
    const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 2, 90, 10), std({ color: '#e9ecef', metalness: 0.6, roughness: 0.3 }));
    ant.position.set(tx, 385, tz);
    scene.add(ant);
    const L = lot('x', 2820, 1, tx, 26, 14, 2);
    storeBuilding(L, 'x', 1, tx, 26, 12, 6, '#efe7d6', 'タワーの おみやげや', '#4c6ef5');
    addPlace('tower', 'タワーの おみやげや', 'たわー', '#4c6ef5', L);
  }
  {
    // 大きな 駅（赤い レンガ）
    const L = lot('z', -1340, -1, 2740, 24, 14, 2);
    const x1 = L.far - 2;
    const x0 = -1488;
    reserved.push([x0, 2672, x1, 2808]);
    areas.push({ r: [x0, 2672, x1, 2808], color: '#e7c9bf', label: '東京駅' });
    const e = facade('office', '#a4462e');
    box(`f:${e.f.map.id}`, e.mat, (x0 + x1) / 2, 2740, x1 - x0, 14, 120, e.tw, e.th);
    for (const zz of [2690, 2790]) {
      const dome = new THREE.Mesh(new THREE.SphereGeometry(9, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), std({ color: '#5b6b63', roughness: 0.6, metalness: 0.3 }));
      dome.position.set((x0 + x1) / 2 + 20, 14, zz);
      dome.castShadow = true;
      scene.add(dome);
    }
    const st = signTex(1024, 192, '#ffffff', '#a4462e', [{ t: 'とうきょう えき', size: 120, y: 100 }]);
    const sg = new THREE.Mesh(new THREE.PlaneGeometry(16, 3), glow(std({ map: st, emissiveMap: st, emissive: '#fff', emissiveIntensity: 0, roughness: 0.5 }), 0.8));
    sg.rotation.y = Math.PI / 2;
    sg.position.set(x1 + 0.06, 11, 2740);
    scene.add(sg);
    addPlace('eki', 'とうきょう えき', 'えき', '#a4462e', L);
  }
  {
    const L = lot('x', 2660, -1, -1260, 30, 16, 2);
    storeBuilding(L, 'x', -1, -1260, 60, 44, 34, '#e6e0d6', 'とうきょう デパート', '#c2255c');
    addPlace('depa', 'とうきょう デパート', 'でぱーと', '#c2255c', L);
  }
  {
    const L = lot('z', -1500, -1, 3060, 28, 16, 2);
    storeBuilding(L, 'z', -1, 3060, 60, 40, 9, '#d9dde0', 'いちば（さかな・やさい）', '#1c7ed6');
    addPlace('ichiba', 'とうきょう いちば', 'いちば', '#1c7ed6', L);
  }
  // ---------------- 千葉 ----------------
  {
    // みなと（コンテナ・クレーン・船）
    const L = lot('z', 3220, 1, 700, 26, 14, 2);
    addPlace('port', 'ちば みなと', 'みなと', '#0b7285', L);
    const y0: Rect = [3250, 650, 3372, 870];
    reserved.push(y0, [3372, 300, 4200, 1000]);
    areas.push({ r: [3392, 300, 4200, 1000], color: '#8cc6ef', label: '海' }, { r: y0, color: '#cfd8dc', label: 'みなと' });
    batch.add('road', roadMat, flatRect(y0[0], y0[1], 3392, y0[3], 0.02, 9), false);
    const sea = new THREE.Mesh(flatRect(3392, 300, 4600, 1000, -0.6, 20), std({ color: '#2b5f7a', roughness: 0.08, metalness: 0.25 }));
    scene.add(sea);
    const colors = ['#c92a2a', '#1971c2', '#2f9e44', '#f08c00', '#5f3dc4', '#868e96'];
    const cm: THREE.Matrix4[] = [];
    const cc: THREE.Color[] = [];
    for (let x = 3256; x < 3360; x += 13)
      for (let z = 660; z < 860; z += 3.2) {
        if (r() < 0.25) continue;
        const h = 1 + Math.floor(r() * 3);
        for (let k = 0; k < h; k++) {
          cm.push(M(x + 6, 1.3 + k * 2.6, z + 1.3));
          cc.push(new THREE.Color(colors[Math.floor(r() * colors.length)]));
        }
      }
    const box2 = inst(scene, new THREE.BoxGeometry(12, 2.55, 2.5), std({ roughness: 0.7, metalness: 0.2 }), cm);
    cc.forEach((col, i) => box2.setColorAt(i, col));
    const craneMat = std({ color: '#e8590c', roughness: 0.5, metalness: 0.4 });
    for (const z of [700, 800]) {
      const g = new THREE.Group();
      for (const [dx, dz] of [[-6, -8], [-6, 8], [6, -8], [6, 8]]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(1, 34, 1), craneMat);
        leg.position.set(dx, 17, dz);
        g.add(leg);
      }
      const boom = new THREE.Mesh(new THREE.BoxGeometry(70, 2, 3), craneMat);
      boom.position.set(25, 34, 0);
      g.add(boom);
      g.position.set(3386, 0, z);
      g.traverse((o) => ((o as THREE.Mesh).castShadow = true));
      scene.add(g);
    }
    const hull = new THREE.Mesh(new THREE.BoxGeometry(30, 10, 180), std({ color: '#1d3557', roughness: 0.6 }));
    hull.position.set(3440, 2, 760);
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(24, 14, 14), std({ color: '#f1f3f5', roughness: 0.5 }));
    bridge.position.set(3440, 14, 680);
    scene.add(hull, bridge);
  }
  {
    // ぼくじょう
    const L = lot('x', 520, -1, 2980, 24, 12, 2);
    addPlace('farm', 'ちば ぼくじょう', 'ぼくじょう', '#5c940d', L);
    const b: Rect = [2912, 450, 3048, L.far - 1];
    reserved.push(b);
    areas.push({ r: b, color: '#b8d99a', label: 'ぼくじょう' });
    batch.add('park', grassMat, flatRect(b[0], b[1], b[2], b[3], 0.02, 12), false);
    const barn = boxParts(2940, 0, 470, 22, 8, 14, 4, 8);
    const red = std({ color: '#b03a2e', roughness: 0.8 });
    batch.add('barn', red, barn.side);
    const g = gableGeo(2940, 8, 470, 22, 14, 5, true);
    batch.add('roof:0', roofTiles[0], g.roof);
    batch.add('barnEnd', red, g.ends);
    const silo = new THREE.Mesh(new THREE.CylinderGeometry(3, 3, 16, 16), std({ color: '#ced4da', metalness: 0.4, roughness: 0.4 }));
    silo.position.set(2958, 8, 466);
    silo.castShadow = true;
    scene.add(silo);
    const cow = std({ color: '#f8f9fa', roughness: 0.8 });
    const cows: THREE.Matrix4[] = [];
    for (let i = 0; i < 9; i++) cows.push(M(2975 + r() * 60, 0.8, 462 + r() * 25, r() * 6));
    inst(scene, new THREE.BoxGeometry(0.9, 1.1, 2), cow, cows);
  }
  {
    const L = lot('x', 880, -1, 3140, 22, 14, 2);
    storeBuilding(L, 'x', -1, 3140, 26, 14, 7, '#e3e8ec', 'ちばの さかなや', '#0b7285');
    addPlace('sakana', 'ちばの さかなや', 'さかなや', '#0b7285', L);
  }
  // ---------------- とどけ先（ふやした ぶん） ----------------
  {
    // 越谷
    let L = lot('x', 260, -1, -330, 30, 16, 3);
    storeBuilding(L, 'x', -1, -330, 50, 40, 21, '#f1f3f5', 'こしがや びょういん', '#1971c2');
    addPlace('hospital', 'こしがや びょういん', 'びょういん', '#1971c2', L);
    L = lot('z', 200, 1, 170, 34, 22, 2);
    addPlace('gas', 'ガソリンスタンド', 'がそりん', '#e03131', L);
    {
      // ひさしと 給油機
      // 駐車場の 上に 大きな ひさし。給油機は とめる わくの りょうがわ
      const cx = (L.q[0] + L.q[2]) / 2;
      const dw = L.q[2] - L.q[0];
      const g = new THREE.Group();
      const roof = new THREE.Mesh(new THREE.BoxGeometry(dw - 2, 0.6, 30), std({ color: '#f8f9fa', roughness: 0.4 }));
      roof.position.set(0, 5.8, 0);
      const band = new THREE.Mesh(new THREE.BoxGeometry(dw - 1.8, 0.7, 30.2), glow(std({ color: '#e03131', emissive: '#e03131', emissiveIntensity: 0 }), 0.6));
      band.position.set(0, 5.75, 0);
      const under = new THREE.Mesh(new THREE.PlaneGeometry(dw - 3, 29).rotateX(Math.PI / 2), glow(std({ color: '#ffffff', emissive: '#fff8e0', emissiveIntensity: 0 }), 0.7));
      under.position.set(0, 5.48, 0);
      g.add(roof, band, under);
      const pumpM = std({ color: '#e9ecef', roughness: 0.4 });
      const nozzle = std({ color: '#e03131', roughness: 0.5 });
      for (const dz of [-10, 10]) {
        const isl = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.25, 4), std({ color: '#adb5bd', roughness: 0.8 }));
        isl.position.set(0, 0.12, dz);
        const pump = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.9, 1.4), pumpM);
        pump.position.set(0, 1.2, dz);
        const hose = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.3, 0.3), nozzle);
        hose.position.set(0, 1.5, dz + 0.3);
        const col = new THREE.Mesh(new THREE.BoxGeometry(0.5, 5.5, 0.5), steel);
        col.position.set(0, 2.75, dz + 1.6);
        g.add(isl, pump, hose, col);
      }
      g.position.set(cx, 0, 170);
      g.traverse((o) => ((o as THREE.Mesh).castShadow = o !== under));
      scene.add(g);
      storeBuilding(L, 'z', 1, 170, 22, 10, 4.2, '#f8f9fa', 'ガソリンスタンド', '#e03131');
      const st = signTex(512, 256, '#e03131', '#fff', [{ t: 'ガソリン', size: 90, y: 128 }]);
      const sg = new THREE.Mesh(new THREE.PlaneGeometry(3, 1.5), glow(std({ map: st, emissiveMap: st, emissive: '#fff', emissiveIntensity: 0 }), 0.8));
      sg.position.set(200 + 6, 6, 150);
      sg.rotation.y = -Math.PI / 2;
      const sp = new THREE.Mesh(new THREE.BoxGeometry(0.3, 6, 0.3), steel);
      sp.position.set(200 + 6.2, 3, 150);
      scene.add(sg, sp);
    }
    L = lot('x', 260, 1, 470, 40, 22, 3);
    storeBuilding(L, 'x', 1, 470, 70, 50, 10, '#e9ecef', 'ホームセンター', '#f08c00');
    addPlace('homecenter', 'ホームセンター', 'ほーむせんたー', '#f08c00', L);
    L = lot('z', -420, -1, -20, 24, 14, 2);
    storeBuilding(L, 'z', -1, -20, 26, 16, 8, '#f8f9fa', 'ゆうびんきょく', '#e03131');
    addPlace('post', 'こしがや ゆうびんきょく', 'ゆうびん', '#e03131', L);
    // 東京
    L = lot('z', -1500, -1, 2740, 26, 14, 2);
    storeBuilding(L, 'z', -1, 2740, 60, 40, 60, '#dee2e6', 'ホテル', '#862e9c');
    addPlace('hotel', 'とうきょう ホテル', 'ほてる', '#862e9c', L);
    L = lot('x', 2660, -1, -1100, 28, 16, 2);
    storeBuilding(L, 'x', -1, -1100, 60, 50, 30, '#f1f3f5', 'とうきょう びょういん', '#1971c2');
    addPlace('t-hospital', 'とうきょう びょういん', 'びょういん', '#1971c2', L);
    L = lot('x', 2980, 1, -1260, 24, 14, 2);
    storeBuilding(L, 'x', 1, -1260, 40, 30, 16, '#f8f9fa', 'とうきょう ゆうびんきょく', '#e03131');
    addPlace('t-post', 'とうきょう ゆうびんきょく', 'ゆうびん', '#e03131', L);
    // 千葉
    L = lot('z', 3060, -1, 700, 26, 14, 2);
    addPlace('yuenchi', 'ちば ゆうえんち', 'ゆうえんち', '#e64980', L);
    {
      const cx = 2980;
      const cz = 700;
      reserved.push([2912, 650, L.far - 1, 752]);
      areas.push({ r: [2912, 650, L.far - 1, 752], color: '#ffd8e8', label: 'ゆうえんち' });
      batch.add('park', grassMat, flatRect(2912, 650, L.far - 1, 752, 0.02, 12), false);
      // 観覧車（まわる）
      const wheel = new THREE.Group();
      const ring = new THREE.Mesh(new THREE.TorusGeometry(22, 0.5, 8, 48), std({ color: '#f8f9fa', metalness: 0.5, roughness: 0.3 }));
      wheel.add(ring);
      const cols = ['#e64980', '#4dabf7', '#ffd43b', '#69db7c', '#ff922b', '#9775fa'];
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        const sp2 = new THREE.Mesh(new THREE.BoxGeometry(0.25, 22, 0.25), steel);
        sp2.position.set(Math.cos(a) * 11, Math.sin(a) * 11, 0);
        sp2.rotation.z = a - Math.PI / 2;
        const cab = new THREE.Mesh(new THREE.BoxGeometry(2.2, 2.4, 2.2), std({ color: cols[i % cols.length], roughness: 0.5 }));
        cab.position.set(Math.cos(a) * 22, Math.sin(a) * 22 - 1.4, 0);
        cab.name = 'cab';
        wheel.add(sp2, cab);
      }
      wheel.position.set(cx - 30, 26, cz);
      wheel.rotation.y = Math.PI / 2;
      wheel.name = 'kanransha';
      scene.add(wheel);
      ferris = wheel;
      for (const dz of [-3, 3]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.8, 28, 0.8), steel);
        leg.position.set(cx - 30, 13, cz + dz);
        leg.rotation.x = dz > 0 ? -0.15 : 0.15;
        scene.add(leg);
      }
      // テント
      for (const [tx, tz, col] of [[2985, 670, '#e64980'], [3005, 730, '#4dabf7'], [2965, 735, '#ffd43b']] as [number, number, string][]) {
        const t = new THREE.Mesh(new THREE.ConeGeometry(6, 5, 12), std({ color: col, roughness: 0.6 }));
        t.position.set(tx, 2.5, tz);
        t.castShadow = true;
        scene.add(t);
      }
      const st = signTex(1024, 192, '#e64980', '#fff', [{ t: 'ちば ゆうえんち', size: 110, y: 100 }]);
      const gate = new THREE.Mesh(new THREE.PlaneGeometry(12, 2.2), glow(std({ map: st, emissiveMap: st, emissive: '#fff', emissiveIntensity: 0 }), 1));
      gate.position.set(L.far - 1.2, 6, 700);
      gate.rotation.y = Math.PI / 2;
      scene.add(gate);
    }
    L = lot('x', 640, -1, 3140, 30, 16, 3);
    storeBuilding(L, 'x', -1, 3140, 50, 34, 8, '#efe7d6', 'ちば スーパー', '#d9480f');
    addPlace('c-super', 'ちば スーパー', 'すーぱー', '#d9480f', L);
    L = lot('x', 520, -1, 3140, 26, 12, 2);
    storeBuilding(L, 'x', -1, 3140, 60, 26, 13, '#efede6', 'ちば しょうがっこう', '#2b8a3e');
    addPlace('c-school', 'ちば しょうがっこう', 'しょうがっこう', '#2b8a3e', L);
  }
  for (const p of places) p.town = towns.find((t) => p.spot.cx > t.r[0] && p.spot.cx < t.r[2] && p.spot.cz > t.r[1] && p.spot.cz < t.r[3])?.name ?? 'koshigaya';

  // ---------------- 高速道路（外環道） ----------------
  const strips: Strip[] = [];
  const tolls: Toll[] = [];
  const lampPos: THREE.Vector3[] = [];
  const onGroundRect = (x: number, z: number) => rects.some(([x0, z0, x1, z1]) => x > x0 - 1 && x < x1 + 1 && z > z0 - 1 && z < z1 + 1);
  const hwy = buildHighway(
    {
      scene, batch, glow, roadMat, concrete, steel,
      addNode: (x, z, yy) => addNode(x, z, yy),
      addEdge: (a, b, kind, pts, name) => {
        const p = new Path(pts);
        const e: REdge = { id: edges.length, a: a.id, b: b.id, axis: 'x', major: true, hw: kind === 'hwy' ? 8.6 : 3, lanes: 2, side: 0, len: p.len, name, kind, pts, oneway: true };
        edges.push(e);
        nodes[a.id].edges.push(e.id);
        nodes[b.id].edges.push(e.id);
      },
      onGround: onGroundRect,
      strips, tolls, lampPos, areas, reserved, tree, house, r,
    },
    nodeAt.get('-1340,2500')!,
    nodeAt.get('2900,640')!,
    { K1, K2, K3, K4 },
  );
  void HY;

  // ---------------- ふつうの 区画を うめる ----------------
  const fillTown = (T: TownCfg, zoneAt: (x: number, z: number) => 'center' | 'town' | 'city') => {
    const xh = (x: number) => (T.xmaj.includes(x) ? MAJOR.hw + MAJOR.side : MINOR.hw + MINOR.side);
    const zh = (z: number) => (T.zmaj.includes(z) ? MAJOR.hw + MAJOR.side : MINOR.hw + MINOR.side);
    const city = zoneAt(T.XS[0], T.ZS[0]) === 'city';
    for (let i = 0; i < T.XS.length - 1; i++)
      for (let j = 0; j < T.ZS.length - 1; j++) {
        const bx0 = T.XS[i] + xh(T.XS[i]) + 0.5;
        const bx1 = T.XS[i + 1] - xh(T.XS[i + 1]) - 0.5;
        const bz0 = T.ZS[j + 1] + zh(T.ZS[j + 1]) + 0.5;
        const bz1 = T.ZS[j] - zh(T.ZS[j]) - 0.5;
        blocks.push({ r: [bx0, bz0, bx1, bz1], kind: T.id });
        const front = (axis: Axis, along0: number, along1: number, sideFix: number, dir: number, face: Face) => {
          let a = along0 + 2;
          while (a < along1 - 8) {
            const wl = 10 + r() * 12;
            const dep = (city ? 18 : 13) + r() * 9;
            const b = Math.min(a + wl, along1 - 1);
            const zone = zoneAt(axis === 'z' ? sideFix : (a + b) / 2, axis === 'z' ? (a + b) / 2 : sideFix);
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
        for (let x = bx0 + 24; x < bx1 - 26; x += 15)
          for (let z = bz0 + 24; z < bz1 - 26; z += 16) {
            const q: Rect = [x, z, x + 13, z + 14];
            if (!freeRect(q)) continue;
            const roll = r();
            if (city) {
              if (roll < 0.7 && freeRect([x, z, x + 28, z + 30])) {
                const e = facade('office', officeWalls[Math.floor(r() * 2)]);
                reserved.push([x, z, x + 28, z + 30]);
                box(`f:${e.f.map.id}`, e.mat, x + 14, z + 15, 26, (6 + Math.floor(r() * 12)) * 3.5, 28, e.tw, e.th);
              }
            } else if (roll < 0.72) {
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
  };
  const isCenter = (x: number, z: number) => Math.hypot(x - RAIL_X, z - STATION_Z) < 280 || Math.abs(x) < 60 || Math.abs(z + 120) < 60;
  fillTown(TOWNS[0], (x, z) => (isCenter(x, z) ? 'center' : 'town'));
  fillTown(TOWNS[1], () => 'city');
  fillTown(TOWNS[2], (x, z) => (Math.abs(x - 3060) < 50 || Math.abs(z - 640) < 50 ? 'center' : 'town'));

  // ---------------- 道路工事 ----------------
  // 外がわの 車線（ひだり）を ふさぐ。車も トラックも となりの 車線へ
  const zones: { r: Rect; e: number; to: number }[] = [];
  const workers: THREE.Object3D[] = [];
  const boards: THREE.MeshStandardMaterial[] = [];
  // うごかない 小物を 材料ごとに まとめる（描く 回数を へらす）
  const bake = (o: THREE.Object3D, key: string) => {
    o.updateMatrixWorld(true);
    o.traverse((m) => {
      const mesh = m as THREE.Mesh;
      if (!mesh.isMesh) return;
      const mat = mesh.material as THREE.Material;
      batch.add(`${key}:${mat.uuid}`, mat, mesh.geometry.clone().applyMatrix4(mesh.matrixWorld), mesh.castShadow);
    });
  };
  {
    const coneM: THREE.Matrix4[] = [];
    const orange = std({ color: '#f08c00', roughness: 0.7 });
    const navy = std({ color: '#364fc7', roughness: 0.8 });
    const skin = std({ color: '#efc9a6', roughness: 0.7 });
    const helmM = std({ color: '#ffd43b', roughness: 0.5 });
    const flagM = std({ color: '#e03131', side: THREE.DoubleSide });
    const yb = std({ color: '#fab005', roughness: 0.5 });
    const dk = std({ color: '#343a40', roughness: 0.8 });
    const bt = canvasTex(256, 128, (g) => {
      g.fillStyle = '#111';
      g.fillRect(0, 0, 256, 128);
      g.fillStyle = '#ffd43b';
      for (let i = 0; i < 3; i++) {
        const x = 40 + i * 60;
        g.beginPath();
        g.moveTo(x, 30);
        g.lineTo(x + 40, 64);
        g.lineTo(x, 98);
        g.lineTo(x + 16, 98);
        g.lineTo(x + 56, 64);
        g.lineTo(x + 16, 30);
        g.fill();
      }
    });
    const boardM = std({ map: bt, emissiveMap: bt, emissive: '#fff', emissiveIntensity: 1, roughness: 0.6 });
    boards.push(boardM);
    const fenceT = canvasTex(256, 32, (g) => {
      for (let i = 0; i < 8; i++) {
        g.fillStyle = i % 2 ? '#ffffff' : '#e03131';
        g.beginPath();
        g.moveTo(i * 32, 32);
        g.lineTo(i * 32 + 32, 0);
        g.lineTo(i * 32 + 64, 0);
        g.lineTo(i * 32 + 32, 32);
        g.fill();
      }
    }, { repeat: true });
    fenceT.repeat.set(12, 1);
    const fenceM = std({ map: fenceT, roughness: 0.6 });
    const kojiT = canvasTex(208, 256, (g) => {
      g.fillStyle = '#ffd43b';
      g.fillRect(0, 0, 208, 256);
      g.strokeStyle = '#222';
      g.lineWidth = 10;
      g.strokeRect(8, 8, 192, 240);
      g.fillStyle = '#222';
      // はたらく 人の マーク
      g.beginPath();
      g.arc(104, 62, 20, 0, Math.PI * 2);
      g.fill();
      g.fillRect(86, 86, 36, 54);
      g.fillRect(70, 136, 68, 10);
      g.save();
      g.translate(130, 96);
      g.rotate(-0.6);
      g.fillRect(0, -6, 46, 12);
      g.restore();
      g.font = '900 52px sans-serif';
      g.textAlign = 'center';
      g.fillStyle = '#c92a2a';
      g.fillText('工事中', 104, 210);
    });
    const kojiM = std({ map: kojiT, roughness: 0.6 });
    // axis: 道の 向き、line: 道の 線、a0..a1: 工事の はんい、dir: 車が すすむ 向き（+1 / -1）
    const work = (axis: Axis, line: number, a0: number, a1: number, dir: 1 | -1) => {
      const e = edgeOn(axis, line, (a0 + a1) / 2);
      const A = nodes[e.a];
      const B = nodes[e.b];
      const ca = axis === 'z' ? A.z : A.x;
      const cb = axis === 'z' ? B.z : B.x;
      const to = (cb - ca) * dir > 0 ? B : A;
      // すすむ 向き d と 左 (dz,-dx)
      const dx = axis === 'x' ? dir : 0;
      const dz = axis === 'z' ? dir : 0;
      const lx = dz;
      const lz = -dx;
      const o0 = LANE + 0.15;
      const o1 = e.hw - 0.15;
      const r: Rect = axis === 'z'
        ? [Math.min(line + lx * o0, line + lx * o1), a0, Math.max(line + lx * o0, line + lx * o1), a1]
        : [a0, Math.min(line + lz * o0, line + lz * o1), a1, Math.max(line + lz * o0, line + lz * o1)];
      zones.push({ r, e: e.id, to: to.id });
      const cx = (r[0] + r[2]) / 2;
      const cz = (r[1] + r[3]) / 2;
      const along = (x: number, z: number, k: number) => [x + dx * k, z + dz * k] as const;
      const len = a1 - a0;
      // コーン（4つの ふち）
      for (let k = 0; k <= len + 0.01; k += 2.4) {
        for (const side of [o0 - 0.1, o1]) {
          const bx = axis === 'z' ? line + lx * side : a0 + k;
          const bz = axis === 'z' ? a0 + k : line + lz * side;
          coneM.push(M(bx, 0, bz));
        }
      }
      // 来る がわの ななめの コーン（すこし 手前から）
      const start = dir > 0 ? a0 : a1;
      for (let i = 1; i <= 5; i++) {
        const t = i / 5;
        const side = o1 - (o1 - o0) * t;
        const [bx, bz] = along(axis === 'z' ? line + lx * side : start, axis === 'z' ? start : line + lz * side, -(6 - i * 1.2) - 0.5);
        coneM.push(M(bx, 0, bz));
      }
      // 矢印の 板（来る 車の ほうを むく。運転手から 見て 右むきの 矢印）
      const sg = new THREE.Group();
      const board = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 1.2), boardM);
      board.position.set(0, 1.7, 0);
      const frame = new THREE.Mesh(new THREE.BoxGeometry(2.5, 1.3, 0.08), dk);
      frame.position.set(0, 1.7, -0.05);
      const stand = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.1, 0.12), steel);
      stand.position.set(0, 0.55, -0.05);
      sg.add(board, frame, stand);
      const [bx, bz] = along(axis === 'z' ? cx : start, axis === 'z' ? start : cz, 1.2);
      sg.position.set(bx, 0, bz);
      sg.rotation.y = Math.atan2(-dx, -dz);
      bake(sg, 'work');
      // 赤と 白の さく（車線の がわと 来る がわ）
      const fence = new THREE.Group();
      const fl = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.32, len), fenceM);
      fl.position.set(0, 0.75, 0);
      const fl2 = fl.clone();
      fl2.position.y = 0.3;
      fence.add(fl, fl2);
      for (let k = 0; k <= len; k += 4) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.95, 0.08), dk);
        leg.position.set(0, 0.47, -len / 2 + k);
        fence.add(leg);
      }
      if (axis === 'z') fence.position.set(line + lx * (o0 - 0.1), 0, cz);
      else {
        fence.position.set(cx, 0, line + lz * (o0 - 0.1));
        fence.rotation.y = Math.PI / 2;
      }
      bake(fence, 'work');
      // 手前の 「工事中」の 看板（道の はし）
      const [kx, kz] = along(axis === 'z' ? line + lx * (o1 + 1.2) : start, axis === 'z' ? start : line + lz * (o1 + 1.2), -34);
      const kg = new THREE.Group();
      const kb = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 1.6), kojiM);
      kb.position.y = 1.6;
      const kp = new THREE.Mesh(new THREE.BoxGeometry(1.36, 1.66, 0.06), dk);
      kp.position.set(0, 1.6, -0.04);
      const ks = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.8, 0.1), steel);
      ks.position.set(0, 0.4, -0.05);
      kg.add(kb, kp, ks);
      kg.position.set(kx, 0, kz);
      kg.rotation.y = Math.atan2(-dx, -dz);
      bake(kg, 'work');
      // はたらく 人（旗を ふる）
      for (const k of [0.2, 0.75]) {
        const p = new THREE.Group();
        const body = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.75, 0.3), orange);
        body.position.y = 1.05;
        const legs = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.68, 0.25), navy);
        legs.position.y = 0.34;
        const head = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 8), skin);
        head.position.y = 1.62;
        const helm = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), helmM);
        helm.position.y = 1.66;
        const arm = new THREE.Group();
        arm.position.set(0.3, 1.32, 0);
        const stick = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.85, 0.05), steel);
        stick.position.y = 0.42;
        const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.35), flagM);
        flag.position.set(0.26, 0.7, 0);
        arm.add(stick, flag);
        p.add(body, legs, head, helm, arm);
        const wa = a0 + len * k;
        p.position.set(axis === 'z' ? cx : wa, 0, axis === 'z' ? wa : cz);
        // 道の まんなかを むく
        p.rotation.y = Math.atan2(-lx, -lz);
        p.traverse((o) => ((o as THREE.Mesh).castShadow = true));
        scene.add(p);
        workers.push(arm);
      }
      // ショベルカー（工事の まんなか）
      const ex = new THREE.Group();
      const base = new THREE.Mesh(new THREE.BoxGeometry(2, 0.8, 3), dk);
      base.position.y = 0.4;
      const cab = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.6, 1.8), yb);
      cab.position.set(0, 1.6, 0.4);
      const boom = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.35, 3.2), yb);
      boom.position.set(0.4, 2.3, -1.6);
      boom.rotation.x = -0.55;
      const bucket = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.6, 0.6), dk);
      bucket.position.set(0.4, 1.0, -3.0);
      ex.add(base, cab, boom, bucket);
      ex.position.set(cx, 0, cz);
      ex.rotation.y = Math.atan2(-dx, -dz);
      ex.traverse((o) => ((o as THREE.Mesh).castShadow = true));
      bake(ex, 'work');
      // 工事の 地面（すこし 色を かえる）
      batch.add('lot', lotMat, flatRect(r[0], r[1], r[2], r[3], 0.03, 6), false);
    };
    work('z', 0, -255, -215, -1); // 越谷：日光街道（北へ）
    work('x', -120, 290, 330, 1); // 越谷：県道（東へ）
    work('x', 2820, -1460, -1420, 1); // 東京：大通り（東へ）
    work('z', 3060, 800, 840, 1); // 千葉：大通り（南へ）
    const coneGeo = new THREE.ConeGeometry(0.22, 0.75, 12).translate(0, 0.375, 0);
    inst(scene, coneGeo, std({ color: '#ff6b00', roughness: 0.6 }), coneM);
  }

  // ---------------- バス停 ----------------
  const busStops: { e: number; to: number; s: number }[] = [];
  {
    const roofM = std({ color: '#eef1f4', metalness: 0.2, roughness: 0.45 });
    const frameM = std({ color: '#3b4a5a', metalness: 0.5, roughness: 0.4 });
    const pane = std({ color: '#c7dbe6', transparent: true, opacity: 0.45, roughness: 0.1, depthWrite: false });
    const signT = signTex(128, 128, '#1c7ed6', '#fff', [{ t: 'バス', size: 46, y: 66 }]);
    const signM = std({ map: signT, roughness: 0.5 });
    const benchM = std({ color: '#8d6e63', roughness: 0.8 });
    const adT = signTex(128, 192, '#1971c2', '#fff', [{ t: 'バス', size: 44, y: 70 }, { t: 'のりば', size: 34, y: 130 }]);
    const adM = glow(std({ map: adT, emissiveMap: adT, emissive: '#fff', emissiveIntensity: 0, roughness: 0.5 }), 0.8);
    for (const e of edges) {
      if (e.kind !== 'road' || !e.major || e.len < 150) continue;
      const A = nodes[e.a];
      const B = nodes[e.b];
      if (!A.town || !B.town) continue;
      for (const [from, to] of [[A, B], [B, A]]) {
        const s = e.len * 0.55;
        const dx = (to.x - from.x) / e.len;
        const dz = (to.z - from.z) / e.len;
        // 左がわ（車が 走る がわ）
        const lx = dz;
        const lz = -dx;
        const off = e.hw + e.side / 2 + 0.2;
        const px = from.x + dx * s + lx * off;
        const pz = from.z + dz * s + lz * off;
        // お店の 入口・線路・センターの 門の 近くは やめる
        if (places.some((p) => Math.hypot(p.entry[0] - px, p.entry[1] - pz) < 24)) continue;
        if (Math.abs(px - RAIL_X) < 16) continue;
        if (zones.some((zn) => px > zn.r[0] - 45 && px < zn.r[2] + 45 && pz > zn.r[1] - 45 && pz < zn.r[3] + 45)) continue;
        if (px > -10 && px < 20 && pz > 280 && pz < 420) continue;
        busStops.push({ e: e.id, to: to.id, s });
        const g = new THREE.Group();
        // ローカル： +x が 道と 反対がわ、z が 道に そって
        const r1 = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.2, 4.4), roofM);
        r1.position.set(0.1, 2.6, 0);
        const r2 = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.08, 4.46), frameM);
        r2.position.set(0.1, 2.48, 0);
        const back = new THREE.Mesh(new THREE.BoxGeometry(0.05, 2.0, 2.6), pane);
        back.position.set(0.75, 1.3, -0.7);
        // はしの 看板（夜は 光る）
        const ad = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.0, 1.3), frameM);
        ad.position.set(0.75, 1.3, 1.45);
        const adF = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.7), adM);
        adF.position.set(0.68, 1.3, 1.45);
        adF.rotation.y = -Math.PI / 2;
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2.5, 0.1), frameM);
        post.position.set(0.72, 1.25, -2.1);
        const post2 = post.clone();
        post2.position.z = 2.1;
        const bench = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.45, 2.6), benchM);
        bench.position.set(0.4, 0.23, 0);
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.6, 8), steel);
        pole.position.set(-0.6, 1.3, 2.8);
        const sg = new THREE.Mesh(new THREE.CircleGeometry(0.36, 20), signM);
        sg.position.set(-0.6, 2.7, 2.83);
        const sg2 = sg.clone();
        sg2.rotation.y = Math.PI;
        sg2.position.z = 2.77;
        g.add(r1, r2, back, ad, adF, post, post2, bench, pole, sg, sg2);
        g.position.set(px, 0.16, pz);
        // ローカル +x を 道と 反対がわ（lx,lz）に、+z を すすむ 向きと 反対に
        g.rotation.y = Math.atan2(dx, dz);
        g.traverse((o) => ((o as THREE.Mesh).castShadow = o !== back));
        bake(g, 'bus');
      }
    }
  }

  // ---------------- 電柱・電線・街灯・街路樹・信号 ----------------
  const poleM: THREE.Matrix4[] = [];
  const armM: THREE.Matrix4[] = [];
  const lampPoleM: THREE.Matrix4[] = [];
  const lampHeadM: THREE.Matrix4[] = [];
  const wirePts: number[] = [];
  const fenceM: THREE.Matrix4[] = [];
  const driveRects = () => rects;
  const onDrive = (x: number, z: number) => driveRects().some(([x0, z0, x1, z1]) => x > x0 - 0.3 && x < x1 + 0.3 && z > z0 - 0.3 && z < z1 + 0.3);
  for (const e of edges) {
    if (e.kind !== 'road') continue;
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
      if (e.kind !== 'road') continue;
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
  const groundAt = (x: number, z: number) => {
    if (zones.some((zn) => x > zn.r[0] - 0.4 && x < zn.r[2] + 0.4 && z > zn.r[1] - 0.4 && z < zn.r[3] + 0.4)) return false;
    const a = grid.get(`${Math.floor(x / CELL)},${Math.floor(z / CELL)}`);
    if (!a) return false;
    const tol = 0.35;
    return a.some((q) => x >= q[0] - tol && x <= q[2] + tol && z >= q[1] - tol && z <= q[3] + tol);
  };
  // 高速・ランプの 線を 区分けして おく
  const sgrid = new Map<string, [number, number][]>();
  strips.forEach((st, si) => {
    for (let i = 0; i < st.path.pts.length - 1; i++) {
      const [ax, az] = st.path.pts[i];
      const [bx, bz] = st.path.pts[i + 1];
      const pad = st.hw + 2;
      for (let cx = Math.floor((Math.min(ax, bx) - pad) / CELL); cx <= Math.floor((Math.max(ax, bx) + pad) / CELL); cx++)
        for (let cz = Math.floor((Math.min(az, bz) - pad) / CELL); cz <= Math.floor((Math.max(az, bz) + pad) / CELL); cz++) {
          const k = `${cx},${cz}`;
          let a = sgrid.get(k);
          if (!a) sgrid.set(k, (a = []));
          a.push([si, i]);
        }
    }
  });
  const surfaceY = (x: number, z: number, cy: number): number | null => {
    let best: number | null = null;
    let bd = 3;
    if (Math.abs(cy) < 3 && groundAt(x, z)) {
      best = 0;
      bd = Math.abs(cy);
    }
    const cand = sgrid.get(`${Math.floor(x / CELL)},${Math.floor(z / CELL)}`);
    if (cand)
      for (const [si, i] of cand) {
        const st = strips[si];
        const near = st.path.nearest(x, z, i, i + 1);
        if (near.d > st.hw + 0.35) continue;
        const yy = st.y(near.s);
        const d = Math.abs(yy - cy);
        if (d < bd) {
          bd = d;
          best = yy;
        }
      }
    return best;
  };
  const drivable = (x: number, z: number) => surfaceY(x, z, 0) !== null;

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
    if (ferris) {
      ferris.rotation.z = t * 0.05;
      ferris.children.forEach((o) => {
        if (o.name === 'cab') o.rotation.z = -t * 0.05;
      });
    }
    workers.forEach((a, i) => (a.rotation.z = Math.sin(t * 3 + i) * 0.6));
    const blink = Math.floor(t * 2) % 2 ? 1.4 : 0.15;
    for (const b of boards) b.emissiveIntensity = blink;
  };
  const dry = { r: roadMat.roughness, c: roadMat.color.clone(), w: walkMat.roughness };
  const setWet = (k: number) => {
    roadMat.roughness = dry.r + (0.28 - dry.r) * k;
    roadMat.metalness = 0.12 * k;
    roadMat.color.copy(dry.c).multiplyScalar(1 - 0.3 * k);
    walkMat.roughness = dry.w + (0.35 - dry.w) * k;
  };
  const setNight = (k: number) => {
    for (const n of night) n.m.emissiveIntensity = n.on * k;
  };

  // さいしょは センターの まえ
  const start = { x: 70, z: 300, yaw: 0 };
  return { nodes, edges, places, depot, start, drivable, surfaceY, hwy, tolls, towns, busStops, zones, setWet, light, stopOffset, update, setNight, lampPos, bounds, blocks, rail, lake, train, areas };
}
