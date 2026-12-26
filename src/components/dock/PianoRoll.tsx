import React, { useEffect, useRef, useState } from 'react';
import { Trash2 } from 'lucide-react';
import type { Clip, GridDivision, Track } from '../../types/studio';
import { useStudioStore } from '../../store/useStudioStore';
import { audioEngine } from '../../audio/AudioEngine';
import {
  GRID_DIVISIONS,
  isMidiInScale,
  midiToNoteName,
  snapBeat,
  uid,
} from '../../utils/music';

const MIN_PITCH = 36; // C2
const MAX_PITCH = 84; // C6
const KEY_HEIGHT = 18;
const KEYBOARD_WIDTH = 54;

interface PianoRollProps {
  track: Track;
  clip: Clip;
}

export const PianoRoll: React.FC<PianoRollProps> = ({ track, clip }) => {
  const project = useStudioStore((s) => s.project);
  const gridDivision = useStudioStore((s) => s.gridDivision);
  const snapEnabled = useStudioStore((s) => s.snapEnabled);
  const setGridDivision = useStudioStore((s) => s.setGridDivision);
  const addMidiNote = useStudioStore((s) => s.addMidiNote);
  const updateMidiNote = useStudioStore((s) => s.updateMidiNote);
  const deleteMidiNote = useStudioStore((s) => s.deleteMidiNote);
  const quantizeClipNotes = useStudioStore((s) => s.quantizeClipNotes);
  const pushHistory = useStudioStore((s) => s.pushHistory);

  const [selectedNoteId, setSelectedNoteId] = useState<string | null>(null);
  const [beatWidth, setBeatWidth] = useState(56);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const playheadRef = useRef<HTMLDivElement | null>(null);

  const pitches: number[] = [];
  for (let p = MAX_PITCH; p >= MIN_PITCH; p--) pitches.push(p);

  const totalBeats = Math.max(8, Math.ceil(clip.durationBeats));
  const gridWidth = totalBeats * beatWidth;
  const gridHeight = pitches.length * KEY_HEIGHT;
  const notes = clip.notes || [];
  const selectedNote = notes.find((n) => n.id === selectedNoteId) || null;

  // Scroll to middle C (C4 = 60) on mount
  useEffect(() => {
    if (scrollRef.current) {
      const c4Idx = MAX_PITCH - 60;
      scrollRef.current.scrollTop = Math.max(0, c4Idx * KEY_HEIGHT - 80);
    }
  }, [clip.id]);

  // Live playhead inside clip
  useEffect(() => {
    const paint = (absBeat: number) => {
      if (!playheadRef.current) return;
      const localBeat = absBeat - clip.startBeat;
      if (localBeat >= 0 && localBeat <= totalBeats) {
        playheadRef.current.style.display = 'block';
        playheadRef.current.style.transform = `translateX(${localBeat * beatWidth}px)`;
      } else {
        playheadRef.current.style.display = 'none';
      }
    };
    paint(useStudioStore.getState().playheadBeat);
    return audioEngine.subscribePlayhead(paint);
  }, [clip.startBeat, totalBeats, beatWidth]);

  // Delete selected MIDI note before global Delete/Backspace removes clip or track
  useEffect(() => {
    if (!selectedNoteId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Delete' && e.key !== 'Backspace') return;
      const target = e.target;
      if (target instanceof HTMLElement) {
        if (target.isContentEditable || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT') return;
        if (target.tagName === 'INPUT') {
          const t = ((target as HTMLInputElement).type || 'text').toLowerCase();
          if (t !== 'range' && t !== 'checkbox' && t !== 'radio' && t !== 'button') return;
        }
      }
      e.preventDefault();
      e.stopPropagation();
      deleteMidiNote(clip.id, selectedNoteId);
      setSelectedNoteId(null);
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [selectedNoteId, clip.id, deleteMidiNote]);

  const isBlackKey = (midi: number) => [1, 3, 6, 8, 10].includes(midi % 12);

  const handleGridDoubleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const rowIdx = Math.floor(y / KEY_HEIGHT);
    const pitch = pitches[rowIdx];
    if (pitch === undefined) return;
    const startBeat = snapBeat(Math.max(0, x / beatWidth), gridDivision, snapEnabled);
    const dur = Math.max(0.25, gridDivision);
    const id = uid('n');
    addMidiNote(clip.id, {
      id,
      pitch,
      startBeat,
      durationBeats: dur,
      velocity: 0.78,
    });
    setSelectedNoteId(id);
    audioEngine.triggerLiveNoteOn(track.id, pitch, 0.78);
    setTimeout(() => audioEngine.triggerLiveNoteOff(track.id, pitch), 260);
  };

  const handleNoteDrag = (e: React.PointerEvent<HTMLDivElement>, noteId: string) => {
    e.stopPropagation();
    const note = notes.find((n) => n.id === noteId);
    if (!note) return;
    setSelectedNoteId(noteId);
    const startX = e.clientX;
    const startY = e.clientY;
    const initStart = note.startBeat;
    const initPitch = note.pitch;
    let moved = false;

    const onMove = (ev: PointerEvent) => {
      const dx = ev.clientX - startX;
      const dy = ev.clientY - startY;
      if ((Math.abs(dx) > 3 || Math.abs(dy) > 3) && !moved) {
        moved = true;
        pushHistory();
      }
      if (!moved) return;
      const nextStart = snapBeat(Math.max(0, initStart + dx / beatWidth), gridDivision, snapEnabled);
      const nextPitch = Math.max(
        MIN_PITCH,
        Math.min(MAX_PITCH, initPitch - Math.round(dy / KEY_HEIGHT))
      );
      updateMidiNote(clip.id, noteId, { startBeat: nextStart, pitch: nextPitch }, false);
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const handleNoteResize = (e: React.PointerEvent<HTMLDivElement>, noteId: string) => {
    e.stopPropagation();
    e.preventDefault();
    const note = notes.find((n) => n.id === noteId);
    if (!note) return;
    pushHistory();
    const startX = e.clientX;
    const initDur = note.durationBeats;
    const onMove = (ev: PointerEvent) => {
      const dBeats = (ev.clientX - startX) / beatWidth;
      const nextDur = Math.max(0.125, snapBeat(initDur + dBeats, gridDivision, snapEnabled));
      updateMidiNote(clip.id, noteId, { durationBeats: nextDur }, false);
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  return (
    <div className="h-full flex flex-col bg-[#141418]">
      {/* Toolbar */}
      <div className="px-3 py-1.5 bg-[#1A1A1F] border-b border-[#2A2A30] flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2">
          <span className="text-xs font-bold text-white truncate">
            Piano Roll — {clip.name}
          </span>
          <span className="text-[10px] text-[#8E8E9A] hidden md:inline">
            (Doble clic para dibujar · Clic derecho para borrar · Escala: {project.key} {project.scale})
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <select
            value={gridDivision}
            onChange={(e) => setGridDivision(parseFloat(e.target.value) as GridDivision)}
            className="bg-[#121214] border border-[#2F2F38] rounded px-1.5 py-0.5 text-[10.5px] font-mono text-white outline-none"
          >
            {GRID_DIVISIONS.map((g) => (
              <option key={g.value} value={g.value}>
                {g.label}
              </option>
            ))}
          </select>

          <button
            onClick={() => quantizeClipNotes(clip.id, gridDivision)}
            className="px-2.5 py-1 rounded bg-[#262630] hover:bg-[#3B82F6] text-[10.5px] font-semibold text-white transition-colors"
          >
            Cuantizar
          </button>

          <input
            type="range"
            min={28}
            max={110}
            value={beatWidth}
            onChange={(e) => setBeatWidth(parseInt(e.target.value, 10))}
            className="bl-slider w-14"
            title="Zoom horizontal del Piano Roll"
          />

          {selectedNote && (
            <div className="flex items-center gap-1.5 pl-2 border-l border-[#2E2E36]">
              <span className="text-[10px] text-[#9A9AA6]">Vel:</span>
              <input
                type="range"
                min={0.1}
                max={1}
                step={0.02}
                value={selectedNote.velocity}
                onChange={(e) =>
                  updateMidiNote(clip.id, selectedNote.id, {
                    velocity: parseFloat(e.target.value),
                  })
                }
                className="bl-slider bl-slider-accent w-14"
              />
              <span className="text-[10px] font-mono text-white w-7">
                {Math.round(selectedNote.velocity * 127)}
              </span>
              <button
                onClick={() => {
                  deleteMidiNote(clip.id, selectedNote.id);
                  setSelectedNoteId(null);
                }}
                title="Eliminar nota"
                className="p-1 rounded text-[#9A9AA6] hover:text-[#FF5A4A]"
              >
                <Trash2 size={12} />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Piano Grid */}
      <div ref={scrollRef} className="flex-1 overflow-auto flex relative">
        {/* Sticky vertical piano keys */}
        <div
          style={{ width: KEYBOARD_WIDTH, height: gridHeight }}
          className="sticky left-0 z-20 shrink-0 bg-[#18181D] border-r border-[#2E2E38]"
        >
          {pitches.map((p) => {
            const black = isBlackKey(p);
            const inScale = isMidiInScale(p, project.key, project.scale);
            const isC = p % 12 === 0;
            return (
              <button
                key={p}
                onMouseDown={() => audioEngine.triggerLiveNoteOn(track.id, p, 0.85)}
                onMouseUp={() => audioEngine.triggerLiveNoteOff(track.id, p)}
                onMouseLeave={() => audioEngine.triggerLiveNoteOff(track.id, p)}
                style={{ height: KEY_HEIGHT }}
                className={`w-full flex items-center justify-end pr-1.5 text-[9px] font-mono border-b border-[#26262E] transition-colors ${
                  black
                    ? 'bg-[#1D1D24] text-[#9A9AA6] hover:bg-[#2F2F3C]'
                    : 'bg-[#E8E8EE] text-[#18181D] hover:bg-white'
                } ${isC ? 'font-bold' : ''}`}
              >
                <span className="flex items-center gap-1">
                  {inScale && project.scale !== 'chromatic' && (
                    <span
                      className="w-1.5 h-1.5 rounded-full"
                      style={{ backgroundColor: track.color }}
                    />
                  )}
                  {isC || black ? midiToNoteName(p) : ''}
                </span>
              </button>
            );
          })}
        </div>

        {/* Grid + Notes */}
        <div
          style={{
            width: gridWidth,
            height: gridHeight,
            backgroundImage: `linear-gradient(to right, #32323D 1px, transparent 1px), linear-gradient(to right, #21212A 1px, transparent 1px)`,
            backgroundSize: `${beatWidth * 4}px 100%, ${beatWidth}px 100%`,
          }}
          onDoubleClick={handleGridDoubleClick}
          className="relative shrink-0"
        >
          {/* Row highlights for scale & black keys */}
          {pitches.map((p, idx) => {
            const black = isBlackKey(p);
            const inScale = isMidiInScale(p, project.key, project.scale);
            return (
              <div
                key={p}
                style={{ top: idx * KEY_HEIGHT, height: KEY_HEIGHT }}
                className={`absolute left-0 right-0 border-b border-[#23232C] pointer-events-none ${
                  black ? 'bg-black/22' : inScale ? 'bg-white/[0.03]' : ''
                }`}
              />
            );
          })}

          {/* MIDI Note bars */}
          {notes.map((n) => {
            const rowIdx = MAX_PITCH - n.pitch;
            if (rowIdx < 0 || rowIdx >= pitches.length) return null;
            const isSel = n.id === selectedNoteId;
            return (
              <div
                key={n.id}
                onPointerDown={(e) => handleNoteDrag(e, n.id)}
                onContextMenu={(e) => {
                  e.preventDefault();
                  deleteMidiNote(clip.id, n.id);
                }}
                style={{
                  left: n.startBeat * beatWidth,
                  top: rowIdx * KEY_HEIGHT + 1,
                  width: Math.max(10, n.durationBeats * beatWidth - 1),
                  height: KEY_HEIGHT - 2,
                  backgroundColor: track.color,
                  opacity: 0.45 + n.velocity * 0.55,
                }}
                className={`absolute rounded-[3px] cursor-grab active:cursor-grabbing flex items-center justify-between px-1 text-[8.5px] font-mono font-bold text-white select-none ${
                  isSel ? 'ring-1 ring-white z-10' : 'border border-black/30'
                }`}
              >
                <span className="truncate pointer-events-none">{midiToNoteName(n.pitch)}</span>
                <div
                  onPointerDown={(e) => handleNoteResize(e, n.id)}
                  className="w-2 h-full cursor-ew-resize hover:bg-white/40 rounded-r-[3px] -mr-1"
                />
              </div>
            );
          })}

          {/* Playhead line */}
          <div
            ref={playheadRef}
            className="hidden absolute top-0 bottom-0 left-0 w-[1.5px] bg-[#F12C18] pointer-events-none z-20"
          />
        </div>
      </div>
    </div>
  );
};
