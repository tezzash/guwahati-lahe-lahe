/**
 * Modular Pan Bazar World Controller — keeps worldEngine.ts leaner by owning
 * street details, living events, weather/boat FX, trivia cards, receipt logs,
 * Gamusa collectibles, sunrise photo challenge, and speed-breaker detection.
 */
import * as THREE from 'three';
import { PanBazarRoadGraph } from '../panBazarGraph';
import { createPanBazarStreetDetails, PanBazarStreetDetailsSystem } from '../panBazarStreetDetails';
import { createPanBazarLifeEvents, PanBazarLifeEventsSystem } from '../panBazarLifeEvents';
import { createPanBazarFxAndBoats, PanBazarFxAndBoatsSystem } from '../panBazarFxAndBoats';
import { createGuwahatiRailExtras, GuwahatiRailExtrasSystem } from '../guwahatiRailExtras';
import { createGuwahatiDistrictExpansions, GuwahatiDistrictExpansionsSystem } from '../guwahatiDistrictExpansions';
import { createGuwahatiDynamicEvents, GuwahatiDynamicEventsSystem, GuwahatiEventPreset } from '../guwahatiDynamicEvents';
import { createGuwahatiVisualAtmosphere, GuwahatiVisualAtmosphereSystem } from '../guwahatiVisualAtmosphere';
import { GuwahatiRailNetworkSystem } from '../guwahatiRailNetwork';
import { projectGpsToWorld } from '../projection';
import { ReceiptEntry } from '../types';

export interface TriviaCard {
  question: string;
  options: string[];
  correctIdx: number;
  bonusInr: number;
}

export const GUWAHATI_TRIVIA: Record<string, TriviaCard> = {
  lm_shaikh_brothers: {
    question: 'In which year was Shaikh Brothers Bakery established in Pan Bazar?',
    options: ['1885', '1920', '1952'],
    correctIdx: 0,
    bonusInr: 100,
  },
  lm_bibliophilia: {
    question: 'What is Pan Bazar famously known as in Guwahati?',
    options: ['Cotton Hub', 'Book & Heritage Hub', 'IT Corridor'],
    correctIdx: 1,
    bonusInr: 100,
  },
  mk_book_land: {
    question: 'Which historic university stands right next to Pan Bazar Book Lane?',
    options: ['Cotton University', 'JNU', 'IIT Madras'],
    correctIdx: 0,
    bonusInr: 100,
  },
  mk_makhan_bhog: {
    question: 'Which river flows immediately north of Pan Bazar?',
    options: ['Ganga', 'Brahmaputra', 'Teesta'],
    correctIdx: 1,
    bonusInr: 100,
  },
};

export interface SunriseGhatTarget {
  id: string;
  name: string;
  x: number;
  z: number;
}

export const SUNRISE_GHATS: SunriseGhatTarget[] = (() => {
  const k = projectGpsToWorld(26.1905, 91.7448);
  const s = projectGpsToWorld(26.1886, 91.7376);
  const u = projectGpsToWorld(26.1914, 91.7525);
  return [
    { id: 'ghat_kachari', name: 'Kachari Ghat', x: k.x, z: k.z },
    { id: 'ghat_sukreswar', name: 'Sukreswar Ghat', x: s.x, z: s.z },
    { id: 'ghat_uzan', name: 'Uzan Bazar Ghat', x: u.x, z: u.z },
  ];
})();

export function appendReceipt(
  existing: ReceiptEntry[] | undefined,
  label: string,
  amountInr: number,
  timeLabel: string,
): ReceiptEntry[] {
  const entry: ReceiptEntry = {
    id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    label,
    amountInr: Math.round(amountInr),
    timeLabel,
  };
  return [entry, ...(existing ?? [])].slice(0, 24);
}

export class PanBazarController {
  public readonly group = new THREE.Group();
  public readonly streetDetails: PanBazarStreetDetailsSystem;
  public readonly lifeEvents: PanBazarLifeEventsSystem;
  public readonly fxAndBoats: PanBazarFxAndBoatsSystem;
  public readonly railExtras: GuwahatiRailExtrasSystem | null = null;
  public readonly districtExpansions: GuwahatiDistrictExpansionsSystem;
  public readonly dynamicEvents: GuwahatiDynamicEventsSystem;
  public readonly visualAtmosphere: GuwahatiVisualAtmosphereSystem;

  private lastBreakerAt = -10;
  private lastShankhAt = -30;
  private lastChaiCueAt = -30;
  private lastClackAt = -5;
  private lastSteamerAt = -45;
  private lastFrogAt = -15;

  constructor(graph: PanBazarRoadGraph, rail?: GuwahatiRailNetworkSystem | null) {
    this.group.name = 'PanBazarControllerRoot';
    this.streetDetails = createPanBazarStreetDetails(graph);
    this.lifeEvents = createPanBazarLifeEvents(graph);
    this.fxAndBoats = createPanBazarFxAndBoats(graph);
    this.districtExpansions = createGuwahatiDistrictExpansions(graph);
    this.dynamicEvents = createGuwahatiDynamicEvents(graph);
    this.visualAtmosphere = createGuwahatiVisualAtmosphere(graph);
    this.group.add(
      this.streetDetails.group,
      this.lifeEvents.group,
      this.fxAndBoats.group,
      this.districtExpansions.group,
      this.dynamicEvents.group,
      this.visualAtmosphere.group,
    );
    if (rail) {
      this.railExtras = createGuwahatiRailExtras(rail);
      this.group.add(this.railExtras.group);
    }
  }

  public update(params: {
    dt: number;
    simTime: number;
    timeOfDay: number;
    rainIntensity: number;
    playerX: number;
    playerY: number;
    playerZ: number;
    playerYaw: number;
    playerSpeed: number;
    onRoad: boolean;
    collectedGamusa: string[];
    drifting?: boolean;
    hazardsOn?: boolean;
    eventPreset?: GuwahatiEventPreset;
    nearestTrainDist?: number;
    onThunder?: () => void;
    onSpeedBreaker?: () => void;
    onTempleShankh?: () => void;
    onChaiCue?: () => void;
    onTrackClack?: () => void;
    onSteamerHorn?: () => void;
    onFrogChorus?: () => void;
  }): void {
    this.streetDetails.update(params.simTime, params.timeOfDay, params.rainIntensity);
    this.lifeEvents.update(params.simTime, params.timeOfDay, params.rainIntensity, params.collectedGamusa);
    this.railExtras?.update(params.simTime, params.timeOfDay);
    this.districtExpansions.update(params.simTime, params.timeOfDay);
    this.dynamicEvents.update(params.simTime, params.timeOfDay, params.rainIntensity, params.eventPreset ?? 'normal');
    this.visualAtmosphere.update(
      params.dt,
      params.simTime,
      params.timeOfDay,
      params.rainIntensity,
      params.playerX,
      params.playerY,
      params.playerZ,
      Boolean(params.drifting),
      Boolean(params.hazardsOn),
    );
    this.fxAndBoats.update(
      params.dt,
      params.simTime,
      params.timeOfDay,
      params.rainIntensity,
      params.playerX,
      params.playerY,
      params.playerZ,
      params.playerYaw,
      params.playerSpeed,
      params.onRoad,
      params.onThunder,
    );

    // Track clickety-clack near active NFR trains (#6)
    if (typeof params.nearestTrainDist === 'number' && params.nearestTrainDist < 68 && params.simTime - this.lastClackAt > 0.72) {
      this.lastClackAt = params.simTime;
      params.onTrackClack?.();
    }

    // Distant Brahmaputra steamer ferry horn (#68)
    if (params.simTime - this.lastSteamerAt > 78) {
      this.lastSteamerAt = params.simTime;
      params.onSteamerHorn?.();
    }

    // Evening frog & cricket chorus after 19:30 (#64)
    if ((params.timeOfDay >= 19.5 || params.timeOfDay < 5.0) && params.simTime - this.lastFrogAt > 9.5) {
      this.lastFrogAt = params.simTime;
      params.onFrogChorus?.();
    }

    // Speed-breaker tactile cue (#34)
    if (params.playerSpeed > 4.2 && params.simTime - this.lastBreakerAt > 2.2) {
      for (const sb of this.streetDetails.speedBreakers) {
        if (Math.hypot(params.playerX - sb.x, params.playerZ - sb.z) < sb.radius) {
          this.lastBreakerAt = params.simTime;
          params.onSpeedBreaker?.();
          break;
        }
      }
    }

    // Dusk temple shankh cue near Sukreswar Ghat (#19, #35)
    if (params.timeOfDay >= 17.75 && params.timeOfDay <= 20.5 && params.simTime - this.lastShankhAt > 42) {
      const suk = SUNRISE_GHATS[1];
      if (Math.hypot(params.playerX - suk.x, params.playerZ - suk.z) < 95) {
        this.lastShankhAt = params.simTime;
        params.onTempleShankh?.();
      }
    }

    // Positional chai kettle cue near busy Pan Bazar corner (#31)
    if (params.simTime - this.lastChaiCueAt > 28 && params.playerSpeed < 6) {
      const k = SUNRISE_GHATS[0];
      if (Math.hypot(params.playerX - k.x, params.playerZ - k.z) < 120) {
        this.lastChaiCueAt = params.simTime;
        params.onChaiCue?.();
      }
    }
  }

  public checkGamusaPickup(x: number, z: number, collected: string[]): { id: string; label: string } | null {
    for (const g of this.lifeEvents.gamusaSpots) {
      if (collected.includes(g.id)) continue;
      if (Math.hypot(x - g.x, z - g.z) < 4.5) return { id: g.id, label: g.label };
    }
    return null;
  }

  public checkSunriseGhatSnap(x: number, z: number, snapped: string[]): SunriseGhatTarget | null {
    for (const g of SUNRISE_GHATS) {
      if (snapped.includes(g.id)) continue;
      if (Math.hypot(x - g.x, z - g.z) < 65) return g;
    }
    return null;
  }

  public triggerGreet(x: number, z: number, simTime: number): boolean {
    return this.lifeEvents.triggerGreet(x, z, simTime);
  }

  public dispose(): void {
    this.streetDetails.dispose();
    this.lifeEvents.dispose();
    this.fxAndBoats.dispose();
    this.railExtras?.dispose();
    this.districtExpansions.dispose();
    this.dynamicEvents.dispose();
    this.visualAtmosphere.dispose();
  }
}
