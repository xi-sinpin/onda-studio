import React, { useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { Track } from '../../types/studio';
import { useStudioStore } from '../../store/useStudioStore';
import { INSTRUMENT_PRESETS } from '../../audio/instruments/SynthEngine';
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
  const [activeNotes, setActiveNotes] = useState<Set<number>>(new Set());

  const press = (midi: number) => {
    audioEngine.triggerLiveNoteOn(track.id, midi, 0.85);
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
    <div className="h-full bg-[#141418] flex flex-col">
      {/* Top: Preset selector + Synth Controls */}
      <div className="px-4 py-2 bg-[#1A1A1F] border-b border-[#2A2A30] flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex flex-wrap items-center gap-1.5">
          {INSTRUMENT_PRESETS.map((p) => {
            const active = track.instrumentPreset === p.id;
            return (
              <button
                key={p.id}
                onClick={() => setInstrumentPreset(track.id, p.id)}
                style={{
                  borderColor: active ? p.color : '#2F2F38',
                  backgroundColor: active ? `${p.color}26` : '#222228',
                }}
                className="px-2.5 py-1 rounded-md border text-[11px] font-semibold text-white transition-all hover:bg-[#2A2A34]"
              >
                {p.name}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-4 shrink-0">
          <Knob
            label="Ataque"
            value={track.synthParams.attack}
            min={0.002}
            max={1.5}
            step={0.005}
            defaultValue={0.012}
            unit="s"
            size={36}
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
            size={36}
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
            size={36}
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
            size={36}
            color="#EC4899"
            onChange={(val) => updateSynthParams(track.id, { resonance: val })}
          />
          <div className="flex items-center gap-1 pl-2 border-l border-[#2E2E36]">
            <button
              onClick={() => setBaseOctave((o) => Math.max(1, o - 1))}
              className="p-1 rounded bg-[#222228] hover:bg-[#303038] text-white"
              title="Bajar octava"
            >
              <ChevronLeft size={13} />
            </button>
            <span className="text-[11px] font-mono font-bold text-white w-8 text-center">
              C{baseOctave}
            </span>
            <button
              onClick={() => setBaseOctave((o) => Math.min(6, o + 1))}
              className="p-1 rounded bg-[#222228] hover:bg-[#303038] text-white"
              title="Subir octava"
            >
              <ChevronRight size={13} />
            </button>
          </div>
        </div>
      </div>

      {/* Playable 2-octave keyboard */}
      <div className="flex-1 p-3 flex items-center justify-center overflow-x-auto">
        <div className="relative flex h-full max-h-[155px] min-h-[110px] w-full max-w-[920px] select-none rounded-lg overflow-hidden border border-[#2E2E38] shadow-2xl">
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
                  onMouseDown={() => press(midi)}
                  onMouseUp={() => release(midi)}
                  onMouseLeave={() => activeNotes.has(midi) && release(midi)}
                  className={`w-full h-full border-r border-[#2A2A32] flex flex-col justify-end items-center pb-2 transition-colors ${
                    isPressed ? 'bg-[#F12C18] text-white' : 'bg-[#F0F0F5] hover:bg-white text-[#1A1A20]'
                  }`}
                >
                  <span className="text-[9px] font-mono font-bold opacity-60">
                    {labelByOffset[offset] || ''}
                  </span>
                  <span className="text-[9px] font-mono font-semibold">
                    {midiToNoteName(midi)}
                  </span>
                </button>
                {hasBlack && blackMidi !== null && (
                  <button
                    onMouseDown={(e) => {
                      e.stopPropagation();
                      press(blackMidi);
                    }}
                    onMouseUp={(e) => {
                      e.stopPropagation();
                      release(blackMidi);
                    }}
                    onMouseLeave={() => activeNotes.has(blackMidi) && release(blackMidi)}
                    className={`absolute top-0 -right-[32%] w-[64%] h-[60%] z-10 rounded-b-md border border-black flex flex-col justify-end items-center pb-1.5 shadow-lg transition-colors ${
                      blackPressed ? 'bg-[#F12C18] text-white' : 'bg-[#18181D] hover:bg-[#2A2A34] text-[#9A9AA6]'
                    }`}
                  >
                    <span className="text-[8.5px] font-mono font-bold">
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
