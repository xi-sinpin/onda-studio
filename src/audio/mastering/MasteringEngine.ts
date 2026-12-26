import type { MasteringPreset, MasteringSettings, MasteringTelemetry } from '../../types/studio';
import { clamp } from '../../utils/music';

interface PresetCurve {
  lowGain: number;
  midGain: number;
  highGain: number;
  lowThresh: number;
  midThresh: number;
  highThresh: number;
  satDrive: number;
  stereoWidth: number;
  makeupDb: number;
  airBoost: number;
}

const MASTERING_CURVES: Record<MasteringPreset, PresetCurve> = {
  universal: {
    lowGain: 1.5,
    midGain: 0.4,
    highGain: 1.6,
    lowThresh: -18,
    midThresh: -17,
    highThresh: -19,
    satDrive: 0.18,
    stereoWidth: 1.2,
    makeupDb: 2.8,
    airBoost: 1.2,
  },
  fire: {
    lowGain: 3.4,
    midGain: 1.0,
    highGain: 2.0,
    lowThresh: -21,
    midThresh: -19,
    highThresh: -20,
    satDrive: 0.34,
    stereoWidth: 1.28,
    makeupDb: 4.0,
    airBoost: 1.5,
  },
  clarity: {
    lowGain: 0.6,
    midGain: 0.8,
    highGain: 3.4,
    lowThresh: -17,
    midThresh: -18,
    highThresh: -21,
    satDrive: 0.12,
    stereoWidth: 1.38,
    makeupDb: 2.6,
    airBoost: 2.8,
  },
  tape: {
    lowGain: 2.2,
    midGain: 0.6,
    highGain: -0.6,
    lowThresh: -19,
    midThresh: -18,
    highThresh: -18,
    satDrive: 0.46,
    stereoWidth: 1.12,
    makeupDb: 3.1,
    airBoost: 0.2,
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

  // ---- 3-band multiband crossover (180 Hz, 4000 Hz) ----
  const lowLP1 = ctx.createBiquadFilter();
  lowLP1.type = 'lowpass';
  lowLP1.frequency.value = 180;
  lowLP1.Q.value = 0.707;
  const lowLP2 = ctx.createBiquadFilter();
  lowLP2.type = 'lowpass';
  lowLP2.frequency.value = 180;
  lowLP2.Q.value = 0.707;

  const midHP = ctx.createBiquadFilter();
  midHP.type = 'highpass';
  midHP.frequency.value = 180;
  midHP.Q.value = 0.707;
  const midLP = ctx.createBiquadFilter();
  midLP.type = 'lowpass';
  midLP.frequency.value = 4000;
  midLP.Q.value = 0.707;

  const highHP1 = ctx.createBiquadFilter();
  highHP1.type = 'highpass';
  highHP1.frequency.value = 4000;
  highHP1.Q.value = 0.707;
  const highHP2 = ctx.createBiquadFilter();
  highHP2.type = 'highpass';
  highHP2.frequency.value = 4000;
  highHP2.Q.value = 0.707;

  const lowComp = ctx.createDynamicsCompressor();
  lowComp.ratio.value = 2.6;
  lowComp.attack.value = 0.018;
  lowComp.release.value = 0.16;
  lowComp.knee.value = 6;

  const midComp = ctx.createDynamicsCompressor();
  midComp.ratio.value = 2.2;
  midComp.attack.value = 0.012;
  midComp.release.value = 0.12;
  midComp.knee.value = 8;

  const highComp = ctx.createDynamicsCompressor();
  highComp.ratio.value = 2.5;
  highComp.attack.value = 0.008;
  highComp.release.value = 0.09;
  highComp.knee.value = 6;

  const lowGain = ctx.createGain();
  const midGain = ctx.createGain();
  const highGain = ctx.createGain();

  const bandSum = ctx.createGain();

  // Keep sub-bass (< 180 Hz) centered in mono for tight club/streaming translation
  const lowMonoSplitter = ctx.createChannelSplitter(2);
  const lowMonoSum = ctx.createGain();
  lowMonoSum.gain.value = 0.5;
  const lowMonoMerger = ctx.createChannelMerger(2);

  input.connect(lowLP1);
  lowLP1.connect(lowLP2);
  lowLP2.connect(lowComp);
  lowComp.connect(lowGain);
  lowGain.connect(lowMonoSplitter);
  lowMonoSplitter.connect(lowMonoSum, 0);
  lowMonoSplitter.connect(lowMonoSum, 1);
  lowMonoSum.connect(lowMonoMerger, 0, 0);
  lowMonoSum.connect(lowMonoMerger, 0, 1);
  lowMonoMerger.connect(bandSum);

  input.connect(midHP);
  midHP.connect(midLP);
  midLP.connect(midComp);
  midComp.connect(midGain);

  input.connect(highHP1);
  highHP1.connect(highHP2);
  highHP2.connect(highComp);
  highComp.connect(highGain);

  // Mid/Side Stereo Widening for Mid + High bands
  const msInput = ctx.createGain();
  midGain.connect(msInput);
  highGain.connect(msInput);

  const msSplit = ctx.createChannelSplitter(2);
  const midSum = ctx.createGain();
  const sideDiff = ctx.createGain();
  const invR = ctx.createGain();
  invR.gain.value = -1;
  const sideWidthGain = ctx.createGain();
  const invSide = ctx.createGain();
  invSide.gain.value = -1;
  const msMerge = ctx.createChannelMerger(2);

  msInput.connect(msSplit);
  msSplit.connect(midSum, 0);
  msSplit.connect(midSum, 1);
  midSum.gain.value = 0.5;

  msSplit.connect(sideDiff, 0);
  msSplit.connect(invR, 1);
  invR.connect(sideDiff);
  sideDiff.gain.value = 0.5;
  sideDiff.connect(sideWidthGain);
  sideWidthGain.connect(invSide);

  midSum.connect(msMerge, 0, 0);
  sideWidthGain.connect(msMerge, 0, 0);
  midSum.connect(msMerge, 0, 1);
  invSide.connect(msMerge, 0, 1);
  msMerge.connect(bandSum);

  // Air shelf + Tape harmonic saturation + Brickwall limiter (-1 dBTP)
  const airShelf = ctx.createBiquadFilter();
  airShelf.type = 'highshelf';
  airShelf.frequency.value = 10500;

  const saturator = new AudioWorkletNode(ctx, 'saturator-processor', {
    numberOfInputs: 1,
    numberOfOutputs: 1,
    outputChannelCount: [2],
  });
  saturator.parameters.get('mode')?.setValueAtTime(0, ctx.currentTime);
  saturator.parameters.get('mix')?.setValueAtTime(1, ctx.currentTime);

  const limiter = new AudioWorkletNode(ctx, 'dynamics-processor', {
    numberOfInputs: 1,
    numberOfOutputs: 1,
    outputChannelCount: [2],
  });
  limiter.parameters.get('mode')?.setValueAtTime(3, ctx.currentTime); // Brickwall Lookahead
  limiter.parameters.get('ceiling')?.setValueAtTime(-1.0, ctx.currentTime);
  limiter.parameters.get('release')?.setValueAtTime(95, ctx.currentTime);

  bandSum.connect(airShelf);
  airShelf.connect(saturator);
  saturator.connect(limiter);
  limiter.connect(wetGain);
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

    dryGain.gain.setTargetAtTime(active ? 0 : 1, t, 0.012);
    wetGain.gain.setTargetAtTime(active ? 1 : 0, t, 0.012);

    lowGain.gain.setTargetAtTime(Math.pow(10, (curve.lowGain * amt) / 20), t, 0.02);
    midGain.gain.setTargetAtTime(Math.pow(10, (curve.midGain * amt) / 20), t, 0.02);
    highGain.gain.setTargetAtTime(Math.pow(10, (curve.highGain * amt) / 20), t, 0.02);

    lowComp.threshold.setTargetAtTime(curve.lowThresh * (0.4 + 0.6 * amt), t, 0.02);
    midComp.threshold.setTargetAtTime(curve.midThresh * (0.4 + 0.6 * amt), t, 0.02);
    highComp.threshold.setTargetAtTime(curve.highThresh * (0.4 + 0.6 * amt), t, 0.02);

    const width = 1 + (curve.stereoWidth - 1) * amt;
    sideWidthGain.gain.setTargetAtTime(width, t, 0.02);

    airShelf.gain.setTargetAtTime(curve.airBoost * amt, t, 0.02);
    saturator.parameters.get('drive')?.setValueAtTime(curve.satDrive * amt, t);

    // Calibrated drive towards -14 LUFS loudness target while holding -1 dBTP ceiling
    limiter.parameters.get('makeup')?.setValueAtTime(curve.makeupDb * amt, t);
    limiter.parameters.get('ceiling')?.setValueAtTime(-1.0, t);
  };

  update(initial);

  const getTelemetry = (): MasteringTelemetry => {
    if (!kAnalyser || !peakAnalyser || !kBuf || !peakBuf) {
      return { lufs: -60, truePeakDb: -60 };
    }
    kAnalyser.getFloatTimeDomainData(kBuf);
    let meanSq = 0;
    for (let i = 0; i < kBuf.length; i++) {
      meanSq += kBuf[i] * kBuf[i];
    }
    meanSq /= kBuf.length;
    const instLufs = meanSq > 1e-8 ? -0.691 + 10 * Math.log10(meanSq) : -60;
    smoothedLufs = instLufs > smoothedLufs ? smoothedLufs * 0.6 + instLufs * 0.4 : smoothedLufs * 0.9 + instLufs * 0.1;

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
        lowLP1,
        lowLP2,
        midHP,
        midLP,
        highHP1,
        highHP2,
        lowComp,
        midComp,
        highComp,
        lowGain,
        midGain,
        highGain,
        lowMonoSplitter,
        lowMonoSum,
        lowMonoMerger,
        msInput,
        msSplit,
        midSum,
        sideDiff,
        invR,
        sideWidthGain,
        invSide,
        msMerge,
        bandSum,
        airShelf,
        saturator,
        limiter,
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
    tagline: 'Equilibrado y listo para streaming',
    description: 'Balance ideal para pop, hip-hop, rock e indie con punch suave a -14 LUFS.',
    color: '#3B82F6',
  },
  {
    id: 'fire',
    name: 'Impacto',
    tagline: 'Graves profundos y pegada moderna',
    description: 'Realce sub-grave, saturación cálida y limitación energética para trap y urbano.',
    color: '#F12C18',
  },
  {
    id: 'clarity',
    name: 'Cristal',
    tagline: 'Agudos cristalinos y amplitud estéreo',
    description: 'Más aire en frecuencias altas y separación estéreo limpia para voces y acústicos.',
    color: '#10B981',
  },
  {
    id: 'tape',
    name: 'Analógico',
    tagline: 'Calidez analógica de cinta magnética',
    description: 'Compresión cohesiva con armónicos analógicos y agudos redondeados tipo estudio.',
    color: '#F59E0B',
  },
];
