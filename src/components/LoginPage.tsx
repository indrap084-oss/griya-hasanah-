import { useState, type FormEvent } from 'react';
import {
  Building2,
  Eye,
  EyeOff,
  HelpCircle,
  Loader2,
  Lock,
  ShieldCheck,
  User,
  X,
} from 'lucide-react';
import { apiRequest, formatRupiah } from '../lib/format';
import type { AuthUser, HousingSettings } from '../types';
import { BrandMark } from './BrandMark';
import { ThemeSwitch } from './ThemeSwitch';

interface LoginPageProps {
  settings: HousingSettings | null;
  adminNeedsSetup: boolean;
  onLoginSuccess: (token: string, user: AuthUser) => void;
  onAdminSetupComplete: () => void;
}

export function LoginPage({
  settings,
  adminNeedsSetup,
  onLoginSuccess,
  onAdminSetupComplete,
}: LoginPageProps) {
  const [portalMode, setPortalMode] = useState<'warga' | 'admin'>(
    adminNeedsSetup ? 'admin' : 'warga'
  );
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // First-run admin claim state
  const [setupUsername, setSetupUsername] = useState('');
  const [setupNama, setSetupNama] = useState('');
  const [setupPassword, setSetupPassword] = useState('');
  const [setupConfirm, setSetupConfirm] = useState('');

  // Forgot password modal state
  const [forgotOpen, setForgotOpen] = useState(false);
  const [fpUsername, setFpUsername] = useState('');
  const [fpNama, setFpNama] = useState('');
  const [fpBlok, setFpBlok] = useState('');
  const [fpTelp, setFpTelp] = useState('');
  const [fpCatatan, setFpCatatan] = useState('');
  const [fpLoading, setFpLoading] = useState(false);
  const [fpError, setFpError] = useState<string | null>(null);
  const [fpSuccess, setFpSuccess] = useState<string | null>(null);

  async function handleLogin(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await apiRequest<{ token: string; user: AuthUser }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          role: portalMode,
          username: username.trim(),
          password,
        }),
      });
      onLoginSuccess(res.token, res.user);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Login gagal. Periksa kredensial Anda.');
    } finally {
      setLoading(false);
    }
  }

  async function handleAdminSetup(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (setupPassword.length < 4) {
      setError('Password admin minimal 4 karakter.');
      return;
    }
    if (setupPassword !== setupConfirm) {
      setError('Konfirmasi password admin tidak cocok.');
      return;
    }

    setLoading(true);
    try {
      const res = await apiRequest<{ token: string; user: AuthUser }>('/api/auth/setup-admin', {
        method: 'POST',
        body: JSON.stringify({
          username: setupUsername.trim(),
          namaLengkap: setupNama.trim(),
          password: setupPassword,
        }),
      });
      onAdminSetupComplete();
      onLoginSuccess(res.token, res.user);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Gagal mengaktifkan akun admin.');
    } finally {
      setLoading(false);
    }
  }

  async function handleForgotSubmit(e: FormEvent) {
    e.preventDefault();
    setFpError(null);
    setFpSuccess(null);
    setFpLoading(true);
    try {
      const res = await apiRequest<{ message: string }>('/api/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({
          username: fpUsername.trim(),
          namaPelapor: fpNama.trim(),
          blokRumah: fpBlok.trim(),
          nomorTelepon: fpTelp.trim(),
          catatan: fpCatatan.trim(),
        }),
      });
      setFpSuccess(res.message);
      setFpUsername('');
      setFpNama('');
      setFpBlok('');
      setFpTelp('');
      setFpCatatan('');
    } catch (err: unknown) {
      setFpError(err instanceof Error ? err.message : 'Gagal mengirim permintaan.');
    } finally {
      setFpLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col lg:flex-row">
      {/* Left Column: Residence Architectural Visual */}
      <div className="relative lg:w-[54%] bg-[#0F294A] text-white flex flex-col justify-between min-h-[260px] lg:min-h-screen overflow-hidden">
        <img
          src="/src/assets/images/perumahan_cluster_hero_1796022482565.jpg"
          alt={settings?.nama_perumahan || 'Kawasan Perumahan'}
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-55"
        />
        <div
          className="absolute inset-0 bg-gradient-to-t from-[#0F294A] via-[#0F294A]/70 to-[#0F294A]/45"
          aria-hidden="true"
        />

        <div className="relative z-10 p-6 sm:p-10 flex items-center justify-between gap-4">
          <BrandMark settings={settings} lightText />
          <div className="lg:hidden">
            <ThemeSwitch variant="compact" />
          </div>
        </div>

        <div className="relative z-10 p-6 sm:p-10 lg:pb-12 max-w-xl">
          <p className="text-xs font-medium tracking-wide text-emerald-300 mb-2">
            Layanan Digital Pengelolaan Lingkungan
          </p>
          <h1
            className="text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight text-white leading-tight mb-4"
            style={{ textWrap: 'balance' }}
          >
            Pembayaran IPL Perumahan Mudah, Transparan, dan Terverifikasi
          </h1>
          <p className="text-sm sm:text-base text-slate-200 leading-relaxed mb-6">
            {settings?.alamat_perumahan ||
              'Portal resmi warga dan pengurus untuk memantau tagihan bulanan, unggah bukti transfer, serta mengunduh kwitansi iuran lingkungan.'}
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-5 border-t border-white/15 text-xs">
            <div>
              <p className="text-slate-300">Tarif Dasar IPL</p>
              <p className="text-sm font-semibold text-white tabular-nums mt-0.5">
                {formatRupiah(settings?.nominal_ipl_default ?? 250000)} / bulan
              </p>
            </div>
            <div>
              <p className="text-slate-300">Rekening Kas</p>
              <p className="text-sm font-semibold text-white tabular-nums mt-0.5">
                {settings?.nama_bank || 'Bank BCA'} · {settings?.nomor_rekening || '-'}
              </p>
            </div>
            <div>
              <p className="text-slate-300">Kontak Pengurus</p>
              <p className="text-sm font-semibold text-white tabular-nums mt-0.5">
                {settings?.kontak_admin || '-'}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Right Column: Auth Form */}
      <div className="flex-1 flex flex-col justify-center px-5 py-8 sm:px-10 lg:px-14 bg-white dark:bg-slate-900">
        <div className="w-full max-w-md mx-auto">
          <div className="hidden lg:flex justify-end mb-5">
            <ThemeSwitch variant="header" />
          </div>

          {/* Segmented Portal Switcher */}
          <div
            className="grid grid-cols-2 gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg mb-7"
            role="tablist"
            aria-label="Pilih Portal Masuk"
          >
            <button
              type="button"
              role="tab"
              aria-selected={portalMode === 'warga'}
              onClick={() => {
                setPortalMode('warga');
                setError(null);
              }}
              className={`flex items-center justify-center gap-2 py-2.5 px-3 text-sm font-medium rounded-md transition-colors whitespace-nowrap ${
                portalMode === 'warga'
                  ? 'bg-white dark:bg-slate-900 text-[#0F294A] dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Building2 className="w-4 h-4 shrink-0" />
              Login Warga
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={portalMode === 'admin'}
              onClick={() => {
                setPortalMode('admin');
                setError(null);
              }}
              className={`flex items-center justify-center gap-2 py-2.5 px-3 text-sm font-medium rounded-md transition-colors whitespace-nowrap ${
                portalMode === 'admin'
                  ? 'bg-white dark:bg-slate-900 text-[#0F294A] dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <ShieldCheck className="w-4 h-4 shrink-0" />
              Login Admin
            </button>
          </div>

          {portalMode === 'admin' && adminNeedsSetup ? (
            <div>
              <div className="mb-6">
                <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">
                  Aktivasi Akun Admin Utama
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
                  Belum ada administrator terdaftar. Buat username dan password administrator pertama untuk mulai mengelola data warga dan tagihan IPL.
                </p>
              </div>

              {error && (
                <div className="mb-4 p-3 text-xs text-rose-800 dark:text-rose-200 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 rounded-lg">
                  {error}
                </div>
              )}

              <form onSubmit={handleAdminSetup} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Nama Lengkap Pengurus / Admin (Opsional)
                  </label>
                  <input
                    type="text"
                    value={setupNama}
                    onChange={(e) => setSetupNama(e.target.value)}
                    placeholder="Contoh: Pengurus Griya Hasanah"
                    className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F294A] dark:focus:ring-sky-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Username Admin
                  </label>
                  <input
                    type="text"
                    required
                    value={setupUsername}
                    onChange={(e) => setSetupUsername(e.target.value)}
                    placeholder="Masukkan username admin"
                    className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F294A] dark:focus:ring-sky-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Password (minimal 4 karakter)
                  </label>
                  <input
                    type="password"
                    required
                    value={setupPassword}
                    onChange={(e) => setSetupPassword(e.target.value)}
                    placeholder="Minimal 4 karakter"
                    className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F294A] dark:focus:ring-sky-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Konfirmasi Password
                  </label>
                  <input
                    type="password"
                    required
                    value={setupConfirm}
                    onChange={(e) => setSetupConfirm(e.target.value)}
                    placeholder="Ulangi password"
                    className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F294A] dark:focus:ring-sky-500"
                  />
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-semibold text-white bg-[#15803D] hover:bg-[#166534] dark:bg-emerald-700 dark:hover:bg-emerald-600 rounded-lg transition-colors disabled:opacity-60"
                >
                  {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                  Aktifkan Akun Admin & Masuk
                </button>
              </form>
            </div>
          ) : (
            <div>
              <div className="mb-6">
                <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">
                  {portalMode === 'warga' ? 'Masuk ke Portal Warga' : 'Masuk ke Dashboard Admin'}
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
                  {portalMode === 'warga'
                    ? 'Gunakan username dan password yang diberikan oleh pengurus perumahan.'
                    : 'Akses khusus pengurus untuk verifikasi pembayaran, kelola warga, dan laporan keuangan.'}
                </p>
              </div>

              {error && (
                <div className="mb-4 p-3 text-xs text-rose-800 dark:text-rose-200 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 rounded-lg">
                  {error}
                </div>
              )}

              <form onSubmit={handleLogin} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Username
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      required
                      autoComplete="username"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder={portalMode === 'warga' ? 'Masukkan username warga' : 'Masukkan username admin'}
                      className="w-full pl-10 pr-3.5 py-2.5 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F294A] dark:focus:ring-sky-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Password
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Masukkan password"
                      className="w-full pl-10 pr-10 py-2.5 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F294A] dark:focus:ring-sky-500"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 p-1"
                      aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className={`w-full flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-semibold text-white rounded-lg transition-colors disabled:opacity-60 ${
                    portalMode === 'warga'
                      ? 'bg-[#15803D] hover:bg-[#166534] dark:bg-emerald-700 dark:hover:bg-emerald-600'
                      : 'bg-[#0F294A] hover:bg-[#163864] dark:bg-sky-700 dark:hover:bg-sky-600'
                  }`}
                >
                  {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                  {portalMode === 'warga' ? 'Masuk ke Akun Warga' : 'Masuk sebagai Admin'}
                </button>
              </form>

              {portalMode === 'warga' && (
                <div className="mt-6 pt-5 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    Lupa password akun Anda?
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setForgotOpen(true);
                      setFpError(null);
                      setFpSuccess(null);
                    }}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F294A] dark:text-sky-300 hover:underline whitespace-nowrap shrink-0"
                  >
                    <HelpCircle className="w-3.5 h-3.5" />
                    Bantuan Reset via Admin
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Forgot Password Modal */}
      {forgotOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 dark:bg-slate-950/75 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 w-full max-w-md overflow-hidden shadow-xl">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Bantuan Lupa Password Warga
              </h3>
              <button
                type="button"
                onClick={() => setForgotOpen(false)}
                className="p-1.5 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg"
                aria-label="Tutup"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleForgotSubmit} className="p-5 space-y-3.5">
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                Kirim permintaan reset password ke Admin Perumahan atau hubungi langsung{' '}
                <span className="font-semibold text-slate-900 dark:text-slate-100">
                  {settings?.kontak_admin || 'Sekretariat Perumahan'}
                </span>
                .
              </p>

              {fpError && (
                <div className="p-3 text-xs text-rose-800 dark:text-rose-200 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 rounded-lg">
                  {fpError}
                </div>
              )}
              {fpSuccess && (
                <div className="p-3 text-xs text-emerald-800 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 rounded-lg">
                  {fpSuccess}
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Username Akun Warga
                </label>
                <input
                  type="text"
                  required
                  value={fpUsername}
                  onChange={(e) => setFpUsername(e.target.value)}
                  placeholder="Contoh: blok_a12"
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F294A] dark:focus:ring-sky-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Nama Pemilik
                  </label>
                  <input
                    type="text"
                    required
                    value={fpNama}
                    onChange={(e) => setFpNama(e.target.value)}
                    placeholder="Nama lengkap"
                    className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F294A] dark:focus:ring-sky-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Blok & No. Rumah
                  </label>
                  <input
                    type="text"
                    required
                    value={fpBlok}
                    onChange={(e) => setFpBlok(e.target.value)}
                    placeholder="Contoh: A / 12"
                    className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F294A] dark:focus:ring-sky-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Nomor Telepon / WhatsApp Aktif
                </label>
                <input
                  type="tel"
                  required
                  value={fpTelp}
                  onChange={(e) => setFpTelp(e.target.value)}
                  placeholder="08xxxxxxxxxx"
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F294A] dark:focus:ring-sky-500"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Catatan (Opsional)
                </label>
                <input
                  type="text"
                  value={fpCatatan}
                  onChange={(e) => setFpCatatan(e.target.value)}
                  placeholder="Keterangan tambahan"
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F294A] dark:focus:ring-sky-500"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setForgotOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg"
                >
                  Tutup
                </button>
                <button
                  type="submit"
                  disabled={fpLoading}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0F294A] hover:bg-[#163864] dark:bg-sky-700 dark:hover:bg-sky-600 rounded-lg disabled:opacity-60"
                >
                  {fpLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  Kirim Permintaan ke Admin
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
