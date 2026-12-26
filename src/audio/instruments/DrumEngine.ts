import type { DrumKitId, DrumMachineState, DrumPatternId, DrumSoundConfig } from '../../types/studio';
import { clamp } from '../../utils/music';

export const DRUM_PATTERN_IDS: DrumPatternId[] = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];

export const DRUM_KITS: { id: DrumKitId; name: string; color: string; description: string }[] = [
  { id: '808-trap', name: '808 Trap Kit', color: '#F12C18', description: 'Sub-bombo 808 largo, hi-hats nítidos y snare moderno.' },
  { id: 'boom-bap', name: 'Boom Bap', color: '#F59E0B', description: 'Bombo punchy, caja seca y groove clásico hip-hop 90s.' },
  { id: 'lo-fi', name: 'Lo-Fi', color: '#06B6D4', description: 'Batería filtrada cálida con textura vintage de vinilo.' },
  { id: 'acoustic-rock', name: 'Acoustic Rock', color: '#10B981', description: 'Kit acústico con ataque definido y crash brillante.' },
];

export const DEFAULT_DRUM_SOUNDS: DrumSoundConfig[] = [
  { id: 'kick', name: 'Bombo (Kick)', shortName: 'KICK', volume: 1.0, pan: 0, pitch: 0, muted: false, solo: false },
  { id: 'snare', name: 'Caja (Snare)', shortName: 'SNARE', volume: 0.9, pan: 0, pitch: 0, muted: false, solo: false },
  { id: 'hat', name: 'Hi-Hat Cerrado', shortName: 'HH-C', volume: 0.65, pan: -0.18, pitch: 0, muted: false, solo: false },
  { id: 'ohat', name: 'Hi-Hat Abierto', shortName: 'HH-O', volume: 0.58, pan: 0.22, pitch: 0, muted: false, solo: false },
  { id: 'clap', name: 'Palmas (Clap)', shortName: 'CLAP', volume: 0.78, pan: 0.08, pitch: 0, muted: false, solo: false },
  { id: 'rim', name: 'Rim / Perc', shortName: 'RIM', volume: 0.62, pan: -0.25, pitch: 0, muted: false, solo: false },
  { id: 'tom', name: 'Tom', shortName: 'TOM', volume: 0.72, pan: 0.3, pitch: 0, muted: false, solo: false },
  { id: 'crash', name: 'Crash', shortName: 'CRASH', volume: 0.5, pan: -0.3, pitch: 0, muted: false, solo: false },
];

function emptyPattern(): Record<string, boolean[]> {
  const rec: Record<string, boolean[]> = {};
  for (const s of DEFAULT_DRUM_SOUNDS) {
    rec[s.id] = new Array(16).fill(false);
  }
  return rec;
}

export function createDefaultDrumMachine(kit: DrumKitId = '808-trap', withDemoGroove = false): DrumMachineState {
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
    patterns.A.kick = [true, false, false, false, false, false, true, false, false, false, true, false, false, false, false, false];
    patterns.A.snare = [false, false, false, false, true, false, false, false, false, false, false, false, true, false, false, false];
    patterns.A.clap = [false, false, false, false, true, false, false, false, false, false, false, false, true, false, false, false];
    patterns.A.hat = [true, false, true, false, true, false, true, true, true, false, true, false, true, false, true, true];
    patterns.A.ohat = [false, false, false, false, false, false, false, false, false, false, false, false, false, false, true, false];
    patterns.A.rim = [false, false, false, true, false, false, false, false, false, true, false, false, false, false, false, false];

    patterns.B.kick = [true, false, false, false, false, false, true, false, true, false, false, true, false, false, false, false];
    patterns.B.snare = [false, false, false, false, true, false, false, false, false, false, false, false, true, false, false, true];
    patterns.B.hat = [true, true, true, true, true, true, true, false, true, true, true, true, true, true, true, false];
    patterns.B.crash = [true, false, false, false, false, false, false, false, false, false, false, false, false, false, false, false];
  }

  return {
    kit,
    activePattern: 'A',
    sounds: DEFAULT_DRUM_SOUNDS.map((s) => ({ ...s })),
    patterns,
  };
}

// Cached noise buffer per AudioContext
const noiseCache = new WeakMap<BaseAudioContext, AudioBuffer>();

function getNoiseBuffer(ctx: BaseAudioContext): AudioBuffer {
  const existing = noiseCache.get(ctx);
  if (existing) return existing;
  const len = ctx.sampleRate * 1.2;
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

export function triggerDrumSound(
  ctx: BaseAudioContext,
  dest: AudioNode,
  kit: DrumKitId,
  sound: DrumSoundConfig,
  time: number,
  velocity = 1.0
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

  // Lo-fi kit adds subtle softening filter
  let target: AudioNode = outGain;
  let lofiFilter: BiquadFilterNode | null = null;
  if (kit === 'lo-fi') {
    lofiFilter = ctx.createBiquadFilter();
    lofiFilter.type = 'lowpass';
    lofiFilter.frequency.setValueAtTime(3400, t0);
    lofiFilter.connect(outGain);
    target = lofiFilter;
  }

  const cleanupAt = (endSec: number) => {
    if (typeof window !== 'undefined' && !(ctx instanceof OfflineAudioContext)) {
      setTimeout(() => {
        try {
          lofiFilter?.disconnect();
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
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = kit === 'acoustic-rock' ? 'triangle' : 'sine';
      const startF = (kit === '808-trap' ? 165 : kit === 'boom-bap' ? 140 : kit === 'lo-fi' ? 120 : 150) * pitchMul;
      const endF = (kit === '808-trap' ? 42 : kit === 'boom-bap' ? 54 : kit === 'lo-fi' ? 48 : 58) * pitchMul;
      const decay = kit === '808-trap' ? 0.56 : kit === 'boom-bap' ? 0.26 : kit === 'lo-fi' ? 0.28 : 0.24;

      osc.frequency.setValueAtTime(startF, t0);
      osc.frequency.exponentialRampToValueAtTime(Math.max(25, endF), t0 + (kit === '808-trap' ? 0.09 : 0.055));
      env.gain.setValueAtTime(0.001, t0);
      env.gain.linearRampToValueAtTime(0.95, t0 + 0.004);
      env.gain.exponentialRampToValueAtTime(0.001, t0 + decay);

      osc.connect(env);
      env.connect(target);
      osc.start(t0);
      osc.stop(t0 + decay + 0.04);
      cleanupAt(t0 + decay + 0.05);
      break;
    }

    case 'snare': {
      const noise = ctx.createBufferSource();
      noise.buffer = getNoiseBuffer(ctx);
      const hp = ctx.createBiquadFilter();
      hp.type = kit === 'boom-bap' ? 'bandpass' : 'highpass';
      hp.frequency.setValueAtTime((kit === 'lo-fi' ? 1200 : 1650) * pitchMul, t0);
      const nEnv = ctx.createGain();
      const nDur = kit === 'acoustic-rock' ? 0.22 : kit === '808-trap' ? 0.16 : 0.18;
      nEnv.gain.setValueAtTime(0.62, t0);
      nEnv.gain.exponentialRampToValueAtTime(0.001, t0 + nDur);
      noise.connect(hp);
      hp.connect(nEnv);
      nEnv.connect(target);
      noise.start(t0);
      noise.stop(t0 + nDur + 0.02);

      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      const bodyF = (kit === 'boom-bap' ? 190 : 220) * pitchMul;
      osc.frequency.setValueAtTime(bodyF, t0);
      osc.frequency.exponentialRampToValueAtTime(bodyF * 0.55, t0 + 0.09);
      const oEnv = ctx.createGain();
      oEnv.gain.setValueAtTime(0.55, t0);
      oEnv.gain.exponentialRampToValueAtTime(0.001, t0 + 0.11);
      osc.connect(oEnv);
      oEnv.connect(target);
      osc.start(t0);
      osc.stop(t0 + 0.14);
      cleanupAt(t0 + nDur + 0.04);
      break;
    }

    case 'hat':
    case 'ohat': {
      const isOpen = sound.id === 'ohat';
      const dur = isOpen ? (kit === 'acoustic-rock' ? 0.42 : 0.3) : kit === '808-trap' ? 0.055 : 0.075;
      const noise = ctx.createBufferSource();
      noise.buffer = getNoiseBuffer(ctx);
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime((kit === 'lo-fi' ? 5200 : 7600) * pitchMul, t0);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(9800 * pitchMul, t0);
      bp.Q.value = 1.1;
      const env = ctx.createGain();
      env.gain.setValueAtTime(isOpen ? 0.38 : 0.42, t0);
      env.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
      noise.connect(hp);
      hp.connect(bp);
      bp.connect(env);
      env.connect(target);
      noise.start(t0);
      noise.stop(t0 + dur + 0.02);
      cleanupAt(t0 + dur + 0.04);
      break;
    }

    case 'clap': {
      const offsets = [0, 0.011, 0.023, 0.036];
      for (let k = 0; k < offsets.length; k++) {
        const s = ctx.createBufferSource();
        s.buffer = getNoiseBuffer(ctx);
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(1450 * pitchMul, t0 + offsets[k]);
        bp.Q.value = 1.8;
        const g = ctx.createGain();
        const isTail = k === offsets.length - 1;
        const dur = isTail ? 0.21 : 0.028;
        g.gain.setValueAtTime(isTail ? 0.65 : 0.42, t0 + offsets[k]);
        g.gain.exponentialRampToValueAtTime(0.001, t0 + offsets[k] + dur);
        s.connect(bp);
        bp.connect(g);
        g.connect(target);
        s.start(t0 + offsets[k]);
        s.stop(t0 + offsets[k] + dur + 0.01);
      }
      cleanupAt(t0 + 0.28);
      break;
    }

    case 'rim': {
      const osc = ctx.createOscillator();
      osc.type = 'square';
      osc.frequency.setValueAtTime((kit === '808-trap' ? 840 : 620) * pitchMul, t0);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1600 * pitchMul, t0);
      bp.Q.value = 3.2;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.5, t0);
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
      osc.frequency.setValueAtTime(185 * pitchMul, t0);
      osc.frequency.exponentialRampToValueAtTime(86 * pitchMul, t0 + 0.16);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.7, t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.24);
      osc.connect(g);
      g.connect(target);
      osc.start(t0);
      osc.stop(t0 + 0.28);
      cleanupAt(t0 + 0.3);
      break;
    }

    case 'crash': {
      const dur = 0.85;
      const noise = ctx.createBufferSource();
      noise.buffer = getNoiseBuffer(ctx);
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(4200 * pitchMul, t0);
      const env = ctx.createGain();
      env.gain.setValueAtTime(0.35, t0);
      env.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
      noise.connect(hp);
      hp.connect(env);
      env.connect(target);
      noise.start(t0);
      noise.stop(t0 + dur + 0.04);
      cleanupAt(t0 + dur + 0.06);
      break;
    }
  }
}
