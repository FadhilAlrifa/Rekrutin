import { useEffect, useState } from 'react';
import {
  Store,
  Package,
  Bell,
  BarChart3,
  UtensilsCrossed,
  LogOut,
  QrCode,
  Menu,
  X,
  Users,
  Lock,
  SlidersHorizontal,
  TrendingUp,
  CalendarRange,
  ClipboardList,
  LayoutGrid,
  Warehouse,
  PanelLeftClose,
  PanelLeftOpen,
  CreditCard,
  Wifi,
  WifiOff
} from 'lucide-react';
import { canRoleAccessTab, ROLE_META } from '../../utils/roleAccess';

function getInitials(name = '') {
  const cleaned = String(name || '').trim();
  if (!cleaned) return 'ST';
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return cleaned.slice(0, 2).toUpperCase();
}

export default function DashboardNavbar({
  activeTab,
  setActiveTab,
  alertCount,
  lowStockCount = 0,
  retailLowStockCount = 0,
  waitlistCount = 0,
  unreadSelfOrderCount = 0,
  businessType = 'fnb',
  fnbServiceMode = 'dine_in_take_away',
  onBackToLanding,
  userRole = 'superadmin',
  operatorName = '',
  isSimulationMode = false,
  canSwitchRole = false,
  onSwitchRole,
  subscriptionPlan = 'pro',
  setSubscriptionPlan,
  activeLocationType = 'warehouse',
  enterpriseLocations = [],
  activeLocationId = '',
  activeOutlet = '',
  onAdminSelectOutlet,
  onOpenBranchModal,
  onSelectEnterpriseLocation,
  enterprisePendingCount = 0,
  isCollapsed = false,
  onToggleCollapse,
  subscriptionState = null,
  onOpenBillingModal,
  isOffline = false,
  offlinePendingCount = 0,
  onToggleSimulatedOffline
}) {
  const [isOpen, setIsOpen] = useState(false);
  const isStarter = subscriptionPlan === 'starter';
  const isEnterprise = subscriptionPlan === 'enterprise';

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen]);

  const navSections = [
    {
      title: 'Operasional',
      items: [
        {
          id: 'pos',
          label: 'Kasir (POS)',
          icon: Store,
          count: unreadSelfOrderCount
        },
        {
          id: 'tables',
          label: 'Denah & Antrean Meja',
          icon: LayoutGrid,
          count: waitlistCount
        },
        {
          id: 'self-order',
          label: 'Pesan dari Meja (QR)',
          icon: QrCode,
          proOnly: true
        },
        {
          id: 'menu-management',
          label: businessType === 'retail' ? 'Daftar Produk & Stok' : 'Daftar Menu & Resep',
          icon: UtensilsCrossed,
          count: businessType === 'retail' && !isStarter ? retailLowStockCount : 0
        }
      ]
    },
    {
      title: 'Gudang & Stok',
      items: [
        ...(isEnterprise
          ? [
              {
                id: 'warehouse',
                label:
                  userRole === 'stocker'
                    ? activeLocationType === 'warehouse'
                      ? 'Dashboard Gudang Pusat'
                      : 'Stok & Kiriman Cabang'
                    : 'Gudang Pusat & Cabang',
                icon: Warehouse,
                count: enterprisePendingCount
              }
            ]
          : []),
        {
          id: 'inventory',
          label: businessType === 'retail' ? 'Stok Gudang Tambahan' : 'Stok Bahan Gudang',
          icon: Package,
          count: isStarter ? 0 : lowStockCount,
          proOnly: true
        },
        {
          id: 'alerts',
          label: businessType === 'retail' ? 'Peringatan Produk' : 'Peringatan Bahan',
          icon: Bell,
          count: isStarter ? 0 : alertCount,
          proOnly: true
        },
        {
          id: 'seasonal-analytics',
          label: 'Jadwal Musiman & Stok',
          icon: CalendarRange,
          proOnly: true
        }
      ]
    },
    {
      title: 'Analitik & Tim',
      items: [
        {
          id: 'reporting',
          label: 'Laporan Penjualan',
          icon: BarChart3
        },
        {
          id: 'profitability',
          label: 'Analisis Untung & AI',
          icon: TrendingUp,
          proOnly: true
        },
        {
          id: 'employees',
          label: 'Daftar Karyawan',
          icon: Users
        },
        {
          id: 'audit-trail',
          label: 'Catatan Aktivitas',
          icon: ClipboardList,
          proOnly: true
        }
      ]
    }
  ];

  // Filter item per section berdasarkan jabatan karyawan & model layanan F&B
  const visibleSections = navSections
    .map((section) => ({
      ...section,
      items: section.items.filter((item) =>
        canRoleAccessTab(userRole, item.id, {
          businessType,
          fnbServiceMode,
          subscriptionPlan,
          locationType: activeLocationType
        })
      )
    }))
    .filter((section) => section.items.length > 0);

  const activeNavItem = visibleSections
    .flatMap((section) => section.items)
    .find((item) => item.id === activeTab);

  const planLabels = {
    starter: { name: 'Starter', short: 'Starter', desc: 'Kasir & Menu Dasar' },
    pro: { name: 'Pro', short: 'Pro', desc: 'Stok Resep Otomatis' },
    enterprise: { name: 'Enterprise', short: 'Enterprise', desc: 'Kelola Banyak Cabang' }
  };

  const mobileRoleNames = {
    superadmin: 'Admin',
    kasir: 'Kasir',
    waiter: 'Pelayan',
    stocker: 'Gudang',
    finance: 'Keuangan'
  };

  const roleLabels = ROLE_META;
  const activeRoleLabel = roleLabels[userRole]?.label || userRole;
  const activePlan = planLabels[subscriptionPlan] || planLabels.pro;
  const displayName =
    !isSimulationMode && String(operatorName || '').trim()
      ? String(operatorName).trim()
      : activeRoleLabel;
  const displayInitials = getInitials(displayName);

  return (
    <>
      {/* Top Mobile Bar — Fixed di atas untuk layar HP & Tablet */}
      <header className="lg:hidden fixed top-0 left-0 right-0 h-16 bg-white/95 backdrop-blur-md border-b border-[#E5E5E5] px-3.5 sm:px-4 flex items-center justify-between gap-2.5 z-30">
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <img src="/logo-stocko.png" alt="Stocko Logo" className="w-8 h-8 object-contain shrink-0" />
          <div className="min-w-0 flex items-center gap-2">
            <span className="font-extrabold text-base text-[#141414] tracking-tight shrink-0">
              Stocko<span className="text-[#F59E0B]">.</span>
            </span>
            {activeNavItem && (
              <>
                <span className="text-zinc-300 text-sm shrink-0">/</span>
                <span className="text-xs font-semibold text-[#52525B] truncate">
                  {activeNavItem.label}
                </span>
              </>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span className="hidden sm:inline-flex items-center text-[11px] font-bold bg-[#FAFAFA] text-[#141414] border border-[#E5E5E5] px-2.5 py-1 rounded-lg">
            {mobileRoleNames[userRole] || activeRoleLabel}
          </span>
          <button
            type="button"
            onClick={() => setIsOpen(!isOpen)}
            className="w-10 h-10 shrink-0 bg-[#FAFAFA] hover:bg-zinc-100 border border-[#E5E5E5] rounded-xl flex items-center justify-center text-[#141414] cursor-pointer active:scale-95 transition-all"
            aria-label={isOpen ? 'Tutup Menu' : 'Buka Menu'}
            aria-expanded={isOpen}
          >
            {isOpen ? <X size={19} /> : <Menu size={19} />}
          </button>
        </div>
      </header>

      {/* Backdrop Overlay Gelap di Mobile */}
      {isOpen && (
        <div
          onClick={() => setIsOpen(false)}
          className="lg:hidden fixed inset-0 bg-zinc-950/40 backdrop-blur-[1px] z-40 transition-opacity"
          aria-hidden="true"
        />
      )}

      {/* Sidebar Utama — Arsitektur Fixed 3-Zona (Header Tetap • Menu Scroll • Akun & Keluar Tetap) */}
      <aside
        className={`bg-white border-r border-[#E5E5E5] flex flex-col shrink-0 fixed top-0 left-0 h-[100dvh] z-50 select-none transition-[width,transform] duration-200 ease-out overflow-hidden ${
          isCollapsed ? 'w-72 lg:w-[76px]' : 'w-72 lg:w-64'
        } ${isOpen ? 'translate-x-0 shadow-2xl lg:shadow-none' : '-translate-x-full lg:translate-x-0'}`}
      >
        {/* ZONA 1: Header Brand Tetap (Fixed Top) */}
        <div
          className={`shrink-0 border-b border-[#E5E5E5] bg-white flex items-center ${
            isCollapsed
              ? 'h-16 px-4 justify-between gap-2 lg:h-auto lg:py-3.5 lg:px-2 lg:flex-col lg:justify-center lg:gap-2.5'
              : 'h-16 px-4 justify-between gap-2'
          }`}
        >
          <div className={`flex items-center gap-2.5 min-w-0 ${isCollapsed ? 'lg:justify-center' : ''}`}>
            <img src="/logo-stocko.png" alt="Stocko Logo" className="w-8 h-8 object-contain shrink-0" />
            <div className={`min-w-0 ${isCollapsed ? 'lg:hidden' : ''}`}>
              <div className="flex items-center gap-1.5">
                <span className="font-extrabold text-[17px] text-[#141414] tracking-tight leading-none">
                  Stocko<span className="text-[#F59E0B]">.</span>
                </span>
                <span className="font-mono text-[9px] font-bold uppercase tracking-wider bg-[#FEF3C7] text-[#B45309] border border-[#FDE68A] px-1.5 py-0.5 rounded-md leading-none shrink-0">
                  {activePlan.short}
                </span>
              </div>
              <span className="text-[11px] font-medium text-[#52525B] mt-1 block truncate leading-none">
                {activePlan.desc}
              </span>
            </div>
          </div>

          {onToggleCollapse && (
            <button
              type="button"
              onClick={onToggleCollapse}
              title={isCollapsed ? 'Perlebar Sidebar' : 'Perkecil Sidebar'}
              aria-label={isCollapsed ? 'Perlebar Sidebar' : 'Perkecil Sidebar'}
              className={`hidden lg:flex rounded-lg border border-[#E5E5E5] bg-[#FAFAFA] hover:bg-[#141414] hover:border-[#141414] text-[#52525B] hover:text-[#F59E0B] items-center justify-center cursor-pointer transition-colors shrink-0 ${
                isCollapsed ? 'w-10 h-8' : 'w-8 h-8'
              }`}
            >
              {isCollapsed ? <PanelLeftOpen size={15} /> : <PanelLeftClose size={15} />}
            </button>
          )}

          <button
            type="button"
            onClick={() => setIsOpen(false)}
            className="lg:hidden w-8 h-8 rounded-lg border border-[#E5E5E5] bg-[#FAFAFA] hover:bg-zinc-100 flex items-center justify-center text-[#52525B] hover:text-[#141414] cursor-pointer shrink-0 transition-colors"
            aria-label="Tutup Menu"
          >
            <X size={16} />
          </button>
        </div>

        {/* ZONA 2: Area Navigasi Tengah (Hanya bagian ini yang scroll) */}
        <div
          className={`flex-1 min-h-0 overflow-y-auto overscroll-contain hide-scrollbar space-y-4 ${
            isCollapsed ? 'px-3 py-3.5 lg:px-2 lg:py-3' : 'px-3 py-3.5'
          }`}
        >
          {/* Simulasi Switcher Role (HANYA MODE SIMULASI) */}
          {isSimulationMode && canSwitchRole && onSwitchRole && (
            <div className={`bg-[#FAFAFA] border border-[#E5E5E5] rounded-2xl p-3 space-y-2 ${isCollapsed ? 'lg:hidden' : ''}`}>
              <div className="flex items-center justify-between px-1">
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#52525B] flex items-center gap-1.5">
                  <Users size={12} className="text-[#D97706]" /> Tampilan Role
                </span>
                <span className="text-[9px] font-bold text-[#B45309] bg-[#FEF3C7] border border-[#FDE68A] px-2 py-0.5 rounded-full">
                  Simulasi
                </span>
              </div>
              <div className="grid grid-cols-2 gap-1 bg-zinc-200/70 p-1 rounded-xl">
                {[
                  { id: 'superadmin', label: 'Admin' },
                  { id: 'kasir', label: 'Kasir' },
                  ...(businessType === 'fnb' && fnbServiceMode !== 'take_away_only'
                    ? [{ id: 'waiter', label: 'Waiter' }]
                    : []),
                  { id: 'stocker', label: 'Stocker', lockedInStarter: isStarter },
                  { id: 'finance', label: 'Finance' }
                ].map((r) => {
                  const active = userRole === r.id;
                  return (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => {
                        onSwitchRole(r.id);
                        setIsOpen(false);
                      }}
                      title={
                        r.lockedInStarter
                          ? 'Role Stocker tersedia di Paket Pro & Enterprise'
                          : undefined
                      }
                      className={`py-1.5 rounded-lg text-[10px] font-bold transition-all cursor-pointer inline-flex items-center justify-center gap-1 ${
                        r.lockedInStarter
                          ? 'text-zinc-400 hover:text-[#141414]'
                          : active
                          ? 'bg-[#141414] text-[#F59E0B] shadow-sm'
                          : 'text-[#52525B] hover:text-[#141414]'
                      }`}
                    >
                      {r.lockedInStarter && <Lock size={9} />}
                      <span>{r.label}</span>
                    </button>
                  );
                })}
              </div>
              {isStarter && (
                <p className="text-[10px] text-[#52525B] font-medium px-1 leading-snug">
                  Paket Starter khusus <strong>Admin &amp; Kasir</strong>. Role Stocker terbuka di Paket Pro.
                </p>
              )}
              {isEnterprise && userRole === 'stocker' && onSelectEnterpriseLocation && (
                <div className="pt-2 border-t border-zinc-200/80 space-y-1.5">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#52525B] px-1 block">
                    Lokasi Stocker (Enterprise)
                  </span>
                  <div className="grid grid-cols-2 gap-1 bg-zinc-200/70 p-1 rounded-xl">
                    {[
                      { id: 'warehouse', label: 'Warehouse' },
                      { id: 'outlet', label: 'Outlet Cabang' }
                    ].map((locOpt) => {
                      const activeLoc = activeLocationType === locOpt.id;
                      return (
                        <button
                          key={locOpt.id}
                          type="button"
                          onClick={() => {
                            const target =
                              enterpriseLocations.find((l) => l.type === locOpt.id) || null;
                            if (target) onSelectEnterpriseLocation(target);
                          }}
                          className={`py-1.5 rounded-lg text-[10px] font-bold transition-all cursor-pointer ${
                            activeLoc
                              ? 'bg-[#141414] text-[#F59E0B] shadow-sm'
                              : 'text-[#52525B] hover:text-[#141414]'
                          }`}
                        >
                          {locOpt.label}
                        </button>
                      );
                    })}
                  </div>
                  {activeLocationType === 'outlet' &&
                    enterpriseLocations.filter((l) => l.type === 'outlet').length > 1 && (
                      <select
                        value={activeLocationId}
                        onChange={(e) => {
                          const found = enterpriseLocations.find((l) => l.id === e.target.value);
                          if (found) onSelectEnterpriseLocation(found);
                        }}
                        className="w-full bg-white border border-zinc-200 rounded-xl px-2.5 py-1.5 text-[11px] font-bold text-[#141414]"
                      >
                        {enterpriseLocations
                          .filter((l) => l.type === 'outlet')
                          .map((out) => (
                            <option key={out.id} value={out.id}>
                              {out.name}
                            </option>
                          ))}
                      </select>
                    )}
                </div>
              )}
              {isEnterprise &&
                (userRole === 'finance' || userRole === 'kasir') &&
                onSelectEnterpriseLocation &&
                enterpriseLocations.filter((l) => l.type === 'outlet').length > 0 && (
                  <div className="pt-2 border-t border-zinc-200/80 space-y-1.5">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-[#52525B] px-1 block">
                      Cabang Tugas {userRole === 'finance' ? 'Finance' : 'Kasir'} (Simulasi)
                    </span>
                    <select
                      value={
                        enterpriseLocations.some((l) => l.id === activeLocationId && l.type === 'outlet')
                          ? activeLocationId
                          : enterpriseLocations.find((l) => l.type === 'outlet')?.id || ''
                      }
                      onChange={(e) => {
                        const found = enterpriseLocations.find((l) => l.id === e.target.value);
                        if (found) onSelectEnterpriseLocation(found);
                      }}
                      className="w-full bg-white border border-zinc-200 rounded-xl px-2.5 py-1.5 text-[11px] font-bold text-[#141414] cursor-pointer"
                    >
                      {enterpriseLocations
                        .filter((l) => l.type === 'outlet')
                        .map((out) => (
                          <option key={out.id} value={out.id}>
                            {out.name}
                          </option>
                        ))}
                    </select>
                  </div>
                )}
            </div>
          )}

          {/* Info Penempatan Terkunci Akun Live Enterprise (Stocker, Kasir, Finance) */}
          {!isSimulationMode &&
            isEnterprise &&
            (userRole === 'stocker' || userRole === 'kasir' || userRole === 'finance') && (
              <div className={`bg-[#FAFAFA] border border-[#E5E5E5] rounded-xl px-3 py-2.5 space-y-0.5 ${isCollapsed ? 'lg:hidden' : ''}`}>
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#52525B] block">
                  {userRole === 'stocker' ? 'Penempatan Gudang' : 'Cabang Tugas'}
                </span>
                <p className="text-xs font-bold text-[#141414] truncate">
                  {userRole === 'stocker' && activeLocationType === 'warehouse'
                    ? 'Gudang Pusat'
                    : enterpriseLocations.find((l) => l.id === activeLocationId)?.name ||
                      'Cabang Outlet'}
                </p>
              </div>
            )}

          {/* Simulasi Switcher Paket Langganan (HANYA MODE SIMULASI) */}
          {isSimulationMode && setSubscriptionPlan && (
            <div className={`bg-[#FAFAFA] border border-[#E5E5E5] rounded-2xl p-3 space-y-2 ${isCollapsed ? 'lg:hidden' : ''}`}>
              <div className="flex items-center justify-between px-1">
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#52525B] flex items-center gap-1.5">
                  <SlidersHorizontal size={12} className="text-[#D97706]" /> Paket Aktif
                </span>
                <span className="text-[9px] font-bold text-[#B45309] bg-[#FEF3C7] border border-[#FDE68A] px-2 py-0.5 rounded-full">
                  Simulasi
                </span>
              </div>
              <div className="grid grid-cols-3 gap-1 bg-zinc-200/70 p-1 rounded-xl">
                {[
                  { id: 'starter', label: 'Starter' },
                  { id: 'pro', label: 'Pro' },
                  { id: 'enterprise', label: 'Enterprise' }
                ].map((p) => {
                  const active = subscriptionPlan === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setSubscriptionPlan(p.id)}
                      className={`py-1.5 rounded-lg text-[10px] font-bold transition-all cursor-pointer ${
                        active
                          ? 'bg-[#141414] text-[#F59E0B] shadow-sm'
                          : 'text-[#52525B] hover:text-[#141414]'
                      }`}
                    >
                      {p.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Navigasi Menu Terstruktur per Kategori */}
          <nav className={isCollapsed ? 'space-y-4 lg:space-y-2' : 'space-y-4'} aria-label="Menu Utama">
            {visibleSections.map((section, sIdx) => (
              <div key={section.title} className="space-y-1">
                <p
                  className={`text-[10px] font-bold uppercase tracking-[0.12em] text-zinc-400 px-2.5 pb-1 ${
                    isCollapsed ? 'lg:hidden' : ''
                  }`}
                >
                  {section.title}
                </p>
                {isCollapsed && sIdx > 0 && (
                  <div className="hidden lg:block w-7 h-px bg-[#E5E5E5] mx-auto my-2" />
                )}

                {section.items.map((item) => {
                  const Icon = item.icon;
                  const isActive = activeTab === item.id;
                  const isProLocked = isStarter && item.proOnly;
                  const isWarehouseOutletLocked =
                    isEnterprise &&
                    userRole === 'superadmin' &&
                    activeLocationType === 'warehouse' &&
                    ['pos', 'tables', 'self-order'].includes(item.id);
                  const isLocked = isProLocked || isWarehouseOutletLocked;

                  return (
                    <button
                      key={item.id}
                      type="button"
                      title={item.label}
                      aria-label={item.label}
                      aria-current={isActive ? 'page' : undefined}
                      onClick={() => {
                        setActiveTab(item.id);
                        setIsOpen(false);
                      }}
                      className={`group rounded-xl text-[13px] text-left transition-colors duration-150 flex items-center cursor-pointer relative active:scale-[0.98] ${
                        isCollapsed
                          ? 'w-full px-3 py-2.5 justify-between gap-2.5 lg:w-11 lg:h-10 lg:mx-auto lg:px-0 lg:py-0 lg:justify-center'
                          : 'w-full px-3 py-2.5 justify-between gap-2.5'
                      } ${
                        isActive
                          ? 'bg-[#141414] text-white font-semibold'
                          : 'text-[#52525B] hover:text-[#141414] hover:bg-[#FAFAFA] font-medium'
                      }`}
                    >
                      <div
                        className={`flex items-center min-w-0 ${
                          isCollapsed ? 'gap-2.5 flex-1 lg:flex-none lg:gap-0 lg:justify-center' : 'gap-2.5 flex-1'
                        }`}
                      >
                        <div
                          className={`shrink-0 transition-colors ${
                            isActive ? 'text-[#F59E0B]' : 'text-zinc-400 group-hover:text-[#141414]'
                          }`}
                        >
                          <Icon size={isCollapsed ? 18 : 16} strokeWidth={isActive ? 2.3 : 1.9} />
                        </div>
                        <span
                          className={`tracking-tight truncate leading-snug ${
                            isLocked && !isActive ? 'opacity-70' : ''
                          } ${isCollapsed ? 'lg:hidden' : ''}`}
                        >
                          {item.label}
                        </span>
                      </div>

                      {isCollapsed && item.count > 0 && (
                        <span className="hidden lg:flex absolute top-0.5 right-0.5 bg-red-600 text-white text-[9px] font-bold min-w-[16px] h-[16px] px-1 rounded-full items-center justify-center tabular-nums ring-2 ring-white">
                          {item.count > 99 ? '99+' : item.count}
                        </span>
                      )}

                      {(isLocked || item.count > 0) && (
                        <div className={`flex items-center gap-1.5 shrink-0 ${isCollapsed ? 'lg:hidden' : ''}`}>
                          {isLocked ? (
                            <span
                              className={`font-mono text-[9px] font-bold px-1.5 py-0.5 rounded-md inline-flex items-center gap-0.5 border ${
                                isActive
                                  ? 'bg-zinc-800 text-zinc-300 border-zinc-700'
                                  : 'bg-zinc-100 text-zinc-500 border-zinc-200'
                              }`}
                            >
                              <Lock size={9} /> {isWarehouseOutletLocked ? 'OUTLET' : 'PRO'}
                            </span>
                          ) : (
                            item.count > 0 && (
                              <span className="bg-red-600 text-white text-[10px] font-bold min-w-[18px] h-[18px] px-1.5 rounded-full flex items-center justify-center tabular-nums">
                                {item.count > 99 ? '99+' : item.count}
                              </span>
                            )
                          )}
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            ))}
          </nav>
        </div>

        {/* ZONA 3: Dock Akun & Tombol Keluar Tetap (Fixed Bottom — tidak pernah ikut ter-scroll) */}
        <div
          className={`shrink-0 border-t border-[#E5E5E5] bg-[#FAFAFA] ${
            isCollapsed ? 'p-3 lg:p-2.5' : 'p-3'
          }`}
        >
          {/* Mode Lebar & Mobile Drawer */}
          <div className={`space-y-2.5 ${isCollapsed ? 'lg:hidden' : ''}`}>
            {isEnterprise &&
              userRole === 'superadmin' &&
              enterpriseLocations.length > 0 &&
              onAdminSelectOutlet && (() => {
                const whLocs = enterpriseLocations.filter((l) => l.type === 'warehouse');
                const outLocs = enterpriseLocations.filter((l) => l.type === 'outlet');
                const selectedName = enterpriseLocations.some((l) => l.name === activeOutlet)
                  ? activeOutlet
                  : outLocs[0]?.name || whLocs[0]?.name || '';
                const isWh =
                  enterpriseLocations.find((l) => l.name === selectedName)?.type === 'warehouse';
                return (
                  <div className="bg-[#141414] border border-zinc-800 rounded-2xl p-2.5 space-y-2">
                    <div className="flex items-center justify-between gap-1.5">
                      <span
                        className={`font-mono text-[9px] font-extrabold uppercase px-2 py-0.5 rounded-md border ${
                          isWh
                            ? 'bg-amber-500/15 text-[#F59E0B] border-amber-500/30'
                            : 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                        }`}
                      >
                        {isWh ? 'Gudang Pusat' : 'Cabang Outlet'}
                      </span>
                      {onOpenBranchModal && (
                        <button
                          type="button"
                          onClick={() => {
                            onOpenBranchModal();
                            setIsOpen(false);
                          }}
                          className="px-2 py-1 rounded-lg bg-[#F59E0B] hover:bg-[#D97706] text-[#141414] text-[10px] font-extrabold inline-flex items-center gap-1 cursor-pointer transition-colors"
                        >
                          <Store size={11} />
                          <span>Kelola ({outLocs.length})</span>
                        </button>
                      )}
                    </div>
                    <select
                      aria-label="Pilih lokasi atau cabang aktif"
                      value={selectedName}
                      onChange={(e) => {
                        onAdminSelectOutlet(e.target.value);
                        setIsOpen(false);
                      }}
                      className="w-full bg-zinc-900 border border-zinc-700 text-white text-[11px] font-bold rounded-xl px-2.5 py-1.5 focus:outline-none focus:border-[#F59E0B] cursor-pointer"
                    >
                      {whLocs.length > 0 && (
                        <optgroup label="Gudang Pusat">
                          {whLocs.map((loc) => (
                            <option key={loc.id} value={loc.name}>
                              {loc.name}
                            </option>
                          ))}
                        </optgroup>
                      )}
                      {outLocs.length > 0 && (
                        <optgroup label="Cabang Outlet">
                          {outLocs.map((loc) => (
                            <option key={loc.id} value={loc.name}>
                              {loc.name}
                            </option>
                          ))}
                        </optgroup>
                      )}
                    </select>
                  </div>
                );
              })()}

            <div className="flex items-center gap-2.5 px-1">
              <div
                aria-hidden="true"
                className="w-9 h-9 rounded-xl bg-[#141414] text-[#F59E0B] font-extrabold text-xs tracking-wide flex items-center justify-center shrink-0"
              >
                {displayInitials}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-[13px] font-bold text-[#141414] truncate leading-tight">
                  {displayName}
                </p>
                <p className="text-[11px] font-medium text-[#52525B] truncate leading-tight mt-0.5">
                  {activeRoleLabel} • {activePlan.short}
                </p>
              </div>
            </div>

            {/* Status Koneksi Online / Offline (+ Toggle Uji Offline di Simulasi) */}
            {onToggleSimulatedOffline ? (
              <button
                type="button"
                onClick={() => onToggleSimulatedOffline(!isOffline)}
                title={
                  isOffline
                    ? 'Klik untuk kembali Online & sinkronkan antrean'
                    : 'Klik untuk uji Mode Offline Kasir POS'
                }
                className={`w-full px-3 py-1.5 rounded-xl border text-[11px] font-bold flex items-center justify-between gap-2 transition-colors cursor-pointer active:scale-[0.98] ${
                  isOffline
                    ? 'bg-zinc-900 border-zinc-700 text-[#F59E0B]'
                    : 'bg-emerald-50/70 hover:bg-emerald-50 border-emerald-200 text-emerald-800'
                }`}
              >
                <span className="inline-flex items-center gap-1.5 min-w-0 truncate">
                  {isOffline ? <WifiOff size={12} className="shrink-0" /> : <Wifi size={12} className="shrink-0" />}
                  <span className="truncate">{isOffline ? 'Mode Offline' : 'Online • Cloud'}</span>
                </span>
                <span className="font-mono text-[9px] font-extrabold shrink-0">
                  {isOffline
                    ? offlinePendingCount > 0
                      ? `${offlinePendingCount} antre`
                      : 'Aktif'
                    : 'Tes Offline'}
                </span>
              </button>
            ) : (
              <div
                className={`w-full px-3 py-1.5 rounded-xl border text-[11px] font-bold flex items-center justify-between gap-2 ${
                  isOffline
                    ? 'bg-zinc-900 border-zinc-700 text-[#F59E0B]'
                    : 'bg-emerald-50/60 border-emerald-200 text-emerald-800'
                }`}
              >
                <span className="inline-flex items-center gap-1.5 min-w-0 truncate">
                  {isOffline ? <WifiOff size={12} className="shrink-0" /> : <Wifi size={12} className="shrink-0" />}
                  <span className="truncate">{isOffline ? 'Mode Offline' : 'Online • Cloud'}</span>
                </span>
                {offlinePendingCount > 0 && (
                  <span className="font-mono text-[9px] font-extrabold px-1.5 py-0.5 rounded bg-[#F59E0B] text-[#141414]">
                    {offlinePendingCount}
                  </span>
                )}
              </div>
            )}

            {userRole === 'superadmin' && onOpenBillingModal && (
              <button
                type="button"
                onClick={() => {
                  onOpenBillingModal();
                  setIsOpen(false);
                }}
                className="w-full px-3 py-2 rounded-xl bg-[#FEF3C7]/60 hover:bg-[#FEF3C7] border border-[#FDE68A] text-[#141414] text-[11px] font-bold flex items-center justify-between gap-2 transition-colors cursor-pointer active:scale-[0.98]"
              >
                <span className="inline-flex items-center gap-1.5 min-w-0 truncate">
                  <CreditCard size={13} className="text-[#B45309] shrink-0" />
                  <span className="truncate">Langganan</span>
                </span>
                {subscriptionState && (
                  <span
                    className={`font-mono text-[9px] font-extrabold px-1.5 py-0.5 rounded-md shrink-0 ${
                      subscriptionState.isExpired
                        ? 'bg-red-600 text-white'
                        : subscriptionState.isTrialing
                        ? 'bg-[#141414] text-[#F59E0B]'
                        : 'bg-emerald-600 text-white'
                    }`}
                  >
                    {subscriptionState.isExpired
                      ? 'Habis'
                      : subscriptionState.isTrialing
                      ? `Trial ${subscriptionState.daysRemaining}h`
                      : `${subscriptionState.daysRemaining}h`}
                  </span>
                )}
              </button>
            )}

            <button
              type="button"
              onClick={onBackToLanding}
              className="w-full h-9 px-3 rounded-xl bg-white border border-[#E5E5E5] text-[#52525B] hover:bg-red-50 hover:border-red-200 hover:text-red-700 text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer active:scale-[0.98]"
            >
              <LogOut size={14} className="shrink-0" />
              <span>Keluar</span>
            </button>
          </div>

          {/* Mode Ringkas Desktop (Icon Rail) */}
          {isCollapsed && (
            <div className="hidden lg:flex flex-col items-center gap-2">
              <div
                title={`${displayName} (${activeRoleLabel} • ${activePlan.short})`}
                className="w-10 h-10 rounded-xl bg-[#141414] text-[#F59E0B] font-extrabold text-xs tracking-wide flex items-center justify-center cursor-default"
              >
                {displayInitials}
              </div>
              <button
                type="button"
                disabled={!onToggleSimulatedOffline}
                onClick={() => onToggleSimulatedOffline?.(!isOffline)}
                title={
                  isOffline
                    ? `Mode Offline (${offlinePendingCount} antrean) — ${
                        onToggleSimulatedOffline ? 'Klik untuk kembali Online' : 'Menunggu internet'
                      }`
                    : onToggleSimulatedOffline
                    ? 'Online • Klik untuk uji Mode Offline'
                    : 'Online • Tersambung ke Cloud'
                }
                aria-label="Status Koneksi"
                className={`relative w-10 h-10 rounded-xl border flex items-center justify-center transition-colors ${
                  isOffline
                    ? 'bg-zinc-900 border-zinc-700 text-[#F59E0B]'
                    : 'bg-emerald-50 border-emerald-200 text-emerald-700'
                } ${onToggleSimulatedOffline ? 'cursor-pointer active:scale-95' : 'cursor-default'}`}
              >
                {isOffline ? <WifiOff size={15} /> : <Wifi size={15} />}
                {offlinePendingCount > 0 && (
                  <span className="absolute -top-1 -right-1 bg-red-600 text-white text-[9px] font-bold min-w-[16px] h-[16px] px-1 rounded-full flex items-center justify-center tabular-nums ring-2 ring-white">
                    {offlinePendingCount}
                  </span>
                )}
              </button>
              {userRole === 'superadmin' && onOpenBillingModal && (
                <button
                  type="button"
                  onClick={onOpenBillingModal}
                  title={
                    subscriptionState?.isTrialing
                      ? `Langganan • Trial Sisa ${subscriptionState.daysRemaining} Hari`
                      : 'Kelola Langganan & Pembayaran'
                  }
                  aria-label="Kelola Langganan & Pembayaran"
                  className="w-10 h-10 rounded-xl bg-[#FEF3C7]/70 hover:bg-[#FEF3C7] border border-[#FDE68A] text-[#B45309] flex items-center justify-center transition-colors cursor-pointer active:scale-95"
                >
                  <CreditCard size={16} />
                </button>
              )}
              <button
                type="button"
                onClick={onBackToLanding}
                title="Keluar"
                aria-label="Keluar"
                className="w-10 h-10 rounded-xl bg-white border border-[#E5E5E5] text-[#52525B] hover:bg-red-50 hover:border-red-200 hover:text-red-700 flex items-center justify-center transition-colors cursor-pointer active:scale-95"
              >
                <LogOut size={16} />
              </button>
            </div>
          )}
        </div>
      </aside>
    </>
  );
}
