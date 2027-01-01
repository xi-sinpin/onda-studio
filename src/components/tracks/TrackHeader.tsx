import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  Copy,
  Drum,
  Grid3x3,
  Guitar,
  Headphones,
  Mic,
  MoreVertical,
  Music2,
  Piano,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { Track, TrackType } from '../../types/studio';
import { useStudioStore } from '../../store/useStudioStore';
import { audioEngine } from '../../audio/AudioEngine';
import { TRACK_COLORS, formatDb } from '../../utils/music';
import { VuMeter } from '../common/VuMeter';
import { Knob } from '../common/Knob';

export function getTrackIcon(type: TrackType, size = 13) {
  switch (type) {
    case 'voice':
      return <Mic size={size} />;
    case 'instrument':
      return <Piano size={size} />;
    case 'drums':
      return <Drum size={size} />;
    case 'sampler':
      return <Grid3x3 size={size} />;
    case 'guitar':
      return <Guitar size={size} />;
    case 'bass':
      return <Music2 size={size} />;
  }
}

interface TrackHeaderProps {
  track: Track;
  height: number;
  selected: boolean;
  index?: number;
  compact?: boolean;
}

const TrackHeaderInner: React.FC<TrackHeaderProps> = ({
  track,
  height,
  selected,
  index,
  compact = false,
}) => {
  const setSelectedTrack = useStudioStore((s) => s.setSelectedTrack);
  const updateTrack = useStudioStore((s) => s.updateTrack);
  const toggleMute = useStudioStore((s) => s.toggleMute);
  const toggleSolo = useStudioStore((s) => s.toggleSolo);
  const toggleArm = useStudioStore((s) => s.toggleArm);
  const toggleMonitor = useStudioStore((s) => s.toggleMonitor);
  const toggleAutomationLane = useStudioStore((s) => s.toggleAutomationLane);
  const duplicateTrack = useStudioStore((s) => s.duplicateTrack);
  const deleteTrack = useStudioStore((s) => s.deleteTrack);
  const openVocalFreshForTrack = useStudioStore((s) => s.openVocalFreshForTrack);
  const setHintText = useStudioStore((s) => s.setHintText);

  const hasVf3Active = track.fxChain.some((f) => f.type === 'vocal-fresh-v3' && f.enabled);

  const [editing, setEditing] = useState(false);
  const [nameDraft, setNameDraft] = useState(track.name);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuWrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (menuWrapRef.current && !menuWrapRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    window.addEventListener('pointerdown', onPointerDown);
    return () => window.removeEventListener('pointerdown', onPointerDown);
  }, [menuOpen]);

  const handleMonitor = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!track.monitor) {
      await audioEngine.ensureMicrophone();
    }
    toggleMonitor(track.id);
  };

  const handleCommitName = () => {
    updateTrack(track.id, { name: nameDraft.trim() || track.name });
    setEditing(false);
  };

  const cycleColor = (e: React.MouseEvent) => {
    e.stopPropagation();
    const idx = TRACK_COLORS.indexOf(track.color);
    const next = TRACK_COLORS[(idx + 1) % TRACK_COLORS.length];
    updateTrack(track.id, { color: next });
  };

  return (
    <div
      data-track-header={track.id}
      onClick={() => setSelectedTrack(track.id)}
      onMouseEnter={() =>
        setHintText(`Pista ${index !== undefined ? index + 1 : ''}: ${track.name} · Doble clic renombrar`)
      }
      onContextMenu={(e) => {
        e.preventDefault();
        e.stopPropagation();
        setSelectedTrack(track.id);
        setMenuOpen(true);
      }}
      style={{
        height,
        backgroundImage: selected
          ? `linear-gradient(90deg, ${track.color}28 0%, ${track.color}0a 40%, transparent 80%)`
          : undefined,
      }}
      className={`group relative flex border-b border-[#12151a] select-none transition-colors cursor-pointer shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] ${
        selected
          ? 'bg-[#2c333e]'
          : 'bg-[#232830] hover:bg-[#292f39]'
      }`}
    >
      {/* Left color strip (clickable to cycle color) */}
      <button
        onClick={cycleColor}
        title="Cambiar color de pista"
        style={{
          backgroundColor: track.color,
          boxShadow: selected ? `0 0 8px ${track.color}88` : undefined,
        }}
        className={`shrink-0 h-full hover:brightness-125 transition-all ${
          selected ? 'w-1.5' : 'w-1'
        }`}
      />

      <div className="flex-1 min-w-0 px-1.5 py-1 flex flex-col justify-between">
        {/* Top Row: Icon, Name, Lime Mute LED, Menu */}
        <div className="flex items-center gap-1 min-w-0">
          <div className="relative shrink-0">
            <div
              style={{
                color: track.color,
                backgroundColor: `${track.color}1c`,
                borderColor: selected ? `${track.color}66` : `${track.color}30`,
              }}
              className="w-5 h-5 rounded border flex items-center justify-center"
            >
              {getTrackIcon(track.type, 11)}
            </div>
            {index !== undefined && (
              <span className="absolute -top-1 -left-1 px-0.5 min-w-[10px] h-[10px] rounded-[2px] bg-[#14181e] border border-[#323945] text-[7px] font-mono font-bold text-[#c7d0dd] flex items-center justify-center leading-none">
                {index + 1}
              </span>
            )}
          </div>

          <div className="flex-1 min-w-0 pl-0.5">
            {editing ? (
              <input
                autoFocus
                value={nameDraft}
                onChange={(e) => setNameDraft(e.target.value)}
                onBlur={handleCommitName}
                onClick={(e) => e.stopPropagation()}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleCommitName();
                  if (e.key === 'Escape') {
                    setNameDraft(track.name);
                    setEditing(false);
                  }
                }}
                className="w-full bg-[#12151a] border border-[#ff7a1a] rounded px-1 py-0.5 text-[10.5px] font-semibold text-white outline-none"
              />
            ) : (
              <div
                onDoubleClick={(e) => {
                  e.stopPropagation();
                  setNameDraft(track.name);
                  setEditing(true);
                }}
                title={`${track.name} (doble clic para renombrar)`}
                className={`${compact ? 'text-[10.5px]' : 'text-[11px]'} font-semibold text-[#eef2f7] truncate leading-tight`}
              >
                {track.name}
              </div>
            )}
            {!compact && (
              <div className="text-[8.5px] text-[#838d9c] truncate leading-tight">
                {track.fxPresetName || (track.fxChain.length ? `${track.fxChain.length} FX` : 'Sin FX')}
              </div>
            )}
          </div>

          {/* Quick Vocal Fresh V3 button on Voice tracks (desktop row 1) */}
          {!compact && track.type === 'voice' && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                openVocalFreshForTrack(track.id);
              }}
              title="Abrir Vocal Fresh V3"
              className={`shrink-0 px-1 py-0.5 rounded text-[8px] font-extrabold flex items-center gap-0.5 border transition-all ${
                hasVf3Active
                  ? 'bg-[#06B6D4] border-[#67E8F9] text-[#05232b]'
                  : 'bg-[#06B6D4]/15 border-[#06B6D4]/45 text-[#67E8F9] hover:bg-[#06B6D4] hover:text-[#05232b]'
              }`}
            >
              <Sparkles size={8} /> VF3
            </button>
          )}

          {/* FL-Style Lime-Green Mute LED */}
          <button
            onClick={(e) => {
              e.stopPropagation();
              toggleMute(track.id);
            }}
            title={track.muted ? 'Activar pista (M)' : 'Silenciar pista (M)'}
            className={`${compact ? 'w-5 h-5' : 'w-4 h-4'} rounded-full bg-[#15181e] border border-[#0b0d10] flex items-center justify-center shrink-0 shadow-[inset_0_1px_2px_rgba(0,0,0,0.8)]`}
          >
            <span
              className={`${compact ? 'w-3 h-3' : 'w-2.5 h-2.5'} rounded-full transition-all ${
                track.muted ? 'bg-[#363d48]' : 'fl-led-green'
              }`}
            />
          </button>

          {/* Track menu */}
          <div ref={menuWrapRef} className="relative shrink-0">
            <button
              onClick={(e) => {
                e.stopPropagation();
                setMenuOpen((v) => !v);
              }}
              className={`${compact ? 'p-1' : 'p-0.5'} rounded text-[#8a94a3] hover:text-white hover:bg-[#353d4a]`}
              title="Opciones de pista"
            >
              <MoreVertical size={compact ? 14 : 12} />
            </button>
            {menuOpen && (
              <div
                onClick={(e) => e.stopPropagation()}
                className="absolute right-0 top-full mt-1 w-40 bg-[#232830] border border-[#3a4250] rounded-md shadow-2xl py-1 z-40"
              >
                <button
                  onClick={() => {
                    setNameDraft(track.name);
                    setEditing(true);
                    setMenuOpen(false);
                  }}
                  className="w-full flex items-center px-2.5 py-2 md:py-1.5 text-[11px] text-[#e6eaf0] hover:bg-[#313946]"
                >
                  Renombrar pista
                </button>
                <button
                  onClick={() => {
                    duplicateTrack(track.id);
                    setMenuOpen(false);
                  }}
                  className="w-full flex items-center justify-between px-2.5 py-2 md:py-1.5 text-[11px] text-[#e6eaf0] hover:bg-[#313946]"
                >
                  <span className="flex items-center gap-2">
                    <Copy size={11} /> Duplicar
                  </span>
                  <span className="text-[9px] font-mono text-[#8a94a3]">^D</span>
                </button>
                <button
                  onClick={() => {
                    deleteTrack(track.id);
                    setMenuOpen(false);
                  }}
                  className="w-full flex items-center justify-between px-2.5 py-2 md:py-1.5 text-[11px] text-[#ff7366] hover:bg-[#ff3b30]/15"
                >
                  <span className="flex items-center gap-2">
                    <Trash2 size={11} /> Eliminar
                  </span>
                  <span className="text-[9px] font-mono opacity-80">Supr</span>
                </button>
              </div>
            )}
          </div>
        </div>

        {compact ? (
          <>
            {/* Compact Row 2: Bigger S / R / Mon / VF3 tap targets */}
            <div className="flex items-center gap-0.5 pr-0.5">
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  toggleSolo(track.id);
                }}
                title="Solo"
                className={`w-[21px] h-[22px] rounded-[4px] text-[9px] font-bold transition-colors shrink-0 ${
                  track.solo
                    ? 'bg-[#3B82F6] text-white'
                    : 'bg-[#1a1e24] text-[#95a0b0] border border-[#12151a]'
                }`}
              >
                S
              </button>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  toggleArm(track.id);
                }}
                title="Armar para grabar"
                className={`w-[21px] h-[22px] rounded-[4px] text-[9px] font-bold transition-colors shrink-0 ${
                  track.armed
                    ? 'bg-[#ff3b30] text-white'
                    : 'bg-[#1a1e24] text-[#95a0b0] border border-[#12151a]'
                }`}
              >
                R
              </button>
              <button
                onClick={handleMonitor}
                title="Monitoreo en vivo"
                className={`w-[21px] h-[22px] rounded-[4px] flex items-center justify-center transition-colors shrink-0 ${
                  track.monitor
                    ? 'bg-[#7ce838] text-[#11190b]'
                    : 'bg-[#1a1e24] text-[#95a0b0] border border-[#12151a]'
                }`}
              >
                <Headphones size={10.5} />
              </button>
              {track.type === 'voice' && (
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    openVocalFreshForTrack(track.id);
                  }}
                  title="Vocal Fresh V3"
                  className={`ml-auto h-[22px] px-1 rounded-[4px] text-[8px] font-extrabold flex items-center gap-0.5 border shrink-0 transition-all ${
                    hasVf3Active
                      ? 'bg-[#06B6D4] border-[#67E8F9] text-[#05232b]'
                      : 'bg-[#06B6D4]/15 border-[#06B6D4]/45 text-[#67E8F9]'
                  }`}
                >
                  <Sparkles size={8} /> VF3
                </button>
              )}
            </div>

            {/* Compact Row 3: Full-width Volume Fader */}
            <div className="flex items-center" onClick={(e) => e.stopPropagation()}>
              <input
                type="range"
                min={0}
                max={1.5}
                step={0.01}
                value={track.volume}
                onChange={(e) => updateTrack(track.id, { volume: parseFloat(e.target.value) })}
                title={`Volumen: ${formatDb(track.volume)}`}
                className="bl-slider w-full touch-none"
              />
            </div>
          </>
        ) : (
          /* Desktop Bottom Row: S / R / Mon / Auto + Volume + Mini Pan */
          <div className="flex items-center gap-1">
            <div className="flex items-center gap-0.5 shrink-0">
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  toggleSolo(track.id);
                }}
                title="Solo (Shift+S)"
                className={`w-[18px] h-[18px] rounded-[3px] text-[9px] font-bold transition-colors ${
                  track.solo
                    ? 'bg-[#3B82F6] text-white'
                    : 'bg-[#1a1e24] text-[#95a0b0] hover:text-white border border-[#12151a]'
                }`}
              >
                S
              </button>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  toggleArm(track.id);
                }}
                title="Armar para grabar (A)"
                className={`w-[18px] h-[18px] rounded-[3px] text-[9px] font-bold transition-colors ${
                  track.armed
                    ? 'bg-[#ff3b30] text-white'
                    : 'bg-[#1a1e24] text-[#95a0b0] hover:text-white border border-[#12151a]'
                }`}
              >
                R
              </button>
              <button
                onClick={handleMonitor}
                title="Monitoreo en vivo (I)"
                className={`w-[18px] h-[18px] rounded-[3px] flex items-center justify-center transition-colors ${
                  track.monitor
                    ? 'bg-[#7ce838] text-[#11190b]'
                    : 'bg-[#1a1e24] text-[#95a0b0] hover:text-white border border-[#12151a]'
                }`}
              >
                <Headphones size={10} />
              </button>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  toggleAutomationLane(track.id);
                }}
                title="Automatización"
                className={`w-[18px] h-[18px] rounded-[3px] flex items-center justify-center transition-colors ${
                  track.automation.visible
                    ? 'bg-[#ff7a1a] text-[#140a02]'
                    : 'bg-[#1a1e24] text-[#95a0b0] hover:text-white border border-[#12151a]'
                }`}
              >
                <Activity size={10} />
              </button>
            </div>

            <div
              className="flex-1 flex flex-col justify-center min-w-[44px]"
              onClick={(e) => e.stopPropagation()}
            >
              <input
                type="range"
                min={0}
                max={1.5}
                step={0.01}
                value={track.volume}
                onChange={(e) => updateTrack(track.id, { volume: parseFloat(e.target.value) })}
                title={`Volumen: ${formatDb(track.volume)}`}
                className="bl-slider w-full"
              />
            </div>

            <div
              onClick={(e) => e.stopPropagation()}
              className="shrink-0 -my-1.5 scale-[0.68] origin-center -mx-2"
            >
              <Knob
                label=""
                value={track.pan}
                min={-1}
                max={1}
                step={0.02}
                defaultValue={0}
                size={34}
                color={track.color}
                onChange={(val) => updateTrack(track.id, { pan: val })}
                formatValue={(v) =>
                  Math.abs(v) < 0.03 ? 'C' : v < 0 ? `L${Math.round(-v * 100)}` : `R${Math.round(v * 100)}`
                }
              />
            </div>
          </div>
        )}
      </div>

      {/* Stereo VU meter */}
      <div className="pr-1 py-1.5 flex items-center">
        <VuMeter
          trackId={track.id}
          width={compact ? 6 : 9}
          height={Math.max(34, height - 14)}
          orientation="vertical"
        />
      </div>
    </div>
  );
};

export const TrackHeader = React.memo(TrackHeaderInner);
