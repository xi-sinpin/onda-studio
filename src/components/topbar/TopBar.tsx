import React, { useEffect, useRef, useState } from 'react';
import {
  Circle,
  Download,
  Drum,
  FolderOpen,
  FolderTree,
  LayoutList,
  MonitorDown,
  Music,
  Pause,
  Play,
  Redo2,
  Repeat,
  Save,
  SkipBack,
  SlidersHorizontal,
  Sparkles,
  Square,
  Timer,
  Undo2,
  Volume2,
} from 'lucide-react';
import { useStudioStore } from '../../store/useStudioStore';
import { audioEngine } from '../../audio/AudioEngine';
import { saveProject } from '../../storage/projectDb';
import {
  NOTE_NAMES,
  SCALE_LABELS,
  beatsToSeconds,
  formatBarBeat,
  formatDb,
  formatTimecode,
} from '../../utils/music';
import type { NoteName, ScaleType } from '../../types/studio';
import { VuMeter } from '../common/VuMeter';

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

export const TopBar: React.FC = () => {
  const project = useStudioStore((s) => s.project);
  const isPlaying = useStudioStore((s) => s.isPlaying);
  const isRecording = useStudioStore((s) => s.isRecording);
  const transportMode = useStudioStore((s) => s.transportMode);
  const browserOpen = useStudioStore((s) => s.browserOpen);
  const activeDockTab = useStudioStore((s) => s.activeDockTab);
  const dockCollapsed = useStudioStore((s) => s.dockCollapsed);
  const dockMaximized = useStudioStore((s) => s.dockMaximized);
  const hintText = useStudioStore((s) => s.hintText);
  const recordingLatencyMs = useStudioStore((s) => s.recordingLatencyMs);
  const lastAutoSyncAt = useStudioStore((s) => s.lastAutoSyncAt);
  const canUndo = useStudioStore((s) => s.past.length > 0);
  const canRedo = useStudioStore((s) => s.future.length > 0);

  const undo = useStudioStore((s) => s.undo);
  const redo = useStudioStore((s) => s.redo);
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
  const setHintText = useStudioStore((s) => s.setHintText);
  const setModal = useStudioStore((s) => s.setModal);
  const addToast = useStudioStore((s) => s.addToast);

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
  const metroRef = useRef<HTMLDivElement | null>(null);
  const masterRef = useRef<HTMLDivElement | null>(null);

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
      if (metroRef.current && !metroRef.current.contains(e.target as Node)) {
        setShowMetroMenu(false);
      }
      if (masterRef.current && !masterRef.current.contains(e.target as Node)) {
        setShowMasterVol(false);
      }
    };
    window.addEventListener('mousedown', handler);
    return () => window.removeEventListener('mousedown', handler);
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

  return (
    <header className="daw-surface h-[52px] border-b border-[#12151a] px-2 flex items-center justify-between gap-1 shrink-0 z-30">
      {/* LEFT: Onda Icon + Dual-line Hint/Project LCD + Quick File/History */}
      <div className="flex items-center gap-1 min-w-0 shrink-0">
        <div
          className="w-7 h-7 rounded-md bg-gradient-to-b from-[#ff9638] to-[#dc5606] border border-[#592302] flex items-center justify-center shadow-[inset_0_1px_0_rgba(255,245,220,0.45),0_2px_8px_rgba(255,122,26,0.38)] shrink-0"
          title="Onda Studio v2.0"
        >
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none">
            <rect x="3" y="10" width="2.5" height="4" rx="1.2" fill="#140a02" />
            <rect x="7" y="6" width="2.5" height="12" rx="1.2" fill="#140a02" />
            <rect x="11" y="3.5" width="2.5" height="17" rx="1.2" fill="#140a02" />
            <rect x="15" y="7" width="2.5" height="10" rx="1.2" fill="#140a02" />
            <rect x="19" y="10" width="2.5" height="4" rx="1.2" fill="#140a02" />
          </svg>
        </div>

        {/* Dual-line Project & Hint LCD */}
        <div className="daw-lcd rounded px-2 py-0.5 h-[36px] w-[132px] 2xl:w-[196px] flex flex-col justify-center shrink-0 overflow-hidden">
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
              className="bg-transparent border-b border-[#ff7a1a] text-[10.5px] font-bold text-white outline-none leading-none"
            />
          ) : (
            <button
              onClick={() => setEditingName(true)}
              onMouseEnter={() => setHintText('Clic para renombrar el proyecto')}
              className="text-[10.5px] font-bold text-[#f2f5f9] truncate text-left leading-tight hover:text-[#ff9138]"
            >
              {project.name}
            </button>
          )}
          <span className="text-[8.5px] font-mono text-[#ffaa5c]/90 truncate leading-tight">
            {hintText}
          </span>
        </div>

        <div className="flex items-center gap-0.5 shrink-0">
          <button
            onClick={handleSave}
            disabled={saving}
            onMouseEnter={() => setHintText('Guardar proyecto local (Ctrl+S)')}
            className="p-1 rounded hover:bg-[#353d4b] text-[#b4becc] hover:text-white transition-colors"
            title="Guardar (Ctrl+S)"
          >
            <Save size={13} />
          </button>
          <button
            onClick={() => setModal('projects', true)}
            onMouseEnter={() => setHintText('Abrir proyectos guardados')}
            className="p-1 rounded hover:bg-[#353d4b] text-[#b4becc] hover:text-white transition-colors"
            title="Cargar proyecto"
          >
            <FolderOpen size={13} />
          </button>
          <button
            onClick={undo}
            disabled={!canUndo}
            onMouseEnter={() => setHintText('Deshacer (Ctrl+Z)')}
            className="p-1 rounded hover:bg-[#353d4b] text-[#b4becc] hover:text-white disabled:opacity-30"
            title="Deshacer (Ctrl+Z)"
          >
            <Undo2 size={13} />
          </button>
          <button
            onClick={redo}
            disabled={!canRedo}
            onMouseEnter={() => setHintText('Rehacer (Ctrl+Shift+Z)')}
            className="p-1 rounded hover:bg-[#353d4b] text-[#b4becc] hover:text-white disabled:opacity-30"
            title="Rehacer (Ctrl+Shift+Z)"
          >
            <Redo2 size={13} />
          </button>
        </div>
      </div>

      {/* CENTER: PAT/SONG + Transport + LCD + Oscilloscope + VU */}
      <div className="flex items-center gap-1 shrink-0">
        {/* Stacked PAT / SONG switch */}
        <div className="flex flex-col gap-[2px] bg-[#14171d] border border-[#0e1116] rounded p-[2px] shrink-0">
          <button
            onClick={() => setTransportMode('pattern')}
            onMouseEnter={() => setHintText('Modo PAT: reproduce en loop el Channel Rack (Shift+L)')}
            className={`px-1.5 h-[14px] rounded-[2px] text-[8px] font-extrabold tracking-wide leading-none transition-all ${
              transportMode === 'pattern'
                ? 'bg-[#ff7a1a] text-[#140a02] shadow-[0_0_6px_rgba(255,122,26,0.65)]'
                : 'text-[#7f8998] hover:text-white'
            }`}
          >
            PAT
          </button>
          <button
            onClick={() => setTransportMode('song')}
            onMouseEnter={() => setHintText('Modo SONG: reproduce toda la Playlist (Shift+L)')}
            className={`px-1.5 h-[14px] rounded-[2px] text-[8px] font-extrabold tracking-wide leading-none transition-all ${
              transportMode === 'song'
                ? 'bg-[#7ce838] text-[#101a08] shadow-[0_0_6px_rgba(124,232,56,0.6)]'
                : 'text-[#7f8998] hover:text-white'
            }`}
          >
            SONG
          </button>
        </div>

        {/* Transport buttons */}
        <div className="flex items-center gap-0.5 bg-[#151920] border border-[#0e1116] rounded-md px-1 py-1 shadow-[inset_0_1px_4px_rgba(0,0,0,0.6)]">
          <button
            onClick={() => audioEngine.seek(0)}
            title="Inicio"
            className="w-6 h-6 rounded flex items-center justify-center text-[#c7d0dd] hover:text-white hover:bg-[#2c3442]"
          >
            <SkipBack size={13} />
          </button>
          <button
            onClick={() => audioEngine.handleSpaceToggle()}
            title="Play / Pausa / Parar grabación (Espacio)"
            className={`w-7 h-6 rounded flex items-center justify-center transition-all ${
              isPlaying
                ? 'bg-[#ff7a1a] text-[#140a02] shadow-[0_0_8px_rgba(255,122,26,0.55)]'
                : 'text-[#eef2f7] hover:bg-[#2c3442]'
            }`}
          >
            {isPlaying ? <Pause size={14} fill="currentColor" /> : <Play size={14} fill="currentColor" />}
          </button>
          <button
            onClick={() => audioEngine.stop()}
            title="Detener (Enter / Home)"
            className="w-6 h-6 rounded flex items-center justify-center text-[#c7d0dd] hover:text-white hover:bg-[#2c3442]"
          >
            <Square size={11} fill="currentColor" />
          </button>
          <button
            onClick={() => audioEngine.toggleRecord()}
            title="Grabar (R) — sobrescribe la pista armada"
            className={`w-6 h-6 rounded-full flex items-center justify-center transition-all ${
              isRecording
                ? 'bg-[#ff3b30] text-white animate-rec-pulse'
                : 'text-[#ff3b30] hover:bg-[#ff3b30]/20'
            }`}
          >
            <Circle size={12} fill="currentColor" />
          </button>
          <button
            onClick={() => setLoop(!project.loopEnabled)}
            title="Loop (L)"
            className={`w-6 h-6 rounded flex items-center justify-center transition-colors ${
              project.loopEnabled
                ? 'bg-[#ff7a1a]/25 text-[#ff9138] border border-[#ff7a1a]/50'
                : 'text-[#8e99a8] hover:text-white hover:bg-[#2c3442]'
            }`}
          >
            <Repeat size={12} />
          </button>
        </div>

        {/* LCD Digital Readout */}
        <div className="daw-lcd flex items-center gap-1.5 rounded-md px-2 py-0.5 h-[36px]">
          <div className="flex flex-col items-end pr-1.5 border-r border-[#262d38]">
            <span
              ref={barRef}
              className="text-[11px] font-mono font-bold text-[#7ce838] leading-tight tabular-nums"
            >
              1.1.1
            </span>
            <span
              ref={timeRef}
              className="text-[9.5px] font-mono text-[#96a1b2] leading-tight tabular-nums"
            >
              00:00.0
            </span>
          </div>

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
                className="w-8 bg-transparent text-center text-[11.5px] font-mono font-bold text-[#ffaa5c] outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
              />
              <span className="text-[7.5px] font-semibold text-[#788394] leading-none">BPM</span>
            </div>
            <button
              onClick={handleTapTempo}
              title="Tap Tempo"
              className="px-1 py-0.5 rounded text-[8.5px] font-bold bg-[#222832] hover:bg-[#313947] text-[#cfd7e3] border border-[#343c4a]"
            >
              TAP
            </button>
          </div>

          <div
            key={`key-${flashKey}`}
            className={`hidden lg:flex flex-col items-center pr-1.5 border-r border-[#262d38] ${
              flashKey > 0 ? 'daw-lcd-flash' : ''
            }`}
          >
            <div className="flex items-center">
              <select
                value={project.key}
                onChange={(e) => setKeyScale(e.target.value as NoteName, project.scale)}
                aria-label="Tonalidad"
                className="bg-transparent text-[10.5px] font-mono font-bold text-white outline-none cursor-pointer"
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
                className="bg-transparent text-[9.5px] font-semibold text-[#c5cedb] outline-none cursor-pointer"
              >
                {(['minor', 'major', 'chromatic'] as ScaleType[]).map((sc) => (
                  <option key={sc} value={sc} className="bg-[#1b1f26]">
                    {SCALE_LABELS[sc]}
                  </option>
                ))}
              </select>
            </div>
            <span className="text-[7.5px] font-semibold text-[#788394] leading-none">ESCALA</span>
          </div>

          {/* Metronome */}
          <div className="relative" ref={metroRef}>
            <div className="flex items-center gap-0.5">
              <button
                onClick={() => setMetronome(!project.metronomeEnabled)}
                title="Metrónomo (K)"
                className={`px-1.5 py-1 rounded text-[9.5px] font-bold flex items-center gap-0.5 transition-colors ${
                  project.metronomeEnabled
                    ? 'bg-[#ff7a1a] text-[#140a02]'
                    : 'bg-[#222832] text-[#98a2b2] hover:text-white'
                }`}
              >
                <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                  <path d="M12 3L5 21h14L12 3z" />
                  <path d="M12 17l5-9" />
                </svg>
                {project.countInBars > 0 && (
                  <span className="text-[8.5px] font-mono">{project.countInBars}c</span>
                )}
              </button>
              <button
                onClick={() => setShowMetroMenu((v) => !v)}
                className="text-[8.5px] text-[#8d97a6] hover:text-white"
              >
                ▾
              </button>
            </div>
            {showMetroMenu && (
              <div className="absolute right-0 top-full mt-2 w-48 bg-[#232831] border border-[#3a4352] rounded-lg shadow-2xl p-3 z-50 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-white">Metrónomo</span>
                  <button
                    onClick={() => setMetronome(!project.metronomeEnabled)}
                    className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                      project.metronomeEnabled ? 'bg-[#ff7a1a] text-[#140a02]' : 'bg-[#313946] text-[#a6b0bf]'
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
                  onChange={(e) => setMetronome(project.metronomeEnabled, parseFloat(e.target.value))}
                  className="bl-slider bl-slider-accent w-full"
                />
                <div className="grid grid-cols-3 gap-1">
                  {([0, 1, 2] as const).map((bars) => (
                    <button
                      key={bars}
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

        {/* Live Mini Master Oscilloscope + VU */}
        <MasterOscilloscope />
        <div className="relative hidden md:flex items-center gap-0.5" ref={masterRef}>
          <VuMeter width={32} height={14} orientation="horizontal" />
          <button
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
      </div>

      {/* RIGHT: 5 Window Switchers (F5-F9) + Actions (Latencia, Master, App, Exportar) */}
      <div className="flex items-center gap-1 shrink-0">
        {/* 5 Window Switcher Buttons */}
        <div className="hidden lg:flex items-center gap-0.5 bg-[#151920] border border-[#0e1116] rounded-md p-0.5 mr-0.5">
          <button
            onClick={() => setDockMaximized(false)}
            onMouseEnter={() => setHintText('Playlist (F5)')}
            title="Playlist (F5)"
            className={`w-6 h-6 rounded flex items-center justify-center transition-colors ${
              !dockMaximized ? 'bg-[#353d4b] text-[#ff9138]' : 'text-[#8e99a8] hover:text-white'
            }`}
          >
            <LayoutList size={12.5} />
          </button>
          <button
            onClick={() => setActiveDockTab('channel-rack')}
            onMouseEnter={() => setHintText('Channel Rack / Step Sequencer (F6)')}
            title="Channel Rack (F6)"
            className={`w-6 h-6 rounded flex items-center justify-center transition-colors ${
              !dockCollapsed && activeDockTab === 'channel-rack'
                ? 'bg-[#ff7a1a] text-[#140a02]'
                : 'text-[#8e99a8] hover:text-white'
            }`}
          >
            <Drum size={12.5} />
          </button>
          <button
            onClick={() => setActiveDockTab('editor')}
            onMouseEnter={() => setHintText('Piano Roll / Editor (F7)')}
            title="Piano Roll (F7)"
            className={`w-6 h-6 rounded flex items-center justify-center transition-colors ${
              !dockCollapsed && activeDockTab === 'editor'
                ? 'bg-[#65cea0] text-[#0c2118]'
                : 'text-[#8e99a8] hover:text-white'
            }`}
          >
            <Music size={12.5} />
          </button>
          <button
            onClick={() => setActiveDockTab('mixer')}
            onMouseEnter={() => setHintText('Mezclador + Inspector FX (F9)')}
            title="Mezclador (F9)"
            className={`w-6 h-6 rounded flex items-center justify-center transition-colors ${
              !dockCollapsed && activeDockTab === 'mixer'
                ? 'bg-[#7ce838] text-[#101a08]'
                : 'text-[#8e99a8] hover:text-white'
            }`}
          >
            <SlidersHorizontal size={12.5} />
          </button>
          <button
            onClick={() => setBrowserOpen(!browserOpen)}
            onMouseEnter={() => setHintText('Explorador lateral Packs / Sintet. / FX (F8)')}
            title="Explorador lateral (F8)"
            className={`w-6 h-6 rounded flex items-center justify-center transition-colors ${
              browserOpen ? 'bg-[#353d4b] text-[#7ce838]' : 'text-[#8e99a8] hover:text-white'
            }`}
          >
            <FolderTree size={12.5} />
          </button>
        </div>

        <button
          onClick={() => setModal('latency', true)}
          title="Calibrar latencia del micrófono"
          className={`flex items-center gap-1 px-1.5 py-1.5 rounded text-[10.5px] font-semibold border transition-all ${
            recordingLatencyMs !== 0
              ? 'bg-[#06b6d4]/18 border-[#06b6d4]/60 text-[#67e8f9]'
              : 'daw-btn text-[#d8e0eb] hover:text-white'
          }`}
        >
          <Timer size={12} />
          <span className="hidden sm:inline font-mono text-[10px]">
            {recordingLatencyMs !== 0 ? `${recordingLatencyMs}ms` : 'Lat.'}
          </span>
        </button>

        <button
          onClick={() => setModal('mastering', true)}
          title="Masterizar mezcla"
          className={`flex items-center gap-1 px-1.5 py-1.5 rounded text-[10.5px] font-semibold border transition-all ${
            project.mastering.enabled
              ? 'bg-[#ff7a1a]/20 border-[#ff7a1a] text-[#ffba78]'
              : 'daw-btn text-[#eef2f7]'
          }`}
        >
          <Sparkles size={12} />
          <span className="hidden sm:inline">Master</span>
        </button>

        <button
          onClick={() => setModal('install', true)}
          onMouseEnter={() => setHintText('Descargar instalador Desktop (.exe / .deb / .AppImage / PWA)')}
          title="Descargar App de Escritorio con Instalador"
          className="flex items-center gap-1 px-1.5 py-1.5 rounded text-[10.5px] font-bold bg-[#7ce838]/15 hover:bg-[#7ce838]/28 border border-[#7ce838]/50 text-[#9df564] transition-all"
        >
          <MonitorDown size={12} />
          <span className="hidden sm:inline">App</span>
        </button>

        <button
          onClick={() => setModal('export', true)}
          className="daw-btn-primary flex items-center gap-1 px-2 py-1.5 rounded text-[11px] font-extrabold text-[#160a02]"
        >
          <Download size={12.5} />
          <span className="hidden sm:inline">Exportar</span>
        </button>
      </div>
    </header>
  );
};
