import React, { useEffect, useState } from 'react';
import { Pause, Play, ShieldCheck, Sparkles, X } from 'lucide-react';
import { useStudioStore } from '../../store/useStudioStore';
import { audioEngine } from '../../audio/AudioEngine';
import { MASTERING_PRESET_INFO } from '../../audio/mastering/MasteringEngine';

export const MasteringModal: React.FC = () => {
  const open = useStudioStore((s) => s.showMasteringModal);
  const mastering = useStudioStore((s) => s.project.mastering);
  const isPlaying = useStudioStore((s) => s.isPlaying);
  const updateMastering = useStudioStore((s) => s.updateMastering);
  const setModal = useStudioStore((s) => s.setModal);
  const addToast = useStudioStore((s) => s.addToast);

  const [lufs, setLufs] = useState(-60);
  const [truePeak, setTruePeak] = useState(-60);
  const [grDb, setGrDb] = useState(0);
  const [autoTrimDb, setAutoTrimDb] = useState(0);

  useEffect(() => {
    if (!open) return;
    const id = window.setInterval(() => {
      const tel = audioEngine.getMasteringTelemetry();
      setLufs(tel.lufs);
      setTruePeak(tel.truePeakDb);
      setGrDb(tel.grDb ?? 0);
      setAutoTrimDb(tel.autoTrimDb ?? 0);
    }, 80);
    return () => window.clearInterval(id);
  }, [open]);

  if (!open) return null;

  const isMasterActive = mastering.enabled && !mastering.bypassAB;
  const inputTrimDb = mastering.inputTrimDb ?? 0;
  const autoHeadroom = mastering.autoHeadroom ?? true;

  const lufsNorm = Math.max(0, Math.min(100, ((lufs + 48) / 48) * 100));
  const peakNorm = Math.max(0, Math.min(100, ((truePeak + 48) / 51) * 100));
  const grNorm = Math.max(0, Math.min(100, (Math.abs(grDb) / 10) * 100));
  const grStatus =
    Math.abs(grDb) <= 2.5 ? 'Limpio' : Math.abs(grDb) <= 5.5 ? 'Controlado' : 'Intenso';

  return (
    <div
      className="fixed inset-0 bg-black/75 backdrop-blur-sm z-50 flex items-center justify-center p-2.5 sm:p-4"
      onClick={() => setModal('mastering', false)}
    >
      <div
        className="w-full max-w-2xl max-h-[90dvh] flex flex-col bg-[#1e232b] border border-[#3a4352] rounded-2xl shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 sm:px-6 py-3 sm:py-4 bg-gradient-to-b from-[#2b313c] to-[#202630] border-b border-[#12161c] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-[#ff7a1a]/18 border border-[#ff7a1a]/45 text-[#ff9138] flex items-center justify-center shrink-0">
              <Sparkles size={18} />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-extrabold text-white leading-tight">
                Masterización Transparente de Estudio
              </h2>
              <p className="text-[10.5px] sm:text-[11px] text-[#98a3b3] leading-snug">
                EQ de fase coherente + Auto-Headroom + Glue 110Hz SC + Limitador Lookahead 3.5 ms (-1.0 dBTP)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setModal('mastering', false)}
            className="p-1.5 rounded-lg text-[#9aa4b4] hover:text-white hover:bg-[#353d4a] shrink-0"
          >
            <X size={18} />
          </button>
        </div>

        <div className="p-4 sm:p-5 overflow-y-auto space-y-4">
          {/* Top preview controls: Play/Pause + A/B Original vs Master + Active toggle */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 bg-[#151920] border border-[#2a313e] rounded-xl p-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => (isPlaying ? audioEngine.pause() : audioEngine.play())}
                className="daw-btn-primary flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[#140a02] text-xs font-extrabold"
              >
                {isPlaying ? (
                  <Pause size={13} fill="currentColor" />
                ) : (
                  <Play size={13} fill="currentColor" />
                )}
                {isPlaying ? 'Pausar' : 'Preescuchar'}
              </button>

              <div className="flex items-center bg-[#0f1217] border border-[#28303e] rounded-lg p-0.5">
                <button
                  type="button"
                  onClick={() => updateMastering({ bypassAB: true })}
                  className={`px-2.5 sm:px-3 py-1 rounded-md text-[11px] sm:text-xs font-semibold transition-colors whitespace-nowrap ${
                    !isMasterActive
                      ? 'bg-[#323b4a] text-white'
                      : 'text-[#8e99aa] hover:text-white'
                  }`}
                >
                  A · Original
                </button>
                <button
                  type="button"
                  onClick={() => updateMastering({ enabled: true, bypassAB: false })}
                  className={`px-2.5 sm:px-3 py-1 rounded-md text-[11px] sm:text-xs font-bold transition-colors whitespace-nowrap ${
                    isMasterActive
                      ? 'bg-[#ff7a1a] text-[#140a02]'
                      : 'text-[#8e99aa] hover:text-white'
                  }`}
                >
                  B · Masterizado
                </button>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-[11px] text-[#98a3b3]">Estado:</span>
              <button
                type="button"
                onClick={() =>
                  updateMastering({ enabled: !mastering.enabled, bypassAB: false })
                }
                className={`px-2.5 py-1 rounded text-[10.5px] font-extrabold transition-colors ${
                  mastering.enabled
                    ? 'bg-[#7ce838]/18 text-[#9df564] border border-[#7ce838]/50'
                    : 'bg-[#252c36] text-[#98a3b3] border border-[#323b4a]'
                }`}
              >
                {mastering.enabled ? 'ACTIVO' : 'APAGADO'}
              </button>
            </div>
          </div>

          {/* 4 Mastering Preset Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {MASTERING_PRESET_INFO.map((p) => {
              const active = mastering.preset === p.id;
              return (
                <button
                  type="button"
                  key={p.id}
                  onClick={() =>
                    updateMastering({ preset: p.id, enabled: true, bypassAB: false })
                  }
                  style={{
                    borderColor: active ? p.color : '#2e3645',
                    backgroundColor: active ? `${p.color}18` : '#171b22',
                  }}
                  className="text-left p-3.5 rounded-xl border transition-all hover:bg-[#222833]"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-extrabold text-white">{p.name}</span>
                    <span
                      style={{
                        backgroundColor: p.color,
                        boxShadow: active ? `0 0 8px ${p.color}` : undefined,
                      }}
                      className={`w-2.5 h-2.5 rounded-full ${active ? 'opacity-100' : 'opacity-35'}`}
                    />
                  </div>
                  <div className="text-[10.5px] font-bold mt-0.5" style={{ color: p.color }}>
                    {p.tagline}
                  </div>
                  <p className="text-[10.5px] text-[#95a0b0] mt-1 leading-snug">{p.description}</p>
                </button>
              );
            })}
          </div>

          {/* Controls + 3 Live Meters */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-[#151920] border border-[#2a313e] rounded-xl p-4">
            <div className="space-y-3.5">
              {/* Intensity */}
              <div className="space-y-1.5">
                <div className="flex justify-between text-xs">
                  <span className="font-semibold text-white">Intensidad de Master</span>
                  <span className="font-mono text-[#ff9138] font-bold">
                    {mastering.intensity}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={mastering.intensity}
                  onChange={(e) =>
                    updateMastering({
                      intensity: parseInt(e.target.value, 10),
                      enabled: true,
                      bypassAB: false,
                    })
                  }
                  className="bl-slider bl-slider-accent w-full"
                />
                <div className="flex justify-between text-[9.5px] text-[#7f8a9c]">
                  <span>Sutil</span>
                  <span>Recomendado 65%</span>
                  <span>Máximo</span>
                </div>
              </div>

              {/* Manual Input Trim */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-white">Trim de Entrada</span>
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono text-[#cbd4e2] font-bold tabular-nums">
                      {inputTrimDb > 0 ? `+${inputTrimDb.toFixed(1)}` : inputTrimDb.toFixed(1)} dB
                    </span>
                    <button
                      type="button"
                      onClick={() => updateMastering({ inputTrimDb: 0 })}
                      className="px-1.5 py-0.5 rounded bg-[#232934] hover:bg-[#313948] border border-[#364050] text-[9px] font-mono font-bold text-[#9fb0c4]"
                      title="Restablecer a 0 dB"
                    >
                      0 dB
                    </button>
                  </div>
                </div>
                <input
                  type="range"
                  min={-6}
                  max={6}
                  step={0.5}
                  value={inputTrimDb}
                  onDoubleClick={() => updateMastering({ inputTrimDb: 0 })}
                  onChange={(e) =>
                    updateMastering({
                      inputTrimDb: parseFloat(e.target.value),
                      enabled: true,
                      bypassAB: false,
                    })
                  }
                  className="bl-slider w-full"
                />
              </div>

              {/* Auto-Headroom Anti-Saturation Toggle */}
              <button
                type="button"
                onClick={() =>
                  updateMastering({ autoHeadroom: !autoHeadroom })
                }
                className={`w-full px-3 py-2 rounded-lg border flex items-center justify-between text-[11px] font-bold transition-colors ${
                  autoHeadroom
                    ? 'bg-[#7ce838]/12 border-[#7ce838]/50 text-[#9df564]'
                    : 'bg-[#1f2530] border-[#313948] text-[#8e99aa] hover:text-white'
                }`}
              >
                <span className="flex items-center gap-1.5">
                  <ShieldCheck size={14} />
                  Auto-Headroom Anti-Saturación
                </span>
                <span className="font-mono text-[10px]">
                  {autoHeadroom
                    ? autoTrimDb < -0.1
                      ? `ON (${autoTrimDb.toFixed(1)} dB)`
                      : 'ON'
                    : 'OFF'}
                </span>
              </button>
            </div>

            {/* 3 Real-Time Studio Meters */}
            <div className="space-y-3 flex flex-col justify-center">
              <div>
                <div className="flex justify-between text-[10.5px] mb-1">
                  <span className="text-[#98a3b3]">Sonoridad (LUFS)</span>
                  <span className="font-mono text-white font-bold tabular-nums">
                    {lufs <= -59 ? '-∞' : lufs.toFixed(1)} LUFS
                  </span>
                </div>
                <div className="h-2 bg-[#0f1217] border border-[#252c38] rounded-full overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-[#7ce838] via-[#ffb020] to-[#ff7a1a] transition-all duration-75"
                    style={{ width: `${lufsNorm}%` }}
                  />
                </div>
              </div>

              <div>
                <div className="flex justify-between text-[10.5px] mb-1">
                  <span className="text-[#98a3b3]">True Peak (techo -1.0 dBTP)</span>
                  <span
                    className={`font-mono font-bold tabular-nums ${
                      truePeak > -0.9 ? 'text-[#ff6a5c]' : 'text-[#7ce838]'
                    }`}
                  >
                    {truePeak <= -59 ? '-∞' : truePeak.toFixed(1)} dBTP
                  </span>
                </div>
                <div className="h-2 bg-[#0f1217] border border-[#252c38] rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#38bdf8] transition-all duration-75"
                    style={{ width: `${peakNorm}%` }}
                  />
                </div>
              </div>

              <div>
                <div className="flex justify-between text-[10.5px] mb-1">
                  <span className="text-[#98a3b3]">Reducción Dinámica (GR)</span>
                  <span className="font-mono font-bold tabular-nums text-[#ffd27a]">
                    {grDb <= -0.05 ? `${grDb.toFixed(1)} dB` : '0.0 dB'} · {grStatus}
                  </span>
                </div>
                <div className="h-2 bg-[#0f1217] border border-[#252c38] rounded-full overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-[#7ce838] to-[#ffb020] transition-all duration-75"
                    style={{ width: `${grNorm}%` }}
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                updateMastering({ enabled: false, bypassAB: false });
                setModal('mastering', false);
                addToast('Masterización desactivada', 'info');
              }}
              className="daw-btn px-4 py-2 rounded-lg text-xs font-semibold text-[#d8e0eb]"
            >
              Desactivar
            </button>
            <button
              type="button"
              onClick={() => {
                updateMastering({ enabled: true, bypassAB: false });
                setModal('mastering', false);
                const label =
                  MASTERING_PRESET_INFO.find((p) => p.id === mastering.preset)?.name ??
                  mastering.preset;
                addToast(`Master "${label}" aplicado (anti-saturación activo)`, 'success');
              }}
              className="daw-btn-primary px-5 py-2 rounded-lg text-xs font-extrabold text-[#140a02]"
            >
              Aplicar Master
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
