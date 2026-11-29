import React, { useEffect, useMemo, useState } from 'react';
import { MapContainer, TileLayer, CircleMarker, Polyline, Popup, Tooltip, useMap } from 'react-leaflet';
import {
  Play,
  Pause,
  Undo2,
  Truck,
  Layers,
  Zap,
  ShieldCheck,
  Flame,
  Wind,
  AlertTriangle,
  Cpu,
  Navigation,
} from 'lucide-react';
import { FullSystemSnapshot, MonitorNode, NodeVisualStatus, RouteComparisonResponse } from '../types';
import { apiRequest } from '../lib/api';

type MapLayerMode = 'status' | 'temp' | 'smoke';
type FleetStage = 'Siaga' | 'Menuju Lokasi' | 'Memadamkan' | 'Kembali ke Posko';

interface FleetState {
  responderId: string;
  name: string;
  stage: FleetStage;
  progress: number;
  routeCoords: [number, number][];
  targetCode: string;
}

interface MapViewProps {
  snapshot: FullSystemSnapshot;
  focusedNodeId: string | null;
  highlightedRoute: [number, number][] | null;
  onRefresh: () => Promise<void>;
  onOpenDeviceSim: (nodeId: string) => void;
  onUndo: () => Promise<void>;
}

const FlyToNode: React.FC<{ node: MonitorNode | undefined }> = ({ node }) => {
  const map = useMap();
  useEffect(() => {
    if (node) {
      map.flyTo([node.latitude, node.longitude], 14, { duration: 0.9 });
    }
  }, [node, map]);
  return null;
};

export const MapView: React.FC<MapViewProps> = ({
  snapshot,
  focusedNodeId,
  highlightedRoute,
  onRefresh,
  onOpenDeviceSim,
  onUndo,
}) => {
  const [layerMode, setLayerMode] = useState<MapLayerMode>('status');
  const [statusFilter, setStatusFilter] = useState<'all' | NodeVisualStatus>('all');
  const [autoSim, setAutoSim] = useState(false);
  const [busyMsg, setBusyMsg] = useState<string | null>(null);
  const [activeRouteCoords, setActiveRouteCoords] = useState<[number, number][] | null>(null);
  const [fleet, setFleet] = useState<FleetState | null>(null);

  const focusedNode = useMemo(
    () => snapshot.nodes.find((n) => n.id === focusedNodeId),
    [snapshot.nodes, focusedNodeId],
  );

  // Sync externally highlighted route from GraphCanvas
  useEffect(() => {
    if (highlightedRoute && highlightedRoute.length >= 2) {
      setActiveRouteCoords(highlightedRoute);
    }
  }, [highlightedRoute]);

  // Auto-simulation periodic tick (every 6 seconds when enabled)
  useEffect(() => {
    if (!autoSim) return;
    const timer = setInterval(async () => {
      try {
        await apiRequest('/simulation/tick', { method: 'POST' });
        await onRefresh();
      } catch (err) {
        console.error('Auto-sim tick failed:', err);
      }
    }, 6000);
    return () => clearInterval(timer);
  }, [autoSim, onRefresh]);

  // TRC Fleet Finite State Machine animation along Leaflet polyline
  useEffect(() => {
    if (!fleet || fleet.stage === 'Siaga') return;
    const timer = setInterval(() => {
      setFleet((prev) => {
        if (!prev) return null;
        if (prev.stage === 'Menuju Lokasi') {
          const nextProg = Math.min(100, prev.progress + 12);
          return nextProg >= 100
            ? { ...prev, stage: 'Memadamkan', progress: 0 }
            : { ...prev, progress: nextProg };
        }
        if (prev.stage === 'Memadamkan') {
          const nextProg = Math.min(100, prev.progress + 20);
          return nextProg >= 100
            ? { ...prev, stage: 'Kembali ke Posko', progress: 0 }
            : { ...prev, progress: nextProg };
        }
        if (prev.stage === 'Kembali ke Posko') {
          const nextProg = Math.min(100, prev.progress + 16);
          return nextProg >= 100
            ? { ...prev, stage: 'Siaga', progress: 100 }
            : { ...prev, progress: nextProg };
        }
        return prev;
      });
    }, 650);
    return () => clearInterval(timer);
  }, [fleet?.stage]);

  const fleetPosition = useMemo<[number, number] | null>(() => {
    if (!fleet || fleet.routeCoords.length === 0) return null;
    if (fleet.stage === 'Memadamkan') return fleet.routeCoords[fleet.routeCoords.length - 1];
    if (fleet.stage === 'Siaga') return fleet.routeCoords[0];

    const coords = fleet.stage === 'Kembali ke Posko' ? [...fleet.routeCoords].reverse() : fleet.routeCoords;
    const idx = Math.min(coords.length - 1, Math.floor((fleet.progress / 100) * (coords.length - 1)));
    return coords[idx];
  }, [fleet]);

  const handleManualTick = async () => {
    setBusyMsg('Menjalankan simulasi telemetri acak...');
    try {
      await apiRequest('/simulation/tick', { method: 'POST' });
      await onRefresh();
    } finally {
      setBusyMsg(null);
    }
  };

  const handleQuickAction = async (nodeId: string, preset: 'kebakaran' | 'asap_tinggi' | 'siaga' | 'padam') => {
    setBusyMsg(`Memperbarui sensor ${nodeId}...`);
    try {
      await apiRequest('/simulation/quick-action', {
        method: 'POST',
        body: JSON.stringify({ nodeId, preset }),
      });
      await onRefresh();
    } finally {
      setBusyMsg(null);
    }
  };

  const handleDispatchTRC = async (targetNodeId?: string) => {
    const target =
      targetNodeId ||
      snapshot.nodes.find((n) => n.visualStatus === 'kebakaran' || n.visualStatus === 'asap_tinggi')?.id ||
      'PNC-ARJ';

    const responder = snapshot.responders[0];
    const originPost = responder?.assignedPostId || 'TRT-00';

    setBusyMsg(`Menghitung rute Dijkstra & mengerahkan TRC ke ${target}...`);
    try {
      const route = await apiRequest<RouteComparisonResponse>(
        `/routes/optimize?start=${encodeURIComponent(originPost)}&end=${encodeURIComponent(target)}`,
      );
      if (route.dijkstra.found) {
        const coords: [number, number][] =
          route.dijkstra.routeGeometry && route.dijkstra.routeGeometry.length >= 2
            ? route.dijkstra.routeGeometry
            : route.dijkstra.pathDetails.map((p) => [p.latitude, p.longitude]);
        setActiveRouteCoords(coords);
        setFleet({
          responderId: responder?.id ?? 'trc-1',
          name: responder?.name ?? 'Regu TRC Alfa',
          stage: 'Menuju Lokasi',
          progress: 0,
          routeCoords: coords,
          targetCode: target,
        });
      }
      const targetNode = snapshot.nodes.find((n) => n.id === target);
      if (targetNode?.activeHotspotId && responder) {
        await apiRequest(`/hotspots/${targetNode.activeHotspotId}/status`, {
          method: 'PATCH',
          body: JSON.stringify({ status: 'dipadamkan', assignedResponderId: responder.id }),
        });
        await onRefresh();
      }
    } finally {
      setBusyMsg(null);
    }
  };

  const getMarkerStyle = (node: MonitorNode) => {
    if (layerMode === 'temp') {
      const color = node.tempC >= 50 ? '#dc2626' : node.tempC >= 38 ? '#f97316' : node.tempC >= 32 ? '#eab308' : '#10b981';
      return { color, radius: node.tempC >= 45 ? 11 : 8 };
    }
    if (layerMode === 'smoke') {
      const color = node.smokePpm >= 300 ? '#7c3aed' : node.smokePpm >= 180 ? '#d97706' : node.smokePpm >= 100 ? '#f59e0b' : '#0ea5e9';
      return { color, radius: node.smokePpm >= 200 ? 11 : 8 };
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

  const filterCards: Array<{ key: 'all' | NodeVisualStatus; label: string; count: number; cls: string }> = [
    { key: 'all', label: 'Semua', count: snapshot.nodes.length, cls: 'border-slate-300 bg-white text-slate-800' },
    { key: 'kebakaran', label: 'Kebakaran', count: snapshot.nodes.filter((n) => n.visualStatus === 'kebakaran').length, cls: 'border-red-300 bg-red-50 text-red-800' },
    { key: 'asap_tinggi', label: 'Asap Tinggi', count: snapshot.nodes.filter((n) => n.visualStatus === 'asap_tinggi').length, cls: 'border-amber-300 bg-amber-50 text-amber-800' },
    { key: 'siaga', label: 'Siaga', count: snapshot.nodes.filter((n) => n.visualStatus === 'siaga').length, cls: 'border-yellow-300 bg-yellow-50 text-yellow-800' },
    { key: 'ditangani', label: 'Ditangani', count: snapshot.nodes.filter((n) => n.visualStatus === 'ditangani').length, cls: 'border-orange-300 bg-orange-50 text-orange-800' },
    { key: 'aman', label: 'Aman', count: snapshot.nodes.filter((n) => n.visualStatus === 'aman').length, cls: 'border-emerald-300 bg-emerald-50 text-emerald-800' },
  ];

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
            onClick={() => setAutoSim((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors ${
              autoSim
                ? 'bg-emerald-600 text-white border-emerald-600'
                : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
            }`}
          >
            {autoSim ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            Simulasi Otomatis: {autoSim ? 'Hidup' : 'Mati'}
          </button>

          <button
            onClick={handleManualTick}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-950 text-xs font-bold"
          >
            <Zap className="w-3.5 h-3.5" /> Coba Simulasi
          </button>

          <button
            onClick={() => handleDispatchTRC()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold"
          >
            <Truck className="w-3.5 h-3.5" /> Kirim TRC
          </button>

          <button
            onClick={onUndo}
            disabled={snapshot.stack.size === 0}
            title="Batalkan aksi terakhir (Ctrl+Z)"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-40 text-white text-xs font-bold"
          >
            <Undo2 className="w-3.5 h-3.5" />
            Undo
            <span className="px-1.5 py-0.2 rounded-full bg-emerald-500 text-[10px] font-extrabold">
              {snapshot.stack.size}
            </span>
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

      {busyMsg && (
        <div className="rounded-xl bg-slate-900 text-emerald-300 px-3.5 py-2 text-xs font-medium">{busyMsg}</div>
      )}

      {/* Map + TRC Fleet Sidebar */}
      <div className="grid lg:grid-cols-12 gap-4">
        <div className="lg:col-span-9 rounded-2xl overflow-hidden border border-slate-200 bg-white shadow-sm h-[540px] relative">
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
            <FlyToNode node={focusedNode} />

            {/* 30 Trail Edges (rendered along OSM trail polylines) */}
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

            {/* Highlighted Dijkstra / TRC Active Route */}
            {activeRouteCoords && activeRouteCoords.length >= 2 && (
              <Polyline
                positions={activeRouteCoords}
                pathOptions={{ color: '#2563eb', weight: 5, opacity: 0.9 }}
              />
            )}

            {/* Animated TRC Unit Marker */}
            {fleetPosition && fleet && (
              <CircleMarker
                center={fleetPosition}
                radius={11}
                pathOptions={{ color: '#ffffff', fillColor: '#2563eb', fillOpacity: 1, weight: 3 }}
              >
                <Tooltip permanent direction="top" offset={[0, -10]}>
                  <span className="font-bold text-[11px]">{fleet.name} ({fleet.stage})</span>
                </Tooltip>
              </CircleMarker>
            )}

            {/* 30 Monitor Nodes */}
            {filteredNodes.map((node) => {
              const style = getMarkerStyle(node);
              const isPatrolCursor = node.id === patrolNodeId;
              return (
                <CircleMarker
                  key={node.id}
                  center={[node.latitude, node.longitude]}
                  radius={isPatrolCursor ? style.radius + 3 : style.radius}
                  pathOptions={{
                    color: isPatrolCursor ? '#0f172a' : '#ffffff',
                    weight: isPatrolCursor ? 3.5 : 2,
                    fillColor: style.color,
                    fillOpacity: 0.92,
                  }}
                >
                  <Tooltip direction="top" offset={[0, -6]}>
                    <span className="font-bold text-xs">{node.code}</span> — {node.name}
                    {isPatrolCursor ? ' [KURSOR PATROLI]' : ''}
                  </Tooltip>
                  <Popup minWidth={250}>
                    <div className="space-y-2 text-xs">
                      <div className="font-bold text-slate-900 text-sm">
                        {node.code} — {node.name}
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
                          onClick={() => handleDispatchTRC(node.id)}
                          className="px-2 py-1.5 rounded bg-orange-600 text-white font-semibold text-[11px]"
                        >
                          Kirim TRC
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
                </CircleMarker>
              );
            })}
          </MapContainer>
        </div>

        {/* TRC Fleet Status & Patrol Cursor Panel */}
        <div className="lg:col-span-3 space-y-4">
          <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <Truck className="w-4 h-4 text-orange-600" /> Panel Armada TRC
            </h3>
            {fleet ? (
              <div className="rounded-xl bg-orange-50 border border-orange-200 p-3 space-y-2">
                <div className="font-bold text-xs text-slate-900">{fleet.name}</div>
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-semibold text-orange-800">{fleet.stage}</span>
                  <span className="font-mono text-slate-600">Target: {fleet.targetCode}</span>
                </div>
                <div className="w-full h-2 bg-orange-200 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-orange-600 transition-all duration-500"
                    style={{ width: `${fleet.progress}%` }}
                  />
                </div>
              </div>
            ) : (
              <div className="text-xs text-slate-500 bg-slate-50 rounded-xl p-3 border border-slate-100">
                Tekan <strong>Kirim TRC</strong> untuk melihat animasi pergerakan armada sepanjang jalur Dijkstra.
              </div>
            )}

            <div className="space-y-2">
              {snapshot.responders.map((r) => (
                <div key={r.id} className="rounded-xl border border-slate-200 px-3 py-2 text-xs">
                  <div className="font-semibold text-slate-800">{r.name}</div>
                  <div className="text-[11px] text-slate-500">Posko: {r.assignedPostId ?? 'TRT-00'} • Siaga</div>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <Navigation className="w-4 h-4 text-emerald-700" /> Kursor Patroli Aktif
            </h3>
            {snapshot.linkedList.currentPatrol ? (
              <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs">
                <div className="font-bold text-emerald-950">
                  {snapshot.linkedList.currentPatrol.nodeCode} — {snapshot.linkedList.currentPatrol.nodeName}
                </div>
                <div className="text-[11px] text-emerald-800 mt-1">
                  Tersinkron dengan Doubly Circular Linked List ({snapshot.linkedList.size} hotspot aktif).
                </div>
              </div>
            ) : (
              <div className="text-xs text-slate-400">Belum ada hotspot aktif di siklus patroli.</div>
            )}
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-4 text-[11px] text-slate-600 space-y-1.5">
            <div className="font-bold text-slate-800 flex items-center gap-1.5">
              <Flame className="w-3.5 h-3.5 text-red-600" /> Legenda Peta
            </div>
            <div className="flex items-center gap-2"><span className="w-3 h-3 rounded-full bg-red-600" /> Kebakaran / Suhu Kritis</div>
            <div className="flex items-center gap-2"><span className="w-3 h-3 rounded-full bg-amber-500" /> Asap Tinggi / Siaga</div>
            <div className="flex items-center gap-2"><span className="w-3 h-3 rounded-full bg-emerald-600" /> Posko / Titik Aman</div>
            <div className="flex items-center gap-2"><span className="w-4 border-t-2 border-dashed border-red-600" /> Ruas Jalan Terblokir</div>
          </div>
        </div>
      </div>
    </div>
  );
};
