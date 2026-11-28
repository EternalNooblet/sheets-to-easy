/**
 * A tiny Web Audio synth. Each preset is a handful of oscillators with an
 * ADSR envelope, an optional filter with its own envelope, optional vibrato,
 * and optional pitch, breath and click transients — enough to tell a piano from
 * an organ, a sax, an 808 or a cat without shipping any samples.
 */

export type SynthPresetId =
  | "piano"
  | "electric"
  | "organ"
  | "strings"
  | "music-box"
  | "brass"
  | "horn"
  | "sax"
  | "tb-303"
  | "tr-808"
  | "meow";

export type SynthGroupId = "keys" | "orchestral" | "electronic" | "critters";

export const SYNTH_GROUPS: { id: SynthGroupId; label: string }[] = [
  { id: "keys", label: "Keys" },
  { id: "orchestral", label: "Orchestral" },
  { id: "electronic", label: "Electronic" },
  { id: "critters", label: "Critters" },
];

export type SynthPartial = {
  wave: OscillatorType;
  /** Multiple of the fundamental frequency. */
  ratio: number;
  level: number;
  detune?: number;
};

export type SynthEnvelope = {
  attack: number;
  decay: number;
  sustain: number;
  release: number;
};

export type SynthFilter = {
  type: BiquadFilterType;
  frequency: number;
  q: number;
};

/** Cutoff movement in Hz, added on top of the preset's base cutoff. */
export type FilterEnvelope = {
  amount: number;
  attack: number;
  decay: number;
  /** Fraction of `amount` that stays open while the key is held. */
  sustain: number;
  /**
   * Seconds the cutoff stays at its base before the sweep opens, which reads as
   * a consonant (a closed "m" or "b") ahead of the vowel.
   */
  hold?: number;
  /**
   * How strongly velocity pushes the cutoff open. Omit for the gentle default;
   * a large value turns velocity into a 303-style accent.
   */
  accent?: number;
};

/** Frequency glide from `ratio` times the pitch down to the pitch itself. */
export type PitchEnvelope = {
  ratio: number;
  time: number;
};

/** Pitch wobble, in cents, that fades in after the note has sounded. */
export type Vibrato = {
  /** Wobble rate in Hz. */
  rate: number;
  /** Peak deviation in cents. */
  depth: number;
  /** Seconds to hold steady before the wobble starts. */
  delay: number;
  /** Seconds the wobble takes to reach full depth. Defaults to 0.12. */
  fade?: number;
};

/** A short filtered noise transient that sits under the note's attack. */
export type Breath = {
  level: number;
  attack: number;
  decay: number;
  filter: SynthFilter;
};

/** A noise tick routed past the main filter, for attacks that need high end. */
export type Click = {
  level: number;
  decay: number;
  frequency: number;
  q?: number;
};

export type SynthPreset = {
  id: SynthPresetId;
  label: string;
  group: SynthGroupId;
  hint: string;
  partials: SynthPartial[];
  envelope: SynthEnvelope;
  filter: SynthFilter | null;
  filterEnvelope?: FilterEnvelope;
  pitchEnvelope?: PitchEnvelope;
  vibrato?: Vibrato;
  breath?: Breath;
  click?: Click;
  /** Gentle tanh saturation, 0–1, applied after the filter. */
  drive?: number;
  /** Semitones added to the written note before the voice is built. */
  transpose?: number;
  /** Peak level of a single voice, before the master compressor. */
  level: number;
};

export const SYNTH_PRESETS: SynthPreset[] = [
  {
    id: "piano",
    label: "Piano",
    group: "keys",
    hint: "Warm hammered tone that decays like a real piano.",
    partials: [
      { wave: "triangle", ratio: 1, level: 1 },
      { wave: "sine", ratio: 2, level: 0.3 },
      { wave: "sine", ratio: 3, level: 0.12 },
    ],
    envelope: { attack: 0.004, decay: 1.1, sustain: 0.06, release: 0.28 },
    filter: { type: "lowpass", frequency: 5200, q: 0.6 },
    level: 0.2,
  },
  {
    id: "electric",
    label: "E. piano",
    group: "keys",
    hint: "Soft tine keys with a little bell on top.",
    partials: [
      { wave: "sine", ratio: 1, level: 1 },
      { wave: "sine", ratio: 2, level: 0.18 },
      { wave: "sine", ratio: 7, level: 0.05 },
    ],
    envelope: { attack: 0.006, decay: 0.9, sustain: 0.24, release: 0.3 },
    filter: { type: "lowpass", frequency: 3600, q: 0.5 },
    level: 0.22,
  },
  {
    id: "organ",
    label: "Organ",
    group: "keys",
    hint: "Steady drawbar tone that holds while the key is down.",
    partials: [
      { wave: "sine", ratio: 1, level: 1 },
      { wave: "sine", ratio: 2, level: 0.55 },
      { wave: "sine", ratio: 4, level: 0.22 },
      { wave: "sine", ratio: 6, level: 0.08 },
    ],
    envelope: { attack: 0.02, decay: 0.1, sustain: 0.9, release: 0.09 },
    filter: { type: "lowpass", frequency: 4200, q: 0.4 },
    level: 0.14,
  },
  {
    id: "music-box",
    label: "Music box",
    group: "keys",
    hint: "Bright plucked bell with a long, gentle ring.",
    partials: [
      { wave: "sine", ratio: 1, level: 1 },
      { wave: "sine", ratio: 2.01, level: 0.4 },
      { wave: "sine", ratio: 3.02, level: 0.14 },
    ],
    envelope: { attack: 0.002, decay: 0.6, sustain: 0, release: 0.5 },
    filter: null,
    level: 0.16,
  },
  {
    id: "strings",
    label: "Strings",
    group: "orchestral",
    hint: "Slow, bowed swell that blends chords together.",
    partials: [
      { wave: "sawtooth", ratio: 1, level: 0.6, detune: -7 },
      { wave: "sawtooth", ratio: 1, level: 0.6, detune: 7 },
      { wave: "sawtooth", ratio: 2, level: 0.16, detune: 3 },
    ],
    envelope: { attack: 0.22, decay: 0.3, sustain: 0.78, release: 0.5 },
    filter: { type: "lowpass", frequency: 2400, q: 0.7 },
    level: 0.12,
  },
  {
    id: "brass",
    label: "Brass",
    group: "orchestral",
    hint: "Bright trumpet section with a blooming filter on the attack.",
    partials: [
      { wave: "sawtooth", ratio: 1, level: 0.5 },
      { wave: "sawtooth", ratio: 1, level: 0.4, detune: 6 },
      { wave: "square", ratio: 2, level: 0.1 },
    ],
    envelope: { attack: 0.06, decay: 0.2, sustain: 0.72, release: 0.2 },
    filter: { type: "lowpass", frequency: 900, q: 1.15 },
    filterEnvelope: { amount: 2600, attack: 0.06, decay: 0.3, sustain: 0.2 },
    pitchEnvelope: { ratio: 0.99, time: 0.05 },
    level: 0.14,
  },
  {
    id: "horn",
    label: "Horn",
    group: "orchestral",
    hint: "Mellow French horn that swells in slowly.",
    partials: [
      { wave: "sine", ratio: 1, level: 0.9 },
      { wave: "sine", ratio: 2, level: 0.34 },
      { wave: "sine", ratio: 3, level: 0.14 },
      { wave: "sawtooth", ratio: 1, level: 0.08, detune: -4 },
    ],
    envelope: { attack: 0.14, decay: 0.3, sustain: 0.82, release: 0.38 },
    filter: { type: "lowpass", frequency: 1200, q: 0.5 },
    filterEnvelope: { amount: 900, attack: 0.16, decay: 0.45, sustain: 0.3 },
    level: 0.13,
  },
  {
    id: "sax",
    label: "Sax",
    group: "orchestral",
    hint: "Reedy alto sax with a breath of air on each note.",
    partials: [
      { wave: "sawtooth", ratio: 1, level: 0.5 },
      { wave: "square", ratio: 1, level: 0.28, detune: 5 },
      { wave: "sawtooth", ratio: 2, level: 0.1 },
    ],
    envelope: { attack: 0.03, decay: 0.18, sustain: 0.72, release: 0.16 },
    filter: { type: "bandpass", frequency: 1100, q: 1.3 },
    filterEnvelope: { amount: 1000, attack: 0.02, decay: 0.14, sustain: 0.3 },
    pitchEnvelope: { ratio: 0.985, time: 0.045 },
    breath: {
      level: 0.05,
      attack: 0.008,
      decay: 0.12,
      filter: { type: "highpass", frequency: 900, q: 0.7 },
    },
    level: 0.24,
  },
  {
    id: "tb-303",
    label: "TB-303",
    group: "electronic",
    hint: "Screaming acid bass: resonant filter sweep, drive and velocity accents.",
    partials: [{ wave: "sawtooth", ratio: 1, level: 1 }],
    envelope: { attack: 0.002, decay: 0.14, sustain: 0.38, release: 0.05 },
    filter: { type: "lowpass", frequency: 140, q: 18 },
    filterEnvelope: { amount: 2800, attack: 0.004, decay: 0.22, sustain: 0.06, accent: 4 },
    drive: 0.55,
    level: 0.08,
  },
  {
    id: "tr-808",
    label: "TR-808",
    group: "electronic",
    hint: "Deep 808 sub an octave down, with a long, boomy tail.",
    partials: [{ wave: "sine", ratio: 1, level: 1 }],
    envelope: { attack: 0.002, decay: 1.15, sustain: 0, release: 0.25 },
    filter: null,
    pitchEnvelope: { ratio: 2.6, time: 0.055 },
    click: { level: 0.14, decay: 0.012, frequency: 2400, q: 0.7 },
    drive: 0.2,
    transpose: -12,
    level: 0.38,
  },
  {
    id: "meow",
    label: "Meow",
    group: "critters",
    hint: "A bright, insistent kitten: nasal murmur, quick vowel, eager wobble.",
    partials: [
      { wave: "sawtooth", ratio: 1, level: 0.65 },
      { wave: "sawtooth", ratio: 1, level: 0.3, detune: 9 },
      { wave: "square", ratio: 2, level: 0.1, detune: -6 },
    ],
    envelope: { attack: 0.09, decay: 0.18, sustain: 0.7, release: 0.22 },
    filter: { type: "bandpass", frequency: 300, q: 6 },
    filterEnvelope: { amount: 2200, attack: 0.05, decay: 0.3, sustain: 0.3, hold: 0.07 },
    pitchEnvelope: { ratio: 1.16, time: 0.19 },
    vibrato: { rate: 8, depth: 45, delay: 0.12 },
    breath: {
      level: 0.06,
      attack: 0.1,
      decay: 0.22,
      filter: { type: "bandpass", frequency: 2300, q: 0.8 },
    },
    drive: 0.28,
    level: 0.28,
  },
];

export const DEFAULT_PRESET: SynthPresetId = "piano";

const PRESET_STORAGE_KEY = "sheets-to-easy-sound";

export function isSynthPresetId(value: unknown): value is SynthPresetId {
  return SYNTH_PRESETS.some((preset) => preset.id === value);
}

export function getPreset(id: SynthPresetId): SynthPreset {
  return SYNTH_PRESETS.find((preset) => preset.id === id) ?? SYNTH_PRESETS[0];
}

export function readPreset(): SynthPresetId {
  if (typeof window === "undefined") return DEFAULT_PRESET;
  try {
    const stored = window.localStorage.getItem(PRESET_STORAGE_KEY);
    return isSynthPresetId(stored) ? stored : DEFAULT_PRESET;
  } catch {
    return DEFAULT_PRESET;
  }
}

export function writePreset(id: SynthPresetId): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(PRESET_STORAGE_KEY, id);
  } catch {
    /* picking a sound should still work for this page */
  }
}

const NOISE_BUFFERS = new WeakMap<AudioContext, AudioBuffer>();
const DRIVE_CURVES = new Map<number, Float32Array<ArrayBuffer>>();

/** One second and a half of white noise, generated once per context. */
function noiseBuffer(ctx: AudioContext): AudioBuffer {
  const cached = NOISE_BUFFERS.get(ctx);
  if (cached) return cached;
  const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * 1.5), ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let index = 0; index < data.length; index += 1) {
    data[index] = Math.random() * 2 - 1;
  }
  NOISE_BUFFERS.set(ctx, buffer);
  return buffer;
}

function driveCurve(amount: number): Float32Array<ArrayBuffer> {
  const key = Math.round(amount * 100) / 100;
  const cached = DRIVE_CURVES.get(key);
  if (cached) return cached;

  const samples = 1024;
  const curve = new Float32Array(samples);
  const knee = 1 + key * 18;
  const normalise = Math.tanh(knee);
  for (let index = 0; index < samples; index += 1) {
    const x = (index / (samples - 1)) * 2 - 1;
    curve[index] = Math.tanh(knee * x) / normalise;
  }
  curve[0] = -1;
  curve[samples - 1] = 1;
  DRIVE_CURVES.set(key, curve);
  return curve;
}

/** Hard limit so a browser that caps the sample rate never throws. */
function safeFrequency(ctx: AudioContext, frequency: number): number {
  return Math.min(Math.max(20, frequency), ctx.sampleRate / 2 - 100);
}

/**
 * Schedule one note. Returns an idempotent `stop` used when the transport is
 * paused or scrubbed mid-flight.
 */
export function startVoice(
  ctx: AudioContext,
  output: AudioNode,
  preset: SynthPreset,
  midi: number,
  velocity: number,
  when: number,
  duration: number,
  onEnded?: () => void,
): () => void {
  const pitch = 440 * 2 ** ((midi + (preset.transpose ?? 0) - 69) / 12);
  const peak = preset.level * velocity;
  const { attack, decay, sustain, release } = preset.envelope;
  const t0 = Math.max(when, ctx.currentTime);

  const gain = ctx.createGain();
  const filterSpec = preset.filter;
  const filter = filterSpec ? ctx.createBiquadFilter() : null;

  if (filterSpec && filter) {
    filter.type = filterSpec.type;
    filter.Q.value = filterSpec.q;
    const base = safeFrequency(ctx, filterSpec.frequency);
    const filterEnv = preset.filterEnvelope;
    if (filterEnv) {
      /** Louder notes open the filter further; a preset can exaggerate this. */
      const accent = filterEnv.accent
        ? Math.max(0.15, 1 + (velocity - 0.8) * filterEnv.accent)
        : 0.6 + velocity * 0.8;
      const opened = safeFrequency(ctx, base + filterEnv.amount * accent);
      const held = safeFrequency(ctx, base + filterEnv.amount * filterEnv.sustain * accent);
      const hold = filterEnv.hold ?? 0;
      const openAt = t0 + hold;
      filter.frequency.setValueAtTime(base, t0);
      if (hold > 0) filter.frequency.setValueAtTime(base, openAt);
      filter.frequency.linearRampToValueAtTime(opened, openAt + filterEnv.attack);
      filter.frequency.linearRampToValueAtTime(held, openAt + filterEnv.attack + filterEnv.decay);
    } else {
      filter.frequency.value = base;
    }
  }

  let drive: WaveShaperNode | null = null;
  let trim: GainNode | null = null;
  let tail: AudioNode = gain;
  if (filter) {
    tail.connect(filter);
    tail = filter;
  }
  if (preset.drive && preset.drive > 0) {
    drive = ctx.createWaveShaper();
    drive.curve = driveCurve(preset.drive);
    drive.oversample = "2x";
    trim = ctx.createGain();
    trim.gain.value = 0.6;
    tail.connect(drive);
    drive.connect(trim);
    tail = trim;
  }
  tail.connect(output);

  const decayEnd = t0 + attack + decay;
  const noteOff = Math.max(decayEnd, t0 + duration * 0.94);
  const holds = sustain > 0.001;
  const endAt = (holds ? noteOff + release : decayEnd) + 0.08;

  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.linearRampToValueAtTime(peak, t0 + attack);
  if (holds) {
    gain.gain.linearRampToValueAtTime(peak * sustain, decayEnd);
    gain.gain.setValueAtTime(peak * sustain, noteOff);
    gain.gain.exponentialRampToValueAtTime(0.0001, noteOff + release);
  } else {
    gain.gain.exponentialRampToValueAtTime(0.0001, decayEnd);
  }

  const oscillators = preset.partials.map((partial) => {
    const osc = ctx.createOscillator();
    osc.type = partial.wave;
    const basePitch = pitch * partial.ratio;
    const glide = preset.pitchEnvelope;
    osc.frequency.setValueAtTime(
      safeFrequency(ctx, glide ? basePitch * glide.ratio : basePitch),
      t0,
    );
    if (glide) {
      osc.frequency.exponentialRampToValueAtTime(
        safeFrequency(ctx, basePitch),
        t0 + glide.time,
      );
    }
    if (partial.detune) osc.detune.value = partial.detune;
    const mix = ctx.createGain();
    mix.gain.value = partial.level;
    osc.connect(mix);
    mix.connect(gain);
    osc.start(t0);
    osc.stop(endAt);
    return osc;
  });

  let lfo: OscillatorNode | null = null;
  let lfoGain: GainNode | null = null;
  if (preset.vibrato) {
    const { rate, depth, delay, fade = 0.12 } = preset.vibrato;
    lfo = ctx.createOscillator();
    lfo.type = "sine";
    lfo.frequency.value = rate;
    lfoGain = ctx.createGain();
    lfoGain.gain.setValueAtTime(0, t0);
    lfoGain.gain.setValueAtTime(0, t0 + delay);
    lfoGain.gain.linearRampToValueAtTime(depth, t0 + delay + fade);
    lfo.connect(lfoGain);
    for (const osc of oscillators) lfoGain.connect(osc.detune);
    lfo.start(t0);
    lfo.stop(endAt);
  }

  const noiseSources: AudioBufferSourceNode[] = [];

  if (preset.breath) {
    const breath = preset.breath;
    const source = ctx.createBufferSource();
    source.buffer = noiseBuffer(ctx);
    const shape = ctx.createBiquadFilter();
    shape.type = breath.filter.type;
    shape.frequency.value = safeFrequency(ctx, breath.filter.frequency);
    shape.Q.value = breath.filter.q;
    const breathGain = ctx.createGain();
    breathGain.gain.setValueAtTime(0.0001, t0);
    breathGain.gain.linearRampToValueAtTime(breath.level * velocity, t0 + breath.attack);
    breathGain.gain.exponentialRampToValueAtTime(
      0.0001,
      t0 + breath.attack + breath.decay,
    );
    source.connect(shape);
    shape.connect(breathGain);
    breathGain.connect(gain);
    source.start(t0, Math.random() * 0.3);
    source.stop(t0 + breath.attack + breath.decay + 0.02);
    noiseSources.push(source);
  }

  if (preset.click) {
    const click = preset.click;
    const source = ctx.createBufferSource();
    source.buffer = noiseBuffer(ctx);
    const shape = ctx.createBiquadFilter();
    shape.type = "bandpass";
    shape.frequency.value = safeFrequency(ctx, click.frequency);
    shape.Q.value = click.q ?? 0.8;
    const clickGain = ctx.createGain();
    clickGain.gain.setValueAtTime(click.level * velocity, t0);
    clickGain.gain.exponentialRampToValueAtTime(0.0001, t0 + click.decay);
    source.connect(shape);
    shape.connect(clickGain);
    clickGain.connect(output);
    source.start(t0, Math.random() * 0.3);
    source.stop(t0 + click.decay + 0.02);
    noiseSources.push(source);
  }

  oscillators[0].onended = () => {
    gain.disconnect();
    filter?.disconnect();
    drive?.disconnect();
    trim?.disconnect();
    lfoGain?.disconnect();
    onEnded?.();
  };

  let stopped = false;
  return () => {
    if (stopped) return;
    stopped = true;
    const now = ctx.currentTime;
    try {
      if (typeof gain.gain.cancelAndHoldAtTime === "function") {
        gain.gain.cancelAndHoldAtTime(now);
      } else {
        gain.gain.cancelScheduledValues(now);
      }
      gain.gain.setTargetAtTime(0.0001, now, 0.015);
    } catch {
      /* the node was already torn down */
    }
    for (const osc of oscillators) {
      try {
        osc.stop(now + 0.08);
      } catch {
        /* already stopped */
      }
    }
    if (lfo) {
      try {
        lfo.stop(now + 0.08);
      } catch {
        /* already stopped */
      }
    }
    for (const source of noiseSources) {
      try {
        source.stop(now + 0.02);
      } catch {
        /* already stopped */
      }
    }
  };
}
