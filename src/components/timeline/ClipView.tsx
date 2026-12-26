import React, { useEffect, useRef } from 'react';
import { Repeat2 } from 'lucide-react';
import type { Clip, Track } from '../../types/studio';
import { useStudioStore } from '../../store/useStudioStore';
import { audioBufferRegistry } from '../../audio/AudioBufferRegistry';
import { formatMusicalKeyShort } from '../../audio/analysis/BeatAnalyzer';
import { beatsToSeconds, clamp, dbToGain, secondsToBeats, snapBeat } from '../../utils/music';

interface ClipViewProps {
  clip: Clip;
  track: Track;
  zoomX: number;
  trackHeight: number;
  selected: boolean;
}

export const ClipView: React.FC<ClipViewProps> = ({
  clip,
  track,
  zoomX,
  trackHeight,
  selected,
}) => {
  const bpm = useStudioStore((s) => s.project.bpm);
  const snapEnabled = useStudioStore((s) => s.snapEnabled);
  const gridDivision = useStudioStore((s) => s.gridDivision);
  const toolMode = useStudioStore((s) => s.toolMode);
  const setSelectedClip = useStudioStore((s) => s.setSelectedClip);
  const setSelectedTrack = useStudioStore((s) => s.setSelectedTrack);
  const updateClip = useStudioStore((s) => s.updateClip);
  const sliceClipAtBeat = useStudioStore((s) => s.sliceClipAtBeat);
  const pushHistory = useStudioStore((s) => s.pushHistory);
  const setActiveDockTab = useStudioStore((s) => s.setActiveDockTab);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const width = Math.max(10, Math.round(clip.durationBeats * zoomX));
  const clipHeight = Math.max(36, trackHeight - 8);
  const waveHeight = clipHeight - 19;

  // Render real waveform (audio), mini-notes (MIDI), or drum pattern hits
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, width, waveHeight);

    if (clip.type === 'audio' && clip.audioBufferId) {
      const buf = audioBufferRegistry.get(clip.audioBufferId);
      const peaks = audioBufferRegistry.getPeaks(clip.audioBufferId, 512);
      if (!buf || !peaks) return;

      const midY = waveHeight / 2;
      const gainMul = dbToGain(clip.gainDb);
      const totalDurSec = buf.duration;
      const cycleBeats = clip.loopLengthBeats > 0 ? clip.loopLengthBeats : clip.durationBeats;

      // Subtle zero-crossing baseline
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      ctx.fillRect(0, Math.round(midY), width, 1);

      for (let x = 0; x < width; x++) {
        const localBeat = (x / zoomX) % Math.max(0.25, cycleBeats);
        const sec = clip.offsetSec + beatsToSeconds(localBeat, bpm);
        const norm = sec / totalDurSec;
        if (norm < 0 || norm > 1) continue;
        const idxRaw = clip.reversed ? 1 - norm : norm;
        const idx = Math.min(peaks.buckets - 1, Math.max(0, Math.floor(idxRaw * peaks.buckets)));
        const lo = clamp(peaks.min[idx] * gainMul, -1, 1);
        const hi = clamp(peaks.max[idx] * gainMul, -1, 1);
        const yTop = midY - hi * (midY - 2);
        const yBot = midY - lo * (midY - 2);
        const span = Math.max(1, yBot - yTop);
        // Translucent outer peak halo
        ctx.fillStyle = `${track.color}88`;
        ctx.fillRect(x, yTop, 1, span);
        // Crisp inner core
        const coreTop = midY - hi * 0.68 * (midY - 2);
        const coreBot = midY - lo * 0.68 * (midY - 2);
        ctx.fillStyle = `${track.color}F2`;
        ctx.fillRect(x, coreTop, 1, Math.max(1, coreBot - coreTop));
      }

      // Draw loop cycle dividers
      if (clip.loopLengthBeats > 0) {
        ctx.strokeStyle = 'rgba(255,255,255,0.28)';
        ctx.setLineDash([3, 3]);
        for (let b = clip.loopLengthBeats; b < clip.durationBeats; b += clip.loopLengthBeats) {
          const lx = b * zoomX;
          ctx.beginPath();
          ctx.moveTo(lx, 0);
          ctx.lineTo(lx, waveHeight);
          ctx.stroke();
        }
        ctx.setLineDash([]);
      }
    } else if (clip.type === 'midi' && clip.notes && clip.notes.length > 0) {
      let minP = 127;
      let maxP = 0;
      for (const n of clip.notes) {
        if (n.pitch < minP) minP = n.pitch;
        if (n.pitch > maxP) maxP = n.pitch;
      }
      const span = Math.max(12, maxP - minP + 4);
      const baseP = minP - 2;
      ctx.fillStyle = `${track.color}F0`;
      for (const n of clip.notes) {
        const nx = n.startBeat * zoomX;
        const nw = Math.max(3, n.durationBeats * zoomX - 1);
        const ny = waveHeight - ((n.pitch - baseP) / span) * (waveHeight - 6) - 4;
        ctx.beginPath();
        if (ctx.roundRect) {
          ctx.roundRect(nx, ny, nw, 3.8, 1.5);
          ctx.fill();
        } else {
          ctx.fillRect(nx, ny, nw, 3.8);
        }
      }
    } else if (clip.type === 'drum') {
      const patId = clip.drumPatternId || track.drumMachine.activePattern;
      const pattern = track.drumMachine.patterns[patId];
      if (!pattern) return;
      const sounds = track.drumMachine.sounds;
      const rowH = Math.max(3, (waveHeight - 4) / sounds.length);
      const cycleBeats = clip.loopLengthBeats > 0 ? clip.loopLengthBeats : 4;
      const numCycles = Math.ceil(clip.durationBeats / cycleBeats);

      ctx.fillStyle = `${track.color}F0`;
      for (let cyc = 0; cyc < numCycles; cyc++) {
        if (cyc > 0) {
          ctx.strokeStyle = 'rgba(255,255,255,0.22)';
          ctx.beginPath();
          ctx.moveTo(cyc * cycleBeats * zoomX, 0);
          ctx.lineTo(cyc * cycleBeats * zoomX, waveHeight);
          ctx.stroke();
        }
        sounds.forEach((s, rIdx) => {
          const row = pattern[s.id];
          if (!row) return;
          for (let step = 0; step < 16; step++) {
            if (!row[step]) continue;
            const b = cyc * cycleBeats + step * 0.25;
            if (b >= clip.durationBeats) break;
            const hx = b * zoomX;
            const hw = Math.max(2.5, 0.21 * zoomX);
            const hy = 2 + rIdx * rowH;
            ctx.fillRect(hx, hy, hw, Math.max(2, rowH - 1.5));
          }
        });
      }
    }
  }, [clip, track, width, waveHeight, zoomX, bpm]);

  const handleClipPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    setSelectedTrack(track.id, true);
    setSelectedClip(clip.id);

    if (toolMode === 'slice') {
      const rect = e.currentTarget.getBoundingClientRect();
      const clickBeat = clip.startBeat + (e.clientX - rect.left) / zoomX;
      sliceClipAtBeat(clip.id, snapBeat(clickBeat, gridDivision, snapEnabled));
      return;
    }

    const startX = e.clientX;
    const initStart = clip.startBeat;
    let moved = false;

    const onMove = (ev: PointerEvent) => {
      const dBeats = (ev.clientX - startX) / zoomX;
      if (Math.abs(dBeats) > 0.04 && !moved) {
        moved = true;
        pushHistory();
      }
      if (moved) {
        const nextStart = snapBeat(Math.max(0, initStart + dBeats), gridDivision, snapEnabled);
        updateClip(clip.id, { startBeat: nextStart }, false);
      }
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const handleTrim = (e: React.PointerEvent<HTMLDivElement>, edge: 'left' | 'right') => {
    e.stopPropagation();
    e.preventDefault();
    pushHistory();
    const startX = e.clientX;
    const initStart = clip.startBeat;
    const initDur = clip.durationBeats;
    const initOffset = clip.offsetSec;

    const onMove = (ev: PointerEvent) => {
      const dBeats = (ev.clientX - startX) / zoomX;
      if (edge === 'right') {
        const nextDur = Math.max(0.25, snapBeat(initDur + dBeats, gridDivision, snapEnabled));
        updateClip(clip.id, { durationBeats: nextDur }, false);
      } else {
        const nextStart = Math.min(
          initStart + initDur - 0.25,
          snapBeat(Math.max(0, initStart + dBeats), gridDivision, snapEnabled)
        );
        const delta = nextStart - initStart;
        const nextOffset =
          clip.type === 'audio' ? Math.max(0, initOffset + beatsToSeconds(delta, bpm)) : 0;
        updateClip(
          clip.id,
          { startBeat: nextStart, durationBeats: initDur - delta, offsetSec: nextOffset },
          false
        );
      }
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const handleLoopExtend = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    e.preventDefault();
    pushHistory();
    const startX = e.clientX;
    const initDur = clip.durationBeats;
    const baseLoop = clip.loopLengthBeats > 0 ? clip.loopLengthBeats : initDur;

    const onMove = (ev: PointerEvent) => {
      const dBeats = (ev.clientX - startX) / zoomX;
      const nextDur = Math.max(0.5, snapBeat(initDur + dBeats, gridDivision, snapEnabled));
      updateClip(
        clip.id,
        {
          durationBeats: nextDur,
          loopLengthBeats: nextDur > baseLoop + 0.01 ? baseLoop : 0,
        },
        false
      );
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const handleFade = (e: React.PointerEvent<HTMLDivElement>, side: 'in' | 'out') => {
    e.stopPropagation();
    e.preventDefault();
    pushHistory();
    const startX = e.clientX;
    const initFade = side === 'in' ? clip.fadeInSec : clip.fadeOutSec;
    const maxFade = beatsToSeconds(clip.durationBeats, bpm) * 0.5;

    const onMove = (ev: PointerEvent) => {
      const dBeats = (side === 'in' ? ev.clientX - startX : startX - ev.clientX) / zoomX;
      const nextSec = clamp(initFade + beatsToSeconds(dBeats, bpm), 0, maxFade);
      updateClip(clip.id, side === 'in' ? { fadeInSec: nextSec } : { fadeOutSec: nextSec }, false);
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const fadeInPx = Math.min(width * 0.45, secondsToBeats(clip.fadeInSec, bpm) * zoomX);
  const fadeOutPx = Math.min(width * 0.45, secondsToBeats(clip.fadeOutSec, bpm) * zoomX);

  return (
    <div
      onPointerDown={handleClipPointerDown}
      onClick={(e) => e.stopPropagation()}
      onDoubleClick={(e) => {
        e.stopPropagation();
        setSelectedTrack(track.id, true);
        setSelectedClip(clip.id);
        setActiveDockTab(clip.type === 'drum' ? 'instrument' : 'editor');
      }}
      style={{
        left: clip.startBeat * zoomX,
        width,
        height: clipHeight,
        top: 4,
        borderColor: selected ? 'rgba(255,255,255,0.92)' : `${track.color}88`,
        background: `linear-gradient(180deg, ${track.color}2a 0%, ${track.color}16 100%)`,
      }}
      className={`absolute rounded-lg border overflow-hidden group select-none transition-shadow ${
        toolMode === 'slice' ? 'cursor-crosshair' : 'cursor-grab active:cursor-grabbing'
      } ${
        selected
          ? 'shadow-[0_0_0_1px_rgba(255,255,255,0.45),0_6px_18px_rgba(0,0,0,0.45)] z-10'
          : 'shadow-[0_2px_8px_rgba(0,0,0,0.3)] z-[5]'
      }`}
    >
      {/* Header strip */}
      <div
        style={{
          background: `linear-gradient(180deg, ${track.color}E0 0%, ${track.color}B8 100%)`,
          boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.22)',
        }}
        className="h-[19px] px-1.5 pr-5 flex items-center justify-between gap-1.5 text-[10px] font-bold text-white leading-none"
      >
        <span className="truncate drop-shadow-[0_1px_1px_rgba(0,0,0,0.35)]">{clip.name}</span>
        <div className="flex items-center gap-1 shrink-0">
          {clip.detectedBpm && width >= 145 && (
            <span className="px-1 py-[1.5px] rounded bg-black/32 border border-white/15 font-mono text-[8.5px] font-semibold text-white/95 leading-none">
              {clip.detectedBpm}
              {clip.detectedKey &&
                clip.detectedScale &&
                (clip.detectedKeyConfidence ?? 0) >= 0.15 &&
                ` · ${formatMusicalKeyShort(clip.detectedKey, clip.detectedScale)}`}
            </span>
          )}
          {clip.gainDb !== 0 && (
            <span className="font-mono text-[8.5px] opacity-90 shrink-0">
              {clip.gainDb > 0 ? `+${clip.gainDb.toFixed(0)}` : clip.gainDb.toFixed(0)}dB
            </span>
          )}
        </div>
      </div>

      {/* Waveform / MIDI / Drum body */}
      <div className="relative" style={{ height: waveHeight }}>
        <canvas ref={canvasRef} width={width} height={waveHeight} className="block" />

        {/* Fade In / Out SVG shade overlays */}
        {fadeInPx > 2 && (
          <svg
            className="absolute left-0 top-0 pointer-events-none"
            width={fadeInPx}
            height={waveHeight}
          >
            <polygon
              points={`0,0 ${fadeInPx},0 0,${waveHeight}`}
              fill="rgba(18,18,20,0.62)"
            />
            <line
              x1={0}
              y1={waveHeight}
              x2={fadeInPx}
              y2={0}
              stroke="#FFFFFF"
              strokeWidth={1.2}
              strokeOpacity={0.8}
            />
          </svg>
        )}
        {fadeOutPx > 2 && (
          <svg
            className="absolute right-0 top-0 pointer-events-none"
            width={fadeOutPx}
            height={waveHeight}
          >
            <polygon
              points={`0,0 ${fadeOutPx},0 ${fadeOutPx},${waveHeight}`}
              fill="rgba(18,18,20,0.62)"
            />
            <line
              x1={0}
              y1={0}
              x2={fadeOutPx}
              y2={waveHeight}
              stroke="#FFFFFF"
              strokeWidth={1.2}
              strokeOpacity={0.8}
            />
          </svg>
        )}
      </div>

      {/* Fade handles */}
      {clip.type === 'audio' && (
        <>
          <div
            onPointerDown={(e) => handleFade(e, 'in')}
            style={{ left: Math.max(0, fadeInPx) }}
            title="Arrastrá para Fade In"
            className="absolute top-[18px] w-2.5 h-2.5 rounded-full bg-white border border-black opacity-0 group-hover:opacity-100 cursor-ew-resize z-20 -translate-x-1"
          />
          <div
            onPointerDown={(e) => handleFade(e, 'out')}
            style={{ right: Math.max(0, fadeOutPx) }}
            title="Arrastrá para Fade Out"
            className="absolute top-[18px] w-2.5 h-2.5 rounded-full bg-white border border-black opacity-0 group-hover:opacity-100 cursor-ew-resize z-20 translate-x-1"
          />
        </>
      )}

      {/* Loop handle (top-right corner) */}
      <div
        onPointerDown={handleLoopExtend}
        title="Arrastrá para repetir/loopear este clip"
        className="absolute top-0 right-0 w-4 h-[18px] flex items-center justify-center bg-black/25 hover:bg-black/50 cursor-ew-resize z-20"
      >
        <Repeat2 size={10} className="text-white" />
      </div>

      {/* Left & Right trim handles */}
      <div
        onPointerDown={(e) => handleTrim(e, 'left')}
        title="Recortar inicio"
        className="absolute left-0 top-[18px] bottom-0 w-1.5 cursor-ew-resize hover:bg-white/40 z-10"
      />
      <div
        onPointerDown={(e) => handleTrim(e, 'right')}
        title="Recortar/Estirar fin"
        className="absolute right-0 top-[18px] bottom-0 w-1.5 cursor-ew-resize hover:bg-white/40 z-10"
      />
    </div>
  );
};
