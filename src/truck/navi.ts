// ナビ：道の さがし方（いちばん 近い 道）・曲がる 案内・大きな 地図
import { TOWN_NAMES, type Place, type REdge, type World } from './world';

export interface Route {
  pts: [number, number][];
  marks: { i: number; kind: 'exit' | 'enter'; name: string }[]; // 高速の でぐち・いりぐち（pts の 番号）
  dest: Place;
  len: number;
}
export interface Guide {
  arrow: string;
  text: string;
  dist: number | null;
  near: boolean;
}

function segDist(px: number, pz: number, ax: number, az: number, bx: number, bz: number) {
  const dx = bx - ax;
  const dz = bz - az;
  const l2 = dx * dx + dz * dz || 1;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / l2));
  return { d: Math.hypot(px - (ax + dx * t), pz - (az + dz * t)), t };
}

// 線の 上で いちばん 近い ところ（s = a から はかった きょり）
function onPoly(e: REdge, x: number, z: number) {
  let best = { d: 1e9, s: 0 };
  let acc = 0;
  for (let i = 0; i < e.pts.length - 1; i++) {
    const [ax, az] = e.pts[i];
    const [bx, bz] = e.pts[i + 1];
    const l = Math.hypot(bx - ax, bz - az);
    const r = segDist(x, z, ax, az, bx, bz);
    if (r.d < best.d) best = { d: r.d, s: acc + r.t * l };
    acc += l;
  }
  return best;
}

// y：いまの 高さ（高架の 上なら 高速道路だけ）
export function nearestEdge(w: World, x: number, z: number, y = 0): { e: REdge; t: number; d: number } {
  let best = { e: w.edges[0], t: 0, d: 1e9 };
  for (const e of w.edges) {
    if (y > 6 ? e.kind === 'road' : y < 3 ? e.kind === 'hwy' : e.kind !== 'ramp') continue;
    const r = onPoly(e, x, z);
    if (r.d < best.d) best = { e, t: r.s / e.len, d: r.d };
  }
  return best;
}

// 線の 一部（s0 から s1 へ。どちら 向きでも）
function polySlice(e: REdge, s0: number, s1: number): [number, number][] {
  const out: [number, number][] = [];
  const P = e.pts;
  const cum = [0];
  for (let i = 1; i < P.length; i++) cum.push(cum[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
  const at = (s: number): [number, number] => {
    let i = 0;
    while (i < P.length - 2 && cum[i + 1] < s) i++;
    const l = cum[i + 1] - cum[i] || 1;
    const t = Math.max(0, Math.min(1, (s - cum[i]) / l));
    return [P[i][0] + (P[i + 1][0] - P[i][0]) * t, P[i][1] + (P[i + 1][1] - P[i][1]) * t];
  };
  out.push(at(s0));
  if (s1 > s0) for (let i = 0; i < P.length; i++) if (cum[i] > s0 && cum[i] < s1) out.push(P[i]);
  if (s1 < s0) for (let i = P.length - 1; i >= 0; i--) if (cum[i] < s0 && cum[i] > s1) out.push(P[i]);
  out.push(at(s1));
  return out;
}

// いちばん 近い 道のりを さがす（ダイクストラ。一方通行も まもる）
export function findRoute(w: World, x: number, z: number, yaw: number, speed: number, dest: Place, y = 0): Route {
  const N = w.nodes.length;
  const dist = new Array(N).fill(Infinity);
  const prev = new Array(N).fill(-1);
  const prevE = new Array(N).fill(-1);
  const done = new Array(N).fill(false);
  const cur = nearestEdge(w, x, z, y);
  const ce = cur.e;
  const A = w.nodes[ce.a];
  const B = w.nodes[ce.b];
  const fx = -Math.sin(yaw);
  const fz = -Math.cos(yaw);
  const sNow = cur.t * ce.len;
  // 道の 向きと トラックの 向き
  const look = polySlice(ce, Math.max(0, sNow - 5), Math.min(ce.len, sNow + 5));
  const ddx = look[look.length - 1][0] - look[0][0];
  const ddz = look[look.length - 1][1] - look[0][1];
  const toB = (ddx * fx + ddz * fz) / (Math.hypot(ddx, ddz) || 1);
  // かかる 時間で くらべる（高速道路は はやい）
  const sp = (e: REdge) => (e.kind === 'hwy' ? 22 : e.kind === 'ramp' ? 14 : e.major ? 13 : 8.5);
  const uturn = speed > 2 ? 25 : 4;
  if (ce.oneway) dist[B.id] = ((1 - cur.t) * ce.len) / sp(ce);
  else {
    dist[A.id] = (cur.t * ce.len) / sp(ce) + (toB > 0.3 ? uturn : 0);
    dist[B.id] = ((1 - cur.t) * ce.len) / sp(ce) + (toB < -0.3 ? uturn : 0);
  }
  for (;;) {
    let u = -1;
    for (let i = 0; i < N; i++) if (!done[i] && dist[i] < Infinity && (u < 0 || dist[i] < dist[u])) u = i;
    if (u < 0) break;
    done[u] = true;
    for (const id of w.nodes[u].edges) {
      const e = w.edges[id];
      if (e.oneway && e.a !== u) continue;
      const v = e.a === u ? e.b : e.a;
      const nd = dist[u] + e.len / sp(e) + (w.nodes[v].sig ? 6 : 0);
      if (nd < dist[v]) {
        dist[v] = nd;
        prev[v] = u;
        prevE[v] = id;
      }
    }
  }
  const de = w.edges[dest.edge];
  const DA = w.nodes[de.a];
  const DB = w.nodes[de.b];
  const te = segDist(dest.entry[0], dest.entry[1], DA.x, DA.z, DB.x, DB.z).t;
  const costA = dist[DA.id] + (te * de.len) / sp(de);
  const costB = dist[DB.id] + ((1 - te) * de.len) / sp(de);
  // おなじ 道の 上で、前に ある とき
  if (ce.id === de.id) {
    const ahead = (dest.entry[0] - x) * fx + (dest.entry[1] - z) * fz > 0;
    if (ahead || speed < 1) return { pts: [[x, z], dest.entry, [dest.spot.cx, dest.spot.cz]], marks: [], dest, len: Math.hypot(dest.entry[0] - x, dest.entry[1] - z) };
  }
  let last = costA <= costB ? DA.id : DB.id;
  const total = Math.min(costA, costB);
  const path: number[] = [];
  while (last >= 0) {
    path.unshift(last);
    last = prev[last];
  }
  const pts: [number, number][] = [[x, z]];
  const marks: Route['marks'] = [];
  // いまの 道の のこり
  const first = w.nodes[path[0]];
  pts.push(...polySlice(ce, sNow, first.id === ce.b ? ce.len : 0).slice(1));
  for (let k = 1; k < path.length; k++) {
    const e = w.edges[prevE[path[k]]];
    const fromA = e.a === path[k - 1];
    if (e.kind === 'ramp') marks.push({ i: pts.length - 1, kind: w.nodes[path[k - 1]].y > 5 ? 'exit' : 'enter', name: e.name });
    const seg = fromA ? e.pts : [...e.pts].reverse();
    pts.push(...seg.slice(1));
  }
  pts.push(dest.entry, [dest.spot.cx, dest.spot.cz]);
  return { pts, marks, dest, len: total + Math.hypot(dest.spot.cx - dest.entry[0], dest.spot.cz - dest.entry[1]) };
}

// つぎに すること（曲がる 方向と きょり）
export function guide(r: Route, x: number, z: number, yaw: number, onRoad = true): Guide {
  const p = r.pts;
  const toSpot = Math.hypot(r.dest.spot.cx - x, r.dest.spot.cz - z);
  const toEntry0 = Math.hypot(r.dest.entry[0] - x, r.dest.entry[1] - z);
  if (toSpot < 18) return { arrow: 'P', text: 'ここに とめてね', dist: null, near: true };
  if (toSpot < 70 && (!onRoad || toEntry0 < 12)) {
    const fx = -Math.sin(yaw);
    const fz = -Math.cos(yaw);
    const dx = (r.dest.spot.cx - x) / toSpot;
    const dz = (r.dest.spot.cz - z) / toSpot;
    const f = fx * dx + fz * dz;
    const s = fx * dz - fz * dx;
    const arrow = f > 0.7 ? '↑' : f < -0.7 ? '↓' : s > 0 ? '→' : '←';
    const word = f > 0.7 ? 'まえ' : f < -0.7 ? 'うしろ' : s > 0 ? 'みぎ' : 'ひだり';
    return { arrow, text: `P は ${word}`, dist: toSpot, near: true };
  }
  let acc = Math.hypot(p[1][0] - x, p[1][1] - z);
  for (let i = 1; i < p.length - 2; i++) {
    const mk = r.marks.find((m) => m.i === i);
    if (mk && mk.kind === 'exit') return { arrow: '↖', text: 'でぐち（ひだり）', dist: acc, near: false };
    if (mk && mk.kind === 'enter' && acc < 250) return { arrow: '↑', text: '高速の いりぐち', dist: acc, near: false };
    const inx = p[i][0] - p[i - 1][0];
    const inz = p[i][1] - p[i - 1][1];
    const ox = p[i + 1][0] - p[i][0];
    const oz = p[i + 1][1] - p[i][1];
    const li = Math.hypot(inx, inz) || 1;
    const lo = Math.hypot(ox, oz) || 1;
    const dot = (inx * ox + inz * oz) / (li * lo);
    const cross = (inx * oz - inz * ox) / (li * lo);
    if (i === 1) {
      const fx = -Math.sin(yaw);
      const fz = -Math.cos(yaw);
      if ((inx * fx + inz * fz) / li < -0.5 && acc > 8) return { arrow: '↩', text: 'Uターン', dist: null, near: false };
    }
    if (dot < 0.7 && li > 3 && lo > 3) return { arrow: cross > 0 ? '→' : '←', text: cross > 0 ? 'みぎ' : 'ひだり', dist: acc, near: false };
    acc += lo;
  }
  const e = r.pts[r.pts.length - 2];
  const toEntry = Math.hypot(e[0] - x, e[1] - z);
  if (toEntry < 70) {
    const fx = -Math.sin(yaw);
    const fz = -Math.cos(yaw);
    const sx = r.dest.spot.cx - e[0];
    const sz = r.dest.spot.cz - e[1];
    const side = fx * sz - fz * sx > 0 ? 'みぎがわ' : 'ひだりがわ';
    return { arrow: '★', text: `もうすぐ（${side}）`, dist: toEntry, near: true };
  }
  return { arrow: '↑', text: 'まっすぐ', dist: acc, near: false };
}

// ---------------- 大きな 地図 ----------------
export class MapView {
  el: HTMLDivElement;
  private cv: HTMLCanvasElement;
  private g: CanvasRenderingContext2D;
  private cx = 0;
  private cz = 0;
  private scale = 0.5;
  private pointers = new Map<number, { x: number; y: number }>();
  private moved = 0;
  private sel: Place | null = null;
  open = false;
  truck = { x: 0, z: 0, yaw: 0 };
  route: Route | null = null;
  target: Place | null = null;
  onGo: (p: Place) => void = () => {};

  constructor(parent: HTMLElement, private w: World, private all: () => Place[]) {
    this.el = document.createElement('div');
    this.el.id = 'map';
    this.el.hidden = true;
    this.el.innerHTML = `<canvas></canvas>
      <div class="mapbar"><b>ナビ</b><span class="mhint">ピンを さわると 行き先に できるよ</span><button class="mbtn" data-a="here">いまの ばしょ</button><button class="mbtn close" data-a="close">とじる</button></div>
      <div class="msheet" hidden><div class="mname"></div><button class="mgo">ここに いく</button></div>`;
    parent.appendChild(this.el);
    this.cv = this.el.querySelector('canvas')!;
    this.g = this.cv.getContext('2d')!;
    this.el.querySelector('[data-a=close]')!.addEventListener('click', () => this.hide());
    this.el.querySelector('[data-a=here]')!.addEventListener('click', () => {
      this.cx = this.truck.x;
      this.cz = this.truck.z;
      this.draw();
    });
    this.el.querySelector('.mgo')!.addEventListener('click', () => {
      if (this.sel) this.onGo(this.sel);
      this.hide();
    });
    this.cv.addEventListener('pointerdown', (e) => {
      this.cv.setPointerCapture(e.pointerId);
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      this.moved = 0;
    });
    this.cv.addEventListener('pointermove', (e) => {
      const p = this.pointers.get(e.pointerId);
      if (!p) return;
      if (this.pointers.size === 1) {
        this.cx -= (e.clientX - p.x) / this.scale;
        this.cz -= (e.clientY - p.y) / this.scale;
        this.moved += Math.abs(e.clientX - p.x) + Math.abs(e.clientY - p.y);
      } else if (this.pointers.size === 2) {
        const [a, b] = [...this.pointers.values()];
        const before = Math.hypot(a.x - b.x, a.y - b.y);
        p.x = e.clientX;
        p.y = e.clientY;
        const [a2, b2] = [...this.pointers.values()];
        const after = Math.hypot(a2.x - b2.x, a2.y - b2.y);
        if (before > 10) this.zoom(after / before);
        this.moved += 20;
      }
      p.x = e.clientX;
      p.y = e.clientY;
      this.draw();
    });
    const up = (e: PointerEvent) => {
      const p = this.pointers.get(e.pointerId);
      this.pointers.delete(e.pointerId);
      if (p && this.moved < 8 && this.pointers.size === 0) this.tap(e);
    };
    this.cv.addEventListener('pointerup', up);
    this.cv.addEventListener('pointercancel', (e) => this.pointers.delete(e.pointerId));
    this.cv.addEventListener('wheel', (e) => {
      e.preventDefault();
      this.zoom(e.deltaY < 0 ? 1.15 : 1 / 1.15);
      this.draw();
    });
  }

  private zoom(k: number) {
    this.scale = Math.max(0.03, Math.min(3, this.scale * k));
  }
  show(): void {
    this.open = true;
    this.el.hidden = false;
    const r = this.el.getBoundingClientRect();
    this.cv.width = Math.round(r.width * Math.min(2, devicePixelRatio));
    this.cv.height = Math.round(r.height * Math.min(2, devicePixelRatio));
    this.cx = this.truck.x;
    this.cz = this.truck.z - 60;
    this.scale = Math.max(0.3, Math.min(0.7, r.width / 700));
    this.sel = null;
    (this.el.querySelector('.msheet') as HTMLElement).hidden = true;
    this.draw();
  }
  hide(): void {
    this.open = false;
    this.el.hidden = true;
  }
  private toScreen(x: number, z: number): [number, number] {
    const r = this.cv.width / this.el.clientWidth;
    return [((x - this.cx) * this.scale + this.el.clientWidth / 2) * r, ((z - this.cz) * this.scale + this.el.clientHeight / 2) * r];
  }
  private tap(e: PointerEvent) {
    const rc = this.cv.getBoundingClientRect();
    const k = this.cv.width / rc.width;
    const mx = (e.clientX - rc.left) * k;
    const my = (e.clientY - rc.top) * k;
    let best: Place | null = null;
    let bd = 34 * k;
    for (const p of this.all()) {
      const [sx, sy] = this.toScreen(p.spot.cx, p.spot.cz);
      const d = Math.hypot(sx - mx, sy - my - 14 * k);
      if (d < bd) {
        bd = d;
        best = p;
      }
    }
    this.sel = best;
    const sh = this.el.querySelector('.msheet') as HTMLElement;
    sh.hidden = !best;
    if (best) (sh.querySelector('.mname') as HTMLElement).textContent = best.name;
    this.draw();
  }

  draw(): void {
    if (!this.open) return;
    const g = this.g;
    const k = this.cv.width / this.el.clientWidth;
    const W = this.w;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = '#cfe3b5';
    g.fillRect(0, 0, this.cv.width, this.cv.height);
    const rect = (q: number[], fill: string) => {
      const [a, b] = this.toScreen(q[0], q[1]);
      const [c, d] = this.toScreen(q[2], q[3]);
      g.fillStyle = fill;
      g.fillRect(a, b, c - a, d - b);
    };
    for (const t of W.towns) rect(t.r, '#ebe7de');
    for (const b of W.blocks) rect(b.r, '#f6f3ec');
    for (const a of W.areas) rect(a.r, a.color);
    // 線路
    {
      const [x0, y0] = this.toScreen(W.rail[0] + 8, W.rail[1]);
      const [, y1] = this.toScreen(W.rail[0] + 8, W.rail[3]);
      g.strokeStyle = '#6b7280';
      g.lineWidth = Math.max(3, 6 * this.scale) * k;
      g.beginPath();
      g.moveTo(x0, y0);
      g.lineTo(x0, y1);
      g.stroke();
      g.strokeStyle = '#fff';
      g.lineWidth = Math.max(1.5, 3 * this.scale) * k;
      g.setLineDash([10 * k, 10 * k]);
      g.stroke();
      g.setLineDash([]);
    }
    // 道
    for (const pass of [0, 1])
      for (const e of W.edges) {
        if (e.kind !== 'road') continue;
        const A = W.nodes[e.a];
        const B = W.nodes[e.b];
        const [ax, ay] = this.toScreen(A.x, A.z);
        const [bx, by] = this.toScreen(B.x, B.z);
        const w = Math.max(e.major ? 6 : 3.5, e.hw * 2 * this.scale) * k;
        g.strokeStyle = pass === 0 ? (e.major ? '#d9a441' : '#c9c3b6') : e.major ? '#ffd88a' : '#ffffff';
        g.lineWidth = pass === 0 ? w + 3 * k : w;
        g.lineCap = 'square';
        g.beginPath();
        g.moveTo(ax, ay);
        g.lineTo(bx, by);
        g.stroke();
      }
    // 高速道路と ランプ（緑）
    for (const pass of [0, 1])
      for (const e of W.edges) {
        if (e.kind === 'road') continue;
        const w = Math.max(e.kind === 'hwy' ? 5 : 3, (e.kind === 'hwy' ? 9 : 5) * this.scale) * k;
        g.strokeStyle = pass === 0 ? '#1b6e33' : '#3fbf6a';
        g.lineWidth = pass === 0 ? w + 3 * k : w;
        g.lineCap = 'round';
        g.lineJoin = 'round';
        g.beginPath();
        e.pts.forEach(([x, z], i) => {
          const [sx, sy] = this.toScreen(x, z);
          if (i) g.lineTo(sx, sy);
          else g.moveTo(sx, sy);
        });
        g.stroke();
      }
    // 街の 名前（とおくから 見た とき）
    if (this.scale < 0.25)
      for (const t of W.towns) {
        const [mx, my] = this.toScreen((t.r[0] + t.r[2]) / 2, (t.r[1] + t.r[3]) / 2);
        g.font = `900 ${20 * k}px "Hiragino Sans","BIZ UDPGothic","Meiryo",sans-serif`;
        g.lineWidth = 6 * k;
        g.strokeStyle = 'rgba(255,255,255,.9)';
        g.strokeText(TOWN_NAMES[t.name] ?? t.name, mx, my);
        g.fillStyle = '#1b2330';
        g.fillText(TOWN_NAMES[t.name] ?? t.name, mx, my);
      }
    // 道の 名前
    g.font = `800 ${12 * k}px "Hiragino Sans","BIZ UDPGothic","Meiryo",sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const named = new Set<string>();
    for (const e of W.edges) {
      if (!e.name || named.has(e.name)) continue;
      named.add(e.name);
      const A = W.nodes[e.a];
      const B = W.nodes[e.b];
      const [mx, my] = this.toScreen((A.x + B.x) / 2, (A.z + B.z) / 2);
      g.save();
      g.translate(mx, my);
      if (e.axis === 'z') g.rotate(-Math.PI / 2);
      g.fillStyle = '#7a5a12';
      g.fillText(e.name, 0, 0);
      g.restore();
    }
    for (const a of W.areas)
      if (a.label) {
        const [mx, my] = this.toScreen((a.r[0] + a.r[2]) / 2, (a.r[1] + a.r[3]) / 2);
        g.fillStyle = 'rgba(40,50,60,.75)';
        g.font = `700 ${12 * k}px "Hiragino Sans","BIZ UDPGothic","Meiryo",sans-serif`;
        g.fillText(a.label, mx, my);
      }
    // 道のり
    if (this.route) {
      g.strokeStyle = '#1c7ed6';
      g.lineWidth = 6 * k;
      g.lineJoin = 'round';
      g.beginPath();
      this.route.pts.forEach(([x, z], i) => {
        const [sx, sy] = this.toScreen(x, z);
        if (i) g.lineTo(sx, sy);
        else g.moveTo(sx, sy);
      });
      g.stroke();
    }
    // ピン
    for (const p of this.all()) {
      const [sx, sy] = this.toScreen(p.spot.cx, p.spot.cz);
      const big = p === this.target || p === this.sel;
      const rr = (big ? 15 : 11) * k;
      g.fillStyle = p.color;
      g.beginPath();
      g.arc(sx, sy - rr * 1.6, rr, Math.PI * 0.15, Math.PI * 0.85, true);
      g.lineTo(sx, sy);
      g.closePath();
      g.fill();
      g.strokeStyle = '#fff';
      g.lineWidth = 2.5 * k;
      g.stroke();
      g.fillStyle = '#fff';
      g.font = `900 ${(big ? 14 : 11) * k}px "Hiragino Sans","BIZ UDPGothic","Meiryo",sans-serif`;
      g.fillText(p.dock ? 'P' : p.kana.slice(0, 1), sx, sy - rr * 1.6);
      if (!p.dock || big) {
        g.font = `800 ${11 * k}px "Hiragino Sans","BIZ UDPGothic","Meiryo",sans-serif`;
        g.lineWidth = 4 * k;
        g.strokeStyle = 'rgba(255,255,255,.9)';
        g.strokeText(p.name, sx, sy + 10 * k);
        g.fillStyle = '#1b2330';
        g.fillText(p.name, sx, sy + 10 * k);
      }
    }
    // トラック
    {
      const [sx, sy] = this.toScreen(this.truck.x, this.truck.z);
      g.save();
      g.translate(sx, sy);
      g.rotate(-this.truck.yaw);
      g.fillStyle = '#e8402f';
      g.strokeStyle = '#fff';
      g.lineWidth = 3 * k;
      g.beginPath();
      g.moveTo(0, -14 * k);
      g.lineTo(10 * k, 11 * k);
      g.lineTo(0, 5 * k);
      g.lineTo(-10 * k, 11 * k);
      g.closePath();
      g.fill();
      g.stroke();
      g.restore();
    }
  }
}
