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
    title: 'Transporte y Grabación',
    accent: '#F12C18',
    items: [
      { keys: ['Espacio'], label: 'Play / Pausa / Parar grabación (y guardar)' },
      { keys: ['Enter', 'Home'], label: 'Detener y volver al inicio (1.1.1)' },
      { keys: ['R'], label: 'Grabar (sobrescribe lo de abajo en la pista)' },
      { keys: ['L'], label: 'Activar / desactivar Loop' },
      { keys: ['K'], label: 'Activar / desactivar Metrónomo' },
      { keys: ['←', '→'], label: 'Mover playhead ±1 compás (Shift: ±1 beat)' },
    ],
  },
  {
    title: 'Pistas y Selección',
    accent: '#06B6D4',
    items: [
      { keys: ['↑', '↓'], label: 'Cambiar pista seleccionada' },
      { keys: ['Supr', '⌫'], label: 'Eliminar clip o pista seleccionada' },
      { keys: ['Shift', 'Supr'], label: 'Eliminar pista seleccionada directamente' },
      { keys: ['M'], label: 'Silenciar pista (Mute)' },
      { keys: ['Shift', 'S'], label: 'Solo en pista seleccionada' },
      { keys: ['A'], label: 'Armar pista para grabación' },
      { keys: ['I'], label: 'Monitoreo en vivo del micrófono' },
      { keys: ['Shift', 'N'], label: 'Añadir nueva pista' },
    ],
  },
  {
    title: 'Edición y Timeline',
    accent: '#F59E0B',
    items: [
      { keys: ['S'], label: 'Cortar clip en playhead / modo Cortar' },
      { keys: ['N'], label: 'Activar / desactivar Imán (Snap)' },
      { keys: ['Ctrl', 'D'], label: 'Duplicar clip o pista seleccionada' },
      { keys: ['Esc'], label: 'Soltar clip / salir de Cortar / cerrar modal' },
      { keys: ['+', '−'], label: 'Zoom horizontal de la línea de tiempo' },
    ],
  },
  {
    title: 'Proyecto e Instrumentos',
    accent: '#10B981',
    items: [
      { keys: ['Ctrl', 'Z'], label: 'Deshacer (incluye borrado y grabación)' },
      { keys: ['Ctrl', 'Shift', 'Z'], label: 'Rehacer (también Ctrl + Y)' },
      { keys: ['Ctrl', 'S'], label: 'Guardar proyecto local (IndexedDB)' },
      { keys: ['Z–M', 'Q–I'], label: 'Tocar notas (pestaña Instrumento / Sampler)' },
      { keys: ['?'], label: 'Mostrar / ocultar esta guía de atajos' },
    ],
  },
];

export const ShortcutsModal: React.FC = () => {
  const open = useStudioStore((s) => s.showShortcutsModal);
  const setModal = useStudioStore((s) => s.setModal);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 bg-black/75 backdrop-blur-sm z-50 flex items-center justify-center p-3"
      onClick={() => setModal('shortcuts', false)}
    >
      <div
        className="w-full max-w-3xl max-h-[90vh] overflow-y-auto bg-[#1A1A1E] border border-[#32323C] rounded-2xl shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-3 border-b border-[#2A2A30] flex items-center justify-between sticky top-0 bg-[#1A1A1E] z-10">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#F12C18]/20 text-[#F12C18] flex items-center justify-center border border-[#F12C18]/30">
              <Keyboard size={16} />
            </div>
            <div>
              <h2 className="text-sm font-bold text-white">Atajos de Teclado</h2>
              <p className="text-[11px] text-[#9A9AA6]">
                Al grabar sobre un clip existente se reemplaza automáticamente lo que está debajo (reversible con Ctrl+Z)
              </p>
            </div>
          </div>
          <button
            onClick={() => setModal('shortcuts', false)}
            className="p-1.5 rounded-lg text-[#9A9AA6] hover:text-white hover:bg-[#2A2A32]"
          >
            <X size={17} />
          </button>
        </div>

        <div className="p-4 grid grid-cols-1 md:grid-cols-2 gap-3">
          {GROUPS.map((group) => (
            <div
              key={group.title}
              className="bg-[#141418] border border-[#2A2A30] rounded-xl p-3 space-y-2"
            >
              <div className="flex items-center gap-2 border-b border-[#24242C] pb-1.5">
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
                    <span className="text-[#C4C4CE] leading-tight">{item.label}</span>
                    <div className="flex items-center gap-1 shrink-0">
                      {item.keys.map((k) => (
                        <kbd
                          key={k}
                          className="px-1.5 py-0.5 rounded bg-[#23232C] border border-[#383846] text-[10px] font-mono font-semibold text-white shadow-[0_1px_0_#0D0D10]"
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

        <div className="px-5 py-2.5 border-t border-[#2A2A30] flex items-center justify-between text-[10.5px] text-[#8E8E9A]">
          <span>
            Tip: podés también eliminar cualquier pista con clic derecho o el botón de papelera en su encabezado.
          </span>
          <button
            onClick={() => setModal('shortcuts', false)}
            className="px-4 py-1 rounded-lg text-xs font-bold bg-[#F12C18] hover:bg-[#FF3E29] text-white transition-colors"
          >
            Entendido
          </button>
        </div>
      </div>
    </div>
  );
};
