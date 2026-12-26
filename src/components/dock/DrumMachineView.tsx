import React, { useEffect, useState } from 'react';
import { Plus, Trash2, Volume2 } from 'lucide-react';
import type { DrumKitId, Track } from '../../types/studio';
import { useStudioStore } from '../../store/useStudioStore';
import { DRUM_KITS, DRUM_PATTERN_IDS } from '../../audio/instruments/DrumEngine';
import { audioEngine } from '../../audio/AudioEngine';

export const DrumMachineView: React.FC<{ track: Track }> = ({ track }) => {
  const isPlaying = useStudioStore((s) => s.isPlaying);
  const setDrumKit = useStudioStore((s) => s.setDrumKit);
  const setDrumActivePattern = useStudioStore((s) => s.setDrumActivePattern);
  const toggleDrumStep = useStudioStore((s) => s.toggleDrumStep);
  const clearDrumPattern = useStudioStore((s) => s.clearDrumPattern);
  const updateDrumSound = useStudioStore((s) => s.updateDrumSound);
  const insertDrumClipAtPlayhead = useStudioStore((s) => s.insertDrumClipAtPlayhead);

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

  return (
    <div className="h-full bg-[#141418] flex flex-col">
      {/* Top bar: Kit selector, Pattern A-H, Insert/Clear */}
      <div className="px-3 py-1.5 bg-[#1A1A1F] border-b border-[#2A2A30] flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2">
          <span className="text-[11px] font-bold text-[#9A9AA6]">Kit:</span>
          <select
            value={dm.kit}
            onChange={(e) => setDrumKit(track.id, e.target.value as DrumKitId)}
            className="bg-[#121214] border border-[#30303A] rounded px-2 py-1 text-xs font-semibold text-white outline-none cursor-pointer"
          >
            {DRUM_KITS.map((k) => (
              <option key={k.id} value={k.id}>
                {k.name}
              </option>
            ))}
          </select>

          <div className="h-4 w-px bg-[#2A2A30] mx-1" />

          <span className="text-[11px] text-[#9A9AA6]">Patrón:</span>
          <div className="flex items-center gap-0.5">
            {DRUM_PATTERN_IDS.map((pid) => (
              <button
                key={pid}
                onClick={() => setDrumActivePattern(track.id, pid)}
                className={`w-6 h-6 rounded text-[10.5px] font-mono font-bold transition-colors ${
                  dm.activePattern === pid
                    ? 'bg-[#F12C18] text-white'
                    : 'bg-[#23232B] text-[#9A9AA6] hover:text-white'
                }`}
              >
                {pid}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => clearDrumPattern(track.id, dm.activePattern)}
            className="flex items-center gap-1 px-2.5 py-1 rounded bg-[#23232B] hover:bg-[#32323E] text-[11px] font-semibold text-[#D8D8E2]"
          >
            <Trash2 size={11} /> Limpiar
          </button>
          <button
            onClick={() => insertDrumClipAtPlayhead(track.id)}
            className="flex items-center gap-1 px-2.5 py-1 rounded bg-[#F59E0B] hover:bg-[#FBBF24] text-[#121214] text-[11px] font-bold transition-colors"
          >
            <Plus size={12} /> Insertar Patrón {dm.activePattern}
          </button>
        </div>
      </div>

      {/* 16-step sequencer grid */}
      <div className="flex-1 overflow-auto px-3 py-2">
        <div className="min-w-[780px] space-y-1">
          {dm.sounds.map((sound) => {
            const row = activePat[sound.id] || new Array(16).fill(false);
            return (
              <div key={sound.id} className="flex items-center gap-1.5">
                {/* Sound controls */}
                <div className="w-[260px] shrink-0 flex items-center gap-1.5 bg-[#1C1C22] border border-[#2B2B34] rounded-md px-2 py-1">
                  <button
                    onClick={() => audioEngine.triggerLiveDrum(track.id, sound.id)}
                    title={`Probar ${sound.name}`}
                    className="p-1 rounded bg-[#26262F] hover:bg-[#F59E0B] hover:text-[#121214] text-[#D8D8E2] transition-colors"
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
                      sound.muted ? 'bg-[#F59E0B] text-black' : 'bg-[#282832] text-[#8E8E9A]'
                    }`}
                  >
                    M
                  </button>
                  <button
                    onClick={() => updateDrumSound(track.id, sound.id, { solo: !sound.solo })}
                    className={`w-4 h-4 rounded text-[8.5px] font-bold ${
                      sound.solo ? 'bg-[#3B82F6] text-white' : 'bg-[#282832] text-[#8E8E9A]'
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
                    return (
                      <button
                        key={stepIdx}
                        onClick={() => {
                          toggleDrumStep(track.id, dm.activePattern, sound.id, stepIdx);
                          if (!on) audioEngine.triggerLiveDrum(track.id, sound.id);
                        }}
                        className={`h-[26px] rounded-[4px] border transition-all ${
                          on
                            ? 'bg-[#F12C18] border-[#FF6B5B] shadow-[0_0_8px_rgba(241,44,24,0.35)]'
                            : isBeatGroup
                              ? 'bg-[#26262F] border-[#32323D] hover:bg-[#32323E]'
                              : 'bg-[#1D1D24] border-[#2A2A34] hover:bg-[#2A2A34]'
                        } ${isNow ? 'ring-2 ring-white/80' : ''}`}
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
