import type { ChartEvent } from "../lib/fingering";
import { durationName, shortHandLabel } from "../lib/score";
import { PianoKeys } from "./PianoKeys";

const SIZE = {
  web: { width: 300, height: 106, card: "" },
  export: { width: 236, height: 88, card: "" },
  dense: { width: 196, height: 78, card: "" },
  mini: { width: 140, height: 52, card: "" },
} as const;

export type ChartSize = keyof typeof SIZE;

function beatText(onset: number): string {
  const beat = onset + 1;
  const rounded = Math.round(beat * 100) / 100;
  return `Beat ${Number.isInteger(rounded) ? rounded : rounded.toFixed(1)}`;
}

export function ChartCard({ event, size = "web" }: { event: ChartEvent; size?: ChartSize }) {
  const dims = SIZE[size];
  const tiny = size === "dense" || size === "mini";
  const micro = size === "mini";
  const right = event.hand === "right";
  const accent = right ? "var(--hand-right)" : "var(--hand-left)";
  const soft = right ? "var(--hand-right-bg)" : "var(--hand-left-bg)";
  const border = right ? "var(--hand-right-border)" : "var(--hand-left-border)";
  const onAccent = right ? "var(--hand-right-on)" : "var(--hand-left-on)";
  const muted = "var(--chart-muted)";
  const isChord = event.notes.length > 1;
  const noteNames = event.notes.map((note) => note.pitch.name);
  const fingers = event.notes.map((note) => note.finger);

  return (
    <article
      className="flex flex-col overflow-hidden rounded-xl"
      style={{
        background: soft,
        border: `1px solid ${border}`,
        minWidth: 0,
      }}
    >
      <div className="flex items-start justify-between gap-2" style={{ padding: tiny ? "7px 8px 0" : "10px 12px 0" }}>
        <div className="flex items-center gap-1.5">
          <span
            className="rounded-full font-semibold uppercase"
            style={{
              background: accent,
              color: onAccent,
              fontSize: tiny ? 8 : 9,
              letterSpacing: "0.04em",
              padding: tiny ? "2px 6px" : "3px 8px",
              whiteSpace: "nowrap",
            }}
          >
            {shortHandLabel(event.hand)}
          </span>
          <span style={{ color: muted, fontSize: tiny ? 8 : 10, whiteSpace: "nowrap" }}>
            {beatText(event.onset)} · M.{event.measureNumber}
          </span>
        </div>
        {!isChord ? (
          <span
            className="flex items-center justify-center rounded-full font-bold"
            style={{
              background: accent,
              color: onAccent,
              width: tiny ? 22 : 28,
              height: tiny ? 22 : 28,
              fontSize: tiny ? 13 : 16,
              flex: "none",
            }}
            title={`Finger ${fingers[0]}`}
          >
            {fingers[0]}
          </span>
        ) : (
          <span
            className="rounded-full font-semibold"
            style={{
              background: accent,
              color: onAccent,
              fontSize: tiny ? 8 : 9,
              padding: tiny ? "2px 6px" : "3px 8px",
              whiteSpace: "nowrap",
            }}
          >
            {event.notes.length} keys
          </span>
        )}
      </div>

      <div style={{ padding: tiny ? "2px 10px 0" : "3px 12px 0" }}>
        <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
          {event.notes.map((note, index) => (
            <span
              key={`${note.pitch.midi}-${index}`}
              className="font-semibold"
              style={{ fontSize: isChord ? (micro ? 11 : tiny ? 13 : 17) : micro ? 15 : tiny ? 20 : 26, lineHeight: 1.1 }}
            >
              {note.pitch.name}
              {isChord ? (
                <span style={{ color: accent, fontSize: tiny ? 8 : 10, marginLeft: 2 }}>{note.finger}</span>
              ) : null}
            </span>
          ))}
        </div>
      </div>

      <div className="mt-auto flex justify-center" style={{ padding: "2px 6px 0" }}>
        <PianoKeys notes={event.notes} hand={event.hand} width={dims.width} height={dims.height} />
      </div>

      <div
        className="flex items-center justify-between"
        style={{
          padding: tiny ? "2px 8px 5px" : "3px 12px 7px",
          fontSize: tiny ? 8 : 10,
          color: muted,
        }}
      >
        <span>{durationName(event.duration)}</span>
        <span style={{ color: accent, fontWeight: 600 }}>
          {event.notes.length > 1 ? noteNames.join(" · ") : `finger ${fingers[0]}`}
        </span>
      </div>
    </article>
  );
}
