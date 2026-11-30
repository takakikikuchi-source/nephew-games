// こしがや運送 にっぽん便
import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import { Sound } from './audio';
import { findRoute, guide, MapView, nearestEdge, type Route } from './navi';
import { HwyTraffic, Traffic, type Obstacle } from './traffic';
import { carLights, carMesh, freeze, makeTruck, TRUCK, TRUCK_DIMS, type TruckSize } from './vehicles';
import { buildWorld, TOWN_NAMES, type Axis, type Place, type RNode } from './world';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const view = $('view');
const canvas = $<HTMLCanvasElement>('c');

// ---------------- 描く しくみ ----------------
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
let pixelRatio = Math.min(window.devicePixelRatio || 1, 1.75);
renderer.setPixelRatio(pixelRatio);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.shadowMap.autoUpdate = false;
renderer.info.autoReset = false;
const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());

const scene = new THREE.Scene();
scene.fog = new THREE.Fog('#c6d4e0', 150, 900);
const sky = new Sky();
sky.scale.setScalar(9000);
scene.add(sky);
const hemi = new THREE.HemisphereLight('#dbe8ff', '#5a5446', 0.45);
scene.add(hemi);
const sun = new THREE.DirectionalLight('#fff1dc', 2.6);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { near: 1, far: 420, left: -75, right: 75, top: 75, bottom: -75 });
sun.shadow.bias = -0.0005;
sun.shadow.normalBias = 0.04;
scene.add(sun, sun.target);
const pmrem = new THREE.PMREMGenerator(renderer);
let envRT: THREE.WebGLRenderTarget | null = null;

const world = buildWorld(scene, aniso);
let truck = makeTruck();
let truckSize: TruckSize = '2t';
truck.cockpit.traverse((o) => o.layers.set(1));
scene.add(truck.group);
// センターに とまっている 仲間の トラック（1ばんと 4ばん）
for (const k of [0, 3]) {
  const t = makeTruck();
  t.group.remove(t.headLight, t.headLight.target);
  t.cockpit.visible = false;
  t.group.position.set(world.depot[k].spot.cx, 0, world.depot[k].spot.cz);
  t.group.rotation.y = Math.PI / 2;
  scene.add(freeze(t.group));
}
const traffic = new Traffic(scene, world, 30, world.start.x, world.start.z);
const hwyTraffic = new HwyTraffic(scene, world.hwy, 16);
truck.group.rotation.order = 'YXZ';
const police = carMesh('police', '#fff');
police.visible = false;
scene.add(police);
const barMat = (police.getObjectByName('bar') as THREE.Mesh).material as THREE.MeshStandardMaterial;

// 夜の 街灯（近くの 4本だけ 本当に 光らせる）
const streetLights = Array.from({ length: 4 }, () => {
  const l = new THREE.PointLight('#ffd9a0', 0, 26, 1.7);
  scene.add(l);
  return l;
});

// ---------------- カメラ・ミラー・バックモニター ----------------
const cam = new THREE.PerspectiveCamera(70, 1, 0.2, 1600);
const mirL = new THREE.PerspectiveCamera(30, 0.75, 0.4, 260);
const mirR = new THREE.PerspectiveCamera(30, 0.75, 0.4, 260);
const rearCam = new THREE.PerspectiveCamera(78, 1.6, 0.2, 90);
const mirC = new THREE.PerspectiveCamera(18, 3.4, 0.5, 240); // デジタルミラー（うしろの カメラ）
const rtOpts = { type: THREE.HalfFloatType };
const rtL = new THREE.WebGLRenderTarget(128, 170, rtOpts);
const rtR = new THREE.WebGLRenderTarget(128, 170, rtOpts);
const rtB = new THREE.WebGLRenderTarget(320, 200, rtOpts);
const rtC = new THREE.WebGLRenderTarget(320, 96, rtOpts);
const oScene = new THREE.Scene();
const oCam = new THREE.OrthographicCamera(0, 1, 0, -1, -1, 1);
const flipGeo = new THREE.PlaneGeometry(1, 1);
{
  const uv = flipGeo.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setX(i, 1 - uv.getX(i));
}
const quad = (rt: THREE.WebGLRenderTarget) => {
  const m = new THREE.Mesh(flipGeo, new THREE.MeshBasicMaterial({ map: rt.texture, depthTest: false, depthWrite: false }));
  oScene.add(m);
  return m;
};
const qL = quad(rtL);
const qR = quad(rtR);
const qB = quad(rtB);
const qC = quad(rtC);
const elL = $('mirL');
const elR = $('mirR');
const elB = $('backmon');
const elC = $('mirC');

let W = 1;
let H = 1;
type R4 = { x: number; y: number; w: number; h: number };
function place(el: HTMLElement, q: THREE.Mesh, r: R4, rt: THREE.WebGLRenderTarget, c: THREE.PerspectiveCamera): void {
  Object.assign(el.style, { left: `${r.x - 5}px`, top: `${r.y - 5}px`, width: `${r.w + 10}px`, height: `${r.h + 10}px` });
  q.position.set(r.x + r.w / 2, -(r.y + r.h / 2), 0);
  q.scale.set(r.w, r.h, 1);
  const k = Math.min(pixelRatio, 1.6);
  rt.setSize(Math.max(32, Math.round(r.w * k)), Math.max(32, Math.round(r.h * k)));
  c.aspect = r.w / r.h;
  c.updateProjectionMatrix();
}
function layout(): void {
  W = view.clientWidth;
  H = view.clientHeight;
  renderer.setSize(W, H, false);
  cam.aspect = W / H;
  const hf = THREE.MathUtils.degToRad(camMode === 0 ? 76 : 68);
  cam.fov = THREE.MathUtils.clamp(THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(hf / 2) / cam.aspect)), 45, 98);
  cam.updateProjectionMatrix();
  oCam.right = W;
  oCam.bottom = -H;
  oCam.updateProjectionMatrix();
  // サイドミラー： 小さめで 景色の 下の すみ（前の 道を かくさない）
  const mw = THREE.MathUtils.clamp(W * 0.14, 50, 92);
  const mh = mw * 1.3;
  const my = H - mh - 10;
  place(elL, qL, { x: 8, y: my, w: mw, h: mh }, rtL, mirL);
  place(elR, qR, { x: W - 8 - mw, y: my, w: mw, h: mh }, rtR, mirR);
  const bw = Math.min(W * 0.52, 340);
  const bh = bw * 0.62;
  place(elB, qB, { x: (W - bw) / 2, y: H - bh - 10, w: bw, h: bh }, rtB, rearCam);
  // デジタルミラー（上の まん中）。ナビの 矢印は その 下
  const cw = THREE.MathUtils.clamp(W * 0.42, 150, 300);
  const ch = cw / 3.4;
  place(elC, qC, { x: (W - cw) / 2, y: 10, w: cw, h: ch }, rtC, mirC);
  // ボタンは デジタルミラーの 左右に おさめる
  const side = `${Math.max(90, (W - cw) / 2 - 14)}px`;
  $('tbL').style.width = side;
  $('tbR').style.width = side;
  $('banner').style.top = `${10 + ch + 14}px`;
  if (map.open) map.show();
}

// ---------------- 時間（昼・夕方・夜） ----------------
const TIMES = [
  { name: '昼', el: 52, az: 0.5, sunC: '#fff1dc', sunI: 2.7, hemi: 0.5, env: 0.5, exp: 0.55, fog: '#c6d4e0', fn: 160, ff: 950, night: 0, turb: 3.5, ray: 1.3, rain: 0 },
  { name: '雨', el: 45, az: 0.5, sunC: '#d5dce4', sunI: 0.55, hemi: 0.75, env: 0.45, exp: 0.62, fog: '#98a3ae', fn: 30, ff: 430, night: 0.3, turb: 10, ray: 0.4, rain: 1 },
  { name: '夕方', el: 4, az: -1.85, sunC: '#ffad6e', sunI: 1.9, hemi: 0.2, env: 0.3, exp: 0.58, fog: '#d69b7c', fn: 120, ff: 760, night: 0.65, turb: 6, ray: 2.2, rain: 0 },
  { name: '夜', el: -14, az: -2.4, sunC: '#8aa4d6', sunI: 0.16, hemi: 0.05, env: 0.06, exp: 0.6, fog: '#070b16', fn: 40, ff: 380, night: 1, turb: 2, ray: 0.6, rain: 0 },
  { name: '夜の雨', el: -14, az: -2.4, sunC: '#8aa4d6', sunI: 0.1, hemi: 0.06, env: 0.05, exp: 0.62, fog: '#0b0f17', fn: 20, ff: 260, night: 1, turb: 2, ray: 0.6, rain: 1 },
];
let raining = 0;
const TIME_ICON = ['☀️', '☔', '🌇', '🌙', '🌧️'];
function setBtn(id: string, icon: string, label: string): void {
  const b = $(id);
  b.querySelector('b')!.textContent = icon;
  b.querySelector('small')!.textContent = label;
}
let timeIdx = 0;
let lights = false;
const sunDir = new THREE.Vector3();
function applyTime(i: number): void {
  timeIdx = i;
  const t = TIMES[i];
  const el = THREE.MathUtils.degToRad(t.el);
  sunDir.set(Math.sin(t.az) * Math.cos(el), Math.sin(el), Math.cos(t.az) * Math.cos(el));
  const u = sky.material.uniforms;
  u.turbidity.value = t.turb;
  u.rayleigh.value = t.ray;
  u.mieCoefficient.value = 0.004;
  u.mieDirectionalG.value = 0.82;
  u.sunPosition.value.copy(sunDir);
  const envScene = new THREE.Scene();
  if (t.rain) envScene.background = new THREE.Color(t.night > 0.5 ? '#141820' : '#a7b0ba');
  else {
    const es = new Sky();
    es.scale.setScalar(1000);
    Object.assign(es.material.uniforms.sunPosition.value, sunDir);
    es.material.uniforms.turbidity.value = t.turb;
    es.material.uniforms.rayleigh.value = t.ray;
    envScene.add(es);
  }
  // 雨の 日は くもり空（空は 霧の 色）
  sky.visible = !t.rain;
  scene.background = t.rain ? new THREE.Color(t.fog) : null;
  raining = t.rain;
  world.setWet(t.rain);
  rainMat.color.set(t.night > 0.5 ? '#6f7b88' : '#c9d3dd');
  rainLines.visible = !!t.rain;
  sound.setRain(t.rain ? (t.night > 0.5 ? 0.8 : 1) : 0);
  envRT?.dispose();
  envRT = pmrem.fromScene(envScene);
  scene.environment = envRT.texture;
  scene.environmentIntensity = t.env;
  sun.color.set(t.sunC);
  sun.intensity = t.sunI;
  hemi.intensity = t.hemi;
  const fog = scene.fog as THREE.Fog;
  fog.color.set(t.fog);
  fog.near = t.fn;
  fog.far = t.ff;
  renderer.toneMappingExposure = t.exp;
  world.setNight(t.night);
  for (const l of streetLights) l.intensity = t.night > 0.5 ? 110 * t.night : 0;
  lights = t.night > 0.5 || t.rain > 0;
  truck.headLight.intensity = t.night > 0.9 ? 320 : lights ? 160 : 0;
  carLights.set(lights);
  setBtn('bTime', TIME_ICON[i], t.name);
}

// ---------------- 雨 ----------------
const RAIN_N = 1600;
const rainPos = new Float32Array(RAIN_N * 6);
const rainGeo = new THREE.BufferGeometry();
rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
const rainMat = new THREE.LineBasicMaterial({ color: '#c9d3dd', transparent: true, opacity: 0.5 });
const rainLines = new THREE.LineSegments(rainGeo, rainMat);
rainLines.frustumCulled = false;
rainLines.visible = false;
scene.add(rainLines);
const RB = 26; // 雨の はこの 半分の 大きさ
for (let i = 0; i < RAIN_N; i++) {
  rainPos[i * 6] = (Math.random() * 2 - 1) * RB;
  rainPos[i * 6 + 1] = Math.random() * 24;
  rainPos[i * 6 + 2] = (Math.random() * 2 - 1) * RB;
}
function updateRain(dt: number): void {
  if (!raining) return;
  const cx = cam.position.x;
  const cy = cam.position.y;
  const cz = cam.position.z;
  const fall = 15 * dt;
  for (let i = 0; i < RAIN_N; i++) {
    const k = i * 6;
    let x = rainPos[k];
    let y = rainPos[k + 1] - fall;
    let z = rainPos[k + 2];
    if (x - cx > RB) x -= RB * 2;
    else if (x - cx < -RB) x += RB * 2;
    if (z - cz > RB) z -= RB * 2;
    else if (z - cz < -RB) z += RB * 2;
    if (y < cy - 6) y += 24;
    else if (y > cy + 18) y -= 24;
    rainPos[k] = x;
    rainPos[k + 1] = y;
    rainPos[k + 2] = z;
    rainPos[k + 3] = x + 0.04;
    rainPos[k + 4] = y + 0.75;
    rainPos[k + 5] = z;
  }
  rainGeo.getAttribute('position').needsUpdate = true;
}
// まどの 水てきと ワイパー（運転席の 景色の ときだけ）
const wetEl = $('wet');
const wipers = [$('wiper1'), $('wiper2')];
const drops: { el: HTMLElement; x: number; y: number }[] = [];
let dropT = 0;
let wipeA = -1.4;
function updateWipers(dt: number, time: number): void {
  const on = !!raining && camMode === 0 && started;
  wetEl.hidden = !on;
  if (!on) {
    for (const d of drops) d.el.remove();
    drops.length = 0;
    return;
  }
  // 水てきが ふえる（走ると すこし 多い）
  dropT -= dt * (1 + Math.min(1, Math.abs(T.v) / 10));
  while (dropT < 0 && drops.length < 70) {
    dropT += 0.07;
    const el = document.createElement('i');
    const x = Math.random();
    const y = Math.random() * 0.92;
    const sz = 4 + Math.random() * 8;
    Object.assign(el.style, { left: `${x * 100}%`, top: `${y * 100}%`, width: `${sz}px`, height: `${sz * (1 + Math.random() * 0.4)}px` });
    wetEl.appendChild(el);
    drops.push({ el, x, y });
  }
  dropT = Math.max(dropT, -0.5);
  // ワイパー（下の 2か所を 中心に いったり きたり）
  const prev = wipeA;
  const ph = (time % 1.7) / 1.7;
  wipeA = ph < 0.42 ? -1.35 + (ph / 0.42) * 2.6 : ph < 0.84 ? 1.25 - ((ph - 0.42) / 0.42) * 2.6 : -1.35;
  const piv = [0.24, 0.66];
  for (let i = 0; i < 2; i++) wipers[i].style.transform = `rotate(${wipeA}rad)`;
  const lo = Math.min(prev, wipeA);
  const hi = Math.max(prev, wipeA);
  if (hi - lo < 1e-3) return;
  for (let j = drops.length - 1; j >= 0; j--) {
    const d = drops[j];
    const hit = piv.some((px) => {
      const dx = (d.x - px) * W;
      const dy = (1 - d.y) * H;
      const a = Math.atan2(dx, dy);
      return Math.hypot(dx, dy) < H * 0.74 && a >= lo && a <= hi;
    });
    if (hit) {
      d.el.remove();
      drops.splice(j, 1);
    }
  }
}

// ---------------- トラックの 状態 ----------------
type Gear = 'P' | 'R' | 'D';
const T = { x: world.start.x, z: world.start.z, y: 0, pitch: 0, yaw: world.start.yaw, v: 0, gear: 'P' as Gear, wheelDeg: 0, acc: false, brk: false, blink: null as null | 'L' | 'R', blinkT: 0, blinkYaw: 0, shake: 0, odo: 12873.4 };
const keys: Record<string, boolean> = {};
let camMode = 0; // 0 運転席 1 うしろから
const sound = new Sound();
let started = false;

// 走れるか しらべて、走れるなら 前と うしろの 高さを かえす
function footprint(x: number, z: number, yaw: number): { yf: number; yr: number } | null {
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  let yf = 0;
  let yr = 0;
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1], [-1, 0], [1, 0]]) {
    const lx = sx * TRUCK.halfW;
    const lz = sz * TRUCK.halfL;
    const yy = world.surfaceY(x + lx * c + lz * s, z - lx * s + lz * c, T.y + (sz < 0 ? Math.sin(T.pitch) : sz > 0 ? -Math.sin(T.pitch) : 0) * TRUCK.halfL);
    if (yy === null) return null;
    if (sz < 0) yf += yy / 2;
    if (sz > 0) yr += yy / 2;
  }
  return { yf, yr };
}
// トラックの 四すみ
function corners(): [number, number][] {
  const c = Math.cos(T.yaw);
  const s = Math.sin(T.yaw);
  return [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([sx, sz]) => [T.x + sx * TRUCK.halfW * c + sz * TRUCK.halfL * s, T.z - sx * TRUCK.halfW * s + sz * TRUCK.halfL * c]);
}

// ---------------- 信号を まもれたか ----------------
function signalAhead(): { node: RNode; axis: Axis; dist: number } | null {
  if (T.y > 2) return null;
  const ne = nearestEdge(world, T.x, T.z, T.y);
  const e = ne.e;
  if (e.kind !== 'road' || ne.d > e.hw + 1) return null;
  const A = world.nodes[e.a];
  const B = world.nodes[e.b];
  const fx = -Math.sin(T.yaw);
  const fz = -Math.cos(T.yaw);
  const along = ((B.x - A.x) * fx + (B.z - A.z) * fz) / e.len;
  if (Math.abs(along) < 0.75) return null;
  const n = along > 0 ? B : A;
  if (!n.sig) return null;
  const c = e.axis === 'z' ? n.z : n.x;
  const tc = e.axis === 'z' ? T.z : T.x;
  return { node: n, axis: e.axis, dist: Math.abs(c - tc) - TRUCK.halfL - world.stopOffset(n, e.axis) };
}
let prevSig: { node: RNode; dist: number } | null = null;
let praisedNode: RNode | null = null;

// ---------------- パトカー ----------------
const trail: THREE.Vector3[] = [];
const P = { state: 'off' as 'off' | 'chase' | 'talk', idx: 0, t: 0 };
function policeStart(): void {
  if (P.state !== 'off' || trail.length < 30) return;
  P.state = 'chase';
  P.idx = Math.max(0, trail.length - 1 - 80);
  P.t = 0;
  police.visible = true;
  job.signalOk = false;
  sound.setSiren(true);
  toast('パトカーが きたよ！<small>赤信号で すすんじゃった。はしに よって とまろう</small>', 4);
}
function updatePolice(dt: number): void {
  if (P.state === 'off') return;
  P.t += dt;
  barMat.emissiveIntensity = Math.floor(P.t * 6) % 2 ? 4 : 0.2;
  const last = trail.length - 1;
  if (P.state === 'chase') {
    const keep = last - 16;
    const spd = THREE.MathUtils.clamp(Math.abs(T.v) + 6, 6, 22);
    P.idx = Math.min(keep, P.idx + (spd * dt) / 0.6);
    const near = (last - P.idx) * 0.6;
    sound.setSiren(true, THREE.MathUtils.clamp(1.4 - near / 60, 0.3, 1.2));
    if (Math.abs(T.v) < 0.3 && near < 16) {
      P.state = 'talk';
      P.t = 0;
      sound.setSiren(false);
      toast('おまわりさん「赤信号は とまろうね。<br>きを つけて いってらっしゃい！」', 5);
    }
  } else if (P.state === 'talk' && P.t > 5.5) {
    P.state = 'off';
    police.visible = false;
    barMat.emissiveIntensity = 0;
    toast('パトカーは もどって いったよ', 2);
  }
  const i0 = Math.max(0, Math.floor(P.idx));
  const i1 = Math.min(last, i0 + 1);
  const a = trail[i0];
  const b = trail[i1];
  if (!a || !b) return;
  const k = P.idx - i0;
  police.position.set(a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k, a.z + (b.z - a.z) * k);
  const c = trail[Math.min(last, i0 + 4)];
  if (c && (c.x !== a.x || c.z !== a.z)) police.rotation.y = Math.atan2(-(c.x - a.x), -(c.z - a.z));
}

// ---------------- 画面の 部品 ----------------
let toastTimer = 0;
function toast(html: string, sec: number): void {
  const t = $('toast');
  t.innerHTML = html;
  t.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => t.classList.remove('on'), sec * 1000);
}

// 本物っぽい メーター
function buildCluster(): void {
  const dial = (cx: number, cy: number, r: number, max: number, step: number, minor: number, unit: string, red?: number) => {
    let s = `<circle cx="${cx}" cy="${cy}" r="${r + 7}" fill="url(#chrome)"/><circle cx="${cx}" cy="${cy}" r="${r + 3}" fill="#07080a"/><circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#face)"/>`;
    const ang = (v: number) => -120 + (240 * v) / max;
    if (red !== undefined) {
      const a0 = THREE.MathUtils.degToRad(ang(red) - 90);
      const a1 = THREE.MathUtils.degToRad(ang(max) - 90);
      const rr = r - 6;
      s += `<path d="M${cx + rr * Math.cos(a0)} ${cy + rr * Math.sin(a0)} A${rr} ${rr} 0 0 1 ${cx + rr * Math.cos(a1)} ${cy + rr * Math.sin(a1)}" stroke="#e8402f" stroke-width="5" fill="none"/>`;
    }
    for (let v = 0; v <= max + 1e-6; v += minor) {
      const a = THREE.MathUtils.degToRad(ang(v) - 90);
      const major = Math.abs(v / step - Math.round(v / step)) < 1e-6;
      const r0 = r - (major ? 12 : 7);
      s += `<line x1="${cx + r0 * Math.cos(a)}" y1="${cy + r0 * Math.sin(a)}" x2="${cx + (r - 2) * Math.cos(a)}" y2="${cy + (r - 2) * Math.sin(a)}" stroke="#f2f4f6" stroke-width="${major ? 2.4 : 1.2}"/>`;
      if (major) {
        const rt = r - 22;
        s += `<text x="${cx + rt * Math.cos(a)}" y="${cy + rt * Math.sin(a) + 4.5}" text-anchor="middle" font-size="${r > 50 ? 13 : 11}" font-weight="700" fill="#f2f4f6">${Math.round(v)}</text>`;
      }
    }
    s += `<text x="${cx}" y="${cy + r * 0.42}" text-anchor="middle" font-size="9" fill="#9aa3ad">${unit}</text>`;
    return s;
  };
  $('cluster').innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 136">
  <defs>
    <linearGradient id="chrome" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d7dbe0"/><stop offset=".5" stop-color="#6b7178"/><stop offset="1" stop-color="#2a2d33"/></linearGradient>
    <radialGradient id="face" cx="50%" cy="40%" r="65%"><stop offset="0" stop-color="#1b1e24"/><stop offset="1" stop-color="#0a0b0e"/></radialGradient>
    <linearGradient id="hood" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2b2e35"/><stop offset="1" stop-color="#121317"/></linearGradient>
    <linearGradient id="glass" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="rgba(255,255,255,.14)"/><stop offset=".5" stop-color="rgba(255,255,255,0)"/></linearGradient>
  </defs>
  <path d="M8 134 Q10 14 70 8 L290 8 Q350 14 352 134Z" fill="url(#hood)" stroke="#3b3f47" stroke-width="2"/>
  ${dial(96, 74, 50, 4, 1, 0.5, '×1000rpm', 3.2)}
  ${dial(222, 72, 60, 120, 20, 10, 'km/h')}
  <g id="tachN"><path d="M-2.5 6 L0 -44 L2.5 6Z" fill="#ff7a1a"/></g>
  <g id="speedN"><path d="M-3 8 L0 -54 L3 8Z" fill="#ff7a1a"/></g>
  <circle cx="96" cy="74" r="7" fill="#22252b" stroke="#555" /><circle cx="222" cy="72" r="8" fill="#22252b" stroke="#555"/>
  <rect x="196" y="98" width="52" height="16" rx="3" fill="#0b1a10" stroke="#2a3a2f"/>
  <text id="odo" x="222" y="110" text-anchor="middle" font-size="10.5" font-family="monospace" fill="#8dff9a">012873</text>
  <g id="arrL" opacity=".15"><path d="M150 22 l10 -8 v5 h10 v6 h-10 v5z" fill="#3dff8a"/></g>
  <g id="arrR" opacity=".15"><path d="M300 22 l-10 -8 v5 h-10 v6 h10 v5z" fill="#3dff8a"/></g>
  <g id="lampHead" opacity=".15"><path d="M28 26 q8 -8 16 0 q-8 8 -16 0z" fill="#3d9bff"/><path d="M47 21 h7 M47 26 h7 M47 31 h7" stroke="#3d9bff" stroke-width="2"/></g>
  <g id="lampP" opacity=".15"><circle cx="40" cy="120" r="9" fill="none" stroke="#ff3b30" stroke-width="2"/><text x="40" y="124" text-anchor="middle" font-size="11" font-weight="800" fill="#ff3b30">P</text></g>
  <g id="lampCargo" opacity=".15"><rect x="304" y="18" width="22" height="16" rx="2" fill="none" stroke="#ffb020" stroke-width="2"/><path d="M304 24 h22" stroke="#ffb020" stroke-width="2"/></g>
  <rect x="296" y="52" width="40" height="40" rx="6" fill="#0a0b0e" stroke="#3b3f47"/>
  <text id="gearT" x="316" y="81" text-anchor="middle" font-size="26" font-weight="900" fill="#ffb020">P</text>
  <text x="316" y="104" text-anchor="middle" font-size="8" fill="#9aa3ad">ギア</text>
  <rect x="10" y="8" width="340" height="60" rx="30" fill="url(#glass)" pointer-events="none"/>
  </svg>`;
}
let cl: Record<string, SVGElement> | null = null;
let rpmShow = 0;
function updateCluster(dt: number, blinkOn: boolean): void {
  if (!cl) {
    cl = {};
    for (const id of ['speedN', 'tachN', 'odo', 'gearT', 'arrL', 'arrR', 'lampHead', 'lampP', 'lampCargo']) cl[id] = document.getElementById(id) as unknown as SVGElement;
  }
  const kmh = Math.abs(T.v) * 3.6;
  cl.speedN.setAttribute('transform', `translate(222 72) rotate(${-120 + (240 * Math.min(kmh, 120)) / 120})`);
  const bands = [0, 12, 24, 38, 54, 72, 999];
  let gi = 0;
  while (kmh > bands[gi + 1]) gi++;
  const frac = (kmh - bands[gi]) / (bands[gi + 1] - bands[gi]);
  const target = T.gear === 'P' ? 0.75 : 0.75 + Math.min(1, frac) * 1.7 + (T.acc ? 0.45 : 0);
  rpmShow += (target - rpmShow) * Math.min(1, dt * 6);
  cl.tachN.setAttribute('transform', `translate(96 74) rotate(${-120 + (240 * Math.min(rpmShow, 4)) / 4})`);
  cl.odo.textContent = String(Math.floor(T.odo)).padStart(6, '0');
  cl.gearT.textContent = T.gear;
  cl.gearT.setAttribute('fill', T.gear === 'R' ? '#ff7a3a' : '#ffb020');
  cl.arrL.setAttribute('opacity', T.blink === 'L' && blinkOn ? '1' : '.15');
  cl.arrR.setAttribute('opacity', T.blink === 'R' && blinkOn ? '1' : '.15');
  cl.lampHead.setAttribute('opacity', lights ? '1' : '.15');
  cl.lampP.setAttribute('opacity', T.gear === 'P' ? '1' : '.15');
  cl.lampCargo.setAttribute('opacity', job.phase === 'deliver' ? '1' : '.15');
}

// ---------------- そうさ ----------------
const wheelEl = $('wheel');
const wheelRot = document.getElementById('wheelRot') as unknown as SVGGElement;
let wheelHeld = false;
let wheelLast = 0;
let wheelMoved = 0;
const wheelAng = (e: PointerEvent) => {
  const r = wheelEl.getBoundingClientRect();
  return Math.atan2(e.clientY - (r.top + r.height / 2), e.clientX - (r.left + r.width / 2));
};
wheelEl.addEventListener('pointerdown', (e) => {
  wheelEl.setPointerCapture(e.pointerId);
  wheelHeld = true;
  wheelLast = wheelAng(e);
  wheelMoved = 0;
});
wheelEl.addEventListener('pointermove', (e) => {
  if (!wheelHeld) return;
  const a = wheelAng(e);
  let d = a - wheelLast;
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  wheelLast = a;
  wheelMoved += Math.abs(d);
  T.wheelDeg = THREE.MathUtils.clamp(T.wheelDeg + THREE.MathUtils.radToDeg(d), -360, 360);
});
const wheelUp = (e: PointerEvent) => {
  if (!wheelHeld) return;
  wheelHeld = false;
  const r = wheelEl.getBoundingClientRect();
  if (wheelMoved < 0.08 && Math.hypot(e.clientX - (r.left + r.width / 2), e.clientY - (r.top + r.height / 2)) < r.width * 0.2) sound.horn();
};
wheelEl.addEventListener('pointerup', wheelUp);
wheelEl.addEventListener('pointercancel', wheelUp);
const pedal = (id: string, key: 'acc' | 'brk') => {
  const el = $(id);
  const set = (v: boolean) => {
    T[key] = v;
    el.classList.toggle('press', v);
  };
  el.addEventListener('pointerdown', (e) => {
    el.setPointerCapture(e.pointerId);
    set(true);
  });
  el.addEventListener('pointerup', () => set(false));
  el.addEventListener('pointercancel', () => set(false));
  return set;
};
const setAcc = pedal('acc', 'acc');
const setBrk = pedal('brake', 'brk');
function setGear(g: Gear): void {
  if (g === T.gear) return;
  if (Math.abs(T.v) > 0.6) {
    toast('とまってから ギアを かえてね', 1.6);
    return;
  }
  T.gear = g;
  sound.tick(true);
  document.querySelectorAll<HTMLButtonElement>('.gears button').forEach((b) => b.classList.toggle('on', b.dataset.g === g));
  elB.hidden = g !== 'R';
  truck.reverseMat.emissiveIntensity = g === 'R' ? 2.5 : 0;
  if (g === 'P') checkParked();
  if (g === 'D' && !lookHinted && started) {
    lookHinted = true;
    window.setTimeout(() => toast('まがる まえは 左右を 見よう<small>けしきを ゆびで なぞると、よこが 見えるよ</small>', 3.5), 2500);
  }
}
document.querySelectorAll<HTMLButtonElement>('.gears button').forEach((b) => b.addEventListener('click', () => setGear(b.dataset.g as Gear)));
function setBlink(side: 'L' | 'R'): void {
  T.blink = T.blink === side ? null : side;
  T.blinkT = 0;
  T.blinkYaw = T.yaw;
  if (!T.blink) {
    truck.blinkMats.L.emissiveIntensity = 0;
    truck.blinkMats.R.emissiveIntensity = 0;
  }
}
$('wL').addEventListener('click', () => setBlink('L'));
$('wR').addEventListener('click', () => setBlink('R'));
$('bView').addEventListener('click', () => {
  camMode = 1 - camMode;
  setBtn('bView', camMode === 0 ? '🎥' : '🚚', camMode === 0 ? 'してん' : 'うんてん');
  layout();
});
$('bTime').addEventListener('click', () => applyTime((timeIdx + 1) % TIMES.length));
$('bSnd').addEventListener('click', () => {
  sound.setMuted(!sound.muted);
  setBtn('bSnd', sound.muted ? '🔇' : '🔊', sound.muted ? 'けした' : 'おと');
});
window.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  keys[k] = true;
  if (k === 'arrowup' || k === 'w') setAcc(true);
  if (k === 'arrowdown' || k === 's') setBrk(true);
  if (k === 'p') setGear('P');
  if (k === 'r') setGear('R');
  if (k === 'd' || k === 'e') setGear('D');
  if (k === 'z') setBlink('L');
  if (k === 'x') setBlink('R');
  if (k === 'h' || k === ' ') sound.horn();
  if (k === 'v') $('bView').click();
  if (k === 't') $('bTime').click();
  if (k === 'm') $('bNavi').click();
});
window.addEventListener('keyup', (e) => {
  const k = e.key.toLowerCase();
  keys[k] = false;
  if (k === 'arrowup' || k === 'w') setAcc(false);
  if (k === 'arrowdown' || k === 's') setBrk(false);
});

// ---------------- セーブ ----------------
interface SaveData {
  stamps: Record<string, { n: number; best: number }>;
  total: number;
  odo: number;
  truck?: TruckSize;
}
const SAVE_KEY = 'ng.truck.v1';
const BIG_AT = 10; // 4トンに のれる ように なる とどけた かず
let save: SaveData = { stamps: {}, total: 0, odo: 12873.4 };
try {
  const raw = localStorage.getItem(SAVE_KEY);
  if (raw) save = { ...save, ...JSON.parse(raw) };
} catch {
  /* セーブが 使えない ときは そのまま */
}
T.odo = save.odo;
if (save.truck === '4t' && save.total >= BIG_AT) setTruckSize('4t');

// うんてんしゅの ランク（とどけた かずで あがる）
const RANKS: [number, string][] = [[0, 'みならい'], [3, 'しんじん'], [8, 'いちにんまえ'], [15, 'ベテラン'], [25, 'めいじん'], [40, 'でんせつの うんてんしゅ']];
function rankOf(n: number): string {
  let r = RANKS[0][1];
  for (const [k, name] of RANKS) if (n >= k) r = name;
  return r;
}
function nextRank(n: number): [number, string] | undefined {
  return RANKS.find(([k]) => k > n);
}
// トラックを のりかえる（センターで だけ）
function inCenter(): boolean {
  const a = world.areas.find((q) => q.label === 'こしがや運送');
  return !!a && T.x > a.r[0] && T.x < a.r[2] && T.z > a.r[1] && T.z < a.r[3];
}
function setTruckSize(size: TruckSize): boolean {
  if (size === truckSize) return true;
  const prev = { ...TRUCK };
  Object.assign(TRUCK, TRUCK_DIMS[size]);
  if (!footprint(T.x, T.z, T.yaw) || traffic?.hits(T.x, T.z, T.yaw, T.y)) {
    Object.assign(TRUCK, prev);
    return false;
  }
  const old = truck;
  scene.remove(old.group);
  old.group.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
  truck = makeTruck(true, size);
  truck.cockpit.traverse((o) => o.layers.set(1));
  truck.group.rotation.order = 'YXZ';
  truck.group.position.set(T.x, T.y, T.z);
  truck.group.rotation.set(T.pitch, T.yaw, 0);
  truck.headLight.intensity = old.headLight.intensity;
  truck.reverseMat.emissiveIntensity = old.reverseMat.emissiveIntensity;
  scene.add(truck.group);
  truckSize = size;
  save.truck = size;
  writeSave();
  return true;
}
function writeSave(): void {
  save.odo = T.odo;
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(save));
  } catch {
    /* 書けなくても ゲームは つづける */
  }
}

// ---------------- おしごと ----------------
const CARGO: Record<string, string> = {
  konbini: 'おにぎりと ジュース',
  super: 'やさいと くだもの',
  mall: 'おもちゃと ふく',
  bakery: 'パンの こむぎこ',
  daruma: 'だるまの はこ',
  school: 'きゅうしょくの ぎゅうにゅう',
  house: 'たっきゅうびんの にもつ',
  park: 'ボールと なわとび',
  tower: 'タワーの おみやげの はこ',
  eki: 'えきべんの はこ',
  depa: 'ふくと おもちゃ',
  ichiba: 'れいとうの さかな',
  port: 'がいこくへ おくる にもつ',
  farm: 'うしの えさ',
  sakana: 'こおりと はこ',
  hospital: 'くすりと ほうたい',
  gas: 'くるまの オイル',
  homecenter: 'うえきばちと どうぐ',
  post: 'てがみと こづつみ',
  hotel: 'まくらと シーツ',
  't-hospital': 'くすりの はこ',
  't-post': 'てがみの ふくろ',
  yuenchi: 'ふうせんと ぬいぐるみ',
  'c-super': 'ぎゅうにゅうと たまご',
  'c-school': 'あたらしい きょうかしょ',
};
const job = { phase: 'pick' as 'pick' | 'load' | 'deliver' | 'free', place: null as Place | null, dock: null as Place | null, signalOk: true, bumps: 0 };
let navTarget: Place | null = null;
let route: Route | null = null;

function openJobs(): void {
  const sh = [...world.places].sort(() => Math.random() - 0.5);
  const far = sh.find((p) => p.town !== 'koshigaya');
  const list = [...(far ? [far] : []), ...sh.filter((p) => p !== far)].slice(0, 3).sort(() => Math.random() - 0.5);
  const el = $('jobs');
  el.innerHTML = `<div class="jcard"><h2>おしごと を えらんでね</h2><div class="jlist">${list
    .map((p) => `<button class="job" data-id="${p.id}" style="--c:${p.color}"><b><i>${TOWN_NAMES[p.town ?? 'koshigaya']}</i>${p.name}</b><span>${CARGO[p.id] ?? 'にもつ'}${p.town !== 'koshigaya' ? '（高速道路で 行こう）' : ''}</span><em>${save.stamps[p.id] ? `ハンコ ${save.stamps[p.id].n}こ` : 'はじめて'}</em></button>`)
    .join('')}</div>${truckPicker()}<button class="jfree">じゆうに はしる</button></div>`;
  el.hidden = false;
  bindTruckPicker(el, openJobs);
  el.querySelectorAll<HTMLButtonElement>('.job').forEach((b) =>
    b.addEventListener('click', () => {
      el.hidden = true;
      takeJob(world.places.find((p) => p.id === b.dataset.id)!);
    }),
  );
  el.querySelector('.jfree')!.addEventListener('click', () => {
    el.hidden = true;
    job.phase = 'free';
    setTarget(null);
    toast('じゆうに はしろう！<small>ナビで 行き先を えらべるよ。「おしごと」で もどれる</small>', 3);
  });
}
function truckPicker(): string {
  const locked = save.total < BIG_AT;
  return `<div class="tsel"><span>のる トラック</span><button data-t="2t" class="${truckSize === '2t' ? 'on' : ''}">2トン</button><button data-t="4t" class="${truckSize === '4t' ? 'on' : ''}${locked ? ' lock' : ''}">4トン<small>${locked ? `あと ${BIG_AT - save.total}かい とどけると のれる` : '大きい にもつも はこべる'}</small></button></div>`;
}
function bindTruckPicker(el: HTMLElement, redraw: () => void): void {
  el.querySelectorAll<HTMLButtonElement>('.tsel button').forEach((b) =>
    b.addEventListener('click', () => {
      const size = b.dataset.t as TruckSize;
      if (size === truckSize) return;
      if (size === '4t' && save.total < BIG_AT) {
        toast(`4トンは あと ${BIG_AT - save.total}かい とどけると のれるよ`, 2.4);
        return;
      }
      if (!inCenter() || Math.abs(T.v) > 0.3) {
        toast('のりかえは センター（こしがや運送）で とまって いる ときに できるよ', 3);
        return;
      }
      if (!setTruckSize(size)) {
        toast('ここでは のりかえ できないよ<small>ひろい ところで やってみてね</small>', 2.4);
        return;
      }
      sound.good();
      toast(size === '4t' ? '4トントラックに のりかえた！<small>ながいので まがる ときは 大きく まわろう</small>' : '2トントラックに のりかえた！', 3);
      redraw();
    }),
  );
}
function takeJob(p: Place): void {
  job.place = p;
  job.phase = 'load';
  job.signalOk = true;
  job.bumps = 0;
  const free = world.depot.filter((_, i) => i !== 0 && i !== 3);
  job.dock = free[Math.floor(Math.random() * free.length)];
  setTarget(job.dock);
  toast(`${p.name}へ ${CARGO[p.id]}を とどけよう<small>まず センターの ${job.dock.kana}に <b>バックで</b> つけて、P に してね</small>`, 4.5);
}
function setTarget(p: Place | null): void {
  navTarget = p;
  map.target = p;
  route = p ? findRoute(world, T.x, T.z, T.yaw, Math.abs(T.v), p, T.y) : null;
}
// とまった ところを しらべる
function inSpot(p: Place): { ok: boolean; back: boolean } {
  const s = p.spot;
  const m = 0.6;
  const ok = corners().every(([x, z]) => x > s.x0 - m && x < s.x1 + m && z > s.z0 - m && z < s.z1 + m);
  // トラックの うしろ（+z ローカル）の 向き
  const rx = Math.sin(T.yaw);
  const rz = Math.cos(T.yaw);
  const back = rx * s.back[0] + rz * s.back[1] > 0.8;
  return { ok, back };
}
function checkParked(): void {
  if (job.phase === 'load' && job.dock) {
    const r = inSpot(job.dock);
    if (r.ok && r.back) {
      sound.good();
      job.phase = 'deliver';
      setTarget(job.place);
      toast(`にもつを つみこんだ！<small>${CARGO[job.place!.id]}を ${job.place!.name}へ。ナビの 矢印を 見てね</small>`, 4);
    } else if (r.ok) toast('バックで つけてね<small>にもつは うしろから つむよ</small>', 2.5);
    else if (Math.hypot(job.dock.spot.cx - T.x, job.dock.spot.cz - T.z) < 14) toast(`${job.dock.kana}の 白い わくの 中に とめてね`, 2);
  } else if (job.phase === 'deliver' && job.place) {
    const r = inSpot(job.place);
    if (r.ok) deliver(r.back);
    else if (Math.hypot(job.place.spot.cx - T.x, job.place.spot.cz - T.z) < 16) toast('白い わくの 中に とめてね', 2);
  }
}
function deliver(back: boolean): void {
  const p = job.place!;
  const stars = 1 + (back ? 1 : 0) + (job.signalOk ? 1 : 0) + (job.bumps === 0 ? 1 : 0);
  const st = save.stamps[p.id] ?? { n: 0, best: 0 };
  st.n++;
  st.best = Math.max(st.best, stars);
  save.stamps[p.id] = st;
  const rankBefore = rankOf(save.total);
  save.total++;
  const rankNow = rankOf(save.total);
  writeSave();
  sound.good();
  job.phase = 'pick';
  setTarget(null);
  const el = $('stamp');
  el.innerHTML = `<div class="scard"><div class="hanko" style="--c:${p.color}"><span>${p.kana}</span><b>とどけた</b></div>
    <h2>${p.name}に とどけたよ！</h2>
    <ul><li class="${'on'}">★ とどけた</li><li class="${back ? 'on' : ''}">★ バックで とめた</li><li class="${job.signalOk ? 'on' : ''}">★ 信号を まもった</li><li class="${job.bumps === 0 ? 'on' : ''}">★ ぶつからなかった</li></ul>
    ${rankNow !== rankBefore ? `<div class="rankup">ランクアップ！<b>「${rankNow}」</b>に なったよ</div>` : ''}
    ${save.total === BIG_AT ? '<div class="rankup big">4トントラックに のれるように なったよ！<small>センターで「おしごと」の 画面から えらべるよ</small></div>' : ''}
    <p>ぜんぶで ${save.total}かい とどけたよ${nextRank(save.total) ? `。「${nextRank(save.total)![1]}」まで あと ${nextRank(save.total)![0] - save.total}かい` : ''}</p><button class="snext">つぎの おしごと</button></div>`;
  el.hidden = false;
  el.querySelector('.snext')!.addEventListener('click', () => {
    el.hidden = true;
    openJobs();
  });
}
function openHanko(): void {
  const el = $('hankobook');
  const nr = nextRank(save.total);
  el.innerHTML = `<div class="hcard"><h2>ハンコ帳 <small>ぜんぶで ${save.total}かい</small></h2><div class="rank"><b>ランク：${rankOf(save.total)}</b><span>${nr ? `つぎは「${nr[1]}」（あと ${nr[0] - save.total}かい）` : 'いちばん 上の ランクだよ！'}</span><span>ハンコ ${Object.keys(save.stamps).length} / ${world.places.length} しゅるい</span></div>${['koshigaya', 'tokyo', 'chiba']
    .map((town) => {
      const ps = world.places.filter((p) => (p.town ?? 'koshigaya') === town);
      const got = ps.filter((p) => save.stamps[p.id]).length;
      return `<h3>${TOWN_NAMES[town]} <small>${got} / ${ps.length}</small></h3><div class="hgrid">${ps
        .map((p) => {
          const s = save.stamps[p.id];
          return `<div class="hcell">${s ? `<div class="hanko small" style="--c:${p.color}"><span>${p.kana}</span><b>${'★'.repeat(s.best)}</b></div><em>${s.n}かい</em>` : '<div class="hempty">？</div><em>まだ</em>'}<small>${p.name}</small></div>`;
        })
        .join('')}</div>`;
    })
    .join('')}<button class="hclose">とじる</button></div>`;
  el.hidden = false;
  el.querySelector('.hclose')!.addEventListener('click', () => (el.hidden = true));
}
$('bJob').addEventListener('click', () => {
  if (job.phase === 'load' || job.phase === 'deliver') toast(`いまの おしごと：${job.place!.name}へ ${CARGO[job.place!.id]}<small>${job.phase === 'load' ? `センターの ${job.dock!.kana}で つみこもう` : 'ナビの 矢印を 見てね'}</small>`, 3);
  else openJobs();
});
$('bHanko').addEventListener('click', openHanko);

// ---------------- ナビ ----------------
const map = new MapView(view, world, () => [...world.places, ...(job.phase === 'load' && job.dock ? [job.dock] : [])]);
map.onGo = (p) => {
  if (job.phase === 'load' || job.phase === 'deliver') {
    toast(`いまは おしごと中だよ<small>${job.phase === 'load' ? 'センターで つみこもう' : `${job.place!.name}へ とどけよう`}</small>`, 2.5);
    return;
  }
  job.phase = 'free';
  setTarget(p);
  toast(`${p.name}へ あんない するよ`, 2);
};
$('bNavi').addEventListener('click', () => {
  if (map.open) map.hide();
  else {
    map.truck = { x: T.x, z: T.z, yaw: T.yaw };
    map.route = route;
    map.show();
  }
});
const banner = $('banner');
let routeT = 0;
let lastPon = '';
function updateNavi(dt: number): void {
  routeT -= dt;
  if (navTarget && routeT <= 0) {
    routeT = 0.8;
    route = findRoute(world, T.x, T.z, T.yaw, Math.abs(T.v), navTarget, T.y);
  }
  if (!navTarget || !route) {
    banner.style.display = 'none';
    return;
  }
  const ne = nearestEdge(world, T.x, T.z, T.y);
  const g = guide(route, T.x, T.z, T.yaw, ne.d < ne.e.hw + 0.8);
  (banner.querySelector('.arr') as HTMLElement).textContent = g.arrow;
  $('bnText').textContent = g.text;
  $('bnDist').textContent = g.dist !== null ? `あと ${g.dist >= 1000 ? `${(g.dist / 1000).toFixed(1)}km` : `${g.dist < 30 ? Math.max(5, Math.round(g.dist / 5) * 5) : Math.round(g.dist / 10) * 10}m`}` : navTarget.kana;
  banner.style.display = 'flex';
  const key = `${g.arrow}${route.pts.length}`;
  if ((g.arrow === '→' || g.arrow === '←' || g.arrow === '★') && g.dist !== null && g.dist < 80 && lastPon !== key) {
    lastPon = key;
    sound.pon();
  }
  if (map.open) {
    map.truck = { x: T.x, z: T.z, yaw: T.yaw };
    map.route = route;
  }
}

// ---------------- 高速道路・料金所 ----------------
let onHwy = false;
let tollCool = 0;
function updateHighway(dt: number): void {
  tollCool -= dt;
  for (const t of world.tolls) {
    const d = Math.hypot(t.x - T.x, t.z - T.z);
    const want = d < 32 && T.y < 4 ? 1 : 0;
    t.open += (want - t.open) * Math.min(1, dt * 4);
    t.bar.rotation.z = -t.open * 1.45;
    if (d < 5.5 && tollCool <= 0) {
      tollCool = 4;
      sound.tick(true);
      sound.good();
      const fast = Math.abs(T.v) * 3.6 > 30;
      toast(`ETC ピッ！<small>${t.name}${fast ? '。ETC は ゆっくり（20km/h）で とおろう' : ''}</small>`, 2.4);
    }
  }
  if (!onHwy && T.y > 9) {
    onHwy = true;
    toast('高速道路に 入ったよ！<small>ひだりの 車線を 走ろう。速さは 80km/h まで</small>', 3);
  } else if (onHwy && T.y < 0.5) {
    onHwy = false;
    toast('高速道路を おりたよ<small>下の道では 信号に 気を つけてね</small>', 2.5);
  }
}

// ---------------- 工事の おしらせ ----------------
const workSaid = new Map<number, number>();
let workT = 0;
function updateWorkWarn(dt: number, time: number): void {
  workT -= dt;
  if (workT > 0 || T.y > 3 || T.v < 2) return;
  workT = 0.5;
  const fx = -Math.sin(T.yaw);
  const fz = -Math.cos(T.yaw);
  world.zones.forEach((zn, i) => {
    const cx = (zn.r[0] + zn.r[2]) / 2;
    const cz = (zn.r[1] + zn.r[3]) / 2;
    const dx = cx - T.x;
    const dz = cz - T.z;
    const along = dx * fx + dz * fz;
    const lat = Math.abs(dx * fz - dz * fx);
    if (along > 15 && along < 90 && lat < 6 && time - (workSaid.get(i) ?? -99) > 40) {
      workSaid.set(i, time);
      sound.pon();
      toast('この先 こうじちゅう！<small>みぎの 車線に うつろう</small>', 3);
    }
  });
}

// ---------------- うごき ----------------
let bumpCool = 0;
function step(dt: number): void {
  if (keys.arrowleft || keys.a) T.wheelDeg = Math.max(-360, T.wheelDeg - 240 * dt);
  else if (keys.arrowright) T.wheelDeg = Math.min(360, T.wheelDeg + 240 * dt);
  else if (!wheelHeld) {
    const back = (60 + Math.min(1, Math.abs(T.v) / 6) * 200) * dt;
    T.wheelDeg = Math.abs(T.wheelDeg) < back ? 0 : T.wheelDeg - Math.sign(T.wheelDeg) * back;
  }
  wheelRot.setAttribute('transform', `rotate(${T.wheelDeg})`);
  truck.wheel.rotation.z = -THREE.MathUtils.degToRad(T.wheelDeg);
  const steer = T.wheelDeg / 360;
  const delta = steer * 0.62;
  for (const fw of truck.frontWheels) fw.rotation.y = -delta;

  const thr = T.acc ? 1 : 0;
  const brk = T.brk ? 1 : 0;
  let a = 0;
  if (T.gear === 'D') {
    a = thr * 1.8 * TRUCK.acc * Math.max(0, 1 - T.v / 23);
    if (!brk && !thr && T.v < 1.1) a += 0.7 * (1.1 - T.v);
  } else if (T.gear === 'R') {
    a = -thr * 1.1 * Math.max(0, 1 - -T.v / 4);
    if (!brk && !thr && T.v > -0.7) a -= 0.5 * (0.7 + T.v);
  }
  if (T.v !== 0) a -= Math.sign(T.v) * (0.05 + 0.0016 * T.v * T.v);
  const before = T.v;
  T.v += a * dt;
  if (brk || T.gear === 'P') {
    const d = (T.gear === 'P' ? 9 : 6.5) * dt;
    T.v = Math.abs(T.v) < d ? 0 : T.v - Math.sign(T.v) * d;
  }
  if (brk && before > 2 && T.v < 0.3 && T.v >= 0) sound.hiss();

  const nyaw = T.yaw - (T.v / TRUCK.wheelBase) * Math.tan(delta) * dt;
  const nx = T.x - Math.sin(nyaw) * T.v * dt;
  const nz = T.z - Math.cos(nyaw) * T.v * dt;
  const pHit = police.visible && Math.hypot(police.position.x - nx, police.position.z - nz) < 4 && Math.abs(police.position.y - T.y) < 3;
  bumpCool -= dt;
  const fp = footprint(nx, nz, nyaw);
  const carHit = (x: number, z: number, yy: number) => traffic.hits(x, z, yy === T.y ? T.yaw : nyaw, T.y) || hwyTraffic.hits(x, z, yy === T.y ? T.yaw : nyaw, T.y);
  // いま すでに 車と かさなって いる ときは、はなれる うごきを ゆるす
  if (fp && (!carHit(nx, nz, 1) || carHit(T.x, T.z, T.y)) && !pHit) {
    T.x = nx;
    T.z = nz;
    T.yaw = nyaw;
    T.y = (fp.yf + fp.yr) / 2;
    T.pitch = Math.atan2(fp.yf - fp.yr, TRUCK.halfL * 2);
    T.odo += (Math.abs(T.v) * dt) / 1000;
  } else {
    if (Math.abs(T.v) > 1 && bumpCool <= 0) {
      sound.thud();
      toast('ゴツン！<small>ゆっくり 気を つけて</small>', 1.4);
      bumpCool = 1.5;
      T.shake = 0.35;
      job.bumps++;
    }
    T.v *= -0.12;
  }
  truck.group.position.set(T.x, T.y, T.z);
  truck.group.rotation.set(T.pitch, T.yaw, 0);
  // 坂道： のぼりは おそく、くだりは はやく
  T.v -= Math.sin(T.pitch) * 9.8 * 0.35 * dt;
  updateHighway(dt);
  truck.brakeMat.emissiveIntensity = brk ? 3 : lights ? 0.9 : 0.2;

  // ウインカー
  let blinkOn = false;
  if (T.blink) {
    const prev = T.blinkT % 0.8 < 0.4;
    T.blinkT += dt;
    blinkOn = T.blinkT % 0.8 < 0.4;
    if (blinkOn !== prev) sound.tick(blinkOn);
    truck.blinkMats.L.emissiveIntensity = T.blink === 'L' && blinkOn ? 3 : 0;
    truck.blinkMats.R.emissiveIntensity = T.blink === 'R' && blinkOn ? 3 : 0;
    $('wL').classList.toggle('on', T.blink === 'L' && blinkOn);
    $('wR').classList.toggle('on', T.blink === 'R' && blinkOn);
    let dy = T.yaw - T.blinkYaw;
    while (dy > Math.PI) dy -= Math.PI * 2;
    while (dy < -Math.PI) dy += Math.PI * 2;
    if (Math.abs(dy) > 1.1 && Math.abs(steer) < 0.15) setBlink(T.blink);
  } else {
    $('wL').classList.remove('on');
    $('wR').classList.remove('on');
  }
  updateCluster(dt, blinkOn);

  // 信号
  const sa = signalAhead();
  if (sa) {
    const l = world.light(sa.node, sa.axis);
    if (prevSig && prevSig.node === sa.node && prevSig.dist > 0 && sa.dist <= 0 && l === 'r') policeStart();
    if (l === 'r' && Math.abs(T.v) < 0.3 && sa.dist > 0 && sa.dist < 9 && praisedNode !== sa.node) {
      praisedNode = sa.node;
      sound.good();
      toast('よく とまれたね！<small>青に なったら しゅっぱつ</small>', 2.2);
    }
    if (l === 'g' && praisedNode === sa.node) praisedNode = null;
    prevSig = { node: sa.node, dist: sa.dist };
  } else prevSig = null;

  const last = trail[trail.length - 1];
  if (!last || Math.hypot(last.x - T.x, last.z - T.z) > 0.6) {
    trail.push(new THREE.Vector3(T.x, T.y, T.z));
    if (trail.length > 500) {
      trail.shift();
      P.idx = Math.max(0, P.idx - 1);
    }
  }
  updatePolice(dt);
  updateNavi(dt);
  updateWorkWarn(dt, performance.now() / 1000);
  sound.engine(Math.abs(T.v), thr, started);
  sound.reverseBeep(dt, T.gear === 'R' && started);
}

// ---------------- 首ふり（景色を 指で なぞって 左右を 見る） ----------------
// ストリートビューと 同じ：右へ なぞると 左が 見える。はなすと ゆっくり 前に もどる
const look = { yaw: 0, held: false, id: -1, lastX: 0 };
const LOOK_MAX = 1.5;
canvas.addEventListener('pointerdown', (e) => {
  if (camMode !== 0 || look.held) return;
  look.held = true;
  look.id = e.pointerId;
  look.lastX = e.clientX;
  canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener('pointermove', (e) => {
  if (!look.held || e.pointerId !== look.id) return;
  const dx = e.clientX - look.lastX;
  look.lastX = e.clientX;
  look.yaw = THREE.MathUtils.clamp(look.yaw + (dx / Math.max(200, W)) * 2.6, -LOOK_MAX, LOOK_MAX);
});
const lookUp = (e: PointerEvent) => {
  if (e.pointerId !== look.id) return;
  look.held = false;
  look.id = -1;
};
canvas.addEventListener('pointerup', lookUp);
canvas.addEventListener('pointercancel', lookUp);
function updateLook(dt: number): void {
  if (camMode !== 0) look.yaw = 0;
  else if (!look.held) look.yaw = Math.abs(look.yaw) < 0.002 ? 0 : look.yaw * Math.exp(-dt * 3.2);
}
let lookHinted = false;

// ---------------- カメラ ----------------
const qTmp = new THREE.Quaternion();
const chasePos = new THREE.Vector3(T.x, 6, T.z + 14);
function updateCameras(dt: number, time: number): void {
  updateLook(dt);
  const tq = truck.group.quaternion;
  T.shake = Math.max(0, T.shake - dt);
  const bob = Math.sin(time * 9) * 0.006 * Math.min(1, Math.abs(T.v) / 10) + (T.shake > 0 ? (Math.random() - 0.5) * T.shake * 0.12 : 0);
  if (camMode === 0) {
    cam.layers.enable(1);
    cam.position.copy(truck.eye).applyQuaternion(tq).add(truck.group.position);
    cam.position.y += bob;
    qTmp.setFromEuler(new THREE.Euler(-0.035, look.yaw, 0, 'YXZ'));
    cam.quaternion.copy(tq).multiply(qTmp);
  } else {
    cam.layers.disable(1);
    const want = new THREE.Vector3(0, 5.6, 15).applyQuaternion(tq).add(truck.group.position);
    chasePos.lerp(want, 1 - Math.exp(-dt * 4));
    cam.position.copy(chasePos);
    cam.lookAt(new THREE.Vector3(0, 1.8, -7).applyQuaternion(tq).add(truck.group.position));
  }
  const mir = (c: THREE.PerspectiveCamera, local: THREE.Vector3, out: number) => {
    c.position.copy(local).applyQuaternion(tq).add(truck.group.position);
    qTmp.setFromEuler(new THREE.Euler(-0.06, Math.PI + out, 0, 'YXZ'));
    c.quaternion.copy(tq).multiply(qTmp);
  };
  mir(mirL, truck.mirrorL, -0.13);
  mir(mirR, truck.mirrorR, 0.13);
  mirC.position.set(0, truck.rear.y - 0.2, truck.rear.z + 0.05).applyQuaternion(tq).add(truck.group.position);
  qTmp.setFromEuler(new THREE.Euler(-0.05, Math.PI, 0, 'YXZ'));
  mirC.quaternion.copy(tq).multiply(qTmp);
  rearCam.position.copy(truck.rear).applyQuaternion(tq).add(truck.group.position);
  qTmp.setFromEuler(new THREE.Euler(-0.62, Math.PI, 0, 'YXZ'));
  rearCam.quaternion.copy(tq).multiply(qTmp);
  sun.position.copy(truck.group.position).addScaledVector(sunDir.y > 0.05 ? sunDir : new THREE.Vector3(0.3, 0.8, 0.5).normalize(), 160);
  sun.target.position.copy(truck.group.position);
}
let lampT = 0;
function updateStreetLights(dt: number): void {
  lampT -= dt;
  if (lampT > 0 || !lights) return;
  lampT = 0.4;
  const p = truck.group.position;
  [...world.lampPos].sort((a, b) => a.distanceToSquared(p) - b.distanceToSquared(p)).slice(0, streetLights.length).forEach((pos, i) => streetLights[i].position.copy(pos));
}

// ---------------- まわす ----------------
let frame = 0;
let slowT = 0;
let lowQ = false;
let ft = 16;
let saveT = 0;
const timer = new THREE.Timer();
timer.connect(document);
function setLowQuality(): void {
  if (lowQ) return;
  lowQ = true;
  pixelRatio = 1;
  renderer.setPixelRatio(1);
  renderer.shadowMap.enabled = false;
  sun.castShadow = false;
  scene.traverse((o) => {
    const m = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
    if (Array.isArray(m)) m.forEach((x) => (x.needsUpdate = true));
    else if (m) m.needsUpdate = true;
  });
  layout();
}
renderer.setAnimationLoop(() => {
  timer.update();
  const dt = Math.min(Math.max(timer.getDelta(), 0), 0.05);
  const time = timer.getElapsed();
  frame++;
  world.update(time);
  if (started) step(dt);
  else updateCluster(dt, false);
  const obs: Obstacle[] = T.y < 3 ? [-2.5, 0, 2.5].map((o) => ({ x: T.x - Math.sin(T.yaw) * o, z: T.z - Math.cos(T.yaw) * o })) : [];
  if (police.visible) obs.push({ x: police.position.x, z: police.position.z });
  traffic.update(dt, time, obs, T.x, T.z);
  hwyTraffic.update(dt, T.x, T.z, T.y);
  updateCameras(dt, time);
  updateRain(dt);
  updateWipers(dt, time);
  updateStreetLights(dt);
  if (map.open && frame % 6 === 0) map.draw();
  saveT += dt;
  if (saveT > 10) {
    saveT = 0;
    writeSave();
  }

  sky.position.copy(cam.position);
  renderer.info.reset();
  renderer.shadowMap.needsUpdate = true;
  renderer.setRenderTarget(null);
  renderer.render(scene, cam);
  const mirrorsOn = camMode === 0;
  elL.hidden = elR.hidden = elC.hidden = !mirrorsOn;
  const every = lowQ ? 4 : 3;
  if (mirrorsOn && frame % every === 0) {
    renderer.setRenderTarget(rtL);
    renderer.render(scene, mirL);
  }
  if (mirrorsOn && frame % every === 1) {
    renderer.setRenderTarget(rtR);
    renderer.render(scene, mirR);
  }
  if (mirrorsOn && frame % every === 2) {
    renderer.setRenderTarget(rtC);
    renderer.render(scene, mirC);
  }
  if (T.gear === 'R') {
    renderer.setRenderTarget(rtB);
    renderer.render(scene, rearCam);
  }
  renderer.setRenderTarget(null);
  qL.visible = qR.visible = qC.visible = mirrorsOn;
  qB.visible = T.gear === 'R';
  renderer.autoClear = false;
  renderer.render(oScene, oCam);
  renderer.autoClear = true;

  ft += (dt * 1000 - ft) * 0.05;
  if (started && ft > 45) slowT += dt;
  else slowT = Math.max(0, slowT - dt);
  if (slowT > 3) setLowQuality();
  if (location.hash === '#fps') $('perf').textContent = `${Math.round(1000 / ft)} fps ・ ${renderer.info.render.calls} calls`;
});

// ---------------- はじめ ----------------
buildCluster();
applyTime(0);
layout();
document.querySelectorAll<HTMLButtonElement>('.gears button').forEach((b) => b.classList.toggle('on', b.dataset.g === 'P'));
window.addEventListener('resize', layout);
new ResizeObserver(layout).observe(view);
const go = $<HTMLButtonElement>('go');
requestAnimationFrame(() =>
  requestAnimationFrame(() => {
    go.disabled = false;
    go.textContent = 'しゅっきん する';
  }),
);
go.addEventListener('click', () => {
  sound.start();
  started = true;
  $('start').hidden = true;
  openJobs();
});
window.addEventListener('pagehide', writeSave);
Object.assign(window, { renderer, scene, T, world, hwyTraffic, traffic, applyTime, setGear, takeJob, job, checkParked, setTarget, setTruckSize, save, openJobs, deliver });
