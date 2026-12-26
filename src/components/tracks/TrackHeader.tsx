import React, { useState } from 'react';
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

export function getTrackIcon(type: TrackType, size = 14) {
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
}

export const TrackHeader: React.FC<TrackHeaderProps> = ({ track, height, selected, index }) => {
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

  const hasVf3Active = track.fxChain.some((f) => f.type === 'vocal-fresh-v3' && f.enabled);

  const [editing, setEditing] = useState(false);
  const [nameDraft, setNameDraft] = useState(track.name);
  const [menuOpen, setMenuOpen] = useState(false);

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
      onContextMenu={(e) => {
        e.preventDefault();
        e.stopPropagation();
        setSelectedTrack(track.id);
        setMenuOpen(true);
      }}
      style={{
        height,
        backgroundImage: selected
          ? `linear-gradient(90deg, ${track.color}24 0%, ${track.color}0a 35%, transparent 72%)`
          : undefined,
      }}
      className={`group relative flex border-b border-[#25252e] select-none transition-colors cursor-pointer shadow-[inset_0_1px_0_rgba(255,255,255,0.03)] ${
        selected
          ? 'bg-[#21212b] shadow-[inset_0_1px_0_rgba(255,255,255,0.08),inset_0_-1px_0_rgba(255,255,255,0.06)]'
          : 'bg-[#17171d] hover:bg-[#1d1d24]'
      }`}
    >
      {/* Left color strip (clickable to cycle color) */}
      <button
        onClick={cycleColor}
        title="Cambiar color de pista"
        style={{
          backgroundColor: track.color,
          boxShadow: selected ? `0 0 10px ${track.color}77` : undefined,
        }}
        className={`shrink-0 h-full hover:brightness-125 transition-all ${
          selected ? 'w-1.5' : 'w-1'
        }`}
      />

      <div className="flex-1 min-w-0 px-2 py-1.5 flex flex-col justify-between">
        {/* Top Row: Icon, Name, Buttons, Menu */}
        <div className="flex items-center gap-1 min-w-0">
          <div className="relative shrink-0">
            <div
              style={{
                color: track.color,
                backgroundColor: `${track.color}18`,
                borderColor: selected ? `${track.color}55` : `${track.color}2a`,
              }}
              className="w-6 h-6 rounded-md border flex items-center justify-center shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]"
            >
              {getTrackIcon(track.type, 13)}
            </div>
            {index !== undefined && (
              <span className="absolute -top-1 -left-1 px-0.5 min-w-[12px] h-[12px] rounded-sm bg-[#101014] border border-[#30303b] text-[7.5px] font-mono font-bold text-[#c4c4d2] flex items-center justify-center leading-none">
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
                className="w-full bg-[#121214] border border-[#F12C18] rounded px-1 py-0.5 text-[11px] font-semibold text-white outline-none"
              />
            ) : (
              <div
                onDoubleClick={(e) => {
                  e.stopPropagation();
                  setNameDraft(track.name);
                  setEditing(true);
                }}
                title={`${track.name} (doble clic para renombrar · clic derecho para opciones)`}
                className="text-[11.5px] font-semibold text-[#F4F4F6] truncate leading-tight"
              >
                {track.name}
              </div>
            )}
            <div className="text-[9.5px] text-[#7A7A86] truncate leading-tight">
              {track.fxPresetName || (track.fxChain.length ? `${track.fxChain.length} FX` : 'Sin FX')}
            </div>
          </div>

          {/* Quick Vocal Fresh V3 button on Voice tracks */}
          {track.type === 'voice' && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                openVocalFreshForTrack(track.id);
              }}
              title="Abrir Vocal Fresh V3 (Auto-Mix Vocal)"
              className={`shrink-0 px-1.5 py-0.5 rounded text-[9px] font-extrabold tracking-tight flex items-center gap-0.5 border transition-all ${
                hasVf3Active
                  ? 'bg-[#06B6D4] border-[#67E8F9] text-[#082F38] shadow-[0_0_8px_rgba(6,182,212,0.5)]'
                  : 'bg-[#06B6D4]/15 border-[#06B6D4]/45 text-[#67E8F9] hover:bg-[#06B6D4] hover:text-[#082F38]'
              }`}
            >
              <Sparkles size={9} /> VF3
            </button>
          )}

          {/* Quick Delete button (visible on hover or when selected) */}
          <button
            onClick={(e) => {
              e.stopPropagation();
              deleteTrack(track.id);
            }}
            title="Eliminar pista (Supr)"
            className={`p-0.5 rounded text-[#8E8E9A] hover:text-[#FF6454] hover:bg-[#F12C18]/15 transition-opacity shrink-0 ${
              selected ? 'opacity-75 hover:opacity-100' : 'opacity-0 group-hover:opacity-100'
            }`}
          >
            <Trash2 size={12} />
          </button>

          {/* Track menu */}
          <div className="relative shrink-0">
            <button
              onClick={(e) => {
                e.stopPropagation();
                setMenuOpen((v) => !v);
              }}
              className="p-0.5 rounded text-[#7A7A86] hover:text-white hover:bg-[#2E2E36]"
              title="Opciones de pista (clic derecho)"
            >
              <MoreVertical size={13} />
            </button>
            {menuOpen && (
              <div
                onClick={(e) => e.stopPropagation()}
                onMouseLeave={() => setMenuOpen(false)}
                className="absolute right-0 top-full mt-1 w-40 bg-[#1F1F25] border border-[#34343E] rounded-md shadow-xl py-1 z-40"
              >
                <button
                  onClick={() => {
                    setNameDraft(track.name);
                    setEditing(true);
                    setMenuOpen(false);
                  }}
                  className="w-full flex items-center justify-between px-2.5 py-1.5 text-[11px] text-[#E0E0E8] hover:bg-[#2B2B34]"
                >
                  <span>Renombrar pista</span>
                </button>
                <button
                  onClick={() => {
                    duplicateTrack(track.id);
                    setMenuOpen(false);
                  }}
                  className="w-full flex items-center justify-between px-2.5 py-1.5 text-[11px] text-[#E0E0E8] hover:bg-[#2B2B34]"
                >
                  <span className="flex items-center gap-2">
                    <Copy size={12} /> Duplicar pista
                  </span>
                  <span className="text-[9px] font-mono text-[#7A7A86]">^D</span>
                </button>
                <button
                  onClick={() => {
                    deleteTrack(track.id);
                    setMenuOpen(false);
                  }}
                  className="w-full flex items-center justify-between px-2.5 py-1.5 text-[11px] text-[#FF6454] hover:bg-[#F12C18]/15"
                >
                  <span className="flex items-center gap-2">
                    <Trash2 size={12} /> Eliminar pista
                  </span>
                  <span className="text-[9px] font-mono opacity-80">Supr</span>
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Bottom Row: M / S / R / Monitor / Auto + Fader + Pan + VU */}
        <div className="flex items-center gap-1.5">
          <div className="flex items-center gap-0.5 shrink-0">
            <button
              onClick={(e) => {
                e.stopPropagation();
                toggleMute(track.id);
              }}
              title="Mute — Silenciar pista (M)"
              className={`w-5 h-5 rounded text-[10px] font-bold transition-colors ${
                track.muted
                  ? 'bg-[#F59E0B] text-[#121214]'
                  : 'bg-[#26262E] text-[#9A9AA6] hover:text-white'
              }`}
            >
              M
            </button>
            <button
              onClick={(e) => {
                e.stopPropagation();
                toggleSolo(track.id);
              }}
              title="Solo (Shift+S)"
              className={`w-5 h-5 rounded text-[10px] font-bold transition-colors ${
                track.solo
                  ? 'bg-[#3B82F6] text-white'
                  : 'bg-[#26262E] text-[#9A9AA6] hover:text-white'
              }`}
            >
              S
            </button>
            <button
              onClick={(e) => {
                e.stopPropagation();
                toggleArm(track.id);
              }}
              title="Armar solo esta pista para grabar (A / Shift+R)"
              className={`w-5 h-5 rounded text-[10px] font-bold transition-colors ${
                track.armed
                  ? 'bg-[#F12C18] text-white'
                  : 'bg-[#26262E] text-[#9A9AA6] hover:text-white'
              }`}
            >
              R
            </button>
            <button
              onClick={handleMonitor}
              title="Monitoreo de entrada en vivo (I / Shift+M)"
              className={`w-5 h-5 rounded flex items-center justify-center transition-colors ${
                track.monitor
                  ? 'bg-[#10B981] text-[#121214]'
                  : 'bg-[#26262E] text-[#9A9AA6] hover:text-white'
              }`}
            >
              <Headphones size={11} />
            </button>
            <button
              onClick={(e) => {
                e.stopPropagation();
                toggleAutomationLane(track.id);
              }}
              title="Automatización (Volumen / Pan)"
              className={`w-5 h-5 rounded flex items-center justify-center transition-colors ${
                track.automation.visible
                  ? 'bg-[#84CC16] text-[#121214]'
                  : 'bg-[#26262E] text-[#9A9AA6] hover:text-white'
              }`}
            >
              <Activity size={11} />
            </button>
          </div>

          {/* Horizontal volume fader */}
          <div className="flex-1 flex flex-col justify-center min-w-[48px]" onClick={(e) => e.stopPropagation()}>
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

          {/* Mini Pan knob */}
          <div
            onClick={(e) => e.stopPropagation()}
            className="shrink-0 -my-1 scale-[0.72] origin-center -mx-2"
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
      </div>

      {/* Real-time stereo VU meter */}
      <div className="pr-1.5 py-2 flex items-center">
        <VuMeter trackId={track.id} width={10} height={Math.max(36, height - 18)} orientation="vertical" />
      </div>
    </div>
  );
};
