// Emberwild v2 — every sound is synthesized with WebAudio: no audio files, no
// network. The context is created lazily on the first user gesture (browsers
// block audio before one) and every call is guarded, so the game never
// crashes when audio is unavailable (headless screenshots included).
// v2 adds a warm chord for sewing the Wolf Cloak, a soft crackle for feeding
// a campfire, and a low fizzle when a fire burns out.
export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.crackleTimer = 0;
  }

  /** Create (or resume) the audio context. Call from a user gesture. */
  unlock() {
    try {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        this.ctx = new AC();
      }
      if (this.ctx.state === 'suspended') void this.ctx.resume();
    } catch {
      this.ctx = null;
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }

  /** A short oscillator blip. */
  blip(freq, dur, type, gain, slideTo) {
    if (!this.ctx || this.muted) return;
    try {
      const t = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + dur);
      g.gain.setValueAtTime(gain, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      osc.connect(g).connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + dur + 0.02);
    } catch {
      /* audio is best-effort */
    }
  }

  /** A burst of filtered noise (chop, thud, rustle). */
  noise(dur, gain, filterFreq, type) {
    if (!this.ctx || this.muted) return;
    try {
      const t = this.ctx.currentTime;
      const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const filter = this.ctx.createBiquadFilter();
      filter.type = type || 'lowpass';
      filter.frequency.value = filterFreq;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(gain, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      src.connect(filter).connect(g).connect(this.ctx.destination);
      src.start(t);
    } catch {
      /* audio is best-effort */
    }
  }

  chop() {
    this.noise(0.09, 0.25, 900);
    this.blip(180, 0.07, 'triangle', 0.12, 90);
  }
  pickup() {
    this.blip(660, 0.09, 'sine', 0.16, 990);
  }
  craft() {
    this.blip(523, 0.12, 'triangle', 0.15);
    setTimeout(() => this.blip(784, 0.16, 'triangle', 0.15), 90);
  }
  fireLit() {
    this.noise(0.5, 0.2, 1200, 'bandpass');
    this.blip(220, 0.3, 'sawtooth', 0.08, 440);
  }
  hurt() {
    this.noise(0.18, 0.3, 300);
    this.blip(110, 0.2, 'sawtooth', 0.18, 55);
  }
  wolfDie() {
    this.blip(320, 0.25, 'sawtooth', 0.14, 60);
  }
  growl() {
    this.blip(70, 0.5, 'sawtooth', 0.12, 55);
    this.blip(93, 0.4, 'square', 0.05, 70);
  }
  eat() {
    this.blip(440, 0.08, 'sine', 0.14, 620);
    setTimeout(() => this.blip(520, 0.08, 'sine', 0.12, 700), 110);
  }
  daySting() {
    this.blip(392, 0.25, 'triangle', 0.12);
    setTimeout(() => this.blip(523, 0.3, 'triangle', 0.12), 160);
  }
  nightSting() {
    this.blip(233, 0.4, 'triangle', 0.12, 175);
    setTimeout(() => this.blip(175, 0.5, 'triangle', 0.1, 131), 200);
  }
  /** A warm low chord for sewing the Wolf Cloak. */
  cloak() {
    this.blip(196, 0.35, 'triangle', 0.14);
    setTimeout(() => this.blip(262, 0.35, 'triangle', 0.12), 120);
    setTimeout(() => this.blip(330, 0.4, 'triangle', 0.1), 240);
  }
  /** A soft crackle pop for feeding wood to a campfire. */
  feed() {
    this.noise(0.12, 0.14, 1800, 'bandpass');
    this.blip(330, 0.1, 'sine', 0.1, 495);
  }
  /** A low fizzle when a campfire burns out. */
  burnout() {
    this.noise(0.4, 0.12, 500);
    this.blip(140, 0.35, 'sawtooth', 0.06, 70);
  }

  /** Occasional fire crackle pops while a campfire burns nearby. */
  update(dt, nearFire) {
    if (!this.ctx || this.muted || !nearFire) return;
    this.crackleTimer -= dt;
    if (this.crackleTimer <= 0) {
      this.crackleTimer = 0.25 + Math.random() * 0.8;
      this.noise(0.05, 0.06 + Math.random() * 0.05, 2400, 'bandpass');
    }
  }
}
