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
