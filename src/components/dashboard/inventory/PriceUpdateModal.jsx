import { useState, useMemo } from 'react';
import { motion } from 'framer-motion';
import { X, TrendingUp, TrendingDown, Check, AlertTriangle, Calculator } from 'lucide-react';
import {
  cleanIngredientName,
  analyzeIngredientPriceImpact,
  computeIngredientPriceComparison,
  resolveIngredientMarketPrice
} from '../../../utils/cogsCalculator';

export default function PriceUpdateModal({
  isOpen,
  onClose,
  ingredient,
  allIngredients = [],
  products = [],
  onSavePrice
}) {
  const previousMarketPrice = resolveIngredientMarketPrice(ingredient);
  const [newPrice, setNewPrice] = useState(() =>
    ingredient ? String(previousMarketPrice || '') : ''
  );
  const [notes, setNotes] = useState('Penyesuaian harga pasar');
  const [isSaving, setIsSaving] = useState(false);

  const parsedNew = Math.max(0, Number(newPrice) || 0);
  const vsInitial = computeIngredientPriceComparison(ingredient, parsedNew);

  const changeVsPrevPct =
    previousMarketPrice > 0
      ? Number((((parsedNew - previousMarketPrice) / previousMarketPrice) * 100).toFixed(1))
      : parsedNew > 0
      ? 100
      : 0;

  const impactList = useMemo(() => {
    if (!ingredient) return [];
    return analyzeIngredientPriceImpact(ingredient, parsedNew, products, allIngredients);
  }, [ingredient, parsedNew, products, allIngredients]);

  if (!isOpen || !ingredient) return null;

  const cleanName = cleanIngredientName(ingredient.name);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setIsSaving(true);
    await onSavePrice({
      ingredient,
      newPrice: parsedNew,
      notes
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
        onClick={onClose}
        className="fixed inset-0 bg-zinc-950/50 backdrop-blur-sm cursor-pointer"
      />

      <motion.div
        initial={{ opacity: 0, y: 24, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 24, scale: 0.98 }}
        transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
        className="relative w-full max-w-xl bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl border border-[#E5E5E5] z-10 flex flex-col max-h-[92dvh] overflow-hidden"
      >
        {/* Drag Handle Mobile */}
        <div className="sm:hidden flex justify-center pt-2.5 pb-1 bg-white shrink-0">
          <div className="w-10 h-1 rounded-full bg-zinc-300" />
        </div>

        {/* Header */}
        <div className="flex items-center justify-between px-4 sm:px-6 py-3.5 sm:py-5 border-b border-zinc-200 bg-white shrink-0 gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-2xl bg-[#FEF3C7] border border-[#FDE68A] text-[#B45309] flex items-center justify-center shrink-0">
              <Calculator size={19} />
            </div>
            <div className="min-w-0">
              <h3 className="font-extrabold text-[#141414] text-base sm:text-lg tracking-tight truncate">
                Update Harga Pasar Bahan
              </h3>
              <p className="text-[11px] sm:text-xs font-medium text-[#52525B] mt-0.5 truncate">
                {cleanName} • Satuan: <strong className="text-[#141414]">{ingredient.unit}</strong>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal harga"
            className="w-10 h-10 sm:w-9 sm:h-9 rounded-full bg-[#FAFAFA] hover:bg-zinc-200 border border-[#E5E5E5] text-[#52525B] flex items-center justify-center cursor-pointer shrink-0"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0 overflow-hidden">
          <div className="overflow-y-auto px-4 sm:px-6 pt-4 pb-8 space-y-5 flex-1">
            {/* Perbandingan Harga Beli Awal vs Harga Pasar Terbaru */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-3">
              <div className="bg-[#FAFAFA] border border-[#E5E5E5] rounded-2xl p-3.5 sm:p-4">
                <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#52525B] block">
                  Harga Beli Awal
                </span>
                <p className="font-mono text-base font-extrabold text-[#141414] mt-1 tabular-nums">
                  Rp {vsInitial.initialPrice.toLocaleString('id-ID')}
                </p>
                <span className="text-[10px] font-medium text-[#52525B] block mt-0.5">
                  Baseline / {ingredient.unit}
                </span>
              </div>

              <div className="bg-[#FAFAFA] border border-[#E5E5E5] rounded-2xl p-3.5 sm:p-4">
                <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#52525B] block">
                  Harga Sebelumnya
                </span>
                <p className="font-mono text-base font-extrabold text-[#141414] mt-1 tabular-nums">
                  Rp {previousMarketPrice.toLocaleString('id-ID')}
                </p>
                <span className="text-[10px] font-mono text-[#52525B] block mt-0.5 tabular-nums">
                  {changeVsPrevPct > 0
                    ? `+${changeVsPrevPct}% dari sebelumnya`
                    : changeVsPrevPct < 0
                    ? `${changeVsPrevPct}% dari sebelumnya`
                    : 'Belum berubah'}
                </span>
              </div>

              <div className="bg-[#FAFAFA] border border-[#E5E5E5] rounded-2xl p-3.5 sm:p-4 flex flex-col justify-between">
                <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#52525B] block">
                  Selisih vs Awal
                </span>
                <div className="mt-1">
                  {vsInitial.trend === 'up' ? (
                    <span className="inline-flex items-center gap-1 font-mono text-xs font-extrabold text-red-600 tabular-nums">
                      <TrendingUp size={14} /> {vsInitial.formattedDiff}
                    </span>
                  ) : vsInitial.trend === 'down' ? (
                    <span className="inline-flex items-center gap-1 font-mono text-xs font-extrabold text-emerald-700 tabular-nums">
                      <TrendingDown size={14} /> {vsInitial.formattedDiff}
                    </span>
                  ) : (
                    <span className="font-mono text-xs font-bold text-[#52525B]">
                      Sama dengan awal
                    </span>
                  )}
                </div>
                <span className="text-[10px] font-medium text-[#52525B] block mt-0.5">
                  Harga Awal tetap tersimpan
                </span>
              </div>
            </div>

            {/* Input Harga Pasar Terbaru & Catatan */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 sm:gap-4">
              <div>
                <label className="block text-[11px] font-bold text-[#52525B] mb-1.5">
                  Harga Pasar Terbaru (Rp / {ingredient.unit})
                </label>
                <input
                  type="number"
                  inputMode="numeric"
                  step="any"
                  min="0"
                  required
                  autoFocus
                  placeholder="Contoh: 185000"
                  value={newPrice}
                  onChange={(e) => setNewPrice(e.target.value)}
                  className="w-full min-h-[44px] bg-[#FAFAFA] border border-[#E5E5E5] rounded-xl px-4 py-2.5 text-sm font-bold font-mono tabular-nums text-[#141414] focus:outline-none focus:bg-white focus:border-[#F59E0B] focus:ring-2 focus:ring-[#F59E0B]/20"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[#52525B] mb-1.5">
                  Catatan Pembaruan
                </label>
                <input
                  type="text"
                  placeholder="Contoh: Kenaikan harga supplier"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full min-h-[44px] bg-[#FAFAFA] border border-[#E5E5E5] rounded-xl px-4 py-2.5 text-xs font-bold text-[#141414] focus:outline-none focus:bg-white focus:border-[#F59E0B] focus:ring-2 focus:ring-[#F59E0B]/20"
                />
              </div>
            </div>

            {/* Real-Time Dampak terhadap HPP & Margin Produk */}
            <div className="bg-[#FAFAFA] border border-[#E5E5E5] rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#52525B] tabular-nums">
                  Simulasi Dampak Real-Time ke HPP &amp; Margin ({impactList.length})
                </span>
              </div>

              {impactList.length === 0 ? (
                <p className="text-xs text-[#52525B] font-medium">
                  Bahan baku ini belum terhubung ke resep menu mana pun.
                </p>
              ) : (
                <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                  {impactList.map((m) => (
                    <div
                      key={m.id}
                      className="bg-white border border-[#E5E5E5] rounded-xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                    >
                      <div>
                        <p className="text-xs font-bold text-[#141414]">{m.name}</p>
                        <p className="font-mono text-[11px] text-[#52525B] tabular-nums">
                          HPP: Rp {m.oldCogs.toLocaleString('id-ID')} →{' '}
                          <strong className={m.deltaCogs > 0 ? 'text-red-600' : 'text-emerald-700'}>
                            Rp {m.newCogs.toLocaleString('id-ID')}
                          </strong>
                          {m.deltaCogs !== 0 && (
                            <span className="ml-1.5">
                              ({m.deltaCogs > 0 ? `+Rp ${m.deltaCogs.toLocaleString('id-ID')}` : `-Rp ${Math.abs(m.deltaCogs).toLocaleString('id-ID')}`})
                            </span>
                          )}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-mono text-[11px] text-[#52525B] tabular-nums">
                          Margin {m.oldMarginPct}% →
                        </span>
                        <span className={`font-mono text-[10px] font-bold px-2.5 py-1 rounded-lg border tabular-nums ${m.newStatus.badgeClass}`}>
                          {m.newMarginPct}% ({m.newStatus.label})
                        </span>
                        {m.newMarginPct < 30 && (
                          <AlertTriangle size={14} className="text-red-600" />
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Footer */}
          <div className="px-4 sm:px-6 pt-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))] sm:py-4 bg-[#FAFAFA] border-t border-[#E5E5E5] flex items-center justify-end gap-2.5 sm:gap-3 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 sm:flex-none min-h-[44px] px-5 py-2.5 rounded-xl bg-white border border-[#E5E5E5] hover:bg-zinc-100 text-xs font-bold text-[#52525B] cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="flex-[1.5] sm:flex-none min-h-[44px] px-6 py-2.5 rounded-xl bg-[#F59E0B] hover:bg-[#D97706] disabled:opacity-50 text-[#141414] text-xs font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
            >
              <Check size={16} />
              {isSaving ? 'Menyimpan...' : 'Simpan Harga Pasar'}
            </button>
          </div>
        </form>
      </motion.div>
    </div>
  );
}
