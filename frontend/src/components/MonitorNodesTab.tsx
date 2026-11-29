import React, { useMemo, useState } from 'react';
import { Search, MapPin, Cpu, Thermometer, Wind, Droplets, Sprout } from 'lucide-react';
import { MonitorNode, NodeVisualStatus } from '../types';

interface MonitorNodesTabProps {
  nodes: MonitorNode[];
  onJumpToMap: (nodeId: string) => void;
  onJumpToSim: (nodeId: string) => void;
}

export const MonitorNodesTab: React.FC<MonitorNodesTabProps> = ({
  nodes,
  onJumpToMap,
  onJumpToSim,
}) => {
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | NodeVisualStatus>('all');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return nodes.filter((n) => {
      const matchStatus = statusFilter === 'all' || n.visualStatus === statusFilter;
      const matchText =
        !q ||
        n.code.toLowerCase().includes(q) ||
        n.name.toLowerCase().includes(q) ||
        n.regionId.toLowerCase().includes(q);
      return matchStatus && matchText;
    });
  }, [nodes, query, statusFilter]);

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[240px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari kode (mis. LWG-03), nama pos, atau blok wilayah..."
            className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-300 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500"
          />
        </div>

        <div className="flex flex-wrap gap-1.5">
          {(['all', 'kebakaran', 'asap_tinggi', 'siaga', 'ditangani', 'aman'] as const).map((st) => (
            <button
              key={st}
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize ${
                statusFilter === st ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {st === 'all' ? `Semua (${nodes.length})` : st.replace('_', ' ')}
            </button>
          ))}
        </div>
      </div>

      <div className="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
        {filtered.map((n) => (
          <div
            key={n.id}
            className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col justify-between gap-3 hover:border-emerald-400 transition-colors"
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-xs font-extrabold text-slate-900">{n.code}</span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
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
              </div>
              <div className="mt-1 font-bold text-sm text-slate-900">{n.name}</div>
              <div className="text-[11px] text-slate-500 capitalize">
                {n.type.replace('_', ' ')} • {n.regionId}
              </div>

              <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                <div className="rounded-lg bg-slate-50 px-2.5 py-1.5 flex items-center gap-1.5">
                  <Thermometer className="w-3.5 h-3.5 text-red-500" />
                  <span className="font-semibold">{n.tempC}°C</span>
                </div>
                <div className="rounded-lg bg-slate-50 px-2.5 py-1.5 flex items-center gap-1.5">
                  <Wind className="w-3.5 h-3.5 text-amber-600" />
                  <span className="font-semibold">{n.smokePpm} ppm</span>
                </div>
                <div className="rounded-lg bg-slate-50 px-2.5 py-1.5 flex items-center gap-1.5">
                  <Droplets className="w-3.5 h-3.5 text-sky-600" />
                  <span className="font-semibold">Udara {n.humidityPct}%</span>
                </div>
                <div className="rounded-lg bg-slate-50 px-2.5 py-1.5 flex items-center gap-1.5">
                  <Sprout className="w-3.5 h-3.5 text-emerald-600" />
                  <span className="font-semibold">Tanah {n.soilMoisturePct}%</span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-100">
              <button
                onClick={() => onJumpToMap(n.id)}
                className="inline-flex items-center justify-center gap-1 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-[11px] font-bold"
              >
                <MapPin className="w-3.5 h-3.5" /> Fokus Peta
              </button>
              <button
                onClick={() => onJumpToSim(n.id)}
                className="inline-flex items-center justify-center gap-1 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-[11px] font-bold"
              >
                <Cpu className="w-3.5 h-3.5" /> Simulasi
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
