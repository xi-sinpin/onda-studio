# Onda Studio — DAW Web Gratuito

Estudio de producción musical (DAW) gratuito, 100% local y sin APIs pagas en el navegador, construido con React, TypeScript, Vite, Tailwind CSS v4, Web Audio API + Tone.js, AudioWorkletProcessors de baja latencia, Zustand, IndexedDB y exportación local WAV/MP3 (`@breezystack/lamejs`).

## Demo en vivo (GitHub Pages)
https://xi-sinpin.github.io/onda-studio/

## Funcionalidades principales
- **Calibración y Fix de Latencia de Micrófono**: Prueba acústica automática de 5 pulsos chirp con correlación cruzada a nivel de sample (`ChannelMergerNode`), ajuste manual de `-150` a `+400 ms`, presets rápidos de hardware, re-alineación no destructiva de clips grabados y **Monitoreo Directo de Baja Latencia** para cantar sin eco en auriculares.
- **Transporte y línea de tiempo**: Play/Pause/Stop/Record, Loop arrastrable, BPM + Tap Tempo, compás, tonalidad/escala, metrónomo con count-in, Undo/Redo (50 estados), drag & drop de WAV/MP3, formas de onda reales, fade in/out, slice, trim, loop de clips y automatización de volumen/pan.
- **Vocal Fresh V3 (Auto-Mix Vocal)**: Análisis DSP real de 5 bandas (`OfflineAudioContext` sobre clip vocal o 4s de micrófono en vivo) para calibrar Noise Gate, High-Pass/Mud EQ, De-Esser, Compresión/Nivelador, Presencia/Aire y Space al BPM, con botón **A/B compensado en volumen**, macro **Freshness / Mix**, 4 perillas de ajuste fino y 5 estilos (*Trap/Urbano, Pop Brillante, Rap Seco, R&B Suave, Podcast/Radio*).
- **PitchTune**: Detector de tono YIN + pitch shifting granular en tiempo real con dial de intensidad, velocidad de retune y 5 modos (*Natural, Dúo, Robótico, Coro Estéreo, Urbano Snap*).
- **Suite de 33 Plugins FX + 10 Presets**: Dinámica (Noise Gate, FET-76 Comp, Opto-2A Tube, Limiter, DeEsser), EQ y Filtros (EQ-3 Studio, EQ Gráfico 7B, HP/LP Filter, AutoFilter), Reverbs por convolución (Studio Reverb, Cosmic Hall, Spring Reverb, Ambience), Delays sincronizados al BPM (Filter Echo, Ping Pong Delay, Tape Delay, Sync Delay), Modulación, Distorsión y Amps con IR de cabinets, Tono y Espacialidad (incluyendo *Vocal Fresh V3*, Exciter, Stereo Wide D, Pitch Shifter y Sub-Bass Enhancer).
- **Masterización Gratuita Integrada**: Crossover multibanda de 3 bandas, saturación armónica, imagen estéreo Mid/Side, limitador brickwall `-1 dBTP` / objetivo `-14 LUFS`, bypass A/B y 4 presets (*Equilibrio, Impacto, Cristal, Analógico*).
- **Instrumentos Virtuales, Drum Machine y Sampler**: Piano Roll completo + sintetizador con 8 presets, secuenciador de 16 pasos con patrones A–H y 4 kits, y Sampler de 16 pads con recorte, pitch, reversa y grabación desde micrófono.
- **Extras**: Afinador cromático en vivo, Bloc de Letras sincronizable, guardado/carga completa en IndexedDB (`onda-studio-db`) y exportación offline WAV (16/24-bit), MP3 (192/320 kbps) y Stems ZIP.

## Ejecutar en local
```bash
npm install
npm run dev
```

## Compilar para producción
```bash
npm run build
```
