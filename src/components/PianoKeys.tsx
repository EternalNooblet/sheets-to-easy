import type { ChartNote, Hand } from "../lib/fingering";

const WHITE_SEMITONES: Array<{ letter: string; semitone: number }> = [
  { letter: "C", semitone: 0 },
  { letter: "D", semitone: 2 },
  { letter: "E", semitone: 4 },
  { letter: "F", semitone: 5 },
  { letter: "G", semitone: 7 },
  { letter: "A", semitone: 9 },
  { letter: "B", semitone: 11 },
];

const BLACK_AFTER: Array<{ after: number; semitone: number }> = [
  { after: 0, semitone: 1 },
  { after: 1, semitone: 3 },
  { after: 3, semitone: 6 },
  { after: 4, semitone: 8 },
  { after: 5, semitone: 10 },
];

type Key = {
  midi: number;
  letter: string;
  octave: number;
  black: boolean;
  x: number;
  width: number;
  index: number;
};

function buildKeys(minMidi: number, maxMidi: number, width: number, compact = false) {
  const startOctave = Math.max(0, Math.min(7, Math.floor(minMidi / 12) - 1));
  const endOctave = compact
    ? Math.min(8, Math.max(Math.floor(maxMidi / 12) - 1, startOctave))
    : Math.min(8, Math.max(Math.floor(maxMidi / 12), startOctave + 1));
  const octaves = compact ? Math.max(1, endOctave - startOctave + 1) : Math.max(2, endOctave - startOctave + 1);
  const whiteCount = octaves * 7;
  const whiteWidth = width / whiteCount;
  const keys: Key[] = [];
  let index = 0;
  for (let octave = startOctave; octave <= endOctave; octave += 1) {
    for (const white of WHITE_SEMITONES) {
      const midi = 12 * (octave + 1) + white.semitone;
      keys.push({
        midi,
        letter: white.letter,
        octave,
        black: false,
        x: index * whiteWidth,
        width: whiteWidth,
        index,
      });
      index += 1;
    }
  }
  const blackKeys: Key[] = [];
  let whiteIndex = 0;
  for (let octave = startOctave; octave <= endOctave; octave += 1) {
    for (const white of WHITE_SEMITONES) {
      const black = BLACK_AFTER.find((item) => item.after === WHITE_SEMITONES.indexOf(white));
      if (black) {
        const midi = 12 * (octave + 1) + black.semitone;
        blackKeys.push({
          midi,
          letter: "",
          octave,
          black: true,
          x: (whiteIndex + 1) * whiteWidth - (whiteWidth * 0.31),
          width: whiteWidth * 0.62,
          index: whiteIndex,
        });
      }
      whiteIndex += 1;
    }
  }
  return { keys, blackKeys, startOctave, endOctave, whiteWidth };
}

export function PianoKeys({
  notes,
  hand,
  width = 300,
  height = 108,
  compact = false,
}: {
  notes: ChartNote[];
  hand: Hand;
  width?: number;
  height?: number;
  /** Trim the keyboard to the octaves the chord actually uses. */
  compact?: boolean;
}) {
  if (!notes.length) return null;
  const minMidi = Math.min(...notes.map((note) => note.pitch.midi));
  const maxMidi = Math.max(...notes.map((note) => note.pitch.midi));
  const { keys, blackKeys, whiteWidth } = buildKeys(minMidi, maxMidi, width, compact);
  const blackHeight = height * 0.6;
  const byMidi = new Map<number, ChartNote>();
  for (const note of notes) byMidi.set(note.pitch.midi, note);
  const accent = hand === "right" ? "var(--hand-right)" : "var(--hand-left)";
  const soft = hand === "right" ? "var(--hand-right-bg)" : "var(--hand-left-bg)";
  const onAccent = hand === "right" ? "var(--hand-right-on)" : "var(--hand-left-on)";

  return (
    <svg
      viewBox={`0 0 ${width} ${height + 16}`}
      width={width}
      height={height + 16}
      role="img"
      aria-label={`Piano keys for the ${hand} hand`}
      style={{ display: "block", maxWidth: "100%", height: "auto" }}
    >
      {keys.map((key) =>
        byMidi.has(key.midi) ? (
          <g key={key.midi}>
            <rect
              x={key.x + 0.6}
              y={0.6}
              width={key.width - 1.2}
              height={height - 0.6}
              rx={2}
              fill={soft}
              stroke={accent}
              strokeWidth={1.8}
            />
          </g>
        ) : (
          <rect
            key={key.midi}
            x={key.x + 0.5}
            y={0.5}
            width={key.width - 1}
            height={height - 0.5}
            rx={2}
            fill="var(--key-white)"
            stroke="var(--key-line)"
            strokeWidth={1.1}
          />
        ),
      )}
      {blackKeys.map((key) => {
        const hit = byMidi.get(key.midi);
        return (
          <rect
            key={key.midi}
            x={key.x}
            y={0}
            width={key.width}
            height={blackHeight}
            rx={2}
            fill={hit ? accent : "var(--key-black)"}
            stroke={hit ? accent : "var(--key-black)"}
            strokeWidth={hit ? 1.2 : 0.8}
          />
        );
      })}
      {keys.map((key) => {
        const hit = byMidi.get(key.midi);
        if (!hit) {
          if (key.letter === "C") {
            return (
              <text
                key={`label-${key.midi}`}
                x={key.x + key.width / 2}
                y={height + 11}
                textAnchor="middle"
                fontSize={Math.max(6.5, Math.min(8.5, whiteWidth * 0.46))}
                fill="var(--key-label)"
                fontFamily="ui-sans-serif, system-ui, sans-serif"
              >
                C{key.octave}
              </text>
            );
          }
          return null;
        }
        const r = Math.min(10, key.width * 0.34);
        return (
          <g key={`finger-${key.midi}`}>
            <circle cx={key.x + key.width / 2} cy={height - r - 3} r={r} fill={accent} />
            <text
              x={key.x + key.width / 2}
              y={height - r + 0.5}
              textAnchor="middle"
              fontSize={r * 1.35}
              fontWeight={700}
              fill={onAccent}
              fontFamily="ui-sans-serif, system-ui, sans-serif"
            >
              {hit.finger}
            </text>
          </g>
        );
      })}
      {blackKeys.map((key) => {
        const hit = byMidi.get(key.midi);
        if (!hit) return null;
        const r = Math.min(9, key.width * 0.36);
        return (
          <g key={`black-finger-${key.midi}`}>
            <circle cx={key.x + key.width / 2} cy={blackHeight - r - 2} r={r} fill="var(--key-white)" />
            <text
              x={key.x + key.width / 2}
              y={blackHeight - r + 1}
              textAnchor="middle"
              fontSize={r * 1.35}
              fontWeight={700}
              fill={accent}
              fontFamily="ui-sans-serif, system-ui, sans-serif"
            >
              {hit.finger}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
