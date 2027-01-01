import React, { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Loader2, Sparkles } from 'lucide-react';
import type { Track } from '../../types/studio';
import { useStudioStore } from '../../store/useStudioStore';
import {
  INSTRUMENT_PRESETS,
  getGrandPianoStatus,
  preloadGrandPiano,
  subscribeGrandPianoStatus,
  type GrandPianoStatus,
} from '../../audio/instruments/SynthEngine';
import { audioEngine } from '../../audio/AudioEngine';
import { midiToNoteName } from '../../utils/music';
import { Knob } from '../common/Knob';

const WHITE_OFFSETS = [0, 2, 4, 5, 7, 9, 11];
const BLACK_MAP: Record<number, number> = { 0: 1, 2: 3, 5: 6, 7: 8, 9: 10 };

export const KEYBOARD_KEY_TO_SEMITONE: Record<string, number> = {
  z: 0, s: 1, x: 2, d: 3, c: 4, v: 5, g: 6, b: 7, h: 8, n: 9, j: 10, m: 11,
  q: 12, '2': 13, w: 14, '3': 15, e: 16, r: 17, '5': 18, t: 19, '6': 20, y: 21, '7': 22, u: 23, i: 24,
};

export const VirtualInstrumentView: React.FC<{ track: Track }> = ({ track }) => {
  const setInstrumentPreset = useStudioStore((s) => s.setInstrumentPreset);
  const updateSynthParams = useStudioStore((s) => s.updateSynthParams);
  const [baseOctave, setBaseOctave] = useState(4); // C4 = 60
  const [velocity, setVelocity] = useState(0.86);
  const [activeNotes, setActiveNotes] = useState<Set<number>>(new Set());
  const [pianoStatus, setPianoStatus] = useState<GrandPianoStatus>(() => getGrandPianoStatus());

  useEffect(() => {
    return subscribeGrandPianoStatus(setPianoStatus);
  }, []);

  // Lazily preload real Yamaha C5 Salamander Grand Piano samples when selected
  useEffect(() => {
    if (track.instrumentPreset !== 'grand-piano') return;
    if (getGrandPianoStatus() === 'ready' || getGrandPianoStatus() === 'loading') return;
    void audioEngine.init().then((ctx) => {
      if (ctx) preloadGrandPiano(ctx).catch(() => {});
    });
  }, [track.instrumentPreset]);

  const press = (midi: number) => {
    audioEngine.triggerLiveNoteOn(track.id, midi, velocity);
    setActiveNotes((prev) => new Set(prev).add(midi));
  };

  const release = (midi: number) => {
    audioEngine.triggerLiveNoteOff(track.id, midi);
    setActiveNotes((prev) => {
      const next = new Set(prev);
      next.delete(midi);
      return next;
    });
  };

  const startMidi = (baseOctave + 1) * 12; // baseOctave=4 -> 60 (C4)
  const whiteKeys: number[] = [];
  for (let oct = 0; oct < 2; oct++) {
    for (const off of WHITE_OFFSETS) {
      whiteKeys.push(startMidi + oct * 12 + off);
    }
  }
  whiteKeys.push(startMidi + 24);

  const labelByOffset: Record<number, string> = {
    0: 'Z', 1: 'S', 2: 'X', 3: 'D', 4: 'C', 5: 'V', 6: 'G', 7: 'B', 8: 'H', 9: 'N', 10: 'J', 11: 'M',
    12: 'Q', 13: '2', 14: 'W', 15: '3', 16: 'E', 17: 'R', 18: '5', 19: 'T', 20: '6', 21: 'Y', 22: '7', 23: 'U', 24: 'I',
  };

  return (
    <div className="h-full bg-[#121216] flex flex-col">
      {/* Top: 12 Presets + Yamaha C5 status badge + Synth Controls */}
      <div className="px-2.5 md:px-3 py-1.5 bg-gradient-to-b from-[#1d1d26] to-[#16161d] border-b border-[#2A2A34] flex flex-col md:flex-row md:flex-wrap md:items-center md:justify-between gap-2 shrink-0">
        <div className="flex flex-nowrap md:flex-wrap items-center gap-1 w-full md:w-auto md:flex-1 md:min-w-[280px] overflow-x-auto no-scrollbar pb-0.5 md:pb-0">
          {INSTRUMENT_PRESETS.map((p) => {
            const active = track.instrumentPreset === p.id;
            return (
              <button
                key={p.id}
                onClick={() => setInstrumentPreset(track.id, p.id)}
                style={{
                  borderColor: active ? p.color : '#2F2F3C',
                  backgroundColor: active ? `${p.color}28` : '#1E1E26',
                  boxShadow: active ? `0 0 10px ${p.color}26` : undefined,
                }}
                className="px-2 py-1 md:py-0.5 rounded-md border text-[10.5px] font-semibold text-white whitespace-nowrap shrink-0 transition-all hover:bg-[#2A2A36]"
              >
                {p.name}
              </button>
            );
          })}

          {track.instrumentPreset === 'grand-piano' && (
            <span
              title="Samples reales: Salamander Grand Piano (Yamaha C5) por Alexander Holm — licencia CC-BY 3.0. Con síntesis física de respaldo sin conexión."
              className={`ml-1 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-bold border whitespace-nowrap shrink-0 ${
                pianoStatus === 'ready'
                  ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                  : pianoStatus === 'loading'
                    ? 'bg-cyan-500/15 border-cyan-500/40 text-cyan-300'
                    : 'bg-amber-500/15 border-amber-500/40 text-amber-300'
              }`}
            >
              {pianoStatus === 'loading' ? (
                <>
                  <Loader2 size={9} className="animate-spin" /> Cargando Yamaha C5 HD...
                </>
              ) : pianoStatus === 'ready' ? (
                <>
                  <Sparkles size={9} /> Yamaha C5 HD · CC-BY 3.0
                </>
              ) : (
                'Piano físico (sin red)'
              )}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2.5 md:gap-3 overflow-x-auto no-scrollbar shrink-0">
          <Knob
            label="Ataque"
            value={track.synthParams.attack}
            min={0.002}
            max={1.5}
            step={0.005}
            defaultValue={0.012}
            unit="s"
            size={32}
            color="#3B82F6"
            onChange={(val) => updateSynthParams(track.id, { attack: val })}
          />
          <Knob
            label="Release"
            value={track.synthParams.release}
            min={0.04}
            max={2.8}
            step={0.02}
            defaultValue={0.8}
            unit="s"
            size={32}
            color="#10B981"
            onChange={(val) => updateSynthParams(track.id, { release: val })}
          />
          <Knob
            label="Cutoff"
            value={track.synthParams.cutoff}
            min={150}
            max={16000}
            step={50}
            defaultValue={3400}
            unit="Hz"
            size={32}
            color="#F59E0B"
            onChange={(val) => updateSynthParams(track.id, { cutoff: val })}
            formatValue={(v) => (v >= 1000 ? `${(v / 1000).toFixed(1)}k` : `${Math.round(v)}`)}
          />
          <Knob
            label="Reson."
            value={track.synthParams.resonance}
            min={0.5}
            max={14}
            step={0.2}
            defaultValue={1.2}
            unit="Q"
            size={32}
            color="#EC4899"
            onChange={(val) => updateSynthParams(track.id, { resonance: val })}
          />
          <div className="flex flex-col items-center pl-2 border-l border-[#2E2E3A]">
            <span className="text-[8.5px] uppercase font-bold text-[#8E8E9A] leading-none mb-1">
              Vel {Math.round(velocity * 100)}%
            </span>
            <input
              type="range"
              min={0.25}
              max={1.0}
              step={0.02}
              value={velocity}
              onChange={(e) => setVelocity(parseFloat(e.target.value))}
              className="bl-slider w-14"
            />
          </div>
          <div className="flex items-center gap-0.5 pl-2 border-l border-[#2E2E3A]">
            <button
              onClick={() => setBaseOctave((o) => Math.max(1, o - 1))}
              className="p-1 rounded bg-[#22222C] hover:bg-[#30303E] text-white"
              title="Bajar octava"
            >
              <ChevronLeft size={12} />
            </button>
            <span className="text-[10.5px] font-mono font-bold text-white w-7 text-center">
              C{baseOctave}
            </span>
            <button
              onClick={() => setBaseOctave((o) => Math.min(6, o + 1))}
              className="p-1 rounded bg-[#22222C] hover:bg-[#30303E] text-white"
              title="Subir octava"
            >
              <ChevronRight size={12} />
            </button>
          </div>
        </div>
      </div>

      {/* Playable 2-octave sculpted 3D keyboard */}
      <div className="flex-1 p-2.5 flex items-center justify-start md:justify-center overflow-x-auto bg-[radial-gradient(ellipse_at_top,_rgba(59,130,246,0.08),_transparent_70%)]">
        <div className="relative flex h-full max-h-[180px] md:max-h-[155px] min-h-[130px] md:min-h-[105px] w-full min-w-[560px] max-w-[960px] select-none rounded-xl overflow-hidden border border-[#343444] shadow-[0_14px_34px_rgba(0,0,0,0.65)] bg-[#0b0b0e] p-[2px]">
          {whiteKeys.map((midi, idx) => {
            const offset = midi - startMidi;
            const pc = midi % 12;
            const blackOff = BLACK_MAP[pc];
            const isPressed = activeNotes.has(midi);
            const hasBlack = blackOff !== undefined && idx < whiteKeys.length - 1;
            const blackMidi = hasBlack ? midi + 1 : null;
            const blackPressed = blackMidi !== null && activeNotes.has(blackMidi);

            return (
              <div key={midi} className="relative flex-1 h-full">
                <button
                  onPointerDown={(e) => {
                    e.preventDefault();
                    press(midi);
                  }}
                  onPointerUp={() => release(midi)}
                  onPointerCancel={() => release(midi)}
                  onPointerLeave={() => activeNotes.has(midi) && release(midi)}
                  style={{
                    background: isPressed
                      ? 'linear-gradient(180deg, #ff6454 0%, #F12C18 100%)'
                      : 'linear-gradient(180deg, #e5e7ef 0%, #fcfcfe 18%, #f3f4f8 82%, #d8dce6 100%)',
                    boxShadow: isPressed
                      ? 'inset 0 3px 6px rgba(0,0,0,0.35)'
                      : 'inset 0 -4px 6px rgba(0,0,0,0.12), inset 1px 0 0 rgba(255,255,255,0.8)',
                  }}
                  className={`touch-none w-full h-full border-r border-[#8d92a3]/50 rounded-b-[5px] flex flex-col justify-end items-center pb-2 transition-transform ${
                    isPressed ? 'text-white translate-y-[1px]' : 'text-[#20222a] hover:brightness-105'
                  }`}
                >
                  <span className="text-[8.5px] font-mono font-bold opacity-55">
                    {labelByOffset[offset] || ''}
                  </span>
                  <span className="text-[8.5px] font-mono font-semibold">
                    {midiToNoteName(midi)}
                  </span>
                </button>
                {hasBlack && blackMidi !== null && (
                  <button
                    onPointerDown={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      press(blackMidi);
                    }}
                    onPointerUp={(e) => {
                      e.stopPropagation();
                      release(blackMidi);
                    }}
                    onPointerCancel={() => release(blackMidi)}
                    onPointerLeave={() => activeNotes.has(blackMidi) && release(blackMidi)}
                    style={{
                      background: blackPressed
                        ? 'linear-gradient(180deg, #ff5b4a 0%, #d41c0b 100%)'
                        : 'linear-gradient(180deg, #32333f 0%, #17171f 75%, #0c0c10 100%)',
                      boxShadow: blackPressed
                        ? 'inset 0 2px 4px rgba(0,0,0,0.45)'
                        : '0 4px 8px rgba(0,0,0,0.65), inset 0 1px 1px rgba(255,255,255,0.18)',
                    }}
                    className={`touch-none absolute top-0 -right-[32%] w-[64%] h-[60%] z-10 rounded-b-[6px] border border-black flex flex-col justify-end items-center pb-1.5 transition-transform ${
                      blackPressed ? 'text-white translate-y-[1px]' : 'text-[#9A9AA6]'
                    }`}
                  >
                    <span className="text-[8px] font-mono font-bold">
                      {labelByOffset[blackMidi - startMidi] || ''}
                    </span>
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
