import { Bomb, Crosshair, Hand, ShieldAlert, X } from 'lucide-react';
import type { WeaponId } from '../game/guwahatiCombat';

interface WeaponWheelProps {
  active: WeaponId;
  ammoPistol: number;
  ammoRifle: number;
  ammoGrenade: number;
  onSelect: (w: WeaponId) => void;
  onClose: () => void;
}

const SLOTS: Array<{ id: WeaponId; label: string; sub: string; accent: string }> = [
  { id: 'unarmed', label: 'Fists', sub: '3-Hit Combo', accent: '#f59e0b' },
  { id: 'pistol', label: 'Pistol', sub: '9mm Semi', accent: '#38bdf8' },
  { id: 'rifle', label: 'Rifle', sub: 'Full Auto', accent: '#ef4444' },
  { id: 'grenade', label: 'Grenade', sub: 'Frag Throw', accent: '#22c55e' },
];

export function WeaponWheel({ active, ammoPistol, ammoRifle, ammoGrenade, onSelect, onClose }: WeaponWheelProps) {
  const size = 290;
  const cx = size / 2;
  const cy = size / 2;
  const orbitR = 96;

  const ammoFor = (id: WeaponId): string => {
    if (id === 'unarmed') return 'INF';
    if (id === 'pistol') return `${ammoPistol}`;
    if (id === 'rifle') return `${ammoRifle}`;
    return `${ammoGrenade}`;
  };

  const renderIcon = (id: WeaponId, color: string) => {
    if (id === 'unarmed') return <Hand className="w-5 h-5" style={{ color }} />;
    if (id === 'pistol') return <Crosshair className="w-5 h-5" style={{ color }} />;
    if (id === 'rifle') return <ShieldAlert className="w-5 h-5" style={{ color }} />;
    return <Bomb className="w-5 h-5" style={{ color }} />;
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/38 pointer-events-auto"
      onClick={onClose}
    >
      <div
        className="relative select-none"
        style={{ width: size, height: size }}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-label="Slow-Motion Weapon Wheel"
      >
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="absolute inset-0 pointer-events-none">
          <circle cx={cx} cy={cy} r={138} fill="rgba(10, 14, 20, 0.8)" stroke="rgba(245,158,11,0.34)" strokeWidth={1.6} />
          <circle cx={cx} cy={cy} r={60} fill="rgba(16, 22, 28, 0.94)" stroke="rgba(255,255,255,0.16)" strokeWidth={1.2} />
          {SLOTS.map((slot, i) => {
            const step = (Math.PI * 2) / SLOTS.length;
            const a0 = -Math.PI / 2 + i * step - step / 2 + 0.06;
            const a1 = -Math.PI / 2 + i * step + step / 2 - 0.06;
            const rOuter = 132;
            const rInner = 64;
            const x0o = cx + Math.cos(a0) * rOuter;
            const y0o = cy + Math.sin(a0) * rOuter;
            const x1o = cx + Math.cos(a1) * rOuter;
            const y1o = cy + Math.sin(a1) * rOuter;
            const x1i = cx + Math.cos(a1) * rInner;
            const y1i = cy + Math.sin(a1) * rInner;
            const x0i = cx + Math.cos(a0) * rInner;
            const y0i = cy + Math.sin(a0) * rInner;
            const d = `M ${x0o} ${y0o} A ${rOuter} ${rOuter} 0 0 1 ${x1o} ${y1o} L ${x1i} ${y1i} A ${rInner} ${rInner} 0 0 0 ${x0i} ${y0i} Z`;
            const isActive = active === slot.id;
            return (
              <path
                key={slot.id}
                d={d}
                fill={isActive ? `${slot.accent}3d` : 'rgba(255,255,255,0.04)'}
                stroke={isActive ? slot.accent : 'rgba(255,255,255,0.1)'}
                strokeWidth={isActive ? 2 : 1}
              />
            );
          })}
        </svg>

        {SLOTS.map((slot, i) => {
          const step = (Math.PI * 2) / SLOTS.length;
          const ang = -Math.PI / 2 + i * step;
          const x = cx + Math.cos(ang) * orbitR;
          const y = cy + Math.sin(ang) * orbitR;
          const isActive = active === slot.id;
          return (
            <button
              key={slot.id}
              onClick={() => {
                onSelect(slot.id);
                onClose();
              }}
              className="absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center justify-center w-22 h-16 rounded-xl transition-transform hover:scale-105 focus-visible:outline-2 focus-visible:outline-amber-400"
              style={{ left: x, top: y }}
            >
              {renderIcon(slot.id, isActive ? slot.accent : 'rgba(248,250,252,0.82)')}
              <span className="text-[11px] font-bold leading-none mt-1 text-white">{slot.label}</span>
              <span className="text-[9px] tabular-nums text-white/65 mt-0.5 leading-none">{ammoFor(slot.id)}</span>
            </button>
          );
        })}

        <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none text-center px-10">
          <div className="text-[9px] font-semibold uppercase tracking-[0.18em] text-[#f59e0b]">Slow-Mo</div>
          <div className="font-display text-xs font-bold text-white leading-tight mt-0.5">
            {SLOTS.find((s) => s.id === active)?.label}
          </div>
          <div className="text-[10px] tabular-nums text-white/65 mt-0.5">Tab / Q</div>
        </div>

        <button
          onClick={onClose}
          className="absolute -top-2 -right-2 w-8 h-8 rounded-full hud-glass-btn flex items-center justify-center text-white/75 hover:text-white"
          aria-label="Close Weapon Wheel"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
