import { supabase, supabaseAdminAuth } from './supabaseClient.js';
import { DEFAULT_SEASONAL_EVENTS } from '../utils/seasonalForecasting.js';
import { ensureBatchesForIngredient, summarizeIngredientBatches } from '../utils/fefoBatchEngine.js';
import {
  loadWorkspaceTables,
  saveWorkspaceTables,
  loadWorkspaceWaitlist,
  saveWorkspaceWaitlist,
  loadWorkspaceTableRooms,
  saveWorkspaceTableRooms,
  mergeTableRoomsWithTables
} from '../utils/tableQueueEngine.js';
import {
  loadWorkspaceAddonConfig,
  saveWorkspaceAddonConfig,
  normalizeAddonConfig
} from '../utils/menuAddonConfig.js';
import {
  enqueueOfflineOperation,
  flushOfflineQueue,
  getOfflinePendingTransactions,
  isEffectiveOffline,
  isNetworkOfflineError,
  loadOfflineSnapshot,
  saveOfflineSnapshot
} from './offlineSyncService.js';

const PRICE_MAP_STORAGE_KEY = 'stocko_ingredient_prices_v1';
const INITIAL_PRICE_MAP_STORAGE_KEY = 'stocko_ingredient_initial_prices_v1';
const PRICE_HISTORY_STORAGE_KEY = 'stocko_ingredient_price_history_v1';
const MERCHANT_SETTINGS_STORAGE_KEY = 'stocko_merchant_settings_v1';
const ORDERS_STORAGE_KEY = 'stocko_orders_v1';
const AUDIT_LOGS_STORAGE_KEY = 'stocko_audit_logs_v1';
const STOCK_MOVEMENTS_STORAGE_KEY = 'stocko_stock_movements_v1';
const SEASONAL_EVENTS_STORAGE_KEY = 'stocko_seasonal_events_v2';
const TX_META_STORAGE_KEY = 'stocko_tx_metadata_v1';
const RETAIL_PRODUCTS_META_KEY = 'stocko_retail_products_meta_v1';
const RETAIL_PRICE_HISTORY_KEY = 'stocko_retail_price_history_v1';
const DAILY_SALES_HISTORY_KEY = 'stocko_daily_sales_history_v1';
const EXPENSES_STORAGE_KEY = 'stocko_expenses_v1';
const LOCATIONS_STORAGE_KEY = 'stocko_enterprise_locations_v1';
const LOCATION_STOCKS_STORAGE_KEY = 'stocko_location_stocks_v1';
const STOCK_TRANSFERS_STORAGE_KEY = 'stocko_stock_transfers_v1';
const INGREDIENT_BATCHES_KEY = 'stocko_ingredient_batches_v1';
const ACTIVE_COMPANY_STORAGE_KEY = 'stocko_active_company_id_v1';
const WORKSPACE_MANIFEST_PREFIX = 'stocko_workspace_manifest_v1:';
const unavailableTablesSet = new Set();
const inFlightTableQueries = new Map();
let activeCompanyIdMemory = null;
const workspaceManifestCache = new Map();

export function getActiveCompanyId() {
  if (activeCompanyIdMemory) return activeCompanyIdMemory;
  try {
    const stored = window.localStorage.getItem(ACTIVE_COMPANY_STORAGE_KEY);
    if (stored) {
      activeCompanyIdMemory = stored;
      return stored;
    }
  } catch {
    // Abaikan
  }
  return null;
}

export function setActiveCompanyId(companyId) {
  const clean = companyId ? String(companyId).trim() : null;
  activeCompanyIdMemory = clean;
  try {
    if (clean) {
      window.localStorage.setItem(ACTIVE_COMPANY_STORAGE_KEY, clean);
    } else {
      window.localStorage.removeItem(ACTIVE_COMPANY_STORAGE_KEY);
    }
  } catch {
    // Abaikan
  }
}

function getScopedStorageKey(baseKey) {
  if (!baseKey || baseKey.startsWith(WORKSPACE_MANIFEST_PREFIX) || baseKey === ACTIVE_COMPANY_STORAGE_KEY) {
    return baseKey;
  }
  const cid = getActiveCompanyId();
  return cid ? `${baseKey}:${cid}` : baseKey;
}

function createEmptyWorkspaceManifest({
  companyId,
  adminId = '',
  adminEmail = '',
  adminName = 'Admin',
  businessName = 'Usaha Utama',
  businessType = 'fnb',
  fnbServiceMode = 'dine_in_take_away',
  paymentFlow = 'pay_first',
  subscriptionPlan = 'pro'
}) {
  const normalizedFnbMode =
    businessType === 'fnb' ? fnbServiceMode || 'dine_in_take_away' : 'dine_in_take_away';
  return {
    companyId: String(companyId),
    adminId: String(adminId || companyId),
    adminEmail: String(adminEmail || '').trim().toLowerCase(),
    adminName: String(adminName || 'Admin').trim(),
    businessName: String(businessName || 'Usaha Utama').trim(),
    businessType: businessType || 'fnb',
    fnbServiceMode: normalizedFnbMode,
    paymentFlow: paymentFlow || 'pay_first',
    subscriptionPlan: subscriptionPlan || 'pro',
    staffEmails: [],
    productIds: [],
    ingredientIds: [],
    orderIds: [],
    transactionIds: [],
    branchPrices: {},
    branchProductIds: {},
    extraOutletSlots: 0,
    createdAt: new Date().toISOString()
  };
}

export function getActiveWorkspaceManifest() {
  const cid = getActiveCompanyId();
  if (!cid) return null;
  if (workspaceManifestCache.has(cid)) {
    return workspaceManifestCache.get(cid);
  }
  try {
    const raw = window.localStorage.getItem(`${WORKSPACE_MANIFEST_PREFIX}${cid}`);
    if (raw) {
      const parsed = JSON.parse(raw);
      workspaceManifestCache.set(cid, parsed);
      return parsed;
    }
  } catch {
    // Abaikan
  }
  return null;
}

function saveWorkspaceManifestLocal(manifest) {
  if (!manifest?.companyId) return;
  const cid = String(manifest.companyId);
  workspaceManifestCache.set(cid, manifest);
  try {
    window.localStorage.setItem(`${WORKSPACE_MANIFEST_PREFIX}${cid}`, JSON.stringify(manifest));
  } catch {
    // Abaikan
  }
}

function detectMerchantSettingsColumns(row) {
  if (!row || typeof row !== 'object') return;
  if (!Object.prototype.hasOwnProperty.call(row, 'fnb_service_mode')) {
    markTableUnavailable('merchant_settings.fnb_service_mode');
  }
  if (!Object.prototype.hasOwnProperty.call(row, 'business_type')) {
    markTableUnavailable('merchant_settings.business_type');
  }
}

async function persistWorkspaceManifestToDb(manifest) {
  if (!manifest?.companyId) return;
  saveWorkspaceManifestLocal(manifest);
  const resolvedDefaultChannel =
    manifest.businessType === 'fnb' && manifest.fnbServiceMode === 'take_away_only'
      ? 'take_away'
      : manifest.defaultOrderChannel || 'dine_in';

  await runOptionalTableWrite('merchant_settings', async () => {
    const row = {
      id: `workspace:${manifest.companyId}`,
      default_order_channel: resolvedDefaultChannel,
      payment_flow: manifest.paymentFlow || 'pay_first',
      closed_kitchen_enabled: true,
      require_cashier_shift: true,
      updated_by: JSON.stringify(manifest),
      updated_at: new Date().toISOString()
    };

    const payload = { ...row };
    if (!unavailableTablesSet.has('merchant_settings.business_type')) {
      payload.business_type = manifest.businessType || 'fnb';
    }
    if (!unavailableTablesSet.has('merchant_settings.fnb_service_mode')) {
      payload.fnb_service_mode = manifest.fnbServiceMode || 'dine_in_take_away';
    }

    const res = await supabase.from('merchant_settings').upsert(payload, { onConflict: 'id' });
    if (res.error && (String(res.error.code) === 'PGRST204' || String(res.error.code) === '42703')) {
      markTableUnavailable('merchant_settings.fnb_service_mode');
      const fallbackPayload = unavailableTablesSet.has('merchant_settings.business_type')
        ? row
        : { ...row, business_type: manifest.businessType || 'fnb' };
      const fallbackWithType = await supabase
        .from('merchant_settings')
        .upsert(fallbackPayload, { onConflict: 'id' });
      if (
        fallbackWithType.error &&
        (String(fallbackWithType.error.code) === 'PGRST204' ||
          String(fallbackWithType.error.code) === '42703')
      ) {
        markTableUnavailable('merchant_settings.business_type');
        return supabase.from('merchant_settings').upsert(row, { onConflict: 'id' });
      }
      return fallbackWithType;
    }
    return res;
  });
}

export async function fetchOrInitCompanyWorkspace({
  companyId,
  adminId = '',
  adminEmail = '',
  adminName = 'Admin',
  businessName = 'Usaha Utama',
  businessType = 'fnb',
  fnbServiceMode = 'dine_in_take_away',
  paymentFlow = 'pay_first',
  subscriptionPlan = 'pro',
  forceReset = false
}) {
  if (!companyId) return null;
  const cid = String(companyId).trim();
  setActiveCompanyId(cid);

  if (forceReset) {
    const fresh = createEmptyWorkspaceManifest({
      companyId: cid,
      adminId: adminId || cid,
      adminEmail,
      adminName,
      businessName,
      businessType,
      fnbServiceMode,
      paymentFlow,
      subscriptionPlan
    });
    await persistWorkspaceManifestToDb(fresh);
    return fresh;
  }

  const res = await runOptionalTableRead('merchant_settings', () =>
    supabase
      .from('merchant_settings')
      .select('*')
      .eq('id', `workspace:${cid}`)
      .maybeSingle()
  );

  if (res && !res.error && res.data?.updated_by) {
    detectMerchantSettingsColumns(res.data);
    try {
      const parsed = JSON.parse(res.data.updated_by);
      if (parsed && parsed.companyId) {
        const merged = {
          ...createEmptyWorkspaceManifest({ companyId: cid, subscriptionPlan }),
          ...parsed,
          subscriptionPlan:
            parsed.subscriptionPlan ||
            (subscriptionPlan && subscriptionPlan !== 'pro' ? subscriptionPlan : 'pro'),
          businessType: res.data.business_type || parsed.businessType || businessType,
          fnbServiceMode:
            res.data.fnb_service_mode ||
            parsed.fnbServiceMode ||
            (res.data.default_order_channel === 'take_away' ? 'take_away_only' : fnbServiceMode),
          paymentFlow: res.data.payment_flow || parsed.paymentFlow || paymentFlow
        };
        saveWorkspaceManifestLocal(merged);
        return merged;
      }
    } catch {
      // Gunakan fallback
    }
  }

  const existingLocal = getActiveWorkspaceManifest();
  if (existingLocal && existingLocal.companyId === cid) {
    return existingLocal;
  }

  const initial = createEmptyWorkspaceManifest({
    companyId: cid,
    adminId: adminId || cid,
    adminEmail,
    adminName,
    businessName,
    businessType,
    fnbServiceMode,
    paymentFlow,
    subscriptionPlan
  });
  await persistWorkspaceManifestToDb(initial);
  return initial;
}

export async function findWorkspaceForEmployeeEmail(email) {
  const cleanEmail = String(email || '').trim().toLowerCase();
  if (!cleanEmail) return null;
  const res = await runOptionalTableRead('merchant_settings', () =>
    supabase
      .from('merchant_settings')
      .select('*')
      .like('id', 'workspace:%')
  );
  if (res && !res.error && Array.isArray(res.data)) {
    for (const row of res.data) {
      try {
        const parsed = JSON.parse(row.updated_by || '{}');
        if (
          parsed?.companyId &&
          (parsed.adminEmail === cleanEmail ||
            (Array.isArray(parsed.staffEmails) && parsed.staffEmails.includes(cleanEmail)))
        ) {
          saveWorkspaceManifestLocal(parsed);
          return parsed;
        }
      } catch {
        // Lewati baris tidak valid
      }
    }
  }
  return null;
}

export async function refreshWorkspaceManifestFromDb(companyId) {
  const cid = String(companyId || getActiveCompanyId() || '').trim();
  if (!cid) return getActiveWorkspaceManifest();

  const res = await runOptionalTableRead('merchant_settings', () =>
    supabase
      .from('merchant_settings')
      .select('*')
      .eq('id', `workspace:${cid}`)
      .maybeSingle()
  );

  if (res && !res.error && res.data?.updated_by) {
    detectMerchantSettingsColumns(res.data);
    try {
      const parsed = JSON.parse(res.data.updated_by);
      if (parsed && parsed.companyId) {
        const existingLocal = getActiveWorkspaceManifest();
        const mergedOrderIds = Array.from(
          new Set([
            ...(Array.isArray(parsed.orderIds) ? parsed.orderIds : []),
            ...(existingLocal?.companyId === cid && Array.isArray(existingLocal.orderIds)
              ? existingLocal.orderIds
              : [])
          ])
        );
        const merged = {
          ...createEmptyWorkspaceManifest({ companyId: cid }),
          ...parsed,
          orderIds: mergedOrderIds,
          businessType: res.data.business_type || parsed.businessType || 'fnb',
          fnbServiceMode:
            res.data.fnb_service_mode ||
            parsed.fnbServiceMode ||
            (res.data.default_order_channel === 'take_away' ? 'take_away_only' : 'dine_in_take_away'),
          paymentFlow: res.data.payment_flow || parsed.paymentFlow || 'pay_first'
        };
        saveWorkspaceManifestLocal(merged);
        return merged;
      }
    } catch {
      // Gunakan fallback lokal
    }
  }
  return getActiveWorkspaceManifest();
}

export async function saveWorkspaceTableState(
  companyId,
  { tables = [], waitlist = [], rooms = null, updatedBy = '' } = {}
) {
  const cid = String(companyId || getActiveCompanyId() || '').trim();
  if (!cid) return { ok: false, updatedAt: new Date().toISOString() };

  const safeTables = Array.isArray(tables) ? tables : [];
  const safeWaitlist = Array.isArray(waitlist) ? waitlist : [];
  const safeRooms = mergeTableRoomsWithTables(
    Array.isArray(rooms) && rooms.length > 0 ? rooms : loadWorkspaceTableRooms(cid, safeTables),
    safeTables
  );
  saveWorkspaceTables(cid, safeTables);
  saveWorkspaceWaitlist(cid, safeWaitlist);
  saveWorkspaceTableRooms(cid, safeRooms);

  const updatedAt = new Date().toISOString();
  const payload = {
    version: 2,
    companyId: cid,
    tables: safeTables,
    waitlist: safeWaitlist,
    rooms: safeRooms,
    updatedAt,
    updatedBy: String(updatedBy || '').trim()
  };

  const res = await runOptionalTableWrite('merchant_settings', async () => {
    return supabase.from('merchant_settings').upsert(
      {
        id: `tables:${cid}`,
        default_order_channel: 'dine_in',
        payment_flow: 'pay_first',
        closed_kitchen_enabled: true,
        require_cashier_shift: true,
        updated_by: JSON.stringify(payload),
        updated_at: updatedAt
      },
      { onConflict: 'id' }
    );
  });

  return {
    ok: Boolean(res && !res.error),
    updatedAt,
    error: res?.error || null
  };
}

export async function fetchWorkspaceTableState(companyId) {
  const cid = String(companyId || getActiveCompanyId() || '').trim();
  if (!cid) {
    const fallbackTables = loadWorkspaceTables(null);
    return {
      tables: fallbackTables,
      waitlist: loadWorkspaceWaitlist(null),
      rooms: loadWorkspaceTableRooms(null, fallbackTables),
      updatedAt: null,
      updatedBy: '',
      source: 'local'
    };
  }

  const res = await runOptionalTableRead('merchant_settings', () =>
    supabase
      .from('merchant_settings')
      .select('id, updated_by, updated_at')
      .eq('id', `tables:${cid}`)
      .maybeSingle()
  );

  if (res && !res.error && res.data?.updated_by) {
    try {
      const parsed = JSON.parse(res.data.updated_by);
      if (parsed && Array.isArray(parsed.tables)) {
        const safeTables = parsed.tables;
        const safeWaitlist = Array.isArray(parsed.waitlist) ? parsed.waitlist : [];
        const safeRooms = mergeTableRoomsWithTables(
          Array.isArray(parsed.rooms) && parsed.rooms.length > 0
            ? parsed.rooms
            : loadWorkspaceTableRooms(cid, safeTables),
          safeTables
        );
        saveWorkspaceTables(cid, safeTables);
        saveWorkspaceWaitlist(cid, safeWaitlist);
        saveWorkspaceTableRooms(cid, safeRooms);
        return {
          tables: safeTables,
          waitlist: safeWaitlist,
          rooms: safeRooms,
          updatedAt: parsed.updatedAt || res.data.updated_at || null,
          updatedBy: parsed.updatedBy || '',
          source: 'db'
        };
      }
    } catch {
      // Lanjut ke fallback lokal
    }
  }

  const localTables = loadWorkspaceTables(cid);
  const localWaitlist = loadWorkspaceWaitlist(cid);
  const localRooms = loadWorkspaceTableRooms(cid, localTables);

  // Jika baris DB belum ada, inisialisasi agar Kasir & Waiter di perangkat lain langsung terhubung
  if (res && !res.error && !res.data) {
    saveWorkspaceTableState(cid, {
      tables: localTables,
      waitlist: localWaitlist,
      rooms: localRooms,
      updatedBy: 'init'
    }).catch(() => {});
  }

  return {
    tables: localTables,
    waitlist: localWaitlist,
    rooms: localRooms,
    updatedAt: null,
    updatedBy: '',
    source: 'local'
  };
}

export async function saveWorkspaceAddonConfigToDb(companyId, addonConfig, updatedBy = '') {
  const cid = String(companyId || getActiveCompanyId() || '').trim();
  const normalized = saveWorkspaceAddonConfig(cid, addonConfig);
  const updatedAt = new Date().toISOString();

  if (!cid) return { ok: true, config: normalized, updatedAt };

  const payload = {
    ...normalized,
    updatedAt,
    updatedBy: String(updatedBy || '').trim()
  };

  const res = await runOptionalTableWrite('merchant_settings', async () => {
    return supabase.from('merchant_settings').upsert(
      {
        id: `addons:${cid}`,
        default_order_channel: 'dine_in',
        payment_flow: 'pay_first',
        closed_kitchen_enabled: true,
        require_cashier_shift: true,
        updated_by: JSON.stringify(payload),
        updated_at: updatedAt
      },
      { onConflict: 'id' }
    );
  });

  return {
    ok: Boolean(res && !res.error),
    config: normalized,
    updatedAt,
    error: res?.error || null
  };
}

export async function fetchWorkspaceAddonConfigFromDb(companyId) {
  const cid = String(companyId || getActiveCompanyId() || '').trim();
  if (!cid) return loadWorkspaceAddonConfig(null);

  const res = await runOptionalTableRead('merchant_settings', () =>
    supabase
      .from('merchant_settings')
      .select('id, updated_by, updated_at')
      .eq('id', `addons:${cid}`)
      .maybeSingle()
  );

  if (res && !res.error && res.data?.updated_by) {
    try {
      const parsed = JSON.parse(res.data.updated_by);
      if (parsed && typeof parsed === 'object' && parsed.groups) {
        return saveWorkspaceAddonConfig(cid, normalizeAddonConfig(parsed));
      }
    } catch {
      // Lanjut ke fallback lokal
    }
  }

  return loadWorkspaceAddonConfig(cid);
}

export function subscribeWorkspaceTableState(companyId, onRemoteChange) {
  const cid = String(companyId || getActiveCompanyId() || '').trim();
  if (!cid || typeof onRemoteChange !== 'function') {
    return () => {};
  }

  try {
    const channelName = `stocko-tables-sync:${cid}:${Math.random().toString(36).slice(2, 8)}`;
    const channel = supabase
      .channel(channelName)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'merchant_settings',
          filter: `id=eq.tables:${cid}`
        },
        (payload) => {
          const row = payload?.new;
          if (row?.updated_by) {
            try {
              const parsed = JSON.parse(row.updated_by);
              if (parsed && Array.isArray(parsed.tables)) {
                const safeRooms = mergeTableRoomsWithTables(
                  Array.isArray(parsed.rooms) && parsed.rooms.length > 0
                    ? parsed.rooms
                    : loadWorkspaceTableRooms(cid, parsed.tables),
                  parsed.tables
                );
                saveWorkspaceTables(cid, parsed.tables);
                saveWorkspaceWaitlist(cid, Array.isArray(parsed.waitlist) ? parsed.waitlist : []);
                saveWorkspaceTableRooms(cid, safeRooms);
                onRemoteChange({
                  source: 'tables',
                  tables: parsed.tables,
                  waitlist: Array.isArray(parsed.waitlist) ? parsed.waitlist : [],
                  rooms: safeRooms,
                  updatedAt: parsed.updatedAt || row.updated_at || new Date().toISOString(),
                  updatedBy: parsed.updatedBy || ''
                });
                return;
              }
            } catch {
              // Fallback ke refetch penuh
            }
          }
          onRemoteChange({ source: 'tables_refetch' });
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'orders'
        },
        () => {
          onRemoteChange({ source: 'orders' });
        }
      )
      .subscribe();

    return () => {
      try {
        supabase.removeChannel(channel);
      } catch {
        // Abaikan error saat unsubscribe
      }
    };
  } catch {
    return () => {};
  }
}

export async function updateWorkspaceManifest(mutatorFn) {
  const cid = getActiveCompanyId();
  if (!cid) return null;
  let current = getActiveWorkspaceManifest();
  if (!current) {
    current = await fetchOrInitCompanyWorkspace({ companyId: cid });
  }
  if (!current) return null;
  const next = mutatorFn({
    ...current,
    staffEmails: Array.isArray(current.staffEmails) ? [...current.staffEmails] : [],
    productIds: Array.isArray(current.productIds) ? [...current.productIds] : [],
    ingredientIds: Array.isArray(current.ingredientIds) ? [...current.ingredientIds] : [],
    orderIds: Array.isArray(current.orderIds) ? [...current.orderIds] : [],
    transactionIds: Array.isArray(current.transactionIds) ? [...current.transactionIds] : []
  });
  if (!next) return current;
  await persistWorkspaceManifestToDb(next);
  return next;
}

export async function registerCompanyProductId(productId) {
  if (productId === undefined || productId === null) return;
  const idStr = String(productId);
  await updateWorkspaceManifest((m) => ({
    ...m,
    productIds: Array.from(new Set([...m.productIds, idStr]))
  }));
}

export async function saveWorkspaceBranchPrices(productId, branchPriceMap = {}) {
  if (productId === undefined || productId === null) return null;
  const pid = String(productId);
  const cleaned = {};
  Object.entries(branchPriceMap || {}).forEach(([locId, val]) => {
    const num = Number(val);
    if (locId && Number.isFinite(num) && num > 0) {
      cleaned[String(locId)] = Math.round(num);
    }
  });
  return updateWorkspaceManifest((m) => ({
    ...m,
    branchPrices: {
      ...(m.branchPrices || {}),
      [pid]: cleaned
    }
  }));
}

export async function saveWorkspaceExtraOutletSlots(extraSlots = 0) {
  const safeSlots = Math.max(0, Math.floor(Number(extraSlots) || 0));
  return updateWorkspaceManifest((m) => ({
    ...m,
    extraOutletSlots: safeSlots
  }));
}

export async function saveWorkspaceBranchProductIds(branchProductIds = {}) {
  return updateWorkspaceManifest((m) => ({
    ...m,
    branchProductIds: branchProductIds && typeof branchProductIds === 'object' ? branchProductIds : {}
  }));
}

export async function unregisterCompanyProductId(productId) {
  if (productId === undefined || productId === null) return;
  const idStr = String(productId);
  await updateWorkspaceManifest((m) => ({
    ...m,
    productIds: m.productIds.filter((id) => String(id) !== idStr)
  }));
}

export async function registerCompanyIngredientId(ingredientId) {
  if (ingredientId === undefined || ingredientId === null) return;
  const idStr = String(ingredientId);
  await updateWorkspaceManifest((m) => ({
    ...m,
    ingredientIds: Array.from(new Set([...m.ingredientIds, idStr]))
  }));
}

export async function unregisterCompanyIngredientId(ingredientId) {
  if (ingredientId === undefined || ingredientId === null) return;
  const idStr = String(ingredientId);
  await updateWorkspaceManifest((m) => ({
    ...m,
    ingredientIds: m.ingredientIds.filter((id) => String(id) !== idStr)
  }));
}

export async function registerCompanyStaffEmail(email) {
  const clean = String(email || '').trim().toLowerCase();
  if (!clean) return;
  await updateWorkspaceManifest((m) => ({
    ...m,
    staffEmails: Array.from(new Set([...m.staffEmails, clean]))
  }));
}

export async function unregisterCompanyStaffEmail(email) {
  const clean = String(email || '').trim().toLowerCase();
  if (!clean) return;
  await updateWorkspaceManifest((m) => ({
    ...m,
    staffEmails: m.staffEmails.filter((e) => e !== clean)
  }));
}

export async function registerCompanyOrderId(orderId) {
  if (!orderId) return;
  const idStr = String(orderId);
  await updateWorkspaceManifest((m) => ({
    ...m,
    orderIds: Array.from(new Set([...m.orderIds, idStr]))
  }));
}

export async function registerCompanyTransactionId(txId) {
  if (txId === undefined || txId === null) return;
  const idStr = String(txId);
  await updateWorkspaceManifest((m) => ({
    ...m,
    transactionIds: Array.from(new Set([...m.transactionIds, idStr]))
  }));
}

export function clearUnavailableTablesCache() {
  unavailableTablesSet.clear();
  try {
    window.sessionStorage.removeItem('stocko_unavailable_tables_v1');
  } catch {
    // Abaikan
  }
}

export function clearOperationalLocalCaches({ preserveMerchantSettings = true } = {}) {
  const keys = [
    PRICE_MAP_STORAGE_KEY,
    INITIAL_PRICE_MAP_STORAGE_KEY,
    PRICE_HISTORY_STORAGE_KEY,
    ORDERS_STORAGE_KEY,
    AUDIT_LOGS_STORAGE_KEY,
    STOCK_MOVEMENTS_STORAGE_KEY,
    SEASONAL_EVENTS_STORAGE_KEY,
    TX_META_STORAGE_KEY,
    RETAIL_PRODUCTS_META_KEY,
    RETAIL_PRICE_HISTORY_KEY,
    DAILY_SALES_HISTORY_KEY,
    INGREDIENT_BATCHES_KEY,
    ...(preserveMerchantSettings ? [] : [MERCHANT_SETTINGS_STORAGE_KEY])
  ];
  try {
    keys.forEach((k) => {
      window.localStorage.removeItem(k);
      window.localStorage.removeItem(getScopedStorageKey(k));
    });
  } catch {
    // Abaikan jika storage dibatasi
  }
}

function markTableUnavailable(table) {
  unavailableTablesSet.add(table);
}

function isTableKnownUnavailable(table) {
  return unavailableTablesSet.has(table);
}

function isMissingTableError(error) {
  if (!error) return false;
  const code = String(error.code || '');
  const msg = String(error.message || '').toLowerCase();
  return (
    code === 'PGRST205' ||
    code === '42P01' ||
    error.status === 404 ||
    msg.includes('could not find the table') ||
    msg.includes('not found')
  );
}

async function runOptionalTableRead(table, fn, queryKey = '') {
  if (isEffectiveOffline() || isTableKnownUnavailable(table)) return null;
  const inflightKey = queryKey ? `${table}:${queryKey}` : null;
  if (inflightKey && inFlightTableQueries.has(inflightKey)) {
    return inFlightTableQueries.get(inflightKey);
  }
  const promise = (async () => {
    try {
      const res = await fn();
      if (isMissingTableError(res?.error)) {
        markTableUnavailable(table);
        return null;
      }
      return res;
    } catch (err) {
      if (!isNetworkOfflineError(err)) {
        markTableUnavailable(table);
      }
      return null;
    } finally {
      if (inflightKey) {
        inFlightTableQueries.delete(inflightKey);
      }
    }
  })();
  if (inflightKey) {
    inFlightTableQueries.set(inflightKey, promise);
  }
  return promise;
}

async function runOptionalTableWrite(table, fn) {
  if (isEffectiveOffline() || isTableKnownUnavailable(table)) return null;
  try {
    const res = await fn();
    if (isMissingTableError(res?.error)) {
      markTableUnavailable(table);
      return null;
    }
    return res;
  } catch (err) {
    if (!isNetworkOfflineError(err)) {
      markTableUnavailable(table);
    }
    return null;
  }
}

function readLocalJson(key, fallback) {
  try {
    const raw = window.localStorage.getItem(getScopedStorageKey(key));
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function writeLocalJson(key, value) {
  try {
    window.localStorage.setItem(getScopedStorageKey(key), JSON.stringify(value));
  } catch {
    // Abaikan jika storage dibatasi browser
  }
}

export function suggestMarketPrice(name, unit) {
  const n = (name || '').toLowerCase();
  const u = (unit || '').toLowerCase().trim();
  if (n.includes('kopi') || n.includes('espresso') || n.includes('arabika')) {
    return u === 'kg' ? 185000 : 185;
  }
  if (n.includes('susu') || n.includes('milk')) {
    return u === 'liter' || u === 'l' || u === 'kg' ? 22000 : 22;
  }
  if (n.includes('aren') || n.includes('gula') || n.includes('gulpas') || n.includes('sirup')) {
    return u === 'kg' || u === 'liter' ? 28000 : 28;
  }
  if (n.includes('keju') || n.includes('butter') || n.includes('mentega')) {
    return u === 'kg' ? 125000 : 125;
  }
  if (n.includes('ayam') || n.includes('daging') || n.includes('sapi')) {
    return u === 'kg' ? 68000 : 68;
  }
  if (n.includes('matcha') || n.includes('coklat') || n.includes('teh')) {
    return u === 'kg' ? 160000 : 160;
  }
  if (u === 'pcs' || u === 'cup' || u === 'buah') return 1200;
  if (u === 'kg' || u === 'liter' || u === 'l') return 35000;
  return 35;
}

export async function fetchIngredientBatchesMap() {
  const localMap = readLocalJson(INGREDIENT_BATCHES_KEY, {});
  const res = await runOptionalTableRead('ingredient_batches', () =>
    supabase
      .from('ingredient_batches')
      .select('*')
      .order('expiry_date', { ascending: true })
      .order('created_at', { ascending: true })
  );

  if (res && !res.error && Array.isArray(res.data)) {
    const map = {};
    res.data.forEach((row) => {
      const ingId = String(row.ingredient_id);
      if (!map[ingId]) map[ingId] = [];
      map[ingId].push({
        id: row.id,
        ingredientId: ingId,
        batchCode: row.batch_code,
        qty: Number(row.qty) || 0,
        initialQty: Number(row.initial_qty) || 0,
        unit: row.unit || 'pcs',
        purchasePrice: Number(row.purchase_price) || 0,
        entryDate: row.entry_date || '',
        expiryDate: row.expiry_date || '',
        stockerName: row.stocker_name || 'Stok Awal',
        notes: row.notes || '',
        disposedAsWaste: Boolean(row.disposed_as_waste),
        createdAt: row.created_at
      });
    });

    // Gabungkan fallback local jika ada item yang belum tersync ke DB
    Object.keys(localMap).forEach((k) => {
      if (!map[k] && Array.isArray(localMap[k]) && localMap[k].length > 0) {
        map[k] = localMap[k];
      }
    });

    writeLocalJson(INGREDIENT_BATCHES_KEY, map);
    return map;
  }

  return localMap;
}

export async function syncIngredientBatchesToDb(ingredientId, batches = [], options = {}) {
  if (!ingredientId) return true;
  const isReplay = Boolean(options?._isReplay);
  const cid = String(getActiveCompanyId() || '').trim();
  const key = String(ingredientId);
  const localMap = readLocalJson(INGREDIENT_BATCHES_KEY, {});
  localMap[key] = batches;
  writeLocalJson(INGREDIENT_BATCHES_KEY, localMap);

  if (!Array.isArray(batches) || batches.length === 0) return true;

  if (isEffectiveOffline()) {
    if (isReplay) return false;
    enqueueOfflineOperation(cid, {
      type: 'SYNC_INGREDIENT_BATCHES',
      dedupeKey: `batches:${key}`,
      payload: { ingredientId: key, batches }
    });
    return true;
  }

  const basePayload = batches.map((b) => ({
    id: String(b.id),
    ingredient_id: key,
    batch_code: b.batchCode || 'BATCH',
    qty: Math.max(0, Number(b.qty) || 0),
    initial_qty: Math.max(0, Number(b.initialQty ?? b.qty) || 0),
    unit: b.unit || 'pcs',
    entry_date: b.entryDate || null,
    expiry_date: b.expiryDate || null,
    stocker_name: b.stockerName || '',
    notes: b.notes || '',
    disposed_as_waste: Boolean(b.disposedAsWaste),
    updated_at: new Date().toISOString()
  }));

  const payloadWithPrice = basePayload.map((row, idx) => ({
    ...row,
    purchase_price: Math.max(0, Number(batches[idx]?.purchasePrice) || 0)
  }));

  let res = await runOptionalTableWrite('ingredient_batches', () =>
    supabase.from('ingredient_batches').upsert(payloadWithPrice, { onConflict: 'id' })
  );
  if (res?.error && !isNetworkOfflineError(res.error)) {
    res = await runOptionalTableWrite('ingredient_batches', () =>
      supabase.from('ingredient_batches').upsert(basePayload, { onConflict: 'id' })
    );
  }
  if (isReplay) {
    return Boolean(res && !res.error);
  }
  return true;
}

export async function fetchIngredients() {
  const cid = String(getActiveCompanyId() || '').trim();
  const manifest = getActiveWorkspaceManifest();
  if (!manifest) return [];
  const allowedIds = new Set((manifest.ingredientIds || []).map((id) => String(id)));
  if (allowedIds.size === 0) return [];

  if (isEffectiveOffline()) {
    return loadOfflineSnapshot(cid, 'ingredients', []);
  }

  let data = null;
  let error;
  let batchesMap = {};
  try {
    const [ingRes, bMap] = await Promise.all([
      supabase.from('ingredients').select('*'),
      fetchIngredientBatchesMap()
    ]);
    data = ingRes.data;
    error = ingRes.error;
    batchesMap = bMap;
  } catch (err) {
    error = err;
  }
  if (error) {
    if (isNetworkOfflineError(error)) {
      return loadOfflineSnapshot(cid, 'ingredients', []);
    }
    console.error('Gagal memuat bahan baku:', error.message);
    return loadOfflineSnapshot(cid, 'ingredients', []);
  }

  const localPriceMap = readLocalJson(PRICE_MAP_STORAGE_KEY, {});
  const localInitialMap = readLocalJson(INITIAL_PRICE_MAP_STORAGE_KEY, {});

  const mappedIngredients = (data || [])
    .filter((item) => allowedIds.has(String(item.id)))
    .map(item => {
    const dbMarketPrice =
      item.current_market_price !== undefined && item.current_market_price !== null
        ? Number(item.current_market_price)
        : null;
    const dbUnitPrice =
      item.unit_price !== undefined && item.unit_price !== null
        ? Number(item.unit_price)
        : null;
    const resolvedMarketPrice =
      dbMarketPrice !== null && dbMarketPrice > 0
        ? dbMarketPrice
        : dbUnitPrice !== null && dbUnitPrice > 0
        ? dbUnitPrice
        : Number(localPriceMap[String(item.id)] ?? 0);

    const dbInitialPrice =
      item.initial_purchase_price !== undefined && item.initial_purchase_price !== null
        ? Number(item.initial_purchase_price)
        : null;
    const cachedInitial = Number(localInitialMap[String(item.id)] ?? 0);
    const resolvedInitialPrice =
      dbInitialPrice !== null && dbInitialPrice > 0
        ? dbInitialPrice
        : cachedInitial > 0
        ? cachedInitial
        : resolvedMarketPrice;

    const existingBatches = batchesMap[String(item.id)];
    const baseItem = {
      id: item.id,
      name: item.name,
      stock: item.stock,
      unit: item.unit,
      minLimit: item.min_stock_threshold ?? item.min_limit ?? 5,
      unitPrice: resolvedMarketPrice,
      currentMarketPrice: resolvedMarketPrice,
      initialPurchasePrice: resolvedInitialPrice,
      expiryDate: item.expiry_date || item.expiryDate || '',
      entryDate: item.entry_date || item.entryDate || '',
      batches: Array.isArray(existingBatches) ? existingBatches : []
    };

    const hydratedBatches = ensureBatchesForIngredient(baseItem);
    const batchSummary = summarizeIngredientBatches({ ...baseItem, batches: hydratedBatches });

    return {
      ...baseItem,
      stock: existingBatches && existingBatches.length > 0 ? batchSummary.totalStock : item.stock,
      expiryDate: batchSummary.earliestActiveExpiryDate || baseItem.expiryDate,
      batches: hydratedBatches
    };
  });
  saveOfflineSnapshot(cid, 'ingredients', mappedIngredients);
  return mappedIngredients;
}

export async function updateIngredientStock(id, newStock, nextExpiryDate = null, options = {}) {
  if (!id || String(id).startsWith('SIM-') || String(id).startsWith('LOCITEM-')) return true;
  const isReplay = Boolean(options?._isReplay);
  const cid = String(getActiveCompanyId() || '').trim();
  const safeStock = Math.max(0, Number(newStock) || 0);
  const payload = { stock: safeStock };
  if (nextExpiryDate !== null && nextExpiryDate !== undefined) {
    const cleanExp = String(nextExpiryDate).trim();
    payload.expiry_date = cleanExp || null;
  }

  if (isEffectiveOffline()) {
    if (isReplay) return false;
    enqueueOfflineOperation(cid, {
      type: 'UPDATE_INGREDIENT_STOCK',
      dedupeKey: `ing:${id}`,
      payload: { id, newStock: safeStock, nextExpiryDate }
    });
    return true;
  }

  let error;
  try {
    const res = await supabase
      .from('ingredients')
      .update(payload)
      .eq('id', id);
    error = res.error;
  } catch (err) {
    error = err;
  }

  if (error && isNetworkOfflineError(error)) {
    if (isReplay) return false;
    enqueueOfflineOperation(cid, {
      type: 'UPDATE_INGREDIENT_STOCK',
      dedupeKey: `ing:${id}`,
      payload: { id, newStock: safeStock, nextExpiryDate }
    });
    return true;
  }

  // Fallback jika kolom expiry_date belum tersedia atau nilai tanggal ditolak
  if (error && Object.prototype.hasOwnProperty.call(payload, 'expiry_date')) {
    const retryStockOnly = await supabase
      .from('ingredients')
      .update({ stock: safeStock })
      .eq('id', id);
    error = retryStockOnly.error;
  }

  // Fallback jika kolom stock bertipe integer dan menerima angka desimal
  if (error && String(error.code) === '22P02' && !Number.isInteger(safeStock)) {
    const retryInt = await supabase
      .from('ingredients')
      .update({ stock: Math.round(safeStock) })
      .eq('id', id);
    error = retryInt.error;
  }

  if (error) {
    console.error('Gagal memperbarui stok:', error);
    return false;
  }
  return true;
}

export async function fetchProducts() {
  const cid = String(getActiveCompanyId() || '').trim();
  const manifest = getActiveWorkspaceManifest();
  if (!manifest) return [];
  const allowedIds = new Set((manifest.productIds || []).map((id) => String(id)));
  if (allowedIds.size === 0) return [];

  if (isEffectiveOffline()) {
    return loadOfflineSnapshot(cid, 'products', []);
  }

  let data = null;
  let error;
  try {
    const res = await supabase.from('products').select('*');
    data = res.data;
    error = res.error;
  } catch (err) {
    error = err;
  }
  if (error) {
    if (isNetworkOfflineError(error)) {
      return loadOfflineSnapshot(cid, 'products', []);
    }
    console.error('Gagal mengambil data produk:', error);
    return loadOfflineSnapshot(cid, 'products', []);
  }

  const localRetailMeta = readLocalJson(RETAIL_PRODUCTS_META_KEY, {});

  // Petakan properti dari database (snake_case) ke format frontend (camelCase)
  const mappedProducts = (data || [])
    .filter((item) => allowedIds.has(String(item.id)))
    .map(item => {
    const meta = localRetailMeta[String(item.id)] || {};
    const recipeArr = Array.isArray(item.recipe) ? item.recipe : [];
    const resolvedPurchasePrice =
      item.purchase_price !== undefined && item.purchase_price !== null && Number(item.purchase_price) > 0
        ? Number(item.purchase_price)
        : Number(meta.purchasePrice ?? 0);
    const resolvedStock =
      item.stock !== undefined && item.stock !== null
        ? Number(item.stock)
        : Number(meta.stock ?? 0);

    return {
      id: item.id,
      name: item.name,
      category: item.category,
      price: item.price,
      stock: resolvedStock,
      minLimit: Number(item.min_stock_threshold ?? meta.minLimit ?? 5),
      sku: item.sku || meta.sku || '',
      unit: item.unit || meta.unit || 'pcs',
      variantLabel: item.variant_label || meta.variantLabel || '',
      purchasePrice: resolvedPurchasePrice,
      productMode: item.product_mode || meta.productMode || (recipeArr.length > 0 ? 'fnb' : 'fnb'),
      image: item.image,
      recipe: recipeArr,
      expiryDate: item.expiry_date || item.expiryDate || ''
    };
  });
  saveOfflineSnapshot(cid, 'products', mappedProducts);
  return mappedProducts;
}

export async function updateRetailProductStock(productId, newStock, options = {}) {
  const isReplay = Boolean(options?._isReplay);
  const cid = String(getActiveCompanyId() || '').trim();
  const numericStock = Math.max(0, Number(newStock) || 0);
  const localMeta = readLocalJson(RETAIL_PRODUCTS_META_KEY, {});
  localMeta[String(productId)] = {
    ...(localMeta[String(productId)] || {}),
    stock: numericStock
  };
  writeLocalJson(RETAIL_PRODUCTS_META_KEY, localMeta);

  if (isEffectiveOffline()) {
    if (isReplay) return false;
    enqueueOfflineOperation(cid, {
      type: 'UPDATE_PRODUCT_STOCK',
      dedupeKey: `prod:${productId}`,
      payload: { productId, newStock: numericStock }
    });
    return true;
  }

  if (!isTableKnownUnavailable('products.retail_columns')) {
    try {
      const { error } = await supabase
        .from('products')
        .update({ stock: numericStock })
        .eq('id', productId);

      if (error && isNetworkOfflineError(error)) {
        if (isReplay) return false;
        enqueueOfflineOperation(cid, {
          type: 'UPDATE_PRODUCT_STOCK',
          dedupeKey: `prod:${productId}`,
          payload: { productId, newStock: numericStock }
        });
        return true;
      }

      if (error && (String(error.code) === 'PGRST204' || String(error.message || '').toLowerCase().includes('column'))) {
        markTableUnavailable('products.retail_columns');
      } else if (error && isReplay) {
        return false;
      }
    } catch (err) {
      if (isReplay) return false;
      if (isNetworkOfflineError(err)) {
        enqueueOfflineOperation(cid, {
          type: 'UPDATE_PRODUCT_STOCK',
          dedupeKey: `prod:${productId}`,
          payload: { productId, newStock: numericStock }
        });
      }
    }
  }
  return true;
}

export async function fetchRetailPurchasePriceHistory() {
  const manifest = getActiveWorkspaceManifest();
  if (!manifest) return [];
  const allowedProdIds = new Set((manifest.productIds || []).map((id) => String(id)));
  if (allowedProdIds.size === 0) return [];

  const res = await runOptionalTableRead('product_purchase_price_history', () =>
    supabase
      .from('product_purchase_price_history')
      .select('*')
      .order('changed_at', { ascending: false })
      .limit(60)
  );

  if (res && !res.error && Array.isArray(res.data)) {
    const mapped = res.data
      .filter((row) => allowedProdIds.has(String(row.product_id)))
      .map((row) => ({
        id: row.id,
        productId: row.product_id,
        productName: row.product_name,
        sku: row.sku || '',
        unit: row.unit || 'pcs',
        oldPrice: Number(row.old_price) || 0,
        newPrice: Number(row.new_price) || 0,
        changePct: Number(row.change_pct) || 0,
        notes: row.notes || 'Pembaruan harga beli supplier',
        changedBy: row.changed_by || 'Admin',
        changedAt: row.changed_at
      }));
    writeLocalJson(RETAIL_PRICE_HISTORY_KEY, mapped);
    return mapped;
  }

  return readLocalJson(RETAIL_PRICE_HISTORY_KEY, []).filter((row) =>
    allowedProdIds.has(String(row.productId))
  );
}

export async function recordRetailPurchasePriceChange({
  product,
  oldPrice,
  newPrice,
  notes = 'Pembaruan harga beli supplier',
  operatorName = 'Admin'
}) {
  const parsedOld = Number(oldPrice) || 0;
  const parsedNew = Math.max(0, Number(newPrice) || 0);
  const changePct =
    parsedOld > 0
      ? Number((((parsedNew - parsedOld) / parsedOld) * 100).toFixed(1))
      : parsedNew > 0
      ? 100
      : 0;

  const entry = {
    id: `RPRC-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    productId: product?.id || null,
    productName: product?.name || 'Produk Ritel',
    sku: product?.sku || '',
    unit: product?.unit || 'pcs',
    oldPrice: parsedOld,
    newPrice: parsedNew,
    changePct,
    notes: (notes || '').trim() || 'Pembaruan harga beli supplier',
    changedBy: operatorName,
    changedAt: new Date().toISOString()
  };

  const current = readLocalJson(RETAIL_PRICE_HISTORY_KEY, []);
  writeLocalJson(RETAIL_PRICE_HISTORY_KEY, [entry, ...current].slice(0, 60));

  await runOptionalTableWrite('product_purchase_price_history', () =>
    supabase.from('product_purchase_price_history').insert([
      {
        product_id: entry.productId,
        product_name: entry.productName,
        sku: entry.sku,
        unit: entry.unit,
        old_price: entry.oldPrice,
        new_price: entry.newPrice,
        change_pct: entry.changePct,
        notes: entry.notes,
        changed_by: entry.changedBy,
        changed_at: entry.changedAt
      }
    ])
  );

  return entry;
}

export async function saveProductWithRetailFields({
  formData,
  editingProduct,
  cleanRecipe = [],
  businessType = 'fnb',
  operatorName = 'Admin'
}) {
  const isRetailItem = businessType === 'retail' || formData.productMode === 'retail';
  const basePayload = {
    name: formData.name.trim(),
    category: formData.category,
    price: Number(formData.price),
    expiry_date: formData.expiryDate || null,
    image: formData.image || '/logo-stocko.png',
    recipe: isRetailItem ? [] : cleanRecipe
  };

  const retailPayload = {
    ...basePayload,
    sku: (formData.sku || '').trim(),
    unit: formData.unit || 'pcs',
    variant_label: (formData.variantLabel || '').trim(),
    purchase_price: Math.max(0, Number(formData.purchasePrice) || 0),
    stock: Math.max(0, Number(formData.stock) || 0),
    min_stock_threshold: Math.max(0, Number(formData.minLimit ?? 5)),
    product_mode: isRetailItem ? 'retail' : 'fnb'
  };

  let savedRow;
  let error;

  const tryWithExtended = !isTableKnownUnavailable('products.retail_columns');

  if (editingProduct) {
    const res = await supabase
      .from('products')
      .update(tryWithExtended ? retailPayload : basePayload)
      .eq('id', editingProduct.id)
      .select();

    if (res.error && tryWithExtended) {
      markTableUnavailable('products.retail_columns');
      const retry = await supabase
        .from('products')
        .update(basePayload)
        .eq('id', editingProduct.id)
        .select();
      savedRow = retry.data?.[0] || { ...basePayload, id: editingProduct.id };
      error = retry.error;
    } else {
      savedRow = res.data?.[0] || { ...basePayload, id: editingProduct.id };
      error = res.error;
    }
  } else {
    const res = await supabase
      .from('products')
      .insert([tryWithExtended ? retailPayload : basePayload])
      .select();

    if (res.error && tryWithExtended) {
      markTableUnavailable('products.retail_columns');
      const retry = await supabase
        .from('products')
        .insert([basePayload])
        .select();
      savedRow = retry.data?.[0] || null;
      error = retry.error;
    } else {
      savedRow = res.data?.[0] || null;
      error = res.error;
    }
  }

  if (error || !savedRow) {
    return { success: false, message: error?.message || 'Gagal menyimpan produk.' };
  }

  await registerCompanyProductId(savedRow.id);

  // Simpan selalu metadata ritel ke localStorage agar persisten meski kolom DB belum dimigrasi
  const localMeta = readLocalJson(RETAIL_PRODUCTS_META_KEY, {});
  localMeta[String(savedRow.id)] = {
    sku: retailPayload.sku,
    unit: retailPayload.unit,
    variantLabel: retailPayload.variant_label,
    purchasePrice: retailPayload.purchase_price,
    stock: retailPayload.stock,
    minLimit: retailPayload.min_stock_threshold,
    productMode: retailPayload.product_mode
  };
  writeLocalJson(RETAIL_PRODUCTS_META_KEY, localMeta);

  const productObj = {
    id: savedRow.id,
    name: savedRow.name,
    category: savedRow.category,
    price: savedRow.price,
    expiryDate: savedRow.expiry_date || '',
    image: savedRow.image,
    recipe: savedRow.recipe || [],
    sku: retailPayload.sku,
    unit: retailPayload.unit,
    variantLabel: retailPayload.variant_label,
    purchasePrice: retailPayload.purchase_price,
    stock: retailPayload.stock,
    minLimit: retailPayload.min_stock_threshold,
    productMode: retailPayload.product_mode
  };

  let priceHistoryEntry = null;
  const oldPurchasePrice = Number(editingProduct?.purchasePrice ?? 0);
  if (
    isRetailItem &&
    retailPayload.purchase_price !== oldPurchasePrice &&
    (editingProduct || retailPayload.purchase_price > 0)
  ) {
    priceHistoryEntry = await recordRetailPurchasePriceChange({
      product: productObj,
      oldPrice: oldPurchasePrice,
      newPrice: retailPayload.purchase_price,
      notes: formData.priceChangeNote || (editingProduct ? 'Pembaruan harga beli' : 'Harga beli awal'),
      operatorName
    });
  }

  return { success: true, product: productObj, priceHistoryEntry };
}

function sanitizeCartItemsForStorage(cartItems = []) {
  if (!Array.isArray(cartItems)) return [];
  return cartItems.map((item) => {
    if (!item || typeof item !== 'object') return item;
    const cleaned = { ...item };
    if (
      typeof cleaned.image === 'string' &&
      cleaned.image.startsWith('data:image/') &&
      cleaned.image.length > 2048
    ) {
      delete cleaned.image;
    }
    return cleaned;
  });
}

export async function saveTransaction(
  totalAmount,
  cartItems,
  tableNumber,
  paymentMethod = 'cash',
  metadata = {}
) {
  const cid = String(getActiveCompanyId() || '').trim();
  const safeCartItems = sanitizeCartItemsForStorage(cartItems);
  const createdAt = metadata.createdAt || new Date().toISOString();
  const basePayload = {
    total_amount: totalAmount,
    items: safeCartItems,
    table_number: tableNumber || 'Takeaway / Kasir',
    payment_method: paymentMethod,
    created_at: createdAt
  };

  const extendedPayload = {
    ...basePayload,
    outlet_name: metadata.outletName || null,
    location_id: metadata.locationId || null,
    order_channel: metadata.orderChannel || 'dine_in',
    payment_flow: metadata.paymentFlow || 'pay_first',
    payment_status: metadata.paymentStatus || 'paid',
    kitchen_status: metadata.kitchenStatus || 'served',
    cashier_id: metadata.cashierId || null,
    cashier_name: metadata.cashierName || 'Kasir Aktif',
    waste_cost: Number(metadata.wasteCost || 0),
    cancel_reason: metadata.cancelReason || null,
    revision_history: Array.isArray(metadata.revisionHistory) ? metadata.revisionHistory : []
  };

  const buildOfflineTxRow = () => {
    const offlineId = `OFFLINE-TX-${Date.now()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
    return {
      id: offlineId,
      ...extendedPayload,
      order_id: metadata.orderId || null,
      order_number: metadata.orderNumber || null,
      _offlinePending: true
    };
  };

  if (isEffectiveOffline() && !metadata._isReplay) {
    const offlineRow = buildOfflineTxRow();
    enqueueOfflineOperation(cid, {
      type: 'CREATE_TRANSACTION',
      payload: {
        totalAmount,
        cartItems: safeCartItems,
        tableNumber,
        paymentMethod,
        metadata: { ...metadata, createdAt }
      },
      previewRow: offlineRow
    });
    return [offlineRow];
  }

  let data = null;
  let error;
  try {
    const res = await supabase
      .from('transactions')
      .insert([extendedPayload])
      .select();
    data = res.data;
    error = res.error;
  } catch (err) {
    error = err;
  }

  if (error && isNetworkOfflineError(error) && !metadata._isReplay) {
    const offlineRow = buildOfflineTxRow();
    enqueueOfflineOperation(cid, {
      type: 'CREATE_TRANSACTION',
      payload: {
        totalAmount,
        cartItems: safeCartItems,
        tableNumber,
        paymentMethod,
        metadata: { ...metadata, createdAt }
      },
      previewRow: offlineRow
    });
    return [offlineRow];
  }

  if (error && !isNetworkOfflineError(error)) {
    const legacyExtended = { ...extendedPayload };
    delete legacyExtended.outlet_name;
    delete legacyExtended.location_id;
    const retryLegacy = await supabase.from('transactions').insert([legacyExtended]).select();
    data = retryLegacy.data;
    error = retryLegacy.error;
  }

  if (error && !isNetworkOfflineError(error)) {
    // Fallback bila kolom migrasi Iterasi 2 belum dijalankan di Supabase
    const retry = await supabase.from('transactions').insert([basePayload]).select();
    data = retry.data;
    error = retry.error;
  }

  if (error) {
    if (isNetworkOfflineError(error) && !metadata._isReplay) {
      const offlineRow = buildOfflineTxRow();
      enqueueOfflineOperation(cid, {
        type: 'CREATE_TRANSACTION',
        payload: {
          totalAmount,
          cartItems: safeCartItems,
          tableNumber,
          paymentMethod,
          metadata: { ...metadata, createdAt }
        },
        previewRow: offlineRow
      });
      return [offlineRow];
    }
    console.error('Gagal menyimpan transaksi:', error);
    return null;
  }

  if (Array.isArray(data) && data[0]?.id) {
    await registerCompanyTransactionId(data[0].id);
    const metaMap = readLocalJson(TX_META_STORAGE_KEY, {});
    metaMap[String(data[0].id)] = {
      order_id: metadata.orderId || null,
      order_number: metadata.orderNumber || null,
      outlet_name: metadata.outletName || null,
      location_id: metadata.locationId || null,
      order_channel: extendedPayload.order_channel,
      payment_flow: extendedPayload.payment_flow,
      payment_status: extendedPayload.payment_status,
      kitchen_status: extendedPayload.kitchen_status,
      cashier_id: extendedPayload.cashier_id,
      cashier_name: extendedPayload.cashier_name,
      waste_cost: extendedPayload.waste_cost,
      cancel_reason: extendedPayload.cancel_reason,
      revision_history: extendedPayload.revision_history
    };
    writeLocalJson(TX_META_STORAGE_KEY, metaMap);
    data[0] = { ...data[0], ...metaMap[String(data[0].id)] };
  }

  return data;
}

export const PAYMENT_METHOD_LABELS = {
  qris: 'QRIS',
  cash: 'Tunai',
  card: 'Kartu'
};

export function normalizePaymentMethodKey(method) {
  const m = String(method || '').toLowerCase().trim();
  if (m === 'qris') return 'qris';
  if (m === 'cash' || m === 'tunai') return 'cash';
  if (m === 'card' || m === 'kartu' || m === 'debit' || m === 'credit') return 'card';
  return m || 'cash';
}

export function formatPaymentMethodLabel(method) {
  const key = normalizePaymentMethodKey(method);
  return PAYMENT_METHOD_LABELS[key] || (method ? String(method).toUpperCase() : 'Tunai');
}

export async function updateTransactionPaymentMethod({
  transactionId,
  fromMethod,
  toMethod,
  reason = '',
  operatorName = 'Kasir Aktif',
  operatorRole = 'kasir',
  existingMeta = {}
}) {
  const normalizedFrom = normalizePaymentMethodKey(fromMethod);
  const normalizedTo = normalizePaymentMethodKey(toMethod);
  const changedAt = new Date().toISOString();
  const cleanReason =
    String(reason || '').trim() ||
    `Penggantian metode pembayaran ${formatPaymentMethodLabel(normalizedFrom)} ke ${formatPaymentMethodLabel(normalizedTo)}`;

  const isSimId = !transactionId || String(transactionId).startsWith('SIM-');
  let dbSynced = false;

  if (!isSimId) {
    const { error } = await supabase
      .from('transactions')
      .update({ payment_method: normalizedTo })
      .eq('id', transactionId);

    if (error) {
      console.warn('Pembaruan kolom payment_method di Supabase fallback ke metadata lokal:', error.message);
    } else {
      dbSynced = true;
    }
  }

  const metaMap = readLocalJson(TX_META_STORAGE_KEY, {});
  const prevStored = transactionId ? metaMap[String(transactionId)] || {} : {};
  const prevHistory = Array.isArray(prevStored.payment_method_history)
    ? prevStored.payment_method_history
    : Array.isArray(existingMeta?.payment_method_history)
    ? existingMeta.payment_method_history
    : [];

  const historyEntry = {
    id: `PM-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    fromMethod: normalizedFrom,
    toMethod: normalizedTo,
    fromLabel: formatPaymentMethodLabel(normalizedFrom),
    toLabel: formatPaymentMethodLabel(normalizedTo),
    reason: cleanReason,
    operatorName,
    operatorRole,
    changedAt
  };

  const originalMethod =
    prevStored.original_payment_method ||
    existingMeta?.original_payment_method ||
    normalizedFrom;

  const updatedMeta = {
    ...prevStored,
    payment_method: normalizedTo,
    original_payment_method: originalMethod,
    payment_method_changed_at: changedAt,
    payment_method_changed_by: operatorName,
    payment_method_change_reason: cleanReason,
    payment_method_history: [historyEntry, ...prevHistory]
  };

  if (transactionId && !isSimId) {
    metaMap[String(transactionId)] = updatedMeta;
    writeLocalJson(TX_META_STORAGE_KEY, metaMap);
  }

  return {
    success: true,
    dbSynced,
    historyEntry,
    updatedMeta
  };
}

// --- FUNGSI BARU UNTUK REPORTING ---
export async function fetchTransactions() {
  const cid = String(getActiveCompanyId() || '').trim();
  const manifest = getActiveWorkspaceManifest();
  if (!manifest && !cid) return [];
  const allowedTxIds = new Set((manifest?.transactionIds || []).map((id) => String(id)));
  const pendingOffline = getOfflinePendingTransactions(cid);

  if (isEffectiveOffline()) {
    const cached = loadOfflineSnapshot(cid, 'transactions', []);
    return [...pendingOffline, ...cached];
  }

  let data = null;
  let error;
  try {
    const res = await supabase
      .from('transactions')
      .select('*')
      .order('created_at', { ascending: false });
    data = res.data;
    error = res.error;
  } catch (err) {
    error = err;
  }

  if (error) {
    const cached = loadOfflineSnapshot(cid, 'transactions', []);
    return [...pendingOffline, ...cached];
  }

  const metaMap = readLocalJson(TX_META_STORAGE_KEY, {});
  const mapped = (data || [])
    .filter((row) => {
      if (allowedTxIds.has(String(row.id))) return true;
      if (cid && row.company_id && String(row.company_id) === cid) return true;
      return false;
    })
    .map((row) => ({
      ...row,
      ...(metaMap[String(row.id)] || {})
    }));

  saveOfflineSnapshot(cid, 'transactions', mapped);
  return [...pendingOffline, ...mapped];
}

/**
 * Sinkronkan seluruh antrean transaksi, stok, dan pengeluaran offline ke Supabase.
 */
export async function syncPendingOfflineOperations(companyId) {
  const cid = String(companyId || getActiveCompanyId() || '').trim();
  if (!cid) return { syncedCount: 0, failedCount: 0, syncedTransactionIds: [] };

  return flushOfflineQueue(cid, {
    CREATE_TRANSACTION: async (payload) => {
      const saved = await saveTransaction(
        payload.totalAmount,
        payload.cartItems,
        payload.tableNumber,
        payload.paymentMethod,
        { ...(payload.metadata || {}), _isReplay: true }
      );
      return Boolean(
        Array.isArray(saved) &&
          saved.length > 0 &&
          saved[0]?.id &&
          !String(saved[0].id).startsWith('OFFLINE-') &&
          !saved[0]?._offlinePending
      );
    },
    UPDATE_INGREDIENT_STOCK: async (payload) => {
      return updateIngredientStock(payload.id, payload.newStock, payload.nextExpiryDate, {
        _isReplay: true
      });
    },
    SYNC_INGREDIENT_BATCHES: async (payload) => {
      return syncIngredientBatchesToDb(payload.ingredientId, payload.batches || [], {
        _isReplay: true
      });
    },
    UPDATE_PRODUCT_STOCK: async (payload) => {
      return updateRetailProductStock(payload.productId, payload.newStock, {
        _isReplay: true
      });
    },
    SYNC_LOCATION_STOCKS: async (payload) => {
      const res = await syncLocationStocksToDb(
        payload.stocks || [],
        payload.targetLocationId || null,
        { _isReplay: true }
      );
      return Boolean(res?.ok);
    },
    CREATE_EXPENSE: async (payload) => {
      const saved = await createExpense(
        { ...(payload.expensePayload || {}), _isReplay: true },
        payload.operatorName || 'Admin'
      );
      return Boolean(saved && saved._dbConfirmed === true && !saved._offlinePending);
    }
  });
}

export async function registerUser(email, password) {
  const { data, error } = await supabase.auth.signUp({
    email,
    password
  });

  if (error) {
    console.error('Gagal melakukan registrasi:', error.message);
    return { success: false, message: error.message };
  }
  return { success: true, data };
}

// --- AUTHENTICATION LOGIN ---
export async function loginUser(identifier, password) {
  const raw = String(identifier || '').trim();
  const slug = raw
    .toLowerCase()
    .replace(/[^a-z0-9._-]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '');
  const resolvedEmail = raw.includes('@')
    ? raw.toLowerCase()
    : `${slug}@staff.stocko.app`;

  let data = null;
  let error = null;

  // Untuk login username karyawan: prioritaskan email aktif yang tercatat di user_roles
  // (mencegah login nyasar ke akun lama yang sudah dihapus bila username dipakai ulang)
  if (!raw.includes('@')) {
    const { data: candidates } = await supabase
      .from('user_roles')
      .select('email, is_active')
      .or(`full_name.ilike.${raw},email.eq.${resolvedEmail},email.ilike.${slug}__%@staff.stocko.app`)
      .order('is_active', { ascending: false })
      .limit(8);

    const activeEmails = (candidates || [])
      .filter((r) => r?.email && r.is_active !== false)
      .map((r) => String(r.email).toLowerCase());

    for (const candidateEmail of activeEmails) {
      const res = await supabase.auth.signInWithPassword({
        email: candidateEmail,
        password
      });
      if (!res.error && res.data?.user) {
        data = res.data;
        error = null;
        break;
      }
      error = res.error;
    }
  }

  if (!data?.user) {
    const res = await supabase.auth.signInWithPassword({
      email: resolvedEmail,
      password
    });
    data = res.data;
    error = res.error;
  }

  if (error) {
    console.error('Gagal login:', error.message);
    return { success: false, message: 'Username/Email atau kata sandi salah. Silakan coba lagi.' };
  }
  return { success: true, data };
}

export async function sendLoginOtp(email) {
  const cleanEmail = String(email || '').trim().toLowerCase();
  const { data, error } = await supabase.auth.signInWithOtp({
    email: cleanEmail,
    options: {
      shouldCreateUser: false
    }
  });

  if (error) {
    console.error('Gagal mengirim kode OTP login:', error.message);
    const lower = String(error.message || '').toLowerCase();
    return {
      success: false,
      message:
        lower.includes('signups not allowed') || lower.includes('user not found')
          ? 'Email admin belum terdaftar. Silakan daftar akun terlebih dahulu.'
          : error.message
    };
  }
  return { success: true, data };
}

export async function verifyLoginOtp(email, token) {
  const cleanEmail = String(email || '').trim().toLowerCase();
  const cleanToken = String(token || '').replace(/\s+/g, '');

  const { data, error } = await supabase.auth.verifyOtp({
    email: cleanEmail,
    token: cleanToken,
    type: 'email'
  });

  if (error) {
    console.error('Gagal memverifikasi kode OTP login:', error.message);
    const lower = String(error.message || '').toLowerCase();
    return {
      success: false,
      message: lower.includes('expired')
        ? 'Kode OTP sudah kedaluwarsa. Klik "Kirim Ulang Kode".'
        : 'Kode OTP tidak cocok. Periksa kembali kode di email Anda.'
    };
  }
  return { success: true, data };
}

// --- RESTOCK / CATAT BARANG MASUK ---
export async function recordRestock(ingredientId, addedQty, supplierName, notes) {
  const { error: logError } = await supabase
    .from('restock_logs')
    .insert([
      {
        ingredient_id: ingredientId,
        added_qty: addedQty,
        supplier: supplierName || 'Supplier Umum',
        notes: notes || 'Restock rutin',
        created_at: new Date()
      }
    ]);

  if (logError) {
    console.error('Gagal mencatat log restock:', logError.message);
  }

  const { data: currentIng, error: fetchError } = await supabase
    .from('ingredients')
    .select('stock')
    .eq('id', ingredientId)
    .single();

  if (fetchError) {
    return { success: false, message: fetchError.message };
  }

  const newStock = Number(currentIng.stock) + Number(addedQty);

  const { error: updateError } = await supabase
    .from('ingredients')
    .update({ stock: newStock })
    .eq('id', ingredientId);

  if (updateError) {
    return { success: false, message: updateError.message };
  }

  return { success: true, newStock };
}

// --- KELOLA KARYAWAN (ADMIN ONLY) ---

export async function fetchEmployees() {
  const { data, error } = await supabase.from('user_roles').select('*').order('email');
  if (error) {
    console.error('Gagal memuat karyawan:', error.message);
    return { success: false, message: error.message, data: [] };
  }
  return { success: true, data: data || [] };
}

export async function addEmployee(email, password, role) {
  // 1. Buat user di Auth (Trigger otomatis menulis ke user_roles berkat data.role)
  const { data, error } = await supabaseAdminAuth.auth.signUp({
    email,
    password,
    options: {
      data: {
        role: role
      }
    }
  });

  if (error) {
    console.error('Gagal membuat akun karyawan:', error.message);
    return { success: false, message: error.message };
  }
  return { success: true, data };
}

export async function deleteEmployeeRole(employeeId, email, role) {
  if ((role || '').toLowerCase() === 'superadmin') {
    return {
      success: false,
      code: 'PROTECTED_ROLE',
      message: 'Akun dengan role Superadmin dilindungi dan tidak dapat dihapus.'
    };
  }

  // 1. Hapus berdasarkan id (kecuali role superadmin) dan gunakan .select() untuk verifikasi
  if (employeeId) {
    const { data, error } = await supabase
      .from('user_roles')
      .delete()
      .eq('id', employeeId)
      .neq('role', 'superadmin')
      .select();

    if (error) {
      return { success: false, message: error.message };
    }
    if (data && data.length > 0) {
      return { success: true, deletedCount: data.length };
    }
  }

  // 2. Fallback: coba hapus berdasarkan email (kecuali role superadmin)
  if (email) {
    const { data: byEmailData, error: byEmailError } = await supabase
      .from('user_roles')
      .delete()
      .eq('email', email)
      .neq('role', 'superadmin')
      .select();

    if (byEmailError) {
      return { success: false, message: byEmailError.message };
    }
    if (byEmailData && byEmailData.length > 0) {
      return { success: true, deletedCount: byEmailData.length };
    }
  }

  // 3. Jika error null namun 0 baris terhapus, kemungkinan besar terblokir RLS atau belum login
  const { data: sessionData } = await supabase.auth.getSession();
  const hasSession = Boolean(sessionData?.session);

  return {
    success: false,
    code: hasSession ? 'RLS_BLOCKED' : 'NO_SESSION',
    message: hasSession
      ? 'Database Supabase menolak penghapusan (0 baris terhapus). Tabel user_roles belum memiliki RLS policy DELETE untuk Admin.'
      : 'Penghapusan gagal (0 baris terhapus). Anda belum login sebagai Admin atau kebijakan RLS DELETE pada tabel user_roles di Supabase belum diaktifkan.'
  };
}

// --- HARGA BAHAN BAKU, RIWAYAT HARGA, & LOG MUTASI ---

export async function fetchPriceHistory() {
  const manifest = getActiveWorkspaceManifest();
  if (!manifest) {
    return { success: true, persistedInDb: false, data: [] };
  }
  const allowedIngIds = new Set((manifest.ingredientIds || []).map((id) => String(id)));
  if (allowedIngIds.size === 0) {
    return { success: true, persistedInDb: false, data: [] };
  }

  const res = await runOptionalTableRead('ingredient_price_history', () =>
    supabase
      .from('ingredient_price_history')
      .select('*')
      .order('changed_at', { ascending: false })
      .limit(50)
  );

  if (res && !res.error && Array.isArray(res.data)) {
    return {
      success: true,
      persistedInDb: true,
      data: res.data
        .filter((row) => allowedIngIds.has(String(row.ingredient_id)))
        .map(row => ({
          id: row.id,
          ingredientId: row.ingredient_id,
          ingredientName: row.ingredient_name,
          unit: row.unit,
          oldPrice: Number(row.old_price) || 0,
          newPrice: Number(row.new_price) || 0,
          changePct: Number(row.change_pct) || 0,
          notes: row.notes || 'Pembaruan harga pasar',
          changedAt: row.changed_at
        }))
    };
  }

  return {
    success: true,
    persistedInDb: false,
    data: readLocalJson(PRICE_HISTORY_STORAGE_KEY, []).filter((row) =>
      allowedIngIds.has(String(row.ingredientId))
    )
  };
}

export async function updateIngredientPrice({
  ingredient,
  newPrice,
  initialPrice,
  notes = 'Pembaruan harga pasar'
}) {
  if (!ingredient) return { success: false, message: 'Bahan baku tidak ditemukan.' };

  const cleanName = String(ingredient.name || '').split(' | ')[0].trim();
  const oldPrice = Number(
    ingredient.currentMarketPrice ?? ingredient.unitPrice ?? ingredient.unit_price ?? 0
  );
  const parsedNewPrice = Math.max(0, Number(newPrice) || 0);

  const existingInitial = Number(
    ingredient.initialPurchasePrice ?? ingredient.initial_purchase_price ?? 0
  );
  const resolvedInitialPrice =
    initialPrice !== undefined && initialPrice !== null && initialPrice !== ''
      ? Math.max(0, Number(initialPrice) || 0)
      : existingInitial > 0
      ? existingInitial
      : oldPrice > 0
      ? oldPrice
      : parsedNewPrice;

  const changePct =
    oldPrice > 0
      ? Number((((parsedNewPrice - oldPrice) / oldPrice) * 100).toFixed(1))
      : parsedNewPrice > 0
      ? 100
      : 0;

  const historyEntry = {
    id: `PRC-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    ingredientId: ingredient.id,
    ingredientName: cleanName,
    unit: ingredient.unit || 'pcs',
    oldPrice,
    newPrice: parsedNewPrice,
    changePct,
    notes: notes.trim() || 'Pembaruan harga pasar',
    changedAt: new Date().toISOString()
  };

  // Simpan selalu di cache lokal agar persisten meski kolom Supabase belum dimigrasi
  const localMap = readLocalJson(PRICE_MAP_STORAGE_KEY, {});
  localMap[String(ingredient.id)] = parsedNewPrice;
  writeLocalJson(PRICE_MAP_STORAGE_KEY, localMap);

  const localInitialMap = readLocalJson(INITIAL_PRICE_MAP_STORAGE_KEY, {});
  localInitialMap[String(ingredient.id)] = resolvedInitialPrice;
  writeLocalJson(INITIAL_PRICE_MAP_STORAGE_KEY, localInitialMap);

  const localHistory = readLocalJson(PRICE_HISTORY_STORAGE_KEY, []);
  const nextLocalHistory = [historyEntry, ...localHistory].slice(0, 60);
  writeLocalJson(PRICE_HISTORY_STORAGE_KEY, nextLocalHistory);

  // Coba tulis ke kolom & tabel PostgreSQL/Supabase
  let persistedInDb = false;
  if (!isTableKnownUnavailable('ingredients.unit_price')) {
    const splitPayload = {
      unit_price: parsedNewPrice,
      current_market_price: parsedNewPrice,
      initial_purchase_price: resolvedInitialPrice
    };
    const useSplitCols = !isTableKnownUnavailable('ingredients.price_split');
    let ingRes = await supabase
      .from('ingredients')
      .update(useSplitCols ? splitPayload : { unit_price: parsedNewPrice })
      .eq('id', ingredient.id);

    if (ingRes.error && useSplitCols) {
      markTableUnavailable('ingredients.price_split');
      ingRes = await supabase
        .from('ingredients')
        .update({ unit_price: parsedNewPrice })
        .eq('id', ingredient.id);
    }

    if (ingRes.error) {
      markTableUnavailable('ingredients.unit_price');
    } else {
      const histRes = await runOptionalTableWrite('ingredient_price_history', () =>
        supabase.from('ingredient_price_history').insert([
          {
            ingredient_id: ingredient.id,
            ingredient_name: cleanName,
            unit: ingredient.unit || 'pcs',
            old_price: oldPrice,
            new_price: parsedNewPrice,
            change_pct: changePct,
            notes: historyEntry.notes
          }
        ])
      );
      if (histRes && !histRes.error) {
        persistedInDb = true;
      }
    }
  }

  return {
    success: true,
    persistedInDb,
    entry: historyEntry,
    initialPurchasePrice: resolvedInitialPrice,
    currentMarketPrice: parsedNewPrice
  };
}

export async function saveIngredientInitialPrice(ingredientId, initialPrice, currentMarketPrice = null) {
  if (!ingredientId) return;
  const parsedInitial = Math.max(0, Number(initialPrice) || 0);
  const localInitialMap = readLocalJson(INITIAL_PRICE_MAP_STORAGE_KEY, {});
  localInitialMap[String(ingredientId)] = parsedInitial;
  writeLocalJson(INITIAL_PRICE_MAP_STORAGE_KEY, localInitialMap);

  const payload = { initial_purchase_price: parsedInitial };
  if (currentMarketPrice !== null && currentMarketPrice !== undefined) {
    const parsedMarket = Math.max(0, Number(currentMarketPrice) || 0);
    payload.current_market_price = parsedMarket;
    payload.unit_price = parsedMarket;
    const localMap = readLocalJson(PRICE_MAP_STORAGE_KEY, {});
    localMap[String(ingredientId)] = parsedMarket;
    writeLocalJson(PRICE_MAP_STORAGE_KEY, localMap);
  }

  if (
    !isTableKnownUnavailable('ingredients.price_split') &&
    !String(ingredientId).startsWith('SIM-') &&
    !String(ingredientId).startsWith('LOCITEM-')
  ) {
    const { error } = await supabase.from('ingredients').update(payload).eq('id', ingredientId);
    if (error) {
      markTableUnavailable('ingredients.price_split');
    }
  }
}

export async function seedMarketPricesForMissing(ingredients = []) {
  const missing = ingredients.filter(
    i => !(Number(i.currentMarketPrice ?? i.unitPrice) > 0)
  );
  if (missing.length === 0) return { updated: [...ingredients], entries: [] };

  const updated = [...ingredients];
  const entries = [];

  for (const ing of missing) {
    const suggested = suggestMarketPrice(ing.name, ing.unit);
    const res = await updateIngredientPrice({
      ingredient: ing,
      newPrice: suggested,
      initialPrice: Number(ing.initialPurchasePrice || 0) > 0 ? ing.initialPurchasePrice : suggested,
      notes: 'Inisialisasi harga referensi pasar'
    });
    if (res.success) {
      const idx = updated.findIndex(x => String(x.id) === String(ing.id));
      if (idx >= 0) {
        updated[idx] = {
          ...updated[idx],
          unitPrice: suggested,
          currentMarketPrice: suggested,
          initialPurchasePrice: res.initialPurchasePrice
        };
      }
      entries.push(res.entry);
    }
  }

  return { updated, entries };
}

export async function syncMenuRecipesToDb(productId, recipe = [], ingredients = []) {
  if (!productId || !Array.isArray(recipe) || isTableKnownUnavailable('menu_recipes')) return;
  const delRes = await runOptionalTableWrite('menu_recipes', () =>
    supabase.from('menu_recipes').delete().eq('product_id', productId)
  );
  if (!delRes || recipe.length === 0) return;

  const rows = recipe
    .filter(r => r?.name && Number(r.qty) > 0)
    .map(r => {
      const clean = String(r.name).split(' | ')[0].toLowerCase().trim();
      const found = ingredients.find(i => (i.name || '').toLowerCase().includes(clean));
      const numericIngId =
        found?.id !== undefined && found?.id !== null && /^\d+$/.test(String(found.id).trim())
          ? Number(found.id)
          : null;
      return {
        product_id: productId,
        ingredient_id: numericIngId,
        ingredient_name: String(r.name).split(' | ')[0].trim(),
        qty: Number(r.qty),
        unit: r.unit || 'gram'
      };
    });

  if (rows.length > 0) {
    await runOptionalTableWrite('menu_recipes', () => supabase.from('menu_recipes').insert(rows));
  }
}

export async function recordStockMutationLog(entry) {
  const numericIngId =
    entry?.ingredientId !== undefined &&
    entry?.ingredientId !== null &&
    /^\d+$/.test(String(entry.ingredientId).trim())
      ? Number(entry.ingredientId)
      : null;
  await runOptionalTableWrite('stock_logs', () =>
    supabase.from('stock_logs').insert([
      {
        ingredient_id: numericIngId,
        item_name: entry.itemName,
        mutation_type: entry.type,
        qty_label: entry.qty,
        outlet: entry.outlet || 'Cabang Utama - Makassar',
        note: entry.note || ''
      }
    ])
  );
}


// =========================================================================
// ITERASI 2: WORKFLOW SETTINGS, ORDERS/KDS, AUDIT TRAIL & SEASONAL EVENTS
// =========================================================================

export const DEFAULT_MERCHANT_SETTINGS = {
  businessType: 'fnb', // 'fnb' | 'retail'
  fnbServiceMode: 'dine_in_take_away', // 'dine_in_take_away' | 'take_away_only'
  defaultOrderChannel: 'dine_in',
  paymentFlow: 'pay_first',
  closedKitchenEnabled: true,
  requireCashierShift: true
};

export async function fetchMerchantSettings() {
  const manifest = getActiveWorkspaceManifest();
  if (manifest) {
    const fnbServiceMode = manifest.fnbServiceMode || 'dine_in_take_away';
    const isTakeAwayOnly =
      (manifest.businessType || 'fnb') === 'fnb' && fnbServiceMode === 'take_away_only';
    return {
      ...DEFAULT_MERCHANT_SETTINGS,
      businessType: manifest.businessType || 'fnb',
      fnbServiceMode,
      defaultOrderChannel: isTakeAwayOnly
        ? 'take_away'
        : manifest.defaultOrderChannel || 'dine_in',
      paymentFlow: manifest.paymentFlow || 'pay_first'
    };
  }
  return readLocalJson(MERCHANT_SETTINGS_STORAGE_KEY, DEFAULT_MERCHANT_SETTINGS);
}

export async function saveMerchantSettings(settings) {
  const merged = {
    ...DEFAULT_MERCHANT_SETTINGS,
    ...settings
  };
  const isTakeAwayOnly =
    merged.businessType === 'fnb' && merged.fnbServiceMode === 'take_away_only';
  const normalized = {
    ...merged,
    defaultOrderChannel:
      isTakeAwayOnly && merged.defaultOrderChannel === 'dine_in'
        ? 'take_away'
        : merged.defaultOrderChannel
  };
  writeLocalJson(MERCHANT_SETTINGS_STORAGE_KEY, normalized);

  const cid = getActiveCompanyId();
  if (cid) {
    await updateWorkspaceManifest((m) => ({
      ...m,
      businessType: normalized.businessType,
      fnbServiceMode: normalized.fnbServiceMode,
      defaultOrderChannel: normalized.defaultOrderChannel,
      paymentFlow: normalized.paymentFlow
    }));
  }
  return normalized;
}

function mapDbOrderToClient(row) {
  return {
    id: row.id,
    orderNumber: row.order_number,
    orderChannel: row.order_channel || 'dine_in',
    paymentFlow: row.payment_flow || 'pay_first',
    orderStatus: row.order_status || 'open',
    paymentStatus: row.payment_status || 'unpaid',
    kitchenStatus: row.kitchen_status || 'queued',
    paymentMethod: row.payment_method || 'cash',
    tableNumber: row.table_number || 'Kasir Utama',
    customerName: row.customer_name || '',
    totalAmount: Number(row.total_amount) || 0,
    wasteCost: Number(row.waste_cost) || 0,
    cashierId: row.cashier_id || 'kasir-shift',
    cashierName: row.cashier_name || 'Kasir Aktif',
    stockDeducted: Boolean(row.stock_deducted),
    items: Array.isArray(row.items) ? row.items : [],
    revisionHistory: Array.isArray(row.revision_history) ? row.revision_history : [],
    cancelReason: row.cancel_reason || '',
    outlet: row.outlet || 'Cabang Utama - Makassar',
    createdAt: row.created_at,
    updatedAt: row.updated_at || row.created_at
  };
}

function mapClientOrderToDb(order) {
  return {
    id: order.id,
    order_number: order.orderNumber,
    order_channel: order.orderChannel,
    payment_flow: order.paymentFlow,
    order_status: order.orderStatus,
    payment_status: order.paymentStatus,
    kitchen_status: order.kitchenStatus,
    payment_method: order.paymentMethod,
    table_number: order.tableNumber,
    customer_name: order.customerName || '',
    total_amount: Number(order.totalAmount) || 0,
    waste_cost: Number(order.wasteCost) || 0,
    cashier_id: order.cashierId || null,
    cashier_name: order.cashierName || 'Kasir Aktif',
    stock_deducted: Boolean(order.stockDeducted),
    items: order.items || [],
    revision_history: order.revisionHistory || [],
    cancel_reason: order.cancelReason || '',
    outlet: order.outlet || 'Cabang Utama - Makassar',
    created_at: order.createdAt || new Date().toISOString(),
    updated_at: order.updatedAt || new Date().toISOString()
  };
}

function sanitizeOrderForStorage(order) {
  if (!order || typeof order !== 'object') return order;
  return {
    ...order,
    items: sanitizeCartItemsForStorage(order.items || [])
  };
}

export async function fetchOrders({ refreshManifest = false } = {}) {
  const cid = getActiveCompanyId();
  const manifest = refreshManifest
    ? await refreshWorkspaceManifestFromDb(cid)
    : getActiveWorkspaceManifest();
  if (!manifest && !cid) return [];
  const allowedOrderIds = new Set((manifest?.orderIds || []).map((id) => String(id)));

  const res = await runOptionalTableRead('orders', () =>
    supabase.from('orders').select('*').order('created_at', { ascending: false }).limit(100)
  );

  if (res && !res.error && Array.isArray(res.data)) {
    const mapped = res.data
      .filter((row) => {
        if (allowedOrderIds.has(String(row.id))) return true;
        if (cid && row.company_id && String(row.company_id) === String(cid)) return true;
        return false;
      })
      .map(mapDbOrderToClient)
      .map(sanitizeOrderForStorage);
    writeLocalJson(ORDERS_STORAGE_KEY, mapped);
    return mapped;
  }
  return readLocalJson(ORDERS_STORAGE_KEY, []).filter((o) =>
    allowedOrderIds.has(String(o.id))
  );
}

export async function createOrderRecord(order) {
  const safeOrder = sanitizeOrderForStorage(order);
  await registerCompanyOrderId(safeOrder.id);
  const local = readLocalJson(ORDERS_STORAGE_KEY, []).map(sanitizeOrderForStorage);
  const nextLocal = [safeOrder, ...local.filter((o) => o.id !== safeOrder.id)].slice(0, 100);
  writeLocalJson(ORDERS_STORAGE_KEY, nextLocal);

  await runOptionalTableWrite('orders', () =>
    supabase.from('orders').upsert(mapClientOrderToDb(safeOrder))
  );
  return safeOrder;
}

export async function updateOrderRecord(order) {
  const safeOrder = sanitizeOrderForStorage(order);
  const local = readLocalJson(ORDERS_STORAGE_KEY, []).map(sanitizeOrderForStorage);
  const nextLocal = local.map((o) => (o.id === safeOrder.id ? safeOrder : o));
  if (!nextLocal.some((o) => o.id === safeOrder.id)) {
    nextLocal.unshift(safeOrder);
  }
  writeLocalJson(ORDERS_STORAGE_KEY, nextLocal.slice(0, 100));

  await runOptionalTableWrite('orders', () =>
    supabase.from('orders').upsert(mapClientOrderToDb(safeOrder))
  );
  return safeOrder;
}

function mapDbAuditLogToClient(row = {}) {
  const actorName = row.user_name || 'Admin Operasional';
  const actorRole = row.role || 'superadmin';
  return {
    id: String(row.id || `AUD-${Date.now()}`),
    userId: row.user_id || 'operator-active',
    userName: actorName,
    role: actorRole,
    cashierName:
      row.cashier_name || (actorRole === 'kasir' || row.entity_type === 'order' ? actorName : ''),
    stockerName:
      row.stocker_name ||
      (actorRole === 'stocker' || (row.entity_type === 'ingredient' && actorRole !== 'kasir')
        ? actorName
        : ''),
    actionType: row.action_type || 'Manual Adjustment',
    entityType: row.entity_type || 'ingredient',
    entityId: row.entity_id ? String(row.entity_id) : '',
    entityName: row.entity_name || '-',
    beforeValue: row.before_value !== undefined && row.before_value !== null ? String(row.before_value) : '-',
    afterValue: row.after_value !== undefined && row.after_value !== null ? String(row.after_value) : '-',
    deltaLabel: row.delta_label || '',
    reason: row.reason || '-',
    outlet: row.outlet || 'Cabang Utama - Makassar',
    createdAt: row.created_at || new Date().toISOString()
  };
}

export async function fetchAuditLogs() {
  const cid = String(getActiveCompanyId() || '').trim();
  const manifest = getActiveWorkspaceManifest();
  if (!manifest && !cid) return [];

  const res = await runOptionalTableRead('audit_logs', () => {
    let query = supabase
      .from('audit_logs')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(250);
    if (cid) query = query.eq('company_id', cid);
    return query;
  });

  if (res && !res.error && Array.isArray(res.data)) {
    const mapped = res.data.map(mapDbAuditLogToClient);
    writeLocalJson(AUDIT_LOGS_STORAGE_KEY, mapped);
    return mapped;
  }

  return readLocalJson(AUDIT_LOGS_STORAGE_KEY, []);
}

export async function recordAuditLog(entry) {
  const actorName = entry.userName || 'Admin Operasional';
  const actorRole = entry.role || 'superadmin';
  const resolvedCashierName =
    entry.cashierName || (actorRole === 'kasir' || entry.entityType === 'order' ? actorName : '');
  const resolvedStockerName =
    entry.stockerName || (actorRole === 'stocker' || (entry.entityType === 'ingredient' && actorRole !== 'kasir') ? actorName : '');

  const record = {
    id: `AUD-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    userId: entry.userId || 'operator-active',
    userName: actorName,
    role: actorRole,
    cashierName: resolvedCashierName,
    stockerName: resolvedStockerName,
    actionType: entry.actionType || 'Manual Adjustment',
    entityType: entry.entityType || 'ingredient',
    entityId: entry.entityId ? String(entry.entityId) : '',
    entityName: entry.entityName || '-',
    beforeValue: entry.beforeValue !== undefined ? String(entry.beforeValue) : '-',
    afterValue: entry.afterValue !== undefined ? String(entry.afterValue) : '-',
    deltaLabel: entry.deltaLabel || '',
    reason: entry.reason || '-',
    outlet: entry.outlet || 'Cabang Utama - Makassar',
    createdAt: new Date().toISOString()
  };

  const local = readLocalJson(AUDIT_LOGS_STORAGE_KEY, []);
  writeLocalJson(AUDIT_LOGS_STORAGE_KEY, [record, ...local].slice(0, 250));

  const cid = String(getActiveCompanyId() || '').trim();
  const basePayload = {
    user_id: record.userId,
    user_name: record.userName,
    role: record.role,
    action_type: record.actionType,
    entity_type: record.entityType,
    entity_id: record.entityId,
    entity_name: record.entityName,
    before_value: record.beforeValue,
    after_value: record.afterValue,
    delta_label: record.deltaLabel,
    reason: record.reason,
    outlet: record.outlet,
    created_at: record.createdAt
  };
  const extendedPayload = {
    ...basePayload,
    ...(cid ? { company_id: cid } : {}),
    cashier_name: record.cashierName,
    stocker_name: record.stockerName
  };

  await runOptionalTableWrite('audit_logs', async () => {
    const res = await supabase.from('audit_logs').insert([extendedPayload]);
    if (!res.error) return res;
    return supabase.from('audit_logs').insert([basePayload]);
  });

  return record;
}

function mapDbStockMovementToClient(row = {}) {
  const actorName = row.user_name || 'Admin Operasional';
  const actorRole = row.role || 'superadmin';
  const movementType = row.movement_type || 'MANUAL_ADJUSTMENT';
  return {
    id: String(row.id || `MOV-${Date.now()}`),
    ingredientId: row.ingredient_id ? String(row.ingredient_id) : null,
    ingredientName: row.ingredient_name || 'Bahan Baku',
    movementType,
    qtyChange: Number(row.qty_change) || 0,
    beforeStock: Number(row.before_stock) || 0,
    afterStock: Number(row.after_stock) || 0,
    unit: row.unit || 'pcs',
    costImpact: Number(row.cost_impact) || 0,
    orderId: row.order_id || null,
    userId: row.user_id || 'operator-active',
    userName: actorName,
    role: actorRole,
    cashierName:
      row.cashier_name || (actorRole === 'kasir' || movementType === 'BOM_SALE' ? actorName : ''),
    stockerName:
      row.stocker_name || (actorRole === 'stocker' || movementType !== 'BOM_SALE' ? actorName : ''),
    reason: row.reason || '',
    createdAt: row.created_at || new Date().toISOString()
  };
}

export async function fetchStockMovements() {
  const cid = String(getActiveCompanyId() || '').trim();
  const manifest = getActiveWorkspaceManifest();
  if (!manifest && !cid) return [];

  const res = await runOptionalTableRead('stock_movements', () => {
    let query = supabase
      .from('stock_movements')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(250);
    if (cid) query = query.eq('company_id', cid);
    return query;
  });

  if (res && !res.error && Array.isArray(res.data)) {
    const mapped = res.data.map(mapDbStockMovementToClient);
    writeLocalJson(STOCK_MOVEMENTS_STORAGE_KEY, mapped);
    return mapped;
  }

  return readLocalJson(STOCK_MOVEMENTS_STORAGE_KEY, []);
}

export async function recordStockMovement(entry) {
  const actorName = entry.userName || 'Admin Operasional';
  const actorRole = entry.role || 'superadmin';
  const resolvedCashierName =
    entry.cashierName || (actorRole === 'kasir' || entry.movementType === 'BOM_SALE' ? actorName : '');
  const resolvedStockerName =
    entry.stockerName || (actorRole === 'stocker' || entry.movementType !== 'BOM_SALE' ? actorName : '');

  const record = {
    id: `MOV-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    ingredientId: entry.ingredientId ? String(entry.ingredientId) : null,
    ingredientName: entry.ingredientName || 'Bahan Baku',
    movementType: entry.movementType || 'MANUAL_ADJUSTMENT',
    qtyChange: Number(entry.qtyChange) || 0,
    beforeStock: Number(entry.beforeStock) || 0,
    afterStock: Number(entry.afterStock) || 0,
    unit: entry.unit || 'pcs',
    costImpact: Number(entry.costImpact) || 0,
    orderId: entry.orderId || null,
    userId: entry.userId || 'operator-active',
    userName: actorName,
    role: actorRole,
    cashierName: resolvedCashierName,
    stockerName: resolvedStockerName,
    reason: entry.reason || '',
    createdAt: new Date().toISOString()
  };

  const local = readLocalJson(STOCK_MOVEMENTS_STORAGE_KEY, []);
  writeLocalJson(STOCK_MOVEMENTS_STORAGE_KEY, [record, ...local].slice(0, 250));

  const cid = String(getActiveCompanyId() || '').trim();
  const basePayload = {
    ingredient_id: record.ingredientId,
    ingredient_name: record.ingredientName,
    movement_type: record.movementType,
    qty_change: record.qtyChange,
    before_stock: record.beforeStock,
    after_stock: record.afterStock,
    unit: record.unit,
    cost_impact: record.costImpact,
    order_id: record.orderId,
    user_id: record.userId,
    user_name: record.userName,
    role: record.role,
    reason: record.reason,
    created_at: record.createdAt
  };
  const extendedPayload = {
    ...basePayload,
    ...(cid ? { company_id: cid } : {}),
    cashier_name: record.cashierName,
    stocker_name: record.stockerName
  };

  await runOptionalTableWrite('stock_movements', async () => {
    const res = await supabase.from('stock_movements').insert([extendedPayload]);
    if (!res.error) return res;
    return supabase.from('stock_movements').insert([basePayload]);
  });

  return record;
}

export async function fetchSeasonalEvents() {
  const res = await runOptionalTableRead('seasonal_events', () =>
    supabase.from('seasonal_events').select('*').order('start_date', { ascending: true })
  );

  if (res && !res.error && Array.isArray(res.data) && res.data.length > 0) {
    const mapped = res.data.map((row) => ({
      id: row.id,
      name: row.name,
      category: row.category || 'holiday',
      startDate: row.start_date,
      endDate: row.end_date,
      expectedLiftPct: Number(row.expected_lift_pct) || 0,
      notes: row.notes || ''
    }));
    writeLocalJson(SEASONAL_EVENTS_STORAGE_KEY, mapped);
    return mapped;
  }

  const cached = readLocalJson(SEASONAL_EVENTS_STORAGE_KEY, null);
  if (Array.isArray(cached) && cached.length > 0) return cached;
  writeLocalJson(SEASONAL_EVENTS_STORAGE_KEY, DEFAULT_SEASONAL_EVENTS);
  return DEFAULT_SEASONAL_EVENTS;
}

export async function createSeasonalEvent(evt, operatorName = 'Owner') {
  const newEvt = {
    id: `EVT-${Date.now()}`,
    name: evt.name.trim(),
    category: evt.category || 'holiday',
    startDate: evt.startDate,
    endDate: evt.endDate,
    expectedLiftPct: Number(evt.expectedLiftPct) || 0,
    notes: (evt.notes || '').trim()
  };

  const current = readLocalJson(SEASONAL_EVENTS_STORAGE_KEY, DEFAULT_SEASONAL_EVENTS);
  const next = [...current, newEvt];
  writeLocalJson(SEASONAL_EVENTS_STORAGE_KEY, next);

  await runOptionalTableWrite('seasonal_events', () =>
    supabase.from('seasonal_events').insert([
      {
        name: newEvt.name,
        category: newEvt.category,
        start_date: newEvt.startDate,
        end_date: newEvt.endDate,
        expected_lift_pct: newEvt.expectedLiftPct,
        notes: newEvt.notes,
        created_by: operatorName
      }
    ])
  );

  return newEvt;
}

export async function deleteSeasonalEvent(eventId) {
  const current = readLocalJson(SEASONAL_EVENTS_STORAGE_KEY, DEFAULT_SEASONAL_EVENTS);
  const next = current.filter((e) => String(e.id) !== String(eventId));
  writeLocalJson(SEASONAL_EVENTS_STORAGE_KEY, next);

  await runOptionalTableWrite('seasonal_events', () =>
    supabase.from('seasonal_events').delete().eq('id', eventId)
  );
  return next;
}

export async function fetchDailySalesHistory() {
  const cid = String(getActiveCompanyId() || '').trim();
  const manifest = getActiveWorkspaceManifest();
  if (!manifest && !cid) return [];

  const res = await runOptionalTableRead('daily_sales_history', () => {
    let query = supabase
      .from('daily_sales_history')
      .select('*')
      .order('sales_date', { ascending: false })
      .limit(400);
    if (cid) query = query.eq('company_id', cid);
    return query;
  });

  if (res && !res.error && Array.isArray(res.data)) {
    const mapped = res.data.map((row) => ({
      salesDate: row.sales_date,
      menuId: row.menu_id,
      menuName: row.menu_name,
      category: row.category || 'Umum',
      quantitySold: Number(row.quantity_sold) || 0,
      totalRevenue: Number(row.total_revenue) || 0,
      estimatedProfit: Number(row.estimated_profit) || 0,
      transactionsCount: Number(row.transactions_count) || 1,
      holidayLabel: row.holiday_label || '',
      isHoliday: Boolean(row.is_holiday),
      outlet: row.outlet || 'Semua Cabang (Terpusat)'
    }));
    writeLocalJson(DAILY_SALES_HISTORY_KEY, mapped);
    return mapped;
  }

  return readLocalJson(DAILY_SALES_HISTORY_KEY, []);
}

export async function syncDailySalesHistoryEntries(entries = [], outlet = 'Semua Cabang (Terpusat)') {
  if (!Array.isArray(entries) || entries.length === 0) return;

  writeLocalJson(DAILY_SALES_HISTORY_KEY, entries.slice(0, 400));

  const cid = String(getActiveCompanyId() || '').trim();
  const basePayload = entries.slice(0, 200).map((e) => ({
    sales_date: e.salesDate,
    menu_id: String(e.menuId || e.menuName || '').toLowerCase(),
    menu_name: e.menuName,
    category: e.category || 'Umum',
    quantity_sold: Number(e.quantitySold) || 0,
    total_revenue: Math.round(Number(e.totalRevenue) || 0),
    estimated_profit: Math.round(Number(e.estimatedProfit) || 0),
    transactions_count: Number(e.transactionsCount) || 1,
    holiday_label: e.holidayLabel || '',
    is_holiday: Boolean(e.isHoliday),
    outlet,
    updated_at: new Date().toISOString()
  }));

  const payloadWithCompany = cid
    ? basePayload.map((row) => ({ ...row, company_id: cid }))
    : basePayload;

  await runOptionalTableWrite('daily_sales_history', async () => {
    if (cid) {
      const res = await supabase.from('daily_sales_history').upsert(payloadWithCompany, {
        onConflict: 'company_id,sales_date,menu_id'
      });
      if (!res.error) return res;
    }
    return supabase.from('daily_sales_history').upsert(basePayload, {
      onConflict: 'sales_date,menu_id'
    });
  });
}

// --- PENGELUARAN (EXPENSES CRUD & CASHFLOW) ---
function normalizeExpenseRow(row = {}) {
  return {
    id: row.id ? String(row.id) : `EXP-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    company_id: row.company_id || getActiveCompanyId() || null,
    tanggal: String(row.tanggal || new Date().toISOString().split('T')[0]).slice(0, 10),
    judul_pengeluaran: String(row.judul_pengeluaran || '').trim(),
    kategori: row.kategori || 'Operasional',
    nominal: Math.max(0, Number(row.nominal) || 0),
    catatan: String(row.catatan || '').trim(),
    outlet: row.outlet || 'Utama',
    location_id: row.location_id || row.locationId || null,
    created_by: row.created_by || 'Admin',
    created_at: row.created_at || new Date().toISOString(),
    updated_at: row.updated_at || new Date().toISOString()
  };
}

export async function fetchExpenses() {
  const companyId = getActiveCompanyId();
  const res = await runOptionalTableRead('expenses', () => {
    let query = supabase
      .from('expenses')
      .select('*')
      .order('tanggal', { ascending: false })
      .order('created_at', { ascending: false });
    if (companyId) {
      query = query.eq('company_id', String(companyId));
    }
    return query;
  });

  if (res && !res.error && Array.isArray(res.data)) {
    const mapped = res.data.map(normalizeExpenseRow);
    writeLocalJson(EXPENSES_STORAGE_KEY, mapped);
    return mapped;
  }

  return readLocalJson(EXPENSES_STORAGE_KEY, []).map(normalizeExpenseRow);
}

export async function createExpense(expensePayload, operatorName = 'Admin') {
  const companyId = getActiveCompanyId();
  const nowIso = new Date().toISOString();
  const baseInsertPayload = {
    company_id: companyId ? String(companyId) : null,
    tanggal: String(expensePayload?.tanggal || nowIso.slice(0, 10)).slice(0, 10),
    judul_pengeluaran: String(expensePayload?.judul_pengeluaran || '').trim(),
    kategori: expensePayload?.kategori || 'Operasional',
    nominal: Math.max(0, Math.round(Number(expensePayload?.nominal) || 0)),
    catatan: String(expensePayload?.catatan || '').trim(),
    outlet: expensePayload?.outlet || 'Utama',
    created_by: operatorName || 'Admin',
    created_at: nowIso,
    updated_at: nowIso
  };
  const dbInsertPayload = {
    ...baseInsertPayload,
    location_id: expensePayload?.location_id || expensePayload?.locationId || null
  };

  let savedRow = normalizeExpenseRow(dbInsertPayload);
  if (isEffectiveOffline() && !expensePayload?._isReplay) {
    savedRow = { ...savedRow, _offlinePending: true };
    enqueueOfflineOperation(companyId, {
      type: 'CREATE_EXPENSE',
      payload: { expensePayload, operatorName },
      previewRow: savedRow
    });
  } else {
    let res = await runOptionalTableWrite('expenses', () =>
      supabase.from('expenses').insert([dbInsertPayload]).select()
    );
    if (res?.error && !isNetworkOfflineError(res.error)) {
      res = await runOptionalTableWrite('expenses', () =>
        supabase.from('expenses').insert([baseInsertPayload]).select()
      );
    }

    if (res && !res.error && Array.isArray(res.data) && res.data[0]) {
      savedRow = {
        ...normalizeExpenseRow({
          ...res.data[0],
          location_id: res.data[0].location_id || dbInsertPayload.location_id
        }),
        _dbConfirmed: true
      };
    } else if (expensePayload?._isReplay) {
      return null;
    } else if (res?.error && isNetworkOfflineError(res.error)) {
      savedRow = { ...savedRow, _offlinePending: true };
      enqueueOfflineOperation(companyId, {
        type: 'CREATE_EXPENSE',
        payload: { expensePayload, operatorName },
        previewRow: savedRow
      });
    }
  }

  const current = readLocalJson(EXPENSES_STORAGE_KEY, []);
  const next = [savedRow, ...current.filter((e) => String(e.id) !== String(savedRow.id))];
  writeLocalJson(EXPENSES_STORAGE_KEY, next);
  return savedRow;
}

export async function updateExpense(id, expensePayload) {
  const nowIso = new Date().toISOString();
  const patch = {
    tanggal: String(expensePayload?.tanggal || nowIso.slice(0, 10)).slice(0, 10),
    judul_pengeluaran: String(expensePayload?.judul_pengeluaran || '').trim(),
    kategori: expensePayload?.kategori || 'Operasional',
    nominal: Math.max(0, Math.round(Number(expensePayload?.nominal) || 0)),
    catatan: String(expensePayload?.catatan || '').trim(),
    updated_at: nowIso
  };

  const res = await runOptionalTableWrite('expenses', () =>
    supabase.from('expenses').update(patch).eq('id', id).select()
  );

  const current = readLocalJson(EXPENSES_STORAGE_KEY, []);
  let updatedItem = null;
  if (res && !res.error && Array.isArray(res.data) && res.data[0]) {
    updatedItem = normalizeExpenseRow(res.data[0]);
  }

  const next = current.map((e) => {
    if (String(e.id) !== String(id)) return e;
    const merged = updatedItem || normalizeExpenseRow({ ...e, ...patch, id });
    updatedItem = merged;
    return merged;
  });
  writeLocalJson(EXPENSES_STORAGE_KEY, next);
  return updatedItem || normalizeExpenseRow({ ...patch, id });
}

export async function deleteExpense(id) {
  const current = readLocalJson(EXPENSES_STORAGE_KEY, []);
  const next = current.filter((e) => String(e.id) !== String(id));
  writeLocalJson(EXPENSES_STORAGE_KEY, next);

  await runOptionalTableWrite('expenses', () =>
    supabase.from('expenses').delete().eq('id', id)
  );
  return next;
}

// --- ENTERPRISE MULTI-WAREHOUSE (LOCATIONS, LOCATION STOCKS, STOCK TRANSFERS) ---
export async function fetchEnterpriseLocations(companyId, { preferDbTruth = false } = {}) {
  const cid = String(companyId || getActiveCompanyId() || '').trim();
  const manifest = getActiveWorkspaceManifest();
  const manifestLocs =
    manifest && manifest.companyId === cid && Array.isArray(manifest.enterpriseLocations)
      ? manifest.enterpriseLocations
      : [];

  const res = await runOptionalTableRead('locations', () => {
    let query = supabase.from('locations').select('*').order('created_at', { ascending: true });
    if (cid) query = query.eq('company_id', cid);
    return query;
  });

  if (res && !res.error && Array.isArray(res.data)) {
    const dbMapped = res.data.map((r) => ({
      id: r.id,
      companyId: r.company_id,
      name: r.name,
      type: r.type,
      isActive: r.is_active !== false
    }));

    let finalLocs = dbMapped;
    // Jika akun Stocker/Kasir belum mendapat akses SELECT semua outlet dari RLS locations, ambil daftar cabang dari manifest perusahaan
    if (
      !preferDbTruth &&
      !dbMapped.some((l) => l.type === 'outlet') &&
      manifestLocs.some((l) => l.type === 'outlet')
    ) {
      const mergedMap = new Map();
      manifestLocs.forEach((loc) => {
        if (loc?.id) mergedMap.set(loc.id, loc);
      });
      dbMapped.forEach((loc) => {
        if (loc?.id) mergedMap.set(loc.id, loc);
      });
      finalLocs = Array.from(mergedMap.values());
    }

    if (preferDbTruth && manifest && manifest.companyId === cid) {
      const hasDiff =
        JSON.stringify(manifestLocs.map((l) => l.id)) !==
        JSON.stringify(dbMapped.map((l) => l.id));
      if (hasDiff) {
        await persistWorkspaceManifestToDb({
          ...manifest,
          enterpriseLocations: dbMapped
        });
      }
    }

    writeLocalJson(`${LOCATIONS_STORAGE_KEY}:${cid}`, finalLocs);
    return finalLocs;
  }

  if (manifestLocs.length > 0) return manifestLocs;
  return readLocalJson(`${LOCATIONS_STORAGE_KEY}:${cid}`, []);
}

export async function upsertEnterpriseLocation(loc, { syncManifest = true } = {}) {
  const cid = String(loc.companyId || getActiveCompanyId() || '').trim();
  const normalized = {
    id: loc.id,
    companyId: cid,
    name: loc.name,
    type: loc.type || 'outlet',
    isActive: loc.isActive !== false
  };

  const storageKey = `${LOCATIONS_STORAGE_KEY}:${cid}`;
  const current = readLocalJson(storageKey, []);
  const next = [...current.filter((l) => l.id !== normalized.id), normalized];
  writeLocalJson(storageKey, next);

  if (syncManifest && cid) {
    const manifest = getActiveWorkspaceManifest();
    if (manifest && manifest.companyId === cid) {
      const existingList = Array.isArray(manifest.enterpriseLocations)
        ? manifest.enterpriseLocations
        : [];
      const updatedManifest = {
        ...manifest,
        enterpriseLocations: [
          ...existingList.filter((l) => l.id !== normalized.id),
          normalized
        ]
      };
      await persistWorkspaceManifestToDb(updatedManifest);
    }
  }

  const res = await runOptionalTableWrite('locations', () =>
    supabase.from('locations').upsert({
      id: normalized.id,
      company_id: normalized.companyId,
      name: normalized.name,
      type: normalized.type,
      is_active: normalized.isActive
    })
  );
  return { location: normalized, ok: !res?.error, error: res?.error || null };
}

export async function deleteEnterpriseLocation(locationId, companyId) {
  const cid = String(companyId || getActiveCompanyId() || '').trim();
  const storageKey = `${LOCATIONS_STORAGE_KEY}:${cid}`;
  const current = readLocalJson(storageKey, []);
  const next = current.filter((l) => l.id !== locationId);
  writeLocalJson(storageKey, next);

  if (cid) {
    const manifest = getActiveWorkspaceManifest();
    if (manifest && manifest.companyId === cid) {
      const existingList = Array.isArray(manifest.enterpriseLocations)
        ? manifest.enterpriseLocations
        : [];
      await persistWorkspaceManifestToDb({
        ...manifest,
        enterpriseLocations: existingList.filter((l) => l.id !== locationId)
      });
    }
  }

  const res = await runOptionalTableWrite('locations', () =>
    supabase.from('locations').delete().eq('id', locationId)
  );
  return { ok: !res?.error, error: res?.error || null };
}

export async function fetchLocationStocks(companyId) {
  const cid = String(companyId || getActiveCompanyId() || '').trim();
  const storageKey = `${LOCATION_STOCKS_STORAGE_KEY}:${cid}`;
  const res = await runOptionalTableRead('location_stocks', () => {
    let query = supabase
      .from('location_stocks')
      .select('*')
      .order('updated_at', { ascending: false });
    if (cid) query = query.eq('company_id', cid);
    return query;
  });

  if (res && !res.error && Array.isArray(res.data)) {
    const mapped = res.data.map((r) => ({
      id: r.id,
      companyId: r.company_id,
      locationId: r.location_id,
      itemType: r.item_type,
      itemId: r.item_id,
      itemName: r.item_name,
      unit: r.unit || 'pcs',
      stockQty: Number(r.stock_qty) || 0,
      minLimit: Number(r.min_limit) || 5,
      unitCost: Number(r.unit_cost) || 0,
      expiryDate: r.expiry_date || '',
      batches: Array.isArray(r.batches) ? r.batches : [],
      updatedAt: r.updated_at || new Date().toISOString()
    }));
    writeLocalJson(storageKey, mapped);
    return mapped;
  }

  return readLocalJson(storageKey, []);
}

export async function syncLocationStocksToDb(stocks = [], targetLocationId = null, options = {}) {
  const isReplay = Boolean(options?._isReplay);
  const cid = String(getActiveCompanyId() || stocks[0]?.companyId || '').trim();
  if (cid && !isReplay) {
    writeLocalJson(`${LOCATION_STOCKS_STORAGE_KEY}:${cid}`, stocks);
  }
  const rowsToWrite = targetLocationId
    ? (stocks || []).filter((s) => s.locationId === targetLocationId)
    : stocks || [];
  if (!Array.isArray(rowsToWrite) || rowsToWrite.length === 0) {
    return { ok: true, error: null };
  }

  if (isEffectiveOffline()) {
    if (isReplay) return { ok: false, error: { message: 'Offline' } };
    if (cid) {
      enqueueOfflineOperation(cid, {
        type: 'SYNC_LOCATION_STOCKS',
        dedupeKey: `locstocks:${cid}:${targetLocationId || 'all'}`,
        payload: { stocks: rowsToWrite, targetLocationId: targetLocationId || null }
      });
    }
    return { ok: true, error: null, _offlinePending: true };
  }

  const payload = rowsToWrite.map((s) => ({
    id: s.id,
    company_id: String(s.companyId || cid),
    location_id: s.locationId,
    item_type: s.itemType || 'ingredient',
    item_id: String(s.itemId),
    item_name: s.itemName,
    unit: s.unit || 'pcs',
    stock_qty: Math.max(0, Number(s.stockQty) || 0),
    min_limit: Number(s.minLimit) || 5,
    unit_cost: Number(s.unitCost) || 0,
    expiry_date: s.expiryDate || null,
    batches: Array.isArray(s.batches) ? s.batches : [],
    updated_at: s.updatedAt || new Date().toISOString()
  }));

  if (isReplay) {
    try {
      const res = await supabase.from('location_stocks').upsert(payload);
      return { ok: !res?.error, error: res?.error || null };
    } catch (err) {
      return { ok: false, error: err };
    }
  }

  let res;
  try {
    res = await supabase.from('location_stocks').upsert(payload);
  } catch (err) {
    res = { error: err };
  }

  if (res?.error && isNetworkOfflineError(res.error)) {
    if (cid) {
      enqueueOfflineOperation(cid, {
        type: 'SYNC_LOCATION_STOCKS',
        dedupeKey: `locstocks:${cid}:${targetLocationId || 'all'}`,
        payload: { stocks: rowsToWrite, targetLocationId: targetLocationId || null }
      });
    }
    return { ok: true, error: null, _offlinePending: true };
  }

  if (isMissingTableError(res?.error)) {
    markTableUnavailable('location_stocks');
    return { ok: true, error: null };
  }

  return { ok: Boolean(res && !res.error), error: res?.error || null };
}

export async function deleteLocationStockFromDb(rowId, remainingStocks = []) {
  const cid = String(getActiveCompanyId() || '').trim();
  if (cid) {
    writeLocalJson(`${LOCATION_STOCKS_STORAGE_KEY}:${cid}`, remainingStocks);
  }
  if (!rowId) return { ok: false, error: { message: 'ID item kosong.' } };

  const res = await runOptionalTableWrite('location_stocks', () =>
    supabase.from('location_stocks').delete().eq('id', rowId)
  );
  return { ok: !res?.error, error: res?.error || null };
}

export async function fetchStockTransfers(companyId) {
  const cid = String(companyId || getActiveCompanyId() || '').trim();
  const storageKey = `${STOCK_TRANSFERS_STORAGE_KEY}:${cid}`;
  const res = await runOptionalTableRead('stock_transfers', () => {
    let query = supabase
      .from('stock_transfers')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(100);
    if (cid) query = query.eq('company_id', cid);
    return query;
  });

  if (res && !res.error && Array.isArray(res.data)) {
    const mapped = res.data.map((r) => ({
      id: r.id,
      companyId: r.company_id,
      transferNumber: r.transfer_number,
      fromLocationId: r.from_location_id,
      toLocationId: r.to_location_id,
      fromLocationName: r.from_location_name,
      toLocationName: r.to_location_name,
      status: r.status,
      requestedBy: r.requested_by || '',
      shippedBy: r.shipped_by || '',
      receivedBy: r.received_by || '',
      resolvedBy: r.resolved_by || '',
      shippedAt: r.shipped_at || null,
      receivedAt: r.received_at || null,
      resolvedAt: r.resolved_at || null,
      notes: r.notes || '',
      items: Array.isArray(r.items) ? r.items : [],
      createdAt: r.created_at,
      updatedAt: r.updated_at
    }));
    writeLocalJson(storageKey, mapped);
    return mapped;
  }

  return readLocalJson(storageKey, []);
}

export async function upsertStockTransfer(transfer) {
  const cid = String(transfer.companyId || getActiveCompanyId() || '').trim();
  const storageKey = `${STOCK_TRANSFERS_STORAGE_KEY}:${cid}`;
  const current = readLocalJson(storageKey, []);
  const next = [transfer, ...current.filter((t) => t.id !== transfer.id)].slice(0, 100);
  writeLocalJson(storageKey, next);

  const res = await runOptionalTableWrite('stock_transfers', () =>
    supabase.from('stock_transfers').upsert({
      id: transfer.id,
      company_id: cid,
      transfer_number: transfer.transferNumber,
      from_location_id: transfer.fromLocationId,
      to_location_id: transfer.toLocationId,
      from_location_name: transfer.fromLocationName,
      to_location_name: transfer.toLocationName,
      status: transfer.status,
      requested_by: transfer.requestedBy || '',
      shipped_by: transfer.shippedBy || '',
      received_by: transfer.receivedBy || '',
      resolved_by: transfer.resolvedBy || '',
      shipped_at: transfer.shippedAt || null,
      received_at: transfer.receivedAt || null,
      resolved_at: transfer.resolvedAt || null,
      notes: transfer.notes || '',
      items: Array.isArray(transfer.items) ? transfer.items : [],
      created_at: transfer.createdAt || new Date().toISOString(),
      updated_at: transfer.updatedAt || new Date().toISOString()
    })
  );
  return { transfer, ok: !res?.error, error: res?.error || null };
}
