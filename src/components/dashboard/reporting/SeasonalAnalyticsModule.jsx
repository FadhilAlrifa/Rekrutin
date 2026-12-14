import { useState, useEffect, useMemo } from 'react';
import {
  CalendarRange,
  TrendingUp,
  Package,
  Sparkles,
  Plus,
  Trash2,
  Loader2,
  ArrowUpRight,
  ArrowDownRight,
  AlertTriangle,
  CheckCircle2,
  CalendarClock,
  History,
  Store
} from 'lucide-react';
import {
  fetchTransactions,
  createSeasonalEvent,
  deleteSeasonalEvent
} from '../../../services/stockoService';
import {
  aggregatePeriodAnalytics,
  analyzeSeasonalPerformance,
  computeSeasonalDemandForecast,
  getUpcomingHolidayReminders
} from '../../../utils/seasonalForecasting';
import {
  isAllBranchesScope,
  matchesEnterpriseLocation
} from '../../../utils/enterpriseFinance';

const GRANULARITY_LABELS = {
  daily: 'Harian',
  weekly: 'Mingguan',
  monthly: 'Bulanan',
  yearly: 'Tahunan'
};

export default function SeasonalAnalyticsModule({
  subscriptionPlan = 'pro',
  userRole = 'superadmin',
  activeOutlet = 'Semua Cabang (Terpusat)',
  onChangeActiveOutlet,
  enterpriseLocations = [],
  products = [],
  ingredients = [],
  stockMovements = [],
  seasonalEvents = [],
  setSeasonalEvents,
  currentOperator,
  onNavigateTab,
  onOpenHolidayReminder,
  businessType = 'fnb',
  isSimulationMode = false,
  externalTransactions = []
}) {
  const [isLoading, setIsLoading] = useState(!isSimulationMode);
  const [fetchedTransactions, setFetchedTransactions] = useState([]);
  const [granularity, setGranularity] = useState('daily'); // 'daily' | 'weekly' | 'monthly' | 'yearly'
  const [selectedEventId, setSelectedEventId] = useState(seasonalEvents[0]?.id || 'EVT-RAMADAN');
  const [horizonDays, setHorizonDays] = useState(14);
  const [seasonMode, setSeasonMode] = useState('peak'); // 'peak' | 'normal' | 'low'
  const [manualDailyTarget, setManualDailyTarget] = useState('');

  const [showAddEvent, setShowAddEvent] = useState(false);
  const [newEvent, setNewEvent] = useState(() => ({
    name: '',
    category: 'holiday',
    startDate: new Date().toISOString().slice(0, 10),
    endDate: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10),
    expectedLiftPct: '35',
    notes: ''
  }));

  useEffect(() => {
    if (isSimulationMode) return undefined;
    let active = true;
    fetchTransactions().then((txData) => {
      if (active) {
        setFetchedTransactions(txData || []);
        setIsLoading(false);
      }
    });
    return () => {
      active = false;
    };
  }, [isSimulationMode]);

  const rawTransactions = useMemo(
    () =>
      isSimulationMode
        ? Array.isArray(externalTransactions)
          ? externalTransactions
          : []
        : fetchedTransactions,
    [isSimulationMode, externalTransactions, fetchedTransactions]
  );

  const effectiveActiveOutlet = useMemo(() => {
    if (subscriptionPlan !== 'enterprise') return activeOutlet;
    if (userRole === 'finance') {
      const assignedLoc =
        enterpriseLocations.find(
          (l) =>
            l.type === 'outlet' &&
            String(l.name || '').trim().toLowerCase() ===
              String(activeOutlet || '').trim().toLowerCase()
        ) || enterpriseLocations.find((l) => l.type === 'outlet');
      return assignedLoc?.name || activeOutlet;
    }
    return activeOutlet;
  }, [subscriptionPlan, userRole, activeOutlet, enterpriseLocations]);

  const isEnterpriseScoped =
    subscriptionPlan === 'enterprise' && !isAllBranchesScope(effectiveActiveOutlet);

  const transactions = useMemo(() => {
    if (!isEnterpriseScoped) return rawTransactions;
    return rawTransactions.filter((tx) =>
      matchesEnterpriseLocation(tx, effectiveActiveOutlet, enterpriseLocations)
    );
  }, [rawTransactions, isEnterpriseScoped, effectiveActiveOutlet, enterpriseLocations]);

  const scopedStockMovements = useMemo(() => {
    if (!isEnterpriseScoped) return stockMovements;
    return (stockMovements || []).filter((mv) => {
      if (!mv?.outlet && !mv?.outlet_name && !mv?.location_id && !mv?.locationId) return false;
      return matchesEnterpriseLocation(mv, effectiveActiveOutlet, enterpriseLocations);
    });
  }, [stockMovements, isEnterpriseScoped, effectiveActiveOutlet, enterpriseLocations]);

  const avgMenuPrice = useMemo(() => {
    const priced = (products || []).filter((p) => Number(p?.price) > 0);
    if (priced.length === 0) return 25000;
    return Math.round(priced.reduce((sum, p) => sum + Number(p.price), 0) / priced.length);
  }, [products]);

  const parsedDailyTarget = Math.max(0, Number(manualDailyTarget) || 0);

  const periodData = useMemo(
    () =>
      aggregatePeriodAnalytics(transactions, scopedStockMovements, granularity, products, ingredients),
    [transactions, scopedStockMovements, granularity, products, ingredients]
  );

  const seasonalComparisons = useMemo(() => {
    const comparisons = analyzeSeasonalPerformance(transactions, seasonalEvents, {
      manualDailyPortions: parsedDailyTarget,
      avgMenuPrice
    });
    const { allEventsWithStatus } = getUpcomingHolidayReminders(seasonalEvents);
    const statusMap = new Map(allEventsWithStatus.map((e) => [String(e.id), e]));
    return comparisons.map((c) => ({
      ...c,
      reminderMeta: statusMap.get(String(c.id)) || null
    }));
  }, [transactions, seasonalEvents, parsedDailyTarget, avgMenuPrice]);

  const forecast = useMemo(
    () =>
      computeSeasonalDemandForecast(
        ingredients,
        products,
        transactions,
        scopedStockMovements,
        seasonalEvents,
        selectedEventId,
        horizonDays,
        seasonMode,
        parsedDailyTarget
      ),
    [
      ingredients,
      products,
      transactions,
      scopedStockMovements,
      seasonalEvents,
      selectedEventId,
      horizonDays,
      seasonMode,
      parsedDailyTarget
    ]
  );

  const maxRevenue = useMemo(
    () => Math.max(1, ...periodData.series.map((s) => s.revenue)),
    [periodData.series]
  );
  const maxStockOut = useMemo(
    () => Math.max(1, ...periodData.series.map((s) => s.stockOutQty)),
    [periodData.series]
  );

  const handleAddEvent = async (e) => {
    e.preventDefault();
    if (!newEvent.name.trim() || !newEvent.startDate || !newEvent.endDate) return;
    const created = isSimulationMode
      ? {
          id: `SIM-EVT-${Date.now()}`,
          name: newEvent.name.trim(),
          category: newEvent.category || 'holiday',
          startDate: newEvent.startDate,
          endDate: newEvent.endDate,
          expectedLiftPct: Number(newEvent.expectedLiftPct) || 0,
          notes: newEvent.notes || '',
          createdBy: currentOperator?.name || 'Simulasi'
        }
      : await createSeasonalEvent(newEvent, currentOperator?.name || 'Owner');
    setSeasonalEvents((prev) => [...prev, created]);
    setSelectedEventId(created.id);
    setShowAddEvent(false);
    setNewEvent({
      name: '',
      category: 'holiday',
      startDate: new Date().toISOString().slice(0, 10),
      endDate: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10),
      expectedLiftPct: '35',
      notes: ''
    });
  };

  const handleRemoveEvent = async (id) => {
    if (isSimulationMode) {
      const next = seasonalEvents.filter((ev) => String(ev.id) !== String(id));
      setSeasonalEvents(next);
      if (selectedEventId === id && next.length > 0) {
        setSelectedEventId(next[0].id);
      }
      return;
    }
    const next = await deleteSeasonalEvent(id);
    setSeasonalEvents(next);
    if (selectedEventId === id && next.length > 0) {
      setSelectedEventId(next[0].id);
    }
  };

  if (isLoading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] text-[#52525B] space-y-4">
        <Loader2 className="animate-spin text-[#D97706]" size={40} />
        <p className="text-sm font-bold">Menganalisis Tren Historis & Proyeksi Musiman...</p>
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-16">
      {/* Header */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 pb-5 border-b border-[#E5E5E5]">
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#141414]">
            Analisis Hari Besar &amp; Perkiraan Stok
          </h1>
          <p className="text-[#52525B] text-xs sm:text-[13px] font-medium mt-1">
            Lihat riwayat penjualan harian sampai tahunan, tandai momen hari besar, dan perkirakan stok bahan yang perlu disiapkan.
          </p>
          {subscriptionPlan === 'enterprise' && (
            <span className="mt-2 inline-flex items-center px-2.5 py-0.5 rounded-lg bg-[#FEF3C7] border border-[#FDE68A] text-[#B45309] font-mono text-[10px] font-bold">
              {userRole === 'finance'
                ? `Cabang Tugas: ${effectiveActiveOutlet}`
                : `Lokasi: ${effectiveActiveOutlet}`}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {subscriptionPlan === 'enterprise' &&
            userRole === 'superadmin' &&
            enterpriseLocations.length > 0 &&
            onChangeActiveOutlet && (
              <div className="flex items-center gap-2 bg-white border border-zinc-200 rounded-xl px-3 py-1.5 shadow-sm">
                <Store size={14} className="text-[#D97706] shrink-0" />
                <select
                  aria-label="Pilih cabang jadwal musiman"
                  value={
                    isAllBranchesScope(effectiveActiveOutlet)
                      ? 'Semua Cabang (Terpusat)'
                      : enterpriseLocations.some((l) => l.name === effectiveActiveOutlet)
                      ? effectiveActiveOutlet
                      : 'Semua Cabang (Terpusat)'
                  }
                  onChange={(e) => onChangeActiveOutlet(e.target.value)}
                  className="bg-transparent text-xs font-extrabold text-[#141414] cursor-pointer focus:outline-none"
                >
                  <option value="Semua Cabang (Terpusat)">Semua Cabang (Terpusat)</option>
                  {enterpriseLocations.map((loc) => (
                    <option key={loc.id} value={loc.name}>
                      {loc.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

          {/* Multi-Period Selector */}
          <div className="flex items-center bg-zinc-200/70 p-1 rounded-xl shrink-0 overflow-x-auto hide-scrollbar w-fit max-w-full">
            {[
              { id: 'daily', label: 'Harian' },
              { id: 'weekly', label: 'Mingguan' },
              { id: 'monthly', label: 'Bulanan' },
              { id: 'yearly', label: 'Tahunan' }
            ].map((g) => (
              <button
                key={g.id}
                type="button"
                onClick={() => setGranularity(g.id)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-all whitespace-nowrap shrink-0 ${
                  granularity === g.id
                    ? 'bg-[#141414] text-[#F59E0B] shadow-sm'
                    : 'text-[#52525B] hover:text-[#141414]'
                }`}
              >
                {g.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Mode Estimasi Awal untuk Toko Baru / Simulasi Target Harian */}
      <div className="bg-[#FEF3C7]/45 border border-[#FDE68A] rounded-2xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-[10px] font-extrabold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-[#141414] text-[#F59E0B]">
              {forecast.isNewStoreEstimate ? 'Mode Estimasi Toko Baru' : 'Berbasis Riwayat Toko'}
            </span>
            <span className="text-[11px] font-bold text-[#B45309]">
              {parsedDailyTarget > 0
                ? `Menggunakan target manual ${parsedDailyTarget} ${businessType === 'retail' ? 'unit' : 'porsi'}/hari`
                : forecast.validTxCount < 5
                ? 'Belum ada data tahun lalu — perkiraan dihitung dari target awal'
                : `Dihitung dari ${forecast.validTxCount} transaksi pada ${forecast.observationDays} hari aktif`}
            </span>
          </div>
          <p className="text-xs text-[#52525B] font-medium leading-relaxed">
            {forecast.validTxCount < 5
              ? 'Karena usaha masih baru dan belum punya data tahun lalu, masukkan perkiraan target penjualan harian di samping agar sistem bisa menghitung kebutuhan belanja bahan saat hari besar.'
              : 'Anda juga bisa mengisi target penjualan harian di samping untuk menyimulasikan persiapan stok jika ada promo atau lonjakan pengunjung.'}
          </p>
        </div>

        <div className="flex items-center gap-2 bg-white border border-[#FDE68A] rounded-xl px-3.5 py-2 shrink-0">
          <label
            htmlFor="manual-daily-target"
            className="text-[11px] font-bold text-[#141414] whitespace-nowrap"
          >
            Target {businessType === 'retail' ? 'Unit' : 'Porsi'} / Hari:
          </label>
          <input
            id="manual-daily-target"
            type="number"
            min="0"
            max="5000"
            placeholder="Auto"
            value={manualDailyTarget}
            onChange={(e) => setManualDailyTarget(e.target.value)}
            className="w-20 bg-[#FAFAFA] border border-zinc-200 rounded-lg px-2.5 py-1 text-xs font-mono font-extrabold text-[#141414] focus:outline-none focus:border-[#F59E0B]"
          />
          {manualDailyTarget !== '' && (
            <button
              type="button"
              onClick={() => setManualDailyTarget('')}
              className="text-[10px] font-bold text-[#52525B] hover:text-[#141414] cursor-pointer"
            >
              Reset
            </button>
          )}
        </div>
      </div>

      {/* KPI Ringkas Periode */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white border border-zinc-200 rounded-2xl p-5 shadow-sm">
          <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#52525B]">
            Total Omzet ({GRANULARITY_LABELS[granularity] || 'Harian'})
          </p>
          <p className="text-2xl font-extrabold font-mono text-[#141414] mt-1.5">
            Rp {periodData.totals.revenue.toLocaleString('id-ID')}
          </p>
          <p className="text-[11px] text-[#52525B] font-medium mt-1">
            {periodData.totals.orders} transaksi ({periodData.totals.itemsSold} {businessType === 'retail' ? 'unit' : 'porsi'})
          </p>
        </div>

        <div className="bg-white border border-zinc-200 rounded-2xl p-5 shadow-sm">
          <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#52525B]">
            Pergerakan Bahan Keluar
          </p>
          <p className="text-2xl font-extrabold font-mono text-[#141414] mt-1.5">
            {periodData.totals.stockOutQty} <span className="text-xs font-bold text-[#52525B]">unit</span>
          </p>
          <p className="text-[11px] text-[#52525B] font-medium mt-1">
            Masuk/Belanja: +{periodData.totals.stockInQty} unit
          </p>
        </div>

        <div className="bg-white border border-zinc-200 rounded-2xl p-5 shadow-sm">
          <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#52525B]">
            Bahan Perlu Disiapkan
          </p>
          <p className="text-2xl font-extrabold font-mono text-[#B45309] mt-1.5">
            {forecast.summary.raiseBufferCount} Bahan
          </p>
          <p className="text-[11px] text-[#52525B] font-medium mt-1">
            Estimasi belanja: Rp {forecast.summary.priorityRestockCost.toLocaleString('id-ID')}
          </p>
        </div>

        <div className="bg-white border border-zinc-200 rounded-2xl p-5 shadow-sm">
          <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#52525B]">
            Kerugian Bahan Terbuang
          </p>
          <p className="text-2xl font-extrabold font-mono text-red-600 mt-1.5">
            Rp {periodData.totals.wasteCost.toLocaleString('id-ID')}
          </p>
          <p className="text-[11px] text-[#52525B] font-medium mt-1">
            Tercatat dari pembatalan pesanan di dapur
          </p>
        </div>
      </div>

      {/* Grafik Multi-Periode: Penjualan vs Konsumsi Bahan */}
      <div className="bg-white border border-zinc-200 rounded-2xl p-6 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-zinc-100 pb-4">
          <div>
            <h2 className="text-base font-extrabold text-[#141414] flex items-center gap-2">
              <TrendingUp size={18} className="text-[#D97706]" /> Tren Penjualan &amp; Konsumsi Bahan Baku
            </h2>
            <p className="text-xs text-[#52525B] font-medium">
              Perbandingan omzet penjualan (batang gelap) dan konsumsi stok bahan baku (batang amber) per periode.
            </p>
          </div>
          <div className="flex items-center gap-4 text-[11px] font-bold">
            <span className="inline-flex items-center gap-1.5 text-[#141414]">
              <span className="w-2.5 h-2.5 rounded-sm bg-[#141414]" /> Omzet Penjualan
            </span>
            <span className="inline-flex items-center gap-1.5 text-[#B45309]">
              <span className="w-2.5 h-2.5 rounded-sm bg-[#F59E0B]" /> Konsumsi Bahan
            </span>
          </div>
        </div>

        <div className="overflow-x-auto pb-2">
          <div className="min-w-[560px] flex items-end justify-between gap-2 h-52 pt-6 px-2 border-b border-zinc-200">
            {periodData.series.map((bar) => {
              const revPct = Math.max(4, Math.round((bar.revenue / maxRevenue) * 100));
              const stockPct = Math.max(4, Math.round((bar.stockOutQty / maxStockOut) * 100));
              return (
                <div key={bar.key} className="flex-1 flex flex-col items-center gap-2 group">
                  <div className="w-full flex items-end justify-center gap-1 h-36">
                    <div
                      title={`Omzet: Rp ${bar.revenue.toLocaleString('id-ID')}`}
                      style={{ height: `${revPct}%` }}
                      className="w-3 sm:w-4 bg-[#141414] rounded-t-md transition-all group-hover:bg-zinc-700"
                    />
                    <div
                      title={`Konsumsi Bahan: ${bar.stockOutQty} unit`}
                      style={{ height: `${stockPct}%` }}
                      className="w-3 sm:w-4 bg-[#F59E0B] rounded-t-md transition-all group-hover:bg-[#D97706]"
                    />
                  </div>
                  <div className="text-center">
                    <p className="font-mono text-[10px] font-bold text-[#141414] whitespace-nowrap">
                      {bar.label}
                    </p>
                    <p className="font-mono text-[9px] text-[#52525B]">
                      {bar.orders} nota
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Kalender Seasonal Event Tagging & Baseline vs Seasonal Lift */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 bg-white border border-zinc-200 rounded-2xl p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between gap-2 border-b border-zinc-100 pb-3.5">
            <div>
              <h2 className="text-sm font-extrabold text-[#141414] flex items-center gap-2">
                <CalendarRange size={16} className="text-[#D97706]" /> Kalender Hari Besar &amp; Promo
              </h2>
              <p className="text-[11px] text-[#52525B] font-medium">
                Tandai momen ramai untuk memperkirakan lonjakan penjualan.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowAddEvent((v) => !v)}
              className="px-3 py-1.5 rounded-xl bg-[#F59E0B] hover:bg-[#D97706] text-[#141414] text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer transition-colors"
            >
              <Plus size={13} /> Event Baru
            </button>
          </div>

          {showAddEvent && (
            <form onSubmit={handleAddEvent} className="bg-[#FAFAFA] border border-zinc-200 rounded-xl p-4 space-y-3">
              <div>
                <label className="block text-[10px] font-bold uppercase text-[#52525B] mb-1">
                  Nama Event / Musim
                </label>
                <input
                  type="text"
                  required
                  placeholder="Contoh: Promo Akhir Tahun / Ramadan"
                  value={newEvent.name}
                  onChange={(e) => setNewEvent({ ...newEvent, name: e.target.value })}
                  className="w-full bg-white border border-zinc-200 rounded-lg px-3 py-2 text-xs font-semibold text-[#141414] focus:outline-none focus:border-[#F59E0B]"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10px] font-bold uppercase text-[#52525B] mb-1">
                    Mulai
                  </label>
                  <input
                    type="date"
                    required
                    value={newEvent.startDate}
                    onChange={(e) => setNewEvent({ ...newEvent, startDate: e.target.value })}
                    className="w-full bg-white border border-zinc-200 rounded-lg px-2.5 py-2 text-xs font-semibold text-[#141414]"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase text-[#52525B] mb-1">
                    Selesai
                  </label>
                  <input
                    type="date"
                    required
                    value={newEvent.endDate}
                    onChange={(e) => setNewEvent({ ...newEvent, endDate: e.target.value })}
                    className="w-full bg-white border border-zinc-200 rounded-lg px-2.5 py-2 text-xs font-semibold text-[#141414]"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10px] font-bold uppercase text-[#52525B] mb-1">
                    Kategori
                  </label>
                  <select
                    value={newEvent.category}
                    onChange={(e) => setNewEvent({ ...newEvent, category: e.target.value })}
                    className="w-full bg-white border border-zinc-200 rounded-lg px-2.5 py-2 text-xs font-semibold text-[#141414]"
                  >
                    <option value="religious">Ramadan / Keagamaan</option>
                    <option value="holiday">Hari Raya / Libur Nasional</option>
                    <option value="school_holiday">Libur Sekolah</option>
                    <option value="promo">Promo Akhir Pekan</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase text-[#52525B] mb-1">
                    Perkiraan Kenaikan (%)
                  </label>
                  <input
                    type="number"
                    min="-50"
                    max="300"
                    value={newEvent.expectedLiftPct}
                    onChange={(e) => setNewEvent({ ...newEvent, expectedLiftPct: e.target.value })}
                    className="w-full bg-white border border-zinc-200 rounded-lg px-2.5 py-2 text-xs font-mono font-bold text-[#141414]"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddEvent(false)}
                  className="px-3 py-1.5 text-xs font-bold text-[#52525B] cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 rounded-lg bg-[#141414] text-[#F59E0B] text-xs font-bold cursor-pointer"
                >
                  Simpan Event
                </button>
              </div>
            </form>
          )}

          <div className="space-y-2.5 max-h-[390px] overflow-y-auto pr-1">
            {seasonalComparisons.map((evt) => {
              const isSelected = selectedEventId === evt.id;
              return (
                <div
                  key={evt.id}
                  onClick={() => {
                    setSelectedEventId(evt.id);
                    setSeasonMode('peak');
                  }}
                  className={`p-3.5 rounded-xl border transition-all cursor-pointer ${
                    isSelected
                      ? 'bg-[#FEF3C7] border-[#F59E0B]'
                      : 'bg-[#FAFAFA] border-zinc-200 hover:border-zinc-300'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-extrabold text-[#141414]">{evt.name}</span>
                        {evt.reminderMeta?.isReminderActive && (
                          <span className="inline-flex items-center gap-1 font-mono text-[9px] font-extrabold px-2 py-0.5 rounded-full bg-[#F59E0B] text-[#141414]">
                            <CalendarClock size={10} /> {evt.reminderMeta.countdownBadge} Reminder
                          </span>
                        )}
                        <span
                          className={`font-mono text-[10px] font-bold px-2 py-0.5 rounded-md border inline-flex items-center gap-0.5 ${
                            evt.effectiveLiftPct >= 0
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-red-50 text-red-700 border-red-200'
                          }`}
                        >
                          {evt.effectiveLiftPct >= 0 ? (
                            <ArrowUpRight size={10} />
                          ) : (
                            <ArrowDownRight size={10} />
                          )}
                          {evt.effectiveLiftPct >= 0 ? `+${evt.effectiveLiftPct}%` : `${evt.effectiveLiftPct}%`}
                        </span>
                      </div>
                      <p className="font-mono text-[10px] text-[#52525B] mt-1">
                        {evt.startDate} s.d. {evt.endDate}
                        {evt.reminderMeta?.triggerDateIso && !evt.reminderMeta.isReminderActive && evt.reminderMeta.daysUntilStart > 14
                          ? ` • Pengingat H-14 mulai ${evt.reminderMeta.triggerDateIso}`
                          : ''}
                      </p>
                      <p className="text-[11px] text-[#52525B] mt-1">
                        Hari Biasa: Rp {evt.baselineDailyRevenue.toLocaleString('id-ID')}/hr →{' '}
                        <span className="font-bold text-[#141414]">
                          Rp {evt.projectedDailyRevenue.toLocaleString('id-ID')}/hr
                        </span>
                        {evt.hasActualData ? ' (Aktual)' : evt.isEstimatedBaseline ? ' (Estimasi Awal)' : ' (Perkiraan)'}
                      </p>
                      {onOpenHolidayReminder && evt.hasActualData && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onOpenHolidayReminder(evt);
                          }}
                          className="mt-2 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white hover:bg-[#FEF3C7] border border-[#E5E5E5] hover:border-[#F59E0B] text-[10px] font-bold text-[#141414] cursor-pointer transition-colors"
                        >
                          <History size={11} className="text-[#D97706]" /> Lihat Catatan Pembelian Sebelumnya
                        </button>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleRemoveEvent(evt.id);
                      }}
                      className="p-1.5 text-zinc-400 hover:text-red-600 cursor-pointer"
                      aria-label={`Hapus ${evt.name}`}
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Demand Forecasting & Stock Recommendation */}
        <div className="lg:col-span-7 bg-white border border-zinc-200 rounded-2xl p-6 shadow-sm space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-zinc-100 pb-3.5">
            <div>
              <h2 className="text-sm font-extrabold text-[#141414] flex items-center gap-2">
                <Package size={16} className="text-[#D97706]" /> Perkiraan Kebutuhan Stok
              </h2>
              <p className="text-[11px] text-[#52525B] font-medium">
                Skenario:{' '}
                <span className="font-bold text-[#141414]">
                  {seasonMode === 'peak'
                    ? `${forecast.selectedEvent?.name || 'Hari Besar'} (+${forecast.liftPct}%)`
                    : seasonMode === 'low'
                    ? 'Hari Sepi (-20%)'
                    : 'Hari Biasa (0%)'}
                </span>
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={seasonMode}
                onChange={(e) => setSeasonMode(e.target.value)}
                className="bg-[#FAFAFA] border border-zinc-200 rounded-lg px-2.5 py-1.5 text-[11px] font-bold text-[#141414] cursor-pointer"
              >
                <option value="peak">Musim Ramai (Hari Besar)</option>
                <option value="normal">Hari Biasa</option>
                <option value="low">Hari Sepi (-20%)</option>
              </select>

              <select
                value={horizonDays}
                onChange={(e) => setHorizonDays(Number(e.target.value))}
                className="bg-[#FAFAFA] border border-zinc-200 rounded-lg px-2.5 py-1.5 text-[11px] font-bold text-[#141414] cursor-pointer"
              >
                <option value={7}>Perkiraan 7 Hari</option>
                <option value={14}>Perkiraan 14 Hari</option>
                <option value={30}>Perkiraan 30 Hari</option>
              </select>
            </div>
          </div>

          <div className="overflow-x-auto max-h-[340px]">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-zinc-200 font-mono text-[10px] font-bold uppercase text-[#52525B] sticky top-0 bg-white">
                  <th className="py-2.5 px-2">Bahan Baku</th>
                  <th className="py-2.5 px-2">Stok / Min</th>
                  <th className="py-2.5 px-2">Kebutuhan {horizonDays} Hari</th>
                  <th className="py-2.5 px-2">Stok Aman Min</th>
                  <th className="py-2.5 px-2">Saran Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 text-xs">
                {forecast.ingredientForecasts.map((item) => {
                  const isRaise = item.bufferAction === 'Siapkan Belanja Stok';
                  const isLow = item.bufferAction === 'Pantau Stok (Hari Sepi)';
                  return (
                    <tr key={item.ingredientId} className="hover:bg-[#FAFAFA]">
                      <td className="py-3 px-2 font-bold text-[#141414]">
                        {item.name}
                        <span className="block font-mono text-[10px] font-normal text-[#52525B]">
                          ~{item.baselineDailyUsage} {item.unit}/hari
                        </span>
                      </td>
                      <td className="py-3 px-2 font-mono text-[#141414]">
                        {item.currentStock} {item.unit}
                        <span className="block text-[10px] text-[#52525B]">Min: {item.minLimit}</span>
                      </td>
                      <td className="py-3 px-2 font-mono font-bold text-[#141414]">
                        {item.projectedNeed} {item.unit}
                        {item.deficitQty > 0 && (
                          <span className="block text-[10px] text-red-600">
                            Kurang {item.deficitQty} {item.unit}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-2 font-mono font-bold text-[#B45309]">
                        {item.recommendedBuffer} {item.unit}
                      </td>
                      <td className="py-3 px-2">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg font-mono text-[10px] font-bold border ${
                            isRaise
                              ? 'bg-[#FEF3C7] text-[#B45309] border-[#FDE68A]'
                              : isLow
                              ? 'bg-sky-50 text-sky-700 border-sky-200'
                              : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          }`}
                        >
                          {isRaise ? (
                            <AlertTriangle size={11} />
                          ) : (
                            <CheckCircle2 size={11} />
                          )}
                          {item.bufferAction}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Menu Prioritas Saat Periode Terpilih */}
          <div className="pt-3 border-t border-zinc-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#52525B] flex items-center gap-1.5">
                <Sparkles size={12} className="text-[#D97706]" /> Fokus Menu Periode Ini
              </p>
              <div className="flex flex-wrap gap-1.5">
                {forecast.menuRecommendations.slice(0, 3).map((m) => (
                  <span
                    key={m.id}
                    className="text-[11px] font-semibold bg-[#FAFAFA] border border-zinc-200 px-2.5 py-1 rounded-lg text-[#141414]"
                  >
                    {m.name} ({m.grossMarginPct}% • {m.strategy})
                  </span>
                ))}
              </div>
            </div>
            {onNavigateTab && (
              <button
                type="button"
                onClick={() => onNavigateTab('inventory')}
                className="px-4 py-2 rounded-xl bg-[#141414] hover:bg-zinc-800 text-[#F59E0B] text-xs font-bold shrink-0 cursor-pointer transition-colors"
              >
                Buka Stok Gudang
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
