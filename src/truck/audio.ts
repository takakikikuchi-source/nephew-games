// 音：エンジン・ウインカー・バックの ピーピー・サイレン・クラクション・ナビの ポーン
export class Sound {
  ctx: AudioContext | null = null;
  private master!: GainNode;
  private eng: { o1: OscillatorNode; o2: OscillatorNode; f: BiquadFilterNode; g: GainNode } | null = null;
  private siren: { o: OscillatorNode; g: GainNode } | null = null;
  private beepT = 0;
  private rain: GainNode | null = null;
  private rainWant = 0;
  muted = false;

  start(): void {
    if (this.ctx) {
      void this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.9;
    this.master.connect(this.ctx.destination);
    // ディーゼルの ゴロゴロ
    const o1 = this.ctx.createOscillator();
    o1.type = 'sawtooth';
    const o2 = this.ctx.createOscillator();
    o2.type = 'square';
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 260;
    f.Q.value = 3;
    const g = this.ctx.createGain();
    g.gain.value = 0;
    o1.connect(f);
    o2.connect(f);
    f.connect(g);
    g.connect(this.master);
    o1.start();
    o2.start();
    this.eng = { o1, o2, f, g };
    if (this.rainWant) this.setRain(this.rainWant);
  }

  // 雨の ザーッ（白い ノイズを ふわっと）
  setRain(k: number): void {
    this.rainWant = k;
    if (!this.ctx) return;
    if (!this.rain) {
      const n = this.ctx.sampleRate * 2;
      const buf = this.ctx.createBuffer(1, n, this.ctx.sampleRate);
      const d = buf.getChannelData(0);
      let last = 0;
      for (let i = 0; i < n; i++) {
        last = last * 0.6 + (Math.random() * 2 - 1) * 0.4;
        d[i] = last + (Math.random() < 0.002 ? (Math.random() - 0.5) * 1.5 : 0);
      }
      const s = this.ctx.createBufferSource();
      s.buffer = buf;
      s.loop = true;
      const f = this.ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.value = 1400;
      f.Q.value = 0.5;
      const g = this.ctx.createGain();
      g.gain.value = 0;
      s.connect(f);
      f.connect(g);
      g.connect(this.master);
      s.start();
      this.rain = g;
    }
    this.rain.gain.setTargetAtTime(0.12 * k, this.ctx.currentTime, 0.4);
  }

  setMuted(m: boolean): void {
    this.muted = m;
    if (this.ctx) this.master.gain.setTargetAtTime(m ? 0 : 0.9, this.ctx.currentTime, 0.05);
  }

  engine(speed: number, throttle: number, on: boolean): void {
    if (!this.ctx || !this.eng) return;
    const t = this.ctx.currentTime;
    const rpm = 26 + Math.min(1, speed / 16) * 34 + throttle * 12;
    this.eng.o1.frequency.setTargetAtTime(rpm, t, 0.12);
    this.eng.o2.frequency.setTargetAtTime(rpm * 0.5, t, 0.12);
    this.eng.f.frequency.setTargetAtTime(180 + throttle * 420 + speed * 8, t, 0.15);
    this.eng.g.gain.setTargetAtTime(on ? 0.07 + throttle * 0.07 : 0, t, 0.1);
  }

  private tone(freq: number, dur: number, type: OscillatorType, vol: number, delay = 0): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator();
    o.type = type;
    o.frequency.value = freq;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g);
    g.connect(this.master);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  tick(on: boolean): void {
    this.tone(on ? 1900 : 1500, 0.03, 'square', 0.05);
  }
  pon(): void {
    this.tone(1046, 0.35, 'sine', 0.18);
    this.tone(1568, 0.5, 'sine', 0.14, 0.18);
  }
  horn(): void {
    this.tone(330, 0.45, 'square', 0.12);
    this.tone(415, 0.45, 'square', 0.1);
  }
  thud(): void {
    this.tone(80, 0.25, 'sine', 0.35);
    this.tone(140, 0.12, 'triangle', 0.15);
  }
  good(): void {
    this.tone(880, 0.15, 'triangle', 0.12);
    this.tone(1320, 0.3, 'triangle', 0.12, 0.12);
  }
  hiss(): void {
    if (!this.ctx) return;
    const n = this.ctx.sampleRate * 0.5;
    const buf = this.ctx.createBuffer(1, n, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
    const s = this.ctx.createBufferSource();
    s.buffer = buf;
    const f = this.ctx.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.value = 2500;
    const g = this.ctx.createGain();
    g.gain.value = 0.08;
    s.connect(f);
    f.connect(g);
    g.connect(this.master);
    s.start();
  }

  // バックの ピーピー（R の あいだ）
  reverseBeep(dt: number, on: boolean): void {
    if (!on) {
      this.beepT = 0;
      return;
    }
    this.beepT -= dt;
    if (this.beepT <= 0) {
      this.tone(1180, 0.32, 'square', 0.06);
      this.beepT = 0.75;
    }
  }

  // パトカーの サイレン（ウー ウー と 上がり下がり）
  setSiren(on: boolean, near = 1): void {
    if (!this.ctx) return;
    if (on && !this.siren) {
      const o = this.ctx.createOscillator();
      o.type = 'sawtooth';
      const lfo = this.ctx.createOscillator();
      lfo.frequency.value = 0.55;
      const depth = this.ctx.createGain();
      depth.gain.value = 260;
      lfo.connect(depth);
      depth.connect(o.frequency);
      o.frequency.value = 640;
      const g = this.ctx.createGain();
      g.gain.value = 0;
      const f = this.ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = 1800;
      o.connect(f);
      f.connect(g);
      g.connect(this.master);
      o.start();
      lfo.start();
      this.siren = { o, g };
    }
    if (this.siren) this.siren.g.gain.setTargetAtTime(on ? 0.05 * near : 0, this.ctx.currentTime, 0.2);
  }
}
