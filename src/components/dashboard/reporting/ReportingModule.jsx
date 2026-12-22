import { useState, useEffect, useMemo, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Loader2, Lock, CalendarDays, Layers, BarChart3, ReceiptText, Warehouse, Store, ClipboardList, Building2 } from 'lucide-react';
import {
  fetchTransactions,
  fetchDailySalesHistory,
  syncDailySalesHistoryEntries,
  fetchExpenses,
  createExpense,
  updateExpense,
  deleteExpense,
  normalizePaymentMethodKey
} from '../../../services/stockoService';
import { buildDailySalesHistory } from '../../../utils/dailySalesHistory';
import {
  isAllBranchesScope,
  findSelectedEnterpriseLocation,
  matchesEnterpriseLocation,
  computeLocationInventoryAssetValue,
  buildEnterpriseBranchComparison
} from '../../../utils/enterpriseFinance';
import { useNotify } from '../../common/NotificationContext';

// Import komponen terpisah
import ReportingHeader from './ReportingHeader';
import ReportingMetrics from './ReportingMetrics';
import BestSellersTable from './BestSellersTable';
import TransactionHistory from './TransactionHistory';
import ReceiptModal from './ReceiptModal';
import ChangePaymentMethodModal from './ChangePaymentMethodModal';
import DailySalesHistoryPanel from './DailySalesHistoryPanel';
import CashflowComparisonPanel from './CashflowComparisonPanel';
import ExpenseManagerPanel from './ExpenseManagerPanel';
import BranchPerformancePanel from './BranchPerformancePanel';

const toLocalIsoDate = (dateObj) =>
  new Date(dateObj.getTime() - dateObj.getTimezoneOffset() * 60000).toISOString().split('T')[0];

function matchesReportingPeriod(dateValue, activeFilter, customDate) {
  if (!dateValue) return activeFilter === 'all';
  const rawStr = String(dateValue);
  const parsed = /^\d{4}-\d{2}-\d{2}$/.test(rawStr)
    ? new Date(`${rawStr}T12:00:00`)
    : new Date(rawStr);
  if (Number.isNaN(parsed.getTime())) return false;

  const now = new Date();
  const itemLocalIso = toLocalIsoDate(parsed);
  const todayIso = toLocalIsoDate(now);

  if (activeFilter === 'today') return itemLocalIso === todayIso;
  if (activeFilter === 'yesterday') {
    const yesterday = new Date(now);
    yesterday.setDate(yesterday.getDate() - 1);
    return itemLocalIso === toLocalIsoDate(yesterday);
  }
  if (activeFilter === 'week') {
    const weekAgo = new Date(now);
    weekAgo.setDate(weekAgo.getDate() - 6);
    const weekAgoIso = toLocalIsoDate(weekAgo);
    return itemLocalIso >= weekAgoIso && itemLocalIso <= todayIso;
  }
  if (activeFilter === 'month') {
    return parsed.getMonth() === now.getMonth() && parsed.getFullYear() === now.getFullYear();
  }
  if (activeFilter === 'custom' && customDate) {
    return itemLocalIso === customDate;
  }
  return true;
}

export default function ReportingModule({
  subscriptionPlan = 'pro',
  userRole = 'superadmin',
  activeOutlet = 'Semua Cabang (Terpusat)',
  enterpriseLocations = [],
  locationStocks = [],
  onUpgradePlan,
  products = [],
  ingredients = [],
  seasonalEvents = [],
  businessType = 'fnb',
  isSimulationMode = false,
  externalTransactions = [],
  externalDailyRows = [],
  externalExpenses = [],
  onExternalExpensesChange,
  onChangePaymentMethod,
  currentOperator,
  offlinePendingTxCount = 0
}) {
  const { showAlert, showConfirm, showToast } = useNotify();
  const [isLoading, setIsLoading] = useState(true);
  const hasLoadedOnceRef = useRef(false);
  const [allTransactions, setAllTransactions] = useState([]);
  const [transactions, setTransactions] = useState([]);
  const [expenses, setExpenses] = useState([]);
  const [persistedDailyRows, setPersistedDailyRows] = useState([]);
  const [activeSubTab, setActiveSubTab] = useState('overview'); // 'overview' | 'transactions' | 'expenses'
  const [metrics, setMetrics] = useState({
    totalRevenue: 0,
    todayRevenue: 0,
    yesterdayRevenue: 0,
    trendPercentage: 0,
    isUp: true,
    transactionCount: 0,
    totalItemsSold: 0,
  });
  const [selectedTx, setSelectedTx] = useState(null);
  const [changingPaymentTx, setChangingPaymentTx] = useState(null);
  const [filter, setFilter] = useState('all');
  const [customDate, setCustomDate] = useState('');

  const effectiveActiveOutlet = useMemo(() => {
    if (subscriptionPlan !== 'enterprise') return activeOutlet;
    if (userRole === 'finance') {
      const assignedLoc =
        enterpriseLocations.find(
          (l) => l.id === currentOperator?.locationId && l.type === 'outlet'
        ) ||
        enterpriseLocations.find(
          (l) =>
            l.type === 'outlet' &&
            String(l.name || '').trim().toLowerCase() ===
              String(activeOutlet || '').trim().toLowerCase()
        ) ||
        enterpriseLocations.find((l) => l.type === 'outlet');
      return assignedLoc?.name || activeOutlet;
    }
    return activeOutlet;
  }, [subscriptionPlan, userRole, activeOutlet, enterpriseLocations, currentOperator?.locationId]);

  useEffect(() => {
    let cancelled = false;
    async function loadReportData() {
      if (!hasLoadedOnceRef.current) {
        setIsLoading(true);
      }
      let txData;
      let dailyRows;
      let expenseRows;
      if (isSimulationMode) {
        txData = Array.isArray(externalTransactions) ? externalTransactions : [];
        dailyRows = Array.isArray(externalDailyRows) ? externalDailyRows : [];
        expenseRows = Array.isArray(externalExpenses) ? externalExpenses : [];
      } else {
        const [dbTx, dbDaily, dbExp] = await Promise.all([
          fetchTransactions(),
          fetchDailySalesHistory(),
          fetchExpenses()
        ]);
        txData =
          Array.isArray(dbTx) && dbTx.length > 0
            ? dbTx
            : Array.isArray(externalTransactions)
            ? externalTransactions
            : [];
        dailyRows =
          Array.isArray(dbDaily) && dbDaily.length > 0
            ? dbDaily
            : Array.isArray(externalDailyRows)
            ? externalDailyRows
            : [];
        expenseRows =
          Array.isArray(dbExp) && dbExp.length > 0
            ? dbExp
            : Array.isArray(externalExpenses)
            ? externalExpenses
            : [];
      }
      if (cancelled) return;
      const rawTxList = Array.isArray(txData) ? txData : [];
      const rawExpList = Array.isArray(expenseRows) ? expenseRows : [];
      const isEnterpriseScoped =
        subscriptionPlan === 'enterprise' && !isAllBranchesScope(effectiveActiveOutlet);

      const scopedTxData = isEnterpriseScoped
        ? rawTxList.filter((tx) =>
            matchesEnterpriseLocation(tx, effectiveActiveOutlet, enterpriseLocations)
          )
        : rawTxList;

      setPersistedDailyRows(Array.isArray(dailyRows) ? dailyRows : []);
      setAllTransactions(rawTxList);
      setExpenses(rawExpList);
      
      let totalAllTime = 0;
      let count = scopedTxData.length;
      let totalItemsCount = 0;

      const now = new Date();
      const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
      const startOfYesterday = startOfToday - (24 * 60 * 60 * 1000);

      let todayRev = 0;
      let yesterdayRev = 0;

      scopedTxData.forEach(tx => {
        const txAmount = Number(tx.total_amount) || 0;
        const txTime = new Date(tx.created_at).getTime();

        totalAllTime += txAmount;

        if (txTime >= startOfToday) {
          todayRev += txAmount;
        } else if (txTime >= startOfYesterday && txTime < startOfToday) {
          yesterdayRev += txAmount;
        }
        
        if (tx.items && Array.isArray(tx.items)) {
          tx.items.forEach(item => {
            totalItemsCount += Number(item.qty) || 0;
          });
        }
      });

      let percentage = 0;
      if (yesterdayRev === 0 && todayRev > 0) {
        percentage = 100;
      } else if (yesterdayRev > 0) {
        percentage = ((todayRev - yesterdayRev) / yesterdayRev) * 100;
      }
      
      setMetrics({ 
        totalRevenue: totalAllTime, 
        todayRevenue: todayRev,
        yesterdayRevenue: yesterdayRev,
        trendPercentage: Math.round(Math.abs(percentage)),
        isUp: percentage >= 0,
        transactionCount: count, 
        totalItemsSold: totalItemsCount
      });
      
      setTransactions(scopedTxData);

      const builtDaily = buildDailySalesHistory({
        transactions: scopedTxData,
        products,
        ingredients,
        seasonalEvents,
        persistedDailyRows: Array.isArray(dailyRows) ? dailyRows : [],
        businessType
      });
      if (!isSimulationMode && builtDaily.flatRows.length > 0) {
        syncDailySalesHistoryEntries(builtDaily.flatRows, effectiveActiveOutlet);
      }

      hasLoadedOnceRef.current = true;
      setIsLoading(false);
    }

    loadReportData();
    return () => {
      cancelled = true;
    };
  }, [effectiveActiveOutlet, enterpriseLocations, subscriptionPlan, businessType, ingredients, products, seasonalEvents, isSimulationMode, externalTransactions, externalDailyRows, externalExpenses]);

  const isStarter = subscriptionPlan === 'starter';
  const isEnterprise = subscriptionPlan === 'enterprise';
  const activeFilter = isStarter && filter === 'custom' ? 'all' : filter;
  const selectedEnterpriseLoc = useMemo(
    () =>
      isEnterprise ? findSelectedEnterpriseLocation(effectiveActiveOutlet, enterpriseLocations) : null,
    [isEnterprise, effectiveActiveOutlet, enterpriseLocations]
  );
  const isViewingWarehouseFinance =
    userRole === 'superadmin' && selectedEnterpriseLoc?.type === 'warehouse';
  const primaryOutletLoc = useMemo(
    () => (isEnterprise ? enterpriseLocations.find((l) => l.type === 'outlet') || null : null),
    [isEnterprise, enterpriseLocations]
  );
  const isViewingPrimaryOutlet =
    isEnterprise &&
    Boolean(primaryOutletLoc) &&
    selectedEnterpriseLoc?.id === primaryOutletLoc.id;
  const canViewBranchComparison =
    isEnterprise && userRole === 'superadmin' && isViewingPrimaryOutlet;

  const effectiveSubTab =
    activeSubTab === 'branches' && !canViewBranchComparison ? 'overview' : activeSubTab;

  const filteredTransactions = useMemo(
    () => transactions.filter((tx) => matchesReportingPeriod(tx.created_at, activeFilter, customDate)),
    [transactions, activeFilter, customDate]
  );

  const bestSellers = useMemo(() => {
    const productMap = {};
    filteredTransactions.forEach((tx) => {
      const kStatus = String(tx.kitchen_status || '').toLowerCase();
      const pStatus = String(tx.payment_status || '').toLowerCase();
      if (
        kStatus === 'cancelled' ||
        kStatus === 'cancelled_waste' ||
        pStatus === 'refunded' ||
        tx.payment_method === 'refund_waste'
      ) {
        return;
      }
      if (Array.isArray(tx.items)) {
        tx.items.forEach((item) => {
          const qty = Number(item.qty) || 0;
          if (qty <= 0) return;
          const displayName = String(item.name || 'Menu POS').trim();
          const key = displayName.toLowerCase();
          if (!productMap[key]) {
            productMap[key] = { name: displayName, sold: 0, revenue: 0 };
          }
          productMap[key].sold += qty;
          productMap[key].revenue += Math.round(qty * (Number(item.price) || 0));
        });
      }
    });
    return Object.values(productMap)
      .sort((a, b) => b.sold - a.sold)
      .slice(0, 5);
  }, [filteredTransactions]);

  const filteredExpenses = useMemo(
    () =>
      expenses.filter((exp) => {
        if (!matchesReportingPeriod(exp.tanggal || exp.created_at, activeFilter, customDate)) {
          return false;
        }
        if (isEnterprise && !isAllBranchesScope(effectiveActiveOutlet)) {
          return matchesEnterpriseLocation(exp, effectiveActiveOutlet, enterpriseLocations);
        }
        return true;
      }),
    [expenses, activeFilter, customDate, isEnterprise, effectiveActiveOutlet, enterpriseLocations]
  );

  const periodAllTransactions = useMemo(() => {
    const raw = isSimulationMode
      ? Array.isArray(externalTransactions)
        ? externalTransactions
        : []
      : allTransactions;
    return raw.filter((tx) => matchesReportingPeriod(tx.created_at, activeFilter, customDate));
  }, [isSimulationMode, externalTransactions, allTransactions, activeFilter, customDate]);

  const periodAllExpenses = useMemo(
    () =>
      expenses.filter((exp) =>
        matchesReportingPeriod(exp.tanggal || exp.created_at, activeFilter, customDate)
      ),
    [expenses, activeFilter, customDate]
  );

  const branchComparisonRows = useMemo(() => {
    if (!isEnterprise || userRole !== 'superadmin' || enterpriseLocations.length === 0) {
      return [];
    }
    return buildEnterpriseBranchComparison({
      enterpriseLocations,
      transactions: periodAllTransactions,
      expenses: periodAllExpenses,
      locationStocks
    });
  }, [
    isEnterprise,
    userRole,
    enterpriseLocations,
    periodAllTransactions,
    periodAllExpenses,
    locationStocks
  ]);

  const selectedLocationAssetValue = useMemo(() => {
    if (!isEnterprise || !selectedEnterpriseLoc) return 0;
    return computeLocationInventoryAssetValue(locationStocks, selectedEnterpriseLoc.id);
  }, [isEnterprise, selectedEnterpriseLoc, locationStocks]);

  let fLabel = 'Semua Waktu';
  if (activeFilter === 'today') fLabel = 'Hari Ini';
  else if (activeFilter === 'yesterday') fLabel = 'Kemarin';
  else if (activeFilter === 'week') fLabel = 'Minggu Ini';
  else if (activeFilter === 'month') fLabel = 'Bulan Ini';
  else if (activeFilter === 'custom' && customDate) {
    fLabel = new Date(customDate).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
  }

  const totalFilteredExpense = useMemo(
    () => filteredExpenses.reduce((sum, exp) => sum + (Number(exp.nominal) || 0), 0),
    [filteredExpenses]
  );

  const handleAddExpense = async (payload) => {
    const operatorName = currentOperator?.name || 'Admin';
    const targetExpenseLoc =
      selectedEnterpriseLoc ||
      (isEnterprise ? enterpriseLocations.find((l) => l.type === 'outlet') : null);
    const resolvedOutletName =
      targetExpenseLoc?.name ||
      (isAllBranchesScope(effectiveActiveOutlet) ? 'Utama' : effectiveActiveOutlet);
    const resolvedLocationId = targetExpenseLoc?.id || currentOperator?.locationId || '';

    const created = isSimulationMode
      ? {
          id: `SIM-EXP-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          ...payload,
          outlet: resolvedOutletName,
          location_id: resolvedLocationId,
          created_by: operatorName,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString()
        }
      : await createExpense(
          {
            ...payload,
            outlet: resolvedOutletName,
            location_id: resolvedLocationId
          },
          operatorName
        );

    const nextList = [created, ...expenses];
    setExpenses(nextList);
    onExternalExpensesChange?.(nextList);
    showToast({
      title: 'Pengeluaran tercatat',
      message: `${created.judul_pengeluaran} (Rp ${Number(created.nominal).toLocaleString('id-ID')}) berhasil disimpan.`,
      variant: 'success'
    });
  };

  const handleUpdateExpense = async (id, payload) => {
    const updated = isSimulationMode
      ? {
          ...(expenses.find((e) => String(e.id) === String(id)) || {}),
          ...payload,
          id,
          updated_at: new Date().toISOString()
        }
      : await updateExpense(id, payload);

    const nextList = expenses.map((e) => (String(e.id) === String(id) ? updated : e));
    setExpenses(nextList);
    onExternalExpensesChange?.(nextList);
    showToast({
      title: 'Pengeluaran diperbarui',
      message: `${updated.judul_pengeluaran} berhasil diperbarui.`,
      variant: 'success'
    });
  };

  const handleDeleteExpense = async (id) => {
    const target = expenses.find((e) => String(e.id) === String(id));
    const confirmed = await showConfirm({
      title: 'Hapus Catatan Pengeluaran?',
      message: `Catatan "${target?.judul_pengeluaran || 'Pengeluaran'}" sebesar Rp ${Number(
        target?.nominal || 0
      ).toLocaleString('id-ID')} akan dihapus dari rekap periode.`,
      confirmText: 'Hapus',
      cancelText: 'Batal',
      variant: 'danger'
    });
    if (!confirmed) return;

    if (!isSimulationMode) {
      await deleteExpense(id);
    }
    const nextList = expenses.filter((e) => String(e.id) !== String(id));
    setExpenses(nextList);
    onExternalExpensesChange?.(nextList);
    showToast({
      title: 'Pengeluaran dihapus',
      message: `${target?.judul_pengeluaran || 'Catatan'} dihapus dari daftar.`,
      variant: 'info'
    });
  };

  const handleDownloadExpensesCsv = () => {
    if (filteredExpenses.length === 0) {
      showAlert({
        title: 'Belum Ada Pengeluaran',
        message: 'Belum ada data pengeluaran pada periode ini untuk diunduh sebagai CSV.',
        variant: 'info'
      });
      return;
    }
    let csvContent = 'Tanggal,Judul Pengeluaran,Kategori,Nominal,Catatan,Dicatat Oleh\n';
    filteredExpenses.forEach((exp) => {
      const safeTitle = String(exp.judul_pengeluaran || '').replace(/"/g, '""');
      const safeNote = String(exp.catatan || '').replace(/"/g, '""');
      csvContent += `${exp.tanggal},"${safeTitle}",${exp.kategori},${exp.nominal},"${safeNote}","${exp.created_by || 'Admin'}"\n`;
    });
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Pengeluaran_Stocko_${new Date().toISOString().split('T')[0]}.csv`;
    link.click();
    showToast({
      title: 'CSV Pengeluaran diunduh',
      message: `${filteredExpenses.length} catatan pengeluaran diekspor.`,
      variant: 'success'
    });
  };

  const paymentStats = filteredTransactions.reduce(
    (acc, tx) => {
      if (tx.kitchen_status === 'cancelled_waste' || tx.payment_method === 'refund_waste') {
        return acc;
      }
      const method = normalizePaymentMethodKey(tx.payment_method || 'cash');
      if (!acc.counts[method]) acc.counts[method] = 0;
      if (!acc.totals[method]) acc.totals[method] = 0;
      acc.counts[method] += 1;
      acc.totals[method] += Number(tx.total_amount) || 0;
      return acc;
    },
    {
      counts: { qris: 0, cash: 0, card: 0 },
      totals: { qris: 0, cash: 0, card: 0 }
    }
  );

  const displayMetrics = {
    ...metrics,
    revenue: filteredTransactions.reduce((sum, tx) => sum + (Number(tx.total_amount) || 0), 0),
    transactionCount: filteredTransactions.length,
    totalItemsSold: filteredTransactions.reduce((sum, tx) => {
      let itemSum = 0;
      if (tx.items) {
        tx.items.forEach(i => itemSum += Number(i.qty) || 0);
      }
      return sum + itemSum;
    }, 0),
    paymentBreakdown: paymentStats.counts,
    paymentTotals: paymentStats.totals,
    filterLabel: fLabel
  };

  const handleConfirmChangePayment = async ({ toMethod, reason }) => {
    if (!changingPaymentTx || !onChangePaymentMethod) return;
    const res = await onChangePaymentMethod({
      transaction: changingPaymentTx,
      toMethod,
      reason
    });
    if (res?.success && res.updatedTransaction) {
      setTransactions((prev) =>
        prev.map((tx) =>
          String(tx.id) === String(changingPaymentTx.id) ? res.updatedTransaction : tx
        )
      );
      setSelectedTx((prev) =>
        prev && String(prev.id) === String(changingPaymentTx.id)
          ? res.updatedTransaction
          : prev
      );
    }
  };

  const handleDownloadReport = () => {
    if (filteredTransactions.length === 0) {
      showAlert({
        title: 'Data Belum Tersedia',
        message: 'Belum ada data transaksi pada periode terpilih untuk diunduh sebagai CSV.',
        variant: 'info'
      });
      return;
    }
    let csvContent = "Tanggal,Waktu,ID Transaksi,Sumber/Meja,Metode Bayar,Total Item,Total Pendapatan\n";
    filteredTransactions.forEach(tx => {
      const dateObj = new Date(tx.created_at);
      const totalItem = tx.items ? tx.items.reduce((acc, curr) => acc + Number(curr.qty), 0) : 0;
      csvContent += `${dateObj.toLocaleDateString('id-ID')},${dateObj.toLocaleTimeString('id-ID')},${tx.id},"${tx.table_number || 'Kasir'}",${(tx.payment_method || 'cash').toUpperCase()},${totalItem},${tx.total_amount}\n`;
    });
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `Laporan_Stocko_${new Date().toISOString().split('T')[0]}.csv`;
    link.click();
    showToast({
      title: 'Laporan CSV berhasil diunduh',
      message: `${filteredTransactions.length} transaksi (${fLabel}) diekspor ke file CSV.`,
      variant: 'success'
    });
  };

  const formatDateTime = (dateStr) => {
    return new Date(dateStr).toLocaleDateString('id-ID', { 
      day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' 
    });
  };

  if (isLoading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] text-zinc-500 space-y-4">
        <Loader2 className="animate-spin text-[#E87F24]" size={40} />
        <p className="text-sm font-bold animate-pulse">Menghitung analitik data transaksi...</p>
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-16 relative">
      <ReportingHeader 
        onDownload={handleDownloadReport} 
        currentFilter={activeFilter} 
        setFilter={setFilter} 
        customDate={customDate}
        setCustomDate={setCustomDate}
        subscriptionPlan={subscriptionPlan}
        userRole={userRole}
        activeOutlet={effectiveActiveOutlet}
        onUpgradePlan={onUpgradePlan}
      />

      {/* Navigasi 3 Tab Profesional + Pilihan Lokasi Enterprise */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center p-1 bg-zinc-200/75 rounded-2xl border border-zinc-200 overflow-x-auto hide-scrollbar max-w-full">
          {[
            { id: 'overview', label: 'Ringkasan Keuangan', icon: BarChart3 },
            {
              id: 'transactions',
              label: 'Transaksi & Rekap',
              icon: ClipboardList,
              count: filteredTransactions.length
            },
            {
              id: 'expenses',
              label: 'Pengeluaran',
              icon: ReceiptText,
              count: filteredExpenses.length
            },
            ...(canViewBranchComparison
              ? [
                  {
                    id: 'branches',
                    label: 'Performa & Ranking Cabang',
                    icon: Building2,
                    count: enterpriseLocations.filter((l) => l.type === 'outlet').length
                  }
                ]
              : [])
          ].map((tab) => {
            const active = effectiveSubTab === tab.id;
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveSubTab(tab.id)}
                className={`relative px-4 py-2 rounded-xl text-xs font-extrabold inline-flex items-center gap-2 cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                  active ? 'text-[#F59E0B]' : 'text-[#52525B] hover:text-[#141414]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="reportingMainTabIndicator"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    className="absolute inset-0 bg-[#141414] rounded-xl shadow-sm"
                  />
                )}
                <Icon size={14} className="relative z-10 shrink-0" />
                <span className="relative z-10">{tab.label}</span>
                {typeof tab.count === 'number' && (
                  <span
                    className={`relative z-10 font-mono text-[10px] px-1.5 py-0.5 rounded-full ${
                      active
                        ? 'bg-[#F59E0B] text-[#141414]'
                        : 'bg-white text-[#141414] border border-zinc-200'
                    }`}
                  >
                    {tab.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

      </div>

      {/* Info Khusus Scope Warehouse */}
      {isEnterprise && isViewingWarehouseFinance && (
        <div className="bg-[#141414] text-white rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border border-zinc-800">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#F59E0B] text-[#141414] flex items-center justify-center shrink-0">
              <Warehouse size={18} />
            </div>
            <div>
              <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#F59E0B]">
                Pusat Biaya &amp; Aset Gudang
              </span>
              <h3 className="text-sm font-extrabold mt-0.5">{selectedEnterpriseLoc?.name}</h3>
              <p className="text-xs text-zinc-400">
                Gudang Pusat tidak memiliki transaksi penjualan kasir (omzet Rp 0). Fokus pemantauan pada nilai aset stok gudang dan belanja supplier pusat.
              </p>
            </div>
          </div>
          <div className="bg-zinc-900 border border-zinc-800 rounded-xl px-4 py-3 shrink-0">
            <span className="font-mono text-[10px] uppercase text-zinc-400 block">
              Nilai Aset Stok Gudang
            </span>
            <p className="text-lg font-extrabold font-mono text-[#F59E0B]">
              Rp {Math.round(selectedLocationAssetValue).toLocaleString('id-ID')}
            </p>
          </div>
        </div>
      )}

      <AnimatePresence mode="wait">
        {effectiveSubTab === 'overview' ? (
          <motion.div
            key="reporting-overview-tab"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            className="space-y-6"
          >
            {/* Ringkasan Arus Kas (Pemasukan vs Pengeluaran) */}
            <CashflowComparisonPanel
              totalIncome={displayMetrics.revenue}
              totalExpense={totalFilteredExpense}
              expenseCount={filteredExpenses.length}
              transactionCount={displayMetrics.transactionCount}
              filterLabel={fLabel}
              showExpenseShortcut
              onGoToExpenses={() => setActiveSubTab('expenses')}
              warehouseExpenseHintAmount={
                isEnterprise && !isViewingWarehouseFinance
                  ? branchComparisonRows.find((r) => r.type === 'warehouse')?.expense || 0
                  : 0
              }
              onViewBranchComparison={
                canViewBranchComparison && branchComparisonRows.length > 0
                  ? () => {
                      const el = document.getElementById('enterprise-branch-comparison');
                      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
                    }
                  : undefined
              }
            />

            <ReportingMetrics metrics={displayMetrics} businessType={businessType} />

            {canViewBranchComparison && branchComparisonRows.length > 0 && (
              <div
                id="enterprise-branch-comparison"
                className="bg-white border border-zinc-200 rounded-2xl p-5 shadow-sm space-y-4 scroll-mt-6"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-zinc-100 pb-3">
                  <div>
                    <h2 className="text-sm font-extrabold text-[#141414]">
                      Perbandingan Performa Gudang &amp; Cabang ({fLabel})
                    </h2>
                    <p className="text-[11px] text-[#52525B]">
                      Gudang Pusat dihitung sebagai pusat biaya &amp; aset stok; setiap Cabang Outlet dihitung omzet, pengeluaran, dan selisih kasnya.
                    </p>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-zinc-200 font-mono text-[10px] font-bold uppercase tracking-wider text-[#52525B]">
                        <th className="py-2.5 px-3">Lokasi</th>
                        <th className="py-2.5 px-3 text-right">Transaksi</th>
                        <th className="py-2.5 px-3 text-right">Omzet POS</th>
                        <th className="py-2.5 px-3 text-right">Pengeluaran</th>
                        <th className="py-2.5 px-3 text-right">Selisih Kas</th>
                        <th className="py-2.5 px-3 text-right">Nilai Aset Stok</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-100">
                      {branchComparisonRows.map((row) => (
                        <tr key={row.id} className="hover:bg-[#FAFAFA]">
                          <td className="py-3 px-3 font-bold text-[#141414] inline-flex items-center gap-2">
                            {row.type === 'warehouse' ? (
                              <Warehouse size={14} className="text-[#D97706] shrink-0" />
                            ) : (
                              <Store size={14} className="text-emerald-700 shrink-0" />
                            )}
                            <span>{row.name}</span>
                          </td>
                          <td className="py-3 px-3 text-right font-mono text-[#52525B]">
                            {row.type === 'warehouse' ? 'Pusat Stok' : `${row.txCount} transaksi`}
                          </td>
                          <td className="py-3 px-3 text-right font-mono font-bold text-[#141414]">
                            {row.type === 'warehouse'
                              ? '-'
                              : `Rp ${Math.round(row.revenue).toLocaleString('id-ID')}`}
                          </td>
                          <td className="py-3 px-3 text-right font-mono text-red-700 font-semibold">
                            Rp {Math.round(row.expense).toLocaleString('id-ID')}
                          </td>
                          <td
                            className={`py-3 px-3 text-right font-mono font-extrabold ${
                              row.type === 'warehouse'
                                ? 'text-[#52525B]'
                                : row.netProfit >= 0
                                ? 'text-emerald-700'
                                : 'text-red-700'
                            }`}
                          >
                            {row.type === 'warehouse'
                              ? 'Pusat Biaya'
                              : `Rp ${Math.round(row.netProfit).toLocaleString('id-ID')}`}
                          </td>
                          <td className="py-3 px-3 text-right font-mono font-bold text-[#141414]">
                            Rp {Math.round(row.stockAssetValue).toLocaleString('id-ID')}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </motion.div>
        ) : activeSubTab === 'transactions' ? (
          <motion.div
            key="reporting-transactions-tab"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            className="space-y-6"
          >
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <BestSellersTable bestSellers={bestSellers} />
              <TransactionHistory 
                transactions={filteredTransactions} 
                formatDateTime={formatDateTime} 
                onSelectTx={setSelectedTx}
                onChangePaymentTx={onChangePaymentMethod ? setChangingPaymentTx : undefined}
              />
            </div>

            {isStarter ? (
              <div className="bg-white border border-zinc-200 rounded-2xl p-6 sm:p-8 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-5">
                <div className="flex items-start gap-4">
                  <div className="w-12 h-12 rounded-2xl bg-[#FEF3C7] border border-[#FDE68A] text-[#B45309] flex items-center justify-center shrink-0">
                    <CalendarDays size={22} />
                  </div>
                  <div className="space-y-1.5">
                    <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-[#141414] text-[#F59E0B]">
                      <Lock size={10} /> Khusus Paket Pro &amp; Enterprise
                    </span>
                    <h3 className="text-lg font-extrabold text-[#141414] tracking-tight">
                      Rekap Penjualan Harian &amp; Menu Terlaris
                    </h3>
                    <p className="text-xs text-[#52525B] font-medium max-w-2xl leading-relaxed">
                      Lihat catatan penjualan lengkap per tanggal, peringkat menu paling laris harian, serta filter pilih tanggal penjualan bebas dengan upgrade ke <strong>Paket Pro</strong>.
                    </p>
                  </div>
                </div>

                {onUpgradePlan && (
                  <button
                    type="button"
                    onClick={() => onUpgradePlan('pro')}
                    className="px-5 py-3 rounded-xl bg-[#F59E0B] hover:bg-[#D97706] text-[#141414] text-xs font-extrabold inline-flex items-center justify-center gap-2 shrink-0 cursor-pointer shadow-sm transition-colors"
                  >
                    <Layers size={14} /> Aktifkan Paket Pro
                  </button>
                )}
              </div>
            ) : (
              <DailySalesHistoryPanel
                transactions={transactions}
                products={products}
                ingredients={ingredients}
                seasonalEvents={seasonalEvents}
                persistedDailyRows={
                  isEnterprise && !isAllBranchesScope(activeOutlet)
                    ? persistedDailyRows.filter((row) =>
                        row?.outlet || row?.outlet_name || row?.location_id
                          ? matchesEnterpriseLocation(row, activeOutlet, enterpriseLocations)
                          : true
                      )
                    : persistedDailyRows
                }
                businessType={businessType}
              />
            )}
          </motion.div>
        ) : effectiveSubTab === 'branches' && canViewBranchComparison ? (
          <motion.div
            key="reporting-branches-tab"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
          >
            <BranchPerformancePanel
              enterpriseLocations={enterpriseLocations}
              transactions={periodAllTransactions}
              expenses={periodAllExpenses}
              locationStocks={locationStocks}
              products={products}
              ingredients={ingredients}
              businessType={businessType}
              filterLabel={fLabel}
              offlinePendingTxCount={offlinePendingTxCount}
            />
          </motion.div>
        ) : (
          <motion.div
            key="reporting-expenses-tab"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            className="space-y-6"
          >
            <CashflowComparisonPanel
              totalIncome={displayMetrics.revenue}
              totalExpense={totalFilteredExpense}
              expenseCount={filteredExpenses.length}
              transactionCount={displayMetrics.transactionCount}
              filterLabel={fLabel}
            />
            <ExpenseManagerPanel
              expenses={filteredExpenses}
              filterLabel={fLabel}
              onAddExpense={handleAddExpense}
              onUpdateExpense={handleUpdateExpense}
              onDeleteExpense={handleDeleteExpense}
              onExportCsv={handleDownloadExpensesCsv}
            />
          </motion.div>
        )}
      </AnimatePresence>

      <ReceiptModal
        selectedTx={selectedTx} 
        onClose={() => setSelectedTx(null)} 
        formatDateTime={formatDateTime}
        onOpenChangePayment={
          onChangePaymentMethod
            ? (tx) => {
                setChangingPaymentTx(tx);
              }
            : undefined
        }
      />

      <ChangePaymentMethodModal
        isOpen={Boolean(changingPaymentTx)}
        onClose={() => setChangingPaymentTx(null)}
        targetLabel={
          changingPaymentTx
            ? `${changingPaymentTx.table_number || 'Kasir'} • #${String(changingPaymentTx.id || '').slice(-6)}`
            : 'Transaksi'
        }
        currentMethod={changingPaymentTx?.payment_method || 'cash'}
        amount={changingPaymentTx?.total_amount || 0}
        operatorName={currentOperator?.name || 'Admin'}
        onConfirm={handleConfirmChangePayment}
      />
    </div>
  );
}
