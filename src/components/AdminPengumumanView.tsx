import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  Loader2,
  Megaphone,
  Send,
  Trash2,
} from 'lucide-react';
import { apiRequest, formatTanggalIndo } from '../lib/format';
import type { PengumumanItem, PengumumanKategori } from '../types';

interface AdminPengumumanViewProps {
  token: string;
  onBanner: (banner: { type: 'ok' | 'err'; text: string } | null) => void;
}

const KATEGORI_OPTIONS: PengumumanKategori[] = [
  'Umum',
  'Kerja Bakti',
  'Perbaikan',
  'Keamanan',
  'Penting',
];

const QUICK_TEMPLATES: Array<{
  label: string;
  kategori: PengumumanKategori;
  judul: string;
  isi: string;
}> = [
  {
    label: 'Kerja Bakti',
    kategori: 'Kerja Bakti',
    judul: 'Jadwal Kerja Bakti Lingkungan',
    isi: 'Diberitahukan kepada seluruh warga bahwa akan dilaksanakan kerja bakti pembersihan selokan dan area taman perumahan pada hari Minggu pukul 07.00 WIB. Mohon partisipasi dari setiap rumah.',
  },
  {
    label: 'Perbaikan Jalan',
    kategori: 'Perbaikan',
    judul: 'Informasi Perbaikan Jalan & Akses Blok',
    isi: 'Akan dilakukan pekerjaan perbaikan jalan/paving di area perumahan. Mohon warga menyesuaikan parkir kendaraan agar tidak mengganggu proses pengerjaan. Terima kasih atas pengertiannya.',
  },
  {
    label: 'Keamanan',
    kategori: 'Keamanan',
    judul: 'Imbauan Keamanan & Portal Malam',
    isi: 'Demi menjaga ketertiban dan keamanan bersama, gerbang utama perumahan diberlakukan sistem satu pintu mulai pukul 23.00 WIB. Tamu yang menginap harap melapor ke pos keamanan.',
  },
];

function getKategoriBadgeClass(kategori: PengumumanKategori): string {
  switch (kategori) {
    case 'Kerja Bakti':
      return 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800';
    case 'Perbaikan':
      return 'bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800';
    case 'Keamanan':
      return 'bg-sky-50 dark:bg-sky-950/60 text-sky-800 dark:text-sky-300 border-sky-200 dark:border-sky-800';
    case 'Penting':
      return 'bg-rose-50 dark:bg-rose-950/60 text-rose-800 dark:text-rose-300 border-rose-200 dark:border-rose-800';
    default:
      return 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700';
  }
}

export function AdminPengumumanView({ token, onBanner }: AdminPengumumanViewProps) {
  const [items, setItems] = useState<PengumumanItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [posting, setPosting] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  const [judul, setJudul] = useState('');
  const [kategori, setKategori] = useState<PengumumanKategori>('Umum');
  const [isi, setIsi] = useState('');

  const loadPengumuman = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{ items: PengumumanItem[] }>(
        '/api/admin/pengumuman',
        {},
        token
      );
      setItems(res.items);
    } catch (err: unknown) {
      onBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal memuat daftar pengumuman.',
      });
    } finally {
      setLoading(false);
    }
  }, [token, onBanner]);

  useEffect(() => {
    loadPengumuman();
  }, [loadPengumuman]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setPosting(true);
    onBanner(null);
    try {
      const res = await apiRequest<{ message: string; item: PengumumanItem }>(
        '/api/admin/pengumuman',
        {
          method: 'POST',
          body: JSON.stringify({
            judul: judul.trim(),
            kategori,
            isi: isi.trim(),
          }),
        },
        token
      );
      setJudul('');
      setIsi('');
      setKategori('Umum');
      onBanner({ type: 'ok', text: res.message });
      await loadPengumuman();
    } catch (err: unknown) {
      onBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal memposting pengumuman.',
      });
    } finally {
      setPosting(false);
    }
  }

  async function handleDelete(item: PengumumanItem) {
    setDeletingId(item.id);
    onBanner(null);
    try {
      const res = await apiRequest<{ message: string }>(
        `/api/admin/pengumuman/${item.id}`,
        { method: 'DELETE' },
        token
      );
      onBanner({ type: 'ok', text: res.message });
      await loadPengumuman();
    } catch (err: unknown) {
      onBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal menghapus pengumuman.',
      });
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="space-y-6">
      {/* Compose Announcement Card */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4 mb-4">
          <div className="flex items-start gap-3">
            <div className="p-2 rounded-lg bg-[#0F294A]/10 dark:bg-sky-900/50 text-[#0F294A] dark:text-sky-300 shrink-0">
              <Megaphone className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Buat Pengumuman Untuk Seluruh Warga
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Pengumuman yang diposting akan langsung muncul sebagai notifikasi aktif di dashboard setiap warga.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] text-slate-500 dark:text-slate-400 mr-1">
              Template cepat:
            </span>
            {QUICK_TEMPLATES.map((tpl) => (
              <button
                key={tpl.label}
                type="button"
                onClick={() => {
                  setKategori(tpl.kategori);
                  setJudul(tpl.judul);
                  setIsi(tpl.isi);
                }}
                className="px-2.5 py-1 text-[11px] font-medium text-[#0F294A] dark:text-sky-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-md transition-colors"
              >
                {tpl.label}
              </button>
            ))}
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Judul Pengumuman
              </label>
              <input
                type="text"
                required
                minLength={3}
                maxLength={120}
                value={judul}
                onChange={(e) => setJudul(e.target.value)}
                placeholder="Contoh: Jadwal Kerja Bakti Minggu Ini"
                className="w-full px-3.5 py-2 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F294A] dark:focus:ring-sky-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Kategori
              </label>
              <select
                value={kategori}
                onChange={(e) => setKategori(e.target.value as PengumumanKategori)}
                className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F294A] dark:focus:ring-sky-500"
              >
                {KATEGORI_OPTIONS.map((kat) => (
                  <option key={kat} value={kat}>
                    {kat}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Isi Pesan Pengumuman
            </label>
            <textarea
              required
              minLength={5}
              maxLength={2000}
              rows={4}
              value={isi}
              onChange={(e) => setIsi(e.target.value)}
              placeholder="Tuliskan detail pengumuman seperti tanggal, waktu, lokasi, atau informasi penting lainnya untuk warga..."
              className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F294A] dark:focus:ring-sky-500"
            />
          </div>

          <div className="flex items-center justify-end">
            <button
              type="submit"
              disabled={posting}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-white bg-[#15803D] hover:bg-[#166534] dark:bg-emerald-700 dark:hover:bg-emerald-600 rounded-lg transition-colors disabled:opacity-60"
            >
              {posting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Send className="w-4 h-4" />
              )}
              Posting Pengumuman ke Warga
            </button>
          </div>
        </form>
      </section>

      {/* Posted Announcements List */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Riwayat Pengumuman Terposting ({items.length})
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Pantau jumlah rumah yang telah membaca setiap pengumuman atau hapus pengumuman yang sudah tidak berlaku.
            </p>
          </div>
        </div>

        {loading ? (
          <div className="p-10 flex items-center justify-center gap-2 text-slate-500 dark:text-slate-400">
            <Loader2 className="w-5 h-5 animate-spin text-[#0F294A] dark:text-sky-400" />
            <span className="text-sm">Memuat daftar pengumuman...</span>
          </div>
        ) : items.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
            Belum ada pengumuman yang diposting. Gunakan formulir di atas untuk mengirimkan pengumuman pertama kepada warga.
          </div>
        ) : (
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {items.map((item) => (
              <div
                key={item.id}
                className="p-5 flex flex-col sm:flex-row sm:items-start justify-between gap-4 hover:bg-slate-50/70 dark:hover:bg-slate-800/30"
              >
                <div className="space-y-1.5 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`px-2 py-0.5 text-[11px] font-semibold rounded-md border whitespace-nowrap ${getKategoriBadgeClass(
                        item.kategori
                      )}`}
                    >
                      {item.kategori}
                    </span>
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {item.judul}
                    </h3>
                  </div>
                  <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-line">
                    {item.isi}
                  </p>
                  <div className="flex flex-wrap items-center gap-3 pt-1 text-[11px] text-slate-500 dark:text-slate-400">
                    <span>Diposting oleh {item.admin_username}</span>
                    <span>·</span>
                    <span className="tabular-nums">{formatTanggalIndo(item.created_at)}</span>
                    <span>·</span>
                    <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-medium tabular-nums">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Dibaca {item.jumlah_dibaca} dari {item.total_penerima} rumah
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={deletingId === item.id}
                  onClick={() => {
                    if (
                      window.confirm(
                        `Hapus pengumuman "${item.judul}"? Notifikasi terkait di dashboard warga juga akan dihapus.`
                      )
                    ) {
                      handleDelete(item);
                    }
                  }}
                  title="Hapus Pengumuman"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/60 hover:bg-rose-100 dark:hover:bg-rose-900/60 border border-rose-200 dark:border-rose-800 rounded-lg self-start shrink-0 disabled:opacity-50"
                >
                  {deletingId === item.id ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Trash2 className="w-3.5 h-3.5" />
                  )}
                  Hapus
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
