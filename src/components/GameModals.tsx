import { useEffect, useState } from 'react';
import {
  X,
  Car,
  Check,
  MapPin,
  Lock,
  Fuel,
  Utensils,
  Footprints,
  Compass,
  Wrench,
  PackageCheck,
  RefreshCw,
} from 'lucide-react';
import {
  DrivetrainKind,
  HudSnapshot,
  VEHICLE_CATALOG,
  VEHICLE_ORDER,
  VehicleCategory,
  VehicleId,
} from '../game/types';
import { TERMINAL_CAPS } from '../game/cityGraph';
import { USE_OLD_WORLD } from '../game/projection';
import { PAN_BAZAR_PASSPORT_ZONES } from '../game/guwahatiLandmarksPlus';
import { ALL_GUWAHATI_DISTRICTS } from '../game/missions';
import { DistrictMapCanvas, MapPinFilter } from './Minimap';
import {
  GARAGE_UPGRADE_CATALOG,
  GarageUpgrades,
  getDailyChallenge,
  QUICK_MISSIONS,
  TROPHY_SHELF,
} from '../game/guwahatiQuestsAndUpgrades';

type MapModalTab = 'map' | 'events' | 'upgrades' | 'trophies' | 'landmarks';

const MAP_PIN_FILTERS: Array<{ id: MapPinFilter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'heritage', label: 'Heritage' },
  { id: 'market', label: 'Markets' },
  { id: 'food', label: 'Food & Cafes' },
  { id: 'tea_estate', label: 'Tea Estates' },
  { id: 'shop', label: 'Shops' },
];

interface GameModalsProps {
  snap: HudSnapshot;
  onClose: () => void;
  onSelectVehicle: (vid: VehicleId) => void;
  onSelectVehicleColor: (vid: VehicleId, hex: string) => void;
  onSetWaypoint: (x: number, z: number, label?: string) => void;
  onClearWaypoint: () => void;
  onRepairRefuel: () => void;
  onAcceptContract: (offerId: string) => void;
  onCancelContract: () => void;
  onRefreshContracts: () => void;
  onEnterLandmark?: (id: HudSnapshot['portalLocations'][number]['id']) => void;
  onExitLandmark?: () => void;
  onWashVehicle?: () => void;
  onBuyUpgrade?: (key: keyof GarageUpgrades) => void;
  onSetEventPreset?: (p: 'normal' | 'durga_puja' | 'book_fair') => void;
  onSetGraphicsPreset?: (p: 'low' | 'balanced' | 'high' | 'ultra') => void;
  onToggleColorblindMinimap?: (on: boolean) => void;
  onToggleTouchWheel?: (on: boolean) => void;
  onStartQuickMission?: (id: 'tea_run' | 'night_rush' | 'medical_drop' | 'slalom_test') => void;
}

const GARAGE_TABS: Array<{ id: Exclude<VehicleCategory, 'walk'>; label: string }> = [
  { id: 'cars', label: 'Cars (10)' },
  { id: 'bikes', label: 'Bikes & Cycle (6)' },
  { id: 'rickshaws', label: 'Auto, Toto & Rickshaws (3)' },
];

function drivetrainLabel(dt: DrivetrainKind): string {
  switch (dt) {
    case 'fwd':
      return 'FWD';
    case 'rwd':
      return 'RWD';
    case 'awd':
      return '4WD';
    case 'ev':
      return 'Electric';
    case '2wheel':
      return '2-Wheel';
    case '3wheel':
      return '3-Wheel';
    case 'pedal':
      return 'Manual';
    default:
      return 'Walk';
  }
}

export function GameModals({
  snap,
  onClose,
  onSelectVehicle,
  onSelectVehicleColor,
  onSetWaypoint,
  onClearWaypoint,
  onRepairRefuel,
  onAcceptContract,
  onCancelContract,
  onRefreshContracts,
  onEnterLandmark,
  onExitLandmark,
  onWashVehicle,
  onBuyUpgrade,
  onSetEventPreset,
  onSetGraphicsPreset,
  onToggleColorblindMinimap,
  onToggleTouchWheel,
  onStartQuickMission,
}: GameModalsProps) {
  const [tab, setTab] = useState<Exclude<VehicleCategory, 'walk'>>('cars');
  const [mapTab, setMapTab] = useState<MapModalTab>('map');
  const [pinFilter, setPinFilter] = useState<MapPinFilter>('all');
  const [showReceipts, setShowReceipts] = useState(false);
  const daily = getDailyChallenge();

  useEffect(() => {
    if (snap.modal === 'garage') {
      const cat = VEHICLE_CATALOG[snap.activeVehicle].category;
      setTab(cat === 'walk' ? 'cars' : cat);
    }
  }, [snap.modal, snap.activeVehicle]);

  if (!snap.modal) return null;

  const panelClass =
    'w-full max-w-3xl max-h-[88vh] flex flex-col rounded-xl bg-[#13181b]/96 border border-white/15 text-[#f4efe6] shadow-2xl overflow-hidden';

  if (snap.modal === 'garage') {
    const visibleVehicles = VEHICLE_ORDER.filter((vid) => VEHICLE_CATALOG[vid].category === tab);
    const needsService = snap.fuelPct < 98 || snap.damagePct > 2;

    return (
      <div className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-black/65 pointer-events-auto">
        <div className={panelClass}>
          <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 border-b border-white/10">
            <div>
              <div className="text-xs text-[#e0a92b] mb-0.5 tabular-nums">
                {snap.lifestyleLabel} · ₹{snap.moneyInr} · Fuel {snap.fuelPct}% · Health {100 - snap.damagePct}% · Peak {snap.topSpeedKmh} km/h
              </div>
              <h2 className="font-display text-2xl font-semibold flex items-center gap-2">
                <Car className="w-5 h-5 text-[#e0a92b]" />
                Vehicle Garage
              </h2>
            </div>
            <div className="flex items-center gap-2">
              {needsService && (
                <button
                  onClick={onRepairRefuel}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#2f6f5e] hover:bg-[#388470] text-white flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 tabular-nums"
                >
                  <Wrench className="w-3.5 h-3.5" />
                  {snap.moneyInr >= 80 ? 'Service & Refuel · ₹80' : 'Courtesy Rescue'}
                </button>
              )}
              {snap.activeVehicle !== 'foot' && (
                <button
                  onClick={() => onSelectVehicle('foot')}
                  className="px-3 py-1.5 rounded-lg text-xs font-medium bg-white/10 hover:bg-white/18 text-white/90 flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
                >
                  <Footprints className="w-3.5 h-3.5" /> On Foot
                </button>
              )}
              <button
                onClick={onClose}
                className="p-2 rounded-lg text-white/60 hover:text-white hover:bg-white/10 transition-colors"
                aria-label="Close garage"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          <div className="px-5 pt-3 pb-2 border-b border-white/10 flex flex-wrap items-center gap-1.5">
            {GARAGE_TABS.map((t) => (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                  tab === t.id
                    ? 'bg-[#e0a92b] text-[#13181b]'
                    : 'bg-white/[0.05] text-white/70 hover:bg-white/10 hover:text-white'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="p-5 overflow-y-auto guwahati-scroll space-y-2.5">
            {visibleVehicles.map((vid) => {
              const spec = VEHICLE_CATALOG[vid];
              const active = snap.activeVehicle === vid;
              const selectedHex = snap.vehicleColors?.[vid] ?? spec.colorSwatches[0] ?? spec.accentHex;
              return (
                <div
                  key={vid}
                  className={`flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-xl border ${
                    active ? 'bg-[#e0a92b]/12 border-[#e0a92b]/50' : 'bg-white/[0.03] border-white/10'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <span
                        className="w-3 h-3 rounded-sm shrink-0 border border-white/25"
                        style={{ backgroundColor: selectedHex }}
                      />
                      <h3 className="text-base font-semibold">{spec.name}</h3>
                      <span className="text-xs text-white/50">· {spec.assameseNote}</span>
                    </div>
                    <p className="text-xs text-white/65 mt-1 leading-relaxed">{spec.description}</p>
                    <div className="flex flex-wrap items-center justify-between gap-3 mt-2.5">
                      <div className="flex items-center gap-2.5 text-[11px] text-white/55 tabular-nums">
                        <span>Top {Math.round(spec.maxSpeed * 3.6)} km/h</span>
                        <span aria-hidden="true">·</span>
                        <span>{drivetrainLabel(spec.drivetrain)}</span>
                        <span aria-hidden="true">·</span>
                        <span>{spec.gearCount} {spec.gearCount === 1 ? 'Gear' : 'Gears'}</span>
                        <span aria-hidden="true">·</span>
                        <span>{spec.massKg} kg</span>
                      </div>
                      <div className="flex items-center gap-1.5" role="group" aria-label={`Paint options for ${spec.name}`}>
                        {spec.colorSwatches.map((hex) => {
                          const isChosen = selectedHex.toLowerCase() === hex.toLowerCase();
                          return (
                            <button
                              key={hex}
                              type="button"
                              onClick={() => onSelectVehicleColor(vid, hex)}
                              className={`w-4 h-4 rounded-sm border transition-transform ${
                                isChosen
                                  ? 'border-white scale-110 ring-1 ring-[#e0a92b]'
                                  : 'border-white/25 hover:scale-105'
                              }`}
                              style={{ backgroundColor: hex }}
                              title={`Paint ${hex}`}
                              aria-label={`Select color ${hex}`}
                            />
                          );
                        })}
                      </div>
                    </div>
                  </div>
                  <div className="shrink-0">
                    {active ? (
                      <span className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-[#2f6f5e] text-white whitespace-nowrap shrink-0">
                        <Check className="w-3.5 h-3.5" /> Active
                      </span>
                    ) : (
                      <button
                        onClick={() => onSelectVehicle(vid)}
                        className="px-4 py-2 rounded-lg text-xs font-semibold bg-[#c83232] hover:bg-[#dc4040] text-white transition-colors whitespace-nowrap shrink-0"
                      >
                        Drive
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  if (snap.modal === 'passport') {
    return (
      <div className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-black/68 pointer-events-auto">
        <div className={panelClass}>
          <div className="flex items-center justify-between px-6 py-4 border-b border-white/10">
            <div>
              <div className="text-xs text-[#e0a92b] mb-0.5 tabular-nums">
                Wallet ₹{snap.moneyInr} · {snap.discoveredDistricts.length}/{snap.totalDistrictCount} Districts · {snap.totalFaresDone} Jobs · Speed Trap {snap.bestSpeedTrapKmh} km/h
              </div>
              <h2 className="font-display text-2xl font-semibold flex items-center gap-2">
                <Compass className="w-5 h-5 text-[#e0a92b]" />
                Guwahati Dispatch &amp; City Passport
              </h2>
            </div>
            <button
              onClick={onClose}
              className="p-2 rounded-lg text-white/60 hover:text-white hover:bg-white/10 transition-colors"
              aria-label="Close passport"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="p-5 overflow-y-auto guwahati-scroll space-y-5">
            {/* Dispatch & Delivery Contracts */}
            <div>
              <div className="flex items-center justify-between mb-2.5">
                <div className="text-xs font-semibold text-[#e0a92b] flex items-center gap-1.5">
                  <PackageCheck className="w-4 h-4" />
                  <span>Guwahati Fares &amp; Tea-Express Contracts</span>
                </div>
                {!snap.activeContract && (
                  <button
                    onClick={onRefreshContracts}
                    className="px-2.5 py-1 rounded-md bg-white/10 hover:bg-white/18 text-[11px] font-medium text-white/85 flex items-center gap-1 whitespace-nowrap shrink-0"
                  >
                    <RefreshCw className="w-3 h-3" /> Refresh Offers
                  </button>
                )}
              </div>

              {snap.activeContract ? (
                <div className="p-4 rounded-xl border border-[#2fd88d]/45 bg-[#2fd88d]/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-semibold text-[#2fd88d]">
                      {snap.activeContract.stage === 'to_pickup' ? 'ACTIVE · Head to Pickup' : 'IN TRANSIT · Deliver to Drop-off'}
                    </div>
                    <div className="text-base font-semibold mt-0.5">{snap.activeContract.title}</div>
                    <div className="text-xs text-white/70 mt-1 tabular-nums">
                      Client: {snap.activeContract.clientName} · {snap.activeContract.pickupLabel} → {snap.activeContract.dropLabel}
                    </div>
                    <div className="text-xs text-[#e0a92b] mt-1 tabular-nums">
                      Base ₹{snap.activeContract.rewardInr} + Clean Drive Bonus ₹{snap.activeContract.cleanBonusInr}
                    </div>
                  </div>
                  <button
                    onClick={onCancelContract}
                    className="px-3.5 py-2 rounded-lg bg-[#c83232]/85 hover:bg-[#dc4040] text-xs font-semibold text-white whitespace-nowrap shrink-0"
                  >
                    Cancel Job
                  </button>
                </div>
              ) : (
                <div className="space-y-2">
                  {snap.availableOffers.map((offer) => (
                    <div
                      key={offer.id}
                      className="p-3.5 rounded-xl border border-white/10 bg-white/[0.03] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-semibold text-[#f8f2e4]">{offer.title}</span>
                          <span className="text-[11px] text-[#2fd88d] font-semibold tabular-nums">₹{offer.rewardInr}</span>
                        </div>
                        <div className="text-xs text-white/65 mt-0.5 truncate">
                          {offer.clientName} · {offer.pickupLabel} → {offer.dropLabel}
                        </div>
                        <div className="text-[11px] text-white/50 mt-0.5 tabular-nums">
                          Route {(offer.distanceM / 1000).toFixed(2)} km · Clean bonus up to ₹{Math.round(offer.rewardInr * 0.25)}
                        </div>
                      </div>
                      <button
                        onClick={() => onAcceptContract(offer.id)}
                        className="px-4 py-2 rounded-lg bg-[#e0a92b] hover:bg-[#ebb942] text-[#13181b] text-xs font-bold whitespace-nowrap shrink-0"
                      >
                        Accept Fare
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Guwahati Explorer Passport (7 real Pan Bazar zones in active OSM world) */}
            {(() => {
              const zones = USE_OLD_WORLD
                ? ALL_GUWAHATI_DISTRICTS
                : PAN_BAZAR_PASSPORT_ZONES;
              return (
                <div className="pt-4 border-t border-white/10">
                  <div className="flex items-center justify-between mb-2.5">
                    <div className="text-xs font-semibold text-[#e0a92b]">
                      City Explorer Stamps ({snap.discoveredDistricts.length} / {zones.length})
                    </div>
                    <span className="text-[11px] text-white/55">Drive into each zone to earn its stamp &amp; bonus</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {zones.map((dist) => {
                      const unlocked = snap.discoveredDistricts.includes(dist.id);
                      return (
                        <div
                          key={dist.id}
                          className={`p-3 rounded-lg border flex items-start justify-between gap-3 ${
                            unlocked
                              ? 'border-[#2fd88d]/35 bg-[#2fd88d]/8'
                              : 'border-white/10 bg-white/[0.02] opacity-75'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-[#f8f2e4] flex items-center gap-1.5">
                              {unlocked && <Check className="w-3.5 h-3.5 text-[#2fd88d] shrink-0" />}
                              <span className="truncate">{dist.id}</span>
                            </div>
                            <div className="text-[11px] text-white/55 mt-0.5 leading-snug">{dist.tagline}</div>
                          </div>
                          <span
                            className={`text-[11px] font-semibold tabular-nums shrink-0 ${
                              unlocked ? 'text-[#2fd88d]' : 'text-[#e0a92b]'
                            }`}
                          >
                            {unlocked ? 'Visited' : `+₹${dist.bonusInr}`}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })()}
          </div>
        </div>
      </div>
    );
  }

  if (snap.modal === 'map') {
    const MAP_TABS: Array<{ id: MapModalTab; label: string }> = [
      { id: 'map', label: 'Map' },
      { id: 'events', label: 'Events' },
      { id: 'upgrades', label: 'Upgrades' },
      { id: 'trophies', label: `Trophies (${snap.unlockedTrophies?.length ?? 0})` },
      { id: 'landmarks', label: 'Landmarks' },
    ];
    return (
      <div className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-black/68 pointer-events-auto">
        <div className={panelClass}>
          <div className="flex items-center justify-between px-6 py-4 border-b border-white/10">
            <div>
              <div className="text-xs text-[#e0a92b] mb-0.5 tabular-nums">
                {snap.district} · Distance {snap.totalDistanceKm.toFixed(1)} km · Peak {snap.topSpeedKmh} km/h
              </div>
              <h2 className="font-display text-2xl font-semibold flex items-center gap-2">
                <MapPin className="w-5 h-5 text-[#e0a92b]" />
                Guwahati GPS &amp; City Hub
              </h2>
            </div>
            <button
              onClick={onClose}
              className="p-2 rounded-lg text-white/60 hover:text-white hover:bg-white/10 transition-colors"
              aria-label="Close map"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="px-5 pt-3 pb-2 border-b border-white/10 flex flex-wrap items-center gap-1.5">
            {MAP_TABS.map((t) => (
              <button
                key={t.id}
                onClick={() => setMapTab(t.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                  mapTab === t.id
                    ? 'bg-[#e0a92b] text-[#13181b]'
                    : 'bg-white/[0.05] text-white/70 hover:bg-white/10 hover:text-white'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="p-5 overflow-y-auto guwahati-scroll space-y-4">
            {mapTab === 'map' && (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1">
                    {MAP_PIN_FILTERS.map((f) => (
                      <button
                        key={f.id}
                        onClick={() => setPinFilter(f.id)}
                        className={`px-2.5 py-1 rounded text-[11px] font-medium border transition-colors whitespace-nowrap ${
                          pinFilter === f.id
                            ? 'bg-[#2f6f5e] text-white border-[#6ee7b7]/50'
                            : 'bg-white/[0.04] text-white/70 border-white/10 hover:bg-white/10'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                  {snap.customWaypoint && !snap.activeContract && (
                    <button
                      onClick={onClearWaypoint}
                      className="px-2.5 py-1 rounded bg-white/10 hover:bg-white/20 text-[#f4c44e] text-[11px] font-medium whitespace-nowrap shrink-0"
                    >
                      Clear Waypoint
                    </button>
                  )}
                </div>

                <DistrictMapCanvas
                  playerX={snap.playerX}
                  playerZ={snap.playerZ}
                  customWaypoint={snap.customWaypoint}
                  routePoints={snap.routePoints}
                  parkedVehiclePos={snap.parkedVehiclePos}
                  lockedExits={snap.lockedExits}
                  landmarkPins={snap.landmarkPins}
                  railTrackPoints={snap.railTrackPoints}
                  railTrains={snap.railTrains}
                  colorblind={snap.colorblindMinimap}
                  pinFilter={pinFilter}
                  onPickWaypoint={(x, z) => onSetWaypoint(x, z, 'GPS Pin')}
                />

                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-white/65">
                  <div className="flex flex-wrap items-center gap-2.5 text-[11px]">
                    <span>Click road for GPS · Scroll to zoom · Drag to pan</span>
                    <span aria-hidden="true">·</span>
                    <span className="text-[#cbd5e1]">━ NFR Rail</span>
                    <span aria-hidden="true">·</span>
                    <span className="text-[#4ade80]">● Tea</span>
                    <span aria-hidden="true">·</span>
                    <span className="text-[#fb923c]">◆ Markets</span>
                    <span aria-hidden="true">·</span>
                    <span className="text-[#f87171]">● Food</span>
                    <span aria-hidden="true">·</span>
                    <span className="text-[#60a5fa]">■ Books/Shops</span>
                    <span aria-hidden="true">·</span>
                    <span className="text-[#fbbf24]">■ Heritage</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {onWashVehicle && (
                      <button
                        onClick={onWashVehicle}
                        className="px-2.5 py-1 rounded-md bg-sky-500/20 hover:bg-sky-500/35 border border-sky-400/30 text-sky-200 text-[11px] font-medium whitespace-nowrap"
                      >
                        Wash ({Math.round((snap.mudLevel ?? 0) * 100)}% mud)
                      </button>
                    )}
                    <button
                      onClick={() => setShowReceipts((v) => !v)}
                      className="px-2.5 py-1 rounded-md bg-white/10 hover:bg-white/20 text-white/85 text-[11px] font-medium whitespace-nowrap"
                    >
                      {showReceipts ? 'Hide Receipts' : `Receipts (${snap.receiptLog?.length ?? 0})`}
                    </button>
                    <button
                      onClick={() => onToggleColorblindMinimap?.(!snap.colorblindMinimap)}
                      className={`px-2.5 py-1 rounded-md border text-[11px] font-medium whitespace-nowrap ${
                        snap.colorblindMinimap
                          ? 'bg-amber-300 text-black border-amber-300 font-semibold'
                          : 'bg-white/5 text-white/75 border-white/15'
                      }`}
                    >
                      High-Contrast
                    </button>
                  </div>
                </div>

                {snap.visitedSpots && (
                  <div className="flex flex-wrap items-center gap-2.5 text-[11px] font-medium text-[#fde68a] tabular-nums pt-1 border-t border-white/10">
                    <span>Visited: {snap.visitedSpots.length}/{snap.landmarkPins?.length ?? 38}</span>
                    <span>·</span>
                    <span>Book Lane: {snap.bookLaneProgress ?? 0}/4</span>
                    <span>·</span>
                    <span>Food Crawl: {snap.foodCrawlProgress ?? 0}/4</span>
                    <span>·</span>
                    <span>Gamusa: {snap.gamusaCollected?.length ?? 0}/10</span>
                    <span>·</span>
                    <span>Ghats: {snap.sunriseGhatsSnapped?.length ?? 0}/3</span>
                  </div>
                )}

                {showReceipts && (
                  <div className="pt-2 border-t border-white/10 max-h-36 overflow-y-auto space-y-1 text-[11px]">
                    {(snap.receiptLog ?? []).length === 0 ? (
                      <div className="text-white/50">No Fuel, Chai or Bonus receipts yet.</div>
                    ) : (
                      (snap.receiptLog ?? []).map((r) => (
                        <div key={r.id} className="flex items-center justify-between text-white/80 tabular-nums">
                          <span>{r.timeLabel} · {r.label}</span>
                          <span className={r.amountInr >= 0 ? 'text-emerald-300 font-semibold' : 'text-rose-300 font-semibold'}>
                            {r.amountInr >= 0 ? `+₹${r.amountInr}` : `-₹${Math.abs(r.amountInr)}`}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </>
            )}

            {mapTab === 'events' && (
              <div className="space-y-4 text-xs">
                <div className="p-3.5 rounded-xl bg-white/[0.04] border border-white/10 space-y-2">
                  <div className="flex items-center justify-between text-[#fde047] font-semibold">
                    <span>Daily Drive: {daily.label}</span>
                    <span className="text-emerald-300 tabular-nums">Fuel ₹{snap.fuelPriceInr ?? 97.4}/L</span>
                  </div>
                  <div className="text-white/70">{daily.goal}</div>
                </div>

                <div className="space-y-2">
                  <div className="text-xs font-semibold text-[#e0a92b]">Guwahati Courier &amp; Timed Runs</div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {QUICK_MISSIONS.map((m) => (
                      <div
                        key={m.id}
                        className="p-3 rounded-xl bg-white/[0.03] border border-white/10 flex flex-col justify-between gap-2"
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-[#f8f2e4]">{m.label}</span>
                            <span className="text-[#2fd88d] font-semibold tabular-nums">₹{m.rewardInr}</span>
                          </div>
                          <div className="text-[11px] text-white/60 mt-1">
                            {m.pickupLabel} → {m.dropLabel}
                          </div>
                          <div className="text-[10px] text-amber-200/80 mt-1 tabular-nums">
                            {m.timeLimitSec}s limit{m.fragile ? ' · Fragile cargo' : ''}
                          </div>
                        </div>
                        <button
                          onClick={() => onStartQuickMission?.(m.id)}
                          className="w-full py-1.5 rounded-lg bg-[#2f6f5e] hover:bg-[#388470] text-white text-[11px] font-semibold"
                        >
                          Start Run
                        </button>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="pt-3 border-t border-white/10 space-y-2">
                  <div className="text-xs font-semibold text-[#e0a92b]">City Festival &amp; Crowd Events</div>
                  <div className="flex flex-wrap gap-2">
                    {(['normal', 'durga_puja', 'book_fair'] as const).map((ev) => (
                      <button
                        key={ev}
                        onClick={() => onSetEventPreset?.(ev)}
                        className={`px-3 py-1.5 rounded-lg border text-xs ${
                          (snap.eventPreset ?? 'normal') === ev
                            ? 'bg-[#e0a92b] text-black border-[#e0a92b] font-semibold'
                            : 'bg-white/5 text-white/80 border-white/15 hover:bg-white/10'
                        }`}
                      >
                        {ev === 'normal' ? 'Normal Day' : ev === 'durga_puja' ? 'Durga Puja Pandals' : 'Guwahati Book Fair'}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {mapTab === 'upgrades' && (
              <div className="space-y-4 text-xs">
                <div>
                  <div className="text-xs font-semibold text-[#e0a92b] mb-2">
                    Garage Upgrades · Wallet ₹{snap.moneyInr.toLocaleString('en-IN')}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {GARAGE_UPGRADE_CATALOG.map((u) => {
                      const owned = Boolean(snap.garageUpgrades?.[u.key]);
                      return (
                        <button
                          key={u.key}
                          disabled={owned}
                          onClick={() => onBuyUpgrade?.(u.key)}
                          className={`p-3 rounded-xl text-left border transition-colors ${
                            owned
                              ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-200'
                              : 'bg-white/[0.03] hover:bg-white/[0.08] border-white/12 text-white/90'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold">{u.label}</span>
                            <span className="tabular-nums font-semibold">
                              {owned ? 'Installed' : `₹${u.costInr}`}
                            </span>
                          </div>
                          <div className="text-[11px] text-white/60 mt-1">{u.desc}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="pt-3 border-t border-white/10 space-y-2">
                  <div className="text-xs font-semibold text-[#e0a92b]">Graphics &amp; Display Presets</div>
                  <div className="flex flex-wrap items-center gap-2">
                    {(['low', 'balanced', 'high', 'ultra'] as const).map((gp) => (
                      <button
                        key={gp}
                        onClick={() => onSetGraphicsPreset?.(gp)}
                        className={`px-3 py-1.5 rounded-lg border text-[11px] uppercase ${
                          (snap.graphicsPreset ?? 'balanced') === gp
                            ? 'bg-sky-400 text-black border-sky-400 font-semibold'
                            : 'bg-white/5 text-white/75 border-white/15 hover:bg-white/10'
                        }`}
                      >
                        {gp}
                      </button>
                    ))}
                    <button
                      onClick={() => onToggleTouchWheel?.(!snap.touchWheelMode)}
                      className={`px-3 py-1.5 rounded-lg border text-[11px] ${
                        snap.touchWheelMode ? 'bg-emerald-300 text-black border-emerald-300 font-semibold' : 'bg-white/5 text-white/75 border-white/15'
                      }`}
                    >
                      Touch Wheel {snap.touchWheelMode ? 'ON' : 'OFF'}
                    </button>
                  </div>
                </div>
              </div>
            )}

            {mapTab === 'trophies' && (
              <div className="space-y-3 text-xs">
                <div className="text-xs font-semibold text-[#e0a92b]">
                  Trophy Shelf ({snap.unlockedTrophies?.length ?? 0} / {TROPHY_SHELF.length})
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {TROPHY_SHELF.map((tr) => {
                    const won = (snap.unlockedTrophies ?? []).includes(tr.id);
                    return (
                      <div
                        key={tr.id}
                        className={`p-3 rounded-xl border ${
                          won
                            ? 'bg-amber-400/18 border-amber-300/55 text-amber-100'
                            : 'bg-white/[0.02] border-white/10 text-white/50'
                        }`}
                      >
                        <div className="font-semibold text-xs">
                          {won ? '★ ' : ''}{tr.label}
                        </div>
                        <div className="text-[11px] opacity-80 mt-0.5">{tr.desc}</div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {mapTab === 'landmarks' && (
              <div className="space-y-4 text-xs">
                {snap.portalLocations.length > 0 && (
                  <div>
                    <div className="text-xs font-semibold text-[#e0a92b] mb-2 flex items-center justify-between gap-2">
                      <span>Guwahati Landmark Gates</span>
                      {snap.activeInterior && onExitLandmark && (
                        <button
                          onClick={onExitLandmark}
                          className="px-2.5 py-1 rounded bg-[#2f6f5e] hover:bg-[#388470] text-white text-[11px] font-medium"
                        >
                          Exit to Pan Bazar
                        </button>
                      )}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {snap.portalLocations.map((pl) => (
                        <div
                          key={pl.id}
                          className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-white/5 border border-white/10"
                        >
                          <span className="text-xs font-medium text-[#f8f2e4] truncate">{pl.name}</span>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              onClick={() => onSetWaypoint(pl.x, pl.z, `${pl.name} Gate`)}
                              className="px-2 py-1 rounded bg-white/10 hover:bg-white/20 text-[11px] text-white/85"
                            >
                              GPS
                            </button>
                            {onEnterLandmark && (
                              <button
                                onClick={() => onEnterLandmark(pl.id)}
                                className="px-2.5 py-1 rounded bg-[#e0a92b] hover:bg-[#f0ba3b] text-[11px] font-semibold text-[#14191c]"
                              >
                                Enter
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {USE_OLD_WORLD && (
                  <div className="pt-3 border-t border-white/10">
                    <div className="text-xs font-semibold text-[#e0a92b] mb-2 flex items-center gap-1.5">
                      <Fuel className="w-3.5 h-3.5 text-[#f97316]" />
                      <span>Roadside Fuel Stations &amp; Assamese Dhabas</span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 text-xs">
                      {TERMINAL_CAPS.filter((cap) => cap.kind !== 'barricade').map((cap) => (
                        <button
                          key={cap.id}
                          onClick={() => onSetWaypoint(cap.x, cap.z, cap.name)}
                          className="text-left p-2.5 rounded-lg border border-white/10 bg-white/[0.03] hover:bg-white/[0.07] transition-colors flex items-center gap-2"
                        >
                          {cap.kind === 'gas_station' ? (
                            <Fuel className="w-3.5 h-3.5 text-[#f97316] shrink-0" />
                          ) : (
                            <Utensils className="w-3.5 h-3.5 text-[#eab308] shrink-0" />
                          )}
                          <div className="min-w-0">
                            <div className="font-semibold text-[#f8f2e4] truncate">{cap.name}</div>
                            <div className="text-[11px] text-white/55 truncate">
                              {cap.kind === 'gas_station' ? '24x7 Fuel Pump · Turnaround' : 'Assamese Highway Dhaba'}
                            </div>
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="pt-3 border-t border-white/10">
                  <div className="text-xs font-semibold text-[#e0a92b] mb-2 flex items-center gap-1.5">
                    <Lock className="w-3.5 h-3.5" />
                    Locked Highway Expansion Checkpoints
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 text-xs">
                    {snap.lockedExits.map((gate) => (
                      <button
                        key={gate.id}
                        onClick={() => onSetWaypoint(gate.x, gate.z, gate.label)}
                        className="text-left p-2.5 rounded-lg border border-white/10 bg-white/[0.03] hover:bg-white/[0.07] transition-colors"
                      >
                        <div className="font-semibold text-[#f8f2e4] truncate">{gate.label}</div>
                        <div className="text-[11px] text-white/55 mt-0.5 truncate">{gate.destination}</div>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  return null;
}
