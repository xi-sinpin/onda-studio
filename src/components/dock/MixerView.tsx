import React, { useEffect, useRef } from 'react';
import { Globe, Mic, Piano, Plus, Sliders, Sparkles } from 'lucide-react';
import { useStudioStore } from '../../store/useStudioStore';
import { audioEngine } from '../../audio/AudioEngine';
import { Knob } from '../common/Knob';
import { VuMeter } from '../common/VuMeter';

function gainToDbLabel(vol: number): string {
  if (vol <= 0.005) return '-∞ dB';
  const db = 20 * Math.log10(vol);
  return `${db >= 0 ? '+' : ''}${db.toFixed(1)} dB`;
}

const MasterSpectrumCanvas: React.FC = () => {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const numBars = 24;
    const peaks = new Float32Array(numBars);
    let raf = 0;

    const draw = () => {
      const bars = audioEngine.getMasterSpectrum(numBars);
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = '#0c0c10';
      ctx.fillRect(0, 0, w, h);

      // Horizontal subtle grid lines
      ctx.fillStyle = 'rgba(255,255,255,0.04)';
      for (let y = 12; y < h; y += 14) {
        ctx.fillRect(0, y, w, 1);
      }

      const gap = 2;
      const barW = (w - gap * (numBars + 1)) / numBars;
      const grad = ctx.createLinearGradient(0, h, 0, 0);
      grad.addColorStop(0, '#10B981');
      grad.addColorStop(0.55, '#06B6D4');
      grad.addColorStop(0.82, '#F59E0B');
      grad.addColorStop(1, '#F12C18');

      for (let i = 0; i < numBars; i++) {
        const val = bars[i] ?? 0;
        peaks[i] = val > peaks[i] ? val : peaks[i] * 0.84;
        const bh = Math.max(2, Math.round(Math.pow(peaks[i], 0.85) * (h - 4)));
        const x = gap + i * (barW + gap);
        ctx.fillStyle = grad;
        ctx.fillRect(x, h - bh, barW, bh);
      }

      raf = requestAnimationFrame(draw);
    };

    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <canvas
      ref={ref}
      width={156}
      height={54}
      className="w-full h-[54px] rounded-md border border-[#2a2a36] shadow-[inset_0_1px_4px_rgba(0,0,0,0.75)]"
    />
  );
};

export const MixerView: React.FC = () => {
  const project = useStudioStore((s) => s.project);
  const selectedTrackId = useStudioStore((s) => s.selectedTrackId);
  const setSelectedTrack = useStudioStore((s) => s.setSelectedTrack);
  const updateTrack = useStudioStore((s) => s.updateTrack);
  const toggleMute = useStudioStore((s) => s.toggleMute);
  const toggleSolo = useStudioStore((s) => s.toggleSolo);
  const toggleArm = useStudioStore((s) => s.toggleArm);
  const setMasterVolume = useStudioStore((s) => s.setMasterVolume);
  const setActiveDockTab = useStudioStore((s) => s.setActiveDockTab);
  const setModal = useStudioStore((s) => s.setModal);
  const addTrack = useStudioStore((s) => s.addTrack);

  return (
    <div className="h-full bg-[#101014] flex overflow-hidden">
      {/* Scrollable track channel strips */}
      <div className="flex-1 min-w-0 overflow-x-auto overflow-y-hidden flex items-stretch gap-1.5 p-2">
        {project.tracks.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center gap-2.5 border border-dashed border-[#2b2b38] rounded-xl bg-[#14141a]/60 px-4 text-center">
            <Sliders size={22} className="text-[#6e6e80]" />
            <p className="text-xs text-[#9c9cac]">
              El mezclador vertical está vacío. Creá pistas para balancear volumen, paneo, FX y niveles en vivo.
            </p>
            <div className="flex flex-wrap justify-center gap-1.5">
              <button
                onClick={() => addTrack('voice', 'Voz 1')}
                className="daw-btn px-2.5 py-1 rounded-md text-[11px] font-semibold text-white flex items-center gap-1"
              >
                <Mic size={11} className="text-[#F12C18]" /> + Voz
              </button>
              <button
                onClick={() => addTrack('instrument', 'Grand Piano HD')}
                className="daw-btn px-2.5 py-1 rounded-md text-[11px] font-semibold text-white flex items-center gap-1"
              >
                <Piano size={11} className="text-[#3B82F6]" /> + Instrumento
              </button>
              <button
                onClick={() => setActiveDockTab('samples')}
                className="daw-btn px-2.5 py-1 rounded-md text-[11px] font-semibold text-emerald-300 flex items-center gap-1"
              >
                <Globe size={11} /> Samples CC0
              </button>
            </div>
          </div>
        ) : (
          project.tracks.map((tr) => {
            const isSel = tr.id === selectedTrackId;
            return (
              <div
                key={tr.id}
                onClick={() => setSelectedTrack(tr.id)}
                className={`w-[104px] shrink-0 rounded-xl border flex flex-col justify-between p-1.5 cursor-pointer transition-all ${
                  isSel
                    ? 'bg-gradient-to-b from-[#23232e] to-[#17171f] border-[#F12C18]/75 shadow-[0_0_16px_rgba(241,44,24,0.14)]'
                    : 'bg-gradient-to-b from-[#1b1b23] to-[#131318] border-[#262632] hover:border-[#3b3b4c]'
                }`}
              >
                {/* Header */}
                <div className="space-y-1">
                  <div
                    className="h-1.5 w-full rounded-full"
                    style={{ backgroundColor: tr.color }}
                  />
                  <div className="text-[10.5px] font-bold text-white truncate text-center leading-tight">
                    {tr.name}
                  </div>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedTrack(tr.id);
                      setActiveDockTab('fx');
                    }}
                    className={`w-full py-0.5 rounded text-[9px] font-bold border transition-colors ${
                      tr.fxChain.length > 0
                        ? 'bg-[#06B6D4]/15 border-[#06B6D4]/40 text-[#67E8F9]'
                        : 'bg-[#121218] border-[#2a2a36] text-[#7a7a88] hover:text-white'
                    }`}
                  >
                    FX · {tr.fxChain.length}
                  </button>
                </div>

                {/* Pan Knob + M/S/R */}
                <div className="flex flex-col items-center gap-1 py-0.5">
                  <Knob
                    label="Pan"
                    value={tr.pan}
                    min={-1}
                    max={1}
                    step={0.05}
                    defaultValue={0}
                    size={30}
                    color={tr.color}
                    onChange={(v) => updateTrack(tr.id, { pan: v })}
                    formatValue={(v) =>
                      Math.abs(v) < 0.04 ? 'C' : v < 0 ? `L${Math.round(-v * 100)}` : `R${Math.round(v * 100)}`
                    }
                  />
                  <div className="flex items-center gap-1">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleMute(tr.id);
                      }}
                      title="Mute"
                      className={`w-6 h-5 rounded text-[9px] font-extrabold transition-colors ${
                        tr.muted
                          ? 'bg-[#F59E0B] text-black'
                          : 'bg-[#252530] text-[#9a9aa6] hover:text-white'
                      }`}
                    >
                      M
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleSolo(tr.id);
                      }}
                      title="Solo"
                      className={`w-6 h-5 rounded text-[9px] font-extrabold transition-colors ${
                        tr.solo
                          ? 'bg-[#3B82F6] text-white'
                          : 'bg-[#252530] text-[#9a9aa6] hover:text-white'
                      }`}
                    >
                      S
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleArm(tr.id);
                      }}
                      title="Armar grabación"
                      className={`w-6 h-5 rounded text-[9px] font-extrabold transition-colors ${
                        tr.armed
                          ? 'bg-[#F12C18] text-white'
                          : 'bg-[#252530] text-[#9a9aa6] hover:text-white'
                      }`}
                    >
                      R
                    </button>
                  </div>
                </div>

                {/* Vertical Fader + Stereo VU */}
                <div className="flex-1 min-h-[78px] flex items-center justify-center gap-2.5 py-1">
                  <div className="h-full flex items-center justify-center w-6">
                    <input
                      type="range"
                      min={0}
                      max={1.5}
                      step={0.01}
                      value={tr.volume}
                      onChange={(e) => updateTrack(tr.id, { volume: parseFloat(e.target.value) })}
                      onDoubleClick={() => updateTrack(tr.id, { volume: 1.0 })}
                      title="Volumen (doble clic = 0.0 dB)"
                      className="bl-slider w-[80px] -rotate-90 origin-center"
                    />
                  </div>
                  <VuMeter trackId={tr.id} width={14} height={74} orientation="vertical" />
                </div>

                {/* dB readout */}
                <div className="text-[9.5px] font-mono font-bold text-[#c6c6d4] text-center bg-[#0f0f14] rounded py-0.5 border border-[#252530] tabular-nums">
                  {gainToDbLabel(tr.volume)}
                </div>
              </div>
            );
          })
        )}

        {/* Quick add track column */}
        {project.tracks.length > 0 && (
          <button
            onClick={() => setModal('addTrack', true)}
            className="w-[52px] shrink-0 rounded-xl border border-dashed border-[#30303e] hover:border-[#F12C18]/70 hover:bg-[#F12C18]/10 text-[#7a7a88] hover:text-white flex flex-col items-center justify-center gap-1 transition-colors"
            title="Añadir pista"
          >
            <Plus size={16} />
            <span className="text-[9px] font-semibold">Pista</span>
          </button>
        )}
      </div>

      {/* Pinned Right MASTER BUS */}
      <div className="w-[186px] shrink-0 border-l border-[#2c2c38] bg-gradient-to-b from-[#1e1e28] to-[#131318] p-2.5 flex flex-col justify-between gap-1.5 shadow-[-6px_0_18px_rgba(0,0,0,0.35)]">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-extrabold tracking-wider text-white uppercase">
            Master Bus
          </span>
          <span
            className={`w-2 h-2 rounded-full ${
              project.mastering.enabled
                ? 'bg-[#10B981] shadow-[0_0_8px_#10B981]'
                : 'bg-[#565666]'
            }`}
            title={project.mastering.enabled ? 'Masterización activa' : 'Masterización en bypass'}
          />
        </div>

        {/* Real-time FFT Spectrum Analyzer */}
        <MasterSpectrumCanvas />

        {/* Stereo VU + Fader */}
        <div className="flex-1 min-h-[70px] flex items-center justify-center gap-4">
          <div className="h-full flex items-center justify-center w-6">
            <input
              type="range"
              min={0}
              max={1.5}
              step={0.01}
              value={project.masterVolume}
              onChange={(e) => setMasterVolume(parseFloat(e.target.value))}
              onDoubleClick={() => setMasterVolume(0.92)}
              title="Volumen Master (doble clic = reset)"
              className="bl-slider w-[76px] -rotate-90 origin-center"
            />
          </div>
          <VuMeter width={22} height={70} orientation="vertical" />
        </div>

        <div className="space-y-1.5">
          <div className="text-[10.5px] font-mono font-bold text-[#67E8F9] text-center bg-[#0c0c10] rounded py-0.5 border border-[#2a2a36] tabular-nums">
            {gainToDbLabel(project.masterVolume)}
          </div>
          <button
            onClick={() => setModal('mastering', true)}
            className="w-full py-1 rounded-md bg-gradient-to-r from-[#06B6D4]/20 to-[#F12C18]/20 hover:from-[#06B6D4]/35 hover:to-[#F12C18]/35 border border-[#3a3a4c] text-[10.5px] font-bold text-white flex items-center justify-center gap-1 transition-all"
          >
            <Sparkles size={11} className="text-[#06B6D4]" /> Masterizar
          </button>
        </div>
      </div>
    </div>
  );
};
