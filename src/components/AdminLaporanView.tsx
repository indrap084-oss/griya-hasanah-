import { useCallback, useEffect, useState } from 'react';
import {
  FileSpreadsheet,
  FileText,
  Filter,
  Loader2,
  Printer,
} from 'lucide-react';
import {
  NAMA_BULAN,
  apiRequest,
  formatRupiah,
  formatTanggalIndo,
  getNamaBulan,
} from '../lib/format';
import { exportLaporanExcel, exportLaporanPdf } from '../lib/exportReport';
import type { HousingSettings, LaporanData } from '../types';
import { StatusTag } from './StatusTag';

interface AdminLaporanViewProps {
  token: string;
  settings: HousingSettings;
}

export function AdminLaporanView({ token, settings }: AdminLaporanViewProps) {
  const now = new Date();
  const [tahun, setTahun] = useState<number>(now.getFullYear());
  const [bulan, setBulan] = useState<string>(String(now.getMonth() + 1));
  const [blok, setBlok] = useState<string>('SEMUA');
  const [tanggalMulai, setTanggalMulai] = useState<string>('');
  const [tanggalSelesai, setTanggalSelesai] = useState<string>('');
  const [listMode, setListMode] = useState<'sudah' | 'belum'>('sudah');
  const [hoveredMonth, setHoveredMonth] = useState<number | null>(null);

  const [laporan, setLaporan] = useState<LaporanData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchLaporan = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({
        tahun: String(tahun),
        bulan,
        blok,
      });
      if (tanggalMulai) qs.set('tanggalMulai', tanggalMulai);
      if (tanggalSelesai) qs.set('tanggalSelesai', tanggalSelesai);

      const res = await apiRequest<LaporanData>(
        `/api/admin/laporan?${qs.toString()}`,
        {},
        token
      );
      setLaporan(res);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Gagal memuat laporan keuangan.');
    } finally {
      setLoading(false);
    }
  }, [token, tahun, bulan, blok, tanggalMulai, tanggalSelesai]);

  useEffect(() => {
    fetchLaporan();
  }, [fetchLaporan]);

  const maxChartVal = Math.max(
    1,
    ...(laporan?.grafikBulanan.map((m) => Math.max(m.pemasukan, m.tunggakan, m.pemasukan + m.tunggakan)) ?? [1])
  );

  const periodeTitle =
    bulan === 'SEMUA'
      ? `Tahun ${tahun}`
      : `${getNamaBulan(Number(bulan))} ${tahun}`;

  return (
    <div className="space-y-6">
      {/* Print-only Header */}
      <div className="hidden print-only border-b-2 border-slate-900 pb-3 mb-4">
        <h1 className="text-xl font-bold text-slate-900">{settings.nama_perumahan}</h1>
        <p className="text-xs text-slate-600">{settings.alamat_perumahan}</p>
        <p className="text-sm font-semibold text-slate-900 mt-1">
          Laporan Keuangan IPL · Periode {periodeTitle} · Blok: {blok}
        </p>
      </div>

      {/* Filter & Export Toolbar */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 no-print">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
          <div className="flex items-center gap-2">
            <Filter className="w-4 h-4 text-[#0F294A] dark:text-sky-400" />
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Filter Periode & Ekspor Laporan
            </h2>
          </div>

          {laporan && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap"
              >
                <Printer className="w-3.5 h-3.5" />
                Cetak Laporan
              </button>
              <button
                type="button"
                onClick={() => exportLaporanExcel(laporan, settings)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#15803D] hover:bg-[#166534] dark:bg-emerald-700 dark:hover:bg-emerald-600 rounded-lg transition-colors whitespace-nowrap"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                Download Excel
              </button>
              <button
                type="button"
                onClick={() => exportLaporanPdf(laporan, settings)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#0F294A] hover:bg-[#163864] dark:bg-sky-700 dark:hover:bg-sky-600 rounded-lg transition-colors whitespace-nowrap"
              >
                <FileText className="w-3.5 h-3.5" />
                Download PDF
              </button>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Tahun</label>
            <select
              value={tahun}
              onChange={(e) => setTahun(Number(e.target.value))}
              className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F294A] dark:focus:ring-sky-500"
            >
              {[now.getFullYear() - 2, now.getFullYear() - 1, now.getFullYear(), now.getFullYear() + 1].map(
                (y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                )
              )}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Bulan (atau Tahunan)
            </label>
            <select
              value={bulan}
              onChange={(e) => setBulan(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F294A] dark:focus:ring-sky-500"
            >
              <option value="SEMUA">Semua Bulan (Laporan Tahunan)</option>
              {NAMA_BULAN.map((nama, idx) => (
                <option key={nama} value={String(idx + 1)}>
                  {nama}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Blok Rumah</label>
            <select
              value={blok}
              onChange={(e) => setBlok(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F294A] dark:focus:ring-sky-500"
            >
              <option value="SEMUA">Semua Blok</option>
              {(laporan?.blocks ?? []).map((b) => (
                <option key={b} value={b}>
                  Blok {b}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Dari Tanggal
            </label>
            <input
              type="date"
              value={tanggalMulai}
              onChange={(e) => setTanggalMulai(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F294A] dark:focus:ring-sky-500"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Sampai Tanggal
            </label>
            <input
              type="date"
              value={tanggalSelesai}
              onChange={(e) => setTanggalSelesai(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F294A] dark:focus:ring-sky-500"
            />
          </div>
        </div>
      </section>

      {loading ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 flex items-center justify-center gap-3 text-slate-500 dark:text-slate-400">
          <Loader2 className="w-5 h-5 animate-spin text-[#0F294A] dark:text-sky-400" />
          <span className="text-sm">Menyusun laporan keuangan...</span>
        </div>
      ) : error ? (
        <div className="bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 rounded-xl p-5 text-sm">
          {error}
        </div>
      ) : laporan ? (
        <>
          {/* Summary KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 print-break-avoid">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Total Pemasukan IPL</p>
              <p className="text-2xl font-bold text-[#15803D] dark:text-emerald-400 font-mono tabular-nums mt-1.5">
                {formatRupiah(laporan.ringkasan.totalPemasukan)}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                {laporan.ringkasan.jumlahLunas} tagihan lunas ({periodeTitle})
              </p>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Total Tunggakan IPL</p>
              <p className="text-2xl font-bold text-rose-700 dark:text-rose-400 font-mono tabular-nums mt-1.5">
                {formatRupiah(laporan.ringkasan.totalTunggakan)}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                {laporan.ringkasan.jumlahBelumBayar} tagihan belum lunas
              </p>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Total Potensi Tagihan</p>
              <p className="text-2xl font-bold text-[#0F294A] dark:text-sky-300 font-mono tabular-nums mt-1.5">
                {formatRupiah(laporan.ringkasan.totalTagihanNilai)}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Akumulasi tagihan sesuai filter
              </p>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Tingkat Kolektibilitas</p>
              <p className="text-2xl font-bold text-slate-900 dark:text-slate-100 font-mono tabular-nums mt-1.5">
                {laporan.ringkasan.persentaseLunas}%
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                {laporan.ringkasan.jumlahLunas} dari{' '}
                {laporan.ringkasan.jumlahLunas + laporan.ringkasan.jumlahBelumBayar} tagihan
              </p>
            </div>
          </div>

          {/* Monthly Income Chart */}
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 print-break-avoid">
            <div className="flex flex-wrap items-center justify-between gap-4 mb-5">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Grafik Pemasukan & Tunggakan Bulanan ({tahun})
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Perbandingan realisasi pembayaran lunas dan sisa tunggakan per bulan
                </p>
              </div>
              <div className="flex items-center gap-4 text-xs text-slate-600 dark:text-slate-300">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded-sm bg-[#15803D] dark:bg-emerald-500" />
                  Pemasukan Lunas
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded-sm bg-slate-300 dark:bg-slate-600" />
                  Belum Terbayar
                </span>
              </div>
            </div>

            <div className="relative">
              <div className="grid grid-cols-12 gap-1.5 sm:gap-3 items-end h-52 pt-6 pb-2 border-b border-slate-200 dark:border-slate-800">
                {laporan.grafikBulanan.map((m) => {
                  const paidH = Math.round((m.pemasukan / maxChartVal) * 100);
                  const unpaidH = Math.round((m.tunggakan / maxChartVal) * 100);
                  const isHovered = hoveredMonth === m.bulan;

                  return (
                    <div
                      key={m.bulan}
                      onMouseEnter={() => setHoveredMonth(m.bulan)}
                      onMouseLeave={() => setHoveredMonth(null)}
                      className="relative flex flex-col items-center justify-end h-full group cursor-pointer"
                    >
                      {isHovered && (
                        <div className="absolute -top-2 left-1/2 -translate-x-1/2 -translate-y-full z-20 bg-[#0F294A] dark:bg-slate-800 border border-white/10 text-white text-[11px] rounded-lg px-2.5 py-1.5 whitespace-nowrap shadow-lg pointer-events-none">
                          <p className="font-semibold">
                            {getNamaBulan(m.bulan)} {tahun}
                          </p>
                          <p className="text-emerald-300 tabular-nums">
                            Masuk: {formatRupiah(m.pemasukan)} ({m.jumlahLunas} rmh)
                          </p>
                          <p className="text-slate-300 tabular-nums">
                            Tunggakan: {formatRupiah(m.tunggakan)} ({m.jumlahBelumBayar} rmh)
                          </p>
                        </div>
                      )}
                      <div className="w-full max-w-[34px] flex items-end justify-center gap-0.5 h-full">
                        <div
                          style={{ height: `${Math.max(paidH, m.pemasukan > 0 ? 4 : 0)}%` }}
                          className="w-1/2 bg-[#15803D] dark:bg-emerald-500 rounded-t transition-opacity group-hover:opacity-90"
                        />
                        <div
                          style={{ height: `${Math.max(unpaidH, m.tunggakan > 0 ? 4 : 0)}%` }}
                          className="w-1/2 bg-slate-300 dark:bg-slate-600 rounded-t transition-opacity group-hover:opacity-80"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
              <div className="grid grid-cols-12 gap-1.5 sm:gap-3 pt-2">
                {laporan.grafikBulanan.map((m) => (
                  <div
                    key={m.bulan}
                    className="text-center text-[11px] font-medium text-slate-600 dark:text-slate-400"
                  >
                    {m.label}
                  </div>
                ))}
              </div>
            </div>
          </section>

          {/* Report per Blok */}
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden print-break-avoid">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Rekapitulasi Pembayaran Berdasarkan Blok
              </h3>
            </div>
            {laporan.laporanPerBlok.length === 0 ? (
              <div className="p-6 text-sm text-slate-500 dark:text-slate-400 text-center">
                Belum ada data tagihan untuk periode dan filter yang dipilih.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-600 dark:text-slate-300">
                      <th className="py-3 px-4">Blok</th>
                      <th className="py-3 px-4 text-right">Total Tagihan</th>
                      <th className="py-3 px-4 text-right">Sudah Bayar</th>
                      <th className="py-3 px-4 text-right">Belum Bayar</th>
                      <th className="py-3 px-4 text-right">Total Pemasukan</th>
                      <th className="py-3 px-4 text-right">Total Tunggakan</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-sm">
                    {laporan.laporanPerBlok.map((b) => (
                      <tr key={b.blok} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                        <td className="py-3 px-4 font-semibold text-[#0F294A] dark:text-sky-300">
                          Blok {b.blok}
                        </td>
                        <td className="py-3 px-4 text-right tabular-nums text-slate-800 dark:text-slate-200">
                          {b.totalTagihan}
                        </td>
                        <td className="py-3 px-4 text-right tabular-nums text-emerald-700 dark:text-emerald-400 font-medium">
                          {b.lunas}
                        </td>
                        <td className="py-3 px-4 text-right tabular-nums text-rose-700 dark:text-rose-400 font-medium">
                          {b.belumBayar}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-emerald-700 dark:text-emerald-400 font-medium">
                          {formatRupiah(b.totalPemasukan)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-rose-700 dark:text-rose-400 font-medium">
                          {formatRupiah(b.totalTunggakan)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Paid vs Unpaid Residents List */}
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Rincian Status Warga ({periodeTitle})
              </h3>
              <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg no-print">
                <button
                  type="button"
                  onClick={() => setListMode('sudah')}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    listMode === 'sudah'
                      ? 'bg-white dark:bg-slate-900 text-[#15803D] dark:text-emerald-400 shadow-sm'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  Sudah Bayar ({laporan.daftarSudahBayar.length})
                </button>
                <button
                  type="button"
                  onClick={() => setListMode('belum')}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    listMode === 'belum'
                      ? 'bg-white dark:bg-slate-900 text-rose-700 dark:text-rose-400 shadow-sm'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  Belum Bayar ({laporan.daftarBelumBayar.length})
                </button>
              </div>
            </div>

            {listMode === 'sudah' ? (
              laporan.daftarSudahBayar.length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                  Belum ada warga dengan pembayaran lunas pada filter ini.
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
                        <th className="py-3 px-4 text-right">Jumlah</th>
                        <th className="py-3 px-4">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-sm">
                      {laporan.daftarSudahBayar.map((item) => (
                        <tr key={item.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                          <td className="py-3 px-4 font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap tabular-nums">
                            Blok {item.blok} No. {item.nomor_rumah}
                          </td>
                          <td className="py-3 px-4 text-slate-700 dark:text-slate-300">
                            {item.nama_pemilik || '-'}
                          </td>
                          <td className="py-3 px-4 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                            {getNamaBulan(item.bulan)} {item.tahun}
                          </td>
                          <td className="py-3 px-4 text-slate-600 dark:text-slate-300 tabular-nums whitespace-nowrap">
                            {formatTanggalIndo(item.tanggal_transfer)}
                          </td>
                          <td className="py-3 px-4 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                            {item.metode_pembayaran || '-'}
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                            {formatRupiah(item.jumlah_bayar ?? item.nominal)}
                          </td>
                          <td className="py-3 px-4">
                            <StatusTag status="LUNAS" />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )
            ) : laporan.daftarBelumBayar.length === 0 ? (
              <div className="p-8 text-center text-sm text-emerald-700 dark:text-emerald-400 font-medium">
                Seluruh warga pada filter ini telah melunasi tagihan IPL.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-600 dark:text-slate-300">
                      <th className="py-3 px-4">Rumah</th>
                      <th className="py-3 px-4">Nama Pemilik</th>
                      <th className="py-3 px-4">No. Telepon</th>
                      <th className="py-3 px-4">Periode</th>
                      <th className="py-3 px-4">Jatuh Tempo</th>
                      <th className="py-3 px-4 text-right">Nominal Tagihan</th>
                      <th className="py-3 px-4">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-sm">
                    {laporan.daftarBelumBayar.map((item) => (
                      <tr key={item.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                        <td className="py-3 px-4 font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap tabular-nums">
                          Blok {item.blok} No. {item.nomor_rumah}
                        </td>
                        <td className="py-3 px-4 text-slate-700 dark:text-slate-300">
                          {item.nama_pemilik || '-'}
                        </td>
                        <td className="py-3 px-4 text-slate-600 dark:text-slate-300 tabular-nums whitespace-nowrap">
                          {item.nomor_telepon || '-'}
                        </td>
                        <td className="py-3 px-4 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                          {getNamaBulan(item.bulan)} {item.tahun}
                        </td>
                        <td className="py-3 px-4 text-slate-600 dark:text-slate-300 tabular-nums whitespace-nowrap">
                          {formatTanggalIndo(item.jatuh_tempo)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums font-medium text-rose-700 dark:text-rose-400 whitespace-nowrap">
                          {formatRupiah(item.nominal)}
                        </td>
                        <td className="py-3 px-4">
                          <StatusTag status={item.status} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      ) : null}
    </div>
  );
}
