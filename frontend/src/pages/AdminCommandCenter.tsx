import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Map as MapIcon,
  Cpu,
  Radio,
  Database,
  BookOpen,
  ArrowLeft,
  LogOut,
  RefreshCw,
  HardHat,
  Play,
  Pause,
  Undo2,
  Activity,
  X,
} from 'lucide-react';
import { Logo } from '../components/Logo';
import { MapView } from '../components/MapView';
import { DeviceSchematicSim } from '../components/DeviceSchematicSim';
import { MonitorNodesTab } from '../components/MonitorNodesTab';
import { AdminDSInspector } from '../components/AdminDSInspector';
import { HowItWorksTab } from '../components/HowItWorksTab';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';
import {
  ActiveDispatch,
  DispatchNotice,
  DispatchPathCheckpoint,
  FullSystemSnapshot,
  MonitorNode,
  NearestResponderResponse,
  SimulationTickResponse,
  SimulationToast,
  TickVisualStatus,
} from '../types';

type CommandTab = 'map' | 'device' | 'nodes' | 'ds' | 'how';

interface AdminCommandCenterProps {
  onBackToOverview: () => void;
}

const POST_COLOR_MAP: Record<string, string> = {
  'TRT-00': '#2563eb', // Blue - Posko Tretes
  'LWG-00': '#7c3aed', // Violet - Posko Lawang
  'TMB-00': '#db2777', // Pink - Posko Tambaksari
  'SBR-00': '#0891b2', // Cyan - Posko Sumberbrantas
};

const FALLBACK_DISPATCH_COLORS = ['#2563eb', '#7c3aed', '#0891b2', '#db2777', '#059669'];

function getDispatchColor(originPostId: string, existingCount: number): string {
  return POST_COLOR_MAP[originPostId] ?? FALLBACK_DISPATCH_COLORS[existingCount % FALLBACK_DISPATCH_COLORS.length];
}

/**
 * Pick the single most urgent unhandled node (kebakaran -> asap_tinggi, ranked by temperature & smoke).
 * Returns null if all nodes are safe/siaga or already handled by active dispatches.
 */
function selectMostUrgentUnhandledNode(
  nodes: MonitorNode[],
  activeDispatches: ActiveDispatch[],
  inFlightTargetIds: Set<string>,
): MonitorNode | null {
  const handledIds = new Set<string>(inFlightTargetIds);
  for (const d of activeDispatches) {
    if (d.stage === 'Kembali ke Posko') continue;
    handledIds.add(d.targetNodeId);
    if (d.extinguishingNodeId) handledIds.add(d.extinguishingNodeId);
  }

  const fireCandidates = nodes
    .filter((n) => n.visualStatus === 'kebakaran' && !handledIds.has(n.id))
    .sort((a, b) => b.tempC - a.tempC || b.smokePpm - a.smokePpm);
  if (fireCandidates.length > 0) return fireCandidates[0];

  const smokeCandidates = nodes
    .filter((n) => n.visualStatus === 'asap_tinggi' && !handledIds.has(n.id))
    .sort((a, b) => b.smokePpm - a.smokePpm || b.tempC - a.tempC);
  if (smokeCandidates.length > 0) return smokeCandidates[0];

  return null;
}

/**
 * Map intermediate nodes along a Dijkstra path to monotonic progress percentages on the stitched polyline.
 */
function buildPathCheckpoints(
  pathDetails: Array<{ id: string; code: string; latitude: number; longitude: number }>,
  routeCoords: [number, number][],
): DispatchPathCheckpoint[] {
  if (pathDetails.length <= 2 || routeCoords.length < 2) return [];

  const checkpoints: DispatchPathCheckpoint[] = [];
  let searchStartIdx = 0;
  const maxIdx = routeCoords.length - 1;

  for (let i = 1; i < pathDetails.length - 1; i += 1) {
    const node = pathDetails[i];
    let bestIdx = searchStartIdx;
    let bestDistSq = Infinity;

    for (let j = searchStartIdx; j <= maxIdx; j += 1) {
      const dLat = routeCoords[j][0] - node.latitude;
      const dLng = routeCoords[j][1] - node.longitude;
      const distSq = dLat * dLat + dLng * dLng;
      if (distSq < bestDistSq) {
        bestDistSq = distSq;
        bestIdx = j;
      }
    }

    searchStartIdx = bestIdx;
    const progressPct = Number(((bestIdx / maxIdx) * 100).toFixed(1));
    checkpoints.push({
      nodeId: node.id,
      nodeCode: node.code,
      progressPct: Math.min(98, Math.max(2, progressPct)),
    });
  }

  return checkpoints;
}

export const AdminCommandCenter: React.FC<AdminCommandCenterProps> = ({ onBackToOverview }) => {
  const { user, logout } = useAuth();
  const [activeTab, setActiveTab] = useState<CommandTab>('map');
  const [snapshot, setSnapshot] = useState<FullSystemSnapshot | null>(null);
  const [focusedNodeId, setFocusedNodeId] = useState<string | null>(null);
  const [simNodeId, setSimNodeId] = useState<string | null>(null);
  const [highlightedRoute, setHighlightedRoute] = useState<[number, number][] | null>(null);

  // Persistent multi-unit TRC dispatch & auto-simulation states (survive tab switches)
  const [activeDispatches, setActiveDispatches] = useState<ActiveDispatch[]>([]);
  const [autoSim, setAutoSim] = useState(false);
  const [busyMsg, setBusyMsg] = useState<string | null>(null);
  const [dispatchNotice, setDispatchNotice] = useState<DispatchNotice | null>(null);
  const [simToast, setSimToast] = useState<SimulationToast | null>(null);

  const snapshotRef = useRef<FullSystemSnapshot | null>(null);
  const activeDispatchesRef = useRef<ActiveDispatch[]>([]);
  const inFlightTargetsRef = useRef<Set<string>>(new Set());
  const extinguishTriggeredRef = useRef<Set<string>>(new Set());
  const handlingTriggeredRef = useRef<Set<string>>(new Set());
  const simToastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const dismissSimToast = useCallback(() => {
    if (simToastTimerRef.current) {
      clearTimeout(simToastTimerRef.current);
      simToastTimerRef.current = null;
    }
    setSimToast(null);
  }, []);

  const showSimToast = useCallback((tick: SimulationTickResponse) => {
    if (simToastTimerRef.current) {
      clearTimeout(simToastTimerRef.current);
    }
    setSimToast({
      id: Date.now(),
      nodeCode: tick.targetNode.code,
      nodeName: tick.targetNode.name,
      tempC: tick.tempC,
      smokePpm: tick.smokePpm,
      visualStatus: tick.visualStatus,
      statusLabel: tick.statusLabel,
      transition: tick.transition,
    });
    simToastTimerRef.current = setTimeout(() => {
      setSimToast(null);
      simToastTimerRef.current = null;
    }, 4500);
  }, []);

  useEffect(() => {
    return () => {
      if (simToastTimerRef.current) {
        clearTimeout(simToastTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    snapshotRef.current = snapshot;
  }, [snapshot]);

  useEffect(() => {
    activeDispatchesRef.current = activeDispatches;
  }, [activeDispatches]);

  const loadSnapshot = useCallback(async (): Promise<FullSystemSnapshot | null> => {
    try {
      const data = await apiRequest<FullSystemSnapshot>('/admin-ds/snapshot');
      snapshotRef.current = data;
      setSnapshot(data);
      return data;
    } catch (err) {
      console.error('Command center snapshot error:', err);
      return null;
    }
  }, []);

  useEffect(() => {
    loadSnapshot();
  }, [loadSnapshot]);

  const handleGlobalUndo = useCallback(async () => {
    try {
      await apiRequest('/admin-ds/stack/undo', { method: 'POST' });
      await loadSnapshot();
    } catch {
      // Ignore if stack empty
    }
  }, [loadSnapshot]);

  // Global Ctrl+Z shortcut for Stack Undo
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        const tag = (e.target as HTMLElement)?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA') return;
        e.preventDefault();
        handleGlobalUndo();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleGlobalUndo]);

  const handleDispatchTrc = useCallback(
    async (explicitTargetNodeId?: string, overrideSnapshot?: FullSystemSnapshot, isAutoDispatch = false) => {
      const currentSnapshot = overrideSnapshot ?? snapshotRef.current;
      if (!currentSnapshot) return;

      let targetNode: MonitorNode | null = null;
      if (explicitTargetNodeId) {
        targetNode = currentSnapshot.nodes.find((n) => n.id === explicitTargetNodeId) ?? null;
        if (!targetNode) {
          setDispatchNotice({ type: 'error', message: `Titik pantau ${explicitTargetNodeId} tidak ditemukan.` });
          return;
        }
        if (targetNode.visualStatus === 'aman') {
          setDispatchNotice({
            type: 'info',
            message: `Titik ${targetNode.code} (${targetNode.name}) dalam kondisi aman dan tidak memerlukan pengerahan Regu TRC.`,
          });
          return;
        }
        const alreadyHandled = activeDispatchesRef.current.find(
          (d) =>
            d.stage !== 'Kembali ke Posko' &&
            (d.targetNodeId === targetNode!.id || d.extinguishingNodeId === targetNode!.id),
        );
        if (alreadyHandled || inFlightTargetsRef.current.has(targetNode.id)) {
          setDispatchNotice({
            type: 'info',
            message: `Titik ${targetNode.code} sudah sedang ditangani oleh ${alreadyHandled?.responderName ?? 'Regu TRC lain'}.`,
          });
          return;
        }
      } else {
        targetNode = selectMostUrgentUnhandledNode(
          currentSnapshot.nodes,
          activeDispatchesRef.current,
          inFlightTargetsRef.current,
        );
        if (!targetNode) {
          if (!isAutoDispatch) {
            const hasActiveDispatches = activeDispatchesRef.current.length > 0;
            setDispatchNotice({
              type: 'info',
              message: hasActiveDispatches
                ? 'Seluruh titik kebakaran dan asap tinggi saat ini sudah ditangani oleh Regu TRC aktif.'
                : 'Tidak ada titik kebakaran atau asap tinggi yang perlu penanganan Regu TRC saat ini.',
            });
          }
          return;
        }
      }

      const busyResponderIds = activeDispatchesRef.current.map((d) => d.responderId);
      if (busyResponderIds.length >= currentSnapshot.responders.length && currentSnapshot.responders.length > 0) {
        if (!isAutoDispatch) {
          setDispatchNotice({
            type: 'info',
            message: 'Seluruh Regu TRC sedang bertugas. Tunggu hingga salah satu regu kembali ke posko (Siaga).',
          });
        }
        return;
      }

      inFlightTargetsRef.current.add(targetNode.id);
      if (!isAutoDispatch) {
        setBusyMsg(`Menghitung posko Regu TRC terdekat via Dijkstra ke ${targetNode.code}...`);
      }

      try {
        const query = new URLSearchParams({ targetNodeId: targetNode.id });
        if (busyResponderIds.length > 0) {
          query.set('busyResponderIds', busyResponderIds.join(','));
        }

        const result = await apiRequest<NearestResponderResponse>(`/routes/nearest-responder?${query.toString()}`);

        if (!result.found || !result.selectedResponder || !result.route) {
          setDispatchNotice({
            type: 'error',
            message:
              result.message ??
              `Tidak ada rute yang dapat dilalui menuju ${targetNode.code} (seluruh jalur terblokir atau semua regu sibuk).`,
          });
          return;
        }

        const rawCoords: [number, number][] =
          result.route.routeGeometry && result.route.routeGeometry.length >= 2
            ? result.route.routeGeometry
            : result.route.pathDetails.map((p) => [p.latitude, p.longitude] as [number, number]);

        const routeCoords: [number, number][] =
          rawCoords.length >= 2
            ? rawCoords
            : rawCoords.length === 1
              ? [rawCoords[0], rawCoords[0]]
              : [
                  [targetNode.latitude, targetNode.longitude],
                  [targetNode.latitude, targetNode.longitude],
                ];

        const originPostId = result.selectedResponder.assignedPostId ?? 'TRT-00';
        const dispatchId = `dispatch-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        const color = getDispatchColor(originPostId, activeDispatchesRef.current.length);
        const pathCheckpoints = buildPathCheckpoints(result.route.pathDetails, routeCoords);

        const newDispatch: ActiveDispatch = {
          id: dispatchId,
          responderId: result.selectedResponder.id,
          responderName: result.selectedResponder.name,
          originPostId,
          color,
          targetNodeId: targetNode.id,
          targetCode: targetNode.code,
          targetName: targetNode.name,
          targetHotspotId: targetNode.activeHotspotId,
          totalDistanceKm: result.route.totalDistanceKm,
          hopCount: result.route.hopCount,
          path: result.route.path,
          routeCoords,
          stage: 'Menuju Lokasi',
          progress: 0,
          travelProgress: 0,
          extinguishingNodeId: null,
          extinguishingNodeCode: null,
          extinguishingHotspotId: null,
          extinguishedNodeIds: [],
          pathCheckpoints,
        };

        const updatedDispatches = [...activeDispatchesRef.current, newDispatch];
        activeDispatchesRef.current = updatedDispatches;
        setActiveDispatches(updatedDispatches);

        const modePrefix = isAutoDispatch ? '[Auto-Dispatch] ' : '';
        setDispatchNotice({
          type: 'success',
          message: `${modePrefix}${result.selectedResponder.name} (${originPostId}) dikerahkan ke ${targetNode.code} (${result.route.totalDistanceKm} km, ${result.route.hopCount} ruas).`,
        });

        if (targetNode.activeHotspotId) {
          await apiRequest(`/hotspots/${targetNode.activeHotspotId}/status`, {
            method: 'PATCH',
            body: JSON.stringify({
              status: 'dipadamkan',
              assignedResponderId: result.selectedResponder.id,
            }),
          });
          await loadSnapshot();
        }
      } catch (err) {
        setDispatchNotice({
          type: 'error',
          message: err instanceof Error ? err.message : 'Gagal mengerahkan Regu TRC.',
        });
      } finally {
        inFlightTargetsRef.current.delete(targetNode.id);
        if (!isAutoDispatch) {
          setBusyMsg(null);
        }
      }
    },
    [loadSnapshot],
  );

  // Auto-simulation periodic tick (runs immediately on enable, then every 6 seconds) + automatic nearest-responder dispatch
  useEffect(() => {
    if (!autoSim) return;

    let cancelled = false;

    const runAutoTick = async () => {
      try {
        const tick = await apiRequest<SimulationTickResponse>('/simulation/tick', { method: 'POST' });
        if (cancelled) return;
        showSimToast(tick);

        const freshSnapshot = await loadSnapshot();
        if (cancelled || !freshSnapshot) return;

        // If any unhandled fire/high-smoke node exists and a responder is Siaga, auto-dispatch via Dijkstra
        const hasAvailableResponder = activeDispatchesRef.current.length < freshSnapshot.responders.length;
        if (hasAvailableResponder) {
          const urgentNode = selectMostUrgentUnhandledNode(
            freshSnapshot.nodes,
            activeDispatchesRef.current,
            inFlightTargetsRef.current,
          );
          if (urgentNode) {
            await handleDispatchTrc(urgentNode.id, freshSnapshot, true);
          }
        }
      } catch (err) {
        console.error('Auto-sim tick failed:', err);
      }
    };

    runAutoTick();
    const timer = setInterval(runAutoTick, 6000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [autoSim, loadSnapshot, handleDispatchTrc, showSimToast]);

  // Multi-Unit TRC Finite State Machine loop (runs across all tabs while any dispatch is active)
  const hasActiveDispatches = activeDispatches.length > 0;
  useEffect(() => {
    if (!hasActiveDispatches) return;

    const timer = setInterval(() => {
      const currentDispatches = activeDispatchesRef.current;
      if (currentDispatches.length === 0) return;

      const currentNodes = snapshotRef.current?.nodes ?? [];
      const nodeMap = new Map(currentNodes.map((n) => [n.id, n]));

      const pendingMarkHandling: Array<{ key: string; hotspotId: string; responderId: string }> = [];
      const pendingExtinguish: Array<{
        key: string;
        hotspotId: string;
        responderId: string;
        responderName: string;
        nodeCode: string;
        isEnRoute: boolean;
      }> = [];

      const nextDispatches: ActiveDispatch[] = [];

      for (const dispatch of currentDispatches) {
        if (dispatch.stage === 'Menuju Lokasi') {
          const nextTravel = Math.min(100, dispatch.travelProgress + 12);

          // Check if passing through an intermediate node with active fire/high smoke
          const otherHandledNodes = new Set<string>();
          for (const other of currentDispatches) {
            if (other.id === dispatch.id || other.stage === 'Kembali ke Posko') continue;
            otherHandledNodes.add(other.targetNodeId);
            if (other.extinguishingNodeId) otherHandledNodes.add(other.extinguishingNodeId);
          }

          const enRouteStop = dispatch.pathCheckpoints.find((cp) => {
            if (cp.progressPct > nextTravel) return false;
            if (dispatch.extinguishedNodeIds.includes(cp.nodeId)) return false;
            if (otherHandledNodes.has(cp.nodeId)) return false;
            const node = nodeMap.get(cp.nodeId);
            if (!node || !node.activeHotspotId) return false;
            return node.visualStatus === 'kebakaran' || node.visualStatus === 'asap_tinggi';
          });

          if (enRouteStop) {
            const stopNode = nodeMap.get(enRouteStop.nodeId)!;
            const handleKey = `${dispatch.id}:handle:${stopNode.activeHotspotId}`;
            if (stopNode.activeHotspotId && !handlingTriggeredRef.current.has(handleKey)) {
              handlingTriggeredRef.current.add(handleKey);
              pendingMarkHandling.push({
                key: handleKey,
                hotspotId: stopNode.activeHotspotId,
                responderId: dispatch.responderId,
              });
            }

            nextDispatches.push({
              ...dispatch,
              stage: 'Memadamkan',
              progress: 0,
              travelProgress: enRouteStop.progressPct,
              extinguishingNodeId: enRouteStop.nodeId,
              extinguishingNodeCode: enRouteStop.nodeCode,
              extinguishingHotspotId: stopNode.activeHotspotId,
            });
            continue;
          }

          if (nextTravel >= 100) {
            const targetNode = nodeMap.get(dispatch.targetNodeId);
            nextDispatches.push({
              ...dispatch,
              stage: 'Memadamkan',
              progress: 0,
              travelProgress: 100,
              extinguishingNodeId: dispatch.targetNodeId,
              extinguishingNodeCode: dispatch.targetCode,
              extinguishingHotspotId: targetNode?.activeHotspotId ?? dispatch.targetHotspotId,
            });
            continue;
          }

          nextDispatches.push({
            ...dispatch,
            progress: nextTravel,
            travelProgress: nextTravel,
          });
          continue;
        }

        if (dispatch.stage === 'Memadamkan') {
          const isEnRouteStop =
            dispatch.extinguishingNodeId !== null && dispatch.extinguishingNodeId !== dispatch.targetNodeId;
          const increment = isEnRouteStop ? 25 : 20;
          const nextProg = Math.min(100, dispatch.progress + increment);

          if (nextProg >= 100) {
            const activeNodeId = dispatch.extinguishingNodeId ?? dispatch.targetNodeId;
            const activeNodeCode = dispatch.extinguishingNodeCode ?? dispatch.targetCode;
            const latestNode = nodeMap.get(activeNodeId);
            const hotspotId = latestNode?.activeHotspotId ?? dispatch.extinguishingHotspotId;

            if (hotspotId) {
              const extKey = `${dispatch.id}:ext:${hotspotId}`;
              if (!extinguishTriggeredRef.current.has(extKey)) {
                extinguishTriggeredRef.current.add(extKey);
                pendingExtinguish.push({
                  key: extKey,
                  hotspotId,
                  responderId: dispatch.responderId,
                  responderName: dispatch.responderName,
                  nodeCode: activeNodeCode,
                  isEnRoute: isEnRouteStop,
                });
              }
            }

            const updatedExtinguished = dispatch.extinguishedNodeIds.includes(activeNodeId)
              ? dispatch.extinguishedNodeIds
              : [...dispatch.extinguishedNodeIds, activeNodeId];

            if (isEnRouteStop) {
              // Resume journey toward final target after en-route extinguishing
              nextDispatches.push({
                ...dispatch,
                stage: 'Menuju Lokasi',
                progress: dispatch.travelProgress,
                extinguishingNodeId: null,
                extinguishingNodeCode: null,
                extinguishingHotspotId: null,
                extinguishedNodeIds: updatedExtinguished,
              });
            } else {
              // Final target extinguished -> return to origin post
              nextDispatches.push({
                ...dispatch,
                stage: 'Kembali ke Posko',
                progress: 0,
                extinguishingNodeId: null,
                extinguishingNodeCode: null,
                extinguishingHotspotId: null,
                extinguishedNodeIds: updatedExtinguished,
              });
            }
            continue;
          }

          nextDispatches.push({
            ...dispatch,
            progress: nextProg,
          });
          continue;
        }

        if (dispatch.stage === 'Kembali ke Posko') {
          const nextProg = Math.min(100, dispatch.progress + 16);
          if (nextProg >= 100) {
            // Arrived back at post -> remove from activeDispatches so route disappears and unit returns to Siaga
            continue;
          }
          nextDispatches.push({
            ...dispatch,
            progress: nextProg,
          });
        }
      }

      activeDispatchesRef.current = nextDispatches;
      setActiveDispatches(nextDispatches);

      // Execute side-effect API calls outside state updater (StrictMode-safe, guarded once)
      if (pendingMarkHandling.length > 0 || pendingExtinguish.length > 0) {
        (async () => {
          let needsRefresh = false;

          for (const item of pendingMarkHandling) {
            try {
              await apiRequest(`/hotspots/${item.hotspotId}/status`, {
                method: 'PATCH',
                body: JSON.stringify({
                  status: 'dipadamkan',
                  assignedResponderId: item.responderId,
                }),
              });
              needsRefresh = true;
            } catch (err) {
              console.error('Failed to mark en-route hotspot as dipadamkan:', err);
            }
          }

          for (const item of pendingExtinguish) {
            try {
              await apiRequest(`/hotspots/${item.hotspotId}/status`, {
                method: 'PATCH',
                body: JSON.stringify({
                  status: 'padam',
                  assignedResponderId: item.responderId,
                }),
              });
              needsRefresh = true;
              setDispatchNotice({
                type: 'success',
                message: item.isEnRoute
                  ? `${item.responderName} memadamkan titik perantara ${item.nodeCode} di sepanjang jalur lalu melanjutkan perjalanan.`
                  : `${item.responderName} berhasil memadamkan titik ${item.nodeCode}. Status kembali aman & regu kembali ke posko.`,
              });
            } catch (err) {
              console.error('Failed to mark hotspot as padam:', err);
            }
          }

          if (needsRefresh) {
            await loadSnapshot();
          }
        })();
      }
    }, 650);

    return () => clearInterval(timer);
  }, [hasActiveDispatches, loadSnapshot]);

  const tabs: Array<{ id: CommandTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'map', label: '1. Peta Live View', icon: MapIcon },
    { id: 'device', label: '2. Perangkat & Simulasi', icon: Cpu },
    { id: 'nodes', label: '3. Titik Pantau / Posko', icon: Radio },
    { id: 'ds', label: '4. Struktur Data (Inspektor)', icon: Database },
    { id: 'how', label: '5. Cara Kerja', icon: BookOpen },
  ];

  const simToastStyles: Record<TickVisualStatus, { dot: string; badge: string }> = {
    kebakaran: { dot: 'bg-red-500', badge: 'bg-red-500/20 text-red-200 border-red-400/40' },
    asap_tinggi: { dot: 'bg-amber-400', badge: 'bg-amber-500/20 text-amber-200 border-amber-400/40' },
    siaga: { dot: 'bg-yellow-400', badge: 'bg-yellow-500/20 text-yellow-100 border-yellow-400/40' },
    aman: { dot: 'bg-emerald-400', badge: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/40' },
  };

  const stackSize = snapshot?.stack.size ?? 0;
  const primaryDispatch = activeDispatches[0] ?? null;

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* Dark Command Center Navbar */}
      <header className="bg-slate-950 text-white border-b border-slate-800 sticky top-0 z-30">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-4 min-w-0">
            <Logo size={34} variant="dark" subtitle="Command Center 5 Tab • Admin" />
            <button
              onClick={onBackToOverview}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold text-slate-200 shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Ringkasan
            </button>
          </div>

          <div className="flex items-center gap-2.5">
            {/* Clickable Mini Status Pill when any TRC unit is active */}
            {primaryDispatch && (
              <button
                onClick={() => setActiveTab('map')}
                title="Klik untuk kembali ke Tab Peta Live View"
                className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-orange-500/20 hover:bg-orange-500/30 border border-orange-400/50 text-orange-100 text-xs font-semibold transition-colors max-w-[260px] sm:max-w-[360px]"
              >
                <span
                  className="w-2 h-2 rounded-full animate-pulse shrink-0"
                  style={{ backgroundColor: primaryDispatch.color }}
                />
                <HardHat className="w-3.5 h-3.5 text-orange-300 shrink-0" />
                <span className="truncate">
                  {primaryDispatch.responderName} →{' '}
                  {primaryDispatch.extinguishingNodeCode ?? primaryDispatch.targetCode} • {primaryDispatch.stage}
                </span>
                {activeDispatches.length > 1 && (
                  <span className="px-1.5 py-0.5 rounded-full bg-orange-500 text-white text-[10px] font-extrabold shrink-0">
                    +{activeDispatches.length - 1}
                  </span>
                )}
              </button>
            )}

            <button
              onClick={loadSnapshot}
              title="Muat ulang data real-time"
              className="p-2 rounded-lg bg-white/10 hover:bg-white/20 text-emerald-300"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
            <span className="hidden md:inline text-xs text-slate-300">{user?.name}</span>
            <button
              onClick={logout}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold"
            >
              <LogOut className="w-3.5 h-3.5" /> Keluar
            </button>
          </div>
        </div>

        {/* 5-Tab Navigation Bar + Global Simulation & Undo Controls */}
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 pb-2.5 flex flex-col xl:flex-row xl:items-center xl:justify-between gap-2">
          <div className="flex items-center gap-1 overflow-x-auto">
            {tabs.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-colors ${
                    active
                      ? 'bg-emerald-600 text-white shadow-sm'
                      : 'text-slate-300 hover:text-white hover:bg-white/10'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0 border-t border-slate-800/80 pt-2 xl:border-t-0 xl:pt-0">
            <button
              onClick={() => setAutoSim((v) => !v)}
              title={
                autoSim
                  ? 'Klik untuk mematikan Simulasi Otomatis lintas tab'
                  : 'Aktifkan Simulasi Otomatis lintas tab (pembaruan telemetri tiap 6 detik)'
              }
              className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors whitespace-nowrap ${
                autoSim
                  ? 'bg-emerald-600/90 hover:bg-emerald-600 text-white border-emerald-400/60 shadow-sm shadow-emerald-950/40'
                  : 'bg-white/10 hover:bg-white/15 text-slate-200 border-slate-700'
              }`}
            >
              {autoSim ? (
                <span className="relative flex h-2.5 w-2.5 shrink-0">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-200 opacity-75" />
                  <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-300" />
                </span>
              ) : (
                <Play className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
              )}
              {autoSim && <Pause className="w-3.5 h-3.5 shrink-0" />}
              <span>Simulasi Otomatis: {autoSim ? 'Hidup' : 'Mati'}</span>
            </button>

            <button
              onClick={handleGlobalUndo}
              disabled={stackSize === 0}
              title="Batalkan aksi terakhir (Ctrl+Z)"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 disabled:opacity-40 disabled:hover:bg-white/10 border border-slate-700 text-white text-xs font-bold transition-colors whitespace-nowrap"
            >
              <Undo2 className="w-3.5 h-3.5" />
              <span>Undo</span>
              <span className="px-1.5 py-0.5 rounded-full bg-emerald-500 text-slate-950 text-[10px] font-extrabold leading-none">
                {stackSize}
              </span>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-5 flex-1">
        {!snapshot ? (
          <div className="py-20 text-center text-sm text-slate-500">
            Memuat data real-time Tahura Raden Soerjo &amp; 6 struktur data...
          </div>
        ) : (
          <>
            {activeTab === 'map' && (
              <MapView
                snapshot={snapshot}
                focusedNodeId={focusedNodeId}
                onFocusedNodeHandled={() => setFocusedNodeId(null)}
                highlightedRoute={highlightedRoute}
                onClearHighlightedRoute={() => setHighlightedRoute(null)}
                activeDispatches={activeDispatches}
                onDispatchTrc={(nodeId) => handleDispatchTrc(nodeId)}
                busyMsg={busyMsg}
                dispatchNotice={dispatchNotice}
                onDismissNotice={() => setDispatchNotice(null)}
                onRefresh={async () => {
                  await loadSnapshot();
                }}
                onOpenDeviceSim={(nodeId) => {
                  setSimNodeId(nodeId);
                  setActiveTab('device');
                }}
              />
            )}

            {activeTab === 'device' && (
              <DeviceSchematicSim
                nodes={snapshot.nodes}
                initialNodeId={simNodeId}
                onSelectNode={(nodeId) => setSimNodeId(nodeId)}
                onJumpToMap={(nodeId) => {
                  setFocusedNodeId(nodeId);
                  setActiveTab('map');
                }}
                onRefresh={async () => {
                  await loadSnapshot();
                }}
              />
            )}

            {activeTab === 'nodes' && (
              <MonitorNodesTab
                nodes={snapshot.nodes}
                onJumpToMap={(nodeId) => {
                  setFocusedNodeId(nodeId);
                  setActiveTab('map');
                }}
                onJumpToSim={(nodeId) => {
                  setSimNodeId(nodeId);
                  setActiveTab('device');
                }}
              />
            )}

            {activeTab === 'ds' && (
              <AdminDSInspector
                snapshot={snapshot}
                onRefresh={async () => {
                  await loadSnapshot();
                }}
                onFocusMapNode={(nodeId) => {
                  setFocusedNodeId(nodeId);
                  setActiveTab('map');
                }}
                onShowRouteOnMap={(coords) => {
                  setHighlightedRoute(coords);
                  setActiveTab('map');
                }}
              />
            )}

            {activeTab === 'how' && <HowItWorksTab />}
          </>
        )}
      </main>

      {/* Global Floating Toast for Auto-Simulation Telemetry Ticks */}
      {simToast && (
        <div
          key={simToast.id}
          role="status"
          aria-live="polite"
          className="fixed bottom-4 inset-x-4 sm:left-auto sm:right-4 sm:max-w-md z-50"
        >
          <div className="rounded-2xl bg-slate-950/95 text-white border border-slate-700/80 shadow-2xl px-4 py-3 flex items-start gap-3 backdrop-blur-md">
            <div className="mt-0.5 flex items-center justify-center w-7 h-7 rounded-xl bg-white/10 shrink-0">
              <Activity className="w-4 h-4 text-emerald-300" />
            </div>
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Simulasi Telemetri
                </span>
                <span
                  className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold border ${simToastStyles[simToast.visualStatus].badge}`}
                >
                  <span className={`w-1.5 h-1.5 rounded-full ${simToastStyles[simToast.visualStatus].dot}`} />
                  {simToast.statusLabel}
                </span>
              </div>
              <div className="text-xs font-semibold text-white leading-snug">
                {simToast.nodeCode} ({simToast.nodeName}) →{' '}
                <span className="font-mono text-emerald-300">{simToast.tempC}°C</span> •{' '}
                <span className="font-mono text-amber-300">{simToast.smokePpm} ppm</span>
              </div>
            </div>
            <button
              onClick={dismissSimToast}
              title="Tutup notifikasi simulasi"
              className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
