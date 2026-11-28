import { XMLParser } from "fast-xml-parser";
import { unzipSync, strFromU8 } from "fflate";
import {
  type Measure,
  type NoteEvent,
  type Pitch,
  type Score,
  midiFor,
  pitchName,
} from "./score";

type AnyRecord = Record<string, any>;

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "@_",
  textNodeName: "#text",
  parseTagValue: true,
  trimValues: true,
  isArray: (name, jpath) => {
    if (["part", "measure", "note", "attributes", "backup", "forward", "direction", "barline"].includes(name)) {
      return true;
    }
    const path = typeof jpath === "string" ? jpath : "";
    if (["dot", "tie", "tied", "clef", "key", "time"].includes(name) && path.includes("measure")) {
      return true;
    }
    if (["creator", "miscellaneous-field", "credit-words"].includes(name)) return true;
    return false;
  },
});

function asArray<T>(value: T | T[] | undefined | null): T[] {
  if (value === undefined || value === null) return [];
  return Array.isArray(value) ? value : [value];
}

function text(value: any): string {
  if (value === undefined || value === null) return "";
  if (typeof value === "string" || typeof value === "number") return String(value);
  if (typeof value === "object" && "#text" in value) return String(value["#text"]);
  return "";
}

function decodeScoreText(raw: Uint8Array, name: string): string {
  const lower = name.toLowerCase();
  if (lower.endsWith(".mxl") || lower.endsWith(".zip")) {
    const files = unzipSync(raw);
    const xmlName = Object.keys(files).find((key) => {
      const lowerKey = key.toLowerCase();
      return (lowerKey.endsWith(".xml") || lowerKey.endsWith(".musicxml")) && !lowerKey.startsWith("meta-inf");
    });
    if (!xmlName) throw new Error("The compressed MusicXML file did not contain a score.");
    return strFromU8(files[xmlName]);
  }
  return strFromU8(raw);
}

function typeForDuration(quarters: number): string {
  if (quarters >= 4) return "whole";
  if (quarters >= 3) return "half";
  if (quarters >= 2) return "half";
  if (quarters >= 1.5) return "quarter";
  if (quarters >= 1) return "quarter";
  if (quarters >= 0.75) return "eighth";
  if (quarters >= 0.5) return "eighth";
  if (quarters >= 0.375) return "16th";
  if (quarters >= 0.25) return "16th";
  if (quarters >= 0.125) return "32nd";
  return "quarter";
}

/** A written note value in quarters, or null for a type we do not know. */
function typeQuarters(type: string, dots: number): number | null {
  const base: Record<string, number> = {
    breve: 8,
    whole: 4,
    half: 2,
    quarter: 1,
    eighth: 0.5,
    "16th": 0.25,
    "32nd": 0.125,
    "64th": 0.0625,
    "128th": 0.03125,
  };
  let value = base[type];
  if (value === undefined) return null;
  let add = value;
  for (let i = 0; i < Math.min(3, dots); i += 1) {
    add /= 2;
    value += add;
  }
  return value;
}

/**
 * The document's measures, as the children of each <measure> in writing order.
 * The XML tree groups notes, backups and forwards by name, which loses the
 * order that decides where a voice sits in a bar; this keeps it.
 */
function measureBlocks(xml: string): string[] {
  const blocks: string[] = [];
  const re = /<measure\b[^>]*>([\s\S]*?)<\/measure>/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(xml))) blocks.push(match[1]);
  return blocks;
}

function childTags(inner: string): string[] {
  const tags: string[] = [];
  const re = /<(\/?)([A-Za-z][\w.-]*)(?:[^>]*?)(\/?)>/g;
  let depth = 0;
  let match: RegExpExecArray | null;
  while ((match = re.exec(inner))) {
    const closing = match[1] === "/";
    const name = match[2];
    const selfClosing = match[3] === "/";
    if (closing) {
      if (depth > 0) depth -= 1;
      continue;
    }
    if (depth === 0) tags.push(name);
    if (!selfClosing) depth += 1;
  }
  return tags;
}

function assemblePitch(note: AnyRecord): Pitch | null {
  const pitch = note.pitch as AnyRecord | undefined;
  if (!pitch) return null;
  const step = text(pitch.step).trim().toUpperCase();
  if (!["C", "D", "E", "F", "G", "A", "B"].includes(step)) return null;
  const octave = Number(text(pitch.octave));
  if (!Number.isFinite(octave)) return null;
  const alter = Number(text(pitch.alter) || 0);
  const safeAlter = Number.isFinite(alter) ? alter : 0;
  const safeStep = step as Pitch["step"];
  return {
    step: safeStep,
    alter: safeAlter,
    octave,
    midi: midiFor(safeStep, safeAlter, octave),
    name: pitchName(safeStep, safeAlter, octave),
  };
}

function creatorName(identification: AnyRecord | undefined): string | null {
  if (!identification) return null;
  const creators = asArray(identification.creator) as AnyRecord[];
  const composer = creators.find((creator) => {
    const type = String(creator?.["@_type"] ?? "").toLowerCase();
    return type.includes("composer") || type.includes("lyricist");
  });
  const chosen = composer ?? creators[0];
  const value = text(chosen).trim();
  return value || null;
}

function titleOf(score: AnyRecord): string {
  const movement = text(score["movement-title"]).trim();
  if (movement) return movement;
  const workTitle = text(score.work?.["work-title"]).trim();
  if (workTitle) return workTitle;
  const credits = asArray(score.credit) as AnyRecord[];
  for (const credit of credits) {
    const words = asArray(credit?.["credit-words"]).map((item) => text(item).trim()).filter(Boolean);
    if (words.length) return words[0];
  }
  return "Untitled score";
}

export function parseMusicXml(raw: Uint8Array, fileName: string, sourceKind: Score["source"]["kind"]): Score {
  const xml = decodeScoreText(raw, fileName);
  const parsed = parser.parse(xml) as AnyRecord;
  const root = parsed["score-partwise"];
  if (!root) {
    throw new Error("This file does not contain a MusicXML score.");
  }

  const parts = asArray(root.part) as AnyRecord[];
  if (!parts.length) throw new Error("The score has no parts to read.");

  const part = parts.reduce((best, candidate) => {
    const count = asArray(candidate.measure).length;
    return count > asArray(best.measure).length ? candidate : best;
  }, parts[0]);

  const measuresRaw = asArray(part.measure) as AnyRecord[];
  const warnings: string[] = [];

  let divisions = 1;
  let keyFifths = 0;
  let beats = 4;
  let beatType = 4;
  let staves = 1;
  const clefs: Record<number, "treble" | "bass" | "alto"> = { 1: "treble", 2: "bass" };

  const measures: Measure[] = [];
  let noteCount = 0;
  let truncated = false;

  const blocks = measureBlocks(xml);
  let partOffset = 0;
  for (const candidate of parts) {
    if (candidate === part) break;
    partOffset += asArray(candidate.measure).length;
  }

  for (let index = 0; index < measuresRaw.length; index += 1) {
    if (measures.length >= 120) {
      truncated = true;
      break;
    }
    const rawMeasure = measuresRaw[index];
    const attributesList = asArray(rawMeasure.attributes) as AnyRecord[];
    for (const attributes of attributesList) {
      const div = Number(text(attributes.divisions));
      if (Number.isFinite(div) && div > 0) divisions = div;
      const key = asArray(attributes.key)[0] as AnyRecord | undefined;
      if (key) {
        const fifths = Number(text(key.fifths));
        if (Number.isFinite(fifths)) keyFifths = fifths;
      }
      const time = asArray(attributes.time)[0] as AnyRecord | undefined;
      if (time) {
        const nextBeats = Number(text(time.beats));
        const nextBeatType = Number(text(time["beat-type"]));
        if (Number.isFinite(nextBeats) && nextBeats > 0) beats = nextBeats;
        if (Number.isFinite(nextBeatType) && nextBeatType > 0) beatType = nextBeatType;
      }
      const staffCount = Number(text(attributes.staves));
      if (Number.isFinite(staffCount) && staffCount > 0) staves = staffCount;
      for (const clef of asArray(attributes.clef) as AnyRecord[]) {
        const number = Number(clef["@_number"] ?? 1) || 1;
        const sign = text(clef.sign).trim().toUpperCase();
        if (sign === "F") clefs[number] = "bass";
        else if (sign === "C") clefs[number] = "alto";
        else if (sign === "G") clefs[number] = "treble";
      }
    }

    const events = new Map<string, NoteEvent>();
    const cursors = new Map<string, number>();
    const lastOnsets = new Map<string, number>();
    let lastVoice = 1;
    let lastStaff = 1;

    // Add one note / rest at its onset; returns how much of the bar it takes.
    const addNote = (note: AnyRecord, onset: number): number => {
      if (note.grace !== undefined) return 0;
      const voice = Number(text(note.voice) || lastVoice) || 1;
      const staff = Number(text(note.staff) || lastStaff) || 1;
      const isChord = note.chord !== undefined;
      const durationDivisions = Number(text(note.duration) || 0) || 0;
      const rawDuration = durationDivisions / divisions;
      const dots = asArray(note.dot).length;
      const type = text(note.type).trim() || typeForDuration(rawDuration);
      // The score may write on a coarse grid (see the writer's divisions).
      // The written value is exact where the two agree; trust it then, so a
      // 16th does not drift to 0.3 while its glyph says 16th.
      const exact = typeQuarters(type, dots);
      const duration =
        exact !== null && Math.abs(exact - rawDuration) <= 0.13 ? exact : rawDuration;

      lastVoice = voice;
      lastStaff = staff;

      const rest = note.rest !== undefined;
      const pitch = rest ? null : assemblePitch(note);
      const tieList = asArray(note.tie) as AnyRecord[];
      const tiedList = asArray(note.notations?.tied) as AnyRecord[];
      const ties = [...tieList, ...tiedList].map((item) => String(item?.["@_type"] ?? ""));
      const tieStart = ties.includes("start");
      const tieStop = ties.includes("stop") || ties.includes("continue");
      const accidental = text(note.accidental).trim() || null;

      const key = `${staff}|${voice}|${onset.toFixed(4)}`;
      const existing = events.get(key);
      if (existing && !existing.rest) {
        if (pitch) existing.pitches.push(pitch);
        existing.tieStart ||= tieStart;
        existing.tieStop ||= tieStop;
        existing.accidental ||= accidental;
        noteCount += 1;
        return isChord ? 0 : duration;
      }
      if (rest) {
        const restKey = `rest|${staff}|${voice}|${onset.toFixed(4)}`;
        if (!events.has(restKey)) {
          events.set(restKey, {
            onset,
            duration,
            staff,
            voice,
            pitches: [],
            rest: true,
            type,
            dots,
            accidental: null,
            tieStart: false,
            tieStop: false,
          });
        }
        return isChord ? 0 : duration;
      }
      if (!pitch) return isChord ? 0 : duration;

      events.set(key, {
        onset,
        duration,
        staff,
        voice,
        pitches: [pitch],
        rest: false,
        type,
        dots,
        accidental,
        tieStart,
        tieStop,
      });
      noteCount += 1;
      return isChord ? 0 : duration;
    };

    // Measure children in written order, so <backup> and <forward> move the
    // cursor where the score puts them. The XML tree alone cannot show that
    // order; without it a rest before a voice or a gap inside one is lost and
    // every later note in the bar starts too early.
    const inner = blocks[partOffset + index];
    const order = inner === undefined ? null : childTags(inner);
    if (order) {
      const notes = asArray(rawMeasure.note) as AnyRecord[];
      const backups = asArray(rawMeasure.backup) as AnyRecord[];
      const forwards = asArray(rawMeasure.forward) as AnyRecord[];
      let noteIndex = 0;
      let backupIndex = 0;
      let forwardIndex = 0;
      let cursor = 0;
      let lastOnset = 0;
      for (const tag of order) {
        if (tag === "backup") {
          const amount = Number(text(backups[backupIndex]?.duration) || 0) || 0;
          backupIndex += 1;
          cursor = Math.max(0, cursor - amount / divisions);
        } else if (tag === "forward") {
          const amount = Number(text(forwards[forwardIndex]?.duration) || 0) || 0;
          forwardIndex += 1;
          cursor += amount / divisions;
        } else if (tag === "note") {
          const note = notes[noteIndex];
          noteIndex += 1;
          if (!note) continue;
          const isChord = note.chord !== undefined;
          const onset = isChord ? lastOnset : cursor;
          const used = addNote(note, onset);
          if (!isChord) {
            cursor += used;
            lastOnset = onset;
          }
        }
      }
    } else {
      for (const element of asArray(rawMeasure.note)) {
        const note = element as AnyRecord;
        if (note.grace !== undefined) continue;
        const voice = Number(text(note.voice) || lastVoice) || 1;
        const staff = Number(text(note.staff) || lastStaff) || 1;
        const streamKey = `${staff}|${voice}`;
        const streamCursor = cursors.get(streamKey) ?? 0;
        const isChord = note.chord !== undefined;
        const onset = isChord ? lastOnsets.get(streamKey) ?? streamCursor : streamCursor;
        lastOnsets.set(streamKey, onset);
        const used = addNote(note, onset);
        if (!isChord) cursors.set(streamKey, streamCursor + used);
      }
    }

    const sorted = [...events.values()].sort((a, b) => a.onset - b.onset || a.staff - b.staff || a.voice - b.voice);

    measures.push({
      number: String(rawMeasure["@_number"] ?? index + 1),
      index,
      events: sorted,
      beats,
      beatType,
      divisions,
      keyFifths,
      clefs: { ...clefs },
    });
  }

  if (truncated) warnings.push("The score is long, so only the first 120 measures were charted.");
  if (noteCount === 0) throw new Error("No playable notes were found in the score.");

  const firstMeasure = measures[0];
  const finalKey = firstMeasure ? firstMeasure.keyFifths : keyFifths;
  const finalTime = firstMeasure ? { beats: firstMeasure.beats, beatType: firstMeasure.beatType } : { beats, beatType };

  return {
    title: titleOf(root),
    composer: creatorName(root.identification as AnyRecord | undefined),
    keyFifths: finalKey,
    time: finalTime,
    staves: Math.max(1, staves),
    divisions,
    measures,
    noteCount,
    source: { kind: sourceKind, name: fileName },
    warnings,
  };
}
