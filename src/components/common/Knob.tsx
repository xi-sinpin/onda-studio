import React, { useRef, useState } from 'react';
import { clamp } from '../../utils/music';

interface KnobProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  defaultValue?: number;
  unit?: string;
  color?: string;
  size?: number;
  onChange: (val: number) => void;
  formatValue?: (val: number) => string;
}

export const Knob: React.FC<KnobProps> = ({
  label,
  value,
  min,
  max,
  step = 0.01,
  defaultValue,
  unit = '',
  color = '#F12C18',
  size = 44,
  onChange,
  formatValue,
}) => {
  const [dragging, setDragging] = useState(false);
  const startYRef = useRef(0);
  const startValRef = useRef(value);

  const norm = clamp((value - min) / Math.max(1e-6, max - min), 0, 1);
  const startAngle = -135;
  const endAngle = 135;
  const angle = startAngle + norm * (endAngle - startAngle);

  const r = size * 0.4;
  const cx = size / 2;
  const cy = size / 2;

  const polar = (deg: number) => {
    const rad = ((deg - 90) * Math.PI) / 180;
    return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
  };

  const describeArc = (a1: number, a2: number) => {
    const p1 = polar(a1);
    const p2 = polar(a2);
    const large = Math.abs(a2 - a1) > 180 ? 1 : 0;
    return `M ${p1.x} ${p1.y} A ${r} ${r} 0 ${large} 1 ${p2.x} ${p2.y}`;
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    const target = e.currentTarget;
    target.setPointerCapture(e.pointerId);
    setDragging(true);
    startYRef.current = e.clientY;
    startValRef.current = value;

    const onMove = (ev: PointerEvent) => {
      const dy = startYRef.current - ev.clientY;
      const sensitivity = ev.shiftKey ? 0.0018 : 0.0065;
      const nextRaw = startValRef.current + dy * (max - min) * sensitivity;
      const snapped = Math.round(nextRaw / step) * step;
      const rounded = Number(clamp(snapped, min, max).toFixed(4));
      onChange(rounded);
    };

    const onUp = () => {
      setDragging(false);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const handleDoubleClick = () => {
    if (defaultValue !== undefined) onChange(defaultValue);
  };

  const display = formatValue
    ? formatValue(value)
    : `${step >= 1 ? Math.round(value) : value.toFixed(step >= 0.1 ? 1 : 2)}${unit ? ` ${unit}` : ''}`;

  const indicatorStart = polar(angle);

  return (
    <div
      className="flex flex-col items-center gap-0.5 select-none group"
      title={`${label}: ${display} (Arrastrá verticalmente · Shift=Fino · Doble clic=Reset)`}
    >
      <div
        className={`relative cursor-ns-resize touch-none rounded-full flex items-center justify-center transition-transform ${
          dragging ? 'scale-105' : 'hover:scale-105'
        }`}
        style={{ width: size, height: size }}
        onPointerDown={handlePointerDown}
        onDoubleClick={handleDoubleClick}
      >
        <svg width={size} height={size} className="overflow-visible">
          <defs>
            <radialGradient id={`knob-cap-${size}-${color.replace('#', '')}`} cx="35%" cy="28%" r="70%">
              <stop offset="0%" stopColor="#3c3c48" />
              <stop offset="55%" stopColor="#23232c" />
              <stop offset="100%" stopColor="#14141a" />
            </radialGradient>
          </defs>
          {/* Background track arc */}
          <path
            d={describeArc(startAngle, endAngle)}
            fill="none"
            stroke="#2a2a34"
            strokeWidth={3.2}
            strokeLinecap="round"
          />
          {/* Value arc */}
          {norm > 0.005 && (
            <path
              d={describeArc(startAngle, angle)}
              fill="none"
              stroke={color}
              strokeWidth={3.2}
              strokeLinecap="round"
            />
          )}
          {/* Subtle drop shadow ring */}
          <circle cx={cx} cy={cy + 1.2} r={size * 0.3} fill="rgba(0,0,0,0.45)" />
          {/* Sculpted metallic knob cap */}
          <circle
            cx={cx}
            cy={cy}
            r={size * 0.3}
            fill={`url(#knob-cap-${size}-${color.replace('#', '')})`}
            stroke={dragging ? color : '#3f3f4d'}
            strokeWidth={1.15}
          />
          {/* Inner bevel ring */}
          <circle
            cx={cx}
            cy={cy}
            r={size * 0.25}
            fill="none"
            stroke="rgba(255,255,255,0.06)"
            strokeWidth={0.8}
          />
          {/* Pointer line */}
          <line
            x1={cx + (indicatorStart.x - cx) * 0.22}
            y1={cy + (indicatorStart.y - cy) * 0.22}
            x2={cx + (indicatorStart.x - cx) * 0.68}
            y2={cy + (indicatorStart.y - cy) * 0.68}
            stroke={dragging ? '#FFFFFF' : '#F2F2F7'}
            strokeWidth={2}
            strokeLinecap="round"
          />
        </svg>
      </div>
      <span className="text-[10px] font-medium text-[#9898a8] leading-tight truncate max-w-[68px]">
        {label}
      </span>
      <span className="text-[9.5px] font-mono text-[#e4e4ee] leading-tight tabular-nums">
        {display}
      </span>
    </div>
  );
};
