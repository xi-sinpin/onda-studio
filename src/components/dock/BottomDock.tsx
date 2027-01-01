import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  Drum,
  FileText,
  Gauge,
  Globe,
  Grid3x3,
  Maximize2,
  Minimize2,
  Music,
  Piano,
  Plus,
  Sliders,
  SlidersHorizontal,
  Sparkles,
  Wand2,
  Wrench,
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

interface DockTabItem {
  id: DockTab;
  label: string;
  icon: React.ReactNode;
  color: string;
  shortcut?: string;
  badge?: string;
  hint: string;
}

const CORE_TABS: DockTabItem[] = [
  {
    id: 'channel-rack',
    label: 'Channel Rack',
    icon: <Drum size={11.5} />,
    color: '#ff7a1a',
    shortcut: 'F6',
    hint: 'Channel Rack: secuenciador por pasos y patrones A–H (F6)',
  },
  {
    id: 'editor',
    label: 'Piano Roll',
    icon: <Music size={11.5} />,
    color: '#65cea0',
    shortcut: 'F7',
    hint: 'Piano Roll MIDI y editor de clips de audio (F7)',
  },
  {
    id: 'mixer',
    label: 'Mezclador',
    icon: <SlidersHorizontal size={11.5} />,
    color: '#7ce838',
    shortcut: 'F9',
    hint: 'Mezclador multipista con Master e Inspector FX (F9)',
  },
  {
    id: 'fx',
    label: 'Slots FX',
    icon: <Sliders size={11.5} />,
    color: '#ffb020',
    hint: 'Pedalera y cadena de 41 efectos DSP en tiempo real',
  },
];

const VOCAL_TABS: DockTabItem[] = [
  {
    id: 'vocal-fresh',
    label: 'Vocal Fresh',
    icon: <Wand2 size={11.5} />,
    color: '#2dd4bf',
    badge: 'V3',
    hint: 'Vocal Fresh V3: mezcla vocal inteligente en 1 clic',
  },
  {
    id: 'autopitch',
    label: 'PitchTune',
    icon: <Sparkles size={11.5} />,
    color: '#c084fc',
    hint: 'PitchTune Pro: afinación vocal automática en tiempo real',
  },
];

const GENERATOR_TABS: DockTabItem[] = [
  {
    id: 'instrument',
    label: 'Sintetizador',
    icon: <Piano size={11.5} />,
    color: '#60a5fa',
    hint: 'Instrumento virtual y teclado MIDI interactivo',
  },
  {
    id: 'sampler',
    label: 'Sampler',
    icon: <Grid3x3 size={11.5} />,
    color: '#fb923c',
    hint: 'Sampler 16 Pads estilo MPC, chop y disparo MIDI',
  },
];

interface ExtraToolItem {
  id: DockTab;
  label: string;
  shortLabel: string;
  desc: string;
  icon: React.ReactNode;
  color: string;
}

const EXTRA_TOOLS: ExtraToolItem[] = [
  {
    id: 'samples',
    label: 'Librería CC0 (105)',
    shortLabel: 'Librería',
    desc: 'Buscador de sonidos libres de derechos',
    icon: <Globe size={13} />,
    color: '#38bdf8',
  },
  {
    id: 'lyrics',
    label: 'Bloc de Letras',
    shortLabel: 'Letras',
    desc: 'Escribí versos y guías mientras grabás',
    icon: <FileText size={13} />,
    color: '#f472b6',
  },
  {
    id: 'tuner',
    label: 'Afinador Cromático',
    shortLabel: 'Afinador',
    desc: 'Detector de nota y frecuencia en vivo',
    icon: <Gauge size={13} />,
    color: '#a3e635',
  },
];

const MOBILE_TAB_META: Record<DockTab, { title: string; color: string }> = {
  'channel-rack': { title: 'Channel Rack', color: '#ff9138' },
  editor: { title: 'Piano Roll / Editor', color: '#65cea0' },
  mixer: { title: 'Mezclador', color: '#7ce838' },
  fx: { title: 'Slots FX', color: '#ffb020' },
  'vocal-fresh': { title: 'Vocal Fresh V3', color: '#2dd4bf' },
  autopitch: { title: 'PitchTune Pro', color: '#c084fc' },
  instrument: { title: 'Sintetizador', color: '#60a5fa' },
  sampler: { title: 'Sampler 16 Pads', color: '#fb923c' },
  samples: { title: 'Librería CC0 (105)', color: '#38bdf8' },
  lyrics: { title: 'Bloc de Letras', color: '#f472b6' },
  tuner: { title: 'Afinador Cromático', color: '#a3e635' },
};

export const BottomDock: React.FC<{ mobileFullHeight?: boolean }> = ({
  mobileFullHeight = false,
}) => {
  const project = useStudioStore((s) => s.project);
  const selectedTrackId = useStudioStore((s) => s.selectedTrackId);
  const selectedClipId = useStudioStore((s) => s.selectedClipId);
  const activeDockTab = useStudioStore((s) => s.activeDockTab);
  const dockHeight = useStudioStore((s) => s.dockHeight);
  const dockCollapsed = useStudioStore((s) => s.dockCollapsed);
  const dockMaximized = useStudioStore((s) => s.dockMaximized);
  const setActiveDockTab = useStudioStore((s) => s.setActiveDockTab);
  const setDockHeight = useStudioStore((s) => s.setDockHeight);
  const setDockCollapsed = useStudioStore((s) => s.setDockCollapsed);
  const setDockMaximized = useStudioStore((s) => s.setDockMaximized);
  const setMobilePane = useStudioStore((s) => s.setMobilePane);
  const ensureMidiClipForTrack = useStudioStore((s) => s.ensureMidiClipForTrack);
  const addTrack = useStudioStore((s) => s.addTrack);
  const setSelectedTrack = useStudioStore((s) => s.setSelectedTrack);
  const addToast = useStudioStore((s) => s.addToast);
  const setHintText = useStudioStore((s) => s.setHintText);

  const [toolsMenuOpen, setToolsMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!toolsMenuOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setToolsMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setToolsMenuOpen(false);
      }
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [toolsMenuOpen]);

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
      if (dockMaximized) setDockMaximized(false);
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
      case 'channel-rack': {
        const drumTrack =
          (selectedTrack && selectedTrack.type === 'drums' ? selectedTrack : null) ||
          project.tracks.find((t) => t.type === 'drums') ||
          null;
        if (!drumTrack) {
          return (
            <div className="h-full bg-[#1b2027] flex flex-col items-center justify-center gap-3 px-4 text-center">
              <div className="w-10 h-10 rounded-xl bg-[#ff7a1a]/15 border border-[#ff7a1a]/40 flex items-center justify-center text-[#ff9138]">
                <Drum size={20} />
              </div>
              <div className="space-y-0.5">
                <div className="text-sm font-bold text-white">Channel Rack vacío</div>
                <p className="text-[11.5px] text-[#98a2b0] max-w-md">
                  Inicializá el secuenciador de 8 canales con 10 kicks pro, Swing real, 16/32 pasos, Graph Editor de velocidad y patrones A–H.
                </p>
              </div>
              <div className="flex flex-wrap justify-center gap-2">
                <button
                  onClick={() => {
                    const tr = addTrack('drums', 'Channel Rack', { autoArm: false });
                    setSelectedTrack(tr.id);
                    addToast('Channel Rack de 8 canales listo (clic en pasos o cargá un Groove)', 'success');
                  }}
                  className="daw-btn-primary px-4 py-1.5 rounded-lg text-xs font-extrabold text-[#140a02] flex items-center gap-1.5"
                >
                  <Plus size={13} /> Inicializar Channel Rack (8 Canales + Kicks Pro)
                </button>
                {project.tracks.slice(0, 4).map((t) => (
                  <button
                    key={t.id}
                    onClick={() => {
                      setSelectedTrack(t.id);
                      setActiveDockTab(t.type === 'instrument' ? 'instrument' : 'fx');
                    }}
                    className="daw-btn px-2.5 py-1 rounded-md text-[10.5px] font-semibold text-[#d8e0eb]"
                  >
                    Ir a {t.name}
                  </button>
                ))}
              </div>
            </div>
          );
        }
        return <DrumMachineView track={drumTrack} />;
      }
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
            <div className="h-full bg-[#1a1f26] flex items-center justify-center text-xs text-[#8892a2]">
              Seleccioná una pista de Instrumento Virtual o creá una desde el Explorador.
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
            <div className="h-full bg-[#1a1f26] flex items-center justify-center text-xs text-[#8892a2]">
              Seleccioná un clip o pista para abrir el Piano Roll o Editor de Audio.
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
              <div className="h-full bg-[#1a1f26] flex flex-col items-center justify-center gap-3">
                <p className="text-xs text-[#9ea8b8]">
                  Esta pista todavía no tiene un clip MIDI para editar en el Piano Roll.
                </p>
                <button
                  onClick={() => ensureMidiClipForTrack(selectedTrack.id)}
                  className="px-4 py-1.5 rounded-lg bg-[#65cea0] hover:bg-[#7ee0b4] text-[#0c2118] text-xs font-extrabold"
                >
                  + Crear Clip MIDI
                </button>
              </div>
            );
          }
          return <PianoRoll track={selectedTrack} clip={midiClip} />;
        }
        return (
          <div className="h-full bg-[#1a1f26] flex items-center justify-center text-xs text-[#8892a2]">
            Grabá un clip o arrastrá un WAV/MP3 a "{selectedTrack.name}" para editar su forma de onda.
          </div>
        );
      }
    }
  };

  const activeExtraTool = EXTRA_TOOLS.find((t) => t.id === activeDockTab) || null;
  const openMenuUpward = dockCollapsed || (!dockMaximized && dockHeight < 240);

  const renderTabPill = (tab: DockTabItem) => {
    const active = activeDockTab === tab.id && !dockCollapsed;
    const displayLabel =
      tab.id === 'editor' && selectedClip?.type === 'audio' ? 'Editor Audio' : tab.label;
    const fxCount = tab.id === 'fx' && selectedTrack ? selectedTrack.fxChain.length : 0;

    return (
      <button
        key={tab.id}
        type="button"
        onClick={() => {
          setActiveDockTab(tab.id);
          setToolsMenuOpen(false);
        }}
        onMouseEnter={() => setHintText(tab.hint)}
        title={tab.shortcut ? `${displayLabel} (${tab.shortcut})` : displayLabel}
        className={
          active
            ? 'h-[28px] px-2.5 rounded-[5px] bg-gradient-to-b from-[#36404e] to-[#252c37] text-white border border-[#4b576b]/85 shadow-[0_1px_4px_rgba(0,0,0,0.55)] flex items-center gap-1.5 text-[11px] font-bold whitespace-nowrap transition-all'
            : 'h-[28px] px-2 rounded-[5px] text-[#96a1b3] hover:text-white hover:bg-[#222934]/80 border border-transparent flex items-center gap-1.5 text-[11px] font-semibold whitespace-nowrap transition-all'
        }
      >
        <span
          className={`w-1.5 h-1.5 rounded-full shrink-0 transition-all ${
            active ? '' : 'bg-[#3a4352]'
          }`}
          style={
            active
              ? { backgroundColor: tab.color, boxShadow: `0 0 7px ${tab.color}` }
              : undefined
          }
        />
        <span
          className="shrink-0"
          style={active ? { color: tab.color } : undefined}
        >
          {tab.icon}
        </span>
        <span>{displayLabel}</span>
        {tab.shortcut && (
          <kbd className="hidden xl:inline-flex px-1 py-[0.5px] rounded bg-[#14181f] border border-[#2d3645] text-[8.5px] font-mono font-semibold text-[#7f8a9c] leading-none">
            {tab.shortcut}
          </kbd>
        )}
        {tab.badge && (
          <span className="px-1 py-[0.5px] rounded bg-[#2dd4bf]/15 text-[#5eead4] border border-[#2dd4bf]/35 text-[8.5px] font-extrabold leading-none">
            {tab.badge}
          </span>
        )}
        {fxCount > 0 && (
          <span className="px-1.5 py-[0.5px] rounded-full bg-[#ffb020]/20 text-[#ffd27a] border border-[#ffb020]/40 text-[9px] font-mono font-bold leading-none tabular-nums">
            {fxCount}
          </span>
        )}
      </button>
    );
  };

  if (mobileFullHeight) {
    const isVoiceFxGroup =
      activeDockTab === 'vocal-fresh' ||
      activeDockTab === 'autopitch' ||
      activeDockTab === 'fx';
    const meta = MOBILE_TAB_META[activeDockTab];
    const displayTitle =
      activeDockTab === 'editor' && selectedClip?.type === 'audio'
        ? 'Editor Audio'
        : meta.title;

    return (
      <section className="flex-1 min-h-0 bg-[#1b2027] flex flex-col overflow-hidden">
        {/* Contextual Mobile Dock Header */}
        <div className="h-[44px] px-2 bg-gradient-to-b from-[#2a313c] to-[#1d232c] border-b border-[#101318] flex items-center justify-between gap-1.5 shrink-0 select-none overflow-hidden">
          {isVoiceFxGroup ? (
            <div className="flex items-center gap-0.5 p-0.5 rounded-lg bg-[#12161c] border border-[#0c0f14] shrink-0">
              {(
                [
                  { id: 'vocal-fresh', label: 'Vocal Fresh', color: '#2dd4bf' },
                  { id: 'autopitch', label: 'PitchTune', color: '#c084fc' },
                  { id: 'fx', label: 'Slots FX', color: '#ffb020' },
                ] as const
              ).map((item) => {
                const active = activeDockTab === item.id;
                const fxCount =
                  item.id === 'fx' && selectedTrack ? selectedTrack.fxChain.length : 0;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveDockTab(item.id)}
                    className={`h-[30px] px-1.5 sm:px-2 rounded-md text-[10px] sm:text-[10.5px] font-bold flex items-center gap-1 whitespace-nowrap transition-colors ${
                      active
                        ? 'bg-[#2f3847] text-white border border-[#4c596e]'
                        : 'text-[#8e99aa]'
                    }`}
                  >
                    <span
                      className="w-1.5 h-1.5 rounded-full shrink-0"
                      style={active ? { backgroundColor: item.color } : { backgroundColor: '#3a4352' }}
                    />
                    <span>{item.label}</span>
                    {fxCount > 0 && (
                      <span className="px-1 rounded-full bg-[#ffb020]/20 text-[#ffd27a] text-[8.5px] font-mono">
                        {fxCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="flex items-center gap-2 min-w-0">
              <button
                type="button"
                onClick={() => setMobilePane('playlist')}
                className="h-[30px] px-2 rounded-lg bg-[#14181f] border border-[#2f3847] text-[#cfd7e3] text-[10.5px] font-bold flex items-center gap-1 shrink-0"
              >
                <ArrowLeft size={12} /> Pistas
              </button>
              <div className="flex items-center gap-1.5 min-w-0">
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: meta.color, boxShadow: `0 0 6px ${meta.color}` }}
                />
                <span className="text-[11.5px] font-extrabold text-white truncate">
                  {displayTitle}
                </span>
              </div>
            </div>
          )}

          {/* Quick Track Switcher */}
          {project.tracks.length > 0 && (
            <select
              value={selectedTrack?.id ?? ''}
              onChange={(e) => setSelectedTrack(e.target.value)}
              aria-label="Cambiar pista activa"
              className="h-[30px] min-w-[68px] flex-1 max-w-[116px] px-1.5 rounded-lg bg-[#12161c] border border-[#2f3847] text-[10px] font-semibold text-[#e6ecf5] outline-none truncate"
            >
              {project.tracks.map((t) => (
                <option key={t.id} value={t.id} className="bg-[#1b2027]">
                  {t.name}
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="flex-1 min-h-0 overflow-hidden">{renderContent()}</div>
      </section>
    );
  }

  return (
    <section
      style={{
        height: dockCollapsed ? 38 : dockMaximized ? 'calc(100vh - 66px)' : dockHeight,
      }}
      className="bg-[#1b2027] border-t border-[#12151a] flex flex-col shrink-0 z-20 transition-[height] duration-100 shadow-[0_-4px_20px_rgba(0,0,0,0.42)]"
    >
      {/* Drag resize handle */}
      {!dockCollapsed && !dockMaximized && (
        <div
          onPointerDown={handleResizeStart}
          title="Arrastrá para redimensionar el panel inferior"
          className="h-[4px] -mt-[2px] cursor-ns-resize bg-transparent hover:bg-[#ff7a1a]/65 transition-colors shrink-0 z-30 flex items-center justify-center group"
        >
          <span className="w-9 h-[2px] rounded-full bg-[#434d5e] group-hover:bg-white/80 transition-colors" />
        </div>
      )}

      {/* Hardware Workspace Bar */}
      <div className="h-[38px] px-2 bg-gradient-to-b from-[#2a313c] via-[#222831] to-[#1a1f27] border-b border-[#101318] flex items-center justify-between gap-1.5 shrink-0 select-none">
        {/* Left/Center: 3 Recessed Hardware Capsules */}
        <div className="flex items-center gap-1.5 min-w-0">
          {/* Capsule 1: Ventanas */}
          <div className="p-[3px] rounded-lg bg-[#13171d] border border-[#0c0f14] shadow-[inset_0_1px_3px_rgba(0,0,0,0.65)] flex items-center gap-0.5 shrink-0">
            <span className="hidden 2xl:inline px-1.5 text-[8px] font-extrabold tracking-widest uppercase text-[#647083]">
              Ventanas
            </span>
            {CORE_TABS.map(renderTabPill)}
          </div>

          {/* Capsule 2: Voz */}
          <div className="p-[3px] rounded-lg bg-[#13171d] border border-[#0c0f14] shadow-[inset_0_1px_3px_rgba(0,0,0,0.65)] flex items-center gap-0.5 shrink-0">
            <span className="hidden 2xl:inline px-1.5 text-[8px] font-extrabold tracking-widest uppercase text-[#647083]">
              Voz
            </span>
            {VOCAL_TABS.map(renderTabPill)}
          </div>

          {/* Capsule 3: Generadores & Más */}
          <div className="p-[3px] rounded-lg bg-[#13171d] border border-[#0c0f14] shadow-[inset_0_1px_3px_rgba(0,0,0,0.65)] flex items-center gap-0.5 shrink-0">
            <span className="hidden 2xl:inline px-1.5 text-[8px] font-extrabold tracking-widest uppercase text-[#647083]">
              Gen
            </span>
            {GENERATOR_TABS.map(renderTabPill)}

            {/* Más Dropdown Trigger & Popover */}
            <div ref={menuRef} className="relative">
              <button
                type="button"
                onClick={() => setToolsMenuOpen((v) => !v)}
                onMouseEnter={() =>
                  setHintText('Más utilidades: Librería CC0, Bloc de Letras y Afinador Cromático')
                }
                aria-expanded={toolsMenuOpen}
                className={
                  activeExtraTool && !dockCollapsed
                    ? 'h-[28px] px-2 rounded-[5px] bg-gradient-to-b from-[#36404e] to-[#252c37] text-white border border-[#4b576b]/85 shadow-[0_1px_4px_rgba(0,0,0,0.55)] flex items-center gap-1 text-[10.5px] font-bold whitespace-nowrap transition-all'
                    : `h-[28px] px-2 rounded-[5px] border flex items-center gap-1 text-[10.5px] font-semibold whitespace-nowrap transition-all ${
                        toolsMenuOpen
                          ? 'text-white bg-[#222934] border-[#3d4758]'
                          : 'text-[#96a1b3] hover:text-white hover:bg-[#222934]/80 border-transparent'
                      }`
                }
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full shrink-0 transition-all ${
                    activeExtraTool && !dockCollapsed ? '' : 'bg-[#3a4352]'
                  }`}
                  style={
                    activeExtraTool && !dockCollapsed
                      ? {
                          backgroundColor: activeExtraTool.color,
                          boxShadow: `0 0 7px ${activeExtraTool.color}`,
                        }
                      : undefined
                  }
                />
                <span
                  className="shrink-0"
                  style={
                    activeExtraTool && !dockCollapsed
                      ? { color: activeExtraTool.color }
                      : undefined
                  }
                >
                  {activeExtraTool && !dockCollapsed ? activeExtraTool.icon : <Wrench size={11.5} />}
                </span>
                <span>
                  {activeExtraTool && !dockCollapsed ? activeExtraTool.shortLabel : 'Más'}
                </span>
                <ChevronDown
                  size={11}
                  className={`shrink-0 transition-transform ${
                    toolsMenuOpen ? 'rotate-180 text-white' : 'text-[#7f8a9c]'
                  }`}
                />
              </button>

              {toolsMenuOpen && (
                <div
                  className={`absolute right-0 w-64 rounded-xl bg-[#1e242d] border border-[#3a4456] shadow-[0_14px_34px_rgba(0,0,0,0.78)] p-1.5 z-50 ${
                    openMenuUpward ? 'bottom-full mb-1.5' : 'top-full mt-1.5'
                  }`}
                >
                  <div className="px-2 py-1 text-[9.5px] font-extrabold uppercase tracking-wider text-[#7f8a9c]">
                    Utilidades de Estudio
                  </div>
                  <div className="flex flex-col gap-0.5">
                    {EXTRA_TOOLS.map((tool) => {
                      const isActive = activeDockTab === tool.id && !dockCollapsed;
                      return (
                        <button
                          key={tool.id}
                          type="button"
                          onClick={() => {
                            setActiveDockTab(tool.id);
                            setToolsMenuOpen(false);
                          }}
                          className={`w-full px-2 py-2 rounded-lg flex items-start gap-2.5 text-left transition-colors ${
                            isActive
                              ? 'bg-[#2c3544] border border-[#4b576b]/80'
                              : 'hover:bg-[#27303d] border border-transparent'
                          }`}
                        >
                          <div
                            className="w-7 h-7 rounded-md flex items-center justify-center shrink-0 border"
                            style={{
                              backgroundColor: `${tool.color}1a`,
                              borderColor: `${tool.color}55`,
                              color: tool.color,
                            }}
                          >
                            {tool.icon}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-1">
                              <span className="text-[11px] font-bold text-white truncate">
                                {tool.label}
                              </span>
                              {isActive && (
                                <span
                                  className="w-1.5 h-1.5 rounded-full shrink-0"
                                  style={{
                                    backgroundColor: tool.color,
                                    boxShadow: `0 0 6px ${tool.color}`,
                                  }}
                                />
                              )}
                            </div>
                            <div className="text-[9.5px] text-[#8d98aa] leading-snug">
                              {tool.desc}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right: Active Track Context Badge + Window Size Controls */}
        <div className="flex items-center gap-2 shrink-0">
          <div
            className="hidden lg:flex items-center gap-1.5 px-2.5 h-[26px] rounded-md bg-[#14181f] border border-[#262f3d] text-[10.5px] max-w-[170px]"
            title={
              selectedTrack
                ? `Pista activa: ${selectedTrack.name}`
                : 'Ninguna pista seleccionada'
            }
          >
            {selectedTrack ? (
              <>
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{
                    backgroundColor: selectedTrack.color,
                    boxShadow: `0 0 6px ${selectedTrack.color}99`,
                  }}
                />
                <span className="font-semibold text-[#e6ecf5] truncate">
                  {selectedTrack.name}
                </span>
              </>
            ) : (
              <span className="text-[#6f7a8c] font-medium truncate">Sin pista activa</span>
            )}
          </div>

          <div className="flex items-center gap-0.5 p-[2px] rounded-md bg-[#13171d] border border-[#0c0f14]">
            <button
              type="button"
              onClick={() => setDockMaximized(!dockMaximized)}
              onMouseEnter={() =>
                setHintText(dockMaximized ? 'Restaurar panel inferior' : 'Maximizar panel inferior')
              }
              title={dockMaximized ? 'Restaurar panel inferior' : 'Maximizar panel inferior'}
              className="p-1 rounded text-[#9aa4b4] hover:text-white hover:bg-[#2a323f] transition-colors"
            >
              {dockMaximized ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
            </button>
            <button
              type="button"
              onClick={() => {
                if (dockMaximized) setDockMaximized(false);
                setDockCollapsed(!dockCollapsed);
              }}
              onMouseEnter={() =>
                setHintText(dockCollapsed ? 'Expandir panel inferior' : 'Contraer panel inferior')
              }
              title={dockCollapsed ? 'Expandir panel inferior' : 'Contraer panel inferior'}
              className="p-1 rounded text-[#9aa4b4] hover:text-white hover:bg-[#2a323f] transition-colors"
            >
              {dockCollapsed ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
            </button>
          </div>
        </div>
      </div>

      {/* Tab Content */}
      {!dockCollapsed && <div className="flex-1 min-h-0 overflow-hidden">{renderContent()}</div>}
    </section>
  );
};
