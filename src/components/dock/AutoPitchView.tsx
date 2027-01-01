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
  { id: 'trap-melodic', name: 'Trap Melódico', desc: 'Snap + micro-doble' },
];

interface PitchPoint {
  detected: number;
  target: number;
  active: boolean;
}

const PitchTrackingCanvas: React.FC<{ trackId: string; enabled: boolean }> = ({
  trackId,
  enabled,
}) => {
  const ref = useRef<HTMLCanvasElement | null>(null);
  const historyRef = useRef<PitchPoint[]>(
    new Array(64).fill(0).map(() => ({ detected: 0, target: 0, active: false }))
  );

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const timer = window.setInterval(() => {
      const t = audioEngine.getAutoPitchTelemetry(trackId);
      const hist = historyRef.current;
      hist.shift();
      hist.push({
        detected: t.detectedMidi,
        target: t.targetMidi,
        active: t.active && t.detectedHz > 50,
      });

      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = '#0d0d12';
      ctx.fillRect(0, 0, w, h);

      // Subtle semitone guide lines
      const minMidi = 40;
      const maxMidi = 80;
      const yForMidi = (m: number) => h - 6 - ((clamp(m, minMidi, maxMidi) - minMidi) / (maxMidi - minMidi)) * (h - 12);

      ctx.strokeStyle = 'rgba(255,255,255,0.045)';
      ctx.lineWidth = 1;
      for (let m = 48; m <= 72; m += 6) {
        const y = Math.round(yForMidi(m)) + 0.5;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }

      // Draw detected pitch (cyan/muted)
      ctx.strokeStyle = 'rgba(103, 232, 249, 0.55)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      let started = false;
      for (let i = 0; i < hist.length; i++) {
        const p = hist[i];
        if (!p.active) {
          started = false;
          continue;
        }
        const x = (i / (hist.length - 1)) * w;
        const y = yForMidi(p.detected);
        if (!started) {
          ctx.moveTo(x, y);
          started = true;
        } else {
          ctx.lineTo(x, y);
        }
      }
      ctx.stroke();

      // Draw corrected target pitch (red stepped line)
      ctx.strokeStyle = enabled ? '#F12C18' : '#64748B';
      ctx.lineWidth = 2.1;
      ctx.beginPath();
      started = false;
      for (let i = 0; i < hist.length; i++) {
        const p = hist[i];
        if (!p.active) {
          started = false;
          continue;
        }
        const x = (i / (hist.length - 1)) * w;
        const y = yForMidi(p.target);
        if (!started) {
          ctx.moveTo(x, y);
          started = true;
        } else {
          ctx.lineTo(x, y);
        }
      }
      ctx.stroke();
    }, 45);

    return () => window.clearInterval(timer);
  }, [trackId, enabled]);

  return (
    <canvas
      ref={ref}
      width={340}
      height={46}
      className="w-full h-[46px] rounded-lg border border-[#2a2a36] block shadow-[inset_0_1px_4px_rgba(0,0,0,0.75)]"
    />
  );
};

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
        Seleccioná una pista para configurar PitchTune Pro.
      </div>
    );
  }

  const ap = track.autoPitch;
  const activeKey = ap.syncProjectKey ? project.key : ap.key;
  const activeScale = ap.syncProjectKey ? project.scale : ap.scale;
  const humanize = ap.humanize ?? 20;
  const mix = ap.mix ?? 100;
  const formant = ap.formant ?? 0;

  // Big central circular dial SVG math
  const size = 136;
  const cx = size / 2;
  const cy = size / 2;
  const r = 51;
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
    <div className="h-full bg-[#121216] flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 lg:gap-4 px-3 lg:px-5 py-2.5 overflow-y-auto lg:overflow-y-hidden lg:overflow-x-auto">
      {/* LEFT: Power + Key/Scale + Sync */}
      <div className="flex flex-col gap-2.5 w-full lg:w-auto lg:min-w-[210px] shrink-0">
        <div className="flex items-center gap-2.5">
          <button
            onClick={() => updateAutoPitch(track.id, { enabled: !ap.enabled })}
            className={`w-9 h-9 rounded-full flex items-center justify-center border transition-all ${
              ap.enabled
                ? 'bg-[#F12C18] border-[#FF5E4E] text-white shadow-[0_0_16px_rgba(241,44,24,0.45)]'
                : 'bg-[#22222A] border-[#343440] text-[#7A7A86] hover:text-white'
            }`}
            title="Encender/Apagar PitchTune"
          >
            <Power size={16} />
          </button>
          <div>
            <div className="text-sm font-bold text-white flex items-center gap-1.5">
              PitchTune Pro
              <span
                className={`text-[8.5px] font-bold px-1.5 py-0.5 rounded uppercase ${
                  ap.enabled ? 'bg-[#F12C18]/20 text-[#FF6454]' : 'bg-[#26262E] text-[#7A7A86]'
                }`}
              >
                {ap.enabled ? 'Activo' : 'Bypass'}
              </span>
            </div>
            <div className="text-[10.5px] text-[#8E8E9A] truncate max-w-[160px]">
              Pista: {track.name}
            </div>
          </div>
        </div>

        <div className="bg-[#1A1A22] border border-[#2C2C38] rounded-xl p-2.5 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[10.5px] font-semibold text-[#C4C4CE]">Tonalidad</span>
            <button
              onClick={() =>
                updateAutoPitch(track.id, { syncProjectKey: !ap.syncProjectKey })
              }
              className={`flex items-center gap-1 px-2 py-0.5 rounded text-[9.5px] font-semibold transition-colors ${
                ap.syncProjectKey
                  ? 'bg-[#3B82F6]/20 text-[#60A5FA] border border-[#3B82F6]/40'
                  : 'bg-[#26262F] text-[#9A9AA6]'
              }`}
              title="Sincronizar con la tonalidad del proyecto"
            >
              <Link2 size={10} /> Proyecto
            </button>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            <select
              value={activeKey}
              onChange={(e) => {
                const k = e.target.value as NoteName;
                if (ap.syncProjectKey) setKeyScale(k, project.scale);
                else updateAutoPitch(track.id, { key: k });
              }}
              className="bg-[#111116] border border-[#32323D] rounded-lg px-2 py-1 text-xs font-mono font-bold text-white outline-none cursor-pointer"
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
              className="bg-[#111116] border border-[#32323D] rounded-lg px-2 py-1 text-xs font-semibold text-white outline-none cursor-pointer"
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

      {/* CENTER: Intensity Wheel + 4 Precision Knobs */}
      <div className="w-full lg:w-auto flex flex-col sm:flex-row items-center justify-center gap-3 sm:gap-4 shrink-0 bg-[#1A1A22] border border-[#2C2C38] rounded-xl px-3 sm:px-4 py-2.5 sm:py-2">
        <div
          className="relative cursor-ns-resize touch-none select-none shrink-0"
          style={{ width: size, height: size }}
          onPointerDown={handleDialPointerDown}
          onDoubleClick={() => updateAutoPitch(track.id, { amount: 65 })}
          title="Arrastrá verticalmente para ajustar la intensidad de corrección"
        >
          <svg width={size} height={size}>
            <path
              d={arc(startAngle, endAngle)}
              fill="none"
              stroke="#262632"
              strokeWidth={9}
              strokeLinecap="round"
            />
            {ap.amount > 0 && (
              <path
                d={arc(startAngle, angle)}
                fill="none"
                stroke={ap.enabled ? '#F12C18' : '#5E5E6A'}
                strokeWidth={9}
                strokeLinecap="round"
              />
            )}
            <circle cx={cx} cy={cy} r={38} fill="#14141A" stroke="#30303E" strokeWidth={2} />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
            <span className="text-xl font-mono font-extrabold text-white leading-none tabular-nums">
              {ap.amount}%
            </span>
            <span className="text-[9px] font-semibold text-[#8E8E9A] mt-1 tracking-wider uppercase">
              Intensidad
            </span>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-x-4 gap-y-1.5">
          <div className="flex flex-col items-center">
            <Knob
              label="Retune"
              value={ap.speed}
              min={0}
              max={100}
              step={1}
              defaultValue={62}
              unit="%"
              size={40}
              color="#F59E0B"
              onChange={(val) => updateAutoPitch(track.id, { speed: val, enabled: true })}
            />
            <span className="text-[8.5px] font-mono text-[#7A7A86] -mt-0.5">
              {Math.round(120 * Math.pow(0.015, ap.speed / 100))} ms
            </span>
          </div>
          <Knob
            label="Humanize"
            value={humanize}
            min={0}
            max={100}
            step={1}
            defaultValue={20}
            unit="%"
            size={40}
            color="#10B981"
            onChange={(val) => updateAutoPitch(track.id, { humanize: val, enabled: true })}
          />
          <Knob
            label="Formante"
            value={formant}
            min={-12}
            max={12}
            step={0.5}
            defaultValue={0}
            unit="st"
            size={40}
            color="#A855F7"
            onChange={(val) => updateAutoPitch(track.id, { formant: val, enabled: true })}
          />
          <Knob
            label="Mix"
            value={mix}
            min={0}
            max={100}
            step={1}
            defaultValue={100}
            unit="%"
            size={40}
            color="#06B6D4"
            onChange={(val) => updateAutoPitch(track.id, { mix: val, enabled: true })}
          />
        </div>
      </div>

      {/* RIGHT: 6 Modes + Live Scrolling Pitch Graph */}
      <div className="flex flex-col gap-2 w-full lg:min-w-[330px] lg:flex-1 lg:max-w-[440px] shrink-0 lg:shrink">
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
          {MODES.map((m) => {
            const active = ap.mode === m.id;
            return (
              <button
                key={m.id}
                onClick={() => updateAutoPitch(track.id, { mode: m.id, enabled: true })}
                className={`px-2 py-1.5 rounded-lg border text-left transition-all ${
                  active
                    ? 'bg-[#F12C18]/20 border-[#F12C18] text-white shadow-[0_0_10px_rgba(241,44,24,0.18)]'
                    : 'bg-[#1B1B23] border-[#2C2C38] text-[#B0B0BC] hover:text-white hover:bg-[#24242F]'
                }`}
              >
                <div className="text-[10.5px] font-bold leading-tight truncate">{m.name}</div>
                <div className="text-[8.5px] text-[#8E8E9A] leading-tight mt-0.5 truncate">
                  {m.desc}
                </div>
              </button>
            );
          })}
        </div>

        {/* Live Scrolling Pitch-Tracking Graph + Readout */}
        <div className="bg-[#1A1A22] border border-[#2C2C38] rounded-xl p-2 space-y-1.5">
          <PitchTrackingCanvas trackId={track.id} enabled={ap.enabled} />
          <div className="flex items-center justify-between text-[10px] px-1">
            <div className="flex items-center gap-2">
              <span className="text-[#67E8F9] font-mono font-bold">
                In: {telemetry.detectedHz > 0 ? midiToNoteName(telemetry.detectedMidi) : '—'}
              </span>
              <span className="text-[#5E5E6A]">→</span>
              <span className="text-[#FF6454] font-mono font-bold">
                Out: {telemetry.detectedHz > 0 ? midiToNoteName(telemetry.targetMidi) : '—'}
              </span>
            </div>
            <span className="font-mono text-[#B8B8C8]">
              {telemetry.detectedHz > 0
                ? `${telemetry.centsOff >= 0 ? '+' : ''}${telemetry.centsOff.toFixed(0)} ct · ${Math.round(telemetry.detectedHz)} Hz`
                : 'Catmull-Rom + Guard S/T'}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
