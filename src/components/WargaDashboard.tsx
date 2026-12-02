import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  AlertTriangle,
  Bell,
  Check,
  CheckCircle2,
  CreditCard,
  FileDown,
  FileText,
  Home,
  Info,
  KeyRound,
  LayoutDashboard,
  Loader2,
  LogOut,
  Megaphone,
  Menu,
  Phone,
  Receipt,
  Repeat,
  Upload,
  User,
  X,
  XCircle,
} from 'lucide-react';
import {
  NAMA_BULAN,
  apiRequest,
  formatRupiah,
  formatTanggalIndo,
  getNamaBulan,
} from '../lib/format';
import { exportKwitansiWargaPdf } from '../lib/exportReport';
import type { MetodePembayaran, WargaDashboardData } from '../types';
import { BrandMark } from './BrandMark';
import { ChangePasswordModal } from './ChangePasswordModal';
import { ProofViewerModal } from './ProofViewerModal';
import { StatusTag } from './StatusTag';
import { ThemeSwitch } from './ThemeSwitch';
import { WargaAutodebetView } from './WargaAutodebetView';
import { WargaPaymentCalendar } from './WargaPaymentCalendar';

interface WargaDashboardProps {
  token: string;
  onLogout: () => void;
}

type WargaTab = 'ringkasan' | 'upload' | 'autodebet' | 'riwayat';

export function WargaDashboard({ token, onLogout }: WargaDashboardProps) {
  const [data, setData] = useState<WargaDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<WargaTab>('ringkasan');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  // Modals & Notification Drawer
  const [notifOpen, setNotifOpen] = useState(false);
  const [markingRead, setMarkingRead] = useState(false);
  const [passwordModalOpen, setPasswordModalOpen] = useState(false);
  const [viewerProof, setViewerProof] = useState<{
    id: number;
    name: string;
    mime: string;
  } | null>(null);

  // Upload payment form state
  const now = new Date();
  const [bulan, setBulan] = useState<number>(now.getMonth() + 1);
  const [tahun, setTahun] = useState<number>(now.getFullYear());
  const [jumlahBayar, setJumlahBayar] = useState<string>('');
  const [tanggalTransfer, setTanggalTransfer] = useState<string>(
    now.toISOString().slice(0, 10)
  );
  const [metodePembayaran, setMetodePembayaran] =
    useState<MetodePembayaran>('Transfer Bank');
  const [catatanWarga, setCatatanWarga] = useState<string>('');
  const [buktiFile, setBuktiFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<WargaDashboardData>(
        '/api/warga/dashboard',
        {},
        token
      );
      setData(res);
      setJumlahBayar((prev) =>
        prev ? prev : String(res.tagihanBulanIni?.nominal ?? res.profil.nominal_bulanan)
      );
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Gagal memuat data dashboard warga.');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  function handleSelectPeriodToPay(targetBulan: number, targetTahun: number, nominal: number) {
    setBulan(targetBulan);
    setTahun(targetTahun);
    setJumlahBayar(String(nominal));
    setFormError(null);
    setFormSuccess(null);
    setNotifOpen(false);
    setActiveTab('upload');
  }

  async function handleMarkNotifRead(id: number) {
    setMarkingRead(true);
    try {
      await apiRequest(`/api/warga/notifikasi/${id}/baca`, { method: 'POST' }, token);
      await loadDashboard();
    } finally {
      setMarkingRead(false);
    }
  }

  async function handleMarkAllNotifRead() {
    setMarkingRead(true);
    try {
      await apiRequest('/api/warga/notifikasi/baca-semua', { method: 'POST' }, token);
      await loadDashboard();
    } finally {
      setMarkingRead(false);
    }
  }

  function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    setFormError(null);
    const file = e.target.files?.[0] ?? null;
    if (!file) {
      setBuktiFile(null);
      return;
    }
    const allowedExts = ['.jpg', '.jpeg', '.png', '.pdf'];
    const lowerName = file.name.toLowerCase();
    const hasValidExt = allowedExts.some((ext) => lowerName.endsWith(ext));
    if (!hasValidExt) {
      setFormError('Format bukti pembayaran harus JPG, JPEG, PNG, atau PDF.');
      e.target.value = '';
      setBuktiFile(null);
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setFormError('Ukuran file maksimal 5 MB.');
      e.target.value = '';
      setBuktiFile(null);
      return;
    }
    setBuktiFile(file);
  }

  async function handleUploadSubmit(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    setFormSuccess(null);

    if (!buktiFile) {
      setFormError('Silakan pilih file bukti transfer terlebih dahulu.');
      return;
    }
    const nominalNum = Number(jumlahBayar);
    if (!Number.isFinite(nominalNum) || nominalNum <= 0) {
      setFormError('Jumlah pembayaran tidak valid.');
      return;
    }

    const fd = new FormData();
    fd.append('bulan', String(bulan));
    fd.append('tahun', String(tahun));
    fd.append('jumlahBayar', String(Math.round(nominalNum)));
    fd.append('tanggalTransfer', tanggalTransfer);
    fd.append('metodePembayaran', metodePembayaran);
    fd.append('catatanWarga', catatanWarga.trim());
    fd.append('bukti', buktiFile);

    setSubmitting(true);
    try {
      const res = await apiRequest<{ message: string }>(
        '/api/warga/pembayaran',
        { method: 'POST', body: fd },
        token
      );
      setFormSuccess(res.message);
      setBuktiFile(null);
      setCatatanWarga('');
      await loadDashboard();
    } catch (err: unknown) {
      setFormError(err instanceof Error ? err.message : 'Gagal mengirim pembayaran.');
    } finally {
      setSubmitting(false);
    }
  }

  const navItems: Array<{ id: WargaTab; label: string; icon: typeof LayoutDashboard }> = [
    { id: 'ringkasan', label: 'Ringkasan & Tagihan', icon: LayoutDashboard },
    { id: 'upload', label: 'Upload Pembayaran', icon: Upload },
    { id: 'autodebet', label: 'Autodebet Bank', icon: Repeat },
    { id: 'riwayat', label: 'Riwayat Pembayaran', icon: Receipt },
  ];

  const lunasCount =
    data?.tagihanList.filter((t) => t.status === 'LUNAS').length ?? 0;

  const dueAlerts = data?.peringatanJatuhTempo ?? [];
  const notifList = data?.notifikasi ?? [];
  const unreadAdminCount = data?.jumlahNotifikasiBelumDibaca ?? 0;
  const totalAlertCount = dueAlerts.length + unreadAdminCount;
  const unreadAdminNotifs = notifList.filter((n) => n.dibaca === 0);

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col lg:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-[#0F294A] dark:bg-slate-900 dark:border-r dark:border-slate-800 text-white no-print">
        <div className="p-5 border-b border-white/10">
          <BrandMark settings={data?.settings ?? null} lightText />
        </div>

        <nav className="flex-1 p-4 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#15803D] text-white'
                    : 'text-slate-200 hover:bg-white/10 hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-white/10 space-y-2">
          <ThemeSwitch variant="sidebar" />
          <button
            type="button"
            onClick={() => setPasswordModalOpen(true)}
            className="w-full flex items-center gap-3 px-3.5 py-2 rounded-lg text-sm text-slate-200 hover:bg-white/10 hover:text-white transition-colors whitespace-nowrap"
          >
            <KeyRound className="w-4 h-4 shrink-0" />
            Ganti Password
          </button>
          <button
            type="button"
            onClick={onLogout}
            className="w-full flex items-center gap-3 px-3.5 py-2 rounded-lg text-sm text-rose-200 hover:bg-rose-500/20 hover:text-white transition-colors whitespace-nowrap"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            Keluar
          </button>
        </div>
      </aside>

      {/* Mobile Top Bar */}
      <header className="lg:hidden sticky top-0 z-30 bg-[#0F294A] dark:bg-slate-900 dark:border-b dark:border-slate-800 text-white px-4 py-3 flex items-center justify-between gap-3 no-print">
        <BrandMark settings={data?.settings ?? null} lightText compact />
        <div className="flex items-center gap-1.5 shrink-0">
          <ThemeSwitch variant="compact" />
          <button
            type="button"
            onClick={() => setNotifOpen(true)}
            className="relative p-2 rounded-lg hover:bg-white/10"
            aria-label="Notifikasi Tagihan dan Pembayaran"
          >
            <Bell className="w-5 h-5" />
            {totalAlertCount > 0 && (
              <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 flex items-center justify-center rounded-full bg-amber-400 text-[#0F294A] text-[10px] font-bold tabular-nums">
                {totalAlertCount}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setMobileNavOpen((prev) => !prev)}
            className="p-2 rounded-lg hover:bg-white/10"
            aria-label="Menu Navigasi"
          >
            {mobileNavOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </header>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div className="lg:hidden fixed inset-0 z-40 bg-slate-900/50 dark:bg-slate-950/75 no-print">
          <div className="w-72 max-w-[85vw] h-full bg-[#0F294A] dark:bg-slate-900 text-white flex flex-col">
            <div className="p-4 border-b border-white/10 flex items-center justify-between">
              <BrandMark settings={data?.settings ?? null} lightText compact />
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                className="p-1.5 rounded-lg hover:bg-white/10"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 p-4 space-y-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileNavOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                      active
                        ? 'bg-[#15803D] text-white'
                        : 'text-slate-200 hover:bg-white/10'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    {item.label}
                  </button>
                );
              })}
            </nav>
            <div className="p-4 border-t border-white/10 space-y-2">
              <ThemeSwitch variant="sidebar" />
              <button
                type="button"
                onClick={() => {
                  setMobileNavOpen(false);
                  setPasswordModalOpen(true);
                }}
                className="w-full flex items-center gap-3 px-3.5 py-2 rounded-lg text-sm text-slate-200 hover:bg-white/10"
              >
                <KeyRound className="w-4 h-4 shrink-0" />
                Ganti Password
              </button>
              <button
                type="button"
                onClick={onLogout}
                className="w-full flex items-center gap-3 px-3.5 py-2 rounded-lg text-sm text-rose-200 hover:bg-rose-500/20"
              >
                <LogOut className="w-4 h-4 shrink-0" />
                Keluar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1 lg:pl-64">
        {/* Desktop Top Header */}
        <div className="hidden lg:flex items-center justify-between gap-8 px-8 py-4 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 no-print">
          <div className="min-w-0">
            <h1 className="text-lg font-semibold text-slate-900 dark:text-slate-100 truncate">
              Portal Warga —{' '}
              {activeTab === 'ringkasan'
                ? 'Ringkasan & Tagihan IPL'
                : activeTab === 'upload'
                  ? 'Upload Bukti Pembayaran'
                  : activeTab === 'autodebet'
                    ? 'Pengaturan Autodebet Bulanan'
                    : 'Riwayat Pembayaran'}
            </h1>
            {data && (
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {data.profil.nama_pemilik} · Blok {data.profil.blok} No.{' '}
                {data.profil.nomor_rumah} · {data.profil.nomor_telepon}
              </p>
            )}
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <ThemeSwitch variant="header" />
            <button
              type="button"
              onClick={() => setNotifOpen(true)}
              className="relative inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Bell className="w-4 h-4 text-[#0F294A] dark:text-sky-400" />
              <span>Notifikasi</span>
              {totalAlertCount > 0 && (
                <span className="px-1.5 py-0.5 text-[11px] font-bold bg-amber-400 text-[#0F294A] rounded tabular-nums">
                  {totalAlertCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('upload')}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#15803D] hover:bg-[#166534] dark:bg-emerald-700 dark:hover:bg-emerald-600 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Upload className="w-3.5 h-3.5" />
              Bayar / Upload Bukti IPL
            </button>
          </div>
        </div>

        <div className="p-4 sm:p-6 lg:p-8 max-w-6xl mx-auto space-y-6">
          {loading ? (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 flex flex-col items-center justify-center gap-3 text-slate-500 dark:text-slate-400">
              <Loader2 className="w-6 h-6 animate-spin text-[#0F294A] dark:text-sky-400" />
              <p className="text-sm">Memuat informasi tagihan dan pembayaran Anda...</p>
            </div>
          ) : error ? (
            <div className="bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 rounded-xl p-5 flex items-center justify-between gap-4">
              <p className="text-sm">{error}</p>
              <button
                type="button"
                onClick={loadDashboard}
                className="px-3.5 py-2 text-xs font-semibold bg-white dark:bg-slate-800 border border-rose-300 dark:border-rose-700 rounded-lg hover:bg-rose-100 dark:hover:bg-slate-700 whitespace-nowrap"
              >
                Muat Ulang
              </button>
            </div>
          ) : data ? (
            <>
              {/* Resident Identity Strip */}
              <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  <div className="flex items-start gap-3">
                    <div className="p-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-[#0F294A] dark:text-sky-400 shrink-0">
                      <User className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs text-slate-500 dark:text-slate-400">Nama Pemilik Rumah</p>
                      <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate mt-0.5">
                        {data.profil.nama_pemilik}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-start gap-3">
                    <div className="p-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-[#0F294A] dark:text-sky-400 shrink-0">
                      <Home className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs text-slate-500 dark:text-slate-400">Blok & Nomor Rumah</p>
                      <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 mt-0.5 tabular-nums">
                        Blok {data.profil.blok} No. {data.profil.nomor_rumah}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-start gap-3">
                    <div className="p-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-[#0F294A] dark:text-sky-400 shrink-0">
                      <Phone className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs text-slate-500 dark:text-slate-400">Nomor Telepon</p>
                      <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 mt-0.5 tabular-nums">
                        {data.profil.nomor_telepon}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-start gap-3">
                    <div className="p-2 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-[#15803D] dark:text-emerald-400 shrink-0">
                      <CreditCard className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs text-slate-500 dark:text-slate-400">Tarif IPL Bulanan</p>
                      <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 mt-0.5 tabular-nums font-mono">
                        {formatRupiah(data.profil.nominal_bulanan)}
                      </p>
                    </div>
                  </div>
                </div>
              </section>

              {activeTab === 'ringkasan' && (
                <div className="space-y-6">
                  {/* Peringatan Jatuh Tempo & Pembaruan Status Admin */}
                  {(dueAlerts.length > 0 || unreadAdminNotifs.length > 0) && (
                    <section
                      aria-label="Peringatan dan Notifikasi"
                      className="space-y-2.5"
                    >
                      {dueAlerts.map((alert) => {
                        const isOverdue = alert.tipe === 'TERLAMBAT';
                        return (
                          <div
                            key={`due-${alert.tagihan_id}`}
                            className={`rounded-xl border p-4 flex flex-wrap items-center justify-between gap-3 ${
                              isOverdue
                                ? 'bg-rose-50 dark:bg-rose-950/45 border-rose-200 dark:border-rose-800 text-rose-950 dark:text-rose-100'
                                : 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800 text-amber-950 dark:text-amber-100'
                            }`}
                          >
                            <div className="flex items-start gap-3 min-w-0">
                              <AlertTriangle
                                className={`w-5 h-5 shrink-0 mt-0.5 ${
                                  isOverdue
                                    ? 'text-rose-600 dark:text-rose-400'
                                    : 'text-amber-600 dark:text-amber-400'
                                }`}
                              />
                              <div className="min-w-0">
                                <p className="text-sm font-semibold">
                                  {isOverdue
                                    ? `Tagihan IPL ${getNamaBulan(alert.bulan)} ${alert.tahun} Telah Jatuh Tempo (${alert.selisihHari} hari)`
                                    : alert.selisihHari === 0
                                      ? `Tagihan IPL ${getNamaBulan(alert.bulan)} ${alert.tahun} Jatuh Tempo Hari Ini`
                                      : `Tagihan IPL ${getNamaBulan(alert.bulan)} ${alert.tahun} Jatuh Tempo ${alert.selisihHari} Hari Lagi`}
                                </p>
                                <p className="text-xs opacity-90 mt-0.5 tabular-nums">
                                  Nominal: <span className="font-mono font-semibold">{formatRupiah(alert.nominal)}</span> · Batas waktu: {formatTanggalIndo(alert.jatuh_tempo)}.
                                </p>
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                handleSelectPeriodToPay(
                                  alert.bulan,
                                  alert.tahun,
                                  alert.nominal
                                )
                              }
                              className={`px-3.5 py-2 text-xs font-semibold text-white rounded-lg whitespace-nowrap shrink-0 transition-colors ${
                                isOverdue
                                  ? 'bg-rose-700 hover:bg-rose-800'
                                  : 'bg-[#0F294A] hover:bg-[#163864] dark:bg-sky-700 dark:hover:bg-sky-600'
                              }`}
                            >
                              {alert.status === 'DITOLAK' ? 'Upload Ulang Bukti' : 'Bayar Sekarang'}
                            </button>
                          </div>
                        );
                      })}

                      {unreadAdminNotifs.map((n) => {
                        const isApproved = n.tipe === 'DISETUJUI';
                        const isRejected = n.tipe === 'DITOLAK';
                        const isAnnouncement = n.tipe === 'PENGUMUMAN';
                        return (
                          <div
                            key={`notif-${n.id}`}
                            className={`rounded-xl border p-4 flex flex-wrap items-center justify-between gap-3 ${
                              isApproved
                                ? 'bg-emerald-50 dark:bg-emerald-950/45 border-emerald-200 dark:border-emerald-800 text-emerald-950 dark:text-emerald-100'
                                : isRejected
                                  ? 'bg-rose-50 dark:bg-rose-950/45 border-rose-200 dark:border-rose-800 text-rose-950 dark:text-rose-100'
                                  : isAnnouncement
                                    ? 'bg-sky-50 dark:bg-sky-950/45 border-sky-200 dark:border-sky-800 text-sky-950 dark:text-sky-100'
                                    : 'bg-slate-100 dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100'
                            }`}
                          >
                            <div className="flex items-start gap-3 min-w-0">
                              {isApproved ? (
                                <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                              ) : isRejected ? (
                                <XCircle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                              ) : isAnnouncement ? (
                                <Megaphone className="w-5 h-5 text-[#0F294A] dark:text-sky-400 shrink-0 mt-0.5" />
                              ) : (
                                <Info className="w-5 h-5 text-[#0F294A] dark:text-sky-400 shrink-0 mt-0.5" />
                              )}
                              <div className="min-w-0">
                                <p className="text-sm font-semibold">{n.judul}</p>
                                <p className="text-xs opacity-90 mt-0.5 leading-relaxed whitespace-pre-line">
                                  {n.pesan}
                                </p>
                              </div>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              {isRejected && (
                                <button
                                  type="button"
                                  onClick={() => setActiveTab('upload')}
                                  className="px-3 py-1.5 text-xs font-semibold text-white bg-rose-700 hover:bg-rose-800 rounded-lg whitespace-nowrap"
                                >
                                  Upload Ulang
                                </button>
                              )}
                              <button
                                type="button"
                                disabled={markingRead}
                                onClick={() => handleMarkNotifRead(n.id)}
                                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium bg-white/80 dark:bg-slate-900 hover:bg-white dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 rounded-lg whitespace-nowrap"
                              >
                                <Check className="w-3.5 h-3.5" />
                                Tandai Dibaca
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </section>
                  )}

                  {/* 3 KPI Summary Cards */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between gap-3">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                          Tagihan Bulan Berjalan ({getNamaBulan(data.currentPeriod.bulan)}{' '}
                          {data.currentPeriod.tahun})
                        </p>
                      </div>
                      <div className="flex items-end justify-between gap-3">
                        <p className="text-2xl font-bold text-slate-900 dark:text-slate-100 tabular-nums font-mono">
                          {formatRupiah(
                            data.tagihanBulanIni?.nominal ?? data.profil.nominal_bulanan
                          )}
                        </p>
                        <StatusTag
                          status={data.tagihanBulanIni?.status ?? 'BELUM_BAYAR'}
                        />
                      </div>
                      {(!data.tagihanBulanIni ||
                        data.tagihanBulanIni.status === 'BELUM_BAYAR' ||
                        data.tagihanBulanIni.status === 'DITOLAK') && (
                        <button
                          type="button"
                          onClick={() =>
                            handleSelectPeriodToPay(
                              data.currentPeriod.bulan,
                              data.currentPeriod.tahun,
                              data.tagihanBulanIni?.nominal ?? data.profil.nominal_bulanan
                            )
                          }
                          className="w-full py-2 px-3 text-xs font-semibold text-white bg-[#15803D] hover:bg-[#166534] dark:bg-emerald-700 dark:hover:bg-emerald-600 rounded-lg transition-colors"
                        >
                          Upload Bukti Pembayaran Bulan Ini
                        </button>
                      )}
                    </div>

                    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between gap-2">
                      <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                        Total Tagihan Belum Dibayar
                      </p>
                      <p
                        className={`text-2xl font-bold tabular-nums font-mono ${
                          data.totalBelumDibayar > 0
                            ? 'text-rose-700 dark:text-rose-400'
                            : 'text-emerald-700 dark:text-emerald-400'
                        }`}
                      >
                        {formatRupiah(data.totalBelumDibayar)}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {data.totalBelumDibayar > 0
                          ? 'Segera lakukan pembayaran & unggah bukti transfer.'
                          : 'Tidak ada tunggakan aktif saat ini.'}
                      </p>
                    </div>

                    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between gap-2">
                      <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                        Total Periode Lunas
                      </p>
                      <p className="text-2xl font-bold text-[#0F294A] dark:text-sky-300 tabular-nums font-mono">
                        {lunasCount} Bulan
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Pembayaran terverifikasi oleh pengurus perumahan.
                      </p>
                    </div>
                  </div>

                  {/* Payment Instructions Banner */}
                  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
                    <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      Informasi Rekening & Kanal Pembayaran IPL
                    </h2>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs text-slate-600 dark:text-slate-300">
                      <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700 space-y-1">
                        <p className="font-semibold text-slate-900 dark:text-slate-100">
                          Transfer Bank ({data.settings.nama_bank})
                        </p>
                        <p className="font-mono text-sm font-semibold text-[#0F294A] dark:text-sky-300 tabular-nums">
                          {data.settings.nomor_rekening}
                        </p>
                        <p>a.n. {data.settings.atas_nama_rekening}</p>
                      </div>
                      <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700 space-y-1">
                        <p className="font-semibold text-slate-900 dark:text-slate-100">QRIS & Tunai</p>
                        <p className="leading-relaxed">{data.settings.info_qris}</p>
                        <p className="text-slate-500 dark:text-slate-400">
                          Bantuan Admin: {data.settings.kontak_admin}
                        </p>
                      </div>
                    </div>

                    <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700 flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-start gap-2.5 min-w-0">
                        <Repeat
                          className={`w-4 h-4 shrink-0 mt-0.5 ${
                            data.autodebet?.settings?.aktif === 1
                              ? 'text-[#15803D] dark:text-emerald-400'
                              : 'text-[#0F294A] dark:text-sky-400'
                          }`}
                        />
                        <div className="text-xs">
                          <p className="font-semibold text-slate-900 dark:text-slate-100">
                            Autodebet Bulanan (Transfer Bank):{' '}
                            <span
                              className={
                                data.autodebet?.settings?.aktif === 1
                                  ? 'text-[#15803D] dark:text-emerald-400'
                                  : 'text-slate-500 dark:text-slate-400'
                              }
                            >
                              {data.autodebet?.settings?.aktif === 1 ? 'Aktif' : 'Belum Aktif'}
                            </span>
                          </p>
                          <p className="text-slate-600 dark:text-slate-400 mt-0.5">
                            {data.autodebet?.settings?.aktif === 1
                              ? `${data.autodebet.settings.nama_bank} (${data.autodebet.settings.nomor_rekening_masked}) · Otomatis setiap tanggal ${data.autodebet.settings.tanggal_debet}`
                              : 'Aktifkan autodebet untuk pembayaran IPL bulanan otomatis melalui transfer bank.'}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setActiveTab('autodebet')}
                        className="px-3.5 py-2 text-xs font-semibold text-[#0F294A] dark:text-sky-300 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-lg transition-colors whitespace-nowrap shrink-0"
                      >
                        {data.autodebet?.settings?.aktif === 1
                          ? 'Kelola Autodebet'
                          : 'Atur Autodebet'}
                      </button>
                    </div>
                  </div>

                  {/* Tagihan List Table */}
                  <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                    <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
                      <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        Daftar Tagihan IPL Rumah Anda
                      </h2>
                      <button
                        type="button"
                        onClick={() => setActiveTab('riwayat')}
                        className="text-xs font-semibold text-[#0F294A] dark:text-sky-300 hover:underline whitespace-nowrap"
                      >
                        Lihat Semua Riwayat Bukti
                      </button>
                    </div>
                    {data.tagihanList.length === 0 ? (
                      <div className="p-8 text-center space-y-3">
                        <p className="text-sm text-slate-600 dark:text-slate-400">
                          Belum ada tagihan tercatat untuk rumah Anda. Anda tetap dapat mengunggah pembayaran IPL untuk bulan berjalan.
                        </p>
                        <button
                          type="button"
                          onClick={() => setActiveTab('upload')}
                          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#15803D] hover:bg-[#166534] dark:bg-emerald-700 dark:hover:bg-emerald-600 rounded-lg"
                        >
                          <Upload className="w-3.5 h-3.5" />
                          Bayar IPL Sekarang
                        </button>
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                          <thead>
                            <tr className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-600 dark:text-slate-300">
                              <th className="py-3 px-4">Periode</th>
                              <th className="py-3 px-4">Jatuh Tempo</th>
                              <th className="py-3 px-4 text-right">Nominal</th>
                              <th className="py-3 px-4">Status</th>
                              <th className="py-3 px-4">Catatan Admin</th>
                              <th className="py-3 px-4 text-right">Aksi</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-sm">
                            {data.tagihanList.map((tagihan) => (
                              <tr key={tagihan.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                                <td className="py-3 px-4 font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                                  {getNamaBulan(tagihan.bulan)} {tagihan.tahun}
                                </td>
                                <td className="py-3 px-4 text-slate-600 dark:text-slate-300 tabular-nums whitespace-nowrap">
                                  {formatTanggalIndo(tagihan.jatuh_tempo)}
                                </td>
                                <td className="py-3 px-4 text-right font-mono font-medium text-slate-900 dark:text-slate-100 tabular-nums whitespace-nowrap">
                                  {formatRupiah(tagihan.nominal)}
                                </td>
                                <td className="py-3 px-4">
                                  <StatusTag status={tagihan.status} />
                                </td>
                                <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-400 max-w-xs">
                                  {tagihan.catatan_admin || '-'}
                                </td>
                                <td className="py-3 px-4 text-right whitespace-nowrap">
                                  {(tagihan.status === 'BELUM_BAYAR' ||
                                    tagihan.status === 'DITOLAK') && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleSelectPeriodToPay(
                                          tagihan.bulan,
                                          tagihan.tahun,
                                          tagihan.nominal
                                        )
                                      }
                                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#15803D] hover:bg-[#166534] dark:bg-emerald-700 dark:hover:bg-emerald-600 rounded-lg"
                                    >
                                      <Upload className="w-3.5 h-3.5" />
                                      {tagihan.status === 'DITOLAK'
                                        ? 'Upload Ulang'
                                        : 'Bayar'}
                                    </button>
                                  )}
                                  {tagihan.status === 'MENUNGGU_VERIFIKASI' && (
                                    <span className="text-xs text-slate-500 dark:text-slate-400">
                                      Sedang diperiksa admin
                                    </span>
                                  )}
                                  {tagihan.status === 'LUNAS' && (
                                    <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                                      Terbayar
                                    </span>
                                  )}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </section>

                  <WargaPaymentCalendar
                    tagihanList={data.tagihanList}
                    riwayatPembayaran={data.riwayatPembayaran}
                    currentPeriod={data.currentPeriod}
                    onSelectPeriodToPay={handleSelectPeriodToPay}
                    onViewProof={(proof) => setViewerProof(proof)}
                  />
                </div>
              )}

              {activeTab === 'upload' && (
                <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 max-w-2xl">
                  <div className="mb-5 pb-4 border-b border-slate-200 dark:border-slate-800">
                    <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                      Form Upload Bukti Pembayaran IPL
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                      Data pembayaran yang Anda kirim akan langsung masuk ke antrean verifikasi pengurus perumahan.
                    </p>
                  </div>

                  {formError && (
                    <div className="mb-4 p-3.5 text-xs text-rose-800 dark:text-rose-200 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 rounded-lg">
                      {formError}
                    </div>
                  )}
                  {formSuccess && (
                    <div className="mb-4 p-3.5 text-xs text-emerald-800 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 rounded-lg">
                      {formSuccess}
                    </div>
                  )}

                  <form onSubmit={handleUploadSubmit} className="space-y-4">
                    {/* Auto-filled Read-only Identity */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                          Nama Pemilik Rumah (Otomatis)
                        </label>
                        <input
                          type="text"
                          readOnly
                          value={data.profil.nama_pemilik}
                          className="w-full px-3.5 py-2.5 text-sm bg-slate-100 dark:bg-slate-800/70 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 rounded-lg cursor-not-allowed"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                          Blok & Nomor Rumah (Otomatis)
                        </label>
                        <input
                          type="text"
                          readOnly
                          value={`Blok ${data.profil.blok} No. ${data.profil.nomor_rumah}`}
                          className="w-full px-3.5 py-2.5 text-sm bg-slate-100 dark:bg-slate-800/70 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 rounded-lg cursor-not-allowed"
                        />
                      </div>
                    </div>

                    {/* Period */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                          Periode Bulan
                        </label>
                        <select
                          value={bulan}
                          onChange={(e) => setBulan(Number(e.target.value))}
                          className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F294A] dark:focus:ring-sky-500"
                        >
                          {NAMA_BULAN.map((nama, idx) => (
                            <option key={nama} value={idx + 1}>
                              {nama}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                          Periode Tahun
                        </label>
                        <select
                          value={tahun}
                          onChange={(e) => setTahun(Number(e.target.value))}
                          className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F294A] dark:focus:ring-sky-500"
                        >
                          {[now.getFullYear() - 1, now.getFullYear(), now.getFullYear() + 1].map(
                            (y) => (
                              <option key={y} value={y}>
                                {y}
                              </option>
                            )
                          )}
                        </select>
                      </div>
                    </div>

                    {/* Amount & Date */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                          Jumlah Pembayaran (Rp)
                        </label>
                        <input
                          type="number"
                          required
                          min={1000}
                          step={500}
                          value={jumlahBayar}
                          onChange={(e) => setJumlahBayar(e.target.value)}
                          className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F294A] dark:focus:ring-sky-500"
                          placeholder="250000"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                          Tanggal Transfer / Pembayaran
                        </label>
                        <input
                          type="date"
                          required
                          value={tanggalTransfer}
                          onChange={(e) => setTanggalTransfer(e.target.value)}
                          className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F294A] dark:focus:ring-sky-500"
                        />
                      </div>
                    </div>

                    {/* Method */}
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                        Metode Pembayaran
                      </label>
                      <div className="grid grid-cols-3 gap-2">
                        {(['Transfer Bank', 'QRIS', 'Tunai'] as MetodePembayaran[]).map(
                          (method) => (
                            <button
                              key={method}
                              type="button"
                              onClick={() => setMetodePembayaran(method)}
                              className={`py-2.5 px-3 text-xs font-medium rounded-lg border transition-colors ${
                                metodePembayaran === method
                                  ? 'bg-[#0F294A] dark:bg-sky-700 text-white border-[#0F294A] dark:border-sky-600'
                                  : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700'
                              }`}
                            >
                              {method}
                            </button>
                          )
                        )}
                      </div>
                    </div>

                    {/* File Upload */}
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                        Upload Bukti Transfer (JPG, JPEG, PNG, atau PDF · Maks. 5 MB)
                      </label>
                      <label className="flex flex-col items-center justify-center gap-2 p-5 border-2 border-dashed border-slate-300 dark:border-slate-700 rounded-xl bg-slate-50 dark:bg-slate-800/50 hover:bg-slate-100/70 dark:hover:bg-slate-800 cursor-pointer transition-colors">
                        <Upload className="w-6 h-6 text-[#0F294A] dark:text-sky-400" />
                        <span className="text-xs font-medium text-slate-700 dark:text-slate-200 text-center">
                          {buktiFile
                            ? `${buktiFile.name} (${(buktiFile.size / 1024).toFixed(0)} KB)`
                            : 'Klik untuk memilih file bukti transfer'}
                        </span>
                        <span className="text-[11px] text-slate-500 dark:text-slate-400">
                          Format diterima: .jpg, .jpeg, .png, .pdf
                        </span>
                        <input
                          type="file"
                          accept=".jpg,.jpeg,.png,.pdf,image/jpeg,image/png,application/pdf"
                          onChange={handleFileChange}
                          className="sr-only"
                        />
                      </label>
                    </div>

                    {/* Optional note */}
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                        Catatan Tambahan (Opsional)
                      </label>
                      <input
                        type="text"
                        value={catatanWarga}
                        onChange={(e) => setCatatanWarga(e.target.value)}
                        placeholder="Contoh: Transfer dari rekening a.n. istri"
                        className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F294A] dark:focus:ring-sky-500"
                      />
                    </div>

                    <div className="pt-2 flex items-center justify-end gap-3">
                      <button
                        type="button"
                        onClick={() => setActiveTab('ringkasan')}
                        className="px-4 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg"
                      >
                        Kembali
                      </button>
                      <button
                        type="submit"
                        disabled={submitting}
                        className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#15803D] hover:bg-[#166534] dark:bg-emerald-700 dark:hover:bg-emerald-600 rounded-lg transition-colors disabled:opacity-60"
                      >
                        {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                        Kirim Bukti Pembayaran
                      </button>
                    </div>
                  </form>
                </section>
              )}

              {activeTab === 'autodebet' && (
                <WargaAutodebetView
                  token={token}
                  profil={data.profil}
                  housingSettings={data.settings}
                  tagihanBulanIni={data.tagihanBulanIni}
                  currentPeriod={data.currentPeriod}
                  initialAutodebet={data.autodebet}
                  onUpdated={loadDashboard}
                />
              )}

              {activeTab === 'riwayat' && (
                <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                  <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
                    <div>
                      <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        Riwayat Pengajuan & Pembayaran IPL
                      </h2>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        Seluruh bukti transfer yang pernah Anda unggah beserta status verifikasi admin.
                      </p>
                    </div>
                  </div>

                  {data.riwayatPembayaran.length === 0 ? (
                    <div className="p-8 text-center space-y-3">
                      <p className="text-sm text-slate-600 dark:text-slate-400">
                        Belum ada riwayat pembayaran yang diunggah.
                      </p>
                      <button
                        type="button"
                        onClick={() => setActiveTab('upload')}
                        className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#15803D] hover:bg-[#166534] dark:bg-emerald-700 dark:hover:bg-emerald-600 rounded-lg"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        Upload Bukti Pertama
                      </button>
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-600 dark:text-slate-300">
                            <th className="py-3 px-4">Periode</th>
                            <th className="py-3 px-4">Tanggal Transfer</th>
                            <th className="py-3 px-4">Metode</th>
                            <th className="py-3 px-4 text-right">Jumlah</th>
                            <th className="py-3 px-4">Status</th>
                            <th className="py-3 px-4">Keterangan Verifikasi</th>
                            <th className="py-3 px-4 text-right">Dokumen</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-sm">
                          {data.riwayatPembayaran.map((item) => (
                            <tr key={item.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                              <td className="py-3 px-4 font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                                {getNamaBulan(item.bulan)} {item.tahun}
                              </td>
                              <td className="py-3 px-4 text-slate-600 dark:text-slate-300 tabular-nums whitespace-nowrap">
                                {formatTanggalIndo(item.tanggal_transfer)}
                              </td>
                              <td className="py-3 px-4 text-slate-700 dark:text-slate-300 whitespace-nowrap">
                                {item.metode_pembayaran}
                              </td>
                              <td className="py-3 px-4 text-right font-mono font-medium text-slate-900 dark:text-slate-100 tabular-nums whitespace-nowrap">
                                {formatRupiah(item.jumlah_bayar)}
                              </td>
                              <td className="py-3 px-4">
                                <StatusTag status={item.status} />
                              </td>
                              <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-400 max-w-xs">
                                {item.verifikasi_alasan
                                  ? item.verifikasi_alasan
                                  : item.status === 'LUNAS'
                                    ? `Disetujui oleh ${item.verifikasi_admin || 'Admin'}`
                                    : 'Menunggu pemeriksaan admin'}
                              </td>
                              <td className="py-3 px-4 text-right whitespace-nowrap">
                                <div className="inline-flex items-center gap-2">
                                  {item.bukti_id && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setViewerProof({
                                          id: item.bukti_id!,
                                          name: item.nama_file_asli || 'bukti',
                                          mime: item.mime_type || '',
                                        })
                                      }
                                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#0F294A] dark:text-sky-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg"
                                    >
                                      <FileText className="w-3.5 h-3.5" />
                                      Bukti
                                    </button>
                                  )}
                                  {item.status === 'LUNAS' && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        exportKwitansiWargaPdf(
                                          item,
                                          data.profil,
                                          data.settings
                                        )
                                      }
                                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 border border-emerald-200 dark:border-emerald-800 rounded-lg"
                                    >
                                      <FileDown className="w-3.5 h-3.5" />
                                      Kwitansi PDF
                                    </button>
                                  )}
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>
              )}
            </>
          ) : null}
        </div>
      </main>

      <ChangePasswordModal
        open={passwordModalOpen}
        token={token}
        onClose={() => setPasswordModalOpen(false)}
      />

      <ProofViewerModal
        buktiId={viewerProof?.id ?? null}
        fileName={viewerProof?.name ?? null}
        mimeType={viewerProof?.mime ?? null}
        token={token}
        onClose={() => setViewerProof(null)}
      />

      {/* Notification Center Drawer */}
      {notifOpen && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-slate-900/50 dark:bg-slate-950/75 no-print"
          role="dialog"
          aria-modal="true"
          aria-label="Pusat Notifikasi Warga"
        >
          <div className="w-full max-w-md bg-white dark:bg-slate-900 h-full border-l border-slate-200 dark:border-slate-800 flex flex-col shadow-xl">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Bell className="w-5 h-5 text-[#0F294A] dark:text-sky-400" />
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Notifikasi & Peringatan IPL
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {totalAlertCount > 0
                      ? `${totalAlertCount} pemberitahuan aktif`
                      : 'Semua pemberitahuan sudah terbaca'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setNotifOpen(false)}
                className="p-1.5 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg"
                aria-label="Tutup notifikasi"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {dueAlerts.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    Peringatan Jatuh Tempo Tagihan
                  </p>
                  {dueAlerts.map((alert) => {
                    const isOverdue = alert.tipe === 'TERLAMBAT';
                    return (
                      <div
                        key={`drawer-due-${alert.tagihan_id}`}
                        className={`p-3.5 rounded-xl border text-xs space-y-2 ${
                          isOverdue
                            ? 'bg-rose-50 dark:bg-rose-950/45 border-rose-200 dark:border-rose-800 text-rose-950 dark:text-rose-100'
                            : 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800 text-amber-950 dark:text-amber-100'
                        }`}
                      >
                        <div className="flex items-start gap-2.5">
                          <AlertTriangle
                            className={`w-4 h-4 shrink-0 mt-0.5 ${
                              isOverdue
                                ? 'text-rose-600 dark:text-rose-400'
                                : 'text-amber-600 dark:text-amber-400'
                            }`}
                          />
                          <div>
                            <p className="font-semibold">
                              {isOverdue
                                ? `Terlambat ${alert.selisihHari} hari — ${getNamaBulan(alert.bulan)} ${alert.tahun}`
                                : `Jatuh tempo ${formatTanggalIndo(alert.jatuh_tempo)} — ${getNamaBulan(alert.bulan)} ${alert.tahun}`}
                            </p>
                            <p className="opacity-90 mt-0.5 font-mono tabular-nums">
                              Tagihan: {formatRupiah(alert.nominal)}
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            handleSelectPeriodToPay(
                              alert.bulan,
                              alert.tahun,
                              alert.nominal
                            )
                          }
                          className="w-full py-1.5 px-3 text-xs font-semibold text-white bg-[#0F294A] hover:bg-[#163864] dark:bg-sky-700 dark:hover:bg-sky-600 rounded-lg"
                        >
                          Bayar Periode Ini
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}

              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    Pengumuman & Pembaruan Status Admin
                  </p>
                  {unreadAdminCount > 0 && (
                    <button
                      type="button"
                      disabled={markingRead}
                      onClick={handleMarkAllNotifRead}
                      className="text-xs font-semibold text-[#0F294A] dark:text-sky-300 hover:underline"
                    >
                      Tandai Semua Dibaca
                    </button>
                  )}
                </div>

                {notifList.length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400 border border-slate-200 dark:border-slate-800 rounded-xl bg-slate-50 dark:bg-slate-800/50">
                    Belum ada pengumuman atau pembaruan status dari admin.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {notifList.map((n) => {
                      const isApproved = n.tipe === 'DISETUJUI';
                      const isRejected = n.tipe === 'DITOLAK';
                      const isAnnouncement = n.tipe === 'PENGUMUMAN';
                      return (
                        <div
                          key={`drawer-notif-${n.id}`}
                          className={`p-3.5 rounded-xl border text-xs space-y-1.5 ${
                            n.dibaca === 0
                              ? isAnnouncement
                                ? 'bg-sky-50/70 dark:bg-sky-950/35 border-sky-200 dark:border-sky-800 shadow-xs'
                                : 'bg-white dark:bg-slate-800 border-[#0F294A]/30 dark:border-sky-700 shadow-xs'
                              : 'bg-slate-50 dark:bg-slate-800/40 border-slate-200 dark:border-slate-800 opacity-80'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-center gap-1.5 font-semibold text-slate-900 dark:text-slate-100">
                              {isApproved ? (
                                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                              ) : isRejected ? (
                                <XCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
                              ) : isAnnouncement ? (
                                <Megaphone className="w-4 h-4 text-[#0F294A] dark:text-sky-400 shrink-0" />
                              ) : (
                                <Info className="w-4 h-4 text-[#0F294A] dark:text-sky-400 shrink-0" />
                              )}
                              <span>{n.judul}</span>
                            </div>
                            {n.dibaca === 0 && (
                              <span className="text-[10px] font-semibold text-[#0F294A] dark:text-sky-200 bg-slate-100 dark:bg-slate-700 px-1.5 py-0.5 rounded shrink-0">
                                Baru
                              </span>
                            )}
                          </div>
                          <p className="text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-line">
                            {n.pesan}
                          </p>
                          <div className="flex items-center justify-between pt-1 text-[11px] text-slate-400 dark:text-slate-500">
                            <span>{formatTanggalIndo(n.created_at)}</span>
                            {n.dibaca === 0 && (
                              <button
                                type="button"
                                disabled={markingRead}
                                onClick={() => handleMarkNotifRead(n.id)}
                                className="font-semibold text-[#0F294A] dark:text-sky-300 hover:underline"
                              >
                                Tandai Dibaca
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
