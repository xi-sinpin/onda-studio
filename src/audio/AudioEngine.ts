import * as Tone from 'tone';
import type {
  AutoPitchTelemetry,
  Clip,
  MasteringTelemetry,
  ProjectData,
  Track,
} from '../types/studio';
import {
  beatsToSeconds,
  clamp,
  dbToGain,
  evaluateAutomationAtBeat,
  getBeatsPerBar,
  secondsToBeats,
  uid,
} from '../utils/music';
import {
  audioBufferRegistry,
  buildZip,
  encodeMp3,
  encodeWav,
} from './AudioBufferRegistry';
import {
  createAutoPitchNode,
  createFxPluginNode,
  type BuiltAutoPitchNode,
  type BuiltFxNode,
} from './fx/FxGraphBuilder';
import { createMasteringEngine, type BuiltMasteringEngine } from './mastering/MasteringEngine';
import { preloadGrandPiano, scheduleSynthNote } from './instruments/SynthEngine';
import { triggerDrumSound } from './instruments/DrumEngine';
import { triggerSamplerPad, type ActiveSamplerVoice } from './instruments/SamplerEngine';
import { useStudioStore } from '../store/useStudioStore';
import {
  getHardwareLatencyInfo,
  runLatencyCalibrationTest,
  type LatencyCalibrationProgress,
  type LatencyCalibrationResult,
  type LatencyHardwareInfo,
} from './LatencyCalibrator';
import dspWorkletCode from './worklets/dsp-processors.js?raw';

const loadedWorkletContexts = new WeakSet<BaseAudioContext>();
let cachedWorkletBlobUrl: string | null = null;

function getWorkletBlobUrl(): string {
  if (!cachedWorkletBlobUrl) {
    const blob = new Blob([dspWorkletCode], { type: 'application/javascript' });
    cachedWorkletBlobUrl = URL.createObjectURL(blob);
  }
  return cachedWorkletBlobUrl;
}

async function ensureWorkletsLoaded(ctx: BaseAudioContext): Promise<void> {
  if (loadedWorkletContexts.has(ctx)) return;
  try {
    await ctx.audioWorklet.addModule(getWorkletBlobUrl());
  } catch {
    const dataUrl = `data:text/javascript;charset=utf-8,${encodeURIComponent(dspWorkletCode)}`;
    await ctx.audioWorklet.addModule(dataUrl);
  }
  loadedWorkletContexts.add(ctx);
}

interface TrackAudioGraph {
  id: string;
  inputGain: GainNode;
  directMonitorGain: GainNode;
  autoPitch: BuiltAutoPitchNode | null;
  fxChainGain: GainNode;
  fxNodes: BuiltFxNode[];
  fxOrderSig: string;
  volumeGain: GainNode;
  panner: StereoPannerNode;
  splitter: ChannelSplitterNode;
  analyserL: AnalyserNode;
  analyserR: AnalyserNode;
  monitorMode: 'none' | 'direct' | 'fx';
}

class AudioEngineImpl {
  private ctx: AudioContext | null = null;
  private initPromise: Promise<AudioContext> | null = null;
  private workletsReady = false;

  private masterBus: GainNode | null = null;
  private masteringEngine: BuiltMasteringEngine | null = null;
  private masterVolumeGain: GainNode | null = null;
  private masterSplitter: ChannelSplitterNode | null = null;
  private masterAnalyserL: AnalyserNode | null = null;
  private masterAnalyserR: AnalyserNode | null = null;

  private trackGraphs = new Map<string, TrackAudioGraph>();
  private grTelemetry = new Map<string, number>();
  private autoPitchTelemetry = new Map<string, AutoPitchTelemetry>();

  // Microphone & Recording
  private micStream: MediaStream | null = null;
  private micSource: MediaStreamAudioSourceNode | null = null;
  private micAnalyser: AnalyserNode | null = null;
  private micBuf = new Float32Array(512);
  private recorderNode: AudioWorkletNode | null = null;
  private recorderSilentGain: GainNode | null = null;
  private scriptRecorder: ScriptProcessorNode | null = null;
  private recChunksL: Float32Array[] = [];
  private recChunksR: Float32Array[] = [];
  private recTotalSamples = 0;
  private recStartBeat = 0;
  private recAnchorCtxTime = 0;
  private recArmedCtxTime = 0;
  private recTrackIds: string[] = [];
  private calibratingLatency = false;

  // Transport scheduler
  private schedulerTimer: number | null = null;
  private playheadRaf: number | null = null;
  private isPlaying = false;
  private isRecording = false;
  private isPreRolling = false;
  private preRollPunchBeat = 0;
  private playStartCtxTime = 0;
  private playStartBeat = 0;
  private lastScheduledBeat = -0.001;
  private scheduledSources = new Map<AudioNode, string>();
  private liveNoteStops = new Map<string, () => void>();
  private liveSamplerVoices = new Map<string, ActiveSamplerVoice>();
  private lastCountInBeat = -1;
  private countInTimer: number | null = null;
  private playheadListeners = new Set<(beat: number, seconds: number) => void>();

  // Reusable meter & FFT buffers (must match analyser.fftSize = 512)
  private meterBufL = new Float32Array(512);
  private meterBufR = new Float32Array(512);
  private specBuf = new Uint8Array(256);

  // Store subscription unsubscribe
  private unsubStore: (() => void) | null = null;

  async init(): Promise<AudioContext> {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        await Promise.race([
          this.ctx.resume().catch(() => {}),
          new Promise<void>((resolve) => setTimeout(resolve, 250)),
        ]);
      }
      if (!this.workletsReady) {
        try {
          await ensureWorkletsLoaded(this.ctx);
          this.workletsReady = true;
          this.rebuildMasterAndTracks(useStudioStore.getState().project);
        } catch (err) {
          console.error('Error recargando AudioWorklets:', err);
        }
      }
      return this.ctx;
    }

    if (this.initPromise) return this.initPromise;

    this.initPromise = (async () => {
      try {
        // Always instantiate the true native AudioContext first (Tone v15 wraps rawContext in standardized-audio-context)
        const NativeAudioContext =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!NativeAudioContext) {
          throw new Error('Tu navegador no soporta Web Audio API.');
        }

        const rawCtx = new NativeAudioContext({ latencyHint: 'interactive' });
        this.ctx = rawCtx;

        // Resume inside the user gesture without stalling file drops when autoplay policy blocks resume
        if (rawCtx.state === 'suspended') {
          await Promise.race([
            rawCtx.resume().catch(() => {
              // Will retry on next user gesture
            }),
            new Promise<void>((resolve) => setTimeout(resolve, 250)),
          ]);
        }

        try {
          Tone.setContext(new Tone.Context(rawCtx));
        } catch (toneErr) {
          console.warn('No se pudo enlazar Tone.Context al AudioContext nativo:', toneErr);
        }

        try {
          await ensureWorkletsLoaded(rawCtx);
          this.workletsReady = true;
        } catch (err) {
          console.error('Error cargando AudioWorklets:', err);
          this.workletsReady = false;
        }

        this.setupMasterBus(rawCtx);
        this.syncGraphWithProject(useStudioStore.getState().project);

        if (!this.unsubStore) {
          let prevProject = useStudioStore.getState().project;
          let prevLowLat = useStudioStore.getState().lowLatencyMonitor;
          this.unsubStore = useStudioStore.subscribe((state) => {
            if (state.project !== prevProject || state.lowLatencyMonitor !== prevLowLat) {
              prevProject = state.project;
              prevLowLat = state.lowLatencyMonitor;
              this.syncGraphWithProject(state.project);
            }
          });
        }

        return rawCtx;
      } catch (err) {
        this.ctx = null;
        this.initPromise = null;
        console.error('Error inicializando AudioEngine:', err);
        useStudioStore
          .getState()
          .addToast('No se pudo inicializar el motor de audio del navegador.', 'error');
        throw err;
      }
    })();

    return this.initPromise;
  }

  getContext(): AudioContext | null {
    return this.ctx;
  }

  private setupMasterBus(ctx: AudioContext): void {
    const project = useStudioStore.getState().project;
    this.masterBus = ctx.createGain();
    this.masterBus.gain.value = 1;

    this.masterVolumeGain = ctx.createGain();
    this.masterVolumeGain.gain.value = project.masterVolume;

    this.masterSplitter = ctx.createChannelSplitter(2);
    this.masterAnalyserL = ctx.createAnalyser();
    this.masterAnalyserR = ctx.createAnalyser();
    this.masterAnalyserL.fftSize = 512;
    this.masterAnalyserR.fftSize = 512;

    let connectedThroughMaster = false;
    if (this.workletsReady) {
      try {
        this.masteringEngine = createMasteringEngine(ctx, project.mastering);
        this.masterBus.connect(this.masteringEngine.input);
        this.masteringEngine.output.connect(this.masterVolumeGain);
        connectedThroughMaster = true;
      } catch (err) {
        console.error('Error creando MasteringEngine, usando bypass directo:', err);
        this.masteringEngine = null;
      }
    }
    if (!connectedThroughMaster) {
      this.masterBus.connect(this.masterVolumeGain);
    }

    this.masterVolumeGain.connect(this.masterSplitter);
    this.masterSplitter.connect(this.masterAnalyserL, 0);
    this.masterSplitter.connect(this.masterAnalyserR, 1);
    this.masterVolumeGain.connect(ctx.destination);
  }

  private rebuildMasterAndTracks(project: ProjectData): void {
    if (!this.ctx || !this.masterBus || !this.masterVolumeGain) return;
    if (!this.masteringEngine && this.workletsReady) {
      try {
        this.masterBus.disconnect(this.masterVolumeGain);
      } catch {
        // ignore
      }
      try {
        this.masteringEngine = createMasteringEngine(this.ctx, project.mastering);
        this.masterBus.connect(this.masteringEngine.input);
        this.masteringEngine.output.connect(this.masterVolumeGain);
      } catch (err) {
        console.error('Error reconstruyendo MasteringEngine:', err);
        this.masteringEngine = null;
        this.masterBus.connect(this.masterVolumeGain);
      }
    }
    for (const graph of this.trackGraphs.values()) {
      this.disposeTrackGraph(graph);
    }
    this.trackGraphs.clear();
    this.syncGraphWithProject(project);
  }

  private createTrackGraph(ctx: AudioContext, track: Track, project: ProjectData): TrackAudioGraph {
    const inputGain = ctx.createGain();
    inputGain.gain.value = 1;
    const directMonitorGain = ctx.createGain();
    directMonitorGain.gain.value = 1;
    const fxChainGain = ctx.createGain();
    fxChainGain.gain.value = 1;
    const volumeGain = ctx.createGain();
    volumeGain.gain.value = track.muted ? 0 : track.volume;
    const panner = ctx.createStereoPanner();
    panner.pan.value = track.pan;
    const splitter = ctx.createChannelSplitter(2);
    const analyserL = ctx.createAnalyser();
    const analyserR = ctx.createAnalyser();
    analyserL.fftSize = 512;
    analyserR.fftSize = 512;

    let autoPitch: BuiltAutoPitchNode | null = null;
    if (this.workletsReady) {
      try {
        autoPitch = createAutoPitchNode(
          ctx,
          track.autoPitch,
          project.key,
          project.scale,
          (tel) => this.autoPitchTelemetry.set(track.id, tel)
        );
        inputGain.connect(autoPitch.input);
        autoPitch.output.connect(fxChainGain);
      } catch (err) {
        console.error(`Error creando PitchTune en pista "${track.name}":`, err);
        autoPitch = null;
        inputGain.connect(fxChainGain);
      }
    } else {
      inputGain.connect(fxChainGain);
    }

    directMonitorGain.connect(volumeGain);
    volumeGain.connect(panner);
    panner.connect(splitter);
    splitter.connect(analyserL, 0);
    splitter.connect(analyserR, 1);
    if (this.masterBus) {
      panner.connect(this.masterBus);
    }

    const graph: TrackAudioGraph = {
      id: track.id,
      inputGain,
      directMonitorGain,
      autoPitch,
      fxChainGain,
      fxNodes: [],
      fxOrderSig: '',
      volumeGain,
      panner,
      splitter,
      analyserL,
      analyserR,
      monitorMode: 'none',
    };

    this.rebuildTrackFxChain(ctx, graph, track, project.bpm);
    return graph;
  }

  private rebuildTrackFxChain(
    ctx: AudioContext,
    graph: TrackAudioGraph,
    track: Track,
    bpm: number
  ): void {
    // Disconnect and dispose previous chain
    try {
      graph.fxChainGain.disconnect();
    } catch {
      // ignore
    }
    graph.fxNodes.forEach((n) => n.dispose());
    graph.fxNodes = [];

    if (!this.workletsReady) {
      graph.fxChainGain.connect(graph.volumeGain);
      graph.fxOrderSig = '';
      return;
    }

    let cursor: AudioNode = graph.fxChainGain;
    for (const fx of track.fxChain) {
      try {
        const node = createFxPluginNode(ctx, fx, bpm, (grDb) => {
          this.grTelemetry.set(fx.id, grDb);
        });
        cursor.connect(node.input);
        cursor = node.output;
        graph.fxNodes.push(node);
      } catch (err) {
        console.error(`Error creando FX "${fx.type}" en pista "${track.name}":`, err);
      }
    }
    cursor.connect(graph.volumeGain);
    graph.fxOrderSig = track.fxChain.map((f) => `${f.id}:${f.type}`).join('|');
  }

  private disposeTrackGraph(graph: TrackAudioGraph): void {
    if (this.micSource && graph.monitorMode !== 'none') {
      try {
        this.micSource.disconnect(
          graph.monitorMode === 'direct' ? graph.directMonitorGain : graph.inputGain
        );
      } catch {
        // ignore
      }
    }
    graph.fxNodes.forEach((n) => n.dispose());
    graph.autoPitch?.dispose();
    [
      graph.inputGain,
      graph.directMonitorGain,
      graph.fxChainGain,
      graph.volumeGain,
      graph.panner,
      graph.splitter,
      graph.analyserL,
      graph.analyserR,
    ].forEach((n) => {
      try {
        n.disconnect();
      } catch {
        // ignore
      }
    });
  }

  syncGraphWithProject(project: ProjectData): void {
    if (!this.ctx || !this.masterBus) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;

    this.masterVolumeGain?.gain.setTargetAtTime(project.masterVolume, t, 0.015);
    this.masteringEngine?.update(project.mastering);

    const hasSolo = project.tracks.some((tr) => tr.solo);
    const activeIds = new Set(project.tracks.map((tr) => tr.id));

    for (const [id, graph] of this.trackGraphs.entries()) {
      if (!activeIds.has(id)) {
        this.disposeTrackGraph(graph);
        this.trackGraphs.delete(id);
      }
    }

    for (const track of project.tracks) {
      let graph = this.trackGraphs.get(track.id);
      if (!graph) {
        graph = this.createTrackGraph(ctx, track, project);
        this.trackGraphs.set(track.id, graph);
      } else {
        const orderSig = track.fxChain.map((f) => `${f.id}:${f.type}`).join('|');
        if (orderSig !== graph.fxOrderSig) {
          this.rebuildTrackFxChain(ctx, graph, track, project.bpm);
        } else {
          track.fxChain.forEach((fx, i) => {
            const node = graph!.fxNodes[i];
            if (node) {
              node.setEnabled(fx.enabled);
              node.updateParams(fx.params, project.bpm);
            }
          });
        }
        graph.autoPitch?.update(track.autoPitch, project.key, project.scale);
      }

      const audible = !track.muted && (!hasSolo || track.solo);
      const hasVolAuto = track.automation.volumePoints.length > 0;
      const hasPanAuto = track.automation.panPoints.length > 0;
      const effVol = audible
        ? evaluateAutomationAtBeat(track.automation.volumePoints, this.getCurrentBeat(), track.volume)
        : 0;
      const effPan = evaluateAutomationAtBeat(
        track.automation.panPoints,
        this.getCurrentBeat(),
        track.pan
      );
      if (!this.isPlaying || !hasVolAuto) {
        graph.volumeGain.gain.setTargetAtTime(effVol, t, 0.015);
      } else if (!audible) {
        graph.volumeGain.gain.setTargetAtTime(0, t, 0.01);
      }
      if (!this.isPlaying || !hasPanAuto) {
        graph.panner.pan.setTargetAtTime(effPan, t, 0.015);
      }

      // Live input monitoring routing (direct bypasses PitchTune/FX latency; silenced during calibration)
      const desiredMode: 'none' | 'direct' | 'fx' =
        !this.micSource || !track.monitor || this.calibratingLatency
          ? 'none'
          : useStudioStore.getState().lowLatencyMonitor
            ? 'direct'
            : 'fx';

      if (this.micSource && desiredMode !== graph.monitorMode) {
        if (graph.monitorMode !== 'none') {
          try {
            this.micSource.disconnect(
              graph.monitorMode === 'direct' ? graph.directMonitorGain : graph.inputGain
            );
          } catch {
            // ignore
          }
        }
        if (desiredMode !== 'none') {
          this.micSource.connect(
            desiredMode === 'direct' ? graph.directMonitorGain : graph.inputGain
          );
        }
        graph.monitorMode = desiredMode;
      } else if (!this.micSource) {
        graph.monitorMode = 'none';
      }
    }
  }

  // ---- Telemetry & Subscriptions ----
  subscribePlayhead(cb: (beat: number, seconds: number) => void): () => void {
    this.playheadListeners.add(cb);
    return () => this.playheadListeners.delete(cb);
  }

  private emitPlayhead(beat: number): void {
    const bpm = useStudioStore.getState().project.bpm;
    const secs = beatsToSeconds(beat, bpm);
    this.playheadListeners.forEach((cb) => cb(beat, secs));
  }

  getTrackLevels(trackId: string): { l: number; r: number } {
    const graph = this.trackGraphs.get(trackId);
    const levels = graph ? this.measureAnalysers(graph.analyserL, graph.analyserR) : { l: 0, r: 0 };

    // Show live microphone input level on armed tracks even when monitor is off
    if (this.micAnalyser) {
      const track = useStudioStore.getState().project.tracks.find((tr) => tr.id === trackId);
      if (track?.armed) {
        this.micAnalyser.getFloatTimeDomainData(this.micBuf);
        let micPeak = 0;
        for (let i = 0; i < this.micBuf.length; i++) {
          const a = Math.abs(this.micBuf[i]);
          if (a > micPeak) micPeak = a;
        }
        const m = Math.min(1, micPeak);
        return { l: Math.max(levels.l, m), r: Math.max(levels.r, m) };
      }
    }

    return levels;
  }

  getMasterLevels(): { l: number; r: number } {
    if (!this.masterAnalyserL || !this.masterAnalyserR) return { l: 0, r: 0 };
    return this.measureAnalysers(this.masterAnalyserL, this.masterAnalyserR);
  }

  getTrackSpectrum(trackId: string, numBars = 28): number[] {
    const graph = this.trackGraphs.get(trackId);
    if (!graph) {
      if (this.micAnalyser) {
        const track = useStudioStore.getState().project.tracks.find((tr) => tr.id === trackId);
        if (track?.armed) return this.sampleSpectrum(this.micAnalyser, numBars);
      }
      return new Array(numBars).fill(0);
    }
    const spec = this.sampleSpectrum(graph.analyserL, numBars);
    if (this.micAnalyser) {
      const track = useStudioStore.getState().project.tracks.find((tr) => tr.id === trackId);
      if (track?.armed) {
        const micSpec = this.sampleSpectrum(this.micAnalyser, numBars);
        for (let i = 0; i < numBars; i++) spec[i] = Math.max(spec[i], micSpec[i]);
      }
    }
    return spec;
  }

  getMasterSpectrum(numBars = 24): number[] {
    if (!this.masterAnalyserL) return new Array(numBars).fill(0);
    return this.sampleSpectrum(this.masterAnalyserL, numBars);
  }

  getMasterWaveform(out: Float32Array): void {
    if (!this.masterAnalyserL) {
      out.fill(0);
      return;
    }
    this.masterAnalyserL.getFloatTimeDomainData(this.meterBufL);
    const step = Math.max(1, Math.floor(this.meterBufL.length / out.length));
    for (let i = 0; i < out.length; i++) {
      out[i] = this.meterBufL[Math.min(this.meterBufL.length - 1, i * step)];
    }
  }

  private getActiveDrumTrack(proj: ProjectData): Track | null {
    const selId = useStudioStore.getState().selectedTrackId;
    const sel = selId ? proj.tracks.find((t) => t.id === selId && t.type === 'drums') : null;
    return sel || proj.tracks.find((t) => t.type === 'drums') || null;
  }

  private sampleSpectrum(analyser: AnalyserNode, numBars: number): number[] {
    analyser.getByteFrequencyData(this.specBuf);
    const out = new Array<number>(numBars);
    const maxBin = Math.min(this.specBuf.length - 1, Math.floor(analyser.frequencyBinCount * 0.85));
    for (let b = 0; b < numBars; b++) {
      const startNorm = Math.pow(b / numBars, 1.85);
      const endNorm = Math.pow((b + 1) / numBars, 1.85);
      const i0 = Math.max(1, Math.floor(startNorm * maxBin));
      const i1 = Math.max(i0 + 1, Math.min(maxBin, Math.ceil(endNorm * maxBin)));
      let sum = 0;
      let count = 0;
      for (let i = i0; i <= i1; i++) {
        sum += this.specBuf[i];
        count++;
      }
      out[b] = count > 0 ? clamp(sum / (count * 255), 0, 1) : 0;
    }
    return out;
  }

  private measureAnalysers(aL: AnalyserNode, aR: AnalyserNode): { l: number; r: number } {
    aL.getFloatTimeDomainData(this.meterBufL);
    aR.getFloatTimeDomainData(this.meterBufR);
    let peakL = 0;
    let peakR = 0;
    for (let i = 0; i < this.meterBufL.length; i++) {
      const al = Math.abs(this.meterBufL[i]);
      const ar = Math.abs(this.meterBufR[i]);
      if (al > peakL) peakL = al;
      if (ar > peakR) peakR = ar;
    }
    return { l: Math.min(1, peakL), r: Math.min(1, peakR) };
  }

  getFxGrDb(fxId: string): number {
    return this.grTelemetry.get(fxId) ?? 0;
  }

  getAutoPitchTelemetry(trackId: string): AutoPitchTelemetry {
    return (
      this.autoPitchTelemetry.get(trackId) ?? {
        detectedHz: 0,
        detectedMidi: 0,
        targetMidi: 0,
        centsOff: 0,
        active: false,
      }
    );
  }

  getMasteringTelemetry(): MasteringTelemetry {
    return (
      this.masteringEngine?.getTelemetry() ?? {
        lufs: -60,
        truePeakDb: -60,
        grDb: 0,
        autoTrimDb: 0,
      }
    );
  }

  getCurrentBeat(): number {
    if (!this.isPlaying || !this.ctx) {
      return useStudioStore.getState().playheadBeat;
    }
    const bpm = useStudioStore.getState().project.bpm;
    const elapsed = Math.max(0, this.ctx.currentTime - this.playStartCtxTime);
    return this.playStartBeat + secondsToBeats(elapsed, bpm);
  }

  private isTrackMutedForRecord(trackId: string): boolean {
    if (!useStudioStore.getState().muteRecordedTrackWhileRecording) return false;
    return (this.isPreRolling || this.isRecording) && this.recTrackIds.includes(trackId);
  }

  // ---- Transport ----
  async play(fromBeat?: number): Promise<void> {
    const ctx = await this.init();
    if (ctx.state === 'suspended') {
      await ctx.resume().catch(() => {});
    }
    const store = useStudioStore.getState();
    const startBeat = fromBeat ?? store.playheadBeat;

    this.stopScheduledOnly();

    this.isPlaying = true;
    this.playStartBeat = startBeat;
    this.playStartCtxTime = ctx.currentTime + 0.03;
    this.lastScheduledBeat = startBeat;

    store.setIsPlaying(true);
    store.setPlayheadBeat(Math.max(0, startBeat));
    this.emitPlayhead(startBeat);

    this.startSchedulerLoop();
    this.startPlayheadRaf();
  }

  pause(): void {
    const beat = this.getCurrentBeat();
    this.stopScheduledOnly();
    this.isPlaying = false;
    const store = useStudioStore.getState();
    store.setIsPlaying(false);
    store.setPlayheadBeat(Math.max(0, beat));
    this.emitPlayhead(Math.max(0, beat));
  }

  stop(): void {
    if (this.isPreRolling) {
      this.cancelPreRoll(true);
      const store = useStudioStore.getState();
      store.setPlayheadBeat(0);
      this.emitPlayhead(0);
      return;
    }
    if (this.isRecording) {
      this.stopRecording();
    }
    if (this.countInTimer) {
      window.clearInterval(this.countInTimer);
      this.countInTimer = null;
      useStudioStore.getState().setCountInRemaining(0);
    }
    this.stopScheduledOnly();
    this.isPlaying = false;
    const store = useStudioStore.getState();
    store.setIsPlaying(false);
    store.setPlayheadBeat(0);
    this.emitPlayhead(0);
  }

  seek(beat: number): void {
    const clamped = Math.max(0, beat);
    const store = useStudioStore.getState();
    store.setPlayheadBeat(clamped);
    this.emitPlayhead(clamped);
    if (this.isPlaying) {
      this.play(clamped);
    }
  }

  handleSpaceToggle(): void {
    if (this.countInTimer !== null) {
      window.clearInterval(this.countInTimer);
      this.countInTimer = null;
      useStudioStore.getState().setCountInRemaining(0);
      useStudioStore.getState().addToast('Cuenta regresiva cancelada', 'info');
      return;
    }
    if (this.isPreRolling) {
      this.cancelPreRoll();
      return;
    }
    if (this.isRecording) {
      this.stopRecording();
      this.pause();
      return;
    }
    if (this.isPlaying) {
      this.pause();
    } else {
      this.play();
    }
  }

  private stopScheduledForTracks(trackIds: string[]): void {
    const idSet = new Set(trackIds);
    for (const [node, tId] of this.scheduledSources.entries()) {
      if (!idSet.has(tId)) continue;
      try {
        if ('stop' in node && typeof (node as AudioScheduledSourceNode).stop === 'function') {
          (node as AudioScheduledSourceNode).stop();
        }
        node.disconnect();
      } catch {
        // already stopped
      }
      this.scheduledSources.delete(node);
    }
  }

  private stopScheduledOnly(): void {
    if (this.schedulerTimer !== null) {
      window.clearInterval(this.schedulerTimer);
      this.schedulerTimer = null;
    }
    if (this.playheadRaf !== null) {
      cancelAnimationFrame(this.playheadRaf);
      this.playheadRaf = null;
    }
    for (const node of this.scheduledSources.keys()) {
      try {
        if ('stop' in node && typeof (node as AudioScheduledSourceNode).stop === 'function') {
          (node as AudioScheduledSourceNode).stop();
        }
        node.disconnect();
      } catch {
        // already stopped
      }
    }
    this.scheduledSources.clear();
  }

  private startPlayheadRaf(): void {
    const tick = () => {
      if (!this.isPlaying || !this.ctx) return;
      const store = useStudioStore.getState();
      const proj = store.project;
      const currentBeat = this.getCurrentBeat();

      if (this.isPreRolling) {
        const remSec = Math.max(0, beatsToSeconds(this.preRollPunchBeat - currentBeat, proj.bpm));
        if (currentBeat >= this.preRollPunchBeat) {
          this.isPreRolling = false;
          this.isRecording = true;
          store.setPreRollState(false, 0, this.preRollPunchBeat);
          store.setIsRecording(true);
          store.addToast('● ¡Grabando ahora! (sobrescribe solo esta pista)', 'info');
        } else if (Math.abs(remSec - store.preRollRemainingSec) >= 0.04) {
          store.setPreRollState(true, remSec, this.preRollPunchBeat);
        }
      }

      if (store.transportMode === 'pattern' && !(this.isRecording || this.isPreRolling)) {
        const dmTrack = this.getActiveDrumTrack(proj);
        const patBeats = (dmTrack?.drumMachine.stepCount || 16) * 0.25;
        if (currentBeat >= patBeats) {
          this.playStartBeat = 0;
          this.playStartCtxTime = this.ctx.currentTime + 0.01;
          this.lastScheduledBeat = 0;
          this.emitPlayhead(0);
        } else {
          this.emitPlayhead(currentBeat);
        }
      } else if (
        proj.loopEnabled &&
        !(this.isRecording || this.isPreRolling) &&
        currentBeat >= proj.loopEndBeat
      ) {
        this.playStartBeat = proj.loopStartBeat;
        this.playStartCtxTime = this.ctx.currentTime + 0.01;
        this.lastScheduledBeat = proj.loopStartBeat;
        this.emitPlayhead(proj.loopStartBeat);
      } else {
        this.emitPlayhead(currentBeat);
      }
      this.playheadRaf = requestAnimationFrame(tick);
    };
    this.playheadRaf = requestAnimationFrame(tick);
  }

  private startSchedulerLoop(): void {
    const LOOKAHEAD_SEC = 0.14;
    const schedule = () => {
      if (!this.isPlaying || !this.ctx) return;
      const ctx = this.ctx;
      const proj = useStudioStore.getState().project;
      const bpm = proj.bpm;

      const nowBeat = this.getCurrentBeat();
      const horizonBeat = nowBeat + secondsToBeats(LOOKAHEAD_SEC, bpm);

      let winStart = this.lastScheduledBeat;
      let winEnd = horizonBeat;
      const recordingOrPreRoll = this.isRecording || this.isPreRolling;

      if (useStudioStore.getState().transportMode === 'pattern' && !recordingOrPreRoll) {
        const dmTrack = this.getActiveDrumTrack(proj);
        const patBeats = (dmTrack?.drumMachine.stepCount || 16) * 0.25;
        if (winEnd >= patBeats) {
          this.scheduleWindow(ctx, proj, winStart, patBeats);
          const overflow = winEnd - patBeats;
          this.playStartBeat = 0;
          this.playStartCtxTime =
            ctx.currentTime + beatsToSeconds(Math.max(0, patBeats - nowBeat), bpm);
          winStart = 0;
          winEnd = overflow;
          this.scheduleWindow(ctx, proj, winStart, winEnd);
          this.lastScheduledBeat = winEnd;
          return;
        }
      } else if (proj.loopEnabled && !recordingOrPreRoll && winEnd >= proj.loopEndBeat) {
        this.scheduleWindow(ctx, proj, winStart, proj.loopEndBeat);
        const overflow = winEnd - proj.loopEndBeat;
        this.playStartBeat = proj.loopStartBeat;
        this.playStartCtxTime =
          ctx.currentTime + beatsToSeconds(proj.loopEndBeat - nowBeat, bpm);
        winStart = proj.loopStartBeat;
        winEnd = proj.loopStartBeat + overflow;
        this.scheduleWindow(ctx, proj, winStart, winEnd);
        this.lastScheduledBeat = winEnd;
        return;
      }

      if (winEnd > winStart) {
        this.scheduleWindow(ctx, proj, winStart, winEnd);
        this.lastScheduledBeat = winEnd;
      }
    };

    schedule();
    this.schedulerTimer = window.setInterval(schedule, 25);
  }

  private beatToCtxTime(beat: number, bpm: number): number {
    return this.playStartCtxTime + beatsToSeconds(beat - this.playStartBeat, bpm);
  }

  private scheduleWindow(
    ctx: AudioContext,
    proj: ProjectData,
    fromBeat: number,
    toBeat: number
  ): void {
    const bpm = proj.bpm;
    const hasSolo = proj.tracks.some((tr) => tr.solo);

    // Metronome click & negative-beat pre-roll cue clicks
    if (proj.metronomeEnabled || (this.isPreRolling && fromBeat < 0)) {
      const bpb = getBeatsPerBar(proj.timeSignature);
      const firstClick = Math.ceil(fromBeat);
      for (let b = firstClick; b < toBeat; b += 1) {
        if (b < fromBeat) continue;
        if (b < 0 && !this.isPreRolling) continue;
        if (b >= 0 && !proj.metronomeEnabled) continue;
        const t = this.beatToCtxTime(b, bpm);
        const mod = ((b % bpb) + bpb) % bpb;
        const isDownbeat = mod < 0.001 || Math.abs(mod - bpb) < 0.001;
        const vol = b < 0 ? Math.max(0.42, proj.metronomeVolume) : proj.metronomeVolume;
        this.playMetronomeClick(ctx, t, isDownbeat, vol);
      }
    }

    for (const track of proj.tracks) {
      const graph = this.trackGraphs.get(track.id);
      if (!graph) continue;
      const audible = !track.muted && (!hasSolo || track.solo);

      // Smooth automation updates inside window only when keyframes exist
      if (audible) {
        const tAt = Math.max(ctx.currentTime + 0.005, this.beatToCtxTime(Math.max(this.playStartBeat, toBeat), bpm));
        if (track.automation.volumePoints.length > 0) {
          const vol = evaluateAutomationAtBeat(track.automation.volumePoints, Math.max(0, toBeat), track.volume);
          graph.volumeGain.gain.cancelScheduledValues(ctx.currentTime);
          graph.volumeGain.gain.setValueAtTime(graph.volumeGain.gain.value, ctx.currentTime);
          graph.volumeGain.gain.linearRampToValueAtTime(vol, tAt);
        }
        if (track.automation.panPoints.length > 0) {
          const pan = evaluateAutomationAtBeat(track.automation.panPoints, Math.max(0, toBeat), track.pan);
          graph.panner.pan.cancelScheduledValues(ctx.currentTime);
          graph.panner.pan.setValueAtTime(graph.panner.pan.value, ctx.currentTime);
          graph.panner.pan.linearRampToValueAtTime(pan, tAt);
        }
      }

      if (!audible) continue;
      if (this.isTrackMutedForRecord(track.id)) continue;

      if (useStudioStore.getState().transportMode === 'pattern' && !(this.isRecording || this.isPreRolling)) {
        const dmTrack = this.getActiveDrumTrack(proj);
        if (dmTrack && track.id === dmTrack.id) {
          const patBeats = (dmTrack.drumMachine.stepCount || 16) * 0.25;
          const virtualClip: Clip = {
            id: '__pat__',
            trackId: dmTrack.id,
            name: 'Patrón',
            type: 'drum',
            startBeat: 0,
            durationBeats: patBeats,
            offsetSec: 0,
            loopLengthBeats: patBeats,
            gainDb: 0,
            fadeInSec: 0,
            fadeOutSec: 0,
            drumPatternId: dmTrack.drumMachine.activePattern,
          };
          this.scheduleClipInWindow(ctx, proj, dmTrack, graph.inputGain, virtualClip, fromBeat, toBeat, false);
        }
        continue;
      }
      const trackClips = proj.clips.filter((c) => c.trackId === track.id);
      for (const clip of trackClips) {
        this.scheduleClipInWindow(ctx, proj, track, graph.inputGain, clip, fromBeat, toBeat, false);
      }
    }
  }

  private scheduleClipInWindow(
    ctx: BaseAudioContext,
    proj: ProjectData,
    track: Track,
    dest: AudioNode,
    clip: Clip,
    fromBeat: number,
    toBeat: number,
    isOffline: boolean
  ): void {
    const bpm = proj.bpm;
    const clipStart = clip.startBeat;
    const clipEnd = clip.startBeat + clip.durationBeats;
    if (clipEnd <= fromBeat || clipStart >= toBeat) return;

    const toTime = (beat: number) =>
      isOffline ? beatsToSeconds(beat, bpm) : this.beatToCtxTime(beat, bpm);

    if (clip.type === 'audio' && clip.audioBufferId) {
      const buffer = clip.reversed
        ? audioBufferRegistry.getReversed(ctx, clip.audioBufferId)
        : audioBufferRegistry.get(clip.audioBufferId);
      if (!buffer) return;

      const cycleBeats = clip.loopLengthBeats > 0 ? clip.loopLengthBeats : clip.durationBeats;
      const numCycles = Math.max(1, Math.ceil(clip.durationBeats / Math.max(0.25, cycleBeats)));

      for (let cyc = 0; cyc < numCycles; cyc++) {
        const segStart = clipStart + cyc * cycleBeats;
        const segEnd = Math.min(clipEnd, segStart + cycleBeats);
        if (segStart >= fromBeat && segStart < toBeat) {
          const segDurSec = beatsToSeconds(segEnd - segStart, bpm);
          this.triggerAudioSegment(
            ctx,
            dest,
            buffer,
            clip,
            toTime(segStart),
            clip.offsetSec,
            segDurSec,
            cyc === 0,
            cyc === numCycles - 1,
            isOffline
          );
        } else if (
          !isOffline &&
          Math.abs(fromBeat - this.playStartBeat) < 1e-6 &&
          segStart < this.playStartBeat &&
          segEnd > this.playStartBeat
        ) {
          // If playback began inside this segment, trigger partial offset once
          const localOffsetSec = beatsToSeconds(this.playStartBeat - segStart, bpm);
          const remainSec = beatsToSeconds(segEnd - this.playStartBeat, bpm);
          this.triggerAudioSegment(
            ctx,
            dest,
            buffer,
            clip,
            toTime(this.playStartBeat),
            clip.offsetSec + localOffsetSec,
            remainSec,
            cyc === 0 && localOffsetSec === 0,
            cyc === numCycles - 1,
            isOffline
          );
        }
      }
    } else if (clip.type === 'midi' && clip.notes) {
      for (const note of clip.notes) {
        const absStart = clipStart + note.startBeat;
        if (absStart >= clipEnd) continue;
        if (!(absStart >= fromBeat && absStart < toBeat)) continue;
        const effDurBeats = Math.min(note.durationBeats, clipEnd - absStart);
        const startTime = toTime(absStart);
        const durSec = beatsToSeconds(Math.max(0.05, effDurBeats), bpm);
        const gainMul = dbToGain(clip.gainDb);

        if (track.type === 'sampler') {
          const padIdx = ((note.pitch - 36) % 16 + 16) % 16;
          const pad = track.samplerPads[padIdx];
          if (pad) {
            triggerSamplerPad(ctx, dest, pad, startTime, durSec, note.velocity * gainMul);
          }
        } else {
          scheduleSynthNote(
            ctx,
            dest,
            track.instrumentPreset,
            track.synthParams,
            note.pitch,
            startTime,
            durSec,
            note.velocity * gainMul
          );
        }
      }
    } else if (clip.type === 'drum') {
      const patId = clip.drumPatternId || track.drumMachine.activePattern;
      const pattern = track.drumMachine.patterns[patId];
      if (!pattern) return;
      const stepBeats = 0.25; // 16th notes
      const hasDrumSolo = track.drumMachine.sounds.some((s) => s.solo);

      const numSteps = track.drumMachine.stepCount || 16;
      const swingNorm = clamp((track.drumMachine.swing ?? 0) / 100, 0, 0.75);
      const firstStepBeat = Math.max(clipStart, Math.floor(Math.max(0, fromBeat) / stepBeats) * stepBeats);
      for (let b = firstStepBeat; b < Math.min(clipEnd, toBeat); b += stepBeats) {
        if (!(b >= fromBeat && b < toBeat)) continue;
        const stepIdx = Math.floor(((b - clipStart) / stepBeats) + 0.0001) % numSteps;
        const swingOffsetBeats = stepIdx % 2 === 1 ? stepBeats * swingNorm * 0.48 : 0;
        const t = toTime(b + swingOffsetBeats);
        const gainMul = dbToGain(clip.gainDb);

        for (const sound of track.drumMachine.sounds) {
          if (sound.muted || (hasDrumSolo && !sound.solo)) continue;
          const row = pattern[sound.id];
          if (row && row[stepIdx]) {
            const stepVel = track.drumMachine.velocities?.[patId]?.[sound.id]?.[stepIdx] ?? 1.0;
            triggerDrumSound(ctx, dest, track.drumMachine.kit, sound, t, gainMul * stepVel, track.drumMachine.kickStyle);
          }
        }
      }
    }
  }

  private triggerAudioSegment(
    ctx: BaseAudioContext,
    dest: AudioNode,
    buffer: AudioBuffer,
    clip: Clip,
    startTime: number,
    offsetSec: number,
    durationSec: number,
    applyFadeIn: boolean,
    applyFadeOut: boolean,
    isOffline: boolean
  ): void {
    const safeOffset = clamp(offsetSec, 0, Math.max(0, buffer.duration - 0.01));
    const maxLen = Math.max(0, buffer.duration - safeOffset);
    const playLen = Math.min(durationSec, maxLen);
    if (playLen <= 0.005) return;

    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const gain = ctx.createGain();
    const baseGain = dbToGain(clip.gainDb);
    const t0 = Math.max(ctx.currentTime, startTime);
    gain.gain.setValueAtTime(baseGain, t0);

    if (applyFadeIn && clip.fadeInSec > 0.005) {
      const fi = Math.min(clip.fadeInSec, playLen * 0.5);
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.linearRampToValueAtTime(baseGain, t0 + fi);
    }
    if (applyFadeOut && clip.fadeOutSec > 0.005) {
      const fo = Math.min(clip.fadeOutSec, playLen * 0.5);
      gain.gain.setValueAtTime(baseGain, t0 + playLen - fo);
      gain.gain.linearRampToValueAtTime(0.0001, t0 + playLen);
    }

    src.connect(gain);
    gain.connect(dest);
    src.start(t0, safeOffset, playLen);

    if (!isOffline) {
      this.scheduledSources.set(src, clip.trackId);
      src.onended = () => {
        this.scheduledSources.delete(src);
        try {
          gain.disconnect();
        } catch {
          // ignore
        }
      };
    }
  }

  private playMetronomeClick(
    ctx: BaseAudioContext,
    time: number,
    isDownbeat: boolean,
    volume: number
  ): void {
    const t0 = Math.max(ctx.currentTime, time);
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(isDownbeat ? 1560 : 1040, t0);
    const v = clamp(volume, 0, 1) * (isDownbeat ? 0.35 : 0.22);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(v, t0 + 0.002);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.045);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + 0.06);
  }

  // ---- Microphone, Monitoring & Recording ----
  async ensureMicrophone(): Promise<MediaStream | null> {
    const ctx = await this.init();
    if (ctx.state === 'suspended') {
      await ctx.resume().catch(() => {});
    }

    // Re-check if existing mic stream tracks are still live
    if (this.micStream && this.micSource) {
      const liveTracks = this.micStream.getAudioTracks().filter((tr) => tr.readyState === 'live');
      if (liveTracks.length > 0) {
        return this.micStream;
      }
      try {
        this.micSource.disconnect();
      } catch {
        // ignore
      }
      this.micSource = null;
      this.micStream = null;
      this.micAnalyser = null;
      this.trackGraphs.forEach((g) => {
        g.monitorMode = 'none';
      });
    }

    if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
      useStudioStore
        .getState()
        .addToast('Tu navegador no permite acceso al micrófono en este contexto.', 'error');
      return null;
    }

    try {
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: false,
            noiseSuppression: false,
            autoGainControl: false,
            latency: { ideal: 0 },
          } as MediaTrackConstraints,
        });
      } catch (firstErr) {
        const firstName = firstErr instanceof Error ? firstErr.name : '';
        if (firstName === 'OverconstrainedError' || firstName === 'TypeError') {
          try {
            stream = await navigator.mediaDevices.getUserMedia({
              audio: {
                echoCancellation: false,
                noiseSuppression: false,
                autoGainControl: false,
              },
            });
          } catch {
            stream = await navigator.mediaDevices.getUserMedia({ audio: true });
          }
        } else {
          throw firstErr;
        }
      }

      this.micStream = stream;
      this.micSource = ctx.createMediaStreamSource(stream);
      this.micAnalyser = ctx.createAnalyser();
      this.micAnalyser.fftSize = 512;
      this.micSource.connect(this.micAnalyser);

      // Reset recorder bindings if stream changed
      if (this.recorderNode) {
        try {
          this.recorderNode.disconnect();
        } catch {
          // ignore
        }
        this.recorderNode = null;
      }
      if (this.scriptRecorder) {
        try {
          this.scriptRecorder.disconnect();
        } catch {
          // ignore
        }
        this.scriptRecorder = null;
      }

      this.syncGraphWithProject(useStudioStore.getState().project);
      return stream;
    } catch (err) {
      const name = err instanceof Error ? err.name : '';
      let msg = 'No se pudo acceder al micrófono. Verificá los permisos del navegador.';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        msg = 'Permiso de micrófono denegado. Habilitalo en el ícono de candado del navegador.';
      } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
        msg = 'No se detectó ningún micrófono conectado.';
      } else if (name === 'NotReadableError' || name === 'TrackStartError') {
        msg = 'El micrófono está ocupado por otra aplicación.';
      }
      useStudioStore.getState().addToast(msg, 'error');
      console.error('Mic error:', err);
      return null;
    }
  }

  getMicStream(): MediaStream | null {
    return this.micStream;
  }

  getRecordingState(): {
    isRecording: boolean;
    isPreRolling: boolean;
    startBeat: number;
    punchBeat: number;
    trackIds: string[];
  } {
    return {
      isRecording: this.isRecording,
      isPreRolling: this.isPreRolling,
      startBeat: this.recStartBeat,
      punchBeat: this.preRollPunchBeat,
      trackIds: this.recTrackIds,
    };
  }

  cancelPreRoll(silent = false): void {
    if (!this.isPreRolling) return;
    this.isPreRolling = false;
    if (this.ctx && this.recorderNode) {
      const recParam = this.recorderNode.parameters.get('recording');
      recParam?.cancelScheduledValues(this.ctx.currentTime);
      recParam?.setValueAtTime(0, this.ctx.currentTime);
    }
    this.recChunksL = [];
    this.recChunksR = [];
    this.recTotalSamples = 0;
    this.recTrackIds = [];
    this.stopScheduledOnly();
    this.isPlaying = false;
    const restoreBeat = Math.max(0, this.preRollPunchBeat);
    const store = useStudioStore.getState();
    store.setPreRollState(false, 0, restoreBeat);
    store.setIsPlaying(false);
    store.setPlayheadBeat(restoreBeat);
    this.emitPlayhead(restoreBeat);
    if (!silent) {
      store.addToast('Pre-roll de grabación cancelado', 'info');
    }
  }

  async toggleRecord(): Promise<void> {
    if (this.countInTimer !== null) {
      window.clearInterval(this.countInTimer);
      this.countInTimer = null;
      useStudioStore.getState().setCountInRemaining(0);
      useStudioStore.getState().addToast('Cuenta regresiva cancelada', 'info');
      return;
    }
    if (this.isPreRolling) {
      this.cancelPreRoll();
      return;
    }
    if (this.isRecording) {
      this.stopRecording();
      return;
    }
    const store = useStudioStore.getState();
    const isRecordable = (t: Track) =>
      t.type === 'voice' || t.type === 'guitar' || t.type === 'bass';
    const selectedArmed = store.project.tracks.find(
      (t) => t.id === store.selectedTrackId && t.armed
    );
    const firstArmed = store.project.tracks.find((t) => t.armed);
    const selectedRecordable = store.project.tracks.find(
      (t) => t.id === store.selectedTrackId && isRecordable(t)
    );

    const targetTrack = selectedArmed || firstArmed || selectedRecordable || null;
    if (!targetTrack) {
      store.addToast('Seleccioná o armá (botón R) la pista donde querés grabar.', 'warning');
      return;
    }

    const armedCount = store.project.tracks.filter((t) => t.armed).length;
    if (!targetTrack.armed) {
      store.setArmedTrack(targetTrack.id);
      store.addToast(`Pista "${targetTrack.name}" armada para grabar`, 'info');
    } else if (armedCount > 1) {
      store.setArmedTrack(targetTrack.id);
    }

    const stream = await this.ensureMicrophone();
    if (!stream || !this.ctx || !this.micSource) return;

    const ctx = this.ctx;
    const freshStore = useStudioStore.getState();
    if (freshStore.transportMode === 'pattern') {
      freshStore.setTransportMode('song');
    }

    const punchInBeat = Math.max(
      0,
      this.isPlaying ? this.getCurrentBeat() : freshStore.playheadBeat
    );
    const preRollSec = freshStore.recordingPreRollSec;

    if (preRollSec > 0) {
      const preRollBeats = secondsToBeats(preRollSec, freshStore.project.bpm);
      const preRollStartBeat = punchInBeat - preRollBeats;

      this.recChunksL = [];
      this.recChunksR = [];
      this.recTotalSamples = 0;
      this.recTrackIds = [targetTrack.id];
      this.recStartBeat = punchInBeat;
      this.preRollPunchBeat = punchInBeat;
      this.isPreRolling = true;
      this.isRecording = false;
      this.stopScheduledForTracks([targetTrack.id]);

      freshStore.setPreRollState(true, preRollSec, punchInBeat);
      await this.play(preRollStartBeat);

      const punchCtxTime = this.beatToCtxTime(punchInBeat, freshStore.project.bpm);
      this.recAnchorCtxTime = punchCtxTime;
      this.recArmedCtxTime = punchCtxTime;
      this.prepareRecorderNodes(ctx, punchCtxTime);

      freshStore.addToast(
        `Pre-roll ${preRollSec}s: escuchando guía antes de grabar en "${targetTrack.name}"...`,
        'info'
      );
      return;
    }

    const countInBars = freshStore.project.countInBars;
    const bpb = getBeatsPerBar(freshStore.project.timeSignature);

    if (countInBars > 0) {
      const totalCountBeats = countInBars * bpb;
      const beatMs = (60 / freshStore.project.bpm) * 1000;
      let remaining = totalCountBeats;
      this.lastCountInBeat = remaining;
      freshStore.setCountInRemaining(remaining);
      this.playMetronomeClick(
        ctx,
        ctx.currentTime + 0.01,
        true,
        Math.max(0.45, freshStore.project.metronomeVolume)
      );

      this.countInTimer = window.setInterval(() => {
        remaining--;
        if (remaining <= 0) {
          if (this.countInTimer !== null) {
            window.clearInterval(this.countInTimer);
            this.countInTimer = null;
          }
          useStudioStore.getState().setCountInRemaining(0);
          this.beginActualRecording([targetTrack.id]);
        } else {
          const isDownbeat = remaining % bpb === 0;
          this.playMetronomeClick(
            ctx,
            ctx.currentTime + 0.01,
            isDownbeat,
            Math.max(0.45, useStudioStore.getState().project.metronomeVolume)
          );
          useStudioStore.getState().setCountInRemaining(remaining);
        }
      }, beatMs);
      void this.lastCountInBeat;
    } else {
      await this.beginActualRecording([targetTrack.id]);
    }
  }

  private prepareRecorderNodes(ctx: AudioContext, armCtxTime: number): void {
    if (!this.micSource) return;
    if (!this.recorderSilentGain) {
      this.recorderSilentGain = ctx.createGain();
      this.recorderSilentGain.gain.value = 0;
      this.recorderSilentGain.connect(ctx.destination);
    }

    let usingWorklet = false;
    if (this.workletsReady) {
      try {
        if (!this.recorderNode) {
          this.recorderNode = new AudioWorkletNode(ctx, 'recorder-processor', {
            numberOfInputs: 1,
            numberOfOutputs: 1,
            outputChannelCount: [2],
          });
          this.recorderNode.port.onmessage = (e) => {
            if (e.data?.type === 'chunk') {
              const l = e.data.left as Float32Array;
              const r = e.data.right as Float32Array;
              this.recChunksL.push(l);
              this.recChunksR.push(r);
              this.recTotalSamples += l.length;
            }
          };
          this.micSource.connect(this.recorderNode);
          this.recorderNode.connect(this.recorderSilentGain);
        }
        const recParam = this.recorderNode.parameters.get('recording');
        recParam?.cancelScheduledValues(ctx.currentTime);
        if (armCtxTime > ctx.currentTime + 0.005) {
          recParam?.setValueAtTime(0, ctx.currentTime);
          recParam?.setValueAtTime(1, armCtxTime);
        } else {
          recParam?.setValueAtTime(1, ctx.currentTime);
        }
        usingWorklet = true;
      } catch (err) {
        console.warn('AudioWorklet recorder falló, usando ScriptProcessorNode fallback:', err);
        this.recorderNode = null;
      }
    }

    if (!usingWorklet) {
      if (!this.scriptRecorder) {
        const proc = ctx.createScriptProcessor(4096, 2, 2);
        proc.onaudioprocess = (ev) => {
          const activeNow =
            this.isRecording || (this.isPreRolling && ctx.currentTime >= this.recArmedCtxTime);
          if (!activeNow) return;
          const inL = ev.inputBuffer.getChannelData(0);
          const inR = ev.inputBuffer.numberOfChannels > 1 ? ev.inputBuffer.getChannelData(1) : inL;
          this.recChunksL.push(new Float32Array(inL));
          this.recChunksR.push(new Float32Array(inR));
          this.recTotalSamples += inL.length;
        };
        this.micSource.connect(proc);
        proc.connect(this.recorderSilentGain);
        this.scriptRecorder = proc;
      }
    }
  }

  getHardwareLatencyInfo(): LatencyHardwareInfo {
    return getHardwareLatencyInfo(this.ctx);
  }

  async runLatencyCalibration(
    onProgress?: (p: LatencyCalibrationProgress) => void,
    signal?: AbortSignal
  ): Promise<LatencyCalibrationResult> {
    if (this.isPlaying) {
      this.stop();
    }
    const stream = await this.ensureMicrophone();
    if (!stream || !this.ctx || !this.micSource) {
      return {
        ok: false,
        measuredMs: 0,
        confidence: 0,
        pulsesDetected: 0,
        totalPulses: 5,
        pulseLagsMs: [],
        peakMicLevel: 0,
        reason: 'no-mic',
        message:
          'No se pudo acceder al micrófono. Verificá los permisos del navegador o usá el deslizador manual.',
      };
    }

    this.calibratingLatency = true;
    this.syncGraphWithProject(useStudioStore.getState().project);
    try {
      return await runLatencyCalibrationTest({
        ctx: this.ctx,
        micSource: this.micSource,
        workletsReady: this.workletsReady,
        onProgress,
        signal,
      });
    } finally {
      this.calibratingLatency = false;
      this.syncGraphWithProject(useStudioStore.getState().project);
    }
  }

  private async beginActualRecording(trackIds: string[]): Promise<void> {
    if (!this.ctx || !this.micSource) return;
    const ctx = this.ctx;
    if (ctx.state === 'suspended') {
      await ctx.resume().catch(() => {});
    }
    const store = useStudioStore.getState();

    this.recChunksL = [];
    this.recChunksR = [];
    this.recTotalSamples = 0;
    this.recTrackIds = trackIds;
    this.isRecording = true;
    this.stopScheduledForTracks(trackIds);

    if (this.isPlaying) {
      this.recStartBeat = Math.max(0, this.getCurrentBeat());
    } else {
      this.recStartBeat = Math.max(0, store.playheadBeat);
      await this.play(this.recStartBeat);
    }

    const beatStartCtxTime = this.beatToCtxTime(this.recStartBeat, store.project.bpm);
    const armTime = Math.max(ctx.currentTime, beatStartCtxTime);
    this.recAnchorCtxTime = beatStartCtxTime;
    this.recArmedCtxTime = armTime;

    this.prepareRecorderNodes(ctx, armTime);

    store.setIsRecording(true);
    store.addToast('Grabando (sobrescribe solo esta pista)...', 'info');
  }

  stopRecording(): void {
    if (!this.isRecording || !this.ctx) return;
    const ctx = this.ctx;
    if (this.recorderNode) {
      this.recorderNode.parameters.get('recording')?.setValueAtTime(0, ctx.currentTime);
      this.recorderNode.port.postMessage({ type: 'flush' });
    }
    this.isRecording = false;
    const store = useStudioStore.getState();
    store.setIsRecording(false);
    const startBeat = this.recStartBeat;
    const anchorCtxTime = this.recAnchorCtxTime;
    const armedCtxTime = this.recArmedCtxTime;
    const trackIds = [...this.recTrackIds];

    // Wait briefly for in-flight AudioWorklet flush message
    setTimeout(() => {
      const totalSamples = this.recTotalSamples;
      const chunksL = this.recChunksL;
      const chunksR = this.recChunksR;
      this.recChunksL = [];
      this.recChunksR = [];
      this.recTotalSamples = 0;

      if (totalSamples < 128) {
        store.addToast('Grabación muy corta, descartada.', 'warning');
        return;
      }
      const ab = ctx.createBuffer(2, totalSamples, ctx.sampleRate);
      const outL = ab.getChannelData(0);
      const outR = ab.getChannelData(1);
      let pos = 0;
      for (let i = 0; i < chunksL.length; i++) {
        outL.set(chunksL[i], pos);
        outR.set(chunksR[i], pos);
        pos += chunksL[i].length;
      }
      const bufferId = uid('rec');
      audioBufferRegistry.set(bufferId, ab);

      const latencyMs = useStudioStore.getState().recordingLatencyMs;
      const netOffsetSec = anchorCtxTime - armedCtxTime + latencyMs / 1000;
      const bpm = useStudioStore.getState().project.bpm;

      let offsetSec = 0;
      let clipStartBeat = startBeat;
      let durBeats = secondsToBeats(ab.duration, bpm);

      if (netOffsetSec >= 0) {
        offsetSec = clamp(netOffsetSec, 0, Math.max(0, ab.duration - 0.1));
        clipStartBeat = startBeat;
        durBeats = secondsToBeats(Math.max(0.1, ab.duration - offsetSec), bpm);
      } else {
        offsetSec = 0;
        clipStartBeat = Math.max(0, startBeat + secondsToBeats(-netOffsetSec, bpm));
        durBeats = secondsToBeats(ab.duration, bpm);
      }

      const createdClips: Clip[] = [];
      for (const trackId of trackIds) {
        const track = useStudioStore.getState().project.tracks.find((t) => t.id === trackId);
        if (!track) continue;
        createdClips.push({
          id: uid('clip'),
          trackId,
          name: `Toma ${new Date().toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' })}`,
          type: 'audio',
          startBeat: clipStartBeat,
          durationBeats: Math.max(0.5, durBeats),
          offsetSec,
          loopLengthBeats: 0,
          gainDb: 0,
          fadeInSec: 0.01,
          fadeOutSec: 0.01,
          audioBufferId: bufferId,
          appliedLatencyMs: latencyMs,
        });
      }

      useStudioStore.getState().addClipsWithOverwrite(createdClips);

      const savedTrackName =
        createdClips.length > 0
          ? useStudioStore.getState().project.tracks.find((t) => t.id === createdClips[0].trackId)?.name ??
            'la pista'
          : 'la pista';

      if (latencyMs !== 0) {
        store.addToast(
          `Toma guardada en "${savedTrackName}" (${latencyMs > 0 ? '-' : '+'}${Math.abs(latencyMs)} ms · Ctrl+Z para deshacer)`,
          'success'
        );
      } else {
        store.addToast(
          `Toma guardada en "${savedTrackName}" (solo se reemplazó esta pista · Ctrl+Z para deshacer)`,
          'success'
        );
      }
    }, 90);
  }

  // Record a single sample directly into a Sampler Pad
  async recordPadSample(durationSec = 2.0): Promise<string | null> {
    const stream = await this.ensureMicrophone();
    if (!stream || !this.ctx || !this.micSource) return null;
    const ctx = this.ctx;

    const chunksL: Float32Array[] = [];
    const chunksR: Float32Array[] = [];
    let total = 0;

    if (!this.recorderSilentGain) {
      this.recorderSilentGain = ctx.createGain();
      this.recorderSilentGain.gain.value = 0;
      this.recorderSilentGain.connect(ctx.destination);
    }

    if (this.workletsReady) {
      const node = new AudioWorkletNode(ctx, 'recorder-processor', {
        numberOfInputs: 1,
        numberOfOutputs: 1,
        outputChannelCount: [2],
      });
      node.port.onmessage = (e) => {
        if (e.data?.type === 'chunk') {
          chunksL.push(e.data.left);
          chunksR.push(e.data.right);
          total += e.data.left.length;
        }
      };
      this.micSource.connect(node);
      node.connect(this.recorderSilentGain);
      node.parameters.get('recording')?.setValueAtTime(1, ctx.currentTime);

      await new Promise((res) => setTimeout(res, durationSec * 1000));
      node.parameters.get('recording')?.setValueAtTime(0, ctx.currentTime);
      node.port.postMessage({ type: 'flush' });
      await new Promise((res) => setTimeout(res, 80));

      try {
        this.micSource.disconnect(node);
        node.disconnect();
      } catch {
        // ignore
      }
    } else {
      const proc = ctx.createScriptProcessor(4096, 2, 2);
      let active = true;
      proc.onaudioprocess = (ev) => {
        if (!active) return;
        const inL = ev.inputBuffer.getChannelData(0);
        const inR = ev.inputBuffer.numberOfChannels > 1 ? ev.inputBuffer.getChannelData(1) : inL;
        chunksL.push(new Float32Array(inL));
        chunksR.push(new Float32Array(inR));
        total += inL.length;
      };
      this.micSource.connect(proc);
      proc.connect(this.recorderSilentGain);
      await new Promise((res) => setTimeout(res, durationSec * 1000));
      active = false;
      try {
        this.micSource.disconnect(proc);
        proc.disconnect();
      } catch {
        // ignore
      }
    }

    if (total < 128) return null;
    const ab = ctx.createBuffer(2, total, ctx.sampleRate);
    const outL = ab.getChannelData(0);
    const outR = ab.getChannelData(1);
    let pos = 0;
    for (let i = 0; i < chunksL.length; i++) {
      outL.set(chunksL[i], pos);
      outR.set(chunksR[i], pos);
      pos += chunksL[i].length;
    }
    const id = uid('padrec');
    audioBufferRegistry.set(id, ab);
    return id;
  }

  // ---- Interactive Live Triggers (Keyboard, Piano Roll, Drum Pads, Sampler) ----
  async triggerLiveNoteOn(trackId: string, midiPitch: number, velocity = 0.85): Promise<void> {
    const ctx = await this.init();
    if (ctx.state === 'suspended') {
      await ctx.resume().catch(() => {});
    }
    const track = useStudioStore.getState().project.tracks.find((t) => t.id === trackId);
    const graph = this.trackGraphs.get(trackId);
    if (!track || !graph) return;

    const key = `${trackId}:${midiPitch}`;
    this.triggerLiveNoteOff(trackId, midiPitch);

    if (track.type === 'sampler') {
      const padIdx = ((midiPitch - 36) % 16 + 16) % 16;
      const pad = track.samplerPads[padIdx];
      if (!pad) return;
      const voice = triggerSamplerPad(ctx, graph.inputGain, pad, ctx.currentTime, undefined, velocity);
      if (voice) {
        this.liveSamplerVoices.set(key, voice);
      }
      return;
    }

    const handle = scheduleSynthNote(
      ctx,
      graph.inputGain,
      track.instrumentPreset,
      track.synthParams,
      midiPitch,
      ctx.currentTime,
      6.0,
      velocity
    );
    this.liveNoteStops.set(key, handle.stopNow);
  }

  triggerLiveNoteOff(trackId: string, midiPitch: number): void {
    const key = `${trackId}:${midiPitch}`;
    const stopSynth = this.liveNoteStops.get(key);
    if (stopSynth) {
      stopSynth();
      this.liveNoteStops.delete(key);
    }
    const voice = this.liveSamplerVoices.get(key);
    if (voice) {
      const track = useStudioStore.getState().project.tracks.find((t) => t.id === trackId);
      const padIdx = ((midiPitch - 36) % 16 + 16) % 16;
      const pad = track?.samplerPads[padIdx];
      if (pad && pad.mode !== 'one-shot') {
        voice.stop();
      }
      this.liveSamplerVoices.delete(key);
    }
  }

  async triggerLiveDrum(trackId: string, soundId: string): Promise<void> {
    const ctx = await this.init();
    if (ctx.state === 'suspended') {
      await ctx.resume().catch(() => {});
    }
    const track = useStudioStore.getState().project.tracks.find((t) => t.id === trackId);
    const graph = this.trackGraphs.get(trackId);
    if (!track || !graph) return;
    const sound = track.drumMachine.sounds.find((s) => s.id === soundId);
    if (!sound) return;
    triggerDrumSound(ctx, graph.inputGain, track.drumMachine.kit, sound, ctx.currentTime, 1.0, track.drumMachine.kickStyle);
  }

  async triggerLiveSamplerPad(trackId: string, padIndex: number): Promise<void> {
    const ctx = await this.init();
    if (ctx.state === 'suspended') {
      await ctx.resume().catch(() => {});
    }
    const track = useStudioStore.getState().project.tracks.find((t) => t.id === trackId);
    const graph = this.trackGraphs.get(trackId);
    if (!track || !graph) return;
    const pad = track.samplerPads[padIndex];
    if (!pad) return;
    const key = `${trackId}:pad:${padIndex}`;
    this.liveSamplerVoices.get(key)?.stop();
    const voice = triggerSamplerPad(ctx, graph.inputGain, pad, ctx.currentTime, undefined, 1.0);
    if (voice) this.liveSamplerVoices.set(key, voice);
  }

  stopLiveSamplerPad(trackId: string, padIndex: number): void {
    const key = `${trackId}:pad:${padIndex}`;
    const track = useStudioStore.getState().project.tracks.find((t) => t.id === trackId);
    const pad = track?.samplerPads[padIndex];
    if (pad && pad.mode !== 'one-shot') {
      this.liveSamplerVoices.get(key)?.stop();
    }
    this.liveSamplerVoices.delete(key);
  }

  // ---- Offline Rendering & Export (WAV / MP3 / Stems ZIP) ----
  private computeProjectEndBeat(proj: ProjectData): number {
    let maxBeat = proj.loopEnabled ? proj.loopEndBeat : 16;
    for (const c of proj.clips) {
      maxBeat = Math.max(maxBeat, c.startBeat + c.durationBeats);
    }
    return Math.max(4, maxBeat);
  }

  private async renderProjectOffline(
    proj: ProjectData,
    onlyTrackId?: string,
    includeMastering = true
  ): Promise<AudioBuffer> {
    const sampleRate = 44100;
    const endBeat = this.computeProjectEndBeat(proj);
    const tailSec = 2.0; // reverb/delay tail
    const totalSec = beatsToSeconds(endBeat, proj.bpm) + tailSec;
    const length = Math.ceil(totalSec * sampleRate);

    const offline = new OfflineAudioContext(2, length, sampleRate);
    await ensureWorkletsLoaded(offline);

    const hasGrandPiano = (onlyTrackId
      ? proj.tracks.filter((tr) => tr.id === onlyTrackId)
      : proj.tracks
    ).some((tr) => tr.type === 'instrument' && tr.instrumentPreset === 'grand-piano');
    if (hasGrandPiano) {
      await Promise.race([
        preloadGrandPiano(offline).catch(() => false),
        new Promise<boolean>((resolve) => setTimeout(() => resolve(false), 3500)),
      ]);
    }

    const masterBus = offline.createGain();
    const masterVol = offline.createGain();
    masterVol.gain.value = proj.masterVolume;

    if (includeMastering && proj.mastering.enabled) {
      const m = createMasteringEngine(offline, { ...proj.mastering, bypassAB: false });
      masterBus.connect(m.input);
      m.output.connect(masterVol);
    } else {
      masterBus.connect(masterVol);
    }
    masterVol.connect(offline.destination);

    const hasSolo = !onlyTrackId && proj.tracks.some((tr) => tr.solo);
    const tracksToRender = onlyTrackId
      ? proj.tracks.filter((tr) => tr.id === onlyTrackId)
      : proj.tracks;

    for (const track of tracksToRender) {
      if (!onlyTrackId && (track.muted || (hasSolo && !track.solo))) continue;

      const inputGain = offline.createGain();
      const autoPitch = createAutoPitchNode(offline, track.autoPitch, proj.key, proj.scale);
      inputGain.connect(autoPitch.input);

      let cursor: AudioNode = autoPitch.output;
      for (const fx of track.fxChain) {
        if (!fx.enabled) continue;
        const node = createFxPluginNode(offline, fx, proj.bpm);
        cursor.connect(node.input);
        cursor = node.output;
      }

      const volGain = offline.createGain();
      volGain.gain.setValueAtTime(
        evaluateAutomationAtBeat(track.automation.volumePoints, 0, track.volume),
        0
      );
      const panner = offline.createStereoPanner();
      panner.pan.setValueAtTime(
        evaluateAutomationAtBeat(track.automation.panPoints, 0, track.pan),
        0
      );

      // Schedule automation ramps
      const volPts = [...track.automation.volumePoints].sort((a, b) => a.beat - b.beat);
      for (const pt of volPts) {
        volGain.gain.linearRampToValueAtTime(pt.value, beatsToSeconds(pt.beat, proj.bpm));
      }
      const panPts = [...track.automation.panPoints].sort((a, b) => a.beat - b.beat);
      for (const pt of panPts) {
        panner.pan.linearRampToValueAtTime(pt.value, beatsToSeconds(pt.beat, proj.bpm));
      }

      cursor.connect(volGain);
      volGain.connect(panner);
      panner.connect(masterBus);

      const clips = proj.clips.filter((c) => c.trackId === track.id);
      for (const clip of clips) {
        this.scheduleClipInWindow(offline, proj, track, inputGain, clip, 0, endBeat, true);
      }
    }

    return offline.startRendering();
  }

  async exportMix(options: {
    format: 'wav' | 'mp3';
    bitDepth: 16 | 24;
    mp3Bitrate: 192 | 320;
    onProgress?: (pct: number, label: string) => void;
  }): Promise<{ data: Uint8Array; filename: string; mimeType: string }> {
    const proj = useStudioStore.getState().project;
    options.onProgress?.(15, 'Renderizando mezcla con OfflineAudioContext...');
    const buffer = await this.renderProjectOffline(proj, undefined, true);
    const safeName = proj.name.replace(/[^\w\- áéíóúÁÉÍÓÚñÑ]/g, '').trim() || 'OndaStudio_Mix';

    if (options.format === 'wav') {
      options.onProgress?.(75, `Codificando WAV (${options.bitDepth}-bit)...`);
      const data = encodeWav(buffer, options.bitDepth);
      options.onProgress?.(100, '¡Listo!');
      return { data, filename: `${safeName}.wav`, mimeType: 'audio/wav' };
    } else {
      options.onProgress?.(75, `Codificando MP3 (${options.mp3Bitrate} kbps)...`);
      const data = encodeMp3(buffer, options.mp3Bitrate);
      options.onProgress?.(100, '¡Listo!');
      return { data, filename: `${safeName}.mp3`, mimeType: 'audio/mpeg' };
    }
  }

  async exportStems(options: {
    bitDepth: 16 | 24;
    onProgress?: (pct: number, label: string) => void;
  }): Promise<{ data: Uint8Array; filename: string; mimeType: string }> {
    const proj = useStudioStore.getState().project;
    const files: { name: string; data: Uint8Array }[] = [];
    const total = Math.max(1, proj.tracks.length);

    for (let i = 0; i < proj.tracks.length; i++) {
      const tr = proj.tracks[i];
      options.onProgress?.(
        Math.round((i / total) * 90),
        `Renderizando pista ${i + 1}/${total}: ${tr.name}...`
      );
      const buf = await this.renderProjectOffline(proj, tr.id, false);
      const wav = encodeWav(buf, options.bitDepth);
      const safeTrack = tr.name.replace(/[^\w\-]/g, '_') || `Track_${i + 1}`;
      files.push({ name: `${String(i + 1).padStart(2, '0')}_${safeTrack}.wav`, data: wav });
    }

    options.onProgress?.(95, 'Empaquetando Stems en ZIP...');
    const zip = buildZip(files);
    options.onProgress?.(100, '¡Stems listos!');
    const safeName = proj.name.replace(/[^\w\-]/g, '_') || 'OndaStudio_Project';
    return { data: zip, filename: `${safeName}_Stems.zip`, mimeType: 'application/zip' };
  }
}

export const audioEngine = new AudioEngineImpl();
