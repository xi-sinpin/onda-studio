import React from 'react';
import { Keyboard, X } from 'lucide-react';
import { useStudioStore } from '../../store/useStudioStore';

interface ShortcutItem {
  keys: string[];
  label: string;
}

interface ShortcutGroup {
  title: string;
  accent: string;
  items: ShortcutItem[];
}

const GROUPS: ShortcutGroup[] = [
  {
    title: 'Ventanas y Modo',
    accent: '#ff7a1a',
    items: [
      { keys: ['F5'], label: 'Ir a Playlist (Arreglos)' },
      { keys: ['F6'], label: 'Abrir Channel Rack (Step Sequencer)' },
      { keys: ['F7'], label: 'Abrir Piano Roll' },
      { keys: ['F8'], label: 'Mostrar / ocultar Explorador lateral' },
      { keys: ['F9'], label: 'Abrir Mezclador + Inspector FX' },
      { keys: ['Shift', 'L'], label: 'Alternar modo PAT / SONG' },
    ],
  },
  {
    title: 'Transporte y Grabación',
    accent: '#7ce838',
    items: [
      { keys: ['Espacio'], label: 'Play / Pausa / Parar grabación' },
      { keys: ['Enter', 'Home'], label: 'Detener y volver al inicio (1.1.1)' },
      { keys: ['R'], label: 'Grabar (sobrescribe la pista armada)' },
      { keys: ['L'], label: 'Activar / desactivar Loop' },
      { keys: ['K'], label: 'Activar / desactivar Metrónomo' },
      { keys: ['←', '→'], label: 'Mover playhead ±1 compás (Shift: ±1 beat)' },
    ],
  },
  {
    title: 'Edición Playlist y Piano Roll',
    accent: '#65cea0',
    items: [
      { keys: ['V'], label: 'Herramienta Mover / Selección' },
      { keys: ['B'], label: 'Herramienta Brocha / Pintar patrones' },
      { keys: ['S', 'C'], label: 'Cortar clip en playhead / modo Cortar' },
      { keys: ['Clic Der.'], label: 'Borrar clip, nota MIDI o paso al instante' },
      { keys: ['Ctrl', 'Rueda'], label: 'Zoom horizontal en el cursor' },
      { keys: ['Alt', 'Arrastrar'], label: 'Desplazar vista (o clic medio)' },
    ],
  },
  {
    title: 'Pistas y Proyecto',
    accent: '#06b6d4',
    items: [
      { keys: ['↑', '↓'], label: 'Cambiar pista seleccionada' },
      { keys: ['Supr', '⌫'], label: 'Eliminar clip, nota o pista seleccionada' },
      { keys: ['M'], label: 'Silenciar pista (Mute LED)' },
      { keys: ['Ctrl', 'D'], label: 'Duplicar clip o pista seleccionada' },
      { keys: ['Ctrl', 'Z'], label: 'Deshacer (Ctrl+Shift+Z rehacer)' },
      { keys: ['Ctrl', 'S'], label: 'Guardar proyecto local (IndexedDB)' },
    ],
  },
];

export const ShortcutsModal: React.FC = () => {
  const open = useStudioStore((s) => s.showShortcutsModal);
  const setModal = useStudioStore((s) => s.setModal);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 bg-black/75 backdrop-blur-sm z-50 flex items-center justify-center p-2.5 sm:p-3"
      onClick={() => setModal('shortcuts', false)}
    >
      <div
        className="w-full max-w-3xl max-h-[90dvh] overflow-y-auto bg-[#20252d] border border-[#3a4352] rounded-2xl shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-3 bg-gradient-to-b from-[#2f3641] to-[#232831] border-b border-[#12151a] flex items-center justify-between sticky top-0 z-10">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#ff7a1a]/20 text-[#ff9138] flex items-center justify-center border border-[#ff7a1a]/40">
              <Keyboard size={16} />
            </div>
            <div>
              <h2 className="text-sm font-bold text-white">Atajos de Teclado</h2>
              <p className="text-[11px] text-[#9ea8b8]">
                Control rápido estilo estudio · Z–M / Q–I tocan notas en Instrumento y Sampler
              </p>
            </div>
          </div>
          <button
            onClick={() => setModal('shortcuts', false)}
            className="p-1.5 rounded-lg text-[#9aa4b4] hover:text-white hover:bg-[#353d4a]"
          >
            <X size={17} />
          </button>
        </div>

        <div className="p-4 grid grid-cols-1 md:grid-cols-2 gap-3">
          {GROUPS.map((group) => (
            <div
              key={group.title}
              className="bg-[#181c22] border border-[#2d3542] rounded-xl p-3 space-y-2"
            >
              <div className="flex items-center gap-2 border-b border-[#252c38] pb-1.5">
                <span
                  className="w-2 h-2 rounded-full"
                  style={{ backgroundColor: group.accent }}
                />
                <h3 className="text-xs font-bold text-white">{group.title}</h3>
              </div>
              <div className="space-y-1.5">
                {group.items.map((item) => (
                  <div
                    key={item.label}
                    className="flex items-center justify-between gap-2 text-[11px]"
                  >
                    <span className="text-[#c7d0dd] leading-tight">{item.label}</span>
                    <div className="flex items-center gap-1 shrink-0">
                      {item.keys.map((k) => (
                        <kbd
                          key={k}
                          className="px-1.5 py-0.5 rounded bg-[#28303b] border border-[#3e4858] text-[9.5px] font-mono font-semibold text-white shadow-[0_1px_0_#0e1116]"
                        >
                          {k}
                        </kbd>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>

        <div className="px-5 py-2.5 border-t border-[#12151a] flex items-center justify-between text-[10.5px] text-[#8d97a6]">
          <span>
            Tip: podés pintar bloques arrastrando con <b className="text-white">B</b> y borrarlos con clic derecho.
          </span>
          <button
            onClick={() => setModal('shortcuts', false)}
            className="daw-btn-primary px-4 py-1 rounded-lg text-xs font-extrabold text-[#160a02]"
          >
            Entendido
          </button>
        </div>
      </div>
    </div>
  );
};
