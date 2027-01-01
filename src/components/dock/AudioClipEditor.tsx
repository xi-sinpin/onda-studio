import React, { useEffect, useRef, useState } from 'react';
import { Activity, ArrowLeftRight, Check, Loader2, Sparkles, Timer } from 'lucide-react';
import type { Clip, Track } from '../../types/studio';
import { useStudioStore } from '../../store/useStudioStore';
import { audioBufferRegistry, createNormalizedBuffer } from '../../audio/AudioBufferRegistry';
import { audioEngine } from '../../audio/AudioEngine';
import {
  analyzeAudioBufferTempoAndKey,
  formatMusicalKeyEs,
  formatMusicalKeyShort,
} from '../../audio/analysis/BeatAnalyzer';
import { beatsToSeconds, clamp, dbToGain, getBeatsPerBar, uid } from '../../utils/music';
import { Knob } from '../common/Knob';

export const AudioClipEditor: React.FC<{ track: Track; clip: Clip }> = ({ track, clip }) => {
  const bpm = useStudioStore((s) => s.project.bpm);
  const projectKey = useStudioStore((s) => s.project.key);
  const projectScale = useStudioStore((s) => s.project.scale);
  const timeSignature = useStudioStore((s) => s.project.timeSignature);
  const loopEndBeat = useStudioStore((s) => s.project.loopEndBeat);
  const updateClip = useStudioStore((s) => s.updateClip);
  const applyBeatAnalysis = useStudioStore((s) => s.applyBeatAnalysis);
  const setBeatAnalysisBanner = useStudioStore((s) => s.setBeatAnalysisBanner);
  const setModal = useStudioStore((s) => s.setModal);
  const addToast = useStudioStore((s) => s.addToast);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [detecting, setDetecting] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !clip.audioBufferId) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#0f0f13';
    ctx.fillRect(0, 0, w, h);

    // Subtle horizontal gridlines & center line
    ctx.strokeStyle = '#1b1b22';
    ctx.beginPath();
    ctx.moveTo(0, h * 0.25);
    ctx.lineTo(w, h * 0.25);
    ctx.moveTo(0, h * 0.75);
    ctx.lineTo(w, h * 0.75);
    ctx.stroke();

    ctx.strokeStyle = '#2d2d38';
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

  const handleDetect = async () => {
    if (!clip.audioBufferId || detecting) return;
    const src = audioBufferRegistry.get(clip.audioBufferId);
    if (!src) return;
    setDetecting(true);
    try {
      const res = await analyzeAudioBufferTempoAndKey(src);
      updateClip(
        clip.id,
        {
          detectedBpm: res.bpm,
          detectedKey: res.key,
          detectedScale: res.scale,
          detectedBpmConfidence: res.bpmConfidence,
          detectedKeyConfidence: res.keyConfidence,
        },
        false
      );
      const hasKey = res.hasHarmonicContent && res.keyConfidence >= 0.15;
      addToast(
        hasKey
          ? `Detectado: ${res.bpm} BPM · ${formatMusicalKeyEs(res.key, res.scale)}`
          : `Detectado: ${res.bpm} BPM (sin tonalidad definida)`,
        'info'
      );
    } catch {
      addToast('No se pudo analizar el clip', 'error');
    } finally {
      setDetecting(false);
    }
  };

  const hasDetected = Boolean(clip.detectedBpm);
  const hasDetectedKey =
    Boolean(clip.detectedKey && clip.detectedScale) && (clip.detectedKeyConfidence ?? 0) >= 0.15;
  const matchesProject =
    hasDetected &&
    clip.detectedBpm === bpm &&
    (!hasDetectedKey || (clip.detectedKey === projectKey && clip.detectedScale === projectScale));

  const handleApplyToProject = () => {
    if (!clip.detectedBpm) return;
    const previous = { bpm, key: projectKey, scale: projectScale, loopEndBeat };
    const nextBpm = clip.detectedBpm;
    const nextKey = hasDetectedKey ? clip.detectedKey! : projectKey;
    const nextScale = hasDetectedKey ? clip.detectedScale! : projectScale;
    const bpb = getBeatsPerBar(timeSignature);
    const scaledDur = clip.durationBeats * (nextBpm / Math.max(20, bpm));
    const suggestedLoopEnd =
      scaledDur >= bpb * 2
        ? clamp(Math.round(scaledDur / bpb) * bpb, bpb * 4, bpb * 64)
        : loopEndBeat;

    applyBeatAnalysis({ bpm: nextBpm, key: nextKey, scale: nextScale, loopEndBeat: suggestedLoopEnd }, true);
    setBeatAnalysisBanner({
      clipId: clip.id,
      clipName: clip.name,
      detectedBpm: nextBpm,
      detectedKey: nextKey,
      detectedScale: (hasDetectedKey ? clip.detectedScale! : 'minor'),
      bpmConfidence: clip.detectedBpmConfidence ?? 0.8,
      keyConfidence: clip.detectedKeyConfidence ?? 0,
      hasHarmonicContent: hasDetectedKey,
      applied: true,
      previous,
    });
    addToast(
      hasDetectedKey
        ? `Ajustado: ${nextBpm} BPM · ${formatMusicalKeyEs(nextKey, nextScale)}`
        : `Ajustado a ${nextBpm} BPM`,
      'success'
    );
  };

  const maxFade = Math.max(0.1, beatsToSeconds(clip.durationBeats, bpm) * 0.5);

  return (
    <div className="h-full bg-[#121217] p-3 md:p-3.5 flex flex-col gap-3 overflow-y-auto">
      <div className="flex items-center justify-between gap-2 flex-wrap shrink-0">
        <div className="flex items-center gap-2 min-w-0 flex-wrap">
          <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: track.color }} />
          <span className="text-xs font-bold text-white truncate max-w-[180px]">{clip.name}</span>
          <span className="text-[10.5px] font-mono text-[#8c8c9c]">
            {beatsToSeconds(clip.durationBeats, bpm).toFixed(2)}s
          </span>
          {hasDetected && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#1f1f28] border border-[#323240] text-[10px] font-mono font-semibold text-[#f0f0f8]">
              <Activity size={10} className="text-[#f59e0b]" />
              {clip.detectedBpm} BPM
              {hasDetectedKey && ` · ${formatMusicalKeyShort(clip.detectedKey!, clip.detectedScale!)}`}
            </span>
          )}
          {Boolean(clip.appliedLatencyMs) && (
            <span className="px-1.5 py-0.5 rounded-md bg-[#06B6D4]/15 border border-[#06B6D4]/40 text-[10px] font-mono text-[#22D3EE]">
              {(clip.appliedLatencyMs ?? 0) > 0
                ? `-${clip.appliedLatencyMs}ms`
                : `+${Math.abs(clip.appliedLatencyMs ?? 0)}ms`}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          <button
            onClick={handleDetect}
            disabled={detecting}
            title="Detectar BPM y tonalidad real del clip"
            className="daw-btn flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-semibold text-[#e6e6f0] hover:text-white disabled:opacity-50"
          >
            {detecting ? <Loader2 size={12} className="animate-spin" /> : <Activity size={12} />}
            Detectar BPM/Tono
          </button>

          {hasDetected && !matchesProject && (
            <button
              onClick={handleApplyToProject}
              title="Ajustar BPM y tonalidad del proyecto a este clip"
              className="daw-btn-primary flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-bold text-white"
            >
              <Check size={12} /> Aplicar al proyecto
            </button>
          )}

          {matchesProject && (
            <div className="flex items-center gap-1">
              {Math.round(bpm * 0.5) >= 40 && (
                <button
                  onClick={() => applyBeatAnalysis({ bpm: Math.round(bpm * 0.5) }, true)}
                  title="Mitad del tempo (½×)"
                  className="daw-btn px-1.5 py-1 rounded-md text-[10.5px] font-mono font-bold text-[#dedee8]"
                >
                  ½×
                </button>
              )}
              {Math.round(bpm * 2) <= 240 && (
                <button
                  onClick={() => applyBeatAnalysis({ bpm: Math.round(bpm * 2) }, true)}
                  title="Doble tempo (2×)"
                  className="daw-btn px-1.5 py-1 rounded-md text-[10.5px] font-mono font-bold text-[#dedee8]"
                >
                  2×
                </button>
              )}
            </div>
          )}

          <button
            onClick={() => setModal('latency', true)}
            title="Abrir calibración y ajuste de latencia del clip"
            className="daw-btn flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-semibold text-[#d8d8e4] hover:text-[#22D3EE]"
          >
            <Timer size={12} /> Latencia
          </button>
          <button
            onClick={() => updateClip(clip.id, { reversed: !clip.reversed }, true)}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-semibold border transition-colors ${
              clip.reversed
                ? 'bg-[#F12C18] border-[#F12C18] text-white'
                : 'daw-btn text-[#d8d8e4]'
            }`}
          >
            <ArrowLeftRight size={12} /> Revertir
          </button>
          <button
            onClick={handleNormalize}
            className="daw-btn flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-semibold text-white hover:!bg-[#3B82F6]/30 hover:!border-[#3B82F6]/60"
          >
            <Sparkles size={12} /> Normalizar
          </button>
        </div>
      </div>

      <div className="flex-1 flex flex-col md:flex-row items-stretch md:items-center gap-3 md:gap-4 min-h-0">
        <div className="flex-1 min-h-[120px] md:h-full rounded-xl border border-[#282833] overflow-hidden bg-[#0f0f13] shadow-[inset_0_2px_8px_rgba(0,0,0,0.5)]">
          <canvas ref={canvasRef} width={960} height={150} className="w-full h-full block" />
        </div>
        <div className="flex items-center justify-around md:justify-start gap-4 shrink-0 bg-gradient-to-b from-[#1d1d24] to-[#16161c] border border-[#2d2d38] rounded-xl p-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.05)]">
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
