import React, { useEffect, useMemo, useState } from 'react';
import { Route as RouteIcon, Unlock, Map as MapIcon, ChevronDown, ChevronUp, AlertOctagon } from 'lucide-react';
import { FullSystemSnapshot, RouteComparisonResponse } from '../types';
import { apiRequest } from '../lib/api';

interface GraphCanvasProps {
  snapshot: FullSystemSnapshot;
  onRefresh: () => Promise<void>;
  onShowRouteOnMap: (coords: [number, number][]) => void;
}

export const GraphCanvas: React.FC<GraphCanvasProps> = ({
  snapshot,
  onRefresh,
  onShowRouteOnMap,
}) => {
  const [startId, setStartId] = useState('TRT-00');
  const [endId, setEndId] = useState('PNC-ARJ');
  const [comparison, setComparison] = useState<RouteComparisonResponse | null>(null);
  const [showAdj, setShowAdj] = useState(false);
  const [busy, setBusy] = useState(false);

  const runOptimize = async (s = startId, e = endId) => {
    setBusy(true);
    try {
      const data = await apiRequest<RouteComparisonResponse>(
        `/routes/optimize?start=${encodeURIComponent(s)}&end=${encodeURIComponent(e)}`,
      );
      setComparison(data);
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    runOptimize(startId, endId);
  }, [startId, endId, snapshot.graph.blockedEdgeCount]);

  // Project WGS84 lat/lng of 30 nodes onto 760x420 SVG viewport
  const projected = useMemo(() => {
    const vertices = snapshot.graph.vertices;
    if (vertices.length === 0) return new Map<string, { x: number; y: number }>();

    const lats = vertices.map((v) => v.latitude);
    const lngs = vertices.map((v) => v.longitude);
    const minLat = Math.min(...lats);
    const maxLat = Math.max(...lats);
    const minLng = Math.min(...lngs);
    const maxLng = Math.max(...lngs);

    const padX = 55;
    const padY = 40;
    const w = 760 - padX * 2;
    const h = 420 - padY * 2;

    const map = new Map<string, { x: number; y: number }>();
    for (const v of vertices) {
      const x = padX + ((v.longitude - minLng) / (maxLng - minLng || 1)) * w;
      const y = padY + ((maxLat - v.latitude) / (maxLat - minLat || 1)) * h;
      map.set(v.id, { x, y });
    }
    return map;
  }, [snapshot.graph.vertices]);

  const dijkstraEdgeSet = useMemo(() => {
    const set = new Set<string>();
    const p = comparison?.dijkstra.path ?? [];
    for (let i = 0; i < p.length - 1; i += 1) {
      const key = p[i] < p[i + 1] ? `${p[i]}::${p[i + 1]}` : `${p[i + 1]}::${p[i]}`;
      set.add(key);
    }
    return set;
  }, [comparison]);

  const handleToggleEdge = async (fromNodeId: string, toNodeId: string) => {
    setBusy(true);
    try {
      await apiRequest('/routes/edges/toggle-block', {
        method: 'POST',
        body: JSON.stringify({ fromNodeId, toNodeId }),
      });
      await onRefresh();
      await runOptimize(startId, endId);
    } finally {
      setBusy(false);
    }
  };

  const handleUnblockAll = async () => {
    setBusy(true);
    try {
      await apiRequest('/routes/edges/unblock-all', { method: 'POST' });
      await onRefresh();
      await runOptimize(startId, endId);
    } finally {
      setBusy(false);
    }
  };

  const handleShowOnMap = () => {
    if (!comparison?.dijkstra.found) return;
    const coords: [number, number][] =
      comparison.dijkstra.routeGeometry && comparison.dijkstra.routeGeometry.length >= 2
        ? comparison.dijkstra.routeGeometry
        : comparison.dijkstra.pathDetails.map((p) => [p.latitude, p.longitude]);
    onShowRouteOnMap(coords);
  };

  return (
    <div className="space-y-4">
      {/* Controls & Route Presets */}
      <div className="flex flex-wrap items-end justify-between gap-3 bg-slate-50 rounded-xl p-3.5 border border-slate-200">
        <div className="flex flex-wrap items-end gap-2.5">
          <div>
            <label className="block text-[11px] font-bold text-slate-600 mb-1">Simpul Asal</label>
            <select
              value={startId}
              onChange={(e) => setStartId(e.target.value)}
              className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs bg-white"
            >
              {snapshot.nodes.map((n) => (
                <option key={n.id} value={n.id}>
                  {n.code} — {n.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-600 mb-1">Simpul Tujuan</label>
            <select
              value={endId}
              onChange={(e) => setEndId(e.target.value)}
              className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs bg-white"
            >
              {snapshot.nodes.map((n) => (
                <option key={n.id} value={n.id}>
                  {n.code} — {n.name}
                </option>
              ))}
            </select>
          </div>
          <button
            onClick={() => {
              setStartId('TRT-00');
              setEndId('PNC-ARJ');
            }}
            className="px-3 py-1.5 rounded-lg bg-emerald-100 hover:bg-emerald-200 text-emerald-900 text-xs font-bold"
          >
            Preset: Respon TRC (TRT-00 → PNC-ARJ)
          </button>
          <button
            onClick={() => {
              setStartId('PNC-02');
              setEndId('SBR-00');
            }}
            className="px-3 py-1.5 rounded-lg bg-sky-100 hover:bg-sky-200 text-sky-900 text-xs font-bold"
          >
            Preset: Evakuasi (PNC-02 → SBR-00)
          </button>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            onClick={handleUnblockAll}
            disabled={busy || snapshot.graph.blockedEdgeCount === 0}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-100 hover:bg-amber-200 disabled:opacity-40 text-amber-950 text-xs font-bold"
          >
            <Unlock className="w-3.5 h-3.5" /> Buka Semua Jalan ({snapshot.graph.blockedEdgeCount})
          </button>
          <button
            onClick={handleShowOnMap}
            disabled={!comparison?.dijkstra.found}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-40 text-white text-xs font-bold"
          >
            <MapIcon className="w-3.5 h-3.5" /> Tampilkan di Peta Utama
          </button>
        </div>
      </div>

      {/* Interactive SVG Graph Canvas */}
      <div className="rounded-2xl bg-slate-950 border border-slate-800 p-3 overflow-x-auto">
        <div className="text-[11px] text-slate-300 mb-2 flex items-center justify-between px-1">
          <span className="flex items-center gap-1.5">
            <AlertOctagon className="w-3.5 h-3.5 text-red-400" />
            <strong>Klik garis ruas jalan</strong> pada kanvas untuk simulasi blokade api / pohon tumbang (otomatis recalculation).
          </span>
          <span className="font-mono text-emerald-400">
            V={snapshot.graph.vertexCount} • E={snapshot.graph.edgeCount} • Blokir={snapshot.graph.blockedEdgeCount}
          </span>
        </div>

        <svg viewBox="0 0 760 420" className="w-full h-auto min-w-[660px] select-none">
          {/* Edges */}
          {snapshot.graph.edges.map((edge) => {
            const p1 = projected.get(edge.fromNodeId);
            const p2 = projected.get(edge.toNodeId);
            if (!p1 || !p2) return null;
            const key =
              edge.fromNodeId < edge.toNodeId
                ? `${edge.fromNodeId}::${edge.toNodeId}`
                : `${edge.toNodeId}::${edge.fromNodeId}`;
            const onDijkstra = dijkstraEdgeSet.has(key);
            const mx = (p1.x + p2.x) / 2;
            const my = (p1.y + p2.y) / 2;

            return (
              <g
                key={edge.id}
                className="cursor-pointer group"
                onClick={() => handleToggleEdge(edge.fromNodeId, edge.toNodeId)}
              >
                {/* Invisible wider hit target */}
                <line x1={p1.x} y1={p1.y} x2={p2.x} y2={p2.y} stroke="transparent" strokeWidth="14" />
                <line
                  x1={p1.x}
                  y1={p1.y}
                  x2={p2.x}
                  y2={p2.y}
                  stroke={edge.isBlocked ? '#ef4444' : onDijkstra ? '#3b82f6' : '#475569'}
                  strokeWidth={edge.isBlocked ? 3 : onDijkstra ? 3.5 : 1.8}
                  strokeDasharray={edge.isBlocked ? '5 5' : undefined}
                />
                <rect x={mx - 15} y={my - 8} width="30" height="14" rx="4" fill="#0f172a" fillOpacity="0.88" />
                <text
                  x={mx}
                  y={my + 2}
                  textAnchor="middle"
                  fontSize="8.5"
                  fontFamily="monospace"
                  fill={edge.isBlocked ? '#fca5a5' : onDijkstra ? '#93c5fd' : '#94a3b8'}
                >
                  {edge.isBlocked ? 'BLOK' : `${edge.distanceKm}`}
                </text>
              </g>
            );
          })}

          {/* Vertices */}
          {snapshot.graph.vertices.map((v) => {
            const pos = projected.get(v.id);
            if (!pos) return null;
            const isStart = v.id === startId;
            const isEnd = v.id === endId;
            const fill = isStart
              ? '#10b981'
              : isEnd
              ? '#ef4444'
              : v.type === 'posko'
              ? '#059669'
              : v.type === 'persimpangan'
              ? '#f59e0b'
              : '#cbd5e1';

            return (
              <g key={v.id}>
                <circle
                  cx={pos.x}
                  cy={pos.y}
                  r={isStart || isEnd ? 8 : v.type === 'posko' ? 6.5 : 5}
                  fill={fill}
                  stroke="#0f172a"
                  strokeWidth="2"
                />
                <text
                  x={pos.x}
                  y={pos.y - 9}
                  textAnchor="middle"
                  fontSize="8.5"
                  fontWeight={isStart || isEnd ? 'bold' : 'normal'}
                  fill={isStart ? '#6ee7b7' : isEnd ? '#fca5a5' : '#e2e8f0'}
                  fontFamily="monospace"
                >
                  {v.code}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Dijkstra vs BFS vs DFS Comparison Metrics */}
      {comparison && (
        <div className="grid md:grid-cols-4 gap-3">
          {[
            { title: 'Dijkstra (Min-Heap)', res: comparison.dijkstra, accent: 'border-blue-500 bg-blue-50/60' },
            { title: 'BFS (Ruas Tersedikit)', res: comparison.bfs, accent: 'border-emerald-500 bg-emerald-50/50' },
            { title: 'DFS (Eksplorasi)', res: comparison.dfs, accent: 'border-amber-500 bg-amber-50/50' },
          ].map((item) => (
            <div key={item.title} className={`rounded-xl border-2 p-3 text-xs ${item.accent}`}>
              <div className="font-bold text-slate-900 flex items-center gap-1.5">
                <RouteIcon className="w-3.5 h-3.5" /> {item.title}
              </div>
              {item.res.found ? (
                <>
                  <div className="mt-1.5 text-lg font-extrabold text-slate-900">{item.res.totalDistanceKm} km</div>
                  <div className="text-[11px] text-slate-600">
                    {item.res.hopCount} ruas • {item.res.visitedCount} simpul • {item.res.stepCount} langkah •{' '}
                    <span className="font-mono font-bold">{item.res.executionTimeMs} ms</span>
                  </div>
                  <div className="mt-1.5 font-mono text-[10px] text-slate-700 break-words">
                    {item.res.path.join(' → ')}
                  </div>
                </>
              ) : (
                <div className="mt-2 text-red-700 font-bold">{item.res.message || 'Jalur terputus'}</div>
              )}
            </div>
          ))}

          <div className="rounded-xl border border-slate-200 bg-white p-3 text-xs flex flex-col justify-between">
            <div>
              <div className="font-bold text-slate-900">Jalur Alternatif (DFS Rekursif)</div>
              <div className="mt-1.5 text-2xl font-extrabold text-slate-900">
                {comparison.alternatives.count}
                {comparison.alternatives.capped ? '+' : ''} rute
              </div>
              <div className="text-[11px] text-slate-500">
                {comparison.alternatives.stepCount} langkah • {comparison.alternatives.executionTimeMs} ms
              </div>
            </div>
            <button
              onClick={() => setShowAdj((v) => !v)}
              className="mt-2 inline-flex items-center justify-center gap-1 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-[11px] font-bold"
            >
              Lihat Adjacency List {showAdj ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>
      )}

      {/* Collapsible Adjacency List Inspector */}
      {showAdj && (
        <div className="rounded-xl bg-slate-900 text-slate-200 p-4 font-mono text-[11px] max-h-60 overflow-y-auto space-y-1">
          <div className="text-emerald-400 font-bold mb-2">Adjacency List (Map&lt;NodeId, Edge[]&gt;):</div>
          {Object.entries(snapshot.graph.adjacencyList).map(([nodeId, neighbors]) => (
            <div key={nodeId} className="flex flex-wrap gap-1.5">
              <span className="text-amber-300 font-bold w-16">{nodeId}:</span>
              <span className="text-slate-300">
                [
                {neighbors
                  .map((e) => `${e.to}(${e.weightKm}km${e.isBlocked ? ',BLOK' : ''})`)
                  .join(', ')}
                ]
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
