import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import { MapContainer, TileLayer, CircleMarker, Marker, Polyline, Popup, Tooltip, useMap } from 'react-leaflet';
import {
  HardHat,
  Layers,
  ShieldCheck,
  Flame,
  Cpu,
  Radar,
  Maximize2,
  X,
  AlertCircle,
  CheckCircle2,
  Info,
  Thermometer,
  Wind,
} from 'lucide-react';
import {
  ActiveDispatch,
  DispatchNotice,
  FullSystemSnapshot,
  MonitorNode,
  NodeVisualStatus,
} from '../types';
import { apiRequest } from '../lib/api';

type MapLayerMode = 'status' | 'temp' | 'smoke';

interface MapViewProps {
  snapshot: FullSystemSnapshot;
  focusedNodeId: string | null;
  onFocusedNodeHandled: () => void;
  highlightedRoute: [number, number][] | null;
  onClearHighlightedRoute: () => void;
  activeDispatches: ActiveDispatch[];
  onDispatchTrc: (nodeId?: string) => Promise<void>;
  busyMsg: string | null;
  dispatchNotice: DispatchNotice | null;
  onDismissNotice: () => void;
  onRefresh: () => Promise<void>;
  onOpenDeviceSim: (nodeId: string) => void;
}

const FlyToNode: React.FC<{
  node: MonitorNode | undefined;
  onHandled: () => void;
}> = ({ node, onHandled }) => {
  const map = useMap();
  const nodeId = node?.id ?? null;
  const lat = node?.latitude;
  const lng = node?.longitude;

  useEffect(() => {
    if (nodeId && lat !== undefined && lng !== undefined) {
      map.flyTo([lat, lng], 14, { duration: 0.9 });
      onHandled();
    }
  }, [nodeId, lat, lng, map, onHandled]);

  return null;
};

const FitAllBounds: React.FC<{
  nodes: MonitorNode[];
  resetSignal: number;
}> = ({ nodes, resetSignal }) => {
  const map = useMap();
  const nodesRef = useRef<MonitorNode[]>(nodes);
  const lastHandledSignalRef = useRef<number>(0);

  useEffect(() => {
    nodesRef.current = nodes;
  }, [nodes]);

  useEffect(() => {
    if (resetSignal === 0 || resetSignal === lastHandledSignalRef.current) return;
    lastHandledSignalRef.current = resetSignal;

    const currentNodes = nodesRef.current;
    if (currentNodes.length === 0) {
      map.setView([-7.758, 112.605], 12, { animate: true });
      return;
    }
    const bounds: [number, number][] = currentNodes.map((n) => [n.latitude, n.longitude]);
    map.fitBounds(bounds, { padding: [36, 36], maxZoom: 13, animate: true });
  }, [resetSignal, map]);

  return null;
};

/**
 * Compute cumulative Euclidean arc-lengths along a polyline for uniform-speed linear interpolation.
 */
function buildCumulativeDistances(coords: [number, number][]): number[] {
  if (coords.length === 0) return [];
  const cumulative = [0];
  let total = 0;
  for (let i = 1; i < coords.length; i += 1) {
    const dLat = coords[i][0] - coords[i - 1][0];
    const dLng = coords[i][1] - coords[i - 1][1];
    total += Math.hypot(dLat, dLng);
    cumulative.push(total);
  }
  return cumulative;
}

/**
 * Sample an interpolated [lat, lng] point and horizontal facing direction along a polyline.
 */
function samplePolylineAtFraction(
  coords: [number, number][],
  cumulative: number[],
  fraction: number,
): { pos: [number, number]; facingLeft: boolean } {
  if (coords.length === 0) {
    return { pos: [-7.758, 112.605], facingLeft: true };
  }
  if (coords.length === 1) {
    return { pos: coords[0], facingLeft: true };
  }

  const clamped = Math.max(0, Math.min(1, fraction));
  const totalLen = cumulative[cumulative.length - 1] ?? 0;

  if (totalLen <= 1e-12) {
    return { pos: coords[0], facingLeft: true };
  }

  const targetDist = clamped * totalLen;
  let segIdx = 0;
  while (segIdx < cumulative.length - 2 && cumulative[segIdx + 1] < targetDist) {
    segIdx += 1;
  }

  const segStart = cumulative[segIdx];
  const segEnd = cumulative[segIdx + 1];
  const segLen = segEnd - segStart;
  const localT = segLen > 1e-12 ? (targetDist - segStart) / segLen : 0;

  const p0 = coords[segIdx];
  const p1 = coords[segIdx + 1];
  const lat = p0[0] + (p1[0] - p0[0]) * localT;
  const lng = p0[1] + (p1[1] - p0[1]) * localT;
  const facingLeft = p1[1] - p0[1] <= 0;

  return { pos: [lat, lng], facingLeft };
}

/**
 * Create a Leaflet DivIcon SVG for a TRC foot responder with backpack pump (and water spray/steam when extinguishing).
 */
function createTrcWalkerIcon(
  color: string,
  stage: ActiveDispatch['stage'],
  facingLeft: boolean,
): L.DivIcon {
  const isExtinguishing = stage === 'Memadamkan';
  const width = isExtinguishing ? 68 : 42;
  const height = 46;
  const anchorX = isExtinguishing ? 44 : 21;
  const anchorY = 38;

  // Flip character horizontally when heading east (right)
  const flipTransform = facingLeft ? '' : 'translate(42, 0) scale(-1, 1)';
  const walkerBodyTransform = isExtinguishing ? 'translate(24, 0)' : '';

  const waterAndSteamSvg = isExtinguishing
    ? `
      <g>
        <!-- Water stream arc from nozzle to fire target -->
        <path d="M 32 23 Q 19 16 7 29" fill="none" stroke="#38bdf8" stroke-width="4.5" stroke-linecap="round" opacity="0.45" />
        <path d="M 32 23 Q 19 16 7 29" fill="none" stroke="#e0f2fe" stroke-width="2.2" stroke-linecap="round" class="sim-water-stream" />
        <!-- Splash droplets -->
        <circle cx="7" cy="29" r="2.2" fill="#7dd3fc" />
        <circle cx="11" cy="26" r="1.5" fill="#bae6fd" />
        <!-- Rising steam puffs -->
        <circle cx="8" cy="24" r="4.2" fill="#f8fafc" opacity="0.88" class="sim-steam" />
        <circle cx="13" cy="21" r="3.4" fill="#e2e8f0" opacity="0.82" class="sim-steam" style="animation-delay:0.35s" />
        <circle cx="5" cy="20" r="3.0" fill="#f8fafc" opacity="0.78" class="sim-steam" style="animation-delay:0.7s" />
      </g>
    `
    : '';

  const walkerSvg = `
    <g transform="${walkerBodyTransform}">
      <g transform="${isExtinguishing ? '' : flipTransform}">
        <!-- Unit identity ground ring -->
        <ellipse cx="21" cy="39" rx="11" ry="4.2" fill="${color}" opacity="0.28" />
        <ellipse cx="21" cy="39" rx="7.5" ry="2.8" fill="none" stroke="${color}" stroke-width="1.8" />

        <g class="${isExtinguishing ? '' : 'map-trc-bob'}">
          <!-- Backpack jet-shooter water tank -->
          <rect x="23" y="16" width="7.5" height="13.5" rx="2.5" fill="#ea580c" stroke="#fed7aa" stroke-width="0.9" />
          <rect x="25" y="13.5" width="3.8" height="2.6" rx="0.8" fill="#334155" />
          <circle cx="26.8" cy="22.5" r="2" fill="${color}" stroke="#ffffff" stroke-width="0.8" />

          <!-- Legs / hiking boots -->
          <line x1="19" y1="29" x2="15.5" y2="38" stroke="#0f172a" stroke-width="3.2" stroke-linecap="round" class="${isExtinguishing ? '' : 'map-trc-leg-a'}" />
          <line x1="22.5" y1="29" x2="26" y2="38" stroke="#1e293b" stroke-width="3.2" stroke-linecap="round" class="${isExtinguishing ? '' : 'map-trc-leg-b'}" />

          <!-- Torso with high-vis reflective vest -->
          <rect x="16" y="17" width="8.5" height="13.5" rx="2.6" fill="#f97316" stroke="#ffffff" stroke-width="0.7" />
          <rect x="16.4" y="21.5" width="7.7" height="2" fill="#fef08a" />
          <rect x="16.4" y="25.5" width="7.7" height="1.7" fill="#fef08a" />

          <!-- Head & yellow SAR safety helmet -->
          <circle cx="20.2" cy="12.5" r="4.1" fill="#fde68a" />
          <path d="M 15.2 12 C 15.2 6.8 25.2 6.8 25.2 12 Z" fill="#facc15" stroke="#a16207" stroke-width="0.9" />
          <rect x="14.2" y="11.3" width="9.2" height="1.6" rx="0.8" fill="#eab308" />

          <!-- Arm & jet-shooter spray nozzle -->
          <line x1="17.8" y1="20.5" x2="11" y2="23" stroke="#f97316" stroke-width="2.6" stroke-linecap="round" />
          <line x1="12.5" y1="23" x2="7.5" y2="23" stroke="#64748b" stroke-width="2.2" stroke-linecap="round" />
        </g>
      </g>
    </g>
  `;

  return L.divIcon({
    className: 'map-custom-icon',
    html: `
      <div style="width:${width}px;height:${height}px;pointer-events:auto;filter:drop-shadow(0 2px 3px rgba(15,23,42,0.45));">
        <svg width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" xmlns="http://www.w3.org/2000/svg">
          ${waterAndSteamSvg}
          ${walkerSvg}
        </svg>
      </div>
    `,
    iconSize: [width, height],
    iconAnchor: [anchorX, anchorY],
    tooltipAnchor: [0, -34],
  });
}

/**
 * Create a distinct basecamp tent DivIcon for the 4 official Posko nodes.
 */
function createPoskoIcon(badgeColor: string, isPatrolCursor: boolean, statusRingColor?: string): L.DivIcon {
  const size = 44;
  const patrolRing = isPatrolCursor
    ? `<div class="patrol-pulse" style="position:absolute;inset:2px;border-radius:9999px;border:3px solid #0f172a;background:rgba(16,185,129,0.18);"></div>`
    : '';
  const alertRing = statusRingColor
    ? `<div class="map-fire-ripple" style="position:absolute;top:50%;left:50%;width:28px;height:28px;border-radius:9999px;border:2.5px solid ${statusRingColor};"></div>`
    : '';

  return L.divIcon({
    className: 'map-custom-icon',
    html: `
      <div style="position:relative;width:${size}px;height:${size}px;display:flex;align-items:center;justify-content:center;">
        ${patrolRing}
        ${alertRing}
        <div style="position:relative;width:28px;height:28px;border-radius:9px;background:${badgeColor};border:2.5px solid ${isPatrolCursor ? '#0f172a' : '#ffffff'};box-shadow:0 2px 6px rgba(15,23,42,0.42);display:flex;align-items:center;justify-content:center;">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M3.5 21 14 3" />
            <path d="M20.5 21 10 3" />
            <path d="M15.5 21 12 15l-3.5 6" />
            <path d="M2 21h20" />
          </svg>
        </div>
      </div>
    `,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    tooltipAnchor: [0, -16],
    popupAnchor: [0, -14],
  });
}

/**
 * Create an animated DivIcon for critical hotspots (kebakaran, asap_tinggi, ditangani) or the active monitoring focus.
 */
function createAnimatedNodeIcon(
  variant: 'fire' | 'smoke' | 'handled' | 'patrol',
  fillColor: string,
  isPatrolCursor: boolean,
): L.DivIcon {
  const size = 44;

  const patrolRing = isPatrolCursor
    ? `<div class="patrol-pulse" style="position:absolute;inset:2px;border-radius:9999px;border:3px solid #0f172a;background:rgba(15,23,42,0.1);"></div>`
    : '';

  if (variant === 'fire') {
    return L.divIcon({
      className: 'map-custom-icon',
      html: `
        <div style="position:relative;width:${size}px;height:${size}px;display:flex;align-items:center;justify-content:center;">
          <div class="map-fire-ripple" style="position:absolute;top:50%;left:50%;width:22px;height:22px;border-radius:9999px;border:2.5px solid #dc2626;background:rgba(220,38,38,0.22);"></div>
          <div class="map-fire-ripple-delay" style="position:absolute;top:50%;left:50%;width:22px;height:22px;border-radius:9999px;border:2px solid #ef4444;"></div>
          ${patrolRing}
          <div style="position:relative;width:24px;height:24px;border-radius:9999px;background:#dc2626;border:2.5px solid ${isPatrolCursor ? '#0f172a' : '#ffffff'};box-shadow:0 2px 6px rgba(220,38,38,0.55);display:flex;align-items:center;justify-content:center;">
            <svg width="13" height="13" viewBox="0 0 24 24" class="map-flame-beat" xmlns="http://www.w3.org/2000/svg">
              <path d="M12 2c.6 3.5 3.8 5.2 4.8 8.4.7 2.2.1 5.1-1.9 6.8-.9.8-2 1.3-3.1 1.3-2.9 0-5.3-2.4-5.3-5.4 0-2.5 1.3-4.6 2.8-6.4.4 1.3 1.1 2.2 2 2.6-.2-2.6.1-5.1.7-7.3z" fill="#fef08a" />
              <path d="M12 10.5c1.1 1.6 2.1 2.7 2.1 4.4 0 1.3-1 2.3-2.1 2.3s-2.1-1-2.1-2.3c0-1.4.8-2.6 2.1-4.4z" fill="#ffffff" />
            </svg>
          </div>
        </div>
      `,
      iconSize: [size, size],
      iconAnchor: [size / 2, size / 2],
      tooltipAnchor: [0, -14],
      popupAnchor: [0, -12],
    });
  }

  if (variant === 'smoke') {
    return L.divIcon({
      className: 'map-custom-icon',
      html: `
        <div style="position:relative;width:${size}px;height:${size}px;display:flex;align-items:center;justify-content:center;">
          <div class="map-amber-pulse" style="position:absolute;top:50%;left:50%;width:22px;height:22px;border-radius:9999px;background:rgba(245,158,11,0.34);border:2px solid #d97706;"></div>
          ${patrolRing}
          <div style="position:relative;width:19px;height:19px;border-radius:9999px;background:${fillColor};border:2.5px solid ${isPatrolCursor ? '#0f172a' : '#ffffff'};box-shadow:0 1px 5px rgba(180,83,9,0.45);"></div>
        </div>
      `,
      iconSize: [size, size],
      iconAnchor: [size / 2, size / 2],
      tooltipAnchor: [0, -12],
      popupAnchor: [0, -10],
    });
  }

  if (variant === 'handled') {
    return L.divIcon({
      className: 'map-custom-icon',
      html: `
        <div style="position:relative;width:${size}px;height:${size}px;display:flex;align-items:center;justify-content:center;">
          <div class="map-handled-pulse" style="position:absolute;top:50%;left:50%;width:20px;height:20px;border-radius:9999px;background:rgba(234,88,12,0.28);border:2px solid #ea580c;"></div>
          ${patrolRing}
          <div style="position:relative;width:18px;height:18px;border-radius:9999px;background:${fillColor};border:2.5px solid ${isPatrolCursor ? '#0f172a' : '#ffffff'};box-shadow:0 1px 5px rgba(234,88,12,0.45);"></div>
        </div>
      `,
      iconSize: [size, size],
      iconAnchor: [size / 2, size / 2],
      tooltipAnchor: [0, -12],
      popupAnchor: [0, -10],
    });
  }

  // Patrol radar cursor on a non-critical node (or temp/smoke layer)
  return L.divIcon({
    className: 'map-custom-icon',
    html: `
      <div style="position:relative;width:${size}px;height:${size}px;display:flex;align-items:center;justify-content:center;">
        ${patrolRing}
        <div style="position:relative;width:18px;height:18px;border-radius:9999px;background:${fillColor};border:3px solid #0f172a;box-shadow:0 1px 5px rgba(15,23,42,0.45);"></div>
      </div>
    `,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    tooltipAnchor: [0, -12],
    popupAnchor: [0, -10],
  });
}

/**
 * Smoothly interpolated TRC foot responder marker driven by requestAnimationFrame along OSM route polylines.
 */
const AnimatedTrcMarker: React.FC<{ dispatch: ActiveDispatch }> = ({ dispatch }) => {
  const markerRef = useRef<L.Marker | null>(null);

  const activeCoords = useMemo(
    () => (dispatch.stage === 'Kembali ke Posko' ? [...dispatch.routeCoords].reverse() : dispatch.routeCoords),
    [dispatch.routeCoords, dispatch.stage],
  );

  const cumulativeDist = useMemo(() => buildCumulativeDistances(activeCoords), [activeCoords]);

  const targetFraction =
    dispatch.stage === 'Kembali ke Posko' ? dispatch.progress / 100 : dispatch.travelProgress / 100;

  const initialSample = useMemo(
    () => samplePolylineAtFraction(activeCoords, cumulativeDist, targetFraction),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const [facingLeft, setFacingLeft] = useState<boolean>(initialSample.facingLeft);
  const facingLeftRef = useRef<boolean>(initialSample.facingLeft);
  const displayFractionRef = useRef<number>(targetFraction);
  const prevStageRef = useRef<ActiveDispatch['stage']>(dispatch.stage);

  useEffect(() => {
    // Reset displayed fraction cleanly when entering the return-to-post leg
    if (prevStageRef.current !== 'Kembali ke Posko' && dispatch.stage === 'Kembali ke Posko') {
      displayFractionRef.current = 0;
    }
    prevStageRef.current = dispatch.stage;

    const startFraction = displayFractionRef.current;
    const endFraction = targetFraction;
    const durationMs = 620;
    const startTime = performance.now();
    let rafId = 0;

    const step = (now: number) => {
      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / durationMs);
      const currentFrac = startFraction + (endFraction - startFraction) * t;
      displayFractionRef.current = currentFrac;

      const sample = samplePolylineAtFraction(activeCoords, cumulativeDist, currentFrac);
      if (markerRef.current) {
        markerRef.current.setLatLng(sample.pos);
      }
      if (sample.facingLeft !== facingLeftRef.current) {
        facingLeftRef.current = sample.facingLeft;
        setFacingLeft(sample.facingLeft);
      }

      if (t < 1) {
        rafId = requestAnimationFrame(step);
      }
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [activeCoords, cumulativeDist, targetFraction, dispatch.stage]);

  const icon = useMemo(
    () => createTrcWalkerIcon(dispatch.color, dispatch.stage, facingLeft),
    [dispatch.color, dispatch.stage, facingLeft],
  );

  const activeStopCode = dispatch.extinguishingNodeCode ?? dispatch.targetCode;
  const initialPos = useMemo(
    () => samplePolylineAtFraction(activeCoords, cumulativeDist, displayFractionRef.current).pos,
    // Keep initial React prop stable; live updates move via setLatLng for 60fps smoothness
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [dispatch.id, dispatch.stage],
  );

  return (
    <Marker ref={markerRef} position={initialPos} icon={icon} zIndexOffset={600}>
      <Tooltip permanent direction="top" offset={[0, -4]}>
        <span className="font-bold text-[11px]">
          {dispatch.responderName} ({dispatch.stage}
          {dispatch.stage === 'Memadamkan' ? ` • ${activeStopCode}` : ''})
        </span>
      </Tooltip>
    </Marker>
  );
};

/**
 * Compute thermal or CO smoke halo/aura layers for a monitor node.
 */
function getLayerAura(
  node: MonitorNode,
  layerMode: MapLayerMode,
): { outerRadius: number; outerOpacity: number; innerRadius?: number; innerOpacity?: number; color: string } | null {
  if (layerMode === 'temp') {
    if (node.tempC >= 50) {
      return { outerRadius: 36, outerOpacity: 0.28, innerRadius: 21, innerOpacity: 0.26, color: '#dc2626' };
    }
    if (node.tempC >= 38) {
      return { outerRadius: 27, outerOpacity: 0.24, innerRadius: 16, innerOpacity: 0.2, color: '#f97316' };
    }
    if (node.tempC >= 32) {
      return { outerRadius: 20, outerOpacity: 0.18, color: '#eab308' };
    }
    return { outerRadius: 14, outerOpacity: 0.12, color: '#10b981' };
  }

  if (layerMode === 'smoke') {
    if (node.smokePpm >= 300) {
      return { outerRadius: 40, outerOpacity: 0.3, innerRadius: 23, innerOpacity: 0.28, color: '#7c3aed' };
    }
    if (node.smokePpm >= 180) {
      return { outerRadius: 30, outerOpacity: 0.25, innerRadius: 18, innerOpacity: 0.22, color: '#d97706' };
    }
    if (node.smokePpm >= 100) {
      return { outerRadius: 22, outerOpacity: 0.2, color: '#f59e0b' };
    }
    return { outerRadius: 14, outerOpacity: 0.12, color: '#0ea5e9' };
  }

  return null;
}

export const MapView: React.FC<MapViewProps> = ({
  snapshot,
  focusedNodeId,
  onFocusedNodeHandled,
  highlightedRoute,
  onClearHighlightedRoute,
  activeDispatches,
  onDispatchTrc,
  busyMsg,
  dispatchNotice,
  onDismissNotice,
  onRefresh,
  onOpenDeviceSim,
}) => {
  const [layerMode, setLayerMode] = useState<MapLayerMode>('status');
  const [statusFilter, setStatusFilter] = useState<'all' | NodeVisualStatus>('all');
  const [localBusyMsg, setLocalBusyMsg] = useState<string | null>(null);
  const [resetViewSignal, setResetViewSignal] = useState(0);

  const focusedNode = useMemo(
    () => (focusedNodeId ? snapshot.nodes.find((n) => n.id === focusedNodeId) : undefined),
    [snapshot.nodes, focusedNodeId],
  );

  const activeDispatchByResponderId = useMemo(
    () => new Map(activeDispatches.map((d) => [d.responderId, d])),
    [activeDispatches],
  );

  const handledNodeIds = useMemo(() => {
    const set = new Set<string>();
    for (const d of activeDispatches) {
      if (d.stage === 'Kembali ke Posko') continue;
      set.add(d.targetNodeId);
      if (d.extinguishingNodeId) set.add(d.extinguishingNodeId);
    }
    return set;
  }, [activeDispatches]);

  const handleQuickAction = async (nodeId: string, preset: 'kebakaran' | 'asap_tinggi' | 'siaga' | 'padam') => {
    setLocalBusyMsg(`Memperbarui sensor ${nodeId}...`);
    try {
      await apiRequest('/simulation/quick-action', {
        method: 'POST',
        body: JSON.stringify({ nodeId, preset }),
      });
      await onRefresh();
    } finally {
      setLocalBusyMsg(null);
    }
  };

  const getMarkerStyle = (node: MonitorNode) => {
    if (layerMode === 'temp') {
      const color =
        node.tempC >= 50 ? '#dc2626' : node.tempC >= 38 ? '#f97316' : node.tempC >= 32 ? '#eab308' : '#10b981';
      return { color, radius: node.tempC >= 45 ? 10 : 7.5 };
    }
    if (layerMode === 'smoke') {
      const color =
        node.smokePpm >= 300 ? '#7c3aed' : node.smokePpm >= 180 ? '#d97706' : node.smokePpm >= 100 ? '#f59e0b' : '#0ea5e9';
      return { color, radius: node.smokePpm >= 200 ? 10 : 7.5 };
    }
    const mapColor: Record<NodeVisualStatus, string> = {
      kebakaran: '#dc2626',
      asap_tinggi: '#d97706',
      siaga: '#eab308',
      ditangani: '#ea580c',
      aman: node.type === 'posko' ? '#047857' : '#10b981',
    };
    return {
      color: mapColor[node.visualStatus],
      radius: node.type === 'posko' ? 10 : node.visualStatus === 'kebakaran' ? 11 : 7,
    };
  };

  const filteredNodes = snapshot.nodes.filter((n) => statusFilter === 'all' || n.visualStatus === statusFilter);
  const nodeById = useMemo(() => new Map(snapshot.nodes.map((n) => [n.id, n])), [snapshot.nodes]);
  const patrolNodeId = snapshot.linkedList.currentPatrol?.nodeId ?? null;
  const activeBusyMessage = localBusyMsg ?? busyMsg;

  const filterCards: Array<{ key: 'all' | NodeVisualStatus; label: string; count: number; cls: string }> = [
    { key: 'all', label: 'Semua', count: snapshot.nodes.length, cls: 'border-slate-300 bg-white text-slate-800' },
    {
      key: 'kebakaran',
      label: 'Kebakaran',
      count: snapshot.nodes.filter((n) => n.visualStatus === 'kebakaran').length,
      cls: 'border-red-300 bg-red-50 text-red-800',
    },
    {
      key: 'asap_tinggi',
      label: 'Asap Tinggi',
      count: snapshot.nodes.filter((n) => n.visualStatus === 'asap_tinggi').length,
      cls: 'border-amber-300 bg-amber-50 text-amber-800',
    },
    {
      key: 'siaga',
      label: 'Siaga',
      count: snapshot.nodes.filter((n) => n.visualStatus === 'siaga').length,
      cls: 'border-yellow-300 bg-yellow-50 text-yellow-800',
    },
    {
      key: 'ditangani',
      label: 'Ditangani',
      count: snapshot.nodes.filter((n) => n.visualStatus === 'ditangani').length,
      cls: 'border-orange-300 bg-orange-50 text-orange-800',
    },
    {
      key: 'aman',
      label: 'Aman',
      count: snapshot.nodes.filter((n) => n.visualStatus === 'aman').length,
      cls: 'border-emerald-300 bg-emerald-50 text-emerald-800',
    },
  ];

  const renderNodePopup = (node: MonitorNode) => {
    const isSafeNode = node.visualStatus === 'aman';
    const isNodeHandled = handledNodeIds.has(node.id);
    const disableDispatchBtn = isSafeNode || isNodeHandled;

    return (
      <Popup minWidth={250}>
        <div className="space-y-2 text-xs">
          <div className="flex items-center justify-between gap-2">
            <div className="font-bold text-slate-900 text-sm">
              {node.code} — {node.name}
            </div>
            {node.type === 'posko' && (
              <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-bold shrink-0">
                POSKO
              </span>
            )}
          </div>
          <div className="grid grid-cols-2 gap-1.5 text-center">
            <div className="rounded bg-red-50 p-1.5">
              <div className="text-[10px] text-slate-500">Suhu</div>
              <div className="font-bold text-red-700">{node.tempC}°C</div>
            </div>
            <div className="rounded bg-amber-50 p-1.5">
              <div className="text-[10px] text-slate-500">Asap/CO</div>
              <div className="font-bold text-amber-800">{node.smokePpm} ppm</div>
            </div>
            <div className="rounded bg-sky-50 p-1.5">
              <div className="text-[10px] text-slate-500">Kel. Udara</div>
              <div className="font-bold text-sky-700">{node.humidityPct}%</div>
            </div>
            <div className="rounded bg-emerald-50 p-1.5">
              <div className="text-[10px] text-slate-500">Kel. Tanah</div>
              <div className="font-bold text-emerald-700">{node.soilMoisturePct}%</div>
            </div>
          </div>

          <div className="pt-1 border-t border-slate-200 grid grid-cols-2 gap-1.5">
            <button
              onClick={() => handleQuickAction(node.id, 'kebakaran')}
              className="px-2 py-1.5 rounded bg-red-600 text-white font-semibold text-[11px]"
            >
              Picu Kebakaran
            </button>
            <button
              onClick={() => handleQuickAction(node.id, 'asap_tinggi')}
              className="px-2 py-1.5 rounded bg-amber-500 text-white font-semibold text-[11px]"
            >
              Picu Asap Tinggi
            </button>
            <button
              onClick={() => handleQuickAction(node.id, 'padam')}
              className="px-2 py-1.5 rounded bg-emerald-600 text-white font-semibold text-[11px]"
            >
              Padamkan / Aman
            </button>
            <button
              onClick={() => onDispatchTrc(node.id)}
              disabled={disableDispatchBtn}
              title={
                isSafeNode
                  ? 'Titik berstatus aman tidak memerlukan pengerahan Regu TRC'
                  : isNodeHandled
                    ? 'Titik ini sedang ditangani oleh Regu TRC'
                    : 'Kerahkan Regu TRC terdekat via Dijkstra'
              }
              className="px-2 py-1.5 rounded bg-orange-600 hover:bg-orange-700 disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed text-white font-semibold text-[11px]"
            >
              {isNodeHandled ? 'Sedang Ditangani' : 'Kirim TRC'}
            </button>
          </div>
          <button
            onClick={() => onOpenDeviceSim(node.id)}
            className="w-full inline-flex items-center justify-center gap-1 py-1.5 rounded border border-slate-300 hover:bg-slate-50 text-slate-800 font-semibold text-[11px]"
          >
            <Cpu className="w-3.5 h-3.5" /> Lihat Skematik Perangkat
          </button>
        </div>
      </Popup>
    );
  };

  return (
    <div className="space-y-4">
      {/* Live Toolbar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-bold text-slate-500 flex items-center gap-1 mr-1">
            <Layers className="w-3.5 h-3.5" /> Layer:
          </span>
          {[
            { id: 'status' as MapLayerMode, label: 'Status Hotspot' },
            { id: 'temp' as MapLayerMode, label: 'Peta Suhu / Panas' },
            { id: 'smoke' as MapLayerMode, label: 'Peta Sebaran Asap (CO)' },
          ].map((m) => (
            <button
              key={m.id}
              onClick={() => setLayerMode(m.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                layerMode === m.id ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => onDispatchTrc()}
            title="Kerahkan Regu TRC terdekat via Dijkstra ke titik Kebakaran / Asap Tinggi paling mendesak"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold"
          >
            <HardHat className="w-3.5 h-3.5" /> Kirim Regu TRC
          </button>
        </div>
      </div>

      {/* Area Health & Clickable Status Filter Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
        <div className="rounded-xl bg-emerald-950 text-white p-3 flex flex-col justify-between">
          <div className="text-[11px] text-emerald-300 font-semibold flex items-center gap-1">
            <ShieldCheck className="w-3.5 h-3.5" /> Kesehatan Kawasan
          </div>
          <div className="text-2xl font-extrabold mt-1">{snapshot.areaHealthPct}%</div>
        </div>

        {filterCards.map((c) => (
          <button
            key={c.key}
            onClick={() => setStatusFilter(c.key)}
            className={`rounded-xl border-2 p-2.5 text-left transition-all ${c.cls} ${
              statusFilter === c.key ? 'ring-2 ring-slate-900 ring-offset-1' : 'opacity-85 hover:opacity-100'
            }`}
          >
            <div className="text-[11px] font-semibold">{c.label}</div>
            <div className="text-xl font-extrabold mt-0.5">{c.count}</div>
          </button>
        ))}
      </div>

      {activeBusyMessage && (
        <div className="rounded-xl bg-slate-900 text-emerald-300 px-3.5 py-2 text-xs font-medium">
          {activeBusyMessage}
        </div>
      )}

      {dispatchNotice && (
        <div
          className={`rounded-xl border px-3.5 py-2.5 text-xs font-medium flex items-center justify-between gap-2 ${
            dispatchNotice.type === 'error'
              ? 'bg-red-50 border-red-200 text-red-800'
              : dispatchNotice.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-amber-50 border-amber-200 text-amber-900'
          }`}
        >
          <div className="flex items-center gap-2">
            {dispatchNotice.type === 'error' ? (
              <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
            ) : dispatchNotice.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
            ) : (
              <Info className="w-4 h-4 shrink-0 text-amber-600" />
            )}
            <span>{dispatchNotice.message}</span>
          </div>
          <button
            onClick={onDismissNotice}
            title="Tutup notifikasi"
            className="p-1 rounded hover:bg-black/5 shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Map + Regu TRC Sidebar */}
      <div className="grid lg:grid-cols-12 gap-4">
        <div className="lg:col-span-9 rounded-2xl overflow-hidden border border-canvas-line bg-white shadow-sm h-[560px] relative isolate z-0">
          {/* Floating Map Controls (Reset View + Clear Highlighted Route) */}
          <div className="absolute top-3 right-3 z-[400] flex flex-col items-end gap-2">
            <button
              onClick={() => setResetViewSignal((s) => s + 1)}
              title="Kembalikan kamera agar menampilkan seluruh titik kawasan"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/95 hover:bg-white text-slate-800 border border-slate-300 shadow-md text-xs font-bold backdrop-blur-sm"
            >
              <Maximize2 className="w-3.5 h-3.5 text-emerald-700" /> Reset View
            </button>

            {highlightedRoute && highlightedRoute.length >= 2 && (
              <button
                onClick={onClearHighlightedRoute}
                title="Hapus garis sorotan rute dari Inspektor Graf"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white shadow-md text-xs font-bold"
              >
                <X className="w-3.5 h-3.5" /> Hapus Sorotan Rute
              </button>
            )}
          </div>

          <MapContainer
            center={[-7.758, 112.605]}
            zoom={12}
            scrollWheelZoom={true}
            className="h-full w-full"
          >
            <TileLayer
              attribution="&copy; OpenStreetMap contributors | UPT Tahura Raden Soerjo"
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            />
            <FlyToNode node={focusedNode} onHandled={onFocusedNodeHandled} />
            <FitAllBounds nodes={snapshot.nodes} resetSignal={resetViewSignal} />

            {/* 31 Trail Edges (rendered along OSM trail polylines) */}
            {snapshot.edges.map((edge) => {
              const u = nodeById.get(edge.fromNodeId);
              const v = nodeById.get(edge.toNodeId);
              if (!u || !v) return null;
              const positions: [number, number][] =
                edge.geometry && edge.geometry.length >= 2
                  ? edge.geometry
                  : [
                      [u.latitude, u.longitude],
                      [v.latitude, v.longitude],
                    ];
              return (
                <Polyline
                  key={edge.id}
                  positions={positions}
                  pathOptions={{
                    color: edge.isBlocked ? '#dc2626' : '#475569',
                    weight: edge.isBlocked ? 3.5 : 2,
                    dashArray: edge.isBlocked ? '6 6' : undefined,
                    opacity: edge.isBlocked ? 0.9 : 0.45,
                  }}
                />
              );
            })}

            {/* Highlighted Route from Tab 4 Graph Inspector */}
            {highlightedRoute && highlightedRoute.length >= 2 && (
              <Polyline
                positions={highlightedRoute}
                pathOptions={{ color: '#4f46e5', weight: 5, dashArray: '10 6', opacity: 0.9 }}
              />
            )}

            {/* Dynamic Thermal / CO Smoke Aura Halos (rendered behind nodes when temp or smoke layer is active) */}
            {(layerMode === 'temp' || layerMode === 'smoke') &&
              filteredNodes.map((node) => {
                const aura = getLayerAura(node, layerMode);
                if (!aura) return null;
                return (
                  <React.Fragment key={`aura-${layerMode}-${node.id}`}>
                    <CircleMarker
                      center={[node.latitude, node.longitude]}
                      radius={aura.outerRadius}
                      interactive={false}
                      pathOptions={{
                        stroke: false,
                        fillColor: aura.color,
                        fillOpacity: aura.outerOpacity,
                      }}
                    />
                    {aura.innerRadius && aura.innerOpacity && (
                      <CircleMarker
                        center={[node.latitude, node.longitude]}
                        radius={aura.innerRadius}
                        interactive={false}
                        pathOptions={{
                          stroke: false,
                          fillColor: aura.color,
                          fillOpacity: aura.innerOpacity,
                        }}
                      />
                    )}
                  </React.Fragment>
                );
              })}

            {/* Active Multi-Unit TRC Dispatches (Polylines + Smooth Interpolated Foot Responder Markers) */}
            {activeDispatches.map((dispatch) => (
              <React.Fragment key={dispatch.id}>
                {dispatch.routeCoords.length >= 2 && (
                  <Polyline
                    positions={dispatch.routeCoords}
                    pathOptions={{ color: dispatch.color, weight: 5, opacity: 0.9 }}
                  />
                )}
                {dispatch.routeCoords.length >= 1 && <AnimatedTrcMarker dispatch={dispatch} />}
              </React.Fragment>
            ))}

            {/* 30 Monitor & Posko Nodes */}
            {filteredNodes.map((node) => {
              const style = getMarkerStyle(node);
              const isPatrolCursor = node.id === patrolNodeId;
              const tooltipLabel = (
                <Tooltip direction="top" offset={[0, -6]}>
                  <span className="font-bold text-xs">{node.code}</span> — {node.name}
                  {node.type === 'posko' ? ' (Posko)' : ''}
                  {layerMode === 'temp' ? ` • ${node.tempC}°C` : ''}
                  {layerMode === 'smoke' ? ` • ${node.smokePpm} ppm` : ''}
                  {isPatrolCursor ? ' [FOKUS CEK BERKALA]' : ''}
                </Tooltip>
              );

              // 1. Official Basecamp / Posko Marker (distinct tent badge)
              if (node.type === 'posko') {
                const statusRingColor =
                  layerMode === 'status' && node.visualStatus === 'kebakaran' ? '#dc2626' : undefined;
                const poskoIcon = createPoskoIcon(style.color, isPatrolCursor, statusRingColor);
                return (
                  <Marker
                    key={`posko-${node.id}-${layerMode}-${node.visualStatus}-${isPatrolCursor}`}
                    position={[node.latitude, node.longitude]}
                    icon={poskoIcon}
                    zIndexOffset={isPatrolCursor ? 350 : 220}
                  >
                    {tooltipLabel}
                    {renderNodePopup(node)}
                  </Marker>
                );
              }

              // 2. Animated Hotspot Markers in Status Layer (kebakaran / asap_tinggi / ditangani)
              if (
                layerMode === 'status' &&
                (node.visualStatus === 'kebakaran' ||
                  node.visualStatus === 'asap_tinggi' ||
                  node.visualStatus === 'ditangani')
              ) {
                const variant =
                  node.visualStatus === 'kebakaran'
                    ? 'fire'
                    : node.visualStatus === 'asap_tinggi'
                      ? 'smoke'
                      : 'handled';
                const hotspotIcon = createAnimatedNodeIcon(variant, style.color, isPatrolCursor);
                return (
                  <Marker
                    key={`anim-${node.id}-${variant}-${isPatrolCursor}`}
                    position={[node.latitude, node.longitude]}
                    icon={hotspotIcon}
                    zIndexOffset={variant === 'fire' ? 400 : isPatrolCursor ? 350 : 250}
                  >
                    {tooltipLabel}
                    {renderNodePopup(node)}
                  </Marker>
                );
              }

              // 3. Active Monitoring Cycle Focus (patrol-pulse radar ring on any layer/status)
              if (isPatrolCursor) {
                const patrolIcon = createAnimatedNodeIcon('patrol', style.color, true);
                return (
                  <Marker
                    key={`patrol-${node.id}-${layerMode}-${style.color}`}
                    position={[node.latitude, node.longitude]}
                    icon={patrolIcon}
                    zIndexOffset={350}
                  >
                    {tooltipLabel}
                    {renderNodePopup(node)}
                  </Marker>
                );
              }

              // 4. Standard Lightweight CircleMarker for Siaga / Aman / Temp / Smoke nodes
              return (
                <CircleMarker
                  key={node.id}
                  center={[node.latitude, node.longitude]}
                  radius={style.radius}
                  pathOptions={{
                    color: '#ffffff',
                    weight: 2,
                    fillColor: style.color,
                    fillOpacity: 0.94,
                  }}
                >
                  {tooltipLabel}
                  {renderNodePopup(node)}
                </CircleMarker>
              );
            })}
          </MapContainer>
        </div>

        {/* Regu TRC Status, Monitoring Cycle, & Dynamic Map Legend Sidebar */}
        <div className="lg:col-span-3 space-y-4">
          <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                <HardHat className="w-4 h-4 text-orange-600" /> Panel Regu TRC
              </h3>
              {activeDispatches.length > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-orange-100 text-orange-800 text-[10px] font-extrabold">
                  {activeDispatches.length} Aktif
                </span>
              )}
            </div>

            {activeDispatches.length > 0 ? (
              <div className="space-y-2.5 max-h-[210px] overflow-y-auto pr-0.5">
                {activeDispatches.map((dispatch) => {
                  const isEnRouteStop =
                    dispatch.stage === 'Memadamkan' &&
                    dispatch.extinguishingNodeCode &&
                    dispatch.extinguishingNodeCode !== dispatch.targetCode;
                  return (
                    <div
                      key={dispatch.id}
                      className="rounded-xl bg-orange-50/70 border border-orange-200 p-3 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <div className="font-bold text-xs text-slate-900 flex items-center gap-1.5 truncate">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: dispatch.color }}
                          />
                          <span className="truncate">{dispatch.responderName}</span>
                        </div>
                        <span className="text-[10px] font-mono text-slate-500 shrink-0">
                          {dispatch.totalDistanceKm} km
                        </span>
                      </div>

                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-semibold text-orange-800">{dispatch.stage}</span>
                        <span className="font-mono text-slate-600">
                          {isEnRouteStop
                            ? `Jalur: ${dispatch.extinguishingNodeCode}`
                            : `Target: ${dispatch.targetCode}`}
                        </span>
                      </div>

                      <div className="w-full h-2 bg-orange-200 rounded-full overflow-hidden">
                        <div
                          className="h-full transition-all duration-500"
                          style={{ width: `${dispatch.progress}%`, backgroundColor: dispatch.color }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="text-xs text-slate-500 bg-slate-50 rounded-xl p-3 border border-slate-100">
                Tekan <strong>Kirim Regu TRC</strong> untuk mengerahkan relawan TRC terdekat via Dijkstra ke titik{' '}
                <strong>Kebakaran</strong> atau <strong>Asap Tinggi</strong> paling mendesak (untuk titik{' '}
                <strong>Siaga</strong>, gunakan tombol <strong>Kirim TRC</strong> pada popup titik).
              </div>
            )}

            <div className="space-y-2">
              {snapshot.responders.map((r) => {
                const liveDispatch = activeDispatchByResponderId.get(r.id);
                const statusLabel = liveDispatch ? liveDispatch.stage : 'Siaga';
                return (
                  <div key={r.id} className="rounded-xl border border-slate-200 px-3 py-2 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-800 truncate">{r.name}</span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                          liveDispatch
                            ? 'bg-orange-100 text-orange-800'
                            : 'bg-emerald-100 text-emerald-800'
                        }`}
                      >
                        {statusLabel}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5 flex items-center justify-between">
                      <span>Posko: {r.assignedPostId ?? 'TRT-00'}</span>
                      {liveDispatch && (
                        <span className="font-mono text-[10px] font-semibold" style={{ color: liveDispatch.color }}>
                          → {liveDispatch.extinguishingNodeCode ?? liveDispatch.targetCode}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Circular Monitoring Cycle Panel (Command Center Round-Robin Focus) */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                <Radar className="w-4 h-4 text-emerald-700" /> Siklus Pemantauan Hotspot
              </h3>
            </div>
            <div className="text-[10px] font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-md px-2 py-0.5 inline-block">
              Fokus Cek Berkala (Pusat Komando)
            </div>
            {snapshot.linkedList.currentPatrol ? (
              <div className="rounded-xl bg-emerald-50/70 border border-emerald-200 p-3 text-xs space-y-1">
                <div className="font-bold text-emerald-950">
                  {snapshot.linkedList.currentPatrol.nodeCode} — {snapshot.linkedList.currentPatrol.nodeName}
                </div>
                <div className="text-[11px] text-emerald-900 leading-relaxed">
                  Rotasi cek berkala melingkar (<em>Doubly Circular Linked List</em>, {snapshot.linkedList.size}{' '}
                  hotspot aktif) agar tidak ada titik api yang terlewat atau menyala kembali — terpisah dari pemadaman
                  fisik paralel oleh 4 Regu TRC.
                </div>
              </div>
            ) : (
              <div className="text-xs text-slate-400">
                Belum ada hotspot aktif dalam siklus pemantauan berkala Pusat Komando.
              </div>
            )}
          </div>

          {/* Dynamic Map Legend */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 text-[11px] text-slate-600 space-y-2">
            <div className="font-bold text-slate-800 flex items-center justify-between gap-1.5">
              <span className="flex items-center gap-1.5">
                {layerMode === 'status' ? (
                  <Flame className="w-3.5 h-3.5 text-red-600" />
                ) : layerMode === 'temp' ? (
                  <Thermometer className="w-3.5 h-3.5 text-orange-600" />
                ) : (
                  <Wind className="w-3.5 h-3.5 text-violet-600" />
                )}
                Legenda Peta
              </span>
              <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                {layerMode === 'status' ? 'Status' : layerMode === 'temp' ? 'Suhu' : 'Asap CO'}
              </span>
            </div>

            {layerMode === 'status' && (
              <div className="space-y-1.5">
                <div className="flex items-center gap-2">
                  <span className="w-4 h-4 rounded bg-emerald-700 text-white inline-flex items-center justify-center shrink-0">
                    <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                      <path d="M3.5 21 14 3M20.5 21 10 3M2 21h20" />
                    </svg>
                  </span>
                  Posko / Basecamp TRC (4 Jalur)
                </div>
                <div className="flex items-center gap-2">
                  <span className="w-3.5 h-3.5 rounded-full bg-red-600 ring-2 ring-red-300 shrink-0" />
                  Kebakaran (Kritis, berdenyut)
                </div>
                <div className="flex items-center gap-2">
                  <span className="w-3.5 h-3.5 rounded-full bg-amber-600 ring-2 ring-amber-200 shrink-0" />
                  Asap Tinggi (Waspada, berdenyut)
                </div>
                <div className="flex items-center gap-2">
                  <span className="w-3 h-3 rounded-full bg-yellow-500 shrink-0" />
                  Siaga
                </div>
                <div className="flex items-center gap-2">
                  <span className="w-3.5 h-3.5 rounded-full bg-orange-600 ring-2 ring-orange-200 shrink-0" />
                  Ditangani Regu TRC
                </div>
                <div className="flex items-center gap-2">
                  <span className="w-3 h-3 rounded-full bg-emerald-500 shrink-0" />
                  Titik Pantau Aman
                </div>
                <div className="flex items-center gap-2">
                  <span className="w-3.5 h-3.5 rounded-full border-2 border-slate-900 bg-emerald-100 shrink-0" />
                  Fokus Cek Berkala (Siklus Pemantauan)
                </div>
                <div className="flex items-center gap-2">
                  <span className="w-4 border-t-[3px] border-blue-600 shrink-0" />
                  Rute Pengerahan Regu TRC (Dijkstra)
                </div>
                <div className="flex items-center gap-2">
                  <span className="w-4 border-t-[3px] border-dashed border-indigo-600 shrink-0" />
                  Sorotan Rute (Inspektor Graf)
                </div>
                <div className="flex items-center gap-2">
                  <span className="w-4 border-t-2 border-dashed border-red-600 shrink-0" />
                  Ruas Jalur Terblokir
                </div>
              </div>
            )}

            {layerMode === 'temp' && (
              <div className="space-y-1.5">
                <div className="flex items-center gap-2">
                  <span className="w-3.5 h-3.5 rounded-full bg-red-600 ring-4 ring-red-200 shrink-0" />
                  Kritis (&ge; 50°C) — aura panas luas
                </div>
                <div className="flex items-center gap-2">
                  <span className="w-3.5 h-3.5 rounded-full bg-orange-500 ring-2 ring-orange-200 shrink-0" />
                  Panas (38–49°C)
                </div>
                <div className="flex items-center gap-2">
                  <span className="w-3 h-3 rounded-full bg-yellow-500 shrink-0" />
                  Hangat (32–37°C)
                </div>
                <div className="flex items-center gap-2">
                  <span className="w-3 h-3 rounded-full bg-emerald-500 shrink-0" />
                  Normal (&lt; 32°C)
                </div>
                <div className="pt-1 border-t border-slate-100 text-[10px] text-slate-500">
                  Radius &amp; opasitas aura semi-transparan mencerminkan intensitas suhu permukaan di sekitar titik.
                </div>
              </div>
            )}

            {layerMode === 'smoke' && (
              <div className="space-y-1.5">
                <div className="flex items-center gap-2">
                  <span className="w-3.5 h-3.5 rounded-full bg-violet-600 ring-4 ring-violet-200 shrink-0" />
                  Asap Pekat (&ge; 300 ppm) — sebaran luas
                </div>
                <div className="flex items-center gap-2">
                  <span className="w-3.5 h-3.5 rounded-full bg-amber-600 ring-2 ring-amber-200 shrink-0" />
                  Asap Tinggi (180–299 ppm)
                </div>
                <div className="flex items-center gap-2">
                  <span className="w-3 h-3 rounded-full bg-amber-400 shrink-0" />
                  Asap Sedang (100–179 ppm)
                </div>
                <div className="flex items-center gap-2">
                  <span className="w-3 h-3 rounded-full bg-sky-500 shrink-0" />
                  Udara Bersih (&lt; 100 ppm)
                </div>
                <div className="pt-1 border-t border-slate-100 text-[10px] text-slate-500">
                  Radius &amp; opasitas aura menggambarkan perkiraan konsentrasi sebaran gas asap/CO lokal.
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
