import React, { useEffect, useState } from 'react';
import { Radio, Sparkles, ArrowRight, ShieldAlert } from 'lucide-react';
import { Logo } from '../components/Logo';
import { LoginMountainVisual } from '../components/LoginMountainVisual';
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

const ROLE_META: Record<
  UserRole,
  { label: string; shortLabel: string; desc: string; email: string; password: string }
> = {
  admin: {
    label: 'Admin Posko',
    shortLabel: 'Admin',
    desc: 'Peta taktis, verifikasi laporan, dan pengelolaan kawasan',
    email: 'admin@siagakarhutla.id',
    password: 'admin123',
  },
  responder: {
    label: 'Regu TRC',
    shortLabel: 'Regu TRC',
    desc: 'Tugas penanganan lapangan dan rute terpendek dari posko',
    email: 'trc.tretes@siagakarhutla.id',
    password: 'responder123',
  },
  reporter: {
    label: 'Warga / Pendaki',
    shortLabel: 'Warga',
    desc: 'Pantau kondisi jalur, cari jalur evakuasi, dan lapor titik api',
    email: 'reporter@siagakarhutla.id',
    password: 'reporter123',
  },
};

const TRC_POST_ACCOUNTS = [
  { code: 'TRT-00', label: 'Pos Tretes', email: 'trc.tretes@siagakarhutla.id' },
  { code: 'LWG-00', label: 'Pos Lawang', email: 'trc.lawang@siagakarhutla.id' },
  { code: 'SBR-00', label: 'Pos Sumberbrantas', email: 'trc.cangar@siagakarhutla.id' },
  { code: 'TMB-00', label: 'Pos Tambaksari', email: 'trc.tambaksari@siagakarhutla.id' },
];

export const LoginPage: React.FC = () => {
  const { login, register, sessionMessage, clearSessionMessage } = useAuth();
  const [selectedRole, setSelectedRole] = useState<UserRole>('admin');
  const [selectedTrcEmail, setSelectedTrcEmail] = useState(TRC_POST_ACCOUNTS[0].email);
  const [isRegister, setIsRegister] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [stats, setStats] = useState<PublicStats>({
    monitorNodes: 30,
    trailEdges: 31,
    activeResponders: 4,
    activeHotspots: 2,
    rolesCount: 3,
    telemetryStatus: 'Pemantauan Aktif',
  });

  useEffect(() => {
    fetch('/api/public/stats')
      .then((r) => r.json())
      .then((data) => {
        if (typeof data.monitorNodes === 'number') setStats(data);
      })
      .catch(() => {
        // Fallback stats already populated
      });
  }, []);

  const activeDemoEmail = selectedRole === 'responder' ? selectedTrcEmail : ROLE_META[selectedRole].email;
  const activeDemoPassword = ROLE_META[selectedRole].password;

  const handleAutofillDemo = (overrideEmail?: string) => {
    setIsRegister(false);
    setEmail(overrideEmail ?? activeDemoEmail);
    setPassword(activeDemoPassword);
    setError(null);
    clearSessionMessage();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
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
    <div className="min-h-screen relative bg-pine-950 text-white flex flex-col overflow-x-hidden">
      {/* Full-Bleed Animated Alpine SVG Backdrop */}
      <LoginMountainVisual />

      {/* Top Bar */}
      <header className="relative z-10 w-full max-w-6xl mx-auto px-5 sm:px-8 pt-6 flex items-center justify-between gap-3">
        <Logo size={36} variant="dark" subtitle="Tahura Raden Soerjo • Arjuno–Welirang" />
        <span className="hidden sm:inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 border border-white/15 text-emerald-300 text-xs font-semibold backdrop-blur-sm">
          <Radio className="w-3.5 h-3.5 animate-pulse" />
          Pemantauan Aktif • 4 Pintu Jalur
        </span>
      </header>

      {/* Main Stage: Natural top-to-bottom on Mobile; Asymmetric 7/5 side-by-side on Desktop */}
      <main className="relative z-10 flex-1 w-full max-w-6xl mx-auto px-5 sm:px-8 py-6 lg:py-12 grid lg:grid-cols-12 gap-7 lg:gap-12 items-center">
        {/* Left on Desktop, Top on Mobile: Editorial Narrative & Sleek Metric Strip */}
        <div className="lg:col-span-7 space-y-5 text-center lg:text-left">
          <div className="space-y-2.5 max-w-xl mx-auto lg:mx-0">
            <h1 className="text-2xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight leading-[1.15] text-white">
              Pantau Titik Api &amp; Arahkan Regu TRC Lebih Cepat
            </h1>
            <p className="text-xs sm:text-base text-pine-100/80 leading-relaxed">
              Pemantauan kondisi suhu dan asap pada {stats.monitorNodes} titik jalur pendakian Gunung
              Arjuno–Welirang, verifikasi laporan warga, serta penentuan rute respons dan evakuasi terpendek dari 4
              posko resmi.
            </p>
          </div>

          {/* Sleek Inline Metric Strip (keeps the full-bleed SVG mountain canvas breathing) */}
          <div className="inline-grid grid-cols-4 gap-x-5 sm:gap-x-7 gap-y-2 pt-3 border-t border-white/15 text-left">
            <div>
              <div className="text-xl sm:text-3xl font-extrabold font-mono tabular-nums text-white">
                {stats.monitorNodes}
              </div>
              <div className="text-[11px] sm:text-xs text-pine-200/75">Titik Pantau</div>
            </div>
            <div>
              <div className="text-xl sm:text-3xl font-extrabold font-mono tabular-nums text-white">
                {stats.trailEdges ?? 31}
              </div>
              <div className="text-[11px] sm:text-xs text-pine-200/75">Ruas Jalur</div>
            </div>
            <div>
              <div className="text-xl sm:text-3xl font-extrabold font-mono tabular-nums text-ember-200">
                {stats.activeResponders}
              </div>
              <div className="text-[11px] sm:text-xs text-pine-200/75">Posko TRC</div>
            </div>
            <div>
              <div className="text-xl sm:text-3xl font-extrabold font-mono tabular-nums text-emerald-300">
                {stats.activeHotspots}
              </div>
              <div className="text-[11px] sm:text-xs text-pine-200/75">Titik Aktif</div>
            </div>
          </div>
        </div>

        {/* Right on Desktop, Below Hero on Mobile: Elevated Crisp Login Card */}
        <div className="lg:col-span-5 w-full max-w-md mx-auto">
          <div className="bg-white text-slate-900 rounded-3xl border border-white/20 shadow-2xl shadow-black/40 p-6 sm:p-7">
            <h2 className="text-xl font-extrabold tracking-tight text-slate-900">
              {isRegister ? 'Daftar Akun Warga' : 'Masuk ke SiagaKarhutla'}
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              {isRegister
                ? 'Buat akun untuk melaporkan titik api dan memantau kondisi jalur.'
                : 'Pilih peran akses atau gunakan akun demo siap uji.'}
            </p>

            {sessionMessage && (
              <div className="mt-4 rounded-xl bg-amber-50 border border-amber-300 px-3.5 py-2.5 text-xs text-amber-900 font-medium flex items-start gap-2">
                <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <span>{sessionMessage}</span>
              </div>
            )}

            {!isRegister && (
              <div className="mt-5 space-y-2.5">
                {/* Compact 3-Role Segmented Switch */}
                <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-canvas border border-canvas-line">
                  {(['admin', 'responder', 'reporter'] as UserRole[]).map((role) => {
                    const active = selectedRole === role;
                    return (
                      <button
                        key={role}
                        type="button"
                        onClick={() => setSelectedRole(role)}
                        className={`py-2 px-2 rounded-lg text-xs font-bold transition-all ${
                          active
                            ? role === 'responder'
                              ? 'bg-ember-600 text-white shadow-sm'
                              : 'bg-pine-700 text-white shadow-sm'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {ROLE_META[role].shortLabel}
                      </button>
                    );
                  })}
                </div>

                <p className="text-[11px] text-slate-500 leading-snug px-0.5">{ROLE_META[selectedRole].desc}</p>

                {/* 4-Posko Specialization Picker when Regu TRC is selected */}
                {selectedRole === 'responder' && (
                  <div className="grid grid-cols-2 gap-1.5 pt-0.5">
                    {TRC_POST_ACCOUNTS.map((post) => {
                      const active = selectedTrcEmail === post.email;
                      return (
                        <button
                          key={post.code}
                          type="button"
                          onClick={() => {
                            setSelectedTrcEmail(post.email);
                            handleAutofillDemo(post.email);
                          }}
                          className={`text-left px-2.5 py-1.5 rounded-xl border text-[11px] transition-colors ${
                            active
                              ? 'border-ember-500 bg-ember-50 text-ember-800 font-bold'
                              : 'border-canvas-line bg-white hover:bg-canvas text-slate-700'
                          }`}
                        >
                          <div className="truncate">{post.label}</div>
                          <div className="font-mono text-[10px] opacity-75">{post.code}</div>
                        </button>
                      );
                    })}
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => handleAutofillDemo()}
                  className="w-full inline-flex items-center justify-center gap-2 py-2 px-3.5 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-300 text-amber-900 text-xs font-bold transition-colors"
                >
                  <Sparkles className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                  <span className="truncate">Isi akun demo ({activeDemoEmail})</span>
                </button>
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-5 space-y-3.5">
              {isRegister && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Nama Lengkap</label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Contoh: Budi Santoso"
                    className="w-full rounded-xl border border-canvas-line px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-pine-600"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Email</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="nama@siagakarhutla.id"
                  className="w-full rounded-xl border border-canvas-line px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-pine-600"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Kata Sandi</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-xl border border-canvas-line px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-pine-600"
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
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-pine-700 hover:bg-pine-800 disabled:opacity-50 text-white font-bold text-sm py-3 transition-colors"
              >
                {submitting ? 'Memproses...' : isRegister ? 'Daftar & Masuk' : 'Masuk ke Sistem'}
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>

            <div className="mt-4 text-center text-xs text-slate-500">
              {isRegister ? (
                <>
                  Sudah punya akun?{' '}
                  <button
                    type="button"
                    onClick={() => {
                      setIsRegister(false);
                      setError(null);
                    }}
                    className="font-bold text-pine-700 hover:underline"
                  >
                    Masuk di sini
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
                    className="font-bold text-pine-700 hover:underline"
                  >
                    Daftar akun pelapor
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      </main>

      {/* Subtle Attribution Footer */}
      <footer className="relative z-10 w-full max-w-6xl mx-auto px-5 sm:px-8 pb-5 pt-2 text-[11px] text-pine-200/60 flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-center sm:text-left">
        <span>SiagaKarhutla • Universitas Negeri Surabaya (UNESA) • Mode Simulasi Akademik</span>
        <span>Data Geospasial: UPT Tahura Raden Soerjo &amp; © OpenStreetMap contributors</span>
      </footer>
    </div>
  );
};
