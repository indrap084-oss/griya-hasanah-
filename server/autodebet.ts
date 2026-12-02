import { db } from './db.ts';

const NAMA_BULAN = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

export interface AutodebetSettingsRow {
  id: number;
  rumah_id: number;
  warga_id: number;
  aktif: number;
  nama_bank: string;
  nomor_rekening: string;
  nama_pemilik_rekening: string;
  tanggal_debet: number;
  batas_maksimal_nominal: number | null;
  persetujuan_mandat: number;
  terakhir_dieksekusi_periode: string | null;
  terakhir_dieksekusi_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface AutodebetHistoryRow {
  id: number;
  rumah_id: number;
  tagihan_id: number | null;
  pembayaran_id: number | null;
  bulan: number;
  tahun: number;
  nominal: number;
  nama_bank: string;
  nomor_rekening_masked: string;
  status: 'BERHASIL' | 'DILEWATI' | 'GAGAL';
  keterangan: string;
  dipicu_oleh: 'OTOMATIS' | 'MANUAL';
  created_at: string;
}

export function maskAccountNumber(rawAccount: string): string {
  const digits = rawAccount.replace(/\s+/g, '');
  if (digits.length <= 4) {
    return `••••${digits}`;
  }
  return `••••${digits.slice(-4)}`;
}

function formatRupiah(nominal: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(nominal);
}

function getCurrentPeriodParts(): {
  bulan: number;
  tahun: number;
  dayOfMonth: number;
  todayStr: string;
  periodeKey: string;
} {
  const now = new Date();
  const tahun = now.getFullYear();
  const bulan = now.getMonth() + 1;
  const dayOfMonth = now.getDate();
  const todayStr = `${tahun}-${String(bulan).padStart(2, '0')}-${String(dayOfMonth).padStart(2, '0')}`;
  const periodeKey = `${tahun}-${String(bulan).padStart(2, '0')}`;
  return { bulan, tahun, dayOfMonth, todayStr, periodeKey };
}

export function getAutodebetForRumah(rumahId: number): {
  settings: (AutodebetSettingsRow & { nomor_rekening_masked: string }) | null;
  riwayat: AutodebetHistoryRow[];
} {
  const row = db
    .prepare('SELECT * FROM pengaturan_autodebet WHERE rumah_id = ?')
    .get(rumahId) as AutodebetSettingsRow | undefined;

  const riwayat = db
    .prepare(
      `SELECT id, rumah_id, tagihan_id, pembayaran_id, bulan, tahun, nominal,
              nama_bank, nomor_rekening_masked, status, keterangan, dipicu_oleh, created_at
       FROM riwayat_autodebet
       WHERE rumah_id = ?
       ORDER BY id DESC
       LIMIT 20`
    )
    .all(rumahId) as unknown as AutodebetHistoryRow[];

  return {
    settings: row
      ? {
          ...row,
          nomor_rekening_masked: maskAccountNumber(row.nomor_rekening),
        }
      : null,
    riwayat,
  };
}

export function executeAutodebetForRumah(
  rumahId: number,
  wargaId: number,
  dipicuOleh: 'OTOMATIS' | 'MANUAL'
): {
  status: 'BERHASIL' | 'DILEWATI' | 'GAGAL';
  message: string;
  pembayaranId?: number;
} {
  const mandate = db
    .prepare('SELECT * FROM pengaturan_autodebet WHERE rumah_id = ?')
    .get(rumahId) as AutodebetSettingsRow | undefined;

  if (!mandate) {
    return {
      status: 'GAGAL',
      message: 'Pengaturan autodebet belum disimpan untuk rumah ini.',
    };
  }
  if (mandate.aktif !== 1 || mandate.persetujuan_mandat !== 1) {
    return {
      status: 'DILEWATI',
      message: 'Autodebet sedang nonaktif atau persetujuan mandat belum dicentang.',
    };
  }

  const { bulan, tahun, todayStr, periodeKey } = getCurrentPeriodParts();
  const periodeLabel = `${NAMA_BULAN[bulan - 1] ?? `Bulan ${bulan}`} ${tahun}`;
  const maskedRek = maskAccountNumber(mandate.nomor_rekening);

  const tagihan = db
    .prepare(
      `SELECT id, nominal, status
       FROM tagihan_ipl
       WHERE rumah_id = ? AND bulan = ? AND tahun = ?`
    )
    .get(rumahId, bulan, tahun) as
    | { id: number; nominal: number; status: string }
    | undefined;

  if (!tagihan) {
    if (dipicuOleh === 'MANUAL') {
      return {
        status: 'DILEWATI',
        message: `Tagihan IPL periode ${periodeLabel} belum diterbitkan oleh pengurus.`,
      };
    }
    return {
      status: 'DILEWATI',
      message: `Tagihan IPL periode ${periodeLabel} belum tersedia.`,
    };
  }

  if (tagihan.status === 'LUNAS') {
    if (dipicuOleh === 'OTOMATIS') {
      db.prepare(
        `UPDATE pengaturan_autodebet
         SET terakhir_dieksekusi_periode = ?, updated_at = datetime('now')
         WHERE id = ?`
      ).run(periodeKey, mandate.id);
    }
    return {
      status: 'DILEWATI',
      message: `Tagihan IPL periode ${periodeLabel} sudah berstatus LUNAS.`,
    };
  }

  if (tagihan.status === 'MENUNGGU_VERIFIKASI') {
    if (dipicuOleh === 'OTOMATIS') {
      db.prepare(
        `UPDATE pengaturan_autodebet
         SET terakhir_dieksekusi_periode = ?, updated_at = datetime('now')
         WHERE id = ?`
      ).run(periodeKey, mandate.id);
    }
    return {
      status: 'DILEWATI',
      message: `Pembayaran periode ${periodeLabel} sedang menunggu verifikasi admin.`,
    };
  }

  // Validate maximum nominal limit if set
  if (
    mandate.batas_maksimal_nominal !== null &&
    mandate.batas_maksimal_nominal > 0 &&
    tagihan.nominal > mandate.batas_maksimal_nominal
  ) {
    const reason = `Tagihan ${periodeLabel} (${formatRupiah(tagihan.nominal)}) melebihi batas maksimal autodebet Anda (${formatRupiah(mandate.batas_maksimal_nominal)}).`;

    db.exec('BEGIN');
    try {
      db.prepare(
        `INSERT INTO riwayat_autodebet (
           rumah_id, tagihan_id, pembayaran_id, bulan, tahun, nominal,
           nama_bank, nomor_rekening_masked, status, keterangan, dipicu_oleh
         ) VALUES (?, ?, NULL, ?, ?, ?, ?, ?, 'GAGAL', ?, ?)`
      ).run(
        rumahId,
        tagihan.id,
        bulan,
        tahun,
        tagihan.nominal,
        mandate.nama_bank,
        maskedRek,
        reason,
        dipicuOleh
      );

      db.prepare(
        `INSERT INTO notifikasi_warga (rumah_id, tipe, judul, pesan)
         VALUES (?, 'INFO_TAGIHAN', ?, ?)`
      ).run(
        rumahId,
        `Autodebet ${periodeLabel} Dilewati`,
        `${reason} Silakan sesuaikan batas maksimal di menu Autodebet Bank atau lakukan pembayaran manual.`
      );

      if (dipicuOleh === 'OTOMATIS') {
        db.prepare(
          `UPDATE pengaturan_autodebet
           SET terakhir_dieksekusi_periode = ?, updated_at = datetime('now')
           WHERE id = ?`
        ).run(periodeKey, mandate.id);
      }
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }

    return { status: 'GAGAL', message: reason };
  }

  const catatan = `Autodebet Bulanan - Transfer Bank ${mandate.nama_bank} (Rek. ${maskedRek} a.n. ${mandate.nama_pemilik_rekening})`;
  const keteranganSukses = `Pengajuan transfer bank otomatis ${formatRupiah(tagihan.nominal)} ke rekening kas lingkungan dicatat dan menunggu verifikasi admin.`;

  let pembayaranId = 0;
  db.exec('BEGIN');
  try {
    db.prepare(
      `UPDATE tagihan_ipl
       SET status = 'MENUNGGU_VERIFIKASI', catatan_admin = NULL, updated_at = datetime('now')
       WHERE id = ?`
    ).run(tagihan.id);

    const insPay = db
      .prepare(
        `INSERT INTO pembayaran (
           tagihan_id, rumah_id, warga_id, bulan, tahun, jumlah_bayar,
           tanggal_transfer, metode_pembayaran, catatan_warga, status
         ) VALUES (?, ?, ?, ?, ?, ?, ?, 'Transfer Bank', ?, 'MENUNGGU_VERIFIKASI')`
      )
      .run(
        tagihan.id,
        rumahId,
        wargaId,
        bulan,
        tahun,
        tagihan.nominal,
        todayStr,
        catatan
      );
    pembayaranId = Number(insPay.lastInsertRowid);

    db.prepare(
      `UPDATE pengaturan_autodebet
       SET terakhir_dieksekusi_periode = ?,
           terakhir_dieksekusi_at = datetime('now'),
           updated_at = datetime('now')
       WHERE id = ?`
    ).run(periodeKey, mandate.id);

    db.prepare(
      `INSERT INTO riwayat_autodebet (
         rumah_id, tagihan_id, pembayaran_id, bulan, tahun, nominal,
         nama_bank, nomor_rekening_masked, status, keterangan, dipicu_oleh
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'BERHASIL', ?, ?)`
    ).run(
      rumahId,
      tagihan.id,
      pembayaranId,
      bulan,
      tahun,
      tagihan.nominal,
      mandate.nama_bank,
      maskedRek,
      keteranganSukses,
      dipicuOleh
    );

    db.prepare(
      `INSERT INTO notifikasi_warga (rumah_id, pembayaran_id, tipe, judul, pesan)
       VALUES (?, ?, 'INFO_TAGIHAN', ?, ?)`
    ).run(
      rumahId,
      pembayaranId,
      `Autodebet ${periodeLabel} Diproses`,
      `Pembayaran IPL ${periodeLabel} sebesar ${formatRupiah(tagihan.nominal)} via autodebet ${mandate.nama_bank} (${maskedRek}) telah tercatat otomatis dan menunggu verifikasi admin.`
    );

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  return {
    status: 'BERHASIL',
    message: `Pembayaran autodebet ${periodeLabel} sebesar ${formatRupiah(tagihan.nominal)} berhasil diproses via Transfer Bank ${mandate.nama_bank} (${maskedRek}) dan masuk antrean verifikasi admin.`,
    pembayaranId,
  };
}

export function runScheduledAutodebets(): void {
  try {
    const { dayOfMonth, periodeKey } = getCurrentPeriodParts();

    const candidates = db
      .prepare(
        `SELECT pa.rumah_id, pa.warga_id
         FROM pengaturan_autodebet pa
         JOIN warga w ON w.id = pa.warga_id
         WHERE pa.aktif = 1
           AND pa.persetujuan_mandat = 1
           AND w.status_aktif = 1
           AND pa.tanggal_debet <= ?
           AND (pa.terakhir_dieksekusi_periode IS NULL OR pa.terakhir_dieksekusi_periode != ?)`
      )
      .all(dayOfMonth, periodeKey) as Array<{ rumah_id: number; warga_id: number }>;

    for (const item of candidates) {
      executeAutodebetForRumah(item.rumah_id, item.warga_id, 'OTOMATIS');
    }
  } catch (err) {
    console.error('Error scheduler autodebet:', err);
  }
}

export function startAutodebetScheduler(): void {
  const initialDelay = setTimeout(() => {
    runScheduledAutodebets();
  }, 12 * 1000);
  initialDelay.unref?.();

  const timer = setInterval(() => {
    runScheduledAutodebets();
  }, 15 * 60 * 1000);
  timer.unref?.();
}
