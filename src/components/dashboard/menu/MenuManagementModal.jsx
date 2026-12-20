import { useState, useMemo } from 'react';
import { AnimatePresence } from 'framer-motion';
import {
  Plus,
  Search,
  LayoutGrid,
  List,
  Coffee,
  Utensils,
  Croissant,
  Cake,
  History,
  TrendingUp,
  TrendingDown,
  Edit3,
  Trash2,
  X,
  AlertTriangle,
  CheckCircle2,
  UtensilsCrossed,
  SlidersHorizontal
} from 'lucide-react';
import { supabase } from '../../../services/supabaseClient';
import {
  syncMenuRecipesToDb,
  saveProductWithRetailFields,
  updateRetailProductStock,
  unregisterCompanyProductId
} from '../../../services/stockoService';
import { calculateMenuCogs, evaluateMenuStockStatus } from '../../../utils/cogsCalculator';
import { useNotify } from '../../common/NotificationContext';
import MenuCard from './MenuCard';
import MenuFormModal from './MenuFormModal';
import AddonManagerModal from './AddonManagerModal';
import { countActiveAddons } from '../../../utils/menuAddonConfig';
import { getProductFallbackImage } from '../../../data/simulationCatalog';

export default function MenuManagementModule({
  products,
  setProducts,
  ingredients = [],
  subscriptionPlan = 'pro',
  businessType = 'fnb',
  userRole = 'superadmin',
  isSimulationMode = false,
  retailPriceHistory = [],
  onRetailPriceHistoryAdded,
  onRecordAudit,
  currentOperator,
  onUpgradePlan,
  enterpriseLocations = [],
  onSaveBranchPrices,
  onProductCreatedInBranch,
  onProductDeletedInBranch,
  isViewingWarehouse = false,
  primaryOutletName = '',
  onSwitchToOutlet,
  onOpenBranchModal,
  addonConfig = null,
  onSaveAddonConfig
}) {
  const { showAlert, showConfirm, showToast } = useNotify();
  const [searchQuery, setSearchQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState('Semua');
  const [statusFilter, setStatusFilter] = useState('all'); // 'all' | 'healthy' | 'critical' | 'low_stock'
  const [sortBy, setSortBy] = useState('default'); // 'default' | 'price_desc' | 'margin_desc' | 'margin_asc'
  const [viewMode, setViewMode] = useState('grid'); // 'grid' | 'table'
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isAddonModalOpen, setIsAddonModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState(null);
  const isRetail = businessType === 'retail';
  const isStarter = subscriptionPlan === 'starter';
  const canEditMenu =
    userRole === 'superadmin' || userRole === 'kasir' || (isRetail && userRole === 'stocker');
  const canQuickRestock = canEditMenu;

  const normalizeMenuCategory = (cat) => {
    if (isStarter && !isRetail && (cat === 'Bakery' || cat === 'Dessert')) {
      return 'Makanan';
    }
    return cat;
  };

  const [formData, setFormData] = useState({
    name: '',
    category: isRetail ? 'Minuman Kemasan' : 'Minuman',
    price: '',
    expiryDate: '25 Oct 2026',
    image: '',
    sku: '',
    unit: 'pcs',
    variantLabel: '',
    purchasePrice: '',
    stock: '',
    minLimit: '5',
    priceChangeNote: '',
    productMode: businessType,
    branchPrices: {},
    recipe: [{ name: '', qty: '', unit: 'gram' }]
  });

  const categories = useMemo(() => {
    const baseCats = isRetail
      ? [
          'Semua',
          'Minuman Kemasan',
          'Makanan Ringan',
          'Sembako & Kebutuhan',
          'Aksesoris & Elektronik',
          'Fashion & Varian',
          ...products.map((p) => p.category).filter(Boolean)
        ]
      : isStarter
      ? ['Semua', 'Minuman', 'Makanan']
      : ['Semua', 'Minuman', 'Makanan', 'Bakery', 'Dessert', ...products.map((p) => p.category).filter(Boolean)];

    const unique = Array.from(new Set(baseCats));
    return unique.map((name) => ({
      name,
      icon:
        name === 'Semua'
          ? LayoutGrid
          : name.includes('Minuman')
          ? Coffee
          : name.includes('Bakery')
          ? Croissant
          : name.includes('Dessert')
          ? Cake
          : Utensils
    }));
  }, [isRetail, isStarter, products]);

  const enrichedProducts = useMemo(() => {
    return products.map((p) => ({
      product: p,
      cogs: calculateMenuCogs(p, ingredients, businessType),
      stock: evaluateMenuStockStatus(p, ingredients, businessType, isStarter)
    }));
  }, [products, ingredients, businessType, isStarter]);

  const cogsSummary = useMemo(() => {
    const avgMargin =
      enrichedProducts.length > 0
        ? Number(
            (
              enrichedProducts.reduce((sum, item) => sum + item.cogs.grossMarginPct, 0) /
              enrichedProducts.length
            ).toFixed(1)
          )
        : 0;
    const criticalCount = enrichedProducts.filter((item) => item.cogs.grossMarginPct < 30).length;
    const healthyCount = enrichedProducts.filter((item) => item.cogs.grossMarginPct > 50).length;
    const stockIssueCount = enrichedProducts.filter(
      (item) => item.stock.status === 'out' || item.stock.status === 'low'
    ).length;
    const availableCount = enrichedProducts.filter((item) => item.stock.status !== 'out').length;
    return { avgMargin, criticalCount, healthyCount, stockIssueCount, availableCount };
  }, [enrichedProducts]);

  const handleOpenAddModal = () => {
    setEditingProduct(null);
    setFormData({
      name: '',
      category: isRetail ? 'Minuman Kemasan' : 'Minuman',
      price: '',
      expiryDate: '25 Oct 2026',
      image: '',
      sku: '',
      unit: 'pcs',
      variantLabel: '',
      purchasePrice: '',
      stock: subscriptionPlan === 'starter' ? '10' : '',
      minLimit: subscriptionPlan === 'starter' ? '3' : '5',
      priceChangeNote: '',
      productMode: businessType,
      branchPrices: {},
      recipe: [{ name: '', qty: '', unit: 'gram' }]
    });
    setIsModalOpen(true);
  };

  const handleOpenEditModal = (prod) => {
    setEditingProduct(prod);
    setFormData({
      ...prod,
      price: prod.basePrice ?? prod.price ?? '',
      sku: prod.sku || '',
      unit: prod.unit || 'pcs',
      variantLabel: prod.variantLabel || '',
      purchasePrice: prod.purchasePrice ?? '',
      stock: prod.stock ?? 0,
      minLimit: prod.minLimit ?? 5,
      priceChangeNote: '',
      productMode: prod.productMode || businessType,
      branchPrices: prod.branchPrices || {},
      recipe: prod.recipe && prod.recipe.length > 0 ? prod.recipe : [{ name: '', qty: '', unit: 'gram' }]
    });
    setIsModalOpen(true);
  };

  const handleDelete = async (id) => {
    const label = isRetail ? 'produk' : 'menu';
    const targetProd = products.find((p) => p.id === id);
    const confirmed = await showConfirm({
      title: `Hapus ${isRetail ? 'Produk' : 'Menu'}?`,
      message: `Yakin ingin menghapus ${label} "${targetProd?.name || 'terpilih'}" dari sistem? Tindakan ini tidak dapat dibatalkan.`,
      variant: 'danger',
      confirmText: `Ya, Hapus ${isRetail ? 'Produk' : 'Menu'}`,
      cancelText: 'Batal'
    });
    if (!confirmed) return;

    if (!isSimulationMode && !String(id).startsWith('SIM-')) {
      const { error } = await supabase.from('products').delete().eq('id', id);
      if (error) {
        await showAlert({
          title: `Gagal Menghapus ${isRetail ? 'Produk' : 'Menu'}`,
          message: error.message,
          variant: 'danger'
        });
        return;
      }
      await unregisterCompanyProductId(id);
    }
    setProducts((prev) => prev.filter((p) => p.id !== id));
    onProductDeletedInBranch?.(id);
    showToast({
      title: `${isRetail ? 'Produk' : 'Menu'} dihapus`,
      message: `"${targetProd?.name || label}" berhasil dihapus dari katalog.`,
      variant: 'info'
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.name || !formData.price) {
      await showAlert({
        title: 'Form Belum Lengkap',
        message: 'Mohon isi nama dan harga jual produk terlebih dahulu.',
        variant: 'warning'
      });
      return;
    }

    const cleanRecipe =
      subscriptionPlan === 'starter' || isRetail
        ? editingProduct?.recipe && !isRetail
          ? editingProduct.recipe
          : []
        : formData.recipe.filter((r) => r.name && r.qty);

    const isSimItem = isSimulationMode || (editingProduct && String(editingProduct.id).startsWith('SIM-'));

    let savedProd;
    let priceHistoryEntry = null;

    if (isSimItem) {
      const nextStock = Math.max(0, Number(formData.stock) || 0);
      const nextPurchasePrice = Math.max(0, Number(formData.purchasePrice) || 0);
      savedProd = {
        id: editingProduct ? editingProduct.id : `SIM-${isRetail ? 'RTL' : 'FNB'}-${Date.now()}`,
        name: formData.name.trim(),
        category: formData.category,
        price: Number(formData.price),
        expiryDate: formData.expiryDate || '',
        image: formData.image || getProductFallbackImage(formData.name, formData.category),
        recipe: isRetail ? [] : cleanRecipe,
        sku: (formData.sku || '').trim(),
        unit: formData.unit || (isRetail ? 'pcs' : 'porsi'),
        variantLabel: (formData.variantLabel || '').trim(),
        purchasePrice: nextPurchasePrice,
        stock: nextStock,
        minLimit: Math.max(0, Number(formData.minLimit ?? (subscriptionPlan === 'starter' ? 3 : 5))),
        productMode: isRetail ? 'retail' : 'fnb'
      };
    } else {
      const res = await saveProductWithRetailFields({
        formData,
        editingProduct,
        cleanRecipe,
        businessType,
        operatorName: currentOperator?.name || (userRole === 'kasir' ? 'Kasir' : 'Admin')
      });

      if (!res.success) {
        await showAlert({
          title: 'Gagal Menyimpan Produk',
          message: res.message || 'Terjadi kesalahan saat menyimpan data produk.',
          variant: 'danger'
        });
        return;
      }

      savedProd = res.product;
      priceHistoryEntry = res.priceHistoryEntry;
    }

    if (subscriptionPlan === 'enterprise' && onSaveBranchPrices && savedProd?.id) {
      await onSaveBranchPrices(savedProd.id, formData.branchPrices || {});
    }

    if (editingProduct) {
      setProducts((prev) => prev.map((p) => (p.id === editingProduct.id ? savedProd : p)));
      if (!isRetail && !isSimItem) {
        syncMenuRecipesToDb(editingProduct.id, cleanRecipe, ingredients);
      }

      if (isRetail && Number(savedProd.stock) !== Number(editingProduct.stock ?? 0)) {
        const diff = Number((Number(savedProd.stock) - Number(editingProduct.stock ?? 0)).toFixed(3));
        onRecordAudit?.({
          actionType: 'Manual Adjustment',
          entityType: 'product',
          entityId: savedProd.id,
          entityName: savedProd.name,
          beforeValue: `${editingProduct.stock ?? 0} ${savedProd.unit}`,
          afterValue: `${savedProd.stock} ${savedProd.unit}`,
          deltaLabel: `${diff >= 0 ? `+${diff}` : diff} ${savedProd.unit}`,
          reason: 'Penyesuaian stok produk ritel dari form kelola produk',
          movementType: 'MANUAL_ADJUSTMENT',
          qtyChange: diff,
          beforeStock: Number(editingProduct.stock ?? 0),
          afterStock: Number(savedProd.stock),
          unit: savedProd.unit,
          stockerName: currentOperator?.name || 'Admin'
        });
      }
    } else {
      setProducts((prev) => [savedProd, ...prev]);
      onProductCreatedInBranch?.(savedProd.id);
      if (!isRetail && !isSimItem) {
        syncMenuRecipesToDb(savedProd.id, cleanRecipe, ingredients);
      } else if (isRetail && Number(savedProd.stock) > 0) {
        onRecordAudit?.({
          actionType: 'Stock In',
          entityType: 'product',
          entityId: savedProd.id,
          entityName: savedProd.name,
          beforeValue: `0 ${savedProd.unit}`,
          afterValue: `${savedProd.stock} ${savedProd.unit}`,
          deltaLabel: `+${savedProd.stock} ${savedProd.unit}`,
          reason: 'Stok awal registrasi produk ritel',
          movementType: 'STOCK_IN',
          qtyChange: Number(savedProd.stock),
          beforeStock: 0,
          afterStock: Number(savedProd.stock),
          unit: savedProd.unit,
          stockerName: currentOperator?.name || 'Admin'
        });
      }
    }

    if (priceHistoryEntry) {
      onRetailPriceHistoryAdded?.(priceHistoryEntry);
      onRecordAudit?.({
        actionType: 'Price Update',
        entityType: 'product',
        entityId: savedProd.id,
        entityName: savedProd.name,
        beforeValue: `Rp ${priceHistoryEntry.oldPrice.toLocaleString('id-ID')}`,
        afterValue: `Rp ${priceHistoryEntry.newPrice.toLocaleString('id-ID')}`,
        deltaLabel: `${priceHistoryEntry.changePct > 0 ? `+${priceHistoryEntry.changePct}%` : `${priceHistoryEntry.changePct}%`}`,
        reason: priceHistoryEntry.notes
      });
    }

    showToast({
      title: editingProduct
        ? `${isRetail ? 'Produk' : 'Menu'} diperbarui`
        : `${isRetail ? 'Produk' : 'Menu'} baru ditambahkan`,
      message: `${savedProd.name} berhasil disimpan ke katalog.`,
      variant: 'success'
    });

    setIsModalOpen(false);
  };

  const handleQuickRestock = async (prod, addedQty) => {
    if (!canQuickRestock || !prod) return;
    const addAmount = Math.max(1, Math.floor(Number(addedQty) || 0));
    const beforeStock = Math.max(0, Number(prod.stock ?? 0));
    const nextStock = beforeStock + addAmount;

    setProducts((prev) =>
      prev.map((p) => (String(p.id) === String(prod.id) ? { ...p, stock: nextStock } : p))
    );
    if (!isSimulationMode && !String(prod.id).startsWith('SIM-')) {
      await updateRetailProductStock(prod.id, nextStock);
    }

    const unitLabel = isRetail ? prod.unit || 'pcs' : 'porsi';
    showToast({
      title: `Stok ${prod.name} ditambah`,
      message: `+${addAmount} ${unitLabel} ditambahkan (sekarang ${nextStock} ${unitLabel}).`,
      variant: 'success'
    });
  };

  const activeFilterCategory = categories.some((c) => c.name === activeCategory) ? activeCategory : 'Semua';

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = enrichedProducts.filter(({ product: p, cogs, stock }) => {
      const normalizedCat =
        isStarter && !isRetail && (p.category === 'Bakery' || p.category === 'Dessert')
          ? 'Makanan'
          : p.category;
      const matchCat =
        activeFilterCategory === 'Semua' || normalizedCat === activeFilterCategory;
      const matchSearch =
        !q ||
        p.name.toLowerCase().includes(q) ||
        (p.sku || '').toLowerCase().includes(q) ||
        (p.variantLabel || '').toLowerCase().includes(q);
      const matchStatus =
        statusFilter === 'all'
          ? true
          : statusFilter === 'healthy'
          ? cogs.grossMarginPct > 50
          : statusFilter === 'critical'
          ? cogs.grossMarginPct < 30
          : statusFilter === 'low_stock'
          ? stock.status === 'out' || stock.status === 'low'
          : true;
      return matchCat && matchSearch && matchStatus;
    });

    if (sortBy === 'price_desc') {
      return [...list].sort((a, b) => Number(b.product.price || 0) - Number(a.product.price || 0));
    }
    if (sortBy === 'margin_desc') {
      return [...list].sort((a, b) => b.cogs.grossMarginPct - a.cogs.grossMarginPct);
    }
    if (sortBy === 'margin_asc') {
      return [...list].sort((a, b) => a.cogs.grossMarginPct - b.cogs.grossMarginPct);
    }
    return list;
  }, [enrichedProducts, activeFilterCategory, searchQuery, statusFilter, sortBy, isStarter, isRetail]);

  return (
    <div className="space-y-6 pb-16">
      {/* Header Editorial Bersih */}
      <div className="bg-white border border-[#E5E5E5] rounded-2xl p-5 sm:p-6 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-[#141414] text-[#F59E0B] flex items-center justify-center shrink-0">
            <UtensilsCrossed size={20} />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-[#141414]">
              {isRetail
                ? 'Daftar Produk & Stok'
                : subscriptionPlan === 'starter'
                ? 'Daftar Menu & Porsi'
                : 'Daftar Menu & Resep'}
            </h1>
            <p className="text-[#52525B] text-xs sm:text-[13px] font-medium mt-0.5 leading-relaxed">
              {isRetail
                ? 'Kelola daftar produk toko, harga jual, harga beli, dan ketersediaan stok dengan rapi.'
                : subscriptionPlan === 'starter'
                ? 'Atur daftar menu, harga jual, dan jumlah porsi harian untuk kasir.'
                : 'Atur menu, takaran bahan resep, dan pantau keuntungan setiap porsi secara otomatis.'}
            </p>
          </div>
        </div>
        {canEditMenu && (
          <div className="grid grid-cols-1 min-[420px]:grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 w-full md:w-auto shrink-0">
            {!isRetail && onSaveAddonConfig && (
              <button
                type="button"
                onClick={() => setIsAddonModalOpen(true)}
                className="bg-[#FAFAFA] hover:bg-[#FFFBEB] border border-[#E5E5E5] hover:border-[#F59E0B] text-[#141414] font-bold text-xs px-4 py-2.5 min-h-[42px] rounded-xl cursor-pointer inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
              >
                <SlidersHorizontal size={15} className="text-[#D97706] shrink-0" />
                <span>Kelola Add-On</span>
                <span className="font-mono text-[10px] font-extrabold bg-[#FEF3C7] text-[#B45309] border border-[#FDE68A] px-1.5 py-0.5 rounded-md tabular-nums">
                  {countActiveAddons(addonConfig)}
                </span>
              </button>
            )}
            <button
              type="button"
              onClick={handleOpenAddModal}
              className="bg-[#F59E0B] hover:bg-[#D97706] text-[#141414] font-extrabold text-xs px-5 py-2.5 min-h-[42px] rounded-xl shadow-sm cursor-pointer inline-flex items-center justify-center gap-2 active:scale-[0.98] transition-all whitespace-nowrap"
            >
              <Plus size={16} /> {isRetail ? 'Tambah Produk Baru' : 'Tambah Menu Baru'}
            </button>
          </div>
        )}
      </div>

      {/* Peringatan Lembut Khusus Enterprise saat masih di Mode Gudang Pusat */}
      {subscriptionPlan === 'enterprise' && isViewingWarehouse && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start sm:items-center gap-2.5 text-xs text-amber-950 font-medium">
            <AlertTriangle size={16} className="text-[#D97706] shrink-0 mt-0.5 sm:mt-0" />
            <span>
              Bahan di dropdown resep saat ini berasal dari <strong className="font-extrabold">Gudang Pusat</strong>. Pindah ke Cabang Outlet agar menu &amp; takaran resep terhubung langsung ke stok dapur cabang.
            </span>
          </div>
          {primaryOutletName && onSwitchToOutlet ? (
            <button
              type="button"
              onClick={() => onSwitchToOutlet(primaryOutletName)}
              className="min-h-[36px] px-3.5 py-1.5 rounded-xl bg-[#141414] hover:bg-zinc-800 text-[#F59E0B] text-xs font-extrabold cursor-pointer shrink-0 transition-colors"
            >
              Ganti ke {primaryOutletName}
            </button>
          ) : (
            onOpenBranchModal && (
              <button
                type="button"
                onClick={onOpenBranchModal}
                className="min-h-[36px] px-3.5 py-1.5 rounded-xl bg-[#F59E0B] hover:bg-[#D97706] text-[#141414] text-xs font-extrabold cursor-pointer shrink-0 transition-colors"
              >
                + Buat Cabang Pertama
              </button>
            )
          )}
        </div>
      )}

      {/* Ringkasan KPI Interaktif (Klik untuk Filter Langsung) */}
      <div className={`grid grid-cols-2 ${isStarter ? 'sm:grid-cols-2' : 'lg:grid-cols-4'} gap-3`}>
        <button
          type="button"
          onClick={() => setStatusFilter('all')}
          className={`text-left bg-white rounded-2xl p-4 border-2 transition-colors cursor-pointer ${
            statusFilter === 'all' ? 'border-[#141414]' : 'border-[#E5E5E5] hover:border-zinc-300'
          }`}
        >
          <span className="text-[11px] font-bold text-[#52525B] block">
            {isRetail ? 'Total Produk' : 'Total Menu'}
          </span>
          <p className="text-2xl font-extrabold font-mono text-[#141414] mt-1 tabular-nums">
            {products.length}
          </p>
          <span className="text-[11px] font-medium text-emerald-700 block mt-0.5 tabular-nums">
            {cogsSummary.availableCount} siap dijual
          </span>
        </button>

        {!isStarter && (
          <>
            <button
              type="button"
              onClick={() => setStatusFilter(statusFilter === 'healthy' ? 'all' : 'healthy')}
              className={`text-left bg-white rounded-2xl p-4 border-2 transition-colors cursor-pointer ${
                statusFilter === 'healthy'
                  ? 'border-emerald-500'
                  : 'border-[#E5E5E5] hover:border-zinc-300'
              }`}
            >
              <span className="text-[11px] font-bold text-emerald-700 flex items-center gap-1.5">
                <CheckCircle2 size={12} /> Untung Sehat
              </span>
              <p className="text-2xl font-extrabold font-mono text-[#141414] mt-1 tabular-nums">
                {cogsSummary.healthyCount}
              </p>
              <span className="text-[11px] font-medium text-[#52525B] block mt-0.5 tabular-nums">
                Rata-rata margin {cogsSummary.avgMargin}%
              </span>
            </button>

            <button
              type="button"
              onClick={() => setStatusFilter(statusFilter === 'critical' ? 'all' : 'critical')}
              className={`text-left bg-white rounded-2xl p-4 border-2 transition-colors cursor-pointer ${
                statusFilter === 'critical'
                  ? 'border-red-500'
                  : 'border-[#E5E5E5] hover:border-zinc-300'
              }`}
            >
              <span className="text-[11px] font-bold text-red-600 flex items-center gap-1.5">
                <AlertTriangle size={12} /> Perlu Cek Harga
              </span>
              <p
                className={`text-2xl font-extrabold font-mono mt-1 tabular-nums ${
                  cogsSummary.criticalCount > 0 ? 'text-red-600' : 'text-emerald-700'
                }`}
              >
                {cogsSummary.criticalCount}
              </p>
              <span className="text-[11px] font-medium text-[#52525B] block mt-0.5">
                {cogsSummary.criticalCount > 0 ? 'Untung tipis (< 30%)' : 'Semua harga aman'}
              </span>
            </button>
          </>
        )}

        <button
          type="button"
          onClick={() => setStatusFilter(statusFilter === 'low_stock' ? 'all' : 'low_stock')}
          className={`text-left bg-white rounded-2xl p-4 border-2 transition-colors cursor-pointer ${
            statusFilter === 'low_stock'
              ? 'border-[#F59E0B]'
              : 'border-[#E5E5E5] hover:border-zinc-300'
          }`}
        >
          <span className="text-[11px] font-bold text-[#B45309] flex items-center gap-1.5">
            <AlertTriangle size={12} /> Stok Menipis / Habis
          </span>
          <p
            className={`text-2xl font-extrabold font-mono mt-1 tabular-nums ${
              cogsSummary.stockIssueCount > 0 ? 'text-[#B45309]' : 'text-emerald-700'
            }`}
          >
            {cogsSummary.stockIssueCount}
          </p>
          <span className="text-[11px] font-medium text-[#52525B] block mt-0.5">
            {cogsSummary.stockIssueCount > 0 ? 'Klik untuk lihat daftarnya' : 'Semua bahan aman'}
          </span>
        </button>
      </div>

      {/* Toolbar Kategori, Pencarian, Urutkan & Mode Tampilan */}
      <div className="bg-white border border-[#E5E5E5] rounded-2xl p-3 sm:p-3.5 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center p-1 bg-[#FAFAFA] border border-[#E5E5E5] rounded-xl overflow-x-auto hide-scrollbar w-fit max-w-full">
          {categories.map((cat) => {
            const isActive = activeFilterCategory === cat.name;
            const catCount =
              cat.name === 'Semua'
                ? products.length
                : products.filter((p) => normalizeMenuCategory(p.category) === cat.name).length;
            return (
              <button
                key={cat.name}
                type="button"
                onClick={() => setActiveCategory(cat.name)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
                  isActive ? 'bg-[#141414] text-white shadow-sm' : 'text-[#52525B] hover:text-[#141414]'
                }`}
              >
                <span>{cat.name}</span>
                <span
                  className={`font-mono text-[10px] tabular-nums ${
                    isActive ? 'text-[#F59E0B]' : 'text-zinc-400'
                  }`}
                >
                  {catCount}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
          <div className="relative flex-1 sm:w-56">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" />
            <input
              type="text"
              placeholder={isRetail ? 'Cari nama atau kode produk...' : 'Cari nama menu...'}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full h-9 bg-[#FAFAFA] focus:bg-white border border-[#E5E5E5] text-[#141414] text-xs rounded-xl pl-9 pr-8 focus:outline-none focus:border-[#F59E0B] focus:ring-2 focus:ring-[#F59E0B]/20 transition-all font-medium"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Hapus pencarian"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-[#141414] cursor-pointer"
              >
                <X size={13} />
              </button>
            )}
          </div>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            aria-label="Urutkan menu"
            className="h-9 bg-[#FAFAFA] border border-[#E5E5E5] rounded-xl px-3 text-xs font-bold text-[#141414] focus:outline-none focus:border-[#F59E0B] cursor-pointer"
          >
            <option value="default">Urutan Terbaru</option>
            <option value="price_desc">Harga Tertinggi</option>
            {!isStarter && <option value="margin_desc">Untung Tertinggi</option>}
            {!isStarter && <option value="margin_asc">Untung Terendah</option>}
          </select>

          <div
            className="h-9 flex items-center bg-[#FAFAFA] border border-[#E5E5E5] p-0.5 rounded-xl shrink-0"
            role="group"
            aria-label="Pilih tampilan daftar"
          >
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              title="Tampilan Kartu"
              className={`h-8 px-2.5 rounded-lg inline-flex items-center gap-1 text-[11px] font-bold cursor-pointer transition-colors ${
                viewMode === 'grid'
                  ? 'bg-[#141414] text-[#F59E0B]'
                  : 'text-[#52525B] hover:text-[#141414]'
              }`}
            >
              <LayoutGrid size={13} />
              <span className="hidden sm:inline">Kartu</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('table')}
              title="Tampilan Tabel"
              className={`h-8 px-2.5 rounded-lg inline-flex items-center gap-1 text-[11px] font-bold cursor-pointer transition-colors ${
                viewMode === 'table'
                  ? 'bg-[#141414] text-[#F59E0B]'
                  : 'text-[#52525B] hover:text-[#141414]'
              }`}
            >
              <List size={13} />
              <span className="hidden sm:inline">Tabel</span>
            </button>
          </div>
        </div>
      </div>

      {/* Daftar Menu: Empty State / Grid Kartu / Tabel Eksekutif */}
      {filteredEntries.length === 0 ? (
        <div className="bg-white border border-[#E5E5E5] rounded-2xl p-12 text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-[#FAFAFA] border border-[#E5E5E5] text-zinc-400 flex items-center justify-center mx-auto">
            <UtensilsCrossed size={22} />
          </div>
          <div className="space-y-1">
            <p className="text-sm font-extrabold text-[#141414]">
              {products.length === 0
                ? isRetail
                  ? 'Belum ada produk di katalog'
                  : 'Belum ada menu yang ditambahkan'
                : 'Tidak ada menu yang cocok dengan filter'}
            </p>
            <p className="text-xs text-[#52525B] max-w-md mx-auto">
              {products.length === 0
                ? 'Mulai tambahkan menu pertama Anda agar langsung bisa dipesan di kasir.'
                : 'Coba ubah kata kunci pencarian atau pilih "Semua" untuk menampilkan seluruh katalog.'}
            </p>
          </div>
          <div className="flex items-center justify-center gap-2 pt-1">
            {products.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setActiveCategory('Semua');
                  setStatusFilter('all');
                }}
                className="px-4 py-2 rounded-xl bg-[#FAFAFA] hover:bg-zinc-100 border border-[#E5E5E5] text-xs font-bold text-[#141414] cursor-pointer"
              >
                Tampilkan Semua
              </button>
            )}
            {canEditMenu && (
              <button
                type="button"
                onClick={handleOpenAddModal}
                className="px-4 py-2 rounded-xl bg-[#F59E0B] hover:bg-[#D97706] text-xs font-extrabold text-[#141414] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus size={14} /> {isRetail ? 'Tambah Produk' : 'Tambah Menu'}
              </button>
            )}
          </div>
        </div>
      ) : viewMode === 'table' ? (
        <div className="bg-white border border-[#E5E5E5] rounded-2xl shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#FAFAFA] border-b border-[#E5E5E5] font-mono text-[10px] font-bold uppercase tracking-wider text-[#52525B]">
                  <th className="py-3 px-4">{isRetail ? 'Produk' : 'Menu'}</th>
                  <th className="py-3 px-4">Harga Jual</th>
                  {!isStarter && <th className="py-3 px-4">{isRetail ? 'Harga Beli' : 'Modal Bahan'}</th>}
                  {!isStarter && <th className="py-3 px-4">Keuntungan</th>}
                  <th className="py-3 px-4">Ketersediaan</th>
                  {canEditMenu && <th className="py-3 px-4 text-right">Aksi</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {filteredEntries.map(({ product: prod, cogs, stock }) => {
                  const unitLabel = isRetail || prod.productMode === 'retail' ? prod.unit || 'pcs' : 'porsi';
                  const missingNames = stock.missingIngredientNames || [];
                  return (
                    <tr key={prod.id} className="hover:bg-[#FAFAFA] transition-colors">
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3 min-w-[180px]">
                          <img
                            src={prod.image || getProductFallbackImage(prod.name, prod.category)}
                            alt={prod.name}
                            onError={(e) => {
                              e.currentTarget.onerror = null;
                              e.currentTarget.src = getProductFallbackImage(prod.name, prod.category);
                            }}
                            className="w-10 h-10 rounded-xl object-cover border border-[#E5E5E5] shrink-0"
                          />
                          <div className="min-w-0">
                            <p className="font-extrabold text-[#141414] text-[13px] truncate">
                              {prod.name}
                            </p>
                            <p className="text-[11px] text-[#52525B] font-medium truncate">
                              {normalizeMenuCategory(prod.category)}
                              {!isRetail && !isStarter && Array.isArray(prod.recipe)
                                ? ` • ${prod.recipe.filter((r) => r.name).length} bahan`
                                : ''}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4 font-mono font-extrabold text-[#141414] tabular-nums whitespace-nowrap">
                        Rp {Number(prod.price || 0).toLocaleString('id-ID')}
                      </td>
                      {!isStarter && (
                        <td className="py-3 px-4 font-mono font-bold text-[#52525B] tabular-nums whitespace-nowrap">
                          Rp {cogs.cogs.toLocaleString('id-ID')}
                        </td>
                      )}
                      {!isStarter && (
                        <td className="py-3 px-4 whitespace-nowrap">
                          <div className="flex items-center gap-2">
                            <span className={`font-mono font-extrabold tabular-nums ${cogs.status.textClass}`}>
                              Rp {cogs.grossProfit.toLocaleString('id-ID')}
                            </span>
                            <span
                              className={`font-mono text-[10px] font-bold px-2 py-0.5 rounded-md border tabular-nums ${cogs.status.badgeClass}`}
                            >
                              {cogs.grossMarginPct}%
                            </span>
                          </div>
                        </td>
                      )}
                      <td className="py-3 px-4 whitespace-nowrap">
                        {stock.status === 'out' ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-red-50 border border-red-200 text-red-700 text-[11px] font-bold">
                            <AlertTriangle size={11} />
                            {missingNames.length > 0 ? `Habis: ${missingNames.join(', ')}` : 'Habis'}
                          </span>
                        ) : stock.status === 'low' ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#FEF3C7] border border-[#FDE68A] text-[#B45309] text-[11px] font-bold tabular-nums">
                            Menipis • {stock.maxPortions} {unitLabel}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 text-[11px] font-bold tabular-nums">
                            {stock.maxPortions >= 999
                              ? 'Tersedia'
                              : `${stock.maxPortions} ${unitLabel}`}
                          </span>
                        )}
                      </td>
                      {canEditMenu && (
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleOpenEditModal(prod)}
                              className="px-3 py-1.5 rounded-lg bg-[#FAFAFA] hover:bg-[#141414] hover:text-white border border-[#E5E5E5] text-[#141414] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer transition-colors"
                            >
                              <Edit3 size={12} /> Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDelete(prod.id)}
                              title="Hapus"
                              className="p-1.5 rounded-lg bg-white hover:bg-red-600 hover:text-white border border-[#E5E5E5] hover:border-red-600 text-red-600 cursor-pointer transition-colors"
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {filteredEntries.map(({ product: prod }, idx) => (
            <MenuCard
              key={prod.id}
              prod={prod}
              idx={idx}
              onEdit={handleOpenEditModal}
              onDelete={handleDelete}
              onQuickRestock={handleQuickRestock}
              canEditMenu={canEditMenu}
              canQuickRestock={canQuickRestock}
              ingredients={ingredients}
              subscriptionPlan={subscriptionPlan}
              businessType={businessType}
            />
          ))}
        </div>
      )}

      {/* Riwayat Perubahan Harga Beli Supplier (Khusus Mode Ritel) */}
      {isRetail && (
        <div className="bg-white border border-zinc-200 rounded-2xl p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between gap-2 border-b border-zinc-100 pb-3.5">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-[#FEF3C7] border border-[#FDE68A] text-[#B45309] flex items-center justify-center">
                <History size={16} />
              </div>
              <div>
                <h3 className="text-sm font-extrabold text-[#141414]">
                  Riwayat Perubahan Harga Beli Supplier
                </h3>
                <p className="text-[11px] text-[#52525B] font-medium">
                  Log otomatis setiap perubahan harga beli SKU ritel untuk memantau tren margin.
                </p>
              </div>
            </div>
          </div>

          {retailPriceHistory.length === 0 ? (
            <p className="text-xs text-[#52525B] text-center py-6 font-medium">
              Belum ada perubahan harga beli produk ritel yang tercatat.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-zinc-200 font-mono text-[10px] font-bold uppercase text-[#52525B]">
                    <th className="py-2.5 px-3">Tanggal</th>
                    <th className="py-2.5 px-3">Produk / SKU</th>
                    <th className="py-2.5 px-3">Harga Lama → Baru</th>
                    <th className="py-2.5 px-3">Perubahan</th>
                    <th className="py-2.5 px-3">Petugas &amp; Catatan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {retailPriceHistory.slice(0, 20).map((h) => (
                    <tr key={h.id} className="hover:bg-[#FAFAFA]">
                      <td className="py-3 px-3 font-mono text-[11px] text-[#52525B]">
                        {new Date(h.changedAt).toLocaleString('id-ID', {
                          day: '2-digit',
                          month: 'short',
                          hour: '2-digit',
                          minute: '2-digit'
                        })}
                      </td>
                      <td className="py-3 px-3 font-bold text-[#141414]">
                        {h.productName}
                        {h.sku && <span className="block font-mono text-[10px] text-[#52525B]">{h.sku}</span>}
                      </td>
                      <td className="py-3 px-3 font-mono">
                        <span className="text-[#52525B]">Rp {Number(h.oldPrice).toLocaleString('id-ID')}</span>
                        {' → '}
                        <span className="font-bold text-[#141414]">Rp {Number(h.newPrice).toLocaleString('id-ID')}</span>
                      </td>
                      <td className="py-3 px-3">
                        <span
                          className={`inline-flex items-center gap-1 font-mono text-[10px] font-bold px-2 py-0.5 rounded-md border ${
                            h.changePct > 0
                              ? 'bg-red-50 text-red-700 border-red-200'
                              : h.changePct < 0
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-zinc-100 text-[#52525B] border-zinc-200'
                          }`}
                        >
                          {h.changePct > 0 ? <TrendingUp size={10} /> : h.changePct < 0 ? <TrendingDown size={10} /> : null}
                          {h.changePct > 0 ? `+${h.changePct}%` : `${h.changePct}%`}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-[#52525B]">
                        <span className="font-bold text-[#141414]">{h.changedBy}</span> • {h.notes}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Modal Form Tambah/Edit */}
      <AnimatePresence>
        <MenuFormModal
          isOpen={isModalOpen}
          onClose={() => setIsModalOpen(false)}
          onSubmit={handleSubmit}
          editingProduct={editingProduct}
          formData={formData}
          setFormData={setFormData}
          ingredients={ingredients}
          subscriptionPlan={subscriptionPlan}
          businessType={businessType}
          availableCategories={categories.map((c) => c.name).filter((name) => name !== 'Semua')}
          onUpgradePlan={onUpgradePlan}
          enterpriseLocations={enterpriseLocations}
        />
      </AnimatePresence>

      {/* Modal Kelola Add-On & Catatan */}
      {!isRetail && onSaveAddonConfig && (
        <AddonManagerModal
          isOpen={isAddonModalOpen}
          addonConfig={addonConfig}
          products={products}
          onClose={() => setIsAddonModalOpen(false)}
          onSave={onSaveAddonConfig}
        />
      )}
    </div>
  );
}
