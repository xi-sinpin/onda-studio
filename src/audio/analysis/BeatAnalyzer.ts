import type { NoteName, ScaleType } from '../../types/studio';
import { NOTE_NAMES, SCALE_LABELS, clamp } from '../../utils/music';

export interface BeatAnalysisResult {
  bpm: number;
  bpmConfidence: number; // 0..1
  key: NoteName;
  scale: 'major' | 'minor';
  keyConfidence: number; // 0..1
  rmsDb: number;
  peakDb: number;
  analyzedDurationSec: number;
  hasHarmonicContent: boolean;
}

const KK_MAJOR = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
const KK_MINOR = [6.33, 2.68, 3.52, 5.38, 2.60, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];

export function formatMusicalKeyShort(key: NoteName, scale: ScaleType): string {
  if (scale === 'minor') return `${key}m`;
  if (scale === 'major') return key;
  return `${key} crom.`;
}

export function formatMusicalKeyEs(key: NoteName, scale: ScaleType): string {
  return `${key} ${SCALE_LABELS[scale]}`;
}

function linToDb(value: number): number {
  return value <= 1e-6 ? -80 : Math.max(-80, 20 * Math.log10(value));
}

function computeMedian(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) * 0.5 : sorted[mid];
}

function pearsonCorrelation(x: Float64Array, y: number[]): number {
  const n = 12;
  let meanX = 0;
  let meanY = 0;
  for (let i = 0; i < n; i++) {
    meanX += x[i];
    meanY += y[i];
  }
  meanX /= n;
  meanY /= n;

  let num = 0;
  let denX = 0;
  let denY = 0;
  for (let i = 0; i < n; i++) {
    const dx = x[i] - meanX;
    const dy = y[i] - meanY;
    num += dx * dy;
    denX += dx * dx;
    denY += dy * dy;
  }
  const den = Math.sqrt(denX * denY);
  return den <= 1e-12 ? 0 : num / den;
}

/**
 * In-place Radix-2 Cooley-Tukey FFT. Length of `re` and `im` must be a power of 2.
 */
function fftInPlace(re: Float64Array, im: Float64Array): void {
  const n = re.length;
  // Bit-reversal permutation
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    while (j & bit) {
      j ^= bit;
      bit >>= 1;
    }
    j ^= bit;
    if (i < j) {
      const tr = re[i];
      re[i] = re[j];
      re[j] = tr;
      const ti = im[i];
      im[i] = im[j];
      im[j] = ti;
    }
  }

  for (let size = 2; size <= n; size <<= 1) {
    const half = size >> 1;
    const angleStep = (-2 * Math.PI) / size;
    const wCos = Math.cos(angleStep);
    const wSin = Math.sin(angleStep);
    for (let start = 0; start < n; start += size) {
      let curR = 1;
      let curI = 0;
      for (let k = 0; k < half; k++) {
        const i0 = start + k;
        const i1 = i0 + half;
        const tR = curR * re[i1] - curI * im[i1];
        const tI = curR * im[i1] + curI * re[i1];
        re[i1] = re[i0] - tR;
        im[i1] = im[i0] - tI;
        re[i0] += tR;
        im[i0] += tI;
        const nextR = curR * wCos - curI * wSin;
        curI = curR * wSin + curI * wCos;
        curR = nextR;
      }
    }
  }
}

function downsampleBoxcar(
  input: Float32Array,
  sampleRate: number,
  targetRate = 11025
): { pcm: Float32Array; rate: number } {
  const factor = Math.max(1, Math.floor(sampleRate / targetRate));
  if (factor === 1) {
    return { pcm: input, rate: sampleRate };
  }
  const outLen = Math.floor(input.length / factor);
  const out = new Float32Array(outLen);
  const invFactor = 1 / factor;
  for (let i = 0; i < outLen; i++) {
    let sum = 0;
    const base = i * factor;
    for (let j = 0; j < factor; j++) {
      sum += input[base + j];
    }
    out[i] = sum * invFactor;
  }
  return { pcm: out, rate: sampleRate / factor };
}

function detectBpmFromPcm(
  pcm: Float32Array,
  sampleRate: number
): { bpm: number; confidence: number } {
  const hop = Math.max(32, Math.round(sampleRate * 0.01)); // ~10ms
  const win = hop * 2;
  const numFrames = Math.floor((pcm.length - win) / hop) + 1;
  if (numFrames < 60) {
    return { bpm: 120, confidence: 0 };
  }

  // Two-band 1-pole split: low (kick/808 <= ~180Hz) & high/percussive (>= ~800Hz)
  const lowPcm = new Float32Array(pcm.length);
  const highPcm = new Float32Array(pcm.length);
  const aLow = 1 - Math.exp((-2 * Math.PI * 180) / sampleRate);
  const aMid = 1 - Math.exp((-2 * Math.PI * 800) / sampleRate);
  let lpLow = 0;
  let lpMid = 0;
  for (let i = 0; i < pcm.length; i++) {
    const x = pcm[i];
    lpLow += aLow * (x - lpLow);
    lpMid += aMid * (x - lpMid);
    lowPcm[i] = lpLow;
    highPcm[i] = x - lpMid;
  }

  // Log-compressed RMS energy per frame
  const eLow = new Float32Array(numFrames);
  const eHigh = new Float32Array(numFrames);
  for (let f = 0; f < numFrames; f++) {
    const start = f * hop;
    let sumL = 0;
    let sumH = 0;
    for (let j = 0; j < win; j++) {
      const vl = lowPcm[start + j];
      const vh = highPcm[start + j];
      sumL += vl * vl;
      sumH += vh * vh;
    }
    eLow[f] = Math.log1p(25 * Math.sqrt(sumL / win));
    eHigh[f] = Math.log1p(55 * Math.sqrt(sumH / win));
  }

  // Half-wave rectified first difference (balanced kick/808 and hi-hat/snare onsets)
  const rawOnset = new Float32Array(numFrames);
  for (let f = 1; f < numFrames; f++) {
    const dLow = Math.max(0, eLow[f] - eLow[f - 1]);
    const dHigh = Math.max(0, eHigh[f] - eHigh[f - 1]);
    rawOnset[f] = dLow * 1.2 + dHigh * 1.15;
  }

  // Adaptive local threshold (subtract moving average ±10 frames)
  const onset = new Float32Array(numFrames);
  const radius = 10;
  let energySumSq = 0;
  for (let f = 0; f < numFrames; f++) {
    const lo = Math.max(0, f - radius);
    const hi = Math.min(numFrames - 1, f + radius);
    let sum = 0;
    for (let k = lo; k <= hi; k++) sum += rawOnset[k];
    const avg = sum / (hi - lo + 1);
    const v = Math.max(0, rawOnset[f] - avg);
    onset[f] = v;
    energySumSq += v * v;
  }

  if (energySumSq < 1e-6) {
    return { bpm: 120, confidence: 0 };
  }

  // Normalized autocorrelation up to 4 * lag(58 BPM)
  const framesPerSec = sampleRate / hop;
  const maxLag = Math.min(
    Math.floor(numFrames * 0.65),
    Math.ceil(4 * ((60 * framesPerSec) / 58)) + 2
  );
  if (maxLag < Math.ceil((60 * framesPerSec) / 185) + 2) {
    return { bpm: 120, confidence: 0 };
  }

  const acf0Mean = energySumSq / numFrames;
  const acf = new Float32Array(maxLag + 1);
  acf[0] = 1;
  for (let lag = 1; lag <= maxLag; lag++) {
    let sum = 0;
    const count = numFrames - lag;
    for (let i = 0; i < count; i++) {
      sum += onset[i] * onset[i + lag];
    }
    acf[lag] = sum / count / acf0Mean;
  }

  const acfAt = (lagFloat: number): number => {
    if (lagFloat < 1 || lagFloat >= maxLag) return 0;
    const idx = Math.floor(lagFloat);
    const frac = lagFloat - idx;
    return acf[idx] * (1 - frac) + acf[idx + 1] * frac;
  };

  // Weighted harmonic comb score (NO 0.5*lag1 term so half-tempo never beats true tempo)
  const scoreBpm = (bpm: number): number => {
    const lag1 = (60 * framesPerSec) / bpm;
    const weights = [1.0, 0.65, 0.4, 0.45];
    let weighted = 0;
    let totalW = 0;
    for (let h = 1; h <= 4; h++) {
      const lag = lag1 * h;
      if (lag < maxLag) {
        const w = weights[h - 1];
        weighted += acfAt(lag) * w;
        totalW += w;
      }
    }
    return totalW > 0 ? weighted / totalW : 0;
  };

  const scores: number[] = [];
  let bestBpm = 120;
  let bestScore = -Infinity;
  for (let b = 65; b <= 175; b++) {
    const sc = scoreBpm(b);
    scores.push(sc);
    if (sc > bestScore) {
      bestScore = sc;
      bestBpm = b;
    }
  }

  // Octave disambiguation
  if (bestBpm < 86 && bestBpm * 2 <= 172) {
    const doubleBpm = bestBpm * 2;
    const scDouble = scoreBpm(doubleBpm);
    const lagSingle = (60 * framesPerSec) / bestBpm;
    const lagDouble = (60 * framesPerSec) / doubleBpm;
    if (scDouble >= 0.85 * bestScore && acfAt(lagDouble) >= 0.68 * acfAt(lagSingle)) {
      bestBpm = doubleBpm;
      bestScore = scDouble;
    }
  } else if (bestBpm > 164 && bestBpm / 2 >= 75) {
    const halfBpm = Math.round(bestBpm / 2);
    const scHalf = scoreBpm(halfBpm);
    if (scHalf >= 0.9 * bestScore) {
      bestBpm = halfBpm;
      bestScore = scHalf;
    }
  }

  // Sub-BPM refinement
  let refinedBpm = bestBpm;
  let refinedScore = bestScore;
  for (let cand = bestBpm - 1.5; cand <= bestBpm + 1.5 + 1e-6; cand += 0.25) {
    const sc = scoreBpm(cand);
    if (sc > refinedScore) {
      refinedScore = sc;
      refinedBpm = cand;
    }
  }

  const medianScore = computeMedian(scores);
  const ratio = refinedScore / Math.max(1e-6, medianScore);
  const confidence = clamp((ratio - 1.15) / 2.2, 0, 1);

  return {
    bpm: clamp(Math.round(refinedBpm), 40, 240),
    confidence,
  };
}

function detectKeyFromPcm(
  pcm: Float32Array,
  sampleRate: number
): { key: NoteName; scale: 'major' | 'minor'; confidence: number; hasHarmonicContent: boolean } {
  const fftSize = 4096;
  if (pcm.length < fftSize) {
    return { key: 'C', scale: 'minor', confidence: 0, hasHarmonicContent: false };
  }

  const hann = new Float64Array(fftSize);
  for (let i = 0; i < fftSize; i++) {
    hann[i] = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (fftSize - 1)));
  }

  const maxFrames = 36;
  const usableSpan = pcm.length - fftSize;
  const step = maxFrames > 1 ? usableSpan / (maxFrames - 1) : 0;

  const re = new Float64Array(fftSize);
  const im = new Float64Array(fftSize);
  const mag = new Float64Array(fftSize >> 1);
  const chroma = new Float64Array(12);
  const tonicChroma = new Float64Array(12);

  const binHz = sampleRate / fftSize;
  const minBin = Math.max(1, Math.floor(60 / binHz));
  const maxBin = Math.min((fftSize >> 1) - 2, Math.ceil(2200 / binHz));
  let validFrames = 0;

  for (let f = 0; f < maxFrames; f++) {
    const offset = Math.round(f * step);
    let sqSum = 0;
    for (let i = 0; i < fftSize; i++) {
      const s = pcm[offset + i];
      sqSum += s * s;
      re[i] = s * hann[i];
      im[i] = 0;
    }
    const rms = Math.sqrt(sqSum / fftSize);
    if (rms < 0.004) continue;

    fftInPlace(re, im);
    validFrames++;
    const isEdgeFrame = f < 3;

    for (let k = minBin - 1; k <= maxBin + 1; k++) {
      const r = re[k];
      const imv = im[k];
      mag[k] = Math.sqrt(r * r + imv * imv);
    }

    for (let k = minBin; k <= maxBin; k++) {
      const m = mag[k];
      if (m <= 1e-8) continue;
      const isPeak = m >= mag[k - 1] && m >= mag[k + 1];
      const peakWeight = isPeak ? 1.5 : 0.35;
      const freq = k * binHz;
      const midi = 69 + 12 * Math.log2(freq / 440);
      const nearest = Math.round(midi);
      const dist = midi - nearest;
      const wTune = Math.exp(-0.5 * (dist / 0.22) * (dist / 0.22));
      const wReg = freq < 75 ? 0.65 : freq > 1000 ? 0.65 : 1.0;
      const pc = ((nearest % 12) + 12) % 12;
      const weight = Math.pow(m, 1.3) * peakWeight * wTune * wReg;
      chroma[pc] += weight;
      if (isEdgeFrame && freq >= 75 && freq <= 300) {
        tonicChroma[pc] += weight;
      }
    }
  }

  let chromaSum = 0;
  for (let i = 0; i < 12; i++) chromaSum += chroma[i];
  if (validFrames === 0 || chromaSum < 1e-6) {
    return { key: 'C', scale: 'minor', confidence: 0, hasHarmonicContent: false };
  }

  const mean = chromaSum / 12;
  let variance = 0;
  for (let i = 0; i < 12; i++) {
    const d = chroma[i] - mean;
    variance += d * d;
  }
  const cv = Math.sqrt(variance / 12) / Math.max(1e-12, mean);
  const hasHarmonicContent = cv >= 0.25;

  const candidates: { root: number; scale: 'major' | 'minor'; r: number }[] = [];
  const rotated = new Array<number>(12);

  for (let root = 0; root < 12; root++) {
    for (let i = 0; i < 12; i++) {
      rotated[i] = KK_MAJOR[(i - root + 12) % 12];
    }
    candidates.push({ root, scale: 'major', r: pearsonCorrelation(chroma, rotated) });

    for (let i = 0; i < 12; i++) {
      rotated[i] = KK_MINOR[(i - root + 12) % 12];
    }
    candidates.push({ root, scale: 'minor', r: pearsonCorrelation(chroma, rotated) });
  }

  candidates.sort((a, b) => b.r - a.r);
  let chosen = candidates[0];
  const runnerUp = candidates[1];

  // Resolve close relative major/minor ties via opening bass-register tonic energy
  if (hasHarmonicContent && runnerUp && chosen.r - runnerUp.r < 0.08) {
    const tonicSum = tonicChroma.reduce((a, b) => a + b, 0);
    if (tonicSum > 1e-6) {
      const scoreA = chosen.r + 0.28 * (tonicChroma[chosen.root] / tonicSum);
      const scoreB = runnerUp.r + 0.28 * (tonicChroma[runnerUp.root] / tonicSum);
      if (scoreB > scoreA) {
        chosen = runnerUp;
      }
    }
  }

  const confidence = hasHarmonicContent ? clamp((chosen.r - 0.15) / 0.72, 0, 1) : 0;

  return {
    key: NOTE_NAMES[chosen.root],
    scale: chosen.scale,
    confidence,
    hasHarmonicContent,
  };
}

/**
 * Synchronous pure PCM tempo & key analysis (testable in Node.js without Web Audio API).
 */
export function analyzePcmTempoAndKey(mono: Float32Array, sampleRate: number): BeatAnalysisResult {
  if (!mono || mono.length === 0 || sampleRate <= 0) {
    return {
      bpm: 120,
      bpmConfidence: 0,
      key: 'C',
      scale: 'minor',
      keyConfidence: 0,
      rmsDb: -80,
      peakDb: -80,
      analyzedDurationSec: 0,
      hasHarmonicContent: false,
    };
  }

  let peak = 0;
  let sumSq = 0;
  for (let i = 0; i < mono.length; i++) {
    const v = mono[i];
    const abs = Math.abs(v);
    if (abs > peak) peak = abs;
    sumSq += v * v;
  }
  const rms = Math.sqrt(sumSq / mono.length);
  const rmsDb = linToDb(rms);
  const peakDb = linToDb(peak);

  const totalSec = mono.length / sampleRate;
  let startSample = 0;
  if (totalSec >= 5) {
    const block = Math.max(128, Math.floor(sampleRate * 0.05)); // 50ms
    const threshold = Math.max(0.008, peak * 0.08);
    const maxSkip = Math.min(mono.length, Math.floor(sampleRate * 15));
    for (let pos = 0; pos + block <= maxSkip; pos += block) {
      let bSq = 0;
      for (let j = 0; j < block; j++) {
        const v = mono[pos + j];
        bSq += v * v;
      }
      if (Math.sqrt(bSq / block) > threshold) {
        startSample = pos;
        break;
      }
    }
  }

  const maxLen = Math.floor(sampleRate * 45);
  const endSample = Math.min(mono.length, startSample + maxLen);
  const active = mono.subarray(startSample, endSample);
  const analyzedDurationSec = active.length / sampleRate;

  const { pcm: dsPcm, rate: dsRate } = downsampleBoxcar(active, sampleRate, 11025);
  const bpmResult = detectBpmFromPcm(dsPcm, dsRate);
  const keyResult = detectKeyFromPcm(dsPcm, dsRate);

  return {
    bpm: bpmResult.bpm,
    bpmConfidence: bpmResult.confidence,
    key: keyResult.key,
    scale: keyResult.scale,
    keyConfidence: keyResult.confidence,
    rmsDb,
    peakDb,
    analyzedDurationSec,
    hasHarmonicContent: keyResult.hasHarmonicContent,
  };
}

/**
 * Downmixes an AudioBuffer to mono, yields once so UI paints loading state,
 * and analyzes BPM + musical key/scale using offline PCM DSP.
 */
export async function analyzeAudioBufferTempoAndKey(
  buffer: AudioBuffer
): Promise<BeatAnalysisResult> {
  const numCh = buffer.numberOfChannels;
  const len = buffer.length;
  const mono = new Float32Array(len);

  if (numCh === 1) {
    mono.set(buffer.getChannelData(0));
  } else {
    const inv = 1 / numCh;
    for (let ch = 0; ch < numCh; ch++) {
      const data = buffer.getChannelData(ch);
      for (let i = 0; i < len; i++) {
        mono[i] += data[i] * inv;
      }
    }
  }

  await new Promise<void>((resolve) => setTimeout(resolve, 0));
  return analyzePcmTempoAndKey(mono, buffer.sampleRate);
}
