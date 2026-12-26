// Generadores deterministas de Impulse Responses para Reverbs y Cabinets de Amp
// con caché por BaseAudioContext / clave para evitar regenerar en cada cambio de parámetro.

const irCache = new WeakMap<BaseAudioContext, Map<string, AudioBuffer>>();

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function getCache(ctx: BaseAudioContext): Map<string, AudioBuffer> {
  let map = irCache.get(ctx);
  if (!map) {
    map = new Map<string, AudioBuffer>();
    irCache.set(ctx, map);
  }
  return map;
}

export function getReverbIR(
  ctx: BaseAudioContext,
  kind: 'studio' | 'space' | 'spring' | 'ambience',
  decaySec: number,
  damping: number
): AudioBuffer {
  const qDecay = Math.round(decaySec * 10) / 10;
  const qDamp = Math.round(damping * 10) / 10;
  const key = `rev:${kind}:${qDecay}:${qDamp}:${ctx.sampleRate}`;
  const cache = getCache(ctx);
  const existing = cache.get(key);
  if (existing) return existing;

  const sr = ctx.sampleRate;
  const duration = Math.max(0.18, Math.min(6.5, qDecay));
  const length = Math.floor(sr * duration);
  const buffer = ctx.createBuffer(2, length, sr);
  const rand = mulberry32(kind === 'studio' ? 101 : kind === 'space' ? 202 : kind === 'spring' ? 303 : 404);

  for (let ch = 0; ch < 2; ch++) {
    const data = buffer.getChannelData(ch);
    let lpState = 0;
    let ap1 = 0;
    let ap2 = 0;
    const dampCoeff = 0.08 + (1 - Math.max(0, Math.min(1, qDamp))) * 0.75;

    for (let i = 0; i < length; i++) {
      const t = i / sr;
      const norm = i / length;

      // Shaped noise
      let n = rand() * 2 - 1;
      if (kind === 'spring') {
        // Resonant dispersive metallic spring character
        const springMod = Math.sin(2 * Math.PI * (65 + 42 * Math.sin(t * 2.1)) * t);
        const chirp = Math.sin(2 * Math.PI * (900 + ch * 110) * t * (1 + 0.15 * norm));
        n = n * 0.55 + springMod * chirp * 0.45;
      }

      // Exponential decay curve + early pre-envelope
      let env = Math.pow(1 - norm, kind === 'ambience' ? 3.2 : kind === 'space' ? 1.85 : 2.5);
      if (kind === 'studio' && t < 0.015) {
        env *= t / 0.015;
      }
      if (kind === 'space' && t < 0.03) {
        env *= t / 0.03;
      }

      // Early reflections spike injection for studio/ambience
      if ((kind === 'ambience' || kind === 'studio') && i < sr * 0.08) {
        const erTimes =
          kind === 'ambience'
            ? [0.004, 0.009, 0.014, 0.021, 0.028]
            : [0.008, 0.015, 0.024, 0.035, 0.049, 0.062];
        for (let r = 0; r < erTimes.length; r++) {
          const erIdx = Math.floor((erTimes[r] + (ch ? 0.0017 : 0)) * sr);
          if (i === erIdx) {
            n += (r % 2 === 0 ? 1 : -1) * 1.8;
          }
        }
      }

      // Progressive damping (high frequencies decay faster over time)
      const dynCoeff = Math.max(0.04, dampCoeff * (1 - norm * 0.65));
      lpState += dynCoeff * (n - lpState);

      let out = lpState * env;
      if (kind === 'spring') {
        // Light metallic diffusion
        ap1 = 0.62 * ap1 + out;
        ap2 = 0.48 * ap2 + ap1;
        out = out * 0.55 + (ap2 - ap1) * 0.45;
      }
      data[i] = out;
    }

    // Gentle normalize peak
    let peak = 0;
    for (let i = 0; i < length; i++) {
      const a = Math.abs(data[i]);
      if (a > peak) peak = a;
    }
    if (peak > 1e-5) {
      const normGain = 0.55 / peak;
      for (let i = 0; i < length; i++) data[i] *= normGain;
    }
  }

  cache.set(key, buffer);
  return buffer;
}

export type CabinetModel =
  | '1x12-open'
  | '2x12-vintage'
  | '4x12-modern'
  | '8x10-bass'
  | '4x10-bass'
  | '1x15-bass';

export function getCabinetIR(ctx: BaseAudioContext, cab: CabinetModel): AudioBuffer {
  const key = `cab:${cab}:${ctx.sampleRate}`;
  const cache = getCache(ctx);
  const existing = cache.get(key);
  if (existing) return existing;

  const sr = ctx.sampleRate;
  const length = Math.floor(sr * 0.032); // 32ms speaker cabinet impulse
  const buffer = ctx.createBuffer(2, length, sr);

  // Spectral body presets modeled via resonant damped impulses
  const profiles: Record<
    CabinetModel,
    { freqs: [number, number, number]; qs: [number, number, number]; lp: number; hp: number }
  > = {
    '1x12-open': { freqs: [135, 920, 2600], qs: [5.5, 4.0, 3.2], lp: 5400, hp: 90 },
    '2x12-vintage': { freqs: [110, 740, 2250], qs: [6.0, 4.2, 3.5], lp: 4800, hp: 78 },
    '4x12-modern': { freqs: [95, 520, 2950], qs: [6.8, 3.4, 4.2], lp: 5200, hp: 70 },
    '8x10-bass': { freqs: [78, 340, 1450], qs: [5.2, 3.1, 2.8], lp: 3400, hp: 48 },
    '4x10-bass': { freqs: [90, 460, 1850], qs: [4.8, 2.8, 3.0], lp: 3900, hp: 55 },
    '1x15-bass': { freqs: [62, 240, 980], qs: [5.8, 3.2, 2.4], lp: 2600, hp: 40 },
  };

  const p = profiles[cab];
  const rand = mulberry32(cab.length * 1337);

  for (let ch = 0; ch < 2; ch++) {
    const data = buffer.getChannelData(ch);
    let lpState = 0;
    let hpState = 0;
    const lpAlpha = Math.min(0.95, (2 * Math.PI * p.lp) / sr);
    const hpAlpha = Math.max(0.002, (2 * Math.PI * p.hp) / sr);

    for (let i = 0; i < length; i++) {
      const t = i / sr;
      const env = Math.exp(-t * 175);
      // Core dirac + slight room scatter
      let sig = i === 0 ? 1.0 : (rand() * 2 - 1) * 0.03 * env;
      // Add speaker cone & box resonances
      for (let m = 0; m < 3; m++) {
        const phaseOffset = ch * 0.05;
        sig +=
          Math.sin(2 * Math.PI * p.freqs[m] * t + phaseOffset) *
          Math.exp(-t * (p.freqs[m] / p.qs[m])) *
          (m === 0 ? 0.34 : m === 1 ? 0.16 : 0.22);
      }

      // Apply HP then LP speaker roll-off
      hpState += hpAlpha * (sig - hpState);
      const hpOut = sig - hpState;
      lpState += lpAlpha * (hpOut - lpState);
      data[i] = lpState * Math.pow(1 - i / length, 0.7);
    }

    // RMS normalize so switching cabs preserves consistent loudness
    let sumSq = 0;
    for (let i = 0; i < length; i++) sumSq += data[i] * data[i];
    const rms = Math.sqrt(sumSq);
    if (rms > 1e-5) {
      const g = 0.85 / rms;
      for (let i = 0; i < length; i++) data[i] *= g;
    }
  }

  cache.set(key, buffer);
  return buffer;
}
