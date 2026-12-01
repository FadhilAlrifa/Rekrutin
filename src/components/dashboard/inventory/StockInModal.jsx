import { useMemo } from 'react';
import { motion } from 'framer-motion';
import { X, ArrowDownToLine, Calendar, Package, Check, AlertTriangle, Trash2 } from 'lucide-react';
import { summarizeIngredientBatches } from '../../../utils/fefoBatchEngine';

const UNIT_PRESETS = ['gram', 'ml', 'pcs', 'kg', 'liter', 'pack'];

export default function StockInModal({
  isOpen,
  onClose,
  onSubmit,
  stockInData,
  setStockInData,
  ingredients = [],
  isExistingTarget = false
}) {
  const suggestionItems = useMemo(() => {
    const seen = new Set();
    return (ingredients || [])
      .map((ing) => {
        const parts = (ing?.name || '').split(' | ');
        const baseName = (parts[0] || '').trim();
        const category = (parts[1] || 'Bahan Minuman').trim();
        return {
          id: ing.id,
          baseName,
          category,
          unit: ing.unit || 'pcs',
          minLimit: ing.minLimit ?? 5,
          marketPrice: Number(ing.currentMarketPrice ?? ing.unitPrice ?? 0),
          raw: ing
        };
      })
      .filter((item) => {
        const key = item.baseName.toLowerCase();
        if (!key || seen.has(key)) return false;
        seen.add(key);
        return true;
      });
  }, [ingredients]);

  const matchedIngredient = useMemo(() => {
    const typed = (stockInData?.name || '').trim().toLowerCase();
    if (!typed) return null;
    const found = suggestionItems.find((item) => item.baseName.toLowerCase() === typed);
    return found ? found.raw : null;
  }, [stockInData?.name, suggestionItems]);

  const matchedBatchSummary = useMemo(() => {
    if (!matchedIngredient) return null;
    return summarizeIngredientBatches(matchedIngredient);
  }, [matchedIngredient]);

  if (!isOpen) return null;

  const handleNameChange = (nextName) => {
    const trimmedLower = nextName.trim().toLowerCase();
    const matched = suggestionItems.find((item) => item.baseName.toLowerCase() === trimmedLower);
    if (matched) {
      setStockInData((prev) => ({
        ...prev,
        name: nextName,
        category: matched.category || prev.category,
        unit: matched.unit || prev.unit,
        minLimit: String(matched.minLimit ?? prev.minLimit ?? 5),
        unitPrice:
          prev.unitPrice !== '' && prev.unitPrice !== undefined
            ? prev.unitPrice
            : matched.marketPrice > 0
            ? String(matched.marketPrice)
            : '',
        marketPrice:
          prev.marketPrice !== '' && prev.marketPrice !== undefined
            ? prev.marketPrice
            : matched.marketPrice > 0
            ? String(matched.marketPrice)
            : ''
      }));
    } else {
      setStockInData((prev) => ({
        ...prev,
        name: nextName,
        disposeExpiredOnRestock: false
      }));
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
      {/* Backdrop */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.22 }}
        onClick={onClose}
        className="fixed inset-0 bg-zinc-950/50 backdrop-blur-sm cursor-pointer"
      />

      {/* Modal Container (Bottom Sheet di mobile, centered dialog di desktop) */}
      <motion.div
        initial={{ opacity: 0, y: 24, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 24, scale: 0.98 }}
        transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
        className="relative w-full max-w-lg bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl border border-[#E5E5E5] z-10 flex flex-col max-h-[92dvh] overflow-hidden"
      >
        {/* Drag Handle Mobile */}
        <div className="sm:hidden flex justify-center pt-2.5 pb-1 bg-white shrink-0">
          <div className="w-10 h-1 rounded-full bg-zinc-300" />
        </div>

        {/* Header Modal Tetap */}
        <div className="flex items-center justify-between px-4 sm:px-6 py-3.5 sm:py-5 border-b border-zinc-100 bg-white shrink-0 gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-2xl bg-[#FEF3C7] border border-[#FDE68A] text-[#B45309] flex items-center justify-center shrink-0">
              <ArrowDownToLine size={19} />
            </div>
            <div className="min-w-0">
              <h3 className="font-extrabold text-[#141414] text-base sm:text-lg tracking-tight truncate">
                {isExistingTarget ? 'Tambah Batch Barang Masuk' : 'Catat Barang Masuk'}
              </h3>
              <p className="text-[11px] sm:text-xs font-medium text-[#52525B] mt-0.5 truncate">
                {isExistingTarget
                  ? 'Catat restock batch baru untuk bahan gudang terpilih.'
                  : 'Tambahkan bahan baku baru atau catat stok & harga beli gudang.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal barang masuk"
            className="w-10 h-10 sm:w-9 sm:h-9 rounded-full bg-[#FAFAFA] hover:bg-zinc-200 border border-[#E5E5E5] text-[#52525B] hover:text-[#141414] flex items-center justify-center transition-colors cursor-pointer shrink-0"
          >
            <X size={18} />
          </button>
        </div>

        {/* Form Body */}
        <form id="stockInForm" onSubmit={onSubmit} className="flex flex-col flex-1 min-h-0 overflow-hidden">
          <div className="overflow-y-auto px-4 sm:px-6 pt-4 pb-8 space-y-5 flex-1">
            {/* Bagian 1: Informasi Bahan Baku */}
            <div className="space-y-4">
              <div className="flex items-center gap-2">
                <Package size={14} className="text-[#D97706] shrink-0" />
                <span className="font-mono text-[10px] font-bold text-[#52525B] uppercase tracking-wider">
                  Informasi Bahan Baku &amp; Harga Beli
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 sm:gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-bold text-[#52525B] mb-1.5">
                    Nama Barang Gudang
                  </label>
                  <input
                    type="text"
                    list="existing-ingredients-list"
                    placeholder="Contoh: Biji Kopi Arabika"
                    value={stockInData.name}
                    onChange={(e) => handleNameChange(e.target.value)}
                    className="w-full min-h-[44px] bg-[#FAFAFA] border border-[#E5E5E5] rounded-xl px-4 py-2.5 text-sm font-bold text-[#141414] placeholder-zinc-400 focus:outline-none focus:bg-white focus:border-[#F59E0B] focus:ring-2 focus:ring-[#F59E0B]/20 transition-all"
                    required
                    autoFocus={!isExistingTarget}
                  />
                  <datalist id="existing-ingredients-list">
                    {suggestionItems.map((item) => (
                      <option key={item.id} value={item.baseName}>
                        {item.category} ({item.unit})
                      </option>
                    ))}
                  </datalist>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-bold text-[#52525B] mb-1.5">
                    Kategori Bahan
                  </label>
                  <select
                    value={stockInData.category || 'Bahan Minuman'}
                    onChange={(e) => setStockInData({ ...stockInData, category: e.target.value })}
                    className="w-full min-h-[44px] bg-[#FAFAFA] border border-[#E5E5E5] rounded-xl px-4 py-2.5 text-sm font-bold text-[#141414] focus:outline-none focus:bg-white focus:border-[#F59E0B] focus:ring-2 focus:ring-[#F59E0B]/20 transition-all cursor-pointer"
                  >
                    <option value="Bahan Minuman">Bahan Minuman</option>
                    <option value="Bahan Makanan">Bahan Makanan</option>
                    <option value="Bahan Bakery">Bahan Bakery</option>
                    <option value="Bahan Pelengkap">Bahan Pelengkap</option>
                    <option value="Lainnya">Lainnya</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-[#52525B] mb-1.5">
                    Jumlah Masuk
                  </label>
                  <input
                    type="number"
                    inputMode="decimal"
                    step="any"
                    min="0"
                    placeholder="0"
                    value={stockInData.addedQty}
                    onChange={(e) => setStockInData({ ...stockInData, addedQty: e.target.value })}
                    className="w-full min-h-[44px] bg-[#FAFAFA] border border-[#E5E5E5] rounded-xl px-4 py-2.5 text-sm font-bold text-[#141414] placeholder-zinc-400 focus:outline-none focus:bg-white focus:border-[#F59E0B] focus:ring-2 focus:ring-[#F59E0B]/20 transition-all font-mono tabular-nums"
                    required
                    autoFocus={isExistingTarget}
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-[#52525B] mb-1.5">
                    Satuan
                  </label>
                  <input
                    type="text"
                    placeholder="gram / ml / pcs / kg"
                    value={stockInData.unit}
                    onChange={(e) => setStockInData({ ...stockInData, unit: e.target.value })}
                    className="w-full min-h-[44px] bg-[#FAFAFA] border border-[#E5E5E5] rounded-xl px-4 py-2.5 text-sm font-bold text-[#141414] placeholder-zinc-400 focus:outline-none focus:bg-white focus:border-[#F59E0B] focus:ring-2 focus:ring-[#F59E0B]/20 transition-all"
                    required
                  />
                </div>

                {/* Quick-Select Chips Satuan */}
                <div className="sm:col-span-2">
                  <span className="block font-mono text-[10px] font-bold uppercase tracking-wider text-[#52525B] mb-1.5">
                    Pilih Cepat Satuan
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {UNIT_PRESETS.map((u) => {
                      const active = String(stockInData.unit || '').trim().toLowerCase() === u;
                      return (
                        <button
                          key={u}
                          type="button"
                          onClick={() => setStockInData({ ...stockInData, unit: u })}
                          className={`min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                            active
                              ? 'bg-[#141414] text-[#F59E0B] border-[#141414]'
                              : 'bg-[#FAFAFA] text-[#52525B] border-[#E5E5E5] hover:border-zinc-300 hover:text-[#141414]'
                          }`}
                        >
                          {u}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-[#52525B] mb-1.5">
                    Harga Beli Awal / Batch (Rp / {stockInData.unit || 'satuan'})
                  </label>
                  <input
                    type="number"
                    inputMode="numeric"
                    step="any"
                    min="0"
                    placeholder="Contoh: 185000"
                    value={stockInData.unitPrice ?? ''}
                    onChange={(e) => setStockInData({ ...stockInData, unitPrice: e.target.value })}
                    className="w-full min-h-[44px] bg-[#FAFAFA] border border-[#E5E5E5] rounded-xl px-4 py-2.5 text-sm font-bold text-[#141414] placeholder-zinc-400 focus:outline-none focus:bg-white focus:border-[#F59E0B] focus:ring-2 focus:ring-[#F59E0B]/20 transition-all font-mono tabular-nums"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-[#52525B] mb-1.5">
                    Harga Pasar Terbaru (Opsional)
                  </label>
                  <input
                    type="number"
                    inputMode="numeric"
                    step="any"
                    min="0"
                    placeholder="Default = Harga Beli Awal"
                    value={stockInData.marketPrice ?? ''}
                    onChange={(e) => setStockInData({ ...stockInData, marketPrice: e.target.value })}
                    className="w-full min-h-[44px] bg-[#FAFAFA] border border-[#E5E5E5] rounded-xl px-4 py-2.5 text-sm font-bold text-[#141414] placeholder-zinc-400 focus:outline-none focus:bg-white focus:border-[#F59E0B] focus:ring-2 focus:ring-[#F59E0B]/20 transition-all font-mono tabular-nums"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-bold text-[#52525B] mb-1.5">
                    Buffer Minimum (Alert)
                  </label>
                  <input
                    type="number"
                    inputMode="decimal"
                    step="any"
                    min="0"
                    placeholder="5"
                    value={stockInData.minLimit}
                    onChange={(e) => setStockInData({ ...stockInData, minLimit: e.target.value })}
                    className="w-full min-h-[44px] bg-[#FAFAFA] border border-[#E5E5E5] rounded-xl px-4 py-2.5 text-sm font-bold text-[#141414] placeholder-zinc-400 focus:outline-none focus:bg-white focus:border-[#F59E0B] focus:ring-2 focus:ring-[#F59E0B]/20 transition-all font-mono tabular-nums"
                  />
                </div>
              </div>
            </div>

            {/* Bagian 2: Tanggal & Kedaluwarsa (FEFO) */}
            <div className="space-y-4 pt-3 border-t border-zinc-100">
              <div className="flex items-center gap-2">
                <Calendar size={14} className="text-[#D97706] shrink-0" />
                <span className="font-mono text-[10px] font-bold text-[#52525B] uppercase tracking-wider">
                  Tanggal &amp; Kedaluwarsa (Batch FEFO)
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 sm:gap-4">
                <div>
                  <label className="block text-[11px] font-bold text-[#52525B] mb-1.5">
                    Tanggal Masuk
                  </label>
                  <input
                    type="date"
                    value={stockInData.entryDate}
                    onChange={(e) => setStockInData({ ...stockInData, entryDate: e.target.value })}
                    className="w-full min-h-[44px] bg-[#FAFAFA] border border-[#E5E5E5] rounded-xl px-4 py-2.5 text-xs font-bold text-[#141414] font-mono tabular-nums focus:outline-none focus:bg-white focus:border-[#F59E0B] focus:ring-2 focus:ring-[#F59E0B]/20 transition-all cursor-pointer"
                    required
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-[#52525B] mb-1.5">
                    Tanggal Kedaluwarsa
                  </label>
                  <input
                    type="date"
                    value={stockInData.newExpiryDate}
                    onChange={(e) => setStockInData({ ...stockInData, newExpiryDate: e.target.value })}
                    className="w-full min-h-[44px] bg-[#FAFAFA] border border-[#E5E5E5] rounded-xl px-4 py-2.5 text-xs font-bold text-[#141414] font-mono tabular-nums focus:outline-none focus:bg-white focus:border-[#F59E0B] focus:ring-2 focus:ring-[#F59E0B]/20 transition-all cursor-pointer"
                  />
                </div>
              </div>

              {matchedBatchSummary && matchedBatchSummary.expiredBatchCount > 0 && (
                <div className="rounded-2xl border border-red-200 bg-red-50/70 p-3.5 space-y-2.5">
                  <div className="flex items-start gap-2.5">
                    <AlertTriangle size={16} className="text-red-600 shrink-0 mt-0.5" />
                    <div className="min-w-0 space-y-0.5">
                      <p className="text-xs font-extrabold text-red-700">
                        Ditemukan {matchedBatchSummary.expiredBatchCount} Batch Kedaluwarsa ({matchedBatchSummary.expiredStock}{' '}
                        {matchedIngredient?.unit || stockInData.unit})
                      </p>
                      <p className="text-[11px] font-medium text-red-700/90 leading-relaxed">
                        Smart Restock: Centang opsi di bawah untuk langsung menarik batch expired ke{' '}
                        <strong>Waste Loss</strong> &amp; Audit Trail agar stok baru langsung bersih menjadi 1 Batch Aman. Jika tidak dicentang, stok disimpan terpisah sebagai Multi-Batch FEFO.
                      </p>
                    </div>
                  </div>

                  <label className="flex items-center gap-2.5 bg-white border border-red-200 rounded-xl px-3 py-2.5 cursor-pointer hover:bg-red-50/40 transition-colors">
                    <input
                      type="checkbox"
                      checked={Boolean(stockInData.disposeExpiredOnRestock)}
                      onChange={(e) =>
                        setStockInData({
                          ...stockInData,
                          disposeExpiredOnRestock: e.target.checked
                        })
                      }
                      className="w-4 h-4 accent-red-600 rounded cursor-pointer shrink-0"
                    />
                    <span className="text-[11px] font-extrabold text-[#141414] inline-flex items-center gap-1.5">
                      <Trash2 size={12} className="text-red-600 shrink-0" />
                      Sekalian tarik &amp; buang {matchedBatchSummary.expiredBatchCount} batch expired ({matchedBatchSummary.expiredStock}{' '}
                      {matchedIngredient?.unit || stockInData.unit}) ke Waste Loss
                    </span>
                  </label>
                </div>
              )}

              <p className="text-[11px] font-medium text-[#52525B] leading-relaxed bg-[#FAFAFA] border border-[#E5E5E5] rounded-xl p-3">
                Untuk item baru, Harga Pasar Terbaru default mengikuti Harga Beli Awal bila dikosongkan. Untuk restock barang lama dengan tanggal kedaluwarsa berbeda, sistem otomatis membuat batch FEFO baru.
              </p>
            </div>
          </div>

          {/* Footer Modal Sticky */}
          <div className="px-4 sm:px-6 pt-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))] sm:py-4 bg-[#FAFAFA] border-t border-[#E5E5E5] flex items-center justify-end gap-2.5 sm:gap-3 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 sm:flex-none min-h-[44px] px-5 py-2.5 rounded-xl bg-white border border-[#E5E5E5] hover:bg-zinc-100 text-xs font-bold text-[#52525B] transition-colors cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              className="flex-[1.5] sm:flex-none min-h-[44px] px-6 py-2.5 rounded-xl bg-[#F59E0B] hover:bg-[#D97706] text-[#141414] text-xs font-extrabold shadow-sm inline-flex items-center justify-center gap-2 transition-all cursor-pointer active:scale-95"
            >
              <Check size={16} /> Simpan Barang Masuk
            </button>
          </div>
        </form>
      </motion.div>
    </div>
  );
}
