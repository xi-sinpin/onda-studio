import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeftRight, Globe, Loader2, Mic, Sparkles, Upload } from 'lucide-react';
import { useStudioStore } from '../../store/useStudioStore';
import { audioEngine } from '../../audio/AudioEngine';
import { audioBufferRegistry, decodeAudioFile } from '../../audio/AudioBufferRegistry';
import { populateDemoSamplerKit } from '../../audio/instruments/SamplerEngine';
import {
  FREE_SAMPLER_PACKS,
  loadFreePackIntoSampler,
} from '../../audio/samples/FreeSampleCatalog';
import type { SamplerMode } from '../../types/studio';
import { clamp, uid } from '../../utils/music';
import { Knob } from '../common/Knob';

export const SamplerView: React.FC = () => {
  const project = useStudioStore((s) => s.project);
  const selectedTrackId = useStudioStore((s) => s.selectedTrackId);
  const selectedPadIndex = useStudioStore((s) => s.selectedPadIndex);
  const setSelectedPadIndex = useStudioStore((s) => s.setSelectedPadIndex);
  const setActiveDockTab = useStudioStore((s) => s.setActiveDockTab);
  const updateSamplerPad = useStudioStore((s) => s.updateSamplerPad);
  const replaceAllSamplerPads = useStudioStore((s) => s.replaceAllSamplerPads);
  const addTrack = useStudioStore((s) => s.addTrack);
  const addToast = useStudioStore((s) => s.addToast);

  const [recordingPad, setRecordingPad] = useState(false);
  const [dragOverIdx, setDragOverIdx] = useState<number | null>(null);
  const [loadingPackId, setLoadingPackId] = useState<string | null>(null);
  const [packProgress, setPackProgress] = useState<{ done: number; total: number }>({
    done: 0,
    total: 16,
  });
  const waveCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // Target selected track if it's a sampler, else find first sampler track
  const track =
    project.tracks.find((t) => t.id === selectedTrackId && t.type === 'sampler') ||
    project.tracks.find((t) => t.type === 'sampler') ||
    null;

  const pad = track?.samplerPads[selectedPadIndex] ?? null;

  useEffect(() => {
    const canvas = waveCanvasRef.current;
    if (!canvas || !pad) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#121214';
    ctx.fillRect(0, 0, w, h);

    if (!pad.audioBufferId) {
      ctx.fillStyle = '#6A6A76';
      ctx.font = '11px Inter, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Arrastrá un audio o grabá desde el micrófono en este pad', w / 2, h / 2 + 4);
      return;
    }

    const peaks = audioBufferRegistry.getPeaks(pad.audioBufferId, 256);
    if (!peaks) return;

    ctx.fillStyle = pad.color;
    for (let x = 0; x < w; x++) {
      const norm = x / w;
      const idx = Math.min(
        peaks.buckets - 1,
        Math.max(0, Math.floor((pad.reversed ? 1 - norm : norm) * peaks.buckets))
      );
      const lo = peaks.min[idx];
      const hi = peaks.max[idx];
      const yTop = h / 2 - hi * (h / 2 - 4);
      const yBot = h / 2 - lo * (h / 2 - 4);
      ctx.fillRect(x, yTop, 1.5, Math.max(1, yBot - yTop));
    }

    // Shade trimmed out regions
    const startX = pad.startNorm * w;
    const endX = pad.endNorm * w;
    ctx.fillStyle = 'rgba(18, 18, 20, 0.72)';
    ctx.fillRect(0, 0, startX, h);
    ctx.fillRect(endX, 0, w - endX, h);
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(startX, 0);
    ctx.lineTo(startX, h);
    ctx.moveTo(endX, 0);
    ctx.lineTo(endX, h);
    ctx.stroke();
  }, [pad]);

  if (!track) {
    return (
      <div className="h-full bg-[#141418] flex flex-col items-center justify-center gap-3 text-center px-4">
        <p className="text-xs text-[#9A9AA6]">
          Creá una pista de Sampler para usar los 16 pads con recorte, pitch, reversa y grabación de micrófono.
        </p>
        <button
          onClick={() => addTrack('sampler', 'Sampler 16 Pads')}
          className="px-4 py-2 rounded-lg bg-[#10B981] hover:bg-[#34D399] text-[#121214] text-xs font-bold transition-colors"
        >
          + Crear pista Sampler
        </button>
      </div>
    );
  }

  const handleLoadDemoKit = async () => {
    const ctx = await audioEngine.init();
    const updated = populateDemoSamplerKit(ctx, track.samplerPads);
    replaceAllSamplerPads(track.id, updated);
    addToast('Kit demo de 16 muestras cargado en el Sampler', 'success');
  };

  const handleLoadCc0Pack = async (packId: string) => {
    const pack = FREE_SAMPLER_PACKS.find((p) => p.id === packId);
    if (!pack || loadingPackId) return;
    setLoadingPackId(packId);
    setPackProgress({ done: 0, total: 16 });
    try {
      const pads = await loadFreePackIntoSampler(packId, (done, total) => {
        setPackProgress({ done, total });
      });
      replaceAllSamplerPads(track.id, pads);
      const loaded = pads.filter((p) => p.audioBufferId).length;
      addToast(`Pack "${pack.name}" cargado (${loaded}/16 pads CC0)`, 'success');
    } catch (err) {
      addToast(
        err instanceof Error ? err.message : 'Error descargando pack CC0',
        'error'
      );
    } finally {
      setLoadingPackId(null);
    }
  };

  const handlePadFileDrop = async (e: React.DragEvent, idx: number) => {
    e.preventDefault();
    setDragOverIdx(null);
    const file = e.dataTransfer.files[0];
    if (!file) return;
    try {
      const ctx = await audioEngine.init();
      const ab = await decodeAudioFile(ctx, await file.arrayBuffer());
      const bufId = uid('pad');
      audioBufferRegistry.set(bufId, ab);
      updateSamplerPad(track.id, idx, {
        audioBufferId: bufId,
        name: file.name.replace(/\.[^.]+$/, '').slice(0, 14),
        startNorm: 0,
        endNorm: 1,
        reversed: false,
      });
      setSelectedPadIndex(idx);
      addToast(`Audio cargado en Pad ${idx + 1}`, 'success');
    } catch {
      addToast('No se pudo cargar el archivo de audio', 'error');
    }
  };

  const handleManualPadFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !pad) return;
    e.target.value = '';
    try {
      const ctx = await audioEngine.init();
      const ab = await decodeAudioFile(ctx, await file.arrayBuffer());
      const bufId = uid('pad');
      audioBufferRegistry.set(bufId, ab);
      updateSamplerPad(track.id, pad.index, {
        audioBufferId: bufId,
        name: file.name.replace(/\.[^.]+$/, '').slice(0, 14),
        startNorm: 0,
        endNorm: 1,
        reversed: false,
      });
      addToast(`Audio cargado en Pad ${pad.index + 1}`, 'success');
    } catch {
      addToast('Formato no soportado', 'error');
    }
  };

  const handleRecordToPad = async () => {
    if (!pad || recordingPad) return;
    setRecordingPad(true);
    addToast(`Grabando 2s de micrófono en "${pad.name}"...`, 'info');
    try {
      const id = await audioEngine.recordPadSample(2.0);
      if (id) {
        updateSamplerPad(track.id, pad.index, {
          audioBufferId: id,
          name: `Mic Pad ${pad.index + 1}`,
          startNorm: 0,
          endNorm: 1,
          reversed: false,
        });
        addToast(`Muestra grabada en Pad ${pad.index + 1}`, 'success');
      } else {
        addToast('No se capturó audio', 'warning');
      }
    } finally {
      setRecordingPad(false);
    }
  };

  return (
    <div className="h-full bg-[#121216] p-2.5 md:p-3 flex flex-col md:flex-row gap-3 md:gap-4 overflow-y-auto md:overflow-hidden">
      {/* LEFT: 4x4 MPC Pad Grid */}
      <div className="flex flex-col gap-1.5 w-full md:w-[390px] shrink-0">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-bold text-white truncate">{track.name}</span>
          <div className="flex items-center gap-1 shrink-0">
            <button
              onClick={() => setActiveDockTab('samples')}
              className="flex items-center gap-1 px-2 py-1 md:py-0.5 rounded bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 text-[10px] font-bold text-emerald-300 transition-colors"
            >
              <Globe size={10} /> Explorar CC0
            </button>
            <button
              onClick={handleLoadDemoKit}
              className="flex items-center gap-1 px-2 py-1 md:py-0.5 rounded bg-[#24242E] hover:bg-[#10B981] hover:text-[#121214] text-[10px] font-semibold text-white transition-colors"
            >
              <Sparkles size={10} /> Demo Synth
            </button>
          </div>
        </div>

        {/* CC0 Internet Packs quick strip */}
        <div className="flex items-center gap-1 overflow-x-auto no-scrollbar pb-0.5">
          {FREE_SAMPLER_PACKS.map((pk) => {
            const busy = loadingPackId === pk.id;
            return (
              <button
                key={pk.id}
                onClick={() => handleLoadCc0Pack(pk.id)}
                disabled={Boolean(loadingPackId)}
                title={`${pk.name}: ${pk.tagline}`}
                className="px-2 py-1 md:py-0.5 rounded bg-[#1A1A22] hover:bg-[#252532] border border-[#2B2B37] text-[9.5px] font-semibold text-[#D6D6E2] flex items-center gap-1 whitespace-nowrap disabled:opacity-60 transition-colors shrink-0"
              >
                {busy ? (
                  <>
                    <Loader2 size={9} className="animate-spin text-[#06B6D4]" />
                    {packProgress.done}/{packProgress.total}
                  </>
                ) : (
                  <>
                    <span
                      className="w-1.5 h-1.5 rounded-full"
                      style={{ backgroundColor: pk.color }}
                    />
                    {pk.name.replace(' CC0', '')}
                  </>
                )}
              </button>
            );
          })}
        </div>

        <div className="aspect-square max-h-[340px] md:aspect-auto md:max-h-none md:flex-1 grid grid-cols-4 grid-rows-4 gap-1.5">
          {track.samplerPads.map((p) => {
            const isSel = p.index === selectedPadIndex;
            const loaded = Boolean(p.audioBufferId);
            return (
              <button
                key={p.index}
                onPointerDown={(e) => {
                  e.preventDefault();
                  setSelectedPadIndex(p.index);
                  if (loaded) audioEngine.triggerLiveSamplerPad(track.id, p.index);
                }}
                onPointerUp={() => audioEngine.stopLiveSamplerPad(track.id, p.index)}
                onPointerCancel={() => audioEngine.stopLiveSamplerPad(track.id, p.index)}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOverIdx(p.index);
                }}
                onDragLeave={() => setDragOverIdx(null)}
                onDrop={(e) => handlePadFileDrop(e, p.index)}
                style={{
                  borderColor: dragOverIdx === p.index ? '#FFFFFF' : isSel ? p.color : loaded ? `${p.color}55` : '#2A2A35',
                  background: loaded
                    ? `linear-gradient(155deg, ${p.color}38 0%, #17171F 78%)`
                    : 'linear-gradient(180deg, #1F1F28 0%, #16161D 100%)',
                  boxShadow: isSel
                    ? `0 0 0 1px ${p.color}90, 0 0 14px ${p.color}28, inset 0 1px 0 rgba(255,255,255,0.12)`
                    : 'inset 0 1px 0 rgba(255,255,255,0.05)',
                }}
                className="touch-none rounded-lg border p-1.5 flex flex-col justify-between text-left transition-all active:scale-95 active:brightness-125"
              >
                <div className="flex items-center justify-between w-full">
                  <span className="text-[8.5px] font-mono font-bold text-[#9A9AA6]">
                    P{String(p.index + 1).padStart(2, '0')}
                  </span>
                  {loaded && (
                    <span
                      style={{ backgroundColor: p.color, boxShadow: `0 0 6px ${p.color}` }}
                      className="w-1.5 h-1.5 rounded-full"
                    />
                  )}
                </div>
                <span className="text-[9.5px] font-bold text-white truncate w-full">
                  {p.name}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* RIGHT: Selected Pad Editor */}
      {pad && (
        <div className="w-full md:flex-1 md:min-w-[300px] shrink-0 md:shrink bg-[#1A1A20] border border-[#2C2C36] rounded-xl p-3 flex flex-col justify-between gap-2 overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="w-3 h-3 rounded-sm" style={{ backgroundColor: pad.color }} />
              <input
                value={pad.name}
                onChange={(e) => updateSamplerPad(track.id, pad.index, { name: e.target.value })}
                className="bg-[#121214] border border-[#30303B] rounded px-2 py-0.5 text-xs font-bold text-white outline-none w-32"
              />
            </div>

            <div className="flex items-center gap-1.5">
              <label className="cursor-pointer flex items-center gap-1 px-2.5 py-1 rounded bg-[#262630] hover:bg-[#323240] text-[10.5px] font-semibold text-white">
                <Upload size={11} /> Cargar WAV/MP3
                <input
                  type="file"
                  accept="audio/*"
                  onChange={handleManualPadFile}
                  className="hidden"
                />
              </label>
              <button
                onClick={handleRecordToPad}
                disabled={recordingPad}
                className={`flex items-center gap-1 px-2.5 py-1 rounded text-[10.5px] font-bold transition-colors ${
                  recordingPad
                    ? 'bg-[#F12C18] text-white animate-rec-pulse'
                    : 'bg-[#F12C18]/20 hover:bg-[#F12C18] text-[#FF6454] hover:text-white border border-[#F12C18]/40'
                }`}
              >
                <Mic size={11} /> {recordingPad ? 'Grabando...' : 'Grabar Mic (2s)'}
              </button>
            </div>
          </div>

          {/* Waveform trim canvas */}
          <div className="space-y-1">
            <canvas
              ref={waveCanvasRef}
              width={600}
              height={72}
              className="w-full h-[64px] rounded-lg border border-[#2E2E38] block"
            />
            <div className="grid grid-cols-2 gap-3 text-[10px] text-[#9A9AA6]">
              <div className="flex items-center gap-2">
                <span>Inicio</span>
                <input
                  type="range"
                  min={0}
                  max={0.95}
                  step={0.01}
                  value={pad.startNorm}
                  onChange={(e) => {
                    const v = parseFloat(e.target.value);
                    updateSamplerPad(track.id, pad.index, {
                      startNorm: Math.min(v, pad.endNorm - 0.02),
                    });
                  }}
                  className="bl-slider flex-1"
                />
                <span className="font-mono text-white w-8">
                  {Math.round(pad.startNorm * 100)}%
                </span>
              </div>
              <div className="flex items-center gap-2">
                <span>Fin</span>
                <input
                  type="range"
                  min={0.05}
                  max={1}
                  step={0.01}
                  value={pad.endNorm}
                  onChange={(e) => {
                    const v = parseFloat(e.target.value);
                    updateSamplerPad(track.id, pad.index, {
                      endNorm: clamp(v, pad.startNorm + 0.02, 1),
                    });
                  }}
                  className="bl-slider flex-1"
                />
                <span className="font-mono text-white w-8">
                  {Math.round(pad.endNorm * 100)}%
                </span>
              </div>
            </div>
          </div>

          {/* Controls row */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex items-center gap-4">
              <Knob
                label="Pitch"
                value={pad.pitch}
                min={-12}
                max={12}
                step={1}
                defaultValue={0}
                unit="st"
                size={38}
                color={pad.color}
                onChange={(val) => updateSamplerPad(track.id, pad.index, { pitch: val })}
              />
              <Knob
                label="Volumen"
                value={Math.round(pad.volume * 100)}
                min={0}
                max={150}
                step={1}
                defaultValue={100}
                unit="%"
                size={38}
                color="#F4F4F6"
                onChange={(val) => updateSamplerPad(track.id, pad.index, { volume: val / 100 })}
              />
              <Knob
                label="Paneo"
                value={pad.pan}
                min={-1}
                max={1}
                step={0.05}
                defaultValue={0}
                size={38}
                color="#3B82F6"
                onChange={(val) => updateSamplerPad(track.id, pad.index, { pan: val })}
                formatValue={(v) =>
                  Math.abs(v) < 0.04 ? 'C' : v < 0 ? `L${Math.round(-v * 100)}` : `R${Math.round(v * 100)}`
                }
              />
            </div>

            <div className="flex items-center gap-2">
              <div className="flex items-center bg-[#121214] border border-[#2F2F38] rounded-lg p-0.5">
                {(['one-shot', 'gate', 'loop'] as SamplerMode[]).map((m) => (
                  <button
                    key={m}
                    onClick={() => updateSamplerPad(track.id, pad.index, { mode: m })}
                    className={`px-2.5 py-1 rounded text-[10.5px] font-semibold capitalize transition-colors ${
                      pad.mode === m
                        ? 'bg-[#F12C18] text-white'
                        : 'text-[#9A9AA6] hover:text-white'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
              <button
                onClick={() => updateSamplerPad(track.id, pad.index, { reversed: !pad.reversed })}
                className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-[10.5px] font-semibold transition-colors ${
                  pad.reversed
                    ? 'bg-[#F59E0B] border-[#F59E0B] text-[#121214]'
                    : 'bg-[#24242D] border-[#32323D] text-[#D8D8E2] hover:text-white'
                }`}
              >
                <ArrowLeftRight size={11} /> Reversa
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
