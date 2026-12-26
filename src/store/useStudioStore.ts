import { create } from 'zustand';
import type {
  AutoPitchSettings,
  AutomationPoint,
  Clip,
  DockTab,
  DrumKitId,
  DrumPatternId,
  DrumSoundConfig,
  FxParamValueMap,
  FxPluginInstance,
  FxPluginType,
  GridDivision,
  InstrumentPresetId,
  LyricLine,
  MasteringSettings,
  MidiNote,
  NoteName,
  ProjectData,
  SamplerPad,
  ScaleType,
  SynthParams,
  ToastMessage,
  Track,
  TrackType,
} from '../types/studio';
import { TRACK_COLORS, uid, clamp, snapBeat, secondsToBeats } from '../utils/music';
import { applyClipOverwrite } from '../utils/clipOverwrite';
import { audioBufferRegistry } from '../audio/AudioBufferRegistry';
import { FX_PRESETS, createFxInstance } from '../audio/fx/fxCatalog';
import { createDefaultDrumMachine } from '../audio/instruments/DrumEngine';
import { createDefaultSamplerPads } from '../audio/instruments/SamplerEngine';
import { INSTRUMENT_PRESETS } from '../audio/instruments/SynthEngine';

const MAX_HISTORY = 50;
const LATENCY_STORAGE_KEY = 'onda_studio_latency_ms';
const LOW_LATENCY_MON_STORAGE_KEY = 'onda_studio_low_latency_mon';

function loadStoredLatencyMs(): number {
  try {
    const raw = window.localStorage.getItem(LATENCY_STORAGE_KEY);
    if (raw === null) return 0;
    const parsed = Number(raw);
    return Number.isFinite(parsed) ? clamp(Math.round(parsed), -150, 400) : 0;
  } catch {
    return 0;
  }
}

function loadStoredLowLatencyMon(): boolean {
  try {
    const raw = window.localStorage.getItem(LOW_LATENCY_MON_STORAGE_KEY);
    if (raw === null) return true;
    return raw !== 'false';
  } catch {
    return true;
  }
}

function cloneProject(p: ProjectData): ProjectData {
  return JSON.parse(JSON.stringify(p)) as ProjectData;
}

export function createTrackFactory(
  type: TrackType,
  name?: string,
  colorIndex = 0,
  key: NoteName = 'C',
  scale: ScaleType = 'minor',
  withDemoGroove = false
): Track {
  const defaultNames: Record<TrackType, string> = {
    voice: 'Voz Principal',
    instrument: 'Instrumento Virtual',
    drums: 'Drum Machine',
    sampler: 'Sampler 16 Pads',
    guitar: 'Guitarra',
    bass: 'Bajo',
  };

  const defaultColors: Record<TrackType, string> = {
    voice: '#F12C18',
    instrument: '#3B82F6',
    drums: '#F59E0B',
    sampler: '#10B981',
    guitar: '#F97316',
    bass: '#06B6D4',
  };

  const fxChain: FxPluginInstance[] = [];
  let fxPresetName: string | undefined;

  if (type === 'guitar') {
    fxChain.push(createFxInstance('noise-gate', { threshold: -40 }));
    fxChain.push(
      createFxInstance('guitar-amp', {
        ampMode: 'crunch',
        cabinet: '4x12-modern',
        gain: 55,
      })
    );
    fxChain.push(createFxInstance('spring-reverb', { mix: 20, decay: 1.5, tone: 58 }));
    fxPresetName = 'Crunch Amp';
  } else if (type === 'bass') {
    fxChain.push(
      createFxInstance('bass-amp', {
        cabinet: '8x10-bass',
        gain: 38,
        bass: 3.5,
      })
    );
    fxChain.push(createFxInstance('bl-1176', { threshold: -20, ratio: 4, makeup: 2 }));
    fxPresetName = 'Bass Classic';
  } else if (type === 'voice') {
    const clean = FX_PRESETS.find((p) => p.id === 'clean-studio');
    if (clean) {
      clean.chain.forEach((item) => fxChain.push(createFxInstance(item.type, item.params)));
      fxPresetName = clean.name;
    }
  }

  return {
    id: uid('trk'),
    name: name || defaultNames[type],
    type,
    color: colorIndex === 0 ? defaultColors[type] : TRACK_COLORS[colorIndex % TRACK_COLORS.length],
    volume: 0.92,
    pan: 0,
    muted: false,
    solo: false,
    armed: type === 'voice',
    monitor: false,
    fxPresetName,
    fxChain,
    autoPitch: {
      enabled: false,
      amount: 65,
      speed: 62,
      mode: 'classic',
      syncProjectKey: true,
      key,
      scale,
    },
    automation: {
      visible: false,
      activeParam: 'volume',
      volumePoints: [],
      panPoints: [],
    },
    instrumentPreset: type === 'bass' ? '808-sub-bass' : 'electric-piano',
    synthParams: { attack: 0.012, release: 0.8, cutoff: 3400, resonance: 1.2 },
    drumMachine: createDefaultDrumMachine('808-trap', withDemoGroove),
    samplerPads: createDefaultSamplerPads(),
  };
}

function createInitialProject(): ProjectData {
  const voiceTrack = createTrackFactory('voice', 'Voz Principal', 0, 'C', 'minor');
  const keysTrack = createTrackFactory('instrument', 'Electric Piano', 1, 'C', 'minor');
  keysTrack.instrumentPreset = 'electric-piano';
  keysTrack.volume = 0.72;
  keysTrack.fxChain = [
    createFxInstance('studio-reverb', { mix: 22, decay: 2.0, tone: 58 }),
    createFxInstance('dimension-b', { width: 55, mix: 32 }),
  ];
  keysTrack.fxPresetName = 'Warm Keys';

  const drumsTrack = createTrackFactory('drums', '808 Trap Drums', 3, 'C', 'minor', true);
  drumsTrack.volume = 0.84;
  drumsTrack.fxChain = [createFxInstance('sub-bass-enhancer', { freq: 62, boost: 4.5, drive: 22 })];

  // Cm9 -> AbMaj7 -> Fm9 -> G7 (16 beats = 4 bars)
  const chordNotes: MidiNote[] = [];
  const chords: { start: number; dur: number; notes: number[] }[] = [
    { start: 0, dur: 3.85, notes: [48, 55, 58, 62, 63] }, // Cm9
    { start: 4, dur: 3.85, notes: [44, 51, 55, 60, 63] }, // AbMaj7
    { start: 8, dur: 3.85, notes: [41, 48, 51, 55, 56] }, // Fm9
    { start: 12, dur: 3.85, notes: [43, 47, 53, 55, 62] }, // G7
  ];
  for (const ch of chords) {
    for (const pitch of ch.notes) {
      chordNotes.push({
        id: uid('n'),
        pitch,
        startBeat: ch.start,
        durationBeats: ch.dur,
        velocity: 0.72,
      });
    }
  }

  const keysClip: Clip = {
    id: uid('clip'),
    trackId: keysTrack.id,
    name: 'Progresión Cm9',
    type: 'midi',
    startBeat: 0,
    durationBeats: 16,
    offsetSec: 0,
    loopLengthBeats: 0,
    gainDb: 0,
    fadeInSec: 0,
    fadeOutSec: 0,
    notes: chordNotes,
  };

  const drumClip: Clip = {
    id: uid('clip'),
    trackId: drumsTrack.id,
    name: 'Patrón A — 808 Trap',
    type: 'drum',
    startBeat: 0,
    durationBeats: 16,
    offsetSec: 0,
    loopLengthBeats: 4,
    gainDb: 0,
    fadeInSec: 0,
    fadeOutSec: 0,
    drumPatternId: 'A',
  };

  return {
    id: uid('proj'),
    name: 'Nuevo Beat Trap (Cm)',
    updatedAt: Date.now(),
    bpm: 132,
    timeSignature: [4, 4],
    key: 'C',
    scale: 'minor',
    loopEnabled: true,
    loopStartBeat: 0,
    loopEndBeat: 16,
    metronomeEnabled: false,
    metronomeVolume: 0.55,
    countInBars: 1,
    masterVolume: 0.92,
    mastering: {
      enabled: false,
      preset: 'universal',
      intensity: 75,
      bypassAB: false,
    },
    tracks: [voiceTrack, keysTrack, drumsTrack],
    clips: [keysClip, drumClip],
    lyrics: [
      { id: uid('lyr'), timeSec: 0, text: '[Intro] Pulsa Play para escuchar el beat base en C Menor...' },
      { id: uid('lyr'), timeSec: 7.2, text: '[Verso 1] Escribí tu letra y marcá el tiempo exacto con cada línea.' },
    ],
  };
}

export interface StudioStore {
  project: ProjectData;
  past: ProjectData[];
  future: ProjectData[];

  // UI state
  selectedTrackId: string | null;
  selectedClipId: string | null;
  selectedPadIndex: number;
  activeDockTab: DockTab;
  dockHeight: number;
  dockCollapsed: boolean;
  snapEnabled: boolean;
  gridDivision: GridDivision;
  zoomX: number; // pixels per beat
  zoomY: number; // track height multiplier (0.75..1.8)
  toolMode: 'select' | 'slice';
  isPlaying: boolean;
  isRecording: boolean;
  countInRemaining: number; // 0 = inactive
  playheadBeat: number;

  // Latency compensation
  recordingLatencyMs: number;
  lowLatencyMonitor: boolean;

  // Modals
  showAddTrackModal: boolean;
  showMasteringModal: boolean;
  showProjectsModal: boolean;
  showExportModal: boolean;
  showAddFxModal: boolean;
  showLatencyModal: boolean;
  showShortcutsModal: boolean;
  toasts: ToastMessage[];

  // History
  pushHistory: () => void;
  undo: () => void;
  redo: () => void;

  // Project / Transport setters
  loadProjectData: (project: ProjectData) => void;
  resetNewProject: () => void;
  setProjectName: (name: string) => void;
  setBpm: (bpm: number) => void;
  setTimeSignature: (ts: [number, number]) => void;
  setKeyScale: (key: NoteName, scale: ScaleType) => void;
  setLoop: (enabled: boolean, startBeat?: number, endBeat?: number) => void;
  setMetronome: (enabled: boolean, volume?: number) => void;
  setCountInBars: (bars: 0 | 1 | 2) => void;
  setMasterVolume: (vol: number) => void;
  updateMastering: (patch: Partial<MasteringSettings>) => void;

  // UI setters
  setSelectedTrack: (id: string | null, keepClip?: boolean) => void;
  selectAdjacentTrack: (delta: -1 | 1) => void;
  setSelectedClip: (id: string | null) => void;
  setSelectedPadIndex: (index: number) => void;
  setActiveDockTab: (tab: DockTab) => void;
  setDockHeight: (h: number) => void;
  setDockCollapsed: (collapsed: boolean) => void;
  setSnapEnabled: (enabled: boolean) => void;
  setGridDivision: (div: GridDivision) => void;
  setZoomX: (z: number) => void;
  setZoomY: (z: number) => void;
  setToolMode: (mode: 'select' | 'slice') => void;
  setIsPlaying: (playing: boolean) => void;
  setIsRecording: (recording: boolean) => void;
  setCountInRemaining: (beats: number) => void;
  setPlayheadBeat: (beat: number) => void;
  setRecordingLatencyMs: (ms: number) => void;
  setLowLatencyMonitor: (enabled: boolean) => void;

  // Modals
  setModal: (
    modal: 'addTrack' | 'mastering' | 'projects' | 'export' | 'addFx' | 'latency' | 'shortcuts',
    open: boolean
  ) => void;
  closeAllModals: () => void;
  addToast: (message: string, kind?: ToastMessage['kind']) => void;
  removeToast: (id: string) => void;

  // Tracks
  addTrack: (type: TrackType, name?: string) => Track;
  duplicateTrack: (trackId: string) => void;
  deleteTrack: (trackId: string) => void;
  updateTrack: (trackId: string, patch: Partial<Track>, recordHistory?: boolean) => void;
  toggleMute: (trackId: string) => void;
  toggleSolo: (trackId: string) => void;
  toggleArm: (trackId: string) => void;
  toggleMonitor: (trackId: string) => void;

  // FX & PitchTune
  addFxPlugin: (trackId: string, type: FxPluginType) => void;
  removeFxPlugin: (trackId: string, fxId: string) => void;
  toggleFxPlugin: (trackId: string, fxId: string) => void;
  updateFxParam: (trackId: string, fxId: string, key: string, value: number | string | boolean) => void;
  updateFxParamsBulk: (trackId: string, fxId: string, params: FxParamValueMap) => void;
  reorderFxPlugins: (trackId: string, fromIndex: number, toIndex: number) => void;
  applyFxPreset: (trackId: string, presetId: string) => void;
  ensureVocalFreshOnTrack: (trackId: string) => FxPluginInstance | null;
  openVocalFreshForTrack: (trackId: string) => void;
  updateAutoPitch: (trackId: string, patch: Partial<AutoPitchSettings>) => void;

  // Automation
  toggleAutomationLane: (trackId: string) => void;
  setAutomationParam: (trackId: string, param: 'volume' | 'pan') => void;
  upsertAutomationPoint: (trackId: string, param: 'volume' | 'pan', point: AutomationPoint) => void;
  deleteAutomationPoint: (trackId: string, param: 'volume' | 'pan', pointId: string) => void;

  // Clips
  addClip: (clip: Clip) => void;
  addClipsWithOverwrite: (clips: Clip[]) => void;
  updateClip: (clipId: string, patch: Partial<Clip>, recordHistory?: boolean) => void;
  realignClipLatency: (clipId: string, targetLatencyMs: number) => void;
  deleteClip: (clipId: string) => void;
  duplicateClip: (clipId: string) => void;
  sliceClipAtBeat: (clipId: string, beat: number) => void;

  // MIDI
  addMidiNote: (clipId: string, note: MidiNote) => void;
  updateMidiNote: (clipId: string, noteId: string, patch: Partial<MidiNote>, recordHistory?: boolean) => void;
  deleteMidiNote: (clipId: string, noteId: string) => void;
  quantizeClipNotes: (clipId: string, division: GridDivision) => void;
  ensureMidiClipForTrack: (trackId: string) => Clip;

  // Instrument / Drum Machine / Sampler
  setInstrumentPreset: (trackId: string, preset: InstrumentPresetId) => void;
  updateSynthParams: (trackId: string, patch: Partial<SynthParams>) => void;
  setDrumKit: (trackId: string, kit: DrumKitId) => void;
  setDrumActivePattern: (trackId: string, pat: DrumPatternId) => void;
  toggleDrumStep: (trackId: string, pat: DrumPatternId, soundId: string, stepIndex: number) => void;
  clearDrumPattern: (trackId: string, pat: DrumPatternId) => void;
  updateDrumSound: (trackId: string, soundId: string, patch: Partial<DrumSoundConfig>) => void;
  insertDrumClipAtPlayhead: (trackId: string) => void;
  updateSamplerPad: (trackId: string, padIndex: number, patch: Partial<SamplerPad>) => void;
  replaceAllSamplerPads: (trackId: string, pads: SamplerPad[]) => void;

  // Lyrics
  addLyricLine: (timeSec: number | null, text?: string) => void;
  updateLyricLine: (id: string, patch: Partial<LyricLine>) => void;
  deleteLyricLine: (id: string) => void;
}

const initialProject = createInitialProject();

export const useStudioStore = create<StudioStore>((set, get) => ({
  project: initialProject,
  past: [],
  future: [],

  selectedTrackId: initialProject.tracks[1].id, // Electric Piano ready to inspect/edit
  selectedClipId: initialProject.clips[0].id,
  selectedPadIndex: 0,
  activeDockTab: 'fx',
  dockHeight: 316,
  dockCollapsed: false,
  snapEnabled: true,
  gridDivision: 0.5,
  zoomX: 52,
  zoomY: 1,
  toolMode: 'select',
  isPlaying: false,
  isRecording: false,
  countInRemaining: 0,
  playheadBeat: 0,

  recordingLatencyMs: loadStoredLatencyMs(),
  lowLatencyMonitor: loadStoredLowLatencyMon(),

  showAddTrackModal: false,
  showMasteringModal: false,
  showProjectsModal: false,
  showExportModal: false,
  showAddFxModal: false,
  showLatencyModal: false,
  showShortcutsModal: false,
  toasts: [],

  pushHistory: () => {
    const { project, past } = get();
    const nextPast = [...past, cloneProject(project)];
    if (nextPast.length > MAX_HISTORY) nextPast.shift();
    set({ past: nextPast, future: [] });
  },

  undo: () => {
    const { past, future, project } = get();
    if (past.length === 0) return;
    const prev = past[past.length - 1];
    set({
      project: prev,
      past: past.slice(0, -1),
      future: [cloneProject(project), ...future.slice(0, MAX_HISTORY - 1)],
    });
    get().addToast('Deshacer aplicado', 'info');
  },

  redo: () => {
    const { past, future, project } = get();
    if (future.length === 0) return;
    const next = future[0];
    set({
      project: next,
      past: [...past, cloneProject(project)],
      future: future.slice(1),
    });
    get().addToast('Rehacer aplicado', 'info');
  },

  loadProjectData: (project) => {
    set({
      project,
      past: [],
      future: [],
      selectedTrackId: project.tracks[0]?.id ?? null,
      selectedClipId: project.clips[0]?.id ?? null,
      playheadBeat: 0,
      isPlaying: false,
      isRecording: false,
    });
  },

  resetNewProject: () => {
    const proj = createInitialProject();
    proj.name = 'Proyecto Sin Título';
    get().loadProjectData(proj);
  },

  setProjectName: (name) =>
    set((s) => ({ project: { ...s.project, name: name.trim() || 'Sin Título', updatedAt: Date.now() } })),

  setBpm: (bpm) =>
    set((s) => ({ project: { ...s.project, bpm: clamp(Math.round(bpm), 40, 240), updatedAt: Date.now() } })),

  setTimeSignature: (timeSignature) =>
    set((s) => ({ project: { ...s.project, timeSignature, updatedAt: Date.now() } })),

  setKeyScale: (key, scale) =>
    set((s) => ({
      project: {
        ...s.project,
        key,
        scale,
        tracks: s.project.tracks.map((tr) =>
          tr.autoPitch.syncProjectKey
            ? { ...tr, autoPitch: { ...tr.autoPitch, key, scale } }
            : tr
        ),
      },
    })),

  setLoop: (enabled, startBeat, endBeat) =>
    set((s) => {
      const start = Math.max(0, startBeat ?? s.project.loopStartBeat);
      const end = Math.max(start + 1, endBeat ?? s.project.loopEndBeat);
      return {
        project: {
          ...s.project,
          loopEnabled: enabled,
          loopStartBeat: start,
          loopEndBeat: end,
        },
      };
    }),

  setMetronome: (enabled, volume) =>
    set((s) => ({
      project: {
        ...s.project,
        metronomeEnabled: enabled,
        metronomeVolume: volume !== undefined ? clamp(volume, 0, 1) : s.project.metronomeVolume,
      },
    })),

  setCountInBars: (countInBars) => set((s) => ({ project: { ...s.project, countInBars } })),

  setMasterVolume: (masterVolume) =>
    set((s) => ({ project: { ...s.project, masterVolume: clamp(masterVolume, 0, 1.5) } })),

  updateMastering: (patch) =>
    set((s) => ({
      project: {
        ...s.project,
        mastering: { ...s.project.mastering, ...patch },
      },
    })),

  setSelectedTrack: (selectedTrackId, keepClip = false) =>
    set((s) => ({
      selectedTrackId,
      selectedClipId: keepClip ? s.selectedClipId : null,
    })),

  selectAdjacentTrack: (delta) =>
    set((s) => {
      const tracks = s.project.tracks;
      if (tracks.length === 0) return { selectedTrackId: null, selectedClipId: null };
      const idx = tracks.findIndex((t) => t.id === s.selectedTrackId);
      const nextIdx =
        idx < 0 ? 0 : clamp(idx + delta, 0, tracks.length - 1);
      return {
        selectedTrackId: tracks[nextIdx].id,
        selectedClipId: null,
      };
    }),

  setSelectedClip: (selectedClipId) => set({ selectedClipId }),
  setSelectedPadIndex: (selectedPadIndex) => set({ selectedPadIndex }),
  setActiveDockTab: (activeDockTab) => set({ activeDockTab, dockCollapsed: false }),
  setDockHeight: (dockHeight) => set({ dockHeight: clamp(dockHeight, 160, 560) }),
  setDockCollapsed: (dockCollapsed) => set({ dockCollapsed }),
  setSnapEnabled: (snapEnabled) => set({ snapEnabled }),
  setGridDivision: (gridDivision) => set({ gridDivision }),
  setZoomX: (zoomX) => set({ zoomX: clamp(zoomX, 16, 180) }),
  setZoomY: (zoomY) => set({ zoomY: clamp(zoomY, 0.72, 1.8) }),
  setToolMode: (toolMode) => set({ toolMode }),
  setIsPlaying: (isPlaying) => set({ isPlaying }),
  setIsRecording: (isRecording) => set({ isRecording }),
  setCountInRemaining: (countInRemaining) => set({ countInRemaining }),
  setPlayheadBeat: (playheadBeat) => set({ playheadBeat: Math.max(0, playheadBeat) }),

  setRecordingLatencyMs: (ms) => {
    const clamped = clamp(Math.round(ms), -150, 400);
    try {
      window.localStorage.setItem(LATENCY_STORAGE_KEY, String(clamped));
    } catch {
      // ignore storage quota / privacy errors
    }
    set({ recordingLatencyMs: clamped });
  },

  setLowLatencyMonitor: (enabled) => {
    try {
      window.localStorage.setItem(LOW_LATENCY_MON_STORAGE_KEY, String(enabled));
    } catch {
      // ignore storage quota / privacy errors
    }
    set({ lowLatencyMonitor: enabled });
  },

  setModal: (modal, open) => {
    if (modal === 'addTrack') set({ showAddTrackModal: open });
    if (modal === 'mastering') set({ showMasteringModal: open });
    if (modal === 'projects') set({ showProjectsModal: open });
    if (modal === 'export') set({ showExportModal: open });
    if (modal === 'addFx') set({ showAddFxModal: open });
    if (modal === 'latency') set({ showLatencyModal: open });
    if (modal === 'shortcuts') set({ showShortcutsModal: open });
  },

  closeAllModals: () =>
    set({
      showAddTrackModal: false,
      showMasteringModal: false,
      showProjectsModal: false,
      showExportModal: false,
      showAddFxModal: false,
      showLatencyModal: false,
      showShortcutsModal: false,
    }),

  addToast: (message, kind = 'info') => {
    const id = uid('toast');
    set((s) => ({ toasts: [...s.toasts.slice(-3), { id, message, kind }] }));
    setTimeout(() => {
      get().removeToast(id);
    }, 3200);
  },

  removeToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),

  addTrack: (type, name) => {
    get().pushHistory();
    const { project } = get();
    const tr = createTrackFactory(
      type,
      name,
      project.tracks.length,
      project.key,
      project.scale,
      type === 'drums'
    );
    const newClips = [...project.clips];
    let selectedClipId = get().selectedClipId;
    if (type === 'drums') {
      const c: Clip = {
        id: uid('clip'),
        trackId: tr.id,
        name: 'Patrón A',
        type: 'drum',
        startBeat: 0,
        durationBeats: 16,
        offsetSec: 0,
        loopLengthBeats: 4,
        gainDb: 0,
        fadeInSec: 0,
        fadeOutSec: 0,
        drumPatternId: 'A',
      };
      newClips.push(c);
      selectedClipId = c.id;
    } else if (type === 'instrument') {
      const c: Clip = {
        id: uid('clip'),
        trackId: tr.id,
        name: 'Clip MIDI',
        type: 'midi',
        startBeat: 0,
        durationBeats: 8,
        offsetSec: 0,
        loopLengthBeats: 0,
        gainDb: 0,
        fadeInSec: 0,
        fadeOutSec: 0,
        notes: [],
      };
      newClips.push(c);
      selectedClipId = c.id;
    }

    const nextTab: DockTab =
      type === 'sampler'
        ? 'sampler'
        : type === 'drums' || type === 'instrument'
          ? 'instrument'
          : type === 'voice'
            ? 'fx'
            : 'fx';

    set({
      project: { ...project, tracks: [...project.tracks, tr], clips: newClips },
      selectedTrackId: tr.id,
      selectedClipId,
      activeDockTab: nextTab,
      dockCollapsed: false,
    });
    return tr;
  },

  duplicateTrack: (trackId) => {
    get().pushHistory();
    const { project } = get();
    const src = project.tracks.find((t) => t.id === trackId);
    if (!src) return;
    const copy: Track = JSON.parse(JSON.stringify(src));
    copy.id = uid('trk');
    copy.name = `${src.name} (Copia)`;
    copy.fxChain = copy.fxChain.map((f) => ({ ...f, id: uid('fx') }));

    const copiedClips: Clip[] = project.clips
      .filter((c) => c.trackId === trackId)
      .map((c) => {
        const clone: Clip = JSON.parse(JSON.stringify(c));
        clone.id = uid('clip');
        clone.trackId = copy.id;
        return clone;
      });

    set({
      project: {
        ...project,
        tracks: [...project.tracks, copy],
        clips: [...project.clips, ...copiedClips],
      },
      selectedTrackId: copy.id,
    });
  },

  deleteTrack: (trackId) => {
    const { project } = get();
    const idx = project.tracks.findIndex((t) => t.id === trackId);
    const target = idx >= 0 ? project.tracks[idx] : null;
    if (!target) return;
    get().pushHistory();
    set((s) => {
      const tracks = s.project.tracks.filter((t) => t.id !== trackId);
      const clips = s.project.clips.filter((c) => c.trackId !== trackId);
      const nextSelected =
        s.selectedTrackId === trackId
          ? tracks[Math.min(idx, tracks.length - 1)]?.id ?? null
          : s.selectedTrackId;
      return {
        project: { ...s.project, tracks, clips },
        selectedTrackId: nextSelected,
        selectedClipId: clips.some((c) => c.id === s.selectedClipId) ? s.selectedClipId : null,
      };
    });
    get().addToast(`Pista "${target.name}" eliminada (Ctrl+Z para deshacer)`, 'info');
  },

  updateTrack: (trackId, patch, recordHistory = false) => {
    if (recordHistory) get().pushHistory();
    set((s) => ({
      project: {
        ...s.project,
        tracks: s.project.tracks.map((t) => (t.id === trackId ? { ...t, ...patch } : t)),
      },
    }));
  },

  toggleMute: (trackId) =>
    set((s) => ({
      project: {
        ...s.project,
        tracks: s.project.tracks.map((t) =>
          t.id === trackId ? { ...t, muted: !t.muted } : t
        ),
      },
    })),

  toggleSolo: (trackId) =>
    set((s) => ({
      project: {
        ...s.project,
        tracks: s.project.tracks.map((t) =>
          t.id === trackId ? { ...t, solo: !t.solo } : t
        ),
      },
    })),

  toggleArm: (trackId) =>
    set((s) => ({
      project: {
        ...s.project,
        tracks: s.project.tracks.map((t) =>
          t.id === trackId ? { ...t, armed: !t.armed } : t
        ),
      },
    })),

  toggleMonitor: (trackId) =>
    set((s) => ({
      project: {
        ...s.project,
        tracks: s.project.tracks.map((t) =>
          t.id === trackId ? { ...t, monitor: !t.monitor } : t
        ),
      },
    })),

  addFxPlugin: (trackId, type) => {
    get().pushHistory();
    const inst = createFxInstance(type);
    set((s) => ({
      project: {
        ...s.project,
        tracks: s.project.tracks.map((t) =>
          t.id === trackId ? { ...t, fxChain: [...t.fxChain, inst], fxPresetName: 'Personalizado' } : t
        ),
      },
    }));
  },

  removeFxPlugin: (trackId, fxId) => {
    get().pushHistory();
    set((s) => ({
      project: {
        ...s.project,
        tracks: s.project.tracks.map((t) =>
          t.id === trackId
            ? { ...t, fxChain: t.fxChain.filter((f) => f.id !== fxId), fxPresetName: 'Personalizado' }
            : t
        ),
      },
    }));
  },

  toggleFxPlugin: (trackId, fxId) =>
    set((s) => ({
      project: {
        ...s.project,
        tracks: s.project.tracks.map((t) =>
          t.id === trackId
            ? {
                ...t,
                fxChain: t.fxChain.map((f) => (f.id === fxId ? { ...f, enabled: !f.enabled } : f)),
              }
            : t
        ),
      },
    })),

  updateFxParam: (trackId, fxId, key, value) =>
    set((s) => ({
      project: {
        ...s.project,
        tracks: s.project.tracks.map((t) =>
          t.id === trackId
            ? {
                ...t,
                fxChain: t.fxChain.map((f) =>
                  f.id === fxId ? { ...f, params: { ...f.params, [key]: value } } : f
                ),
              }
            : t
        ),
      },
    })),

  updateFxParamsBulk: (trackId, fxId, params) =>
    set((s) => ({
      project: {
        ...s.project,
        tracks: s.project.tracks.map((t) =>
          t.id === trackId
            ? {
                ...t,
                fxChain: t.fxChain.map((f) =>
                  f.id === fxId ? { ...f, params: { ...f.params, ...params } } : f
                ),
              }
            : t
        ),
      },
    })),

  reorderFxPlugins: (trackId, fromIndex, toIndex) => {
    if (fromIndex === toIndex) return;
    get().pushHistory();
    set((s) => ({
      project: {
        ...s.project,
        tracks: s.project.tracks.map((t) => {
          if (t.id !== trackId) return t;
          const next = [...t.fxChain];
          const [moved] = next.splice(fromIndex, 1);
          next.splice(toIndex, 0, moved);
          return { ...t, fxChain: next, fxPresetName: 'Personalizado' };
        }),
      },
    }));
  },

  applyFxPreset: (trackId, presetId) => {
    const preset = FX_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    get().pushHistory();
    const chain = preset.chain.map((item) => createFxInstance(item.type, item.params));
    set((s) => ({
      project: {
        ...s.project,
        tracks: s.project.tracks.map((t) =>
          t.id === trackId ? { ...t, fxChain: chain, fxPresetName: preset.name } : t
        ),
      },
    }));
    get().addToast(`Preset "${preset.name}" cargado`, 'success');
  },

  ensureVocalFreshOnTrack: (trackId) => {
    const { project } = get();
    const tr = project.tracks.find((t) => t.id === trackId);
    if (!tr) return null;
    const existing = tr.fxChain.find((f) => f.type === 'vocal-fresh-v3');
    if (existing) {
      if (!existing.enabled) {
        get().toggleFxPlugin(trackId, existing.id);
      }
      return existing;
    }
    get().pushHistory();
    const inst = createFxInstance('vocal-fresh-v3');
    set((s) => ({
      project: {
        ...s.project,
        tracks: s.project.tracks.map((t) =>
          t.id === trackId ? { ...t, fxChain: [inst, ...t.fxChain], fxPresetName: 'Vocal Fresh V3' } : t
        ),
      },
    }));
    return inst;
  },

  openVocalFreshForTrack: (trackId) => {
    set({ selectedTrackId: trackId, activeDockTab: 'vocal-fresh', dockCollapsed: false });
    get().ensureVocalFreshOnTrack(trackId);
  },

  updateAutoPitch: (trackId, patch) =>
    set((s) => ({
      project: {
        ...s.project,
        tracks: s.project.tracks.map((t) => {
          if (t.id !== trackId) return t;
          const merged = { ...t.autoPitch, ...patch };
          if (merged.syncProjectKey) {
            merged.key = s.project.key;
            merged.scale = s.project.scale;
          }
          return { ...t, autoPitch: merged };
        }),
      },
    })),

  toggleAutomationLane: (trackId) =>
    set((s) => ({
      project: {
        ...s.project,
        tracks: s.project.tracks.map((t) =>
          t.id === trackId
            ? { ...t, automation: { ...t.automation, visible: !t.automation.visible } }
            : t
        ),
      },
    })),

  setAutomationParam: (trackId, activeParam) =>
    set((s) => ({
      project: {
        ...s.project,
        tracks: s.project.tracks.map((t) =>
          t.id === trackId ? { ...t, automation: { ...t.automation, activeParam } } : t
        ),
      },
    })),

  upsertAutomationPoint: (trackId, param, point) =>
    set((s) => ({
      project: {
        ...s.project,
        tracks: s.project.tracks.map((t) => {
          if (t.id !== trackId) return t;
          const listKey = param === 'volume' ? 'volumePoints' : 'panPoints';
          const existing = t.automation[listKey];
          const idx = existing.findIndex((p) => p.id === point.id);
          const next =
            idx >= 0
              ? existing.map((p) => (p.id === point.id ? point : p))
              : [...existing, point];
          next.sort((a, b) => a.beat - b.beat);
          return { ...t, automation: { ...t.automation, [listKey]: next } };
        }),
      },
    })),

  deleteAutomationPoint: (trackId, param, pointId) =>
    set((s) => ({
      project: {
        ...s.project,
        tracks: s.project.tracks.map((t) => {
          if (t.id !== trackId) return t;
          const listKey = param === 'volume' ? 'volumePoints' : 'panPoints';
          return {
            ...t,
            automation: {
              ...t.automation,
              [listKey]: t.automation[listKey].filter((p) => p.id !== pointId),
            },
          };
        }),
      },
    })),

  addClip: (clip) => {
    get().pushHistory();
    set((s) => ({
      project: { ...s.project, clips: [...s.project.clips, clip] },
      selectedClipId: clip.id,
      selectedTrackId: clip.trackId,
    }));
  },

  addClipsWithOverwrite: (newClips) => {
    if (newClips.length === 0) return;
    get().pushHistory();
    const last = newClips[newClips.length - 1];
    set((s) => ({
      project: {
        ...s.project,
        clips: applyClipOverwrite(s.project.clips, newClips, s.project.bpm),
      },
      selectedClipId: last.id,
      selectedTrackId: last.trackId,
    }));
  },

  updateClip: (clipId, patch, recordHistory = false) => {
    if (recordHistory) get().pushHistory();
    set((s) => ({
      project: {
        ...s.project,
        clips: s.project.clips.map((c) => (c.id === clipId ? { ...c, ...patch } : c)),
      },
    }));
  },

  realignClipLatency: (clipId, targetLatencyMs) => {
    const { project } = get();
    const clip = project.clips.find((c) => c.id === clipId);
    if (!clip || clip.type !== 'audio' || !clip.audioBufferId) return;
    const prevMs = clip.appliedLatencyMs ?? 0;
    const deltaSec = (targetLatencyMs - prevMs) / 1000;
    if (Math.abs(deltaSec) < 0.0005) return;

    const buffer = audioBufferRegistry.get(clip.audioBufferId);
    const maxBufferDur = buffer ? buffer.duration : Number.POSITIVE_INFINITY;
    const currentOffset = clip.offsetSec;
    const rawNewOffset = currentOffset + deltaSec;

    let newOffsetSec: number;
    let newStartBeat = clip.startBeat;
    let newDurationBeats = clip.durationBeats;

    if (rawNewOffset >= 0) {
      newOffsetSec = Math.min(rawNewOffset, Math.max(0, maxBufferDur - 0.1));
      const appliedDeltaSec = newOffsetSec - currentOffset;
      const currentDurSec = (clip.durationBeats * 60) / project.bpm;
      const remainingSec = Math.min(
        Math.max(0.1, currentDurSec - appliedDeltaSec),
        Math.max(0.1, maxBufferDur - newOffsetSec)
      );
      newDurationBeats = Math.max(0.25, secondsToBeats(remainingSec, project.bpm));
    } else {
      const overshootSec = -rawNewOffset;
      newOffsetSec = 0;
      newStartBeat = Math.max(0, clip.startBeat + secondsToBeats(overshootSec, project.bpm));
      const currentDurSec = (clip.durationBeats * 60) / project.bpm;
      const grownSec = Math.min(maxBufferDur, currentDurSec + currentOffset);
      newDurationBeats = Math.max(0.25, secondsToBeats(grownSec, project.bpm));
    }

    get().pushHistory();
    set((s) => ({
      project: {
        ...s.project,
        clips: s.project.clips.map((c) =>
          c.id === clipId
            ? {
                ...c,
                offsetSec: newOffsetSec,
                startBeat: newStartBeat,
                durationBeats: newDurationBeats,
                appliedLatencyMs: Math.round(targetLatencyMs),
              }
            : c
        ),
      },
    }));
  },

  deleteClip: (clipId) => {
    get().pushHistory();
    set((s) => ({
      project: { ...s.project, clips: s.project.clips.filter((c) => c.id !== clipId) },
      selectedClipId: s.selectedClipId === clipId ? null : s.selectedClipId,
    }));
    get().addToast('Clip eliminado (Ctrl+Z para deshacer)', 'info');
  },

  duplicateClip: (clipId) => {
    const { project } = get();
    const src = project.clips.find((c) => c.id === clipId);
    if (!src) return;
    get().pushHistory();
    const copy: Clip = JSON.parse(JSON.stringify(src));
    copy.id = uid('clip');
    copy.startBeat = src.startBeat + src.durationBeats;
    if (copy.notes) {
      copy.notes = copy.notes.map((n) => ({ ...n, id: uid('n') }));
    }
    set({
      project: { ...project, clips: [...project.clips, copy] },
      selectedClipId: copy.id,
    });
  },

  sliceClipAtBeat: (clipId, beat) => {
    const { project } = get();
    const clip = project.clips.find((c) => c.id === clipId);
    if (!clip) return;
    const minSlice = 0.25;
    if (beat <= clip.startBeat + minSlice || beat >= clip.startBeat + clip.durationBeats - minSlice) {
      return;
    }
    get().pushHistory();
    const leftDur = beat - clip.startBeat;
    const rightDur = clip.durationBeats - leftDur;
    const secPerBeat = 60 / project.bpm;

    const left: Clip = {
      ...clip,
      durationBeats: leftDur,
      fadeOutSec: Math.min(clip.fadeOutSec, leftDur * secPerBeat * 0.4),
      notes: clip.notes
        ? clip.notes
            .filter((n) => n.startBeat < leftDur)
            .map((n) => ({
              ...n,
              durationBeats: Math.min(n.durationBeats, leftDur - n.startBeat),
            }))
        : undefined,
    };

    const right: Clip = {
      ...clip,
      id: uid('clip'),
      startBeat: beat,
      durationBeats: rightDur,
      offsetSec: clip.type === 'audio' ? clip.offsetSec + leftDur * secPerBeat : 0,
      fadeInSec: Math.min(clip.fadeInSec, rightDur * secPerBeat * 0.4),
      notes: clip.notes
        ? clip.notes
            .filter((n) => n.startBeat + n.durationBeats > leftDur)
            .map((n) => {
              const start = Math.max(0, n.startBeat - leftDur);
              const end = n.startBeat + n.durationBeats - leftDur;
              return { ...n, id: uid('n'), startBeat: start, durationBeats: Math.max(0.0625, end - start) };
            })
        : undefined,
    };

    set({
      project: {
        ...project,
        clips: [...project.clips.filter((c) => c.id !== clipId), left, right],
      },
      selectedClipId: right.id,
    });
    get().addToast('Clip dividido', 'info');
  },

  addMidiNote: (clipId, note) => {
    get().pushHistory();
    set((s) => ({
      project: {
        ...s.project,
        clips: s.project.clips.map((c) =>
          c.id === clipId ? { ...c, notes: [...(c.notes || []), note] } : c
        ),
      },
    }));
  },

  updateMidiNote: (clipId, noteId, patch, recordHistory = false) => {
    if (recordHistory) get().pushHistory();
    set((s) => ({
      project: {
        ...s.project,
        clips: s.project.clips.map((c) =>
          c.id === clipId
            ? {
                ...c,
                notes: (c.notes || []).map((n) => (n.id === noteId ? { ...n, ...patch } : n)),
              }
            : c
        ),
      },
    }));
  },

  deleteMidiNote: (clipId, noteId) => {
    get().pushHistory();
    set((s) => ({
      project: {
        ...s.project,
        clips: s.project.clips.map((c) =>
          c.id === clipId ? { ...c, notes: (c.notes || []).filter((n) => n.id !== noteId) } : c
        ),
      },
    }));
  },

  quantizeClipNotes: (clipId, division) => {
    get().pushHistory();
    set((s) => ({
      project: {
        ...s.project,
        clips: s.project.clips.map((c) =>
          c.id === clipId
            ? {
                ...c,
                notes: (c.notes || []).map((n) => ({
                  ...n,
                  startBeat: Math.max(0, snapBeat(n.startBeat, division, true)),
                })),
              }
            : c
        ),
      },
    }));
    get().addToast('Notas cuantizadas', 'success');
  },

  ensureMidiClipForTrack: (trackId) => {
    const { project } = get();
    const existing = project.clips.find((c) => c.trackId === trackId && c.type === 'midi');
    if (existing) {
      set({ selectedClipId: existing.id });
      return existing;
    }
    const created: Clip = {
      id: uid('clip'),
      trackId,
      name: 'Clip MIDI',
      type: 'midi',
      startBeat: 0,
      durationBeats: 8,
      offsetSec: 0,
      loopLengthBeats: 0,
      gainDb: 0,
      fadeInSec: 0,
      fadeOutSec: 0,
      notes: [],
    };
    set((s) => ({
      project: { ...s.project, clips: [...s.project.clips, created] },
      selectedClipId: created.id,
    }));
    return created;
  },

  setInstrumentPreset: (trackId, preset) => {
    const meta = INSTRUMENT_PRESETS.find((p) => p.id === preset);
    set((s) => ({
      project: {
        ...s.project,
        tracks: s.project.tracks.map((t) =>
          t.id === trackId
            ? {
                ...t,
                instrumentPreset: preset,
                synthParams: meta ? { ...meta.defaultParams } : t.synthParams,
              }
            : t
        ),
      },
    }));
  },

  updateSynthParams: (trackId, patch) =>
    set((s) => ({
      project: {
        ...s.project,
        tracks: s.project.tracks.map((t) =>
          t.id === trackId ? { ...t, synthParams: { ...t.synthParams, ...patch } } : t
        ),
      },
    })),

  setDrumKit: (trackId, kit) =>
    set((s) => ({
      project: {
        ...s.project,
        tracks: s.project.tracks.map((t) =>
          t.id === trackId ? { ...t, drumMachine: { ...t.drumMachine, kit } } : t
        ),
      },
    })),

  setDrumActivePattern: (trackId, activePattern) =>
    set((s) => ({
      project: {
        ...s.project,
        tracks: s.project.tracks.map((t) =>
          t.id === trackId ? { ...t, drumMachine: { ...t.drumMachine, activePattern } } : t
        ),
      },
    })),

  toggleDrumStep: (trackId, pat, soundId, stepIndex) =>
    set((s) => ({
      project: {
        ...s.project,
        tracks: s.project.tracks.map((t) => {
          if (t.id !== trackId) return t;
          const pattern = t.drumMachine.patterns[pat];
          const row = [...(pattern[soundId] || new Array(16).fill(false))];
          row[stepIndex] = !row[stepIndex];
          return {
            ...t,
            drumMachine: {
              ...t.drumMachine,
              patterns: {
                ...t.drumMachine.patterns,
                [pat]: { ...pattern, [soundId]: row },
              },
            },
          };
        }),
      },
    })),

  clearDrumPattern: (trackId, pat) => {
    get().pushHistory();
    set((s) => ({
      project: {
        ...s.project,
        tracks: s.project.tracks.map((t) => {
          if (t.id !== trackId) return t;
          const cleared: Record<string, boolean[]> = {};
          for (const sound of t.drumMachine.sounds) {
            cleared[sound.id] = new Array(16).fill(false);
          }
          return {
            ...t,
            drumMachine: {
              ...t.drumMachine,
              patterns: { ...t.drumMachine.patterns, [pat]: cleared },
            },
          };
        }),
      },
    }));
  },

  updateDrumSound: (trackId, soundId, patch) =>
    set((s) => ({
      project: {
        ...s.project,
        tracks: s.project.tracks.map((t) =>
          t.id === trackId
            ? {
                ...t,
                drumMachine: {
                  ...t.drumMachine,
                  sounds: t.drumMachine.sounds.map((sn) =>
                    sn.id === soundId ? { ...sn, ...patch } : sn
                  ),
                },
              }
            : t
        ),
      },
    })),

  insertDrumClipAtPlayhead: (trackId) => {
    const { project, playheadBeat, snapEnabled, gridDivision } = get();
    const tr = project.tracks.find((t) => t.id === trackId);
    if (!tr) return;
    const pat = tr.drumMachine.activePattern;
    const start = snapBeat(playheadBeat, gridDivision, snapEnabled);
    get().addClip({
      id: uid('clip'),
      trackId,
      name: `Patrón ${pat}`,
      type: 'drum',
      startBeat: start,
      durationBeats: 4,
      offsetSec: 0,
      loopLengthBeats: 4,
      gainDb: 0,
      fadeInSec: 0,
      fadeOutSec: 0,
      drumPatternId: pat,
    });
    get().addToast(`Patrón ${pat} insertado en compás ${Math.floor(start / 4) + 1}`, 'success');
  },

  updateSamplerPad: (trackId, padIndex, patch) =>
    set((s) => ({
      project: {
        ...s.project,
        tracks: s.project.tracks.map((t) =>
          t.id === trackId
            ? {
                ...t,
                samplerPads: t.samplerPads.map((p) =>
                  p.index === padIndex ? { ...p, ...patch } : p
                ),
              }
            : t
        ),
      },
    })),

  replaceAllSamplerPads: (trackId, pads) =>
    set((s) => ({
      project: {
        ...s.project,
        tracks: s.project.tracks.map((t) => (t.id === trackId ? { ...t, samplerPads: pads } : t)),
      },
    })),

  addLyricLine: (timeSec, text = '') =>
    set((s) => ({
      project: {
        ...s.project,
        lyrics: [...s.project.lyrics, { id: uid('lyr'), timeSec, text }],
      },
    })),

  updateLyricLine: (id, patch) =>
    set((s) => ({
      project: {
        ...s.project,
        lyrics: s.project.lyrics.map((l) => (l.id === id ? { ...l, ...patch } : l)),
      },
    })),

  deleteLyricLine: (id) =>
    set((s) => ({
      project: {
        ...s.project,
        lyrics: s.project.lyrics.filter((l) => l.id !== id),
      },
    })),
}));
