import React, { useState } from 'react';
import {
  Download,
  Drum,
  FileText,
  FolderOpen,
  Gauge,
  Globe,
  Grid3x3,
  LayoutGrid,
  LayoutList,
  Music,
  Piano,
  SlidersHorizontal,
  Sparkles,
  Timer,
  Wand2,
  X,
} from 'lucide-react';
import { useStudioStore } from '../../store/useStudioStore';
import type { DockTab } from '../../types/studio';

interface HubCard {
  id: string;
  label: string;
  desc: string;
  color: string;
  icon: React.ReactNode;
  tab?: DockTab;
  action?: () => void;
}

export const MobileNavBar: React.FC = () => {
  const mobilePane = useStudioStore((s) => s.mobilePane);
  const activeDockTab = useStudioStore((s) => s.activeDockTab);
  const setMobilePane = useStudioStore((s) => s.setMobilePane);
  const setActiveDockTab = useStudioStore((s) => s.setActiveDockTab);
  const setBrowserOpen = useStudioStore((s) => s.setBrowserOpen);
  const setModal = useStudioStore((s) => s.setModal);

  const [hubOpen, setHubOpen] = useState(false);

  const isVoiceOrFx =
    mobilePane === 'dock' &&
    (activeDockTab === 'vocal-fresh' ||
      activeDockTab === 'autopitch' ||
      activeDockTab === 'fx');

  const isSecondaryActive =
    mobilePane === 'browser' ||
    (mobilePane === 'dock' &&
      ['editor', 'instrument', 'sampler', 'samples', 'lyrics', 'tuner'].includes(
        activeDockTab
      ));

  const hubCards: HubCard[] = [
    {
      id: 'editor',
      label: 'Piano Roll / Editor',
      desc: 'Notas MIDI y edición de clips',
      color: '#65cea0',
      icon: <Music size={18} />,
      tab: 'editor',
    },
    {
      id: 'instrument',
      label: 'Sintetizador',
      desc: 'Piano HD y teclado táctil',
      color: '#60a5fa',
      icon: <Piano size={18} />,
      tab: 'instrument',
    },
    {
      id: 'sampler',
      label: 'Sampler 16 Pads',
      desc: 'Disparo MPC y recorte',
      color: '#fb923c',
      icon: <Grid3x3 size={18} />,
      tab: 'sampler',
    },
    {
      id: 'browser',
      label: 'Explorador',
      desc: 'Packs, synths, FX y patrones',
      color: '#ff9138',
      icon: <FolderOpen size={18} />,
      action: () => setBrowserOpen(true),
    },
    {
      id: 'samples',
      label: 'Librería CC0',
      desc: '105 sonidos sin derechos',
      color: '#38bdf8',
      icon: <Globe size={18} />,
      tab: 'samples',
    },
    {
      id: 'lyrics',
      label: 'Bloc de Letras',
      desc: 'Escribí versos al grabar',
      color: '#f472b6',
      icon: <FileText size={18} />,
      tab: 'lyrics',
    },
    {
      id: 'tuner',
      label: 'Afinador',
      desc: 'Detector cromático en vivo',
      color: '#a3e635',
      icon: <Gauge size={18} />,
      tab: 'tuner',
    },
  ];

  const handleOpenVoiceFx = () => {
    setHubOpen(false);
    if (
      activeDockTab === 'vocal-fresh' ||
      activeDockTab === 'autopitch' ||
      activeDockTab === 'fx'
    ) {
      setMobilePane('dock');
    } else {
      setActiveDockTab('vocal-fresh');
    }
  };

  return (
    <>
      {/* Studio Hub Bottom Sheet ("Más") */}
      {hubOpen && (
        <div
          className="md:hidden fixed inset-0 z-40 bg-black/60 backdrop-blur-[2px] flex flex-col justify-end"
          onClick={() => setHubOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-[#1d222b] border-t border-[#384252] rounded-t-2xl shadow-[0_-12px_36px_rgba(0,0,0,0.65)] px-3.5 pt-3 pb-[calc(68px+env(safe-area-inset-bottom,0px))] max-h-[82dvh] overflow-y-auto"
          >
            <div className="w-10 h-1 rounded-full bg-[#434e60] mx-auto mb-2.5" />
            <div className="flex items-center justify-between mb-3 px-0.5">
              <div>
                <h3 className="text-sm font-extrabold text-white leading-tight">
                  Herramientas de Estudio
                </h3>
                <p className="text-[10.5px] text-[#909cae]">
                  Abrí instrumentos, editor, samples o ajustes pro
                </p>
              </div>
              <button
                type="button"
                onClick={() => setHubOpen(false)}
                className="w-8 h-8 rounded-lg bg-[#2a313d] text-[#c7d0dd] flex items-center justify-center"
                aria-label="Cerrar herramientas"
              >
                <X size={16} />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {hubCards.map((card) => {
                const isActive = card.tab
                  ? mobilePane === 'dock' && activeDockTab === card.tab
                  : mobilePane === 'browser';
                return (
                  <button
                    key={card.id}
                    type="button"
                    onClick={() => {
                      setHubOpen(false);
                      if (card.tab) setActiveDockTab(card.tab);
                      else if (card.action) card.action();
                    }}
                    className={`p-3 rounded-xl border text-left flex items-start gap-2.5 transition-colors active:scale-[0.98] ${
                      isActive
                        ? 'bg-[#2c3544] border-[#ff7a1a]/70'
                        : 'bg-[#151920] border-[#28303e] hover:bg-[#232934]'
                    }`}
                  >
                    <div
                      className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0 border"
                      style={{
                        backgroundColor: `${card.color}1c`,
                        borderColor: `${card.color}55`,
                        color: card.color,
                      }}
                    >
                      {card.icon}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-[11.5px] font-bold text-white leading-tight truncate">
                        {card.label}
                      </div>
                      <div className="text-[9.5px] text-[#8d98aa] leading-snug mt-0.5 line-clamp-2">
                        {card.desc}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Quick actions row */}
            <div className="mt-3 pt-3 border-t border-[#2c3442] grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => {
                  setHubOpen(false);
                  setModal('mastering', true);
                }}
                className="py-2.5 px-2 rounded-xl bg-[#ff7a1a]/15 border border-[#ff7a1a]/45 text-[#ffd0a6] text-[10.5px] font-bold flex flex-col items-center gap-1 active:scale-95"
              >
                <Sparkles size={15} />
                <span>Masterizar</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setHubOpen(false);
                  setModal('latency', true);
                }}
                className="py-2.5 px-2 rounded-xl bg-[#06b6d4]/15 border border-[#06b6d4]/45 text-[#9eeeff] text-[10.5px] font-bold flex flex-col items-center gap-1 active:scale-95"
              >
                <Timer size={15} />
                <span>Latencia</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setHubOpen(false);
                  setModal('install', true);
                }}
                className="py-2.5 px-2 rounded-xl bg-[#7ce838]/12 border border-[#7ce838]/40 text-[#a9f578] text-[10.5px] font-bold flex flex-col items-center gap-1 active:scale-95"
              >
                <Download size={15} />
                <span>Instalar App</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Persistent 5-Tab Mobile Bottom Bar */}
      <nav
        aria-label="Navegación móvil"
        className="md:hidden shrink-0 z-50 bg-gradient-to-b from-[#252b35] to-[#161a21] border-t border-[#0f1217] shadow-[0_-6px_24px_rgba(0,0,0,0.5)] pb-safe select-none"
      >
        <div className="h-[58px] grid grid-cols-5 items-stretch px-1">
          <button
            type="button"
            onClick={() => {
              setHubOpen(false);
              setMobilePane('playlist');
            }}
            className={`flex flex-col items-center justify-center gap-0.5 rounded-lg transition-colors ${
              mobilePane === 'playlist' && !hubOpen
                ? 'text-[#ff9138]'
                : 'text-[#8e99aa]'
            }`}
          >
            <div
              className={`px-3 py-1 rounded-full transition-colors ${
                mobilePane === 'playlist' && !hubOpen ? 'bg-[#ff7a1a]/18' : ''
              }`}
            >
              <LayoutList size={18} />
            </div>
            <span className="text-[10px] font-bold leading-none">Pistas</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setHubOpen(false);
              setActiveDockTab('channel-rack');
            }}
            className={`flex flex-col items-center justify-center gap-0.5 rounded-lg transition-colors ${
              mobilePane === 'dock' && activeDockTab === 'channel-rack' && !hubOpen
                ? 'text-[#ff9138]'
                : 'text-[#8e99aa]'
            }`}
          >
            <div
              className={`px-3 py-1 rounded-full transition-colors ${
                mobilePane === 'dock' && activeDockTab === 'channel-rack' && !hubOpen
                  ? 'bg-[#ff7a1a]/18'
                  : ''
              }`}
            >
              <Drum size={18} />
            </div>
            <span className="text-[10px] font-bold leading-none">Beats</span>
          </button>

          <button
            type="button"
            onClick={handleOpenVoiceFx}
            className={`flex flex-col items-center justify-center gap-0.5 rounded-lg transition-colors ${
              isVoiceOrFx && !hubOpen ? 'text-[#2dd4bf]' : 'text-[#8e99aa]'
            }`}
          >
            <div
              className={`px-3 py-1 rounded-full transition-colors ${
                isVoiceOrFx && !hubOpen ? 'bg-[#2dd4bf]/18' : ''
              }`}
            >
              <Wand2 size={18} />
            </div>
            <span className="text-[10px] font-bold leading-none">Voz / FX</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setHubOpen(false);
              setActiveDockTab('mixer');
            }}
            className={`flex flex-col items-center justify-center gap-0.5 rounded-lg transition-colors ${
              mobilePane === 'dock' && activeDockTab === 'mixer' && !hubOpen
                ? 'text-[#7ce838]'
                : 'text-[#8e99aa]'
            }`}
          >
            <div
              className={`px-3 py-1 rounded-full transition-colors ${
                mobilePane === 'dock' && activeDockTab === 'mixer' && !hubOpen
                  ? 'bg-[#7ce838]/18'
                  : ''
              }`}
            >
              <SlidersHorizontal size={18} />
            </div>
            <span className="text-[10px] font-bold leading-none">Mezcla</span>
          </button>

          <button
            type="button"
            onClick={() => setHubOpen((v) => !v)}
            className={`flex flex-col items-center justify-center gap-0.5 rounded-lg transition-colors ${
              hubOpen || isSecondaryActive ? 'text-white' : 'text-[#8e99aa]'
            }`}
          >
            <div
              className={`px-3 py-1 rounded-full transition-colors ${
                hubOpen || isSecondaryActive ? 'bg-white/14' : ''
              }`}
            >
              <LayoutGrid size={18} />
            </div>
            <span className="text-[10px] font-bold leading-none">Más</span>
          </button>
        </div>
      </nav>
    </>
  );
};
