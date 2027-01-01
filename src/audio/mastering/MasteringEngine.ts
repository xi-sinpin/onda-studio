import type { MasteringPreset, MasteringSettings, MasteringTelemetry } from '../../types/studio';
import { clamp } from '../../utils/music';

interface PresetCurve {
  lowShelfDb: number;
  mudCutDb: number;
  presenceDb: number;
  airShelfDb: number;
  glueThreshDb: number;
  glueRatio: number;
  warmth: number;
  stereoWidth: number;
  targetGainDb: number;
}

const MASTERING_CURVES: Record<MasteringPreset, PresetCurve> = {
  universal: {
    lowShelfDb: 0.9,
    mudCutDb: -0.8,
    presenceDb: 0.6,
    airShelfDb: 1.0,
    glueThreshDb: -15,
    glueRatio: 1.55,
    warmth: 0.1,
    stereoWidth: 1.08,
    targetGainDb: 1.8,
  },
  fire: {
    lowShelfDb: 1.6,
    mudCutDb: -1.1,
    presenceDb: 0.7,
    airShelfDb: 1.1,
    glueThreshDb: -16,
    glueRatio: 1.75,
    warmth: 0.14,
    stereoWidth: 1.1,
    targetGainDb: 2.2,
  },
  clarity: {
    lowShelfDb: 0.4,
    mudCutDb: -1.0,
    presenceDb: 1.1,
    airShelfDb: 1.8,
    glueThreshDb: -15,
    glueRatio: 1.5,
    warmth: 0.06,
    stereoWidth: 1.15,
    targetGainDb: 1.6,
  },
  tape: {
    lowShelfDb: 1.2,
    mudCutDb: -0.6,
    presenceDb: 0.4,
    airShelfDb: -0.4,
    glueThreshDb: -16,
    glueRatio: 1.7,
    warmth: 0.2,
    stereoWidth: 1.05,
    targetGainDb: 1.8,
  },
};

export interface BuiltMasteringEngine {
  input: GainNode;
  output: GainNode;
  update: (settings: MasteringSettings) => void;
  getTelemetry: () => MasteringTelemetry;
  dispose: () => void;
}

export function createMasteringEngine(
  ctx: BaseAudioContext,
  initial: MasteringSettings
): BuiltMasteringEngine {
  const input = ctx.createGain();
  const output = ctx.createGain();

  const dryGain = ctx.createGain();
  const wetGain = ctx.createGain();
  const initActive = initial.enabled && !initial.bypassAB;
  dryGain.gain.value = initActive ? 0 : 1;
  wetGain.gain.value = initActive ? 1 : 0;
  input.connect(dryGain);
  dryGain.connect(output);

  // ---- Phase-coherent serial mastering EQ (zero crossover notches) ----
  const subCutHp = ctx.createBiquadFilter();
  subCutHp.type = 'highpass';
  subCutHp.frequency.value = 27;
  subCutHp.Q.value = 0.707;

  const lowShelf = ctx.createBiquadFilter();
  lowShelf.type = 'lowshelf';
  lowShelf.frequency.value = 90;

  const mudBell = ctx.createBiquadFilter();
  mudBell.type = 'peaking';
  mudBell.frequency.value = 255;
  mudBell.Q.value = 1.15;

  const presenceBell = ctx.createBiquadFilter();
  presenceBell.type = 'peaking';
  presenceBell.frequency.value = 3200;
  presenceBell.Q.value = 0.85;

  const airShelf = ctx.createBiquadFilter();
  airShelf.type = 'highshelf';
  airShelf.frequency.value = 11500;

  // ---- Dedicated MasteringProcessor AudioWorklet ----
  // Auto-Headroom + Bass-Focus M/S + 110Hz HPF Sidechain Glue + High-Band Silk + 3.5ms Lookahead Limiter
  const masterProc = new AudioWorkletNode(ctx, 'mastering-processor', {
    numberOfInputs: 1,
    numberOfOutputs: 1,
    outputChannelCount: [2],
  });

  let lastGrDb = 0;
  let lastAutoTrimDb = 0;
  masterProc.port.onmessage = (ev: MessageEvent<{ grDb?: number; autoTrimDb?: number }>) => {
    if (ev.data && typeof ev.data.grDb === 'number') {
      lastGrDb = ev.data.grDb;
    }
    if (ev.data && typeof ev.data.autoTrimDb === 'number') {
      lastAutoTrimDb = ev.data.autoTrimDb;
    }
  };

  input.connect(subCutHp);
  subCutHp.connect(lowShelf);
  lowShelf.connect(mudBell);
  mudBell.connect(presenceBell);
  presenceBell.connect(airShelf);
  airShelf.connect(masterProc);
  masterProc.connect(wetGain);
  wetGain.connect(output);

  // ---- K-Weighting LUFS & True Peak measurement (live context only) ----
  let kShelf: BiquadFilterNode | null = null;
  let kHp: BiquadFilterNode | null = null;
  let kAnalyser: AnalyserNode | null = null;
  let peakAnalyser: AnalyserNode | null = null;
  let kBuf: Float32Array<ArrayBuffer> | null = null;
  let peakBuf: Float32Array<ArrayBuffer> | null = null;

  if (typeof AnalyserNode !== 'undefined' && 'createAnalyser' in ctx) {
    kShelf = ctx.createBiquadFilter();
    kShelf.type = 'highshelf';
    kShelf.frequency.value = 1681;
    kShelf.gain.value = 4.0;

    kHp = ctx.createBiquadFilter();
    kHp.type = 'highpass';
    kHp.frequency.value = 38;
    kHp.Q.value = 0.5;

    kAnalyser = ctx.createAnalyser();
    kAnalyser.fftSize = 2048;

    peakAnalyser = ctx.createAnalyser();
    peakAnalyser.fftSize = 2048;

    output.connect(kShelf);
    kShelf.connect(kHp);
    kHp.connect(kAnalyser);
    output.connect(peakAnalyser);

    kBuf = new Float32Array(kAnalyser.fftSize);
    peakBuf = new Float32Array(peakAnalyser.fftSize);
  }

  let smoothedLufs = -60;
  let peakHold = -60;

  const update = (settings: MasteringSettings) => {
    const t = ctx.currentTime;
    const curve = MASTERING_CURVES[settings.preset] || MASTERING_CURVES.universal;
    const amt = clamp(settings.intensity, 0, 100) / 100;
    const active = settings.enabled && !settings.bypassAB;
    const inputTrimDb = clamp(settings.inputTrimDb ?? 0, -6, 6);
    const autoHeadroom = settings.autoHeadroom ?? true;

    dryGain.gain.setTargetAtTime(active ? 0 : 1, t, 0.015);
    wetGain.gain.setTargetAtTime(active ? 1 : 0, t, 0.015);

    lowShelf.gain.setTargetAtTime(curve.lowShelfDb * amt, t, 0.02);
    mudBell.gain.setTargetAtTime(curve.mudCutDb * amt, t, 0.02);
    presenceBell.gain.setTargetAtTime(curve.presenceDb * amt, t, 0.02);
    airShelf.gain.setTargetAtTime(curve.airShelfDb * amt, t, 0.02);

    const p = masterProc.parameters;
    p.get('inputTrimDb')?.setValueAtTime(inputTrimDb, t);
    p.get('autoHeadroom')?.setValueAtTime(autoHeadroom ? 1 : 0, t);
    p.get('glueThresholdDb')?.setValueAtTime(curve.glueThreshDb + (1 - amt) * 8, t);
    p.get('glueRatio')?.setValueAtTime(1 + (curve.glueRatio - 1) * amt, t);
    p.get('warmth')?.setValueAtTime(curve.warmth * amt, t);
    p.get('stereoWidth')?.setValueAtTime(1 + (curve.stereoWidth - 1) * amt, t);
    p.get('targetGainDb')?.setValueAtTime(curve.targetGainDb * amt, t);
    p.get('ceilingDb')?.setValueAtTime(-1.0, t);
  };

  update(initial);

  const getTelemetry = (): MasteringTelemetry => {
    if (!kAnalyser || !peakAnalyser || !kBuf || !peakBuf) {
      return { lufs: -60, truePeakDb: -60, grDb: lastGrDb, autoTrimDb: lastAutoTrimDb };
    }
    kAnalyser.getFloatTimeDomainData(kBuf);
    let meanSq = 0;
    for (let i = 0; i < kBuf.length; i++) {
      meanSq += kBuf[i] * kBuf[i];
    }
    meanSq /= kBuf.length;
    const instLufs = meanSq > 1e-8 ? -0.691 + 10 * Math.log10(meanSq) : -60;
    smoothedLufs =
      instLufs > smoothedLufs
        ? smoothedLufs * 0.6 + instLufs * 0.4
        : smoothedLufs * 0.9 + instLufs * 0.1;

    peakAnalyser.getFloatTimeDomainData(peakBuf);
    let maxPeak = 0;
    for (let i = 0; i < peakBuf.length; i++) {
      const a = Math.abs(peakBuf[i]);
      if (a > maxPeak) maxPeak = a;
    }
    const peakDb = maxPeak > 1e-5 ? 20 * Math.log10(maxPeak) : -60;
    peakHold = peakDb > peakHold ? peakDb : peakHold - 0.35;

    return {
      lufs: Math.max(-60, Math.min(0, smoothedLufs)),
      truePeakDb: Math.max(-60, Math.min(3, peakHold)),
      grDb: lastGrDb,
      autoTrimDb: lastAutoTrimDb,
    };
  };

  return {
    input,
    output,
    update,
    getTelemetry,
    dispose: () => {
      [
        input,
        output,
        dryGain,
        wetGain,
        subCutHp,
        lowShelf,
        mudBell,
        presenceBell,
        airShelf,
        masterProc,
      ].forEach((n) => n.disconnect());
      kShelf?.disconnect();
      kHp?.disconnect();
      kAnalyser?.disconnect();
      peakAnalyser?.disconnect();
    },
  };
}

export const MASTERING_PRESET_INFO: {
  id: MasteringPreset;
  name: string;
  tagline: string;
  description: string;
  color: string;
}[] = [
  {
    id: 'universal',
    name: 'Equilibrio',
    tagline: 'Transparente y listo para streaming',
    description: 'EQ de fase coherente, compresión glue sutil y limitación limpia a -1.0 dBTP.',
    color: '#3B82F6',
  },
  {
    id: 'fire',
    name: 'Impacto',
    tagline: 'Graves firmes sin saturar voces',
    description: 'Realce controlado en 90 Hz, sidechain a 110 Hz y techo brickwall anti-clipping.',
    color: '#ff7a1a',
  },
  {
    id: 'clarity',
    name: 'Cristal',
    tagline: 'Aire limpio y apertura estéreo segura',
    description: 'Limpieza en medios-graves, brillo en 11.5 kHz y sub-bajos centrados en mono.',
    color: '#10B981',
  },
  {
    id: 'tape',
    name: 'Analógico',
    tagline: 'Calidez sedosa sin distorsión grave',
    description: 'Saturación armónica suave solo >140 Hz con agudos redondeados y cohesión de bus.',
    color: '#F59E0B',
  },
];
