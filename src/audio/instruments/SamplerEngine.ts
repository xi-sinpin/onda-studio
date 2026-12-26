import type { SamplerPad } from '../../types/studio';
import { clamp, uid } from '../../utils/music';
import { audioBufferRegistry } from '../AudioBufferRegistry';

const PAD_COLORS = [
  '#F12C18', '#F97316', '#F59E0B', '#EAB308',
  '#84CC16', '#10B981', '#14B8A6', '#06B6D4',
  '#0EA5E9', '#3B82F6', '#6366F1', '#8B5CF6',
  '#D946EF', '#EC4899', '#F43F5E', '#FB7185',
];

const DEFAULT_PAD_LABELS = [
  'Kick 1', 'Snare 1', 'Hi-Hat', 'Clap',
  '808 Sub', 'Rim', 'Open HH', 'Crash',
  'Chord C', 'Chord G', 'Pluck 1', 'Pluck 2',
  'FX Riser', 'Vocal Chop', 'Tom Low', 'Tom High',
];

export function createDefaultSamplerPads(): SamplerPad[] {
  return Array.from({ length: 16 }, (_, index) => ({
    index,
    name: DEFAULT_PAD_LABELS[index] || `Pad ${index + 1}`,
    color: PAD_COLORS[index % PAD_COLORS.length],
    audioBufferId: null,
    startNorm: 0,
    endNorm: 1,
    pitch: 0,
    volume: 1.0,
    pan: 0,
    mode: 'one-shot',
    reversed: false,
  }));
}

export interface ActiveSamplerVoice {
  stop: () => void;
}

export function triggerSamplerPad(
  ctx: BaseAudioContext,
  dest: AudioNode,
  pad: SamplerPad,
  startTime: number,
  durationSec?: number,
  velocity = 1.0
): ActiveSamplerVoice | null {
  if (!pad.audioBufferId) return null;
  const buffer = pad.reversed
    ? audioBufferRegistry.getReversed(ctx, pad.audioBufferId)
    : audioBufferRegistry.get(pad.audioBufferId);
  if (!buffer) return null;

  const t0 = Math.max(ctx.currentTime, startTime);
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  src.playbackRate.setValueAtTime(Math.pow(2, clamp(pad.pitch, -12, 12) / 12), t0);

  const startOffset = clamp(pad.startNorm, 0, 0.99) * buffer.duration;
  const endOffset = clamp(pad.endNorm, clamp(pad.startNorm, 0, 0.98) + 0.01, 1) * buffer.duration;
  const sliceLen = Math.max(0.02, endOffset - startOffset);

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(clamp(pad.volume * velocity, 0, 1.8), t0);
  const panner = ctx.createStereoPanner();
  panner.pan.setValueAtTime(clamp(pad.pan, -1, 1), t0);

  src.connect(gain);
  gain.connect(panner);
  panner.connect(dest);

  if (pad.mode === 'loop') {
    src.loop = true;
    src.loopStart = startOffset;
    src.loopEnd = endOffset;
    src.start(t0, startOffset);
    if (durationSec && durationSec > 0) {
      const tOff = t0 + durationSec;
      gain.gain.setTargetAtTime(0.0001, tOff, 0.02);
      src.stop(tOff + 0.12);
    }
  } else if (pad.mode === 'gate') {
    src.start(t0, startOffset, sliceLen);
    if (durationSec && durationSec > 0) {
      const tOff = t0 + Math.min(durationSec, sliceLen);
      gain.gain.setTargetAtTime(0.0001, tOff, 0.02);
      src.stop(tOff + 0.1);
    }
  } else {
    // one-shot
    src.start(t0, startOffset, sliceLen);
  }

  return {
    stop: () => {
      try {
        const now = ctx.currentTime;
        gain.gain.cancelScheduledValues(now);
        gain.gain.setTargetAtTime(0.0001, now, 0.018);
        src.stop(now + 0.09);
      } catch {
        // already stopped
      }
    },
  };
}

// Generates a playable synthesized 16-pad sample kit into AudioBufferRegistry
export function populateDemoSamplerKit(
  ctx: BaseAudioContext,
  pads: SamplerPad[]
): SamplerPad[] {
  const sr = ctx.sampleRate;
  const specs: { name: string; gen: (i: number, dur: number) => number; dur: number }[] = [
    {
      name: 'Kick 808',
      dur: 0.45,
      gen: (i, d) => {
        const t = i / sr;
        const f = 52 + 120 * Math.exp(-t * 24);
        return Math.sin(2 * Math.PI * f * t) * Math.pow(1 - t / d, 2.2) * 0.9;
      },
    },
    {
      name: 'Snare Crisp',
      dur: 0.22,
      gen: (i, d) => {
        const t = i / sr;
        const n = (Math.sin(i * 12.9898) * 43758.5453) % 1;
        const body = Math.sin(2 * Math.PI * 195 * t) * Math.exp(-t * 32);
        return ((n * 2 - 1) * 0.6 + body * 0.55) * Math.pow(1 - t / d, 1.8);
      },
    },
    {
      name: 'Hi-Hat',
      dur: 0.09,
      gen: (i, d) => {
        const t = i / sr;
        const n = Math.sin(i * 91.7 + Math.cos(i * 13.3) * 10);
        return n * Math.pow(1 - t / d, 3.4) * 0.48;
      },
    },
    {
      name: 'Clap Snap',
      dur: 0.25,
      gen: (i, d) => {
        const t = i / sr;
        const n = ((Math.sin(i * 78.233) * 43758.5453) % 1) * 2 - 1;
        const bursts = Math.sin(t * 240) > 0.2 ? 1 : 0.6;
        return n * bursts * Math.pow(1 - t / d, 2.4) * 0.65;
      },
    },
    {
      name: 'Sub C1',
      dur: 0.85,
      gen: (i, d) => {
        const t = i / sr;
        return Math.tanh(Math.sin(2 * Math.PI * 65.4 * t) * 1.4) * Math.min(1, t / 0.01) * Math.pow(1 - t / d, 1.4) * 0.8;
      },
    },
    {
      name: 'Rim Click',
      dur: 0.08,
      gen: (i, d) => {
        const t = i / sr;
        return (Math.sin(2 * Math.PI * 920 * t) + 0.5 * Math.sin(2 * Math.PI * 1840 * t)) * Math.pow(1 - t / d, 4) * 0.5;
      },
    },
    {
      name: 'Hat Open',
      dur: 0.34,
      gen: (i, d) => {
        const t = i / sr;
        const n = ((Math.sin(i * 44.13) * 19412.23) % 1) * 2 - 1;
        return n * Math.pow(1 - t / d, 2.1) * 0.38;
      },
    },
    {
      name: 'Crash Hit',
      dur: 0.9,
      gen: (i, d) => {
        const t = i / sr;
        const n = ((Math.sin(i * 33.7) * 8191.1) % 1) * 2 - 1;
        return n * Math.pow(1 - t / d, 1.6) * 0.34;
      },
    },
    {
      name: 'Cm7 Stab',
      dur: 0.7,
      gen: (i, d) => {
        const t = i / sr;
        const freqs = [261.63, 311.13, 392.0, 466.16];
        let s = 0;
        for (const f of freqs) s += Math.sin(2 * Math.PI * f * t) + 0.25 * Math.sin(4 * Math.PI * f * t);
        return (s / freqs.length) * Math.min(1, t / 0.012) * Math.pow(1 - t / d, 2.0) * 0.65;
      },
    },
    {
      name: 'AbMaj7',
      dur: 0.7,
      gen: (i, d) => {
        const t = i / sr;
        const freqs = [207.65, 261.63, 311.13, 392.0];
        let s = 0;
        for (const f of freqs) s += Math.sin(2 * Math.PI * f * t) + 0.25 * Math.sin(4 * Math.PI * f * t);
        return (s / freqs.length) * Math.min(1, t / 0.012) * Math.pow(1 - t / d, 2.0) * 0.65;
      },
    },
    {
      name: 'Pluck C5',
      dur: 0.35,
      gen: (i, d) => {
        const t = i / sr;
        return (Math.sin(2 * Math.PI * 523.25 * t) + 0.4 * Math.sin(4 * Math.PI * 523.25 * t)) * Math.pow(1 - t / d, 3.2) * 0.58;
      },
    },
    {
      name: 'Pluck G4',
      dur: 0.35,
      gen: (i, d) => {
        const t = i / sr;
        return (Math.sin(2 * Math.PI * 392.0 * t) + 0.4 * Math.sin(4 * Math.PI * 392.0 * t)) * Math.pow(1 - t / d, 3.2) * 0.58;
      },
    },
    {
      name: 'FX Sweep',
      dur: 0.95,
      gen: (i, d) => {
        const t = i / sr;
        const f = 140 + 1800 * (t / d) * (t / d);
        return Math.sin(2 * Math.PI * f * t) * Math.sin((Math.PI * t) / d) * 0.38;
      },
    },
    {
      name: 'Vox Ah',
      dur: 0.5,
      gen: (i, d) => {
        const t = i / sr;
        const s =
          Math.sin(2 * Math.PI * 261.6 * t) * 0.5 +
          Math.sin(2 * Math.PI * 523.2 * t) * 0.25 +
          Math.sin(2 * Math.PI * 784.8 * t) * 0.15;
        return s * Math.sin((Math.PI * t) / d) * 0.65;
      },
    },
    {
      name: 'Tom Low',
      dur: 0.32,
      gen: (i, d) => {
        const t = i / sr;
        const f = 82 + 95 * Math.exp(-t * 16);
        return Math.sin(2 * Math.PI * f * t) * Math.pow(1 - t / d, 2.2) * 0.8;
      },
    },
    {
      name: 'Tom High',
      dur: 0.28,
      gen: (i, d) => {
        const t = i / sr;
        const f = 140 + 120 * Math.exp(-t * 18);
        return Math.sin(2 * Math.PI * f * t) * Math.pow(1 - t / d, 2.4) * 0.72;
      },
    },
  ];

  return pads.map((pad, idx) => {
    const spec = specs[idx];
    const len = Math.floor(spec.dur * sr);
    const buf = ctx.createBuffer(1, len, sr);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = clamp(spec.gen(i, spec.dur), -0.98, 0.98);
    }
    const id = uid('padbuf');
    audioBufferRegistry.set(id, buf);
    return {
      ...pad,
      name: spec.name,
      audioBufferId: id,
      startNorm: 0,
      endNorm: 1,
      reversed: false,
    };
  });
}
