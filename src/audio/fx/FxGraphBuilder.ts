import type {
  AutoPitchSettings,
  AutoPitchTelemetry,
  FxParamValueMap,
  FxPluginInstance,
  NoteName,
  ScaleType,
} from '../../types/studio';
import {
  clamp,
  dbToGain,
  delaySubdivisionToSec,
  noteNameToIndex,
  scaleTypeToIndex,
} from '../../utils/music';
import { getCabinetIR, getReverbIR, type CabinetModel } from './impulseResponses';
import { createVocalFreshV3Node } from './VocalFreshNode';

export interface BuiltFxNode {
  id: string;
  type: FxPluginInstance['type'];
  input: GainNode;
  output: GainNode;
  updateParams: (params: FxParamValueMap, bpm: number) => void;
  setEnabled: (enabled: boolean) => void;
  dispose: () => void;
}

export interface BuiltAutoPitchNode {
  input: AudioNode;
  output: AudioNode;
  update: (settings: AutoPitchSettings, projectKey: NoteName, projectScale: ScaleType) => void;
  dispose: () => void;
}

const MODE_INDEX_MAP = {
  classic: 0,
  duet: 1,
  robot: 2,
  'big-harmony': 3,
  'modern-rap': 4,
  'trap-melodic': 5,
} as const;

function makeWire(
  ctx: BaseAudioContext,
  id: string,
  type: FxPluginInstance['type'],
  buildCore: (
    wetIn: AudioNode,
    wetOut: AudioNode
  ) => {
    update: (params: FxParamValueMap, bpm: number) => void;
    dispose?: () => void;
  },
  initialParams: FxParamValueMap,
  initialEnabled: boolean,
  bpm: number
): BuiltFxNode {
  const input = ctx.createGain();
  const output = ctx.createGain();
  const dryGain = ctx.createGain();
  const wetGain = ctx.createGain();
  dryGain.gain.value = initialEnabled ? 0 : 1;
  wetGain.gain.value = initialEnabled ? 1 : 0;
  const wetIn = ctx.createGain();
  const wetOut = ctx.createGain();

  input.connect(dryGain);
  dryGain.connect(output);

  input.connect(wetIn);
  wetOut.connect(wetGain);
  wetGain.connect(output);

  const core = buildCore(wetIn, wetOut);
  core.update(initialParams, bpm);

  let enabled = initialEnabled;
  const applyEnabled = (en: boolean) => {
    enabled = en;
    const t = ctx.currentTime;
    dryGain.gain.setTargetAtTime(en ? 0 : 1, t, 0.008);
    wetGain.gain.setTargetAtTime(en ? 1 : 0, t, 0.008);
  };
  applyEnabled(enabled);

  return {
    id,
    type,
    input,
    output,
    updateParams: (params, nextBpm) => core.update(params, nextBpm),
    setEnabled: applyEnabled,
    dispose: () => {
      try {
        core.dispose?.();
      } catch {
        // ignore
      }
      input.disconnect();
      dryGain.disconnect();
      wetGain.disconnect();
      wetIn.disconnect();
      wetOut.disconnect();
      output.disconnect();
    },
  };
}

function getNum(p: FxParamValueMap, key: string, fallback: number): number {
  const v = p[key];
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback;
}

function getStr(p: FxParamValueMap, key: string, fallback: string): string {
  const v = p[key];
  return typeof v === 'string' ? v : fallback;
}

function setKParam(node: AudioWorkletNode, name: string, value: number, t: number): void {
  const param = node.parameters.get(name);
  if (param) param.setValueAtTime(value, t);
}

export function createAutoPitchNode(
  ctx: BaseAudioContext,
  initial: AutoPitchSettings,
  projectKey: NoteName,
  projectScale: ScaleType,
  onTelemetry?: (t: AutoPitchTelemetry) => void
): BuiltAutoPitchNode {
  const node = new AudioWorkletNode(ctx, 'pitchtune-processor', {
    numberOfInputs: 1,
    numberOfOutputs: 1,
    outputChannelCount: [2],
  });

  // Gentle spectral formant tilt stage (preserves level, shapes throat/air color)
  const formantLow = ctx.createBiquadFilter();
  formantLow.type = 'lowshelf';
  formantLow.frequency.value = 520;
  const formantMid = ctx.createBiquadFilter();
  formantMid.type = 'peaking';
  formantMid.frequency.value = 1800;
  formantMid.Q.value = 0.85;
  const formantHigh = ctx.createBiquadFilter();
  formantHigh.type = 'highshelf';
  formantHigh.frequency.value = 3400;

  node.connect(formantLow);
  formantLow.connect(formantMid);
  formantMid.connect(formantHigh);

  if (onTelemetry) {
    node.port.onmessage = (e) => {
      onTelemetry(e.data as AutoPitchTelemetry);
    };
  }

  const update = (settings: AutoPitchSettings, pKey: NoteName, pScale: ScaleType) => {
    const t = ctx.currentTime;
    const key = settings.syncProjectKey ? pKey : settings.key;
    const scale = settings.syncProjectKey ? pScale : settings.scale;
    const humanize = clamp(settings.humanize ?? 20, 0, 100);
    const mix = clamp(settings.mix ?? 100, 0, 100);
    const formant = settings.enabled ? clamp(settings.formant ?? 0, -12, 12) : 0;

    setKParam(node, 'enabled', settings.enabled ? 1 : 0, t);
    setKParam(node, 'amount', clamp(settings.amount, 0, 100), t);
    setKParam(node, 'speed', clamp(settings.speed, 0, 100), t);
    setKParam(node, 'mode', MODE_INDEX_MAP[settings.mode] ?? 0, t);
    setKParam(node, 'key', Math.max(0, noteNameToIndex(key)), t);
    setKParam(node, 'scale', scaleTypeToIndex(scale), t);
    setKParam(node, 'humanize', humanize, t);
    setKParam(node, 'mix', mix, t);

    // Positive formant = brighter/smaller vocal tract; negative = deeper/chestier
    const tiltNorm = (formant / 12) * (mix / 100);
    formantLow.gain.setTargetAtTime(-tiltNorm * 4.5, t, 0.02);
    formantMid.frequency.setTargetAtTime(1800 * Math.pow(2, tiltNorm * 0.45), t, 0.02);
    formantMid.gain.setTargetAtTime(Math.abs(tiltNorm) * 2.2, t, 0.02);
    formantHigh.gain.setTargetAtTime(tiltNorm * 5.0, t, 0.02);
  };

  update(initial, projectKey, projectScale);

  return {
    input: node,
    output: formantHigh,
    update,
    dispose: () => {
      node.port.onmessage = null;
      node.disconnect();
      formantLow.disconnect();
      formantMid.disconnect();
      formantHigh.disconnect();
    },
  };
}

export function createFxPluginNode(
  ctx: BaseAudioContext,
  instance: FxPluginInstance,
  bpm: number,
  onGrTelemetry?: (grDb: number) => void
): BuiltFxNode {
  const { id, type, params, enabled } = instance;

  const makeDynamics = (mode: number) =>
    makeWire(
      ctx,
      id,
      type,
      (wetIn, wetOut) => {
        const worklet = new AudioWorkletNode(ctx, 'dynamics-processor', {
          numberOfInputs: 1,
          numberOfOutputs: 1,
          outputChannelCount: [2],
        });
        if (onGrTelemetry) {
          worklet.port.onmessage = (e) => {
            if (typeof e.data?.grDb === 'number') onGrTelemetry(e.data.grDb);
          };
        }
        wetIn.connect(worklet);
        worklet.connect(wetOut);
        return {
          update: (p) => {
            const t = ctx.currentTime;
            setKParam(worklet, 'mode', mode, t);
            setKParam(worklet, 'threshold', getNum(p, 'threshold', -18), t);
            setKParam(worklet, 'ratio', Number(p.ratio ?? 4), t);
            setKParam(worklet, 'attack', getNum(p, 'attack', 5), t);
            setKParam(worklet, 'release', getNum(p, 'release', 120), t);
            setKParam(worklet, 'makeup', getNum(p, 'makeup', 0), t);
            setKParam(worklet, 'floor', getNum(p, 'floor', -45), t);
            setKParam(worklet, 'mix', getNum(p, 'mix', 100) / 100, t);
            setKParam(worklet, 'freq', getNum(p, 'freq', 6500), t);
            setKParam(worklet, 'reduction', getNum(p, 'reduction', 9), t);
            setKParam(worklet, 'ceiling', getNum(p, 'ceiling', -1), t);
          },
          dispose: () => {
            worklet.port.onmessage = null;
            worklet.disconnect();
          },
        };
      },
      params,
      enabled,
      bpm
    );

  const makeReverb = (kind: 'studio' | 'space' | 'spring' | 'ambience') =>
    makeWire(
      ctx,
      id,
      type,
      (wetIn, wetOut) => {
        const dry = ctx.createGain();
        const wet = ctx.createGain();
        const convolver = ctx.createConvolver();
        const tone = ctx.createBiquadFilter();
        tone.type = 'lowpass';

        wetIn.connect(dry);
        dry.connect(wetOut);

        wetIn.connect(convolver);
        convolver.connect(tone);
        tone.connect(wet);
        wet.connect(wetOut);

        let lastDecay = -1;
        let lastTone = -1;

        return {
          update: (p) => {
            const t = ctx.currentTime;
            const mix = clamp(getNum(p, 'mix', 25) / 100, 0, 1);
            const decay = getNum(p, 'decay', 1.8);
            const brightness = clamp(getNum(p, 'tone', 60) / 100, 0, 1);

            dry.gain.setTargetAtTime(Math.cos(mix * Math.PI * 0.5), t, 0.01);
            wet.gain.setTargetAtTime(Math.sin(mix * Math.PI * 0.5) * 1.15, t, 0.01);
            tone.frequency.setTargetAtTime(1400 + brightness * 14000, t, 0.015);

            const qDecay = Math.round(decay * 10) / 10;
            const qDamp = Math.round((1 - brightness) * 10) / 10;
            if (qDecay !== lastDecay || qDamp !== lastTone) {
              lastDecay = qDecay;
              lastTone = qDamp;
              convolver.buffer = getReverbIR(ctx, kind, decay, 1 - brightness);
            }
          },
          dispose: () => {
            dry.disconnect();
            wet.disconnect();
            convolver.disconnect();
            tone.disconnect();
          },
        };
      },
      params,
      enabled,
      bpm
    );

  const makeSaturator = (satMode: number) =>
    makeWire(
      ctx,
      id,
      type,
      (wetIn, wetOut) => {
        const sat = new AudioWorkletNode(ctx, 'saturator-processor', {
          numberOfInputs: 1,
          numberOfOutputs: 1,
          outputChannelCount: [2],
        });
        wetIn.connect(sat);
        sat.connect(wetOut);
        return {
          update: (p) => {
            const t = ctx.currentTime;
            setKParam(sat, 'mode', satMode, t);
            setKParam(sat, 'drive', clamp(getNum(p, 'drive', 45) / 100, 0, 1), t);
            setKParam(sat, 'tone', clamp(getNum(p, 'tone', 60) / 100, 0, 1), t);
            setKParam(sat, 'mix', clamp(getNum(p, 'mix', 85) / 100, 0, 1), t);
            setKParam(sat, 'bits', getNum(p, 'bits', 6), t);
            setKParam(sat, 'downsample', getNum(p, 'downsample', 6), t);
          },
          dispose: () => sat.disconnect(),
        };
      },
      params,
      enabled,
      bpm
    );

  switch (type) {
    // ---- DINÁMICA ----
    case 'noise-gate':
      return makeDynamics(0);
    case 'bl-1176':
      return makeDynamics(1);
    case 'ba-2a':
      return makeDynamics(2);
    case 'limiter':
      return makeDynamics(3);
    case 'deesser':
      return makeDynamics(4);

    // ---- EQ Y FILTROS ----
    case 'eq3-m':
      return makeWire(
        ctx,
        id,
        type,
        (wetIn, wetOut) => {
          const low = ctx.createBiquadFilter();
          low.type = 'lowshelf';
          low.frequency.value = 180;
          const mid = ctx.createBiquadFilter();
          mid.type = 'peaking';
          mid.Q.value = 1.0;
          const high = ctx.createBiquadFilter();
          high.type = 'highshelf';
          high.frequency.value = 4200;
          wetIn.connect(low);
          low.connect(mid);
          mid.connect(high);
          high.connect(wetOut);
          return {
            update: (p) => {
              const t = ctx.currentTime;
              low.gain.setTargetAtTime(getNum(p, 'low', 0), t, 0.01);
              mid.gain.setTargetAtTime(getNum(p, 'mid', 0), t, 0.01);
              mid.frequency.setTargetAtTime(getNum(p, 'midFreq', 1200), t, 0.01);
              high.gain.setTargetAtTime(getNum(p, 'high', 0), t, 0.01);
            },
            dispose: () => {
              low.disconnect();
              mid.disconnect();
              high.disconnect();
            },
          };
        },
        params,
        enabled,
        bpm
      );

    case 'graphic-eq-7':
      return makeWire(
        ctx,
        id,
        type,
        (wetIn, wetOut) => {
          const freqs = [100, 200, 400, 800, 1600, 3200, 6400];
          const keys = ['b100', 'b200', 'b400', 'b800', 'b1600', 'b3200', 'b6400'];
          const filters = freqs.map((f, i) => {
            const bq = ctx.createBiquadFilter();
            bq.type = i === 0 ? 'lowshelf' : i === freqs.length - 1 ? 'highshelf' : 'peaking';
            bq.frequency.value = f;
            bq.Q.value = 1.4;
            return bq;
          });
          wetIn.connect(filters[0]);
          for (let i = 0; i < filters.length - 1; i++) {
            filters[i].connect(filters[i + 1]);
          }
          filters[filters.length - 1].connect(wetOut);
          return {
            update: (p) => {
              const t = ctx.currentTime;
              filters.forEach((f, i) => f.gain.setTargetAtTime(getNum(p, keys[i], 0), t, 0.01));
            },
            dispose: () => filters.forEach((f) => f.disconnect()),
          };
        },
        params,
        enabled,
        bpm
      );

    case 'hp-lp-filter':
      return makeWire(
        ctx,
        id,
        type,
        (wetIn, wetOut) => {
          const hp = ctx.createBiquadFilter();
          hp.type = 'highpass';
          const lp = ctx.createBiquadFilter();
          lp.type = 'lowpass';
          wetIn.connect(hp);
          hp.connect(lp);
          lp.connect(wetOut);
          return {
            update: (p) => {
              const t = ctx.currentTime;
              hp.frequency.setTargetAtTime(clamp(getNum(p, 'hpFreq', 80), 20, 10000), t, 0.01);
              lp.frequency.setTargetAtTime(clamp(getNum(p, 'lpFreq', 18000), 120, 20000), t, 0.01);
              const q = clamp(getNum(p, 'q', 0.9), 0.5, 14);
              hp.Q.setTargetAtTime(q, t, 0.01);
              lp.Q.setTargetAtTime(q, t, 0.01);
            },
            dispose: () => {
              hp.disconnect();
              lp.disconnect();
            },
          };
        },
        params,
        enabled,
        bpm
      );

    case 'autofilter':
      return makeWire(
        ctx,
        id,
        type,
        (wetIn, wetOut) => {
          const filter = ctx.createBiquadFilter();
          filter.type = 'lowpass';
          const lfo = ctx.createOscillator();
          lfo.type = 'sine';
          const lfoGain = ctx.createGain();
          lfo.connect(lfoGain);
          lfoGain.connect(filter.frequency);
          lfo.start();
          wetIn.connect(filter);
          filter.connect(wetOut);
          return {
            update: (p) => {
              const t = ctx.currentTime;
              const baseFreq = getNum(p, 'freq', 900);
              const depth = clamp(getNum(p, 'depth', 65) / 100, 0, 1);
              filter.frequency.setTargetAtTime(baseFreq, t, 0.015);
              filter.Q.setTargetAtTime(getNum(p, 'q', 3.5), t, 0.015);
              lfo.frequency.setTargetAtTime(getNum(p, 'rate', 1.8), t, 0.015);
              lfoGain.gain.setTargetAtTime(baseFreq * depth * 0.85, t, 0.015);
            },
            dispose: () => {
              lfo.stop();
              lfo.disconnect();
              lfoGain.disconnect();
              filter.disconnect();
            },
          };
        },
        params,
        enabled,
        bpm
      );

    // ---- REVERB ----
    case 'studio-reverb':
      return makeReverb('studio');
    case 'space-maker':
      return makeReverb('space');
    case 'spring-reverb':
      return makeReverb('spring');
    case 'ambience':
      return makeReverb('ambience');

    // ---- DELAY ----
    case 'filter-echo':
      return makeWire(
        ctx,
        id,
        type,
        (wetIn, wetOut) => {
          const dry = ctx.createGain();
          const wet = ctx.createGain();
          const delay = ctx.createDelay(2.5);
          const fb = ctx.createGain();
          const bp = ctx.createBiquadFilter();
          bp.type = 'bandpass';
          bp.Q.value = 1.1;

          wetIn.connect(dry);
          dry.connect(wetOut);

          wetIn.connect(delay);
          delay.connect(bp);
          bp.connect(fb);
          fb.connect(delay);
          bp.connect(wet);
          wet.connect(wetOut);

          return {
            update: (p, currentBpm) => {
              const t = ctx.currentTime;
              const sec = delaySubdivisionToSec(
                getStr(p, 'subdivision', '1/4'),
                getNum(p, 'freeMs', 375),
                currentBpm
              );
              const mix = clamp(getNum(p, 'mix', 26) / 100, 0, 1);
              delay.delayTime.setTargetAtTime(sec, t, 0.03);
              fb.gain.setTargetAtTime(clamp(getNum(p, 'feedback', 40) / 100, 0, 0.9), t, 0.02);
              bp.frequency.setTargetAtTime(getNum(p, 'filterFreq', 1800), t, 0.02);
              dry.gain.setTargetAtTime(1 - mix * 0.25, t, 0.01);
              wet.gain.setTargetAtTime(mix, t, 0.01);
            },
            dispose: () => {
              dry.disconnect();
              wet.disconnect();
              delay.disconnect();
              fb.disconnect();
              bp.disconnect();
            },
          };
        },
        params,
        enabled,
        bpm
      );

    case 'ping-pong-delay':
      return makeWire(
        ctx,
        id,
        type,
        (wetIn, wetOut) => {
          const dry = ctx.createGain();
          const wet = ctx.createGain();
          const dL = ctx.createDelay(2.5);
          const dR = ctx.createDelay(2.5);
          const fbL = ctx.createGain();
          const fbR = ctx.createGain();
          const merger = ctx.createChannelMerger(2);

          wetIn.connect(dry);
          dry.connect(wetOut);

          wetIn.connect(dL);
          dL.connect(fbL);
          fbL.connect(dR);
          dR.connect(fbR);
          fbR.connect(dL);

          dL.connect(merger, 0, 0);
          dR.connect(merger, 0, 1);
          merger.connect(wet);
          wet.connect(wetOut);

          return {
            update: (p, currentBpm) => {
              const t = ctx.currentTime;
              const sec = delaySubdivisionToSec(
                getStr(p, 'subdivision', '1/8D'),
                getNum(p, 'freeMs', 320),
                currentBpm
              );
              const mix = clamp(getNum(p, 'mix', 28) / 100, 0, 1);
              const fbVal = clamp(getNum(p, 'feedback', 42) / 100, 0, 0.88);
              dL.delayTime.setTargetAtTime(sec, t, 0.03);
              dR.delayTime.setTargetAtTime(sec, t, 0.03);
              fbL.gain.setTargetAtTime(fbVal, t, 0.02);
              fbR.gain.setTargetAtTime(fbVal, t, 0.02);
              dry.gain.setTargetAtTime(1 - mix * 0.25, t, 0.01);
              wet.gain.setTargetAtTime(mix, t, 0.01);
            },
            dispose: () => {
              dry.disconnect();
              wet.disconnect();
              dL.disconnect();
              dR.disconnect();
              fbL.disconnect();
              fbR.disconnect();
              merger.disconnect();
            },
          };
        },
        params,
        enabled,
        bpm
      );

    case 'tape-delay':
      return makeWire(
        ctx,
        id,
        type,
        (wetIn, wetOut) => {
          const dry = ctx.createGain();
          const wet = ctx.createGain();
          const delay = ctx.createDelay(2.5);
          const lp = ctx.createBiquadFilter();
          lp.type = 'lowpass';
          lp.frequency.value = 2800;
          const fb = ctx.createGain();
          const wowLfo = ctx.createOscillator();
          wowLfo.frequency.value = 0.8;
          const wowGain = ctx.createGain();
          wowLfo.connect(wowGain);
          wowGain.connect(delay.delayTime);
          wowLfo.start();

          const sat = new AudioWorkletNode(ctx, 'saturator-processor', {
            numberOfInputs: 1,
            numberOfOutputs: 1,
            outputChannelCount: [2],
          });
          setKParam(sat, 'mode', 0, ctx.currentTime);
          setKParam(sat, 'drive', 0.35, ctx.currentTime);
          setKParam(sat, 'mix', 0.65, ctx.currentTime);

          wetIn.connect(dry);
          dry.connect(wetOut);

          wetIn.connect(delay);
          delay.connect(lp);
          lp.connect(sat);
          sat.connect(fb);
          fb.connect(delay);
          sat.connect(wet);
          wet.connect(wetOut);

          return {
            update: (p, currentBpm) => {
              const t = ctx.currentTime;
              const sec = delaySubdivisionToSec(
                getStr(p, 'subdivision', '1/4'),
                getNum(p, 'freeMs', 420),
                currentBpm
              );
              const mix = clamp(getNum(p, 'mix', 28) / 100, 0, 1);
              const wow = clamp(getNum(p, 'wow', 32) / 100, 0, 1);
              delay.delayTime.setTargetAtTime(sec, t, 0.03);
              fb.gain.setTargetAtTime(clamp(getNum(p, 'feedback', 45) / 100, 0, 0.88), t, 0.02);
              wowGain.gain.setTargetAtTime(wow * 0.0045, t, 0.02);
              dry.gain.setTargetAtTime(1 - mix * 0.25, t, 0.01);
              wet.gain.setTargetAtTime(mix, t, 0.01);
            },
            dispose: () => {
              wowLfo.stop();
              wowLfo.disconnect();
              wowGain.disconnect();
              delay.disconnect();
              lp.disconnect();
              sat.disconnect();
              fb.disconnect();
              dry.disconnect();
              wet.disconnect();
            },
          };
        },
        params,
        enabled,
        bpm
      );

    case 'd-delay':
      return makeWire(
        ctx,
        id,
        type,
        (wetIn, wetOut) => {
          const dry = ctx.createGain();
          const wet = ctx.createGain();
          const delay = ctx.createDelay(2.5);
          const fb = ctx.createGain();

          wetIn.connect(dry);
          dry.connect(wetOut);

          wetIn.connect(delay);
          delay.connect(fb);
          fb.connect(delay);
          delay.connect(wet);
          wet.connect(wetOut);

          return {
            update: (p, currentBpm) => {
              const t = ctx.currentTime;
              const sec = delaySubdivisionToSec(
                getStr(p, 'subdivision', '1/8'),
                getNum(p, 'freeMs', 250),
                currentBpm
              );
              const mix = clamp(getNum(p, 'mix', 24) / 100, 0, 1);
              delay.delayTime.setTargetAtTime(sec, t, 0.025);
              fb.gain.setTargetAtTime(clamp(getNum(p, 'feedback', 32) / 100, 0, 0.9), t, 0.02);
              dry.gain.setTargetAtTime(1 - mix * 0.2, t, 0.01);
              wet.gain.setTargetAtTime(mix, t, 0.01);
            },
            dispose: () => {
              dry.disconnect();
              wet.disconnect();
              delay.disconnect();
              fb.disconnect();
            },
          };
        },
        params,
        enabled,
        bpm
      );

    // ---- MODULACIÓN ----
    case 'chorus':
      return makeWire(
        ctx,
        id,
        type,
        (wetIn, wetOut) => {
          const dry = ctx.createGain();
          const wet = ctx.createGain();
          const dL = ctx.createDelay(0.1);
          const dR = ctx.createDelay(0.1);
          dL.delayTime.value = 0.018;
          dR.delayTime.value = 0.024;
          const lfoL = ctx.createOscillator();
          const lfoR = ctx.createOscillator();
          const gL = ctx.createGain();
          const gR = ctx.createGain();
          const merger = ctx.createChannelMerger(2);
          lfoL.connect(gL);
          lfoR.connect(gR);
          gL.connect(dL.delayTime);
          gR.connect(dR.delayTime);
          lfoL.start();
          lfoR.start();

          wetIn.connect(dry);
          dry.connect(wetOut);
          wetIn.connect(dL);
          wetIn.connect(dR);
          dL.connect(merger, 0, 0);
          dR.connect(merger, 0, 1);
          merger.connect(wet);
          wet.connect(wetOut);

          return {
            update: (p) => {
              const t = ctx.currentTime;
              const rate = getNum(p, 'rate', 1.4);
              const depth = clamp(getNum(p, 'depth', 55) / 100, 0, 1);
              const mix = clamp(getNum(p, 'mix', 40) / 100, 0, 1);
              lfoL.frequency.setTargetAtTime(rate, t, 0.02);
              lfoR.frequency.setTargetAtTime(rate * 1.13, t, 0.02);
              gL.gain.setTargetAtTime(depth * 0.006, t, 0.02);
              gR.gain.setTargetAtTime(depth * 0.0065, t, 0.02);
              dry.gain.setTargetAtTime(1 - mix * 0.45, t, 0.01);
              wet.gain.setTargetAtTime(mix * 0.85, t, 0.01);
            },
            dispose: () => {
              lfoL.stop();
              lfoR.stop();
              [lfoL, lfoR, gL, gR, dL, dR, merger, dry, wet].forEach((n) => n.disconnect());
            },
          };
        },
        params,
        enabled,
        bpm
      );

    case 'flanger':
      return makeWire(
        ctx,
        id,
        type,
        (wetIn, wetOut) => {
          const dry = ctx.createGain();
          const wet = ctx.createGain();
          const delay = ctx.createDelay(0.05);
          delay.delayTime.value = 0.004;
          const fb = ctx.createGain();
          const lfo = ctx.createOscillator();
          const lfoGain = ctx.createGain();
          lfo.connect(lfoGain);
          lfoGain.connect(delay.delayTime);
          lfo.start();

          wetIn.connect(dry);
          dry.connect(wetOut);
          wetIn.connect(delay);
          delay.connect(fb);
          fb.connect(delay);
          delay.connect(wet);
          wet.connect(wetOut);

          return {
            update: (p) => {
              const t = ctx.currentTime;
              const rate = getNum(p, 'rate', 0.45);
              const depth = clamp(getNum(p, 'depth', 65) / 100, 0, 1);
              const fbVal = clamp(getNum(p, 'feedback', 58) / 100, 0, 0.9);
              const mix = clamp(getNum(p, 'mix', 45) / 100, 0, 1);
              lfo.frequency.setTargetAtTime(rate, t, 0.02);
              lfoGain.gain.setTargetAtTime(depth * 0.0032, t, 0.02);
              fb.gain.setTargetAtTime(fbVal, t, 0.02);
              dry.gain.setTargetAtTime(1 - mix * 0.5, t, 0.01);
              wet.gain.setTargetAtTime(mix, t, 0.01);
            },
            dispose: () => {
              lfo.stop();
              [lfo, lfoGain, delay, fb, dry, wet].forEach((n) => n.disconnect());
            },
          };
        },
        params,
        enabled,
        bpm
      );

    case 'phaser':
      return makeWire(
        ctx,
        id,
        type,
        (wetIn, wetOut) => {
          const dry = ctx.createGain();
          const wet = ctx.createGain();
          const fb = ctx.createGain();
          const stages = [350, 700, 1400, 2800].map((f) => {
            const ap = ctx.createBiquadFilter();
            ap.type = 'allpass';
            ap.frequency.value = f;
            ap.Q.value = 1.2;
            return ap;
          });
          const lfo = ctx.createOscillator();
          const lfoGain = ctx.createGain();
          lfo.connect(lfoGain);
          stages.forEach((ap) => lfoGain.connect(ap.frequency));
          lfo.start();

          wetIn.connect(dry);
          dry.connect(wetOut);
          wetIn.connect(stages[0]);
          for (let i = 0; i < stages.length - 1; i++) stages[i].connect(stages[i + 1]);
          stages[stages.length - 1].connect(fb);
          fb.connect(stages[0]);
          stages[stages.length - 1].connect(wet);
          wet.connect(wetOut);

          return {
            update: (p) => {
              const t = ctx.currentTime;
              const rate = getNum(p, 'rate', 0.7);
              const depth = clamp(getNum(p, 'depth', 70) / 100, 0, 1);
              const fbVal = clamp(getNum(p, 'feedback', 45) / 100, 0, 0.85);
              const mix = clamp(getNum(p, 'mix', 50) / 100, 0, 1);
              lfo.frequency.setTargetAtTime(rate, t, 0.02);
              lfoGain.gain.setTargetAtTime(depth * 900, t, 0.02);
              fb.gain.setTargetAtTime(fbVal, t, 0.02);
              dry.gain.setTargetAtTime(1 - mix * 0.5, t, 0.01);
              wet.gain.setTargetAtTime(mix * 0.75, t, 0.01);
            },
            dispose: () => {
              lfo.stop();
              [lfo, lfoGain, fb, dry, wet, ...stages].forEach((n) => n.disconnect());
            },
          };
        },
        params,
        enabled,
        bpm
      );

    case 'tremolo':
      return makeWire(
        ctx,
        id,
        type,
        (wetIn, wetOut) => {
          const amp = ctx.createGain();
          amp.gain.value = 0.75;
          const lfo = ctx.createOscillator();
          const lfoGain = ctx.createGain();
          lfo.connect(lfoGain);
          lfoGain.connect(amp.gain);
          lfo.start();
          wetIn.connect(amp);
          amp.connect(wetOut);
          return {
            update: (p) => {
              const t = ctx.currentTime;
              const depth = clamp(getNum(p, 'depth', 62) / 100, 0, 1);
              lfo.frequency.setTargetAtTime(getNum(p, 'rate', 4.5), t, 0.02);
              amp.gain.setTargetAtTime(1 - depth * 0.5, t, 0.02);
              lfoGain.gain.setTargetAtTime(depth * 0.5, t, 0.02);
            },
            dispose: () => {
              lfo.stop();
              [lfo, lfoGain, amp].forEach((n) => n.disconnect());
            },
          };
        },
        params,
        enabled,
        bpm
      );

    case 'vibrato':
      return makeWire(
        ctx,
        id,
        type,
        (wetIn, wetOut) => {
          const dry = ctx.createGain();
          const wet = ctx.createGain();
          const delay = ctx.createDelay(0.08);
          delay.delayTime.value = 0.012;
          const lfo = ctx.createOscillator();
          const lfoGain = ctx.createGain();
          lfo.connect(lfoGain);
          lfoGain.connect(delay.delayTime);
          lfo.start();

          wetIn.connect(dry);
          dry.connect(wetOut);
          wetIn.connect(delay);
          delay.connect(wet);
          wet.connect(wetOut);

          return {
            update: (p) => {
              const t = ctx.currentTime;
              const depth = clamp(getNum(p, 'depth', 42) / 100, 0, 1);
              const mix = clamp(getNum(p, 'mix', 85) / 100, 0, 1);
              lfo.frequency.setTargetAtTime(getNum(p, 'rate', 4.2), t, 0.02);
              lfoGain.gain.setTargetAtTime(depth * 0.0042, t, 0.02);
              dry.gain.setTargetAtTime(1 - mix, t, 0.01);
              wet.gain.setTargetAtTime(mix, t, 0.01);
            },
            dispose: () => {
              lfo.stop();
              [lfo, lfoGain, delay, dry, wet].forEach((n) => n.disconnect());
            },
          };
        },
        params,
        enabled,
        bpm
      );

    case 'rotary':
      return makeWire(
        ctx,
        id,
        type,
        (wetIn, wetOut) => {
          const dry = ctx.createGain();
          const wet = ctx.createGain();
          const panner = ctx.createStereoPanner();
          const delay = ctx.createDelay(0.05);
          delay.delayTime.value = 0.006;
          const lfo = ctx.createOscillator();
          const panDepth = ctx.createGain();
          const dopplerDepth = ctx.createGain();
          lfo.connect(panDepth);
          lfo.connect(dopplerDepth);
          panDepth.connect(panner.pan);
          dopplerDepth.connect(delay.delayTime);
          lfo.start();

          wetIn.connect(dry);
          dry.connect(wetOut);
          wetIn.connect(delay);
          delay.connect(panner);
          panner.connect(wet);
          wet.connect(wetOut);

          return {
            update: (p) => {
              const t = ctx.currentTime;
              const depth = clamp(getNum(p, 'depth', 72) / 100, 0, 1);
              const mix = clamp(getNum(p, 'mix', 75) / 100, 0, 1);
              lfo.frequency.setTargetAtTime(getNum(p, 'rate', 3.2), t, 0.03);
              panDepth.gain.setTargetAtTime(depth * 0.85, t, 0.02);
              dopplerDepth.gain.setTargetAtTime(depth * 0.0018, t, 0.02);
              dry.gain.setTargetAtTime(1 - mix, t, 0.01);
              wet.gain.setTargetAtTime(mix, t, 0.01);
            },
            dispose: () => {
              lfo.stop();
              [lfo, panDepth, dopplerDepth, delay, panner, dry, wet].forEach((n) => n.disconnect());
            },
          };
        },
        params,
        enabled,
        bpm
      );

    // ---- DISTORSIÓN Y AMPS ----
    case 'overdrive':
      return makeSaturator(1);
    case 'fuzz':
      return makeSaturator(2);
    case 'bitcrusher':
      return makeSaturator(3);

    case 'guitar-amp':
    case 'bass-amp':
      return makeWire(
        ctx,
        id,
        type,
        (wetIn, wetOut) => {
          const isBass = type === 'bass-amp';
          const preDrive = new AudioWorkletNode(ctx, 'saturator-processor', {
            numberOfInputs: 1,
            numberOfOutputs: 1,
            outputChannelCount: [2],
          });
          const bass = ctx.createBiquadFilter();
          bass.type = 'lowshelf';
          bass.frequency.value = isBass ? 110 : 160;
          const mid = ctx.createBiquadFilter();
          mid.type = 'peaking';
          mid.frequency.value = isBass ? 520 : 880;
          mid.Q.value = 1.0;
          const treble = ctx.createBiquadFilter();
          treble.type = 'highshelf';
          treble.frequency.value = isBass ? 2200 : 3400;
          const cab = ctx.createConvolver();
          const master = ctx.createGain();

          wetIn.connect(preDrive);
          preDrive.connect(bass);
          bass.connect(mid);
          mid.connect(treble);
          treble.connect(cab);
          cab.connect(master);
          master.connect(wetOut);

          let lastCab = '';

          return {
            update: (p) => {
              const t = ctx.currentTime;
              const ampMode = getStr(p, 'ampMode', isBass ? 'clean' : 'crunch');
              const cabModel = getStr(
                p,
                'cabinet',
                isBass ? '8x10-bass' : '4x12-modern'
              ) as CabinetModel;
              const gainNorm = clamp(getNum(p, 'gain', isBass ? 38 : 55) / 100, 0, 1);

              const satMode = isBass ? 0 : ampMode === 'clean' ? 0 : ampMode === 'crunch' ? 1 : 2;
              const scaledDrive = isBass
                ? gainNorm * 0.6
                : ampMode === 'clean'
                  ? gainNorm * 0.25
                  : ampMode === 'crunch'
                    ? 0.25 + gainNorm * 0.6
                    : 0.55 + gainNorm * 0.45;

              setKParam(preDrive, 'mode', satMode, t);
              setKParam(preDrive, 'drive', clamp(scaledDrive, 0, 1), t);
              setKParam(preDrive, 'tone', ampMode === 'metal' ? 0.72 : 0.62, t);
              setKParam(preDrive, 'mix', ampMode === 'clean' ? 0.55 : 1, t);

              bass.gain.setTargetAtTime(getNum(p, 'bass', isBass ? 3.5 : 2), t, 0.015);
              mid.gain.setTargetAtTime(getNum(p, 'mid', 0), t, 0.015);
              treble.gain.setTargetAtTime(getNum(p, 'treble', isBass ? 0 : 2), t, 0.015);
              master.gain.setTargetAtTime(dbToGain(getNum(p, 'master', 0)), t, 0.015);

              if (cabModel !== lastCab) {
                lastCab = cabModel;
                cab.buffer = getCabinetIR(ctx, cabModel);
              }
            },
            dispose: () => {
              [preDrive, bass, mid, treble, cab, master].forEach((n) => n.disconnect());
            },
          };
        },
        params,
        enabled,
        bpm
      );

    // ---- TONO Y ESPACIALIDAD ----
    case 'vocal-fresh-v3':
      return createVocalFreshV3Node(ctx, id, params, enabled, bpm, onGrTelemetry);

    case 'exciter':
      return makeSaturator(4);

    case 'dimension-b':
      return makeWire(
        ctx,
        id,
        type,
        (wetIn, wetOut) => {
          const dry = ctx.createGain();
          const wet = ctx.createGain();
          const dL = ctx.createDelay(0.05);
          const dR = ctx.createDelay(0.05);
          dL.delayTime.value = 0.011;
          dR.delayTime.value = 0.019;
          const lfoL = ctx.createOscillator();
          const lfoR = ctx.createOscillator();
          lfoL.frequency.value = 0.55;
          lfoR.frequency.value = 0.67;
          const gL = ctx.createGain();
          const gR = ctx.createGain();
          const invR = ctx.createGain();
          invR.gain.value = -1;
          const merger = ctx.createChannelMerger(2);

          lfoL.connect(gL);
          lfoR.connect(gR);
          gL.connect(dL.delayTime);
          gR.connect(dR.delayTime);
          lfoL.start();
          lfoR.start();

          wetIn.connect(dry);
          dry.connect(wetOut);
          wetIn.connect(dL);
          wetIn.connect(dR);
          dL.connect(merger, 0, 0);
          dR.connect(invR);
          invR.connect(merger, 0, 1);
          merger.connect(wet);
          wet.connect(wetOut);

          return {
            update: (p) => {
              const t = ctx.currentTime;
              const width = clamp(getNum(p, 'width', 65) / 100, 0, 1);
              const mix = clamp(getNum(p, 'mix', 55) / 100, 0, 1);
              gL.gain.setTargetAtTime(width * 0.0022, t, 0.02);
              gR.gain.setTargetAtTime(width * 0.0025, t, 0.02);
              dry.gain.setTargetAtTime(1 - mix * 0.25, t, 0.01);
              wet.gain.setTargetAtTime(mix * 0.62 * (0.4 + width * 0.6), t, 0.01);
            },
            dispose: () => {
              lfoL.stop();
              lfoR.stop();
              [lfoL, lfoR, gL, gR, dL, dR, invR, merger, dry, wet].forEach((n) => n.disconnect());
            },
          };
        },
        params,
        enabled,
        bpm
      );

    case 'pitch-shifter':
      return makeWire(
        ctx,
        id,
        type,
        (wetIn, wetOut) => {
          const ps = new AudioWorkletNode(ctx, 'pitch-shifter-processor', {
            numberOfInputs: 1,
            numberOfOutputs: 1,
            outputChannelCount: [2],
          });
          wetIn.connect(ps);
          ps.connect(wetOut);
          return {
            update: (p) => {
              const t = ctx.currentTime;
              setKParam(ps, 'semitones', getNum(p, 'semitones', 0), t);
              setKParam(ps, 'cents', getNum(p, 'cents', 0), t);
              setKParam(ps, 'mix', clamp(getNum(p, 'mix', 100) / 100, 0, 1), t);
            },
            dispose: () => ps.disconnect(),
          };
        },
        params,
        enabled,
        bpm
      );

    case 'sub-bass-enhancer':
      return makeWire(
        ctx,
        id,
        type,
        (wetIn, wetOut) => {
          const lp = ctx.createBiquadFilter();
          lp.type = 'lowpass';
          const shelf = ctx.createBiquadFilter();
          shelf.type = 'lowshelf';
          const sat = new AudioWorkletNode(ctx, 'saturator-processor', {
            numberOfInputs: 1,
            numberOfOutputs: 1,
            outputChannelCount: [2],
          });
          setKParam(sat, 'mode', 0, ctx.currentTime);
          const subGain = ctx.createGain();
          const dry = ctx.createGain();

          wetIn.connect(dry);
          dry.connect(shelf);
          shelf.connect(wetOut);

          wetIn.connect(lp);
          lp.connect(sat);
          sat.connect(subGain);
          subGain.connect(wetOut);

          return {
            update: (p) => {
              const t = ctx.currentTime;
              const freq = getNum(p, 'freq', 68);
              const boost = getNum(p, 'boost', 5.5);
              const drive = clamp(getNum(p, 'drive', 28) / 100, 0, 1);
              lp.frequency.setTargetAtTime(freq * 1.4, t, 0.015);
              shelf.frequency.setTargetAtTime(freq, t, 0.015);
              shelf.gain.setTargetAtTime(boost, t, 0.015);
              setKParam(sat, 'drive', drive * 0.8, t);
              setKParam(sat, 'mix', 1, t);
              subGain.gain.setTargetAtTime(drive * 0.55 + boost * 0.03, t, 0.015);
            },
            dispose: () => {
              [lp, shelf, sat, subGain, dry].forEach((n) => n.disconnect());
            },
          };
        },
        params,
        enabled,
        bpm
      );

    case 'ott-multiband':
      return makeWire(
        ctx,
        id,
        type,
        (wetIn, wetOut) => {
          // 3-band Linkwitz-like crossover at 220 Hz and 3200 Hz
          const dry = ctx.createGain();
          const wet = ctx.createGain();

          const lowLp = ctx.createBiquadFilter();
          lowLp.type = 'lowpass';
          lowLp.frequency.value = 220;
          lowLp.Q.value = 0.707;

          const lowComp = ctx.createDynamicsCompressor();
          lowComp.threshold.value = -26;
          lowComp.knee.value = 12;
          lowComp.ratio.value = 6;
          lowComp.attack.value = 0.012;
          lowComp.release.value = 0.14;
          const lowGain = ctx.createGain();

          const midHp = ctx.createBiquadFilter();
          midHp.type = 'highpass';
          midHp.frequency.value = 220;
          midHp.Q.value = 0.707;
          const midLp = ctx.createBiquadFilter();
          midLp.type = 'lowpass';
          midLp.frequency.value = 3200;
          midLp.Q.value = 0.707;

          const midComp = ctx.createDynamicsCompressor();
          midComp.threshold.value = -28;
          midComp.knee.value = 10;
          midComp.ratio.value = 7;
          midComp.attack.value = 0.006;
          midComp.release.value = 0.11;
          const midGain = ctx.createGain();

          const highHp = ctx.createBiquadFilter();
          highHp.type = 'highpass';
          highHp.frequency.value = 3200;
          highHp.Q.value = 0.707;

          const highComp = ctx.createDynamicsCompressor();
          highComp.threshold.value = -30;
          highComp.knee.value = 8;
          highComp.ratio.value = 8;
          highComp.attack.value = 0.003;
          highComp.release.value = 0.085;
          const highGain = ctx.createGain();

          const outTrim = ctx.createGain();

          wetIn.connect(dry);
          dry.connect(outTrim);

          wetIn.connect(lowLp);
          lowLp.connect(lowComp);
          lowComp.connect(lowGain);
          lowGain.connect(wet);

          wetIn.connect(midHp);
          midHp.connect(midLp);
          midLp.connect(midComp);
          midComp.connect(midGain);
          midGain.connect(wet);

          wetIn.connect(highHp);
          highHp.connect(highComp);
          highComp.connect(highGain);
          highGain.connect(wet);

          wet.connect(outTrim);
          outTrim.connect(wetOut);

          return {
            update: (p) => {
              const t = ctx.currentTime;
              const depth = clamp(getNum(p, 'depth', 52) / 100, 0, 1);
              const lDb = getNum(p, 'lowGain', 2);
              const mDb = getNum(p, 'midGain', 1.5);
              const hDb = getNum(p, 'highGain', 3);
              const oDb = getNum(p, 'output', 0);

              dry.gain.setTargetAtTime(1 - depth, t, 0.015);
              wet.gain.setTargetAtTime(depth * 1.45, t, 0.015);
              lowGain.gain.setTargetAtTime(dbToGain(lDb + 4.0 * depth), t, 0.015);
              midGain.gain.setTargetAtTime(dbToGain(mDb + 4.5 * depth), t, 0.015);
              highGain.gain.setTargetAtTime(dbToGain(hDb + 5.5 * depth), t, 0.015);
              outTrim.gain.setTargetAtTime(dbToGain(oDb), t, 0.015);
            },
            dispose: () => {
              [
                dry, wet, lowLp, lowComp, lowGain,
                midHp, midLp, midComp, midGain,
                highHp, highComp, highGain, outTrim,
              ].forEach((n) => n.disconnect());
            },
          };
        },
        params,
        enabled,
        bpm
      );

    case 'transient-shaper':
      return makeWire(
        ctx,
        id,
        type,
        (wetIn, wetOut) => {
          const ts = new AudioWorkletNode(ctx, 'transient-shaper-processor', {
            numberOfInputs: 1,
            numberOfOutputs: 1,
            outputChannelCount: [2],
          });
          wetIn.connect(ts);
          ts.connect(wetOut);
          return {
            update: (p) => {
              const t = ctx.currentTime;
              setKParam(ts, 'attack', clamp(getNum(p, 'attack', 32) / 100, -1, 1), t);
              setKParam(ts, 'sustain', clamp(getNum(p, 'sustain', 0) / 100, -1, 1), t);
              setKParam(ts, 'gain', clamp(getNum(p, 'gain', 0), -12, 12), t);
            },
            dispose: () => ts.disconnect(),
          };
        },
        params,
        enabled,
        bpm
      );

    case 'telephone-fx':
      return makeWire(
        ctx,
        id,
        type,
        (wetIn, wetOut) => {
          const dry = ctx.createGain();
          const wet = ctx.createGain();
          const hp1 = ctx.createBiquadFilter();
          hp1.type = 'highpass';
          hp1.Q.value = 0.85;
          const hp2 = ctx.createBiquadFilter();
          hp2.type = 'highpass';
          hp2.Q.value = 0.7;
          const lp1 = ctx.createBiquadFilter();
          lp1.type = 'lowpass';
          lp1.Q.value = 1.0;
          const lp2 = ctx.createBiquadFilter();
          lp2.type = 'lowpass';
          lp2.Q.value = 0.7;
          const sat = new AudioWorkletNode(ctx, 'saturator-processor', {
            numberOfInputs: 1,
            numberOfOutputs: 1,
            outputChannelCount: [2],
          });
          setKParam(sat, 'mode', 1, ctx.currentTime);
          setKParam(sat, 'tone', 0.52, ctx.currentTime);
          setKParam(sat, 'mix', 0.9, ctx.currentTime);
          const comp = ctx.createDynamicsCompressor();
          comp.threshold.value = -24;
          comp.ratio.value = 8;
          comp.attack.value = 0.004;
          comp.release.value = 0.09;
          const makeup = ctx.createGain();
          makeup.gain.value = 1.8;

          wetIn.connect(dry);
          dry.connect(wetOut);

          wetIn.connect(hp1);
          hp1.connect(hp2);
          hp2.connect(lp1);
          lp1.connect(lp2);
          lp2.connect(sat);
          sat.connect(comp);
          comp.connect(makeup);
          makeup.connect(wet);
          wet.connect(wetOut);

          return {
            update: (p) => {
              const t = ctx.currentTime;
              const lowCut = clamp(getNum(p, 'lowCut', 520), 250, 1400);
              const highCut = clamp(getNum(p, 'highCut', 3100), 1200, 6000);
              const grit = clamp(getNum(p, 'grit', 38) / 100, 0, 1);
              const mix = clamp(getNum(p, 'mix', 100) / 100, 0, 1);
              hp1.frequency.setTargetAtTime(lowCut, t, 0.015);
              hp2.frequency.setTargetAtTime(lowCut, t, 0.015);
              lp1.frequency.setTargetAtTime(highCut, t, 0.015);
              lp2.frequency.setTargetAtTime(highCut, t, 0.015);
              setKParam(sat, 'drive', 0.1 + grit * 0.72, t);
              dry.gain.setTargetAtTime(1 - mix, t, 0.015);
              wet.gain.setTargetAtTime(mix, t, 0.015);
            },
            dispose: () => {
              [dry, wet, hp1, hp2, lp1, lp2, sat, comp, makeup].forEach((n) => n.disconnect());
            },
          };
        },
        params,
        enabled,
        bpm
      );

    case 'shimmer-reverb':
      return makeWire(
        ctx,
        id,
        type,
        (wetIn, wetOut) => {
          const dry = ctx.createGain();
          const wet = ctx.createGain();
          const convolver = ctx.createConvolver();
          const shimmerPs = new AudioWorkletNode(ctx, 'pitch-shifter-processor', {
            numberOfInputs: 1,
            numberOfOutputs: 1,
            outputChannelCount: [2],
          });
          setKParam(shimmerPs, 'semitones', 12, ctx.currentTime);
          setKParam(shimmerPs, 'cents', 5, ctx.currentTime);
          setKParam(shimmerPs, 'mix', 1, ctx.currentTime);

          const shimmerSend = ctx.createGain();
          const shimmerLp = ctx.createBiquadFilter();
          shimmerLp.type = 'lowpass';
          shimmerLp.frequency.value = 7200;
          const shimmerHp = ctx.createBiquadFilter();
          shimmerHp.type = 'highpass';
          shimmerHp.frequency.value = 420;
          const shimmerGain = ctx.createGain();

          const tone = ctx.createBiquadFilter();
          tone.type = 'lowpass';

          wetIn.connect(dry);
          dry.connect(wetOut);

          // Direct reverb path
          wetIn.connect(convolver);
          // Parallel +12st shimmer path fed into reverb for lush angel tail
          wetIn.connect(shimmerSend);
          shimmerSend.connect(shimmerPs);
          shimmerPs.connect(shimmerHp);
          shimmerHp.connect(shimmerLp);
          shimmerLp.connect(shimmerGain);
          shimmerGain.connect(convolver);

          convolver.connect(tone);
          tone.connect(wet);
          wet.connect(wetOut);

          let lastKey = '';

          return {
            update: (p) => {
              const t = ctx.currentTime;
              const mix = clamp(getNum(p, 'mix', 38) / 100, 0, 1);
              const decay = clamp(getNum(p, 'decay', 3.4), 0.8, 6.0);
              const shimmer = clamp(getNum(p, 'shimmer', 58) / 100, 0, 1);
              const brightness = clamp(getNum(p, 'tone', 64) / 100, 0, 1);

              dry.gain.setTargetAtTime(Math.cos(mix * Math.PI * 0.5), t, 0.015);
              wet.gain.setTargetAtTime(Math.sin(mix * Math.PI * 0.5) * 1.2, t, 0.015);
              shimmerSend.gain.setTargetAtTime(shimmer * 0.68, t, 0.02);
              shimmerGain.gain.setTargetAtTime(0.45 + shimmer * 0.4, t, 0.02);
              tone.frequency.setTargetAtTime(1600 + brightness * 14000, t, 0.02);

              const qDecay = Math.round(decay * 10) / 10;
              const qDamp = Math.round((1 - brightness) * 10) / 10;
              const irKey = `${qDecay}:${qDamp}`;
              if (irKey !== lastKey) {
                lastKey = irKey;
                convolver.buffer = getReverbIR(ctx, 'space', qDecay, qDamp);
              }
            },
            dispose: () => {
              [dry, wet, convolver, shimmerPs, shimmerSend, shimmerLp, shimmerHp, shimmerGain, tone].forEach((n) =>
                n.disconnect()
              );
            },
          };
        },
        params,
        enabled,
        bpm
      );

    case 'vinyl-lofi':
      return makeWire(
        ctx,
        id,
        type,
        (wetIn, wetOut) => {
          const delay = ctx.createDelay(0.08);
          delay.delayTime.value = 0.01;
          const wowLfo = ctx.createOscillator();
          wowLfo.type = 'sine';
          wowLfo.frequency.value = 0.72;
          const wowGain = ctx.createGain();
          wowLfo.connect(wowGain);
          wowGain.connect(delay.delayTime);
          wowLfo.start();

          const lp = ctx.createBiquadFilter();
          lp.type = 'lowpass';
          const sat = new AudioWorkletNode(ctx, 'saturator-processor', {
            numberOfInputs: 1,
            numberOfOutputs: 1,
            outputChannelCount: [2],
          });
          setKParam(sat, 'mode', 0, ctx.currentTime);
          setKParam(sat, 'tone', 0.46, ctx.currentTime);
          setKParam(sat, 'mix', 0.55, ctx.currentTime);

          // Procedural stereo vinyl crackle & hiss loop (works in both real-time & OfflineAudioContext)
          const crackleLen = Math.floor(ctx.sampleRate * 3.0);
          const crackleBuf = ctx.createBuffer(2, crackleLen, ctx.sampleRate);
          let seed = 421987;
          const rand = () => {
            seed = (seed * 1664525 + 1013904223) >>> 0;
            return (seed / 0xffffffff) * 2 - 1;
          };
          for (let ch = 0; ch < 2; ch++) {
            const d = crackleBuf.getChannelData(ch);
            let hissLp = 0;
            for (let i = 0; i < crackleLen; i++) {
              const r = rand();
              hissLp = hissLp * 0.85 + r * 0.15;
              let s = hissLp * 0.025;
              if (Math.abs(r) > 0.9965) {
                s += r * (0.28 + Math.abs(rand()) * 0.52);
              }
              d[i] = s;
            }
          }
          const crackleSrc = ctx.createBufferSource();
          crackleSrc.buffer = crackleBuf;
          crackleSrc.loop = true;
          const crackleGain = ctx.createGain();
          crackleSrc.connect(crackleGain);
          crackleGain.connect(wetOut);
          crackleSrc.start(ctx.currentTime);

          wetIn.connect(delay);
          delay.connect(lp);
          lp.connect(sat);
          sat.connect(wetOut);

          return {
            update: (p) => {
              const t = ctx.currentTime;
              const age = clamp(getNum(p, 'age', 50) / 100, 0, 1);
              const wow = clamp(getNum(p, 'wow', 35) / 100, 0, 1);
              const crackle = clamp(getNum(p, 'crackle', 28) / 100, 0, 1);
              const drive = clamp(getNum(p, 'drive', 22) / 100, 0, 1);
              lp.frequency.setTargetAtTime(16000 - age * 12400, t, 0.02);
              wowGain.gain.setTargetAtTime(wow * 0.0038, t, 0.02);
              setKParam(sat, 'drive', 0.08 + drive * 0.65, t);
              crackleGain.gain.setTargetAtTime(crackle * 0.18, t, 0.02);
            },
            dispose: () => {
              try {
                wowLfo.stop();
                crackleSrc.stop();
              } catch {
                // ignore
              }
              [wowLfo, wowGain, delay, lp, sat, crackleSrc, crackleGain].forEach((n) => n.disconnect());
            },
          };
        },
        params,
        enabled,
        bpm
      );

    case 'auto-pan':
      return makeWire(
        ctx,
        id,
        type,
        (wetIn, wetOut) => {
          const panner = ctx.createStereoPanner();
          const lfo = ctx.createOscillator();
          const lfoGain = ctx.createGain();
          lfo.connect(lfoGain);
          lfoGain.connect(panner.pan);
          lfo.start();
          wetIn.connect(panner);
          panner.connect(wetOut);

          return {
            update: (p, currentBpm) => {
              const t = ctx.currentTime;
              const sub = getStr(p, 'subdivision', '1/4');
              const freeMs = getNum(p, 'freeMs', 500);
              const sec = Math.max(0.05, delaySubdivisionToSec(sub, freeMs, currentBpm));
              const rateHz = clamp(1 / sec, 0.15, 16);
              const depth = clamp(getNum(p, 'depth', 75) / 100, 0, 1);
              const shape = getStr(p, 'shape', 'sine');
              lfo.type = shape === 'triangle' ? 'triangle' : shape === 'square' ? 'square' : 'sine';
              lfo.frequency.setTargetAtTime(rateHz, t, 0.02);
              lfoGain.gain.setTargetAtTime(depth, t, 0.02);
            },
            dispose: () => {
              lfo.stop();
              [lfo, lfoGain, panner].forEach((n) => n.disconnect());
            },
          };
        },
        params,
        enabled,
        bpm
      );

    case 'tape-warmth':
      return makeWire(
        ctx,
        id,
        type,
        (wetIn, wetOut) => {
          const bump = ctx.createBiquadFilter();
          bump.type = 'lowshelf';
          bump.frequency.value = 120;
          const sat = new AudioWorkletNode(ctx, 'saturator-processor', {
            numberOfInputs: 1,
            numberOfOutputs: 1,
            outputChannelCount: [2],
          });
          setKParam(sat, 'mode', 0, ctx.currentTime);
          setKParam(sat, 'tone', 0.62, ctx.currentTime);
          const hfRoll = ctx.createBiquadFilter();
          hfRoll.type = 'lowpass';
          const outTrim = ctx.createGain();

          wetIn.connect(bump);
          bump.connect(sat);
          sat.connect(hfRoll);
          hfRoll.connect(outTrim);
          outTrim.connect(wetOut);

          return {
            update: (p) => {
              const t = ctx.currentTime;
              const drive = clamp(getNum(p, 'drive', 38) / 100, 0, 1);
              const warmth = clamp(getNum(p, 'warmth', 48) / 100, 0, 1);
              const mix = clamp(getNum(p, 'mix', 85) / 100, 0, 1);
              const outputDb = clamp(getNum(p, 'output', 0), -12, 12);
              bump.gain.setTargetAtTime(warmth * 3.8, t, 0.02);
              setKParam(sat, 'drive', drive * 0.85, t);
              setKParam(sat, 'mix', mix, t);
              hfRoll.frequency.setTargetAtTime(19500 - warmth * 9200, t, 0.02);
              outTrim.gain.setTargetAtTime(dbToGain(outputDb), t, 0.02);
            },
            dispose: () => {
              [bump, sat, hfRoll, outTrim].forEach((n) => n.disconnect());
            },
          };
        },
        params,
        enabled,
        bpm
      );

    case 'vocal-doubler':
      return makeWire(
        ctx,
        id,
        type,
        (wetIn, wetOut) => {
          const dry = ctx.createGain();
          const wet = ctx.createGain();
          const hp = ctx.createBiquadFilter();
          hp.type = 'highpass';
          hp.frequency.value = 220;

          const dL = ctx.createDelay(0.08);
          const dR = ctx.createDelay(0.08);
          dL.delayTime.value = 0.013;
          dR.delayTime.value = 0.023;

          const lfoL = ctx.createOscillator();
          const lfoR = ctx.createOscillator();
          lfoL.frequency.value = 0.78;
          lfoR.frequency.value = 0.96;
          const mL = ctx.createGain();
          const mR = ctx.createGain();
          lfoL.connect(mL);
          lfoR.connect(mR);
          mL.connect(dL.delayTime);
          mR.connect(dR.delayTime);
          lfoL.start();
          lfoR.start();

          const invR = ctx.createGain();
          invR.gain.value = -0.95;
          const merger = ctx.createChannelMerger(2);

          wetIn.connect(dry);
          dry.connect(wetOut);

          wetIn.connect(hp);
          hp.connect(dL);
          hp.connect(dR);
          dL.connect(merger, 0, 0);
          dR.connect(invR);
          invR.connect(merger, 0, 1);
          merger.connect(wet);
          wet.connect(wetOut);

          return {
            update: (p) => {
              const t = ctx.currentTime;
              const width = clamp(getNum(p, 'width', 68) / 100, 0, 1);
              const detune = clamp(getNum(p, 'detune', 32) / 100, 0, 1);
              const mix = clamp(getNum(p, 'mix', 42) / 100, 0, 1);
              dL.delayTime.setTargetAtTime(0.008 + width * 0.011, t, 0.02);
              dR.delayTime.setTargetAtTime(0.014 + width * 0.015, t, 0.02);
              mL.gain.setTargetAtTime(detune * 0.0024, t, 0.02);
              mR.gain.setTargetAtTime(detune * 0.0028, t, 0.02);
              dry.gain.setTargetAtTime(1 - mix * 0.18, t, 0.015);
              wet.gain.setTargetAtTime(mix * (0.45 + width * 0.48), t, 0.015);
            },
            dispose: () => {
              lfoL.stop();
              lfoR.stop();
              [dry, wet, hp, dL, dR, lfoL, lfoR, mL, mR, invR, merger].forEach((n) => n.disconnect());
            },
          };
        },
        params,
        enabled,
        bpm
      );
  }
}
