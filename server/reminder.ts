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

const DEFAULT_WHATSAPP_URL = 'https://api.fonnte.com/send';
const RESEND_EMAIL_URL = 'https://api.resend.com/emails';

export interface ReminderSettingsRow {
  id: number;
  aktif_otomatis: number;
  hari_sebelum_jatuh_tempo: number;
  jam_kirim: string;
  saluran_default: 'whatsapp' | 'email' | 'keduanya';
  template_pesan: string;
  terakhir_dijalankan_tanggal: string | null;
  updated_at: string;
}

export interface UnpaidBillTarget {
  tagihan_id: number;
  rumah_id: number;
  warga_id: number | null;
  bulan: number;
  tahun: number;
  nominal: number;
  jatuh_tempo: string;
  status: string;
  blok: string;
  nomor_rumah: string;
  nama_pemilik: string | null;
  nomor_telepon: string | null;
  email: string | null;
}

export function getChannelConfigStatus() {
  const waToken = process.env.WHATSAPP_API_TOKEN?.trim() || '';
  const waUrl = process.env.WHATSAPP_API_URL?.trim() || DEFAULT_WHATSAPP_URL;
  const resendKey = process.env.RESEND_API_KEY?.trim() || '';
  const emailFrom = process.env.EMAIL_FROM?.trim() || '';

  return {
    whatsappConfigured: Boolean(waToken) && isAllowedExternalHttpsUrl(waUrl),
    emailConfigured: Boolean(resendKey && emailFrom),
    whatsappProviderHost: safeHostLabel(waUrl),
  };
}

function safeHostLabel(rawUrl: string): string {
  try {
    return new URL(rawUrl).hostname;
  } catch {
    return 'api.fonnte.com';
  }
}

function isAllowedExternalHttpsUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '::1' ||
      host === '169.254.169.254' ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

function formatRupiah(nominal: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(nominal);
}

function formatTanggalIndo(dateStr: string): string {
  const d = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(d.getTime())) return dateStr;
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  }).format(d);
}

function normalizeIndonesianPhone(phone: string): string {
  const digits = phone.replace(/[^\d]/g, '');
  if (!digits) return '';
  if (digits.startsWith('0')) return `62${digits.slice(1)}`;
  if (digits.startsWith('8')) return `62${digits}`;
  return digits;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function getReminderSettings(): ReminderSettingsRow {
  return db
    .prepare('SELECT * FROM pengaturan_pengingat WHERE id = 1')
    .get() as unknown as ReminderSettingsRow;
}

export function renderReminderMessage(
  template: string,
  bill: UnpaidBillTarget,
  housing: {
    nama_perumahan: string;
    nama_bank: string;
    nomor_rekening: string;
    atas_nama_rekening: string;
  }
): string {
  const periode = `${NAMA_BULAN[bill.bulan - 1] ?? `Bulan ${bill.bulan}`} ${bill.tahun}`;
  const rekening = `${housing.nama_bank} ${housing.nomor_rekening} a.n. ${housing.atas_nama_rekening}`;

  return template
    .replace(/\{nama\}/g, bill.nama_pemilik || 'Warga')
    .replace(/\{blok\}/g, bill.blok)
    .replace(/\{nomor_rumah\}/g, bill.nomor_rumah)
    .replace(/\{periode\}/g, periode)
    .replace(/\{nominal\}/g, formatRupiah(bill.nominal))
    .replace(/\{jatuh_tempo\}/g, formatTanggalIndo(bill.jatuh_tempo))
    .replace(/\{nama_perumahan\}/g, housing.nama_perumahan)
    .replace(/\{bank\}/g, housing.nama_bank)
    .replace(/\{rekening\}/g, rekening);
}

async function sendViaWhatsApp(
  phone: string,
  message: string
): Promise<{ ok: boolean; target: string; detail: string }> {
  const normalized = normalizeIndonesianPhone(phone);
  if (!normalized || normalized.length < 10) {
    return {
      ok: false,
      target: phone || '-',
      detail: 'Nomor WhatsApp warga tidak valid atau belum diisi.',
    };
  }

  const token = process.env.WHATSAPP_API_TOKEN?.trim() || '';
  const apiUrl = process.env.WHATSAPP_API_URL?.trim() || DEFAULT_WHATSAPP_URL;

  if (!token) {
    return {
      ok: false,
      target: normalized,
      detail: 'WHATSAPP_API_TOKEN belum dikonfigurasi di Settings -> Secrets.',
    };
  }
  if (!isAllowedExternalHttpsUrl(apiUrl)) {
    return {
      ok: false,
      target: normalized,
      detail: 'WHATSAPP_API_URL tidak valid (harus HTTPS eksternal publik).',
    };
  }

  try {
    const res = await fetch(apiUrl, {
      method: 'POST',
      headers: {
        Authorization: token,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        target: normalized,
        message,
        countryCode: '62',
      }),
      signal: AbortSignal.timeout(12000),
    });

    const text = await res.text();
    let parsedOk = res.ok;
    let detail = `HTTP ${res.status}`;
    try {
      const json = JSON.parse(text) as { status?: boolean; reason?: string; detail?: string; message?: string };
      if (typeof json.status === 'boolean') {
        parsedOk = res.ok && json.status;
      }
      detail = json.reason || json.detail || json.message || detail;
    } catch {
      if (text) detail = text.slice(0, 180);
    }

    return { ok: parsedOk, target: normalized, detail };
  } catch (err) {
    return {
      ok: false,
      target: normalized,
      detail: err instanceof Error ? err.message : 'Koneksi ke API WhatsApp gagal.',
    };
  }
}

async function sendViaEmail(
  email: string,
  subject: string,
  message: string,
  housingName: string
): Promise<{ ok: boolean; target: string; detail: string }> {
  const cleanEmail = email.trim();
  if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    return {
      ok: false,
      target: email || '-',
      detail: 'Alamat email warga belum diisi atau tidak valid.',
    };
  }

  const apiKey = process.env.RESEND_API_KEY?.trim() || '';
  const from = process.env.EMAIL_FROM?.trim() || '';

  if (!apiKey || !from) {
    return {
      ok: false,
      target: cleanEmail,
      detail: 'RESEND_API_KEY atau EMAIL_FROM belum dikonfigurasi di Settings -> Secrets.',
    };
  }

  const html = `
    <div style="font-family: sans-serif; color: #0f172a; max-width: 560px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 10px; overflow: hidden;">
      <div style="background: #0f294a; color: #ffffff; padding: 16px 20px;">
        <h2 style="margin: 0; font-size: 16px;">${escapeHtml(housingName)}</h2>
        <p style="margin: 4px 0 0; font-size: 12px; color: #cbd5e1;">Pengingat Pembayaran IPL</p>
      </div>
      <div style="padding: 20px; font-size: 14px; line-height: 1.6; white-space: pre-line;">
        ${escapeHtml(message)}
      </div>
    </div>
  `;

  try {
    const res = await fetch(RESEND_EMAIL_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from,
        to: [cleanEmail],
        subject,
        text: message,
        html,
      }),
      signal: AbortSignal.timeout(12000),
    });

    const text = await res.text();
    let detail = `HTTP ${res.status}`;
    try {
      const json = JSON.parse(text) as { id?: string; message?: string };
      detail = json.id ? `Terkirim (ID: ${json.id})` : json.message || detail;
    } catch {
      if (text) detail = text.slice(0, 180);
    }

    return { ok: res.ok, target: cleanEmail, detail };
  } catch (err) {
    return {
      ok: false,
      target: cleanEmail,
      detail: err instanceof Error ? err.message : 'Koneksi ke API Email gagal.',
    };
  }
}

export function getDueOrOverdueUnpaidBills(daysBeforeDue: number): UnpaidBillTarget[] {
  const safeDays = Math.max(0, Math.min(30, Math.floor(daysBeforeDue)));
  return db
    .prepare(
      `SELECT t.id AS tagihan_id, t.rumah_id, w.id AS warga_id,
              t.bulan, t.tahun, t.nominal, t.jatuh_tempo, t.status,
              r.blok, r.nomor_rumah,
              w.nama_pemilik, w.nomor_telepon, w.email
       FROM tagihan_ipl t
       JOIN rumah r ON r.id = t.rumah_id
       LEFT JOIN warga w ON w.rumah_id = r.id AND w.status_aktif = 1
       WHERE t.status IN ('BELUM_BAYAR', 'DITOLAK')
         AND date(t.jatuh_tempo) <= date('now', 'localtime', '+' || ? || ' days')
       ORDER BY t.jatuh_tempo ASC, r.blok ASC, r.nomor_rumah ASC`
    )
    .all(safeDays) as unknown as UnpaidBillTarget[];
}

export async function dispatchReminderForBill(
  bill: UnpaidBillTarget,
  saluran: 'whatsapp' | 'email' | 'keduanya',
  dipicuOleh: 'OTOMATIS' | 'MANUAL'
): Promise<{ sent: number; failed: number }> {
  const housing = db
    .prepare(
      'SELECT nama_perumahan, nama_bank, nomor_rekening, atas_nama_rekening FROM pengaturan_perumahan WHERE id = 1'
    )
    .get() as {
    nama_perumahan: string;
    nama_bank: string;
    nomor_rekening: string;
    atas_nama_rekening: string;
  };

  const reminderCfg = getReminderSettings();
  const message = renderReminderMessage(reminderCfg.template_pesan, bill, housing);
  const periode = `${NAMA_BULAN[bill.bulan - 1] ?? `Bulan ${bill.bulan}`} ${bill.tahun}`;
  const emailSubject = `Pengingat IPL ${periode} - Blok ${bill.blok} No. ${bill.nomor_rumah}`;

  const channels: Array<'whatsapp' | 'email'> =
    saluran === 'keduanya' ? ['whatsapp', 'email'] : [saluran];

  const insertLog = db.prepare(`
    INSERT INTO riwayat_pengingat (
      tagihan_id, rumah_id, warga_id, saluran, tujuan, pesan, status, respon_api, dipicu_oleh
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  let sent = 0;
  let failed = 0;

  for (const ch of channels) {
    const result =
      ch === 'whatsapp'
        ? await sendViaWhatsApp(bill.nomor_telepon || '', message)
        : await sendViaEmail(bill.email || '', emailSubject, message, housing.nama_perumahan);

    insertLog.run(
      bill.tagihan_id,
      bill.rumah_id,
      bill.warga_id,
      ch,
      result.target,
      message,
      result.ok ? 'TERKIRIM' : 'GAGAL',
      result.detail,
      dipicuOleh
    );

    if (result.ok) {
      sent++;
      db.prepare(
        `INSERT INTO notifikasi_warga (rumah_id, tipe, judul, pesan)
         VALUES (?, 'INFO_TAGIHAN', ?, ?)`
      ).run(
        bill.rumah_id,
        `Pengingat Jatuh Tempo IPL ${periode}`,
        message
      );
    } else {
      failed++;
    }
  }

  return { sent, failed };
}

export async function runDueDateReminders(options: {
  dipicuOleh: 'OTOMATIS' | 'MANUAL';
  saluranOverride?: 'whatsapp' | 'email' | 'keduanya';
}): Promise<{ totalTagihan: number; sent: number; failed: number; skippedDuplicates: number }> {
  const cfg = getReminderSettings();
  const saluran = options.saluranOverride ?? cfg.saluran_default;
  const bills = getDueOrOverdueUnpaidBills(cfg.hari_sebelum_jatuh_tempo);

  const todayStr = new Date().toISOString().slice(0, 10);
  const alreadySentStmt = db.prepare(
    `SELECT id FROM riwayat_pengingat
     WHERE tagihan_id = ? AND status = 'TERKIRIM' AND date(created_at) = ?
     LIMIT 1`
  );

  let sent = 0;
  let failed = 0;
  let skippedDuplicates = 0;

  for (const bill of bills) {
    if (options.dipicuOleh === 'OTOMATIS') {
      const dup = alreadySentStmt.get(bill.tagihan_id, todayStr);
      if (dup) {
        skippedDuplicates++;
        continue;
      }
    }
    const res = await dispatchReminderForBill(bill, saluran, options.dipicuOleh);
    sent += res.sent;
    failed += res.failed;
  }

  if (options.dipicuOleh === 'OTOMATIS') {
    db.prepare(
      "UPDATE pengaturan_pengingat SET terakhir_dijalankan_tanggal = ?, updated_at = datetime('now') WHERE id = 1"
    ).run(todayStr);
  }

  return { totalTagihan: bills.length, sent, failed, skippedDuplicates };
}

let schedulerStarted = false;

export function startReminderScheduler(): void {
  if (schedulerStarted) return;
  schedulerStarted = true;

  // Check every 15 minutes whether automatic daily reminders should fire
  setInterval(async () => {
    try {
      const cfg = getReminderSettings();
      if (!cfg || cfg.aktif_otomatis !== 1) return;

      const now = new Date();
      const todayStr = now.toISOString().slice(0, 10);
      if (cfg.terakhir_dijalankan_tanggal === todayStr) return;

      const [targetHourStr, targetMinStr] = (cfg.jam_kirim || '09:00').split(':');
      const targetHour = Number(targetHourStr);
      const targetMin = Number(targetMinStr || 0);
      if (!Number.isInteger(targetHour) || !Number.isInteger(targetMin)) return;

      const currentMinutes = now.getHours() * 60 + now.getMinutes();
      const targetMinutes = targetHour * 60 + targetMin;

      if (currentMinutes >= targetMinutes) {
        await runDueDateReminders({ dipicuOleh: 'OTOMATIS' });
      }
    } catch (err) {
      console.error('Error in automatic reminder scheduler:', err);
    }
  }, 15 * 60 * 1000);
}
