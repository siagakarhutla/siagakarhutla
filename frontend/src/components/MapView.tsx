import React, { useEffect, useMemo, useRef, useState } from 'react';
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
  Cpu,
  Navigation,
  Maximize2,
  X,
  AlertCircle,
  CheckCircle2,
  Info,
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
  autoSim: boolean;
  onToggleAutoSim: () => void;
  onManualTick: () => Promise<void>;
  onDispatchTrc: (nodeId?: string) => Promise<void>;
  busyMsg: string | null;
  dispatchNotice: DispatchNotice | null;
  onDismissNotice: () => void;
  onRefresh: () => Promise<void>;
  onOpenDeviceSim: (nodeId: string) => void;
  onUndo: () => Promise<void>;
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

function getDispatchMarkerPosition(dispatch: ActiveDispatch): [number, number] | null {
  if (dispatch.routeCoords.length === 0) return null;
  if (dispatch.stage === 'Kembali ke Posko') {
    const reversed = [...dispatch.routeCoords].reverse();
    const idx = Math.min(reversed.length - 1, Math.floor((dispatch.progress / 100) * (reversed.length - 1)));
    return reversed[idx];
  }
  const idx = Math.min(
    dispatch.routeCoords.length - 1,
    Math.floor((dispatch.travelProgress / 100) * (dispatch.routeCoords.length - 1)),
  );
  return dispatch.routeCoords[idx];
}

export const MapView: React.FC<MapViewProps> = ({
  snapshot,
  focusedNodeId,
  onFocusedNodeHandled,
  highlightedRoute,
  onClearHighlightedRoute,
  activeDispatches,
  autoSim,
  onToggleAutoSim,
  onManualTick,
  onDispatchTrc,
  busyMsg,
  dispatchNotice,
  onDismissNotice,
  onRefresh,
  onOpenDeviceSim,
  onUndo,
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
      return { color, radius: node.tempC >= 45 ? 11 : 8 };
    }
    if (layerMode === 'smoke') {
      const color =
        node.smokePpm >= 300 ? '#7c3aed' : node.smokePpm >= 180 ? '#d97706' : node.smokePpm >= 100 ? '#f59e0b' : '#0ea5e9';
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
            onClick={onToggleAutoSim}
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
            onClick={onManualTick}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-950 text-xs font-bold"
          >
            <Zap className="w-3.5 h-3.5" /> Coba Simulasi
          </button>

          <button
            onClick={() => onDispatchTrc()}
            title="Kerahkan Regu TRC terdekat via Dijkstra ke titik Kebakaran / Asap Tinggi paling mendesak"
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
        <div className="lg:col-span-9 rounded-2xl overflow-hidden border border-slate-200 bg-white shadow-sm h-[540px] relative">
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

            {/* Active Multi-Unit TRC Dispatches (Polylines + Animated Markers) */}
            {activeDispatches.map((dispatch) => {
              const markerPos = getDispatchMarkerPosition(dispatch);
              const activeStopCode = dispatch.extinguishingNodeCode ?? dispatch.targetCode;
              return (
                <React.Fragment key={dispatch.id}>
                  {dispatch.routeCoords.length >= 2 && (
                    <Polyline
                      positions={dispatch.routeCoords}
                      pathOptions={{ color: dispatch.color, weight: 5, opacity: 0.9 }}
                    />
                  )}
                  {markerPos && (
                    <CircleMarker
                      center={markerPos}
                      radius={11}
                      pathOptions={{ color: '#ffffff', fillColor: dispatch.color, fillOpacity: 1, weight: 3 }}
                    >
                      <Tooltip permanent direction="top" offset={[0, -10]}>
                        <span className="font-bold text-[11px]">
                          {dispatch.responderName} ({dispatch.stage}
                          {dispatch.stage === 'Memadamkan' ? ` • ${activeStopCode}` : ''})
                        </span>
                      </Tooltip>
                    </CircleMarker>
                  )}
                </React.Fragment>
              );
            })}

            {/* 30 Monitor Nodes */}
            {filteredNodes.map((node) => {
              const style = getMarkerStyle(node);
              const isPatrolCursor = node.id === patrolNodeId;
              const isSafeNode = node.visualStatus === 'aman';
              const isNodeHandled = handledNodeIds.has(node.id);
              const disableDispatchBtn = isSafeNode || isNodeHandled;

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
                </CircleMarker>
              );
            })}
          </MapContainer>
        </div>

        {/* Regu TRC Status & Patrol Cursor Panel */}
        <div className="lg:col-span-3 space-y-4">
          <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                <Truck className="w-4 h-4 text-orange-600" /> Panel Regu TRC
              </h3>
              {activeDispatches.length > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-orange-100 text-orange-800 text-[10px] font-extrabold">
                  {activeDispatches.length} Aktif
                </span>
              )}
            </div>

            {activeDispatches.length > 0 ? (
              <div className="space-y-2.5 max-h-[220px] overflow-y-auto pr-0.5">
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
                Tekan <strong>Kirim TRC</strong> untuk mengerahkan Regu TRC terdekat via Dijkstra ke titik{' '}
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
            <div className="flex items-center gap-2">
              <span className="w-3 h-3 rounded-full bg-red-600" /> Kebakaran / Suhu Kritis
            </div>
            <div className="flex items-center gap-2">
              <span className="w-3 h-3 rounded-full bg-amber-500" /> Asap Tinggi / Siaga
            </div>
            <div className="flex items-center gap-2">
              <span className="w-3 h-3 rounded-full bg-emerald-600" /> Posko / Titik Aman
            </div>
            <div className="flex items-center gap-2">
              <span className="w-4 border-t-2 border-dashed border-red-600" /> Ruas Jalan Terblokir
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
