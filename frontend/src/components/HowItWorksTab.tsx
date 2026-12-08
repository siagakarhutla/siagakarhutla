import React from 'react';
import { BookOpen, Cpu, Layers, GitBranch, Route as RouteIcon, ShieldCheck, Radio } from 'lucide-react';

const STEPS = [
  {
    num: '01',
    title: 'Inisialisasi & Hydration SQLite WAL',
    desc: 'Saat server Express menyala (PM2 fork mode, 1 proses tunggal), seluruh 13 wilayah, 30 node WGS84, 31 ruas jalan (beserta geometri polyline jalur OSM), antrean, dan riwayat dibangun ulang secara deterministik ke 6 struktur data di memori.',
    icon: ShieldCheck,
  },
  {
    num: '02',
    title: 'Pembacaan Telemetri Sensor Virtual & Laporan Warga',
    desc: 'Node virtual ESP32-WROOM-32 (DHT22 suhu & kelembapan udara, MQ-2/MQ-7 gas asap/CO, Capacitive Soil Moisture v1.2 kelembapan tanah, transmisi LoRa SX1278) atau laporan warga masuk ke backend melalui pola Write-Through (transaksi SQLite sukses terlebih dahulu).',
    icon: Cpu,
  },
  {
    num: '03',
    title: 'Antrean Verifikasi Adil (Queue FIFO O(1))',
    desc: 'Laporan baru masuk ke bagian REAR pada ReportQueue berbasis linked-node head/tail, sehingga verifikasi Admin selalu melayani urutan terdepan (FRONT) dalam waktu O(1).',
    icon: Radio,
  },
  {
    num: '04',
    title: 'Agregasi Wilayah & Prioritas (N-ary Tree + Rekursif)',
    desc: 'RegionTree 4 level (Provinsi → Kabupaten/Kota → Kecamatan → Blok/Posko) menjalankan fungsi rekursif untuk menjumlahkan titik api, mencari titik paling mendesak, dan melacak jalur DFS backtracking.',
    icon: GitBranch,
  },
  {
    num: '05',
    title: 'Perencanaan Rute & Simulasi Blokade (Graph + Min-Heap)',
    desc: 'RouteGraph (Adjacency List) membandingkan Dijkstra berbasis Binary Min-Heap (jarak fisik terpendek km), BFS (ruas tersedikit), dan DFS (jalur alternatif) serta mengalihkan rute saat ruas terblokir.',
    icon: RouteIcon,
  },
  {
    num: '06',
    title: 'Siklus Pemantauan Hotspot Melingkar & Riwayat Undo/Redo',
    desc: 'Titik api aktif masuk ke Doubly Circular Linked List untuk rotasi cek berkala Pusat Komando dua arah (terpisah dari pemadaman paralel 4 Regu TRC), sementara setiap perubahan status dicatat di linked-node Stack Undo/Redo.',
    icon: Layers,
  },
];

const BIG_O_TABLE = [
  {
    ds: '1. Stack (LIFO)',
    cls: 'ActivityUndoStack + LinkedStack',
    role: 'Riwayat perubahan status Admin/TRC dengan fitur Undo & Redo (Ctrl+Z).',
    complexity: 'push / pop / peek: O(1) waktu & ruang',
  },
  {
    ds: '2. Queue (FIFO)',
    cls: 'ReportQueue (head/tail linked-node)',
    role: 'Antrean verifikasi laporan warga/sensor secara adil tanpa Array.shift().',
    complexity: 'enqueue / dequeue / front: O(1) sejati',
  },
  {
    ds: '3. Doubly Circular Linked List',
    cls: 'CircularHotspotLinkedList',
    role: 'Daftar dinamis hotspot aktif & siklus pemantauan berkala Pusat Komando dua arah (next/prev).',
    complexity: 'insert, nextPatrol, prevPatrol: O(1); find/delete: O(n)',
  },
  {
    ds: '4. General N-ary Tree',
    cls: 'RegionTree + RegionTreeNode',
    role: 'Hierarki 4 level wilayah Tahura Raden Soerjo hingga 30 titik pantau.',
    complexity: 'Traversal & pencarian simpul: O(n)',
  },
  {
    ds: '5. Rekursif + Backtracking',
    cls: 'countActiveHotspots, findMostUrgentRecursive, searchPathRecursive',
    role: 'Agregasi postorder, pencarian prioritas mendesak, & jejak jalur DFS backtracking.',
    complexity: 'Waktu: O(n); Ruang call stack: O(h)',
  },
  {
    ds: '6. Weighted Graph + Binary Min-Heap',
    cls: 'RouteGraph + MinPriorityQueue',
    role: 'Optimasi rute TRC & evakuasi (Dijkstra, BFS, DFS, blokade jalan isBlocked).',
    complexity: 'Dijkstra: O((V + E) log V); BFS & DFS: O(V + E)',
  },
];

export const HowItWorksTab: React.FC = () => {
  return (
    <div className="space-y-6">
      <div className="bg-white rounded-2xl border border-slate-200 p-6">
        <div className="flex items-center gap-2 text-emerald-800 text-xs font-bold uppercase tracking-wider">
          <BookOpen className="w-4 h-4" /> Dokumentasi Arsitektur Aplikasi
        </div>
        <h2 className="mt-1 text-xl font-bold text-slate-900">
          Alur Kerja Sistem SiagaKarhutla (6 Langkah Menyeluruh)
        </h2>
        <p className="text-xs text-slate-600 mt-1">
          Prototipe sistem pendukung keputusan pemantauan hotspot dan simulasi optimasi rute berbasis data geospasial
          sekunder UPT Tahura Raden Soerjo (Lereng Gunung Arjuno–Welirang).
        </p>

        <div className="mt-5 grid md:grid-cols-2 lg:grid-cols-3 gap-4">
          {STEPS.map((s) => {
            const Icon = s.icon;
            return (
              <div key={s.num} className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs font-extrabold px-2 py-0.5 rounded bg-emerald-700 text-white">
                    LANGKAH {s.num}
                  </span>
                  <Icon className="w-4 h-4 text-emerald-700" />
                </div>
                <div className="font-bold text-sm text-slate-900">{s.title}</div>
                <p className="text-xs text-slate-600 leading-relaxed">{s.desc}</p>
              </div>
            );
          })}
        </div>
      </div>

      {/* Big-O Complexity Mapping Table */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6">
        <h3 className="text-base font-bold text-slate-900 mb-3">
          Pemetaan 6 Struktur Data Wajib, Implementasi Kelas, &amp; Kompleksitas Big-O
        </h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2.5 pr-4">Struktur Data</th>
                <th className="py-2.5 pr-4">Kelas / Fungsi Murni</th>
                <th className="py-2.5 pr-4">Peran di Sistem</th>
                <th className="py-2.5">Kompleksitas Big-O</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {BIG_O_TABLE.map((row) => (
                <tr key={row.ds}>
                  <td className="py-3 pr-4 font-bold text-slate-900">{row.ds}</td>
                  <td className="py-3 pr-4 font-mono text-[11px] text-emerald-800">{row.cls}</td>
                  <td className="py-3 pr-4 text-slate-700">{row.role}</td>
                  <td className="py-3 font-mono text-[11px] font-semibold text-slate-900">{row.complexity}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
