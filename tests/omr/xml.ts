// MusicXML writer for the test harness. The known note sequence is turned
// into a normal MusicXML score so a real engraver (Verovio) can typeset it.
import type { ScoreSpec, EventSpec, PitchSpec } from "./harness";
import { durationQuarters } from "./harness";

const DIVISIONS = 48; // 2, 3, 4, 6 and 8 all divide a bar cleanly (triplets too)

const TYPE: Record<string, string> = {
  w: "whole",
  h: "half",
  q: "quarter",
  "8": "eighth",
  "16": "16th",
  "32": "32nd",
};

const SHARP_ORDER = ["F", "C", "G", "D", "A", "E", "B"];
const FLAT_ORDER = ["B", "E", "A", "D", "G", "C", "F"];

function impliedByKey(step: string, alter: number, fifths: number): boolean {
  if (!alter) return false;
  if (alter > 0 && fifths > 0) return SHARP_ORDER.slice(0, fifths).includes(step);
  if (alter < 0 && fifths < 0) return FLAT_ORDER.slice(0, -fifths).includes(step);
  return false;
}

function accidentalName(alter: number, natural: boolean, implied: boolean): string | null {
  if (natural) return "natural";
  if (implied) return null;
  if (alter === 1) return "sharp";
  if (alter === -1) return "flat";
  if (alter === 2) return "double-sharp";
  if (alter === -2) return "flat-flat";
  return null;
}

function noteXml(
  pitch: PitchSpec,
  event: EventSpec,
  staff: number,
  voice: number,
  fifths: number,
  chord: boolean,
  beams: Array<{ number: number; type: string }>,
): string {
  const quarters = durationQuarters(event);
  const duration = Math.round(quarters * DIVISIONS);
  const type = TYPE[event.duration] ?? "quarter";
  const lines: string[] = ["<note>"];
  if (chord) lines.push("<chord/>");
  lines.push(`<pitch><step>${pitch.step}</step><alter>${pitch.alter ?? 0}</alter><octave>${pitch.octave}</octave></pitch>`);
  lines.push(`<duration>${duration}</duration>`);
  if (event.dots) lines.push("<dot/>");
  if (event.tie) lines.push(`<tie type="${event.tie === "continue" ? "stop" : event.tie}"/>`);
  const accidental = accidentalName(pitch.alter ?? 0, Boolean(pitch.natural), impliedByKey(pitch.step, pitch.alter ?? 0, fifths));
  if (accidental) lines.push(`<accidental>${accidental}</accidental>`);
  lines.push(`<voice>${voice}</voice>`);
  lines.push(`<type>${type}</type>`);
  if (event.tuplet) {
    lines.push(`<time-modification><actual-notes>${event.tuplet.actual}</actual-notes><normal-notes>${event.tuplet.normal}</normal-notes></time-modification>`);
  }
  for (const beam of beams) lines.push(`<beam number="${beam.number}">${beam.type}</beam>`);
  lines.push(`<staff>${staff}</staff>`);
  const notations: string[] = [];
  if (event.tie) notations.push(`<tied type="${event.tie === "continue" ? "stop" : event.tie}"/>`);
  if (event.tuplet?.start) notations.push(`<tuplet type="start" bracket="yes"/>`);
  if (event.tuplet?.stop) notations.push(`<tuplet type="stop"/>`);
  if (notations.length) lines.push(`<notations>${notations.join("")}</notations>`);
  lines.push("</note>");
  return lines.join("");
}

/** Beams for one voice: runs of short notes inside a beat share one or two
 *  beam lines, the way real sheet music prints them. */
function beamTags(events: EventSpec[], beatUnit: number): Array<Array<{ number: number; type: string }>> {
  const tags: Array<Array<{ number: number; type: string }>> = events.map(() => []);
  let onset = 0;
  const info = events.map((event) => {
    const entry = { onset, duration: durationQuarters(event), beamable: !event.rest && durationQuarters(event) < 1 };
    onset += entry.duration;
    return entry;
  });

  let index = 0;
  while (index < info.length) {
    if (!info[index].beamable) {
      index += 1;
      continue;
    }
    const beat = Math.floor(info[index].onset / beatUnit + 1e-6);
    const group = [index];
    let cursor = info[index].onset + info[index].duration;
    let next = index + 1;
    while (
      next < info.length &&
      info[next].beamable &&
      Math.abs(info[next].onset - cursor) < 0.001 &&
      Math.floor(info[next].onset / beatUnit + 1e-6) === beat
    ) {
      group.push(next);
      cursor += info[next].duration;
      next += 1;
    }
    if (group.length >= 2) {
      const short = group.filter((item) => info[item].duration <= 0.25 + 1e-6);
      group.forEach((item, position) => {
        const type = position === 0 ? "begin" : position === group.length - 1 ? "end" : "continue";
        tags[item].push({ number: 1, type });
      });
      if (short.length >= 2) {
        short.forEach((item, position) => {
          const type = position === 0 ? "begin" : position === short.length - 1 ? "end" : "continue";
          tags[item].push({ number: 2, type });
        });
      } else if (short.length === 1) {
        // A lone 16th among 8ths gets a short second beam.
        tags[short[0]].push({ number: 2, type: "begin" });
      }
    }
    index = next;
  }
  return tags;
}

function restXml(event: EventSpec, staff: number, voice: number): string {
  const quarters = durationQuarters(event);
  const duration = Math.round(quarters * DIVISIONS);
  const type = TYPE[event.duration] ?? "quarter";
  const dots = event.dots ? "<dot/>" : "";
  return `<note><rest/>${dots}<duration>${duration}</duration><voice>${voice}</voice><type>${type}</type><staff>${staff}</staff></note>`;
}

function voiceXml(
  events: EventSpec[],
  staff: number,
  voice: number,
  fifths: number,
  beatUnit: number,
): { body: string; duration: number } {
  const beams = beamTags(events, beatUnit);
  const body: string[] = [];
  let used = 0;
  events.forEach((event, eventIndex) => {
    if (event.rest || !event.notes?.length) {
      body.push(restXml(event, staff, voice));
    } else {
      event.notes.forEach((pitch, noteIndex) => {
        body.push(noteXml(pitch, event, staff, voice, fifths, noteIndex > 0, noteIndex === 0 ? beams[eventIndex] : []));
      });
    }
    used += Math.round(durationQuarters(event) * DIVISIONS);
  });
  return { body: body.join(""), duration: used };
}

export function specToMusicXml(spec: ScoreSpec): string {
  let time: [number, number] = [4, 4];
  let fifths = 0;
  let activeTreble = "treble";
  let activeBass = "bass";
  const measureLength = () => Math.round(((time[0] * 4) / time[1]) * DIVISIONS);
  const grand = spec.measures.some((measure) => Boolean(measure.clefs?.bass));

  const measures = spec.measures.map((measure, index) => {
    if (measure.time) time = measure.time;
    if (measure.keyFifths !== undefined) fifths = measure.keyFifths;
    const treble = measure.clefs?.treble ?? activeTreble;
    const bass = measure.clefs?.bass ?? activeBass;
    activeTreble = treble;
    activeBass = bass;

    const attributes: string[] = [`<divisions>${DIVISIONS}</divisions>`];
    if (measure.keyFifths !== undefined || index === 0) {
      attributes.push(`<key><fifths>${fifths}</fifths></key>`);
    }
    if (measure.time || index === 0) {
      attributes.push(`<time><beats>${time[0]}</beats><beat-type>${time[1]}</beat-type></time>`);
    }
    if (grand || index === 0) {
      attributes.push(grand ? "<staves>2</staves>" : "<staves>1</staves>");
      const clefSign = (clef: string) => (clef === "bass" ? ["F", 4] : clef === "alto" ? ["C", 3] : ["G", 2]);
      const [tSign, tLine] = clefSign(treble);
      attributes.push(`<clef number="1"><sign>${tSign}</sign><line>${tLine}</line></clef>`);
      if (grand) {
        const [bSign, bLine] = clefSign(bass);
        attributes.push(`<clef number="2"><sign>${bSign}</sign><line>${bLine}</line></clef>`);
      }
    }

    const body: string[] = [];
    const beatUnit = time[1] === 8 && time[0] % 3 === 0 ? 1.5 : 4 / time[1];
    const staffs = grand ? [1, 2] : [1];
    let firstVoice = true;
    for (const staff of staffs) {
      const voices = [...new Set(measure.events.filter((event) => (event.staff ?? 1) === staff).map((event) => event.voice ?? 1))].sort();
      for (const voice of voices) {
        const events = measure.events.filter((event) => (event.staff ?? 1) === staff && (event.voice ?? 1) === voice);
        if (!events.length) continue;
        if (!firstVoice) body.push(`<backup><duration>${measureLength()}</duration></backup>`);
        body.push(voiceXml(events, staff, voice, fifths, beatUnit).body);
        firstVoice = false;
      }
    }

    return `<measure number="${index + 1}"><attributes>${attributes.join("")}</attributes>${body.join("")}</measure>`;
  });

  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE score-partwise PUBLIC "-//Recordare//DTD MusicXML 4.0 Partwise//EN" "http://www.musicxml.org/dtds/partwise.dtd">
<score-partwise version="4.0">
  <work><work-title>${spec.name}</work-title></work>
  <part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list>
  <part id="P1">${measures.join("")}</part>
</score-partwise>`;
}
