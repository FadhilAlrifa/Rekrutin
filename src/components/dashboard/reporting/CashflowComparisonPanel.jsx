import { motion } from 'framer-motion';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Scale,
  TrendingUp,
  TrendingDown,
  PlusCircle
} from 'lucide-react';

const formatIDR = (val) => `Rp ${Math.round(Number(val) || 0).toLocaleString('id-ID')}`;

const containerVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { staggerChildren: 0.08 }
  }
};

const cardVariants = {
  hidden: { opacity: 0, y: 16 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.35, ease: [0.22, 1, 0.36, 1] }
  }
};

export default function CashflowComparisonPanel({
  totalIncome = 0,
  totalExpense = 0,
  expenseCount = 0,
  transactionCount = 0,
  filterLabel = 'Semua Waktu',
  onGoToExpenses,
  showExpenseShortcut = false,
  warehouseExpenseHintAmount = 0,
  onViewBranchComparison
}) {
  const income = Math.max(0, Number(totalIncome) || 0);
  const expense = Math.max(0, Number(totalExpense) || 0);
  const netBalance = income - expense;
  const isSurplus = netBalance >= 0;

  const combinedFlow = income + expense;
  const incomeSharePct = combinedFlow > 0 ? Math.round((income / combinedFlow) * 100) : 0;
  const expenseSharePct = combinedFlow > 0 ? Math.max(0, 100 - incomeSharePct) : 0;
  const expenseToIncomeRatio =
    income > 0 ? Math.round((expense / income) * 100) : expense > 0 ? 100 : 0;

  return (
    <div className="space-y-4">
      {/* 3 KPI Card Perbandingan Arus Kas */}
      <motion.div
        variants={containerVariants}
        initial="hidden"
        animate="visible"
        className="grid grid-cols-1 md:grid-cols-3 gap-4"
      >
        {/* KPI 1: Total Pemasukan */}
        <motion.div
          variants={cardVariants}
          className="bg-white border border-zinc-200 rounded-2xl p-5 shadow-sm flex flex-col justify-between gap-3"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center justify-center shrink-0">
              <ArrowDownLeft size={18} />
            </div>
            <span className="font-mono text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
              Pemasukan • {filterLabel}
            </span>
          </div>
          <div>
            <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#52525B]">
              Total Pemasukan (Omzet POS)
            </p>
            <h3 className="text-2xl font-extrabold text-[#141414] font-mono tracking-tight mt-1">
              {formatIDR(income)}
            </h3>
            <p className="text-[11px] font-medium text-[#52525B] mt-1">
              Dari <span className="font-bold text-[#141414]">{transactionCount}</span> transaksi kasir pada periode terpilih
            </p>
          </div>
        </motion.div>

        {/* KPI 2: Total Pengeluaran */}
        <motion.div
          variants={cardVariants}
          className="bg-white border border-zinc-200 rounded-2xl p-5 shadow-sm flex flex-col justify-between gap-3"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="w-10 h-10 rounded-xl bg-[#FEF3C7] text-[#B45309] border border-[#FDE68A] flex items-center justify-center shrink-0">
              <ArrowUpRight size={18} />
            </div>
            <span className="font-mono text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-[#FEF3C7] text-[#B45309] border border-[#FDE68A]">
              Pengeluaran • {filterLabel}
            </span>
          </div>
          <div>
            <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#52525B]">
              Total Pengeluaran Operasional
            </p>
            <h3 className="text-2xl font-extrabold text-[#141414] font-mono tracking-tight mt-1">
              {formatIDR(expense)}
            </h3>
            <div className="flex items-center justify-between gap-2 mt-1">
              <p className="text-[11px] font-medium text-[#52525B]">
                Dari <span className="font-bold text-[#141414]">{expenseCount}</span> catatan pengeluaran
              </p>
              {showExpenseShortcut && onGoToExpenses && (
                <button
                  type="button"
                  onClick={onGoToExpenses}
                  className="text-[11px] font-extrabold text-[#D97706] hover:text-[#B45309] inline-flex items-center gap-1 cursor-pointer transition-colors"
                >
                  <PlusCircle size={12} /> Catat
                </button>
              )}
            </div>
            {expense === 0 && Number(warehouseExpenseHintAmount) > 0 && onViewBranchComparison && (
              <button
                type="button"
                onClick={onViewBranchComparison}
                className="mt-2 text-left text-[11px] font-semibold text-[#B45309] hover:text-[#92400E] bg-[#FEF3C7]/70 hover:bg-[#FEF3C7] border border-[#FDE68A] rounded-lg px-2.5 py-1.5 w-full transition-colors cursor-pointer"
              >
                Ada <span className="font-extrabold font-mono">{formatIDR(warehouseExpenseHintAmount)}</span> belanja tercatat di Gudang Pusat ·{' '}
                <span className="underline font-extrabold">Lihat Perbandingan</span>
              </button>
            )}
          </div>
        </motion.div>

        {/* KPI 3: Laba / Selisih Bersih */}
        <motion.div
          variants={cardVariants}
          className={`border rounded-2xl p-5 shadow-sm flex flex-col justify-between gap-3 ${
            isSurplus
              ? 'bg-emerald-50/45 border-emerald-200'
              : 'bg-red-50/55 border-red-200'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <div
              className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${
                isSurplus
                  ? 'bg-emerald-600 text-white border-emerald-600'
                  : 'bg-red-600 text-white border-red-600'
              }`}
            >
              <Scale size={18} />
            </div>
            <span
              className={`font-mono text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full border inline-flex items-center gap-1 ${
                isSurplus
                  ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                  : 'bg-red-100 text-red-800 border-red-200'
              }`}
            >
              {isSurplus ? <TrendingUp size={11} /> : <TrendingDown size={11} />}
              {isSurplus ? 'Surplus Kas' : 'Defisit Kas'}
            </span>
          </div>
          <div>
            <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#52525B]">
              Laba / Selisih Bersih Arus Kas
            </p>
            <h3
              className={`text-2xl font-extrabold font-mono tracking-tight mt-1 ${
                isSurplus ? 'text-emerald-700' : 'text-red-700'
              }`}
            >
              {netBalance < 0 ? '-' : ''}
              {formatIDR(Math.abs(netBalance))}
            </h3>
            <p className="text-[11px] font-medium text-[#52525B] mt-1">
              Pemasukan dikurangi pengeluaran ({filterLabel})
            </p>
          </div>
        </motion.div>
      </motion.div>

      {/* Bar Visualisasi Perbandingan Proporsi Pemasukan vs Pengeluaran */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, delay: 0.12 }}
        className="bg-white border border-zinc-200 rounded-2xl p-5 shadow-sm space-y-3"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h4 className="text-xs font-extrabold uppercase tracking-wider text-[#141414] font-mono">
              Perbandingan Proporsi Pemasukan vs Pengeluaran
            </h4>
            <p className="text-[11px] text-[#52525B] font-medium mt-0.5">
              {combinedFlow === 0
                ? 'Belum ada pemasukan atau pengeluaran pada periode ini.'
                : isSurplus
                ? `Beban pengeluaran tercatat ${expenseToIncomeRatio}% dari total pemasukan (${filterLabel}).`
                : `Pengeluaran melampaui pemasukan sebesar ${formatIDR(Math.abs(netBalance))} pada periode ini.`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-[11px] font-mono font-bold shrink-0">
            <span className="inline-flex items-center gap-1.5 text-emerald-700">
              <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500" />
              Masuk ({incomeSharePct}%)
            </span>
            <span className="inline-flex items-center gap-1.5 text-[#B45309]">
              <span
                className={`w-2.5 h-2.5 rounded-sm ${isSurplus ? 'bg-[#F59E0B]' : 'bg-red-500'}`}
              />
              Keluar ({expenseSharePct}%)
            </span>
          </div>
        </div>

        <div className="h-3.5 w-full rounded-full bg-zinc-100 overflow-hidden flex border border-zinc-200/80">
          {combinedFlow > 0 && (
            <>
              <motion.div
                initial={{ width: 0 }}
                animate={{ width: `${incomeSharePct}%` }}
                transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
                className="h-full bg-emerald-500"
                title={`Pemasukan: ${formatIDR(income)}`}
              />
              <motion.div
                initial={{ width: 0 }}
                animate={{ width: `${expenseSharePct}%` }}
                transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1], delay: 0.08 }}
                className={`h-full ${isSurplus ? 'bg-[#F59E0B]' : 'bg-red-500'}`}
                title={`Pengeluaran: ${formatIDR(expense)}`}
              />
            </>
          )}
        </div>
      </motion.div>
    </div>
  );
}
