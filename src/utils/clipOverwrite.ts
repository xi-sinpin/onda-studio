import type { Clip } from '../types/studio';
import { beatsToSeconds, uid } from './music';

const EPS = 0.001;
const MIN_REMAIN_BEATS = 0.06;

function trimMidiRight(notes: Clip['notes'], maxDurBeats: number): Clip['notes'] {
  if (!notes) return undefined;
  return notes
    .filter((n) => n.startBeat < maxDurBeats - EPS)
    .map((n) => ({
      ...n,
      durationBeats: Math.max(0.0625, Math.min(n.durationBeats, maxDurBeats - n.startBeat)),
    }));
}

function trimMidiLeft(notes: Clip['notes'], cutBeats: number, newDurBeats: number): Clip['notes'] {
  if (!notes) return undefined;
  return notes
    .filter((n) => n.startBeat + n.durationBeats > cutBeats + EPS)
    .map((n) => {
      const start = Math.max(0, n.startBeat - cutBeats);
      const end = Math.min(newDurBeats, n.startBeat + n.durationBeats - cutBeats);
      return {
        ...n,
        id: uid('n'),
        startBeat: start,
        durationBeats: Math.max(0.0625, end - start),
      };
    });
}

function advanceAudioOffset(clip: Clip, cutBeats: number, bpm: number): number {
  if (clip.type !== 'audio') return clip.offsetSec;
  const effectiveCut = clip.loopLengthBeats > 0 ? cutBeats % clip.loopLengthBeats : cutBeats;
  return clip.offsetSec + beatsToSeconds(effectiveCut, bpm);
}

/**
 * Overwrites / erases any existing clip regions on the same track that overlap
 * the time ranges of `newClips`, supporting full removal, right trim, left trim
 * (with audio offsetSec advance), and middle punch-in split.
 */
export function applyClipOverwrite(
  existingClips: Clip[],
  newClips: Clip[],
  bpm: number
): Clip[] {
  let result = [...existingClips];

  for (const rec of newClips) {
    const recStart = rec.startBeat;
    const recEnd = rec.startBeat + rec.durationBeats;
    const next: Clip[] = [];

    for (const c of result) {
      if (c.trackId !== rec.trackId) {
        next.push(c);
        continue;
      }
      const cStart = c.startBeat;
      const cEnd = c.startBeat + c.durationBeats;

      // No overlap
      if (cEnd <= recStart + EPS || cStart >= recEnd - EPS) {
        next.push(c);
        continue;
      }

      // Fully covered -> erase existing clip completely
      if (cStart >= recStart - EPS && cEnd <= recEnd + EPS) {
        continue;
      }

      // Middle punch-in -> split existing clip into left + right fragments
      if (cStart < recStart && cEnd > recEnd) {
        const leftDur = recStart - cStart;
        const rightCut = recEnd - cStart;
        const rightDur = cEnd - recEnd;

        if (leftDur >= MIN_REMAIN_BEATS) {
          next.push({
            ...c,
            durationBeats: leftDur,
            fadeOutSec: Math.min(c.fadeOutSec, beatsToSeconds(leftDur, bpm) * 0.4),
            notes: trimMidiRight(c.notes, leftDur),
          });
        }
        if (rightDur >= MIN_REMAIN_BEATS) {
          next.push({
            ...c,
            id: uid('clip'),
            startBeat: recEnd,
            durationBeats: rightDur,
            offsetSec: advanceAudioOffset(c, rightCut, bpm),
            fadeInSec: Math.min(c.fadeInSec, beatsToSeconds(rightDur, bpm) * 0.4),
            notes: trimMidiLeft(c.notes, rightCut, rightDur),
          });
        }
        continue;
      }

      // Overlap at the end of existing clip -> trim right edge
      if (cStart < recStart && cEnd > recStart && cEnd <= recEnd + EPS) {
        const newDur = recStart - cStart;
        if (newDur >= MIN_REMAIN_BEATS) {
          next.push({
            ...c,
            durationBeats: newDur,
            fadeOutSec: Math.min(c.fadeOutSec, beatsToSeconds(newDur, bpm) * 0.4),
            notes: trimMidiRight(c.notes, newDur),
          });
        }
        continue;
      }

      // Overlap at the start of existing clip -> trim left edge
      if (cStart >= recStart - EPS && cStart < recEnd && cEnd > recEnd) {
        const cutBeats = recEnd - cStart;
        const newDur = cEnd - recEnd;
        if (newDur >= MIN_REMAIN_BEATS) {
          next.push({
            ...c,
            startBeat: recEnd,
            durationBeats: newDur,
            offsetSec: advanceAudioOffset(c, cutBeats, bpm),
            fadeInSec: Math.min(c.fadeInSec, beatsToSeconds(newDur, bpm) * 0.4),
            notes: trimMidiLeft(c.notes, cutBeats, newDur),
          });
        }
        continue;
      }
    }

    next.push(rec);
    result = next;
  }

  return result;
}
