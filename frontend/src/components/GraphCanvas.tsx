import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Route as RouteIcon,
  Unlock,
  Map as MapIcon,
  ChevronDown,
  ChevronUp,
  AlertOctagon,
  ZoomIn,
  ZoomOut,
  RotateCcw,
} from 'lucide-react';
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
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const dragStartRef = useRef<{ clientX: number; clientY: number; panX: number; panY: number } | null>(null);
  const didDragRef = useRef(false);

  const clampZoom = (next: number) => Math.min(4.5, Math.max(0.85, Number(next.toFixed(2))));

  const handleWheel = (e: React.WheelEvent<SVGSVGElement>) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.18 : 1 / 1.18;
    setZoom((z) => clampZoom(z * factor));
  };

  const handleMouseDown = (e: React.MouseEvent<SVGSVGElement>) => {
    if (e.button !== 0) return;
    setIsDragging(true);
    didDragRef.current = false;
    dragStartRef.current = { clientX: e.clientX, clientY: e.clientY, panX: pan.x, panY: pan.y };
  };

  const handleMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    if (!isDragging || !dragStartRef.current || !svgRef.current) return;
    const dxPx = e.clientX - dragStartRef.current.clientX;
    const dyPx = e.clientY - dragStartRef.current.clientY;
    if (Math.hypot(dxPx, dyPx) > 4) {
      didDragRef.current = true;
    }
    const rect = svgRef.current.getBoundingClientRect();
    const scaleX = (760 / zoom) / (rect.width || 760);
    const scaleY = (420 / zoom) / (rect.height || 420);
    setPan({
      x: dragStartRef.current.panX + dxPx * scaleX,
      y: dragStartRef.current.panY + dyPx * scaleY,
    });
  };

  const handleMouseUpOrLeave = () => {
    setIsDragging(false);
    dragStartRef.current = null;
  };

  const handleResetView = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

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
    void runOptimize(startId, endId);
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

      {/* Interactive SVG Graph Canvas (Zoomable & Pannable) */}
      <div className="rounded-2xl bg-slate-950 border border-slate-800 p-3 overflow-hidden">
        <div className="text-[11px] text-slate-300 mb-2 flex flex-wrap items-center justify-between gap-2 px-1">
          <span className="flex items-center gap-1.5">
            <AlertOctagon className="w-3.5 h-3.5 text-red-400" />
            <strong>Klik garis ruas jalan</strong> untuk simulasi blokade • <strong>Gulir</strong> untuk perbesar/perkecil • <strong>Seret</strong> untuk geser.
          </span>
          <div className="flex items-center gap-2">
            <div className="inline-flex items-center gap-1 bg-slate-900 border border-slate-700 rounded-lg px-1.5 py-0.5">
              <button
                type="button"
                onClick={() => setZoom((z) => clampZoom(z / 1.25))}
                title="Perkecil"
                className="p-1 text-slate-300 hover:text-white"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <span className="font-mono text-[10px] text-slate-300 min-w-[38px] text-center">
                {Math.round(zoom * 100)}%
              </span>
              <button
                type="button"
                onClick={() => setZoom((z) => clampZoom(z * 1.25))}
                title="Perbesar"
                className="p-1 text-slate-300 hover:text-white"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={handleResetView}
                title="Reset tampilan"
                className="p-1 text-slate-300 hover:text-white border-l border-slate-700 ml-0.5 pl-1.5"
              >
                <RotateCcw className="w-3 h-3" />
              </button>
            </div>
            <span className="font-mono text-emerald-400">
              V={snapshot.graph.vertexCount} • E={snapshot.graph.edgeCount} • Blokir={snapshot.graph.blockedEdgeCount}
            </span>
          </div>
        </div>

        {(() => {
          const vbW = 760 / zoom;
          const vbH = 420 / zoom;
          const vbX = (760 - vbW) / 2 - pan.x;
          const vbY = (420 - vbH) / 2 - pan.y;
          const inv = 1 / Math.pow(zoom, 0.65);

          return (
            <svg
              ref={svgRef}
              viewBox={`${vbX} ${vbY} ${vbW} ${vbH}`}
              onWheel={handleWheel}
              onMouseDown={handleMouseDown}
              onMouseMove={handleMouseMove}
              onMouseUp={handleMouseUpOrLeave}
              onMouseLeave={handleMouseUpOrLeave}
              className={`w-full h-[420px] select-none touch-none ${
                isDragging ? 'cursor-grabbing' : 'cursor-grab'
              }`}
            >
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

                // Curve the Lawang eastern bypass (LWG-02 <-> LWG-04) outward so it does not overlap LWG-03 Sabana
                const isCurvedBypass = key === 'LWG-02::LWG-04';
                let pathD = `M ${p1.x} ${p1.y} L ${p2.x} ${p2.y}`;
                let mx = (p1.x + p2.x) / 2;
                let my = (p1.y + p2.y) / 2;

                if (isCurvedBypass) {
                  const dx = p2.x - p1.x;
                  const dy = p2.y - p1.y;
                  const len = Math.hypot(dx, dy) || 1;
                  // Perpendicular normal pointing northeast (east/up of LWG-03 Sabana)
                  let nx = -dy / len;
                  let ny = dx / len;
                  if (nx < 0) {
                    nx = -nx;
                    ny = -ny;
                  }
                  const offset = 34;
                  const cx = mx + nx * offset;
                  const cy = my + ny * offset;
                  pathD = `M ${p1.x} ${p1.y} Q ${cx} ${cy} ${p2.x} ${p2.y}`;
                  // Exact midpoint on quadratic Bezier at t = 0.5
                  mx = 0.25 * p1.x + 0.5 * cx + 0.25 * p2.x;
                  my = 0.25 * p1.y + 0.5 * cy + 0.25 * p2.y;
                }

                const strokeColor = edge.isBlocked ? '#ef4444' : onDijkstra ? '#3b82f6' : '#475569';
                const strokeW = (edge.isBlocked ? 3 : onDijkstra ? 3.5 : 1.8) * inv;
                const badgeW = 30 * inv;
                const badgeH = 14 * inv;

                return (
                  <g
                    key={edge.id}
                    className="cursor-pointer group"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (didDragRef.current) return;
                      void handleToggleEdge(edge.fromNodeId, edge.toNodeId);
                    }}
                  >
                    {/* Invisible wider hit target */}
                    <path d={pathD} fill="none" stroke="transparent" strokeWidth={14 * inv} />
                    <path
                      d={pathD}
                      fill="none"
                      stroke={strokeColor}
                      strokeWidth={strokeW}
                      strokeDasharray={edge.isBlocked ? `${5 * inv} ${5 * inv}` : undefined}
                    />
                    <rect
                      x={mx - badgeW / 2}
                      y={my - badgeH / 2}
                      width={badgeW}
                      height={badgeH}
                      rx={4 * inv}
                      fill="#0f172a"
                      fillOpacity="0.9"
                    />
                    <text
                      x={mx}
                      y={my + 2.5 * inv}
                      textAnchor="middle"
                      fontSize={8.5 * inv}
                      fontFamily="monospace"
                      fill={edge.isBlocked ? '#fca5a5' : onDijkstra ? '#93c5fd' : '#94a3b8'}
                      style={{ pointerEvents: 'none' }}
                    >
                      {edge.isBlocked ? 'BLOK' : `${edge.distanceKm}`}
                    </text>
                  </g>
                );
              })}

              {/* Vertices (pointer-events disabled so labels never block clicking short edges) */}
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
                const radius = (isStart || isEnd ? 7.5 : v.type === 'posko' ? 6 : 4.5) * inv;

                return (
                  <g key={v.id} style={{ pointerEvents: 'none' }}>
                    <circle
                      cx={pos.x}
                      cy={pos.y}
                      r={radius}
                      fill={fill}
                      stroke="#0f172a"
                      strokeWidth={1.8 * inv}
                    />
                    <text
                      x={pos.x}
                      y={pos.y - radius - 3 * inv}
                      textAnchor="middle"
                      fontSize={8.5 * inv}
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
          );
        })()}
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
