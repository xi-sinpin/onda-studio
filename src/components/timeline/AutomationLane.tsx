import React from 'react';
import { Activity, X } from 'lucide-react';
import type { Track } from '../../types/studio';
import { useStudioStore } from '../../store/useStudioStore';

export const AutomationLaneHeader: React.FC<{ track: Track; height?: number }> = ({
  track,
  height = 56,
}) => {
  const setAutomationParam = useStudioStore((s) => s.setAutomationParam);
  const toggleAutomationLane = useStudioStore((s) => s.toggleAutomationLane);

  return (
    <div
      style={{ height }}
      className="bg-[#151519] border-b border-[#2A2A30] px-2.5 flex items-center justify-between gap-2"
    >
      <div className="flex items-center gap-1.5 min-w-0">
        <Activity size={12} className="text-[#84CC16] shrink-0" />
        <select
          value={track.automation.activeParam}
          onChange={(e) => setAutomationParam(track.id, e.target.value as 'volume' | 'pan')}
          className="bg-[#22222A] border border-[#32323D] rounded px-1.5 py-0.5 text-[10.5px] font-semibold text-white outline-none cursor-pointer"
        >
          <option value="volume">Volumen</option>
          <option value="pan">Paneo (L/R)</option>
        </select>
      </div>
      <div className="flex items-center gap-1.5">
        <span className="text-[9.5px] text-[#7A7A86] font-mono">
          {track.automation.activeParam === 'volume'
            ? `${track.automation.volumePoints.length} pts`
            : `${track.automation.panPoints.length} pts`}
        </span>
        <button
          onClick={() => toggleAutomationLane(track.id)}
          className="p-0.5 text-[#7A7A86] hover:text-white rounded"
          title="Ocultar automatización"
        >
          <X size={12} />
        </button>
      </div>
    </div>
  );
};

interface AutomationLaneCanvasProps {
  track: Track;
  totalBeats: number;
  zoomX: number;
  height?: number;
}

export const AutomationLaneCanvas: React.FC<AutomationLaneCanvasProps> = ({
  track,
  totalBeats,
  zoomX,
  height = 56,
}) => {
  const upsertPoint = useStudioStore((s) => s.upsertAutomationPoint);
  const deletePoint = useStudioStore((s) => s.deleteAutomationPoint);
  const param = track.automation.activeParam;
  const points =
    param === 'volume' ? track.automation.volumePoints : track.automation.panPoints;
  const width = Math.max(400, totalBeats * zoomX);

  const valToY = (val: number) => {
    if (param === 'volume') {
      return height - 6 - (val / 1.5) * (height - 12);
    }
    // pan -1 (top) .. +1 (bottom)
    return 6 + ((val + 1) / 2) * (height - 12);
  };

  const yToVal = (y: number) => {
    const norm = Math.max(0, Math.min(1, (y - 6) / (height - 12)));
    if (param === 'volume') {
      return Number(((1 - norm) * 1.5).toFixed(3));
    }
    return Number((norm * 2 - 1).toFixed(3));
  };

  const fallbackVal = param === 'volume' ? track.volume : track.pan;
  const sorted = [...points].sort((a, b) => a.beat - b.beat);

  let polyline = '';
  if (sorted.length === 0) {
    const y = valToY(fallbackVal);
    polyline = `0,${y} ${width},${y}`;
  } else {
    const coords = [
      `0,${valToY(sorted[0].value)}`,
      ...sorted.map((p) => `${p.beat * zoomX},${valToY(p.value)}`),
      `${width},${valToY(sorted[sorted.length - 1].value)}`,
    ];
    polyline = coords.join(' ');
  }

  const handleSvgClick = (e: React.MouseEvent<SVGSVGElement>) => {
    if ((e.target as Element).tagName === 'circle') return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const beat = Math.max(0, Number((x / zoomX).toFixed(2)));
    const value = yToVal(y);
    upsertPoint(track.id, param, {
      id: `auto-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      beat,
      value,
    });
  };

  const handlePointDrag = (e: React.PointerEvent<SVGCircleElement>, id: string) => {
    e.stopPropagation();
    const svg = e.currentTarget.ownerSVGElement;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const onMove = (ev: PointerEvent) => {
      const beat = Math.max(0, Math.min(totalBeats, Number(((ev.clientX - rect.left) / zoomX).toFixed(2))));
      const value = yToVal(ev.clientY - rect.top);
      upsertPoint(track.id, param, { id, beat, value });
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  return (
    <div
      style={{ height, width }}
      className="relative bg-[#131317] border-b border-[#2A2A30] select-none"
      title="Clic para agregar punto · Arrastrá un punto · Doble clic en punto para borrar"
    >
      <svg
        width={width}
        height={height}
        onClick={handleSvgClick}
        className="block cursor-crosshair"
      >
        {/* Reference midline */}
        <line
          x1={0}
          y1={valToY(param === 'volume' ? 1.0 : 0)}
          x2={width}
          y2={valToY(param === 'volume' ? 1.0 : 0)}
          stroke="#2A2A34"
          strokeDasharray="4 4"
        />
        <polyline
          points={polyline}
          fill="none"
          stroke={param === 'volume' ? '#84CC16' : '#06B6D4'}
          strokeWidth={2}
        />
        {sorted.map((p) => (
          <circle
            key={p.id}
            cx={p.beat * zoomX}
            cy={valToY(p.value)}
            r={5}
            fill="#121214"
            stroke={param === 'volume' ? '#84CC16' : '#06B6D4'}
            strokeWidth={2}
            className="cursor-grab active:cursor-grabbing hover:r-6"
            onPointerDown={(e) => handlePointDrag(e, p.id)}
            onDoubleClick={(e) => {
              e.stopPropagation();
              deletePoint(track.id, param, p.id);
            }}
          />
        ))}
      </svg>
    </div>
  );
};
