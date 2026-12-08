import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { MapContainer, TileLayer, Polyline, CircleMarker, Tooltip } from 'react-leaflet';
import {
  Thermometer,
  Wind,
  Droplets,
  Sprout,
  Send,
  CheckCircle2,
  LogOut,
  AlertTriangle,
  ShieldCheck,
  Edit3,
  Trash2,
  X,
  Compass,
  MapPin,
  Route as RouteIcon,
  Ban,
} from 'lucide-react';
import { Logo } from '../components/Logo';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';
import { useRealtimeSync } from '../lib/useRealtimeSync';
import {
  GraphEdge,
  HotspotRecord,
  HotspotSeverity,
  MonitorNode,
  NearestResponderResponse,
} from '../types';

interface HistoryLog {
  id: string;
  actionType: string;
  prevStatus: string | null;
  newStatus: string;
  createdAt: string;
  actor: { id: string; name: string; role: string };
  hotspot: { node: { code: string; name: string } };
}

type TrailSectorKey = 'all' | 'BLK-LWG' | 'BLK-TRT' | 'BLK-TMB' | 'BLK-SBR' | 'BLK-PNC';

const TRAIL_SECTORS: Array<{ id: TrailSectorKey; label: string; gateCode?: string }> = [
  { id: 'all', label: 'Semua Kawasan (30 Titik)' },
  { id: 'BLK-LWG', label: 'Via Lawang', gateCode: 'LWG-00' },
  { id: 'BLK-TRT', label: 'Via Tretes', gateCode: 'TRT-00' },
  { id: 'BLK-TMB', label: 'Via Tambaksari', gateCode: 'TMB-00' },
  { id: 'BLK-SBR', label: 'Via Sumberbrantas', gateCode: 'SBR-00' },
  { id: 'BLK-PNC', label: 'Punggungan Puncak' },
];

const STATUS_LABEL: Record<string, { text: string; cls: string }> = {
  menunggu: { text: 'Menunggu Verifikasi', cls: 'bg-amber-100 text-amber-800 border-amber-200' },
  aktif: { text: 'Diverifikasi / Aktif', cls: 'bg-red-100 text-red-800 border-red-200' },
  dipadamkan: { text: 'Sedang Dipadamkan', cls: 'bg-orange-100 text-orange-800 border-orange-200' },
  padam: { text: 'Padam / Aman', cls: 'bg-emerald-100 text-emerald-800 border-emerald-200' },
};

const NODE_MARKER_COLOR: Record<MonitorNode['visualStatus'], string> = {
  kebakaran: '#dc2626',
  asap_tinggi: '#d97706',
  siaga: '#ca8a04',
  ditangani: '#ea580c',
  aman: '#1b5e3f',
};

export const ReporterDashboard: React.FC = () => {
  const { user, logout } = useAuth();
  const [nodes, setNodes] = useState<MonitorNode[]>([]);
  const [edges, setEdges] = useState<GraphEdge[]>([]);
  const [myReports, setMyReports] = useState<HotspotRecord[]>([]);
  const [historyLogs, setHistoryLogs] = useState<HistoryLog[]>([]);

  const [selectedSector, setSelectedSector] = useState<TrailSectorKey>('all');
  const [selectedNodeId, setSelectedNodeId] = useState('LWG-03');
  const [severity, setSeverity] = useState<HotspotSeverity>('sedang');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [bannerMessage, setBannerMessage] = useState<string | null>(null);

  // Evacuation route guidance state
  const [evacLoading, setEvacLoading] = useState(false);
  const [evacResult, setEvacResult] = useState<NearestResponderResponse | null>(null);

  // Edit waiting report modal state
  const [editingReport, setEditingReport] = useState<{
    id: string;
    nodeLabel: string;
    severity: HotspotSeverity;
    description: string;
  } | null>(null);

  const loadData = useCallback(async () => {
    try {
      const [nodesRes, graphRes, myRes, histRes] = await Promise.all([
        apiRequest<{ nodes: MonitorNode[] }>('/hotspots/nodes'),
        apiRequest<{ edges: GraphEdge[] }>('/routes/graph'),
        apiRequest<{ reports: HotspotRecord[] }>('/reports/my'),
        apiRequest<{ hotspots: HotspotRecord[]; logs: HistoryLog[] }>('/reports/history'),
      ]);
      setNodes(nodesRes.nodes);
      setEdges(graphRes.edges ?? []);
      setMyReports(myRes.reports);
      setHistoryLogs(histRes.logs);
    } catch (error) {
      console.error('Failed to load reporter dashboard:', error);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const realtimeConnected = useRealtimeSync(loadData);

  const nodeMap = useMemo(() => {
    const map = new Map<string, MonitorNode>();
    for (const n of nodes) map.set(n.id, n);
    return map;
  }, [nodes]);

  const filteredNodes = useMemo(() => {
    if (selectedSector === 'all') return nodes;
    return nodes.filter((n) => n.regionId === selectedSector);
  }, [nodes, selectedSector]);

  // Status summary for the 4 official hiking gates / trail sectors
  const trailStatuses = useMemo(() => {
    return TRAIL_SECTORS.filter((s) => s.id !== 'all' && s.id !== 'BLK-PNC').map((sector) => {
      const sectorNodes = nodes.filter((n) => n.regionId === sector.id);
      const sectorNodeIds = new Set(sectorNodes.map((n) => n.id));
      const blockedCount = edges.filter(
        (e) => e.isBlocked && (sectorNodeIds.has(e.fromNodeId) || sectorNodeIds.has(e.toNodeId)),
      ).length;
      const fireCount = sectorNodes.filter((n) => n.visualStatus === 'kebakaran').length;
      const smokeCount = sectorNodes.filter(
        (n) => n.visualStatus === 'asap_tinggi' || n.visualStatus === 'ditangani',
      ).length;

      let statusLabel = 'Aman Dibuka';
      let badgeCls = 'bg-pine-50 text-pine-800 border-pine-200';
      if (fireCount > 0 || blockedCount > 0) {
        statusLabel = blockedCount > 0 ? 'Jalur Terblokir' : 'Bahaya Titik Api';
        badgeCls = 'bg-red-50 text-red-700 border-red-200';
      } else if (smokeCount > 0) {
        statusLabel = 'Waspada Asap';
        badgeCls = 'bg-amber-50 text-amber-800 border-amber-200';
      }

      return {
        ...sector,
        statusLabel,
        badgeCls,
        fireCount,
        smokeCount,
        blockedCount,
      };
    });
  }, [nodes, edges]);

  // Contextual peak telemetry with exact triggering node
  const sectorTelemetry = useMemo(() => {
    const pool = filteredNodes.length > 0 ? filteredNodes : nodes;
    if (pool.length === 0) {
      return {
        level: 'Aman',
        maxTemp: { value: 24.5, node: '—' },
        maxSmoke: { value: 35, node: '—' },
        minHum: { value: 68, node: '—' },
        minSoil: { value: 70, node: '—' },
      };
    }

    let hottest = pool[0];
    let smokiest = pool[0];
    let driestAir = pool[0];
    let driestSoil = pool[0];

    for (const n of pool) {
      if (n.tempC > hottest.tempC) hottest = n;
      if (n.smokePpm > smokiest.smokePpm) smokiest = n;
      if (n.humidityPct < driestAir.humidityPct) driestAir = n;
      if (n.soilMoisturePct < driestSoil.soilMoisturePct) driestSoil = n;
    }

    const hasFire = pool.some((n) => n.visualStatus === 'kebakaran');
    const hasSmoke = pool.some((n) => n.visualStatus === 'asap_tinggi' || n.visualStatus === 'ditangani');
    const hasAlert = pool.some((n) => n.visualStatus === 'siaga');
    const level = hasFire ? 'Awas / Kebakaran' : hasSmoke ? 'Waspada Asap' : hasAlert ? 'Siaga' : 'Aman';

    return {
      level,
      maxTemp: { value: Number(hottest.tempC.toFixed(1)), node: `${hottest.code} ${hottest.name}` },
      maxSmoke: { value: Math.round(smokiest.smokePpm), node: `${smokiest.code} ${smokiest.name}` },
      minHum: { value: Math.round(driestAir.humidityPct), node: `${driestAir.code} ${driestAir.name}` },
      minSoil: { value: Math.round(driestSoil.soilMoisturePct), node: `${driestSoil.code} ${driestSoil.name}` },
    };
  }, [filteredNodes, nodes]);

  const handleFindEvacuation = async () => {
    setEvacLoading(true);
    try {
      const res = await apiRequest<NearestResponderResponse>(
        `/routes/nearest-responder?targetNodeId=${encodeURIComponent(selectedNodeId)}`,
      );
      setEvacResult(res);
    } catch (err) {
      setBannerMessage(err instanceof Error ? err.message : 'Gagal menghitung jalur evakuasi terdekat.');
    } finally {
      setEvacLoading(false);
    }
  };

  // Reverse the Posko -> Node path to show evacuation direction Node -> Nearest Posko
  const evacuationSteps = useMemo(() => {
    if (!evacResult?.found || !evacResult.route?.pathDetails) return [];
    return [...evacResult.route.pathDetails].reverse();
  }, [evacResult]);

  const evacuationPolyline = useMemo<[number, number][]>(() => {
    if (!evacResult?.found || !evacResult.route) return [];
    if (evacResult.route.routeGeometry && evacResult.route.routeGeometry.length >= 2) {
      return [...evacResult.route.routeGeometry].reverse();
    }
    return evacuationSteps.map((p) => [p.latitude, p.longitude]);
  }, [evacResult, evacuationSteps]);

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
      setBannerMessage('Laporan berhasil dikirim ke Posko Komando untuk diverifikasi.');
      await loadData();
    } catch (err) {
      setBannerMessage(err instanceof Error ? err.message : 'Gagal mengirim laporan.');
    } finally {
      setSubmitting(false);
    }
  };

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
      setBannerMessage('Laporan menunggu berhasil diperbarui.');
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
      setBannerMessage('Laporan menunggu berhasil dibatalkan.');
      await loadData();
    } catch (err) {
      setBannerMessage(err instanceof Error ? err.message : 'Gagal membatalkan laporan.');
    } finally {
      setSubmitting(false);
    }
  };

  const latestActiveReport = myReports.find((r) => r.status !== 'padam');
  const selectedNodeObj = nodeMap.get(selectedNodeId) ?? null;
  const blockedEdgesCount = edges.filter((e) => e.isBlocked).length;

  return (
    <div className="min-h-screen bg-canvas flex flex-col overflow-x-hidden">
      {/* Clean Citizen / Hiker Portal Header */}
      <header className="bg-white border-b border-canvas-line sticky top-0 z-20">
        <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <Logo size={32} subtitle="Portal Warga & Pendaki" />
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
              {realtimeConnected ? 'Terhubung' : 'Menyambungkan'}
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

      <main className="max-w-7xl w-full mx-auto px-4 sm:px-6 py-5 sm:py-6 space-y-5 flex-1 min-w-0">
        {/* Active Report Status Banner */}
        {(bannerMessage || latestActiveReport) && (
          <div className="rounded-2xl bg-pine-50 border border-pine-200 p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-3 min-w-0">
              <AlertTriangle className="w-5 h-5 text-pine-700 shrink-0 mt-0.5" />
              <div className="min-w-0">
                <div className="text-sm font-bold text-pine-950">
                  {bannerMessage ||
                    `Laporan Aktif Anda di ${latestActiveReport?.node.code} (${latestActiveReport?.node.name})`}
                </div>
                {latestActiveReport && (
                  <div className="text-xs text-pine-800 mt-1.5 flex flex-wrap items-center gap-1.5">
                    {(['menunggu', 'aktif', 'dipadamkan', 'padam'] as const).map((step, idx) => (
                      <span
                        key={step}
                        className={`px-2 py-0.5 rounded-full border text-[11px] font-semibold ${
                          latestActiveReport.status === step
                            ? 'bg-pine-700 text-white border-pine-700'
                            : 'bg-white text-slate-500 border-canvas-line'
                        }`}
                      >
                        {idx + 1}. {STATUS_LABEL[step].text}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>
            {bannerMessage && (
              <button onClick={() => setBannerMessage(null)} className="text-pine-700 hover:text-pine-950">
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        )}

        {/* 4 Official Hiking Gate Statuses */}
        <section className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-extrabold text-slate-900">Status 4 Pintu Jalur Pendakian</h2>
              <p className="text-xs text-slate-500">Klik jalur untuk menyaring ringkasan simulasi kondisi di bawah.</p>
            </div>
            {blockedEdgesCount > 0 && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-red-50 border border-red-200 text-red-700 text-xs font-bold">
                <Ban className="w-3.5 h-3.5" /> {blockedEdgesCount} ruas jalur sedang ditutup
              </span>
            )}
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {trailStatuses.map((trail) => {
              const active = selectedSector === trail.id;
              return (
                <button
                  key={trail.id}
                  onClick={() => setSelectedSector(active ? 'all' : trail.id)}
                  className={`text-left rounded-2xl bg-white border p-3.5 transition-all shadow-sm ${
                    active ? 'border-pine-600 ring-2 ring-pine-600/20' : 'border-canvas-line hover:border-pine-300'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-extrabold text-slate-900">{trail.label}</span>
                    <span className="font-mono text-[10px] text-slate-400">{trail.gateCode}</span>
                  </div>
                  <div className="mt-2">
                    <span className={`inline-block px-2 py-0.5 rounded-full border text-[11px] font-bold ${trail.badgeCls}`}>
                      {trail.statusLabel}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Contextual Peak Telemetry Strip */}
        <section className="space-y-2.5">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {TRAIL_SECTORS.map((sec) => (
              <button
                key={sec.id}
                onClick={() => setSelectedSector(sec.id)}
                className={`px-3 py-1 rounded-full text-xs font-bold whitespace-nowrap border transition-colors ${
                  selectedSector === sec.id
                    ? 'bg-pine-700 text-white border-pine-700'
                    : 'bg-white text-slate-600 border-canvas-line hover:bg-pine-50'
                }`}
              >
                {sec.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
            <div className="rounded-2xl bg-pine-950 text-white p-4 col-span-2 lg:col-span-1 border border-pine-800">
              <div className="text-[11px] font-semibold text-emerald-300 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4" /> Status Sektor
              </div>
              <div className="mt-1.5 text-lg font-extrabold">{sectorTelemetry.level}</div>
              <div className="text-[11px] text-pine-200/75 mt-0.5">
                {TRAIL_SECTORS.find((s) => s.id === selectedSector)?.label}
              </div>
            </div>

            <div className="rounded-2xl bg-white border border-canvas-line p-3.5 shadow-sm">
              <div className="text-[11px] font-semibold text-slate-500 flex items-center gap-1.5">
                <Thermometer className="w-3.5 h-3.5 text-red-500" /> Suhu Tertinggi
              </div>
              <div className="mt-1 text-2xl font-extrabold font-mono tabular-nums text-slate-900">
                {sectorTelemetry.maxTemp.value}°C
              </div>
              <div className="text-[11px] text-slate-500 truncate mt-0.5" title={sectorTelemetry.maxTemp.node}>
                di {sectorTelemetry.maxTemp.node}
              </div>
            </div>

            <div className="rounded-2xl bg-white border border-canvas-line p-3.5 shadow-sm">
              <div className="text-[11px] font-semibold text-slate-500 flex items-center gap-1.5">
                <Wind className="w-3.5 h-3.5 text-amber-500" /> Asap CO Tertinggi
              </div>
              <div className="mt-1 text-2xl font-extrabold font-mono tabular-nums text-slate-900">
                {sectorTelemetry.maxSmoke.value} <span className="text-xs font-sans font-semibold">ppm</span>
              </div>
              <div className="text-[11px] text-slate-500 truncate mt-0.5" title={sectorTelemetry.maxSmoke.node}>
                di {sectorTelemetry.maxSmoke.node}
              </div>
            </div>

            <div className="rounded-2xl bg-white border border-canvas-line p-3.5 shadow-sm">
              <div className="text-[11px] font-semibold text-slate-500 flex items-center gap-1.5">
                <Droplets className="w-3.5 h-3.5 text-sky-600" /> Udara Terkering
              </div>
              <div className="mt-1 text-2xl font-extrabold font-mono tabular-nums text-slate-900">
                {sectorTelemetry.minHum.value}%
              </div>
              <div className="text-[11px] text-slate-500 truncate mt-0.5" title={sectorTelemetry.minHum.node}>
                di {sectorTelemetry.minHum.node}
              </div>
            </div>

            <div className="rounded-2xl bg-white border border-canvas-line p-3.5 shadow-sm">
              <div className="text-[11px] font-semibold text-slate-500 flex items-center gap-1.5">
                <Sprout className="w-3.5 h-3.5 text-pine-600" /> Tanah Terkering
              </div>
              <div className="mt-1 text-2xl font-extrabold font-mono tabular-nums text-slate-900">
                {sectorTelemetry.minSoil.value}%
              </div>
              <div className="text-[11px] text-slate-500 truncate mt-0.5" title={sectorTelemetry.minSoil.node}>
                di {sectorTelemetry.minSoil.node}
              </div>
            </div>
          </div>
        </section>

        {/* Main Workspace: Interactive Situation & Evacuation Map (Left) + Quick Report Form (Right) */}
        <div className="grid lg:grid-cols-12 gap-5 min-w-0">
          {/* Interactive Read-Only Situation Map & Evacuation Finder */}
          <section className="lg:col-span-7 bg-white rounded-2xl border border-canvas-line shadow-sm overflow-hidden flex flex-col min-w-0">
            <div className="px-4 sm:px-5 py-3.5 border-b border-canvas-line flex flex-wrap items-center justify-between gap-2 bg-[#faf9f5]">
              <div>
                <h2 className="text-sm font-extrabold text-slate-900 flex items-center gap-1.5">
                  <Compass className="w-4 h-4 text-pine-700" /> Peta Situasi &amp; Jalur Evakuasi
                </h2>
                <p className="text-[11px] text-slate-500">
                  Klik titik di peta untuk memilih lokasi laporan atau menghitung jalur evakuasi ke posko terdekat.
                </p>
              </div>
              <button
                onClick={handleFindEvacuation}
                disabled={evacLoading || !selectedNodeId}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-pine-700 hover:bg-pine-800 disabled:opacity-50 text-white text-xs font-bold shrink-0"
              >
                <RouteIcon className="w-3.5 h-3.5" />
                {evacLoading ? 'Menghitung...' : 'Cari Jalur Evakuasi'}
              </button>
            </div>

            <div className="h-[340px] sm:h-[380px] relative isolate z-0">
              <MapContainer center={[-7.756, 112.6]} zoom={12} scrollWheelZoom={true} className="h-full w-full">
                <TileLayer
                  attribution="&copy; OpenStreetMap contributors | UPT Tahura Raden Soerjo"
                  url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                />

                {/* Trail Polylines */}
                {edges.map((edge) => {
                  const u = nodeMap.get(edge.fromNodeId);
                  const v = nodeMap.get(edge.toNodeId);
                  const positions: [number, number][] =
                    edge.geometry && edge.geometry.length >= 2
                      ? edge.geometry
                      : u && v
                      ? [
                          [u.latitude, u.longitude],
                          [v.latitude, v.longitude],
                        ]
                      : [];
                  if (positions.length < 2) return null;
                  return (
                    <Polyline
                      key={edge.id}
                      positions={positions}
                      pathOptions={{
                        color: edge.isBlocked ? '#dc2626' : '#1b5e3f',
                        weight: edge.isBlocked ? 3.5 : 2.2,
                        opacity: edge.isBlocked ? 0.9 : 0.45,
                        dashArray: edge.isBlocked ? '6 6' : undefined,
                      }}
                    />
                  );
                })}

                {/* Highlighted Evacuation Route */}
                {evacuationPolyline.length >= 2 && (
                  <Polyline
                    positions={evacuationPolyline}
                    pathOptions={{ color: '#0284c7', weight: 5, opacity: 0.95 }}
                  />
                )}

                {/* Clickable Node Markers */}
                {nodes.map((node) => {
                  const isSelected = node.id === selectedNodeId;
                  const isPosko = node.type === 'posko';
                  const color = isPosko ? '#0f2419' : NODE_MARKER_COLOR[node.visualStatus];
                  return (
                    <CircleMarker
                      key={node.id}
                      center={[node.latitude, node.longitude]}
                      radius={isSelected ? 9 : isPosko ? 7.5 : 6}
                      pathOptions={{
                        color: isSelected ? '#0284c7' : '#ffffff',
                        weight: isSelected ? 3 : 2,
                        fillColor: color,
                        fillOpacity: 0.95,
                      }}
                      eventHandlers={{
                        click: () => {
                          setSelectedNodeId(node.id);
                          setEvacResult(null);
                        },
                      }}
                    >
                      <Tooltip direction="top" offset={[0, -6]}>
                        <div className="text-xs">
                          <strong>
                            {node.code} — {node.name}
                          </strong>
                          <div>
                            {node.tempC}°C • {node.smokePpm} ppm
                          </div>
                        </div>
                      </Tooltip>
                    </CircleMarker>
                  );
                })}
              </MapContainer>
            </div>

            {/* Map Legend & Evacuation Route Result Box */}
            <div className="p-4 border-t border-canvas-line space-y-3 bg-[#faf9f5]">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-slate-600">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-pine-900" /> Posko Aman
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-pine-600" /> Aman
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-amber-500" /> Asap Tinggi
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-red-600" /> Titik Api
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-4 border-t-2 border-dashed border-red-600" /> Jalur Diblokir
                </span>
              </div>

              {evacResult && (
                <div
                  className={`rounded-xl border p-3 text-xs ${
                    evacResult.found
                      ? 'bg-sky-50 border-sky-200 text-sky-950'
                      : 'bg-red-50 border-red-200 text-red-900'
                  }`}
                >
                  {evacResult.found && evacResult.route ? (
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-extrabold">
                          Rute Evakuasi Terdekat → {evacuationSteps[evacuationSteps.length - 1]?.name}
                        </span>
                        <span className="font-mono font-bold text-sky-800">
                          {evacResult.route.totalDistanceKm} km • {evacResult.route.hopCount} ruas
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-1 text-[11px]">
                        {evacuationSteps.map((step, idx) => (
                          <React.Fragment key={step.id}>
                            <span className="px-2 py-0.5 rounded bg-white border border-sky-200 font-mono font-semibold">
                              {step.code}
                            </span>
                            {idx < evacuationSteps.length - 1 && <span className="text-sky-500">→</span>}
                          </React.Fragment>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <div className="font-semibold">
                      {evacResult.message || 'Jalur evakuasi menuju posko sedang terputus akibat blokade api.'}
                    </div>
                  )}
                </div>
              )}
            </div>
          </section>

          {/* Quick Citizen Report Form */}
          <section className="lg:col-span-5 bg-white rounded-2xl border border-canvas-line p-4 sm:p-5 shadow-sm flex flex-col justify-between min-w-0">
            <div>
              <h2 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
                <Send className="w-4 h-4 text-ember-600" /> Lapor Titik Api atau Asap
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Pilih titik lokasi dari peta atau daftar di bawah agar Posko Komando segera menugaskan Regu TRC.
              </p>

              {selectedNodeObj && (
                <div className="mt-3 rounded-xl bg-canvas border border-canvas-line px-3 py-2 text-xs flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-bold text-slate-800 truncate">
                    <MapPin className="w-3.5 h-3.5 text-pine-700 shrink-0" />
                    {selectedNodeObj.code} — {selectedNodeObj.name}
                  </span>
                  <span className="font-mono text-[11px] text-slate-600 shrink-0">
                    {selectedNodeObj.tempC}°C
                  </span>
                </div>
              )}

              <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Titik Lokasi di Jalur</label>
                  <select
                    value={selectedNodeId}
                    onChange={(e) => {
                      setSelectedNodeId(e.target.value);
                      setEvacResult(null);
                    }}
                    className="w-full rounded-xl border border-canvas-line px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-pine-600"
                  >
                    {nodes.map((node) => (
                      <option key={node.id} value={node.id}>
                        {node.code} — {node.name} ({node.tempC}°C)
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Tingkat Keparahan</label>
                  <div className="grid grid-cols-3 gap-2">
                    {(['rendah', 'sedang', 'tinggi'] as HotspotSeverity[]).map((sev) => (
                      <button
                        key={sev}
                        type="button"
                        onClick={() => setSeverity(sev)}
                        className={`py-2 rounded-xl text-xs font-bold border capitalize transition-colors ${
                          severity === sev
                            ? sev === 'tinggi'
                              ? 'bg-red-600 text-white border-red-600'
                              : sev === 'sedang'
                              ? 'bg-amber-500 text-white border-amber-500'
                              : 'bg-pine-700 text-white border-pine-700'
                            : 'bg-canvas text-slate-700 border-canvas-line hover:bg-pine-50'
                        }`}
                      >
                        {sev}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Keterangan Kondisi Lapangan</label>
                  <textarea
                    rows={4}
                    required
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Contoh: Terlihat kepulan asap putih pekat di sisi timur sabana arah angin ke barat..."
                    className="w-full rounded-xl border border-canvas-line px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-pine-600"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-2.5 rounded-xl bg-ember-600 hover:bg-ember-700 disabled:opacity-50 text-white font-bold text-sm transition-colors"
                >
                  {submitting ? 'Mengirim Laporan...' : 'Kirim Laporan ke Posko'}
                </button>
              </form>
            </div>

            {/* Compact Recent TRC Handling Feed */}
            <div className="mt-5 pt-4 border-t border-canvas-line">
              <h3 className="text-xs font-extrabold uppercase tracking-wide text-slate-600 flex items-center gap-1.5 mb-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-pine-600" /> Penanganan Regu TRC Terbaru
              </h3>
              <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                {historyLogs.slice(0, 5).map((log) => (
                  <div
                    key={log.id}
                    className="rounded-xl bg-canvas border border-canvas-line px-3 py-2 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <span className="font-mono font-bold text-slate-900">{log.hotspot.node.code}</span>{' '}
                      <span className="text-slate-600">→ {log.newStatus}</span>
                      <div className="text-[10px] text-slate-500 truncate">{log.actor.name}</div>
                    </div>
                    <span className="text-[10px] font-mono text-slate-500 shrink-0">
                      {new Date(log.createdAt).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>
                ))}
                {historyLogs.length === 0 && (
                  <p className="text-xs text-slate-400">Belum ada riwayat penanganan terbaru.</p>
                )}
              </div>
            </div>
          </section>
        </div>

        {/* Personal Reports Table */}
        <section className="bg-white rounded-2xl border border-canvas-line p-4 sm:p-5 shadow-sm min-w-0">
          <h2 className="text-base font-extrabold text-slate-900 mb-3">Riwayat Laporan Anda</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-canvas-line text-slate-500">
                  <th className="py-2 pr-3">Titik Pantau</th>
                  <th className="py-2 pr-3">Keparahan</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2 pr-3">Regu TRC</th>
                  <th className="py-2 pr-3">Keterangan</th>
                  <th className="py-2 pr-3">Waktu</th>
                  <th className="py-2 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-canvas-line">
                {myReports.map((rep) => {
                  const st = STATUS_LABEL[rep.status] ?? STATUS_LABEL.menunggu;
                  return (
                    <tr key={rep.id}>
                      <td className="py-2.5 pr-3 font-semibold text-slate-900 whitespace-nowrap">
                        {rep.node.code} — {rep.node.name}
                      </td>
                      <td className="py-2.5 pr-3 capitalize">{rep.severity}</td>
                      <td className="py-2.5 pr-3 whitespace-nowrap">
                        <span className={`px-2 py-0.5 rounded-full border text-[11px] font-semibold ${st.cls}`}>
                          {st.text}
                        </span>
                      </td>
                      <td className="py-2.5 pr-3 text-slate-600 whitespace-nowrap">
                        {rep.assignedResponder?.name ?? 'Belum ditugaskan'}
                      </td>
                      <td className="py-2.5 pr-3 text-slate-600 max-w-[220px] truncate">{rep.description}</td>
                      <td className="py-2.5 pr-3 text-slate-500 font-mono tabular-nums whitespace-nowrap">
                        {new Date(rep.createdAt).toLocaleString('id-ID', {
                          day: '2-digit',
                          month: 'short',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </td>
                      <td className="py-2.5 text-right whitespace-nowrap">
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
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-1">
          <span>SiagaKarhutla • Portal Warga &amp; Pendaki • Mode Simulasi Akademik</span>
          <span>Data Geospasial: UPT Tahura Raden Soerjo &amp; © OpenStreetMap contributors</span>
        </div>
      </footer>

      {/* Edit Waiting Report Modal */}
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
                <label className="block font-bold text-slate-700 mb-1">Keterangan Lapangan</label>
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
