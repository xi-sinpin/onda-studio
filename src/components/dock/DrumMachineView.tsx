import React, { useEffect, useRef, useState } from 'react';
import { BarChart3, Plus, Sparkles, Trash2, Volume2 } from 'lucide-react';
import type { DrumKitId, KickStyleId, Track } from '../../types/studio';
import { useStudioStore } from '../../store/useStudioStore';
import { useIsMobile } from '../../hooks/useIsMobile';
import {
  DRUM_GROOVE_PRESETS,
  DRUM_KITS,
  DRUM_PATTERN_IDS,
  KICK_STYLES,
} from '../../audio/instruments/DrumEngine';
import { audioEngine } from '../../audio/AudioEngine';
import { clamp } from '../../utils/music';

export const DrumMachineView: React.FC<{ track: Track }> = ({ track }) => {
  const isMobile = useIsMobile();
  const isPlaying = useStudioStore((s) => s.isPlaying);
  const setDrumKit = useStudioStore((s) => s.setDrumKit);
  const setDrumKickStyle = useStudioStore((s) => s.setDrumKickStyle);
  const setDrumSwing = useStudioStore((s) => s.setDrumSwing);
  const setDrumStepCount = useStudioStore((s) => s.setDrumStepCount);
  const setDrumStep = useStudioStore((s) => s.setDrumStep);
  const fillDrumRow = useStudioStore((s) => s.fillDrumRow);
  const setDrumStepVelocity = useStudioStore((s) => s.setDrumStepVelocity);
  const applyDrumGroovePreset = useStudioStore((s) => s.applyDrumGroovePreset);
  const setDrumActivePattern = useStudioStore((s) => s.setDrumActivePattern);
  const clearDrumPattern = useStudioStore((s) => s.clearDrumPattern);
  const updateDrumSound = useStudioStore((s) => s.updateDrumSound);
  const insertDrumClipAtPlayhead = useStudioStore((s) => s.insertDrumClipAtPlayhead);
  const pushHistory = useStudioStore((s) => s.pushHistory);
  const setHintText = useStudioStore((s) => s.setHintText);
  const addToast = useStudioStore((s) => s.addToast);

  const [selectedSoundId, setSelectedSoundId] = useState<string>(
    track.drumMachine.sounds[0]?.id ?? 'kick'
  );
  const [showGraph, setShowGraph] = useState(false);

  const ledStripRef = useRef<HTMLDivElement | null>(null);
  const paintModeRef = useRef<'none' | 'on' | 'off'>('none');
  const velDragRef = useRef<boolean>(false);

  const dm = track.drumMachine;
  const stepCount = dm.stepCount || 16;
  const swing = dm.swing ?? 0;
  const activePat = dm.patterns[dm.activePattern] || {};
  const activeKick = dm.kickStyle || KICK_STYLES[0].id;
  const activeVels = dm.velocities?.[dm.activePattern] || {};

  // Zero-re-render playhead LED indicator updated directly via DOM
  useEffect(() => {
    const paint = (beat: number) => {
      const strip = ledStripRef.current;
      if (!strip) return;
      const step = isPlaying ? Math.floor(beat / 0.25) % stepCount : -1;
      const nodes = strip.children;
      for (let i = 0; i < nodes.length; i++) {
        const el = nodes[i] as HTMLElement;
        if (i === step) {
          el.style.backgroundColor = '#ff8f32';
          el.style.boxShadow = '0 0 8px rgba(255,143,50,0.85)';
        } else {
          el.style.backgroundColor = Math.floor(i / 4) % 2 === 0 ? '#2b323d' : '#3a2c30';
          el.style.boxShadow = 'none';
        }
      }
    };
    paint(useStudioStore.getState().playheadBeat);
    if (!isPlaying) return;
    return audioEngine.subscribePlayhead(paint);
  }, [isPlaying, stepCount]);

  // Global pointerup clears swipe paint / velocity drag mode
  useEffect(() => {
    const onUp = () => {
      paintModeRef.current = 'none';
      velDragRef.current = false;
    };
    window.addEventListener('pointerup', onUp);
    return () => window.removeEventListener('pointerup', onUp);
  }, []);

  const stepIndices = Array.from({ length: stepCount }, (_, i) => i);
  const selectedSound =
    dm.sounds.find((s) => s.id === selectedSoundId) || dm.sounds[0];

  const handleStepPointerDown = (
    e: React.PointerEvent<HTMLButtonElement>,
    soundId: string,
    stepIdx: number,
    isLit: boolean
  ) => {
    e.preventDefault();
    setSelectedSoundId(soundId);
    pushHistory();
    if (e.button === 2) {
      paintModeRef.current = 'off';
      setDrumStep(track.id, dm.activePattern, soundId, stepIdx, false);
    } else {
      const nextState = !isLit;
      paintModeRef.current = nextState ? 'on' : 'off';
      setDrumStep(track.id, dm.activePattern, soundId, stepIdx, nextState);
      if (nextState) audioEngine.triggerLiveDrum(track.id, soundId);
    }
  };

  const handleStepPointerEnter = (soundId: string, stepIdx: number, isLit: boolean) => {
    if (paintModeRef.current === 'none') return;
    const target = paintModeRef.current === 'on';
    if (isLit === target) return;
    setDrumStep(track.id, dm.activePattern, soundId, stepIdx, target);
    if (target) audioEngine.triggerLiveDrum(track.id, soundId);
  };

  const handleVelAdjust = (e: React.PointerEvent<HTMLDivElement>, stepIdx: number) => {
    if (!selectedSound) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const norm = clamp(1 - (e.clientY - rect.top) / rect.height, 0.08, 1);
    const vel = 0.1 + norm * 1.15;
    setDrumStepVelocity(track.id, dm.activePattern, selectedSound.id, stepIdx, vel);
  };

  return (
    <div
      className="h-full bg-[#1d2229] flex flex-col select-none"
      onContextMenu={(e) => e.preventDefault()}
    >
      {/* Channel Rack Top Header */}
      <div className="px-2.5 py-1.5 md:py-1 bg-gradient-to-b from-[#2f3641] to-[#232831] border-b border-[#12151a] flex flex-nowrap md:flex-wrap items-center justify-between gap-1.5 shrink-0 overflow-x-auto no-scrollbar">
        <div className="flex flex-nowrap md:flex-wrap items-center gap-1.5 shrink-0">
          {/* Pattern Selector A-H */}
          <div className="flex items-center gap-0.5 bg-[#161a20] border border-[#12151a] rounded p-0.5">
            {DRUM_PATTERN_IDS.map((pid) => (
              <button
                key={pid}
                onClick={() => setDrumActivePattern(track.id, pid)}
                onMouseEnter={() => setHintText(`Cambiar a Patrón ${pid}`)}
                className={`w-5 h-5 rounded-[3px] text-[9.5px] font-mono font-bold transition-colors ${
                  dm.activePattern === pid
                    ? 'bg-[#ff7a1a] text-[#140a02] shadow-[0_0_8px_rgba(255,122,26,0.5)]'
                    : 'text-[#9aa4b3] hover:text-white hover:bg-[#2a313c]'
                }`}
              >
                {pid}
              </button>
            ))}
          </div>

          {/* Kit Selector */}
          <select
            value={dm.kit}
            onChange={(e) => setDrumKit(track.id, e.target.value as DrumKitId)}
            onMouseEnter={() => setHintText('Seleccionar kit de batería (8 kits)')}
            className="bg-[#161a20] border border-[#343c49] rounded px-1.5 py-0.5 text-[10.5px] font-semibold text-white outline-none cursor-pointer"
          >
            {DRUM_KITS.map((k) => (
              <option key={k.id} value={k.id}>
                {k.name}
              </option>
            ))}
          </select>

          {/* Kick Selector + preview */}
          <div className="flex items-center gap-0.5">
            <select
              value={activeKick}
              onChange={(e) => {
                setDrumKickStyle(track.id, e.target.value as KickStyleId);
                audioEngine.triggerLiveDrum(track.id, 'kick');
              }}
              onMouseEnter={() => setHintText('Elegir estilo de Kick (10 sintetizados pro)')}
              className="bg-[#161a20] border border-[#ff7a1a]/50 rounded px-1.5 py-0.5 text-[10.5px] font-semibold text-[#ffd0a6] outline-none cursor-pointer max-w-[140px]"
            >
              {KICK_STYLES.map((k) => (
                <option key={k.id} value={k.id} className="bg-[#1b1f26] text-white">
                  Kick: {k.name}
                </option>
              ))}
            </select>
            <button
              onClick={() => audioEngine.triggerLiveDrum(track.id, 'kick')}
              title="Escuchar Kick"
              className="p-1 rounded bg-[#ff7a1a]/20 hover:bg-[#ff7a1a] text-[#ff9138] hover:text-[#12151a] transition-colors"
            >
              <Volume2 size={10} />
            </button>
          </div>

          {/* Swing control */}
          <div
            className="flex items-center gap-1.5 bg-[#161a20] border border-[#343c49] rounded px-2 py-0.5"
            onMouseEnter={() => setHintText('Swing real: desplaza pasos impares para groove humano')}
          >
            <span className="text-[9.5px] font-bold text-[#ffb877]">SWING</span>
            <input
              type="range"
              min={0}
              max={75}
              step={1}
              value={swing}
              onChange={(e) => setDrumSwing(track.id, parseInt(e.target.value, 10))}
              className="bl-slider bl-slider-accent w-14"
            />
            <span className="text-[9.5px] font-mono text-white w-7 text-right tabular-nums">
              {swing}%
            </span>
          </div>

          {/* 16 / 32 Steps toggle */}
          <div className="flex items-center bg-[#161a20] border border-[#343c49] rounded overflow-hidden">
            {([16, 32] as const).map((cnt) => (
              <button
                key={cnt}
                onClick={() => setDrumStepCount(track.id, cnt)}
                onMouseEnter={() => setHintText(`Secuenciador de ${cnt} pasos`)}
                className={`px-1.5 py-0.5 text-[9.5px] font-mono font-bold transition-colors ${
                  stepCount === cnt
                    ? 'bg-[#7ce838] text-[#11190b]'
                    : 'text-[#8e99a8] hover:text-white'
                }`}
              >
                {cnt}
              </button>
            ))}
          </div>

          {/* Groove Presets */}
          <div className="flex items-center gap-1">
            <Sparkles size={10.5} className="text-[#65cea0]" />
            <select
              defaultValue=""
              onChange={(e) => {
                const id = e.target.value;
                if (!id) return;
                const preset = DRUM_GROOVE_PRESETS.find((g) => g.id === id);
                if (!preset) return;
                applyDrumGroovePreset(
                  track.id,
                  dm.activePattern,
                  preset.pattern,
                  preset.recommendedKit
                );
                addToast(`Groove "${preset.name}" cargado en Patrón ${dm.activePattern}`, 'success');
                e.target.value = '';
              }}
              className="bg-[#161a20] border border-[#65cea0]/45 rounded px-1.5 py-0.5 text-[10.5px] font-semibold text-[#7de6b8] outline-none cursor-pointer"
            >
              <option value="" className="bg-[#1b1f26]">
                Groove...
              </option>
              {DRUM_GROOVE_PRESETS.map((g) => (
                <option key={g.id} value={g.id} className="bg-[#1b1f26] text-white">
                  {g.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            onClick={() => setShowGraph((v) => !v)}
            onMouseEnter={() => setHintText('Graph Editor: esculpir velocidad por paso')}
            className={`flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold border transition-colors ${
              showGraph
                ? 'bg-[#65cea0]/25 border-[#65cea0] text-[#8ef0c4]'
                : 'bg-[#2a313c] border-[#15181e] text-[#c2cbd9] hover:text-white'
            }`}
          >
            <BarChart3 size={11} /> Graph (Vel)
          </button>
          <button
            onClick={() => clearDrumPattern(track.id, dm.activePattern)}
            title="Limpiar patrón actual"
            className="flex items-center gap-1 px-2 py-0.5 rounded bg-[#2a313c] hover:bg-[#384150] border border-[#15181e] text-[10px] font-semibold text-[#cfd7e3]"
          >
            <Trash2 size={10.5} /> Limpiar
          </button>
          <button
            onClick={() => insertDrumClipAtPlayhead(track.id)}
            className="daw-btn-primary flex items-center gap-1 px-2.5 py-0.5 rounded text-[10px] font-extrabold text-[#160b03]"
          >
            <Plus size={11} /> Playlist ({dm.activePattern})
          </button>
        </div>
      </div>

      {/* Main Channel Rack Matrix */}
      <div className="flex-1 min-h-0 overflow-auto px-2 md:px-2.5 py-1.5">
        <div
          className="space-y-1.5 md:space-y-1"
          style={{
            minWidth: isMobile
              ? stepCount === 32
                ? 860
                : 540
              : stepCount === 32
                ? 1080
                : 760,
          }}
        >
          {/* Direct-DOM Step Playhead LED Strip */}
          <div className="flex items-center gap-1.5 pb-0.5">
            <div className="sticky left-0 z-10 bg-[#1d2229] w-[144px] md:w-[272px] shrink-0 text-[9px] font-mono text-[#7c8798] px-1 flex justify-between">
              <span>{isMobile ? 'CANAL' : 'LED · VOL · PAN'}</span>
              <span className="hidden md:inline">Clic izq: pintar · Der: borrar</span>
            </div>
            <div
              ref={ledStripRef}
              className="flex-1 grid gap-[3px]"
              style={{ gridTemplateColumns: `repeat(${stepCount}, minmax(0, 1fr))` }}
            >
              {stepIndices.map((idx) => (
                <div
                  key={idx}
                  data-step-col={idx}
                  className="h-[5px] rounded-full transition-colors"
                  style={{
                    backgroundColor: Math.floor(idx / 4) % 2 === 0 ? '#2b323d' : '#3a2c30',
                  }}
                />
              ))}
            </div>
          </div>

          {/* Channel Rows */}
          {dm.sounds.map((sound) => {
            const row = activePat[sound.id] || [];
            const isSelRow = selectedSound?.id === sound.id;
            const isKick = sound.id === 'kick';
            return (
              <div key={sound.id} className="flex items-center gap-1.5">
                {/* Left FL Channel Header (sticky on mobile scroll) */}
                <div
                  className={`sticky left-0 z-10 w-[144px] md:w-[272px] shrink-0 flex items-center gap-1 px-1.5 py-0.5 rounded-[4px] border transition-colors ${
                    isSelRow
                      ? 'bg-[#2c3440] border-[#ff7a1a]/65'
                      : 'bg-[#232831] border-[#14171d] hover:border-[#37404f]'
                  }`}
                >
                  {/* Lime-Green Mute LED */}
                  <button
                    onClick={() => updateDrumSound(track.id, sound.id, { muted: !sound.muted })}
                    title={sound.muted ? 'Activar canal' : 'Silenciar canal'}
                    className="w-4 h-4 md:w-3.5 md:h-3.5 rounded-full bg-[#14171d] border border-[#0b0d10] flex items-center justify-center shrink-0"
                  >
                    <span
                      className={`w-2 h-2 rounded-full ${
                        sound.muted ? 'bg-[#363d48]' : 'fl-led-green'
                      }`}
                    />
                  </button>

                  {/* Solo */}
                  <button
                    onClick={() => updateDrumSound(track.id, sound.id, { solo: !sound.solo })}
                    className={`w-4 h-5 md:w-3.5 md:h-4 rounded-[2px] text-[7.5px] font-bold shrink-0 ${
                      sound.solo ? 'bg-[#3B82F6] text-white' : 'bg-[#171b22] text-[#7c8796]'
                    }`}
                  >
                    S
                  </button>

                  {/* Vol & Pan mini sliders (desktop only) */}
                  <input
                    type="range"
                    min={0}
                    max={1.4}
                    step={0.02}
                    value={sound.volume}
                    onChange={(e) =>
                      updateDrumSound(track.id, sound.id, { volume: parseFloat(e.target.value) })
                    }
                    title={`Volumen ${sound.name}: ${Math.round(sound.volume * 100)}%`}
                    className="hidden md:block bl-slider w-10 shrink-0"
                  />
                  <input
                    type="range"
                    min={-1}
                    max={1}
                    step={0.05}
                    value={sound.pan}
                    onChange={(e) =>
                      updateDrumSound(track.id, sound.id, { pan: parseFloat(e.target.value) })
                    }
                    title={`Paneo: ${sound.pan.toFixed(2)}`}
                    className="hidden md:block bl-slider w-8 shrink-0"
                  />

                  {/* Beveled Channel Button */}
                  <button
                    onClick={() => {
                      setSelectedSoundId(sound.id);
                      audioEngine.triggerLiveDrum(track.id, sound.id);
                    }}
                    title={`Probar y seleccionar ${sound.name} para Graph Editor`}
                    className={`flex-1 min-w-0 h-[30px] md:h-[22px] rounded-[3px] px-1.5 text-[10px] font-bold text-left truncate border transition-all active:brightness-125 ${
                      isKick
                        ? 'bg-gradient-to-b from-[#49382d] to-[#32261f] border-[#6e4c36] text-[#ffd4a6]'
                        : isSelRow
                          ? 'bg-gradient-to-b from-[#3d4654] to-[#2c333f] border-[#606c80] text-white'
                          : 'bg-gradient-to-b from-[#353d4a] to-[#272d36] border-[#15181e] text-[#dce2ec]'
                    }`}
                  >
                    {sound.shortName}
                  </button>

                  {/* 1-Click Row Fill pills */}
                  <button
                    onClick={() => fillDrumRow(track.id, dm.activePattern, sound.id, 2)}
                    onMouseEnter={() => setHintText(`Rellenar ${sound.shortName} cada 2 pasos`)}
                    className="hidden sm:inline-flex items-center px-1 h-[18px] rounded-[2px] bg-[#1a1e24] hover:bg-[#ff7a1a] hover:text-[#12151a] border border-[#2d3542] text-[8px] font-mono font-bold text-[#9ca7b8] shrink-0"
                  >
                    2p
                  </button>
                  <button
                    onClick={() => fillDrumRow(track.id, dm.activePattern, sound.id, 4)}
                    onMouseEnter={() => setHintText(`Rellenar ${sound.shortName} cada 4 pasos`)}
                    className="hidden sm:inline-flex items-center px-1 h-[18px] rounded-[2px] bg-[#1a1e24] hover:bg-[#7ce838] hover:text-[#11190b] border border-[#2d3542] text-[8px] font-mono font-bold text-[#9ca7b8] shrink-0"
                  >
                    4p
                  </button>
                </div>

                {/* 2-Tone 4-Step Beveled Sequencer Grid */}
                <div
                  className="flex-1 grid gap-[3px]"
                  style={{ gridTemplateColumns: `repeat(${stepCount}, minmax(0, 1fr))` }}
                >
                  {stepIndices.map((stepIdx) => {
                    const isLit = Boolean(row[stepIdx]);
                    const isGroupB = Math.floor(stepIdx / 4) % 2 === 1;
                    const vel = activeVels[sound.id]?.[stepIdx] ?? 1.0;
                    const btnClass = isLit
                      ? isGroupB
                        ? 'fl-step-on-b'
                        : 'fl-step-on-a'
                      : isGroupB
                        ? 'fl-step-b'
                        : 'fl-step-a';
                    return (
                      <button
                        key={stepIdx}
                        onPointerDown={(e) => handleStepPointerDown(e, sound.id, stepIdx, isLit)}
                        onPointerEnter={() => handleStepPointerEnter(sound.id, stepIdx, isLit)}
                        style={{ opacity: isLit ? clamp(0.45 + vel * 0.55, 0.45, 1) : 1 }}
                        className={`h-[32px] md:h-[24px] rounded-[3px] transition-transform active:scale-95 ${btnClass}`}
                        title={`${sound.shortName} · Paso ${stepIdx + 1} · Vel ${Math.round(vel * 100)}%`}
                      />
                    );
                  })}
                </div>
              </div>
            );
          })}

          {/* Inline Graph Editor (Per-Step Velocity Bars) */}
          {showGraph && selectedSound && (
            <div className="flex items-stretch gap-1.5 pt-1.5 border-t border-[#12151a]">
              <div className="sticky left-0 z-10 w-[144px] md:w-[272px] shrink-0 bg-[#1a1f26] border border-[#2c3442] rounded-[4px] px-2 py-1 flex flex-col justify-between">
                <div className="flex items-center justify-between">
                  <span className="text-[9.5px] font-bold text-[#65cea0] uppercase tracking-wider">
                    Graph · Velocity
                  </span>
                  <span className="text-[10px] font-mono font-bold text-white">
                    {selectedSound.shortName}
                  </span>
                </div>
                <span className="text-[8.5px] text-[#7c8798]">
                  Arrastrá sobre las barras para acentuar golpes (10%–125%)
                </span>
              </div>
              <div
                className="flex-1 h-[48px] bg-[#14181e] border border-[#2c3442] rounded-[4px] p-1 grid gap-[3px]"
                style={{ gridTemplateColumns: `repeat(${stepCount}, minmax(0, 1fr))` }}
              >
                {stepIndices.map((stepIdx) => {
                  const isLit = Boolean((activePat[selectedSound.id] || [])[stepIdx]);
                  const vel = activeVels[selectedSound.id]?.[stepIdx] ?? 1.0;
                  const pct = Math.round(((vel - 0.1) / 1.15) * 100);
                  return (
                    <div
                      key={stepIdx}
                      onPointerDown={(e) => {
                        e.preventDefault();
                        pushHistory();
                        velDragRef.current = true;
                        handleVelAdjust(e, stepIdx);
                      }}
                      onPointerMove={(e) => {
                        if (!velDragRef.current) return;
                        handleVelAdjust(e, stepIdx);
                      }}
                      className="h-full flex items-end justify-center cursor-ns-resize bg-[#1c222b]/80 rounded-[2px] overflow-hidden"
                      title={`Paso ${stepIdx + 1}: ${Math.round(vel * 100)}%`}
                    >
                      <div
                        className="w-full rounded-t-[2px] transition-[height] duration-75"
                        style={{
                          height: `${Math.max(8, pct)}%`,
                          background: isLit
                            ? 'linear-gradient(180deg, #9cf5cb 0%, #65cea0 100%)'
                            : 'rgba(101, 206, 160, 0.25)',
                        }}
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
