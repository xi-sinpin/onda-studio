import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Copy,
  Keyboard,
  Magnet,
  MousePointer2,
  Plus,
  Scissors,
  Trash2,
  Upload,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useStudioStore } from '../../store/useStudioStore';
import { audioEngine } from '../../audio/AudioEngine';
import { audioBufferRegistry, decodeAudioFile } from '../../audio/AudioBufferRegistry';
import {
  GRID_DIVISIONS,
  getBeatsPerBar,
  secondsToBeats,
  snapBeat,
  uid,
} from '../../utils/music';
import type { GridDivision } from '../../types/studio';
import { TrackHeader } from '../tracks/TrackHeader';
import { AutomationLaneCanvas, AutomationLaneHeader } from './AutomationLane';
import { Ruler } from './Ruler';
import { ClipView } from './ClipView';

const HEADER_WIDTH = 280;

export const ArrangementView: React.FC = () => {
  const project = useStudioStore((s) => s.project);
  const selectedTrackId = useStudioStore((s) => s.selectedTrackId);
  const selectedClipId = useStudioStore((s) => s.selectedClipId);
  const snapEnabled = useStudioStore((s) => s.snapEnabled);
  const gridDivision = useStudioStore((s) => s.gridDivision);
  const zoomX = useStudioStore((s) => s.zoomX);
  const zoomY = useStudioStore((s) => s.zoomY);
  const toolMode = useStudioStore((s) => s.toolMode);
  const setSnapEnabled = useStudioStore((s) => s.setSnapEnabled);
  const setGridDivision = useStudioStore((s) => s.setGridDivision);
  const setZoomX = useStudioStore((s) => s.setZoomX);
  const setZoomY = useStudioStore((s) => s.setZoomY);
  const setToolMode = useStudioStore((s) => s.setToolMode);
  const setSelectedClip = useStudioStore((s) => s.setSelectedClip);
  const setSelectedTrack = useStudioStore((s) => s.setSelectedTrack);
  const setModal = useStudioStore((s) => s.setModal);
  const addClip = useStudioStore((s) => s.addClip);
  const addTrack = useStudioStore((s) => s.addTrack);
  const duplicateTrack = useStudioStore((s) => s.duplicateTrack);
  const deleteTrack = useStudioStore((s) => s.deleteTrack);
  const updateClip = useStudioStore((s) => s.updateClip);
  const duplicateClip = useStudioStore((s) => s.duplicateClip);
  const deleteClip = useStudioStore((s) => s.deleteClip);
  const sliceClipAtBeat = useStudioStore((s) => s.sliceClipAtBeat);
  const addToast = useStudioStore((s) => s.addToast);
  const isRecording = useStudioStore((s) => s.isRecording);

  const [dragOverTrackId, setDragOverTrackId] = useState<string | null>(null);
  const playheadRef = useRef<HTMLDivElement | null>(null);
  const recPreviewRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const headersScrollRef = useRef<HTMLDivElement | null>(null);
  const timelineScrollRef = useRef<HTMLDivElement | null>(null);

  const bpb = getBeatsPerBar(project.timeSignature);
  const trackHeight = Math.round(78 * zoomY);

  const totalBeats = useMemo(() => {
    let maxB = Math.max(48, project.loopEndBeat + 16);
    for (const c of project.clips) {
      maxB = Math.max(maxB, c.startBeat + c.durationBeats + 16);
    }
    return Math.ceil(maxB / bpb) * bpb;
  }, [project.clips, project.loopEndBeat, bpb]);

  const timelineWidth = Math.max(800, totalBeats * zoomX);
  const selectedClip = project.clips.find((c) => c.id === selectedClipId) || null;
  const selectedTrack = project.tracks.find((t) => t.id === selectedTrackId) || null;

  // Auto-scroll selected track header into view when navigating with Up/Down arrows
  useEffect(() => {
    if (!selectedTrackId || !headersScrollRef.current) return;
    const el = headersScrollRef.current.querySelector(
      `[data-track-header="${selectedTrackId}"]`
    );
    if (el instanceof HTMLElement) {
      el.scrollIntoView({ block: 'nearest' });
    }
  }, [selectedTrackId]);

  // 60fps direct transform playhead movement + live recording clip preview
  useEffect(() => {
    const move = (beat: number) => {
      if (playheadRef.current) {
        playheadRef.current.style.transform = `translateX(${beat * zoomX}px)`;
      }
      const rec = audioEngine.getRecordingState();
      if (rec.isRecording) {
        const leftPx = rec.startBeat * zoomX;
        const widthPx = Math.max(6, (beat - rec.startBeat) * zoomX);
        rec.trackIds.forEach((trId) => {
          const el = recPreviewRefs.current.get(trId);
          if (el) {
            el.style.left = `${leftPx}px`;
            el.style.width = `${widthPx}px`;
          }
        });
      }
    };
    move(useStudioStore.getState().playheadBeat);
    const unsubEngine = audioEngine.subscribePlayhead((beat) => move(beat));
    const unsubStore = useStudioStore.subscribe((state, prev) => {
      if (state.playheadBeat !== prev.playheadBeat) move(state.playheadBeat);
    });
    return () => {
      unsubEngine();
      unsubStore();
    };
  }, [zoomX]);

  // Keep left Track Headers scroll synced vertically with Timeline scroll
  const syncVerticalScroll = (source: 'headers' | 'timeline') => {
    const h = headersScrollRef.current;
    const t = timelineScrollRef.current;
    if (!h || !t) return;
    if (source === 'timeline') h.scrollTop = t.scrollTop;
    else t.scrollTop = h.scrollTop;
  };

  const handleFileDrop = async (e: React.DragEvent<HTMLDivElement>, targetTrackId?: string) => {
    e.preventDefault();
    e.stopPropagation();
    setDragOverTrackId(null);

    const files = Array.from(e.dataTransfer.files).filter((f) =>
      /\.(wav|mp3|ogg|flac|m4a|webm)$/i.test(f.name) || f.type.startsWith('audio/')
    );
    if (files.length === 0) return;

    const ctx = await audioEngine.init();
    const scrollEl = timelineScrollRef.current;
    let dropBeat = 0;
    if (scrollEl) {
      const rect = scrollEl.getBoundingClientRect();
      const relX = e.clientX - rect.left + scrollEl.scrollLeft;
      dropBeat = snapBeat(Math.max(0, relX / zoomX), gridDivision, snapEnabled);
    }

    for (const file of files) {
      try {
        const arrBuf = await file.arrayBuffer();
        const audioBuf = await decodeAudioFile(ctx, arrBuf);
        const bufId = uid('aud');
        audioBufferRegistry.set(bufId, audioBuf);

        let trackId = targetTrackId;
        if (!trackId) {
          const newTrack = addTrack('voice', file.name.replace(/\.[^.]+$/, ''), { autoArm: false });
          trackId = newTrack.id;
        }
        const durBeats = Math.max(0.5, secondsToBeats(audioBuf.duration, project.bpm));
        addClip({
          id: uid('clip'),
          trackId,
          name: file.name.replace(/\.[^.]+$/, ''),
          type: 'audio',
          startBeat: dropBeat,
          durationBeats: durBeats,
          offsetSec: 0,
          loopLengthBeats: 0,
          gainDb: 0,
          fadeInSec: 0,
          fadeOutSec: 0,
          audioBufferId: bufId,
        });
        addToast(`Audio "${file.name}" importado`, 'success');
      } catch (err) {
        console.error(err);
        addToast(`No se pudo decodificar "${file.name}"`, 'error');
      }
    }
  };

  // Manual file import button inside toolbar
  const handleManualImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    const ctx = await audioEngine.init();
    try {
      const arr = await file.arrayBuffer();
      const ab = await decodeAudioFile(ctx, arr);
      const bufId = uid('aud');
      audioBufferRegistry.set(bufId, ab);
      let trackId = selectedTrackId;
      const selTrack = project.tracks.find((t) => t.id === trackId);
      if (!selTrack || !['voice', 'guitar', 'bass'].includes(selTrack.type)) {
        trackId = addTrack('voice', file.name.replace(/\.[^.]+$/, ''), { autoArm: false }).id;
      }
      addClip({
        id: uid('clip'),
        trackId: trackId!,
        name: file.name.replace(/\.[^.]+$/, ''),
        type: 'audio',
        startBeat: snapBeat(useStudioStore.getState().playheadBeat, gridDivision, snapEnabled),
        durationBeats: Math.max(0.5, secondsToBeats(ab.duration, project.bpm)),
        offsetSec: 0,
        loopLengthBeats: 0,
        gainDb: 0,
        fadeInSec: 0,
        fadeOutSec: 0,
        audioBufferId: bufId,
      });
      addToast(`Audio "${file.name}" importado`, 'success');
    } catch {
      addToast('Formato de audio no compatible', 'error');
    }
  };

  const gridStyle: React.CSSProperties = useMemo(() => {
    const barPx = bpb * zoomX;
    const beatPx = zoomX;
    return {
      width: timelineWidth,
      backgroundImage: `linear-gradient(to right, #32323D 1px, transparent 1px), linear-gradient(to right, #1F1F26 1px, transparent 1px)`,
      backgroundSize: `${barPx}px 100%, ${beatPx}px 100%`,
    };
  }, [bpb, zoomX, timelineWidth]);

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-[#121214]">
      {/* Timeline Sub-Toolbar */}
      <div className="h-[34px] bg-[#16161A] border-b border-[#2A2A30] px-2.5 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-1.5">
          {/* Select / Slice */}
          <button
            onClick={() => setToolMode('select')}
            title="Herramienta Selección"
            className={`px-2 py-1 rounded text-[11px] flex items-center gap-1 font-medium transition-colors ${
              toolMode === 'select'
                ? 'bg-[#2C2C36] text-white border border-[#424250]'
                : 'text-[#9A9AA6] hover:text-white hover:bg-[#22222A]'
            }`}
          >
            <MousePointer2 size={12} /> Mover
          </button>
          <button
            onClick={() => {
              if (selectedClip) {
                sliceClipAtBeat(
                  selectedClip.id,
                  snapBeat(useStudioStore.getState().playheadBeat, gridDivision, snapEnabled)
                );
              }
              setToolMode(toolMode === 'slice' ? 'select' : 'slice');
            }}
            title="Cortar clip (S) — clic sobre un clip o corta en el playhead"
            className={`px-2 py-1 rounded text-[11px] flex items-center gap-1 font-medium transition-colors ${
              toolMode === 'slice'
                ? 'bg-[#F12C18] text-white'
                : 'text-[#9A9AA6] hover:text-white hover:bg-[#22222A]'
            }`}
          >
            <Scissors size={12} /> Cortar
          </button>

          <div className="h-4 w-px bg-[#2A2A30] mx-0.5" />

          {/* Snap + Grid */}
          <button
            onClick={() => setSnapEnabled(!snapEnabled)}
            title="Imán (Snap a la grilla)"
            className={`px-2 py-1 rounded text-[11px] flex items-center gap-1 font-medium transition-colors ${
              snapEnabled
                ? 'bg-[#3B82F6]/20 text-[#60A5FA] border border-[#3B82F6]/40'
                : 'text-[#9A9AA6] hover:text-white hover:bg-[#22222A]'
            }`}
          >
            <Magnet size={12} /> Snap
          </button>
          <select
            value={gridDivision}
            onChange={(e) => setGridDivision(parseFloat(e.target.value) as GridDivision)}
            className="bg-[#202026] border border-[#2E2E36] rounded px-1.5 py-0.5 text-[10.5px] font-mono text-[#E0E0E8] outline-none cursor-pointer"
            title="División de grilla"
          >
            {GRID_DIVISIONS.map((g) => (
              <option key={g.value} value={g.value}>
                {g.label}
              </option>
            ))}
          </select>

          <div className="h-4 w-px bg-[#2A2A30] mx-0.5" />

          {/* Clip / Track quick actions */}
          {selectedClip ? (
            <div className="hidden md:flex items-center gap-1.5">
              <span
                title="Clic en vacío o Esc para seleccionar solo la pista"
                className="px-1.5 py-0.5 rounded bg-[#23232C] border border-[#343440] text-[10px] font-medium text-[#E0E0E8] max-w-[115px] truncate"
              >
                {selectedClip.name}
              </span>
              <button
                onClick={() => duplicateClip(selectedClip.id)}
                title="Duplicar clip (Ctrl+D)"
                className="p-1 rounded text-[#B8B8C4] hover:text-white hover:bg-[#26262E]"
              >
                <Copy size={12} />
              </button>
              <button
                onClick={() => deleteClip(selectedClip.id)}
                title="Eliminar clip (Supr)"
                className="p-1 rounded text-[#B8B8C4] hover:text-[#FF5A4A] hover:bg-[#F12C18]/15"
              >
                <Trash2 size={12} />
              </button>
              <div className="flex items-center gap-1.5 pl-1">
                <span className="text-[10px] text-[#8E8E9A]">Ganancia:</span>
                <input
                  type="range"
                  min={-24}
                  max={12}
                  step={0.5}
                  value={selectedClip.gainDb}
                  onChange={(e) =>
                    updateClip(selectedClip.id, { gainDb: parseFloat(e.target.value) })
                  }
                  className="bl-slider w-16"
                />
                <span className="text-[10px] font-mono text-white w-9 tabular-nums">
                  {selectedClip.gainDb >= 0 ? '+' : ''}
                  {selectedClip.gainDb.toFixed(1)}dB
                </span>
              </div>
            </div>
          ) : (
            selectedTrack && (
              <div className="hidden md:flex items-center gap-1.5">
                <div className="flex items-center gap-1.5 px-2 py-0.5 rounded bg-[#22222B] border border-[#323240] text-[10.5px] font-semibold text-white max-w-[165px]">
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: selectedTrack.color }}
                  />
                  <span className="truncate">Pista: {selectedTrack.name}</span>
                </div>
                <button
                  onClick={() => {
                    duplicateTrack(selectedTrack.id);
                    addToast('Pista duplicada', 'info');
                  }}
                  title="Duplicar pista (Ctrl+D)"
                  className="p-1 rounded text-[#B8B8C4] hover:text-white hover:bg-[#26262E]"
                >
                  <Copy size={12} />
                </button>
                <button
                  onClick={() => deleteTrack(selectedTrack.id)}
                  title="Eliminar pista (Supr)"
                  className="flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold text-[#FF8A7E] hover:text-white hover:bg-[#F12C18]/80 border border-[#F12C18]/35 transition-colors"
                >
                  <Trash2 size={11} /> Eliminar
                </button>
                <span className="hidden xl:inline text-[9.5px] text-[#7A7A86] pl-0.5">
                  Supr: borrar · ↑↓: cambiar
                </span>
              </div>
            )
          )}
        </div>

        {/* Right: Shortcuts + Import audio + Zoom */}
        <div className="flex items-center gap-1.5">
          <button
            onClick={() => setModal('shortcuts', true)}
            title="Atajos de teclado (?)"
            className="flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium bg-[#222228] hover:bg-[#2C2C36] border border-[#2E2E36] text-[#D8D8E2] hover:text-white transition-colors"
          >
            <Keyboard size={12} />
            <span className="hidden lg:inline">Atajos</span>
          </button>

          <label className="cursor-pointer flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium bg-[#222228] hover:bg-[#2C2C36] border border-[#2E2E36] text-[#D8D8E2] transition-colors">
            <Upload size={11} />
            <span className="hidden sm:inline">Importar Audio</span>
            <input
              type="file"
              accept="audio/*,.wav,.mp3,.ogg,.flac,.m4a"
              onChange={handleManualImport}
              className="hidden"
            />
          </label>

          <div className="flex items-center gap-1 bg-[#121214] border border-[#2A2A30] rounded px-1.5 py-0.5">
            <button
              onClick={() => setZoomX(zoomX - 10)}
              title="Zoom horizontal -"
              className="text-[#9A9AA6] hover:text-white p-0.5"
            >
              <ZoomOut size={12} />
            </button>
            <input
              type="range"
              min={16}
              max={160}
              value={zoomX}
              onChange={(e) => setZoomX(parseFloat(e.target.value))}
              className="bl-slider w-16"
              title="Zoom horizontal"
            />
            <button
              onClick={() => setZoomX(zoomX + 10)}
              title="Zoom horizontal +"
              className="text-[#9A9AA6] hover:text-white p-0.5"
            >
              <ZoomIn size={12} />
            </button>
            <span className="text-[9.5px] font-mono text-[#7A7A86] pl-1 border-l border-[#2A2A30]">
              V
            </span>
            <input
              type="range"
              min={0.75}
              max={1.7}
              step={0.05}
              value={zoomY}
              onChange={(e) => setZoomY(parseFloat(e.target.value))}
              className="bl-slider w-12"
              title="Zoom vertical"
            />
          </div>
        </div>
      </div>

      {/* Main Split: Left Track Headers + Right Arrangement Timeline */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* LEFT COLUMN: Track Headers */}
        <div
          style={{ width: HEADER_WIDTH }}
          className="shrink-0 bg-[#1A1A1E] border-r border-[#2A2A30] flex flex-col min-h-0"
        >
          {/* Aligns with Ruler */}
          <div className="h-[34px] px-2.5 flex items-center bg-[#18181C] border-b border-[#2A2A30] shrink-0">
            <button
              onClick={() => setModal('addTrack', true)}
              className="w-full h-[24px] rounded bg-[#26262F] hover:bg-[#F12C18] border border-[#363642] hover:border-[#F12C18] text-[11px] font-semibold text-white flex items-center justify-center gap-1.5 transition-colors"
            >
              <Plus size={13} /> Añadir Pista
            </button>
          </div>

          {/* Track list synced scroll */}
          <div
            ref={headersScrollRef}
            onScroll={() => syncVerticalScroll('headers')}
            className="flex-1 overflow-y-auto overflow-x-hidden"
          >
            {project.tracks.map((track, idx) => (
              <React.Fragment key={track.id}>
                <TrackHeader
                  track={track}
                  height={trackHeight}
                  selected={track.id === selectedTrackId}
                  index={idx}
                />
                {track.automation.visible && <AutomationLaneHeader track={track} height={56} />}
              </React.Fragment>
            ))}

            <button
              onClick={() => setModal('addTrack', true)}
              className="w-full h-11 flex items-center justify-center gap-1.5 text-[11px] font-medium text-[#7A7A86] hover:text-white hover:bg-[#22222A] border-b border-[#24242A] transition-colors"
            >
              <Plus size={13} /> Nueva pista de audio o instrumento
            </button>
          </div>
        </div>

        {/* RIGHT COLUMN: Ruler + Lanes + Playhead */}
        <div
          ref={timelineScrollRef}
          onScroll={() => syncVerticalScroll('timeline')}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => handleFileDrop(e)}
          onClick={() => setSelectedClip(null)}
          className="flex-1 overflow-auto relative bg-[#121214]"
        >
          <div className="relative min-h-full" style={{ width: timelineWidth }}>
            {/* Sticky Ruler */}
            <div className="sticky top-0 z-20">
              <Ruler totalBeats={totalBeats} zoomX={zoomX} />
            </div>

            {/* Track lanes */}
            <div className="relative" style={gridStyle}>
              {project.tracks.map((track) => {
                const clips = project.clips.filter((c) => c.trackId === track.id);
                const isDragOver = dragOverTrackId === track.id;
                const isSelected = track.id === selectedTrackId;
                return (
                  <React.Fragment key={track.id}>
                    <div
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedTrack(track.id);
                        setSelectedClip(null);
                      }}
                      onDragOver={(e) => {
                        e.preventDefault();
                        setDragOverTrackId(track.id);
                      }}
                      onDragLeave={() => setDragOverTrackId(null)}
                      onDrop={(e) => handleFileDrop(e, track.id)}
                      style={{
                        height: trackHeight,
                        backgroundColor: !isDragOver && isSelected ? `${track.color}0E` : undefined,
                      }}
                      className={`relative border-b border-[#2A2A30] transition-colors ${
                        isDragOver ? 'bg-[#F12C18]/15' : ''
                      }`}
                    >
                      {clips.map((clip) => (
                        <ClipView
                          key={clip.id}
                          clip={clip}
                          track={track}
                          zoomX={zoomX}
                          trackHeight={trackHeight}
                          selected={clip.id === selectedClipId}
                        />
                      ))}
                      {isRecording && audioEngine.getRecordingState().trackIds.includes(track.id) && (
                        <div
                          ref={(el) => {
                            if (el) recPreviewRefs.current.set(track.id, el);
                            else recPreviewRefs.current.delete(track.id);
                          }}
                          style={{
                            left: audioEngine.getRecordingState().startBeat * zoomX,
                            width: 12,
                            top: 4,
                            height: Math.max(36, trackHeight - 8),
                          }}
                          className="absolute rounded-md border border-[#FF8577] bg-[#F12C18]/85 pointer-events-none z-20 overflow-hidden shadow-lg"
                        >
                          <div className="h-[18px] px-1.5 bg-[#C81E0E] text-[10px] font-bold text-white flex items-center gap-1">
                            <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
                            Grabando (reemplazando)...
                          </div>
                        </div>
                      )}
                      {isDragOver && (
                        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                          <span className="text-xs font-semibold text-[#FF6454] bg-[#121214]/90 px-3 py-1 rounded border border-[#F12C18]">
                            Soltá el archivo de audio en "{track.name}"
                          </span>
                        </div>
                      )}
                    </div>
                    {track.automation.visible && (
                      <AutomationLaneCanvas
                        track={track}
                        totalBeats={totalBeats}
                        zoomX={zoomX}
                        height={56}
                      />
                    )}
                  </React.Fragment>
                );
              })}

              {project.tracks.length === 0 ? (
                <div
                  style={{ width: 'calc(100vw - 280px)' }}
                  className="sticky left-0 min-h-[260px] flex flex-col items-center justify-center gap-3 px-6 py-10 text-center"
                >
                  <div className="space-y-1">
                    <h2 className="text-sm font-bold text-[#F4F4F6]">Proyecto vacío</h2>
                    <p className="text-xs text-[#8E8E9A] max-w-sm">
                      Añadí una pista nueva o arrastrá un archivo <span className="font-mono text-[#C4C4CE]">.wav</span> / <span className="font-mono text-[#C4C4CE]">.mp3</span> acá para empezar desde cero.
                    </p>
                  </div>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      setModal('addTrack', true);
                    }}
                    className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#F12C18] hover:bg-[#FF3E29] text-white text-xs font-bold shadow-sm transition-colors"
                  >
                    <Plus size={14} /> Añadir Pista
                  </button>
                  <div className="flex flex-wrap items-center justify-center gap-1.5 pt-1">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        addTrack('voice');
                      }}
                      className="px-2.5 py-1 rounded-md bg-[#1E1E26] hover:bg-[#2A2A35] border border-[#2F2F3B] text-[11px] font-medium text-[#D8D8E2] hover:text-white transition-colors"
                    >
                      + Voz / Audio
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        addTrack('instrument');
                      }}
                      className="px-2.5 py-1 rounded-md bg-[#1E1E26] hover:bg-[#2A2A35] border border-[#2F2F3B] text-[11px] font-medium text-[#D8D8E2] hover:text-white transition-colors"
                    >
                      + Instrumento
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        addTrack('drums');
                      }}
                      className="px-2.5 py-1 rounded-md bg-[#1E1E26] hover:bg-[#2A2A35] border border-[#2F2F3B] text-[11px] font-medium text-[#D8D8E2] hover:text-white transition-colors"
                    >
                      + Drum Machine
                    </button>
                  </div>
                </div>
              ) : (
                /* Empty drop zone below tracks */
                <div className="h-14 pt-3 pl-6 flex items-start text-xs text-[#5A5A66] pointer-events-none select-none">
                  Arrastrá archivos .wav o .mp3 directamente a una pista
                </div>
              )}
            </div>

            {/* Playhead (direct DOM transform at 60fps) */}
            <div
              ref={playheadRef}
              className="absolute top-0 bottom-0 left-0 w-[1.5px] bg-[#F12C18] pointer-events-none z-30 will-change-transform"
            >
              <div className="w-2.5 h-2.5 -ml-[4.25px] bg-[#F12C18] rotate-45 -mt-1 rounded-[1px]" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
