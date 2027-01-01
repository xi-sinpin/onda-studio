import React, { useEffect, useState } from 'react';
import { Clock, Plus, Trash2 } from 'lucide-react';
import { useStudioStore } from '../../store/useStudioStore';
import { audioEngine } from '../../audio/AudioEngine';
import { beatsToSeconds, formatTimecode, secondsToBeats } from '../../utils/music';

export const LyricsView: React.FC = () => {
  const lyrics = useStudioStore((s) => s.project.lyrics);
  const bpm = useStudioStore((s) => s.project.bpm);
  const addLyricLine = useStudioStore((s) => s.addLyricLine);
  const updateLyricLine = useStudioStore((s) => s.updateLyricLine);
  const deleteLyricLine = useStudioStore((s) => s.deleteLyricLine);

  const [currentSec, setCurrentSec] = useState(0);

  useEffect(() => {
    setCurrentSec(beatsToSeconds(useStudioStore.getState().playheadBeat, bpm));
    return audioEngine.subscribePlayhead((_beat, secs) => setCurrentSec(secs));
  }, [bpm]);

  // Determine active line based on timestamp
  let activeLineId: string | null = null;
  let bestTime = -1;
  for (const line of lyrics) {
    if (line.timeSec !== null && line.timeSec <= currentSec + 0.05 && line.timeSec > bestTime) {
      bestTime = line.timeSec;
      activeLineId = line.id;
    }
  }

  return (
    <div className="h-full bg-[#141418] flex flex-col">
      <div className="px-3 md:px-4 py-2 bg-[#1A1A1F] border-b border-[#2A2A30] flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2">
          <span className="text-xs font-bold text-white">Bloc de Letras Sincronizable</span>
          <span className="text-[10.5px] font-mono text-[#F12C18]">
            {formatTimecode(currentSec)}
          </span>
        </div>
        <div className="flex items-center gap-1.5 md:gap-2">
          <button
            onClick={() => addLyricLine(currentSec, '')}
            className="flex items-center gap-1 px-2.5 py-1 rounded bg-[#F12C18] hover:bg-[#FF3E29] text-white text-[10.5px] md:text-[11px] font-bold whitespace-nowrap"
          >
            <Clock size={12} /> + Marcar ({formatTimecode(currentSec)})
          </button>
          <button
            onClick={() => addLyricLine(null, '')}
            className="flex items-center gap-1 px-2.5 py-1 rounded bg-[#24242D] hover:bg-[#32323E] text-white text-[10.5px] md:text-[11px] font-semibold whitespace-nowrap"
          >
            <Plus size={12} /> Línea libre
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-1.5">
        {lyrics.map((line) => {
          const isActive = line.id === activeLineId;
          return (
            <div
              key={line.id}
              className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg border transition-colors ${
                isActive
                  ? 'bg-[#F12C18]/12 border-[#F12C18]/50'
                  : 'bg-[#1B1B21] border-[#2A2A34]'
              }`}
            >
              <button
                onClick={() => {
                  if (line.timeSec !== null) {
                    audioEngine.seek(secondsToBeats(line.timeSec, bpm));
                  } else {
                    updateLyricLine(line.id, { timeSec: currentSec });
                  }
                }}
                title={
                  line.timeSec !== null
                    ? 'Clic para saltar el transporte a este tiempo'
                    : 'Clic para asignar el tiempo actual'
                }
                className={`w-16 shrink-0 py-0.5 rounded text-[10.5px] font-mono font-bold transition-colors ${
                  line.timeSec !== null
                    ? isActive
                      ? 'bg-[#F12C18] text-white'
                      : 'bg-[#262630] text-[#E0E0E8] hover:bg-[#3B82F6] hover:text-white'
                    : 'bg-[#22222A] text-[#7A7A86] hover:text-white'
                }`}
              >
                {line.timeSec !== null ? formatTimecode(line.timeSec) : '--:--.-'}
              </button>
              <input
                value={line.text}
                placeholder="Escribí una línea de tu letra..."
                onChange={(e) => updateLyricLine(line.id, { text: e.target.value })}
                className="flex-1 bg-transparent text-xs text-white placeholder-[#5E5E6A] outline-none"
              />
              <button
                onClick={() => updateLyricLine(line.id, { timeSec: currentSec })}
                title="Sincronizar con playhead actual"
                className="p-1 text-[#7A7A86] hover:text-[#60A5FA]"
              >
                <Clock size={12} />
              </button>
              <button
                onClick={() => deleteLyricLine(line.id)}
                title="Eliminar línea"
                className="p-1 text-[#7A7A86] hover:text-[#FF5A4A]"
              >
                <Trash2 size={12} />
              </button>
            </div>
          );
        })}
        {lyrics.length === 0 && (
          <div className="text-center text-xs text-[#7A7A86] py-8">
            Agregá una línea para comenzar a escribir tus letras sincronizadas.
          </div>
        )}
      </div>
    </div>
  );
};
