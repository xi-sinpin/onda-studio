import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Mic, Power, Sparkles, Wand2, Waves } from 'lucide-react';
import { useStudioStore } from '../../store/useStudioStore';
import { audioEngine } from '../../audio/AudioEngine';
import { audioBufferRegistry } from '../../audio/AudioBufferRegistry';
import {
  VOCAL_FRESH_STYLES,
  analyzeAudioBufferVocal,
  analyzeLiveMicVocal,
  applyStyleToAnalysis,
  createDemoVocalBuffer,
} from '../../audio/fx/VocalFreshAnalyzer';
import type { VocalFreshAnalysisReport, VocalFreshStyle } from '../../types/studio';
import { clamp, secondsToBeats, uid } from '../../utils/music';
import { Knob } from '../common/Knob';

function parseReport(raw: unknown): VocalFreshAnalysisReport | null {
  if (typeof raw !== 'string' || !raw) return null;
  try {
    return JSON.parse(raw) as VocalFreshAnalysisReport;
  } catch {
    return null;
  }
}

export const VocalFreshView: React.FC = () => {
  const project = useStudioStore((s) => s.project);
  const selectedTrackId = useStudioStore((s) => s.selectedTrackId);
  const selectedClipId = useStudioStore((s) => s.selectedClipId);
  const ensureVocalFreshOnTrack = useStudioStore((s) => s.ensureVocalFreshOnTrack);
  const updateFxParam = useStudioStore((s) => s.updateFxParam);
  const updateFxParamsBulk = useStudioStore((s) => s.updateFxParamsBulk);
  const toggleFxPlugin = useStudioStore((s) => s.toggleFxPlugin);
  const addClip = useStudioStore((s) => s.addClip);
  const setSelectedTrack = useStudioStore((s) => s.setSelectedTrack);
  const addToast = useStudioStore((s) => s.addToast);

  // Target selected track if valid, else fall back to first voice track
  const track =
    project.tracks.find((t) => t.id === selectedTrackId) ||
    project.tracks.find((t) => t.type === 'voice') ||
    project.tracks[0] ||
    null;

  const vfInstance = track?.fxChain.find((f) => f.type === 'vocal-fresh-v3') || null;

  const [analyzing, setAnalyzing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [statusLabel, setStatusLabel] = useState('');
  const [spectrumBars, setSpectrumBars] = useState<number[]>(() =>
    new Array(28).fill(0.05)
  );
  const [grDb, setGrDb] = useState(0);
  const dialStartRef = useRef<{ y: number; val: number } | null>(null);

  // Find target audio clip on this track (selected clip if on this track, else first audio clip)
  const audioClip = useMemo(() => {
    if (!track) return null;
    const sel = project.clips.find(
      (c) => c.id === selectedClipId && c.trackId === track.id && c.type === 'audio' && c.audioBufferId
    );
    if (sel) return sel;
    return (
      project.clips.find((c) => c.trackId === track.id && c.type === 'audio' && c.audioBufferId) ||
      null
    );
  }, [project.clips, selectedClipId, track]);

  // Live GR metering from the compressor AudioWorklet
  useEffect(() => {
    if (!vfInstance || !vfInstance.enabled) {
      setGrDb(0);
      return;
    }
    const id = window.setInterval(() => {
      setGrDb(audioEngine.getFxGrDb(vfInstance.id));
    }, 65);
    return () => window.clearInterval(id);
  }, [vfInstance]);

  // Real-time FFT spectrum bars (falls back to scanner animation while offline-analyzing a clip)
  useEffect(() => {
    if (analyzing) {
      if (statusLabel.includes('Micrófono') || statusLabel.includes('micrófono')) return;
      const id = window.setInterval(() => {
        setSpectrumBars((prev) =>
          prev.map((_, i) => {
            const wave = Math.sin(performance.now() * 0.012 + i * 0.42) * 0.35 + 0.5;
            return clamp(wave * (0.45 + Math.random() * 0.55), 0.1, 1);
          })
        );
      }, 70);
      return () => window.clearInterval(id);
    }
    if (!track) return;
    let wasSilent = false;
    const id = window.setInterval(() => {
      const live = audioEngine.getTrackSpectrum(track.id, 28);
      const next = live.map((v) => Math.max(0.05, Math.pow(v, 0.8)));
      const isSilent = next.every((v) => v <= 0.055);
      if (isSilent && wasSilent) return;
      wasSilent = isSilent;
      setSpectrumBars(next);
    }, 60);
    return () => window.clearInterval(id);
  }, [analyzing, statusLabel, track]);

  if (!track) {
    return (
      <div className="h-full flex items-center justify-center text-xs text-[#7A7A86] bg-[#141418]">
        Creá una pista de voz para usar Vocal Fresh V3.
      </div>
    );
  }

  // Ensure instance exists when user clicks any control
  const getOrCreateFx = () => {
    if (vfInstance) return vfInstance;
    return ensureVocalFreshOnTrack(track.id);
  };

  const params = vfInstance?.params ?? {};
  const enabled = vfInstance?.enabled ?? false;
  const freshness = Number(params.freshness ?? 85);
  const clean = Number(params.clean ?? 55);
  const punch = Number(params.punch ?? 55);
  const presence = Number(params.presence ?? 58);
  const space = Number(params.space ?? 28);
  const warmth = Number(params.warmth ?? 32);
  const width = Number(params.width ?? 24);
  const style = (String(params.style ?? 'trap-urbano') as VocalFreshStyle) || 'trap-urbano';
  const abBypass = Boolean(params.abBypass ?? false);
  const abCompGainDb = Number(params.abCompGainDb ?? 3.5);
  const report = parseReport(params.summaryJson);

  const handleLoadDemoVocal = async () => {
    const ctx = await audioEngine.init();
    const demoBuf = createDemoVocalBuffer(ctx);
    const bufId = uid('voxdemo');
    audioBufferRegistry.set(bufId, demoBuf);
    const durBeats = Math.max(4, secondsToBeats(demoBuf.duration, project.bpm));
    addClip({
      id: uid('clip'),
      trackId: track.id,
      name: 'Toma Vocal Demo (Cm)',
      type: 'audio',
      startBeat: 0,
      durationBeats: durBeats,
      offsetSec: 0,
      loopLengthBeats: 0,
      gainDb: 0,
      fadeInSec: 0.02,
      fadeOutSec: 0.05,
      audioBufferId: bufId,
    });
    setSelectedTrack(track.id);
    ensureVocalFreshOnTrack(track.id);
    addToast('Toma Vocal Demo cargada en la pista — lista para analizar', 'success');
  };

  const handleAnalyzeClip = async () => {
    if (analyzing) return;
    const fx = getOrCreateFx();
    if (!fx) return;

    if (audioClip && audioClip.audioBufferId) {
      const buf = audioBufferRegistry.get(audioClip.audioBufferId);
      if (buf) {
        setAnalyzing(true);
        setProgress(5);
        setStatusLabel('Iniciando análisis DSP de 5 bandas...');
        try {
          const result = await analyzeAudioBufferVocal(
            buf,
            style,
            audioClip.name,
            (pct, label) => {
              setProgress(pct);
              setStatusLabel(label);
            }
          );
          updateFxParamsBulk(track.id, fx.id, result.params);
          if (!fx.enabled) toggleFxPlugin(track.id, fx.id);
          addToast('Vocal Fresh V3 ajustado automáticamente', 'success');
        } catch (err) {
          console.error(err);
          addToast('Error analizando el clip vocal', 'error');
        } finally {
          setTimeout(() => {
            setAnalyzing(false);
            setSpectrumBars(new Array(28).fill(0.06));
          }, 300);
        }
        return;
      }
    }

    // No audio clip available -> fallback to live mic 4s analysis
    await handleAnalyzeMic();
  };

  const handleAnalyzeMic = async () => {
    if (analyzing) return;
    const fx = getOrCreateFx();
    if (!fx) return;
    const stream = await audioEngine.ensureMicrophone();
    const ctx = audioEngine.getContext();
    if (!stream || !ctx) {
      addToast('Sin micrófono disponible. Podés cargar la Toma Vocal Demo.', 'warning');
      return;
    }

    setAnalyzing(true);
    setProgress(2);
    setStatusLabel('Escuchando micrófono (4.0s)...');
    try {
      const result = await analyzeLiveMicVocal(
        ctx,
        stream,
        style,
        4.0,
        (pct, label) => {
          setProgress(pct);
          setStatusLabel(label);
        },
        (bars) => setSpectrumBars(bars)
      );
      updateFxParamsBulk(track.id, fx.id, result.params);
      if (!fx.enabled) toggleFxPlugin(track.id, fx.id);
      addToast('Vocal Fresh V3 calibrado desde tu micrófono', 'success');
    } catch (err) {
      console.error(err);
      addToast('No se pudo analizar la entrada del micrófono', 'error');
    } finally {
      setTimeout(() => {
        setAnalyzing(false);
      }, 280);
    }
  };

  const handleSelectStyle = (nextStyle: VocalFreshStyle) => {
    const fx = getOrCreateFx();
    if (!fx) return;
    if (report) {
      const recalculated = applyStyleToAnalysis(report, nextStyle);
      updateFxParamsBulk(track.id, fx.id, recalculated.params);
      addToast(`Curva "${VOCAL_FRESH_STYLES.find((s) => s.id === nextStyle)?.name}" aplicada`, 'info');
    } else {
      updateFxParam(track.id, fx.id, 'style', nextStyle);
      const meta = VOCAL_FRESH_STYLES.find((st) => st.id === nextStyle);
      updateFxParam(track.id, fx.id, 'space', meta?.spaceDefault ?? 28);
      updateFxParam(
        track.id,
        fx.id,
        'warmth',
        nextStyle === 'calida-acustica' ? 54 : nextStyle === 'rnb-suave' ? 46 : nextStyle === 'reggaeton-rkt' ? 34 : 32
      );
      updateFxParam(
        track.id,
        fx.id,
        'width',
        nextStyle === 'podcast-radio' ? 0 : nextStyle === 'rap-seco' ? 10 : nextStyle === 'pop-brillante' ? 36 : 26
      );
    }
  };

  const handleMacroParam = (key: string, val: number | boolean) => {
    const fx = getOrCreateFx();
    if (!fx) return;
    updateFxParam(track.id, fx.id, key, val);
  };

  // Macro central dial SVG math
  const dialSize = 132;
  const cx = dialSize / 2;
  const cy = dialSize / 2;
  const r = 50;
  const startAngle = -135;
  const endAngle = 135;
  const angle = startAngle + (freshness / 100) * (endAngle - startAngle);
  const polar = (deg: number) => {
    const rad = ((deg - 90) * Math.PI) / 180;
    return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
  };
  const arc = (a1: number, a2: number) => {
    const p1 = polar(a1);
    const p2 = polar(a2);
    const large = Math.abs(a2 - a1) > 180 ? 1 : 0;
    return `M ${p1.x} ${p1.y} A ${r} ${r} 0 ${large} 1 ${p2.x} ${p2.y}`;
  };

  const handleDialPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    const fx = getOrCreateFx();
    if (!fx) return;
    dialStartRef.current = { y: e.clientY, val: freshness };
    const onMove = (ev: PointerEvent) => {
      if (!dialStartRef.current) return;
      const dy = dialStartRef.current.y - ev.clientY;
      const next = Math.round(clamp(dialStartRef.current.val + dy * 0.65, 0, 100));
      updateFxParam(track.id, fx.id, 'freshness', next);
    };
    const onUp = () => {
      dialStartRef.current = null;
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const grPct = clamp((-grDb / 18) * 100, 0, 100);

  return (
    <div className="h-full bg-[#121216] px-3 lg:px-4 py-2.5 flex flex-col lg:flex-row items-stretch lg:justify-between gap-3 lg:gap-4 overflow-y-auto lg:overflow-y-hidden lg:overflow-x-auto">
      {/* LEFT COLUMN: Title + Magic Auto-Adjust Button + Mic/Demo + Style Selector */}
      <div className="w-full lg:w-[310px] shrink-0 flex flex-col justify-between gap-2 bg-[#1A1A21] border border-[#2C2C38] rounded-xl p-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-[#06B6D4] to-[#F12C18] flex items-center justify-center shrink-0">
              <Sparkles size={14} className="text-white" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-extrabold text-white tracking-tight truncate">
                Vocal Fresh V3
              </div>
              <div className="text-[9.5px] text-[#67E8F9] font-semibold truncate">
                Auto-Mix Vocal · {track.name}
              </div>
            </div>
          </div>
          <button
            onClick={() => {
              if (!vfInstance) {
                ensureVocalFreshOnTrack(track.id);
              } else {
                toggleFxPlugin(track.id, vfInstance.id);
              }
            }}
            title={enabled ? 'Desactivar Vocal Fresh V3' : 'Activar Vocal Fresh V3'}
            className={`w-7 h-7 rounded-full flex items-center justify-center border shrink-0 transition-all ${
              enabled
                ? 'bg-[#06B6D4] border-[#67E8F9] text-[#082F38]'
                : 'bg-[#252530] border-[#363644] text-[#7A7A86] hover:text-white'
            }`}
          >
            <Power size={13} strokeWidth={2.5} />
          </button>
        </div>

        {/* Big Magic Button */}
        <button
          onClick={handleAnalyzeClip}
          disabled={analyzing}
          className={`relative overflow-hidden rounded-xl py-2.5 px-3 font-extrabold text-xs text-white flex items-center justify-center gap-2 border transition-all shadow-lg ${
            analyzing
              ? 'bg-[#1D3540] border-[#06B6D4] cursor-wait'
              : 'bg-gradient-to-r from-[#06B6D4] via-[#0EA5E9] to-[#F12C18] border-white/20 hover:brightness-110 active:scale-[0.98]'
          }`}
        >
          <Wand2 size={15} className={analyzing ? 'animate-spin' : ''} />
          {analyzing ? statusLabel || 'Analizando...' : 'Auto-Ajustar Mi Voz'}
          {analyzing && (
            <div
              className="absolute bottom-0 left-0 h-1 bg-[#67E8F9] transition-all duration-100"
              style={{ width: `${progress}%` }}
            />
          )}
        </button>

        {/* Mini spectrum visualizer + secondary source buttons */}
        <div className="flex items-center justify-between gap-2">
          <button
            onClick={handleAnalyzeMic}
            disabled={analyzing}
            className="flex-1 flex items-center justify-center gap-1 py-1 px-2 rounded-md bg-[#23232C] hover:bg-[#2E2E3A] border border-[#343442] text-[10px] font-semibold text-[#D8D8E2] disabled:opacity-50"
          >
            <Mic size={11} className="text-[#F12C18]" /> Mic 4s
          </button>
          <button
            onClick={handleLoadDemoVocal}
            disabled={analyzing}
            className="flex-1 flex items-center justify-center gap-1 py-1 px-2 rounded-md bg-[#23232C] hover:bg-[#06B6D4]/20 border border-[#343442] hover:border-[#06B6D4]/50 text-[10px] font-semibold text-[#67E8F9] disabled:opacity-50"
          >
            <Waves size={11} /> Toma Demo
          </button>
        </div>

        {/* Live analyzer bars */}
        <div className="h-5 flex items-end gap-[2px] bg-[#121216] border border-[#282832] rounded px-1.5 py-0.5">
          {spectrumBars.map((b, i) => (
            <div
              key={i}
              className="flex-1 rounded-t-[1px] transition-all duration-75"
              style={{
                height: `${Math.round(b * 100)}%`,
                backgroundColor: analyzing
                  ? i > 18
                    ? '#F12C18'
                    : '#06B6D4'
                  : b > 0.08
                    ? i > 19
                      ? '#F59E0B'
                      : '#06B6D4'
                    : '#26333B',
              }}
            />
          ))}
        </div>

        {/* Style Selector */}
        <div className="flex flex-wrap gap-1">
          {VOCAL_FRESH_STYLES.map((s) => {
            const active = style === s.id;
            return (
              <button
                key={s.id}
                onClick={() => handleSelectStyle(s.id)}
                title={s.tagline}
                className={`px-2 py-0.5 rounded-full text-[9.5px] font-bold border transition-colors ${
                  active
                    ? 'bg-[#06B6D4] border-[#67E8F9] text-[#082F38]'
                    : 'bg-[#22222A] border-[#30303B] text-[#B0B0BC] hover:text-white'
                }`}
              >
                {s.name}
              </button>
            );
          })}
        </div>
      </div>

      {/* CENTER COLUMN: Macro Freshness/Mix Dial + A/B Switch + GR Meter */}
      <div className="w-full lg:w-[225px] shrink-0 flex flex-col items-center justify-between gap-1.5 bg-[#1A1A21] border border-[#2C2C38] rounded-xl py-2.5 px-3">
        {/* A/B Switch */}
        <div className="w-full flex flex-col items-center gap-1">
          <div className="w-full grid grid-cols-2 bg-[#121216] border border-[#2E2E3A] rounded-lg p-0.5">
            <button
              onClick={() => handleMacroParam('abBypass', true)}
              className={`py-1 rounded-md text-[10px] font-bold transition-colors ${
                abBypass
                  ? 'bg-[#3A3A46] text-white'
                  : 'text-[#8E8E9A] hover:text-white'
              }`}
            >
              A · Original
            </button>
            <button
              onClick={() => handleMacroParam('abBypass', false)}
              className={`py-1 rounded-md text-[10px] font-bold transition-colors ${
                !abBypass && enabled
                  ? 'bg-[#06B6D4] text-[#082F38]'
                  : 'text-[#8E8E9A] hover:text-white'
              }`}
            >
              B · Fresh V3
            </button>
          </div>
          <span className="text-[9px] font-mono text-[#8E8E9A]">
            Comp. A/B: {abCompGainDb >= 0 ? '+' : ''}
            {abCompGainDb.toFixed(1)} dB
          </span>
        </div>

        {/* Big Macro Dial */}
        <div
          className="relative cursor-ns-resize touch-none select-none"
          style={{ width: dialSize, height: dialSize }}
          onPointerDown={handleDialPointerDown}
          onDoubleClick={() => handleMacroParam('freshness', 85)}
          title="Arrastrá verticalmente para regular Freshness / Mix (0–100%)"
        >
          <svg width={dialSize} height={dialSize}>
            <path
              d={arc(startAngle, endAngle)}
              fill="none"
              stroke="#272733"
              strokeWidth={10}
              strokeLinecap="round"
            />
            {freshness > 0 && (
              <path
                d={arc(startAngle, angle)}
                fill="none"
                stroke={!abBypass && enabled ? '#06B6D4' : '#5E5E6C'}
                strokeWidth={10}
                strokeLinecap="round"
              />
            )}
            <circle
              cx={cx}
              cy={cy}
              r={37}
              fill="#14141A"
              stroke={!abBypass && enabled ? '#06B6D4' : '#32323E'}
              strokeWidth={1.8}
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
            <span className="text-2xl font-mono font-extrabold text-white leading-none tabular-nums">
              {freshness}%
            </span>
            <span className="text-[9px] font-bold text-[#67E8F9] tracking-widest uppercase mt-1">
              Freshness
            </span>
          </div>
        </div>

        {/* Live GR Meter */}
        <div className="w-full">
          <div className="flex justify-between text-[9px] font-mono text-[#8E8E9A] mb-0.5 leading-none">
            <span>Nivelador GR</span>
            <span className={grDb < -1 ? 'text-[#FF9E44]' : ''}>{grDb.toFixed(1)} dB</span>
          </div>
          <div className="h-1.5 bg-[#121216] rounded-full overflow-hidden flex justify-end border border-[#2C2C36]">
            <div
              className="h-full bg-gradient-to-l from-[#F12C18] to-[#06B6D4] transition-all duration-75"
              style={{ width: `${grPct}%` }}
            />
          </div>
        </div>
      </div>

      {/* RIGHT COLUMN: 6 Fine-Tune Knobs + Visual Auto-Mix Summary */}
      <div className="w-full lg:flex-1 lg:min-w-[440px] flex flex-col justify-between gap-2 bg-[#1A1A21] border border-[#2C2C38] rounded-xl p-3 shrink-0 lg:shrink">
        <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 sm:gap-1.5 items-center pt-0.5">
          <div className="flex flex-col items-center">
            <Knob
              label="Clean"
              value={clean}
              min={0}
              max={100}
              step={1}
              defaultValue={55}
              unit="%"
              size={42}
              color="#10B981"
              onChange={(val) => handleMacroParam('clean', val)}
            />
            <span className="text-[8.5px] text-[#7A7A86] mt-0.5 whitespace-nowrap">Gate + Low</span>
          </div>
          <div className="flex flex-col items-center">
            <Knob
              label="Punch"
              value={punch}
              min={0}
              max={100}
              step={1}
              defaultValue={55}
              unit="%"
              size={42}
              color="#F59E0B"
              onChange={(val) => handleMacroParam('punch', val)}
            />
            <span className="text-[8.5px] text-[#7A7A86] mt-0.5 whitespace-nowrap">Compresión</span>
          </div>
          <div className="flex flex-col items-center">
            <Knob
              label="Warmth"
              value={warmth}
              min={0}
              max={100}
              step={1}
              defaultValue={32}
              unit="%"
              size={42}
              color="#FB923C"
              onChange={(val) => handleMacroParam('warmth', val)}
            />
            <span className="text-[8.5px] text-[#7A7A86] mt-0.5 whitespace-nowrap">Válvula</span>
          </div>
          <div className="flex flex-col items-center">
            <Knob
              label="Air"
              value={presence}
              min={0}
              max={100}
              step={1}
              defaultValue={58}
              unit="%"
              size={42}
              color="#06B6D4"
              onChange={(val) => handleMacroParam('presence', val)}
            />
            <span className="text-[8.5px] text-[#7A7A86] mt-0.5 whitespace-nowrap">Brillo</span>
          </div>
          <div className="flex flex-col items-center">
            <Knob
              label="Width"
              value={width}
              min={0}
              max={100}
              step={1}
              defaultValue={24}
              unit="%"
              size={42}
              color="#A855F7"
              onChange={(val) => handleMacroParam('width', val)}
            />
            <span className="text-[8.5px] text-[#7A7A86] mt-0.5 whitespace-nowrap">&gt;320 Hz</span>
          </div>
          <div className="flex flex-col items-center">
            <Knob
              label="Space"
              value={space}
              min={0}
              max={100}
              step={1}
              defaultValue={28}
              unit="%"
              size={42}
              color="#EC4899"
              onChange={(val) => handleMacroParam('space', val)}
            />
            <span className="text-[8.5px] text-[#7A7A86] mt-0.5 whitespace-nowrap">Pre-Delay</span>
          </div>
        </div>

        {/* Visual Auto-Adjustment Summary */}
        <div className="bg-[#121216] border border-[#2A2A34] rounded-lg p-2.5 flex-1 flex flex-col justify-center gap-1.5 min-h-[76px]">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#9A9AA6]">
              Resumen del Auto-Ajuste
            </span>
            {report && (
              <span className="text-[9.5px] font-mono text-[#67E8F9] truncate max-w-[180px]">
                Fuente: {report.sourceLabel}
              </span>
            )}
          </div>

          {report ? (
            <div className="flex flex-wrap gap-1.5">
              {report.summaryChips.map((chip, idx) => (
                <span
                  key={idx}
                  className="px-2 py-0.5 rounded-md bg-[#06B6D4]/12 border border-[#06B6D4]/35 text-[10px] font-semibold text-[#A5F3FC]"
                >
                  {chip}
                </span>
              ))}
            </div>
          ) : (
            <p className="text-[10.5px] text-[#7A7A86] leading-snug">
              {audioClip
                ? `Clip listo: "${audioClip.name}". Hacé clic en "Auto-Ajustar Mi Voz" para analizar ruido, graves, sibilancia, dinámica y aire.`
                : 'Grabá una toma vocal, arrastrá un WAV/MP3 o pulsá "Toma Demo" y luego "Auto-Ajustar Mi Voz".'}
            </p>
          )}
        </div>
      </div>
    </div>
  );
};
