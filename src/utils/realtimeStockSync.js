import { supabase } from '../services/supabaseClient';

const STOCK_RT_PREFIX = 'stocko-stock-live-';
const STOCK_BC_PREFIX = 'stocko_stock_live_bc_v1:';

export const TAB_STOCK_SENDER_ID =
  typeof window !== 'undefined'
    ? `tab-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`
    : 'server';

function sanitizeCompanyKey(companyId = '') {
  return String(companyId || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '')
    .slice(0, 64);
}

/**
 * Konversi baris stock_movements (dari DB) ke format tampilan Riwayat Mutasi Stok di InventoryModule.
 */
export function mapMovementToStockLog(mv) {
  if (!mv) return null;
  const qtyNum = Number(mv.qtyChange ?? mv.qty_change ?? 0);
  const unit = mv.unit || 'pcs';
  const signPrefix = qtyNum > 0 ? '+' : '';
  const typeMap = {
    BOM_SALE: 'KELUAR (Otomatis POS)',
    STOCK_IN: 'MASUK (Barang Masuk)',
    WASTE_LOSS: 'WASTE (Kerugian Stok)',
    RESTOCK_REVERSAL: 'MASUK (Pengembalian Stok)',
    MANUAL_ADJUSTMENT: qtyNum < 0 ? 'KELUAR (Penyesuaian)' : 'MASUK (Penyesuaian)'
  };
  const mType = mv.movementType || mv.movement_type || 'MANUAL_ADJUSTMENT';
  return {
    id: `MVLOG-${mv.id}`,
    ingredientId: mv.ingredientId || mv.ingredient_id || null,
    timestamp: mv.createdAt || mv.created_at || new Date().toISOString(),
    itemName: String(mv.ingredientName || mv.ingredient_name || 'Bahan Baku').split(' | ')[0],
    type: typeMap[mType] || mType,
    qty: `${signPrefix}${qtyNum} ${unit}`,
    outlet: mv.outlet || 'Utama',
    note: mv.reason || ''
  };
}

/**
 * Ringkas objek bahan agar paket siaran ringan (< 8 KB) & instan lewat Supabase Realtime Broadcast.
 */
export function buildCompactIngredientPatch(ing) {
  if (!ing || ing.id == null) return null;
  return {
    id: ing.id,
    name: String(ing.name || ''),
    stock: Number(ing.stock) || 0,
    minLimit: Number(ing.minLimit ?? 5),
    unit: ing.unit || 'pcs',
    expiryDate: ing.expiryDate || '',
    entryDate: ing.entryDate || '',
    unitPrice: Number(ing.unitPrice ?? 0),
    currentMarketPrice: Number(ing.currentMarketPrice ?? ing.unitPrice ?? 0),
    initialPurchasePrice: Number(ing.initialPurchasePrice ?? 0),
    batches: Array.isArray(ing.batches) ? ing.batches.slice(0, 24) : []
  };
}

/**
 * Kanal sinkronisasi pergerakan stok multi-perangkat (Kasir <-> Stocker <-> Admin <-> Waiter).
 * Menggabungkan:
 * 1. Supabase Realtime Broadcast (instan < 150ms lintas HP/Laptop/Tablet tanpa bergantung publikasi WAL)
 * 2. Supabase postgres_changes (cadangan otomatis saat tabel DB berubah langsung)
 * 3. BroadcastChannel browser (instan lintas tab pada perangkat yang sama)
 */
export function createRealtimeStockChannel(
  companyId,
  { onStockEvent, onDbChange, onStatusChange } = {}
) {
  const key = sanitizeCompanyKey(companyId);
  if (!key || typeof window === 'undefined') {
    return {
      broadcastUpdate: () => {},
      destroy: () => {}
    };
  }

  let bc = null;
  let rtChannel = null;
  let rtReady = false;
  let destroyed = false;
  const queuedBroadcasts = [];

  const handleIncomingBroadcast = (payload) => {
    if (destroyed || !payload || payload.senderId === TAB_STOCK_SENDER_ID) return;
    onStockEvent?.(payload);
  };

  // Layer 3: BroadcastChannel antar tab di perangkat yang sama
  if ('BroadcastChannel' in window) {
    try {
      bc = new window.BroadcastChannel(`${STOCK_BC_PREFIX}${key}`);
      bc.onmessage = (evt) => {
        if (evt?.data?.type === 'stock_live_update') {
          handleIncomingBroadcast(evt.data.payload);
        }
      };
    } catch {
      bc = null;
    }
  }

  // Layer 1 & 2: Supabase Realtime Broadcast + Postgres Changes
  try {
    rtChannel = supabase
      .channel(`${STOCK_RT_PREFIX}${key}`, {
        config: { broadcast: { self: false } }
      })
      .on('broadcast', { event: 'stock_live_update' }, (msg) => {
        handleIncomingBroadcast(msg?.payload);
      })
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'ingredients' },
        () => {
          if (!destroyed) onDbChange?.('ingredients');
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'products' },
        () => {
          if (!destroyed) onDbChange?.('products');
        }
      )
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'stock_movements' },
        () => {
          if (!destroyed) onDbChange?.('stock_movements');
        }
      )
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'audit_logs' },
        () => {
          if (!destroyed) onDbChange?.('audit_logs');
        }
      )
      .subscribe((status) => {
        if (destroyed) return;
        if (status === 'SUBSCRIBED') {
          rtReady = true;
          onStatusChange?.('live');
          while (queuedBroadcasts.length > 0) {
            const pending = queuedBroadcasts.shift();
            try {
              rtChannel.send({
                type: 'broadcast',
                event: 'stock_live_update',
                payload: pending
              });
            } catch {
              // Abaikan
            }
          }
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          rtReady = false;
          onStatusChange?.('reconnecting');
        }
      });
  } catch {
    rtChannel = null;
  }

  const broadcastUpdate = (rawPayload = {}) => {
    if (destroyed) return;
    const payload = {
      senderId: TAB_STOCK_SENDER_ID,
      companyId: key,
      sentAt: new Date().toISOString(),
      sourceLabel: String(rawPayload.sourceLabel || '').slice(0, 96),
      updatedIngredients: Array.isArray(rawPayload.updatedIngredients)
        ? rawPayload.updatedIngredients
            .map(buildCompactIngredientPatch)
            .filter(Boolean)
            .slice(0, 40)
        : [],
      deletedIngredientIds: Array.isArray(rawPayload.deletedIngredientIds)
        ? rawPayload.deletedIngredientIds.map((id) => String(id)).slice(0, 20)
        : [],
      updatedProducts: Array.isArray(rawPayload.updatedProducts)
        ? rawPayload.updatedProducts
            .filter((p) => p && p.id != null)
            .map((p) => ({ id: p.id, stock: Number(p.stock ?? 0) }))
            .slice(0, 40)
        : [],
      changedDeltas:
        rawPayload.changedDeltas && typeof rawPayload.changedDeltas === 'object'
          ? rawPayload.changedDeltas
          : {},
      newLogs: Array.isArray(rawPayload.newLogs) ? rawPayload.newLogs.slice(0, 15) : [],
      newMovements: Array.isArray(rawPayload.newMovements)
        ? rawPayload.newMovements.slice(0, 15)
        : [],
      newAudits: Array.isArray(rawPayload.newAudits) ? rawPayload.newAudits.slice(0, 15) : []
    };

    if (bc) {
      try {
        bc.postMessage({ type: 'stock_live_update', payload });
      } catch {
        // Abaikan
      }
    }

    if (rtChannel) {
      if (rtReady) {
        try {
          rtChannel.send({
            type: 'broadcast',
            event: 'stock_live_update',
            payload
          });
        } catch {
          // Abaikan
        }
      } else {
        queuedBroadcasts.push(payload);
        if (queuedBroadcasts.length > 8) queuedBroadcasts.shift();
      }
    }
  };

  return {
    broadcastUpdate,
    destroy: () => {
      destroyed = true;
      queuedBroadcasts.length = 0;
      if (bc) {
        try {
          bc.close();
        } catch {
          // Abaikan
        }
      }
      if (rtChannel) {
        try {
          supabase.removeChannel(rtChannel);
        } catch {
          // Abaikan
        }
      }
    }
  };
}
