import React, { useEffect, useState } from 'react';
import { Plus, Sparkles, Trash2, Volume2 } from 'lucide-react';
import type { DrumKitId, KickStyleId, Track } from '../../types/studio';
import { useStudioStore } from '../../store/useStudioStore';
import {
  DRUM_GROOVE_PRESETS,
  DRUM_KITS,
  DRUM_PATTERN_IDS,
  KICK_STYLES,
} from '../../audio/instruments/DrumEngine';
import { audioEngine } from '../../audio/AudioEngine';

export const DrumMachineView: React.FC<{ track: Track }> = ({ track }) => {
  const isPlaying = useStudioStore((s) => s.isPlaying);
  const setDrumKit = useStudioStore((s) => s.setDrumKit);
  const setDrumKickStyle = useStudioStore((s) => s.setDrumKickStyle);
  const applyDrumGroovePreset = useStudioStore((s) => s.applyDrumGroovePreset);
  const setDrumActivePattern = useStudioStore((s) => s.setDrumActivePattern);
  const toggleDrumStep = useStudioStore((s) => s.toggleDrumStep);
  const clearDrumPattern = useStudioStore((s) => s.clearDrumPattern);
  const updateDrumSound = useStudioStore((s) => s.updateDrumSound);
  const insertDrumClipAtPlayhead = useStudioStore((s) => s.insertDrumClipAtPlayhead);
  const addToast = useStudioStore((s) => s.addToast);

  const [currentStep, setCurrentStep] = useState(-1);

  useEffect(() => {
    if (!isPlaying) {
      setCurrentStep(-1);
      return;
    }
    return audioEngine.subscribePlayhead((beat) => {
      setCurrentStep(Math.floor(beat / 0.25) % 16);
    });
  }, [isPlaying]);

  const dm = track.drumMachine;
  const activePat = dm.patterns[dm.activePattern];
  const activeKick = dm.kickStyle || KICK_STYLES[0].id;

  return (
    <div className="h-full bg-[#121216] flex flex-col">
      {/* Top bar: Kit, 10 Kicks, Groove Presets, Pattern A-H, Insert/Clear */}
      <div className="px-3 py-1.5 bg-gradient-to-b from-[#1d1d26] to-[#16161d] border-b border-[#2A2A34] flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1">
            <span className="text-[10.5px] font-bold text-[#9A9AA6]">Kit:</span>
            <select
              value={dm.kit}
              onChange={(e) => setDrumKit(track.id, e.target.value as DrumKitId)}
              className="bg-[#0f0f14] border border-[#30303E] rounded-md px-2 py-0.5 text-[11px] font-semibold text-white outline-none cursor-pointer"
            >
              {DRUM_KITS.map((k) => (
                <option key={k.id} value={k.id}>
                  {k.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-1">
            <span className="text-[10.5px] font-bold text-[#F59E0B]">Kick:</span>
            <select
              value={activeKick}
              onChange={(e) => {
                const next = e.target.value as KickStyleId;
                setDrumKickStyle(track.id, next);
                audioEngine.triggerLiveDrum(track.id, 'kick');
              }}
              className="bg-[#0f0f14] border border-[#F59E0B]/45 rounded-md px-2 py-0.5 text-[11px] font-semibold text-white outline-none cursor-pointer"
            >
              {KICK_STYLES.map((k) => (
                <option key={k.id} value={k.id}>
                  {k.name} ({k.tag})
                </option>
              ))}
            </select>
            <button
              onClick={() => audioEngine.triggerLiveDrum(track.id, 'kick')}
              title="Escuchar Kick seleccionado"
              className="p-1 rounded bg-[#F59E0B]/20 hover:bg-[#F59E0B] text-[#F59E0B] hover:text-[#121214] transition-colors"
            >
              <Volume2 size={11} />
            </button>
          </div>

          <div className="flex items-center gap-1">
            <Sparkles size={11} className="text-[#06B6D4]" />
            <select
              defaultValue=""
              onChange={(e) => {
                const id = e.target.value;
                if (!id) return;
                const preset = DRUM_GROOVE_PRESETS.find((g) => g.id === id);
                if (!preset) return;
                applyDrumGroovePreset(
                  track.id,
                  dm.activePattern,
                  preset.pattern,
                  preset.recommendedKit
                );
                addToast(`Groove "${preset.name}" cargado en Patrón ${dm.activePattern}`, 'success');
                e.target.value = '';
              }}
              className="bg-[#0f0f14] border border-[#06B6D4]/40 rounded-md px-2 py-0.5 text-[11px] font-semibold text-[#67E8F9] outline-none cursor-pointer"
            >
              <option value="" className="bg-[#18181f]">
                Cargar Groove...
              </option>
              {DRUM_GROOVE_PRESETS.map((g) => (
                <option key={g.id} value={g.id} className="bg-[#18181f] text-white">
                  {g.name}
                </option>
              ))}
            </select>
          </div>

          <div className="h-4 w-px bg-[#2A2A34]" />

          <div className="flex items-center gap-0.5">
            {DRUM_PATTERN_IDS.map((pid) => (
              <button
                key={pid}
                onClick={() => setDrumActivePattern(track.id, pid)}
                className={`w-5 h-5 rounded text-[10px] font-mono font-bold transition-colors ${
                  dm.activePattern === pid
                    ? 'bg-[#F12C18] text-white shadow-[0_0_8px_rgba(241,44,24,0.45)]'
                    : 'bg-[#23232D] text-[#9A9AA6] hover:text-white'
                }`}
              >
                {pid}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            onClick={() => clearDrumPattern(track.id, dm.activePattern)}
            className="flex items-center gap-1 px-2 py-1 rounded-md bg-[#23232B] hover:bg-[#32323E] text-[10.5px] font-semibold text-[#D8D8E2]"
          >
            <Trash2 size={11} /> Limpiar
          </button>
          <button
            onClick={() => insertDrumClipAtPlayhead(track.id)}
            className="flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#F59E0B] hover:bg-[#FBBF24] text-[#121214] text-[10.5px] font-extrabold transition-colors"
          >
            <Plus size={12} /> Insertar {dm.activePattern}
          </button>
        </div>
      </div>

      {/* 16-step sequencer grid */}
      <div className="flex-1 overflow-auto px-3 py-2">
        <div className="min-w-[780px] space-y-1">
          {dm.sounds.map((sound) => {
            const row = activePat[sound.id] || new Array(16).fill(false);
            const isKick = sound.id === 'kick';
            return (
              <div key={sound.id} className="flex items-center gap-1.5">
                {/* Sound controls */}
                <div
                  className={`w-[260px] shrink-0 flex items-center gap-1.5 border rounded-md px-2 py-1 ${
                    isKick
                      ? 'bg-[#211b18] border-[#F59E0B]/35'
                      : 'bg-[#191920] border-[#292934]'
                  }`}
                >
                  <button
                    onClick={() => audioEngine.triggerLiveDrum(track.id, sound.id)}
                    title={`Probar ${sound.name}`}
                    className={`p-1 rounded transition-colors ${
                      isKick
                        ? 'bg-[#F59E0B]/20 hover:bg-[#F59E0B] text-[#F59E0B] hover:text-[#121214]'
                        : 'bg-[#262631] hover:bg-[#F59E0B] hover:text-[#121214] text-[#D8D8E2]'
                    }`}
                  >
                    <Volume2 size={10} />
                  </button>
                  <span className="text-[10px] font-bold text-white w-11 truncate">
                    {sound.shortName}
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={1.4}
                    step={0.02}
                    value={sound.volume}
                    onChange={(e) =>
                      updateDrumSound(track.id, sound.id, { volume: parseFloat(e.target.value) })
                    }
                    title={`Volumen: ${Math.round(sound.volume * 100)}%`}
                    className="bl-slider w-12"
                  />
                  <input
                    type="range"
                    min={-1}
                    max={1}
                    step={0.05}
                    value={sound.pan}
                    onChange={(e) =>
                      updateDrumSound(track.id, sound.id, { pan: parseFloat(e.target.value) })
                    }
                    title={`Paneo: ${sound.pan.toFixed(2)}`}
                    className="bl-slider w-10"
                  />
                  <input
                    type="range"
                    min={-12}
                    max={12}
                    step={1}
                    value={sound.pitch}
                    onChange={(e) =>
                      updateDrumSound(track.id, sound.id, { pitch: parseInt(e.target.value, 10) })
                    }
                    title={`Pitch: ${sound.pitch} st`}
                    className="bl-slider w-10"
                  />
                  <button
                    onClick={() => updateDrumSound(track.id, sound.id, { muted: !sound.muted })}
                    className={`w-4 h-4 rounded text-[8.5px] font-bold ${
                      sound.muted ? 'bg-[#F59E0B] text-black' : 'bg-[#282834] text-[#8E8E9A]'
                    }`}
                  >
                    M
                  </button>
                  <button
                    onClick={() => updateDrumSound(track.id, sound.id, { solo: !sound.solo })}
                    className={`w-4 h-4 rounded text-[8.5px] font-bold ${
                      sound.solo ? 'bg-[#3B82F6] text-white' : 'bg-[#282834] text-[#8E8E9A]'
                    }`}
                  >
                    S
                  </button>
                </div>

                {/* 16 steps */}
                <div className="flex-1 grid grid-cols-16 gap-1">
                  {row.map((on, stepIdx) => {
                    const isBeatGroup = Math.floor(stepIdx / 4) % 2 === 1;
                    const isNow = stepIdx === currentStep;
                    const activeClass = isKick
                      ? 'bg-gradient-to-b from-[#FBBF24] to-[#D97706] border-[#FDE68A] shadow-[0_0_10px_rgba(245,158,11,0.42)]'
                      : 'bg-gradient-to-b from-[#FF4C39] to-[#D9200E] border-[#FF8577] shadow-[0_0_10px_rgba(241,44,24,0.4)]';
                    return (
                      <button
                        key={stepIdx}
                        onClick={() => {
                          toggleDrumStep(track.id, dm.activePattern, sound.id, stepIdx);
                          if (!on) audioEngine.triggerLiveDrum(track.id, sound.id);
                        }}
                        className={`h-[26px] rounded-[4px] border transition-all ${
                          on
                            ? activeClass
                            : isBeatGroup
                              ? 'bg-[#252530] border-[#323240] hover:bg-[#313140]'
                              : 'bg-[#1b1b23] border-[#292934] hover:bg-[#272733]'
                        } ${isNow ? 'ring-2 ring-white/90 brightness-125' : ''}`}
                        title={`${sound.shortName} · Paso ${stepIdx + 1}`}
                      />
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
