import React, { useEffect, useRef, useState } from 'react';
import { Link2, Power } from 'lucide-react';
import { useStudioStore } from '../../store/useStudioStore';
import { audioEngine } from '../../audio/AudioEngine';
import { NOTE_NAMES, SCALE_LABELS, clamp, midiToNoteName } from '../../utils/music';
import type { AutoPitchMode, AutoPitchTelemetry, NoteName, ScaleType } from '../../types/studio';
import { Knob } from '../common/Knob';

const MODES: { id: AutoPitchMode; name: string; desc: string }[] = [
  { id: 'classic', name: 'Natural', desc: 'Corrección transparente' },
  { id: 'duet', name: 'Dúo', desc: 'Voz + armonía +3ra' },
  { id: 'robot', name: 'Robótico', desc: 'Retune electrónico' },
  { id: 'big-harmony', name: 'Coro Estéreo', desc: 'Armonía de 3 voces' },
  { id: 'modern-rap', name: 'Urbano Snap', desc: 'Ajuste rápido + brillo' },
];

export const AutoPitchView: React.FC = () => {
  const project = useStudioStore((s) => s.project);
  const selectedTrackId = useStudioStore((s) => s.selectedTrackId);
  const updateAutoPitch = useStudioStore((s) => s.updateAutoPitch);
  const setKeyScale = useStudioStore((s) => s.setKeyScale);

  const track = project.tracks.find((t) => t.id === selectedTrackId);
  const [telemetry, setTelemetry] = useState<AutoPitchTelemetry>({
    detectedHz: 0,
    detectedMidi: 0,
    targetMidi: 0,
    centsOff: 0,
    active: false,
  });

  const dialDragStartRef = useRef<{ y: number; val: number } | null>(null);

  useEffect(() => {
    if (!track) return;
    const id = window.setInterval(() => {
      setTelemetry(audioEngine.getAutoPitchTelemetry(track.id));
    }, 70);
    return () => window.clearInterval(id);
  }, [track]);

  if (!track) {
    return (
      <div className="h-full flex items-center justify-center text-xs text-[#7A7A86]">
        Seleccioná una pista para configurar PitchTune.
      </div>
    );
  }

  const ap = track.autoPitch;
  const activeKey = ap.syncProjectKey ? project.key : ap.key;
  const activeScale = ap.syncProjectKey ? project.scale : ap.scale;

  // Big central circular dial SVG math
  const size = 148;
  const cx = size / 2;
  const cy = size / 2;
  const r = 56;
  const startAngle = -135;
  const endAngle = 135;
  const angle = startAngle + (ap.amount / 100) * (endAngle - startAngle);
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
    dialDragStartRef.current = { y: e.clientY, val: ap.amount };
    const onMove = (ev: PointerEvent) => {
      if (!dialDragStartRef.current) return;
      const dy = dialDragStartRef.current.y - ev.clientY;
      const next = Math.round(clamp(dialDragStartRef.current.val + dy * 0.65, 0, 100));
      updateAutoPitch(track.id, { amount: next, enabled: true });
    };
    const onUp = () => {
      dialDragStartRef.current = null;
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  return (
    <div className="h-full bg-[#141418] flex items-center justify-between gap-6 px-6 py-3 overflow-x-auto">
      {/* LEFT: Power + Key/Scale + Sync */}
      <div className="flex flex-col gap-3 min-w-[220px]">
        <div className="flex items-center gap-3">
          <button
            onClick={() => updateAutoPitch(track.id, { enabled: !ap.enabled })}
            className={`w-10 h-10 rounded-full flex items-center justify-center border transition-all ${
              ap.enabled
                ? 'bg-[#F12C18] border-[#FF5E4E] text-white shadow-[0_0_16px_rgba(241,44,24,0.45)]'
                : 'bg-[#22222A] border-[#343440] text-[#7A7A86] hover:text-white'
            }`}
            title="Encender/Apagar PitchTune"
          >
            <Power size={18} />
          </button>
          <div>
            <div className="text-sm font-bold text-white flex items-center gap-2">
              PitchTune
              <span
                className={`text-[9px] font-bold px-1.5 py-0.5 rounded uppercase ${
                  ap.enabled ? 'bg-[#F12C18]/20 text-[#FF6454]' : 'bg-[#26262E] text-[#7A7A86]'
                }`}
              >
                {ap.enabled ? 'Activo' : 'Bypass'}
              </span>
            </div>
            <div className="text-[11px] text-[#8E8E9A]">Pista: {track.name}</div>
          </div>
        </div>

        <div className="bg-[#1C1C22] border border-[#2C2C35] rounded-xl p-3 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-[#C4C4CE]">Tonalidad y Escala</span>
            <button
              onClick={() =>
                updateAutoPitch(track.id, { syncProjectKey: !ap.syncProjectKey })
              }
              className={`flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold transition-colors ${
                ap.syncProjectKey
                  ? 'bg-[#3B82F6]/20 text-[#60A5FA] border border-[#3B82F6]/40'
                  : 'bg-[#26262F] text-[#9A9AA6]'
              }`}
              title="Sincronizar con la tonalidad del proyecto"
            >
              <Link2 size={10} /> Proyecto
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <select
              value={activeKey}
              onChange={(e) => {
                const k = e.target.value as NoteName;
                if (ap.syncProjectKey) setKeyScale(k, project.scale);
                else updateAutoPitch(track.id, { key: k });
              }}
              className="bg-[#121214] border border-[#32323D] rounded-lg px-2 py-1.5 text-xs font-mono font-bold text-white outline-none cursor-pointer"
            >
              {NOTE_NAMES.map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
            <select
              value={activeScale}
              onChange={(e) => {
                const sc = e.target.value as ScaleType;
                if (ap.syncProjectKey) setKeyScale(project.key, sc);
                else updateAutoPitch(track.id, { scale: sc });
              }}
              className="bg-[#121214] border border-[#32323D] rounded-lg px-2 py-1.5 text-xs font-semibold text-white outline-none cursor-pointer"
            >
              {(['chromatic', 'major', 'minor'] as ScaleType[]).map((sc) => (
                <option key={sc} value={sc}>
                  {SCALE_LABELS[sc]}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* CENTER: Big Intensity Wheel + Speed Knob */}
      <div className="flex items-center gap-6 shrink-0">
        <div
          className="relative cursor-ns-resize select-none"
          style={{ width: size, height: size }}
          onPointerDown={handleDialPointerDown}
          onDoubleClick={() => updateAutoPitch(track.id, { amount: 65 })}
          title="Arrastrá verticalmente para ajustar la intensidad de corrección"
        >
          <svg width={size} height={size}>
            <path
              d={arc(startAngle, endAngle)}
              fill="none"
              stroke="#26262F"
              strokeWidth={10}
              strokeLinecap="round"
            />
            {ap.amount > 0 && (
              <path
                d={arc(startAngle, angle)}
                fill="none"
                stroke={ap.enabled ? '#F12C18' : '#5E5E6A'}
                strokeWidth={10}
                strokeLinecap="round"
              />
            )}
            <circle cx={cx} cy={cy} r={42} fill="#1E1E24" stroke="#30303B" strokeWidth={2} />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
            <span className="text-2xl font-mono font-extrabold text-white leading-none tabular-nums">
              {ap.amount}%
            </span>
            <span className="text-[9.5px] font-semibold text-[#8E8E9A] mt-1 tracking-wider uppercase">
              Intensidad
            </span>
          </div>
        </div>

        <div className="flex flex-col items-center gap-2">
          <Knob
            label="Velocidad"
            value={ap.speed}
            min={0}
            max={100}
            step={1}
            defaultValue={62}
            unit="%"
            size={56}
            color="#F59E0B"
            onChange={(val) => updateAutoPitch(track.id, { speed: val, enabled: true })}
          />
          <span className="text-[9.5px] text-[#7A7A86] text-center max-w-[90px]">
            Retune: {Math.round(120 * Math.pow(0.015, ap.speed / 100))} ms
          </span>
        </div>
      </div>

      {/* RIGHT: 5 Modes + Live Pitch Telemetry */}
      <div className="flex flex-col gap-3 min-w-[290px] max-w-[360px]">
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
          {MODES.map((m) => {
            const active = ap.mode === m.id;
            return (
              <button
                key={m.id}
                onClick={() => updateAutoPitch(track.id, { mode: m.id, enabled: true })}
                className={`p-2 rounded-lg border text-left transition-all ${
                  active
                    ? 'bg-[#F12C18]/20 border-[#F12C18] text-white'
                    : 'bg-[#1D1D24] border-[#2C2C36] text-[#B0B0BC] hover:text-white hover:bg-[#25252E]'
                }`}
              >
                <div className="text-[11px] font-bold leading-tight">{m.name}</div>
                <div className="text-[9px] text-[#8E8E9A] leading-tight mt-0.5">{m.desc}</div>
              </button>
            );
          })}
        </div>

        {/* Real-time pitch detection bar */}
        <div className="bg-[#1C1C22] border border-[#2C2C35] rounded-xl px-3.5 py-2 flex items-center justify-between gap-3">
          <div>
            <div className="text-[9.5px] text-[#7A7A86] uppercase tracking-wider">Detectada</div>
            <div className="text-sm font-mono font-bold text-white">
              {telemetry.detectedHz > 0 ? midiToNoteName(telemetry.detectedMidi) : '—'}
            </div>
          </div>
          <div className="text-[#5E5E6A] text-xs font-bold">→</div>
          <div>
            <div className="text-[9.5px] text-[#7A7A86] uppercase tracking-wider">Objetivo</div>
            <div className="text-sm font-mono font-bold text-[#F12C18]">
              {telemetry.detectedHz > 0 ? midiToNoteName(telemetry.targetMidi) : '—'}
            </div>
          </div>
          <div className="text-right">
            <div className="text-[9.5px] text-[#7A7A86] uppercase tracking-wider">Desvío</div>
            <div className="text-xs font-mono text-[#D8D8E2]">
              {telemetry.detectedHz > 0
                ? `${telemetry.centsOff >= 0 ? '+' : ''}${telemetry.centsOff.toFixed(0)} ct`
                : 'En espera'}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
