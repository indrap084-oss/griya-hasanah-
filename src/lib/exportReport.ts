import writeXlsxFile, { type SheetData } from 'write-excel-file/browser';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { HousingSettings, LaporanData, PembayaranItem } from '../types';
import { formatRupiah, formatStatusLabel, formatTanggalIndo, getNamaBulan } from './format';

export async function exportLaporanExcel(
  laporan: LaporanData,
  settings: HousingSettings
): Promise<void> {
  const periodeLabel =
    laporan.filter.bulan === 'SEMUA'
      ? `Tahun ${laporan.filter.tahun}`
      : `${getNamaBulan(Number(laporan.filter.bulan))} ${laporan.filter.tahun}`;

  const summarySheet: SheetData = [
    [{ value: 'LAPORAN KEUANGAN IPL PERUMAHAN', fontWeight: 'bold' }],
    [{ value: 'Perumahan' }, { value: settings.nama_perumahan }],
    [{ value: 'Alamat' }, { value: settings.alamat_perumahan }],
    [{ value: 'Periode' }, { value: periodeLabel }],
    [{ value: 'Blok Filter' }, { value: laporan.filter.blok }],
    [],
    [{ value: 'RINGKASAN KEUANGAN', fontWeight: 'bold' }, { value: 'NILAI', fontWeight: 'bold' }],
    [{ value: 'Total Pemasukan IPL' }, { type: Number, value: laporan.ringkasan.totalPemasukan, format: '#,##0' }],
    [{ value: 'Total Tunggakan IPL' }, { type: Number, value: laporan.ringkasan.totalTunggakan, format: '#,##0' }],
    [{ value: 'Total Nilai Tagihan' }, { type: Number, value: laporan.ringkasan.totalTagihanNilai, format: '#,##0' }],
    [{ value: 'Jumlah Tagihan Lunas' }, { type: Number, value: laporan.ringkasan.jumlahLunas }],
    [{ value: 'Jumlah Tagihan Belum Lunas' }, { type: Number, value: laporan.ringkasan.jumlahBelumBayar }],
    [{ value: 'Persentase Kolektibilitas (%)' }, { type: Number, value: laporan.ringkasan.persentaseLunas }],
    [],
    [
      { value: 'REKAP PER BLOK', fontWeight: 'bold' },
      { value: 'Total Tagihan', fontWeight: 'bold' },
      { value: 'Lunas', fontWeight: 'bold' },
      { value: 'Belum Bayar', fontWeight: 'bold' },
      { value: 'Pemasukan (Rp)', fontWeight: 'bold' },
      { value: 'Tunggakan (Rp)', fontWeight: 'bold' },
    ],
    ...laporan.laporanPerBlok.map((b) => [
      { value: `Blok ${b.blok}` },
      { type: Number, value: b.totalTagihan },
      { type: Number, value: b.lunas },
      { type: Number, value: b.belumBayar },
      { type: Number, value: b.totalPemasukan, format: '#,##0' },
      { type: Number, value: b.totalTunggakan, format: '#,##0' },
    ]),
  ];

  const paidSheet: SheetData = [
    [
      { value: 'Blok', fontWeight: 'bold' },
      { value: 'No. Rumah', fontWeight: 'bold' },
      { value: 'Nama Pemilik', fontWeight: 'bold' },
      { value: 'No. Telepon', fontWeight: 'bold' },
      { value: 'Periode', fontWeight: 'bold' },
      { value: 'Nominal (Rp)', fontWeight: 'bold' },
      { value: 'Tanggal Transfer', fontWeight: 'bold' },
      { value: 'Metode', fontWeight: 'bold' },
      { value: 'Status', fontWeight: 'bold' },
    ],
    ...laporan.daftarSudahBayar.map((item) => [
      { value: item.blok },
      { value: item.nomor_rumah },
      { value: item.nama_pemilik || '-' },
      { value: item.nomor_telepon || '-' },
      { value: `${getNamaBulan(item.bulan)} ${item.tahun}` },
      { type: Number, value: item.jumlah_bayar ?? item.nominal, format: '#,##0' },
      { value: item.tanggal_transfer || '-' },
      { value: item.metode_pembayaran || '-' },
      { value: 'Lunas' },
    ]),
  ];

  const unpaidSheet: SheetData = [
    [
      { value: 'Blok', fontWeight: 'bold' },
      { value: 'No. Rumah', fontWeight: 'bold' },
      { value: 'Nama Pemilik', fontWeight: 'bold' },
      { value: 'No. Telepon', fontWeight: 'bold' },
      { value: 'Periode', fontWeight: 'bold' },
      { value: 'Tagihan (Rp)', fontWeight: 'bold' },
      { value: 'Jatuh Tempo', fontWeight: 'bold' },
      { value: 'Status', fontWeight: 'bold' },
    ],
    ...laporan.daftarBelumBayar.map((item) => [
      { value: item.blok },
      { value: item.nomor_rumah },
      { value: item.nama_pemilik || '-' },
      { value: item.nomor_telepon || '-' },
      { value: `${getNamaBulan(item.bulan)} ${item.tahun}` },
      { type: Number, value: item.nominal, format: '#,##0' },
      { value: item.jatuh_tempo },
      { value: formatStatusLabel(item.status) },
    ]),
  ];

  const safePeriod =
    laporan.filter.bulan === 'SEMUA'
      ? `${laporan.filter.tahun}`
      : `${laporan.filter.tahun}-${String(laporan.filter.bulan).padStart(2, '0')}`;

  await writeXlsxFile([
    { sheet: 'Ringkasan', data: summarySheet },
    { sheet: 'Sudah Bayar', data: paidSheet },
    { sheet: 'Belum Bayar', data: unpaidSheet },
  ]).toFile(`Laporan-IPL-${safePeriod}.xlsx`);
}

export function exportLaporanPdf(laporan: LaporanData, settings: HousingSettings): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const periodeLabel =
    laporan.filter.bulan === 'SEMUA'
      ? `Tahun ${laporan.filter.tahun}`
      : `${getNamaBulan(Number(laporan.filter.bulan))} ${laporan.filter.tahun}`;

  const rangeParts: string[] = [];
  if (laporan.filter.tanggalMulai) rangeParts.push(`Dari ${formatTanggalIndo(laporan.filter.tanggalMulai)}`);
  if (laporan.filter.tanggalSelesai) rangeParts.push(`s.d. ${formatTanggalIndo(laporan.filter.tanggalSelesai)}`);
  const rangeLabel = rangeParts.length > 0 ? ` · ${rangeParts.join(' ')}` : '';

  const ensureSpace = (y: number, minRequired = 34): number => {
    if (y + minRequired > 280) {
      doc.addPage();
      return 20;
    }
    return y;
  };

  doc.setFillColor(15, 41, 74);
  doc.rect(0, 0, 210, 32, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(14);
  doc.text(settings.nama_perumahan, 14, 12);
  doc.setFontSize(9);
  doc.text(settings.alamat_perumahan, 14, 17.5);
  doc.setFontSize(9.5);
  doc.text(
    `Laporan Keuangan IPL · Periode ${periodeLabel} · Blok: ${laporan.filter.blok}${rangeLabel}`,
    14,
    24
  );
  doc.setFontSize(8.5);
  doc.text(`Dicetak pada ${formatTanggalIndo(new Date().toISOString().slice(0, 10))}`, 14, 29);

  doc.setTextColor(15, 23, 42);
  doc.setFontSize(10);
  doc.text(`Total Pemasukan: ${formatRupiah(laporan.ringkasan.totalPemasukan)}`, 14, 41);
  doc.text(`Total Tunggakan: ${formatRupiah(laporan.ringkasan.totalTunggakan)}`, 108, 41);
  doc.text(`Total Nilai Tagihan: ${formatRupiah(laporan.ringkasan.totalTagihanNilai)}`, 14, 47);
  doc.text(
    `Kolektibilitas: ${laporan.ringkasan.jumlahLunas} Lunas · ${laporan.ringkasan.jumlahBelumBayar} Belum Bayar (${laporan.ringkasan.persentaseLunas}%)`,
    108,
    47
  );

  doc.setFontSize(11);
  doc.text('Rekapitulasi Pembayaran per Blok', 14, 57);

  autoTable(doc, {
    startY: 61,
    head: [['Blok', 'Tagihan', 'Lunas', 'Belum Bayar', 'Pemasukan', 'Tunggakan']],
    body:
      laporan.laporanPerBlok.length > 0
        ? laporan.laporanPerBlok.map((b) => [
            `Blok ${b.blok}`,
            String(b.totalTagihan),
            String(b.lunas),
            String(b.belumBayar),
            formatRupiah(b.totalPemasukan),
            formatRupiah(b.totalTunggakan),
          ])
        : [['-', 'Belum ada data tagihan pada filter ini', '-', '-', '-', '-']],
    headStyles: { fillColor: [15, 41, 74] },
    styles: { fontSize: 8.5 },
  });

  const rawAfterBlokY =
    (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 95;
  const paidHeadingY = ensureSpace(rawAfterBlokY + 10, 34);

  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text('Daftar Warga Sudah Bayar (Lunas)', 14, paidHeadingY);

  autoTable(doc, {
    startY: paidHeadingY + 4,
    head: [['Rumah', 'Nama Pemilik', 'Periode', 'Tanggal Transfer', 'Metode', 'Nominal']],
    body:
      laporan.daftarSudahBayar.length > 0
        ? laporan.daftarSudahBayar.map((item) => [
            `${item.blok}-${item.nomor_rumah}`,
            item.nama_pemilik || '-',
            `${getNamaBulan(item.bulan)} ${item.tahun}`,
            formatTanggalIndo(item.tanggal_transfer),
            item.metode_pembayaran || '-',
            formatRupiah(item.jumlah_bayar ?? item.nominal),
          ])
        : [['-', 'Belum ada pembayaran lunas pada filter ini', '-', '-', '-', '-']],
    headStyles: { fillColor: [21, 128, 61] },
    styles: { fontSize: 8 },
  });

  const rawAfterPaidY =
    (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 155;
  const unpaidHeadingY = ensureSpace(rawAfterPaidY + 10, 34);

  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text('Daftar Warga Belum Bayar / Menunggu Verifikasi', 14, unpaidHeadingY);

  autoTable(doc, {
    startY: unpaidHeadingY + 4,
    head: [['Rumah', 'Nama Pemilik', 'No. Telepon', 'Periode', 'Status', 'Tagihan']],
    body:
      laporan.daftarBelumBayar.length > 0
        ? laporan.daftarBelumBayar.map((item) => [
            `${item.blok}-${item.nomor_rumah}`,
            item.nama_pemilik || '-',
            item.nomor_telepon || '-',
            `${getNamaBulan(item.bulan)} ${item.tahun}`,
            formatStatusLabel(item.status),
            formatRupiah(item.nominal),
          ])
        : [['-', 'Seluruh warga pada filter ini telah lunas', '-', '-', '-', '-']],
    headStyles: { fillColor: [185, 28, 28] },
    styles: { fontSize: 8 },
  });

  const pageCount = doc.getNumberOfPages();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `${settings.nama_perumahan} · Laporan Keuangan IPL`,
      14,
      290
    );
    doc.text(`Halaman ${i} dari ${pageCount}`, 196, 290, { align: 'right' });
  }

  const safePeriod =
    laporan.filter.bulan === 'SEMUA'
      ? `${laporan.filter.tahun}`
      : `${laporan.filter.tahun}-${String(laporan.filter.bulan).padStart(2, '0')}`;
  doc.save(`Laporan-IPL-${safePeriod}.pdf`);
}

export function exportKwitansiWargaPdf(
  pembayaran: PembayaranItem,
  profil: { nama_pemilik: string; blok: string; nomor_rumah: string; nomor_telepon: string },
  settings: HousingSettings
): void {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a5' });

  doc.setFillColor(15, 41, 74);
  doc.rect(0, 0, 210, 26, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(13);
  doc.text(settings.nama_perumahan, 14, 11);
  doc.setFontSize(9);
  doc.text('BUKTI KWITANSI PEMBAYARAN IPL RESMI', 14, 18);
  doc.text(`No. Ref: IPL-${pembayaran.tahun}-${String(pembayaran.id).padStart(5, '0')}`, 150, 18);

  doc.setTextColor(15, 23, 42);
  doc.setFontSize(10);
  const rows: Array<[string, string]> = [
    ['Nama Pemilik Rumah', profil.nama_pemilik],
    ['Blok / Nomor Rumah', `Blok ${profil.blok} No. ${profil.nomor_rumah}`],
    ['Periode Iuran', `${getNamaBulan(pembayaran.bulan)} ${pembayaran.tahun}`],
    ['Tanggal Pembayaran', formatTanggalIndo(pembayaran.tanggal_transfer)],
    ['Metode Pembayaran', pembayaran.metode_pembayaran],
    ['Jumlah Dibayar', formatRupiah(pembayaran.jumlah_bayar)],
    ['Status Pembayaran', 'LUNAS (Terverifikasi Pengurus)'],
  ];

  autoTable(doc, {
    startY: 34,
    body: rows,
    theme: 'grid',
    styles: { fontSize: 9.5, cellPadding: 3.5 },
    columnStyles: {
      0: { fontStyle: 'bold', cellWidth: 65, fillColor: [248, 250, 252] },
      1: { cellWidth: 115 },
    },
  });

  const endY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 110;
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text(
    `Diverifikasi oleh: ${pembayaran.verifikasi_admin || 'Admin Pengurus'} · ${settings.alamat_perumahan}`,
    14,
    endY + 10
  );

  doc.save(`Kwitansi-IPL-${profil.blok}${profil.nomor_rumah}-${pembayaran.tahun}-${pembayaran.bulan}.pdf`);
}
