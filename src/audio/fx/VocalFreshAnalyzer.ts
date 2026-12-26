import type {
  FxParamValueMap,
  VocalFreshAnalysisReport,
  VocalFreshStyle,
} from '../../types/studio';
import { clamp } from '../../utils/music';

export interface VocalFreshStyleMeta {
  id: VocalFreshStyle;
  name: string;
  tagline: string;
  targetRmsDb: number;
  baseHpf: number;
  mudSensitivity: number;
  baseRatio: number;
  presenceTarget: number; // 0..100
  airTargetDb: number;
  spaceDefault: number; // 0..100
  deessAggression: number; // 0.8..1.35
}

export const VOCAL_FRESH_STYLES: VocalFreshStyleMeta[] = [
  {
    id: 'trap-urbano',
    name: 'Trap/Urbano',
    tagline: 'Pegada frontal, aire moderno y cola sutil',
    targetRmsDb: -15.5,
    baseHpf: 102,
    mudSensitivity: 1.15,
    baseRatio: 6.0,
    presenceTarget: 72,
    airTargetDb: 4.4,
    spaceDefault: 32,
    deessAggression: 1.15,
  },
  {
    id: 'reggaeton-rkt',
    name: 'Reggaeton/RKT',
    tagline: 'Voz brillante, compresión al frente y slap corto',
    targetRmsDb: -14.6,
    baseHpf: 110,
    mudSensitivity: 1.25,
    baseRatio: 6.5,
    presenceTarget: 78,
    airTargetDb: 4.8,
    spaceDefault: 26,
    deessAggression: 1.2,
  },
  {
    id: 'pop-brillante',
    name: 'Pop Brillante',
    tagline: 'Brillo cristalino en agudos y espacio limpio',
    targetRmsDb: -16.0,
    baseHpf: 96,
    mudSensitivity: 1.05,
    baseRatio: 4.5,
    presenceTarget: 80,
    airTargetDb: 5.2,
    spaceDefault: 38,
    deessAggression: 1.2,
  },
  {
    id: 'rap-seco',
    name: 'Rap Seco',
    tagline: 'Voz bien al frente, punch seco e inteligibilidad',
    targetRmsDb: -14.8,
    baseHpf: 108,
    mudSensitivity: 1.2,
    baseRatio: 7.0,
    presenceTarget: 64,
    airTargetDb: 3.4,
    spaceDefault: 12,
    deessAggression: 1.05,
  },
  {
    id: 'rnb-suave',
    name: 'R&B Suave',
    tagline: 'Control sedoso, calidez y ambiente envolvente',
    targetRmsDb: -17.0,
    baseHpf: 86,
    mudSensitivity: 0.9,
    baseRatio: 3.5,
    presenceTarget: 60,
    airTargetDb: 3.8,
    spaceDefault: 44,
    deessAggression: 1.0,
  },
  {
    id: 'calida-acustica',
    name: 'Cálida/Acústica',
    tagline: 'Cuerpo valvular natural, aire sedoso y sala íntima',
    targetRmsDb: -17.2,
    baseHpf: 78,
    mudSensitivity: 0.85,
    baseRatio: 3.0,
    presenceTarget: 54,
    airTargetDb: 3.0,
    spaceDefault: 28,
    deessAggression: 0.95,
  },
  {
    id: 'podcast-radio',
    name: 'Podcast/Radio',
    tagline: 'Voz pareja, sin ruido ambiente y presencia clara',
    targetRmsDb: -16.0,
    baseHpf: 82,
    mudSensitivity: 1.1,
    baseRatio: 5.5,
    presenceTarget: 55,
    airTargetDb: 2.2,
    spaceDefault: 0,
    deessAggression: 1.1,
  },
];

export function getStyleMeta(id: VocalFreshStyle): VocalFreshStyleMeta {
  return VOCAL_FRESH_STYLES.find((s) => s.id === id) || VOCAL_FRESH_STYLES[0];
}

function linToDb(v: number): number {
  return v <= 1e-6 ? -80 : Math.max(-80, 20 * Math.log10(v));
}

function computeWindowedRms(data: Float32Array, sr: number): number[] {
  const win = Math.max(128, Math.floor(sr * 0.02)); // 20ms windows
  const out: number[] = [];
  for (let i = 0; i + win <= data.length; i += win) {
    let sum = 0;
    for (let j = 0; j < win; j++) {
      const s = data[i + j];
      sum += s * s;
    }
    out.push(Math.sqrt(sum / win));
  }
  return out;
}

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.floor(sorted.length * p)));
  return sorted[idx];
}

function buildCalibratedParams(
  metrics: {
    noiseFloorDb: number;
    mudExcessDb: number;
    sibilanceDb: number;
    rmsDb: number;
    peakDb: number;
    airDeficitDb: number;
    deessFreq: number;
    sourceLabel: string;
  },
  style: VocalFreshStyle
): { report: VocalFreshAnalysisReport; params: FxParamValueMap } {
  const meta = getStyleMeta(style);

  // 1. Noise Gate calibration from detected noise floor
  const gateThreshold = clamp(
    Math.round((metrics.noiseFloorDb + 6.5) * 2) / 2,
    -58,
    -24
  );
  const estimatedNoiseReductionDb = Math.round(clamp(Math.abs(metrics.noiseFloorDb) * 0.42, 8, 30));

  // 2. Mud / HPF calibration
  const hpFreq = Math.round(
    clamp(meta.baseHpf + Math.max(0, metrics.mudExcessDb) * 4.5, 72, 128)
  );
  const mudCutDb = Number(
    clamp(-1.4 - Math.max(0, metrics.mudExcessDb) * 0.72 * meta.mudSensitivity, -7.5, -1.2).toFixed(1)
  );

  // 3. De-Esser calibration
  const deessThreshold = Number(
    clamp(metrics.rmsDb + Math.min(-4, metrics.sibilanceDb - 3.5), -40, -14).toFixed(1)
  );
  const deessReduction = Number(
    clamp((4.5 + Math.max(0, metrics.sibilanceDb + 8) * 0.58) * meta.deessAggression, 3.5, 15).toFixed(1)
  );

  // 4. Dynamics / Leveler calibration (target RMS, peak safe -1 dBTP)
  const compThreshold = Number(clamp(metrics.rmsDb - 5.5, -36, -10).toFixed(1));
  const crestFactor = clamp(metrics.peakDb - metrics.rmsDb, 4, 22);
  const compRatio = Number(
    clamp(meta.baseRatio + (crestFactor > 13 ? 1.5 : crestFactor < 7 ? -1 : 0), 2.5, 10).toFixed(1)
  );
  const rawMakeup = meta.targetRmsDb - metrics.rmsDb;
  const compMakeup = Number(clamp(rawMakeup + (compRatio - 1) * 0.55, 0.5, 12).toFixed(1));

  // 5. Presence & Air boost based on measured air deficit
  const airBoostDb = Number(
    clamp(meta.airTargetDb * 0.6 + Math.max(0, metrics.airDeficitDb) * 0.34, 1.5, 8.2).toFixed(1)
  );

  // Equal-loudness A/B compensation gain so switching Original vs Processed feels honest
  const abCompGainDb = Number(clamp(compMakeup * 0.72, 0, 10).toFixed(1));

  // Macro knob positions derived from actual corrections
  const cleanMacro = Math.round(
    clamp(38 + Math.max(0, metrics.mudExcessDb) * 5.2 + (metrics.noiseFloorDb > -48 ? 18 : 6), 30, 92)
  );
  const punchMacro = Math.round(
    clamp(38 + Math.max(0, rawMakeup) * 3.8 + (crestFactor - 8) * 2.1, 32, 90)
  );
  const presenceMacro = Math.round(
    clamp(meta.presenceTarget * 0.72 + airBoostDb * 4.2, 35, 95)
  );
  const spaceMacro = meta.spaceDefault;
  const warmthMacro =
    style === 'calida-acustica'
      ? 54
      : style === 'rnb-suave'
        ? 46
        : style === 'podcast-radio'
          ? 38
          : style === 'rap-seco'
            ? 30
            : style === 'reggaeton-rkt'
              ? 34
              : style === 'pop-brillante'
                ? 24
                : 32;
  const widthMacro =
    style === 'podcast-radio'
      ? 0
      : style === 'rap-seco'
        ? 10
        : style === 'pop-brillante'
          ? 36
          : style === 'rnb-suave'
            ? 32
            : style === 'reggaeton-rkt'
              ? 28
              : style === 'calida-acustica'
                ? 22
                : 26;

  const summaryChips = [
    `Ruido reducido -${estimatedNoiseReductionDb} dB`,
    `Graves limpiados (HPF ${hpFreq} Hz · Mud ${mudCutDb} dB)`,
    `De-Esser ${(metrics.deessFreq / 1000).toFixed(1)} kHz (-${deessReduction} dB)`,
    `Voz nivelada (+${compMakeup} dB · -1 dBTP)`,
    `Aire +${airBoostDb} dB`,
  ];

  const report: VocalFreshAnalysisReport = {
    noiseFloorDb: Number(metrics.noiseFloorDb.toFixed(1)),
    mudExcessDb: Number(metrics.mudExcessDb.toFixed(1)),
    sibilanceDb: Number(metrics.sibilanceDb.toFixed(1)),
    rmsDb: Number(metrics.rmsDb.toFixed(1)),
    peakDb: Number(metrics.peakDb.toFixed(1)),
    airDeficitDb: Number(metrics.airDeficitDb.toFixed(1)),
    hpFreq,
    mudCutDb,
    gateThreshold,
    deessFreq: metrics.deessFreq,
    deessReduction,
    compThreshold,
    compRatio,
    compMakeup,
    airBoostDb,
    abCompGainDb,
    sourceLabel: metrics.sourceLabel,
    summaryChips,
  };

  const params: FxParamValueMap = {
    freshness: 88,
    clean: cleanMacro,
    punch: punchMacro,
    presence: presenceMacro,
    space: spaceMacro,
    warmth: warmthMacro,
    width: widthMacro,
    style,
    abBypass: false,
    gateThreshold,
    hpFreq,
    mudFreq: 240,
    mudCutDb,
    deessFreq: metrics.deessFreq,
    deessThreshold,
    deessReduction,
    compThreshold,
    compRatio,
    compMakeup,
    airBoostDb,
    abCompGainDb,
    analyzed: true,
    summaryJson: JSON.stringify(report),
  };

  return { report, params };
}

export function applyStyleToAnalysis(
  report: VocalFreshAnalysisReport,
  style: VocalFreshStyle
): { report: VocalFreshAnalysisReport; params: FxParamValueMap } {
  return buildCalibratedParams(
    {
      noiseFloorDb: report.noiseFloorDb,
      mudExcessDb: report.mudExcessDb,
      sibilanceDb: report.sibilanceDb,
      rmsDb: report.rmsDb,
      peakDb: report.peakDb,
      airDeficitDb: report.airDeficitDb,
      deessFreq: report.deessFreq,
      sourceLabel: report.sourceLabel,
    },
    style
  );
}

/**
 * Helper to filter a mono copy of an AudioBuffer through a band-pass filter via OfflineAudioContext.
 */
async function renderBandRms(
  buffer: AudioBuffer,
  sampleRate: number,
  lowHz: number,
  highHz: number
): Promise<Float32Array> {
  const off = new OfflineAudioContext(1, buffer.length, sampleRate);
  const src = off.createBufferSource();
  src.buffer = buffer;

  const hp = off.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.value = lowHz;
  hp.Q.value = 0.707;

  const lp = off.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = Math.min(sampleRate * 0.46, highHz);
  lp.Q.value = 0.707;

  src.connect(hp);
  hp.connect(lp);
  lp.connect(off.destination);
  src.start(0);
  const rendered = await off.startRendering();
  return rendered.getChannelData(0);
}

/**
 * Analyzes an AudioBuffer (up to 12 seconds) using OfflineAudioContext 5-band DSP filters.
 */
export async function analyzeAudioBufferVocal(
  sourceBuffer: AudioBuffer,
  style: VocalFreshStyle,
  sourceLabel: string,
  onProgress?: (pct: number, label: string) => void
): Promise<{ report: VocalFreshAnalysisReport; params: FxParamValueMap }> {
  onProgress?.(10, 'Preparando clip vocal...');
  const sr = Math.min(sourceBuffer.sampleRate, 44100);
  const maxFrames = Math.min(sourceBuffer.length, Math.floor(sr * 12));

  // Build mono analysis buffer
  const offTmp = new OfflineAudioContext(1, maxFrames, sr);
  const monoBuf = offTmp.createBuffer(1, maxFrames, sr);
  const mono = monoBuf.getChannelData(0);
  const ch0 = sourceBuffer.getChannelData(0);
  const ch1 = sourceBuffer.numberOfChannels > 1 ? sourceBuffer.getChannelData(1) : ch0;
  const ratio = sourceBuffer.sampleRate / sr;
  let peakLin = 0;

  for (let i = 0; i < maxFrames; i++) {
    const srcIdx = Math.min(sourceBuffer.length - 1, Math.floor(i * ratio));
    const s = 0.5 * (ch0[srcIdx] + ch1[srcIdx]);
    mono[i] = s;
    const a = Math.abs(s);
    if (a > peakLin) peakLin = a;
  }

  // Windowed RMS histogram for noise floor & vocal level
  onProgress?.(25, 'Midiendo piso de ruido y dinámica...');
  const rmsWins = computeWindowedRms(mono, sr);
  const sortedRms = [...rmsWins].sort((a, b) => a - b);
  const noiseFloorDb = linToDb(percentile(sortedRms, 0.12));
  const activeRmsLin = percentile(sortedRms, 0.78);
  const rmsDb = linToDb(Math.max(activeRmsLin, 0.003));
  const peakDb = linToDb(Math.max(peakLin, 0.005));

  // 5-band OfflineAudioContext spectral analysis
  onProgress?.(42, 'Analizando graves sucios (80–300 Hz)...');
  const mudData = await renderBandRms(monoBuf, sr, 80, 300);
  const bodyData = await renderBandRms(monoBuf, sr, 300, 2500);

  onProgress?.(68, 'Detectando sibilancias (5–8.5 kHz)...');
  const sibData = await renderBandRms(monoBuf, sr, 5000, 8500);

  onProgress?.(85, 'Calculando aire y brillo (10–16 kHz)...');
  const airData = await renderBandRms(monoBuf, sr, 10000, 16000);

  const avgRms = (arr: Float32Array) => {
    let sum = 0;
    for (let i = 0; i < arr.length; i++) sum += arr[i] * arr[i];
    return Math.sqrt(sum / Math.max(1, arr.length));
  };

  const mudDb = linToDb(avgRms(mudData));
  const bodyDb = linToDb(Math.max(avgRms(bodyData), 0.002));
  const sibWins = computeWindowedRms(sibData, sr).sort((a, b) => a - b);
  const sibPeakDb = linToDb(percentile(sibWins, 0.94));
  const airDb = linToDb(avgRms(airData));

  const mudExcessDb = clamp(mudDb - bodyDb + 3.0, -4, 14);
  const sibilanceDb = clamp(sibPeakDb - bodyDb, -20, 12);
  const airDeficitDb = clamp((-16 - (airDb - bodyDb)), -6, 16);

  // Estimate dominant sibilance frequency via zero-crossing rate in top sibilant window
  let zcrCount = 0;
  for (let i = 1; i < sibData.length; i++) {
    if ((sibData[i] >= 0) !== (sibData[i - 1] >= 0)) zcrCount++;
  }
  const estSibHz = Math.round(clamp((zcrCount / 2) / (sibData.length / sr), 5200, 8200) / 50) * 50;

  onProgress?.(100, '¡Análisis completado!');
  return buildCalibratedParams(
    {
      noiseFloorDb: clamp(noiseFloorDb, -72, -18),
      mudExcessDb,
      sibilanceDb,
      rmsDb: clamp(rmsDb, -45, -2),
      peakDb: clamp(peakDb, -36, 0),
      airDeficitDb,
      deessFreq: estSibHz,
      sourceLabel,
    },
    style
  );
}

/**
 * Listens 4 seconds of live microphone audio via AnalyserNode and calibrates Vocal Fresh V3.
 */
export async function analyzeLiveMicVocal(
  ctx: AudioContext,
  stream: MediaStream,
  style: VocalFreshStyle,
  durationSec = 4.0,
  onProgress?: (pct: number, label: string) => void,
  onSpectrum?: (bars: number[]) => void
): Promise<{ report: VocalFreshAnalysisReport; params: FxParamValueMap }> {
  const src = ctx.createMediaStreamSource(stream);
  const analyser = ctx.createAnalyser();
  analyser.fftSize = 2048;
  analyser.smoothingTimeConstant = 0.65;
  src.connect(analyser);

  const freqBins = new Float32Array(analyser.frequencyBinCount);
  const timeBins = new Float32Array(analyser.fftSize);
  const hzPerBin = ctx.sampleRate / analyser.fftSize;

  const rmsSamples: number[] = [];
  const mudVals: number[] = [];
  const bodyVals: number[] = [];
  const sibVals: number[] = [];
  const airVals: number[] = [];
  let maxPeak = 0;

  const bandAvgDb = (lowHz: number, highHz: number) => {
    const start = Math.max(1, Math.floor(lowHz / hzPerBin));
    const end = Math.min(freqBins.length - 1, Math.ceil(highHz / hzPerBin));
    let sum = 0;
    let count = 0;
    for (let i = start; i <= end; i++) {
      sum += freqBins[i];
      count++;
    }
    return count > 0 ? sum / count : -80;
  };

  const startedAt = performance.now();
  const totalMs = durationSec * 1000;

  await new Promise<void>((resolve) => {
    const timer = window.setInterval(() => {
      const elapsed = performance.now() - startedAt;
      const pct = Math.min(99, Math.round((elapsed / totalMs) * 100));
      const rem = Math.max(0, (totalMs - elapsed) / 1000);
      onProgress?.(pct, `Escuchando micrófono (${rem.toFixed(1)}s)...`);

      analyser.getFloatTimeDomainData(timeBins);
      let sq = 0;
      for (let i = 0; i < timeBins.length; i++) {
        const v = timeBins[i];
        sq += v * v;
        if (Math.abs(v) > maxPeak) maxPeak = Math.abs(v);
      }
      rmsSamples.push(Math.sqrt(sq / timeBins.length));

      analyser.getFloatFrequencyData(freqBins);
      mudVals.push(bandAvgDb(80, 300));
      bodyVals.push(bandAvgDb(300, 2500));
      sibVals.push(bandAvgDb(5000, 8500));
      airVals.push(bandAvgDb(10000, 16000));

      if (onSpectrum) {
        const bars: number[] = [];
        const numBars = 24;
        for (let b = 0; b < numBars; b++) {
          const bin = Math.min(freqBins.length - 1, Math.floor(Math.pow(b / numBars, 1.8) * 380) + 2);
          bars.push(clamp((freqBins[bin] + 95) / 75, 0.04, 1));
        }
        onSpectrum(bars);
      }

      if (elapsed >= totalMs) {
        window.clearInterval(timer);
        resolve();
      }
    }, 45);
  });

  src.disconnect();
  analyser.disconnect();

  const sortedRms = [...rmsSamples].sort((a, b) => a - b);
  const noiseFloorDb = clamp(linToDb(percentile(sortedRms, 0.12)), -72, -18);
  const rmsDb = clamp(linToDb(Math.max(percentile(sortedRms, 0.78), 0.004)), -45, -2);
  const peakDb = clamp(linToDb(Math.max(maxPeak, 0.006)), -36, 0);

  const avg = (arr: number[]) => arr.reduce((a, b) => a + b, 0) / Math.max(1, arr.length);
  const mudDb = avg(mudVals);
  const bodyDb = avg(bodyVals);
  const sibPeak = percentile([...sibVals].sort((a, b) => a - b), 0.9);
  const airDb = avg(airVals);

  const mudExcessDb = clamp(mudDb - bodyDb + 2.5, -4, 14);
  const sibilanceDb = clamp(sibPeak - bodyDb, -20, 12);
  const airDeficitDb = clamp(-14 - (airDb - bodyDb), -6, 16);

  onProgress?.(100, '¡Micrófono analizado!');
  return buildCalibratedParams(
    {
      noiseFloorDb,
      mudExcessDb,
      sibilanceDb,
      rmsDb,
      peakDb,
      airDeficitDb,
      deessFreq: 6600,
      sourceLabel: 'Micrófono en vivo (4s)',
    },
    style
  );
}

/**
 * Generates a realistic 6-second vocal demo buffer (with soft room noise, low proximity mud,
 * melodic formant phrases in C minor, and crisp 6.5 kHz sibilant bursts) so users without a mic
 * can test real DSP analysis and hear A/B Vocal Fresh V3 immediately.
 */
export function createDemoVocalBuffer(ctx: BaseAudioContext): AudioBuffer {
  const sr = ctx.sampleRate;
  const dur = 6.0;
  const len = Math.floor(sr * dur);
  const buf = ctx.createBuffer(2, len, sr);
  const L = buf.getChannelData(0);
  const R = buf.getChannelData(1);

  const notes = [
    { t0: 0.35, t1: 1.05, hz: 261.63, sib: true }, // C4
    { t0: 1.15, t1: 1.85, hz: 311.13, sib: false }, // Eb4
    { t0: 1.95, t1: 2.75, hz: 349.23, sib: true }, // F4
    { t0: 3.1, t1: 3.85, hz: 392.0, sib: false }, // G4
    { t0: 3.95, t1: 4.65, hz: 349.23, sib: true }, // F4
    { t0: 4.75, t1: 5.55, hz: 311.13, sib: false }, // Eb4
  ];

  let seed = 918273;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return (seed / 0xffffffff) * 2 - 1;
  };

  let mudState = 0;
  let sibHp = 0;
  let prevNoise = 0;

  for (let i = 0; i < len; i++) {
    const t = i / sr;
    const white = rand();

    // Soft room floor noise (~-39 dB) + subtle low-end hum
    const roomFloor = white * 0.011 + Math.sin(2 * Math.PI * 100 * t) * 0.004;

    // Vocal phrase synthesis (rich glottal waveform + formants + proximity mud + sibilance)
    let vox = 0;
    for (const n of notes) {
      if (t >= n.t0 && t <= n.t1) {
        const local = t - n.t0;
        const lenN = n.t1 - n.t0;
        const env =
          Math.min(1, local / 0.045) *
          Math.min(1, (lenN - local) / 0.08) *
          (0.75 + 0.25 * Math.sin(2 * Math.PI * 5.2 * local));
        const vibrato = n.hz * (1 + 0.009 * Math.sin(2 * Math.PI * 5.6 * local));
        // Fundamental + vocal formants
        const glottal =
          Math.sin(2 * Math.PI * vibrato * t) * 0.42 +
          Math.sin(2 * Math.PI * vibrato * 2 * t) * 0.26 +
          Math.sin(2 * Math.PI * vibrato * 3 * t) * 0.14 +
          Math.sin(2 * Math.PI * vibrato * 4 * t) * 0.07;
        // Slight proximity mud around 160 Hz (so auto-mix demonstrably cleans it!)
        mudState += 0.03 * (glottal - mudState);
        vox += (glottal * 0.28 + mudState * 0.18) * env;

        // Sibilant "S" burst at phrase onset/tail
        if (n.sib && local > lenN - 0.12) {
          const sEnv = Math.sin(((local - (lenN - 0.12)) / 0.12) * Math.PI);
          const hp = white - prevNoise;
          sibHp = sibHp * 0.65 + hp * 0.35;
          vox += sibHp * sEnv * 0.19;
        }
      }
    }
    prevNoise = white;

    const sample = clamp(roomFloor + vox, -0.95, 0.95);
    L[i] = sample;
    R[i] = sample;
  }

  return buf;
}
