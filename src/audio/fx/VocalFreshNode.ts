import type { FxParamValueMap, VocalFreshStyle } from '../../types/studio';
import { clamp, dbToGain, delaySubdivisionToSec } from '../../utils/music';
import { getReverbIR } from './impulseResponses';
import type { BuiltFxNode } from './FxGraphBuilder';

function getNum(p: FxParamValueMap, key: string, fallback: number): number {
  const v = p[key];
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback;
}

function getStr(p: FxParamValueMap, key: string, fallback: string): string {
  const v = p[key];
  return typeof v === 'string' ? v : fallback;
}

function getBool(p: FxParamValueMap, key: string, fallback: boolean): boolean {
  const v = p[key];
  return typeof v === 'boolean' ? v : fallback;
}

function setKParam(node: AudioWorkletNode, name: string, value: number, t: number): void {
  const param = node.parameters.get(name);
  if (param) param.setValueAtTime(value, t);
}

const STYLE_SPACE_PROFILES: Record<
  VocalFreshStyle,
  { revDecay: number; revDamp: number; preDelay: number; delaySub: string; presenceCenter: number }
> = {
  'trap-urbano': { revDecay: 1.5, revDamp: 0.34, preDelay: 0.028, delaySub: '1/8D', presenceCenter: 3400 },
  'reggaeton-rkt': { revDecay: 1.15, revDamp: 0.32, preDelay: 0.022, delaySub: '1/8', presenceCenter: 3800 },
  'pop-brillante': { revDecay: 1.75, revDamp: 0.24, preDelay: 0.032, delaySub: '1/8', presenceCenter: 3600 },
  'rap-seco': { revDecay: 0.72, revDamp: 0.45, preDelay: 0.016, delaySub: '1/16', presenceCenter: 3000 },
  'rnb-suave': { revDecay: 2.15, revDamp: 0.4, preDelay: 0.034, delaySub: '1/4', presenceCenter: 2800 },
  'calida-acustica': { revDecay: 1.35, revDamp: 0.46, preDelay: 0.024, delaySub: '1/8', presenceCenter: 2650 },
  'podcast-radio': { revDecay: 0.48, revDamp: 0.55, preDelay: 0.012, delaySub: '1/16', presenceCenter: 3100 },
};

/**
 * Vocal Fresh V3 Pro — Cadena DSP todo-en-uno real (AudioContext & OfflineAudioContext):
 * 1. Noise Gate (dynamics-processor mode 0)
 * 2. Limpieza de graves (High-Pass + Mud peaking cut 200-300 Hz)
 * 3. De-Esser dinámico 5-8.5 kHz (dynamics-processor mode 4)
 * 4. Compresor / Nivelador vocal (dynamics-processor mode 1, telemetría GR)
 * 5. Calidez Valvular / Tube Warmth (190 Hz low-shelf + saturator-processor mode 0)
 * 6. Presencia (peaking) + Aire cristalino (11.5 kHz highshelf) + Exciter armónico (saturator mode 4)
 * 7. Ancho Estéreo Vocal > 320 Hz (graves en mono centrado + micro-doubler L/R)
 * 8. Space paralelo con Pre-Delay 28 ms (Convolver Ambience + Delay sincronizado al BPM)
 * 9. Limitador Brickwall -1.0 dBTP (dynamics-processor mode 3)
 * 10. Macro Freshness/Mix (0-100%) + Bypass A/B con compensación de volumen
 */
export function createVocalFreshV3Node(
  ctx: BaseAudioContext,
  id: string,
  initialParams: FxParamValueMap,
  initialEnabled: boolean,
  bpm: number,
  onGrTelemetry?: (grDb: number) => void
): BuiltFxNode {
  const input = ctx.createGain();
  const output = ctx.createGain();

  const bypassDry = ctx.createGain();
  const activeBus = ctx.createGain();
  input.connect(bypassDry);
  bypassDry.connect(output);
  input.connect(activeBus);

  const dryCompGain = ctx.createGain();
  const wetMixGain = ctx.createGain();
  activeBus.connect(dryCompGain);
  dryCompGain.connect(output);

  // 1. Noise Gate
  const gate = new AudioWorkletNode(ctx, 'dynamics-processor', {
    numberOfInputs: 1,
    numberOfOutputs: 1,
    outputChannelCount: [2],
  });
  setKParam(gate, 'mode', 0, ctx.currentTime);
  setKParam(gate, 'attack', 3.5, ctx.currentTime);
  setKParam(gate, 'release', 105, ctx.currentTime);

  // 2. High-Pass + Mud peaking cut
  const hpf = ctx.createBiquadFilter();
  hpf.type = 'highpass';
  hpf.Q.value = 0.72;

  const mudEq = ctx.createBiquadFilter();
  mudEq.type = 'peaking';
  mudEq.Q.value = 1.3;

  // 3. De-Esser
  const deesser = new AudioWorkletNode(ctx, 'dynamics-processor', {
    numberOfInputs: 1,
    numberOfOutputs: 1,
    outputChannelCount: [2],
  });
  setKParam(deesser, 'mode', 4, ctx.currentTime);

  // 4. Vocal Compressor / Leveler (reports GR telemetry)
  const comp = new AudioWorkletNode(ctx, 'dynamics-processor', {
    numberOfInputs: 1,
    numberOfOutputs: 1,
    outputChannelCount: [2],
  });
  setKParam(comp, 'mode', 1, ctx.currentTime);
  setKParam(comp, 'attack', 3.5, ctx.currentTime);
  setKParam(comp, 'release', 95, ctx.currentTime);
  setKParam(comp, 'mix', 1, ctx.currentTime);
  if (onGrTelemetry) {
    comp.port.onmessage = (e) => {
      if (typeof e.data?.grDb === 'number') onGrTelemetry(e.data.grDb);
    };
  }

  // 5. Tube Warmth (190Hz shelf + gentle tube saturation)
  const warmthShelf = ctx.createBiquadFilter();
  warmthShelf.type = 'lowshelf';
  warmthShelf.frequency.value = 190;
  const warmthSat = new AudioWorkletNode(ctx, 'saturator-processor', {
    numberOfInputs: 1,
    numberOfOutputs: 1,
    outputChannelCount: [2],
  });
  setKParam(warmthSat, 'mode', 0, ctx.currentTime);
  setKParam(warmthSat, 'tone', 0.65, ctx.currentTime);

  // 6. Presence + High-Air shelf + Harmonic Exciter
  const presenceEq = ctx.createBiquadFilter();
  presenceEq.type = 'peaking';
  presenceEq.Q.value = 0.95;

  const airShelf = ctx.createBiquadFilter();
  airShelf.type = 'highshelf';
  airShelf.frequency.value = 11500;

  const exciter = new AudioWorkletNode(ctx, 'saturator-processor', {
    numberOfInputs: 1,
    numberOfOutputs: 1,
    outputChannelCount: [2],
  });
  setKParam(exciter, 'mode', 4, ctx.currentTime);
  setKParam(exciter, 'tone', 0.74, ctx.currentTime);

  // 7. High-Passed Stereo Vocal Width (>320 Hz micro-doubler, keeping low end dead-center)
  const widthHp = ctx.createBiquadFilter();
  widthHp.type = 'highpass';
  widthHp.frequency.value = 320;
  const widthDelayL = ctx.createDelay(0.05);
  const widthDelayR = ctx.createDelay(0.05);
  widthDelayL.delayTime.value = 0.011;
  widthDelayR.delayTime.value = 0.019;
  const widthLfoL = ctx.createOscillator();
  const widthLfoR = ctx.createOscillator();
  widthLfoL.frequency.value = 0.52;
  widthLfoR.frequency.value = 0.68;
  const widthModL = ctx.createGain();
  const widthModR = ctx.createGain();
  widthModL.gain.value = 0.0012;
  widthModR.gain.value = 0.0014;
  const widthInvR = ctx.createGain();
  widthInvR.gain.value = -1;
  const widthMerger = ctx.createChannelMerger(2);
  const widthGain = ctx.createGain();
  widthLfoL.connect(widthModL);
  widthLfoR.connect(widthModR);
  widthModL.connect(widthDelayL.delayTime);
  widthModR.connect(widthDelayR.delayTime);
  widthLfoL.start();
  widthLfoR.start();

  // 8. Parallel Space (28ms Pre-Delay + Ambience Reverb + BPM Delay)
  const postToneSum = ctx.createGain();
  const revSend = ctx.createGain();
  const revPreDelay = ctx.createDelay(0.12);
  revPreDelay.delayTime.value = 0.028;
  const convolver = ctx.createConvolver();
  const revHp = ctx.createBiquadFilter();
  revHp.type = 'highpass';
  revHp.frequency.value = 280;
  const revLp = ctx.createBiquadFilter();
  revLp.type = 'lowpass';
  revLp.frequency.value = 6800;

  const dlySend = ctx.createGain();
  const delay = ctx.createDelay(2.0);
  const dlyBp = ctx.createBiquadFilter();
  dlyBp.type = 'bandpass';
  dlyBp.frequency.value = 2100;
  dlyBp.Q.value = 0.9;
  const dlyFb = ctx.createGain();
  dlyFb.gain.value = 0.28;

  // 9. Brickwall Limiter (-1.0 dBTP)
  const limiter = new AudioWorkletNode(ctx, 'dynamics-processor', {
    numberOfInputs: 1,
    numberOfOutputs: 1,
    outputChannelCount: [2],
  });
  setKParam(limiter, 'mode', 3, ctx.currentTime);
  setKParam(limiter, 'ceiling', -1.0, ctx.currentTime);
  setKParam(limiter, 'release', 85, ctx.currentTime);
  setKParam(limiter, 'makeup', 0, ctx.currentTime);

  // Connect serial vocal strip
  activeBus.connect(gate);
  gate.connect(hpf);
  hpf.connect(mudEq);
  mudEq.connect(deesser);
  deesser.connect(comp);
  comp.connect(warmthShelf);
  warmthShelf.connect(warmthSat);
  warmthSat.connect(presenceEq);
  presenceEq.connect(airShelf);
  airShelf.connect(exciter);

  // Dry vocal body into postToneSum
  exciter.connect(postToneSum);

  // High-passed stereo micro-doubler send
  exciter.connect(widthHp);
  widthHp.connect(widthDelayL);
  widthHp.connect(widthDelayR);
  widthDelayL.connect(widthMerger, 0, 0);
  widthDelayR.connect(widthInvR);
  widthInvR.connect(widthMerger, 0, 1);
  widthMerger.connect(widthGain);
  widthGain.connect(postToneSum);

  // Reverb parallel send with pre-delay
  exciter.connect(revSend);
  revSend.connect(revPreDelay);
  revPreDelay.connect(convolver);
  convolver.connect(revHp);
  revHp.connect(revLp);
  revLp.connect(postToneSum);

  // BPM Delay parallel send
  exciter.connect(dlySend);
  dlySend.connect(delay);
  delay.connect(dlyBp);
  dlyBp.connect(dlyFb);
  dlyFb.connect(delay);
  dlyBp.connect(postToneSum);

  postToneSum.connect(limiter);
  limiter.connect(wetMixGain);
  wetMixGain.connect(output);

  let lastRevKey = '';
  let enabled = initialEnabled;
  let currentParams: FxParamValueMap = { ...initialParams };
  let currentBpm = bpm;

  const applyMixRouting = () => {
    const t = ctx.currentTime;
    const freshness = clamp(getNum(currentParams, 'freshness', 85) / 100, 0, 1);
    const abBypass = getBool(currentParams, 'abBypass', false);
    const abCompDb = clamp(getNum(currentParams, 'abCompGainDb', 3.5), -6, 14);
    const punchScale = clamp(getNum(currentParams, 'punch', 55) / 55, 0, 1.5);
    const compGain = dbToGain(abCompDb * freshness * Math.min(1.15, 0.35 + 0.65 * punchScale));

    if (!enabled) {
      bypassDry.gain.setTargetAtTime(1, t, 0.008);
      dryCompGain.gain.setTargetAtTime(0, t, 0.008);
      wetMixGain.gain.setTargetAtTime(0, t, 0.008);
      return;
    }

    bypassDry.gain.setTargetAtTime(0, t, 0.008);
    if (abBypass) {
      dryCompGain.gain.setTargetAtTime(compGain, t, 0.01);
      wetMixGain.gain.setTargetAtTime(0, t, 0.01);
    } else {
      const dryAmt = Math.cos(freshness * Math.PI * 0.5) * compGain;
      const wetAmt = Math.sin(freshness * Math.PI * 0.5);
      dryCompGain.gain.setTargetAtTime(dryAmt, t, 0.01);
      wetMixGain.gain.setTargetAtTime(wetAmt, t, 0.01);
    }
  };

  const update = (params: FxParamValueMap, nextBpm: number) => {
    currentParams = { ...currentParams, ...params };
    currentBpm = nextBpm;
    const t = ctx.currentTime;

    const clean = clamp(getNum(currentParams, 'clean', 55) / 100, 0, 1);
    const punch = clamp(getNum(currentParams, 'punch', 55) / 100, 0, 1);
    const presence = clamp(getNum(currentParams, 'presence', 58) / 100, 0, 1);
    const space = clamp(getNum(currentParams, 'space', 28) / 100, 0, 1);
    const warmth = clamp(getNum(currentParams, 'warmth', 32) / 100, 0, 1);
    const width = clamp(getNum(currentParams, 'width', 24) / 100, 0, 1);
    const styleId = getStr(currentParams, 'style', 'trap-urbano') as VocalFreshStyle;
    const styleProf = STYLE_SPACE_PROFILES[styleId] || STYLE_SPACE_PROFILES['trap-urbano'];

    // 1. Noise Gate
    const gateThresh = getNum(currentParams, 'gateThreshold', -42);
    const gateFloor = clean <= 0.02 ? 0 : -Math.round(8 + clean * 46);
    setKParam(gate, 'threshold', gateThresh + (clean - 0.5) * 4, t);
    setKParam(gate, 'floor', gateFloor, t);

    // 2. HPF + Mud Cut
    const targetHpf = clamp(getNum(currentParams, 'hpFreq', 95), 50, 180);
    const effHpf = 25 + (targetHpf - 25) * clamp(0.15 + clean * 0.95, 0, 1.15);
    const mudFreq = clamp(getNum(currentParams, 'mudFreq', 240), 150, 350);
    const targetMudCut = clamp(getNum(currentParams, 'mudCutDb', -3.0), -10, 0);
    hpf.frequency.setTargetAtTime(clamp(effHpf, 24, 175), t, 0.015);
    mudEq.frequency.setTargetAtTime(mudFreq, t, 0.015);
    mudEq.gain.setTargetAtTime(targetMudCut * clean * 1.35, t, 0.015);

    // 3. De-Esser
    const deessFreq = clamp(getNum(currentParams, 'deessFreq', 6500), 4500, 9000);
    const deessThresh = clamp(getNum(currentParams, 'deessThreshold', -26), -48, -6);
    const baseDeessRed = clamp(getNum(currentParams, 'deessReduction', 8), 0, 18);
    setKParam(deesser, 'freq', deessFreq, t);
    setKParam(deesser, 'threshold', deessThresh, t);
    setKParam(deesser, 'reduction', baseDeessRed * (0.45 + 0.55 * Math.max(clean, presence)), t);

    // 4. Vocal Compressor / Leveler
    const baseCompThresh = clamp(getNum(currentParams, 'compThreshold', -20), -42, -4);
    const baseCompRatio = clamp(getNum(currentParams, 'compRatio', 5), 1.5, 12);
    const baseCompMakeup = clamp(getNum(currentParams, 'compMakeup', 4), -4, 18);
    const effRatio = 1 + (baseCompRatio - 1) * clamp(punch * 1.35, 0, 1.3);
    const effThresh = baseCompThresh + (0.55 - punch) * 14;
    const effMakeup = baseCompMakeup * clamp(punch * 1.3, 0, 1.35);
    setKParam(comp, 'threshold', clamp(effThresh, -42, -2), t);
    setKParam(comp, 'ratio', clamp(effRatio, 1, 14), t);
    setKParam(comp, 'makeup', clamp(effMakeup, -6, 18), t);

    // 5. Tube Warmth (190Hz analog lift + subtle even-harmonic saturation)
    warmthShelf.gain.setTargetAtTime(warmth * 3.0, t, 0.02);
    setKParam(warmthSat, 'drive', clamp(warmth * 0.42, 0, 0.65), t);
    setKParam(warmthSat, 'mix', clamp(warmth * 0.6, 0, 0.75), t);

    // 6. Presence + High-Air + Harmonic Exciter
    const airBoost = clamp(getNum(currentParams, 'airBoostDb', 3.5), 0, 10);
    presenceEq.frequency.setTargetAtTime(styleProf.presenceCenter, t, 0.015);
    presenceEq.gain.setTargetAtTime(presence * 3.8, t, 0.015);
    airShelf.gain.setTargetAtTime(airBoost * presence * 1.45, t, 0.015);
    setKParam(exciter, 'drive', clamp(presence * 0.52, 0, 0.8), t);
    setKParam(exciter, 'mix', clamp(presence * 0.58, 0, 0.85), t);

    // 7. High-Passed Stereo Vocal Width
    widthGain.gain.setTargetAtTime(width * 0.34, t, 0.02);

    // 8. Parallel Space with Pre-Delay
    const revKey = `${styleId}:${styleProf.revDecay}`;
    if (revKey !== lastRevKey) {
      lastRevKey = revKey;
      convolver.buffer = getReverbIR(ctx, 'ambience', styleProf.revDecay, styleProf.revDamp);
    }
    revPreDelay.delayTime.setTargetAtTime(styleProf.preDelay, t, 0.02);
    const delaySec = delaySubdivisionToSec(styleProf.delaySub, 220, currentBpm);
    delay.delayTime.setTargetAtTime(delaySec, t, 0.03);
    revSend.gain.setTargetAtTime(space * 0.42, t, 0.015);
    dlySend.gain.setTargetAtTime(space * (styleId === 'podcast-radio' ? 0.05 : 0.24), t, 0.015);
    dlyFb.gain.setTargetAtTime(styleId === 'rap-seco' ? 0.14 : 0.28, t, 0.02);

    applyMixRouting();
  };

  update(initialParams, bpm);

  return {
    id,
    type: 'vocal-fresh-v3',
    input,
    output,
    updateParams: update,
    setEnabled: (en: boolean) => {
      enabled = en;
      applyMixRouting();
    },
    dispose: () => {
      comp.port.onmessage = null;
      try {
        widthLfoL.stop();
        widthLfoR.stop();
      } catch {
        // ignore
      }
      [
        input, output, bypassDry, activeBus, dryCompGain, wetMixGain,
        gate, hpf, mudEq, deesser, comp, warmthShelf, warmthSat,
        presenceEq, airShelf, exciter, widthHp, widthDelayL, widthDelayR,
        widthLfoL, widthLfoR, widthModL, widthModR, widthInvR, widthMerger,
        widthGain, postToneSum, revSend, revPreDelay, convolver, revHp,
        revLp, dlySend, delay, dlyBp, dlyFb, limiter,
      ].forEach((n) => {
        try {
          n.disconnect();
        } catch {
          // ignore
        }
      });
    },
  };
}
