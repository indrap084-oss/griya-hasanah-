export type UserRole = 'admin' | 'warga';

export type TagihanStatus =
  | 'BELUM_BAYAR'
  | 'MENUNGGU_VERIFIKASI'
  | 'LUNAS'
  | 'DITOLAK';

export type MetodePembayaran = 'Transfer Bank' | 'QRIS' | 'Tunai';

export interface AuthUser {
  role: UserRole;
  id: number;
  username: string;
  nama: string;
  rumahId?: number;
  blok?: string;
  nomorRumah?: string;
  nomorTelepon?: string;
}

export interface HousingSettings {
  id: number;
  nama_perumahan: string;
  alamat_perumahan: string;
  nominal_ipl_default: number;
  nama_bank: string;
  nomor_rekening: string;
  atas_nama_rekening: string;
  info_qris: string;
  logo_filename: string | null;
  hasLogo?: boolean;
  kontak_admin: string;
  updated_at?: string;
}

export interface TagihanItem {
  id: number;
  rumah_id: number;
  bulan: number;
  tahun: number;
  nominal: number;
  jatuh_tempo: string;
  status: TagihanStatus;
  catatan_admin: string | null;
  created_at?: string;
  updated_at?: string;
  blok?: string;
  nomor_rumah?: string;
  nama_pemilik?: string | null;
  nomor_telepon?: string | null;
}

export interface PembayaranItem {
  id: number;
  tagihan_id: number;
  rumah_id?: number;
  warga_id?: number;
  bulan: number;
  tahun: number;
  jumlah_bayar: number;
  tanggal_transfer: string;
  metode_pembayaran: MetodePembayaran;
  catatan_warga: string | null;
  status: 'MENUNGGU_VERIFIKASI' | 'LUNAS' | 'DITOLAK';
  created_at: string;
  blok?: string;
  nomor_rumah?: string;
  nama_pemilik?: string;
  nomor_telepon?: string;
  username?: string;
  bukti_id: number | null;
  nama_file_asli: string | null;
  mime_type: string | null;
  ukuran_bytes?: number | null;
  verifikasi_keputusan?: 'DITERIMA' | 'DITOLAK' | null;
  verifikasi_alasan?: string | null;
  verifikasi_admin?: string | null;
  verifikasi_tanggal?: string | null;
}

export interface DueDateAlertItem {
  tagihan_id: number;
  bulan: number;
  tahun: number;
  nominal: number;
  jatuh_tempo: string;
  status: TagihanStatus;
  tipe: 'TERLAMBAT' | 'MENDEKATI';
  selisihHari: number;
}

export interface WargaNotificationItem {
  id: number;
  pembayaran_id: number | null;
  pengumuman_id?: number | null;
  tipe: 'DISETUJUI' | 'DITOLAK' | 'INFO_TAGIHAN' | 'PENGUMUMAN';
  judul: string;
  pesan: string;
  dibaca: number;
  created_at: string;
}

export interface AutodebetSettings {
  id: number;
  rumah_id: number;
  warga_id: number;
  aktif: number;
  nama_bank: string;
  nomor_rekening: string;
  nomor_rekening_masked: string;
  nama_pemilik_rekening: string;
  tanggal_debet: number;
  batas_maksimal_nominal: number | null;
  persetujuan_mandat: number;
  terakhir_dieksekusi_periode: string | null;
  terakhir_dieksekusi_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface AutodebetHistoryItem {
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

export interface WargaDashboardData {
  profil: {
    id: number;
    username: string;
    nama_pemilik: string;
    nomor_telepon: string;
    email?: string | null;
    rumah_id: number;
    blok: string;
    nomor_rumah: string;
    tipe_rumah: string;
    nominal_ipl_khusus: number | null;
    status_huni: string;
    nominal_bulanan: number;
  };
  settings: HousingSettings;
  currentPeriod: { bulan: number; tahun: number };
  tagihanBulanIni: TagihanItem | null;
  totalBelumDibayar: number;
  tagihanList: TagihanItem[];
  riwayatPembayaran: PembayaranItem[];
  peringatanJatuhTempo: DueDateAlertItem[];
  notifikasi: WargaNotificationItem[];
  jumlahNotifikasiBelumDibaca: number;
  autodebet?: {
    settings: AutodebetSettings | null;
    riwayat: AutodebetHistoryItem[];
  };
}

export interface WargaAccountItem {
  id: number;
  rumah_id: number;
  username: string;
  nama_pemilik: string;
  nomor_telepon: string;
  email?: string | null;
  status_aktif: number;
  created_at: string;
  blok: string;
  nomor_rumah: string;
  tipe_rumah: string;
  nominal_ipl_khusus: number | null;
  status_huni: string;
  jumlah_tunggakan: number;
  total_tunggakan: number;
}

export interface MonthlyRevenuePoint {
  bulan: number;
  label: string;
  pendapatan: number;
  tunggakan: number;
  jumlahLunas: number;
  jumlahBelumBayar: number;
}

export interface BlokParticipationItem {
  blok: string;
  totalRumah: number;
  totalTagihan: number;
  jumlahLunas: number;
  jumlahMenunggu: number;
  jumlahBelumBayar: number;
  nominalTagihan: number;
  nominalTerkumpul: number;
  persentasePartisipasi: number;
  persentaseKontribusi: number;
}

export interface AdminOverviewData {
  periode: { bulan: number; tahun: number };
  metrics: {
    totalRumah: number;
    totalWarga: number;
    menungguVerifikasi: number;
    nominalMenungguVerifikasi: number;
    permintaanReset: number;
    pemasukanBulanIni: number;
    totalPemasukanKeseluruhan: number;
    tunggakanAktif: number;
  };
  siklusTagihanAktif: {
    bulan: number;
    tahun: number;
    totalRumah: number;
    tagihanDiterbitkan: number;
    jumlahLunas: number;
    jumlahMenunggu: number;
    jumlahBelumBayar: number;
    totalNominalTagihan: number;
    totalNominalTerkumpul: number;
    persentaseLunas: number;
    statusSiklus: 'BELUM_DITERBITKAN' | 'BERJALAN' | 'TUNTAS';
  };
  partisipasiBlok: {
    scope: 'bulan_ini' | 'tahun_ini' | 'semua';
    bulan: number;
    tahun: number;
    totalLunasSemuaBlok: number;
    totalTagihanSemuaBlok: number;
    persentaseRataRata: number;
    items: BlokParticipationItem[];
  };
  trenPendapatan: {
    tahun: number;
    tahunTersedia: number[];
    bulanan: MonthlyRevenuePoint[];
  };
  antreanVerifikasi: PembayaranItem[];
  riwayatTerbaru: Array<{
    id: number;
    keputusan: 'DITERIMA' | 'DITOLAK';
    alasan: string | null;
    admin_username: string;
    created_at: string;
    bulan: number;
    tahun: number;
    jumlah_bayar: number;
    blok: string;
    nomor_rumah: string;
    nama_pemilik: string;
  }>;
}

export interface LaporanData {
  filter: {
    tahun: number;
    bulan: number | 'SEMUA';
    blok: string;
    tanggalMulai: string;
    tanggalSelesai: string;
  };
  blocks: string[];
  ringkasan: {
    totalPemasukan: number;
    totalTunggakan: number;
    totalTagihanNilai: number;
    jumlahLunas: number;
    jumlahBelumBayar: number;
    persentaseLunas: number;
  };
  grafikBulanan: Array<{
    bulan: number;
    label: string;
    pemasukan: number;
    tunggakan: number;
    jumlahLunas: number;
    jumlahBelumBayar: number;
  }>;
  laporanPerBlok: Array<{
    blok: string;
    totalTagihan: number;
    lunas: number;
    belumBayar: number;
    totalPemasukan: number;
    totalTunggakan: number;
  }>;
  daftarSudahBayar: Array<{
    id: number;
    rumah_id: number;
    bulan: number;
    tahun: number;
    nominal: number;
    jatuh_tempo: string;
    status: TagihanStatus;
    blok: string;
    nomor_rumah: string;
    nama_pemilik: string | null;
    nomor_telepon: string | null;
    jumlah_bayar: number | null;
    tanggal_transfer: string | null;
    metode_pembayaran: string | null;
  }>;
  daftarBelumBayar: Array<{
    id: number;
    rumah_id: number;
    bulan: number;
    tahun: number;
    nominal: number;
    jatuh_tempo: string;
    status: TagihanStatus;
    blok: string;
    nomor_rumah: string;
    nama_pemilik: string | null;
    nomor_telepon: string | null;
  }>;
}

export interface ResetRequestItem {
  id: number;
  username: string;
  nama_pelapor: string;
  blok_rumah: string;
  nomor_telepon: string;
  catatan: string | null;
  status: 'MENUNGGU' | 'SELESAI';
  created_at: string;
  resolved_at: string | null;
}

export type ReminderChannel = 'whatsapp' | 'email' | 'keduanya';

export interface ReminderChannelStatus {
  whatsappConfigured: boolean;
  emailConfigured: boolean;
  whatsappProviderHost: string;
}

export interface ReminderSettings {
  id: number;
  aktif_otomatis: number;
  hari_sebelum_jatuh_tempo: number;
  jam_kirim: string;
  saluran_default: ReminderChannel;
  template_pesan: string;
  terakhir_dijalankan_tanggal: string | null;
  updated_at: string;
}

export interface ReminderTargetBill {
  tagihan_id: number;
  rumah_id: number;
  warga_id: number | null;
  bulan: number;
  tahun: number;
  nominal: number;
  jatuh_tempo: string;
  status: TagihanStatus;
  blok: string;
  nomor_rumah: string;
  nama_pemilik: string | null;
  nomor_telepon: string | null;
  email: string | null;
  selisihHari: number;
  pesan_preview: string;
}

export interface ReminderHistoryItem {
  id: number;
  tagihan_id: number;
  rumah_id: number;
  warga_id: number | null;
  saluran: 'whatsapp' | 'email';
  tujuan: string;
  pesan: string;
  status: 'TERKIRIM' | 'GAGAL';
  respon_api: string | null;
  dipicu_oleh: 'OTOMATIS' | 'MANUAL';
  created_at: string;
  blok: string;
  nomor_rumah: string;
  nama_pemilik: string | null;
  bulan: number;
  tahun: number;
}

export interface AdminReminderData {
  channelStatus: ReminderChannelStatus;
  settings: ReminderSettings;
  targetTagihan: ReminderTargetBill[];
  riwayat: ReminderHistoryItem[];
}

export type PengumumanKategori =
  | 'Umum'
  | 'Kerja Bakti'
  | 'Perbaikan'
  | 'Keamanan'
  | 'Penting';

export interface PengumumanItem {
  id: number;
  judul: string;
  isi: string;
  kategori: PengumumanKategori;
  admin_username: string;
  aktif: number;
  created_at: string;
  total_penerima: number;
  jumlah_dibaca: number;
}

export type SopKategori =
  | 'Penagihan Bulanan'
  | 'Verifikasi Pembayaran'
  | 'Data Warga & Akun'
  | 'Pengingat & Komunikasi'
  | 'Laporan & Arsip'
  | 'Operasional Umum';

export interface SopItem {
  id: number;
  judul: string;
  kategori: SopKategori;
  ringkasan: string;
  langkah_sop: string;
  is_pinned: number;
  urutan: number;
  admin_username: string;
  created_at: string;
  updated_at: string;
}

