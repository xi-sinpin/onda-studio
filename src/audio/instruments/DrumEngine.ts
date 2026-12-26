import type {
  DrumKitId,
  DrumMachineState,
  DrumPatternId,
  DrumSoundConfig,
  KickStyleId,
} from '../../types/studio';
import { clamp } from '../../utils/music';

export const DRUM_PATTERN_IDS: DrumPatternId[] = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];

export const DRUM_KITS: { id: DrumKitId; name: string; color: string; description: string }[] = [
  { id: '808-trap', name: '808 Trap Kit', color: '#F12C18', description: 'Spinz 808 largo, hi-hats metálicos nítidos y snare filoso.' },
  { id: 'drill-uk', name: 'UK / NY Drill', color: '#EC4899', description: 'Kick clipeado agresivo, snare seco y hats sincopados.' },
  { id: 'reggaeton', name: 'Reggaeton / Dembow', color: '#F97316', description: 'Bombo apretado con pegada media y caja dembow clásica.' },
  { id: 'rkt-turreo', name: 'RKT / Turreo', color: '#EF4444', description: 'Bombo seco súper contundente, rim filoso y energía de pista.' },
  { id: 'boom-bap', name: 'Boom Bap 90s', color: '#F59E0B', description: 'Bombo MPC con cuerpo, caja polvorienta y groove clásico.' },
  { id: 'house-909', name: 'House / Club 909', color: '#3B82F6', description: 'Four-on-the-floor 909 con pegada, clap estéreo y open hat.' },
  { id: 'lo-fi', name: 'Lo-Fi Vinyl', color: '#06B6D4', description: 'Batería filtrada cálida con textura analógica y menos brillo.' },
  { id: 'acoustic-rock', name: 'Acoustic Studio', color: '#10B981', description: 'Kit acústico natural con ataque de mazo y crash brillante.' },
];

export const KICK_STYLES: { id: KickStyleId; name: string; tag: string; color: string }[] = [
  { id: 'spinz-808', name: 'Spinz 808', tag: 'Trap Largo', color: '#F12C18' },
  { id: 'punchy-trap', name: 'Punchy Trap', tag: 'Corto + Pegada', color: '#FB7185' },
  { id: 'drill-clip', name: 'Drill Clip', tag: 'Saturado', color: '#EC4899' },
  { id: 'dembow-tight', name: 'Dembow Tight', tag: 'Reggaeton', color: '#F97316' },
  { id: 'rkt-seco', name: 'RKT Seco', tag: 'Turreo', color: '#EF4444' },
  { id: 'sub-deep', name: 'Sub Deep', tag: 'Grave Puro', color: '#06B6D4' },
  { id: 'boom-bap-mpc', name: 'Boom Bap MPC', tag: '90s Warm', color: '#F59E0B' },
  { id: 'club-909', name: 'Club 909', tag: 'House/EDM', color: '#3B82F6' },
  { id: 'phonk-dist', name: 'Phonk Dist', tag: 'Drive Alto', color: '#E11D48' },
  { id: 'acoustic-studio', name: 'Acústico', tag: 'Estudio', color: '#10B981' },
];

export const KIT_DEFAULT_KICK: Record<DrumKitId, KickStyleId> = {
  '808-trap': 'spinz-808',
  'drill-uk': 'drill-clip',
  reggaeton: 'dembow-tight',
  'rkt-turreo': 'rkt-seco',
  'boom-bap': 'boom-bap-mpc',
  'house-909': 'club-909',
  'lo-fi': 'sub-deep',
  'acoustic-rock': 'acoustic-studio',
};

export interface DrumGroovePreset {
  id: string;
  name: string;
  recommendedKit: DrumKitId;
  pattern: Record<string, boolean[]>;
}

const r = (steps: number[]): boolean[] => {
  const arr = new Array(16).fill(false);
  for (const s of steps) {
    if (s >= 0 && s < 16) arr[s] = true;
  }
  return arr;
};

export const DRUM_GROOVE_PRESETS: DrumGroovePreset[] = [
  {
    id: 'trap-808',
    name: 'Trap 808',
    recommendedKit: '808-trap',
    pattern: {
      kick: r([0, 6, 10]),
      snare: r([4, 12]),
      clap: r([4, 12]),
      hat: r([0, 2, 4, 6, 7, 8, 10, 11, 12, 14, 15]),
      ohat: r([14]),
      rim: r([3, 9]),
    },
  },
  {
    id: 'reggaeton-dembow',
    name: 'Reggaeton / Dembow',
    recommendedKit: 'reggaeton',
    pattern: {
      kick: r([0, 4, 8, 12]),
      snare: r([3, 6, 11, 14]),
      rim: r([3, 6, 11, 14]),
      hat: r([0, 2, 4, 6, 8, 10, 12, 14]),
      clap: r([6, 14]),
    },
  },
  {
    id: 'rkt-turreo',
    name: 'RKT / Turreo',
    recommendedKit: 'rkt-turreo',
    pattern: {
      kick: r([0, 4, 8, 12, 15]),
      snare: r([3, 6, 11, 14]),
      rim: r([2, 6, 10, 14]),
      clap: r([4, 12]),
      hat: r([0, 2, 4, 6, 8, 10, 12, 14]),
      ohat: r([2, 10]),
    },
  },
  {
    id: 'drill-uk',
    name: 'Drill UK',
    recommendedKit: 'drill-uk',
    pattern: {
      kick: r([0, 10, 13]),
      snare: r([4, 14]),
      hat: r([0, 3, 6, 8, 11, 14]),
      ohat: r([15]),
      rim: r([7]),
    },
  },
  {
    id: 'boom-bap-90s',
    name: 'Boom Bap 90s',
    recommendedKit: 'boom-bap',
    pattern: {
      kick: r([0, 7, 10]),
      snare: r([4, 12]),
      hat: r([0, 2, 4, 6, 8, 10, 12, 14]),
      ohat: r([14]),
    },
  },
  {
    id: 'house-4x4',
    name: 'House 4×4',
    recommendedKit: 'house-909',
    pattern: {
      kick: r([0, 4, 8, 12]),
      clap: r([4, 12]),
      hat: r([0, 2, 4, 6, 8, 10, 12, 14]),
      ohat: r([2, 6, 10, 14]),
      rim: r([7, 15]),
    },
  },
];

export const DEFAULT_DRUM_SOUNDS: DrumSoundConfig[] = [
  { id: 'kick', name: 'Bombo (Kick)', shortName: 'KICK', volume: 1.05, pan: 0, pitch: 0, muted: false, solo: false },
  { id: 'snare', name: 'Caja (Snare)', shortName: 'SNARE', volume: 0.92, pan: 0, pitch: 0, muted: false, solo: false },
  { id: 'hat', name: 'Hi-Hat Cerrado', shortName: 'HH-C', volume: 0.62, pan: -0.18, pitch: 0, muted: false, solo: false },
  { id: 'ohat', name: 'Hi-Hat Abierto', shortName: 'HH-O', volume: 0.56, pan: 0.22, pitch: 0, muted: false, solo: false },
  { id: 'clap', name: 'Palmas (Clap)', shortName: 'CLAP', volume: 0.8, pan: 0.06, pitch: 0, muted: false, solo: false },
  { id: 'rim', name: 'Rim / Perc', shortName: 'RIM', volume: 0.68, pan: -0.22, pitch: 0, muted: false, solo: false },
  { id: 'tom', name: 'Tom', shortName: 'TOM', volume: 0.74, pan: 0.28, pitch: 0, muted: false, solo: false },
  { id: 'crash', name: 'Crash', shortName: 'CRASH', volume: 0.48, pan: -0.3, pitch: 0, muted: false, solo: false },
];

function emptyPattern(): Record<string, boolean[]> {
  const rec: Record<string, boolean[]> = {};
  for (const s of DEFAULT_DRUM_SOUNDS) {
    rec[s.id] = new Array(16).fill(false);
  }
  return rec;
}

export function createDefaultDrumMachine(
  kit: DrumKitId = '808-trap',
  withDemoGroove = false
): DrumMachineState {
  const patterns: Record<DrumPatternId, Record<string, boolean[]>> = {
    A: emptyPattern(),
    B: emptyPattern(),
    C: emptyPattern(),
    D: emptyPattern(),
    E: emptyPattern(),
    F: emptyPattern(),
    G: emptyPattern(),
    H: emptyPattern(),
  };

  if (withDemoGroove) {
    patterns.A.kick = r([0, 6, 10]);
    patterns.A.snare = r([4, 12]);
    patterns.A.clap = r([4, 12]);
    patterns.A.hat = r([0, 2, 4, 6, 7, 8, 10, 12, 14, 15]);
    patterns.A.ohat = r([14]);
    patterns.A.rim = r([3, 9]);

    patterns.B.kick = r([0, 6, 8, 11]);
    patterns.B.snare = r([4, 12, 15]);
    patterns.B.hat = r([0, 1, 2, 3, 4, 5, 6, 8, 9, 10, 11, 12, 13, 14]);
    patterns.B.crash = r([0]);
  }

  return {
    kit,
    kickStyle: KIT_DEFAULT_KICK[kit],
    activePattern: 'A',
    sounds: DEFAULT_DRUM_SOUNDS.map((s) => ({ ...s })),
    patterns,
  };
}

// Cached noise buffer & waveshaper drive curves
const noiseCache = new WeakMap<BaseAudioContext, AudioBuffer>();
const driveCurves = new Map<number, Float32Array<ArrayBuffer>>();

function getNoiseBuffer(ctx: BaseAudioContext): AudioBuffer {
  const existing = noiseCache.get(ctx);
  if (existing) return existing;
  const len = ctx.sampleRate * 1.4;
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  let seed = 4219;
  for (let i = 0; i < len; i++) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    d[i] = (seed / 0xffffffff) * 2 - 1;
  }
  noiseCache.set(ctx, buf);
  return buf;
}

function getDriveCurve(amount: number): Float32Array<ArrayBuffer> {
  const key = Math.round(amount * 10);
  const cached = driveCurves.get(key);
  if (cached) return cached;
  const n = 512;
  const ab = new ArrayBuffer(n * 4);
  const curve = new Float32Array(ab);
  const norm = Math.tanh(amount);
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 2 - 1;
    curve[i] = norm > 1e-4 ? Math.tanh(x * amount) / norm : x;
  }
  driveCurves.set(key, curve);
  return curve;
}

interface KickProfile {
  startF: number;
  midF: number;
  endF: number;
  dropMs: number;
  midMs: number;
  decay: number;
  drive: number;
  clickHz: number;
  clickGain: number;
  clickDur: number;
  gain: number;
  oscType: OscillatorType;
}

const KICK_PROFILES: Record<KickStyleId, KickProfile> = {
  'spinz-808': {
    startF: 210, midF: 68, endF: 40, midMs: 0.022, dropMs: 0.11, decay: 0.72,
    drive: 2.1, clickHz: 2400, clickGain: 0.24, clickDur: 0.014, gain: 0.98, oscType: 'sine',
  },
  'punchy-trap': {
    startF: 260, midF: 90, endF: 50, midMs: 0.015, dropMs: 0.068, decay: 0.28,
    drive: 2.4, clickHz: 3200, clickGain: 0.34, clickDur: 0.014, gain: 0.98, oscType: 'sine',
  },
  'drill-clip': {
    startF: 280, midF: 85, endF: 45, midMs: 0.014, dropMs: 0.072, decay: 0.36,
    drive: 4.8, clickHz: 3800, clickGain: 0.38, clickDur: 0.015, gain: 0.92, oscType: 'sine',
  },
  'dembow-tight': {
    startF: 235, midF: 96, endF: 58, midMs: 0.012, dropMs: 0.052, decay: 0.19,
    drive: 2.6, clickHz: 2900, clickGain: 0.38, clickDur: 0.014, gain: 1.0, oscType: 'sine',
  },
  'rkt-seco': {
    startF: 295, midF: 108, endF: 62, midMs: 0.01, dropMs: 0.044, decay: 0.17,
    drive: 3.4, clickHz: 3600, clickGain: 0.44, clickDur: 0.012, gain: 0.98, oscType: 'triangle',
  },
  'sub-deep': {
    startF: 145, midF: 58, endF: 36, midMs: 0.028, dropMs: 0.12, decay: 0.68,
    drive: 1.3, clickHz: 1100, clickGain: 0.14, clickDur: 0.016, gain: 0.98, oscType: 'sine',
  },
  'boom-bap-mpc': {
    startF: 195, midF: 82, endF: 52, midMs: 0.018, dropMs: 0.062, decay: 0.25,
    drive: 2.5, clickHz: 2100, clickGain: 0.32, clickDur: 0.018, gain: 0.96, oscType: 'sine',
  },
  'club-909': {
    startF: 265, midF: 94, endF: 52, midMs: 0.013, dropMs: 0.058, decay: 0.31,
    drive: 2.9, clickHz: 3400, clickGain: 0.38, clickDur: 0.013, gain: 0.96, oscType: 'sine',
  },
  'phonk-dist': {
    startF: 245, midF: 80, endF: 44, midMs: 0.016, dropMs: 0.075, decay: 0.44,
    drive: 6.2, clickHz: 2800, clickGain: 0.42, clickDur: 0.016, gain: 0.85, oscType: 'sawtooth',
  },
  'acoustic-studio': {
    startF: 175, midF: 78, endF: 56, midMs: 0.014, dropMs: 0.05, decay: 0.22,
    drive: 1.5, clickHz: 2600, clickGain: 0.36, clickDur: 0.018, gain: 0.95, oscType: 'triangle',
  },
};

const TR808_HAT_FREQS = [205.3, 304.4, 369.6, 522.7, 540.0, 800.0];

export function triggerDrumSound(
  ctx: BaseAudioContext,
  dest: AudioNode,
  kit: DrumKitId,
  sound: DrumSoundConfig,
  time: number,
  velocity = 1.0,
  kickStyleOverride?: KickStyleId
): void {
  const t0 = Math.max(ctx.currentTime, time);
  const pitchMul = Math.pow(2, clamp(sound.pitch, -12, 12) / 12);
  const vol = clamp(sound.volume * velocity, 0, 1.8);

  const panner = ctx.createStereoPanner();
  panner.pan.setValueAtTime(clamp(sound.pan, -1, 1), t0);
  const outGain = ctx.createGain();
  outGain.gain.setValueAtTime(vol, t0);
  outGain.connect(panner);
  panner.connect(dest);

  // Kit coloring filter (lo-fi softens highs)
  let target: AudioNode = outGain;
  let kitFilter: BiquadFilterNode | null = null;
  if (kit === 'lo-fi') {
    kitFilter = ctx.createBiquadFilter();
    kitFilter.type = 'lowpass';
    kitFilter.frequency.setValueAtTime(3200, t0);
    kitFilter.connect(outGain);
    target = kitFilter;
  }

  const cleanupAt = (endSec: number) => {
    if (typeof window !== 'undefined' && !(ctx instanceof OfflineAudioContext)) {
      setTimeout(() => {
        try {
          kitFilter?.disconnect();
          outGain.disconnect();
          panner.disconnect();
        } catch {
          // ignore
        }
      }, Math.max(80, (endSec - ctx.currentTime + 0.25) * 1000));
    }
  };

  switch (sound.id) {
    case 'kick': {
      const styleId = kickStyleOverride || KIT_DEFAULT_KICK[kit] || 'spinz-808';
      const kp = KICK_PROFILES[styleId];

      // Layer 1: Pitch-swept sub/body oscillator
      const osc = ctx.createOscillator();
      osc.type = kp.oscType;
      osc.frequency.setValueAtTime(kp.startF * pitchMul, t0);
      osc.frequency.exponentialRampToValueAtTime(Math.max(28, kp.midF * pitchMul), t0 + kp.midMs);
      osc.frequency.exponentialRampToValueAtTime(Math.max(24, kp.endF * pitchMul), t0 + kp.dropMs);

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.001, t0);
      env.gain.linearRampToValueAtTime(kp.gain, t0 + 0.003);
      env.gain.exponentialRampToValueAtTime(0.001, t0 + kp.decay);

      // Layer 2: Warm waveshaper drive stage
      const shaper = ctx.createWaveShaper();
      shaper.curve = getDriveCurve(kp.drive);
      if (styleId === 'phonk-dist') {
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(1600, t0);
        osc.connect(env);
        env.connect(shaper);
        shaper.connect(lp);
        lp.connect(target);
      } else {
        osc.connect(env);
        env.connect(shaper);
        shaper.connect(target);
      }

      osc.start(t0);
      osc.stop(t0 + kp.decay + 0.04);

      // Layer 3: Filtered click/beater attack transient so kick cuts through any mix
      const click = ctx.createBufferSource();
      click.buffer = getNoiseBuffer(ctx);
      const clickBp = ctx.createBiquadFilter();
      clickBp.type = 'bandpass';
      clickBp.frequency.setValueAtTime(kp.clickHz * pitchMul, t0);
      clickBp.Q.setValueAtTime(1.8, t0);
      const clickEnv = ctx.createGain();
      clickEnv.gain.setValueAtTime(kp.clickGain, t0);
      clickEnv.gain.exponentialRampToValueAtTime(0.001, t0 + kp.clickDur);
      click.connect(clickBp);
      clickBp.connect(clickEnv);
      clickEnv.connect(target);
      click.start(t0);
      click.stop(t0 + kp.clickDur + 0.01);

      cleanupAt(t0 + kp.decay + 0.08);
      break;
    }

    case 'snare': {
      // 3-layer Snare: tonal shell + dual-band wires + crisp snap click + gentle drive
      const shaper = ctx.createWaveShaper();
      shaper.curve = getDriveCurve(
        kit === 'rkt-turreo' || kit === 'drill-uk' ? 2.6 : kit === 'reggaeton' ? 2.2 : 1.7
      );
      shaper.connect(target);

      const isTight = kit === 'reggaeton' || kit === 'rkt-turreo' || kit === 'drill-uk';
      const nDur = isTight ? 0.13 : kit === 'acoustic-rock' ? 0.24 : kit === '808-trap' ? 0.17 : 0.19;

      const noise = ctx.createBufferSource();
      noise.buffer = getNoiseBuffer(ctx);
      const hp = ctx.createBiquadFilter();
      hp.type = kit === 'boom-bap' ? 'bandpass' : 'highpass';
      hp.frequency.setValueAtTime((kit === 'lo-fi' ? 1200 : isTight ? 1950 : 1650) * pitchMul, t0);
      hp.Q.setValueAtTime(kit === 'boom-bap' ? 0.9 : 0.7, t0);
      const nEnv = ctx.createGain();
      nEnv.gain.setValueAtTime(isTight ? 0.58 : 0.65, t0);
      nEnv.gain.exponentialRampToValueAtTime(0.001, t0 + nDur);
      noise.connect(hp);
      hp.connect(nEnv);
      nEnv.connect(shaper);
      noise.start(t0);
      noise.stop(t0 + nDur + 0.02);

      // Tonal drum shell
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      const bodyF =
        (kit === 'rkt-turreo' ? 265 : kit === 'reggaeton' ? 245 : kit === 'boom-bap' ? 185 : 215) *
        pitchMul;
      osc.frequency.setValueAtTime(bodyF * 1.25, t0);
      osc.frequency.exponentialRampToValueAtTime(bodyF * 0.56, t0 + 0.08);
      const oEnv = ctx.createGain();
      oEnv.gain.setValueAtTime(0.62, t0);
      oEnv.gain.exponentialRampToValueAtTime(0.001, t0 + (isTight ? 0.095 : 0.12));
      osc.connect(oEnv);
      oEnv.connect(shaper);
      osc.start(t0);
      osc.stop(t0 + 0.15);

      // Crisp stick snap transient
      const snap = ctx.createBufferSource();
      snap.buffer = getNoiseBuffer(ctx);
      const snapBp = ctx.createBiquadFilter();
      snapBp.type = 'bandpass';
      snapBp.frequency.setValueAtTime(4200 * pitchMul, t0);
      snapBp.Q.value = 1.6;
      const sEnv = ctx.createGain();
      sEnv.gain.setValueAtTime(0.32, t0);
      sEnv.gain.exponentialRampToValueAtTime(0.001, t0 + 0.014);
      snap.connect(snapBp);
      snapBp.connect(sEnv);
      sEnv.connect(target);
      snap.start(t0);
      snap.stop(t0 + 0.025);

      cleanupAt(t0 + nDur + 0.05);
      break;
    }

    case 'hat':
    case 'ohat': {
      // Authentic TR-808/606 6-oscillator metallic square cluster + crisp air noise
      const isOpen = sound.id === 'ohat';
      const dur = isOpen
        ? kit === 'acoustic-rock'
          ? 0.44
          : kit === 'house-909'
            ? 0.36
            : 0.3
        : kit === '808-trap' || kit === 'drill-uk'
          ? 0.052
          : 0.072;

      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime((kit === 'lo-fi' ? 5000 : 7200) * pitchMul, t0);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(10200 * pitchMul, t0);
      bp.Q.value = 0.9;
      const env = ctx.createGain();
      env.gain.setValueAtTime(isOpen ? 0.36 : 0.42, t0);
      env.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
      hp.connect(bp);
      bp.connect(env);
      env.connect(target);

      const oscGain = ctx.createGain();
      oscGain.gain.setValueAtTime(0.11, t0);
      oscGain.connect(hp);
      for (const baseF of TR808_HAT_FREQS) {
        const sq = ctx.createOscillator();
        sq.type = 'square';
        sq.frequency.setValueAtTime(baseF * pitchMul * (kit === 'house-909' ? 1.12 : 1.0), t0);
        sq.connect(oscGain);
        sq.start(t0);
        sq.stop(t0 + dur + 0.02);
      }

      const noise = ctx.createBufferSource();
      noise.buffer = getNoiseBuffer(ctx);
      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(kit === 'acoustic-rock' ? 0.85 : 0.55, t0);
      noise.connect(nGain);
      nGain.connect(hp);
      noise.start(t0);
      noise.stop(t0 + dur + 0.02);

      cleanupAt(t0 + dur + 0.05);
      break;
    }

    case 'clap': {
      // Multi-tap layered clap with crisp tail + subtle body
      const offsets = [0, 0.01, 0.021, 0.034];
      for (let k = 0; k < offsets.length; k++) {
        const s = ctx.createBufferSource();
        s.buffer = getNoiseBuffer(ctx);
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime((kit === 'house-909' ? 1320 : 1550) * pitchMul, t0 + offsets[k]);
        bp.Q.value = 1.65;
        const g = ctx.createGain();
        const isTail = k === offsets.length - 1;
        const dur = isTail ? (kit === 'house-909' ? 0.28 : 0.21) : 0.026;
        g.gain.setValueAtTime(isTail ? 0.7 : 0.44, t0 + offsets[k]);
        g.gain.exponentialRampToValueAtTime(0.001, t0 + offsets[k] + dur);
        s.connect(bp);
        bp.connect(g);
        g.connect(target);
        s.start(t0 + offsets[k]);
        s.stop(t0 + offsets[k] + dur + 0.01);
      }
      cleanupAt(t0 + 0.34);
      break;
    }

    case 'rim': {
      // Sharp woody / dembow rimshot + click transient
      const osc = ctx.createOscillator();
      osc.type = kit === 'rkt-turreo' || kit === 'reggaeton' ? 'triangle' : 'square';
      const baseF = kit === '808-trap' ? 880 : kit === 'rkt-turreo' ? 960 : kit === 'reggaeton' ? 760 : 620;
      osc.frequency.setValueAtTime(baseF * pitchMul, t0);
      osc.frequency.exponentialRampToValueAtTime(baseF * 0.65 * pitchMul, t0 + 0.028);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1750 * pitchMul, t0);
      bp.Q.value = 2.8;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.62, t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.055);
      osc.connect(bp);
      bp.connect(g);
      g.connect(target);
      osc.start(t0);
      osc.stop(t0 + 0.07);
      cleanupAt(t0 + 0.09);
      break;
    }

    case 'tom': {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(205 * pitchMul, t0);
      osc.frequency.exponentialRampToValueAtTime(84 * pitchMul, t0 + 0.14);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.78, t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.26);
      const sh = ctx.createWaveShaper();
      sh.curve = getDriveCurve(1.6);
      osc.connect(g);
      g.connect(sh);
      sh.connect(target);
      osc.start(t0);
      osc.stop(t0 + 0.29);
      cleanupAt(t0 + 0.31);
      break;
    }

    case 'crash': {
      // Shimmer metallic crash (noise + subtle metallic partials)
      const dur = kit === 'acoustic-rock' ? 1.1 : 0.88;
      const noise = ctx.createBufferSource();
      noise.buffer = getNoiseBuffer(ctx);
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(3800 * pitchMul, t0);
      const pk = ctx.createBiquadFilter();
      pk.type = 'peaking';
      pk.frequency.setValueAtTime(7600 * pitchMul, t0);
      pk.gain.setValueAtTime(3.5, t0);
      const env = ctx.createGain();
      env.gain.setValueAtTime(0.36, t0);
      env.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
      noise.connect(hp);
      hp.connect(pk);
      pk.connect(env);
      env.connect(target);
      noise.start(t0);
      noise.stop(t0 + dur + 0.04);

      cleanupAt(t0 + dur + 0.06);
      break;
    }
  }
}
