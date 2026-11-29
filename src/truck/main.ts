// こしがや運送 にっぽん便 ── 本物らしさの 見本
import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import { Sound } from './audio';
import { buildCity, CROSS_HW, CROSS_Z, MAIN_HW, STOP, type Rect } from './city';
import { carLights, carMesh, makeTruck, TRUCK, Traffic, type Obstacle } from './vehicles';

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
sky.scale.setScalar(4000);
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

const city = buildCity(scene, aniso);
const truck = makeTruck();
truck.cockpit.traverse((o) => o.layers.set(1));
scene.add(truck.group);
// センターに とまっている 仲間の トラック
for (const z of [177, 209]) {
  const t = makeTruck();
  t.group.remove(t.headLight, t.headLight.target);
  t.cockpit.visible = false;
  t.group.position.set(-51.5, 0, z);
  t.group.rotation.y = -Math.PI / 2;
  scene.add(t.group);
}
const traffic = new Traffic(scene, city);
const police = carMesh('police', '#fff');
police.visible = false;
scene.add(police);
const policeBar = police.getObjectByName('bar') as THREE.Mesh;
const barMat = policeBar.material as THREE.MeshStandardMaterial;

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
const rtOpts = { type: THREE.HalfFloatType };
const rtL = new THREE.WebGLRenderTarget(128, 170, rtOpts);
const rtR = new THREE.WebGLRenderTarget(128, 170, rtOpts);
const rtB = new THREE.WebGLRenderTarget(320, 200, rtOpts);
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
const elL = $('mirL');
const elR = $('mirR');
const elB = $('backmon');

let W = 1;
let H = 1;
type R4 = { x: number; y: number; w: number; h: number };
const rects: { L: R4; R: R4; B: R4 } = { L: { x: 0, y: 0, w: 1, h: 1 }, R: { x: 0, y: 0, w: 1, h: 1 }, B: { x: 0, y: 0, w: 1, h: 1 } };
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
  // よこの 見える はばを 80° くらいに そろえる（たて長でも せまく ならない）
  const hf = THREE.MathUtils.degToRad(camMode === 0 ? 76 : 68);
  cam.fov = THREE.MathUtils.clamp(THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(hf / 2) / cam.aspect)), 45, 98);
  cam.updateProjectionMatrix();
  oCam.right = W;
  oCam.bottom = -H;
  oCam.updateProjectionMatrix();
  const mw = THREE.MathUtils.clamp(W * 0.2, 66, 130);
  const mh = mw * 1.3;
  rects.L = { x: 10, y: H * 0.5 - mh * 0.35, w: mw, h: mh };
  rects.R = { x: W - 10 - mw, y: H * 0.5 - mh * 0.35, w: mw, h: mh };
  const bw = Math.min(W * 0.52, 340);
  const bh = bw * 0.62;
  rects.B = { x: (W - bw) / 2, y: H - bh - 10, w: bw, h: bh };
  place(elL, qL, rects.L, rtL, mirL);
  place(elR, qR, rects.R, rtR, mirR);
  place(elB, qB, rects.B, rtB, rearCam);
}

// ---------------- 時間（昼・夕方・夜） ----------------
const TIMES = [
  { name: '昼', el: 52, az: 0.5, sunC: '#fff1dc', sunI: 2.7, hemi: 0.5, env: 0.5, exp: 0.55, fog: '#c6d4e0', fn: 160, ff: 950, night: 0, turb: 3.5, ray: 1.3 },
  { name: '夕方', el: 4, az: -1.85, sunC: '#ffad6e', sunI: 1.9, hemi: 0.2, env: 0.3, exp: 0.58, fog: '#d69b7c', fn: 120, ff: 760, night: 0.65, turb: 6, ray: 2.2 },
  { name: '夜', el: -14, az: -2.4, sunC: '#8aa4d6', sunI: 0.16, hemi: 0.05, env: 0.06, exp: 0.6, fog: '#070b16', fn: 40, ff: 380, night: 1, turb: 2, ray: 0.6 },
];
let timeIdx = 0;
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
  // 環境の 光（空から 作る）
  const envScene = new THREE.Scene();
  const es = new Sky();
  es.scale.setScalar(1000);
  Object.assign(es.material.uniforms.sunPosition.value, sunDir);
  es.material.uniforms.turbidity.value = t.turb;
  es.material.uniforms.rayleigh.value = t.ray;
  envScene.add(es);
  envRT?.dispose();
  envRT = pmrem.fromScene(envScene);
  scene.environment = envRT.texture;
  scene.environmentIntensity = t.env;
  sun.color.set(t.sunC);
  sun.intensity = t.sunI;
  hemi.intensity = t.hemi;
  (scene.fog as THREE.Fog).color.set(t.fog);
  (scene.fog as THREE.Fog).near = t.fn;
  (scene.fog as THREE.Fog).far = t.ff;
  renderer.toneMappingExposure = t.exp;
  city.setNight(t.night);
  for (const l of streetLights) l.intensity = t.night > 0.5 ? 110 * t.night : 0;
  truck.headLight.intensity = t.night > 0.9 ? 320 : t.night > 0.5 ? 160 : 0;
  carLights.head.emissiveIntensity = t.night > 0.5 ? 3 : 0.15;
  carLights.tail.emissiveIntensity = t.night > 0.5 ? 1.6 : 0.25;
  $('bTime').textContent = t.name;
  if (t.night > 0.9 && !lights) toast('夜に なったよ<small>ヘッドライトが ついたよ</small>', 2.5);
  lights = t.night > 0.5;
}
let lights = false;

// ---------------- トラックの 状態 ----------------
type Gear = 'P' | 'R' | 'D';
const T = { x: -4.9, z: 215, yaw: 0, v: 0, gear: 'P' as Gear, wheelDeg: 0, acc: false, brk: false, blink: null as null | 'L' | 'R', blinkT: 0, blinkYaw: 0, shake: 0, odo: 12873.4 };
const keys: Record<string, boolean> = {};
let camMode = 0; // 0 運転席 1 うしろから
const sound = new Sound();
let started = false;

const drivable: Rect[] = city.drivable;
function inside(x: number, z: number): boolean {
  const tol = 0.35;
  return drivable.some(([x0, z0, x1, z1]) => x >= x0 - tol && x <= x1 + tol && z >= z0 - tol && z <= z1 + tol);
}
function footprintOk(x: number, z: number, yaw: number): boolean {
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1], [-1, 0], [1, 0]]) {
    const lx = sx * TRUCK.halfW;
    const lz = sz * TRUCK.halfL;
    // ローカル(x,z) → ワールド： 右 = (cos, -sin)、前(-z) = (-sin, -cos)
    const wx = x + lx * c + lz * s;
    const wz = z - lx * s + lz * c;
    if (!inside(wx, wz)) return false;
  }
  return true;
}

// ---------------- 信号 ----------------
let sigT = 2;
const sig = { main: 'g', cross: 'r' };
function updateSignals(dt: number): void {
  sigT = (sigT + dt) % 46;
  const t = sigT;
  sig.main = t < 20 ? 'g' : t < 23 ? 'y' : 'r';
  sig.cross = t >= 25 && t < 41 ? 'g' : t >= 41 && t < 44 ? 'y' : 'r';
  city.setSignals(sig.main as 'g', sig.cross as 'g');
}

// トラックが いま どの 信号に むかっているか
function approach(): { sig: 'main' | 'cross'; dist: number } | null {
  const fx = -Math.sin(T.yaw);
  const fz = -Math.cos(T.yaw);
  if (Math.abs(T.x) < MAIN_HW + 0.5 && fz < -0.7 && T.z > CROSS_Z) return { sig: 'main', dist: T.z - TRUCK.halfL - STOP.north };
  if (Math.abs(T.x) < MAIN_HW + 0.5 && fz > 0.7 && T.z < CROSS_Z) return { sig: 'main', dist: STOP.south - (T.z + TRUCK.halfL) };
  if (Math.abs(T.z - CROSS_Z) < CROSS_HW + 0.5 && fx > 0.7 && T.x < 0) return { sig: 'cross', dist: STOP.east - (T.x + TRUCK.halfL) };
  if (Math.abs(T.z - CROSS_Z) < CROSS_HW + 0.5 && fx < -0.7 && T.x > 0) return { sig: 'cross', dist: T.x - TRUCK.halfL - STOP.west };
  return null;
}
let prevDist: number | null = null;
let praised = false;

// ---------------- パトカー ----------------
const trail: THREE.Vector3[] = [];
const P = { state: 'off' as 'off' | 'chase' | 'talk', idx: 0, t: 0 };
function policeStart(): void {
  if (P.state !== 'off' || trail.length < 30) return;
  P.state = 'chase';
  P.idx = Math.max(0, trail.length - 1 - 80);
  P.t = 0;
  police.visible = true;
  sound.setSiren(true);
  toast('パトカーが きたよ！<small>赤信号で すすんじゃった。はしに よって とまろう</small>', 4);
}
function updatePolice(dt: number): void {
  if (P.state === 'off') return;
  P.t += dt;
  barMat.emissiveIntensity = Math.floor(P.t * 6) % 2 ? 4 : 0.2;
  const last = trail.length - 1;
  if (P.state === 'chase') {
    const keep = last - 16; // 10m くらい うしろ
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
  police.position.set(a.x + (b.x - a.x) * k, 0, a.z + (b.z - a.z) * k);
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

// 本物っぽい メーター（スピード・回転・ギア・きょり）
function buildCluster(): void {
  const ns = 'http://www.w3.org/2000/svg';
  const dial = (cx: number, cy: number, r: number, max: number, step: number, minor: number, label: string, unit: string, red?: number) => {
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
    s += `<text x="${cx}" y="${cy - r * 0.36}" text-anchor="middle" font-size="8" fill="#6b7480">${label}</text>`;
    return s;
  };
  const svg = `<svg xmlns="${ns}" viewBox="0 0 360 136">
  <defs>
    <linearGradient id="chrome" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d7dbe0"/><stop offset=".5" stop-color="#6b7178"/><stop offset="1" stop-color="#2a2d33"/></linearGradient>
    <radialGradient id="face" cx="50%" cy="40%" r="65%"><stop offset="0" stop-color="#1b1e24"/><stop offset="1" stop-color="#0a0b0e"/></radialGradient>
    <linearGradient id="hood" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2b2e35"/><stop offset="1" stop-color="#121317"/></linearGradient>
    <linearGradient id="glass" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="rgba(255,255,255,.14)"/><stop offset=".5" stop-color="rgba(255,255,255,0)"/></linearGradient>
  </defs>
  <path d="M8 134 Q10 14 70 8 L290 8 Q350 14 352 134Z" fill="url(#hood)" stroke="#3b3f47" stroke-width="2"/>
  ${dial(96, 74, 50, 4, 1, 0.5, '', '×1000rpm', 3.2)}
  ${dial(222, 72, 60, 120, 20, 10, '', 'km/h')}
  <g id="tachN"><path d="M-2.5 6 L0 -44 L2.5 6Z" fill="#ff7a1a"/></g>
  <g id="speedN"><path d="M-3 8 L0 -54 L3 8Z" fill="#ff7a1a"/></g>
  <circle cx="96" cy="74" r="7" fill="#22252b" stroke="#555" /><circle cx="222" cy="72" r="8" fill="#22252b" stroke="#555"/>
  <rect x="196" y="98" width="52" height="16" rx="3" fill="#0b1a10" stroke="#2a3a2f"/>
  <text id="odo" x="222" y="110" text-anchor="middle" font-size="10.5" font-family="monospace" fill="#8dff9a">012873</text>
  <g id="arrL" opacity=".15"><path d="M150 22 l10 -8 v5 h10 v6 h-10 v5z" fill="#3dff8a"/></g>
  <g id="arrR" opacity=".15"><path d="M300 22 l-10 -8 v5 h-10 v6 h10 v5z" fill="#3dff8a"/></g>
  <g id="lampHead" opacity=".15"><path d="M28 26 q8 -8 16 0 q-8 8 -16 0z" fill="#3d9bff"/><path d="M47 21 h7 M47 26 h7 M47 31 h7" stroke="#3d9bff" stroke-width="2"/></g>
  <g id="lampP" opacity=".15"><circle cx="40" cy="120" r="9" fill="none" stroke="#ff3b30" stroke-width="2"/><text x="40" y="124" text-anchor="middle" font-size="11" font-weight="800" fill="#ff3b30">P</text></g>
  <rect x="296" y="52" width="40" height="40" rx="6" fill="#0a0b0e" stroke="#3b3f47"/>
  <text id="gearT" x="316" y="81" text-anchor="middle" font-size="26" font-weight="900" fill="#ffb020">P</text>
  <text x="316" y="104" text-anchor="middle" font-size="8" fill="#9aa3ad">ギア</text>
  <rect x="10" y="8" width="340" height="60" rx="30" fill="url(#glass)" pointer-events="none"/>
  </svg>`;
  $('cluster').innerHTML = svg;
}
let clusterEls: { speedN: SVGGElement; tachN: SVGGElement; odo: SVGTextElement; gearT: SVGTextElement; arrL: SVGGElement; arrR: SVGGElement; lampHead: SVGGElement; lampP: SVGGElement } | null = null;
let rpmShow = 0;
function updateCluster(dt: number, blinkOn: boolean): void {
  if (!clusterEls) {
    const q = (id: string) => document.getElementById(id) as unknown as SVGGElement;
    clusterEls = { speedN: q('speedN'), tachN: q('tachN'), odo: q('odo') as unknown as SVGTextElement, gearT: q('gearT') as unknown as SVGTextElement, arrL: q('arrL'), arrR: q('arrR'), lampHead: q('lampHead'), lampP: q('lampP') };
  }
  const kmh = Math.abs(T.v) * 3.6;
  const sa = -120 + (240 * Math.min(kmh, 120)) / 120;
  clusterEls.speedN.setAttribute('transform', `translate(222 72) rotate(${sa})`);
  // 自動で ギアが 変わる エンジン回転
  const bands = [0, 12, 24, 38, 54, 72, 999];
  let gi = 0;
  while (kmh > bands[gi + 1]) gi++;
  const frac = (kmh - bands[gi]) / (bands[gi + 1] - bands[gi]);
  const target = T.gear === 'P' ? 0.75 : 0.75 + Math.min(1, frac) * 1.7 + (T.acc ? 0.45 : 0);
  rpmShow += (target - rpmShow) * Math.min(1, dt * 6);
  clusterEls.tachN.setAttribute('transform', `translate(96 74) rotate(${-120 + (240 * Math.min(rpmShow, 4)) / 4})`);
  clusterEls.odo.textContent = String(Math.floor(T.odo)).padStart(6, '0');
  clusterEls.gearT.textContent = T.gear;
  clusterEls.gearT.setAttribute('fill', T.gear === 'R' ? '#ff7a3a' : '#ffb020');
  clusterEls.arrL.setAttribute('opacity', T.blink === 'L' && blinkOn ? '1' : '.15');
  clusterEls.arrR.setAttribute('opacity', T.blink === 'R' && blinkOn ? '1' : '.15');
  clusterEls.lampHead.setAttribute('opacity', lights ? '1' : '.15');
  clusterEls.lampP.setAttribute('opacity', T.gear === 'P' ? '1' : '.15');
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
  // まん中を ちょんと おしたら クラクション
  const r = wheelEl.getBoundingClientRect();
  const dx = e.clientX - (r.left + r.width / 2);
  const dy = e.clientY - (r.top + r.height / 2);
  if (wheelMoved < 0.08 && Math.hypot(dx, dy) < r.width * 0.2) sound.horn();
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
  if (g === 'R') toast('バックモニターを 見てね<small>うしろに 気を つけて</small>', 1.8);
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
$('bNavi').addEventListener('click', () => toast('ナビ（大きな 地図）<small>ゲームで 作ります。ここでは 矢印の 案内だけ</small>', 2.6));
$('bView').addEventListener('click', () => {
  camMode = 1 - camMode;
  $('bView').textContent = camMode === 0 ? 'うしろから' : '運転席';
  layout();
});
$('bTime').addEventListener('click', () => applyTime((timeIdx + 1) % TIMES.length));
$('bSnd').addEventListener('click', () => {
  sound.setMuted(!sound.muted);
  $('bSnd').textContent = sound.muted ? '音 OFF' : '音 ON';
});
window.addEventListener('keydown', (e) => {
  keys[e.key.toLowerCase()] = true;
  const k = e.key.toLowerCase();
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
});
window.addEventListener('keyup', (e) => {
  const k = e.key.toLowerCase();
  keys[k] = false;
  if (k === 'arrowup' || k === 'w') setAcc(false);
  if (k === 'arrowdown' || k === 's') setBrk(false);
});

// ---------------- 案内（見本： 交差点を 右へ、だるまの ひろばまで） ----------------
const banner = $('banner');
let ponDone = false;
let arrived = false;
function updateBanner(): void {
  const a = approach();
  const fz = -Math.cos(T.yaw);
  let show = false;
  if (Math.abs(T.x) < MAIN_HW + 1 && T.z > CROSS_Z + 2 && fz < -0.5) {
    const d = Math.max(0, T.z - CROSS_Z);
    banner.querySelector('.arr')!.textContent = '→';
    $('bnText').textContent = 'みぎ';
    $('bnDist').textContent = `あと ${Math.max(10, Math.round(d / 10) * 10)}m`;
    show = true;
    if (d < 80 && !ponDone) {
      ponDone = true;
      sound.pon();
    }
    if (d > 120) ponDone = false;
  } else if (Math.abs(T.z - CROSS_Z) < CROSS_HW + 1 && T.x > MAIN_HW && !arrived) {
    banner.querySelector('.arr')!.textContent = '↑';
    $('bnText').textContent = 'もうすぐ';
    $('bnDist').textContent = 'だるまの ひろば';
    show = true;
    if (T.x > 12 && T.x < 34 && Math.abs(T.v) < 0.5) {
      arrived = true;
      sound.good();
      toast('だるまの ひろばに ついたよ！<small>（見本：ゲームでは ここで にもつを わたして ハンコ）</small>', 4);
    }
  }
  void a;
  banner.style.display = show ? 'flex' : 'none';
}

// ---------------- うごき ----------------
let bumpCool = 0;
function step(dt: number): void {
  // ハンドル（はなすと 少しずつ まっすぐに もどる）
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

  // アクセル・ブレーキ（重い トラックなので ゆっくり）
  const thr = T.acc ? 1 : 0;
  const brk = T.brk ? 1 : 0;
  let a = 0;
  if (T.gear === 'D') {
    a = thr * 1.8 * Math.max(0, 1 - T.v / 23);
    if (!brk && !thr && T.v < 1.1) a += 0.7 * (1.1 - T.v); // オートマの クリープ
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

  const yawRate = (T.v / TRUCK.wheelBase) * Math.tan(delta);
  const nyaw = T.yaw - yawRate * dt;
  const nx = T.x - Math.sin(nyaw) * T.v * dt;
  const nz = T.z - Math.cos(nyaw) * T.v * dt;
  const pHit = police.visible && Math.hypot(police.position.x - nx, police.position.z - nz) < 4;
  bumpCool -= dt;
  if (footprintOk(nx, nz, nyaw) && !traffic.hits(nx, nz, Math.cos(nyaw), Math.sin(nyaw)) && !pHit) {
    T.x = nx;
    T.z = nz;
    T.yaw = nyaw;
    T.odo += (Math.abs(T.v) * dt) / 1000;
  } else {
    if (Math.abs(T.v) > 1 && bumpCool <= 0) {
      sound.thud();
      toast('ゴツン！<small>ゆっくり 気を つけて</small>', 1.4);
      bumpCool = 1.5;
      T.shake = 0.35;
    }
    T.v *= -0.12;
  }
  truck.group.position.set(T.x, 0, T.z);
  truck.group.rotation.y = T.yaw;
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
    if (Math.abs(dy) > 1.1 && Math.abs(steer) < 0.15) {
      setBlink(T.blink);
      $('wL').classList.remove('on');
      $('wR').classList.remove('on');
    }
  } else {
    $('wL').classList.remove('on');
    $('wR').classList.remove('on');
  }
  updateCluster(dt, blinkOn);

  // 信号を まもれたか
  const ap = approach();
  if (ap) {
    const st = ap.sig === 'main' ? sig.main : sig.cross;
    if (prevDist !== null && prevDist > 0 && ap.dist <= 0 && st === 'r') policeStart();
    if (st === 'r' && Math.abs(T.v) < 0.3 && ap.dist > 0 && ap.dist < 9 && !praised) {
      praised = true;
      sound.good();
      toast('よく とまれたね！<small>青に なったら しゅっぱつ</small>', 2.2);
    }
    if (st === 'g') praised = false;
    prevDist = ap.dist;
  } else prevDist = null;

  // パトカーの ための 走った あと
  const last = trail[trail.length - 1];
  if (!last || Math.hypot(last.x - T.x, last.z - T.z) > 0.6) {
    trail.push(new THREE.Vector3(T.x, 0, T.z));
    if (trail.length > 500) {
      trail.shift();
      P.idx = Math.max(0, P.idx - 1);
    }
  }
  updatePolice(dt);
  updateBanner();

  sound.engine(Math.abs(T.v), thr, started);
  sound.reverseBeep(dt, T.gear === 'R' && started);
}

// ---------------- カメラ ----------------
const qTmp = new THREE.Quaternion();
const qPitch = new THREE.Quaternion();
const chasePos = new THREE.Vector3(T.x, 6, T.z + 14);
function updateCameras(dt: number, time: number): void {
  const tq = truck.group.quaternion;
  T.shake = Math.max(0, T.shake - dt);
  const bob = Math.sin(time * 9) * 0.006 * Math.min(1, Math.abs(T.v) / 10) + (T.shake > 0 ? (Math.random() - 0.5) * T.shake * 0.12 : 0);
  if (camMode === 0) {
    cam.layers.enable(1);
    cam.position.copy(truck.eye).applyQuaternion(tq).add(truck.group.position);
    cam.position.y += bob;
    qPitch.setFromEuler(new THREE.Euler(-0.035, 0, 0));
    cam.quaternion.copy(tq).multiply(qPitch);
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
  rearCam.position.copy(truck.rear).applyQuaternion(tq).add(truck.group.position);
  qTmp.setFromEuler(new THREE.Euler(-0.62, Math.PI, 0, 'YXZ'));
  rearCam.quaternion.copy(tq).multiply(qTmp);

  // 影は トラックの まわりだけ
  sun.position.copy(truck.group.position).addScaledVector(sunDir.y > 0.05 ? sunDir : new THREE.Vector3(0.3, 0.8, 0.5).normalize(), 160);
  sun.target.position.copy(truck.group.position);
}

let lampT = 0;
function updateStreetLights(dt: number): void {
  lampT -= dt;
  if (lampT > 0 || !lights) return;
  lampT = 0.4;
  const p = truck.group.position;
  const near = [...city.lampPos].sort((a, b) => a.distanceToSquared(p) - b.distanceToSquared(p)).slice(0, streetLights.length);
  near.forEach((pos, i) => streetLights[i].position.copy(pos));
}

// ---------------- まわす ----------------
let frame = 0;
let slowT = 0;
let lowQ = false;
let ft = 16;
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
  updateSignals(dt);
  if (started) step(dt);
  else updateCluster(dt, false);
  const obs: Obstacle[] = [{ x: T.x, z: T.z }, { x: T.x - Math.sin(T.yaw) * 2.5, z: T.z - Math.cos(T.yaw) * 2.5 }, { x: T.x + Math.sin(T.yaw) * 2.5, z: T.z + Math.cos(T.yaw) * 2.5 }];
  if (police.visible) obs.push({ x: police.position.x, z: police.position.z });
  traffic.update(dt, sig, obs);
  updateCameras(dt, time);
  updateStreetLights(dt);

  renderer.info.reset();
  renderer.shadowMap.needsUpdate = true;
  renderer.setRenderTarget(null);
  renderer.render(scene, cam);
  // ミラーと バックモニター
  const mirrorsOn = camMode === 0;
  elL.hidden = elR.hidden = !mirrorsOn;
  const every = lowQ ? 3 : 2;
  if (mirrorsOn && frame % every === 0) {
    renderer.setRenderTarget(rtL);
    renderer.render(scene, mirL);
  }
  if (mirrorsOn && frame % every === 1) {
    renderer.setRenderTarget(rtR);
    renderer.render(scene, mirR);
  }
  if (T.gear === 'R') {
    renderer.setRenderTarget(rtB);
    renderer.render(scene, rearCam);
  }
  renderer.setRenderTarget(null);
  qL.visible = qR.visible = mirrorsOn;
  qB.visible = T.gear === 'R';
  renderer.autoClear = false;
  renderer.render(oScene, oCam);
  renderer.autoClear = true;

  // 重い ときは 自動で かるく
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
setGear('P');
document.querySelectorAll<HTMLButtonElement>('.gears button').forEach((b) => b.classList.toggle('on', b.dataset.g === 'P'));
window.addEventListener('resize', layout);
new ResizeObserver(layout).observe(view);
const go = $<HTMLButtonElement>('go');
requestAnimationFrame(() =>
  requestAnimationFrame(() => {
    go.disabled = false;
    go.textContent = 'うんてんする';
  }),
);
go.addEventListener('click', () => {
  sound.start();
  started = true;
  $('start').hidden = true;
  toast('ギアを <b>D</b> に して、アクセルで しゅっぱつ！', 3);
});
Object.assign(window, { renderer, scene, T, applyTime, setGear, setSig: (t: number) => (sigT = t) });
