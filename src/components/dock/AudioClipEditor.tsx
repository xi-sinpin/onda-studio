import React, { useEffect, useRef } from 'react';
import { ArrowLeftRight, Sparkles, Timer } from 'lucide-react';
import type { Clip, Track } from '../../types/studio';
import { useStudioStore } from '../../store/useStudioStore';
import { audioBufferRegistry, createNormalizedBuffer } from '../../audio/AudioBufferRegistry';
import { audioEngine } from '../../audio/AudioEngine';
import { beatsToSeconds, clamp, dbToGain, uid } from '../../utils/music';
import { Knob } from '../common/Knob';

export const AudioClipEditor: React.FC<{ track: Track; clip: Clip }> = ({ track, clip }) => {
  const bpm = useStudioStore((s) => s.project.bpm);
  const updateClip = useStudioStore((s) => s.updateClip);
  const setModal = useStudioStore((s) => s.setModal);
  const addToast = useStudioStore((s) => s.addToast);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !clip.audioBufferId) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#121214';
    ctx.fillRect(0, 0, w, h);

    // Center line
    ctx.strokeStyle = '#2A2A34';
    ctx.beginPath();
    ctx.moveTo(0, h / 2);
    ctx.lineTo(w, h / 2);
    ctx.stroke();

    const buf = audioBufferRegistry.get(clip.audioBufferId);
    const peaks = audioBufferRegistry.getPeaks(clip.audioBufferId, 768);
    if (!buf || !peaks) return;

    const gainMul = dbToGain(clip.gainDb);
    ctx.fillStyle = track.color;
    for (let x = 0; x < w; x++) {
      const norm = x / w;
      const idx = Math.min(
        peaks.buckets - 1,
        Math.max(0, Math.floor((clip.reversed ? 1 - norm : norm) * peaks.buckets))
      );
      const lo = clamp(peaks.min[idx] * gainMul, -1, 1);
      const hi = clamp(peaks.max[idx] * gainMul, -1, 1);
      const yTop = h / 2 - hi * (h / 2 - 6);
      const yBot = h / 2 - lo * (h / 2 - 6);
      ctx.fillRect(x, yTop, 1.5, Math.max(1, yBot - yTop));
    }
  }, [clip, track.color]);

  const handleNormalize = async () => {
    if (!clip.audioBufferId) return;
    const ctx = await audioEngine.init();
    const src = audioBufferRegistry.get(clip.audioBufferId);
    if (!src) return;
    const normalized = createNormalizedBuffer(ctx, src);
    const newId = uid('norm');
    audioBufferRegistry.set(newId, normalized);
    updateClip(clip.id, { audioBufferId: newId, gainDb: 0 }, true);
    addToast('Clip normalizado a -0.3 dBFS', 'success');
  };

  const maxFade = Math.max(0.1, beatsToSeconds(clip.durationBeats, bpm) * 0.5);

  return (
    <div className="h-full bg-[#141418] p-4 flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: track.color }} />
          <span className="text-xs font-bold text-white">{clip.name}</span>
          <span className="text-[10.5px] font-mono text-[#8E8E9A]">
            {beatsToSeconds(clip.durationBeats, bpm).toFixed(2)}s
          </span>
          {Boolean(clip.appliedLatencyMs) && (
            <span className="px-1.5 py-0.5 rounded bg-[#06B6D4]/15 border border-[#06B6D4]/40 text-[10px] font-mono text-[#22D3EE]">
              {(clip.appliedLatencyMs ?? 0) > 0
                ? `-${clip.appliedLatencyMs}ms`
                : `+${Math.abs(clip.appliedLatencyMs ?? 0)}ms`}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setModal('latency', true)}
            title="Abrir calibración y ajuste de latencia del clip"
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold bg-[#22222A] hover:bg-[#06B6D4] hover:text-[#082F38] border border-[#32323D] text-[#D8D8E2] transition-colors"
          >
            <Timer size={12} /> Latencia
          </button>
          <button
            onClick={() => updateClip(clip.id, { reversed: !clip.reversed }, true)}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold border transition-colors ${
              clip.reversed
                ? 'bg-[#F12C18] border-[#F12C18] text-white'
                : 'bg-[#22222A] border-[#32323D] text-[#D8D8E2] hover:bg-[#2C2C36]'
            }`}
          >
            <ArrowLeftRight size={12} /> Revertir
          </button>
          <button
            onClick={handleNormalize}
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold bg-[#22222A] hover:bg-[#3B82F6] border border-[#32323D] text-white transition-colors"
          >
            <Sparkles size={12} /> Normalizar
          </button>
        </div>
      </div>

      <div className="flex-1 flex items-center gap-5 min-h-0">
        <div className="flex-1 h-full rounded-xl border border-[#2A2A32] overflow-hidden bg-[#121214]">
          <canvas ref={canvasRef} width={960} height={150} className="w-full h-full block" />
        </div>
        <div className="flex items-center gap-4 shrink-0 bg-[#1A1A20] border border-[#2C2C35] rounded-xl p-3">
          <Knob
            label="Ganancia"
            value={clip.gainDb}
            min={-24}
            max={12}
            step={0.5}
            defaultValue={0}
            unit="dB"
            color={track.color}
            onChange={(val) => updateClip(clip.id, { gainDb: val })}
          />
          <Knob
            label="Fade In"
            value={clip.fadeInSec}
            min={0}
            max={maxFade}
            step={0.02}
            defaultValue={0}
            unit="s"
            color="#3B82F6"
            onChange={(val) => updateClip(clip.id, { fadeInSec: val })}
          />
          <Knob
            label="Fade Out"
            value={clip.fadeOutSec}
            min={0}
            max={maxFade}
            step={0.02}
            defaultValue={0}
            unit="s"
            color="#10B981"
            onChange={(val) => updateClip(clip.id, { fadeOutSec: val })}
          />
        </div>
      </div>
    </div>
  );
};
