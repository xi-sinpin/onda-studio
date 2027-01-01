import React, { useEffect, useState } from 'react';
import { Copy, FilePlus2, FolderOpen, Trash2, X } from 'lucide-react';
import { useStudioStore } from '../../store/useStudioStore';
import {
  deleteProject,
  duplicateProject,
  listProjects,
  loadProject,
  saveProject,
  type ProjectSummary,
} from '../../storage/projectDb';
import { audioEngine } from '../../audio/AudioEngine';

export const ProjectManagerModal: React.FC = () => {
  const open = useStudioStore((s) => s.showProjectsModal);
  const currentId = useStudioStore((s) => s.project.id);
  const setModal = useStudioStore((s) => s.setModal);
  const loadProjectData = useStudioStore((s) => s.loadProjectData);
  const resetNewProject = useStudioStore((s) => s.resetNewProject);
  const addToast = useStudioStore((s) => s.addToast);

  const [items, setItems] = useState<ProjectSummary[]>([]);
  const [loading, setLoading] = useState(false);

  const refresh = async () => {
    setLoading(true);
    try {
      const list = await listProjects();
      setItems(list);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open) refresh();
  }, [open]);

  if (!open) return null;

  const handleLoad = async (id: string) => {
    const ctx = await audioEngine.init();
    const data = await loadProject(id, ctx);
    if (!data) {
      addToast('No se encontró el proyecto', 'error');
      return;
    }
    audioEngine.stop();
    loadProjectData(data);
    setModal('projects', false);
    addToast(`Proyecto "${data.name}" cargado`, 'success');
  };

  const handleDuplicate = async (id: string) => {
    await duplicateProject(id);
    await refresh();
    addToast('Proyecto duplicado', 'success');
  };

  const handleDelete = async (id: string) => {
    await deleteProject(id);
    await refresh();
    addToast('Proyecto eliminado', 'info');
  };

  const handleSaveCurrent = async () => {
    await saveProject(useStudioStore.getState().project);
    await refresh();
    addToast('Proyecto actual guardado', 'success');
  };

  return (
    <div
      className="fixed inset-0 bg-black/75 backdrop-blur-sm z-50 flex items-center justify-center p-2.5 sm:p-4"
      onClick={() => setModal('projects', false)}
    >
      <div
        className="w-full max-w-xl max-h-[90dvh] flex flex-col bg-[#1A1A1E] border border-[#32323C] rounded-2xl shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 sm:px-6 py-3 sm:py-4 border-b border-[#2A2A30] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <FolderOpen size={18} className="text-[#F12C18] shrink-0" />
            <h2 className="text-sm sm:text-base font-bold text-white truncate">Proyectos Locales (IndexedDB)</h2>
          </div>
          <button
            onClick={() => setModal('projects', false)}
            className="p-1.5 rounded-lg text-[#9A9AA6] hover:text-white hover:bg-[#2A2A32] shrink-0"
          >
            <X size={18} />
          </button>
        </div>

        <div className="p-4 sm:p-5 overflow-y-auto space-y-4">
          <div className="flex flex-wrap gap-2">
            <button
              onClick={handleSaveCurrent}
              className="px-3.5 py-2 rounded-lg text-xs font-bold bg-[#F12C18] hover:bg-[#FF3E29] text-white"
            >
              Guardar proyecto actual
            </button>
            <button
              onClick={() => {
                audioEngine.stop();
                resetNewProject();
                setModal('projects', false);
                addToast('Nuevo proyecto creado', 'info');
              }}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-[#24242C] hover:bg-[#2F2F3A] text-white border border-[#343440]"
            >
              <FilePlus2 size={13} /> Nuevo proyecto
            </button>
          </div>

          <div className="max-h-72 overflow-y-auto space-y-2 pr-1">
            {loading && <div className="text-xs text-[#9A9AA6] py-6 text-center">Cargando...</div>}
            {!loading && items.length === 0 && (
              <div className="text-xs text-[#7A7A86] py-8 text-center border border-dashed border-[#2F2F38] rounded-xl">
                Aún no hay proyectos guardados localmente. Guardá el proyecto actual para conservar audios y presets en tu navegador.
              </div>
            )}
            {items.map((item) => (
              <div
                key={item.id}
                className={`flex items-center justify-between gap-3 p-3 rounded-xl border ${
                  item.id === currentId
                    ? 'bg-[#F12C18]/10 border-[#F12C18]/50'
                    : 'bg-[#222228] border-[#2E2E36]'
                }`}
              >
                <div className="min-w-0">
                  <div className="text-xs font-bold text-white truncate">{item.name}</div>
                  <div className="text-[10.5px] text-[#9A9AA6] font-mono mt-0.5">
                    {item.bpm} BPM · {item.key} {item.scale} · {item.trackCount} pistas ·{' '}
                    {new Date(item.updatedAt).toLocaleString('es-AR', {
                      day: '2-digit',
                      month: '2-digit',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    onClick={() => handleLoad(item.id)}
                    className="px-2.5 py-1 rounded bg-[#2E2E38] hover:bg-[#3B82F6] text-[11px] font-semibold text-white transition-colors"
                  >
                    Cargar
                  </button>
                  <button
                    onClick={() => handleDuplicate(item.id)}
                    title="Duplicar"
                    className="p-1.5 rounded text-[#9A9AA6] hover:text-white hover:bg-[#2E2E38]"
                  >
                    <Copy size={12} />
                  </button>
                  <button
                    onClick={() => handleDelete(item.id)}
                    title="Eliminar"
                    className="p-1.5 rounded text-[#9A9AA6] hover:text-[#FF5A4A] hover:bg-[#F12C18]/15"
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
