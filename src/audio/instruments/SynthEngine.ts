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
    defaultParams: { attack: 0.006, release: 0.78, cutoff: 8200, resonance: 0.7 },
  },
  {
    id: 'electric-piano',
    name: 'Electric Piano',
    category: 'Teclados',
    color: '#3B82F6',
    defaultParams: { attack: 0.01, release: 0.9, cutoff: 3800, resonance: 1.1 },
  },
  {
    id: 'lofi-piano',
    name: 'Lo-Fi Felt',
    category: 'Teclados',
    color: '#D97706',
    defaultParams: { attack: 0.016, release: 0.95, cutoff: 2100, resonance: 0.9 },
  },
  {
    id: 'dark-bell',
    name: 'Dark Bell',
    category: 'Synth',
    color: '#14B8A6',
    defaultParams: { attack: 0.004, release: 1.35, cutoff: 6400, resonance: 1.5 },
  },
  {
    id: '808-sub-bass',
    name: '808 Sub Bass',
    category: 'Bajo',
    color: '#F12C18',
    defaultParams: { attack: 0.003, release: 0.56, cutoff: 540, resonance: 1.6 },
  },
  {
    id: 'reese-bass',
    name: 'Reese Bass',
    category: 'Bajo',
    color: '#DC2626',
    defaultParams: { attack: 0.018, release: 0.42, cutoff: 680, resonance: 2.2 },
  },
  {
    id: 'trap-pluck',
    name: 'Trap Pluck',
    category: 'Synth',
    color: '#10B981',
    defaultParams: { attack: 0.003, release: 0.32, cutoff: 4800, resonance: 2.0 },
  },
  {
    id: 'analog-synth-lead',
    name: 'Supersaw Lead',
    category: 'Synth',
    color: '#EC4899',
    defaultParams: { attack: 0.012, release: 0.36, cutoff: 4400, resonance: 2.8 },
  },
  {
    id: 'brass-urbano',
    name: 'Brass Urbano',
    category: 'Synth',
    color: '#EAB308',
    defaultParams: { attack: 0.028, release: 0.38, cutoff: 3600, resonance: 1.6 },
  },
  {
    id: 'pad-atmosferico',
    name: 'Pad Atmosférico',
    category: 'Pads',
    color: '#06B6D4',
    defaultParams: { attack: 0.38, release: 1.65, cutoff: 2300, resonance: 1.0 },
  },
  {
    id: 'acoustic-guitar',
    name: 'Acoustic Guitar',
    category: 'Cuerdas',
    color: '#F97316',
    defaultParams: { attack: 0.004, release: 0.68, cutoff: 5200, resonance: 1.2 },
  },
  {
    id: 'strings',
    name: 'Strings Ensemble',
    category: 'Orquesta',
    color: '#84CC16',
    defaultParams: { attack: 0.24, release: 1.25, cutoff: 3400, resonance: 0.8 },
  },
];

// =========================================================================
// Yamaha C5 Salamander Grand Piano (CC-BY 3.0 Alexander Holm) Sample Cache
// =========================================================================
export type GrandPianoStatus = 'idle' | 'loading' | 'ready' | 'fallback';

const SALAMANDER_PRIMARY_BASE = 'https://cdn.jsdelivr.net/gh/Tonejs/audio@master/salamander/';
const SALAMANDER_FALLBACK_BASE = 'https://raw.githubusercontent.com/Tonejs/audio/master/salamander/';

const SALAMANDER_NOTES: { file: string; midi: number }[] = [
  { file: 'C2.mp3', midi: 36 },
  { file: 'Ds2.mp3', midi: 39 },
  { file: 'Fs2.mp3', midi: 42 },
  { file: 'A2.mp3', midi: 45 },
  { file: 'C3.mp3', midi: 48 },
  { file: 'Ds3.mp3', midi: 51 },
  { file: 'Fs3.mp3', midi: 54 },
  { file: 'A3.mp3', midi: 57 },
  { file: 'C4.mp3', midi: 60 },
  { file: 'Ds4.mp3', midi: 63 },
  { file: 'Fs4.mp3', midi: 66 },
  { file: 'A4.mp3', midi: 69 },
  { file: 'C5.mp3', midi: 72 },
  { file: 'Ds5.mp3', midi: 75 },
  { file: 'Fs5.mp3', midi: 78 },
  { file: 'A5.mp3', midi: 81 },
  { file: 'C6.mp3', midi: 84 },
];

const pianoSampleCache = new Map<number, AudioBuffer>();
let pianoStatus: GrandPianoStatus = 'idle';
let pianoLoadPromise: Promise<boolean> | null = null;
const pianoListeners = new Set<(status: GrandPianoStatus) => void>();

function setPianoStatus(next: GrandPianoStatus): void {
  if (pianoStatus === next) return;
  pianoStatus = next;
  pianoListeners.forEach((cb) => cb(next));
}

export function getGrandPianoStatus(): GrandPianoStatus {
  return pianoStatus;
}

export function subscribeGrandPianoStatus(cb: (status: GrandPianoStatus) => void): () => void {
  pianoListeners.add(cb);
  cb(pianoStatus);
  return () => {
    pianoListeners.delete(cb);
  };
}

async function fetchNoteBuffer(ctx: BaseAudioContext, file: string): Promise<AudioBuffer> {
  const urls = [`${SALAMANDER_PRIMARY_BASE}${file}`, `${SALAMANDER_FALLBACK_BASE}${file}`];
  let lastErr: unknown = null;
  for (const url of urls) {
    try {
      const resp = await fetch(url, { mode: 'cors' });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const arr = await resp.arrayBuffer();
      return await ctx.decodeAudioData(arr);
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr ?? new Error(`Failed loading ${file}`);
}

export async function preloadGrandPiano(ctx: BaseAudioContext): Promise<boolean> {
  if (pianoSampleCache.size >= 8) {
    setPianoStatus('ready');
    return true;
  }
  if (pianoLoadPromise) return pianoLoadPromise;

  setPianoStatus('loading');
  pianoLoadPromise = (async () => {
    let loaded = 0;
    // Load C4 first so mid-register responds almost instantly, then remaining notes in batches
    const ordered = [
      SALAMANDER_NOTES.find((n) => n.midi === 60)!,
      ...SALAMANDER_NOTES.filter((n) => n.midi !== 60),
    ];

    const batchSize = 5;
    for (let i = 0; i < ordered.length; i += batchSize) {
      const batch = ordered.slice(i, i + batchSize);
      await Promise.all(
        batch.map(async (item) => {
          if (pianoSampleCache.has(item.midi)) {
            loaded++;
            return;
          }
          try {
            const buf = await fetchNoteBuffer(ctx, item.file);
            pianoSampleCache.set(item.midi, buf);
            loaded++;
          } catch {
            // Leave missing note to nearest neighbor fallback
          }
        })
      );
      if (loaded >= 1 && pianoStatus === 'loading' && i >= 0) {
        // Keep status 'loading' until complete so UI badge accurately shows final state
      }
    }

    if (loaded > 0) {
      setPianoStatus('ready');
      return true;
    }
    setPianoStatus('fallback');
    pianoLoadPromise = null;
    return false;
  })();

  return pianoLoadPromise;
}

function getClosestPianoSample(midiPitch: number): { midi: number; buffer: AudioBuffer } | null {
  if (pianoSampleCache.size === 0) return null;
  let bestMidi = 60;
  let bestDist = Infinity;
  let bestBuf: AudioBuffer | null = null;
  for (const [m, buf] of pianoSampleCache.entries()) {
    const d = Math.abs(m - midiPitch);
    if (d < bestDist) {
      bestDist = d;
      bestMidi = m;
      bestBuf = buf;
    }
  }
  return bestBuf ? { midi: bestMidi, buffer: bestBuf } : null;
}

// =========================================================================
// Shared cached soft-clip curve and transient noise buffer
// =========================================================================
const noiseBufCache = new WeakMap<BaseAudioContext, AudioBuffer>();
const softClipCurves = new Map<number, Float32Array<ArrayBuffer>>();

function getNoiseBuffer(ctx: BaseAudioContext): AudioBuffer {
  const existing = noiseBufCache.get(ctx);
  if (existing) return existing;
  const len = Math.floor(ctx.sampleRate * 0.25);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  let seed = 918273;
  for (let i = 0; i < len; i++) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    d[i] = (seed / 0xffffffff) * 2 - 1;
  }
  noiseBufCache.set(ctx, buf);
  return buf;
}

function getSoftClipCurve(drive: number): Float32Array<ArrayBuffer> {
  const key = Math.round(drive * 10);
  const existing = softClipCurves.get(key);
  if (existing) return existing;
  const n = 1024;
  const ab = new ArrayBuffer(n * 4);
  const curve = new Float32Array(ab);
  const norm = Math.tanh(drive);
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 2 - 1;
    curve[i] = norm > 1e-4 ? Math.tanh(x * drive) / norm : x;
  }
  softClipCurves.set(key, curve);
  return curve;
}

function addShortBurst(
  ctx: BaseAudioContext,
  dest: AudioNode,
  t0: number,
  durSec: number,
  filterType: BiquadFilterType,
  freqHz: number,
  q: number,
  gainAmp: number
): AudioNode[] {
  const src = ctx.createBufferSource();
  src.buffer = getNoiseBuffer(ctx);
  const bp = ctx.createBiquadFilter();
  bp.type = filterType;
  bp.frequency.setValueAtTime(freqHz, t0);
  bp.Q.setValueAtTime(q, t0);
  const g = ctx.createGain();
  g.gain.setValueAtTime(Math.max(0.0001, gainAmp), t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + durSec);
  src.connect(bp);
  bp.connect(g);
  g.connect(dest);
  src.start(t0);
  src.stop(t0 + durSec + 0.01);
  return [src, bp, g];
}

// Schedule a single polyphonic synth note (identical on live AudioContext & OfflineAudioContext)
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
  const tEnd = tOff + rel + 0.08;

  // Register-based subtle stereo image for acoustic realism
  const stereoPan = clamp((midiPitch - 60) / 42, -0.45, 0.45);
  const panner = ctx.createStereoPanner();
  panner.pan.setValueAtTime(stereoPan, t0);
  panner.connect(dest);

  const env = ctx.createGain();
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(cutoff, t0);
  filter.Q.setValueAtTime(res, t0);

  filter.connect(env);
  env.connect(panner);

  const oscs: OscillatorNode[] = [];
  const auxNodes: AudioNode[] = [];
  let sampleSrc: AudioBufferSourceNode | null = null;

  const registerOsc = (
    type: OscillatorType,
    f: number,
    detune = 0,
    gainVal = 0.35,
    target: AudioNode = filter,
    pan = 0
  ): OscillatorNode => {
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(f, t0);
    if (detune) osc.detune.setValueAtTime(detune, t0);
    const g = ctx.createGain();
    g.gain.setValueAtTime(gainVal, t0);
    osc.connect(g);
    if (Math.abs(pan) > 0.01) {
      const vp = ctx.createStereoPanner();
      vp.pan.setValueAtTime(clamp(pan, -1, 1), t0);
      g.connect(vp);
      vp.connect(target);
      auxNodes.push(vp);
    } else {
      g.connect(target);
    }
    osc.start(t0);
    osc.stop(tEnd);
    oscs.push(osc);
    auxNodes.push(g);
    return osc;
  };

  let peakGain = 0.44 * vel;

  switch (preset) {
    case 'grand-piano': {
      // Trigger lazy background fetch of real Yamaha C5 Salamander Grand Piano samples
      if (typeof window !== 'undefined' && !(ctx instanceof OfflineAudioContext) && pianoStatus === 'idle') {
        void preloadGrandPiano(ctx);
      }

      const cached = getClosestPianoSample(midiPitch);
      if (cached) {
        const src = ctx.createBufferSource();
        src.buffer = cached.buffer;
        src.playbackRate.setValueAtTime(Math.pow(2, (midiPitch - cached.midi) / 12), t0);
        src.connect(filter);
        const velCutoff = clamp(cutoff * (0.48 + vel * 0.72), 650, 18500);
        filter.frequency.setValueAtTime(velCutoff, t0);
        filter.Q.setValueAtTime(0.65, t0);

        const gLevel = 0.92 * Math.pow(vel, 0.9);
        env.gain.setValueAtTime(0.0001, t0);
        env.gain.linearRampToValueAtTime(gLevel, t0 + Math.min(0.012, att));
        env.gain.setTargetAtTime(0.0001, tOff, Math.max(0.04, rel * 0.28));

        src.start(t0);
        src.stop(Math.min(tEnd + 0.12, t0 + cached.buffer.duration / Math.pow(2, (midiPitch - cached.midi) / 12) + 0.05));
        sampleSrc = src;
        break;
      }

      // Upgraded physical-modeling fallback (5 inharmonic partials + felt hammer + wooden body)
      const bodyEq = ctx.createBiquadFilter();
      bodyEq.type = 'peaking';
      bodyEq.frequency.setValueAtTime(260, t0);
      bodyEq.Q.setValueAtTime(1.1, t0);
      bodyEq.gain.setValueAtTime(3.2, t0);
      bodyEq.connect(filter);
      auxNodes.push(bodyEq);

      const partials = [
        { n: 1, amp: 0.42, det: -2, decay: 1.0, type: 'triangle' as OscillatorType },
        { n: 2, amp: 0.22, det: 2, decay: 0.75, type: 'sine' as OscillatorType },
        { n: 3, amp: 0.12, det: -3, decay: 0.56, type: 'sine' as OscillatorType },
        { n: 4, amp: 0.06, det: 4, decay: 0.42, type: 'sine' as OscillatorType },
        { n: 5, amp: 0.035, det: -4, decay: 0.3, type: 'sine' as OscillatorType },
      ];
      for (const p of partials) {
        const stretch = 1 + 0.0003 * p.n * p.n;
        const osc = ctx.createOscillator();
        osc.type = p.type;
        osc.frequency.setValueAtTime(Math.min(18000, freq * p.n * stretch), t0);
        osc.detune.setValueAtTime(p.det, t0);
        const pg = ctx.createGain();
        pg.gain.setValueAtTime(p.amp, t0);
        pg.gain.exponentialRampToValueAtTime(0.001, t0 + Math.max(0.22, (dur + rel) * p.decay));
        osc.connect(pg);
        pg.connect(bodyEq);
        osc.start(t0);
        osc.stop(tEnd);
        oscs.push(osc);
        auxNodes.push(pg);
      }
      // 18ms felt-hammer strike transient
      auxNodes.push(
        ...addShortBurst(ctx, bodyEq, t0, 0.018, 'bandpass', clamp(freq * 3.8, 900, 5200), 1.4, 0.22 * vel)
      );

      filter.frequency.setValueAtTime(Math.min(15000, cutoff * (0.8 + vel * 0.7)), t0);
      filter.frequency.exponentialRampToValueAtTime(Math.max(420, cutoff * 0.34), t0 + 0.9);
      env.gain.setValueAtTime(0.0001, t0);
      env.gain.linearRampToValueAtTime(0.56 * vel, t0 + att);
      env.gain.exponentialRampToValueAtTime(Math.max(0.001, 0.16 * vel), t0 + Math.max(0.35, dur));
      env.gain.setTargetAtTime(0.0001, tOff, rel * 0.3);
      break;
    }

    case 'lofi-piano': {
      // Muted felt piano with tape wow LFO and soft lowpass warmth
      const wowLfo = ctx.createOscillator();
      wowLfo.type = 'sine';
      wowLfo.frequency.setValueAtTime(0.7 + (midiPitch % 5) * 0.15, t0);
      const wowGain = ctx.createGain();
      wowGain.gain.setValueAtTime(7.5, t0); // ±7.5 cents gentle vinyl pitch drift
      wowLfo.connect(wowGain);
      wowLfo.start(t0);
      wowLfo.stop(tEnd);
      oscs.push(wowLfo);
      auxNodes.push(wowGain);

      const o1 = registerOsc('triangle', freq, -4, 0.44, filter, -0.15);
      const o2 = registerOsc('sine', freq * 2, 3, 0.14, filter, 0.15);
      wowGain.connect(o1.detune);
      wowGain.connect(o2.detune);

      // Soft felt thump transient
      auxNodes.push(...addShortBurst(ctx, filter, t0, 0.025, 'lowpass', 650, 0.9, 0.18 * vel));
      filter.frequency.setValueAtTime(Math.min(4800, cutoff * 1.15), t0);
      filter.frequency.exponentialRampToValueAtTime(Math.max(280, cutoff * 0.42), t0 + 0.75);
      peakGain = 0.5 * vel;
      env.gain.setValueAtTime(0.0001, t0);
      env.gain.linearRampToValueAtTime(peakGain, t0 + Math.max(0.012, att));
      env.gain.exponentialRampToValueAtTime(Math.max(0.001, peakGain * 0.32), t0 + Math.max(0.35, dur));
      env.gain.setTargetAtTime(0.0001, tOff, rel * 0.36);
      break;
    }

    case 'electric-piano': {
      // Classic dual-harmonic FM tine bell + warm sine body + stereo tremolo shimmer
      const trem = ctx.createGain();
      trem.gain.setValueAtTime(0.88, t0);
      const lfo = ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.setValueAtTime(4.2, t0);
      const lfoG = ctx.createGain();
      lfoG.gain.setValueAtTime(0.11, t0);
      lfo.connect(lfoG);
      lfoG.connect(trem.gain);
      trem.connect(filter);
      lfo.start(t0);
      lfo.stop(tEnd);
      oscs.push(lfo);
      auxNodes.push(trem, lfoG);

      const carrier = ctx.createOscillator();
      carrier.type = 'sine';
      carrier.frequency.setValueAtTime(freq, t0);
      const mod = ctx.createOscillator();
      mod.type = 'sine';
      mod.frequency.setValueAtTime(freq * 14, t0);
      const modGain = ctx.createGain();
      modGain.gain.setValueAtTime(freq * 0.55 * vel, t0);
      modGain.gain.exponentialRampToValueAtTime(1.2, t0 + 0.22);
      mod.connect(modGain);
      modGain.connect(carrier.frequency);

      const mod2 = ctx.createOscillator();
      mod2.type = 'sine';
      mod2.frequency.setValueAtTime(freq * 2, t0);
      const mod2Gain = ctx.createGain();
      mod2Gain.gain.setValueAtTime(freq * 0.28 * vel, t0);
      mod2Gain.gain.exponentialRampToValueAtTime(2, t0 + 0.45);
      mod2.connect(mod2Gain);
      mod2Gain.connect(carrier.frequency);

      const g1 = ctx.createGain();
      g1.gain.value = 0.54;
      carrier.connect(g1);
      g1.connect(trem);
      carrier.start(t0);
      mod.start(t0);
      mod2.start(t0);
      carrier.stop(tEnd);
      mod.stop(tEnd);
      mod2.stop(tEnd);
      oscs.push(carrier, mod, mod2);
      auxNodes.push(modGain, mod2Gain, g1);

      registerOsc('triangle', freq * 2, 5, 0.1, trem, 0.28);
      registerOsc('sine', freq * 0.5, -3, 0.12, trem, -0.25);

      peakGain = 0.48 * vel;
      env.gain.setValueAtTime(0.0001, t0);
      env.gain.linearRampToValueAtTime(peakGain, t0 + att);
      env.gain.exponentialRampToValueAtTime(Math.max(0.001, peakGain * 0.45), t0 + dur);
      env.gain.setTargetAtTime(0.0001, tOff, rel * 0.35);
      break;
    }

    case 'dark-bell': {
      // Eerie metallic FM inharmonic bell (2.756x ratio) for dark trap melodies
      const carrier = ctx.createOscillator();
      carrier.type = 'sine';
      carrier.frequency.setValueAtTime(freq, t0);
      const mod = ctx.createOscillator();
      mod.type = 'sine';
      mod.frequency.setValueAtTime(freq * 2.756, t0);
      const modG = ctx.createGain();
      modG.gain.setValueAtTime(freq * 2.2 * vel, t0);
      modG.gain.exponentialRampToValueAtTime(1.5, t0 + 0.72);
      mod.connect(modG);
      modG.connect(carrier.frequency);
      const cg = ctx.createGain();
      cg.gain.value = 0.46;
      carrier.connect(cg);
      cg.connect(filter);
      carrier.start(t0);
      mod.start(t0);
      carrier.stop(tEnd);
      mod.stop(tEnd);
      oscs.push(carrier, mod);
      auxNodes.push(modG, cg);

      registerOsc('sine', freq * 2.003, 6, 0.14, filter, 0.35);
      registerOsc('triangle', freq * 0.5, -4, 0.12, filter, -0.35);

      peakGain = 0.44 * vel;
      env.gain.setValueAtTime(0.0001, t0);
      env.gain.linearRampToValueAtTime(peakGain, t0 + Math.min(0.006, att));
      env.gain.exponentialRampToValueAtTime(0.001, t0 + Math.max(0.65, dur + rel * 0.7));
      env.gain.setTargetAtTime(0.0001, tOff, rel * 0.45);
      break;
    }

    case '808-sub-bass': {
      // Punchy 45ms pitch drop + warm soft-clip waveshaper for audible harmonics on phones
      const shaper = ctx.createWaveShaper();
      shaper.curve = getSoftClipCurve(2.2);
      shaper.oversample = '2x';
      shaper.connect(filter);
      auxNodes.push(shaper);

      const sub = registerOsc('sine', freq * 2.6, 0, 0.72, shaper);
      sub.frequency.exponentialRampToValueAtTime(freq, t0 + 0.045);
      const warm = registerOsc('triangle', freq, 0, 0.22, shaper);
      warm.frequency.setValueAtTime(freq * 1.4, t0);
      warm.frequency.exponentialRampToValueAtTime(freq, t0 + 0.035);

      peakGain = 0.72 * vel;
      filter.frequency.setValueAtTime(Math.min(1800, cutoff * 2.2), t0);
      filter.frequency.exponentialRampToValueAtTime(Math.max(140, cutoff), t0 + 0.11);
      env.gain.setValueAtTime(0.0001, t0);
      env.gain.linearRampToValueAtTime(peakGain, t0 + Math.min(0.01, att));
      env.gain.exponentialRampToValueAtTime(Math.max(0.001, peakGain * 0.65), t0 + dur);
      env.gain.setTargetAtTime(0.0001, tOff, rel * 0.36);
      break;
    }

    case 'reese-bass': {
      // Twin heavily detuned saws through resonant warm LP + soft drive for drill/trap
      const shaper = ctx.createWaveShaper();
      shaper.curve = getSoftClipCurve(2.6);
      shaper.connect(filter);
      auxNodes.push(shaper);

      registerOsc('sawtooth', freq, -18, 0.3, shaper, -0.35);
      registerOsc('sawtooth', freq, 18, 0.3, shaper, 0.35);
      registerOsc('sine', freq * 0.5, 0, 0.36, shaper);

      filter.frequency.setValueAtTime(Math.min(2400, cutoff * 1.8), t0);
      filter.frequency.exponentialRampToValueAtTime(Math.max(160, cutoff), t0 + 0.22);
      peakGain = 0.46 * vel;
      env.gain.setValueAtTime(0.0001, t0);
      env.gain.linearRampToValueAtTime(peakGain, t0 + att);
      env.gain.setValueAtTime(peakGain * 0.85, tOff);
      env.gain.setTargetAtTime(0.0001, tOff, rel * 0.32);
      break;
    }

    case 'trap-pluck': {
      registerOsc('sawtooth', freq, -8, 0.24, filter, -0.32);
      registerOsc('sawtooth', freq, 8, 0.24, filter, 0.32);
      registerOsc('triangle', freq * 2, 4, 0.24, filter, 0);
      filter.frequency.setValueAtTime(Math.min(16500, cutoff * 2.1), t0);
      filter.frequency.exponentialRampToValueAtTime(Math.max(240, cutoff * 0.16), t0 + 0.19);
      peakGain = 0.4 * vel;
      env.gain.setValueAtTime(0.0001, t0);
      env.gain.linearRampToValueAtTime(peakGain, t0 + Math.min(0.008, att));
      env.gain.exponentialRampToValueAtTime(0.001, t0 + Math.max(0.18, dur * 0.85));
      env.gain.setTargetAtTime(0.0001, tOff, rel * 0.26);
      break;
    }

    case 'analog-synth-lead': {
      const shaper = ctx.createWaveShaper();
      shaper.curve = getSoftClipCurve(1.8);
      shaper.connect(filter);
      auxNodes.push(shaper);

      registerOsc('sawtooth', freq, -14, 0.2, shaper, -0.5);
      registerOsc('sawtooth', freq, -5, 0.2, shaper, -0.18);
      registerOsc('sawtooth', freq, 5, 0.2, shaper, 0.18);
      registerOsc('sawtooth', freq, 14, 0.2, shaper, 0.5);
      registerOsc('square', freq * 0.5, 0, 0.15, shaper);

      filter.frequency.setValueAtTime(Math.max(260, cutoff * 0.42), t0);
      filter.frequency.exponentialRampToValueAtTime(cutoff, t0 + Math.min(0.09, att + 0.04));
      peakGain = 0.34 * vel;
      env.gain.setValueAtTime(0.0001, t0);
      env.gain.linearRampToValueAtTime(peakGain, t0 + att);
      env.gain.setValueAtTime(peakGain * 0.84, tOff);
      env.gain.setTargetAtTime(0.0001, tOff, rel * 0.28);
      break;
    }

    case 'brass-urbano': {
      // Punchy layered brass stab with dynamic filter swell
      const shaper = ctx.createWaveShaper();
      shaper.curve = getSoftClipCurve(2.0);
      shaper.connect(filter);
      auxNodes.push(shaper);

      registerOsc('sawtooth', freq, -10, 0.24, shaper, -0.35);
      registerOsc('sawtooth', freq, 0, 0.24, shaper, 0);
      registerOsc('sawtooth', freq, 10, 0.24, shaper, 0.35);
      registerOsc('square', freq * 0.5, 0, 0.16, shaper);

      filter.frequency.setValueAtTime(Math.max(300, cutoff * 0.26), t0);
      filter.frequency.exponentialRampToValueAtTime(Math.min(12000, cutoff * 1.45), t0 + 0.075);
      filter.frequency.exponentialRampToValueAtTime(Math.max(480, cutoff * 0.55), t0 + 0.35);
      peakGain = 0.4 * vel;
      env.gain.setValueAtTime(0.0001, t0);
      env.gain.linearRampToValueAtTime(peakGain, t0 + Math.max(0.02, att));
      env.gain.exponentialRampToValueAtTime(Math.max(0.001, peakGain * 0.72), t0 + Math.max(0.18, dur));
      env.gain.setTargetAtTime(0.0001, tOff, rel * 0.28);
      break;
    }

    case 'pad-atmosferico': {
      // 5-voice wide stereo pad + gentle filter breath LFO
      const lfo = ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.setValueAtTime(0.28, t0);
      const lfoG = ctx.createGain();
      lfoG.gain.setValueAtTime(cutoff * 0.25, t0);
      lfo.connect(lfoG);
      lfoG.connect(filter.frequency);
      lfo.start(t0);
      lfo.stop(tEnd);
      oscs.push(lfo);
      auxNodes.push(lfoG);

      registerOsc('sawtooth', freq, -16, 0.12, filter, -0.6);
      registerOsc('sawtooth', freq, -6, 0.12, filter, -0.2);
      registerOsc('sawtooth', freq, 6, 0.12, filter, 0.2);
      registerOsc('sawtooth', freq, 16, 0.12, filter, 0.6);
      registerOsc('triangle', freq * 0.5, 0, 0.22, filter);
      registerOsc('sine', freq * 2, 5, 0.08, filter);

      peakGain = 0.3 * vel;
      env.gain.setValueAtTime(0.0001, t0);
      env.gain.linearRampToValueAtTime(peakGain, t0 + att);
      env.gain.setValueAtTime(peakGain * 0.88, Math.max(t0 + att, tOff));
      env.gain.setTargetAtTime(0.0001, tOff, rel * 0.4);
      break;
    }

    case 'acoustic-guitar': {
      // Resonant wooden body (115Hz & 280Hz) + plucked burst transient + warm harmonic stack
      const body1 = ctx.createBiquadFilter();
      body1.type = 'peaking';
      body1.frequency.setValueAtTime(115, t0);
      body1.Q.setValueAtTime(2.0, t0);
      body1.gain.setValueAtTime(3.5, t0);
      const body2 = ctx.createBiquadFilter();
      body2.type = 'peaking';
      body2.frequency.setValueAtTime(280, t0);
      body2.Q.setValueAtTime(1.6, t0);
      body2.gain.setValueAtTime(2.5, t0);
      body1.connect(body2);
      body2.connect(filter);
      auxNodes.push(body1, body2);

      registerOsc('sawtooth', freq, -2.5, 0.28, body1, -0.1);
      registerOsc('triangle', freq, 2.5, 0.36, body1, 0.1);
      registerOsc('sine', freq * 3, 0, 0.09, body1);
      auxNodes.push(...addShortBurst(ctx, body1, t0, 0.022, 'bandpass', clamp(freq * 4, 1200, 4800), 1.5, 0.28 * vel));

      filter.frequency.setValueAtTime(Math.min(13000, cutoff * 1.6), t0);
      filter.frequency.exponentialRampToValueAtTime(Math.max(360, cutoff * 0.2), t0 + 0.34);
      peakGain = 0.46 * vel;
      env.gain.setValueAtTime(0.0001, t0);
      env.gain.linearRampToValueAtTime(peakGain, t0 + Math.min(0.008, att));
      env.gain.exponentialRampToValueAtTime(Math.max(0.001, peakGain * 0.18), t0 + Math.max(0.28, dur));
      env.gain.setTargetAtTime(0.0001, tOff, rel * 0.32);
      break;
    }

    case 'strings': {
      // 4-voice lush stereo string ensemble with expressive vibrato LFO
      const vib = ctx.createOscillator();
      vib.type = 'sine';
      vib.frequency.setValueAtTime(5.1, t0);
      const vibG = ctx.createGain();
      vibG.gain.setValueAtTime(0, t0);
      vibG.gain.linearRampToValueAtTime(7.5, t0 + Math.min(0.45, att + 0.2));
      vib.connect(vibG);
      vib.start(t0);
      vib.stop(tEnd);
      oscs.push(vib);
      auxNodes.push(vibG);

      const voices = [
        { det: -15, pan: -0.55, amp: 0.15 },
        { det: -4, pan: -0.18, amp: 0.15 },
        { det: 4, pan: 0.18, amp: 0.15 },
        { det: 15, pan: 0.55, amp: 0.15 },
      ];
      for (const v of voices) {
        const o = registerOsc('sawtooth', freq, v.det, v.amp, filter, v.pan);
        vibG.connect(o.detune);
      }
      registerOsc('triangle', freq * 2, 5, 0.07, filter);

      peakGain = 0.32 * vel;
      env.gain.setValueAtTime(0.0001, t0);
      env.gain.linearRampToValueAtTime(peakGain, t0 + att);
      env.gain.setValueAtTime(peakGain * 0.9, Math.max(t0 + att, tOff));
      env.gain.setTargetAtTime(0.0001, tOff, rel * 0.38);
      break;
    }
  }

  // Cleanup when finished on live context
  if (typeof window !== 'undefined' && !(ctx instanceof OfflineAudioContext)) {
    const ms = Math.max(80, (tEnd - ctx.currentTime + 0.5) * 1000);
    setTimeout(() => {
      try {
        filter.disconnect();
        env.disconnect();
        panner.disconnect();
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
        env.gain.setTargetAtTime(0.0001, now, preset === 'grand-piano' ? 0.06 : 0.045);
        oscs.forEach((o) => {
          try {
            o.stop(now + 0.22);
          } catch {
            // already stopped
          }
        });
        if (sampleSrc) {
          try {
            sampleSrc.stop(now + 0.24);
          } catch {
            // already stopped
          }
        }
      } catch {
        // ignore
      }
    },
  };
}
