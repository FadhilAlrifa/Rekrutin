// ============================================================================
// STOCKO OFFLINE-FIRST POS ENGINE & VERIFIED AUTO-SYNC QUEUE
// Menyimpan snapshot data katalog/stok/transaksi lokal per perusahaan dan
// mengantrekan transaksi, potongan stok BOM, batch FEFO, serta pengeluaran
// ketika koneksi internet terputus, lalu menyinkronkannya dengan verifikasi
// nyata dari Supabase saat internet kembali.
// ============================================================================

const OFFLINE_CACHE_PREFIX = 'stocko_offline_snapshot_v1';
const OFFLINE_QUEUE_PREFIX = 'stocko_offline_queue_v1';
const OFFLINE_EVENT_NAME = 'stocko:offline-state-changed';

let simulatedOfflineFlag = false;

function readStorage(key, fallback) {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function stripHeavyDataUrls(value) {
  if (!value) return value;
  if (typeof value === 'string') {
    if (value.startsWith('data:image/') && value.length > 2048) {
      return '';
    }
    return value;
  }
  if (Array.isArray(value)) {
    return value.map(stripHeavyDataUrls);
  }
  if (typeof value === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      if (k === 'image' && typeof v === 'string' && v.startsWith('data:image/') && v.length > 2048) {
        out[k] = '';
      } else {
        out[k] = stripHeavyDataUrls(v);
      }
    }
    return out;
  }
  return value;
}

function evictNonCriticalSnapshots() {
  try {
    const keysToRemove = [];
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const k = window.localStorage.key(i);
      if (k && k.startsWith(OFFLINE_CACHE_PREFIX)) {
        keysToRemove.push(k);
      }
    }
    keysToRemove.forEach((k) => window.localStorage.removeItem(k));
  } catch {
    // Abaikan
  }
}

function evictRebuildableOperationalCaches() {
  try {
    const prefixes = [
      'stocko_orders_v1',
      'stocko_daily_sales_history_v1',
      'stocko_audit_logs_v1',
      'stocko_stock_movements_v1'
    ];
    const keysToRemove = [];
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const k = window.localStorage.key(i);
      if (k && prefixes.some((p) => k === p || k.startsWith(`${p}:`))) {
        keysToRemove.push(k);
      }
    }
    keysToRemove.forEach((k) => window.localStorage.removeItem(k));
  } catch {
    // Abaikan
  }
}

function writeStorage(key, value, { critical = false } = {}) {
  const serialized = JSON.stringify(value);
  try {
    window.localStorage.setItem(key, serialized);
    return true;
  } catch {
    if (critical) {
      // Tahap 1: Bebaskan cache snapshot non-kritis agar antrean transaksi offline tidak hilang
      evictNonCriticalSnapshots();
      try {
        window.localStorage.setItem(key, serialized);
        return true;
      } catch {
        // Tahap 2 (darurat): Bersihkan cache operasional lama yang bisa ditarik ulang dari Supabase
        evictRebuildableOperationalCaches();
        try {
          window.localStorage.setItem(key, serialized);
          return true;
        } catch (finalErr) {
          console.error('[STOCKO Offline] Gagal menyimpan antrean offline ke penyimpanan lokal:', finalErr);
          return false;
        }
      }
    }
    return false;
  }
}

function emitOfflineStateChanged() {
  try {
    window.dispatchEvent(new CustomEvent(OFFLINE_EVENT_NAME));
  } catch {
    // Abaikan pada environment non-DOM
  }
}

export function getSimulatedOfflineMode() {
  return simulatedOfflineFlag;
}

export function setSimulatedOfflineMode(enabled) {
  simulatedOfflineFlag = Boolean(enabled);
  emitOfflineStateChanged();
}

export function isBrowserOffline() {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return true;
  return false;
}

export function isEffectiveOffline() {
  return simulatedOfflineFlag || isBrowserOffline();
}

export function isNetworkOfflineError(error) {
  if (isEffectiveOffline()) return true;
  if (!error) return false;
  const msg = String(error?.message || error || '').toLowerCase();
  return (
    msg.includes('failed to fetch') ||
    msg.includes('networkerror') ||
    msg.includes('network request failed') ||
    msg.includes('fetch failed') ||
    msg.includes('load failed') ||
    msg.includes('offline')
  );
}

// --- SNAPSHOT CACHE PER COMPANY ---
function getSnapshotKey(companyId, resource) {
  return `${OFFLINE_CACHE_PREFIX}:${String(companyId || 'default')}:${resource}`;
}

export function saveOfflineSnapshot(companyId, resource, data) {
  if (!resource) return;
  const compactData =
    resource === 'transactions' || resource === 'products'
      ? stripHeavyDataUrls(data)
      : data;
  writeStorage(getSnapshotKey(companyId, resource), {
    savedAt: new Date().toISOString(),
    data: compactData
  });
}

export function loadOfflineSnapshot(companyId, resource, fallback = []) {
  const entry = readStorage(getSnapshotKey(companyId, resource), null);
  if (entry && entry.data !== undefined) {
    return entry.data;
  }
  return fallback;
}

// --- PERSISTENT OFFLINE MUTATION QUEUE ---
function getQueueKey(companyId) {
  return `${OFFLINE_QUEUE_PREFIX}:${String(companyId || 'default')}`;
}

export function getOfflineQueue(companyId) {
  const list = readStorage(getQueueKey(companyId), []);
  return Array.isArray(list) ? list : [];
}

export function getOfflineQueueSummary(companyId) {
  const queue = getOfflineQueue(companyId);
  let txCount = 0;
  let expenseCount = 0;
  let stockCount = 0;
  queue.forEach((op) => {
    if (op.type === 'CREATE_TRANSACTION') txCount += 1;
    else if (op.type === 'CREATE_EXPENSE') expenseCount += 1;
    else stockCount += 1;
  });
  return {
    totalCount: queue.length,
    txCount,
    expenseCount,
    stockCount
  };
}

export function formatOfflineQueueLabel(summary) {
  if (!summary || summary.totalCount === 0) return '';
  const parts = [];
  if (summary.txCount > 0) parts.push(`${summary.txCount} transaksi`);
  if (summary.expenseCount > 0) parts.push(`${summary.expenseCount} pengeluaran`);
  if (summary.stockCount > 0) parts.push(`${summary.stockCount} update stok`);
  if (parts.length === 0) return `${summary.totalCount} antrean`;
  return parts.join(' • ');
}

export function getOfflineQueueCount(companyId) {
  return getOfflineQueue(companyId).length;
}

export function getOfflinePendingTransactions(companyId) {
  return getOfflineQueue(companyId)
    .filter((op) => op.type === 'CREATE_TRANSACTION' && op.previewRow)
    .map((op) => op.previewRow);
}

export function enqueueOfflineOperation(companyId, operation) {
  if (!operation?.type) return null;
  const key = getQueueKey(companyId);
  const current = getOfflineQueue(companyId);
  const entry = {
    queueId:
      operation.queueId ||
      `OFFQ-${Date.now()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
    type: operation.type,
    payload: stripHeavyDataUrls(operation.payload || {}),
    previewRow: operation.previewRow ? stripHeavyDataUrls(operation.previewRow) : null,
    dedupeKey: operation.dedupeKey || null,
    createdAt: operation.createdAt || new Date().toISOString(),
    attempts: 0
  };

  // Deduplikasi untuk update stok/batch agar sinkronisasi memakai nilai paling akhir
  const filtered = entry.dedupeKey
    ? current.filter((item) => !(item.type === entry.type && item.dedupeKey === entry.dedupeKey))
    : current;

  const next = [...filtered, entry];
  writeStorage(key, next, { critical: true });
  emitOfflineStateChanged();
  return entry;
}

export function clearOfflineQueue(companyId) {
  writeStorage(getQueueKey(companyId), [], { critical: true });
  emitOfflineStateChanged();
}

export function removeOfflineOperation(companyId, queueId) {
  const next = getOfflineQueue(companyId).filter((op) => op.queueId !== queueId);
  writeStorage(getQueueKey(companyId), next, { critical: true });
  emitOfflineStateChanged();
}

export function subscribeOfflineState(listener) {
  if (typeof window === 'undefined' || typeof listener !== 'function') {
    return () => {};
  }
  const handler = () => listener();
  window.addEventListener(OFFLINE_EVENT_NAME, handler);
  window.addEventListener('online', handler);
  window.addEventListener('offline', handler);
  return () => {
    window.removeEventListener(OFFLINE_EVENT_NAME, handler);
    window.removeEventListener('online', handler);
    window.removeEventListener('offline', handler);
  };
}

/**
 * Jalankan ulang seluruh antrean offline ke Supabase satu per satu secara terverifikasi.
 * Hanya menghapus item dari antrean jika Supabase benar-benar mengonfirmasi berhasil.
 */
export async function flushOfflineQueue(companyId, executors = {}) {
  const snapshotQueue = getOfflineQueue(companyId);
  if (snapshotQueue.length === 0) {
    return {
      syncedCount: 0,
      syncedTxCount: 0,
      syncedExpenseCount: 0,
      syncedStockCount: 0,
      failedCount: 0,
      remainingCount: 0,
      syncedTransactionIds: []
    };
  }
  if (isEffectiveOffline()) {
    return {
      syncedCount: 0,
      syncedTxCount: 0,
      syncedExpenseCount: 0,
      syncedStockCount: 0,
      failedCount: snapshotQueue.length,
      remainingCount: snapshotQueue.length,
      syncedTransactionIds: []
    };
  }

  let syncedCount = 0;
  let syncedTxCount = 0;
  let syncedExpenseCount = 0;
  let syncedStockCount = 0;
  let failedCount = 0;
  const syncedTransactionIds = [];

  for (const op of snapshotQueue) {
    if (isEffectiveOffline()) {
      failedCount += 1;
      continue;
    }

    const fn = executors[op.type];
    if (typeof fn !== 'function') {
      continue;
    }

    let ok;
    try {
      ok = Boolean(await fn(op.payload, op));
    } catch {
      ok = false;
    }

    if (ok) {
      syncedCount += 1;
      if (op.type === 'CREATE_TRANSACTION') {
        syncedTxCount += 1;
        if (op.previewRow?.id) syncedTransactionIds.push(op.previewRow.id);
      } else if (op.type === 'CREATE_EXPENSE') {
        syncedExpenseCount += 1;
      } else {
        syncedStockCount += 1;
      }
      // Hapus HANYA item yang benar-benar terkonfirmasi sukses (aman jika ada item baru masuk saat sync)
      const latest = getOfflineQueue(companyId).filter((item) => item.queueId !== op.queueId);
      writeStorage(getQueueKey(companyId), latest, { critical: true });
    } else {
      failedCount += 1;
      const latest = getOfflineQueue(companyId).map((item) =>
        item.queueId === op.queueId ? { ...item, attempts: (item.attempts || 0) + 1 } : item
      );
      writeStorage(getQueueKey(companyId), latest, { critical: true });
    }
  }

  const remainingCount = getOfflineQueueCount(companyId);
  emitOfflineStateChanged();

  return {
    syncedCount,
    syncedTxCount,
    syncedExpenseCount,
    syncedStockCount,
    failedCount,
    remainingCount,
    syncedTransactionIds
  };
}
