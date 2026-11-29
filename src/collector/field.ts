// マップを あるく 画面：えがく・うごく・野生の生き物・話しかける。
import charPng from './assets/character.png';
import overPng from './assets/overworld.png';
import { CENTER_HABITATS, ROUTE_POOL, SPECIES, SPECIES_IDS, spotOf, type Spot, type Star } from './data/species';
import { HABITAT, MAPS, SOLID, type GameMap, type MapObj, type Npc, type Warp } from './maps';
import { makeMon, stageOf, type Mon } from './mon';
import { bossSprite, monSprite } from './sprites';
import { areaLevels, routeLevels, starRoll } from './bosses';
import type { BossId } from '../venom/data';
import type { Pos, Save } from './state';

export const VIEW_W = 192;
export const VIEW_H = 224;
const T = 16;
const MOVE_MS = 150;
const DIRS: [number, number][] = [[0, 1], [1, 0], [0, -1], [-1, 0]];

type Crop = [number, number, number, number];
const C: Record<string, Crop> = {
  grass: [0, 0, 16, 16], tall: [192, 80, 16, 16], dirt: [16, 480, 16, 16], stone: [368, 16, 16, 16], water: [272, 16, 16, 16],
  flower: [0, 128, 16, 16], tree: [80, 256, 32, 32], rock: [66, 22, 30, 24],
  house1: [96, 0, 80, 80], house2: [176, 0, 80, 80], stall: [288, 356, 80, 88], fountain: [352, 144, 48, 48],
  tower: [0, 336, 48, 112], cave: [168, 500, 48, 44], sign: [544, 32, 17, 18], crates: [480, 0, 32, 32],
  log: [48, 80, 48, 16], stump: [496, 50, 46, 30], bush: [0, 240, 16, 16],
};

export interface WildEnt {
  mon: Mon;
  x: number;
  y: number;
  fx: number;
  fy: number;
  mstart: number;
  next: number;
  face: number;
  alert: boolean;
  home: string;
  chase: number;
}

export interface FieldHooks {
  onWild: (w: WildEnt) => void;
  onAct: (act: string, npc?: Npc) => void;
  onTalk: (lines: string[]) => void;
  onWarp: (w: Warp) => void;
  onStep: () => void;
}

function img(src: string): Promise<HTMLImageElement> {
  return new Promise((r) => {
    const i = new Image();
    i.onload = () => r(i);
    i.src = src;
  });
}

const rand = (a: number, b: number) => a + Math.floor(Math.random() * (b - a + 1));

export class Field {
  cv: HTMLCanvasElement;
  g: CanvasRenderingContext2D;
  over!: HTMLImageElement;
  ch!: HTMLImageElement;
  map!: GameMap;
  s: Save;
  hooks: FieldHooks;
  held: number | null = null;
  mv: { active: boolean; fx: number; fy: number; tx: number; ty: number; start: number } = { active: false, fx: 0, fy: 0, tx: 0, ty: 0, start: 0 };
  wilds: WildEnt[] = [];
  habitatTiles: [number, number, string][] = [];
  wildTarget = 0;
  spawnAt = 0;
  grace = 0;
  active = false; // うごける とき true
  sprites = new Map<string, HTMLCanvasElement>();

  constructor(cv: HTMLCanvasElement, s: Save, hooks: FieldHooks) {
    this.cv = cv;
    this.g = cv.getContext('2d')!;
    this.s = s;
    this.hooks = hooks;
  }

  async init(): Promise<void> {
    [this.over, this.ch] = await Promise.all([img(overPng), img(charPng)]);
    this.enter(this.s.pos.map);
    requestAnimationFrame(this.loop);
  }

  get pos(): Pos {
    return this.s.pos;
  }

  enter(mapId: string): void {
    this.map = MAPS[mapId];
    this.s.pos.map = mapId;
    this.wilds = [];
    this.habitatTiles = [];
    this.map.rows.forEach((r, y) => [...r].forEach((c, x) => HABITAT.has(c) && this.habitatTiles.push([x, y, c])));
    this.wildTarget = this.map.wild ? Math.max(3, Math.min(9, Math.round(this.habitatTiles.length / 14))) : 0;
    for (let i = 0; i < this.wildTarget; i++) this.spawnOne(5);
    this.spawnAt = performance.now() + 5000;
  }

  tile(x: number, y: number): string {
    const r = this.map.rows[y];
    if (!r || x < 0 || x >= r.length) return '#';
    return r[x];
  }

  objAt(x: number, y: number): MapObj | undefined {
    return this.map.objs.find((o) => {
      const [sx, sy, w, h] = o.solid;
      return x >= sx && x < sx + w && y >= sy && y < sy + h;
    });
  }
  doorAt(x: number, y: number): MapObj | undefined {
    return this.map.objs.find((o) => o.door && o.door.x === x && o.door.y === y);
  }
  npcAt(x: number, y: number): Npc | undefined {
    return this.map.npcs.find((n) => n.x === x && n.y === y);
  }
  blocked(x: number, y: number): boolean {
    return SOLID.has(this.tile(x, y)) || !!this.objAt(x, y) || !!this.npcAt(x, y) || !!this.doorAt(x, y);
  }

  // ---------------- 野生 ----------------
  // その マスに すむ 生き物だけ 出す（くさむら／うみの あさせ／川や池の みずべ）
  pickWild(c: string): Mon | null {
    const w = this.map.wild!;
    const spot: Spot = c === '=' ? 'sea' : c === 'w' ? 'fresh' : 'grass';
    let lv: number;
    let pool: string[];
    if (w.pool === 'tower') {
      // タワー：どの エリアの 生き物も いる。★★と ★★★ だけ
      lv = rand(28, 32);
      const star = Math.random() < 0.7 ? 2 : 3;
      pool = SPECIES_IDS.filter((id) => SPECIES[id].star === star && spotOf(SPECIES[id]) === spot);
    } else if (w.pool === 'route') {
      // 野原：どこにでも いる ★と ★★の 生き物だけ。つよさは たおした ボスの 数で きまる
      const [lo, hi] = routeLevels(this.s);
      lv = rand(lo, hi);
      const pick = ROUTE_POOL.filter((id) => spotOf(SPECIES[id]) === spot);
      const star = Math.random() < 0.8 ? 1 : 2;
      pool = pick.filter((id) => SPECIES[id].star === star);
      if (!pool.length) pool = pick;
    } else if (w.pool === 'center') {
      lv = rand(w.lv?.[0] ?? 2, w.lv?.[1] ?? 6);
      pool = SPECIES_IDS.filter((id) => {
        const s = SPECIES[id];
        return s.star === 1 && spotOf(s) === spot && CENTER_HABITATS.includes(s.habitat ?? '');
      });
    } else {
      const [lo, hi] = areaLevels(this.s, w.pool, !!w.dungeon);
      lv = rand(lo, hi);
      const pick = SPECIES_IDS.filter((id) => SPECIES[id].area === w.pool && spotOf(SPECIES[id]) === spot);
      let star: Star = starRoll(this.s.stage[w.pool], !!w.dungeon);
      pool = [];
      while (!pool.length && star >= 1) {
        pool = pick.filter((id) => SPECIES[id].star === star);
        star = (star - 1) as Star;
      }
      if (!pool.length) pool = pick;
    }
    if (!pool.length) return null;
    const sp = pool[Math.floor(Math.random() * pool.length)];
    return makeMon(sp, lv);
  }

  spawnOne(minDist: number): void {
    if (!this.habitatTiles.length) return;
    for (let t = 0; t < 40; t++) {
      const [x, y, c] = this.habitatTiles[Math.floor(Math.random() * this.habitatTiles.length)];
      if (Math.abs(x - this.pos.x) + Math.abs(y - this.pos.y) < minDist) continue;
      if (this.wilds.some((w) => w.x === x && w.y === y)) continue;
      const mon = this.pickWild(c);
      if (!mon) continue;
      const star = SPECIES[mon.sp].star;
      this.wilds.push({ mon, x, y, fx: x, fy: y, mstart: 0, next: performance.now() + rand(400, 1600), face: Math.random() < 0.5 ? 1 : 3, alert: false, home: c, chase: 0.3 + star * 0.12 });
      void this.loadSprite(mon);
      return;
    }
  }

  async loadSprite(m: Mon): Promise<void> {
    const key = `${m.sp}:${stageOf(m.lv)}`;
    if (this.sprites.has(key)) return;
    this.sprites.set(key, await monSprite(m.sp, stageOf(m.lv), 24));
  }

  loading = new Set<string>();
  async loadBoss(key: string): Promise<void> {
    if (this.loading.has(key)) return;
    this.loading.add(key);
    this.sprites.set(key, await bossSprite(key.slice(5) as BossId, 40, true));
  }

  removeWild(w: WildEnt): void {
    this.wilds = this.wilds.filter((x) => x !== w);
    this.grace = performance.now() + 1800;
  }

  playerAt(x: number, y: number): boolean {
    return (this.pos.x === x && this.pos.y === y) || (this.mv.active && this.mv.tx === x && this.mv.ty === y);
  }

  wildStep(w: WildEnt, now: number): void {
    const dist = (x: number, y: number) => Math.abs(x - this.pos.x) + Math.abs(y - this.pos.y);
    w.alert = dist(w.x, w.y) <= 4 && HABITAT.has(this.tile(this.pos.x, this.pos.y));
    let dirs = [...DIRS].sort(() => Math.random() - 0.5);
    if (w.alert && Math.random() < w.chase) dirs = dirs.sort((a, b) => dist(w.x + a[0], w.y + a[1]) - dist(w.x + b[0], w.y + b[1]));
    else if (Math.random() < 0.35) return;
    for (const [dx, dy] of dirs) {
      const nx = w.x + dx;
      const ny = w.y + dy;
      if (this.tile(nx, ny) !== w.home) continue;
      if (this.wilds.some((o) => o !== w && o.x === nx && o.y === ny)) continue;
      if (dx) w.face = dx < 0 ? 3 : 1;
      if (this.playerAt(nx, ny)) {
        if (now > this.grace && this.active) this.touch(w);
        return;
      }
      w.fx = w.x;
      w.fy = w.y;
      w.x = nx;
      w.y = ny;
      w.mstart = now;
      return;
    }
  }

  touch(w: WildEnt): void {
    this.active = false;
    this.held = null;
    this.hooks.onWild(w);
  }

  // ---------------- うごく ----------------
  tryMove(dir: number): void {
    this.pos.dir = dir as Pos['dir'];
    const [dx, dy] = DIRS[dir];
    const nx = this.pos.x + dx;
    const ny = this.pos.y + dy;
    const w = this.wilds.find((o) => o.x === nx && o.y === ny);
    if (w) return this.touch(w);
    const warp = this.map.warps.find((o) => o.x === nx && o.y === ny);
    const door = this.doorAt(nx, ny);
    if (door) {
      this.held = null;
      this.active = false;
      return this.hooks.onAct(door.door!.act);
    }
    if (warp && warp.lock) {
      this.held = null;
      this.active = false;
      return this.hooks.onTalk([warp.lock]);
    }
    if (this.blocked(nx, ny) && !warp) return;
    this.mv = { active: true, fx: this.pos.x, fy: this.pos.y, tx: nx, ty: ny, start: performance.now() };
  }

  arrive(): void {
    this.pos.x = this.mv.tx;
    this.pos.y = this.mv.ty;
    this.hooks.onStep();
    const warp = this.map.warps.find((o) => o.x === this.pos.x && o.y === this.pos.y && !o.lock);
    if (warp) {
      this.held = null;
      this.active = false;
      this.hooks.onWarp(warp);
    }
  }

  interact(): void {
    if (!this.active || this.mv.active) return;
    const [dx, dy] = DIRS[this.pos.dir];
    const x = this.pos.x + dx;
    const y = this.pos.y + dy;
    const npc = this.npcAt(x, y);
    if (npc) {
      npc.dir = ((this.pos.dir + 2) % 4) as Npc['dir'];
      this.active = false;
      if (npc.act) return this.hooks.onAct(npc.act, npc);
      return this.hooks.onTalk(npc.talk ?? []);
    }
    const door = this.doorAt(x, y);
    if (door) {
      this.active = false;
      return this.hooks.onAct(door.door!.act);
    }
    const o = this.objAt(x, y);
    if (o?.text?.length) {
      this.active = false;
      return this.hooks.onTalk(o.text);
    }
    // くさむらの 野生
    const w = this.wilds.find((q) => q.x === x && q.y === y);
    if (w) this.touch(w);
  }

  // ---------------- えがく ----------------
  loop = (now: number): void => {
    requestAnimationFrame(this.loop);
    if (!this.map) return;
    if (this.mv.active && now - this.mv.start >= MOVE_MS) {
      this.mv.active = false;
      this.arrive();
    }
    if (!this.mv.active && this.held != null && this.active) this.tryMove(this.held);
    if (this.active) {
      for (const w of this.wilds) {
        if (now >= w.next) {
          this.wildStep(w, now);
          if (!this.active) break;
          w.next = now + (w.alert ? rand(450, 850) : rand(800, 1800));
        }
      }
      if (now > this.spawnAt) {
        if (this.wilds.length < this.wildTarget) this.spawnOne(6);
        this.spawnAt = now + 6000;
      }
    }
    this.draw(now);
  };

  // テーマ（さばく・うみ・ジャングル）ようの タイルを いちどだけ つくる
  tiles = new Map<string, HTMLCanvasElement>();
  makeTile(name: string): HTMLCanvasElement {
    const big = name === 'jtree' || name === 'ftree';
    const c = document.createElement('canvas');
    c.width = big ? 32 : 16;
    c.height = big ? 32 : 16;
    const g = c.getContext('2d')!;
    g.imageSmoothingEnabled = false;
    const from = (k: string, filter: string) => {
      const r = C[k];
      g.filter = filter;
      g.drawImage(this.over, r[0], r[1], r[2], r[3], 0, 0, r[2], r[3]);
      g.filter = 'none';
    };
    const sand = () => {
      g.fillStyle = '#ead9a0';
      g.fillRect(0, 0, 16, 16);
      for (const [x, y, col] of [[2, 3, '#d9c283'], [9, 1, '#f4e7bd'], [12, 7, '#d9c283'], [5, 10, '#f4e7bd'], [1, 13, '#d9c283'], [11, 13, '#d9c283'], [7, 6, '#e0cb8f']] as [number, number, string][]) {
        g.fillStyle = col;
        g.fillRect(x, y, 2, 1);
      }
    };
    if (name === 'sand') sand();
    else if (name === 'dry') {
      sand();
      for (let i = 0; i < 5; i++) {
        const x = 1 + i * 3;
        g.fillStyle = '#9c8436';
        g.fillRect(x, 6 + (i % 2), 1, 9);
        g.fillStyle = '#c8ad58';
        g.fillRect(x + 1, 4 + (i % 3), 1, 8);
      }
    } else if (name === 'jgrass') from('grass', 'hue-rotate(28deg) brightness(.66) saturate(1.5)');
    else if (name === 'jtall') from('tall', 'hue-rotate(32deg) brightness(.6) saturate(1.6)');
    else if (name === 'jtree') from('tree', 'hue-rotate(30deg) brightness(.55) saturate(1.5)');
    else if (name === 'fgrass') from('grass', 'brightness(1.08) saturate(1.15)');
    else if (name === 'ftall') from('tall', 'brightness(1.05) saturate(1.2)');
    else if (name === 'ftree') from('tree', 'hue-rotate(-12deg) brightness(1.05) saturate(1.1)');
    else if (name === 'bush' || name === 'jbush') from('bush', name === 'jbush' ? 'hue-rotate(30deg) brightness(.6) saturate(1.5)' : 'none');
    else if (name === 'brick') g.drawImage(this.over, 368, 64, 16, 16, 0, 0, 16, 16);
    else from(name, 'none');
    return c;
  }
  tileImg(name: string, dx: number, dy: number): void {
    if (name === 'grass' || name === 'tall') return this.crop(name, dx, dy);
    let t = this.tiles.get(name);
    if (!t) {
      t = this.makeTile(name);
      this.tiles.set(name, t);
    }
    this.g.drawImage(t, Math.round(dx), Math.round(dy));
  }

  crop(k: string, dx: number, dy: number): void {
    const c = C[k];
    this.g.drawImage(this.over, c[0], c[1], c[2], c[3], Math.round(dx), Math.round(dy), c[2], c[3]);
  }

  // がめんの たかさに あわせて 見える マスの 数を かえる（よこは 12マスで こてい）
  vh = VIEW_H;
  fit(): void {
    const w = this.cv.clientWidth;
    const h = this.cv.clientHeight;
    if (!w || !h) return;
    const vh = Math.max(144, Math.min(400, Math.round((VIEW_W * h) / w)));
    if (vh !== this.vh) {
      this.vh = vh;
      this.cv.height = vh;
    }
  }

  draw(now: number): void {
    this.fit();
    const g = this.g;
    g.imageSmoothingEnabled = false;
    const m = this.map;
    const W = m.rows[0].length;
    const H = m.rows.length;
    let px = this.pos.x;
    let py = this.pos.y;
    if (this.mv.active) {
      const k = Math.min(1, (now - this.mv.start) / MOVE_MS);
      px = this.mv.fx + (this.mv.tx - this.mv.fx) * k;
      py = this.mv.fy + (this.mv.ty - this.mv.fy) * k;
    }
    const cx = Math.round(Math.max(0, Math.min(W * T - VIEW_W, px * T - VIEW_W / 2 + T / 2)));
    const cy = Math.round(Math.max(0, Math.min(H * T - this.vh, py * T - this.vh / 2 + T / 2)));
    g.fillStyle = '#2f6b3c';
    g.fillRect(0, 0, VIEW_W, this.vh);
    const x0 = Math.floor(cx / T);
    const y0 = Math.floor(cy / T);
    // 地面
    for (let y = y0; y <= y0 + this.vh / T + 1; y++)
      for (let x = x0; x <= x0 + VIEW_W / T + 1; x++) {
        const c = this.tile(x, y);
        const sx = x * T - cx;
        const sy = y * T - cy;
        if (y < 0 || y >= H || x < 0 || x >= W) continue;
        const th = m.theme;
        if (c === ',') this.tileImg(th === 'jungle' ? 'jtall' : th === 'forest' ? 'ftall' : 'tall', sx, sy);
        else if (c === ':') this.tileImg('dry', sx, sy);
        else if (c === 'd') this.tileImg('sand', sx, sy);
        else if (c === 'k') this.tileImg('brick', sx, sy);
        else if (c === '_') this.crop('dirt', sx, sy);
        else if (c === 's') this.crop('stone', sx, sy);
        else if (c === '~' || c === '=' || c === 'w') {
          this.crop('water', sx, sy);
          if (c === '=') {
            g.fillStyle = 'rgba(190,240,255,.35)';
            g.fillRect(sx, sy, T, T);
          } else if (c === 'w') {
            // 川や池の あさせ（すこし みどりがかった みず）
            g.fillStyle = 'rgba(150,210,150,.4)';
            g.fillRect(sx, sy, T, T);
          }
        } else {
          this.tileImg(th === 'desert' || th === 'beach' ? 'sand' : th === 'jungle' ? 'jgrass' : th === 'forest' ? 'fgrass' : 'grass', sx, sy);
          if (c === 'f') this.crop('flower', sx, sy);
          else if (c === 'b') this.tileImg(th === 'jungle' ? 'jbush' : 'bush', sx, sy);
        }
      }
    // たてもの・き・人・生き物を 下にある じゅんに
    type D = { y: number; f: () => void };
    const list: D[] = [];
    for (let y = y0 - 2; y <= y0 + this.vh / T + 2; y++)
      for (let x = x0 - 1; x <= x0 + VIEW_W / T + 1; x++) {
        const c = this.tile(x, y);
        if (y < 0 || y >= H || x < 0 || x >= W) continue;
        if (c === '#') {
          if (m.theme === 'desert') list.push({ y: y + 1, f: () => this.crop('rock', x * T - cx - 7, y * T - cy - 12) });
          else if (m.theme === 'jungle') list.push({ y: y + 1, f: () => this.tileImg('jtree', x * T - cx - 8, y * T - cy - 16) });
          else if (m.theme === 'forest') list.push({ y: y + 1, f: () => this.tileImg('ftree', x * T - cx - 8, y * T - cy - 16) });
          else list.push({ y: y + 1, f: () => this.crop('tree', x * T - cx - 8, y * T - cy - 16) });
        }
        else if (c === 'r') list.push({ y: y + 1, f: () => this.crop('rock', x * T - cx - 7, y * T - cy - 12) });
      }
    for (const o of m.objs) {
      if (o.k === 'warpstone') {
        list.push({ y: o.solid[1] + 1, f: () => this.drawStone(o.x * T - cx, o.y * T - cy, now) });
        continue;
      }
      const c = C[o.k];
      if (!c) continue;
      list.push({ y: o.solid[1] + o.solid[3], f: () => this.crop(o.k, o.x * T - cx, o.y * T - cy) });
    }
    for (const n of m.npcs)
      list.push({
        y: n.y + 1,
        f: () => {
          if (n.look.startsWith('boss:')) {
            const sp = this.sprites.get(n.look);
            if (sp) g.drawImage(sp, n.x * T - cx - 12, n.y * T - cy - 24 + (Math.floor(now / 600) % 2));
            else void this.loadBoss(n.look);
            return;
          }
          g.filter = n.look;
          g.drawImage(this.ch, 0, n.dir * 32, 16, 32, n.x * T - cx, n.y * T - cy - 16, 16, 32);
          g.filter = 'none';
        },
      });
    for (const w of this.wilds) {
      const k = Math.min(1, (now - w.mstart) / 260);
      const wx = w.fx + (w.x - w.fx) * k;
      const wy = w.fy + (w.y - w.fy) * k;
      list.push({ y: wy + 1, f: () => this.drawWild(w, wx * T - cx, wy * T - cy, now) });
    }
    const frame = this.mv.active ? Math.floor(now / 110) % 4 : 0;
    list.push({
      y: py + 1.01,
      f: () => {
        g.drawImage(this.ch, frame * 16, this.pos.dir * 32, 16, 32, Math.round(px * T - cx), Math.round(py * T - cy - 16), 16, 32);
        if (this.tile(Math.round(px), Math.round(py)) === ',') this.g.drawImage(this.over, C.tall[0], C.tall[1] + 8, 16, 8, Math.round(px * T - cx), Math.round(py * T - cy + 8), 16, 8);
      },
    });
    list.sort((a, b) => a.y - b.y).forEach((d) => d.f());
    if (m.dark) {
      const sx = px * T - cx + 8;
      const sy = py * T - cy;
      const grd = g.createRadialGradient(sx, sy, 20, sx, sy, 105);
      grd.addColorStop(0, 'rgba(10,6,20,.12)');
      grd.addColorStop(1, 'rgba(10,6,20,.82)');
      g.fillStyle = grd;
      g.fillRect(0, 0, VIEW_W, this.vh);
    }
  }

  // ワープの いし（あおく ひかる いし）
  drawStone(sx: number, sy: number, now: number): void {
    const g = this.g;
    const x = Math.round(sx);
    const y = Math.round(sy);
    const glow = 0.35 + 0.25 * Math.sin(now / 300);
    g.fillStyle = `rgba(120,220,255,${glow})`;
    g.fillRect(x + 1, y + 11, 14, 5);
    g.fillStyle = '#3b3f52';
    g.fillRect(x + 3, y - 6, 10, 20);
    g.fillRect(x + 4, y - 8, 8, 2);
    g.fillStyle = '#8a90a8';
    g.fillRect(x + 4, y - 6, 8, 19);
    g.fillRect(x + 5, y - 7, 6, 1);
    g.fillStyle = '#b8bed4';
    g.fillRect(x + 4, y - 6, 2, 18);
    g.fillStyle = `rgba(90,230,255,${0.7 + glow / 2})`;
    g.fillRect(x + 7, y - 3, 2, 8);
    g.fillRect(x + 6, y - 1, 4, 3);
    g.fillStyle = '#ffffff';
    g.fillRect(x + 7, y - 2, 1, 2);
  }

  drawWild(w: WildEnt, sx: number, sy: number, now: number): void {
    const g = this.g;
    const sp = this.sprites.get(`${w.mon.sp}:${stageOf(w.mon.lv)}`);
    const hop = Math.floor(now / 500 + w.x) % 2 ? -1 : 0;
    if (sp) {
      if (w.face === 3) {
        g.save();
        g.translate(Math.round(sx) + 20, 0);
        g.scale(-1, 1);
        g.drawImage(sp, 0, Math.round(sy) - 8 + hop);
        g.restore();
      } else g.drawImage(sp, Math.round(sx) - 4, Math.round(sy) - 8 + hop);
    } else {
      g.fillStyle = '#3a2f55';
      g.fillRect(sx + 4, sy + 4, 8, 8);
    }
    if (w.home === ',') g.drawImage(this.over, C.tall[0], C.tall[1] + 9, 16, 7, Math.round(sx), Math.round(sy) + 9, 16, 7);
    if (SPECIES[w.mon.sp].star === 3 && Math.floor(now / 250) % 2) {
      g.fillStyle = '#fff7b0';
      g.fillRect(sx + 14, sy - 6, 1, 5);
      g.fillRect(sx + 12, sy - 4, 5, 1);
      g.fillRect(sx + 1, sy + 2, 1, 3);
      g.fillRect(sx, sy + 3, 3, 1);
    }
    if (w.alert) {
      g.fillStyle = '#1c1424';
      g.fillRect(sx + 5, sy - 16, 6, 11);
      g.fillStyle = '#ffd23f';
      g.fillRect(sx + 6, sy - 15, 4, 6);
      g.fillRect(sx + 6, sy - 8, 4, 2);
    }
  }
}
