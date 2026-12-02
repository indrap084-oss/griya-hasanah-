import { useMemo, useState } from 'react';
import {
  addMonths,
  addYears,
  differenceInCalendarDays,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  isSameMonth,
  isToday,
  isValid,
  parseISO,
  setMonth,
  startOfDay,
  startOfMonth,
  startOfWeek,
  subMonths,
  subYears,
} from 'date-fns';
import { id as idLocale } from 'date-fns/locale';
import {
  AlertCircle,
  Calendar as CalendarIcon,
  CalendarClock,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Eye,
  Receipt,
  Upload,
  XCircle,
} from 'lucide-react';
import { formatRupiah, getNamaBulan } from '../lib/format';
import type { PembayaranItem, TagihanItem, TagihanStatus } from '../types';
import { StatusTag } from './StatusTag';

interface WargaPaymentCalendarProps {
  tagihanList: TagihanItem[];
  riwayatPembayaran: PembayaranItem[];
  currentPeriod: { bulan: number; tahun: number };
  onSelectPeriodToPay: (bulan: number, tahun: number, nominal: number) => void;
  onViewProof: (proof: { id: number; name: string; mime: string }) => void;
}

function safeParseDateKey(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim().slice(0, 10);
  const parsed = parseISO(trimmed);
  if (!isValid(parsed)) return null;
  return format(parsed, 'yyyy-MM-dd');
}

function getMonthTileStyle(status: TagihanStatus | null, isActiveMonth: boolean) {
  const activeRing = isActiveMonth
    ? 'ring-2 ring-[#0F294A] dark:ring-sky-400 ring-offset-1 dark:ring-offset-slate-900'
    : '';

  if (status === 'LUNAS') {
    return `bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800/80 text-emerald-900 dark:text-emerald-200 ${activeRing}`;
  }
  if (status === 'MENUNGGU_VERIFIKASI') {
    return `bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800/80 text-amber-900 dark:text-amber-200 ${activeRing}`;
  }
  if (status === 'DITOLAK') {
    return `bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800/80 text-rose-900 dark:text-rose-200 ${activeRing}`;
  }
  if (status === 'BELUM_BAYAR') {
    return `bg-sky-50 dark:bg-sky-950/40 border-sky-200 dark:border-sky-800/80 text-sky-900 dark:text-sky-200 ${activeRing}`;
  }
  return `bg-slate-50 dark:bg-slate-800/50 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 ${activeRing}`;
}

export function WargaPaymentCalendar({
  tagihanList,
  riwayatPembayaran,
  currentPeriod,
  onSelectPeriodToPay,
  onViewProof,
}: WargaPaymentCalendarProps) {
  const [currentMonth, setCurrentMonth] = useState<Date>(() =>
    startOfMonth(new Date(currentPeriod.tahun, currentPeriod.bulan - 1, 1))
  );
  const [selectedDate, setSelectedDate] = useState<Date>(() => startOfDay(new Date()));

  const viewedYear = currentMonth.getFullYear();
  const viewedMonthNum = currentMonth.getMonth() + 1;
  const today = startOfDay(new Date());

  // Map tagihan by due date (YYYY-MM-DD) and by period (YYYY-M)
  const { dueByDateKey, tagihanByPeriodKey } = useMemo(() => {
    const byDate = new Map<string, TagihanItem[]>();
    const byPeriod = new Map<string, TagihanItem>();

    for (const item of tagihanList) {
      byPeriod.set(`${item.tahun}-${item.bulan}`, item);
      const dateKey = safeParseDateKey(item.jatuh_tempo);
      if (dateKey) {
        const existing = byDate.get(dateKey) ?? [];
        existing.push(item);
        byDate.set(dateKey, existing);
      }
    }

    return { dueByDateKey: byDate, tagihanByPeriodKey: byPeriod };
  }, [tagihanList]);

  // Map payments by transfer date (YYYY-MM-DD) and by period (YYYY-M)
  const { paymentsByDateKey, paymentsByPeriodKey } = useMemo(() => {
    const byDate = new Map<string, PembayaranItem[]>();
    const byPeriod = new Map<string, PembayaranItem[]>();

    for (const item of riwayatPembayaran) {
      const periodKey = `${item.tahun}-${item.bulan}`;
      const periodList = byPeriod.get(periodKey) ?? [];
      periodList.push(item);
      byPeriod.set(periodKey, periodList);

      const dateKey = safeParseDateKey(item.tanggal_transfer);
      if (dateKey) {
        const dateList = byDate.get(dateKey) ?? [];
        dateList.push(item);
        byDate.set(dateKey, dateList);
      }
    }

    return { paymentsByDateKey: byDate, paymentsByPeriodKey: byPeriod };
  }, [riwayatPembayaran]);

  // Calendar grid days (Monday start)
  const calendarDays = useMemo(() => {
    const monthStart = startOfMonth(currentMonth);
    const monthEnd = endOfMonth(currentMonth);
    const gridStart = startOfWeek(monthStart, { weekStartsOn: 1 });
    const gridEnd = endOfWeek(monthEnd, { weekStartsOn: 1 });
    return eachDayOfInterval({ start: gridStart, end: gridEnd });
  }, [currentMonth]);

  // Weekday headers from Monday to Sunday using date-fns
  const weekdayLabels = useMemo(() => {
    const weekStart = startOfWeek(new Date(), { weekStartsOn: 1 });
    const weekEnd = endOfWeek(weekStart, { weekStartsOn: 1 });
    return eachDayOfInterval({ start: weekStart, end: weekEnd }).map((day) =>
      format(day, 'EEE', { locale: idLocale })
    );
  }, []);

  // 12-month strip for the viewed year
  const monthlyStrip = useMemo(() => {
    return Array.from({ length: 12 }, (_, idx) => {
      const monthDate = new Date(viewedYear, idx, 1);
      const bulanNum = idx + 1;
      const tagihan = tagihanByPeriodKey.get(`${viewedYear}-${bulanNum}`) ?? null;
      const payments = paymentsByPeriodKey.get(`${viewedYear}-${bulanNum}`) ?? [];
      return {
        idx,
        bulanNum,
        monthDate,
        shortLabel: format(monthDate, 'MMM', { locale: idLocale }),
        tagihan,
        payments,
      };
    });
  }, [viewedYear, tagihanByPeriodKey, paymentsByPeriodKey]);

  const selectedDateKey = format(selectedDate, 'yyyy-MM-dd');
  const selectedDueItems = dueByDateKey.get(selectedDateKey) ?? [];
  const selectedPayments = paymentsByDateKey.get(selectedDateKey) ?? [];

  const viewedTagihan = tagihanByPeriodKey.get(`${viewedYear}-${viewedMonthNum}`) ?? null;
  const viewedMonthPayments = paymentsByPeriodKey.get(`${viewedYear}-${viewedMonthNum}`) ?? [];

  function handleJumpToMonth(monthIndex: number) {
    const targetMonth = startOfMonth(setMonth(currentMonth, monthIndex));
    setCurrentMonth(targetMonth);
    const targetTagihan = tagihanByPeriodKey.get(`${viewedYear}-${monthIndex + 1}`);
    if (targetTagihan) {
      const parsedDue = parseISO(targetTagihan.jatuh_tempo.slice(0, 10));
      if (isValid(parsedDue) && isSameMonth(parsedDue, targetMonth)) {
        setSelectedDate(startOfDay(parsedDue));
        return;
      }
    }
    setSelectedDate(targetMonth);
  }

  function handleGoToday() {
    const now = startOfDay(new Date());
    setCurrentMonth(startOfMonth(now));
    setSelectedDate(now);
  }

  function handleJumpToDueDate(tagihan: TagihanItem) {
    const parsedDue = parseISO(tagihan.jatuh_tempo.slice(0, 10));
    if (!isValid(parsedDue)) return;
    setCurrentMonth(startOfMonth(parsedDue));
    setSelectedDate(startOfDay(parsedDue));
  }

  return (
    <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
      {/* Section Header */}
      <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-lg bg-[#0F294A]/10 dark:bg-sky-950/60 text-[#0F294A] dark:text-sky-300 flex items-center justify-center shrink-0 mt-0.5">
            <CalendarIcon className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Kalender Riwayat Pembayaran &amp; Jatuh Tempo
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Pantau status pembayaran IPL tiap bulan, tanggal jatuh tempo, serta tanggal transfer Anda.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={handleGoToday}
            className="px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 rounded-lg transition-colors"
          >
            Hari Ini
          </button>
          <div className="inline-flex items-center border border-slate-200 dark:border-slate-700 rounded-lg overflow-hidden bg-white dark:bg-slate-800">
            <button
              type="button"
              onClick={() => setCurrentMonth((prev) => startOfMonth(subYears(prev, 1)))}
              aria-label="Tahun sebelumnya"
              className="px-2 py-1.5 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <span className="px-2.5 text-xs font-semibold text-slate-800 dark:text-slate-100 tabular-nums">
              {viewedYear}
            </span>
            <button
              type="button"
              onClick={() => setCurrentMonth((prev) => startOfMonth(addYears(prev, 1)))}
              aria-label="Tahun berikutnya"
              className="px-2 py-1.5 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* 12-Month Payment History Strip */}
      <div className="px-5 py-3.5 bg-slate-50/70 dark:bg-slate-950/40 border-b border-slate-200 dark:border-slate-800">
        <div className="flex items-center justify-between mb-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Riwayat Tagihan Tahun {viewedYear}
          </span>
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            Klik bulan untuk membuka kalender periode tersebut
          </span>
        </div>
        <div className="grid grid-cols-4 sm:grid-cols-6 lg:grid-cols-12 gap-2">
          {monthlyStrip.map((m) => {
            const isActiveMonth = m.bulanNum === viewedMonthNum;
            const status = m.tagihan?.status ?? null;
            return (
              <button
                key={m.bulanNum}
                type="button"
                onClick={() => handleJumpToMonth(m.idx)}
                className={`p-2 rounded-lg border text-left transition-all hover:opacity-95 ${getMonthTileStyle(
                  status,
                  isActiveMonth
                )}`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-semibold">{m.shortLabel}</span>
                  {status === 'LUNAS' && (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  )}
                  {status === 'MENUNGGU_VERIFIKASI' && (
                    <Clock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                  )}
                  {status === 'DITOLAK' && (
                    <XCircle className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400 shrink-0" />
                  )}
                  {status === 'BELUM_BAYAR' && (
                    <AlertCircle className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0" />
                  )}
                </div>
                <p className="text-[10px] mt-1 truncate opacity-90">
                  {status === 'LUNAS'
                    ? 'Lunas'
                    : status === 'MENUNGGU_VERIFIKASI'
                      ? 'Verifikasi'
                      : status === 'DITOLAK'
                        ? 'Ditolak'
                        : status === 'BELUM_BAYAR'
                          ? 'Belum Bayar'
                          : 'Belum Terbit'}
                </p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Calendar + Detail Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 dark:divide-slate-800">
        {/* Left: Interactive Monthly Grid */}
        <div className="lg:col-span-7 p-4 sm:p-5">
          {/* Month Navigation Header */}
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100 capitalize">
              {format(currentMonth, 'MMMM yyyy', { locale: idLocale })}
            </h3>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setCurrentMonth((prev) => startOfMonth(subMonths(prev, 1)))}
                aria-label="Bulan sebelumnya"
                className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setCurrentMonth((prev) => startOfMonth(addMonths(prev, 1)))}
                aria-label="Bulan berikutnya"
                className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Weekday Row */}
          <div className="grid grid-cols-7 gap-1 mb-1.5">
            {weekdayLabels.map((label) => (
              <div
                key={label}
                className="text-center text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 py-1.5"
              >
                {label}
              </div>
            ))}
          </div>

          {/* Day Cells */}
          <div className="grid grid-cols-7 gap-1">
            {calendarDays.map((day) => {
              const dateKey = format(day, 'yyyy-MM-dd');
              const inCurrentMonth = isSameMonth(day, currentMonth);
              const isSelected = isSameDay(day, selectedDate);
              const dayIsToday = isToday(day);
              const dueItems = dueByDateKey.get(dateKey) ?? [];
              const dayPayments = paymentsByDateKey.get(dateKey) ?? [];

              const hasDue = dueItems.length > 0;
              const hasLunasPayment = dayPayments.some((p) => p.status === 'LUNAS');
              const hasPendingPayment = dayPayments.some(
                (p) => p.status === 'MENUNGGU_VERIFIKASI'
              );
              const hasRejectedPayment = dayPayments.some((p) => p.status === 'DITOLAK');

              // Due status styling
              const primaryDue = dueItems[0];
              const isOverdueDue =
                primaryDue &&
                primaryDue.status !== 'LUNAS' &&
                differenceInCalendarDays(startOfDay(day), today) < 0;

              let dueBadgeClasses = '';
              if (primaryDue) {
                if (primaryDue.status === 'LUNAS') {
                  dueBadgeClasses =
                    'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/70 dark:text-emerald-200';
                } else if (primaryDue.status === 'DITOLAK' || isOverdueDue) {
                  dueBadgeClasses =
                    'bg-rose-100 text-rose-800 dark:bg-rose-900/70 dark:text-rose-200';
                } else if (primaryDue.status === 'MENUNGGU_VERIFIKASI') {
                  dueBadgeClasses =
                    'bg-amber-100 text-amber-800 dark:bg-amber-900/70 dark:text-amber-200';
                } else {
                  dueBadgeClasses =
                    'bg-sky-100 text-sky-800 dark:bg-sky-900/70 dark:text-sky-200';
                }
              }

              return (
                <button
                  key={dateKey}
                  type="button"
                  onClick={() => {
                    setSelectedDate(startOfDay(day));
                    if (!inCurrentMonth) {
                      setCurrentMonth(startOfMonth(day));
                    }
                  }}
                  aria-label={format(day, 'dd MMMM yyyy', { locale: idLocale })}
                  className={`relative min-h-[60px] sm:min-h-[68px] p-1.5 rounded-lg border text-left flex flex-col justify-between transition-all ${
                    isSelected
                      ? 'bg-[#0F294A] text-white border-[#0F294A] dark:bg-sky-900 dark:border-sky-400 shadow-sm'
                      : dayIsToday
                        ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-400 dark:border-emerald-600 text-slate-900 dark:text-slate-100'
                        : hasDue
                          ? 'bg-slate-50/80 dark:bg-slate-800/60 border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800'
                          : inCurrentMonth
                            ? 'bg-white dark:bg-slate-900 border-slate-200/80 dark:border-slate-800 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/70'
                            : 'bg-slate-50/40 dark:bg-slate-950/40 border-transparent text-slate-400 dark:text-slate-600 hover:bg-slate-100/60 dark:hover:bg-slate-900'
                  }`}
                >
                  <div className="flex items-center justify-between w-full">
                    <span
                      className={`text-xs font-semibold tabular-nums ${
                        dayIsToday && !isSelected
                          ? 'text-emerald-700 dark:text-emerald-300'
                          : ''
                      }`}
                    >
                      {format(day, 'd')}
                    </span>

                    {dayIsToday && (
                      <span
                        className={`text-[9px] font-semibold px-1 py-0.2 rounded ${
                          isSelected
                            ? 'bg-white/20 text-white'
                            : 'bg-emerald-600 text-white dark:bg-emerald-500'
                        }`}
                      >
                        Ini
                      </span>
                    )}
                  </div>

                  <div className="flex flex-col gap-1 mt-1">
                    {hasDue && (
                      <span
                        className={`inline-flex items-center justify-center px-1 py-0.5 rounded text-[9px] font-bold leading-none truncate ${
                          isSelected ? 'bg-white/20 text-white' : dueBadgeClasses
                        }`}
                      >
                        Jatuh Tempo
                      </span>
                    )}

                    {dayPayments.length > 0 && (
                      <div className="flex items-center gap-1 flex-wrap">
                        {hasLunasPayment && (
                          <span
                            title="Pembayaran Lunas"
                            className={`w-2 h-2 rounded-full ${
                              isSelected ? 'bg-emerald-300' : 'bg-emerald-600 dark:bg-emerald-400'
                            }`}
                          />
                        )}
                        {hasPendingPayment && (
                          <span
                            title="Menunggu Verifikasi"
                            className={`w-2 h-2 rounded-full ${
                              isSelected ? 'bg-amber-300' : 'bg-amber-500 dark:bg-amber-400'
                            }`}
                          />
                        )}
                        {hasRejectedPayment && (
                          <span
                            title="Pembayaran Ditolak"
                            className={`w-2 h-2 rounded-full ${
                              isSelected ? 'bg-rose-300' : 'bg-rose-600 dark:bg-rose-400'
                            }`}
                          />
                        )}
                        <span
                          className={`text-[9px] font-medium truncate ${
                            isSelected ? 'text-slate-100' : 'text-slate-600 dark:text-slate-400'
                          }`}
                        >
                          Bayar
                        </span>
                      </div>
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Legend */}
          <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-x-4 gap-y-2 text-[11px] text-slate-600 dark:text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-sky-100 dark:bg-sky-900 border border-sky-300 dark:border-sky-700" />
              Jatuh Tempo Tagihan
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-600 dark:bg-emerald-400" />
              Transfer Lunas
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-500 dark:bg-amber-400" />
              Menunggu Verifikasi
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-rose-600 dark:bg-rose-400" />
              Ditolak / Terlambat
            </span>
          </div>
        </div>

        {/* Right: Selected Date & Viewed Month Details */}
        <div className="lg:col-span-5 p-4 sm:p-5 bg-slate-50/50 dark:bg-slate-950/30 space-y-4">
          {/* Selected Date Card */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Detail Tanggal Dipilih
                </p>
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 capitalize mt-0.5">
                  {format(selectedDate, 'EEEE, dd MMMM yyyy', { locale: idLocale })}
                </p>
              </div>
              {isToday(selectedDate) && (
                <span className="px-2 py-0.5 text-[11px] font-semibold rounded-md bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                  Hari Ini
                </span>
              )}
            </div>

            {selectedDueItems.length === 0 && selectedPayments.length === 0 ? (
              <div className="py-5 text-center space-y-2.5">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Tidak ada jadwal jatuh tempo atau catatan pembayaran pada tanggal ini.
                </p>
                {viewedTagihan && (
                  <button
                    type="button"
                    onClick={() => handleJumpToDueDate(viewedTagihan)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#0F294A] dark:text-sky-300 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 rounded-lg transition-colors"
                  >
                    <CalendarClock className="w-3.5 h-3.5" />
                    Lihat Jatuh Tempo {getNamaBulan(viewedTagihan.bulan)} {viewedTagihan.tahun}
                  </button>
                )}
              </div>
            ) : (
              <div className="pt-3 space-y-3">
                {/* Due Items on Selected Date */}
                {selectedDueItems.map((due) => {
                  const parsedDue = parseISO(due.jatuh_tempo.slice(0, 10));
                  const diffDays = isValid(parsedDue)
                    ? differenceInCalendarDays(startOfDay(parsedDue), today)
                    : 0;

                  return (
                    <div
                      key={`due-${due.id}`}
                      className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <span className="text-[11px] font-semibold uppercase tracking-wide text-[#0F294A] dark:text-sky-300 flex items-center gap-1">
                            <CalendarClock className="w-3.5 h-3.5" />
                            Jatuh Tempo Tagihan
                          </span>
                          <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                            {getNamaBulan(due.bulan)} {due.tahun}
                          </p>
                        </div>
                        <StatusTag status={due.status} />
                      </div>

                      <div className="flex items-center justify-between text-xs">
                        <span className="text-slate-500 dark:text-slate-400">Nominal IPL</span>
                        <span className="font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                          {formatRupiah(due.nominal)}
                        </span>
                      </div>

                      {due.status !== 'LUNAS' && (
                        <p
                          className={`text-[11px] font-medium ${
                            diffDays < 0
                              ? 'text-rose-600 dark:text-rose-400'
                              : diffDays <= 3
                                ? 'text-amber-600 dark:text-amber-400'
                                : 'text-slate-600 dark:text-slate-400'
                          }`}
                        >
                          {diffDays < 0
                            ? `Terlambat ${Math.abs(diffDays)} hari dari jatuh tempo`
                            : diffDays === 0
                              ? 'Jatuh tempo tepat hari ini'
                              : `Sisa ${diffDays} hari menuju jatuh tempo`}
                        </p>
                      )}

                      {(due.status === 'BELUM_BAYAR' || due.status === 'DITOLAK') && (
                        <button
                          type="button"
                          onClick={() =>
                            onSelectPeriodToPay(due.bulan, due.tahun, due.nominal)
                          }
                          className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-[#15803D] hover:bg-[#166534] dark:bg-emerald-700 dark:hover:bg-emerald-600 rounded-lg transition-colors"
                        >
                          <Upload className="w-3.5 h-3.5" />
                          {due.status === 'DITOLAK'
                            ? 'Upload Ulang Bukti Bayar'
                            : 'Bayar Periode Ini'}
                        </button>
                      )}
                    </div>
                  );
                })}

                {/* Payments Transferred on Selected Date */}
                {selectedPayments.map((pay) => (
                  <div
                    key={`pay-${pay.id}`}
                    className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="text-[11px] font-semibold uppercase tracking-wide text-emerald-700 dark:text-emerald-400 flex items-center gap-1">
                          <Receipt className="w-3.5 h-3.5" />
                          Tanggal Transfer Pembayaran
                        </span>
                        <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                          Periode {getNamaBulan(pay.bulan)} {pay.tahun}
                        </p>
                      </div>
                      <StatusTag status={pay.status} />
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div>
                        <span className="text-slate-500 dark:text-slate-400 block">Nominal</span>
                        <span className="font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                          {formatRupiah(pay.jumlah_bayar)}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-500 dark:text-slate-400 block">Metode</span>
                        <span className="font-medium text-slate-800 dark:text-slate-200">
                          {pay.metode_pembayaran}
                        </span>
                      </div>
                    </div>

                    {pay.verifikasi_alasan && (
                      <p className="text-[11px] text-slate-600 dark:text-slate-400 bg-slate-50 dark:bg-slate-800/60 p-2 rounded-md">
                        Catatan admin: {pay.verifikasi_alasan}
                      </p>
                    )}

                    {pay.bukti_id && (
                      <button
                        type="button"
                        onClick={() =>
                          onViewProof({
                            id: pay.id,
                            name: pay.nama_file_asli || `Bukti-${pay.id}`,
                            mime: pay.mime_type || 'image/jpeg',
                          })
                        }
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0F294A] dark:text-sky-400 hover:underline"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        Lihat Bukti Transfer
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Summary Card for Currently Viewed Month */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Ringkasan Periode Dilihat
                </p>
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 capitalize mt-0.5">
                  {format(currentMonth, 'MMMM yyyy', { locale: idLocale })}
                </p>
              </div>
              {viewedTagihan && <StatusTag status={viewedTagihan.status} />}
            </div>

            {viewedTagihan ? (
              <>
                <div className="grid grid-cols-2 gap-3 text-xs bg-slate-50 dark:bg-slate-800/50 p-3 rounded-lg">
                  <div>
                    <span className="text-slate-500 dark:text-slate-400 block">Tagihan IPL</span>
                    <span className="font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                      {formatRupiah(viewedTagihan.nominal)}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 dark:text-slate-400 block">Jatuh Tempo</span>
                    <button
                      type="button"
                      onClick={() => handleJumpToDueDate(viewedTagihan)}
                      className="font-medium text-[#0F294A] dark:text-sky-300 hover:underline tabular-nums text-left"
                    >
                      {safeParseDateKey(viewedTagihan.jatuh_tempo)
                        ? format(parseISO(viewedTagihan.jatuh_tempo.slice(0, 10)), 'dd MMM yyyy', {
                            locale: idLocale,
                          })
                        : viewedTagihan.jatuh_tempo}
                    </button>
                  </div>
                </div>

                {viewedMonthPayments.length > 0 && (
                  <div className="space-y-1.5">
                    <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      Riwayat Pembayaran Periode Ini ({viewedMonthPayments.length})
                    </p>
                    {viewedMonthPayments.map((p) => {
                      const transferParsed = parseISO(p.tanggal_transfer.slice(0, 10));
                      return (
                        <div
                          key={`month-pay-${p.id}`}
                          className="flex items-center justify-between gap-2 text-xs py-1.5 border-b last:border-b-0 border-slate-100 dark:border-slate-800"
                        >
                          <button
                            type="button"
                            onClick={() => {
                              if (isValid(transferParsed)) {
                                setSelectedDate(startOfDay(transferParsed));
                              }
                            }}
                            className="text-left text-slate-700 dark:text-slate-300 hover:text-[#0F294A] dark:hover:text-sky-300"
                          >
                            <span className="font-medium">
                              {isValid(transferParsed)
                                ? format(transferParsed, 'dd MMM yyyy', { locale: idLocale })
                                : p.tanggal_transfer}
                            </span>
                            <span className="text-slate-400 dark:text-slate-500"> · </span>
                            <span className="font-mono tabular-nums">
                              {formatRupiah(p.jumlah_bayar)}
                            </span>
                          </button>
                          <StatusTag status={p.status} />
                        </div>
                      );
                    })}
                  </div>
                )}

                {(viewedTagihan.status === 'BELUM_BAYAR' ||
                  viewedTagihan.status === 'DITOLAK') && (
                  <button
                    type="button"
                    onClick={() =>
                      onSelectPeriodToPay(
                        viewedTagihan.bulan,
                        viewedTagihan.tahun,
                        viewedTagihan.nominal
                      )
                    }
                    className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-[#15803D] hover:bg-[#166534] dark:bg-emerald-700 dark:hover:bg-emerald-600 rounded-lg transition-colors"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    {viewedTagihan.status === 'DITOLAK'
                      ? 'Upload Ulang Pembayaran'
                      : 'Bayar Tagihan Bulan Ini'}
                  </button>
                )}
              </>
            ) : (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Belum ada tagihan IPL yang diterbitkan untuk periode{' '}
                {format(currentMonth, 'MMMM yyyy', { locale: idLocale })}.
              </p>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
