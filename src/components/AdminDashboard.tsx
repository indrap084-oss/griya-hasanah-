import { useCallback, useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  BarChart3,
  BellRing,
  CalendarCheck2,
  Check,
  Clock,
  DatabaseBackup,
  Download,
  Edit3,
  FileCode2,
  FileText,
  History,
  KeyRound,
  LayoutDashboard,
  Loader2,
  LogOut,
  Menu,
  Plus,
  Receipt,
  Search,
  Settings,
  ShieldAlert,
  Trash2,
  Upload,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import {
  NAMA_BULAN,
  apiRequest,
  formatRupiah,
  formatTanggalIndo,
  getNamaBulan,
} from '../lib/format';
import type {
  AdminOverviewData,
  AuthUser,
  HousingSettings,
  PembayaranItem,
  ResetRequestItem,
  TagihanItem,
  TagihanStatus,
  WargaAccountItem,
} from '../types';
import { AdminBlokParticipationChart, type PartisipasiScope } from './AdminBlokParticipationChart';
import { AdminLaporanView } from './AdminLaporanView';
import { AdminPengingatView } from './AdminPengingatView';
import { BrandMark } from './BrandMark';
import { ChangePasswordModal } from './ChangePasswordModal';
import { ProofViewerModal } from './ProofViewerModal';
import { StatusTag } from './StatusTag';
import { ThemeSwitch } from './ThemeSwitch';

interface AdminDashboardProps {
  token: string;
  user: AuthUser;
  settings: HousingSettings;
  onSettingsUpdated: (next: HousingSettings) => void;
  onLogout: () => void;
}

type AdminTab =
  | 'overview'
  | 'verifikasi'
  | 'warga'
  | 'tagihan'
  | 'pengingat'
  | 'laporan'
  | 'pengaturan';

export function AdminDashboard({
  token,
  user,
  settings,
  onSettingsUpdated,
  onLogout,
}: AdminDashboardProps) {
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [logoVersion, setLogoVersion] = useState(0);

  // Global feedback toast/banner
  const [banner, setBanner] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Overview state
  const [overview, setOverview] = useState<AdminOverviewData | null>(null);
  const [overviewLoading, setOverviewLoading] = useState(true);
  const [partisipasiScope, setPartisipasiScope] = useState<PartisipasiScope>('bulan_ini');
  const partisipasiScopeRef = useRef<PartisipasiScope>('bulan_ini');
  const [partisipasiLoading, setPartisipasiLoading] = useState(false);

  // Verifikasi state
  const [pembayaranList, setPembayaranList] = useState<PembayaranItem[]>([]);
  const [pembayaranLoading, setPembayaranLoading] = useState(false);
  const [vStatusFilter, setVStatusFilter] = useState<string>('SEMUA');
  const [rejectTarget, setRejectTarget] = useState<PembayaranItem | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [verifyingId, setVerifyingId] = useState<number | null>(null);
  const [detailTarget, setDetailTarget] = useState<PembayaranItem | null>(null);

  // Warga state
  const [wargaList, setWargaList] = useState<WargaAccountItem[]>([]);
  const [wargaLoading, setWargaLoading] = useState(false);
  const [wargaSearch, setWargaSearch] = useState('');
  const [wargaBlokFilter, setWargaBlokFilter] = useState<string>('SEMUA');
  const [wargaTunggakanFilter, setWargaTunggakanFilter] = useState<'SEMUA' | 'TUNGGAKAN' | 'LUNAS'>('SEMUA');
  const [wargaAkunFilter, setWargaAkunFilter] = useState<'SEMUA' | 'AKTIF' | 'NONAKTIF'>('SEMUA');
  const [resetRequests, setResetRequests] = useState<ResetRequestItem[]>([]);

  // Warga Modal (Add / Edit)
  const [wargaModalOpen, setWargaModalOpen] = useState(false);
  const [editingWarga, setEditingWarga] = useState<WargaAccountItem | null>(null);
  const [wNama, setWNama] = useState('');
  const [wTelp, setWTelp] = useState('');
  const [wEmail, setWEmail] = useState('');
  const [wBlok, setWBlok] = useState('');
  const [wNoRumah, setWNoRumah] = useState('');
  const [wTipe, setWTipe] = useState('Standar');
  const [wStatusHuni, setWStatusHuni] = useState('Dihuni');
  const [wNominalKhusus, setWNominalKhusus] = useState('');
  const [wUsername, setWUsername] = useState('');
  const [wPassword, setWPassword] = useState('');
  const [wStatusAktif, setWStatusAktif] = useState(true);
  const [wAutoBill, setWAutoBill] = useState(true);
  const [wSaving, setWSaving] = useState(false);

  // House history modal
  const [historyModal, setHistoryModal] = useState<{
    rumah: Record<string, unknown>;
    tagihan: TagihanItem[];
    pembayaran: PembayaranItem[];
  } | null>(null);

  // Resolve reset request modal
  const [resolveTicket, setResolveTicket] = useState<ResetRequestItem | null>(null);
  const [resolveNewPass, setResolveNewPass] = useState('');
  const [resolving, setResolving] = useState(false);

  // Tagihan state
  const now = new Date();
  const [tagihanList, setTagihanList] = useState<TagihanItem[]>([]);
  const [tagihanBlocks, setTagihanBlocks] = useState<string[]>([]);
  const [tagihanLoading, setTagihanLoading] = useState(false);
  const [tFilterBulan, setTFilterBulan] = useState<string>(String(now.getMonth() + 1));
  const [tFilterTahun, setTFilterTahun] = useState<string>(String(now.getFullYear()));
  const [tFilterBlok, setTFilterBlok] = useState<string>('SEMUA');
  const [tFilterStatus, setTFilterStatus] = useState<string>('SEMUA');

  // Generate monthly bills state
  const [genBulan, setGenBulan] = useState<number>(now.getMonth() + 1);
  const [genTahun, setGenTahun] = useState<number>(now.getFullYear());
  const [genJatuhTempo, setGenJatuhTempo] = useState<string>(
    `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-10`
  );
  const [genNominal, setGenNominal] = useState<string>('');
  const [genLoading, setGenLoading] = useState(false);

  // Edit single bill modal
  const [editTagihan, setEditTagihan] = useState<TagihanItem | null>(null);
  const [editTNominal, setEditTNominal] = useState('');
  const [editTJatuhTempo, setEditTJatuhTempo] = useState('');
  const [editTStatus, setEditTStatus] = useState<TagihanStatus>('BELUM_BAYAR');
  const [editTCatatan, setEditTCatatan] = useState('');

  // Settings state
  const [sNama, setSNama] = useState(settings.nama_perumahan);
  const [sAlamat, setSAlamat] = useState(settings.alamat_perumahan);
  const [sNominal, setSNominal] = useState(String(settings.nominal_ipl_default));
  const [sBank, setSBank] = useState(settings.nama_bank);
  const [sRek, setSRek] = useState(settings.nomor_rekening);
  const [sAtasNama, setSAtasNama] = useState(settings.atas_nama_rekening);
  const [sQris, setSQris] = useState(settings.info_qris);
  const [sKontak, setSKontak] = useState(settings.kontak_admin);
  const [sSaving, setSSaving] = useState(false);
  const [logoUploading, setLogoUploading] = useState(false);
  const [backupLoading, setBackupLoading] = useState<'sqlite' | 'json' | 'sql' | null>(null);

  // Modals
  const [passwordModalOpen, setPasswordModalOpen] = useState(false);
  const [viewerProof, setViewerProof] = useState<{
    id: number;
    name: string;
    mime: string;
  } | null>(null);

  const loadOverview = useCallback(
    async (scopeOverride?: PartisipasiScope, chartOnly = false) => {
      const targetScope = scopeOverride ?? partisipasiScopeRef.current;
      if (chartOnly) {
        setPartisipasiLoading(true);
      } else {
        setOverviewLoading(true);
      }
      try {
        const res = await apiRequest<AdminOverviewData>(
          `/api/admin/overview?partisipasiPeriode=${targetScope}`,
          {},
          token
        );
        setOverview(res);
      } catch (err: unknown) {
        setBanner({
          type: 'err',
          text: err instanceof Error ? err.message : 'Gagal memuat ringkasan.',
        });
      } finally {
        setOverviewLoading(false);
        setPartisipasiLoading(false);
      }
    },
    [token]
  );

  const handlePartisipasiScopeChange = useCallback(
    (nextScope: PartisipasiScope) => {
      partisipasiScopeRef.current = nextScope;
      setPartisipasiScope(nextScope);
      loadOverview(nextScope, true);
    },
    [loadOverview]
  );

  const loadPembayaran = useCallback(async () => {
    setPembayaranLoading(true);
    try {
      const qs = new URLSearchParams({ status: vStatusFilter });
      const res = await apiRequest<{ items: PembayaranItem[] }>(
        `/api/admin/pembayaran?${qs.toString()}`,
        {},
        token
      );
      setPembayaranList(res.items);
    } catch (err: unknown) {
      setBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal memuat data pembayaran.',
      });
    } finally {
      setPembayaranLoading(false);
    }
  }, [token, vStatusFilter]);

  const loadWarga = useCallback(async () => {
    setWargaLoading(true);
    try {
      const [wRes, rRes] = await Promise.all([
        apiRequest<{ items: WargaAccountItem[] }>('/api/admin/warga', {}, token),
        apiRequest<{ items: ResetRequestItem[] }>('/api/admin/reset-requests', {}, token),
      ]);
      setWargaList(wRes.items);
      setResetRequests(rRes.items);
    } catch (err: unknown) {
      setBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal memuat data warga.',
      });
    } finally {
      setWargaLoading(false);
    }
  }, [token]);

  const loadTagihan = useCallback(async () => {
    setTagihanLoading(true);
    try {
      const qs = new URLSearchParams({
        bulan: tFilterBulan,
        tahun: tFilterTahun,
        blok: tFilterBlok,
        status: tFilterStatus,
      });
      const res = await apiRequest<{ items: TagihanItem[]; blocks: string[] }>(
        `/api/admin/tagihan?${qs.toString()}`,
        {},
        token
      );
      setTagihanList(res.items);
      setTagihanBlocks(res.blocks);
    } catch (err: unknown) {
      setBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal memuat daftar tagihan.',
      });
    } finally {
      setTagihanLoading(false);
    }
  }, [token, tFilterBulan, tFilterTahun, tFilterBlok, tFilterStatus]);

  useEffect(() => {
    if (activeTab === 'overview') loadOverview();
    if (activeTab === 'verifikasi') loadPembayaran();
    if (activeTab === 'warga') loadWarga();
    if (activeTab === 'tagihan') loadTagihan();
  }, [activeTab, loadOverview, loadPembayaran, loadWarga, loadTagihan]);

  async function handleApprovePayment(pembayaranId: number) {
    setVerifyingId(pembayaranId);
    setBanner(null);
    try {
      const res = await apiRequest<{ message: string }>(
        `/api/admin/pembayaran/${pembayaranId}/verifikasi`,
        {
          method: 'POST',
          body: JSON.stringify({ keputusan: 'DITERIMA' }),
        },
        token
      );
      setBanner({ type: 'ok', text: res.message });
      setDetailTarget(null);
      await Promise.all([loadOverview(), loadPembayaran()]);
    } catch (err: unknown) {
      setBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal menyetujui pembayaran.',
      });
    } finally {
      setVerifyingId(null);
    }
  }

  async function handleRejectSubmit(e: FormEvent) {
    e.preventDefault();
    if (!rejectTarget) return;
    setVerifyingId(rejectTarget.id);
    setBanner(null);
    try {
      const res = await apiRequest<{ message: string }>(
        `/api/admin/pembayaran/${rejectTarget.id}/verifikasi`,
        {
          method: 'POST',
          body: JSON.stringify({ keputusan: 'DITOLAK', alasan: rejectReason.trim() }),
        },
        token
      );
      setBanner({ type: 'ok', text: res.message });
      setRejectTarget(null);
      setRejectReason('');
      setDetailTarget(null);
      await Promise.all([loadOverview(), loadPembayaran()]);
    } catch (err: unknown) {
      setBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal menolak pembayaran.',
      });
    } finally {
      setVerifyingId(null);
    }
  }

  function openAddWargaModal() {
    setEditingWarga(null);
    setWNama('');
    setWTelp('');
    setWEmail('');
    setWBlok('');
    setWNoRumah('');
    setWTipe('Standar');
    setWStatusHuni('Dihuni');
    setWNominalKhusus('');
    setWUsername('');
    setWPassword('');
    setWStatusAktif(true);
    setWAutoBill(true);
    setWargaModalOpen(true);
  }

  function openEditWargaModal(w: WargaAccountItem) {
    setEditingWarga(w);
    setWNama(w.nama_pemilik);
    setWTelp(w.nomor_telepon);
    setWEmail(w.email || '');
    setWBlok(w.blok);
    setWNoRumah(w.nomor_rumah);
    setWTipe(w.tipe_rumah);
    setWStatusHuni(w.status_huni);
    setWNominalKhusus(w.nominal_ipl_khusus ? String(w.nominal_ipl_khusus) : '');
    setWUsername(w.username);
    setWPassword('');
    setWStatusAktif(w.status_aktif === 1);
    setWargaModalOpen(true);
  }

  async function handleSaveWarga(e: FormEvent) {
    e.preventDefault();
    setWSaving(true);
    setBanner(null);
    try {
      if (editingWarga) {
        const res = await apiRequest<{ message: string }>(
          `/api/admin/warga/${editingWarga.id}`,
          {
            method: 'PUT',
            body: JSON.stringify({
              namaPemilik: wNama,
              nomorTelepon: wTelp,
              email: wEmail.trim(),
              blok: wBlok,
              nomorRumah: wNoRumah,
              tipeRumah: wTipe,
              statusHuni: wStatusHuni,
              nominalIplKhusus: wNominalKhusus ? Number(wNominalKhusus) : null,
              username: wUsername,
              newPassword: wPassword || undefined,
              statusAktif: wStatusAktif,
            }),
          },
          token
        );
        setBanner({ type: 'ok', text: res.message });
      } else {
        const res = await apiRequest<{ message: string }>(
          '/api/admin/warga',
          {
            method: 'POST',
            body: JSON.stringify({
              namaPemilik: wNama,
              nomorTelepon: wTelp,
              email: wEmail.trim(),
              blok: wBlok,
              nomorRumah: wNoRumah,
              tipeRumah: wTipe,
              statusHuni: wStatusHuni,
              nominalIplKhusus: wNominalKhusus ? Number(wNominalKhusus) : null,
              username: wUsername,
              password: wPassword,
              buatTagihanBulanIni: wAutoBill,
            }),
          },
          token
        );
        setBanner({ type: 'ok', text: res.message });
      }
      setWargaModalOpen(false);
      await loadWarga();
    } catch (err: unknown) {
      setBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal menyimpan data warga.',
      });
    } finally {
      setWSaving(false);
    }
  }

  async function handleDeleteWarga(w: WargaAccountItem) {
    setBanner(null);
    try {
      const res = await apiRequest<{ message: string }>(
        `/api/admin/warga/${w.id}`,
        { method: 'DELETE' },
        token
      );
      setBanner({ type: 'ok', text: res.message });
      await loadWarga();
    } catch (err: unknown) {
      setBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal menghapus data warga.',
      });
    }
  }

  async function openHouseHistory(rumahId: number) {
    try {
      const res = await apiRequest<{
        rumah: Record<string, unknown>;
        tagihan: TagihanItem[];
        pembayaran: PembayaranItem[];
      }>(`/api/admin/warga/${rumahId}/riwayat`, {}, token);
      setHistoryModal(res);
    } catch (err: unknown) {
      setBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal memuat riwayat rumah.',
      });
    }
  }

  async function handleResolveReset(e: FormEvent) {
    e.preventDefault();
    if (!resolveTicket) return;
    setResolving(true);
    setBanner(null);
    try {
      const res = await apiRequest<{ message: string }>(
        `/api/admin/reset-requests/${resolveTicket.id}/resolve`,
        {
          method: 'POST',
          body: JSON.stringify({ newPassword: resolveNewPass.trim() }),
        },
        token
      );
      setBanner({ type: 'ok', text: res.message });
      setResolveTicket(null);
      setResolveNewPass('');
      await loadWarga();
    } catch (err: unknown) {
      setBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal mereset password.',
      });
    } finally {
      setResolving(false);
    }
  }

  async function handleGenerateBills(e: FormEvent) {
    e.preventDefault();
    setGenLoading(true);
    setBanner(null);
    try {
      const res = await apiRequest<{ message: string }>(
        '/api/admin/tagihan/generate',
        {
          method: 'POST',
          body: JSON.stringify({
            bulan: genBulan,
            tahun: genTahun,
            jatuhTempo: genJatuhTempo,
            nominal: genNominal ? Number(genNominal) : null,
          }),
        },
        token
      );
      setBanner({ type: 'ok', text: res.message });
      setTFilterBulan(String(genBulan));
      setTFilterTahun(String(genTahun));
      await loadTagihan();
    } catch (err: unknown) {
      setBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal membuat tagihan bulanan.',
      });
    } finally {
      setGenLoading(false);
    }
  }

  async function handleSaveTagihanEdit(e: FormEvent) {
    e.preventDefault();
    if (!editTagihan) return;
    try {
      const res = await apiRequest<{ message: string }>(
        `/api/admin/tagihan/${editTagihan.id}`,
        {
          method: 'PUT',
          body: JSON.stringify({
            nominal: Number(editTNominal),
            jatuhTempo: editTJatuhTempo,
            status: editTStatus,
            catatanAdmin: editTCatatan,
          }),
        },
        token
      );
      setBanner({ type: 'ok', text: res.message });
      setEditTagihan(null);
      await loadTagihan();
    } catch (err: unknown) {
      setBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal memperbarui tagihan.',
      });
    }
  }

  async function handleSaveSettings(e: FormEvent) {
    e.preventDefault();
    setSSaving(true);
    setBanner(null);
    try {
      const res = await apiRequest<{ message: string; settings: HousingSettings }>(
        '/api/admin/settings',
        {
          method: 'PUT',
          body: JSON.stringify({
            namaPerumahan: sNama,
            alamatPerumahan: sAlamat,
            nominalIplDefault: Number(sNominal),
            namaBank: sBank,
            nomorRekening: sRek,
            atasNamaRekening: sAtasNama,
            infoQris: sQris,
            kontakAdmin: sKontak,
          }),
        },
        token
      );
      onSettingsUpdated(res.settings);
      setBanner({ type: 'ok', text: res.message });
    } catch (err: unknown) {
      setBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal menyimpan pengaturan.',
      });
    } finally {
      setSSaving(false);
    }
  }

  async function handleLogoUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setLogoUploading(true);
    setBanner(null);
    try {
      const fd = new FormData();
      fd.append('logo', file);
      const res = await apiRequest<{ message: string }>(
        '/api/admin/settings/logo',
        { method: 'POST', body: fd },
        token
      );
      const refreshed = await apiRequest<{ settings: HousingSettings }>(
        '/api/public/settings'
      );
      onSettingsUpdated(refreshed.settings);
      setLogoVersion((v) => v + 1);
      setBanner({ type: 'ok', text: res.message });
    } catch (err: unknown) {
      setBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal mengunggah logo.',
      });
    } finally {
      setLogoUploading(false);
      e.target.value = '';
    }
  }

  async function handleRemoveLogo() {
    setLogoUploading(true);
    try {
      const res = await apiRequest<{ message: string }>(
        '/api/admin/settings/logo',
        { method: 'DELETE' },
        token
      );
      const refreshed = await apiRequest<{ settings: HousingSettings }>(
        '/api/public/settings'
      );
      onSettingsUpdated(refreshed.settings);
      setLogoVersion((v) => v + 1);
      setBanner({ type: 'ok', text: res.message });
    } catch (err: unknown) {
      setBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal menghapus logo.',
      });
    } finally {
      setLogoUploading(false);
    }
  }

  async function handleDownloadBackup(format: 'sqlite' | 'json' | 'sql') {
    setBanner(null);
    setBackupLoading(format);
    try {
      const res = await fetch(`/api/admin/backup/${format}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        let message = 'Gagal mengunduh cadangan database.';
        try {
          const errJson = (await res.json()) as { error?: string };
          if (errJson.error) message = errJson.error;
        } catch {
          // ignore parse error
        }
        throw new Error(message);
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const stamp = new Date().toISOString().slice(0, 10);
      const ext = format === 'sqlite' ? 'db' : format === 'sql' ? 'sql' : 'json';
      a.href = url;
      a.download = `backup-ipl-${stamp}.${ext}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      const label = format === 'sql' ? 'SQL Dump (.sql)' : format === 'sqlite' ? 'SQLite (.db)' : 'JSON (.json)';
      setBanner({ type: 'ok', text: `Cadangan database ${label} berhasil diunduh.` });
    } catch (err: unknown) {
      setBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal mengunduh backup.',
      });
    } finally {
      setBackupLoading(null);
    }
  }

  const wargaBlokOptions = Array.from(new Set(wargaList.map((w) => w.blok))).sort((a, b) =>
    a.localeCompare(b)
  );

  const hasActiveWargaFilter =
    wargaSearch.trim() !== '' ||
    wargaBlokFilter !== 'SEMUA' ||
    wargaTunggakanFilter !== 'SEMUA' ||
    wargaAkunFilter !== 'SEMUA';

  function resetWargaFilters() {
    setWargaSearch('');
    setWargaBlokFilter('SEMUA');
    setWargaTunggakanFilter('SEMUA');
    setWargaAkunFilter('SEMUA');
  }

  const filteredWarga = wargaList.filter((w) => {
    if (wargaBlokFilter !== 'SEMUA' && w.blok !== wargaBlokFilter) {
      return false;
    }
    if (wargaTunggakanFilter === 'TUNGGAKAN' && w.total_tunggakan <= 0) {
      return false;
    }
    if (wargaTunggakanFilter === 'LUNAS' && w.total_tunggakan > 0) {
      return false;
    }
    if (wargaAkunFilter === 'AKTIF' && w.status_aktif !== 1) {
      return false;
    }
    if (wargaAkunFilter === 'NONAKTIF' && w.status_aktif !== 0) {
      return false;
    }

    const q = wargaSearch.trim().toLowerCase();
    if (!q) return true;
    const normalizedBlockNo = `${w.blok}${w.nomor_rumah}`.toLowerCase();
    return (
      w.nama_pemilik.toLowerCase().includes(q) ||
      w.username.toLowerCase().includes(q) ||
      w.nomor_telepon.toLowerCase().includes(q) ||
      (w.email || '').toLowerCase().includes(q) ||
      w.blok.toLowerCase().includes(q) ||
      w.nomor_rumah.toLowerCase().includes(q) ||
      `blok ${w.blok} no. ${w.nomor_rumah}`.toLowerCase().includes(q) ||
      `${w.blok} ${w.nomor_rumah}`.toLowerCase().includes(q) ||
      `${w.blok}-${w.nomor_rumah}`.toLowerCase().includes(q) ||
      normalizedBlockNo.includes(q.replace(/\s+/g, ''))
    );
  });

  const navItems: Array<{ id: AdminTab; label: string; icon: typeof LayoutDashboard }> = [
    { id: 'overview', label: 'Ringkasan', icon: LayoutDashboard },
    { id: 'verifikasi', label: 'Verifikasi Pembayaran', icon: FileText },
    { id: 'warga', label: 'Data Warga & Rumah', icon: Users },
    { id: 'tagihan', label: 'Tagihan IPL', icon: Receipt },
    { id: 'pengingat', label: 'Pengingat Jatuh Tempo', icon: BellRing },
    { id: 'laporan', label: 'Laporan Keuangan', icon: BarChart3 },
    { id: 'pengaturan', label: 'Pengaturan & Backup', icon: Settings },
  ];

  const pendingTickets = resetRequests.filter((r) => r.status === 'MENUNGGU');

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col lg:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-[#0F294A] dark:bg-slate-900 dark:border-r dark:border-slate-800 text-white no-print">
        <div className="p-5 border-b border-white/10">
          <BrandMark settings={settings} logoVersion={logoVersion} lightText />
        </div>

        <nav className="flex-1 p-4 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveTab(item.id);
                  setBanner(null);
                }}
                className={`w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#15803D] text-white'
                    : 'text-slate-200 hover:bg-white/10 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-3 min-w-0 truncate">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.id === 'verifikasi' && (overview?.metrics.menungguVerifikasi ?? 0) > 0 && (
                  <span className="px-1.5 py-0.5 text-[11px] font-semibold bg-amber-400 text-slate-900 rounded tabular-nums">
                    {overview?.metrics.menungguVerifikasi}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-white/10 space-y-2">
          <div className="px-3 py-1.5 text-xs text-slate-300 truncate">
            Admin: <span className="font-semibold text-white">{user.nama}</span>
          </div>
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

      {/* Mobile Header */}
      <header className="lg:hidden sticky top-0 z-30 bg-[#0F294A] dark:bg-slate-900 dark:border-b dark:border-slate-800 text-white px-4 py-3 flex items-center justify-between gap-4 no-print">
        <BrandMark settings={settings} logoVersion={logoVersion} lightText compact />
        <div className="flex items-center gap-2 shrink-0">
          <ThemeSwitch variant="compact" />
          <button
            type="button"
            onClick={() => setMobileNavOpen((prev) => !prev)}
            className="p-2 rounded-lg hover:bg-white/10"
            aria-label="Menu Admin"
          >
            {mobileNavOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </header>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div className="lg:hidden fixed inset-0 z-40 bg-slate-900/50 dark:bg-black/70 no-print">
          <div className="w-72 max-w-[85vw] h-full bg-[#0F294A] dark:bg-slate-900 text-white flex flex-col">
            <div className="p-4 border-b border-white/10 flex items-center justify-between">
              <BrandMark settings={settings} logoVersion={logoVersion} lightText compact />
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                className="p-1.5 rounded-lg hover:bg-white/10"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 p-4 space-y-1 overflow-y-auto">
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
                      setBanner(null);
                    }}
                    className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium ${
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
        <div className="hidden lg:flex items-center justify-between gap-8 px-8 py-4 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 no-print">
          <div className="min-w-0">
            <h1 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
              {navItems.find((n) => n.id === activeTab)?.label}
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {settings.nama_perumahan} · Panel Pengelola IPL
            </p>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <ThemeSwitch variant="header" />
            <button
              type="button"
              onClick={() => {
                setActiveTab('warga');
                setTimeout(openAddWargaModal, 50);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0F294A] hover:bg-[#163864] dark:bg-sky-700 dark:hover:bg-sky-600 rounded-lg transition-colors whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              Tambah Warga
            </button>
          </div>
        </div>

        <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-6">
          {banner && (
            <div
              className={`p-3.5 rounded-xl border text-sm flex items-center justify-between gap-3 no-print ${
                banner.type === 'ok'
                  ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200'
                  : 'bg-rose-50 dark:bg-rose-950/60 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200'
              }`}
            >
              <span>{banner.text}</span>
              <button
                type="button"
                onClick={() => setBanner(null)}
                className="p-1 rounded hover:bg-black/5 dark:hover:bg-white/10"
                aria-label="Tutup pesan"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* TAB 1: OVERVIEW */}
          {activeTab === 'overview' && (
            <div className="space-y-6">
              {overviewLoading ? (
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 flex items-center justify-center gap-3 text-slate-500 dark:text-slate-400">
                  <Loader2 className="w-5 h-5 animate-spin text-[#0F294A] dark:text-sky-400" />
                  <span className="text-sm">Memuat ringkasan dashboard...</span>
                </div>
              ) : overview ? (
                <>
                  {/* 4 Core Summary Cards */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between gap-3">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                          Total Pemasukan IPL
                        </p>
                        <Wallet className="w-4 h-4 text-[#15803D] dark:text-emerald-400 shrink-0" />
                      </div>
                      <div>
                        <p className="text-2xl font-bold text-[#15803D] dark:text-emerald-400 font-mono tabular-nums">
                          {formatRupiah(overview.metrics.totalPemasukanKeseluruhan)}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
                          Bulan ini: {formatRupiah(overview.metrics.pemasukanBulanIni)}
                        </p>
                      </div>
                    </div>

                    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between gap-3">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                          Menunggu Verifikasi
                        </p>
                        <Clock className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                      </div>
                      <div>
                        <p className="text-2xl font-bold text-amber-700 dark:text-amber-400 font-mono tabular-nums">
                          {overview.metrics.menungguVerifikasi} Bukti
                        </p>
                        <div className="flex items-center justify-between gap-2 mt-1">
                          <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                            {formatRupiah(overview.metrics.nominalMenungguVerifikasi)}
                          </span>
                          {overview.metrics.menungguVerifikasi > 0 && (
                            <button
                              type="button"
                              onClick={() => setActiveTab('verifikasi')}
                              className="text-xs font-semibold text-[#0F294A] dark:text-sky-400 hover:underline whitespace-nowrap"
                            >
                              Periksa
                            </button>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between gap-3">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                          Total Tunggakan Aktif
                        </p>
                        <Receipt className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
                      </div>
                      <div>
                        <p className="text-2xl font-bold text-rose-700 dark:text-rose-400 font-mono tabular-nums">
                          {formatRupiah(overview.metrics.tunggakanAktif)}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
                          Dari {overview.metrics.totalRumah} rumah · {overview.metrics.totalWarga} akun aktif
                        </p>
                      </div>
                    </div>

                    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between gap-3">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                          Siklus {getNamaBulan(overview.siklusTagihanAktif.bulan)}{' '}
                          {overview.siklusTagihanAktif.tahun}
                        </p>
                        <CalendarCheck2 className="w-4 h-4 text-[#0F294A] dark:text-sky-400 shrink-0" />
                      </div>
                      <div>
                        <div className="flex items-baseline justify-between gap-2">
                          <p className="text-2xl font-bold text-[#0F294A] dark:text-sky-300 font-mono tabular-nums">
                            {overview.siklusTagihanAktif.persentaseLunas}%
                          </p>
                          <span
                            className={`px-2 py-0.5 text-[11px] font-medium rounded-md border whitespace-nowrap ${
                              overview.siklusTagihanAktif.statusSiklus === 'TUNTAS'
                                ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                                : overview.siklusTagihanAktif.statusSiklus === 'BELUM_DITERBITKAN'
                                  ? 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                                  : 'bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800'
                            }`}
                          >
                            {overview.siklusTagihanAktif.statusSiklus === 'TUNTAS'
                              ? 'Tuntas 100%'
                              : overview.siklusTagihanAktif.statusSiklus === 'BELUM_DITERBITKAN'
                                ? 'Belum Terbit'
                                : 'Berjalan'}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
                          {overview.siklusTagihanAktif.jumlahLunas} dari{' '}
                          {overview.siklusTagihanAktif.tagihanDiterbitkan} tagihan lunas
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Active Billing Cycle Status Panel */}
                  <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-4">
                      <div>
                        <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                          Status Siklus Tagihan Aktif —{' '}
                          {getNamaBulan(overview.siklusTagihanAktif.bulan)}{' '}
                          {overview.siklusTagihanAktif.tahun}
                        </h2>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                          Terkumpul{' '}
                          <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                            {formatRupiah(overview.siklusTagihanAktif.totalNominalTerkumpul)}
                          </span>{' '}
                          dari target{' '}
                          <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                            {formatRupiah(overview.siklusTagihanAktif.totalNominalTagihan)}
                          </span>{' '}
                          ({overview.siklusTagihanAktif.tagihanDiterbitkan} dari{' '}
                          {overview.siklusTagihanAktif.totalRumah} rumah diterbitkan)
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setActiveTab('tagihan')}
                        className="px-3.5 py-2 text-xs font-semibold text-white bg-[#0F294A] hover:bg-[#163864] dark:bg-sky-700 dark:hover:bg-sky-600 rounded-lg transition-colors whitespace-nowrap"
                      >
                        {overview.siklusTagihanAktif.tagihanDiterbitkan <
                        overview.siklusTagihanAktif.totalRumah
                          ? 'Terbitkan Tagihan Bulan Ini'
                          : 'Kelola Tagihan Periode Ini'}
                      </button>
                    </div>

                    {/* Progress Bar */}
                    <div className="w-full h-2.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden flex">
                      <div
                        style={{
                          width: `${
                            overview.siklusTagihanAktif.tagihanDiterbitkan > 0
                              ? Math.round(
                                  (overview.siklusTagihanAktif.jumlahLunas /
                                    overview.siklusTagihanAktif.tagihanDiterbitkan) *
                                    100
                                )
                              : 0
                          }%`,
                        }}
                        className="bg-[#15803D] dark:bg-emerald-500 h-full transition-all"
                        title="Lunas"
                      />
                      <div
                        style={{
                          width: `${
                            overview.siklusTagihanAktif.tagihanDiterbitkan > 0
                              ? Math.round(
                                  (overview.siklusTagihanAktif.jumlahMenunggu /
                                    overview.siklusTagihanAktif.tagihanDiterbitkan) *
                                    100
                                )
                              : 0
                          }%`,
                        }}
                        className="bg-amber-400 h-full transition-all"
                        title="Menunggu Verifikasi"
                      />
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1 border-t border-slate-100 dark:border-slate-800 text-xs">
                      <div>
                        <p className="text-slate-500 dark:text-slate-400">Sudah Lunas</p>
                        <p className="text-sm font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums mt-0.5">
                          {overview.siklusTagihanAktif.jumlahLunas} Rumah
                        </p>
                      </div>
                      <div>
                        <p className="text-slate-500 dark:text-slate-400">Menunggu Verifikasi</p>
                        <p className="text-sm font-semibold text-amber-700 dark:text-amber-400 tabular-nums mt-0.5">
                          {overview.siklusTagihanAktif.jumlahMenunggu} Rumah
                        </p>
                      </div>
                      <div>
                        <p className="text-slate-500 dark:text-slate-400">Belum Bayar / Ditolak</p>
                        <p className="text-sm font-semibold text-rose-700 dark:text-rose-400 tabular-nums mt-0.5">
                          {overview.siklusTagihanAktif.jumlahBelumBayar} Rumah
                        </p>
                      </div>
                      <div>
                        <p className="text-slate-500 dark:text-slate-400">Belum Terbit Tagihan</p>
                        <p className="text-sm font-semibold text-slate-700 dark:text-slate-300 tabular-nums mt-0.5">
                          {Math.max(
                            0,
                            overview.siklusTagihanAktif.totalRumah -
                              overview.siklusTagihanAktif.tagihanDiterbitkan
                          )}{' '}
                          Rumah
                        </p>
                      </div>
                    </div>
                  </section>

                  {/* Pie Chart: Partisipasi Pembayaran Warga per Blok */}
                  {overview.partisipasiBlok && (
                    <AdminBlokParticipationChart
                      data={overview.partisipasiBlok}
                      loading={partisipasiLoading}
                      onScopeChange={handlePartisipasiScopeChange}
                      onGoToWarga={() => setActiveTab('warga')}
                      onGoToTagihan={() => setActiveTab('tagihan')}
                    />
                  )}

                  {overview.metrics.permintaanReset > 0 && (
                    <div className="bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5 text-amber-900 dark:text-amber-200 text-sm">
                        <ShieldAlert className="w-5 h-5 text-amber-700 dark:text-amber-400 shrink-0" />
                        <span>
                          Ada <strong>{overview.metrics.permintaanReset}</strong> permintaan reset password dari warga yang memerlukan bantuan Anda.
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setActiveTab('warga')}
                        className="px-3.5 py-1.5 text-xs font-semibold text-amber-950 dark:text-amber-100 bg-amber-200 dark:bg-amber-800 hover:bg-amber-300 dark:hover:bg-amber-700 rounded-lg whitespace-nowrap"
                      >
                        Lihat Permintaan
                      </button>
                    </div>
                  )}

                  {/* Quick Verification Queue */}
                  <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                    <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
                      <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        Antrean Verifikasi Pembayaran Warga
                      </h2>
                      <button
                        type="button"
                        onClick={() => setActiveTab('verifikasi')}
                        className="text-xs font-semibold text-[#0F294A] dark:text-sky-400 hover:underline"
                      >
                        Kelola Semua Pembayaran
                      </button>
                    </div>

                    {overview.antreanVerifikasi.length === 0 ? (
                      <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                        Tidak ada pembayaran yang sedang menunggu verifikasi saat ini.
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                          <thead>
                            <tr className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-600 dark:text-slate-300">
                              <th className="py-3 px-4">Rumah</th>
                              <th className="py-3 px-4">Warga</th>
                              <th className="py-3 px-4">Periode</th>
                              <th className="py-3 px-4">Tgl Transfer</th>
                              <th className="py-3 px-4">Metode</th>
                              <th className="py-3 px-4 text-right">Jumlah</th>
                              <th className="py-3 px-4 text-right">Verifikasi</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-sm">
                            {overview.antreanVerifikasi.map((p) => (
                              <tr key={p.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                                <td className="py-3 px-4 font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap tabular-nums">
                                  Blok {p.blok} No. {p.nomor_rumah}
                                </td>
                                <td className="py-3 px-4 text-slate-700 dark:text-slate-300">{p.nama_pemilik}</td>
                                <td className="py-3 px-4 text-slate-600 dark:text-slate-400 whitespace-nowrap">
                                  {getNamaBulan(p.bulan)} {p.tahun}
                                </td>
                                <td className="py-3 px-4 text-slate-600 dark:text-slate-400 tabular-nums whitespace-nowrap">
                                  {formatTanggalIndo(p.tanggal_transfer)}
                                </td>
                                <td className="py-3 px-4 text-slate-600 dark:text-slate-400 whitespace-nowrap">
                                  {p.metode_pembayaran}
                                </td>
                                <td className="py-3 px-4 text-right font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums whitespace-nowrap">
                                  {formatRupiah(p.jumlah_bayar)}
                                </td>
                                <td className="py-3 px-4 text-right whitespace-nowrap">
                                  <div className="inline-flex items-center gap-1.5">
                                    {p.bukti_id && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setViewerProof({
                                            id: p.bukti_id!,
                                            name: p.nama_file_asli || 'bukti',
                                            mime: p.mime_type || '',
                                          })
                                        }
                                        className="px-2.5 py-1.5 text-xs font-medium text-[#0F294A] dark:text-sky-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg"
                                      >
                                        Bukti
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      disabled={verifyingId === p.id}
                                      onClick={() => handleApprovePayment(p.id)}
                                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-white bg-[#15803D] hover:bg-[#166534] dark:bg-emerald-700 dark:hover:bg-emerald-600 rounded-lg disabled:opacity-60"
                                    >
                                      <Check className="w-3.5 h-3.5" />
                                      TERIMA
                                    </button>
                                    <button
                                      type="button"
                                      disabled={verifyingId === p.id}
                                      onClick={() => {
                                        setRejectTarget(p);
                                        setRejectReason('');
                                      }}
                                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-rose-800 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/60 hover:bg-rose-100 dark:hover:bg-rose-900/60 border border-rose-200 dark:border-rose-800 rounded-lg"
                                    >
                                      <X className="w-3.5 h-3.5" />
                                      TOLAK
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </section>

                  {/* Recent Verification Log */}
                  {overview.riwayatTerbaru.length > 0 && (
                    <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                      <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
                        <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                          Riwayat Verifikasi Terakhir
                        </h2>
                      </div>
                      <div className="divide-y divide-slate-200 dark:divide-slate-800">
                        {overview.riwayatTerbaru.map((rv) => (
                          <div
                            key={rv.id}
                            className="px-5 py-3 flex flex-wrap items-center justify-between gap-3 text-xs"
                          >
                            <div className="space-y-0.5">
                              <p className="font-medium text-slate-900 dark:text-slate-100">
                                Blok {rv.blok} No. {rv.nomor_rumah} · {rv.nama_pemilik}
                              </p>
                              <p className="text-slate-500 dark:text-slate-400">
                                {getNamaBulan(rv.bulan)} {rv.tahun} ·{' '}
                                <span className="font-mono">{formatRupiah(rv.jumlah_bayar)}</span> ·
                                Oleh {rv.admin_username}
                                {rv.alasan ? ` · Alasan: ${rv.alasan}` : ''}
                              </p>
                            </div>
                            <StatusTag
                              status={rv.keputusan === 'DITERIMA' ? 'LUNAS' : 'DITOLAK'}
                            />
                          </div>
                        ))}
                      </div>
                    </section>
                  )}

                  {/* Quick SQL Backup Shortcut */}
                  <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
                    <div className="flex items-start gap-3">
                      <div className="p-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-[#15803D] dark:text-emerald-400 shrink-0">
                        <DatabaseBackup className="w-5 h-5" />
                      </div>
                      <div>
                        <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                          Cadangan Keamanan Data (Database SQL Dump)
                        </h2>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          Unduh salinan lengkap seluruh tabel database (data warga, rumah, tagihan, pembayaran, dan riwayat verifikasi) dalam format <span className="font-mono">.sql</span>.
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={backupLoading !== null}
                        onClick={() => handleDownloadBackup('sql')}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#15803D] hover:bg-[#166534] dark:bg-emerald-700 dark:hover:bg-emerald-600 rounded-lg transition-colors disabled:opacity-60 whitespace-nowrap"
                      >
                        {backupLoading === 'sql' ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Download className="w-3.5 h-3.5" />
                        )}
                        Unduh SQL Dump (.sql)
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveTab('pengaturan')}
                        className="px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap"
                      >
                        Format Lainnya
                      </button>
                    </div>
                  </section>
                </>
              ) : null}
            </div>
          )}

          {/* TAB 2: VERIFIKASI PEMBAYARAN */}
          {activeTab === 'verifikasi' && (
            <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Daftar Bukti & Verifikasi Pembayaran
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Periksa bukti transfer warga dan klik Terima Pembayaran untuk mengubah status menjadi Lunas otomatis.
                  </p>
                </div>

                <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
                  {[
                    { val: 'SEMUA', label: 'Semua' },
                    { val: 'MENUNGGU_VERIFIKASI', label: 'Menunggu' },
                    { val: 'LUNAS', label: 'Lunas' },
                    { val: 'DITOLAK', label: 'Ditolak' },
                  ].map((tab) => (
                    <button
                      key={tab.val}
                      type="button"
                      onClick={() => setVStatusFilter(tab.val)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                        vStatusFilter === tab.val
                          ? 'bg-white dark:bg-slate-900 text-[#0F294A] dark:text-slate-100 shadow-sm'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              {pembayaranLoading ? (
                <div className="p-10 flex items-center justify-center gap-2 text-slate-500 dark:text-slate-400">
                  <Loader2 className="w-5 h-5 animate-spin text-[#0F294A] dark:text-sky-400" />
                  <span className="text-sm">Memuat daftar pembayaran...</span>
                </div>
              ) : pembayaranList.length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                  Belum ada pengajuan pembayaran pada filter status ini.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-600 dark:text-slate-300">
                        <th className="py-3 px-4">Rumah</th>
                        <th className="py-3 px-4">Nama Pemilik</th>
                        <th className="py-3 px-4">Periode</th>
                        <th className="py-3 px-4">Tgl Transfer</th>
                        <th className="py-3 px-4">Metode</th>
                        <th className="py-3 px-4 text-right">Nominal</th>
                        <th className="py-3 px-4">Status</th>
                        <th className="py-3 px-4 text-right">Tindakan</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-sm">
                      {pembayaranList.map((p) => (
                        <tr key={p.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                          <td className="py-3 px-4 font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap tabular-nums">
                            Blok {p.blok} No. {p.nomor_rumah}
                          </td>
                          <td className="py-3 px-4 text-slate-700 dark:text-slate-300">{p.nama_pemilik}</td>
                          <td className="py-3 px-4 text-slate-600 dark:text-slate-400 whitespace-nowrap">
                            {getNamaBulan(p.bulan)} {p.tahun}
                          </td>
                          <td className="py-3 px-4 text-slate-600 dark:text-slate-400 tabular-nums whitespace-nowrap">
                            {formatTanggalIndo(p.tanggal_transfer)}
                          </td>
                          <td className="py-3 px-4 text-slate-600 dark:text-slate-400 whitespace-nowrap">
                            {p.metode_pembayaran}
                          </td>
                          <td className="py-3 px-4 text-right font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums whitespace-nowrap">
                            {formatRupiah(p.jumlah_bayar)}
                          </td>
                          <td className="py-3 px-4">
                            <StatusTag status={p.status} />
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setDetailTarget(p)}
                                className="px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg"
                              >
                                Detail
                              </button>
                              {p.bukti_id && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setViewerProof({
                                      id: p.bukti_id!,
                                      name: p.nama_file_asli || 'bukti',
                                      mime: p.mime_type || '',
                                    })
                                  }
                                  className="px-2.5 py-1.5 text-xs font-medium text-[#0F294A] dark:text-sky-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg"
                                >
                                  Lihat Bukti
                                </button>
                              )}
                              {p.status === 'MENUNGGU_VERIFIKASI' && (
                                <>
                                  <button
                                    type="button"
                                    disabled={verifyingId === p.id}
                                    onClick={() => handleApprovePayment(p.id)}
                                    className="px-2.5 py-1.5 text-xs font-semibold text-white bg-[#15803D] hover:bg-[#166534] dark:bg-emerald-700 dark:hover:bg-emerald-600 rounded-lg"
                                  >
                                    TERIMA
                                  </button>
                                  <button
                                    type="button"
                                    disabled={verifyingId === p.id}
                                    onClick={() => {
                                      setRejectTarget(p);
                                      setRejectReason('');
                                    }}
                                    className="px-2.5 py-1.5 text-xs font-semibold text-rose-800 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/60 hover:bg-rose-100 dark:hover:bg-rose-900/60 border border-rose-200 dark:border-rose-800 rounded-lg"
                                  >
                                    TOLAK
                                  </button>
                                </>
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

          {/* TAB 3: DATA WARGA & RUMAH */}
          {activeTab === 'warga' && (
            <div className="space-y-6">
              {pendingTickets.length > 0 && (
                <section className="bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-800 rounded-xl overflow-hidden">
                  <div className="px-5 py-3.5 bg-amber-50 dark:bg-amber-950/60 border-b border-amber-200 dark:border-amber-800 flex items-center justify-between">
                    <h2 className="text-sm font-semibold text-amber-950 dark:text-amber-200">
                      Permintaan Bantuan Lupa Password ({pendingTickets.length})
                    </h2>
                  </div>
                  <div className="divide-y divide-slate-200 dark:divide-slate-800">
                    {pendingTickets.map((t) => (
                      <div
                        key={t.id}
                        className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-4 text-sm"
                      >
                        <div>
                          <p className="font-semibold text-slate-900 dark:text-slate-100">
                            {t.nama_pelapor} · Blok/Rumah: {t.blok_rumah}
                          </p>
                          <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                            Username: <span className="font-mono">{t.username}</span> · Telp:{' '}
                            {t.nomor_telepon}
                            {t.catatan ? ` · Catatan: ${t.catatan}` : ''}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setResolveTicket(t);
                            setResolveNewPass('');
                          }}
                          className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#0F294A] hover:bg-[#163864] dark:bg-sky-700 dark:hover:bg-sky-600 rounded-lg whitespace-nowrap"
                        >
                          Reset Password Warga
                        </button>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        Daftar Warga & Rumah
                      </h2>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                        Menampilkan {filteredWarga.length} dari {wargaList.length} data warga terdaftar
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={openAddWargaModal}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#15803D] hover:bg-[#166534] dark:bg-emerald-700 dark:hover:bg-emerald-600 rounded-lg whitespace-nowrap"
                    >
                      <Plus className="w-4 h-4" />
                      Tambah Warga & Rumah
                    </button>
                  </div>

                  {/* Search & Filter Bar */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5">
                    <div className="relative lg:col-span-5">
                      <Search className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={wargaSearch}
                        onChange={(e) => setWargaSearch(e.target.value)}
                        placeholder="Cari nama warga, blok/no. rumah (mis. A 12), atau username..."
                        aria-label="Cari warga berdasarkan nama, blok, nomor rumah, atau username"
                        className="w-full pl-10 pr-8 py-2 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F294A] dark:focus:ring-sky-500"
                      />
                      {wargaSearch && (
                        <button
                          type="button"
                          onClick={() => setWargaSearch('')}
                          aria-label="Hapus kata kunci pencarian"
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>

                    <div className="lg:col-span-2">
                      <select
                        value={wargaBlokFilter}
                        onChange={(e) => setWargaBlokFilter(e.target.value)}
                        aria-label="Filter berdasarkan blok rumah"
                        className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F294A] dark:focus:ring-sky-500"
                      >
                        <option value="SEMUA">Semua Blok</option>
                        {wargaBlokOptions.map((blokItem) => (
                          <option key={blokItem} value={blokItem}>
                            Blok {blokItem}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="lg:col-span-2">
                      <select
                        value={wargaTunggakanFilter}
                        onChange={(e) =>
                          setWargaTunggakanFilter(
                            e.target.value as 'SEMUA' | 'TUNGGAKAN' | 'LUNAS'
                          )
                        }
                        aria-label="Filter berdasarkan status tunggakan"
                        className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F294A] dark:focus:ring-sky-500"
                      >
                        <option value="SEMUA">Semua Tunggakan</option>
                        <option value="TUNGGAKAN">Ada Tunggakan</option>
                        <option value="LUNAS">Bebas Tunggakan</option>
                      </select>
                    </div>

                    <div className="lg:col-span-2">
                      <select
                        value={wargaAkunFilter}
                        onChange={(e) =>
                          setWargaAkunFilter(
                            e.target.value as 'SEMUA' | 'AKTIF' | 'NONAKTIF'
                          )
                        }
                        aria-label="Filter berdasarkan status akun"
                        className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F294A] dark:focus:ring-sky-500"
                      >
                        <option value="SEMUA">Semua Akun</option>
                        <option value="AKTIF">Akun Aktif</option>
                        <option value="NONAKTIF">Akun Nonaktif</option>
                      </select>
                    </div>

                    <div className="lg:col-span-1 flex items-center">
                      <button
                        type="button"
                        disabled={!hasActiveWargaFilter}
                        onClick={resetWargaFilters}
                        className="w-full py-2 px-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap"
                      >
                        Reset
                      </button>
                    </div>
                  </div>
                </div>

                {wargaLoading ? (
                  <div className="p-10 flex items-center justify-center gap-2 text-slate-500 dark:text-slate-400">
                    <Loader2 className="w-5 h-5 animate-spin text-[#0F294A] dark:text-sky-400" />
                    <span className="text-sm">Memuat data warga...</span>
                  </div>
                ) : wargaList.length === 0 ? (
                  <div className="p-8 text-center space-y-3">
                    <p className="text-sm text-slate-600 dark:text-slate-400">
                      Belum ada data warga terdaftar. Tambahkan akun warga dan rumah pertama Anda.
                    </p>
                    <button
                      type="button"
                      onClick={openAddWargaModal}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#15803D] hover:bg-[#166534] dark:bg-emerald-700 dark:hover:bg-emerald-600 rounded-lg"
                    >
                      <Plus className="w-4 h-4" />
                      Tambah Warga Pertama
                    </button>
                  </div>
                ) : filteredWarga.length === 0 ? (
                  <div className="p-8 text-center space-y-3">
                    <p className="text-sm text-slate-600 dark:text-slate-400">
                      Tidak ditemukan data warga yang cocok dengan pencarian atau filter yang dipilih.
                    </p>
                    <button
                      type="button"
                      onClick={resetWargaFilters}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#0F294A] dark:text-sky-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg"
                    >
                      Reset Pencarian & Filter
                    </button>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-600 dark:text-slate-300">
                          <th className="py-3 px-4">Blok / No. Rumah</th>
                          <th className="py-3 px-4">Nama Pemilik</th>
                          <th className="py-3 px-4">Username Login</th>
                          <th className="py-3 px-4">No. Telepon</th>
                          <th className="py-3 px-4 text-right">Tarif IPL</th>
                          <th className="py-3 px-4 text-right">Tunggakan</th>
                          <th className="py-3 px-4 text-right">Aksi</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-sm">
                        {filteredWarga.map((w) => (
                          <tr key={w.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                            <td className="py-3 px-4 font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap tabular-nums">
                              Blok {w.blok} No. {w.nomor_rumah}
                            </td>
                            <td className="py-3 px-4 text-slate-800 dark:text-slate-200">
                              {w.nama_pemilik}
                              {w.status_aktif === 0 && (
                                <span className="ml-2 text-[11px] text-rose-700 dark:text-rose-400 font-medium">
                                  (Nonaktif)
                                </span>
                              )}
                            </td>
                            <td className="py-3 px-4 font-mono text-xs text-slate-600 dark:text-slate-400">
                              {w.username}
                            </td>
                            <td className="py-3 px-4 text-slate-600 dark:text-slate-400 whitespace-nowrap">
                              <p className="tabular-nums">{w.nomor_telepon}</p>
                              {w.email && (
                                <p className="text-xs text-slate-400 dark:text-slate-500 truncate max-w-[180px]">
                                  {w.email}
                                </p>
                              )}
                            </td>
                            <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                              {formatRupiah(
                                w.nominal_ipl_khusus ?? settings.nominal_ipl_default
                              )}
                            </td>
                            <td className="py-3 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                              <span
                                className={
                                  w.total_tunggakan > 0
                                    ? 'text-rose-700 dark:text-rose-400 font-semibold'
                                    : 'text-emerald-700 dark:text-emerald-400'
                                }
                              >
                                {formatRupiah(w.total_tunggakan)}
                              </span>
                            </td>
                            <td className="py-3 px-4 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => openHouseHistory(w.rumah_id)}
                                  title="Riwayat Pembayaran Rumah"
                                  className="p-1.5 text-slate-600 dark:text-slate-400 hover:text-[#0F294A] dark:hover:text-sky-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg"
                                >
                                  <History className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openEditWargaModal(w)}
                                  title="Edit Warga & Password"
                                  className="p-1.5 text-slate-600 dark:text-slate-400 hover:text-[#0F294A] dark:hover:text-sky-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg"
                                >
                                  <Edit3 className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (
                                      window.confirm(
                                        `Hapus data warga ${w.nama_pemilik} (Blok ${w.blok} No. ${w.nomor_rumah})? Seluruh data tagihan rumah ini ikut terhapus.`
                                      )
                                    ) {
                                      handleDeleteWarga(w);
                                    }
                                  }}
                                  title="Hapus Warga"
                                  className="p-1.5 text-rose-600 dark:text-rose-400 hover:text-rose-800 dark:hover:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/60 rounded-lg"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </div>
          )}

          {/* TAB 4: TAGIHAN IPL */}
          {activeTab === 'tagihan' && (
            <div className="space-y-6">
              {/* Generate Monthly Bills */}
              <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-1">
                  Buat Tagihan IPL Bulanan Otomatis
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
                  Sistem akan membuat tagihan untuk seluruh rumah yang belum memiliki tagihan pada periode terpilih (menggunakan tarif khusus rumah jika diatur, atau tarif default{' '}
                  {formatRupiah(settings.nominal_ipl_default)}).
                </p>

                <form
                  onSubmit={handleGenerateBills}
                  className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end"
                >
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                      Bulan
                    </label>
                    <select
                      value={genBulan}
                      onChange={(e) => setGenBulan(Number(e.target.value))}
                      className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
                    >
                      {NAMA_BULAN.map((nama, idx) => (
                        <option key={nama} value={idx + 1}>
                          {nama}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                      Tahun
                    </label>
                    <input
                      type="number"
                      min={2020}
                      max={2100}
                      value={genTahun}
                      onChange={(e) => setGenTahun(Number(e.target.value))}
                      className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                      Tanggal Jatuh Tempo
                    </label>
                    <input
                      type="date"
                      required
                      value={genJatuhTempo}
                      onChange={(e) => setGenJatuhTempo(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                      Nominal Khusus (Opsional)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={genNominal}
                      onChange={(e) => setGenNominal(e.target.value)}
                      placeholder={`Default ${settings.nominal_ipl_default}`}
                      className="w-full px-3 py-2 text-sm font-mono bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 border border-slate-300 dark:border-slate-700 rounded-lg"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={genLoading}
                    className="inline-flex items-center justify-center gap-2 py-2.5 px-4 text-xs font-semibold text-white bg-[#15803D] hover:bg-[#166534] dark:bg-emerald-700 dark:hover:bg-emerald-600 rounded-lg disabled:opacity-60 whitespace-nowrap"
                  >
                    {genLoading && <Loader2 className="w-4 h-4 animate-spin" />}
                    Terbitkan Tagihan
                  </button>
                </form>
              </section>

              {/* Tagihan List & Filters */}
              <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Daftar Tagihan IPL Seluruh Rumah
                  </h2>
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={tFilterBulan}
                      onChange={(e) => setTFilterBulan(e.target.value)}
                      className="px-3 py-1.5 text-xs bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
                    >
                      <option value="">Semua Bulan</option>
                      {NAMA_BULAN.map((nama, idx) => (
                        <option key={nama} value={String(idx + 1)}>
                          {nama}
                        </option>
                      ))}
                    </select>
                    <select
                      value={tFilterTahun}
                      onChange={(e) => setTFilterTahun(e.target.value)}
                      className="px-3 py-1.5 text-xs bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
                    >
                      {[now.getFullYear() - 1, now.getFullYear(), now.getFullYear() + 1].map(
                        (y) => (
                          <option key={y} value={String(y)}>
                            {y}
                          </option>
                        )
                      )}
                    </select>
                    <select
                      value={tFilterBlok}
                      onChange={(e) => setTFilterBlok(e.target.value)}
                      className="px-3 py-1.5 text-xs bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
                    >
                      <option value="SEMUA">Semua Blok</option>
                      {tagihanBlocks.map((b) => (
                        <option key={b} value={b}>
                          Blok {b}
                        </option>
                      ))}
                    </select>
                    <select
                      value={tFilterStatus}
                      onChange={(e) => setTFilterStatus(e.target.value)}
                      className="px-3 py-1.5 text-xs bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
                    >
                      <option value="SEMUA">Semua Status</option>
                      <option value="BELUM_BAYAR">Belum Bayar</option>
                      <option value="MENUNGGU_VERIFIKASI">Menunggu Verifikasi</option>
                      <option value="LUNAS">Lunas</option>
                      <option value="DITOLAK">Ditolak</option>
                    </select>
                  </div>
                </div>

                {tagihanLoading ? (
                  <div className="p-10 flex items-center justify-center gap-2 text-slate-500 dark:text-slate-400">
                    <Loader2 className="w-5 h-5 animate-spin text-[#0F294A] dark:text-sky-400" />
                    <span className="text-sm">Memuat daftar tagihan...</span>
                  </div>
                ) : tagihanList.length === 0 ? (
                  <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                    Belum ada tagihan pada filter periode ini. Gunakan form di atas untuk menerbitkan tagihan bulanan.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-600 dark:text-slate-300">
                          <th className="py-3 px-4">Rumah</th>
                          <th className="py-3 px-4">Pemilik</th>
                          <th className="py-3 px-4">Periode</th>
                          <th className="py-3 px-4">Jatuh Tempo</th>
                          <th className="py-3 px-4 text-right">Nominal</th>
                          <th className="py-3 px-4">Status</th>
                          <th className="py-3 px-4 text-right">Edit</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-sm">
                        {tagihanList.map((t) => (
                          <tr key={t.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                            <td className="py-3 px-4 font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap tabular-nums">
                              Blok {t.blok} No. {t.nomor_rumah}
                            </td>
                            <td className="py-3 px-4 text-slate-700 dark:text-slate-300">
                              {t.nama_pemilik || '-'}
                            </td>
                            <td className="py-3 px-4 text-slate-600 dark:text-slate-400 whitespace-nowrap">
                              {getNamaBulan(t.bulan)} {t.tahun}
                            </td>
                            <td className="py-3 px-4 text-slate-600 dark:text-slate-400 tabular-nums whitespace-nowrap">
                              {formatTanggalIndo(t.jatuh_tempo)}
                            </td>
                            <td className="py-3 px-4 text-right font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                              {formatRupiah(t.nominal)}
                            </td>
                            <td className="py-3 px-4">
                              <StatusTag status={t.status} />
                            </td>
                            <td className="py-3 px-4 text-right">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditTagihan(t);
                                  setEditTNominal(String(t.nominal));
                                  setEditTJatuhTempo(t.jatuh_tempo);
                                  setEditTStatus(t.status);
                                  setEditTCatatan(t.catatan_admin || '');
                                }}
                                className="px-2.5 py-1.5 text-xs font-medium text-[#0F294A] dark:text-sky-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg"
                              >
                                Ubah
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </div>
          )}

          {/* TAB 5: PENGINGAT JATUH TEMPO */}
          {activeTab === 'pengingat' && (
            <AdminPengingatView token={token} onBanner={setBanner} />
          )}

          {/* TAB 6: LAPORAN KEUANGAN */}
          {activeTab === 'laporan' && (
            <AdminLaporanView token={token} settings={settings} />
          )}

          {/* TAB 7: PENGATURAN & BACKUP */}
          {activeTab === 'pengaturan' && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <section className="lg:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 mb-1">
                  Identitas Perumahan & Tarif IPL
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mb-5">
                  Nama perumahan, nominal IPL bulanan, serta rekening pembayaran yang tampil di dashboard warga dan halaman login.
                </p>

                <form onSubmit={handleSaveSettings} className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Nama Perumahan
                      </label>
                      <input
                        type="text"
                        required
                        value={sNama}
                        onChange={(e) => setSNama(e.target.value)}
                        className="w-full px-3.5 py-2 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F294A] dark:focus:ring-sky-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Nominal IPL Bulanan Default (Rp)
                      </label>
                      <input
                        type="number"
                        required
                        min={0}
                        value={sNominal}
                        onChange={(e) => setSNominal(e.target.value)}
                        className="w-full px-3.5 py-2 text-sm font-mono tabular-nums bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F294A] dark:focus:ring-sky-500"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Alamat Perumahan
                    </label>
                    <input
                      type="text"
                      required
                      value={sAlamat}
                      onChange={(e) => setSAlamat(e.target.value)}
                      className="w-full px-3.5 py-2 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F294A] dark:focus:ring-sky-500"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Nama Bank
                      </label>
                      <input
                        type="text"
                        value={sBank}
                        onChange={(e) => setSBank(e.target.value)}
                        className="w-full px-3.5 py-2 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F294A] dark:focus:ring-sky-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Nomor Rekening
                      </label>
                      <input
                        type="text"
                        value={sRek}
                        onChange={(e) => setSRek(e.target.value)}
                        className="w-full px-3.5 py-2 text-sm font-mono bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F294A] dark:focus:ring-sky-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Atas Nama Rekening
                      </label>
                      <input
                        type="text"
                        value={sAtasNama}
                        onChange={(e) => setSAtasNama(e.target.value)}
                        className="w-full px-3.5 py-2 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F294A] dark:focus:ring-sky-500"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Informasi Pembayaran QRIS & Tunai
                    </label>
                    <input
                      type="text"
                      value={sQris}
                      onChange={(e) => setSQris(e.target.value)}
                      className="w-full px-3.5 py-2 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F294A] dark:focus:ring-sky-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Kontak Bantuan Admin (WhatsApp / Telepon)
                    </label>
                    <input
                      type="text"
                      value={sKontak}
                      onChange={(e) => setSKontak(e.target.value)}
                      className="w-full px-3.5 py-2 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F294A] dark:focus:ring-sky-500"
                    />
                  </div>

                  <div className="pt-2">
                    <button
                      type="submit"
                      disabled={sSaving}
                      className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#15803D] hover:bg-[#166534] dark:bg-emerald-700 dark:hover:bg-emerald-600 rounded-lg disabled:opacity-60"
                    >
                      {sSaving && <Loader2 className="w-4 h-4 animate-spin" />}
                      Simpan Pengaturan
                    </button>
                  </div>
                </form>
              </section>

              <div className="space-y-6">
                {/* Logo Management */}
                <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
                  <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                    Logo Perumahan
                  </h2>
                  <div className="p-4 bg-[#0F294A] dark:bg-slate-950 dark:border dark:border-slate-800 rounded-xl flex items-center justify-center">
                    <BrandMark settings={settings} logoVersion={logoVersion} lightText />
                  </div>
                  <div className="space-y-2">
                    <label className="w-full flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-[#0F294A] dark:text-sky-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg cursor-pointer transition-colors">
                      {logoUploading ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Upload className="w-4 h-4" />
                      )}
                      Unggah Logo Baru (PNG/JPG/WEBP)
                      <input
                        type="file"
                        accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                        onChange={handleLogoUpload}
                        className="sr-only"
                      />
                    </label>
                    {(settings.hasLogo || settings.logo_filename) && (
                      <button
                        type="button"
                        onClick={handleRemoveLogo}
                        className="w-full py-2 text-xs font-medium text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/60 rounded-lg transition-colors"
                      >
                        Hapus Logo Kustom
                      </button>
                    )}
                  </div>
                </section>

                {/* Database Backup */}
                <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-3">
                  <div className="flex items-center gap-2">
                    <DatabaseBackup className="w-5 h-5 text-[#0F294A] dark:text-sky-400" />
                    <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                      Backup Database Online
                    </h2>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    Unduh salinan lengkap seluruh tabel database (data warga, rumah, tagihan, pembayaran, notifikasi, dan riwayat verifikasi) secara berkala untuk arsip dan pemulihan sistem.
                  </p>
                  <div className="space-y-2 pt-1">
                    <button
                      type="button"
                      disabled={backupLoading !== null}
                      onClick={() => handleDownloadBackup('sql')}
                      className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-xs font-semibold text-white bg-[#15803D] hover:bg-[#166534] dark:bg-emerald-700 dark:hover:bg-emerald-600 rounded-lg transition-colors disabled:opacity-60"
                    >
                      {backupLoading === 'sql' ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <FileCode2 className="w-4 h-4" />
                      )}
                      Download SQL Dump (.sql)
                    </button>
                    <button
                      type="button"
                      disabled={backupLoading !== null}
                      onClick={() => handleDownloadBackup('sqlite')}
                      className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-xs font-semibold text-white bg-[#0F294A] hover:bg-[#163864] dark:bg-sky-700 dark:hover:bg-sky-600 rounded-lg transition-colors disabled:opacity-60"
                    >
                      {backupLoading === 'sqlite' ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Download className="w-4 h-4" />
                      )}
                      Download Backup SQLite (.db)
                    </button>
                    <button
                      type="button"
                      disabled={backupLoading !== null}
                      onClick={() => handleDownloadBackup('json')}
                      className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors disabled:opacity-60"
                    >
                      {backupLoading === 'json' && (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      )}
                      Download Backup JSON (.json)
                    </button>
                  </div>
                </section>
              </div>
            </div>
          )}
        </div>
      </main>

      {/* Modal: Detail Pembayaran */}
      {detailTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 dark:bg-black/75 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 w-full max-w-lg overflow-hidden shadow-xl">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Detail Pembayaran IPL
              </h3>
              <button
                type="button"
                onClick={() => setDetailTarget(null)}
                className="p-1.5 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 space-y-3 text-sm">
              <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
                <span className="text-slate-500 dark:text-slate-400">Pemilik & Rumah</span>
                <span className="font-semibold text-slate-900 dark:text-slate-100">
                  {detailTarget.nama_pemilik} (Blok {detailTarget.blok} No.{' '}
                  {detailTarget.nomor_rumah})
                </span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
                <span className="text-slate-500 dark:text-slate-400">Periode Tagihan</span>
                <span className="font-medium text-slate-900 dark:text-slate-100">
                  {getNamaBulan(detailTarget.bulan)} {detailTarget.tahun}
                </span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
                <span className="text-slate-500 dark:text-slate-400">Jumlah Pembayaran</span>
                <span className="font-mono font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                  {formatRupiah(detailTarget.jumlah_bayar)}
                </span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
                <span className="text-slate-500 dark:text-slate-400">Tanggal Transfer</span>
                <span className="tabular-nums text-slate-800 dark:text-slate-200">
                  {formatTanggalIndo(detailTarget.tanggal_transfer)}
                </span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
                <span className="text-slate-500 dark:text-slate-400">Metode Pembayaran</span>
                <span className="text-slate-800 dark:text-slate-200">{detailTarget.metode_pembayaran}</span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
                <span className="text-slate-500 dark:text-slate-400">Status Saat Ini</span>
                <StatusTag status={detailTarget.status} />
              </div>
              {detailTarget.catatan_warga && (
                <div className="py-1.5 border-b border-slate-100 dark:border-slate-800">
                  <span className="block text-xs text-slate-500 dark:text-slate-400">Catatan Warga</span>
                  <span className="text-slate-800 dark:text-slate-200">{detailTarget.catatan_warga}</span>
                </div>
              )}
              {detailTarget.verifikasi_alasan && (
                <div className="py-1.5 border-b border-slate-100 dark:border-slate-800">
                  <span className="block text-xs text-slate-500 dark:text-slate-400">Alasan / Catatan Admin</span>
                  <span className="text-rose-700 dark:text-rose-400 font-medium">
                    {detailTarget.verifikasi_alasan}
                  </span>
                </div>
              )}

              <div className="pt-3 flex flex-wrap items-center justify-between gap-2">
                {detailTarget.bukti_id && (
                  <button
                    type="button"
                    onClick={() =>
                      setViewerProof({
                        id: detailTarget.bukti_id!,
                        name: detailTarget.nama_file_asli || 'bukti',
                        mime: detailTarget.mime_type || '',
                      })
                    }
                    className="px-3.5 py-2 text-xs font-semibold text-[#0F294A] dark:text-sky-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg"
                  >
                    Lihat Bukti Transfer
                  </button>
                )}
                {detailTarget.status === 'MENUNGGU_VERIFIKASI' && (
                  <div className="flex items-center gap-2 ml-auto">
                    <button
                      type="button"
                      onClick={() => {
                        setRejectTarget(detailTarget);
                        setRejectReason('');
                      }}
                      className="px-3.5 py-2 text-xs font-semibold text-rose-800 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/60 hover:bg-rose-100 dark:hover:bg-rose-900/60 border border-rose-200 dark:border-rose-800 rounded-lg"
                    >
                      TOLAK PEMBAYARAN
                    </button>
                    <button
                      type="button"
                      onClick={() => handleApprovePayment(detailTarget.id)}
                      className="px-3.5 py-2 text-xs font-semibold text-white bg-[#15803D] hover:bg-[#166534] dark:bg-emerald-700 dark:hover:bg-emerald-600 rounded-lg"
                    >
                      TERIMA PEMBAYARAN
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Tolak Pembayaran dengan Alasan */}
      {rejectTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 dark:bg-black/75 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 w-full max-w-md overflow-hidden shadow-xl">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Tolak Pembayaran IPL
              </h3>
              <button
                type="button"
                onClick={() => setRejectTarget(null)}
                className="p-1.5 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleRejectSubmit} className="p-5 space-y-4">
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Pembayaran dari{' '}
                <strong className="text-slate-900 dark:text-slate-100">
                  {rejectTarget.nama_pemilik} (Blok {rejectTarget.blok} No.{' '}
                  {rejectTarget.nomor_rumah})
                </strong>{' '}
                sebesar <strong className="font-mono text-slate-900 dark:text-slate-100">{formatRupiah(rejectTarget.jumlah_bayar)}</strong>.
              </p>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Alasan Penolakan (Wajib diisi)
                </label>
                <textarea
                  required
                  rows={3}
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  placeholder="Contoh: Nominal transfer tidak sesuai tagihan atau bukti foto buram."
                  className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-rose-600"
                />
              </div>
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setRejectTarget(null)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={verifyingId === rejectTarget.id}
                  className="px-4 py-2 text-xs font-semibold text-white bg-rose-700 hover:bg-rose-800 rounded-lg disabled:opacity-60"
                >
                  Tolak Pembayaran
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Tambah / Edit Warga & Rumah */}
      {wargaModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 dark:bg-black/75 p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 w-full max-w-lg overflow-hidden shadow-xl my-8">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                {editingWarga ? 'Edit Data Warga & Rumah' : 'Tambah Warga & Akun Login Baru'}
              </h3>
              <button
                type="button"
                onClick={() => setWargaModalOpen(false)}
                className="p-1.5 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveWarga} className="p-5 space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Nama Pemilik Rumah
                  </label>
                  <input
                    type="text"
                    required
                    value={wNama}
                    onChange={(e) => setWNama(e.target.value)}
                    placeholder="Contoh: Budi Santoso"
                    className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 border border-slate-300 dark:border-slate-700 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Nomor Telepon / WhatsApp
                  </label>
                  <input
                    type="tel"
                    required
                    value={wTelp}
                    onChange={(e) => setWTelp(e.target.value)}
                    placeholder="0812xxxxxxxx"
                    className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 border border-slate-300 dark:border-slate-700 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Alamat Email Warga (Opsional — untuk notifikasi pengingat email)
                </label>
                <input
                  type="email"
                  value={wEmail}
                  onChange={(e) => setWEmail(e.target.value)}
                  placeholder="warga@email.com"
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 border border-slate-300 dark:border-slate-700 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Blok
                  </label>
                  <input
                    type="text"
                    required
                    value={wBlok}
                    onChange={(e) => setWBlok(e.target.value)}
                    placeholder="A"
                    className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 border border-slate-300 dark:border-slate-700 rounded-lg uppercase"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    No. Rumah
                  </label>
                  <input
                    type="text"
                    required
                    value={wNoRumah}
                    onChange={(e) => setWNoRumah(e.target.value)}
                    placeholder="12"
                    className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 border border-slate-300 dark:border-slate-700 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Tipe Rumah
                  </label>
                  <input
                    type="text"
                    value={wTipe}
                    onChange={(e) => setWTipe(e.target.value)}
                    placeholder="36/72"
                    className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 border border-slate-300 dark:border-slate-700 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Status Huni
                  </label>
                  <select
                    value={wStatusHuni}
                    onChange={(e) => setWStatusHuni(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
                  >
                    <option value="Dihuni">Dihuni</option>
                    <option value="Disewakan">Disewakan</option>
                    <option value="Kosong">Kosong</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Nominal IPL Khusus Rumah Ini (Opsional — kosongkan untuk tarif default{' '}
                  {formatRupiah(settings.nominal_ipl_default)})
                </label>
                <input
                  type="number"
                  min={0}
                  value={wNominalKhusus}
                  onChange={(e) => setWNominalKhusus(e.target.value)}
                  placeholder="Kosongkan jika mengikuti tarif default"
                  className="w-full px-3 py-2 text-sm font-mono bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 border border-slate-300 dark:border-slate-700 rounded-lg"
                />
              </div>

              <div className="pt-2 border-t border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Username Login Warga
                  </label>
                  <input
                    type="text"
                    required
                    value={wUsername}
                    onChange={(e) => setWUsername(e.target.value)}
                    placeholder="Contoh: warga_a12"
                    className="w-full px-3 py-2 text-sm font-mono bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 border border-slate-300 dark:border-slate-700 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    {editingWarga
                      ? 'Password Baru (Kosongkan jika tidak diubah)'
                      : 'Password Login Warga (min. 6 karakter)'}
                  </label>
                  <input
                    type="password"
                    required={!editingWarga}
                    value={wPassword}
                    onChange={(e) => setWPassword(e.target.value)}
                    placeholder={editingWarga ? 'Biarkan kosong jika tetap' : 'Minimal 6 karakter'}
                    className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 border border-slate-300 dark:border-slate-700 rounded-lg"
                  />
                </div>
              </div>

              {editingWarga ? (
                <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 pt-1">
                  <input
                    type="checkbox"
                    checked={wStatusAktif}
                    onChange={(e) => setWStatusAktif(e.target.checked)}
                    className="rounded border-slate-300 dark:border-slate-600"
                  />
                  Akun warga aktif (izinkan login)
                </label>
              ) : (
                <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 pt-1">
                  <input
                    type="checkbox"
                    checked={wAutoBill}
                    onChange={(e) => setWAutoBill(e.target.checked)}
                    className="rounded border-slate-300 dark:border-slate-600"
                  />
                  Buat tagihan IPL bulan berjalan secara otomatis
                </label>
              )}

              <div className="flex items-center justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setWargaModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={wSaving}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#15803D] hover:bg-[#166534] dark:bg-emerald-700 dark:hover:bg-emerald-600 rounded-lg disabled:opacity-60"
                >
                  {wSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  {editingWarga ? 'Simpan Perubahan' : 'Simpan & Buat Akun'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Riwayat Pembayaran Per Rumah */}
      {historyModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 dark:bg-black/75 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 w-full max-w-2xl max-h-[85vh] flex flex-col overflow-hidden shadow-xl">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
              <div>
                <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  Riwayat Rumah Blok {String(historyModal.rumah.blok)} No.{' '}
                  {String(historyModal.rumah.nomor_rumah)}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Pemilik: {String(historyModal.rumah.nama_pemilik || '-')} · Telp:{' '}
                  {String(historyModal.rumah.nomor_telepon || '-')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setHistoryModal(null)}
                className="p-1.5 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 overflow-y-auto space-y-5">
              <div>
                <h4 className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                  Riwayat Tagihan IPL
                </h4>
                {historyModal.tagihan.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400">Belum ada tagihan.</p>
                ) : (
                  <div className="border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300">
                        <tr>
                          <th className="py-2 px-3">Periode</th>
                          <th className="py-2 px-3 text-right">Nominal</th>
                          <th className="py-2 px-3">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-slate-800 dark:text-slate-200">
                        {historyModal.tagihan.map((t) => (
                          <tr key={t.id}>
                            <td className="py-2 px-3 font-medium">
                              {getNamaBulan(t.bulan)} {t.tahun}
                            </td>
                            <td className="py-2 px-3 text-right font-mono tabular-nums">
                              {formatRupiah(t.nominal)}
                            </td>
                            <td className="py-2 px-3">
                              <StatusTag status={t.status} />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              <div>
                <h4 className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                  Riwayat Unggahan Bukti Pembayaran
                </h4>
                {historyModal.pembayaran.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400">Belum ada unggahan pembayaran.</p>
                ) : (
                  <div className="border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300">
                        <tr>
                          <th className="py-2 px-3">Periode</th>
                          <th className="py-2 px-3">Tgl Transfer</th>
                          <th className="py-2 px-3 text-right">Jumlah</th>
                          <th className="py-2 px-3">Status</th>
                          <th className="py-2 px-3 text-right">Bukti</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-slate-800 dark:text-slate-200">
                        {historyModal.pembayaran.map((p) => (
                          <tr key={p.id}>
                            <td className="py-2 px-3">
                              {getNamaBulan(p.bulan)} {p.tahun}
                            </td>
                            <td className="py-2 px-3 tabular-nums">
                              {formatTanggalIndo(p.tanggal_transfer)}
                            </td>
                            <td className="py-2 px-3 text-right font-mono tabular-nums">
                              {formatRupiah(p.jumlah_bayar)}
                            </td>
                            <td className="py-2 px-3">
                              <StatusTag status={p.status} />
                            </td>
                            <td className="py-2 px-3 text-right">
                              {p.bukti_id ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setViewerProof({
                                      id: p.bukti_id!,
                                      name: p.nama_file_asli || 'bukti',
                                      mime: p.mime_type || '',
                                    })
                                  }
                                  className="text-[#0F294A] dark:text-sky-400 font-semibold hover:underline"
                                >
                                  Lihat
                                </button>
                              ) : (
                                '-'
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Resolve Forgot Password Ticket */}
      {resolveTicket && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 dark:bg-black/75 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 w-full max-w-md overflow-hidden shadow-xl">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Reset Password Akun Warga
              </h3>
              <button
                type="button"
                onClick={() => setResolveTicket(null)}
                className="p-1.5 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleResolveReset} className="p-5 space-y-4">
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Username: <strong className="font-mono text-slate-900 dark:text-slate-100">{resolveTicket.username}</strong> ·{' '}
                {resolveTicket.nama_pelapor} ({resolveTicket.blok_rumah}). Masukkan password baru untuk warga ini lalu informasikan melalui WhatsApp/telepon ({resolveTicket.nomor_telepon}).
              </p>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Password Baru (min. 6 karakter, atau kosongkan untuk tandai selesai)
                </label>
                <input
                  type="text"
                  value={resolveNewPass}
                  onChange={(e) => setResolveNewPass(e.target.value)}
                  placeholder="Contoh: warga1234"
                  className="w-full px-3.5 py-2 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 border border-slate-300 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setResolveTicket(null)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={resolving}
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#15803D] hover:bg-[#166534] dark:bg-emerald-700 dark:hover:bg-emerald-600 rounded-lg"
                >
                  Simpan & Selesaikan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Edit Individual Tagihan */}
      {editTagihan && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 dark:bg-black/75 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 w-full max-w-md overflow-hidden shadow-xl">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Ubah Tagihan Blok {editTagihan.blok} No. {editTagihan.nomor_rumah}
              </h3>
              <button
                type="button"
                onClick={() => setEditTagihan(null)}
                className="p-1.5 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveTagihanEdit} className="p-5 space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Nominal (Rp)
                </label>
                <input
                  type="number"
                  required
                  min={0}
                  value={editTNominal}
                  onChange={(e) => setEditTNominal(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Jatuh Tempo
                </label>
                <input
                  type="date"
                  required
                  value={editTJatuhTempo}
                  onChange={(e) => setEditTJatuhTempo(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Status
                </label>
                <select
                  value={editTStatus}
                  onChange={(e) => setEditTStatus(e.target.value as TagihanStatus)}
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
                >
                  <option value="BELUM_BAYAR">Belum Bayar</option>
                  <option value="MENUNGGU_VERIFIKASI">Menunggu Verifikasi</option>
                  <option value="LUNAS">Lunas</option>
                  <option value="DITOLAK">Ditolak</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Catatan Admin
                </label>
                <input
                  type="text"
                  value={editTCatatan}
                  onChange={(e) => setEditTCatatan(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditTagihan(null)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#0F294A] hover:bg-[#163864] dark:bg-sky-700 dark:hover:bg-sky-600 rounded-lg"
                >
                  Simpan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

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
    </div>
  );
}
