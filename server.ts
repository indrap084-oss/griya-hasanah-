import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import multer from 'multer';
import { BUKTI_DIR, DB_PATH, LOGOS_DIR, db } from './server/db.ts';
import {
  executeAutodebetForRumah,
  getAutodebetForRumah,
  maskAccountNumber,
  startAutodebetScheduler,
} from './server/autodebet.ts';
import { generateSqlDump } from './server/backupSql.ts';
import {
  dispatchReminderForBill,
  getChannelConfigStatus,
  getDueOrOverdueUnpaidBills,
  getReminderSettings,
  renderReminderMessage,
  runDueDateReminders,
  startReminderScheduler,
  type UnpaidBillTarget,
} from './server/reminder.ts';
import {
  hashPassword,
  requireAdmin,
  requireAuth,
  requireWarga,
  safeResolveInDir,
  signToken,
  validateMagicBytes,
  verifyPassword,
  type AuthenticatedRequest,
} from './server/security.ts';

dotenv.config();

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.disable('x-powered-by');
app.use(express.json({ limit: '2mb' }));

// Security headers
app.use((_req: Request, res: Response, next: NextFunction) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

const uploadBukti = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 }, // 5 MB
  fileFilter: (_req, file, cb) => {
    const allowedMimes = ['image/jpeg', 'image/png', 'application/pdf'];
    const ext = path.extname(file.originalname).toLowerCase();
    const allowedExts = ['.jpg', '.jpeg', '.png', '.pdf'];
    if (allowedMimes.includes(file.mimetype) && allowedExts.includes(ext)) {
      cb(null, true);
    } else {
      cb(new Error('Format file harus berupa JPG, JPEG, PNG, atau PDF.'));
    }
  },
});

const uploadLogo = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 2 * 1024 * 1024 }, // 2 MB
  fileFilter: (_req, file, cb) => {
    const allowedMimes = ['image/jpeg', 'image/png', 'image/webp'];
    const ext = path.extname(file.originalname).toLowerCase();
    const allowedExts = ['.jpg', '.jpeg', '.png', '.webp'];
    if (allowedMimes.includes(file.mimetype) && allowedExts.includes(ext)) {
      cb(null, true);
    } else {
      cb(new Error('Logo harus berupa gambar JPG, PNG, atau WEBP.'));
    }
  },
});

function getEnvAdminCreds(): { username: string; password: string } | null {
  const u = process.env.ADMIN_USERNAME?.trim();
  const p = process.env.ADMIN_PASSWORD?.trim();
  if (u && p) return { username: u, password: p };
  return null;
}

function adminNeedsSetup(): boolean {
  if (getEnvAdminCreds()) return false;
  const row = db.prepare('SELECT COUNT(*) AS cnt FROM admins').get() as { cnt: number };
  return (row?.cnt ?? 0) === 0;
}

function safeCompareString(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function getSettingsRow() {
  return db
    .prepare(
      `SELECT id, nama_perumahan, alamat_perumahan, nominal_ipl_default,
              nama_bank, nomor_rekening, atas_nama_rekening, info_qris,
              logo_filename, kontak_admin, updated_at
       FROM pengaturan_perumahan WHERE id = 1`
    )
    .get() as Record<string, unknown>;
}

const BULAN_INDO_SERVER = [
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

function getBulanIndoServer(bulan: number): string {
  return BULAN_INDO_SERVER[bulan - 1] ?? `Bulan ${bulan}`;
}

function formatRupiahServer(amount: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(amount);
}

// ==========================================
// PUBLIC ROUTES
// ==========================================

app.get('/api/public/settings', (_req: Request, res: Response) => {
  try {
    const settings = getSettingsRow();
    res.json({
      settings: {
        ...settings,
        hasLogo: Boolean(settings?.logo_filename),
      },
      adminNeedsSetup: adminNeedsSetup(),
    });
  } catch (err) {
    console.error('Error fetching public settings:', err);
    res.status(500).json({ error: 'Gagal memuat pengaturan perumahan.' });
  }
});

app.get('/api/public/logo', (_req: Request, res: Response) => {
  try {
    const row = db
      .prepare('SELECT logo_filename FROM pengaturan_perumahan WHERE id = 1')
      .get() as { logo_filename: string | null } | undefined;
    if (!row?.logo_filename) {
      res.status(404).json({ error: 'Logo belum diatur.' });
      return;
    }
    const safePath = safeResolveInDir(LOGOS_DIR, row.logo_filename);
    if (!safePath || !fs.existsSync(safePath)) {
      res.status(404).json({ error: 'File logo tidak ditemukan.' });
      return;
    }
    res.sendFile(safePath);
  } catch (err) {
    console.error('Error serving logo:', err);
    res.status(500).json({ error: 'Gagal memuat logo.' });
  }
});

// ==========================================
// AUTHENTICATION ROUTES
// ==========================================

app.post('/api/auth/setup-admin', (req: Request, res: Response) => {
  try {
    if (!adminNeedsSetup()) {
      res.status(403).json({ error: 'Akun admin utama sudah aktif.' });
      return;
    }
    const { username, namaLengkap, password } = req.body ?? {};
    const cleanUser = typeof username === 'string' ? username.trim() : '';
    const cleanName =
      typeof namaLengkap === 'string' && namaLengkap.trim().length >= 2
        ? namaLengkap.trim()
        : 'Administrator Perumahan';
    const cleanPass = typeof password === 'string' ? password : '';

    if (cleanUser.length < 3 || !/^[a-zA-Z0-9_.-]+$/.test(cleanUser)) {
      res.status(400).json({
        error: 'Username minimal 3 karakter (hanya huruf, angka, titik, garis bawah, atau strip).',
      });
      return;
    }
    if (cleanPass.length < 4) {
      res.status(400).json({ error: 'Password minimal 4 karakter.' });
      return;
    }

    const hash = hashPassword(cleanPass);
    const info = db
      .prepare(
        'INSERT INTO admins (username, nama_lengkap, password_hash) VALUES (?, ?, ?)'
      )
      .run(cleanUser, cleanName, hash);

    const adminId = Number(info.lastInsertRowid);
    const token = signToken({
      role: 'admin',
      id: adminId,
      username: cleanUser,
      rumahId: null,
    });

    res.status(201).json({
      token,
      user: {
        role: 'admin',
        id: adminId,
        username: cleanUser,
        nama: cleanName,
      },
    });
  } catch (err) {
    console.error('Error setup-admin:', err);
    res.status(500).json({ error: 'Gagal mengaktifkan akun admin.' });
  }
});

app.post('/api/auth/login', (req: Request, res: Response) => {
  try {
    const { role, username, password } = req.body ?? {};
    const cleanUser = typeof username === 'string' ? username.trim() : '';
    const cleanPass = typeof password === 'string' ? password : '';

    if (!cleanUser || !cleanPass) {
      res.status(400).json({ error: 'Username dan password wajib diisi.' });
      return;
    }

    if (role === 'admin') {
      const envAdmin = getEnvAdminCreds();
      if (
        envAdmin &&
        safeCompareString(cleanUser, envAdmin.username) &&
        safeCompareString(cleanPass, envAdmin.password)
      ) {
        let adminRow = db
          .prepare('SELECT id, username, nama_lengkap FROM admins WHERE username = ?')
          .get(cleanUser) as { id: number; username: string; nama_lengkap: string } | undefined;

        if (!adminRow) {
          const info = db
            .prepare('INSERT INTO admins (username, nama_lengkap, password_hash) VALUES (?, ?, ?)')
            .run(cleanUser, 'Administrator Utama', hashPassword(cleanPass));
          adminRow = {
            id: Number(info.lastInsertRowid),
            username: cleanUser,
            nama_lengkap: 'Administrator Utama',
          };
        }

        const token = signToken({
          role: 'admin',
          id: adminRow.id,
          username: adminRow.username,
          rumahId: null,
        });
        res.json({
          token,
          user: {
            role: 'admin',
            id: adminRow.id,
            username: adminRow.username,
            nama: adminRow.nama_lengkap,
          },
        });
        return;
      }

      const admin = db
        .prepare('SELECT id, username, nama_lengkap, password_hash FROM admins WHERE username = ?')
        .get(cleanUser) as
        | { id: number; username: string; nama_lengkap: string; password_hash: string }
        | undefined;

      if (!admin || !verifyPassword(cleanPass, admin.password_hash)) {
        res.status(401).json({ error: 'Username atau password admin salah.' });
        return;
      }

      const token = signToken({
        role: 'admin',
        id: admin.id,
        username: admin.username,
        rumahId: null,
      });

      res.json({
        token,
        user: {
          role: 'admin',
          id: admin.id,
          username: admin.username,
          nama: admin.nama_lengkap,
        },
      });
      return;
    }

    // Default: warga login
    const warga = db
      .prepare(
        `SELECT w.id, w.rumah_id, w.username, w.password_hash, w.nama_pemilik,
                w.nomor_telepon, w.status_aktif, r.blok, r.nomor_rumah
         FROM warga w
         JOIN rumah r ON r.id = w.rumah_id
         WHERE w.username = ?`
      )
      .get(cleanUser) as
      | {
          id: number;
          rumah_id: number;
          username: string;
          password_hash: string;
          nama_pemilik: string;
          nomor_telepon: string;
          status_aktif: number;
          blok: string;
          nomor_rumah: string;
        }
      | undefined;

    if (!warga || !verifyPassword(cleanPass, warga.password_hash)) {
      res.status(401).json({ error: 'Username atau password warga salah.' });
      return;
    }

    if (warga.status_aktif !== 1) {
      res.status(403).json({
        error: 'Akun warga dinonaktifkan. Silakan hubungi pengurus perumahan.',
      });
      return;
    }

    const token = signToken({
      role: 'warga',
      id: warga.id,
      username: warga.username,
      rumahId: warga.rumah_id,
    });

    res.json({
      token,
      user: {
        role: 'warga',
        id: warga.id,
        username: warga.username,
        nama: warga.nama_pemilik,
        rumahId: warga.rumah_id,
        blok: warga.blok,
        nomorRumah: warga.nomor_rumah,
        nomorTelepon: warga.nomor_telepon,
      },
    });
  } catch (err) {
    console.error('Error login:', err);
    res.status(500).json({ error: 'Terjadi kesalahan saat proses login.' });
  }
});

app.post('/api/auth/forgot-password', (req: Request, res: Response) => {
  try {
    const { username, namaPelapor, blokRumah, nomorTelepon, catatan } = req.body ?? {};
    const u = typeof username === 'string' ? username.trim() : '';
    const n = typeof namaPelapor === 'string' ? namaPelapor.trim() : '';
    const b = typeof blokRumah === 'string' ? blokRumah.trim() : '';
    const t = typeof nomorTelepon === 'string' ? nomorTelepon.trim() : '';
    const c = typeof catatan === 'string' ? catatan.trim() : '';

    if (!u || !n || !b || !t) {
      res.status(400).json({
        error: 'Username, nama pemilik, blok/nomor rumah, dan nomor telepon wajib diisi.',
      });
      return;
    }

    db.prepare(
      `INSERT INTO permintaan_reset_password (username, nama_pelapor, blok_rumah, nomor_telepon, catatan)
       VALUES (?, ?, ?, ?, ?)`
    ).run(u, n, b, t, c || null);

    res.status(201).json({
      message:
        'Permintaan reset password berhasil dikirim ke Admin. Admin akan menghubungi Anda untuk memberikan password baru.',
    });
  } catch (err) {
    console.error('Error forgot-password:', err);
    res.status(500).json({ error: 'Gagal mengirim permintaan bantuan reset password.' });
  }
});

app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  try {
    if (req.auth?.role === 'admin') {
      const admin = db
        .prepare('SELECT id, username, nama_lengkap FROM admins WHERE id = ?')
        .get(req.auth.id) as { id: number; username: string; nama_lengkap: string } | undefined;
      if (!admin) {
        res.status(404).json({ error: 'Akun admin tidak ditemukan.' });
        return;
      }
      res.json({
        user: {
          role: 'admin',
          id: admin.id,
          username: admin.username,
          nama: admin.nama_lengkap,
        },
      });
      return;
    }

    const warga = db
      .prepare(
        `SELECT w.id, w.rumah_id, w.username, w.nama_pemilik, w.nomor_telepon,
                r.blok, r.nomor_rumah
         FROM warga w
         JOIN rumah r ON r.id = w.rumah_id
         WHERE w.id = ? AND w.status_aktif = 1`
      )
      .get(req.auth?.id ?? 0) as
      | {
          id: number;
          rumah_id: number;
          username: string;
          nama_pemilik: string;
          nomor_telepon: string;
          blok: string;
          nomor_rumah: string;
        }
      | undefined;

    if (!warga) {
      res.status(404).json({ error: 'Akun warga tidak ditemukan.' });
      return;
    }

    res.json({
      user: {
        role: 'warga',
        id: warga.id,
        username: warga.username,
        nama: warga.nama_pemilik,
        rumahId: warga.rumah_id,
        blok: warga.blok,
        nomorRumah: warga.nomor_rumah,
        nomorTelepon: warga.nomor_telepon,
      },
    });
  } catch (err) {
    console.error('Error /api/auth/me:', err);
    res.status(500).json({ error: 'Gagal memeriksa sesi pengguna.' });
  }
});

app.post('/api/auth/change-password', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  try {
    const { currentPassword, newPassword } = req.body ?? {};
    if (typeof currentPassword !== 'string' || typeof newPassword !== 'string') {
      res.status(400).json({ error: 'Password lama dan password baru wajib diisi.' });
      return;
    }
    if (newPassword.length < 6) {
      res.status(400).json({ error: 'Password baru minimal 6 karakter.' });
      return;
    }

    if (req.auth?.role === 'admin') {
      const admin = db
        .prepare('SELECT id, password_hash FROM admins WHERE id = ?')
        .get(req.auth.id) as { id: number; password_hash: string } | undefined;
      if (!admin || !verifyPassword(currentPassword, admin.password_hash)) {
        res.status(400).json({ error: 'Password lama tidak sesuai.' });
        return;
      }
      db.prepare('UPDATE admins SET password_hash = ? WHERE id = ?').run(
        hashPassword(newPassword),
        admin.id
      );
      res.json({ message: 'Password admin berhasil diperbarui.' });
      return;
    }

    const warga = db
      .prepare('SELECT id, password_hash FROM warga WHERE id = ?')
      .get(req.auth?.id ?? 0) as { id: number; password_hash: string } | undefined;
    if (!warga || !verifyPassword(currentPassword, warga.password_hash)) {
      res.status(400).json({ error: 'Password lama tidak sesuai.' });
      return;
    }
    db.prepare("UPDATE warga SET password_hash = ?, updated_at = datetime('now') WHERE id = ?").run(
      hashPassword(newPassword),
      warga.id
    );
    res.json({ message: 'Password Anda berhasil diperbarui.' });
  } catch (err) {
    console.error('Error change-password:', err);
    res.status(500).json({ error: 'Gagal mengubah password.' });
  }
});

// ==========================================
// PROTECTED FILE ACCESS (BUKTI PEMBAYARAN)
// ==========================================

app.get('/api/bukti/:id', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  try {
    const buktiId = Number(req.params.id);
    if (!Number.isInteger(buktiId) || buktiId <= 0) {
      res.status(400).json({ error: 'ID bukti tidak valid.' });
      return;
    }

    const row = db
      .prepare(
        `SELECT b.id, b.nama_file_asli, b.nama_file_tersimpan, b.mime_type, p.rumah_id
         FROM bukti_pembayaran b
         JOIN pembayaran p ON p.id = b.pembayaran_id
         WHERE b.id = ?`
      )
      .get(buktiId) as
      | {
          id: number;
          nama_file_asli: string;
          nama_file_tersimpan: string;
          mime_type: string;
          rumah_id: number;
        }
      | undefined;

    if (!row) {
      res.status(404).json({ error: 'Bukti pembayaran tidak ditemukan.' });
      return;
    }

    // Strict ownership check: warga may ONLY access their own house's files
    if (req.auth?.role === 'warga' && row.rumah_id !== req.auth.rumahId) {
      res.status(403).json({ error: 'Anda tidak memiliki izin mengakses file ini.' });
      return;
    }

    const safePath = safeResolveInDir(BUKTI_DIR, row.nama_file_tersimpan);
    if (!safePath || !fs.existsSync(safePath)) {
      res.status(404).json({ error: 'File bukti tidak ditemukan di server.' });
      return;
    }

    res.setHeader('Content-Type', row.mime_type);
    res.setHeader(
      'Content-Disposition',
      `inline; filename="${encodeURIComponent(row.nama_file_asli)}"`
    );
    res.sendFile(safePath);
  } catch (err) {
    console.error('Error serving bukti:', err);
    res.status(500).json({ error: 'Gagal membuka bukti pembayaran.' });
  }
});

// ==========================================
// WARGA ROUTES (STRICTLY SCOPED TO OWN RUMAH)
// ==========================================

app.get('/api/warga/dashboard', requireWarga, (req: AuthenticatedRequest, res: Response) => {
  try {
    const rumahId = req.auth!.rumahId!;
    const wargaId = req.auth!.id;

    const profil = db
      .prepare(
        `SELECT w.id, w.username, w.nama_pemilik, w.nomor_telepon, w.email,
                r.id AS rumah_id, r.blok, r.nomor_rumah, r.tipe_rumah,
                r.nominal_ipl_khusus, r.status_huni
         FROM warga w
         JOIN rumah r ON r.id = w.rumah_id
         WHERE w.id = ? AND w.rumah_id = ?`
      )
      .get(wargaId, rumahId) as Record<string, unknown> | undefined;

    if (!profil) {
      res.status(404).json({ error: 'Data warga tidak ditemukan.' });
      return;
    }

    const settings = getSettingsRow();
    const nominalBulanan =
      (profil.nominal_ipl_khusus as number | null) ??
      (settings.nominal_ipl_default as number);

    const tagihanList = db
      .prepare(
        `SELECT id, rumah_id, bulan, tahun, nominal, jatuh_tempo, status, catatan_admin, created_at, updated_at
         FROM tagihan_ipl
         WHERE rumah_id = ?
         ORDER BY tahun DESC, bulan DESC`
      )
      .all(rumahId) as Array<{
      id: number;
      rumah_id: number;
      bulan: number;
      tahun: number;
      nominal: number;
      jatuh_tempo: string;
      status: string;
      catatan_admin: string | null;
    }>;

    const now = new Date();
    const currentMonth = now.getMonth() + 1;
    const currentYear = now.getFullYear();
    const todayStr = now.toISOString().slice(0, 10);
    const todayMs = new Date(`${todayStr}T00:00:00Z`).getTime();

    const tagihanBulanIni =
      tagihanList.find((t) => t.bulan === currentMonth && t.tahun === currentYear) ?? null;

    const totalBelumDibayar = tagihanList
      .filter((t) => t.status === 'BELUM_BAYAR' || t.status === 'DITOLAK')
      .reduce((acc, item) => acc + item.nominal, 0);

    const peringatanJatuhTempo = tagihanList
      .filter((t) => t.status === 'BELUM_BAYAR' || t.status === 'DITOLAK')
      .map((t) => {
        const dueMs = new Date(`${t.jatuh_tempo}T00:00:00Z`).getTime();
        const diffDays = Number.isFinite(dueMs)
          ? Math.round((todayMs - dueMs) / (1000 * 60 * 60 * 24))
          : 0;
        if (diffDays > 0) {
          return {
            tagihan_id: t.id,
            bulan: t.bulan,
            tahun: t.tahun,
            nominal: t.nominal,
            jatuh_tempo: t.jatuh_tempo,
            status: t.status,
            tipe: 'TERLAMBAT' as const,
            selisihHari: diffDays,
          };
        }
        if (diffDays >= -3) {
          return {
            tagihan_id: t.id,
            bulan: t.bulan,
            tahun: t.tahun,
            nominal: t.nominal,
            jatuh_tempo: t.jatuh_tempo,
            status: t.status,
            tipe: 'MENDEKATI' as const,
            selisihHari: Math.abs(diffDays),
          };
        }
        return null;
      })
      .filter((item): item is NonNullable<typeof item> => item !== null);

    const notifikasi = db
      .prepare(
        `SELECT id, pembayaran_id, tipe, judul, pesan, dibaca, created_at
         FROM notifikasi_warga
         WHERE rumah_id = ?
         ORDER BY dibaca ASC, created_at DESC, id DESC
         LIMIT 20`
      )
      .all(rumahId) as Array<{
      id: number;
      pembayaran_id: number | null;
      tipe: string;
      judul: string;
      pesan: string;
      dibaca: number;
      created_at: string;
    }>;

    const jumlahNotifikasiBelumDibaca = notifikasi.filter((n) => n.dibaca === 0).length;

    const riwayatPembayaran = db
      .prepare(
        `SELECT p.id, p.tagihan_id, p.bulan, p.tahun, p.jumlah_bayar,
                p.tanggal_transfer, p.metode_pembayaran, p.catatan_warga,
                p.status, p.created_at,
                b.id AS bukti_id, b.nama_file_asli, b.mime_type, b.ukuran_bytes,
                rv.keputusan AS verifikasi_keputusan, rv.alasan AS verifikasi_alasan,
                rv.admin_username AS verifikasi_admin, rv.created_at AS verifikasi_tanggal
         FROM pembayaran p
         LEFT JOIN bukti_pembayaran b ON b.pembayaran_id = p.id
         LEFT JOIN riwayat_verifikasi rv ON rv.id = (
           SELECT id FROM riwayat_verifikasi WHERE pembayaran_id = p.id ORDER BY id DESC LIMIT 1
         )
         WHERE p.rumah_id = ?
         ORDER BY p.created_at DESC, p.id DESC`
      )
      .all(rumahId);

    const autodebet = getAutodebetForRumah(rumahId);

    res.json({
      profil: {
        ...profil,
        nominal_bulanan: nominalBulanan,
      },
      settings,
      currentPeriod: { bulan: currentMonth, tahun: currentYear },
      tagihanBulanIni,
      totalBelumDibayar,
      tagihanList,
      riwayatPembayaran,
      peringatanJatuhTempo,
      notifikasi,
      jumlahNotifikasiBelumDibaca,
      autodebet,
    });
  } catch (err) {
    console.error('Error warga dashboard:', err);
    res.status(500).json({ error: 'Gagal memuat dashboard warga.' });
  }
});

app.get('/api/warga/autodebet', requireWarga, (req: AuthenticatedRequest, res: Response) => {
  try {
    const data = getAutodebetForRumah(req.auth!.rumahId!);
    res.json(data);
  } catch (err) {
    console.error('Error get warga autodebet:', err);
    res.status(500).json({ error: 'Gagal memuat pengaturan autodebet.' });
  }
});

app.put('/api/warga/autodebet', requireWarga, (req: AuthenticatedRequest, res: Response) => {
  try {
    const rumahId = req.auth!.rumahId!;
    const wargaId = req.auth!.id;

    const aktif = Boolean(req.body?.aktif);
    const namaBank =
      typeof req.body?.namaBank === 'string' ? req.body.namaBank.trim() : '';
    const rawRekening =
      typeof req.body?.nomorRekening === 'string'
        ? req.body.nomorRekening.replace(/[\s-]+/g, '')
        : '';
    const namaPemilikRekening =
      typeof req.body?.namaPemilikRekening === 'string'
        ? req.body.namaPemilikRekening.trim()
        : '';
    const tanggalDebet = Number(req.body?.tanggalDebet);
    const rawBatas = req.body?.batasMaksimalNominal;
    const persetujuanMandat = Boolean(req.body?.persetujuanMandat);

    if (!namaBank || namaBank.length < 2 || namaBank.length > 60) {
      res.status(400).json({ error: 'Nama bank sumber wajib diisi (2-60 karakter).' });
      return;
    }
    if (!/^[0-9]{6,22}$/.test(rawRekening)) {
      res.status(400).json({
        error: 'Nomor rekening sumber harus berupa angka valid (6-22 digit).',
      });
      return;
    }
    if (
      !namaPemilikRekening ||
      namaPemilikRekening.length < 2 ||
      namaPemilikRekening.length > 100
    ) {
      res.status(400).json({
        error: 'Nama pemilik rekening wajib diisi (2-100 karakter).',
      });
      return;
    }
    if (!Number.isInteger(tanggalDebet) || tanggalDebet < 1 || tanggalDebet > 28) {
      res.status(400).json({
        error: 'Tanggal pendebetan bulanan harus antara tanggal 1 hingga 28.',
      });
      return;
    }

    let batasMaksimalNominal: number | null = null;
    if (rawBatas !== null && rawBatas !== undefined && String(rawBatas).trim() !== '') {
      const parsedBatas = Number(rawBatas);
      if (!Number.isFinite(parsedBatas) || parsedBatas < 10000) {
        res.status(400).json({
          error: 'Batas maksimal nominal minimal Rp 10.000 atau kosongkan jika tanpa batas.',
        });
        return;
      }
      batasMaksimalNominal = Math.round(parsedBatas);
    }

    if (aktif && !persetujuanMandat) {
      res.status(400).json({
        error:
          'Harap centang persetujuan mandat autodebet sebelum mengaktifkan pembayaran otomatis.',
      });
      return;
    }

    const existing = db
      .prepare('SELECT id FROM pengaturan_autodebet WHERE rumah_id = ?')
      .get(rumahId) as { id: number } | undefined;

    if (existing) {
      db.prepare(
        `UPDATE pengaturan_autodebet
         SET warga_id = ?,
             aktif = ?,
             nama_bank = ?,
             nomor_rekening = ?,
             nama_pemilik_rekening = ?,
             tanggal_debet = ?,
             batas_maksimal_nominal = ?,
             persetujuan_mandat = ?,
             updated_at = datetime('now')
         WHERE rumah_id = ?`
      ).run(
        wargaId,
        aktif ? 1 : 0,
        namaBank,
        rawRekening,
        namaPemilikRekening,
        tanggalDebet,
        batasMaksimalNominal,
        persetujuanMandat ? 1 : 0,
        rumahId
      );
    } else {
      db.prepare(
        `INSERT INTO pengaturan_autodebet (
           rumah_id, warga_id, aktif, nama_bank, nomor_rekening,
           nama_pemilik_rekening, tanggal_debet, batas_maksimal_nominal, persetujuan_mandat
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        rumahId,
        wargaId,
        aktif ? 1 : 0,
        namaBank,
        rawRekening,
        namaPemilikRekening,
        tanggalDebet,
        batasMaksimalNominal,
        persetujuanMandat ? 1 : 0
      );
    }

    const updated = getAutodebetForRumah(rumahId);
    res.json({
      message: aktif
        ? `Pengaturan autodebet bulanan via ${namaBank} (${maskAccountNumber(rawRekening)}) diaktifkan untuk setiap tanggal ${tanggalDebet}.`
        : 'Pengaturan autodebet berhasil disimpan (status nonaktif).',
      ...updated,
    });
  } catch (err) {
    console.error('Error save warga autodebet:', err);
    res.status(500).json({ error: 'Gagal menyimpan pengaturan autodebet.' });
  }
});

app.post('/api/warga/autodebet/jalankan', requireWarga, (req: AuthenticatedRequest, res: Response) => {
  try {
    const rumahId = req.auth!.rumahId!;
    const wargaId = req.auth!.id;
    const result = executeAutodebetForRumah(rumahId, wargaId, 'MANUAL');

    if (result.status === 'GAGAL') {
      res.status(400).json({ error: result.message, ...getAutodebetForRumah(rumahId) });
      return;
    }

    res.json({
      status: result.status,
      message: result.message,
      ...getAutodebetForRumah(rumahId),
    });
  } catch (err) {
    console.error('Error run warga autodebet:', err);
    res.status(500).json({ error: 'Gagal memproses autodebet bulan ini.' });
  }
});

app.post('/api/warga/notifikasi/:id/baca', requireWarga, (req: AuthenticatedRequest, res: Response) => {
  try {
    const notifId = Number(req.params.id);
    if (!Number.isInteger(notifId) || notifId <= 0) {
      res.status(400).json({ error: 'ID notifikasi tidak valid.' });
      return;
    }
    db.prepare('UPDATE notifikasi_warga SET dibaca = 1 WHERE id = ? AND rumah_id = ?').run(
      notifId,
      req.auth!.rumahId!
    );
    res.json({ message: 'Notifikasi ditandai sudah dibaca.' });
  } catch (err) {
    console.error('Error mark notif read:', err);
    res.status(500).json({ error: 'Gagal memperbarui status notifikasi.' });
  }
});

app.post('/api/warga/notifikasi/baca-semua', requireWarga, (req: AuthenticatedRequest, res: Response) => {
  try {
    db.prepare('UPDATE notifikasi_warga SET dibaca = 1 WHERE rumah_id = ? AND dibaca = 0').run(
      req.auth!.rumahId!
    );
    res.json({ message: 'Semua notifikasi ditandai sudah dibaca.' });
  } catch (err) {
    console.error('Error mark all notif read:', err);
    res.status(500).json({ error: 'Gagal memperbarui notifikasi.' });
  }
});

app.post(
  '/api/warga/pembayaran',
  requireWarga,
  (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    uploadBukti.single('bukti')(req, res, (err: unknown) => {
      if (err) {
        const msg =
          err instanceof Error ? err.message : 'Gagal mengunggah file bukti pembayaran.';
        res.status(400).json({ error: msg });
        return;
      }
      next();
    });
  },
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const rumahId = req.auth!.rumahId!;
      const wargaId = req.auth!.id;

      const file = req.file;
      if (!file) {
        res.status(400).json({
          error: 'File bukti transfer wajib diunggah (JPG, JPEG, PNG, atau PDF).',
        });
        return;
      }

      if (!validateMagicBytes(file.buffer, file.mimetype)) {
        res.status(400).json({
          error: 'Isi file tidak valid atau tidak sesuai format JPG/PNG/PDF.',
        });
        return;
      }

      const bulan = Number(req.body?.bulan);
      const tahun = Number(req.body?.tahun);
      const jumlahBayar = Number(req.body?.jumlahBayar);
      const tanggalTransfer =
        typeof req.body?.tanggalTransfer === 'string' ? req.body.tanggalTransfer.trim() : '';
      const metodePembayaran =
        typeof req.body?.metodePembayaran === 'string'
          ? req.body.metodePembayaran.trim()
          : '';
      const catatanWarga =
        typeof req.body?.catatanWarga === 'string' ? req.body.catatanWarga.trim() : '';

      if (!Number.isInteger(bulan) || bulan < 1 || bulan > 12) {
        res.status(400).json({ error: 'Periode bulan tidak valid (1-12).' });
        return;
      }
      if (!Number.isInteger(tahun) || tahun < 2000 || tahun > 2100) {
        res.status(400).json({ error: 'Periode tahun tidak valid.' });
        return;
      }
      if (!Number.isFinite(jumlahBayar) || jumlahBayar <= 0) {
        res.status(400).json({ error: 'Jumlah pembayaran harus lebih dari Rp 0.' });
        return;
      }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(tanggalTransfer)) {
        res.status(400).json({ error: 'Tanggal transfer harus valid (YYYY-MM-DD).' });
        return;
      }
      if (!['Transfer Bank', 'QRIS', 'Tunai'].includes(metodePembayaran)) {
        res.status(400).json({ error: 'Metode pembayaran tidak valid.' });
        return;
      }

      const rumah = db
        .prepare('SELECT id, nominal_ipl_khusus FROM rumah WHERE id = ?')
        .get(rumahId) as { id: number; nominal_ipl_khusus: number | null } | undefined;
      if (!rumah) {
        res.status(404).json({ error: 'Data rumah tidak ditemukan.' });
        return;
      }

      const settings = getSettingsRow();
      const defaultNominal =
        rumah.nominal_ipl_khusus ?? (settings.nominal_ipl_default as number);

      // Check existing tagihan for this period
      let tagihan = db
        .prepare('SELECT id, status FROM tagihan_ipl WHERE rumah_id = ? AND bulan = ? AND tahun = ?')
        .get(rumahId, bulan, tahun) as { id: number; status: string } | undefined;

      if (tagihan?.status === 'LUNAS') {
        res.status(400).json({
          error: `Tagihan IPL periode ${bulan}/${tahun} sudah berstatus LUNAS.`,
        });
        return;
      }
      if (tagihan?.status === 'MENUNGGU_VERIFIKASI') {
        res.status(400).json({
          error: `Pembayaran untuk periode ${bulan}/${tahun} sedang menunggu verifikasi admin.`,
        });
        return;
      }

      const ext = path.extname(file.originalname).toLowerCase();
      const storedFilename = `bukti_${rumahId}_${tahun}_${bulan}_${crypto.randomUUID()}${ext}`;
      const safeTarget = safeResolveInDir(BUKTI_DIR, storedFilename);
      if (!safeTarget) {
        res.status(500).json({ error: 'Gagal menyimpan file bukti secara aman.' });
        return;
      }

      fs.writeFileSync(safeTarget, file.buffer);

      try {
        db.exec('BEGIN');
        let tagihanId: number;
        if (!tagihan) {
          const jatuhTempo = `${tahun}-${String(bulan).padStart(2, '0')}-10`;
          const insTagihan = db
            .prepare(
              `INSERT INTO tagihan_ipl (rumah_id, bulan, tahun, nominal, jatuh_tempo, status)
               VALUES (?, ?, ?, ?, ?, 'MENUNGGU_VERIFIKASI')`
            )
            .run(rumahId, bulan, tahun, defaultNominal, jatuhTempo);
          tagihanId = Number(insTagihan.lastInsertRowid);
        } else {
          tagihanId = tagihan.id;
          db.prepare(
            `UPDATE tagihan_ipl
             SET status = 'MENUNGGU_VERIFIKASI', catatan_admin = NULL, updated_at = datetime('now')
             WHERE id = ?`
          ).run(tagihanId);
        }

        const insPembayaran = db
          .prepare(
            `INSERT INTO pembayaran (
               tagihan_id, rumah_id, warga_id, bulan, tahun, jumlah_bayar,
               tanggal_transfer, metode_pembayaran, catatan_warga, status
             ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'MENUNGGU_VERIFIKASI')`
          )
          .run(
            tagihanId,
            rumahId,
            wargaId,
            bulan,
            tahun,
            Math.round(jumlahBayar),
            tanggalTransfer,
            metodePembayaran,
            catatanWarga || null
          );

        const pembayaranId = Number(insPembayaran.lastInsertRowid);

        db.prepare(
          `INSERT INTO bukti_pembayaran (
             pembayaran_id, nama_file_asli, nama_file_tersimpan, mime_type, ukuran_bytes
           ) VALUES (?, ?, ?, ?, ?)`
        ).run(pembayaranId, file.originalname, storedFilename, file.mimetype, file.size);

        db.exec('COMMIT');

        res.status(201).json({
          message: 'Bukti pembayaran berhasil diunggah dan menunggu verifikasi admin.',
          pembayaranId,
        });
      } catch (dbErr) {
        db.exec('ROLLBACK');
        if (fs.existsSync(safeTarget)) fs.unlinkSync(safeTarget);
        throw dbErr;
      }
    } catch (err) {
      console.error('Error upload pembayaran:', err);
      res.status(500).json({ error: 'Gagal menyimpan pembayaran IPL.' });
    }
  }
);

// ==========================================
// ADMIN ROUTES
// ==========================================

app.get('/api/admin/overview', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
  try {
    const now = new Date();
    const bulan = now.getMonth() + 1;
    const tahun = now.getFullYear();
    const rawScope = typeof req.query.partisipasiPeriode === 'string' ? req.query.partisipasiPeriode : 'bulan_ini';
    const scope: 'bulan_ini' | 'tahun_ini' | 'semua' =
      rawScope === 'tahun_ini' || rawScope === 'semua' ? rawScope : 'bulan_ini';

    const totalRumah = (
      db.prepare('SELECT COUNT(*) AS cnt FROM rumah').get() as { cnt: number }
    ).cnt;
    const totalWarga = (
      db.prepare('SELECT COUNT(*) AS cnt FROM warga WHERE status_aktif = 1').get() as {
        cnt: number;
      }
    ).cnt;
    const menungguVerifikasi = (
      db
        .prepare("SELECT COUNT(*) AS cnt FROM pembayaran WHERE status = 'MENUNGGU_VERIFIKASI'")
        .get() as { cnt: number }
    ).cnt;
    const permintaanReset = (
      db
        .prepare("SELECT COUNT(*) AS cnt FROM permintaan_reset_password WHERE status = 'MENUNGGU'")
        .get() as { cnt: number }
    ).cnt;

    const pemasukanBulanIni = (
      db
        .prepare(
          `SELECT COALESCE(SUM(jumlah_bayar), 0) AS total
           FROM pembayaran WHERE status = 'LUNAS' AND bulan = ? AND tahun = ?`
        )
        .get(bulan, tahun) as { total: number }
    ).total;

    const totalPemasukanKeseluruhan = (
      db
        .prepare(
          `SELECT COALESCE(SUM(jumlah_bayar), 0) AS total
           FROM pembayaran WHERE status = 'LUNAS'`
        )
        .get() as { total: number }
    ).total;

    const nominalMenungguVerifikasi = (
      db
        .prepare(
          `SELECT COALESCE(SUM(jumlah_bayar), 0) AS total
           FROM pembayaran WHERE status = 'MENUNGGU_VERIFIKASI'`
        )
        .get() as { total: number }
    ).total;

    const tunggakanAktif = (
      db
        .prepare(
          `SELECT COALESCE(SUM(nominal), 0) AS total
           FROM tagihan_ipl WHERE status IN ('BELUM_BAYAR', 'DITOLAK')`
        )
        .get() as { total: number }
    ).total;

    const siklusRows = db
      .prepare(
        `SELECT status, COUNT(*) AS cnt, COALESCE(SUM(nominal), 0) AS total_nominal
         FROM tagihan_ipl
         WHERE bulan = ? AND tahun = ?
         GROUP BY status`
      )
      .all(bulan, tahun) as Array<{
      status: string;
      cnt: number;
      total_nominal: number;
    }>;

    let tagihanDiterbitkan = 0;
    let jumlahLunas = 0;
    let jumlahMenunggu = 0;
    let jumlahBelumBayar = 0;
    let totalNominalTagihan = 0;
    let totalNominalTerkumpul = 0;

    for (const row of siklusRows) {
      tagihanDiterbitkan += row.cnt;
      totalNominalTagihan += row.total_nominal;
      if (row.status === 'LUNAS') {
        jumlahLunas += row.cnt;
        totalNominalTerkumpul += row.total_nominal;
      } else if (row.status === 'MENUNGGU_VERIFIKASI') {
        jumlahMenunggu += row.cnt;
      } else {
        jumlahBelumBayar += row.cnt;
      }
    }

    const persentaseLunas =
      tagihanDiterbitkan > 0
        ? Math.round((jumlahLunas / tagihanDiterbitkan) * 100)
        : 0;

    let statusSiklus: 'BELUM_DITERBITKAN' | 'BERJALAN' | 'TUNTAS' = 'BERJALAN';
    if (tagihanDiterbitkan === 0) {
      statusSiklus = 'BELUM_DITERBITKAN';
    } else if (jumlahLunas === tagihanDiterbitkan && tagihanDiterbitkan >= totalRumah) {
      statusSiklus = 'TUNTAS';
    }

    const antreanVerifikasi = db
      .prepare(
        `SELECT p.id, p.bulan, p.tahun, p.jumlah_bayar, p.tanggal_transfer,
                p.metode_pembayaran, p.status, p.created_at,
                r.blok, r.nomor_rumah, w.nama_pemilik, w.nomor_telepon,
                b.id AS bukti_id, b.nama_file_asli, b.mime_type
         FROM pembayaran p
         JOIN rumah r ON r.id = p.rumah_id
         JOIN warga w ON w.id = p.warga_id
         LEFT JOIN bukti_pembayaran b ON b.pembayaran_id = p.id
         WHERE p.status = 'MENUNGGU_VERIFIKASI'
         ORDER BY p.created_at ASC`
      )
      .all();

    const riwayatTerbaru = db
      .prepare(
        `SELECT rv.id, rv.keputusan, rv.alasan, rv.admin_username, rv.created_at,
                p.bulan, p.tahun, p.jumlah_bayar, r.blok, r.nomor_rumah, w.nama_pemilik
         FROM riwayat_verifikasi rv
         JOIN pembayaran p ON p.id = rv.pembayaran_id
         JOIN rumah r ON r.id = p.rumah_id
         JOIN warga w ON w.id = p.warga_id
         ORDER BY rv.created_at DESC, rv.id DESC
         LIMIT 8`
      )
      .all();

    const houseBlockRows = db
      .prepare('SELECT blok, COUNT(*) AS total_rumah FROM rumah GROUP BY blok ORDER BY blok ASC')
      .all() as Array<{ blok: string; total_rumah: number }>;

    let billFilterSql = '';
    const billFilterParams: Array<number> = [];
    if (scope === 'bulan_ini') {
      billFilterSql = 'WHERE t.bulan = ? AND t.tahun = ?';
      billFilterParams.push(bulan, tahun);
    } else if (scope === 'tahun_ini') {
      billFilterSql = 'WHERE t.tahun = ?';
      billFilterParams.push(tahun);
    }

    const blokBillRows = db
      .prepare(
        `SELECT r.blok,
                COUNT(t.id) AS total_tagihan,
                SUM(CASE WHEN t.status = 'LUNAS' THEN 1 ELSE 0 END) AS jumlah_lunas,
                SUM(CASE WHEN t.status = 'MENUNGGU_VERIFIKASI' THEN 1 ELSE 0 END) AS jumlah_menunggu,
                SUM(CASE WHEN t.status IN ('BELUM_BAYAR', 'DITOLAK') THEN 1 ELSE 0 END) AS jumlah_belum_bayar,
                COALESCE(SUM(t.nominal), 0) AS nominal_tagihan,
                COALESCE(SUM(CASE WHEN t.status = 'LUNAS' THEN t.nominal ELSE 0 END), 0) AS nominal_terkumpul
         FROM tagihan_ipl t
         JOIN rumah r ON r.id = t.rumah_id
         ${billFilterSql}
         GROUP BY r.blok
         ORDER BY r.blok ASC`
      )
      .all(...billFilterParams) as Array<{
      blok: string;
      total_tagihan: number;
      jumlah_lunas: number;
      jumlah_menunggu: number;
      jumlah_belum_bayar: number;
      nominal_tagihan: number;
      nominal_terkumpul: number;
    }>;

    const billByBlok = new Map(blokBillRows.map((row) => [row.blok, row]));
    const totalLunasSemuaBlok = blokBillRows.reduce((s, r) => s + Number(r.jumlah_lunas || 0), 0);
    const totalTagihanSemuaBlok = blokBillRows.reduce((s, r) => s + Number(r.total_tagihan || 0), 0);

    const partisipasiItems = houseBlockRows.map((hb) => {
      const stats = billByBlok.get(hb.blok);
      const totalTagihan = stats ? Number(stats.total_tagihan || 0) : 0;
      const jumlahLunas = stats ? Number(stats.jumlah_lunas || 0) : 0;
      const jumlahMenunggu = stats ? Number(stats.jumlah_menunggu || 0) : 0;
      const jumlahBelumBayar = stats ? Number(stats.jumlah_belum_bayar || 0) : 0;
      const nominalTagihan = stats ? Number(stats.nominal_tagihan || 0) : 0;
      const nominalTerkumpul = stats ? Number(stats.nominal_terkumpul || 0) : 0;

      const persentasePartisipasi =
        totalTagihan > 0 ? Math.round((jumlahLunas / totalTagihan) * 1000) / 10 : 0;
      const persentaseKontribusi =
        totalLunasSemuaBlok > 0
          ? Math.round((jumlahLunas / totalLunasSemuaBlok) * 1000) / 10
          : 0;

      return {
        blok: hb.blok,
        totalRumah: Number(hb.total_rumah || 0),
        totalTagihan,
        jumlahLunas,
        jumlahMenunggu,
        jumlahBelumBayar,
        nominalTagihan,
        nominalTerkumpul,
        persentasePartisipasi,
        persentaseKontribusi,
      };
    });

    const persentaseRataRata =
      totalTagihanSemuaBlok > 0
        ? Math.round((totalLunasSemuaBlok / totalTagihanSemuaBlok) * 1000) / 10
        : 0;

    res.json({
      periode: { bulan, tahun },
      metrics: {
        totalRumah,
        totalWarga,
        menungguVerifikasi,
        nominalMenungguVerifikasi,
        permintaanReset,
        pemasukanBulanIni,
        totalPemasukanKeseluruhan,
        tunggakanAktif,
      },
      siklusTagihanAktif: {
        bulan,
        tahun,
        totalRumah,
        tagihanDiterbitkan,
        jumlahLunas,
        jumlahMenunggu,
        jumlahBelumBayar,
        totalNominalTagihan,
        totalNominalTerkumpul,
        persentaseLunas,
        statusSiklus,
      },
      partisipasiBlok: {
        scope,
        bulan,
        tahun,
        totalLunasSemuaBlok,
        totalTagihanSemuaBlok,
        persentaseRataRata,
        items: partisipasiItems,
      },
      antreanVerifikasi,
      riwayatTerbaru,
    });
  } catch (err) {
    console.error('Error admin overview:', err);
    res.status(500).json({ error: 'Gagal memuat ringkasan dashboard admin.' });
  }
});

// Admin: Warga & Rumah Management
app.get('/api/admin/warga', requireAdmin, (_req: AuthenticatedRequest, res: Response) => {
  try {
    const rows = db
      .prepare(
        `SELECT w.id, w.rumah_id, w.username, w.nama_pemilik, w.nomor_telepon, w.email,
                w.status_aktif, w.created_at,
                r.blok, r.nomor_rumah, r.tipe_rumah, r.nominal_ipl_khusus, r.status_huni,
                (SELECT COUNT(*) FROM tagihan_ipl t WHERE t.rumah_id = r.id AND t.status IN ('BELUM_BAYAR', 'DITOLAK')) AS jumlah_tunggakan,
                (SELECT COALESCE(SUM(t.nominal), 0) FROM tagihan_ipl t WHERE t.rumah_id = r.id AND t.status IN ('BELUM_BAYAR', 'DITOLAK')) AS total_tunggakan
         FROM warga w
         JOIN rumah r ON r.id = w.rumah_id
         ORDER BY r.blok ASC, r.nomor_rumah ASC`
      )
      .all();
    res.json({ items: rows });
  } catch (err) {
    console.error('Error listing warga:', err);
    res.status(500).json({ error: 'Gagal memuat data warga.' });
  }
});

app.post('/api/admin/warga', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
  try {
    const {
      namaPemilik,
      nomorTelepon,
      email,
      blok,
      nomorRumah,
      tipeRumah,
      statusHuni,
      nominalIplKhusus,
      username,
      password,
      buatTagihanBulanIni,
    } = req.body ?? {};

    const cleanNama = typeof namaPemilik === 'string' ? namaPemilik.trim() : '';
    const cleanTelp = typeof nomorTelepon === 'string' ? nomorTelepon.trim() : '';
    const cleanEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
    const cleanBlok = typeof blok === 'string' ? blok.trim().toUpperCase() : '';
    const cleanNo = typeof nomorRumah === 'string' ? nomorRumah.trim() : '';
    const cleanTipe = typeof tipeRumah === 'string' && tipeRumah.trim() ? tipeRumah.trim() : 'Standar';
    const cleanStatusHuni =
      typeof statusHuni === 'string' && statusHuni.trim() ? statusHuni.trim() : 'Dihuni';
    const cleanUser = typeof username === 'string' ? username.trim() : '';
    const cleanPass = typeof password === 'string' ? password : '';
    const customNominal =
      nominalIplKhusus !== null && nominalIplKhusus !== undefined && nominalIplKhusus !== ''
        ? Number(nominalIplKhusus)
        : null;

    if (!cleanNama || !cleanTelp || !cleanBlok || !cleanNo || !cleanUser || !cleanPass) {
      res.status(400).json({
        error: 'Nama pemilik, nomor telepon, blok, nomor rumah, username, dan password wajib diisi.',
      });
      return;
    }
    if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      res.status(400).json({ error: 'Format alamat email warga tidak valid.' });
      return;
    }
    if (cleanUser.length < 3 || !/^[a-zA-Z0-9_.-]+$/.test(cleanUser)) {
      res.status(400).json({
        error: 'Username warga minimal 3 karakter (huruf, angka, titik, garis bawah, strip).',
      });
      return;
    }
    if (cleanPass.length < 6) {
      res.status(400).json({ error: 'Password warga minimal 6 karakter.' });
      return;
    }
    if (customNominal !== null && (!Number.isFinite(customNominal) || customNominal < 0)) {
      res.status(400).json({ error: 'Nominal IPL khusus tidak valid.' });
      return;
    }

    const existingUser = db
      .prepare('SELECT id FROM warga WHERE username = ?')
      .get(cleanUser);
    if (existingUser) {
      res.status(409).json({ error: `Username "${cleanUser}" sudah digunakan warga lain.` });
      return;
    }

    const existingRumah = db
      .prepare('SELECT id FROM rumah WHERE blok = ? AND nomor_rumah = ?')
      .get(cleanBlok, cleanNo);
    if (existingRumah) {
      res.status(409).json({
        error: `Rumah Blok ${cleanBlok} No. ${cleanNo} sudah terdaftar.`,
      });
      return;
    }

    const settings = getSettingsRow();
    const defaultNominal = settings.nominal_ipl_default as number;

    db.exec('BEGIN');
    try {
      const insRumah = db
        .prepare(
          `INSERT INTO rumah (blok, nomor_rumah, tipe_rumah, nominal_ipl_khusus, status_huni)
           VALUES (?, ?, ?, ?, ?)`
        )
        .run(
          cleanBlok,
          cleanNo,
          cleanTipe,
          customNominal !== null ? Math.round(customNominal) : null,
          cleanStatusHuni
        );
      const rumahId = Number(insRumah.lastInsertRowid);

      const insWarga = db
        .prepare(
          `INSERT INTO warga (rumah_id, username, password_hash, nama_pemilik, nomor_telepon, email)
           VALUES (?, ?, ?, ?, ?, ?)`
        )
        .run(
          rumahId,
          cleanUser,
          hashPassword(cleanPass),
          cleanNama,
          cleanTelp,
          cleanEmail || null
        );

      if (buatTagihanBulanIni !== false) {
        const now = new Date();
        const bulan = now.getMonth() + 1;
        const tahun = now.getFullYear();
        const nominal = customNominal !== null ? Math.round(customNominal) : defaultNominal;
        const jatuhTempo = `${tahun}-${String(bulan).padStart(2, '0')}-10`;
        db.prepare(
          `INSERT INTO tagihan_ipl (rumah_id, bulan, tahun, nominal, jatuh_tempo, status)
           VALUES (?, ?, ?, ?, ?, 'BELUM_BAYAR')`
        ).run(rumahId, bulan, tahun, nominal, jatuhTempo);
      }

      db.exec('COMMIT');
      res.status(201).json({
        message: 'Data rumah dan akun warga berhasil ditambahkan.',
        id: Number(insWarga.lastInsertRowid),
        rumahId,
      });
    } catch (innerErr) {
      db.exec('ROLLBACK');
      throw innerErr;
    }
  } catch (err) {
    console.error('Error create warga:', err);
    res.status(500).json({ error: 'Gagal menambahkan data warga.' });
  }
});

app.put('/api/admin/warga/:id', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
  try {
    const wargaId = Number(req.params.id);
    if (!Number.isInteger(wargaId) || wargaId <= 0) {
      res.status(400).json({ error: 'ID warga tidak valid.' });
      return;
    }

    const current = db
      .prepare('SELECT id, rumah_id, username FROM warga WHERE id = ?')
      .get(wargaId) as { id: number; rumah_id: number; username: string } | undefined;
    if (!current) {
      res.status(404).json({ error: 'Data warga tidak ditemukan.' });
      return;
    }

    const {
      namaPemilik,
      nomorTelepon,
      email,
      blok,
      nomorRumah,
      tipeRumah,
      statusHuni,
      nominalIplKhusus,
      username,
      newPassword,
      statusAktif,
    } = req.body ?? {};

    const cleanNama = typeof namaPemilik === 'string' ? namaPemilik.trim() : '';
    const cleanTelp = typeof nomorTelepon === 'string' ? nomorTelepon.trim() : '';
    const cleanEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
    const cleanBlok = typeof blok === 'string' ? blok.trim().toUpperCase() : '';
    const cleanNo = typeof nomorRumah === 'string' ? nomorRumah.trim() : '';
    const cleanTipe = typeof tipeRumah === 'string' && tipeRumah.trim() ? tipeRumah.trim() : 'Standar';
    const cleanStatusHuni =
      typeof statusHuni === 'string' && statusHuni.trim() ? statusHuni.trim() : 'Dihuni';
    const cleanUser = typeof username === 'string' ? username.trim() : '';
    const customNominal =
      nominalIplKhusus !== null && nominalIplKhusus !== undefined && nominalIplKhusus !== ''
        ? Number(nominalIplKhusus)
        : null;

    if (!cleanNama || !cleanTelp || !cleanBlok || !cleanNo || !cleanUser) {
      res.status(400).json({ error: 'Data warga dan rumah wajib diisi lengkap.' });
      return;
    }
    if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      res.status(400).json({ error: 'Format alamat email warga tidak valid.' });
      return;
    }
    if (cleanUser.length < 3 || !/^[a-zA-Z0-9_.-]+$/.test(cleanUser)) {
      res.status(400).json({ error: 'Username warga tidak valid.' });
      return;
    }

    const dupUser = db
      .prepare('SELECT id FROM warga WHERE username = ? AND id != ?')
      .get(cleanUser, wargaId);
    if (dupUser) {
      res.status(409).json({ error: `Username "${cleanUser}" sudah digunakan warga lain.` });
      return;
    }

    const dupRumah = db
      .prepare('SELECT id FROM rumah WHERE blok = ? AND nomor_rumah = ? AND id != ?')
      .get(cleanBlok, cleanNo, current.rumah_id);
    if (dupRumah) {
      res.status(409).json({ error: `Rumah Blok ${cleanBlok} No. ${cleanNo} sudah terdaftar.` });
      return;
    }

    if (typeof newPassword === 'string' && newPassword.length > 0 && newPassword.length < 6) {
      res.status(400).json({ error: 'Password baru minimal 6 karakter.' });
      return;
    }

    db.exec('BEGIN');
    try {
      db.prepare(
        `UPDATE rumah
         SET blok = ?, nomor_rumah = ?, tipe_rumah = ?, nominal_ipl_khusus = ?, status_huni = ?
         WHERE id = ?`
      ).run(
        cleanBlok,
        cleanNo,
        cleanTipe,
        customNominal !== null ? Math.round(customNominal) : null,
        cleanStatusHuni,
        current.rumah_id
      );

      if (typeof newPassword === 'string' && newPassword.length >= 6) {
        db.prepare(
          `UPDATE warga
           SET username = ?, password_hash = ?, nama_pemilik = ?, nomor_telepon = ?, email = ?,
               status_aktif = ?, updated_at = datetime('now')
           WHERE id = ?`
        ).run(
          cleanUser,
          hashPassword(newPassword),
          cleanNama,
          cleanTelp,
          cleanEmail || null,
          statusAktif === false || statusAktif === 0 ? 0 : 1,
          wargaId
        );
      } else {
        db.prepare(
          `UPDATE warga
           SET username = ?, nama_pemilik = ?, nomor_telepon = ?, email = ?,
               status_aktif = ?, updated_at = datetime('now')
           WHERE id = ?`
        ).run(
          cleanUser,
          cleanNama,
          cleanTelp,
          cleanEmail || null,
          statusAktif === false || statusAktif === 0 ? 0 : 1,
          wargaId
        );
      }

      db.exec('COMMIT');
      res.json({ message: 'Data warga dan rumah berhasil diperbarui.' });
    } catch (innerErr) {
      db.exec('ROLLBACK');
      throw innerErr;
    }
  } catch (err) {
    console.error('Error update warga:', err);
    res.status(500).json({ error: 'Gagal memperbarui data warga.' });
  }
});

app.delete('/api/admin/warga/:id', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
  try {
    const wargaId = Number(req.params.id);
    if (!Number.isInteger(wargaId) || wargaId <= 0) {
      res.status(400).json({ error: 'ID warga tidak valid.' });
      return;
    }

    const row = db
      .prepare('SELECT id, rumah_id FROM warga WHERE id = ?')
      .get(wargaId) as { id: number; rumah_id: number } | undefined;
    if (!row) {
      res.status(404).json({ error: 'Data warga tidak ditemukan.' });
      return;
    }

    const buktiFiles = db
      .prepare(
        `SELECT b.nama_file_tersimpan
         FROM bukti_pembayaran b
         JOIN pembayaran p ON p.id = b.pembayaran_id
         WHERE p.rumah_id = ?`
      )
      .all(row.rumah_id) as Array<{ nama_file_tersimpan: string }>;

    db.exec('BEGIN');
    try {
      db.prepare('DELETE FROM warga WHERE id = ?').run(wargaId);
      const remaining = db
        .prepare('SELECT COUNT(*) AS cnt FROM warga WHERE rumah_id = ?')
        .get(row.rumah_id) as { cnt: number };
      if ((remaining?.cnt ?? 0) === 0) {
        db.prepare('DELETE FROM rumah WHERE id = ?').run(row.rumah_id);
      }
      db.exec('COMMIT');
    } catch (innerErr) {
      db.exec('ROLLBACK');
      throw innerErr;
    }

    for (const f of buktiFiles) {
      const safePath = safeResolveInDir(BUKTI_DIR, f.nama_file_tersimpan);
      if (safePath && fs.existsSync(safePath)) {
        try {
          fs.unlinkSync(safePath);
        } catch {
          // ignore cleanup failure
        }
      }
    }

    res.json({ message: 'Data warga dan rumah terkait berhasil dihapus.' });
  } catch (err) {
    console.error('Error delete warga:', err);
    res.status(500).json({ error: 'Gagal menghapus data warga.' });
  }
});

app.get('/api/admin/warga/:rumahId/riwayat', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
  try {
    const rumahId = Number(req.params.rumahId);
    if (!Number.isInteger(rumahId) || rumahId <= 0) {
      res.status(400).json({ error: 'ID rumah tidak valid.' });
      return;
    }

    const rumah = db
      .prepare(
        `SELECT r.*, w.nama_pemilik, w.nomor_telepon, w.username
         FROM rumah r
         LEFT JOIN warga w ON w.rumah_id = r.id
         WHERE r.id = ?`
      )
      .get(rumahId);

    if (!rumah) {
      res.status(404).json({ error: 'Data rumah tidak ditemukan.' });
      return;
    }

    const tagihan = db
      .prepare(
        `SELECT * FROM tagihan_ipl WHERE rumah_id = ? ORDER BY tahun DESC, bulan DESC`
      )
      .all(rumahId);

    const pembayaran = db
      .prepare(
        `SELECT p.*, b.id AS bukti_id, b.nama_file_asli, b.mime_type,
                rv.keputusan, rv.alasan, rv.admin_username, rv.created_at AS verified_at
         FROM pembayaran p
         LEFT JOIN bukti_pembayaran b ON b.pembayaran_id = p.id
         LEFT JOIN riwayat_verifikasi rv ON rv.id = (
           SELECT id FROM riwayat_verifikasi WHERE pembayaran_id = p.id ORDER BY id DESC LIMIT 1
         )
         WHERE p.rumah_id = ?
         ORDER BY p.created_at DESC`
      )
      .all(rumahId);

    res.json({ rumah, tagihan, pembayaran });
  } catch (err) {
    console.error('Error rumah riwayat:', err);
    res.status(500).json({ error: 'Gagal memuat riwayat pembayaran rumah.' });
  }
});

// Admin: Tagihan IPL Management
app.get('/api/admin/tagihan', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
  try {
    const bulan = req.query.bulan ? Number(req.query.bulan) : null;
    const tahun = req.query.tahun ? Number(req.query.tahun) : null;
    const blok = typeof req.query.blok === 'string' ? req.query.blok.trim() : '';
    const status = typeof req.query.status === 'string' ? req.query.status.trim() : '';

    const conditions: string[] = [];
    const params: Array<string | number> = [];

    if (bulan && Number.isInteger(bulan)) {
      conditions.push('t.bulan = ?');
      params.push(bulan);
    }
    if (tahun && Number.isInteger(tahun)) {
      conditions.push('t.tahun = ?');
      params.push(tahun);
    }
    if (blok && blok !== 'SEMUA') {
      conditions.push('r.blok = ?');
      params.push(blok);
    }
    if (status && status !== 'SEMUA') {
      conditions.push('t.status = ?');
      params.push(status);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const items = db
      .prepare(
        `SELECT t.id, t.rumah_id, t.bulan, t.tahun, t.nominal, t.jatuh_tempo, t.status,
                t.catatan_admin, t.updated_at,
                r.blok, r.nomor_rumah,
                w.nama_pemilik, w.nomor_telepon
         FROM tagihan_ipl t
         JOIN rumah r ON r.id = t.rumah_id
         LEFT JOIN warga w ON w.rumah_id = r.id
         ${whereClause}
         ORDER BY t.tahun DESC, t.bulan DESC, r.blok ASC, r.nomor_rumah ASC`
      )
      .all(...params);

    const blocks = db
      .prepare('SELECT DISTINCT blok FROM rumah ORDER BY blok ASC')
      .all() as Array<{ blok: string }>;

    res.json({
      items,
      blocks: blocks.map((b) => b.blok),
    });
  } catch (err) {
    console.error('Error list tagihan:', err);
    res.status(500).json({ error: 'Gagal memuat daftar tagihan IPL.' });
  }
});

app.post('/api/admin/tagihan/generate', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
  try {
    const bulan = Number(req.body?.bulan);
    const tahun = Number(req.body?.tahun);
    const jatuhTempo =
      typeof req.body?.jatuhTempo === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.body.jatuhTempo)
        ? req.body.jatuhTempo
        : `${tahun}-${String(bulan).padStart(2, '0')}-10`;
    const nominalOverride =
      req.body?.nominal !== undefined && req.body?.nominal !== null && req.body?.nominal !== ''
        ? Number(req.body.nominal)
        : null;

    if (!Number.isInteger(bulan) || bulan < 1 || bulan > 12) {
      res.status(400).json({ error: 'Bulan tagihan tidak valid.' });
      return;
    }
    if (!Number.isInteger(tahun) || tahun < 2000 || tahun > 2100) {
      res.status(400).json({ error: 'Tahun tagihan tidak valid.' });
      return;
    }
    if (nominalOverride !== null && (!Number.isFinite(nominalOverride) || nominalOverride < 0)) {
      res.status(400).json({ error: 'Nominal tagihan tidak valid.' });
      return;
    }

    const settings = getSettingsRow();
    const defaultNominal = settings.nominal_ipl_default as number;
    const allRumah = db
      .prepare('SELECT id, nominal_ipl_khusus FROM rumah')
      .all() as Array<{ id: number; nominal_ipl_khusus: number | null }>;

    if (allRumah.length === 0) {
      res.status(400).json({
        error: 'Belum ada data rumah/warga terdaftar. Tambahkan warga terlebih dahulu.',
      });
      return;
    }

    let created = 0;
    let skipped = 0;

    const checkStmt = db.prepare(
      'SELECT id FROM tagihan_ipl WHERE rumah_id = ? AND bulan = ? AND tahun = ?'
    );
    const insertStmt = db.prepare(
      `INSERT INTO tagihan_ipl (rumah_id, bulan, tahun, nominal, jatuh_tempo, status)
       VALUES (?, ?, ?, ?, ?, 'BELUM_BAYAR')`
    );

    db.exec('BEGIN');
    try {
      for (const r of allRumah) {
        const exists = checkStmt.get(r.id, bulan, tahun);
        if (exists) {
          skipped++;
        } else {
          const nominal =
            nominalOverride !== null
              ? Math.round(nominalOverride)
              : r.nominal_ipl_khusus ?? defaultNominal;
          insertStmt.run(r.id, bulan, tahun, nominal, jatuhTempo);
          created++;
        }
      }
      db.exec('COMMIT');
    } catch (innerErr) {
      db.exec('ROLLBACK');
      throw innerErr;
    }

    res.status(201).json({
      message: `Berhasil membuat ${created} tagihan baru (${skipped} rumah sudah memiliki tagihan periode ini).`,
      created,
      skipped,
    });
  } catch (err) {
    console.error('Error generate tagihan:', err);
    res.status(500).json({ error: 'Gagal membuat tagihan bulanan.' });
  }
});

app.put('/api/admin/tagihan/:id', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
  try {
    const tagihanId = Number(req.params.id);
    if (!Number.isInteger(tagihanId) || tagihanId <= 0) {
      res.status(400).json({ error: 'ID tagihan tidak valid.' });
      return;
    }

    const { nominal, jatuhTempo, status, catatanAdmin } = req.body ?? {};
    const numNominal = Number(nominal);
    if (!Number.isFinite(numNominal) || numNominal < 0) {
      res.status(400).json({ error: 'Nominal tidak valid.' });
      return;
    }
    if (!['BELUM_BAYAR', 'MENUNGGU_VERIFIKASI', 'LUNAS', 'DITOLAK'].includes(status)) {
      res.status(400).json({ error: 'Status tagihan tidak valid.' });
      return;
    }

    const prevTagihan = db
      .prepare('SELECT id, rumah_id, bulan, tahun, status FROM tagihan_ipl WHERE id = ?')
      .get(tagihanId) as
      | { id: number; rumah_id: number; bulan: number; tahun: number; status: string }
      | undefined;

    if (!prevTagihan) {
      res.status(404).json({ error: 'Data tagihan tidak ditemukan.' });
      return;
    }

    const cleanCatatan = typeof catatanAdmin === 'string' ? catatanAdmin.trim() || null : null;

    db.prepare(
      `UPDATE tagihan_ipl
       SET nominal = ?, jatuh_tempo = ?, status = ?, catatan_admin = ?, updated_at = datetime('now')
       WHERE id = ?`
    ).run(
      Math.round(numNominal),
      typeof jatuhTempo === 'string' && jatuhTempo ? jatuhTempo : '2026-01-10',
      status,
      cleanCatatan,
      tagihanId
    );

    if (prevTagihan.status !== status) {
      const labelStatus =
        status === 'LUNAS'
          ? 'Lunas'
          : status === 'DITOLAK'
            ? 'Ditolak'
            : status === 'MENUNGGU_VERIFIKASI'
              ? 'Menunggu Verifikasi'
              : 'Belum Bayar';
      const notifTipe =
        status === 'LUNAS' ? 'DISETUJUI' : status === 'DITOLAK' ? 'DITOLAK' : 'INFO_TAGIHAN';
      db.prepare(
        `INSERT INTO notifikasi_warga (rumah_id, pembayaran_id, tipe, judul, pesan)
         VALUES (?, NULL, ?, ?, ?)`
      ).run(
        prevTagihan.rumah_id,
        notifTipe,
        `Status Tagihan ${getBulanIndoServer(prevTagihan.bulan)} ${prevTagihan.tahun} Diperbarui`,
        `Admin memperbarui status tagihan periode ${getBulanIndoServer(prevTagihan.bulan)} ${prevTagihan.tahun} menjadi ${labelStatus}${cleanCatatan ? ` (${cleanCatatan})` : ''}.`
      );
    }

    res.json({ message: 'Tagihan IPL berhasil diperbarui.' });
  } catch (err) {
    console.error('Error update tagihan:', err);
    res.status(500).json({ error: 'Gagal memperbarui tagihan IPL.' });
  }
});

// Admin: Pembayaran & Verifikasi
app.get('/api/admin/pembayaran', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
  try {
    const status = typeof req.query.status === 'string' ? req.query.status.trim() : '';
    const bulan = req.query.bulan ? Number(req.query.bulan) : null;
    const tahun = req.query.tahun ? Number(req.query.tahun) : null;
    const blok = typeof req.query.blok === 'string' ? req.query.blok.trim() : '';

    const conditions: string[] = [];
    const params: Array<string | number> = [];

    if (status && status !== 'SEMUA') {
      conditions.push('p.status = ?');
      params.push(status);
    }
    if (bulan && Number.isInteger(bulan)) {
      conditions.push('p.bulan = ?');
      params.push(bulan);
    }
    if (tahun && Number.isInteger(tahun)) {
      conditions.push('p.tahun = ?');
      params.push(tahun);
    }
    if (blok && blok !== 'SEMUA') {
      conditions.push('r.blok = ?');
      params.push(blok);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const items = db
      .prepare(
        `SELECT p.id, p.tagihan_id, p.rumah_id, p.warga_id, p.bulan, p.tahun,
                p.jumlah_bayar, p.tanggal_transfer, p.metode_pembayaran,
                p.catatan_warga, p.status, p.created_at,
                r.blok, r.nomor_rumah,
                w.nama_pemilik, w.nomor_telepon, w.username,
                b.id AS bukti_id, b.nama_file_asli, b.mime_type, b.ukuran_bytes,
                rv.keputusan AS verifikasi_keputusan, rv.alasan AS verifikasi_alasan,
                rv.admin_username AS verifikasi_admin, rv.created_at AS verifikasi_tanggal
         FROM pembayaran p
         JOIN rumah r ON r.id = p.rumah_id
         JOIN warga w ON w.id = p.warga_id
         LEFT JOIN bukti_pembayaran b ON b.pembayaran_id = p.id
         LEFT JOIN riwayat_verifikasi rv ON rv.id = (
           SELECT id FROM riwayat_verifikasi WHERE pembayaran_id = p.id ORDER BY id DESC LIMIT 1
         )
         ${whereClause}
         ORDER BY
           CASE p.status WHEN 'MENUNGGU_VERIFIKASI' THEN 0 ELSE 1 END,
           p.created_at DESC, p.id DESC`
      )
      .all(...params);

    res.json({ items });
  } catch (err) {
    console.error('Error list pembayaran:', err);
    res.status(500).json({ error: 'Gagal memuat daftar pembayaran.' });
  }
});

app.post(
  '/api/admin/pembayaran/:id/verifikasi',
  requireAdmin,
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const pembayaranId = Number(req.params.id);
      if (!Number.isInteger(pembayaranId) || pembayaranId <= 0) {
        res.status(400).json({ error: 'ID pembayaran tidak valid.' });
        return;
      }

      const { keputusan, alasan } = req.body ?? {};
      if (keputusan !== 'DITERIMA' && keputusan !== 'DITOLAK') {
        res.status(400).json({ error: 'Keputusan verifikasi harus DITERIMA atau DITOLAK.' });
        return;
      }

      const cleanAlasan = typeof alasan === 'string' ? alasan.trim() : '';
      if (keputusan === 'DITOLAK' && cleanAlasan.length < 3) {
        res.status(400).json({
          error: 'Alasan penolakan wajib diisi agar warga dapat melakukan perbaikan.',
        });
        return;
      }

      const pembayaran = db
        .prepare(
          'SELECT id, tagihan_id, rumah_id, bulan, tahun, jumlah_bayar, status FROM pembayaran WHERE id = ?'
        )
        .get(pembayaranId) as
        | {
            id: number;
            tagihan_id: number;
            rumah_id: number;
            bulan: number;
            tahun: number;
            jumlah_bayar: number;
            status: string;
          }
        | undefined;

      if (!pembayaran) {
        res.status(404).json({ error: 'Data pembayaran tidak ditemukan.' });
        return;
      }

      const nextStatus = keputusan === 'DITERIMA' ? 'LUNAS' : 'DITOLAK';

      db.exec('BEGIN');
      try {
        db.prepare(
          `UPDATE pembayaran SET status = ?, updated_at = datetime('now') WHERE id = ?`
        ).run(nextStatus, pembayaranId);

        db.prepare(
          `UPDATE tagihan_ipl
           SET status = ?, catatan_admin = ?, updated_at = datetime('now')
           WHERE id = ?`
        ).run(
          nextStatus,
          keputusan === 'DITOLAK' ? cleanAlasan : cleanAlasan || null,
          pembayaran.tagihan_id
        );

        db.prepare(
          `INSERT INTO riwayat_verifikasi (pembayaran_id, admin_id, admin_username, keputusan, alasan)
           VALUES (?, ?, ?, ?, ?)`
        ).run(
          pembayaranId,
          req.auth!.id,
          req.auth!.username,
          keputusan,
          cleanAlasan || null
        );

        const periodeTeks = `${getBulanIndoServer(pembayaran.bulan)} ${pembayaran.tahun}`;
        if (keputusan === 'DITERIMA') {
          db.prepare(
            `INSERT INTO notifikasi_warga (rumah_id, pembayaran_id, tipe, judul, pesan)
             VALUES (?, ?, 'DISETUJUI', ?, ?)`
          ).run(
            pembayaran.rumah_id,
            pembayaranId,
            `Pembayaran ${periodeTeks} Disetujui (Lunas)`,
            `Pembayaran IPL periode ${periodeTeks} sebesar ${formatRupiahServer(pembayaran.jumlah_bayar)} telah diverifikasi dan disetujui oleh admin ${req.auth!.username}.`
          );
        } else {
          db.prepare(
            `INSERT INTO notifikasi_warga (rumah_id, pembayaran_id, tipe, judul, pesan)
             VALUES (?, ?, 'DITOLAK', ?, ?)`
          ).run(
            pembayaran.rumah_id,
            pembayaranId,
            `Pembayaran ${periodeTeks} Ditolak`,
            `Pembayaran IPL periode ${periodeTeks} ditolak oleh admin ${req.auth!.username}. Alasan: ${cleanAlasan}. Silakan unggah ulang bukti pembayaran.`
          );
        }

        db.exec('COMMIT');
      } catch (innerErr) {
        db.exec('ROLLBACK');
        throw innerErr;
      }

      res.json({
        message:
          keputusan === 'DITERIMA'
            ? 'Pembayaran disetujui. Status tagihan otomatis berubah menjadi LUNAS.'
            : 'Pembayaran ditolak dengan alasan tercatat.',
        status: nextStatus,
      });
    } catch (err) {
      console.error('Error verifikasi pembayaran:', err);
      res.status(500).json({ error: 'Gagal memverifikasi pembayaran.' });
    }
  }
);

// Admin: Laporan Keuangan
app.get('/api/admin/laporan', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
  try {
    const now = new Date();
    const tahun = req.query.tahun ? Number(req.query.tahun) : now.getFullYear();
    const bulanParam = req.query.bulan ? String(req.query.bulan) : 'SEMUA';
    const bulan = bulanParam !== 'SEMUA' ? Number(bulanParam) : null;
    const blok = typeof req.query.blok === 'string' ? req.query.blok.trim() : 'SEMUA';
    const tanggalMulai =
      typeof req.query.tanggalMulai === 'string' ? req.query.tanggalMulai.trim() : '';
    const tanggalSelesai =
      typeof req.query.tanggalSelesai === 'string' ? req.query.tanggalSelesai.trim() : '';

    // 1. Tagihan filter conditions (for status sudah bayar / belum bayar, tunggakan, per blok)
    const tConds: string[] = ['t.tahun = ?'];
    const tParams: Array<string | number> = [tahun];

    if (bulan && Number.isInteger(bulan)) {
      tConds.push('t.bulan = ?');
      tParams.push(bulan);
    }
    if (blok && blok !== 'SEMUA') {
      tConds.push('r.blok = ?');
      tParams.push(blok);
    }
    if (tanggalMulai && /^\d{4}-\d{2}-\d{2}$/.test(tanggalMulai)) {
      tConds.push('t.jatuh_tempo >= ?');
      tParams.push(tanggalMulai);
    }
    if (tanggalSelesai && /^\d{4}-\d{2}-\d{2}$/.test(tanggalSelesai)) {
      tConds.push('t.jatuh_tempo <= ?');
      tParams.push(tanggalSelesai);
    }

    const tWhere = `WHERE ${tConds.join(' AND ')}`;

    const tagihanRows = db
      .prepare(
        `SELECT t.id, t.rumah_id, t.bulan, t.tahun, t.nominal, t.jatuh_tempo, t.status,
                r.blok, r.nomor_rumah,
                w.nama_pemilik, w.nomor_telepon,
                p.jumlah_bayar, p.tanggal_transfer, p.metode_pembayaran
         FROM tagihan_ipl t
         JOIN rumah r ON r.id = t.rumah_id
         LEFT JOIN warga w ON w.rumah_id = r.id
         LEFT JOIN pembayaran p ON p.tagihan_id = t.id AND p.status = 'LUNAS'
         ${tWhere}
         ORDER BY r.blok ASC, r.nomor_rumah ASC, t.bulan ASC`
      )
      .all(...tParams) as Array<{
      id: number;
      rumah_id: number;
      bulan: number;
      tahun: number;
      nominal: number;
      jatuh_tempo: string;
      status: string;
      blok: string;
      nomor_rumah: string;
      nama_pemilik: string | null;
      nomor_telepon: string | null;
      jumlah_bayar: number | null;
      tanggal_transfer: string | null;
      metode_pembayaran: string | null;
    }>;

    // 2. Payments in period (including date range on tanggal_transfer)
    const pConds: string[] = ["p.status = 'LUNAS'", 'p.tahun = ?'];
    const pParams: Array<string | number> = [tahun];
    if (bulan && Number.isInteger(bulan)) {
      pConds.push('p.bulan = ?');
      pParams.push(bulan);
    }
    if (blok && blok !== 'SEMUA') {
      pConds.push('r.blok = ?');
      pParams.push(blok);
    }
    if (tanggalMulai && /^\d{4}-\d{2}-\d{2}$/.test(tanggalMulai)) {
      pConds.push('p.tanggal_transfer >= ?');
      pParams.push(tanggalMulai);
    }
    if (tanggalSelesai && /^\d{4}-\d{2}-\d{2}$/.test(tanggalSelesai)) {
      pConds.push('p.tanggal_transfer <= ?');
      pParams.push(tanggalSelesai);
    }

    const paidPayments = db
      .prepare(
        `SELECT p.id, p.bulan, p.tahun, p.jumlah_bayar, p.tanggal_transfer, p.metode_pembayaran,
                r.blok, r.nomor_rumah, w.nama_pemilik, w.nomor_telepon
         FROM pembayaran p
         JOIN rumah r ON r.id = p.rumah_id
         JOIN warga w ON w.id = p.warga_id
         WHERE ${pConds.join(' AND ')}
         ORDER BY p.tanggal_transfer DESC, r.blok ASC, r.nomor_rumah ASC`
      )
      .all(...pParams) as Array<{
      id: number;
      bulan: number;
      tahun: number;
      jumlah_bayar: number;
      tanggal_transfer: string;
      metode_pembayaran: string;
      blok: string;
      nomor_rumah: string;
      nama_pemilik: string;
      nomor_telepon: string;
    }>;

    const daftarSudahBayar = tagihanRows.filter((t) => t.status === 'LUNAS');
    const daftarBelumBayar = tagihanRows.filter((t) => t.status !== 'LUNAS');

    const totalPemasukan = paidPayments.reduce((sum, p) => sum + p.jumlah_bayar, 0);
    const totalTunggakan = daftarBelumBayar.reduce((sum, t) => sum + t.nominal, 0);
    const totalTagihanNilai = tagihanRows.reduce((sum, t) => sum + t.nominal, 0);

    // 3. Monthly chart (12 months for selected tahun & blok)
    const chartConds: string[] = ['t.tahun = ?'];
    const chartParams: Array<string | number> = [tahun];
    if (blok && blok !== 'SEMUA') {
      chartConds.push('r.blok = ?');
      chartParams.push(blok);
    }
    const yearlyTagihan = db
      .prepare(
        `SELECT t.bulan, t.nominal, t.status, p.jumlah_bayar
         FROM tagihan_ipl t
         JOIN rumah r ON r.id = t.rumah_id
         LEFT JOIN pembayaran p ON p.tagihan_id = t.id AND p.status = 'LUNAS'
         WHERE ${chartConds.join(' AND ')}`
      )
      .all(...chartParams) as Array<{
      bulan: number;
      nominal: number;
      status: string;
      jumlah_bayar: number | null;
    }>;

    const monthLabels = [
      'Jan',
      'Feb',
      'Mar',
      'Apr',
      'Mei',
      'Jun',
      'Jul',
      'Agu',
      'Sep',
      'Okt',
      'Nov',
      'Des',
    ];

    const grafikBulanan = monthLabels.map((label, idx) => {
      const m = idx + 1;
      const rows = yearlyTagihan.filter((r) => r.bulan === m);
      const pemasukan = rows
        .filter((r) => r.status === 'LUNAS')
        .reduce((s, r) => s + (r.jumlah_bayar ?? r.nominal), 0);
      const tunggakan = rows
        .filter((r) => r.status !== 'LUNAS')
        .reduce((s, r) => s + r.nominal, 0);
      return {
        bulan: m,
        label,
        pemasukan,
        tunggakan,
        jumlahLunas: rows.filter((r) => r.status === 'LUNAS').length,
        jumlahBelumBayar: rows.filter((r) => r.status !== 'LUNAS').length,
      };
    });

    // 4. Breakdown per Blok
    const blokMap = new Map<
      string,
      {
        blok: string;
        totalTagihan: number;
        lunas: number;
        belumBayar: number;
        totalPemasukan: number;
        totalTunggakan: number;
      }
    >();

    for (const row of tagihanRows) {
      const entry = blokMap.get(row.blok) ?? {
        blok: row.blok,
        totalTagihan: 0,
        lunas: 0,
        belumBayar: 0,
        totalPemasukan: 0,
        totalTunggakan: 0,
      };
      entry.totalTagihan += 1;
      if (row.status === 'LUNAS') {
        entry.lunas += 1;
        entry.totalPemasukan += row.jumlah_bayar ?? row.nominal;
      } else {
        entry.belumBayar += 1;
        entry.totalTunggakan += row.nominal;
      }
      blokMap.set(row.blok, entry);
    }

    const allBlocks = (
      db.prepare('SELECT DISTINCT blok FROM rumah ORDER BY blok ASC').all() as Array<{
        blok: string;
      }>
    ).map((b) => b.blok);

    res.json({
      filter: { tahun, bulan: bulan ?? 'SEMUA', blok, tanggalMulai, tanggalSelesai },
      blocks: allBlocks,
      ringkasan: {
        totalPemasukan,
        totalTunggakan,
        totalTagihanNilai,
        jumlahLunas: daftarSudahBayar.length,
        jumlahBelumBayar: daftarBelumBayar.length,
        persentaseLunas:
          tagihanRows.length > 0
            ? Math.round((daftarSudahBayar.length / tagihanRows.length) * 100)
            : 0,
      },
      grafikBulanan,
      laporanPerBlok: Array.from(blokMap.values()).sort((a, b) =>
        a.blok.localeCompare(b.blok)
      ),
      daftarSudahBayar,
      daftarBelumBayar,
      transaksiLunas: paidPayments,
    });
  } catch (err) {
    console.error('Error laporan keuangan:', err);
    res.status(500).json({ error: 'Gagal memuat laporan keuangan.' });
  }
});

// Admin: Settings & Logo & Reset Requests & Database Backup
app.put('/api/admin/settings', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
  try {
    const {
      namaPerumahan,
      alamatPerumahan,
      nominalIplDefault,
      namaBank,
      nomorRekening,
      atasNamaRekening,
      infoQris,
      kontakAdmin,
    } = req.body ?? {};

    const cleanNama = typeof namaPerumahan === 'string' ? namaPerumahan.trim() : '';
    const cleanAlamat = typeof alamatPerumahan === 'string' ? alamatPerumahan.trim() : '';
    const cleanNominal = Number(nominalIplDefault);

    if (!cleanNama || !cleanAlamat) {
      res.status(400).json({ error: 'Nama perumahan dan alamat wajib diisi.' });
      return;
    }
    if (!Number.isFinite(cleanNominal) || cleanNominal < 0) {
      res.status(400).json({ error: 'Nominal IPL default tidak valid.' });
      return;
    }

    db.prepare(
      `UPDATE pengaturan_perumahan
       SET nama_perumahan = ?, alamat_perumahan = ?, nominal_ipl_default = ?,
           nama_bank = ?, nomor_rekening = ?, atas_nama_rekening = ?,
           info_qris = ?, kontak_admin = ?, updated_at = datetime('now')
       WHERE id = 1`
    ).run(
      cleanNama,
      cleanAlamat,
      Math.round(cleanNominal),
      typeof namaBank === 'string' ? namaBank.trim() : 'Bank BCA',
      typeof nomorRekening === 'string' ? nomorRekening.trim() : '',
      typeof atasNamaRekening === 'string' ? atasNamaRekening.trim() : '',
      typeof infoQris === 'string' ? infoQris.trim() : '',
      typeof kontakAdmin === 'string' ? kontakAdmin.trim() : ''
    );

    const updated = getSettingsRow();
    res.json({
      message: 'Pengaturan perumahan berhasil disimpan.',
      settings: { ...updated, hasLogo: Boolean(updated.logo_filename) },
    });
  } catch (err) {
    console.error('Error update settings:', err);
    res.status(500).json({ error: 'Gagal menyimpan pengaturan perumahan.' });
  }
});

app.post(
  '/api/admin/settings/logo',
  requireAdmin,
  (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    uploadLogo.single('logo')(req, res, (err: unknown) => {
      if (err) {
        const msg = err instanceof Error ? err.message : 'Gagal mengunggah logo.';
        res.status(400).json({ error: msg });
        return;
      }
      next();
    });
  },
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const file = req.file;
      if (!file) {
        res.status(400).json({ error: 'File logo wajib dipilih.' });
        return;
      }
      if (!validateMagicBytes(file.buffer, file.mimetype)) {
        res.status(400).json({ error: 'File logo tidak valid.' });
        return;
      }

      const prev = db
        .prepare('SELECT logo_filename FROM pengaturan_perumahan WHERE id = 1')
        .get() as { logo_filename: string | null } | undefined;

      const ext = path.extname(file.originalname).toLowerCase();
      const filename = `logo_${crypto.randomUUID()}${ext}`;
      const safePath = safeResolveInDir(LOGOS_DIR, filename);
      if (!safePath) {
        res.status(500).json({ error: 'Gagal menyimpan file logo.' });
        return;
      }

      fs.writeFileSync(safePath, file.buffer);
      db.prepare(
        "UPDATE pengaturan_perumahan SET logo_filename = ?, updated_at = datetime('now') WHERE id = 1"
      ).run(filename);

      if (prev?.logo_filename) {
        const oldPath = safeResolveInDir(LOGOS_DIR, prev.logo_filename);
        if (oldPath && fs.existsSync(oldPath)) {
          try {
            fs.unlinkSync(oldPath);
          } catch {
            // ignore
          }
        }
      }

      res.json({ message: 'Logo perumahan berhasil diperbarui.' });
    } catch (err) {
      console.error('Error upload logo:', err);
      res.status(500).json({ error: 'Gagal memperbarui logo perumahan.' });
    }
  }
);

app.delete('/api/admin/settings/logo', requireAdmin, (_req: AuthenticatedRequest, res: Response) => {
  try {
    const prev = db
      .prepare('SELECT logo_filename FROM pengaturan_perumahan WHERE id = 1')
      .get() as { logo_filename: string | null } | undefined;

    db.prepare(
      "UPDATE pengaturan_perumahan SET logo_filename = NULL, updated_at = datetime('now') WHERE id = 1"
    ).run();

    if (prev?.logo_filename) {
      const oldPath = safeResolveInDir(LOGOS_DIR, prev.logo_filename);
      if (oldPath && fs.existsSync(oldPath)) {
        try {
          fs.unlinkSync(oldPath);
        } catch {
          // ignore
        }
      }
    }

    res.json({ message: 'Logo kustom dihapus.' });
  } catch (err) {
    console.error('Error delete logo:', err);
    res.status(500).json({ error: 'Gagal menghapus logo.' });
  }
});

app.get('/api/admin/reset-requests', requireAdmin, (_req: AuthenticatedRequest, res: Response) => {
  try {
    const items = db
      .prepare(
        `SELECT * FROM permintaan_reset_password
         ORDER BY CASE status WHEN 'MENUNGGU' THEN 0 ELSE 1 END, created_at DESC`
      )
      .all();
    res.json({ items });
  } catch (err) {
    console.error('Error list reset-requests:', err);
    res.status(500).json({ error: 'Gagal memuat permintaan reset password.' });
  }
});

app.post(
  '/api/admin/reset-requests/:id/resolve',
  requireAdmin,
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const reqId = Number(req.params.id);
      if (!Number.isInteger(reqId) || reqId <= 0) {
        res.status(400).json({ error: 'ID permintaan tidak valid.' });
        return;
      }

      const { newPassword } = req.body ?? {};
      const cleanPass = typeof newPassword === 'string' ? newPassword : '';

      const ticket = db
        .prepare('SELECT * FROM permintaan_reset_password WHERE id = ?')
        .get(reqId) as { id: number; username: string; status: string } | undefined;
      if (!ticket) {
        res.status(404).json({ error: 'Permintaan reset tidak ditemukan.' });
        return;
      }

      if (cleanPass && cleanPass.length < 6) {
        res.status(400).json({ error: 'Password baru minimal 6 karakter.' });
        return;
      }

      db.exec('BEGIN');
      try {
        if (cleanPass) {
          const warga = db
            .prepare('SELECT id FROM warga WHERE username = ?')
            .get(ticket.username) as { id: number } | undefined;
          if (!warga) {
            db.exec('ROLLBACK');
            res.status(404).json({
              error: `Akun warga dengan username "${ticket.username}" tidak ditemukan. Tandai selesai tanpa ubah password atau perbarui dari menu Data Warga.`,
            });
            return;
          }
          db.prepare(
            "UPDATE warga SET password_hash = ?, updated_at = datetime('now') WHERE id = ?"
          ).run(hashPassword(cleanPass), warga.id);
        }

        db.prepare(
          "UPDATE permintaan_reset_password SET status = 'SELESAI', resolved_at = datetime('now') WHERE id = ?"
        ).run(reqId);
        db.exec('COMMIT');
      } catch (innerErr) {
        db.exec('ROLLBACK');
        throw innerErr;
      }

      res.json({
        message: cleanPass
          ? `Password untuk akun "${ticket.username}" berhasil direset dan permintaan ditandai selesai.`
          : 'Permintaan ditandai selesai.',
      });
    } catch (err) {
      console.error('Error resolve reset-request:', err);
      res.status(500).json({ error: 'Gagal memproses permintaan reset password.' });
    }
  }
);

// Admin: Pengingat Jatuh Tempo (WhatsApp & Email)
app.get('/api/admin/pengingat', requireAdmin, (_req: AuthenticatedRequest, res: Response) => {
  try {
    const channelStatus = getChannelConfigStatus();
    const settings = getReminderSettings();
    const housing = getSettingsRow() as {
      nama_perumahan: string;
      nama_bank: string;
      nomor_rekening: string;
      atas_nama_rekening: string;
    };

    const rawTargets = getDueOrOverdueUnpaidBills(settings.hari_sebelum_jatuh_tempo);
    const todayStr = new Date().toISOString().slice(0, 10);
    const todayMs = new Date(`${todayStr}T00:00:00Z`).getTime();

    const targetTagihan = rawTargets.map((bill) => {
      const dueMs = new Date(`${bill.jatuh_tempo}T00:00:00Z`).getTime();
      const selisihHari = Number.isFinite(dueMs)
        ? Math.round((todayMs - dueMs) / (1000 * 60 * 60 * 24))
        : 0;
      return {
        ...bill,
        selisihHari,
        pesan_preview: renderReminderMessage(settings.template_pesan, bill, housing),
      };
    });

    const riwayat = db
      .prepare(
        `SELECT rp.id, rp.tagihan_id, rp.rumah_id, rp.warga_id, rp.saluran, rp.tujuan,
                rp.pesan, rp.status, rp.respon_api, rp.dipicu_oleh, rp.created_at,
                r.blok, r.nomor_rumah, w.nama_pemilik, t.bulan, t.tahun
         FROM riwayat_pengingat rp
         JOIN rumah r ON r.id = rp.rumah_id
         LEFT JOIN warga w ON w.id = rp.warga_id
         JOIN tagihan_ipl t ON t.id = rp.tagihan_id
         ORDER BY rp.created_at DESC, rp.id DESC
         LIMIT 50`
      )
      .all();

    res.json({
      channelStatus,
      settings,
      targetTagihan,
      riwayat,
    });
  } catch (err) {
    console.error('Error loading pengingat:', err);
    res.status(500).json({ error: 'Gagal memuat data pengingat jatuh tempo.' });
  }
});

app.put('/api/admin/pengingat/settings', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
  try {
    const {
      aktifOtomatis,
      hariSebelumJatuhTempo,
      jamKirim,
      saluranDefault,
      templatePesan,
    } = req.body ?? {};

    const cleanAktif = aktifOtomatis === true || aktifOtomatis === 1 ? 1 : 0;
    const cleanHari = Number(hariSebelumJatuhTempo);
    const cleanJam = typeof jamKirim === 'string' ? jamKirim.trim() : '';
    const cleanSaluran = typeof saluranDefault === 'string' ? saluranDefault.trim() : '';
    const cleanTemplate = typeof templatePesan === 'string' ? templatePesan.trim() : '';

    if (!Number.isInteger(cleanHari) || cleanHari < 0 || cleanHari > 30) {
      res.status(400).json({ error: 'Hari sebelum jatuh tempo harus antara 0 hingga 30 hari.' });
      return;
    }
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(cleanJam)) {
      res.status(400).json({ error: 'Format jam kirim tidak valid (gunakan HH:MM).' });
      return;
    }
    if (!['whatsapp', 'email', 'keduanya'].includes(cleanSaluran)) {
      res.status(400).json({ error: 'Saluran pengingat default tidak valid.' });
      return;
    }
    if (!cleanTemplate || cleanTemplate.length > 2000) {
      res.status(400).json({ error: 'Template pesan wajib diisi (maksimal 2000 karakter).' });
      return;
    }

    db.prepare(
      `UPDATE pengaturan_pengingat
       SET aktif_otomatis = ?, hari_sebelum_jatuh_tempo = ?, jam_kirim = ?,
           saluran_default = ?, template_pesan = ?, updated_at = datetime('now')
       WHERE id = 1`
    ).run(cleanAktif, cleanHari, cleanJam, cleanSaluran, cleanTemplate);

    res.json({
      message: 'Pengaturan pengingat otomatis berhasil disimpan.',
      settings: getReminderSettings(),
    });
  } catch (err) {
    console.error('Error update pengingat settings:', err);
    res.status(500).json({ error: 'Gagal menyimpan pengaturan pengingat.' });
  }
});

app.post(
  '/api/admin/pengingat/kirim/:tagihanId',
  requireAdmin,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const tagihanId = Number(req.params.tagihanId);
      if (!Number.isInteger(tagihanId) || tagihanId <= 0) {
        res.status(400).json({ error: 'ID tagihan tidak valid.' });
        return;
      }

      const { saluran } = req.body ?? {};
      const settings = getReminderSettings();
      const chosenSaluran =
        typeof saluran === 'string' && ['whatsapp', 'email', 'keduanya'].includes(saluran)
          ? (saluran as 'whatsapp' | 'email' | 'keduanya')
          : settings.saluran_default;

      const bill = db
        .prepare(
          `SELECT t.id AS tagihan_id, t.rumah_id, w.id AS warga_id,
                  t.bulan, t.tahun, t.nominal, t.jatuh_tempo, t.status,
                  r.blok, r.nomor_rumah,
                  w.nama_pemilik, w.nomor_telepon, w.email
           FROM tagihan_ipl t
           JOIN rumah r ON r.id = t.rumah_id
           LEFT JOIN warga w ON w.rumah_id = r.id AND w.status_aktif = 1
           WHERE t.id = ?`
        )
        .get(tagihanId) as UnpaidBillTarget | undefined;

      if (!bill) {
        res.status(404).json({ error: 'Data tagihan tidak ditemukan.' });
        return;
      }
      if (!['BELUM_BAYAR', 'DITOLAK'].includes(bill.status)) {
        res.status(400).json({
          error: 'Pengingat hanya dapat dikirim untuk tagihan yang belum dibayar atau ditolak.',
        });
        return;
      }

      const result = await dispatchReminderForBill(bill, chosenSaluran, 'MANUAL');

      if (result.sent === 0) {
        const lastError = db
          .prepare(
            `SELECT respon_api FROM riwayat_pengingat
             WHERE tagihan_id = ?
             ORDER BY id DESC LIMIT 1`
          )
          .get(tagihanId) as { respon_api?: string } | undefined;

        res.status(422).json({
          error:
            lastError?.respon_api ||
            'Pengiriman notifikasi gagal. Periksa konfigurasi API eksternal di Settings -> Secrets dan data kontak warga.',
          ...result,
        });
        return;
      }

      res.json({
        message:
          result.failed > 0
            ? 'Sebagian notifikasi terkirim, namun ada saluran yang gagal. Periksa log riwayat pengiriman.'
            : `Pengingat berhasil dikirim ke ${bill.nama_pemilik || `Blok ${bill.blok} No. ${bill.nomor_rumah}`}.`,
        ...result,
      });
    } catch (err) {
      console.error('Error send single reminder:', err);
      res.status(500).json({ error: 'Gagal mengirim pengingat tagihan.' });
    }
  }
);

app.post(
  '/api/admin/pengingat/kirim-massal',
  requireAdmin,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { saluran } = req.body ?? {};
      const saluranOverride =
        typeof saluran === 'string' && ['whatsapp', 'email', 'keduanya'].includes(saluran)
          ? (saluran as 'whatsapp' | 'email' | 'keduanya')
          : undefined;

      const summary = await runDueDateReminders({
        dipicuOleh: 'MANUAL',
        saluranOverride,
      });

      if (summary.totalTagihan === 0) {
        res.json({
          message: 'Tidak ada tagihan belum bayar yang mendekati atau melewati jatuh tempo saat ini.',
          ...summary,
        });
        return;
      }

      if (summary.sent === 0 && summary.failed > 0) {
        res.status(422).json({
          error:
            'Semua pengiriman gagal. Pastikan token API WhatsApp atau Email telah dikonfigurasi di Settings -> Secrets serta kontak warga terisi.',
          ...summary,
        });
        return;
      }

      res.json({
        message: `Pengingat diproses untuk ${summary.totalTagihan} tagihan (${summary.sent} terkirim, ${summary.failed} gagal).`,
        ...summary,
      });
    } catch (err) {
      console.error('Error send bulk reminders:', err);
      res.status(500).json({ error: 'Gagal menjalankan pengiriman pengingat massal.' });
    }
  }
);

app.get('/api/admin/backup/json', requireAdmin, (_req: AuthenticatedRequest, res: Response) => {
  try {
    const payload = {
      exportedAt: new Date().toISOString(),
      pengaturan_perumahan: db.prepare('SELECT * FROM pengaturan_perumahan').all(),
      pengaturan_pengingat: db.prepare('SELECT * FROM pengaturan_pengingat').all(),
      rumah: db.prepare('SELECT * FROM rumah').all(),
      warga: db
        .prepare(
          'SELECT id, rumah_id, username, nama_pemilik, nomor_telepon, email, status_aktif, created_at, updated_at FROM warga'
        )
        .all(),
      tagihan_ipl: db.prepare('SELECT * FROM tagihan_ipl').all(),
      pembayaran: db.prepare('SELECT * FROM pembayaran').all(),
      bukti_pembayaran: db.prepare('SELECT * FROM bukti_pembayaran').all(),
      riwayat_verifikasi: db.prepare('SELECT * FROM riwayat_verifikasi').all(),
      permintaan_reset_password: db
        .prepare('SELECT * FROM permintaan_reset_password')
        .all(),
      notifikasi_warga: db.prepare('SELECT * FROM notifikasi_warga').all(),
      riwayat_pengingat: db.prepare('SELECT * FROM riwayat_pengingat').all(),
      pengaturan_autodebet: db
        .prepare(
          'SELECT id, rumah_id, warga_id, aktif, nama_bank, nama_pemilik_rekening, tanggal_debet, batas_maksimal_nominal, persetujuan_mandat, terakhir_dieksekusi_periode, terakhir_dieksekusi_at, created_at, updated_at FROM pengaturan_autodebet'
        )
        .all(),
      riwayat_autodebet: db.prepare('SELECT * FROM riwayat_autodebet').all(),
    };

    const stamp = new Date().toISOString().slice(0, 10);
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="backup-ipl-${stamp}.json"`
    );
    res.send(JSON.stringify(payload, null, 2));
  } catch (err) {
    console.error('Error backup JSON:', err);
    res.status(500).json({ error: 'Gagal membuat backup JSON.' });
  }
});

app.get('/api/admin/backup/sqlite', requireAdmin, (_req: AuthenticatedRequest, res: Response) => {
  try {
    const stamp = new Date().toISOString().slice(0, 10);
    const tmpFile = path.resolve(path.dirname(DB_PATH), `backup-${crypto.randomUUID()}.db`);
    db.exec(`VACUUM INTO '${tmpFile.replace(/'/g, "''")}'`);
    res.download(tmpFile, `backup-ipl-${stamp}.db`, () => {
      if (fs.existsSync(tmpFile)) {
        try {
          fs.unlinkSync(tmpFile);
        } catch {
          // ignore cleanup error
        }
      }
    });
  } catch (err) {
    console.error('Error backup SQLite:', err);
    res.status(500).json({ error: 'Gagal membuat backup database SQLite.' });
  }
});

app.get('/api/admin/backup/sql', requireAdmin, (_req: AuthenticatedRequest, res: Response) => {
  try {
    const sqlDump = generateSqlDump(db);
    const stamp = new Date().toISOString().slice(0, 10);
    res.setHeader('Content-Type', 'application/sql; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="backup-ipl-${stamp}.sql"`);
    res.setHeader('Cache-Control', 'no-store');
    res.send(sqlDump);
  } catch (err) {
    console.error('Error backup SQL:', err);
    res.status(500).json({ error: 'Gagal membuat cadangan database SQL.' });
  }
});

// ==========================================
// VITE / STATIC FRONTEND SERVING
// ==========================================

async function startServer(): Promise<void> {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Portal IPL Perumahan berjalan di http://localhost:${PORT}`);
    startReminderScheduler();
    startAutodebetScheduler();
  });
}

startServer().catch((err) => {
  console.error('Gagal memulai server:', err);
  process.exit(1);
});
