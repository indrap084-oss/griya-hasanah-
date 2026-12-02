import { useEffect, useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  Landmark,
  Loader2,
  Play,
  Repeat,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import {
  apiRequest,
  formatRupiah,
  formatTanggalIndo,
  getNamaBulan,
} from '../lib/format';
import type {
  AutodebetHistoryItem,
  AutodebetSettings,
  HousingSettings,
  TagihanItem,
} from '../types';

const BANK_OPTIONS = [
  'Bank BCA',
  'Bank Mandiri',
  'Bank BNI',
  'Bank BRI',
  'Bank Syariah Indonesia (BSI)',
  'CIMB Niaga',
  'Bank Permata',
  'Bank Danamon',
  'Bank BTN',
];

interface WargaAutodebetViewProps {
  token: string;
  profil: {
    nama_pemilik: string;
    blok: string;
    nomor_rumah: string;
    nominal_bulanan: number;
  };
  housingSettings: HousingSettings;
  tagihanBulanIni: TagihanItem | null;
  currentPeriod: { bulan: number; tahun: number };
  initialAutodebet?: {
    settings: AutodebetSettings | null;
    riwayat: AutodebetHistoryItem[];
  };
  onUpdated: () => Promise<void>;
}

export function WargaAutodebetView({
  token,
  profil,
  housingSettings,
  tagihanBulanIni,
  currentPeriod,
  initialAutodebet,
  onUpdated,
}: WargaAutodebetViewProps) {
  const savedSettings = initialAutodebet?.settings ?? null;
  const riwayat = initialAutodebet?.riwayat ?? [];

  const initialBank = savedSettings?.nama_bank || 'Bank BCA';
  const isPresetBank = BANK_OPTIONS.includes(initialBank);

  const [aktif, setAktif] = useState<boolean>(savedSettings?.aktif === 1);
  const [selectedBankOption, setSelectedBankOption] = useState<string>(
    isPresetBank ? initialBank : 'Lainnya'
  );
  const [customBankName, setCustomBankName] = useState<string>(
    isPresetBank ? '' : initialBank
  );
  const [nomorRekening, setNomorRekening] = useState<string>(
    savedSettings?.nomor_rekening || ''
  );
  const [namaPemilikRekening, setNamaPemilikRekening] = useState<string>(
    savedSettings?.nama_pemilik_rekening || profil.nama_pemilik
  );
  const [tanggalDebet, setTanggalDebet] = useState<number>(
    savedSettings?.tanggal_debet ?? 5
  );
  const [batasMaksimal, setBatasMaksimal] = useState<string>(
    savedSettings?.batas_maksimal_nominal
      ? String(savedSettings.batas_maksimal_nominal)
      : ''
  );
  const [persetujuanMandat, setPersetujuanMandat] = useState<boolean>(
    savedSettings?.persetujuan_mandat === 1
  );

  const [saving, setSaving] = useState(false);
  const [runningManual, setRunningManual] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);

  useEffect(() => {
    if (!savedSettings) return;
    const bankVal = savedSettings.nama_bank || 'Bank BCA';
    const matchesPreset = BANK_OPTIONS.includes(bankVal);
    setAktif(savedSettings.aktif === 1);
    setSelectedBankOption(matchesPreset ? bankVal : 'Lainnya');
    setCustomBankName(matchesPreset ? '' : bankVal);
    setNomorRekening(savedSettings.nomor_rekening);
    setNamaPemilikRekening(savedSettings.nama_pemilik_rekening);
    setTanggalDebet(savedSettings.tanggal_debet);
    setBatasMaksimal(
      savedSettings.batas_maksimal_nominal
        ? String(savedSettings.batas_maksimal_nominal)
        : ''
    );
    setPersetujuanMandat(savedSettings.persetujuan_mandat === 1);
  }, [savedSettings]);

  const effectiveBankName =
    selectedBankOption === 'Lainnya' ? customBankName.trim() : selectedBankOption;

  const canRunNow =
    savedSettings?.aktif === 1 &&
    savedSettings?.persetujuan_mandat === 1 &&
    tagihanBulanIni !== null &&
    (tagihanBulanIni.status === 'BELUM_BAYAR' || tagihanBulanIni.status === 'DITOLAK');

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    setFormSuccess(null);

    if (!effectiveBankName || effectiveBankName.length < 2) {
      setFormError('Pilih atau masukkan nama bank sumber dana.');
      return;
    }
    const cleanRek = nomorRekening.replace(/[\s-]+/g, '');
    if (!/^[0-9]{6,22}$/.test(cleanRek)) {
      setFormError('Nomor rekening sumber harus berisi 6 hingga 22 digit angka.');
      return;
    }
    if (!namaPemilikRekening.trim() || namaPemilikRekening.trim().length < 2) {
      setFormError('Nama pemilik rekening wajib diisi.');
      return;
    }
    if (aktif && !persetujuanMandat) {
      setFormError(
        'Silakan centang persetujuan mandat autodebet sebelum mengaktifkan pembayaran otomatis.'
      );
      return;
    }

    setSaving(true);
    try {
      const res = await apiRequest<{ message: string }>(
        '/api/warga/autodebet',
        {
          method: 'PUT',
          body: JSON.stringify({
            aktif,
            namaBank: effectiveBankName,
            nomorRekening: cleanRek,
            namaPemilikRekening: namaPemilikRekening.trim(),
            tanggalDebet,
            batasMaksimalNominal: batasMaksimal.trim() ? Number(batasMaksimal) : null,
            persetujuanMandat,
          }),
        },
        token
      );
      setFormSuccess(res.message);
      await onUpdated();
    } catch (err: unknown) {
      setFormError(
        err instanceof Error ? err.message : 'Gagal menyimpan pengaturan autodebet.'
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleRunNow() {
    setFormError(null);
    setFormSuccess(null);
    setRunningManual(true);
    try {
      const res = await apiRequest<{ message: string; status: string }>(
        '/api/warga/autodebet/jalankan',
        { method: 'POST' },
        token
      );
      setFormSuccess(res.message);
      await onUpdated();
    } catch (err: unknown) {
      setFormError(
        err instanceof Error ? err.message : 'Gagal memproses autodebet bulan ini.'
      );
    } finally {
      setRunningManual(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Status & Summary Banner */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div
              className={`p-2.5 rounded-lg shrink-0 ${
                savedSettings?.aktif === 1
                  ? 'bg-emerald-50 dark:bg-emerald-950/60 text-[#15803D] dark:text-emerald-400'
                  : 'bg-slate-100 dark:bg-slate-800 text-[#0F294A] dark:text-sky-400'
              }`}
            >
              <Repeat className="w-5 h-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  Autodebet Bulanan (Transfer Bank)
                </h2>
                <span
                  className={`px-2 py-0.5 text-[11px] font-semibold rounded-md border ${
                    savedSettings?.aktif === 1
                      ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  {savedSettings?.aktif === 1 ? 'Aktif' : 'Nonaktif'}
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-2xl leading-relaxed">
                Otomatiskan pengajuan pembayaran tagihan IPL setiap bulan via metode{' '}
                <strong className="text-slate-700 dark:text-slate-200">Transfer Bank</strong> ke rekening{' '}
                <span className="font-medium text-slate-700 dark:text-slate-200">
                  {housingSettings.nama_bank} ({housingSettings.nomor_rekening})
                </span>{' '}
                a.n. {housingSettings.atas_nama_rekening} sesuai jadwal pilihan Anda.
              </p>
            </div>
          </div>

          {canRunNow && (
            <button
              type="button"
              disabled={runningManual}
              onClick={handleRunNow}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#15803D] hover:bg-[#166534] dark:bg-emerald-700 dark:hover:bg-emerald-600 rounded-lg transition-colors disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              {runningManual ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Play className="w-3.5 h-3.5" />
              )}
              Proses Autodebet {getNamaBulan(currentPeriod.bulan)} Sekarang
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs">
          <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60">
            <p className="text-slate-500 dark:text-slate-400">Rekening Sumber Terdaftar</p>
            <p className="font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
              {savedSettings
                ? `${savedSettings.nama_bank} · ${savedSettings.nomor_rekening_masked}`
                : 'Belum diatur'}
            </p>
          </div>
          <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60">
            <p className="text-slate-500 dark:text-slate-400">Jadwal Pendebetan</p>
            <p className="font-semibold text-slate-900 dark:text-slate-100 mt-0.5 tabular-nums">
              {savedSettings
                ? `Setiap tanggal ${savedSettings.tanggal_debet} per bulan`
                : 'Belum diatur'}
            </p>
          </div>
          <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60">
            <p className="text-slate-500 dark:text-slate-400">Tarif IPL & Batas Maksimal</p>
            <p className="font-semibold text-slate-900 dark:text-slate-100 mt-0.5 font-mono tabular-nums">
              {formatRupiah(profil.nominal_bulanan)}
              {savedSettings?.batas_maksimal_nominal
                ? ` (Maks. ${formatRupiah(savedSettings.batas_maksimal_nominal)})`
                : ' (Tanpa batas)'}
            </p>
          </div>
        </div>
      </section>

      {/* Autodebit Configuration Form */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 max-w-3xl">
        <div className="mb-5 pb-4 border-b border-slate-200 dark:border-slate-800 flex items-center gap-2.5">
          <Landmark className="w-5 h-5 text-[#0F294A] dark:text-sky-400 shrink-0" />
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Pengaturan Mandat & Rekening Autodebet
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Unit rumah: Blok {profil.blok} No. {profil.nomor_rumah} · Pemilik: {profil.nama_pemilik}
            </p>
          </div>
        </div>

        {formError && (
          <div className="mb-4 p-3.5 text-xs text-rose-800 dark:text-rose-200 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 rounded-lg">
            {formError}
          </div>
        )}
        {formSuccess && (
          <div className="mb-4 p-3.5 text-xs text-emerald-800 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 rounded-lg">
            {formSuccess}
          </div>
        )}

        <form onSubmit={handleSave} className="space-y-4">
          {/* Enable Switch */}
          <div className="flex items-center justify-between gap-4 p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
            <div>
              <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Aktifkan Autodebet Bulanan
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Sistem otomatis mencatat pembayaran Transfer Bank setiap bulan pada tanggal yang dipilih.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={aktif}
              aria-label="Aktifkan Autodebet Bulanan"
              onClick={() => setAktif((prev) => !prev)}
              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                aktif ? 'bg-[#15803D]' : 'bg-slate-300 dark:bg-slate-600'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                  aktif ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Bank Sumber Dana
              </label>
              <select
                value={selectedBankOption}
                onChange={(e) => setSelectedBankOption(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F294A] dark:focus:ring-sky-500"
              >
                {BANK_OPTIONS.map((bank) => (
                  <option key={bank} value={bank}>
                    {bank}
                  </option>
                ))}
                <option value="Lainnya">Bank Lainnya...</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Nomor Rekening Sumber
              </label>
              <input
                type="text"
                inputMode="numeric"
                required
                value={nomorRekening}
                onChange={(e) => setNomorRekening(e.target.value)}
                placeholder="Contoh: 8801234567"
                className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F294A] dark:focus:ring-sky-500"
              />
            </div>
          </div>

          {selectedBankOption === 'Lainnya' && (
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Nama Bank Lainnya
              </label>
              <input
                type="text"
                required
                value={customBankName}
                onChange={(e) => setCustomBankName(e.target.value)}
                placeholder="Masukkan nama bank (mis. Bank Jago / OCBC)"
                className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F294A] dark:focus:ring-sky-500"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Nama Pemilik Rekening (Sesuai Buku Tabungan)
            </label>
            <input
              type="text"
              required
              value={namaPemilikRekening}
              onChange={(e) => setNamaPemilikRekening(e.target.value)}
              placeholder="Nama lengkap pemilik rekening"
              className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F294A] dark:focus:ring-sky-500"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Tanggal Pendebetan Bulanan
              </label>
              <select
                value={tanggalDebet}
                onChange={(e) => setTanggalDebet(Number(e.target.value))}
                className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F294A] dark:focus:ring-sky-500"
              >
                {Array.from({ length: 28 }, (_, idx) => idx + 1).map((day) => (
                  <option key={day} value={day}>
                    Setiap Tanggal {day}
                    {day <= 10 ? ' (Disarankan — sebelum jatuh tempo)' : ''}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Batas Maksimal Nominal per Bulan (Opsional)
              </label>
              <input
                type="number"
                min={10000}
                step={5000}
                value={batasMaksimal}
                onChange={(e) => setBatasMaksimal(e.target.value)}
                placeholder={`Contoh: ${profil.nominal_bulanan + 50000}`}
                className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F294A] dark:focus:ring-sky-500"
              />
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                Autodebet otomatis ditahan jika tagihan melebihi batas ini. Kosongkan jika tanpa batas.
              </p>
            </div>
          </div>

          <label className="flex items-start gap-2.5 p-3.5 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={persetujuanMandat}
              onChange={(e) => setPersetujuanMandat(e.target.checked)}
              className="mt-0.5 rounded border-slate-300 dark:border-slate-600"
            />
            <span className="leading-relaxed">
              Saya menyetujui kuasa autodebet bulanan untuk unit{' '}
              <strong>
                Blok {profil.blok} No. {profil.nomor_rumah}
              </strong>{' '}
              agar pembayaran IPL otomatis diproses menggunakan metode{' '}
              <strong>Transfer Bank</strong> ke rekening {housingSettings.nama_bank} (
              {housingSettings.nomor_rekening}) setiap tanggal {tanggalDebet} dan diteruskan ke verifikasi pengurus.
            </span>
          </label>

          <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
              <ShieldCheck className="w-4 h-4 text-[#15803D] dark:text-emerald-400 shrink-0" />
              <span>Dapat diubah atau dinonaktifkan kapan saja.</span>
            </div>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#0F294A] hover:bg-[#163864] dark:bg-sky-700 dark:hover:bg-sky-600 rounded-lg transition-colors disabled:opacity-60"
            >
              {saving && <Loader2 className="w-4 h-4 animate-spin" />}
              Simpan Pengaturan Autodebet
            </button>
          </div>
        </form>
      </section>

      {/* Execution History */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Riwayat Eksekusi Autodebet
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Catatan pemrosesan pembayaran otomatis bulanan maupun eksekusi langsung untuk unit Anda.
          </p>
        </div>

        {riwayat.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
            Belum ada riwayat eksekusi autodebet untuk rumah Anda.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-600 dark:text-slate-300">
                  <th className="py-3 px-4">Waktu</th>
                  <th className="py-3 px-4">Periode</th>
                  <th className="py-3 px-4">Rekening Sumber</th>
                  <th className="py-3 px-4 text-right">Nominal</th>
                  <th className="py-3 px-4">Pemicu</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Keterangan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-xs">
                {riwayat.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="py-3 px-4 text-slate-600 dark:text-slate-300 tabular-nums whitespace-nowrap">
                      {formatTanggalIndo(item.created_at)}
                    </td>
                    <td className="py-3 px-4 font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                      {getNamaBulan(item.bulan)} {item.tahun}
                    </td>
                    <td className="py-3 px-4 text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      {item.nama_bank} · <span className="font-mono">{item.nomor_rekening_masked}</span>
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums whitespace-nowrap">
                      {formatRupiah(item.nominal)}
                    </td>
                    <td className="py-3 px-4 text-slate-600 dark:text-slate-400 whitespace-nowrap">
                      {item.dipicu_oleh === 'OTOMATIS' ? 'Otomatis' : 'Manual'}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border font-medium ${
                          item.status === 'BERHASIL'
                            ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                            : item.status === 'GAGAL'
                              ? 'bg-rose-50 dark:bg-rose-950/60 text-rose-800 dark:text-rose-300 border-rose-200 dark:border-rose-800'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        {item.status === 'BERHASIL' ? (
                          <CheckCircle2 className="w-3 h-3" />
                        ) : item.status === 'GAGAL' ? (
                          <XCircle className="w-3 h-3" />
                        ) : null}
                        {item.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-slate-600 dark:text-slate-400 max-w-sm">
                      {item.keterangan}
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
