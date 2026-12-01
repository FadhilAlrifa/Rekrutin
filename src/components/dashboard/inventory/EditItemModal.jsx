import { motion } from 'framer-motion';
import {
  X,
  Edit3,
  Calendar,
  Package,
  Check,
  TrendingUp,
  TrendingDown,
  Layers,
  Trash2
} from 'lucide-react';
import { computeIngredientPriceComparison } from '../../../utils/cogsCalculator';
import { summarizeIngredientBatches } from '../../../utils/fefoBatchEngine';

const UNIT_PRESETS = ['gram', 'ml', 'pcs', 'kg', 'liter', 'pack'];

export default function EditItemModal({
  isOpen,
  onClose,
  onSubmit,
  editingItem,
  setEditingItem,
  onDisposeExpiredBatch
}) {
  if (!isOpen || !editingItem) return null;

  const priceComparison = computeIngredientPriceComparison({
    initialPurchasePrice: editingItem.initialPurchasePrice ?? 0,
    currentMarketPrice: editingItem.currentMarketPrice ?? editingItem.unitPrice ?? 0
  });
  const batchSummary = summarizeIngredientBatches(editingItem);
  const firstUsableBatchId = batchSummary.usableBatches[0]?.id;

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

      {/* Container Modal Utama (Bottom Sheet di mobile) */}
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

        {/* Header Modal */}
        <div className="flex items-center justify-between px-4 sm:px-6 py-3.5 sm:py-5 border-b border-zinc-100 bg-white shrink-0 gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-2xl bg-[#FEF3C7] border border-[#FDE68A] text-[#B45309] flex items-center justify-center shrink-0">
              <Edit3 size={19} />
            </div>
            <div className="min-w-0">
              <h3 className="font-extrabold text-[#141414] text-base sm:text-lg tracking-tight truncate">
                Edit &amp; Detail Batch
              </h3>
              <p className="text-[11px] sm:text-xs font-medium text-[#52525B] mt-0.5 truncate">
                Perbarui stok, buffer minimum, harga beli, dan batch FEFO.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal edit barang"
            className="w-10 h-10 sm:w-9 sm:h-9 rounded-full bg-[#FAFAFA] hover:bg-zinc-200 border border-[#E5E5E5] text-[#52525B] hover:text-[#141414] flex items-center justify-center transition-colors cursor-pointer shrink-0"
          >
            <X size={18} />
          </button>
        </div>

        {/* Form Body */}
        <form id="editItemForm" onSubmit={onSubmit} className="flex flex-col flex-1 min-h-0 overflow-hidden">
          <div className="overflow-y-auto px-4 sm:px-6 pt-4 pb-8 space-y-5 flex-1">
            {/* Bagian 1: Informasi Bahan Baku */}
            <div className="space-y-4">
              <div className="flex items-center gap-2">
                <Package size={14} className="text-[#D97706] shrink-0" />
                <span className="font-mono text-[10px] font-bold text-[#52525B] uppercase tracking-wider">
                  Informasi Bahan Baku &amp; Harga
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 sm:gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-bold text-[#52525B] mb-1.5">
                    Nama Barang Gudang
                  </label>
                  <input
                    type="text"
                    value={editingItem.nameOnly}
                    onChange={(e) => setEditingItem({ ...editingItem, nameOnly: e.target.value })}
                    className="w-full min-h-[44px] bg-[#FAFAFA] border border-[#E5E5E5] rounded-xl px-4 py-2.5 text-sm font-bold text-[#141414] placeholder-zinc-400 focus:outline-none focus:bg-white focus:border-[#F59E0B] focus:ring-2 focus:ring-[#F59E0B]/20 transition-all"
                    required
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-bold text-[#52525B] mb-1.5">
                    Kategori Bahan
                  </label>
                  <select
                    value={editingItem.category}
                    onChange={(e) => setEditingItem({ ...editingItem, category: e.target.value })}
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
                    Total Stok Saat Ini
                  </label>
                  <input
                    type="number"
                    inputMode="decimal"
                    step="any"
                    min="0"
                    value={editingItem.stock}
                    onChange={(e) => setEditingItem({ ...editingItem, stock: e.target.value })}
                    className="w-full min-h-[44px] bg-[#FAFAFA] border border-[#E5E5E5] rounded-xl px-4 py-2.5 text-sm font-bold text-[#141414] placeholder-zinc-400 focus:outline-none focus:bg-white focus:border-[#F59E0B] focus:ring-2 focus:ring-[#F59E0B]/20 transition-all font-mono tabular-nums"
                    required
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-[#52525B] mb-1.5">
                    Satuan
                  </label>
                  <input
                    type="text"
                    placeholder="gram / ml / pcs / kg"
                    value={editingItem.unit}
                    onChange={(e) => setEditingItem({ ...editingItem, unit: e.target.value })}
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
                      const active = String(editingItem.unit || '').trim().toLowerCase() === u;
                      return (
                        <button
                          key={u}
                          type="button"
                          onClick={() => setEditingItem({ ...editingItem, unit: u })}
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
                    Harga Beli Awal (Rp / {editingItem.unit || 'satuan'})
                  </label>
                  <input
                    type="number"
                    inputMode="numeric"
                    step="any"
                    min="0"
                    value={editingItem.initialPurchasePrice ?? 0}
                    onChange={(e) =>
                      setEditingItem({ ...editingItem, initialPurchasePrice: e.target.value })
                    }
                    className="w-full min-h-[44px] bg-[#FAFAFA] border border-[#E5E5E5] rounded-xl px-4 py-2.5 text-sm font-bold text-[#141414] placeholder-zinc-400 focus:outline-none focus:bg-white focus:border-[#F59E0B] focus:ring-2 focus:ring-[#F59E0B]/20 transition-all font-mono tabular-nums"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-[#52525B] mb-1.5">
                    Harga Pasar Terbaru / HPP (Rp / {editingItem.unit || 'satuan'})
                  </label>
                  <input
                    type="number"
                    inputMode="numeric"
                    step="any"
                    min="0"
                    value={editingItem.currentMarketPrice ?? editingItem.unitPrice ?? 0}
                    onChange={(e) =>
                      setEditingItem({
                        ...editingItem,
                        currentMarketPrice: e.target.value,
                        unitPrice: e.target.value
                      })
                    }
                    className="w-full min-h-[44px] bg-[#FAFAFA] border border-[#E5E5E5] rounded-xl px-4 py-2.5 text-sm font-bold text-[#141414] placeholder-zinc-400 focus:outline-none focus:bg-white focus:border-[#F59E0B] focus:ring-2 focus:ring-[#F59E0B]/20 transition-all font-mono tabular-nums"
                  />
                </div>

                <div className="sm:col-span-2 bg-[#FAFAFA] border border-[#E5E5E5] rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#52525B]">
                    Selisih Harga Pasar vs Awal
                  </span>
                  {priceComparison.trend === 'up' ? (
                    <span className="inline-flex items-center gap-1 font-mono text-xs font-extrabold text-red-600 tabular-nums">
                      <TrendingUp size={13} /> {priceComparison.formattedDiff}
                    </span>
                  ) : priceComparison.trend === 'down' ? (
                    <span className="inline-flex items-center gap-1 font-mono text-xs font-extrabold text-emerald-700 tabular-nums">
                      <TrendingDown size={13} /> {priceComparison.formattedDiff}
                    </span>
                  ) : (
                    <span className="font-mono text-xs font-bold text-[#52525B]">
                      Sama dengan awal
                    </span>
                  )}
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
                    value={editingItem.minLimit}
                    onChange={(e) => setEditingItem({ ...editingItem, minLimit: e.target.value })}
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
                  Tanggal &amp; Kedaluwarsa (FEFO)
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 sm:gap-4">
                <div>
                  <label className="block text-[11px] font-bold text-[#52525B] mb-1.5">
                    Tanggal Masuk
                  </label>
                  <input
                    type="date"
                    value={editingItem.entryDate || ''}
                    onChange={(e) => setEditingItem({ ...editingItem, entryDate: e.target.value })}
                    className="w-full min-h-[44px] bg-[#FAFAFA] border border-[#E5E5E5] rounded-xl px-4 py-2.5 text-xs font-bold text-[#141414] font-mono tabular-nums focus:outline-none focus:bg-white focus:border-[#F59E0B] focus:ring-2 focus:ring-[#F59E0B]/20 transition-all cursor-pointer"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-[#52525B] mb-1.5">
                    Tanggal Kedaluwarsa
                  </label>
                  <input
                    type="date"
                    value={editingItem.expiryDate || ''}
                    onChange={(e) => setEditingItem({ ...editingItem, expiryDate: e.target.value })}
                    className="w-full min-h-[44px] bg-[#FAFAFA] border border-[#E5E5E5] rounded-xl px-4 py-2.5 text-xs font-bold text-[#141414] font-mono tabular-nums focus:outline-none focus:bg-white focus:border-[#F59E0B] focus:ring-2 focus:ring-[#F59E0B]/20 transition-all cursor-pointer"
                  />
                </div>
              </div>

              {editingItem.originalStock !== undefined &&
                Number(editingItem.stock) !== Number(editingItem.originalStock) && (
                  <div className="bg-[#FEF3C7] border border-[#FDE68A] rounded-2xl p-4 space-y-2">
                    <label className="block text-[11px] font-extrabold text-[#B45309]">
                      Alasan Penyesuaian Stok Manual (Audit Opname) *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="Contoh: Selisih stock opname fisik / bahan tumpah / rusak"
                      value={editingItem.adjustmentReason || ''}
                      onChange={(e) =>
                        setEditingItem({ ...editingItem, adjustmentReason: e.target.value })
                      }
                      className="w-full min-h-[42px] bg-white border border-[#FDE68A] rounded-xl px-3.5 py-2 text-xs font-semibold text-[#141414] focus:outline-none focus:border-[#F59E0B]"
                    />
                    <p className="text-[10px] font-mono text-[#78350F] tabular-nums">
                      Perubahan: {editingItem.originalStock} → {editingItem.stock} {editingItem.unit}
                    </p>
                  </div>
                )}

              <p className="text-[11px] font-medium text-[#52525B] leading-relaxed">
                * Buffer minimum memicu peringatan restock otomatis saat stok gudang menipis.
              </p>
            </div>

            {/* Bagian 3: Rincian Multi-Batch & Urutan FEFO */}
            <div className="space-y-3 pt-3 border-t border-zinc-100">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Layers size={14} className="text-[#D97706] shrink-0" />
                  <span className="font-mono text-[10px] font-bold text-[#52525B] uppercase tracking-wider">
                    Batch Aktif — FEFO ({batchSummary.batchCount})
                  </span>
                </div>
                <span className="font-mono text-[10px] font-bold text-[#141414] tabular-nums">
                  Layak: {batchSummary.usableStock} {editingItem.unit}
                  {batchSummary.expiredStock > 0 ? ` • Exp: ${batchSummary.expiredStock}` : ''}
                </span>
              </div>

              {batchSummary.activeBatches.length === 0 ? (
                <div className="bg-[#FAFAFA] border border-[#E5E5E5] rounded-xl p-3.5 text-[11px] text-[#52525B] font-medium">
                  Belum ada batch aktif (stok 0). Catat melalui menu Barang Masuk untuk membuat batch baru.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {batchSummary.activeBatches.map((batch) => {
                    const isBatchExpired = batchSummary.expiredBatches.some((eb) => eb.id === batch.id);
                    const isFirstFefo = !isBatchExpired && batch.id === firstUsableBatchId;
                    return (
                      <div
                        key={batch.id}
                        className={`rounded-xl border p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${
                          isBatchExpired
                            ? 'bg-red-50/60 border-red-200'
                            : isFirstFefo
                            ? 'bg-[#FEF3C7]/60 border-[#F59E0B]'
                            : 'bg-[#FAFAFA] border-[#E5E5E5]'
                        }`}
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-mono text-xs font-extrabold text-[#141414] tabular-nums">
                              {batch.batchCode}
                            </span>
                            {isBatchExpired ? (
                              <span className="font-mono text-[9px] font-extrabold uppercase px-2 py-0.5 rounded bg-red-600 text-white">
                                Expired • Jangan Dipakai
                              </span>
                            ) : isFirstFefo ? (
                              <span className="font-mono text-[9px] font-extrabold uppercase px-2 py-0.5 rounded bg-[#F59E0B] text-[#141414]">
                                Prioritas FEFO #1
                              </span>
                            ) : (
                              <span className="font-mono text-[9px] font-bold uppercase px-2 py-0.5 rounded bg-white border border-[#E5E5E5] text-[#52525B]">
                                Antrean FEFO
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-[#52525B] font-medium tabular-nums">
                            Exp:{' '}
                            <strong className={isBatchExpired ? 'text-red-700' : 'text-[#141414]'}>
                              {batch.expiryDate || 'Tidak ada'}
                            </strong>
                            {batch.entryDate ? ` • Masuk: ${batch.entryDate}` : ''}
                            {Number(batch.purchasePrice) > 0
                              ? ` • Beli: Rp ${Number(batch.purchasePrice).toLocaleString('id-ID')}/${editingItem.unit}`
                              : ''}
                            {batch.stockerName ? ` • Input: ${batch.stockerName}` : ''}
                          </p>
                        </div>

                        <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0">
                          <span className="font-mono text-xs font-extrabold text-[#141414] bg-white border border-[#E5E5E5] px-2.5 py-1.5 rounded-lg tabular-nums">
                            {batch.qty} {editingItem.unit}
                          </span>
                          {isBatchExpired && onDisposeExpiredBatch && (
                            <button
                              type="button"
                              onClick={() => onDisposeExpiredBatch(editingItem, batch)}
                              className="min-h-[38px] px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer transition-colors"
                              title="Tarik stok batch kedaluwarsa & catat sebagai Waste"
                            >
                              <Trash2 size={12} /> Buang ke Waste
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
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
              <Check size={16} /> Simpan Perubahan
            </button>
          </div>
        </form>
      </motion.div>
    </div>
  );
}
