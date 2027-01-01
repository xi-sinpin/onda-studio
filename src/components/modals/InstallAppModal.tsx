import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Download,
  ExternalLink,
  Laptop,
  Monitor,
  Smartphone,
  Terminal,
  X,
} from 'lucide-react';
import { useStudioStore } from '../../store/useStudioStore';
import {
  canPromptPwaInstall,
  isRunningAsDesktopApp,
  subscribePwaInstall,
  triggerPwaInstall,
} from '../../utils/pwaInstall';

const RELEASE_BASE =
  'https://github.com/xi-sinpin/onda-studio/releases/download/v2.0.0';
const RELEASES_LATEST =
  'https://github.com/xi-sinpin/onda-studio/releases/latest';

export const InstallAppModal: React.FC = () => {
  const open = useStudioStore((s) => s.showInstallModal);
  const setModal = useStudioStore((s) => s.setModal);
  const addToast = useStudioStore((s) => s.addToast);

  const [pwaReady, setPwaReady] = useState(() => canPromptPwaInstall());
  const isDesktop = isRunningAsDesktopApp();

  useEffect(() => {
    return subscribePwaInstall(() => setPwaReady(canPromptPwaInstall()));
  }, []);

  if (!open) return null;

  const handlePwaInstall = async () => {
    const ok = await triggerPwaInstall();
    if (ok) {
      addToast('¡Onda Studio instalado como app!', 'success');
      setModal('install', false);
    }
  };

  return (
    <div
      className="fixed inset-0 bg-black/75 backdrop-blur-sm z-50 flex items-center justify-center p-2.5 sm:p-4"
      onClick={() => setModal('install', false)}
    >
      <div
        className="w-full max-w-3xl max-h-[90dvh] flex flex-col overflow-hidden bg-[#20252d] border border-[#3a4352] rounded-2xl shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 sm:px-6 py-3 sm:py-4 bg-gradient-to-b from-[#2f3641] to-[#232831] border-b border-[#12151a] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-b from-[#ff9638] to-[#dc5606] border border-[#592302] flex items-center justify-center shadow-[0_2px_10px_rgba(255,122,26,0.4)]">
              <Download size={20} className="text-[#160a02]" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-white flex items-center gap-2">
                Descargar Onda Studio v2.0
                {isDesktop && (
                  <span className="px-2 py-0.5 rounded-full text-[9.5px] font-bold bg-[#7ce838]/20 text-[#9df564] border border-[#7ce838]/40 inline-flex items-center gap-1">
                    <CheckCircle2 size={10} /> Modo Escritorio Activo
                  </span>
                )}
              </h2>
              <p className="text-xs text-[#9ea8b8]">
                Instalador real de escritorio con motor de audio de baja latencia · 100% gratuito y sin registro
              </p>
            </div>
          </div>
          <button
            onClick={() => setModal('install', false)}
            className="p-1.5 rounded-lg text-[#9aa4b4] hover:text-white hover:bg-[#353d4a]"
          >
            <X size={18} />
          </button>
        </div>

        {/* Cards */}
        <div className="p-4 sm:p-5 overflow-y-auto grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {/* Primary: Windows 10/11 Setup .exe */}
          <div className="md:col-span-2 bg-gradient-to-br from-[#2a313c] to-[#1a1f26] border border-[#ff7a1a]/60 rounded-xl p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-[0_0_24px_rgba(255,122,26,0.12)]">
            <div className="flex items-start gap-3">
              <div className="w-11 h-11 rounded-xl bg-[#ff7a1a]/20 border border-[#ff7a1a]/45 flex items-center justify-center text-[#ff9138] shrink-0">
                <Monitor size={22} />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-extrabold text-white">
                    Windows 10 / 11 (64-bit) — Instalador Setup (.exe)
                  </span>
                  <span className="px-1.5 py-0.5 rounded bg-[#ff7a1a] text-[#140a02] text-[8.5px] font-extrabold uppercase">
                    Recomendado
                  </span>
                </div>
                <p className="text-[11px] text-[#b4becd] mt-0.5 leading-snug">
                  Asistente de instalación completo con acceso directo en el Escritorio, Menú Inicio, desinstalador y audio de baja latencia sin barras de navegador.
                </p>
              </div>
            </div>
            <div className="flex flex-col sm:items-end gap-1.5 shrink-0 w-full sm:w-auto">
              <a
                href={`${RELEASE_BASE}/Onda-Studio-Setup-2.0.0.exe`}
                target="_blank"
                rel="noopener noreferrer"
                className="daw-btn-primary px-4 py-2 rounded-lg text-xs font-extrabold text-[#160a02] flex items-center justify-center gap-1.5 whitespace-nowrap"
              >
                <Download size={14} /> Descargar .EXE
              </a>
              <a
                href={`${RELEASE_BASE}/Onda-Studio-2.0.0-win-portable.zip`}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[10.5px] font-semibold text-[#ffd0a6] hover:underline flex items-center gap-1 justify-center"
              >
                Versión Portable (.zip) <ExternalLink size={10} />
              </a>
            </div>
          </div>

          {/* Linux .deb & .AppImage */}
          <div className="bg-[#181c22] border border-[#2f3744] rounded-xl p-4 flex flex-col justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-lg bg-[#65cea0]/15 border border-[#65cea0]/40 flex items-center justify-center text-[#65cea0] shrink-0">
                <Terminal size={18} />
              </div>
              <div>
                <div className="text-xs font-bold text-white">Linux Desktop (x64)</div>
                <p className="text-[10.5px] text-[#98a2b2] mt-0.5">
                  Paquete nativo <code className="text-white">.deb</code> para Ubuntu/Debian/Mint y ejecutable universal <code className="text-white">.AppImage</code>.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <a
                href={`${RELEASE_BASE}/onda-studio_2.0.0_amd64.deb`}
                target="_blank"
                rel="noopener noreferrer"
                className="daw-btn flex-1 py-1.5 px-3 rounded-lg text-[11px] font-bold text-white flex items-center justify-center gap-1"
              >
                <Download size={12} /> .DEB
              </a>
              <a
                href={`${RELEASE_BASE}/Onda-Studio-2.0.0.AppImage`}
                target="_blank"
                rel="noopener noreferrer"
                className="daw-btn flex-1 py-1.5 px-3 rounded-lg text-[11px] font-bold text-[#8ef0c4] flex items-center justify-center gap-1"
              >
                <Download size={12} /> .AppImage
              </a>
            </div>
          </div>

          {/* PWA / macOS / Chrome / Edge */}
          <div className="bg-[#181c22] border border-[#2f3744] rounded-xl p-4 flex flex-col justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-lg bg-[#7ce838]/15 border border-[#7ce838]/40 flex items-center justify-center text-[#7ce838] shrink-0">
                {pwaReady ? <Laptop size={18} /> : <Smartphone size={18} />}
              </div>
              <div>
                <div className="text-xs font-bold text-white">
                  App Web Instantánea (PWA · macOS / PC)
                </div>
                <p className="text-[10.5px] text-[#98a2b2] mt-0.5 leading-snug">
                  {pwaReady
                    ? 'Tu navegador permite instalar Onda Studio en 1 clic (0 MB extra y funciona offline).'
                    : 'Chrome / Edge: tocá el ícono Instalar en la barra de direcciones. macOS Safari: Compartir → Agregar al Dock.'}
                </p>
              </div>
            </div>
            {pwaReady ? (
              <button
                onClick={handlePwaInstall}
                className="w-full py-1.5 rounded-lg bg-[#7ce838] hover:brightness-110 text-[#101a08] text-[11px] font-extrabold flex items-center justify-center gap-1.5"
              >
                <CheckCircle2 size={13} /> Instalar Ahora en 1 Clic
              </button>
            ) : (
              <a
                href={RELEASES_LATEST}
                target="_blank"
                rel="noopener noreferrer"
                className="daw-btn w-full py-1.5 rounded-lg text-[11px] font-semibold text-[#d0d8e4] flex items-center justify-center gap-1"
              >
                Ver todas las versiones en GitHub <ExternalLink size={11} />
              </a>
            )}
          </div>
        </div>

        <div className="px-6 py-2.5 bg-[#181c22] border-t border-[#12151a] text-[10px] text-[#838d9c] flex items-center justify-between gap-2">
          <span>
            Nota Windows: al ser un instalador independiente gratuito sin firma comercial, si sale SmartScreen elegí “Más información → Ejecutar de todas formas”.
          </span>
          <span className="font-mono text-[#7ce838] shrink-0">v2.0.0</span>
        </div>
      </div>
    </div>
  );
};
