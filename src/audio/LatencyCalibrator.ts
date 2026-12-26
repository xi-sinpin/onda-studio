import { clamp } from '../utils/music';

export interface LatencyHardwareInfo {
  sampleRate: number;
  baseLatencyMs: number;
  outputLatencyMs: number;
  estimatedRoundTripMs: number;
  state: AudioContextState;
}

export interface LatencyCalibrationProgress {
  progress: number; // 0..1
  pulseIndex: number; // 0..totalPulses
  totalPulses: number;
  micLevel: number; // 0..1
  status: string;
}

export interface LatencyCalibrationResult {
  ok: boolean;
  measuredMs: number;
  confidence: number; // 0..1
  pulsesDetected: number;
  totalPulses: number;
  pulseLagsMs: number[];
  peakMicLevel: number;
  reason?: 'no-mic' | 'no-loopback' | 'inconsistent' | 'aborted';
  message: string;
}

const PULSE_TIMES_SEC = [0.35, 0.9, 1.45, 2.0, 2.55];
const TOTAL_BUFFER_SEC = 3.25;
const CAPTURE_DURATION_MS = 3380;
const CHIRP_DUR_SEC = 0.008; // 8 ms chirp
const CHIRP_F0 = 1600;
const CHIRP_F1 = 4200;

export function getHardwareLatencyInfo(ctx: AudioContext | null): LatencyHardwareInfo {
  if (!ctx) {
    return {
      sampleRate: 48000,
      baseLatencyMs: 0,
      outputLatencyMs: 0,
      estimatedRoundTripMs: 35,
      state: 'suspended',
    };
  }
  const baseMs = Number.isFinite(ctx.baseLatency) ? ctx.baseLatency * 1000 : 0;
  const rawOut = (ctx as AudioContext & { outputLatency?: number }).outputLatency;
  const outputMs = typeof rawOut === 'number' && Number.isFinite(rawOut) ? rawOut * 1000 : 0;
  const estimatedRoundTripMs = Math.round((baseMs + outputMs) * 1.5 + 15);
  return {
    sampleRate: ctx.sampleRate,
    baseLatencyMs: Number(baseMs.toFixed(1)),
    outputLatencyMs: Number(outputMs.toFixed(1)),
    estimatedRoundTripMs: clamp(estimatedRoundTripMs, 5, 350),
    state: ctx.state,
  };
}

function buildChirpTemplate(sampleRate: number): Float32Array {
  const len = Math.max(32, Math.round(CHIRP_DUR_SEC * sampleRate));
  const tpl = new Float32Array(len);
  const dur = len / sampleRate;
  for (let i = 0; i < len; i++) {
    const t = i / sampleRate;
    const phase =
      2 * Math.PI * (CHIRP_F0 * t + ((CHIRP_F1 - CHIRP_F0) / (2 * dur)) * t * t);
    const window = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (len - 1)));
    tpl[i] = Math.sin(phase) * window * 0.85;
  }
  return tpl;
}

function buildCalibrationBuffer(
  ctx: AudioContext,
  template: Float32Array
): AudioBuffer {
  const sr = ctx.sampleRate;
  const totalSamples = Math.ceil(TOTAL_BUFFER_SEC * sr);
  const buf = ctx.createBuffer(1, totalSamples, sr);
  const data = buf.getChannelData(0);

  for (const sec of PULSE_TIMES_SEC) {
    const startIdx = Math.floor(sec * sr);
    for (let i = 0; i < template.length; i++) {
      if (startIdx + i < totalSamples) {
        data[startIdx + i] = template[i];
      }
    }
  }
  return buf;
}

function concatChunks(chunks: Float32Array[], totalSamples: number): Float32Array {
  const out = new Float32Array(totalSamples);
  let pos = 0;
  for (let i = 0; i < chunks.length; i++) {
    const ch = chunks[i];
    const remaining = totalSamples - pos;
    if (remaining <= 0) break;
    if (ch.length <= remaining) {
      out.set(ch, pos);
      pos += ch.length;
    } else {
      out.set(ch.subarray(0, remaining), pos);
      pos += remaining;
    }
  }
  return out;
}

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? (sorted[mid - 1] + sorted[mid]) / 2
    : sorted[mid];
}

function analyzeLoopbackCapture(
  ref: Float32Array,
  mic: Float32Array,
  template: Float32Array,
  sampleRate: number,
  peakMicLevel: number
): LatencyCalibrationResult {
  const totalPulses = PULSE_TIMES_SEC.length;
  const minSkip = Math.floor(0.35 * sampleRate);

  // Detect exact electrical pulse starts from channel 0 (reference)
  const refStarts: number[] = [];
  let idx = 0;
  while (idx < ref.length && refStarts.length < totalPulses) {
    if (Math.abs(ref[idx]) > 0.2) {
      // Back up slightly to match template leading edge (Hann window rises from 0)
      const approxStart = Math.max(0, idx - Math.round(template.length * 0.25));
      refStarts.push(approxStart);
      idx += minSkip;
    } else {
      idx++;
    }
  }

  // Fallback to nominal spacing relative to first detected sample if needed
  if (refStarts.length === 0) {
    return {
      ok: false,
      measuredMs: 0,
      confidence: 0,
      pulsesDetected: 0,
      totalPulses,
      pulseLagsMs: [],
      peakMicLevel,
      reason: 'no-loopback',
      message:
        'No se capturó la señal de referencia interna. Verificá que el audio no esté silenciado e intentá de nuevo.',
    };
  }

  const tplLen = template.length;
  let tplEnergy = 0;
  for (let i = 0; i < tplLen; i++) tplEnergy += template[i] * template[i];
  const tplNorm = Math.sqrt(Math.max(1e-9, tplEnergy));

  const minLag = Math.round(0.004 * sampleRate); // 4 ms
  const maxLag = Math.round(0.42 * sampleRate); // 420 ms
  const coarseStep = 4;

  const detectedLagsMs: number[] = [];
  const snrList: number[] = [];

  for (const refStart of refStarts) {
    // Estimate pre-pulse mic RMS noise floor
    const noiseEnd = Math.max(0, refStart - Math.round(0.01 * sampleRate));
    const noiseStart = Math.max(0, refStart - Math.round(0.12 * sampleRate));
    let noiseSq = 0;
    let noiseCount = 0;
    for (let i = noiseStart; i < noiseEnd; i++) {
      noiseSq += mic[i] * mic[i];
      noiseCount++;
    }
    const noiseRms = noiseCount > 0 ? Math.sqrt(noiseSq / noiseCount) : 1e-4;

    const searchEnd = Math.min(mic.length - tplLen - 1, refStart + maxLag);
    const searchStart = refStart + minLag;
    if (searchEnd <= searchStart) continue;

    // Coarse matched-filter sweep (absolute correlation handles inverted mic polarity)
    const scores: number[] = [];
    let bestCoarseLag = minLag;
    let bestCoarseScore = 0;

    for (let pos = searchStart; pos <= searchEnd; pos += coarseStep) {
      let dot = 0;
      for (let k = 0; k < tplLen; k++) {
        dot += mic[pos + k] * template[k];
      }
      const score = Math.abs(dot) / tplNorm;
      scores.push(score);
      if (score > bestCoarseScore) {
        bestCoarseScore = score;
        bestCoarseLag = pos - refStart;
      }
    }

    if (scores.length === 0) continue;

    // Fine 1-sample refinement around ±16 samples
    const refineLo = Math.max(searchStart, refStart + bestCoarseLag - 16);
    const refineHi = Math.min(searchEnd, refStart + bestCoarseLag + 16);
    let bestScore = bestCoarseScore;
    let bestLag = bestCoarseLag;

    for (let pos = refineLo; pos <= refineHi; pos++) {
      let dot = 0;
      for (let k = 0; k < tplLen; k++) {
        dot += mic[pos + k] * template[k];
      }
      const score = Math.abs(dot) / tplNorm;
      if (score > bestScore) {
        bestScore = score;
        bestLag = pos - refStart;
      }
    }

    // Measure peak amplitude in matched window for noise floor validation
    let localPeak = 0;
    const winStart = refStart + bestLag;
    for (let k = 0; k < tplLen && winStart + k < mic.length; k++) {
      const a = Math.abs(mic[winStart + k]);
      if (a > localPeak) localPeak = a;
    }

    const medScore = Math.max(1e-6, median(scores));
    const corrSnr = bestScore / medScore;
    const floorRatio = localPeak / Math.max(1e-5, noiseRms);

    if (corrSnr >= 3.8 && localPeak >= 0.006 && floorRatio >= 2.0) {
      // Subtract slight leading edge offset (~2.5 ms group delay compensation handled by template alignment)
      detectedLagsMs.push((bestLag / sampleRate) * 1000);
      snrList.push(corrSnr);
    }
  }

  if (detectedLagsMs.length < 2) {
    return {
      ok: false,
      measuredMs: 0,
      confidence: 0,
      pulsesDetected: detectedLagsMs.length,
      totalPulses,
      pulseLagsMs: detectedLagsMs.map((v) => Math.round(v)),
      peakMicLevel,
      reason: 'no-loopback',
      message:
        'No se escuchó el eco de los clics en el micrófono. Acercá los auriculares o subí un poco el volumen de salida, o ajustá la latencia manualmente con el deslizador.',
    };
  }

  const medLag = median(detectedLagsMs);
  const inliers = detectedLagsMs.filter((ms) => Math.abs(ms - medLag) <= 20);

  if (inliers.length < 2) {
    return {
      ok: false,
      measuredMs: Math.round(clamp(medLag, 0, 400)),
      confidence: 0.2,
      pulsesDetected: detectedLagsMs.length,
      totalPulses,
      pulseLagsMs: detectedLagsMs.map((v) => Math.round(v)),
      peakMicLevel,
      reason: 'inconsistent',
      message:
        'Las lecturas de los clics fueron muy dispersas (posible ruido ambiente). Intentá en un lugar más silencioso o ajustá el valor manualmente.',
    };
  }

  const avgMs = inliers.reduce((a, b) => a + b, 0) / inliers.length;
  const measuredMs = Math.round(clamp(avgMs, 0, 400));
  const avgSnr = snrList.length ? snrList.reduce((a, b) => a + b, 0) / snrList.length : 4;
  const pulseFactor = inliers.length / totalPulses;
  const snrFactor = clamp((avgSnr - 3) / 10, 0.25, 1);
  const confidence = Number(clamp(pulseFactor * 0.65 + snrFactor * 0.35, 0.35, 0.99).toFixed(2));

  return {
    ok: true,
    measuredMs,
    confidence,
    pulsesDetected: inliers.length,
    totalPulses,
    pulseLagsMs: inliers.map((v) => Math.round(v)),
    peakMicLevel,
    message: `Latencia calibrada automáticamente: ${measuredMs} ms (${inliers.length}/${totalPulses} pulsos claros, ${Math.round(confidence * 100)}% confianza).`,
  };
}

export interface RunLatencyCalibrationOptions {
  ctx: AudioContext;
  micSource: MediaStreamAudioSourceNode;
  workletsReady: boolean;
  onProgress?: (p: LatencyCalibrationProgress) => void;
  signal?: AbortSignal;
}

export async function runLatencyCalibrationTest(
  options: RunLatencyCalibrationOptions
): Promise<LatencyCalibrationResult> {
  const { ctx, micSource, workletsReady, onProgress, signal } = options;
  const totalPulses = PULSE_TIMES_SEC.length;

  if (ctx.state === 'suspended') {
    await ctx.resume().catch(() => {});
  }

  if (signal?.aborted) {
    return {
      ok: false,
      measuredMs: 0,
      confidence: 0,
      pulsesDetected: 0,
      totalPulses,
      pulseLagsMs: [],
      peakMicLevel: 0,
      reason: 'aborted',
      message: 'Prueba cancelada.',
    };
  }

  const template = buildChirpTemplate(ctx.sampleRate);
  const calBuffer = buildCalibrationBuffer(ctx, template);

  const refSource = ctx.createBufferSource();
  refSource.buffer = calBuffer;

  const outGain = ctx.createGain();
  outGain.gain.value = 0.78;

  // High-pass mic input at 400 Hz to ignore desk bumps and low rumble
  const micHp = ctx.createBiquadFilter();
  micHp.type = 'highpass';
  micHp.frequency.value = 400;
  micHp.Q.value = 0.707;

  // Channel 0 = exact electrical reference, Channel 1 = filtered live microphone
  const merger = ctx.createChannelMerger(2);

  const silentGain = ctx.createGain();
  silentGain.gain.value = 0;

  refSource.connect(outGain);
  outGain.connect(ctx.destination);
  refSource.connect(merger, 0, 0);

  micSource.connect(micHp);
  micHp.connect(merger, 0, 1);

  const chunksRef: Float32Array[] = [];
  const chunksMic: Float32Array[] = [];
  let totalSamples = 0;
  let lastMicLevel = 0;
  let peakMicLevel = 0;

  let recorderNode: AudioWorkletNode | null = null;
  let scriptNode: ScriptProcessorNode | null = null;
  let captureActive = true;

  const recordChunk = (ch0: Float32Array, ch1: Float32Array) => {
    chunksRef.push(ch0);
    chunksMic.push(ch1);
    totalSamples += ch0.length;
    let peak = 0;
    for (let i = 0; i < ch1.length; i++) {
      const a = Math.abs(ch1[i]);
      if (a > peak) peak = a;
    }
    lastMicLevel = Math.min(1, peak);
    if (lastMicLevel > peakMicLevel) peakMicLevel = lastMicLevel;
  };

  let progressTimer: number | null = null;

  try {
    let usingWorklet = false;
    if (workletsReady) {
      try {
        recorderNode = new AudioWorkletNode(ctx, 'recorder-processor', {
          numberOfInputs: 1,
          numberOfOutputs: 1,
          outputChannelCount: [2],
        });
        recorderNode.port.onmessage = (e) => {
          if (e.data?.type === 'chunk') {
            recordChunk(e.data.left as Float32Array, e.data.right as Float32Array);
          }
        };
        merger.connect(recorderNode);
        recorderNode.connect(silentGain);
        silentGain.connect(ctx.destination);
        recorderNode.parameters.get('recording')?.setValueAtTime(1, ctx.currentTime);
        usingWorklet = true;
      } catch (err) {
        console.warn('LatencyCalibrator worklet fallback a ScriptProcessorNode:', err);
        recorderNode = null;
      }
    }

    if (!usingWorklet) {
      scriptNode = ctx.createScriptProcessor(2048, 2, 2);
      scriptNode.onaudioprocess = (ev) => {
        if (!captureActive) return;
        const in0 = ev.inputBuffer.getChannelData(0);
        const in1 = ev.inputBuffer.numberOfChannels > 1 ? ev.inputBuffer.getChannelData(1) : in0;
        recordChunk(new Float32Array(in0), new Float32Array(in1));
      };
      merger.connect(scriptNode);
      scriptNode.connect(silentGain);
      silentGain.connect(ctx.destination);
    }

    const startWall = performance.now();
    const startCtx = ctx.currentTime + 0.04;
    refSource.start(startCtx);

    onProgress?.({
      progress: 0.02,
      pulseIndex: 0,
      totalPulses,
      micLevel: 0,
      status: 'Enviando 5 pulsos de calibración...',
    });

    await new Promise<void>((resolve) => {
      const done = () => {
        if (progressTimer !== null) {
          window.clearInterval(progressTimer);
          progressTimer = null;
        }
        resolve();
      };

      const onAbort = () => done();
      signal?.addEventListener('abort', onAbort, { once: true });

      progressTimer = window.setInterval(() => {
        const elapsedMs = performance.now() - startWall;
        const elapsedSec = Math.max(0, (elapsedMs - 40) / 1000);
        const progress = clamp(elapsedMs / CAPTURE_DURATION_MS, 0, 1);
        let pulseIndex = 0;
        for (const p of PULSE_TIMES_SEC) {
          if (elapsedSec >= p) pulseIndex++;
        }
        onProgress?.({
          progress,
          pulseIndex,
          totalPulses,
          micLevel: lastMicLevel,
          status:
            pulseIndex === 0
              ? 'Preparando pulsos de prueba...'
              : `Escuchando pulso ${pulseIndex}/${totalPulses}...`,
        });

        if (elapsedMs >= CAPTURE_DURATION_MS) {
          signal?.removeEventListener('abort', onAbort);
          done();
        }
      }, 40);
    });

    captureActive = false;
    if (recorderNode) {
      recorderNode.parameters.get('recording')?.setValueAtTime(0, ctx.currentTime);
      recorderNode.port.postMessage({ type: 'flush' });
      await new Promise((res) => setTimeout(res, 70));
    }

    if (signal?.aborted) {
      return {
        ok: false,
        measuredMs: 0,
        confidence: 0,
        pulsesDetected: 0,
        totalPulses,
        pulseLagsMs: [],
        peakMicLevel,
        reason: 'aborted',
        message: 'Prueba cancelada.',
      };
    }

    onProgress?.({
      progress: 0.98,
      pulseIndex: totalPulses,
      totalPulses,
      micLevel: 0,
      status: 'Analizando correlación acústica...',
    });

    const ref = concatChunks(chunksRef, totalSamples);
    const mic = concatChunks(chunksMic, totalSamples);

    const result = analyzeLoopbackCapture(ref, mic, template, ctx.sampleRate, peakMicLevel);
    onProgress?.({
      progress: 1,
      pulseIndex: totalPulses,
      totalPulses,
      micLevel: 0,
      status: result.ok ? 'Calibración completada' : 'Calibración incompleta',
    });
    return result;
  } finally {
    captureActive = false;
    if (progressTimer !== null) {
      window.clearInterval(progressTimer);
    }
    try {
      refSource.stop();
    } catch {
      // already stopped
    }
    try {
      micSource.disconnect(micHp);
    } catch {
      // ignore
    }
    [refSource, outGain, micHp, merger, silentGain].forEach((n) => {
      try {
        n.disconnect();
      } catch {
        // ignore
      }
    });
    if (recorderNode) {
      try {
        recorderNode.port.onmessage = null;
        recorderNode.disconnect();
      } catch {
        // ignore
      }
    }
    if (scriptNode) {
      try {
        scriptNode.onaudioprocess = null;
        scriptNode.disconnect();
      } catch {
        // ignore
      }
    }
  }
}
