// Procedural sound: no audio files, just oscillators shaped into chimes,
// swings, splashes and a soft wind-and-birdsong bed. Everything is created
// after the first user gesture, as browsers require, and M mutes it all.

export class ValeAudio {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this.ambientTimer = 0;
  }

  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return;
    this.ctx = new AudioCtor();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.5;
    this.master.connect(this.ctx.destination);
    this.startWind();
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }

  startWind() {
    const ctx = this.ctx;
    const length = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02;
      data[i] = last * 3.2;
    }
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    const gain = ctx.createGain();
    gain.gain.value = 0.05;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.07;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 0.025;
    lfo.connect(lfoGain);
    lfoGain.connect(gain.gain);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    source.start();
    lfo.start();
  }

  tone(freq, { type = 'sine', dur = 0.25, gain = 0.16, slide = 0, delay = 0 } = {}) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const start = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), start + dur);
    env.gain.setValueAtTime(0, start);
    env.gain.linearRampToValueAtTime(gain, start + 0.015);
    env.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    osc.connect(env);
    env.connect(this.master);
    osc.start(start);
    osc.stop(start + dur + 0.05);
  }

  noise({ dur = 0.2, gain = 0.12, freq = 900, delay = 0 } = {}) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const start = ctx.currentTime + delay;
    const buffer = ctx.createBuffer(1, ctx.sampleRate * dur, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = freq;
    const env = ctx.createGain();
    env.gain.value = gain;
    source.connect(filter);
    filter.connect(env);
    env.connect(this.master);
    source.start(start);
  }

  pickup() {
    this.tone(880, { dur: 0.18, gain: 0.12 });
    this.tone(1318, { dur: 0.28, gain: 0.1, delay: 0.07 });
  }

  coin() {
    this.tone(1568, { type: 'triangle', dur: 0.12, gain: 0.1 });
    this.tone(2093, { type: 'triangle', dur: 0.22, gain: 0.08, delay: 0.05 });
  }

  swing() {
    this.noise({ dur: 0.16, gain: 0.1, freq: 1400 });
  }

  hit() {
    this.tone(220, { type: 'square', dur: 0.12, gain: 0.07, slide: -120 });
    this.noise({ dur: 0.1, gain: 0.08, freq: 700 });
  }

  hurt() {
    this.tone(180, { type: 'sawtooth', dur: 0.22, gain: 0.09, slide: -80 });
  }

  splash() {
    this.noise({ dur: 0.3, gain: 0.07, freq: 600 });
  }

  questDone() {
    [523, 659, 784, 1046].forEach((freq, i) => {
      this.tone(freq, { type: 'triangle', dur: 0.4, gain: 0.13, delay: i * 0.11 });
    });
  }

  beaconLit() {
    this.tone(392, { dur: 0.7, gain: 0.14 });
    this.tone(587, { dur: 0.7, gain: 0.12, delay: 0.12 });
    this.tone(784, { dur: 0.9, gain: 0.12, delay: 0.24 });
  }

  discover() {
    this.tone(659, { type: 'triangle', dur: 0.3, gain: 0.11 });
    this.tone(988, { type: 'triangle', dur: 0.45, gain: 0.1, delay: 0.1 });
  }

  dialogue() {
    this.tone(740, { type: 'triangle', dur: 0.09, gain: 0.05 });
  }

  // Occasional birdsong by day, crickets by night; called from the loop.
  ambient(dt, daylight) {
    if (!this.ctx || this.muted) return;
    this.ambientTimer -= dt;
    if (this.ambientTimer > 0) return;
    this.ambientTimer = 2.5 + Math.random() * 5;
    if (daylight > 0.45) {
      const base = 2100 + Math.random() * 900;
      this.tone(base, { dur: 0.12, gain: 0.025, slide: 500 });
      this.tone(base * 1.12, { dur: 0.1, gain: 0.02, slide: -300, delay: 0.16 });
    } else {
      for (let i = 0; i < 3; i++) {
        this.tone(4200, { dur: 0.05, gain: 0.012, delay: i * 0.09 });
      }
    }
  }
}
