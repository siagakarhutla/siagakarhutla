import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Navigation,
  RefreshCw,
  ArrowRight,
  ArrowLeft,
  Flame,
  LogOut,
  Clock,
  Route as RouteIcon,
} from 'lucide-react';
import { Logo } from '../components/Logo';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';
import { useRealtimeSync } from '../lib/useRealtimeSync';
import { HotspotRecord, PatrolNodeItem, RouteComparisonResponse } from '../types';

export const ResponderDashboard: React.FC = () => {
  const { user, logout } = useAuth();
  const [hotspots, setHotspots] = useState<HotspotRecord[]>([]);
  const [patrolCurrent, setPatrolCurrent] = useState<PatrolNodeItem | null>(null);
  const [patrolCount, setPatrolCount] = useState(0);
  const [routeModal, setRouteModal] = useState<{ target: HotspotRecord; data: RouteComparisonResponse } | null>(null);
  const [loadingRoute, setLoadingRoute] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const originPost = user?.assignedPostId || 'TRT-00';

  const POST_SECTOR_INFO: Record<string, { postName: string; regionId: string; sectorLabel: string }> = {
    'TRT-00': { postName: 'Pos Pendakian Tretes', regionId: 'BLK-TRT', sectorLabel: 'Jalur Tretes & Prigen' },
    'LWG-00': { postName: 'Pos Pendakian Lawang', regionId: 'BLK-LWG', sectorLabel: 'Jalur Lawang & Sabana' },
    'SBR-00': { postName: 'Pos Pendakian Sumberbrantas', regionId: 'BLK-SBR', sectorLabel: 'Jalur Cangar & Kembar' },
    'TMB-00': { postName: 'Pos Pendakian Tambaksari', regionId: 'BLK-TMB', sectorLabel: 'Jalur Tambaksari & Purwodadi' },
  };
  const postSector = POST_SECTOR_INFO[originPost] ?? POST_SECTOR_INFO['TRT-00'];

  const loadData = async () => {
    try {
      const [hsRes, patrolRes] = await Promise.all([
        apiRequest<{ hotspots: HotspotRecord[] }>('/hotspots'),
        apiRequest<{ currentPatrol: PatrolNodeItem | null; size: number }>('/hotspots/patrol'),
      ]);
      setHotspots(hsRes.hotspots);
      setPatrolCurrent(patrolRes.currentPatrol);
      setPatrolCount(patrolRes.size);
    } catch (err) {
      console.error('Responder load error:', err);
    }
  };

  useEffect(() => {
    void loadData();
  }, []);

  const realtimeConnected = useRealtimeSync(loadData);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  const myTasks = hotspots.filter(
    (h) => h.assignedResponderId === user?.userId && (h.status === 'aktif' || h.status === 'dipadamkan'),
  );
  const waitingTasks = hotspots.filter(
    (h) => !h.assignedResponderId && (h.status === 'menunggu' || h.status === 'aktif'),
  );
  const prioritizedWaitingTasks = [...waitingTasks].sort((a, b) => {
    const aLocal = a.node.region?.id === postSector.regionId ? 0 : 1;
    const bLocal = b.node.region?.id === postSector.regionId ? 0 : 1;
    return aLocal - bLocal;
  });
  const completedToday = hotspots.filter(
    (h) =>
      h.status === 'padam' &&
      h.assignedResponderId === user?.userId &&
      h.resolvedAt &&
      new Date(h.resolvedAt).toDateString() === new Date().toDateString(),
  ).length;

  const handleOpenRoute = async (task: HotspotRecord) => {
    setLoadingRoute(true);
    try {
      const data = await apiRequest<RouteComparisonResponse>(
        `/routes/optimize?start=${encodeURIComponent(originPost)}&end=${encodeURIComponent(task.nodeId)}`,
      );
      setRouteModal({ target: task, data });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menghitung rute.');
    } finally {
      setLoadingRoute(false);
    }
  };

  const handleExtinguish = async (hotspotId: string) => {
    try {
      await apiRequest(`/hotspots/${hotspotId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'padam' }),
      });
      showToast('Titik api berhasil ditandai PADAM dan dihapus dari siklus pemantauan hotspot.');
      await loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal memperbarui status.');
    }
  };

  const handleClaimTask = async (hotspotId: string) => {
    try {
      await apiRequest(`/hotspots/${hotspotId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'dipadamkan', assignedResponderId: user?.userId }),
      });
      showToast('Tugas berhasil diambil ke daftar Tugas Saya.');
      await loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal mengambil tugas.');
    }
  };

  const handlePatrolStep = async (dir: 'next' | 'prev') => {
    try {
      const res = await apiRequest<{ current: PatrolNodeItem | null }>(`/hotspots/patrol/${dir}`, {
        method: 'POST',
      });
      if (res.current) {
        setPatrolCurrent(res.current);
        showToast(`Fokus cek berkala berpindah ke ${res.current.nodeCode} (${res.current.nodeName}).`);
      }
    } catch (err) {
      showToast('Gagal menggerakkan fokus cek berkala.');
    }
  };

  return (
    <div className="min-h-screen bg-canvas flex flex-col overflow-x-hidden">
      {/* Dark Charcoal Tactical Header with Ember Accent (high contrast for SiagaKarhutla logo) */}
      <header className="bg-stone-950 text-white border-b-2 border-ember-500 shadow-sm sticky top-0 z-20">
        <div className="max-w-5xl mx-auto px-4 h-16 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <Logo size={34} variant="dark" subtitle={`Regu TRC • Posko ${originPost}`} />
          </div>
          <div className="flex items-center gap-2.5 shrink-0">
            <span
              className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/10 border border-white/15 text-[11px] font-semibold text-stone-200"
              title="Pembaruan data otomatis aktif"
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  realtimeConnected ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'
                }`}
              />
              {realtimeConnected ? 'Live' : 'Menyambungkan'}
            </span>
            <div className="text-right hidden sm:block">
              <div className="text-xs font-bold text-white">{user?.name}</div>
              <div className="text-[11px] text-ember-200">Regu TRC</div>
            </div>
            <button
              onClick={logout}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-ember-600/25 hover:bg-ember-600/40 border border-ember-500/40 text-xs font-bold text-white"
            >
              <LogOut className="w-3.5 h-3.5" /> Keluar
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-5xl w-full mx-auto px-4 py-6 space-y-6 flex-1">
        {/* Specialized Posko Identity Banner */}
        <section className="rounded-2xl bg-stone-900 text-white px-4 sm:px-5 py-3.5 border border-stone-800 flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-ember-200">
              Markas Penugasan • {originPost}
            </div>
            <div className="text-sm sm:text-base font-extrabold">{postSector.postName}</div>
          </div>
          <span className="px-3 py-1 rounded-full bg-white/10 border border-white/15 text-xs font-semibold text-stone-200">
            Sektor Utama: {postSector.sectorLabel}
          </span>
        </section>

        {toast && (
          <div className="rounded-xl bg-stone-900 text-amber-50 px-4 py-3 text-xs font-medium shadow-md border border-ember-500/40">
            {toast}
          </div>
        )}

        {/* Daily Performance & Patrol Rotation Strip */}
        <section className="grid sm:grid-cols-3 gap-4">
          <div className="rounded-2xl bg-white border border-canvas-line border-t-4 border-t-ember-500 p-4 shadow-sm">
            <div className="text-xs font-bold text-ember-700">Selesai Ditangani Hari Ini</div>
            <div className="mt-1 text-3xl font-extrabold text-slate-900 font-mono tabular-nums">
              {completedToday} <span className="text-sm font-semibold text-slate-500 font-sans">Titik</span>
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">Capaian harian Regu TRC</div>
          </div>

          <div className="rounded-2xl bg-white border border-canvas-line p-4 shadow-sm">
            <div className="text-xs font-bold text-slate-600">Tugas Aktif Regu</div>
            <div className="mt-1 text-3xl font-extrabold text-slate-900 font-mono tabular-nums">
              {myTasks.length} <span className="text-sm font-semibold text-slate-500 font-sans">Lokasi</span>
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">Menunggu Regu TRC: {waitingTasks.length}</div>
          </div>

          <div className="rounded-2xl bg-stone-900 text-white p-4 flex flex-col justify-between shadow-sm border border-stone-800">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-ember-200 flex items-center gap-1.5">
                <RefreshCw className="w-3.5 h-3.5" /> Fokus Cek Berkala ({patrolCount})
              </span>
            </div>
            <div className="my-1.5 text-sm font-bold truncate">
              {patrolCurrent ? `${patrolCurrent.nodeCode} — ${patrolCurrent.nodeName}` : 'Tidak ada titik api aktif'}
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => handlePatrolStep('prev')}
                className="flex-1 inline-flex items-center justify-center gap-1 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> Sebelumnya
              </button>
              <button
                onClick={() => handlePatrolStep('next')}
                className="flex-1 inline-flex items-center justify-center gap-1 py-1.5 rounded-lg bg-ember-600 hover:bg-ember-500 text-white text-xs font-bold"
              >
                Berikutnya <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </section>

        {/* My Tasks Numbered Cards */}
        <section className="space-y-3">
          <h2 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
            <Flame className="w-5 h-5 text-ember-600" /> Tugas Regu TRC ({myTasks.length})
          </h2>

          {myTasks.length === 0 ? (
            <div className="rounded-2xl bg-white border border-dashed border-canvas-line p-8 text-center text-sm text-slate-500">
              Belum ada tugas aktif. Ambil tugas dari daftar &ldquo;Menunggu Regu TRC&rdquo; di bawah.
            </div>
          ) : (
            <div className="grid gap-4">
              {myTasks.map((task, idx) => (
                <div
                  key={task.id}
                  className="rounded-2xl bg-white border-2 border-orange-200 p-4 sm:p-5 shadow-sm flex flex-col gap-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex items-start gap-3">
                      <span className="w-9 h-9 rounded-xl bg-orange-600 text-white font-extrabold text-sm flex items-center justify-center shrink-0">
                        #{idx + 1}
                      </span>
                      <div>
                        <div className="font-bold text-slate-900 text-base">
                          {task.node.code} — {task.node.name}
                        </div>
                        <div className="text-xs text-slate-500">
                          {task.node.region?.name ?? 'Tahura Raden Soerjo'} • Keparahan:{' '}
                          <span className="font-semibold uppercase text-red-600">{task.severity}</span>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                      <span className="px-2.5 py-1 rounded-lg bg-red-50 text-red-700 border border-red-200">
                        {task.tempC}°C
                      </span>
                      <span className="px-2.5 py-1 rounded-lg bg-amber-50 text-amber-800 border border-amber-200">
                        CO {task.smokePpm} ppm
                      </span>
                      <span className="px-2.5 py-1 rounded-lg bg-sky-50 text-sky-700 border border-sky-200">
                        Udara {task.humidityPct}%
                      </span>
                      <span className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200">
                        Tanah {task.soilMoisturePct}%
                      </span>
                    </div>
                  </div>

                  <p className="text-xs text-slate-600 bg-slate-50 rounded-xl p-3 border border-slate-100">
                    {task.description}
                  </p>

                  <div className="grid sm:grid-cols-2 gap-2.5">
                    <button
                      onClick={() => handleOpenRoute(task)}
                      disabled={loadingRoute}
                      className="inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-950 font-bold text-sm transition-colors"
                    >
                      <Navigation className="w-4 h-4 text-orange-700" />
                      Optimasi Rute ({originPost} → {task.node.code})
                    </button>

                    <button
                      onClick={() => handleExtinguish(task.id)}
                      className="inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm shadow-sm transition-colors"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      Sudah Dipadamkan / Tangani
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Waiting Tasks Queue */}
        <section className="space-y-3">
          <h2 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
            <Clock className="w-4 h-4 text-ember-600" /> Menunggu Regu TRC ({waitingTasks.length})
          </h2>
          <div className="grid sm:grid-cols-2 gap-3">
            {prioritizedWaitingTasks.map((task) => {
              const isOwnSector = task.node.region?.id === postSector.regionId;
              return (
                <div
                  key={task.id}
                  className={`rounded-2xl bg-white border p-4 flex flex-col justify-between gap-3 ${
                    isOwnSector ? 'border-ember-400 ring-1 ring-ember-400/30' : 'border-canvas-line'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-sm text-slate-900">
                        {task.node.code} — {task.node.name}
                      </span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {isOwnSector && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-ember-50 text-ember-700 border border-ember-200">
                            Sektor Posko Anda
                          </span>
                        )}
                        <span className="text-[11px] font-semibold uppercase px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">
                          {task.status}
                        </span>
                      </div>
                    </div>
                    <p className="text-xs text-slate-600 mt-1.5 line-clamp-2">{task.description}</p>
                  </div>
                  <button
                    onClick={() => handleClaimTask(task.id)}
                    className="w-full py-2 rounded-xl bg-ember-600 hover:bg-ember-700 text-white text-xs font-bold"
                  >
                    Ambil &amp; Tangani Tugas Ini
                  </button>
                </div>
              );
            })}
            {waitingTasks.length === 0 && (
              <div className="sm:col-span-2 rounded-2xl bg-white border border-slate-200 p-6 text-center text-xs text-slate-400">
                Semua laporan yang masuk telah memiliki regu penanggung jawab.
              </div>
            )}
          </div>
        </section>
      </main>

      {/* Route Optimization Modal (Dijkstra vs BFS vs DFS) */}
      {routeModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-5 sm:p-6 shadow-xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <RouteIcon className="w-5 h-5 text-orange-600" />
                  Optimasi Rute: {originPost} → {routeModal.target.node.code} ({routeModal.target.node.name})
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Perbandingan Dijkstra (Min-Heap), BFS (Hop Tersedikit), dan DFS (Alternatif) • Ruas terblokir:{' '}
                  {routeModal.data.blockedEdgeCount}
                </p>
              </div>
              <button
                onClick={() => setRouteModal(null)}
                className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-semibold"
              >
                Tutup
              </button>
            </div>

            <div className="grid sm:grid-cols-3 gap-3">
              {[
                { label: 'Dijkstra (Terpendek)', res: routeModal.data.dijkstra, color: 'border-emerald-500 bg-emerald-50/50' },
                { label: 'BFS (Ruas Tersedikit)', res: routeModal.data.bfs, color: 'border-sky-400 bg-sky-50/50' },
                { label: 'DFS (Eksplorasi)', res: routeModal.data.dfs, color: 'border-amber-400 bg-amber-50/50' },
              ].map((alg) => (
                <div key={alg.label} className={`rounded-xl border-2 p-3 ${alg.color}`}>
                  <div className="text-xs font-bold text-slate-900">{alg.label}</div>
                  {alg.res.found ? (
                    <>
                      <div className="mt-2 text-xl font-extrabold text-slate-900">{alg.res.totalDistanceKm} km</div>
                      <div className="text-[11px] text-slate-600">
                        {alg.res.hopCount} ruas • {alg.res.visitedCount} simpul • {alg.res.executionTimeMs} ms
                      </div>
                      <div className="mt-2 text-[11px] font-mono text-slate-700 break-words">
                        {alg.res.path.join(' → ')}
                      </div>
                    </>
                  ) : (
                    <div className="mt-2 text-xs text-red-700 font-semibold">
                      {alg.res.message || 'Rute terputus'}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
