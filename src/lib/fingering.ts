import {
  type Measure,
  type NoteEvent,
  type Pitch,
  type Score,
  diatonicIndex,
  isBlackKey,
} from "./score";

export type Hand = "left" | "right";

export type ChartNote = {
  pitch: Pitch;
  finger: number;
  hand: Hand;
};

export type ChartEvent = {
  id: string;
  measureIndex: number;
  measureNumber: string;
  onset: number;
  duration: number;
  hand: Hand;
  notes: ChartNote[];
  type: string;
  dots: number;
  tieStart: boolean;
};

export type ChartMeasure = {
  measure: Measure;
  events: ChartEvent[];
};

function chordPattern(count: number, span: number): number[] {
  if (count <= 1) return [3];
  if (count === 2) {
    if (span >= 6) return [1, 5];
    if (span >= 4) return [1, 5];
    if (span >= 2) return [1, 3];
    return [1, 2];
  }
  if (count === 3) {
    if (span >= 6) return [1, 3, 5];
    if (span >= 4) return [1, 3, 5];
    if (span >= 2) return [1, 2, 4];
    return [1, 2, 3];
  }
  if (count === 4) return [1, 2, 4, 5];
  return [1, 2, 3, 4, 5];
}

function mirror(fingers: number[]): number[] {
  return fingers.map((finger) => 6 - finger);
}

type HandState = {
  anchor: number | null;
  initialAnchor: number | null;
  prevFinger: number | null;
  prevIndex: number | null;
  prevDirection: number;
};

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function chooseSingleFinger(
  hand: Hand,
  index: number,
  black: boolean,
  state: HandState,
): number {
  const ascending = state.prevIndex === null ? 0 : Math.sign(index - state.prevIndex);
  if (state.anchor === null) {
    state.anchor = state.initialAnchor ?? (hand === "right" ? index - 2 : index + 2);
  }
  let offset = index - state.anchor;
  let finger: number;

  if (hand === "right") {
    if (offset >= 0 && offset <= 4) finger = offset + 1;
    else if (offset === 5) finger = 5;
    else if (offset > 5) {
      if (state.prevFinger === 5) {
        state.anchor = index;
        finger = 1;
      } else {
        state.anchor = index - 2;
        finger = 3;
      }
    } else if (offset === -1) {
      finger = 1;
    } else {
      if (state.prevFinger === 1) {
        state.anchor = index - 4;
        finger = 5;
      } else {
        state.anchor = index;
        finger = 1;
      }
    }
  } else {
    if (offset >= 0 && offset <= 4) finger = 5 - offset;
    else if (offset === 5) finger = 1;
    else if (offset > 5) {
      if (state.prevFinger === 1) {
        state.anchor = index;
        finger = 5;
      } else {
        state.anchor = index + 2;
        finger = 3;
      }
    } else if (offset === -1) {
      finger = 5;
    } else {
      if (state.prevFinger === 5) {
        state.anchor = index + 4;
        finger = 1;
      } else {
        state.anchor = index;
        finger = 5;
      }
    }
  }

  // Nudge off a repeated finger during a small step so the chart does not ask
  // for the same finger twice in a row on two different keys.
  if (state.prevFinger === finger && state.prevIndex !== null && index !== state.prevIndex && Math.abs(index - state.prevIndex) <= 2) {
    if (ascending > 0) {
      finger = hand === "right" ? clamp(finger + 1, 1, 5) : clamp(finger - 1, 1, 5);
    } else if (ascending < 0) {
      finger = hand === "right" ? clamp(finger - 1, 1, 5) : clamp(finger + 1, 1, 5);
    }
  }

  // A beginner chart reads best when the thumb stays on a white key.
  if (black && finger === 1 && hand === "right" && state.prevFinger !== 2) finger = 2;
  if (black && finger === 5 && hand === "right" && state.prevFinger !== 4) finger = 4;
  if (black && finger === 5 && hand === "left" && state.prevFinger !== 4) finger = 4;
  if (black && finger === 1 && hand === "left" && state.prevFinger !== 2) finger = 2;

  if (finger > 5) finger = 5;
  if (finger < 1) finger = 1;
  state.prevFinger = finger;
  state.prevIndex = index;
  state.prevDirection = ascending;
  return finger;
}

function assignChord(hand: Hand, pitches: Pitch[], state: HandState): number[] {
  const ordered = [...pitches].sort((a, b) => a.midi - b.midi);
  const indexes = ordered.map((pitch) => diatonicIndex(pitch.step, pitch.octave));
  const span = indexes[indexes.length - 1] - indexes[0];
  let fingers = chordPattern(ordered.length, span);
  if (fingers.length < ordered.length) {
    fingers = [...fingers, ...Array(ordered.length - fingers.length).fill(5)];
  }
  if (hand === "left") fingers = mirror(fingers);

  if (ordered.length === 1) {
    const finger = chooseSingleFinger(hand, indexes[0], isBlackKey(ordered[0].midi), state);
    return [finger];
  }

  state.anchor = indexes[0];
  const topPitch = ordered[ordered.length - 1];
  state.prevIndex = diatonicIndex(topPitch.step, topPitch.octave);
  state.prevFinger = fingers[fingers.length - 1];
  state.prevDirection = 1;
  return fingers;
}

function handForEvent(staff: number, pitches: Pitch[], staves: number): Hand {
  if (staves >= 2) return staff >= 2 ? "left" : "right";
  const lowest = Math.min(...pitches.map((pitch) => pitch.midi));
  return lowest < 60 ? "left" : "right";
}

type TimelineItem = {
  measureIndex: number;
  measureNumber: string;
  onset: number;
  duration: number;
  type: string;
  dots: number;
  tieStart: boolean;
  staff: number;
  pitches: Pitch[];
};

function firstWindowAnchors(score: Score): Record<Hand, number | null> {
  const windows: Record<Hand, number[]> = { left: [], right: [] };
  for (const measure of score.measures) {
    for (const event of measure.events) {
      if (event.rest || !event.pitches.length) continue;
      const hand = handForEvent(event.staff, event.pitches, score.staves);
      if (windows[hand].length >= 6) continue;
      for (const pitch of event.pitches) {
        windows[hand].push(diatonicIndex(pitch.step, pitch.octave));
        if (windows[hand].length >= 6) break;
      }
    }
    if (windows.left.length >= 6 && windows.right.length >= 6) break;
  }
  return {
    left: windows.left.length ? Math.min(...windows.left) : null,
    right: windows.right.length ? Math.min(...windows.right) : null,
  };
}

export function buildCharts(score: Score): ChartMeasure[] {
  const initial = firstWindowAnchors(score);
  const states: Record<Hand, HandState> = {
    left: { anchor: null, initialAnchor: initial.left, prevFinger: null, prevIndex: null, prevDirection: 0 },
    right: { anchor: null, initialAnchor: initial.right, prevFinger: null, prevIndex: null, prevDirection: 0 },
  };

  // Follow ties across barlines: a tied note is struck once, so its later
  // written values are the same held key, not a fresh card.
  const tieContinuations = new WeakMap<NoteEvent, Set<number>>();
  const openTies = new Set<string>();
  const tieKey = (event: NoteEvent, midi: number) => `${event.staff}|${event.voice}|${midi}`;
  for (const measure of score.measures) {
    const ordered = [...measure.events].sort((a, b) => a.onset - b.onset);
    for (const event of ordered) {
      if (event.rest || !event.pitches.length) continue;
      if (event.tieStop) {
        const continued = new Set<number>();
        for (const pitch of event.pitches) {
          const key = tieKey(event, pitch.midi);
          if (openTies.has(key)) {
            continued.add(pitch.midi);
            openTies.delete(key);
          }
        }
        if (continued.size) tieContinuations.set(event, continued);
      }
      if (event.tieStart) {
        for (const pitch of event.pitches) openTies.add(tieKey(event, pitch.midi));
      }
    }
  }

  return score.measures.map((measure) => {
    const byHandOnset = new Map<string, TimelineItem>();

    for (const event of measure.events) {
      if (event.rest || !event.pitches.length) continue;
      const continued = tieContinuations.get(event);
      const working = continued ? event.pitches.filter((pitch) => !continued.has(pitch.midi)) : event.pitches;
      if (!working.length) continue;

      let staffGroups: Array<{ staff: number; pitches: Pitch[] }>;
      if (score.staves >= 2) {
        staffGroups = [{ staff: event.staff, pitches: working }];
      } else {
        const left = working.filter((pitch) => pitch.midi < 60);
        const right = working.filter((pitch) => pitch.midi >= 60);
        staffGroups = [];
        if (left.length) staffGroups.push({ staff: 2, pitches: left });
        if (right.length) staffGroups.push({ staff: 1, pitches: right });
      }

      for (const group of staffGroups) {
        const hand = handForEvent(group.staff, group.pitches, score.staves);
        const key = `${hand}|${event.onset.toFixed(3)}`;
        const existing = byHandOnset.get(key);
        if (existing) {
          existing.pitches.push(...group.pitches);
          existing.duration = Math.max(existing.duration, event.duration);
          existing.tieStart ||= event.tieStart;
        } else {
          byHandOnset.set(key, {
            measureIndex: measure.index,
            measureNumber: measure.number,
            onset: event.onset,
            duration: event.duration,
            type: event.type,
            dots: event.dots,
            tieStart: event.tieStart,
            staff: group.staff,
            pitches: [...group.pitches],
          });
        }
      }
    }

    const items = [...byHandOnset.values()].sort((a, b) => a.onset - b.onset || a.staff - b.staff);
    const events: ChartEvent[] = [];

    for (const item of items) {
      const hand = handForEvent(item.staff, item.pitches, score.staves);
      const unique = new Map<number, Pitch>();
      for (const pitch of item.pitches) {
        if (!unique.has(pitch.midi)) unique.set(pitch.midi, pitch);
      }
      const pitches = [...unique.values()].sort((a, b) => a.midi - b.midi);
      const fingers = assignChord(hand, pitches, states[hand]);
      events.push({
        id: `${measure.index}-${hand}-${item.onset}`,
        measureIndex: measure.index,
        measureNumber: measure.number,
        onset: item.onset,
        duration: item.duration,
        hand,
        notes: pitches.map((pitch, i) => ({ pitch, finger: fingers[i] ?? 5, hand })),
        type: item.type,
        dots: item.dots,
        tieStart: item.tieStart,
      });
    }

    return { measure, events };
  });
}

export function chartStats(charts: ChartMeasure[]): {
  measures: number;
  cards: number;
  left: number;
  right: number;
} {
  let cards = 0;
  let left = 0;
  let right = 0;
  for (const chart of charts) {
    for (const event of chart.events) {
      cards += 1;
      if (event.hand === "left") left += 1;
      else right += 1;
    }
  }
  return { measures: charts.length, cards, left, right };
}
