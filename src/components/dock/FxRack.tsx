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

  const categories = ['Voz', 'Batería', 'Guitarra', 'Bajo / 808', 'Teclados'] as const;

  return (
    <div className="h-full flex flex-col bg-[#111116]">
      {/* FX Header: Track badge + Preset selector + Add effect */}
      <div className="px-3 py-1.5 bg-gradient-to-b from-[#1a1a21] to-[#15151b] border-b border-[#272730] flex flex-nowrap md:flex-wrap items-center justify-between gap-2 md:gap-3 shrink-0 overflow-x-auto no-scrollbar">
        <div className="flex items-center gap-2 min-w-0 shrink-0">
          <span
            className="w-2.5 h-2.5 rounded-full shrink-0 shadow-[0_0_6px_rgba(255,255,255,0.18)]"
            style={{ backgroundColor: track.color }}
          />
          <span className="text-xs font-bold text-white truncate max-w-[130px] sm:max-w-none">{track.name}</span>
          <span className="text-[10px] text-[#7a7a88] hidden sm:inline">
            · {track.fxChain.length} {track.fxChain.length === 1 ? 'efecto' : 'efectos'}
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={() => openVocalFreshForTrack(track.id)}
            className="flex items-center gap-1 px-2.5 py-1 rounded-md bg-gradient-to-b from-[#18c8e8] to-[#0694b8] hover:brightness-110 border border-[#67e8f9]/40 text-[#05232b] text-[11px] font-extrabold shadow-[inset_0_1px_0_rgba(255,255,255,0.35)] transition-all"
          >
            <Wand2 size={12} /> Vocal Fresh V3
          </button>

          <div className="flex items-center gap-1.5 bg-[#0f0f14] border border-[#2c2c38] rounded-md px-2 py-0.5 shadow-[inset_0_1px_3px_rgba(0,0,0,0.45)]">
            <Sparkles size={11} className="text-[#F12C18]" />
            <span className="text-[10px] text-[#8e8e9e] hidden md:inline">Preset:</span>
            <select
              value={FX_PRESETS.find((p) => p.name === track.fxPresetName)?.id ?? ''}
              onChange={(e) => {
                if (e.target.value) applyFxPreset(track.id, e.target.value);
              }}
              className="bg-transparent text-[11px] font-semibold text-white outline-none cursor-pointer"
            >
              <option value="" className="bg-[#18181d]">
                {track.fxPresetName || 'Elegir preset...'}
              </option>
              {categories.map((cat) => (
                <optgroup key={cat} label={cat} className="bg-[#18181d] text-[#9a9aa6]">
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
            className="daw-btn-primary flex items-center gap-1 px-2.5 py-1 rounded-md text-white text-[11px] font-bold"
          >
            <Plus size={12} /> Añadir Efecto
          </button>
        </div>
      </div>

      {/* Horizontal Pedalboard */}
      <div className="flex-1 overflow-x-auto overflow-y-hidden p-3 flex items-stretch gap-3">
        {track.fxChain.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center gap-3 border border-dashed border-[#2d2d3a] bg-[#14141a]/60 rounded-xl text-[#8e8e9e]">
            <div className="w-10 h-10 rounded-xl bg-[#1c1c25] border border-[#2d2d3a] flex items-center justify-center">
              <SlidersHorizontal size={18} className="text-[#8e8e9e]" />
            </div>
            <p className="text-xs font-medium text-[#b4b4c4]">Esta pista todavía no tiene plugins FX.</p>
            <div className="flex flex-wrap justify-center gap-1.5 px-4">
              {FX_PRESETS.slice(0, 5).map((p) => (
                <button
                  key={p.id}
                  onClick={() => applyFxPreset(track.id, p.id)}
                  className="daw-btn px-2.5 py-1 rounded-full text-[10.5px] font-semibold text-[#e6e6f0] hover:text-white hover:!border-[#F12C18]/60 hover:!bg-[#F12C18]/20"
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
            className="shrink-0 w-24 border border-dashed border-[#343442] hover:border-[#F12C18]/80 hover:bg-[#F12C18]/10 rounded-xl flex flex-col items-center justify-center gap-1.5 text-[#7a7a88] hover:text-white transition-colors"
          >
            <Plus size={18} />
            <span className="text-[10px] font-semibold">Añadir FX</span>
          </button>
        )}
      </div>
    </div>
  );
};
