import React, { useEffect, useMemo, useState } from 'react';
import {
  Grid3x3,
  Loader2,
  Package,
  Play,
  Plus,
  Search,
  ShieldCheck,
  Square,
} from 'lucide-react';
import {
  FREE_SAMPLE_CATALOG,
  FREE_SAMPLER_PACKS,
  SAMPLE_CATEGORY_META,
  createSamplerPadFromSample,
  loadFreePackIntoSampler,
  loadFreeSampleIntoRegistry,
  previewFreeSample,
  stopFreeSamplePreview,
  type FreeSampleCategory,
  type FreeSampleItem,
} from '../../audio/samples/FreeSampleCatalog';
import { analyzeAudioBufferTempoAndKey } from '../../audio/analysis/BeatAnalyzer';
import { useStudioStore } from '../../store/useStudioStore';
import { secondsToBeats, uid } from '../../utils/music';

export const SampleLibraryView: React.FC = () => {
  const project = useStudioStore((s) => s.project);
  const selectedTrackId = useStudioStore((s) => s.selectedTrackId);
  const selectedPadIndex = useStudioStore((s) => s.selectedPadIndex);
  const addTrack = useStudioStore((s) => s.addTrack);
  const addClip = useStudioStore((s) => s.addClip);
  const updateSamplerPad = useStudioStore((s) => s.updateSamplerPad);
  const replaceAllSamplerPads = useStudioStore((s) => s.replaceAllSamplerPads);
  const setBeatAnalysisBanner = useStudioStore((s) => s.setBeatAnalysisBanner);
  const setActiveDockTab = useStudioStore((s) => s.setActiveDockTab);
  const addToast = useStudioStore((s) => s.addToast);

  const [category, setCategory] = useState<FreeSampleCategory>('all');
  const [query, setQuery] = useState('');
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [actionId, setActionId] = useState<string | null>(null);
  const [loadingPackId, setLoadingPackId] = useState<string | null>(null);
  const [packProgress, setPackProgress] = useState<{ done: number; total: number }>({
    done: 0,
    total: 16,
  });

  useEffect(() => {
    return () => {
      stopFreeSamplePreview();
    };
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return FREE_SAMPLE_CATALOG.filter((item) => {
      if (category !== 'all' && item.category !== category) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.source.toLowerCase().includes(q) ||
        item.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [category, query]);

  const handleTogglePlay = async (item: FreeSampleItem) => {
    if (playingId === item.id) {
      stopFreeSamplePreview();
      setPlayingId(null);
      return;
    }
    setLoadingId(item.id);
    try {
      setPlayingId(item.id);
      await previewFreeSample(item, () => {
        setPlayingId((cur) => (cur === item.id ? null : cur));
      });
    } catch (err) {
      setPlayingId(null);
      addToast(
        err instanceof Error ? err.message : 'No se pudo reproducir el sample',
        'error'
      );
    } finally {
      setLoadingId(null);
    }
  };

  const ensureSamplerTrack = () => {
    const existing =
      project.tracks.find((t) => t.id === selectedTrackId && t.type === 'sampler') ||
      project.tracks.find((t) => t.type === 'sampler');
    if (existing) return existing;
    return addTrack('sampler', 'Sampler CC0', { autoArm: false });
  };

  const handleSendToPad = async (item: FreeSampleItem) => {
    setActionId(`pad:${item.id}`);
    try {
      const { bufferId } = await loadFreeSampleIntoRegistry(item);
      const samplerTrack = ensureSamplerTrack();
      updateSamplerPad(
        samplerTrack.id,
        selectedPadIndex,
        createSamplerPadFromSample(selectedPadIndex, item, bufferId)
      );
      addToast(
        `"${item.name}" cargado en Pad ${selectedPadIndex + 1} (${samplerTrack.name})`,
        'success'
      );
    } catch (err) {
      addToast(
        err instanceof Error ? err.message : 'Error al cargar en pad',
        'error'
      );
    } finally {
      setActionId(null);
    }
  };

  const handleAddToTrack = async (item: FreeSampleItem) => {
    setActionId(`track:${item.id}`);
    try {
      const isFirstClip = project.clips.length === 0;
      const { bufferId, buffer } = await loadFreeSampleIntoRegistry(item);
      const track = addTrack('voice', item.name.slice(0, 22), { autoArm: false });
      const clipId = uid('clip');
      const durBeats = Math.max(0.5, secondsToBeats(buffer.duration, project.bpm));

      let detectedBpm: number | undefined;
      let detectedKey = undefined;
      let detectedScale = undefined;
      let detectedBpmConfidence: number | undefined;
      let detectedKeyConfidence: number | undefined;

      if (item.isLoop && buffer.duration >= 1.2) {
        try {
          const analysis = await analyzeAudioBufferTempoAndKey(buffer);
          detectedBpm = analysis.bpm;
          detectedKey = analysis.key;
          detectedScale = analysis.scale;
          detectedBpmConfidence = analysis.bpmConfidence;
          detectedKeyConfidence = analysis.keyConfidence;

          if (isFirstClip && analysis.bpmConfidence >= 0.3) {
            setBeatAnalysisBanner({
              clipId,
              clipName: item.name,
              detectedBpm: analysis.bpm,
              detectedKey: analysis.key,
              detectedScale: analysis.scale,
              bpmConfidence: analysis.bpmConfidence,
              keyConfidence: analysis.keyConfidence,
              hasHarmonicContent: analysis.hasHarmonicContent,
              applied: false,
            });
          }
        } catch {
          // Non-fatal analysis failure
        }
      }

      addClip({
        id: clipId,
        trackId: track.id,
        name: item.name,
        type: 'audio',
        startBeat: 0,
        durationBeats: durBeats,
        offsetSec: 0,
        loopLengthBeats: item.isLoop ? durBeats : 0,
        gainDb: 0,
        fadeInSec: 0.005,
        fadeOutSec: 0.02,
        audioBufferId: bufferId,
        detectedBpm,
        detectedKey,
        detectedScale,
        detectedBpmConfidence,
        detectedKeyConfidence,
      });

      addToast(`"${item.name}" añadido a nueva pista`, 'success');
    } catch (err) {
      addToast(
        err instanceof Error ? err.message : 'Error al añadir a pista',
        'error'
      );
    } finally {
      setActionId(null);
    }
  };

  const handleLoadPack = async (packId: string) => {
    const pack = FREE_SAMPLER_PACKS.find((p) => p.id === packId);
    if (!pack || loadingPackId) return;
    setLoadingPackId(packId);
    setPackProgress({ done: 0, total: 16 });
    try {
      const pads = await loadFreePackIntoSampler(packId, (done, total) => {
        setPackProgress({ done, total });
      });
      const samplerTrack = ensureSamplerTrack();
      replaceAllSamplerPads(samplerTrack.id, pads);
      const loadedCount = pads.filter((p) => p.audioBufferId).length;
      addToast(
        `Pack "${pack.name}" cargado (${loadedCount}/16 pads CC0)`,
        'success'
      );
      setActiveDockTab('sampler');
    } catch (err) {
      addToast(
        err instanceof Error ? err.message : 'Error cargando pack CC0',
        'error'
      );
    } finally {
      setLoadingPackId(null);
    }
  };

  return (
    <div className="h-full bg-[#121216] p-2.5 flex flex-col gap-2 overflow-hidden">
      {/* Header: title, CC0 badge, search, pack pills */}
      <div className="flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/35 text-emerald-300 text-[10px] font-bold whitespace-nowrap">
            <ShieldCheck size={12} />
            CC0 1.0 · Sin Derechos ({FREE_SAMPLE_CATALOG.length})
          </div>
          <span className="hidden xl:inline text-[10.5px] text-[#8A8A98] truncate">
            Dominio público listo para samplear (WAV/FLAC) · Destino Pad {selectedPadIndex + 1}
          </span>
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <div className="relative flex-1 sm:flex-initial">
            <Search
              size={12}
              className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[#7A7A88]"
            />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar kick, 808, amen, vinilo..."
              className="pl-7 pr-2.5 py-1.5 sm:py-1 rounded-md bg-[#1A1A22] border border-[#2D2D38] focus:border-[#06B6D4] text-[11px] text-white placeholder-[#6A6A76] outline-none w-full sm:w-[220px]"
            />
          </div>
        </div>
      </div>

      {/* Category pills + 1-click CC0 Sampler packs */}
      <div className="flex items-center justify-between gap-2 shrink-0 overflow-x-auto pb-0.5">
        <div className="flex items-center gap-1 shrink-0">
          {SAMPLE_CATEGORY_META.map((cat) => {
            const active = category === cat.id;
            return (
              <button
                key={cat.id}
                onClick={() => setCategory(cat.id)}
                className={`px-2 py-0.5 rounded-md text-[10.5px] font-semibold whitespace-nowrap border transition-colors ${
                  active
                    ? 'bg-[#06B6D4]/20 border-[#06B6D4]/60 text-[#67E8F9]'
                    : 'bg-[#191920] border-[#282833] text-[#9A9AA8] hover:text-white hover:border-[#3A3A4A]'
                }`}
              >
                {cat.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <span className="text-[9.5px] uppercase tracking-wider font-bold text-[#6E6E7C] mr-0.5 flex items-center gap-1">
            <Package size={11} /> Packs:
          </span>
          {FREE_SAMPLER_PACKS.map((pack) => {
            const busy = loadingPackId === pack.id;
            return (
              <button
                key={pack.id}
                onClick={() => handleLoadPack(pack.id)}
                disabled={Boolean(loadingPackId)}
                title={pack.tagline}
                style={{ borderColor: busy ? pack.color : undefined }}
                className="px-2 py-0.5 rounded-md bg-[#1B1B24] hover:bg-[#252532] border border-[#2F2F3D] text-[10px] font-semibold text-[#E4E4EE] flex items-center gap-1 whitespace-nowrap disabled:opacity-60 transition-colors"
              >
                {busy ? (
                  <>
                    <Loader2 size={10} className="animate-spin text-[#06B6D4]" />
                    {packProgress.done}/{packProgress.total}
                  </>
                ) : (
                  <>
                    <span
                      className="w-1.5 h-1.5 rounded-full"
                      style={{ backgroundColor: pack.color }}
                    />
                    {pack.name.replace(' CC0', '')}
                  </>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Scrollable sample grid */}
      <div className="flex-1 min-h-0 overflow-y-auto pr-1">
        {filtered.length === 0 ? (
          <div className="h-full flex items-center justify-center text-xs text-[#7A7A86]">
            No se encontraron samples CC0 para "{query}".
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-1.5">
            {filtered.map((item) => {
              const isPlaying = playingId === item.id;
              const isLoading = loadingId === item.id;
              const busyPad = actionId === `pad:${item.id}`;
              const busyTrack = actionId === `track:${item.id}`;
              return (
                <div
                  key={item.id}
                  className={`group flex items-center gap-2 px-2 py-1.5 rounded-lg border transition-all ${
                    isPlaying
                      ? 'bg-[#1D2430] border-[#06B6D4]/60 shadow-[0_0_12px_rgba(6,182,212,0.14)]'
                      : 'bg-[#17171E] border-[#252530] hover:border-[#39394A] hover:bg-[#1C1C26]'
                  }`}
                >
                  <button
                    onClick={() => handleTogglePlay(item)}
                    title={isPlaying ? 'Detener' : 'Escuchar muestra'}
                    style={{
                      backgroundColor: isPlaying ? item.color : `${item.color}22`,
                      color: isPlaying ? '#09090B' : item.color,
                    }}
                    className="w-7 h-7 rounded-md shrink-0 flex items-center justify-center transition-transform active:scale-95"
                  >
                    {isLoading ? (
                      <Loader2 size={12} className="animate-spin" />
                    ) : isPlaying ? (
                      <Square size={10} fill="currentColor" />
                    ) : (
                      <Play size={11} fill="currentColor" className="ml-0.5" />
                    )}
                  </button>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[11.5px] font-semibold text-white truncate">
                        {item.name}
                      </span>
                      {item.isLoop && (
                        <span className="px-1 rounded text-[8.5px] font-bold bg-[#06B6D4]/20 text-[#67E8F9] border border-[#06B6D4]/30 shrink-0">
                          LOOP
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 text-[9.5px] text-[#8A8A98]">
                      <span className="truncate">{item.source}</span>
                      <span>·</span>
                      <span className="uppercase font-mono">{item.format}</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      onClick={() => handleSendToPad(item)}
                      disabled={Boolean(actionId)}
                      title={`Cargar en Pad ${selectedPadIndex + 1} del Sampler`}
                      className="px-1.5 py-1 rounded bg-[#23232F] hover:bg-[#10B981] hover:text-[#0C120E] text-[#D8D8E4] text-[9.5px] font-bold flex items-center gap-0.5 transition-colors disabled:opacity-50"
                    >
                      {busyPad ? (
                        <Loader2 size={10} className="animate-spin" />
                      ) : (
                        <Grid3x3 size={10} />
                      )}
                      Pad
                    </button>
                    <button
                      onClick={() => handleAddToTrack(item)}
                      disabled={Boolean(actionId)}
                      title="Crear nueva pista con este audio"
                      className="px-1.5 py-1 rounded bg-[#23232F] hover:bg-[#F12C18] text-[#D8D8E4] hover:text-white text-[9.5px] font-bold flex items-center gap-0.5 transition-colors disabled:opacity-50"
                    >
                      {busyTrack ? (
                        <Loader2 size={10} className="animate-spin" />
                      ) : (
                        <Plus size={10} />
                      )}
                      Pista
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
