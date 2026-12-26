import React, { useEffect, useState } from 'react';
import { Pause, Play, Sparkles, X } from 'lucide-react';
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

  useEffect(() => {
    if (!open) return;
    const id = window.setInterval(() => {
      const tel = audioEngine.getMasteringTelemetry();
      setLufs(tel.lufs);
      setTruePeak(tel.truePeakDb);
    }, 80);
    return () => window.clearInterval(id);
  }, [open]);

  if (!open) return null;

  const isMasterActive = mastering.enabled && !mastering.bypassAB;
  const lufsNorm = Math.max(0, Math.min(100, ((lufs + 48) / 48) * 100));
  const peakNorm = Math.max(0, Math.min(100, ((truePeak + 48) / 51) * 100));

  return (
    <div
      className="fixed inset-0 bg-black/75 backdrop-blur-sm z-50 flex items-center justify-center p-4"
      onClick={() => setModal('mastering', false)}
    >
      <div
        className="w-full max-w-2xl bg-[#1A1A1E] border border-[#32323C] rounded-2xl shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-[#2A2A30] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-[#F12C18]/20 text-[#F12C18] flex items-center justify-center">
              <Sparkles size={18} />
            </div>
            <div>
              <h2 className="text-base font-bold text-white">Masterización Gratuita Integrada</h2>
              <p className="text-[11.5px] text-[#9A9AA6]">
                EQ multibanda + saturación armónica + imagen estéreo + limitador brickwall (-14 LUFS / -1 dBTP)
              </p>
            </div>
          </div>
          <button
            onClick={() => setModal('mastering', false)}
            className="p-1.5 rounded-lg text-[#9A9AA6] hover:text-white hover:bg-[#2A2A32]"
          >
            <X size={18} />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {/* Top preview controls: Play/Pause + A/B Original vs Master */}
          <div className="flex flex-wrap items-center justify-between gap-3 bg-[#141418] border border-[#2A2A30] rounded-xl p-3">
            <div className="flex items-center gap-2">
              <button
                onClick={() => (isPlaying ? audioEngine.pause() : audioEngine.play())}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#F12C18] hover:bg-[#FF3E29] text-white text-xs font-bold transition-colors"
              >
                {isPlaying ? <Pause size={13} fill="currentColor" /> : <Play size={13} fill="currentColor" />}
                {isPlaying ? 'Pausar' : 'Preescuchar'}
              </button>

              <div className="flex items-center bg-[#222228] border border-[#30303A] rounded-lg p-0.5">
                <button
                  onClick={() => updateMastering({ bypassAB: true })}
                  className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors ${
                    !isMasterActive
                      ? 'bg-[#383844] text-white'
                      : 'text-[#9A9AA6] hover:text-white'
                  }`}
                >
                  A · Original
                </button>
                <button
                  onClick={() => updateMastering({ enabled: true, bypassAB: false })}
                  className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors ${
                    isMasterActive
                      ? 'bg-[#F12C18] text-white'
                      : 'text-[#9A9AA6] hover:text-white'
                  }`}
                >
                  B · Masterizado
                </button>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-[11px] text-[#9A9AA6]">Estado:</span>
              <button
                onClick={() =>
                  updateMastering({ enabled: !mastering.enabled, bypassAB: false })
                }
                className={`px-2.5 py-1 rounded text-[11px] font-bold transition-colors ${
                  mastering.enabled
                    ? 'bg-[#10B981]/20 text-[#34D399] border border-[#10B981]/40'
                    : 'bg-[#2A2A32] text-[#9A9AA6]'
                }`}
              >
                {mastering.enabled ? 'ACTIVO' : 'APAGADO'}
              </button>
            </div>
          </div>

          {/* 4 Mastering Preset Cards */}
          <div className="grid grid-cols-2 gap-3">
            {MASTERING_PRESET_INFO.map((p) => {
              const active = mastering.preset === p.id;
              return (
                <button
                  key={p.id}
                  onClick={() =>
                    updateMastering({ preset: p.id, enabled: true, bypassAB: false })
                  }
                  style={{
                    borderColor: active ? p.color : '#2F2F38',
                    backgroundColor: active ? `${p.color}18` : '#222228',
                  }}
                  className="text-left p-4 rounded-xl border transition-all hover:bg-[#2A2A34]"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-bold text-white">{p.name}</span>
                    <span
                      style={{ backgroundColor: p.color }}
                      className={`w-2.5 h-2.5 rounded-full ${active ? 'opacity-100' : 'opacity-40'}`}
                    />
                  </div>
                  <div className="text-[11px] font-semibold mt-1" style={{ color: p.color }}>
                    {p.tagline}
                  </div>
                  <p className="text-[11px] text-[#9A9AA6] mt-1 leading-snug">{p.description}</p>
                </button>
              );
            })}
          </div>

          {/* Intensity + Real-time LUFS / True Peak Meters */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-[#141418] border border-[#2A2A30] rounded-xl p-4">
            <div className="space-y-2">
              <div className="flex justify-between text-xs">
                <span className="font-semibold text-white">Intensidad de Master</span>
                <span className="font-mono text-[#F12C18] font-bold">{mastering.intensity}%</span>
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
              <div className="flex justify-between text-[10px] text-[#7A7A86]">
                <span>Sutil</span>
                <span>Objetivo -14 LUFS</span>
                <span>Máximo</span>
              </div>
            </div>

            <div className="space-y-2.5">
              <div>
                <div className="flex justify-between text-[10.5px] mb-1">
                  <span className="text-[#9A9AA6]">Sonoridad (LUFS)</span>
                  <span className="font-mono text-white">
                    {lufs <= -59 ? '-∞' : lufs.toFixed(1)} LUFS
                  </span>
                </div>
                <div className="h-2 bg-[#23232A] rounded-full overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-[#10B981] via-[#F59E0B] to-[#F12C18] transition-all duration-75"
                    style={{ width: `${lufsNorm}%` }}
                  />
                </div>
              </div>
              <div>
                <div className="flex justify-between text-[10.5px] mb-1">
                  <span className="text-[#9A9AA6]">True Peak (techo -1.0 dBTP)</span>
                  <span
                    className={`font-mono ${truePeak > -0.8 ? 'text-[#FF5A4A]' : 'text-white'}`}
                  >
                    {truePeak <= -59 ? '-∞' : truePeak.toFixed(1)} dBTP
                  </span>
                </div>
                <div className="h-2 bg-[#23232A] rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#3B82F6] transition-all duration-75"
                    style={{ width: `${peakNorm}%` }}
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button
              onClick={() => {
                updateMastering({ enabled: false, bypassAB: false });
                setModal('mastering', false);
                addToast('Masterización desactivada', 'info');
              }}
              className="px-4 py-2 rounded-lg text-xs font-semibold bg-[#26262F] hover:bg-[#32323E] text-[#D8D8E2]"
            >
              Desactivar
            </button>
            <button
              onClick={() => {
                updateMastering({ enabled: true, bypassAB: false });
                setModal('mastering', false);
                const label =
                  MASTERING_PRESET_INFO.find((p) => p.id === mastering.preset)?.name ??
                  mastering.preset;
                addToast(`Master "${label}" aplicado al bus principal`, 'success');
              }}
              className="px-5 py-2 rounded-lg text-xs font-bold bg-[#F12C18] hover:bg-[#FF3E29] text-white"
            >
              Aplicar Master
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
