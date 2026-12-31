import React, { useEffect, useRef } from 'react';
import { useStudioStore } from '../../store/useStudioStore';
import { audioEngine } from '../../audio/AudioEngine';
import { getBeatsPerBar, snapBeat } from '../../utils/music';

interface RulerProps {
  totalBeats: number;
  zoomX: number;
}

export const Ruler: React.FC<RulerProps> = ({ totalBeats, zoomX }) => {
  const project = useStudioStore((s) => s.project);
  const snapEnabled = useStudioStore((s) => s.snapEnabled);
  const gridDivision = useStudioStore((s) => s.gridDivision);
  const setLoop = useStudioStore((s) => s.setLoop);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const bpb = getBeatsPerBar(project.timeSignature);
  const width = Math.max(800, totalBeats * zoomX);
  const height = 34;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, width, height);
    const bgGrad = ctx.createLinearGradient(0, 0, 0, height);
    bgGrad.addColorStop(0, '#2a303a');
    bgGrad.addColorStop(1, '#1e232b');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, width, height);

    ctx.font = '700 10px "JetBrains Mono", monospace';

    for (let b = 0; b <= totalBeats; b++) {
      const x = Math.round(b * zoomX) + 0.5;
      const isBar = Math.abs(b % bpb) < 0.001;
      if (isBar) {
        const barNum = Math.round(b / bpb) + 1;
        ctx.strokeStyle = '#535e6f';
        ctx.beginPath();
        ctx.moveTo(x, 12);
        ctx.lineTo(x, height);
        ctx.stroke();
        ctx.fillStyle = '#eef2f7';
        ctx.fillText(String(barNum), x + 4.5, 25);
      } else if (zoomX >= 22) {
        ctx.strokeStyle = '#363f4c';
        ctx.beginPath();
        ctx.moveTo(x, 23);
        ctx.lineTo(x, height);
        ctx.stroke();
        if (zoomX >= 68) {
          const midX = Math.round((b + 0.5) * zoomX) + 0.5;
          ctx.strokeStyle = '#28303b';
          ctx.beginPath();
          ctx.moveTo(midX, 28);
          ctx.lineTo(midX, height);
          ctx.stroke();
        }
      }
    }

    // Bottom hairline
    ctx.strokeStyle = '#12151a';
    ctx.beginPath();
    ctx.moveTo(0, height - 0.5);
    ctx.lineTo(width, height - 0.5);
    ctx.stroke();
  }, [totalBeats, zoomX, bpb, width]);

  const handleRulerMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).dataset.loopHandle) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const rawBeat = Math.max(0, x / zoomX);
    const beat = snapBeat(rawBeat, gridDivision, snapEnabled);
    audioEngine.seek(beat);
  };

  const startLoopDrag = (
    e: React.PointerEvent<HTMLDivElement>,
    mode: 'move' | 'start' | 'end'
  ) => {
    e.stopPropagation();
    e.preventDefault();
    const startX = e.clientX;
    const initStart = project.loopStartBeat;
    const initEnd = project.loopEndBeat;
    const len = initEnd - initStart;

    const onMove = (ev: PointerEvent) => {
      const dBeats = (ev.clientX - startX) / zoomX;
      if (mode === 'move') {
        const ns = snapBeat(Math.max(0, initStart + dBeats), gridDivision, snapEnabled);
        setLoop(true, ns, ns + len);
      } else if (mode === 'start') {
        const ns = Math.min(initEnd - 1, snapBeat(Math.max(0, initStart + dBeats), gridDivision, snapEnabled));
        setLoop(true, ns, initEnd);
      } else {
        const ne = Math.max(initStart + 1, snapBeat(initEnd + dBeats, gridDivision, snapEnabled));
        setLoop(true, initStart, ne);
      }
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const loopLeft = project.loopStartBeat * zoomX;
  const loopWidth = Math.max(12, (project.loopEndBeat - project.loopStartBeat) * zoomX);

  return (
    <div
      className="relative shrink-0 cursor-pointer select-none border-b border-[#12151a]"
      style={{ width, height }}
      onMouseDown={handleRulerMouseDown}
    >
      <canvas ref={canvasRef} width={width} height={height} className="block" />

      {/* Draggable Loop Region Bar */}
      <div
        data-loop-handle="move"
        onPointerDown={(e) => startLoopDrag(e, 'move')}
        style={{ left: loopLeft, width: loopWidth }}
        className={`absolute top-[1px] h-[11px] rounded-full flex items-center justify-between cursor-grab active:cursor-grabbing transition-all ${
          project.loopEnabled
            ? 'bg-gradient-to-r from-[#d95b0c] via-[#ff7a1a] to-[#d95b0c] border border-[#ffb370]/60 shadow-[0_1px_6px_rgba(255,122,26,0.48)]'
            : 'bg-[#353d4b]/85 border border-[#4c5669] hover:bg-[#414b5c]'
        }`}
        title="Región de Loop (arrastrá el cuerpo o los extremos)"
      >
        <div
          data-loop-handle="start"
          onPointerDown={(e) => startLoopDrag(e, 'start')}
          className="w-2.5 h-full cursor-ew-resize hover:bg-white/30 rounded-l-full"
        />
        <span className="text-[7.5px] font-bold text-white/95 tracking-widest pointer-events-none select-none truncate px-1">
          LOOP
        </span>
        <div
          data-loop-handle="end"
          onPointerDown={(e) => startLoopDrag(e, 'end')}
          className="w-2.5 h-full cursor-ew-resize hover:bg-white/30 rounded-r-full"
        />
      </div>
    </div>
  );
};
