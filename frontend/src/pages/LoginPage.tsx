import React, { useEffect, useState } from 'react';
import { ShieldAlert, Flame, Users, Radio, MapPin, Sparkles, ArrowRight } from 'lucide-react';
import { Logo } from '../components/Logo';
import { useAuth } from '../context/AuthContext';
import { UserRole } from '../types';

interface PublicStats {
  monitorNodes: number;
  trailEdges?: number;
  activeResponders: number;
  activeHotspots: number;
  rolesCount: number;
  telemetryStatus: string;
}

const DEMO_ACCOUNTS: Record<
  UserRole,
  { label: string; badge: string; desc: string; email: string; password: string; accent: string }
> = {
  admin: {
    label: 'Admin / Pusat Komando',
    badge: 'Command Center 5 Tab',
    desc: 'Peta Live, Simulasi ESP32, Inspektor 6 Struktur Data',
    email: 'admin@siagakarhutla.id',
    password: 'admin123',
    accent: 'border-emerald-600 bg-emerald-50/70 text-emerald-900',
  },
  responder: {
    label: 'Tim Reaksi Cepat (TRC)',
    badge: 'Lapangan & Rute',
    desc: 'Tugas penanganan, rute Dijkstra/BFS/DFS & pemantauan',
    email: 'responder@siagakarhutla.id',
    password: 'responder123',
    accent: 'border-orange-500 bg-orange-50/80 text-orange-950',
  },
  reporter: {
    label: 'Warga / Pelapor',
    badge: 'Pelaporan & Pantauan',
    desc: 'Lapor titik api, gauge kondisi & kalender riwayat',
    email: 'reporter@siagakarhutla.id',
    password: 'reporter123',
    accent: 'border-sky-600 bg-sky-50/70 text-sky-950',
  },
};

export const LoginPage: React.FC = () => {
  const { login, register, sessionMessage, clearSessionMessage } = useAuth();
  const [selectedRole, setSelectedRole] = useState<UserRole>('admin');
  const [isRegister, setIsRegister] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [stats, setStats] = useState<PublicStats>({
    monitorNodes: 30,
    trailEdges: 31,
    activeResponders: 3,
    activeHotspots: 3,
    rolesCount: 3,
    telemetryStatus: 'Aktif (ESP32 + DHT22 + MQ-2/7 + Soil Moisture + LoRa)',
  });

  useEffect(() => {
    fetch('/api/public/stats')
      .then((r) => r.json())
      .then((d: PublicStats) => setStats(d))
      .catch(() => {});
  }, []);

  const handleAutofillDemo = () => {
    const demo = DEMO_ACCOUNTS[selectedRole];
    setIsRegister(false);
    setEmail(demo.email);
    setPassword(demo.password);
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    clearSessionMessage();
    setSubmitting(true);
    try {
      if (isRegister) {
        await register(name, email, password);
      } else {
        await login(email, password);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal masuk ke sistem.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen grid lg:grid-cols-12 bg-slate-50">
      {/* Left Panel: Live System Overview */}
      <div className="lg:col-span-6 bg-gradient-to-br from-slate-950 via-emerald-950 to-slate-900 text-white p-8 lg:p-14 flex flex-col justify-between relative overflow-hidden">
        <div className="absolute -right-24 -top-24 w-96 h-96 rounded-full bg-emerald-500/10 blur-3xl pointer-events-none" />
        <div className="absolute -left-24 -bottom-24 w-96 h-96 rounded-full bg-orange-500/10 blur-3xl pointer-events-none" />

        <div className="relative z-10">
          <Logo size={44} variant="dark" subtitle="Kawasan Tahura Raden Soerjo • Arjuno–Welirang" />

          <div className="mt-10 max-w-xl">
            <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-400/30 text-emerald-300 text-xs font-semibold">
              <Radio className="w-3.5 h-3.5 animate-pulse" />
              Prototipe Sistem Pendukung Keputusan Karhutla • SDG 13 & SDG 15
            </span>
            <h1 className="mt-4 text-3xl lg:text-4xl font-bold tracking-tight leading-tight">
              Pemantauan Hotspot Real-Time &amp; Optimasi Rute Tim Reaksi Cepat
            </h1>
            <p className="mt-4 text-slate-300 text-sm lg:text-base leading-relaxed">
              Mengintegrasikan 6 struktur data murni (Stack Undo/Redo, Queue FIFO O(1), Doubly Circular
              Linked List Siklus Pemantauan, N-ary RegionTree, Rekursif Backtracking, dan Graf Dijkstra Min-Heap)
              pada jaringan {stats.monitorNodes} titik jalur pendakian Gunung Arjuno–Welirang.
            </p>
          </div>

          <div className="mt-10 grid grid-cols-2 gap-4 max-w-xl">
            <div className="rounded-xl bg-white/5 border border-white/10 p-4">
              <div className="flex items-center gap-2 text-emerald-300 text-xs font-medium">
                <MapPin className="w-4 h-4" /> Titik Pantau &amp; Posko
              </div>
              <div className="mt-1.5 text-2xl font-bold">{stats.monitorNodes} Node</div>
              <div className="text-xs text-slate-400">{stats.trailEdges ?? 31} ruas jalur berbobot (km)</div>
            </div>
            <div className="rounded-xl bg-white/5 border border-white/10 p-4">
              <div className="flex items-center gap-2 text-orange-300 text-xs font-medium">
                <Flame className="w-4 h-4" /> Regu TRC Aktif
              </div>
              <div className="mt-1.5 text-2xl font-bold">{stats.activeResponders} Regu</div>
              <div className="text-xs text-slate-400">{stats.activeHotspots} hotspot aktif/ditangani</div>
            </div>
            <div className="rounded-xl bg-white/5 border border-white/10 p-4">
              <div className="flex items-center gap-2 text-sky-300 text-xs font-medium">
                <Users className="w-4 h-4" /> Peran Pengguna
              </div>
              <div className="mt-1.5 text-2xl font-bold">{stats.rolesCount} Peran</div>
              <div className="text-xs text-slate-400">Admin, TRC Lapangan, Warga</div>
            </div>
            <div className="rounded-xl bg-white/5 border border-white/10 p-4">
              <div className="flex items-center gap-2 text-amber-300 text-xs font-medium">
                <ShieldAlert className="w-4 h-4" /> Status Telemetri
              </div>
              <div className="mt-1.5 text-sm font-semibold text-emerald-300">{stats.telemetryStatus}</div>
              <div className="text-xs text-slate-400">Sinkronisasi SQLite WAL</div>
            </div>
          </div>
        </div>

        <div className="relative z-10 mt-10 pt-6 border-t border-white/10 text-xs text-slate-400 flex flex-wrap justify-between gap-2">
          <span>S1 Pendidikan Teknologi Informasi — Universitas Negeri Surabaya (UNESA)</span>
          <span>Data Geospasial: UPT Tahura Raden Soerjo</span>
        </div>
      </div>

      {/* Right Panel: Role Picker & Login Form */}
      <div className="lg:col-span-6 flex items-center justify-center p-6 lg:p-12">
        <div className="w-full max-w-lg bg-white rounded-2xl shadow-sm border border-slate-200 p-6 sm:p-8">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h2 className="text-2xl font-bold text-slate-900">
                {isRegister ? 'Daftar Akun Warga' : 'Masuk ke SiagaKarhutla'}
              </h2>
              <p className="text-sm text-slate-500 mt-1">
                {isRegister
                  ? 'Buat akun pelapor untuk mengirim laporan titik api.'
                  : 'Pilih peran di bawah atau gunakan akun demo siap uji.'}
              </p>
            </div>
          </div>

          {sessionMessage && (
            <div className="mb-5 rounded-xl bg-amber-50 border border-amber-300 px-3.5 py-2.5 text-xs text-amber-900 font-medium flex items-start justify-between gap-2">
              <span>{sessionMessage}</span>
              <button
                type="button"
                onClick={clearSessionMessage}
                className="text-amber-700 hover:text-amber-950 font-semibold shrink-0"
                aria-label="Tutup pesan sesi"
              >
                ×
              </button>
            </div>
          )}

          {!isRegister && (
            <div className="mb-5">
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
                Pilih Peran Akses
              </label>
              <div className="grid grid-cols-1 gap-2.5">
                {(['admin', 'responder', 'reporter'] as UserRole[]).map((roleKey) => {
                  const item = DEMO_ACCOUNTS[roleKey];
                  const active = selectedRole === roleKey;
                  return (
                    <button
                      key={roleKey}
                      type="button"
                      onClick={() => setSelectedRole(roleKey)}
                      className={`text-left rounded-xl border-2 p-3 transition-all ${
                        active ? item.accent : 'border-slate-200 hover:border-slate-300 bg-white'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-sm">{item.label}</span>
                        <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-white/80 border border-slate-200 text-slate-700">
                          {item.badge}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 mt-1">{item.desc}</p>
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={handleAutofillDemo}
                className="mt-3 w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-300 text-amber-900 text-xs font-semibold transition-colors"
              >
                <Sparkles className="w-4 h-4 text-amber-600" />
                Isi akun demo untuk peran ini ({DEMO_ACCOUNTS[selectedRole].email})
              </button>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {isRegister && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Nama Lengkap</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Contoh: Budi Santoso"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Email</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="nama@siagakarhutla.id"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Kata Sandi</label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            {error && (
              <div className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs text-red-700 font-medium">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white font-semibold py-2.5 px-4 text-sm transition-colors"
            >
              {submitting ? 'Memproses...' : isRegister ? 'Daftar & Masuk' : 'Masuk ke Sistem'}
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          <div className="mt-5 pt-4 border-t border-slate-100 text-center text-xs text-slate-600">
            {isRegister ? (
              <>
                Sudah punya akun?{' '}
                <button
                  type="button"
                  onClick={() => {
                    setIsRegister(false);
                    setError(null);
                  }}
                  className="font-semibold text-emerald-700 hover:underline"
                >
                  Kembali ke halaman masuk
                </button>
              </>
            ) : (
              <>
                Warga baru ingin melapor?{' '}
                <button
                  type="button"
                  onClick={() => {
                    setIsRegister(true);
                    setError(null);
                  }}
                  className="font-semibold text-emerald-700 hover:underline"
                >
                  Daftar akun pelapor
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
