import type { FxCategory, FxParamValueMap, FxPluginInstance, FxPluginType } from '../../types/studio';
import { uid } from '../../utils/music';

export interface FxParamDef {
  key: string;
  label: string;
  type: 'knob' | 'select' | 'toggle' | 'slider';
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
  defaultValue: number | string | boolean;
  options?: { value: string | number; label: string }[];
}

export interface FxPluginMeta {
  type: FxPluginType;
  name: string;
  shortName: string;
  category: FxCategory;
  color: string; // Pedal chassis accent color
  description: string;
  hasGrMeter?: boolean;
  featured?: boolean;
  params: FxParamDef[];
}

export const FX_CATEGORIES: FxCategory[] = [
  'Dinámica',
  'EQ y Filtros',
  'Reverb',
  'Delay',
  'Modulación',
  'Distorsión y Amps',
  'Tono y Espacialidad',
];

const SUBDIV_OPTIONS = [
  { value: '1/16', label: '1/16' },
  { value: '1/8', label: '1/8' },
  { value: '1/8D', label: '1/8D' },
  { value: '1/4', label: '1/4' },
  { value: '1/4D', label: '1/4D' },
  { value: '1/2', label: '1/2' },
  { value: 'Libre', label: 'Libre' },
];

export const FX_CATALOG: FxPluginMeta[] = [
  // ========== ESTRELLA: VOCAL FRESH V3 ==========
  {
    type: 'vocal-fresh-v3',
    name: 'Vocal Fresh V3',
    shortName: 'VF3',
    category: 'Tono y Espacialidad',
    color: '#06B6D4',
    description:
      'Auto-Mix vocal inteligente en 1 clic: analiza ruido, graves, sibilancia, dinámica y aire para ajustar toda la cadena.',
    hasGrMeter: true,
    featured: true,
    params: [
      { key: 'freshness', label: 'Freshness', type: 'knob', min: 0, max: 100, step: 1, unit: '%', defaultValue: 85 },
      { key: 'clean', label: 'Clean', type: 'knob', min: 0, max: 100, step: 1, unit: '%', defaultValue: 55 },
      { key: 'punch', label: 'Punch', type: 'knob', min: 0, max: 100, step: 1, unit: '%', defaultValue: 55 },
      { key: 'presence', label: 'Presence', type: 'knob', min: 0, max: 100, step: 1, unit: '%', defaultValue: 58 },
      { key: 'space', label: 'Space', type: 'knob', min: 0, max: 100, step: 1, unit: '%', defaultValue: 28 },
      { key: 'warmth', label: 'Warmth', type: 'knob', min: 0, max: 100, step: 1, unit: '%', defaultValue: 32 },
      { key: 'width', label: 'Width', type: 'knob', min: 0, max: 100, step: 1, unit: '%', defaultValue: 24 },
      {
        key: 'style',
        label: 'Estilo',
        type: 'select',
        defaultValue: 'trap-urbano',
        options: [
          { value: 'trap-urbano', label: 'Trap/Urbano' },
          { value: 'reggaeton-rkt', label: 'Reggaeton/RKT' },
          { value: 'pop-brillante', label: 'Pop Brillante' },
          { value: 'rap-seco', label: 'Rap Seco' },
          { value: 'rnb-suave', label: 'R&B Suave' },
          { value: 'calida-acustica', label: 'Cálida/Acústica' },
          { value: 'podcast-radio', label: 'Podcast/Radio' },
        ],
      },
      { key: 'abBypass', label: 'Original A/B', type: 'toggle', defaultValue: false },
      // Calibrated DSP parameters persisted for IndexedDB & OfflineAudioContext
      { key: 'gateThreshold', label: 'Gate Thresh', type: 'knob', min: -65, max: -12, step: 0.5, unit: 'dB', defaultValue: -42 },
      { key: 'hpFreq', label: 'HPF', type: 'knob', min: 50, max: 180, step: 1, unit: 'Hz', defaultValue: 95 },
      { key: 'mudFreq', label: 'Mud Freq', type: 'knob', min: 150, max: 350, step: 5, unit: 'Hz', defaultValue: 240 },
      { key: 'mudCutDb', label: 'Mud Cut', type: 'knob', min: -10, max: 0, step: 0.2, unit: 'dB', defaultValue: -3.0 },
      { key: 'deessFreq', label: 'DeEss Freq', type: 'knob', min: 4500, max: 9000, step: 50, unit: 'Hz', defaultValue: 6500 },
      { key: 'deessThreshold', label: 'DeEss Thresh', type: 'knob', min: -48, max: -6, step: 0.5, unit: 'dB', defaultValue: -26 },
      { key: 'deessReduction', label: 'DeEss Red', type: 'knob', min: 0, max: 18, step: 0.5, unit: 'dB', defaultValue: 8 },
      { key: 'compThreshold', label: 'Comp Thresh', type: 'knob', min: -42, max: -4, step: 0.5, unit: 'dB', defaultValue: -20 },
      { key: 'compRatio', label: 'Comp Ratio', type: 'knob', min: 1.5, max: 12, step: 0.5, unit: ':1', defaultValue: 5 },
      { key: 'compMakeup', label: 'Comp Makeup', type: 'knob', min: -4, max: 18, step: 0.5, unit: 'dB', defaultValue: 4 },
      { key: 'airBoostDb', label: 'Air Boost', type: 'knob', min: 0, max: 10, step: 0.2, unit: 'dB', defaultValue: 3.5 },
      { key: 'abCompGainDb', label: 'AB Comp', type: 'knob', min: -6, max: 14, step: 0.2, unit: 'dB', defaultValue: 3.5 },
      { key: 'analyzed', label: 'Analizado', type: 'toggle', defaultValue: false },
      { key: 'summaryJson', label: 'Resumen', type: 'select', defaultValue: '', options: [] },
    ],
  },

  // ========== DINÁMICA ==========
  {
    type: 'noise-gate',
    name: 'Noise Gate',
    shortName: 'GATE',
    category: 'Dinámica',
    color: '#64748B',
    description: 'Silencia ruido de fondo por debajo del umbral con histéresis suave.',
    hasGrMeter: true,
    params: [
      { key: 'threshold', label: 'Umbral', type: 'knob', min: -60, max: -5, step: 0.5, unit: 'dB', defaultValue: -38 },
      { key: 'attack', label: 'Ataque', type: 'knob', min: 0.5, max: 60, step: 0.5, unit: 'ms', defaultValue: 4 },
      { key: 'release', label: 'Release', type: 'knob', min: 20, max: 600, step: 5, unit: 'ms', defaultValue: 110 },
      { key: 'floor', label: 'Piso', type: 'knob', min: -80, max: -6, step: 1, unit: 'dB', defaultValue: -48 },
    ],
  },
  {
    type: 'bl-1176',
    name: 'FET-76 Comp',
    shortName: 'FET-76',
    category: 'Dinámica',
    color: '#38BDF8',
    description: 'Compresor FET ultrarrápido clásico de estudio con pegada y carácter.',
    hasGrMeter: true,
    params: [
      { key: 'threshold', label: 'Umbral', type: 'knob', min: -42, max: -2, step: 0.5, unit: 'dB', defaultValue: -18 },
      { key: 'ratio', label: 'Ratio', type: 'select', defaultValue: 4, options: [
        { value: 4, label: '4:1' },
        { value: 8, label: '8:1' },
        { value: 12, label: '12:1' },
        { value: 20, label: '20:1' },
      ] },
      { key: 'attack', label: 'Ataque', type: 'knob', min: 0.1, max: 30, step: 0.1, unit: 'ms', defaultValue: 1.5 },
      { key: 'release', label: 'Release', type: 'knob', min: 20, max: 800, step: 5, unit: 'ms', defaultValue: 120 },
      { key: 'makeup', label: 'Salida', type: 'knob', min: -6, max: 18, step: 0.5, unit: 'dB', defaultValue: 3 },
      { key: 'mix', label: 'Mix', type: 'knob', min: 0, max: 100, step: 1, unit: '%', defaultValue: 100 },
    ],
  },
  {
    type: 'ba-2a',
    name: 'Opto-2A Tube',
    shortName: 'OPTO-2A',
    category: 'Dinámica',
    color: '#E5E7EB',
    description: 'Compresor óptico valvular cálido y musical ideal para voces y bajos.',
    hasGrMeter: true,
    params: [
      { key: 'threshold', label: 'Peak Red', type: 'knob', min: -42, max: -2, step: 0.5, unit: 'dB', defaultValue: -20 },
      { key: 'makeup', label: 'Ganancia', type: 'knob', min: -6, max: 18, step: 0.5, unit: 'dB', defaultValue: 3.5 },
      { key: 'mix', label: 'Mix', type: 'knob', min: 0, max: 100, step: 1, unit: '%', defaultValue: 100 },
    ],
  },
  {
    type: 'limiter',
    name: 'Limiter',
    shortName: 'LIMIT',
    category: 'Dinámica',
    color: '#F12C18',
    description: 'Limitador brickwall con lookahead para evitar clipping digital.',
    hasGrMeter: true,
    params: [
      { key: 'makeup', label: 'Drive', type: 'knob', min: -6, max: 18, step: 0.5, unit: 'dB', defaultValue: 2 },
      { key: 'ceiling', label: 'Techo', type: 'knob', min: -12, max: -0.2, step: 0.1, unit: 'dB', defaultValue: -1.0 },
      { key: 'release', label: 'Release', type: 'knob', min: 20, max: 500, step: 5, unit: 'ms', defaultValue: 100 },
    ],
  },
  {
    type: 'deesser',
    name: 'DeEsser',
    shortName: 'DE-ESS',
    category: 'Dinámica',
    color: '#FB923C',
    description: 'Filtro dinámico en 5–8 kHz para suavizar sibilancias (S, Sh, T).',
    hasGrMeter: true,
    params: [
      { key: 'freq', label: 'Frec.', type: 'knob', min: 4500, max: 9000, step: 50, unit: 'Hz', defaultValue: 6500 },
      { key: 'threshold', label: 'Umbral', type: 'knob', min: -48, max: -6, step: 0.5, unit: 'dB', defaultValue: -26 },
      { key: 'reduction', label: 'Reducción', type: 'knob', min: 0, max: 18, step: 0.5, unit: 'dB', defaultValue: 9 },
    ],
  },
  {
    type: 'ott-multiband',
    name: 'OTT Multiband',
    shortName: 'OTT-3B',
    category: 'Dinámica',
    color: '#0EA5E9',
    description: 'Compresor multibanda agresivo estilo EDM/Trap (bajos, medios y agudos independientes).',
    hasGrMeter: true,
    params: [
      { key: 'depth', label: 'Prof.', type: 'knob', min: 0, max: 100, step: 1, unit: '%', defaultValue: 52 },
      { key: 'lowGain', label: 'Graves', type: 'knob', min: -12, max: 12, step: 0.5, unit: 'dB', defaultValue: 2 },
      { key: 'midGain', label: 'Medios', type: 'knob', min: -12, max: 12, step: 0.5, unit: 'dB', defaultValue: 1.5 },
      { key: 'highGain', label: 'Agudos', type: 'knob', min: -12, max: 12, step: 0.5, unit: 'dB', defaultValue: 3 },
      { key: 'output', label: 'Salida', type: 'knob', min: -12, max: 12, step: 0.5, unit: 'dB', defaultValue: 0 },
    ],
  },
  {
    type: 'transient-shaper',
    name: 'Transient Shaper',
    shortName: 'PUNCH',
    category: 'Dinámica',
    color: '#F59E0B',
    description: 'Moldea el ataque y el cuerpo de kicks, snares, 808s y guitarras percusivas.',
    params: [
      { key: 'attack', label: 'Ataque', type: 'knob', min: -100, max: 100, step: 1, unit: '%', defaultValue: 32 },
      { key: 'sustain', label: 'Sustain', type: 'knob', min: -100, max: 100, step: 1, unit: '%', defaultValue: 0 },
      { key: 'gain', label: 'Salida', type: 'knob', min: -12, max: 12, step: 0.5, unit: 'dB', defaultValue: 0 },
    ],
  },

  // ========== EQ Y FILTROS ==========
  {
    type: 'eq3-m',
    name: 'EQ-3 Studio',
    shortName: 'EQ-3',
    category: 'EQ y Filtros',
    color: '#F59E0B',
    description: 'Ecualizador musical de 3 bandas (Graves, Medios, Agudos).',
    params: [
      { key: 'low', label: 'Graves', type: 'knob', min: -15, max: 15, step: 0.5, unit: 'dB', defaultValue: 0 },
      { key: 'mid', label: 'Medios', type: 'knob', min: -15, max: 15, step: 0.5, unit: 'dB', defaultValue: 0 },
      { key: 'midFreq', label: 'Frec. Med', type: 'knob', min: 250, max: 4500, step: 25, unit: 'Hz', defaultValue: 1200 },
      { key: 'high', label: 'Agudos', type: 'knob', min: -15, max: 15, step: 0.5, unit: 'dB', defaultValue: 0 },
    ],
  },
  {
    type: 'graphic-eq-7',
    name: 'EQ Gráfico 7B',
    shortName: 'EQ-7',
    category: 'EQ y Filtros',
    color: '#EAB308',
    description: 'Ecualizador gráfico de 7 bandas con faders y curva en tiempo real.',
    params: [
      { key: 'b100', label: '100', type: 'slider', min: -12, max: 12, step: 0.5, unit: 'dB', defaultValue: 0 },
      { key: 'b200', label: '200', type: 'slider', min: -12, max: 12, step: 0.5, unit: 'dB', defaultValue: 0 },
      { key: 'b400', label: '400', type: 'slider', min: -12, max: 12, step: 0.5, unit: 'dB', defaultValue: 0 },
      { key: 'b800', label: '800', type: 'slider', min: -12, max: 12, step: 0.5, unit: 'dB', defaultValue: 0 },
      { key: 'b1600', label: '1.6k', type: 'slider', min: -12, max: 12, step: 0.5, unit: 'dB', defaultValue: 0 },
      { key: 'b3200', label: '3.2k', type: 'slider', min: -12, max: 12, step: 0.5, unit: 'dB', defaultValue: 0 },
      { key: 'b6400', label: '6.4k', type: 'slider', min: -12, max: 12, step: 0.5, unit: 'dB', defaultValue: 0 },
    ],
  },
  {
    type: 'hp-lp-filter',
    name: 'HP / LP Filter',
    shortName: 'FILTER',
    category: 'EQ y Filtros',
    color: '#D97706',
    description: 'Filtro pasa-altos y pasa-bajos con resonancia ajustable.',
    params: [
      { key: 'hpFreq', label: 'High-Pass', type: 'knob', min: 20, max: 4000, step: 5, unit: 'Hz', defaultValue: 80 },
      { key: 'lpFreq', label: 'Low-Pass', type: 'knob', min: 300, max: 20000, step: 25, unit: 'Hz', defaultValue: 18000 },
      { key: 'q', label: 'Resonancia', type: 'knob', min: 0.5, max: 12, step: 0.1, unit: 'Q', defaultValue: 0.9 },
    ],
  },
  {
    type: 'autofilter',
    name: 'AutoFilter',
    shortName: 'AUTOFILT',
    category: 'EQ y Filtros',
    color: '#FACC15',
    description: 'Filtro resonante modulado por LFO para sweeps y textura rítmica.',
    params: [
      { key: 'freq', label: 'Base', type: 'knob', min: 150, max: 6000, step: 10, unit: 'Hz', defaultValue: 900 },
      { key: 'rate', label: 'Veloc.', type: 'knob', min: 0.1, max: 10, step: 0.1, unit: 'Hz', defaultValue: 1.8 },
      { key: 'depth', label: 'Prof.', type: 'knob', min: 0, max: 100, step: 1, unit: '%', defaultValue: 65 },
      { key: 'q', label: 'Reson.', type: 'knob', min: 0.5, max: 14, step: 0.1, unit: 'Q', defaultValue: 3.5 },
    ],
  },
  {
    type: 'telephone-fx',
    name: 'Telephone / Radio',
    shortName: 'RADIO',
    category: 'EQ y Filtros',
    color: '#F59E0B',
    description: 'Filtro pasabanda abrupto con saturación lo-fi y compresión para adlibs e intros.',
    params: [
      { key: 'lowCut', label: 'Corte Grave', type: 'knob', min: 250, max: 1400, step: 10, unit: 'Hz', defaultValue: 520 },
      { key: 'highCut', label: 'Corte Agudo', type: 'knob', min: 1200, max: 6000, step: 50, unit: 'Hz', defaultValue: 3100 },
      { key: 'grit', label: 'Grit', type: 'knob', min: 0, max: 100, step: 1, unit: '%', defaultValue: 38 },
      { key: 'mix', label: 'Mix', type: 'knob', min: 0, max: 100, step: 1, unit: '%', defaultValue: 100 },
    ],
  },

  // ========== REVERB ==========
  {
    type: 'studio-reverb',
    name: 'Studio Reverb',
    shortName: 'STUDIO REV',
    category: 'Reverb',
    color: '#3B82F6',
    description: 'Reverberación de sala de estudio cristalina y balanceada.',
    params: [
      { key: 'mix', label: 'Mix', type: 'knob', min: 0, max: 100, step: 1, unit: '%', defaultValue: 24 },
      { key: 'decay', label: 'Tamaño', type: 'knob', min: 0.4, max: 5.0, step: 0.1, unit: 's', defaultValue: 1.8 },
      { key: 'tone', label: 'Brillo', type: 'knob', min: 0, max: 100, step: 1, unit: '%', defaultValue: 62 },
    ],
  },
  {
    type: 'space-maker',
    name: 'Cosmic Hall',
    shortName: 'COSMIC',
    category: 'Reverb',
    color: '#2563EB',
    description: 'Reverb atmosférica amplia y envolvente para voces etéreas y pads.',
    params: [
      { key: 'mix', label: 'Mix', type: 'knob', min: 0, max: 100, step: 1, unit: '%', defaultValue: 36 },
      { key: 'decay', label: 'Cola', type: 'knob', min: 1.0, max: 6.0, step: 0.1, unit: 's', defaultValue: 3.6 },
      { key: 'tone', label: 'Damping', type: 'knob', min: 0, max: 100, step: 1, unit: '%', defaultValue: 48 },
    ],
  },
  {
    type: 'spring-reverb',
    name: 'Spring Reverb',
    shortName: 'SPRING',
    category: 'Reverb',
    color: '#1D4ED8',
    description: 'Reverb vintage de resortes metálicos clásica de amplis de guitarra.',
    params: [
      { key: 'mix', label: 'Mix', type: 'knob', min: 0, max: 100, step: 1, unit: '%', defaultValue: 28 },
      { key: 'decay', label: 'Tensión', type: 'knob', min: 0.5, max: 3.5, step: 0.1, unit: 's', defaultValue: 1.6 },
      { key: 'tone', label: 'Tono', type: 'knob', min: 0, max: 100, step: 1, unit: '%', defaultValue: 55 },
    ],
  },
  {
    type: 'ambience',
    name: 'Ambience',
    shortName: 'AMBIENCE',
    category: 'Reverb',
    color: '#60A5FA',
    description: 'Reflexiones tempranas cortas para posicionar voces e instrumentos.',
    params: [
      { key: 'mix', label: 'Mix', type: 'knob', min: 0, max: 100, step: 1, unit: '%', defaultValue: 22 },
      { key: 'decay', label: 'Espacio', type: 'knob', min: 0.2, max: 1.5, step: 0.05, unit: 's', defaultValue: 0.55 },
      { key: 'tone', label: 'Color', type: 'knob', min: 0, max: 100, step: 1, unit: '%', defaultValue: 70 },
    ],
  },
  {
    type: 'shimmer-reverb',
    name: 'Shimmer Reverb',
    shortName: 'SHIMMER',
    category: 'Reverb',
    color: '#818CF8',
    description: 'Reverb etérea con cola en octava superior (+12 st) para melodías, pads y voces.',
    params: [
      { key: 'mix', label: 'Mix', type: 'knob', min: 0, max: 100, step: 1, unit: '%', defaultValue: 38 },
      { key: 'decay', label: 'Cola', type: 'knob', min: 0.8, max: 6.0, step: 0.1, unit: 's', defaultValue: 3.4 },
      { key: 'shimmer', label: 'Octava +12', type: 'knob', min: 0, max: 100, step: 1, unit: '%', defaultValue: 58 },
      { key: 'tone', label: 'Brillo', type: 'knob', min: 0, max: 100, step: 1, unit: '%', defaultValue: 64 },
    ],
  },

  // ========== DELAY ==========
  {
    type: 'filter-echo',
    name: 'Filter Echo',
    shortName: 'F-ECHO',
    category: 'Delay',
    color: '#10B981',
    description: 'Eco rítmico con filtro pasabanda en el lazo de feedback.',
    params: [
      { key: 'subdivision', label: 'Tiempo', type: 'select', defaultValue: '1/4', options: SUBDIV_OPTIONS },
      { key: 'freeMs', label: 'Libre ms', type: 'knob', min: 20, max: 1500, step: 5, unit: 'ms', defaultValue: 375 },
      { key: 'feedback', label: 'Feedback', type: 'knob', min: 0, max: 88, step: 1, unit: '%', defaultValue: 40 },
      { key: 'filterFreq', label: 'Filtro', type: 'knob', min: 300, max: 6000, step: 25, unit: 'Hz', defaultValue: 1800 },
      { key: 'mix', label: 'Mix', type: 'knob', min: 0, max: 100, step: 1, unit: '%', defaultValue: 26 },
    ],
  },
  {
    type: 'ping-pong-delay',
    name: 'Ping Pong Delay',
    shortName: 'PING PONG',
    category: 'Delay',
    color: '#059669',
    description: 'Delay estéreo que rebota alternadamente entre L y R.',
    params: [
      { key: 'subdivision', label: 'Tiempo', type: 'select', defaultValue: '1/8D', options: SUBDIV_OPTIONS },
      { key: 'freeMs', label: 'Libre ms', type: 'knob', min: 20, max: 1500, step: 5, unit: 'ms', defaultValue: 320 },
      { key: 'feedback', label: 'Feedback', type: 'knob', min: 0, max: 85, step: 1, unit: '%', defaultValue: 42 },
      { key: 'mix', label: 'Mix', type: 'knob', min: 0, max: 100, step: 1, unit: '%', defaultValue: 28 },
    ],
  },
  {
    type: 'tape-delay',
    name: 'Tape Delay',
    shortName: 'TAPE DLY',
    category: 'Delay',
    color: '#14B8A6',
    description: 'Eco de cinta magnética con saturación cálida y modulación wow/flutter.',
    params: [
      { key: 'subdivision', label: 'Tiempo', type: 'select', defaultValue: '1/4', options: SUBDIV_OPTIONS },
      { key: 'freeMs', label: 'Libre ms', type: 'knob', min: 20, max: 1500, step: 5, unit: 'ms', defaultValue: 420 },
      { key: 'feedback', label: 'Feedback', type: 'knob', min: 0, max: 86, step: 1, unit: '%', defaultValue: 45 },
      { key: 'wow', label: 'Wow', type: 'knob', min: 0, max: 100, step: 1, unit: '%', defaultValue: 32 },
      { key: 'mix', label: 'Mix', type: 'knob', min: 0, max: 100, step: 1, unit: '%', defaultValue: 28 },
    ],
  },
  {
    type: 'd-delay',
    name: 'Sync Delay',
    shortName: 'SYNC DLY',
    category: 'Delay',
    color: '#34D399',
    description: 'Delay digital limpio de alta precisión sincronizado al BPM.',
    params: [
      { key: 'subdivision', label: 'Tiempo', type: 'select', defaultValue: '1/8', options: SUBDIV_OPTIONS },
      { key: 'freeMs', label: 'Libre ms', type: 'knob', min: 20, max: 1500, step: 5, unit: 'ms', defaultValue: 250 },
      { key: 'feedback', label: 'Feedback', type: 'knob', min: 0, max: 88, step: 1, unit: '%', defaultValue: 32 },
      { key: 'mix', label: 'Mix', type: 'knob', min: 0, max: 100, step: 1, unit: '%', defaultValue: 24 },
    ],
  },

  // ========== MODULACIÓN ==========
  {
    type: 'chorus',
    name: 'Chorus',
    shortName: 'CHORUS',
    category: 'Modulación',
    color: '#06B6D4',
    description: 'Dobla y ensancha la señal con retardos modulados en estéreo.',
    params: [
      { key: 'rate', label: 'Rate', type: 'knob', min: 0.2, max: 6, step: 0.1, unit: 'Hz', defaultValue: 1.4 },
      { key: 'depth', label: 'Prof.', type: 'knob', min: 0, max: 100, step: 1, unit: '%', defaultValue: 55 },
      { key: 'mix', label: 'Mix', type: 'knob', min: 0, max: 100, step: 1, unit: '%', defaultValue: 40 },
    ],
  },
  {
    type: 'flanger',
    name: 'Flanger',
    shortName: 'FLANGER',
    category: 'Modulación',
    color: '#0891B2',
    description: 'Peine modulado con feedback para efecto jet/metálico clásico.',
    params: [
      { key: 'rate', label: 'Rate', type: 'knob', min: 0.08, max: 4, step: 0.02, unit: 'Hz', defaultValue: 0.45 },
      { key: 'depth', label: 'Prof.', type: 'knob', min: 0, max: 100, step: 1, unit: '%', defaultValue: 65 },
      { key: 'feedback', label: 'Feedback', type: 'knob', min: 0, max: 88, step: 1, unit: '%', defaultValue: 58 },
      { key: 'mix', label: 'Mix', type: 'knob', min: 0, max: 100, step: 1, unit: '%', defaultValue: 45 },
    ],
  },
  {
    type: 'phaser',
    name: 'Phaser',
    shortName: 'PHASER',
    category: 'Modulación',
    color: '#22D3EE',
    description: 'Etapas all-pass en cascada para barridos de fase psicodélicos.',
    params: [
      { key: 'rate', label: 'Rate', type: 'knob', min: 0.1, max: 5, step: 0.05, unit: 'Hz', defaultValue: 0.7 },
      { key: 'depth', label: 'Prof.', type: 'knob', min: 0, max: 100, step: 1, unit: '%', defaultValue: 70 },
      { key: 'feedback', label: 'Reson.', type: 'knob', min: 0, max: 85, step: 1, unit: '%', defaultValue: 45 },
      { key: 'mix', label: 'Mix', type: 'knob', min: 0, max: 100, step: 1, unit: '%', defaultValue: 50 },
    ],
  },
  {
    type: 'tremolo',
    name: 'Tremolo',
    shortName: 'TREMOLO',
    category: 'Modulación',
    color: '#0EA5E9',
    description: 'Modulación rítmica de amplitud estilo ampli vintage.',
    params: [
      { key: 'rate', label: 'Rate', type: 'knob', min: 0.5, max: 14, step: 0.1, unit: 'Hz', defaultValue: 4.5 },
      { key: 'depth', label: 'Prof.', type: 'knob', min: 0, max: 100, step: 1, unit: '%', defaultValue: 62 },
    ],
  },
  {
    type: 'vibrato',
    name: 'Vibrato',
    shortName: 'VIBRATO',
    category: 'Modulación',
    color: '#0284C7',
    description: 'Modulación pura de afinación ideal para lo-fi y teclados.',
    params: [
      { key: 'rate', label: 'Rate', type: 'knob', min: 0.5, max: 10, step: 0.1, unit: 'Hz', defaultValue: 4.2 },
      { key: 'depth', label: 'Prof.', type: 'knob', min: 0, max: 100, step: 1, unit: '%', defaultValue: 42 },
      { key: 'mix', label: 'Mix', type: 'knob', min: 0, max: 100, step: 1, unit: '%', defaultValue: 85 },
    ],
  },
  {
    type: 'rotary',
    name: 'Rotary',
    shortName: 'ROTARY',
    category: 'Modulación',
    color: '#38BDF8',
    description: 'Simulación de altavoz giratorio clásico con movimiento Doppler estéreo.',
    params: [
      { key: 'rate', label: 'Veloc.', type: 'knob', min: 0.4, max: 8, step: 0.1, unit: 'Hz', defaultValue: 3.2 },
      { key: 'depth', label: 'Prof.', type: 'knob', min: 0, max: 100, step: 1, unit: '%', defaultValue: 72 },
      { key: 'mix', label: 'Mix', type: 'knob', min: 0, max: 100, step: 1, unit: '%', defaultValue: 75 },
    ],
  },
  {
    type: 'vinyl-lofi',
    name: 'Vinyl Lo-Fi',
    shortName: 'VINYL',
    category: 'Modulación',
    color: '#A78BFA',
    description: 'Textura de disco de vinilo con polvo/crackle real, filtro de época y wow analógico.',
    params: [
      { key: 'age', label: 'Época', type: 'knob', min: 0, max: 100, step: 1, unit: '%', defaultValue: 50 },
      { key: 'wow', label: 'Wow', type: 'knob', min: 0, max: 100, step: 1, unit: '%', defaultValue: 35 },
      { key: 'crackle', label: 'Vinilo', type: 'knob', min: 0, max: 100, step: 1, unit: '%', defaultValue: 28 },
      { key: 'drive', label: 'Satur.', type: 'knob', min: 0, max: 100, step: 1, unit: '%', defaultValue: 22 },
    ],
  },
  {
    type: 'auto-pan',
    name: 'Auto-Pan Sync',
    shortName: 'AUTOPAN',
    category: 'Modulación',
    color: '#38BDF8',
    description: 'Paneo estéreo rítmico sincronizado al BPM con onda seno, triángulo o cuadrada.',
    params: [
      { key: 'subdivision', label: 'Tiempo', type: 'select', defaultValue: '1/4', options: SUBDIV_OPTIONS },
      { key: 'freeMs', label: 'Libre ms', type: 'knob', min: 60, max: 2000, step: 10, unit: 'ms', defaultValue: 500 },
      { key: 'depth', label: 'Prof.', type: 'knob', min: 0, max: 100, step: 1, unit: '%', defaultValue: 75 },
      {
        key: 'shape',
        label: 'Onda',
        type: 'select',
        defaultValue: 'sine',
        options: [
          { value: 'sine', label: 'Seno' },
          { value: 'triangle', label: 'Triángulo' },
          { value: 'square', label: 'Cuadrada' },
        ],
      },
    ],
  },

  // ========== DISTORSIÓN Y AMPS ==========
  {
    type: 'fuzz',
    name: 'Fuzz',
    shortName: 'FUZZ',
    category: 'Distorsión y Amps',
    color: '#EF4444',
    description: 'Clipping duro agresivo con armónicos densos y control de tono.',
    params: [
      { key: 'drive', label: 'Drive', type: 'knob', min: 0, max: 100, step: 1, unit: '%', defaultValue: 62 },
      { key: 'tone', label: 'Tono', type: 'knob', min: 0, max: 100, step: 1, unit: '%', defaultValue: 58 },
      { key: 'mix', label: 'Mix', type: 'knob', min: 0, max: 100, step: 1, unit: '%', defaultValue: 85 },
    ],
  },
  {
    type: 'overdrive',
    name: 'Overdrive',
    shortName: 'DRIVE',
    category: 'Distorsión y Amps',
    color: '#F97316',
    description: 'Saturación orgánica de válvulas/diodos con ataque dinámico.',
    params: [
      { key: 'drive', label: 'Drive', type: 'knob', min: 0, max: 100, step: 1, unit: '%', defaultValue: 45 },
      { key: 'tone', label: 'Tono', type: 'knob', min: 0, max: 100, step: 1, unit: '%', defaultValue: 65 },
      { key: 'mix', label: 'Mix', type: 'knob', min: 0, max: 100, step: 1, unit: '%', defaultValue: 80 },
    ],
  },
  {
    type: 'bitcrusher',
    name: 'Bitcrusher',
    shortName: 'CRUSH',
    category: 'Distorsión y Amps',
    color: '#EC4899',
    description: 'Degradación digital de bits y sample rate para sonido lo-fi/retro.',
    params: [
      { key: 'bits', label: 'Bits', type: 'knob', min: 2, max: 16, step: 1, unit: 'bit', defaultValue: 6 },
      { key: 'downsample', label: 'Downsamp', type: 'knob', min: 1, max: 28, step: 1, unit: 'x', defaultValue: 6 },
      { key: 'mix', label: 'Mix', type: 'knob', min: 0, max: 100, step: 1, unit: '%', defaultValue: 75 },
    ],
  },
  {
    type: 'guitar-amp',
    name: 'Guitar Amp Sim',
    shortName: 'GTR AMP',
    category: 'Distorsión y Amps',
    color: '#DC2626',
    description: 'Amplificador de guitarra Clean/Crunch/Metal + simulador de cabinet IR.',
    params: [
      {
        key: 'ampMode',
        label: 'Modo',
        type: 'select',
        defaultValue: 'crunch',
        options: [
          { value: 'clean', label: 'Clean' },
          { value: 'crunch', label: 'Crunch' },
          { value: 'metal', label: 'Metal' },
        ],
      },
      {
        key: 'cabinet',
        label: 'Cabinet',
        type: 'select',
        defaultValue: '4x12-modern',
        options: [
          { value: '1x12-open', label: '1x12 Open' },
          { value: '2x12-vintage', label: '2x12 Vintage' },
          { value: '4x12-modern', label: '4x12 Modern' },
        ],
      },
      { key: 'gain', label: 'Gain', type: 'knob', min: 0, max: 100, step: 1, unit: '%', defaultValue: 55 },
      { key: 'bass', label: 'Bass', type: 'knob', min: -12, max: 12, step: 0.5, unit: 'dB', defaultValue: 2 },
      { key: 'mid', label: 'Mid', type: 'knob', min: -12, max: 12, step: 0.5, unit: 'dB', defaultValue: 0 },
      { key: 'treble', label: 'Treble', type: 'knob', min: -12, max: 12, step: 0.5, unit: 'dB', defaultValue: 2 },
      { key: 'master', label: 'Master', type: 'knob', min: -12, max: 12, step: 0.5, unit: 'dB', defaultValue: 0 },
    ],
  },
  {
    type: 'bass-amp',
    name: 'Bass Amp',
    shortName: 'BASS AMP',
    category: 'Distorsión y Amps',
    color: '#B91C1C',
    description: 'Cabezal de bajo con compresión y simulación de gabinete IR.',
    params: [
      {
        key: 'cabinet',
        label: 'Cabinet',
        type: 'select',
        defaultValue: '8x10-bass',
        options: [
          { value: '8x10-bass', label: '8x10 Classic' },
          { value: '4x10-bass', label: '4x10 Punch' },
          { value: '1x15-bass', label: '1x15 Sub' },
        ],
      },
      { key: 'gain', label: 'Drive', type: 'knob', min: 0, max: 100, step: 1, unit: '%', defaultValue: 38 },
      { key: 'bass', label: 'Low', type: 'knob', min: -12, max: 12, step: 0.5, unit: 'dB', defaultValue: 3.5 },
      { key: 'mid', label: 'Mid', type: 'knob', min: -12, max: 12, step: 0.5, unit: 'dB', defaultValue: 1 },
      { key: 'treble', label: 'High', type: 'knob', min: -12, max: 12, step: 0.5, unit: 'dB', defaultValue: 0 },
      { key: 'master', label: 'Master', type: 'knob', min: -12, max: 12, step: 0.5, unit: 'dB', defaultValue: 0 },
    ],
  },
  {
    type: 'tape-warmth',
    name: 'Tape Warmth',
    shortName: 'TAPE',
    category: 'Distorsión y Amps',
    color: '#FB923C',
    description: 'Saturación suave de cinta analógica con realce grave cálido y recorte dulce de agudos.',
    params: [
      { key: 'drive', label: 'Drive', type: 'knob', min: 0, max: 100, step: 1, unit: '%', defaultValue: 38 },
      { key: 'warmth', label: 'Calidez', type: 'knob', min: 0, max: 100, step: 1, unit: '%', defaultValue: 48 },
      { key: 'mix', label: 'Mix', type: 'knob', min: 0, max: 100, step: 1, unit: '%', defaultValue: 85 },
      { key: 'output', label: 'Salida', type: 'knob', min: -12, max: 12, step: 0.5, unit: 'dB', defaultValue: 0 },
    ],
  },

  // ========== TONO Y ESPACIALIDAD ==========
  {
    type: 'exciter',
    name: 'Exciter',
    shortName: 'EXCITER',
    category: 'Tono y Espacialidad',
    color: '#F43F5E',
    description: 'Generador de brillo armónico en altas frecuencias para presencia vocal.',
    params: [
      { key: 'drive', label: 'Brillo', type: 'knob', min: 0, max: 100, step: 1, unit: '%', defaultValue: 42 },
      { key: 'tone', label: 'Frec.', type: 'knob', min: 0, max: 100, step: 1, unit: '%', defaultValue: 65 },
      { key: 'mix', label: 'Mix', type: 'knob', min: 0, max: 100, step: 1, unit: '%', defaultValue: 55 },
    ],
  },
  {
    type: 'dimension-b',
    name: 'Stereo Wide D',
    shortName: 'WIDE-D',
    category: 'Tono y Espacialidad',
    color: '#E11D48',
    description: 'Ensanchador estéreo espacial estilo chorus multidimensional.',
    params: [
      { key: 'width', label: 'Amplitud', type: 'knob', min: 0, max: 100, step: 1, unit: '%', defaultValue: 65 },
      { key: 'mix', label: 'Mix', type: 'knob', min: 0, max: 100, step: 1, unit: '%', defaultValue: 55 },
    ],
  },
  {
    type: 'pitch-shifter',
    name: 'Pitch Shifter',
    shortName: 'PITCH',
    category: 'Tono y Espacialidad',
    color: '#FB7185',
    description: 'Transpositor de afinación estéreo por semitonos y cents.',
    params: [
      { key: 'semitones', label: 'Semitonos', type: 'knob', min: -12, max: 12, step: 1, unit: 'st', defaultValue: 0 },
      { key: 'cents', label: 'Cents', type: 'knob', min: -50, max: 50, step: 1, unit: 'ct', defaultValue: 0 },
      { key: 'mix', label: 'Mix', type: 'knob', min: 0, max: 100, step: 1, unit: '%', defaultValue: 100 },
    ],
  },
  {
    type: 'sub-bass-enhancer',
    name: 'Sub-Bass Enhancer',
    shortName: 'SUB-BASS',
    category: 'Tono y Espacialidad',
    color: '#84CC16',
    description: 'Refuerza y da pegada sub-grave (40–110 Hz) para 808s y bombos.',
    params: [
      { key: 'freq', label: 'Frec.', type: 'knob', min: 45, max: 130, step: 1, unit: 'Hz', defaultValue: 68 },
      { key: 'boost', label: 'Boost', type: 'knob', min: 0, max: 14, step: 0.5, unit: 'dB', defaultValue: 5.5 },
      { key: 'drive', label: 'Armón.', type: 'knob', min: 0, max: 100, step: 1, unit: '%', defaultValue: 28 },
    ],
  },
  {
    type: 'vocal-doubler',
    name: 'Vocal Doubler',
    shortName: 'DOUBLER',
    category: 'Tono y Espacialidad',
    color: '#F472B6',
    description: 'Doblaje estéreo real >220 Hz que ensancha coros y estribillos manteniendo la voz firme.',
    params: [
      { key: 'width', label: 'Amplitud', type: 'knob', min: 0, max: 100, step: 1, unit: '%', defaultValue: 68 },
      { key: 'detune', label: 'Detune', type: 'knob', min: 0, max: 100, step: 1, unit: '%', defaultValue: 32 },
      { key: 'mix', label: 'Mix', type: 'knob', min: 0, max: 100, step: 1, unit: '%', defaultValue: 42 },
    ],
  },
];

export const FX_CATALOG_MAP: Record<FxPluginType, FxPluginMeta> = Object.fromEntries(
  FX_CATALOG.map((m) => [m.type, m])
) as Record<FxPluginType, FxPluginMeta>;

export function createFxInstance(
  type: FxPluginType,
  overrides: FxParamValueMap = {}
): FxPluginInstance {
  const meta = FX_CATALOG_MAP[type];
  const params: FxParamValueMap = {};
  for (const p of meta.params) {
    params[p.key] = p.defaultValue;
  }
  return {
    id: uid('fx'),
    type,
    enabled: true,
    params: { ...params, ...overrides },
  };
}

export interface FxPreset {
  id: string;
  name: string;
  category: 'Voz' | 'Batería' | 'Guitarra' | 'Bajo / 808' | 'Teclados';
  description: string;
  chain: { type: FxPluginType; params: FxParamValueMap }[];
}

export const FX_PRESETS: FxPreset[] = [
  {
    id: 'vocal-fresh-v3',
    name: 'Vocal Fresh V3 (Auto-Mix)',
    category: 'Voz',
    description: 'Módulo inteligente todo-en-uno: gate, limpieza de graves, de-esser, compresión, aire y space.',
    chain: [
      {
        type: 'vocal-fresh-v3',
        params: {
          freshness: 85,
          clean: 55,
          punch: 55,
          presence: 58,
          space: 28,
          style: 'trap-urbano',
          abBypass: false,
        },
      },
    ],
  },
  {
    id: 'modern-rap',
    name: 'Modern Rap',
    category: 'Voz',
    description: 'Cadena vocal nítida con compresión FET, brillo aéreo y eco sutil.',
    chain: [
      { type: 'noise-gate', params: { threshold: -42, attack: 3, release: 90, floor: -50 } },
      { type: 'hp-lp-filter', params: { hpFreq: 110, lpFreq: 17500, q: 0.8 } },
      { type: 'bl-1176', params: { threshold: -22, ratio: 8, attack: 1.0, release: 95, makeup: 5.5, mix: 100 } },
      { type: 'deesser', params: { freq: 6800, threshold: -26, reduction: 9 } },
      { type: 'eq3-m', params: { low: -2, mid: 1.5, midFreq: 2400, high: 4 } },
      { type: 'exciter', params: { drive: 38, tone: 72, mix: 45 } },
      { type: 'd-delay', params: { subdivision: '1/8', feedback: 28, mix: 16 } },
      { type: 'studio-reverb', params: { mix: 18, decay: 1.4, tone: 68 } },
    ],
  },
  {
    id: 'trap-vocal',
    name: 'Trap Vocal',
    category: 'Voz',
    description: 'Presencia al frente con Cosmic Hall, Ping Pong y doble compresión.',
    chain: [
      { type: 'hp-lp-filter', params: { hpFreq: 120, lpFreq: 18000, q: 0.8 } },
      { type: 'bl-1176', params: { threshold: -24, ratio: 12, attack: 0.8, release: 80, makeup: 6, mix: 100 } },
      { type: 'ba-2a', params: { threshold: -18, makeup: 2.5, mix: 80 } },
      { type: 'deesser', params: { freq: 6500, threshold: -25, reduction: 11 } },
      { type: 'exciter', params: { drive: 50, tone: 76, mix: 55 } },
      { type: 'ping-pong-delay', params: { subdivision: '1/8D', feedback: 44, mix: 24 } },
      { type: 'space-maker', params: { mix: 28, decay: 2.8, tone: 60 } },
    ],
  },
  {
    id: 'clean-studio',
    name: 'Clean Studio',
    category: 'Voz',
    description: 'Sonido profesional natural de estudio con control suave.',
    chain: [
      { type: 'noise-gate', params: { threshold: -46, attack: 4, release: 130, floor: -44 } },
      { type: 'hp-lp-filter', params: { hpFreq: 85, lpFreq: 18500, q: 0.7 } },
      { type: 'ba-2a', params: { threshold: -20, makeup: 3, mix: 100 } },
      { type: 'eq3-m', params: { low: -1, mid: 1, midFreq: 1800, high: 2 } },
      { type: 'deesser', params: { freq: 6600, threshold: -28, reduction: 7 } },
      { type: 'studio-reverb', params: { mix: 15, decay: 1.5, tone: 65 } },
    ],
  },
  {
    id: 'lo-fi-vocal',
    name: 'Lo-Fi Vocal',
    category: 'Voz',
    description: 'Voz filtrada vintage con cinta cálida, vibrato y bitcrush ligero.',
    chain: [
      { type: 'hp-lp-filter', params: { hpFreq: 260, lpFreq: 4200, q: 1.4 } },
      { type: 'bitcrusher', params: { bits: 10, downsample: 4, mix: 38 } },
      { type: 'vibrato', params: { rate: 3.4, depth: 28, mix: 50 } },
      { type: 'tape-delay', params: { subdivision: '1/4', feedback: 42, wow: 55, mix: 26 } },
      { type: 'ambience', params: { mix: 25, decay: 0.75, tone: 42 } },
    ],
  },
  {
    id: 'bedroom-pop',
    name: 'Bedroom Pop',
    category: 'Voz',
    description: 'Voz íntima y ancha con Chorus, Stereo Wide D y reverb soñadora.',
    chain: [
      { type: 'ba-2a', params: { threshold: -22, makeup: 4, mix: 100 } },
      { type: 'eq3-m', params: { low: -1.5, mid: 0.5, midFreq: 1500, high: 3 } },
      { type: 'chorus', params: { rate: 1.1, depth: 52, mix: 34 } },
      { type: 'dimension-b', params: { width: 72, mix: 48 } },
      { type: 'space-maker', params: { mix: 30, decay: 2.9, tone: 58 } },
    ],
  },
  {
    id: 'radio-voice',
    name: 'Radio Voice',
    category: 'Voz',
    description: 'Efecto teléfono/radio AM con overdrive suave y rango medio marcado.',
    chain: [
      { type: 'hp-lp-filter', params: { hpFreq: 520, lpFreq: 3100, q: 2.1 } },
      { type: 'overdrive', params: { drive: 34, tone: 52, mix: 58 } },
      { type: 'bl-1176', params: { threshold: -26, ratio: 12, attack: 0.5, release: 70, makeup: 6.5, mix: 100 } },
    ],
  },
  {
    id: 'heavy-metal-guitar',
    name: 'Heavy Metal Guitar',
    category: 'Guitarra',
    description: 'Riff de alta ganancia con Noise Gate, Overdrive, Metal Amp y 4x12.',
    chain: [
      { type: 'noise-gate', params: { threshold: -34, attack: 1.5, release: 65, floor: -64 } },
      { type: 'overdrive', params: { drive: 42, tone: 72, mix: 65 } },
      {
        type: 'guitar-amp',
        params: { ampMode: 'metal', cabinet: '4x12-modern', gain: 84, bass: 3, mid: -2.5, treble: 4, master: -1 },
      },
      { type: 'graphic-eq-7', params: { b100: 2.5, b200: 0, b400: -2, b800: -3, b1600: 1.5, b3200: 3, b6400: 1.5 } },
    ],
  },
  {
    id: '808-punch',
    name: '808 Punch',
    category: 'Bajo / 808',
    description: 'Sub-grave masivo con armónicos audibles en altavoces pequeños y limitador.',
    chain: [
      { type: 'sub-bass-enhancer', params: { freq: 62, boost: 7, drive: 44 } },
      { type: 'overdrive', params: { drive: 26, tone: 35, mix: 42 } },
      { type: 'bl-1176', params: { threshold: -18, ratio: 8, attack: 12, release: 130, makeup: 3, mix: 75 } },
      { type: 'limiter', params: { makeup: 2.5, ceiling: -0.8, release: 90 } },
    ],
  },
  {
    id: 'warm-piano',
    name: 'Warm Piano',
    category: 'Teclados',
    description: 'Piano cálido con compresión óptica, ancho estéreo y sala de estudio.',
    chain: [
      { type: 'ba-2a', params: { threshold: -18, makeup: 2, mix: 65 } },
      { type: 'eq3-m', params: { low: 2, mid: -1, midFreq: 650, high: 1.5 } },
      { type: 'dimension-b', params: { width: 58, mix: 38 } },
      { type: 'studio-reverb', params: { mix: 26, decay: 2.3, tone: 54 } },
    ],
  },
  {
    id: 'reggaeton-lead',
    name: 'Reggaeton / RKT Lead',
    category: 'Voz',
    description: 'Voz urbana brillante al frente con Vocal Fresh V3, Doubler sutil y eco 1/8.',
    chain: [
      {
        type: 'vocal-fresh-v3',
        params: {
          freshness: 90,
          clean: 68,
          punch: 66,
          presence: 78,
          space: 26,
          warmth: 34,
          width: 28,
          style: 'reggaeton-rkt',
          abBypass: false,
        },
      },
      { type: 'vocal-doubler', params: { width: 58, detune: 24, mix: 24 } },
      { type: 'filter-echo', params: { subdivision: '1/8', feedback: 28, filterFreq: 2100, mix: 16 } },
    ],
  },
  {
    id: 'adlib-radio',
    name: 'Adlib Radio / Intro',
    category: 'Voz',
    description: 'Adlibs filtrados tipo teléfono con saturación, eco ping-pong y reverb amplia.',
    chain: [
      { type: 'telephone-fx', params: { lowCut: 580, highCut: 2900, grit: 45, mix: 100 } },
      { type: 'ping-pong-delay', params: { subdivision: '1/8D', feedback: 46, mix: 32 } },
      { type: 'studio-reverb', params: { mix: 28, decay: 2.1, tone: 52 } },
    ],
  },
  {
    id: 'ott-master-drums',
    name: 'OTT Punch Batería',
    category: 'Batería',
    description: 'Pegada agresiva para kits y loops con Transient Shaper, OTT y calidez de cinta.',
    chain: [
      { type: 'transient-shaper', params: { attack: 45, sustain: -12, gain: 0.5 } },
      { type: 'ott-multiband', params: { depth: 44, lowGain: 2.5, midGain: 1, highGain: 3.5, output: -1 } },
      { type: 'tape-warmth', params: { drive: 34, warmth: 42, mix: 70, output: 0 } },
      { type: 'limiter', params: { makeup: 1.5, ceiling: -0.6, release: 75 } },
    ],
  },
  {
    id: 'lofi-vinyl-keys',
    name: 'Lo-Fi Vinyl Keys',
    category: 'Teclados',
    description: 'Teclas nostálgicas con vinilo real, wow analógico, cinta y shimmer suave.',
    chain: [
      { type: 'vinyl-lofi', params: { age: 58, wow: 42, crackle: 32, drive: 26 } },
      { type: 'tape-warmth', params: { drive: 28, warmth: 55, mix: 80, output: 0 } },
      { type: 'studio-reverb', params: { mix: 28, decay: 2.4, tone: 42 } },
    ],
  },
  {
    id: 'shimmer-dream',
    name: 'Shimmer Etéreo',
    category: 'Teclados',
    description: 'Atmósfera celestial con Shimmer +12 st, Auto-Pan suave y calidez.',
    chain: [
      { type: 'tape-warmth', params: { drive: 22, warmth: 45, mix: 65, output: 0 } },
      { type: 'shimmer-reverb', params: { mix: 48, decay: 4.2, shimmer: 68, tone: 72 } },
      { type: 'auto-pan', params: { subdivision: '1/2', depth: 45, shape: 'sine' } },
    ],
  },
  {
    id: 'drill-808-slam',
    name: 'Drill 808 Slam',
    category: 'Bajo / 808',
    description: '808 agresivo con sub-armónicos, transient punch, tape drive y limitador brickwall.',
    chain: [
      { type: 'transient-shaper', params: { attack: 35, sustain: 15, gain: 0 } },
      { type: 'sub-bass-enhancer', params: { freq: 58, boost: 7.5, drive: 56 } },
      { type: 'tape-warmth', params: { drive: 52, warmth: 48, mix: 85, output: -1 } },
      { type: 'limiter', params: { makeup: 2.5, ceiling: -0.5, release: 70 } },
    ],
  },
];
