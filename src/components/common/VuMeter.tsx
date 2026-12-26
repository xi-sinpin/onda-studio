import React, { useEffect, useRef } from 'react';
import { audioEngine } from '../../audio/AudioEngine';

interface VuMeterProps {
  trackId?: string; // undefined = master bus
  width?: number;
  height?: number;
  orientation?: 'vertical' | 'horizontal';
}

export const VuMeter: React.FC<VuMeterProps> = ({
  trackId,
  width = 10,
  height = 48,
  orientation = 'vertical',
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let peakL = 0;
    let peakR = 0;
    let holdL = 0;
    let holdR = 0;

    const render = () => {
      const levels = trackId ? audioEngine.getTrackLevels(trackId) : audioEngine.getMasterLevels();
      // Fast rise, smooth decay
      peakL = levels.l > peakL ? levels.l : peakL * 0.86;
      peakR = levels.r > peakR ? levels.r : peakR * 0.86;
      holdL = levels.l >= holdL ? levels.l : Math.max(0, holdL - 0.012);
      holdR = levels.r >= holdR ? levels.r : Math.max(0, holdR - 0.012);

      // Slight visual boost so low dB activity is readable
      const mapLvl = (v: number) => Math.min(1, Math.pow(v, 0.55));
      const vL = mapLvl(peakL);
      const vR = mapLvl(peakR);
      const hL = mapLvl(holdL);
      const hR = mapLvl(holdR);

      ctx.clearRect(0, 0, width, height);
      ctx.fillStyle = '#0d0d11';
      ctx.fillRect(0, 0, width, height);

      if (orientation === 'vertical') {
        const barW = Math.max(2, Math.floor((width - 3) / 2));
        const grad = ctx.createLinearGradient(0, height, 0, 0);
        grad.addColorStop(0, '#10B981');
        grad.addColorStop(0.62, '#84CC16');
        grad.addColorStop(0.8, '#F59E0B');
        grad.addColorStop(1, '#F12C18');

        const drawBar = (x: number, val: number, hold: number) => {
          const barH = Math.round(val * height);
          ctx.fillStyle = grad;
          ctx.fillRect(x, height - barH, barW, barH);
          if (hold > 0.03) {
            const hy = Math.max(0, height - Math.round(hold * height));
            ctx.fillStyle = hold > 0.92 ? '#FF3E29' : '#FFFFFF';
            ctx.fillRect(x, hy, barW, 1.5);
          }
        };

        drawBar(1, vL, hL);
        drawBar(barW + 2, vR, hR);

        // Subtle LED segment dividers
        ctx.fillStyle = 'rgba(13,13,17,0.65)';
        for (let y = 3; y < height; y += 4) {
          ctx.fillRect(0, y, width, 1);
        }
      } else {
        const barH = Math.max(2, Math.floor((height - 3) / 2));
        const grad = ctx.createLinearGradient(0, 0, width, 0);
        grad.addColorStop(0, '#10B981');
        grad.addColorStop(0.62, '#84CC16');
        grad.addColorStop(0.82, '#F59E0B');
        grad.addColorStop(1, '#F12C18');

        const drawBarH = (y: number, val: number, hold: number) => {
          const barW = Math.round(val * width);
          ctx.fillStyle = grad;
          ctx.fillRect(0, y, barW, barH);
          if (hold > 0.03) {
            const hx = Math.min(width - 2, Math.round(hold * width));
            ctx.fillStyle = hold > 0.92 ? '#FF3E29' : '#FFFFFF';
            ctx.fillRect(hx, y, 1.5, barH);
          }
        };

        drawBarH(1, vL, hL);
        drawBarH(barH + 2, vR, hR);

        ctx.fillStyle = 'rgba(13,13,17,0.6)';
        for (let x = 4; x < width; x += 5) {
          ctx.fillRect(x, 0, 1, height);
        }
      }

      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [trackId, width, height, orientation]);

  return (
    <canvas
      ref={canvasRef}
      width={width}
      height={height}
      className="rounded-[3px] border border-[#2a2a34] shadow-[inset_0_1px_2px_rgba(0,0,0,0.65)] shrink-0"
    />
  );
};
