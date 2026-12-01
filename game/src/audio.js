let context = null;
let master = null;
let muted = false;
let noiseBuffer = null;

function guard(action) {
  return (...args) => {
    try {
      return action(...args);
    } catch {
      return undefined;
    }
  };
}

function sound(action) {
  return guard(() => {
    if (!context || !master || muted || context.state !== 'running') {
      return;
    }
    action();
  });
}

function envelope(start, duration, volume) {
  const gain = context.createGain();
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.linearRampToValueAtTime(
    volume, start + Math.min(0.008, duration * 0.25)
  );
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  gain.connect(master);
  return gain;
}

function tone(from, to, duration, type = 'sine', volume = 0.3, delay = 0) {
  const start = context.currentTime + delay;
  const oscillator = context.createOscillator();
  const gain = envelope(start, duration, volume);
  oscillator.type = type;
  oscillator.frequency.setValueAtTime(from, start);
  oscillator.frequency.exponentialRampToValueAtTime(to, start + duration);
  oscillator.connect(gain);
  oscillator.onended = guard(() => {
    oscillator.disconnect();
    gain.disconnect();
  });
  oscillator.start(start);
  oscillator.stop(start + duration + 0.01);
}

function noise(duration, cutoff, volume = 0.25, delay = 0) {
  if (!noiseBuffer) {
    noiseBuffer = context.createBuffer(1, context.sampleRate, context.sampleRate);
    const samples = noiseBuffer.getChannelData(0);
    for (let i = 0; i < samples.length; i += 1) {
      samples[i] = Math.random() * 2 - 1;
    }
  }
  const start = context.currentTime + delay;
  const source = context.createBufferSource();
  const filter = context.createBiquadFilter();
  const gain = envelope(start, duration, volume);
  source.buffer = noiseBuffer;
  source.loop = true;
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(cutoff, start);
  source.connect(filter);
  filter.connect(gain);
  source.onended = guard(() => {
    source.disconnect();
    filter.disconnect();
    gain.disconnect();
  });
  source.start(start);
  source.stop(start + duration + 0.01);
}

export const sfx = {
  ensure: guard(() => {
    if (!context || context.state === 'closed') {
      const AudioContextClass = globalThis.AudioContext
        || globalThis.webkitAudioContext;
      if (!AudioContextClass) {
        return;
      }
      const nextContext = new AudioContextClass();
      const nextMaster = nextContext.createGain();
      nextMaster.gain.value = muted ? 0 : 0.15;
      nextMaster.connect(nextContext.destination);
      context = nextContext;
      master = nextMaster;
      noiseBuffer = null;
    }
    if (context.state === 'suspended' || context.state === 'interrupted') {
      context.resume().catch(() => {});
    }
  }),
  setMuted: guard((value) => {
    muted = Boolean(value);
    if (context && master && context.state !== 'closed') {
      master.gain.setValueAtTime(muted ? 0 : 0.15, context.currentTime);
    }
  }),
  chop: sound(() => {
    noise(0.11, 1900, 0.55);
    tone(155, 65, 0.13, 'triangle', 0.45);
  }),
  pickup: sound(() => {
    tone(680, 880, 0.08, 'sine', 0.3);
    tone(1020, 1160, 0.1, 'sine', 0.22, 0.065);
  }),
  craft: sound(() => {
    [330, 440, 660].forEach((frequency, index) => {
      tone(frequency, frequency * 1.03, 0.16, 'triangle', 0.28, index * 0.08);
    });
  }),
  build: sound(() => {
    noise(0.16, 850, 0.5);
    tone(100, 60, 0.18, 'triangle', 0.45);
    tone(420, 560, 0.13, 'sine', 0.22, 0.12);
  }),
  hurt: sound(() => {
    tone(185, 52, 0.23, 'sawtooth', 0.24);
    noise(0.13, 2400, 0.32);
  }),
  howl: sound(() => {
    tone(170, 410, 0.5, 'sine', 0.32);
    tone(410, 185, 0.75, 'sine', 0.28, 0.46);
    tone(340, 390, 0.65, 'triangle', 0.07, 0.22);
  }),
  eat: sound(() => {
    noise(0.06, 1400, 0.22);
    tone(190, 135, 0.09, 'triangle', 0.25);
    noise(0.07, 1100, 0.2, 0.11);
  }),
  drink: sound(() => {
    [360, 470, 410].forEach((frequency, index) => {
      tone(frequency, frequency * 0.62, 0.09, 'sine', 0.25, index * 0.09);
    });
  }),
  ui: sound(() => {
    tone(740, 620, 0.045, 'sine', 0.18);
  }),
  win: sound(() => {
    [262, 330, 392, 523, 659].forEach((frequency, index) => {
      tone(frequency, frequency, 0.34, 'triangle', 0.27, index * 0.15);
    });
    tone(784, 784, 0.75, 'sine', 0.22, 0.75);
  }),
  lose: sound(() => {
    [220, 147, 73].forEach((frequency, index) => {
      tone(frequency, frequency * 0.78, 0.55, 'triangle', 0.32, index * 0.28);
    });
  }),
  nightfall: sound(() => {
    tone(110, 55, 0.95, 'sine', 0.35);
    tone(165, 82, 0.8, 'triangle', 0.12, 0.18);
    noise(0.3, 900, 0.12, 0.06);
  })
};
