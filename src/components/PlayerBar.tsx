import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ChartMeasure } from "../lib/fingering";
import { buildTimeline, PlaybackEngine } from "../lib/playback";
import {
  SYNTH_GROUPS,
  SYNTH_PRESETS,
  getPreset,
  readPreset,
  writePreset,
  type SynthPresetId,
} from "../lib/synth";

/** Screen pixels per second of music inside the scrollable timeline. */
const PX_PER_SECOND = 56;

function formatTime(seconds: number): string {
  const whole = Math.max(0, Math.floor(seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}

function PlayIcon() {
  return (
    <svg viewBox="0 0 24 24" className="ml-0.5 h-4 w-4" aria-hidden="true">
      <path d="M8 5.2v13.6L19 12 8 5.2Z" fill="currentColor" />
    </svg>
  );
}

function PauseIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden="true">
      <rect x="7" y="5" width="3.4" height="14" rx="1" fill="currentColor" />
      <rect x="13.6" y="5" width="3.4" height="14" rx="1" fill="currentColor" />
    </svg>
  );
}

/**
 * Memoised on purpose: the player re-renders on every animation frame while
 * playing, and re-rendering a controlled select mid-selection can throw the
 * user's pick away, which showed up as "it takes two tries to change sound".
 */
const InstrumentPicker = memo(function InstrumentPicker({
  value,
  onChange,
}: {
  value: SynthPresetId;
  onChange: (value: SynthPresetId) => void;
}) {
  return (
    <div className="relative flex-none">
      <select
        value={value}
        onChange={(event) => onChange(event.target.value as SynthPresetId)}
        aria-label="Instrument"
        title={getPreset(value).hint}
        className="h-8 w-[104px] appearance-none rounded-lg border border-line bg-paper pl-2.5 pr-6 text-[11px] font-semibold text-ink/70 transition hover:border-ink/25 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent sm:w-[116px]"
      >
        {SYNTH_GROUPS.map((group) => {
          const options = SYNTH_PRESETS.filter((option) => option.group === group.id);
          if (!options.length) return null;
          return (
            <optgroup key={group.id} label={group.label}>
              {options.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.label}
                </option>
              ))}
            </optgroup>
          );
        })}
      </select>
      <svg
        viewBox="0 0 24 24"
        aria-hidden="true"
        className="pointer-events-none absolute right-2 top-1/2 h-3 w-3 -translate-y-1/2 text-ink/40"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
      >
        <path d="m6 9 6 6 6-6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </div>
  );
});

export function PlayerBar({ charts }: { charts: ChartMeasure[] }) {
  const timeline = useMemo(() => buildTimeline(charts), [charts]);
  const total = timeline.totalSeconds;

  const [presetId, setPresetId] = useState<SynthPresetId>(() => readPreset());
  const [playing, setPlaying] = useState(false);
  const [position, setPosition] = useState(0);
  const [audioError, setAudioError] = useState<string | null>(null);

  const engineRef = useRef<PlaybackEngine | null>(null);
  const presetRef = useRef(presetId);
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef(false);
  const seekFrameRef = useRef(0);
  const pendingSeekRef = useRef<number | null>(null);

  useEffect(() => {
    const engine = new PlaybackEngine(timeline.notes, timeline.totalSeconds);
    engine.setPreset(presetRef.current);
    engineRef.current = engine;
    setPlaying(false);
    setPosition(0);
    if (scrollerRef.current) scrollerRef.current.scrollLeft = 0;
    return () => {
      engine.dispose();
      if (engineRef.current === engine) engineRef.current = null;
    };
  }, [timeline]);

  useEffect(() => {
    presetRef.current = presetId;
    engineRef.current?.setPreset(presetId);
    writePreset(presetId);
  }, [presetId]);

  const followPlayhead = useCallback(
    (seconds: number) => {
      const scroller = scrollerRef.current;
      const track = trackRef.current;
      if (!scroller || !track || draggingRef.current || total <= 0) return;
      const x = (seconds / total) * track.offsetWidth;
      const view = scroller.clientWidth;
      const left = scroller.scrollLeft;
      if (x < left + 12 || x > left + view - 56) {
        scroller.scrollLeft = Math.max(0, x - view * 0.35);
      }
    },
    [total],
  );

  useEffect(() => {
    if (!playing) return;
    let frame = 0;
    const tick = () => {
      const engine = engineRef.current;
      if (!engine) return;
      const next = engine.position;
      setPosition(next);
      followPlayhead(next);
      if (!engine.playing) {
        setPlaying(false);
        return;
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing, followPlayhead]);

  const seekTo = useCallback((seconds: number) => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.seek(seconds);
    setPosition(engine.position);
  }, []);

  const queueSeek = useCallback(
    (seconds: number) => {
      setPosition(seconds);
      pendingSeekRef.current = seconds;
      if (seekFrameRef.current) return;
      seekFrameRef.current = requestAnimationFrame(() => {
        seekFrameRef.current = 0;
        const value = pendingSeekRef.current;
        pendingSeekRef.current = null;
        if (value !== null) seekTo(value);
      });
    },
    [seekTo],
  );

  useEffect(() => {
    return () => {
      if (seekFrameRef.current) cancelAnimationFrame(seekFrameRef.current);
    };
  }, []);

  const toggle = () => {
    const engine = engineRef.current;
    if (!engine) return;
    if (engine.playing) {
      engine.pause();
      setPlaying(false);
      setPosition(engine.position);
      return;
    }
    try {
      engine.play(engine.position >= total - 0.05 ? 0 : engine.position);
      setPosition(engine.position);
      setPlaying(true);
      setAudioError(null);
    } catch (caught) {
      setAudioError(caught instanceof Error ? caught.message : "Audio could not start.");
    }
  };

  const secondsAt = (clientX: number): number => {
    const track = trackRef.current;
    if (!track) return 0;
    const rect = track.getBoundingClientRect();
    if (rect.width <= 0) return 0;
    const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
    return ratio * total;
  };

  const onPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    draggingRef.current = true;
    event.currentTarget.setPointerCapture(event.pointerId);
    queueSeek(secondsAt(event.clientX));
  };

  const onPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    queueSeek(secondsAt(event.clientX));
  };

  const endDrag = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    draggingRef.current = false;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  };

  const onKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const step = event.shiftKey ? 5 : 1;
    if (event.key === "ArrowRight") {
      event.preventDefault();
      seekTo(Math.min(total, position + step));
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      seekTo(Math.max(0, position - step));
    } else if (event.key === "Home") {
      event.preventDefault();
      seekTo(0);
    } else if (event.key === "End") {
      event.preventDefault();
      seekTo(total);
    } else {
      return;
    }
  };

  if (!timeline.bars.length) return null;

  const safeTotal = Math.max(total, 0.001);
  const pct = (seconds: number) => (seconds / safeTotal) * 100;
  const progress = pct(position);

  let measure = timeline.marks[0]?.measureNumber ?? "";
  for (const mark of timeline.marks) {
    if (mark.start > position + 0.001) break;
    measure = mark.measureNumber;
  }

  return (
    <div className="flex flex-nowrap items-center gap-2 rounded-2xl border border-line bg-surface/90 px-2 py-1.5 shadow-[0_10px_30px_-24px_rgba(40,30,15,0.6)] backdrop-blur">
      <button
        type="button"
        onClick={toggle}
        aria-label={playing ? "Pause" : "Play the finger chart"}
        title={playing ? "Pause" : "Play"}
        className="flex h-8 w-8 flex-none items-center justify-center rounded-full bg-accent text-on-accent shadow-sm transition hover:bg-accent-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      >
        {playing ? <PauseIcon /> : <PlayIcon />}
      </button>

      <div className="hidden min-w-[86px] flex-none items-baseline gap-1 text-[11px] font-medium tabular-nums text-ink/70 sm:flex">
        {audioError ? (
          <span className="text-[10px] leading-tight text-accent" title={audioError}>
            Audio unavailable
          </span>
        ) : (
          <>
            <span className="text-ink/40">m.{measure}</span>
            <span>{formatTime(position)}</span>
            <span className="text-ink/30">/ {formatTime(total)}</span>
          </>
        )}
      </div>

      <div
        ref={scrollerRef}
        className="timeline-scroll min-w-0 flex-1 overflow-x-auto overscroll-x-contain"
      >
        <div
          ref={trackRef}
          role="slider"
          tabIndex={0}
          aria-label="Playback position"
          aria-valuemin={0}
          aria-valuemax={Math.round(total)}
          aria-valuenow={Math.round(position)}
          aria-valuetext={`Measure ${measure}, ${formatTime(position)}`}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          onKeyDown={onKeyDown}
          title="Click or drag to jump"
          className="relative h-[28px] cursor-pointer touch-pan-y select-none rounded focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          style={{ width: `${Math.max(240, total * PX_PER_SECOND)}px`, minWidth: "100%" }}
        >
          {timeline.marks.map((mark, index) =>
            index % 2 === 1 ? (
              <div
                key={`shade-${mark.start}`}
                aria-hidden="true"
                className="absolute inset-y-0 bg-ink/[0.045] dark:bg-white/[0.06]"
                style={{
                  left: `${pct(mark.start)}%`,
                  width: `${pct((timeline.marks[index + 1]?.start ?? total) - mark.start)}%`,
                }}
              />
            ) : null,
          )}

          {timeline.marks.map((mark) => (
            <div
              key={`tick-${mark.start}`}
              aria-hidden="true"
              className="absolute inset-y-0 w-px bg-ink/10 dark:bg-white/10"
              style={{ left: `${pct(mark.start)}%` }}
            />
          ))}

          <div
            aria-hidden="true"
            className="absolute inset-y-0 left-0 bg-accent/[0.07] dark:bg-accent/15"
            style={{ width: `${progress}%` }}
          />

          {timeline.bars.map((bar, index) => (
            <div
              key={`${bar.hand}-${bar.start}-${index}`}
              aria-hidden="true"
              className="absolute h-[9px] rounded-[2px]"
              style={{
                left: `${pct(bar.start)}%`,
                width: `${Math.max(pct(bar.duration), 0.35)}%`,
                minWidth: 3,
                top: bar.hand === "right" ? 3 : 15,
                background: bar.hand === "right" ? "var(--hand-right)" : "var(--hand-left)",
                opacity: 0.82,
              }}
            />
          ))}

          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 z-10 w-px -translate-x-1/2 bg-accent"
            style={{ left: `${progress}%` }}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-0 z-10 h-1.5 w-1.5 -translate-x-1/2 rounded-full bg-accent"
            style={{ left: `${progress}%` }}
          />
        </div>
      </div>

      <InstrumentPicker value={presetId} onChange={setPresetId} />
    </div>
  );
}
