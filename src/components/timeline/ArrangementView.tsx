import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Check,
  Copy,
  Drum,
  GitBranch,
  Keyboard,
  Loader2,
  Magnet,
  Mic,
  MonitorDown,
  MousePointer2,
  Music2,
  Navigation,
  Paintbrush,
  Piano,
  Plus,
  RotateCcw,
  Scissors,
  Trash2,
  Upload,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useStudioStore } from '../../store/useStudioStore';
import { useIsMobile } from '../../hooks/useIsMobile';
import { audioEngine } from '../../audio/AudioEngine';
import { audioBufferRegistry, decodeAudioFile } from '../../audio/AudioBufferRegistry';
import {
  analyzeAudioBufferTempoAndKey,
  formatMusicalKeyEs,
  formatMusicalKeyShort,
} from '../../audio/analysis/BeatAnalyzer';
import {
  GRID_DIVISIONS,
  clamp,
  getBeatsPerBar,
  secondsToBeats,
  snapBeat,
  uid,
} from '../../utils/music';
import type { GridDivision } from '../../types/studio';
import { TrackHeader } from '../tracks/TrackHeader';
import { AutomationLaneCanvas, AutomationLaneHeader } from './AutomationLane';
import { Ruler } from './Ruler';
import { ClipView } from './ClipView';

export const ArrangementView: React.FC = () => {
  const isMobile = useIsMobile();
  const project = useStudioStore((s) => s.project);
  const selectedTrackId = useStudioStore((s) => s.selectedTrackId);
  const selectedClipId = useStudioStore((s) => s.selectedClipId);
  const snapEnabled = useStudioStore((s) => s.snapEnabled);
  const gridDivision = useStudioStore((s) => s.gridDivision);
  const zoomX = useStudioStore((s) => s.zoomX);
  const zoomY = useStudioStore((s) => s.zoomY);
  const toolMode = useStudioStore((s) => s.toolMode);
  const beatAnalysisBanner = useStudioStore((s) => s.beatAnalysisBanner);
  const setSnapEnabled = useStudioStore((s) => s.setSnapEnabled);
  const setGridDivision = useStudioStore((s) => s.setGridDivision);
  const setZoomX = useStudioStore((s) => s.setZoomX);
  const setZoomY = useStudioStore((s) => s.setZoomY);
  const setToolMode = useStudioStore((s) => s.setToolMode);
  const setSelectedClip = useStudioStore((s) => s.setSelectedClip);
  const setSelectedTrack = useStudioStore((s) => s.setSelectedTrack);
  const setModal = useStudioStore((s) => s.setModal);
  const setMobilePane = useStudioStore((s) => s.setMobilePane);
  const addTrack = useStudioStore((s) => s.addTrack);
  const duplicateTrack = useStudioStore((s) => s.duplicateTrack);
  const deleteTrack = useStudioStore((s) => s.deleteTrack);
  const addClip = useStudioStore((s) => s.addClip);
  const updateClip = useStudioStore((s) => s.updateClip);
  const duplicateClip = useStudioStore((s) => s.duplicateClip);
  const makeClipUnique = useStudioStore((s) => s.makeClipUnique);
  const deleteClip = useStudioStore((s) => s.deleteClip);
  const sliceClipAtBeat = useStudioStore((s) => s.sliceClipAtBeat);
  const pushHistory = useStudioStore((s) => s.pushHistory);
  const setActiveDockTab = useStudioStore((s) => s.setActiveDockTab);
  const setHintText = useStudioStore((s) => s.setHintText);
  const applyBeatAnalysis = useStudioStore((s) => s.applyBeatAnalysis);
  const setBeatAnalysisBanner = useStudioStore((s) => s.setBeatAnalysisBanner);
  const addToast = useStudioStore((s) => s.addToast);
  const isRecording = useStudioStore((s) => s.isRecording);
  const isPreRolling = useStudioStore((s) => s.isPreRolling);
  const preRollRemainingSec = useStudioStore((s) => s.preRollRemainingSec);
  const preRollPunchBeat = useStudioStore((s) => s.preRollPunchBeat);
  const muteRecordedTrackWhileRecording = useStudioStore(
    (s) => s.muteRecordedTrackWhileRecording
  );

  const [dragOverTrackId, setDragOverTrackId] = useState<string | null>(null);
  const [isDraggingEmpty, setIsDraggingEmpty] = useState(false);
  const [analyzingFileName, setAnalyzingFileName] = useState<string | null>(null);
  const [followPlayhead, setFollowPlayhead] = useState(false);
  const playheadRef = useRef<HTMLDivElement | null>(null);
  const recPreviewRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const headersScrollRef = useRef<HTMLDivElement | null>(null);
  const timelineScrollRef = useRef<HTMLDivElement | null>(null);
  const paintingTrackRef = useRef<string | null>(null);
  const followRef = useRef(followPlayhead);
  followRef.current = followPlayhead;

  const headerWidth = isMobile ? 144 : 224;
  const bpb = getBeatsPerBar(project.timeSignature);
  const trackHeight = Math.round((isMobile ? 86 : 78) * zoomY);

  const totalBeats = useMemo(() => {
    let maxB = Math.max(48, project.loopEndBeat + 16);
    for (const c of project.clips) {
      maxB = Math.max(maxB, c.startBeat + c.durationBeats + 16);
    }
    return Math.ceil(maxB / bpb) * bpb;
  }, [project.clips, project.loopEndBeat, bpb]);

  const timelineWidth = Math.max(800, totalBeats * zoomX);
  const selectedClip = project.clips.find((c) => c.id === selectedClipId) || null;
  const selectedTrack = project.tracks.find((t) => t.id === selectedTrackId) || null;

  // Auto-scroll selected track header into view when navigating with Up/Down arrows
  useEffect(() => {
    if (!selectedTrackId || !headersScrollRef.current) return;
    const el = headersScrollRef.current.querySelector(
      `[data-track-header="${selectedTrackId}"]`
    );
    if (el instanceof HTMLElement) {
      el.scrollIntoView({ block: 'nearest' });
    }
  }, [selectedTrackId]);

  // 60fps direct transform playhead movement + live recording clip preview
  useEffect(() => {
    const move = (beat: number) => {
      if (playheadRef.current) {
        playheadRef.current.style.transform = `translate3d(${Math.max(0, beat) * zoomX}px, 0, 0)`;
      }
      if (followRef.current && useStudioStore.getState().isPlaying && timelineScrollRef.current) {
        const el = timelineScrollRef.current;
        const px = beat * zoomX;
        if (px > el.scrollLeft + el.clientWidth * 0.85) {
          el.scrollLeft = Math.max(0, px - el.clientWidth * 0.15);
        } else if (px < el.scrollLeft) {
          el.scrollLeft = Math.max(0, px - 24);
        }
      }
      const rec = audioEngine.getRecordingState();
      if (rec.isRecording) {
        const leftPx = rec.startBeat * zoomX;
        const widthPx = Math.max(6, (beat - rec.startBeat) * zoomX);
        rec.trackIds.forEach((trId) => {
          const el = recPreviewRefs.current.get(trId);
          if (el) {
            el.style.left = `${leftPx}px`;
            el.style.width = `${widthPx}px`;
          }
        });
      }
    };
    move(useStudioStore.getState().playheadBeat);
    const unsubEngine = audioEngine.subscribePlayhead((beat) => move(beat));
    const unsubStore = useStudioStore.subscribe((state, prev) => {
      if (state.playheadBeat !== prev.playheadBeat) move(state.playheadBeat);
    });
    return () => {
      unsubEngine();
      unsubStore();
    };
  }, [zoomX]);

  // Ctrl + Wheel cursor-anchored horizontal zoom + global brush release
  useEffect(() => {
    const el = timelineScrollRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const state = useStudioStore.getState();
      const rect = el.getBoundingClientRect();
      const cursorX = e.clientX - rect.left;
      const anchorBeat = (el.scrollLeft + cursorX) / state.zoomX;
      const nextZoom = clamp(state.zoomX + (e.deltaY < 0 ? 12 : -12), 16, 180);
      state.setZoomX(nextZoom);
      el.scrollLeft = Math.max(0, anchorBeat * nextZoom - cursorX);
    };
    const onUp = () => {
      paintingTrackRef.current = null;
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    window.addEventListener('pointerup', onUp);
    return () => {
      el.removeEventListener('wheel', onWheel);
      window.removeEventListener('pointerup', onUp);
    };
  }, []);

  const handleTimelinePanPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button === 1 || (e.button === 0 && e.altKey)) {
      const el = timelineScrollRef.current;
      if (!el) return;
      e.preventDefault();
      e.stopPropagation();
      const sx = e.clientX;
      const sy = e.clientY;
      const sl = el.scrollLeft;
      const st = el.scrollTop;
      const onMove = (ev: PointerEvent) => {
        el.scrollLeft = Math.max(0, sl - (ev.clientX - sx));
        el.scrollTop = Math.max(0, st - (ev.clientY - sy));
      };
      const onUp = () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
      };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    }
  };

  const paintClipAt = (trackId: string, clientX: number, firstInStroke: boolean) => {
    const el = timelineScrollRef.current;
    if (!el) return;
    const fresh = useStudioStore.getState();
    const tr = fresh.project.tracks.find((t) => t.id === trackId);
    if (!tr) return;
    const rect = el.getBoundingClientRect();
    const relBeat = Math.max(0, (clientX - rect.left + el.scrollLeft) / fresh.zoomX);
    const paintLen =
      tr.type === 'drums'
        ? (tr.drumMachine.stepCount || 16) * 0.25
        : bpb;
    const slotBeat = Math.floor(relBeat / paintLen) * paintLen;
    const overlaps = fresh.project.clips.some(
      (c) =>
        c.trackId === trackId &&
        c.startBeat < slotBeat + paintLen - 0.05 &&
        c.startBeat + c.durationBeats > slotBeat + 0.05
    );
    if (overlaps) return;
    if (firstInStroke) pushHistory();
    if (tr.type === 'drums') {
      const pat = tr.drumMachine.activePattern;
      addClip({
        id: uid('clip'),
        trackId,
        name: `Patrón ${pat}`,
        type: 'drum',
        startBeat: slotBeat,
        durationBeats: paintLen,
        offsetSec: 0,
        loopLengthBeats: paintLen,
        gainDb: 0,
        fadeInSec: 0,
        fadeOutSec: 0,
        drumPatternId: pat,
      });
    } else if (tr.type === 'instrument' || tr.type === 'sampler') {
      addClip({
        id: uid('clip'),
        trackId,
        name: `${tr.name} MIDI`,
        type: 'midi',
        startBeat: slotBeat,
        durationBeats: paintLen,
        offsetSec: 0,
        loopLengthBeats: 0,
        gainDb: 0,
        fadeInSec: 0,
        fadeOutSec: 0,
        notes: [],
      });
    }
  };

  // Keep left Track Headers scroll synced vertically with Timeline scroll
  const syncVerticalScroll = (source: 'headers' | 'timeline') => {
    const h = headersScrollRef.current;
    const t = timelineScrollRef.current;
    if (!h || !t) return;
    if (source === 'timeline') h.scrollTop = t.scrollTop;
    else t.scrollTop = h.scrollTop;
  };

  // Unified audio import with real DSP BPM + musical key auto-detection
  const importAudioFile = async (
    file: File,
    opts: { targetTrackId?: string; dropBeat?: number; usePlayhead?: boolean }
  ) => {
    const cleanName = file.name.replace(/\.[^.]+$/, '');
    setAnalyzingFileName(file.name);
    try {
      const ctx = await audioEngine.init();
      const arrBuf = await file.arrayBuffer();
      const audioBuf = await decodeAudioFile(ctx, arrBuf);
      const analysis = await analyzeAudioBufferTempoAndKey(audioBuf);

      const bufId = uid('aud');
      audioBufferRegistry.set(bufId, audioBuf);

      // Always read fresh state after async decoding/analysis
      const fresh = useStudioStore.getState();
      const hadExistingClips = fresh.project.clips.length > 0;
      const wasEmptyWorkspace = fresh.project.tracks.length === 0;
      const currentBpb = getBeatsPerBar(fresh.project.timeSignature);

      const startBeat = wasEmptyWorkspace
        ? 0
        : opts.usePlayhead
          ? snapBeat(fresh.playheadBeat, fresh.gridDivision, fresh.snapEnabled)
          : opts.dropBeat ?? 0;

      const hasReliableBpm = analysis.bpmConfidence >= 0.12;
      const hasReliableKey = analysis.hasHarmonicContent && analysis.keyConfidence >= 0.15;

      let trackId = opts.targetTrackId;
      if (trackId && !fresh.project.tracks.some((t) => t.id === trackId)) {
        trackId = undefined;
      }
      if (!trackId && opts.usePlayhead) {
        const selTrack = fresh.project.tracks.find((t) => t.id === fresh.selectedTrackId);
        if (selTrack && ['voice', 'guitar', 'bass'].includes(selTrack.type)) {
          trackId = selTrack.id;
        }
      }

      const clipId = uid('clip');

      if (!hadExistingClips) {
        const previous = {
          bpm: fresh.project.bpm,
          key: fresh.project.key,
          scale: fresh.project.scale,
          loopEndBeat: fresh.project.loopEndBeat,
        };
        const nextBpm = hasReliableBpm ? analysis.bpm : fresh.project.bpm;
        const nextKey = hasReliableKey ? analysis.key : fresh.project.key;
        const nextScale = hasReliableKey ? analysis.scale : fresh.project.scale;
        const durBeats = Math.max(0.5, secondsToBeats(audioBuf.duration, nextBpm));
        const suggestedLoopEnd =
          durBeats >= currentBpb * 2
            ? clamp(Math.round(durBeats / currentBpb) * currentBpb, currentBpb * 4, currentBpb * 64)
            : fresh.project.loopEndBeat;

        // Apply project BPM/Key/Loop before inserting clip so clip beats align to grid
        fresh.applyBeatAnalysis(
          { bpm: nextBpm, key: nextKey, scale: nextScale, loopEndBeat: suggestedLoopEnd },
          true
        );

        if (!trackId) {
          trackId = useStudioStore
            .getState()
            .addTrack('voice', cleanName, { autoArm: false }).id;
        }

        useStudioStore.getState().addClip({
          id: clipId,
          trackId,
          name: cleanName,
          type: 'audio',
          startBeat,
          durationBeats: durBeats,
          offsetSec: 0,
          loopLengthBeats: 0,
          gainDb: 0,
          fadeInSec: 0,
          fadeOutSec: 0,
          audioBufferId: bufId,
          detectedBpm: analysis.bpm,
          detectedKey: analysis.key,
          detectedScale: analysis.scale,
          detectedBpmConfidence: analysis.bpmConfidence,
          detectedKeyConfidence: analysis.keyConfidence,
        });

        useStudioStore.getState().setBeatAnalysisBanner({
          clipId,
          clipName: cleanName,
          detectedBpm: analysis.bpm,
          detectedKey: analysis.key,
          detectedScale: analysis.scale,
          bpmConfidence: analysis.bpmConfidence,
          keyConfidence: analysis.keyConfidence,
          hasHarmonicContent: analysis.hasHarmonicContent,
          applied: hasReliableBpm || hasReliableKey,
          previous,
        });

        if (hasReliableBpm && hasReliableKey) {
          fresh.addToast(
            `Beat ajustado: ${nextBpm} BPM · ${formatMusicalKeyEs(nextKey, nextScale)}`,
            'success'
          );
        } else if (hasReliableBpm) {
          fresh.addToast(`Tempo ajustado automáticamente: ${nextBpm} BPM`, 'success');
        } else if (hasReliableKey) {
          fresh.addToast(
            `Tonalidad ajustada automáticamente: ${formatMusicalKeyEs(nextKey, nextScale)}`,
            'success'
          );
        } else {
          fresh.addToast(`Audio "${file.name}" importado`, 'success');
        }
      } else {
        const durBeats = Math.max(0.5, secondsToBeats(audioBuf.duration, fresh.project.bpm));
        if (!trackId) {
          trackId = useStudioStore
            .getState()
            .addTrack('voice', cleanName, { autoArm: false }).id;
        }

        useStudioStore.getState().addClip({
          id: clipId,
          trackId,
          name: cleanName,
          type: 'audio',
          startBeat,
          durationBeats: durBeats,
          offsetSec: 0,
          loopLengthBeats: 0,
          gainDb: 0,
          fadeInSec: 0,
          fadeOutSec: 0,
          audioBufferId: bufId,
          detectedBpm: analysis.bpm,
          detectedKey: analysis.key,
          detectedScale: analysis.scale,
          detectedBpmConfidence: analysis.bpmConfidence,
          detectedKeyConfidence: analysis.keyConfidence,
        });

        useStudioStore.getState().setBeatAnalysisBanner({
          clipId,
          clipName: cleanName,
          detectedBpm: analysis.bpm,
          detectedKey: analysis.key,
          detectedScale: analysis.scale,
          bpmConfidence: analysis.bpmConfidence,
          keyConfidence: analysis.keyConfidence,
          hasHarmonicContent: analysis.hasHarmonicContent,
          applied: false,
        });

        const keyTag = hasReliableKey
          ? ` · ${formatMusicalKeyShort(analysis.key, analysis.scale)}`
          : '';
        fresh.addToast(`Audio "${file.name}" importado (${analysis.bpm} BPM${keyTag})`, 'success');
      }
    } catch (err) {
      console.error(err);
      useStudioStore.getState().addToast(`No se pudo decodificar "${file.name}"`, 'error');
    } finally {
      setAnalyzingFileName(null);
    }
  };

  const handleFileDrop = async (e: React.DragEvent<HTMLDivElement>, targetTrackId?: string) => {
    e.preventDefault();
    e.stopPropagation();
    setDragOverTrackId(null);
    setIsDraggingEmpty(false);

    const files = Array.from(e.dataTransfer.files).filter(
      (f) => /\.(wav|mp3|ogg|flac|m4a|webm)$/i.test(f.name) || f.type.startsWith('audio/')
    );
    if (files.length === 0) return;

    const scrollEl = timelineScrollRef.current;
    let dropBeat = 0;
    if (scrollEl) {
      const rect = scrollEl.getBoundingClientRect();
      const relX = e.clientX - rect.left + scrollEl.scrollLeft;
      dropBeat = snapBeat(Math.max(0, relX / zoomX), gridDivision, snapEnabled);
    }

    for (const file of files) {
      await importAudioFile(file, { targetTrackId, dropBeat });
    }
  };

  // Manual file import button inside toolbar or empty state
  const handleManualImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    if (isMobile) setMobilePane('playlist');
    await importAudioFile(file, { usePlayhead: true });
  };

  // Banner action handlers
  const activeBannerBpm = beatAnalysisBanner
    ? beatAnalysisBanner.applied
      ? project.bpm
      : beatAnalysisBanner.detectedBpm
    : 120;

  const handleBannerScaleBpm = (factor: 0.5 | 2) => {
    if (!beatAnalysisBanner) return;
    const baseBpm = beatAnalysisBanner.applied ? project.bpm : beatAnalysisBanner.detectedBpm;
    const nextBpm = Math.round(baseBpm * factor);
    if (nextBpm < 40 || nextBpm > 240) return;

    const previous = beatAnalysisBanner.previous ?? {
      bpm: project.bpm,
      key: project.key,
      scale: project.scale,
      loopEndBeat: project.loopEndBeat,
    };

    const targetClip = project.clips.find((c) => c.id === beatAnalysisBanner.clipId);
    let suggestedLoopEnd = project.loopEndBeat;
    if (targetClip && targetClip.type === 'audio') {
      const scaledDur = targetClip.durationBeats * (nextBpm / Math.max(20, project.bpm));
      if (scaledDur >= bpb * 2) {
        suggestedLoopEnd = clamp(Math.round(scaledDur / bpb) * bpb, bpb * 4, bpb * 64);
      }
    }

    if (beatAnalysisBanner.applied) {
      applyBeatAnalysis({ bpm: nextBpm, loopEndBeat: suggestedLoopEnd }, true);
      setBeatAnalysisBanner({ ...beatAnalysisBanner, previous });
    } else {
      const hasKey =
        beatAnalysisBanner.hasHarmonicContent && beatAnalysisBanner.keyConfidence >= 0.15;
      applyBeatAnalysis(
        {
          bpm: nextBpm,
          key: hasKey ? beatAnalysisBanner.detectedKey : project.key,
          scale: hasKey ? beatAnalysisBanner.detectedScale : project.scale,
          loopEndBeat: suggestedLoopEnd,
        },
        true
      );
      setBeatAnalysisBanner({ ...beatAnalysisBanner, applied: true, previous });
    }
    addToast(`Tempo ajustado a ${nextBpm} BPM`, 'info');
  };

  const handleBannerApply = () => {
    if (!beatAnalysisBanner) return;
    const previous = {
      bpm: project.bpm,
      key: project.key,
      scale: project.scale,
      loopEndBeat: project.loopEndBeat,
    };
    const hasKey =
      beatAnalysisBanner.hasHarmonicContent && beatAnalysisBanner.keyConfidence >= 0.15;
    const nextBpm = beatAnalysisBanner.detectedBpm;
    const nextKey = hasKey ? beatAnalysisBanner.detectedKey : project.key;
    const nextScale = hasKey ? beatAnalysisBanner.detectedScale : project.scale;
    const targetClip = project.clips.find((c) => c.id === beatAnalysisBanner.clipId);
    let suggestedLoopEnd = project.loopEndBeat;
    if (targetClip && targetClip.type === 'audio') {
      const scaledDur = targetClip.durationBeats * (nextBpm / Math.max(20, project.bpm));
      if (scaledDur >= bpb * 2) {
        suggestedLoopEnd = clamp(Math.round(scaledDur / bpb) * bpb, bpb * 4, bpb * 64);
      }
    }
    applyBeatAnalysis(
      { bpm: nextBpm, key: nextKey, scale: nextScale, loopEndBeat: suggestedLoopEnd },
      true
    );
    setBeatAnalysisBanner({ ...beatAnalysisBanner, applied: true, previous });
    addToast(
      hasKey
        ? `Proyecto sincronizado: ${nextBpm} BPM · ${formatMusicalKeyEs(nextKey, nextScale)}`
        : `Proyecto sincronizado a ${nextBpm} BPM`,
      'success'
    );
  };

  const handleBannerRevert = () => {
    if (!beatAnalysisBanner?.previous) return;
    const prev = beatAnalysisBanner.previous;
    applyBeatAnalysis(
      {
        bpm: prev.bpm,
        key: prev.key,
        scale: prev.scale,
        loopEndBeat: prev.loopEndBeat,
      },
      true
    );
    setBeatAnalysisBanner({ ...beatAnalysisBanner, applied: false });
    addToast(
      `Ajustes revertidos: ${prev.bpm} BPM · ${formatMusicalKeyEs(prev.key, prev.scale)}`,
      'info'
    );
  };

  // Alternating phrase/bar shading + crisp bar & beat gridlines
  const gridStyle: React.CSSProperties = useMemo(() => {
    const barPx = bpb * zoomX;
    const beatPx = zoomX;
    return {
      width: timelineWidth,
      backgroundColor: '#202730',
      backgroundImage: [
        `linear-gradient(to right, #141920 1.5px, transparent 1.5px)`,
        `linear-gradient(to right, rgba(255,255,255,0.045) 1px, transparent 1px)`,
        `linear-gradient(to right, rgba(0,0,0,0.12) 0px, rgba(0,0,0,0.12) ${barPx}px, transparent ${barPx}px, transparent ${barPx * 2}px)`,
      ].join(', '),
      backgroundSize: `${barPx}px 100%, ${beatPx}px 100%, ${barPx * 2}px 100%`,
    };
  }, [bpb, zoomX, timelineWidth]);

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-[#181c22] relative min-w-0">
      {/* Playlist Window Titlebar */}
      <div className="h-[36px] md:h-[31px] bg-gradient-to-b from-[#2b313b] to-[#20252d] border-b border-[#12151a] px-2 flex items-center justify-between gap-1.5 shrink-0 overflow-x-auto no-scrollbar">
        <div className="flex items-center gap-1.5 min-w-0 shrink-0">
          <span className="hidden xl:inline-flex items-center px-1.5 py-0.5 rounded bg-[#14181f] border border-[#303948] text-[9px] font-extrabold tracking-widest text-[#ffaa5c] shrink-0">
            PLAYLIST
          </span>
          {/* Segmented Mover / Pintar / Cortar control */}
          <div className="flex items-center p-0.5 rounded bg-[#151920] border border-[#0e1116] shrink-0">
            <button
              onClick={() => setToolMode('select')}
              onMouseEnter={() => setHintText('Mover clips (V)')}
              title="Mover (V)"
              className={`px-1.5 py-1 md:py-0.5 rounded-[3px] text-[10.5px] flex items-center gap-1 font-semibold whitespace-nowrap transition-all ${
                toolMode === 'select'
                  ? 'bg-[#384150] text-white'
                  : 'text-[#8e99a8] hover:text-white'
              }`}
            >
              <MousePointer2 size={11} /> Mover
            </button>
            <button
              onClick={() => setToolMode('paint')}
              onMouseEnter={() => setHintText('Brocha Pintar (B): arrastrá sobre una pista para estampar patrones')}
              title="Pintar / Brocha (B)"
              className={`px-1.5 py-1 md:py-0.5 rounded-[3px] text-[10.5px] flex items-center gap-1 font-semibold whitespace-nowrap transition-all ${
                toolMode === 'paint'
                  ? 'bg-[#ff7a1a] text-[#140a02]'
                  : 'text-[#8e99a8] hover:text-white'
              }`}
            >
              <Paintbrush size={11} /> Pintar
            </button>
            <button
              onClick={() => {
                if (selectedClip) {
                  sliceClipAtBeat(
                    selectedClip.id,
                    snapBeat(useStudioStore.getState().playheadBeat, gridDivision, snapEnabled)
                  );
                }
                setToolMode(toolMode === 'slice' ? 'select' : 'slice');
              }}
              onMouseEnter={() => setHintText('Cortar clip (S / C)')}
              title="Cortar (S)"
              className={`px-1.5 py-1 md:py-0.5 rounded-[3px] text-[10.5px] flex items-center gap-1 font-semibold whitespace-nowrap transition-all ${
                toolMode === 'slice'
                  ? 'bg-[#ff3b30] text-white'
                  : 'text-[#8e99a8] hover:text-white'
              }`}
            >
              <Scissors size={11} /> Cortar
            </button>
          </div>

          <button
            onClick={() => setFollowPlayhead((v) => !v)}
            title="Seguir playhead automáticamente"
            className={`px-1.5 py-1 rounded text-[10px] font-bold flex items-center gap-1 border shrink-0 whitespace-nowrap transition-colors ${
              followPlayhead
                ? 'bg-[#7ce838]/20 border-[#7ce838]/60 text-[#9df564]'
                : 'bg-[#151920] border-[#2e3542] text-[#8e99a8] hover:text-white'
            }`}
          >
            <Navigation size={10} /> Seguir
          </button>

          <div className="h-4 w-px bg-[#292933] mx-0.5 shrink-0" />

          {/* Grouped Snap + Grid */}
          <div className="flex items-center rounded-md bg-[#101014] border border-[#282832] overflow-hidden shrink-0">
            <button
              onClick={() => setSnapEnabled(!snapEnabled)}
              title="Imán (Snap a la grilla)"
              className={`px-1.5 py-1 text-[10.5px] flex items-center gap-1 font-semibold whitespace-nowrap transition-colors ${
                snapEnabled
                  ? 'bg-[#3B82F6]/20 text-[#75b5ff]'
                  : 'text-[#8c8c9a] hover:text-white hover:bg-[#1e1e26]'
              }`}
            >
              <Magnet size={11} /> Snap
            </button>
            <div className="w-px h-4 bg-[#282832]" />
            <select
              value={gridDivision}
              onChange={(e) => setGridDivision(parseFloat(e.target.value) as GridDivision)}
              className="bg-transparent px-1.5 py-0.5 text-[10.5px] font-mono text-[#e4e4ec] outline-none cursor-pointer hover:bg-[#1c1c23] shrink-0"
              title="División de grilla"
            >
              {GRID_DIVISIONS.map((g) => (
                <option key={g.value} value={g.value} className="bg-[#18181d]">
                  {g.label}
                </option>
              ))}
            </select>
          </div>

          <div className="hidden md:block h-4 w-px bg-[#292933] mx-0.5 shrink-0" />

          {/* Clip / Track quick actions (desktop inline) */}
          {selectedClip ? (
            <div className="hidden md:flex items-center gap-1 min-w-0 shrink">
              <span
                title="Clic en vacío o Esc para seleccionar solo la pista"
                className="px-2 py-0.5 rounded-md bg-[#202029] border border-[#32323e] text-[10px] font-semibold text-[#e6e6ee] max-w-[100px] truncate shrink"
              >
                {selectedClip.name}
              </span>
              <button
                onClick={() => makeClipUnique(selectedClip.id)}
                title="Hacer único (duplicar patrón independiente)"
                className="px-1.5 py-0.5 rounded text-[9.5px] font-bold bg-[#65cea0]/15 border border-[#65cea0]/45 text-[#8ef0c4] hover:bg-[#65cea0] hover:text-[#0b1f16] flex items-center gap-0.5 whitespace-nowrap shrink-0 transition-colors"
              >
                <GitBranch size={10} /> Único
              </button>
              <button
                onClick={() => duplicateClip(selectedClip.id)}
                title="Duplicar clip (Ctrl+D)"
                className="p-1 rounded-md text-[#b8b8c4] hover:text-white hover:bg-[#262630] shrink-0 transition-colors"
              >
                <Copy size={12} />
              </button>
              <button
                onClick={() => deleteClip(selectedClip.id)}
                title="Eliminar clip (Supr)"
                className="p-1 rounded-md text-[#b8b8c4] hover:text-[#ff6a5c] hover:bg-[#F12C18]/15 shrink-0 transition-colors"
              >
                <Trash2 size={12} />
              </button>
              <div className="flex items-center gap-1 pl-0.5 shrink-0">
                <span className="hidden xl:inline text-[10px] text-[#888896]">Ganancia:</span>
                <input
                  type="range"
                  min={-24}
                  max={12}
                  step={0.5}
                  value={selectedClip.gainDb}
                  onChange={(e) =>
                    updateClip(selectedClip.id, { gainDb: parseFloat(e.target.value) })
                  }
                  className="bl-slider w-12"
                  title="Ganancia del clip (dB)"
                />
                <span className="text-[9.5px] font-mono text-white w-9 tabular-nums">
                  {selectedClip.gainDb >= 0 ? '+' : ''}
                  {selectedClip.gainDb.toFixed(1)}dB
                </span>
              </div>
            </div>
          ) : (
            selectedTrack && (
              <div className="hidden md:flex items-center gap-1 min-w-0 shrink">
                <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-[#202029] border border-[#32323e] text-[10px] font-semibold text-white max-w-[155px] shrink">
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: selectedTrack.color }}
                  />
                  <span className="truncate">Pista: {selectedTrack.name}</span>
                </div>
                <button
                  onClick={() => {
                    duplicateTrack(selectedTrack.id);
                    addToast('Pista duplicada', 'info');
                  }}
                  title="Duplicar pista (Ctrl+D)"
                  className="p-1 rounded-md text-[#b8b8c4] hover:text-white hover:bg-[#262630] shrink-0 transition-colors"
                >
                  <Copy size={12} />
                </button>
                <button
                  onClick={() => deleteTrack(selectedTrack.id)}
                  title="Eliminar pista (Supr)"
                  className="flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-semibold text-[#ff8a7e] hover:text-white hover:bg-[#F12C18]/85 border border-[#F12C18]/35 whitespace-nowrap shrink-0 transition-colors"
                >
                  <Trash2 size={11} /> Eliminar
                </button>
                <span className="hidden 2xl:inline text-[9.5px] text-[#6d6d7a] pl-0.5 whitespace-nowrap">
                  Supr: borrar · ↑↓: cambiar
                </span>
              </div>
            )
          )}

          {isPreRolling && (
            <div className="hidden md:flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-[#ffb020]/18 border border-[#ffb020]/65 text-[10px] font-bold text-[#ffd27a] shrink-0 whitespace-nowrap animate-pulse">
              <span className="w-1.5 h-1.5 rounded-full bg-[#ffb020] shrink-0" />
              <span>
                PRE-ROLL ({preRollRemainingSec.toFixed(1)}s) · Pista armada silenciada
              </span>
              <button
                type="button"
                onClick={() => audioEngine.cancelPreRoll()}
                className="ml-1 px-1.5 py-[1px] rounded bg-black/35 hover:bg-black/55 text-[9px] font-extrabold text-white border border-white/20"
              >
                Cancelar
              </button>
            </div>
          )}
        </div>

        {/* Right: Shortcuts + Import audio + Zoom */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            onClick={() => setModal('shortcuts', true)}
            title="Atajos de teclado (?)"
            className="hidden md:flex daw-btn items-center gap-1 px-2 py-1 rounded-md text-[10.5px] font-medium text-[#d8d8e2] hover:text-white whitespace-nowrap shrink-0"
          >
            <Keyboard size={12} />
            <span className="hidden 2xl:inline">Atajos</span>
          </button>

          <label
            title="Importar archivo de audio (.wav / .mp3 / .ogg / .flac / .m4a)"
            className="daw-btn cursor-pointer flex items-center gap-1 px-2 py-1 rounded-md text-[10.5px] font-semibold text-[#f0f0f5] hover:text-white whitespace-nowrap shrink-0"
          >
            <Upload size={11} />
            <span className="hidden sm:inline">Importar</span>
            <input
              id="onda-global-audio-import"
              type="file"
              accept="audio/*,.wav,.mp3,.ogg,.flac,.m4a"
              onChange={handleManualImport}
              aria-label="Importar archivo de audio"
              className="hidden"
            />
          </label>

          <div className="flex items-center gap-1 bg-[#101014] border border-[#282832] rounded-md px-1.5 py-0.5 shrink-0">
            <button
              onClick={() => setZoomX(zoomX - 10)}
              title="Zoom horizontal -"
              className="text-[#8e8e9c] hover:text-white p-0.5 transition-colors"
            >
              <ZoomOut size={12} />
            </button>
            <input
              type="range"
              min={16}
              max={160}
              value={zoomX}
              onChange={(e) => setZoomX(parseFloat(e.target.value))}
              className="hidden sm:block bl-slider w-12"
              title="Zoom horizontal"
            />
            <button
              onClick={() => setZoomX(zoomX + 10)}
              title="Zoom horizontal +"
              className="text-[#8e8e9c] hover:text-white p-0.5 transition-colors"
            >
              <ZoomIn size={12} />
            </button>
            <span className="hidden sm:inline text-[9.5px] font-mono text-[#737380] pl-1 border-l border-[#272731]">
              V
            </span>
            <input
              type="range"
              min={0.75}
              max={1.7}
              step={0.05}
              value={zoomY}
              onChange={(e) => setZoomY(parseFloat(e.target.value))}
              className="hidden sm:block bl-slider w-10"
              title="Zoom vertical"
            />
          </div>
        </div>
      </div>

      {/* Mobile Selected Clip Action Strip */}
      {isMobile && selectedClip && (
        <div className="md:hidden h-[36px] px-2 bg-[#1c222b] border-b border-[#11151b] flex items-center justify-between gap-1.5 shrink-0 overflow-x-auto no-scrollbar">
          <span className="text-[10.5px] font-bold text-white truncate max-w-[115px] shrink-0">
            {selectedClip.name}
          </span>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => setActiveDockTab('editor')}
              className="px-2 py-1 rounded bg-[#65cea0]/20 border border-[#65cea0]/50 text-[#8ef0c4] text-[10px] font-bold whitespace-nowrap"
            >
              Editar
            </button>
            <button
              type="button"
              onClick={() => makeClipUnique(selectedClip.id)}
              className="px-2 py-1 rounded bg-[#28313e] border border-[#3a4557] text-[#e2e8f0] text-[10px] font-semibold whitespace-nowrap flex items-center gap-1"
            >
              <GitBranch size={10} /> Único
            </button>
            <button
              type="button"
              onClick={() => duplicateClip(selectedClip.id)}
              className="px-2 py-1 rounded bg-[#28313e] border border-[#3a4557] text-[#e2e8f0] text-[10px] font-semibold whitespace-nowrap flex items-center gap-1"
            >
              <Copy size={10} /> Duplicar
            </button>
            <button
              type="button"
              onClick={() => deleteClip(selectedClip.id)}
              className="px-2 py-1 rounded bg-[#ff3b30]/20 border border-[#ff3b30]/50 text-[#ff9d96] text-[10px] font-bold whitespace-nowrap flex items-center gap-1"
            >
              <Trash2 size={10} /> Borrar
            </button>
          </div>
        </div>
      )}

      {/* Main Split: Left Track Headers + Right Arrangement Timeline */}
      <div className="flex-1 flex min-h-0 overflow-hidden relative">
        {/* LEFT COLUMN: Track Headers */}
        <div
          style={{ width: headerWidth }}
          className={`${
            isMobile && project.tracks.length === 0 ? 'hidden' : 'flex'
          } shrink-0 bg-[#15151a] border-r border-[#26262f] flex-col min-h-0`}
        >
          {/* Aligns with Ruler */}
          <div className="h-[34px] px-2 flex items-center bg-gradient-to-b from-[#1b1b21] to-[#15151a] border-b border-[#272730] shrink-0">
            <button
              onClick={() => setModal('addTrack', true)}
              className="daw-btn w-full h-[24px] rounded-md text-[10.5px] md:text-[11px] font-semibold text-white flex items-center justify-center gap-1 hover:!border-[#F12C18]/70 hover:!bg-[#F12C18]/20 whitespace-nowrap"
            >
              <Plus size={13} /> {isMobile ? 'Pista' : 'Añadir Pista'}
            </button>
          </div>

          {/* Track list synced scroll */}
          <div
            ref={headersScrollRef}
            onScroll={() => syncVerticalScroll('headers')}
            className="flex-1 overflow-y-auto overflow-x-hidden"
          >
            {project.tracks.map((track, idx) => (
              <React.Fragment key={track.id}>
                <TrackHeader
                  track={track}
                  height={trackHeight}
                  selected={track.id === selectedTrackId}
                  index={idx}
                  compact={isMobile}
                />
                {track.automation.visible && <AutomationLaneHeader track={track} height={56} />}
              </React.Fragment>
            ))}

            <button
              onClick={() => setModal('addTrack', true)}
              className="w-full h-11 flex items-center justify-center gap-1.5 text-[10.5px] md:text-[11px] font-medium text-[#70707e] hover:text-white hover:bg-[#1e1e26] border-b border-[#202028] transition-colors px-1 text-center"
            >
              <Plus size={13} className="shrink-0" />{' '}
              <span className="truncate">{isMobile ? 'Añadir pista' : 'Nueva pista de audio o instrumento'}</span>
            </button>
          </div>
        </div>

        {/* RIGHT COLUMN: Ruler + Lanes + Playhead */}
        <div
          ref={timelineScrollRef}
          onScroll={() => syncVerticalScroll('timeline')}
          onPointerDown={handleTimelinePanPointerDown}
          onDragOver={(e) => {
            e.preventDefault();
            if (project.tracks.length === 0) setIsDraggingEmpty(true);
          }}
          onDragLeave={(e) => {
            if (e.currentTarget === e.target) setIsDraggingEmpty(false);
          }}
          onDrop={(e) => handleFileDrop(e)}
          onClick={() => setSelectedClip(null)}
          className={`flex-1 ${
            isMobile && project.tracks.length === 0
              ? 'overflow-x-hidden overflow-y-auto'
              : 'overflow-auto'
          } relative bg-[#1a2028] ${
            toolMode === 'paint' ? 'cursor-crosshair' : ''
          }`}
        >
          <div
            className="relative min-h-full"
            style={{ width: isMobile && project.tracks.length === 0 ? '100%' : timelineWidth }}
          >
            {/* Sticky Ruler */}
            <div className="sticky top-0 z-20">
              <Ruler totalBeats={totalBeats} zoomX={zoomX} />
            </div>

            {/* Track lanes */}
            <div
              className="relative"
              style={
                isMobile && project.tracks.length === 0
                  ? { ...gridStyle, width: '100%' }
                  : gridStyle
              }
            >
              {project.tracks.map((track) => {
                const clips = project.clips.filter((c) => c.trackId === track.id);
                const isDragOver = dragOverTrackId === track.id;
                const isSelected = track.id === selectedTrackId;
                return (
                  <React.Fragment key={track.id}>
                    <div
                      onPointerDown={(e) => {
                        if (toolMode === 'paint' && e.button === 0 && !e.altKey) {
                          e.stopPropagation();
                          paintingTrackRef.current = track.id;
                          paintClipAt(track.id, e.clientX, true);
                        }
                      }}
                      onPointerMove={(e) => {
                        if (toolMode === 'paint' && paintingTrackRef.current === track.id) {
                          paintClipAt(track.id, e.clientX, false);
                        }
                      }}
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedTrack(track.id);
                        if (toolMode !== 'paint') setSelectedClip(null);
                      }}
                      onDragOver={(e) => {
                        e.preventDefault();
                        setDragOverTrackId(track.id);
                      }}
                      onDragLeave={() => setDragOverTrackId(null)}
                      onDrop={(e) => handleFileDrop(e, track.id)}
                      style={{
                        height: trackHeight,
                        backgroundColor: !isDragOver && isSelected ? `${track.color}12` : undefined,
                      }}
                      className={`relative border-b border-[#141920] transition-colors ${
                        isDragOver ? 'bg-[#ff7a1a]/15' : ''
                      }`}
                    >
                      {clips.map((clip) => (
                        <ClipView
                          key={clip.id}
                          clip={clip}
                          track={track}
                          zoomX={zoomX}
                          trackHeight={trackHeight}
                          selected={clip.id === selectedClipId}
                          suppressedForRecord={
                            (isPreRolling || isRecording) &&
                            muteRecordedTrackWhileRecording &&
                            track.armed
                          }
                        />
                      ))}
                      {isRecording && audioEngine.getRecordingState().trackIds.includes(track.id) && (
                        <div
                          ref={(el) => {
                            if (el) recPreviewRefs.current.set(track.id, el);
                            else recPreviewRefs.current.delete(track.id);
                          }}
                          style={{
                            left: audioEngine.getRecordingState().startBeat * zoomX,
                            width: 12,
                            top: 4,
                            height: Math.max(36, trackHeight - 8),
                          }}
                          className="absolute rounded-lg border border-[#ff9286] bg-gradient-to-b from-[#f12c18]/90 to-[#b41c0d]/85 pointer-events-none z-20 overflow-hidden shadow-lg"
                        >
                          <div className="h-[18px] px-1.5 bg-[#9e1608]/80 text-[10px] font-bold text-white flex items-center gap-1">
                            <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
                            Grabando (reemplazando)...
                          </div>
                        </div>
                      )}
                      {isDragOver && (
                        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                          <span className="text-xs font-semibold text-[#ff7366] bg-[#101014]/92 px-3 py-1 rounded-md border border-[#F12C18]/70 shadow-lg">
                            Soltá el beat/audio en "{track.name}"
                          </span>
                        </div>
                      )}
                    </div>
                    {track.automation.visible && (
                      <AutomationLaneCanvas
                        track={track}
                        totalBeats={totalBeats}
                        zoomX={zoomX}
                        height={56}
                      />
                    )}
                  </React.Fragment>
                );
              })}

              {project.tracks.length === 0 ? (
                <div
                  style={isMobile ? { width: '100vw', maxWidth: '100vw' } : { width: 'calc(100vw - 440px)', minWidth: 520 }}
                  className="sticky left-0 min-h-[224px] flex items-center justify-center px-3 md:px-4 py-4 md:py-3"
                >
                  <div
                    onClick={(e) => e.stopPropagation()}
                    className={`w-full max-w-[560px] rounded-2xl border px-4 md:px-6 py-4 flex flex-col items-center text-center gap-2.5 transition-all duration-150 ${
                      isDraggingEmpty
                        ? 'bg-[#1c1314]/95 border-[#F12C18] shadow-[0_0_0_1px_rgba(241,44,24,0.35),0_16px_44px_rgba(241,44,24,0.16)] scale-[1.01]'
                        : 'bg-gradient-to-b from-[#1a1a21]/96 to-[#131318]/98 border-[#2b2b36] shadow-[inset_0_1px_0_rgba(255,255,255,0.06),0_14px_34px_rgba(0,0,0,0.46)]'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      {/* Custom Onda Soundwave Mark */}
                      <div
                        className={`w-10 h-10 rounded-xl flex items-center justify-center border shrink-0 transition-colors ${
                          isDraggingEmpty
                            ? 'bg-[#F12C18] border-[#ff7a6d]/50 text-white'
                            : 'bg-gradient-to-b from-[#251618] to-[#1a1214] border-[#F12C18]/35 text-[#ff5847]'
                        }`}
                      >
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
                          <rect x="2.5" y="10" width="2.4" height="4" rx="1.2" fill="currentColor" opacity="0.65" />
                          <rect x="6.7" y="6.5" width="2.4" height="11" rx="1.2" fill="currentColor" opacity="0.85" />
                          <rect x="10.8" y="3" width="2.4" height="18" rx="1.2" fill="currentColor" />
                          <rect x="14.9" y="7" width="2.4" height="10" rx="1.2" fill="currentColor" opacity="0.85" />
                          <rect x="19.1" y="10" width="2.4" height="4" rx="1.2" fill="currentColor" opacity="0.65" />
                        </svg>
                      </div>
                      <div className="text-left space-y-0.5 min-w-0">
                        <h2 className="text-[15px] font-bold tracking-tight text-white leading-tight">
                          {isDraggingEmpty ? 'Soltá tu beat acá' : 'Empezá tu próximo tema'}
                        </h2>
                        <p className="text-[11px] md:text-[11.5px] text-[#9696a6] max-w-md leading-snug">
                          {isDraggingEmpty
                            ? 'Onda Studio va a detectar el BPM y la tonalidad automáticamente.'
                            : 'Cargá un beat (.wav / .mp3) y ajustamos el tempo y la tonalidad al instante.'}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-center gap-2 pt-0.5 w-full">
                      <label className="daw-btn-primary cursor-pointer flex items-center justify-center gap-1.5 px-4 py-2 md:py-1.5 rounded-lg text-white text-xs font-bold flex-1 sm:flex-initial min-w-[155px]">
                        <Upload size={13} /> Importar Beat / Audio
                        <input
                          type="file"
                          accept="audio/*,.wav,.mp3,.ogg,.flac,.m4a"
                          onChange={handleManualImport}
                          aria-label="Importar Beat o Audio"
                          className="hidden"
                        />
                      </label>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setModal('addTrack', true);
                        }}
                        className="daw-btn flex items-center justify-center gap-1.5 px-3.5 py-2 md:py-1.5 rounded-lg text-[#f2f2f7] text-xs font-semibold flex-1 sm:flex-initial min-w-[130px]"
                      >
                        <Plus size={13} /> Añadir Pista
                      </button>
                    </div>

                    <div className="w-full h-px bg-[#262630]" />

                    <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center justify-center gap-2 w-full">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          addTrack('voice');
                        }}
                        className="flex items-center justify-center gap-1.5 px-2.5 py-2 md:py-1 rounded-md bg-[#1f1f27] hover:bg-[#2a2a35] border border-[#2f2f3b] text-[11px] font-medium text-[#d4d4e0] hover:text-white transition-colors"
                      >
                        <Mic size={11.5} className="text-[#F12C18]" /> Voz / Audio
                      </button>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          addTrack('instrument');
                        }}
                        className="flex items-center justify-center gap-1.5 px-2.5 py-2 md:py-1 rounded-md bg-[#1f1f27] hover:bg-[#2a2a35] border border-[#2f2f3b] text-[11px] font-medium text-[#d4d4e0] hover:text-white transition-colors"
                      >
                        <Piano size={11.5} className="text-[#3B82F6]" /> Instrumento
                      </button>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          addTrack('drums', 'Channel Rack', { autoArm: false });
                          setActiveDockTab('channel-rack');
                        }}
                        className="flex items-center justify-center gap-1.5 px-2.5 py-2 md:py-1 rounded-md bg-[#232933] hover:bg-[#313946] border border-[#3a4352] text-[11px] font-medium text-[#eef1f5] transition-colors"
                      >
                        <Drum size={11.5} className="text-[#ff9138]" /> Channel Rack
                      </button>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setModal('install', true);
                        }}
                        className="flex items-center justify-center gap-1.5 px-2.5 py-2 md:py-1 rounded-md bg-[#7ce838]/12 hover:bg-[#7ce838]/24 border border-[#7ce838]/40 text-[11px] font-bold text-[#9df564] transition-colors"
                      >
                        <MonitorDown size={11.5} /> {isMobile ? 'App / PWA' : 'Instalador (.exe)'}
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                /* Empty drop zone below tracks */
                <div className="h-14 pt-3 pl-6 flex items-start text-xs text-[#595968] pointer-events-none select-none">
                  Arrastrá un beat o audio .wav / .mp3 directamente a una pista
                </div>
              )}
            </div>

            {/* Pre-roll Punch-In Marker */}
            {isPreRolling && (
              <div
                style={{
                  transform: `translate3d(${Math.max(0, preRollPunchBeat) * zoomX}px, 0, 0)`,
                }}
                className="absolute top-0 bottom-0 left-0 border-l-2 border-dashed border-[#ffb020] pointer-events-none z-[25]"
              >
                <div className="absolute top-1 left-1 px-1.5 py-0.5 rounded bg-[#ffb020] text-[#140a02] font-mono text-[9px] font-extrabold whitespace-nowrap shadow-[0_2px_10px_rgba(255,176,32,0.55)]">
                  ● GRABACIÓN EN {preRollRemainingSec.toFixed(1)}s
                </div>
              </div>
            )}

            {/* Playhead (direct DOM transform at 60fps) */}
            <div
              ref={playheadRef}
              className="absolute top-0 bottom-0 left-0 w-[1.5px] bg-[#ff8f32] shadow-[0_0_8px_rgba(255,143,50,0.65)] pointer-events-none z-30 will-change-transform"
            >
              <svg
                width="11"
                height="12"
                viewBox="0 0 11 12"
                className="-ml-[4.75px] -mt-[1px] block drop-shadow-[0_1px_2px_rgba(0,0,0,0.65)]"
              >
                <path
                  d="M0.5 1.5C0.5 0.95 0.95 0.5 1.5 0.5H9.5C10.05 0.5 10.5 0.95 10.5 1.5V6.6L5.5 11.4L0.5 6.6V1.5Z"
                  fill="#ff8f32"
                />
              </svg>
            </div>
          </div>
        </div>

        {/* Non-blocking Beat Analyzing Indicator */}
        {analyzingFileName && (
          <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-30 pointer-events-none animate-toast-in">
            <div className="flex items-center gap-2.5 px-4 py-2 rounded-xl bg-[#16161d]/95 border border-[#343442] backdrop-blur-md shadow-[0_12px_32px_rgba(0,0,0,0.55)]">
              <Loader2 size={14} className="text-[#F12C18] animate-spin shrink-0" />
              <span className="text-xs font-semibold text-[#f4f4f6] whitespace-nowrap">
                Analizando tempo y tonalidad de{' '}
                <span className="text-[#ff8577] font-mono">
                  {analyzingFileName.length > 26
                    ? `${analyzingFileName.slice(0, 24)}…`
                    : analyzingFileName}
                </span>
                …
              </span>
            </div>
          </div>
        )}

        {/* Mobile Floating Pre-Roll Banner */}
        {isMobile && isPreRolling && (
          <div className="md:hidden absolute bottom-2 left-2 right-2 z-30 animate-toast-in">
            <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#2a200d]/95 border border-[#ffb020]/75 backdrop-blur-md shadow-[0_8px_24px_rgba(0,0,0,0.65)]">
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-2 h-2 rounded-full bg-[#ffb020] animate-pulse shrink-0" />
                <span className="text-[11px] font-bold text-[#ffd27a] truncate">
                  PRE-ROLL ({preRollRemainingSec.toFixed(1)}s) · Pista armada muda
                </span>
              </div>
              <button
                type="button"
                onClick={() => audioEngine.cancelPreRoll()}
                className="px-2.5 py-1 rounded-lg bg-black/40 border border-white/25 text-[10px] font-extrabold text-white shrink-0"
              >
                Cancelar
              </button>
            </div>
          </div>
        )}

        {/* Post-Import Beat Analysis Banner */}
        {!analyzingFileName && beatAnalysisBanner && (
          <div
            onClick={(e) => e.stopPropagation()}
            className="absolute bottom-3 left-1/2 -translate-x-1/2 z-30 w-[calc(100%-16px)] md:w-auto max-w-[calc(100%-16px)] md:max-w-[calc(100%-300px)] animate-toast-in"
          >
            <div className="flex flex-wrap items-center justify-between md:justify-start gap-2 px-3 md:px-3.5 py-2 rounded-xl bg-gradient-to-b from-[#1e1e26]/96 to-[#14141a]/98 border border-[#333340] backdrop-blur-md shadow-[inset_0_1px_0_rgba(255,255,255,0.07),0_12px_36px_rgba(0,0,0,0.58)]">
              <div className="w-7 h-7 rounded-lg bg-[#10B981]/14 border border-[#10B981]/35 flex items-center justify-center text-[#34d399] shrink-0">
                {beatAnalysisBanner.applied ? <Check size={14} /> : <Activity size={14} />}
              </div>

              <div className="flex flex-col leading-tight min-w-0">
                <div className="flex items-center gap-1.5 text-[11.5px] font-bold text-white whitespace-nowrap">
                  <span className="font-mono text-[#ff6f61] tabular-nums">
                    {activeBannerBpm} BPM
                  </span>
                  {beatAnalysisBanner.hasHarmonicContent &&
                    beatAnalysisBanner.keyConfidence >= 0.15 && (
                      <>
                        <span className="text-[#4a4a58]">·</span>
                        <span className="inline-flex items-center gap-1 text-[#f5f5f7]">
                          <Music2 size={10.5} className="text-[#f59e0b]" />
                          {formatMusicalKeyEs(
                            beatAnalysisBanner.detectedKey,
                            beatAnalysisBanner.detectedScale
                          )}
                        </span>
                      </>
                    )}
                </div>
                <span className="text-[10px] text-[#8f8fa0] truncate max-w-[260px]">
                  {beatAnalysisBanner.applied
                    ? 'Ajustado al proyecto · PitchTune sincronizado'
                    : `Detectado en "${beatAnalysisBanner.clipName}"`}
                </span>
              </div>

              <div className="h-6 w-px bg-[#2c2c38] mx-0.5 shrink-0" />

              <div className="flex items-center gap-1 shrink-0">
                {Math.round(activeBannerBpm * 0.5) >= 40 && (
                  <button
                    onClick={() => handleBannerScaleBpm(0.5)}
                    title="Dividir tempo a la mitad (½×)"
                    className="daw-btn px-2 py-1 rounded-md text-[10.5px] font-mono font-bold text-[#e2e2ec] hover:text-white"
                  >
                    ½×
                  </button>
                )}
                {Math.round(activeBannerBpm * 2) <= 240 && (
                  <button
                    onClick={() => handleBannerScaleBpm(2)}
                    title="Duplicar tempo (2× — ideal para trap half-time)"
                    className="daw-btn px-2 py-1 rounded-md text-[10.5px] font-mono font-bold text-[#e2e2ec] hover:text-white"
                  >
                    2×
                  </button>
                )}

                {beatAnalysisBanner.applied && beatAnalysisBanner.previous ? (
                  <button
                    onClick={handleBannerRevert}
                    title={`Volver a ${beatAnalysisBanner.previous.bpm} BPM · ${formatMusicalKeyEs(beatAnalysisBanner.previous.key, beatAnalysisBanner.previous.scale)}`}
                    className="daw-btn flex items-center gap-1 px-2.5 py-1 rounded-md text-[10.5px] font-semibold text-[#e6e6f0] hover:text-white ml-0.5"
                  >
                    <RotateCcw size={11} /> Revertir
                  </button>
                ) : (
                  <button
                    onClick={handleBannerApply}
                    className="daw-btn-primary flex items-center gap-1 px-2.5 py-1 rounded-md text-[10.5px] font-bold text-white ml-0.5"
                  >
                    <Check size={11} /> Aplicar al proyecto
                  </button>
                )}

                <button
                  onClick={() => setBeatAnalysisBanner(null)}
                  title="Cerrar aviso"
                  className="p-1 rounded-md text-[#7e7e8d] hover:text-white hover:bg-[#2a2a36] transition-colors ml-0.5"
                >
                  <X size={13} />
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
