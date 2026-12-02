import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  BookOpen,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Edit3,
  HelpCircle,
  Loader2,
  Pin,
  PinOff,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { apiRequest, formatTanggalIndo } from '../lib/format';
import type { SopItem, SopKategori } from '../types';

interface AdminBantuanSopViewProps {
  token: string;
  onBanner: (banner: { type: 'ok' | 'err'; text: string } | null) => void;
}

const SOP_KATEGORI_OPTIONS: SopKategori[] = [
  'Penagihan Bulanan',
  'Verifikasi Pembayaran',
  'Data Warga & Akun',
  'Pengingat & Komunikasi',
  'Laporan & Arsip',
  'Operasional Umum',
];

const SOP_TEMPLATES: Array<{
  label: string;
  kategori: SopKategori;
  judul: string;
  ringkasan: string;
  langkahSop: string;
}> = [
  {
    label: 'SOP Penanganan Tunggakan',
    kategori: 'Pengingat & Komunikasi',
    judul: 'SOP Penanganan Warga Menunggak Lebih dari 2 Bulan',
    ringkasan: 'Tahapan persuasif penagihan IPL untuk rumah yang menunggak melewati batas waktu 2 siklus.',
    langkahSop:
      '1. Buka tab "Laporan Keuangan" atau "Data Warga & Rumah" dan filter "Ada Tunggakan".\n2. Kirim pengingat sopan terlebih dahulu melalui fitur Pengingat Jatuh Tempo (WhatsApp/Email).\n3. Jika belum ada respons setelah 7 hari, hubungi pemilik rumah secara personal oleh koordinator blok.\n4. Catat kesepakatan cicilan atau jadwal bayar di kolom Catatan Admin pada menu Tagihan IPL.',
  },
  {
    label: 'SOP Serah Terima Pengurus',
    kategori: 'Operasional Umum',
    judul: 'SOP Serah Terima Admin & Pengurus Baru',
    ringkasan: 'Checklist wajib saat pergantian bendahara atau admin pengelola portal IPL.',
    langkahSop:
      '1. Pastikan seluruh antrean "Verifikasi Pembayaran" bulan berjalan sudah diproses.\n2. Unduh laporan keuangan akhir periode (Excel & PDF) dan simpan arsip backup database (.db / .json).\n3. Perbarui data kontak admin di menu "Pengaturan & Backup" agar warga menghubungi nomor pengurus aktif.\n4. Pengurus baru wajib mengganti password admin melalui menu "Ganti Password" setelah serah terima selesai.',
  },
  {
    label: 'FAQ Pembayaran Tunai',
    kategori: 'Verifikasi Pembayaran',
    judul: 'FAQ: Bagaimana Mencatat Warga yang Membayar Tunai di Pos/Sekretariat?',
    ringkasan: 'Cara pencatatan pembayaran tunai agar kwitansi digital dan kas portal tetap sinkron.',
    langkahSop:
      '1. Terima uang tunai dan berikan tanda terima sementara atau foto kuitansi tulis.\n2. Warga tetap dapat mengunggah foto kuitansi tersebut dengan metode "Tunai" dari akunnya, atau admin mengubah status tagihan langsung di menu "Tagihan IPL" -> klik "Ubah".\n3. Ubah status menjadi "Lunas" dan isi catatan admin (misal: "Diterima tunai oleh Bendahara tanggal ...").',
  },
];

function getKategoriStyle(kategori: SopKategori): string {
  switch (kategori) {
    case 'Penagihan Bulanan':
      return 'bg-sky-50 dark:bg-sky-950/60 text-sky-800 dark:text-sky-300 border-sky-200 dark:border-sky-800';
    case 'Verifikasi Pembayaran':
      return 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800';
    case 'Data Warga & Akun':
      return 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-800 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800';
    case 'Pengingat & Komunikasi':
      return 'bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800';
    case 'Laporan & Arsip':
      return 'bg-purple-50 dark:bg-purple-950/60 text-purple-800 dark:text-purple-300 border-purple-200 dark:border-purple-800';
    default:
      return 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700';
  }
}

export function AdminBantuanSopView({ token, onBanner }: AdminBantuanSopViewProps) {
  const [items, setItems] = useState<SopItem[]>([]);
  const [loading, setLoading] = useState(true);

  // Filter & expand state
  const [searchQuery, setSearchQuery] = useState('');
  const [kategoriFilter, setKategoriFilter] = useState<'SEMUA' | SopKategori>('SEMUA');
  const [onlyPinned, setOnlyPinned] = useState(false);
  const [expandedIds, setExpandedIds] = useState<number[]>([]);
  const [copiedId, setCopiedId] = useState<number | null>(null);

  // Create / Edit modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<SopItem | null>(null);
  const [formJudul, setFormJudul] = useState('');
  const [formKategori, setFormKategori] = useState<SopKategori>('Operasional Umum');
  const [formRingkasan, setFormRingkasan] = useState('');
  const [formLangkah, setFormLangkah] = useState('');
  const [formPinned, setFormPinned] = useState(false);
  const [formUrutan, setFormUrutan] = useState('0');
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<number | null>(null);

  const loadSop = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{ items: SopItem[] }>('/api/admin/sop', {}, token);
      setItems(res.items);
      // Expand pinned items on first load so new admins immediately see key SOPs
      setExpandedIds((prev) => {
        if (prev.length > 0) return prev;
        const pinned = res.items.filter((i) => i.is_pinned === 1).map((i) => i.id);
        return pinned.length > 0 ? pinned.slice(0, 2) : res.items.slice(0, 1).map((i) => i.id);
      });
    } catch (err: unknown) {
      onBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal memuat pusat bantuan & SOP.',
      });
    } finally {
      setLoading(false);
    }
  }, [token, onBanner]);

  useEffect(() => {
    loadSop();
  }, [loadSop]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      if (kategoriFilter !== 'SEMUA' && item.kategori !== kategoriFilter) {
        return false;
      }
      if (onlyPinned && item.is_pinned !== 1) {
        return false;
      }
      if (!q) return true;
      return (
        item.judul.toLowerCase().includes(q) ||
        item.ringkasan.toLowerCase().includes(q) ||
        item.langkah_sop.toLowerCase().includes(q) ||
        item.kategori.toLowerCase().includes(q)
      );
    });
  }, [items, searchQuery, kategoriFilter, onlyPinned]);

  const pinnedCount = useMemo(() => items.filter((i) => i.is_pinned === 1).length, [items]);

  function toggleExpand(id: number) {
    setExpandedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }

  function handleExpandAll() {
    const allFilteredIds = filteredItems.map((i) => i.id);
    const allOpen =
      allFilteredIds.length > 0 && allFilteredIds.every((id) => expandedIds.includes(id));
    if (allOpen) {
      setExpandedIds([]);
    } else {
      setExpandedIds(allFilteredIds);
    }
  }

  function openCreateModal() {
    setEditingItem(null);
    setFormJudul('');
    setFormKategori('Operasional Umum');
    setFormRingkasan('');
    setFormLangkah('');
    setFormPinned(false);
    setFormUrutan(String(items.length + 1));
    setModalOpen(true);
  }

  function openEditModal(item: SopItem) {
    setEditingItem(item);
    setFormJudul(item.judul);
    setFormKategori(item.kategori);
    setFormRingkasan(item.ringkasan);
    setFormLangkah(item.langkah_sop);
    setFormPinned(item.is_pinned === 1);
    setFormUrutan(String(item.urutan ?? 0));
    setModalOpen(true);
  }

  async function handleSaveForm(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    onBanner(null);

    const payload = {
      judul: formJudul.trim(),
      kategori: formKategori,
      ringkasan: formRingkasan.trim(),
      langkahSop: formLangkah.trim(),
      isPinned: formPinned,
      urutan: Number(formUrutan) || 0,
    };

    try {
      if (editingItem) {
        const res = await apiRequest<{ message: string; item: SopItem }>(
          `/api/admin/sop/${editingItem.id}`,
          { method: 'PUT', body: JSON.stringify(payload) },
          token
        );
        onBanner({ type: 'ok', text: res.message });
      } else {
        const res = await apiRequest<{ message: string; item: SopItem }>(
          '/api/admin/sop',
          { method: 'POST', body: JSON.stringify(payload) },
          token
        );
        onBanner({ type: 'ok', text: res.message });
        if (res.item?.id) {
          setExpandedIds((prev) => [...prev, res.item.id]);
        }
      }
      setModalOpen(false);
      await loadSop();
    } catch (err: unknown) {
      onBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal menyimpan SOP / FAQ.',
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleTogglePin(item: SopItem) {
    setBusyId(item.id);
    onBanner(null);
    try {
      const res = await apiRequest<{ message: string }>(
        `/api/admin/sop/${item.id}`,
        {
          method: 'PUT',
          body: JSON.stringify({
            judul: item.judul,
            kategori: item.kategori,
            ringkasan: item.ringkasan,
            langkahSop: item.langkah_sop,
            isPinned: item.is_pinned !== 1,
            urutan: item.urutan,
          }),
        },
        token
      );
      onBanner({ type: 'ok', text: res.message });
      await loadSop();
    } catch (err: unknown) {
      onBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal mengubah status sematan SOP.',
      });
    } finally {
      setBusyId(null);
    }
  }

  async function handleDelete(item: SopItem) {
    setBusyId(item.id);
    onBanner(null);
    try {
      const res = await apiRequest<{ message: string }>(
        `/api/admin/sop/${item.id}`,
        { method: 'DELETE' },
        token
      );
      onBanner({ type: 'ok', text: res.message });
      setExpandedIds((prev) => prev.filter((id) => id !== item.id));
      await loadSop();
    } catch (err: unknown) {
      onBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal menghapus catatan SOP.',
      });
    } finally {
      setBusyId(null);
    }
  }

  async function handleCopySop(item: SopItem) {
    const content = [
      `*${item.judul}*`,
      `Kategori: ${item.kategori}`,
      item.ringkasan ? `\n${item.ringkasan}` : '',
      `\n${item.langkah_sop}`,
    ]
      .filter(Boolean)
      .join('\n');

    try {
      await navigator.clipboard.writeText(content);
      setCopiedId(item.id);
      setTimeout(() => setCopiedId((curr) => (curr === item.id ? null : curr)), 2000);
    } catch {
      onBanner({ type: 'err', text: 'Gagal menyalin teks SOP ke clipboard.' });
    }
  }

  const allFilteredExpanded =
    filteredItems.length > 0 && filteredItems.every((i) => expandedIds.includes(i.id));

  return (
    <div className="space-y-6">
      {/* Header & Onboarding Summary */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="p-2.5 rounded-xl bg-[#0F294A]/10 dark:bg-sky-950/60 text-[#0F294A] dark:text-sky-300 shrink-0">
              <HelpCircle className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Pusat Bantuan, FAQ &amp; Buku Panduan SOP Pengurus IPL
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-2xl leading-relaxed">
                Catat, perbarui, dan dokumentasikan Prosedur Standar Operasional (SOP) pengelolaan iuran lingkungan agar pengurus atau admin baru dapat langsung memahami alur kerja secara seragam.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#15803D] hover:bg-[#166534] dark:bg-emerald-700 dark:hover:bg-emerald-600 rounded-lg transition-colors shrink-0 self-start lg:self-auto"
          >
            <Plus className="w-4 h-4" />
            Catat SOP / FAQ Baru
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-5 pt-5 border-t border-slate-100 dark:border-slate-800">
          <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-800">
            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Total Dokumen SOP &amp; FAQ
            </span>
            <p className="text-lg font-bold text-slate-900 dark:text-slate-100 tabular-nums mt-0.5">
              {items.length} Panduan
            </p>
          </div>
          <div className="p-3.5 rounded-lg bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-800/60">
            <span className="text-[11px] font-medium text-amber-800 dark:text-amber-300">
              SOP Prioritas Pengurus Baru
            </span>
            <p className="text-lg font-bold text-amber-900 dark:text-amber-200 tabular-nums mt-0.5">
              {pinnedCount} Disematkan
            </p>
          </div>
          <div className="p-3.5 rounded-lg bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-800/60">
            <span className="text-[11px] font-medium text-emerald-800 dark:text-emerald-300">
              Cakupan Topik Operasional
            </span>
            <p className="text-lg font-bold text-emerald-900 dark:text-emerald-200 tabular-nums mt-0.5">
              {new Set(items.map((i) => i.kategori)).size} Kategori
            </p>
          </div>
        </div>
      </section>

      {/* Search & Category Filter Bar */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-3">
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari judul SOP, pertanyaan FAQ, atau kata kunci langkah kerja..."
              className="w-full pl-10 pr-9 py-2 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F294A] dark:focus:ring-sky-500"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Hapus pencarian"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={kategoriFilter}
              onChange={(e) => setKategoriFilter(e.target.value as 'SEMUA' | SopKategori)}
              className="px-3 py-2 text-xs font-medium bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F294A] dark:focus:ring-sky-500"
            >
              <option value="SEMUA">Semua Kategori</option>
              {SOP_KATEGORI_OPTIONS.map((kat) => (
                <option key={kat} value={kat}>
                  {kat}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => setOnlyPinned((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border transition-colors ${
                onlyPinned
                  ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-700'
                  : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700'
              }`}
            >
              <Pin className="w-3.5 h-3.5" />
              Prioritas Saja
            </button>

            <button
              type="button"
              onClick={handleExpandAll}
              disabled={filteredItems.length === 0}
              className="px-3 py-2 text-xs font-medium text-[#0F294A] dark:text-sky-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors disabled:opacity-50"
            >
              {allFilteredExpanded ? 'Tutup Semua' : 'Buka Semua'}
            </button>
          </div>
        </div>
      </section>

      {/* SOP & FAQ List */}
      <section className="space-y-3">
        {loading ? (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 flex items-center justify-center gap-2 text-slate-500 dark:text-slate-400">
            <Loader2 className="w-5 h-5 animate-spin text-[#0F294A] dark:text-sky-400" />
            <span className="text-sm">Memuat daftar SOP &amp; FAQ pengurus...</span>
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center space-y-3">
            <BookOpen className="w-8 h-8 text-slate-400 dark:text-slate-500 mx-auto" />
            <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
              {items.length === 0
                ? 'Belum ada catatan SOP atau FAQ yang tersimpan.'
                : 'Tidak ada SOP atau FAQ yang sesuai dengan pencarian/filter Anda.'}
            </p>
            <div className="flex items-center justify-center gap-2">
              {items.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setKategoriFilter('SEMUA');
                    setOnlyPinned(false);
                  }}
                  className="px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg"
                >
                  Reset Filter
                </button>
              )}
              <button
                type="button"
                onClick={openCreateModal}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#15803D] hover:bg-[#166534] dark:bg-emerald-700 dark:hover:bg-emerald-600 rounded-lg"
              >
                <Plus className="w-3.5 h-3.5" />
                Catat SOP Baru
              </button>
            </div>
          </div>
        ) : (
          filteredItems.map((item) => {
            const isExpanded = expandedIds.includes(item.id);
            const lines = item.langkah_sop
              .split('\n')
              .map((l) => l.trim())
              .filter(Boolean);

            return (
              <article
                key={item.id}
                className={`bg-white dark:bg-slate-900 border rounded-xl overflow-hidden transition-colors ${
                  item.is_pinned === 1
                    ? 'border-amber-300 dark:border-amber-800/80'
                    : 'border-slate-200 dark:border-slate-800'
                }`}
              >
                {/* Card Header (clickable accordion trigger) */}
                <div className="p-4 sm:p-5 flex items-start justify-between gap-4">
                  <button
                    type="button"
                    onClick={() => toggleExpand(item.id)}
                    aria-expanded={isExpanded}
                    className="flex-1 text-left min-w-0 group"
                  >
                    <div className="flex flex-wrap items-center gap-2 mb-1.5">
                      <span
                        className={`px-2 py-0.5 text-[11px] font-semibold rounded-md border whitespace-nowrap ${getKategoriStyle(
                          item.kategori
                        )}`}
                      >
                        {item.kategori}
                      </span>
                      {item.is_pinned === 1 && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-semibold rounded-md bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                          <Pin className="w-3 h-3" />
                          Prioritas Pengurus Baru
                        </span>
                      )}
                      {item.urutan > 0 && (
                        <span className="text-[11px] font-mono text-slate-400 dark:text-slate-500 tabular-nums">
                          #{item.urutan}
                        </span>
                      )}
                    </div>

                    <h3 className="text-sm sm:text-base font-semibold text-slate-900 dark:text-slate-100 group-hover:text-[#0F294A] dark:group-hover:text-sky-300 transition-colors">
                      {item.judul}
                    </h3>

                    {item.ringkasan && (
                      <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
                        {item.ringkasan}
                      </p>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => toggleExpand(item.id)}
                    aria-label={isExpanded ? 'Tutup detail SOP' : 'Buka detail SOP'}
                    className="p-2 rounded-lg text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
                  >
                    {isExpanded ? (
                      <ChevronUp className="w-4 h-4" />
                    ) : (
                      <ChevronDown className="w-4 h-4" />
                    )}
                  </button>
                </div>

                {/* Expanded Content */}
                {isExpanded && (
                  <div className="px-4 sm:px-5 pb-4 sm:pb-5 pt-3 border-t border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 space-y-4">
                    <div className="space-y-2">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        Langkah Operasional / Jawaban Panduan
                      </p>
                      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-3.5 sm:p-4 space-y-2">
                        {lines.map((line, idx) => {
                          const numberedMatch = line.match(/^(\d+[.)])\s*(.+)$/);
                          if (numberedMatch) {
                            return (
                              <div key={idx} className="flex items-start gap-2.5 text-xs sm:text-sm">
                                <span className="inline-flex items-center justify-center min-w-[22px] h-[22px] px-1.5 rounded-md bg-[#0F294A] dark:bg-sky-800 text-white text-[11px] font-semibold tabular-nums shrink-0 mt-0.5">
                                  {numberedMatch[1].replace(/[.)]/g, '')}
                                </span>
                                <span className="text-slate-700 dark:text-slate-200 leading-relaxed">
                                  {numberedMatch[2]}
                                </span>
                              </div>
                            );
                          }
                          return (
                            <p
                              key={idx}
                              className="text-xs sm:text-sm text-slate-700 dark:text-slate-200 leading-relaxed"
                            >
                              {line}
                            </p>
                          );
                        })}
                      </div>
                    </div>

                    {/* Metadata & Actions */}
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-1">
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        Dicatat/diperbarui oleh{' '}
                        <span className="font-medium text-slate-700 dark:text-slate-300">
                          {item.admin_username}
                        </span>{' '}
                        ·{' '}
                        <span className="tabular-nums">
                          {formatTanggalIndo(item.updated_at)}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleCopySop(item)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 rounded-lg"
                        >
                          {copiedId === item.id ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                              Tersalin
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" />
                              Salin SOP
                            </>
                          )}
                        </button>

                        <button
                          type="button"
                          disabled={busyId === item.id}
                          onClick={() => handleTogglePin(item)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/60 hover:bg-amber-100 dark:hover:bg-amber-900/60 border border-amber-200 dark:border-amber-800 rounded-lg disabled:opacity-50"
                        >
                          {item.is_pinned === 1 ? (
                            <>
                              <PinOff className="w-3.5 h-3.5" />
                              Lepas Sematan
                            </>
                          ) : (
                            <>
                              <Pin className="w-3.5 h-3.5" />
                              Sematkan
                            </>
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => openEditModal(item)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-[#0F294A] dark:text-sky-300 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 rounded-lg"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          Ubah
                        </button>

                        <button
                          type="button"
                          disabled={busyId === item.id}
                          onClick={() => {
                            if (
                              window.confirm(
                                `Hapus catatan SOP "${item.judul}" dari Pusat Bantuan?`
                              )
                            ) {
                              handleDelete(item);
                            }
                          }}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/60 hover:bg-rose-100 dark:hover:bg-rose-900/60 border border-rose-200 dark:border-rose-800 rounded-lg disabled:opacity-50"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Hapus
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </article>
            );
          })
        )}
      </section>

      {/* Modal: Create / Edit SOP or FAQ */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 dark:bg-black/75 p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 w-full max-w-2xl overflow-hidden shadow-xl my-8">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
              <div>
                <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  {editingItem
                    ? 'Ubah Catatan SOP / FAQ'
                    : 'Catat Prosedur SOP / FAQ Baru'}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Dokumentasi ini akan langsung tersedia bagi seluruh admin dan pengurus baru.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveForm} className="p-5 space-y-4">
              {!editingItem && (
                <div className="flex flex-wrap items-center gap-1.5 pb-1">
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 mr-1">
                    Template cepat:
                  </span>
                  {SOP_TEMPLATES.map((tpl) => (
                    <button
                      key={tpl.label}
                      type="button"
                      onClick={() => {
                        setFormKategori(tpl.kategori);
                        setFormJudul(tpl.judul);
                        setFormRingkasan(tpl.ringkasan);
                        setFormLangkah(tpl.langkahSop);
                      }}
                      className="px-2.5 py-1 text-[11px] font-medium text-[#0F294A] dark:text-sky-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-md transition-colors"
                    >
                      {tpl.label}
                    </button>
                  ))}
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Judul SOP / Pertanyaan FAQ
                </label>
                <input
                  type="text"
                  required
                  minLength={3}
                  maxLength={150}
                  value={formJudul}
                  onChange={(e) => setFormJudul(e.target.value)}
                  placeholder="Contoh: SOP Verifikasi Pembayaran Transfer Bank"
                  className="w-full px-3.5 py-2 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F294A] dark:focus:ring-sky-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Kategori SOP
                  </label>
                  <select
                    value={formKategori}
                    onChange={(e) => setFormKategori(e.target.value as SopKategori)}
                    className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F294A] dark:focus:ring-sky-500"
                  >
                    {SOP_KATEGORI_OPTIONS.map((kat) => (
                      <option key={kat} value={kat}>
                        {kat}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Nomor Urut Tampil
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={9999}
                    value={formUrutan}
                    onChange={(e) => setFormUrutan(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F294A] dark:focus:ring-sky-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Ringkasan Singkat (Opsional)
                </label>
                <input
                  type="text"
                  maxLength={300}
                  value={formRingkasan}
                  onChange={(e) => setFormRingkasan(e.target.value)}
                  placeholder="Tujuan atau ringkasan singkat prosedur ini dalam 1-2 kalimat..."
                  className="w-full px-3.5 py-2 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F294A] dark:focus:ring-sky-500"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Langkah-langkah SOP / Penjelasan Detail
                </label>
                <textarea
                  required
                  minLength={10}
                  maxLength={5000}
                  rows={6}
                  value={formLangkah}
                  onChange={(e) => setFormLangkah(e.target.value)}
                  placeholder={'1. Buka menu ...\n2. Pastikan data ...\n3. Klik simpan ...'}
                  className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F294A] dark:focus:ring-sky-500"
                />
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                  Tips: Awali tiap baris dengan angka (1., 2., 3.) agar otomatis tampil sebagai daftar langkah bernomor.
                </p>
              </div>

              <label className="flex items-center gap-2.5 p-3 rounded-lg bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/70 cursor-pointer">
                <input
                  type="checkbox"
                  checked={formPinned}
                  onChange={(e) => setFormPinned(e.target.checked)}
                  className="w-4 h-4 rounded border-slate-300 text-[#0F294A] focus:ring-[#0F294A]"
                />
                <span className="text-xs font-medium text-amber-900 dark:text-amber-200">
                  Sematkan di bagian atas sebagai SOP wajib bagi pengurus baru
                </span>
              </label>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#15803D] hover:bg-[#166534] dark:bg-emerald-700 dark:hover:bg-emerald-600 rounded-lg disabled:opacity-60"
                >
                  {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  {editingItem ? 'Simpan Perubahan' : 'Simpan SOP / FAQ'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
