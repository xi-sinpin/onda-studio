export type TrackType = 'voice' | 'instrument' | 'drums' | 'sampler' | 'guitar' | 'bass';

export type NoteName =
  | 'C'
  | 'C#'
  | 'D'
  | 'D#'
  | 'E'
  | 'F'
  | 'F#'
  | 'G'
  | 'G#'
  | 'A'
  | 'A#'
  | 'B';

export type ScaleType = 'chromatic' | 'major' | 'minor';

export type AutoPitchMode =
  | 'classic'
  | 'duet'
  | 'robot'
  | 'big-harmony'
  | 'modern-rap'
  | 'trap-melodic';

export interface AutoPitchSettings {
  enabled: boolean;
  amount: number; // 0..100
  speed: number; // 0..100
  mode: AutoPitchMode;
  syncProjectKey: boolean;
  key: NoteName;
  scale: ScaleType;
  humanize?: number; // 0..100 (default 20)
  mix?: number; // 0..100 (default 100)
  formant?: number; // -12..12 (default 0)
}

export type FxCategory =
  | 'Dinámica'
  | 'EQ y Filtros'
  | 'Reverb'
  | 'Delay'
  | 'Modulación'
  | 'Distorsión y Amps'
  | 'Tono y Espacialidad';

export type FxPluginType =
  // Dinámica
  | 'noise-gate'
  | 'bl-1176'
  | 'ba-2a'
  | 'limiter'
  | 'deesser'
  | 'ott-multiband'
  | 'transient-shaper'
  // EQ y Filtros
  | 'eq3-m'
  | 'graphic-eq-7'
  | 'hp-lp-filter'
  | 'autofilter'
  | 'telephone-fx'
  // Reverb
  | 'studio-reverb'
  | 'space-maker'
  | 'spring-reverb'
  | 'ambience'
  | 'shimmer-reverb'
  // Delay
  | 'filter-echo'
  | 'ping-pong-delay'
  | 'tape-delay'
  | 'd-delay'
  // Modulación
  | 'chorus'
  | 'flanger'
  | 'phaser'
  | 'tremolo'
  | 'vibrato'
  | 'rotary'
  | 'vinyl-lofi'
  | 'auto-pan'
  // Distorsión y Amps
  | 'fuzz'
  | 'overdrive'
  | 'bitcrusher'
  | 'guitar-amp'
  | 'bass-amp'
  | 'tape-warmth'
  // Tono y Espacialidad
  | 'vocal-fresh-v3'
  | 'exciter'
  | 'dimension-b'
  | 'pitch-shifter'
  | 'sub-bass-enhancer'
  | 'vocal-doubler';

export interface FxParamValueMap {
  [key: string]: number | string | boolean;
}

export interface FxPluginInstance {
  id: string;
  type: FxPluginType;
  enabled: boolean;
  params: FxParamValueMap;
}

export interface MidiNote {
  id: string;
  pitch: number; // 0..127
  startBeat: number;
  durationBeats: number;
  velocity: number; // 0..1
}

export type DrumPatternId = 'A' | 'B' | 'C' | 'D' | 'E' | 'F' | 'G' | 'H';

export interface Clip {
  id: string;
  trackId: string;
  name: string;
  type: 'audio' | 'midi' | 'drum';
  startBeat: number;
  durationBeats: number;
  offsetSec: number;
  loopLengthBeats: number; // 0 means not looped; >0 means single cycle length
  gainDb: number; // -24..+12
  fadeInSec: number;
  fadeOutSec: number;
  audioBufferId?: string;
  reversed?: boolean;
  appliedLatencyMs?: number;
  detectedBpm?: number;
  detectedKey?: NoteName;
  detectedScale?: 'major' | 'minor';
  detectedBpmConfidence?: number;
  detectedKeyConfidence?: number;
  notes?: MidiNote[];
  drumPatternId?: DrumPatternId;
}

export interface BeatAnalysisBanner {
  clipId: string;
  clipName: string;
  detectedBpm: number;
  detectedKey: NoteName;
  detectedScale: 'major' | 'minor';
  bpmConfidence: number;
  keyConfidence: number;
  hasHarmonicContent: boolean;
  applied: boolean;
  previous?: {
    bpm: number;
    key: NoteName;
    scale: ScaleType;
    loopEndBeat: number;
  };
}

export interface AutomationPoint {
  id: string;
  beat: number;
  value: number; // volume: 0..1.5, pan: -1..1
}

export interface AutomationLane {
  visible: boolean;
  activeParam: 'volume' | 'pan';
  volumePoints: AutomationPoint[];
  panPoints: AutomationPoint[];
}

export interface DrumSoundConfig {
  id: string;
  name: string;
  shortName: string;
  volume: number; // 0..1.5
  pan: number; // -1..1
  pitch: number; // -12..12 semitones
  muted: boolean;
  solo: boolean;
}

export type DrumKitId =
  | '808-trap'
  | 'drill-uk'
  | 'reggaeton'
  | 'rkt-turreo'
  | 'boom-bap'
  | 'house-909'
  | 'lo-fi'
  | 'acoustic-rock';

export type KickStyleId =
  | 'spinz-808'
  | 'punchy-trap'
  | 'drill-clip'
  | 'dembow-tight'
  | 'rkt-seco'
  | 'sub-deep'
  | 'boom-bap-mpc'
  | 'club-909'
  | 'phonk-dist'
  | 'acoustic-studio';

export interface DrumMachineState {
  kit: DrumKitId;
  kickStyle?: KickStyleId;
  activePattern: DrumPatternId;
  sounds: DrumSoundConfig[];
  patterns: Record<DrumPatternId, Record<string, boolean[]>>;
  swing?: number; // 0..75 (%)
  stepCount?: 16 | 32; // default 16
  velocities?: Record<DrumPatternId, Record<string, number[]>>; // 0.1..1.25 per step
}

export type PlaylistToolMode = 'select' | 'paint' | 'slice';
export type TransportMode = 'pattern' | 'song';

export type SamplerMode = 'one-shot' | 'gate' | 'loop';

export interface SamplerPad {
  index: number; // 0..15
  name: string;
  color: string;
  audioBufferId: string | null;
  startNorm: number; // 0..1
  endNorm: number; // 0..1
  pitch: number; // -12..12
  volume: number; // 0..1.5
  pan: number; // -1..1
  mode: SamplerMode;
  reversed: boolean;
}

export type InstrumentPresetId =
  | 'grand-piano'
  | 'electric-piano'
  | 'lofi-piano'
  | 'dark-bell'
  | '808-sub-bass'
  | 'reese-bass'
  | 'trap-pluck'
  | 'analog-synth-lead'
  | 'brass-urbano'
  | 'pad-atmosferico'
  | 'acoustic-guitar'
  | 'strings';

export interface SynthParams {
  attack: number; // 0.002..2 sec
  release: number; // 0.03..3 sec
  cutoff: number; // 120..18000 Hz
  resonance: number; // 0.5..18 Q
}

export type MasteringPreset = 'universal' | 'fire' | 'clarity' | 'tape';

export interface MasteringSettings {
  enabled: boolean;
  preset: MasteringPreset;
  intensity: number; // 0..100
  bypassAB: boolean; // true = Original, false = Masterizado
  inputTrimDb?: number; // -6..+6 dB manual trim before mastering
  autoHeadroom?: boolean; // automatic RMS headroom rider anti-saturation
}

export interface LyricLine {
  id: string;
  timeSec: number | null;
  text: string;
}

export interface Track {
  id: string;
  name: string;
  type: TrackType;
  color: string;
  volume: number; // 0..1.5 (1.0 = 0dB)
  pan: number; // -1..1
  muted: boolean;
  solo: boolean;
  armed: boolean;
  monitor: boolean;
  fxPresetName?: string;
  fxChain: FxPluginInstance[];
  autoPitch: AutoPitchSettings;
  automation: AutomationLane;
  instrumentPreset: InstrumentPresetId;
  synthParams: SynthParams;
  drumMachine: DrumMachineState;
  samplerPads: SamplerPad[];
}

export interface ProjectData {
  id: string;
  name: string;
  updatedAt: number;
  bpm: number;
  timeSignature: [number, number];
  key: NoteName;
  scale: ScaleType;
  loopEnabled: boolean;
  loopStartBeat: number;
  loopEndBeat: number;
  metronomeEnabled: boolean;
  metronomeVolume: number; // 0..1
  countInBars: 0 | 1 | 2;
  masterVolume: number; // 0..1.5
  mastering: MasteringSettings;
  tracks: Track[];
  clips: Clip[];
  lyrics: LyricLine[];
}

export type DockTab =
  | 'channel-rack'
  | 'editor'
  | 'mixer'
  | 'fx'
  | 'vocal-fresh'
  | 'autopitch'
  | 'instrument'
  | 'sampler'
  | 'samples'
  | 'lyrics'
  | 'tuner';

export type MobilePane = 'playlist' | 'dock' | 'browser';

export type VocalFreshStyle =
  | 'trap-urbano'
  | 'reggaeton-rkt'
  | 'pop-brillante'
  | 'rap-seco'
  | 'rnb-suave'
  | 'calida-acustica'
  | 'podcast-radio';

export interface VocalFreshAnalysisReport {
  noiseFloorDb: number;
  mudExcessDb: number;
  sibilanceDb: number;
  rmsDb: number;
  peakDb: number;
  airDeficitDb: number;
  hpFreq: number;
  mudCutDb: number;
  gateThreshold: number;
  deessFreq: number;
  deessReduction: number;
  compThreshold: number;
  compRatio: number;
  compMakeup: number;
  airBoostDb: number;
  abCompGainDb: number;
  sourceLabel: string;
  summaryChips: string[];
}

export type GridDivision = 4 | 1 | 0.5 | 0.25 | 0.125 | 0.0625;

export interface AutoPitchTelemetry {
  detectedHz: number;
  detectedMidi: number;
  targetMidi: number;
  centsOff: number;
  active: boolean;
}

export interface MasteringTelemetry {
  lufs: number;
  truePeakDb: number;
  grDb?: number;
  autoTrimDb?: number;
}

export interface ToastMessage {
  id: string;
  message: string;
  kind: 'info' | 'success' | 'error' | 'warning';
}
