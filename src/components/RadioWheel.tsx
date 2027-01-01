import { Radio, VolumeX, X } from 'lucide-react';
import { RadioStation, radioStationLabel, radioStationMeta } from '../game/settings';

const WHEEL_STATIONS: Array<{ id: RadioStation; short: string; accent: string }> = [
  { id: 'folk', short: 'Folk FM', accent: '#f59e0b' },
  { id: 'lofi', short: 'Lo-Fi', accent: '#38bdf8' },
  { id: 'bihu', short: 'Bihu', accent: '#ef4444' },
  { id: 'funk', short: 'Bihu Funk', accent: '#ec4899' },
  { id: 'rain', short: 'Monsoon', accent: '#2dd4bf' },
  { id: 'off', short: 'Off', accent: '#94a3b8' },
];

interface RadioWheelProps {
  active: RadioStation;
  onSelect: (station: RadioStation) => void;
  onClose: () => void;
}

export function RadioWheel({ active, onSelect, onClose }: RadioWheelProps) {
  const size = 280;
  const cx = size / 2;
  const cy = size / 2;
  const orbitR = 98;
  const meta = radioStationMeta(active);

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/42 pointer-events-auto"
      onClick={onClose}
    >
      <div
        className="relative select-none"
        style={{ width: size, height: size }}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-label="In-Vehicle Radio Station Wheel"
      >
        {/* Radial SVG ring segments */}
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="absolute inset-0 pointer-events-none">
          <circle cx={cx} cy={cy} r={134} fill="rgba(12, 16, 20, 0.78)" stroke="rgba(255,255,255,0.16)" strokeWidth={1.5} />
          <circle cx={cx} cy={cy} r={62} fill="rgba(18, 24, 30, 0.92)" stroke="rgba(224,169,43,0.42)" strokeWidth={1.2} />
          {WHEEL_STATIONS.map((st, i) => {
            const step = (Math.PI * 2) / WHEEL_STATIONS.length;
            const a0 = -Math.PI / 2 + i * step - step / 2 + 0.04;
            const a1 = -Math.PI / 2 + i * step + step / 2 - 0.04;
            const rOuter = 130;
            const rInner = 66;
            const x0o = cx + Math.cos(a0) * rOuter;
            const y0o = cy + Math.sin(a0) * rOuter;
            const x1o = cx + Math.cos(a1) * rOuter;
            const y1o = cy + Math.sin(a1) * rOuter;
            const x1i = cx + Math.cos(a1) * rInner;
            const y1i = cy + Math.sin(a1) * rInner;
            const x0i = cx + Math.cos(a0) * rInner;
            const y0i = cy + Math.sin(a0) * rInner;
            const d = `M ${x0o} ${y0o} A ${rOuter} ${rOuter} 0 0 1 ${x1o} ${y1o} L ${x1i} ${y1i} A ${rInner} ${rInner} 0 0 0 ${x0i} ${y0i} Z`;
            const isActive = active === st.id;
            return (
              <path
                key={st.id}
                d={d}
                fill={isActive ? `${st.accent}36` : 'rgba(255,255,255,0.04)'}
                stroke={isActive ? st.accent : 'rgba(255,255,255,0.09)'}
                strokeWidth={isActive ? 1.8 : 1}
              />
            );
          })}
        </svg>

        {/* Interactive radial station buttons */}
        {WHEEL_STATIONS.map((st, i) => {
          const step = (Math.PI * 2) / WHEEL_STATIONS.length;
          const ang = -Math.PI / 2 + i * step;
          const x = cx + Math.cos(ang) * orbitR;
          const y = cy + Math.sin(ang) * orbitR;
          const isActive = active === st.id;
          const stMeta = radioStationMeta(st.id);
          return (
            <button
              key={st.id}
              onClick={() => {
                onSelect(st.id);
                onClose();
              }}
              className="absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center justify-center w-20 h-14 rounded-xl transition-transform hover:scale-105 focus-visible:outline-2 focus-visible:outline-amber-400"
              style={{ left: x, top: y }}
              title={radioStationLabel(st.id)}
            >
              {st.id === 'off' ? (
                <VolumeX className="w-4 h-4 mb-0.5" style={{ color: isActive ? '#f8fafc' : '#94a3b8' }} />
              ) : (
                <Radio className="w-4 h-4 mb-0.5" style={{ color: isActive ? st.accent : 'rgba(255,255,255,0.78)' }} />
              )}
              <span
                className="text-[11px] font-semibold leading-none whitespace-nowrap"
                style={{ color: isActive ? '#ffffff' : 'rgba(244,239,230,0.82)' }}
              >
                {st.short}
              </span>
              {stMeta.freq && (
                <span className="text-[9px] tabular-nums text-white/55 mt-0.5 leading-none">
                  {stMeta.freq}
                </span>
              )}
            </button>
          );
        })}

        {/* Center active station hub */}
        <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none px-12 text-center">
          <div className="font-display text-xs font-semibold text-[#f8f2e4] leading-tight">
            {radioStationLabel(active)}
          </div>
          <div className="text-[10px] text-[#e0a92b] tabular-nums mt-0.5">
            {active === 'off' ? 'Select Station' : meta.freq}
          </div>
          {active !== 'off' && (
            <div className="flex items-end gap-0.5 h-3 mt-1.5" aria-hidden="true">
              <span className="w-1 rounded-sm bg-[#2fd88d] radio-eq-bar" style={{ animationDelay: '0ms' }} />
              <span className="w-1 rounded-sm bg-[#e0a92b] radio-eq-bar" style={{ animationDelay: '140ms' }} />
              <span className="w-1 rounded-sm bg-[#38bdf8] radio-eq-bar" style={{ animationDelay: '280ms' }} />
              <span className="w-1 rounded-sm bg-[#2fd88d] radio-eq-bar" style={{ animationDelay: '90ms' }} />
            </div>
          )}
        </div>

        <button
          onClick={onClose}
          className="absolute -top-2 -right-2 w-8 h-8 rounded-full hud-glass-btn flex items-center justify-center text-white/75 hover:text-white"
          aria-label="Close Radio Wheel"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
