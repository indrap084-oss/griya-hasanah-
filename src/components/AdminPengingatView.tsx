import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  BellRing,
  Check,
  Copy,
  ExternalLink,
  Loader2,
  Mail,
  MessageSquare,
  RefreshCw,
  Send,
  ShieldCheck,
} from 'lucide-react';
import {
  apiRequest,
  formatRupiah,
  formatTanggalIndo,
  getNamaBulan,
} from '../lib/format';
import type { AdminReminderData, ReminderChannel } from '../types';

interface AdminPengingatViewProps {
  token: string;
  onBanner: (banner: { type: 'ok' | 'err'; text: string } | null) => void;
}

function buildWhatsAppLink(phone: string | null, message: string): string | null {
  if (!phone) return null;
  const digits = phone.replace(/[^\d]/g, '');
  if (digits.length < 9) return null;
  const normalized = digits.startsWith('0')
    ? `62${digits.slice(1)}`
    : digits.startsWith('8')
      ? `62${digits}`
      : digits;
  return `https://wa.me/${normalized}?text=${encodeURIComponent(message)}`;
}

export function AdminPengingatView({ token, onBanner }: AdminPengingatViewProps) {
  const [data, setData] = useState<AdminReminderData | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [bulkSending, setBulkSending] = useState(false);
  const [sendingId, setSendingId] = useState<number | null>(null);
  const [copiedId, setCopiedId] = useState<number | null>(null);

  // Settings form state
  const [aktifOtomatis, setAktifOtomatis] = useState(true);
  const [hariSebelum, setHariSebelum] = useState('3');
  const [jamKirim, setJamKirim] = useState('09:00');
  const [saluranDefault, setSaluranDefault] = useState<ReminderChannel>('whatsapp');
  const [templatePesan, setTemplatePesan] = useState('');

  // Manual channel selector
  const [manualSaluran, setManualSaluran] = useState<'default' | ReminderChannel>('default');

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<AdminReminderData>('/api/admin/pengingat', {}, token);
      setData(res);
      setAktifOtomatis(res.settings.aktif_otomatis === 1);
      setHariSebelum(String(res.settings.hari_sebelum_jatuh_tempo));
      setJamKirim(res.settings.jam_kirim);
      setSaluranDefault(res.settings.saluran_default);
      setTemplatePesan(res.settings.template_pesan);
    } catch (err: unknown) {
      onBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal memuat data pengingat.',
      });
    } finally {
      setLoading(false);
    }
  }, [token, onBanner]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function handleSaveSettings(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    onBanner(null);
    try {
      const res = await apiRequest<{ message: string }>(
        '/api/admin/pengingat/settings',
        {
          method: 'PUT',
          body: JSON.stringify({
            aktifOtomatis,
            hariSebelumJatuhTempo: Number(hariSebelum),
            jamKirim,
            saluranDefault,
            templatePesan,
          }),
        },
        token
      );
      onBanner({ type: 'ok', text: res.message });
      await loadData();
    } catch (err: unknown) {
      onBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal menyimpan pengaturan pengingat.',
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleSendSingle(tagihanId: number) {
    setSendingId(tagihanId);
    onBanner(null);
    try {
      const res = await apiRequest<{ message: string }>(
        `/api/admin/pengingat/kirim/${tagihanId}`,
        {
          method: 'POST',
          body: JSON.stringify({
            saluran: manualSaluran === 'default' ? undefined : manualSaluran,
          }),
        },
        token
      );
      onBanner({ type: 'ok', text: res.message });
      await loadData();
    } catch (err: unknown) {
      onBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal mengirim pengingat.',
      });
      await loadData();
    } finally {
      setSendingId(null);
    }
  }

  async function handleSendBulk() {
    setBulkSending(true);
    onBanner(null);
    try {
      const res = await apiRequest<{ message: string }>(
        '/api/admin/pengingat/kirim-massal',
        {
          method: 'POST',
          body: JSON.stringify({
            saluran: manualSaluran === 'default' ? undefined : manualSaluran,
          }),
        },
        token
      );
      onBanner({ type: 'ok', text: res.message });
      await loadData();
    } catch (err: unknown) {
      onBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal mengirim pengingat massal.',
      });
      await loadData();
    } finally {
      setBulkSending(false);
    }
  }

  async function handleCopyMessage(tagihanId: number, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(tagihanId);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      onBanner({ type: 'err', text: 'Gagal menyalin pesan ke clipboard.' });
    }
  }

  if (loading && !data) {
    return (
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 flex items-center justify-center gap-3 text-slate-500 dark:text-slate-400">
        <Loader2 className="w-5 h-5 animate-spin text-[#0F294A] dark:text-sky-400" />
        <span className="text-sm">Memuat sistem pengingat jatuh tempo...</span>
      </div>
    );
  }

  if (!data) return null;

  return (
    <div className="space-y-6">
      {/* External API Channel Readiness Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="p-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-[#15803D] dark:text-emerald-400 shrink-0">
              <MessageSquare className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Gateway API WhatsApp ({data.channelStatus.whatsappProviderHost})
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                {data.channelStatus.whatsappConfigured
                  ? 'Token API WhatsApp aktif di konfigurasi server. Pengiriman otomatis & manual siap digunakan.'
                  : 'Atur secret WHATSAPP_API_TOKEN (dan opsional WHATSAPP_API_URL) pada menu Settings → Secrets di server untuk mengaktifkan pengiriman WhatsApp otomatis.'}
              </p>
            </div>
          </div>
          <span
            className={`px-2.5 py-1 text-[11px] font-semibold rounded-md border whitespace-nowrap ${
              data.channelStatus.whatsappConfigured
                ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                : 'bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800'
            }`}
          >
            {data.channelStatus.whatsappConfigured ? 'Terhubung' : 'Belum Diatur'}
          </span>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="p-2.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-[#0F294A] dark:text-sky-400 shrink-0">
              <Mail className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Gateway API Email (Resend)
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                {data.channelStatus.emailConfigured
                  ? 'Kredensial RESEND_API_KEY & EMAIL_FROM aktif di server. Notifikasi email siap dikirim ke warga.'
                  : 'Atur secret RESEND_API_KEY dan EMAIL_FROM pada menu Settings → Secrets di server untuk mengaktifkan notifikasi email otomatis.'}
              </p>
            </div>
          </div>
          <span
            className={`px-2.5 py-1 text-[11px] font-semibold rounded-md border whitespace-nowrap ${
              data.channelStatus.emailConfigured
                ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                : 'bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800'
            }`}
          >
            {data.channelStatus.emailConfigured ? 'Terhubung' : 'Belum Diatur'}
          </span>
        </div>
      </div>

      {/* Automatic Scheduler Configuration */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-2">
            <BellRing className="w-4 h-4 text-[#0F294A] dark:text-sky-400" />
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Jadwal Pengingat Otomatis & Template Pesan
            </h2>
          </div>
          {data.settings.terakhir_dijalankan_tanggal && (
            <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              Eksekusi otomatis terakhir:{' '}
              <strong className="text-slate-700 dark:text-slate-200">
                {formatTanggalIndo(data.settings.terakhir_dijalankan_tanggal)}
              </strong>
            </span>
          )}
        </div>

        <form onSubmit={handleSaveSettings} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-end">
            <label className="flex items-center gap-2.5 p-2.5 border border-slate-200 dark:border-slate-700 rounded-lg bg-slate-50 dark:bg-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={aktifOtomatis}
                onChange={(e) => setAktifOtomatis(e.target.checked)}
                className="rounded border-slate-300 dark:border-slate-600 text-[#15803D] focus:ring-[#15803D]"
              />
              <span className="text-xs font-medium text-slate-800 dark:text-slate-200">
                Aktifkan Pengingat Otomatis
              </span>
            </label>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Mulai Ingatkan (Hari Sebelum Jatuh Tempo)
              </label>
              <input
                type="number"
                min={0}
                max={30}
                required
                value={hariSebelum}
                onChange={(e) => setHariSebelum(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F294A] dark:focus:ring-sky-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Jam Pengiriman Harian
              </label>
              <input
                type="time"
                required
                value={jamKirim}
                onChange={(e) => setJamKirim(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F294A] dark:focus:ring-sky-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Saluran Pengiriman Default
              </label>
              <select
                value={saluranDefault}
                onChange={(e) => setSaluranDefault(e.target.value as ReminderChannel)}
                className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F294A] dark:focus:ring-sky-500"
              >
                <option value="whatsapp">WhatsApp</option>
                <option value="email">Email</option>
                <option value="keduanya">WhatsApp & Email</option>
              </select>
            </div>
          </div>

          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Template Pesan Notifikasi
              </label>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                Variabel: <code className="font-mono">{'{nama}'}</code>,{' '}
                <code className="font-mono">{'{blok}'}</code>,{' '}
                <code className="font-mono">{'{nomor_rumah}'}</code>,{' '}
                <code className="font-mono">{'{periode}'}</code>,{' '}
                <code className="font-mono">{'{nominal}'}</code>,{' '}
                <code className="font-mono">{'{jatuh_tempo}'}</code>,{' '}
                <code className="font-mono">{'{nama_perumahan}'}</code>,{' '}
                <code className="font-mono">{'{rekening}'}</code>
              </span>
            </div>
            <textarea
              required
              rows={4}
              value={templatePesan}
              onChange={(e) => setTemplatePesan(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F294A] dark:focus:ring-sky-500"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-[#15803D] dark:text-emerald-400 shrink-0" />
              Pengingat otomatis tidak akan mengirim pesan ganda pada hari yang sama untuk tagihan yang sudah berhasil terkirim.
            </p>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#0F294A] hover:bg-[#163864] dark:bg-sky-700 dark:hover:bg-sky-600 rounded-lg disabled:opacity-60 whitespace-nowrap"
            >
              {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              Simpan Pengaturan Pengingat
            </button>
          </div>
        </form>
      </section>

      {/* Target Unpaid Bills Queue */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Daftar Warga Belum Bayar (Mendekati / Lewat Jatuh Tempo)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
              {data.targetTagihan.length} tagihan memenuhi rentang H-{data.settings.hari_sebelum_jatuh_tempo} atau sudah melewati jatuh tempo.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={manualSaluran}
              onChange={(e) =>
                setManualSaluran(e.target.value as 'default' | ReminderChannel)
              }
              aria-label="Pilih saluran kirim manual"
              className="px-3 py-2 text-xs bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
            >
              <option value="default">
                Saluran: Default ({data.settings.saluran_default})
              </option>
              <option value="whatsapp">Kirim via WhatsApp</option>
              <option value="email">Kirim via Email</option>
              <option value="keduanya">Kirim via WhatsApp & Email</option>
            </select>

            <button
              type="button"
              onClick={loadData}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              Muat Ulang
            </button>

            <button
              type="button"
              disabled={bulkSending || data.targetTagihan.length === 0}
              onClick={handleSendBulk}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#15803D] hover:bg-[#166534] dark:bg-emerald-700 dark:hover:bg-emerald-600 rounded-lg disabled:opacity-50 whitespace-nowrap"
            >
              {bulkSending ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Send className="w-3.5 h-3.5" />
              )}
              Kirim Pengingat Massal
            </button>
          </div>
        </div>

        {data.targetTagihan.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
            Seluruh tagihan yang mendekati atau melewati jatuh tempo sudah dibayar atau sedang menunggu verifikasi.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-600 dark:text-slate-300">
                  <th className="py-3 px-4">Rumah & Pemilik</th>
                  <th className="py-3 px-4">Kontak (WA / Email)</th>
                  <th className="py-3 px-4">Periode</th>
                  <th className="py-3 px-4">Jatuh Tempo</th>
                  <th className="py-3 px-4 text-right">Nominal</th>
                  <th className="py-3 px-4 text-right">Aksi Pengiriman</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-sm">
                {data.targetTagihan.map((t) => {
                  const waHref = buildWhatsAppLink(t.nomor_telepon, t.pesan_preview);
                  return (
                    <tr key={t.tagihan_id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="py-3 px-4">
                        <p className="font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap tabular-nums">
                          Blok {t.blok} No. {t.nomor_rumah}
                        </p>
                        <p className="text-xs text-slate-600 dark:text-slate-400">
                          {t.nama_pemilik || 'Belum ada akun warga aktif'}
                        </p>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-300">
                        <p className="tabular-nums">WA: {t.nomor_telepon || '-'}</p>
                        <p className="text-slate-500 dark:text-slate-400 truncate max-w-[200px]">
                          Email: {t.email || '-'}
                        </p>
                      </td>
                      <td className="py-3 px-4 text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {getNamaBulan(t.bulan)} {t.tahun}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <p className="text-slate-700 dark:text-slate-300 tabular-nums">
                          {formatTanggalIndo(t.jatuh_tempo)}
                        </p>
                        <p
                          className={`text-[11px] font-medium tabular-nums ${
                            t.selisihHari > 0
                              ? 'text-rose-700 dark:text-rose-400'
                              : t.selisihHari === 0
                                ? 'text-amber-700 dark:text-amber-400'
                                : 'text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          {t.selisihHari > 0
                            ? `Terlambat ${t.selisihHari} hari`
                            : t.selisihHari === 0
                              ? 'Jatuh tempo hari ini'
                              : `H-${Math.abs(t.selisihHari)}`}
                        </p>
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                        {formatRupiah(t.nominal)}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={sendingId === t.tagihan_id}
                            onClick={() => handleSendSingle(t.tagihan_id)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-[#0F294A] hover:bg-[#163864] dark:bg-sky-700 dark:hover:bg-sky-600 rounded-lg disabled:opacity-50"
                          >
                            {sendingId === t.tagihan_id ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Send className="w-3.5 h-3.5" />
                            )}
                            Kirim API
                          </button>

                          {waHref && (
                            <a
                              href={waHref}
                              target="_blank"
                              rel="noopener noreferrer"
                              title="Kirim manual lewat WhatsApp Web"
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#15803D] dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 border border-emerald-200 dark:border-emerald-800 rounded-lg"
                            >
                              WA
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          )}

                          <button
                            type="button"
                            onClick={() => handleCopyMessage(t.tagihan_id, t.pesan_preview)}
                            title="Salin teks pesan pengingat"
                            className="p-1.5 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg"
                          >
                            {copiedId === t.tagihan_id ? (
                              <Check className="w-3.5 h-3.5 text-[#15803D] dark:text-emerald-400" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Delivery History Log */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Riwayat Pengiriman Notifikasi (50 Terakhir)
          </h2>
        </div>

        {data.riwayat.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
            Belum ada riwayat pengiriman pengingat jatuh tempo.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-600 dark:text-slate-300">
                  <th className="py-3 px-4">Waktu</th>
                  <th className="py-3 px-4">Rumah & Warga</th>
                  <th className="py-3 px-4">Periode</th>
                  <th className="py-3 px-4">Saluran</th>
                  <th className="py-3 px-4">Tujuan</th>
                  <th className="py-3 px-4">Pemicu</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Keterangan API</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-xs">
                {data.riwayat.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="py-2.5 px-4 text-slate-600 dark:text-slate-400 tabular-nums whitespace-nowrap">
                      {r.created_at}
                    </td>
                    <td className="py-2.5 px-4 text-slate-800 dark:text-slate-200 whitespace-nowrap">
                      <span className="font-semibold">
                        Blok {r.blok} No. {r.nomor_rumah}
                      </span>
                      {r.nama_pemilik ? ` · ${r.nama_pemilik}` : ''}
                    </td>
                    <td className="py-2.5 px-4 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      {getNamaBulan(r.bulan)} {r.tahun}
                    </td>
                    <td className="py-2.5 px-4 uppercase font-medium text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      {r.saluran}
                    </td>
                    <td className="py-2.5 px-4 font-mono text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      {r.tujuan}
                    </td>
                    <td className="py-2.5 px-4 text-slate-600 dark:text-slate-400 whitespace-nowrap">
                      {r.dipicu_oleh === 'OTOMATIS' ? 'Otomatis' : 'Manual'}
                    </td>
                    <td className="py-2.5 px-4 whitespace-nowrap">
                      <span
                        className={`px-2 py-0.5 text-[11px] font-medium rounded-md border ${
                          r.status === 'TERKIRIM'
                            ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                            : 'bg-rose-50 dark:bg-rose-950/60 text-rose-800 dark:text-rose-300 border-rose-200 dark:border-rose-800'
                        }`}
                      >
                        {r.status === 'TERKIRIM' ? 'Terkirim' : 'Gagal'}
                      </span>
                    </td>
                    <td className="py-2.5 px-4 text-slate-600 dark:text-slate-400 max-w-xs truncate" title={r.respon_api || ''}>
                      {r.respon_api || '-'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
