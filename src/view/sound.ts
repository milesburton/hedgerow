/** Tiny synthesised sounds: no audio files. Each play varies its pitch by up to 10% so repeats do not grate. */
let context: AudioContext | null = null;
let muted = false;

export const setMuted = (value: boolean): void => {
  muted = value;
};

function tone(frequency: number, duration: number, type: OscillatorType, volume: number, delay = 0): void {
  if (muted) return;
  context ??= new AudioContext();
  const ctx = context;
  const start = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.value = frequency * (0.9 + Math.random() * 0.2);
  gain.gain.setValueAtTime(0, start);
  gain.gain.linearRampToValueAtTime(volume, start + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  osc.connect(gain).connect(ctx.destination);
  osc.start(start);
  osc.stop(start + duration + 0.02);
}

/** A wavering voice: a sawtooth with a fast wobble in pitch, for animal calls. */
function call(frequency: number, duration: number, wobble: number, rate: number, volume: number): void {
  if (muted) return;
  context ??= new AudioContext();
  const ctx = context;
  const start = ctx.currentTime;
  const osc = ctx.createOscillator();
  const lfo = ctx.createOscillator();
  const depth = ctx.createGain();
  const gain = ctx.createGain();
  osc.type = 'sawtooth';
  osc.frequency.value = frequency * (0.9 + Math.random() * 0.2);
  lfo.frequency.value = rate;
  depth.gain.value = wobble;
  lfo.connect(depth).connect(osc.frequency);
  gain.gain.setValueAtTime(0, start);
  gain.gain.linearRampToValueAtTime(volume, start + 0.04);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  osc.connect(gain).connect(ctx.destination);
  osc.start(start);
  lfo.start(start);
  osc.stop(start + duration + 0.02);
  lfo.stop(start + duration + 0.02);
}

export const sounds = {
  sheep: () => call(520, 0.45, 40, 28, 0.04),
  cow: () => call(130, 0.7, 8, 5, 0.05),
  click: () => tone(660, 0.08, 'triangle', 0.08),
  plant: () => tone(420, 0.12, 'sine', 0.12),
  coin: () => {
    tone(988, 0.12, 'square', 0.05);
    tone(1319, 0.2, 'square', 0.05, 0.08);
  },
  loss: () => tone(160, 0.35, 'sawtooth', 0.06),
  season: () => {
    tone(392, 0.25, 'sine', 0.08);
    tone(523, 0.3, 'sine', 0.08, 0.12);
  },
  error: () => tone(220, 0.15, 'square', 0.05),
};
