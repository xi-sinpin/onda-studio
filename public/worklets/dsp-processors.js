// Onda Studio — AudioWorkletProcessors de baja latencia
// Compatible con AudioContext en tiempo real y OfflineAudioContext.

const SCALE_INTERVALS = {
  0: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], // Chromatic
  1: [0, 2, 4, 5, 7, 9, 11], // Major
  2: [0, 2, 3, 5, 7, 8, 10], // Natural Minor
};

function quantizeMidi(midi, keyIndex, scaleType) {
  const intervals = SCALE_INTERVALS[scaleType] || SCALE_INTERVALS[0];
  if (scaleType === 0) return Math.round(midi);
  const rel = midi - keyIndex;
  const baseOct = Math.floor(rel / 12);
  let best = Math.round(midi);
  let bestDist = 1e9;
  for (let oct = baseOct - 1; oct <= baseOct + 1; oct++) {
    for (let i = 0; i < intervals.length; i++) {
      const cand = keyIndex + oct * 12 + intervals[i];
      const d = Math.abs(cand - midi);
      if (d < bestDist) {
        bestDist = d;
        best = cand;
      }
    }
  }
  return best;
}

function shiftScaleDegree(midi, degreeOffset, keyIndex, scaleType) {
  const intervals = SCALE_INTERVALS[scaleType] || SCALE_INTERVALS[2];
  const n = intervals.length;
  const q = quantizeMidi(midi, keyIndex, scaleType);
  const rel = q - keyIndex;
  let oct = Math.floor(rel / 12);
  let pc = ((rel % 12) + 12) % 12;
  let idx = 0;
  let minDist = 99;
  for (let i = 0; i < n; i++) {
    const d = Math.abs(intervals[i] - pc);
    if (d < minDist) {
      minDist = d;
      idx = i;
    }
  }
  let targetIdx = idx + degreeOffset;
  while (targetIdx >= n) {
    targetIdx -= n;
    oct += 1;
  }
  while (targetIdx < 0) {
    targetIdx += n;
    oct -= 1;
  }
  return keyIndex + oct * 12 + intervals[targetIdx];
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function dbToLin(db) {
  return Math.pow(10, db / 20);
}

// =========================================================================
// 1. PITCHTUNE PROCESSOR (YIN + Median + ZCR Guard + Catmull-Rom Shifter)
// =========================================================================
class PitchTuneProcessor extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [
      { name: 'enabled', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' },
      { name: 'amount', defaultValue: 65, minValue: 0, maxValue: 100, automationRate: 'k-rate' },
      { name: 'speed', defaultValue: 60, minValue: 0, maxValue: 100, automationRate: 'k-rate' },
      { name: 'mode', defaultValue: 0, minValue: 0, maxValue: 5, automationRate: 'k-rate' }, // 0=Classic,1=Duet,2=Robot,3=BigHarmony,4=ModernRap,5=TrapMelodic
      { name: 'key', defaultValue: 0, minValue: 0, maxValue: 11, automationRate: 'k-rate' },
      { name: 'scale', defaultValue: 2, minValue: 0, maxValue: 2, automationRate: 'k-rate' },
      { name: 'humanize', defaultValue: 20, minValue: 0, maxValue: 100, automationRate: 'k-rate' },
      { name: 'mix', defaultValue: 100, minValue: 0, maxValue: 100, automationRate: 'k-rate' },
    ];
  }

  constructor() {
    super();
    this.sr = sampleRate;
    this.analysisSize = 1024;
    this.hopSize = 256;
    this.analysisBuf = new Float32Array(this.analysisSize);
    this.analysisWrite = 0;
    this.hopCounter = 0;
    this.yinBuf = new Float32Array(Math.floor(this.analysisSize / 2));

    this.grainBufSize = 4096;
    this.grainMask = this.grainBufSize - 1;
    this.grainSize = 1400;
    this.delayBuf = new Float32Array(this.grainBufSize);
    this.writeIdx = 0;

    // 3 pitch-shift voice phases (main, harmony1/double, harmony2)
    this.phaseMain = 0;
    this.phaseH1 = 0;
    this.phaseH2 = 0;

    this.detectedHz = 0;
    this.detectedMidi = 0;
    this.targetMidi = 0;
    this.lastTargetMidi = 0;
    this.sustainedHops = 0;
    this.centsOff = 0;
    this.currentRatio = 1.0;
    this.targetRatio = 1.0;
    this.harmony1Ratio = 1.25;
    this.harmony2Ratio = 0.75;
    this.voiced = false;

    // 3-frame median filter to kill single-frame octave glitches
    this.midiHist = [0, 0, 0];
    this.midiHistIdx = 0;
    this.midiHistCount = 0;

    this.telemetryCounter = 0;
    this.telemetryInterval = Math.max(1024, Math.floor(this.sr / 18));
    this.robotHpState = 0;
  }

  detectPitchYIN() {
    const half = Math.floor(this.analysisSize / 2);
    const buf = this.analysisBuf;
    const w = this.analysisWrite;

    // RMS gate + Zero-Crossing Rate (ZCR) unvoiced consonant guard
    let energy = 0;
    let zc = 0;
    let prevSample = buf[w];
    for (let i = 0; i < this.analysisSize; i++) {
      const s = buf[(w + i) % this.analysisSize];
      energy += s * s;
      if ((s >= 0 && prevSample < 0) || (s < 0 && prevSample >= 0)) zc++;
      prevSample = s;
    }
    const rms = Math.sqrt(energy / this.analysisSize);
    const zcr = zc / (this.analysisSize - 1);
    if (rms < 0.008 || zcr > 0.24) {
      this.voiced = false;
      this.detectedHz = 0;
      this.sustainedHops = 0;
      return;
    }

    const minLag = Math.max(8, Math.floor(this.sr / 1100));
    const maxLag = Math.min(half - 1, Math.floor(this.sr / 75));

    const yin = this.yinBuf;
    yin[0] = 1;
    let runningSum = 0;

    for (let tau = 1; tau <= maxLag; tau++) {
      let diff = 0;
      for (let i = 0; i < half; i += 2) {
        const idxA = (w + i) % this.analysisSize;
        const idxB = (w + i + tau) % this.analysisSize;
        const d = buf[idxA] - buf[idxB];
        diff += d * d;
      }
      runningSum += diff;
      yin[tau] = runningSum > 0 ? (diff * tau) / runningSum : 1;
    }

    const threshold = 0.16;
    let tauEstimate = -1;
    for (let tau = minLag; tau < maxLag; tau++) {
      if (yin[tau] < threshold) {
        while (tau + 1 < maxLag && yin[tau + 1] < yin[tau]) {
          tau++;
        }
        tauEstimate = tau;
        break;
      }
    }

    if (tauEstimate === -1) {
      let minVal = 1e9;
      let minIdx = -1;
      for (let tau = minLag; tau < maxLag; tau++) {
        if (yin[tau] < minVal) {
          minVal = yin[tau];
          minIdx = tau;
        }
      }
      if (minVal < 0.34 && minIdx > 0) {
        tauEstimate = minIdx;
      }
    }

    if (tauEstimate > 0) {
      const x0 = tauEstimate > 1 ? tauEstimate - 1 : tauEstimate;
      const x2 = tauEstimate + 1 < maxLag ? tauEstimate + 1 : tauEstimate;
      const s0 = yin[x0];
      const s1 = yin[tauEstimate];
      const s2 = yin[x2];
      const denom = 2 * (2 * s1 - s2 - s0);
      const betterTau = Math.abs(denom) > 1e-6 ? tauEstimate + (s2 - s0) / denom : tauEstimate;
      const hz = this.sr / betterTau;
      if (hz >= 70 && hz <= 1150) {
        const rawMidi = 69 + 12 * Math.log2(hz / 440);
        // 3-frame median filter
        this.midiHist[this.midiHistIdx] = rawMidi;
        this.midiHistIdx = (this.midiHistIdx + 1) % 3;
        if (this.midiHistCount < 3) this.midiHistCount++;
        let smoothedMidi = rawMidi;
        if (this.midiHistCount >= 3) {
          const a = this.midiHist[0];
          const b = this.midiHist[1];
          const c = this.midiHist[2];
          smoothedMidi = Math.max(Math.min(a, b), Math.min(Math.max(a, b), c));
        }

        this.voiced = true;
        this.detectedMidi = smoothedMidi;
        this.detectedHz = 440 * Math.pow(2, (smoothedMidi - 69) / 12);

        // Pitch-adaptive grain size for phase-coherent vocal shifting
        const period = this.sr / Math.max(75, this.detectedHz);
        const nPeriods = Math.max(2, Math.round(1350 / period));
        const targetGrain = clamp(Math.round(nPeriods * period), 512, 2048);
        this.grainSize += (targetGrain - this.grainSize) * 0.14;
      }
    }
  }

  // 4-point Catmull-Rom cubic interpolation for clean artifact-free pitch shifting
  readGrain(delaySamples) {
    let readPos = this.writeIdx - delaySamples;
    while (readPos < 0) readPos += this.grainBufSize;
    const base = Math.floor(readPos);
    const t = readPos - base;
    const buf = this.delayBuf;
    const mask = this.grainMask;

    const y0 = buf[(base - 1) & mask];
    const y1 = buf[base & mask];
    const y2 = buf[(base + 1) & mask];
    const y3 = buf[(base + 2) & mask];

    const c0 = y1;
    const c1 = 0.5 * (y2 - y0);
    const c2 = y0 - 2.5 * y1 + 2.0 * y2 - 0.5 * y3;
    const c3 = 0.5 * (y3 - y0) + 1.5 * (y1 - y2);
    return ((c3 * t + c2) * t + c1) * t + c0;
  }

  readShiftedVoice(phase, ratio) {
    const rate = (1 - ratio) / Math.max(256, this.grainSize);
    let pA = phase;
    let pB = phase + 0.5;
    if (pB >= 1) pB -= 1;

    const dA = 32 + pA * this.grainSize;
    const dB = 32 + pB * this.grainSize;
    const wA = 0.5 * (1 - Math.cos(2 * Math.PI * pA));
    const wB = 0.5 * (1 - Math.cos(2 * Math.PI * pB));
    const sample = this.readGrain(dA) * wA + this.readGrain(dB) * wB;

    let nextPhase = phase + rate;
    while (nextPhase >= 1) nextPhase -= 1;
    while (nextPhase < 0) nextPhase += 1;
    return [sample, nextPhase];
  }

  process(inputs, outputs, parameters) {
    const input = inputs[0];
    const output = outputs[0];
    if (!input || !input.length || !output || !output.length) return true;

    const inL = input[0];
    const inR = input.length > 1 ? input[1] : inL;
    const outL = output[0];
    const outR = output.length > 1 ? output[1] : null;
    const blockLen = inL.length;

    const enabled = parameters.enabled[0] > 0.5;
    const amount = clamp(parameters.amount[0], 0, 100) / 100;
    const speed = clamp(parameters.speed[0], 0, 100) / 100;
    const mode = Math.round(parameters.mode[0]);
    const keyIndex = Math.round(parameters.key[0]);
    const scaleType = Math.round(parameters.scale[0]);
    const humanize = clamp(parameters.humanize[0], 0, 100) / 100;
    const mix = clamp(parameters.mix[0], 0, 100) / 100;

    // Retune smoothing alpha per sample (relaxed on sustained notes by Humanize)
    const sustainFactor = clamp(this.sustainedHops / 18, 0, 1);
    const baseSpeed =
      mode === 2
        ? 0.99
        : mode === 4
          ? clamp(speed * 1.35 + 0.25, 0, 1)
          : mode === 5
            ? clamp(speed * 1.2 + 0.35, 0, 1)
            : speed;
    const effectiveSpeed = clamp(baseSpeed * (1 - humanize * 0.42 * sustainFactor), 0, 1);
    const smoothMs = 125 * Math.pow(0.015, effectiveSpeed); // 125ms down to ~1.9ms
    const smoothAlpha = 1 - Math.exp(-1 / ((smoothMs * 0.001) * this.sr));

    for (let i = 0; i < blockLen; i++) {
      const mono = 0.5 * (inL[i] + inR[i]);

      this.analysisBuf[this.analysisWrite] = mono;
      this.analysisWrite = (this.analysisWrite + 1) % this.analysisSize;
      this.delayBuf[this.writeIdx] = mono;

      this.hopCounter++;
      if (this.hopCounter >= this.hopSize) {
        this.hopCounter = 0;
        this.detectPitchYIN();

        if (this.voiced && this.detectedHz > 0) {
          const target = quantizeMidi(this.detectedMidi, keyIndex, scaleType);
          if (Math.abs(target - this.lastTargetMidi) < 0.5) {
            this.sustainedHops++;
          } else {
            this.sustainedHops = 0;
            this.lastTargetMidi = target;
          }
          this.targetMidi = target;
          const semitoneDiff = target - this.detectedMidi;
          this.centsOff = semitoneDiff * 100;

          // Humanize preserves delicate micro-vibrato within ~45 cents
          const vibPreserve =
            Math.abs(semitoneDiff) < 0.45 ? 1 - humanize * 0.32 * sustainFactor : 1;
          const correctedDiff = semitoneDiff * amount * vibPreserve;
          this.targetRatio = clamp(Math.pow(2, correctedDiff / 12), 0.5, 2.0);

          if (mode === 1) {
            const h1Midi = shiftScaleDegree(this.detectedMidi, 2, keyIndex, scaleType);
            this.harmony1Ratio = clamp(Math.pow(2, (h1Midi - this.detectedMidi) / 12), 0.5, 2.0);
          } else if (mode === 3) {
            const h1Midi = shiftScaleDegree(this.detectedMidi, 2, keyIndex, scaleType);
            const h2Midi = shiftScaleDegree(this.detectedMidi, -3, keyIndex, scaleType);
            this.harmony1Ratio = clamp(Math.pow(2, (h1Midi - this.detectedMidi) / 12), 0.5, 2.0);
            this.harmony2Ratio = clamp(Math.pow(2, (h2Midi - this.detectedMidi) / 12), 0.5, 2.0);
          } else if (mode === 5) {
            // Trap Melódico micro-double (+7 cents)
            this.harmony1Ratio = this.targetRatio * 1.00405;
          }
        } else {
          this.targetRatio = 1.0;
          this.centsOff = 0;
        }
      }

      if (!enabled || amount <= 0.001 || mix <= 0.001) {
        outL[i] = inL[i];
        if (outR) outR[i] = inR[i];
      } else {
        this.currentRatio += (this.targetRatio - this.currentRatio) * smoothAlpha;

        const [mainWet, nextMain] = this.readShiftedVoice(this.phaseMain, this.currentRatio);
        this.phaseMain = nextMain;

        let wetL = mainWet;
        let wetR = mainWet;

        if (mode === 1) {
          const [h1, n1] = this.readShiftedVoice(this.phaseH1, this.harmony1Ratio);
          this.phaseH1 = n1;
          wetL = mainWet * 0.8 + h1 * 0.48;
          wetR = mainWet * 0.8 + h1 * 0.34;
        } else if (mode === 2) {
          const drive = Math.tanh(mainWet * 2.1);
          const hp = drive - this.robotHpState;
          this.robotHpState = drive * 0.25 + this.robotHpState * 0.75;
          const robo = drive * 0.75 + hp * 0.35;
          wetL = robo;
          wetR = robo;
        } else if (mode === 3) {
          const [h1, n1] = this.readShiftedVoice(this.phaseH1, this.harmony1Ratio);
          const [h2, n2] = this.readShiftedVoice(this.phaseH2, this.harmony2Ratio);
          this.phaseH1 = n1;
          this.phaseH2 = n2;
          wetL = mainWet * 0.74 + h1 * 0.42 + h2 * 0.16;
          wetR = mainWet * 0.74 + h1 * 0.16 + h2 * 0.42;
        } else if (mode === 4) {
          const shaped = Math.tanh(mainWet * 1.35) * 0.9;
          const air = shaped - this.robotHpState;
          this.robotHpState = shaped * 0.86 + this.robotHpState * 0.14;
          wetL = shaped + air * 0.18;
          wetR = shaped + air * 0.18;
        } else if (mode === 5) {
          // Trap Melódico: crisp lock + warm presence + gentle stereo micro-double
          const [dbl, n1] = this.readShiftedVoice(this.phaseH1, this.harmony1Ratio);
          this.phaseH1 = n1;
          const warm = Math.tanh(mainWet * 1.25) * 0.92;
          const air = warm - this.robotHpState;
          this.robotHpState = warm * 0.88 + this.robotHpState * 0.12;
          const core = warm + air * 0.12;
          wetL = core * 0.86 + dbl * 0.14;
          wetR = core * 0.78 + dbl * 0.26;
        }

        const shiftBlend = Math.min(1, amount * 1.15) * mix;
        const dryMix = 1 - shiftBlend;
        outL[i] = inL[i] * dryMix + wetL * shiftBlend;
        if (outR) outR[i] = inR[i] * dryMix + wetR * shiftBlend;
      }

      this.writeIdx = (this.writeIdx + 1) & this.grainMask;

      this.telemetryCounter++;
      if (this.telemetryCounter >= this.telemetryInterval) {
        this.telemetryCounter = 0;
        this.port.postMessage({
          detectedHz: this.voiced ? this.detectedHz : 0,
          detectedMidi: this.voiced ? this.detectedMidi : 0,
          targetMidi: this.voiced ? this.targetMidi : 0,
          centsOff: this.voiced ? this.centsOff : 0,
          active: this.voiced && enabled,
        });
      }
    }

    return true;
  }
}

// =========================================================================
// 2. DYNAMICS PROCESSOR (Noise Gate, FET-76, Opto-2A, Limiter, DeEsser)
// =========================================================================
class DynamicsProcessor extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [
      { name: 'mode', defaultValue: 1, minValue: 0, maxValue: 4, automationRate: 'k-rate' },
      { name: 'threshold', defaultValue: -18, minValue: -60, maxValue: 0, automationRate: 'k-rate' },
      { name: 'ratio', defaultValue: 4, minValue: 1, maxValue: 20, automationRate: 'k-rate' },
      { name: 'attack', defaultValue: 5, minValue: 0.05, maxValue: 200, automationRate: 'k-rate' },
      { name: 'release', defaultValue: 120, minValue: 10, maxValue: 1500, automationRate: 'k-rate' },
      { name: 'makeup', defaultValue: 0, minValue: -12, maxValue: 24, automationRate: 'k-rate' },
      { name: 'floor', defaultValue: -45, minValue: -80, maxValue: 0, automationRate: 'k-rate' },
      { name: 'mix', defaultValue: 1, minValue: 0, maxValue: 1, automationRate: 'k-rate' },
      { name: 'freq', defaultValue: 6500, minValue: 3500, maxValue: 10000, automationRate: 'k-rate' },
      { name: 'reduction', defaultValue: 8, minValue: 0, maxValue: 20, automationRate: 'k-rate' },
      { name: 'ceiling', defaultValue: -1, minValue: -12, maxValue: 0, automationRate: 'k-rate' },
    ];
  }

  constructor() {
    super();
    this.sr = sampleRate;
    this.env = 0;
    this.envSlow = 0;
    this.gateGain = 1;
    this.gateOpen = true;
    this.grDb = 0;

    // Lookahead buffer for limiter (~2ms)
    this.lookaheadSamples = Math.max(32, Math.min(256, Math.floor(this.sr * 0.002)));
    this.laL = new Float32Array(this.lookaheadSamples);
    this.laR = new Float32Array(this.lookaheadSamples);
    this.laIdx = 0;
    this.limGain = 1;

    // State-variable bandpass for DeEsser detector & dynamic cut
    this.bpLowL = 0;
    this.bpBandL = 0;
    this.bpLowR = 0;
    this.bpBandR = 0;

    this.telemetryCounter = 0;
    this.telemetryInterval = Math.max(1024, Math.floor(this.sr / 20));
  }

  process(inputs, outputs, parameters) {
    const input = inputs[0];
    const output = outputs[0];
    if (!input || !input.length || !output || !output.length) return true;

    const inL = input[0];
    const inR = input.length > 1 ? input[1] : inL;
    const outL = output[0];
    const outR = output.length > 1 ? output[1] : null;
    const len = inL.length;

    const mode = Math.round(parameters.mode[0]);
    const threshold = parameters.threshold[0];
    const ratio = clamp(parameters.ratio[0], 1, 20);
    const attackMs = clamp(parameters.attack[0], 0.05, 200);
    const releaseMs = clamp(parameters.release[0], 10, 1500);
    const makeupLin = dbToLin(parameters.makeup[0]);
    const floorLin = dbToLin(parameters.floor[0]);
    const mix = clamp(parameters.mix[0], 0, 1);
    const freq = clamp(parameters.freq[0], 3500, 10000);
    const reductionMax = clamp(parameters.reduction[0], 0, 20);
    const ceilingLin = dbToLin(parameters.ceiling[0]);

    const attCoeff = Math.exp(-1 / (Math.max(0.05, attackMs) * 0.001 * this.sr));
    const relCoeff = Math.exp(-1 / (Math.max(10, releaseMs) * 0.001 * this.sr));
    const optoSlowRel = Math.exp(-1 / (0.65 * this.sr));
    const f = clamp(2 * Math.sin((Math.PI * freq) / this.sr), 0.05, 0.95);
    const q = 0.55;

    let maxGr = 0;

    for (let i = 0; i < len; i++) {
      const sL = inL[i];
      const sR = inR[i];
      const absPeak = Math.max(Math.abs(sL), Math.abs(sR));

      if (mode === 0) {
        // Noise Gate with hysteresis
        if (absPeak > this.env) this.env = attCoeff * this.env + (1 - attCoeff) * absPeak;
        else this.env = relCoeff * this.env + (1 - relCoeff) * absPeak;

        const openThresh = dbToLin(threshold);
        const closeThresh = dbToLin(threshold - 4.5);
        if (this.env >= openThresh) this.gateOpen = true;
        else if (this.env <= closeThresh) this.gateOpen = false;

        const target = this.gateOpen ? 1 : floorLin;
        const c = this.gateOpen ? attCoeff : relCoeff;
        this.gateGain = c * this.gateGain + (1 - c) * target;
        const gr = 20 * Math.log10(Math.max(1e-5, this.gateGain));
        if (gr < maxGr) maxGr = gr;

        outL[i] = sL * this.gateGain;
        if (outR) outR[i] = sR * this.gateGain;
      } else if (mode === 1) {
        // FET-76 Compressor
        const fetAtt = Math.exp(-1 / (clamp(attackMs, 0.05, 40) * 0.001 * this.sr));
        if (absPeak > this.env) this.env = fetAtt * this.env + (1 - fetAtt) * absPeak;
        else this.env = relCoeff * this.env + (1 - relCoeff) * absPeak;

        const envDb = 20 * Math.log10(Math.max(1e-5, this.env));
        let grDb = 0;
        const knee = 3;
        if (envDb > threshold + knee * 0.5) {
          grDb = (threshold - envDb) * (1 - 1 / ratio);
        } else if (envDb > threshold - knee * 0.5) {
          const x = envDb - (threshold - knee * 0.5);
          grDb = -((1 - 1 / ratio) * x * x) / (2 * knee);
        }
        if (grDb < maxGr) maxGr = grDb;
        const gain = dbToLin(grDb) * makeupLin;
        const wL = Math.tanh(sL * gain * 0.92) / 0.92;
        const wR = Math.tanh(sR * gain * 0.92) / 0.92;
        outL[i] = sL * (1 - mix) + wL * mix;
        if (outR) outR[i] = sR * (1 - mix) + wR * mix;
      } else if (mode === 2) {
        // Opto-2A Optical Compressor (program-dependent dual release + soft knee)
        const optoAtt = Math.exp(-1 / (0.01 * this.sr));
        if (absPeak > this.env) this.env = optoAtt * this.env + (1 - optoAtt) * absPeak;
        else this.env = Math.exp(-1 / (0.08 * this.sr)) * this.env + (1 - Math.exp(-1 / (0.08 * this.sr))) * absPeak;
        this.envSlow = Math.max(this.env, optoSlowRel * this.envSlow + (1 - optoSlowRel) * this.env);

        const combined = 0.65 * this.env + 0.35 * this.envSlow;
        const envDb = 20 * Math.log10(Math.max(1e-5, combined));
        const optoRatio = 3.2;
        const knee = 8;
        let grDb = 0;
        if (envDb > threshold + knee * 0.5) {
          grDb = (threshold - envDb) * (1 - 1 / optoRatio);
        } else if (envDb > threshold - knee * 0.5) {
          const x = envDb - (threshold - knee * 0.5);
          grDb = -((1 - 1 / optoRatio) * x * x) / (2 * knee);
        }
        if (grDb < maxGr) maxGr = grDb;
        const gain = dbToLin(grDb) * makeupLin;
        // Subtle warm tube saturation
        const wL = Math.tanh(sL * gain * 0.85) / 0.85;
        const wR = Math.tanh(sR * gain * 0.85) / 0.85;
        outL[i] = sL * (1 - mix) + wL * mix;
        if (outR) outR[i] = sR * (1 - mix) + wR * mix;
      } else if (mode === 3) {
        // Brickwall Lookahead Limiter
        const inGainL = sL * makeupLin;
        const inGainR = sR * makeupLin;
        const pk = Math.max(Math.abs(inGainL), Math.abs(inGainR));
        const desiredGain = pk > ceilingLin ? ceilingLin / pk : 1;

        if (desiredGain < this.limGain) {
          // Fast attack during lookahead window
          this.limGain = desiredGain;
        } else {
          this.limGain = relCoeff * this.limGain + (1 - relCoeff) * desiredGain;
        }

        const delL = this.laL[this.laIdx];
        const delR = this.laR[this.laIdx];
        this.laL[this.laIdx] = inGainL;
        this.laR[this.laIdx] = inGainR;
        this.laIdx = (this.laIdx + 1) % this.lookaheadSamples;

        const outLimL = clamp(delL * this.limGain, -ceilingLin, ceilingLin);
        const outLimR = clamp(delR * this.limGain, -ceilingLin, ceilingLin);
        const grDb = 20 * Math.log10(Math.max(1e-5, this.limGain));
        if (grDb < maxGr) maxGr = grDb;

        outL[i] = outLimL;
        if (outR) outR[i] = outLimR;
      } else {
        // DeEsser (SVF bandpass extraction + dynamic attenuation around 5-8 kHz)
        const highL = sL - this.bpLowL - q * this.bpBandL;
        this.bpBandL += f * highL;
        this.bpLowL += f * this.bpBandL;

        const highR = sR - this.bpLowR - q * this.bpBandR;
        this.bpBandR += f * highR;
        this.bpLowR += f * this.bpBandR;

        const sibPeak = Math.max(Math.abs(this.bpBandL), Math.abs(this.bpBandR));
        const dsAtt = Math.exp(-1 / (0.0015 * this.sr));
        const dsRel = Math.exp(-1 / (0.045 * this.sr));
        if (sibPeak > this.env) this.env = dsAtt * this.env + (1 - dsAtt) * sibPeak;
        else this.env = dsRel * this.env + (1 - dsRel) * sibPeak;

        const sibDb = 20 * Math.log10(Math.max(1e-5, this.env));
        let cutDb = 0;
        if (sibDb > threshold) {
          cutDb = Math.max(-reductionMax, (threshold - sibDb) * 0.85);
        }
        if (cutDb < maxGr) maxGr = cutDb;
        const atten = 1 - dbToLin(cutDb);
        outL[i] = sL - this.bpBandL * atten;
        if (outR) outR[i] = sR - this.bpBandR * atten;
      }
    }

    this.grDb = maxGr;
    this.telemetryCounter += len;
    if (this.telemetryCounter >= this.telemetryInterval) {
      this.telemetryCounter = 0;
      this.port.postMessage({ grDb: this.grDb });
    }

    return true;
  }
}

// =========================================================================
// 3. SATURATOR PROCESSOR (Tape, Overdrive, Fuzz, Bitcrusher, Exciter)
// =========================================================================
class SaturatorProcessor extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [
      { name: 'mode', defaultValue: 0, minValue: 0, maxValue: 4, automationRate: 'k-rate' },
      { name: 'drive', defaultValue: 0.4, minValue: 0, maxValue: 1, automationRate: 'k-rate' },
      { name: 'mix', defaultValue: 1, minValue: 0, maxValue: 1, automationRate: 'k-rate' },
      { name: 'bits', defaultValue: 8, minValue: 1, maxValue: 16, automationRate: 'k-rate' },
      { name: 'downsample', defaultValue: 4, minValue: 1, maxValue: 32, automationRate: 'k-rate' },
      { name: 'tone', defaultValue: 0.6, minValue: 0, maxValue: 1, automationRate: 'k-rate' },
    ];
  }

  constructor() {
    super();
    this.holdCount = 0;
    this.heldL = 0;
    this.heldR = 0;
    this.hpL = 0;
    this.hpR = 0;
    this.lpL = 0;
    this.lpR = 0;
  }

  process(inputs, outputs, parameters) {
    const input = inputs[0];
    const output = outputs[0];
    if (!input || !input.length || !output || !output.length) return true;

    const inL = input[0];
    const inR = input.length > 1 ? input[1] : inL;
    const outL = output[0];
    const outR = output.length > 1 ? output[1] : null;
    const len = inL.length;

    const mode = Math.round(parameters.mode[0]);
    const drive = clamp(parameters.drive[0], 0, 1);
    const mix = clamp(parameters.mix[0], 0, 1);
    const bits = clamp(parameters.bits[0], 1, 16);
    const ds = Math.max(1, Math.round(parameters.downsample[0]));
    const tone = clamp(parameters.tone[0], 0, 1);

    const levels = Math.pow(2, bits - 1);
    const lpCoeff = 0.08 + tone * 0.72;

    for (let i = 0; i < len; i++) {
      const sL = inL[i];
      const sR = inR[i];
      let wL = sL;
      let wR = sR;

      if (mode === 0) {
        // Tape / Tube asymmetric saturation
        const g = 1 + drive * 6.5;
        wL = Math.tanh((sL + 0.06 * drive * sL * sL) * g) / Math.tanh(g * 0.9);
        wR = Math.tanh((sR + 0.06 * drive * sR * sR) * g) / Math.tanh(g * 0.9);
        wL *= 0.85;
        wR *= 0.85;
      } else if (mode === 1) {
        // Overdrive (soft diode clip + tone LP)
        const g = 1 + drive * 16;
        wL = Math.atan(sL * g) / (Math.PI * 0.48);
        wR = Math.atan(sR * g) / (Math.PI * 0.48);
        this.lpL += lpCoeff * (wL - this.lpL);
        this.lpR += lpCoeff * (wR - this.lpR);
        wL = this.lpL * 0.75;
        wR = this.lpR * 0.75;
      } else if (mode === 2) {
        // Fuzz (hard asymmetrical clip + octave grit)
        const g = 2 + drive * 30;
        const xL = sL * g + drive * 0.35 * Math.abs(sL) * g * 0.3;
        const xR = sR * g + drive * 0.35 * Math.abs(sR) * g * 0.3;
        wL = clamp(xL, -0.78, 0.72);
        wR = clamp(xR, -0.78, 0.72);
        this.lpL += lpCoeff * (wL - this.lpL);
        this.lpR += lpCoeff * (wR - this.lpR);
        wL = this.lpL * 0.65;
        wR = this.lpR * 0.65;
      } else if (mode === 3) {
        // Bitcrusher (sample-and-hold + quantization)
        if (this.holdCount <= 0) {
          this.heldL = Math.round(sL * levels) / levels;
          this.heldR = Math.round(sR * levels) / levels;
          this.holdCount = ds;
        }
        this.holdCount--;
        wL = this.heldL;
        wR = this.heldR;
      } else {
        // Exciter (high-frequency harmonic enhancer)
        const hpAlpha = 0.78 - tone * 0.25;
        const hiL = sL - this.hpL;
        this.hpL = sL * (1 - hpAlpha) + this.hpL * hpAlpha;
        const hiR = sR - this.hpR;
        this.hpR = sR * (1 - hpAlpha) + this.hpR * hpAlpha;
        const g = 1 + drive * 12;
        const excL = Math.tanh(hiL * g) - hiL * 0.4;
        const excR = Math.tanh(hiR * g) - hiR * 0.4;
        wL = sL + excL * drive * 0.6;
        wR = sR + excR * drive * 0.6;
      }

      outL[i] = sL * (1 - mix) + wL * mix;
      if (outR) outR[i] = sR * (1 - mix) + wR * mix;
    }

    return true;
  }
}

// =========================================================================
// 4. PITCH SHIFTER PROCESSOR (Stereo Granular)
// =========================================================================
class PitchShifterProcessor extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [
      { name: 'semitones', defaultValue: 0, minValue: -12, maxValue: 12, automationRate: 'k-rate' },
      { name: 'cents', defaultValue: 0, minValue: -50, maxValue: 50, automationRate: 'k-rate' },
      { name: 'mix', defaultValue: 1, minValue: 0, maxValue: 1, automationRate: 'k-rate' },
    ];
  }

  constructor() {
    super();
    this.bufSize = 4096;
    this.mask = this.bufSize - 1;
    this.grainSize = 1536;
    this.bufL = new Float32Array(this.bufSize);
    this.bufR = new Float32Array(this.bufSize);
    this.w = 0;
    this.phase = 0;
  }

  read(buf, delay) {
    let p = this.w - delay;
    while (p < 0) p += this.bufSize;
    const i0 = Math.floor(p) & this.mask;
    const i1 = (i0 + 1) & this.mask;
    const frac = p - Math.floor(p);
    return buf[i0] * (1 - frac) + buf[i1] * frac;
  }

  process(inputs, outputs, parameters) {
    const input = inputs[0];
    const output = outputs[0];
    if (!input || !input.length || !output || !output.length) return true;

    const inL = input[0];
    const inR = input.length > 1 ? input[1] : inL;
    const outL = output[0];
    const outR = output.length > 1 ? output[1] : null;

    const semis = parameters.semitones[0] + parameters.cents[0] / 100;
    const ratio = Math.pow(2, semis / 12);
    const rate = (1 - ratio) / this.grainSize;
    const mix = clamp(parameters.mix[0], 0, 1);

    for (let i = 0; i < inL.length; i++) {
      this.bufL[this.w] = inL[i];
      this.bufR[this.w] = inR[i];

      const pA = this.phase;
      let pB = this.phase + 0.5;
      if (pB >= 1) pB -= 1;

      const dA = 24 + pA * this.grainSize;
      const dB = 24 + pB * this.grainSize;
      const wA = 0.5 * (1 - Math.cos(2 * Math.PI * pA));
      const wB = 0.5 * (1 - Math.cos(2 * Math.PI * pB));

      const wetL = this.read(this.bufL, dA) * wA + this.read(this.bufL, dB) * wB;
      const wetR = this.read(this.bufR, dA) * wA + this.read(this.bufR, dB) * wB;

      outL[i] = inL[i] * (1 - mix) + wetL * mix;
      if (outR) outR[i] = inR[i] * (1 - mix) + wetR * mix;

      this.phase += rate;
      while (this.phase >= 1) this.phase -= 1;
      while (this.phase < 0) this.phase += 1;
      this.w = (this.w + 1) & this.mask;
    }

    return true;
  }
}

// =========================================================================
// 5. RECORDER PROCESSOR (Sample-accurate PCM capture)
// =========================================================================
class RecorderProcessor extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [{ name: 'recording', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' }];
  }

  constructor() {
    super();
    this.chunkSize = 2048;
    this.bufL = new Float32Array(this.chunkSize);
    this.bufR = new Float32Array(this.chunkSize);
    this.pos = 0;
    this.port.onmessage = (e) => {
      if (e.data && e.data.type === 'flush') {
        this.flush();
      }
    };
  }

  flush() {
    if (this.pos <= 0) return;
    const outL = this.bufL.slice(0, this.pos);
    const outR = this.bufR.slice(0, this.pos);
    this.port.postMessage({ type: 'chunk', left: outL, right: outR }, [outL.buffer, outR.buffer]);
    this.pos = 0;
  }

  process(inputs, outputs, parameters) {
    const input = inputs[0];
    const recording = parameters.recording[0] > 0.5;
    if (!input || !input.length) return true;

    const inL = input[0];
    const inR = input.length > 1 ? input[1] : inL;

    if (recording) {
      for (let i = 0; i < inL.length; i++) {
        this.bufL[this.pos] = inL[i];
        this.bufR[this.pos] = inR[i];
        this.pos++;
        if (this.pos >= this.chunkSize) {
          this.flush();
        }
      }
    } else if (this.pos > 0) {
      this.flush();
    }

    // Pass-through silent outputs to keep node pulled cleanly
    const output = outputs[0];
    if (output && output.length) {
      for (let ch = 0; ch < output.length; ch++) {
        output[ch].fill(0);
      }
    }

    return true;
  }
}

// =========================================================================
// 6. TRANSIENT SHAPER PROCESSOR (Dual-envelope attack/sustain designer)
// =========================================================================
class TransientShaperProcessor extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [
      { name: 'attack', defaultValue: 0, minValue: -1, maxValue: 1, automationRate: 'k-rate' },
      { name: 'sustain', defaultValue: 0, minValue: -1, maxValue: 1, automationRate: 'k-rate' },
      { name: 'gain', defaultValue: 0, minValue: -12, maxValue: 12, automationRate: 'k-rate' },
    ];
  }

  constructor() {
    super();
    this.sr = sampleRate;
    this.envFast = 0;
    this.envSlow = 0;
  }

  process(inputs, outputs, parameters) {
    const input = inputs[0];
    const output = outputs[0];
    if (!input || !input.length || !output || !output.length) return true;

    const inL = input[0];
    const inR = input.length > 1 ? input[1] : inL;
    const outL = output[0];
    const outR = output.length > 1 ? output[1] : null;

    const attack = clamp(parameters.attack[0], -1, 1);
    const sustain = clamp(parameters.sustain[0], -1, 1);
    const makeup = dbToLin(clamp(parameters.gain[0], -12, 12));

    const attFast = Math.exp(-1 / (0.0015 * this.sr));
    const relFast = Math.exp(-1 / (0.035 * this.sr));
    const attSlow = Math.exp(-1 / (0.028 * this.sr));
    const relSlow = Math.exp(-1 / (0.26 * this.sr));
    const susTarget = Math.pow(10, (sustain * 10) / 20);

    for (let i = 0; i < inL.length; i++) {
      const sL = inL[i];
      const sR = inR[i];
      const pk = Math.max(Math.abs(sL), Math.abs(sR));

      this.envFast = pk > this.envFast
        ? attFast * this.envFast + (1 - attFast) * pk
        : relFast * this.envFast + (1 - relFast) * pk;
      this.envSlow = pk > this.envSlow
        ? attSlow * this.envSlow + (1 - attSlow) * pk
        : relSlow * this.envSlow + (1 - relSlow) * pk;

      const diff = this.envFast - this.envSlow;
      let shapeGain = 1.0;
      if (diff > 0) {
        const ratio = clamp(diff / Math.max(0.02, this.envSlow + 0.02), 0, 2.5);
        shapeGain = Math.max(0.15, 1 + attack * ratio * 1.4);
      } else if (this.envSlow > 0.005) {
        const weight = clamp(Math.abs(diff) / Math.max(0.02, this.envSlow + 0.02), 0, 1);
        shapeGain = 1 + (susTarget - 1) * (0.35 + 0.65 * weight);
      }

      const g = shapeGain * makeup;
      outL[i] = Math.tanh(sL * g * 0.95) / 0.95;
      if (outR) outR[i] = Math.tanh(sR * g * 0.95) / 0.95;
    }

    return true;
  }
}

registerProcessor('pitchtune-processor', PitchTuneProcessor);
registerProcessor('dynamics-processor', DynamicsProcessor);
registerProcessor('saturator-processor', SaturatorProcessor);
registerProcessor('pitch-shifter-processor', PitchShifterProcessor);
registerProcessor('recorder-processor', RecorderProcessor);
registerProcessor('transient-shaper-processor', TransientShaperProcessor);
