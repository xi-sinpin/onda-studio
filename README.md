# BandLab Studio — DAW Web Gratuito

Réplica gratuita, 100% local y sin APIs pagas de **BandLab Studio** en el navegador, construida con React, TypeScript, Vite, Tailwind CSS v4, Web Audio API + Tone.js, AudioWorkletProcessors de baja latencia, Zustand, IndexedDB y exportación local WAV/MP3 (`@breezystack/lamejs`).

## Demo en vivo (GitHub Pages)
https://xi-sinpin.github.io/bandlab-studio/

## Funcionalidades principales
- **Transporte y línea de tiempo**: Play/Pause/Stop/Record, Loop arrastrable, BPM + Tap Tempo, compás, tonalidad/escala, metrónomo con count-in, Undo/Redo (50 estados), drag & drop de WAV/MP3, formas de onda reales, fade in/out, slice, trim, loop de clips y automatización de volumen/pan.
- **Vocal Fresh V3 (Auto-Mix Vocal)**: Análisis DSP real de 5 bandas (`OfflineAudioContext` sobre clip vocal o 4s de micrófono en vivo) para calibrar Noise Gate, High-Pass/Mud EQ, De-Esser, Compresión/Nivelador, Presencia/Aire y Space al BPM, con botón **A/B compensado en volumen**, macro **Freshness / Mix**, 4 perillas de ajuste fino y 5 estilos (*Trap/Urbano, Pop Brillante, Rap Seco, R&B Suave, Podcast/Radio*).
- **AutoPitch**: Detector de tono YIN + pitch shifting granular en tiempo real con dial de intensidad, velocidad de retune y 5 modos (*Classic, Duet, Robot, Big Harmony, Modern Rap*).
- **Suite de 33 Plugins FX + 10 Presets**: Dinámica (Noise Gate, BL 1176, BA-2A, Limiter, DeEsser), EQ y Filtros, Reverbs por convolución, Delays sincronizados al BPM, Modulación, Distorsión y Amps con IR de cabinets, Tono y Espacialidad (incluyendo *Vocal Fresh V3*).
- **Masterización Gratuita Integrada**: Crossover multibanda de 3 bandas, saturación armónica, imagen estéreo Mid/Side, limitador brickwall `-1 dBTP` / objetivo `-14 LUFS`, bypass A/B y 4 presets (*Universal, Fire, Clarity, Tape*).
- **Instrumentos Virtuales, Drum Machine y Sampler**: Piano Roll completo + sintetizador con 8 presets, secuenciador de 16 pasos con patrones A–H y 4 kits, y Sampler de 16 pads con recorte, pitch, reversa y grabación desde micrófono.
- **Extras**: Afinador cromático en vivo, Bloc de Letras sincronizable, guardado/carga completa en IndexedDB y exportación offline WAV (16/24-bit), MP3 (192/320 kbps) y Stems ZIP.

## Ejecutar en local
```bash
npm install
npm run dev
```

## Compilar para producción
```bash
npm run build
```
