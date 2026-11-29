// まわりの 車：道の あみめを 走り、交差点で 曲がり、信号で とまる。トラックの まわりに いつも 何台か いる。
import * as THREE from 'three';
import { CAR_LEN, carMesh } from './vehicles';
import { LANE, type REdge, type RNode, type World } from './world';
import { LANE_V, type Hwy } from './hwy';
import { rng } from './tex';

type Kind = 'sedan' | 'kei' | 'van';
interface Turn {
  p0: THREE.Vector2;
  p1: THREE.Vector2;
  p2: THREE.Vector2;
  t: number;
  len: number;
  e: REdge;
  from: RNode;
  to: RNode;
  lane: number;
}
interface Car {
  mesh: THREE.Group;
  len: number;
  e: REdge;
  from: RNode;
  to: RNode;
  lane: number;
  s: number;
  v: number;
  vmax: number;
  turn: Turn | null;
  x: number;
  z: number;
  fx: number;
  fz: number;
}
export interface Obstacle {
  x: number;
  z: number;
}

const COLORS = ['#f4f4f2', '#f4f4f2', '#1a1b1e', '#b8bcc2', '#8a8f96', '#a3241f', '#1f4e8c', '#d7cdb8', '#2d5a3d', '#e7c93a', '#7fb3d5'];

export class Traffic {
  cars: Car[] = [];
  private r = rng(91);
  constructor(scene: THREE.Scene, private w: World, count: number, px: number, pz: number) {
    for (let i = 0; i < count; i++) {
      const kind: Kind = this.r() < 0.2 ? 'kei' : this.r() < 0.25 ? 'van' : 'sedan';
      const mesh = carMesh(kind, COLORS[Math.floor(this.r() * COLORS.length)]);
      scene.add(mesh);
      const c = { mesh, len: CAR_LEN[kind], vmax: 11 } as Car;
      this.spawn(c, px, pz, 40, 380);
      this.cars.push(c);
    }
  }

  private half(n: RNode, axis: 'x' | 'z') {
    return axis === 'z' ? n.hz : n.hx;
  }
  private dir(c: { from: RNode; to: RNode }) {
    const dx = c.to.x - c.from.x;
    const dz = c.to.z - c.from.z;
    const l = Math.hypot(dx, dz);
    return [dx / l, dz / l] as const;
  }
  private laneOff(e: REdge, lane: number) {
    return e.lanes === 1 ? e.hw / 2 : lane === 0 ? LANE * 0.5 : LANE * 1.5;
  }
  private posAt(e: REdge, from: RNode, to: RNode, lane: number, s: number) {
    const dx = (to.x - from.x) / e.len;
    const dz = (to.z - from.z) / e.len;
    const off = this.laneOff(e, lane);
    return [from.x + dx * s + dz * off, from.z + dz * s - dx * off] as const;
  }

  private spawn(c: Car, px: number, pz: number, dmin: number, dmax: number): void {
    const W = this.w;
    const near = W.edges.filter((e) => {
      if (e.kind !== 'road') return false;
      const A = W.nodes[e.a];
      const B = W.nodes[e.b];
      return Math.hypot((A.x + B.x) / 2 - px, (A.z + B.z) / 2 - pz) < dmax + e.len / 2;
    });
    if (!near.length) return;
    for (let tries = 0; tries < 60; tries++) {
      const e = near[Math.floor(this.r() * near.length)];
      const fwd = this.r() < 0.5;
      const from = W.nodes[fwd ? e.a : e.b];
      const to = W.nodes[fwd ? e.b : e.a];
      const lane = e.lanes > 1 && this.r() < 0.5 ? 1 : 0;
      const s0 = this.half(from, e.axis) + 4;
      const s1 = e.len - this.half(to, e.axis) - 16;
      if (s1 <= s0) continue;
      const s = s0 + this.r() * (s1 - s0);
      const [x, z] = this.posAt(e, from, to, lane, s);
      const d = Math.hypot(x - px, z - pz);
      if (d < dmin || d > dmax) continue;
      if (this.cars.some((o) => o !== c && Math.hypot(o.x - x, o.z - z) < 14)) continue;
      Object.assign(c, { e, from, to, lane, s, v: e.major ? 10 : 7, vmax: (e.major ? 13 : 8.5) * (0.85 + this.r() * 0.25), turn: null, x, z });
      const [fx, fz] = this.dir(c);
      c.fx = fx;
      c.fz = fz;
      return;
    }
  }

  // 交差点で つぎの 道を えらぶ
  private nextTurn(c: Car): Turn {
    const W = this.w;
    const n = c.to;
    const [dx, dz] = this.dir(c);
    let cand = n.edges.map((id) => W.edges[id]).filter((e) => e.id !== c.e.id && e.kind === 'road');
    if (!cand.length) cand = [c.e];
    const straight = cand.find((e) => {
      const o = W.nodes[e.a === n.id ? e.b : e.a];
      const ox = (o.x - n.x) / e.len;
      const oz = (o.z - n.z) / e.len;
      return ox * dx + oz * dz > 0.9;
    });
    const e = straight && this.r() < 0.55 ? straight : cand[Math.floor(this.r() * cand.length)];
    const to = W.nodes[e.a === n.id ? e.b : e.a];
    const ex = (to.x - n.x) / e.len;
    const ez = (to.z - n.z) / e.len;
    const cross = dx * ez - dz * ex; // >0 で 右
    const lane = e.lanes === 1 ? 0 : cross > 0.5 ? 0 : cross < -0.5 ? 1 : Math.min(c.lane, e.lanes - 1);
    const sEnd = c.e.len - this.half(n, c.e.axis);
    const [x0, z0] = this.posAt(c.e, c.from, n, c.lane, sEnd);
    const s2 = this.half(n, e.axis);
    const [x2, z2] = this.posAt(e, n, to, lane, s2);
    const p0 = new THREE.Vector2(x0, z0);
    const p2 = new THREE.Vector2(x2, z2);
    let p1: THREE.Vector2;
    if (Math.abs(cross) < 0.5) p1 = p0.clone().add(p2).multiplyScalar(0.5);
    else p1 = Math.abs(dx) > 0.5 ? new THREE.Vector2(x2, z0) : new THREE.Vector2(x0, z2);
    const len = (p0.distanceTo(p1) + p1.distanceTo(p2) + p0.distanceTo(p2)) / 2 + 0.01;
    return { p0, p1, p2, t: 0, len, e, from: n, to, lane };
  }

  update(dt: number, t: number, obstacles: Obstacle[], px: number, pz: number): void {
    const W = this.w;
    for (const c of this.cars) {
      if (Math.hypot(c.x - px, c.z - pz) > 480) this.spawn(c, px, pz, 220, 420);
      let gap = 1e9;
      let vmax = c.vmax;
      if (!c.turn) {
        const sEnd = c.e.len - this.half(c.to, c.e.axis);
        // 前の 車
        for (const o of this.cars) {
          if (o === c) continue;
          if (!o.turn && o.e === c.e && o.to === c.to && o.lane === c.lane && o.s > c.s) gap = Math.min(gap, o.s - c.s - (o.len + c.len) / 2);
        }
        // 信号・止まれ
        const stopS = c.e.len - W.stopOffset(c.to, c.e.axis) - 0.6;
        const dStop = stopS - c.s - c.len / 2;
        if (c.to.sig) {
          const l = W.light(c.to, c.e.axis);
          if (l === 'r' || (l === 'y' && dStop > c.v * c.v / 7)) if (dStop > -1) gap = Math.min(gap, dStop);
        } else if (c.to.stop && c.e.axis === 'z' && dStop > -1 && dStop < 14) vmax = Math.min(vmax, 3.5);
        if (!c.e.major && dStop < 20) vmax = Math.min(vmax, 6.5);
        // 交差点の 先が つまって いたら 入らない
        if (c.s + c.len / 2 > sEnd - 8 && !c.turn) {
          const busy = this.cars.some((o) => o !== c && o.turn && o.turn.from === c.to && o.turn.t < 0.5);
          if (busy) gap = Math.min(gap, sEnd - 1 - c.s - c.len / 2);
        }
      } else vmax = Math.min(vmax, 6);
      // トラック・パトカー
      for (const o of obstacles) {
        const ax = o.x - c.x;
        const az = o.z - c.z;
        const along = ax * c.fx + az * c.fz;
        const lat = Math.abs(ax * c.fz - az * c.fx);
        if (along > 0 && along < 35 && lat < 2.3) gap = Math.min(gap, along - c.len / 2 - 3.6);
      }
      const want = Math.min(vmax, Math.sqrt(Math.max(0, 2 * 3.5 * (gap - 1.5))));
      c.v += Math.max(-7 * dt, Math.min(2 * dt, want - c.v));
      if (gap < 0.2) c.v = Math.min(c.v, 0);
      c.v = Math.max(0, c.v);
      // すすむ
      if (c.turn) {
        const T = c.turn;
        T.t += (c.v * dt) / T.len;
        if (T.t >= 1) {
          Object.assign(c, { e: T.e, from: T.from, to: T.to, lane: T.lane, s: this.half(T.from, T.e.axis), turn: null });
        } else {
          const u = T.t;
          const m = 1 - u;
          c.x = m * m * T.p0.x + 2 * m * u * T.p1.x + u * u * T.p2.x;
          c.z = m * m * T.p0.y + 2 * m * u * T.p1.y + u * u * T.p2.y;
          const tx = 2 * m * (T.p1.x - T.p0.x) + 2 * u * (T.p2.x - T.p1.x);
          const tz = 2 * m * (T.p1.y - T.p0.y) + 2 * u * (T.p2.y - T.p1.y);
          const l = Math.hypot(tx, tz) || 1;
          c.fx = tx / l;
          c.fz = tz / l;
        }
      }
      if (!c.turn) {
        c.s += c.v * dt;
        const sEnd = c.e.len - this.half(c.to, c.e.axis);
        if (c.s >= sEnd) c.turn = this.nextTurn(c);
        else {
          const [x, z] = this.posAt(c.e, c.from, c.to, c.lane, c.s);
          c.x = x;
          c.z = z;
          const [fx, fz] = this.dir(c);
          c.fx = fx;
          c.fz = fz;
        }
      }
      c.mesh.position.set(c.x, 0, c.z);
      c.mesh.rotation.y = Math.atan2(-c.fx, -c.fz);
    }
    void t;
  }

  // トラック（向きの ある 長方形）と ぶつかるか
  hits(x: number, z: number, yaw: number, y = 0): boolean {
    if (y > 3) return false;
    return obbHit(x, z, yaw, this.cars);
  }
}

// トラック（向きの ある 長方形）と 車が ぶつかるか
export function obbHit(x: number, z: number, yaw: number, cars: { x: number; z: number; fx: number; fz: number; len: number }[]): boolean {
  const tf = [-Math.sin(yaw), -Math.cos(yaw)];
    const tr = [Math.cos(yaw), -Math.sin(yaw)];
    const th = [1.02, 3.15];
    for (const c of cars) {
      const dx = c.x - x;
      const dz = c.z - z;
      if (dx * dx + dz * dz > 64) continue;
      const cf = [c.fx, c.fz];
      const cr = [-c.fz, c.fx];
      const ch = [0.9, c.len / 2];
      const axes = [tr, tf, cr, cf];
      let sep = false;
      for (const a of axes) {
        const dist = Math.abs(dx * a[0] + dz * a[1]);
        const ra = th[0] * Math.abs(tr[0] * a[0] + tr[1] * a[1]) + th[1] * Math.abs(tf[0] * a[0] + tf[1] * a[1]);
        const rb = ch[0] * Math.abs(cr[0] * a[0] + cr[1] * a[1]) + ch[1] * Math.abs(cf[0] * a[0] + cf[1] * a[1]);
        if (dist > ra + rb) {
          sep = true;
          break;
        }
      }
      if (!sep) return true;
    }
    return false;
}

// ---------------- 高速道路の 車 ----------------
interface HCar {
  mesh: THREE.Group;
  s: number;
  dir: 1 | -1;
  lane: number;
  v: number;
  vmax: number;
  len: number;
  x: number;
  z: number;
  y: number;
  fx: number;
  fz: number;
}
export class HwyTraffic {
  cars: HCar[] = [];
  private r = rng(17);
  constructor(scene: THREE.Scene, private h: Hwy, count: number) {
    for (let i = 0; i < count; i++) {
      const kind: Kind = this.r() < 0.15 ? 'kei' : this.r() < 0.35 ? 'van' : 'sedan';
      const mesh = carMesh(kind, COLORS[Math.floor(this.r() * COLORS.length)]);
      scene.add(mesh);
      const c: HCar = { mesh, s: 0, dir: 1, lane: 0, v: 22, vmax: 22, len: CAR_LEN[kind], x: 0, z: 0, y: 0, fx: 0, fz: 0 };
      this.spawn(c, 1200 + this.r() * 2000, 0, 900);
      this.cars.push(c);
    }
  }
  private spawn(c: HCar, ps: number, dmin: number, dmax: number) {
    for (let k = 0; k < 30; k++) {
      const s = ps + (this.r() < 0.5 ? -1 : 1) * (dmin + this.r() * (dmax - dmin));
      if (s < 380 || s > this.h.len - 380) continue;
      const dir: 1 | -1 = this.r() < 0.5 ? 1 : -1;
      const lane = this.r() < 0.65 ? 1 : 0;
      if (this.cars.some((o) => o !== c && o.dir === dir && o.lane === lane && Math.abs(o.s - s) < 40)) continue;
      Object.assign(c, { s, dir, lane, vmax: (lane === 0 ? 25 : 21) + this.r() * 4 });
      c.v = c.vmax;
      return;
    }
  }
  update(dt: number, tx: number, tz: number, ty: number): void {
    const P = this.h.path;
    const pn = P.nearest(tx, tz);
    const ps = pn.s;
    const onHwy = ty > 5;
    for (const c of this.cars) {
      if (Math.abs(c.s - ps) > 900 || c.s < 360 || c.s > this.h.len - 360) this.spawn(c, ps, 450, 850);
      let gap = 1e9;
      for (const o of this.cars) {
        if (o === c || o.dir !== c.dir || o.lane !== c.lane) continue;
        const d = (o.s - c.s) * c.dir - (o.len + c.len) / 2;
        if (d > -1 && d < gap) gap = d;
      }
      if (onHwy) {
        const v = c.dir * LANE_V[c.lane];
        const d = (ps - c.s) * c.dir - c.len / 2 - 3.4;
        if (Math.abs(pn.v - v) < 2.6 && d > -2 && d < gap) gap = d;
      }
      const want = Math.min(c.vmax, Math.sqrt(Math.max(0, 2 * 3.5 * (gap - 4))));
      c.v += Math.max(-7 * dt, Math.min(2 * dt, want - c.v));
      c.v = Math.max(0, c.v);
      c.s += c.v * c.dir * dt;
      const a = P.at(c.s);
      const [x, z] = P.off(c.s, c.dir * LANE_V[c.lane]);
      c.x = x;
      c.z = z;
      c.y = this.h.y(c.s);
      c.fx = a.dx * c.dir;
      c.fz = a.dz * c.dir;
      c.mesh.position.set(x, c.y, z);
      c.mesh.rotation.y = Math.atan2(-c.fx, -c.fz);
    }
  }
  hits(x: number, z: number, yaw: number, y: number): boolean {
    if (y < 5) return false;
    return obbHit(x, z, yaw, this.cars);
  }
}
