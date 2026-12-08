import React, { useState } from 'react';
import {
  Layers,
  Undo2,
  Redo2,
  Trash2,
  ArrowRight,
  ArrowLeft,
  FolderTree,
  GitBranch,
  Search,
  AlertTriangle,
  Terminal,
  Plus,
} from 'lucide-react';
import { FullSystemSnapshot, HotspotSeverity, RegionTreeJsonNode } from '../types';
import { apiRequest } from '../lib/api';
import { GraphCanvas } from './GraphCanvas';
import { DsBenchmarkPanel } from './DsBenchmarkPanel';

type InspectorTab = 'stack' | 'queue' | 'linkedlist' | 'tree' | 'recursive' | 'graph' | 'benchmark';

interface AdminDSInspectorProps {
  snapshot: FullSystemSnapshot;
  onRefresh: () => Promise<void>;
  onFocusMapNode: (nodeId: string) => void;
  onShowRouteOnMap: (coords: [number, number][]) => void;
}

export const AdminDSInspector: React.FC<AdminDSInspectorProps> = ({
  snapshot,
  onRefresh,
  onFocusMapNode,
  onShowRouteOnMap,
}) => {
  const [activeDS, setActiveDS] = useState<InspectorTab>('stack');
  const [lastMetric, setLastMetric] = useState<string | null>(null);

  // Queue enqueue test form state
  const [qNodeId, setQNodeId] = useState('LWG-03');
  const [qSeverity, setQSeverity] = useState<HotspotSeverity>('sedang');
  const [qDesc, setQDesc] = useState('Uji Enqueue langsung dari Panel Inspektor');

  // Tree expand/collapse & add node state
  const [expandedIds, setExpandedIds] = useState<Set<string>>(
    new Set(['REG-JATIM', 'REG-MLG', 'REG-PSR', 'REG-BTU', 'REG-LWG', 'REG-PWD', 'REG-PRG', 'REG-BMJ']),
  );

  // Recursive console trace state
  const [recTrace, setRecTrace] = useState<string[]>([]);
  const [recSummary, setRecSummary] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('Puncak Arjuno');

  const pills = snapshot.summaryPills;

  // Stack operations
  const handleStackAction = async (op: 'undo' | 'redo' | 'clear') => {
    try {
      const res = await apiRequest<{ metrics?: { stepCount: number; executionTimeMs: number } }>(
        `/admin-ds/stack/${op}`,
        { method: 'POST' },
      );
      await onRefresh();
      if (res.metrics) {
        setLastMetric(
          `Stack ${op.toUpperCase()} selesai (${res.metrics.stepCount} langkah, ${res.metrics.executionTimeMs} ms)`,
        );
      }
    } catch (err) {
      setLastMetric(err instanceof Error ? err.message : 'Operasi Stack gagal.');
    }
  };

  // Queue operations
  const handleEnqueueTest = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await apiRequest<{ queueMetrics: { stepCount: number; executionTimeMs: number } }>('/reports', {
      method: 'POST',
      body: JSON.stringify({ nodeId: qNodeId, severity: qSeverity, description: qDesc }),
    });
    await onRefresh();
    setLastMetric(
      `Queue ENQUEUE O(1): ${res.queueMetrics.stepCount} langkah, ${res.queueMetrics.executionTimeMs} ms`,
    );
  };

  const handleDequeueFront = async () => {
    try {
      const res = await apiRequest<{ metrics: { stepCount: number; executionTimeMs: number } }>(
        '/reports/dequeue',
        { method: 'POST', body: JSON.stringify({ assignedResponderId: snapshot.responders[0]?.id ?? null }) },
      );
      await onRefresh();
      setLastMetric(`Queue DEQUEUE O(1): ${res.metrics.stepCount} langkah, ${res.metrics.executionTimeMs} ms`);
    } catch (err) {
      setLastMetric(err instanceof Error ? err.message : 'Antrean kosong.');
    }
  };

  // Linked List patrol rotation
  const handlePatrol = async (dir: 'next' | 'prev') => {
    const res = await apiRequest<{
      current: { nodeId: string; nodeCode: string; nodeName: string } | null;
      metrics: { stepCount: number; executionTimeMs: number };
    }>(`/hotspots/patrol/${dir}`, { method: 'POST' });
    await onRefresh();
    if (res.current) {
      setLastMetric(
        `LinkedList ${dir === 'next' ? 'nextPatrol()' : 'prevPatrol()'} → ${res.current.nodeCode} (${res.metrics.stepCount} langkah, ${res.metrics.executionTimeMs} ms)`,
      );
    }
  };

  // Recursive operations
  const handleRunAggregate = async (regionId = 'REG-JATIM') => {
    const res = await apiRequest<{
      regionName: string;
      totalActiveHotspots: number;
      totalWaitingHotspots: number;
      callCount: number;
      maxDepth: number;
      trace: string[];
      executionTimeMs: number;
    }>(`/admin-ds/tree/aggregate?regionId=${encodeURIComponent(regionId)}`);
    setRecTrace(res.trace);
    setRecSummary(
      `Agregasi [${res.regionName}]: ${res.totalActiveHotspots} aktif, ${res.totalWaitingHotspots} menunggu | callCount=${res.callCount}, maxDepth=${res.maxDepth}, waktu=${res.executionTimeMs} ms`,
    );
  };

  const handleRunUrgent = async () => {
    const res = await apiRequest<{
      found: boolean;
      nodeCode: string | null;
      nodeName: string | null;
      severity: string | null;
      urgencyScore: number;
      callCount: number;
      maxDepth: number;
      trace: string[];
      executionTimeMs: number;
    }>('/admin-ds/tree/urgent');
    setRecTrace(res.trace);
    setRecSummary(
      res.found
        ? `Titik Paling Mendesak: ${res.nodeCode} (${res.nodeName}) — keparahan ${res.severity}, skor=${res.urgencyScore} | callCount=${res.callCount}, waktu=${res.executionTimeMs} ms`
        : 'Tidak ada hotspot aktif saat ini.',
    );
  };

  const handleRunBacktracking = async () => {
    const res = await apiRequest<{
      found: boolean;
      path: Array<{ id: string; name: string }>;
      callCount: number;
      backtrackCount: number;
      maxDepth: number;
      trace: string[];
      executionTimeMs: number;
    }>(`/admin-ds/tree/search?q=${encodeURIComponent(searchQuery)}`);
    setRecTrace(res.trace);
    setRecSummary(
      res.found
        ? `Jalur DFS Backtracking: ${res.path.map((p) => p.name).join(' → ')} | callCount=${res.callCount}, backtrack=${res.backtrackCount}, waktu=${res.executionTimeMs} ms`
        : `Target "${searchQuery}" tidak ditemukan (callCount=${res.callCount}, backtrack=${res.backtrackCount}).`,
    );
  };

  const collectAllTreeIds = (node: RegionTreeJsonNode | null, acc: string[] = []): string[] => {
    if (!node) return acc;
    acc.push(node.id);
    for (const c of node.children) collectAllTreeIds(c, acc);
    return acc;
  };

  const renderTreeNode = (node: RegionTreeJsonNode, depth = 0): React.ReactNode => {
    const isExpanded = expandedIds.has(node.id);
    return (
      <div key={node.id} className={depth > 0 ? 'ml-5 pl-3 border-l border-slate-200 mt-1.5' : ''}>
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 border border-slate-200 px-3 py-1.5 text-xs">
          <button
            type="button"
            onClick={() => {
              const next = new Set(expandedIds);
              if (next.has(node.id)) next.delete(node.id);
              else next.add(node.id);
              setExpandedIds(next);
            }}
            className="font-semibold text-slate-900 text-left flex items-center gap-1.5"
          >
            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 uppercase">
              {node.level}
            </span>
            {node.name}
          </button>
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-semibold text-red-700">Aktif: {node.activeHotspots}</span>
            <span className="text-[11px] font-semibold text-amber-700">Antre: {node.waitingHotspots}</span>
            <button
              onClick={() => {
                setActiveDS('recursive');
                void handleRunAggregate(node.id);
              }}
              className="px-2 py-0.5 rounded bg-slate-900 text-white text-[10px] font-bold"
            >
              Agregasi Rekursif
            </button>
          </div>
        </div>

        {isExpanded && (
          <div className="mt-1">
            {node.monitorNodes.length > 0 && (
              <div className="ml-5 mt-1 flex flex-wrap gap-1.5">
                {node.monitorNodes.map((m) => (
                  <button
                    key={m.id}
                    onClick={() => onFocusMapNode(m.id)}
                    className={`px-2 py-1 rounded-md border text-[11px] font-mono transition-colors ${
                      m.activeCount > 0
                        ? 'bg-red-50 border-red-300 text-red-800 font-bold'
                        : 'bg-white border-slate-200 text-slate-700 hover:border-emerald-400'
                    }`}
                  >
                    {m.code} ({m.name})
                  </button>
                ))}
              </div>
            )}
            {node.children.map((child) => renderTreeNode(child, depth + 1))}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {/* Summary Pill Bar (Two-Way Live Sync) */}
      <div className="bg-pine-950 text-white rounded-2xl p-3 flex flex-wrap items-center justify-between gap-2 border border-pine-800">
        <div className="flex flex-wrap gap-2">
          {[
            { id: 'stack' as InspectorTab, label: `Stack: ${pills.stackSize} aksi (Redo: ${pills.stackRedoSize})` },
            { id: 'queue' as InspectorTab, label: `Queue: ${pills.queueSize} antre` },
            { id: 'linkedlist' as InspectorTab, label: `Linked List: ${pills.linkedListSize} node` },
            { id: 'tree' as InspectorTab, label: `Tree: ${pills.treeLeaves} daun` },
            { id: 'recursive' as InspectorTab, label: `Rekursif: ${pills.treeLevels} level` },
            { id: 'graph' as InspectorTab, label: `Graph: ${pills.graphVertices}V · ${pills.graphEdges}E` },
            { id: 'benchmark' as InspectorTab, label: 'Benchmark & Ekspor CSV/JSON' },
          ].map((pill) => (
            <button
              key={pill.id}
              onClick={() => setActiveDS(pill.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors ${
                activeDS === pill.id
                  ? pill.id === 'benchmark'
                    ? 'bg-ember-500 text-white shadow-sm'
                    : 'bg-pine-600 text-white shadow-sm'
                  : 'bg-white/10 text-pine-100 hover:bg-white/20'
              }`}
            >
              {pill.label}
            </button>
          ))}
        </div>
        <span className="text-[11px] text-emerald-300 font-mono">Two-Way Live Sync Aktif</span>
      </div>

      {lastMetric && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-2 text-xs font-mono text-emerald-950">
          {lastMetric}
        </div>
      )}

      {/* 1. STACK (UNDO / REDO) */}
      {activeDS === 'stack' && (
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Layers className="w-5 h-5 text-emerald-700" /> Stack LIFO — ActivityUndoStack &amp; RedoStack
              </h3>
              <p className="text-xs text-slate-500">
                Linked-node pointer <code>top</code> O(1). Mendukung pintasan keyboard <strong>Ctrl+Z</strong>.
              </p>
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => handleStackAction('undo')}
                disabled={snapshot.stack.size === 0}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-40 text-white text-xs font-bold"
              >
                <Undo2 className="w-3.5 h-3.5" /> Undo (pop)
              </button>
              <button
                onClick={() => handleStackAction('redo')}
                disabled={snapshot.stack.redoSize === 0}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white text-xs font-bold"
              >
                <Redo2 className="w-3.5 h-3.5" /> Redo ({snapshot.stack.redoSize})
              </button>
              <button
                onClick={() => handleStackAction('clear')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-50 hover:bg-red-100 text-red-700 text-xs font-bold border border-red-200"
              >
                <Trash2 className="w-3.5 h-3.5" /> Kosongkan
              </button>
            </div>
          </div>

          <div className="grid md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <div className="text-xs font-bold text-slate-700">Undo Stack ({snapshot.stack.size} aksi)</div>
              {snapshot.stack.items.slice(0, 10).map((item, idx) => (
                <div
                  key={item.id}
                  className={`rounded-xl border p-3 text-xs flex items-center justify-between ${
                    idx === 0 ? 'border-emerald-500 bg-emerald-50/70' : 'border-slate-200 bg-slate-50'
                  }`}
                >
                  <div>
                    <div className="font-bold text-slate-900">
                      {idx === 0 && (
                        <span className="mr-1.5 px-1.5 py-0.5 rounded bg-emerald-700 text-white text-[10px]">TOP</span>
                      )}
                      {item.nodeCode} — {item.actionType}
                    </div>
                    <div className="text-[11px] text-slate-600">
                      {item.prevStatus ?? 'baru'} → <strong>{item.newStatus}</strong> ({item.actorName})
                    </div>
                  </div>
                  <span className="text-[10px] font-mono text-slate-400">
                    {new Date(item.timestamp).toLocaleTimeString('id-ID')}
                  </span>
                </div>
              ))}
              {snapshot.stack.items.length === 0 && (
                <div className="text-xs text-slate-400 py-4 text-center border border-dashed rounded-xl">Stack kosong.</div>
              )}
            </div>

            <div className="space-y-2">
              <div className="text-xs font-bold text-slate-700">Redo Stack ({snapshot.stack.redoSize} aksi dibatalkan)</div>
              {snapshot.stack.redoItems.map((item, idx) => (
                <div key={item.id} className="rounded-xl border border-amber-200 bg-amber-50/60 p-3 text-xs">
                  <div className="font-bold text-amber-950">
                    {idx === 0 && (
                      <span className="mr-1.5 px-1.5 py-0.5 rounded bg-amber-600 text-white text-[10px]">REDO TOP</span>
                    )}
                    {item.nodeCode} — {item.prevStatus} → {item.newStatus}
                  </div>
                </div>
              ))}
              {snapshot.stack.redoItems.length === 0 && (
                <div className="text-xs text-slate-400 py-4 text-center border border-dashed rounded-xl">
                  Belum ada aksi di Redo Stack. Tekan Undo terlebih dahulu.
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 2. QUEUE (FIFO O(1)) */}
      {activeDS === 'queue' && (
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-slate-900">Queue FIFO — ReportQueue (Linked-Node O(1))</h3>
              <p className="text-xs text-slate-500">
                Panjang: <strong>{snapshot.queue.metrics.currentLength}</strong> • Masuk:{' '}
                <strong>{snapshot.queue.metrics.totalEnqueued}</strong> • Dilayani:{' '}
                <strong>{snapshot.queue.metrics.totalDequeued}</strong> • Batal:{' '}
                <strong>{snapshot.queue.metrics.totalCancelled}</strong>
              </p>
            </div>
            <button
              onClick={handleDequeueFront}
              disabled={snapshot.queue.items.length === 0}
              className="px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-40 text-white text-xs font-bold"
            >
              Dequeue Terdepan (FRONT)
            </button>
          </div>

          {/* Horizontal FRONT -> REAR Visualization */}
          <div className="flex items-center gap-2 overflow-x-auto pb-2">
            {snapshot.queue.items.map((item, idx) => (
              <React.Fragment key={item.id}>
                <div
                  className={`min-w-[200px] rounded-xl border-2 p-3 text-xs shrink-0 ${
                    idx === 0 ? 'border-amber-500 bg-amber-50' : 'border-slate-200 bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-bold text-slate-900">{item.nodeCode}</span>
                    {idx === 0 && <span className="px-1.5 py-0.5 rounded bg-amber-600 text-white text-[10px] font-bold">FRONT</span>}
                    {idx === snapshot.queue.items.length - 1 && idx !== 0 && (
                      <span className="px-1.5 py-0.5 rounded bg-slate-700 text-white text-[10px] font-bold">REAR</span>
                    )}
                  </div>
                  <div className="font-semibold text-slate-800 mt-1">{item.nodeName}</div>
                  <div className="text-[11px] text-slate-500 capitalize">Keparahan: {item.severity}</div>
                  <div className="text-[10px] text-slate-500 font-mono mt-1">
                    {item.tempC}°C • {item.smokePpm} ppm • Tanah {item.soilMoisturePct}%
                  </div>
                </div>
                {idx < snapshot.queue.items.length - 1 && <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />}
              </React.Fragment>
            ))}
            {snapshot.queue.items.length === 0 && (
              <div className="w-full py-6 text-center text-xs text-slate-400 border border-dashed rounded-xl">
                Antrean kosong. Tambahkan laporan uji di bawah ini.
              </div>
            )}
          </div>

          <div className="grid md:grid-cols-2 gap-4">
            {/* Inline Enqueue Form */}
            <form onSubmit={handleEnqueueTest} className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-2.5">
              <div className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                <Plus className="w-4 h-4 text-emerald-700" /> Uji Enqueue Laporan Langsung
              </div>
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={qNodeId}
                  onChange={(e) => setQNodeId(e.target.value)}
                  className="rounded-lg border border-slate-300 px-2 py-1.5 text-xs bg-white"
                >
                  {snapshot.nodes.map((n) => (
                    <option key={n.id} value={n.id}>
                      {n.code} — {n.name}
                    </option>
                  ))}
                </select>
                <select
                  value={qSeverity}
                  onChange={(e) => setQSeverity(e.target.value as HotspotSeverity)}
                  className="rounded-lg border border-slate-300 px-2 py-1.5 text-xs bg-white"
                >
                  <option value="rendah">Rendah</option>
                  <option value="sedang">Sedang</option>
                  <option value="tinggi">Tinggi</option>
                </select>
              </div>
              <input
                type="text"
                value={qDesc}
                onChange={(e) => setQDesc(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
              />
              <button
                type="submit"
                className="w-full py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold"
              >
                Enqueue Laporan (O(1))
              </button>
            </form>

            {/* Real-Time Queue Operation Terminal Log */}
            <div className="rounded-xl bg-slate-950 text-emerald-300 p-3.5 font-mono text-[11px] max-h-48 overflow-y-auto">
              <div className="text-slate-400 font-bold mb-2 flex items-center gap-1.5">
                <Terminal className="w-3.5 h-3.5" /> Terminal Log Operasi Queue Real-Time
              </div>
              {snapshot.queue.logs.map((log) => (
                <div key={log.id} className="mb-1">
                  <span className="text-slate-500">[{new Date(log.timestamp).toLocaleTimeString('id-ID')}]</span>{' '}
                  <span className="text-amber-300 font-bold">{log.operation}</span> {log.detail}{' '}
                  <span className="text-sky-400">({log.executionTimeMs}ms)</span>
                </div>
              ))}
              {snapshot.queue.logs.length === 0 && <div className="text-slate-500">Menunggu operasi Queue...</div>}
            </div>
          </div>
        </div>
      )}

      {/* 3. DOUBLY CIRCULAR LINKED LIST */}
      {activeDS === 'linkedlist' && (
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Doubly Circular Linked List — Siklus Pemantauan Hotspot
              </h3>
              <p className="text-xs text-slate-500">
                Pointer melingkar <code>tail.next = head</code> &amp; <code>head.prev = tail</code> untuk fokus cek
                berkala Pusat Komando (tersinkron dengan cincin radar di Peta Live, terpisah dari 4 Regu TRC paralel).
              </p>
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => handlePatrol('prev')}
                disabled={snapshot.linkedList.size === 0}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> Balik Arah (prev)
              </button>
              <button
                onClick={() => handlePatrol('next')}
                disabled={snapshot.linkedList.size === 0}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold"
              >
                Cek Berikutnya (next) <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {snapshot.linkedList.nodes.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-5 text-center space-y-2">
              <div className="text-xs font-bold text-slate-700">
                Belum ada hotspot aktif dalam Siklus Pemantauan (0 node)
              </div>
              <p className="text-xs text-slate-500 max-w-xl mx-auto leading-relaxed">
                <strong>CircularHotspotLinkedList</strong> hanya menyimpan titik berstatus <code>aktif</code> atau{' '}
                <code>dipadamkan</code>. Saat seluruh titik aman, rantai melingkar otomatis kosong. Picu simulasi sensor pada{' '}
                <strong>menu Peta Taktis</strong> atau verifikasi laporan masuk di <strong>Queue</strong> untuk
                menambahkan node baru.
              </p>
              {snapshot.queue.metrics.currentLength > 0 && (
                <div className="pt-1">
                  <button
                    onClick={() => setActiveDS('queue')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold"
                  >
                    Buka Queue ({snapshot.queue.metrics.currentLength} laporan menunggu) <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              {snapshot.linkedList.nodes.map((node, idx) => (
                <React.Fragment key={node.id}>
                  <button
                    onClick={() => onFocusMapNode(node.nodeId)}
                    className={`text-left rounded-xl border-2 p-3 text-xs min-w-[180px] transition-all ${
                      node.isCurrentPatrol
                        ? 'border-emerald-600 bg-emerald-50 ring-2 ring-emerald-300'
                        : 'border-slate-200 bg-slate-50 hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-mono font-bold text-slate-900">{node.nodeCode}</span>
                      <div className="flex gap-1">
                        {node.isHead && <span className="px-1.5 rounded bg-slate-800 text-white text-[9px]">HEAD</span>}
                        {node.isCurrentPatrol && (
                          <span className="px-1.5 rounded bg-emerald-700 text-white text-[9px] font-bold">FOKUS CEK</span>
                        )}
                      </div>
                    </div>
                    <div className="font-semibold text-slate-800 mt-1">{node.nodeName}</div>
                    <div className="text-[10px] text-slate-600 font-mono mt-0.5">
                      {node.tempC}°C • {node.smokePpm} ppm • Tanah {node.soilMoisturePct}%
                    </div>
                    <div className="text-[10px] text-slate-500 mt-0.5">
                      Dicek: {new Date(node.lastCheckedAt).toLocaleTimeString('id-ID')}
                    </div>
                  </button>
                  {idx < snapshot.linkedList.nodes.length - 1 && (
                    <span className="text-slate-400 font-mono text-xs">⇄</span>
                  )}
                </React.Fragment>
              ))}
              <span className="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-900 text-[11px] font-bold font-mono">
                ↺ kembali ke HEAD ({snapshot.linkedList.nodes[0].nodeCode})
              </span>
            </div>
          )}
        </div>
      )}

      {/* 4. N-ARY REGION TREE */}
      {activeDS === 'tree' && (
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <FolderTree className="w-5 h-5 text-emerald-700" /> N-ary RegionTree (4 Level Wilayah)
              </h3>
              <p className="text-xs text-slate-500">
                Klik simpul daun (titik pantau) untuk langsung melompat ke lokasi pada Peta Live.
              </p>
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => setExpandedIds(new Set(collectAllTreeIds(snapshot.tree.root)))}
                className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-bold"
              >
                Buka Semua
              </button>
              <button
                onClick={() => setExpandedIds(new Set(['REG-JATIM']))}
                className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-bold"
              >
                Tutup Semua
              </button>
            </div>
          </div>

          {snapshot.tree.root && renderTreeNode(snapshot.tree.root)}
        </div>
      )}

      {/* 5. RECURSIVE ALGORITHMS */}
      {activeDS === 'recursive' && (
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <GitBranch className="w-5 h-5 text-emerald-700" /> Fungsi Rekursif (Agregasi, Prioritas, &amp; DFS Backtracking)
              </h3>
              <p className="text-xs text-slate-500">
                Menelusuri objek <code>RegionTreeNode</code> dengan base case daun, <code>callCount</code>, dan{' '}
                <code>maxDepth</code>.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                onClick={() => handleRunAggregate('REG-JATIM')}
                className="px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold"
              >
                Telusuri Agregasi (Animasi Trace)
              </button>
              <button
                onClick={handleRunUrgent}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-bold"
              >
                <AlertTriangle className="w-3.5 h-3.5" /> Lihat Titik Paling Mendesak
              </button>
            </div>
          </div>

          <div className="grid md:grid-cols-2 gap-4">
            {/* Base Case & Recursive Case Snippet */}
            <div className="rounded-xl bg-slate-900 text-slate-200 p-4 font-mono text-[11px] space-y-2">
              <div className="text-emerald-400 font-bold">// Cuplikan Kasus Basis &amp; Kasus Rekursif</div>
              <pre className="overflow-x-auto text-slate-300 leading-relaxed">{`function countActiveHotspots(node) {
  if (!node) return 0;              // Guard base case
  if (node.isLeaf()) {              // Base case: simpul daun
    return sumMonitorNodes(node);
  }
  let total = 0;                    // Recursive case
  for (const child of node.children) {
    total += countActiveHotspots(child);
  }
  return total;
}`}</pre>

              <div className="pt-2 border-t border-slate-800 flex gap-2">
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari blok/titik (mis. Sabana)"
                  className="flex-1 rounded-lg bg-slate-800 border border-slate-700 px-2.5 py-1.5 text-xs text-white"
                />
                <button
                  onClick={handleRunBacktracking}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold"
                >
                  <Search className="w-3.5 h-3.5" /> DFS Backtracking
                </button>
              </div>
            </div>

            {/* Execution Trace Console */}
            <div className="rounded-xl bg-slate-950 text-emerald-300 p-4 font-mono text-[11px] max-h-64 overflow-y-auto">
              <div className="text-amber-300 font-bold mb-2">
                {recSummary || 'Klik salah satu tombol di atas untuk melihat trace eksekusi rekursif.'}
              </div>
              {recTrace.map((line, i) => (
                <div key={i} className="whitespace-pre text-slate-200">
                  {line}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 6. WEIGHTED GRAPH + MIN-HEAP */}
      {activeDS === 'graph' && (
        <div className="bg-white rounded-2xl border border-canvas-line p-5">
          <GraphCanvas snapshot={snapshot} onRefresh={onRefresh} onShowRouteOnMap={onShowRouteOnMap} />
        </div>
      )}

      {/* 7. EMPIRICAL BENCHMARK & CSV/JSON EXPORT */}
      {activeDS === 'benchmark' && <DsBenchmarkPanel />}
    </div>
  );
};
