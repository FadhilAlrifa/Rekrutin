import { useState, useEffect, useRef, useMemo, useCallback, lazy, Suspense } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Lock,
  Check,
  Building2,
  ShieldCheck,
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  History,
  X,
  Store
} from 'lucide-react';
import DashboardNavbar from './components/dashboard/DashboardNavbar';
import NotificationProvider from './components/common/NotificationProvider';
import { useNotify } from './components/common/NotificationContext';
import SubscriptionBanner from './components/dashboard/subscription/SubscriptionBanner';
import SubscriptionExpiredGate from './components/dashboard/subscription/SubscriptionExpiredGate';
import OfflineStatusBanner from './components/dashboard/OfflineStatusBanner';

const LandingPage = lazy(() => import('./components/landing/LandingPage'));
const Register = lazy(() => import('./Page/auth/Register'));
const Login = lazy(() => import('./Page/auth/Login'));
const PosModule = lazy(() => import('./components/dashboard/PosModule'));
const MenuManagementModule = lazy(() => import('./components/dashboard/menu/MenuManagementModal'));
const InventoryModule = lazy(() => import('./components/dashboard/inventory/InventoryModule'));
const MultiWarehouseModule = lazy(() => import('./components/dashboard/inventory/MultiWarehouseModule'));
const EnterpriseBranchModal = lazy(() => import('./components/dashboard/inventory/EnterpriseBranchModal'));
const AlertsModule = lazy(() => import('./components/dashboard/AlertsModule'));
const ReportingModule = lazy(() => import('./components/dashboard/reporting/ReportingModule'));
const ProfitabilityAiModule = lazy(() => import('./components/dashboard/reporting/ProfitabilityAiModule'));
const SeasonalAnalyticsModule = lazy(() => import('./components/dashboard/reporting/SeasonalAnalyticsModule'));
const AuditTrailModule = lazy(() => import('./components/dashboard/audit/AuditTrailModule'));
const SelfOrderModule = lazy(() => import('./components/dashboard/self-order/SelfOrderModule'));
const TableQueueModule = lazy(() => import('./components/dashboard/tables/TableQueueModule'));
const EmployeeModule = lazy(() => import('./components/dashboard/employee/EmployeeModule'));
const HolidayReminderModal = lazy(() => import('./components/dashboard/inventory/HolidayReminderModal'));
const SimulationSetupModal = lazy(() => import('./components/dashboard/pos/SimulationSetupModal'));
const SubscriptionBillingModal = lazy(() => import('./components/dashboard/subscription/SubscriptionBillingModal'));
const TableQrPrintModal = lazy(() => import('./components/dashboard/tables/TableQrPrintModal'));

function ModuleLoadingFallback({ label = 'Memuat modul...' }) {
  return (
    <div className="w-full min-h-[260px] flex items-center justify-center p-6">
      <div className="bg-white border border-[#E5E5E5] rounded-2xl px-5 py-3.5 flex items-center gap-3 shadow-sm">
        <span className="w-2.5 h-2.5 rounded-full bg-[#F59E0B] animate-pulse" />
        <span className="text-xs font-bold text-[#52525B]">{label}</span>
      </div>
    </div>
  );
}
import {
  clearOfflineQueue,
  enqueueOfflineOperation,
  formatOfflineQueueLabel,
  getOfflineQueueCount,
  getOfflineQueueSummary,
  getSimulatedOfflineMode,
  isEffectiveOffline,
  setSimulatedOfflineMode,
  subscribeOfflineState
} from './services/offlineSyncService';
import {
  buildSimulationSubscriptionPreset,
  confirmSubscriptionInvoicePayment,
  createSubscriptionInvoiceRecord,
  evaluateSubscriptionState,
  fetchOrInitCompanySubscription
} from './services/subscriptionService';
import { supabase } from './services/supabaseClient';
import {
  fetchProducts,
  fetchIngredients,
  registerCompanyIngredientId,
  saveTransaction,
  syncPendingOfflineOperations,
  updateIngredientStock,
  fetchPriceHistory,
  updateIngredientPrice,
  seedMarketPricesForMissing,
  recordStockMutationLog,
  DEFAULT_MERCHANT_SETTINGS,
  fetchMerchantSettings,
  saveMerchantSettings,
  fetchOrders,
  createOrderRecord,
  updateOrderRecord,
  fetchAuditLogs,
  recordAuditLog,
  fetchStockMovements,
  recordStockMovement,
  fetchSeasonalEvents,
  clearUnavailableTablesCache,
  clearOperationalLocalCaches,
  setActiveCompanyId,
  getActiveCompanyId,
  fetchOrInitCompanyWorkspace,
  fetchWorkspaceTableState,
  saveWorkspaceTableState,
  subscribeWorkspaceTableState,
  fetchWorkspaceAddonConfigFromDb,
  saveWorkspaceAddonConfigToDb,
  saveWorkspaceBranchPrices,
  saveWorkspaceBranchProductIds,
  saveWorkspaceExtraOutletSlots,
  updateRetailProductStock,
  fetchRetailPurchasePriceHistory,
  fetchTransactions,
  fetchDailySalesHistory,
  fetchExpenses,
  createExpense,
  syncDailySalesHistoryEntries,
  syncIngredientBatchesToDb,
  updateTransactionPaymentMethod,
  formatPaymentMethodLabel,
  normalizePaymentMethodKey,
  fetchEnterpriseLocations,
  upsertEnterpriseLocation,
  deleteEnterpriseLocation,
  fetchLocationStocks,
  syncLocationStocksToDb,
  deleteLocationStockFromDb,
  fetchStockTransfers,
  upsertStockTransfer
} from './services/stockoService';
import {
  fetchStaffProfiles,
  resolveAuthenticatedEmployeeProfile,
  recordEmployeeSessionEvent,
  updateEmployeeProfile,
  clearEmployeeLocalCaches
} from './services/employeeAuditService';
import {
  createOrderPayload,
  computeBomRequirementsForItems,
  computeRetailSkuRequirementsForItems,
  resolveOrderCancellation,
  resolveOrderModification
} from './utils/orderStateMachine';
import {
  DEFAULT_SEASONAL_EVENTS,
  getUpcomingHolidayReminders,
  getHistoricalPurchaseReferenceForEvent
} from './utils/seasonalForecasting';
import { buildDailySalesHistory } from './utils/dailySalesHistory';
import { calculateMenuCogs } from './utils/cogsCalculator';
import {
  loadWorkspaceAddonConfig,
  saveWorkspaceAddonConfig
} from './utils/menuAddonConfig';
import {
  buildLightQrCatalogSnapshot,
  createQrOrderHost
} from './utils/publicQrSelfOrderSync';
import {
  createRealtimeStockChannel,
  mapMovementToStockLog
} from './utils/realtimeStockSync';
import {
  canRoleAccessTab,
  getDefaultTabForRole,
  getRoleLabel
} from './utils/roleAccess';
import {
  DEFAULT_TABLE_ROOMS,
  createDefaultTables,
  createSimulationTablesAndWaitlist,
  normalizeTableMatch,
  findBestMatchingWaitlist,
  getNextQueueCode,
  getNextTableNumber,
  loadWorkspaceTables,
  saveWorkspaceTables,
  loadWorkspaceWaitlist,
  saveWorkspaceWaitlist,
  loadWorkspaceTableRooms,
  saveWorkspaceTableRooms,
  mergeTableRoomsWithTables
} from './utils/tableQueueEngine';
import { checkExpiryStatus } from './utils/inventoryStatus';
import { deductBatchesFefo, restoreBatchesFefo } from './utils/fefoBatchEngine';
import {
  createSimulationFnbProducts,
  createSimulationFnbIngredients,
  createSimulationRetailProducts,
  createSimulationAnalyticsData,
  createSimulationEnterpriseWarehouseData
} from './data/simulationCatalog';
import {
  createDefaultEnterpriseLocations,
  seedEnterpriseLocationStocks,
  consolidateLocationStocks,
  addOrRestockLocationItem,
  editLocationItem,
  deleteLocationItem,
  disposeLocationExpiredBatches,
  createTransferDraft,
  shipTransferFromWarehouse,
  receiveTransferAtOutlet,
  shipDiscrepancyFollowUp,
  resolveTransferDiscrepancy
} from './utils/warehouseTransferEngine';

function isSelfOrderRecord(order) {
  if (!order) return false;
  if (order.cashierId === 'self-order-qr' || order.cashierRole === 'self_order') return true;
  return String(order.cashierName || '').toLowerCase().includes('qr meja');
}

function playNewOrderChime() {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const notes = [
      { freq: 880, start: 0, duration: 0.14 },
      { freq: 1174.66, start: 0.13, duration: 0.22 }
    ];
    notes.forEach(({ freq, start, duration }) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + start);
      gain.gain.setValueAtTime(0.0001, now + start);
      gain.gain.exponentialRampToValueAtTime(0.11, now + start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + start + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + start);
      osc.stop(now + start + duration + 0.02);
    });
    window.setTimeout(() => {
      ctx.close().catch(() => {});
    }, 600);
  } catch {
    // Abaikan jika autoplay audio dibatasi browser
  }
}

function AppContent() {
  const { showToast } = useNotify();
  const [currentView, setCurrentView] = useState('landing');
  const [activeTab, setActiveTab] = useState('pos');
  const [sidebarPreference, setSidebarPreference] = useState('collapsed');

  const [products, setProducts] = useState([]);
  const [ingredients, setIngredients] = useState([]);
  const [priceHistory, setPriceHistory] = useState([]);
  const [retailPriceHistory, setRetailPriceHistory] = useState([]);
  const [userRole, setUserRole] = useState('superadmin');

  // Iterasi 2 States: Operator Shift, Workflow Settings, Orders/KDS, Audit Trail & Seasonal Events
  const [currentOperator, setCurrentOperator] = useState({
    id: 'OP-SHIFT-DEFAULT',
    name: 'Kasir Shift Utama',
    role: 'superadmin',
    shiftActive: true
  });
  const [merchantSettings, setMerchantSettings] = useState(DEFAULT_MERCHANT_SETTINGS);
  const [orders, setOrders] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [stockMovements, setStockMovements] = useState([]);
  const [seasonalEvents, setSeasonalEvents] = useState(DEFAULT_SEASONAL_EVENTS);
  const [transactions, setTransactions] = useState([]);
  const [expenses, setExpenses] = useState([]);
  const [dailySalesRows, setDailySalesRows] = useState([]);
  const [staffProfiles, setStaffProfiles] = useState([]);
  const [tables, setTables] = useState(() => createDefaultTables());
  const [waitlist, setWaitlist] = useState([]);
  const [tableRooms, setTableRooms] = useState(() => [...DEFAULT_TABLE_ROOMS]);
  const [activeCompanyId, setActiveCompanyIdState] = useState(() => getActiveCompanyId() || '');
  const [addonConfig, setAddonConfig] = useState(() =>
    loadWorkspaceAddonConfig(getActiveCompanyId() || '')
  );
  const [tableSyncMeta, setTableSyncMeta] = useState({ syncing: false, lastSyncedAt: null });
  const [recentStockPulse, setRecentStockPulse] = useState({});
  const ingredientsRef = useRef(ingredients);
  ingredientsRef.current = ingredients;
  const stockRealtimeRef = useRef(null);
  const stockPulseTimersRef = useRef(new Map());
  const stockDbSyncTimerRef = useRef(null);
  const isSyncingStockRef = useRef(false);
  const tablesRef = useRef(tables);
  const waitlistRef = useRef(waitlist);
  const tableRoomsRef = useRef(tableRooms);
  const tableLocalWriteTsRef = useRef(0);
  const isSyncingTablesRef = useRef(false);
  const [unreadSelfOrders, setUnreadSelfOrders] = useState([]);
  const knownOrderIdsRef = useRef(new Set());
  const ordersHydratedRef = useRef(false);

  const seedKnownOrders = useCallback((orderList = []) => {
    const nextSet = new Set();
    if (Array.isArray(orderList)) {
      orderList.forEach((o) => {
        if (o?.id != null) nextSet.add(String(o.id));
      });
    }
    knownOrderIdsRef.current = nextSet;
    ordersHydratedRef.current = true;
  }, []);

  const detectIncomingSelfOrders = useCallback((nextOrders = []) => {
    if (!Array.isArray(nextOrders)) return;
    if (!ordersHydratedRef.current) {
      seedKnownOrders(nextOrders);
      return;
    }
    const newlyArrived = [];
    nextOrders.forEach((o) => {
      if (o?.id == null) return;
      const key = String(o.id);
      if (!knownOrderIdsRef.current.has(key)) {
        knownOrderIdsRef.current.add(key);
        const isCancelled =
          o.kitchenStatus === 'cancelled' || o.kitchenStatus === 'cancelled_waste';
        if (isSelfOrderRecord(o) && !isCancelled) {
          newlyArrived.push(o);
        }
      }
    });
    if (newlyArrived.length > 0) {
      setUnreadSelfOrders((prev) => {
        const seen = new Set(newlyArrived.map((o) => String(o.id)));
        const merged = [...newlyArrived, ...prev.filter((o) => !seen.has(String(o.id)))];
        return merged.slice(0, 15);
      });
      playNewOrderChime();
    }
  }, [seedKnownOrders]);

  const [posTableDraft, setPosTableDraft] = useState('');
  const [tableQrPrintState, setTableQrPrintState] = useState({ open: false, initialTable: '' });
  const qrOrderHostRef = useRef(null);
  const qrOrderHandlerRef = useRef(null);
  const [isRefreshingAudit, setIsRefreshingAudit] = useState(false);
  const [authNotice, setAuthNotice] = useState('');
  const [selectedReminderEvent, setSelectedReminderEvent] = useState(null);
  const [dismissedReminderBanner, setDismissedReminderBanner] = useState(false);
  const [simulationSetupOpen, setSimulationSetupOpen] = useState(false);
  const [pendingSimulationPlan, setPendingSimulationPlan] = useState(null);
  const [isSimulationMode, setIsSimulationMode] = useState(false);
  const activeSessionIdRef = useRef(null);
  const holidayToastShownRef = useRef(false);
  const stockerToastShownRef = useRef(false);
  const starterShowcaseAppliedRef = useRef(false);
  const currentViewRef = useRef(currentView);
  const expectedLoginRoleRef = useRef(null);
  const activeAuthUserIdRef = useRef(null);

  useEffect(() => {
    currentViewRef.current = currentView;
  }, [currentView]);

  useEffect(() => {
    tablesRef.current = tables;
  }, [tables]);

  useEffect(() => {
    waitlistRef.current = waitlist;
  }, [waitlist]);

  useEffect(() => {
    tableRoomsRef.current = tableRooms;
  }, [tableRooms]);

  const refreshAuditData = async () => {
    setIsRefreshingAudit(true);
    clearUnavailableTablesCache();
    const [dbAudit, dbMovements, staffRes] = await Promise.all([
      fetchAuditLogs(),
      fetchStockMovements(),
      fetchStaffProfiles()
    ]);
    if (Array.isArray(dbAudit)) setAuditLogs(dbAudit);
    if (Array.isArray(dbMovements)) setStockMovements(dbMovements);
    if (staffRes?.success && Array.isArray(staffRes.data)) setStaffProfiles(staffRes.data);
    setIsRefreshingAudit(false);
  };

  const syncTablesAndOrders = useCallback(
    async ({ silent = true, force = false } = {}) => {
      if (isSimulationMode) return;
      const cid = activeCompanyId || getActiveCompanyId();
      if (!cid) return;
      if (isSyncingTablesRef.current && !force) return;

      isSyncingTablesRef.current = true;
      if (!silent) {
        setTableSyncMeta((prev) => ({ ...prev, syncing: true }));
      }
      try {
        const [remoteTableState, remoteOrders] = await Promise.all([
          fetchWorkspaceTableState(cid),
          fetchOrders({ refreshManifest: true })
        ]);

        const recentlyWroteLocally = new Date().getTime() - tableLocalWriteTsRef.current < 1500;
        const remoteUpdatedMs = remoteTableState?.updatedAt
          ? new Date(remoteTableState.updatedAt).getTime()
          : 0;
        const shouldApplyRemoteTables =
          remoteTableState &&
          Array.isArray(remoteTableState.tables) &&
          (force ||
            !recentlyWroteLocally ||
            (remoteUpdatedMs > 0 && remoteUpdatedMs >= tableLocalWriteTsRef.current));

        if (shouldApplyRemoteTables) {
          const syncedRooms = mergeTableRoomsWithTables(
            Array.isArray(remoteTableState.rooms) && remoteTableState.rooms.length > 0
              ? remoteTableState.rooms
              : tableRoomsRef.current,
            remoteTableState.tables
          );
          tablesRef.current = remoteTableState.tables;
          waitlistRef.current = Array.isArray(remoteTableState.waitlist)
            ? remoteTableState.waitlist
            : [];
          tableRoomsRef.current = syncedRooms;
          setTables(remoteTableState.tables);
          setWaitlist(waitlistRef.current);
          setTableRooms(syncedRooms);
        }

        if (Array.isArray(remoteOrders)) {
          detectIncomingSelfOrders(remoteOrders);
          setOrders(remoteOrders);
        }

        setTableSyncMeta({
          syncing: false,
          lastSyncedAt: new Date().toISOString()
        });
      } catch {
        setTableSyncMeta((prev) => ({ ...prev, syncing: false }));
      } finally {
        isSyncingTablesRef.current = false;
      }
    },
    [activeCompanyId, isSimulationMode, detectIncomingSelfOrders]
  );

  const [enterpriseLocations, setEnterpriseLocations] = useState([]);
  const [locationStocks, setLocationStocks] = useState([]);
  const locationStocksRef = useRef([]);
  useEffect(() => {
    locationStocksRef.current = locationStocks;
  }, [locationStocks]);
  const [stockTransfers, setStockTransfers] = useState([]);
  const [isWarehouseSyncing, setIsWarehouseSyncing] = useState(false);

  const handleChangeTab = (tabId) => {
    const effectiveLocationType =
      subscriptionPlan === 'enterprise' && userRole === 'superadmin'
        ? selectedTopEnterpriseLoc?.type || activeLocationType
        : activeLocationType;
    if (
      subscriptionPlan === 'enterprise' &&
      userRole === 'superadmin' &&
      effectiveLocationType === 'warehouse' &&
      ['pos', 'tables', 'self-order'].includes(tabId)
    ) {
      showToast({
        title: 'Pilih Cabang Outlet Dulu',
        message: 'Kasir & Meja tidak tersedia di Gudang Pusat. Pindahkan cabang di menu kiri bawah.',
        variant: 'warning'
      });
      return;
    }
    const allowed = canRoleAccessTab(userRole, tabId, {
      businessType: merchantSettings?.businessType || 'fnb',
      fnbServiceMode: merchantSettings?.fnbServiceMode || 'dine_in_take_away',
      subscriptionPlan,
      locationType: effectiveLocationType
    });
    if (!allowed) {
      showToast({
        title: `Akses Dibatasi (${getRoleLabel(userRole)})`,
        message: `Peran ${getRoleLabel(userRole)} tidak memiliki izin membuka modul tersebut.`,
        variant: 'warning'
      });
      return;
    }
    setActiveTab(tabId);
    if (tabId === 'audit-trail') {
      refreshAuditData();
    }
    if ((tabId === 'tables' || tabId === 'pos') && !isSimulationMode) {
      syncTablesAndOrders({ silent: true });
    }
  };

  // State Paket Langganan ('starter' | 'pro' | 'enterprise') - Default 'pro' (Core Product)
  const [subscriptionPlan, setSubscriptionPlan] = useState('pro');
  // State Masa Aktif Uji Coba 14 Hari & Langganan Bulanan/Tahunan
  const [subscriptionRecord, setSubscriptionRecord] = useState(() =>
    buildSimulationSubscriptionPreset('trial_14', 'pro')
  );
  const [subscriptionInvoices, setSubscriptionInvoices] = useState([]);
  const [isBillingModalOpen, setIsBillingModalOpen] = useState(false);
  const [workspaceBusinessName, setWorkspaceBusinessName] = useState('Usaha Anda');
  const [isOffline, setIsOffline] = useState(() => isEffectiveOffline());
  const [isSimulatedOffline, setIsSimulatedOffline] = useState(() => getSimulatedOfflineMode());
  const [offlinePendingCount, setOfflinePendingCount] = useState(0);
  const [offlineQueueSummary, setOfflineQueueSummary] = useState({
    totalCount: 0,
    txCount: 0,
    expenseCount: 0,
    stockCount: 0
  });
  const [isSyncingOffline, setIsSyncingOffline] = useState(false);
  const isSyncingOfflineRef = useRef(false);
  const offlineRetryTimerRef = useRef(null);
  const offlineRetryAttemptsRef = useRef(0);
  const subscriptionState = useMemo(
    () => evaluateSubscriptionState(subscriptionRecord),
    [subscriptionRecord]
  );
  // State Cabang Aktif (Khusus Paket Enterprise / Multi-Outlet)
  const [activeOutlet, setActiveOutlet] = useState('Semua Cabang (Terpusat)');
  const [branchPrices, setBranchPrices] = useState({});
  const [branchProductIds, setBranchProductIds] = useState({});
  const [extraOutletSlots, setExtraOutletSlots] = useState(0);
  const [isTopBranchModalOpen, setIsTopBranchModalOpen] = useState(false);
  const [showUnassignedEmployeesFilter, setShowUnassignedEmployeesFilter] = useState(false);
  const [isAssigningUnassignedStaff, setIsAssigningUnassignedStaff] = useState(false);
  const [dismissedUnassignedBanner, setDismissedUnassignedBanner] = useState(false);

  const activeLocationType =
    currentOperator?.locationType || (userRole === 'stocker' ? 'warehouse' : 'outlet');
  const operatorLocationId = currentOperator?.locationId || '';
  const operatorOutletName = currentOperator?.outlet || '';
  const activeLocationId = useMemo(() => {
    if (userRole === 'superadmin' && subscriptionPlan === 'enterprise') {
      const matchByDropdown = enterpriseLocations.find(
        (l) => String(l.name || '').toLowerCase() === String(activeOutlet || '').toLowerCase()
      );
      if (matchByDropdown) return matchByDropdown.id;
      const fallbackLoc =
        enterpriseLocations.find((l) => l.type === 'outlet') || enterpriseLocations[0];
      return fallbackLoc?.id || '';
    }
    if (
      operatorLocationId &&
      enterpriseLocations.some((l) => l.id === operatorLocationId)
    ) {
      return operatorLocationId;
    }
    if (operatorOutletName) {
      const matchByName = enterpriseLocations.find(
        (l) =>
          l.type === activeLocationType &&
          String(l.name || '').toLowerCase() === String(operatorOutletName).toLowerCase()
      );
      if (matchByName) return matchByName.id;
    }
    const matchByType = enterpriseLocations.find((l) => l.type === activeLocationType);
    return matchByType?.id || operatorLocationId || '';
  }, [
    userRole,
    subscriptionPlan,
    activeOutlet,
    operatorLocationId,
    operatorOutletName,
    enterpriseLocations,
    activeLocationType
  ]);

  // State Riwayat Mutasi Stok (Keluar-Masuk Gudang & Antar-Cabang)
  const [stockLogs, setStockLogs] = useState([]);

  const scopedProducts = useMemo(() => {
    if (subscriptionPlan !== 'enterprise' || !activeLocationId) return products;
    const allowedIds = branchProductIds?.[activeLocationId];
    const branchFiltered = Array.isArray(allowedIds)
      ? products.filter((p) => allowedIds.includes(String(p.id)))
      : products;
    return branchFiltered.map((p) => {
      const perBranch = branchPrices?.[String(p.id)] || {};
      const customPrice = Number(perBranch[activeLocationId]);
      const basePrice = Number(p.basePrice ?? p.price) || 0;
      return {
        ...p,
        basePrice,
        branchPrices: perBranch,
        price: Number.isFinite(customPrice) && customPrice > 0 ? customPrice : basePrice
      };
    });
  }, [products, subscriptionPlan, activeLocationId, branchPrices, branchProductIds]);

  const scopedOrders = useMemo(() => {
    if (
      subscriptionPlan !== 'enterprise' ||
      !activeOutlet ||
      activeOutlet === 'Semua Cabang (Terpusat)'
    ) {
      return orders;
    }
    const targetName = String(activeOutlet).trim().toLowerCase();
    return orders.filter((o) => {
      const oLocId = String(o?.locationId || o?.location_id || '').trim();
      const oOutlet = String(o?.outlet || o?.outletName || o?.outlet_name || '')
        .trim()
        .toLowerCase();
      if (!oLocId && !oOutlet) return true;
      if (activeLocationId && oLocId && oLocId === activeLocationId) return true;
      return oOutlet === targetName;
    });
  }, [orders, subscriptionPlan, activeOutlet, activeLocationId]);

  const scopedStockLogs = useMemo(() => {
    if (
      subscriptionPlan !== 'enterprise' ||
      !activeOutlet ||
      activeOutlet === 'Semua Cabang (Terpusat)'
    ) {
      return stockLogs;
    }
    const targetName = String(activeOutlet).trim().toLowerCase();
    return stockLogs.filter((log) => {
      const logOutlet = String(log?.outlet || log?.outletName || '').trim().toLowerCase();
      if (!logOutlet) return true;
      return logOutlet === targetName;
    });
  }, [stockLogs, subscriptionPlan, activeOutlet]);

  const unassignedEnterpriseStaff = useMemo(() => {
    if (subscriptionPlan !== 'enterprise' || userRole !== 'superadmin') return [];
    const outlets = enterpriseLocations.filter((l) => l.type === 'outlet');
    if (outlets.length === 0) return [];
    const validLocIds = new Set(enterpriseLocations.map((l) => l.id));
    const validLocNames = new Set(
      enterpriseLocations.map((l) => String(l.name || '').trim().toLowerCase())
    );
    return (staffProfiles || []).filter((emp) => {
      if ((emp.role || '').toLowerCase() === 'superadmin') return false;
      const hasValidId = emp.locationId && validLocIds.has(emp.locationId);
      const hasValidName =
        emp.outletName && validLocNames.has(String(emp.outletName).trim().toLowerCase());
      return !hasValidId && !hasValidName;
    });
  }, [subscriptionPlan, userRole, enterpriseLocations, staffProfiles]);

  const handleAssignAllUnassignedStaff = async (targetOutlet) => {
    if (!targetOutlet || unassignedEnterpriseStaff.length === 0) return;
    setIsAssigningUnassignedStaff(true);
    try {
      const updatedMap = new Map();
      for (const emp of unassignedEnterpriseStaff) {
        const res = await updateEmployeeProfile({
          employee: emp,
          fullName: emp.fullName,
          role: emp.role,
          outletName: targetOutlet.name,
          locationId: targetOutlet.id,
          locationType: 'outlet'
        });
        if (res?.success && res?.employee) {
          updatedMap.set(emp.id, res.employee);
        } else {
          updatedMap.set(emp.id, {
            ...emp,
            outletName: targetOutlet.name,
            locationId: targetOutlet.id,
            locationType: 'outlet'
          });
        }
      }
      setStaffProfiles((prev) => prev.map((p) => updatedMap.get(p.id) || p));
      setShowUnassignedEmployeesFilter(false);
      showToast({
        title: 'Karyawan Ditempatkan',
        message: `${unassignedEnterpriseStaff.length} karyawan berhasil ditugaskan ke ${targetOutlet.name}.`,
        variant: 'success'
      });
    } finally {
      setIsAssigningUnassignedStaff(false);
    }
  };

  const handleAdminSelectOutlet = (nextName) => {
    if (!nextName) return;
    setActiveOutlet(nextName);
    const cid = activeCompanyId || getActiveCompanyId() || '';
    if (subscriptionPlan === 'enterprise' && userRole === 'superadmin' && cid) {
      saveAdminSelectedOutlet(cid, nextName);
    }
    const nextLoc = enterpriseLocations.find((l) => l.name === nextName);
    if (nextLoc?.type === 'warehouse' && ['pos', 'tables', 'self-order'].includes(activeTab)) {
      setActiveTab('warehouse');
      showToast({
        title: 'Beralih ke Gudang Pusat',
        message: 'Modul Kasir & Meja hanya tersedia untuk Cabang Outlet.',
        variant: 'info'
      });
    }
  };

  const handleProductCreatedInBranch = async (productId) => {
    if (subscriptionPlan !== 'enterprise' || !activeLocationId || !productId) return;
    const pid = String(productId);
    const existingList = Array.isArray(branchProductIds?.[activeLocationId])
      ? branchProductIds[activeLocationId]
      : products.map((p) => String(p.id));
    const nextMap = {
      ...(branchProductIds || {}),
      [activeLocationId]: Array.from(new Set([pid, ...existingList]))
    };
    setBranchProductIds(nextMap);
    if (!isSimulationMode) {
      await saveWorkspaceBranchProductIds(nextMap);
    }
  };

  const handleProductDeletedInBranch = async (productId) => {
    if (subscriptionPlan !== 'enterprise' || !activeLocationId || !productId) return;
    const pid = String(productId);
    const existingList = Array.isArray(branchProductIds?.[activeLocationId])
      ? branchProductIds[activeLocationId]
      : products.map((p) => String(p.id));
    const nextMap = {
      ...(branchProductIds || {}),
      [activeLocationId]: existingList.filter((id) => id !== pid)
    };
    setBranchProductIds(nextMap);
    if (!isSimulationMode) {
      await saveWorkspaceBranchProductIds(nextMap);
    }
  };

  const enrichSoldItemsWithHppSnapshot = (items = [], bomIngredients = []) => {
    if (!Array.isArray(items)) return [];
    const activeIngs =
      bomIngredients && bomIngredients.length > 0
        ? bomIngredients
        : selectedTopEnterpriseLoc
        ? mapLocationStocksToIngredients(selectedTopEnterpriseLoc.id)
        : ingredients;
    return items.map((item) => {
      if (Number.isFinite(Number(item?.hppSnapshot)) && Number(item.hppSnapshot) >= 0) {
        return item;
      }
      const { cogs } = calculateMenuCogs(item, activeIngs, businessType);
      return {
        ...item,
        hppSnapshot: Math.max(0, Math.round(Number(cogs) || 0))
      };
    });
  };

  const handleSaveBranchPrices = async (productId, branchPriceMap) => {
    if (!productId) return;
    const pid = String(productId);
    const cleaned = {};
    Object.entries(branchPriceMap || {}).forEach(([locId, val]) => {
      const num = Number(val);
      if (locId && Number.isFinite(num) && num > 0) {
        cleaned[String(locId)] = Math.round(num);
      }
    });
    setBranchPrices((prev) => ({
      ...prev,
      [pid]: cleaned
    }));
    if (!isSimulationMode) {
      await saveWorkspaceBranchPrices(pid, cleaned);
    }
  };

  const resetWorkspaceState = () => {
    setProducts([]);
    setIngredients([]);
    setPriceHistory([]);
    setRetailPriceHistory([]);
    setOrders([]);
    knownOrderIdsRef.current = new Set();
    ordersHydratedRef.current = false;
    setUnreadSelfOrders([]);
    setAuditLogs([]);
    setStockMovements([]);
    setStockLogs([]);
    setTransactions([]);
    setExpenses([]);
    setDailySalesRows([]);
    setStaffProfiles([]);
    const defaultTables = createDefaultTables();
    const defaultRooms = [...DEFAULT_TABLE_ROOMS];
    tablesRef.current = defaultTables;
    waitlistRef.current = [];
    tableRoomsRef.current = defaultRooms;
    setTables(defaultTables);
    setWaitlist([]);
    setTableRooms(defaultRooms);
    setActiveCompanyIdState('');
    setTableSyncMeta({ syncing: false, lastSyncedAt: null });
    setPosTableDraft('');
    setEnterpriseLocations([]);
    setBranchPrices({});
    setBranchProductIds({});
    setExtraOutletSlots(0);
    setLocationStocks([]);
    setStockTransfers([]);
  };

  const getTableScopeKey = (baseCid) => {
    const cid = baseCid || activeCompanyId || getActiveCompanyId();
    if (!cid) return null;
    return subscriptionPlan === 'enterprise' && activeLocationId ? `${cid}:${activeLocationId}` : cid;
  };

  useEffect(() => {
    if (currentView !== 'app' || isSimulationMode || subscriptionPlan !== 'enterprise' || !activeLocationId) {
      return;
    }
    const baseCid = activeCompanyId || getActiveCompanyId();
    if (!baseCid) return;
    const scopeKey = `${baseCid}:${activeLocationId}`;
    const localTables = loadWorkspaceTables(scopeKey);
    const localWaitlist = loadWorkspaceWaitlist(scopeKey);
    const localRooms = loadWorkspaceTableRooms(scopeKey);
    tablesRef.current = localTables;
    waitlistRef.current = localWaitlist;
    tableRoomsRef.current = localRooms;
    setTables(localTables);
    setWaitlist(localWaitlist);
    setTableRooms(localRooms);
  }, [currentView, isSimulationMode, subscriptionPlan, activeCompanyId, activeLocationId]);

  const persistTablesState = (updater) => {
    const prev = tablesRef.current;
    const next = typeof updater === 'function' ? updater(prev) : updater;
    tablesRef.current = next;
    setTables(next);
    if (!isSimulationMode) {
      const cid = getTableScopeKey();
      saveWorkspaceTables(cid, next);
      if (cid) {
        tableLocalWriteTsRef.current = new Date().getTime();
        saveWorkspaceTableState(cid, {
          tables: next,
          waitlist: waitlistRef.current,
          rooms: tableRoomsRef.current,
          updatedBy: `${currentOperator?.name || 'Staf'} (${userRole})`
        })
          .then((res) => {
            if (res?.updatedAt) {
              setTableSyncMeta((m) => ({ ...m, lastSyncedAt: res.updatedAt }));
            }
          })
          .catch(() => {});
      }
    }
  };

  const persistWaitlistState = (updater) => {
    const prev = waitlistRef.current;
    const next = typeof updater === 'function' ? updater(prev) : updater;
    waitlistRef.current = next;
    setWaitlist(next);
    if (!isSimulationMode) {
      const cid = getTableScopeKey();
      saveWorkspaceWaitlist(cid, next);
      if (cid) {
        tableLocalWriteTsRef.current = new Date().getTime();
        saveWorkspaceTableState(cid, {
          tables: tablesRef.current,
          waitlist: next,
          rooms: tableRoomsRef.current,
          updatedBy: `${currentOperator?.name || 'Staf'} (${userRole})`
        })
          .then((res) => {
            if (res?.updatedAt) {
              setTableSyncMeta((m) => ({ ...m, lastSyncedAt: res.updatedAt }));
            }
          })
          .catch(() => {});
      }
    }
  };

  const persistTableRoomsState = (updater) => {
    const prev = tableRoomsRef.current;
    const next = typeof updater === 'function' ? updater(prev) : updater;
    tableRoomsRef.current = next;
    setTableRooms(next);
    if (!isSimulationMode) {
      const cid = getTableScopeKey();
      saveWorkspaceTableRooms(cid, next);
      if (cid) {
        tableLocalWriteTsRef.current = new Date().getTime();
        saveWorkspaceTableState(cid, {
          tables: tablesRef.current,
          waitlist: waitlistRef.current,
          rooms: next,
          updatedBy: `${currentOperator?.name || 'Staf'} (${userRole})`
        })
          .then((res) => {
            if (res?.updatedAt) {
              setTableSyncMeta((m) => ({ ...m, lastSyncedAt: res.updatedAt }));
            }
          })
          .catch(() => {});
      }
    }
  };

  const syncTableOnOrderCreated = ({ tableNumber, orderChannel, orderId = null, guestName = '' }) => {
    if (orderChannel && orderChannel !== 'dine_in') return;
    if (!tableNumber) return;
    const nowIso = new Date().toISOString();
    persistTablesState((prev) => {
      const matched = normalizeTableMatch(tableNumber, prev);
      if (!matched) return prev;
      return prev.map((t) => {
        if (t.id !== matched.id) return t;
        const alreadyOccupied = t.status === 'occupied';
        const prevOrderIds = Array.isArray(t.activeOrderIds)
          ? t.activeOrderIds
          : t.activeOrderId
          ? [t.activeOrderId]
          : [];
        const nextOrderIds = alreadyOccupied
          ? [...new Set([...prevOrderIds, ...(orderId ? [orderId] : [])])]
          : orderId
          ? [orderId]
          : [];
        return {
          ...t,
          status: 'occupied',
          guestName:
            alreadyOccupied && t.guestName
              ? t.guestName
              : guestName || (t.status === 'reserved' ? t.guestName : 'Tamu Dine-In'),
          partySize:
            alreadyOccupied && t.partySize > 0
              ? t.partySize
              : t.partySize || t.capacity,
          occupiedSince: alreadyOccupied && t.occupiedSince ? t.occupiedSince : nowIso,
          activeOrderId: orderId || t.activeOrderId,
          activeOrderIds: nextOrderIds,
          notes: ''
        };
      });
    });
  };

  const syncTableOnBillSettled = (order) => {
    if (!order?.tableNumber) return;
    const matched = normalizeTableMatch(order.tableNumber, tables);
    if (!matched) return;

    const remainingUnpaidCount = orders.filter(
      (o) =>
        String(o.id) !== String(order.id) &&
        o.paymentStatus === 'unpaid' &&
        o.kitchenStatus !== 'cancelled' &&
        o.kitchenStatus !== 'cancelled_waste' &&
        Boolean(normalizeTableMatch(o.tableNumber, [matched]))
    ).length;

    if (remainingUnpaidCount > 0) {
      showToast({
        title: `Bill ${order.orderNumber} lunas`,
        message: `${matched.name} masih memiliki ${remainingUnpaidCount} pesanan tambahan yang belum lunas.`,
        variant: 'info',
        duration: 4500
      });
      return;
    }

    persistTablesState((prev) =>
      prev.map((t) =>
        t.id === matched.id
          ? {
              ...t,
              status: 'cleaning',
              guestName: '',
              partySize: 0,
              occupiedSince: null,
              sessionClearedAt: new Date().toISOString(),
              activeOrderId: null,
              activeOrderIds: [],
              notes: `Bill ${order.orderNumber} lunas — siap dibersihkan`
            }
          : t
      )
    );
    const candidate = findBestMatchingWaitlist(matched, waitlist);
    showToast({
      title: `${matched.name} → Perlu Dibersihkan`,
      message: candidate
        ? `Bill lunas! Setelah bersih, cocok untuk antrean ${candidate.queueCode} (${candidate.guestName}, ${candidate.partySize} org).`
        : 'Bill lunas. Klik 1-tap "Selesai Bersih" di Denah Meja saat sudah rapi.',
      variant: 'info',
      duration: 5000
    });
  };

  const handleAddTable = ({ name, code, area, capacity }) => {
    const newTbl = {
      id: `tbl-${Date.now()}`,
      code,
      name,
      area,
      capacity: Math.max(1, Number(capacity) || 2),
      status: 'available',
      guestName: '',
      partySize: 0,
      occupiedSince: null,
      activeOrderId: null,
      notes: ''
    };
    persistTablesState((prev) => [...prev, newTbl]);
  };

  const handleUpdateTable = (tableId, patch) => {
    persistTablesState((prev) =>
      prev.map((t) => (t.id === tableId ? { ...t, ...patch } : t))
    );
  };

  const handleDeleteTable = (tableId) => {
    persistTablesState((prev) => prev.filter((t) => t.id !== tableId));
  };

  const handleAddTableRoom = ({ name, subtitle = '', style = 'indoor', initialTablesCount = 0 }) => {
    const cleanName = String(name || '').trim();
    if (!cleanName) return false;
    const exists = tableRoomsRef.current.some(
      (r) => String(r.name || '').trim().toLowerCase() === cleanName.toLowerCase()
    );
    if (exists) {
      showToast({
        title: `Ruangan "${cleanName}" sudah ada`,
        message: 'Gunakan nama ruangan atau area lain.',
        variant: 'warning'
      });
      return false;
    }

    const nowTs = new Date().getTime();
    const newRoom = {
      id: `room-${cleanName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${nowTs}`,
      name: cleanName,
      subtitle: String(subtitle || '').trim() || `Area ${cleanName}`,
      style: style || 'indoor'
    };

    const nextRooms = [...tableRoomsRef.current, newRoom];
    tableRoomsRef.current = nextRooms;
    setTableRooms(nextRooms);

    const countToSeed = Math.max(0, Math.min(8, Number(initialTablesCount) || 0));
    let nextTables = tablesRef.current;
    if (countToSeed > 0) {
      const seeded = [...tablesRef.current];
      for (let i = 0; i < countToSeed; i += 1) {
        const sug = getNextTableNumber(seeded, cleanName);
        seeded.push({
          id: `tbl-${nowTs}-${i + 1}`,
          code: sug.code,
          name: sug.name,
          area: cleanName,
          capacity: style === 'vip' ? 6 : 4,
          status: 'available',
          guestName: '',
          partySize: 0,
          occupiedSince: null,
          activeOrderId: null,
          activeOrderIds: [],
          notes: ''
        });
      }
      nextTables = seeded;
      tablesRef.current = nextTables;
      setTables(nextTables);
    }

    if (!isSimulationMode) {
      const cid = activeCompanyId || getActiveCompanyId();
      saveWorkspaceTableRooms(cid, nextRooms);
      if (countToSeed > 0) saveWorkspaceTables(cid, nextTables);
      if (cid) {
        tableLocalWriteTsRef.current = nowTs;
        saveWorkspaceTableState(cid, {
          tables: nextTables,
          waitlist: waitlistRef.current,
          rooms: nextRooms,
          updatedBy: `${currentOperator?.name || 'Staf'} (${userRole})`
        }).catch(() => {});
      }
    }

    showToast({
      title: `Ruangan "${cleanName}" ditambahkan`,
      message:
        countToSeed > 0
          ? `${countToSeed} meja awal otomatis dibuat di ruangan ${cleanName}.`
          : `Anda dapat langsung menambahkan meja ke ruangan ${cleanName}.`,
      variant: 'success'
    });
    return true;
  };

  const handleDeleteTableRoom = (roomName) => {
    const cleanName = String(roomName || '').trim();
    if (!cleanName) return;
    const tablesInRoom = tablesRef.current.filter(
      (t) => String(t.area || '').trim().toLowerCase() === cleanName.toLowerCase()
    );
    if (tablesInRoom.length > 0) {
      showToast({
        title: `Ruangan "${cleanName}" masih berisi ${tablesInRoom.length} meja`,
        message: 'Pindahkan atau hapus meja di ruangan ini terlebih dahulu sebelum menghapus ruangan.',
        variant: 'warning'
      });
      return;
    }
    if (tableRoomsRef.current.length <= 1) {
      showToast({
        title: 'Minimal harus ada 1 ruangan',
        message: 'Denah meja membutuhkan setidaknya satu area/ruangan aktif.',
        variant: 'warning'
      });
      return;
    }
    persistTableRoomsState((prev) =>
      prev.filter((r) => String(r.name || '').trim().toLowerCase() !== cleanName.toLowerCase())
    );
    showToast({
      title: `Ruangan "${cleanName}" dihapus`,
      message: 'Daftar ruangan pada denah meja telah diperbarui.',
      variant: 'info'
    });
  };

  const handleUpdateTableStatus = (tableId, nextStatus, details = {}) => {
    const nowIso = new Date().toISOString();
    persistTablesState((prev) =>
      prev.map((t) => {
        if (t.id !== tableId) return t;
        if (nextStatus === 'available') {
          return {
            ...t,
            status: 'available',
            guestName: '',
            partySize: 0,
            occupiedSince: null,
            sessionClearedAt: t.sessionClearedAt || nowIso,
            activeOrderId: null,
            activeOrderIds: [],
            notes: ''
          };
        }
        if (nextStatus === 'cleaning') {
          return {
            ...t,
            status: 'cleaning',
            guestName: '',
            partySize: 0,
            occupiedSince: null,
            sessionClearedAt: nowIso,
            activeOrderId: null,
            activeOrderIds: [],
            notes: details.notes || 'Tamu selesai — perlu dibersihkan'
          };
        }
        if (nextStatus === 'reserved') {
          return {
            ...t,
            status: 'reserved',
            guestName: details.guestName || t.guestName || 'Reservasi',
            partySize: Number(details.partySize) || t.capacity,
            occupiedSince: nowIso,
            notes: details.notes || ''
          };
        }
        // occupied
        return {
          ...t,
          status: 'occupied',
          guestName: details.guestName || t.guestName || 'Tamu Walk-in',
          partySize: Number(details.partySize) || t.partySize || t.capacity,
          occupiedSince: t.status === 'occupied' && t.occupiedSince ? t.occupiedSince : nowIso,
          notes: details.notes ?? t.notes ?? ''
        };
      })
    );
  };

  const handleMoveTable = async (fromTableId, toTableId) => {
    const source = tables.find((t) => t.id === fromTableId);
    const dest = tables.find((t) => t.id === toTableId);
    if (!source || !dest) return;

    const nowIso = new Date().toISOString();
    const trackedIds = new Set(
      [
        ...(Array.isArray(source.activeOrderIds) ? source.activeOrderIds : []),
        ...(source.activeOrderId ? [source.activeOrderId] : [])
      ].map((id) => String(id))
    );
    const occTime = source.occupiedSince ? new Date(source.occupiedSince).getTime() : 0;
    const clearedTime = source.sessionClearedAt ? new Date(source.sessionClearedAt).getTime() : 0;
    const minOrderTime = Math.max(occTime ? occTime - 5000 : 0, clearedTime);

    // Kumpulkan semua order sesi aktif pada meja asal (termasuk repeat order & Pay-First served)
    const affectedOrders = orders
      .filter((o) => {
        if (o.kitchenStatus === 'cancelled' || o.kitchenStatus === 'cancelled_waste') return false;
        if (trackedIds.has(String(o.id))) return true;
        if (!normalizeTableMatch(o.tableNumber, [source])) return false;
        const ordTime = new Date(o.createdAt || 0).getTime();
        return minOrderTime > 0 ? ordTime >= minOrderTime : true;
      })
      .map((o) => ({
        ...o,
        tableNumber: dest.name,
        updatedAt: nowIso
      }));

    const movedOrderIds = [
      ...new Set([
        ...Array.from(trackedIds),
        ...affectedOrders.map((o) => String(o.id))
      ])
    ];

    persistTablesState((prev) =>
      prev.map((t) => {
        if (t.id === fromTableId) {
          return {
            ...t,
            status: 'cleaning',
            guestName: '',
            partySize: 0,
            occupiedSince: null,
            sessionClearedAt: nowIso,
            activeOrderId: null,
            activeOrderIds: [],
            notes: `Tamu pindah ke ${dest.name}`
          };
        }
        if (t.id === toTableId) {
          return {
            ...t,
            status: 'occupied',
            guestName: source.guestName || 'Tamu Pindah Meja',
            partySize: source.partySize || dest.capacity,
            occupiedSince: source.occupiedSince || nowIso,
            activeOrderId: affectedOrders[affectedOrders.length - 1]?.id || source.activeOrderId || null,
            activeOrderIds: movedOrderIds,
            notes: `Pindah dari ${source.name}`
          };
        }
        return t;
      })
    );

    if (affectedOrders.length > 0) {
      const updatedMap = new Map(affectedOrders.map((o) => [String(o.id), o]));
      setOrders((prev) => prev.map((o) => updatedMap.get(String(o.id)) || o));
      if (!isSimulationMode) {
        for (const ord of affectedOrders) {
          await updateOrderRecord(ord);
        }
      }
    }

    await handleRecordAudit({
      actionType: 'Order Modified',
      entityType: 'table',
      entityId: `${source.id}->${dest.id}`,
      entityName: `Pindah Meja ${source.name} → ${dest.name}`,
      beforeValue: source.name,
      afterValue: dest.name,
      deltaLabel: `${source.name} → ${dest.name}`,
      reason: `Perpindahan meja tamu (${source.guestName || 'Walk-in'})`
    });
  };

  const handleAddWaitlist = ({ guestName, partySize, preferredArea, phone, notes }) => {
    persistWaitlistState((prev) => {
      const entry = {
        id: `wl-${Date.now()}`,
        queueCode: getNextQueueCode(prev),
        guestName,
        partySize: Math.max(1, Number(partySize) || 2),
        preferredArea: preferredArea || 'Bebas',
        phone: phone || '',
        notes: notes || '',
        status: 'waiting',
        assignedTableId: null,
        assignedTableName: '',
        createdAt: new Date().toISOString(),
        seatedAt: null
      };
      return [...prev, entry];
    });
  };

  const handleSeatWaitlistGuest = (waitlistId, tableId) => {
    const guest = waitlist.find((w) => w.id === waitlistId);
    const targetTable = tables.find((t) => t.id === tableId);
    if (!guest || !targetTable) return;
    const nowIso = new Date().toISOString();

    persistWaitlistState((prev) =>
      prev.map((w) =>
        w.id === waitlistId
          ? {
              ...w,
              status: 'seated',
              assignedTableId: targetTable.id,
              assignedTableName: targetTable.name,
              seatedAt: nowIso
            }
          : w
      )
    );

    handleUpdateTableStatus(targetTable.id, 'occupied', {
      guestName: guest.guestName,
      partySize: guest.partySize,
      notes: guest.notes || `Dari antrean ${guest.queueCode}`
    });
  };

  const handleCancelWaitlistGuest = (waitlistId) => {
    persistWaitlistState((prev) =>
      prev.map((w) =>
        w.id === waitlistId
          ? { ...w, status: 'cancelled', seatedAt: new Date().toISOString() }
          : w
      )
    );
  };

  const handleOpenPosForTable = (table) => {
    if (!table) return;
    setPosTableDraft(table.name);
    handleChangeTab('pos');
  };

  const resolvedOutletLabel =
    activeOutlet === 'Semua Cabang (Terpusat)'
      ? enterpriseLocations.find((l) => l.type === 'outlet')?.name ||
        (isSimulationMode ? 'Cabang Utama - Makassar' : 'Utama')
      : activeOutlet;

  const triggerStockPulse = useCallback((changedDeltas = {}, sourceLabel = '') => {
    if (!changedDeltas || typeof changedDeltas !== 'object') return;
    const entries = Object.entries(changedDeltas);
    if (entries.length === 0) return;
    const nowIso = new Date().toISOString();

    setRecentStockPulse((prev) => {
      const next = { ...prev };
      entries.forEach(([idKey, info]) => {
        if (!idKey) return;
        const deltaLabel =
          typeof info === 'string'
            ? info
            : String(info?.deltaLabel || '');
        const isOut =
          typeof info === 'object' && info !== null && typeof info.isOut === 'boolean'
            ? info.isOut
            : deltaLabel.startsWith('-');
        next[String(idKey)] = {
          deltaLabel,
          isOut,
          sourceLabel,
          updatedAt: nowIso
        };
      });
      return next;
    });

    entries.forEach(([idKey]) => {
      const key = String(idKey);
      const existingTimer = stockPulseTimersRef.current.get(key);
      if (existingTimer) window.clearTimeout(existingTimer);
      const timer = window.setTimeout(() => {
        stockPulseTimersRef.current.delete(key);
        setRecentStockPulse((prev) => {
          if (!prev[key]) return prev;
          const copy = { ...prev };
          delete copy[key];
          return copy;
        });
      }, 6500);
      stockPulseTimersRef.current.set(key, timer);
    });
  }, []);

  const syncLiveStockFromDb = useCallback(
    async ({ silent = true } = {}) => {
      if (isSimulationMode || isSyncingStockRef.current) return;
      const cid = activeCompanyId || getActiveCompanyId();
      if (!cid) return;
      isSyncingStockRef.current = true;
      try {
        const [dbIngredients, dbProducts, dbMovements, dbAudits] = await Promise.all([
          fetchIngredients(),
          fetchProducts(),
          fetchStockMovements(),
          fetchAuditLogs()
        ]);
        if (Array.isArray(dbIngredients)) {
          const prevMap = new Map(
            (ingredientsRef.current || []).map((i) => [String(i.id), i])
          );
          const detectedDeltas = {};
          dbIngredients.forEach((nextIng) => {
            const prevIng = prevMap.get(String(nextIng.id));
            if (prevIng) {
              const diff = Number((Number(nextIng.stock || 0) - Number(prevIng.stock || 0)).toFixed(3));
              if (diff !== 0) {
                detectedDeltas[String(nextIng.id)] = {
                  deltaLabel: `${diff > 0 ? `+${diff}` : diff} ${nextIng.unit || 'pcs'}`,
                  isOut: diff < 0
                };
              }
            }
          });
          setIngredients(dbIngredients);
          if (Object.keys(detectedDeltas).length > 0) {
            triggerStockPulse(detectedDeltas, 'Pembaruan Stok');
          }
        }
        if (Array.isArray(dbProducts)) {
          setProducts(
            starterShowcaseAppliedRef.current
              ? buildStarterShowcaseProducts(dbProducts)
              : dbProducts
          );
        }
        if (Array.isArray(dbMovements)) {
          setStockMovements(dbMovements);
          const hydratedLogs = dbMovements
            .slice(0, 60)
            .map(mapMovementToStockLog)
            .filter(Boolean);
          if (hydratedLogs.length > 0) {
            setStockLogs((prev) => {
              const existingKeys = new Set(
                prev.map((l) => `${l.itemName}|${l.qty}|${String(l.timestamp || '').slice(0, 16)}`)
              );
              const merged = [...prev];
              hydratedLogs.forEach((hLog) => {
                const sig = `${hLog.itemName}|${hLog.qty}|${String(hLog.timestamp || '').slice(0, 16)}`;
                if (!existingKeys.has(sig)) {
                  existingKeys.add(sig);
                  merged.push(hLog);
                }
              });
              return merged
                .sort((a, b) => new Date(b.timestamp || 0).getTime() - new Date(a.timestamp || 0).getTime())
                .slice(0, 80);
            });
          }
        }
        if (Array.isArray(dbAudits)) {
          setAuditLogs(dbAudits);
        }
        if (!silent) {
          showToast({
            title: 'Stok gudang diperbarui',
            message: 'Data stok & mutasi terbaru sudah tersinkron dari server.',
            variant: 'success'
          });
        }
      } catch {
        // Abaikan error sementara jaringan
      } finally {
        isSyncingStockRef.current = false;
      }
    },
    [isSimulationMode, activeCompanyId, triggerStockPulse, showToast]
  );

  const handleSetIngredientsFromInventory = useCallback(
    (updater) => {
      const prevList = ingredientsRef.current || [];
      const nextList = typeof updater === 'function' ? updater(prevList) : updater;
      if (!Array.isArray(nextList)) {
        setIngredients(updater);
        return;
      }
      setIngredients(nextList);

      if (isSimulationMode) return;
      const prevById = new Map(prevList.map((i) => [String(i.id), i]));
      const nextIds = new Set(nextList.map((i) => String(i.id)));
      const changed = [];
      const changedDeltas = {};

      nextList.forEach((item) => {
        const key = String(item?.id ?? '');
        const old = prevById.get(key);
        if (!old) {
          changed.push(item);
          if (Number(item?.stock) > 0) {
            changedDeltas[key] = {
              deltaLabel: `+${Number(item.stock)} ${item.unit || 'pcs'}`,
              isOut: false
            };
          }
          return;
        }
        const stockDiff = Number((Number(item.stock || 0) - Number(old.stock || 0)).toFixed(3));
        const metaChanged =
          stockDiff !== 0 ||
          old.name !== item.name ||
          old.expiryDate !== item.expiryDate ||
          Number(old.minLimit ?? 0) !== Number(item.minLimit ?? 0) ||
          Number(old.currentMarketPrice ?? old.unitPrice ?? 0) !==
            Number(item.currentMarketPrice ?? item.unitPrice ?? 0) ||
          (old.batches?.length || 0) !== (item.batches?.length || 0);

        if (metaChanged) {
          changed.push(item);
          if (stockDiff !== 0) {
            changedDeltas[key] = {
              deltaLabel: `${stockDiff > 0 ? `+${stockDiff}` : stockDiff} ${item.unit || 'pcs'}`,
              isOut: stockDiff < 0
            };
          }
        }
      });

      const deletedIds = prevList
        .filter((old) => !nextIds.has(String(old?.id ?? '')))
        .map((old) => String(old.id));

      if (changed.length > 0 || deletedIds.length > 0) {
        stockRealtimeRef.current?.broadcastUpdate({
          updatedIngredients: changed,
          deletedIngredientIds: deletedIds,
          changedDeltas,
          sourceLabel: 'Pembaruan Stok Gudang'
        });
      }
    },
    [isSimulationMode]
  );

  const handleAddStockLog = (newLog) => {
    setStockLogs((prev) => [newLog, ...prev]);
    if (!isSimulationMode && newLog) {
      stockRealtimeRef.current?.broadcastUpdate({
        newLogs: [newLog],
        sourceLabel: newLog.type || 'Mutasi Stok Gudang'
      });
    }
  };

  const handleRecordAudit = async (payload) => {
    const baseAudit = {
      userId: currentOperator?.id || 'operator-active',
      userName: currentOperator?.name || 'Admin Operasional',
      role: currentOperator?.role || userRole,
      outlet: resolvedOutletLabel,
      ...payload
    };

    const auditRecord = isSimulationMode
      ? {
          id: `SIM-AUD-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          createdAt: new Date().toISOString(),
          ...baseAudit
        }
      : await recordAuditLog(baseAudit);
    setAuditLogs((prev) => [auditRecord, ...prev]);

    if (payload.movementType) {
      const baseMov = {
        ingredientId: payload.entityId || null,
        ingredientName: payload.entityName || 'Bahan Baku',
        movementType: payload.movementType,
        qtyChange: payload.qtyChange || 0,
        beforeStock: payload.beforeStock ?? 0,
        afterStock: payload.afterStock ?? 0,
        unit: payload.unit || 'pcs',
        costImpact: payload.costImpact || 0,
        orderId: payload.orderId || null,
        userId: currentOperator?.id || 'operator-active',
        userName: currentOperator?.name || 'Admin Operasional',
        role: currentOperator?.role || userRole,
        cashierName: payload.cashierName || '',
        reason: payload.reason || ''
      };
      const mov = isSimulationMode
        ? {
            id: `SIM-MOV-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            createdAt: new Date().toISOString(),
            ...baseMov
          }
        : await recordStockMovement(baseMov);
      setStockMovements((prev) => [mov, ...prev]);
      if (!isSimulationMode) {
        stockRealtimeRef.current?.broadcastUpdate({
          newAudits: [auditRecord],
          newMovements: [mov],
          sourceLabel: payload.reason || payload.actionType || 'Mutasi Stok'
        });
      }
    } else if (!isSimulationMode) {
      stockRealtimeRef.current?.broadcastUpdate({
        newAudits: [auditRecord],
        sourceLabel: payload.reason || payload.actionType || 'Aktivitas'
      });
    }
  };

  const handleUpdateIngredientPrice = async (arg1, arg2, arg3) => {
    const ingredient = arg1?.ingredient ? arg1.ingredient : arg1;
    const newPrice = arg1?.ingredient ? arg1.newPrice : arg2;
    const initialPrice = arg1?.ingredient ? arg1.initialPrice : undefined;
    const notes = arg1?.ingredient ? arg1.notes : arg3;

    const oldPrice = Number(
      ingredient?.currentMarketPrice ?? ingredient?.unitPrice ?? ingredient?.unit_price ?? 0
    );
    const res = await updateIngredientPrice({ ingredient, newPrice, initialPrice, notes });
    setIngredients((prev) =>
      prev.map((ing) =>
        ing.id === ingredient.id
          ? {
              ...ing,
              unitPrice: Number(res?.currentMarketPrice ?? newPrice),
              currentMarketPrice: Number(res?.currentMarketPrice ?? newPrice),
              initialPurchasePrice: Number(
                res?.initialPurchasePrice ?? ing.initialPurchasePrice ?? oldPrice
              )
            }
          : ing
      )
    );
    if (res?.entry) {
      setPriceHistory((prev) => [res.entry, ...prev]);
    }

    const nextMarketPrice = Math.max(0, Number(res?.currentMarketPrice ?? newPrice) || 0);
    const cleanIngName = String(ingredient?.name || '').split(' | ')[0].trim().toLowerCase();
    const currentLocStocks = locationStocksRef.current || locationStocks;
    if (subscriptionPlan === 'enterprise' && currentLocStocks.length > 0 && ingredient) {
      const targetLocId = ingredient?.locationId || activeLocationId || '';
      const touchedLocIds = new Set();
      const nextLocStocks = currentLocStocks.map((s) => {
        const matchesItemId = String(s.itemId) === String(ingredient.id);
        const matchesLocName =
          targetLocId &&
          s.locationId === targetLocId &&
          String(s.itemName || '').trim().toLowerCase() === cleanIngName;
        if (!matchesItemId && !matchesLocName) return s;
        touchedLocIds.add(s.locationId);
        const nextBatches = Array.isArray(s.batches)
          ? s.batches.map((b) => ({ ...b, unitCost: nextMarketPrice }))
          : [];
        return {
          ...s,
          unitCost: nextMarketPrice,
          batches: nextBatches,
          updatedAt: new Date().toISOString()
        };
      });
      if (touchedLocIds.size > 0) {
        locationStocksRef.current = nextLocStocks;
        setLocationStocks(nextLocStocks);
        if (!isSimulationMode) {
          for (const lid of touchedLocIds) {
            await syncLocationStocksToDb(nextLocStocks, lid);
          }
        }
      }
    }

    await handleRecordAudit({
      actionType: 'Price Update',
      entityType: 'ingredient',
      entityId: ingredient?.id,
      entityName: String(ingredient?.name || '').split(' | ')[0],
      beforeValue: `Rp ${oldPrice.toLocaleString('id-ID')}`,
      afterValue: `Rp ${Number(newPrice || 0).toLocaleString('id-ID')}`,
      deltaLabel: res?.entry?.changePct
        ? `${res.entry.changePct > 0 ? `+${res.entry.changePct}%` : `${res.entry.changePct}%`}`
        : '',
      reason: notes || 'Pembaruan harga pasar bahan baku'
    });

    showToast({
      title: 'Harga bahan baku berhasil diperbarui',
      message: `${String(ingredient?.name || '').split(' | ')[0]}: Rp ${Number(newPrice || 0).toLocaleString('id-ID')}`,
      variant: 'success'
    });

    return res;
  };

  const handleBatchFillMarketPrices = async () => {
    const res = await seedMarketPricesForMissing(ingredients);
    if (res?.updated && res.updated.length > 0) {
      setIngredients(res.updated);
      showToast({
        title: 'Estimasi harga pasar diterapkan',
        message: `${res.entries?.length || 0} bahan baku diperbarui untuk kalkulasi HPP.`,
        variant: 'success'
      });
    }
    if (res?.entries && res.entries.length > 0) {
      setPriceHistory((prev) => [...res.entries, ...prev]);
    }
    return res;
  };

  const applyStockDeltas = async (
    deltas = [],
    { movementType, actionType, reason, orderId, logType, isAddition = false }
  ) => {
    if (subscriptionPlan === 'starter' || !Array.isArray(deltas) || deltas.length === 0) {
      return;
    }

    let updatedIngredients = [...ingredients];
    const newLogs = [];

    for (const d of deltas) {
      const idx = updatedIngredients.findIndex((ing) => String(ing.id) === String(d.ingredientId));
      if (idx < 0) continue;

      const cur = updatedIngredients[idx];
      const absAmount = Math.abs(Number(d.amount || 0));
      const beforeStock = Number(cur.stock) || 0;

      let nextItemState;
      let actualSignedDelta;
      let batchTraceLabel = '';

      if (isAddition) {
        const restored = restoreBatchesFefo(cur, absAmount);
        nextItemState = restored.updatedIngredient;
        actualSignedDelta = absAmount;
      } else {
        const deducted = deductBatchesFefo(cur, absAmount);
        nextItemState = deducted.updatedIngredient;
        actualSignedDelta = -Number(deducted.deductedTotal || 0);
        if (deducted.allocations && deducted.allocations.length > 0) {
          batchTraceLabel =
            ' [FEFO: ' +
            deducted.allocations
              .map((a) => `${a.batchCode} (-${a.deductedQty}, exp ${a.expiryDate})`)
              .join('; ') +
            ']';
        }
      }

      const afterStock = Math.max(0, Number(nextItemState.stock) || 0);
      updatedIngredients[idx] = nextItemState;
      if (!isSimulationMode && !String(cur.id).startsWith('SIM-')) {
        await updateIngredientStock(cur.id, afterStock, nextItemState.expiryDate);
        await syncIngredientBatchesToDb(cur.id, nextItemState.batches || []);
      }

      const cleanName = String(cur.name || '').split(' | ')[0];
      const fullReason = `${reason}${batchTraceLabel}`;
      const logEntry = {
        id: `MOV-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        timestamp: new Date().toISOString(),
        itemName: cleanName,
        type: logType,
        qty: `${actualSignedDelta >= 0 ? `+${actualSignedDelta}` : actualSignedDelta} ${cur.unit}`,
        outlet: resolvedOutletLabel,
        note: fullReason
      };
      newLogs.push(logEntry);
      if (!isSimulationMode && !String(cur.id).startsWith('SIM-')) {
        recordStockMutationLog({ ...logEntry, ingredientId: cur.id });
      }

      await handleRecordAudit({
        actionType,
        entityType: 'ingredient',
        entityId: cur.id,
        entityName: cleanName,
        beforeValue: `${beforeStock} ${cur.unit}`,
        afterValue: `${afterStock} ${cur.unit}`,
        deltaLabel: `${actualSignedDelta >= 0 ? `+${actualSignedDelta}` : actualSignedDelta} ${cur.unit}`,
        reason: fullReason,
        movementType,
        qtyChange: actualSignedDelta,
        beforeStock,
        afterStock,
        unit: cur.unit,
        costImpact:
          movementType === 'WASTE_LOSS'
            ? Math.round(Math.abs(actualSignedDelta) * Number(cur.currentMarketPrice ?? cur.unitPrice ?? 0))
            : 0,
        orderId
      });
    }

    setIngredients(updatedIngredients);
    if (newLogs.length > 0) {
      setStockLogs((prev) => [...newLogs, ...prev]);
    }
    if (!isSimulationMode) {
      const changedIngs = [];
      const changedDeltas = {};
      deltas.forEach((d) => {
        const matched = updatedIngredients.find(
          (ing) => String(ing.id) === String(d.ingredientId)
        );
        if (matched) {
          changedIngs.push(matched);
          const signed = isAddition
            ? Math.abs(Number(d.amount || 0))
            : -Math.abs(Number(d.amount || 0));
          changedDeltas[String(matched.id)] = {
            deltaLabel: `${signed > 0 ? `+${signed}` : signed} ${matched.unit || 'pcs'}`,
            isOut: signed < 0
          };
        }
      });
      if (changedIngs.length > 0 || newLogs.length > 0) {
        stockRealtimeRef.current?.broadcastUpdate({
          updatedIngredients: changedIngs,
          changedDeltas,
          newLogs,
          sourceLabel: reason || logType || 'Transaksi Kasir (POS)'
        });
      }
    }
    if (subscriptionPlan === 'enterprise' && locationStocks.length > 0) {
      const targetOutletLoc =
        enterpriseLocations.find((l) => l.id === activeLocationId && l.type === 'outlet') ||
        enterpriseLocations.find(
          (l) =>
            l.type === 'outlet' &&
            (l.id === currentOperator?.locationId || l.name === resolvedOutletLabel)
        ) ||
        enterpriseLocations.find((l) => l.type === 'outlet');
      if (targetOutletLoc) {
        const deltaById = new Map();
        const deltaByName = new Map();
        deltas.forEach((d) => {
          const signed = isAddition ? Math.abs(Number(d.amount || 0)) : -Math.abs(Number(d.amount || 0));
          if (d.ingredientId) {
            deltaById.set(String(d.ingredientId), (deltaById.get(String(d.ingredientId)) || 0) + signed);
          }
          if (d.ingredientName) {
            const nameKey = String(d.ingredientName).split(' | ')[0].trim().toLowerCase();
            if (nameKey) deltaByName.set(nameKey, (deltaByName.get(nameKey) || 0) + signed);
          }
        });
        const nextLocStocks = locationStocks.map((row) => {
          if (row.locationId !== targetOutletLoc.id || row.itemType !== 'ingredient') return row;
          const nameKey = String(row.itemName || '').trim().toLowerCase();
          const change = deltaById.get(String(row.itemId)) ?? deltaByName.get(nameKey);
          if (!change) return row;

          const curQty = Number(row.stockQty) || 0;
          const absChange = Math.abs(change);
          const hasBatches = Array.isArray(row.batches) && row.batches.length > 0;
          let nextQty = Math.max(0, Number((curQty + change).toFixed(3)));
          let nextBatches = row.batches || [];

          if (hasBatches) {
            const pseudoIng = {
              id: row.itemId,
              name: row.itemName,
              unit: row.unit,
              stock: curQty,
              unitPrice: row.unitCost,
              batches: row.batches
            };
            const fefoRes =
              change > 0 ? restoreBatchesFefo(pseudoIng, absChange) : deductBatchesFefo(pseudoIng, absChange);
            nextQty = Math.max(0, Number(fefoRes.updatedIngredient.stock) || 0);
            nextBatches = fefoRes.updatedIngredient.batches || [];
          }

          if (!updatedIngredients.some((ing) => String(ing.id) === String(row.itemId))) {
            newLogs.push({
              id: `MOV-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              timestamp: new Date().toISOString(),
              itemName: row.itemName,
              type: logType,
              qty: `${change >= 0 ? `+${change}` : change} ${row.unit}`,
              outlet: targetOutletLoc.name,
              note: reason
            });
          }

          return {
            ...row,
            stockQty: nextQty,
            batches: nextBatches,
            updatedAt: new Date().toISOString()
          };
        });
        setLocationStocks(nextLocStocks);
        if (newLogs.length > 0) {
          setStockLogs((prev) => [...newLogs, ...prev]);
        }
        if (!isSimulationMode) {
          syncLocationStocksToDb(nextLocStocks, targetOutletLoc.id);
        }
      }
    }
  };

  const applyRetailStockDeltas = async (
    deltas = [],
    { movementType, actionType, reason, orderId, logType, isAddition = false }
  ) => {
    if (subscriptionPlan === 'starter' || !Array.isArray(deltas) || deltas.length === 0) {
      return;
    }

    let updatedProducts = [...products];
    const newLogs = [];
    const activeCashierName = currentOperator?.name || 'Kasir Aktif';

    for (const d of deltas) {
      const idx = updatedProducts.findIndex((p) => String(p.id) === String(d.productId));
      if (idx < 0) continue;

      const cur = updatedProducts[idx];
      const deltaSigned = isAddition ? Math.abs(Number(d.amount || 0)) : -Math.abs(Number(d.amount || 0));
      const beforeStock = Number(cur.stock ?? 0);
      const afterStock = Math.max(0, Number((beforeStock + deltaSigned).toFixed(3)));
      const unit = cur.unit || 'pcs';

      updatedProducts[idx] = { ...cur, stock: afterStock };
      if (!isSimulationMode && !String(cur.id).startsWith('SIM-')) {
        await updateRetailProductStock(cur.id, afterStock);
      }

      const logEntry = {
        id: `MOV-RET-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        timestamp: new Date().toISOString(),
        itemName: cur.name,
        type: logType || (isAddition ? 'MASUK (Reversal Ritel)' : 'KELUAR (Otomatis POS Ritel)'),
        qty: `${deltaSigned >= 0 ? `+${deltaSigned}` : deltaSigned} ${unit}`,
        outlet: resolvedOutletLabel,
        note: reason
      };
      newLogs.push(logEntry);
      if (!isSimulationMode && !String(cur.id).startsWith('SIM-')) {
        recordStockMutationLog({ ...logEntry, ingredientId: cur.id });
      }

      await handleRecordAudit({
        actionType,
        entityType: 'product',
        entityId: cur.id,
        entityName: cur.sku ? `${cur.name} (${cur.sku})` : cur.name,
        beforeValue: `${beforeStock} ${unit}`,
        afterValue: `${afterStock} ${unit}`,
        deltaLabel: `${deltaSigned >= 0 ? `+${deltaSigned}` : deltaSigned} ${unit}`,
        reason,
        movementType,
        qtyChange: deltaSigned,
        beforeStock,
        afterStock,
        unit,
        cashierName: activeCashierName,
        costImpact:
          movementType === 'WASTE_LOSS'
            ? Math.round(Math.abs(deltaSigned) * Number(cur.purchasePrice || d.purchasePrice || 0))
            : 0,
        orderId
      });
    }

    setProducts(updatedProducts);
    if (newLogs.length > 0) {
      setStockLogs((prev) => [...newLogs, ...prev]);
    }
    if (!isSimulationMode) {
      const changedProds = deltas
        .map((d) => updatedProducts.find((p) => String(p.id) === String(d.productId)))
        .filter(Boolean);
      if (changedProds.length > 0 || newLogs.length > 0) {
        stockRealtimeRef.current?.broadcastUpdate({
          updatedProducts: changedProds,
          newLogs,
          sourceLabel: reason || logType || 'Penjualan Ritel (POS)'
        });
      }
    }
    if (subscriptionPlan === 'enterprise' && locationStocks.length > 0) {
      const targetOutletLoc =
        enterpriseLocations.find((l) => l.id === activeLocationId && l.type === 'outlet') ||
        enterpriseLocations.find(
          (l) =>
            l.type === 'outlet' &&
            (l.id === currentOperator?.locationId || l.name === resolvedOutletLabel)
        ) ||
        enterpriseLocations.find((l) => l.type === 'outlet');
      if (targetOutletLoc) {
        const deltaById = new Map();
        deltas.forEach((d) => {
          const signed = isAddition ? Math.abs(Number(d.amount || 0)) : -Math.abs(Number(d.amount || 0));
          deltaById.set(String(d.productId), (deltaById.get(String(d.productId)) || 0) + signed);
        });
        const nextLocStocks = locationStocks.map((row) => {
          if (row.locationId !== targetOutletLoc.id || row.itemType !== 'product') return row;
          const change = deltaById.get(String(row.itemId));
          if (!change) return row;
          return {
            ...row,
            stockQty: Math.max(0, Number(((Number(row.stockQty) || 0) + change).toFixed(3))),
            updatedAt: new Date().toISOString()
          };
        });
        setLocationStocks(nextLocStocks);
        if (!isSimulationMode) {
          syncLocationStocksToDb(nextLocStocks, targetOutletLoc.id);
        }
      }
    }
  };

  const checkUserRole = async (user) => {
    if (!user?.id) return;
    const profile = await resolveAuthenticatedEmployeeProfile(user);
    if (!profile) return;

    const expectedRole = expectedLoginRoleRef.current;
    if (expectedRole && profile.role !== expectedRole) {
      const roleLabels = {
        superadmin: 'Admin',
        kasir: 'Kasir',
        waiter: 'Waiter',
        stocker: 'Stocker',
        finance: 'Finance'
      };
      expectedLoginRoleRef.current = null;
      setAuthNotice(
        `Akun ini terdaftar sebagai ${roleLabels[profile.role] || profile.role}, bukan ${roleLabels[expectedRole] || expectedRole}. Pilih kategori ${roleLabels[profile.role] || profile.role} untuk masuk.`
      );
      currentViewRef.current = 'login';
      setCurrentView('login');
      await supabase.auth.signOut();
      setUserRole('superadmin');
      return;
    }
    expectedLoginRoleRef.current = null;

    if (!profile.hasRoleAccess || profile.isActive === false) {
      await recordEmployeeSessionEvent({
        userId: profile.id,
        fullName: profile.fullName,
        email: profile.email,
        role: profile.role,
        outletName: profile.outletName,
        eventType: 'blocked_inactive'
      });
      setAuthNotice(
        profile.isActive === false
          ? `Akun karyawan atas nama "${profile.fullName}" berstatus nonaktif / resign. Hubungi Admin untuk aktivasi.`
          : 'Akses karyawan telah dicabut. Hubungi Admin.'
      );
      await supabase.auth.signOut();
      setUserRole('superadmin');
      setCurrentView('login');
      return;
    }

    setAuthNotice('');
    setIsSimulationMode(false);
    starterShowcaseAppliedRef.current = false;
    setUserRole(profile.role);
    setActiveTab(
      getDefaultTabForRole(profile.role, {
        businessType: user.user_metadata?.business_type || 'fnb'
      })
    );

    const resolvedCompanyId = profile.companyId || user.user_metadata?.company_id || user.id;
    setActiveCompanyIdState(resolvedCompanyId);
    const workspace = await fetchOrInitCompanyWorkspace({
      companyId: resolvedCompanyId,
      adminId: profile.role === 'superadmin' ? user.id : resolvedCompanyId,
      adminEmail: profile.role === 'superadmin' ? profile.email : '',
      adminName: profile.role === 'superadmin' ? profile.fullName : 'Admin',
      businessName: user.user_metadata?.business_name || 'Usaha Utama',
      businessType: user.user_metadata?.business_type || 'fnb',
      fnbServiceMode: user.user_metadata?.fnb_service_mode || 'dine_in_take_away',
      paymentFlow: user.user_metadata?.payment_flow || 'pay_first',
      subscriptionPlan: user.user_metadata?.subscription_plan || 'pro',
      forceReset: false
    });

    const resolvedPlan =
      profile.role === 'superadmin' && user.user_metadata?.subscription_plan === 'enterprise'
        ? 'enterprise'
        : workspace?.subscriptionPlan || user.user_metadata?.subscription_plan || 'pro';
    const subRes = await fetchOrInitCompanySubscription({
      companyId: resolvedCompanyId,
      preferredPlan: resolvedPlan,
      billingCycle: user.user_metadata?.billing_cycle || 'monthly',
      paymentMethod: user.user_metadata?.payment_method || 'qris',
      isSimulationMode: false
    });
    const nextSubRecord = subRes?.subscription || null;
    setSubscriptionRecord(nextSubRecord);
    setSubscriptionInvoices(Array.isArray(subRes?.invoices) ? subRes.invoices : []);
    const nextSubState = evaluateSubscriptionState(nextSubRecord);
    const activeEffectivePlan = nextSubState?.effectivePlanId || resolvedPlan;
    setSubscriptionPlan(activeEffectivePlan);
    setWorkspaceBusinessName(
      workspace?.businessName || user.user_metadata?.business_name || 'Usaha Anda'
    );
    setBranchPrices(workspace?.branchPrices || {});
    setBranchProductIds(workspace?.branchProductIds || {});
    setExtraOutletSlots(Number(workspace?.extraOutletSlots) || 0);

    const resolvedBusinessType =
      workspace?.businessType || user.user_metadata?.business_type || 'fnb';
    const resolvedFnbServiceMode =
      workspace?.fnbServiceMode || user.user_metadata?.fnb_service_mode || 'dine_in_take_away';
    const resolvedPaymentFlow =
      resolvedBusinessType === 'retail'
        ? 'pay_first'
        : workspace?.paymentFlow || user.user_metadata?.payment_flow || 'pay_first';
    const resolvedDefaultOrderChannel =
      resolvedBusinessType === 'retail'
        ? workspace?.defaultOrderChannel && workspace.defaultOrderChannel !== 'dine_in'
          ? workspace.defaultOrderChannel
          : 'take_away'
        : resolvedBusinessType === 'fnb' && resolvedFnbServiceMode === 'take_away_only'
        ? 'take_away'
        : workspace?.defaultOrderChannel || 'dine_in';
    setMerchantSettings((prev) => ({
      ...prev,
      businessType: resolvedBusinessType,
      fnbServiceMode: resolvedFnbServiceMode,
      defaultOrderChannel: resolvedDefaultOrderChannel,
      paymentFlow: resolvedPaymentFlow
    }));

    const [
      dbProducts,
      dbIngredients,
      historyRes,
      dbOrders,
      dbAudit,
      dbMovements,
      staffRes,
      retailHistoryRes,
      dbTransactions,
      dbDailySales,
      dbExpenses,
      dbTableState,
      dbAddonConfig
    ] = await Promise.all([
      fetchProducts(),
      fetchIngredients(),
      fetchPriceHistory(),
      fetchOrders({ refreshManifest: true }),
      fetchAuditLogs(),
      fetchStockMovements(),
      fetchStaffProfiles(),
      fetchRetailPurchasePriceHistory(),
      fetchTransactions(),
      fetchDailySalesHistory(),
      fetchExpenses(),
      fetchWorkspaceTableState(resolvedCompanyId),
      fetchWorkspaceAddonConfigFromDb(resolvedCompanyId)
    ]);

    const safeProducts = Array.isArray(dbProducts) ? dbProducts : [];
    const safeIngredients = Array.isArray(dbIngredients) ? dbIngredients : [];
    setProducts(safeProducts);
    setIngredients(safeIngredients);
    const validIngIds = new Set(safeIngredients.map((i) => String(i.id)));
    setPriceHistory(
      Array.isArray(historyRes?.data)
        ? historyRes.data.filter((h) => validIngIds.has(String(h.ingredientId)))
        : []
    );
    setRetailPriceHistory(Array.isArray(retailHistoryRes) ? retailHistoryRes : []);
    const safeDbOrders = Array.isArray(dbOrders) ? dbOrders : [];
    seedKnownOrders(safeDbOrders);
    setUnreadSelfOrders([]);
    setOrders(safeDbOrders);
    setAuditLogs(Array.isArray(dbAudit) ? dbAudit : []);
    const safeDbMovements = Array.isArray(dbMovements) ? dbMovements : [];
    setStockMovements(safeDbMovements);
    setStaffProfiles(staffRes?.success && Array.isArray(staffRes.data) ? staffRes.data : []);
    setTransactions(Array.isArray(dbTransactions) ? dbTransactions : []);
    setExpenses(Array.isArray(dbExpenses) ? dbExpenses : []);
    setDailySalesRows(Array.isArray(dbDailySales) ? dbDailySales : []);
    const initialTables = Array.isArray(dbTableState?.tables)
      ? dbTableState.tables
      : loadWorkspaceTables(resolvedCompanyId);
    const initialWaitlist = Array.isArray(dbTableState?.waitlist)
      ? dbTableState.waitlist
      : loadWorkspaceWaitlist(resolvedCompanyId);
    const initialRooms = mergeTableRoomsWithTables(
      Array.isArray(dbTableState?.rooms) && dbTableState.rooms.length > 0
        ? dbTableState.rooms
        : loadWorkspaceTableRooms(resolvedCompanyId, initialTables),
      initialTables
    );
    tablesRef.current = initialTables;
    waitlistRef.current = initialWaitlist;
    tableRoomsRef.current = initialRooms;
    setTables(initialTables);
    setWaitlist(initialWaitlist);
    setTableRooms(initialRooms);
    setAddonConfig(dbAddonConfig || loadWorkspaceAddonConfig(resolvedCompanyId));
    setTableSyncMeta({
      syncing: false,
      lastSyncedAt: dbTableState?.updatedAt || new Date().toISOString()
    });
    setPosTableDraft('');
    setStockLogs(
      safeDbMovements
        .slice(0, 60)
        .map(mapMovementToStockLog)
        .filter(Boolean)
    );
    setCurrentOperator({
      id: profile.id,
      name: profile.fullName,
      email: profile.email,
      role: profile.role,
      outlet: profile.outletName,
      locationId: profile.locationId || '',
      locationType: profile.locationType || 'outlet',
      shiftActive: true,
      isAuthenticatedEmployee: ['kasir', 'waiter', 'stocker', 'finance'].includes(profile.role)
    });

    if (resolvedPlan === 'enterprise') {
      const [dbLocs, dbLocStocks, dbTransfers] = await Promise.all([
        fetchEnterpriseLocations(resolvedCompanyId, {
          preferDbTruth: profile.role === 'superadmin'
        }),
        fetchLocationStocks(resolvedCompanyId),
        fetchStockTransfers(resolvedCompanyId)
      ]);
      let finalLocs = Array.isArray(dbLocs) ? dbLocs : [];
      if (finalLocs.length === 0) {
        finalLocs = createDefaultEnterpriseLocations(resolvedCompanyId);
        if (profile.role === 'superadmin') {
          for (const l of finalLocs) {
            await upsertEnterpriseLocation(l);
          }
        }
      }
      setEnterpriseLocations(finalLocs);
      if (finalLocs.length > 0) {
        if (profile.role === 'superadmin') {
          const hasAnyOutlet = finalLocs.some((l) => l.type === 'outlet');
          const savedOutlet = loadAdminSelectedOutlet(
            profile.companyId || getActiveCompanyId() || ''
          );
          const matchedSaved = finalLocs.find((l) => l.name === savedOutlet);
          const resolvedOutlet =
            matchedSaved?.name ||
            finalLocs.find((l) => l.type === 'outlet')?.name ||
            finalLocs[0].name;
          setActiveOutlet((prev) =>
            finalLocs.some((l) => l.name === prev) ? prev : resolvedOutlet
          );
          if (!hasAnyOutlet) {
            setActiveTab('warehouse');
          } else if (
            matchedSaved?.type === 'warehouse' &&
            ['pos', 'tables', 'self-order'].includes(activeTab)
          ) {
            setActiveTab('warehouse');
          }
        } else {
          // Kasir, Stocker, dan Finance dikunci ketat ke lokasi cabangnya masing-masing
          const matchedStaffLoc =
            finalLocs.find((l) => l.id === profile.locationId) ||
            finalLocs.find(
              (l) =>
                String(l.name || '').trim().toLowerCase() ===
                String(profile.outletName || '').trim().toLowerCase()
            ) ||
            null;
          setActiveOutlet(
            matchedStaffLoc?.name ||
              profile.outletName ||
              finalLocs.find((l) => l.type === 'outlet')?.name ||
              finalLocs[0].name
          );
        }
      }
      // Pada akun live Supabase, gabungkan jika ada baris duplikat nama+satuan yang sama di lokasi yang sama menjadi batch FEFO
      const rawDbStocks = Array.isArray(dbLocStocks) ? dbLocStocks : [];
      const { consolidated, duplicateRowIds } = consolidateLocationStocks(rawDbStocks);
      setLocationStocks(consolidated);
      if (duplicateRowIds.length > 0) {
        const myLocStocks = consolidated.filter((s) =>
          profile.role === 'superadmin' ? true : s.locationId === (profile.locationId || '')
        );
        if (myLocStocks.length > 0) {
          await syncLocationStocksToDb(myLocStocks);
        }
        for (const dupId of duplicateRowIds) {
          await deleteLocationStockFromDb(dupId, consolidated);
        }
      }
      // Pastikan bahan baku yang sudah diinput di Warehouse ikut terbaca di daftar bahan Admin Live
      const whLoc = finalLocs.find((l) => l.type === 'warehouse');
      if (whLoc && resolvedBusinessType !== 'retail') {
        const whIngRows = consolidated.filter(
          (s) => s.locationId === whLoc.id && (!s.itemType || s.itemType === 'ingredient')
        );
        if (whIngRows.length > 0) {
          const existingIngKeys = new Set(
            safeIngredients.map(
              (ing) =>
                `${String(ing.name || '').trim().toLowerCase()}::${String(ing.unit || 'pcs')
                  .trim()
                  .toLowerCase()}`
            )
          );
          const missingFromMain = whIngRows.filter((row) => {
            const k = `${String(row.itemName || '').trim().toLowerCase()}::${String(
              row.unit || 'pcs'
            )
              .trim()
              .toLowerCase()}`;
            return !existingIngKeys.has(k);
          });
          if (missingFromMain.length > 0) {
            const projected = missingFromMain.map((row) => ({
              id: row.itemId,
              name: row.itemName,
              stock: Number(row.stockQty) || 0,
              unit: row.unit || 'pcs',
              minLimit: Number(row.minLimit) || 5,
              unitPrice: Number(row.unitCost) || 0,
              currentMarketPrice: Number(row.unitCost) || 0,
              initialPurchasePrice: Number(row.unitCost) || 0,
              expiryDate: row.expiryDate || '',
              entryDate: new Date().toISOString().slice(0, 10),
              batches: Array.isArray(row.batches) ? row.batches : []
            }));
            setIngredients((prev) => [...projected, ...prev]);
          }
        }
      }
      setStockTransfers(Array.isArray(dbTransfers) ? dbTransfers : []);
    } else {
      setEnterpriseLocations([]);
    setBranchPrices({});
      setLocationStocks([]);
      setStockTransfers([]);
    }

    if (!activeSessionIdRef.current) {
      const ses = await recordEmployeeSessionEvent({
        userId: profile.id,
        fullName: profile.fullName,
        email: profile.email,
        role: profile.role,
        outletName: profile.outletName,
        eventType: 'login'
      });
      activeSessionIdRef.current = ses?.id || null;
    }

    setActiveTab(
      getDefaultTabForRole(profile.role, {
        businessType: resolvedBusinessType,
        subscriptionPlan: resolvedPlan
      })
    );
  };

  const buildStarterShowcaseProducts = (list = []) => {
    if (!Array.isArray(list) || list.length === 0) return list;
    const presetStocks = [15, 3, 0, 10];
    return list.map((p, idx) => {
      if (p.productMode === 'retail' || businessType === 'retail') {
        return p;
      }
      return {
        ...p,
        stock: presetStocks[idx] !== undefined ? presetStocks[idx] : 10,
        minLimit: 3
      };
    });
  };

  useEffect(() => {
    async function loadBackendData() {
      const [
        dbProducts,
        dbIngredients,
        historyRes,
        savedSettings,
        dbOrders,
        dbAudit,
        dbMovements,
        dbEvents,
        staffRes,
        retailHistoryRes,
        dbTransactions,
        dbDailySales,
        dbExpenses
      ] = await Promise.all([
        fetchProducts(),
        fetchIngredients(),
        fetchPriceHistory(),
        fetchMerchantSettings(),
        fetchOrders(),
        fetchAuditLogs(),
        fetchStockMovements(),
        fetchSeasonalEvents(),
        fetchStaffProfiles(),
        fetchRetailPurchasePriceHistory(),
        fetchTransactions(),
        fetchDailySalesHistory(),
        fetchExpenses()
      ]);

      const safeProducts = Array.isArray(dbProducts) ? dbProducts : [];
      const safeIngredients = Array.isArray(dbIngredients) ? dbIngredients : [];
      setProducts(
        starterShowcaseAppliedRef.current
          ? buildStarterShowcaseProducts(safeProducts)
          : safeProducts
      );
      setIngredients(safeIngredients);
      const validIngIds = new Set(safeIngredients.map((i) => String(i.id)));
      if (historyRes?.data) {
        setPriceHistory(historyRes.data.filter((h) => validIngIds.has(String(h.ingredientId))));
      }
      if (Array.isArray(retailHistoryRes?.data)) setRetailPriceHistory(retailHistoryRes.data);
      if (savedSettings) setMerchantSettings(savedSettings);
      if (Array.isArray(dbOrders)) {
        seedKnownOrders(dbOrders);
        setOrders(dbOrders);
      }
      if (Array.isArray(dbAudit)) setAuditLogs(dbAudit);
      if (Array.isArray(dbMovements)) {
        setStockMovements(dbMovements);
        setStockLogs(
          dbMovements
            .slice(0, 60)
            .map(mapMovementToStockLog)
            .filter(Boolean)
        );
      }
      if (Array.isArray(dbEvents) && dbEvents.length > 0) setSeasonalEvents(dbEvents);
      if (staffRes?.success && Array.isArray(staffRes.data)) setStaffProfiles(staffRes.data);
      if (Array.isArray(dbTransactions)) setTransactions(dbTransactions);
      if (Array.isArray(dbExpenses)) setExpenses(dbExpenses);
      if (Array.isArray(dbDailySales)) setDailySalesRows(dbDailySales);
    }
    loadBackendData();

    const isRegistrationActive = () => {
      if (currentViewRef.current === 'register') return true;
      try {
        return window.sessionStorage.getItem('stocko_registration_active') === '1';
      } catch {
        return false;
      }
    };

    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session && !isRegistrationActive()) {
        if (
          currentViewRef.current === 'app' &&
          activeAuthUserIdRef.current &&
          activeAuthUserIdRef.current === session.user?.id
        ) {
          return;
        }
        activeAuthUserIdRef.current = session.user?.id || null;
        checkUserRole(session.user);
        setCurrentView('app');
      }
    });

    const { data: authListener } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_IN' && session) {
        if (isRegistrationActive()) {
          return;
        }
        // Jangan reset tab aktif jika user sudah berada di dalam aplikasi dengan sesi yang sama (misal saat pindah tab browser)
        if (
          currentViewRef.current === 'app' &&
          activeAuthUserIdRef.current &&
          activeAuthUserIdRef.current === session.user?.id
        ) {
          return;
        }
        activeAuthUserIdRef.current = session.user?.id || null;
        checkUserRole(session.user);
        setCurrentView('app');
      } else if (event === 'SIGNED_OUT') {
        activeAuthUserIdRef.current = null;
        if (currentViewRef.current !== 'login' && !isRegistrationActive()) {
          setCurrentView('landing');
        }
      }
    });

    return () => {
      if (authListener && authListener.subscription) {
        authListener.subscription.unsubscribe();
      }
    };
  }, []);

  // Sinkronisasi Real-Time Denah Meja, Antrean (Waitlist), & Pesanan (Orders) lintas Kasir, Waiter & Admin
  useEffect(() => {
    if (currentView !== 'app' || isSimulationMode || !activeCompanyId) return undefined;

    const unsubscribeRealtime = subscribeWorkspaceTableState(activeCompanyId, (evt) => {
      if (evt?.source === 'tables' && Array.isArray(evt.tables)) {
        const nowMs = new Date().getTime();
        const remoteUpdatedMs = evt.updatedAt ? new Date(evt.updatedAt).getTime() : nowMs;
        const recentlyWroteLocally = nowMs - tableLocalWriteTsRef.current < 1200;
        if (!recentlyWroteLocally || remoteUpdatedMs >= tableLocalWriteTsRef.current) {
          const syncedRooms = mergeTableRoomsWithTables(
            Array.isArray(evt.rooms) && evt.rooms.length > 0 ? evt.rooms : tableRoomsRef.current,
            evt.tables
          );
          tablesRef.current = evt.tables;
          waitlistRef.current = Array.isArray(evt.waitlist) ? evt.waitlist : [];
          tableRoomsRef.current = syncedRooms;
          setTables(evt.tables);
          setWaitlist(waitlistRef.current);
          setTableRooms(syncedRooms);
          setTableSyncMeta((prev) => ({
            ...prev,
            lastSyncedAt: evt.updatedAt || new Date().toISOString()
          }));
        }
        if (!recentlyWroteLocally) {
          fetchOrders({ refreshManifest: true })
            .then((freshOrders) => {
              if (Array.isArray(freshOrders)) {
                detectIncomingSelfOrders(freshOrders);
                setOrders(freshOrders);
              }
            })
            .catch(() => {});
        }
        return;
      }
      syncTablesAndOrders({ silent: true });
    });

    const isLiveFloorTab =
      activeTab === 'tables' ||
      activeTab === 'pos' ||
      activeTab === 'self-order' ||
      userRole === 'waiter';

    const pollIntervalMs = isLiveFloorTab ? 5000 : 15000;
    const pollTimer = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      syncTablesAndOrders({ silent: true });
    }, pollIntervalMs);

    const handleStorageSync = (e) => {
      if (!e?.key) return;
      if (
        e.key === 'stocko_orders_v1' ||
        (e.key.includes('stocko_orders_v1:') && e.key.endsWith(`:${activeCompanyId}`))
      ) {
        if (e.newValue) {
          try {
            const parsedOrders = JSON.parse(e.newValue);
            if (Array.isArray(parsedOrders)) {
              detectIncomingSelfOrders(parsedOrders);
              setOrders(parsedOrders);
              setTableSyncMeta((prev) => ({ ...prev, lastSyncedAt: new Date().toISOString() }));
            }
          } catch {
            // Abaikan JSON rusak
          }
        }
      } else if (e.key.includes('stocko_tables_layout_v1:') && e.key.endsWith(`:${activeCompanyId}`)) {
        const freshTables = loadWorkspaceTables(activeCompanyId);
        tablesRef.current = freshTables;
        setTables(freshTables);
        setTableSyncMeta((prev) => ({ ...prev, lastSyncedAt: new Date().toISOString() }));
      } else if (
        e.key.includes('stocko_table_waitlist_v1:') &&
        e.key.endsWith(`:${activeCompanyId}`)
      ) {
        const freshWaitlist = loadWorkspaceWaitlist(activeCompanyId);
        waitlistRef.current = freshWaitlist;
        setWaitlist(freshWaitlist);
        setTableSyncMeta((prev) => ({ ...prev, lastSyncedAt: new Date().toISOString() }));
      } else if (
        e.key.includes('stocko_table_rooms_v1:') &&
        e.key.endsWith(`:${activeCompanyId}`)
      ) {
        const freshRooms = loadWorkspaceTableRooms(activeCompanyId, tablesRef.current);
        tableRoomsRef.current = freshRooms;
        setTableRooms(freshRooms);
        setTableSyncMeta((prev) => ({ ...prev, lastSyncedAt: new Date().toISOString() }));
      }
    };

    const handleVisibilityRefresh = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        syncTablesAndOrders({ silent: true });
      }
    };

    window.addEventListener('storage', handleStorageSync);
    document.addEventListener('visibilitychange', handleVisibilityRefresh);

    return () => {
      unsubscribeRealtime?.();
      clearInterval(pollTimer);
      window.removeEventListener('storage', handleStorageSync);
      document.removeEventListener('visibilitychange', handleVisibilityRefresh);
    };
  }, [
    currentView,
    isSimulationMode,
    activeCompanyId,
    activeTab,
    userRole,
    syncTablesAndOrders,
    detectIncomingSelfOrders
  ]);

  // Sinkronisasi Pergerakan Stok Real-Time Antar Perangkat (Kasir <-> Stocker <-> Admin)
  useEffect(() => {
    if (currentView !== 'app' || isSimulationMode || !activeCompanyId) {
      stockRealtimeRef.current = null;
      return undefined;
    }

    const scheduleDbRefresh = (delayMs = 950) => {
      if (stockDbSyncTimerRef.current) {
        window.clearTimeout(stockDbSyncTimerRef.current);
      }
      stockDbSyncTimerRef.current = window.setTimeout(() => {
        stockDbSyncTimerRef.current = null;
        syncLiveStockFromDb({ silent: true });
      }, delayMs);
    };

    const channel = createRealtimeStockChannel(activeCompanyId, {
      onStockEvent: (evt) => {
        if (
          (Array.isArray(evt.updatedIngredients) && evt.updatedIngredients.length > 0) ||
          (Array.isArray(evt.deletedIngredientIds) && evt.deletedIngredientIds.length > 0)
        ) {
          const patchById = new Map(
            (evt.updatedIngredients || []).map((item) => [String(item.id), item])
          );
          const deleteSet = new Set((evt.deletedIngredientIds || []).map((id) => String(id)));

          setIngredients((prev) => {
            const seen = new Set();
            const updated = prev
              .filter((ing) => !deleteSet.has(String(ing.id)))
              .map((ing) => {
                const key = String(ing.id);
                seen.add(key);
                const patch = patchById.get(key);
                if (!patch) return ing;
                return {
                  ...ing,
                  ...patch,
                  batches:
                    Array.isArray(patch.batches) && patch.batches.length > 0
                      ? patch.batches
                      : ing.batches
                };
              });

            const newlyAdded = (evt.updatedIngredients || []).filter(
              (item) => !seen.has(String(item.id)) && !deleteSet.has(String(item.id))
            );
            return newlyAdded.length > 0 ? [...newlyAdded, ...updated] : updated;
          });
        }

        if (Array.isArray(evt.updatedProducts) && evt.updatedProducts.length > 0) {
          const prodMap = new Map(
            evt.updatedProducts.map((p) => [String(p.id), Number(p.stock ?? 0)])
          );
          setProducts((prev) =>
            prev.map((prod) =>
              prodMap.has(String(prod.id))
                ? { ...prod, stock: prodMap.get(String(prod.id)) }
                : prod
            )
          );
        }

        if (Array.isArray(evt.newLogs) && evt.newLogs.length > 0) {
          setStockLogs((prev) => {
            const existingIds = new Set(prev.map((l) => String(l.id)));
            const fresh = evt.newLogs.filter((l) => l && !existingIds.has(String(l.id)));
            if (fresh.length === 0) return prev;
            return [...fresh, ...prev].slice(0, 80);
          });
        }

        if (Array.isArray(evt.newMovements) && evt.newMovements.length > 0) {
          setStockMovements((prev) => {
            const existingIds = new Set(prev.map((m) => String(m.id)));
            const fresh = evt.newMovements.filter((m) => m && !existingIds.has(String(m.id)));
            if (fresh.length === 0) return prev;
            return [...fresh, ...prev];
          });
        }

        if (Array.isArray(evt.newAudits) && evt.newAudits.length > 0) {
          setAuditLogs((prev) => {
            const existingIds = new Set(prev.map((a) => String(a.id)));
            const fresh = evt.newAudits.filter((a) => a && !existingIds.has(String(a.id)));
            if (fresh.length === 0) return prev;
            return [...fresh, ...prev];
          });
        }

        const deltasCount = evt.changedDeltas ? Object.keys(evt.changedDeltas).length : 0;
        if (deltasCount > 0) {
          triggerStockPulse(evt.changedDeltas, evt.sourceLabel || 'Pembaruan Stok');
        }

        // Konfirmasi halus dengan database setelah ~1.2 detik agar selalu 100% sinkron
        scheduleDbRefresh(1200);
      },
      onDbChange: () => {
        scheduleDbRefresh(600);
      }
    });

    stockRealtimeRef.current = channel;

    const isStockWatchTab = ['inventory', 'alerts', 'audit-trail', 'pos', 'menu-management'].includes(
      activeTab
    );
    const pollIntervalMs = isStockWatchTab ? 10000 : 25000;
    const pollTimer = window.setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      syncLiveStockFromDb({ silent: true });
    }, pollIntervalMs);

    const handleVisible = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        syncLiveStockFromDb({ silent: true });
      }
    };
    document.addEventListener('visibilitychange', handleVisible);

    return () => {
      document.removeEventListener('visibilitychange', handleVisible);
      window.clearInterval(pollTimer);
      if (stockDbSyncTimerRef.current) {
        window.clearTimeout(stockDbSyncTimerRef.current);
        stockDbSyncTimerRef.current = null;
      }
      channel.destroy();
      if (stockRealtimeRef.current === channel) {
        stockRealtimeRef.current = null;
      }
    };
  }, [
    currentView,
    isSimulationMode,
    activeCompanyId,
    activeTab,
    syncLiveStockFromDb,
    triggerStockPulse
  ]);

  const checkExpiryAlert = (dateString) => {
    const status = checkExpiryStatus(dateString);
    return status === 'expired' || status === 'hampir';
  };

  const holidayReminderSummary = useMemo(
    () => getUpcomingHolidayReminders(seasonalEvents),
    [seasonalEvents]
  );
  const activeHolidayReminders = holidayReminderSummary.activeReminders;

  const selectedReminderMeta = useMemo(() => {
    if (!selectedReminderEvent) return null;
    return (
      holidayReminderSummary.allEventsWithStatus.find(
        (e) => String(e.id) === String(selectedReminderEvent.id)
      ) || getUpcomingHolidayReminders([selectedReminderEvent]).allEventsWithStatus[0]
    );
  }, [selectedReminderEvent, holidayReminderSummary]);

  const holidayReferenceData = useMemo(() => {
    if (!selectedReminderMeta) return null;
    return getHistoricalPurchaseReferenceForEvent(selectedReminderMeta, {
      stockMovements,
      stockLogs,
      priceHistory,
      ingredients
    });
  }, [selectedReminderMeta, stockMovements, stockLogs, priceHistory, ingredients]);

  useEffect(() => {
    if (
      currentView === 'app' &&
      !holidayToastShownRef.current &&
      activeHolidayReminders.length > 0 &&
      userRole === 'superadmin' &&
      subscriptionPlan !== 'starter'
    ) {
      holidayToastShownRef.current = true;
      const topEvt = activeHolidayReminders[0];
      showToast({
        title: `Pengingat ${topEvt.countdownBadge} Hari Besar`,
        message: `${topEvt.name} (${topEvt.startDate}) — Siapkan stok dan perbarui harga bahan sebelum pemasok libur.`,
        variant: 'warning',
        duration: 6000
      });
    }
  }, [currentView, activeHolidayReminders, userRole, subscriptionPlan, showToast]);

  const businessType = merchantSettings?.businessType || 'fnb';

  const favoriteMenuQuotas = useMemo(() => {
    const built = buildDailySalesHistory({
      transactions,
      products,
      ingredients,
      seasonalEvents,
      persistedDailyRows: dailySalesRows,
      businessType
    });
    return (built.menuQuotaSummary || []).slice(0, 4);
  }, [transactions, products, ingredients, seasonalEvents, dailySalesRows, businessType]);
  const isEnterpriseStockerScoped = subscriptionPlan === 'enterprise' && userRole === 'stocker';
  const selectedTopEnterpriseLoc =
    subscriptionPlan === 'enterprise' &&
    activeOutlet &&
    activeOutlet !== 'Semua Cabang (Terpusat)'
      ? enterpriseLocations.find(
          (l) => String(l.name || '').trim().toLowerCase() === String(activeOutlet).trim().toLowerCase()
        ) || null
      : null;

  const activeScopedLocationId = isEnterpriseStockerScoped
    ? activeLocationId
    : selectedTopEnterpriseLoc?.id || '';

  const mapLocationStocksToIngredients = (locId) =>
    locationStocks
      .filter(
        (s) => s.locationId === locId && (!s.itemType || s.itemType === 'ingredient')
      )
      .map((s) => ({
        id: s.itemId,
        name: s.itemName,
        stock: Number(s.stockQty) || 0,
        unit: s.unit || 'pcs',
        minLimit: Number(s.minLimit ?? 5),
        unitPrice: Number(s.unitCost) || 0,
        currentMarketPrice: Number(s.unitCost) || 0,
        initialPurchasePrice: Number(s.unitCost) || 0,
        expiryDate: s.expiryDate || '',
        entryDate: s.updatedAt ? String(s.updatedAt).slice(0, 10) : '',
        batches: Array.isArray(s.batches) ? s.batches : []
      }));

  const isLocationScopedAlerts = Boolean(activeScopedLocationId);
  const scopedAlertIngredients = isLocationScopedAlerts
    ? mapLocationStocksToIngredients(activeScopedLocationId)
    : ingredients;
  const scopedAlertProducts = isLocationScopedAlerts
    ? locationStocks
        .filter((s) => s.locationId === activeScopedLocationId && s.itemType === 'product')
        .map((s) => ({
          id: s.itemId,
          name: s.itemName,
          stock: Number(s.stockQty) || 0,
          unit: s.unit || 'pcs',
          minLimit: Number(s.minLimit ?? 5),
          expiryDate: s.expiryDate || '',
          productMode: 'retail'
        }))
    : products;

  const lowStockIngredients = scopedAlertIngredients.filter(
    (ing) => Number(ing.stock) <= Number(ing.minLimit ?? 5)
  );
  const expiringIngredients = scopedAlertIngredients.filter((ing) => checkExpiryAlert(ing.expiryDate));
  const lowStockCount = lowStockIngredients.length;
  const retailLowStockProducts = scopedAlertProducts.filter(
    (p) => (p.productMode === 'retail' || businessType === 'retail') && Number(p.stock ?? 0) <= Number(p.minLimit ?? 5)
  );
  const starterLowStockProducts = products.filter(
    (p) => Number(p.stock ?? 0) <= Number(p.minLimit ?? 3)
  );
  const retailLowStockCount = retailLowStockProducts.length;
  const retailExpiringProducts = scopedAlertProducts.filter(
    (p) => (p.productMode === 'retail' || businessType === 'retail') && checkExpiryAlert(p.expiryDate)
  );
  const retailAlertIds = new Set([
    ...retailLowStockProducts.map((p) => String(p.id)),
    ...retailExpiringProducts.map((p) => String(p.id))
  ]);
  const ingredientAlertCount = scopedAlertIngredients.filter(
    (ing) => Number(ing.stock) <= Number(ing.minLimit ?? 5) || checkExpiryAlert(ing.expiryDate)
  ).length;
  const alertCount =
    businessType === 'retail'
      ? isEnterpriseStockerScoped
        ? retailAlertIds.size
        : retailAlertIds.size + ingredientAlertCount
      : ingredientAlertCount;

  const ensureStarterDemoQuotas = () => {
    if (starterShowcaseAppliedRef.current) return;
    setProducts((prev) => {
      if (!Array.isArray(prev) || prev.length === 0) return prev;
      starterShowcaseAppliedRef.current = true;
      return buildStarterShowcaseProducts(prev);
    });
  };

  const handleChangeSubscriptionPlan = (nextPlan) => {
    setSubscriptionPlan(nextPlan);
    if (isSimulationMode) {
      setSubscriptionRecord((prev) =>
        prev
          ? { ...prev, planId: nextPlan, preferredPlanId: nextPlan }
          : buildSimulationSubscriptionPreset('trial_14', nextPlan)
      );
    }
    if (nextPlan === 'enterprise' && isSimulationMode && enterpriseLocations.length === 0) {
      const simWh = createSimulationEnterpriseWarehouseData(businessType);
      setEnterpriseLocations(simWh.locations);
      setActiveOutlet(
        simWh.locations.find((l) => l.type === 'outlet')?.name ||
          simWh.locations[0]?.name ||
          'Semua Cabang (Terpusat)'
      );
      setLocationStocks(
        seedEnterpriseLocationStocks({
          companyId: 'SIM-ENT',
          locations: simWh.locations,
          ingredients,
          products,
          businessType
        })
      );
      setStockTransfers(simWh.stockTransfers);
    }
    if (nextPlan === 'starter') {
      if (userRole === 'stocker') {
        setUserRole('superadmin');
        setCurrentOperator((prev) => ({
          ...prev,
          id: 'OP-SIM-OWNER',
          name: 'Admin',
          role: 'superadmin'
        }));
        setActiveTab('pos');
      }
      if (isSimulationMode) {
        ensureStarterDemoQuotas();
      }
    }
  };

  useEffect(() => {
    if (
      currentView === 'app' &&
      !stockerToastShownRef.current &&
      userRole === 'stocker' &&
      subscriptionPlan !== 'starter' &&
      (lowStockCount > 0 || expiringIngredients.length > 0)
    ) {
      stockerToastShownRef.current = true;
      showToast({
        title: 'Peringatan Bahan Gudang',
        message: `${lowStockCount} bahan stoknya menipis dan ${expiringIngredients.length} bahan mendekati / lewat kedaluwarsa.`,
        variant: 'warning',
        duration: 5500
      });
    }
  }, [currentView, userRole, subscriptionPlan, lowStockCount, expiringIngredients.length, showToast]);

  const handleRequestSimulation = (planId = null) => {
    setPendingSimulationPlan(planId);
    setSimulationSetupOpen(true);
  };

  useEffect(() => {
    if (
      currentView === 'app' &&
      subscriptionPlan === 'starter' &&
      isSimulationMode &&
      products.length > 0 &&
      !starterShowcaseAppliedRef.current
    ) {
      ensureStarterDemoQuotas();
    }
  }, [currentView, subscriptionPlan, isSimulationMode, products.length]);

  const handleSelectSimulationSubscriptionPreset = (presetId) => {
    const nextSub = buildSimulationSubscriptionPreset(presetId, subscriptionPlan);
    setSubscriptionRecord(nextSub);
    if (presetId === 'expired') {
      showToast({
        title: 'Simulasi Paket Habis Aktif',
        message: 'Akses operasional kini dikunci hingga pembayaran diperbarui.',
        variant: 'warning'
      });
    } else if (presetId === 'trial_expiring') {
      showToast({
        title: 'Simulasi Masa Uji Coba Hampir Habis',
        message: 'Sisa 2 hari — banner pengingat merah aktif di atas dashboard.',
        variant: 'warning'
      });
    } else if (presetId === 'trial_14') {
      showToast({
        title: 'Simulasi Uji Coba 14 Hari',
        message: 'Status dikembalikan ke Uji Coba Gratis 14 hari.',
        variant: 'info'
      });
    } else {
      showToast({
        title: `Simulasi Langganan ${presetId === 'active_yearly' ? 'Tahunan' : 'Bulanan'}`,
        message: `Paket aktif untuk ${presetId === 'active_yearly' ? '365 hari' : '30 hari'}.`,
        variant: 'success'
      });
    }
  };

  const handleCreateSubscriptionInvoice = async ({ planId, billingCycle, paymentMethod }) => {
    const res = await createSubscriptionInvoiceRecord({
      companyId: activeCompanyId || 'SIM-COMPANY',
      planId,
      billingCycle,
      paymentMethod,
      isSimulationMode
    });
    if (res?.success && res?.invoice) {
      setSubscriptionInvoices((prev) => [
        res.invoice,
        ...prev.filter((inv) => inv.id !== res.invoice.id)
      ]);
    }
    return res;
  };

  const handleRefreshLiveSubscription = async () => {
    if (isSimulationMode || !activeCompanyId) return;
    const subRes = await fetchOrInitCompanySubscription({
      companyId: activeCompanyId,
      preferredPlan: subscriptionPlan || 'pro',
      billingCycle: subscriptionRecord?.billingCycle || 'monthly',
      paymentMethod: subscriptionRecord?.paymentMethod || 'qris',
      isSimulationMode: false
    });
    if (subRes?.subscription) {
      setSubscriptionRecord(subRes.subscription);
      setSubscriptionInvoices(Array.isArray(subRes.invoices) ? subRes.invoices : []);
      const refreshedState = evaluateSubscriptionState(subRes.subscription);
      if (!refreshedState.isLocked) {
        handleChangeSubscriptionPlan(refreshedState.effectivePlanId);
        showToast({
          title: 'Paket Sudah Aktif!',
          message: `Verifikasi pembayaran berhasil. Akses ${refreshedState.effectivePlanId.toUpperCase()} kini terbuka penuh.`,
          variant: 'success'
        });
      } else {
        showToast({
          title: 'Masih Menunggu Verifikasi',
          message: 'Tim Billing STOCKO belum menyelesaikan verifikasi. Silakan kirim bukti via WhatsApp.',
          variant: 'info'
        });
      }
    }
  };

  const handleSyncOfflineQueue = useCallback(async ({ notifyIfEmpty = false } = {}) => {
    const queueCompanyKey = isSimulationMode ? 'SIM-OFFLINE' : activeCompanyId || 'default';
    const summaryBefore = getOfflineQueueSummary(queueCompanyKey);
    if (isEffectiveOffline() || isSyncingOfflineRef.current) return;
    if (summaryBefore.totalCount === 0) {
      offlineRetryAttemptsRef.current = 0;
      if (notifyIfEmpty) {
        showToast({
          title: 'Kembali Online',
          message: 'Koneksi cloud kembali aktif. Tidak ada antrean transaksi tertunda.',
          variant: 'success'
        });
      }
      return;
    }

    isSyncingOfflineRef.current = true;
    setIsSyncingOffline(true);
    try {
      if (isSimulationMode) {
        const label = formatOfflineQueueLabel(summaryBefore);
        clearOfflineQueue('SIM-OFFLINE');
        setTransactions((prev) =>
          (prev || []).map((tx) => (tx?._offlinePending ? { ...tx, _offlinePending: false } : tx))
        );
        setOfflinePendingCount(0);
        setOfflineQueueSummary({ totalCount: 0, txCount: 0, expenseCount: 0, stockCount: 0 });
        showToast({
          title: 'Sinkronisasi Cloud Selesai!',
          message: `${label} berhasil diunggah ke cloud (Simulasi).`,
          variant: 'success'
        });
        return;
      }

      const res = await syncPendingOfflineOperations(activeCompanyId);
      const nextSummary = getOfflineQueueSummary(queueCompanyKey);
      setOfflinePendingCount(nextSummary.totalCount);
      setOfflineQueueSummary(nextSummary);

      if (res.syncedCount > 0) {
        const shouldRefreshStock = (res.syncedStockCount || 0) > 0;
        const [freshTx, freshIngs, freshProds, freshLocStocks] = await Promise.all([
          fetchTransactions(),
          shouldRefreshStock ? fetchIngredients() : Promise.resolve(null),
          shouldRefreshStock ? fetchProducts() : Promise.resolve(null),
          shouldRefreshStock && subscriptionPlan === 'enterprise' && activeCompanyId
            ? fetchLocationStocks(activeCompanyId)
            : Promise.resolve(null)
        ]);
        if (Array.isArray(freshTx)) {
          setTransactions(freshTx);
        }
        if (Array.isArray(freshIngs)) {
          setIngredients(freshIngs);
        }
        if (Array.isArray(freshProds)) {
          setProducts(freshProds);
        }
        if (Array.isArray(freshLocStocks)) {
          setLocationStocks(freshLocStocks);
        }
      }

      // HANYA tampilkan toast sukses jika 100% antrean benar-benar terkonfirmasi masuk Supabase!
      if (res.failedCount === 0 && nextSummary.totalCount === 0 && res.syncedCount > 0) {
        offlineRetryAttemptsRef.current = 0;
        const syncedLabel = formatOfflineQueueLabel({
          totalCount: res.syncedCount,
          txCount: res.syncedTxCount || 0,
          expenseCount: res.syncedExpenseCount || 0,
          stockCount: res.syncedStockCount || 0
        });
        showToast({
          title: 'Sinkronisasi Cloud Selesai!',
          message: `${syncedLabel} berhasil tersimpan di Supabase.`,
          variant: 'success'
        });
      } else if (res.failedCount > 0 || nextSummary.totalCount > 0) {
        const remainingLabel = formatOfflineQueueLabel(nextSummary);
        showToast({
          title: res.syncedCount > 0 ? 'Sinkronisasi Belum Lengkap' : 'Sinkronisasi Tertunda',
          message:
            res.syncedCount > 0
              ? `${res.syncedCount} item masuk, namun ${remainingLabel} belum terkirim dan masih aman di antrean perangkat.`
              : `Belum bisa terhubung ke Supabase. ${remainingLabel} tetap aman di antrean perangkat.`,
          variant: 'warning',
          duration: 5000
        });

        if (offlineRetryAttemptsRef.current < 3 && !isEffectiveOffline()) {
          offlineRetryAttemptsRef.current += 1;
          if (offlineRetryTimerRef.current) {
            window.clearTimeout(offlineRetryTimerRef.current);
          }
          offlineRetryTimerRef.current = window.setTimeout(() => {
            if (!isEffectiveOffline()) {
              handleSyncOfflineQueue();
            }
          }, 4000);
        }
      }
    } finally {
      isSyncingOfflineRef.current = false;
      setIsSyncingOffline(false);
    }
  }, [isSimulationMode, activeCompanyId, subscriptionPlan, showToast]);

  const handleToggleSimulatedOffline = useCallback(
    (nextOffline) => {
      const pendingBefore = getOfflineQueueCount('SIM-OFFLINE');
      setSimulatedOfflineMode(nextOffline);
      setIsSimulatedOffline(nextOffline);
      setIsOffline(isEffectiveOffline());
      if (nextOffline) {
        showToast({
          title: 'Simulasi Mode Offline Aktif',
          message: 'Kasir POS tetap bisa transaksi & potong stok. Data akan masuk antrean sinkronisasi lokal.',
          variant: 'warning'
        });
      } else if (pendingBefore === 0) {
        showToast({
          title: 'Kembali Online',
          message: 'Koneksi cloud kembali aktif. Tidak ada antrean transaksi tertunda.',
          variant: 'success'
        });
      } else {
        handleSyncOfflineQueue();
      }
    },
    [handleSyncOfflineQueue, showToast]
  );

  useEffect(() => {
    const queueCompanyKey = isSimulationMode ? 'SIM-OFFLINE' : activeCompanyId || 'default';
    let onlineDelayTimer = null;

    const refreshOfflineMetrics = () => {
      const offlineNow = isEffectiveOffline();
      setIsOffline(offlineNow);
      setIsSimulatedOffline(getSimulatedOfflineMode());
      const summary = getOfflineQueueSummary(queueCompanyKey);
      setOfflinePendingCount(summary.totalCount);
      setOfflineQueueSummary(summary);
      if (!offlineNow && summary.totalCount > 0 && currentView === 'app') {
        if (onlineDelayTimer) window.clearTimeout(onlineDelayTimer);
        // Tunggu singkat 900ms setelah event online agar koneksi Wi-Fi/TLS ke Supabase benar-benar siap
        onlineDelayTimer = window.setTimeout(() => {
          if (!isEffectiveOffline()) {
            handleSyncOfflineQueue();
          }
        }, isSimulationMode ? 120 : 900);
      }
    };
    refreshOfflineMetrics();
    const unsub = subscribeOfflineState(refreshOfflineMetrics);
    return () => {
      unsub();
      if (onlineDelayTimer) window.clearTimeout(onlineDelayTimer);
      if (offlineRetryTimerRef.current) window.clearTimeout(offlineRetryTimerRef.current);
    };
  }, [isSimulationMode, activeCompanyId, currentView, handleSyncOfflineQueue]);

  useEffect(() => {
    if (currentView !== 'app' || isSimulationMode || !activeCompanyId) return undefined;
    let active = true;
    const syncSubscriptionSilently = async () => {
      const subRes = await fetchOrInitCompanySubscription({
        companyId: activeCompanyId,
        preferredPlan: subscriptionPlan || 'pro',
        billingCycle: subscriptionRecord?.billingCycle || 'monthly',
        paymentMethod: subscriptionRecord?.paymentMethod || 'qris',
        isSimulationMode: false
      });
      if (!active || !subRes?.subscription) return;
      setSubscriptionRecord(subRes.subscription);
      setSubscriptionInvoices(Array.isArray(subRes.invoices) ? subRes.invoices : []);
      const evaluated = evaluateSubscriptionState(subRes.subscription);
      if (!evaluated.isLocked && evaluated.effectivePlanId) {
        setSubscriptionPlan(evaluated.effectivePlanId);
      }
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        syncSubscriptionSilently();
      }
    };
    const intervalId = window.setInterval(syncSubscriptionSilently, 5 * 60 * 1000);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      active = false;
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [
    currentView,
    isSimulationMode,
    activeCompanyId,
    subscriptionPlan,
    subscriptionRecord?.billingCycle,
    subscriptionRecord?.paymentMethod
  ]);

  const handleConfirmSubscriptionPayment = async ({ invoice, paymentReference }) => {
    const res = await confirmSubscriptionInvoicePayment({
      companyId: activeCompanyId || 'SIM-COMPANY',
      invoice,
      currentSubscription: subscriptionRecord,
      paymentReference,
      isSimulationMode
    });
    if (res?.success && res?.awaitingVerification) {
      if (res.subscription) setSubscriptionRecord(res.subscription);
      if (Array.isArray(res.invoices)) {
        setSubscriptionInvoices(res.invoices);
      }
      showToast({
        title: 'Konfirmasi Pembayaran Terkirim',
        message: `Invoice ${invoice.id} berstatus Menunggu Verifikasi Admin STOCKO. Silakan kirim bukti via WhatsApp.`,
        variant: 'info'
      });
      return res;
    }
    if (res?.success && res?.subscription) {
      setSubscriptionRecord(res.subscription);
      if (Array.isArray(res.invoices)) {
        if (isSimulationMode && res.paidInvoice) {
          setSubscriptionInvoices((prev) => [
            res.paidInvoice,
            ...prev.filter((inv) => inv.id !== res.paidInvoice.id)
          ]);
        } else {
          setSubscriptionInvoices(res.invoices);
        }
      }
      const nextPlan = res.subscription.planId || invoice.planId;
      handleChangeSubscriptionPlan(nextPlan);
      setIsBillingModalOpen(false);
      showToast({
        title: 'Pembayaran Berhasil Dikonfirmasi!',
        message: `Paket ${nextPlan.toUpperCase()} (${
          invoice.billingCycle === 'yearly' ? 'Tahunan 365 hari' : 'Bulanan 30 hari'
        }) kini aktif penuh.`,
        variant: 'success'
      });
    }
    return res;
  };

  const handleConfirmSimulation = async ({
    businessType: nextBusinessType,
    fnbServiceMode: nextFnbServiceMode = 'dine_in_take_away',
    paymentFlow: nextPaymentFlow
  }) => {
    const resolvedSimPlan = pendingSimulationPlan || subscriptionPlan || 'pro';
    if (pendingSimulationPlan) {
      setSubscriptionPlan(pendingSimulationPlan);
    }
    setSubscriptionRecord(buildSimulationSubscriptionPreset('trial_14', resolvedSimPlan));
    setSubscriptionInvoices([]);
    setIsBillingModalOpen(false);
    setActiveCompanyId(null);
    starterShowcaseAppliedRef.current = true;
    let simProducts = [];
    let simIngredients = [];
    if (nextBusinessType === 'retail') {
      simProducts = createSimulationRetailProducts();
      setProducts(simProducts);
      setIngredients([]);
    } else {
      simProducts = createSimulationFnbProducts();
      simIngredients = createSimulationFnbIngredients();
      setProducts(simProducts);
      setIngredients(simIngredients);
    }
    const simWh = createSimulationEnterpriseWarehouseData(nextBusinessType);
    setEnterpriseLocations(simWh.locations);
    setLocationStocks(
      seedEnterpriseLocationStocks({
        companyId: 'SIM-ENT',
        locations: simWh.locations,
        ingredients: simIngredients,
        products: simProducts,
        businessType: nextBusinessType
      })
    );
    setStockTransfers(simWh.stockTransfers);
    const resolvedFnbMode =
      nextBusinessType === 'fnb' ? nextFnbServiceMode || 'dine_in_take_away' : 'dine_in_take_away';
    const resolvedPaymentFlow =
      nextBusinessType === 'retail' ? 'pay_first' : nextPaymentFlow || 'pay_first';
    const simAnalytics = createSimulationAnalyticsData(nextBusinessType);
    setTransactions(simAnalytics.transactions);
    setExpenses(simAnalytics.expenses || []);
    setStockMovements(simAnalytics.stockMovements);
    setPriceHistory(simAnalytics.priceHistory);
    setRetailPriceHistory(simAnalytics.retailPriceHistory);
    setAuditLogs(simAnalytics.auditLogs);
    setStockLogs(simAnalytics.stockLogs);
    setDailySalesRows([]);
    setOrders([]);
    seedKnownOrders([]);
    setUnreadSelfOrders([]);
    if (nextBusinessType === 'fnb' && resolvedFnbMode !== 'take_away_only') {
      const simTableData = createSimulationTablesAndWaitlist();
      setTables(simTableData.tables);
      setWaitlist(simTableData.waitlist);
    } else {
      setTables(createDefaultTables());
      setWaitlist([]);
    }
    setPosTableDraft('');
    const nextSettings = {
      ...merchantSettings,
      businessType: nextBusinessType,
      fnbServiceMode: resolvedFnbMode,
      defaultOrderChannel:
        nextBusinessType === 'retail' ||
        (nextBusinessType === 'fnb' && resolvedFnbMode === 'take_away_only')
          ? 'take_away'
          : 'dine_in',
      paymentFlow: resolvedPaymentFlow
    };
    setMerchantSettings(nextSettings);

    setIsSimulationMode(true);
    setUserRole('superadmin');
    setCurrentOperator({
      id: 'OP-SIM-OWNER',
      name: 'Admin',
      role: 'superadmin',
      shiftActive: true,
      isAuthenticatedEmployee: false
    });
    setActiveTab('pos');
    setSimulationSetupOpen(false);
    setPendingSimulationPlan(null);
    holidayToastShownRef.current = false;
    stockerToastShownRef.current = false;
    setCurrentView('app');

    showToast({
      title: 'Simulasi POS Siap Dicoba',
      message:
        nextBusinessType === 'retail'
          ? 'Mode Toko Ritel & Minimarket • Pembayaran Langsung Kasir.'
          : `Mode ${
              resolvedFnbMode === 'take_away_only'
                ? 'F&B Khusus Take-Away'
                : 'F&B Resto (Dine-In & Take-Away)'
            } • ${resolvedPaymentFlow === 'pay_later' ? 'Bayar Nanti (Open Bill)' : 'Bayar di Awal'}.`,
      variant: 'success',
      duration: 5000
    });
  };

  const handleSelectEnterpriseLocation = (loc) => {
    if (!loc) return;
    setCurrentOperator((prev) => ({
      ...prev,
      locationId: loc.id,
      locationType: loc.type,
      outlet: loc.name
    }));
    if (loc.type === 'outlet') {
      setActiveOutlet(loc.name);
    }
    if (
      !canRoleAccessTab(userRole, activeTab, {
        businessType,
        fnbServiceMode: merchantSettings?.fnbServiceMode || 'dine_in_take_away',
        subscriptionPlan,
        locationType: loc.type
      })
    ) {
      setActiveTab(
        getDefaultTabForRole(userRole, { businessType, subscriptionPlan })
      );
    }
  };

  const handleRefreshEnterpriseWarehouse = async () => {
    if (isSimulationMode || subscriptionPlan !== 'enterprise') return;
    const cid = getActiveCompanyId();
    if (!cid) return;
    setIsWarehouseSyncing(true);
    try {
      const freshWs = await fetchOrInitCompanyWorkspace({ companyId: cid });
      if (freshWs?.branchPrices) {
        setBranchPrices(freshWs.branchPrices);
      }
      if (freshWs?.branchProductIds) {
        setBranchProductIds(freshWs.branchProductIds);
      }
      if (freshWs?.extraOutletSlots !== undefined) {
        setExtraOutletSlots(Number(freshWs.extraOutletSlots) || 0);
      }
      const [dbLocs, dbLocStocks, dbTransfers, dbExpenses, dbTransactions] = await Promise.all([
        fetchEnterpriseLocations(cid, { preferDbTruth: userRole === 'superadmin' }),
        fetchLocationStocks(cid),
        fetchStockTransfers(cid),
        userRole === 'superadmin' || userRole === 'finance' ? fetchExpenses() : Promise.resolve(null),
        userRole === 'superadmin' || userRole === 'finance'
          ? fetchTransactions()
          : Promise.resolve(null)
      ]);
      if (Array.isArray(dbLocs) && dbLocs.length > 0) {
        setEnterpriseLocations(dbLocs);
      }
      if (Array.isArray(dbLocStocks)) {
        const { consolidated } = consolidateLocationStocks(dbLocStocks);
        setLocationStocks(consolidated);
      }
      if (Array.isArray(dbTransfers)) {
        setStockTransfers(dbTransfers);
      }
      if (Array.isArray(dbExpenses)) {
        setExpenses(dbExpenses);
      }
      if (Array.isArray(dbTransactions)) {
        setTransactions(dbTransactions);
      }
    } finally {
      setIsWarehouseSyncing(false);
    }
  };

  useEffect(() => {
    if (currentView !== 'app' || isSimulationMode || subscriptionPlan !== 'enterprise') {
      return undefined;
    }
    const cid = getActiveCompanyId();
    if (!cid) return undefined;

    const channel = supabase
      .channel(`stocko-ent-wh-${cid}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'stock_transfers' },
        () => {
          handleRefreshEnterpriseWarehouse();
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'location_stocks' },
        () => {
          handleRefreshEnterpriseWarehouse();
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'locations' },
        () => {
          handleRefreshEnterpriseWarehouse();
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'expenses' },
        () => {
          handleRefreshEnterpriseWarehouse();
        }
      )
      .subscribe();

    const onWindowFocus = () => {
      handleRefreshEnterpriseWarehouse();
    };
    window.addEventListener('focus', onWindowFocus);

    const pollTimer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        handleRefreshEnterpriseWarehouse();
      }
    }, 12000);

    return () => {
      window.removeEventListener('focus', onWindowFocus);
      window.clearInterval(pollTimer);
      supabase.removeChannel(channel);
    };
  }, [currentView, isSimulationMode, subscriptionPlan]);

  const syncWarehouseRowToMainIngredients = async (row) => {
    if (!row || (row.itemType && row.itemType !== 'ingredient')) return;
    const normName = String(row.itemName || '').split(' | ')[0].trim().toLowerCase();
    const normUnit = String(row.unit || 'pcs').trim().toLowerCase();
    const existing = ingredients.find(
      (ing) =>
        String(ing.id) === String(row.itemId) ||
        (String(ing.name || '').split(' | ')[0].trim().toLowerCase() === normName &&
          String(ing.unit || 'pcs').trim().toLowerCase() === normUnit)
    );

    if (existing) {
      const updatedIng = {
        ...existing,
        stock: Number(row.stockQty) || 0,
        unitPrice: Number(row.unitCost) || existing.unitPrice || 0,
        currentMarketPrice: Number(row.unitCost) || existing.currentMarketPrice || 0,
        expiryDate: row.expiryDate || existing.expiryDate || '',
        batches: Array.isArray(row.batches) ? row.batches : existing.batches || []
      };
      setIngredients((prev) => prev.map((i) => (i.id === existing.id ? updatedIng : i)));
      if (!isSimulationMode && !String(existing.id).startsWith('LOCITEM-')) {
        await updateIngredientStock(existing.id, updatedIng.stock);
        await syncIngredientBatchesToDb(existing.id, updatedIng.batches);
      }
      return;
    }

    if (!isSimulationMode) {
      const baseRecord = {
        name: row.itemName,
        stock: Number(row.stockQty) || 0,
        unit: row.unit || 'pcs',
        min_limit: Number(row.minLimit) || 5,
        expiry_date: row.expiryDate || null,
        entry_date: new Date().toISOString().slice(0, 10)
      };
      const resolvedCost = Number(row.unitCost) || 0;
      let insertRes = await supabase
        .from('ingredients')
        .insert([
          {
            ...baseRecord,
            unit_price: resolvedCost,
            initial_purchase_price: resolvedCost,
            current_market_price: resolvedCost
          }
        ])
        .select();
      if (insertRes.error) {
        insertRes = await supabase
          .from('ingredients')
          .insert([{ ...baseRecord, unit_price: resolvedCost }])
          .select();
      }
      if (insertRes.error) {
        insertRes = await supabase.from('ingredients').insert([baseRecord]).select();
      }
      const inserted = Array.isArray(insertRes.data) ? insertRes.data[0] : null;
      if (inserted?.id) {
        await registerCompanyIngredientId(inserted.id);
        await syncIngredientBatchesToDb(inserted.id, row.batches || []);
        setIngredients((prev) => [
          {
            id: inserted.id,
            name: inserted.name,
            stock: Number(row.stockQty) || 0,
            unit: inserted.unit || row.unit || 'pcs',
            minLimit: inserted.min_limit ?? 5,
            unitPrice: Number(row.unitCost) || 0,
            currentMarketPrice: Number(row.unitCost) || 0,
            initialPurchasePrice: Number(row.unitCost) || 0,
            expiryDate: row.expiryDate || '',
            entryDate: baseRecord.entry_date,
            batches: Array.isArray(row.batches) ? row.batches : []
          },
          ...prev
        ]);
        return;
      }
    }

    setIngredients((prev) => [
      {
        id: row.itemId,
        name: row.itemName,
        stock: Number(row.stockQty) || 0,
        unit: row.unit || 'pcs',
        minLimit: Number(row.minLimit) || 5,
        unitPrice: Number(row.unitCost) || 0,
        currentMarketPrice: Number(row.unitCost) || 0,
        initialPurchasePrice: Number(row.unitCost) || 0,
        expiryDate: row.expiryDate || '',
        entryDate: new Date().toISOString().slice(0, 10),
        batches: Array.isArray(row.batches) ? row.batches : []
      },
      ...prev
    ]);
  };

  const recordAutoStockPurchaseExpense = async ({
    itemName,
    qty,
    unit,
    unitCost,
    outletName
  }) => {
    const totalCost = Math.round((Number(qty) || 0) * (Number(unitCost) || 0));
    if (!Number.isFinite(totalCost) || totalCost <= 0) return;
    const todayIso = new Date().toISOString().slice(0, 10);
    const payload = {
      tanggal: todayIso,
      judul_pengeluaran: `Belanja Bahan: ${itemName} (${qty} ${unit || 'pcs'})`,
      kategori: 'Bahan Baku',
      nominal: totalCost,
      catatan: `Otomatis dari input barang masuk (${outletName || 'Utama'})`,
      outlet: outletName || 'Utama'
    };
    const operatorName = currentOperator?.name || 'Admin';
    const created = isSimulationMode
      ? {
          id: `SIM-EXP-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          ...payload,
          created_by: operatorName,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString()
        }
      : await createExpense(payload, operatorName);
    if (created) {
      setExpenses((prev) => [created, ...prev]);
    }
  };

  const handleInboundOrAddLocationStock = async ({
    location,
    mode,
    existingItemId,
    newItemName,
    unit,
    itemType,
    qty,
    unitCost,
    minLimit,
    expiryDate
  }) => {
    const targetLoc =
      location ||
      enterpriseLocations.find((l) => l.id === activeLocationId) ||
      enterpriseLocations.find((l) => l.type === activeLocationType) ||
      null;
    if (!targetLoc) {
      return { ok: false, error: 'Lokasi tidak ditemukan.' };
    }

    const isWarehouseLoc = targetLoc.type === 'warehouse';
    const res = addOrRestockLocationItem({
      locationStocks: locationStocksRef.current,
      companyId: targetLoc.companyId || getActiveCompanyId() || 'SIM-ENT',
      locationId: targetLoc.id,
      mode,
      existingItemId,
      newItemName,
      unit,
      itemType,
      qty,
      unitCost,
      minLimit,
      expiryDate,
      sourceLabel: isWarehouseLoc ? 'Supplier' : 'Input Cabang'
    });
    if (!res.ok) return res;

    if (!isSimulationMode) {
      const syncRes = await syncLocationStocksToDb(res.nextStocks, targetLoc.id);
      if (!syncRes.ok) {
        return {
          ok: false,
          error:
            syncRes.error?.message ||
            'Gagal menyimpan stok ke Supabase. Periksa koneksi jaringan atau hak akses lokasi.'
        };
      }
    }

    locationStocksRef.current = res.nextStocks;
    setLocationStocks(res.nextStocks);
    const affected = res.affectedRow;
    await recordAutoStockPurchaseExpense({
      itemName: affected.itemName,
      qty,
      unit: affected.unit,
      unitCost: unitCost ?? affected.unitCost,
      outletName: targetLoc.name
    });
    if (isWarehouseLoc) {
      await syncWarehouseRowToMainIngredients(affected);
    }
    const beforeQty = Math.max(0, Number((affected.stockQty - Number(qty || 0)).toFixed(3)));
    await handleRecordAudit({
      actionType: 'Stock In',
      entityType: affected.itemType,
      entityId: affected.itemId,
      entityName: `${affected.itemName} (${targetLoc.name})`,
      beforeValue: `${beforeQty} ${affected.unit}`,
      afterValue: `${affected.stockQty} ${affected.unit}`,
      deltaLabel: `+${qty} ${affected.unit}`,
      reason: isWarehouseLoc
        ? 'Input barang masuk ke Gudang Pusat'
        : `Tambah stok lokal di ${targetLoc.name}`
    });
    showToast({
      title: isWarehouseLoc ? 'Barang Masuk Gudang Pusat' : 'Stok Lokal Cabang Tersimpan',
      message: `${affected.itemName} (+${qty} ${affected.unit}) tersimpan di ${targetLoc.name}.`,
      variant: 'success'
    });
    return { ok: true };
  };

  const handleBatchInboundLocationStocks = async ({
    location,
    items = [],
    itemType = 'ingredient',
    sourceLabel = 'AI Smart Stock-In'
  }) => {
    const targetLoc =
      location ||
      enterpriseLocations.find((l) => l.id === activeLocationId) ||
      enterpriseLocations.find((l) => l.type === activeLocationType) ||
      null;
    if (!targetLoc) {
      return { ok: false, error: 'Lokasi tidak ditemukan.' };
    }
    if (!Array.isArray(items) || items.length === 0) {
      return { ok: false, error: 'Tidak ada item yang dipilih.' };
    }

    const isWarehouseLoc = targetLoc.type === 'warehouse';
    const companyId = targetLoc.companyId || getActiveCompanyId() || 'SIM-ENT';
    let workingStocks = [...(locationStocksRef.current || locationStocks)];
    const appliedEntries = [];

    for (const row of items) {
      const cleanName = String(row.name || '').trim();
      const qtyNum = Number(row.qty);
      if (!cleanName || !Number.isFinite(qtyNum) || qtyNum <= 0) continue;

      const existingRow = workingStocks.find(
        (s) =>
          s.locationId === targetLoc.id &&
          (!s.itemType || s.itemType === itemType) &&
          ((row.matchedItemId && String(s.itemId) === String(row.matchedItemId)) ||
            String(s.itemName || '').trim().toLowerCase() === cleanName.toLowerCase())
      );

      const res = addOrRestockLocationItem({
        locationStocks: workingStocks,
        companyId,
        locationId: targetLoc.id,
        mode: existingRow ? 'existing' : 'new',
        existingItemId: existingRow ? String(existingRow.itemId) : '',
        newItemName: existingRow ? existingRow.itemName : cleanName,
        unit: existingRow ? existingRow.unit : row.unit || (itemType === 'product' ? 'pcs' : 'kg'),
        itemType,
        qty: qtyNum,
        unitCost: row.unitPrice !== '' && row.unitPrice !== undefined ? Number(row.unitPrice) : 0,
        minLimit: row.minLimit !== '' && row.minLimit !== undefined ? Number(row.minLimit) : 5,
        expiryDate: row.expiryDate || '',
        sourceLabel: isWarehouseLoc ? `AI Stock-In (${sourceLabel})` : `AI Input Cabang (${sourceLabel})`
      });

      if (res.ok) {
        workingStocks = res.nextStocks;
        appliedEntries.push({
          affected: res.affectedRow,
          qty: qtyNum,
          unitCost: row.unitPrice !== '' && row.unitPrice !== undefined ? Number(row.unitPrice) : res.affectedRow.unitCost
        });
      }
    }

    if (appliedEntries.length === 0) {
      return { ok: false, error: 'Tidak ada baris stok valid yang dapat disimpan.' };
    }

    if (!isSimulationMode) {
      const syncRes = await syncLocationStocksToDb(workingStocks, targetLoc.id);
      if (!syncRes.ok) {
        return {
          ok: false,
          error:
            syncRes.error?.message ||
            'Gagal menyimpan batch stok ke Supabase. Periksa koneksi jaringan atau hak akses lokasi.'
        };
      }
    }

    locationStocksRef.current = workingStocks;
    setLocationStocks(workingStocks);

    const latestWarehouseRowByItemId = new Map();
    for (const entry of appliedEntries) {
      const { affected, qty, unitCost } = entry;
      await recordAutoStockPurchaseExpense({
        itemName: affected.itemName,
        qty,
        unit: affected.unit,
        unitCost,
        outletName: targetLoc.name
      });
      if (isWarehouseLoc) {
        latestWarehouseRowByItemId.set(String(affected.itemId), affected);
      }
      const beforeQty = Math.max(0, Number((affected.stockQty - Number(qty || 0)).toFixed(3)));
      await handleRecordAudit({
        actionType: 'Stock In',
        entityType: affected.itemType,
        entityId: affected.itemId,
        entityName: `${affected.itemName} (${targetLoc.name})`,
        beforeValue: `${beforeQty} ${affected.unit}`,
        afterValue: `${affected.stockQty} ${affected.unit}`,
        deltaLabel: `+${qty} ${affected.unit}`,
        reason: `AI Smart Stock-In (${sourceLabel}) — ${targetLoc.name}`
      });
    }
    if (isWarehouseLoc) {
      for (const latestAffected of latestWarehouseRowByItemId.values()) {
        await syncWarehouseRowToMainIngredients(latestAffected);
      }
    }

    showToast({
      title: 'AI Smart Stock-In Tersimpan!',
      message: `${appliedEntries.length} barang berhasil masuk ke ${targetLoc.name} beserta pengeluaran & Audit Trail.`,
      variant: 'success'
    });
    return { ok: true, savedCount: appliedEntries.length };
  };

  const handleEditLocationStock = async ({
    rowId,
    itemName,
    unit,
    minLimit,
    unitCost,
    expiryDate
  }) => {
    const res = editLocationItem({
      locationStocks,
      rowId,
      itemName,
      unit,
      minLimit,
      unitCost,
      expiryDate
    });
    if (!res.ok) return res;

    if (!isSimulationMode) {
      const syncRes = await syncLocationStocksToDb(res.nextStocks, res.updatedRow.locationId);
      if (!syncRes.ok) {
        return {
          ok: false,
          error: syncRes.error?.message || 'Gagal memperbarui item di Supabase.'
        };
      }
    }

    setLocationStocks(res.nextStocks);
    await handleRecordAudit({
      actionType: 'Stock In',
      entityType: res.updatedRow.itemType,
      entityId: res.updatedRow.itemId,
      entityName: res.updatedRow.itemName,
      beforeValue: 'Detail lama',
      afterValue: `${res.updatedRow.itemName} (${res.updatedRow.unit})`,
      deltaLabel: 'Edit Detail Item',
      reason: 'Pembaruan detail item di lokasi gudang/cabang'
    });
    showToast({
      title: 'Item diperbarui',
      message: `${res.updatedRow.itemName} berhasil disimpan.`,
      variant: 'success'
    });
    return { ok: true };
  };

  const handleDeleteLocationStock = async (row) => {
    const res = deleteLocationItem({ locationStocks, rowId: row.id });
    if (!res.ok) return res;

    if (!isSimulationMode) {
      const delRes = await deleteLocationStockFromDb(row.id, res.nextStocks);
      if (!delRes.ok) {
        showToast({
          title: 'Gagal menghapus item',
          message: delRes.error?.message || 'Periksa koneksi Supabase.',
          variant: 'danger'
        });
        return { ok: false };
      }
    }

    setLocationStocks(res.nextStocks);
    await handleRecordAudit({
      actionType: 'Stock Out',
      entityType: row.itemType,
      entityId: row.itemId,
      entityName: row.itemName,
      beforeValue: `${row.stockQty} ${row.unit}`,
      afterValue: '0 (Dihapus)',
      deltaLabel: 'Hapus Item Lokasi',
      reason: 'Penghapusan item dari daftar lokasi'
    });
    showToast({
      title: 'Item dihapus',
      message: `${row.itemName} dihapus dari lokasi ini.`,
      variant: 'info'
    });
    return { ok: true };
  };

  const handleDisposeLocationExpiredBatch = async ({ row, batchId }) => {
    const res = disposeLocationExpiredBatches({
      locationStocks,
      rowId: row.id,
      batchId
    });
    if (!res.ok) {
      showToast({
        title: 'Tidak dapat membuang batch',
        message: res.error,
        variant: 'warning'
      });
      return res;
    }

    if (!isSimulationMode) {
      const syncRes = await syncLocationStocksToDb(res.nextStocks, row.locationId);
      if (!syncRes.ok) {
        showToast({
          title: 'Gagal menyimpan waste ke Supabase',
          message: syncRes.error?.message || 'Periksa koneksi database.',
          variant: 'danger'
        });
        return { ok: false };
      }
    }

    setLocationStocks(res.nextStocks);
    if (res.wasteCost > 0) {
      const wasteMov = {
        id: `MOV-EXP-${Date.now()}`,
        ingredientId: row.itemId,
        ingredientName: `${row.itemName} (Expired Waste)`,
        movementType: 'WASTE_LOSS',
        qtyChange: -res.disposedQty,
        beforeStock: row.stockQty,
        afterStock: res.affectedRow.stockQty,
        unit: row.unit,
        costImpact: res.wasteCost,
        orderId: null,
        userId: currentOperator?.id,
        userName: currentOperator?.name,
        role: currentOperator?.role,
        reason: 'Pembuangan batch kedaluwarsa (FEFO)',
        createdAt: new Date().toISOString()
      };
      setStockMovements((prev) => [wasteMov, ...prev]);
    }

    await handleRecordAudit({
      actionType: 'Stock Out',
      entityType: row.itemType,
      entityId: row.itemId,
      entityName: row.itemName,
      beforeValue: `${row.stockQty} ${row.unit}`,
      afterValue: `${res.affectedRow.stockQty} ${row.unit}`,
      deltaLabel: `-${res.disposedQty} ${row.unit} (Waste Expired)`,
      reason: 'Pembuangan batch kedaluwarsa terpisah'
    });

    showToast({
      title: 'Batch Expired Dibuang (Waste)',
      message: `${row.itemName} berkurang ${res.disposedQty} ${row.unit} tanpa mengganggu batch yang masih layak.`,
      variant: 'warning'
    });
    return { ok: true };
  };

  const handleImportGlobalItemsToLocation = async (targetLoc, itemsToImport = []) => {
    if (!targetLoc || !Array.isArray(itemsToImport) || itemsToImport.length === 0) {
      return { ok: false };
    }
    let workingStocks = locationStocks;
    let importedCount = 0;

    for (const item of itemsToImport) {
      const qty = Math.max(0, Number(item.stock ?? 0));
      const res = addOrRestockLocationItem({
        locationStocks: workingStocks,
        companyId: targetLoc.companyId || getActiveCompanyId() || 'SIM-ENT',
        locationId: targetLoc.id,
        mode: 'new',
        newItemName: item.name,
        unit: item.unit || 'pcs',
        itemType: businessType === 'retail' ? 'product' : 'ingredient',
        qty: qty > 0 ? qty : 0.001,
        unitCost: Number(item.unitPrice ?? item.purchasePrice ?? 0),
        minLimit: Number(item.minLimit ?? 5),
        expiryDate: item.expiryDate || '',
        sourceLabel: 'Input Admin'
      });
      if (res.ok) {
        // Jika stok awal 0, tetap pertahankan 0 agar tidak menambah stok fiktif
        if (qty <= 0 && res.affectedRow) {
          res.affectedRow.stockQty = 0;
          res.affectedRow.batches = [];
        }
        workingStocks = res.nextStocks;
        importedCount += 1;
      }
    }

    if (importedCount === 0) return { ok: false };

    if (!isSimulationMode) {
      const syncRes = await syncLocationStocksToDb(workingStocks, targetLoc.id);
      if (!syncRes.ok) {
        showToast({
          title: 'Gagal memindahkan ke Supabase',
          message: syncRes.error?.message || 'Periksa koneksi database.',
          variant: 'danger'
        });
        return { ok: false };
      }
    }

    setLocationStocks(workingStocks);
    showToast({
      title: 'Bahan dipindahkan ke cabang',
      message: `${importedCount} item berhasil masuk ke ${targetLoc.name} dan langsung muncul di akun Stocker cabang tersebut.`,
      variant: 'success'
    });
    return { ok: true };
  };

  const handleCreateTransfer = async ({
    fromLocation,
    toLocation,
    item,
    qty,
    directPush = false,
    notes = ''
  }) => {
    const draft = createTransferDraft({
      companyId: fromLocation?.companyId || getActiveCompanyId() || 'SIM-ENT',
      fromLocation,
      toLocation,
      items: [
        {
          itemType: item.itemType,
          itemId: item.itemId,
          itemName: item.itemName,
          unit: item.unit,
          qtyRequested: qty,
          qtySent: directPush ? qty : 0,
          unitCost: item.unitCost
        }
      ],
      requestedBy: !directPush ? currentOperator?.name || 'Stocker Outlet' : '',
      shippedBy: directPush ? currentOperator?.name || 'Stocker Warehouse' : '',
      directPush,
      notes
    });

    let finalTransfer = draft;

    if (directPush) {
      const shipRes = shipTransferFromWarehouse({
        transfer: draft,
        locationStocks,
        shipQtyMap: { [item.itemId]: qty },
        shippedBy: currentOperator?.name || 'Stocker Warehouse'
      });
      if (!shipRes.ok) return shipRes;
      finalTransfer = shipRes.updatedTransfer;
      if (!isSimulationMode) {
        const stockSync = await syncLocationStocksToDb(shipRes.nextStocks, fromLocation.id);
        if (!stockSync.ok) {
          return {
            ok: false,
            error: stockSync.error?.message || 'Gagal memperbarui stok Gudang Pusat di Supabase.'
          };
        }
      }
      setLocationStocks(shipRes.nextStocks);
    }

    if (!isSimulationMode) {
      const trfSync = await upsertStockTransfer(finalTransfer);
      if (!trfSync.ok) {
        return {
          ok: false,
          error: trfSync.error?.message || 'Gagal menyimpan pengiriman ke Supabase.'
        };
      }
    }
    setStockTransfers((prev) => [finalTransfer, ...prev]);
    showToast({
      title: directPush ? 'Stok Dikirim ke Cabang' : 'Permintaan Terkirim',
      message: `${finalTransfer.transferNumber}: ${item.itemName} (${qty} ${item.unit}) dikirim ke ${toLocation.name}.`,
      variant: 'success'
    });
    return { ok: true };
  };

  const handleReceiveTransfer = async (transfer, receivedQtyMap, reasonMap) => {
    const res = receiveTransferAtOutlet({
      transfer,
      locationStocks,
      receivedQtyMap,
      reasonMap,
      receivedBy: currentOperator?.name || 'Stocker Outlet'
    });
    if (!res.ok) return res;

    if (!isSimulationMode) {
      const stockSync = await syncLocationStocksToDb(res.nextStocks, transfer.toLocationId);
      if (!stockSync.ok) {
        return {
          ok: false,
          error: stockSync.error?.message || 'Gagal menambah stok cabang di Supabase.'
        };
      }
      const trfSync = await upsertStockTransfer(res.updatedTransfer);
      if (!trfSync.ok) {
        return {
          ok: false,
          error: trfSync.error?.message || 'Gagal menyimpan status konfirmasi ke Supabase.'
        };
      }
    }

    setLocationStocks(res.nextStocks);
    setStockTransfers((prev) =>
      prev.map((t) => (t.id === res.updatedTransfer.id ? res.updatedTransfer : t))
    );
    await handleRecordAudit({
      actionType: res.hasDiscrepancy ? 'Transfer Discrepancy' : 'Transfer Received',
      entityType: 'transfer',
      entityId: res.updatedTransfer.id,
      entityName: `${res.updatedTransfer.transferNumber} (${res.updatedTransfer.toLocationName})`,
      beforeValue: 'Sedang Dikirim',
      afterValue: res.hasDiscrepancy ? 'Diterima Kurang (Menunggu Susulan)' : 'Diterima Penuh',
      deltaLabel: res.hasDiscrepancy ? 'Barang Kurang' : 'Sesuai',
      reason: res.hasDiscrepancy
        ? 'Jumlah fisik diterima kurang, menunggu kiriman susulan dari Stocker Warehouse'
        : 'Konfirmasi penerimaan penuh di cabang'
    });
    showToast({
      title: res.hasDiscrepancy
        ? 'Diterima Sebagian & Laporan Kurang Terkirim'
        : 'Kiriman Masuk ke Stok Cabang',
      message: res.hasDiscrepancy
        ? 'Stok cabang bertambah sesuai fisik yang datang. Stocker Warehouse mendapat laporan untuk kirim susulan.'
        : `${res.updatedTransfer.transferNumber} otomatis masuk ke stok ${res.updatedTransfer.toLocationName}.`,
      variant: res.hasDiscrepancy ? 'warning' : 'success'
    });
    return { ok: true };
  };

  const handleFollowUpDiscrepancy = async (transfer) => {
    const res = shipDiscrepancyFollowUp({
      transfer,
      locationStocks,
      shippedBy: currentOperator?.name || 'Stocker Warehouse'
    });
    if (!res.ok) {
      showToast({
        title: 'Gagal Mengirim Susulan',
        message: res.error,
        variant: 'danger'
      });
      return res;
    }

    if (!isSimulationMode) {
      const stockSync = await syncLocationStocksToDb(res.nextStocks, transfer.fromLocationId);
      if (!stockSync.ok) {
        showToast({
          title: 'Gagal Memotong Stok Gudang Pusat',
          message: stockSync.error?.message || 'Periksa koneksi database.',
          variant: 'danger'
        });
        return { ok: false };
      }
      await upsertStockTransfer(res.updatedOriginalTransfer);
      await upsertStockTransfer(res.followUpTransfer);
    }

    setLocationStocks(res.nextStocks);
    setStockTransfers((prev) => [
      res.followUpTransfer,
      ...prev.map((t) =>
        t.id === res.updatedOriginalTransfer.id ? res.updatedOriginalTransfer : t
      )
    ]);

    await handleRecordAudit({
      actionType: 'Stock Out',
      entityType: 'transfer',
      entityId: res.followUpTransfer.id,
      entityName: `${res.followUpTransfer.transferNumber} (${transfer.toLocationName})`,
      beforeValue: 'Barang Kurang',
      afterValue: 'Kiriman Susulan Dikirim',
      deltaLabel: res.followUpTransfer.transferNumber,
      reason: `Kirim susulan kekurangan ${transfer.transferNumber}`
    });

    showToast({
      title: 'Kiriman Susulan Dikirim ke Cabang',
      message: `${res.followUpTransfer.transferNumber} dikirim ke ${transfer.toLocationName} untuk menutup kekurangan.`,
      variant: 'success'
    });
    return { ok: true };
  };

  const handleResolveDiscrepancy = async (transfer, resolutionAction) => {
    const res = resolveTransferDiscrepancy({
      transfer,
      locationStocks,
      resolutionAction,
      resolvedBy: currentOperator?.name || 'Admin'
    });
    if (!isSimulationMode) {
      if (res.changedRows.length > 0) {
        await syncLocationStocksToDb(res.nextStocks, transfer.fromLocationId);
      }
      await upsertStockTransfer(res.updatedTransfer);
    }
    setLocationStocks(res.nextStocks);
    setStockTransfers((prev) =>
      prev.map((t) => (t.id === res.updatedTransfer.id ? res.updatedTransfer : t))
    );
    if (resolutionAction === 'write_off_waste' && res.totalWasteCost > 0) {
      const wasteMov = {
        id: `MOV-TRF-${Date.now()}`,
        ingredientId: null,
        ingredientName: `Selisih Transit ${transfer.transferNumber}`,
        movementType: 'WASTE_LOSS',
        qtyChange: 0,
        beforeStock: 0,
        afterStock: 0,
        unit: 'order',
        costImpact: res.totalWasteCost,
        orderId: transfer.id,
        userId: currentOperator?.id,
        userName: currentOperator?.name,
        role: currentOperator?.role,
        reason: `Kerugian transit ${transfer.transferNumber}`,
        createdAt: new Date().toISOString()
      };
      setStockMovements((prev) => [wasteMov, ...prev]);
    }
    showToast({
      title: 'Selisih transfer ditutup',
      message: `Selisih dicatat sebagai susut transit (Rp ${res.totalWasteCost.toLocaleString('id-ID')}).`,
      variant: 'warning'
    });
  };

  const handleAddOutletLocation = async (name, { bypassQuota = false } = {}) => {
    const cleanName = String(name || '').trim();
    if (!cleanName) return { ok: false, error: 'Nama cabang wajib diisi.' };
    const currentOutletsCount = enterpriseLocations.filter((l) => l.type === 'outlet').length;
    const maxOutletQuota = 1 + Math.max(0, Number(extraOutletSlots) || 0);
    if (!bypassQuota && currentOutletsCount >= maxOutletQuota) {
      return {
        ok: false,
        requiresPayment: true,
        pendingName: cleanName,
        fee: 299000
      };
    }
    const cid = getActiveCompanyId() || 'SIM-ENT';
    const newLoc = {
      id: `LOC-OUT-${Date.now().toString().slice(-5)}-${cid}`,
      companyId: cid,
      name: cleanName,
      type: 'outlet',
      isActive: true
    };
    const nextLocs = [...enterpriseLocations, newLoc];
    setEnterpriseLocations(nextLocs);
    if (currentOutletsCount === 0) {
      handleAdminSelectOutlet(newLoc.name);
      setDismissedUnassignedBanner(false);
    }
    const firstOutlet = enterpriseLocations.find((l) => l.type === 'outlet');
    const nextBranchProductsMap = { ...(branchProductIds || {}) };
    if (firstOutlet && !Array.isArray(nextBranchProductsMap[firstOutlet.id])) {
      nextBranchProductsMap[firstOutlet.id] = products.map((p) => String(p.id));
    }
    nextBranchProductsMap[newLoc.id] = [];
    setBranchProductIds(nextBranchProductsMap);
    if (!isSimulationMode) {
      await upsertEnterpriseLocation(newLoc);
      await saveWorkspaceBranchProductIds(nextBranchProductsMap);
    }
    showToast({
      title: 'Cabang baru ditambahkan',
      message: `${cleanName} siap menerima kiriman stok dari Gudang Pusat.`,
      variant: 'success'
    });
    return newLoc;
  };

  const handleUnlockExtraOutletSlot = async (pendingName) => {
    const nextSlots = Math.max(0, Number(extraOutletSlots) || 0) + 1;
    setExtraOutletSlots(nextSlots);
    if (!isSimulationMode) {
      await saveWorkspaceExtraOutletSlots(nextSlots);
    }
    if (pendingName) {
      return handleAddOutletLocation(pendingName, { bypassQuota: true });
    }
    showToast({
      title: 'Slot Cabang Aktif (+1)',
      message: 'Pembayaran Rp 299.000 tercatat. Slot cabang baru siap digunakan.',
      variant: 'success'
    });
    return { ok: true };
  };

  const handleRenameOutletLocation = async (locId, newName) => {
    const cleanName = String(newName || '').trim();
    if (!cleanName) return { ok: false, error: 'Nama cabang wajib diisi.' };
    const target = enterpriseLocations.find((l) => l.id === locId);
    if (!target) return { ok: false, error: 'Cabang tidak ditemukan.' };
    const updatedLoc = { ...target, name: cleanName };
    if (!isSimulationMode) {
      const res = await upsertEnterpriseLocation(updatedLoc);
      if (!res.ok) {
        return { ok: false, error: res.error?.message || 'Gagal mengubah nama cabang.' };
      }
    }
    setEnterpriseLocations((prev) => prev.map((l) => (l.id === locId ? updatedLoc : l)));
    showToast({
      title: 'Nama cabang diperbarui',
      message: `Cabang diubah menjadi "${cleanName}".`,
      variant: 'success'
    });
    return { ok: true };
  };

  const handleDeleteOutletLocation = async (loc) => {
    if (!loc || loc.type === 'warehouse') {
      return { ok: false, error: 'Gudang Pusat tidak dapat dihapus.' };
    }
    const cid = loc.companyId || getActiveCompanyId() || 'SIM-ENT';
    if (!isSimulationMode) {
      const res = await deleteEnterpriseLocation(loc.id, cid);
      if (!res.ok) {
        showToast({
          title: 'Gagal menghapus cabang',
          message: res.error?.message || 'Cabang masih memiliki riwayat pengiriman di database.',
          variant: 'danger'
        });
        return { ok: false };
      }
    }
    setEnterpriseLocations((prev) => prev.filter((l) => l.id !== loc.id));
    setLocationStocks((prev) => prev.filter((s) => s.locationId !== loc.id));
    showToast({
      title: 'Cabang dihapus',
      message: `Cabang "${loc.name}" berhasil dihapus.`,
      variant: 'info'
    });
    return { ok: true };
  };

  const handleSwitchSimulationRole = (nextRole) => {
    if (subscriptionPlan === 'starter' && nextRole === 'stocker') {
      showToast({
        title: 'Role Stocker Khusus Paket Pro',
        message: 'Paket Starter khusus untuk 1 Admin & 1 Kasir (stok porsi per menu). Pilih Paket Pro untuk mencoba Stocker & gudang bahan.',
        variant: 'info',
        duration: 4500
      });
      return;
    }

    const roleNames = {
      superadmin: 'Admin',
      kasir: 'Kasir',
      waiter: 'Waiter / Pelayan',
      stocker: 'Petugas Gudang',
      finance: 'Staf Finance'
    };

    const targetLoc =
      nextRole === 'stocker'
        ? enterpriseLocations.find((l) => l.type === (currentOperator?.locationType || 'warehouse')) ||
          enterpriseLocations[0]
        : enterpriseLocations.find((l) => l.id === currentOperator?.locationId && l.type === 'outlet') ||
          enterpriseLocations.find((l) => l.type === 'outlet');

    setUserRole(nextRole);
    setCurrentOperator((prev) => ({
      ...prev,
      id: `OP-SIM-${nextRole.toUpperCase()}`,
      name: roleNames[nextRole] || 'Petugas',
      role: nextRole,
      locationId: targetLoc?.id || prev.locationId || '',
      locationType:
        nextRole === 'stocker'
          ? targetLoc?.type || prev.locationType || 'warehouse'
          : 'outlet',
      outlet: targetLoc?.name || prev.outlet || '',
      shiftActive: true,
      isAuthenticatedEmployee: false
    }));

    if (subscriptionPlan === 'enterprise' && nextRole !== 'superadmin' && targetLoc?.name) {
      setActiveOutlet(targetLoc.name);
    }

    if (
      !canRoleAccessTab(nextRole, activeTab, {
        businessType,
        fnbServiceMode: merchantSettings?.fnbServiceMode || 'dine_in_take_away',
        subscriptionPlan,
        locationType:
          nextRole === 'stocker'
            ? targetLoc?.type || currentOperator?.locationType || 'warehouse'
            : 'outlet'
      })
    ) {
      setActiveTab(
        getDefaultTabForRole(nextRole, {
          businessType,
          fnbServiceMode: merchantSettings?.fnbServiceMode || 'dine_in_take_away',
          subscriptionPlan
        })
      );
    }
  };

  const handleCheckout = async (cartItems, tableNumber = 'Kasir Utama', paymentMethod = 'cash') => {
    let starterDeducted = false;
    let reqs = [];
    let retailReqs = [];

    if (subscriptionPlan === 'starter') {
      const qtyById = new Map();
      cartItems.forEach((item) => {
        const key = String(item.id);
        qtyById.set(key, (qtyById.get(key) || 0) + (Number(item.qty) || 0));
      });

      const updatedProducts = [];
      const changedTargets = [];
      for (const prod of products) {
        const soldQty = qtyById.get(String(prod.id)) || 0;
        if (soldQty > 0) {
          const beforeStock = Math.max(0, Number(prod.stock ?? 0));
          const afterStock = Math.max(0, Number((beforeStock - soldQty).toFixed(3)));
          updatedProducts.push({ ...prod, stock: afterStock });
          changedTargets.push({ id: prod.id, afterStock });
          starterDeducted = true;
        } else {
          updatedProducts.push(prod);
        }
      }

      if (starterDeducted) {
        setProducts(updatedProducts);
        for (const t of changedTargets) {
          if (!isSimulationMode && !String(t.id).startsWith('SIM-')) {
            await updateRetailProductStock(t.id, t.afterStock);
          }
        }
        if (!isSimulationMode && changedTargets.length > 0) {
          stockRealtimeRef.current?.broadcastUpdate({
            updatedProducts: changedTargets.map((t) => ({ id: t.id, stock: t.afterStock })),
            sourceLabel: `Penjualan POS (${tableNumber})`
          });
        }
      }
    } else {
      const bomIngredients = selectedTopEnterpriseLoc
        ? mapLocationStocksToIngredients(selectedTopEnterpriseLoc.id)
        : ingredients;
      reqs = computeBomRequirementsForItems(cartItems, bomIngredients);
      await applyStockDeltas(reqs, {
        movementType: 'BOM_SALE',
        actionType: 'Stock Out',
        reason: `Penjualan POS (${tableNumber})`,
        orderId: null,
        logType: 'KELUAR (Otomatis BOM POS)',
        isAddition: false
      });

      retailReqs = computeRetailSkuRequirementsForItems(cartItems, products, businessType);
      await applyRetailStockDeltas(retailReqs, {
        movementType: 'BOM_SALE',
        actionType: 'Stock Out',
        reason: `Penjualan POS Ritel (${tableNumber})`,
        orderId: null,
        logType: 'KELUAR (Otomatis POS Ritel)',
        isAddition: false
      });
    }

    const soldItemsWithHpp = enrichSoldItemsWithHppSnapshot(
      cartItems,
      selectedTopEnterpriseLoc ? mapLocationStocksToIngredients(selectedTopEnterpriseLoc.id) : ingredients
    );
    const currentSubtotal = soldItemsWithHpp.reduce((sum, item) => sum + item.price * item.qty, 0);
    const resolvedDefaultChannel =
      businessType === 'fnb' && merchantSettings?.fnbServiceMode === 'take_away_only'
        ? 'take_away'
        : merchantSettings?.defaultOrderChannel || 'dine_in';
    let savedTxRows = null;
    if (isSimulationMode) {
      const simOffline = isEffectiveOffline();
      const simTxRow = {
        id: simOffline ? `OFFLINE-SIM-TX-${Date.now()}` : `SIM-TX-${Date.now()}`,
        total_amount: currentSubtotal,
        items: soldItemsWithHpp,
        table_number: tableNumber || 'Takeaway / Kasir',
        payment_method: paymentMethod,
        created_at: new Date().toISOString(),
        order_channel: resolvedDefaultChannel,
        payment_flow: 'pay_first',
        payment_status: 'paid',
        kitchen_status: 'served',
        outlet_name: resolvedOutletLabel,
        location_id: activeLocationId || null,
        cashier_id: currentOperator?.id,
        cashier_name: currentOperator?.name || 'Kasir Simulasi',
        ...(simOffline ? { _offlinePending: true } : {})
      };
      if (simOffline) {
        enqueueOfflineOperation('SIM-OFFLINE', {
          type: 'CREATE_TRANSACTION',
          payload: { totalAmount: currentSubtotal, tableNumber, paymentMethod },
          previewRow: simTxRow
        });
      }
      savedTxRows = [simTxRow];
    } else {
      savedTxRows = await saveTransaction(currentSubtotal, soldItemsWithHpp, tableNumber, paymentMethod, {
        orderChannel: resolvedDefaultChannel,
        paymentFlow: 'pay_first',
        paymentStatus: 'paid',
        kitchenStatus: 'served',
        outletName: resolvedOutletLabel,
        locationId: activeLocationId || null,
        cashierId: currentOperator?.id,
        cashierName: currentOperator?.name || 'Kasir Aktif'
      });
    }

    if (Array.isArray(savedTxRows) && savedTxRows.length > 0) {
      const nextTxList = [savedTxRows[0], ...transactions];
      setTransactions(nextTxList);
      if (!isSimulationMode) {
        const rebuiltDaily = buildDailySalesHistory({
          transactions: nextTxList,
          products: scopedProducts,
          ingredients:
            selectedTopEnterpriseLoc
              ? mapLocationStocksToIngredients(selectedTopEnterpriseLoc.id)
              : ingredients,
          seasonalEvents,
          persistedDailyRows: dailySalesRows,
          businessType
        });
        syncDailySalesHistoryEntries(rebuiltDaily.flatRows, resolvedOutletLabel);
      }
    }

    syncTableOnOrderCreated({
      tableNumber,
      orderChannel: resolvedDefaultChannel
    });

    const savedOfflineTx = Boolean(savedTxRows?.[0]?._offlinePending);
    showToast({
      title: savedOfflineTx ? 'Transaksi Disimpan Lokal (Mode Offline)' : 'Transaksi POS tercatat',
      message: savedOfflineTx
        ? `Struk & potongan stok ${tableNumber} selesai. Transaksi otomatis diunggah saat internet kembali.`
        : starterDeducted
        ? `Kuota porsi menu berkurang untuk ${tableNumber}.`
        : reqs.length > 0 || retailReqs.length > 0
        ? `Stok otomatis terpotong untuk ${tableNumber}.`
        : `Pembayaran ${tableNumber} berhasil diproses.`,
      variant: savedOfflineTx ? 'warning' : 'success'
    });
  };

  const handleSaveAddonConfig = async (nextConfig) => {
    const cid = activeCompanyId || getActiveCompanyId() || '';
    const savedLocal = saveWorkspaceAddonConfig(cid, nextConfig);
    setAddonConfig(savedLocal);
    if (!isSimulationMode && cid) {
      await saveWorkspaceAddonConfigToDb(cid, savedLocal, currentOperator?.name || 'Admin');
    }
    showToast({
      title: 'Pengaturan Add-On Disimpan',
      message: 'Pilihan add-on & catatan terbaru langsung berlaku di Kasir (POS) dan Pesan dari Meja.',
      variant: 'success'
    });
  };

  const handleSaveMerchantSettings = async (nextSettings) => {
    const prevBusinessType = merchantSettings?.businessType || 'fnb';
    const normalizedSettings =
      (nextSettings?.businessType || 'fnb') === 'retail'
        ? {
            ...nextSettings,
            paymentFlow: 'pay_first',
            defaultOrderChannel:
              nextSettings.defaultOrderChannel === 'dine_in'
                ? 'take_away'
                : nextSettings.defaultOrderChannel
          }
        : nextSettings;
    const saved = isSimulationMode
      ? normalizedSettings
      : await saveMerchantSettings(normalizedSettings, currentOperator?.name || 'Owner');
    setMerchantSettings(saved);

    if (isSimulationMode && saved?.businessType && saved.businessType !== prevBusinessType) {
      if (saved.businessType === 'retail') {
        setProducts(createSimulationRetailProducts());
        setIngredients([]);
      } else {
        setProducts(createSimulationFnbProducts());
        setIngredients(createSimulationFnbIngredients());
      }
      const simAnalytics = createSimulationAnalyticsData(saved.businessType);
      setTransactions(simAnalytics.transactions);
      setExpenses(simAnalytics.expenses || []);
      setStockMovements(simAnalytics.stockMovements);
      setPriceHistory(simAnalytics.priceHistory);
      setRetailPriceHistory(simAnalytics.retailPriceHistory);
      setAuditLogs(simAnalytics.auditLogs);
      setStockLogs(simAnalytics.stockLogs);
      setOrders([]);
      seedKnownOrders([]);
      setUnreadSelfOrders([]);
    }

    if (
      (saved?.businessType === 'retail' ||
        (saved?.businessType === 'fnb' && saved?.fnbServiceMode === 'take_away_only')) &&
      activeTab === 'self-order'
    ) {
      setActiveTab('pos');
    }

    showToast({
      title: 'Pengaturan toko tersimpan',
      message: `Jenis usaha aktif: ${
        saved?.businessType === 'retail'
          ? 'Toko Ritel & Minimarket'
          : saved?.fnbServiceMode === 'take_away_only'
          ? 'F&B Khusus Take-Away'
          : 'F&B Resto (Dine-In & Take-Away)'
      }.`,
      variant: 'success'
    });
  };

  const handlePlaceWorkflowOrder = async ({
    items,
    orderChannel,
    paymentFlow,
    paymentMethod,
    tableNumber,
    customerName = '',
    isClosedKitchenOrder = false,
    isSelfOrder = false
  }) => {
    const order = createOrderPayload({
      items,
      orderChannel,
      paymentFlow: businessType === 'retail' ? 'pay_first' : paymentFlow,
      paymentMethod,
      tableNumber,
      customerName,
      operator: isSelfOrder
        ? { id: 'self-order-qr', name: 'QR Meja (Pelanggan)', role: 'self_order' }
        : currentOperator,
      outlet: resolvedOutletLabel,
      isClosedKitchenOrder,
      businessType
    });

    // Untuk order langsung dari POS (Pay First atau Pay Later preparing), potong stok BOM saat masuk proses
    const shouldDeductNow =
      subscriptionPlan !== 'starter' &&
      (order.kitchenStatus === 'preparing' || order.paymentFlow === 'pay_first') &&
      !isClosedKitchenOrder;

    const finalOrder = { ...order, stockDeducted: shouldDeductNow };
    knownOrderIdsRef.current.add(String(finalOrder.id));
    setOrders((prev) => [finalOrder, ...prev]);
    if (isSelfOrder) {
      setUnreadSelfOrders((prev) => [
        finalOrder,
        ...prev.filter((o) => String(o.id) !== String(finalOrder.id))
      ].slice(0, 15));
      playNewOrderChime();
    }
    if (!isSimulationMode) {
      await createOrderRecord(finalOrder);
    }
    if (finalOrder.orderChannel === 'dine_in') {
      syncTableOnOrderCreated({
        tableNumber: finalOrder.tableNumber,
        orderChannel: finalOrder.orderChannel,
        orderId: finalOrder.id
      });
    }

    if (shouldDeductNow) {
      const bomIngredients = selectedTopEnterpriseLoc
        ? mapLocationStocksToIngredients(selectedTopEnterpriseLoc.id)
        : ingredients;
      const reqs = computeBomRequirementsForItems(items, bomIngredients);
      await applyStockDeltas(reqs, {
        movementType: 'BOM_SALE',
        actionType: 'Stock Out',
        reason: `Order ${finalOrder.orderNumber} (${finalOrder.paymentFlow === 'pay_later' ? 'Open Bill / Preparing' : 'Pay First'})`,
        orderId: finalOrder.id,
        logType: 'KELUAR (Otomatis BOM POS)',
        isAddition: false
      });

      const retailReqs = computeRetailSkuRequirementsForItems(items, products, businessType);
      await applyRetailStockDeltas(retailReqs, {
        movementType: 'BOM_SALE',
        actionType: 'Stock Out',
        reason: `Order Ritel ${finalOrder.orderNumber} (${finalOrder.paymentFlow === 'pay_later' ? 'Open Bill / Preparing' : 'Pay First'})`,
        orderId: finalOrder.id,
        logType: 'KELUAR (Otomatis POS Ritel)',
        isAddition: false
      });
    }

    if (finalOrder.paymentStatus === 'paid' && !isClosedKitchenOrder) {
      if (isSimulationMode) {
        const simOffline = isEffectiveOffline();
        const simTx = {
          id: simOffline ? `OFFLINE-SIM-TX-${Date.now()}` : `SIM-TX-${Date.now()}`,
          order_id: finalOrder.id,
          order_number: finalOrder.orderNumber,
          total_amount: finalOrder.totalAmount,
          items: finalOrder.items,
          table_number: finalOrder.tableNumber,
          payment_method: finalOrder.paymentMethod,
          order_channel: finalOrder.orderChannel,
          payment_flow: finalOrder.paymentFlow,
          payment_status: 'paid',
          kitchen_status: finalOrder.kitchenStatus,
          outlet_name: finalOrder.outlet || resolvedOutletLabel,
          location_id: activeLocationId || null,
          cashier_id: finalOrder.cashierId,
          cashier_name: finalOrder.cashierName,
          created_at: finalOrder.createdAt || new Date().toISOString(),
          ...(simOffline ? { _offlinePending: true } : {})
        };
        if (simOffline) {
          enqueueOfflineOperation('SIM-OFFLINE', {
            type: 'CREATE_TRANSACTION',
            payload: {
              totalAmount: finalOrder.totalAmount,
              tableNumber: finalOrder.tableNumber,
              paymentMethod: finalOrder.paymentMethod
            },
            previewRow: simTx
          });
          showToast({
            title: 'Transaksi Disimpan Lokal (Mode Offline)',
            message: `${finalOrder.orderNumber} masuk antrean lokal dan otomatis naik ke cloud saat online.`,
            variant: 'warning'
          });
        }
        setTransactions((prev) => [simTx, ...prev]);
      } else {
        const itemsWithHpp = enrichSoldItemsWithHppSnapshot(
          finalOrder.items,
          selectedTopEnterpriseLoc ? mapLocationStocksToIngredients(selectedTopEnterpriseLoc.id) : ingredients
        );
        const savedTxRows = await saveTransaction(
          finalOrder.totalAmount,
          itemsWithHpp,
          finalOrder.tableNumber,
          finalOrder.paymentMethod,
          {
            orderId: finalOrder.id,
            orderNumber: finalOrder.orderNumber,
            orderChannel: finalOrder.orderChannel,
            paymentFlow: finalOrder.paymentFlow,
            paymentStatus: 'paid',
            kitchenStatus: finalOrder.kitchenStatus,
            outletName: finalOrder.outlet || resolvedOutletLabel,
            locationId: activeLocationId || null,
            cashierId: finalOrder.cashierId,
            cashierName: finalOrder.cashierName
          }
        );
        if (Array.isArray(savedTxRows) && savedTxRows.length > 0) {
          if (savedTxRows[0]?._offlinePending) {
            showToast({
              title: 'Transaksi Disimpan Lokal (Mode Offline)',
              message: `${finalOrder.orderNumber} masuk antrean lokal dan otomatis dikirim ke Supabase saat online.`,
              variant: 'warning'
            });
          }
          const nextTxList = [savedTxRows[0], ...transactions];
          setTransactions(nextTxList);
          const rebuiltDaily = buildDailySalesHistory({
            transactions: nextTxList,
            products,
            ingredients,
            seasonalEvents,
            persistedDailyRows: dailySalesRows,
            businessType
          });
          syncDailySalesHistoryEntries(rebuiltDaily.flatRows, resolvedOutletLabel);
        }
      }
    }

    return finalOrder;
  };

  const handleTransitionOrderKitchenStatus = async (order, nextStatus) => {
    if (!order) return;
    let nextStockDeducted = order.stockDeducted;

    // Jika mulai dimasak atau langsung diselesaikan (1-klik Selesai) namun stok belum dipotong, potong stok bahan sekarang
    if (
      ['preparing', 'ready', 'served'].includes(nextStatus) &&
      !order.stockDeducted &&
      subscriptionPlan !== 'starter'
    ) {
      const bomIngredients = selectedTopEnterpriseLoc
        ? mapLocationStocksToIngredients(selectedTopEnterpriseLoc.id)
        : ingredients;
      const reqs = computeBomRequirementsForItems(order.items, bomIngredients);
      await applyStockDeltas(reqs, {
        movementType: 'BOM_SALE',
        actionType: 'Stock Out',
        reason: `Mulai masak order ${order.orderNumber} (${order.orderChannel})`,
        orderId: order.id,
        logType: 'KELUAR (Dapur Preparing BOM)',
        isAddition: false
      });

      const retailReqs = computeRetailSkuRequirementsForItems(order.items, products, businessType);
      await applyRetailStockDeltas(retailReqs, {
        movementType: 'BOM_SALE',
        actionType: 'Stock Out',
        reason: `Proses order ritel ${order.orderNumber} (${order.orderChannel})`,
        orderId: order.id,
        logType: 'KELUAR (Otomatis POS Ritel)',
        isAddition: false
      });
      nextStockDeducted = true;
    }

    const updated = {
      ...order,
      kitchenStatus: nextStatus,
      orderStatus: nextStatus === 'served' && order.paymentStatus === 'paid' ? 'closed' : order.orderStatus,
      stockDeducted: nextStockDeducted,
      updatedAt: new Date().toISOString()
    };

    setOrders((prev) => prev.map((o) => (o.id === order.id ? updated : o)));
    if (!isSimulationMode) {
      await updateOrderRecord(updated);
    }
  };

  const handleModifyOrder = async ({ order, nextItems, reason, treatRemovedAsWaste }) => {
    const { updatedOrder, revisionEntry, bomDeltas, addedWasteCost } = resolveOrderModification({
      order,
      nextItems,
      reason,
      operator: currentOperator,
      ingredients,
      treatRemovedAsWaste,
      businessType
    });

    setOrders((prev) => prev.map((o) => (o.id === order.id ? updatedOrder : o)));
    if (!isSimulationMode) {
      await updateOrderRecord(updatedOrder);
    }

    // Sinkronkan status meja jika pesanan dibatalkan agar meja tidak nyangkut Terisi tanpa pesanan
    if (order?.tableNumber) {
      const matchedTbl = normalizeTableMatch(order.tableNumber, tables);
      if (matchedTbl && matchedTbl.status === 'occupied') {
        const occTime = matchedTbl.occupiedSince
          ? new Date(matchedTbl.occupiedSince).getTime()
          : 0;
        const clearedTime = matchedTbl.sessionClearedAt
          ? new Date(matchedTbl.sessionClearedAt).getTime()
          : 0;
        const minOrderTime = Math.max(occTime ? occTime - 5000 : 0, clearedTime);
        const remainingOrders = orders.filter((o) => {
          if (String(o.id) === String(order.id)) return false;
          if (o.kitchenStatus === 'cancelled' || o.kitchenStatus === 'cancelled_waste') {
            return false;
          }
          if (!normalizeTableMatch(o.tableNumber, [matchedTbl])) return false;
          const ordTime = new Date(o.createdAt || 0).getTime();
          return minOrderTime > 0 ? ordTime >= minOrderTime : true;
        });

        const nowIso = new Date().toISOString();
        persistTablesState((prev) =>
          prev.map((t) => {
            if (t.id !== matchedTbl.id) return t;
            const nextIds = (Array.isArray(t.activeOrderIds) ? t.activeOrderIds : []).filter(
              (id) => String(id) !== String(order.id)
            );
            if (remainingOrders.length > 0) {
              return {
                ...t,
                activeOrderIds: nextIds,
                activeOrderId:
                  String(t.activeOrderId) === String(order.id)
                    ? remainingOrders[remainingOrders.length - 1]?.id || null
                    : t.activeOrderId
              };
            }
            // Tidak ada pesanan tersisa di meja ini
            const nextTableStatus = treatRemovedAsWaste ? 'cleaning' : 'available';
            return {
              ...t,
              status: nextTableStatus,
              guestName: '',
              partySize: 0,
              occupiedSince: null,
              sessionClearedAt: nowIso,
              activeOrderId: null,
              activeOrderIds: [],
              notes:
                nextTableStatus === 'cleaning'
                  ? `Order ${order.orderNumber} dibatalkan (pasca-proses)`
                  : ''
            };
          })
        );
      }
    }

    await handleRecordAudit({
      actionType: 'Order Modified',
      entityType: 'order',
      entityId: order.id,
      entityName: `Nota Coret ${order.orderNumber}`,
      beforeValue: `Rp ${revisionEntry.beforeTotal.toLocaleString('id-ID')}`,
      afterValue: `Rp ${revisionEntry.afterTotal.toLocaleString('id-ID')}`,
      deltaLabel: revisionEntry.summary,
      reason
    });

    if (order.stockDeducted && subscriptionPlan !== 'starter' && bomDeltas.length > 0) {
      for (const delta of bomDeltas) {
        if (delta.deltaAmount > 0) {
          // Penambahan item susulan -> potong tambahan stok
          await applyStockDeltas(
            [{ ...delta, amount: delta.deltaAmount }],
            {
              movementType: 'BOM_SALE',
              actionType: 'Stock Out',
              reason: `Item susulan Nota Coret ${order.orderNumber}: ${reason}`,
              orderId: order.id,
              logType: 'KELUAR (Item Susulan Order)',
              isAddition: false
            }
          );
        } else if (delta.deltaAmount < 0 && !treatRemovedAsWaste) {
          // Item dicoret sebelum dimasak -> kembalikan stok ke gudang
          await applyStockDeltas(
            [{ ...delta, amount: Math.abs(delta.deltaAmount) }],
            {
              movementType: 'RESTOCK_REVERSAL',
              actionType: 'Stock In',
              reason: `Pengembalian bahan Nota Coret ${order.orderNumber}: ${reason}`,
              orderId: order.id,
              logType: 'MASUK (Reversal Nota Coret)',
              isAddition: true
            }
          );
        }
      }
    }

    if (order.stockDeducted && subscriptionPlan !== 'starter') {
      const prevRetailReqs = computeRetailSkuRequirementsForItems(order.items, products, businessType);
      const nextRetailReqs = computeRetailSkuRequirementsForItems(nextItems, products, businessType);
      const retailDeltaMap = new Map();

      nextRetailReqs.forEach((r) => {
        retailDeltaMap.set(String(r.productId), { ...r, deltaAmount: r.amount });
      });
      prevRetailReqs.forEach((r) => {
        const key = String(r.productId);
        const cur = retailDeltaMap.get(key);
        if (cur) {
          cur.deltaAmount = Number((cur.deltaAmount - r.amount).toFixed(3));
        } else {
          retailDeltaMap.set(key, { ...r, deltaAmount: Number((-r.amount).toFixed(3)) });
        }
      });

      for (const rDelta of retailDeltaMap.values()) {
        if (rDelta.deltaAmount > 0) {
          await applyRetailStockDeltas([{ ...rDelta, amount: rDelta.deltaAmount }], {
            movementType: 'BOM_SALE',
            actionType: 'Stock Out',
            reason: `Item susulan Nota Coret ${order.orderNumber}: ${reason}`,
            orderId: order.id,
            logType: 'KELUAR (Item Susulan Ritel)',
            isAddition: false
          });
        } else if (rDelta.deltaAmount < 0 && !treatRemovedAsWaste) {
          await applyRetailStockDeltas([{ ...rDelta, amount: Math.abs(rDelta.deltaAmount) }], {
            movementType: 'RESTOCK_REVERSAL',
            actionType: 'Stock In',
            reason: `Pengembalian stok ritel Nota Coret ${order.orderNumber}: ${reason}`,
            orderId: order.id,
            logType: 'MASUK (Reversal Nota Coret Ritel)',
            isAddition: true
          });
        }
      }
    }

    if (addedWasteCost > 0) {
      const baseWasteMov = {
        ingredientId: null,
        ingredientName: `Waste Nota Coret (${order.orderNumber})`,
        movementType: 'WASTE_LOSS',
        qtyChange: 0,
        beforeStock: 0,
        afterStock: 0,
        unit: businessType === 'retail' ? 'pcs' : 'porsi',
        costImpact: addedWasteCost,
        orderId: order.id,
        userId: currentOperator?.id,
        userName: currentOperator?.name,
        role: currentOperator?.role,
        reason
      };
      const mv = isSimulationMode
        ? { id: `SIM-MOV-${Date.now()}`, createdAt: new Date().toISOString(), ...baseWasteMov }
        : await recordStockMovement(baseWasteMov);
      setStockMovements((prev) => [mv, ...prev]);
    }
  };

  const handleCancelOrder = async ({ order, condition, reason }) => {
    const { updatedOrder, stockAction, wasteCost, bomRequirements } = resolveOrderCancellation({
      order,
      condition,
      reason,
      operator: currentOperator,
      ingredients,
      businessType
    });

    setOrders((prev) => prev.map((o) => (o.id === order.id ? updatedOrder : o)));
    if (!isSimulationMode) {
      await updateOrderRecord(updatedOrder);
    }

    // Sinkronkan status meja jika pesanan dibatalkan agar meja tidak nyangkut Terisi tanpa pesanan
    if (order?.tableNumber) {
      const matchedTbl = normalizeTableMatch(order.tableNumber, tables);
      if (matchedTbl && matchedTbl.status === 'occupied') {
        const occTime = matchedTbl.occupiedSince
          ? new Date(matchedTbl.occupiedSince).getTime()
          : 0;
        const clearedTime = matchedTbl.sessionClearedAt
          ? new Date(matchedTbl.sessionClearedAt).getTime()
          : 0;
        const minOrderTime = Math.max(occTime ? occTime - 5000 : 0, clearedTime);
        const remainingOrders = orders.filter((o) => {
          if (String(o.id) === String(order.id)) return false;
          if (o.kitchenStatus === 'cancelled' || o.kitchenStatus === 'cancelled_waste') {
            return false;
          }
          if (!normalizeTableMatch(o.tableNumber, [matchedTbl])) return false;
          const ordTime = new Date(o.createdAt || 0).getTime();
          return minOrderTime > 0 ? ordTime >= minOrderTime : true;
        });

        const nowIso = new Date().toISOString();
        persistTablesState((prev) =>
          prev.map((t) => {
            if (t.id !== matchedTbl.id) return t;
            const nextIds = (Array.isArray(t.activeOrderIds) ? t.activeOrderIds : []).filter(
              (id) => String(id) !== String(order.id)
            );
            if (remainingOrders.length > 0) {
              return {
                ...t,
                activeOrderIds: nextIds,
                activeOrderId:
                  String(t.activeOrderId) === String(order.id)
                    ? remainingOrders[remainingOrders.length - 1]?.id || null
                    : t.activeOrderId
              };
            }
            // Tidak ada pesanan tersisa di meja ini
            const nextTableStatus = condition === 'after_cooking' ? 'cleaning' : 'available';
            return {
              ...t,
              status: nextTableStatus,
              guestName: '',
              partySize: 0,
              occupiedSince: null,
              sessionClearedAt: nowIso,
              activeOrderId: null,
              activeOrderIds: [],
              notes:
                nextTableStatus === 'cleaning'
                  ? `Order ${order.orderNumber} dibatalkan (pasca-proses)`
                  : ''
            };
          })
        );
      }
    }

    await handleRecordAudit({
      actionType: 'Order Void/Cancelled',
      entityType: 'order',
      entityId: order.id,
      entityName: `${order.orderNumber} (${condition === 'after_cooking' ? 'Pasca-Proses/Waste' : 'Pra-Masak'})`,
      beforeValue: `Rp ${Number(order.totalAmount || 0).toLocaleString('id-ID')}`,
      afterValue:
        condition === 'after_cooking'
          ? `Rp 0 (Waste: Rp ${wasteCost.toLocaleString('id-ID')})`
          : 'Rp 0 (Stok Utuh)',
      deltaLabel: updatedOrder.paymentStatus === 'refunded' ? 'Refund' : 'Void',
      reason
    });

    const retailReqs = computeRetailSkuRequirementsForItems(order.items, products, businessType);

    if (stockAction === 'restore') {
      await applyStockDeltas(bomRequirements, {
        movementType: 'RESTOCK_REVERSAL',
        actionType: 'Stock In',
        reason: `Pembatalan pra-masak ${order.orderNumber}: ${reason}`,
        orderId: order.id,
        logType: 'MASUK (Reversal Order Batal)',
        isAddition: true
      });
      await applyRetailStockDeltas(retailReqs, {
        movementType: 'RESTOCK_REVERSAL',
        actionType: 'Stock In',
        reason: `Pembatalan / Retur ritel ${order.orderNumber}: ${reason}`,
        orderId: order.id,
        logType: 'MASUK (Reversal / Retur Ritel)',
        isAddition: true
      });
    } else if (stockAction === 'deduct_as_waste') {
      await applyStockDeltas(bomRequirements, {
        movementType: 'WASTE_LOSS',
        actionType: 'Stock Out',
        reason: `Waste pembatalan pasca-produksi ${order.orderNumber}: ${reason}`,
        orderId: order.id,
        logType: 'WASTE (Order Batal Pasca-Masak)',
        isAddition: false
      });
      await applyRetailStockDeltas(retailReqs, {
        movementType: 'WASTE_LOSS',
        actionType: 'Stock Out',
        reason: `Barang rusak / retur batal ${order.orderNumber}: ${reason}`,
        orderId: order.id,
        logType: 'WASTE (Batal Ritel)',
        isAddition: false
      });
    } else if (stockAction === 'keep_as_waste') {
      const baseCancelMov = {
        ingredientId: null,
        ingredientName: `Waste Order ${order.orderNumber}`,
        movementType: 'WASTE_LOSS',
        qtyChange: 0,
        beforeStock: 0,
        afterStock: 0,
        unit: 'order',
        costImpact: wasteCost,
        orderId: order.id,
        userId: currentOperator?.id,
        userName: currentOperator?.name,
        role: currentOperator?.role,
        reason
      };
      const mv = isSimulationMode
        ? { id: `SIM-MOV-${Date.now()}`, createdAt: new Date().toISOString(), ...baseCancelMov }
        : await recordStockMovement(baseCancelMov);
      setStockMovements((prev) => [mv, ...prev]);

      if (!isSimulationMode) {
        await saveTransaction(0, updatedOrder.items, updatedOrder.tableNumber, 'refund_waste', {
          orderChannel: updatedOrder.orderChannel,
          paymentFlow: updatedOrder.paymentFlow,
          paymentStatus: updatedOrder.paymentStatus,
          kitchenStatus: 'cancelled_waste',
          cashierId: currentOperator?.id,
          cashierName: currentOperator?.name || 'Kasir Aktif',
          wasteCost,
          cancelReason: reason,
          revisionHistory: updatedOrder.revisionHistory
        });
      }
    }

    showToast({
      title: `Pesanan ${order.orderNumber} dibatalkan`,
      message:
        stockAction === 'restore'
          ? 'Stok berhasil dikembalikan dan dicatat di Audit Trail.'
          : 'Pembatalan & kerugian waste tercatat di Audit Trail.',
      variant: stockAction === 'restore' ? 'info' : 'warning'
    });
  };

  const handleSettleOpenBill = async (order, method = 'cash') => {
    const updated = {
      ...order,
      paymentStatus: 'paid',
      orderStatus: order.kitchenStatus === 'served' ? 'closed' : 'active',
      paymentMethod: method,
      cashierId: currentOperator?.id,
      cashierName: currentOperator?.name || order.cashierName || 'Kasir Aktif',
      updatedAt: new Date().toISOString()
    };

    setOrders((prev) => prev.map((o) => (o.id === order.id ? updated : o)));
    if (!isSimulationMode) {
      await updateOrderRecord(updated);
      const itemsWithHpp = enrichSoldItemsWithHppSnapshot(
        updated.items,
        selectedTopEnterpriseLoc ? mapLocationStocksToIngredients(selectedTopEnterpriseLoc.id) : ingredients
      );
      const savedTxRows = await saveTransaction(
        updated.totalAmount,
        itemsWithHpp,
        updated.tableNumber,
        method,
        {
          orderId: updated.id,
          orderNumber: updated.orderNumber,
          orderChannel: updated.orderChannel,
          paymentFlow: 'pay_later',
          paymentStatus: 'paid',
          kitchenStatus: updated.kitchenStatus,
          outletName: updated.outlet || resolvedOutletLabel,
          locationId: activeLocationId || null,
          cashierId: updated.cashierId,
          cashierName: updated.cashierName,
          revisionHistory: updated.revisionHistory
        }
      );
      if (Array.isArray(savedTxRows) && savedTxRows.length > 0) {
        const nextTxList = [savedTxRows[0], ...transactions];
        setTransactions(nextTxList);
        const rebuiltDaily = buildDailySalesHistory({
          transactions: nextTxList,
          products: scopedProducts,
          ingredients:
            selectedTopEnterpriseLoc
              ? mapLocationStocksToIngredients(selectedTopEnterpriseLoc.id)
              : ingredients,
          seasonalEvents,
          persistedDailyRows: dailySalesRows,
          businessType
        });
        syncDailySalesHistoryEntries(rebuiltDaily.flatRows, resolvedOutletLabel);
      }
    } else {
      const simOffline = isEffectiveOffline();
      const simTx = {
        id: simOffline ? `OFFLINE-SIM-BILL-${Date.now()}` : `SIM-TX-BILL-${Date.now()}`,
        order_id: updated.id,
        order_number: updated.orderNumber,
        total_amount: updated.totalAmount,
        items: updated.items,
        table_number: updated.tableNumber,
        payment_method: method,
        order_channel: updated.orderChannel,
        payment_flow: 'pay_later',
        payment_status: 'paid',
        kitchen_status: updated.kitchenStatus,
        outlet_name: updated.outlet || resolvedOutletLabel,
        location_id: activeLocationId || null,
        cashier_id: updated.cashierId,
        cashier_name: updated.cashierName,
        created_at: new Date().toISOString(),
        ...(simOffline ? { _offlinePending: true } : {})
      };
      if (simOffline) {
        enqueueOfflineOperation('SIM-OFFLINE', {
          type: 'CREATE_TRANSACTION',
          payload: {
            totalAmount: updated.totalAmount,
            tableNumber: updated.tableNumber,
            paymentMethod: method
          },
          previewRow: simTx
        });
        showToast({
          title: 'Pelunasan Disimpan Lokal (Mode Offline)',
          message: `${updated.orderNumber} masuk antrean lokal dan otomatis naik ke cloud saat online.`,
          variant: 'warning'
        });
      }
      setTransactions((prev) => [simTx, ...prev]);
    }
    syncTableOnBillSettled(updated);
  };

  const handleChangePaymentMethod = async ({ transaction = null, order = null, toMethod, reason = '' }) => {
    const normalizedTo = normalizePaymentMethodKey(toMethod);

    // Cari pasangan transaksi <-> order agar keduanya tetap sinkron tanpa menggandakan nominal
    let matchedTx = transaction;
    let matchedOrder = order;

    if (!matchedOrder && matchedTx) {
      matchedOrder =
        orders.find((o) => {
          if (matchedTx.order_id && String(o.id) === String(matchedTx.order_id)) return true;
          if (matchedTx.order_number && o.orderNumber === matchedTx.order_number) return true;
          const txTime = new Date(matchedTx.created_at || 0).getTime();
          const ordTime = new Date(o.createdAt || 0).getTime();
          return (
            Number(o.totalAmount || 0) === Number(matchedTx.total_amount || 0) &&
            (o.tableNumber || '') === (matchedTx.table_number || '') &&
            Math.abs(txTime - ordTime) <= 120000
          );
        }) || null;
    }

    if (!matchedTx && matchedOrder) {
      matchedTx =
        transactions.find((tx) => {
          if (tx.order_id && String(tx.order_id) === String(matchedOrder.id)) return true;
          if (tx.order_number && tx.order_number === matchedOrder.orderNumber) return true;
          const txTime = new Date(tx.created_at || 0).getTime();
          const ordTime = new Date(matchedOrder.createdAt || 0).getTime();
          return (
            Number(tx.total_amount || 0) === Number(matchedOrder.totalAmount || 0) &&
            (tx.table_number || '') === (matchedOrder.tableNumber || '') &&
            Math.abs(txTime - ordTime) <= 120000
          );
        }) || null;
    }

    const normalizedFrom = normalizePaymentMethodKey(
      matchedTx?.payment_method || matchedOrder?.paymentMethod || 'cash'
    );
    if (normalizedFrom === normalizedTo) {
      return { success: false };
    }

    const fromLabel = formatPaymentMethodLabel(normalizedFrom);
    const toLabel = formatPaymentMethodLabel(normalizedTo);
    const amount = Number(matchedTx?.total_amount ?? matchedOrder?.totalAmount ?? 0);
    const operatorName = currentOperator?.name || 'Kasir Aktif';
    const operatorRole = currentOperator?.role || userRole || 'kasir';
    const cleanReason =
      String(reason || '').trim() ||
      `Pelanggan mengganti metode pembayaran dari ${fromLabel} ke ${toLabel}`;

    const serviceRes = await updateTransactionPaymentMethod({
      transactionId: matchedTx?.id || null,
      fromMethod: normalizedFrom,
      toMethod: normalizedTo,
      reason: cleanReason,
      operatorName,
      operatorRole,
      existingMeta: matchedTx || {}
    });

    let updatedTransaction = null;
    if (matchedTx) {
      updatedTransaction = {
        ...matchedTx,
        ...serviceRes.updatedMeta,
        payment_method: normalizedTo
      };
      setTransactions((prev) =>
        prev.map((tx) => (String(tx.id) === String(matchedTx.id) ? updatedTransaction : tx))
      );
    }

    let updatedOrder = null;
    if (matchedOrder) {
      const prevPmHistory = Array.isArray(matchedOrder.paymentMethodHistory)
        ? matchedOrder.paymentMethodHistory
        : [];
      const prevRevHistory = Array.isArray(matchedOrder.revisionHistory)
        ? matchedOrder.revisionHistory
        : [];
      const revisionEntry = {
        id: serviceRes.historyEntry.id,
        summary: `Ganti Metode: ${fromLabel} → ${toLabel}`,
        reason: cleanReason,
        operatorName,
        createdAt: serviceRes.historyEntry.changedAt
      };
      updatedOrder = {
        ...matchedOrder,
        paymentMethod: normalizedTo,
        originalPaymentMethod: matchedOrder.originalPaymentMethod || normalizedFrom,
        paymentMethodHistory: [serviceRes.historyEntry, ...prevPmHistory],
        revisionHistory: [revisionEntry, ...prevRevHistory],
        updatedAt: serviceRes.historyEntry.changedAt
      };
      setOrders((prev) => prev.map((o) => (o.id === matchedOrder.id ? updatedOrder : o)));
      if (!isSimulationMode) {
        await updateOrderRecord(updatedOrder);
      }
    }

    const entityLabel =
      matchedOrder?.orderNumber ||
      (matchedTx?.id ? `#${String(matchedTx.id).slice(-6)}` : 'Transaksi');

    await handleRecordAudit({
      actionType: 'Payment Method Changed',
      entityType: 'transaction',
      entityId: String(matchedTx?.id || matchedOrder?.id || ''),
      entityName: `Rekonsiliasi Bayar ${entityLabel}`,
      beforeValue: fromLabel,
      afterValue: toLabel,
      deltaLabel: `${fromLabel} → ${toLabel} (Rp ${amount.toLocaleString('id-ID')})`,
      reason: cleanReason
    });

    showToast({
      title: `Metode bayar diperbarui ke ${toLabel}`,
      message: `Rp ${amount.toLocaleString('id-ID')} dipindahkan dari rekap ${fromLabel} ke ${toLabel} tanpa nominal ganda.`,
      variant: 'success'
    });

    return {
      success: true,
      updatedTransaction,
      updatedOrder
    };
  };

  const handleReceiveClosedKitchenDemo = () => {
    if (!products || products.length === 0) return;
    const sampleItem = products[0];
    handlePlaceWorkflowOrder({
      items: [{ ...sampleItem, qty: 1, note: 'Online Order' }],
      orderChannel: 'online_closed_kitchen',
      paymentFlow: 'pay_first',
      paymentMethod: 'qris',
      tableNumber: 'Online / Grab-GoFood',
      isClosedKitchenOrder: true
    });
  };

  // Komponen Tampilan Pengunci Fitur saat berada di Paket Starter
  const renderStarterLockedFeature = (featureTitle, featureDesc, highlights) => (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
      className="bg-white border border-zinc-200 rounded-2xl p-8 md:p-12 shadow-sm max-w-3xl mx-auto my-8 text-center space-y-6"
    >
      <div className="w-14 h-14 rounded-2xl bg-[#FEF3C7] border border-[#FDE68A] text-[#B45309] flex items-center justify-center mx-auto">
        <Lock size={26} />
      </div>
      <div className="space-y-2">
        <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-[0.16em] px-3.5 py-1 rounded-full bg-[#141414] text-[#F59E0B]">
          <ShieldCheck size={13} /> Fitur Paket Pro & Enterprise
        </span>
        <h2 className="text-2xl md:text-3xl font-extrabold text-[#141414] tracking-tight pt-1">
          {featureTitle}
        </h2>
        <p className="text-xs md:text-sm text-[#52525B] font-medium max-w-xl mx-auto leading-relaxed">
          {featureDesc}
        </p>
      </div>

      <div className="bg-[#FAFAFA] border border-zinc-200 rounded-2xl p-6 text-left max-w-lg mx-auto space-y-3">
        <p className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[#52525B]">
          Keunggulan yang Akan Terbuka:
        </p>
        {highlights.map((h, i) => (
          <div key={i} className="flex items-start gap-2.5 text-xs font-semibold text-[#141414]">
            <div className="w-5 h-5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center shrink-0 mt-0.5">
              <Check size={12} />
            </div>
            <span>{h}</span>
          </div>
        ))}
      </div>

      {isSimulationMode ? (
        <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
          <button
            onClick={() => setSubscriptionPlan('pro')}
            className="w-full sm:w-auto px-7 py-3.5 rounded-xl bg-[#F59E0B] hover:bg-[#D97706] text-[#141414] font-bold text-xs shadow-sm cursor-pointer active:scale-95 transition-all"
          >
            Coba Simulasi Paket Pro (Rp199.000/bln)
          </button>
          <button
            onClick={() => setSubscriptionPlan('enterprise')}
            className="w-full sm:w-auto px-6 py-3.5 rounded-xl bg-[#141414] hover:bg-zinc-800 text-white font-bold text-xs cursor-pointer active:scale-95 transition-all"
          >
            Coba Simulasi Paket Enterprise (Multi-Outlet)
          </button>
        </div>
      ) : (
        <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-2.5">
          <span className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#FEF3C7] border border-[#FDE68A] text-[#B45309] text-xs font-bold">
            <Lock size={14} /> Akun perusahaan Anda terdaftar pada Paket Starter
          </span>
          {userRole === 'superadmin' && (
            <button
              type="button"
              onClick={() => setIsBillingModalOpen(true)}
              className="px-5 py-2.5 rounded-xl bg-[#141414] hover:bg-zinc-800 text-[#F59E0B] font-extrabold text-xs cursor-pointer active:scale-95 transition-all"
            >
              Upgrade ke Pro / Enterprise
            </button>
          )}
        </div>
      )}
    </motion.div>
  );

  // Kode tetap untuk QR Self-Order Meja 04 agar poster cetak langsung terhubung di laptop mana saja
  const qrBoothRoomCode = 'STOCKO04';
  const qrBoothStoreName = isSimulationMode
    ? 'Stocko Demo Store'
    : workspaceBusinessName || merchantSettings?.businessName || activeOutlet || 'Stocko';
  const qrBoothIngredients = selectedTopEnterpriseLoc
    ? mapLocationStocksToIngredients(selectedTopEnterpriseLoc.id)
    : ingredients;

  // Simpan handler terbaru di ref agar channel Realtime QR Booth tidak putus-sambung saat state berubah
  useEffect(() => {
    qrOrderHandlerRef.current = async (guestPayload) => {
      const incomingItems = Array.isArray(guestPayload?.items) ? guestPayload.items : [];
      if (incomingItems.length === 0) return null;

      // Re-hidrasi resep & productMode asli dari katalog toko di sisi Host agar potong stok BOM & FEFO tetap presisi
      const hydratedItems = incomingItems.map((gItem) => {
        const matched = (scopedProducts || []).find(
          (p) => String(p.id) === String(gItem.id)
        );
        return {
          ...(matched || {}),
          ...gItem,
          id: matched?.id ?? gItem.id,
          name: matched?.name || gItem.name,
          category: matched?.category || gItem.category || 'Menu',
          recipe: Array.isArray(matched?.recipe) ? matched.recipe : [],
          productMode: matched?.productMode || (businessType === 'retail' ? 'retail' : 'fnb'),
          price: Number(gItem.price) || Number(matched?.price) || 0,
          qty: Math.max(1, Number(gItem.qty) || 1)
        };
      });

      const flow = merchantSettings?.paymentFlow || 'pay_first';
      const tableLabel = String(guestPayload?.tableLabel || 'Meja Booth').trim() || 'Meja Booth';
      const customerName = String(guestPayload?.customerName || '').trim();

      const placedOrder = await handlePlaceWorkflowOrder({
        items: hydratedItems,
        orderChannel: 'dine_in',
        paymentFlow: flow,
        paymentMethod: flow === 'pay_later' ? 'open_bill' : 'qris',
        tableNumber: tableLabel,
        customerName,
        isSelfOrder: true
      });

      showToast({
        title: `Pesanan QR Baru • ${tableLabel}`,
        message: `${customerName ? `${customerName} memesan ` : ''}${hydratedItems.reduce(
          (s, it) => s + Number(it.qty || 1),
          0
        )} item via QR Meja. Stok bahan otomatis terpotong!`,
        variant: 'success'
      });

      return placedOrder;
    };
  });

  // Aktifkan Host Realtime QR Self-Order Publik selama aplikasi dashboard berjalan (di semua tab)
  useEffect(() => {
    if (currentView !== 'app' || !qrBoothRoomCode) return undefined;
    const host = createQrOrderHost(qrBoothRoomCode, {
      onIncomingOrder: (payload) => qrOrderHandlerRef.current?.(payload)
    });
    qrOrderHostRef.current = host;
    return () => {
      host.destroy();
      if (qrOrderHostRef.current === host) {
        qrOrderHostRef.current = null;
      }
    };
  }, [currentView, qrBoothRoomCode]);

  // Publikasikan katalog menu & ketersediaan stok terbaru secara otomatis ke HP pengunjung QR
  useEffect(() => {
    if (currentView !== 'app' || !qrOrderHostRef.current) return;
    const snapshot = buildLightQrCatalogSnapshot({
      storeName: qrBoothStoreName,
      paymentFlow: merchantSettings?.paymentFlow || 'pay_first',
      businessType,
      isStarter: subscriptionPlan === 'starter',
      products: scopedProducts,
      ingredients: qrBoothIngredients,
      tables,
      addonConfig
    });
    qrOrderHostRef.current.publishCatalog(snapshot);
    qrOrderHostRef.current.syncProductImages?.(scopedProducts);
  }, [
    currentView,
    qrBoothRoomCode,
    qrBoothStoreName,
    merchantSettings?.paymentFlow,
    businessType,
    subscriptionPlan,
    scopedProducts,
    qrBoothIngredients,
    tables,
    addonConfig
  ]);

  const renderCurrentView = () => {
    switch (currentView) {
      case 'landing':
        return (
          <motion.div
            key="landing"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
            className="w-full min-h-screen"
          >
            <LandingPage
              onOpenApp={() => handleRequestSimulation(null)}
              onOpenRegister={() => setCurrentView('register')}
              onOpenLogin={() => setCurrentView('login')}
              onSelectPlan={(planId) => {
                setSubscriptionPlan(planId);
                setCurrentView('register');
              }}
              onSimulatePlan={(planId) => {
                handleRequestSimulation(planId);
              }}
            />
          </motion.div>
        );

      case 'register':
        return (
          <motion.div
            key="register"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
            className="w-full min-h-screen"
          >
            <Register
              onBack={() => setCurrentView('landing')}
              onOpenLogin={() => {
                setAuthNotice('');
                setCurrentView('login');
              }}
              initialPlan={subscriptionPlan}
              onPlanChange={setSubscriptionPlan}
              onCompleteRegistration={async ({
                companyId: registeredCompanyId,
                subscriptionPlan: chosenPlan,
                preferredPlan,
                billingCycle: chosenBillingCycle,
                subscription: initialSub,
                invoices: initialInvoices,
                businessType: chosenBusinessType,
                fnbServiceMode: chosenFnbServiceMode,
                paymentFlow: chosenPaymentFlow,
                paymentMethod: chosenPaymentMethod,
                businessName: registeredBusinessName,
                username,
                email,
                user
              }) => {
                clearOperationalLocalCaches({ preserveMerchantSettings: true });
                clearEmployeeLocalCaches();
                resetWorkspaceState();
                setIsSimulationMode(false);
                starterShowcaseAppliedRef.current = false;
                if (registeredBusinessName) {
                  setWorkspaceBusinessName(registeredBusinessName);
                }
                if (registeredCompanyId) {
                  setActiveCompanyId(registeredCompanyId);
                  setActiveCompanyIdState(registeredCompanyId);
                }
                const resolvedTrialSub =
                  initialSub ||
                  (
                    await fetchOrInitCompanySubscription({
                      companyId: registeredCompanyId || user?.id,
                      preferredPlan: preferredPlan || chosenPlan || 'pro',
                      billingCycle: chosenBillingCycle || 'monthly',
                      paymentMethod: chosenPaymentMethod || 'qris',
                      isSimulationMode: false
                    })
                  )?.subscription ||
                  buildSimulationSubscriptionPreset('trial_14', chosenPlan || 'pro');
                setSubscriptionRecord(resolvedTrialSub);
                setSubscriptionInvoices(Array.isArray(initialInvoices) ? initialInvoices : []);
                const trialState = evaluateSubscriptionState(resolvedTrialSub);
                setSubscriptionPlan(trialState?.effectivePlanId || chosenPlan || 'pro');
                const isRetailChoice = (chosenBusinessType || 'fnb') === 'retail';
                const resolvedFnbMode = !isRetailChoice
                  ? chosenFnbServiceMode || 'dine_in_take_away'
                  : 'dine_in_take_away';
                setMerchantSettings((prev) => ({
                  ...prev,
                  businessType: chosenBusinessType || 'fnb',
                  fnbServiceMode: resolvedFnbMode,
                  defaultOrderChannel:
                    isRetailChoice ||
                    ((chosenBusinessType || 'fnb') === 'fnb' && resolvedFnbMode === 'take_away_only')
                      ? 'take_away'
                      : 'dine_in',
                  paymentFlow: isRetailChoice ? 'pay_first' : chosenPaymentFlow || 'pay_first'
                }));
                setUserRole('superadmin');
                setActiveTab('pos');
                setCurrentOperator({
                  id: user?.id || 'OWNER-NEW',
                  name: username || 'Admin',
                  email: email || user?.email || '',
                  role: 'superadmin',
                  outlet: 'Cabang Utama',
                  shiftActive: true,
                  isAuthenticatedEmployee: false
                });
                const staffRes = await fetchStaffProfiles();
                setStaffProfiles(
                  staffRes?.success && Array.isArray(staffRes.data) ? staffRes.data : []
                );
                setCurrentView('app');
              }}
            />
          </motion.div>
        );

      case 'login':
        return (
          <motion.div
            key="login"
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -15 }}
            transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
            className="w-full min-h-screen"
          >
            <Login
              onBack={() => {
                setAuthNotice('');
                setCurrentView('landing');
              }}
              onOpenRegister={() => {
                setAuthNotice('');
                setCurrentView('register');
              }}
              onPrepareLoginRole={(role) => {
                expectedLoginRoleRef.current = role;
                setAuthNotice('');
                try {
                  window.sessionStorage.removeItem('stocko_registration_active');
                } catch {
                  // Abaikan
                }
              }}
              onLoginSuccess={async () => {
                setAuthNotice('');
                setIsSimulationMode(false);
                try {
                  window.sessionStorage.removeItem('stocko_registration_active');
                } catch {
                  // Abaikan
                }
                if (expectedLoginRoleRef.current) {
                  setActiveTab(
                    getDefaultTabForRole(expectedLoginRoleRef.current, { businessType })
                  );
                }
                setCurrentView('app');
                const { data: sessionData } = await supabase.auth.getSession();
                const signedUser = sessionData?.session?.user;
                if (signedUser && activeAuthUserIdRef.current !== signedUser.id) {
                  activeAuthUserIdRef.current = signedUser.id;
                  await checkUserRole(signedUser);
                }
              }}
              externalError={authNotice}
            />
          </motion.div>
        );

      case 'app':
      default: {
        const effectiveActiveTab = canRoleAccessTab(userRole, activeTab, {
          businessType,
          fnbServiceMode: merchantSettings?.fnbServiceMode || 'dine_in_take_away',
          subscriptionPlan,
          locationType: activeLocationType
        })
          ? activeTab
          : getDefaultTabForRole(userRole, { businessType, subscriptionPlan });

        const isSidebarCollapsed = sidebarPreference !== 'expanded';
        const isPosFullWorkspace = effectiveActiveTab === 'pos';

        const handleExitAppSession = async () => {
          if (activeSessionIdRef.current) {
            await recordEmployeeSessionEvent({
              sessionId: activeSessionIdRef.current,
              eventType: 'logout'
            });
            activeSessionIdRef.current = null;
          }
          await supabase.auth.signOut();
          activeAuthUserIdRef.current = null;
          setActiveCompanyId(null);
          setActiveCompanyIdState(null);
          setSubscriptionPlan('pro');
          setSubscriptionRecord(buildSimulationSubscriptionPreset('trial_14', 'pro'));
          setSubscriptionInvoices([]);
          setIsBillingModalOpen(false);
          setSimulatedOfflineMode(false);
          clearOfflineQueue('SIM-OFFLINE');
          setEnterpriseLocations([]);
          setBranchPrices({});
          setLocationStocks([]);
          setStockTransfers([]);
          setIsSimulationMode(false);
          starterShowcaseAppliedRef.current = false;
          resetWorkspaceState();
          setUserRole('superadmin');
          setCurrentView('landing');
          setActiveTab('pos');
        };

        // HARD LOCK: Jika masa uji coba 14 hari atau paket langganan habis, kunci seluruh operasional
        if (subscriptionState.isLocked) {
          return (
            <motion.div
              key="app-subscription-locked"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.25 }}
              className="w-full"
            >
              <SubscriptionExpiredGate
                subscriptionState={subscriptionState}
                invoices={subscriptionInvoices}
                userRole={userRole}
                businessName={
                  isSimulationMode
                    ? 'Stocko Demo Store'
                    : workspaceBusinessName || currentOperator?.outlet || 'Usaha Anda'
                }
                isSimulationMode={isSimulationMode}
                onCreateInvoice={handleCreateSubscriptionInvoice}
                onConfirmPayment={handleConfirmSubscriptionPayment}
                onRefreshSubscription={
                  !isSimulationMode ? handleRefreshLiveSubscription : undefined
                }
                onLogout={handleExitAppSession}
                onSwitchRole={isSimulationMode ? handleSwitchSimulationRole : undefined}
                onResetSimulationTrial={
                  isSimulationMode
                    ? () => handleSelectSimulationSubscriptionPreset('trial_14')
                    : undefined
                }
              />
            </motion.div>
          );
        }

        return (
          <motion.div
            key="app"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
            className="w-full"
          >
            <div
              className={`min-h-[100dvh] w-full overflow-x-clip bg-[#FAFAFA] text-[#141414] font-sans flex flex-col lg:flex-row relative selection:bg-[#F59E0B] selection:text-[#141414] ${
                isPosFullWorkspace ? 'md:h-[100dvh] md:max-h-[100dvh] md:overflow-hidden' : ''
              }`}
            >
              {/* Navbar Samping */}
              <DashboardNavbar
                activeTab={effectiveActiveTab}
                setActiveTab={handleChangeTab}
                alertCount={alertCount}
                lowStockCount={lowStockCount}
                retailLowStockCount={retailLowStockCount}
                waitlistCount={waitlist.filter((w) => w.status === 'waiting').length}
                businessType={businessType}
                fnbServiceMode={merchantSettings?.fnbServiceMode || 'dine_in_take_away'}
                userRole={userRole}
                operatorName={currentOperator?.name || ''}
                isSimulationMode={isSimulationMode}
                canSwitchRole={isSimulationMode}
                onSwitchRole={isSimulationMode ? handleSwitchSimulationRole : undefined}
                subscriptionPlan={subscriptionPlan}
                setSubscriptionPlan={isSimulationMode ? handleChangeSubscriptionPlan : undefined}
                subscriptionState={subscriptionState}
                onOpenBillingModal={
                  userRole === 'superadmin' ? () => setIsBillingModalOpen(true) : undefined
                }
                isOffline={isOffline}
                offlinePendingCount={offlinePendingCount}
                onToggleSimulatedOffline={
                  isSimulationMode ? handleToggleSimulatedOffline : undefined
                }
                activeLocationType={
                  subscriptionPlan === 'enterprise' && userRole === 'superadmin'
                    ? selectedTopEnterpriseLoc?.type || activeLocationType
                    : activeLocationType
                }
                unreadSelfOrderCount={unreadSelfOrders.length}
                enterpriseLocations={enterpriseLocations}
                activeLocationId={activeLocationId}
                activeOutlet={activeOutlet}
                onAdminSelectOutlet={handleAdminSelectOutlet}
                onOpenBranchModal={() => setIsTopBranchModalOpen(true)}
                onSelectEnterpriseLocation={
                  isSimulationMode ? handleSelectEnterpriseLocation : undefined
                }
                enterprisePendingCount={
                  userRole === 'stocker'
                    ? activeLocationType === 'outlet'
                      ? stockTransfers.filter(
                          (t) => t.status === 'in_transit' && t.toLocationId === activeLocationId
                        ).length
                      : stockTransfers.filter((t) => t.status === 'discrepancy_pending').length
                    : stockTransfers.filter(
                        (t) =>
                          t.status === 'in_transit' || t.status === 'discrepancy_pending'
                      ).length
                }
                isCollapsed={isSidebarCollapsed}
                onToggleCollapse={() =>
                  setSidebarPreference(isSidebarCollapsed ? 'expanded' : 'collapsed')
                }
                onBackToLanding={handleExitAppSession}
              />

              {/* Konten Utama */}
              <main
                className={`flex-1 min-w-0 w-full transition-all duration-200 ${
                  activeTab === 'self-order' && subscriptionPlan !== 'starter'
                    ? 'min-h-screen p-0 ml-0'
                    : isPosFullWorkspace
                    ? `min-h-[100dvh] md:min-h-0 md:h-[100dvh] md:max-h-[100dvh] md:overflow-hidden pt-16 lg:pt-0 ${
                        isSidebarCollapsed ? 'lg:ml-[76px]' : 'lg:ml-64'
                      }`
                    : `min-h-screen p-3.5 sm:p-5 md:p-6 lg:p-7 xl:p-8 pt-20 lg:pt-7 ${
                        isSidebarCollapsed ? 'lg:ml-[76px]' : 'lg:ml-64'
                      }`
                }`}
              >
                <div
                  className={
                    isPosFullWorkspace
                      ? 'w-full min-w-0 md:h-full md:flex md:flex-col'
                      : 'max-w-7xl mx-auto w-full min-w-0 space-y-6'
                  }
                >
                  {/* BANNER MODE OFFLINE & ANTREAN SINKRONISASI CLOUD */}
                  {!(activeTab === 'self-order') && (
                    <OfflineStatusBanner
                      isOffline={isOffline}
                      isSimulatedOffline={isSimulatedOffline}
                      pendingCount={offlinePendingCount}
                      queueSummary={offlineQueueSummary}
                      isSyncing={isSyncingOffline}
                      isPosFullWorkspace={isPosFullWorkspace}
                      onSyncNow={() => handleSyncOfflineQueue({ notifyIfEmpty: true })}
                      onToggleSimulatedOffline={
                        isSimulationMode ? handleToggleSimulatedOffline : undefined
                      }
                    />
                  )}

                  {/* BANNER UJI COBA 14 HARI / PENGINGAT MASA AKTIF LANGGANAN (KHUSUS OWNER) */}
                  {!(activeTab === 'self-order') && (
                    <SubscriptionBanner
                      subscriptionState={subscriptionState}
                      userRole={userRole}
                      isSimulationMode={isSimulationMode}
                      isPosFullWorkspace={isPosFullWorkspace}
                      onOpenBillingModal={() => setIsBillingModalOpen(true)}
                      onSelectSimulationPreset={
                        isSimulationMode ? handleSelectSimulationSubscriptionPreset : undefined
                      }
                    />
                  )}
                  {/* CONTEXT PILL: SELALU TERLIHAT SAAT ADMIN BERADA DI MODE GUDANG PUSAT */}
                  {subscriptionPlan === 'enterprise' &&
                    userRole === 'superadmin' &&
                    selectedTopEnterpriseLoc?.type === 'warehouse' && (
                      <motion.div
                        initial={{ opacity: 0, y: -6 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.2 }}
                        className="mb-4 bg-amber-50 border border-amber-200 rounded-2xl px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                      >
                        <div className="flex items-center gap-2 text-xs text-amber-950 font-medium">
                          <span className="font-mono text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-md bg-[#141414] text-[#F59E0B] shrink-0">
                            Mode Gudang Pusat
                          </span>
                          <span>
                            Belanja &amp; stok di sini tercatat sebagai <strong>Cost Center Gudang Pusat</strong>, bukan cabang outlet.
                          </span>
                        </div>
                        {(() => {
                          const firstOutlet = enterpriseLocations.find((l) => l.type === 'outlet');
                          if (firstOutlet) {
                            return (
                              <button
                                type="button"
                                onClick={() => handleAdminSelectOutlet(firstOutlet.name)}
                                className="px-3 py-1.5 rounded-xl bg-white hover:bg-[#141414] hover:text-[#F59E0B] border border-amber-300 text-[#141414] text-[11px] font-extrabold cursor-pointer transition-colors shrink-0"
                              >
                                Pindah ke {firstOutlet.name} →
                              </button>
                            );
                          }
                          return (
                            <button
                              type="button"
                              onClick={() => setIsTopBranchModalOpen(true)}
                              className="px-3 py-1.5 rounded-xl bg-[#F59E0B] hover:bg-[#D97706] text-[#141414] text-[11px] font-extrabold cursor-pointer transition-colors shrink-0"
                            >
                              + Buat Cabang Pertama
                            </button>
                          );
                        })()}
                      </motion.div>
                    )}

                  {/* PROMPT KARYAWAN BELUM DITEMPATKAN KE CABANG (HASIL FORM REGISTER ENTERPRISE) */}
                  {subscriptionPlan === 'enterprise' &&
                    userRole === 'superadmin' &&
                    !dismissedUnassignedBanner &&
                    unassignedEnterpriseStaff.length > 0 && (() => {
                      const targetOutlet =
                        enterpriseLocations.find(
                          (l) => l.type === 'outlet' && l.name === activeOutlet
                        ) || enterpriseLocations.find((l) => l.type === 'outlet');
                      if (!targetOutlet) return null;
                      return (
                        <motion.div
                          initial={{ opacity: 0, y: -6 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ duration: 0.22 }}
                          className="mb-4 bg-white border border-amber-300 rounded-2xl px-4 py-3.5 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-3"
                        >
                          <div className="flex items-start sm:items-center gap-3 min-w-0">
                            <div className="w-9 h-9 rounded-xl bg-[#FEF3C7] border border-[#FDE68A] text-[#B45309] flex items-center justify-center shrink-0">
                              <Store size={16} />
                            </div>
                            <div className="min-w-0">
                              <p className="text-xs font-extrabold text-[#141414]">
                                Ada {unassignedEnterpriseStaff.length} karyawan yang belum ditempatkan ke cabang.
                              </p>
                              <p className="text-[11px] text-[#52525B] font-medium mt-0.5">
                                Tugaskan ke <strong>{targetOutlet.name}</strong> sekarang agar muncul di jadwal &amp; filter cabang tersebut?
                              </p>
                            </div>
                          </div>
                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            <button
                              type="button"
                              disabled={isAssigningUnassignedStaff}
                              onClick={() => handleAssignAllUnassignedStaff(targetOutlet)}
                              className="min-h-[36px] px-3.5 py-1.5 rounded-xl bg-[#F59E0B] hover:bg-[#D97706] text-[#141414] text-xs font-extrabold cursor-pointer transition-colors disabled:opacity-50"
                            >
                              {isAssigningUnassignedStaff ? 'Menugaskan...' : 'Tugaskan Semua'}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setShowUnassignedEmployeesFilter(true);
                                setActiveTab('employees');
                              }}
                              className="min-h-[36px] px-3.5 py-1.5 rounded-xl bg-[#FAFAFA] hover:bg-zinc-100 border border-zinc-200 text-[#141414] text-xs font-bold cursor-pointer transition-colors"
                            >
                              Atur Manual
                            </button>
                            <button
                              type="button"
                              onClick={() => setDismissedUnassignedBanner(true)}
                              aria-label="Tutup pengingat penempatan karyawan"
                              className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 hover:bg-zinc-100 cursor-pointer"
                            >
                              <X size={14} />
                            </button>
                          </div>
                        </motion.div>
                      );
                    })()}

                  {/* PENGINGAT JADWAL MUSIMAN / HARI BESAR (KHUSUS PEMILIK / SUPERADMIN) */}
                  {!dismissedReminderBanner &&
                    activeHolidayReminders.length > 0 &&
                    userRole === 'superadmin' &&
                    activeTab !== 'self-order' &&
                    subscriptionPlan !== 'starter' && (() => {
                      const topReminder = activeHolidayReminders[0];
                      return (
                        <div
                          className={`bg-white border-2 border-[#F59E0B] rounded-2xl px-4 sm:px-5 py-3.5 flex flex-col xl:flex-row xl:items-center justify-between gap-3 shadow-sm ${
                            isPosFullWorkspace ? 'mx-4 mt-3 shrink-0' : ''
                          }`}
                        >
                          <div className="flex items-start gap-3 min-w-0 flex-1">
                            <div className="w-10 h-10 rounded-xl bg-[#FEF3C7] border border-[#FDE68A] text-[#B45309] flex items-center justify-center shrink-0">
                              <CalendarClock size={20} />
                            </div>
                            <div className="space-y-1 min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-mono text-[10px] font-extrabold uppercase px-2.5 py-0.5 rounded-full bg-[#F59E0B] text-[#141414] whitespace-nowrap">
                                  {topReminder.countdownBadge} Menuju Hari H
                                </span>
                                <span className="text-xs sm:text-sm font-extrabold text-[#141414]">
                                  Pengingat Hari Besar: {topReminder.name} ({topReminder.startDate})
                                </span>
                              </div>
                              <p className="text-xs font-semibold text-[#78350F]">
                                Segera perbarui daftar harga bahan &amp; siapkan stok tambahan sebelum pemasok tutup.{' '}
                                <span className="font-medium text-[#52525B]">
                                  (Mengacu pada catatan penjualan periode sebelumnya.)
                                </span>
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0 flex-wrap sm:flex-nowrap">
                            <button
                              type="button"
                              onClick={() => setSelectedReminderEvent(topReminder)}
                              className="px-3.5 py-2 rounded-xl bg-[#FAFAFA] hover:bg-zinc-100 border border-[#E5E5E5] text-[#141414] text-[11px] font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
                            >
                              <History size={13} className="text-[#D97706]" />
                              Lihat Tahun Lalu
                            </button>
                            {activeTab !== 'inventory' && (
                              <button
                                type="button"
                                onClick={() => setActiveTab('inventory')}
                                className="px-4 py-2 rounded-xl bg-[#F59E0B] hover:bg-[#D97706] text-[#141414] text-[11px] font-extrabold inline-flex items-center gap-1.5 cursor-pointer shadow-sm transition-colors whitespace-nowrap"
                              >
                                Cek Harga Bahan <ArrowRight size={13} />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setDismissedReminderBanner(true)}
                              aria-label="Tutup banner pengingat hari besar"
                              className="w-8 h-8 rounded-lg hover:bg-zinc-100 text-zinc-400 hover:text-[#141414] flex items-center justify-center cursor-pointer transition-colors shrink-0"
                            >
                              <X size={15} />
                            </button>
                          </div>
                        </div>
                      );
                    })()}

                  {/* PERINGATAN PRODUK RITEL MENIPIS (PEMILIK & STOCKER) */}
                  {businessType === 'retail' &&
                    retailLowStockProducts.length > 0 &&
                    (userRole === 'superadmin' || userRole === 'stocker') &&
                    activeTab !== 'self-order' &&
                    subscriptionPlan !== 'starter' && (
                      <div className="bg-[#FEF3C7] border border-[#FDE68A] rounded-2xl px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex items-start sm:items-center gap-3">
                          <div className="w-9 h-9 rounded-xl bg-[#F59E0B] text-[#141414] flex items-center justify-center shrink-0">
                            <AlertTriangle size={18} />
                          </div>
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-xs font-extrabold text-[#141414]">
                                {retailLowStockProducts.length} Produk Toko Hampir Habis
                              </span>
                              <span className="text-[10px] font-bold bg-white text-[#B45309] border border-[#FDE68A] px-2 py-0.5 rounded-full">
                                Stok Menipis
                              </span>
                            </div>
                            <p className="text-[11px] text-[#78350F] font-medium mt-0.5">
                              {retailLowStockProducts
                                .slice(0, 3)
                                .map((p) => `${p.name} (${Number(p.stock ?? 0)} ${p.unit || 'pcs'})`)
                                .join(', ')}
                              {retailLowStockProducts.length > 3
                                ? ` dan ${retailLowStockProducts.length - 3} produk lainnya`
                                : ''}
                            </p>
                          </div>
                        </div>

                        {activeTab !== 'menu-management' && userRole !== 'stocker' && (
                          <button
                            onClick={() => setActiveTab('menu-management')}
                            className="px-4 py-2 rounded-xl bg-[#141414] hover:bg-zinc-800 text-[#F59E0B] text-[11px] font-bold flex items-center gap-1.5 shrink-0 cursor-pointer transition-all active:scale-95"
                          >
                            Tambah Stok Produk <ArrowRight size={13} />
                          </button>
                        )}
                      </div>
                    )}

                  {/* PERINGATAN KUOTA PORSI MENU (PAKET STARTER • PEMILIK & KASIR) */}
                  {subscriptionPlan === 'starter' &&
                    starterLowStockProducts.length > 0 &&
                    (userRole === 'superadmin' || userRole === 'kasir') && (
                      <div
                        className={`bg-[#FEF3C7] border border-[#FDE68A] rounded-2xl px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                          isPosFullWorkspace ? 'mx-4 mt-3 shrink-0' : ''
                        }`}
                      >
                        <div className="flex items-start sm:items-center gap-3">
                          <div className="w-9 h-9 rounded-xl bg-[#F59E0B] text-[#141414] flex items-center justify-center shrink-0">
                            <AlertTriangle size={18} />
                          </div>
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-xs font-extrabold text-[#141414]">
                                {starterLowStockProducts.length} Menu Hampir Habis atau Sudah Habis
                              </span>
                              <span className="text-[10px] font-bold bg-white text-[#B45309] border border-[#FDE68A] px-2 py-0.5 rounded-full">
                                Peringatan Kuota Menu
                              </span>
                            </div>
                            <p className="text-[11px] text-[#78350F] font-medium mt-0.5">
                              {starterLowStockProducts
                                .slice(0, 3)
                                .map((p) => {
                                  const qty = Math.max(0, Number(p.stock ?? 0));
                                  const unit = businessType === 'retail' || p.productMode === 'retail' ? (p.unit || 'pcs') : 'porsi';
                                  return qty <= 0 ? `${p.name} (Habis)` : `${p.name} (sisa ${qty} ${unit})`;
                                })
                                .join(', ')}
                              {starterLowStockProducts.length > 3
                                ? ` dan ${starterLowStockProducts.length - 3} menu lainnya`
                                : ''}
                            </p>
                          </div>
                        </div>

                        {(userRole === 'superadmin' || userRole === 'kasir') && activeTab !== 'menu-management' && (
                          <button
                            type="button"
                            onClick={() => setActiveTab('menu-management')}
                            className="px-4 py-2 rounded-xl bg-[#141414] hover:bg-zinc-800 text-[#F59E0B] text-[11px] font-bold flex items-center gap-1.5 shrink-0 cursor-pointer transition-all active:scale-95"
                          >
                            Tambah Stok Menu <ArrowRight size={13} />
                          </button>
                        )}
                      </div>
                    )}

                  {/* PERINGATAN BAHAN BAKU MENIPIS (KHUSUS PETUGAS GUDANG / STOCKER) */}
                  {lowStockIngredients.length > 0 &&
                    userRole === 'stocker' &&
                    activeTab !== 'self-order' &&
                    subscriptionPlan !== 'starter' && (
                      <div className="bg-[#FEF3C7] border border-[#FDE68A] rounded-2xl px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex items-start sm:items-center gap-3">
                          <div className="w-9 h-9 rounded-xl bg-[#F59E0B] text-[#141414] flex items-center justify-center shrink-0">
                            <AlertTriangle size={18} />
                          </div>
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-xs font-extrabold text-[#141414]">
                                {lowStockIngredients.length} Bahan Baku Sudah Hampir Habis
                              </span>
                              <span className="text-[10px] font-bold bg-white text-[#B45309] border border-[#FDE68A] px-2 py-0.5 rounded-full">
                                Perlu Belanja Ulang
                              </span>
                            </div>
                            <p className="text-[11px] text-[#78350F] font-medium mt-0.5">
                              {lowStockIngredients
                                .slice(0, 3)
                                .map((ing) => `${(ing.name || '').split(' | ')[0]} (${ing.stock} ${ing.unit})`)
                                .join(', ')}
                              {lowStockIngredients.length > 3
                                ? ` dan ${lowStockIngredients.length - 3} bahan lainnya`
                                : ''}
                            </p>
                          </div>
                        </div>

                        {activeTab !== (subscriptionPlan === 'enterprise' ? 'warehouse' : 'inventory') && (
                          <button
                            onClick={() =>
                              setActiveTab(subscriptionPlan === 'enterprise' ? 'warehouse' : 'inventory')
                            }
                            className="px-4 py-2 rounded-xl bg-[#141414] hover:bg-zinc-800 text-[#F59E0B] text-[11px] font-bold flex items-center gap-1.5 shrink-0 cursor-pointer transition-all active:scale-95"
                          >
                            Cek Gudang &amp; Tambah Stok <ArrowRight size={13} />
                          </button>
                        )}
                      </div>
                    )}

                  {/* PERINGATAN BAHAN HAMPIR KEDALUWARSA / EXPIRED (KHUSUS PETUGAS GUDANG / STOCKER) */}
                  {expiringIngredients.length > 0 &&
                    userRole === 'stocker' &&
                    activeTab !== 'self-order' &&
                    subscriptionPlan !== 'starter' && (
                      <div className="bg-red-50 border border-red-200 rounded-2xl px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex items-start sm:items-center gap-3">
                          <div className="w-9 h-9 rounded-xl bg-red-600 text-white flex items-center justify-center shrink-0">
                            <CalendarClock size={18} />
                          </div>
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-xs font-extrabold text-[#141414]">
                                {expiringIngredients.length} Bahan Baku Hampir atau Sudah Kedaluwarsa
                              </span>
                              <span className="text-[10px] font-bold bg-white text-red-700 border border-red-200 px-2 py-0.5 rounded-full">
                                Pakai Duluan / Tarik
                              </span>
                            </div>
                            <p className="text-[11px] text-red-800 font-medium mt-0.5">
                              {expiringIngredients
                                .slice(0, 3)
                                .map((ing) => `${(ing.name || '').split(' | ')[0]} (${ing.expiryDate || '-'})`)
                                .join(', ')}
                              {expiringIngredients.length > 3
                                ? ` dan ${expiringIngredients.length - 3} bahan lainnya`
                                : ''}
                            </p>
                          </div>
                        </div>

                        {activeTab !== 'alerts' && (
                          <button
                            onClick={() => setActiveTab('alerts')}
                            className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-[11px] font-bold flex items-center gap-1.5 shrink-0 cursor-pointer transition-all active:scale-95"
                          >
                            Lihat Peringatan Bahan <ArrowRight size={13} />
                          </button>
                        )}
                      </div>
                    )}

                  <Suspense fallback={<ModuleLoadingFallback label="Membuka modul..." />}>
                    <AnimatePresence mode="wait" onExitComplete={() => window.scrollTo(0, 0)}>
                      <motion.div
                        key={`${effectiveActiveTab}-${subscriptionPlan}`}
                        initial={{ opacity: 0, y: isPosFullWorkspace ? 0 : 12 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: isPosFullWorkspace ? 0 : -12 }}
                        transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
                        className={isPosFullWorkspace ? 'flex-1 min-h-0 md:flex md:flex-col' : undefined}
                      >
                      {effectiveActiveTab === 'pos' &&
                        canRoleAccessTab(userRole, 'pos', {
                          businessType,
                          fnbServiceMode: merchantSettings?.fnbServiceMode
                        }) &&
                        (subscriptionPlan === 'enterprise' &&
                        userRole === 'superadmin' &&
                        selectedTopEnterpriseLoc?.type === 'warehouse' ? (
                          <motion.div
                            initial={{ opacity: 0, y: 10 }}
                            animate={{ opacity: 1, y: 0 }}
                            className="bg-white border border-zinc-200 rounded-3xl p-8 max-w-xl mx-auto my-8 text-center space-y-4 shadow-sm"
                          >
                            <div className="w-12 h-12 rounded-2xl bg-[#141414] text-[#F59E0B] flex items-center justify-center mx-auto">
                              <Building2 size={22} />
                            </div>
                            <span className="inline-block font-mono text-[10px] font-bold uppercase tracking-wider bg-[#FEF3C7] text-[#B45309] border border-[#FDE68A] px-3 py-1 rounded-full">
                              Mode Gudang Pusat (Central Warehouse)
                            </span>
                            <h2 className="text-xl font-extrabold text-[#141414]">
                              Gudang Pusat Bukan Lokasi Transaksi Kasir
                            </h2>
                            <p className="text-xs sm:text-sm text-[#52525B] leading-relaxed">
                              Kasir (POS) hanya digunakan di <strong>Cabang Outlet</strong> agar stok dapur dan omzet penjualan tercatat tepat per cabang. Pilih cabang outlet Anda atau buat cabang baru untuk mulai berjualan.
                            </p>
                            <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5 pt-2">
                              {enterpriseLocations.find((l) => l.type === 'outlet') && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    const firstOutlet = enterpriseLocations.find(
                                      (l) => l.type === 'outlet'
                                    );
                                    if (firstOutlet) handleAdminSelectOutlet(firstOutlet.name);
                                  }}
                                  className="w-full sm:w-auto px-5 py-3 rounded-xl bg-[#F59E0B] hover:bg-[#D97706] text-[#141414] font-extrabold text-xs cursor-pointer transition-colors"
                                >
                                  Pindah ke {enterpriseLocations.find((l) => l.type === 'outlet')?.name}
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => setIsTopBranchModalOpen(true)}
                                className="w-full sm:w-auto px-5 py-3 rounded-xl bg-[#141414] hover:bg-zinc-800 text-[#F59E0B] font-extrabold text-xs cursor-pointer transition-colors"
                              >
                                + Buat Cabang Baru
                              </button>
                            </div>
                          </motion.div>
                        ) : (
                        <PosModule
                          products={scopedProducts}
                          ingredients={
                            selectedTopEnterpriseLoc
                              ? mapLocationStocksToIngredients(selectedTopEnterpriseLoc.id)
                              : ingredients
                          }
                          onCheckout={handleCheckout}
                          subscriptionPlan={subscriptionPlan}
                          storeName={
                            isSimulationMode
                              ? 'Stocko Demo Store'
                              : workspaceBusinessName || merchantSettings?.businessName || activeOutlet
                          }
                          activeOutlet={activeOutlet}
                          orders={scopedOrders}
                          merchantSettings={merchantSettings}
                          onSaveMerchantSettings={handleSaveMerchantSettings}
                          currentOperator={currentOperator}
                          onUpdateOperatorShift={setCurrentOperator}
                          onPlaceWorkflowOrder={handlePlaceWorkflowOrder}
                          onTransitionOrderKitchenStatus={handleTransitionOrderKitchenStatus}
                          onModifyOrder={handleModifyOrder}
                          onCancelOrder={handleCancelOrder}
                          onSettleOpenBill={handleSettleOpenBill}
                          onChangePaymentMethod={handleChangePaymentMethod}
                          onReceiveClosedKitchenDemo={handleReceiveClosedKitchenDemo}
                          tables={tables}
                          externalTableLabel={posTableDraft}
                          onExternalTableLabelChange={setPosTableDraft}
                          onOpenTableMap={
                            canRoleAccessTab(userRole, 'tables', {
                              businessType,
                              fnbServiceMode: merchantSettings?.fnbServiceMode
                            })
                              ? () => handleChangeTab('tables')
                              : undefined
                          }
                          isSimulationMode={isSimulationMode}
                          addonConfig={addonConfig}
                          unreadSelfOrders={unreadSelfOrders}
                          onDismissSelfOrderAlert={(orderId) =>
                            setUnreadSelfOrders((prev) =>
                              prev.filter((o) => String(o.id) !== String(orderId))
                            )
                          }
                          onClearUnreadSelfOrders={() => setUnreadSelfOrders([])}
                          onOpenTableQrPrint={(tblName = '') =>
                            setTableQrPrintState({ open: true, initialTable: tblName })
                          }
                        />
                        ))}

                      {effectiveActiveTab === 'tables' &&
                        canRoleAccessTab(userRole, 'tables', {
                          businessType,
                          fnbServiceMode: merchantSettings?.fnbServiceMode
                        }) && (
                          <TableQueueModule
                            tables={tables}
                            waitlist={waitlist}
                            rooms={tableRooms}
                            orders={scopedOrders}
                            merchantSettings={merchantSettings}
                            userRole={userRole}
                            onAddRoom={handleAddTableRoom}
                            onDeleteRoom={handleDeleteTableRoom}
                            onAddTable={handleAddTable}
                            onUpdateTable={handleUpdateTable}
                            onDeleteTable={handleDeleteTable}
                            onUpdateTableStatus={handleUpdateTableStatus}
                            onMoveTable={handleMoveTable}
                            onAddWaitlist={handleAddWaitlist}
                            onSeatWaitlistGuest={handleSeatWaitlistGuest}
                            onCancelWaitlistGuest={handleCancelWaitlistGuest}
                            onOpenPosForTable={handleOpenPosForTable}
                            onSettleOpenBill={handleSettleOpenBill}
                            lastSyncedAt={tableSyncMeta.lastSyncedAt}
                            isSyncingTables={tableSyncMeta.syncing}
                            onSyncTables={() => syncTablesAndOrders({ silent: false, force: true })}
                            onOpenTableQrPrint={(tblName = '') =>
                              setTableQrPrintState({ open: true, initialTable: tblName })
                            }
                          />
                        )}

                      {effectiveActiveTab === 'self-order' &&
                        canRoleAccessTab(userRole, 'self-order', {
                          businessType,
                          fnbServiceMode: merchantSettings?.fnbServiceMode
                        }) &&
                        (businessType === 'retail' ||
                        (businessType === 'fnb' &&
                          merchantSettings?.fnbServiceMode === 'take_away_only') ? (
                          <div className="bg-white border border-[#E5E5E5] rounded-3xl p-8 max-w-xl mx-auto text-center space-y-4">
                            <span className="inline-block font-mono text-[10px] font-bold uppercase tracking-wider bg-[#FEF3C7] text-[#B45309] border border-[#FDE68A] px-3 py-1 rounded-full">
                              {businessType === 'retail' ? 'Mode Toko Ritel' : 'Mode Khusus Take-Away'}
                            </span>
                            <h2 className="text-xl font-extrabold text-[#141414]">
                              {businessType === 'retail'
                                ? 'QR Meja Tidak Digunakan pada Toko Ritel'
                                : 'QR Meja Tidak Digunakan pada Outlet Take-Away'}
                            </h2>
                            <p className="text-xs text-[#52525B] leading-relaxed">
                              {businessType === 'retail'
                                ? 'Transaksi minimarket/ritel diproses langsung melalui Kasir (POS) atau Online Order.'
                                : 'Usaha kamu disetel sebagai F&B Khusus Take-Away tanpa meja makan di tempat. Semua pesanan dicatat langsung lewat Kasir (POS) dengan kanal Take-Away atau Online Order.'}
                            </p>
                            <button
                              type="button"
                              onClick={() => setActiveTab('pos')}
                              className="bg-[#F59E0B] hover:bg-[#D97706] text-[#141414] font-extrabold text-xs px-5 py-3 rounded-xl cursor-pointer transition-colors"
                            >
                              Kembali ke Kasir (POS)
                            </button>
                          </div>
                        ) : subscriptionPlan === 'starter' ? (
                          renderStarterLockedFeature(
                            'Pesan Mandiri dari Meja (QR)',
                            'Di Paket Starter, pesanan hanya dicatat lewat kasir. Upgrade ke Paket Pro supaya pelanggan bisa scan QR dan pesan langsung dari meja.',
                            [
                              'Pelanggan pesan sendiri dari meja tanpa instal aplikasi',
                              'Pesanan langsung cek dan potong stok bahan di gudang',
                              'Mengurangi antrean di kasir saat jam ramai'
                            ]
                          )
                        ) : (
                          <SelfOrderModule
                            products={scopedProducts}
                            ingredients={
                              selectedTopEnterpriseLoc
                                ? mapLocationStocksToIngredients(selectedTopEnterpriseLoc.id)
                                : ingredients
                            }
                            tables={tables}
                            paymentFlow={merchantSettings?.paymentFlow || 'pay_first'}
                            addonConfig={addonConfig}
                            onCheckout={async (cartItems, tableLabel, meta = {}) => {
                              const flow = merchantSettings?.paymentFlow || 'pay_first';
                              await handlePlaceWorkflowOrder({
                                items: cartItems,
                                orderChannel: 'dine_in',
                                paymentFlow: flow,
                                paymentMethod: flow === 'pay_later' ? 'open_bill' : 'qris',
                                tableNumber: tableLabel,
                                customerName: meta?.customerName || '',
                                isSelfOrder: true
                              });
                              showToast({
                                title: `Pesanan ${tableLabel} masuk`,
                                message: 'Pesanan otomatis tercatat di Daftar Bill serta Denah Meja.',
                                variant: 'success'
                              });
                            }}
                            onOpenTableQrPrint={(tblName = '') =>
                              setTableQrPrintState({ open: true, initialTable: tblName })
                            }
                            setActiveTab={setActiveTab}
                          />
                        ))}

                      {effectiveActiveTab === 'menu-management' &&
                        canRoleAccessTab(userRole, 'menu-management', {
                          businessType,
                          fnbServiceMode: merchantSettings?.fnbServiceMode,
                          subscriptionPlan,
                          locationType: activeLocationType
                        }) && (
                        <MenuManagementModule
                          products={scopedProducts}
                          setProducts={setProducts}
                          ingredients={
                            selectedTopEnterpriseLoc
                              ? mapLocationStocksToIngredients(selectedTopEnterpriseLoc.id)
                              : ingredients
                          }
                          subscriptionPlan={subscriptionPlan}
                          enterpriseLocations={enterpriseLocations}
                          onSaveBranchPrices={handleSaveBranchPrices}
                          onProductCreatedInBranch={handleProductCreatedInBranch}
                          onProductDeletedInBranch={handleProductDeletedInBranch}
                          isViewingWarehouse={selectedTopEnterpriseLoc?.type === 'warehouse'}
                          primaryOutletName={
                            enterpriseLocations.find((l) => l.type === 'outlet')?.name || ''
                          }
                          onSwitchToOutlet={handleAdminSelectOutlet}
                          onOpenBranchModal={() => setIsTopBranchModalOpen(true)}
                          addonConfig={addonConfig}
                          onSaveAddonConfig={handleSaveAddonConfig}
                          onUpgradePlan={isSimulationMode ? handleChangeSubscriptionPlan : undefined}
                          businessType={businessType}
                          userRole={userRole}
                          isSimulationMode={isSimulationMode}
                          retailPriceHistory={retailPriceHistory}
                          onRetailPriceHistoryAdded={(entry) =>
                            setRetailPriceHistory((prev) => [entry, ...prev])
                          }
                          onRecordAudit={handleRecordAudit}
                          currentOperator={currentOperator}
                        />
                      )}

                      {effectiveActiveTab === 'warehouse' &&
                        subscriptionPlan === 'enterprise' &&
                        canRoleAccessTab(userRole, 'warehouse', {
                          businessType,
                          fnbServiceMode: merchantSettings?.fnbServiceMode,
                          subscriptionPlan
                        }) && (
                          <MultiWarehouseModule
                            businessType={businessType}
                            userRole={userRole}
                            activeLocationId={activeLocationId}
                            activeLocationType={activeLocationType}
                            locations={enterpriseLocations}
                            locationStocks={locationStocks}
                            stockTransfers={stockTransfers}
                            currentOperator={currentOperator}
                            isSyncing={isWarehouseSyncing}
                            onRefreshSync={
                              !isSimulationMode ? handleRefreshEnterpriseWarehouse : undefined
                            }
                            onInboundOrAddStock={handleInboundOrAddLocationStock}
                            onBatchInboundLocationStocks={handleBatchInboundLocationStocks}
                            onEditLocationStock={handleEditLocationStock}
                            onDeleteLocationStock={handleDeleteLocationStock}
                            onDisposeExpiredBatch={handleDisposeLocationExpiredBatch}
                            globalIngredients={ingredients}
                            globalProducts={products}
                            onImportGlobalItemsToLocation={handleImportGlobalItemsToLocation}
                            onCreateTransfer={handleCreateTransfer}
                            onReceiveTransfer={handleReceiveTransfer}
                            onFollowUpDiscrepancy={handleFollowUpDiscrepancy}
                            onResolveDiscrepancy={handleResolveDiscrepancy}
                            onAddOutletLocation={handleAddOutletLocation}
                            onRenameOutletLocation={handleRenameOutletLocation}
                            onDeleteOutletLocation={handleDeleteOutletLocation}
                            onSelectLocation={(loc) => {
                              if (loc?.name) handleAdminSelectOutlet(loc.name);
                            }}
                            onOpenBranchModal={() => setIsTopBranchModalOpen(true)}
                            isSimulationMode={isSimulationMode}
                          />
                        )}

                      {effectiveActiveTab === 'inventory' &&
                        canRoleAccessTab(userRole, 'inventory', {
                          businessType,
                          fnbServiceMode: merchantSettings?.fnbServiceMode,
                          subscriptionPlan,
                          locationType: activeLocationType
                        }) &&
                        (subscriptionPlan === 'starter' ? (
                          renderStarterLockedFeature(
                            'Stok Gudang & Potong Resep Otomatis',
                            'Paket Starter belum mencakup pengelolaan bahan baku dan potong stok resep otomatis. Upgrade ke Paket Pro agar stok gudang terkontrol dan tidak banyak bahan terbuang.',
                            [
                              'Stok bahan baku otomatis terpotong sesuai takaran resep setiap kali ada penjualan',
                              'Mencegah kasir menerima pesanan jika bahan di gudang sudah habis',
                              'Catat tanggal masuk dan pengingat bahan yang hampir kedaluwarsa'
                            ]
                          )
                        ) : (
                          <InventoryModule
                            products={products}
                            ingredients={
                              selectedTopEnterpriseLoc
                                ? mapLocationStocksToIngredients(selectedTopEnterpriseLoc.id)
                                : ingredients
                            }
                            setIngredients={handleSetIngredientsFromInventory}
                            priceHistory={priceHistory}
                            onUpdateIngredientPrice={handleUpdateIngredientPrice}
                            onBatchFillMarketPrices={handleBatchFillMarketPrices}
                            subscriptionPlan={subscriptionPlan}
                            activeOutlet={activeOutlet}
                            stockLogs={scopedStockLogs}
                            onAddStockLog={handleAddStockLog}
                            onRecordAudit={handleRecordAudit}
                            currentOperator={currentOperator}
                            isSimulationMode={isSimulationMode}
                            onUpgradePlan={isSimulationMode ? setSubscriptionPlan : undefined}
                            holidayReminders={userRole === 'superadmin' ? activeHolidayReminders : []}
                            onOpenHolidayReminder={setSelectedReminderEvent}
                            onNavigateToWarehouse={() => setActiveTab('warehouse')}
                            recentStockPulse={recentStockPulse}
                            onDeleteVirtualIngredient={async (itemId) => {
                              const matchingRows = locationStocks.filter(
                                (s) => String(s.itemId) === String(itemId)
                              );
                              if (matchingRows.length === 0) return;
                              const nextLocStocks = locationStocks.filter(
                                (s) => String(s.itemId) !== String(itemId)
                              );
                              setLocationStocks(nextLocStocks);
                              for (const r of matchingRows) {
                                await deleteLocationStockFromDb(r.id, nextLocStocks);
                              }
                            }}
                            onSyncEnterpriseStockFromInventory={async ({
                              item,
                              addedQty,
                              expiryDate,
                              unitCost
                            }) => {
                              if (subscriptionPlan !== 'enterprise' || !item) return;
                              const targetLoc =
                                (activeOutlet &&
                                  activeOutlet !== 'Semua Cabang (Terpusat)' &&
                                  enterpriseLocations.find(
                                    (l) =>
                                      String(l.name || '').toLowerCase() ===
                                      String(activeOutlet).toLowerCase()
                                  )) ||
                                enterpriseLocations.find((l) => l.type === 'warehouse') ||
                                null;
                              if (!targetLoc) return;
                              const currentStocks = locationStocksRef.current || locationStocks;
                              const cleanBaseName = String(item.name || '').split(' | ')[0].trim();
                              const existingRow = currentStocks.find(
                                (s) =>
                                  s.locationId === targetLoc.id &&
                                  (!s.itemType || s.itemType === 'ingredient') &&
                                  (String(s.itemId) === String(item.id) ||
                                    String(s.itemName || '').trim().toLowerCase() ===
                                      cleanBaseName.toLowerCase())
                              );
                              const res = addOrRestockLocationItem({
                                locationStocks: currentStocks,
                                companyId: targetLoc.companyId || getActiveCompanyId() || 'SIM-ENT',
                                locationId: targetLoc.id,
                                mode: existingRow ? 'existing' : 'new',
                                existingItemId: existingRow ? existingRow.itemId : '',
                                newItemName: cleanBaseName || item.name,
                                unit: item.unit || 'pcs',
                                itemType: 'ingredient',
                                qty: addedQty,
                                unitCost: unitCost ?? item.unitPrice ?? 0,
                                minLimit: item.minLimit ?? 5,
                                expiryDate: expiryDate || '',
                                sourceLabel:
                                  targetLoc.type === 'warehouse' ? 'Supplier' : 'Input Cabang'
                              });
                              if (res.ok) {
                                locationStocksRef.current = res.nextStocks;
                                setLocationStocks(res.nextStocks);
                                await recordAutoStockPurchaseExpense({
                                  itemName: cleanBaseName || item.name,
                                  qty: addedQty,
                                  unit: item.unit || 'pcs',
                                  unitCost: unitCost ?? item.unitPrice ?? 0,
                                  outletName: targetLoc.name
                                });
                                if (!isSimulationMode) {
                                  await syncLocationStocksToDb(res.nextStocks, targetLoc.id);
                                }
                              }
                            }}
                          />
                        ))}

                      {effectiveActiveTab === 'alerts' &&
                        canRoleAccessTab(userRole, 'alerts', {
                          businessType,
                          fnbServiceMode: merchantSettings?.fnbServiceMode,
                          subscriptionPlan
                        }) &&
                        (subscriptionPlan === 'starter' ? (
                          renderStarterLockedFeature(
                            'Peringatan Stok Habis & Bahan Hampir Basi',
                            'Fitur pengingat bahan yang stoknya menipis dan mendekati tanggal kedaluwarsa (≤ 30 hari) tersedia di Paket Pro dan Enterprise.',
                            [
                              'Pengingat otomatis jika ada bahan yang hampir kedaluwarsa (≤ 30 hari)',
                              'Peringatan langsung saat stok bahan menyentuh batas minimum',
                              'Membantu mengurangi kerugian karena bahan terbuang basi'
                            ]
                          )
                        ) : (
                          <AlertsModule
                            ingredients={
                              activeScopedLocationId
                                ? mapLocationStocksToIngredients(activeScopedLocationId)
                                : ingredients
                            }
                            products={
                              activeScopedLocationId
                                ? scopedAlertProducts
                                : products
                            }
                            businessType={businessType}
                            setActiveTab={setActiveTab}
                          />
                        ))}

                      {effectiveActiveTab === 'employees' && userRole === 'superadmin' && (
                        <EmployeeModule
                          subscriptionPlan={subscriptionPlan}
                          onUpgradePlan={isSimulationMode ? setSubscriptionPlan : undefined}
                          onRecordAudit={handleRecordAudit}
                          isSimulationMode={isSimulationMode}
                          activeOutlet={activeOutlet}
                          enterpriseLocations={enterpriseLocations}
                          extraOutletSlots={extraOutletSlots}
                          onUnlockExtraOutletSlot={handleUnlockExtraOutletSlot}
                          initialShowUnassigned={showUnassignedEmployeesFilter}
                          onClearInitialShowUnassigned={() => setShowUnassignedEmployeesFilter(false)}
                          onAddOutletLocation={handleAddOutletLocation}
                          onRenameOutletLocation={handleRenameOutletLocation}
                          onDeleteOutletLocation={handleDeleteOutletLocation}
                        />
                      )}

                      {effectiveActiveTab === 'reporting' &&
                        canRoleAccessTab(userRole, 'reporting', {
                          businessType,
                          fnbServiceMode: merchantSettings?.fnbServiceMode,
                          subscriptionPlan
                        }) && (
                        <ReportingModule
                          subscriptionPlan={subscriptionPlan}
                          userRole={userRole}
                          activeOutlet={activeOutlet}
                          onChangeActiveOutlet={
                            userRole === 'superadmin' ? setActiveOutlet : undefined
                          }
                          enterpriseLocations={enterpriseLocations}
                          locationStocks={locationStocks}
                          onUpgradePlan={isSimulationMode ? setSubscriptionPlan : undefined}
                          products={scopedProducts}
                          ingredients={
                            selectedTopEnterpriseLoc
                              ? mapLocationStocksToIngredients(selectedTopEnterpriseLoc.id)
                              : ingredients
                          }
                          seasonalEvents={seasonalEvents}
                          businessType={businessType}
                          isSimulationMode={isSimulationMode}
                          externalTransactions={transactions}
                          externalDailyRows={dailySalesRows}
                          externalExpenses={expenses}
                          onExternalExpensesChange={setExpenses}
                          onChangePaymentMethod={handleChangePaymentMethod}
                          currentOperator={currentOperator}
                          offlinePendingTxCount={offlineQueueSummary?.txCount || 0}
                        />
                      )}

                      {effectiveActiveTab === 'profitability' &&
                        canRoleAccessTab(userRole, 'profitability', {
                          businessType,
                          fnbServiceMode: merchantSettings?.fnbServiceMode,
                          subscriptionPlan
                        }) &&
                        (subscriptionPlan === 'starter' ? (
                          renderStarterLockedFeature(
                            'Analisis Keuntungan & Saran AI',
                            'Lihat menu mana yang paling laku dan paling untung, pantau modal bahan baku, serta dapatkan saran bisnis otomatis di Paket Pro & Enterprise.',
                            [
                              'Pengelompokan menu berdasarkan laris tidaknya dan besarnya keuntungan',
                              'Peringatan jika kenaikan harga bahan membuat keuntungan menipis',
                              'Saran menu tambahan untuk ditawarkan ke pembeli dan saran belanja ulang'
                            ]
                          )
                        ) : (
                          <ProfitabilityAiModule
                            subscriptionPlan={subscriptionPlan}
                            userRole={userRole}
                            activeOutlet={activeOutlet}
                            onChangeActiveOutlet={
                              userRole === 'superadmin' ? setActiveOutlet : undefined
                            }
                            enterpriseLocations={enterpriseLocations}
                            products={scopedProducts}
                            ingredients={
                              selectedTopEnterpriseLoc
                                ? mapLocationStocksToIngredients(selectedTopEnterpriseLoc.id)
                                : ingredients
                            }
                            priceHistory={priceHistory}
                            stockMovements={stockMovements}
                            seasonalEvents={seasonalEvents}
                            onNavigateTab={handleChangeTab}
                            businessType={businessType}
                            isSimulationMode={isSimulationMode}
                            externalTransactions={transactions}
                          />
                        ))}

                      {effectiveActiveTab === 'seasonal-analytics' &&
                        canRoleAccessTab(userRole, 'seasonal-analytics', {
                          businessType,
                          fnbServiceMode: merchantSettings?.fnbServiceMode,
                          subscriptionPlan
                        }) &&
                        (subscriptionPlan === 'starter' ? (
                          renderStarterLockedFeature(
                            'Analisis Hari Besar & Perkiraan Stok',
                            'Pantau penjualan harian hingga tahunan, tandai momen hari besar/liburan, dan perkirakan stok bahan yang perlu disiapkan di Paket Pro & Enterprise.',
                            [
                              'Grafik penjualan dan pemakaian bahan dari harian sampai tahunan',
                              'Perbandingan hari biasa vs hari ramai (Ramadan, Lebaran, Libur, Promo)',
                              'Pengingat persiapan stok menjelang hari besar'
                            ]
                          )
                        ) : (
                          <SeasonalAnalyticsModule
                            subscriptionPlan={subscriptionPlan}
                            userRole={userRole}
                            activeOutlet={activeOutlet}
                            onChangeActiveOutlet={
                              userRole === 'superadmin' ? setActiveOutlet : undefined
                            }
                            enterpriseLocations={enterpriseLocations}
                            products={scopedProducts}
                            ingredients={
                              selectedTopEnterpriseLoc
                                ? mapLocationStocksToIngredients(selectedTopEnterpriseLoc.id)
                                : ingredients
                            }
                            stockMovements={stockMovements}
                            seasonalEvents={seasonalEvents}
                            setSeasonalEvents={setSeasonalEvents}
                            currentOperator={currentOperator}
                            onNavigateTab={handleChangeTab}
                            onOpenHolidayReminder={setSelectedReminderEvent}
                            businessType={businessType}
                            isSimulationMode={isSimulationMode}
                            externalTransactions={transactions}
                            externalDailyRows={dailySalesRows}
                          />
                        ))}

                      {effectiveActiveTab === 'audit-trail' &&
                        canRoleAccessTab(userRole, 'audit-trail', {
                          businessType,
                          fnbServiceMode: merchantSettings?.fnbServiceMode
                        }) &&
                        (subscriptionPlan === 'starter' ? (
                          renderStarterLockedFeature(
                            'Catatan Aktivitas & Riwayat Karyawan',
                            'Lihat riwayat lengkap setiap perubahan stok, update harga bahan, revisi nota, dan pembatalan pesanan di Paket Pro & Enterprise.',
                            [
                              'Nama petugas tercatat jelas di setiap perubahan stok dan pembatalan',
                              'Riwayat stok sebelum dan sesudah perubahan plus alasan revisi nota',
                              'Pemisahan jelas antara pesanan batal sebelum dimasak dan bahan terbuang'
                            ]
                          )
                        ) : (
                          <AuditTrailModule
                            auditLogs={auditLogs}
                            stockMovements={stockMovements}
                            staffProfiles={staffProfiles}
                            onRefresh={refreshAuditData}
                            isRefreshing={isRefreshingAudit}
                            subscriptionPlan={subscriptionPlan}
                            activeOutlet={activeOutlet}
                            enterpriseLocations={enterpriseLocations}
                          />
                        ))}
                      </motion.div>
                    </AnimatePresence>
                  </Suspense>
                </div>
              </main>
            </div>
          </motion.div>
        );
      }
    }
  };

  return (
    <Suspense fallback={<ModuleLoadingFallback label="Menyiapkan halaman Stocko..." />}>
      <AnimatePresence mode="wait" onExitComplete={() => window.scrollTo(0, 0)}>
        {renderCurrentView()}
      </AnimatePresence>

      {isTopBranchModalOpen && currentView === 'app' && subscriptionPlan === 'enterprise' && (
        <EnterpriseBranchModal
          isOpen={true}
          onClose={() => setIsTopBranchModalOpen(false)}
          locations={enterpriseLocations}
          onAddOutletLocation={handleAddOutletLocation}
          onRenameOutletLocation={handleRenameOutletLocation}
          onDeleteOutletLocation={handleDeleteOutletLocation}
          onAfterDeleteOutlet={(loc) => {
            if (activeOutlet === loc.name) {
              const warehouseLoc = enterpriseLocations.find((l) => l.type === 'warehouse');
              if (warehouseLoc) handleAdminSelectOutlet(warehouseLoc.name);
            }
          }}
          extraOutletSlots={extraOutletSlots}
          onUnlockExtraOutletSlot={handleUnlockExtraOutletSlot}
          isSimulationMode={isSimulationMode}
          businessName={workspaceBusinessName || currentOperator?.outlet || 'Usaha Enterprise'}
        />
      )}

      {isBillingModalOpen && currentView === 'app' && !subscriptionState.isLocked && (
        <SubscriptionBillingModal
          isOpen={true}
          onClose={() => setIsBillingModalOpen(false)}
          subscriptionState={subscriptionState}
          invoices={subscriptionInvoices}
          businessName={
            isSimulationMode
              ? 'Stocko Demo Store'
              : workspaceBusinessName || currentOperator?.outlet || 'Usaha Anda'
          }
          isSimulationMode={isSimulationMode}
          onCreateInvoice={handleCreateSubscriptionInvoice}
          onConfirmPayment={handleConfirmSubscriptionPayment}
          onRefreshSubscription={!isSimulationMode ? handleRefreshLiveSubscription : undefined}
          onSelectSimulationPreset={
            isSimulationMode ? handleSelectSimulationSubscriptionPreset : undefined
          }
        />
      )}

      {simulationSetupOpen && (
        <SimulationSetupModal
          isOpen={true}
          onClose={() => {
            setSimulationSetupOpen(false);
            setPendingSimulationPlan(null);
          }}
          initialBusinessType={merchantSettings?.businessType || 'fnb'}
          initialFnbServiceMode={merchantSettings?.fnbServiceMode || 'dine_in_take_away'}
          initialPaymentFlow={merchantSettings?.paymentFlow || 'pay_first'}
          pendingPlan={pendingSimulationPlan}
          onConfirm={handleConfirmSimulation}
        />
      )}

      {tableQrPrintState.open && currentView === 'app' && (
        <TableQrPrintModal
          key={tableQrPrintState.initialTable || 'default-qr-print'}
          isOpen={true}
          onClose={() => setTableQrPrintState({ open: false, initialTable: '' })}
          roomCode={qrBoothRoomCode}
          storeName={qrBoothStoreName}
          tables={tables}
          initialTable={tableQrPrintState.initialTable}
        />
      )}

      <AnimatePresence>
        {selectedReminderMeta && (
          <HolidayReminderModal
            key={selectedReminderMeta.id}
            isOpen={Boolean(selectedReminderMeta)}
            onClose={() => setSelectedReminderEvent(null)}
            reminder={selectedReminderMeta}
            referenceData={holidayReferenceData}
            favoriteMenuQuotas={favoriteMenuQuotas}
            onNavigateInventory={() => setActiveTab('inventory')}
          />
        )}
      </AnimatePresence>
    </Suspense>
  );
}

const ADMIN_OUTLET_STORAGE_PREFIX = 'stocko_admin_active_outlet_v1:';

const loadAdminSelectedOutlet = (companyId) => {
  if (!companyId || typeof window === 'undefined') return '';
  try {
    return window.localStorage.getItem(`${ADMIN_OUTLET_STORAGE_PREFIX}${companyId}`) || '';
  } catch {
    return '';
  }
};

const saveAdminSelectedOutlet = (companyId, outletName) => {
  if (!companyId || !outletName || typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(`${ADMIN_OUTLET_STORAGE_PREFIX}${companyId}`, outletName);
  } catch {
    // Ignore storage quota errors
  }
};

export default function App() {
  return (
    <NotificationProvider>
      <AppContent />
    </NotificationProvider>
  );
}
