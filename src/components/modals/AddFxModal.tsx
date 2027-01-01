import React, { useMemo, useState } from 'react';
import { Plus, Search, X } from 'lucide-react';
import { useStudioStore } from '../../store/useStudioStore';
import { FX_CATALOG, FX_CATEGORIES } from '../../audio/fx/fxCatalog';
import type { FxCategory } from '../../types/studio';

const NEW_FX_TYPES = new Set([
  'ott-multiband',
  'transient-shaper',
  'telephone-fx',
  'shimmer-reverb',
  'vinyl-lofi',
  'auto-pan',
  'tape-warmth',
  'vocal-doubler',
]);

export const AddFxModal: React.FC = () => {
  const open = useStudioStore((s) => s.showAddFxModal);
  const selectedTrackId = useStudioStore((s) => s.selectedTrackId);
  const setModal = useStudioStore((s) => s.setModal);
  const addFxPlugin = useStudioStore((s) => s.addFxPlugin);

  const [category, setCategory] = useState<'Todas' | FxCategory>('Todas');
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return FX_CATALOG.filter((item) => {
      if (category !== 'Todas' && item.category !== category) return false;
      if (
        q &&
        !item.name.toLowerCase().includes(q) &&
        !item.shortName.toLowerCase().includes(q) &&
        !item.description.toLowerCase().includes(q) &&
        !item.category.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [category, query]);

  if (!open || !selectedTrackId) return null;

  return (
    <div
      className="fixed inset-0 bg-black/75 backdrop-blur-sm z-50 flex items-center justify-center p-2.5 sm:p-4"
      onClick={() => setModal('addFx', false)}
    >
      <div
        className="w-full max-w-4xl max-h-[90dvh] bg-[#1A1A1E] border border-[#32323C] rounded-2xl shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 sm:px-6 py-3 sm:py-4 border-b border-[#2A2A30] flex flex-wrap items-center justify-between gap-2.5 sm:gap-4 shrink-0">
          <div className="min-w-0 flex-1 sm:flex-initial">
            <h2 className="text-sm sm:text-base font-bold text-white">Añadir Efecto / Plugin DSP</h2>
            <p className="text-[10.5px] sm:text-[11px] text-[#9A9AA6]">
              {FX_CATALOG.length} procesadores reales con Web Audio API y AudioWorklet
            </p>
          </div>
          <button
            onClick={() => setModal('addFx', false)}
            className="p-1.5 rounded-lg text-[#9A9AA6] hover:text-white hover:bg-[#2A2A32] sm:order-3"
          >
            <X size={18} />
          </button>
          <div className="relative w-full sm:w-auto sm:flex-1 sm:max-w-xs sm:order-2">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#7A7A86]" />
            <input
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar plugin..."
              className="w-full bg-[#121214] border border-[#2F2F38] focus:border-[#F12C18] rounded-lg pl-8 pr-3 py-1.5 text-xs text-white outline-none"
            />
          </div>
        </div>

        {/* Category pills */}
        <div className="px-4 sm:px-6 py-2 border-b border-[#2A2A30] flex flex-nowrap sm:flex-wrap gap-1.5 bg-[#16161A] overflow-x-auto no-scrollbar shrink-0">
          {(['Todas', ...FX_CATEGORIES] as const).map((cat) => (
            <button
              key={cat}
              onClick={() => setCategory(cat)}
              className={`px-3 py-1 rounded-full text-[11px] font-semibold transition-colors ${
                category === cat
                  ? 'bg-[#F12C18] text-white'
                  : 'bg-[#23232B] text-[#B0B0BC] hover:text-white hover:bg-[#2C2C36]'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="p-5 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {filtered.map((meta) => (
            <button
              key={meta.type}
              onClick={() => {
                addFxPlugin(selectedTrackId, meta.type);
                setModal('addFx', false);
              }}
              className={`group text-left bg-[#222228] hover:bg-[#292934] border rounded-xl p-3 flex items-start gap-3 transition-all ${
                meta.featured
                  ? 'border-[#06B6D4]/70 bg-[#06B6D4]/8 hover:bg-[#06B6D4]/14'
                  : NEW_FX_TYPES.has(meta.type)
                    ? 'border-[#10B981]/45 hover:border-[#10B981]/80'
                    : 'border-[#2E2E36] hover:border-[#4A4A58]'
              }`}
            >
              <div
                style={{ backgroundColor: `${meta.color}22`, borderColor: `${meta.color}66`, color: meta.color }}
                className="w-10 h-10 rounded-lg border flex items-center justify-center shrink-0 text-[9px] font-extrabold tracking-tight leading-none text-center px-1"
              >
                {meta.shortName}
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-1">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="text-xs font-bold text-white truncate">{meta.name}</span>
                    {meta.featured && (
                      <span className="px-1.5 py-0.2 rounded text-[8px] font-extrabold bg-[#06B6D4] text-[#082F38] tracking-wide shrink-0">
                        ESTRELLA
                      </span>
                    )}
                    {NEW_FX_TYPES.has(meta.type) && (
                      <span className="px-1.5 py-0.2 rounded text-[8px] font-extrabold bg-emerald-500/20 text-emerald-300 border border-emerald-500/35 tracking-wide shrink-0">
                        NUEVO
                      </span>
                    )}
                  </div>
                  <Plus
                    size={13}
                    className="text-[#7A7A86] group-hover:text-[#F12C18] shrink-0"
                  />
                </div>
                <div className="text-[9.5px] font-semibold uppercase tracking-wide mt-0.5" style={{ color: meta.color }}>
                  {meta.category}
                </div>
                <p className="text-[10.5px] text-[#9A9AA6] mt-1 leading-snug line-clamp-2">
                  {meta.description}
                </p>
              </div>
            </button>
          ))}
          {filtered.length === 0 && (
            <div className="col-span-full text-center py-10 text-xs text-[#7A7A86]">
              No hay plugins que coincidan con "{query}".
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
