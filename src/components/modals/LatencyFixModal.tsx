import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Headphones,
  Mic,
  RefreshCw,
  RotateCcw,
  Timer,
  X,
} from 'lucide-react';
import { useStudioStore } from '../../store/useStudioStore';
import { audioEngine } from '../../audio/AudioEngine';
import type {
  LatencyCalibrationProgress,
  LatencyCalibrationResult,
  LatencyHardwareInfo,
} from '../../audio/LatencyCalibrator';
import { clamp } from '../../utils/music';

const HARDWARE_PRESETS: { label: string; ms: number; hint: string }[] = [
  { label: 'Interfaz USB', ms: 20, hint: 'Baja latencia' },
  { label: 'Mic PC / Laptop', ms: 75, hint: 'Típico integrado' },
  { label: 'Auric. Cable', ms: 105, hint: 'Estándar TRRS/USB' },
  { label: 'Bluetooth', ms: 220, hint: 'Delay inalámbrico' },
];

export const LatencyFixModal: React.FC = () => {
  const open = useStudioStore((s) => s.showLatencyModal);
  const recordingLatencyMs = useStudioStore((s) => s.recordingLatencyMs);
  const lowLatencyMonitor = useStudioStore((s) => s.lowLatencyMonitor);
  const selectedClipId = useStudioStore((s) => s.selectedClipId);
  const clips = useStudioStore((s) => s.project.clips);

  const setModal = useStudioStore((s) => s.setModal);
  const setRecordingLatencyMs = useStudioStore((s) => s.setRecordingLatencyMs);
  const setLowLatencyMonitor = useStudioStore((s) => s.setLowLatencyMonitor);
  const realignClipLatency = useStudioStore((s) => s.realignClipLatency);
  const addToast = useStudioStore((s) => s.addToast);

  const [calibrating, setCalibrating] = useState(false);
  const [progress, setProgress] = useState<LatencyCalibrationProgress | null>(null);
  const [result, setResult] = useState<LatencyCalibrationResult | null>(null);
  const [hwInfo, setHwInfo] = useState<LatencyHardwareInfo>(() =>
    audioEngine.getHardwareLatencyInfo()
  );

  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!open) return;
    setHwInfo(audioEngine.getHardwareLatencyInfo());
    const id = window.setInterval(() => {
      setHwInfo(audioEngine.getHardwareLatencyInfo());
    }, 800);
    return () => {
      window.clearInterval(id);
      if (abortRef.current) {
        abortRef.current.abort();
        abortRef.current = null;
      }
    };
  }, [open]);

  if (!open) return null;

  const selectedAudioClip = clips.find(
    (c) => c.id === selectedClipId && c.type === 'audio' && c.audioBufferId
  );

  const handleClose = () => {
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    setCalibrating(false);
    setModal('latency', false);
  };

  const handleStartTest = async () => {
    if (calibrating) {
      abortRef.current?.abort();
      abortRef.current = null;
      setCalibrating(false);
      setProgress(null);
      return;
    }

    const controller = new AbortController();
    abortRef.current = controller;
    setCalibrating(true);
    setResult(null);
    setProgress({
      progress: 0,
      pulseIndex: 0,
      totalPulses: 5,
      micLevel: 0,
      status: 'Solicitando micrófono...',
    });

    try {
      const res = await audioEngine.runLatencyCalibration((p) => {
        setProgress(p);
      }, controller.signal);
      setHwInfo(audioEngine.getHardwareLatencyInfo());
      if (res.reason !== 'aborted') {
        setResult(res);
      }
      if (res.ok) {
        setRecordingLatencyMs(res.measuredMs);
        addToast(`Latencia calibrada: ${res.measuredMs} ms`, 'success');
      }
    } catch (err) {
      console.error('Error en calibración de latencia:', err);
      setResult({
        ok: false,
        measuredMs: 0,
        confidence: 0,
        pulsesDetected: 0,
        totalPulses: 5,
        pulseLagsMs: [],
        peakMicLevel: 0,
        reason: 'no-mic',
        message: 'Ocurrió un error inesperado al medir el micrófono. Usá el ajuste manual.',
      });
    } finally {
      abortRef.current = null;
      setCalibrating(false);
      setProgress(null);
    }
  };

  const nudge = (delta: number) => {
    setRecordingLatencyMs(clamp(recordingLatencyMs + delta, -150, 400));
  };

  const handleRealignClip = () => {
    if (!selectedAudioClip) return;
    const prev = selectedAudioClip.appliedLatencyMs ?? 0;
    if (prev === recordingLatencyMs) {
      addToast('Ese clip ya tiene esa compensación aplicada', 'info');
      return;
    }
    realignClipLatency(selectedAudioClip.id, recordingLatencyMs);
    addToast(
      `Clip "${selectedAudioClip.name}" re-alineado a ${recordingLatencyMs} ms`,
      'success'
    );
  };

  const activePulse = progress?.pulseIndex ?? 0;
  const pct = Math.round((progress?.progress ?? 0) * 100);
  const micPct = Math.round((progress?.micLevel ?? 0) * 100);

  return (
    <div
      className="fixed inset-0 bg-black/75 backdrop-blur-sm z-50 flex items-center justify-center p-2.5 sm:p-4"
      onClick={handleClose}
    >
      <div
        className="w-full max-w-2xl max-h-[90dvh] overflow-y-auto bg-[#1A1A1E] border border-[#32323C] rounded-2xl shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 sm:px-5 py-3 sm:py-3.5 border-b border-[#2A2A30] flex items-center justify-between gap-2 sticky top-0 bg-[#1A1A1E] z-10">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-[#06B6D4]/20 text-[#22D3EE] flex items-center justify-center border border-[#06B6D4]/30 shrink-0">
              <Timer size={18} />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-white flex flex-wrap items-center gap-1.5">
                <span>Calibración de Latencia</span>
                <span className="px-1.5 py-0.5 rounded bg-[#121214] border border-[#2E2E38] font-mono text-[10px] text-[#22D3EE]">
                  {recordingLatencyMs > 0 ? `+${recordingLatencyMs}` : recordingLatencyMs} ms
                </span>
              </h2>
              <p className="text-[10.5px] sm:text-[11px] text-[#9A9AA6] leading-snug">
                Alineá automáticamente tus tomas vocales al ritmo y eliminá el eco en auriculares
              </p>
            </div>
          </div>
          <button
            onClick={handleClose}
            className="p-1.5 rounded-lg text-[#9A9AA6] hover:text-white hover:bg-[#2A2A32] shrink-0"
          >
            <X size={17} />
          </button>
        </div>

        <div className="p-3.5 sm:p-4 space-y-3">
          {/* BLOCK 1: Automatic Acoustic Loopback Test */}
          <div className="bg-[#141418] border border-[#2A2A30] rounded-xl p-3 space-y-2.5">
            <div className="flex flex-wrap sm:flex-nowrap items-start justify-between gap-3">
              <div className="min-w-0">
                <h3 className="text-xs font-bold text-white flex items-center gap-1.5">
                  <Mic size={13} className="text-[#F12C18]" />
                  1. Prueba Automática Acústica (5 clics)
                </h3>
                <ol className="mt-1.5 text-[11px] text-[#9A9AA6] space-y-0.5 list-decimal list-inside leading-snug">
                  <li>Acercá tus auriculares o parlantes al micrófono (volumen medio).</li>
                  <li>Mantené silencio durante 3 segundos mientras suenan los 5 pulsos.</li>
                  <li>El motor mide la correlación exacta a nivel de sample y compensa tus tomas.</li>
                </ol>
              </div>
              <button
                onClick={handleStartTest}
                className={`shrink-0 w-full sm:w-auto justify-center px-3.5 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all ${
                  calibrating
                    ? 'bg-[#2E2E38] hover:bg-[#3A3A46] text-[#FFA096] border border-[#F12C18]/50'
                    : 'bg-[#F12C18] hover:bg-[#FF3E29] text-white shadow-sm'
                }`}
              >
                <Activity size={13} />
                {calibrating ? 'Cancelar' : 'Iniciar Prueba Automática'}
              </button>
            </div>

            {/* Live progress bar & 5 pulse dots (only while calibrating) */}
            {calibrating && progress && (
              <div className="space-y-1.5 pt-0.5">
                <div className="flex items-center justify-between text-[10.5px]">
                  <span className="text-[#D8D8E2] font-medium">
                    {progress?.status ?? 'Listo'}
                  </span>
                  <div className="flex items-center gap-1.5">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <span
                        key={n}
                        className={`w-4 h-4 rounded-full text-[9px] font-mono font-bold flex items-center justify-center transition-all ${
                          n <= activePulse
                            ? 'bg-[#22D3EE] text-[#082F38] shadow-[0_0_8px_rgba(34,211,238,0.6)]'
                            : 'bg-[#24242C] text-[#666672]'
                        }`}
                      >
                        {n}
                      </span>
                    ))}
                    <span className="font-mono text-[#9A9AA6] ml-1 w-8 text-right">{pct}%</span>
                  </div>
                </div>
                <div className="h-1.5 bg-[#23232A] rounded-full overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-[#F12C18] to-[#22D3EE] transition-all duration-75"
                    style={{ width: `${pct}%` }}
                  />
                </div>
                {calibrating && (
                  <div className="flex items-center gap-2 text-[10px] text-[#8E8E9A]">
                    <span>Nivel mic:</span>
                    <div className="flex-1 h-1.5 bg-[#23232A] rounded-full overflow-hidden">
                      <div
                        className="h-full bg-[#10B981] transition-all duration-75"
                        style={{ width: `${Math.min(100, micPct * 1.4)}%` }}
                      />
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Result feedback banner */}
            {result && (
              <div
                className={`rounded-lg border px-3 py-2 flex items-start gap-2 text-[11px] leading-snug ${
                  result.ok
                    ? 'bg-[#0F261F] border-[#10B981]/50 text-[#6EE7B7]'
                    : 'bg-[#2A2012] border-[#F59E0B]/50 text-[#FDE68A]'
                }`}
              >
                {result.ok ? (
                  <CheckCircle2 size={14} className="shrink-0 mt-0.5 text-[#34D399]" />
                ) : (
                  <AlertTriangle size={14} className="shrink-0 mt-0.5 text-[#FBBF24]" />
                )}
                <div className="space-y-0.5">
                  <div>{result.message}</div>
                  {result.ok && result.pulseLagsMs.length > 0 && (
                    <div className="text-[10px] font-mono opacity-85">
                      Pulsos válidos: {result.pulseLagsMs.map((v) => `${v}ms`).join(' · ')}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* BLOCK 2: Manual Fine-Tune & Hardware Presets */}
          <div className="bg-[#141418] border border-[#2A2A30] rounded-xl p-3 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-bold text-white">
                2. Ajuste Manual de Compensación
              </h3>
              <button
                onClick={() => setRecordingLatencyMs(0)}
                className="flex items-center gap-1 px-2 py-1 rounded text-[10.5px] font-semibold bg-[#22222A] hover:bg-[#2E2E38] text-[#B8B8C4] hover:text-white transition-colors"
              >
                <RotateCcw size={11} /> Restablecer
              </button>
            </div>

            <div className="flex items-center gap-3">
              <div className="w-24 text-center bg-[#101014] border border-[#2C2C36] rounded-lg py-1.5 shrink-0">
                <div className="text-lg font-mono font-extrabold text-[#22D3EE] tabular-nums leading-none">
                  {recordingLatencyMs > 0 ? `+${recordingLatencyMs}` : recordingLatencyMs}
                </div>
                <div className="text-[9px] text-[#7A7A86] font-semibold uppercase tracking-wider mt-0.5">
                  ms offset
                </div>
              </div>
              <div className="flex-1 space-y-1.5">
                <input
                  type="range"
                  min={-150}
                  max={400}
                  step={1}
                  value={recordingLatencyMs}
                  onChange={(e) => setRecordingLatencyMs(parseInt(e.target.value, 10))}
                  aria-label="Offset de latencia en milisegundos"
                  className="bl-slider bl-slider-accent w-full"
                />
                <div className="flex justify-between text-[9.5px] font-mono text-[#7A7A86]">
                  <span>-150 ms (adelantar)</span>
                  <span>0 ms</span>
                  <span>+400 ms (retraso mic)</span>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1">
                {[-10, -5, -1, 1, 5, 10].map((d) => (
                  <button
                    key={d}
                    onClick={() => nudge(d)}
                    className="px-2 py-1 rounded bg-[#22222A] hover:bg-[#30303B] border border-[#2E2E38] text-[10.5px] font-mono font-semibold text-[#D8D8E2] hover:text-white transition-colors"
                  >
                    {d > 0 ? `+${d}` : d}
                  </button>
                ))}
              </div>
              <span className="text-[10px] text-[#8E8E9A]">
                Positivo recorta el silencio inicial para alinear tu voz al beat.
              </span>
            </div>

            {/* Hardware quick presets */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-0.5">
              {HARDWARE_PRESETS.map((p) => {
                const active = recordingLatencyMs === p.ms;
                return (
                  <button
                    key={p.label}
                    onClick={() => setRecordingLatencyMs(p.ms)}
                    className={`px-2.5 py-2 rounded-lg border text-left transition-all ${
                      active
                        ? 'bg-[#06B6D4]/18 border-[#06B6D4] text-white'
                        : 'bg-[#1D1D24] border-[#2C2C36] text-[#C4C4CE] hover:bg-[#26262F] hover:text-white'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[10.5px] font-bold truncate">{p.label}</span>
                      <span className="text-[10px] font-mono text-[#22D3EE] shrink-0">
                        {p.ms}ms
                      </span>
                    </div>
                    <div className="text-[9.5px] text-[#7A7A86] mt-0.5">{p.hint}</div>
                  </button>
                );
              })}
            </div>

            {/* Retroactive selected clip realignment */}
            {selectedAudioClip && (
              <div className="flex flex-wrap items-center justify-between gap-2 bg-[#1A1A22] border border-[#2F2F3C] rounded-lg px-3 py-2">
                <div className="text-[11px] text-[#C4C4CE] min-w-0 truncate">
                  Clip seleccionado:{' '}
                  <span className="font-semibold text-white">{selectedAudioClip.name}</span>
                  <span className="ml-1.5 font-mono text-[10px] text-[#8E8E9A]">
                    (actual: {selectedAudioClip.appliedLatencyMs ?? 0} ms)
                  </span>
                </div>
                <button
                  onClick={handleRealignClip}
                  className="shrink-0 flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#06B6D4] hover:bg-[#22D3EE] text-[#082F38] text-[10.5px] font-extrabold transition-colors"
                >
                  <RefreshCw size={11} />
                  Re-alinear clip a {recordingLatencyMs} ms
                </button>
              </div>
            )}
          </div>

          {/* BLOCK 3: Direct Monitoring Toggle + Hardware Telemetry */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="bg-[#141418] border border-[#2A2A30] rounded-xl p-3 flex flex-col justify-between gap-2">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-2">
                  <Headphones size={15} className="text-[#10B981] shrink-0 mt-0.5" />
                  <div>
                    <div className="text-xs font-bold text-white">
                      Monitoreo Directo (Baja Latencia)
                    </div>
                    <p className="text-[10.5px] text-[#9A9AA6] mt-0.5 leading-snug">
                      Evita el eco en auriculares salteando PitchTune y FX pesados al escuchar tu voz en vivo. Al reproducir o exportar se aplican todos los efectos.
                    </p>
                  </div>
                </div>
                <button
                  role="switch"
                  aria-checked={lowLatencyMonitor}
                  onClick={() => setLowLatencyMonitor(!lowLatencyMonitor)}
                  className={`w-10 h-5 rounded-full p-0.5 transition-colors shrink-0 ${
                    lowLatencyMonitor ? 'bg-[#10B981]' : 'bg-[#32323D]'
                  }`}
                >
                  <span
                    className={`block w-4 h-4 rounded-full bg-white shadow transition-transform ${
                      lowLatencyMonitor ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>
            </div>

            <div className="bg-[#141418] border border-[#2A2A30] rounded-xl p-3 space-y-2">
              <div className="text-xs font-bold text-white">Diagnóstico de Hardware</div>
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="bg-[#1D1D24] border border-[#2B2B34] rounded-lg py-1.5 px-1">
                  <div className="text-[11px] font-mono font-bold text-white">
                    {(hwInfo.sampleRate / 1000).toFixed(1)} kHz
                  </div>
                  <div className="text-[9px] text-[#7A7A86]">Sample Rate</div>
                </div>
                <div className="bg-[#1D1D24] border border-[#2B2B34] rounded-lg py-1.5 px-1">
                  <div className="text-[11px] font-mono font-bold text-white">
                    {hwInfo.baseLatencyMs} ms
                  </div>
                  <div className="text-[9px] text-[#7A7A86]">Base navegador</div>
                </div>
                <div className="bg-[#1D1D24] border border-[#2B2B34] rounded-lg py-1.5 px-1">
                  <div className="text-[11px] font-mono font-bold text-white">
                    {hwInfo.outputLatencyMs} ms
                  </div>
                  <div className="text-[9px] text-[#7A7A86]">Salida audio</div>
                </div>
              </div>
              <p className="text-[10px] text-[#8E8E9A] leading-snug">
                Consejo: usá auriculares con cable para evitar los ~180–250 ms extra de Bluetooth.
              </p>
            </div>
          </div>

          <div className="flex justify-end">
            <button
              onClick={handleClose}
              className="px-5 py-1.5 rounded-lg text-xs font-bold bg-[#F12C18] hover:bg-[#FF3E29] text-white transition-colors"
            >
              Listo
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
