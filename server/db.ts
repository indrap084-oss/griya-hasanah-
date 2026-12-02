import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const UPLOADS_DIR = path.resolve(process.cwd(), 'uploads');
export const BUKTI_DIR = path.resolve(UPLOADS_DIR, 'bukti');
export const LOGOS_DIR = path.resolve(UPLOADS_DIR, 'logos');
export const DB_PATH = path.resolve(DATA_DIR, 'ipl.db');

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(BUKTI_DIR, { recursive: true });
fs.mkdirSync(LOGOS_DIR, { recursive: true });

export const db = new DatabaseSync(DB_PATH);

db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

export function initDatabase(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS admins (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE,
      nama_lengkap TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS rumah (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      blok TEXT NOT NULL,
      nomor_rumah TEXT NOT NULL,
      tipe_rumah TEXT NOT NULL DEFAULT 'Standar',
      nominal_ipl_khusus INTEGER,
      status_huni TEXT NOT NULL DEFAULT 'Dihuni',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(blok, nomor_rumah)
    );

    CREATE TABLE IF NOT EXISTS warga (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      rumah_id INTEGER NOT NULL REFERENCES rumah(id) ON DELETE CASCADE,
      username TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      nama_pemilik TEXT NOT NULL,
      nomor_telepon TEXT NOT NULL,
      email TEXT,
      status_aktif INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS tagihan_ipl (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      rumah_id INTEGER NOT NULL REFERENCES rumah(id) ON DELETE CASCADE,
      bulan INTEGER NOT NULL CHECK(bulan >= 1 AND bulan <= 12),
      tahun INTEGER NOT NULL CHECK(tahun >= 2000 AND tahun <= 2100),
      nominal INTEGER NOT NULL CHECK(nominal >= 0),
      jatuh_tempo TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'BELUM_BAYAR' CHECK(status IN ('BELUM_BAYAR', 'MENUNGGU_VERIFIKASI', 'LUNAS', 'DITOLAK')),
      catatan_admin TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(rumah_id, bulan, tahun)
    );

    CREATE TABLE IF NOT EXISTS pembayaran (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      tagihan_id INTEGER NOT NULL REFERENCES tagihan_ipl(id) ON DELETE CASCADE,
      rumah_id INTEGER NOT NULL REFERENCES rumah(id) ON DELETE CASCADE,
      warga_id INTEGER NOT NULL REFERENCES warga(id) ON DELETE CASCADE,
      bulan INTEGER NOT NULL,
      tahun INTEGER NOT NULL,
      jumlah_bayar INTEGER NOT NULL CHECK(jumlah_bayar > 0),
      tanggal_transfer TEXT NOT NULL,
      metode_pembayaran TEXT NOT NULL CHECK(metode_pembayaran IN ('Transfer Bank', 'QRIS', 'Tunai')),
      catatan_warga TEXT,
      status TEXT NOT NULL DEFAULT 'MENUNGGU_VERIFIKASI' CHECK(status IN ('MENUNGGU_VERIFIKASI', 'LUNAS', 'DITOLAK')),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS bukti_pembayaran (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      pembayaran_id INTEGER NOT NULL REFERENCES pembayaran(id) ON DELETE CASCADE,
      nama_file_asli TEXT NOT NULL,
      nama_file_tersimpan TEXT NOT NULL,
      mime_type TEXT NOT NULL,
      ukuran_bytes INTEGER NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS riwayat_verifikasi (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      pembayaran_id INTEGER NOT NULL REFERENCES pembayaran(id) ON DELETE CASCADE,
      admin_id INTEGER REFERENCES admins(id) ON DELETE SET NULL,
      admin_username TEXT NOT NULL,
      keputusan TEXT NOT NULL CHECK(keputusan IN ('DITERIMA', 'DITOLAK')),
      alasan TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS pengaturan_perumahan (
      id INTEGER PRIMARY KEY CHECK(id = 1),
      nama_perumahan TEXT NOT NULL,
      alamat_perumahan TEXT NOT NULL,
      nominal_ipl_default INTEGER NOT NULL DEFAULT 250000,
      nama_bank TEXT NOT NULL DEFAULT 'Bank BCA',
      nomor_rekening TEXT NOT NULL DEFAULT '8801234567',
      atas_nama_rekening TEXT NOT NULL DEFAULT 'Paguyuban Warga Perumahan',
      info_qris TEXT NOT NULL DEFAULT 'Scan QRIS resmi kas lingkungan di pos keamanan atau kantor sekretariat RW.',
      logo_filename TEXT,
      kontak_admin TEXT NOT NULL DEFAULT '0812-0000-0000',
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS permintaan_reset_password (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL,
      nama_pelapor TEXT NOT NULL,
      blok_rumah TEXT NOT NULL,
      nomor_telepon TEXT NOT NULL,
      catatan TEXT,
      status TEXT NOT NULL DEFAULT 'MENUNGGU' CHECK(status IN ('MENUNGGU', 'SELESAI')),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      resolved_at TEXT
    );

    CREATE TABLE IF NOT EXISTS pengumuman (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      judul TEXT NOT NULL,
      isi TEXT NOT NULL,
      kategori TEXT NOT NULL DEFAULT 'Umum' CHECK(kategori IN ('Umum', 'Kerja Bakti', 'Perbaikan', 'Keamanan', 'Penting')),
      admin_username TEXT NOT NULL,
      aktif INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS notifikasi_warga (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      rumah_id INTEGER NOT NULL REFERENCES rumah(id) ON DELETE CASCADE,
      pembayaran_id INTEGER REFERENCES pembayaran(id) ON DELETE CASCADE,
      pengumuman_id INTEGER REFERENCES pengumuman(id) ON DELETE CASCADE,
      tipe TEXT NOT NULL CHECK(tipe IN ('DISETUJUI', 'DITOLAK', 'INFO_TAGIHAN', 'PENGUMUMAN')),
      judul TEXT NOT NULL,
      pesan TEXT NOT NULL,
      dibaca INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS pengaturan_pengingat (
      id INTEGER PRIMARY KEY CHECK(id = 1),
      aktif_otomatis INTEGER NOT NULL DEFAULT 0,
      hari_sebelum_jatuh_tempo INTEGER NOT NULL DEFAULT 3,
      jam_kirim TEXT NOT NULL DEFAULT '09:00',
      saluran_default TEXT NOT NULL DEFAULT 'whatsapp' CHECK(saluran_default IN ('whatsapp', 'email', 'keduanya')),
      template_pesan TEXT NOT NULL,
      terakhir_dijalankan_tanggal TEXT,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS riwayat_pengingat (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      tagihan_id INTEGER NOT NULL REFERENCES tagihan_ipl(id) ON DELETE CASCADE,
      rumah_id INTEGER NOT NULL REFERENCES rumah(id) ON DELETE CASCADE,
      warga_id INTEGER REFERENCES warga(id) ON DELETE SET NULL,
      saluran TEXT NOT NULL CHECK(saluran IN ('whatsapp', 'email')),
      tujuan TEXT NOT NULL,
      pesan TEXT NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('TERKIRIM', 'GAGAL')),
      respon_api TEXT,
      dipicu_oleh TEXT NOT NULL CHECK(dipicu_oleh IN ('OTOMATIS', 'MANUAL')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS sop_bantuan (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      judul TEXT NOT NULL,
      kategori TEXT NOT NULL DEFAULT 'Operasional Umum' CHECK(kategori IN (
        'Penagihan Bulanan',
        'Verifikasi Pembayaran',
        'Data Warga & Akun',
        'Pengingat & Komunikasi',
        'Laporan & Arsip',
        'Operasional Umum'
      )),
      ringkasan TEXT NOT NULL DEFAULT '',
      langkah_sop TEXT NOT NULL,
      is_pinned INTEGER NOT NULL DEFAULT 0,
      urutan INTEGER NOT NULL DEFAULT 0,
      admin_username TEXT NOT NULL DEFAULT 'admin',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS pengaturan_autodebet (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      rumah_id INTEGER NOT NULL UNIQUE REFERENCES rumah(id) ON DELETE CASCADE,
      warga_id INTEGER NOT NULL REFERENCES warga(id) ON DELETE CASCADE,
      aktif INTEGER NOT NULL DEFAULT 0,
      nama_bank TEXT NOT NULL,
      nomor_rekening TEXT NOT NULL,
      nama_pemilik_rekening TEXT NOT NULL,
      tanggal_debet INTEGER NOT NULL DEFAULT 5 CHECK(tanggal_debet >= 1 AND tanggal_debet <= 28),
      batas_maksimal_nominal INTEGER,
      persetujuan_mandat INTEGER NOT NULL DEFAULT 0,
      terakhir_dieksekusi_periode TEXT,
      terakhir_dieksekusi_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS riwayat_autodebet (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      rumah_id INTEGER NOT NULL REFERENCES rumah(id) ON DELETE CASCADE,
      tagihan_id INTEGER REFERENCES tagihan_ipl(id) ON DELETE SET NULL,
      pembayaran_id INTEGER REFERENCES pembayaran(id) ON DELETE SET NULL,
      bulan INTEGER NOT NULL,
      tahun INTEGER NOT NULL,
      nominal INTEGER NOT NULL,
      nama_bank TEXT NOT NULL,
      nomor_rekening_masked TEXT NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('BERHASIL', 'DILEWATI', 'GAGAL')),
      keterangan TEXT NOT NULL,
      dipicu_oleh TEXT NOT NULL CHECK(dipicu_oleh IN ('OTOMATIS', 'MANUAL')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  // Ensure existing databases receive the email column on warga
  const wargaCols = db.prepare('PRAGMA table_info(warga)').all() as Array<{ name: string }>;
  if (!wargaCols.some((c) => c.name === 'email')) {
    db.exec('ALTER TABLE warga ADD COLUMN email TEXT;');
  }

  // Migrate existing notifikasi_warga table if it does not yet allow PENGUMUMAN
  const notifTableRow = db
    .prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'notifikasi_warga'")
    .get() as { sql: string } | undefined;
  if (notifTableRow && !notifTableRow.sql.includes('PENGUMUMAN')) {
    db.exec(`
      PRAGMA foreign_keys = OFF;
      BEGIN;
      CREATE TABLE notifikasi_warga_new (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        rumah_id INTEGER NOT NULL REFERENCES rumah(id) ON DELETE CASCADE,
        pembayaran_id INTEGER REFERENCES pembayaran(id) ON DELETE CASCADE,
        pengumuman_id INTEGER REFERENCES pengumuman(id) ON DELETE CASCADE,
        tipe TEXT NOT NULL CHECK(tipe IN ('DISETUJUI', 'DITOLAK', 'INFO_TAGIHAN', 'PENGUMUMAN')),
        judul TEXT NOT NULL,
        pesan TEXT NOT NULL,
        dibaca INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );
      INSERT INTO notifikasi_warga_new (id, rumah_id, pembayaran_id, tipe, judul, pesan, dibaca, created_at)
      SELECT id, rumah_id, pembayaran_id, tipe, judul, pesan, dibaca, created_at FROM notifikasi_warga;
      DROP TABLE notifikasi_warga;
      ALTER TABLE notifikasi_warga_new RENAME TO notifikasi_warga;
      COMMIT;
      PRAGMA foreign_keys = ON;
    `);
  }

  const existingSettings = db
    .prepare('SELECT id FROM pengaturan_perumahan WHERE id = 1')
    .get();
  if (!existingSettings) {
    db.prepare(`
      INSERT INTO pengaturan_perumahan (
        id, nama_perumahan, alamat_perumahan, nominal_ipl_default,
        nama_bank, nomor_rekening, atas_nama_rekening, info_qris, kontak_admin
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      1,
      'Perumahan Griya Hasanah Pasir Tanjung',
      'Griya Hasanah Blok A 46, Pasirtanjung, Kec. Cikarang Pusat, Kabupaten Bekasi, Jawa Barat 17530',
      250000,
      'Bank BCA',
      '8801234567',
      'Kas Lingkungan Griya Hasanah',
      'Pembayaran QRIS atas nama Paguyuban Griya Hasanah Pasir Tanjung tersedia di Sekretariat RW & Pos Utama.',
      '0812-3456-7890'
    );
  }

  const existingReminderSettings = db
    .prepare('SELECT id FROM pengaturan_pengingat WHERE id = 1')
    .get();
  if (!existingReminderSettings) {
    db.prepare(`
      INSERT INTO pengaturan_pengingat (
        id, aktif_otomatis, hari_sebelum_jatuh_tempo, jam_kirim, saluran_default, template_pesan
      ) VALUES (?, ?, ?, ?, ?, ?)
    `).run(
      1,
      0,
      3,
      '09:00',
      'whatsapp',
      'Yth. Bapak/Ibu {nama} (Blok {blok} No. {nomor_rumah}), pengingat iuran IPL {nama_perumahan} periode {periode} sebesar {nominal} jatuh tempo pada {jatuh_tempo}. Pembayaran dapat ditransfer ke {rekening}. Terima kasih.'
    );
  }

  const existingSopCount = (
    db.prepare('SELECT COUNT(*) AS cnt FROM sop_bantuan').get() as { cnt: number }
  ).cnt;

  if (existingSopCount === 0) {
    const insertSop = db.prepare(`
      INSERT INTO sop_bantuan (
        judul, kategori, ringkasan, langkah_sop, is_pinned, urutan, admin_username
      ) VALUES (?, ?, ?, ?, ?, ?, ?)
    `);

    const defaultSops: Array<[string, string, string, string, number, number]> = [
      [
        'SOP 1: Penerbitan Tagihan IPL Bulanan (Siklus Awal Bulan)',
        'Penagihan Bulanan',
        'Prosedur wajib setiap tanggal 1 untuk menerbitkan tagihan IPL ke seluruh rumah aktif dan menetapkan tanggal jatuh tempo.',
        '1. Buka menu "Tagihan IPL" di sidebar kiri Dashboard Admin.\n2. Pada panel "Terbitkan Tagihan Bulanan", pilih Bulan & Tahun periode berjalan.\n3. Pastikan tanggal Jatuh Tempo diisi sesuai kesepakatan warga (umumnya tanggal 10 setiap bulan).\n4. Biarkan nominal kosong agar otomatis memakai tarif default/tarif khusus tiap rumah, atau isi nominal khusus bila ada penyesuaian.\n5. Klik "Terbitkan Tagihan Sekarang" dan cek ringkasan jumlah tagihan di tab Ringkasan.',
        1,
        1,
      ],
      [
        'SOP 2: Verifikasi Bukti Transfer & Penanganan Pembayaran Ditolak',
        'Verifikasi Pembayaran',
        'Standar pemeriksaan bukti bayar yang diunggah warga agar kas lingkungan tercatat akurat dan transparan.',
        '1. Buka menu "Verifikasi Pembayaran" dan filter status "Menunggu Verifikasi".\n2. Klik tombol "Lihat Bukti" untuk memeriksa foto/PDF struk transfer atau QRIS.\n3. Cocokkan nominal transfer, tanggal transaksi, dan rekening tujuan dengan mutasi rekening kas perumahan.\n4. Jika sesuai, klik "TERIMA PEMBAYARAN" — status tagihan otomatis berubah menjadi LUNAS dan warga mendapat notifikasi.\n5. Jika buram, nominal kurang, atau bukti ganda, klik "TOLAK" dan tuliskan alasan yang jelas agar warga bisa mengunggah ulang.',
        1,
        2,
      ],
      [
        'SOP 3: Pendaftaran Warga Baru, Edit Tarif Khusus & Reset Password',
        'Data Warga & Akun',
        'Panduan menambah akun login warga baru, mengatur tarif IPL khusus (misal ruko/kavling), dan membantu warga yang lupa password.',
        '1. Buka menu "Data Warga & Rumah" lalu klik "+ Tambah Warga".\n2. Lengkapi Blok, Nomor Rumah, Nama Pemilik, Nomor WhatsApp/HP, Email (opsional untuk pengingat), serta Username & Password awal.\n3. Jika rumah memiliki iuran berbeda dari tarif standar, isi kolom "Tarif IPL Khusus"; kosongkan jika mengikuti tarif default.\n4. Untuk warga yang melapor lupa password dari halaman login, cek panel "Permintaan Reset Password" di tab Data Warga, buat password baru, lalu sampaikan ke warga via WhatsApp.',
        1,
        3,
      ],
      [
        'SOP 4: Pengingat Jatuh Tempo Otomatis & Pengumuman Warga',
        'Pengingat & Komunikasi',
        'Cara mengirimkan pengingat tagihan belum lunas via WhatsApp/Email serta memposting pengumuman lingkungan.',
        '1. Untuk pengingat jatuh tempo, buka menu "Pengingat Jatuh Tempo".\n2. Atur jadwal otomatis (berapa hari sebelum jatuh tempo & jam kirim) serta template pesan yang sopan, lalu klik Simpan.\n3. Admin juga dapat menekan tombol "Kirim Sekarang" per warga atau massal untuk tagihan yang mendekati/melewati jatuh tempo.\n4. Untuk informasi kegiatan (kerja bakti, perbaikan jalan, keamanan), gunakan menu "Pengumuman Warga" agar tampil langsung di notifikasi dashboard seluruh warga.',
        0,
        4,
      ],
      [
        'FAQ: Bagaimana Cara Ekspor Laporan Bulanan & Backup Database Rutin?',
        'Laporan & Arsip',
        'Langkah mengunduh rekapitulasi keuangan Excel/PDF serta melakukan backup data pengurus di akhir bulan.',
        '1. Buka menu "Laporan Keuangan", pilih Tahun, Bulan, dan Blok yang ingin direkap.\n2. Gunakan tombol "Export Excel" atau "Export PDF" untuk dibagikan pada rapat bulanan paguyuban/RW.\n3. Untuk migrasi atau arsip daftar kontak warga offline, buka menu "Data Warga & Rumah" dan klik "Download CSV".\n4. Lakukan backup berkala setiap akhir bulan melalui menu "Pengaturan & Backup" dengan mengunduh file SQLite (.db) atau JSON (.json).',
        0,
        5,
      ],
    ];

    for (const [judul, kategori, ringkasan, langkahSop, isPinned, urutan] of defaultSops) {
      insertSop.run(judul, kategori, ringkasan, langkahSop, isPinned, urutan, 'sistem');
    }
  }
}

initDatabase();
