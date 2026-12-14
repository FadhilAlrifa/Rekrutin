import { useState, useRef } from 'react';
import { motion } from 'framer-motion';
import {
  Plus,
  Edit3,
  X,
  Image,
  Upload,
  Layers,
  Trash2,
  UtensilsCrossed,
  Check,
  Lock,
  AlertTriangle,
  Loader2,
  TrendingUp
} from 'lucide-react';
import {
  calculateMenuCogs,
  calculateRecipeItemCost,
  findMatchingIngredient
} from '../../../utils/cogsCalculator';
import { getProductFallbackImage } from '../../../data/simulationCatalog';

function compressImageToDataUrl(file, maxDimension = 640, quality = 0.82) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.onload = () => {
      const img = new window.Image();
      img.onerror = () => reject(new Error('Format gambar tidak valid atau rusak.'));
      img.onload = () => {
        const scale = Math.min(1, maxDimension / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

function suggestRecipeUnitForIngredient(storageUnit) {
  const u = String(storageUnit || '').toLowerCase().trim();
  if (u === 'kg' || u === 'kilogram') return 'gram';
  if (u === 'liter' || u === 'l') return 'ml';
  if (['gram', 'ml', 'pcs', 'pack', 'botol', 'kaleng'].includes(u)) return u;
  return 'gram';
}

export default function MenuFormModal({
  isOpen,
  onClose,
  onSubmit,
  editingProduct,
  formData,
  setFormData,
  ingredients = [],
  subscriptionPlan = 'pro',
  businessType = 'fnb',
  availableCategories = [],
  onUpgradePlan,
  enterpriseLocations = []
}) {
  const [isUploadingImage, setIsUploadingImage] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [isAddingCategory, setIsAddingCategory] = useState(false);
  const [customCategoryName, setCustomCategoryName] = useState('');
  const fileInputRef = useRef(null);

  if (!isOpen) return null;

  const isStarter = subscriptionPlan === 'starter';
  const isRetailMode = businessType === 'retail' || formData.productMode === 'retail';
  const outletLocations = (enterpriseLocations || []).filter((l) => l.type === 'outlet');

  const defaultFnbCategories = isStarter
    ? ['Minuman', 'Makanan']
    : ['Minuman', 'Makanan', 'Bakery', 'Dessert'];
  const defaultRetailCategories = [
    'Minuman Kemasan',
    'Makanan Ringan',
    'Sembako & Kebutuhan',
    'Aksesoris & Elektronik',
    'Fashion & Varian',
    'Lainnya'
  ];

  const categoryOptions =
    isStarter && !isRetailMode
      ? defaultFnbCategories
      : Array.from(
          new Set(
            [
              ...(isRetailMode ? defaultRetailCategories : defaultFnbCategories),
              ...(availableCategories || []),
              formData.category
            ].filter(Boolean)
          )
        );

  const selectedCategoryValue =
    isStarter && !isRetailMode && (formData.category === 'Bakery' || formData.category === 'Dessert')
      ? 'Makanan'
      : formData.category || categoryOptions[0] || 'Minuman';

  const handleConfirmCustomCategory = () => {
    const cleaned = customCategoryName.trim().replace(/\s+/g, ' ');
    if (!cleaned) return;
    setFormData((prev) => ({ ...prev, category: cleaned }));
    setCustomCategoryName('');
    setIsAddingCategory(false);
  };

  const handleImageFileSelect = async (file) => {
    if (!file) return;
    setUploadError('');

    if (!file.type.startsWith('image/')) {
      setUploadError('File harus berupa gambar (JPG, PNG, atau WebP).');
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      setUploadError('Ukuran file maksimal 10 MB.');
      return;
    }

    setIsUploadingImage(true);
    try {
      const compressedDataUrl = await compressImageToDataUrl(file);
      setFormData((prev) => ({ ...prev, image: compressedDataUrl }));
    } catch (err) {
      setUploadError(err.message || 'Gagal memproses foto.');
    } finally {
      setIsUploadingImage(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleAddRecipeRow = () => {
    setFormData({
      ...formData,
      recipe: [...formData.recipe, { name: '', qty: '', unit: 'gram' }]
    });
  };

  const handleRecipeChange = (index, field, value) => {
    const updatedRecipe = formData.recipe.map((row, idx) => {
      if (idx !== index) return row;
      if (field === 'name') {
        const matchedIng = ingredients.find((ing) => ing.name === value);
        const suggestedUnit = matchedIng
          ? suggestRecipeUnitForIngredient(matchedIng.unit)
          : row.unit;
        return { ...row, name: value, unit: suggestedUnit };
      }
      return {
        ...row,
        [field]: field === 'qty' ? (value === '' ? '' : Number(value)) : value
      };
    });
    setFormData({ ...formData, recipe: updatedRecipe });
  };

  const handleRemoveRecipeRow = (index) => {
    const updatedRecipe = formData.recipe.filter((_, i) => i !== index);
    setFormData({ ...formData, recipe: updatedRecipe });
  };

  const liveCogs = calculateMenuCogs(
    {
      price: Number(formData.price) || 0,
      purchasePrice: Number(formData.purchasePrice) || 0,
      unit: formData.unit || 'pcs',
      productMode: isRetailMode ? 'retail' : 'fnb',
      recipe: formData.recipe || []
    },
    ingredients,
    businessType
  );

  // Saran harga jual agar keuntungan sehat (target 60% untuk F&B, 35% untuk Ritel)
  const targetMarginRatio = isRetailMode ? 0.35 : 0.6;
  const suggestedPrice =
    liveCogs.cogs > 0
      ? Math.ceil(liveCogs.cogs / (1 - targetMarginRatio) / 500) * 500
      : 0;
  const showPriceSuggestion =
    !isStarter &&
    liveCogs.cogs > 0 &&
    suggestedPrice > Number(formData.price || 0) &&
    liveCogs.grossMarginPct < (isRetailMode ? 25 : 40);

  const marginBarWidth = Math.max(4, Math.min(100, Number(liveCogs.grossMarginPct) || 0));
  const marginBarColor =
    liveCogs.grossMarginPct > 50
      ? 'bg-emerald-500'
      : liveCogs.grossMarginPct >= 30
      ? 'bg-[#F59E0B]'
      : 'bg-red-500';

  const previewImg =
    formData.image || getProductFallbackImage(formData.name || 'Menu Baru', selectedCategoryValue);

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 overflow-y-auto">
      {/* Backdrop */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.2 }}
        onClick={onClose}
        className="fixed inset-0 bg-[#141414]/50 backdrop-blur-[3px] cursor-pointer"
      />

      {/* Modal Card (2-Kolom di Desktop) */}
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 14 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 14 }}
        transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
        className="relative w-full max-w-4xl bg-white sm:rounded-3xl rounded-t-3xl shadow-2xl border border-[#E5E5E5] flex flex-col max-h-[92dvh] z-10 overflow-hidden"
      >
        {/* Header Modal */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#E5E5E5] bg-white shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#FEF3C7] border border-[#FDE68A] text-[#B45309] flex items-center justify-center shrink-0">
              {editingProduct ? <Edit3 size={18} /> : <UtensilsCrossed size={18} />}
            </div>
            <div>
              <h3 className="font-extrabold text-[#141414] text-base sm:text-lg tracking-tight leading-tight">
                {editingProduct
                  ? isRetailMode
                    ? `Edit Produk — ${editingProduct.name}`
                    : `Edit Menu — ${editingProduct.name}`
                  : isRetailMode
                  ? 'Tambah Produk Baru'
                  : 'Tambah Menu Baru'}
              </h3>
              <p className="text-xs font-medium text-[#52525B] mt-0.5">
                {isStarter
                  ? 'Isi nama, harga jual, dan jumlah porsi yang tersedia hari ini.'
                  : isRetailMode
                  ? 'Isi detail produk, stok toko, dan harga beli untuk melihat perkiraan untung.'
                  : 'Lengkapi info menu dan bahan resep — modal & keuntungan terhitung otomatis.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup form menu"
            className="w-9 h-9 rounded-full bg-[#FAFAFA] hover:bg-zinc-200 border border-[#E5E5E5] text-[#52525B] hover:text-[#141414] flex items-center justify-center transition-colors cursor-pointer shrink-0"
          >
            <X size={17} />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={onSubmit} className="flex flex-col flex-1 min-h-0 overflow-hidden">
          <div className="flex-1 min-h-0 overflow-y-auto grid grid-cols-1 lg:grid-cols-12">
            {/* KOLOM KIRI: Editor Form */}
            <div className="lg:col-span-7 p-5 sm:p-6 space-y-6 bg-white">
              {/* Bagian 1: Informasi Dasar */}
              <div className="space-y-4">
                <div className="flex items-center gap-2">
                  <span className="w-5 h-5 rounded-full bg-[#141414] text-[#F59E0B] font-mono text-[10px] font-extrabold flex items-center justify-center">
                    1
                  </span>
                  <h4 className="text-xs font-extrabold uppercase tracking-wider text-[#141414]">
                    Informasi Utama &amp; Foto
                  </h4>
                </div>

                {/* Upload Foto Ringkas */}
                <div>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/*"
                    onChange={(e) => handleImageFileSelect(e.target.files?.[0])}
                    className="hidden"
                  />
                  <div className="flex items-center gap-3.5 bg-[#FAFAFA] border border-dashed border-zinc-300 rounded-2xl p-3">
                    <div className="w-16 h-16 rounded-xl bg-white border border-[#E5E5E5] overflow-hidden shrink-0 flex items-center justify-center">
                      {formData.image ? (
                        <img
                          src={formData.image}
                          alt="Pratinjau foto"
                          onError={(e) => {
                            e.currentTarget.style.display = 'none';
                          }}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <Image size={20} className="text-zinc-300" />
                      )}
                    </div>

                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-bold text-[#141414]">
                        {formData.image ? 'Foto sudah dipilih' : 'Foto Menu (Opsional)'}
                      </p>
                      <p className="text-[11px] text-[#52525B] mt-0.5">
                        Format JPG, PNG, atau WebP agar menu lebih menarik di kasir.
                      </p>
                      {uploadError && (
                        <p className="text-[11px] font-bold text-red-600 mt-1">{uploadError}</p>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={isUploadingImage}
                        onClick={() => fileInputRef.current?.click()}
                        className="px-3 py-2 rounded-xl bg-[#141414] hover:bg-zinc-800 text-[#F59E0B] text-[11px] font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition-colors disabled:opacity-50"
                      >
                        {isUploadingImage ? (
                          <Loader2 size={13} className="animate-spin" />
                        ) : (
                          <Upload size={13} />
                        )}
                        {formData.image ? 'Ganti' : 'Unggah'}
                      </button>

                      {formData.image && (
                        <button
                          type="button"
                          onClick={() => setFormData({ ...formData, image: '' })}
                          className="w-8 h-8 rounded-xl bg-white hover:bg-red-50 border border-[#E5E5E5] hover:border-red-200 text-[#52525B] hover:text-red-600 flex items-center justify-center cursor-pointer transition-colors"
                          title="Hapus foto"
                        >
                          <Trash2 size={13} />
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* Nama & Harga Jual */}
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                  <div className="sm:col-span-7">
                    <label className="block text-xs font-bold text-[#141414] mb-1.5">
                      {isRetailMode ? 'Nama Produk' : 'Nama Menu'}{' '}
                      <span className="text-red-600">*</span>
                    </label>
                    <input
                      type="text"
                      placeholder={
                        isRetailMode ? 'Contoh: Air Mineral 600ml' : 'Contoh: Es Kopi Susu Aren'
                      }
                      value={formData.name}
                      onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                      className="w-full bg-[#FAFAFA] border border-[#E5E5E5] rounded-xl px-3.5 py-2.5 text-sm font-bold text-[#141414] placeholder-zinc-400 focus:outline-none focus:bg-white focus:border-[#F59E0B] focus:ring-2 focus:ring-[#F59E0B]/20 transition-all"
                      required
                    />
                  </div>

                  <div className="sm:col-span-5">
                    <label className="block text-xs font-bold text-[#141414] mb-1.5">
                      Harga Jual <span className="text-red-600">*</span>
                    </label>
                    <div className="relative">
                      <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-extrabold text-[#52525B]">
                        Rp
                      </span>
                      <input
                        type="number"
                        inputMode="numeric"
                        min="0"
                        placeholder="20000"
                        value={formData.price}
                        onChange={(e) => setFormData({ ...formData, price: e.target.value })}
                        className="w-full bg-[#FAFAFA] border border-[#E5E5E5] rounded-xl pl-10 pr-3.5 py-2.5 text-sm font-bold text-[#141414] placeholder-zinc-400 focus:outline-none focus:bg-white focus:border-[#F59E0B] focus:ring-2 focus:ring-[#F59E0B]/20 transition-all font-mono tabular-nums"
                        required
                      />
                    </div>
                  </div>
                </div>

                {/* Kategori Interaktif (Chip Pilihan Cepat) */}
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <label className="block text-xs font-bold text-[#141414]">
                      Kategori
                    </label>
                    {!isStarter && (
                      <button
                        type="button"
                        onClick={() => setIsAddingCategory((prev) => !prev)}
                        className="text-[11px] font-extrabold text-[#B45309] hover:text-[#141414] inline-flex items-center gap-1 cursor-pointer transition-colors"
                      >
                        <Plus size={12} /> {isAddingCategory ? 'Tutup' : 'Kategori Baru'}
                      </button>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {categoryOptions.map((cat) => {
                      const active = selectedCategoryValue === cat;
                      return (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => setFormData({ ...formData, category: cat })}
                          className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                            active
                              ? 'bg-[#141414] border-[#141414] text-[#F59E0B]'
                              : 'bg-[#FAFAFA] border-[#E5E5E5] text-[#52525B] hover:border-zinc-300 hover:text-[#141414]'
                          }`}
                        >
                          {cat}
                        </button>
                      );
                    })}
                  </div>

                  {!isStarter && isAddingCategory && (
                    <div className="mt-2.5 flex items-center gap-2">
                      <input
                        type="text"
                        placeholder="Nama kategori baru (mis. Minuman Dingin, Camilan)"
                        value={customCategoryName}
                        onChange={(e) => setCustomCategoryName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleConfirmCustomCategory();
                          }
                        }}
                        className="flex-1 bg-white border border-zinc-300 rounded-xl px-3 py-2 text-xs font-bold text-[#141414] placeholder-zinc-400 focus:outline-none focus:border-[#F59E0B]"
                      />
                      <button
                        type="button"
                        onClick={handleConfirmCustomCategory}
                        className="px-3.5 py-2 rounded-xl bg-[#F59E0B] hover:bg-[#D97706] text-[#141414] text-xs font-extrabold cursor-pointer shrink-0"
                      >
                        Pakai
                      </button>
                    </div>
                  )}
                </div>

                {/* Harga Khusus per Cabang (Enterprise) */}
                {subscriptionPlan === 'enterprise' && outletLocations.length > 0 && (
                  <div className="space-y-2 pt-3 border-t border-zinc-100">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-extrabold text-[#141414]">
                        Harga Khusus per Cabang (Opsional)
                      </span>
                      <span className="text-[10px] font-medium text-[#52525B]">
                        Kosongkan agar ikuti harga utama
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {outletLocations.map((loc) => (
                        <div key={loc.id}>
                          <label className="block text-[11px] font-bold text-[#52525B] mb-1 truncate">
                            {loc.name}
                          </label>
                          <input
                            type="number"
                            inputMode="numeric"
                            min="0"
                            placeholder={`Ikuti Rp ${Number(formData.price || 0).toLocaleString('id-ID')}`}
                            value={formData.branchPrices?.[loc.id] ?? ''}
                            onChange={(e) =>
                              setFormData({
                                ...formData,
                                branchPrices: {
                                  ...(formData.branchPrices || {}),
                                  [loc.id]: e.target.value
                                }
                              })
                            }
                            className="w-full bg-[#FAFAFA] border border-[#E5E5E5] rounded-xl px-3 py-2 text-xs font-mono font-bold text-[#141414] focus:outline-none focus:bg-white focus:border-[#F59E0B] tabular-nums"
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Bagian 2: Stok Ritel ATAU Resep Bahan F&B */}
              <div className="space-y-4 pt-5 border-t border-[#E5E5E5]">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="w-5 h-5 rounded-full bg-[#141414] text-[#F59E0B] font-mono text-[10px] font-extrabold flex items-center justify-center">
                      2
                    </span>
                    <h4 className="text-xs font-extrabold uppercase tracking-wider text-[#141414]">
                      {isRetailMode
                        ? 'Stok & Harga Beli Produk'
                        : isStarter
                        ? 'Kuota Porsi Tersedia'
                        : 'Bahan & Takaran Resep'}
                    </h4>
                  </div>

                  {!isRetailMode && !isStarter && (
                    <button
                      type="button"
                      onClick={handleAddRecipeRow}
                      className="bg-[#FEF3C7] hover:bg-[#F59E0B] text-[#92400E] hover:text-[#141414] border border-[#FDE68A] px-3 py-1.5 rounded-xl text-[11px] font-extrabold inline-flex items-center gap-1 transition-colors cursor-pointer"
                    >
                      <Plus size={13} /> Tambah Bahan
                    </button>
                  )}
                </div>

                {isRetailMode ? (
                  <div className="space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-[11px] font-bold text-[#52525B] mb-1">
                          Kode / Barcode
                        </label>
                        <input
                          type="text"
                          placeholder="PRD-001"
                          value={formData.sku || ''}
                          onChange={(e) => setFormData({ ...formData, sku: e.target.value })}
                          className="w-full bg-[#FAFAFA] border border-[#E5E5E5] rounded-xl px-3 py-2 text-xs font-mono font-bold text-[#141414] focus:outline-none focus:bg-white focus:border-[#F59E0B]"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-[#52525B] mb-1">
                          Varian (Ukuran / Rasa)
                        </label>
                        <input
                          type="text"
                          placeholder="Contoh: 500ml / Hitam"
                          value={formData.variantLabel || ''}
                          onChange={(e) => setFormData({ ...formData, variantLabel: e.target.value })}
                          className="w-full bg-[#FAFAFA] border border-[#E5E5E5] rounded-xl px-3 py-2 text-xs font-bold text-[#141414] focus:outline-none focus:bg-white focus:border-[#F59E0B]"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-[#52525B] mb-1">
                          Satuan
                        </label>
                        <select
                          value={formData.unit || 'pcs'}
                          onChange={(e) => setFormData({ ...formData, unit: e.target.value })}
                          className="w-full bg-[#FAFAFA] border border-[#E5E5E5] rounded-xl px-3 py-2 text-xs font-bold text-[#141414] focus:outline-none focus:bg-white focus:border-[#F59E0B]"
                        >
                          <option value="pcs">pcs</option>
                          <option value="botol">botol</option>
                          <option value="pack">pack</option>
                          <option value="box">box</option>
                          <option value="kg">kg</option>
                          <option value="liter">liter</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-[11px] font-bold text-[#52525B] mb-1">
                          Stok Saat Ini <span className="text-red-600">*</span>
                        </label>
                        <input
                          type="number"
                          inputMode="decimal"
                          step="any"
                          min="0"
                          required
                          placeholder="50"
                          value={formData.stock ?? ''}
                          onChange={(e) => setFormData({ ...formData, stock: e.target.value })}
                          className="w-full bg-[#FAFAFA] border border-[#E5E5E5] rounded-xl px-3 py-2 text-xs font-mono font-bold text-[#141414] focus:outline-none focus:bg-white focus:border-[#F59E0B] tabular-nums"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-[#52525B] mb-1">
                          Batas Peringatan
                        </label>
                        <input
                          type="number"
                          inputMode="decimal"
                          step="any"
                          min="0"
                          placeholder="5"
                          value={formData.minLimit ?? 5}
                          onChange={(e) => setFormData({ ...formData, minLimit: e.target.value })}
                          className="w-full bg-[#FAFAFA] border border-[#E5E5E5] rounded-xl px-3 py-2 text-xs font-mono font-bold text-[#141414] focus:outline-none focus:bg-white focus:border-[#F59E0B] tabular-nums"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-[#52525B] mb-1">
                          Harga Beli / Modal <span className="text-red-600">*</span>
                        </label>
                        <input
                          type="number"
                          inputMode="numeric"
                          step="any"
                          min="0"
                          required
                          placeholder="12000"
                          value={formData.purchasePrice ?? ''}
                          onChange={(e) => setFormData({ ...formData, purchasePrice: e.target.value })}
                          className="w-full bg-[#FAFAFA] border border-[#E5E5E5] rounded-xl px-3 py-2 text-xs font-mono font-bold text-[#141414] focus:outline-none focus:bg-white focus:border-[#F59E0B] tabular-nums"
                        />
                      </div>
                    </div>

                    {editingProduct &&
                      Number(formData.purchasePrice || 0) !== Number(editingProduct.purchasePrice || 0) && (
                        <div className="bg-[#FFFBEB] border border-[#FDE68A] rounded-xl p-3 space-y-1.5">
                          <label className="block text-[11px] font-bold text-[#92400E]">
                            Catatan Perubahan Harga Beli
                          </label>
                          <input
                            type="text"
                            placeholder="Contoh: Harga grosir pemasok naik bulan ini"
                            value={formData.priceChangeNote || ''}
                            onChange={(e) =>
                              setFormData({ ...formData, priceChangeNote: e.target.value })
                            }
                            className="w-full bg-white border border-[#FDE68A] rounded-xl px-3 py-2 text-xs font-semibold text-[#141414] focus:outline-none focus:border-[#F59E0B]"
                          />
                        </div>
                      )}
                  </div>
                ) : isStarter ? (
                  <div className="space-y-4">
                    <div className="bg-[#FAFAFA] border border-[#E5E5E5] rounded-2xl p-4 space-y-3">
                      <p className="text-xs text-[#52525B] font-medium leading-relaxed">
                        Masukkan perkiraan jumlah porsi yang siap dijual. Jumlah ini akan otomatis berkurang setiap ada transaksi di kasir.
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-bold text-[#141414] mb-1">
                            Porsi Tersedia <span className="text-red-600">*</span>
                          </label>
                          <input
                            type="number"
                            inputMode="numeric"
                            min="0"
                            step="1"
                            required
                            placeholder="Contoh: 20"
                            value={formData.stock ?? ''}
                            onChange={(e) => setFormData({ ...formData, stock: e.target.value })}
                            className="w-full bg-white border border-[#E5E5E5] rounded-xl px-3.5 py-2.5 text-sm font-mono font-bold text-[#141414] focus:outline-none focus:border-[#F59E0B] tabular-nums"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-bold text-[#141414] mb-1">
                            Ingatkan Jika Sisa Kurang Dari
                          </label>
                          <input
                            type="number"
                            inputMode="numeric"
                            min="0"
                            step="1"
                            placeholder="Contoh: 3"
                            value={formData.minLimit ?? 3}
                            onChange={(e) => setFormData({ ...formData, minLimit: e.target.value })}
                            className="w-full bg-white border border-[#E5E5E5] rounded-xl px-3.5 py-2.5 text-sm font-mono font-bold text-[#141414] focus:outline-none focus:border-[#F59E0B] tabular-nums"
                          />
                        </div>
                      </div>
                    </div>

                    <div className="bg-[#FFFBEB] border border-[#FDE68A] rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="space-y-1">
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold text-[#B45309] bg-white px-2 py-0.5 rounded-full border border-[#FDE68A]">
                          <Lock size={10} /> Paket Pro &amp; Enterprise
                        </span>
                        <p className="text-xs font-extrabold text-[#141414]">
                          Ingin potong stok bahan baku otomatis per takaran resep?
                        </p>
                      </div>
                      {onUpgradePlan && (
                        <button
                          type="button"
                          onClick={() => onUpgradePlan('pro')}
                          className="px-3.5 py-2 rounded-xl bg-[#141414] hover:bg-zinc-800 text-[#F59E0B] text-xs font-bold shrink-0 cursor-pointer"
                        >
                          Aktifkan Pro
                        </button>
                      )}
                    </div>
                  </div>
                ) : ingredients.length === 0 ? (
                  <div className="bg-[#FFFBEB] border border-[#FDE68A] rounded-2xl p-4 text-xs text-[#92400E] space-y-1">
                    <p className="font-extrabold">Belum ada bahan baku di gudang</p>
                    <p className="font-medium leading-relaxed">
                      Tambahkan bahan baku terlebih dahulu di menu <strong>Stok Bahan Gudang</strong> agar Anda bisa memilih bahan resep di sini.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {formData.recipe.map((rc, index) => {
                      const matchedIng = rc.name ? findMatchingIngredient(rc, ingredients) : null;
                      const rowCost =
                        matchedIng && Number(rc.qty) > 0
                          ? Math.round(calculateRecipeItemCost(rc, matchedIng))
                          : 0;

                      return (
                        <div
                          key={index}
                          className="bg-[#FAFAFA] border border-[#E5E5E5] rounded-xl p-2.5 space-y-2"
                        >
                          <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                            <select
                              value={rc.name}
                              onChange={(e) => handleRecipeChange(index, 'name', e.target.value)}
                              className="flex-1 bg-white border border-[#E5E5E5] rounded-lg px-3 py-2 text-xs font-bold text-[#141414] focus:outline-none focus:border-[#F59E0B] cursor-pointer min-w-0"
                              required={!isStarter}
                            >
                              <option value="" disabled>
                                Pilih bahan dari gudang...
                              </option>
                              {ingredients.map((ing) => {
                                const ingName = (ing.name || '').split(' | ')[0];
                                return (
                                  <option key={ing.id} value={ing.name}>
                                    {ingName} (Sisa {ing.stock} {ing.unit})
                                  </option>
                                );
                              })}
                            </select>

                            <div className="flex items-center gap-1.5 shrink-0">
                              <input
                                type="number"
                                inputMode="decimal"
                                step="any"
                                min="0"
                                placeholder="Takaran"
                                value={rc.qty}
                                onChange={(e) => handleRecipeChange(index, 'qty', e.target.value)}
                                className="w-20 bg-white border border-[#E5E5E5] rounded-lg px-2.5 py-2 text-xs font-mono font-bold text-[#141414] text-right placeholder-zinc-400 focus:outline-none focus:border-[#F59E0B] tabular-nums"
                                required={!isStarter}
                              />
                              <select
                                value={rc.unit}
                                onChange={(e) => handleRecipeChange(index, 'unit', e.target.value)}
                                className="w-20 bg-white border border-[#E5E5E5] rounded-lg px-2 py-2 text-xs font-bold text-[#141414] focus:outline-none focus:border-[#F59E0B] cursor-pointer"
                                required={!isStarter}
                              >
                                <option value="gram">gram</option>
                                <option value="kg">kg</option>
                                <option value="ml">ml</option>
                                <option value="liter">liter</option>
                                <option value="pcs">pcs</option>
                                <option value="pack">pack</option>
                                <option value="botol">botol</option>
                                <option value="kaleng">kaleng</option>
                              </select>

                              {formData.recipe.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() => handleRemoveRecipeRow(index)}
                                  className="w-8 h-8 rounded-lg bg-white hover:bg-red-50 text-zinc-400 hover:text-red-600 border border-[#E5E5E5] hover:border-red-200 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                                  title="Hapus baris bahan"
                                >
                                  <Trash2 size={13} />
                                </button>
                              )}
                            </div>
                          </div>

                          {matchedIng && (
                            <div className="flex items-center justify-between text-[10px] text-[#52525B] px-1">
                              <span>
                                Harga bahan: Rp{' '}
                                {Number(
                                  matchedIng.currentMarketPrice ?? matchedIng.unitPrice ?? 0
                                ).toLocaleString('id-ID')}
                                /{matchedIng.unit}
                              </span>
                              <span className="font-mono font-bold text-[#141414] tabular-nums">
                                Biaya: Rp {rowCost.toLocaleString('id-ID')}
                              </span>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* KOLOM KANAN: Pratinjau & Perkiraan Keuntungan Real-Time */}
            <div className="lg:col-span-5 p-5 sm:p-6 bg-[#FAFAFA] border-t lg:border-t-0 lg:border-l border-[#E5E5E5] space-y-5">
              {/* Pratinjau Tampilan di Kasir */}
              <div className="space-y-2">
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#52525B] block">
                  Pratinjau di Kasir
                </span>
                <div className="bg-white border border-[#E5E5E5] rounded-2xl overflow-hidden shadow-sm">
                  <div className="relative h-28 bg-zinc-100">
                    <img
                      src={previewImg}
                      alt={formData.name || 'Pratinjau Menu'}
                      onError={(e) => {
                        e.currentTarget.onerror = null;
                        e.currentTarget.src = getProductFallbackImage(
                          formData.name || 'Menu',
                          selectedCategoryValue
                        );
                      }}
                      className="w-full h-full object-cover"
                    />
                    <span className="absolute top-2.5 left-2.5 bg-white/95 border border-[#E5E5E5] text-[#141414] px-2.5 py-0.5 rounded-full text-[10px] font-bold">
                      {selectedCategoryValue}
                    </span>
                  </div>
                  <div className="p-3 flex items-center justify-between gap-2">
                    <span className="text-sm font-extrabold text-[#141414] truncate">
                      {formData.name?.trim() || (isRetailMode ? 'Nama Produk Baru' : 'Nama Menu Baru')}
                    </span>
                    <span className="font-mono text-sm font-extrabold text-[#141414] shrink-0 tabular-nums">
                      Rp {Number(formData.price || 0).toLocaleString('id-ID')}
                    </span>
                  </div>
                </div>
              </div>

              {/* Perkiraan Modal & Keuntungan (Non-Starter) */}
              {!isStarter && (
                <div className="bg-white border border-[#E5E5E5] rounded-2xl p-4 space-y-3.5 shadow-sm">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-extrabold text-[#141414]">
                      Perkiraan Keuntungan
                    </span>
                    <span
                      className={`font-mono text-[10px] font-extrabold px-2.5 py-0.5 rounded-full border tabular-nums ${liveCogs.status.badgeClass}`}
                    >
                      {liveCogs.status.label} ({liveCogs.grossMarginPct}%)
                    </span>
                  </div>

                  {/* Bar Persentase Untung */}
                  <div className="h-2 bg-zinc-100 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${marginBarColor}`}
                      style={{ width: `${marginBarWidth}%` }}
                    />
                  </div>

                  <div className="space-y-2 text-xs pt-1">
                    <div className="flex items-center justify-between">
                      <span className="text-[#52525B] font-medium">Harga Jual</span>
                      <span className="font-mono font-bold text-[#141414] tabular-nums">
                        Rp {Number(formData.price || 0).toLocaleString('id-ID')}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-[#52525B] font-medium">
                        {isRetailMode ? 'Harga Beli / Modal' : 'Total Modal Bahan'}
                      </span>
                      <span className="font-mono font-bold text-[#141414] tabular-nums">
                        Rp {liveCogs.cogs.toLocaleString('id-ID')}
                      </span>
                    </div>
                    <div className="flex items-center justify-between pt-2 border-t border-zinc-100">
                      <span className="font-extrabold text-[#141414]">
                        Untung per {isRetailMode ? formData.unit || 'unit' : 'Porsi'}
                      </span>
                      <span
                        className={`font-mono text-base font-extrabold tabular-nums ${liveCogs.status.textClass}`}
                      >
                        Rp {liveCogs.grossProfit.toLocaleString('id-ID')}
                      </span>
                    </div>
                  </div>

                  {showPriceSuggestion && (
                    <div className="bg-[#FFFBEB] border border-[#FDE68A] rounded-xl p-3 space-y-2">
                      <p className="text-[11px] font-bold text-[#92400E] flex items-center gap-1.5">
                        <TrendingUp size={13} className="text-[#D97706] shrink-0" />
                        Saran harga jual agar untung lebih sehat:
                      </p>
                      <button
                        type="button"
                        onClick={() => setFormData({ ...formData, price: String(suggestedPrice) })}
                        className="w-full py-2 px-3 rounded-lg bg-[#141414] hover:bg-zinc-800 text-[#F59E0B] text-xs font-extrabold cursor-pointer transition-colors tabular-nums"
                      >
                        Pakai Harga Rp {suggestedPrice.toLocaleString('id-ID')}
                      </button>
                    </div>
                  )}

                  {liveCogs.missingPriceIngredients.length > 0 && (
                    <p className="text-[11px] font-semibold text-[#B45309] bg-[#FFFBEB] border border-[#FDE68A] rounded-xl p-2.5 flex items-start gap-1.5 leading-snug">
                      <AlertTriangle size={13} className="shrink-0 mt-0.5" />
                      <span>
                        Harga beli untuk <strong>{liveCogs.missingPriceIngredients.join(', ')}</strong> belum diisi di Stok Gudang.
                      </span>
                    </p>
                  )}
                </div>
              )}

              {/* Ringkasan Bahan di Kanan */}
              {!isStarter && !isRetailMode && liveCogs.breakdown.length > 0 && (
                <div className="bg-white border border-[#E5E5E5] rounded-2xl p-4 space-y-2">
                  <span className="text-[11px] font-extrabold text-[#141414] flex items-center gap-1.5">
                    <Layers size={13} className="text-[#D97706]" />
                    Rincian Biaya Resep
                  </span>
                  <div className="space-y-1.5">
                    {liveCogs.breakdown.map((b, idx) => (
                      <div
                        key={idx}
                        className="flex items-center justify-between text-[11px] text-[#52525B]"
                      >
                        <span className="truncate pr-2">
                          {b.name} ({b.qty} {b.unit})
                        </span>
                        <span className="font-mono font-bold text-[#141414] shrink-0 tabular-nums">
                          {b.unitPrice > 0 ? `Rp ${b.cost.toLocaleString('id-ID')}` : 'Rp 0'}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Footer Modal */}
          <div className="px-6 py-4 bg-white border-t border-[#E5E5E5] flex items-center justify-end gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2.5 min-h-[42px] rounded-xl bg-[#FAFAFA] border border-[#E5E5E5] hover:bg-zinc-100 text-xs font-bold text-[#52525B] transition-colors cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              className="px-6 py-2.5 min-h-[42px] rounded-xl bg-[#F59E0B] hover:bg-[#D97706] text-[#141414] text-xs font-extrabold shadow-sm inline-flex items-center gap-2 transition-all cursor-pointer active:scale-[0.99]"
            >
              <Check size={15} />
              {editingProduct
                ? 'Simpan Perubahan'
                : isRetailMode
                ? 'Simpan Produk'
                : 'Simpan Menu Baru'}
            </button>
          </div>
        </form>
      </motion.div>
    </div>
  );
}
