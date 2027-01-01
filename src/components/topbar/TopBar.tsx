import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Circle,
  Copy,
  Download,
  Drum,
  FolderOpen,
  FolderTree,
  Keyboard,
  LayoutList,
  Magnet,
  Menu,
  MonitorDown,
  Music,
  Pause,
  Play,
  Plus,
  Redo2,
  Repeat,
  Save,
  SkipBack,
  SlidersHorizontal,
  Sparkles,
  Square,
  Timer,
  Trash2,
  Undo2,
  Upload,
  Volume2,
  X,
} from 'lucide-react';
import { useStudioStore } from '../../store/useStudioStore';
import { useIsMobile } from '../../hooks/useIsMobile';
import { audioEngine } from '../../audio/AudioEngine';
import { saveProject } from '../../storage/projectDb';
import {
  GRID_DIVISIONS,
  NOTE_NAMES,
  SCALE_LABELS,
  beatsToSeconds,
  formatBarBeat,
  formatDb,
  formatTimecode,
} from '../../utils/music';
import type { DrumPatternId, GridDivision, NoteName, ScaleType } from '../../types/studio';
import { VuMeter } from '../common/VuMeter';

type MenuKey = 'archivo' | 'edicion' | 'agregar' | 'patrones' | 'ver' | 'opciones' | 'ayuda';

const PATTERN_IDS: DrumPatternId[] = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];

const MENU_LIST: { key: MenuKey; label: string }[] = [
  { key: 'archivo', label: 'Archivo' },
  { key: 'edicion', label: 'Edición' },
  { key: 'agregar', label: 'Agregar' },
  { key: 'patrones', label: 'Patrones' },
  { key: 'ver', label: 'Ver' },
  { key: 'opciones', label: 'Opciones' },
  { key: 'ayuda', label: 'Ayuda' },
];

const MasterOscilloscope: React.FC = () => {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const buf = new Float32Array(64);
    let raf = 0;

    const draw = () => {
      audioEngine.getMasterWaveform(buf);
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = '#0e1116';
      ctx.fillRect(0, 0, w, h);

      ctx.strokeStyle = 'rgba(255,255,255,0.08)';
      ctx.beginPath();
      ctx.moveTo(0, h / 2);
      ctx.lineTo(w, h / 2);
      ctx.stroke();

      ctx.strokeStyle = '#ff9138';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      for (let i = 0; i < buf.length; i++) {
        const x = (i / (buf.length - 1)) * w;
        const y = h / 2 - buf[i] * (h * 0.44) * 1.4;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <canvas
      ref={ref}
      width={44}
      height={24}
      title="Osciloscopio Master en vivo"
      className="hidden xl:block rounded-[3px] border border-[#12151a] shadow-[inset_0_1px_3px_rgba(0,0,0,0.8)] shrink-0"
    />
  );
};

interface MenuItemProps {
  label: string;
  shortcut?: string;
  checked?: boolean;
  disabled?: boolean;
  danger?: boolean;
  onClick: () => void;
}

const MenuItem: React.FC<MenuItemProps> = ({
  label,
  shortcut,
  checked,
  disabled,
  danger,
  onClick,
}) => (
  <button
    type="button"
    disabled={disabled}
    onClick={onClick}
    className={`w-full px-2.5 py-1.5 rounded flex items-center justify-between gap-4 text-[11px] text-left transition-colors disabled:opacity-35 disabled:cursor-not-allowed ${
      danger
        ? 'text-[#ff8a7e] hover:bg-[#ff3b30]/20 hover:text-white'
        : 'text-[#dfe5ef] hover:bg-[#ff7a1a] hover:text-[#140a02]'
    }`}
  >
    <span className="flex items-center gap-1.5 font-medium truncate">
      <span className="w-3.5 h-3.5 flex items-center justify-center shrink-0">
        {checked && <Check size={11} strokeWidth={3} />}
      </span>
      <span className="truncate">{label}</span>
    </span>
    {shortcut && (
      <span className="text-[9.5px] font-mono opacity-65 shrink-0">{shortcut}</span>
    )}
  </button>
);

const MenuDivider: React.FC = () => <div className="my-1 h-px bg-[#2f3745]" />;

export const TopBar: React.FC = () => {
  const project = useStudioStore((s) => s.project);
  const selectedTrackId = useStudioStore((s) => s.selectedTrackId);
  const selectedClipId = useStudioStore((s) => s.selectedClipId);
  const isPlaying = useStudioStore((s) => s.isPlaying);
  const isRecording = useStudioStore((s) => s.isRecording);
  const isPreRolling = useStudioStore((s) => s.isPreRolling);
  const preRollRemainingSec = useStudioStore((s) => s.preRollRemainingSec);
  const recordingPreRollSec = useStudioStore((s) => s.recordingPreRollSec);
  const muteRecordedTrackWhileRecording = useStudioStore(
    (s) => s.muteRecordedTrackWhileRecording
  );
  const lowLatencyMonitor = useStudioStore((s) => s.lowLatencyMonitor);
  const transportMode = useStudioStore((s) => s.transportMode);
  const browserOpen = useStudioStore((s) => s.browserOpen);
  const activeDockTab = useStudioStore((s) => s.activeDockTab);
  const dockCollapsed = useStudioStore((s) => s.dockCollapsed);
  const dockMaximized = useStudioStore((s) => s.dockMaximized);
  const snapEnabled = useStudioStore((s) => s.snapEnabled);
  const gridDivision = useStudioStore((s) => s.gridDivision);
  const toolMode = useStudioStore((s) => s.toolMode);
  const hintText = useStudioStore((s) => s.hintText);
  const recordingLatencyMs = useStudioStore((s) => s.recordingLatencyMs);
  const lastAutoSyncAt = useStudioStore((s) => s.lastAutoSyncAt);
  const canUndo = useStudioStore((s) => s.past.length > 0);
  const canRedo = useStudioStore((s) => s.future.length > 0);

  const undo = useStudioStore((s) => s.undo);
  const redo = useStudioStore((s) => s.redo);
  const resetEmptyProject = useStudioStore((s) => s.resetEmptyProject);
  const setProjectName = useStudioStore((s) => s.setProjectName);
  const setBpm = useStudioStore((s) => s.setBpm);
  const setKeyScale = useStudioStore((s) => s.setKeyScale);
  const setLoop = useStudioStore((s) => s.setLoop);
  const setMetronome = useStudioStore((s) => s.setMetronome);
  const setCountInBars = useStudioStore((s) => s.setCountInBars);
  const setMasterVolume = useStudioStore((s) => s.setMasterVolume);
  const setTransportMode = useStudioStore((s) => s.setTransportMode);
  const setBrowserOpen = useStudioStore((s) => s.setBrowserOpen);
  const setActiveDockTab = useStudioStore((s) => s.setActiveDockTab);
  const setDockMaximized = useStudioStore((s) => s.setDockMaximized);
  const setSnapEnabled = useStudioStore((s) => s.setSnapEnabled);
  const setGridDivision = useStudioStore((s) => s.setGridDivision);
  const setToolMode = useStudioStore((s) => s.setToolMode);
  const setHintText = useStudioStore((s) => s.setHintText);
  const setModal = useStudioStore((s) => s.setModal);
  const addToast = useStudioStore((s) => s.addToast);
  const addTrack = useStudioStore((s) => s.addTrack);
  const setSelectedTrack = useStudioStore((s) => s.setSelectedTrack);
  const setInstrumentPreset = useStudioStore((s) => s.setInstrumentPreset);
  const duplicateClip = useStudioStore((s) => s.duplicateClip);
  const duplicateTrack = useStudioStore((s) => s.duplicateTrack);
  const makeClipUnique = useStudioStore((s) => s.makeClipUnique);
  const deleteClip = useStudioStore((s) => s.deleteClip);
  const deleteTrack = useStudioStore((s) => s.deleteTrack);
  const setDrumActivePattern = useStudioStore((s) => s.setDrumActivePattern);
  const insertDrumClipAtPlayhead = useStudioStore((s) => s.insertDrumClipAtPlayhead);
  const clearDrumPattern = useStudioStore((s) => s.clearDrumPattern);
  const setRecordingPreRollSec = useStudioStore((s) => s.setRecordingPreRollSec);
  const setMuteRecordedTrackWhileRecording = useStudioStore(
    (s) => s.setMuteRecordedTrackWhileRecording
  );
  const setLowLatencyMonitor = useStudioStore((s) => s.setLowLatencyMonitor);
  const setMobilePane = useStudioStore((s) => s.setMobilePane);
  const isMobile = useIsMobile();

  const [openMenu, setOpenMenu] = useState<MenuKey | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [bpmPopoverOpen, setBpmPopoverOpen] = useState(false);
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState(project.name);
  const [bpmDraft, setBpmDraft] = useState(String(project.bpm));
  const [showMetroMenu, setShowMetroMenu] = useState(false);
  const [showMasterVol, setShowMasterVol] = useState(false);
  const [saving, setSaving] = useState(false);
  const [flashKey, setFlashKey] = useState(0);

  const timeRef = useRef<HTMLSpanElement | null>(null);
  const barRef = useRef<HTMLSpanElement | null>(null);
  const tapTimesRef = useRef<number[]>([]);
  const menuBarRef = useRef<HTMLDivElement | null>(null);
  const metroRef = useRef<HTMLDivElement | null>(null);
  const masterRef = useRef<HTMLDivElement | null>(null);
  const bpmPopoverRef = useRef<HTMLDivElement | null>(null);

  const activeDrumTrack =
    project.tracks.find((t) => t.id === selectedTrackId && t.type === 'drums') ||
    project.tracks.find((t) => t.type === 'drums') ||
    null;
  const activePattern: DrumPatternId = activeDrumTrack?.drumMachine.activePattern ?? 'A';

  useEffect(() => {
    if (!lastAutoSyncAt) return;
    setFlashKey((k) => k + 1);
    const id = window.setTimeout(() => setFlashKey(0), 2050);
    return () => window.clearTimeout(id);
  }, [lastAutoSyncAt]);

  useEffect(() => {
    setNameDraft(project.name);
  }, [project.name]);

  useEffect(() => {
    setBpmDraft(String(project.bpm));
  }, [project.bpm]);

  useEffect(() => {
    const paint = (beat: number) => {
      const state = useStudioStore.getState();
      const secs = beatsToSeconds(beat, state.project.bpm);
      if (timeRef.current) timeRef.current.textContent = formatTimecode(secs);
      if (barRef.current)
        barRef.current.textContent = formatBarBeat(beat, state.project.timeSignature);
    };
    paint(useStudioStore.getState().playheadBeat);
    const unsubEngine = audioEngine.subscribePlayhead((beat) => paint(beat));
    const unsubStore = useStudioStore.subscribe((state, prev) => {
      if (
        state.playheadBeat !== prev.playheadBeat ||
        state.project.bpm !== prev.project.bpm ||
        state.project.timeSignature !== prev.project.timeSignature
      ) {
        paint(state.playheadBeat);
      }
    });
    return () => {
      unsubEngine();
      unsubStore();
    };
  }, [isMobile]);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (menuBarRef.current && !menuBarRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
      if (metroRef.current && !metroRef.current.contains(e.target as Node)) {
        setShowMetroMenu(false);
      }
      if (masterRef.current && !masterRef.current.contains(e.target as Node)) {
        setShowMasterVol(false);
      }
      if (bpmPopoverRef.current && !bpmPopoverRef.current.contains(e.target as Node)) {
        setBpmPopoverOpen(false);
      }
    };
    const keyHandler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpenMenu(null);
        setShowMetroMenu(false);
        setShowMasterVol(false);
        setBpmPopoverOpen(false);
        setDrawerOpen(false);
      }
    };
    window.addEventListener('mousedown', handler);
    window.addEventListener('keydown', keyHandler);
    return () => {
      window.removeEventListener('mousedown', handler);
      window.removeEventListener('keydown', keyHandler);
    };
  }, []);

  const handleTapTempo = () => {
    const now = performance.now();
    const list = tapTimesRef.current.filter((t) => now - t < 2500);
    list.push(now);
    tapTimesRef.current = list.slice(-6);
    if (list.length >= 2) {
      let sum = 0;
      for (let i = 1; i < list.length; i++) sum += list[i] - list[i - 1];
      const avgMs = sum / (list.length - 1);
      const bpm = Math.round(60000 / avgMs);
      if (bpm >= 40 && bpm <= 240) setBpm(bpm);
    }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await saveProject(useStudioStore.getState().project);
      addToast('Proyecto guardado en IndexedDB', 'success');
    } catch {
      addToast('Error al guardar el proyecto', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleCommitName = () => {
    setProjectName(nameDraft);
    setEditingName(false);
  };

  const handleCommitBpm = () => {
    const parsed = parseInt(bpmDraft, 10);
    if (Number.isFinite(parsed)) setBpm(parsed);
    else setBpmDraft(String(project.bpm));
  };

  const ensureDrumTrackAndSelectPattern = (pat: DrumPatternId) => {
    let dm = activeDrumTrack;
    if (!dm) {
      dm = addTrack('drums', 'Channel Rack', { autoArm: false });
      setSelectedTrack(dm.id);
    }
    setDrumActivePattern(dm.id, pat);
  };

  const cyclePreRoll = () => {
    const next = recordingPreRollSec === 5 ? 3 : recordingPreRollSec === 3 ? 0 : 5;
    setRecordingPreRollSec(next);
    addToast(
      next > 0
        ? `Pre-roll al grabar: ${next}s antes de empezar`
        : 'Pre-roll desactivado (graba al instante)',
      'info'
    );
  };

  const triggerGlobalImport = () => {
    setOpenMenu(null);
    const el = document.getElementById('onda-global-audio-import') as HTMLInputElement | null;
    if (el) el.click();
    else addToast('Abrí la vista Playlist (F5) para importar audio', 'info');
  };

  const closeAnd = (fn: () => void) => () => {
    setOpenMenu(null);
    fn();
  };

  const renderDropdown = (key: MenuKey) => {
    switch (key) {
      case 'archivo':
        return (
          <>
            <MenuItem
              label="Nuevo proyecto vacío"
              onClick={closeAnd(() => {
                audioEngine.stop();
                resetEmptyProject();
                addToast('Nuevo proyecto vacío listo', 'info');
              })}
            />
            <MenuItem
              label="Abrir proyectos..."
              onClick={closeAnd(() => setModal('projects', true))}
            />
            <MenuItem
              label={saving ? 'Guardando...' : 'Guardar proyecto'}
              shortcut="Ctrl+S"
              onClick={closeAnd(handleSave)}
            />
            <MenuDivider />
            <MenuItem label="Importar audio / beat..." onClick={triggerGlobalImport} />
            <MenuItem
              label="Exportar WAV / MP3 / Stems..."
              onClick={closeAnd(() => setModal('export', true))}
            />
            <MenuDivider />
            <MenuItem
              label="Descargar App Desktop (.EXE / Linux)..."
              onClick={closeAnd(() => setModal('install', true))}
            />
          </>
        );
      case 'edicion':
        return (
          <>
            <MenuItem
              label="Deshacer"
              shortcut="Ctrl+Z"
              disabled={!canUndo}
              onClick={closeAnd(undo)}
            />
            <MenuItem
              label="Rehacer"
              shortcut="Ctrl+Y"
              disabled={!canRedo}
              onClick={closeAnd(redo)}
            />
            <MenuDivider />
            <MenuItem
              label="Herramienta Mover"
              shortcut="V"
              checked={toolMode === 'select'}
              onClick={closeAnd(() => setToolMode('select'))}
            />
            <MenuItem
              label="Herramienta Pintar"
              shortcut="B"
              checked={toolMode === 'paint'}
              onClick={closeAnd(() => setToolMode('paint'))}
            />
            <MenuItem
              label="Herramienta Cortar"
              shortcut="S"
              checked={toolMode === 'slice'}
              onClick={closeAnd(() => setToolMode('slice'))}
            />
            <MenuDivider />
            <MenuItem
              label="Duplicar selección"
              shortcut="Ctrl+D"
              disabled={!selectedClipId && !selectedTrackId}
              onClick={closeAnd(() => {
                if (selectedClipId) duplicateClip(selectedClipId);
                else if (selectedTrackId) {
                  duplicateTrack(selectedTrackId);
                  addToast('Pista duplicada', 'info');
                }
              })}
            />
            <MenuItem
              label="Hacer clip único"
              disabled={!selectedClipId}
              onClick={closeAnd(() => {
                if (selectedClipId) makeClipUnique(selectedClipId);
              })}
            />
            <MenuItem
              label="Eliminar selección"
              shortcut="Supr"
              danger
              disabled={!selectedClipId && !selectedTrackId}
              onClick={closeAnd(() => {
                if (selectedClipId) deleteClip(selectedClipId);
                else if (selectedTrackId) deleteTrack(selectedTrackId);
              })}
            />
          </>
        );
      case 'agregar':
        return (
          <>
            <MenuItem
              label="+ Pista de Voz (Micrófono)"
              onClick={closeAnd(() => {
                const tr = addTrack('voice', 'Voz Principal', { autoArm: true });
                setSelectedTrack(tr.id);
                addToast('Pista de voz creada y armada (R)', 'success');
              })}
            />
            <MenuItem
              label="+ Channel Rack (8 Canales)"
              onClick={closeAnd(() => {
                const tr = addTrack('drums', 'Channel Rack', { autoArm: false });
                setSelectedTrack(tr.id);
                setActiveDockTab('channel-rack');
              })}
            />
            <MenuItem
              label="+ Grand Piano HD"
              onClick={closeAnd(() => {
                const tr = addTrack('instrument', 'Grand Piano', { autoArm: false });
                setInstrumentPreset(tr.id, 'grand-piano');
                setSelectedTrack(tr.id);
                setActiveDockTab('editor');
              })}
            />
            <MenuItem
              label="+ 808 Sub Bass"
              onClick={closeAnd(() => {
                const tr = addTrack('instrument', '808 Sub Bass', { autoArm: false });
                setInstrumentPreset(tr.id, '808-sub-bass');
                setSelectedTrack(tr.id);
                setActiveDockTab('editor');
              })}
            />
            <MenuItem
              label="+ Sampler 16 Pads"
              onClick={closeAnd(() => {
                const tr = addTrack('sampler', 'Sampler Pads', { autoArm: false });
                setSelectedTrack(tr.id);
                setActiveDockTab('sampler');
              })}
            />
            <MenuDivider />
            <MenuItem
              label="+ Más pistas e instrumentos..."
              onClick={closeAnd(() => setModal('addTrack', true))}
            />
          </>
        );
      case 'patrones':
        return (
          <>
            <MenuItem
              label="Modo Patrón (PAT)"
              checked={transportMode === 'pattern'}
              onClick={closeAnd(() => setTransportMode('pattern'))}
            />
            <MenuItem
              label="Modo Canción (SONG)"
              checked={transportMode === 'song'}
              onClick={closeAnd(() => setTransportMode('song'))}
            />
            <MenuDivider />
            {PATTERN_IDS.map((pid) => (
              <MenuItem
                key={pid}
                label={`Patrón ${pid}`}
                checked={activeDrumTrack ? activePattern === pid : false}
                onClick={closeAnd(() => {
                  ensureDrumTrackAndSelectPattern(pid);
                  setActiveDockTab('channel-rack');
                })}
              />
            ))}
            <MenuDivider />
            <MenuItem
              label="Estampar patrón en Playlist"
              disabled={!activeDrumTrack}
              onClick={closeAnd(() => {
                if (activeDrumTrack) insertDrumClipAtPlayhead(activeDrumTrack.id);
              })}
            />
            <MenuItem
              label="Limpiar patrón actual"
              danger
              disabled={!activeDrumTrack}
              onClick={closeAnd(() => {
                if (activeDrumTrack) clearDrumPattern(activeDrumTrack.id, activePattern);
              })}
            />
          </>
        );
      case 'ver':
        return (
          <>
            <MenuItem
              label="Playlist — Arreglo"
              shortcut="F5"
              checked={!dockMaximized}
              onClick={closeAnd(() => setDockMaximized(false))}
            />
            <MenuItem
              label="Channel Rack"
              shortcut="F6"
              checked={!dockCollapsed && activeDockTab === 'channel-rack'}
              onClick={closeAnd(() => setActiveDockTab('channel-rack'))}
            />
            <MenuItem
              label="Piano Roll / Editor"
              shortcut="F7"
              checked={!dockCollapsed && activeDockTab === 'editor'}
              onClick={closeAnd(() => setActiveDockTab('editor'))}
            />
            <MenuItem
              label="Explorador Lateral"
              shortcut="F8"
              checked={browserOpen}
              onClick={closeAnd(() => setBrowserOpen(!browserOpen))}
            />
            <MenuItem
              label="Mezclador + Inspector FX"
              shortcut="F9"
              checked={!dockCollapsed && activeDockTab === 'mixer'}
              onClick={closeAnd(() => setActiveDockTab('mixer'))}
            />
            <MenuDivider />
            <MenuItem
              label="Slots / Pedalera FX"
              checked={!dockCollapsed && activeDockTab === 'fx'}
              onClick={closeAnd(() => setActiveDockTab('fx'))}
            />
            <MenuItem
              label="Vocal Fresh V3"
              checked={!dockCollapsed && activeDockTab === 'vocal-fresh'}
              onClick={closeAnd(() => setActiveDockTab('vocal-fresh'))}
            />
            <MenuItem
              label="PitchTune Pro"
              checked={!dockCollapsed && activeDockTab === 'autopitch'}
              onClick={closeAnd(() => setActiveDockTab('autopitch'))}
            />
            <MenuItem
              label="Teclado Sintetizador"
              checked={!dockCollapsed && activeDockTab === 'instrument'}
              onClick={closeAnd(() => setActiveDockTab('instrument'))}
            />
            <MenuItem
              label="Sampler 16 Pads"
              checked={!dockCollapsed && activeDockTab === 'sampler'}
              onClick={closeAnd(() => setActiveDockTab('sampler'))}
            />
            <MenuItem
              label="Librería CC0 (105)"
              checked={!dockCollapsed && activeDockTab === 'samples'}
              onClick={closeAnd(() => setActiveDockTab('samples'))}
            />
            <MenuItem
              label="Bloc de Letras"
              checked={!dockCollapsed && activeDockTab === 'lyrics'}
              onClick={closeAnd(() => setActiveDockTab('lyrics'))}
            />
            <MenuItem
              label="Afinador Cromático"
              checked={!dockCollapsed && activeDockTab === 'tuner'}
              onClick={closeAnd(() => setActiveDockTab('tuner'))}
            />
            <MenuDivider />
            <MenuItem
              label="Maximizar panel inferior"
              checked={dockMaximized}
              onClick={closeAnd(() => setDockMaximized(!dockMaximized))}
            />
          </>
        );
      case 'opciones':
        return (
          <>
            <MenuItem
              label="Pre-roll al grabar: 5 seg (Recomendado)"
              checked={recordingPreRollSec === 5}
              onClick={closeAnd(() => {
                setRecordingPreRollSec(5);
                addToast('Pre-roll al grabar: 5 segundos', 'info');
              })}
            />
            <MenuItem
              label="Pre-roll al grabar: 3 seg"
              checked={recordingPreRollSec === 3}
              onClick={closeAnd(() => {
                setRecordingPreRollSec(3);
                addToast('Pre-roll al grabar: 3 segundos', 'info');
              })}
            />
            <MenuItem
              label="Pre-roll al grabar: Desactivado (0s)"
              checked={recordingPreRollSec === 0}
              onClick={closeAnd(() => {
                setRecordingPreRollSec(0);
                addToast('Pre-roll desactivado', 'info');
              })}
            />
            <MenuDivider />
            <MenuItem
              label="Silenciar pista al grabar encima"
              checked={muteRecordedTrackWhileRecording}
              onClick={closeAnd(() => {
                const next = !muteRecordedTrackWhileRecording;
                setMuteRecordedTrackWhileRecording(next);
                addToast(
                  next
                    ? 'Pista armada silenciada durante pre-roll y grabación'
                    : 'Se escuchará el audio previo al grabar',
                  'info'
                );
              })}
            />
            <MenuItem
              label="Monitoreo directo sin latencia"
              checked={lowLatencyMonitor}
              onClick={closeAnd(() => setLowLatencyMonitor(!lowLatencyMonitor))}
            />
            <MenuDivider />
            <MenuItem
              label="Metrónomo"
              shortcut="K"
              checked={project.metronomeEnabled}
              onClick={closeAnd(() => setMetronome(!project.metronomeEnabled))}
            />
            <MenuItem
              label="Loop de reproducción"
              shortcut="L"
              checked={project.loopEnabled}
              onClick={closeAnd(() => setLoop(!project.loopEnabled))}
            />
            <MenuItem
              label="Snap / Imán a grilla"
              shortcut="N"
              checked={snapEnabled}
              onClick={closeAnd(() => setSnapEnabled(!snapEnabled))}
            />
            <MenuDivider />
            <MenuItem
              label="Calibrar Latencia de Micrófono..."
              onClick={closeAnd(() => setModal('latency', true))}
            />
            <MenuItem
              label="Masterización Final DSP..."
              onClick={closeAnd(() => setModal('mastering', true))}
            />
          </>
        );
      case 'ayuda':
        return (
          <>
            <MenuItem
              label="Atajos de teclado"
              shortcut="?"
              onClick={closeAnd(() => setModal('shortcuts', true))}
            />
            <MenuItem
              label="Descargar Instalador (.EXE / Linux)"
              onClick={closeAnd(() => setModal('install', true))}
            />
          </>
        );
    }
  };

  if (isMobile) {
    const scaleShort =
      project.scale === 'minor' ? 'm' : project.scale === 'major' ? 'M' : 'Cr';

    const closeDrawerAnd = (fn: () => void) => () => {
      setDrawerOpen(false);
      fn();
    };

    return (
      <>
        <header className="shrink-0 z-40 select-none bg-[#222730] border-b border-[#0f1217] shadow-[0_2px_10px_rgba(0,0,0,0.45)]">
          {/* Mobile Row 1: Drawer + Logo/Name + BPM·Scale Pill + Add + Export */}
          <div className="h-[44px] px-1.5 flex items-center justify-between gap-1 bg-[#181c23]">
            <div className="flex items-center gap-1 min-w-0 flex-1">
              <button
                type="button"
                onClick={() => setDrawerOpen(true)}
                aria-label="Menú principal"
                className="w-9 h-9 rounded-lg flex items-center justify-center text-[#dde4ef] hover:bg-[#2a313e] active:bg-[#353e4e] shrink-0"
              >
                <Menu size={19} />
              </button>

              <div
                className="w-6 h-6 rounded-[6px] bg-gradient-to-b from-[#ff9638] to-[#dc5606] border border-[#592302] flex items-center justify-center shrink-0"
                title="Onda Studio"
              >
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none">
                  <rect x="3" y="10" width="2.5" height="4" rx="1.2" fill="#140a02" />
                  <rect x="7" y="6" width="2.5" height="12" rx="1.2" fill="#140a02" />
                  <rect x="11" y="3.5" width="2.5" height="17" rx="1.2" fill="#140a02" />
                  <rect x="15" y="7" width="2.5" height="10" rx="1.2" fill="#140a02" />
                  <rect x="19" y="10" width="2.5" height="4" rx="1.2" fill="#140a02" />
                </svg>
              </div>

              {editingName ? (
                <input
                  autoFocus
                  value={nameDraft}
                  onChange={(e) => setNameDraft(e.target.value)}
                  onBlur={handleCommitName}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleCommitName();
                    if (e.key === 'Escape') {
                      setNameDraft(project.name);
                      setEditingName(false);
                    }
                  }}
                  className="min-w-0 flex-1 bg-[#101318] border border-[#ff7a1a] rounded px-1.5 py-0.5 text-[11.5px] font-bold text-white outline-none"
                />
              ) : (
                <button
                  type="button"
                  onClick={() => setEditingName(true)}
                  className="min-w-0 flex-1 text-left text-[11.5px] font-bold text-[#eef2f8] truncate px-0.5"
                >
                  {project.name}
                </button>
              )}
            </div>

            <div className="flex items-center gap-1 shrink-0">
              {/* Compact BPM · Scale trigger */}
              <div ref={bpmPopoverRef} className="relative">
                <button
                  type="button"
                  onClick={() => setBpmPopoverOpen((v) => !v)}
                  className={`h-8 px-2 rounded-lg bg-[#101318] border text-[10.5px] font-mono font-bold flex items-center gap-1 whitespace-nowrap ${
                    flashKey ? 'daw-lcd-flash border-[#ff9138]' : 'border-[#2d3645] text-[#ffd0a6]'
                  }`}
                >
                  <span className="tabular-nums">{project.bpm}</span>
                  <span className="text-[#5d687b]">·</span>
                  <span className="text-[#65cea0]">
                    {project.key}
                    {scaleShort}
                  </span>
                </button>

                {bpmPopoverOpen && (
                  <div className="fixed left-3 right-3 top-[48px] z-50 rounded-xl bg-[#1e242d] border border-[#3a4456] shadow-[0_16px_40px_rgba(0,0,0,0.82)] p-3 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#ffaa5c]">
                        Tempo y Tonalidad
                      </span>
                      <button
                        type="button"
                        onClick={() => setBpmPopoverOpen(false)}
                        className="p-1 rounded-md text-[#9aa4b4] hover:text-white"
                      >
                        <X size={14} />
                      </button>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setBpm(project.bpm - 1)}
                        className="daw-btn w-9 h-9 rounded-lg text-base font-bold text-white"
                      >
                        −
                      </button>
                      <input
                        type="number"
                        min={40}
                        max={240}
                        value={bpmDraft}
                        onChange={(e) => setBpmDraft(e.target.value)}
                        onBlur={handleCommitBpm}
                        onKeyDown={(e) => e.key === 'Enter' && handleCommitBpm()}
                        className="w-16 h-9 rounded-lg bg-[#101318] border border-[#323c4c] text-center font-mono font-bold text-sm text-white outline-none focus:border-[#ff7a1a]"
                      />
                      <button
                        type="button"
                        onClick={() => setBpm(project.bpm + 1)}
                        className="daw-btn w-9 h-9 rounded-lg text-base font-bold text-white"
                      >
                        +
                      </button>
                      <button
                        type="button"
                        onClick={handleTapTempo}
                        className="daw-btn flex-1 h-9 rounded-lg text-[11px] font-bold text-[#ffd0a6]"
                      >
                        TAP BPM
                      </button>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <select
                        value={project.key}
                        onChange={(e) => setKeyScale(e.target.value as NoteName, project.scale)}
                        className="h-9 px-2 rounded-lg bg-[#101318] border border-[#323c4c] text-xs font-bold text-white outline-none"
                      >
                        {NOTE_NAMES.map((n) => (
                          <option key={n} value={n} className="bg-[#1b2027]">
                            Nota: {n}
                          </option>
                        ))}
                      </select>
                      <select
                        value={project.scale}
                        onChange={(e) => setKeyScale(project.key, e.target.value as ScaleType)}
                        className="h-9 px-2 rounded-lg bg-[#101318] border border-[#323c4c] text-xs font-bold text-white outline-none"
                      >
                        {(Object.keys(SCALE_LABELS) as ScaleType[]).map((sc) => (
                          <option key={sc} value={sc} className="bg-[#1b2027]">
                            {SCALE_LABELS[sc]}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => setModal('addTrack', true)}
                aria-label="Añadir pista"
                className="daw-btn w-8 h-8 rounded-lg flex items-center justify-center text-white shrink-0"
              >
                <Plus size={16} />
              </button>

              <button
                type="button"
                onClick={() => setModal('export', true)}
                className="daw-btn-primary h-8 px-2.5 rounded-lg text-[10.5px] font-extrabold text-[#160a02] flex items-center gap-1 whitespace-nowrap shrink-0"
              >
                <Download size={12} />
                <span className="hidden min-[400px]:inline">Exportar</span>
              </button>
            </div>
          </div>

          {/* Mobile Row 2: PAT/SONG + Thumb Transport + Pre-Roll + Digital LCD + Metronome */}
          <div className="h-[48px] px-1.5 flex items-center justify-between gap-1 bg-gradient-to-b from-[#252b35] to-[#1d222a] border-t border-[#0f1217]">
            {/* PAT / SONG pill */}
            <div className="flex flex-col p-[2px] rounded-md bg-[#11151b] border border-[#0b0e12] shrink-0">
              <button
                type="button"
                onClick={() => setTransportMode('pattern')}
                className={`px-1.5 py-[2px] rounded-[3px] text-[8.5px] font-extrabold leading-none transition-colors ${
                  transportMode === 'pattern'
                    ? 'bg-[#ff7a1a] text-[#140a02]'
                    : 'text-[#7e8a9c]'
                }`}
              >
                PAT
              </button>
              <button
                type="button"
                onClick={() => setTransportMode('song')}
                className={`px-1.5 py-[2px] rounded-[3px] text-[8.5px] font-extrabold leading-none transition-colors mt-[2px] ${
                  transportMode === 'song'
                    ? 'bg-[#7ce838] text-[#101a08]'
                    : 'text-[#7e8a9c]'
                }`}
              >
                SONG
              </button>
            </div>

            {/* Big thumb transport cluster */}
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => audioEngine.stop()}
                aria-label="Ir al inicio"
                className="daw-btn w-8 h-9 rounded-lg flex items-center justify-center text-[#dce3ee]"
              >
                <SkipBack size={14} />
              </button>
              <button
                type="button"
                onClick={() => (isPlaying ? audioEngine.pause() : audioEngine.play())}
                aria-label={isPlaying ? 'Pausar' : 'Reproducir'}
                className={`w-10 h-9 rounded-lg border flex items-center justify-center transition-all ${
                  isPlaying
                    ? 'bg-gradient-to-b from-[#9cf564] to-[#5ec41c] border-[#265608] text-[#0c1a04] shadow-[0_0_12px_rgba(124,232,56,0.45)]'
                    : 'daw-btn text-[#e8eef7]'
                }`}
              >
                {isPlaying ? <Pause size={16} fill="currentColor" /> : <Play size={16} fill="currentColor" />}
              </button>
              <button
                type="button"
                onClick={() => audioEngine.stop()}
                aria-label="Detener"
                className="daw-btn w-8 h-9 rounded-lg flex items-center justify-center text-[#dce3ee]"
              >
                <Square size={12} fill="currentColor" />
              </button>
              <button
                type="button"
                onClick={() => audioEngine.toggleRecord()}
                aria-label="Grabar"
                className={`w-10 h-9 rounded-lg border flex items-center justify-center transition-all ${
                  isRecording
                    ? 'bg-[#ff3b30] border-[#ff8982] text-white animate-rec-pulse'
                    : isPreRolling
                      ? 'bg-[#ffb020] border-[#ffe0a3] text-[#140a02] animate-pulse'
                      : 'daw-btn text-[#ff6055]'
                }`}
              >
                <Circle size={14} fill="currentColor" />
              </button>
              <button
                type="button"
                onClick={cyclePreRoll}
                title="Pre-roll antes de grabar"
                className={`h-9 px-1.5 rounded-lg border text-[10px] font-mono font-extrabold whitespace-nowrap ${
                  recordingPreRollSec > 0
                    ? 'bg-[#ffb020]/18 border-[#ffb020]/55 text-[#ffd27a]'
                    : 'bg-[#161a21] border-[#2a3240] text-[#7c8798]'
                }`}
              >
                -{recordingPreRollSec}s
              </button>
            </div>

            {/* Compact LCD + Metronome */}
            <div className="flex items-center gap-1 min-w-0 shrink">
              <div className="daw-lcd px-2 h-9 rounded-lg flex flex-col items-end justify-center min-w-[62px]">
                <span
                  ref={barRef}
                  className={`text-[11px] font-mono font-bold leading-none tabular-nums ${
                    isPreRolling ? 'text-[#ffb020]' : 'text-[#7ce838]'
                  }`}
                >
                  {isPreRolling ? `-${preRollRemainingSec.toFixed(1)}s` : '1.1.1'}
                </span>
                <span
                  ref={timeRef}
                  className="text-[9.5px] font-mono text-[#aeb8c7] leading-none mt-0.5 tabular-nums"
                >
                  00:00.0
                </span>
              </div>

              <button
                type="button"
                onClick={() => setMetronome(!project.metronomeEnabled)}
                aria-label="Metrónomo"
                className={`w-8 h-9 rounded-lg border flex items-center justify-center shrink-0 transition-colors ${
                  project.metronomeEnabled
                    ? 'bg-[#ff7a1a]/22 border-[#ff7a1a]/70 text-[#ffb066]'
                    : 'daw-btn text-[#8e99aa]'
                }`}
              >
                <Volume2 size={14} />
              </button>
            </div>
          </div>
        </header>

        {/* Mobile Slide-Over Studio Drawer (☰) */}
        {drawerOpen && (
          <div
            className="fixed inset-0 z-[75] bg-black/65 backdrop-blur-[2px] flex"
            onClick={() => setDrawerOpen(false)}
          >
            <aside
              onClick={(e) => e.stopPropagation()}
              className="w-[84vw] max-w-[316px] h-full bg-[#1b2028] border-r border-[#353f4f] shadow-[8px_0_32px_rgba(0,0,0,0.75)] flex flex-col overflow-hidden"
            >
              {/* Drawer Header */}
              <div className="px-4 py-3 bg-[#151920] border-b border-[#29313e] flex items-center justify-between shrink-0">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-gradient-to-b from-[#ff9638] to-[#dc5606] border border-[#592302] flex items-center justify-center shrink-0">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
                      <rect x="3" y="10" width="2.5" height="4" rx="1.2" fill="#140a02" />
                      <rect x="7" y="6" width="2.5" height="12" rx="1.2" fill="#140a02" />
                      <rect x="11" y="3.5" width="2.5" height="17" rx="1.2" fill="#140a02" />
                      <rect x="15" y="7" width="2.5" height="10" rx="1.2" fill="#140a02" />
                      <rect x="19" y="10" width="2.5" height="4" rx="1.2" fill="#140a02" />
                    </svg>
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-extrabold text-white leading-tight truncate">
                      Onda Studio v2.0
                    </div>
                    <div className="text-[10px] text-[#8e99aa] truncate">{project.name}</div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  aria-label="Cerrar menú"
                  className="w-8 h-8 rounded-lg bg-[#262d38] text-[#cbd4e2] flex items-center justify-center shrink-0"
                >
                  <X size={16} />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-3 space-y-4 pb-safe">
                {/* Proyecto */}
                <section className="space-y-1.5">
                  <div className="px-1 text-[9.5px] font-extrabold uppercase tracking-widest text-[#7d889b]">
                    Proyecto
                  </div>
                  <div className="space-y-1">
                    <button
                      type="button"
                      onClick={closeDrawerAnd(() => {
                        audioEngine.stop();
                        resetEmptyProject();
                        addToast('Nuevo proyecto vacío listo', 'info');
                      })}
                      className="w-full px-3 py-2.5 rounded-xl bg-[#242a34] hover:bg-[#2e3643] text-left text-xs font-semibold text-white flex items-center gap-2.5"
                    >
                      <Plus size={15} className="text-[#ff9138]" /> Nuevo proyecto vacío
                    </button>
                    <button
                      type="button"
                      onClick={closeDrawerAnd(() => setModal('projects', true))}
                      className="w-full px-3 py-2.5 rounded-xl bg-[#242a34] hover:bg-[#2e3643] text-left text-xs font-semibold text-white flex items-center gap-2.5"
                    >
                      <FolderOpen size={15} className="text-[#65cea0]" /> Abrir proyectos guardados
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={closeDrawerAnd(() => {
                        void handleSave();
                      })}
                      className="w-full px-3 py-2.5 rounded-xl bg-[#242a34] hover:bg-[#2e3643] text-left text-xs font-semibold text-white flex items-center gap-2.5 disabled:opacity-50"
                    >
                      <Save size={15} className="text-[#60a5fa]" />{' '}
                      {saving ? 'Guardando...' : 'Guardar proyecto'}
                    </button>
                    <button
                      type="button"
                      onClick={closeDrawerAnd(() => {
                        setMobilePane('playlist');
                        triggerGlobalImport();
                      })}
                      className="w-full px-3 py-2.5 rounded-xl bg-[#242a34] hover:bg-[#2e3643] text-left text-xs font-semibold text-white flex items-center gap-2.5"
                    >
                      <Upload size={15} className="text-[#f59e0b]" /> Importar Beat / Audio
                    </button>
                    <button
                      type="button"
                      onClick={closeDrawerAnd(() => setModal('export', true))}
                      className="w-full px-3 py-2.5 rounded-xl bg-[#ff7a1a]/18 border border-[#ff7a1a]/45 text-left text-xs font-bold text-[#ffd0a6] flex items-center gap-2.5"
                    >
                      <Download size={15} className="text-[#ff9138]" /> Exportar WAV / MP3 / Stems
                    </button>
                  </div>
                </section>

                {/* Edición */}
                <section className="space-y-1.5">
                  <div className="px-1 text-[9.5px] font-extrabold uppercase tracking-widest text-[#7d889b]">
                    Edición
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      disabled={!canUndo}
                      onClick={closeDrawerAnd(undo)}
                      className="py-2.5 px-3 rounded-xl bg-[#242a34] text-xs font-semibold text-white flex items-center justify-center gap-1.5 disabled:opacity-35"
                    >
                      <Undo2 size={14} /> Deshacer
                    </button>
                    <button
                      type="button"
                      disabled={!canRedo}
                      onClick={closeDrawerAnd(redo)}
                      className="py-2.5 px-3 rounded-xl bg-[#242a34] text-xs font-semibold text-white flex items-center justify-center gap-1.5 disabled:opacity-35"
                    >
                      <Redo2 size={14} /> Rehacer
                    </button>
                  </div>
                  {(selectedClipId || selectedTrackId) && (
                    <div className="grid grid-cols-2 gap-1.5 pt-0.5">
                      <button
                        type="button"
                        onClick={closeDrawerAnd(() => {
                          if (selectedClipId) duplicateClip(selectedClipId);
                          else if (selectedTrackId) duplicateTrack(selectedTrackId);
                        })}
                        className="py-2 px-3 rounded-xl bg-[#242a34] text-xs font-semibold text-[#dfe6f0] flex items-center justify-center gap-1.5"
                      >
                        <Copy size={13} /> Duplicar
                      </button>
                      <button
                        type="button"
                        onClick={closeDrawerAnd(() => {
                          if (selectedClipId) deleteClip(selectedClipId);
                          else if (selectedTrackId) deleteTrack(selectedTrackId);
                        })}
                        className="py-2 px-3 rounded-xl bg-[#ff3b30]/15 border border-[#ff3b30]/40 text-xs font-semibold text-[#ff9992] flex items-center justify-center gap-1.5"
                      >
                        <Trash2 size={13} /> Eliminar
                      </button>
                    </div>
                  )}
                </section>

                {/* Grabación & Opciones */}
                <section className="space-y-2">
                  <div className="px-1 text-[9.5px] font-extrabold uppercase tracking-widest text-[#7d889b]">
                    Grabación y Estudio
                  </div>

                  <div className="p-2.5 rounded-xl bg-[#151920] border border-[#28303e] space-y-2">
                    <div className="text-[11px] font-bold text-[#dfe6f0]">
                      Pre-roll al grabar
                    </div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {([0, 3, 5] as const).map((sec) => (
                        <button
                          key={sec}
                          type="button"
                          onClick={() => {
                            setRecordingPreRollSec(sec);
                            addToast(
                              sec > 0 ? `Pre-roll configurado en ${sec}s` : 'Pre-roll desactivado',
                              'info'
                            );
                          }}
                          className={`py-2 rounded-lg text-xs font-mono font-bold border transition-colors ${
                            recordingPreRollSec === sec
                              ? 'bg-[#ffb020] border-[#ffd88a] text-[#140a02]'
                              : 'bg-[#232934] border-[#313a49] text-[#cbd4e2]'
                          }`}
                        >
                          {sec === 0 ? 'Off' : `${sec}s`}
                        </button>
                      ))}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setMuteRecordedTrackWhileRecording(!muteRecordedTrackWhileRecording)}
                    className="w-full px-3 py-2.5 rounded-xl bg-[#242a34] flex items-center justify-between gap-2 text-left"
                  >
                    <span className="text-xs font-semibold text-white">
                      Silenciar pista armada al grabar
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                        muteRecordedTrackWhileRecording
                          ? 'bg-[#7ce838]/20 text-[#9df564] border border-[#7ce838]/45'
                          : 'bg-[#14181f] text-[#7c8798] border border-[#2f3847]'
                      }`}
                    >
                      {muteRecordedTrackWhileRecording ? 'ON' : 'OFF'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setLowLatencyMonitor(!lowLatencyMonitor)}
                    className="w-full px-3 py-2.5 rounded-xl bg-[#242a34] flex items-center justify-between gap-2 text-left"
                  >
                    <span className="text-xs font-semibold text-white">
                      Monitoreo baja latencia
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                        lowLatencyMonitor
                          ? 'bg-[#06b6d4]/20 text-[#67e8f9] border border-[#06b6d4]/45'
                          : 'bg-[#14181f] text-[#7c8798] border border-[#2f3847]'
                      }`}
                    >
                      {lowLatencyMonitor ? 'ON' : 'OFF'}
                    </span>
                  </button>

                  <div className="grid grid-cols-3 gap-1.5">
                    <button
                      type="button"
                      onClick={() => setLoop(!project.loopEnabled)}
                      className={`py-2 rounded-xl border text-[10.5px] font-bold flex flex-col items-center gap-1 ${
                        project.loopEnabled
                          ? 'bg-[#ff7a1a]/20 border-[#ff7a1a]/60 text-[#ffd0a6]'
                          : 'bg-[#242a34] border-[#313a49] text-[#aeb8c7]'
                      }`}
                    >
                      <Repeat size={13} /> Loop
                    </button>
                    <button
                      type="button"
                      onClick={() => setMetronome(!project.metronomeEnabled)}
                      className={`py-2 rounded-xl border text-[10.5px] font-bold flex flex-col items-center gap-1 ${
                        project.metronomeEnabled
                          ? 'bg-[#7ce838]/18 border-[#7ce838]/55 text-[#9df564]'
                          : 'bg-[#242a34] border-[#313a49] text-[#aeb8c7]'
                      }`}
                    >
                      <Volume2 size={13} /> Metro
                    </button>
                    <button
                      type="button"
                      onClick={() => setSnapEnabled(!snapEnabled)}
                      className={`py-2 rounded-xl border text-[10.5px] font-bold flex flex-col items-center gap-1 ${
                        snapEnabled
                          ? 'bg-[#3B82F6]/20 border-[#3B82F6]/60 text-[#93c5fd]'
                          : 'bg-[#242a34] border-[#313a49] text-[#aeb8c7]'
                      }`}
                    >
                      <Magnet size={13} /> Snap
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={closeDrawerAnd(() => setModal('latency', true))}
                    className="w-full px-3 py-2.5 rounded-xl bg-[#06b6d4]/14 border border-[#06b6d4]/40 text-left text-xs font-semibold text-[#9eeeff] flex items-center justify-between"
                  >
                    <span className="flex items-center gap-2">
                      <Timer size={14} /> Calibrar latencia del mic
                    </span>
                    <span className="font-mono text-[10.5px]">{recordingLatencyMs} ms</span>
                  </button>
                </section>

                {/* Master & App */}
                <section className="space-y-1.5">
                  <div className="px-1 text-[9.5px] font-extrabold uppercase tracking-widest text-[#7d889b]">
                    Master y Aplicación
                  </div>
                  <div className="space-y-1">
                    <button
                      type="button"
                      onClick={closeDrawerAnd(() => setModal('mastering', true))}
                      className="w-full px-3 py-2.5 rounded-xl bg-[#242a34] text-left text-xs font-semibold text-white flex items-center gap-2.5"
                    >
                      <Sparkles size={15} className="text-[#ff9138]" /> Masterización Pro
                    </button>
                    <button
                      type="button"
                      onClick={closeDrawerAnd(() => setModal('install', true))}
                      className="w-full px-3 py-2.5 rounded-xl bg-[#7ce838]/12 border border-[#7ce838]/40 text-left text-xs font-bold text-[#a9f578] flex items-center gap-2.5"
                    >
                      <MonitorDown size={15} /> Instalar App / Desktop
                    </button>
                    <button
                      type="button"
                      onClick={closeDrawerAnd(() => setModal('shortcuts', true))}
                      className="w-full px-3 py-2.5 rounded-xl bg-[#242a34] text-left text-xs font-semibold text-[#cbd4e2] flex items-center gap-2.5"
                    >
                      <Keyboard size={15} /> Atajos y guía rápida
                    </button>
                  </div>
                </section>
              </div>
            </aside>
          </div>
        )}
      </>
    );
  }

  return (
    <header className="shrink-0 z-40 select-none">
      {/* ROW 1: Classic Desktop Studio Menu Bar + Wide Hint LCD + Quick Action Pills */}
      <div className="h-[25px] bg-[#151920] border-b border-[#0d1015] px-2 flex items-center justify-between gap-2">
        {/* Left: Mini Onda mark + 7 Menus */}
        <div ref={menuBarRef} className="flex items-center gap-0.5 shrink-0">
          <div
            className="w-[18px] h-[18px] rounded-[4px] mr-1 bg-gradient-to-b from-[#ff9638] to-[#dc5606] border border-[#592302] flex items-center justify-center shrink-0"
            title="Onda Studio v2.0"
          >
            <svg width="11" height="11" viewBox="0 0 24 24" fill="none">
              <rect x="3" y="10" width="2.5" height="4" rx="1.2" fill="#140a02" />
              <rect x="7" y="6" width="2.5" height="12" rx="1.2" fill="#140a02" />
              <rect x="11" y="3.5" width="2.5" height="17" rx="1.2" fill="#140a02" />
              <rect x="15" y="7" width="2.5" height="10" rx="1.2" fill="#140a02" />
              <rect x="19" y="10" width="2.5" height="4" rx="1.2" fill="#140a02" />
            </svg>
          </div>

          {MENU_LIST.map((m) => {
            const isOpen = openMenu === m.key;
            return (
              <div key={m.key} className="relative">
                <button
                  type="button"
                  onClick={() => setOpenMenu(isOpen ? null : m.key)}
                  onMouseEnter={() => {
                    if (openMenu && openMenu !== m.key) setOpenMenu(m.key);
                  }}
                  className={`px-2 h-[19px] rounded-[3px] text-[10.5px] font-medium transition-colors whitespace-nowrap ${
                    isOpen
                      ? 'bg-[#ff7a1a] text-[#140a02] font-bold'
                      : 'text-[#cfd7e3] hover:text-white hover:bg-[#2a313e]'
                  }`}
                >
                  {m.label}
                </button>
                {isOpen && (
                  <div className="absolute left-0 top-full mt-[3px] min-w-[240px] max-w-[290px] bg-[#1d222b] border border-[#3a4456] rounded-lg shadow-[0_14px_34px_rgba(0,0,0,0.82)] p-1 z-50">
                    {renderDropdown(m.key)}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Center: Project Name + Wide Live Hint LCD */}
        <div className="flex-1 min-w-0 flex items-center gap-2 px-2 h-[19px] rounded bg-[#0e1116] border border-[#222936] overflow-hidden">
          {editingName ? (
            <input
              autoFocus
              value={nameDraft}
              onChange={(e) => setNameDraft(e.target.value)}
              onBlur={handleCommitName}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleCommitName();
                if (e.key === 'Escape') {
                  setNameDraft(project.name);
                  setEditingName(false);
                }
              }}
              className="bg-transparent border-b border-[#ff7a1a] text-[10px] font-bold text-white outline-none leading-none w-36 shrink-0"
            />
          ) : (
            <button
              type="button"
              onClick={() => setEditingName(true)}
              onMouseEnter={() => setHintText('Clic para renombrar el proyecto')}
              className="text-[10px] font-bold text-[#e8eef7] hover:text-[#ff9138] truncate max-w-[160px] shrink-0"
            >
              {project.name}
            </button>
          )}
          <span className="text-[#364050] text-[10px] shrink-0">|</span>
          <span className="text-[10px] font-mono text-[#ffae66] truncate min-w-0">
            {isPreRolling
              ? `● PRE-ROLL ${preRollRemainingSec.toFixed(1)}s — Escuchando guía · Pista armada silenciada`
              : hintText}
          </span>
        </div>

        {/* Right: Quick Action Pills */}
        <div className="shrink-0 flex items-center gap-1">
          <button
            type="button"
            onClick={() => setModal('latency', true)}
            onMouseEnter={() => setHintText('Calibrar compensación de latencia del micrófono')}
            title="Calibrar latencia del micrófono"
            className={`h-[19px] px-1.5 rounded text-[9.5px] font-semibold flex items-center gap-1 border transition-colors whitespace-nowrap ${
              recordingLatencyMs !== 0
                ? 'bg-[#06b6d4]/18 border-[#06b6d4]/55 text-[#67e8f9]'
                : 'bg-[#202630] border-[#313a49] text-[#cbd4e2] hover:text-white hover:bg-[#2c3442]'
            }`}
          >
            <Timer size={10} />
            <span className="font-mono">
              {recordingLatencyMs !== 0 ? `${recordingLatencyMs}ms` : 'Lat.'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setModal('install', true)}
            onMouseEnter={() =>
              setHintText('Descargar instalador Desktop (.exe / .zip / .deb / .AppImage / PWA)')
            }
            title="Descargar App de Escritorio con Instalador"
            className="h-[19px] px-1.5 rounded text-[9.5px] font-bold flex items-center gap-1 bg-[#7ce838]/15 hover:bg-[#7ce838]/28 border border-[#7ce838]/50 text-[#9df564] transition-colors whitespace-nowrap"
          >
            <MonitorDown size={10} />
            <span>App .EXE</span>
          </button>

          <button
            type="button"
            onClick={() => setModal('export', true)}
            onMouseEnter={() => setHintText('Exportar mezcla final a WAV, MP3 o Stems ZIP')}
            className="daw-btn-primary h-[19px] px-2 rounded text-[9.5px] font-extrabold text-[#160a02] flex items-center gap-1 whitespace-nowrap"
          >
            <Download size={10} />
            <span>Exportar</span>
          </button>
        </div>
      </div>

      {/* ROW 2: Modular Hardware Transport, Pattern Picker & Window Rack */}
      <div className="h-[41px] daw-surface border-b border-[#11141a] px-2 flex items-center justify-between gap-1.5 shrink-0">
        {/* LEFT: PAT/SONG + Transport + Record + Pre-Roll + Loop + Metro */}
        <div className="flex items-center gap-1.5 shrink-0">
          {/* Stacked PAT / SONG switch */}
          <div className="flex flex-col gap-[2px] bg-[#14171d] border border-[#0e1116] rounded p-[2px] shrink-0">
            <button
              type="button"
              onClick={() => setTransportMode('pattern')}
              onMouseEnter={() => setHintText('Modo PAT: reproduce en loop el Channel Rack (Shift+L)')}
              className={`px-1.5 h-[13px] rounded-[2px] text-[7.5px] font-extrabold tracking-wide leading-none transition-all ${
                transportMode === 'pattern'
                  ? 'bg-[#ff7a1a] text-[#140a02] shadow-[0_0_6px_rgba(255,122,26,0.65)]'
                  : 'text-[#7f8998] hover:text-white'
              }`}
            >
              PAT
            </button>
            <button
              type="button"
              onClick={() => setTransportMode('song')}
              onMouseEnter={() => setHintText('Modo SONG: reproduce toda la Playlist (Shift+L)')}
              className={`px-1.5 h-[13px] rounded-[2px] text-[7.5px] font-extrabold tracking-wide leading-none transition-all ${
                transportMode === 'song'
                  ? 'bg-[#7ce838] text-[#101a08] shadow-[0_0_6px_rgba(124,232,56,0.6)]'
                  : 'text-[#7f8998] hover:text-white'
              }`}
            >
              SONG
            </button>
          </div>

          {/* Transport buttons + Pre-Roll */}
          <div className="flex items-center gap-0.5 bg-[#151920] border border-[#0e1116] rounded-md px-1 py-0.5 shadow-[inset_0_1px_4px_rgba(0,0,0,0.6)]">
            <button
              type="button"
              onClick={() => audioEngine.seek(0)}
              onMouseEnter={() => setHintText('Volver al inicio (compás 1.1.1)')}
              title="Inicio"
              className="w-6 h-6 rounded flex items-center justify-center text-[#c7d0dd] hover:text-white hover:bg-[#2c3442]"
            >
              <SkipBack size={13} />
            </button>
            <button
              type="button"
              onClick={() => audioEngine.handleSpaceToggle()}
              onMouseEnter={() => setHintText('Play / Pausa / Parar grabación (Espacio)')}
              title="Play / Pausa (Espacio)"
              className={`w-7 h-6 rounded flex items-center justify-center transition-all ${
                isPlaying
                  ? 'bg-[#ff7a1a] text-[#140a02] shadow-[0_0_8px_rgba(255,122,26,0.55)]'
                  : 'text-[#eef2f7] hover:bg-[#2c3442]'
              }`}
            >
              {isPlaying ? (
                <Pause size={13} fill="currentColor" />
              ) : (
                <Play size={13} fill="currentColor" />
              )}
            </button>
            <button
              type="button"
              onClick={() => audioEngine.stop()}
              onMouseEnter={() => setHintText('Detener y volver al inicio')}
              title="Detener"
              className="w-6 h-6 rounded flex items-center justify-center text-[#c7d0dd] hover:text-white hover:bg-[#2c3442]"
            >
              <Square size={10.5} fill="currentColor" />
            </button>
            <button
              type="button"
              onClick={() => audioEngine.toggleRecord()}
              onMouseEnter={() =>
                setHintText(
                  recordingPreRollSec > 0
                    ? `Grabar (R): reproduce ${recordingPreRollSec}s antes con la pista armada en silencio`
                    : 'Grabar (R): inicia inmediatamente y sobrescribe solo la pista armada'
                )
              }
              title={`Grabar (R) — Pre-roll: ${recordingPreRollSec}s`}
              className={`w-6 h-6 rounded-full flex items-center justify-center transition-all ${
                isPreRolling
                  ? 'bg-[#ffb020] text-[#140a02] animate-pulse shadow-[0_0_10px_rgba(255,176,32,0.85)]'
                  : isRecording
                    ? 'bg-[#ff3b30] text-white animate-rec-pulse'
                    : 'text-[#ff3b30] hover:bg-[#ff3b30]/20'
              }`}
            >
              <Circle size={12} fill="currentColor" />
            </button>

            {/* Pre-Roll Hardware Toggle Pill */}
            <button
              type="button"
              onClick={cyclePreRoll}
              onMouseEnter={() =>
                setHintText(
                  'Pre-roll de grabación: clic para alternar 5s / 3s / 0s antes de empezar a grabar'
                )
              }
              title="Pre-roll de grabación (5s / 3s / 0s)"
              className={`px-1.5 h-[22px] rounded text-[9.5px] font-mono font-extrabold flex items-center gap-1 border transition-all whitespace-nowrap ${
                recordingPreRollSec > 0
                  ? 'bg-[#ffb020]/16 border-[#ffb020]/55 text-[#ffd27a] hover:bg-[#ffb020]/25'
                  : 'bg-[#1c212b] border-[#2e3645] text-[#7f8998] hover:text-white'
              }`}
            >
              <span
                className="w-1.5 h-1.5 rounded-full shrink-0"
                style={
                  recordingPreRollSec > 0
                    ? { backgroundColor: '#ffb020', boxShadow: '0 0 6px #ffb020' }
                    : { backgroundColor: '#485263' }
                }
              />
              {recordingPreRollSec > 0 ? `-${recordingPreRollSec}s` : '0s'}
            </button>

            <button
              type="button"
              onClick={() => setLoop(!project.loopEnabled)}
              onMouseEnter={() => setHintText('Activar / desactivar Loop (L)')}
              title="Loop (L)"
              className={`w-6 h-6 rounded flex items-center justify-center transition-colors ${
                project.loopEnabled
                  ? 'bg-[#ff7a1a]/25 text-[#ff9138] border border-[#ff7a1a]/50'
                  : 'text-[#8e99a8] hover:text-white hover:bg-[#2c3442]'
              }`}
            >
              <Repeat size={11.5} />
            </button>

            {/* Metronome */}
            <div className="relative" ref={metroRef}>
              <div className="flex items-center">
                <button
                  type="button"
                  onClick={() => setMetronome(!project.metronomeEnabled)}
                  onMouseEnter={() => setHintText('Metrónomo (K) — clic derecho/▾ para opciones')}
                  title="Metrónomo (K)"
                  className={`px-1 h-6 rounded text-[9px] font-bold flex items-center gap-0.5 transition-colors ${
                    project.metronomeEnabled
                      ? 'bg-[#ff7a1a] text-[#140a02]'
                      : 'text-[#8e99a8] hover:text-white hover:bg-[#2c3442]'
                  }`}
                >
                  <svg
                    width="11"
                    height="11"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.5"
                  >
                    <path d="M12 3L5 21h14L12 3z" />
                    <path d="M12 17l5-9" />
                  </svg>
                </button>
                <button
                  type="button"
                  onClick={() => setShowMetroMenu((v) => !v)}
                  className="px-0.5 h-6 text-[8.5px] text-[#8d97a6] hover:text-white"
                  title="Configuración de metrónomo"
                >
                  ▾
                </button>
              </div>
              {showMetroMenu && (
                <div className="absolute left-0 top-full mt-1.5 w-48 bg-[#232831] border border-[#3a4352] rounded-lg shadow-2xl p-3 z-50 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-white">Metrónomo</span>
                    <button
                      type="button"
                      onClick={() => setMetronome(!project.metronomeEnabled)}
                      className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                        project.metronomeEnabled
                          ? 'bg-[#ff7a1a] text-[#140a02]'
                          : 'bg-[#313946] text-[#a6b0bf]'
                      }`}
                    >
                      {project.metronomeEnabled ? 'ON' : 'OFF'}
                    </button>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.01}
                    value={project.metronomeVolume}
                    onChange={(e) =>
                      setMetronome(project.metronomeEnabled, parseFloat(e.target.value))
                    }
                    className="bl-slider bl-slider-accent w-full"
                  />
                  <div className="text-[9.5px] text-[#98a2b3] font-semibold">
                    Conteo extra (sin pre-roll):
                  </div>
                  <div className="grid grid-cols-3 gap-1">
                    {([0, 1, 2] as const).map((bars) => (
                      <button
                        key={bars}
                        type="button"
                        onClick={() => setCountInBars(bars)}
                        className={`py-1 rounded text-[10px] font-semibold ${
                          project.countInBars === bars
                            ? 'bg-[#ff7a1a] text-[#140a02]'
                            : 'bg-[#2f3744] text-[#c2cbd9]'
                        }`}
                      >
                        {bars === 0 ? 'Off' : `${bars}c`}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Digital LCD Readout */}
          <div className="daw-lcd flex items-center gap-1.5 rounded-md px-2 h-[32px]">
            <div className="flex flex-col items-end pr-1.5 border-r border-[#262d38] min-w-[46px]">
              <span
                ref={barRef}
                className={`text-[10.5px] font-mono font-bold leading-tight tabular-nums ${
                  isPreRolling ? 'text-[#ffb020]' : 'text-[#7ce838]'
                }`}
              >
                1.1.1
              </span>
              <span
                ref={timeRef}
                className={`text-[9px] font-mono leading-tight tabular-nums ${
                  isPreRolling ? 'text-[#ffd27a]' : 'text-[#96a1b2]'
                }`}
              >
                00:00.0
              </span>
            </div>

            {isPreRolling && (
              <span className="px-1.5 py-0.5 rounded bg-[#ffb020]/20 border border-[#ffb020]/60 text-[9px] font-mono font-extrabold text-[#ffd27a] animate-pulse whitespace-nowrap">
                PRE -{preRollRemainingSec.toFixed(1)}s
              </span>
            )}

            <div
              key={`bpm-${flashKey}`}
              className={`flex items-center gap-0.5 pr-1.5 border-r border-[#262d38] ${
                flashKey > 0 ? 'daw-lcd-flash' : ''
              }`}
            >
              <div className="flex flex-col items-center">
                <input
                  type="number"
                  min={40}
                  max={240}
                  value={bpmDraft}
                  onChange={(e) => setBpmDraft(e.target.value)}
                  onBlur={handleCommitBpm}
                  onKeyDown={(e) => e.key === 'Enter' && handleCommitBpm()}
                  aria-label="BPM"
                  className="w-8 bg-transparent text-center text-[11px] font-mono font-bold text-[#ffaa5c] outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                />
                <span className="text-[7px] font-semibold text-[#788394] leading-none">BPM</span>
              </div>
              <button
                type="button"
                onClick={handleTapTempo}
                title="Tap Tempo"
                className="px-1 py-0.5 rounded text-[8px] font-bold bg-[#222832] hover:bg-[#313947] text-[#cfd7e3] border border-[#343c4a]"
              >
                TAP
              </button>
            </div>

            <div
              key={`key-${flashKey}`}
              className={`hidden md:flex flex-col items-center ${
                flashKey > 0 ? 'daw-lcd-flash' : ''
              }`}
            >
              <div className="flex items-center">
                <select
                  value={project.key}
                  onChange={(e) => setKeyScale(e.target.value as NoteName, project.scale)}
                  aria-label="Tonalidad"
                  className="bg-transparent text-[10px] font-mono font-bold text-white outline-none cursor-pointer"
                >
                  {NOTE_NAMES.map((n) => (
                    <option key={n} value={n} className="bg-[#1b1f26]">
                      {n}
                    </option>
                  ))}
                </select>
                <select
                  value={project.scale}
                  onChange={(e) => setKeyScale(project.key, e.target.value as ScaleType)}
                  aria-label="Escala"
                  className="bg-transparent text-[9px] font-semibold text-[#c5cedb] outline-none cursor-pointer"
                >
                  {(['minor', 'major', 'chromatic'] as ScaleType[]).map((sc) => (
                    <option key={sc} value={sc} className="bg-[#1b1f26]">
                      {SCALE_LABELS[sc]}
                    </option>
                  ))}
                </select>
              </div>
              <span className="text-[7px] font-semibold text-[#788394] leading-none">ESCALA</span>
            </div>
          </div>
        </div>

        {/* CENTER: Quick Pattern Selector + Snap Grid */}
        <div className="hidden lg:flex items-center gap-1.5 shrink-0">
          <div className="flex items-center gap-1 h-[28px] px-1.5 rounded-md bg-[#14181f] border border-[#28303d]">
            <span className="text-[8.5px] font-extrabold tracking-wider uppercase text-[#7f8a9c]">
              Patrón
            </span>
            <select
              value={activePattern}
              onChange={(e) =>
                ensureDrumTrackAndSelectPattern(e.target.value as DrumPatternId)
              }
              onMouseEnter={() =>
                setHintText('Selector rápido de patrón del Channel Rack (A–H)')
              }
              aria-label="Selector rápido de patrón"
              className="bg-[#202630] border border-[#343e4f] rounded px-1.5 py-0.5 text-[10px] font-mono font-bold text-[#ffaa5c] outline-none cursor-pointer"
            >
              {PATTERN_IDS.map((pid) => (
                <option key={pid} value={pid} className="bg-[#181c22]">
                  Patrón {pid}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-1 h-[28px] px-1.5 rounded-md bg-[#14181f] border border-[#28303d]">
            <button
              type="button"
              onClick={() => setSnapEnabled(!snapEnabled)}
              onMouseEnter={() => setHintText('Activar / desactivar imán a la grilla (N)')}
              className={`text-[8.5px] font-extrabold tracking-wider uppercase transition-colors ${
                snapEnabled ? 'text-[#75b5ff]' : 'text-[#6f7a8c]'
              }`}
            >
              Snap
            </button>
            <select
              value={gridDivision}
              onChange={(e) => setGridDivision(parseFloat(e.target.value) as GridDivision)}
              aria-label="División Snap"
              className="bg-[#202630] border border-[#343e4f] rounded px-1 py-0.5 text-[10px] font-mono font-bold text-[#dfe6f2] outline-none cursor-pointer"
            >
              {GRID_DIVISIONS.map((g) => (
                <option key={g.value} value={g.value} className="bg-[#181c22]">
                  {g.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* RIGHT: Oscilloscope + VU + Master + 5 Window Switchers (F5-F9) */}
        <div className="flex items-center gap-1.5 shrink-0">
          <MasterOscilloscope />
          <div className="relative hidden md:flex items-center gap-0.5" ref={masterRef}>
            <VuMeter width={32} height={14} orientation="horizontal" />
            <button
              type="button"
              onClick={() => setShowMasterVol((v) => !v)}
              title={`Master: ${formatDb(project.masterVolume)}`}
              className="p-1 rounded hover:bg-[#353d4b] text-[#c2cbd9] hover:text-white"
            >
              <Volume2 size={13} />
            </button>
            {showMasterVol && (
              <div className="absolute right-0 top-full mt-2 w-44 bg-[#232831] border border-[#3a4352] rounded-lg shadow-2xl p-3 z-50 space-y-2">
                <div className="flex justify-between text-[11px]">
                  <span className="font-semibold text-white">Master</span>
                  <span className="font-mono text-[#7ce838]">{formatDb(project.masterVolume)}</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1.5}
                  step={0.01}
                  value={project.masterVolume}
                  onChange={(e) => setMasterVolume(parseFloat(e.target.value))}
                  className="bl-slider bl-slider-accent w-full"
                />
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => setModal('mastering', true)}
            onMouseEnter={() => setHintText('Masterización final inteligente en bus Master')}
            title="Masterizar mezcla"
            className={`h-[26px] px-2 rounded text-[10px] font-bold flex items-center gap-1 border transition-all ${
              project.mastering.enabled
                ? 'bg-[#ff7a1a]/20 border-[#ff7a1a] text-[#ffba78]'
                : 'daw-btn text-[#eef2f7]'
            }`}
          >
            <Sparkles size={11} />
            <span className="hidden sm:inline">Master</span>
          </button>

          {/* 5 Window Switcher Buttons (F5..F9) */}
          <div className="flex items-center gap-0.5 bg-[#151920] border border-[#0e1116] rounded-md p-[2px]">
            <button
              type="button"
              onClick={() => setDockMaximized(false)}
              onMouseEnter={() => setHintText('Playlist — Arreglo (F5)')}
              title="Playlist (F5)"
              className={`h-[24px] px-1.5 rounded flex items-center gap-0.5 text-[8.5px] font-mono font-bold transition-colors ${
                !dockMaximized
                  ? 'bg-[#353d4b] text-[#ff9138]'
                  : 'text-[#8e99a8] hover:text-white'
              }`}
            >
              <LayoutList size={11.5} />
              <span className="hidden xl:inline">F5</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveDockTab('channel-rack')}
              onMouseEnter={() => setHintText('Channel Rack / Step Sequencer (F6)')}
              title="Channel Rack (F6)"
              className={`h-[24px] px-1.5 rounded flex items-center gap-0.5 text-[8.5px] font-mono font-bold transition-colors ${
                !dockCollapsed && activeDockTab === 'channel-rack'
                  ? 'bg-[#ff7a1a] text-[#140a02]'
                  : 'text-[#8e99a8] hover:text-white'
              }`}
            >
              <Drum size={11.5} />
              <span className="hidden xl:inline">F6</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveDockTab('editor')}
              onMouseEnter={() => setHintText('Piano Roll / Editor de audio (F7)')}
              title="Piano Roll (F7)"
              className={`h-[24px] px-1.5 rounded flex items-center gap-0.5 text-[8.5px] font-mono font-bold transition-colors ${
                !dockCollapsed && activeDockTab === 'editor'
                  ? 'bg-[#65cea0] text-[#0c2118]'
                  : 'text-[#8e99a8] hover:text-white'
              }`}
            >
              <Music size={11.5} />
              <span className="hidden xl:inline">F7</span>
            </button>
            <button
              type="button"
              onClick={() => setBrowserOpen(!browserOpen)}
              onMouseEnter={() => setHintText('Explorador lateral Packs / Sintet. / FX (F8)')}
              title="Explorador lateral (F8)"
              className={`h-[24px] px-1.5 rounded flex items-center gap-0.5 text-[8.5px] font-mono font-bold transition-colors ${
                browserOpen
                  ? 'bg-[#353d4b] text-[#7ce838]'
                  : 'text-[#8e99a8] hover:text-white'
              }`}
            >
              <FolderTree size={11.5} />
              <span className="hidden xl:inline">F8</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveDockTab('mixer')}
              onMouseEnter={() => setHintText('Mezclador + Inspector FX (F9)')}
              title="Mezclador (F9)"
              className={`h-[24px] px-1.5 rounded flex items-center gap-0.5 text-[8.5px] font-mono font-bold transition-colors ${
                !dockCollapsed && activeDockTab === 'mixer'
                  ? 'bg-[#7ce838] text-[#101a08]'
                  : 'text-[#8e99a8] hover:text-white'
              }`}
            >
              <SlidersHorizontal size={11.5} />
              <span className="hidden xl:inline">F9</span>
            </button>
          </div>
        </div>
      </div>
    </header>
  );
};
