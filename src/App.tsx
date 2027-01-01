import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import {
  Aperture,
  Car,
  ChevronDown,
  ChevronUp,
  CloudRain,
  Compass,
  Crosshair,
  Download,
  Eye,
  EyeOff,
  Fuel,
  Heart,
  Lightbulb,
  Map as MapIcon,
  Moon,
  Package,
  Pause,
  Radio,
  Shield,
  Star,
  Sun,
  Sunset,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { Minimap } from './components/Minimap';
import { RadioWheel } from './components/RadioWheel';
import { WeaponWheel } from './components/WeaponWheel';
import { GUWAHATI_TRIVIA } from './game/engine/panBazarController';
const GameModals = lazy(() => import('./components/GameModals').then((m) => ({ default: m.GameModals })));
import {
  cameraModeLabel,
  FRAME_RATE_FPS,
  FrameRateLimit,
  GraphicsQuality,
  RadioStation,
  radioStationLabel,
  radioStationMeta,
} from './game/settings';
import { hasSavedGame } from './game/storage';
import {
  HudSnapshot,
  PhotoFilterPreset,
  SurfaceKind,
  TimePreset,
  VEHICLE_CATALOG,
  WeatherMode,
} from './game/types';
import { GuwahatiWorldEngine } from './game/worldEngine';

const RADIO_STATIONS: Array<{ id: RadioStation; label: string }> = [
  { id: 'off', label: 'Off' },
  { id: 'folk', label: 'Folk FM' },
  { id: 'lofi', label: 'Lo-Fi' },
  { id: 'bihu', label: 'Bihu' },
  { id: 'funk', label: 'Bihu Funk' },
  { id: 'rain', label: 'Monsoon' },
];

const PHOTO_FILTERS: Array<{ id: PhotoFilterPreset; label: string; css: string }> = [
  { id: 'none', label: 'Natural', css: '' },
  { id: 'assam_gold', label: 'Assam Gold', css: 'contrast(1.06) saturate(1.22) sepia(0.22)' },
  { id: 'monsoon_noir', label: 'Monsoon Noir', css: 'contrast(1.18) saturate(0.58) brightness(0.94)' },
  { id: 'warm_sunset', label: 'Warm Sunset', css: 'contrast(1.08) saturate(1.28) hue-rotate(-8deg)' },
  { id: 'crisp_day', label: 'Crisp Day', css: 'contrast(1.08) saturate(1.1) brightness(1.04)' },
  { id: 'vhs', label: 'VHS Retro', css: 'contrast(1.12) saturate(0.88) sepia(0.18)' },
  { id: 'pop_art', label: 'Pop Art', css: 'contrast(1.28) saturate(1.55)' },
];

function surfaceLabel(surface: SurfaceKind): string {
  switch (surface) {
    case 'wet_tarmac':
      return 'Wet Asphalt';
    case 'bridge':
      return 'Bridge Deck';
    case 'grass':
      return 'Hillside Grass';
    case 'sand':
      return 'River Sand';
    default:
      return 'Tarmac';
  }
}

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GuwahatiWorldEngine | null>(null);
  const [snap, setSnap] = useState<HudSnapshot | null>(null);
  const hudGateRef = useRef<{ phase: string; modal: string | null; photoMode: boolean; sandboxMode: boolean }>({
    phase: 'title',
    modal: null,
    photoMode: false,
    sandboxMode: false,
  });
  const [dockOpen, setDockOpen] = useState(false);
  const [radioWheelOpen, setRadioWheelOpen] = useState(false);
  const [weaponWheelOpen, setWeaponWheelOpen] = useState(false);
  const [debugOpen, setDebugOpen] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [isTouch, setIsTouch] = useState(false);
  const joyStartRef = useRef<{ x: number; y: number } | null>(null);
  const [joyOffset, setJoyOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const touchGasRef = useRef(false);
  const touchBrakeRef = useRef(false);
  const touchSteerRef = useRef(0);

  useEffect(() => {
    const mq = window.matchMedia('(pointer: coarse), (max-width: 768px)');
    const sync = () => setIsTouch(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;
    const engine = new GuwahatiWorldEngine(container, {
      onSnapshot: (next) => {
        hudGateRef.current = {
          phase: next.phase,
          modal: next.modal,
          photoMode: next.photoMode,
          sandboxMode: Boolean(next.sandboxMode),
        };
        setSnap(next);
      },
    });
    engineRef.current = engine;

    const onHudKeys = (e: KeyboardEvent) => {
      const gate = hudGateRef.current;
      if (e.code === 'Escape' || e.key === 'Escape') {
        setRadioWheelOpen(false);
        setWeaponWheelOpen(false);
        engineRef.current?.setWeaponWheelOpen(false);
        return;
      }
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.code === 'Backquote' && !e.repeat) {
        e.preventDefault();
        setDebugOpen((v) => !v);
        return;
      }
      if (gate.phase !== 'playing' || gate.modal || gate.photoMode) return;
      if (gate.sandboxMode && (e.code === 'Tab' || e.code === 'KeyQ') && !e.repeat) {
        e.preventDefault();
        e.stopPropagation();
        setWeaponWheelOpen((prev) => {
          const next = !prev;
          engineRef.current?.setWeaponWheelOpen(next);
          if (next) setRadioWheelOpen(false);
          return next;
        });
      } else if (e.code === 'KeyR' && !e.repeat) {
        e.preventDefault();
        e.stopPropagation();
        setRadioWheelOpen((v) => {
          const next = !v;
          if (next) {
            setWeaponWheelOpen(false);
            engineRef.current?.setWeaponWheelOpen(false);
          }
          return next;
        });
      }
    };
    window.addEventListener('keydown', onHudKeys, true);

    return () => {
      window.removeEventListener('keydown', onHudKeys, true);
      engine.dispose();
      engineRef.current = null;
      setSnap(null);
    };
  }, []);

  const syncTouchEngine = (throttle: number, steer: number, handbrake: boolean) => {
    engineRef.current?.setTouchControls(throttle, steer, handbrake);
  };

  const handleJoyStart = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    const rect = e.currentTarget.getBoundingClientRect();
    joyStartRef.current = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
  };

  const handleJoyMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!joyStartRef.current) return;
    e.stopPropagation();
    const maxR = 36;
    const dx = Math.max(-maxR, Math.min(maxR, e.clientX - joyStartRef.current.x));
    const dy = Math.max(-maxR, Math.min(maxR, e.clientY - joyStartRef.current.y));
    setJoyOffset({ x: dx, y: dy });
    touchSteerRef.current = -dx / maxR;
    const joyThrottle = touchGasRef.current ? 1 : touchBrakeRef.current ? -1 : -dy / maxR;
    syncTouchEngine(joyThrottle, touchSteerRef.current, touchBrakeRef.current);
  };

  const handleJoyEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    joyStartRef.current = null;
    setJoyOffset({ x: 0, y: 0 });
    touchSteerRef.current = 0;
    const throttle = touchGasRef.current ? 1 : touchBrakeRef.current ? -1 : 0;
    syncTouchEngine(throttle, 0, touchBrakeRef.current);
  };

  const handleSnapPhoto = () => {
    const dataUrl = engineRef.current?.capturePhotoDataUrl();
    if (!dataUrl) return;
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = `guwahati-${Date.now()}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const savedExists = snap?.hasSave ?? hasSavedGame();
  const activeSpec = snap ? VEHICLE_CATALOG[snap.activeVehicle] : VEHICLE_CATALOG.car;
  const activeFilterCss =
    snap?.photoMode ? PHOTO_FILTERS.find((f) => f.id === snap.photoFilter)?.css ?? '' : '';

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#14191c]">
      {/* Isolated WebGL viewport mount so HUD updates never recreate the 3D scene */}
      <div
        ref={mountRef}
        className="absolute inset-0 w-full h-full"
        style={activeFilterCss ? { filter: activeFilterCss } : undefined}
      />

      {/* Title Screen over live Guwahati Brahmaputra panorama */}
      {snap && snap.phase === 'title' && (
        <div className="absolute inset-0 z-30 flex flex-col items-center justify-between py-12 px-6 pointer-events-none bg-gradient-to-b from-[#0d161d]/68 via-transparent to-[#0d161d]/78">
          <div className="text-center mt-4 pointer-events-auto">
            <svg
              viewBox="0 0 560 120"
              className="w-[min(520px,88vw)] h-auto mx-auto drop-shadow-[0_4px_20px_rgba(0,0,0,0.65)]"
              role="img"
              aria-label="Guwahati: Lahe Lahe"
            >
              <line x1="120" y1="18" x2="440" y2="18" stroke="#e0a92b" strokeWidth="1.5" opacity="0.85" />
              <circle cx="280" cy="18" r="3.5" fill="#c83232" />
              <text
                x="280"
                y="74"
                textAnchor="middle"
                fill="#f8f2e4"
                fontFamily="Fraunces, Georgia, serif"
                fontWeight="700"
                fontSize="58"
                letterSpacing="3"
              >
                GUWAHATI
              </text>
              <text
                x="280"
                y="104"
                textAnchor="middle"
                fill="#e0a92b"
                fontFamily="Plus Jakarta Sans, sans-serif"
                fontWeight="600"
                fontSize="14"
                letterSpacing="5.5"
              >
                LAHE LAHE · OPEN ROADS OF THE BRAHMAPUTRA
              </text>
            </svg>
          </div>

          <div className="flex flex-col items-center gap-3 mb-4 pointer-events-auto">
            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                onClick={() =>
                  savedExists ? engineRef.current?.continueGame() : engineRef.current?.startNewGame()
                }
                className="px-9 py-3 rounded-lg bg-[#c83232] hover:bg-[#dc4040] text-white font-semibold text-base tracking-wide shadow-lg transition-colors whitespace-nowrap shrink-0"
              >
                {savedExists ? 'Continue Drive' : 'Enter City'}
              </button>
              {savedExists && (
                <button
                  onClick={() => engineRef.current?.startNewGame()}
                  className="px-5 py-3 rounded-lg bg-[#13181b]/90 hover:bg-[#1e262b] border border-white/20 text-[#f4efe6] font-medium text-sm transition-colors whitespace-nowrap shrink-0"
                >
                  New Drive
                </button>
              )}
            </div>
            <div className="text-[11px] text-[#f4efe6]/80 tracking-wide text-center drop-shadow max-w-2xl leading-relaxed">
              Drive smoothly across 1:1m Pan Bazar · Deliver Assam tea &amp; parcels · WASD Drive · Space Brake · F Enter/Exit · M Map · P Photo
            </div>
          </div>
        </div>
      )}

      {/* Active Driving HUD (hidden cleanly during Photo Mode) */}
      {snap && snap.phase === 'playing' && !snap.photoMode && (
        <div className="absolute inset-0 z-20 pointer-events-none">
          {/* Top-Left: District, Clock, Wallet, Fuel & Active Dispatch */}
          <div className="absolute top-3 left-3 flex flex-col gap-1.5 max-w-[60vw] sm:max-w-[360px]">
            <div className="hud-glass rounded-xl px-4 py-2.5">
              <div className="flex items-center justify-between gap-3">
                <div className="font-display text-[15px] font-semibold leading-tight text-[#f8f2e4] truncate">
                  {snap.district}
                </div>
                <span className="text-[11px] text-[#e0a92b] tabular-nums shrink-0">
                  {snap.elevationM.toFixed(1)}m
                </span>
              </div>
              <div className="flex items-center gap-2 text-[11px] text-white/70 mt-0.5 tabular-nums whitespace-nowrap">
                <span>{snap.timeLabel}</span>
                <span aria-hidden="true">·</span>
                <span className="capitalize hidden sm:inline">{snap.weather}</span>
                <span aria-hidden="true" className="hidden sm:inline">·</span>
                <span>{surfaceLabel(snap.surfaceKind)}</span>
              </div>
              {snap.radioStation !== 'off' && (
                <div className="flex items-center gap-1.5 text-[10px] text-[#f6d070]/90 mt-1 truncate">
                  <Radio className="w-3 h-3 shrink-0" />
                  <span className="truncate">
                    {radioStationMeta(snap.radioStation).freq} · {radioStationMeta(snap.radioStation).program}
                  </span>
                </div>
              )}
            </div>

            {/* Active Fare / Quick Dispatch & Pitstop Contextual Bar */}
            <div className="flex flex-wrap items-center gap-1.5 pointer-events-auto">
              {snap.activeContract ? (
                <div className="bg-[#12171a]/92 border border-[#2fd88d]/45 rounded-lg px-3 py-1.5 shadow-lg flex items-center gap-2.5 max-w-full min-w-[210px]">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <div className="text-[11px] font-semibold text-[#2fd88d] truncate">
                        {snap.activeContract.stage === 'to_pickup' ? 'Pickup' : 'Drop'}:{' '}
                        {snap.activeContract.stage === 'to_pickup'
                          ? snap.activeContract.pickupLabel
                          : snap.activeContract.dropLabel}
                      </div>
                      {typeof snap.activeContract.timeLimitSec === 'number' && (() => {
                        const rem = Math.max(0, Math.ceil(snap.activeContract.timeLimitSec - snap.activeContract.elapsedSec));
                        const mins = Math.floor(rem / 60);
                        const secs = rem % 60;
                        return (
                          <span className={`text-[10px] font-bold tabular-nums shrink-0 ${rem <= 20 ? 'text-[#f07067]' : 'text-[#fde047]'}`}>
                            {mins}:{secs.toString().padStart(2, '0')}
                          </span>
                        );
                      })()}
                    </div>
                    <div className="text-[10px] text-white/65 tabular-nums truncate">
                      {snap.activeContract.title} · ₹{snap.activeContract.rewardInr}
                    </div>
                    {snap.activeContract.fragile && (
                      <div className="mt-1 flex items-center gap-1.5">
                        <span className="text-[9px] uppercase tracking-wider text-amber-200/85 shrink-0">
                          {snap.activeContract.stage === 'to_pickup' ? 'Fragile' : 'Tea'}
                        </span>
                        <div className="flex-1 h-1 rounded-sm bg-white/15 overflow-hidden">
                          <div
                            className={`h-full transition-all duration-150 ${
                              (snap.activeContract.integrityPct ?? 100) < 50 ? 'bg-[#f07067]' : 'bg-[#fbbf24]'
                            }`}
                            style={{ width: `${Math.max(0, Math.min(100, snap.activeContract.integrityPct ?? 100))}%` }}
                          />
                        </div>
                        <span className="text-[9px] tabular-nums text-white/75 shrink-0">
                          {Math.round(snap.activeContract.integrityPct ?? 100)}%
                        </span>
                      </div>
                    )}
                  </div>
                  <button
                    onClick={() => engineRef.current?.cancelContract()}
                    className="p-1 rounded hover:bg-white/15 text-white/60 hover:text-white shrink-0"
                    title="Cancel Contract"
                    aria-label="Cancel Contract"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : (
                <button
                  onClick={() => engineRef.current?.quickDispatchAction()}
                  className="px-2.5 py-1.5 rounded-lg bg-[#12171a]/88 hover:bg-[#1e262b] border border-white/14 text-[11px] font-medium text-[#f8f2e4] flex items-center gap-1.5 shadow whitespace-nowrap shrink-0"
                  title="Accept Next Guwahati Fare (T)"
                >
                  <Package className="w-3.5 h-3.5 text-[#e0a92b]" />
                  <span>Next Fare (T)</span>
                </button>
              )}

              {snap.pitstopNearby && (
                <button
                  onClick={() => engineRef.current?.triggerPitstop()}
                  className="px-2.5 py-1.5 rounded-lg bg-[#2f6f5e] hover:bg-[#388470] border border-[#6ee7b7]/35 text-[11px] font-semibold text-white flex items-center gap-1.5 shadow whitespace-nowrap shrink-0 tabular-nums"
                  title="Service / Chai Pitstop (B)"
                >
                  <Fuel className="w-3.5 h-3.5" />
                  <span>{snap.pitstopNearby.actionLabel} (B)</span>
                </button>
              )}

              {snap.nearbyInteract && (
                <button
                  onClick={() => engineRef.current?.activateNearbyInteract()}
                  className="px-3 py-1.5 rounded-lg bg-[#6e2c26] hover:bg-[#82352e] border border-[#f2cf7c]/65 text-[11px] font-semibold text-[#fff5e0] flex items-center gap-1.5 shadow-lg whitespace-nowrap shrink-0"
                  title={snap.nearbyInteract.subtitle}
                >
                  <span>[E] {snap.nearbyInteract.label}</span>
                </button>
              )}

              {snap.nearbyPortal && (
                <button
                  onClick={() => engineRef.current?.activateNearbyPortal()}
                  className="px-3 py-1.5 rounded-lg bg-[#e0a92b] hover:bg-[#f0ba3b] border border-[#fde68a]/60 text-[11px] font-semibold text-[#14191c] flex items-center gap-1.5 shadow-lg whitespace-nowrap shrink-0"
                  title={snap.nearbyPortal.subtitle}
                >
                  <Compass className="w-3.5 h-3.5" />
                  <span>[E] {snap.nearbyPortal.label}</span>
                </button>
              )}

              {snap.activeInterior && !snap.nearbyPortal && (
                <button
                  onClick={() => engineRef.current?.exitLandmarkNow()}
                  className="px-2.5 py-1.5 rounded-lg bg-[#12171a]/90 hover:bg-[#1e262b] border border-[#e0a92b]/45 text-[11px] font-medium text-[#fde68a] flex items-center gap-1.5 shadow whitespace-nowrap shrink-0"
                >
                  <span>Exit {snap.activeInterior.name}</span>
                </button>
              )}
            </div>

            {/* Compact Dighalipukhuri Boating / Brahmaputra River Boat Switcher & Tour HUD */}
            {snap.boatingHud && (
              <div className="pointer-events-auto bg-[#0e262c]/92 border border-[#2dd4bf]/45 rounded-lg px-3 py-2 shadow-lg flex flex-col gap-1.5 max-w-[320px]">
                <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-[#99f6e4]">
                  <span>{snap.boatingHud.isRiver ? 'Brahmaputra River' : 'Dighalipukhuri Boating'}</span>
                  <span className="tabular-nums text-[#fde68a]">
                    Wildlife {snap.boatingHud.speciesSpotted.length}/{snap.boatingHud.totalSpecies}
                  </span>
                </div>
                <div className={`grid gap-1 ${snap.boatingHud.isRiver ? 'grid-cols-5' : 'grid-cols-3'}`}>
                  {(snap.boatingHud.isRiver
                    ? ([
                        ['iwt_ferry', 'Ferry'],
                        ['river_speedboat', 'Speed'],
                        ['swan_pedalo', 'Swan'],
                        ['duck_pedalo', 'Duck'],
                        ['rowboat', 'Row'],
                      ] as const)
                    : ([
                        ['swan_pedalo', 'Swan'],
                        ['duck_pedalo', 'Duck'],
                        ['rowboat', 'Rowboat'],
                      ] as const)
                  ).map(([styleId, label]) => (
                    <button
                      key={styleId}
                      onClick={() => engineRef.current?.setBoatStyle(styleId)}
                      className={`px-1.5 py-1 rounded text-[10px] font-semibold transition-colors ${
                        snap.boatingHud?.boatStyle === styleId
                          ? 'bg-[#2dd4bf] text-[#0c2428]'
                          : 'bg-white/10 text-white/80 hover:bg-white/20'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                {snap.boatingHud.tourActive ? (
                  <div className="flex flex-col gap-1 pt-0.5 border-t border-white/10 text-[11px] text-[#f0fdfa] tabular-nums">
                    <div className="flex items-center justify-between gap-2">
                      <span>Buoys {snap.boatingHud.buoysCollected}/{snap.boatingHud.totalBuoys}</span>
                      <span className="font-bold text-[#fde047]">{snap.boatingHud.timeLeftS.toFixed(0)}s</span>
                      <span className="text-[#6ee7b7]">{snap.boatingHud.score} pts</span>
                    </div>
                    {snap.boatingHud.nextBuoyLabel && (
                      <div className="text-[10px] text-[#99f6e4]/90 truncate">
                        Next: {snap.boatingHud.nextBuoyLabel}
                      </div>
                    )}
                    <button
                      onClick={() => engineRef.current?.stopBoatingTour()}
                      className="mt-0.5 px-2 py-1 rounded bg-white/10 hover:bg-white/20 text-[10px] text-white/80"
                    >
                      Stop {snap.boatingHud.isRiver ? 'Run' : 'Tour'}
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center justify-between gap-2 pt-0.5 border-t border-white/10">
                    <button
                      onClick={() => engineRef.current?.startBoatingTour()}
                      className="flex-1 px-2.5 py-1.5 rounded bg-[#0891b2] hover:bg-[#06b6d4] text-[11px] font-semibold text-white"
                    >
                      {snap.boatingHud.completed
                        ? (snap.boatingHud.isRiver ? 'Run Ferry Route Again' : 'Play Tour Again')
                        : (snap.boatingHud.isRiver ? 'Start Umananda Ferry Run' : 'Start 150s Lake Tour')}
                    </button>
                    {snap.boatingHud.bestScore > 0 && (
                      <span className="text-[10px] text-[#fde68a] tabular-nums shrink-0">
                        Best {snap.boatingHud.bestScore}
                      </span>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Museum-style Historical Plaque Inspection Card */}
          {snap.activePlaque && (
            <div className="pointer-events-auto absolute bottom-20 left-1/2 -translate-x-1/2 w-[min(92vw,440px)] bg-[#14191c]/95 border-2 border-[#d4a238]/75 rounded-xl px-5 py-4 shadow-2xl text-[#f5ecd9]">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-[10px] uppercase tracking-widest text-[#e0a92b] font-semibold">
                    {snap.activePlaque.year}
                  </div>
                  <h3 className="font-display text-lg font-bold text-[#fff8eb] leading-tight mt-0.5">
                    {snap.activePlaque.title}
                  </h3>
                </div>
                <button
                  onClick={() => engineRef.current?.dismissPlaque()}
                  className="px-2 py-1 rounded bg-white/10 hover:bg-white/20 text-[11px] text-white/80 shrink-0"
                >
                  Close (Esc)
                </button>
              </div>
              <p className="text-xs leading-relaxed text-[#ece1cb] mt-2.5">
                {snap.activePlaque.body}
              </p>
              {(() => {
                const trivia = GUWAHATI_TRIVIA[snap.activePlaque.id];
                if (!trivia || (snap.triviaAnswered ?? []).includes(snap.activePlaque.id)) return null;
                return (
                  <div className="mt-3 pt-2.5 border-t border-[#d4a238]/30">
                    <div className="text-[11px] font-semibold text-[#fde047] mb-1.5">
                      Heritage Trivia (+₹{trivia.bonusInr}): {trivia.question}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {trivia.options.map((opt, idx) => (
                        <button
                          key={opt}
                          onClick={() => engineRef.current?.answerTrivia(snap.activePlaque!.id, idx)}
                          className="px-2.5 py-1 rounded bg-white/10 hover:bg-[#d4a238]/30 border border-white/15 text-[11px] text-white"
                        >
                          {opt}
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })()}
            </div>
          )}

          {/* Top-Right: GTA-Style Cash, Wanted Stars, Health/Armor Bars + Action Bar */}
          <div className="absolute top-3 right-3 flex flex-col items-end gap-1.5">
            <div className="hud-glass rounded-xl px-3.5 py-2.5 min-w-[178px] flex flex-col gap-1.5">
              <div className="flex items-center justify-between gap-3">
                <div className="text-[18px] font-bold tracking-tight text-[#2fd88d] tabular-nums leading-none">
                  ₹{snap.moneyInr.toLocaleString('en-IN')}
                </div>
                {snap.sandboxMode && (
                  <div className="flex items-center gap-0.5" aria-label={`Wanted level ${snap.wantedLevel} of 5`}>
                    {[1, 2, 3, 4, 5].map((n) => {
                      const active = n <= snap.wantedLevel;
                      return (
                        <Star
                          key={n}
                          className={`w-3.5 h-3.5 ${
                            active ? 'fill-current wanted-star-active' : 'text-white/20'
                          }`}
                        />
                      );
                    })}
                  </div>
                )}
              </div>
              <div className="flex items-center gap-1.5">
                <Heart className="w-3 h-3 text-[#2fd88d] shrink-0" />
                <div className="flex-1 h-1.5 rounded-sm bg-white/12 overflow-hidden">
                  <div
                    className="h-full bg-[#2fd88d] transition-all duration-150"
                    style={{ width: `${Math.max(0, Math.min(100, snap.healthPct))}%` }}
                  />
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                <Shield className="w-3 h-3 text-[#38bdf8] shrink-0" />
                <div className="flex-1 h-1.5 rounded-sm bg-white/12 overflow-hidden">
                  <div
                    className="h-full bg-[#38bdf8] transition-all duration-150"
                    style={{ width: `${Math.max(0, Math.min(100, snap.armorPct))}%` }}
                  />
                </div>
              </div>
            </div>

            {isTouch && (
              <Minimap
                playerX={snap.playerX}
                playerZ={snap.playerZ}
                playerYaw={snap.playerYaw}
                speedKmh={snap.speedKmh}
                customWaypoint={snap.customWaypoint}
                activeContract={snap.activeContract}
                routePoints={snap.routePoints}
                trafficDots={snap.trafficDots}
                parkedVehiclePos={snap.parkedVehiclePos}
                lockedExits={snap.lockedExits}
                landmarkPins={snap.landmarkPins}
                railTrackPoints={snap.railTrackPoints}
                railTrains={snap.railTrains}
                policeBlips={snap.policeBlips}
                wantedLevel={snap.wantedLevel}
                interiorMap={snap.interiorMap}
                colorblind={snap.colorblindMinimap}
                size={94}
              />
            )}

            <div className="flex flex-nowrap items-center gap-1 pointer-events-auto">
              <button
                onClick={() => engineRef.current?.toggleGoldenMonsoon()}
                className={`p-2 rounded-lg border transition-colors ${
                  snap.weather === 'monsoon'
                    ? 'bg-[#38bdf8]/22 border-[#38bdf8]/55 text-[#bae6fd]'
                    : 'bg-[#e0a92b]/18 border-[#e0a92b]/45 text-[#f6d070]'
                }`}
                title={
                  snap.weather === 'monsoon'
                    ? 'Switch to Golden Hour Sunshine'
                    : 'Switch to Assam Monsoon Rain'
                }
                aria-label="Toggle Golden Hour and Monsoon Rain"
              >
                {snap.weather === 'monsoon' ? (
                  <CloudRain className="w-3.5 h-3.5" />
                ) : (
                  <Sunset className="w-3.5 h-3.5" />
                )}
              </button>
              <button
                onClick={() => engineRef.current?.togglePhotoMode(true)}
                className="p-2 rounded-lg hud-glass-btn text-white/85"
                title="Photo Mode (P)"
                aria-label="Photo Mode"
              >
                <Aperture className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => engineRef.current?.cycleCamera()}
                className="p-2 rounded-lg hud-glass-btn text-white/85"
                title={`Camera: ${cameraModeLabel(snap.cameraMode)} (C)`}
                aria-label="Cycle Camera"
              >
                <Eye className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => engineRef.current?.toggleMouseGyro()}
                className={`p-2 rounded-lg border transition-colors ${
                  snap.mouseGyro
                    ? 'bg-[#e0a92b]/22 border-[#e0a92b]/55 text-[#f6d070]'
                    : 'hud-glass-btn text-white/85'
                }`}
                title={`Mouse Gyro Look: ${snap.mouseGyro ? 'ON' : 'OFF'} (Y)`}
                aria-label="Toggle Mouse Gyro Look"
              >
                <Crosshair className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => setRadioWheelOpen((v) => !v)}
                className={`p-2 rounded-lg border transition-colors ${
                  snap.radioStation !== 'off'
                    ? 'bg-[#e0a92b]/22 border-[#e0a92b]/55 text-[#f6d070]'
                    : 'hud-glass-btn text-white/85'
                }`}
                title={`Radio Wheel: ${radioStationLabel(snap.radioStation)} (R)`}
                aria-label="Open Radio Wheel"
              >
                <Radio className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => engineRef.current?.setModal('passport')}
                className="p-2 rounded-lg hud-glass-btn text-[#2fd88d]"
                title="Dispatch & City Passport (N)"
                aria-label="Open City Passport"
              >
                <Compass className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => engineRef.current?.setModal('garage')}
                className="p-2 rounded-lg hud-glass-btn text-white/85"
                title="Garage (G)"
                aria-label="Open Garage"
              >
                <Car className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => engineRef.current?.setModal('map')}
                className="p-2 rounded-lg hud-glass-btn text-white/85"
                title="GPS Map (M)"
                aria-label="Open GPS Map"
              >
                <MapIcon className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => engineRef.current?.toggleMute()}
                className="p-2 rounded-lg hud-glass-btn text-white/85"
                title="Toggle Audio"
                aria-label="Toggle Mute"
              >
                {snap.muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
              </button>
              <button
                onClick={() => engineRef.current?.pauseGame()}
                className="p-2 rounded-lg hud-glass-btn text-white/85"
                title="Pause (Esc)"
                aria-label="Pause Game"
              >
                <Pause className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Bottom-Left: Dynamic Rotating Circular GPS Minimap (Desktop) */}
          {!isTouch && (
            <div className="absolute bottom-4 left-3.5 flex flex-col items-start gap-1.5">
              <Minimap
                playerX={snap.playerX}
                playerZ={snap.playerZ}
                playerYaw={snap.playerYaw}
                speedKmh={snap.speedKmh}
                customWaypoint={snap.customWaypoint}
                activeContract={snap.activeContract}
                routePoints={snap.routePoints}
                trafficDots={snap.trafficDots}
                parkedVehiclePos={snap.parkedVehiclePos}
                lockedExits={snap.lockedExits}
                landmarkPins={snap.landmarkPins}
                railTrackPoints={snap.railTrackPoints}
                railTrains={snap.railTrains}
                policeBlips={snap.policeBlips}
                wantedLevel={snap.wantedLevel}
                interiorMap={snap.interiorMap}
                colorblind={snap.colorblindMinimap}
                size={156}
              />
              {snap.currentRoadName && snap.currentRoadName !== 'Off-Road' && (
                <div className="text-[11px] font-medium text-[#f8f2e4]/85 px-2.5 py-0.5 rounded-md hud-glass max-w-[162px] truncate">
                  {snap.currentRoadName}
                </div>
              )}
            </div>
          )}

          {/* Sleek GTA-Style Neighborhood Entry Banner */}
          {snap.neighborhoodBanner && (
            <div
              key={snap.neighborhoodBanner.id}
              className="neighborhood-popup pointer-events-none absolute bottom-[196px] right-3.5 text-right max-w-[68vw] sm:max-w-[360px]"
            >
              <div className="font-display text-2xl sm:text-3xl font-bold text-[#f8f2e4] drop-shadow-[0_2px_10px_rgba(0,0,0,0.8)] leading-tight">
                {snap.neighborhoodBanner.title}
              </div>
              <div className="text-xs font-medium text-[#f4c44e] drop-shadow-[0_1px_6px_rgba(0,0,0,0.85)] mt-0.5">
                {snap.neighborhoodBanner.subtitle}
              </div>
            </div>
          )}

          {/* Center-Top Subtle Toast */}
          {snap.toast && (
            <div className="absolute top-4 left-1/2 -translate-x-1/2 px-4 py-2 rounded-lg bg-[#12171a]/92 border border-white/16 shadow-xl text-center max-w-[82vw]">
              <div
                className={`text-sm font-semibold ${
                  snap.toast.tone === 'warn' ? 'text-[#f07067]' : 'text-[#f8f2e4]'
                }`}
              >
                {snap.toast.text}
              </div>
              {snap.toast.sub && <div className="text-[11px] text-white/65 mt-0.5">{snap.toast.sub}</div>}
            </div>
          )}

          {/* Approaching Traffic Signal HUD Indicator */}
          {snap.upcomingSignal && (
            <div className={`absolute ${snap.activeContract?.fragile ? 'top-[184px]' : 'top-[152px]'} left-3 flex items-center gap-2.5 bg-[#111518]/90 border border-white/18 rounded-lg px-2.5 py-2 shadow-xl`}>
              <div className="flex flex-col gap-1 bg-black/80 px-1.5 py-1.5 rounded border border-white/15">
                <span
                  className={`w-3.5 h-3.5 rounded-full ${
                    snap.upcomingSignal.state === 'red'
                      ? 'bg-[#ff3b30] shadow-[0_0_10px_#ff3b30]'
                      : 'bg-[#351313]'
                  }`}
                />
                <span
                  className={`w-3.5 h-3.5 rounded-full ${
                    snap.upcomingSignal.state === 'amber'
                      ? 'bg-[#ffc42e] shadow-[0_0_10px_#ffc42e]'
                      : 'bg-[#362c12]'
                  }`}
                />
                <span
                  className={`w-3.5 h-3.5 rounded-full ${
                    snap.upcomingSignal.state === 'green'
                      ? 'bg-[#2ee65a] shadow-[0_0_10px_#2ee65a]'
                      : 'bg-[#103318]'
                  }`}
                />
              </div>
              <div className="text-[11px] leading-tight">
                <div
                  className={`font-semibold tracking-wide ${
                    snap.upcomingSignal.state === 'red'
                      ? 'text-[#ff6a60]'
                      : snap.upcomingSignal.state === 'amber'
                        ? 'text-[#ffd460]'
                        : 'text-[#66ee86]'
                  }`}
                >
                  {snap.upcomingSignal.state === 'red'
                    ? 'Stop'
                    : snap.upcomingSignal.state === 'amber'
                      ? 'Slow'
                      : 'Go'}
                </div>
                <div className="text-white/60 tabular-nums">{snap.upcomingSignal.distance}m ahead</div>
              </div>
            </div>
          )}

          {/* Bottom-Right Digital Speedometer, Gear, RPM, Fuel & Combo Telemetry (Desktop) */}
          {!isTouch && (
            <div className="absolute bottom-4 right-3.5 flex flex-col items-end gap-1.5">
              {snap.comboHud && (
                <div className="px-3 py-1 rounded-md bg-[#12171a]/90 border border-[#e0a92b]/50 text-[11px] font-semibold text-[#f8f2e4] tabular-nums shadow">
                  {snap.comboHud.label} · <span className="text-[#2fd88d]">+₹{snap.comboHud.bonusInr}</span>
                </div>
              )}

              <div className="hud-glass rounded-xl px-4 py-3 min-w-[192px]">
                {snap.activeVehicle !== 'foot' ? (
                  <>
                    <div className="flex items-baseline justify-between gap-3">
                      <div className="flex items-baseline gap-1.5">
                        <span className="text-2xl font-bold tabular-nums text-[#f8f2e4] leading-none">
                          {snap.speedKmh}
                        </span>
                        <span className="text-[10px] text-white/55">km/h</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        {snap.cruiseSpeedKmh !== null && (
                          <span className="text-[10px] font-semibold text-[#38bdf8] tabular-nums">
                            CC {snap.cruiseSpeedKmh}
                          </span>
                        )}
                        <div className="px-2 py-0.5 rounded bg-white/10 border border-white/14 text-xs font-bold tabular-nums text-[#e0a92b]">
                          {snap.gear}
                        </div>
                      </div>
                    </div>

                    {/* RPM Bar */}
                    <div className="mt-2 h-1.5 w-full rounded-sm bg-white/12 overflow-hidden">
                      <div
                        className={`h-full transition-colors ${
                          snap.rpmPct > 0.86 ? 'bg-[#e0483e]' : 'bg-[#e0a92b]'
                        }`}
                        style={{ width: `${Math.round(snap.rpmPct * 100)}%` }}
                      />
                    </div>

                    {/* Fuel / Charge & Damage Bar */}
                    <div className="mt-1.5 flex items-center justify-between gap-2 text-[10px] text-white/60 tabular-nums">
                      <span className={snap.fuelPct <= 18 ? 'text-[#f07067] font-semibold' : ''}>
                        {activeSpec.drivetrain === 'ev' || snap.activeVehicle === 'toto' ? 'Bat' : 'Fuel'} {snap.fuelPct}%
                      </span>
                      {snap.damagePct > 8 && (
                        <span className={snap.damagePct > 55 ? 'text-[#f07067] font-semibold' : 'text-[#e0a92b]'}>
                          Cond {100 - snap.damagePct}%
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 h-1 w-full rounded-sm bg-white/10 overflow-hidden">
                      <div
                        className={`h-full ${snap.fuelPct <= 18 ? 'bg-[#e0483e]' : 'bg-[#2fd88d]'}`}
                        style={{ width: `${Math.max(2, snap.fuelPct)}%` }}
                      />
                    </div>

                    {/* Slip / Drift Indicator */}
                    {snap.slipRatio > 0.22 && (
                      <div className="mt-1 h-1 w-full rounded-sm bg-white/10 overflow-hidden">
                        <div
                          className="h-full bg-[#38b594]"
                          style={{ width: `${Math.min(100, Math.round(snap.slipRatio * 100))}%` }}
                        />
                      </div>
                    )}

                    <div className="flex items-center justify-between text-[11px] text-white/65 mt-2">
                      <span className="truncate">{activeSpec.name}</span>
                      <span className="flex items-center gap-1.5 shrink-0">
                        {snap.hazardsOn && <span className="text-[10px] font-bold text-[#ffb624]">HAZ</span>}
                        {snap.headlightsOn && <Lightbulb className="w-3 h-3 text-[#f4d37a]" />}
                        {snap.indicator === 'left' && <span className="text-[#ffb624]">◀</span>}
                        {snap.indicator === 'right' && <span className="text-[#ffb624]">▶</span>}
                      </span>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="flex items-center justify-between text-xs text-white/85">
                      <span>On Foot</span>
                      <span className="tabular-nums text-[#e0a92b] font-semibold">{snap.speedKmh} km/h</span>
                    </div>
                    <div className="text-[10px] text-white/60 mt-1 tabular-nums">
                      Passport {snap.discoveredDistricts.length}/{snap.totalDistrictCount}
                    </div>
                  </>
                )}
              </div>
            </div>
          )}

          {/* Bottom-Center Collapsible Quick Dock (Desktop) */}
          {!isTouch && (
            <div className="absolute bottom-3.5 left-1/2 -translate-x-1/2 flex flex-col items-center pointer-events-auto">
              <button
                onClick={() => setDockOpen((v) => !v)}
                className="px-3.5 py-1 rounded-t-lg hud-glass border-b-0 text-[11px] text-white/75 hover:text-white flex items-center gap-1 whitespace-nowrap"
              >
                {dockOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
                {dockOpen ? 'Hide Dock' : 'Weather & Radio'}
              </button>
              {dockOpen && (
                <div className="flex flex-wrap items-center justify-center gap-2 px-3.5 py-2 rounded-xl hud-glass">
                  <div className="flex items-center gap-0.5 pr-2 border-r border-white/10">
                    {(['auto', 'clear', 'golden', 'mist', 'monsoon'] as Array<WeatherMode | 'auto'>).map((w) => (
                      <button
                        key={w}
                        onClick={() => engineRef.current?.setWeatherPreset(w)}
                        className={`px-2.5 py-1 rounded text-[11px] font-medium capitalize transition-colors whitespace-nowrap ${
                          snap.weatherPreset === w ? 'bg-[#e0a92b] text-[#14191c]' : 'text-white/70 hover:bg-white/10'
                        }`}
                      >
                        {w === 'monsoon' ? <CloudRain className="w-3 h-3 inline mr-1" /> : null}
                        {w}
                      </button>
                    ))}
                  </div>
                  <div className="flex items-center gap-0.5 pr-2 border-r border-white/10">
                    {(
                      [
                        ['morning', Sun],
                        ['afternoon', Sun],
                        ['sunset', Sunset],
                        ['night', Moon],
                      ] as Array<[TimePreset, typeof Sun]>
                    ).map(([tp, Icon]) => (
                      <button
                        key={tp}
                        onClick={() => engineRef.current?.setTimePreset(tp)}
                        className={`px-2.5 py-1 rounded text-[11px] font-medium capitalize flex items-center gap-1 transition-colors whitespace-nowrap ${
                          snap.timePreset === tp ? 'bg-white/20 text-white' : 'text-white/65 hover:bg-white/10'
                        }`}
                      >
                        <Icon className="w-3 h-3" /> {tp}
                      </button>
                    ))}
                  </div>
                  <div className="flex items-center gap-0.5">
                    {RADIO_STATIONS.map((st) => (
                      <button
                        key={st.id}
                        onClick={() => engineRef.current?.updateEngineSettings({ radioStation: st.id })}
                        className={`px-2.5 py-1 rounded text-[11px] font-medium transition-colors whitespace-nowrap ${
                          snap.radioStation === st.id ? 'bg-[#38a37f] text-white' : 'text-white/65 hover:bg-white/10'
                        }`}
                      >
                        {st.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Responsive Mobile Touch Controls */}
          {isTouch && (
            <>
              <div className="pointer-events-auto absolute top-[88px] left-3 px-2.5 py-1 rounded bg-[#12171a]/86 border border-white/12 text-[11px] text-white/85 tabular-nums">
                {snap.activeVehicle !== 'foot'
                  ? `${snap.speedKmh} km/h · Gear ${snap.gear}`
                  : `On Foot · ${snap.speedKmh} km/h`}
              </div>

              <div
                onPointerDown={handleJoyStart}
                onPointerMove={handleJoyMove}
                onPointerUp={handleJoyEnd}
                onPointerCancel={handleJoyEnd}
                className="pointer-events-auto absolute bottom-5 left-5 w-24 h-24 rounded-full bg-[#12171a]/70 border border-white/25 flex items-center justify-center touch-none"
              >
                <div
                  className="w-10 h-10 rounded-full bg-[#e0a92b]/85 border border-white/40 shadow-lg"
                  style={{ transform: `translate(${joyOffset.x}px, ${joyOffset.y}px)` }}
                />
              </div>

              <div className="pointer-events-auto absolute bottom-5 right-4 flex items-center gap-2">
                <button
                  onPointerDown={() => {
                    touchGasRef.current = true;
                    syncTouchEngine(1, touchSteerRef.current, touchBrakeRef.current);
                  }}
                  onPointerUp={() => {
                    touchGasRef.current = false;
                    syncTouchEngine(touchBrakeRef.current ? -1 : 0, touchSteerRef.current, touchBrakeRef.current);
                  }}
                  onPointerCancel={() => {
                    touchGasRef.current = false;
                    syncTouchEngine(0, touchSteerRef.current, touchBrakeRef.current);
                  }}
                  className="w-12 h-12 rounded-full bg-[#38a37f]/90 border border-white/25 text-white text-[11px] font-semibold"
                >
                  {snap.activeVehicle === 'foot' ? 'Run' : 'Gas'}
                </button>
                <button
                  onPointerDown={() => {
                    touchBrakeRef.current = true;
                    syncTouchEngine(-0.7, touchSteerRef.current, true);
                  }}
                  onPointerUp={() => {
                    touchBrakeRef.current = false;
                    syncTouchEngine(touchGasRef.current ? 1 : 0, touchSteerRef.current, false);
                  }}
                  onPointerCancel={() => {
                    touchBrakeRef.current = false;
                    syncTouchEngine(0, touchSteerRef.current, false);
                  }}
                  className="w-12 h-12 rounded-full bg-[#12171a]/88 border border-white/22 text-white text-[11px] font-semibold"
                >
                  Brake
                </button>
                <button
                  onClick={() => engineRef.current?.triggerTouchAction('horn')}
                  className="w-11 h-11 rounded-full bg-[#12171a]/88 border border-white/22 text-[#e0a92b] text-[10px] font-semibold"
                >
                  Horn
                </button>
                <button
                  onClick={() => engineRef.current?.triggerTouchAction('headlights')}
                  className={`w-11 h-11 rounded-full border text-[10px] font-semibold ${
                    snap.headlightsOn
                      ? 'bg-[#e0a92b]/25 border-[#e0a92b]/60 text-[#f6d070]'
                      : 'bg-[#12171a]/88 border-white/22 text-white/80'
                  }`}
                >
                  Light
                </button>
                {snap.activeVehicle === 'foot' ? (
                  <button
                    onClick={() => engineRef.current?.triggerJump()}
                    className="w-11 h-11 rounded-full bg-[#12171a]/88 border border-white/22 text-white text-[10px] font-semibold"
                  >
                    Jump
                  </button>
                ) : (
                  <button
                    onClick={() => engineRef.current?.triggerTouchAction('exit')}
                    className="w-11 h-11 rounded-full bg-[#12171a]/88 border border-white/22 text-white text-[10px] font-semibold"
                  >
                    Exit
                  </button>
                )}
              </div>
              <div className="pointer-events-auto absolute bottom-20 right-4 flex items-center gap-1.5">
                <button
                  onClick={() => engineRef.current?.quickDispatchAction()}
                  className="px-2.5 py-1 rounded bg-[#12171a]/88 border border-white/20 text-[#e0a92b] text-[10px] font-semibold whitespace-nowrap shrink-0"
                >
                  Job
                </button>
                <button
                  onClick={() => engineRef.current?.cycleCamera()}
                  className="px-2.5 py-1 rounded bg-[#12171a]/88 border border-white/20 text-white/85 text-[10px] font-semibold whitespace-nowrap shrink-0"
                >
                  Cam
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {/* GTA-Style Radial In-Vehicle Radio Station Wheel (R) */}
      {snap && snap.phase === 'playing' && !snap.modal && !snap.photoMode && radioWheelOpen && (
        <RadioWheel
          active={snap.radioStation}
          onSelect={(st) => engineRef.current?.updateEngineSettings({ radioStation: st })}
          onClose={() => setRadioWheelOpen(false)}
        />
      )}

      {/* GTA-Style Slow-Motion Radial Weapon Wheel (Tab / Q, Sandbox Mode only) */}
      {snap && snap.sandboxMode && snap.phase === 'playing' && !snap.modal && !snap.photoMode && weaponWheelOpen && (
        <WeaponWheel
          active={snap.activeWeapon}
          ammoPistol={snap.ammoPistol}
          ammoRifle={snap.ammoRifle}
          ammoGrenade={snap.ammoGrenade}
          onSelect={(w) => engineRef.current?.selectWeapon(w)}
          onClose={() => {
            setWeaponWheelOpen(false);
            engineRef.current?.setWeaponWheelOpen(false);
          }}
        />
      )}

      {/* Dynamic Expanding Over-the-Shoulder Aiming Reticle & Hit Marker (Sandbox Mode only) */}
      {snap &&
        snap.sandboxMode &&
        snap.phase === 'playing' &&
        !snap.modal &&
        !snap.photoMode &&
        !weaponWheelOpen &&
        (snap.aiming || (snap.activeVehicle === 'foot' && snap.activeWeapon !== 'unarmed')) && (
          <div className="fixed inset-0 z-20 pointer-events-none flex items-center justify-center">
            <div className="relative w-12 h-12 flex items-center justify-center">
              <span className="w-1 h-1 rounded-full bg-amber-300 shadow-[0_0_6px_rgba(251,191,36,0.9)]" />
              <span
                className="absolute w-0.5 h-2.5 bg-white/90"
                style={{ transform: `translateY(${-8 * snap.reticleSpread}px)` }}
              />
              <span
                className="absolute w-0.5 h-2.5 bg-white/90"
                style={{ transform: `translateY(${8 * snap.reticleSpread}px)` }}
              />
              <span
                className="absolute w-2.5 h-0.5 bg-white/90"
                style={{ transform: `translateX(${-8 * snap.reticleSpread}px)` }}
              />
              <span
                className="absolute w-2.5 h-0.5 bg-white/90"
                style={{ transform: `translateX(${8 * snap.reticleSpread}px)` }}
              />
              {snap.hitMarkerAlpha > 0.05 && (
                <div
                  className="absolute inset-0 flex items-center justify-center"
                  style={{ opacity: snap.hitMarkerAlpha }}
                >
                  <span
                    className="absolute w-5 h-0.5 rotate-45"
                    style={{ background: snap.hitMarkerKill ? '#ef4444' : '#ffffff' }}
                  />
                  <span
                    className="absolute w-5 h-0.5 -rotate-45"
                    style={{ background: snap.hitMarkerKill ? '#ef4444' : '#ffffff' }}
                  />
                </div>
              )}
            </div>
          </div>
        )}

      {/* Seamless Interior / ATM / Bench / Fire Escape Interact Prompt */}
      {snap && snap.phase === 'playing' && !snap.modal && !snap.photoMode && snap.seamlessPrompt && (
        <div className="fixed bottom-28 left-1/2 -translate-x-1/2 z-25 pointer-events-none">
          <div className="hud-glass px-4 py-2.5 rounded-xl border border-amber-400/50 text-center shadow-xl">
            <div className="text-xs font-bold text-white flex items-center justify-center gap-2">
              <span className="px-1.5 py-0.5 rounded bg-amber-400 text-[#0c1014] text-[10px] font-black">E</span>
              {snap.seamlessPrompt.label}
              {snap.seamlessPrompt.costInr ? (
                <span className="text-emerald-300 tabular-nums">₹{snap.seamlessPrompt.costInr}</span>
              ) : null}
            </div>
            <div className="text-[10px] text-white/75 mt-0.5">{snap.seamlessPrompt.sub}</div>
          </div>
        </div>
      )}

      {/* Vehicle Critical Fire Countdown Warning */}
      {snap && snap.phase === 'playing' && !snap.modal && snap.vehicleFireSec !== null && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-30 pointer-events-none">
          <div className="px-4 py-2 rounded-lg bg-red-600/90 border border-amber-300 text-white text-xs font-black tracking-wider uppercase shadow-2xl animate-pulse">
            ENGINE FIRE · BAIL OUT ({snap.vehicleFireSec.toFixed(1)}s)
          </div>
        </div>
      )}

      {/* Active Weapon Readout (Sandbox Mode only) & Status Buff Chips */}
      {snap &&
        snap.phase === 'playing' &&
        !snap.modal &&
        !snap.photoMode &&
        (snap.sandboxMode || snap.isOnRooftop || snap.chaiBuffSec > 0 || snap.chillAuraSec > 0 || snap.dancing) && (
        <div className="fixed top-[142px] right-3 z-20 pointer-events-none flex flex-col items-end gap-1">
          {(snap.sandboxMode || snap.isOnRooftop) && (
            <div className="hud-glass px-2.5 py-1 rounded-lg border border-white/15 flex items-center gap-2 text-[10px] text-white/90">
              {snap.sandboxMode && (
                <span className="font-semibold uppercase tracking-wider text-amber-300">
                  {snap.activeWeapon === 'unarmed'
                    ? 'Fists'
                    : snap.activeWeapon === 'pistol'
                      ? `9mm · ${snap.ammoPistol}`
                      : snap.activeWeapon === 'rifle'
                        ? `Rifle · ${snap.ammoRifle}`
                        : `Frag · ${snap.ammoGrenade}`}
                </span>
              )}
              {snap.sandboxMode && snap.isOnRooftop && <span className="text-white/40">|</span>}
              {snap.isOnRooftop && <span className="text-cyan-300 font-semibold">Vantage</span>}
            </div>
          )}
          {(snap.stuntMode || snap.turboAutoActive || snap.chaiBuffSec > 0 || snap.chillAuraSec > 0 || snap.dancing) && (
            <div className="flex items-center gap-1.5 flex-wrap justify-end">
              {snap.sandboxMode && snap.stuntMode && (
                <span className="px-2 py-0.5 rounded bg-pink-500/90 text-white text-[9px] font-black uppercase tracking-wider">
                  Stunt Mode
                </span>
              )}
              {snap.sandboxMode && snap.turboAutoActive && (
                <span className="px-2 py-0.5 rounded bg-amber-400 text-[#0c1014] text-[9px] font-black uppercase tracking-wider">
                  Turbo Auto
                </span>
              )}
              {snap.chaiBuffSec > 0 && (
                <span className="px-2 py-0.5 rounded bg-amber-500/90 text-[#0c1014] text-[9px] font-bold">
                  Chai Boost {snap.chaiBuffSec}s
                </span>
              )}
              {snap.chillAuraSec > 0 && (
                <span className="px-2 py-0.5 rounded bg-emerald-500/90 text-[#0c1014] text-[9px] font-bold">
                  Chill Aura {snap.chillAuraSec}s
                </span>
              )}
              {snap.dancing && (
                <span className="px-2 py-0.5 rounded bg-violet-500/90 text-white text-[9px] font-bold">
                  Bihu Vibe
                </span>
              )}
            </div>
          )}
        </div>
      )}

      {/* Stylized Comic-Book Floating Pop-Up Graphics ('SKRRRT!', 'CHAI BOOST!', 'AIR TIME!') */}
      {snap && snap.phase === 'playing' && !snap.modal && snap.comicPopup && (
        <div
          key={snap.comicPopup.id}
          className="fixed top-1/3 left-1/2 -translate-x-1/2 z-30 pointer-events-none select-none"
          style={{ transform: `translate(-50%, 0) rotate(${snap.comicPopup.angle}deg)` }}
        >
          <div
            className="font-display text-3xl sm:text-4xl font-black italic tracking-wide px-4 py-1"
            style={{
              color: snap.comicPopup.color,
              textShadow: '3px 3px 0 #090d12, -2px -2px 0 #090d12, 2px -2px 0 #090d12, -2px 2px 0 #090d12',
            }}
          >
            {snap.comicPopup.text}
          </div>
        </div>
      )}

      {/* Photo Mode Retro VHS / Pop-Art Viral Clip Filter Sheen */}
      {snap && snap.phase === 'playing' && snap.photoMode && (snap.photoFilter === 'vhs' || snap.photoFilter === 'pop_art') && (
        <div
          className="fixed inset-0 z-15 pointer-events-none"
          style={{
            background:
              snap.photoFilter === 'vhs'
                ? 'repeating-linear-gradient(0deg, rgba(255,255,255,0.05) 0px, rgba(255,255,255,0.05) 2px, transparent 2px, transparent 4px)'
                : 'radial-gradient(circle at 50% 50%, rgba(236,72,153,0.12) 0%, rgba(34,211,238,0.16) 100%)',
          }}
        />
      )}

      {/* Monsoon Rain-Droplet Screen Sheen (#32) */}
      {snap && snap.phase === 'playing' && snap.rainIntensity > 0.35 && (
        <div
          className="fixed inset-0 z-10 pointer-events-none"
          style={{
            background:
              'radial-gradient(circle at 18% 22%, rgba(224,242,254,0.16) 0%, transparent 9%), radial-gradient(circle at 78% 18%, rgba(224,242,254,0.14) 0%, transparent 11%), radial-gradient(circle at 32% 76%, rgba(224,242,254,0.12) 0%, transparent 10%), radial-gradient(circle at 82% 72%, rgba(224,242,254,0.15) 0%, transparent 12%)',
            opacity: Math.min(0.85, snap.rainIntensity),
          }}
        />
      )}

      {/* Photo Mode Studio Overlay */}
      {snap && snap.phase === 'playing' && snap.photoMode && (
        <div className="absolute inset-0 z-30 pointer-events-none">
          {!snap.photoHideUi && (
            <div className="pointer-events-none absolute top-5 right-5 px-3.5 py-2 rounded-lg bg-[#12171a]/80 border border-[#e0a92b]/45 shadow-lg text-right backdrop-blur-sm">
              <div className="text-[10px] font-semibold tracking-[0.18em] uppercase text-[#e0a92b]">
                Greetings from Pan Bazar
              </div>
              <div className="text-xs font-medium text-white/90">
                Guwahati · Assam — Lahe Lahe
              </div>
              {snap.currentRoadName && snap.currentRoadName !== 'Off-Road' && (
                <div className="text-[10px] text-white/60 mt-0.5">{snap.currentRoadName}</div>
              )}
            </div>
          )}
          {snap.photoHideUi ? (
            <button
              onClick={() => engineRef.current?.setPhotoOptions({ hideUi: false })}
              className="pointer-events-auto absolute bottom-4 right-4 px-3 py-1.5 rounded-lg bg-[#12171a]/75 hover:bg-[#12171a]/95 border border-white/15 text-xs text-white/80 flex items-center gap-1.5"
            >
              <Eye className="w-3.5 h-3.5" /> Show Controls (H)
            </button>
          ) : (
            <div className="pointer-events-auto absolute bottom-4 left-1/2 -translate-x-1/2 w-[min(94vw,680px)] bg-[#12171a]/92 border border-white/16 rounded-xl px-4 py-3 shadow-2xl space-y-2.5">
              <div className="flex items-center justify-between gap-4">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#e0a92b]">
                  <Aperture className="w-4 h-4" />
                  <span>Photo Mode · Drag to Orbit · Scroll to Zoom</span>
                </div>
                <button
                  onClick={() => engineRef.current?.togglePhotoMode(false)}
                  className="p-1.5 rounded-md text-white/65 hover:text-white hover:bg-white/10"
                  aria-label="Exit Photo Mode"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 flex-1 min-w-[180px]">
                  <label className="text-[11px] text-white/70 whitespace-nowrap tabular-nums">
                    FOV {snap.photoFov}°
                  </label>
                  <input
                    type="range"
                    min={28}
                    max={92}
                    step={1}
                    value={snap.photoFov}
                    onChange={(e) =>
                      engineRef.current?.setPhotoOptions({ fov: parseInt(e.target.value, 10) })
                    }
                    className="w-full accent-[#e0a92b]"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-1">
                  {PHOTO_FILTERS.map((pf) => (
                    <button
                      key={pf.id}
                      onClick={() => engineRef.current?.setPhotoOptions({ filter: pf.id })}
                      className={`px-2.5 py-1 rounded text-[11px] font-medium transition-colors whitespace-nowrap ${
                        snap.photoFilter === pf.id
                          ? 'bg-[#e0a92b] text-[#14191c]'
                          : 'bg-white/8 text-white/75 hover:bg-white/15'
                      }`}
                    >
                      {pf.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-1 border-t border-white/10">
                <button
                  onClick={() => engineRef.current?.setPhotoOptions({ hideUi: true })}
                  className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/18 text-xs font-medium text-white flex items-center gap-1.5 whitespace-nowrap"
                >
                  <EyeOff className="w-3.5 h-3.5" /> Hide UI (H)
                </button>
                <button
                  onClick={handleSnapPhoto}
                  className="px-4 py-1.5 rounded-lg bg-[#c83232] hover:bg-[#dc4040] text-xs font-semibold text-white flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" /> Snap PNG
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Pause & Settings Modal */}
      {snap && snap.phase === 'paused' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/62 pointer-events-auto">
          <div className="w-full max-w-sm max-h-[90vh] overflow-y-auto guwahati-scroll rounded-xl bg-[#13181b]/96 border border-white/15 p-6 text-center shadow-2xl">
            <h2 className="font-display text-2xl font-semibold mb-1">Paused</h2>
            <p className="text-xs text-white/55 mb-5 tabular-nums">
              {snap.district} · {snap.totalDistanceKm.toFixed(1)} km · Peak {snap.topSpeedKmh} km/h
            </p>
            <div className="flex flex-col gap-2">
              <button
                onClick={() => engineRef.current?.resumeGame()}
                className="w-full py-2.5 rounded-lg bg-[#c83232] hover:bg-[#dc4040] text-white font-semibold text-sm"
              >
                Resume
              </button>
              <button
                onClick={() => {
                  engineRef.current?.resumeGame();
                  engineRef.current?.setModal('map');
                }}
                className="w-full py-2.5 rounded-lg bg-white/10 hover:bg-white/18 text-white text-sm"
              >
                GPS City Map
              </button>
              <button
                onClick={() => {
                  engineRef.current?.resumeGame();
                  engineRef.current?.setModal('garage');
                }}
                className="w-full py-2.5 rounded-lg bg-white/10 hover:bg-white/18 text-white text-sm"
              >
                Vehicle Garage
              </button>
              <button
                onClick={() => engineRef.current?.toggleMute()}
                className="w-full py-2.5 rounded-lg bg-white/10 hover:bg-white/18 text-white text-sm"
              >
                Audio: {snap.muted ? 'Muted' : 'On'}
              </button>

              <div className="mt-2 pt-3 border-t border-white/10 text-left space-y-2.5">
                <div>
                  <label className="text-[11px] text-white/70 flex justify-between mb-1">
                    <span>Radio Volume</span>
                    <span className="tabular-nums text-[#e0a92b]">
                      {Math.round(snap.radioVolume * 100)}%
                    </span>
                  </label>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={snap.radioVolume}
                    onChange={(e) =>
                      engineRef.current?.updateEngineSettings({ radioVolume: parseFloat(e.target.value) })
                    }
                    className="w-full accent-[#e0a92b]"
                  />
                </div>
                <div>
                  <label className="text-[11px] text-white/70 flex justify-between mb-1">
                    <span>SFX Volume</span>
                    <span className="tabular-nums text-[#e0a92b]">
                      {Math.round(snap.sfxVolume * 100)}%
                    </span>
                  </label>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={snap.sfxVolume}
                    onChange={(e) =>
                      engineRef.current?.updateEngineSettings({ sfxVolume: parseFloat(e.target.value) })
                    }
                    className="w-full accent-[#e0a92b]"
                  />
                </div>
                <div>
                  <label className="text-[11px] text-white/70 flex justify-between mb-1">
                    <span>Mouse Sensitivity</span>
                    <span className="tabular-nums text-[#e0a92b]">
                      {snap.mouseSensitivity.toFixed(1)}×
                    </span>
                  </label>
                  <input
                    type="range"
                    min={0.3}
                    max={2.2}
                    step={0.1}
                    value={snap.mouseSensitivity}
                    onChange={(e) =>
                      engineRef.current?.updateEngineSettings({
                        mouseSensitivity: parseFloat(e.target.value),
                      })
                    }
                    className="w-full accent-[#e0a92b]"
                  />
                </div>
                <label className="flex items-center justify-between text-[11px] text-white/75">
                  <span>Mouse Gyro (Look without Drag · Y)</span>
                  <input
                    type="checkbox"
                    checked={snap.mouseGyro}
                    onChange={(e) =>
                      engineRef.current?.updateEngineSettings({ mouseGyro: e.target.checked })
                    }
                    className="accent-[#e0a92b]"
                  />
                </label>
                <label className="flex items-center justify-between text-[11px] text-white/75">
                  <span>Invert Y-Axis</span>
                  <input
                    type="checkbox"
                    checked={snap.invertY}
                    onChange={(e) =>
                      engineRef.current?.updateEngineSettings({ invertY: e.target.checked })
                    }
                    className="accent-[#e0a92b]"
                  />
                </label>
                <label className="flex items-center justify-between text-[11px] text-white/75">
                  <span>Dynamic Resolution Scaling</span>
                  <input
                    type="checkbox"
                    checked={snap.dynamicResScale}
                    onChange={(e) =>
                      engineRef.current?.updateEngineSettings({ dynamicResScale: e.target.checked })
                    }
                    className="accent-[#e0a92b]"
                  />
                </label>
                <label className="flex items-center justify-between text-[11px] text-white/75">
                  <span>Sandbox Chaos Mode (Stunts &amp; Weapons)</span>
                  <input
                    type="checkbox"
                    checked={Boolean(snap.sandboxMode)}
                    onChange={(e) => engineRef.current?.setSandboxMode(e.target.checked)}
                    className="accent-[#e0a92b]"
                  />
                </label>
                <div>
                  <div className="flex justify-between text-[11px] text-white/75 mb-1.5">
                    <span>Graphics Quality</span>
                    <span className="capitalize text-[#e0a92b]">{snap.graphicsQuality}</span>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(['low', 'medium', 'high'] as GraphicsQuality[]).map((q) => (
                      <button
                        key={q}
                        onClick={() => engineRef.current?.updateEngineSettings({ graphicsQuality: q })}
                        className={`py-1 rounded text-[11px] font-medium capitalize ${
                          snap.graphicsQuality === q
                            ? 'bg-[#e0a92b] text-[#14191c]'
                            : 'bg-white/10 text-white/70'
                        }`}
                      >
                        {q}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <div className="flex justify-between text-[11px] text-white/75 mb-1.5">
                    <span>Frame Rate</span>
                    <span className="capitalize text-[#e0a92b]">
                      {snap.frameRateLimit} ({FRAME_RATE_FPS[snap.frameRateLimit]} FPS)
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(['low', 'mid', 'high'] as FrameRateLimit[]).map((fr) => (
                      <button
                        key={fr}
                        onClick={() => engineRef.current?.updateEngineSettings({ frameRateLimit: fr })}
                        className={`py-1 rounded text-[11px] font-medium capitalize ${
                          snap.frameRateLimit === fr
                            ? 'bg-[#e0a92b] text-[#14191c]'
                            : 'bg-white/10 text-white/70'
                        }`}
                      >
                        {fr} · {FRAME_RATE_FPS[fr]}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-1.5 pt-2 border-t border-white/10">
                  <button
                    onClick={() => {
                      setConfirmReset(false);
                      engineRef.current?.unstuckToNearestRoad();
                    }}
                    className="py-1.5 rounded bg-white/10 hover:bg-white/18 text-[11px] font-medium text-white"
                  >
                    Unstuck to Road
                  </button>
                  <button
                    onClick={() => {
                      if (!confirmReset) {
                        setConfirmReset(true);
                      } else {
                        setConfirmReset(false);
                        engineRef.current?.resetProgress();
                      }
                    }}
                    className={`py-1.5 rounded text-[11px] font-semibold transition-colors ${
                      confirmReset
                        ? 'bg-[#c83232] text-white'
                        : 'bg-white/10 hover:bg-[#c83232]/30 text-[#f08b84]'
                    }`}
                  >
                    {confirmReset ? 'Confirm Reset?' : 'Reset Drive'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Garage, City Passport & Interactive GPS Map Modals (Lazy-Loaded Chunk) */}
      {snap && snap.modal && (
        <Suspense fallback={null}>
          <GameModals
            snap={snap}
            onClose={() => engineRef.current?.setModal(null)}
            onSelectVehicle={(vid) => engineRef.current?.switchVehicle(vid)}
            onSelectVehicleColor={(vid, hex) => engineRef.current?.setVehicleColor(vid, hex)}
            onSetWaypoint={(x, z, label) => engineRef.current?.setCustomWaypoint(x, z, label)}
            onClearWaypoint={() => engineRef.current?.clearWaypoint()}
            onRepairRefuel={() => engineRef.current?.repairAndRefuelInGarage()}
            onAcceptContract={(id) => engineRef.current?.acceptContract(id)}
            onCancelContract={() => engineRef.current?.cancelContract()}
            onRefreshContracts={() => engineRef.current?.refreshContractOffers()}
            onEnterLandmark={(id) => engineRef.current?.enterLandmarkDirect(id)}
            onExitLandmark={() => engineRef.current?.exitLandmarkNow()}
            onWashVehicle={() => engineRef.current?.washVehicle()}
            onBuyUpgrade={(k) => engineRef.current?.buyGarageUpgrade(k)}
            onSetEventPreset={(p) => engineRef.current?.setEventPreset(p)}
            onSetGraphicsPreset={(p) => engineRef.current?.setGraphicsPreset(p)}
            onToggleColorblindMinimap={(on) => engineRef.current?.setColorblindMinimap(on)}
            onToggleTouchWheel={(on) => engineRef.current?.setTouchWheelMode(on)}
            onStartQuickMission={(id) => engineRef.current?.startQuickMission(id)}
          />
        </Suspense>
      )}

      {/* Performance Debug Menu (~ key) */}
      {debugOpen && snap?.debugStats && (
        <div className="fixed bottom-48 left-3.5 z-[60] pointer-events-none select-none rounded-md bg-black/75 border border-emerald-400/35 px-3 py-2 font-mono text-[11px] leading-snug text-emerald-200 backdrop-blur-sm shadow-lg">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-emerald-400 mb-1">
            Perf Monitor (~)
          </div>
          <div className="flex justify-between gap-4">
            <span className="text-white/65">FPS</span>
            <span className="font-bold text-white">{snap.debugStats.fps}</span>
          </div>
          <div className="flex justify-between gap-4">
            <span className="text-white/65">Draw Calls</span>
            <span className="font-bold text-white">{snap.debugStats.drawCalls}</span>
          </div>
          <div className="flex justify-between gap-4">
            <span className="text-white/65">Triangles</span>
            <span className="font-bold text-white">{snap.debugStats.triangles.toLocaleString()}</span>
          </div>
          <div className="flex justify-between gap-4">
            <span className="text-white/65">Active Chunks</span>
            <span className="font-bold text-white">{snap.debugStats.activeChunks}</span>
          </div>
        </div>
      )}

      {/* Smooth GTA-style fade transition overlay when entering/exiting landmarks */}
      {snap && snap.portalFadeAlpha > 0.005 && (
        <div
          className="fixed inset-0 z-50 bg-black pointer-events-none"
          style={{ opacity: snap.portalFadeAlpha }}
        />
      )}
    </div>
  );
}
