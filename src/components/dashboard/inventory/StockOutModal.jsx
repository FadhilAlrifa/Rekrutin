import { useState } from 'react';
import { motion } from 'framer-motion';
import { X, ArrowUpRight, Layers, AlertTriangle, Check } from 'lucide-react';
import { cleanIngredientName } from '../../../utils/cogsCalculator';
import { summarizeIngredientBatches } from '../../../utils/fefoBatchEngine';

const STOCK_OUT_TYPES = [
  {
    id: 'production',
    label: 'Pemakaian Dapur',
    desc: 'Stok keluar operasional / prep dapur',
    isWaste: false
  },
  {
    id: 'waste',
    label: 'Rusak / Tumpah (Waste)',
    desc: 'Kerugian bahan rusak / gagal olah',
    isWaste: true
  },
  {
    id: 'expired',
    label: 'Kedaluwarsa (Tarik)',
    desc: 'Penarikan bahan lewat masa simpan',
    isWaste: true
  }
];

export default function StockOutModal({ isOpen, onClose, ingredient, onConfirmStockOut }) {
  const [outType, setOutType] = useState('production');
  const [qty, setQty] = useState('');
  const [notes, setNotes] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  if (!isOpen || !ingredient) return null;

  const cleanName = cleanIngredientName(ingredient.name);
  const currentStock = Math.max(0, Number(ingredient.stock) || 0);
  const batchSummary = summarizeIngredientBatches(ingredient);
  const priorityBatch = batchSummary.usableBatches[0] || batchSummary.activeBatches[0] || null;
  const activeTypeMeta = STOCK_OUT_TYPES.find((t) => t.id === outType) || STOCK_OUT_TYPES[0];
  const parsedQty = Number(qty) || 0;
  const remainingPreview = Math.max(0, Number((currentStock - parsedQty).toFixed(3)));

  const quickPresets = [0.5, 1, 2, 5].filter((v) => v <= currentStock);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');

    if (parsedQty <= 0) {
      setErrorMsg('Masukkan jumlah stok keluar lebih dari 0.');
      return;
    }
    if (parsedQty > currentStock) {
      setErrorMsg(`Jumlah melebihi sisa stok saat ini (${currentStock} ${ingredient.unit}).`);
      return;
    }
    if (activeTypeMeta.isWaste && !notes.trim()) {
      setErrorMsg('Alasan / catatan wajib diisi untuk pencatatan Waste.');
      return;
    }

    setIsSaving(true);
    await onConfirmStockOut({
      ingredient,
      qty: parsedQty,
      outType,
      isWaste: activeTypeMeta.isWaste,
      notes: notes.trim() || activeTypeMeta.label
    });
    setIsSaving(false);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.22 }}
        onClick={onClose}
        className="fixed inset-0 bg-zinc-950/50 backdrop-blur-sm cursor-pointer"
      />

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

        {/* Header Tetap */}
        <div className="flex items-center justify-between px-4 sm:px-6 py-3.5 sm:py-5 border-b border-zinc-100 bg-white shrink-0 gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-2xl bg-red-50 border border-red-200 text-red-600 flex items-center justify-center shrink-0">
              <ArrowUpRight size={19} />
            </div>
            <div className="min-w-0">
              <h3 className="font-extrabold text-[#141414] text-base sm:text-lg tracking-tight truncate">
                Catat Stok Keluar / Waste
              </h3>
              <p className="text-[11px] sm:text-xs font-medium text-[#52525B] mt-0.5 truncate">
                {cleanName} • Potong otomatis sesuai urutan FEFO
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal stok keluar"
            className="w-10 h-10 sm:w-9 sm:h-9 rounded-full bg-[#FAFAFA] hover:bg-zinc-200 border border-[#E5E5E5] text-[#52525B] hover:text-[#141414] flex items-center justify-center transition-colors cursor-pointer shrink-0"
          >
            <X size={18} />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0 overflow-hidden">
          <div className="overflow-y-auto px-4 sm:px-6 pt-4 pb-8 space-y-5 flex-1">
            {/* Ringkasan Stok & Batch FEFO Prioritas */}
            <div className="bg-[#FAFAFA] border border-[#E5E5E5] rounded-2xl p-3.5 grid grid-cols-2 gap-3">
              <div>
                <span className="block font-mono text-[10px] font-bold uppercase tracking-wider text-[#52525B]">
                  Sisa Stok Gudang
                </span>
                <p className="font-mono text-lg font-extrabold text-[#141414] mt-0.5 tabular-nums">
                  {currentStock} <span className="text-xs font-semibold text-[#52525B]">{ingredient.unit}</span>
                </p>
              </div>
              <div>
                <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#52525B] flex items-center gap-1">
                  <Layers size={11} className="text-[#D97706]" /> Batch FEFO #1
                </span>
                <p className="font-mono text-xs font-extrabold text-[#141414] mt-1 tabular-nums truncate">
                  {priorityBatch
                    ? `${priorityBatch.batchCode} (${priorityBatch.qty} ${ingredient.unit})`
                    : 'Stok Total'}
                </p>
                {priorityBatch?.expiryDate && (
                  <span className="block font-mono text-[10px] text-[#B45309] font-bold tabular-nums">
                    Exp: {priorityBatch.expiryDate}
                  </span>
                )}
              </div>
            </div>

            {/* Pilihan Tipe Pengeluaran */}
            <div className="space-y-2">
              <label className="block font-mono text-[10px] font-bold uppercase tracking-wider text-[#52525B]">
                Jenis Pengeluaran Stok
              </label>
              <div className="grid grid-cols-1 gap-2">
                {STOCK_OUT_TYPES.map((t) => {
                  const active = outType === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setOutType(t.id)}
                      className={`min-h-[48px] text-left px-3.5 py-2.5 rounded-xl border-2 transition-colors cursor-pointer flex items-center justify-between gap-2 ${
                        active
                          ? t.isWaste
                            ? 'bg-red-50/70 border-red-400 text-[#141414]'
                            : 'bg-[#FEF3C7]/45 border-[#F59E0B] text-[#141414]'
                          : 'bg-[#FAFAFA] border-[#E5E5E5] text-[#52525B] hover:border-zinc-300'
                      }`}
                    >
                      <div>
                        <p className="text-xs font-extrabold text-[#141414]">{t.label}</p>
                        <p className="text-[11px] text-[#52525B] mt-0.5">{t.desc}</p>
                      </div>
                      <span
                        className={`w-5 h-5 rounded-full border flex items-center justify-center shrink-0 ${
                          active
                            ? t.isWaste
                              ? 'bg-red-600 border-red-600 text-white'
                              : 'bg-[#F59E0B] border-[#F59E0B] text-[#141414]'
                            : 'bg-white border-zinc-300 text-transparent'
                        }`}
                      >
                        <Check size={12} strokeWidth={3} />
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Jumlah Keluar + Keypad Desimal + Quick Presets */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <label className="block text-[11px] font-bold text-[#52525B]">
                  Jumlah Keluar ({ingredient.unit})
                </label>
                {parsedQty > 0 && parsedQty <= currentStock && (
                  <span className="font-mono text-[11px] font-bold text-[#52525B] tabular-nums">
                    Sisa setelah keluar: <strong className="text-[#141414]">{remainingPreview} {ingredient.unit}</strong>
                  </span>
                )}
              </div>

              <input
                type="number"
                inputMode="decimal"
                step="any"
                min="0"
                max={currentStock}
                placeholder={`Maks ${currentStock}`}
                value={qty}
                onChange={(e) => setQty(e.target.value)}
                required
                autoFocus
                className="w-full min-h-[44px] bg-[#FAFAFA] border border-[#E5E5E5] rounded-xl px-4 py-2.5 text-sm font-bold text-[#141414] placeholder-zinc-400 focus:outline-none focus:bg-white focus:border-[#F59E0B] focus:ring-2 focus:ring-[#F59E0B]/20 transition-all font-mono tabular-nums"
              />

              {(quickPresets.length > 0 || currentStock > 0) && (
                <div className="flex flex-wrap gap-1.5">
                  {quickPresets.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setQty(String(preset))}
                      className="min-h-[36px] px-3 py-1 rounded-xl bg-[#FAFAFA] hover:bg-white border border-[#E5E5E5] hover:border-[#F59E0B] text-xs font-mono font-bold text-[#141414] cursor-pointer transition-colors tabular-nums"
                    >
                      -{preset} {ingredient.unit}
                    </button>
                  ))}
                  {currentStock > 0 && (
                    <button
                      type="button"
                      onClick={() => setQty(String(currentStock))}
                      className="min-h-[36px] px-3 py-1 rounded-xl bg-[#FEF3C7] hover:bg-[#FDE68A] border border-[#FDE68A] text-xs font-bold text-[#B45309] cursor-pointer transition-colors"
                    >
                      Semua ({currentStock})
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Alasan / Catatan */}
            <div>
              <label className="block text-[11px] font-bold text-[#52525B] mb-1.5">
                Catatan / Alasan {activeTypeMeta.isWaste ? <span className="text-red-600">*</span> : '(Opsional)'}
              </label>
              <input
                type="text"
                required={activeTypeMeta.isWaste}
                placeholder={
                  activeTypeMeta.isWaste
                    ? 'Contoh: Kemasan bocor / susu basi sebelum dipakai'
                    : 'Contoh: Prep shift sore / pemakaian dapur'
                }
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full min-h-[44px] bg-[#FAFAFA] border border-[#E5E5E5] rounded-xl px-4 py-2.5 text-xs font-semibold text-[#141414] placeholder-zinc-400 focus:outline-none focus:bg-white focus:border-[#F59E0B] focus:ring-2 focus:ring-[#F59E0B]/20 transition-all"
              />
            </div>

            {errorMsg && (
              <div className="bg-red-50 border border-red-200 text-red-700 text-xs font-semibold px-3.5 py-2.5 rounded-xl flex items-center gap-2">
                <AlertTriangle size={14} className="shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}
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
              disabled={isSaving || currentStock <= 0}
              className={`flex-[1.5] sm:flex-none min-h-[44px] px-6 py-2.5 rounded-xl text-xs font-extrabold shadow-sm inline-flex items-center justify-center gap-2 transition-all cursor-pointer active:scale-95 disabled:opacity-50 ${
                activeTypeMeta.isWaste
                  ? 'bg-red-600 hover:bg-red-700 text-white'
                  : 'bg-[#141414] hover:bg-zinc-800 text-[#F59E0B]'
              }`}
            >
              <Check size={16} />
              {isSaving ? 'Menyimpan...' : activeTypeMeta.isWaste ? 'Catat Waste' : 'Simpan Stok Keluar'}
            </button>
          </div>
        </form>
      </motion.div>
    </div>
  );
}
