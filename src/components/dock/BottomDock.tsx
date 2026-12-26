import React from 'react';
import {
  ChevronDown,
  ChevronUp,
  FileText,
  Gauge,
  Globe,
  Grid3x3,
  Music,
  Piano,
  Sliders,
  SlidersHorizontal,
  Sparkles,
  Wand2,
} from 'lucide-react';
import { useStudioStore } from '../../store/useStudioStore';
import type { DockTab } from '../../types/studio';
import { FxRack } from './FxRack';
import { VocalFreshView } from './VocalFreshView';
import { AutoPitchView } from './AutoPitchView';
import { PianoRoll } from './PianoRoll';
import { AudioClipEditor } from './AudioClipEditor';
import { VirtualInstrumentView } from './VirtualInstrumentView';
import { DrumMachineView } from './DrumMachineView';
import { SamplerView } from './SamplerView';
import { SampleLibraryView } from './SampleLibraryView';
import { MixerView } from './MixerView';
import { LyricsView } from './LyricsView';
import { TunerView } from './TunerView';

const DOCK_TABS: { id: DockTab; label: string; icon: React.ReactNode }[] = [
  { id: 'editor', label: 'Editor', icon: <Music size={12} /> },
  { id: 'instrument', label: 'Instrumento', icon: <Piano size={12} /> },
  { id: 'fx', label: 'FX', icon: <Sliders size={12} /> },
  { id: 'vocal-fresh', label: 'Vocal Fresh V3', icon: <Wand2 size={12} /> },
  { id: 'autopitch', label: 'PitchTune', icon: <Sparkles size={12} /> },
  { id: 'sampler', label: 'Sampler', icon: <Grid3x3 size={12} /> },
  { id: 'samples', label: 'Samples', icon: <Globe size={12} /> },
  { id: 'mixer', label: 'Mezclador', icon: <SlidersHorizontal size={12} /> },
  { id: 'lyrics', label: 'Letras', icon: <FileText size={12} /> },
  { id: 'tuner', label: 'Afinador', icon: <Gauge size={12} /> },
];

export const BottomDock: React.FC = () => {
  const project = useStudioStore((s) => s.project);
  const selectedTrackId = useStudioStore((s) => s.selectedTrackId);
  const selectedClipId = useStudioStore((s) => s.selectedClipId);
  const activeDockTab = useStudioStore((s) => s.activeDockTab);
  const dockHeight = useStudioStore((s) => s.dockHeight);
  const dockCollapsed = useStudioStore((s) => s.dockCollapsed);
  const setActiveDockTab = useStudioStore((s) => s.setActiveDockTab);
  const setDockHeight = useStudioStore((s) => s.setDockHeight);
  const setDockCollapsed = useStudioStore((s) => s.setDockCollapsed);
  const ensureMidiClipForTrack = useStudioStore((s) => s.ensureMidiClipForTrack);

  const selectedTrack = project.tracks.find((t) => t.id === selectedTrackId) || null;
  const selectedClip =
    project.clips.find((c) => c.id === selectedClipId) ||
    (selectedTrack ? project.clips.find((c) => c.trackId === selectedTrack.id) : null) ||
    null;

  const handleResizeStart = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    const startY = e.clientY;
    const initH = dockHeight;
    const onMove = (ev: PointerEvent) => {
      const next = initH + (startY - ev.clientY);
      setDockHeight(next);
      if (dockCollapsed && next > 120) setDockCollapsed(false);
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const renderContent = () => {
    switch (activeDockTab) {
      case 'fx':
        return <FxRack />;
      case 'vocal-fresh':
        return <VocalFreshView />;
      case 'autopitch':
        return <AutoPitchView />;
      case 'sampler':
        return <SamplerView />;
      case 'samples':
        return <SampleLibraryView />;
      case 'mixer':
        return <MixerView />;
      case 'lyrics':
        return <LyricsView />;
      case 'tuner':
        return <TunerView />;
      case 'instrument': {
        if (!selectedTrack) {
          return (
            <div className="h-full flex items-center justify-center text-xs text-[#7A7A86]">
              Seleccioná una pista de Instrumento Virtual o Drum Machine.
            </div>
          );
        }
        if (selectedTrack.type === 'drums') {
          return <DrumMachineView track={selectedTrack} />;
        }
        if (selectedTrack.type === 'sampler') {
          return <SamplerView />;
        }
        return <VirtualInstrumentView track={selectedTrack} />;
      }
      case 'editor': {
        if (!selectedTrack) {
          return (
            <div className="h-full flex items-center justify-center text-xs text-[#7A7A86]">
              Seleccioná un clip o pista para editar.
            </div>
          );
        }
        if (selectedTrack.type === 'drums') {
          return <DrumMachineView track={selectedTrack} />;
        }
        if (selectedClip && selectedClip.type === 'audio' && selectedClip.trackId === selectedTrack.id) {
          return <AudioClipEditor track={selectedTrack} clip={selectedClip} />;
        }
        if (selectedTrack.type === 'instrument' || selectedTrack.type === 'sampler') {
          const midiClip =
            selectedClip && selectedClip.type === 'midi' && selectedClip.trackId === selectedTrack.id
              ? selectedClip
              : project.clips.find((c) => c.trackId === selectedTrack.id && c.type === 'midi') ||
                null;
          if (!midiClip) {
            return (
              <div className="h-full flex flex-col items-center justify-center gap-3">
                <p className="text-xs text-[#9A9AA6]">
                  Esta pista todavía no tiene un clip MIDI para editar en el Piano Roll.
                </p>
                <button
                  onClick={() => ensureMidiClipForTrack(selectedTrack.id)}
                  className="px-4 py-1.5 rounded-lg bg-[#3B82F6] hover:bg-[#60A5FA] text-white text-xs font-bold"
                >
                  + Crear Clip MIDI
                </button>
              </div>
            );
          }
          return <PianoRoll track={selectedTrack} clip={midiClip} />;
        }
        return (
          <div className="h-full flex items-center justify-center text-xs text-[#7A7A86]">
            Grabá un clip o arrastrá un archivo WAV/MP3 a "{selectedTrack.name}" para editar su forma de onda.
          </div>
        );
      }
    }
  };

  return (
    <section
      style={{ height: dockCollapsed ? 38 : dockHeight }}
      className="bg-[#15151a] border-t border-[#272730] flex flex-col shrink-0 z-20 transition-[height] duration-75 shadow-[0_-4px_20px_rgba(0,0,0,0.3)]"
    >
      {/* Drag resize handle */}
      {!dockCollapsed && (
        <div
          onPointerDown={handleResizeStart}
          title="Arrastrá para redimensionar el panel inferior"
          className="h-[5px] -mt-[2px] cursor-ns-resize bg-transparent hover:bg-[#F12C18]/55 transition-colors shrink-0 z-30 flex items-center justify-center group"
        >
          <span className="w-8 h-[2px] rounded-full bg-[#383844] group-hover:bg-white/70 transition-colors" />
        </div>
      )}

      {/* Tab Bar */}
      <div className="h-[36px] px-2 bg-gradient-to-b from-[#1d1d24] to-[#16161c] border-b border-[#272730] flex items-center justify-between shrink-0">
        <div className="flex items-center gap-0.5 overflow-x-auto">
          {DOCK_TABS.map((tab) => {
            const active = activeDockTab === tab.id && !dockCollapsed;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveDockTab(tab.id)}
                className={`relative px-2.5 h-[36px] flex items-center gap-1.5 text-[11px] font-semibold whitespace-nowrap transition-colors ${
                  active
                    ? 'text-white bg-gradient-to-b from-[#262631] to-[#1c1c24]'
                    : 'text-[#9090a0] hover:text-white hover:bg-[#22222a]/70'
                }`}
              >
                <span className={active ? 'text-[#F12C18]' : ''}>{tab.icon}</span>
                {tab.label}
                {active && (
                  <span className="absolute bottom-0 left-0 right-0 h-[2px] bg-[#F12C18] shadow-[0_0_8px_rgba(241,44,24,0.6)]" />
                )}
              </button>
            );
          })}
        </div>

        <button
          onClick={() => setDockCollapsed(!dockCollapsed)}
          title={dockCollapsed ? 'Expandir panel inferior' : 'Contraer panel inferior'}
          className="p-1.5 rounded-md text-[#9090a0] hover:text-white hover:bg-[#262630] shrink-0 transition-colors"
        >
          {dockCollapsed ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
        </button>
      </div>

      {/* Tab Content */}
      {!dockCollapsed && <div className="flex-1 min-h-0 overflow-hidden">{renderContent()}</div>}
    </section>
  );
};
