/**
 * A tiny Web Audio synth. Each preset is a handful of oscillators with an
 * ADSR envelope and an optional low-pass filter — enough to tell a piano from
 * an organ without shipping any samples.
 */

export type SynthPresetId = "piano" | "electric" | "organ" | "strings" | "music-box";

export type SynthPartial = {
  wave: OscillatorType;
  /** Multiple of the fundamental frequency. */
  ratio: number;
  level: number;
  detune?: number;
};

export type SynthPreset = {
  id: SynthPresetId;
  label: string;
  hint: string;
  partials: SynthPartial[];
  envelope: { attack: number; decay: number; sustain: number; release: number };
  filter: { type: BiquadFilterType; frequency: number; q: number } | null;
  /** Peak level of a single voice, before the master compressor. */
  level: number;
};

export const SYNTH_PRESETS: SynthPreset[] = [
  {
    id: "piano",
    label: "Piano",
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
    id: "strings",
    label: "Strings",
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
    id: "music-box",
    label: "Music box",
    hint: "Bright plucked bell with a long, gentle ring.",    partials: [
      { wave: "sine", ratio: 1, level: 1 },
      { wave: "sine", ratio: 2.01, level: 0.4 },
      { wave: "sine", ratio: 3.02, level: 0.14 },
    ],
    envelope: { attack: 0.002, decay: 0.6, sustain: 0, release: 0.5 },
    filter: null,
    level: 0.16,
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
  const pitch = 440 * 2 ** ((midi - 69) / 12);
  const peak = preset.level * velocity;
  const { attack, decay, sustain, release } = preset.envelope;
  const t0 = Math.max(when, ctx.currentTime);

  const gain = ctx.createGain();
  const filterSpec = preset.filter;
  const filter = filterSpec ? ctx.createBiquadFilter() : null;
  if (filterSpec && filter) {
    filter.type = filterSpec.type;
    filter.frequency.value = safeFrequency(ctx, filterSpec.frequency);
    filter.Q.value = filterSpec.q;
    gain.connect(filter);
    filter.connect(output);
  } else {
    gain.connect(output);
  }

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
    osc.frequency.value = safeFrequency(ctx, pitch * partial.ratio);
    if (partial.detune) osc.detune.value = partial.detune;
    const mix = ctx.createGain();
    mix.gain.value = partial.level;
    osc.connect(mix);
    mix.connect(gain);
    osc.start(t0);
    osc.stop(endAt);
    return osc;
  });

  oscillators[0].onended = () => {
    gain.disconnect();
    filter?.disconnect();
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
  };
}
