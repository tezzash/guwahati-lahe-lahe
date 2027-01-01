import { useEffect, useRef } from 'react';
import {
  EDGE_SAMPLES,
  LOCKED_EXIT_PINS,
  OSM_LANDMARKS,
  OSM_RIVER_PROFILE,
  ROAD_EDGES,
  TERMINAL_CAPS,
  UMANANDA_CENTER,
} from '../game/cityGraph';
import { getPanBazarGraph } from '../game/panBazarGraph';
import { USE_OLD_WORLD } from '../game/projection';
import { ActiveContract, InteriorMinimapData, LockedExitPin, MinimapTrafficDot } from '../game/types';

export interface MinimapLandmarkPin {
  id: string;
  name: string;
  category: 'heritage' | 'cafe' | 'park' | 'tea_estate' | 'market' | 'food' | 'shop';
  x: number;
  z: number;
}

const LANDMARK_PIN_COLOR: Record<MinimapLandmarkPin['category'], string> = {
  tea_estate: '#4ade80',
  heritage: '#fbbf24',
  cafe: '#f472b6',
  park: '#22c55e',
  market: '#fb923c',
  food: '#f87171',
  shop: '#60a5fa',
};

const LANDMARK_PIN_COLOR_CB: Record<MinimapLandmarkPin['category'], string> = {
  tea_estate: '#009E73',
  heritage: '#E69F00',
  cafe: '#CC79A7',
  park: '#56B4E9',
  market: '#F0E442',
  food: '#D55E00',
  shop: '#0072B2',
};

interface MinimapProps {
  playerX: number;
  playerZ: number;
  playerYaw: number;
  speedKmh?: number;
  customWaypoint?: { x: number; z: number; label: string } | null;
  activeContract?: ActiveContract | null;
  routePoints?: Array<{ x: number; z: number }>;
  trafficDots: MinimapTrafficDot[];
  parkedVehiclePos?: { x: number; z: number; name: string } | null;
  lockedExits?: LockedExitPin[];
  landmarkPins?: MinimapLandmarkPin[];
  railTrackPoints?: Array<{ x: number; z: number }>;
  railTrains?: Array<{ x: number; z: number; yaw: number; label: string; kind: 'express' | 'lhb' | 'freight' }>;
  policeBlips?: Array<{ x: number; z: number; yaw: number }>;
  wantedLevel?: number;
  interiorMap?: InteriorMinimapData | null;
  colorblind?: boolean;
  size?: number;
}

function drawRiverPolygon(
  ctx: CanvasRenderingContext2D,
  toX: (wx: number) => number,
  toY: (wz: number) => number,
) {
  ctx.beginPath();
  OSM_RIVER_PROFILE.forEach(([rx, northZ], i) => {
    if (i === 0) ctx.moveTo(toX(rx), toY(northZ));
    else ctx.lineTo(toX(rx), toY(northZ));
  });
  for (let i = OSM_RIVER_PROFILE.length - 1; i >= 0; i--) {
    const [rx, , southZ] = OSM_RIVER_PROFILE[i];
    ctx.lineTo(toX(rx), toY(southZ));
  }
  ctx.closePath();
  ctx.fill();
}

export function Minimap({
  playerX,
  playerZ,
  playerYaw,
  speedKmh = 0,
  customWaypoint = null,
  activeContract = null,
  routePoints = [],
  trafficDots,
  parkedVehiclePos = null,
  lockedExits = LOCKED_EXIT_PINS,
  landmarkPins = [],
  railTrackPoints = [],
  railTrains = [],
  policeBlips = [],
  wantedLevel = 0,
  interiorMap = null,
  colorblind = false,
  size = 148,
}: MinimapProps) {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const cx = size / 2;
    const cy = size / 2;
    const radius = size / 2 - 2;
    // Speed-adaptive GTA-style minimap zoom: widens view cleanly at highway speeds
    const scale = Math.max(0.105, Math.min(0.175, 0.175 - speedKmh * 0.00055));

    ctx.clearRect(0, 0, size, size);
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.clip();

    // Dedicated top-down landmark / Dighalipukhuri lake radar when inside an interior world
    if (interiorMap) {
      const b = interiorMap.bounds;
      const bw = Math.max(10, b.maxX - b.minX);
      const bd = Math.max(10, b.maxZ - b.minZ);
      const midX = (b.minX + b.maxX) * 0.5;
      const midZ = (b.minZ + b.maxZ) * 0.5;
      const fitScale = ((size - 22) * 0.88) / Math.max(bw, bd);
      const mx = (wx: number) => cx + (wx - midX) * fitScale;
      const mz = (wz: number) => cy + (wz - midZ) * fitScale;

      ctx.fillStyle =
        interiorMap.kind === 'lake'
          ? '#0e3c47'
          : interiorMap.kind === 'temple'
            ? '#3e2d24'
            : interiorMap.kind === 'station'
              ? '#1e2730'
              : interiorMap.kind === 'heritage'
                ? '#243832'
                : interiorMap.kind === 'museum'
                  ? '#2e261f'
                  : '#223828';
      ctx.fillRect(0, 0, size, size);

      // Bounds outline
      ctx.strokeStyle =
        interiorMap.kind === 'lake'
          ? 'rgba(94,234,212,0.42)'
          : interiorMap.kind === 'station'
            ? 'rgba(56,189,248,0.48)'
            : 'rgba(244,196,78,0.35)';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(mx(b.minX), mz(b.minZ), bw * fitScale, bd * fitScale);

      // Railway tracks (Guwahati Junction)
      if (interiorMap.tracks) {
        for (const tr of interiorMap.tracks) {
          ctx.strokeStyle = '#64748b';
          ctx.lineWidth = 3.2;
          ctx.beginPath();
          ctx.moveTo(mx(tr.x1), mz(tr.z));
          ctx.lineTo(mx(tr.x2), mz(tr.z));
          ctx.stroke();
          ctx.strokeStyle = '#cbd5e1';
          ctx.lineWidth = 1.0;
          ctx.setLineDash([4, 3]);
          ctx.beginPath();
          ctx.moveTo(mx(tr.x1), mz(tr.z));
          ctx.lineTo(mx(tr.x2), mz(tr.z));
          ctx.stroke();
          ctx.setLineDash([]);
        }
      }

      // Park lake water rectangle
      if (interiorMap.waterRect) {
        const wr = interiorMap.waterRect;
        ctx.fillStyle = '#15606e';
        ctx.fillRect(mx(wr.x - wr.w * 0.5), mz(wr.z - wr.d * 0.5), wr.w * fitScale, wr.d * fitScale);
      }

      // Scenic islands in Dighalipukhuri Boating World
      if (interiorMap.islands) {
        for (const isl of interiorMap.islands) {
          ctx.fillStyle = '#3f6e46';
          ctx.beginPath();
          ctx.ellipse(mx(isl.x), mz(isl.z), Math.max(3, isl.rx * fitScale), Math.max(3, isl.rz * fitScale), 0, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Arched wooden footbridge line
      if (interiorMap.bridgeLine) {
        const bl = interiorMap.bridgeLine;
        ctx.strokeStyle = '#c49b66';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(mx(bl.x1), mz(bl.z1));
        ctx.lineTo(mx(bl.x2), mz(bl.z2));
        ctx.stroke();
      }

      // Highlights (Memorial, Gazebo, Heritage Hall, Sanctum)
      if (interiorMap.highlights) {
        for (const h of interiorMap.highlights) {
          ctx.fillStyle = h.color;
          ctx.beginPath();
          ctx.arc(mx(h.x), mz(h.z), 3.6, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Wildlife spotting zones
      if (interiorMap.wildlife) {
        for (const ws of interiorMap.wildlife) {
          ctx.fillStyle = ws.spotted ? '#2dd4bf' : 'rgba(253, 224, 71, 0.72)';
          ctx.beginPath();
          ctx.arc(mx(ws.x), mz(ws.z), ws.spotted ? 3.2 : 2.8, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Buoy tour checkpoints
      if (interiorMap.buoys) {
        for (const bp of interiorMap.buoys) {
          if (bp.done) continue;
          const bx = mx(bp.x);
          const by = mz(bp.z);
          if (bp.active) {
            ctx.strokeStyle = '#fde047';
            ctx.lineWidth = 1.8;
            ctx.beginPath();
            ctx.arc(bx, by, 6.2, 0, Math.PI * 2);
            ctx.stroke();
            ctx.fillStyle = '#fde047';
            ctx.beginPath();
            ctx.arc(bx, by, 3.2, 0, Math.PI * 2);
            ctx.fill();
          } else {
            ctx.fillStyle = 'rgba(56, 189, 248, 0.55)';
            ctx.beginPath();
            ctx.arc(bx, by, 2.3, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }

      // Boat Ride Ghat sub-portal
      if (interiorMap.subPortal) {
        ctx.fillStyle = '#22d3ee';
        ctx.beginPath();
        ctx.arc(mx(interiorMap.subPortal.x), mz(interiorMap.subPortal.z), 4.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#0c2428';
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }

      // Exit Gate
      ctx.fillStyle = '#f97316';
      ctx.fillRect(mx(interiorMap.exitGate.x) - 3.5, mz(interiorMap.exitGate.z) - 3.5, 7, 7);
      ctx.strokeStyle = '#fff7ed';
      ctx.lineWidth = 1;
      ctx.strokeRect(mx(interiorMap.exitGate.x) - 3.5, mz(interiorMap.exitGate.z) - 3.5, 7, 7);

      // Player heading arrow
      const px = mx(playerX);
      const pz = mz(playerZ);
      ctx.save();
      ctx.translate(px, pz);
      ctx.rotate(-playerYaw + Math.PI);
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#0e1714';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(0, -6.5);
      ctx.lineTo(4.6, 5.2);
      ctx.lineTo(0, 2.8);
      ctx.lineTo(-4.6, 5.2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      // Compass & title ring
      ctx.restore();
      ctx.strokeStyle = interiorMap.kind === 'lake' ? '#2dd4bf' : '#e0a92b';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = interiorMap.kind === 'lake' ? '#99f6e4' : '#fde68a';
      ctx.font = 'bold 9px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('N', cx, 13);
      return;
    }

    // Valley terrain backdrop
    ctx.fillStyle = '#18221e';
    ctx.fillRect(0, 0, size, size);

    // GTA-style dynamic heading-up rotating radar frame (forward is always straight UP)
    const mapRot = playerYaw - Math.PI;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(mapRot);
    ctx.translate(-cx, -cy);

    const toScreenX = (wx: number) => cx + (wx - playerX) * scale;
    const toScreenY = (wz: number) => cy + (wz - playerZ) * scale;
    const toScreen = (wx: number, wz: number): [number, number] => [toScreenX(wx), toScreenY(wz)];

    if (USE_OLD_WORLD) {
      // Brahmaputra River
      ctx.fillStyle = '#224f5c';
      drawRiverPolygon(ctx, toScreenX, toScreenY);

      // Umananda Island
      const [ux, uy] = toScreen(UMANANDA_CENTER.x, UMANANDA_CENTER.z);
      ctx.fillStyle = '#33543d';
      ctx.beginPath();
      ctx.ellipse(ux, uy, UMANANDA_CENTER.rx * scale, UMANANDA_CENTER.rz * scale, 0, 0, Math.PI * 2);
      ctx.fill();

      // OSM Road Graph edges (viewport culled)
      const pad = 42;
      for (const edge of ROAD_EDGES) {
        const pts = EDGE_SAMPLES.get(edge.id);
        if (!pts || pts.length < 2) continue;
        let anyNear = false;
        const step = Math.max(1, Math.floor(pts.length / 4));
        for (let i = 0; i < pts.length; i += step) {
          const [sx, sy] = toScreen(pts[i].x, pts[i].z);
          if (sx >= -pad && sx <= size + pad && sy >= -pad && sy <= size + pad) {
            anyNear = true;
            break;
          }
        }
        if (!anyNear) continue;

        ctx.beginPath();
        pts.forEach((p, i) => {
          const [sx, sy] = toScreen(p.x, p.z);
          if (i === 0) ctx.moveTo(sx, sy);
          else ctx.lineTo(sx, sy);
        });
        if (edge.surface === 'bridge') {
          ctx.strokeStyle = '#c85042';
          ctx.lineWidth = 3.6;
        } else if (edge.surface === 'flyover') {
          ctx.strokeStyle = '#e5b84b';
          ctx.lineWidth = 2.8;
        } else if (edge.surface === 'divided') {
          ctx.strokeStyle = '#9ca4ac';
          ctx.lineWidth = 2.6;
        } else {
          ctx.strokeStyle = '#687178';
          ctx.lineWidth = 1.7;
        }
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.stroke();
      }
    } else {
      const pb = getPanBazarGraph();
      // Real OSM Water Ponds
      ctx.fillStyle = '#224f5c';
      for (const wp of pb.waterPolys) {
        ctx.beginPath();
        wp.points.forEach((p, i) => {
          const [sx, sy] = toScreen(p.x, p.z);
          if (i === 0) ctx.moveTo(sx, sy);
          else ctx.lineTo(sx, sy);
        });
        ctx.closePath();
        ctx.fill();
      }
      // Real Pan Bazar OSM Roads & Walk-Only Paths
      const pad = 42;
      for (const sp of pb.spans) {
        const pts = sp.points;
        if (pts.length < 2) continue;
        let anyNear = false;
        for (const p of pts) {
          const [sx, sy] = toScreen(p.x, p.z);
          if (sx >= -pad && sx <= size + pad && sy >= -pad && sy <= size + pad) {
            anyNear = true;
            break;
          }
        }
        if (!anyNear) continue;
        ctx.beginPath();
        pts.forEach((p, i) => {
          const [sx, sy] = toScreen(p.x, p.z);
          if (i === 0) ctx.moveTo(sx, sy);
          else ctx.lineTo(sx, sy);
        });
        if (sp.walkOnly) {
          ctx.strokeStyle = '#b48a6b';
          ctx.lineWidth = 1.1;
          ctx.setLineDash([2, 2]);
        } else if (sp.isBridge) {
          ctx.strokeStyle = '#e5b84b';
          ctx.lineWidth = 2.8;
          ctx.setLineDash([]);
        } else if (sp.highway === 'primary' || sp.highway === 'secondary') {
          ctx.strokeStyle = '#b4bcc2';
          ctx.lineWidth = 2.6;
          ctx.setLineDash([]);
        } else if (sp.highway === 'tertiary') {
          ctx.strokeStyle = '#8b949b';
          ctx.lineWidth = 2.0;
          ctx.setLineDash([]);
        } else {
          ctx.strokeStyle = '#687178';
          ctx.lineWidth = 1.4;
          ctx.setLineDash([]);
        }
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.stroke();
      }
      ctx.setLineDash([]);
      // Area-edge barricades
      for (const bar of pb.edgeBarricades) {
        const [bx, by] = toScreen(bar.x, bar.z);
        if (bx < -10 || bx > size + 10 || by < -10 || by > size + 10) continue;
        ctx.save();
        ctx.translate(bx, by);
        ctx.rotate(-bar.yaw);
        ctx.strokeStyle = '#ef4444';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(-4, 0);
        ctx.lineTo(4, 0);
        ctx.stroke();
        ctx.restore();
      }
    }

    // Live NFR Broad-Gauge Railway Line & Moving Trains
    if (railTrackPoints.length >= 2) {
      ctx.save();
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      railTrackPoints.forEach((rp, idx) => {
        const [rx, ry] = toScreen(rp.x, rp.z);
        if (idx === 0) ctx.moveTo(rx, ry);
        else ctx.lineTo(rx, ry);
      });
      ctx.stroke();
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 1.2;
      ctx.setLineDash([4, 4]);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
      for (const tr of railTrains) {
        const [tx, ty] = toScreen(tr.x, tr.z);
        ctx.save();
        ctx.translate(tx, ty);
        ctx.rotate(-tr.yaw + Math.PI * 0.5);
        ctx.fillStyle = tr.kind === 'lhb' ? '#ef4444' : tr.kind === 'express' ? '#3b82f6' : '#f59e0b';
        ctx.strokeStyle = '#f8fafc';
        ctx.lineWidth = 1;
        ctx.fillRect(-4.5, -2, 9, 4);
        ctx.strokeRect(-4.5, -2, 9, 4);
        ctx.restore();
      }
    }

    // Live Ambient Traffic
    for (const dot of trafficDots) {
      const [tx, ty] = toScreen(dot.x, dot.z);
      ctx.fillStyle =
        dot.kind === 'bus'
          ? '#38b594'
          : dot.kind === 'toto'
            ? '#22c7e0'
            : dot.kind === 'auto'
              ? '#f2be35'
              : 'rgba(220,228,235,0.68)';
      ctx.beginPath();
      ctx.arc(tx, ty, dot.kind === 'bus' ? 2.3 : 1.7, 0, Math.PI * 2);
      ctx.fill();
    }

    // Real Guwahati Landmarks, Cafes, Parks & Tea Estates
    for (const lp of landmarkPins) {
      const [lx, ly] = toScreen(lp.x, lp.z);
      if (lx < -12 || lx > size + 12 || ly < -12 || ly > size + 12) continue;
      ctx.fillStyle = (colorblind ? LANDMARK_PIN_COLOR_CB : LANDMARK_PIN_COLOR)[lp.category];
      ctx.strokeStyle = '#0e1714';
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      if (lp.category === 'tea_estate') {
        ctx.arc(lx, ly, 3.6, 0, Math.PI * 2);
      } else if (lp.category === 'cafe' || lp.category === 'food') {
        ctx.arc(lx, ly, 2.5, 0, Math.PI * 2);
      } else if (lp.category === 'market') {
        ctx.moveTo(lx, ly - 3.3);
        ctx.lineTo(lx + 3.3, ly);
        ctx.lineTo(lx, ly + 3.3);
        ctx.lineTo(lx - 3.3, ly);
        ctx.closePath();
      } else {
        ctx.rect(lx - 2.4, ly - 2.4, 4.8, 4.8);
      }
      ctx.fill();
      ctx.stroke();
    }

    // Dead-End Road Terminals (old world only)
    if (USE_OLD_WORLD) for (const cap of TERMINAL_CAPS) {
      const [txp, typ] = toScreen(cap.x, cap.z);
      if (txp < -14 || txp > size + 14 || typ < -14 || typ > size + 14) continue;
      if (cap.kind === 'gas_station') {
        ctx.fillStyle = '#f97316';
        ctx.strokeStyle = '#14191c';
        ctx.lineWidth = 1;
        ctx.fillRect(txp - 4.2, typ - 4.2, 8.4, 8.4);
        ctx.strokeRect(txp - 4.2, typ - 4.2, 8.4, 8.4);
        ctx.fillStyle = '#fff9f0';
        ctx.font = 'bold 6.5px "Plus Jakarta Sans", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('F', txp, typ + 2.3);
      } else if (cap.kind === 'restaurant') {
        ctx.save();
        ctx.translate(txp, typ);
        ctx.rotate(Math.PI / 4);
        ctx.fillStyle = '#eab308';
        ctx.strokeStyle = '#14191c';
        ctx.lineWidth = 1;
        ctx.fillRect(-3.6, -3.6, 7.2, 7.2);
        ctx.strokeRect(-3.6, -3.6, 7.2, 7.2);
        ctx.restore();
      } else {
        ctx.save();
        ctx.translate(txp, typ);
        ctx.rotate(-cap.yaw);
        ctx.strokeStyle = '#ef4444';
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.moveTo(-3.8, 0);
        ctx.lineTo(3.8, 0);
        ctx.stroke();
        ctx.restore();
      }
    }

    // 6 Vice City–style Locked Highway Exit checkpoints
    for (const gate of lockedExits) {
      const [gx, gy] = toScreen(gate.x, gate.z);
      if (gx < -14 || gx > size + 14 || gy < -14 || gy > size + 14) continue;
      ctx.strokeStyle = '#f05a4f';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(gx - 3.5, gy - 3.5);
      ctx.lineTo(gx + 3.5, gy + 3.5);
      ctx.moveTo(gx + 3.5, gy - 3.5);
      ctx.lineTo(gx - 3.5, gy + 3.5);
      ctx.stroke();
    }

    // Parked Vehicle Marker
    if (parkedVehiclePos) {
      const [vx, vy] = toScreen(parkedVehiclePos.x, parkedVehiclePos.z);
      ctx.fillStyle = '#f8f5ee';
      ctx.strokeStyle = '#14191c';
      ctx.lineWidth = 1;
      ctx.fillRect(vx - 3, vy - 3, 6, 6);
      ctx.strokeRect(vx - 3, vy - 3, 6, 6);
    }

    // Golden Dijkstra GPS Route
    if (routePoints.length >= 2) {
      ctx.strokeStyle = '#f4c44e';
      ctx.lineWidth = 2.6;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      routePoints.forEach((rp, idx) => {
        const [rx, ry] = toScreen(rp.x, rp.z);
        if (idx === 0) ctx.moveTo(rx, ry);
        else ctx.lineTo(rx, ry);
      });
      ctx.stroke();
    }

    // Custom Waypoint Beacon or Active Contract Pin (clamped smoothly to minimap rim when far)
    const pinTarget = activeContract
      ? {
          x: activeContract.stage === 'to_pickup' ? activeContract.pickupX : activeContract.dropX,
          z: activeContract.stage === 'to_pickup' ? activeContract.pickupZ : activeContract.dropZ,
          color: activeContract.stage === 'to_pickup' ? '#38bdf8' : '#2fd88d',
        }
      : customWaypoint
        ? { x: customWaypoint.x, z: customWaypoint.z, color: '#f4c44e' }
        : null;

    if (pinTarget) {
      const [ex, ey] = toScreen(pinTarget.x, pinTarget.z);
      const dist = Math.hypot(ex - cx, ey - cy);
      let bx = ex;
      let by = ey;
      if (dist > radius - 9) {
        const k = (radius - 9) / dist;
        bx = cx + (ex - cx) * k;
        by = cy + (ey - cy) * k;
      }
      ctx.fillStyle = pinTarget.color;
      ctx.strokeStyle = '#14191c';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(bx, by, 4.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Flashing Red / Blue Police Radar Cones (active when wanted stars > 0)
    if (policeBlips.length > 0) {
      const flashRed = Math.floor(Date.now() / 220) % 2 === 0;
      for (const pbBlip of policeBlips) {
        const [bx, by] = toScreen(pbBlip.x, pbBlip.z);
        ctx.save();
        ctx.translate(bx, by);
        ctx.rotate(-pbBlip.yaw + Math.PI);
        const coneR = 34;
        const grad = ctx.createRadialGradient(0, 0, 2, 0, 0, coneR);
        grad.addColorStop(0, flashRed ? 'rgba(239, 68, 68, 0.56)' : 'rgba(59, 130, 246, 0.56)');
        grad.addColorStop(1, flashRed ? 'rgba(239, 68, 68, 0.0)' : 'rgba(59, 130, 246, 0.0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, coneR, -Math.PI * 0.72, -Math.PI * 0.28);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = flashRed ? '#ef4444' : '#3b82f6';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(0, 0, 3.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    }

    // Restore rotated world transform before drawing locked-upward player chevron
    ctx.restore();

    // Player Heading Chevron (always pointing straight forward/up)
    ctx.save();
    ctx.translate(cx, cy);
    ctx.fillStyle = '#f8f5ee';
    ctx.strokeStyle = '#14191c';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, -7);
    ctx.lineTo(5, 5.2);
    ctx.lineTo(0, 2.5);
    ctx.lineTo(-5, 5.2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    ctx.restore();

    // Sleek circular glassmorphic compass bezel + degree ticks + North marker
    ctx.save();
    for (let deg = 0; deg < 360; deg += 30) {
      const rad = (deg * Math.PI) / 180;
      const isMajor = deg % 90 === 0;
      const r0 = radius - (isMajor ? 6.5 : 4.2);
      const r1 = radius - 1.2;
      ctx.strokeStyle = deg === 0 ? '#f4c44e' : isMajor ? 'rgba(255,255,255,0.42)' : 'rgba(255,255,255,0.18)';
      ctx.lineWidth = isMajor ? 1.4 : 0.9;
      ctx.beginPath();
      ctx.moveTo(cx + Math.sin(rad) * r0, cy - Math.cos(rad) * r0);
      ctx.lineTo(cx + Math.sin(rad) * r1, cy - Math.cos(rad) * r1);
      ctx.stroke();
    }
    ctx.restore();

    const flashWanted = wantedLevel > 0 && Math.floor(Date.now() / 260) % 2 === 0;
    ctx.strokeStyle =
      wantedLevel > 0
        ? flashWanted
          ? 'rgba(239, 68, 68, 0.85)'
          : 'rgba(59, 130, 246, 0.85)'
        : 'rgba(255, 255, 255, 0.24)';
    ctx.lineWidth = wantedLevel > 0 ? 2.2 : 1.4;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = wantedLevel > 0 ? 'rgba(255,255,255,0.2)' : 'rgba(224, 169, 43, 0.45)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(cx, cy, radius - 1.8, 0, Math.PI * 2);
    ctx.stroke();

    // Orbiting North indicator locked to true world north as the minimap rotates
    const northX = cx + Math.sin(mapRot) * (radius - 8);
    const northY = cy - Math.cos(mapRot) * (radius - 8);
    ctx.fillStyle = '#0e1418';
    ctx.beginPath();
    ctx.arc(northX, northY, 6.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f4c44e';
    ctx.font = 'bold 8.5px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('N', northX, northY + 0.3);
    ctx.textBaseline = 'alphabetic';
  }, [playerX, playerZ, playerYaw, speedKmh, customWaypoint, activeContract, routePoints, trafficDots, parkedVehiclePos, lockedExits, landmarkPins, railTrackPoints, railTrains, policeBlips, wantedLevel, interiorMap, colorblind, size]);

  return (
    <div
      className="rounded-full p-[3px] hud-glass"
      style={{ width: size + 6, height: size + 6 }}
    >
      <canvas
        ref={ref}
        style={{ width: size, height: size }}
        className="block rounded-full"
        aria-label="Guwahati City GPS Minimap"
      />
    </div>
  );
}

export type MapPinFilter = 'all' | 'heritage' | 'market' | 'food' | 'tea_estate' | 'shop';

/** Full Interactive Guwahati GPS Map rendered inside the Map modal (with zoom, pan, pin filters & water shading) */
export function DistrictMapCanvas({
  playerX,
  playerZ,
  customWaypoint = null,
  routePoints = [],
  parkedVehiclePos = null,
  lockedExits = LOCKED_EXIT_PINS,
  landmarkPins = [],
  railTrackPoints = [],
  railTrains = [],
  colorblind = false,
  pinFilter = 'all',
  onPickWaypoint,
}: {
  playerX: number;
  playerZ: number;
  customWaypoint?: { x: number; z: number; label: string } | null;
  routePoints?: Array<{ x: number; z: number }>;
  parkedVehiclePos?: { x: number; z: number; name: string } | null;
  lockedExits?: LockedExitPin[];
  landmarkPins?: MinimapLandmarkPin[];
  railTrackPoints?: Array<{ x: number; z: number }>;
  railTrains?: Array<{ x: number; z: number; yaw: number; label: string; kind: 'express' | 'lhb' | 'freight' }>;
  colorblind?: boolean;
  pinFilter?: MapPinFilter;
  onPickWaypoint?: (x: number, z: number) => void;
}) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  const viewRef = useRef<{ zoom: number; panX: number; panY: number }>({ zoom: 1, panX: 0, panY: 0 });
  const dragRef = useRef<{ active: boolean; moved: boolean; startX: number; startY: number; basePanX: number; basePanY: number }>({
    active: false,
    moved: false,
    startX: 0,
    startY: 0,
    basePanX: 0,
    basePanY: 0,
  });

  const pbGraph = USE_OLD_WORLD ? null : getPanBazarGraph();
  const minX = pbGraph ? pbGraph.bounds.minX - 100 : -1520;
  const maxX = pbGraph ? pbGraph.bounds.maxX + 100 : 1520;
  const minZ = pbGraph ? pbGraph.bounds.minZ - 160 : -1120;
  const maxZ = pbGraph ? pbGraph.bounds.maxZ + 100 : 1120;

  const staticCacheRef = useRef<{ key: string; canvas: HTMLCanvasElement } | null>(null);
  const drawRef = useRef<() => void>(() => undefined);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const w = 680;
    const h = 440;
    canvas.width = w;
    canvas.height = h;

    const renderMap = () => {
      const { zoom, panX, panY } = viewRef.current;
      const baseTx = (wx: number) => ((wx - minX) / (maxX - minX)) * (w - 36) + 18;
      const baseTz = (wz: number) => ((wz - minZ) / (maxZ - minZ)) * (h - 36) + 18;
      const tx = (wx: number) => (baseTx(wx) - w * 0.5) * zoom + w * 0.5 + panX;
      const tz = (wz: number) => (baseTz(wz) - h * 0.5) * zoom + h * 0.5 + panY;

      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = '#121b18';
      ctx.fillRect(0, 0, w, h);

      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, w, h);
      ctx.clip();

      const placedLabels: Array<{ x1: number; y1: number; x2: number; y2: number }> = [];

      if (USE_OLD_WORLD) {
        // Brahmaputra River
        ctx.fillStyle = '#204b57';
        drawRiverPolygon(ctx, tx, tz);
        ctx.fillStyle = 'rgba(200,232,240,0.48)';
        ctx.font = '600 10px "Plus Jakarta Sans", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('BRAHMAPUTRA RIVER', tx(340), tz(-680));

        // Umananda Island
        ctx.fillStyle = '#385c42';
        ctx.beginPath();
        ctx.ellipse(
          tx(UMANANDA_CENTER.x),
          tz(UMANANDA_CENTER.z),
          Math.max(8, (UMANANDA_CENTER.rx / (maxX - minX)) * (w - 36) * zoom),
          Math.max(6, (UMANANDA_CENTER.rz / (maxZ - minZ)) * (h - 36) * zoom),
          0,
          0,
          Math.PI * 2,
        );
        ctx.fill();

        // Real OSM Road Graph edges
        for (const edge of ROAD_EDGES) {
          const pts = EDGE_SAMPLES.get(edge.id);
          if (!pts) continue;
          ctx.beginPath();
          pts.forEach((p, i) => {
            if (i === 0) ctx.moveTo(tx(p.x), tz(p.z));
            else ctx.lineTo(tx(p.x), tz(p.z));
          });
          if (edge.surface === 'bridge') {
            ctx.strokeStyle = '#c84b3e';
            ctx.lineWidth = 3.6;
          } else if (edge.surface === 'flyover') {
            ctx.strokeStyle = '#f0c24b';
            ctx.lineWidth = 2.6;
          } else if (edge.surface === 'divided') {
            ctx.strokeStyle = '#a6aeb6';
            ctx.lineWidth = 2.1;
          } else {
            ctx.strokeStyle = '#5f686f';
            ctx.lineWidth = 1.2;
          }
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          ctx.stroke();
        }

        // Real Guwahati District & Bridge Reference Labels
        ctx.fillStyle = 'rgba(232, 236, 230, 0.45)';
        ctx.font = '700 8.5px "Plus Jakarta Sans", sans-serif';
        ctx.textAlign = 'center';
        for (const [label, dx, dz] of [
          ['JALUKBARI / GU', OSM_LANDMARKS.guCampus.x, OSM_LANDMARKS.guCampus.z + 65],
          ['SARAIGHAT', -1020, -162],
          ['KBV SETU', -430, -500],
          ['NORTH GUWAHATI', -300, -820],
          ['NOONMATI', OSM_LANDMARKS.noonmati.x, OSM_LANDMARKS.noonmati.z + 55],
          ['CHANDMARI', OSM_LANDMARKS.chandmari.x, OSM_LANDMARKS.chandmari.z - 28],
          ['PAN BAZAR', OSM_LANDMARKS.panBazaar.x, OSM_LANDMARKS.panBazaar.z - 26],
          ['DISPUR / GS RD', OSM_LANDMARKS.dispur.x, OSM_LANDMARKS.dispur.z + 45],
          ['BELTOLA', OSM_LANDMARKS.beltola.x, OSM_LANDMARKS.beltola.z + 42],
          ['ISBT LOKHRA', OSM_LANDMARKS.isbtLokhra.x, OSM_LANDMARKS.isbtLokhra.z + 48],
          ['SIX MILE', OSM_LANDMARKS.sixmile.x, OSM_LANDMARKS.sixmile.z - 26],
          ['BASISTHA', OSM_LANDMARKS.basistha.x, OSM_LANDMARKS.basistha.z + 45],
        ] as const) {
          ctx.fillText(label, tx(dx), tz(dz));
        }
      } else if (pbGraph) {
        // Brahmaputra riverfront water shading along north bank of Pan Bazar
        const riverSouth = tz(-640);
        if (riverSouth > 0) {
          const grad = ctx.createLinearGradient(0, Math.max(0, riverSouth - 140), 0, Math.max(12, riverSouth));
          grad.addColorStop(0, '#0f3d4f');
          grad.addColorStop(0.65, '#195469');
          grad.addColorStop(1, '#256c80');
          ctx.fillStyle = grad;
          ctx.fillRect(0, 0, w, Math.min(h, riverSouth));
          ctx.strokeStyle = 'rgba(186, 230, 253, 0.25)';
          ctx.lineWidth = 1;
          for (let ry = 18; ry < Math.min(h, riverSouth - 6); ry += 22) {
            ctx.beginPath();
            ctx.moveTo(0, ry);
            ctx.bezierCurveTo(w * 0.25, ry + 4, w * 0.65, ry - 4, w, ry + 2);
            ctx.stroke();
          }
          const rxLabel = w * 0.5 + panX * 0.25;
          const ryLabel = Math.max(14, Math.min(riverSouth - 10, 24));
          ctx.fillStyle = 'rgba(204, 238, 252, 0.72)';
          ctx.font = '700 10px "Plus Jakarta Sans", sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('BRAHMAPUTRA RIVER', rxLabel, ryLabel);
          placedLabels.push({ x1: rxLabel - 66, y1: ryLabel - 10, x2: rxLabel + 66, y2: ryLabel + 4 });
        }

        const cacheKey = `${w}x${h}_v2`;
        let cached = staticCacheRef.current;
        if (!cached || cached.key !== cacheKey) {
          const off = document.createElement('canvas');
          off.width = w;
          off.height = h;
          const octx = off.getContext('2d');
          if (octx) {
            octx.fillStyle = '#204b57';
            for (const wp of pbGraph.waterPolys) {
              octx.beginPath();
              wp.points.forEach((p, i) => {
                if (i === 0) octx.moveTo(baseTx(p.x), baseTz(p.z));
                else octx.lineTo(baseTx(p.x), baseTz(p.z));
              });
              octx.closePath();
              octx.fill();
            }
            for (const sp of pbGraph.spans) {
              octx.beginPath();
              sp.points.forEach((p, i) => {
                if (i === 0) octx.moveTo(baseTx(p.x), baseTz(p.z));
                else octx.lineTo(baseTx(p.x), baseTz(p.z));
              });
              if (sp.walkOnly) {
                octx.strokeStyle = '#b48a6b';
                octx.lineWidth = 0.9;
              } else if (sp.isBridge) {
                octx.strokeStyle = '#f0c24b';
                octx.lineWidth = 2.4;
              } else if (sp.highway === 'primary' || sp.highway === 'secondary') {
                octx.strokeStyle = '#c4ccd2';
                octx.lineWidth = 2.0;
              } else if (sp.highway === 'tertiary') {
                octx.strokeStyle = '#8b949b';
                octx.lineWidth = 1.4;
              } else {
                octx.strokeStyle = '#5f686f';
                octx.lineWidth = 0.9;
              }
              octx.lineCap = 'round';
              octx.lineJoin = 'round';
              octx.stroke();
            }
            for (const bar of pbGraph.edgeBarricades) {
              octx.fillStyle = '#ef4444';
              octx.fillRect(baseTx(bar.x) - 3, baseTz(bar.z) - 3, 6, 6);
            }
          }
          cached = { key: cacheKey, canvas: off };
          staticCacheRef.current = cached;
        }
        ctx.save();
        ctx.translate(w * 0.5 + panX, h * 0.5 + panY);
        ctx.scale(zoom, zoom);
        ctx.translate(-w * 0.5, -h * 0.5);
        ctx.drawImage(cached.canvas, 0, 0, w, h);
        ctx.restore();

        // Reserve generous collision box for PAN BAZAR (OSM 1:1m) before drawing POI pins/labels
        const titleX = tx(pbGraph.spawn.x);
        const titleY = tz(pbGraph.spawn.z) - 24;
        const titleText = 'PAN BAZAR (OSM 1:1m)';
        ctx.font = '700 9.5px "Plus Jakarta Sans", sans-serif';
        const tw = ctx.measureText(titleText).width + 14;
        placedLabels.push({ x1: titleX - tw * 0.5 - 6, y1: titleY - 14, x2: titleX + tw * 0.5 + 6, y2: titleY + 10 });
      }

      // Live NFR Broad-Gauge Railway Corridor & Moving Trains
      if (railTrackPoints.length >= 2) {
        ctx.save();
        ctx.strokeStyle = '#cbd5e1';
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        railTrackPoints.forEach((rp, idx) => {
          if (idx === 0) ctx.moveTo(tx(rp.x), tz(rp.z));
          else ctx.lineTo(tx(rp.x), tz(rp.z));
        });
        ctx.stroke();
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 1.6;
        ctx.setLineDash([5, 5]);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
        for (const tr of railTrains) {
          const rx = tx(tr.x);
          const ry = tz(tr.z);
          ctx.save();
          ctx.translate(rx, ry);
          ctx.rotate(-tr.yaw + Math.PI * 0.5);
          ctx.fillStyle = tr.kind === 'lhb' ? '#ef4444' : tr.kind === 'express' ? '#3b82f6' : '#f59e0b';
          ctx.strokeStyle = '#f8fafc';
          ctx.lineWidth = 1.2;
          ctx.fillRect(-7, -3, 14, 6);
          ctx.strokeRect(-7, -3, 14, 6);
          ctx.restore();
        }
      }

      // Dead-End Road Terminals (old world only)
      if (USE_OLD_WORLD) for (const cap of TERMINAL_CAPS) {
        const cxp = tx(cap.x);
        const cyp = tz(cap.z);
        if (cap.kind === 'gas_station') {
          ctx.fillStyle = '#f97316';
          ctx.strokeStyle = '#12171a';
          ctx.lineWidth = 1.2;
          ctx.fillRect(cxp - 4.5, cyp - 4.5, 9, 9);
          ctx.strokeRect(cxp - 4.5, cyp - 4.5, 9, 9);
          ctx.fillStyle = '#fff9f0';
          ctx.font = '800 7px "Plus Jakarta Sans", sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('F', cxp, cyp + 2.5);
        } else if (cap.kind === 'restaurant') {
          ctx.save();
          ctx.translate(cxp, cyp);
          ctx.rotate(Math.PI / 4);
          ctx.fillStyle = '#eab308';
          ctx.strokeStyle = '#12171a';
          ctx.lineWidth = 1.2;
          ctx.fillRect(-4, -4, 8, 8);
          ctx.strokeRect(-4, -4, 8, 8);
          ctx.restore();
          ctx.fillStyle = '#12171a';
          ctx.font = '800 6.5px "Plus Jakarta Sans", sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('D', cxp, cyp + 2.2);
        } else {
          ctx.save();
          ctx.translate(cxp, cyp);
          ctx.rotate(-cap.yaw);
          ctx.strokeStyle = '#ef4444';
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.moveTo(-4.2, 0);
          ctx.lineTo(4.2, 0);
          ctx.stroke();
          ctx.restore();
        }
      }

      // Locked Highway Exit Barricades
      ctx.font = '700 7.5px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      for (const gate of lockedExits) {
        const gx = tx(gate.x);
        const gy = tz(gate.z);
        ctx.fillStyle = '#5a1614';
        ctx.strokeStyle = '#f05a4f';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(gx, gy, 6.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.strokeStyle = '#fff5d6';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(gx - 2.8, gy - 2.8);
        ctx.lineTo(gx + 2.8, gy + 2.8);
        ctx.moveTo(gx + 2.8, gy - 2.8);
        ctx.lineTo(gx - 2.8, gy + 2.8);
        ctx.stroke();

        ctx.fillStyle = 'rgba(248, 178, 168, 0.86)';
        ctx.fillText(gate.destination, gx, gy - 10);
      }

      // Filtered Real Guwahati Landmarks, Cafes, Parks, Markets, Shops & Assam Tea Estates
      const visiblePins =
        pinFilter === 'all'
          ? landmarkPins
          : landmarkPins.filter((lp) => {
              if (pinFilter === 'food') return lp.category === 'food' || lp.category === 'cafe';
              if (pinFilter === 'heritage') return lp.category === 'heritage' || lp.category === 'park';
              return lp.category === pinFilter;
            });

      ctx.font = '600 7.4px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      for (const lp of visiblePins) {
        const lx = tx(lp.x);
        const ly = tz(lp.z);
        if (lx < -20 || lx > w + 20 || ly < -20 || ly > h + 20) continue;
        ctx.fillStyle = (colorblind ? LANDMARK_PIN_COLOR_CB : LANDMARK_PIN_COLOR)[lp.category];
        ctx.strokeStyle = '#111618';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        if (lp.category === 'tea_estate') {
          ctx.arc(lx, ly, 5.2, 0, Math.PI * 2);
        } else if (lp.category === 'cafe' || lp.category === 'food') {
          ctx.arc(lx, ly, 3.6, 0, Math.PI * 2);
        } else if (lp.category === 'market') {
          ctx.moveTo(lx, ly - 4.8);
          ctx.lineTo(lx + 4.8, ly);
          ctx.lineTo(lx, ly + 4.8);
          ctx.lineTo(lx - 4.8, ly);
          ctx.closePath();
        } else {
          ctx.rect(lx - 3.4, ly - 3.4, 6.8, 6.8);
        }
        ctx.fill();
        ctx.stroke();

        const shortName = lp.name.length > 18 ? `${lp.name.slice(0, 17)}…` : lp.name;
        const lw = ctx.measureText(shortName).width + 6;
        const lyText = ly - (lp.category === 'tea_estate' ? 8 : 6.4);
        const box = { x1: lx - lw * 0.5, y1: lyText - 9, x2: lx + lw * 0.5, y2: lyText + 3 };
        const overlaps = placedLabels.some((b) => !(box.x2 < b.x1 || box.x1 > b.x2 || box.y2 < b.y1 || box.y1 > b.y2));
        if (!overlaps) {
          placedLabels.push(box);
          ctx.fillStyle =
            lp.category === 'tea_estate'
              ? 'rgba(134, 239, 172, 0.92)'
              : lp.category === 'cafe'
                ? 'rgba(249, 168, 212, 0.88)'
                : lp.category === 'food'
                  ? 'rgba(252, 165, 165, 0.9)'
                  : lp.category === 'market'
                    ? 'rgba(253, 186, 116, 0.92)'
                    : lp.category === 'shop'
                      ? 'rgba(147, 197, 253, 0.9)'
                      : 'rgba(253, 230, 138, 0.9)';
          ctx.fillText(shortName, lx, lyText);
        }
      }

      // Golden GPS Dijkstra route line
      if (routePoints.length >= 2) {
        ctx.strokeStyle = '#f4c44e';
        ctx.lineWidth = 3.0;
        ctx.setLineDash([6, 4]);
        ctx.beginPath();
        routePoints.forEach((rp, idx) => {
          if (idx === 0) ctx.moveTo(tx(rp.x), tz(rp.z));
          else ctx.lineTo(tx(rp.x), tz(rp.z));
        });
        ctx.stroke();
        ctx.setLineDash([]);
      }

      if (customWaypoint) {
        ctx.strokeStyle = '#f4c44e';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(tx(customWaypoint.x), tz(customWaypoint.z), 8, 0, Math.PI * 2);
        ctx.stroke();
      }

      if (parkedVehiclePos) {
        const vx = tx(parkedVehiclePos.x);
        const vy = tz(parkedVehiclePos.z);
        ctx.fillStyle = '#f8f5ee';
        ctx.strokeStyle = '#14191c';
        ctx.lineWidth = 1.5;
        ctx.fillRect(vx - 4, vy - 4, 8, 8);
        ctx.strokeRect(vx - 4, vy - 4, 8, 8);
      }

      // Player Position
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#c83232';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(tx(playerX), tz(playerZ), 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Draw PAN BAZAR (OSM 1:1m) pill badge on top of all markers & rings
      if (!USE_OLD_WORLD && pbGraph) {
        const titleX = tx(pbGraph.spawn.x);
        const titleY = tz(pbGraph.spawn.z) - 28;
        const titleText = 'PAN BAZAR (OSM 1:1m)';
        ctx.font = '700 9.5px "Plus Jakarta Sans", sans-serif';
        ctx.textAlign = 'center';
        const tw = ctx.measureText(titleText).width + 14;
        ctx.fillStyle = 'rgba(15, 23, 28, 0.94)';
        ctx.fillRect(titleX - tw * 0.5, titleY - 10, tw, 15);
        ctx.strokeStyle = 'rgba(224, 169, 43, 0.7)';
        ctx.lineWidth = 1;
        ctx.strokeRect(titleX - tw * 0.5, titleY - 10, tw, 15);
        ctx.fillStyle = '#f8f2e4';
        ctx.fillText(titleText, titleX, titleY + 1);
      }

      ctx.restore();
    };

    drawRef.current = renderMap;
    renderMap();
  }, [playerX, playerZ, customWaypoint, routePoints, parkedVehiclePos, lockedExits, landmarkPins, railTrackPoints, railTrains, colorblind, pinFilter, pbGraph, minX, maxX, minZ, maxZ]);

  const adjustZoom = (factor: number) => {
    const v = viewRef.current;
    v.zoom = Math.max(0.85, Math.min(3.5, v.zoom * factor));
    if (v.zoom <= 1.02) {
      v.panX = 0;
      v.panY = 0;
    }
    drawRef.current();
  };

  const resetView = () => {
    viewRef.current = { zoom: 1, panX: 0, panY: 0 };
    drawRef.current();
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    adjustZoom(e.deltaY < 0 ? 1.18 : 1 / 1.18);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    dragRef.current = {
      active: true,
      moved: false,
      startX: e.clientX,
      startY: e.clientY,
      basePanX: viewRef.current.panX,
      basePanY: viewRef.current.panY,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const d = dragRef.current;
    const canvas = ref.current;
    if (!d.active || !canvas) return;
    const rect = canvas.getBoundingClientRect();
    const dx = e.clientX - d.startX;
    const dy = e.clientY - d.startY;
    if (Math.hypot(dx, dy) > 5) d.moved = true;
    const scaleX = 680 / Math.max(1, rect.width);
    const scaleY = 440 / Math.max(1, rect.height);
    const maxPan = 280 * Math.max(0.6, viewRef.current.zoom);
    viewRef.current.panX = Math.max(-maxPan, Math.min(maxPan, d.basePanX + dx * scaleX));
    viewRef.current.panY = Math.max(-maxPan, Math.min(maxPan, d.basePanY + dy * scaleY));
    drawRef.current();
  };

  const handlePointerUp = () => {
    dragRef.current.active = false;
  };

  const handleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (dragRef.current.moved) {
      dragRef.current.moved = false;
      return;
    }
    if (!onPickWaypoint || !ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * 680;
    const py = ((e.clientY - rect.top) / rect.height) * 440;
    const { zoom, panX, panY } = viewRef.current;
    const bx = (px - 340 - panX) / zoom + 340;
    const by = (py - 220 - panY) / zoom + 220;
    const wx = ((bx - 18) / (680 - 36)) * (maxX - minX) + minX;
    const wz = ((by - 18) / (440 - 36)) * (maxZ - minZ) + minZ;
    onPickWaypoint(wx, wz);
  };

  return (
    <div className="relative">
      <canvas
        ref={ref}
        onClick={handleClick}
        onWheel={handleWheel}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className="w-full h-auto rounded-lg border border-white/10 cursor-crosshair select-none touch-none"
        aria-label="Full Guwahati City Road & Bridge Map"
      />
      <div className="absolute top-2.5 right-2.5 flex items-center gap-1">
        <button
          type="button"
          onClick={() => adjustZoom(1.25)}
          className="w-7 h-7 rounded bg-[#12171a]/88 hover:bg-[#1e262b] border border-white/20 text-white text-sm font-bold leading-none"
          title="Zoom in"
          aria-label="Zoom in map"
        >
          +
        </button>
        <button
          type="button"
          onClick={() => adjustZoom(0.8)}
          className="w-7 h-7 rounded bg-[#12171a]/88 hover:bg-[#1e262b] border border-white/20 text-white text-sm font-bold leading-none"
          title="Zoom out"
          aria-label="Zoom out map"
        >
          −
        </button>
        <button
          type="button"
          onClick={resetView}
          className="px-2 h-7 rounded bg-[#12171a]/88 hover:bg-[#1e262b] border border-white/20 text-white/85 text-[10px] font-semibold"
          title="Reset zoom & pan"
        >
          Reset
        </button>
      </div>
    </div>
  );
}
