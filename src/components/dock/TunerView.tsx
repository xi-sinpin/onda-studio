import React, { useEffect, useRef, useState } from 'react';
import { Mic, MicOff, Volume2 } from 'lucide-react';
import { audioEngine } from '../../audio/AudioEngine';
import { freqToMidi, midiToFreq, midiToNoteName } from '../../utils/music';

const REF_STRINGS = [
  { label: 'E2', midi: 40, group: 'Guitarra' },
  { label: 'A2', midi: 45, group: 'Guitarra' },
  { label: 'D3', midi: 50, group: 'Guitarra' },
  { label: 'G3', midi: 55, group: 'Guitarra' },
  { label: 'B3', midi: 59, group: 'Guitarra' },
  { label: 'E4', midi: 64, group: 'Guitarra' },
  { label: 'B0', midi: 23, group: 'Bajo' },
  { label: 'E1', midi: 28, group: 'Bajo' },
];

// Normalized autocorrelation / YIN-like pitch detector
function detectPitchHz(buf: Float32Array, sampleRate: number): number {
  let rms = 0;
  for (let i = 0; i < buf.length; i++) rms += buf[i] * buf[i];
  rms = Math.sqrt(rms / buf.length);
  if (rms < 0.012) return 0;

  const half = Math.floor(buf.length / 2);
  const minLag = Math.max(8, Math.floor(sampleRate / 1000));
  const maxLag = Math.min(half - 1, Math.floor(sampleRate / 55));

  const yin = new Float32Array(maxLag + 1);
  yin[0] = 1;
  let runningSum = 0;
  for (let tau = 1; tau <= maxLag; tau++) {
    let diff = 0;
    for (let i = 0; i < half; i++) {
      const d = buf[i] - buf[i + tau];
      diff += d * d;
    }
    runningSum += diff;
    yin[tau] = runningSum > 0 ? (diff * tau) / runningSum : 1;
  }

  let bestTau = -1;
  for (let tau = minLag; tau < maxLag; tau++) {
    if (yin[tau] < 0.14) {
      while (tau + 1 < maxLag && yin[tau + 1] < yin[tau]) tau++;
      bestTau = tau;
      break;
    }
  }
  if (bestTau === -1) return 0;
  const s0 = yin[Math.max(1, bestTau - 1)];
  const s1 = yin[bestTau];
  const s2 = yin[Math.min(maxLag, bestTau + 1)];
  const denom = 2 * (2 * s1 - s2 - s0);
  const betterTau = Math.abs(denom) > 1e-6 ? bestTau + (s2 - s0) / denom : bestTau;
  return sampleRate / betterTau;
}

export const TunerView: React.FC = () => {
  const [active, setActive] = useState(false);
  const [a4, setA4] = useState(440);
  const [hz, setHz] = useState(0);
  const [midi, setMidi] = useState(0);
  const [cents, setCents] = useState(0);
  const [playingRef, setPlayingRef] = useState<number | null>(null);

  const analyserRef = useRef<AnalyserNode | null>(null);
  const sourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const rafRef = useRef<number | null>(null);
  const refOscRef = useRef<{ osc: OscillatorNode; gain: GainNode } | null>(null);

  const stopTuner = () => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
    try {
      sourceRef.current?.disconnect();
    } catch {
      // ignore
    }
    sourceRef.current = null;
    analyserRef.current = null;
    setActive(false);
    setHz(0);
  };

  const toggleTuner = async () => {
    if (active) {
      stopTuner();
      return;
    }
    const stream = await audioEngine.ensureMicrophone();
    const ctx = audioEngine.getContext();
    if (!stream || !ctx) return;

    const analyser = ctx.createAnalyser();
    analyser.fftSize = 2048;
    const src = ctx.createMediaStreamSource(stream);
    src.connect(analyser);
    analyserRef.current = analyser;
    sourceRef.current = src;
    setActive(true);

    const buf = new Float32Array(analyser.fftSize);
    const loop = () => {
      if (!analyserRef.current) return;
      analyserRef.current.getFloatTimeDomainData(buf);
      const detected = detectPitchHz(buf, ctx.sampleRate);
      if (detected > 0) {
        const m = freqToMidi(detected, a4);
        const rounded = Math.round(m);
        setHz(detected);
        setMidi(rounded);
        setCents(Math.round((m - rounded) * 100));
      }
      rafRef.current = requestAnimationFrame(loop);
    };
    rafRef.current = requestAnimationFrame(loop);
  };

  useEffect(() => {
    return () => {
      stopTuner();
      if (refOscRef.current) {
        try {
          refOscRef.current.osc.stop();
        } catch {
          // ignore
        }
      }
    };
  }, []);

  const playRefTone = async (refMidi: number) => {
    const ctx = await audioEngine.init();
    if (refOscRef.current) {
      try {
        refOscRef.current.osc.stop();
        refOscRef.current.gain.disconnect();
      } catch {
        // ignore
      }
      refOscRef.current = null;
    }
    if (playingRef === refMidi) {
      setPlayingRef(null);
      return;
    }
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.value = midiToFreq(refMidi, a4);
    const gain = ctx.createGain();
    gain.gain.value = 0.2;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    refOscRef.current = { osc, gain };
    setPlayingRef(refMidi);
  };

  const inTune = hz > 0 && Math.abs(cents) <= 5;
  const meterPct = Math.max(0, Math.min(100, 50 + cents));

  return (
    <div className="h-full bg-[#141418] px-4 lg:px-6 py-3 flex flex-col lg:flex-row items-stretch lg:items-center lg:justify-between gap-4 lg:gap-6 overflow-y-auto lg:overflow-y-hidden lg:overflow-x-auto">
      {/* LEFT: Mic toggle & Calibration */}
      <div className="flex flex-col gap-3 w-full lg:w-auto lg:min-w-[200px] shrink-0">
        <button
          onClick={toggleTuner}
          className={`flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition-all border ${
            active
              ? 'bg-[#F12C18] border-[#FF5E4E] text-white shadow-[0_0_16px_rgba(241,44,24,0.4)]'
              : 'bg-[#22222A] border-[#343440] text-white hover:bg-[#2C2C38]'
          }`}
        >
          {active ? <MicOff size={15} /> : <Mic size={15} />}
          {active ? 'Detener Afinador' : 'Activar Micrófono'}
        </button>

        <div className="bg-[#1B1B22] border border-[#2C2C35] rounded-xl p-3 space-y-1.5">
          <div className="flex justify-between text-[11px]">
            <span className="text-[#9A9AA6]">Calibración A4</span>
            <span className="font-mono font-bold text-white">{a4} Hz</span>
          </div>
          <input
            type="range"
            min={430}
            max={450}
            step={1}
            value={a4}
            onChange={(e) => setA4(parseInt(e.target.value, 10))}
            className="bl-slider w-full"
          />
        </div>
      </div>

      {/* CENTER: Big Chromatic Display */}
      <div className="w-full lg:flex-1 lg:max-w-[460px] flex flex-col items-center gap-2 shrink-0 lg:shrink">
        <div
          className={`text-5xl font-mono font-extrabold tracking-tight transition-colors ${
            hz === 0 ? 'text-[#4A4A56]' : inTune ? 'text-[#10B981]' : 'text-white'
          }`}
        >
          {hz > 0 ? midiToNoteName(midi) : '—'}
        </div>
        <div className="text-xs font-mono text-[#9A9AA6] text-center">
          {hz > 0
            ? `${hz.toFixed(1)} Hz · ${cents >= 0 ? '+' : ''}${cents} cents ${inTune ? '· ¡AFINADO!' : cents < 0 ? '· Bajo (subí)' : '· Alto (bajá)'}`
            : active
              ? 'Tocá una cuerda o cantá una nota...'
              : 'Activá el micrófono para afinar'}
        </div>

        {/* Cents bar */}
        <div className="w-full relative h-5 bg-[#1E1E25] border border-[#30303B] rounded-full overflow-hidden">
          {/* Center ±5c green zone */}
          <div className="absolute left-[45%] right-[45%] top-0 bottom-0 bg-[#10B981]/25" />
          <div className="absolute left-1/2 top-0 bottom-0 w-[2px] -ml-[1px] bg-[#10B981]" />
          {hz > 0 && (
            <div
              style={{ left: `${meterPct}%` }}
              className={`absolute top-0.5 bottom-0.5 w-2.5 -ml-[5px] rounded-full transition-all duration-75 ${
                inTune ? 'bg-[#10B981]' : 'bg-[#F12C18]'
              }`}
            />
          )}
        </div>
        <div className="w-full flex justify-between text-[9.5px] font-mono text-[#6A6A76] px-1">
          <span>-50 ct (♭)</span>
          <span>0</span>
          <span>+50 ct (♯)</span>
        </div>
      </div>

      {/* RIGHT: Audible Reference Tones */}
      <div className="w-full lg:w-auto lg:min-w-[230px] bg-[#1B1B22] border border-[#2C2C35] rounded-xl p-3 space-y-2 shrink-0">
        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#C4C4CE]">
          <Volume2 size={12} className="text-[#F12C18]" /> Tonos de referencia
        </div>
        <div className="grid grid-cols-4 gap-1.5">
          {REF_STRINGS.map((s) => (
            <button
              key={s.label}
              onClick={() => playRefTone(s.midi)}
              className={`py-2 lg:py-1.5 rounded-md text-xs font-mono font-bold border transition-colors ${
                playingRef === s.midi
                  ? 'bg-[#F12C18] border-[#FF5E4E] text-white'
                  : 'bg-[#24242E] border-[#32323D] text-[#E0E0E8] hover:bg-[#30303E]'
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
