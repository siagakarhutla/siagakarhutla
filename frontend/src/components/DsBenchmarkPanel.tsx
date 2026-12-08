import React, { useState } from 'react';
import { Gauge, Play, Download, FileJson, RefreshCw } from 'lucide-react';
import { apiRequest } from '../lib/api';

interface BenchmarkTierRow {
  datasetSize: number;
  stackMs: number;
  queueMs: number;
  linkedListMs: number;
  treeMs: number;
  recursiveMs: number;
  graphDijkstraMs: number;
  graphBfsMs: number;
  timestamp: string;
}

interface BenchmarkReport {
  tiers: BenchmarkTierRow[];
  summary: Array<{
    structure: string;
    operation: string;
    bigO: string;
    samplesMs: Record<number, number>;
  }>;
  generatedAt: string;
}

export const DsBenchmarkPanel: React.FC = () => {
  const [report, setReport] = useState<BenchmarkReport | null>(null);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleRunBenchmark = async () => {
    setRunning(true);
    setError(null);
    try {
      const data = await apiRequest<BenchmarkReport>('/admin-ds/benchmark', {
        method: 'POST',
        body: JSON.stringify({ sizes: [50, 200, 1000] }),
      });
      setReport(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menjalankan benchmark struktur data.');
    } finally {
      setRunning(false);
    }
  };

  const triggerDownload = (content: string, filename: string, mimeType: string) => {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportCsv = () => {
    if (!report) return;
    const headers = [
      'dataset_size',
      'stack_ms',
      'queue_ms',
      'linked_list_ms',
      'tree_ms',
      'recursive_ms',
      'graph_dijkstra_ms',
      'graph_bfs_ms',
      'timestamp',
    ];
    const rows = report.tiers.map((r) =>
      [
        r.datasetSize,
        r.stackMs,
        r.queueMs,
        r.linkedListMs,
        r.treeMs,
        r.recursiveMs,
        r.graphDijkstraMs,
        r.graphBfsMs,
        r.timestamp,
      ].join(','),
    );
    triggerDownload([headers.join(','), ...rows].join('\n'), 'siagakarhutla-adt-benchmark.csv', 'text/csv;charset=utf-8;');
  };

  const handleExportJson = () => {
    if (!report) return;
    triggerDownload(JSON.stringify(report, null, 2), 'siagakarhutla-adt-benchmark.json', 'application/json');
  };

  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-pine-950 text-white p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 border border-pine-800">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-emerald-300">
            <Gauge className="w-4 h-4" /> Pengujian Empiris Artikel Ilmiah (JIKI Sinta 2)
          </div>
          <h3 className="text-base font-extrabold">
            Benchmark Beban 6 Struktur Data Murni (<code className="font-mono text-emerald-300">performance.now()</code>)
          </h3>
          <p className="text-xs text-pine-100/80 max-w-2xl">
            Mengukur waktu eksekusi ke-6 kelas ADT pada skala <span className="font-mono font-bold">N = 50, 200, 1000</span>{' '}
            di lingkungan terisolasi tanpa memengaruhi data operasional SQLite.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            onClick={handleRunBenchmark}
            disabled={running}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-ember-600 hover:bg-ember-500 disabled:opacity-50 text-white text-xs font-bold shadow-sm transition-colors"
          >
            {running ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
            {running ? 'Menjalankan Uji Beban...' : 'Jalankan Benchmark (50 / 200 / 1000)'}
          </button>

          {report && (
            <>
              <button
                onClick={handleExportCsv}
                className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-semibold border border-white/15"
              >
                <Download className="w-3.5 h-3.5" /> Ekspor CSV
              </button>
              <button
                onClick={handleExportJson}
                className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-semibold border border-white/15"
              >
                <FileJson className="w-3.5 h-3.5" /> Ekspor JSON
              </button>
            </>
          )}
        </div>
      </div>

      {error && (
        <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-xs text-red-800 font-medium">
          {error}
        </div>
      )}

      {!report ? (
        <div className="rounded-2xl border border-dashed border-canvas-line bg-canvas p-10 text-center space-y-2">
          <Gauge className="w-8 h-8 text-pine-600 mx-auto" />
          <div className="text-sm font-bold text-slate-800">Belum ada hasil pengukuran pada sesi ini</div>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Klik tombol <strong>Jalankan Benchmark</strong> di atas untuk mengukur waktu eksekusi nyata Stack, Queue,
            Doubly Circular Linked List, N-ary Tree, Rekursif, dan RouteGraph (Dijkstra &amp; BFS).
          </p>
        </div>
      ) : (
        <div className="rounded-2xl bg-white border border-canvas-line shadow-sm overflow-hidden">
          <div className="px-5 py-3.5 border-b border-canvas-line flex items-center justify-between flex-wrap gap-2 bg-[#faf9f5]">
            <div>
              <h4 className="text-sm font-bold text-slate-900">Matriks Waktu Eksekusi &amp; Kompleksitas Teoretis</h4>
              <p className="text-[11px] text-slate-500">
                Satuan dalam milidetik (ms) • Dijalankan pada {new Date(report.generatedAt).toLocaleString('id-ID')}
              </p>
            </div>
            <span className="px-2.5 py-1 rounded-full bg-pine-50 text-pine-700 border border-pine-200 text-[11px] font-bold">
              3 Skala Dataset • 7 Operasi Inti
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 text-slate-600 border-b border-canvas-line">
                <tr>
                  <th className="text-left px-4 py-3 font-bold">Struktur Data</th>
                  <th className="text-left px-4 py-3 font-bold">Skenario Operasi</th>
                  <th className="text-left px-4 py-3 font-bold">Kompleksitas (Big-O)</th>
                  {report.tiers.map((tier) => (
                    <th key={tier.datasetSize} className="text-right px-4 py-3 font-bold font-mono">
                      N = {tier.datasetSize}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-canvas-line">
                {report.summary.map((row) => (
                  <tr key={row.structure} className="hover:bg-[#faf9f5]">
                    <td className="px-4 py-3 font-bold text-slate-900">{row.structure}</td>
                    <td className="px-4 py-3 text-slate-600">{row.operation}</td>
                    <td className="px-4 py-3">
                      <code className="px-2 py-0.5 rounded bg-pine-50 text-pine-800 border border-pine-200 font-mono text-[11px] font-semibold">
                        {row.bigO}
                      </code>
                    </td>
                    {report.tiers.map((tier) => (
                      <td
                        key={tier.datasetSize}
                        className="px-4 py-3 text-right font-mono font-bold text-slate-900 tabular-nums"
                      >
                        {(row.samplesMs[tier.datasetSize] ?? 0).toFixed(4)} ms
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
