import React, { useEffect, useMemo, useState } from 'react';
import {
  Thermometer,
  Wind,
  Droplets,
  Sprout,
  Send,
  Calendar as CalendarIcon,
  CheckCircle2,
  Clock,
  LogOut,
  AlertTriangle,
  ShieldCheck,
  Edit3,
  Trash2,
  X,
} from 'lucide-react';
import { Logo } from '../components/Logo';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';
import { useRealtimeSync } from '../lib/useRealtimeSync';
import { HotspotRecord, HotspotSeverity, MonitorNode } from '../types';

interface HistoryLog {
  id: string;
  actionType: string;
  prevStatus: string | null;
  newStatus: string;
  createdAt: string;
  actor: { id: string; name: string; role: string };
  hotspot: { node: { code: string; name: string } };
}

const STATUS_LABEL: Record<string, { text: string; cls: string }> = {
  menunggu: { text: 'Menunggu Verifikasi', cls: 'bg-amber-100 text-amber-800 border-amber-200' },
  aktif: { text: 'Diverifikasi / Aktif', cls: 'bg-red-100 text-red-800 border-red-200' },
  dipadamkan: { text: 'Sedang Dipadamkan', cls: 'bg-orange-100 text-orange-800 border-orange-200' },
  padam: { text: 'Padam / Aman', cls: 'bg-emerald-100 text-emerald-800 border-emerald-200' },
};

export const ReporterDashboard: React.FC = () => {
  const { user, logout } = useAuth();
  const [nodes, setNodes] = useState<MonitorNode[]>([]);
  const [myReports, setMyReports] = useState<HotspotRecord[]>([]);
  const [historyHotspots, setHistoryHotspots] = useState<HotspotRecord[]>([]);
  const [historyLogs, setHistoryLogs] = useState<HistoryLog[]>([]);

  const [selectedNodeId, setSelectedNodeId] = useState('LWG-03');
  const [severity, setSeverity] = useState<HotspotSeverity>('sedang');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [bannerMessage, setBannerMessage] = useState<string | null>(null);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [editingReport, setEditingReport] = useState<{
    id: string;
    nodeLabel: string;
    severity: HotspotSeverity;
    description: string;
  } | null>(null);

  const handleSaveEditReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingReport) return;
    setSubmitting(true);
    try {
      await apiRequest(`/reports/${editingReport.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          severity: editingReport.severity,
          description: editingReport.description,
        }),
      });
      setBannerMessage('Laporan menunggu berhasil diperbarui tanpa mengubah posisi antrean FIFO.');
      setEditingReport(null);
      await loadData();
    } catch (err) {
      setBannerMessage(err instanceof Error ? err.message : 'Gagal menyunting laporan.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancelMyReport = async (id: string) => {
    if (!window.confirm('Batalkan dan hapus laporan yang masih menunggu verifikasi ini?')) return;
    setSubmitting(true);
    try {
      await apiRequest(`/reports/${id}/cancel`, { method: 'DELETE' });
      setBannerMessage('Laporan menunggu berhasil dibatalkan dari antrean verifikasi.');
      await loadData();
    } catch (err) {
      setBannerMessage(err instanceof Error ? err.message : 'Gagal membatalkan laporan.');
    } finally {
      setSubmitting(false);
    }
  };

  const loadData = async () => {
    try {
      const [nodesRes, myRes, histRes] = await Promise.all([
        apiRequest<{ nodes: MonitorNode[] }>('/hotspots/nodes'),
        apiRequest<{ reports: HotspotRecord[] }>('/reports/my'),
        apiRequest<{ hotspots: HotspotRecord[]; logs: HistoryLog[] }>('/reports/history'),
      ]);
      setNodes(nodesRes.nodes);
      setMyReports(myRes.reports);
      setHistoryHotspots(histRes.hotspots);
      setHistoryLogs(histRes.logs);
    } catch (error) {
      console.error('Failed to load reporter dashboard:', error);
    }
  };

  useEffect(() => {
    void loadData();
  }, []);

  const realtimeConnected = useRealtimeSync(loadData);

  const areaGauge = useMemo(() => {
    if (nodes.length === 0) {
      return { maxTemp: 26, maxSmoke: 40, minHum: 65, minSoil: 64, level: 'Aman' };
    }
    const maxTemp = Math.max(...nodes.map((n) => n.tempC));
    const maxSmoke = Math.max(...nodes.map((n) => n.smokePpm));
    const minHum = Math.min(...nodes.map((n) => n.humidityPct));
    const minSoil = Math.min(...nodes.map((n) => n.soilMoisturePct));
    const hasFire = nodes.some((n) => n.tempC >= 50 || n.smokePpm >= 350);
    const hasHighSmoke = nodes.some((n) => n.tempC >= 38 || n.smokePpm >= 180);
    const hasAlert = nodes.some(
      (n) => n.tempC >= 33 || n.smokePpm >= 110 || (n.soilMoisturePct <= 25 && n.tempC >= 30),
    );
    const level = hasFire
      ? 'Awas / Kebakaran'
      : hasHighSmoke
      ? 'Asap Tinggi / Waspada'
      : hasAlert
      ? 'Siaga'
      : 'Aman';
    return {
      maxTemp: Number(maxTemp.toFixed(1)),
      maxSmoke: Math.round(maxSmoke),
      minHum: Math.round(minHum),
      minSoil: Math.round(minSoil),
      level,
    };
  }, [nodes]);

  // Monthly calendar days for current month
  const calendarData = useMemo(() => {
    const now = new Date();
    const year = now.getFullYear();
    const month = now.getMonth();
    const firstDay = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const eventDates = new Map<string, number>();

    for (const h of historyHotspots) {
      const d = new Date(h.createdAt);
      if (d.getFullYear() === year && d.getMonth() === month) {
        const key = d.toISOString().slice(0, 10);
        eventDates.set(key, (eventDates.get(key) ?? 0) + 1);
      }
    }

    const monthName = now.toLocaleDateString('id-ID', { month: 'long', year: 'numeric' });
    return { year, month, firstDay, daysInMonth, eventDates, monthName };
  }, [historyHotspots]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!description.trim()) return;
    setSubmitting(true);
    try {
      await apiRequest('/reports', {
        method: 'POST',
        body: JSON.stringify({ nodeId: selectedNodeId, severity, description }),
      });
      setDescription('');
      setBannerMessage('Laporan berhasil masuk antrean verifikasi FIFO Pusat Komando.');
      await loadData();
    } catch (err) {
      setBannerMessage(err instanceof Error ? err.message : 'Gagal mengirim laporan.');
    } finally {
      setSubmitting(false);
    }
  };

  const latestActiveReport = myReports.find((r) => r.status !== 'padam');

  return (
    <div className="min-h-screen bg-canvas flex flex-col overflow-x-hidden">
      {/* Top Navbar */}
      <header className="bg-white border-b border-canvas-line sticky top-0 z-20">
        <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <Logo size={32} subtitle="Portal Warga" />
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span
              className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-pine-50 border border-pine-200 text-[11px] font-semibold text-pine-800"
              title="Pembaruan data otomatis aktif"
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  realtimeConnected ? 'bg-pine-600 animate-pulse' : 'bg-amber-400'
                }`}
              />
              {realtimeConnected ? 'Live' : 'Menyambungkan'}
            </span>
            <div className="text-right hidden md:block">
              <div className="text-xs font-bold text-slate-900">{user?.name}</div>
              <div className="text-[11px] text-pine-700 font-medium">Warga / Pelapor</div>
            </div>
            <button
              onClick={logout}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-canvas-line hover:bg-canvas text-xs font-bold text-slate-700 shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" /> Keluar
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl w-full mx-auto px-4 sm:px-6 py-5 sm:py-6 space-y-5 sm:space-y-6 flex-1 min-w-0">
        {/* Active Report Status Banner */}
        {(bannerMessage || latestActiveReport) && (
          <div className="rounded-2xl bg-sky-50 border border-sky-200 p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-sky-700 shrink-0 mt-0.5" />
              <div>
                <div className="text-sm font-bold text-sky-950">
                  {bannerMessage || `Laporan Aktif Anda di ${latestActiveReport?.node.code} (${latestActiveReport?.node.name})`}
                </div>
                {latestActiveReport && (
                  <div className="text-xs text-sky-800 mt-1 flex flex-wrap items-center gap-2">
                    <span>Alur Status:</span>
                    {(['menunggu', 'aktif', 'dipadamkan', 'padam'] as const).map((step, idx) => (
                      <span
                        key={step}
                        className={`px-2 py-0.5 rounded-full border text-[11px] font-semibold ${
                          latestActiveReport.status === step
                            ? 'bg-sky-700 text-white border-sky-700'
                            : 'bg-white text-slate-500 border-slate-200'
                        }`}
                      >
                        {idx + 1}. {STATUS_LABEL[step].text}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Area Condition Gauge */}
        <section className="grid sm:grid-cols-2 lg:grid-cols-5 gap-4">
          <div className="rounded-2xl bg-white border border-slate-200 p-4">
            <div className="text-xs font-medium text-slate-500 flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-emerald-600" /> Status Siaga Kawasan
            </div>
            <div className="mt-2 text-lg font-bold text-slate-900">{areaGauge.level}</div>
            <div className="text-xs text-slate-500 mt-0.5">Lereng Arjuno–Welirang</div>
          </div>
          <div className="rounded-2xl bg-white border border-slate-200 p-4">
            <div className="text-xs font-medium text-slate-500 flex items-center gap-1.5">
              <Thermometer className="w-4 h-4 text-red-500" /> Suhu Puncak Sensor
            </div>
            <div className="mt-2 text-2xl font-bold text-slate-900">{areaGauge.maxTemp}°C</div>
            <div className="w-full h-1.5 bg-slate-100 rounded-full mt-2 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-emerald-500 via-amber-500 to-red-600"
                style={{ width: `${Math.min(100, (areaGauge.maxTemp / 75) * 100)}%` }}
              />
            </div>
          </div>
          <div className="rounded-2xl bg-white border border-slate-200 p-4">
            <div className="text-xs font-medium text-slate-500 flex items-center gap-1.5">
              <Wind className="w-4 h-4 text-amber-600" /> Kadar Asap / CO Maks
            </div>
            <div className="mt-2 text-2xl font-bold text-slate-900">{areaGauge.maxSmoke} ppm</div>
            <div className="w-full h-1.5 bg-slate-100 rounded-full mt-2 overflow-hidden">
              <div
                className="h-full bg-amber-500"
                style={{ width: `${Math.min(100, (areaGauge.maxSmoke / 500) * 100)}%` }}
              />
            </div>
          </div>
          <div className="rounded-2xl bg-white border border-slate-200 p-4">
            <div className="text-xs font-medium text-slate-500 flex items-center gap-1.5">
              <Droplets className="w-4 h-4 text-sky-600" /> Kelembapan Udara Min
            </div>
            <div className="mt-2 text-2xl font-bold text-slate-900">{areaGauge.minHum}%</div>
            <div className="w-full h-1.5 bg-slate-100 rounded-full mt-2 overflow-hidden">
              <div className="h-full bg-sky-500" style={{ width: `${areaGauge.minHum}%` }} />
            </div>
          </div>
          <div className="rounded-2xl bg-white border border-slate-200 p-4">
            <div className="text-xs font-medium text-slate-500 flex items-center gap-1.5">
              <Sprout className="w-4 h-4 text-emerald-600" /> Kelembapan Tanah Min
            </div>
            <div className="mt-2 text-2xl font-bold text-slate-900">{areaGauge.minSoil}%</div>
            <div className="w-full h-1.5 bg-slate-100 rounded-full mt-2 overflow-hidden">
              <div className="h-full bg-emerald-500" style={{ width: `${areaGauge.minSoil}%` }} />
            </div>
          </div>
        </section>

        <div className="grid lg:grid-cols-12 gap-5 sm:gap-6 min-w-0">
          {/* Submit Hotspot Report Form */}
          <section className="lg:col-span-5 bg-white rounded-2xl border border-canvas-line p-4 sm:p-5 shadow-sm min-w-0">
            <h2 className="text-base font-bold text-slate-900">Laporkan Titik Api / Asap Baru</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Laporan akan masuk ke antrean verifikasi FIFO (Queue) Pusat Komando.
            </p>

            <form onSubmit={handleSubmit} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Pilih Titik Pantau / Jalur Tahura Raden Soerjo
                </label>
                <select
                  value={selectedNodeId}
                  onChange={(e) => setSelectedNodeId(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-sky-500"
                >
                  {nodes.map((n) => (
                    <option key={n.id} value={n.id}>
                      {n.code} — {n.name} ({n.latitude.toFixed(4)}, {n.longitude.toFixed(4)})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Tingkat Keparahan</label>
                <div className="grid grid-cols-3 gap-2">
                  {(['rendah', 'sedang', 'tinggi'] as HotspotSeverity[]).map((lvl) => (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() => setSeverity(lvl)}
                      className={`py-2 rounded-xl border text-xs font-semibold capitalize transition-colors ${
                        severity === lvl
                          ? lvl === 'tinggi'
                            ? 'bg-red-600 text-white border-red-600'
                            : lvl === 'sedang'
                            ? 'bg-amber-500 text-white border-amber-500'
                            : 'bg-sky-600 text-white border-sky-600'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {lvl}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Deskripsi Kejadian di Lapangan
                </label>
                <textarea
                  rows={3}
                  required
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Contoh: Terlihat kepulan asap tebal dan percikan api di semak kering dekat jalur pendakian..."
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-sky-700 hover:bg-sky-800 disabled:opacity-60 text-white font-semibold py-2.5 text-sm"
              >
                <Send className="w-4 h-4" />
                {submitting ? 'Mengirim Laporan...' : 'Kirim Laporan Hotspot'}
              </button>
            </form>
          </section>

          {/* Monthly Calendar & TRC Handling History */}
          <section className="lg:col-span-7 bg-white rounded-2xl border border-canvas-line p-4 sm:p-5 space-y-5 shadow-sm min-w-0">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <CalendarIcon className="w-4 h-4 text-emerald-700" />
                  Kalender Kejadian &amp; Penanganan ({calendarData.monthName})
                </h2>
                <p className="text-xs text-slate-500">Tanggal bertanda oranye memiliki catatan kejadian/penanganan.</p>
              </div>
              {selectedDate && (
                <button
                  onClick={() => setSelectedDate(null)}
                  className="text-xs font-semibold text-sky-700 hover:underline"
                >
                  Tampilkan Semua
                </button>
              )}
            </div>

            <div className="grid grid-cols-7 gap-1.5 text-center text-xs">
              {['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'].map((d) => (
                <div key={d} className="font-semibold text-slate-400 py-1">
                  {d}
                </div>
              ))}
              {Array.from({ length: calendarData.firstDay }).map((_, idx) => (
                <div key={`empty-${idx}`} />
              ))}
              {Array.from({ length: calendarData.daysInMonth }).map((_, idx) => {
                const dayNum = idx + 1;
                const iso = `${calendarData.year}-${String(calendarData.month + 1).padStart(2, '0')}-${String(
                  dayNum,
                ).padStart(2, '0')}`;
                const count = calendarData.eventDates.get(iso) ?? 0;
                const isSelected = selectedDate === iso;
                return (
                  <button
                    key={iso}
                    type="button"
                    onClick={() => setSelectedDate(isSelected ? null : iso)}
                    className={`h-9 rounded-lg border text-xs font-medium flex flex-col items-center justify-center transition-colors ${
                      isSelected
                        ? 'bg-emerald-700 text-white border-emerald-700'
                        : count > 0
                        ? 'bg-orange-50 text-orange-900 border-orange-300 font-bold'
                        : 'bg-slate-50 text-slate-600 border-slate-100 hover:bg-slate-100'
                    }`}
                  >
                    <span>{dayNum}</span>
                    {count > 0 && <span className="w-1.5 h-1.5 rounded-full bg-orange-500" />}
                  </button>
                );
              })}
            </div>

            <div>
              <h3 className="text-sm font-bold text-slate-800 mb-2 flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-pine-600" /> Riwayat Penanganan Regu TRC
              </h3>
              <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                {historyLogs
                  .filter((log) => !selectedDate || log.createdAt.startsWith(selectedDate))
                  .slice(0, 8)
                  .map((log) => (
                    <div
                      key={log.id}
                      className="rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 flex items-center justify-between gap-2 text-xs"
                    >
                      <div>
                        <span className="font-semibold text-slate-900">{log.actor.name}</span>{' '}
                        <span className="text-slate-600">
                          mengubah status {log.hotspot.node.code} ({log.hotspot.node.name}) menjadi{' '}
                        </span>
                        <span className="font-semibold uppercase text-emerald-700">{log.newStatus}</span>
                      </div>
                      <span className="text-[11px] text-slate-400 shrink-0 flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        {new Date(log.createdAt).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>
                  ))}
              </div>
            </div>
          </section>
        </div>

        {/* Personal Reports Table */}
        <section className="bg-white rounded-2xl border border-canvas-line p-5 shadow-sm">
          <h2 className="text-base font-bold text-slate-900 mb-3">Riwayat Laporan Pribadi</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-canvas-line text-slate-500">
                  <th className="py-2 pr-3">Titik Pantau</th>
                  <th className="py-2 pr-3">Keparahan</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2 pr-3">Regu TRC</th>
                  <th className="py-2 pr-3">Deskripsi</th>
                  <th className="py-2 pr-3">Waktu</th>
                  <th className="py-2 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-canvas-line">
                {myReports.map((rep) => {
                  const st = STATUS_LABEL[rep.status] ?? STATUS_LABEL.menunggu;
                  return (
                    <tr key={rep.id}>
                      <td className="py-2.5 pr-3 font-semibold text-slate-900">
                        {rep.node.code} — {rep.node.name}
                      </td>
                      <td className="py-2.5 pr-3 capitalize">{rep.severity}</td>
                      <td className="py-2.5 pr-3">
                        <span className={`px-2 py-0.5 rounded-full border text-[11px] font-semibold ${st.cls}`}>
                          {st.text}
                        </span>
                      </td>
                      <td className="py-2.5 pr-3 text-slate-600">{rep.assignedResponder?.name ?? 'Belum ditugaskan'}</td>
                      <td className="py-2.5 pr-3 text-slate-600 max-w-xs truncate">{rep.description}</td>
                      <td className="py-2.5 pr-3 text-slate-500 font-mono tabular-nums">
                        {new Date(rep.createdAt).toLocaleString('id-ID', {
                          day: '2-digit',
                          month: 'short',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </td>
                      <td className="py-2.5 text-right">
                        {rep.status === 'menunggu' ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              onClick={() =>
                                setEditingReport({
                                  id: rep.id,
                                  nodeLabel: `${rep.node.code} — ${rep.node.name}`,
                                  severity: rep.severity,
                                  description: rep.description,
                                })
                              }
                              title="Sunting laporan menunggu"
                              className="p-1.5 rounded-lg border border-canvas-line hover:bg-amber-50 text-amber-700"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => handleCancelMyReport(rep.id)}
                              title="Batalkan laporan"
                              className="p-1.5 rounded-lg border border-canvas-line hover:bg-red-50 text-red-700"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <span className="text-[11px] text-slate-400">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
                {myReports.length === 0 && (
                  <tr>
                    <td colSpan={7} className="py-6 text-center text-slate-400">
                      Belum ada laporan yang dikirim.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      </main>

      <footer className="border-t border-canvas-line bg-white/80 px-4 sm:px-6 py-3 text-[11px] text-slate-500 mt-auto">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-1">
          <span>SiagaKarhutla • Portal Warga / Pendaki • Mode Simulasi Akademik</span>
          <span>Data Geospasial: UPT Tahura Raden Soerjo &amp; © OpenStreetMap contributors</span>
        </div>
      </footer>

      {editingReport && (
        <div className="fixed inset-0 z-50 bg-pine-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-canvas-line max-w-md w-full p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-pine-600">Sunting Laporan</span>
                <h3 className="text-sm font-extrabold text-slate-900">{editingReport.nodeLabel}</h3>
              </div>
              <button
                onClick={() => setEditingReport(null)}
                className="p-1 rounded-lg hover:bg-slate-100 text-slate-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveEditReport} className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Tingkat Keparahan</label>
                <select
                  value={editingReport.severity}
                  onChange={(e) =>
                    setEditingReport({ ...editingReport, severity: e.target.value as HotspotSeverity })
                  }
                  className="w-full rounded-xl border border-canvas-line px-3 py-2"
                >
                  <option value="rendah">Rendah (Asap tipis / Siaga)</option>
                  <option value="sedang">Sedang (Asap tebal / Bara)</option>
                  <option value="tinggi">Tinggi (Api terbuka / Kritis)</option>
                </select>
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Deskripsi Lapangan</label>
                <textarea
                  rows={3}
                  required
                  value={editingReport.description}
                  onChange={(e) => setEditingReport({ ...editingReport, description: e.target.value })}
                  className="w-full rounded-xl border border-canvas-line px-3 py-2"
                />
              </div>
              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setEditingReport(null)}
                  className="px-3.5 py-2 rounded-xl border border-canvas-line text-slate-600 font-semibold"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submitting}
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
