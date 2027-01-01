import { useEffect } from 'react';
import { TopBar } from './components/topbar/TopBar';
import { SideBrowser } from './components/browser/SideBrowser';
import { ArrangementView } from './components/timeline/ArrangementView';
import { BottomDock } from './components/dock/BottomDock';
import { AddTrackModal } from './components/modals/AddTrackModal';
import { MasteringModal } from './components/modals/MasteringModal';
import { ProjectManagerModal } from './components/modals/ProjectManagerModal';
import { ExportModal } from './components/modals/ExportModal';
import { AddFxModal } from './components/modals/AddFxModal';
import { LatencyFixModal } from './components/modals/LatencyFixModal';
import { ShortcutsModal } from './components/modals/ShortcutsModal';
import { InstallAppModal } from './components/modals/InstallAppModal';
import { MobileNavBar } from './components/mobile/MobileNavBar';
import { KEYBOARD_KEY_TO_SEMITONE } from './components/dock/VirtualInstrumentView';
import { useStudioStore } from './store/useStudioStore';
import { useIsMobile } from './hooks/useIsMobile';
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
  const browserOpen = useStudioStore((s) => s.browserOpen);
  const dockMaximized = useStudioStore((s) => s.dockMaximized);
  const mobilePane = useStudioStore((s) => s.mobilePane);
  const isMobile = useIsMobile();

  const anyModalOpen = useStudioStore(
    (s) =>
      s.showAddTrackModal ||
      s.showMasteringModal ||
      s.showProjectsModal ||
      s.showExportModal ||
      s.showAddFxModal ||
      s.showLatencyModal ||
      s.showShortcutsModal ||
      s.showInstallModal
  );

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

      const hasOpenModal =
        store.showAddTrackModal ||
        store.showMasteringModal ||
        store.showProjectsModal ||
        store.showExportModal ||
        store.showAddFxModal ||
        store.showLatencyModal ||
        store.showShortcutsModal ||
        store.showInstallModal;

      if (e.key === 'Escape') {
        if (hasOpenModal) {
          e.preventDefault();
          store.closeAllModals();
          return;
        }
        if (isTextEditable(e.target)) return;
        if (store.toolMode !== 'select') {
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

      // Window switcher F5-F9
      if (e.key === 'F5') {
        e.preventDefault();
        store.setDockMaximized(false);
        return;
      }
      if (e.key === 'F6') {
        e.preventDefault();
        store.setActiveDockTab('channel-rack');
        return;
      }
      if (e.key === 'F7') {
        e.preventDefault();
        store.setActiveDockTab('editor');
        return;
      }
      if (e.key === 'F8') {
        e.preventDefault();
        store.setBrowserOpen(!store.browserOpen);
        return;
      }
      if (e.key === 'F9') {
        e.preventDefault();
        store.setActiveDockTab('mixer');
        return;
      }

      if (e.key === '?' || e.key === 'F1') {
        e.preventDefault();
        store.setModal('shortcuts', !store.showShortcutsModal);
        return;
      }

      if (e.code === 'Space') {
        e.preventDefault();
        if (e.repeat) return;
        blurActiveButtonOrSlider();
        audioEngine.handleSpaceToggle();
        return;
      }

      if (hasOpenModal) return;

      const lower = e.key.toLowerCase();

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

      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (
          e.target instanceof HTMLInputElement &&
          NON_TEXT_INPUT_TYPES.has((e.target.type || '').toLowerCase())
        ) {
          return;
        }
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

      if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        e.preventDefault();
        store.selectAdjacentTrack(e.key === 'ArrowUp' ? -1 : 1);
        return;
      }

      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault();
        const bpb = getBeatsPerBar(store.project.timeSignature);
        const step = e.shiftKey ? 1 : bpb;
        const delta = e.key === 'ArrowRight' ? step : -step;
        audioEngine.seek(Math.max(0, audioEngine.getCurrentBeat() + delta));
        return;
      }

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

      if (e.shiftKey && !e.altKey) {
        if (lower === 'l') {
          e.preventDefault();
          const next = store.transportMode === 'pattern' ? 'song' : 'pattern';
          store.setTransportMode(next);
          store.addToast(next === 'pattern' ? 'Modo PAT (Channel Rack)' : 'Modo SONG (Playlist)', 'info');
          return;
        }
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

      const selectedTrack = store.selectedTrackId
        ? store.project.tracks.find((t) => t.id === store.selectedTrackId)
        : undefined;
      const isPianoKeyboardActive =
        !store.dockCollapsed &&
        (store.activeDockTab === 'instrument' || store.activeDockTab === 'sampler') &&
        Boolean(selectedTrack && (selectedTrack.type === 'instrument' || selectedTrack.type === 'sampler'));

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

      if (!e.repeat) {
        if (lower === 'v' || lower === '1') {
          store.setToolMode('select');
          store.setHintText('Herramienta Mover (V)');
          return;
        }
        if (lower === 'b') {
          const next = store.toolMode === 'paint' ? 'select' : 'paint';
          store.setToolMode(next);
          store.setHintText(next === 'paint' ? 'Herramienta Pintar (B)' : 'Herramienta Mover (V)');
          return;
        }
        if (lower === 'c') {
          store.setToolMode(store.toolMode === 'slice' ? 'select' : 'slice');
          return;
        }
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
    <div className="h-[100dvh] w-full flex flex-col bg-[#181c22] text-[#eef1f5] overflow-hidden">
      <TopBar />

      {isMobile ? (
        <>
          <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
            <div
              className={
                mobilePane === 'playlist'
                  ? 'flex-1 flex flex-col min-h-0 overflow-hidden'
                  : 'hidden'
              }
            >
              <ArrangementView />
            </div>
            {mobilePane === 'browser' && <SideBrowser fullWidth />}
            {mobilePane === 'dock' && <BottomDock mobileFullHeight />}
          </div>
          <MobileNavBar />
        </>
      ) : (
        <>
          {!dockMaximized && (
            <div className="flex-1 flex min-h-0 overflow-hidden">
              {browserOpen && <SideBrowser />}
              <ArrangementView />
            </div>
          )}
          <BottomDock />
        </>
      )}

      {/* Modals */}
      <AddTrackModal />
      <MasteringModal />
      <ProjectManagerModal />
      <ExportModal />
      <AddFxModal />
      <LatencyFixModal />
      <ShortcutsModal />
      <InstallAppModal />

      {/* Count-in overlay */}
      {countInRemaining > 0 && (
        <div className="fixed inset-0 bg-black/55 backdrop-blur-[2px] z-[60] flex flex-col items-center justify-center pointer-events-none">
          <div
            key={countInRemaining}
            className="text-9xl font-mono font-black text-[#ff7a1a] drop-shadow-[0_0_40px_rgba(255,122,26,0.7)] animate-countin-pop"
          >
            {countInRemaining}
          </div>
          <div className="text-sm font-bold tracking-widest uppercase text-white mt-2">
            Preparate para grabar...
          </div>
        </div>
      )}

      {/* Toast Notifications (automatically move to bottom-right when a modal is open so they never cover close buttons) */}
      <div
        className={`fixed flex flex-col gap-2 pointer-events-none ${
          isMobile
            ? anyModalOpen
              ? 'left-3 right-3 bottom-4 items-center z-[90]'
              : 'left-3 right-3 bottom-[70px] items-center z-[80]'
            : anyModalOpen
              ? 'right-4 bottom-4 items-end z-[90]'
              : 'right-4 top-[102px] items-end z-[70]'
        }`}
      >
        {toasts.map((t) => (
          <button
            key={t.id}
            onClick={() => removeToast(t.id)}
            className={`pointer-events-auto animate-toast-in flex items-center gap-2 text-left px-3 py-1.5 rounded-lg border shadow-[0_10px_28px_rgba(0,0,0,0.55)] text-[11.5px] font-semibold backdrop-blur-md transition-all max-w-full ${
              t.kind === 'success'
                ? 'bg-[#132418]/95 border-[#7ce838]/55 text-[#a9f578]'
                : t.kind === 'error'
                  ? 'bg-[#2a1514]/95 border-[#ff3b30]/65 text-[#ffaaa4]'
                  : t.kind === 'warning'
                    ? 'bg-[#2b2011]/95 border-[#ff9138]/60 text-[#ffd399]'
                    : 'bg-[#232831]/95 border-[#3d4656] text-[#f0f3f7]'
            }`}
          >
            <span
              className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                t.kind === 'success'
                  ? 'bg-[#7ce838]'
                  : t.kind === 'error'
                    ? 'bg-[#ff3b30]'
                    : t.kind === 'warning'
                      ? 'bg-[#ff9138]'
                      : 'bg-[#8e99a8]'
              }`}
            />
            <span className="truncate">{t.message}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

export default App;
