import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Circle,
  Download,
  Drum,
  FolderTree,
  LayoutList,
  MonitorDown,
  Music,
  Pause,
  Play,
  Repeat,
  SkipBack,
  SlidersHorizontal,
  Sparkles,
  Square,
  Timer,
  Volume2,
} from 'lucide-react';
import { useStudioStore } from '../../store/useStudioStore';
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

  const [openMenu, setOpenMenu] = useState<MenuKey | null>(null);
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
  }, []);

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
    };
    const keyHandler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpenMenu(null);
        setShowMetroMenu(false);
        setShowMasterVol(false);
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
