import { useState, useEffect, useMemo } from 'react';
import { Loader2, Lightbulb, Grid2x2 } from 'lucide-react';
import { fetchTransactions } from '../../../services/stockoService';
import { isAllBranchesScope, matchesEnterpriseLocation } from '../../../utils/enterpriseFinance';
import MenuEngineeringMatrix from './MenuEngineeringMatrix';
import AiInsightsPanel from './AiInsightsPanel';

export default function ProfitabilityAiModule({
  subscriptionPlan = 'pro',
  userRole = 'superadmin',
  activeOutlet = 'Semua Cabang (Terpusat)',
  enterpriseLocations = [],
  products = [],
  ingredients = [],
  priceHistory = [],
  stockMovements = [],
  seasonalEvents = [],
  businessType = 'fnb',
  isSimulationMode = false,
  externalTransactions = [],
  onNavigateTab
}) {
  const [isLoading, setIsLoading] = useState(!isSimulationMode);
  const [fetchedTransactions, setFetchedTransactions] = useState([]);
  const [period, setPeriod] = useState('all'); // 'all' | 'today' | 'month'
  const [activeView, setActiveView] = useState('ai'); // 'ai' | 'matrix'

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

  const transactions = useMemo(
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

  const filteredTransactions = useMemo(() => {
    const now = new Date();
    const isEnterpriseScoped =
      subscriptionPlan === 'enterprise' && !isAllBranchesScope(effectiveActiveOutlet);
    return transactions.filter((tx) => {
      if (
        isEnterpriseScoped &&
        !matchesEnterpriseLocation(tx, effectiveActiveOutlet, enterpriseLocations)
      ) {
        return false;
      }
      const txDate = new Date(tx.created_at);
      if (period === 'today') return txDate.toDateString() === now.toDateString();
      if (period === 'month') {
        return txDate.getMonth() === now.getMonth() && txDate.getFullYear() === now.getFullYear();
      }
      return true;
    });
  }, [transactions, period, subscriptionPlan, effectiveActiveOutlet, enterpriseLocations]);

  if (isLoading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] text-[#52525B] space-y-4">
        <Loader2 className="animate-spin text-[#D97706]" size={40} />
        <p className="text-sm font-bold">Menghitung modal bahan, keuntungan, &amp; saran bisnis...</p>
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-16">
      {/* Header Halaman */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 pb-5 border-b border-[#E5E5E5]">
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#141414]">
            Analisis Keuntungan &amp; Saran AI
          </h1>
          <p className="text-[#52525B] text-xs sm:text-[13px] font-medium mt-1">
            Lihat menu mana yang paling laku dan paling untung, serta panduan singkat untuk meningkatkan laba usaha.
          </p>
          {subscriptionPlan === 'enterprise' && (
            <span className="mt-2 inline-flex items-center px-2.5 py-0.5 rounded-lg bg-[#FEF3C7] border border-[#FDE68A] text-[#B45309] font-mono text-[10px] font-bold">
              {userRole === 'finance'
                ? `Cabang Tugas: ${effectiveActiveOutlet}`
                : `Lokasi: ${effectiveActiveOutlet}`}
            </span>
          )}
        </div>

        <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2.5 shrink-0 w-full xl:w-auto">
          {/* Period Filter */}
          <div className="grid grid-cols-3 sm:flex items-center bg-zinc-200/70 p-1 rounded-xl w-full sm:w-auto">
            {[
              { id: 'all', label: 'Semua' },
              { id: 'month', label: 'Bulan Ini' },
              { id: 'today', label: 'Hari Ini' }
            ].map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setPeriod(p.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-all text-center whitespace-nowrap ${
                  period === p.id ? 'bg-[#141414] text-white shadow-sm' : 'text-[#52525B] hover:text-[#141414]'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          {/* Sub-View Switcher */}
          <div className="grid grid-cols-2 sm:flex items-center bg-zinc-200/70 p-1 rounded-xl w-full sm:w-auto">
            <button
              type="button"
              onClick={() => setActiveView('ai')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-all whitespace-nowrap ${
                activeView === 'ai' ? 'bg-[#F59E0B] text-[#141414] shadow-sm' : 'text-[#52525B] hover:text-[#141414]'
              }`}
            >
              <Lightbulb size={13} className="shrink-0" /> Saran Asisten AI
            </button>
            <button
              type="button"
              onClick={() => setActiveView('matrix')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-all whitespace-nowrap ${
                activeView === 'matrix' ? 'bg-[#F59E0B] text-[#141414] shadow-sm' : 'text-[#52525B] hover:text-[#141414]'
              }`}
            >
              <Grid2x2 size={13} className="shrink-0" /> {businessType === 'retail' ? 'Peta Produk' : 'Peta Menu'}
            </button>
          </div>
        </div>
      </div>

      {activeView === 'ai' ? (
        <AiInsightsPanel
          products={products}
          ingredients={ingredients}
          transactions={filteredTransactions}
          priceHistory={priceHistory}
          stockMovements={stockMovements}
          seasonalEvents={seasonalEvents}
          businessType={businessType}
          onNavigateTab={onNavigateTab}
        />
      ) : (
        <MenuEngineeringMatrix
          products={products}
          ingredients={ingredients}
          transactions={filteredTransactions}
          businessType={businessType}
        />
      )}
    </div>
  );
}
