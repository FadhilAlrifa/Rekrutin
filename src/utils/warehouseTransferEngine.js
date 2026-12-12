import { cleanIngredientName } from './cogsCalculator.js';

export const TRANSFER_STATUS_META = {
  requested: {
    label: 'Permintaan Cabang',
    badgeClass: 'bg-[#FEF3C7] text-[#B45309] border-[#FDE68A]'
  },
  in_transit: {
    label: 'Sedang Dikirim (Menunggu Konfirmasi Cabang)',
    badgeClass: 'bg-sky-50 text-sky-700 border-sky-200'
  },
  received: {
    label: 'Diterima Penuh',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200'
  },
  discrepancy_pending: {
    label: 'Barang Kurang (Perlu Kirim Susulan)',
    badgeClass: 'bg-red-50 text-red-700 border-red-200'
  },
  discrepancy_resolved: {
    label: 'Selisih Dikirim Susulan / Selesai',
    badgeClass: 'bg-zinc-100 text-[#141414] border-zinc-300'
  },
  cancelled: {
    label: 'Dibatalkan',
    badgeClass: 'bg-zinc-100 text-[#52525B] border-zinc-200'
  }
};

export const DISCREPANCY_REASONS = [
  'Kurang Kirim / Tertinggal di Gudang',
  'Rusak atau Bocor di Jalan',
  'Salah Hitung Timbangan / Satuan'
];

export function createDefaultEnterpriseLocations(companyId = 'SIM-ENT') {
  const cid = String(companyId || 'SIM-ENT');
  return [
    {
      id: `LOC-WH-${cid}`,
      companyId: cid,
      name: 'Central Warehouse (Gudang Pusat)',
      type: 'warehouse',
      isActive: true
    }
  ];
}

function sortBatchesFefo(batches = []) {
  return [...(batches || [])].sort((a, b) => {
    const da = a?.expiryDate ? new Date(a.expiryDate).getTime() : Number.MAX_SAFE_INTEGER;
    const db = b?.expiryDate ? new Date(b.expiryDate).getTime() : Number.MAX_SAFE_INTEGER;
    return da - db;
  });
}

function normalizeExactItemKey(name, unit = 'pcs') {
  const cleanName = String(name || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
  const cleanUnit = String(unit || 'pcs')
    .trim()
    .toLowerCase();
  return `${cleanName}::${cleanUnit}`;
}

function buildEarliestExpiry(batches = [], fallback = '') {
  const activeWithExpiry = (batches || []).filter(
    (b) => (Number(b.qty) || 0) > 0 && Boolean(b.expiryDate)
  );
  const sorted = sortBatchesFefo(activeWithExpiry);
  return sorted[0]?.expiryDate || fallback || '';
}

export function isBatchExpired(expiryDate, todayIso = new Date().toISOString().slice(0, 10)) {
  if (!expiryDate) return false;
  return String(expiryDate).slice(0, 10) < todayIso;
}

export function isBatchNearExpiry(
  expiryDate,
  daysThreshold = 30,
  todayIso = new Date().toISOString().slice(0, 10)
) {
  if (!expiryDate) return false;
  const expStr = String(expiryDate).slice(0, 10);
  if (expStr < todayIso) return false;
  const diffMs = new Date(expStr).getTime() - new Date(todayIso).getTime();
  const diffDays = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
  return diffDays >= 0 && diffDays <= daysThreshold;
}

export function seedEnterpriseLocationStocks({
  companyId = 'SIM-ENT',
  locations = [],
  ingredients = [],
  products = [],
  businessType = 'fnb'
}) {
  const cid = String(companyId || 'SIM-ENT');
  const warehouse = locations.find((l) => l.type === 'warehouse') || locations[0];
  const outlets = locations.filter((l) => l.type === 'outlet');
  if (!warehouse) return [];

  const isRetail = businessType === 'retail';
  const sourceItems = isRetail
    ? products.map((p) => ({
        itemType: 'product',
        itemId: String(p.id),
        itemName: p.name,
        unit: p.unit || 'pcs',
        baseStock: Math.max(0, Number(p.stock) || 0),
        minLimit: Math.max(1, Number(p.minLimit) || 5),
        unitCost: Math.max(0, Number(p.purchasePrice) || 0),
        expiryDate: p.expiryDate || ''
      }))
    : ingredients.map((ing) => ({
        itemType: 'ingredient',
        itemId: String(ing.id),
        itemName: cleanIngredientName(ing.name),
        unit: ing.unit || 'pcs',
        baseStock: Math.max(0, Number(ing.stock) || 0),
        minLimit: Math.max(1, Number(ing.minLimit) || 5),
        unitCost: Math.max(0, Number(ing.unitPrice) || 0),
        expiryDate: ing.expiryDate || '',
        batches: Array.isArray(ing.batches) ? ing.batches : []
      }));

  const rows = [];

  // 1. Warehouse holds bulk buffer stock (3x base operational stock)
  sourceItems.forEach((item) => {
    const whQty = Number(Math.max(item.minLimit * 4, item.baseStock * 3).toFixed(3));
    const whBatches =
      Array.isArray(item.batches) && item.batches.length > 0
        ? item.batches.map((b, idx) => ({
            ...b,
            batchCode: b.batchCode || `WH-${idx + 1}`,
            qty: idx === 0 ? whQty : Number(b.qty || 0),
            unitCost: item.unitCost,
            source: 'Supplier Pusat'
          }))
        : [
            {
              id: `WH-B-${item.itemId}`,
              batchCode: `WH-${item.itemId.slice(-4)}`,
              qty: whQty,
              unit: item.unit,
              unitCost: item.unitCost,
              expiryDate: item.expiryDate || '',
              source: 'Supplier Pusat'
            }
          ];

    rows.push({
      id: `${warehouse.id}:${item.itemType}:${item.itemId}`,
      companyId: cid,
      locationId: warehouse.id,
      itemType: item.itemType,
      itemId: item.itemId,
      itemName: item.itemName,
      unit: item.unit,
      stockQty: whQty,
      minLimit: item.minLimit * 2,
      unitCost: item.unitCost,
      expiryDate: buildEarliestExpiry(whBatches, item.expiryDate),
      batches: whBatches
    });
  });

  // 2. Each Outlet holds local operational stock
  outlets.forEach((outlet, oIdx) => {
    const factor = oIdx === 0 ? 1 : oIdx === 1 ? 0.65 : 0.8;
    sourceItems.forEach((item) => {
      const outQty = Number(Math.max(0, item.baseStock * factor).toFixed(3));
      const outBatches =
        outQty > 0
          ? [
              {
                id: `${outlet.id}-B-${item.itemId}`,
                batchCode: `OUT-${oIdx + 1}-${item.itemId.slice(-3)}`,
                qty: outQty,
                unit: item.unit,
                unitCost: item.unitCost,
                expiryDate: item.expiryDate || '',
                source: 'Kiriman Pusat'
              }
            ]
          : [];

      rows.push({
        id: `${outlet.id}:${item.itemType}:${item.itemId}`,
        companyId: cid,
        locationId: outlet.id,
        itemType: item.itemType,
        itemId: item.itemId,
        itemName: item.itemName,
        unit: item.unit,
        stockQty: outQty,
        minLimit: item.minLimit,
        unitCost: item.unitCost,
        expiryDate: item.expiryDate || '',
        batches: outBatches
      });
    });
  });

  return rows;
}

/**
 * Tambah item baru (terisolasi khusus di locationId tersebut) ATAU restock item yang sudah ada di locationId tersebut.
 * Item baru sengaja diberi itemId unik per input agar nama mirip/typo tidak tercampur otomatis lintas lokasi.
 */
export function addOrRestockLocationItem({
  locationStocks = [],
  companyId = 'SIM-ENT',
  locationId,
  mode = 'existing', // 'existing' | 'new'
  existingItemId = '',
  newItemName = '',
  unit = 'pcs',
  itemType = 'ingredient',
  qty = 0,
  unitCost = 0,
  minLimit = 5,
  expiryDate = '',
  sourceLabel = 'Input Gudang'
}) {
  const parsedQty = Number(qty);
  if (!locationId) {
    return { ok: false, error: 'Lokasi tujuan tidak ditemukan.' };
  }
  if (!Number.isFinite(parsedQty) || parsedQty <= 0) {
    return { ok: false, error: 'Jumlah masuk harus lebih dari 0.' };
  }

  const now = new Date().toISOString();
  const parsedCost = Math.max(0, Number(unitCost) || 0);
  const parsedMin = Math.max(0, Number(minLimit) || 5);
  const cleanExp = expiryDate ? String(expiryDate).slice(0, 10) : '';
  const cid = String(companyId || 'SIM-ENT');

  const nextStocks = locationStocks.map((s) => ({
    ...s,
    batches: Array.isArray(s.batches) ? s.batches.map((b) => ({ ...b })) : []
  }));

  if (mode === 'new') {
    const trimmedName = String(newItemName || '').trim();
    if (!trimmedName) {
      return { ok: false, error: 'Nama bahan atau produk baru wajib diisi.' };
    }
    const cleanUnit = String(unit || 'pcs').trim() || 'pcs';
    const targetKey = normalizeExactItemKey(trimmedName, cleanUnit);

    // Jika di lokasi yang sama sudah ada item dengan nama & satuan persis sama, gabungkan sebagai batch FEFO baru
    const duplicateInSameLocation = nextStocks.find(
      (s) =>
        s.locationId === locationId &&
        (!s.itemType || s.itemType === itemType) &&
        normalizeExactItemKey(s.itemName, s.unit) === targetKey
    );

    if (duplicateInSameLocation) {
      const mergedBatch = {
        id: `BCH-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        batchCode: `B-${Date.now().toString().slice(-6)}`,
        qty: Number(parsedQty.toFixed(3)),
        unit: duplicateInSameLocation.unit || cleanUnit,
        unitCost:
          parsedCost > 0 ? parsedCost : Number(duplicateInSameLocation.unitCost || 0),
        expiryDate: cleanExp,
        source: sourceLabel,
        createdAt: now
      };
      duplicateInSameLocation.batches = sortBatchesFefo([
        ...(duplicateInSameLocation.batches || []),
        mergedBatch
      ]);
      duplicateInSameLocation.stockQty = Number(
        ((Number(duplicateInSameLocation.stockQty) || 0) + parsedQty).toFixed(3)
      );
      if (parsedCost > 0) duplicateInSameLocation.unitCost = parsedCost;
      duplicateInSameLocation.expiryDate = buildEarliestExpiry(
        duplicateInSameLocation.batches,
        cleanExp || duplicateInSameLocation.expiryDate
      );
      duplicateInSameLocation.updatedAt = now;

      return {
        ok: true,
        isNewItem: false,
        nextStocks,
        affectedRow: duplicateInSameLocation,
        newBatch: mergedBatch
      };
    }

    const uniqueItemId = `LOCITEM-${Date.now().toString(36).toUpperCase()}-${Math.random()
      .toString(36)
      .slice(2, 5)
      .toUpperCase()}`;
    const newBatch = {
      id: `BCH-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      batchCode: `IN-${Date.now().toString().slice(-4)}`,
      qty: Number(parsedQty.toFixed(3)),
      unit: cleanUnit,
      unitCost: parsedCost,
      expiryDate: cleanExp,
      source: sourceLabel,
      createdAt: now
    };

    const newRow = {
      id: `${locationId}:${itemType}:${uniqueItemId}`,
      companyId: cid,
      locationId,
      itemType,
      itemId: uniqueItemId,
      itemName: trimmedName,
      unit: cleanUnit,
      stockQty: Number(parsedQty.toFixed(3)),
      minLimit: parsedMin,
      unitCost: parsedCost,
      expiryDate: cleanExp,
      batches: [newBatch],
      updatedAt: now
    };

    nextStocks.unshift(newRow);
    return {
      ok: true,
      isNewItem: true,
      nextStocks,
      affectedRow: newRow,
      newBatch
    };
  }

  const targetRow = nextStocks.find(
    (s) => s.locationId === locationId && String(s.itemId) === String(existingItemId)
  );
  if (!targetRow) {
    return { ok: false, error: 'Pilih bahan atau produk yang valid, atau gunakan mode Tambah Baru.' };
  }

  const newBatch = {
    id: `BCH-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    batchCode: `IN-${Date.now().toString().slice(-4)}`,
    qty: Number(parsedQty.toFixed(3)),
    unit: targetRow.unit || 'pcs',
    unitCost: parsedCost > 0 ? parsedCost : Number(targetRow.unitCost || 0),
    expiryDate: cleanExp,
    source: sourceLabel,
    createdAt: now
  };

  targetRow.batches = sortBatchesFefo([...(targetRow.batches || []), newBatch]);
  targetRow.stockQty = Number(((Number(targetRow.stockQty) || 0) + parsedQty).toFixed(3));
  if (parsedCost > 0) targetRow.unitCost = parsedCost;
  targetRow.expiryDate = buildEarliestExpiry(targetRow.batches, cleanExp || targetRow.expiryDate);
  targetRow.updatedAt = now;

  return {
    ok: true,
    isNewItem: false,
    nextStocks,
    affectedRow: targetRow,
    newBatch
  };
}

/**
 * Edit detail item (nama, satuan, batas minimum, harga modal, tanggal expired) di lokasi tertentu.
 */
export function editLocationItem({
  locationStocks = [],
  rowId,
  itemName,
  unit,
  minLimit,
  unitCost,
  expiryDate
}) {
  const trimmedName = String(itemName || '').trim();
  if (!trimmedName) {
    return { ok: false, error: 'Nama bahan atau produk wajib diisi.' };
  }

  const now = new Date().toISOString();
  const cleanUnit = String(unit || 'pcs').trim() || 'pcs';
  const parsedMin = Math.max(0, Number(minLimit) || 0);
  const parsedCost = Math.max(0, Number(unitCost) || 0);
  const cleanExp = expiryDate ? String(expiryDate).slice(0, 10) : '';

  let updatedRow = null;
  const nextStocks = locationStocks.map((s) => {
    if (s.id !== rowId) return s;
    const nextBatches = Array.isArray(s.batches)
      ? s.batches.map((b, idx) =>
          idx === 0 && cleanExp !== undefined
            ? { ...b, unit: cleanUnit, unitCost: parsedCost, expiryDate: cleanExp || b.expiryDate || '' }
            : { ...b, unit: cleanUnit }
        )
      : [];
    updatedRow = {
      ...s,
      itemName: trimmedName,
      unit: cleanUnit,
      minLimit: parsedMin,
      unitCost: parsedCost,
      expiryDate: cleanExp || buildEarliestExpiry(nextBatches, ''),
      batches: nextBatches,
      updatedAt: now
    };
    return updatedRow;
  });

  if (!updatedRow) {
    return { ok: false, error: 'Data item tidak ditemukan.' };
  }

  return {
    ok: true,
    nextStocks,
    updatedRow
  };
}

/**
 * Hapus item dari daftar stok lokasi tertentu.
 */
export function deleteLocationItem({ locationStocks = [], rowId }) {
  const target = locationStocks.find((s) => s.id === rowId);
  if (!target) {
    return { ok: false, error: 'Data item tidak ditemukan.' };
  }
  return {
    ok: true,
    deletedRow: target,
    nextStocks: locationStocks.filter((s) => s.id !== rowId)
  };
}

/**
 * Gabungkan baris duplikat (nama & satuan sama persis di lokasi yang sama) menjadi 1 item dengan multi-batch FEFO.
 */
export function consolidateLocationStocks(stocks = []) {
  const byKey = new Map();
  const duplicateRowIds = [];

  for (const row of stocks || []) {
    const key = `${row.locationId}::${row.itemType || 'ingredient'}::${normalizeExactItemKey(
      row.itemName,
      row.unit
    )}`;
    const existing = byKey.get(key);
    if (!existing) {
      byKey.set(key, {
        ...row,
        batches: sortBatchesFefo(Array.isArray(row.batches) ? row.batches.map((b) => ({ ...b })) : [])
      });
      continue;
    }

    duplicateRowIds.push(row.id);
    const incomingBatches =
      Array.isArray(row.batches) && row.batches.length > 0
        ? row.batches.map((b) => ({ ...b }))
        : Number(row.stockQty) > 0
        ? [
            {
              id: `MRG-${row.id}`,
              batchCode: 'BATCH-LAMA',
              qty: Number(row.stockQty) || 0,
              unit: row.unit || existing.unit,
              unitCost: Number(row.unitCost ?? existing.unitCost ?? 0),
              expiryDate: row.expiryDate || ''
            }
          ]
        : [];

    existing.batches = sortBatchesFefo([...(existing.batches || []), ...incomingBatches]);
    existing.stockQty = Number(
      ((Number(existing.stockQty) || 0) + (Number(row.stockQty) || 0)).toFixed(3)
    );
    existing.expiryDate = buildEarliestExpiry(existing.batches, existing.expiryDate || row.expiryDate);
  }

  return {
    consolidated: Array.from(byKey.values()),
    duplicateRowIds
  };
}

/**
 * Buang (waste) batch yang sudah kedaluwarsa secara terpisah tanpa mengganggu batch lain yang masih layak di dalam item yang sama.
 */
export function disposeLocationExpiredBatches({
  locationStocks = [],
  rowId,
  batchId = null,
  todayIso = new Date().toISOString().slice(0, 10)
}) {
  const now = new Date().toISOString();
  const nextStocks = locationStocks.map((s) => ({
    ...s,
    batches: Array.isArray(s.batches) ? s.batches.map((b) => ({ ...b })) : []
  }));

  const row = nextStocks.find((s) => s.id === rowId);
  if (!row) {
    return { ok: false, error: 'Data stok tidak ditemukan.' };
  }

  let disposedQty = 0;
  let wasteCost = 0;
  const remainingBatches = [];

  for (const b of row.batches || []) {
    const bQty = Math.max(0, Number(b.qty) || 0);
    const shouldDispose = batchId
      ? String(b.id) === String(batchId)
      : bQty > 0 && isBatchExpired(b.expiryDate, todayIso);

    if (shouldDispose && bQty > 0) {
      disposedQty = Number((disposedQty + bQty).toFixed(3));
      wasteCost += Math.round(bQty * Number(b.unitCost ?? row.unitCost ?? 0));
    } else if (bQty > 0) {
      remainingBatches.push(b);
    }
  }

  // Fallback apabila item memiliki expiryDate level baris tanpa rincian array batches
  if (disposedQty <= 0 && !batchId && isBatchExpired(row.expiryDate, todayIso) && Number(row.stockQty) > 0) {
    disposedQty = Number(row.stockQty) || 0;
    wasteCost = Math.round(disposedQty * Number(row.unitCost || 0));
    row.batches = [];
    row.stockQty = 0;
    row.expiryDate = '';
    row.updatedAt = now;
    return {
      ok: true,
      nextStocks,
      affectedRow: row,
      disposedQty,
      wasteCost
    };
  }

  if (disposedQty <= 0) {
    return { ok: false, error: 'Tidak ada batch kedaluwarsa yang perlu dibuang pada item ini.' };
  }

  row.batches = sortBatchesFefo(remainingBatches);
  row.stockQty = Number(Math.max(0, (Number(row.stockQty) || 0) - disposedQty).toFixed(3));
  row.expiryDate = buildEarliestExpiry(row.batches, '');
  row.updatedAt = now;

  return {
    ok: true,
    nextStocks,
    affectedRow: row,
    disposedQty,
    wasteCost
  };
}

export function createTransferDraft({
  companyId,
  fromLocation,
  toLocation,
  items = [],
  requestedBy = '',
  shippedBy = '',
  directPush = false,
  notes = '',
  customTransferNumber = ''
}) {
  const now = new Date().toISOString();
  const transferNum = customTransferNumber || `TRF-${Date.now().toString().slice(-6)}`;
  return {
    id: `TRF-${Date.now()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
    companyId: String(companyId || 'SIM-ENT'),
    transferNumber: transferNum,
    fromLocationId: fromLocation.id,
    toLocationId: toLocation.id,
    fromLocationName: fromLocation.name,
    toLocationName: toLocation.name,
    status: directPush ? 'in_transit' : 'requested',
    requestedBy: requestedBy || '',
    shippedBy: directPush ? shippedBy : '',
    receivedBy: '',
    resolvedBy: '',
    shippedAt: directPush ? now : null,
    receivedAt: null,
    resolvedAt: null,
    notes: notes.trim(),
    items: items.map((it) => ({
      itemType: it.itemType || 'ingredient',
      itemId: String(it.itemId),
      itemName: it.itemName,
      unit: it.unit || 'pcs',
      qtyRequested: Number(it.qtyRequested ?? it.qtySent ?? 0),
      qtySent: directPush ? Number(it.qtySent ?? it.qtyRequested ?? 0) : 0,
      qtyReceived: 0,
      discrepancyQty: 0,
      discrepancyReason: '',
      discrepancyResolution: 'none',
      unitCost: Number(it.unitCost || 0),
      batchSnapshots: Array.isArray(it.batchSnapshots) ? it.batchSnapshots : []
    })),
    createdAt: now,
    updatedAt: now
  };
}

/**
 * Potong stok Warehouse (FEFO) & ubah status transfer menjadi 'in_transit'.
 */
export function shipTransferFromWarehouse({
  transfer,
  locationStocks = [],
  shipQtyMap = {},
  shippedBy = 'Stocker Warehouse'
}) {
  const now = new Date().toISOString();
  const nextStocks = locationStocks.map((s) => ({
    ...s,
    batches: Array.isArray(s.batches) ? s.batches.map((b) => ({ ...b })) : []
  }));

  const updatedItems = [];
  const changedRows = [];

  for (const item of transfer.items || []) {
    const requestedSend = Math.max(
      0,
      Number(shipQtyMap[item.itemId] !== undefined ? shipQtyMap[item.itemId] : item.qtyRequested) || 0
    );

    const whRow = nextStocks.find(
      (s) =>
        s.locationId === transfer.fromLocationId &&
        s.itemType === item.itemType &&
        String(s.itemId) === String(item.itemId)
    );

    const available = whRow ? Math.max(0, Number(whRow.stockQty) || 0) : 0;
    if (requestedSend <= 0 || requestedSend > available) {
      return {
        ok: false,
        error: `Stok Gudang Pusat untuk "${item.itemName}" tidak cukup (tersedia ${available} ${item.unit}, mau dikirim ${requestedSend} ${item.unit}).`
      };
    }

    let remainingToPull = requestedSend;
    const sortedWhBatches = sortBatchesFefo(whRow.batches);
    const snapshots = [];

    for (const batch of sortedWhBatches) {
      if (remainingToPull <= 0) break;
      const bQty = Math.max(0, Number(batch.qty) || 0);
      if (bQty <= 0) continue;
      const take = Math.min(bQty, remainingToPull);
      batch.qty = Number((bQty - take).toFixed(3));
      remainingToPull = Number((remainingToPull - take).toFixed(3));
      snapshots.push({
        batchCode: batch.batchCode || `WH-${item.itemId.slice(-3)}`,
        expiryDate: batch.expiryDate || whRow.expiryDate || '',
        unitCost: Number(batch.unitCost ?? whRow.unitCost ?? 0),
        qty: take
      });
    }

    if (remainingToPull > 0) {
      snapshots.push({
        batchCode: `WH-${item.itemId.slice(-3)}`,
        expiryDate: whRow.expiryDate || '',
        unitCost: Number(whRow.unitCost || 0),
        qty: remainingToPull
      });
    }

    whRow.batches = sortedWhBatches.filter((b) => (Number(b.qty) || 0) > 0);
    whRow.stockQty = Number(Math.max(0, available - requestedSend).toFixed(3));
    whRow.expiryDate = buildEarliestExpiry(whRow.batches, '');
    whRow.updatedAt = now;
    changedRows.push(whRow);

    updatedItems.push({
      ...item,
      qtySent: requestedSend,
      unitCost: Number(whRow.unitCost || item.unitCost || 0),
      batchSnapshots: snapshots
    });
  }

  return {
    ok: true,
    nextStocks,
    changedRows,
    updatedTransfer: {
      ...transfer,
      status: 'in_transit',
      shippedBy,
      shippedAt: now,
      updatedAt: now,
      items: updatedItems
    }
  };
}

/**
 * Crosscheck & Terima di Outlet:
 * - Idempotent guard: hanya bisa dijalankan jika status masih 'in_transit'.
 * - Stok Outlet bertambah sebesar qtyReceived (digabung di tabel stok Outlet dengan batch FEFO masing-masing).
 * - Jika qtyReceived < qtySent, wajib alasan selisih & memicu discrepancy_pending untuk dikirim susulan oleh Stocker Warehouse.
 */
export function receiveTransferAtOutlet({
  transfer,
  locationStocks = [],
  receivedQtyMap = {},
  reasonMap = {},
  receivedBy = 'Stocker Outlet'
}) {
  if (!transfer || transfer.status !== 'in_transit') {
    return {
      ok: false,
      error: 'Kiriman ini sudah pernah dikonfirmasi sebelumnya.'
    };
  }

  const now = new Date().toISOString();
  const nextStocks = locationStocks.map((s) => ({
    ...s,
    batches: Array.isArray(s.batches) ? s.batches.map((b) => ({ ...b })) : []
  }));

  let hasDiscrepancy = false;
  const updatedItems = [];
  const changedRows = [];

  for (const item of transfer.items || []) {
    const qtySent = Math.max(0, Number(item.qtySent) || 0);
    const rawRec =
      receivedQtyMap[item.itemId] !== undefined ? Number(receivedQtyMap[item.itemId]) : qtySent;
    const qtyReceived = Math.max(0, Number.isFinite(rawRec) ? rawRec : 0);

    if (qtyReceived > qtySent) {
      return {
        ok: false,
        error: `Jumlah diterima "${item.itemName}" (${qtyReceived}) tidak boleh melebihi jumlah dikirim (${qtySent} ${item.unit}).`
      };
    }

    const discrepancyQty = Number(Math.max(0, qtySent - qtyReceived).toFixed(3));
    const reason = String(reasonMap[item.itemId] || '').trim();
    if (discrepancyQty > 0 && !reason) {
      return {
        ok: false,
        error: `Alasan barang kurang wajib dipilih untuk "${item.itemName}" (kurang ${discrepancyQty} ${item.unit}).`
      };
    }

    if (discrepancyQty > 0) hasDiscrepancy = true;

    const incomingKey = normalizeExactItemKey(item.itemName, item.unit);
    let outRow = nextStocks.find(
      (s) =>
        s.locationId === transfer.toLocationId &&
        s.itemType === item.itemType &&
        (String(s.itemId) === String(item.itemId) ||
          normalizeExactItemKey(s.itemName, s.unit) === incomingKey)
    );

    if (!outRow) {
      outRow = {
        id: `${transfer.toLocationId}:${item.itemType}:${item.itemId}`,
        companyId: transfer.companyId,
        locationId: transfer.toLocationId,
        itemType: item.itemType,
        itemId: String(item.itemId),
        itemName: item.itemName,
        unit: item.unit,
        stockQty: 0,
        minLimit: 5,
        unitCost: Number(item.unitCost || 0),
        expiryDate: '',
        batches: []
      };
      nextStocks.push(outRow);
    }

    let remainingToAdd = qtyReceived;
    for (const snap of item.batchSnapshots || []) {
      if (remainingToAdd <= 0) break;
      const take = Math.min(Number(snap.qty) || 0, remainingToAdd);
      if (take <= 0) continue;
      remainingToAdd = Number((remainingToAdd - take).toFixed(3));
      outRow.batches.push({
        id: `RCV-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        batchCode: snap.batchCode || transfer.transferNumber,
        qty: take,
        unit: item.unit,
        unitCost: Number(snap.unitCost ?? item.unitCost ?? 0),
        expiryDate: snap.expiryDate || '',
        source: 'Kiriman Pusat'
      });
    }

    if (remainingToAdd > 0) {
      outRow.batches.push({
        id: `RCV-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        batchCode: transfer.transferNumber,
        qty: remainingToAdd,
        unit: item.unit,
        unitCost: Number(item.unitCost || 0),
        expiryDate: '',
        source: 'Kiriman Pusat'
      });
    }

    outRow.batches = sortBatchesFefo(outRow.batches);
    outRow.stockQty = Number(((Number(outRow.stockQty) || 0) + qtyReceived).toFixed(3));
    outRow.expiryDate = buildEarliestExpiry(outRow.batches, outRow.expiryDate);
    outRow.updatedAt = now;
    changedRows.push(outRow);

    updatedItems.push({
      ...item,
      qtyReceived,
      discrepancyQty,
      discrepancyReason: discrepancyQty > 0 ? reason : '',
      discrepancyResolution: discrepancyQty > 0 ? 'pending' : 'none'
    });
  }

  return {
    ok: true,
    hasDiscrepancy,
    nextStocks,
    changedRows,
    updatedTransfer: {
      ...transfer,
      status: hasDiscrepancy ? 'discrepancy_pending' : 'received',
      receivedBy,
      receivedAt: now,
      updatedAt: now,
      items: updatedItems
    }
  };
}

/**
 * Kirim Susulan oleh Stocker Warehouse untuk menutup kekurangan (discrepancy_pending):
 * - Memotong stok Warehouse sebesar discrepancyQty (FEFO).
 * - Membuat kiriman baru berstatus 'in_transit' menuju Outlet yang melapor kurang.
 * - Menandai transfer asal sebagai 'discrepancy_resolved' (follow_up_shipped).
 */
export function shipDiscrepancyFollowUp({
  transfer,
  locationStocks = [],
  shippedBy = 'Stocker Warehouse'
}) {
  if (!transfer || transfer.status !== 'discrepancy_pending') {
    return {
      ok: false,
      error: 'Laporan selisih ini sudah diselesaikan sebelumnya.'
    };
  }

  const shortItems = (transfer.items || []).filter(
    (it) => Number(it.discrepancyQty) > 0 && it.discrepancyResolution === 'pending'
  );
  if (shortItems.length === 0) {
    return {
      ok: false,
      error: 'Tidak ada item kurang yang perlu dikirim susulan.'
    };
  }

  const followUpDraft = createTransferDraft({
    companyId: transfer.companyId,
    fromLocation: { id: transfer.fromLocationId, name: transfer.fromLocationName },
    toLocation: { id: transfer.toLocationId, name: transfer.toLocationName },
    items: shortItems.map((it) => ({
      itemType: it.itemType,
      itemId: it.itemId,
      itemName: it.itemName,
      unit: it.unit,
      qtyRequested: Number(it.discrepancyQty),
      qtySent: Number(it.discrepancyQty),
      unitCost: Number(it.unitCost || 0)
    })),
    shippedBy,
    directPush: true,
    notes: `Kiriman susulan kekurangan ${transfer.transferNumber}`,
    customTransferNumber: `${transfer.transferNumber}-SUSULAN`
  });

  const shipQtyMap = {};
  shortItems.forEach((it) => {
    shipQtyMap[it.itemId] = Number(it.discrepancyQty);
  });

  const shipRes = shipTransferFromWarehouse({
    transfer: followUpDraft,
    locationStocks,
    shipQtyMap,
    shippedBy
  });

  if (!shipRes.ok) {
    return shipRes;
  }

  const now = new Date().toISOString();
  const updatedOriginalTransfer = {
    ...transfer,
    status: 'discrepancy_resolved',
    resolvedBy: shippedBy,
    resolvedAt: now,
    updatedAt: now,
    items: (transfer.items || []).map((it) =>
      Number(it.discrepancyQty) > 0
        ? { ...it, discrepancyResolution: 'follow_up_shipped' }
        : it
    )
  };

  return {
    ok: true,
    nextStocks: shipRes.nextStocks,
    changedRows: shipRes.changedRows,
    updatedOriginalTransfer,
    followUpTransfer: shipRes.updatedTransfer
  };
}

/**
 * Resolusi selisih alternatif oleh Admin (misal tutup sebagai waste/susut transit).
 */
export function resolveTransferDiscrepancy({
  transfer,
  locationStocks = [],
  resolutionAction = 'write_off_waste',
  resolvedBy = 'Admin'
}) {
  const now = new Date().toISOString();
  const nextStocks = locationStocks.map((s) => ({
    ...s,
    batches: Array.isArray(s.batches) ? s.batches.map((b) => ({ ...b })) : []
  }));

  let totalWasteCost = 0;
  const changedRows = [];

  const updatedItems = (transfer.items || []).map((item) => {
    const disc = Math.max(0, Number(item.discrepancyQty) || 0);
    if (disc <= 0 || item.discrepancyResolution !== 'pending') {
      return item;
    }

    if (resolutionAction === 'return_to_warehouse') {
      const whRow = nextStocks.find(
        (s) =>
          s.locationId === transfer.fromLocationId &&
          s.itemType === item.itemType &&
          String(s.itemId) === String(item.itemId)
      );
      if (whRow) {
        whRow.stockQty = Number(((Number(whRow.stockQty) || 0) + disc).toFixed(3));
        whRow.batches.push({
          id: `RET-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          batchCode: `RET-${transfer.transferNumber}`,
          qty: disc,
          unit: item.unit,
          unitCost: Number(item.unitCost || whRow.unitCost || 0),
          expiryDate: item.batchSnapshots?.[0]?.expiryDate || whRow.expiryDate || '',
          source: ' Pengembalian Selisih'
        });
        whRow.updatedAt = now;
        changedRows.push(whRow);
      }
    } else {
      totalWasteCost += Math.round(disc * (Number(item.unitCost) || 0));
    }

    return {
      ...item,
      discrepancyResolution: resolutionAction
    };
  });

  return {
    nextStocks,
    changedRows,
    totalWasteCost,
    updatedTransfer: {
      ...transfer,
      status: 'discrepancy_resolved',
      resolvedBy,
      resolvedAt: now,
      updatedAt: now,
      items: updatedItems
    }
  };
}
