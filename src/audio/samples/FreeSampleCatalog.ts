import type { SamplerPad } from '../../types/studio';
import { audioBufferRegistry } from '../AudioBufferRegistry';

export type FreeSampleCategory =
  | 'all'
  | 'kicks'
  | '808s'
  | 'snares'
  | 'hats'
  | 'percs'
  | 'loops'
  | 'melodias'
  | 'fx';

export interface FreeSampleItem {
  id: string;
  name: string;
  category: Exclude<FreeSampleCategory, 'all'>;
  source: 'Hard Trap CC0' | 'Bounce Urbano CC0' | 'Vintage Lo-Fi CC0' | 'Sonic Pi CC0';
  license: 'CC0 1.0';
  format: 'wav' | 'flac';
  primaryUrl: string;
  fallbackUrl: string;
  tags: string[];
  isLoop: boolean;
  color: string;
}

export interface FreeSamplerPack {
  id: string;
  name: string;
  tagline: string;
  color: string;
  sampleIds: string[]; // 16 items
}

export const SAMPLE_CATEGORY_META: { id: FreeSampleCategory; label: string }[] = [
  { id: 'all', label: 'Todos' },
  { id: 'kicks', label: 'Kicks' },
  { id: '808s', label: '808 / Bajo' },
  { id: 'snares', label: 'Snares / Claps' },
  { id: 'hats', label: 'Hi-Hats' },
  { id: 'percs', label: 'Percusión' },
  { id: 'loops', label: 'Loops / Breaks' },
  { id: 'melodias', label: 'Melodías / Pads' },
  { id: 'fx', label: 'FX / Vinilo' },
];

const BOOCHI_CDN = 'https://cdn.jsdelivr.net/gh/Boochi44/free-drum-samples@main/';
const BOOCHI_RAW = 'https://raw.githubusercontent.com/Boochi44/free-drum-samples/main/';
const SONIC_CDN = 'https://cdn.jsdelivr.net/gh/sonic-pi-net/sonic-pi@dev/etc/samples/';
const SONIC_RAW = 'https://raw.githubusercontent.com/sonic-pi-net/sonic-pi/dev/etc/samples/';

function boochi(
  id: string,
  name: string,
  category: FreeSampleItem['category'],
  source: 'Hard Trap CC0' | 'Bounce Urbano CC0' | 'Vintage Lo-Fi CC0',
  relPath: string,
  tags: string[],
  color: string
): FreeSampleItem {
  return {
    id,
    name,
    category,
    source,
    license: 'CC0 1.0',
    format: 'wav',
    primaryUrl: `${BOOCHI_CDN}${relPath}`,
    fallbackUrl: `${BOOCHI_RAW}${relPath}`,
    tags,
    isLoop: false,
    color,
  };
}

function sonic(
  id: string,
  name: string,
  category: FreeSampleItem['category'],
  filename: string,
  tags: string[],
  isLoop: boolean,
  color: string
): FreeSampleItem {
  return {
    id,
    name,
    category,
    source: 'Sonic Pi CC0',
    license: 'CC0 1.0',
    format: 'flac',
    primaryUrl: `${SONIC_CDN}${filename}`,
    fallbackUrl: `${SONIC_RAW}${filename}`,
    tags,
    isLoop,
    color,
  };
}

export const FREE_SAMPLE_CATALOG: FreeSampleItem[] = [
  // ---- HARD TRAP CC0 (WAV) ----
  boochi('ht-kick-01', 'Hard Kick 01', 'kicks', 'Hard Trap CC0', 'drum-samples/01-hard-trap/kicks/hard-kick-01.wav', ['trap', 'punch', 'kick'], '#F97316'),
  boochi('ht-kick-02', 'Hard Kick 02', 'kicks', 'Hard Trap CC0', 'drum-samples/01-hard-trap/kicks/hard-kick-02.wav', ['trap', 'dark', 'kick'], '#F97316'),
  boochi('ht-kick-03', 'Hard Kick 03', 'kicks', 'Hard Trap CC0', 'drum-samples/01-hard-trap/kicks/hard-kick-03.wav', ['trap', 'heavy', 'kick'], '#EA580C'),
  boochi('ht-808-dist', '808 Bass Dist', '808s', 'Hard Trap CC0', 'drum-samples/01-hard-trap/808s/808-bass-dist.wav', ['808', 'trap', 'distorsion'], '#EF4444'),
  boochi('ht-808-sub', '808 Bass Sub', '808s', 'Hard Trap CC0', 'drum-samples/01-hard-trap/808s/808-bass-sub.wav', ['808', 'sub', 'trap'], '#DC2626'),
  boochi('ht-808-long', '808 Dist Long', '808s', 'Hard Trap CC0', 'drum-samples/01-hard-trap/808s/808-dist-long.wav', ['808', 'drill', 'largo'], '#B91C1C'),
  boochi('ht-snare-01', 'Hard Snare 01', 'snares', 'Hard Trap CC0', 'drum-samples/01-hard-trap/snares/hard-snare-01.wav', ['snare', 'trap', 'crisp'], '#38BDF8'),
  boochi('ht-snare-02', 'Hard Snare 02', 'snares', 'Hard Trap CC0', 'drum-samples/01-hard-trap/snares/hard-snare-02.wav', ['snare', 'trap', 'snap'], '#0EA5E9'),
  boochi('ht-snare-03', 'Hard Snare 03', 'snares', 'Hard Trap CC0', 'drum-samples/01-hard-trap/snares/hard-snare-03.wav', ['snare', 'tight', 'trap'], '#0284C7'),
  boochi('ht-clap-01', 'Trap Clap 01', 'snares', 'Hard Trap CC0', 'drum-samples/01-hard-trap/claps/clap-01.wav', ['clap', 'trap'], '#22D3EE'),
  boochi('ht-clap-cl', 'Classic Clap CL', 'snares', 'Hard Trap CC0', 'drum-samples/01-hard-trap/claps/cl.wav', ['clap', '808'], '#06B6D4'),
  boochi('ht-hat-01', 'Trap Hat Closed', 'hats', 'Hard Trap CC0', 'drum-samples/01-hard-trap/hi-hats/hi-hat-closed-01.wav', ['hihat', 'closed', 'trap'], '#EAB308'),
  boochi('ht-hat-ch', '808 Closed CH', 'hats', 'Hard Trap CC0', 'drum-samples/01-hard-trap/hi-hats/ch.wav', ['hihat', '808'], '#FACC15'),
  boochi('ht-oh-01', 'Trap Open Hat', 'hats', 'Hard Trap CC0', 'drum-samples/01-hard-trap/open-hats/open-hat-01.wav', ['hihat', 'open', 'trap'], '#CA8A04'),
  boochi('ht-cowbell', 'Phonk Cowbell', 'percs', 'Hard Trap CC0', 'drum-samples/01-hard-trap/percs/perc-cowbell.wav', ['cowbell', 'phonk', '808'], '#A855F7'),
  boochi('ht-rim', 'Trap Rimshot', 'percs', 'Hard Trap CC0', 'drum-samples/01-hard-trap/percs/perc-rimshot.wav', ['rim', 'perc'], '#9333EA'),
  boochi('ht-tom', 'Trap Low Tom', 'percs', 'Hard Trap CC0', 'drum-samples/01-hard-trap/percs/perc-low-tom.wav', ['tom', 'perc'], '#7E22CE'),
  boochi('ht-fx-cym', 'Trap FX Cymbal', 'fx', 'Hard Trap CC0', 'drum-samples/01-hard-trap/fx/fx-cymbal.wav', ['cymbal', 'crash', 'fx'], '#F43F5E'),
  boochi('ht-cy5075', 'Metallic CY5075', 'fx', 'Hard Trap CC0', 'drum-samples/01-hard-trap/fx/cy5075.wav', ['cymbal', '808', 'fx'], '#E11D48'),

  // ---- BOUNCE URBANO CC0 (WAV) ----
  boochi('bn-kick-01', 'Bounce Kick 01', 'kicks', 'Bounce Urbano CC0', 'drum-samples/02-bounce/kicks/bounce-kick-01.wav', ['bounce', 'urbano', 'kick'], '#10B981'),
  boochi('bn-kick-02', 'Bounce Kick 02', 'kicks', 'Bounce Urbano CC0', 'drum-samples/02-bounce/kicks/bounce-kick-02.wav', ['bounce', 'punch', 'reggaeton'], '#10B981'),
  boochi('bn-kick-03', 'Bounce Kick 03', 'kicks', 'Bounce Urbano CC0', 'drum-samples/02-bounce/kicks/bounce-kick-03.wav', ['bounce', 'round', 'kick'], '#059669'),
  boochi('bn-808-punch', '808 Bounce Punch', '808s', 'Bounce Urbano CC0', 'drum-samples/02-bounce/808s/808-bass-punch.wav', ['808', 'punch', 'bounce'], '#14B8A6'),
  boochi('bn-808-long', '808 Bounce Long', '808s', 'Bounce Urbano CC0', 'drum-samples/02-bounce/808s/808-bass-long.wav', ['808', 'largo', 'urbano'], '#0D9488'),
  boochi('bn-808-round', '808 Round Sub', '808s', 'Bounce Urbano CC0', 'drum-samples/02-bounce/808s/808-round-long.wav', ['808', 'sub', 'smooth'], '#0F766E'),
  boochi('bn-snare-01', 'Bounce Snare 01', 'snares', 'Bounce Urbano CC0', 'drum-samples/02-bounce/snares/bounce-snare-01.wav', ['snare', 'bounce', 'urbano'], '#34D399'),
  boochi('bn-snare-02', 'Bounce Snare 02', 'snares', 'Bounce Urbano CC0', 'drum-samples/02-bounce/snares/bounce-snare-02.wav', ['snare', 'pop'], '#34D399'),
  boochi('bn-snare-03', 'Bounce Snare 03', 'snares', 'Bounce Urbano CC0', 'drum-samples/02-bounce/snares/bounce-snare-03.wav', ['snare', 'reggaeton'], '#059669'),
  boochi('bn-clap-01', 'Bounce Clap 01', 'snares', 'Bounce Urbano CC0', 'drum-samples/02-bounce/claps/clap-01.wav', ['clap', 'bounce'], '#2DD4BF'),
  boochi('bn-clap-cp', '808 Clap CP', 'snares', 'Bounce Urbano CC0', 'drum-samples/02-bounce/claps/cp.wav', ['clap', '808'], '#14B8A6'),
  boochi('bn-hat-01', 'Bounce Closed Hat', 'hats', 'Bounce Urbano CC0', 'drum-samples/02-bounce/hi-hats/hi-hat-closed-01.wav', ['hihat', 'bounce'], '#84CC16'),
  boochi('bn-oh-01', 'Bounce Open Hat', 'hats', 'Bounce Urbano CC0', 'drum-samples/02-bounce/open-hats/open-hat-01.wav', ['hihat', 'open'], '#65A30D'),
  boochi('bn-tom-hi', 'Bounce High Tom', 'percs', 'Bounce Urbano CC0', 'drum-samples/02-bounce/percs/perc-high-tom.wav', ['tom', 'perc'], '#A78BFA'),
  boochi('bn-tom-lo', 'Bounce Low Tom', 'percs', 'Bounce Urbano CC0', 'drum-samples/02-bounce/percs/perc-low-tom.wav', ['tom', 'perc'], '#8B5CF6'),
  boochi('bn-lt25', '808 LT25 Tom', 'percs', 'Bounce Urbano CC0', 'drum-samples/02-bounce/percs/lt25.wav', ['tom', '808'], '#7C3AED'),

  // ---- VINTAGE LO-FI CC0 (WAV) ----
  boochi('vf-kick-01', 'Vintage Kick 01', 'kicks', 'Vintage Lo-Fi CC0', 'drum-samples/03-soulful-vintage/kicks/vintage-kick-01.wav', ['lofi', 'boombap', 'warm'], '#D97706'),
  boochi('vf-kick-02', 'Vintage Kick 02', 'kicks', 'Vintage Lo-Fi CC0', 'drum-samples/03-soulful-vintage/kicks/vintage-kick-02.wav', ['lofi', 'soul', 'dusty'], '#B45309'),
  boochi('vf-kick-03', 'Vintage Kick 03', 'kicks', 'Vintage Lo-Fi CC0', 'drum-samples/03-soulful-vintage/kicks/vintage-kick-03.wav', ['lofi', 'kick'], '#92400E'),
  boochi('vf-808-lofi', '808 Bass Lo-Fi', '808s', 'Vintage Lo-Fi CC0', 'drum-samples/03-soulful-vintage/808s/808-bass-lofi.wav', ['808', 'lofi', 'warm'], '#F59E0B'),
  boochi('vf-808-tape', '808 Tape Classic', '808s', 'Vintage Lo-Fi CC0', 'drum-samples/03-soulful-vintage/808s/808-lofi.wav', ['808', 'vintage'], '#D97706'),
  boochi('vf-snare-01', 'Vintage Snare 01', 'snares', 'Vintage Lo-Fi CC0', 'drum-samples/03-soulful-vintage/snares/vintage-snare-01.wav', ['snare', 'boombap', 'lofi'], '#FB923C'),
  boochi('vf-snare-02', 'Vintage Snare 02', 'snares', 'Vintage Lo-Fi CC0', 'drum-samples/03-soulful-vintage/snares/vintage-snare-02.wav', ['snare', 'soul', 'dusty'], '#F97316'),
  boochi('vf-snare-03', 'Vintage Snare 03', 'snares', 'Vintage Lo-Fi CC0', 'drum-samples/03-soulful-vintage/snares/vintage-snare-03.wav', ['snare', 'lofi'], '#EA580C'),
  boochi('vf-clap-01', 'Vintage Clap 01', 'snares', 'Vintage Lo-Fi CC0', 'drum-samples/03-soulful-vintage/claps/vintage-clap-01.wav', ['clap', 'lofi'], '#FBBF24'),
  boochi('vf-clap-cl', 'Lo-Fi Clap CL', 'snares', 'Vintage Lo-Fi CC0', 'drum-samples/03-soulful-vintage/claps/cl-lofi.wav', ['clap', 'vintage'], '#F59E0B'),
  boochi('vf-hat-ch', 'Lo-Fi Closed Hat', 'hats', 'Vintage Lo-Fi CC0', 'drum-samples/03-soulful-vintage/hi-hats/ch-lofi.wav', ['hihat', 'lofi'], '#FCD34D'),
  boochi('vf-hat-oh', 'Lo-Fi Open Hat', 'hats', 'Vintage Lo-Fi CC0', 'drum-samples/03-soulful-vintage/open-hats/oh00-lofi.wav', ['hihat', 'open', 'lofi'], '#F59E0B'),
  boochi('vf-maraca', 'Soulful Maraca', 'percs', 'Vintage Lo-Fi CC0', 'drum-samples/03-soulful-vintage/percs/perc-maraca.wav', ['shaker', 'maraca', 'perc'], '#EC4899'),
  boochi('vf-ht', 'Lo-Fi High Tom', 'percs', 'Vintage Lo-Fi CC0', 'drum-samples/03-soulful-vintage/percs/ht00-lofi.wav', ['tom', 'lofi'], '#DB2777'),
  boochi('vf-lt', 'Lo-Fi Low Tom', 'percs', 'Vintage Lo-Fi CC0', 'drum-samples/03-soulful-vintage/percs/lt00-lofi.wav', ['tom', 'lofi'], '#BE185D'),
  boochi('vf-cym', 'Lo-Fi Crash Cymbal', 'fx', 'Vintage Lo-Fi CC0', 'drum-samples/03-soulful-vintage/fx/cy0000-lofi.wav', ['cymbal', 'lofi', 'fx'], '#F472B6'),

  // ---- SONIC PI CC0 (FLAC) ----
  sonic('sp-bd-808', 'BD 808 Sub', 'kicks', 'bd_808.flac', ['808', 'kick', 'sub'], false, '#EF4444'),
  sonic('sp-bd-boom', 'BD Boom', 'kicks', 'bd_boom.flac', ['boom', 'kick', 'deep'], false, '#F97316'),
  sonic('sp-bd-fat', 'BD Fat Punch', 'kicks', 'bd_fat.flac', ['fat', 'kick', 'punch'], false, '#FB923C'),
  sonic('sp-bd-haus', 'BD House 909', 'kicks', 'bd_haus.flac', ['house', '909', 'club'], false, '#38BDF8'),
  sonic('sp-bd-klub', 'BD Club', 'kicks', 'bd_klub.flac', ['club', 'edm', 'kick'], false, '#0EA5E9'),
  sonic('sp-bd-pure', 'BD Pure', 'kicks', 'bd_pure.flac', ['clean', 'kick'], false, '#6366F1'),
  sonic('sp-bd-tek', 'BD Tek', 'kicks', 'bd_tek.flac', ['techno', 'rkt', 'kick'], false, '#8B5CF6'),
  sonic('sp-bd-zum', 'BD Zum', 'kicks', 'bd_zum.flac', ['punch', 'tight'], false, '#EC4899'),
  sonic('sp-drum-heavy', 'Heavy Kick', 'kicks', 'drum_heavy_kick.flac', ['acoustic', 'heavy', 'rock'], false, '#B91C1C'),
  sonic('sp-bass-drop', 'Bass Drop C', '808s', 'bass_drop_c.flac', ['drop', 'sub', 'c'], false, '#DC2626'),
  sonic('sp-bass-hard', 'Bass Hard C', '808s', 'bass_hard_c.flac', ['hard', 'bass', 'c'], false, '#991B1B'),
  sonic('sp-bass-thick', 'Bass Thick C', '808s', 'bass_thick_c.flac', ['thick', 'synth', 'c'], false, '#F43F5E'),
  sonic('sp-bass-wood', 'Bass Woodsy C', '808s', 'bass_woodsy_c.flac', ['warm', 'bass', 'c'], false, '#D97706'),
  sonic('sp-bass-dnb', 'Bass DnB F', '808s', 'bass_dnb_f.flac', ['dnb', 'reese', 'f'], false, '#7C3AED'),
  sonic('sp-sn-hard', 'Acoustic Snare Hard', 'snares', 'drum_snare_hard.flac', ['snare', 'acoustic'], false, '#38BDF8'),
  sonic('sp-sn-dolf', 'Snare Dolf', 'snares', 'sn_dolf.flac', ['snare', 'tight'], false, '#06B6D4'),
  sonic('sp-sn-dub', 'Snare Dub', 'snares', 'sn_dub.flac', ['snare', 'dub'], false, '#0284C7'),
  sonic('sp-snap', 'Finger Snap', 'snares', 'perc_snap.flac', ['snap', 'rnb', 'pop'], false, '#22D3EE'),
  sonic('sp-hat-metal', 'Metallic Hat', 'hats', 'hat_metal.flac', ['hihat', 'metal'], false, '#EAB308'),
  sonic('sp-hat-raw', 'Raw Hat', 'hats', 'hat_raw.flac', ['hihat', 'raw'], false, '#FACC15'),
  sonic('sp-hat-zap', 'Zap Hat', 'hats', 'hat_zap.flac', ['hihat', 'electro'], false, '#A3E635'),
  sonic('sp-hat-zild', 'Zild Hat', 'hats', 'hat_zild.flac', ['hihat', 'acoustic'], false, '#84CC16'),
  sonic('sp-cowbell', 'Cowbell Hit', 'percs', 'drum_cowbell.flac', ['cowbell', 'perc'], false, '#A855F7'),
  sonic('sp-bell', 'Perc Bell', 'percs', 'perc_bell.flac', ['bell', 'metallic'], false, '#818CF8'),
  sonic('sp-tabla-ghe', 'Tabla Ghe', 'percs', 'tabla_ghe1.flac', ['tabla', 'world', 'perc'], false, '#F59E0B'),
  sonic('sp-tabla-tun', 'Tabla Tun', 'percs', 'tabla_tun1.flac', ['tabla', 'perc'], false, '#D97706'),
  sonic('sp-impact1', 'Perc Impact 01', 'percs', 'perc_impact1.flac', ['impact', 'cinematic'], false, '#F43F5E'),

  // ---- LOOPS & BREAKS CC0 (FLAC) ----
  sonic('sp-loop-amen', 'Amen Break', 'loops', 'loop_amen.flac', ['break', 'amen', 'dnb', 'jungle'], true, '#06B6D4'),
  sonic('sp-loop-amen-full', 'Amen Full Break', 'loops', 'loop_amen_full.flac', ['break', 'amen', 'full'], true, '#0891B2'),
  sonic('sp-loop-break', 'Hip-Hop Breakbeat', 'loops', 'loop_breakbeat.flac', ['break', 'boombap', 'loop'], true, '#0EA5E9'),
  sonic('sp-loop-compus', 'Compus Groove', 'loops', 'loop_compus.flac', ['groove', 'loop', 'perc'], true, '#3B82F6'),
  sonic('sp-loop-garzul', 'Garzul Beat', 'loops', 'loop_garzul.flac', ['break', 'electronic'], true, '#6366F1'),
  sonic('sp-loop-ind', 'Industrial Loop', 'loops', 'loop_industrial.flac', ['industrial', 'dark', 'loop'], true, '#8B5CF6'),
  sonic('sp-loop-mika', 'Mika Break', 'loops', 'loop_mika.flac', ['hiphop', 'chill', 'loop'], true, '#A855F7'),
  sonic('sp-loop-perc1', 'Percussion Loop 01', 'loops', 'loop_perc1.flac', ['perc', 'tribal', 'reggaeton'], true, '#10B981'),
  sonic('sp-loop-safari', 'Safari Groove', 'loops', 'loop_safari.flac', ['afro', 'perc', 'loop'], true, '#14B8A6'),
  sonic('sp-loop-tabla', 'Tabla Loop', 'loops', 'loop_tabla.flac', ['tabla', 'world', 'loop'], true, '#F59E0B'),
  sonic('sp-drum-roll', 'Snare Drum Roll', 'loops', 'drum_roll.flac', ['roll', 'fill', 'build'], true, '#F97316'),

  // ---- MELODÍAS / CHORDS / PADS CC0 (FLAC) ----
  sonic('sp-ambi-piano', 'Ambient Piano', 'melodias', 'ambi_piano.flac', ['piano', 'ambient', 'chord'], false, '#818CF8'),
  sonic('sp-ambi-choir', 'Ambient Choir', 'melodias', 'ambi_choir.flac', ['choir', 'pad', 'vocal'], false, '#C084FC'),
  sonic('sp-ambi-glass', 'Glass Hum Drone', 'melodias', 'ambi_glass_hum.flac', ['glass', 'drone', 'texture'], false, '#67E8F9'),
  sonic('sp-guit-em9', 'Guitarra Em9', 'melodias', 'guit_em9.flac', ['guitarra', 'acorde', 'em9'], false, '#F59E0B'),
  sonic('sp-guit-5th', 'Guitarra Power 5th', 'melodias', 'guit_e_fifths.flac', ['guitarra', 'rock', 'riff'], false, '#EA580C'),
  sonic('sp-guit-harm', 'Guitar Harmonics', 'melodias', 'guit_harmonics.flac', ['guitarra', 'harmonic'], false, '#FBBF24'),
  sonic('sp-pad-1', 'Analog Pad 01', 'melodias', 'tbd_pad_1.flac', ['pad', 'synth', 'dream'], false, '#34D399'),
  sonic('sp-pad-2', 'Analog Pad 02', 'melodias', 'tbd_pad_2.flac', ['pad', 'synth', 'dark'], false, '#2DD4BF'),
  sonic('sp-pad-3', 'Analog Pad 03', 'melodias', 'tbd_pad_3.flac', ['pad', 'synth', 'warm'], false, '#60A5FA'),

  // ---- FX / VINILO CC0 (FLAC) ----
  sonic('sp-cineboom', 'Cinema Sub Boom', 'fx', 'misc_cineboom.flac', ['boom', 'impact', 'drop'], false, '#EF4444'),
  sonic('sp-dark-woosh', 'Dark Whoosh', 'fx', 'ambi_dark_woosh.flac', ['whoosh', 'riser', 'transition'], false, '#7C3AED'),
  sonic('sp-swoosh', 'Air Swoosh', 'fx', 'ambi_swoosh.flac', ['swoosh', 'fx'], false, '#38BDF8'),
  sonic('sp-vin-back', 'Vinyl Backspin', 'fx', 'vinyl_backspin.flac', ['vinyl', 'dj', 'backspin'], false, '#F43F5E'),
  sonic('sp-vin-rew', 'Vinyl Rewind', 'fx', 'vinyl_rewind.flac', ['vinyl', 'dj', 'rewind'], false, '#EC4899'),
  sonic('sp-vin-scr', 'Vinyl Scratch', 'fx', 'vinyl_scratch.flac', ['vinyl', 'scratch', 'hiphop'], false, '#FB7185'),
  sonic('sp-vin-hiss', 'Vinyl Hiss Loop', 'fx', 'vinyl_hiss.flac', ['vinyl', 'lofi', 'noise'], true, '#94A3B8'),
];

export const FREE_SAMPLE_MAP = new Map<string, FreeSampleItem>(
  FREE_SAMPLE_CATALOG.map((item) => [item.id, item])
);

export const FREE_SAMPLER_PACKS: FreeSamplerPack[] = [
  {
    id: 'hard-trap-cc0',
    name: 'Hard Trap CC0',
    tagline: 'Kicks duros, 808s distorsionados, snares filosos y cowbell phonk',
    color: '#EF4444',
    sampleIds: [
      'ht-kick-01', 'ht-kick-02', 'ht-kick-03', 'ht-808-dist',
      'ht-808-sub', 'ht-808-long', 'ht-snare-01', 'ht-snare-02',
      'ht-clap-01', 'ht-clap-cl', 'ht-hat-01', 'ht-oh-01',
      'ht-cowbell', 'ht-rim', 'ht-tom', 'ht-fx-cym',
    ],
  },
  {
    id: 'bounce-urbano-cc0',
    name: 'Bounce Urbano CC0',
    tagline: 'Bombo urbano redondo, 808 con pegada, snaps y percusión moderna',
    color: '#10B981',
    sampleIds: [
      'bn-kick-01', 'bn-kick-02', 'bn-kick-03', 'bn-808-punch',
      'bn-808-long', 'bn-808-round', 'bn-snare-01', 'bn-snare-02',
      'bn-clap-01', 'sp-snap', 'bn-hat-01', 'bn-oh-01',
      'bn-tom-hi', 'bn-tom-lo', 'bn-lt25', 'sp-cowbell',
    ],
  },
  {
    id: 'lofi-vintage-cc0',
    name: 'Lo-Fi Vintage CC0',
    tagline: 'Textura cálida de cinta, boom-bap polvoriento, maraca y vinilo',
    color: '#F59E0B',
    sampleIds: [
      'vf-kick-01', 'vf-kick-02', 'vf-kick-03', 'vf-808-lofi',
      'vf-808-tape', 'vf-snare-01', 'vf-snare-02', 'vf-snare-03',
      'vf-clap-01', 'vf-clap-cl', 'vf-hat-ch', 'vf-hat-oh',
      'vf-maraca', 'vf-ht', 'vf-lt', 'vf-cym',
    ],
  },
  {
    id: 'breaks-melodias-cc0',
    name: 'Breaks & Melodías CC0',
    tagline: 'Amen break, tabla, guitarra Em9, coro etéreo, pads y FX DJ',
    color: '#8B5CF6',
    sampleIds: [
      'sp-bd-808', 'sp-bd-haus', 'sp-sn-hard', 'sp-hat-metal',
      'sp-loop-amen', 'sp-loop-break', 'sp-loop-perc1', 'sp-loop-tabla',
      'sp-ambi-piano', 'sp-ambi-choir', 'sp-guit-em9', 'sp-pad-1',
      'sp-pad-2', 'sp-cineboom', 'sp-vin-back', 'sp-vin-scr',
    ],
  },
];

// In-memory decoded buffer cache
const bufferCache = new Map<string, AudioBuffer>();
const inflightCache = new Map<string, Promise<AudioBuffer>>();

let previewCtx: AudioContext | null = null;
let activePreviewSrc: AudioBufferSourceNode | null = null;

function getPreviewContext(): AudioContext {
  if (!previewCtx || previewCtx.state === 'closed') {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    previewCtx = new AudioCtx();
  }
  return previewCtx;
}

async function fetchArrayBufferWithFallback(item: FreeSampleItem): Promise<ArrayBuffer> {
  try {
    const r = await fetch(item.primaryUrl, { mode: 'cors' });
    if (r.ok) return await r.arrayBuffer();
  } catch {
    // fall through to GitHub raw fallback
  }
  const r2 = await fetch(item.fallbackUrl, { mode: 'cors' });
  if (!r2.ok) {
    throw new Error(`No se pudo descargar "${item.name}" (HTTP ${r2.status})`);
  }
  return await r2.arrayBuffer();
}

export async function fetchFreeSampleBuffer(
  ctx: BaseAudioContext,
  item: FreeSampleItem
): Promise<AudioBuffer> {
  const existing = bufferCache.get(item.id);
  if (existing) return existing;

  const inflight = inflightCache.get(item.id);
  if (inflight) return inflight;

  const promise = (async () => {
    try {
      const ab = await fetchArrayBufferWithFallback(item);
      const decoded = await ctx.decodeAudioData(ab.slice(0));
      bufferCache.set(item.id, decoded);
      return decoded;
    } finally {
      inflightCache.delete(item.id);
    }
  })();

  inflightCache.set(item.id, promise);
  return promise;
}

export function stopFreeSamplePreview(): void {
  if (activePreviewSrc) {
    try {
      activePreviewSrc.stop();
      activePreviewSrc.disconnect();
    } catch {
      // already stopped
    }
    activePreviewSrc = null;
  }
}

export async function previewFreeSample(
  item: FreeSampleItem,
  onEnded?: () => void
): Promise<AudioBuffer> {
  stopFreeSamplePreview();
  const ctx = getPreviewContext();
  if (ctx.state === 'suspended') {
    await Promise.race([
      ctx.resume().catch(() => {}),
      new Promise<void>((r) => setTimeout(r, 250)),
    ]);
  }
  const buffer = await fetchFreeSampleBuffer(ctx, item);
  stopFreeSamplePreview();

  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const gain = ctx.createGain();
  gain.gain.value = 0.88;
  src.connect(gain);
  gain.connect(ctx.destination);
  src.onended = () => {
    if (activePreviewSrc === src) activePreviewSrc = null;
    gain.disconnect();
    onEnded?.();
  };
  activePreviewSrc = src;
  src.start();
  return buffer;
}

export function createSamplerPadFromSample(
  index: number,
  item: FreeSampleItem,
  bufferId: string
): SamplerPad {
  return {
    index,
    name: item.name.slice(0, 18),
    color: item.color,
    audioBufferId: bufferId,
    startNorm: 0,
    endNorm: 1,
    pitch: 0,
    volume: 0.95,
    pan: 0,
    mode: item.isLoop ? 'gate' : 'one-shot',
    reversed: false,
  };
}

export async function loadFreeSampleIntoRegistry(
  item: FreeSampleItem
): Promise<{ bufferId: string; buffer: AudioBuffer }> {
  const ctx = getPreviewContext();
  const buffer = await fetchFreeSampleBuffer(ctx, item);
  const bufferId = `cc0-${item.id}`;
  audioBufferRegistry.set(bufferId, buffer);
  return { bufferId, buffer };
}

export async function loadFreePackIntoSampler(
  packId: string,
  onProgress?: (done: number, total: number) => void
): Promise<SamplerPad[]> {
  const pack = FREE_SAMPLER_PACKS.find((p) => p.id === packId);
  if (!pack) throw new Error('Pack no encontrado');

  const items = pack.sampleIds
    .map((id) => FREE_SAMPLE_MAP.get(id))
    .filter((x): x is FreeSampleItem => Boolean(x));

  const pads: SamplerPad[] = new Array(16);
  let done = 0;

  // Fetch in parallel batches of 4 to avoid flooding the network
  for (let i = 0; i < items.length; i += 4) {
    const slice = items.slice(i, i + 4);
    await Promise.all(
      slice.map(async (item, offset) => {
        const idx = i + offset;
        try {
          const { bufferId } = await loadFreeSampleIntoRegistry(item);
          pads[idx] = createSamplerPadFromSample(idx, item, bufferId);
        } catch {
          pads[idx] = {
            index: idx,
            name: item.name.slice(0, 14),
            color: '#475569',
            audioBufferId: null,
            startNorm: 0,
            endNorm: 1,
            pitch: 0,
            volume: 0.9,
            pan: 0,
            mode: 'one-shot',
            reversed: false,
          };
        } finally {
          done++;
          onProgress?.(done, items.length);
        }
      })
    );
  }

  return pads;
}
