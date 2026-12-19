import { useState, useMemo, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Warehouse,
  Store,
  ArrowDownToLine,
  Send,
  PackageCheck,
  AlertTriangle,
  Plus,
  CheckCircle2,
  Trash2,
  X,
  Clock,
  RefreshCw,
  Search,
  PackagePlus,
  Edit3,
  ChevronDown,
  ChevronUp,
  Layers,
  ScanText
} from 'lucide-react';
import {
  TRANSFER_STATUS_META,
  DISCREPANCY_REASONS,
  isBatchExpired,
  isBatchNearExpiry
} from '../../../utils/warehouseTransferEngine';
import EnterpriseBranchModal from './EnterpriseBranchModal';
import AiStockInModal from './AiStockInModal';

const UNIT_OPTIONS_FNB = ['kg', 'gram', 'liter', 'ml', 'pcs', 'pack', 'botol', 'kaleng'];
const UNIT_OPTIONS_RETAIL = ['pcs', 'botol', 'bungkus', 'pack', 'kaleng', 'dus', 'liter', 'kg'];

const formatQty = (val) => {
  const num = Number(val) || 0;
  return Number.isInteger(num) ? String(num) : num.toFixed(2).replace(/\.?0+$/, '');
};

export default function MultiWarehouseModule({
  businessType = 'fnb',
  userRole = 'superadmin',
  activeLocationId = '',
  activeLocationType = 'warehouse',
  locations = [],
  locationStocks = [],
  stockTransfers = [],
  isSyncing = false,
  onRefreshSync,
  onInboundOrAddStock,
  onBatchInboundLocationStocks,
  onEditLocationStock,
  onDeleteLocationStock,
  onDisposeExpiredBatch,
  globalIngredients = [],
  globalProducts = [],
  onImportGlobalItemsToLocation,
  onCreateTransfer,
  onReceiveTransfer,
  onFollowUpDiscrepancy,
  onResolveDiscrepancy,
  onAddOutletLocation,
  onRenameOutletLocation,
  onDeleteOutletLocation,
  onSelectLocation,
  onOpenBranchModal,
  isSimulationMode = false
}) {
  const isAdmin = userRole === 'superadmin';
  const isRetail = businessType === 'retail';
  const itemNoun = isRetail ? 'Produk' : 'Bahan Baku';
  const unitChoices = isRetail ? UNIT_OPTIONS_RETAIL : UNIT_OPTIONS_FNB;
  const todayIso = new Date().toISOString().slice(0, 10);

  const warehouseLocation =
    locations.find((l) => l.type === 'warehouse') || locations[0] || null;
  const outletLocations = useMemo(
    () => locations.filter((l) => l.type === 'outlet'),
    [locations]
  );

  const [adminViewLocId, setAdminViewLocId] = useState(
    () => activeLocationId || warehouseLocation?.id || outletLocations[0]?.id || ''
  );

  useEffect(() => {
    if (isAdmin && activeLocationId && locations.some((l) => l.id === activeLocationId)) {
      setAdminViewLocId(activeLocationId);
    }
  }, [isAdmin, activeLocationId, locations]);

  const effectiveLocationId = isAdmin
    ? adminViewLocId || warehouseLocation?.id || ''
    : activeLocationId ||
      (activeLocationType === 'warehouse' ? warehouseLocation?.id : outletLocations[0]?.id) ||
      '';

  const effectiveLocation =
    locations.find((l) => l.id === effectiveLocationId) ||
    (activeLocationType === 'warehouse' ? warehouseLocation : outletLocations[0]) ||
    null;

  const isViewingWarehouse = effectiveLocation?.type === 'warehouse';

  // Filter & pencarian tabel stok lokasi aktif
  const [searchQuery, setSearchQuery] = useState('');
  const [stockFilter, setStockFilter] = useState('all'); // 'all' | 'low' | 'expired'
  const [transferFilter, setTransferFilter] = useState('all'); // 'all' | 'in_transit' | 'discrepancy' | 'done'
  const [expandedBatchIds, setExpandedBatchIds] = useState({});

  const toggleBatchExpand = (rowId) => {
    setExpandedBatchIds((prev) => ({
      ...prev,
      [rowId]: prev[rowId] === undefined ? false : !prev[rowId]
    }));
  };

  // Modal Tambah / Barang Masuk (Warehouse maupun Lokal Cabang)
  const [stockModalOpen, setStockModalOpen] = useState(false);
  const [aiStockModalOpen, setAiStockModalOpen] = useState(false);
  const [stockForm, setStockForm] = useState({
    mode: 'existing', // 'existing' | 'new'
    existingItemId: '',
    newItemName: '',
    unit: isRetail ? 'pcs' : 'kg',
    qty: '',
    unitCost: '',
    minLimit: '5',
    expiryDate: ''
  });

  // Modal Kirim Barang dari Warehouse ke Cabang
  const [sendModalOpen, setSendModalOpen] = useState(false);
  const [sendForm, setSendForm] = useState({
    toLocationId: outletLocations[0]?.id || '',
    itemId: '',
    qty: '',
    notes: ''
  });

  // Modal Konfirmasi Terima / Lapor Kurang di Outlet
  const [receiveModalTransfer, setReceiveModalTransfer] = useState(null);
  const [receivedQtyMap, setReceivedQtyMap] = useState({});
  const [reasonMap, setReasonMap] = useState({});

  // Modal Kelola Cabang (Admin CRUD Cabang)
  const [newOutletOpen, setNewOutletOpen] = useState(false);

  // Modal Edit Item Lokasi
  const [editItemRow, setEditItemRow] = useState(null);
  const [editItemForm, setEditItemForm] = useState({
    itemName: '',
    unit: 'kg',
    minLimit: '5',
    unitCost: '',
    expiryDate: ''
  });
  const [confirmDeleteRow, setConfirmDeleteRow] = useState(null);

  const [modalError, setModalError] = useState('');
  const [isSubmittingModal, setIsSubmittingModal] = useState(false);
  const [busyActionId, setBusyActionId] = useState('');
  const [isImportingGlobal, setIsImportingGlobal] = useState(false);

  // Tutup modal dengan tombol Escape
  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key !== 'Escape' || isSubmittingModal) return;
      if (receiveModalTransfer) setReceiveModalTransfer(null);
      else if (sendModalOpen) setSendModalOpen(false);
      else if (stockModalOpen) setStockModalOpen(false);
      else if (editItemRow) setEditItemRow(null);
      else if (confirmDeleteRow) setConfirmDeleteRow(null);
      else if (newOutletOpen) setNewOutletOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    receiveModalTransfer,
    sendModalOpen,
    stockModalOpen,
    editItemRow,
    confirmDeleteRow,
    newOutletOpen,
    isSubmittingModal
  ]);

  const expectedItemType = isRetail ? 'product' : 'ingredient';

  // Stok ketat hanya milik lokasi yang sedang dibuka (Warehouse dan Outlet tidak tercampur)
  const scopedStocks = useMemo(
    () =>
      locationStocks.filter(
        (s) =>
          s.locationId === effectiveLocation?.id &&
          (!s.itemType || s.itemType === expectedItemType)
      ),
    [locationStocks, effectiveLocation?.id, expectedItemType]
  );

  const missingGlobalItemsForOutlet = useMemo(() => {
    if (!isAdmin || isViewingWarehouse || !effectiveLocation) return [];
    const sourceList = isRetail ? globalProducts : globalIngredients;
    const existingKeys = new Set(
      scopedStocks.map(
        (s) =>
          `${String(s.itemName || '').trim().toLowerCase()}::${String(s.unit || 'pcs')
            .trim()
            .toLowerCase()}`
      )
    );
    return (sourceList || []).filter((item) => {
      const k = `${String(item.name || '').trim().toLowerCase()}::${String(item.unit || 'pcs')
        .trim()
        .toLowerCase()}`;
      return item.name && !existingKeys.has(k);
    });
  }, [isAdmin, isViewingWarehouse, effectiveLocation, isRetail, globalProducts, globalIngredients, scopedStocks]);

  const warehouseStocks = useMemo(
    () =>
      warehouseLocation
        ? locationStocks.filter(
            (s) =>
              s.locationId === warehouseLocation.id &&
              (!s.itemType || s.itemType === expectedItemType)
          )
        : [],
    [locationStocks, warehouseLocation, expectedItemType]
  );

  const availableWarehouseStocks = useMemo(
    () => warehouseStocks.filter((s) => Number(s.stockQty) > 0),
    [warehouseStocks]
  );

  // Transfer sesuai lokasi aktif
  const scopedTransfers = useMemo(() => {
    if (isViewingWarehouse) {
      return stockTransfers.filter((t) => t.fromLocationId === warehouseLocation?.id);
    }
    return stockTransfers.filter((t) => t.toLocationId === effectiveLocation?.id);
  }, [stockTransfers, isViewingWarehouse, warehouseLocation?.id, effectiveLocation?.id]);

  const incomingOutletTransfers = useMemo(
    () =>
      stockTransfers.filter(
        (t) => t.toLocationId === effectiveLocation?.id && t.status === 'in_transit'
      ),
    [stockTransfers, effectiveLocation?.id]
  );

  const discrepancyTransfersForWarehouse = useMemo(
    () =>
      stockTransfers.filter(
        (t) =>
          t.status === 'discrepancy_pending' &&
          (!warehouseLocation || t.fromLocationId === warehouseLocation.id)
      ),
    [stockTransfers, warehouseLocation]
  );

  const inTransitWarehouseCount = useMemo(
    () =>
      stockTransfers.filter(
        (t) =>
          t.status === 'in_transit' &&
          (!warehouseLocation || t.fromLocationId === warehouseLocation.id)
      ).length,
    [stockTransfers, warehouseLocation]
  );

  const hasExpiredInRow = (row) => {
    if (Array.isArray(row.batches) && row.batches.length > 0) {
      return row.batches.some((b) => Number(b.qty) > 0 && isBatchExpired(b.expiryDate, todayIso));
    }
    return Number(row.stockQty) > 0 && isBatchExpired(row.expiryDate, todayIso);
  };

  const lowStockCount = scopedStocks.filter(
    (s) => Number(s.stockQty) <= Number(s.minLimit || 5)
  ).length;
  const expiredRowCount = scopedStocks.filter((s) => hasExpiredInRow(s)).length;

  const filteredStocks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return scopedStocks.filter((row) => {
      if (q && !String(row.itemName || '').toLowerCase().includes(q)) return false;
      if (stockFilter === 'low') {
        return Number(row.stockQty) <= Number(row.minLimit || 5);
      }
      if (stockFilter === 'expired') {
        return hasExpiredInRow(row);
      }
      return true;
    });
  }, [scopedStocks, searchQuery, stockFilter, todayIso]);

  const filteredTransfers = useMemo(() => {
    return scopedTransfers.filter((t) => {
      if (transferFilter === 'in_transit') return t.status === 'in_transit';
      if (transferFilter === 'discrepancy') return t.status === 'discrepancy_pending';
      if (transferFilter === 'done') {
        return t.status === 'received' || t.status === 'discrepancy_resolved';
      }
      return true;
    });
  }, [scopedTransfers, transferFilter]);

  const openStockModal = (presetItem = null, forceNew = false) => {
    const list = scopedStocks;
    const target = presetItem || list[0] || null;
    const useNew = forceNew || !target;
    setStockForm({
      mode: useNew ? 'new' : 'existing',
      existingItemId: target ? String(target.itemId) : '',
      newItemName: '',
      unit: target?.unit || (isRetail ? 'pcs' : 'kg'),
      qty: '',
      unitCost: target ? String(target.unitCost || '') : '',
      minLimit: target ? String(target.minLimit || 5) : '5',
      expiryDate: ''
    });
    setModalError('');
    setStockModalOpen(true);
  };

  const openSendModal = (presetItem = null) => {
    const candidate = presetItem && Number(presetItem.stockQty) > 0
      ? presetItem
      : availableWarehouseStocks[0] || warehouseStocks[0] || null;
    setSendForm({
      toLocationId: outletLocations[0]?.id || '',
      itemId: candidate ? String(candidate.itemId) : '',
      qty: '',
      notes: ''
    });
    setModalError('');
    setSendModalOpen(true);
  };

  const openEditItemModal = (row) => {
    setEditItemRow(row);
    setEditItemForm({
      itemName: row.itemName || '',
      unit: row.unit || (isRetail ? 'pcs' : 'kg'),
      minLimit: String(row.minLimit ?? 5),
      unitCost: String(row.unitCost ?? 0),
      expiryDate: row.expiryDate ? String(row.expiryDate).slice(0, 10) : ''
    });
    setModalError('');
  };

  const handleSubmitEditItem = async (e) => {
    e.preventDefault();
    if (!editItemRow) return;
    setModalError('');
    setIsSubmittingModal(true);
    try {
      const res = await onEditLocationStock?.({
        rowId: editItemRow.id,
        itemName: editItemForm.itemName,
        unit: editItemForm.unit,
        minLimit: editItemForm.minLimit,
        unitCost: editItemForm.unitCost,
        expiryDate: editItemForm.expiryDate
      });
      if (res && res.ok === false) {
        setModalError(res.error || 'Gagal menyimpan perubahan item.');
        return;
      }
      setEditItemRow(null);
    } finally {
      setIsSubmittingModal(false);
    }
  };

  const handleConfirmDeleteItem = async () => {
    if (!confirmDeleteRow) return;
    setIsSubmittingModal(true);
    try {
      await onDeleteLocationStock?.(confirmDeleteRow);
      setConfirmDeleteRow(null);
    } finally {
      setIsSubmittingModal(false);
    }
  };

  const openReceiveModal = (trf) => {
    const initialRec = {};
    const initialReason = {};
    (trf.items || []).forEach((it) => {
      initialRec[it.itemId] = String(it.qtySent || 0);
      initialReason[it.itemId] = '';
    });
    setReceivedQtyMap(initialRec);
    setReasonMap(initialReason);
    setModalError('');
    setReceiveModalTransfer(trf);
  };

  const handleSubmitStockIn = async (e) => {
    e.preventDefault();
    if (!effectiveLocation) return;
    setModalError('');
    setIsSubmittingModal(true);
    try {
      const res = await onInboundOrAddStock?.({
        location: effectiveLocation,
        mode: stockForm.mode,
        existingItemId: stockForm.existingItemId,
        newItemName: stockForm.newItemName,
        unit: stockForm.unit,
        itemType: expectedItemType,
        qty: Number(stockForm.qty),
        unitCost: stockForm.unitCost !== '' ? Number(stockForm.unitCost) : 0,
        minLimit: stockForm.minLimit !== '' ? Number(stockForm.minLimit) : 5,
        expiryDate: stockForm.expiryDate || ''
      });
      if (res && res.ok === false) {
        setModalError(res.error || 'Gagal menyimpan stok masuk.');
        return;
      }
      setStockModalOpen(false);
    } finally {
      setIsSubmittingModal(false);
    }
  };

  const handleAiWarehouseBatchStockIn = async (selectedRows = [], meta = {}) => {
    if (!effectiveLocation || !Array.isArray(selectedRows) || selectedRows.length === 0) {
      return { ok: false, error: 'Lokasi gudang atau daftar barang belum valid.' };
    }
    if (onBatchInboundLocationStocks) {
      return onBatchInboundLocationStocks({
        location: effectiveLocation,
        items: selectedRows,
        itemType: expectedItemType,
        sourceLabel: meta?.supplierNote || 'AI Smart Stock-In'
      });
    }
    let savedCount = 0;
    let failedCount = 0;
    for (const row of selectedRows) {
      const cleanName = String(row.name || '').trim();
      const qtyNum = Number(row.qty);
      if (!cleanName || !Number.isFinite(qtyNum) || qtyNum <= 0) continue;

      const existingRow = scopedStocks.find(
        (s) =>
          (row.matchedItemId && String(s.itemId) === String(row.matchedItemId)) ||
          String(s.itemName || '').trim().toLowerCase() === cleanName.toLowerCase()
      );

      const res = await onInboundOrAddStock?.({
        location: effectiveLocation,
        mode: existingRow ? 'existing' : 'new',
        existingItemId: existingRow ? String(existingRow.itemId) : '',
        newItemName: existingRow ? existingRow.itemName : cleanName,
        unit: existingRow ? existingRow.unit : row.unit || (isRetail ? 'pcs' : 'kg'),
        itemType: expectedItemType,
        qty: qtyNum,
        unitCost: row.unitPrice !== '' && row.unitPrice !== undefined ? Number(row.unitPrice) : 0,
        minLimit: row.minLimit !== '' && row.minLimit !== undefined ? Number(row.minLimit) : 5,
        expiryDate: row.expiryDate || ''
      });
      if (res && res.ok === false) {
        failedCount += 1;
      } else {
        savedCount += 1;
      }
    }
    if (savedCount === 0 && failedCount > 0) {
      return { ok: false, error: 'Gagal menyimpan stok ke lokasi aktif.' };
    }
    return { ok: true, savedCount, failedCount };
  };

  const handleSubmitSendToOutlet = async (e) => {
    e.preventDefault();
    setModalError('');
    const item = warehouseStocks.find((s) => String(s.itemId) === String(sendForm.itemId));
    const toLoc = outletLocations.find((o) => o.id === sendForm.toLocationId);
    const parsedQty = Number(sendForm.qty);

    if (!toLoc) {
      setModalError('Pilih cabang tujuan pengiriman terlebih dahulu.');
      return;
    }
    if (!item || !Number.isFinite(parsedQty) || parsedQty <= 0) {
      setModalError(`Pilih ${itemNoun.toLowerCase()} dan isi jumlah kirim lebih dari 0.`);
      return;
    }

    setIsSubmittingModal(true);
    try {
      const res = await onCreateTransfer?.({
        fromLocation: warehouseLocation,
        toLocation: toLoc,
        item,
        qty: parsedQty,
        directPush: true,
        notes: sendForm.notes
      });
      if (res && res.ok === false) {
        setModalError(res.error || 'Gagal mengirim stok ke cabang.');
        return;
      }
      setSendModalOpen(false);
    } finally {
      setIsSubmittingModal(false);
    }
  };

  const handleConfirmReceive = async (e) => {
    e.preventDefault();
    if (!receiveModalTransfer) return;
    setModalError('');
    setIsSubmittingModal(true);
    try {
      const res = await onReceiveTransfer?.(receiveModalTransfer, receivedQtyMap, reasonMap);
      if (res && res.ok === false) {
        setModalError(res.error || 'Periksa kembali jumlah diterima dan alasan selisih.');
        return;
      }
      setReceiveModalTransfer(null);
    } finally {
      setIsSubmittingModal(false);
    }
  };

  const handleTriggerFollowUp = async (trf) => {
    setBusyActionId(trf.id);
    try {
      await onFollowUpDiscrepancy?.(trf);
    } finally {
      setBusyActionId('');
    }
  };

  const handleTriggerWasteDispose = async (row, batchId = null) => {
    setBusyActionId(`${row.id}:${batchId || 'all'}`);
    try {
      await onDisposeExpiredBatch?.({ row, batchId });
    } finally {
      setBusyActionId('');
    }
  };

  const selectedSendItem = warehouseStocks.find(
    (s) => String(s.itemId) === String(sendForm.itemId)
  );

  return (
    <div className="space-y-6 pb-16">
      {/* ONBOARDING STEPPER: KHUSUS ADMIN ENTERPRISE YANG BELUM MEMILIKI CABANG OUTLET */}
      {isAdmin && outletLocations.length === 0 && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25 }}
          className="bg-gradient-to-br from-[#141414] via-zinc-900 to-zinc-950 text-white rounded-3xl p-6 sm:p-7 border border-zinc-800 shadow-lg space-y-5"
        >
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1.5">
              <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full bg-[#F59E0B]/15 text-[#F59E0B] border border-[#F59E0B]/30">
                <Store size={12} aria-hidden="true" /> Langkah Awal Enterprise
              </span>
              <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight">
                Buat Cabang Outlet Pertama Anda
              </h2>
              <p className="text-xs sm:text-sm text-zinc-300 max-w-2xl leading-relaxed">
                Saat ini perusahaan Anda baru memiliki <strong className="text-white">Gudang Pusat (Central Warehouse)</strong>. Buat minimal 1 Cabang Outlet agar Anda bisa mengirim stok, menempatkan karyawan, dan mulai berjualan di Kasir POS.
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                onOpenBranchModal ? onOpenBranchModal() : setNewOutletOpen(true)
              }
              className="min-h-[46px] px-5 py-3 rounded-xl bg-[#F59E0B] hover:bg-[#D97706] text-[#141414] text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 shadow-md cursor-pointer active:scale-[0.98] transition-all shrink-0"
            >
              <Plus size={16} aria-hidden="true" /> Buat Cabang Outlet Pertama
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 pt-1">
            {[
              { step: '1', title: 'Buat Cabang Outlet', desc: 'Cabang ke-1 gratis termasuk paket', active: true },
              { step: '2', title: 'Tetapkan Karyawan', desc: 'Tugaskan Kasir, Stocker, Finance', active: false },
              { step: '3', title: 'Kirim Stok ke Cabang', desc: 'Surat jalan & konfirmasi Stocker', active: false },
              { step: '4', title: 'Mulai Jualan di Kasir', desc: 'Potong stok FEFO & laba cabang', active: false }
            ].map((item) => (
              <div
                key={item.step}
                className={`rounded-2xl p-3.5 border transition-colors ${
                  item.active
                    ? 'bg-[#F59E0B]/10 border-[#F59E0B]/45'
                    : 'bg-white/[0.03] border-zinc-800'
                }`}
              >
                <div className="flex items-center gap-2 mb-1">
                  <span
                    className={`w-5 h-5 rounded-full text-[10px] font-mono font-extrabold flex items-center justify-center ${
                      item.active
                        ? 'bg-[#F59E0B] text-[#141414]'
                        : 'bg-zinc-800 text-zinc-400'
                    }`}
                  >
                    {item.step}
                  </span>
                  <span
                    className={`text-xs font-extrabold ${
                      item.active ? 'text-[#F59E0B]' : 'text-zinc-200'
                    }`}
                  >
                    {item.title}
                  </span>
                </div>
                <p className="text-[11px] text-zinc-400 pl-7">{item.desc}</p>
              </div>
            ))}
          </div>
        </motion.div>
      )}

      {/* HEADER UTAMA: TERPISAH JELAS ANTARA WAREHOUSE VS OUTLET */}
      <div className="bg-white border border-zinc-200 rounded-2xl p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`font-mono text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-lg inline-flex items-center gap-1.5 ${
                isViewingWarehouse
                  ? 'bg-[#141414] text-[#F59E0B]'
                  : 'bg-emerald-700 text-white'
              }`}
            >
              {isViewingWarehouse ? (
                <Warehouse size={12} aria-hidden="true" />
              ) : (
                <Store size={12} aria-hidden="true" />
              )}
              {isViewingWarehouse ? 'Gudang Pusat' : effectiveLocation?.name || 'Cabang'}
            </span>
          </div>

          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#141414]">
            {isViewingWarehouse
              ? 'Dashboard Stocker Gudang Pusat'
              : `Dashboard Stok ${effectiveLocation?.name || 'Cabang'}`}
          </h1>
          <p className="text-[#52525B] text-xs sm:text-[13px] font-medium">
            {isViewingWarehouse
              ? `1. Input ${itemNoun.toLowerCase()} masuk ke Gudang Pusat. 2. Pilih cabang tujuan lalu kirim stok.`
              : `Konfirmasi kiriman dari Gudang Pusat dan kelola stok ${itemNoun.toLowerCase()} khusus cabang ini.`}
          </p>
        </div>

        {/* TOMBOL AKSI UTAMA (FOKUS & MUDAH DITEMUKAN) */}
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {onRefreshSync && (
            <button
              type="button"
              onClick={onRefreshSync}
              disabled={isSyncing}
              aria-label="Sinkronkan data terbaru dari server"
              className="min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#FAFAFA] hover:bg-zinc-100 border border-zinc-200 text-[#141414] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <RefreshCw
                size={14}
                className={isSyncing ? 'animate-spin text-[#D97706]' : ''}
                aria-hidden="true"
              />
              <span>{isSyncing ? 'Sinkron...' : 'Refresh'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setAiStockModalOpen(true)}
            className="min-h-[44px] px-4 py-2.5 rounded-xl bg-white hover:bg-[#FFFBEB] border border-[#F59E0B] text-[#92400E] text-xs font-extrabold inline-flex items-center gap-2 cursor-pointer shadow-sm"
          >
            <ScanText size={15} className="text-[#D97706]" aria-hidden="true" />
            <span>Input Stok AI</span>
          </button>

          {isViewingWarehouse ? (
            <>
              <button
                type="button"
                onClick={() => openStockModal(null, scopedStocks.length === 0)}
                className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#141414] hover:bg-zinc-800 text-[#F59E0B] text-xs font-extrabold inline-flex items-center gap-2 cursor-pointer shadow-sm"
              >
                <ArrowDownToLine size={15} aria-hidden="true" />
                <span>+ Input Barang Masuk</span>
              </button>
              <button
                type="button"
                onClick={() => openSendModal(null)}
                className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#F59E0B] hover:bg-[#D97706] text-[#141414] text-xs font-extrabold inline-flex items-center gap-2 cursor-pointer shadow-sm"
              >
                <Send size={15} aria-hidden="true" />
                <span>Kirim ke Cabang</span>
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => openStockModal(null, true)}
              className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#141414] hover:bg-zinc-800 text-[#F59E0B] text-xs font-extrabold inline-flex items-center gap-2 cursor-pointer shadow-sm"
            >
              <PackagePlus size={15} aria-hidden="true" />
              <span>+ Tambah {itemNoun}</span>
            </button>
          )}
        </div>
      </div>


      {/* ========================================================================
          PRIORITAS 1 OUTLET: PANEL KIRIMAN MASUK DARI WAREHOUSE (KONFIRMASI TERIMA)
         ======================================================================== */}
      {!isViewingWarehouse && (
        <div
          className={`rounded-2xl border p-5 space-y-3.5 ${
            incomingOutletTransfers.length > 0
              ? 'bg-emerald-50/80 border-emerald-300'
              : 'bg-white border-zinc-200'
          }`}
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <PackageCheck
                size={18}
                className={
                  incomingOutletTransfers.length > 0 ? 'text-emerald-700' : 'text-zinc-400'
                }
                aria-hidden="true"
              />
              <div>
                <h2 className="text-sm font-extrabold text-[#141414]">
                  Kiriman Masuk dari Gudang Pusat ({incomingOutletTransfers.length} Menunggu Konfirmasi)
                </h2>
                <p className="text-xs text-[#52525B]">
                  Hitung fisik barang yang tiba. Jika sesuai, stok langsung masuk ke cabang ini. Jika ada yang kurang, laporkan agar Gudang Pusat mengirim susulan.
                </p>
              </div>
            </div>
          </div>

          {incomingOutletTransfers.length === 0 ? (
            <div className="bg-[#FAFAFA] border border-zinc-200 rounded-xl px-4 py-3 text-xs font-medium text-[#52525B]">
              Belum ada kiriman baru dari Gudang Pusat yang sedang dalam perjalanan ke cabang ini.
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
              {incomingOutletTransfers.map((trf) => (
                <div
                  key={trf.id}
                  className="bg-white border border-emerald-200 rounded-xl p-4 flex flex-col justify-between gap-3 shadow-sm"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-extrabold text-[#141414]">
                        {trf.transferNumber}
                      </span>
                      <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded-md bg-sky-50 text-sky-800 border border-sky-200">
                        Dari: {trf.fromLocationName}
                      </span>
                    </div>

                    <div className="bg-[#FAFAFA] border border-zinc-200 rounded-lg p-2.5 space-y-1">
                      {(trf.items || []).map((it) => (
                        <div
                          key={it.itemId}
                          className="flex items-center justify-between text-xs"
                        >
                          <span className="font-bold text-[#141414]">{it.itemName}</span>
                          <span className="font-mono font-extrabold text-emerald-800">
                            Dikirim: {formatQty(it.qtySent)} {it.unit}
                          </span>
                        </div>
                      ))}
                    </div>

                    {trf.notes && (
                      <p className="text-[11px] text-[#52525B]">Catatan: {trf.notes}</p>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => openReceiveModal(trf)}
                    className="min-h-[44px] w-full px-4 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <PackageCheck size={15} aria-hidden="true" />
                    <span>Konfirmasi Terima / Lapor Kurang</span>
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ========================================================================
          PRIORITAS 1 WAREHOUSE: LAPORAN BARANG KURANG DARI CABANG (KIRIM SUSULAN)
         ======================================================================== */}
      {isViewingWarehouse && discrepancyTransfersForWarehouse.length > 0 && (
        <div className="bg-red-50 border border-red-200 rounded-2xl p-5 space-y-3">
          <div className="flex items-center gap-2 text-red-900">
            <AlertTriangle size={18} className="text-red-700 shrink-0" aria-hidden="true" />
            <div>
              <h2 className="text-sm font-extrabold">
                {discrepancyTransfersForWarehouse.length} Laporan Barang Kurang dari Cabang (Perlu Kirim Susulan)
              </h2>
              <p className="text-xs text-red-800">
                Stocker Cabang melaporkan jumlah fisik yang diterima kurang dari surat jalan. Kirim susulan kekurangannya dari stok Gudang Pusat.
              </p>
            </div>
          </div>

          <div className="space-y-2.5">
            {discrepancyTransfersForWarehouse.map((trf) => {
              const discItems = (trf.items || []).filter((i) => Number(i.discrepancyQty) > 0);
              const isBusy = busyActionId === trf.id;
              return (
                <div
                  key={trf.id}
                  className="bg-white border border-red-200 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono text-xs font-extrabold text-[#141414]">
                        {trf.transferNumber}
                      </span>
                      <span className="text-xs font-bold text-[#52525B]">
                        Tujuan: {trf.toLocationName} (Diterima oleh {trf.receivedBy || 'Stocker Cabang'})
                      </span>
                    </div>
                    {discItems.map((it) => (
                      <p key={it.itemId} className="text-xs text-red-800 font-semibold">
                        {it.itemName}: Dikirim {formatQty(it.qtySent)} {it.unit}, Diterima{' '}
                        {formatQty(it.qtyReceived)} {it.unit} (
                        <strong>Kurang {formatQty(it.discrepancyQty)} {it.unit}</strong> karena{' '}
                        {it.discrepancyReason})
                      </p>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleTriggerFollowUp(trf)}
                      className="min-h-[44px] px-4 py-2 rounded-xl bg-[#141414] hover:bg-zinc-800 text-[#F59E0B] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      <Send size={13} aria-hidden="true" />
                      <span>{isBusy ? 'Memproses...' : 'Kirim Susulan Kekurangan'}</span>
                    </button>
                    {isAdmin && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => onResolveDiscrepancy?.(trf, 'write_off_waste')}
                        className="min-h-[44px] px-3.5 py-2 rounded-xl bg-white hover:bg-red-50 border border-red-300 text-red-700 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        <Trash2 size={13} aria-hidden="true" />
                        <span>Tutup sebagai Susut</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* RINGKASAN KPI SESUAI LOKASI */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        <div className="bg-white border border-zinc-200 rounded-2xl p-4">
          <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#52525B]">
            {isViewingWarehouse ? `Daftar ${itemNoun} Gudang Pusat` : `Total ${itemNoun} Cabang Ini`}
          </span>
          <p className="text-2xl font-extrabold font-mono text-[#141414] mt-1 tabular-nums">
            {scopedStocks.length}
          </p>
          <span className="text-[11px] text-[#52525B] font-medium">
            {isViewingWarehouse
              ? 'Stok tersedia di gudang pusat'
              : 'Stok tersedia di cabang ini'}
          </span>
        </div>

        <div className="bg-white border border-zinc-200 rounded-2xl p-4">
          <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-sky-800">
            {isViewingWarehouse ? 'Sedang Dikirim ke Cabang' : 'Menunggu Konfirmasi Terima'}
          </span>
          <p className="text-2xl font-extrabold font-mono text-[#141414] mt-1 tabular-nums">
            {isViewingWarehouse ? inTransitWarehouseCount : incomingOutletTransfers.length}
          </p>
          <span className="text-[11px] text-[#52525B] font-medium">
            {isViewingWarehouse
              ? `${discrepancyTransfersForWarehouse.length} laporan kurang aktif`
              : 'Kiriman dalam perjalanan'}
          </span>
        </div>

        <div className="bg-white border border-zinc-200 rounded-2xl p-4">
          <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-red-700">
            Stok Menipis / Ada Expired
          </span>
          <p
            className={`text-2xl font-extrabold font-mono mt-1 tabular-nums ${
              lowStockCount + expiredRowCount > 0 ? 'text-red-700' : 'text-emerald-700'
            }`}
          >
            {lowStockCount} / {expiredRowCount}
          </p>
          <span className="text-[11px] text-[#52525B] font-medium">
            {lowStockCount} menipis • {expiredRowCount} punya batch expired
          </span>
        </div>
      </div>

      {/* WORKSPACE UTAMA: TABEL STOK LOKASI + RIWAYAT PENGIRIMAN */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* TABEL STOK LOKASI (7 KOLOM) */}
        <div className="xl:col-span-7 bg-white border border-zinc-200 rounded-2xl p-5 shadow-sm space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-zinc-100 pb-3.5">
            <div>
              <h2 className="text-sm font-extrabold text-[#141414]">
                {isViewingWarehouse
                  ? `Stok Gudang Pusat (${warehouseLocation?.name || 'Gudang Pusat'})`
                  : `Stok ${effectiveLocation?.name || 'Cabang'}`}
              </h2>
              <p className="text-[11px] text-[#52525B]">
                {isViewingWarehouse
                  ? 'Klik + Masuk untuk tambah stok, atau klik Kirim untuk distribusi ke cabang.'
                  : 'Daftar stok cabang beserta rincian tanggal kedaluwarsa per batch.'}
              </p>
            </div>

            <div className="flex items-center gap-1.5 flex-wrap">
              {[
                { id: 'all', label: `Semua (${scopedStocks.length})` },
                { id: 'low', label: `Menipis (${lowStockCount})` },
                { id: 'expired', label: `Expired (${expiredRowCount})` }
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setStockFilter(f.id)}
                  className={`min-h-[36px] px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition-colors ${
                    stockFilter === f.id
                      ? 'bg-[#141414] text-[#F59E0B]'
                      : 'bg-[#FAFAFA] text-[#52525B] hover:text-[#141414] border border-zinc-200'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {/* Pencarian */}
          <div className="relative">
            <Search
              size={14}
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-400"
              aria-hidden="true"
            />
            <input
              type="text"
              aria-label={`Cari ${itemNoun.toLowerCase()} di lokasi ini`}
              placeholder={`Cari nama ${itemNoun.toLowerCase()}...`}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full min-h-[42px] bg-[#FAFAFA] border border-zinc-200 rounded-xl pl-9 pr-3.5 py-2 text-xs font-semibold text-[#141414]"
            />
          </div>

          {filteredStocks.length === 0 ? (
            <div className="bg-[#FAFAFA] border border-dashed border-zinc-300 rounded-2xl p-8 text-center space-y-3">
              <p className="text-xs font-bold text-[#141414]">
                {scopedStocks.length === 0
                  ? isViewingWarehouse
                    ? `Belum ada ${itemNoun.toLowerCase()} di Gudang Pusat.`
                    : `Belum ada stok ${itemNoun.toLowerCase()} di cabang ini.`
                  : `Tidak ada ${itemNoun.toLowerCase()} yang cocok dengan filter pencarian.`}
              </p>
              {scopedStocks.length === 0 && (
                <button
                  type="button"
                  onClick={() => openStockModal(null, true)}
                  className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#141414] text-[#F59E0B] text-xs font-extrabold inline-flex items-center gap-2 cursor-pointer"
                >
                  <Plus size={14} aria-hidden="true" />
                  <span>
                    {isViewingWarehouse
                      ? `Input ${itemNoun} Pertama ke Gudang Pusat`
                      : `Tambah ${itemNoun} Pertama`}
                  </span>
                </button>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-zinc-200 font-mono text-[10px] font-bold uppercase tracking-wider text-[#52525B]">
                    <th className="py-2.5 px-3">Nama {itemNoun} &amp; Batch FEFO</th>
                    <th className="py-2.5 px-3 text-right">Total Stok</th>
                    <th className="py-2.5 px-3 text-right">Status</th>
                    <th className="py-2.5 px-3 text-right">Aksi Cepat</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {filteredStocks.map((row) => {
                    const isOut = Number(row.stockQty) <= 0;
                    const isLow = !isOut && Number(row.stockQty) <= Number(row.minLimit || 5);
                    const activeBatches = (row.batches || []).filter((b) => Number(b.qty) > 0);
                    const rowExpired = hasExpiredInRow(row);
                    const isBatchExpanded =
                      activeBatches.length > 1
                        ? expandedBatchIds[row.id] !== false
                        : Boolean(expandedBatchIds[row.id]);

                    return (
                      <tr key={row.id} className="hover:bg-[#FAFAFA] align-top">
                        <td colSpan={4} className="p-0">
                          <div className="grid grid-cols-12 items-center gap-2 py-3 px-3">
                            <div className="col-span-5 space-y-1 min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-extrabold text-[#141414] text-xs truncate">
                                  {row.itemName}
                                </span>
                                {activeBatches.length > 0 && (
                                  <button
                                    type="button"
                                    onClick={() => toggleBatchExpand(row.id)}
                                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#FEF3C7] border border-[#FDE68A] text-[#B45309] font-mono text-[10px] font-bold cursor-pointer"
                                  >
                                    <span>{activeBatches.length} Batch FEFO</span>
                                    {isBatchExpanded ? (
                                      <ChevronUp size={11} aria-hidden="true" />
                                    ) : (
                                      <ChevronDown size={11} aria-hidden="true" />
                                    )}
                                  </button>
                                )}
                              </div>
                              <span className="block font-mono text-[10px] text-[#52525B]">
                                Modal: Rp {Number(row.unitCost || 0).toLocaleString('id-ID')}/
                                {row.unit} • Min: {formatQty(row.minLimit)} {row.unit}
                              </span>
                            </div>

                            <div className="col-span-2 text-right font-mono font-extrabold text-[#141414] whitespace-nowrap">
                              {formatQty(row.stockQty)} {row.unit}
                            </div>

                            <div className="col-span-2 text-right whitespace-nowrap">
                              <span
                                className={`font-mono text-[10px] font-bold px-2 py-0.5 rounded-md border ${
                                  rowExpired
                                    ? 'bg-red-50 text-red-700 border-red-200'
                                    : isOut
                                    ? 'bg-zinc-100 text-zinc-700 border-zinc-300'
                                    : isLow
                                    ? 'bg-[#FEF3C7] text-[#B45309] border-[#FDE68A]'
                                    : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                }`}
                              >
                                {rowExpired
                                  ? 'Ada Expired'
                                  : isOut
                                  ? 'Habis'
                                  : isLow
                                  ? 'Menipis'
                                  : 'Aman'}
                              </span>
                            </div>

                            <div className="col-span-3 text-right whitespace-nowrap">
                              <div className="inline-flex items-center justify-end gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => openStockModal(row, false)}
                                  className="min-h-[34px] px-2.5 py-1 rounded-lg bg-[#FAFAFA] hover:bg-zinc-100 border border-zinc-200 text-[#141414] text-[11px] font-bold cursor-pointer"
                                >
                                  + Masuk
                                </button>
                                {isViewingWarehouse && (
                                  <button
                                    type="button"
                                    disabled={isOut}
                                    onClick={() => openSendModal(row)}
                                    className="min-h-[34px] px-2.5 py-1 rounded-lg bg-[#F59E0B] hover:bg-[#D97706] text-[#141414] text-[11px] font-extrabold cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                                  >
                                    Kirim
                                  </button>
                                )}
                                <button
                                  type="button"
                                  aria-label={`Edit ${row.itemName}`}
                                  onClick={() => openEditItemModal(row)}
                                  className="min-h-[34px] px-2 py-1 rounded-lg bg-white hover:bg-zinc-100 border border-zinc-200 text-[#52525B] hover:text-[#141414] cursor-pointer"
                                >
                                  <Edit3 size={13} aria-hidden="true" />
                                </button>
                                <button
                                  type="button"
                                  aria-label={`Hapus ${row.itemName}`}
                                  onClick={() => setConfirmDeleteRow(row)}
                                  className="min-h-[34px] px-2 py-1 rounded-lg bg-white hover:bg-red-50 border border-zinc-200 hover:border-red-200 text-[#52525B] hover:text-red-700 cursor-pointer"
                                >
                                  <Trash2 size={13} aria-hidden="true" />
                                </button>
                              </div>
                            </div>
                          </div>

                          {/* RINCIAN BATCH FEFO (Mirip tampilan Stocko Batch Card) */}
                          {isBatchExpanded && activeBatches.length > 0 && (
                            <div className="mx-3 mb-3 bg-[#FAFAFA] border border-zinc-200 rounded-xl p-3 space-y-2.5">
                              <div className="flex items-center justify-between text-[10px] font-mono font-bold uppercase tracking-wider text-[#52525B]">
                                <span className="inline-flex items-center gap-1.5">
                                  <Layers size={12} className="text-[#D97706]" aria-hidden="true" />
                                  RINCIAN BATCH FEFO — {row.itemName} ({activeBatches.length} BATCH AKTIF • TOTAL: {formatQty(row.stockQty)} {row.unit})
                                </span>
                                <button
                                  type="button"
                                  onClick={() => toggleBatchExpand(row.id)}
                                  className="text-[#52525B] hover:text-[#141414] cursor-pointer"
                                >
                                  Tutup ▴
                                </button>
                              </div>

                              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                                {activeBatches.map((b, bIdx) => {
                                  const bExp = isBatchExpired(b.expiryDate, todayIso);
                                  const bNear =
                                    !bExp && isBatchNearExpiry(b.expiryDate, 30, todayIso);
                                  const isDisposing = busyActionId === `${row.id}:${b.id}`;
                                  const isPrimary = bIdx === 0;
                                  return (
                                    <div
                                      key={b.id || b.batchCode || bIdx}
                                      className={`rounded-xl border p-3 flex items-center justify-between gap-2.5 ${
                                        bExp
                                          ? 'bg-red-50 border-red-300'
                                          : isPrimary
                                          ? 'bg-[#FFFBEB] border-[#FCD34D]'
                                          : 'bg-white border-zinc-200'
                                      }`}
                                    >
                                      <div className="space-y-1 min-w-0">
                                        <div className="flex flex-wrap items-center gap-1.5">
                                          <span className="font-mono text-[11px] font-extrabold text-[#141414]">
                                            {b.batchCode || `B-${bIdx + 1}`}
                                          </span>
                                          <span
                                            className={`font-mono text-[9px] font-bold px-1.5 py-0.5 rounded ${
                                              bExp
                                                ? 'bg-red-700 text-white'
                                                : isPrimary
                                                ? 'bg-[#F59E0B] text-[#141414]'
                                                : 'bg-zinc-100 text-[#52525B] border border-zinc-200'
                                            }`}
                                          >
                                            {bExp
                                              ? 'EXPIRED'
                                              : isPrimary
                                              ? 'PRIORITAS FEFO #1'
                                              : `ANTREAN FEFO #${bIdx + 1}`}
                                          </span>
                                          {b.source && (
                                            <span className="font-mono text-[9px] font-bold px-1.5 py-0.5 rounded bg-zinc-100 text-[#52525B]">
                                              {b.source}
                                            </span>
                                          )}
                                        </div>
                                        <p className="text-[10px] font-mono text-[#52525B]">
                                          Exp:{' '}
                                          <strong className={bExp ? 'text-red-700' : bNear ? 'text-[#B45309]' : 'text-[#141414]'}>
                                            {b.expiryDate ? String(b.expiryDate).slice(0, 10) : 'Tanpa Expired'}
                                          </strong>
                                          {' • '}Beli: Rp {Number(b.unitCost ?? row.unitCost ?? 0).toLocaleString('id-ID')}/{row.unit}
                                        </p>
                                      </div>

                                      <div className="flex items-center gap-2 shrink-0">
                                        <span className="px-2.5 py-1 rounded-lg bg-white border border-zinc-200 font-mono text-xs font-extrabold text-[#141414]">
                                          {formatQty(b.qty)} {row.unit}
                                        </span>
                                        {bExp && (
                                          <button
                                            type="button"
                                            disabled={isDisposing}
                                            onClick={() => handleTriggerWasteDispose(row, b.id)}
                                            className="px-2.5 py-1 rounded-lg bg-red-700 hover:bg-red-800 text-white text-[10px] font-extrabold cursor-pointer disabled:opacity-50"
                                          >
                                            {isDisposing ? '...' : 'Waste'}
                                          </button>
                                        )}
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          )}

                          {activeBatches.length === 0 && rowExpired && (
                            <div className="mx-3 mb-3">
                              <button
                                type="button"
                                onClick={() => handleTriggerWasteDispose(row, null)}
                                className="px-2.5 py-1 rounded-lg bg-red-700 hover:bg-red-800 text-white text-[10px] font-bold cursor-pointer"
                              >
                                Buang Stok Expired ({row.expiryDate})
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* RIWAYAT & STATUS PENGIRIMAN (5 KOLOM) */}
        <div className="xl:col-span-5 bg-white border border-zinc-200 rounded-2xl p-5 shadow-sm space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-zinc-100 pb-3.5">
            <div>
              <h2 className="text-sm font-extrabold text-[#141414]">
                {isViewingWarehouse
                  ? 'Riwayat Pengiriman ke Cabang'
                  : 'Riwayat Penerimaan Cabang Ini'}
              </h2>
              <p className="text-[11px] text-[#52525B]">
                Status surat jalan real-time antara Gudang Pusat dan Cabang.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            {[
              { id: 'all', label: 'Semua' },
              { id: 'in_transit', label: 'Dikirim' },
              { id: 'discrepancy', label: 'Kurang' },
              { id: 'done', label: 'Selesai' }
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setTransferFilter(tab.id)}
                className={`min-h-[34px] px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition-colors ${
                  transferFilter === tab.id
                    ? 'bg-[#141414] text-[#F59E0B]'
                    : 'bg-[#FAFAFA] text-[#52525B] hover:text-[#141414] border border-zinc-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {filteredTransfers.length === 0 ? (
            <div className="bg-[#FAFAFA] border border-zinc-200 rounded-xl p-8 text-center">
              <p className="text-xs font-medium text-[#52525B]">
                Belum ada riwayat pengiriman pada kategori ini.
              </p>
            </div>
          ) : (
            <div className="space-y-3 max-h-[540px] overflow-y-auto pr-1">
              {filteredTransfers.map((trf) => {
                const meta = TRANSFER_STATUS_META[trf.status] || TRANSFER_STATUS_META.in_transit;
                const canOutletReceive =
                  trf.status === 'in_transit' &&
                  !isViewingWarehouse &&
                  trf.toLocationId === effectiveLocation?.id;
                const canWarehouseFollowUp =
                  trf.status === 'discrepancy_pending' && isViewingWarehouse;

                return (
                  <div
                    key={trf.id}
                    className="bg-[#FAFAFA] border border-zinc-200 rounded-xl p-4 space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="font-mono text-xs font-extrabold text-[#141414]">
                          {trf.transferNumber}
                        </span>
                        <p className="text-[11px] font-semibold text-[#52525B] mt-0.5">
                          {isViewingWarehouse
                            ? `Tujuan: ${trf.toLocationName}`
                            : `Dari: ${trf.fromLocationName}`}
                        </p>
                      </div>
                      <span
                        className={`font-mono text-[10px] font-bold px-2 py-0.5 rounded-md border shrink-0 ${meta.badgeClass}`}
                      >
                        {meta.label}
                      </span>
                    </div>

                    <div className="space-y-1 bg-white border border-zinc-200/80 rounded-lg p-2.5">
                      {(trf.items || []).map((it) => (
                        <div key={it.itemId} className="space-y-0.5 text-xs">
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-[#141414]">{it.itemName}</span>
                            <span className="font-mono font-bold text-[#52525B]">
                              {trf.status === 'in_transit'
                                ? `Dikirim: ${formatQty(it.qtySent)} ${it.unit}`
                                : `Diterima: ${formatQty(it.qtyReceived)} / ${formatQty(it.qtySent)} ${it.unit}`}
                            </span>
                          </div>
                          {Number(it.discrepancyQty) > 0 && (
                            <p className="text-[11px] font-semibold text-red-700">
                              Kurang {formatQty(it.discrepancyQty)} {it.unit} ({it.discrepancyReason})
                            </p>
                          )}
                        </div>
                      ))}
                    </div>

                    {trf.notes && <p className="text-[11px] text-[#52525B]">Catatan: {trf.notes}</p>}

                    <div className="flex items-center justify-between gap-2 pt-1">
                      <span className="text-[10px] font-mono text-[#52525B] inline-flex items-center gap-1">
                        <Clock size={11} aria-hidden="true" />
                        {new Date(trf.createdAt).toLocaleString('id-ID', {
                          day: '2-digit',
                          month: 'short',
                          hour: '2-digit',
                          minute: '2-digit'
                        })}
                      </span>

                      {canOutletReceive && (
                        <button
                          type="button"
                          onClick={() => openReceiveModal(trf)}
                          className="min-h-[36px] px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <PackageCheck size={12} aria-hidden="true" /> Konfirmasi Terima
                        </button>
                      )}

                      {canWarehouseFollowUp && (
                        <button
                          type="button"
                          disabled={busyActionId === trf.id}
                          onClick={() => handleTriggerFollowUp(trf)}
                          className="min-h-[36px] px-3 py-1.5 rounded-lg bg-[#141414] hover:bg-zinc-800 text-[#F59E0B] text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                        >
                          <Send size={12} aria-hidden="true" /> Kirim Susulan
                        </button>
                      )}

                      {trf.status === 'received' && (
                        <span className="text-[11px] font-bold text-emerald-700 inline-flex items-center gap-1">
                          <CheckCircle2 size={12} aria-hidden="true" /> Diterima ({trf.receivedBy || 'Cabang'})
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* ========================================================================
          MODAL 1: INPUT BARANG MASUK WAREHOUSE / TAMBAH STOK LOKAL CABANG
         ======================================================================== */}
      <AnimatePresence>
        {stockModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div
              onClick={() => !isSubmittingModal && setStockModalOpen(false)}
              className="fixed inset-0 bg-zinc-950/50 cursor-pointer"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.97 }}
              role="dialog"
              aria-modal="true"
              className="relative w-full max-w-md bg-white rounded-3xl p-6 shadow-2xl border border-zinc-200 z-10 space-y-4 max-h-[92vh] overflow-y-auto"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="font-extrabold text-[#141414] text-base">
                    {isViewingWarehouse
                      ? `Input ${itemNoun} Masuk ke Gudang Pusat`
                      : `Tambah ${itemNoun}`}
                  </h3>
                  <p className="text-[11px] text-[#52525B] mt-0.5">
                    {isViewingWarehouse
                      ? 'Tersimpan di Gudang Pusat dan siap dikirim ke cabang.'
                      : `Tersimpan khusus untuk stok ${effectiveLocation?.name || 'cabang ini'}.`}
                  </p>
                </div>
                <button
                  type="button"
                  aria-label="Tutup dialog"
                  onClick={() => setStockModalOpen(false)}
                  className="p-1.5 rounded-xl hover:bg-zinc-100 cursor-pointer"
                >
                  <X size={18} aria-hidden="true" />
                </button>
              </div>

              {/* Pilihan Mode: Tambah Stok yang Sudah Ada vs Daftar Item Baru */}
              {scopedStocks.length > 0 && (
                <div className="grid grid-cols-2 gap-1.5 bg-zinc-100 p-1 rounded-xl">
                  <button
                    type="button"
                    onClick={() =>
                      setStockForm((prev) => ({
                        ...prev,
                        mode: 'existing',
                        existingItemId: prev.existingItemId || String(scopedStocks[0]?.itemId || '')
                      }))
                    }
                    className={`min-h-[38px] rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                      stockForm.mode === 'existing'
                        ? 'bg-[#141414] text-[#F59E0B]'
                        : 'text-[#52525B] hover:text-[#141414]'
                    }`}
                  >
                    Restock yang Ada
                  </button>
                  <button
                    type="button"
                    onClick={() => setStockForm((prev) => ({ ...prev, mode: 'new' }))}
                    className={`min-h-[38px] rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                      stockForm.mode === 'new'
                        ? 'bg-[#141414] text-[#F59E0B]'
                        : 'text-[#52525B] hover:text-[#141414]'
                    }`}
                  >
                    + {itemNoun} Baru
                  </button>
                </div>
              )}

              {modalError && (
                <p className="text-xs font-bold text-red-700 bg-red-50 border border-red-200 rounded-xl p-2.5">
                  {modalError}
                </p>
              )}

              <form onSubmit={handleSubmitStockIn} className="space-y-3.5">
                {stockForm.mode === 'existing' && scopedStocks.length > 0 ? (
                  <div>
                    <label
                      htmlFor="wh-existing-item"
                      className="block text-[11px] font-bold text-[#52525B] mb-1"
                    >
                      Pilih {itemNoun}
                    </label>
                    <select
                      id="wh-existing-item"
                      value={stockForm.existingItemId}
                      onChange={(e) => {
                        const found = scopedStocks.find(
                          (s) => String(s.itemId) === e.target.value
                        );
                        setStockForm({
                          ...stockForm,
                          existingItemId: e.target.value,
                          unit: found?.unit || stockForm.unit,
                          unitCost: found ? String(found.unitCost || '') : ''
                        });
                      }}
                      className="w-full min-h-[44px] bg-[#FAFAFA] border border-zinc-200 rounded-xl px-3.5 py-2.5 text-xs font-bold"
                    >
                      {scopedStocks.map((s) => (
                        <option key={s.itemId} value={s.itemId}>
                          {s.itemName} (Stok saat ini: {formatQty(s.stockQty)} {s.unit})
                        </option>
                      ))}
                    </select>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="sm:col-span-2">
                      <label
                        htmlFor="wh-new-item-name"
                        className="block text-[11px] font-bold text-[#52525B] mb-1"
                      >
                        Nama {itemNoun} Baru
                      </label>
                      <input
                        id="wh-new-item-name"
                        type="text"
                        required
                        placeholder={
                          isRetail ? 'Contoh: Susu UHT 1 Liter' : 'Contoh: Biji Kopi Arabika'
                        }
                        value={stockForm.newItemName}
                        onChange={(e) =>
                          setStockForm({ ...stockForm, newItemName: e.target.value })
                        }
                        className="w-full min-h-[44px] bg-[#FAFAFA] border border-zinc-200 rounded-xl px-3.5 py-2.5 text-xs font-bold"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="wh-new-item-unit"
                        className="block text-[11px] font-bold text-[#52525B] mb-1"
                      >
                        Satuan
                      </label>
                      <select
                        id="wh-new-item-unit"
                        value={stockForm.unit}
                        onChange={(e) => setStockForm({ ...stockForm, unit: e.target.value })}
                        className="w-full min-h-[44px] bg-[#FAFAFA] border border-zinc-200 rounded-xl px-3 py-2.5 text-xs font-bold"
                      >
                        {unitChoices.map((u) => (
                          <option key={u} value={u}>
                            {u}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="wh-in-qty"
                      className="block text-[11px] font-bold text-[#52525B] mb-1"
                    >
                      Jumlah Masuk ({stockForm.unit})
                    </label>
                    <input
                      id="wh-in-qty"
                      type="number"
                      step="any"
                      min="0.01"
                      required
                      placeholder="Contoh: 25"
                      value={stockForm.qty}
                      onChange={(e) => setStockForm({ ...stockForm, qty: e.target.value })}
                      className="w-full min-h-[44px] bg-[#FAFAFA] border border-zinc-200 rounded-xl px-3.5 py-2.5 text-xs font-mono font-bold"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="wh-in-exp"
                      className="block text-[11px] font-bold text-[#52525B] mb-1"
                    >
                      Tanggal Kedaluwarsa
                    </label>
                    <input
                      id="wh-in-exp"
                      type="date"
                      value={stockForm.expiryDate}
                      onChange={(e) => setStockForm({ ...stockForm, expiryDate: e.target.value })}
                      className="w-full min-h-[44px] bg-[#FAFAFA] border border-zinc-200 rounded-xl px-3.5 py-2.5 text-xs font-bold"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="wh-in-cost"
                      className="block text-[11px] font-bold text-[#52525B] mb-1"
                    >
                      Harga Modal / Satuan (Rp)
                    </label>
                    <input
                      id="wh-in-cost"
                      type="number"
                      min="0"
                      placeholder="0"
                      value={stockForm.unitCost}
                      onChange={(e) => setStockForm({ ...stockForm, unitCost: e.target.value })}
                      className="w-full min-h-[44px] bg-[#FAFAFA] border border-zinc-200 rounded-xl px-3.5 py-2.5 text-xs font-mono font-bold"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="wh-in-min"
                      className="block text-[11px] font-bold text-[#52525B] mb-1"
                    >
                      Batas Minimum Stok
                    </label>
                    <input
                      id="wh-in-min"
                      type="number"
                      min="0"
                      step="any"
                      value={stockForm.minLimit}
                      onChange={(e) => setStockForm({ ...stockForm, minLimit: e.target.value })}
                      className="w-full min-h-[44px] bg-[#FAFAFA] border border-zinc-200 rounded-xl px-3.5 py-2.5 text-xs font-mono font-bold"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={isSubmittingModal}
                  className="min-h-[44px] w-full py-3 rounded-xl bg-[#141414] hover:bg-zinc-800 text-[#F59E0B] text-xs font-extrabold cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isSubmittingModal
                    ? 'Menyimpan ke Database...'
                    : isViewingWarehouse
                    ? 'Simpan Barang Masuk ke Gudang Pusat'
                    : `Simpan ke Stok ${effectiveLocation?.name || 'Cabang'}`}
                </button>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ========================================================================
          MODAL 2: KIRIM STOK DARI GUDANG PUSAT KE CABANG
         ======================================================================== */}
      <AnimatePresence>
        {sendModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div
              onClick={() => !isSubmittingModal && setSendModalOpen(false)}
              className="fixed inset-0 bg-zinc-950/50 cursor-pointer"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.97 }}
              role="dialog"
              aria-modal="true"
              className="relative w-full max-w-md bg-white rounded-3xl p-6 shadow-2xl border border-zinc-200 z-10 space-y-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="font-extrabold text-[#141414] text-base">
                    Kirim Stok Gudang Pusat ke Cabang
                  </h3>
                  <p className="text-[11px] text-[#52525B] mt-0.5">
                    Stok Gudang Pusat otomatis berkurang (urutan FEFO) dan masuk ke antrean konfirmasi Stocker Cabang tujuan.
                  </p>
                </div>
                <button
                  type="button"
                  aria-label="Tutup dialog"
                  onClick={() => setSendModalOpen(false)}
                  className="p-1.5 rounded-xl hover:bg-zinc-100 cursor-pointer"
                >
                  <X size={18} aria-hidden="true" />
                </button>
              </div>

              {modalError && (
                <p className="text-xs font-bold text-red-700 bg-red-50 border border-red-200 rounded-xl p-2.5">
                  {modalError}
                </p>
              )}

              <form onSubmit={handleSubmitSendToOutlet} className="space-y-3.5">
                {outletLocations.length === 0 ? (
                  <div className="bg-amber-50 border border-amber-200 rounded-xl p-3.5 text-xs font-bold text-amber-950">
                    Belum ada cabang outlet yang dibuat oleh Admin. Minta Admin menambahkan cabang terlebih dahulu di menu <strong>Gudang Pusat &amp; Cabang</strong> atau saat mendaftarkan karyawan.
                  </div>
                ) : (
                  <div>
                    <label
                      htmlFor="wh-send-outlet"
                      className="block text-[11px] font-bold text-[#52525B] mb-1"
                    >
                      1. Pilih Cabang Tujuan
                    </label>
                    <select
                      id="wh-send-outlet"
                      value={sendForm.toLocationId}
                      onChange={(e) => setSendForm({ ...sendForm, toLocationId: e.target.value })}
                      className="w-full min-h-[44px] bg-[#FAFAFA] border border-zinc-200 rounded-xl px-3.5 py-2.5 text-xs font-bold"
                    >
                      {outletLocations.map((o) => (
                        <option key={o.id} value={o.id}>
                          {o.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div>
                  <label
                    htmlFor="wh-send-item"
                    className="block text-[11px] font-bold text-[#52525B] mb-1"
                  >
                    2. Pilih {itemNoun} dari Gudang Pusat
                  </label>
                  <select
                    id="wh-send-item"
                    value={sendForm.itemId}
                    onChange={(e) => setSendForm({ ...sendForm, itemId: e.target.value })}
                    className="w-full min-h-[44px] bg-[#FAFAFA] border border-zinc-200 rounded-xl px-3.5 py-2.5 text-xs font-bold"
                  >
                    {warehouseStocks.map((s) => (
                      <option
                        key={s.itemId}
                        value={s.itemId}
                        disabled={Number(s.stockQty) <= 0}
                      >
                        {s.itemName} (Tersedia: {formatQty(s.stockQty)} {s.unit})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label
                      htmlFor="wh-send-qty"
                      className="block text-[11px] font-bold text-[#52525B]"
                    >
                      3. Jumlah Dikirim ({selectedSendItem?.unit || 'unit'})
                    </label>
                    {selectedSendItem && (
                      <span className="font-mono text-[11px] font-bold text-[#B45309]">
                        Maks: {formatQty(selectedSendItem.stockQty)} {selectedSendItem.unit}
                      </span>
                    )}
                  </div>
                  <input
                    id="wh-send-qty"
                    type="number"
                    step="any"
                    min="0.01"
                    max={selectedSendItem ? selectedSendItem.stockQty : undefined}
                    required
                    placeholder="Contoh: 10"
                    value={sendForm.qty}
                    onChange={(e) => setSendForm({ ...sendForm, qty: e.target.value })}
                    className="w-full min-h-[44px] bg-[#FAFAFA] border border-zinc-200 rounded-xl px-3.5 py-2.5 text-xs font-mono font-bold"
                  />
                </div>

                <div>
                  <label
                    htmlFor="wh-send-notes"
                    className="block text-[11px] font-bold text-[#52525B] mb-1"
                  >
                    Catatan Pengiriman (Opsional)
                  </label>
                  <input
                    id="wh-send-notes"
                    type="text"
                    placeholder="Contoh: Pengiriman rutin pagi"
                    value={sendForm.notes}
                    onChange={(e) => setSendForm({ ...sendForm, notes: e.target.value })}
                    className="w-full min-h-[44px] bg-[#FAFAFA] border border-zinc-200 rounded-xl px-3.5 py-2.5 text-xs font-medium"
                  />
                </div>

                <button
                  type="submit"
                  disabled={isSubmittingModal}
                  className="min-h-[44px] w-full py-3 rounded-xl bg-[#F59E0B] hover:bg-[#D97706] text-[#141414] text-xs font-extrabold cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isSubmittingModal ? 'Mengirim...' : 'Potong Stok Pusat & Kirim ke Cabang'}
                </button>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ========================================================================
          MODAL 3: OUTLET KONFIRMASI TERIMA / LAPOR BARANG KURANG
         ======================================================================== */}
      <AnimatePresence>
        {receiveModalTransfer && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div
              onClick={() => !isSubmittingModal && setReceiveModalTransfer(null)}
              className="fixed inset-0 bg-zinc-950/50 cursor-pointer"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.97 }}
              role="dialog"
              aria-modal="true"
              className="relative w-full max-w-lg bg-white rounded-3xl p-6 shadow-2xl border border-zinc-200 z-10 space-y-4 max-h-[92vh] overflow-y-auto"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="font-extrabold text-[#141414] text-base">
                    Konfirmasi Penerimaan ({receiveModalTransfer.transferNumber})
                  </h3>
                  <p className="text-[11px] text-[#52525B] mt-0.5">
                    Cek fisik kiriman dari {receiveModalTransfer.fromLocationName}. Jika jumlah yang diterima kurang (misal dikirim 20 tapi datang 19), ubah angkanya agar tercatat dan dikirim susulan oleh Gudang Pusat.
                  </p>
                </div>
                <button
                  type="button"
                  aria-label="Tutup dialog"
                  onClick={() => setReceiveModalTransfer(null)}
                  className="p-1.5 rounded-xl hover:bg-zinc-100 cursor-pointer"
                >
                  <X size={18} aria-hidden="true" />
                </button>
              </div>

              {modalError && (
                <p className="text-xs font-bold text-red-700 bg-red-50 border border-red-200 rounded-xl p-2.5">
                  {modalError}
                </p>
              )}

              <form onSubmit={handleConfirmReceive} className="space-y-3.5">
                {(receiveModalTransfer.items || []).map((it) => {
                  const recVal = Number(receivedQtyMap[it.itemId] ?? it.qtySent);
                  const isShort = Number.isFinite(recVal) && recVal < Number(it.qtySent);
                  const diff = Math.max(0, Number((Number(it.qtySent) - recVal).toFixed(3)));

                  return (
                    <div
                      key={it.itemId}
                      className="bg-[#FAFAFA] border border-zinc-200 rounded-xl p-3.5 space-y-2.5"
                    >
                      <div className="flex justify-between items-center text-xs font-bold">
                        <span className="text-[#141414]">{it.itemName}</span>
                        <span className="font-mono text-[#52525B]">
                          Dikirim Pusat: {formatQty(it.qtySent)} {it.unit}
                        </span>
                      </div>

                      <div>
                        <label
                          htmlFor={`rcv-qty-${it.itemId}`}
                          className="block text-[11px] font-bold text-[#52525B] mb-1"
                        >
                          Jumlah Fisik Diterima Baik ({it.unit})
                        </label>
                        <input
                          id={`rcv-qty-${it.itemId}`}
                          type="number"
                          step="any"
                          min="0"
                          max={it.qtySent}
                          required
                          value={receivedQtyMap[it.itemId] ?? ''}
                          onChange={(e) =>
                            setReceivedQtyMap({
                              ...receivedQtyMap,
                              [it.itemId]: e.target.value
                            })
                          }
                          className="w-full min-h-[44px] bg-white border border-zinc-200 rounded-xl px-3.5 py-2 text-xs font-mono font-bold"
                        />
                      </div>

                      {isShort && (
                        <div className="bg-red-50 border border-red-200 rounded-xl p-3 space-y-2">
                          <p className="text-[11px] font-bold text-red-800">
                            Kurang {formatQty(diff)} {it.unit}. Pilih alasan untuk laporan kirim susulan ke Gudang Pusat:
                          </p>
                          <label htmlFor={`rcv-reason-${it.itemId}`} className="sr-only">
                            Alasan barang kurang
                          </label>
                          <select
                            id={`rcv-reason-${it.itemId}`}
                            required
                            value={reasonMap[it.itemId] || ''}
                            onChange={(e) =>
                              setReasonMap({ ...reasonMap, [it.itemId]: e.target.value })
                            }
                            className="w-full min-h-[42px] bg-white border border-red-200 rounded-lg px-3 py-2 text-xs font-bold text-[#141414]"
                          >
                            <option value="">-- Pilih Alasan Barang Kurang --</option>
                            {DISCREPANCY_REASONS.map((r) => (
                              <option key={r} value={r}>
                                {r}
                              </option>
                            ))}
                          </select>
                        </div>
                      )}
                    </div>
                  );
                })}

                <button
                  type="submit"
                  disabled={isSubmittingModal}
                  className="min-h-[44px] w-full py-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-extrabold cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isSubmittingModal
                    ? 'Menyimpan Konfirmasi...'
                    : `Konfirmasi & Tambahkan ke Stok ${effectiveLocation?.name || 'Cabang'}`}
                </button>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* MODAL KELOLA CABANG (ADMIN CRUD CABANG) */}
      <EnterpriseBranchModal
        isOpen={newOutletOpen}
        onClose={() => setNewOutletOpen(false)}
        locations={locations}
        onAddOutletLocation={onAddOutletLocation}
        onRenameOutletLocation={onRenameOutletLocation}
        onDeleteOutletLocation={onDeleteOutletLocation}
        onAfterDeleteOutlet={(loc) => {
          if (adminViewLocId === loc.id) {
            setAdminViewLocId(warehouseLocation?.id || '');
            if (warehouseLocation) onSelectLocation?.(warehouseLocation);
          }
        }}
      />

      {/* MODAL EDIT ITEM LOKASI */}
      <AnimatePresence>
        {editItemRow && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div
              onClick={() => !isSubmittingModal && setEditItemRow(null)}
              className="fixed inset-0 bg-zinc-950/50 cursor-pointer"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.97 }}
              role="dialog"
              aria-modal="true"
              className="relative w-full max-w-md bg-white rounded-3xl p-6 shadow-2xl border border-zinc-200 z-10 space-y-4"
            >
              <div className="flex items-center justify-between">
                <h3 className="font-extrabold text-[#141414] text-base">
                  Edit {itemNoun}: {editItemRow.itemName}
                </h3>
                <button
                  type="button"
                  aria-label="Tutup dialog"
                  onClick={() => setEditItemRow(null)}
                  className="p-1.5 rounded-xl hover:bg-zinc-100 cursor-pointer"
                >
                  <X size={18} aria-hidden="true" />
                </button>
              </div>
              {modalError && (
                <p className="text-xs font-bold text-red-700 bg-red-50 border border-red-200 rounded-xl p-2.5">
                  {modalError}
                </p>
              )}
              <form onSubmit={handleSubmitEditItem} className="space-y-3.5">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-2">
                    <label
                      htmlFor="edit-loc-item-name"
                      className="block text-[11px] font-bold text-[#52525B] mb-1"
                    >
                      Nama {itemNoun}
                    </label>
                    <input
                      id="edit-loc-item-name"
                      type="text"
                      required
                      value={editItemForm.itemName}
                      onChange={(e) =>
                        setEditItemForm({ ...editItemForm, itemName: e.target.value })
                      }
                      className="w-full min-h-[44px] bg-[#FAFAFA] border border-zinc-200 rounded-xl px-3.5 py-2 text-xs font-bold"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="edit-loc-item-unit"
                      className="block text-[11px] font-bold text-[#52525B] mb-1"
                    >
                      Satuan
                    </label>
                    <select
                      id="edit-loc-item-unit"
                      value={editItemForm.unit}
                      onChange={(e) => setEditItemForm({ ...editItemForm, unit: e.target.value })}
                      className="w-full min-h-[44px] bg-[#FAFAFA] border border-zinc-200 rounded-xl px-3.5 py-2 text-xs font-bold"
                    >
                      {unitChoices.map((u) => (
                        <option key={u} value={u}>
                          {u}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="edit-loc-item-cost"
                      className="block text-[11px] font-bold text-[#52525B] mb-1"
                    >
                      Harga Modal (Rp)
                    </label>
                    <input
                      id="edit-loc-item-cost"
                      type="number"
                      min="0"
                      value={editItemForm.unitCost}
                      onChange={(e) =>
                        setEditItemForm({ ...editItemForm, unitCost: e.target.value })
                      }
                      className="w-full min-h-[44px] bg-[#FAFAFA] border border-zinc-200 rounded-xl px-3.5 py-2 text-xs font-mono font-bold"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="edit-loc-item-min"
                      className="block text-[11px] font-bold text-[#52525B] mb-1"
                    >
                      Batas Minimum
                    </label>
                    <input
                      id="edit-loc-item-min"
                      type="number"
                      min="0"
                      step="any"
                      value={editItemForm.minLimit}
                      onChange={(e) =>
                        setEditItemForm({ ...editItemForm, minLimit: e.target.value })
                      }
                      className="w-full min-h-[44px] bg-[#FAFAFA] border border-zinc-200 rounded-xl px-3.5 py-2 text-xs font-mono font-bold"
                    />
                  </div>
                </div>
                <div>
                  <label
                    htmlFor="edit-loc-item-exp"
                    className="block text-[11px] font-bold text-[#52525B] mb-1"
                  >
                    Tanggal Kedaluwarsa Terdekat
                  </label>
                  <input
                    id="edit-loc-item-exp"
                    type="date"
                    value={editItemForm.expiryDate}
                    onChange={(e) =>
                      setEditItemForm({ ...editItemForm, expiryDate: e.target.value })
                    }
                    className="w-full min-h-[44px] bg-[#FAFAFA] border border-zinc-200 rounded-xl px-3.5 py-2 text-xs font-bold"
                  />
                </div>
                <button
                  type="submit"
                  disabled={isSubmittingModal}
                  className="min-h-[44px] w-full py-2.5 rounded-xl bg-[#141414] hover:bg-zinc-800 text-[#F59E0B] text-xs font-extrabold cursor-pointer disabled:opacity-50"
                >
                  {isSubmittingModal ? 'Menyimpan...' : 'Simpan Perubahan'}
                </button>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* MODAL KONFIRMASI HAPUS ITEM LOKASI */}
      <AnimatePresence>
        {confirmDeleteRow && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div
              onClick={() => !isSubmittingModal && setConfirmDeleteRow(null)}
              className="fixed inset-0 bg-zinc-950/50 cursor-pointer"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.97 }}
              role="dialog"
              aria-modal="true"
              className="relative w-full max-w-sm bg-white rounded-3xl p-6 shadow-2xl border border-zinc-200 z-10 space-y-4"
            >
              <h3 className="font-extrabold text-[#141414] text-base">
                Hapus {confirmDeleteRow.itemName}?
              </h3>
              <p className="text-xs text-[#52525B]">
                Item ini akan dihapus dari daftar stok {effectiveLocation?.name || 'lokasi ini'} saja.
              </p>
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  disabled={isSubmittingModal}
                  onClick={() => setConfirmDeleteRow(null)}
                  className="min-h-[40px] px-4 py-2 rounded-xl bg-zinc-100 hover:bg-zinc-200 text-xs font-bold text-[#141414] cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={isSubmittingModal}
                  onClick={handleConfirmDeleteItem}
                  className="min-h-[40px] px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
                >
                  {isSubmittingModal ? 'Menghapus...' : 'Ya, Hapus'}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
      {/* MODAL INPUT STOK AI (ENTERPRISE GUDANG PUSAT / CABANG) */}
      <AnimatePresence>
        <AiStockInModal
          isOpen={aiStockModalOpen}
          onClose={() => setAiStockModalOpen(false)}
          onConfirmBatchSave={handleAiWarehouseBatchStockIn}
          existingInventory={scopedStocks}
          businessType={businessType}
          mode="warehouse"
          locationLabel={effectiveLocation?.name || 'Gudang Pusat'}
          isSimulationMode={isSimulationMode}
        />
      </AnimatePresence>
    </div>
  );
}
