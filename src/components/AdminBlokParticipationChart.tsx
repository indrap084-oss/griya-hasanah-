import { useMemo, useState } from 'react';
import { Loader2, PieChart as PieChartIcon } from 'lucide-react';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { formatRupiah, getNamaBulan } from '../lib/format';
import type { AdminOverviewData, BlokParticipationItem } from '../types';

export type PartisipasiScope = 'bulan_ini' | 'tahun_ini' | 'semua';
type ChartMetricMode = 'partisipasi' | 'kontribusi';

interface AdminBlokParticipationChartProps {
  data: AdminOverviewData['partisipasiBlok'];
  loading?: boolean;
  onScopeChange: (scope: PartisipasiScope) => void;
  onGoToWarga: () => void;
  onGoToTagihan: () => void;
}

const BLOCK_COLORS = [
  '#15803D', // Emerald Green
  '#0284C7', // Sky Blue
  '#0D9488', // Teal
  '#D97706', // Amber
  '#2563EB', // Royal Blue
  '#E11D48', // Crimson
  '#4F46E5', // Indigo
  '#64748B', // Slate
];

interface ChartSliceDatum extends BlokParticipationItem {
  name: string;
  value: number;
  color: string;
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{ payload: ChartSliceDatum }>;
  metricMode: ChartMetricMode;
}

function ParticipationTooltip({ active, payload, metricMode }: CustomTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const item = payload[0].payload;

  return (
    <div className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3.5 py-2.5 shadow-lg text-xs min-w-[210px]">
      <div className="flex items-center justify-between gap-3 pb-1.5 mb-1.5 border-b border-slate-100 dark:border-slate-700">
        <span className="font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
          <span
            className="w-2.5 h-2.5 rounded-sm shrink-0"
            style={{ backgroundColor: item.color }}
          />
          Blok {item.blok}
        </span>
        <span className="font-mono font-bold text-[#15803D] dark:text-emerald-400 tabular-nums">
          {metricMode === 'partisipasi'
            ? `${item.persentasePartisipasi}%`
            : `${item.persentaseKontribusi}%`}
        </span>
      </div>
      <div className="space-y-1 text-slate-600 dark:text-slate-300 tabular-nums">
        <div className="flex items-center justify-between gap-4">
          <span>Tingkat Partisipasi</span>
          <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
            {item.persentasePartisipasi}% ({item.jumlahLunas}/{item.totalTagihan})
          </span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span>Porsi Total Lunas</span>
          <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
            {item.persentaseKontribusi}%
          </span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span>Total Rumah Terdaftar</span>
          <span className="font-mono">{item.totalRumah} unit</span>
        </div>
        <div className="flex items-center justify-between gap-4 pt-1 border-t border-slate-100 dark:border-slate-700">
          <span>Dana Terkumpul</span>
          <span className="font-mono font-semibold text-[#15803D] dark:text-emerald-400">
            {formatRupiah(item.nominalTerkumpul)}
          </span>
        </div>
      </div>
    </div>
  );
}

export function AdminBlokParticipationChart({
  data,
  loading = false,
  onScopeChange,
  onGoToWarga,
  onGoToTagihan,
}: AdminBlokParticipationChartProps) {
  const [metricMode, setMetricMode] = useState<ChartMetricMode>('partisipasi');
  const [hoveredBlok, setHoveredBlok] = useState<string | null>(null);

  const enrichedItems = useMemo<ChartSliceDatum[]>(() => {
    return data.items.map((item, index) => ({
      ...item,
      name: `Blok ${item.blok}`,
      value:
        metricMode === 'partisipasi'
          ? item.persentasePartisipasi
          : item.persentaseKontribusi,
      color: BLOCK_COLORS[index % BLOCK_COLORS.length],
    }));
  }, [data.items, metricMode]);

  const activeSlices = useMemo(
    () => enrichedItems.filter((item) => item.value > 0),
    [enrichedItems]
  );

  const scopeSubtitle = useMemo(() => {
    if (data.scope === 'bulan_ini') {
      return `Periode ${getNamaBulan(data.bulan)} ${data.tahun}`;
    }
    if (data.scope === 'tahun_ini') {
      return `Akumulasi Tahun ${data.tahun}`;
    }
    return 'Semua Periode Tagihan';
  }, [data.scope, data.bulan, data.tahun]);

  const hasBlocks = data.items.length > 0;
  const hasPieSlices = activeSlices.length > 0;

  return (
    <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-5">
      {/* Header & Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="p-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-[#0F294A] dark:text-sky-400 shrink-0">
            <PieChartIcon className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Diagram Partisipasi Pembayaran Warga per Blok
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
              {scopeSubtitle} · {data.totalLunasSemuaBlok} dari {data.totalTagihanSemuaBlok} tagihan lunas ({data.persentaseRataRata}%)
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Metric Mode Toggle */}
          <div
            className="inline-flex items-center p-1 bg-slate-100 dark:bg-slate-800 rounded-lg"
            role="group"
            aria-label="Mode visualisasi diagram"
          >
            <button
              type="button"
              onClick={() => setMetricMode('partisipasi')}
              className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                metricMode === 'partisipasi'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              Tingkat per Blok (%)
            </button>
            <button
              type="button"
              onClick={() => setMetricMode('kontribusi')}
              className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                metricMode === 'kontribusi'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              Porsi Pembayar
            </button>
          </div>

          {/* Scope Toggle */}
          <div
            className="inline-flex items-center p-1 bg-slate-100 dark:bg-slate-800 rounded-lg"
            role="group"
            aria-label="Rentang periode partisipasi"
          >
            {(
              [
                { id: 'bulan_ini', label: 'Bulan Ini' },
                { id: 'tahun_ini', label: 'Tahun Ini' },
                { id: 'semua', label: 'Semua' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                disabled={loading}
                onClick={() => onScopeChange(opt.id)}
                className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  data.scope === opt.id
                    ? 'bg-[#0F294A] dark:bg-sky-700 text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Body */}
      {loading ? (
        <div className="min-h-[260px] flex items-center justify-center gap-2.5 text-slate-500 dark:text-slate-400">
          <Loader2 className="w-5 h-5 animate-spin text-[#0F294A] dark:text-sky-400" />
          <span className="text-sm">Memperbarui grafik partisipasi per blok...</span>
        </div>
      ) : !hasBlocks ? (
        <div className="min-h-[220px] flex flex-col items-center justify-center text-center px-4 py-8 border border-dashed border-slate-200 dark:border-slate-800 rounded-lg">
          <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
            Belum ada data blok rumah yang terdaftar
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-md">
            Tambahkan data warga dan blok rumah terlebih dahulu untuk melihat tingkat partisipasi pembayaran IPL per blok.
          </p>
          <button
            type="button"
            onClick={onGoToWarga}
            className="mt-4 px-4 py-2 text-xs font-semibold text-white bg-[#0F294A] hover:bg-[#163864] dark:bg-sky-700 dark:hover:bg-sky-600 rounded-lg transition-colors whitespace-nowrap"
          >
            Tambah Data Warga &amp; Blok
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          {/* Pie / Donut Chart Canvas */}
          <div className="lg:col-span-5 flex flex-col items-center">
            <div className="relative w-full h-[260px]">
              {hasPieSlices ? (
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={activeSlices}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={62}
                      outerRadius={98}
                      paddingAngle={activeSlices.length > 1 ? 2 : 0}
                      isAnimationActive={false}
                      onMouseEnter={(_, idx) => {
                        const target = activeSlices[idx];
                        if (target) setHoveredBlok(target.blok);
                      }}
                      onMouseLeave={() => setHoveredBlok(null)}
                    >
                      {activeSlices.map((entry) => {
                        const isDimmed =
                          hoveredBlok !== null && hoveredBlok !== entry.blok;
                        return (
                          <Cell
                            key={entry.blok}
                            fill={entry.color}
                            opacity={isDimmed ? 0.38 : 1}
                            className="stroke-white dark:stroke-slate-900 transition-opacity duration-150 outline-none cursor-pointer"
                            strokeWidth={2}
                          />
                        );
                      })}
                    </Pie>
                    <Tooltip
                      content={<ParticipationTooltip metricMode={metricMode} />}
                    />
                  </PieChart>
                </ResponsiveContainer>
              ) : (
                <div className="w-full h-full flex items-center justify-center">
                  <div className="w-48 h-48 rounded-full border-[18px] border-slate-100 dark:border-slate-800 flex items-center justify-center" />
                </div>
              )}

              {/* Center Metric Summary */}
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center px-6">
                <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  {metricMode === 'partisipasi' ? 'Rata-rata Lunas' : 'Total Lunas'}
                </span>
                <span className="text-2xl font-bold text-slate-900 dark:text-slate-100 font-mono tabular-nums leading-tight mt-0.5">
                  {metricMode === 'partisipasi'
                    ? `${data.persentaseRataRata}%`
                    : data.totalLunasSemuaBlok}
                </span>
                <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
                  {data.totalLunasSemuaBlok} / {data.totalTagihanSemuaBlok} tagihan
                </span>
              </div>
            </div>

            {!hasPieSlices && (
              <div className="text-center mt-1">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Belum ada pembayaran lunas pada rentang periode ini.
                </p>
                <button
                  type="button"
                  onClick={onGoToTagihan}
                  className="mt-1.5 text-xs font-semibold text-[#0F294A] dark:text-sky-400 hover:underline"
                >
                  Kelola Tagihan Periode Ini
                </button>
              </div>
            )}
          </div>

          {/* Right Breakdown List (clean table, zero pills, tabular figures) */}
          <div className="lg:col-span-7 overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-500 dark:text-slate-400">
                  <th className="py-2 pr-3">Blok</th>
                  <th className="py-2 px-3 text-right">Lunas / Tagihan</th>
                  <th className="py-2 px-3 w-36">Partisipasi</th>
                  <th className="py-2 px-3 text-right">Porsi</th>
                  <th className="py-2 pl-3 text-right">Terkumpul</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {enrichedItems.map((item) => {
                  const isHighlighted = hoveredBlok === item.blok;
                  return (
                    <tr
                      key={item.blok}
                      onMouseEnter={() => setHoveredBlok(item.blok)}
                      onMouseLeave={() => setHoveredBlok(null)}
                      className={`transition-colors ${
                        isHighlighted
                          ? 'bg-slate-50 dark:bg-slate-800/70'
                          : 'hover:bg-slate-50/60 dark:hover:bg-slate-800/40'
                      }`}
                    >
                      <td className="py-2.5 pr-3 whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <span
                            className="w-2.5 h-2.5 rounded-sm shrink-0"
                            style={{ backgroundColor: item.color }}
                          />
                          <span className="font-semibold text-slate-900 dark:text-slate-100">
                            Blok {item.blok}
                          </span>
                          <span className="text-slate-400 dark:text-slate-500 tabular-nums">
                            · {item.totalRumah} unit
                          </span>
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {item.jumlahLunas} / {item.totalTagihan}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <div className="flex-1 h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden min-w-[56px]">
                            <div
                              className="h-full rounded-full transition-all"
                              style={{
                                width: `${Math.min(100, Math.max(0, item.persentasePartisipasi))}%`,
                                backgroundColor: item.color,
                              }}
                            />
                          </div>
                          <span className="font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums w-11 text-right">
                            {item.persentasePartisipasi}%
                          </span>
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-600 dark:text-slate-400 whitespace-nowrap">
                        {item.persentaseKontribusi}%
                      </td>
                      <td className="py-2.5 pl-3 text-right font-mono font-medium text-slate-900 dark:text-slate-100 tabular-nums whitespace-nowrap">
                        {formatRupiah(item.nominalTerkumpul)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
}
