export const ROLE_IDS = {
  SUPERADMIN: 'superadmin',
  KASIR: 'kasir',
  STOCKER: 'stocker',
  FINANCE: 'finance'
};

export const ROLE_META = {
  superadmin: {
    id: 'superadmin',
    label: 'Admin',
    fullLabel: 'Super Admin',
    badge: 'Semua Akses',
    shortDesc: 'Akses penuh bisnis',
    accessSummary:
      'Akses penuh ke seluruh modul operasional, kasir POS, gudang, laporan keuangan, karyawan, dan pengaturan bisnis.'
  },
  kasir: {
    id: 'kasir',
    label: 'Kasir',
    fullLabel: 'Kasir (POS)',
    badge: 'POS & Menu',
    shortDesc: 'Transaksi POS',
    accessSummary:
      'Fokus operasional kasir (POS), transaksi harian, antrean dapur/open bill, serta pengelolaan daftar menu.'
  },
  stocker: {
    id: 'stocker',
    label: 'Stocker',
    fullLabel: 'Stocker Gudang',
    badge: 'Gudang',
    shortDesc: 'Stok & bahan baku',
    accessSummary:
      'Fokus pengelolaan stok bahan baku, barang masuk/keluar, batch kedaluwarsa (FEFO), dan peringatan stok menipis.'
  },
  finance: {
    id: 'finance',
    label: 'Finance',
    fullLabel: 'Finance & Keuangan',
    badge: 'Keuangan',
    shortDesc: 'Laporan & rekapan keuangan',
    accessSummary:
      'Akses laporan penjualan, rekapan metode bayar (QRIS/Tunai/Kartu), pencatatan pengeluaran, serta analisis untung & HPP. Dibatasi dari POS kasir, mutasi gudang, kelola akun, dan catatan aktivitas admin.'
  }
};

export function getRoleLabel(role) {
  return ROLE_META[role]?.label || role || 'Staff';
}

export function getAllowedTabsForRole(
  role,
  {
    businessType = 'fnb',
    fnbServiceMode = 'dine_in_take_away',
    subscriptionPlan = 'pro'
  } = {}
) {
  const isRetail = businessType === 'retail';
  const isEnterprise = subscriptionPlan === 'enterprise';
  const isTakeAwayOnlyFnb = businessType === 'fnb' && fnbServiceMode === 'take_away_only';
  const supportsDineInTables = !isRetail && !isTakeAwayOnlyFnb;

  if (role === 'superadmin') {
    const allTabs = [
      'pos',
      ...(supportsDineInTables ? ['tables', 'self-order'] : []),
      'menu-management',
      ...(isEnterprise ? ['warehouse'] : []),
      'inventory',
      'alerts',
      'seasonal-analytics',
      'reporting',
      'profitability',
      'employees',
      'audit-trail'
    ];
    return allTabs;
  }

  if (role === 'kasir') {
    return supportsDineInTables
      ? ['pos', 'tables', 'menu-management']
      : ['pos', 'menu-management'];
  }

  if (role === 'stocker') {
    if (isEnterprise) {
      return ['warehouse', 'alerts'];
    }
    return isRetail ? ['menu-management', 'alerts'] : ['inventory', 'alerts'];
  }

  if (role === 'finance') {
    return ['reporting', 'profitability'];
  }

  return ['pos'];
}

export function canRoleAccessTab(role, tabId, options = {}) {
  return getAllowedTabsForRole(role, options).includes(tabId);
}

export function getDefaultTabForRole(
  role,
  { businessType = 'fnb', subscriptionPlan = 'pro' } = {}
) {
  if (role === 'finance') return 'reporting';
  if (role === 'stocker') {
    if (subscriptionPlan === 'enterprise') return 'warehouse';
    return businessType === 'retail' ? 'menu-management' : 'inventory';
  }
  return 'pos';
}
