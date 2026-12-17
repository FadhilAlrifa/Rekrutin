import { calculateMenuCogs } from './cogsCalculator';

export function isAllBranchesScope(activeOutlet) {
  return !activeOutlet || activeOutlet === 'Semua Cabang (Terpusat)';
}

export function findSelectedEnterpriseLocation(activeOutlet, enterpriseLocations = []) {
  if (isAllBranchesScope(activeOutlet)) return null;
  const target = String(activeOutlet).trim().toLowerCase();
  return (
    enterpriseLocations.find(
      (loc) => String(loc.name || '').trim().toLowerCase() === target
    ) || null
  );
}

export function matchesEnterpriseLocation(record, activeOutlet, enterpriseLocations = []) {
  if (isAllBranchesScope(activeOutlet)) return true;
  const selectedLoc = findSelectedEnterpriseLocation(activeOutlet, enterpriseLocations);
  const targetName = String(activeOutlet || '').trim().toLowerCase();
  const recLocId = String(record?.location_id || record?.locationId || '').trim();
  const recOutlet = String(record?.outlet_name || record?.outlet || '').trim().toLowerCase();

  if (selectedLoc) {
    if (recLocId && recLocId === selectedLoc.id) return true;
    if (recOutlet && recOutlet === String(selectedLoc.name || '').trim().toLowerCase()) return true;
    return false;
  }

  return recOutlet === targetName;
}

export function computeLocationInventoryAssetValue(locationStocks = [], locationId) {
  if (!locationId) return 0;
  return locationStocks
    .filter((s) => s.locationId === locationId)
    .reduce((sum, s) => sum + (Number(s.stockQty) || 0) * (Number(s.unitCost) || 0), 0);
}

export function buildEnterpriseBranchComparison({
  enterpriseLocations = [],
  transactions = [],
  expenses = [],
  locationStocks = []
}) {
  return (enterpriseLocations || []).map((loc) => {
    const locExpenses = (expenses || []).filter((exp) =>
      matchesEnterpriseLocation(exp, loc.name, enterpriseLocations)
    );
    const totalExpense = locExpenses.reduce((sum, e) => sum + (Number(e.nominal) || 0), 0);
    const stockAssetValue = computeLocationInventoryAssetValue(locationStocks, loc.id);

    if (loc.type === 'warehouse') {
      return {
        id: loc.id,
        name: loc.name,
        type: 'warehouse',
        txCount: 0,
        revenue: 0,
        expense: totalExpense,
        netProfit: -totalExpense,
        stockAssetValue
      };
    }

    const locTxs = (transactions || []).filter((tx) =>
      matchesEnterpriseLocation(tx, loc.name, enterpriseLocations)
    );
    const revenue = locTxs.reduce((sum, tx) => sum + (Number(tx.total_amount) || 0), 0);

    return {
      id: loc.id,
      name: loc.name,
      type: 'outlet',
      txCount: locTxs.length,
      revenue,
      expense: totalExpense,
      netProfit: revenue - totalExpense,
      stockAssetValue
    };
  });
}

function mapLocationIngredientsForCogs(locationStocks = [], locationId, fallbackIngredients = []) {
  const scoped = (locationStocks || [])
    .filter((s) => s.locationId === locationId && (!s.itemType || s.itemType === 'ingredient'))
    .map((s) => ({
      id: s.itemId,
      name: s.itemName,
      unit: s.unit || 'pcs',
      stock: Number(s.stockQty) || 0,
      unitPrice: Number(s.unitCost) || 0,
      currentMarketPrice: Number(s.unitCost) || 0
    }));
  return scoped.length > 0 ? scoped : fallbackIngredients;
}

/**
 * Menghitung analitik lengkap per cabang Enterprise:
 * - Cost Center Central Warehouse (terpisah dari ranking outlet)
 * - Ranking Cabang Outlet (berdasarkan Laba Bersih / Omzet / Transaksi)
 * - Top 5 Menu/Produk Terlaris & Top 5 Paling Menguntungkan per Cabang (pakai hppSnapshot bila ada)
 */
export function buildEnterpriseBranchAnalytics({
  enterpriseLocations = [],
  transactions = [],
  expenses = [],
  locationStocks = [],
  products = [],
  ingredients = [],
  businessType = 'fnb',
  sortBy = 'netProfit'
}) {
  const warehouseLocs = (enterpriseLocations || []).filter((l) => l.type === 'warehouse');
  const outletLocs = (enterpriseLocations || []).filter((l) => l.type === 'outlet');

  const warehouseSummary = warehouseLocs.reduce(
    (acc, wh) => {
      const whExp = (expenses || [])
        .filter((e) => matchesEnterpriseLocation(e, wh.name, enterpriseLocations))
        .reduce((s, e) => s + (Number(e.nominal) || 0), 0);
      const whAsset = computeLocationInventoryAssetValue(locationStocks, wh.id);
      return {
        id: wh.id,
        name: wh.name,
        expense: acc.expense + whExp,
        stockAssetValue: acc.stockAssetValue + whAsset
      };
    },
    { id: warehouseLocs[0]?.id || '', name: warehouseLocs[0]?.name || 'Central Warehouse (Gudang Pusat)', expense: 0, stockAssetValue: 0 }
  );

  const outletAnalytics = outletLocs.map((loc) => {
    const locTxs = (transactions || []).filter((tx) =>
      matchesEnterpriseLocation(tx, loc.name, enterpriseLocations)
    );
    const locExpenses = (expenses || []).filter((exp) =>
      matchesEnterpriseLocation(exp, loc.name, enterpriseLocations)
    );
    const locIngredients = mapLocationIngredientsForCogs(locationStocks, loc.id, ingredients);
    const revenue = locTxs.reduce((s, tx) => s + (Number(tx.total_amount) || 0), 0);
    const expense = locExpenses.reduce((s, e) => s + (Number(e.nominal) || 0), 0);
    const netProfit = revenue - expense;
    const stockAssetValue = computeLocationInventoryAssetValue(locationStocks, loc.id);

    const itemStatsMap = new Map();
    let totalEstimatedCogs = 0;
    let totalGrossProfit = 0;

    locTxs.forEach((tx) => {
      const items = Array.isArray(tx.items) ? tx.items : [];
      items.forEach((rawItem) => {
        const qty = Math.max(0, Number(rawItem?.qty) || 0);
        if (qty <= 0) return;
        const unitPrice = Math.max(0, Number(rawItem?.price) || 0);
        const itemRevenue = unitPrice * qty;

        let unitHpp = Number(rawItem?.hppSnapshot);
        let hppMissing = false;

        if (!Number.isFinite(unitHpp) || unitHpp < 0) {
          const matchedProd =
            (products || []).find((p) => String(p.id) === String(rawItem?.id)) ||
            (products || []).find(
              (p) => String(p.name || '').trim().toLowerCase() === String(rawItem?.name || '').trim().toLowerCase()
            );
          const mergedItem = matchedProd ? { ...matchedProd, ...rawItem } : rawItem;
          const cogsRes = calculateMenuCogs(mergedItem, locIngredients, businessType);
          unitHpp = Number(cogsRes?.cogs) || 0;
          if (unitHpp <= 0) hppMissing = true;
        } else if (unitHpp === 0) {
          const hasRecipe = Array.isArray(rawItem?.recipe) && rawItem.recipe.length > 0;
          const hasPurchase = Number(rawItem?.purchasePrice ?? rawItem?.purchase_price ?? 0) > 0;
          if (!hasRecipe && !hasPurchase) hppMissing = true;
        }

        const itemProfit = (unitPrice - unitHpp) * qty;
        totalEstimatedCogs += unitHpp * qty;
        totalGrossProfit += itemProfit;

        const key = String(rawItem?.id || rawItem?.name || 'item').toLowerCase();
        const prev = itemStatsMap.get(key) || {
          id: rawItem?.id || key,
          name: rawItem?.name || 'Item',
          qty: 0,
          revenue: 0,
          totalCogs: 0,
          totalProfit: 0,
          hppMissing: false
        };
        itemStatsMap.set(key, {
          ...prev,
          qty: prev.qty + qty,
          revenue: prev.revenue + itemRevenue,
          totalCogs: prev.totalCogs + unitHpp * qty,
          totalProfit: prev.totalProfit + itemProfit,
          hppMissing: prev.hppMissing || hppMissing
        });
      });
    });

    const allItems = Array.from(itemStatsMap.values()).map((it) => ({
      ...it,
      marginPct: it.revenue > 0 ? Number(((it.totalProfit / it.revenue) * 100).toFixed(1)) : 0
    }));

    const topSellingItems = [...allItems]
      .sort((a, b) => b.qty - a.qty || b.revenue - a.revenue)
      .slice(0, 5);

    const topProfitableItems = [...allItems]
      .sort((a, b) => b.totalProfit - a.totalProfit || b.marginPct - a.marginPct)
      .slice(0, 5);

    const grossMarginPct = revenue > 0 ? Number(((totalGrossProfit / revenue) * 100).toFixed(1)) : 0;

    return {
      id: loc.id,
      name: loc.name,
      txCount: locTxs.length,
      revenue,
      expense,
      netProfit,
      totalEstimatedCogs,
      grossProfit: totalGrossProfit,
      grossMarginPct,
      stockAssetValue,
      topSellingItems,
      topProfitableItems
    };
  });

  const sortedOutlets = [...outletAnalytics].sort((a, b) => {
    if (sortBy === 'revenue') return b.revenue - a.revenue || b.netProfit - a.netProfit;
    if (sortBy === 'txCount') return b.txCount - a.txCount || b.revenue - a.revenue;
    return b.netProfit - a.netProfit || b.revenue - a.revenue;
  });

  const totals = outletAnalytics.reduce(
    (acc, o) => ({
      revenue: acc.revenue + o.revenue,
      expense: acc.expense + o.expense,
      netProfit: acc.netProfit + o.netProfit,
      txCount: acc.txCount + o.txCount,
      stockAssetValue: acc.stockAssetValue + o.stockAssetValue
    }),
    { revenue: 0, expense: 0, netProfit: 0, txCount: 0, stockAssetValue: 0 }
  );

  return {
    warehouseSummary,
    rankedOutlets: sortedOutlets,
    totals
  };
}
