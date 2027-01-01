import React, { useEffect, useRef, useState } from 'react';
import { Globe, Mic, Piano, Plus, Sliders, Sparkles, Wand2, X } from 'lucide-react';
import { useStudioStore } from '../../store/useStudioStore';
import { useIsMobile } from '../../hooks/useIsMobile';
import { audioEngine } from '../../audio/AudioEngine';
import { FX_CATALOG_MAP } from '../../audio/fx/fxCatalog';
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

    const numBars = 20;
    const peaks = new Float32Array(numBars);
    let raf = 0;

    const draw = () => {
      const bars = audioEngine.getMasterSpectrum(numBars);
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = '#0e1116';
      ctx.fillRect(0, 0, w, h);

      ctx.fillStyle = 'rgba(255,255,255,0.045)';
      for (let y = 10; y < h; y += 12) ctx.fillRect(0, y, w, 1);

      const gap = 2;
      const barW = (w - gap * (numBars + 1)) / numBars;
      const grad = ctx.createLinearGradient(0, h, 0, 0);
      grad.addColorStop(0, '#7ce838');
      grad.addColorStop(0.55, '#65cea0');
      grad.addColorStop(0.82, '#ff9138');
      grad.addColorStop(1, '#ff3b30');

      for (let i = 0; i < numBars; i++) {
        const val = bars[i] ?? 0;
        peaks[i] = val > peaks[i] ? val : peaks[i] * 0.84;
        const bh = Math.max(2, Math.round(Math.pow(peaks[i], 0.85) * (h - 4)));
        ctx.fillStyle = grad;
        ctx.fillRect(gap + i * (barW + gap), h - bh, barW, bh);
      }

      raf = requestAnimationFrame(draw);
    };

    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <canvas
      ref={ref}
      width={126}
      height={46}
      className="w-full h-[46px] rounded border border-[#12151a] shadow-[inset_0_1px_4px_rgba(0,0,0,0.75)]"
    />
  );
};

export const MixerView: React.FC = () => {
  const isMobile = useIsMobile();
  const [mobileSection, setMobileSection] = useState<'console' | 'fx'>('console');
  const project = useStudioStore((s) => s.project);
  const selectedTrackId = useStudioStore((s) => s.selectedTrackId);
  const setSelectedTrack = useStudioStore((s) => s.setSelectedTrack);
  const updateTrack = useStudioStore((s) => s.updateTrack);
  const toggleMute = useStudioStore((s) => s.toggleMute);
  const toggleSolo = useStudioStore((s) => s.toggleSolo);
  const toggleArm = useStudioStore((s) => s.toggleArm);
  const toggleFxPlugin = useStudioStore((s) => s.toggleFxPlugin);
  const removeFxPlugin = useStudioStore((s) => s.removeFxPlugin);
  const openVocalFreshForTrack = useStudioStore((s) => s.openVocalFreshForTrack);
  const setMasterVolume = useStudioStore((s) => s.setMasterVolume);
  const setActiveDockTab = useStudioStore((s) => s.setActiveDockTab);
  const setModal = useStudioStore((s) => s.setModal);
  const addTrack = useStudioStore((s) => s.addTrack);

  const selectedTrack =
    project.tracks.find((t) => t.id === selectedTrackId) || project.tracks[0] || null;

  const fxSlots = Array.from({ length: 8 }, (_, idx) =>
    selectedTrack ? selectedTrack.fxChain[idx] ?? null : null
  );

  const showConsole = !isMobile || mobileSection === 'console';
  const showFx = !isMobile || mobileSection === 'fx';

  return (
    <div className="h-full bg-[#1a1f26] flex flex-col md:flex-row overflow-hidden">
      {/* Mobile 2-Pill Toggle: Consola vs Inspector FX */}
      {isMobile && (
        <div className="p-2 pb-1.5 bg-[#151920] border-b border-[#101318] shrink-0">
          <div className="grid grid-cols-2 gap-1 p-0.5 rounded-lg bg-[#0f1217] border border-[#2a3240]">
            <button
              type="button"
              onClick={() => setMobileSection('console')}
              className={`py-1.5 rounded-md text-[11px] font-bold transition-colors ${
                mobileSection === 'console'
                  ? 'bg-[#2c3442] text-white'
                  : 'text-[#8e99aa]'
              }`}
            >
              Consola (Master + Canales)
            </button>
            <button
              type="button"
              onClick={() => setMobileSection('fx')}
              className={`py-1.5 rounded-md text-[11px] font-bold flex items-center justify-center gap-1.5 transition-colors ${
                mobileSection === 'fx'
                  ? 'bg-[#2c3442] text-[#ffd0a6]'
                  : 'text-[#8e99aa]'
              }`}
            >
              <span>Inspector FX</span>
              {selectedTrack && selectedTrack.fxChain.length > 0 && (
                <span className="px-1.5 rounded-full bg-[#ff7a1a]/25 text-[#ffb877] text-[9.5px] font-mono">
                  {selectedTrack.fxChain.length}
                </span>
              )}
            </button>
          </div>
        </div>
      )}

      <div className="flex-1 min-h-0 flex overflow-hidden">
      {/* LEFT PINNED: MASTER BUS */}
      {showConsole && (
      <div className="w-[114px] md:w-[144px] shrink-0 border-r border-[#12151a] bg-gradient-to-b from-[#2b323d] to-[#1e232b] p-2 flex flex-col justify-between gap-1.5 shadow-[4px_0_14px_rgba(0,0,0,0.35)]">
        <div className="flex items-center justify-between">
          <span className="text-[10.5px] font-extrabold tracking-wider text-white uppercase">
            Master
          </span>
          <span
            className={`w-2 h-2 rounded-full ${
              project.mastering.enabled ? 'fl-led-green' : 'bg-[#464f5e]'
            }`}
            title={project.mastering.enabled ? 'Masterización activa' : 'Master en bypass'}
          />
        </div>

        <MasterSpectrumCanvas />

        <div className="flex-1 min-h-[70px] flex items-center justify-center gap-3">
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
              className="bl-slider bl-slider-accent w-[78px] -rotate-90 origin-center"
            />
          </div>
          <VuMeter width={18} height={74} orientation="vertical" />
        </div>

        <div className="space-y-1">
          <div className="text-[9.5px] font-mono font-bold text-[#7ce838] text-center bg-[#101318] rounded py-0.5 border border-[#2a313d] tabular-nums">
            {gainToDbLabel(project.masterVolume)}
          </div>
          <button
            onClick={() => setModal('mastering', true)}
            className="w-full py-1.5 md:py-1 rounded bg-[#ff7a1a]/20 hover:bg-[#ff7a1a]/35 border border-[#ff7a1a]/55 text-[10px] font-bold text-[#ffd0a6] flex items-center justify-center gap-1 transition-all"
          >
            <Sparkles size={10} /> Masterizar
          </button>
        </div>
      </div>
      )}

      {/* CENTER: Insert 1..N Console Strips */}
      {showConsole && (
      <div className="flex-1 min-w-0 overflow-x-auto overflow-y-hidden flex items-stretch gap-1 p-1.5 bg-[#181c22]">
        {project.tracks.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center gap-2.5 border border-dashed border-[#333b48] rounded-lg bg-[#1e232b]/70 px-4 text-center">
            <Sliders size={20} className="text-[#788394]" />
            <p className="text-xs text-[#9ea8b8]">
              Sin canales aún. Creá una pista o abrí el Channel Rack para mezclar Inserts con 8 slots FX.
            </p>
            <div className="flex flex-wrap justify-center gap-1.5">
              <button
                onClick={() => addTrack('voice', 'Voz 1')}
                className="daw-btn px-2.5 py-1.5 md:py-1 rounded text-[10.5px] font-semibold text-white flex items-center gap-1"
              >
                <Mic size={11} className="text-[#ff7a1a]" /> + Voz
              </button>
              <button
                onClick={() => addTrack('instrument', 'Grand Piano HD')}
                className="daw-btn px-2.5 py-1.5 md:py-1 rounded text-[10.5px] font-semibold text-white flex items-center gap-1"
              >
                <Piano size={11} className="text-[#65cea0]" /> + Piano
              </button>
              <button
                onClick={() => setActiveDockTab('samples')}
                className="daw-btn px-2.5 py-1.5 md:py-1 rounded text-[10.5px] font-semibold text-[#7ce838] flex items-center gap-1"
              >
                <Globe size={11} /> Samples CC0
              </button>
            </div>
          </div>
        ) : (
          project.tracks.map((tr, idx) => {
            const isSel = tr.id === selectedTrack?.id;
            return (
              <div
                key={tr.id}
                onClick={() => setSelectedTrack(tr.id)}
                className={`w-[92px] md:w-[86px] shrink-0 rounded-[5px] border flex flex-col justify-between p-1.5 cursor-pointer transition-all ${
                  isSel
                    ? 'bg-gradient-to-b from-[#333b48] to-[#232831] border-[#ff7a1a]/80 shadow-[0_0_12px_rgba(255,122,26,0.16)]'
                    : 'bg-gradient-to-b from-[#252b34] to-[#1b2027] border-[#12151a] hover:border-[#3c4657]'
                }`}
              >
                {/* Header */}
                <div className="space-y-1">
                  <div className="h-1.5 w-full rounded-sm" style={{ backgroundColor: tr.color }} />
                  <div className="text-[8.5px] font-mono text-[#8b95a5] text-center leading-none">
                    Insert {idx + 1}
                  </div>
                  <div className="text-[10px] font-bold text-white truncate text-center leading-tight">
                    {tr.name}
                  </div>
                </div>

                {/* Pan + Lime LED + S/R */}
                <div className="flex flex-col items-center gap-1 py-0.5">
                  <Knob
                    label=""
                    value={tr.pan}
                    min={-1}
                    max={1}
                    step={0.05}
                    defaultValue={0}
                    size={26}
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
                      title={tr.muted ? 'Activar' : 'Mute'}
                      className="w-5 h-5 md:w-4 md:h-4 rounded-full bg-[#14171d] border border-[#0b0d10] flex items-center justify-center"
                    >
                      <span
                        className={`w-2.5 h-2.5 rounded-full ${
                          tr.muted ? 'bg-[#363d48]' : 'fl-led-green'
                        }`}
                      />
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleSolo(tr.id);
                      }}
                      className={`w-5 h-5 md:w-4 md:h-4 rounded text-[8.5px] md:text-[8px] font-bold ${
                        tr.solo ? 'bg-[#3B82F6] text-white' : 'bg-[#161a20] text-[#8a94a3]'
                      }`}
                    >
                      S
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleArm(tr.id);
                      }}
                      className={`w-5 h-5 md:w-4 md:h-4 rounded text-[8.5px] md:text-[8px] font-bold ${
                        tr.armed ? 'bg-[#ff3b30] text-white' : 'bg-[#161a20] text-[#8a94a3]'
                      }`}
                    >
                      R
                    </button>
                  </div>
                </div>

                {/* Vertical Fader + Tall Stereo Meter */}
                <div className="flex-1 min-h-[78px] flex items-center justify-center gap-2 py-0.5">
                  <div className="h-full flex items-center justify-center w-6 md:w-5">
                    <input
                      type="range"
                      min={0}
                      max={1.5}
                      step={0.01}
                      value={tr.volume}
                      onChange={(e) => updateTrack(tr.id, { volume: parseFloat(e.target.value) })}
                      onDoubleClick={() => updateTrack(tr.id, { volume: 1.0 })}
                      className="bl-slider touch-none w-[78px] -rotate-90 origin-center"
                    />
                  </div>
                  <VuMeter trackId={tr.id} width={12} height={74} orientation="vertical" />
                </div>

                {/* dB readout */}
                <div className="text-[9px] font-mono font-bold text-[#c7d0dd] text-center bg-[#101318] rounded py-0.5 border border-[#282f3a] tabular-nums">
                  {gainToDbLabel(tr.volume)}
                </div>
              </div>
            );
          })
        )}

        {project.tracks.length > 0 && (
          <button
            onClick={() => setModal('addTrack', true)}
            className="w-[48px] md:w-[44px] shrink-0 rounded-[5px] border border-dashed border-[#363f4d] hover:border-[#ff7a1a] hover:bg-[#ff7a1a]/10 text-[#7d8796] hover:text-white flex flex-col items-center justify-center gap-1 transition-colors"
            title="Añadir Insert"
          >
            <Plus size={14} />
            <span className="text-[8.5px] font-semibold">Insert</span>
          </button>
        )}
      </div>
      )}

      {/* RIGHT PINNED: FL-style Inspector FX (Slots 1–8) */}
      {showFx && (
      <div className="w-full md:w-[216px] shrink-0 md:border-l border-[#12151a] bg-gradient-to-b from-[#29303b] to-[#1d222a] p-2.5 md:p-2 flex flex-col gap-2 md:gap-1.5 shadow-[-4px_0_14px_rgba(0,0,0,0.35)]">
        <div className="flex items-center justify-between gap-2 pb-1.5 md:pb-1 border-b border-[#12151a]">
          <div className="min-w-0">
            <div className="text-[9.5px] md:text-[9px] font-mono uppercase tracking-wider text-[#ff9138] font-bold leading-none">
              Inspector FX · Slots 1–8
            </div>
            <div className="text-xs md:text-[11px] font-bold text-white truncate mt-0.5">
              {selectedTrack ? selectedTrack.name : 'Sin pista'}
            </div>
          </div>
          {selectedTrack && (
            <button
              onClick={() => openVocalFreshForTrack(selectedTrack.id)}
              title="Vocal Fresh V3"
              className="p-1.5 md:p-1 rounded bg-[#06b6d4]/20 hover:bg-[#06b6d4] text-[#67e8f9] hover:text-[#05232b] transition-colors shrink-0"
            >
              <Wand2 size={14} className="md:w-3 md:h-3" />
            </button>
          )}
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto space-y-1.5 md:space-y-1">
          {fxSlots.map((fx, idx) => {
            if (!fx || !selectedTrack) {
              return (
                <button
                  key={idx}
                  disabled={!selectedTrack}
                  onClick={() => {
                    if (!selectedTrack) return;
                    setSelectedTrack(selectedTrack.id);
                    setModal('addFx', true);
                  }}
                  className="w-full h-[34px] md:h-[21px] px-2.5 md:px-1.5 rounded-md md:rounded-[3px] bg-[#181c22] hover:bg-[#232933] border border-[#2c3442] text-left flex items-center gap-2 md:gap-1.5 text-[11px] md:text-[9.5px] text-[#687282] hover:text-[#d0d8e4] disabled:opacity-50 transition-colors"
                >
                  <span className="font-mono text-[9.5px] md:text-[8.5px] w-3.5 md:w-3">{idx + 1}</span>
                  <span className="flex-1 truncate">(Slot vacío)</span>
                  <Plus size={12} className="md:w-[9px] md:h-[9px]" />
                </button>
              );
            }
            const meta = FX_CATALOG_MAP[fx.type];
            return (
              <div
                key={fx.id}
                className="h-[34px] md:h-[21px] px-2.5 md:px-1.5 rounded-md md:rounded-[3px] bg-[#262d38] border border-[#3a4352] flex items-center gap-2 md:gap-1.5"
              >
                <span className="font-mono text-[9.5px] md:text-[8.5px] text-[#8d97a6] w-3.5 md:w-3">{idx + 1}</span>
                <button
                  onClick={() => {
                    setSelectedTrack(selectedTrack.id);
                    setActiveDockTab(fx.type === 'vocal-fresh-v3' ? 'vocal-fresh' : 'fx');
                  }}
                  className="flex-1 min-w-0 text-left text-[11px] md:text-[9.5px] font-semibold text-white truncate hover:text-[#ff9138]"
                >
                  {meta?.name || fx.type}
                </button>
                <button
                  onClick={() => toggleFxPlugin(selectedTrack.id, fx.id)}
                  title={fx.enabled ? 'Desactivar FX' : 'Activar FX'}
                  className="w-4 h-4 md:w-3 md:h-3 rounded-full bg-[#111419] flex items-center justify-center shrink-0"
                >
                  <span
                    className={`w-2.5 h-2.5 md:w-2 md:h-2 rounded-full ${fx.enabled ? 'fl-led-green' : 'bg-[#3b4350]'}`}
                  />
                </button>
                <button
                  onClick={() => removeFxPlugin(selectedTrack.id, fx.id)}
                  title="Quitar FX"
                  className="text-[#7c8696] hover:text-[#ff6f61] shrink-0 p-1 md:p-0"
                >
                  <X size={13} className="md:w-[10px] md:h-[10px]" />
                </button>
              </div>
            );
          })}
        </div>

        <button
          disabled={!selectedTrack}
          onClick={() => setActiveDockTab('fx')}
          className="w-full py-2 md:py-1 rounded-lg md:rounded bg-[#2c3442] hover:bg-[#384254] border border-[#12151a] text-[11px] md:text-[10px] font-bold text-white disabled:opacity-40 transition-colors"
        >
          Abrir Pedalera FX
        </button>
      </div>
      )}
      </div>
    </div>
  );
};
