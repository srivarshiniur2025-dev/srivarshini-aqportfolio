import type * as THREE from "three";
import type { ModeId } from "@/spec";

/**
 * Procedural sound design (the spec's audio tracks have no files yet, so everything is synthesised).
 * Muted until the visitor enables sound.
 */
const ZONE_LOWPASS = [9000, 8100, 7200, 6300, 5400, 4500];

type Layer = { gain: GainNode; target: number };

class AudioEngine {
  ctx: AudioContext | null = null;
  master!: GainNode;
  music!: GainNode;
  zoneFilter!: BiquadFilterNode;
  reverb!: ConvolverNode;
  reverbSend!: GainNode;
  layers: Record<string, Layer> = {};
  padOscs: OscillatorNode[] = [];
  padFilter!: BiquadFilterNode;
  whalePanner!: PannerNode;
  enabled = false;
  mode: ModeId = "mode.day";
  private bubbleTimer = 0;
  private chordTimer = 0;
  private groanTimer = 0;
  private chordIndex = 0;

  private build() {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AC();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = 0;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18;
    comp.ratio.value = 3;
    this.master.connect(comp).connect(ctx.destination);

    this.zoneFilter = ctx.createBiquadFilter();
    this.zoneFilter.type = "lowpass";
    this.zoneFilter.frequency.value = 9000;
    this.zoneFilter.Q.value = 0.5;
    this.music = ctx.createGain();
    this.music.connect(this.zoneFilter).connect(this.master);

    this.reverb = ctx.createConvolver();
    this.reverb.buffer = this.impulse(4.2, 2.6);
    this.reverbSend = ctx.createGain();
    this.reverbSend.gain.value = 0.55;
    this.reverbSend.connect(this.reverb).connect(this.zoneFilter);

    // ambience: brown noise, slowly breathing
    const amb = ctx.createBufferSource();
    amb.buffer = this.brownNoise(8);
    amb.loop = true;
    const ambLp = ctx.createBiquadFilter();
    ambLp.type = "lowpass";
    ambLp.frequency.value = 340;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.05;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 120;
    lfo.connect(lfoGain).connect(ambLp.frequency);
    lfo.start();
    const ambG = this.layer("ambience", 0.5);
    amb.connect(ambLp).connect(ambG);
    amb.start();

    // pad: detuned voices through a soft filter
    this.padFilter = ctx.createBiquadFilter();
    this.padFilter.type = "lowpass";
    this.padFilter.frequency.value = 1100;
    this.padFilter.Q.value = 0.7;
    const padG = this.layer("pad", 0.3);
    this.padFilter.connect(padG);
    const padSend = ctx.createGain();
    padSend.gain.value = 0.9;
    this.padFilter.connect(padSend).connect(this.reverbSend);
    for (let i = 0; i < 8; i++) {
      const o = ctx.createOscillator();
      o.type = i % 2 ? "sine" : "triangle";
      o.detune.value = (i % 3) * 6 - 6;
      const g = ctx.createGain();
      g.gain.value = 0.055;
      o.connect(g).connect(this.padFilter);
      o.start();
      this.padOscs.push(o);
    }
    this.setChord(0, 0.01);

    // shimmer for bioluminescent mode
    const shim = this.layer("shimmer", 0);
    [1174.66, 1479.98, 1760, 2349.32].forEach((f, i) => {
      const o = ctx.createOscillator();
      o.frequency.value = f;
      const g = ctx.createGain();
      g.gain.value = 0.012;
      const trem = ctx.createOscillator();
      trem.frequency.value = 0.13 + i * 0.07;
      const tg = ctx.createGain();
      tg.gain.value = 0.012;
      trem.connect(tg).connect(g.gain);
      o.connect(g).connect(shim);
      g.connect(this.reverbSend);
      o.start();
      trem.start();
    });

    // abyss drone: low dissonant cluster
    const drone = this.layer("drone", 0);
    [41.2, 43.65, 61.74].forEach((f) => {
      const o = ctx.createOscillator();
      o.type = "sawtooth";
      o.frequency.value = f;
      const lp = ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.value = 180;
      const g = ctx.createGain();
      g.gain.value = 0.09;
      o.connect(lp).connect(g).connect(drone);
      o.start();
    });

    this.layer("bubbles", 0.2);
    this.layer("fx", 0.8);

    this.whalePanner = ctx.createPanner();
    this.whalePanner.panningModel = "HRTF";
    this.whalePanner.distanceModel = "inverse";
    this.whalePanner.refDistance = 12;
    this.whalePanner.rolloffFactor = 0.6;
    this.whalePanner.connect(this.layers.fx.gain);
    this.applyMode(this.mode, 0.01);
  }

  private layer(name: string, target: number) {
    const g = this.ctx!.createGain();
    g.gain.value = target;
    g.connect(name === "fx" ? this.zoneFilter : this.music);
    this.layers[name] = { gain: g, target };
    return g;
  }

  private brownNoise(sec: number) {
    const ctx = this.ctx!;
    const buf = ctx.createBuffer(2, ctx.sampleRate * sec, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = buf.getChannelData(c);
      let last = 0;
      for (let i = 0; i < d.length; i++) {
        const w = Math.random() * 2 - 1;
        last = (last + 0.02 * w) / 1.02;
        d[i] = last * 3.2;
      }
    }
    return buf;
  }

  private impulse(sec: number, decay: number) {
    const ctx = this.ctx!;
    const len = ctx.sampleRate * sec;
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = buf.getChannelData(c);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
    }
    return buf;
  }

  private chords = [
    [73.42, 110, 146.83, 185, 220, 277.18, 329.63, 440],
    [61.74, 92.5, 123.47, 185, 233.08, 277.18, 369.99, 415.3],
    [65.41, 98, 130.81, 164.81, 196, 246.94, 329.63, 392],
    [55, 82.41, 110, 164.81, 207.65, 246.94, 329.63, 369.99],
  ];
  private darkChords = [
    [43.65, 65.41, 87.31, 92.5, 130.81, 138.59, 174.61, 185],
    [41.2, 61.74, 82.41, 87.31, 123.47, 130.81, 164.81, 174.61],
  ];

  private setChord(i: number, glide = 6) {
    if (!this.ctx) return;
    const set = this.mode === "mode.abyss" ? this.darkChords : this.chords;
    const chord = set[i % set.length];
    const t = this.ctx.currentTime;
    this.padOscs.forEach((o, k) => {
      o.frequency.cancelScheduledValues(t);
      o.frequency.setValueAtTime(o.frequency.value, t);
      o.frequency.exponentialRampToValueAtTime(chord[k % chord.length], t + glide);
    });
  }

  async enable(on: boolean) {
    if (on && !this.ctx) this.build();
    if (!this.ctx) return;
    this.enabled = on;
    const t = this.ctx.currentTime;
    if (on) await this.ctx.resume();
    this.master.gain.cancelScheduledValues(t);
    this.master.gain.setValueAtTime(this.master.gain.value, t);
    this.master.gain.linearRampToValueAtTime(on ? 0.6 : 0, t + 1.2);
  }

  applyMode(mode: ModeId, fade = 2) {
    this.mode = mode;
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const targets: Record<string, number> = {
      ambience: mode === "mode.abyss" ? 0.75 : 0.5,
      pad: mode === "mode.abyss" ? 0.12 : mode === "mode.calm" ? 0.24 : 0.3,
      shimmer: mode === "mode.midnight" ? 0.9 : 0,
      drone: mode === "mode.abyss" ? 0.5 : 0,
      bubbles: mode === "mode.abyss" ? 0.08 : 0.2,
      fx: 0.8,
    };
    for (const [k, l] of Object.entries(this.layers)) {
      const v = targets[k] ?? l.target;
      l.gain.gain.cancelScheduledValues(t);
      l.gain.gain.setValueAtTime(l.gain.gain.value, t);
      l.gain.gain.linearRampToValueAtTime(v, t + fade);
    }
    this.padFilter.frequency.setTargetAtTime(mode === "mode.abyss" ? 420 : mode === "mode.midnight" ? 1500 : 1100, t, fade / 3);
    this.setChord(this.chordIndex, fade);
  }

  /** per-frame: zone filter, listener pose, whale position, scheduled ambience */
  update(dt: number, roomCoord: number, cam: THREE.Camera, whale: THREE.Vector3) {
    if (!this.ctx || !this.enabled) return;
    const ctx = this.ctx;
    const i = Math.max(0, Math.min(ZONE_LOWPASS.length - 1, Math.floor(roomCoord)));
    const j = Math.min(ZONE_LOWPASS.length - 1, i + 1);
    const f = ZONE_LOWPASS[i] + (ZONE_LOWPASS[j] - ZONE_LOWPASS[i]) * (roomCoord - i);
    this.zoneFilter.frequency.setTargetAtTime(this.mode === "mode.abyss" ? f * 0.45 : f, ctx.currentTime, 0.6);

    const l = ctx.listener;
    const p = cam.position;
    const fwd = { x: 0, y: 0, z: -1 };
    const e = cam.matrixWorld.elements;
    fwd.x = -e[8];
    fwd.y = -e[9];
    fwd.z = -e[10];
    if (l.positionX) {
      l.positionX.value = p.x;
      l.positionY.value = p.y;
      l.positionZ.value = p.z;
      l.forwardX.value = fwd.x;
      l.forwardY.value = fwd.y;
      l.forwardZ.value = fwd.z;
      l.upX.value = e[4];
      l.upY.value = e[5];
      l.upZ.value = e[6];
    }
    if (this.whalePanner.positionX) {
      this.whalePanner.positionX.value = whale.x;
      this.whalePanner.positionY.value = whale.y;
      this.whalePanner.positionZ.value = whale.z;
    }

    this.bubbleTimer -= dt;
    if (this.bubbleTimer <= 0) {
      this.bubble();
      this.bubbleTimer = 0.15 + Math.random() * (roomCoord < 3.5 ? 1.4 : 2.6);
    }
    this.chordTimer -= dt;
    if (this.chordTimer <= 0) {
      this.chordIndex++;
      this.setChord(this.chordIndex, 7);
      this.chordTimer = 14 + Math.random() * 6;
    }
    if (this.mode === "mode.abyss") {
      this.groanTimer -= dt;
      if (this.groanTimer <= 0) {
        this.groan();
        this.groanTimer = 14 + Math.random() * 16;
      }
    }
  }

  private bubble() {
    const ctx = this.ctx!;
    const t = ctx.currentTime;
    const n = 1 + Math.floor(Math.random() * 3);
    for (let k = 0; k < n; k++) {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      const pan = ctx.createStereoPanner();
      pan.pan.value = Math.random() * 1.6 - 0.8;
      const st = t + k * (0.04 + Math.random() * 0.08);
      const f0 = 280 + Math.random() * 500;
      o.frequency.setValueAtTime(f0, st);
      o.frequency.exponentialRampToValueAtTime(f0 * (2.2 + Math.random()), st + 0.07);
      g.gain.setValueAtTime(0, st);
      g.gain.linearRampToValueAtTime(0.06, st + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, st + 0.12);
      o.connect(g).connect(pan).connect(this.layers.bubbles.gain);
      g.connect(this.reverbSend);
      o.start(st);
      o.stop(st + 0.15);
    }
  }

  private groan() {
    const ctx = this.ctx!;
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    o.type = "sawtooth";
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.value = 160;
    bp.Q.value = 6;
    const g = ctx.createGain();
    const pan = ctx.createStereoPanner();
    pan.pan.value = Math.random() * 2 - 1;
    o.frequency.setValueAtTime(55, t);
    o.frequency.linearRampToValueAtTime(38, t + 5);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.18, t + 1.5);
    g.gain.linearRampToValueAtTime(0, t + 5.5);
    o.connect(bp).connect(g).connect(pan).connect(this.reverbSend);
    o.start(t);
    o.stop(t + 6);
  }

  whaleCall() {
    if (!this.ctx || !this.enabled) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    o.type = "sawtooth";
    const vib = ctx.createOscillator();
    vib.frequency.value = 5.5;
    const vg = ctx.createGain();
    vg.gain.value = 6;
    vib.connect(vg).connect(o.frequency);
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.Q.value = 3.5;
    const g = ctx.createGain();
    o.frequency.setValueAtTime(170, t);
    o.frequency.exponentialRampToValueAtTime(430, t + 1.6);
    o.frequency.exponentialRampToValueAtTime(240, t + 3.8);
    bp.frequency.setValueAtTime(500, t);
    bp.frequency.linearRampToValueAtTime(900, t + 1.6);
    bp.frequency.linearRampToValueAtTime(420, t + 3.8);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.45, t + 0.8);
    g.gain.linearRampToValueAtTime(0.3, t + 3);
    g.gain.linearRampToValueAtTime(0, t + 4.2);
    o.connect(bp).connect(g).connect(this.whalePanner);
    g.connect(this.reverbSend);
    o.start(t);
    vib.start(t);
    o.stop(t + 4.5);
    vib.stop(t + 4.5);
  }

  chime(pitch = 1) {
    if (!this.ctx || !this.enabled) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    [1, 2.76, 5.4, 8.93].forEach((m, i) => {
      const o = ctx.createOscillator();
      o.frequency.value = 659.25 * pitch * m;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.09 / (i + 1), t + 0.005);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 2.6 / (i * 0.6 + 1));
      o.connect(g).connect(this.layers.fx.gain);
      g.connect(this.reverbSend);
      o.start(t);
      o.stop(t + 3);
    });
  }

  alert() {
    if (!this.ctx || !this.enabled) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    for (let k = 0; k < 3; k++) {
      const o = ctx.createOscillator();
      o.frequency.value = 72;
      const g = ctx.createGain();
      const st = t + k * 0.55;
      g.gain.setValueAtTime(0, st);
      g.gain.linearRampToValueAtTime(0.3, st + 0.04);
      g.gain.exponentialRampToValueAtTime(0.0001, st + 0.45);
      o.connect(g).connect(this.layers.fx.gain);
      o.start(st);
      o.stop(st + 0.5);
    }
  }

  sonar() {
    if (!this.ctx || !this.enabled) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    o.frequency.value = 1480;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.18, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1.4);
    const delay = ctx.createDelay(2);
    delay.delayTime.value = 0.42;
    const fb = ctx.createGain();
    fb.gain.value = 0.38;
    const dlp = ctx.createBiquadFilter();
    dlp.frequency.value = 1600;
    o.connect(g);
    g.connect(this.layers.fx.gain);
    g.connect(delay);
    delay.connect(dlp).connect(fb).connect(delay);
    dlp.connect(this.reverbSend);
    dlp.connect(this.layers.fx.gain);
    o.start(t);
    o.stop(t + 1.5);
  }

  tick() {
    if (!this.ctx || !this.enabled) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    o.frequency.value = 2400;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.025, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.08);
    o.connect(g).connect(this.layers.fx.gain);
    o.start(t);
    o.stop(t + 0.1);
  }
}

export const audio = new AudioEngine();
