import React, { useEffect, useRef, useState } from 'react';
import { BarChart3, Eraser, Paintbrush, Pencil, Trash2 } from 'lucide-react';
import type { Clip, GridDivision, MidiNote, Track } from '../../types/studio';
import { useStudioStore } from '../../store/useStudioStore';
import { audioEngine } from '../../audio/AudioEngine';
import {
  GRID_DIVISIONS,
  clamp,
  isMidiInScale,
  midiToNoteName,
  snapBeat,
  snapMidiToScale,
  uid,
} from '../../utils/music';

const MIN_PITCH = 36; // C2
const MAX_PITCH = 84; // C6
const KEY_HEIGHT = 17;
const KEYBOARD_WIDTH = 54;

const CHORD_STAMPS: { id: string; label: string; intervals: number[] }[] = [
  { id: 'single', label: 'Nota Simple', intervals: [0] },
  { id: 'minor', label: 'Acorde Menor', intervals: [0, 3, 7] },
  { id: 'major', label: 'Acorde Mayor', intervals: [0, 4, 7] },
  { id: 'm7', label: 'Menor 7', intervals: [0, 3, 7, 10] },
  { id: 'trap', label: 'Trap Oscuro', intervals: [0, 1, 7] },
  { id: 'fifth', label: 'Quinta (Power)', intervals: [0, 7, 12] },
];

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
  const setClipNotesBulk = useStudioStore((s) => s.setClipNotesBulk);
  const quantizeClipNotes = useStudioStore((s) => s.quantizeClipNotes);
  const pushHistory = useStudioStore((s) => s.pushHistory);
  const setHintText = useStudioStore((s) => s.setHintText);

  const [selectedNoteId, setSelectedNoteId] = useState<string | null>(null);
  const [beatWidth, setBeatWidth] = useState(56);
  const [tool, setTool] = useState<'draw' | 'brush' | 'erase'>('draw');
  const [chordId, setChordId] = useState('single');
  const [scaleSnap, setScaleSnap] = useState(false);
  const [showVelLane, setShowVelLane] = useState(true);

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const gridRef = useRef<HTMLDivElement | null>(null);
  const playheadRef = useRef<HTMLDivElement | null>(null);
  const lastDurationRef = useRef<number>(Math.max(0.25, gridDivision));
  const erasingRef = useRef(false);

  const pitches: number[] = [];
  for (let p = MAX_PITCH; p >= MIN_PITCH; p--) pitches.push(p);

  const totalBeats = Math.max(8, Math.ceil(clip.durationBeats));
  const gridWidth = totalBeats * beatWidth;
  const gridHeight = pitches.length * KEY_HEIGHT;
  const notes = clip.notes || [];
  const selectedNote = notes.find((n) => n.id === selectedNoteId) || null;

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
        playheadRef.current.style.transform = `translate3d(${localBeat * beatWidth}px, 0, 0)`;
      } else {
        playheadRef.current.style.display = 'none';
      }
    };
    paint(useStudioStore.getState().playheadBeat);
    return audioEngine.subscribePlayhead(paint);
  }, [clip.startBeat, totalBeats, beatWidth]);

  // Ctrl + Wheel horizontal zoom
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      setBeatWidth((w) => clamp(w + (e.deltaY < 0 ? 10 : -10), 26, 140));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);

  // Delete selected MIDI note before global Delete/Backspace removes clip/track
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

  useEffect(() => {
    const onUp = () => {
      erasingRef.current = false;
    };
    window.addEventListener('pointerup', onUp);
    return () => window.removeEventListener('pointerup', onUp);
  }, []);

  const isBlackKey = (midi: number) => [1, 3, 6, 8, 10].includes(midi % 12);

  const pitchFromClientY = (clientY: number) => {
    if (!gridRef.current) return 60;
    const rect = gridRef.current.getBoundingClientRect();
    const rowIdx = clamp(Math.floor((clientY - rect.top) / KEY_HEIGHT), 0, pitches.length - 1);
    const raw = pitches[rowIdx] ?? 60;
    return scaleSnap ? snapMidiToScale(raw, project.key, project.scale) : raw;
  };

  const stampChordOrNote = (pitch: number, startBeat: number, dur: number, recordHist: boolean) => {
    const stamp = CHORD_STAMPS.find((c) => c.id === chordId) || CHORD_STAMPS[0];
    if (stamp.intervals.length === 1) {
      const id = uid('n');
      if (recordHist) {
        addMidiNote(clip.id, {
          id,
          pitch,
          startBeat,
          durationBeats: dur,
          velocity: 0.8,
        });
      } else {
        const curNotes = useStudioStore.getState().project.clips.find((c) => c.id === clip.id)?.notes || [];
        setClipNotesBulk(
          clip.id,
          [...curNotes, { id, pitch, startBeat, durationBeats: dur, velocity: 0.8 }],
          false
        );
      }
      setSelectedNoteId(id);
      audioEngine.triggerLiveNoteOn(track.id, pitch, 0.8);
      setTimeout(() => audioEngine.triggerLiveNoteOff(track.id, pitch), 220);
      return;
    }

    const curNotes = useStudioStore.getState().project.clips.find((c) => c.id === clip.id)?.notes || [];
    const added: MidiNote[] = [];
    for (const iv of stamp.intervals) {
      const p = clamp(pitch + iv, MIN_PITCH, MAX_PITCH);
      added.push({
        id: uid('n'),
        pitch: p,
        startBeat,
        durationBeats: dur,
        velocity: 0.78,
      });
      audioEngine.triggerLiveNoteOn(track.id, p, 0.7);
      setTimeout(() => audioEngine.triggerLiveNoteOff(track.id, p), 320);
    }
    setClipNotesBulk(clip.id, [...curNotes, ...added], recordHist);
    if (added[0]) setSelectedNoteId(added[0].id);
  };

  const handleGridPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button === 2) {
      erasingRef.current = true;
      return;
    }
    if (tool === 'erase') return;
    if (e.button !== 0 || !gridRef.current) return;
    const rect = gridRef.current.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const startBeat = snapBeat(Math.max(0, x / beatWidth), gridDivision, snapEnabled);
    const pitch = pitchFromClientY(e.clientY);
    const dur = tool === 'brush' ? Math.max(0.0625, gridDivision) : Math.max(0.0625, lastDurationRef.current);

    if (tool === 'draw') {
      stampChordOrNote(pitch, startBeat, dur, true);
      return;
    }

    // Brush mode: drag horizontally to paint consecutive notes / hi-hat rolls!
    pushHistory();
    let lastSlot = `${pitch}:${startBeat}`;
    stampChordOrNote(pitch, startBeat, dur, false);

    const onMove = (ev: PointerEvent) => {
      if (!gridRef.current) return;
      const r2 = gridRef.current.getBoundingClientRect();
      const b = snapBeat(Math.max(0, (ev.clientX - r2.left) / beatWidth), gridDivision, snapEnabled);
      const p = pitchFromClientY(ev.clientY);
      const slot = `${p}:${b}`;
      if (slot === lastSlot) return;
      lastSlot = slot;
      const curNotes = useStudioStore.getState().project.clips.find((c) => c.id === clip.id)?.notes || [];
      const exists = curNotes.some((n) => n.pitch === p && Math.abs(n.startBeat - b) < 0.005);
      if (!exists) {
        stampChordOrNote(p, b, Math.max(0.0625, gridDivision), false);
      }
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const handleNoteDrag = (e: React.PointerEvent<HTMLDivElement>, noteId: string) => {
    if (e.button === 2 || tool === 'erase') {
      e.stopPropagation();
      erasingRef.current = true;
      deleteMidiNote(clip.id, noteId);
      if (selectedNoteId === noteId) setSelectedNoteId(null);
      return;
    }
    e.stopPropagation();
    const note = notes.find((n) => n.id === noteId);
    if (!note) return;
    setSelectedNoteId(noteId);
    lastDurationRef.current = note.durationBeats;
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
      const rawPitch = clamp(initPitch - Math.round(dy / KEY_HEIGHT), MIN_PITCH, MAX_PITCH);
      const nextPitch = scaleSnap ? snapMidiToScale(rawPitch, project.key, project.scale) : rawPitch;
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
      const nextDur = Math.max(0.0625, snapBeat(initDur + dBeats, gridDivision, snapEnabled));
      lastDurationRef.current = nextDur;
      updateMidiNote(clip.id, noteId, { durationBeats: nextDur }, false);
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const handleVelocityStemDrag = (e: React.PointerEvent<HTMLDivElement>, note: MidiNote) => {
    e.stopPropagation();
    e.preventDefault();
    pushHistory();
    const laneEl = e.currentTarget.parentElement;
    if (!laneEl) return;
    const updateFromY = (clientY: number) => {
      const rect = laneEl.getBoundingClientRect();
      const vel = clamp(1 - (clientY - rect.top) / rect.height, 0.08, 1);
      updateMidiNote(clip.id, note.id, { velocity: vel }, false);
    };
    updateFromY(e.clientY);
    const onMove = (ev: PointerEvent) => updateFromY(ev.clientY);
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  return (
    <div
      className="h-full flex flex-col bg-[#1b222a]"
      onContextMenu={(e) => e.preventDefault()}
    >
      {/* FL-style Piano Roll Toolbar */}
      <div className="px-2.5 py-1.5 md:py-1 bg-gradient-to-b from-[#2f3641] to-[#232831] border-b border-[#12151a] flex flex-nowrap md:flex-wrap items-center justify-between gap-1.5 shrink-0 overflow-x-auto no-scrollbar">
        <div className="flex items-center gap-1.5 shrink-0">
          {/* Lápiz / Brocha / Borrar segmented toggle */}
          <div className="flex items-center bg-[#161a20] border border-[#12151a] rounded p-0.5 shrink-0">
            <button
              onClick={() => setTool('draw')}
              onMouseEnter={() => setHintText('Lápiz: 1 clic coloca nota (recuerda duración)')}
              className={`px-2 py-1 md:py-0.5 rounded-[3px] text-[10px] font-bold flex items-center gap-1 whitespace-nowrap transition-colors ${
                tool === 'draw' ? 'bg-[#65cea0] text-[#0b1f16]' : 'text-[#9aa4b3] hover:text-white'
              }`}
            >
              <Pencil size={10} /> Lápiz
            </button>
            <button
              onClick={() => setTool('brush')}
              onMouseEnter={() => setHintText('Brocha: arrastrá para pintar redobles / rolls')}
              className={`px-2 py-1 md:py-0.5 rounded-[3px] text-[10px] font-bold flex items-center gap-1 whitespace-nowrap transition-colors ${
                tool === 'brush' ? 'bg-[#ff7a1a] text-[#140a02]' : 'text-[#9aa4b3] hover:text-white'
              }`}
            >
              <Paintbrush size={10} /> Brocha
            </button>
            <button
              onClick={() => setTool('erase')}
              onMouseEnter={() => setHintText('Borrar: tocá cualquier nota para eliminarla')}
              className={`px-2 py-1 md:py-0.5 rounded-[3px] text-[10px] font-bold flex items-center gap-1 whitespace-nowrap transition-colors ${
                tool === 'erase' ? 'bg-[#ff3b30] text-white' : 'text-[#9aa4b3] hover:text-white'
              }`}
            >
              <Eraser size={10} /> Borrar
            </button>
          </div>

          {/* Chord Stamp selector */}
          <select
            value={chordId}
            onChange={(e) => setChordId(e.target.value)}
            onMouseEnter={() => setHintText('Estampar acordes con 1 clic en la grilla')}
            className="bg-[#161a20] border border-[#343c49] rounded px-1.5 py-0.5 text-[10px] font-semibold text-[#8ef0c4] outline-none cursor-pointer"
          >
            {CHORD_STAMPS.map((c) => (
              <option key={c.id} value={c.id} className="bg-[#1b1f26] text-white">
                {c.label}
              </option>
            ))}
          </select>

          {/* Scale Snap toggle */}
          <button
            onClick={() => setScaleSnap((v) => !v)}
            onMouseEnter={() => setHintText(`Ajustar notas automáticamente a ${project.key} ${project.scale}`)}
            className={`px-2 py-0.5 rounded text-[10px] font-bold border whitespace-nowrap transition-colors ${
              scaleSnap
                ? 'bg-[#65cea0]/22 border-[#65cea0] text-[#8ef0c4]'
                : 'bg-[#1a1f26] border-[#323a47] text-[#9aa4b3] hover:text-white'
            }`}
          >
            Escala {project.key}
          </button>

          <span className="text-[10px] font-bold text-[#c9d3e0] hidden xl:inline truncate max-w-[140px]">
            · {clip.name}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <select
            value={gridDivision}
            onChange={(e) => {
              const div = parseFloat(e.target.value) as GridDivision;
              setGridDivision(div);
              lastDurationRef.current = Math.max(0.0625, div);
            }}
            className="bg-[#161a20] border border-[#343c49] rounded px-1.5 py-0.5 text-[10px] font-mono text-white outline-none"
          >
            {GRID_DIVISIONS.map((g) => (
              <option key={g.value} value={g.value} className="bg-[#1b1f26]">
                {g.label}
              </option>
            ))}
          </select>

          <button
            onClick={() => quantizeClipNotes(clip.id, gridDivision)}
            className="px-2 py-0.5 rounded bg-[#2c3440] hover:bg-[#65cea0] hover:text-[#0b1f16] border border-[#15181e] text-[10px] font-bold text-white whitespace-nowrap transition-colors"
          >
            Cuantizar
          </button>

          <button
            onClick={() => setShowVelLane((v) => !v)}
            className={`px-2 py-0.5 rounded text-[10px] font-bold flex items-center gap-1 border whitespace-nowrap transition-colors ${
              showVelLane
                ? 'bg-[#65cea0]/20 border-[#65cea0]/70 text-[#8ef0c4]'
                : 'bg-[#1a1f26] border-[#323a47] text-[#9aa4b3]'
            }`}
          >
            <BarChart3 size={10} /> Vel
          </button>

          <input
            type="range"
            min={26}
            max={140}
            value={beatWidth}
            onChange={(e) => setBeatWidth(parseInt(e.target.value, 10))}
            className="bl-slider w-12"
            title="Zoom horizontal (también Ctrl + Rueda)"
          />

          {selectedNote && (
            <button
              onClick={() => {
                deleteMidiNote(clip.id, selectedNote.id);
                setSelectedNoteId(null);
              }}
              title="Eliminar nota (Supr)"
              className="p-1 rounded text-[#9aa4b3] hover:text-[#ff6f61]"
            >
              <Trash2 size={11.5} />
            </button>
          )}
        </div>
      </div>

      {/* Piano Grid + Synced Velocity Lane */}
      <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
        <div ref={scrollRef} className="flex-1 overflow-auto flex flex-col relative">
          <div className="flex shrink-0">
            {/* Sticky vertical piano keys */}
            <div
              style={{ width: KEYBOARD_WIDTH, height: gridHeight }}
              className="sticky left-0 z-20 shrink-0 bg-[#1a1e24] border-r border-[#12151a]"
            >
              {pitches.map((p) => {
                const black = isBlackKey(p);
                const inScale = isMidiInScale(p, project.key, project.scale);
                const isC = p % 12 === 0;
                return (
                  <button
                    key={p}
                    onPointerDown={(e) => {
                      e.preventDefault();
                      audioEngine.triggerLiveNoteOn(track.id, p, 0.85);
                    }}
                    onPointerUp={() => audioEngine.triggerLiveNoteOff(track.id, p)}
                    onPointerCancel={() => audioEngine.triggerLiveNoteOff(track.id, p)}
                    onPointerLeave={() => audioEngine.triggerLiveNoteOff(track.id, p)}
                    style={{ height: KEY_HEIGHT }}
                    className={`touch-none w-full flex items-center justify-end pr-1.5 text-[8.5px] font-mono border-b border-[#12151a] transition-colors ${
                      black
                        ? 'bg-[#222730] text-[#9aa4b3] hover:bg-[#323a48]'
                        : 'bg-[#e6ebf2] text-[#171b22] hover:bg-white'
                    } ${isC ? 'font-extrabold' : ''}`}
                  >
                    <span className="flex items-center gap-1">
                      {inScale && project.scale !== 'chromatic' && (
                        <span className="w-1.5 h-1.5 rounded-full bg-[#65cea0]" />
                      )}
                      {isC || black ? midiToNoteName(p) : ''}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Dark teal-slate FL Piano Roll grid */}
            <div
              ref={gridRef}
              style={{
                width: gridWidth,
                height: gridHeight,
                backgroundColor: '#1f2730',
                backgroundImage: [
                  `linear-gradient(to right, #12171d 1.5px, transparent 1.5px)`,
                  `linear-gradient(to right, rgba(255,255,255,0.065) 1px, transparent 1px)`,
                  `linear-gradient(to right, rgba(255,255,255,0.025) 1px, transparent 1px)`,
                ].join(', '),
                backgroundSize: `${beatWidth * 4}px 100%, ${beatWidth}px 100%, ${beatWidth * Math.max(0.125, gridDivision)}px 100%`,
              }}
              onPointerDown={handleGridPointerDown}
              className={`relative shrink-0 ${tool === 'brush' ? 'cursor-crosshair' : 'cursor-cell'}`}
            >
              {/* Scale & black key row shading */}
              {pitches.map((p, idx) => {
                const black = isBlackKey(p);
                const inScale = isMidiInScale(p, project.key, project.scale);
                return (
                  <div
                    key={p}
                    style={{ top: idx * KEY_HEIGHT, height: KEY_HEIGHT }}
                    className={`absolute left-0 right-0 border-b border-[#161c24] pointer-events-none ${
                      black
                        ? 'bg-black/22'
                        : inScale && project.scale !== 'chromatic'
                          ? 'bg-[#65cea0]/[0.055]'
                          : ''
                    }`}
                  />
                );
              })}

              {/* Mint-Aqua FL MIDI Note Bars */}
              {notes.map((n) => {
                const rowIdx = MAX_PITCH - n.pitch;
                if (rowIdx < 0 || rowIdx >= pitches.length) return null;
                const isSel = n.id === selectedNoteId;
                return (
                  <div
                    key={n.id}
                    onPointerDown={(e) => handleNoteDrag(e, n.id)}
                    onPointerEnter={() => {
                      if (erasingRef.current) {
                        deleteMidiNote(clip.id, n.id);
                      }
                    }}
                    style={{
                      left: n.startBeat * beatWidth,
                      top: rowIdx * KEY_HEIGHT + 1,
                      width: Math.max(9, n.durationBeats * beatWidth - 1),
                      height: KEY_HEIGHT - 2,
                      background: isSel
                        ? 'linear-gradient(180deg, #ffba78 0%, #ff7a1a 100%)'
                        : 'linear-gradient(180deg, #86e6bd 0%, #56bf91 100%)',
                      opacity: 0.55 + n.velocity * 0.45,
                    }}
                    className={`absolute rounded-[3px] cursor-grab active:cursor-grabbing flex items-center justify-between px-1 text-[8px] font-mono font-extrabold text-[#0b1f16] select-none border ${
                      isSel ? 'border-white z-10 shadow-[0_0_8px_rgba(255,122,26,0.5)]' : 'border-[#163829]'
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
                className="hidden absolute top-0 bottom-0 left-0 w-[1.5px] bg-[#ff8f32] shadow-[0_0_8px_rgba(255,143,50,0.65)] pointer-events-none z-20 will-change-transform"
              />
            </div>
          </div>

          {/* Sticky Bottom Velocity Stem Lane */}
          {showVelLane && (
            <div className="sticky bottom-0 z-30 flex shrink-0 bg-[#151a20] border-t border-[#2d3642] h-[46px]">
              <div
                style={{ width: KEYBOARD_WIDTH }}
                className="sticky left-0 z-40 shrink-0 bg-[#1a1f26] border-r border-[#12151a] flex items-center justify-center text-[8.5px] font-mono font-bold text-[#65cea0]"
              >
                VEL
              </div>
              <div className="relative shrink-0 h-full" style={{ width: gridWidth }}>
                {notes.map((n) => {
                  const hPct = Math.round(clamp(n.velocity, 0.08, 1) * 100);
                  const isSel = n.id === selectedNoteId;
                  return (
                    <div
                      key={n.id}
                      onPointerDown={(e) => handleVelocityStemDrag(e, n)}
                      style={{ left: n.startBeat * beatWidth }}
                      title={`${midiToNoteName(n.pitch)} · Velocity: ${Math.round(n.velocity * 127)}`}
                      className="absolute bottom-0 top-0 w-3 -ml-1 flex items-end justify-center cursor-ns-resize group"
                    >
                      <div
                        className={`w-[3px] rounded-t-sm relative ${
                          isSel ? 'bg-[#ff8f32]' : 'bg-[#65cea0] group-hover:bg-[#99f5cb]'
                        }`}
                        style={{ height: `${hPct}%` }}
                      >
                        <span
                          className={`absolute -top-1 -left-[2.5px] w-2 h-2 rounded-full border border-[#0b1f16] ${
                            isSel ? 'bg-[#ffd0a6]' : 'bg-[#b3f5d7]'
                          }`}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
