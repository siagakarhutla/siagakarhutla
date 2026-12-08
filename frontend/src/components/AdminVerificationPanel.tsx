import React, { useEffect, useMemo, useState } from 'react';
import {
  Flame,
  CloudFog,
  ShieldCheck,
  AlertTriangle,
  CheckCircle2,
  Download,
  Edit3,
  Trash2,
  MapPin,
  Search,
  HardHat,
  Route as RouteIcon,
  X,
} from 'lucide-react';
import {
  FullSystemSnapshot,
  HotspotSeverity,
  HotspotStatus,
  NearestResponderResponse,
  QueuedReportItem,
} from '../types';
import { apiRequest } from '../lib/api';

interface AdminVerificationPanelProps {
  snapshot: FullSystemSnapshot;
  onRefresh: () => Promise<void>;
  onJumpToMap: (nodeId: string) => void;
}

interface EditHotspotDraft {
  id: string;
  nodeCode: string;
  nodeName: string;
  severity: HotspotSeverity;
  status: HotspotStatus;
  assignedResponderId: string;
  description: string;
}

export const AdminVerificationPanel: React.FC<AdminVerificationPanelProps> = ({
  snapshot,
  onRefresh,
  onJumpToMap,
}) => {
  const [selectedQueueId, setSelectedQueueId] = useState<string | null>(
    snapshot.queue.items[0]?.id ?? null,
  );
  const [selectedResponders, setSelectedResponders] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [incidentSearch, setIncidentSearch] = useState('');
  const [editDraft, setEditDraft] = useState<EditHotspotDraft | null>(null);
  const [dijkstraRec, setDijkstraRec] = useState<NearestResponderResponse | null>(null);
  const [dijkstraLoading, setDijkstraLoading] = useState(false);

  const selectedReport: QueuedReportItem | null = useMemo(() => {
    if (snapshot.queue.items.length === 0) return null;
    return (
      snapshot.queue.items.find((item) => item.id === selectedQueueId) ??
      snapshot.queue.items[0] ??
      null
    );
  }, [snapshot.queue.items, selectedQueueId]);

  // Auto-compute nearest Regu TRC via Dijkstra whenever the selected waiting report changes
  useEffect(() => {
    if (!selectedReport) {
      setDijkstraRec(null);
      return;
    }
    let cancelled = false;
    setDijkstraLoading(true);
    apiRequest<NearestResponderResponse>(
      `/routes/nearest-responder?targetNodeId=${encodeURIComponent(selectedReport.nodeId)}`,
    )
      .then((res) => {
        if (cancelled) return;
        setDijkstraRec(res);
        if (res.found && res.selectedResponder) {
          setSelectedResponders((prev) => ({
            ...prev,
            [selectedReport.id]: prev[selectedReport.id] ?? res.selectedResponder!.id,
          }));
        }
      })
      .catch(() => {
        if (!cancelled) setDijkstraRec(null);
      })
      .finally(() => {
        if (!cancelled) setDijkstraLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [selectedReport?.id, selectedReport?.nodeId, snapshot.graph.blockedEdgeCount]);

  const counts = useMemo(() => {
    const nodes = snapshot.nodes;
    return {
      kebakaran: nodes.filter((n) => n.visualStatus === 'kebakaran').length,
      asap: nodes.filter((n) => n.visualStatus === 'asap_tinggi').length,
      ditangani: nodes.filter((n) => n.visualStatus === 'ditangani').length,
      aman: nodes.filter((n) => n.visualStatus === 'aman').length,
      total: nodes.length,
    };
  }, [snapshot.nodes]);

  const filteredActiveIncidents = useMemo(() => {
    const q = incidentSearch.trim().toLowerCase();
    return snapshot.linkedList.nodes.filter((item) => {
      if (!q) return true;
      return (
        item.nodeCode.toLowerCase().includes(q) ||
        item.nodeName.toLowerCase().includes(q) ||
        (item.assignedResponderName ?? '').toLowerCase().includes(q)
      );
    });
  }, [snapshot.linkedList.nodes, incidentSearch]);

  const handleDequeueFront = async () => {
    const front = snapshot.queue.front;
    if (!front) return;
    setBusy(true);
    try {
      // Compute nearest Regu TRC via Dijkstra for the FRONT report unless Admin explicitly picked one
      let responderId = selectedResponders[front.id] || null;
      let autoNote = '';
      if (!responderId) {
        try {
          const rec = await apiRequest<NearestResponderResponse>(
            `/routes/nearest-responder?targetNodeId=${encodeURIComponent(front.nodeId)}`,
          );
          if (rec.found && rec.selectedResponder && rec.route) {
            responderId = rec.selectedResponder.id;
            autoNote = ` → ${rec.selectedResponder.name} (${rec.route.totalDistanceKm} km via Dijkstra)`;
          }
        } catch {
          // fallback below
        }
      }
      if (!responderId) {
        responderId = snapshot.responders[0]?.id ?? null;
      }

      const res = await apiRequest<{ metrics: { stepCount: number; executionTimeMs: number } }>(
        '/reports/dequeue',
        {
          method: 'POST',
          body: JSON.stringify({ assignedResponderId: responderId }),
        },
      );
      setFeedback(
        `Antrean terdepan ${front.nodeCode} berhasil diverifikasi${autoNote} (${res.metrics.executionTimeMs} ms).`,
      );
      await onRefresh();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Gagal memproses antrean terdepan.');
    } finally {
      setBusy(false);
    }
  };

  const handleVerifySpecific = async (reportId: string) => {
    setBusy(true);
    try {
      const responderId = selectedResponders[reportId] || snapshot.responders[0]?.id || null;
      await apiRequest(`/reports/${reportId}/verify`, {
        method: 'POST',
        body: JSON.stringify({ assignedResponderId: responderId }),
      });
      setFeedback('Laporan diverifikasi dan diteruskan ke Regu TRC.');
      await onRefresh();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Gagal memverifikasi laporan.');
    } finally {
      setBusy(false);
    }
  };

  const handleCancelWaiting = async (reportId: string) => {
    setBusy(true);
    try {
      await apiRequest(`/reports/${reportId}/cancel`, { method: 'DELETE' });
      setFeedback('Laporan menunggu dibatalkan dan dihapus dari antrean FIFO.');
      await onRefresh();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Gagal membatalkan laporan.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveEditIncident = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editDraft) return;
    setBusy(true);
    try {
      await apiRequest(`/hotspots/${editDraft.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: editDraft.status,
          severity: editDraft.severity,
          assignedResponderId: editDraft.assignedResponderId || null,
          description: editDraft.description,
        }),
      });
      setFeedback(`Insiden ${editDraft.nodeCode} berhasil diperbarui (tersimpan di SQLite & Stack Undo).`);
      setEditDraft(null);
      await onRefresh();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Gagal memperbarui data insiden.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteIncident = async (id: string, nodeCode: string) => {
    if (!window.confirm(`Hapus permanen catatan insiden pada titik ${nodeCode}?`)) return;
    setBusy(true);
    try {
      await apiRequest(`/hotspots/${id}`, { method: 'DELETE' });
      setFeedback(`Catatan insiden ${nodeCode} dihapus dari database & Circular Linked List.`);
      await onRefresh();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Gagal menghapus insiden.');
    } finally {
      setBusy(false);
    }
  };

  const handleExportCsv = () => {
    const headers = [
      'kode_titik',
      'nama_titik',
      'wilayah',
      'status_visual',
      'suhu_c',
      'asap_ppm',
      'kelembapan_udara_pct',
      'kelembapan_tanah_pct',
      'hotspot_aktif',
    ];
    const escape = (val: string | number) => `"${String(val).replace(/"/g, '""')}"`;
    const rows = snapshot.nodes.map((n) =>
      [
        escape(n.code),
        escape(n.name),
        escape(n.regionId),
        escape(n.visualStatus),
        n.tempC,
        n.smokePpm,
        n.humidityPct,
        n.soilMoisturePct,
        n.activeHotspotId ? 1 : 0,
      ].join(','),
    );
    const csv = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `rekap-tahura-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    setFeedback('Rekap telemetri 30 titik pantau Tahura Raden Soerjo berhasil diunduh (CSV).');
  };

  return (
    <div className="space-y-5">
      {/* Header & Export CTA */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-extrabold text-slate-900">Verifikasi Laporan &amp; Ringkasan Kawasan</h2>
          <p className="text-xs text-slate-500 mt-0.5">Kelola antrean laporan masuk dan penugasan Regu TRC.</p>
        </div>
        <button
          onClick={handleExportCsv}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white hover:bg-pine-50 text-pine-800 border border-canvas-line text-xs font-bold shadow-sm transition-colors self-start sm:self-auto"
        >
          <Download className="w-3.5 h-3.5 text-pine-600" />
          Unduh Rekap (CSV)
        </button>
      </div>

      {feedback && (
        <div className="rounded-xl bg-pine-50 border border-pine-200 px-4 py-2.5 text-xs font-semibold text-pine-900 flex items-center justify-between gap-2">
          <span>{feedback}</span>
          <button onClick={() => setFeedback(null)} className="text-pine-700 hover:text-pine-950">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="rounded-2xl bg-white border border-canvas-line p-4 shadow-sm">
          <div className="flex items-center justify-between text-red-600">
            <span className="text-[11px] font-bold uppercase tracking-wide">Kebakaran</span>
            <Flame className="w-4 h-4" />
          </div>
          <div className="text-3xl font-extrabold text-slate-900 mt-1.5 font-mono tabular-nums">
            {counts.kebakaran}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">Titik api kritis</div>
        </div>

        <div className="rounded-2xl bg-white border border-canvas-line p-4 shadow-sm">
          <div className="flex items-center justify-between text-amber-600">
            <span className="text-[11px] font-bold uppercase tracking-wide">Asap Tinggi</span>
            <CloudFog className="w-4 h-4" />
          </div>
          <div className="text-3xl font-extrabold text-slate-900 mt-1.5 font-mono tabular-nums">
            {counts.asap}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">Anomali gas CO</div>
        </div>

        <div className="rounded-2xl bg-white border border-canvas-line p-4 shadow-sm">
          <div className="flex items-center justify-between text-ember-600">
            <span className="text-[11px] font-bold uppercase tracking-wide">Ditangani TRC</span>
            <HardHat className="w-4 h-4" />
          </div>
          <div className="text-3xl font-extrabold text-slate-900 mt-1.5 font-mono tabular-nums">
            {counts.ditangani}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">Regu aktif di lokasi</div>
        </div>

        <div className="rounded-2xl bg-white border border-canvas-line p-4 shadow-sm">
          <div className="flex items-center justify-between text-pine-600">
            <span className="text-[11px] font-bold uppercase tracking-wide">Titik Aman</span>
            <ShieldCheck className="w-4 h-4" />
          </div>
          <div className="text-3xl font-extrabold text-slate-900 mt-1.5 font-mono tabular-nums">
            {counts.aman}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">Kondisi normal</div>
        </div>

        <div className="rounded-2xl bg-pine-950 text-white p-4 col-span-2 lg:col-span-1 shadow-sm border border-pine-800">
          <div className="text-[11px] font-bold uppercase tracking-wide text-emerald-300">Kesehatan Kawasan</div>
          <div className="text-3xl font-extrabold mt-1.5 font-mono tabular-nums">{snapshot.areaHealthPct}%</div>
          <div className="text-[11px] text-pine-100/75 mt-0.5">{counts.total} simpul Tahura</div>
        </div>
      </div>

      {/* Split-Pane FIFO Queue & Assignment Panel (Inspired by GlowGrid) */}
      <div className="grid lg:grid-cols-12 gap-4">
        <div className="lg:col-span-5 rounded-2xl bg-white border border-canvas-line shadow-sm overflow-hidden flex flex-col">
          <div className="px-5 py-4 border-b border-canvas-line flex items-center justify-between gap-2 bg-[#faf9f5]">
            <h3 className="text-sm font-extrabold text-slate-900">Antrean Laporan Masuk</h3>
            <span className="px-2.5 py-1 rounded-full bg-amber-100 text-amber-900 text-[11px] font-extrabold font-mono">
              {snapshot.queue.metrics.currentLength} antre
            </span>
          </div>

          <div className="p-3 space-y-2 max-h-[380px] overflow-y-auto flex-1">
            {snapshot.queue.items.length === 0 ? (
              <div className="py-10 px-4 text-center space-y-1.5">
                <CheckCircle2 className="w-7 h-7 text-pine-600 mx-auto" />
                <div className="text-xs font-bold text-slate-700">Antrean verifikasi kosong</div>
                <p className="text-[11px] text-slate-500">
                  Seluruh laporan warga dan anomali sensor telah diverifikasi.
                </p>
              </div>
            ) : (
              snapshot.queue.items.map((item, idx) => {
                const isSelected = selectedReport?.id === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => setSelectedQueueId(item.id)}
                    className={`w-full text-left p-3 rounded-xl border transition-all ${
                      isSelected
                        ? 'border-pine-600 bg-pine-50/70 shadow-sm'
                        : 'border-canvas-line bg-white hover:bg-[#faf9f5]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        {idx === 0 ? (
                          <span className="px-1.5 py-0.5 rounded bg-ember-600 text-white text-[10px] font-extrabold shrink-0">
                            FRONT
                          </span>
                        ) : (
                          <span className="text-[11px] font-mono text-slate-400 font-bold shrink-0">#{idx + 1}</span>
                        )}
                        <span className="font-mono font-bold text-xs text-slate-900 truncate">{item.nodeCode}</span>
                        <span className="text-xs text-slate-600 truncate">{item.nodeName}</span>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase shrink-0 ${
                          item.severity === 'tinggi'
                            ? 'bg-red-100 text-red-700'
                            : item.severity === 'sedang'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {item.severity}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-600 line-clamp-1 mt-1">{item.description}</p>
                    <div className="text-[10px] text-slate-400 mt-1 flex items-center justify-between">
                      <span>Pelapor: {item.reporterName}</span>
                      <span className="font-mono tabular-nums">
                        {item.tempC}°C • {item.smokePpm} ppm
                      </span>
                    </div>
                  </button>
                );
              })
            )}
          </div>

          <div className="p-3 border-t border-canvas-line bg-[#faf9f5]">
            <button
              onClick={handleDequeueFront}
              disabled={busy || snapshot.queue.items.length === 0}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-pine-700 hover:bg-pine-800 disabled:opacity-40 text-white text-xs font-bold transition-colors"
            >
              <CheckCircle2 className="w-4 h-4" />
              Dequeue &amp; Tugaskan Antrean Terdepan (FRONT)
            </button>
          </div>
        </div>

        {/* Right Pane: Selected Report Inspector & Assignment */}
        <div className="lg:col-span-7 rounded-2xl bg-white border border-canvas-line shadow-sm p-5 flex flex-col justify-between">
          {!selectedReport ? (
            <div className="my-auto py-12 text-center space-y-2">
              <AlertTriangle className="w-8 h-8 text-slate-300 mx-auto" />
              <div className="text-sm font-bold text-slate-700">Tidak ada laporan menunggu yang dipilih</div>
              <p className="text-xs text-slate-500 max-w-sm mx-auto">
                Laporan baru dari peran Warga/Pelapor atau uji Enqueue di Lab Struktur Data akan otomatis muncul di
                panel antrean sebelah kiri.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-start justify-between gap-3 border-b border-canvas-line pb-3">
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-ember-600">
                    Detail Laporan &amp; Penugasan Regu TRC
                  </span>
                  <h3 className="text-base font-extrabold text-slate-900 mt-0.5">
                    {selectedReport.nodeCode} — {selectedReport.nodeName}
                  </h3>
                  <p className="text-xs text-slate-500">
                    Dilaporkan oleh <strong className="text-slate-700">{selectedReport.reporterName}</strong> pada{' '}
                    {new Date(selectedReport.createdAt).toLocaleString('id-ID')}
                  </p>
                </div>
                <button
                  onClick={() => onJumpToMap(selectedReport.nodeId)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-pine-50 hover:bg-pine-100 text-pine-800 border border-pine-200 text-xs font-bold shrink-0"
                >
                  <MapPin className="w-3.5 h-3.5" /> Lihat di Peta
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                <div className="rounded-xl bg-canvas border border-canvas-line p-3">
                  <div className="text-[10px] font-bold uppercase text-slate-500">Suhu</div>
                  <div className="text-base font-extrabold font-mono text-red-700 tabular-nums mt-0.5">
                    {selectedReport.tempC}°C
                  </div>
                </div>
                <div className="rounded-xl bg-canvas border border-canvas-line p-3">
                  <div className="text-[10px] font-bold uppercase text-slate-500">Asap CO</div>
                  <div className="text-base font-extrabold font-mono text-amber-700 tabular-nums mt-0.5">
                    {selectedReport.smokePpm} ppm
                  </div>
                </div>
                <div className="rounded-xl bg-canvas border border-canvas-line p-3">
                  <div className="text-[10px] font-bold uppercase text-slate-500">Kelembapan</div>
                  <div className="text-base font-extrabold font-mono text-slate-800 tabular-nums mt-0.5">
                    {selectedReport.humidityPct}%
                  </div>
                </div>
                <div className="rounded-xl bg-canvas border border-canvas-line p-3">
                  <div className="text-[10px] font-bold uppercase text-slate-500">Tanah</div>
                  <div className="text-base font-extrabold font-mono text-pine-700 tabular-nums mt-0.5">
                    {selectedReport.soilMoisturePct}%
                  </div>
                </div>
              </div>

              <div className="rounded-xl bg-[#faf9f5] border border-canvas-line p-3.5 text-xs text-slate-700 leading-relaxed">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                  Keterangan Lapangan
                </div>
                {selectedReport.description}
              </div>

              <div className="space-y-2.5 pt-1">
                {/* Automatic Dijkstra Nearest-Post Recommendation Banner */}
                <div className="rounded-xl bg-pine-50 border border-pine-200 px-3.5 py-2.5 text-xs flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-pine-900">
                    <RouteIcon className="w-4 h-4 text-pine-700 shrink-0" />
                    {dijkstraLoading ? (
                      <span>Menghitung posko Regu TRC terdekat (Dijkstra)...</span>
                    ) : dijkstraRec?.found && dijkstraRec.selectedResponder && dijkstraRec.route ? (
                      <span>
                        Rekomendasi Terdekat (Dijkstra):{' '}
                        <strong>{dijkstraRec.selectedResponder.name}</strong>{' '}
                        <span className="font-mono text-pine-700 font-bold">
                          ({dijkstraRec.route.totalDistanceKm} km • {dijkstraRec.route.hopCount} ruas)
                        </span>
                      </span>
                    ) : (
                      <span className="text-red-700 font-semibold">
                        Seluruh jalur menuju lokasi ini sedang terblokir; pilih regu secara manual atau buka blokade.
                      </span>
                    )}
                  </div>
                  {dijkstraRec?.found && dijkstraRec.selectedResponder && (
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedResponders((prev) => ({
                          ...prev,
                          [selectedReport.id]: dijkstraRec.selectedResponder!.id,
                        }))
                      }
                      className="text-[11px] font-bold text-pine-700 hover:underline shrink-0"
                    >
                      Gunakan Rekomendasi
                    </button>
                  )}
                </div>

                <label className="block text-xs font-bold text-slate-700">Pilih Regu TRC untuk Ditugaskan</label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <select
                    value={
                      selectedResponders[selectedReport.id] ??
                      dijkstraRec?.selectedResponder?.id ??
                      snapshot.responders[0]?.id ??
                      ''
                    }
                    onChange={(e) =>
                      setSelectedResponders((prev) => ({ ...prev, [selectedReport.id]: e.target.value }))
                    }
                    className="flex-1 rounded-xl border border-canvas-line bg-white px-3 py-2 text-xs font-medium text-slate-800"
                  >
                    {snapshot.responders.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name}
                      </option>
                    ))}
                  </select>
                  <button
                    onClick={() => handleVerifySpecific(selectedReport.id)}
                    disabled={busy}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-ember-600 hover:bg-ember-700 disabled:opacity-40 text-white text-xs font-bold"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" /> Verifikasi &amp; Kirim TRC
                  </button>
                  <button
                    onClick={() => handleCancelWaiting(selectedReport.id)}
                    disabled={busy}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 text-xs font-bold"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Tolak
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Active Incidents CRUD Table (Synced with Circular Linked List & SQLite) */}
      <div className="rounded-2xl bg-white border border-canvas-line shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-canvas-line flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#faf9f5]">
          <div>
            <h3 className="text-sm font-extrabold text-slate-900">
              Daftar Insiden Aktif &amp; Sedang Dipadamkan ({snapshot.linkedList.size})
            </h3>
          </div>
          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={incidentSearch}
              onChange={(e) => setIncidentSearch(e.target.value)}
              placeholder="Cari kode titik atau regu..."
              className="w-full pl-8 pr-3 py-1.5 rounded-xl border border-canvas-line bg-white text-xs"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 text-slate-600 border-b border-canvas-line">
              <tr>
                <th className="text-left px-4 py-2.5 font-bold">Titik Pantau</th>
                <th className="text-left px-4 py-2.5 font-bold">Status</th>
                <th className="text-left px-4 py-2.5 font-bold">Keparahan</th>
                <th className="text-left px-4 py-2.5 font-bold">Telemetri</th>
                <th className="text-left px-4 py-2.5 font-bold">Regu TRC</th>
                <th className="text-right px-4 py-2.5 font-bold">Aksi CRUD</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-canvas-line">
              {filteredActiveIncidents.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                    Tidak ada insiden aktif yang cocok.
                  </td>
                </tr>
              ) : (
                filteredActiveIncidents.map((item) => (
                  <tr key={item.id} className="hover:bg-[#faf9f5]">
                    <td className="px-4 py-3">
                      <div className="font-mono font-bold text-slate-900">{item.nodeCode}</div>
                      <div className="text-[11px] text-slate-500">{item.nodeName}</div>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                          item.status === 'dipadamkan'
                            ? 'bg-orange-100 text-orange-800'
                            : 'bg-red-100 text-red-700'
                        }`}
                      >
                        {item.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 capitalize font-semibold text-slate-700">{item.severity}</td>
                    <td className="px-4 py-3 font-mono tabular-nums text-slate-700">
                      {item.tempC}°C • {item.smokePpm} ppm
                    </td>
                    <td className="px-4 py-3 text-slate-700">{item.assignedResponderName ?? 'Belum ditugaskan'}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          onClick={() => onJumpToMap(item.nodeId)}
                          title="Fokus ke Peta"
                          className="p-1.5 rounded-lg border border-canvas-line hover:bg-pine-50 text-pine-700"
                        >
                          <MapPin className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() =>
                            setEditDraft({
                              id: item.id,
                              nodeCode: item.nodeCode,
                              nodeName: item.nodeName,
                              severity: item.severity,
                              status: item.status,
                              assignedResponderId: item.assignedResponderId ?? '',
                              description: `Pembaruan operasional posko untuk ${item.nodeCode} (${item.nodeName})`,
                            })
                          }
                          title="Sunting Insiden"
                          className="p-1.5 rounded-lg border border-canvas-line hover:bg-amber-50 text-amber-700"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => handleDeleteIncident(item.id, item.nodeCode)}
                          title="Hapus Insiden"
                          className="p-1.5 rounded-lg border border-canvas-line hover:bg-red-50 text-red-700"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Edit Incident Modal */}
      {editDraft && (
        <div className="fixed inset-0 z-50 bg-pine-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-canvas-line max-w-md w-full p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-pine-600">Sunting Insiden</span>
                <h4 className="text-sm font-extrabold text-slate-900">
                  {editDraft.nodeCode} — {editDraft.nodeName}
                </h4>
              </div>
              <button onClick={() => setEditDraft(null)} className="p-1 rounded-lg hover:bg-slate-100 text-slate-500">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEditIncident} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Status Penanganan</label>
                  <select
                    value={editDraft.status}
                    onChange={(e) => setEditDraft({ ...editDraft, status: e.target.value as HotspotStatus })}
                    className="w-full rounded-xl border border-canvas-line px-3 py-2"
                  >
                    <option value="aktif">Aktif</option>
                    <option value="dipadamkan">Sedang Dipadamkan</option>
                    <option value="padam">Padam / Selesai</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Tingkat Keparahan</label>
                  <select
                    value={editDraft.severity}
                    onChange={(e) => setEditDraft({ ...editDraft, severity: e.target.value as HotspotSeverity })}
                    className="w-full rounded-xl border border-canvas-line px-3 py-2"
                  >
                    <option value="rendah">Rendah</option>
                    <option value="sedang">Sedang</option>
                    <option value="tinggi">Tinggi</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Regu TRC Bertugas</label>
                <select
                  value={editDraft.assignedResponderId}
                  onChange={(e) => setEditDraft({ ...editDraft, assignedResponderId: e.target.value })}
                  className="w-full rounded-xl border border-canvas-line px-3 py-2"
                >
                  <option value="">— Belum Ditugaskan —</option>
                  {snapshot.responders.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Catatan Pembaruan</label>
                <textarea
                  rows={2}
                  value={editDraft.description}
                  onChange={(e) => setEditDraft({ ...editDraft, description: e.target.value })}
                  className="w-full rounded-xl border border-canvas-line px-3 py-2"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditDraft(null)}
                  className="px-3.5 py-2 rounded-xl border border-canvas-line text-slate-600 font-semibold hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-4 py-2 rounded-xl bg-pine-700 hover:bg-pine-800 text-white font-bold"
                >
                  Simpan Perubahan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
