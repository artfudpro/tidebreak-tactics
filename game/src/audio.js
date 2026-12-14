// audio.js — every sound is synthesized with WebAudio; no audio files.
// A soft two-oscillator ambient pad loops under the battle. M mutes.
export class Sfx {
  constructor() { this.ctx = null; this.muted = false; this.ambientOn = false; }
  ensure() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
    return this.ctx;
  }
  tone(freq, dur, type = 'sine', gain = 0.12, slideTo = null, delay = 0) {
    const ctx = this.ensure();
    if (!ctx || this.muted) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
    amp.gain.setValueAtTime(gain, t0);
    amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(amp).connect(ctx.destination);
    osc.start(t0); osc.stop(t0 + dur + 0.02);
  }
  noise(dur, gain = 0.1, delay = 0) {
    const ctx = this.ensure();
    if (!ctx || this.muted) return;
    const t0 = ctx.currentTime + delay;
    const len = Math.floor(ctx.sampleRate * dur);
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource(); src.buffer = buffer;
    const filter = ctx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 900;
    const amp = ctx.createGain(); amp.gain.value = gain;
    src.connect(filter).connect(amp).connect(ctx.destination);
    src.start(t0);
  }
  select() { this.tone(660, 0.07, 'triangle', 0.06); }
  move() { this.noise(0.12, 0.03); this.tone(220, 0.1, 'sine', 0.03, 180); }
  swing() { this.noise(0.14, 0.07); this.tone(520, 0.12, 'sawtooth', 0.025, 160); }
  shoot() { this.tone(880, 0.16, 'triangle', 0.06, 320); this.noise(0.08, 0.04); }
  hit() { this.noise(0.18, 0.14); this.tone(140, 0.2, 'square', 0.07, 70); }
  crit() { this.hit(); this.tone(1180, 0.22, 'triangle', 0.1, 1560, 0.03); }
  miss() { this.tone(420, 0.16, 'sine', 0.05, 240); }
  heal() { [523, 659, 784].forEach((f, i) => this.tone(f, 0.28, 'sine', 0.07, null, i * 0.09)); }
  fireball() { this.noise(0.5, 0.18); this.tone(90, 0.5, 'sawtooth', 0.1, 45); }
  death() { this.tone(320, 0.45, 'triangle', 0.09, 70); }
  turn() { this.tone(494, 0.09, 'triangle', 0.05); this.tone(740, 0.12, 'triangle', 0.05, null, 0.08); }
  victory() { [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.4, 'triangle', 0.1, null, i * 0.14)); }
  defeat() { [392, 330, 262, 196].forEach((f, i) => this.tone(f, 0.45, 'triangle', 0.09, null, i * 0.16)); }
  startAmbient() {
    const ctx = this.ensure();
    if (!ctx || this.ambientOn) return;
    this.ambientOn = true;
    const gain = ctx.createGain(); gain.gain.value = this.muted ? 0 : 0.018;
    gain.connect(ctx.destination);
    this.ambientGain = gain;
    for (const freq of [110, 164.8, 220]) {
      const osc = ctx.createOscillator(); osc.type = 'sine'; osc.frequency.value = freq;
      osc.connect(gain); osc.start();
    }
    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.07;
    const lfoGain = ctx.createGain(); lfoGain.gain.value = 0.008;
    lfo.connect(lfoGain).connect(gain.gain); lfo.start();
  }
  toggleMute() {
    this.muted = !this.muted;
    if (this.ambientGain) this.ambientGain.gain.value = this.muted ? 0 : 0.018;
    return this.muted;
  }
}
