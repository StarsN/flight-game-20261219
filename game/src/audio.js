// audio.js — procedural WebAudio: engine hum tied to throttle, wind by airspeed,
// ring chimes, cargo thud, touchdown chirp, stall horn. No files, no network.

export class FlightAudio {
  constructor() { this.ctx = null; this.muted = false; }

  ensure() {
    if (this.ctx || typeof AudioContext === 'undefined') return;
    try {
      this.ctx = new AudioContext();
      const ctx = this.ctx;
      this.master = ctx.createGain(); this.master.gain.value = 0.5;
      this.master.connect(ctx.destination);
      // Engine: two detuned oscillators through a lowpass.
      this.engineGain = ctx.createGain(); this.engineGain.gain.value = 0;
      this.engineFilter = ctx.createBiquadFilter();
      this.engineFilter.type = 'lowpass'; this.engineFilter.frequency.value = 420;
      this.osc1 = ctx.createOscillator(); this.osc1.type = 'sawtooth';
      this.osc2 = ctx.createOscillator(); this.osc2.type = 'square';
      this.osc1.connect(this.engineFilter); this.osc2.connect(this.engineFilter);
      this.engineFilter.connect(this.engineGain); this.engineGain.connect(this.master);
      this.osc1.start(); this.osc2.start();
      // Wind: filtered noise.
      const len = ctx.sampleRate * 2;
      const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      let last = 0;
      for (let i = 0; i < len; i++) { const white = Math.random() * 2 - 1; last = (last + 0.04 * white) / 1.04; data[i] = last * 3.2; }
      this.wind = ctx.createBufferSource(); this.wind.buffer = buffer; this.wind.loop = true;
      this.windFilter = ctx.createBiquadFilter(); this.windFilter.type = 'bandpass'; this.windFilter.frequency.value = 700;
      this.windGain = ctx.createGain(); this.windGain.gain.value = 0;
      this.wind.connect(this.windFilter); this.windFilter.connect(this.windGain); this.windGain.connect(this.master);
      this.wind.start();
    } catch { this.ctx = null; }
  }

  update(flight, aircraft) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const base = aircraft.kind === 'jet' ? 90 : 55;
    const rpm = base + flight.throttle * (aircraft.kind === 'jet' ? 260 : 150);
    this.osc1.frequency.setTargetAtTime(rpm, t, 0.08);
    this.osc2.frequency.setTargetAtTime(rpm * 1.5 + 3, t, 0.08);
    this.engineFilter.frequency.setTargetAtTime(320 + flight.throttle * 900, t, 0.1);
    this.engineGain.gain.setTargetAtTime(0.028 + flight.throttle * 0.055, t, 0.1);
    this.windGain.gain.setTargetAtTime(Math.min(0.16, flight.speed / 900), t, 0.15);
    this.windFilter.frequency.setTargetAtTime(420 + flight.speed * 5, t, 0.15);
  }

  tone(freq, dur, type = 'sine', gain = 0.16, when = 0) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx, t = ctx.currentTime + when;
    const osc = ctx.createOscillator(), g = ctx.createGain();
    osc.type = type; osc.frequency.value = freq;
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g); g.connect(this.master);
    osc.start(t); osc.stop(t + dur + 0.02);
  }

  ring(combo) { this.tone(740 + combo * 60, 0.22, 'sine', 0.18); this.tone(1108 + combo * 60, 0.3, 'sine', 0.13, 0.07); }
  cargo() { this.tone(196, 0.25, 'triangle', 0.2); this.tone(392, 0.32, 'triangle', 0.14, 0.09); }
  photo() { this.tone(1560, 0.07, 'square', 0.07); this.tone(2090, 0.1, 'square', 0.06, 0.06); }
  touchdown(good) { this.tone(good ? 523 : 220, 0.3, 'triangle', 0.16); if (good) this.tone(784, 0.4, 'triangle', 0.13, 0.12); }
  stallHorn() { this.tone(880, 0.16, 'square', 0.05); }
  fanfare() { [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.42, 'triangle', 0.16, i * 0.13)); }
  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }
}
