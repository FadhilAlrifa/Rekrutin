import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Trophy,
  Building2,
  Store,
  TrendingUp,
  Flame,
  Award,
  Warehouse,
  WifiOff,
  ArrowUpDown
} from 'lucide-react';
import { buildEnterpriseBranchAnalytics } from '../../../utils/enterpriseFinance';

const formatIDR = (val) => `Rp ${Math.round(Number(val) || 0).toLocaleString('id-ID')}`;

export default function BranchPerformancePanel({
  enterpriseLocations = [],
  transactions = [],
  expenses = [],
  locationStocks = [],
  products = [],
  ingredients = [],
  businessType = 'fnb',
  filterLabel = 'Semua Waktu',
  offlinePendingTxCount = 0
}) {
  const [sortBy, setSortBy] = useState('netProfit'); // 'netProfit' | 'revenue' | 'txCount'

  const analytics = useMemo(
    () =>
      buildEnterpriseBranchAnalytics({
        enterpriseLocations,
        transactions,
        expenses,
        locationStocks,
        products,
        ingredients,
        businessType,
        sortBy
      }),
    [
      enterpriseLocations,
      transactions,
      expenses,
      locationStocks,
      products,
      ingredients,
      businessType,
      sortBy
    ]
  );

  const { warehouseSummary, rankedOutlets, totals } = analytics;
  const itemLabel = businessType === 'retail' ? 'Produk' : 'Menu';

  return (
    <div className="space-y-6">
      {offlinePendingTxCount > 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl px-4 py-3 flex items-center gap-2.5 text-xs text-amber-950 font-medium">
          <WifiOff size={15} className="text-[#D97706] shrink-0" />
          <span>
            Terdapat <strong>{offlinePendingTxCount} transaksi offline</strong> di perangkat ini yang menunggu sinkronisasi ke cloud.
          </span>
        </div>
      )}

      {/* Ringkasan Eksekutif Perusahaan + Cost Center Gudang Pusat */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-white border border-zinc-200 rounded-2xl p-4 shadow-sm">
          <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#52525B] block">
            Total Omzet Cabang ({filterLabel})
          </span>
          <p className="text-xl font-extrabold font-mono text-[#141414] mt-1">
            {formatIDR(totals.revenue)}
          </p>
          <span className="text-[11px] text-[#52525B] block mt-0.5">
            {totals.txCount} transaksi di {rankedOutlets.length} cabang
          </span>
        </div>

        <div className="bg-white border border-zinc-200 rounded-2xl p-4 shadow-sm">
          <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#52525B] block">
            Pengeluaran Operasional Cabang
          </span>
          <p className="text-xl font-extrabold font-mono text-[#141414] mt-1">
            {formatIDR(totals.expense)}
          </p>
          <span className="text-[11px] text-[#52525B] block mt-0.5">
            Laba bersih cabang: <strong className={totals.netProfit >= 0 ? 'text-emerald-700' : 'text-red-600'}>{formatIDR(totals.netProfit)}</strong>
          </span>
        </div>

        <div className="bg-[#141414] text-white border border-zinc-800 rounded-2xl p-4 shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-zinc-400">
              Cost Center: Gudang Pusat
            </span>
            <Warehouse size={14} className="text-[#F59E0B]" />
          </div>
          <p className="text-xl font-extrabold font-mono text-[#F59E0B] mt-1">
            {formatIDR(warehouseSummary.expense)}
          </p>
          <span className="text-[11px] text-zinc-400 block mt-0.5">
            Nilai aset stok pusat: <strong className="text-white">{formatIDR(warehouseSummary.stockAssetValue)}</strong>
          </span>
        </div>

        <div className="bg-white border border-zinc-200 rounded-2xl p-4 shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#52525B]">
              Peringkat #1 Cabang
            </span>
            <Trophy size={14} className="text-[#D97706]" />
          </div>
          <p className="text-lg font-extrabold text-[#141414] mt-1 truncate">
            {rankedOutlets[0]?.name || 'Belum ada cabang'}
          </p>
          <span className="text-[11px] text-emerald-700 font-bold block mt-0.5">
            {rankedOutlets[0] ? `${formatIDR(rankedOutlets[0].netProfit)} selisih kas` : 'Buat cabang terlebih dahulu'}
          </span>
        </div>
      </div>

      {/* Tabel Ranking Cabang Outlet */}
      <div className="bg-white border border-zinc-200 rounded-2xl p-5 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-zinc-100 pb-3.5">
          <div>
            <h2 className="text-sm font-extrabold text-[#141414] flex items-center gap-2">
              <Building2 size={16} className="text-[#D97706]" />
              Ranking Performa Cabang Outlet ({filterLabel})
            </h2>
            <p className="text-[11px] text-[#52525B] mt-0.5">
              Gudang Pusat dipisahkan sebagai Cost Center agar ranking cabang akurat berdasarkan performa penjualan.
            </p>
          </div>
          <div className="flex items-center gap-1.5 bg-zinc-100 p-1 rounded-xl w-fit">
            <ArrowUpDown size={12} className="text-[#52525B] ml-2" />
            {[
              { id: 'netProfit', label: 'Laba Bersih' },
              { id: 'revenue', label: 'Omzet' },
              { id: 'txCount', label: 'Transaksi' }
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setSortBy(opt.id)}
                className={`px-3 py-1.5 rounded-lg text-[11px] font-extrabold cursor-pointer transition-colors ${
                  sortBy === opt.id
                    ? 'bg-[#141414] text-[#F59E0B]'
                    : 'text-[#52525B] hover:text-[#141414]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {rankedOutlets.length === 0 ? (
          <div className="py-10 text-center text-xs text-[#52525B]">
            Belum ada Cabang Outlet terdaftar. Tambahkan cabang lewat tombol <strong>Kelola Cabang</strong> di banner atas.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-zinc-200 font-mono text-[10px] font-bold uppercase tracking-wider text-[#52525B]">
                  <th className="py-2.5 pr-3">Rank</th>
                  <th className="py-2.5 px-3">Cabang Outlet</th>
                  <th className="py-2.5 px-3 text-right">Transaksi</th>
                  <th className="py-2.5 px-3 text-right">Omzet POS</th>
                  <th className="py-2.5 px-3 text-right">Pengeluaran</th>
                  <th className="py-2.5 px-3 text-right">Selisih Kas</th>
                  <th className="py-2.5 px-3 text-right">Margin Kotor</th>
                  <th className="py-2.5 pl-3 text-right">Nilai Aset Stok</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {rankedOutlets.map((row, idx) => (
                  <tr key={row.id} className="hover:bg-zinc-50/70">
                    <td className="py-3 pr-3">
                      <span
                        className={`inline-flex items-center justify-center w-6 h-6 rounded-lg font-mono text-[11px] font-extrabold ${
                          idx === 0
                            ? 'bg-[#F59E0B] text-[#141414]'
                            : idx === 1
                            ? 'bg-zinc-200 text-[#141414]'
                            : 'bg-zinc-100 text-[#52525B]'
                        }`}
                      >
                        #{idx + 1}
                      </span>
                    </td>
                    <td className="py-3 px-3 font-extrabold text-[#141414]">
                      <span className="inline-flex items-center gap-1.5">
                        <Store size={13} className="text-emerald-700 shrink-0" />
                        {row.name}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-right font-mono">{row.txCount}</td>
                    <td className="py-3 px-3 text-right font-mono font-bold">
                      {formatIDR(row.revenue)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono text-red-600">
                      {formatIDR(row.expense)}
                    </td>
                    <td
                      className={`py-3 px-3 text-right font-mono font-extrabold ${
                        row.netProfit >= 0 ? 'text-emerald-700' : 'text-red-600'
                      }`}
                    >
                      {formatIDR(row.netProfit)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono font-bold text-[#B45309]">
                      {row.revenue > 0 ? `${row.grossMarginPct}%` : '-'}
                    </td>
                    <td className="py-3 pl-3 text-right font-mono font-semibold">
                      {formatIDR(row.stockAssetValue)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Kartu Detail per Cabang: Menu Terlaris & Menu Paling Menguntungkan */}
      {rankedOutlets.length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {rankedOutlets.map((outlet, idx) => (
            <motion.div
              key={outlet.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.22, delay: idx * 0.04 }}
              className="bg-white border border-zinc-200 rounded-2xl p-5 shadow-sm space-y-4"
            >
              <div className="flex items-center justify-between gap-2 border-b border-zinc-100 pb-3">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="px-2 py-0.5 rounded-md bg-[#141414] text-[#F59E0B] font-mono text-[10px] font-extrabold">
                    #{idx + 1}
                  </span>
                  <h3 className="text-sm font-extrabold text-[#141414] truncate">
                    {outlet.name}
                  </h3>
                </div>
                <span className="text-[11px] font-mono font-bold text-[#52525B] shrink-0">
                  {outlet.txCount} trx • {formatIDR(outlet.revenue)}
                </span>
              </div>

              {outlet.txCount === 0 ? (
                <p className="text-xs text-[#71717A] py-4 text-center">
                  Belum ada transaksi pada periode {filterLabel}.
                </p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* Top Terlaris */}
                  <div className="space-y-2">
                    <p className="text-[11px] font-extrabold text-[#141414] flex items-center gap-1.5">
                      <Flame size={13} className="text-[#D97706]" /> {itemLabel} Terlaris
                    </p>
                    <div className="space-y-1.5">
                      {outlet.topSellingItems.map((it, i) => (
                        <div
                          key={`${outlet.id}-sell-${it.id}-${i}`}
                          className="flex items-center justify-between gap-2 bg-[#FAFAFA] border border-zinc-100 rounded-xl px-3 py-2"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-[#141414] truncate">
                              {i + 1}. {it.name}
                            </p>
                            <p className="text-[10px] font-mono text-[#52525B]">
                              Omzet {formatIDR(it.revenue)}
                            </p>
                          </div>
                          <span className="font-mono text-[11px] font-extrabold text-[#141414] shrink-0">
                            {it.qty}x
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Top Paling Menguntungkan */}
                  <div className="space-y-2">
                    <p className="text-[11px] font-extrabold text-[#141414] flex items-center gap-1.5">
                      <Award size={13} className="text-emerald-700" /> Paling Menguntungkan
                    </p>
                    <div className="space-y-1.5">
                      {outlet.topProfitableItems.map((it, i) => (
                        <div
                          key={`${outlet.id}-prof-${it.id}-${i}`}
                          className="flex items-center justify-between gap-2 bg-emerald-50/40 border border-emerald-100 rounded-xl px-3 py-2"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-[#141414] truncate">
                              {i + 1}. {it.name}
                            </p>
                            <p className="text-[10px] font-mono text-emerald-700 font-bold">
                              {it.hppMissing
                                ? 'HPP belum lengkap'
                                : `Untung ${formatIDR(it.totalProfit)}`}
                            </p>
                          </div>
                          <span className="font-mono text-[10px] font-extrabold px-2 py-0.5 rounded-md bg-white border border-emerald-200 text-emerald-800 shrink-0">
                            {it.marginPct}%
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </motion.div>
          ))}
        </div>
      )}
    </div>
  );
}
