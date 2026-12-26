import React, { useRef } from 'react';
import { Plus, SlidersHorizontal, Sparkles, Wand2 } from 'lucide-react';
import { useStudioStore } from '../../store/useStudioStore';
import { FX_PRESETS } from '../../audio/fx/fxCatalog';
import { FxPedalCard } from './FxPedalCard';

export const FxRack: React.FC = () => {
  const project = useStudioStore((s) => s.project);
  const selectedTrackId = useStudioStore((s) => s.selectedTrackId);
  const setModal = useStudioStore((s) => s.setModal);
  const toggleFxPlugin = useStudioStore((s) => s.toggleFxPlugin);
  const removeFxPlugin = useStudioStore((s) => s.removeFxPlugin);
  const updateFxParam = useStudioStore((s) => s.updateFxParam);
  const reorderFxPlugins = useStudioStore((s) => s.reorderFxPlugins);
  const applyFxPreset = useStudioStore((s) => s.applyFxPreset);
  const openVocalFreshForTrack = useStudioStore((s) => s.openVocalFreshForTrack);

  const dragIdxRef = useRef<number | null>(null);
  const track = project.tracks.find((t) => t.id === selectedTrackId);

  if (!track) {
    return (
      <div className="h-full flex items-center justify-center text-xs text-[#7A7A86]">
        Seleccioná una pista para editar su cadena de efectos FX.
      </div>
    );
  }

  const categories = ['Voz', 'Guitarra', 'Bajo / 808', 'Teclados'] as const;

  return (
    <div className="h-full flex flex-col bg-[#141418]">
      {/* FX Header: Track badge + Preset selector + Add effect */}
      <div className="px-3 py-1.5 bg-[#1A1A1F] border-b border-[#2A2A30] flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className="w-2.5 h-2.5 rounded-full shrink-0"
            style={{ backgroundColor: track.color }}
          />
          <span className="text-xs font-bold text-white truncate">{track.name}</span>
          <span className="text-[10px] text-[#7A7A86] hidden sm:inline">
            · {track.fxChain.length} {track.fxChain.length === 1 ? 'efecto' : 'efectos'}
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={() => openVocalFreshForTrack(track.id)}
            className="flex items-center gap-1 px-2.5 py-1 rounded-md bg-gradient-to-r from-[#06B6D4] to-[#0EA5E9] hover:brightness-110 text-[#082F38] text-[11px] font-extrabold transition-all"
          >
            <Wand2 size={12} /> Vocal Fresh V3
          </button>

          <div className="flex items-center gap-1.5 bg-[#121214] border border-[#2E2E36] rounded-md px-2 py-0.5">
            <Sparkles size={11} className="text-[#F12C18]" />
            <span className="text-[10px] text-[#9A9AA6] hidden md:inline">Preset:</span>
            <select
              value={FX_PRESETS.find((p) => p.name === track.fxPresetName)?.id ?? ''}
              onChange={(e) => {
                if (e.target.value) applyFxPreset(track.id, e.target.value);
              }}
              className="bg-transparent text-[11px] font-semibold text-white outline-none cursor-pointer"
            >
              <option value="" className="bg-[#1A1A1E]">
                {track.fxPresetName || 'Elegir preset...'}
              </option>
              {categories.map((cat) => (
                <optgroup key={cat} label={cat} className="bg-[#1A1A1E] text-[#9A9AA6]">
                  {FX_PRESETS.filter((p) => p.category === cat).map((preset) => (
                    <option key={preset.id} value={preset.id} className="text-white">
                      {preset.name}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </div>

          <button
            onClick={() => setModal('addFx', true)}
            className="flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#F12C18] hover:bg-[#FF3E29] text-white text-[11px] font-bold transition-colors"
          >
            <Plus size={12} /> Añadir Efecto
          </button>
        </div>
      </div>

      {/* Horizontal Pedalboard */}
      <div className="flex-1 overflow-x-auto overflow-y-hidden p-3 flex items-stretch gap-3">
        {track.fxChain.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center gap-3 border border-dashed border-[#2F2F38] rounded-xl text-[#8E8E9A]">
            <SlidersHorizontal size={22} className="opacity-50" />
            <p className="text-xs">Esta pista todavía no tiene plugins FX.</p>
            <div className="flex flex-wrap justify-center gap-1.5 px-4">
              {FX_PRESETS.slice(0, 5).map((p) => (
                <button
                  key={p.id}
                  onClick={() => applyFxPreset(track.id, p.id)}
                  className="px-2.5 py-1 rounded-full bg-[#23232B] hover:bg-[#F12C18] text-[10.5px] font-semibold text-white transition-colors"
                >
                  {p.name}
                </button>
              ))}
            </div>
          </div>
        ) : (
          track.fxChain.map((fx, idx) => (
            <FxPedalCard
              key={fx.id}
              trackId={track.id}
              plugin={fx}
              index={idx}
              onDragStart={(i) => {
                dragIdxRef.current = i;
              }}
              onDragOver={(e) => {
                e.preventDefault();
              }}
              onDrop={(toIdx) => {
                if (dragIdxRef.current !== null && dragIdxRef.current !== toIdx) {
                  reorderFxPlugins(track.id, dragIdxRef.current, toIdx);
                }
                dragIdxRef.current = null;
              }}
              onToggle={() => toggleFxPlugin(track.id, fx.id)}
              onRemove={() => removeFxPlugin(track.id, fx.id)}
              onParamChange={(key, value) => updateFxParam(track.id, fx.id, key, value)}
            />
          ))
        )}

        {/* Quick add card at end */}
        {track.fxChain.length > 0 && (
          <button
            onClick={() => setModal('addFx', true)}
            className="shrink-0 w-24 border border-dashed border-[#343440] hover:border-[#F12C18] hover:bg-[#F12C18]/8 rounded-xl flex flex-col items-center justify-center gap-1.5 text-[#7A7A86] hover:text-white transition-colors"
          >
            <Plus size={18} />
            <span className="text-[10px] font-semibold">Añadir FX</span>
          </button>
        )}
      </div>
    </div>
  );
};
