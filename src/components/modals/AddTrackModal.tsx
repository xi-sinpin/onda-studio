import React from 'react';
import { Drum, Grid3x3, Guitar, Mic, Music2, Piano, X } from 'lucide-react';
import { useStudioStore } from '../../store/useStudioStore';
import type { TrackType } from '../../types/studio';

const TRACK_CARDS: {
  type: TrackType;
  title: string;
  subtitle: string;
  color: string;
  icon: React.ReactNode;
}[] = [
  {
    type: 'voice',
    title: 'Voz / Audio',
    subtitle: 'Grabá micrófono con compensación de latencia o arrastrá WAV/MP3 con PitchTune y Vocal Fresh V3.',
    color: '#F12C18',
    icon: <Mic size={26} />,
  },
  {
    type: 'instrument',
    title: 'Instrumento Virtual',
    subtitle: 'Piano Roll + Yamaha C5 Salamander Grand Piano HD y 11 presets sintetizados pro.',
    color: '#3B82F6',
    icon: <Piano size={26} />,
  },
  {
    type: 'drums',
    title: 'Drum Machine',
    subtitle: 'Secuenciador de 16 pasos, 10 kicks pro, 8 kits (Trap, Drill, Reggaeton, RKT, 909) y grooves.',
    color: '#F59E0B',
    icon: <Drum size={26} />,
  },
  {
    type: 'sampler',
    title: 'Sampler',
    subtitle: '16 pads MPC con packs CC0 sin derechos de internet, recorte, pitch, reversa y mic.',
    color: '#10B981',
    icon: <Grid3x3 size={26} />,
  },
  {
    type: 'guitar',
    title: 'Guitarra',
    subtitle: 'Pista limpia para grabar guitarra y sumar Guitar Amp Sim, Cabinet IR o FX.',
    color: '#F97316',
    icon: <Guitar size={26} />,
  },
  {
    type: 'bass',
    title: 'Bajo',
    subtitle: 'Pista limpia para bajo, lista para Bass Amp Sim, compresores o sub-graves.',
    color: '#06B6D4',
    icon: <Music2 size={26} />,
  },
];

export const AddTrackModal: React.FC = () => {
  const open = useStudioStore((s) => s.showAddTrackModal);
  const setModal = useStudioStore((s) => s.setModal);
  const addTrack = useStudioStore((s) => s.addTrack);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-2.5 sm:p-4"
      onClick={() => setModal('addTrack', false)}
    >
      <div
        className="w-full max-w-3xl max-h-[90dvh] flex flex-col bg-[#1A1A1E] border border-[#30303A] rounded-2xl shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 sm:px-6 py-3 sm:py-4 border-b border-[#2A2A30] flex items-center justify-between shrink-0">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-white">Añadir nueva pista</h2>
            <p className="text-xs text-[#9A9AA6]">
              Elegí el tipo de pista que querés sumar a tu proyecto
            </p>
          </div>
          <button
            onClick={() => setModal('addTrack', false)}
            className="p-1.5 rounded-lg text-[#9A9AA6] hover:text-white hover:bg-[#2A2A32]"
          >
            <X size={18} />
          </button>
        </div>

        <div className="p-4 sm:p-6 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 sm:gap-3.5">
          {TRACK_CARDS.map((card) => (
            <button
              key={card.type}
              onClick={() => {
                addTrack(card.type);
                setModal('addTrack', false);
              }}
              className="group text-left bg-[#222228] hover:bg-[#282832] border border-[#2F2F38] hover:border-[#4A4A5A] rounded-xl p-4 flex flex-col gap-3 transition-all hover:-translate-y-0.5"
            >
              <div
                style={{ backgroundColor: `${card.color}22`, color: card.color }}
                className="w-12 h-12 rounded-xl flex items-center justify-center border border-white/5 group-hover:scale-105 transition-transform"
              >
                {card.icon}
              </div>
              <div>
                <div className="text-sm font-bold text-white">{card.title}</div>
                <p className="text-[11.5px] text-[#9A9AA6] mt-1 leading-snug">
                  {card.subtitle}
                </p>
              </div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
