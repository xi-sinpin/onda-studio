import React, { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Folder,
  FolderOpen,
  Layers,
  Loader2,
  Piano,
  Plus,
  Search,
  Sliders,
  Volume2,
  X,
} from 'lucide-react';
import { useStudioStore } from '../../store/useStudioStore';
import {
  FREE_SAMPLE_CATALOG,
  SAMPLE_CATEGORY_META,
  loadFreeSampleIntoRegistry,
  previewFreeSample,
  stopFreeSamplePreview,
  type FreeSampleItem,
} from '../../audio/samples/FreeSampleCatalog';
import { INSTRUMENT_PRESETS } from '../../audio/instruments/SynthEngine';
import { FX_CATALOG, FX_CATEGORIES } from '../../audio/fx/fxCatalog';
import { DRUM_PATTERN_IDS } from '../../audio/instruments/DrumEngine';
import { secondsToBeats, uid } from '../../utils/music';

type BrowserTab = 'packs' | 'synths' | 'fx' | 'patterns';

export const SideBrowser: React.FC<{ fullWidth?: boolean }> = ({ fullWidth = false }) => {
  const project = useStudioStore((s) => s.project);
  const selectedTrackId = useStudioStore((s) => s.selectedTrackId);
  const addTrack = useStudioStore((s) => s.addTrack);
  const addClip = useStudioStore((s) => s.addClip);
  const setInstrumentPreset = useStudioStore((s) => s.setInstrumentPreset);
  const addFxPlugin = useStudioStore((s) => s.addFxPlugin);
  const openVocalFreshForTrack = useStudioStore((s) => s.openVocalFreshForTrack);
  const setDrumActivePattern = useStudioStore((s) => s.setDrumActivePattern);
  const insertDrumClipAtPlayhead = useStudioStore((s) => s.insertDrumClipAtPlayhead);
  const setActiveDockTab = useStudioStore((s) => s.setActiveDockTab);
  const setBrowserOpen = useStudioStore((s) => s.setBrowserOpen);
  const setHintText = useStudioStore((s) => s.setHintText);
  const addToast = useStudioStore((s) => s.addToast);

  const [tab, setTab] = useState<BrowserTab>('packs');
  const [query, setQuery] = useState('');
  const [openFolders, setOpenFolders] = useState<Record<string, boolean>>({
    kicks: true,
    '808s': true,
    snares: false,
    hats: false,
    percs: false,
    loops: true,
    melodias: false,
    fx: false,
  });
  const [openFxCats, setOpenFxCats] = useState<Record<string, boolean>>({
    Dinámica: true,
    'Tono y Espacialidad': true,
    Reverb: true,
  });
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [loadingId, setLoadingId] = useState<string | null>(null);

  const q = query.trim().toLowerCase();

  const sampleGroups = useMemo(() => {
    const cats = SAMPLE_CATEGORY_META.filter((c) => c.id !== 'all');
    return cats
      .map((c) => ({
        ...c,
        items: FREE_SAMPLE_CATALOG.filter((item) => {
          if (item.category !== c.id) return false;
          if (!q) return true;
          return (
            item.name.toLowerCase().includes(q) ||
            item.tags.some((t) => t.toLowerCase().includes(q))
          );
        }),
      }))
      .filter((g) => g.items.length > 0);
  }, [q]);

  const activeDrumTrack =
    project.tracks.find((t) => t.id === selectedTrackId && t.type === 'drums') ||
    project.tracks.find((t) => t.type === 'drums') ||
    null;

  const handleAudition = async (item: FreeSampleItem) => {
    if (playingId === item.id) {
      stopFreeSamplePreview();
      setPlayingId(null);
      return;
    }
    setLoadingId(item.id);
    setHintText(`Escuchando ${item.name} (${item.format.toUpperCase()} CC0)`);
    try {
      setPlayingId(item.id);
      await previewFreeSample(item, () => {
        setPlayingId((cur) => (cur === item.id ? null : cur));
      });
    } catch {
      setPlayingId(null);
      addToast(`No se pudo reproducir "${item.name}"`, 'error');
    } finally {
      setLoadingId(null);
    }
  };

  const handleAddSampleTrack = async (item: FreeSampleItem, e: React.MouseEvent) => {
    e.stopPropagation();
    setLoadingId(item.id);
    try {
      const { bufferId, buffer } = await loadFreeSampleIntoRegistry(item);
      const track = addTrack('voice', item.name.slice(0, 20), { autoArm: false });
      const durBeats = Math.max(0.5, secondsToBeats(buffer.duration, project.bpm));
      addClip({
        id: uid('clip'),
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
      });
      addToast(`"${item.name}" enviado a Playlist`, 'success');
    } catch {
      addToast('Error al cargar muestra', 'error');
    } finally {
      setLoadingId(null);
    }
  };

  const handlePickSynth = (presetId: typeof INSTRUMENT_PRESETS[number]['id'], name: string) => {
    const sel = project.tracks.find((t) => t.id === selectedTrackId && t.type === 'instrument');
    const target = sel || addTrack('instrument', name, { autoArm: false });
    setInstrumentPreset(target.id, presetId);
    setActiveDockTab('instrument');
    setHintText(`Instrumento activo: ${name}`);
  };

  const handlePickFx = (fxType: typeof FX_CATALOG[number]['type'], name: string) => {
    let targetId = selectedTrackId;
    if (!targetId) {
      const tr = project.tracks[0] || addTrack('voice', 'Voz 1');
      targetId = tr.id;
    }
    if (fxType === 'vocal-fresh-v3') {
      openVocalFreshForTrack(targetId);
    } else {
      addFxPlugin(targetId, fxType);
      setActiveDockTab('fx');
    }
    addToast(`${name} añadido al rack FX`, 'success');
  };

  const handleSelectPattern = (pid: typeof DRUM_PATTERN_IDS[number]) => {
    const target = activeDrumTrack || addTrack('drums', 'Channel Rack', { autoArm: false });
    setDrumActivePattern(target.id, pid);
    setActiveDockTab('channel-rack');
    setHintText(`Patrón ${pid} activo en Channel Rack`);
  };

  const handleStampPattern = (pid: typeof DRUM_PATTERN_IDS[number], e: React.MouseEvent) => {
    e.stopPropagation();
    const target = activeDrumTrack || addTrack('drums', 'Channel Rack', { autoArm: false });
    setDrumActivePattern(target.id, pid);
    insertDrumClipAtPlayhead(target.id);
  };

  const TABS: { id: BrowserTab; label: string; icon: React.ReactNode }[] = [
    { id: 'packs', label: 'Packs', icon: <Folder size={12} /> },
    { id: 'synths', label: 'Sintet.', icon: <Piano size={12} /> },
    { id: 'fx', label: 'FX', icon: <Sliders size={12} /> },
    { id: 'patterns', label: 'Patr.', icon: <Layers size={12} /> },
  ];

  return (
    <aside
      className={`${
        fullWidth
          ? 'w-full flex-1 min-h-0'
          : 'w-[204px] shrink-0 border-r border-[#12151a]'
      } bg-[#1e232a] flex flex-col min-h-0 select-none shadow-[inset_-1px_0_0_rgba(255,255,255,0.04)]`}
    >
      {/* Browser Header */}
      <div className={`${fullWidth ? 'h-[40px] px-3' : 'h-[28px] px-2'} bg-gradient-to-b from-[#2b313b] to-[#222730] border-b border-[#12151a] flex items-center justify-between shrink-0`}>
        <span className={`${fullWidth ? 'text-xs' : 'text-[10px]'} font-bold uppercase tracking-wider text-[#cfd6e0]`}>
          Explorador
        </span>
        <button
          onClick={() => setBrowserOpen(false)}
          title="Ocultar explorador (F8)"
          className={`${fullWidth ? 'p-1.5' : 'p-0.5'} rounded text-[#8a94a3] hover:text-white hover:bg-[#353d4a]`}
        >
          <X size={fullWidth ? 16 : 12} />
        </button>
      </div>

      {/* Category Tabs */}
      <div className="grid grid-cols-4 bg-[#181c22] border-b border-[#12151a] shrink-0">
        {TABS.map((t) => {
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              onMouseEnter={() => setHintText(`Explorador → ${t.label}`)}
              className={`${fullWidth ? 'py-2.5 text-[10.5px]' : 'py-1.5 text-[9px]'} flex flex-col items-center justify-center gap-0.5 font-bold border-b-2 transition-colors ${
                active
                  ? 'bg-[#262c36] text-[#ff9138] border-[#ff7a1a]'
                  : 'text-[#8993a2] border-transparent hover:text-white hover:bg-[#20252d]'
              }`}
            >
              {t.icon}
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* Quick Filter */}
      {(tab === 'packs' || tab === 'fx' || tab === 'synths') && (
        <div className={`${fullWidth ? 'p-2' : 'p-1.5'} border-b border-[#12151a] bg-[#1a1f25] shrink-0`}>
          <div className="relative">
            <Search size={fullWidth ? 14 : 11} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[#6e7785]" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filtrar..."
              className={`w-full ${fullWidth ? 'pl-8 pr-3 py-1.5 text-xs' : 'pl-6 pr-2 py-0.5 text-[10.5px]'} rounded bg-[#12161b] border border-[#2d3440] focus:border-[#ff7a1a] text-white placeholder-[#5e6775] outline-none`}
            />
          </div>
        </div>
      )}

      {/* Tree Content */}
      <div className={`flex-1 min-h-0 overflow-y-auto py-1 ${fullWidth ? 'text-xs' : 'text-[11px]'}`}>
        {tab === 'packs' &&
          sampleGroups.map((group) => {
            const isOpen = q.length > 0 || Boolean(openFolders[group.id]);
            return (
              <div key={group.id}>
                <button
                  onClick={() =>
                    setOpenFolders((prev) => ({ ...prev, [group.id]: !prev[group.id] }))
                  }
                  className={`w-full ${fullWidth ? 'h-[38px] px-3' : 'h-[24px] px-2'} flex items-center gap-1.5 text-left font-semibold text-[#e6cbd1] hover:bg-[#282f3a] transition-colors`}
                >
                  {isOpen ? (
                    <ChevronDown size={fullWidth ? 14 : 11} className="text-[#8e98a8] shrink-0" />
                  ) : (
                    <ChevronRight size={fullWidth ? 14 : 11} className="text-[#8e98a8] shrink-0" />
                  )}
                  {isOpen ? (
                    <FolderOpen size={fullWidth ? 15 : 12} className="text-[#ff9138] shrink-0" />
                  ) : (
                    <Folder size={fullWidth ? 15 : 12} className="text-[#e08b4a] shrink-0" />
                  )}
                  <span className="truncate flex-1">{group.label}</span>
                  <span className="text-[10px] font-mono text-[#6e7786]">{group.items.length}</span>
                </button>
                {isOpen && (
                  <div className="pb-0.5">
                    {group.items.map((item) => {
                      const isPlaying = playingId === item.id;
                      const isBusy = loadingId === item.id;
                      return (
                        <div
                          key={item.id}
                          onClick={() => handleAudition(item)}
                          onMouseEnter={() =>
                            setHintText(`${item.name} · Clic = oír · + = añadir a Playlist`)
                          }
                          className={`group ${fullWidth ? 'h-[38px] pl-7 pr-2.5' : 'h-[22px] pl-6 pr-1.5'} flex items-center gap-2 cursor-pointer transition-colors ${
                            isPlaying
                              ? 'bg-[#ff7a1a]/20 text-[#ffd2a6]'
                              : 'text-[#b7c0ce] hover:bg-[#29303b] hover:text-white'
                          }`}
                        >
                          {isBusy ? (
                            <Loader2 size={12} className="animate-spin text-[#ff9138] shrink-0" />
                          ) : isPlaying ? (
                            <Volume2 size={12} className="text-[#7ce838] shrink-0" />
                          ) : (
                            <span
                              className="w-1.5 h-1.5 rounded-full shrink-0"
                              style={{ backgroundColor: item.color }}
                            />
                          )}
                          <span className={`truncate flex-1 ${fullWidth ? 'text-xs' : 'text-[10.5px]'}`}>{item.name}</span>
                          {item.isLoop && (
                            <span className="text-[8.5px] font-mono text-[#65cea0] opacity-80">LP</span>
                          )}
                          <button
                            onClick={(e) => handleAddSampleTrack(item, e)}
                            title="Añadir a nueva pista en Playlist"
                            className={`${fullWidth ? 'p-1.5 opacity-100 bg-[#27303d] border border-[#3a4659]' : 'p-0.5 opacity-0 group-hover:opacity-100'} rounded hover:bg-[#ff7a1a] hover:text-[#12151a] transition-all`}
                          >
                            <Plus size={fullWidth ? 13 : 10} />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}

        {tab === 'synths' && (
          <div className="space-y-0.5 px-1.5">
            {INSTRUMENT_PRESETS.filter((p) => !q || p.name.toLowerCase().includes(q)).map((p) => (
              <button
                key={p.id}
                onClick={() => handlePickSynth(p.id, p.name)}
                onMouseEnter={() => setHintText(`Abrir instrumento ${p.name}`)}
                className={`w-full ${fullWidth ? 'h-[38px] px-3' : 'h-[25px] px-2'} rounded flex items-center gap-2 text-left text-[#c4cddb] hover:bg-[#2a313c] hover:text-white transition-colors`}
              >
                <span
                  className="w-2.5 h-2.5 rounded-sm shrink-0"
                  style={{ backgroundColor: p.color }}
                />
                <span className={`truncate font-medium flex-1 ${fullWidth ? 'text-xs' : 'text-[10.5px]'}`}>{p.name}</span>
                {p.id === 'grand-piano' && (
                  <span className="text-[8.5px] font-bold px-1 rounded bg-[#7ce838]/20 text-[#7ce838]">
                    HD
                  </span>
                )}
              </button>
            ))}
          </div>
        )}

        {tab === 'fx' &&
          FX_CATEGORIES.map((cat) => {
            const items = FX_CATALOG.filter(
              (f) => f.category === cat && (!q || f.name.toLowerCase().includes(q) || f.shortName.toLowerCase().includes(q))
            );
            if (items.length === 0) return null;
            const isOpen = q.length > 0 || Boolean(openFxCats[cat]);
            return (
              <div key={cat}>
                <button
                  onClick={() =>
                    setOpenFxCats((prev) => ({ ...prev, [cat]: !prev[cat] }))
                  }
                  className={`w-full ${fullWidth ? 'h-[38px] px-3' : 'h-[24px] px-2'} flex items-center gap-1.5 text-left font-semibold text-[#c5d8ea] hover:bg-[#282f3a]`}
                >
                  {isOpen ? <ChevronDown size={fullWidth ? 14 : 11} /> : <ChevronRight size={fullWidth ? 14 : 11} />}
                  <span className="truncate flex-1">{cat}</span>
                  <span className="text-[9.5px] font-mono text-[#6e7786]">{items.length}</span>
                </button>
                {isOpen &&
                  items.map((fx) => (
                    <button
                      key={fx.type}
                      onClick={() => handlePickFx(fx.type, fx.name)}
                      onMouseEnter={() => setHintText(`Añadir FX: ${fx.name}`)}
                      className={`w-full ${fullWidth ? 'h-[36px] pl-7 pr-3' : 'h-[22px] pl-6 pr-2'} flex items-center gap-1.5 text-left text-[#b5bfce] hover:bg-[#29303b] hover:text-white`}
                    >
                      <span
                        className="w-1.5 h-1.5 rounded-full shrink-0"
                        style={{ backgroundColor: fx.color }}
                      />
                      <span className={`truncate flex-1 ${fullWidth ? 'text-xs' : 'text-[10.5px]'}`}>{fx.name}</span>
                      {fx.featured && (
                        <span className="text-[8px] font-bold px-1 rounded bg-[#06b6d4]/25 text-[#67e8f9]">
                          TOP
                        </span>
                      )}
                    </button>
                  ))}
              </div>
            );
          })}

        {tab === 'patterns' && (
          <div className="space-y-1 px-2">
            <div className="px-1.5 py-1 text-[10px] text-[#7c8696]">
              Patrones del Channel Rack
            </div>
            {DRUM_PATTERN_IDS.map((pid) => {
              const isActive = activeDrumTrack?.drumMachine.activePattern === pid;
              const pat = activeDrumTrack?.drumMachine.patterns[pid];
              const litCount = pat
                ? Object.values(pat).reduce((acc, row) => acc + row.filter(Boolean).length, 0)
                : 0;
              return (
                <div
                  key={pid}
                  onClick={() => handleSelectPattern(pid)}
                  onMouseEnter={() => setHintText(`Patrón ${pid} · Clic = editar · + = insertar`)}
                  className={`group ${fullWidth ? 'h-[38px] px-3' : 'h-[26px] px-2'} rounded flex items-center gap-2 cursor-pointer border transition-colors ${
                    isActive
                      ? 'bg-[#ff7a1a]/20 border-[#ff7a1a]/60 text-white'
                      : 'border-transparent text-[#c2cbd9] hover:bg-[#28303b]'
                  }`}
                >
                  <span
                    className={`w-2 h-2 rounded-full ${isActive ? 'fl-led-orange' : litCount > 0 ? 'fl-led-green' : 'bg-[#3c4553]'}`}
                  />
                  <span className={`${fullWidth ? 'text-xs' : 'text-[11px]'} font-semibold flex-1`}>Patrón {pid}</span>
                  {litCount > 0 && (
                    <span className="text-[9.5px] font-mono text-[#8e99a8]">{litCount}</span>
                  )}
                  <button
                    onClick={(e) => handleStampPattern(pid, e)}
                    title={`Insertar Patrón ${pid} en Playlist`}
                    className={`${fullWidth ? 'p-1.5 bg-[#27303d] border border-[#3a4659] opacity-100' : 'p-0.5 opacity-60 group-hover:opacity-100'} rounded hover:bg-[#ff7a1a] hover:text-[#12151a]`}
                  >
                    <Plus size={fullWidth ? 13 : 11} />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Footer credit */}
      <div className="px-2 py-1 border-t border-[#12151a] bg-[#181c22] text-[9px] text-[#6d7786] flex items-center justify-between shrink-0">
        <span>CC0 1.0 · Sin derechos</span>
        <span className="font-mono text-[#7ce838]">{FREE_SAMPLE_CATALOG.length}</span>
      </div>
    </aside>
  );
};
