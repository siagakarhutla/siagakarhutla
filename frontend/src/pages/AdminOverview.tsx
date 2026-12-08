import React, { useEffect, useState } from 'react';
import {
  Map as MapIcon,
  Flame,
  Wind,
  AlertTriangle,
  ShieldCheck,
  Radio,
  LogOut,
  Play,
} from 'lucide-react';
import { Logo } from '../components/Logo';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';
import { FullSystemSnapshot } from '../types';

interface AdminOverviewProps {
  onOpenCommandCenter: () => void;
}

export const AdminOverview: React.FC<AdminOverviewProps> = ({ onOpenCommandCenter }) => {
  const { user, logout } = useAuth();
  const [snapshot, setSnapshot] = useState<FullSystemSnapshot | null>(null);
  const [selectedResponder, setSelectedResponder] = useState<Record<string, string>>({});
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const loadSnapshot = async () => {
    try {
      const data = await apiRequest<FullSystemSnapshot>('/admin-ds/snapshot');
      setSnapshot(data);
    } catch (err) {
      console.error('Failed to load admin overview:', err);
    }
  };

  useEffect(() => {
    void loadSnapshot();
  }, []);

  const handleDequeueAssign = async () => {
    const front = snapshot?.queue.front;
    if (!front) return;
    const responderId = selectedResponder[front.id] || snapshot?.responders[0]?.id || null;
    try {
      await apiRequest('/reports/dequeue', {
        method: 'POST',
        body: JSON.stringify({ assignedResponderId: responderId }),
      });
      setStatusMessage(`Laporan terdepan (${front.nodeCode}) berhasil di-Dequeue & ditugaskan.`);
      await loadSnapshot();
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : 'Gagal memproses Dequeue.');
    }
  };

  const handleVerifyRow = async (reportId: string) => {
    const responderId = selectedResponder[reportId] || snapshot?.responders[0]?.id || null;
    try {
      await apiRequest(`/reports/${reportId}/verify`, {
        method: 'POST',
        body: JSON.stringify({ assignedResponderId: responderId }),
      });
      setStatusMessage('Laporan berhasil diverifikasi dan regu TRC ditugaskan.');
      await loadSnapshot();
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : 'Gagal verifikasi laporan.');
    }
  };

  const nodes = snapshot?.nodes ?? [];
  const kpi = {
    kebakaran: nodes.filter((n) => n.visualStatus === 'kebakaran').length,
    asap: nodes.filter((n) => n.visualStatus === 'asap_tinggi').length,
    siaga: nodes.filter((n) => n.visualStatus === 'siaga' || n.visualStatus === 'ditangani').length,
    aman: nodes.filter((n) => n.visualStatus === 'aman').length,
    total: nodes.length,
  };

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="bg-slate-900 text-white border-b border-slate-800 sticky top-0 z-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <Logo size={34} variant="dark" subtitle="Ringkasan Operasional Pusat Komando" />
          <div className="flex items-center gap-3">
            <button
              onClick={onOpenCommandCenter}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow-sm transition-colors"
            >
              <MapIcon className="w-4 h-4" /> Buka Peta Live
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
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
        {statusMessage && (
          <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-xs font-semibold text-emerald-900">
            {statusMessage}
          </div>
        )}

        {/* KPI Cards */}
        <section className="grid grid-cols-2 lg:grid-cols-5 gap-4">
          <div className="rounded-2xl bg-white border border-red-200 p-4">
            <div className="text-xs font-semibold text-red-600 flex items-center gap-1.5">
              <Flame className="w-4 h-4" /> Kebakaran
            </div>
            <div className="mt-1.5 text-3xl font-extrabold text-red-700">{kpi.kebakaran}</div>
          </div>
          <div className="rounded-2xl bg-white border border-amber-200 p-4">
            <div className="text-xs font-semibold text-amber-600 flex items-center gap-1.5">
              <Wind className="w-4 h-4" /> Asap Tinggi
            </div>
            <div className="mt-1.5 text-3xl font-extrabold text-amber-700">{kpi.asap}</div>
          </div>
          <div className="rounded-2xl bg-white border border-orange-200 p-4">
            <div className="text-xs font-semibold text-orange-600 flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4" /> Siaga / Ditangani
            </div>
            <div className="mt-1.5 text-3xl font-extrabold text-orange-700">{kpi.siaga}</div>
          </div>
          <div className="rounded-2xl bg-white border border-emerald-200 p-4">
            <div className="text-xs font-semibold text-emerald-700 flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4" /> Aman
            </div>
            <div className="mt-1.5 text-3xl font-extrabold text-emerald-700">{kpi.aman}</div>
          </div>
          <div className="rounded-2xl bg-slate-900 text-white p-4 col-span-2 lg:col-span-1">
            <div className="text-xs font-semibold text-emerald-300 flex items-center gap-1.5">
              <Radio className="w-4 h-4" /> Total Titik Pantau
            </div>
            <div className="mt-1.5 text-3xl font-extrabold">{kpi.total}</div>
          </div>
        </section>

        {/* Incoming Report Queue Table (FIFO) */}
        <section className="bg-white rounded-2xl border border-slate-200 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Antrean Laporan Masuk — Queue FIFO ({snapshot?.queue.items.length ?? 0} antre)
              </h2>
              <p className="text-xs text-slate-500">
                Laporan paling depan (FRONT) diproses pertama via operasi O(1) Dequeue.
              </p>
            </div>
            <button
              onClick={handleDequeueAssign}
              disabled={!snapshot?.queue.front}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-40 text-white text-xs font-bold"
            >
              <Play className="w-3.5 h-3.5" /> Dequeue Terdepan &amp; Tugaskan TRC
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 pr-3">Posisi</th>
                  <th className="py-2 pr-3">Titik Pantau</th>
                  <th className="py-2 pr-3">Pelapor</th>
                  <th className="py-2 pr-3">Keparahan</th>
                  <th className="py-2 pr-3">Pilih Regu TRC</th>
                  <th className="py-2">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(snapshot?.queue.items ?? []).map((item, idx) => (
                  <tr key={item.id} className={idx === 0 ? 'bg-amber-50/60' : ''}>
                    <td className="py-2.5 pr-3 font-bold">
                      {idx === 0 ? (
                        <span className="px-2 py-0.5 rounded bg-amber-500 text-white text-[10px]">FRONT</span>
                      ) : (
                        `#${idx + 1}`
                      )}
                    </td>
                    <td className="py-2.5 pr-3 font-semibold text-slate-900">
                      {item.nodeCode} — {item.nodeName}
                    </td>
                    <td className="py-2.5 pr-3 text-slate-600">{item.reporterName}</td>
                    <td className="py-2.5 pr-3 capitalize font-semibold">{item.severity}</td>
                    <td className="py-2.5 pr-3">
                      <select
                        value={selectedResponder[item.id] ?? snapshot?.responders[0]?.id ?? ''}
                        onChange={(e) =>
                          setSelectedResponder((prev) => ({ ...prev, [item.id]: e.target.value }))
                        }
                        className="rounded-lg border border-slate-300 px-2 py-1 text-xs bg-white"
                      >
                        {(snapshot?.responders ?? []).map((r) => (
                          <option key={r.id} value={r.id}>
                            {r.name}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="py-2.5">
                      <button
                        onClick={() => handleVerifyRow(item.id)}
                        className="px-3 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-semibold"
                      >
                        Verifikasi &amp; Kirim
                      </button>
                    </td>
                  </tr>
                ))}
                {(snapshot?.queue.items.length ?? 0) === 0 && (
                  <tr>
                    <td colSpan={6} className="py-6 text-center text-slate-400">
                      Antrean laporan kosong. Semua laporan masuk telah diverifikasi.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* All 30 Sensor Nodes Table */}
        <section className="bg-white rounded-2xl border border-slate-200 p-5">
          <h2 className="text-base font-bold text-slate-900 mb-3">
            Daftar Seluruh Titik Sensor Tahura Raden Soerjo ({nodes.length} Node)
          </h2>
          <div className="overflow-x-auto max-h-96 overflow-y-auto">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 bg-white border-b border-slate-200 text-slate-500">
                <tr>
                  <th className="py-2 pr-3">Kode</th>
                  <th className="py-2 pr-3">Nama Titik</th>
                  <th className="py-2 pr-3">Tipe</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2 pr-3">Suhu</th>
                  <th className="py-2 pr-3">Asap/CO</th>
                  <th className="py-2 pr-3">Kel. Udara</th>
                  <th className="py-2 pr-3">Kel. Tanah</th>
                  <th className="py-2">Koordinat WGS84</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {nodes.map((n) => (
                  <tr key={n.id}>
                    <td className="py-2 pr-3 font-mono font-bold text-slate-900">{n.code}</td>
                    <td className="py-2 pr-3 font-medium text-slate-800">{n.name}</td>
                    <td className="py-2 pr-3 capitalize text-slate-500">{n.type.replace('_', ' ')}</td>
                    <td className="py-2 pr-3">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-semibold capitalize ${
                          n.visualStatus === 'kebakaran'
                            ? 'bg-red-100 text-red-700'
                            : n.visualStatus === 'asap_tinggi'
                            ? 'bg-amber-100 text-amber-800'
                            : n.visualStatus === 'ditangani'
                            ? 'bg-orange-100 text-orange-800'
                            : n.visualStatus === 'siaga'
                            ? 'bg-yellow-100 text-yellow-800'
                            : 'bg-emerald-100 text-emerald-700'
                        }`}
                      >
                        {n.visualStatus.replace('_', ' ')}
                      </span>
                    </td>
                    <td className="py-2 pr-3">{n.tempC}°C</td>
                    <td className="py-2 pr-3">{n.smokePpm} ppm</td>
                    <td className="py-2 pr-3 text-sky-700 font-medium">{n.humidityPct}%</td>
                    <td className="py-2 pr-3 text-emerald-700 font-medium">{n.soilMoisturePct}%</td>
                    <td className="py-2 font-mono text-[11px] text-slate-500">
                      {n.latitude.toFixed(5)}, {n.longitude.toFixed(5)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </main>
    </div>
  );
};
