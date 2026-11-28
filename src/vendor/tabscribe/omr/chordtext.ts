/**
 * Chord-symbol OCR is intentionally disabled in this build.
 *
 * TabScribe's OMR can read printed chord names above the staff with tesseract.js.
 * This app only needs the notes, so this stand-in keeps the pipeline's interfaces
 * without loading an OCR engine.
 */
import type { Binary, Staff } from './types';
import type { TempoMark } from './tempo';

export interface ChordLabel {
  measureIndex?: number;
  x: number;
  left?: number;
  text: string;
  chord: { root: string; quality: string; bass?: string };
  confidence: number;
  repaired?: boolean;
  ocrConf?: number;
}

export interface GreyPlane {
  data: Uint8Array;
  width: number;
  height: number;
}

export interface ChordTextResult {
  chords: ChordLabel[];
  excluded: unknown[];
  raw: unknown[];
  tempos: TempoMark[];
}

export interface FindOptions {
  limitTop?: number;
  minX?: number;
  grey?: GreyPlane;
  bandUp?: number;
  keepEquals?: boolean;
}

export function chordOcrUnavailable(): boolean {
  return false;
}

export function resetChordOcrState(): void {
  /* no OCR state */
}

export async function disposeChordOcr(): Promise<void> {
  /* no OCR worker */
}

export function configureChordOcr(_config: unknown): void {
  /* no OCR engine */
}

export async function readChordText(
  _binary: Binary,
  _staff: Staff,
  _options: FindOptions & { minConfidence?: number; tempoBand?: boolean } = {},
): Promise<ChordTextResult> {
  return { chords: [], excluded: [], raw: [], tempos: [] };
}

export async function detectChordLabels(..._args: unknown[]): Promise<ChordLabel[][]> {
  return [];
}
