import type { NoteName, ScaleType, GridDivision } from '../types/studio';

export const NOTE_NAMES: NoteName[] = [
  'C',
  'C#',
  'D',
  'D#',
  'E',
  'F',
  'F#',
  'G',
  'G#',
  'A',
  'A#',
  'B',
];

export const TRACK_COLORS: string[] = [
  '#F12C18', // Rojo Onda
  '#3B82F6', // Azul eléctrico
  '#10B981', // Esmeralda
  '#F59E0B', // Ámbar
  '#06B6D4', // Cian
  '#EC4899', // Magenta
  '#84CC16', // Lima
  '#F97316', // Naranja
  '#14B8A6', // Teal
  '#EAB308', // Oro
];

export const SCALE_INTERVALS: Record<ScaleType, number[]> = {
  chromatic: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
  major: [0, 2, 4, 5, 7, 9, 11],
  minor: [0, 2, 3, 5, 7, 8, 10],
};

export const SCALE_LABELS: Record<ScaleType, string> = {
  chromatic: 'Cromática',
  major: 'Mayor',
  minor: 'Menor',
};

export const DELAY_SUBDIVISIONS = [
  { label: '1/16', beats: 0.25 },
  { label: '1/8', beats: 0.5 },
  { label: '1/8D', beats: 0.75 },
  { label: '1/4', beats: 1 },
  { label: '1/4D', beats: 1.5 },
  { label: '1/2', beats: 2 },
  { label: 'Libre', beats: 0 },
] as const;

export const GRID_DIVISIONS: { value: GridDivision; label: string }[] = [
  { value: 4, label: 'Compás' },
  { value: 1, label: '1/4' },
  { value: 0.5, label: '1/8' },
  { value: 0.25, label: '1/16' },
  { value: 0.125, label: '1/32' },
  { value: 0.0625, label: '1/64' },
];

export function uid(prefix = 'id'): string {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}-${Math.random().toString(36).slice(2, 10)}`;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function beatsToSeconds(beats: number, bpm: number): number {
  return (beats * 60) / Math.max(20, bpm);
}

export function secondsToBeats(seconds: number, bpm: number): number {
  return (seconds * Math.max(20, bpm)) / 60;
}

export function formatTimecode(seconds: number): string {
  const neg = seconds < -0.04;
  const safe = Math.abs(seconds);
  const mins = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  const tenths = Math.floor((safe - Math.floor(safe)) * 10);
  return `${neg ? '-' : ''}${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
}

export function formatBarBeat(beats: number, timeSignature: [number, number]): string {
  if (beats < -0.001) return 'PRE';
  const safe = Math.max(0, beats);
  const beatsPerBar = timeSignature[0] * (4 / timeSignature[1]);
  const bar = Math.floor(safe / beatsPerBar) + 1;
  const beatInBar = safe - (bar - 1) * beatsPerBar;
  const beat = Math.floor(beatInBar) + 1;
  const sub = Math.floor((beatInBar - Math.floor(beatInBar)) * 4) + 1;
  return `${bar}.${beat}.${sub}`;
}

export function getBeatsPerBar(timeSignature: [number, number]): number {
  return timeSignature[0] * (4 / timeSignature[1]);
}

export function midiToFreq(midi: number, a4Hz = 440): number {
  return a4Hz * Math.pow(2, (midi - 69) / 12);
}

export function freqToMidi(freq: number, a4Hz = 440): number {
  if (freq <= 0) return 0;
  return 69 + 12 * Math.log2(freq / a4Hz);
}

export function midiToNoteName(midi: number): string {
  const rounded = Math.round(midi);
  const name = NOTE_NAMES[((rounded % 12) + 12) % 12];
  const octave = Math.floor(rounded / 12) - 1;
  return `${name}${octave}`;
}

export function noteNameToIndex(name: NoteName): number {
  return NOTE_NAMES.indexOf(name);
}

export function scaleTypeToIndex(scale: ScaleType): number {
  return scale === 'chromatic' ? 0 : scale === 'major' ? 1 : 2;
}

export function isMidiInScale(midi: number, key: NoteName, scale: ScaleType): boolean {
  if (scale === 'chromatic') return true;
  const root = noteNameToIndex(key);
  const pc = ((Math.round(midi) - root) % 12 + 12) % 12;
  return SCALE_INTERVALS[scale].includes(pc);
}

export function snapMidiToScale(midi: number, key: NoteName, scale: ScaleType): number {
  if (scale === 'chromatic') return Math.round(midi);
  const root = noteNameToIndex(key);
  const intervals = SCALE_INTERVALS[scale];
  const baseOctave = Math.floor((midi - root) / 12);
  let best = Math.round(midi);
  let bestDist = Infinity;
  for (let oct = baseOctave - 1; oct <= baseOctave + 1; oct++) {
    for (const iv of intervals) {
      const candidate = root + oct * 12 + iv;
      const dist = Math.abs(candidate - midi);
      if (dist < bestDist) {
        bestDist = dist;
        best = candidate;
      }
    }
  }
  return best;
}

export function snapBeat(beat: number, division: GridDivision, enabled: boolean): number {
  if (!enabled) return Math.max(0, Math.round(beat * 1000) / 1000);
  return Math.max(0, Math.round(beat / division) * division);
}

export function dbToGain(db: number): number {
  if (db <= -60) return 0;
  return Math.pow(10, db / 20);
}

export function gainToDb(gain: number): number {
  if (gain <= 0.0001) return -60;
  return Math.max(-60, 20 * Math.log10(gain));
}

export function formatDb(gain: number): string {
  const db = gainToDb(gain);
  if (db <= -59.5) return '-∞ dB';
  return `${db >= 0 ? '+' : ''}${db.toFixed(1)} dB`;
}

export function delaySubdivisionToSec(subLabel: string, freeMs: number, bpm: number): number {
  const found = DELAY_SUBDIVISIONS.find((d) => d.label === subLabel);
  if (!found || found.beats === 0) {
    return clamp(freeMs / 1000, 0.01, 2.5);
  }
  return clamp(beatsToSeconds(found.beats, bpm), 0.01, 2.5);
}

export function evaluateAutomationAtBeat(
  points: { beat: number; value: number }[],
  beat: number,
  fallback: number
): number {
  if (!points || points.length === 0) return fallback;
  const sorted = [...points].sort((a, b) => a.beat - b.beat);
  if (beat <= sorted[0].beat) return sorted[0].value;
  const last = sorted[sorted.length - 1];
  if (beat >= last.beat) return last.value;
  for (let i = 0; i < sorted.length - 1; i++) {
    const a = sorted[i];
    const b = sorted[i + 1];
    if (beat >= a.beat && beat <= b.beat) {
      const span = b.beat - a.beat;
      if (span <= 0.00001) return b.value;
      const t = (beat - a.beat) / span;
      return a.value + (b.value - a.value) * t;
    }
  }
  return fallback;
}
