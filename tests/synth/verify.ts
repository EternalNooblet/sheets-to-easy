import assert from "node:assert/strict";
import {
  getPreset,
  startVoice,
  SYNTH_GROUPS,
  SYNTH_PRESETS,
  type SynthPreset,
} from "../../src/lib/synth";

type ParamEvent = { type: string; value: number; time: number };

class FakeParam {
  value = 0;
  events: ParamEvent[] = [];

  setValueAtTime(value: number, time: number) {
    this.value = value;
    this.events.push({ type: "set", value, time });
    return this;
  }

  linearRampToValueAtTime(value: number, time: number) {
    this.value = value;
    this.events.push({ type: "linear", value, time });
    return this;
  }

  exponentialRampToValueAtTime(value: number, time: number) {
    this.value = value;
    this.events.push({ type: "exponential", value, time });
    return this;
  }

  setTargetAtTime(value: number, time: number) {
    this.value = value;
    this.events.push({ type: "target", value, time });
    return this;
  }

  cancelScheduledValues(time: number) {
    this.events.push({ type: "cancel", value: this.value, time });
    return this;
  }

  cancelAndHoldAtTime(time: number) {
    this.events.push({ type: "hold", value: this.value, time });
    return this;
  }
}

class FakeNode {
  outputs = new Set<unknown>();

  connect(target: unknown) {
    this.outputs.add(target);
    return target;
  }

  disconnect() {
    this.outputs.clear();
  }
}

class FakeGain extends FakeNode {
  readonly gain = new FakeParam();
}

class FakeOscillator extends FakeNode {
  type: OscillatorType = "sine";
  readonly frequency = new FakeParam();
  readonly detune = new FakeParam();
  onended: (() => void) | null = null;
  startedAt: number | null = null;
  stoppedAt: number | null = null;

  start(time: number) {
    this.startedAt = time;
  }

  stop(time: number) {
    this.stoppedAt = time;
  }
}

class FakeFilter extends FakeNode {
  type: BiquadFilterType = "lowpass";
  readonly frequency = new FakeParam();
  readonly Q = new FakeParam();
  readonly gain = new FakeParam();
}

class FakeShaper extends FakeNode {
  curve: Float32Array | null = null;
  oversample: OverSampleType = "none";
}

class FakeBuffer {
  constructor(
    readonly length: number,
    readonly sampleRate: number,
  ) {}

  getChannelData() {
    return new Float32Array(this.length);
  }
}

class FakeSource extends FakeNode {
  buffer: FakeBuffer | null = null;
  startedAt: number | null = null;
  stoppedAt: number | null = null;

  start(time: number) {
    this.startedAt = time;
  }

  stop(time: number) {
    this.stoppedAt = time;
  }
}

class FakeContext {
  readonly sampleRate = 48000;
  readonly currentTime = 0;
  readonly destination = new FakeNode();
  readonly gains: FakeGain[] = [];
  readonly oscillators: FakeOscillator[] = [];
  readonly filters: FakeFilter[] = [];
  readonly shapers: FakeShaper[] = [];
  readonly sources: FakeSource[] = [];

  createGain() {
    const node = new FakeGain();
    this.gains.push(node);
    return node;
  }

  createOscillator() {
    const node = new FakeOscillator();
    this.oscillators.push(node);
    return node;
  }

  createBiquadFilter() {
    const node = new FakeFilter();
    this.filters.push(node);
    return node;
  }

  createWaveShaper() {
    const node = new FakeShaper();
    this.shapers.push(node);
    return node;
  }

  createBuffer(_channels: number, length: number, sampleRate: number) {
    return new FakeBuffer(length, sampleRate);
  }

  createBufferSource() {
    const node = new FakeSource();
    this.sources.push(node);
    return node;
  }
}

function render(preset: SynthPreset, midi = 60, velocity = 0.85) {
  const ctx = new FakeContext();
  const stop = startVoice(
    ctx as unknown as AudioContext,
    ctx.destination as unknown as AudioNode,
    preset,
    midi,
    velocity,
    0,
    0.5,
  );
  return { ctx, stop };
}

const midiToHz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

// ---- Preset table sanity -------------------------------------------------

assert.equal(new Set(SYNTH_PRESETS.map((preset) => preset.id)).size, SYNTH_PRESETS.length);
for (const preset of SYNTH_PRESETS) {
  assert.ok(SYNTH_GROUPS.some((group) => group.id === preset.group), `${preset.id} has a known group`);
  assert.ok(preset.label.length > 0, `${preset.id} has a label`);
  assert.ok(preset.hint.length > 0, `${preset.id} has a hint`);
  assert.ok(preset.partials.length > 0, `${preset.id} has at least one partial`);
  assert.ok(Number.isFinite(preset.level) && preset.level > 0, `${preset.id} has a positive level`);
  for (const partial of preset.partials) {
    assert.ok(partial.ratio > 0, `${preset.id} partial ratio is positive`);
    assert.ok(Number.isFinite(partial.level) && partial.level > 0, `${preset.id} partial level is finite`);
  }
  const { attack, decay, sustain, release } = preset.envelope;
  for (const value of [attack, decay, sustain, release]) {
    assert.ok(Number.isFinite(value) && value >= 0, `${preset.id} envelope values are finite`);
  }
  assert.ok(sustain <= 1, `${preset.id} sustain is a fraction`);
  if (preset.filter) {
    assert.ok(preset.filter.frequency > 0, `${preset.id} filter frequency is positive`);
    assert.ok(preset.filter.q >= 0, `${preset.id} filter Q is non-negative`);
  }
}

// Every preset schedules the right oscillator stack and can be stopped twice.
for (const preset of SYNTH_PRESETS) {
  const { ctx, stop } = render(preset);
  const voices = ctx.oscillators.length - (preset.vibrato ? 1 : 0);
  assert.equal(voices, preset.partials.length, `${preset.id} creates one oscillator per partial`);
  for (const osc of ctx.oscillators) {
    assert.notEqual(osc.startedAt, null, `${preset.id} starts every oscillator`);
    assert.notEqual(osc.stoppedAt, null, `${preset.id} stops every oscillator`);
    const frequencies = osc.frequency.events.map((event) => event.value);
    assert.ok(frequencies.every((value) => value >= 20 && value < 24000), `${preset.id} keeps frequencies audible`);
  }
  stop();
  stop();
}

// ---- Brass / horn: filter envelope moves the cutoff ----------------------

for (const id of ["brass", "horn"] as const) {
  const preset = getPreset(id);
  assert.ok(preset.filterEnvelope, `${id} has a filter envelope`);
  const { ctx } = render(preset);
  const [filter] = ctx.filters;
  assert.ok(filter, `${id} creates a filter`);
  assert.equal(filter.frequency.events.length, 3, `${id} sweeps the filter on the attack`);
  const [start, peak, held] = filter.frequency.events;
  assert.equal(start.type, "set");
  assert.equal(peak.type, "linear");
  assert.ok(peak.value > start.value, `${id} opens the filter`);
  assert.ok(held.value > start.value && held.value < peak.value, `${id} keeps the filter partly open`);
}

assert.ok(getPreset("brass").pitchEnvelope, "brass blooms into pitch");
assert.ok(
  getPreset("tr-808").pitchEnvelope && getPreset("tr-808").pitchEnvelope!.ratio > 1,
  "808 starts above the note and drops into it",
);

// ---- Sax: breath noise through a bandpass --------------------------------

{
  const preset = getPreset("sax");
  assert.equal(preset.filter?.type, "bandpass", "sax uses a nasal bandpass");
  const { ctx } = render(preset);
  assert.equal(ctx.sources.length, 1, "sax adds one breath source");
  assert.notEqual(ctx.sources[0].startedAt, null, "sax breath starts");
  assert.ok(ctx.filters.some((node) => node.type === "highpass"), "sax breath is high-passed");
}

// ---- TB-303: resonant filter, drive, velocity accent ---------------------

{
  const preset = getPreset("tb-303");
  assert.equal(preset.filter?.type, "lowpass");
  assert.ok((preset.filter?.q ?? 0) >= 16, "303 filter is screamingly resonant");
  assert.ok((preset.drive ?? 0) >= 0.5, "303 is driven hard");
  assert.ok(preset.filterEnvelope?.accent, "303 uses velocity accents");
  const { ctx } = render(preset);
  assert.equal(ctx.shapers.length, 1, "303 runs through a drive stage");
  assert.ok(ctx.shapers[0].curve instanceof Float32Array, "303 drive curve is filled");
  const sweep = ctx.filters[0].frequency.events;
  assert.equal(sweep.length, 3, "303 sweeps the filter");

  const quiet = render(preset, 48, 0.35).ctx.filters[0].frequency.events[1].value;
  const loud = render(preset, 48, 0.98).ctx.filters[0].frequency.events[1].value;
  assert.ok(loud > quiet, "velocity opens the 303 filter further (accent)");
}

// ---- TR-808: pitch drop, long decay, click -------------------------------

{
  const preset = getPreset("tr-808");
  const { ctx } = render(preset, 60);
  assert.equal(ctx.filters.length, 1, "808 only filters its click");
  assert.equal(ctx.filters[0].type, "bandpass", "808 click is band-passed");
  assert.ok((preset.transpose ?? 0) <= -12, "808 sits at least an octave down");
  assert.equal(ctx.shapers.length, 1, "808 is gently saturated");
  const [osc] = ctx.oscillators;
  const [start, settle] = osc.frequency.events;
  const hz = midiToHz(60 + (preset.transpose ?? 0));
  assert.ok(Math.abs(start.value - hz * 2.6) < 0.5, "808 starts 2.6x above the note");
  assert.ok(Math.abs(settle.value - hz) < 0.5, "808 settles on the note");
  assert.equal(settle.type, "exponential");
  assert.equal(ctx.sources.length, 1, "808 has one click source");

  const gainEvents = ctx.gains[0].gain.events;
  const tail = gainEvents[gainEvents.length - 1];
  assert.equal(tail.type, "exponential");
  assert.ok(tail.time > 1, "808 tail rings for about a second");
}

// ---- Meow: nasal vowel sweep, falling pitch, wobble ----------------------

{
  const preset = getPreset("meow");
  assert.equal(preset.group, "critters", "meow lives with the critters");
  assert.equal(preset.filter?.type, "bandpass", "meow is nasal rather than full-range");
  assert.ok((preset.filter?.q ?? 0) >= 4, "meow filter rings like a formant");
  assert.ok(preset.filterEnvelope, "meow opens its vowel on the attack");
  assert.ok((preset.filterEnvelope?.hold ?? 0) > 0, "meow holds the m before the vowel");
  assert.ok(preset.pitchEnvelope && preset.pitchEnvelope.ratio > 1, "meow starts high and falls into the note");
  assert.ok(preset.vibrato, "meow has a wobble");

  const { ctx } = render(preset, 62);
  const [formant] = ctx.filters;
  const [closed, stillClosed, open, settled] = formant.frequency.events;
  assert.ok(closed.value < 350, "meow starts on a low nasal murmur");
  assert.ok((preset.envelope.attack ?? 0) > preset.filterEnvelope!.hold!, "the vowel is louder than the m");
  assert.equal(stillClosed.time, preset.filterEnvelope!.hold, "the murmur is held closed");
  assert.equal(open.type, "linear");
  assert.ok(open.value > 1800, "the vowel opens bright and nasal");
  assert.ok(settled.value < open.value && settled.value > closed.value, "the ow settles between murmur and vowel");
  assert.equal(ctx.oscillators.length, preset.partials.length + 1, "meow adds one vibrato LFO");
  const lfo = ctx.oscillators[ctx.oscillators.length - 1];
  assert.equal(lfo.type, "sine", "vibrato is a smooth sine");
  assert.ok(lfo.frequency.value > 4, "vibrato wobbles several times a second");

  const [lfoGain] = [...lfo.outputs] as FakeGain[];
  const wave = lfoGain.gain.events;
  const depth = wave[wave.length - 1];
  assert.equal(depth.type, "linear", "vibrato fades in to full depth");
  assert.equal(depth.value, preset.vibrato!.depth, "vibrato reaches its configured depth");
  assert.equal(wave[0].value, 0, "vibrato starts silent so the attack stays in tune");
  assert.equal(lfoGain.outputs.size, preset.partials.length, "one wobble bends every oscillator");

  const [osc] = ctx.oscillators;
  const hz = midiToHz(62);
  assert.ok(osc.frequency.events[0].value > hz, "meow scoops down onto the note");
  assert.ok(Math.abs(osc.frequency.events[1].value - hz) < 0.5, "meow settles on the note");
  assert.equal(ctx.sources.length, 1, "meow has a breathy rasp");
}

console.log(`OK: ${SYNTH_PRESETS.length} presets schedule cleanly; brass, horn, sax, meow, 303 and 808 behave as intended`);