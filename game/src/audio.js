// EMBERVALE — synthesized sound effects (WebAudio, no assets).
// The audio context is created lazily on the first user gesture; every
// method is a safe no-op until then, or while muted.

export function createAudio() {
  const audio = {
    ctx: null,
    muted: false,

    ensure() {
      if (!this.ctx) {
        try {
          const AC = window.AudioContext || window.webkitAudioContext;
          this.ctx = new AC();
        } catch {
          this.ctx = null;
        }
      }
      if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
      return this.ctx;
    },

    toggleMute() {
      this.muted = !this.muted;
      return this.muted;
    },

    tone(freq, dur, type = 'sine', vol = 0.1, slideTo = 0, delay = 0) {
      if (this.muted) return;
      const ctx = this.ensure();
      if (!ctx) return;
      const t0 = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t0);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
      gain.gain.setValueAtTime(vol, t0);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + dur + 0.02);
    },

    click() { this.tone(660, 0.05, 'square', 0.05); },
    chop() { this.tone(180, 0.08, 'triangle', 0.1, 110); },
    hit() { this.tone(140, 0.12, 'square', 0.1, 70); },
    hurt() { this.tone(220, 0.18, 'sawtooth', 0.09, 90); },
    eat() { this.tone(420, 0.09, 'sine', 0.09, 560); },
    craft() { this.tone(520, 0.1, 'sine', 0.09, 640); this.tone(780, 0.12, 'sine', 0.07, 920, 0.09); },
    build() { this.tone(240, 0.12, 'triangle', 0.1, 180); this.tone(360, 0.1, 'triangle', 0.08, 300, 0.1); },
    howl() { this.tone(520, 0.7, 'sine', 0.05, 760); this.tone(380, 0.8, 'sine', 0.04, 540, 0.15); },
    win() {
      this.tone(523, 0.16, 'sine', 0.09);
      this.tone(659, 0.16, 'sine', 0.09, 0, 0.14);
      this.tone(784, 0.3, 'sine', 0.1, 0, 0.28);
    },
  };
  return audio;
}
