import type { InstrumentPresetId, SynthParams } from '../../types/studio';
import { clamp, midiToFreq } from '../../utils/music';

export interface InstrumentPresetMeta {
  id: InstrumentPresetId;
  name: string;
  category: string;
  color: string;
  defaultParams: SynthParams;
}

export const INSTRUMENT_PRESETS: InstrumentPresetMeta[] = [
  {
    id: 'grand-piano',
    name: 'Grand Piano',
    category: 'Teclados',
    color: '#F59E0B',
    defaultParams: { attack: 0.008, release: 0.75, cutoff: 6200, resonance: 0.8 },
  },
  {
    id: 'electric-piano',
    name: 'Electric Piano',
    category: 'Teclados',
    color: '#3B82F6',
    defaultParams: { attack: 0.012, release: 0.85, cutoff: 3400, resonance: 1.2 },
  },
  {
    id: '808-sub-bass',
    name: '808 Sub Bass',
    category: 'Bajo',
    color: '#F12C18',
    defaultParams: { attack: 0.004, release: 0.52, cutoff: 420, resonance: 1.8 },
  },
  {
    id: 'trap-pluck',
    name: 'Trap Pluck',
    category: 'Synth',
    color: '#10B981',
    defaultParams: { attack: 0.003, release: 0.28, cutoff: 4200, resonance: 2.2 },
  },
  {
    id: 'analog-synth-lead',
    name: 'Analog Synth Lead',
    category: 'Synth',
    color: '#EC4899',
    defaultParams: { attack: 0.015, release: 0.34, cutoff: 3800, resonance: 3.4 },
  },
  {
    id: 'pad-atmosferico',
    name: 'Pad Atmosférico',
    category: 'Pads',
    color: '#06B6D4',
    defaultParams: { attack: 0.42, release: 1.45, cutoff: 2100, resonance: 1.1 },
  },
  {
    id: 'acoustic-guitar',
    name: 'Acoustic Guitar',
    category: 'Cuerdas',
    color: '#F97316',
    defaultParams: { attack: 0.004, release: 0.62, cutoff: 4800, resonance: 1.4 },
  },
  {
    id: 'strings',
    name: 'Strings',
    category: 'Orquesta',
    color: '#84CC16',
    defaultParams: { attack: 0.28, release: 1.15, cutoff: 3100, resonance: 0.9 },
  },
];

// Schedule a single polyphonic synth note (works identically on live AudioContext & OfflineAudioContext)
export function scheduleSynthNote(
  ctx: BaseAudioContext,
  dest: AudioNode,
  preset: InstrumentPresetId,
  params: SynthParams,
  midiPitch: number,
  startTime: number,
  durationSec: number,
  velocity = 0.8
): { stopNow: () => void } {
  const freq = midiToFreq(midiPitch);
  const vel = clamp(velocity, 0.05, 1);
  const att = clamp(params.attack, 0.002, 2.5);
  const rel = clamp(params.release, 0.03, 4.0);
  const cutoff = clamp(params.cutoff, 120, 19000);
  const res = clamp(params.resonance, 0.5, 18);
  const dur = Math.max(0.05, durationSec);
  const t0 = Math.max(ctx.currentTime, startTime);
  const tOff = t0 + dur;
  const tEnd = tOff + rel + 0.05;

  const env = ctx.createGain();
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(cutoff, t0);
  filter.Q.setValueAtTime(res, t0);

  filter.connect(env);
  env.connect(dest);

  const oscs: OscillatorNode[] = [];
  const auxNodes: AudioNode[] = [];

  const registerOsc = (
    type: OscillatorType,
    f: number,
    detune = 0,
    gainVal = 0.35
  ): OscillatorNode => {
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(f, t0);
    if (detune) osc.detune.setValueAtTime(detune, t0);
    const g = ctx.createGain();
    g.gain.setValueAtTime(gainVal, t0);
    osc.connect(g);
    g.connect(filter);
    osc.start(t0);
    osc.stop(tEnd);
    oscs.push(osc);
    auxNodes.push(g);
    return osc;
  };

  let peakGain = 0.42 * vel;

  switch (preset) {
    case 'grand-piano': {
      registerOsc('triangle', freq, -3, 0.45);
      registerOsc('sine', freq * 2, 2, 0.22);
      registerOsc('sawtooth', freq, 3, 0.14);
      filter.frequency.setValueAtTime(Math.min(14000, cutoff * 1.45), t0);
      filter.frequency.exponentialRampToValueAtTime(Math.max(400, cutoff * 0.42), t0 + 0.85);
      env.gain.setValueAtTime(0.0001, t0);
      env.gain.linearRampToValueAtTime(peakGain, t0 + att);
      env.gain.exponentialRampToValueAtTime(Math.max(0.001, peakGain * 0.26), t0 + Math.max(0.3, dur));
      env.gain.setTargetAtTime(0.0001, tOff, rel * 0.32);
      break;
    }

    case 'electric-piano': {
      // FM electric tine chime + warm sine body
      const carrier = ctx.createOscillator();
      carrier.type = 'sine';
      carrier.frequency.setValueAtTime(freq, t0);
      const mod = ctx.createOscillator();
      mod.type = 'sine';
      mod.frequency.setValueAtTime(freq * 14, t0);
      const modGain = ctx.createGain();
      modGain.gain.setValueAtTime(freq * 0.45 * vel, t0);
      modGain.gain.exponentialRampToValueAtTime(1, t0 + 0.18);
      mod.connect(modGain);
      modGain.connect(carrier.frequency);
      const g1 = ctx.createGain();
      g1.gain.value = 0.55;
      carrier.connect(g1);
      g1.connect(filter);
      carrier.start(t0);
      mod.start(t0);
      carrier.stop(tEnd);
      mod.stop(tEnd);
      oscs.push(carrier, mod);
      auxNodes.push(modGain, g1);

      registerOsc('triangle', freq * 2, 4, 0.1);
      peakGain = 0.44 * vel;
      env.gain.setValueAtTime(0.0001, t0);
      env.gain.linearRampToValueAtTime(peakGain, t0 + att);
      env.gain.exponentialRampToValueAtTime(Math.max(0.001, peakGain * 0.42), t0 + dur);
      env.gain.setTargetAtTime(0.0001, tOff, rel * 0.35);
      break;
    }

    case '808-sub-bass': {
      const sub = registerOsc('sine', freq * 2.2, 0, 0.72);
      sub.frequency.exponentialRampToValueAtTime(freq, t0 + 0.055);
      const warm = registerOsc('triangle', freq, 0, 0.18);
      warm.frequency.setValueAtTime(freq, t0);
      peakGain = 0.68 * vel;
      env.gain.setValueAtTime(0.0001, t0);
      env.gain.linearRampToValueAtTime(peakGain, t0 + Math.min(0.015, att));
      env.gain.exponentialRampToValueAtTime(Math.max(0.001, peakGain * 0.65), t0 + dur);
      env.gain.setTargetAtTime(0.0001, tOff, rel * 0.35);
      break;
    }

    case 'trap-pluck': {
      registerOsc('sawtooth', freq, -6, 0.32);
      registerOsc('triangle', freq * 2, 6, 0.25);
      filter.frequency.setValueAtTime(Math.min(16000, cutoff * 1.9), t0);
      filter.frequency.exponentialRampToValueAtTime(Math.max(220, cutoff * 0.18), t0 + 0.18);
      peakGain = 0.38 * vel;
      env.gain.setValueAtTime(0.0001, t0);
      env.gain.linearRampToValueAtTime(peakGain, t0 + Math.min(0.01, att));
      env.gain.exponentialRampToValueAtTime(0.001, t0 + Math.max(0.18, dur * 0.85));
      env.gain.setTargetAtTime(0.0001, tOff, rel * 0.25);
      break;
    }

    case 'analog-synth-lead': {
      registerOsc('sawtooth', freq, -9, 0.26);
      registerOsc('sawtooth', freq, 9, 0.26);
      registerOsc('square', freq * 0.5, 0, 0.14);
      filter.frequency.setValueAtTime(Math.max(240, cutoff * 0.4), t0);
      filter.frequency.exponentialRampToValueAtTime(cutoff, t0 + Math.min(0.08, att + 0.04));
      peakGain = 0.36 * vel;
      env.gain.setValueAtTime(0.0001, t0);
      env.gain.linearRampToValueAtTime(peakGain, t0 + att);
      env.gain.setValueAtTime(peakGain * 0.82, tOff);
      env.gain.setTargetAtTime(0.0001, tOff, rel * 0.28);
      break;
    }

    case 'pad-atmosferico': {
      registerOsc('sawtooth', freq, -12, 0.16);
      registerOsc('sawtooth', freq, 12, 0.16);
      registerOsc('triangle', freq * 0.5, 0, 0.22);
      registerOsc('sine', freq * 2, 5, 0.08);
      peakGain = 0.3 * vel;
      env.gain.setValueAtTime(0.0001, t0);
      env.gain.linearRampToValueAtTime(peakGain, t0 + att);
      env.gain.setValueAtTime(peakGain * 0.88, Math.max(t0 + att, tOff));
      env.gain.setTargetAtTime(0.0001, tOff, rel * 0.38);
      break;
    }

    case 'acoustic-guitar': {
      // Plucked harmonic stack + body decay
      registerOsc('sawtooth', freq, -2, 0.28);
      registerOsc('triangle', freq, 2, 0.34);
      registerOsc('sine', freq * 3, 0, 0.09);
      filter.frequency.setValueAtTime(Math.min(12000, cutoff * 1.5), t0);
      filter.frequency.exponentialRampToValueAtTime(Math.max(350, cutoff * 0.22), t0 + 0.32);
      peakGain = 0.42 * vel;
      env.gain.setValueAtTime(0.0001, t0);
      env.gain.linearRampToValueAtTime(peakGain, t0 + Math.min(0.008, att));
      env.gain.exponentialRampToValueAtTime(Math.max(0.001, peakGain * 0.2), t0 + Math.max(0.25, dur));
      env.gain.setTargetAtTime(0.0001, tOff, rel * 0.3);
      break;
    }

    case 'strings': {
      // Ensemble detuned saws with vibrato-like chorus
      registerOsc('sawtooth', freq, -14, 0.15);
      registerOsc('sawtooth', freq, 0, 0.15);
      registerOsc('sawtooth', freq, 14, 0.15);
      registerOsc('triangle', freq * 2, 5, 0.06);
      peakGain = 0.32 * vel;
      env.gain.setValueAtTime(0.0001, t0);
      env.gain.linearRampToValueAtTime(peakGain, t0 + att);
      env.gain.setValueAtTime(peakGain * 0.9, Math.max(t0 + att, tOff));
      env.gain.setTargetAtTime(0.0001, tOff, rel * 0.36);
      break;
    }
  }

  // Cleanup when finished on live context
  if (typeof window !== 'undefined' && !(ctx instanceof OfflineAudioContext)) {
    const ms = Math.max(50, (tEnd - ctx.currentTime + 0.5) * 1000);
    setTimeout(() => {
      try {
        filter.disconnect();
        env.disconnect();
        auxNodes.forEach((n) => n.disconnect());
      } catch {
        // ignore
      }
    }, ms);
  }

  return {
    stopNow: () => {
      try {
        const now = ctx.currentTime;
        env.gain.cancelScheduledValues(now);
        env.gain.setTargetAtTime(0.0001, now, 0.045);
        oscs.forEach((o) => {
          try {
            o.stop(now + 0.18);
          } catch {
            // already stopped
          }
        });
      } catch {
        // ignore
      }
    },
  };
}
