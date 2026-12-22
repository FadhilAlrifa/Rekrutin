import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Search,
  LayoutGrid,
  AlertTriangle,
  Clock,
  ShieldCheck,
  ArrowDownToLine,
  Building2,
  ArrowRightLeft,
  History,
  ArrowUpRight,
  ArrowDownLeft,
  Check,
  X,
  TrendingUp,
  TrendingDown,
  Tag,
  Plus,
  ScanText
} from 'lucide-react';
import { supabase } from '../../../services/supabaseClient';
import { cleanIngredientName } from '../../../utils/cogsCalculator';
import {
  saveIngredientInitialPrice,
  syncIngredientBatchesToDb,
  updateIngredientStock,
  registerCompanyIngredientId,
  unregisterCompanyIngredientId
} from '../../../services/stockoService';
import { checkExpiryStatus, evaluateIngredientStatus } from '../../../utils/inventoryStatus';
import {
  addStockInBatch,
  deductBatchesFefo,
  disposeExpiredBatchAsWaste,
  disposeAllExpiredBatchesAsWaste
} from '../../../utils/fefoBatchEngine';
import { useNotify } from '../../common/NotificationContext';

// Impor komponen terpisah
import InventoryTable from './InventoryTable';
import StockInModal from './StockInModal';
import StockOutModal from './StockOutModal';
import EditItemModal from './EditItemModal';
import PriceUpdateModal from './PriceUpdateModal';
import AiStockInModal from './AiStockInModal';

const isVirtualIngredientId = (id) =>
  String(id || '').startsWith('SIM-') || String(id || '').startsWith('LOCITEM-');

export default function InventoryModule({
  products = [],
  ingredients = [],
  setIngredients,
  priceHistory = [],
  onUpdateIngredientPrice,
  onBatchFillMarketPrices,
  subscriptionPlan = 'pro',
  activeOutlet = 'Cabang Utama - Makassar',
  stockLogs = [],
  onAddStockLog,
  onRecordAudit,
  currentOperator,
  isSimulationMode = false,
  onUpgradePlan,
  holidayReminders = [],
  onOpenHolidayReminder,
  onDeleteVirtualIngredient,
  onSyncEnterpriseStockFromInventory,
  onNavigateToWarehouse,
  recentStockPulse = {}
}) {
  const { showAlert, showConfirm, showToast } = useNotify();
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('Semua Kategori');
  const [activeTab, setActiveTab] = useState('Semua');
  const [logTab, setLogTab] = useState('mutations'); // 'mutations' | 'prices'
  const [isCentralKitchenOpen, setIsCentralKitchenOpen] = useState(false);

  const todayDate = new Date().toISOString().split('T')[0];
  const isEnterprise = subscriptionPlan === 'enterprise';

  const [isStockInModalOpen, setIsStockInModalOpen] = useState(false);
  const [isAiStockInOpen, setIsAiStockInOpen] = useState(false);
  const [isQuickRestockTarget, setIsQuickRestockTarget] = useState(false);
  const [stockInData, setStockInData] = useState({
    name: '',
    category: 'Bahan Minuman',
    addedQty: '',
    unit: 'pcs',
    unitPrice: '',
    marketPrice: '',
    minLimit: '5',
    newExpiryDate: '',
    entryDate: todayDate,
    disposeExpiredOnRestock: false
  });

  const [ckTransfer, setCkTransfer] = useState({
    ingredientId: '',
    qty: '',
    targetOutlet: activeOutlet === 'Semua Cabang (Terpusat)' ? 'Cabang Utama - Makassar' : activeOutlet,
    notes: 'Distribusi rutin Central Kitchen'
  });

  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [priceModalItem, setPriceModalItem] = useState(null);
  const [stockOutItem, setStockOutItem] = useState(null);

  const handleOpenNewStockIn = () => {
    setStockInData({
      name: '',
      category: 'Bahan Minuman',
      addedQty: '',
      unit: 'pcs',
      unitPrice: '',
      marketPrice: '',
      minLimit: '5',
      newExpiryDate: '',
      entryDate: todayDate,
      disposeExpiredOnRestock: false
    });
    setIsQuickRestockTarget(false);
    setIsStockInModalOpen(true);
  };

  const handleOpenQuickStockIn = (item) => {
    const nameParts = (item?.name || '').split(' | ');
    const currentMarket = Number(item?.currentMarketPrice ?? item?.unitPrice ?? 0);
    setStockInData({
      name: nameParts[0] || '',
      category: nameParts[1] || 'Bahan Minuman',
      addedQty: '',
      unit: item?.unit || 'pcs',
      unitPrice: currentMarket > 0 ? String(currentMarket) : '',
      marketPrice: currentMarket > 0 ? String(currentMarket) : '',
      minLimit: String(item?.minLimit ?? 5),
      newExpiryDate: '',
      entryDate: todayDate,
      disposeExpiredOnRestock: false
    });
    setIsQuickRestockTarget(true);
    setIsStockInModalOpen(true);
  };

  const handleStockInSubmit = async (e) => {
    e.preventDefault();
    if (!stockInData.name || !stockInData.addedQty) {
      await showAlert({
        title: 'Data Barang Belum Lengkap',
        message: 'Nama barang dan jumlah stok masuk wajib diisi sebelum menyimpan.',
        variant: 'warning'
      });
      return;
    }

    const finalName = `${stockInData.name.trim()} | ${stockInData.category}`;
    const trimmedName = finalName.toLowerCase();
    const qtyToAdd = parseFloat(stockInData.addedQty);
    const incomingEntryDate = stockInData.entryDate || todayDate;
    const incomingBatchPrice =
      stockInData.unitPrice !== '' && stockInData.unitPrice !== undefined
        ? Math.max(0, Number(stockInData.unitPrice))
        : null;
    const incomingMarketPrice =
      stockInData.marketPrice !== '' && stockInData.marketPrice !== undefined
        ? Math.max(0, Number(stockInData.marketPrice))
        : null;

    const typedCleanLower = stockInData.name.trim().toLowerCase();
    const existingIndex = ingredients.findIndex(
      (ing) =>
        ing.name.toLowerCase().trim() === trimmedName ||
        cleanIngredientName(ing.name).toLowerCase().trim() === typedCleanLower
    );

    if (existingIndex >= 0) {
      const targetItem = ingredients[existingIndex];
      const stockerName = currentOperator?.name || 'Petugas Gudang';
      let baseForRestock = targetItem;
      let smartDisposedSummary = null;

      if (stockInData.disposeExpiredOnRestock) {
        const bulkWaste = disposeAllExpiredBatchesAsWaste(targetItem);
        if (bulkWaste.totalDisposedQty > 0) {
          baseForRestock = bulkWaste.updatedIngredient;
          smartDisposedSummary = bulkWaste;
        }
      }

      const batchResult = addStockInBatch(baseForRestock, {
        addedQty: qtyToAdd,
        entryDate: incomingEntryDate,
        expiryDate: stockInData.newExpiryDate || '',
        purchasePrice: incomingBatchPrice,
        stockerName,
        notes: 'Restock barang masuk gudang'
      });
      const updatedFromBatch = batchResult.updatedIngredient;
      const newTotalStock = updatedFromBatch.stock;
      const targetExpiry = updatedFromBatch.expiryDate || null;

      const nextMarketPrice =
        incomingMarketPrice !== null ? incomingMarketPrice : incomingBatchPrice;
      const currentStoredMarket = Number(
        targetItem.currentMarketPrice ?? targetItem.unitPrice ?? 0
      );
      const preservedInitial =
        Number(targetItem.initialPurchasePrice ?? 0) > 0
          ? Number(targetItem.initialPurchasePrice)
          : currentStoredMarket > 0
          ? currentStoredMarket
          : nextMarketPrice || 0;

      if (!isSimulationMode && !isVirtualIngredientId(targetItem.id)) {
        const { error } = await supabase
          .from('ingredients')
          .update({
            stock: newTotalStock,
            expiry_date: targetExpiry,
            entry_date: incomingEntryDate
          })
          .eq('id', targetItem.id);

        if (error) {
          await showAlert({
            title: 'Gagal Memperbarui Stok',
            message: `Gagal memperbarui stok di database: ${error.message}`,
            variant: 'danger'
          });
          return;
        }

        await syncIngredientBatchesToDb(targetItem.id, updatedFromBatch.batches || []);
      }

      const resolvedUpdatedMarket =
        nextMarketPrice !== null ? nextMarketPrice : currentStoredMarket;

      const updatedIngredients = [...ingredients];
      updatedIngredients[existingIndex] = {
        ...updatedFromBatch,
        initialPurchasePrice: preservedInitial,
        currentMarketPrice: resolvedUpdatedMarket,
        unitPrice: resolvedUpdatedMarket
      };
      setIngredients(updatedIngredients);

      if (
        nextMarketPrice !== null &&
        nextMarketPrice !== currentStoredMarket &&
        onUpdateIngredientPrice
      ) {
        await onUpdateIngredientPrice({
          ingredient: { ...updatedFromBatch, initialPurchasePrice: preservedInitial },
          newPrice: nextMarketPrice,
          initialPrice: preservedInitial,
          notes: 'Update harga pasar saat barang masuk'
        });
      }

      if (isEnterprise && onSyncEnterpriseStockFromInventory) {
        await onSyncEnterpriseStockFromInventory({
          item: updatedFromBatch,
          addedQty: qtyToAdd,
          expiryDate: stockInData.newExpiryDate || '',
          unitCost: resolvedUpdatedMarket
        });
      }

      if (smartDisposedSummary && smartDisposedSummary.totalDisposedQty > 0) {
        const disposedCodes = smartDisposedSummary.disposedBatches
          .map((b) => b.batchCode)
          .join(', ');
        onAddStockLog?.({
          id: 'WST-SMART-' + Date.now(),
          ingredientId: targetItem.id,
          timestamp: new Date().toISOString(),
          itemName: cleanIngredientName(targetItem.name),
          type: 'WASTE (Smart Restock - Batch Expired)',
          qty: `-${smartDisposedSummary.totalDisposedQty} ${targetItem.unit}`,
          outlet: activeOutlet === 'Semua Cabang (Terpusat)' ? 'Cabang Utama - Makassar' : activeOutlet,
          note: `Tarik ${smartDisposedSummary.disposedBatches.length} batch expired (${disposedCodes}) saat restock • Kerugian Rp ${smartDisposedSummary.totalWasteCost.toLocaleString('id-ID')}`
        });

        onRecordAudit?.({
          actionType: 'Waste Loss',
          entityType: 'ingredient',
          entityId: targetItem.id,
          entityName: cleanIngredientName(targetItem.name),
          beforeValue: `${targetItem.stock} ${targetItem.unit}`,
          afterValue: `${smartDisposedSummary.updatedIngredient.stock} ${targetItem.unit}`,
          deltaLabel: `-${smartDisposedSummary.totalDisposedQty} ${targetItem.unit}`,
          reason: `Smart Restock: pembuangan ${smartDisposedSummary.disposedBatches.length} batch expired (${disposedCodes})`,
          movementType: 'WASTE_LOSS',
          qtyChange: -smartDisposedSummary.totalDisposedQty,
          beforeStock: targetItem.stock,
          afterStock: smartDisposedSummary.updatedIngredient.stock,
          unit: targetItem.unit,
          costImpact: smartDisposedSummary.totalWasteCost,
          stockerName
        });
      }

      const batchNote = `${batchResult.newBatch.batchCode} (Exp: ${
        batchResult.newBatch.expiryDate || 'Tanpa Exp'
      })`;

      onAddStockLog?.({
        id: 'LOG-' + Date.now(),
        ingredientId: targetItem.id,
        timestamp: new Date().toISOString(),
        itemName: stockInData.name.trim(),
        type: 'MASUK (Restock Supplier)',
        qty: `+${qtyToAdd} ${targetItem.unit}`,
        outlet: activeOutlet === 'Semua Cabang (Terpusat)' ? 'Cabang Utama - Makassar' : activeOutlet,
        note: `Batch baru ${batchNote} • Oleh ${stockerName}`
      });

      onRecordAudit?.({
        actionType: 'Stock In',
        entityType: 'ingredient',
        entityId: targetItem.id,
        entityName: cleanIngredientName(targetItem.name),
        beforeValue: `${baseForRestock.stock} ${targetItem.unit}`,
        afterValue: `${newTotalStock} ${targetItem.unit}`,
        deltaLabel: `+${qtyToAdd} ${targetItem.unit}`,
        reason: `Restock batch ${batchNote}`,
        movementType: 'STOCK_IN',
        qtyChange: qtyToAdd,
        beforeStock: baseForRestock.stock,
        afterStock: newTotalStock,
        unit: targetItem.unit,
        stockerName
      });
    } else {
      const resolvedInitialPrice =
        incomingBatchPrice !== null
          ? incomingBatchPrice
          : incomingMarketPrice !== null
          ? incomingMarketPrice
          : 0;
      const resolvedMarketPrice =
        incomingMarketPrice !== null ? incomingMarketPrice : resolvedInitialPrice;

      const baseRecord = {
        name: finalName,
        stock: qtyToAdd,
        unit: stockInData.unit,
        min_limit: parseFloat(stockInData.minLimit) || 5,
        expiry_date: stockInData.newExpiryDate || null,
        entry_date: incomingEntryDate
      };

      const extendedRecord = {
        ...baseRecord,
        unit_price: resolvedMarketPrice,
        initial_purchase_price: resolvedInitialPrice,
        current_market_price: resolvedMarketPrice
      };

      let data;
      if (isSimulationMode) {
        data = [
          {
            id: `SIM-ING-${Date.now()}`,
            name: baseRecord.name,
            stock: baseRecord.stock,
            unit: baseRecord.unit,
            min_limit: baseRecord.min_limit,
            expiry_date: baseRecord.expiry_date,
            entry_date: baseRecord.entry_date
          }
        ];
      } else {
        let insertRes = await supabase.from('ingredients').insert([extendedRecord]).select();
        if (insertRes.error) {
          insertRes = await supabase.from('ingredients').insert([baseRecord]).select();
        }
        const { data: dbData, error } = insertRes;

        if (error) {
          await showAlert({
            title: 'Gagal Menambahkan Barang',
            message: `Gagal menambahkan barang baru ke database: ${error.message}`,
            variant: 'danger'
          });
          return;
        }
        data = dbData;
      }

      if (data && data.length > 0) {
        if (!isSimulationMode && !String(data[0].id).startsWith('SIM-')) {
          await registerCompanyIngredientId(data[0].id);
        }
        const stockerName = currentOperator?.name || 'Petugas Gudang';
        const baseInserted = {
          id: data[0].id,
          name: data[0].name,
          stock: 0,
          unit: data[0].unit,
          minLimit: data[0].min_stock_threshold ?? data[0].min_limit,
          unitPrice: resolvedMarketPrice,
          currentMarketPrice: resolvedMarketPrice,
          initialPurchasePrice: resolvedInitialPrice,
          expiryDate: data[0].expiry_date || '',
          entryDate: data[0].entry_date || '',
          batches: []
        };
        const { updatedIngredient: insertedItem, newBatch } = addStockInBatch(baseInserted, {
          addedQty: qtyToAdd,
          entryDate: incomingEntryDate,
          expiryDate: stockInData.newExpiryDate || '',
          purchasePrice: resolvedInitialPrice,
          stockerName,
          notes: 'Registrasi bahan baku baru'
        });

        if (!isSimulationMode && !isVirtualIngredientId(insertedItem.id)) {
          await syncIngredientBatchesToDb(insertedItem.id, insertedItem.batches || []);
        }
        setIngredients([insertedItem, ...ingredients]);

        if (resolvedMarketPrice > 0 && onUpdateIngredientPrice) {
          await onUpdateIngredientPrice({
            ingredient: insertedItem,
            newPrice: resolvedMarketPrice,
            initialPrice: resolvedInitialPrice,
            notes: 'Harga beli awal bahan baru'
          });
        } else if (resolvedInitialPrice > 0) {
          await saveIngredientInitialPrice(insertedItem.id, resolvedInitialPrice, resolvedMarketPrice);
        }

        onAddStockLog?.({
          id: 'LOG-' + Date.now(),
          ingredientId: insertedItem.id,
          timestamp: new Date().toISOString(),
          itemName: stockInData.name.trim(),
          type: 'MASUK (Bahan Baru)',
          qty: `+${qtyToAdd} ${stockInData.unit}`,
          outlet: activeOutlet === 'Semua Cabang (Terpusat)' ? 'Cabang Utama - Makassar' : activeOutlet,
          note: `Batch ${newBatch.batchCode} • Registrasi bahan baru`
        });

        onRecordAudit?.({
          actionType: 'Stock In',
          entityType: 'ingredient',
          entityId: insertedItem.id,
          entityName: stockInData.name.trim(),
          beforeValue: `0 ${stockInData.unit}`,
          afterValue: `${qtyToAdd} ${stockInData.unit}`,
          deltaLabel: `+${qtyToAdd} ${stockInData.unit}`,
          reason: `Registrasi bahan baku baru (${newBatch.batchCode})`,
          movementType: 'STOCK_IN',
          qtyChange: qtyToAdd,
          beforeStock: 0,
          afterStock: qtyToAdd,
          unit: stockInData.unit,
          stockerName
        });

        if (isEnterprise && onSyncEnterpriseStockFromInventory) {
          await onSyncEnterpriseStockFromInventory({
            item: insertedItem,
            addedQty: qtyToAdd,
            expiryDate: stockInData.newExpiryDate || '',
            unitCost: resolvedInitialPrice
          });
        }
      }
    }

    showToast({
      title: 'Stok barang masuk tercatat',
      message: `${stockInData.name.trim()} (+${qtyToAdd} ${stockInData.unit}) berhasil disimpan.`,
      variant: 'success'
    });

    setIsStockInModalOpen(false);
    setIsQuickRestockTarget(false);
    setStockInData({
      name: '',
      category: 'Bahan Minuman',
      addedQty: '',
      unit: 'pcs',
      unitPrice: '',
      marketPrice: '',
      minLimit: '5',
      newExpiryDate: '',
      entryDate: todayDate,
      disposeExpiredOnRestock: false
    });
  };

  const handleAiBatchStockIn = async (selectedRows = [], meta = {}) => {
    if (!Array.isArray(selectedRows) || selectedRows.length === 0) {
      return { ok: false, error: 'Tidak ada item yang dipilih.' };
    }

    const stockerName = currentOperator?.name || 'Petugas Gudang';
    const outletLabel =
      activeOutlet === 'Semua Cabang (Terpusat)' ? 'Cabang Utama - Makassar' : activeOutlet;
    const sourceLabel = meta?.supplierNote || 'AI Smart Stock-In';
    let workingIngredients = [...ingredients];
    const updatedById = new Map();
    const insertedItems = [];
    let savedCount = 0;
    let failedCount = 0;

    for (let i = 0; i < selectedRows.length; i += 1) {
      const row = selectedRows[i];
      const cleanName = String(row.name || '').trim();
      const qtyToAdd = parseFloat(row.qty);
      if (!cleanName || !Number.isFinite(qtyToAdd) || qtyToAdd <= 0) continue;

      const category = row.category || 'Bahan Minuman';
      const unit = row.unit || 'pcs';
      const minLimit = parseFloat(row.minLimit) || 5;
      const expiryDate = row.expiryDate || '';
      const incomingPrice =
        row.unitPrice !== '' && row.unitPrice !== undefined && Number(row.unitPrice) > 0
          ? Math.max(0, Number(row.unitPrice))
          : null;

      const finalName = `${cleanName} | ${category}`;
      const typedLower = cleanName.toLowerCase();
      const existingIdx = workingIngredients.findIndex(
        (ing) =>
          (row.matchedItemId && String(ing.id) === String(row.matchedItemId)) ||
          ing.name.toLowerCase().trim() === finalName.toLowerCase() ||
          cleanIngredientName(ing.name).toLowerCase().trim() === typedLower
      );

      if (existingIdx >= 0) {
        const targetItem = workingIngredients[existingIdx];
        let baseForRestock = targetItem;
        let smartDisposedSummary = null;

        if (row.disposeExpiredOnRestock) {
          const bulkWaste = disposeAllExpiredBatchesAsWaste(targetItem);
          if (bulkWaste.totalDisposedQty > 0) {
            baseForRestock = bulkWaste.updatedIngredient;
            smartDisposedSummary = bulkWaste;
          }
        }

        const batchResult = addStockInBatch(baseForRestock, {
          addedQty: qtyToAdd,
          entryDate: todayDate,
          expiryDate,
          purchasePrice: incomingPrice,
          stockerName,
          notes: `AI Smart Stock-In (${sourceLabel})`
        });
        const updatedFromBatch = batchResult.updatedIngredient;
        const newTotalStock = updatedFromBatch.stock;
        const targetExpiry = updatedFromBatch.expiryDate || null;

        const currentStoredMarket = Number(
          targetItem.currentMarketPrice ?? targetItem.unitPrice ?? 0
        );
        const resolvedMarketPrice = incomingPrice !== null ? incomingPrice : currentStoredMarket;
        const preservedInitial =
          Number(targetItem.initialPurchasePrice ?? 0) > 0
            ? Number(targetItem.initialPurchasePrice)
            : currentStoredMarket > 0
            ? currentStoredMarket
            : resolvedMarketPrice || 0;

        if (!isSimulationMode && !isVirtualIngredientId(targetItem.id)) {
          const { error } = await supabase
            .from('ingredients')
            .update({
              stock: newTotalStock,
              expiry_date: targetExpiry,
              entry_date: todayDate
            })
            .eq('id', targetItem.id);

          if (error) {
            failedCount += 1;
            continue;
          }
          await syncIngredientBatchesToDb(targetItem.id, updatedFromBatch.batches || []);
        }

        const mergedUpdated = {
          ...updatedFromBatch,
          initialPurchasePrice: preservedInitial,
          currentMarketPrice: resolvedMarketPrice,
          unitPrice: resolvedMarketPrice
        };
        workingIngredients[existingIdx] = mergedUpdated;
        updatedById.set(String(mergedUpdated.id), mergedUpdated);

        if (
          incomingPrice !== null &&
          incomingPrice !== currentStoredMarket &&
          onUpdateIngredientPrice
        ) {
          await onUpdateIngredientPrice({
            ingredient: { ...updatedFromBatch, initialPurchasePrice: preservedInitial },
            newPrice: incomingPrice,
            initialPrice: preservedInitial,
            notes: `AI Smart Stock-In (${sourceLabel})`
          });
        }

        if (isEnterprise && onSyncEnterpriseStockFromInventory) {
          await onSyncEnterpriseStockFromInventory({
            item: updatedFromBatch,
            addedQty: qtyToAdd,
            expiryDate,
            unitCost: resolvedMarketPrice
          });
        }

        if (smartDisposedSummary && smartDisposedSummary.totalDisposedQty > 0) {
          const disposedCodes = smartDisposedSummary.disposedBatches
            .map((b) => b.batchCode)
            .join(', ');
          onAddStockLog?.({
            id: `WST-AI-${Date.now()}-${i}`,
            ingredientId: targetItem.id,
            timestamp: new Date().toISOString(),
            itemName: cleanIngredientName(targetItem.name),
            type: 'WASTE (AI Smart Restock - Expired)',
            qty: `-${smartDisposedSummary.totalDisposedQty} ${targetItem.unit}`,
            outlet: outletLabel,
            note: `Tarik ${smartDisposedSummary.disposedBatches.length} batch expired (${disposedCodes}) saat AI Stock-In`
          });
          onRecordAudit?.({
            actionType: 'Waste Loss',
            entityType: 'ingredient',
            entityId: targetItem.id,
            entityName: cleanIngredientName(targetItem.name),
            beforeValue: `${targetItem.stock} ${targetItem.unit}`,
            afterValue: `${smartDisposedSummary.updatedIngredient.stock} ${targetItem.unit}`,
            deltaLabel: `-${smartDisposedSummary.totalDisposedQty} ${targetItem.unit}`,
            reason: `AI Smart Stock-In: tarik batch expired (${disposedCodes})`,
            movementType: 'WASTE_LOSS',
            qtyChange: -smartDisposedSummary.totalDisposedQty,
            beforeStock: targetItem.stock,
            afterStock: smartDisposedSummary.updatedIngredient.stock,
            unit: targetItem.unit,
            costImpact: smartDisposedSummary.totalWasteCost,
            stockerName
          });
        }

        const batchNote = `${batchResult.newBatch.batchCode} (Exp: ${
          batchResult.newBatch.expiryDate || 'Tanpa Exp'
        })`;

        onAddStockLog?.({
          id: `LOG-AI-${Date.now()}-${i}`,
          ingredientId: targetItem.id,
          timestamp: new Date().toISOString(),
          itemName: cleanIngredientName(targetItem.name),
          type: 'MASUK (AI Smart Stock-In)',
          qty: `+${qtyToAdd} ${targetItem.unit}`,
          outlet: outletLabel,
          note: `${sourceLabel} • Batch ${batchNote} • Oleh ${stockerName}`
        });

        onRecordAudit?.({
          actionType: 'Stock In',
          entityType: 'ingredient',
          entityId: targetItem.id,
          entityName: cleanIngredientName(targetItem.name),
          beforeValue: `${baseForRestock.stock} ${targetItem.unit}`,
          afterValue: `${newTotalStock} ${targetItem.unit}`,
          deltaLabel: `+${qtyToAdd} ${targetItem.unit}`,
          reason: `AI Smart Stock-In (${sourceLabel}) • ${batchNote}`,
          movementType: 'STOCK_IN',
          qtyChange: qtyToAdd,
          beforeStock: baseForRestock.stock,
          afterStock: newTotalStock,
          unit: targetItem.unit,
          stockerName
        });

        savedCount += 1;
      } else {
        const resolvedPrice = incomingPrice !== null ? incomingPrice : 0;
        const baseRecord = {
          name: finalName,
          stock: qtyToAdd,
          unit,
          min_limit: minLimit,
          expiry_date: expiryDate || null,
          entry_date: todayDate
        };
        const extendedRecord = {
          ...baseRecord,
          unit_price: resolvedPrice,
          initial_purchase_price: resolvedPrice,
          current_market_price: resolvedPrice
        };

        let insertedRows;
        if (isSimulationMode) {
          insertedRows = [
            {
              id: `SIM-ING-AI-${Date.now()}-${i}`,
              ...baseRecord
            }
          ];
        } else {
          let insertRes = await supabase.from('ingredients').insert([extendedRecord]).select();
          if (insertRes.error) {
            insertRes = await supabase.from('ingredients').insert([baseRecord]).select();
          }
          if (insertRes.error || !insertRes.data?.length) {
            failedCount += 1;
            continue;
          }
          insertedRows = insertRes.data;
        }

        const created = insertedRows[0];
        if (!isSimulationMode && !String(created.id).startsWith('SIM-')) {
          await registerCompanyIngredientId(created.id);
        }

        const baseInserted = {
          id: created.id,
          name: created.name,
          stock: 0,
          unit: created.unit,
          minLimit: created.min_stock_threshold ?? created.min_limit ?? minLimit,
          unitPrice: resolvedPrice,
          currentMarketPrice: resolvedPrice,
          initialPurchasePrice: resolvedPrice,
          expiryDate: created.expiry_date || '',
          entryDate: created.entry_date || todayDate,
          batches: []
        };
        const { updatedIngredient: insertedItem, newBatch } = addStockInBatch(baseInserted, {
          addedQty: qtyToAdd,
          entryDate: todayDate,
          expiryDate,
          purchasePrice: resolvedPrice,
          stockerName,
          notes: `AI Smart Stock-In (${sourceLabel})`
        });

        if (!isSimulationMode && !isVirtualIngredientId(insertedItem.id)) {
          await syncIngredientBatchesToDb(insertedItem.id, insertedItem.batches || []);
        }

        workingIngredients = [insertedItem, ...workingIngredients];
        insertedItems.push(insertedItem);

        if (resolvedPrice > 0 && onUpdateIngredientPrice) {
          await onUpdateIngredientPrice({
            ingredient: insertedItem,
            newPrice: resolvedPrice,
            initialPrice: resolvedPrice,
            notes: `Harga awal via AI Smart Stock-In (${sourceLabel})`
          });
        } else if (resolvedPrice > 0) {
          await saveIngredientInitialPrice(insertedItem.id, resolvedPrice, resolvedPrice);
        }

        onAddStockLog?.({
          id: `LOG-AI-NEW-${Date.now()}-${i}`,
          ingredientId: insertedItem.id,
          timestamp: new Date().toISOString(),
          itemName: cleanName,
          type: 'MASUK (AI Bahan Baru)',
          qty: `+${qtyToAdd} ${unit}`,
          outlet: outletLabel,
          note: `${sourceLabel} • Batch ${newBatch.batchCode} • Oleh ${stockerName}`
        });

        onRecordAudit?.({
          actionType: 'Stock In',
          entityType: 'ingredient',
          entityId: insertedItem.id,
          entityName: cleanName,
          beforeValue: `0 ${unit}`,
          afterValue: `${qtyToAdd} ${unit}`,
          deltaLabel: `+${qtyToAdd} ${unit}`,
          reason: `AI Smart Stock-In (${sourceLabel}) • Registrasi bahan baru (${newBatch.batchCode})`,
          movementType: 'STOCK_IN',
          qtyChange: qtyToAdd,
          beforeStock: 0,
          afterStock: qtyToAdd,
          unit,
          stockerName
        });

        if (isEnterprise && onSyncEnterpriseStockFromInventory) {
          await onSyncEnterpriseStockFromInventory({
            item: insertedItem,
            addedQty: qtyToAdd,
            expiryDate,
            unitCost: resolvedPrice
          });
        }

        savedCount += 1;
      }
    }

    if (updatedById.size > 0 || insertedItems.length > 0) {
      setIngredients((prev) => {
        const nextPrev = (prev || []).map((ing) =>
          updatedById.has(String(ing.id)) ? updatedById.get(String(ing.id)) : ing
        );
        const existingIds = new Set(nextPrev.map((ing) => String(ing.id)));
        const freshInserted = insertedItems
          .filter((item) => !existingIds.has(String(item.id)))
          .reverse();
        return [...freshInserted, ...nextPrev];
      });
    }

    if (savedCount === 0 && failedCount > 0) {
      return {
        ok: false,
        error: 'Gagal menyimpan barang ke database Supabase. Periksa koneksi internet Anda.'
      };
    }

    showToast({
      title: 'AI Smart Stock-In Berhasil!',
      message:
        failedCount > 0
          ? `${savedCount} barang masuk gudang (${failedCount} gagal disimpan).`
          : `${savedCount} barang berhasil masuk gudang beserta Batch FEFO & Audit Trail.`,
      variant: failedCount > 0 ? 'warning' : 'success'
    });
    return { ok: true, savedCount, failedCount };
  };

  const handleCentralKitchenSubmit = async (e) => {
    e.preventDefault();
    const targetIng = ingredients.find((i) => String(i.id) === String(ckTransfer.ingredientId));
    if (!targetIng || !ckTransfer.qty) return;

    const addAmount = parseFloat(ckTransfer.qty);
    const stockerName = currentOperator?.name || 'Petugas Gudang';
    const { updatedIngredient: ckUpdated, newBatch } = addStockInBatch(targetIng, {
      addedQty: addAmount,
      entryDate: todayDate,
      expiryDate: targetIng.expiryDate || '',
      stockerName,
      notes: ckTransfer.notes || `Transfer Central Kitchen → ${ckTransfer.targetOutlet}`
    });
    const newTotalStock = ckUpdated.stock;

    if (!isSimulationMode && !isVirtualIngredientId(targetIng.id)) {
      const { error } = await supabase
        .from('ingredients')
        .update({ stock: newTotalStock, expiry_date: ckUpdated.expiryDate || null })
        .eq('id', targetIng.id);

      if (error) {
        await showAlert({
          title: 'Gagal Sinkronisasi Central Kitchen',
          message: error.message,
          variant: 'danger'
        });
        return;
      }

      await syncIngredientBatchesToDb(targetIng.id, ckUpdated.batches || []);
    }
    setIngredients((prev) =>
      prev.map((i) => (i.id === targetIng.id ? ckUpdated : i))
    );

    const cleanName = cleanIngredientName(targetIng.name);
    onAddStockLog?.({
      id: 'CK-' + Date.now(),
      ingredientId: targetIng.id,
      timestamp: new Date().toISOString(),
      itemName: cleanName,
      type: 'TRANSFER CENTRAL KITCHEN',
      qty: `+${addAmount} ${targetIng.unit}`,
      outlet: ckTransfer.targetOutlet,
      note: `${ckTransfer.notes || 'Pasokan Gudang Pusat'} (${newBatch.batchCode})`
    });

    onRecordAudit?.({
      actionType: 'Stock In',
      entityType: 'ingredient',
      entityId: targetIng.id,
      entityName: cleanName,
      beforeValue: `${targetIng.stock} ${targetIng.unit}`,
      afterValue: `${newTotalStock} ${targetIng.unit}`,
      deltaLabel: `+${addAmount} ${targetIng.unit}`,
      reason: ckTransfer.notes || `Distribusi Central Kitchen → ${ckTransfer.targetOutlet}`,
      movementType: 'STOCK_IN',
      qtyChange: addAmount,
      beforeStock: targetIng.stock,
      afterStock: newTotalStock,
      unit: targetIng.unit,
      stockerName: currentOperator?.name || 'Petugas Gudang'
    });

    showToast({
      title: 'Transfer Central Kitchen berhasil',
      message: `${cleanName} (+${addAmount} ${targetIng.unit}) dikirim ke ${ckTransfer.targetOutlet}.`,
      variant: 'success'
    });

    setIsCentralKitchenOpen(false);
    setCkTransfer({
      ingredientId: '',
      qty: '',
      targetOutlet: activeOutlet === 'Semua Cabang (Terpusat)' ? 'Cabang Utama - Makassar' : activeOutlet,
      notes: 'Distribusi rutin Central Kitchen'
    });
  };

  const handleOpenEdit = (item) => {
    const nameParts = (item.name || '').split(' | ');
    const marketPrice = Number(item.currentMarketPrice ?? item.unitPrice ?? 0);
    const initialPrice = Number(item.initialPurchasePrice ?? marketPrice);
    setEditingItem({
      ...item,
      nameOnly: nameParts[0],
      category: nameParts[1] || 'Bahan Minuman',
      originalStock: item.stock,
      initialPurchasePrice: initialPrice,
      currentMarketPrice: marketPrice,
      unitPrice: marketPrice,
      adjustmentReason: ''
    });
    setIsEditModalOpen(true);
  };

  const handleEditSubmit = async (e) => {
    e.preventDefault();
    if (!editingItem) return;

    const finalName = `${editingItem.nameOnly.trim()} | ${editingItem.category}`;
    const prevIng = ingredients.find((i) => String(i.id) === String(editingItem.id));
    const parsedMarketPrice = Math.max(
      0,
      Number(editingItem.currentMarketPrice ?? editingItem.unitPrice ?? 0)
    );
    const parsedInitialPrice = Math.max(
      0,
      Number(editingItem.initialPurchasePrice ?? prevIng?.initialPurchasePrice ?? parsedMarketPrice)
    );

    if (!isSimulationMode && !isVirtualIngredientId(editingItem.id)) {
      const { error } = await supabase
        .from('ingredients')
        .update({
          name: finalName,
          stock: parseFloat(editingItem.stock),
          unit: editingItem.unit,
          min_limit: parseFloat(editingItem.minLimit),
          expiry_date: editingItem.expiryDate || null,
          entry_date: editingItem.entryDate || null
        })
        .eq('id', editingItem.id);

      if (error) {
        await showAlert({
          title: 'Gagal Memperbarui Barang',
          message: `Gagal mengedit barang: ${error.message}`,
          variant: 'danger'
        });
        return;
      }

      await saveIngredientInitialPrice(editingItem.id, parsedInitialPrice, parsedMarketPrice);
    }

    const targetStockVal = Math.max(0, parseFloat(editingItem.stock) || 0);
    const prevStockVal = prevIng ? Number(prevIng.stock) || 0 : targetStockVal;
    const stockDiff = Number((targetStockVal - prevStockVal).toFixed(3));
    const stockerName = currentOperator?.name || 'Petugas Gudang';
    let nextBatches = prevIng?.batches || editingItem.batches || [];
    let resolvedExpiryDate = editingItem.expiryDate || '';

    if (prevIng && stockDiff > 0) {
      const addedRes = addStockInBatch(prevIng, {
        addedQty: stockDiff,
        entryDate: editingItem.entryDate || todayDate,
        expiryDate: editingItem.expiryDate || '',
        stockerName,
        notes: (editingItem.adjustmentReason || '').trim() || 'Penambahan opname manual'
      });
      nextBatches = addedRes.updatedIngredient.batches;
      resolvedExpiryDate = addedRes.updatedIngredient.expiryDate || resolvedExpiryDate;
    } else if (prevIng && stockDiff < 0) {
      const dedRes = deductBatchesFefo(prevIng, Math.abs(stockDiff));
      nextBatches = dedRes.updatedIngredient.batches;
      resolvedExpiryDate = dedRes.updatedIngredient.expiryDate || resolvedExpiryDate;
    } else if (Array.isArray(nextBatches) && nextBatches.length === 1) {
      nextBatches = [
        {
          ...nextBatches[0],
          expiryDate: editingItem.expiryDate || '',
          entryDate: editingItem.entryDate || nextBatches[0].entryDate
        }
      ];
    }

    await syncIngredientBatchesToDb(editingItem.id, nextBatches);

    setIngredients((prev) =>
      prev.map((ing) =>
        ing.id === editingItem.id
          ? {
              ...editingItem,
              name: finalName,
              stock: targetStockVal,
              minLimit: parseFloat(editingItem.minLimit),
              expiryDate: resolvedExpiryDate,
              initialPurchasePrice: parsedInitialPrice,
              currentMarketPrice: parsedMarketPrice,
              unitPrice: parsedMarketPrice,
              batches: nextBatches
            }
          : ing
      )
    );

    if (prevIng && Number(editingItem.stock) !== Number(prevIng.stock)) {
      const diff = Number((Number(editingItem.stock) - Number(prevIng.stock)).toFixed(3));
      const adjReason = (editingItem.adjustmentReason || '').trim() || 'Penyesuaian stock opname manual';
      onAddStockLog?.({
        id: 'ADJ-' + Date.now(),
        ingredientId: editingItem.id,
        timestamp: new Date().toISOString(),
        itemName: editingItem.nameOnly.trim(),
        type: 'PENYESUAIAN MANUAL (Opname)',
        qty: `${diff >= 0 ? `+${diff}` : diff} ${editingItem.unit}`,
        outlet: activeOutlet === 'Semua Cabang (Terpusat)' ? 'Cabang Utama - Makassar' : activeOutlet,
        note: adjReason
      });

      onRecordAudit?.({
        actionType: 'Manual Adjustment',
        entityType: 'ingredient',
        entityId: editingItem.id,
        entityName: editingItem.nameOnly.trim(),
        beforeValue: `${prevIng.stock} ${prevIng.unit}`,
        afterValue: `${editingItem.stock} ${editingItem.unit}`,
        deltaLabel: `${diff >= 0 ? `+${diff}` : diff} ${editingItem.unit}`,
        reason: adjReason,
        movementType: 'MANUAL_ADJUSTMENT',
        qtyChange: diff,
        beforeStock: prevIng.stock,
        afterStock: Number(editingItem.stock),
        unit: editingItem.unit
      });
    }

    const prevMarketPrice = Number(prevIng?.currentMarketPrice ?? prevIng?.unitPrice ?? 0);
    if (prevIng && parsedMarketPrice !== prevMarketPrice && onUpdateIngredientPrice) {
      await onUpdateIngredientPrice({
        ingredient: { ...prevIng, initialPurchasePrice: parsedInitialPrice },
        newPrice: parsedMarketPrice,
        initialPrice: parsedInitialPrice,
        notes: 'Diperbarui dari form edit bahan'
      });
    }

    showToast({
      title: 'Data bahan baku diperbarui',
      message: `${editingItem.nameOnly.trim()} berhasil disimpan.`,
      variant: 'success'
    });

    setIsEditModalOpen(false);
    setEditingItem(null);
  };

  const handleDisposeExpiredBatch = async (item, batch) => {
    const cleanName = cleanIngredientName(item?.name);
    const confirmed = await showConfirm({
      title: `Buang Batch Expired (${batch.batchCode})?`,
      message: `Batch ${batch.batchCode} (${cleanName}, ${batch.qty} ${item.unit}, Exp: ${batch.expiryDate}) sudah kedaluwarsa dan tidak boleh dipakai POS. Tarik dari stok gudang dan catat sebagai Waste?`,
      variant: 'danger',
      confirmText: 'Ya, Catat sebagai Waste',
      cancelText: 'Batal'
    });
    if (!confirmed) return;

    const currentItem = ingredients.find((i) => String(i.id) === String(item.id)) || item;
    const { updatedIngredient, disposedQty, wasteCost, batchUnitPrice } =
      disposeExpiredBatchAsWaste(currentItem, batch.id);

    if (!isSimulationMode && !String(currentItem.id).startsWith('SIM-')) {
      await updateIngredientStock(
        currentItem.id,
        updatedIngredient.stock,
        updatedIngredient.expiryDate || null
      );
      await syncIngredientBatchesToDb(currentItem.id, updatedIngredient.batches || []);
    }

    setIngredients((prev) =>
      prev.map((ing) => (String(ing.id) === String(currentItem.id) ? updatedIngredient : ing))
    );
    setEditingItem((prev) =>
      prev && String(prev.id) === String(currentItem.id)
        ? {
            ...prev,
            stock: updatedIngredient.stock,
            originalStock: updatedIngredient.stock,
            expiryDate: updatedIngredient.expiryDate,
            batches: updatedIngredient.batches
          }
        : prev
    );

    const stockerName = currentOperator?.name || 'Petugas Gudang';
    const fallbackMarket = Number(currentItem.currentMarketPrice ?? currentItem.unitPrice ?? 0);
    const wasteCostImpact =
      Number(wasteCost) > 0 ? Number(wasteCost) : Math.round(disposedQty * fallbackMarket);

    onAddStockLog?.({
      id: 'WST-BATCH-' + Date.now(),
      ingredientId: currentItem.id,
      timestamp: new Date().toISOString(),
      itemName: cleanName,
      type: 'WASTE (Batch Kedaluwarsa)',
      qty: `-${disposedQty} ${currentItem.unit}`,
      outlet: activeOutlet === 'Semua Cabang (Terpusat)' ? 'Cabang Utama - Makassar' : activeOutlet,
      note: `Penarikan batch expired ${batch.batchCode} (Exp ${batch.expiryDate}${
        batchUnitPrice > 0 ? ` • Beli Rp ${Number(batchUnitPrice).toLocaleString('id-ID')}/${currentItem.unit}` : ''
      }) oleh ${stockerName}`
    });

    onRecordAudit?.({
      actionType: 'Waste Loss',
      entityType: 'ingredient',
      entityId: currentItem.id,
      entityName: cleanName,
      beforeValue: `${currentItem.stock} ${currentItem.unit}`,
      afterValue: `${updatedIngredient.stock} ${currentItem.unit}`,
      deltaLabel: `-${disposedQty} ${currentItem.unit}`,
      reason: `Pembuangan batch kedaluwarsa ${batch.batchCode} (Exp: ${batch.expiryDate})`,
      movementType: 'WASTE_LOSS',
      qtyChange: -disposedQty,
      beforeStock: currentItem.stock,
      afterStock: updatedIngredient.stock,
      unit: currentItem.unit,
      costImpact: wasteCostImpact,
      stockerName
    });

    showToast({
      title: `Batch ${batch.batchCode} ditarik ke Waste`,
      message: `${disposedQty} ${currentItem.unit} ${cleanName} dicatat sebagai kerugian kedaluwarsa.`,
      variant: 'warning'
    });
  };

  const handleStockOutSubmit = async ({ ingredient, qty, outType, isWaste, notes }) => {
    if (!ingredient || !(qty > 0)) return;
    const currentItem = ingredients.find((i) => String(i.id) === String(ingredient.id)) || ingredient;
    const cleanName = cleanIngredientName(currentItem.name);
    const { updatedIngredient } = deductBatchesFefo(currentItem, qty);

    if (!isSimulationMode && !String(currentItem.id).startsWith('SIM-')) {
      const ok = await updateIngredientStock(
        currentItem.id,
        updatedIngredient.stock,
        updatedIngredient.expiryDate || null
      );
      if (!ok) {
        await showAlert({
          title: 'Gagal Mencatat Stok Keluar',
          message: 'Terjadi kendala saat memperbarui stok di database.',
          variant: 'danger'
        });
        return;
      }
      await syncIngredientBatchesToDb(currentItem.id, updatedIngredient.batches || []);
    }

    setIngredients((prev) =>
      prev.map((ing) => (String(ing.id) === String(currentItem.id) ? updatedIngredient : ing))
    );

    const stockerName = currentOperator?.name || 'Petugas Gudang';
    const unitMarket = Number(currentItem.currentMarketPrice ?? currentItem.unitPrice ?? 0);
    const costImpact = isWaste ? Math.round(qty * unitMarket) : 0;
    const logTypeLabel =
      outType === 'expired'
        ? 'WASTE (Kedaluwarsa)'
        : isWaste
        ? 'WASTE (Rusak / Tumpah)'
        : 'KELUAR (Pemakaian Dapur)';

    onAddStockLog?.({
      id: 'OUT-' + Date.now(),
      ingredientId: currentItem.id,
      timestamp: new Date().toISOString(),
      itemName: cleanName,
      type: logTypeLabel,
      qty: `-${qty} ${currentItem.unit}`,
      outlet: activeOutlet === 'Semua Cabang (Terpusat)' ? 'Cabang Utama - Makassar' : activeOutlet,
      note: `${notes} • Oleh ${stockerName}`
    });

    onRecordAudit?.({
      actionType: isWaste ? 'Waste Loss' : 'Manual Adjustment',
      entityType: 'ingredient',
      entityId: currentItem.id,
      entityName: cleanName,
      beforeValue: `${currentItem.stock} ${currentItem.unit}`,
      afterValue: `${updatedIngredient.stock} ${currentItem.unit}`,
      deltaLabel: `-${qty} ${currentItem.unit}`,
      reason: notes,
      movementType: isWaste ? 'WASTE_LOSS' : 'MANUAL_ADJUSTMENT',
      qtyChange: -qty,
      beforeStock: currentItem.stock,
      afterStock: updatedIngredient.stock,
      unit: currentItem.unit,
      costImpact,
      stockerName
    });

    showToast({
      title: isWaste ? 'Waste bahan tercatat' : 'Stok keluar tercatat',
      message: `${cleanName} (-${qty} ${currentItem.unit}) dipotong sesuai urutan FEFO.`,
      variant: isWaste ? 'warning' : 'success'
    });
  };

  const handleDeleteIngredient = async (id, name) => {
    const cleanName = cleanIngredientName(name);
    const confirmed = await showConfirm({
      title: 'Hapus Bahan Baku?',
      message: `Apakah Anda yakin ingin menghapus "${cleanName}" dari gudang? Rekam jejak audit sebelumnya akan tetap tersimpan.`,
      variant: 'danger',
      confirmText: 'Ya, Hapus Bahan',
      cancelText: 'Batal'
    });
    if (!confirmed) return;

    const target = ingredients.find((ing) => ing.id === id);
    if (!isSimulationMode && !isVirtualIngredientId(id)) {
      const { error } = await supabase.from('ingredients').delete().eq('id', id);

      if (error) {
        await showAlert({
          title: 'Gagal Menghapus Data',
          message: error.message,
          variant: 'danger'
        });
        return;
      }
      await unregisterCompanyIngredientId(id);
    } else if (!isSimulationMode && String(id).startsWith('LOCITEM-')) {
      await onDeleteVirtualIngredient?.(id);
    }

    if (target) {
      onRecordAudit?.({
        actionType: 'Manual Adjustment',
        entityType: 'ingredient',
        entityId: target.id,
        entityName: cleanName,
        beforeValue: `${target.stock} ${target.unit}`,
        afterValue: '0 (Dihapus)',
        deltaLabel: `-${target.stock} ${target.unit}`,
        reason: 'Penghapusan item bahan baku dari gudang',
        movementType: 'MANUAL_ADJUSTMENT',
        qtyChange: -Number(target.stock || 0),
        beforeStock: target.stock,
        afterStock: 0,
        unit: target.unit
      });
    }

    setIngredients((prev) => prev.filter((ing) => ing.id !== id));
    showToast({
      title: 'Bahan baku dihapus',
      message: `"${cleanName}" telah dihapus dari daftar gudang.`,
      variant: 'info'
    });
  };

  const lowStockCount = ingredients.filter((i) => evaluateIngredientStatus(i).isBelowMin).length;
  const nearExpiryCount = ingredients.filter((i) => {
    const status = evaluateIngredientStatus(i);
    return status.isExpired || status.isNearExpiry;
  }).length;
  const missingPriceCount = ingredients.filter(
    (i) => !(Number(i.currentMarketPrice ?? i.unitPrice) > 0)
  ).length;

  const categoryOptions = [
    'Semua Kategori',
    ...new Set(
      ingredients
        .map((i) => (i.name || '').split(' | ')[1] || 'Bahan Umum')
        .filter(Boolean)
    )
  ];

  const filteredIngredients = ingredients.filter((i) => {
    const parts = (i.name || '').split(' | ');
    const itemCat = parts[1] || 'Bahan Umum';
    const matchSearch = i.name.toLowerCase().includes(searchTerm.toLowerCase());
    const matchCategory =
      selectedCategory === 'Semua Kategori' || itemCat === selectedCategory;
    const status = evaluateIngredientStatus(i);

    if (!matchSearch || !matchCategory) return false;
    if (activeTab === 'Perlu Restock' || activeTab === 'Kritis') return status.isBelowMin;
    if (activeTab === 'Hampir Exp') return status.isExpired || status.isNearExpiry;
    if (activeTab === 'Aman') return status.isHealthy;
    return true;
  });

  const healthyCount = ingredients.filter((i) => evaluateIngredientStatus(i).isHealthy).length;

  const tabs = [
    { name: 'Semua', icon: LayoutGrid },
    { name: 'Perlu Restock', icon: AlertTriangle },
    { name: 'Hampir Exp', icon: Clock },
    { name: 'Aman', icon: ShieldCheck }
  ];

  const anyModalOpen =
    isStockInModalOpen ||
    isAiStockInOpen ||
    isEditModalOpen ||
    Boolean(priceModalItem) ||
    Boolean(stockOutItem) ||
    isCentralKitchenOpen;

  return (
    <div className="space-y-5 sm:space-y-6 pb-28 md:pb-16 overflow-x-hidden">
      {/* Banner Header Modern (Responsif anti-bertumpuk di semua ukuran layar) */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 pb-5 border-b border-[#E5E5E5]">
        <div className="min-w-0 flex-1">
          {isEnterprise && (
            <div className="mb-2">
              <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-[#FEF3C7] text-[#B45309] border border-[#FDE68A]">
                {activeOutlet}
              </span>
            </div>
          )}
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#141414]">
            Stok Gudang &amp; Harga Bahan
          </h1>
          <p className="text-[#52525B] text-xs sm:text-[13px] font-medium mt-1 leading-relaxed max-w-2xl">
            Pantau sisa stok, tanggal kedaluwarsa, serta catat barang masuk &amp; keluar langsung dari gudang.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:gap-2.5 shrink-0">
          {holidayReminders.length > 0 && onOpenHolidayReminder && (
            <button
              type="button"
              onClick={() => onOpenHolidayReminder(holidayReminders[0])}
              className="min-h-[40px] bg-[#FEF3C7] hover:bg-[#FDE68A] border border-[#F59E0B] text-[#141414] font-extrabold text-xs px-3.5 py-2 rounded-xl shadow-sm cursor-pointer inline-flex items-center gap-1.5 transition-colors max-w-full sm:max-w-[260px]"
              title={`Referensi ${holidayReminders[0].countdownBadge}: ${holidayReminders[0].name}`}
            >
              <History size={14} className="text-[#B45309] shrink-0" />
              <span className="truncate">
                Referensi {holidayReminders[0].countdownBadge}: {holidayReminders[0].name}
              </span>
            </button>
          )}
          {missingPriceCount > 0 && onBatchFillMarketPrices && (
            <button
              type="button"
              onClick={onBatchFillMarketPrices}
              className="min-h-[40px] bg-white hover:bg-[#FEF3C7] border border-[#E5E5E5] hover:border-[#F59E0B] text-[#141414] font-bold text-xs px-3.5 py-2 rounded-xl shadow-sm cursor-pointer inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
            >
              <Tag size={14} className="text-[#D97706] shrink-0" />
              <span className="tabular-nums">Isi Estimasi Harga ({missingPriceCount})</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setIsAiStockInOpen(true)}
            className="min-h-[40px] bg-[#141414] hover:bg-zinc-800 text-[#F59E0B] font-extrabold text-xs px-4 py-2 rounded-xl shadow-sm cursor-pointer inline-flex items-center gap-2 shrink-0 whitespace-nowrap active:scale-[0.98] transition-all"
          >
            <ScanText size={15} /> Input Stok AI
          </button>
          <button
            type="button"
            onClick={handleOpenNewStockIn}
            className="hidden md:inline-flex min-h-[40px] bg-[#F59E0B] hover:bg-[#D97706] text-[#141414] font-extrabold text-xs px-4 py-2 rounded-xl shadow-sm cursor-pointer items-center gap-2 shrink-0 whitespace-nowrap active:scale-[0.98] transition-all"
          >
            <ArrowDownToLine size={15} /> Catat Barang Masuk
          </button>
        </div>
      </div>

      {/* Info Khusus Enterprise: Arahkan Transfer Stok ke Gudang Pusat & Cabang */}
      {isEnterprise && onNavigateToWarehouse && (
        <div className="bg-amber-50/80 border border-amber-200 rounded-2xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-xs text-amber-950 font-medium">
            <ArrowRightLeft size={15} className="text-[#D97706] shrink-0" />
            <span>
              Untuk kirim stok ke cabang dengan surat jalan &amp; konfirmasi Stocker, gunakan menu{' '}
              <strong className="font-extrabold">Gudang Pusat &amp; Cabang</strong>.
            </span>
          </div>
          <button
            type="button"
            onClick={onNavigateToWarehouse}
            className="min-h-[36px] px-3.5 py-1.5 rounded-xl bg-[#141414] hover:bg-zinc-800 text-[#F59E0B] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0 transition-colors"
          >
            Buka Gudang Pusat &amp; Cabang
          </button>
        </div>
      )}

      {/* Ringkasan KPI Gudang (Clickable Quick Filters) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
        <button
          type="button"
          onClick={() => setActiveTab('Semua')}
          className={`text-left bg-white border rounded-2xl p-3.5 sm:p-4 transition-all cursor-pointer ${
            activeTab === 'Semua' ? 'border-[#141414] shadow-sm' : 'border-[#E5E5E5] hover:border-zinc-300'
          }`}
        >
          <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#52525B] block truncate">
            Total Bahan Baku
          </span>
          <p className="text-2xl font-extrabold font-mono text-[#141414] mt-1 tabular-nums">
            {ingredients.length}
          </p>
          <span className="text-[11px] font-medium text-[#52525B] block mt-0.5 truncate tabular-nums">
            {missingPriceCount > 0 ? `${missingPriceCount} belum ada harga` : 'Semua harga terisi'}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('Perlu Restock')}
          className={`text-left bg-white border rounded-2xl p-3.5 sm:p-4 transition-all cursor-pointer ${
            activeTab === 'Perlu Restock' ? 'border-red-500 shadow-sm' : 'border-[#E5E5E5] hover:border-zinc-300'
          }`}
        >
          <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-red-600 block truncate">
            Perlu Restock
          </span>
          <p className="text-2xl font-extrabold font-mono text-red-600 mt-1 tabular-nums">
            {lowStockCount}
          </p>
          <span className="text-[11px] font-medium text-[#52525B] block mt-0.5 truncate">
            Di bawah batas minimum
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('Hampir Exp')}
          className={`text-left bg-white border rounded-2xl p-3.5 sm:p-4 transition-all cursor-pointer ${
            activeTab === 'Hampir Exp' ? 'border-[#F59E0B] shadow-sm' : 'border-[#E5E5E5] hover:border-zinc-300'
          }`}
        >
          <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#D97706] block truncate">
            Hampir Kedaluwarsa
          </span>
          <p className="text-2xl font-extrabold font-mono text-[#D97706] mt-1 tabular-nums">
            {nearExpiryCount}
          </p>
          <span className="text-[11px] font-medium text-[#52525B] block mt-0.5 truncate tabular-nums">
            ≤ 30 hari / kedaluwarsa
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('Aman')}
          className={`text-left bg-white border rounded-2xl p-3.5 sm:p-4 transition-all cursor-pointer ${
            activeTab === 'Aman' ? 'border-emerald-500 shadow-sm' : 'border-[#E5E5E5] hover:border-zinc-300'
          }`}
        >
          <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-emerald-700 block truncate">
            Kondisi Aman
          </span>
          <p className="text-2xl font-extrabold font-mono text-emerald-700 mt-1 tabular-nums">
            {healthyCount}
          </p>
          <span className="text-[11px] font-medium text-[#52525B] block mt-0.5 truncate">
            Stok &amp; tanggal aman
          </span>
        </button>
      </div>

      {/* Filter Status, Kategori & Search (Bebas horizontal overflow di semua ukuran) */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div className="flex items-center p-1 bg-zinc-200/70 rounded-xl overflow-x-auto hide-scrollbar w-full xl:w-fit max-w-full">
          {tabs.map((tab) => {
            const isActive = activeTab === tab.name;
            return (
              <button
                key={tab.name}
                type="button"
                onClick={() => setActiveTab(tab.name)}
                className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
                  isActive ? 'bg-[#141414] text-white shadow-sm' : 'text-[#52525B] hover:text-[#141414]'
                }`}
              >
                <span>{tab.name}</span>
                {tab.name === 'Perlu Restock' && (
                  <span className={`font-mono text-[10px] tabular-nums ${isActive ? 'text-red-400' : 'text-zinc-500'}`}>
                    ({lowStockCount})
                  </span>
                )}
                {tab.name === 'Hampir Exp' && (
                  <span className={`font-mono text-[10px] tabular-nums ${isActive ? 'text-[#F59E0B]' : 'text-zinc-500'}`}>
                    ({nearExpiryCount})
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 w-full xl:w-auto shrink-0">
          <select
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            aria-label="Filter Kategori Bahan"
            className="min-h-[42px] w-full sm:w-44 bg-white border border-[#E5E5E5] text-[#141414] text-xs font-bold rounded-xl px-3.5 py-2 focus:outline-none focus:border-[#F59E0B] focus:ring-2 focus:ring-[#F59E0B]/20 cursor-pointer shadow-sm"
          >
            {categoryOptions.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>

          <div className="relative w-full sm:w-60">
            <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-400" />
            <input
              type="text"
              placeholder="Cari bahan baku..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full min-h-[42px] bg-white border border-[#E5E5E5] text-[#141414] text-[13px] rounded-xl pl-10 pr-4 py-2 focus:outline-none focus:border-[#F59E0B] focus:ring-2 focus:ring-[#F59E0B]/20 transition-all font-medium shadow-sm"
            />
          </div>
        </div>
      </div>

      {/* Area Daftar Kartu Mobile & Tabel Desktop */}
      <div className="bg-white border border-[#E5E5E5] rounded-2xl p-3.5 sm:p-5 shadow-sm overflow-hidden">
        <InventoryTable
          activeSub="ingredients"
          filteredProducts={[]}
          filteredIngredients={filteredIngredients}
          checkExpiryStatus={checkExpiryStatus}
          handleOpenEdit={handleOpenEdit}
          handleDeleteIngredient={handleDeleteIngredient}
          handleOpenPriceModal={(ing) => setPriceModalItem(ing)}
          handleQuickStockIn={handleOpenQuickStockIn}
          handleOpenStockOut={(ing) => setStockOutItem(ing)}
          onDisposeExpiredBatch={handleDisposeExpiredBatch}
          recentStockPulse={recentStockPulse}
        />
      </div>

      {/* TABEL LOG MUTASI STOK & RIWAYAT HARGA PASAR */}
      <div className="bg-white border border-[#E5E5E5] rounded-2xl p-4 sm:p-6 shadow-sm space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-zinc-100 pb-4">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <div className="w-10 h-10 rounded-xl bg-[#FEF3C7] border border-[#FDE68A] text-[#B45309] flex items-center justify-center shrink-0">
              <History size={18} />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h3 className="font-bold text-[#141414] text-sm sm:text-base truncate">
                  {logTab === 'prices'
                    ? 'Riwayat Perubahan Harga Bahan'
                    : isEnterprise
                    ? 'Riwayat Mutasi Stok Antar-Cabang'
                    : 'Riwayat Keluar-Masuk Barang Gudang'}
                </h3>
              </div>
              <p className="text-xs text-[#52525B] font-medium">
                {logTab === 'prices'
                  ? 'Pantau kenaikan atau penurunan harga beli bahan baku dari waktu ke waktu.'
                  : 'Catatan otomatis barang masuk, barang keluar, dan pemakaian bahan dari kasir.'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap shrink-0">
            <div className="flex items-center bg-zinc-200/70 p-1 rounded-xl">
              <button
                type="button"
                onClick={() => setLogTab('mutations')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-all ${
                  logTab === 'mutations' ? 'bg-[#141414] text-white shadow-sm' : 'text-[#52525B]'
                }`}
              >
                Mutasi Stok ({stockLogs.length})
              </button>
              <button
                type="button"
                onClick={() => setLogTab('prices')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-all ${
                  logTab === 'prices' ? 'bg-[#141414] text-white shadow-sm' : 'text-[#52525B]'
                }`}
              >
                Riwayat Harga ({priceHistory.length})
              </button>
            </div>

            {!isEnterprise && onUpgradePlan && (
              <button
                onClick={() => onUpgradePlan('enterprise')}
                className="text-xs font-bold text-[#B45309] bg-[#FEF3C7] hover:bg-[#FDE68A] border border-[#FDE68A] px-3.5 py-2 rounded-xl transition-colors cursor-pointer shrink-0"
              >
                Enterprise Multi-Outlet
              </button>
            )}
          </div>
        </div>

        {logTab === 'mutations' ? (
          <>
            {/* Mobile Log Cards (< 768px) */}
            <div className="md:hidden space-y-2.5">
              {stockLogs.length === 0 ? (
                <p className="text-xs text-[#52525B] text-center py-6">
                  Belum ada riwayat mutasi stok gudang.
                </p>
              ) : (
                stockLogs.slice(0, 20).map((log, i) => {
                  const isOut = String(log.qty || '').startsWith('-');
                  const isCK = String(log.type || '').includes('CENTRAL KITCHEN');
                  return (
                    <div
                      key={log.id || i}
                      className="bg-[#FAFAFA] border border-[#E5E5E5] rounded-xl p-3 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-extrabold text-[#141414] truncate">
                          {log.itemName}
                        </span>
                        <span
                          className={`font-mono text-xs font-extrabold tabular-nums shrink-0 ${
                            isOut ? 'text-red-600' : 'text-emerald-700'
                          }`}
                        >
                          {log.qty}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-mono text-[10px] font-bold ${
                            isOut
                              ? 'bg-red-50 text-red-700 border border-red-200'
                              : isCK
                              ? 'bg-[#FEF3C7] text-[#B45309] border border-[#FDE68A]'
                              : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          }`}
                        >
                          {isOut ? <ArrowUpRight size={10} /> : <ArrowDownLeft size={10} />}
                          {log.type}
                        </span>
                        <span className="font-mono text-[10px] text-[#52525B] tabular-nums">
                          {new Date(log.timestamp).toLocaleString('id-ID', {
                            day: '2-digit',
                            month: 'short',
                            hour: '2-digit',
                            minute: '2-digit'
                          })}
                        </span>
                      </div>
                      {log.note && (
                        <p className="text-[11px] text-[#52525B] leading-snug">{log.note}</p>
                      )}
                    </div>
                  );
                })
              )}
            </div>

            {/* Desktop Table (>= 768px) */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[650px]">
                <thead>
                  <tr className="border-b border-zinc-200 font-mono text-[10px] font-bold uppercase tracking-wider text-[#52525B]">
                    <th className="pb-3 px-3">Waktu</th>
                    <th className="pb-3 px-3">Nama Bahan Baku</th>
                    <th className="pb-3 px-3">Tipe Mutasi</th>
                    <th className="pb-3 px-3">Jumlah</th>
                    {isEnterprise && <th className="pb-3 px-3">Cabang / Lokasi</th>}
                    <th className="pb-3 px-3">Keterangan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 text-xs font-medium text-[#52525B]">
                  {stockLogs.map((log, i) => {
                    const isOut = log.qty.startsWith('-');
                    const isCK = log.type.includes('CENTRAL KITCHEN');
                    return (
                      <tr key={log.id || i} className="hover:bg-[#FAFAFA] transition-colors">
                        <td className="py-3 px-3 text-[#52525B] whitespace-nowrap font-mono text-[11px] tabular-nums">
                          {new Date(log.timestamp).toLocaleString('id-ID', {
                            day: '2-digit',
                            month: 'short',
                            hour: '2-digit',
                            minute: '2-digit'
                          })}
                        </td>
                        <td className="py-3 px-3 font-bold text-[#141414]">{log.itemName}</td>
                        <td className="py-3 px-3">
                          <span
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md font-mono text-[10px] font-bold ${
                              isOut
                                ? 'bg-red-50 text-red-700 border border-red-200'
                                : isCK
                                ? 'bg-[#FEF3C7] text-[#B45309] border border-[#FDE68A]'
                                : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            }`}
                          >
                            {isOut ? <ArrowUpRight size={11} /> : <ArrowDownLeft size={11} />}
                            {log.type}
                          </span>
                        </td>
                        <td className={`py-3 px-3 font-mono font-bold tabular-nums ${isOut ? 'text-red-600' : 'text-emerald-700'}`}>
                          {log.qty}
                        </td>
                        {isEnterprise && (
                          <td className="py-3 px-3">
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#141414] bg-[#FAFAFA] border border-zinc-200 px-2.5 py-1 rounded-lg">
                              <Building2 size={11} className="text-[#D97706]" />{' '}
                              {log.outlet || 'Cabang Utama - Makassar'}
                            </span>
                          </td>
                        )}
                        <td className="py-3 px-3 text-[#52525B]">{log.note}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        ) : priceHistory.length === 0 ? (
          <div className="text-center py-10 text-xs font-medium text-[#52525B] space-y-2">
            <p className="font-bold text-[#141414]">Belum ada riwayat perubahan harga bahan baku.</p>
            <p>Klik tombol <strong>Harga</strong> pada kartu/tabel bahan baku untuk mencatat pembaruan harga pasar.</p>
          </div>
        ) : (
          <>
            {/* Mobile Price History Cards (< 768px) */}
            <div className="md:hidden space-y-2.5">
              {priceHistory.slice(0, 20).map((h) => (
                <div
                  key={h.id}
                  className="bg-[#FAFAFA] border border-[#E5E5E5] rounded-xl p-3 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-extrabold text-[#141414] truncate">
                      {h.ingredientName}{' '}
                      <span className="font-mono text-[10px] text-[#52525B]">/{h.unit}</span>
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 font-mono text-[10px] font-bold px-2 py-0.5 rounded-full border tabular-nums shrink-0 ${
                        h.changePct > 0
                          ? 'bg-red-50 text-red-700 border-red-200'
                          : h.changePct < 0
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : 'bg-white text-[#52525B] border-[#E5E5E5]'
                      }`}
                    >
                      {h.changePct > 0 ? `+${h.changePct}%` : `${h.changePct}%`}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[11px] font-mono tabular-nums">
                    <span className="text-[#52525B]">
                      Rp {Number(h.oldPrice).toLocaleString('id-ID')} →{' '}
                      <strong className="text-[#141414]">
                        Rp {Number(h.newPrice).toLocaleString('id-ID')}
                      </strong>
                    </span>
                    <span className="text-[10px] text-[#52525B]">
                      {new Date(h.changedAt).toLocaleDateString('id-ID', {
                        day: '2-digit',
                        month: 'short'
                      })}
                    </span>
                  </div>
                  {h.notes && <p className="text-[11px] text-[#52525B]">{h.notes}</p>}
                </div>
              ))}
            </div>

            {/* Desktop Price History Table (>= 768px) */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[650px]">
                <thead>
                  <tr className="border-b border-zinc-200 font-mono text-[10px] font-bold uppercase tracking-wider text-[#52525B]">
                    <th className="pb-3 px-3">Tanggal Perubahan</th>
                    <th className="pb-3 px-3">Bahan Baku</th>
                    <th className="pb-3 px-3 text-right">Harga Lama</th>
                    <th className="pb-3 px-3 text-right">Harga Baru</th>
                    <th className="pb-3 px-3 text-center">Perubahan</th>
                    <th className="pb-3 px-3">Catatan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 text-xs font-medium text-[#52525B]">
                  {priceHistory.map((h) => (
                    <tr key={h.id} className="hover:bg-[#FAFAFA] transition-colors">
                      <td className="py-3 px-3 whitespace-nowrap font-mono text-[11px] tabular-nums">
                        {new Date(h.changedAt).toLocaleString('id-ID', {
                          day: '2-digit',
                          month: 'short',
                          year: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit'
                        })}
                      </td>
                      <td className="py-3 px-3 font-bold text-[#141414]">
                        {h.ingredientName}{' '}
                        <span className="font-mono text-[10px] text-[#52525B]">/{h.unit}</span>
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums">
                        Rp {Number(h.oldPrice).toLocaleString('id-ID')}
                      </td>
                      <td className="py-3 px-3 text-right font-mono font-bold text-[#141414] tabular-nums">
                        Rp {Number(h.newPrice).toLocaleString('id-ID')}
                      </td>
                      <td className="py-3 px-3 text-center">
                        <span
                          className={`inline-flex items-center gap-1 font-mono text-[10px] font-bold px-2.5 py-0.5 rounded-full border tabular-nums ${
                            h.changePct > 0
                              ? 'bg-red-50 text-red-700 border-red-200'
                              : h.changePct < 0
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-[#FAFAFA] text-[#52525B] border-zinc-200'
                          }`}
                        >
                          {h.changePct > 0 ? (
                            <TrendingUp size={11} />
                          ) : h.changePct < 0 ? (
                            <TrendingDown size={11} />
                          ) : null}
                          {h.changePct > 0 ? `+${h.changePct}%` : `${h.changePct}%`}
                        </span>
                      </td>
                      <td className="py-3 px-3">{h.notes}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      {/* Sticky Floating Action Button Mobile (+ Catat Barang Masuk) */}
      {!anyModalOpen && (
        <button
          type="button"
          onClick={handleOpenNewStockIn}
          className="md:hidden fixed bottom-5 right-4 z-30 min-h-[48px] px-5 py-3 rounded-2xl bg-[#F59E0B] hover:bg-[#D97706] text-[#141414] font-extrabold text-xs shadow-[0_12px_28px_rgba(20,20,20,0.22)] border border-[#D97706]/30 inline-flex items-center gap-2 cursor-pointer active:scale-95 transition-transform"
        >
          <Plus size={16} strokeWidth={2.75} />
          <span>Catat Barang Masuk</span>
        </button>
      )}

      {/* Modal Input Stok AI (Hybrid Gemini + Smart Parser) */}
      <AnimatePresence>
        <AiStockInModal
          isOpen={isAiStockInOpen}
          onClose={() => setIsAiStockInOpen(false)}
          onConfirmBatchSave={handleAiBatchStockIn}
          existingInventory={ingredients}
          businessType="fnb"
          mode="inventory"
          locationLabel={
            activeOutlet === 'Semua Cabang (Terpusat)' ? 'Gudang Utama' : activeOutlet
          }
          isSimulationMode={isSimulationMode}
        />
      </AnimatePresence>

      {/* Modal Catat Barang Masuk */}
      <AnimatePresence>
        <StockInModal
          isOpen={isStockInModalOpen}
          onClose={() => {
            setIsStockInModalOpen(false);
            setIsQuickRestockTarget(false);
          }}
          onSubmit={handleStockInSubmit}
          stockInData={stockInData}
          setStockInData={setStockInData}
          ingredients={ingredients}
          isExistingTarget={isQuickRestockTarget}
        />
      </AnimatePresence>

      {/* Modal Catat Stok Keluar / Waste (FEFO Otomatis) */}
      <AnimatePresence>
        {stockOutItem && (
          <StockOutModal
            key={stockOutItem.id}
            isOpen={Boolean(stockOutItem)}
            onClose={() => setStockOutItem(null)}
            ingredient={stockOutItem}
            onConfirmStockOut={handleStockOutSubmit}
          />
        )}
      </AnimatePresence>

      {/* Modal Edit Barang Gudang */}
      <AnimatePresence>
        <EditItemModal
          isOpen={isEditModalOpen}
          onClose={() => setIsEditModalOpen(false)}
          onSubmit={handleEditSubmit}
          editingItem={editingItem}
          setEditingItem={setEditingItem}
          onDisposeExpiredBatch={handleDisposeExpiredBatch}
        />
      </AnimatePresence>

      {/* Modal Update Harga Bahan + Simulasi Dampak HPP Real-Time */}
      <AnimatePresence>
        {priceModalItem && (
          <PriceUpdateModal
            key={priceModalItem.id}
            isOpen={Boolean(priceModalItem)}
            onClose={() => setPriceModalItem(null)}
            ingredient={priceModalItem}
            allIngredients={ingredients}
            products={products}
            onSavePrice={onUpdateIngredientPrice}
          />
        )}
      </AnimatePresence>

      {/* Modal Central Kitchen Integration (Khusus Paket Enterprise) */}
      <AnimatePresence>
        {isCentralKitchenOpen && (
          <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 overflow-y-auto">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.25 }}
              onClick={() => setIsCentralKitchenOpen(false)}
              className="fixed inset-0 bg-zinc-950/50 backdrop-blur-sm cursor-pointer"
            />
            <motion.div
              initial={{ opacity: 0, y: 24, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 24, scale: 0.98 }}
              transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
              className="relative w-full max-w-lg bg-white sm:rounded-3xl rounded-t-3xl shadow-2xl border border-[#E5E5E5] z-10 flex flex-col max-h-[92dvh] overflow-hidden"
            >
              <div className="sm:hidden flex justify-center pt-2.5 pb-1 bg-white shrink-0">
                <div className="w-10 h-1 rounded-full bg-zinc-300" />
              </div>
              <div className="flex items-center justify-between px-4 sm:px-6 py-3.5 sm:py-5 border-b border-zinc-100 bg-white shrink-0 gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-2xl bg-[#FEF3C7] border border-[#FDE68A] text-[#B45309] flex items-center justify-center shrink-0">
                    <ArrowRightLeft size={19} />
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-extrabold text-[#141414] text-base sm:text-lg tracking-tight truncate">
                      Sinkronisasi Central Kitchen
                    </h3>
                    <p className="text-[11px] sm:text-xs font-medium text-[#52525B] mt-0.5 truncate">
                      Distribusi pasokan bahan baku dari Gudang Pusat ke gerai cabang.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsCentralKitchenOpen(false)}
                  className="w-10 h-10 sm:w-9 sm:h-9 rounded-full bg-[#FAFAFA] hover:bg-zinc-200 border border-[#E5E5E5] text-[#52525B] flex items-center justify-center cursor-pointer shrink-0"
                >
                  <X size={18} />
                </button>
              </div>

              <form onSubmit={handleCentralKitchenSubmit} className="flex flex-col flex-1 min-h-0 overflow-hidden">
                <div className="overflow-y-auto px-4 sm:px-6 pt-4 pb-8 space-y-4 flex-1">
                  <div>
                    <label className="block text-[11px] font-bold text-[#52525B] mb-1.5">
                      Pilih Bahan Baku dari Gudang Pusat
                    </label>
                    <select
                      value={ckTransfer.ingredientId}
                      onChange={(e) => setCkTransfer({ ...ckTransfer, ingredientId: e.target.value })}
                      className="w-full min-h-[44px] bg-[#FAFAFA] border border-[#E5E5E5] rounded-xl px-4 py-2.5 text-sm font-bold text-[#141414] focus:outline-none focus:bg-white focus:border-[#F59E0B] cursor-pointer"
                      required
                    >
                      <option value="" disabled>
                        Pilih Bahan Baku...
                      </option>
                      {ingredients.map((ing) => (
                        <option key={ing.id} value={ing.id}>
                          {cleanIngredientName(ing.name)} (Stok Gerai: {ing.stock} {ing.unit})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 sm:gap-4">
                    <div>
                      <label className="block text-[11px] font-bold text-[#52525B] mb-1.5">
                        Jumlah Pasokan Dikirim
                      </label>
                      <input
                        type="number"
                        inputMode="decimal"
                        step="any"
                        min="0"
                        placeholder="Contoh: 10"
                        value={ckTransfer.qty}
                        onChange={(e) => setCkTransfer({ ...ckTransfer, qty: e.target.value })}
                        className="w-full min-h-[44px] bg-[#FAFAFA] border border-[#E5E5E5] rounded-xl px-4 py-2.5 text-sm font-bold text-[#141414] focus:outline-none focus:bg-white focus:border-[#F59E0B] font-mono tabular-nums"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-[#52525B] mb-1.5">
                        Gerai Cabang Tujuan
                      </label>
                      <select
                        value={ckTransfer.targetOutlet}
                        onChange={(e) => setCkTransfer({ ...ckTransfer, targetOutlet: e.target.value })}
                        className="w-full min-h-[44px] bg-[#FAFAFA] border border-[#E5E5E5] rounded-xl px-4 py-2.5 text-xs font-bold text-[#141414] focus:outline-none focus:bg-white focus:border-[#F59E0B] cursor-pointer"
                      >
                        <option value="Cabang Utama - Makassar">Cabang Utama - Makassar</option>
                        <option value="Cabang 2 - Bandung">Cabang 2 - Bandung</option>
                        <option value="Cabang 3 - Jakarta">Cabang 3 - Jakarta</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-[#52525B] mb-1.5">
                      Catatan Pengiriman / Surat Jalan
                    </label>
                    <input
                      type="text"
                      value={ckTransfer.notes}
                      onChange={(e) => setCkTransfer({ ...ckTransfer, notes: e.target.value })}
                      className="w-full min-h-[44px] bg-[#FAFAFA] border border-[#E5E5E5] rounded-xl px-4 py-2.5 text-xs font-bold text-[#141414] focus:outline-none focus:bg-white focus:border-[#F59E0B]"
                    />
                  </div>
                </div>

                <div className="px-4 sm:px-6 pt-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))] sm:py-4 bg-[#FAFAFA] border-t border-[#E5E5E5] flex items-center justify-end gap-2.5 sm:gap-3 shrink-0">
                  <button
                    type="button"
                    onClick={() => setIsCentralKitchenOpen(false)}
                    className="flex-1 sm:flex-none min-h-[44px] px-5 py-2.5 rounded-xl bg-white border border-[#E5E5E5] hover:bg-zinc-100 text-xs font-bold text-[#52525B] cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    className="flex-[1.5] sm:flex-none min-h-[44px] px-6 py-2.5 rounded-xl bg-[#F59E0B] hover:bg-[#D97706] text-[#141414] text-xs font-extrabold shadow-sm inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
                  >
                    <Check size={16} /> Kirim &amp; Sinkronkan Stok
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
