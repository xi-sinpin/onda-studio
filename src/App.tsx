import { useEffect } from 'react';
import { TopBar } from './components/topbar/TopBar';
import { ArrangementView } from './components/timeline/ArrangementView';
import { BottomDock } from './components/dock/BottomDock';
import { AddTrackModal } from './components/modals/AddTrackModal';
import { MasteringModal } from './components/modals/MasteringModal';
import { ProjectManagerModal } from './components/modals/ProjectManagerModal';
import { ExportModal } from './components/modals/ExportModal';
import { AddFxModal } from './components/modals/AddFxModal';
import { LatencyFixModal } from './components/modals/LatencyFixModal';
import { KEYBOARD_KEY_TO_SEMITONE } from './components/dock/VirtualInstrumentView';
import { useStudioStore } from './store/useStudioStore';
import { audioEngine } from './audio/AudioEngine';
import { saveProject } from './storage/projectDb';
import { snapBeat } from './utils/music';

function App() {
  const countInRemaining = useStudioStore((s) => s.countInRemaining);
  const toasts = useStudioStore((s) => s.toasts);
  const removeToast = useStudioStore((s) => s.removeToast);

  // Global keyboard shortcuts + QWERTY playable instrument / sampler
  useEffect(() => {
    const heldKeys = new Map<string, number>();

    const isEditable = (target: EventTarget | null) => {
      if (!(target instanceof HTMLElement)) return false;
      const tag = target.tagName;
      return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (isEditable(e.target)) return;
      const store = useStudioStore.getState();

      // Ctrl/Cmd shortcuts
      if (e.ctrlKey || e.metaKey) {
        const lower = e.key.toLowerCase();
        if (lower === 'z' && !e.shiftKey) {
          e.preventDefault();
          store.undo();
          return;
        }
        if ((lower === 'z' && e.shiftKey) || lower === 'y') {
          e.preventDefault();
          store.redo();
          return;
        }
        if (lower === 's') {
          e.preventDefault();
          saveProject(store.project)
            .then(() => store.addToast('Proyecto guardado en IndexedDB', 'success'))
            .catch(() => store.addToast('Error al guardar', 'error'));
          return;
        }
        if (lower === 'd' && store.selectedClipId) {
          e.preventDefault();
          store.duplicateClip(store.selectedClipId);
          return;
        }
        return;
      }

      if (e.code === 'Space') {
        e.preventDefault();
        if (store.isPlaying) audioEngine.pause();
        else audioEngine.play();
        return;
      }

      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (store.selectedClipId) {
          e.preventDefault();
          store.deleteClip(store.selectedClipId);
        }
        return;
      }

      const lower = e.key.toLowerCase();
      if (lower === 's' && store.selectedClipId && !e.repeat && store.activeDockTab !== 'instrument') {
        const beat = snapBeat(
          audioEngine.getCurrentBeat(),
          store.gridDivision,
          store.snapEnabled
        );
        store.sliceClipAtBeat(store.selectedClipId, beat);
        return;
      }

      if (lower === 'r' && !e.repeat && store.activeDockTab !== 'instrument') {
        audioEngine.toggleRecord();
        return;
      }

      // Live QWERTY playing when on instrument/sampler track
      if (!e.repeat && lower in KEYBOARD_KEY_TO_SEMITONE && store.selectedTrackId) {
        const tr = store.project.tracks.find((t) => t.id === store.selectedTrackId);
        if (tr && (tr.type === 'instrument' || tr.type === 'sampler')) {
          const midi = tr.type === 'sampler' ? 36 + (KEYBOARD_KEY_TO_SEMITONE[lower] % 16) : 60 + KEYBOARD_KEY_TO_SEMITONE[lower];
          heldKeys.set(lower, midi);
          audioEngine.triggerLiveNoteOn(tr.id, midi, 0.85);
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const lower = e.key.toLowerCase();
      const midi = heldKeys.get(lower);
      if (midi !== undefined) {
        heldKeys.delete(lower);
        const trId = useStudioStore.getState().selectedTrackId;
        if (trId) audioEngine.triggerLiveNoteOff(trId, midi);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, []);

  return (
    <div className="h-screen w-screen flex flex-col bg-[#121214] text-[#F4F4F6] overflow-hidden">
      <TopBar />
      <ArrangementView />
      <BottomDock />

      {/* Modals */}
      <AddTrackModal />
      <MasteringModal />
      <ProjectManagerModal />
      <ExportModal />
      <AddFxModal />
      <LatencyFixModal />

      {/* Count-in visual overlay */}
      {countInRemaining > 0 && (
        <div className="fixed inset-0 bg-black/55 backdrop-blur-[2px] z-[60] flex flex-col items-center justify-center pointer-events-none">
          <div
            key={countInRemaining}
            className="text-9xl font-mono font-black text-[#F12C18] drop-shadow-[0_0_40px_rgba(241,44,24,0.65)] animate-countin-pop"
          >
            {countInRemaining}
          </div>
          <div className="text-sm font-bold tracking-widest uppercase text-white mt-2">
            Preparate para grabar...
          </div>
        </div>
      )}

      {/* Toast Notifications */}
      <div className="fixed bottom-4 right-4 z-[70] flex flex-col gap-2 pointer-events-none">
        {toasts.map((t) => (
          <button
            key={t.id}
            onClick={() => removeToast(t.id)}
            className={`pointer-events-auto text-left px-3.5 py-2 rounded-lg border shadow-2xl text-xs font-semibold backdrop-blur-md transition-all ${
              t.kind === 'success'
                ? 'bg-[#122620]/95 border-[#10B981]/60 text-[#6EE7B7]'
                : t.kind === 'error'
                  ? 'bg-[#2B1414]/95 border-[#F12C18]/70 text-[#FFA096]'
                  : t.kind === 'warning'
                    ? 'bg-[#292011]/95 border-[#F59E0B]/60 text-[#FDE68A]'
                    : 'bg-[#1B1B22]/95 border-[#383844] text-[#F4F4F6]'
            }`}
          >
            {t.message}
          </button>
        ))}
      </div>
    </div>
  );
}

export default App;
