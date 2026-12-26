import React, { useEffect, useRef, useState } from 'react';
import {
  Circle,
  Download,
  FolderOpen,
  Pause,
  Play,
  Redo2,
  Repeat,
  Save,
  SkipBack,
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

const TIME_SIGS: [number, number][] = [
  [4, 4],
  [3, 4],
  [6, 8],
  [2, 4],
  [5, 4],
];

export const TopBar: React.FC = () => {
  const project = useStudioStore((s) => s.project);
  const isPlaying = useStudioStore((s) => s.isPlaying);
  const isRecording = useStudioStore((s) => s.isRecording);
  const recordingLatencyMs = useStudioStore((s) => s.recordingLatencyMs);
  const canUndo = useStudioStore((s) => s.past.length > 0);
  const canRedo = useStudioStore((s) => s.future.length > 0);
  const undo = useStudioStore((s) => s.undo);
  const redo = useStudioStore((s) => s.redo);
  const setProjectName = useStudioStore((s) => s.setProjectName);
  const setBpm = useStudioStore((s) => s.setBpm);
  const setTimeSignature = useStudioStore((s) => s.setTimeSignature);
  const setKeyScale = useStudioStore((s) => s.setKeyScale);
  const setLoop = useStudioStore((s) => s.setLoop);
  const setMetronome = useStudioStore((s) => s.setMetronome);
  const setCountInBars = useStudioStore((s) => s.setCountInBars);
  const setMasterVolume = useStudioStore((s) => s.setMasterVolume);
  const setModal = useStudioStore((s) => s.setModal);
  const addToast = useStudioStore((s) => s.addToast);

  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState(project.name);
  const [bpmDraft, setBpmDraft] = useState(String(project.bpm));
  const [showMetroMenu, setShowMetroMenu] = useState(false);
  const [showMasterVol, setShowMasterVol] = useState(false);
  const [saving, setSaving] = useState(false);

  const timeRef = useRef<HTMLSpanElement | null>(null);
  const barRef = useRef<HTMLSpanElement | null>(null);
  const tapTimesRef = useRef<number[]>([]);
  const metroRef = useRef<HTMLDivElement | null>(null);
  const masterRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setNameDraft(project.name);
  }, [project.name]);

  useEffect(() => {
    setBpmDraft(String(project.bpm));
  }, [project.bpm]);

  // Direct DOM 60fps timecode/bar readout updates (zero React re-renders)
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

  // Close popovers on outside click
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
    } catch (err) {
      console.error(err);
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
    <header className="h-[54px] bg-[#1A1A1E] border-b border-[#2A2A30] px-2 flex items-center justify-between gap-1 shrink-0 z-30">
      {/* LEFT: Brand, Project Name, Undo/Redo */}
      <div className="flex items-center gap-1.5 min-w-0 shrink-0">
        <div className="flex items-center gap-1.5 shrink-0">
          <div className="w-7 h-7 rounded-md bg-[#F12C18] flex items-center justify-center shadow-sm">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
              <rect x="3" y="10" width="2.4" height="4" rx="1.2" fill="white" />
              <rect x="7" y="6" width="2.4" height="12" rx="1.2" fill="white" />
              <rect x="11" y="3.5" width="2.4" height="17" rx="1.2" fill="white" />
              <rect x="15" y="7" width="2.4" height="10" rx="1.2" fill="white" />
              <rect x="19" y="10" width="2.4" height="4" rx="1.2" fill="white" />
            </svg>
          </div>
          <div className="hidden 2xl:flex flex-col leading-none">
            <span className="text-[11px] font-extrabold tracking-tight text-white">
              ONDA
            </span>
            <span className="text-[9px] font-semibold tracking-widest text-[#F12C18]">
              STUDIO
            </span>
          </div>
        </div>

        <div className="h-5 w-px bg-[#2A2A30] hidden sm:block" />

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
            className="bg-[#121214] border border-[#F12C18] rounded px-1.5 py-1 text-xs font-semibold text-white outline-none min-w-[100px] max-w-[136px]"
          />
        ) : (
          <button
            onClick={() => setEditingName(true)}
            title="Clic para renombrar el proyecto"
            className="text-xs font-semibold text-[#F4F4F6] hover:bg-[#26262D] px-1.5 py-1 rounded truncate min-w-[100px] max-w-[136px] shrink-0 text-left transition-colors"
          >
            {project.name}
          </button>
        )}

        <div className="flex items-center gap-0.5 shrink-0">
          <button
            onClick={undo}
            disabled={!canUndo}
            title="Deshacer (Ctrl+Z)"
            className="p-1.5 rounded hover:bg-[#26262D] text-[#B8B8C4] hover:text-white disabled:opacity-30 disabled:pointer-events-none transition-colors"
          >
            <Undo2 size={14} />
          </button>
          <button
            onClick={redo}
            disabled={!canRedo}
            title="Rehacer (Ctrl+Shift+Z)"
            className="p-1.5 rounded hover:bg-[#26262D] text-[#B8B8C4] hover:text-white disabled:opacity-30 disabled:pointer-events-none transition-colors"
          >
            <Redo2 size={14} />
          </button>
        </div>
      </div>

      {/* CENTER: Transport + LCD Digital Display */}
      <div className="flex items-center gap-1.5 shrink-0">
        {/* Transport buttons */}
        <div className="flex items-center gap-1 bg-[#141418] border border-[#2A2A30] rounded-lg px-1.5 py-1">
          <button
            onClick={() => audioEngine.seek(0)}
            title="Volver al inicio"
            className="w-7 h-7 rounded flex items-center justify-center text-[#C4C4CE] hover:text-white hover:bg-[#26262D] transition-colors"
          >
            <SkipBack size={14} />
          </button>
          <button
            onClick={() => audioEngine.handleSpaceToggle()}
            title="Reproducir / Pausar / Parar grabación (Espacio)"
            className={`w-8 h-7 rounded flex items-center justify-center transition-colors ${
              isPlaying
                ? 'bg-[#2E2E36] text-white'
                : 'text-white hover:bg-[#26262D]'
            }`}
          >
            {isPlaying ? <Pause size={15} fill="currentColor" /> : <Play size={15} fill="currentColor" />}
          </button>
          <button
            onClick={() => audioEngine.stop()}
            title="Detener y volver al inicio (Enter / Home)"
            className="w-7 h-7 rounded flex items-center justify-center text-[#C4C4CE] hover:text-white hover:bg-[#26262D] transition-colors"
          >
            <Square size={12} fill="currentColor" />
          </button>
          <button
            onClick={() => audioEngine.toggleRecord()}
            title="Grabar (R) — sobrescribe lo de abajo en la pista"
            className={`w-7 h-7 rounded-full flex items-center justify-center transition-all ${
              isRecording
                ? 'bg-[#F12C18] text-white animate-rec-pulse'
                : 'text-[#F12C18] hover:bg-[#F12C18]/15'
            }`}
          >
            <Circle size={13} fill="currentColor" />
          </button>
          <button
            onClick={() => setLoop(!project.loopEnabled)}
            title="Activar/Desactivar Loop (L)"
            className={`w-7 h-7 rounded flex items-center justify-center transition-colors ${
              project.loopEnabled
                ? 'bg-[#F12C18]/20 text-[#FF5747] border border-[#F12C18]/40'
                : 'text-[#9A9AA6] hover:text-white hover:bg-[#26262D]'
            }`}
          >
            <Repeat size={13} />
          </button>
        </div>

        {/* LCD Digital Display */}
        <div className="flex items-center gap-1.5 bg-[#121214] border border-[#2A2A30] rounded-lg px-2 py-1 h-[38px]">
          <div className="flex flex-col items-end pr-1.5 border-r border-[#2A2A30]">
            <span
              ref={barRef}
              className="text-[12px] font-mono font-bold text-[#F4F4F6] leading-tight tabular-nums"
            >
              1.1.1
            </span>
            <span
              ref={timeRef}
              className="text-[10px] font-mono text-[#9A9AA6] leading-tight tabular-nums"
            >
              00:00.0
            </span>
          </div>

          {/* BPM + Tap Tempo */}
          <div className="flex items-center gap-1 pr-1.5 border-r border-[#2A2A30]">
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
                className="w-9 bg-transparent text-center text-[12px] font-mono font-bold text-white outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
              />
              <span className="text-[8.5px] font-semibold text-[#7A7A86] tracking-wider leading-none">
                BPM
              </span>
            </div>
            <button
              onClick={handleTapTempo}
              title="Tap Tempo (hacé clic al ritmo)"
              className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-[#222228] hover:bg-[#303038] text-[#C4C4CE] hover:text-white border border-[#2E2E36] transition-colors"
            >
              TAP
            </button>
          </div>

          {/* Time Signature */}
          <div className="hidden md:flex flex-col items-center pr-1.5 border-r border-[#2A2A30]">
            <select
              value={`${project.timeSignature[0]}/${project.timeSignature[1]}`}
              onChange={(e) => {
                const [num, den] = e.target.value.split('/').map(Number);
                setTimeSignature([num, den]);
              }}
              aria-label="Compás"
              className="bg-transparent text-[11px] font-mono font-bold text-white outline-none cursor-pointer"
            >
              {TIME_SIGS.map(([n, d]) => (
                <option key={`${n}/${d}`} value={`${n}/${d}`} className="bg-[#1A1A1E]">
                  {n}/{d}
                </option>
              ))}
            </select>
            <span className="text-[8.5px] font-semibold text-[#7A7A86] tracking-wider leading-none">
              COMPÁS
            </span>
          </div>

          {/* Key & Scale */}
          <div className="hidden lg:flex items-center gap-1 pr-1.5 border-r border-[#2A2A30]">
            <div className="flex flex-col items-center">
              <div className="flex items-center gap-0.5">
                <select
                  value={project.key}
                  onChange={(e) => setKeyScale(e.target.value as NoteName, project.scale)}
                  aria-label="Tonalidad"
                  className="bg-transparent text-[11px] font-mono font-bold text-white outline-none cursor-pointer"
                >
                  {NOTE_NAMES.map((n) => (
                    <option key={n} value={n} className="bg-[#1A1A1E]">
                      {n}
                    </option>
                  ))}
                </select>
                <select
                  value={project.scale}
                  onChange={(e) => setKeyScale(project.key, e.target.value as ScaleType)}
                  aria-label="Escala"
                  className="bg-transparent text-[10px] font-semibold text-[#D4D4DE] outline-none cursor-pointer"
                >
                  {(['minor', 'major', 'chromatic'] as ScaleType[]).map((sc) => (
                    <option key={sc} value={sc} className="bg-[#1A1A1E]">
                      {SCALE_LABELS[sc]}
                    </option>
                  ))}
                </select>
              </div>
              <span className="text-[8.5px] font-semibold text-[#7A7A86] tracking-wider leading-none">
                TONALIDAD
              </span>
            </div>
          </div>

          {/* Metronome & Count-in */}
          <div className="relative" ref={metroRef}>
            <div className="flex items-center gap-0.5">
              <button
                onClick={() => setMetronome(!project.metronomeEnabled)}
                title="Activar/Desactivar Metrónomo (K)"
                className={`px-2 py-1 rounded text-[10px] font-bold flex items-center gap-1 transition-colors ${
                  project.metronomeEnabled
                    ? 'bg-[#F12C18] text-white'
                    : 'bg-[#222228] text-[#9A9AA6] hover:text-white'
                }`}
              >
                <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3">
                  <path d="M12 3L5 21h14L12 3z" />
                  <path d="M12 17l5-9" />
                </svg>
                {project.countInBars > 0 && (
                  <span className="text-[9px] font-mono">{project.countInBars}c</span>
                )}
              </button>
              <button
                onClick={() => setShowMetroMenu((v) => !v)}
                title="Ajustes de metrónomo y cuenta regresiva"
                className="px-1 py-1 text-[9px] text-[#9A9AA6] hover:text-white"
              >
                ▾
              </button>
            </div>
            {showMetroMenu && (
              <div className="absolute right-0 top-full mt-2 w-52 bg-[#1F1F25] border border-[#32323B] rounded-lg shadow-2xl p-3 z-50 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-white">Metrónomo</span>
                  <button
                    onClick={() => setMetronome(!project.metronomeEnabled)}
                    className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                      project.metronomeEnabled ? 'bg-[#F12C18] text-white' : 'bg-[#2C2C35] text-[#9A9AA6]'
                    }`}
                  >
                    {project.metronomeEnabled ? 'ON' : 'OFF'}
                  </button>
                </div>
                <div className="space-y-1">
                  <div className="flex justify-between text-[10px] text-[#9A9AA6]">
                    <span>Volumen</span>
                    <span className="font-mono text-white">
                      {Math.round(project.metronomeVolume * 100)}%
                    </span>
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
                </div>
                <div className="space-y-1">
                  <span className="text-[10px] text-[#9A9AA6]">Cuenta regresiva (Count-in)</span>
                  <div className="grid grid-cols-3 gap-1">
                    {([0, 1, 2] as const).map((bars) => (
                      <button
                        key={bars}
                        onClick={() => setCountInBars(bars)}
                        className={`py-1 rounded text-[10px] font-semibold transition-colors ${
                          project.countInBars === bars
                            ? 'bg-[#F12C18] text-white'
                            : 'bg-[#2A2A32] text-[#B8B8C4] hover:text-white'
                        }`}
                      >
                        {bars === 0 ? 'Off' : `${bars} comp.`}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* RIGHT: Master VU + Latency + Mastering + Save/Load/Export */}
      <div className="flex items-center gap-1 shrink-0">
        <div className="relative hidden md:flex items-center gap-1 pr-0.5" ref={masterRef}>
          <VuMeter width={36} height={14} orientation="horizontal" />
          <button
            onClick={() => setShowMasterVol((v) => !v)}
            title={`Volumen Master: ${formatDb(project.masterVolume)}`}
            className="p-1.5 rounded hover:bg-[#26262D] text-[#C4C4CE] hover:text-white"
          >
            <Volume2 size={14} />
          </button>
          {showMasterVol && (
            <div className="absolute right-0 top-full mt-2 w-48 bg-[#1F1F25] border border-[#32323B] rounded-lg shadow-2xl p-3 z-50 space-y-2">
              <div className="flex justify-between text-[11px]">
                <span className="font-semibold text-white">Master Volume</span>
                <span className="font-mono text-[#F4F4F6]">{formatDb(project.masterVolume)}</span>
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
          onClick={() => setModal('latency', true)}
          title="Calibrar latencia del micrófono y monitoreo directo"
          className={`flex items-center gap-1 px-2 py-1.5 rounded-md text-xs font-semibold transition-all border ${
            recordingLatencyMs !== 0
              ? 'bg-[#06B6D4]/18 border-[#06B6D4]/70 text-[#67E8F9]'
              : 'bg-[#222228] border-[#32323B] text-[#D8D8E2] hover:bg-[#2B2B34] hover:text-white'
          }`}
        >
          <Timer size={13} />
          <span className="hidden sm:inline font-mono text-[11px]">
            {recordingLatencyMs !== 0 ? `${recordingLatencyMs}ms` : 'Latencia'}
          </span>
          {recordingLatencyMs !== 0 && (
            <span className="w-1.5 h-1.5 rounded-full bg-[#22D3EE]" />
          )}
        </button>

        <button
          onClick={() => setModal('mastering', true)}
          className={`flex items-center gap-1 px-2 py-1.5 rounded-md text-xs font-semibold transition-all border ${
            project.mastering.enabled
              ? 'bg-[#F12C18]/18 border-[#F12C18] text-[#FF6454]'
              : 'bg-[#222228] border-[#32323B] text-[#F4F4F6] hover:bg-[#2B2B34]'
          }`}
        >
          <Sparkles size={13} />
          <span className="hidden 2xl:inline">Masterizar</span>
          <span className="hidden sm:inline 2xl:hidden">Master</span>
          {project.mastering.enabled && (
            <span className="w-1.5 h-1.5 rounded-full bg-[#F12C18]" />
          )}
        </button>

        <button
          onClick={handleSave}
          disabled={saving}
          title="Guardar proyecto en IndexedDB (Ctrl+S)"
          className="flex items-center gap-1 px-2 py-1.5 rounded-md text-xs font-medium bg-[#222228] hover:bg-[#2B2B34] border border-[#2E2E36] text-[#D8D8E2] transition-colors"
        >
          <Save size={13} />
          <span className="hidden 2xl:inline">{saving ? '...' : 'Guardar'}</span>
        </button>

        <button
          onClick={() => setModal('projects', true)}
          title="Cargar proyecto guardado"
          className="flex items-center gap-1 px-2 py-1.5 rounded-md text-xs font-medium bg-[#222228] hover:bg-[#2B2B34] border border-[#2E2E36] text-[#D8D8E2] transition-colors"
        >
          <FolderOpen size={13} />
          <span className="hidden 2xl:inline">Cargar</span>
        </button>

        <button
          onClick={() => setModal('export', true)}
          className="flex items-center gap-1 px-2 py-1.5 rounded-md text-xs font-bold bg-[#F12C18] hover:bg-[#FF3E29] text-white transition-colors shadow-sm"
        >
          <Download size={13} />
          <span className="hidden sm:inline">Exportar</span>
        </button>
      </div>
    </header>
  );
};
