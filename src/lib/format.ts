export const NAMA_BULAN = [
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

export function getNamaBulan(bulan: number): string {
  return NAMA_BULAN[bulan - 1] ?? `Bulan ${bulan}`;
}

export function formatRupiah(amount: number | null | undefined): string {
  const num = typeof amount === 'number' && Number.isFinite(amount) ? amount : 0;
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(num);
}

export function formatTanggalIndo(dateStr: string | null | undefined): string {
  if (!dateStr) return '-';
  const normalized = dateStr.includes('T') ? dateStr : `${dateStr}T00:00:00`;
  const d = new Date(normalized);
  if (Number.isNaN(d.getTime())) return dateStr;
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(d);
}

export function formatStatusLabel(status: string): string {
  switch (status) {
    case 'LUNAS':
      return 'Lunas';
    case 'MENUNGGU_VERIFIKASI':
      return 'Menunggu Verifikasi';
    case 'DITOLAK':
      return 'Ditolak';
    case 'BELUM_BAYAR':
    default:
      return 'Belum Bayar';
  }
}

export async function apiRequest<T>(
  url: string,
  options: RequestInit = {},
  token?: string | null
): Promise<T> {
  const headers = new Headers(options.headers);
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  if (!(options.body instanceof FormData) && options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(url, {
    ...options,
    headers,
  });

  const contentType = res.headers.get('content-type') || '';
  if (!res.ok) {
    if (contentType.includes('application/json')) {
      const errJson = (await res.json()) as { error?: string };
      throw new Error(errJson.error || `Permintaan gagal (${res.status})`);
    }
    throw new Error(`Permintaan gagal (${res.status})`);
  }

  return (await res.json()) as T;
}
