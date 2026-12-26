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
import { ShortcutsModal } from './components/modals/ShortcutsModal';
import { KEYBOARD_KEY_TO_SEMITONE } from './components/dock/VirtualInstrumentView';
import { useStudioStore } from './store/useStudioStore';
import { audioEngine } from './audio/AudioEngine';
import { saveProject } from './storage/projectDb';
import { getBeatsPerBar, snapBeat } from './utils/music';

const NON_TEXT_INPUT_TYPES = new Set([
  'range',
  'checkbox',
  'radio',
  'button',
  'submit',
  'reset',
  'color',
  'file',
]);

function App() {
  const countInRemaining = useStudioStore((s) => s.countInRemaining);
  const toasts = useStudioStore((s) => s.toasts);
  const removeToast = useStudioStore((s) => s.removeToast);

  // Global keyboard shortcuts + QWERTY playable instrument / sampler
  useEffect(() => {
    const heldKeys = new Map<string, number>();

    const isTextEditable = (target: EventTarget | null) => {
      if (!(target instanceof HTMLElement)) return false;
      if (target.isContentEditable) return true;
      const tag = target.tagName;
      if (tag === 'TEXTAREA' || tag === 'SELECT') return true;
      if (tag === 'INPUT') {
        const inputType = ((target as HTMLInputElement).type || 'text').toLowerCase();
        return !NON_TEXT_INPUT_TYPES.has(inputType);
      }
      return false;
    };

    const blurActiveButtonOrSlider = () => {
      const active = document.activeElement;
      if (active instanceof HTMLButtonElement) {
        active.blur();
      } else if (active instanceof HTMLInputElement && active.type === 'range') {
        active.blur();
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const store = useStudioStore.getState();

      // Always allow Escape to close modals first
      const hasOpenModal =
        store.showAddTrackModal ||
        store.showMasteringModal ||
        store.showProjectsModal ||
        store.showExportModal ||
        store.showAddFxModal ||
        store.showLatencyModal ||
        store.showShortcutsModal;

      if (e.key === 'Escape') {
        if (hasOpenModal) {
          e.preventDefault();
          store.closeAllModals();
          return;
        }
        if (isTextEditable(e.target)) return;
        if (store.toolMode === 'slice') {
          e.preventDefault();
          store.setToolMode('select');
          return;
        }
        if (store.selectedClipId) {
          e.preventDefault();
          store.setSelectedClip(null);
          return;
        }
        return;
      }

      if (isTextEditable(e.target)) return;

      // Shortcuts help modal toggle (? or F1)
      if (e.key === '?' || e.key === 'F1') {
        e.preventDefault();
        store.setModal('shortcuts', !store.showShortcutsModal);
        return;
      }

      // Space toggles Play / Pause / Stop recording (also allowed in Mastering modal)
      if (e.code === 'Space') {
        e.preventDefault();
        if (e.repeat) return;
        blurActiveButtonOrSlider();
        audioEngine.handleSpaceToggle();
        return;
      }

      // Block destructive / timeline shortcuts while a modal is open
      if (hasOpenModal) return;

      const lower = e.key.toLowerCase();

      // Ctrl/Cmd shortcuts
      if (e.ctrlKey || e.metaKey) {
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
        if (lower === 'd') {
          e.preventDefault();
          if (store.selectedClipId) {
            store.duplicateClip(store.selectedClipId);
          } else if (store.selectedTrackId) {
            store.duplicateTrack(store.selectedTrackId);
            store.addToast('Pista duplicada', 'info');
          }
          return;
        }
        return;
      }

      // Track & Clip deletion (Delete / Backspace)
      if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        if (e.shiftKey && store.selectedTrackId) {
          store.deleteTrack(store.selectedTrackId);
        } else if (store.selectedClipId) {
          store.deleteClip(store.selectedClipId);
        } else if (store.selectedTrackId) {
          store.deleteTrack(store.selectedTrackId);
        }
        return;
      }

      // Track navigation (Up / Down)
      if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        e.preventDefault();
        store.selectAdjacentTrack(e.key === 'ArrowUp' ? -1 : 1);
        return;
      }

      // Playhead stepping (Left / Right)
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault();
        const bpb = getBeatsPerBar(store.project.timeSignature);
        const step = e.shiftKey ? 1 : bpb;
        const delta = e.key === 'ArrowRight' ? step : -step;
        audioEngine.seek(Math.max(0, audioEngine.getCurrentBeat() + delta));
        return;
      }

      // Stop and return to 1.1.1 (Home or Enter when focus is not on a button/link)
      if (
        e.key === 'Home' ||
        (e.key === 'Enter' &&
          !(document.activeElement instanceof HTMLButtonElement) &&
          !(document.activeElement instanceof HTMLAnchorElement))
      ) {
        e.preventDefault();
        audioEngine.stop();
        return;
      }

      // Shift shortcuts (always available, even inside Instrument/Sampler tabs)
      if (e.shiftKey && !e.altKey) {
        if (lower === 's' && store.selectedTrackId) {
          e.preventDefault();
          store.toggleSolo(store.selectedTrackId);
          return;
        }
        if (lower === 'r' && store.selectedTrackId) {
          e.preventDefault();
          store.toggleArm(store.selectedTrackId);
          return;
        }
        if (lower === 'm' && store.selectedTrackId) {
          e.preventDefault();
          const tr = store.project.tracks.find((t) => t.id === store.selectedTrackId);
          if (tr && !tr.monitor) {
            audioEngine.ensureMicrophone();
          }
          store.toggleMonitor(store.selectedTrackId);
          return;
        }
        if (lower === 'n') {
          e.preventDefault();
          store.setModal('addTrack', true);
          return;
        }
      }

      // Determine whether musical QWERTY keyboard mode is active
      const selectedTrack = store.selectedTrackId
        ? store.project.tracks.find((t) => t.id === store.selectedTrackId)
        : undefined;
      const isPianoKeyboardActive =
        !store.dockCollapsed &&
        (store.activeDockTab === 'instrument' || store.activeDockTab === 'sampler') &&
        Boolean(selectedTrack && (selectedTrack.type === 'instrument' || selectedTrack.type === 'sampler'));

      // Live QWERTY playing ONLY when Instrument/Sampler dock tab is open and no modifiers pressed
      if (
        isPianoKeyboardActive &&
        selectedTrack &&
        !e.repeat &&
        !e.shiftKey &&
        !e.altKey &&
        lower in KEYBOARD_KEY_TO_SEMITONE
      ) {
        const midi =
          selectedTrack.type === 'sampler'
            ? 36 + (KEYBOARD_KEY_TO_SEMITONE[lower] % 16)
            : 60 + KEYBOARD_KEY_TO_SEMITONE[lower];
        heldKeys.set(lower, midi);
        audioEngine.triggerLiveNoteOn(selectedTrack.id, midi, 0.85);
        return;
      }

      if (e.altKey || e.shiftKey) return;

      // Single-key DAW shortcuts (active outside Instrument/Sampler QWERTY mode)
      if (!e.repeat) {
        if (lower === 'r') {
          audioEngine.toggleRecord();
          return;
        }
        if (lower === 'l') {
          const next = !store.project.loopEnabled;
          store.setLoop(next);
          store.addToast(next ? 'Loop activado' : 'Loop desactivado', 'info');
          return;
        }
        if (lower === 'k') {
          const next = !store.project.metronomeEnabled;
          store.setMetronome(next);
          store.addToast(next ? 'Metrónomo activado' : 'Metrónomo desactivado', 'info');
          return;
        }
        if (lower === 'm' && store.selectedTrackId) {
          store.toggleMute(store.selectedTrackId);
          return;
        }
        if (lower === 'a' && store.selectedTrackId) {
          store.toggleArm(store.selectedTrackId);
          return;
        }
        if (lower === 'i' && store.selectedTrackId) {
          const tr = store.project.tracks.find((t) => t.id === store.selectedTrackId);
          if (tr && !tr.monitor) {
            audioEngine.ensureMicrophone();
          }
          store.toggleMonitor(store.selectedTrackId);
          return;
        }
        if (lower === 's') {
          if (store.selectedClipId) {
            const beat = snapBeat(
              audioEngine.getCurrentBeat(),
              store.gridDivision,
              store.snapEnabled
            );
            store.sliceClipAtBeat(store.selectedClipId, beat);
          } else {
            store.setToolMode(store.toolMode === 'slice' ? 'select' : 'slice');
          }
          return;
        }
        if (lower === 'n') {
          const next = !store.snapEnabled;
          store.setSnapEnabled(next);
          store.addToast(next ? 'Snap activado' : 'Snap desactivado', 'info');
          return;
        }
      }

      if (e.key === '+' || e.key === '=') {
        e.preventDefault();
        store.setZoomX(store.zoomX + 10);
        return;
      }
      if (e.key === '-' || e.key === '_') {
        e.preventDefault();
        store.setZoomX(store.zoomX - 10);
        return;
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
      <ShortcutsModal />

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
      <div className="fixed top-[98px] right-4 z-[70] flex flex-col items-end gap-2 pointer-events-none">
        {toasts.map((t) => (
          <button
            key={t.id}
            onClick={() => removeToast(t.id)}
            className={`pointer-events-auto animate-toast-in flex items-center gap-2 text-left px-3.5 py-2 rounded-xl border shadow-[0_10px_28px_rgba(0,0,0,0.52)] text-xs font-semibold backdrop-blur-md transition-all ${
              t.kind === 'success'
                ? 'bg-[#10221c]/95 border-[#10B981]/50 text-[#7df0be]'
                : t.kind === 'error'
                  ? 'bg-[#291314]/95 border-[#F12C18]/65 text-[#ffa69c]'
                  : t.kind === 'warning'
                    ? 'bg-[#261e10]/95 border-[#F59E0B]/55 text-[#fde68a]'
                    : 'bg-[#1b1b24]/95 border-[#363644] text-[#f4f4f8]'
            }`}
          >
            <span
              className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                t.kind === 'success'
                  ? 'bg-[#10B981]'
                  : t.kind === 'error'
                    ? 'bg-[#F12C18]'
                    : t.kind === 'warning'
                      ? 'bg-[#F59E0B]'
                      : 'bg-[#8e8ea0]'
              }`}
            />
            <span>{t.message}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

export default App;
