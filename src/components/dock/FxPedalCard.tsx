import React, { useEffect, useState } from 'react';
import { GripVertical, Power, Trash2, Wand2 } from 'lucide-react';
import type { FxPluginInstance } from '../../types/studio';
import { FX_CATALOG_MAP } from '../../audio/fx/fxCatalog';
import { audioEngine } from '../../audio/AudioEngine';
import { useStudioStore } from '../../store/useStudioStore';
import { Knob } from '../common/Knob';

interface FxPedalCardProps {
  trackId: string;
  plugin: FxPluginInstance;
  index: number;
  onDragStart: (idx: number) => void;
  onDragOver: (e: React.DragEvent, idx: number) => void;
  onDrop: (idx: number) => void;
  onToggle: () => void;
  onRemove: () => void;
  onParamChange: (key: string, value: number | string | boolean) => void;
}

const GrMeter: React.FC<{ fxId: string; enabled: boolean }> = ({ fxId, enabled }) => {
  const [gr, setGr] = useState(0);
  useEffect(() => {
    if (!enabled) {
      setGr(0);
      return;
    }
    const id = window.setInterval(() => {
      setGr(audioEngine.getFxGrDb(fxId));
    }, 60);
    return () => window.clearInterval(id);
  }, [fxId, enabled]);

  const pct = Math.min(100, Math.max(0, (-gr / 20) * 100));
  return (
    <div className="w-full px-2 pb-1.5 pt-0.5 shrink-0">
      <div className="flex justify-between text-[8.5px] font-mono text-[#8E8E9A] mb-0.5 leading-none">
        <span>GR</span>
        <span className={gr < -1 ? 'text-[#FF9E44]' : ''}>{gr.toFixed(1)} dB</span>
      </div>
      <div className="h-1.5 bg-[#121214] rounded-full overflow-hidden flex justify-end border border-[#2A2A32]">
        <div
          className="h-full bg-gradient-to-l from-[#F12C18] to-[#F59E0B] transition-all duration-75"
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
};

export const FxPedalCard: React.FC<FxPedalCardProps> = ({
  trackId,
  plugin,
  index,
  onDragStart,
  onDragOver,
  onDrop,
  onToggle,
  onRemove,
  onParamChange,
}) => {
  const openVocalFreshForTrack = useStudioStore((s) => s.openVocalFreshForTrack);
  const meta = FX_CATALOG_MAP[plugin.type];
  if (!meta) return null;

  const isVf3 = plugin.type === 'vocal-fresh-v3';
  const isEq7 = plugin.type === 'graphic-eq-7';
  const VF3_VISIBLE_KEYS = ['freshness', 'clean', 'punch', 'presence', 'space'];
  const knobs = isVf3
    ? meta.params.filter((p) => VF3_VISIBLE_KEYS.includes(p.key))
    : meta.params.filter((p) => p.type === 'knob');
  const selects = isVf3
    ? []
    : meta.params.filter((p) => p.type === 'select');
  const sliders = meta.params.filter((p) => p.type === 'slider');

  // SVG EQ curve for 7-band graphic EQ
  const eqPoints = isEq7
    ? sliders
        .map((p, i) => {
          const val = Number(plugin.params[p.key] ?? p.defaultValue);
          const x = 8 + (i / (sliders.length - 1)) * 184;
          const y = 16 - (val / 12) * 13;
          return `${x},${y}`;
        })
        .join(' ')
    : '';

  return (
    <div
      draggable
      onDragStart={() => onDragStart(index)}
      onDragOver={(e) => onDragOver(e, index)}
      onDrop={() => onDrop(index)}
      style={{
        borderTopColor: plugin.enabled ? meta.color : '#383842',
        width: isVf3 ? 256 : isEq7 ? 248 : selects.length > 0 && knobs.length >= 4 ? 228 : 196,
      }}
      className={`shrink-0 h-full bg-gradient-to-b from-[#23232c] to-[#1a1a22] border border-[#30303d] border-t-[3px] rounded-xl flex flex-col justify-between shadow-[inset_0_1px_0_rgba(255,255,255,0.06),0_8px_22px_rgba(0,0,0,0.45)] transition-opacity ${
        plugin.enabled ? 'opacity-100' : 'opacity-55'
      } ${isVf3 ? 'ring-1 ring-[#06B6D4]/30' : ''}`}
    >
      {/* Pedal header */}
      <div className="px-2 py-1.5 border-b border-[#292935] flex items-center justify-between gap-1 bg-gradient-to-b from-[#1a1a22] to-[#14141a] rounded-t-[9px] shrink-0">
        <div className="flex items-center gap-1 min-w-0">
          <GripVertical size={12} className="text-[#5E5E6A] cursor-grab shrink-0" />
          <div className="min-w-0">
            <div className="text-[11px] font-bold text-white truncate leading-tight">
              {meta.name}
            </div>
            <div className="text-[8.5px] font-semibold uppercase tracking-wider leading-tight" style={{ color: meta.color }}>
              {meta.category}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            onClick={onToggle}
            title={plugin.enabled ? 'Bypass (desactivar)' : 'Activar plugin'}
            style={{
              backgroundColor: plugin.enabled ? meta.color : '#2A2A32',
              color: plugin.enabled ? '#121214' : '#7A7A86',
            }}
            className="w-5 h-5 rounded-full flex items-center justify-center transition-colors"
          >
            <Power size={10} strokeWidth={2.8} />
          </button>
          <button
            onClick={onRemove}
            title="Eliminar plugin"
            className="p-0.5 rounded text-[#7A7A86] hover:text-[#FF5A4A] hover:bg-[#F12C18]/15"
          >
            <Trash2 size={11} />
          </button>
        </div>
      </div>

      {/* Controls body */}
      <div className="flex-1 min-h-0 p-1.5 flex flex-col justify-between gap-1 overflow-y-auto overflow-x-hidden">
        {isVf3 && (
          <div className="flex items-center justify-between gap-1 shrink-0 pb-0.5">
            <button
              onClick={() => onParamChange('abBypass', !Boolean(plugin.params.abBypass))}
              className={`px-2 py-0.5 rounded text-[9.5px] font-bold border transition-colors ${
                plugin.params.abBypass
                  ? 'bg-[#3A3A46] border-[#525264] text-white'
                  : 'bg-[#06B6D4]/20 border-[#06B6D4]/50 text-[#67E8F9]'
              }`}
            >
              {plugin.params.abBypass ? 'A · Orig' : 'B · Fresh'}
            </button>
            <button
              onClick={() => openVocalFreshForTrack(trackId)}
              className="flex-1 flex items-center justify-center gap-1 py-0.5 px-2 rounded bg-gradient-to-r from-[#06B6D4] to-[#0EA5E9] text-[#082F38] text-[9.5px] font-extrabold hover:brightness-110"
            >
              <Wand2 size={10} /> Abrir Auto-Mix
            </button>
          </div>
        )}

        {/* Select controls (e.g., Ratio, Amp Mode, Cabinet, Delay Subdivision) */}
        {selects.length > 0 && (
          <div className="grid gap-1 shrink-0" style={{ gridTemplateColumns: `repeat(${selects.length}, minmax(0, 1fr))` }}>
            {selects.map((sel) => (
              <div key={sel.key} className="flex flex-col gap-0.5 min-w-0">
                <span className="text-[9px] text-[#8E8E9A] truncate">{sel.label}</span>
                <select
                  value={String(plugin.params[sel.key] ?? sel.defaultValue)}
                  onChange={(e) => {
                    const isNumeric = typeof sel.defaultValue === 'number';
                    onParamChange(sel.key, isNumeric ? Number(e.target.value) : e.target.value);
                  }}
                  className="bg-[#121214] border border-[#2F2F38] rounded px-1.5 py-0.5 text-[10px] font-semibold text-white outline-none cursor-pointer"
                >
                  {sel.options?.map((opt) => (
                    <option key={String(opt.value)} value={String(opt.value)}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            ))}
          </div>
        )}

        {/* 7-band Graphic EQ */}
        {isEq7 && (
          <div className="flex flex-col flex-1 justify-between gap-1">
            <svg width="100%" height={32} viewBox="0 0 200 32" className="bg-[#121214] rounded border border-[#2A2A32] shrink-0">
              <line x1={0} y1={16} x2={200} y2={16} stroke="#2E2E38" strokeDasharray="3 3" />
              <polyline points={eqPoints} fill="none" stroke={meta.color} strokeWidth={2} />
            </svg>
            <div className="grid grid-cols-7 gap-0.5 pt-0.5 items-end">
              {sliders.map((sl) => {
                const v = Number(plugin.params[sl.key] ?? sl.defaultValue);
                return (
                  <div key={sl.key} className="flex flex-col items-center gap-0.5">
                    <input
                      type="range"
                      min={sl.min ?? -12}
                      max={sl.max ?? 12}
                      step={sl.step ?? 0.5}
                      value={v}
                      onChange={(e) => onParamChange(sl.key, parseFloat(e.target.value))}
                      onDoubleClick={() => onParamChange(sl.key, 0)}
                      className="bl-vslider h-[54px]"
                      title={`${sl.label} Hz: ${v.toFixed(1)} dB`}
                    />
                    <span className="text-[8.5px] font-mono text-[#9A9AA6]">{sl.label}</span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Knobs grid */}
        {!isEq7 && knobs.length > 0 && (
          <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-0.5 my-auto">
            {knobs.map((k) => {
              const rawVal = Number(plugin.params[k.key] ?? k.defaultValue);
              return (
                <Knob
                  key={k.key}
                  label={k.label}
                  value={rawVal}
                  min={k.min ?? 0}
                  max={k.max ?? 100}
                  step={k.step ?? 1}
                  defaultValue={Number(k.defaultValue)}
                  unit={k.unit}
                  color={meta.color}
                  size={knobs.length >= 4 || selects.length > 0 ? 34 : 38}
                  onChange={(val) => onParamChange(k.key, val)}
                />
              );
            })}
          </div>
        )}
      </div>

      {/* Dynamics GR Meter */}
      {meta.hasGrMeter && <GrMeter fxId={plugin.id} enabled={plugin.enabled} />}
    </div>
  );
};
