import { useState } from 'react';
import { motion } from 'framer-motion';
import { Edit3, Trash2, Layers, Lock, Plus, AlertTriangle } from 'lucide-react';
import { calculateMenuCogs, evaluateMenuStockStatus } from '../../../utils/cogsCalculator';
import { getProductFallbackImage } from '../../../data/simulationCatalog';

export default function MenuCard({
  prod,
  idx,
  onEdit,
  onDelete,
  onQuickRestock,
  canEditMenu = true,
  canQuickRestock = canEditMenu,
  ingredients = [],
  subscriptionPlan = 'pro',
  businessType = 'fnb'
}) {
  const [customAddOpen, setCustomAddOpen] = useState(false);
  const [customAddQty, setCustomAddQty] = useState('10');

  const isStarter = subscriptionPlan === 'starter';
  const cogsData = calculateMenuCogs(prod, ingredients, businessType);
  const isRetailItem = cogsData.isRetailSku || businessType === 'retail';
  const displayCategory =
    isStarter && !isRetailItem && (prod.category === 'Bakery' || prod.category === 'Dessert')
      ? 'Makanan'
      : prod.category;
  const stockEval = evaluateMenuStockStatus(prod, ingredients, businessType, isStarter);
  const unitLabel = isRetailItem ? prod.unit || 'pcs' : 'porsi';
  const missingNames = stockEval?.missingIngredientNames || [];
  const marginBarWidth = Math.max(4, Math.min(100, Number(cogsData.grossMarginPct) || 0));
  const marginBarColor =
    cogsData.grossMarginPct > 50
      ? 'bg-emerald-500'
      : cogsData.grossMarginPct >= 30
      ? 'bg-[#F59E0B]'
      : 'bg-red-500';

  const cleanRecipeList = Array.isArray(prod.recipe)
    ? prod.recipe.filter((rc) => String(rc?.name || '').split(' | ')[0].trim())
    : [];

  const handleCustomAddSubmit = (e) => {
    e.preventDefault();
    const qty = Math.max(1, Math.floor(Number(customAddQty) || 0));
    if (qty > 0) {
      onQuickRestock?.(prod, qty);
      setCustomAddOpen(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, delay: Math.min(idx * 0.03, 0.24), ease: [0.22, 1, 0.36, 1] }}
      className="bg-white border border-[#E5E5E5] hover:border-zinc-300 rounded-2xl overflow-hidden shadow-sm hover:shadow-md transition-all duration-200 flex flex-col justify-between group"
    >
      <div>
        {/* Full-Bleed Image Header */}
        <div className="relative w-full h-36 bg-zinc-100 overflow-hidden">
          <img
            src={prod.image || getProductFallbackImage(prod.name, prod.category)}
            alt={prod.name}
            onError={(e) => {
              e.currentTarget.onerror = null;
              e.currentTarget.src = getProductFallbackImage(prod.name, prod.category);
            }}
            className={`w-full h-full object-cover transition-transform duration-500 ${
              stockEval?.status === 'out' ? 'grayscale opacity-75' : 'group-hover:scale-[1.03]'
            }`}
          />

          <div className="absolute top-2.5 inset-x-2.5 flex items-center justify-between gap-2">
            <span className="bg-white/95 text-[#141414] border border-[#E5E5E5] px-2.5 py-0.5 rounded-full text-[10px] font-bold tracking-tight shadow-sm truncate max-w-[55%]">
              {displayCategory}
            </span>

            <span
              title={
                stockEval?.status === 'out' && missingNames.length > 0
                  ? `Bahan habis: ${missingNames.join(', ')}`
                  : stockEval?.label
              }
              className={`px-2.5 py-0.5 rounded-full font-mono text-[10px] font-bold border shadow-sm inline-flex items-center gap-1 shrink-0 tabular-nums ${
                stockEval?.status === 'out'
                  ? 'bg-red-600 text-white border-red-600'
                  : stockEval?.status === 'low'
                  ? 'bg-[#FEF3C7] text-[#B45309] border-[#FDE68A]'
                  : 'bg-[#141414]/90 text-white border-[#141414]'
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                  stockEval?.status === 'out'
                    ? 'bg-white'
                    : stockEval?.status === 'low'
                    ? 'bg-[#F59E0B]'
                    : 'bg-emerald-400'
                }`}
              />
              {stockEval?.status === 'out'
                ? 'Habis'
                : stockEval?.maxPortions >= 999
                ? 'Tersedia'
                : `${stockEval?.maxPortions ?? 0} ${unitLabel}`}
            </span>
          </div>
        </div>

        {/* Card Content */}
        <div className="p-4 space-y-3">
          {/* Nama & Harga Jual */}
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <h4 className="font-extrabold text-[#141414] text-[15px] leading-snug line-clamp-1 group-hover:text-[#B45309] transition-colors">
                {prod.name}
              </h4>
              {isRetailItem && (prod.sku || prod.variantLabel) && (
                <p className="text-[11px] font-medium text-[#52525B] truncate mt-0.5">
                  {[prod.sku, prod.variantLabel].filter(Boolean).join(' • ')}
                </p>
              )}
            </div>
            <span className="font-mono font-extrabold text-[#141414] text-sm sm:text-[15px] shrink-0 tabular-nums">
              Rp {Number(prod.price || 0).toLocaleString('id-ID')}
            </span>
          </div>

          {/* Peringatan Bahan Habis jika Out of Stock */}
          {stockEval?.status === 'out' && missingNames.length > 0 && (
            <div className="bg-red-50 border border-red-200 text-red-700 px-2.5 py-1.5 rounded-xl text-[11px] font-bold flex items-center gap-1.5">
              <AlertTriangle size={13} className="shrink-0" />
              <span className="truncate">Bahan habis: {missingNames.join(', ')}</span>
            </div>
          )}

          {/* Strip Modal & Keuntungan Visual (Non-Starter) */}
          {!isStarter && (
            <div className="bg-[#FAFAFA] border border-[#E5E5E5] rounded-xl p-3 space-y-2">
              <div className="flex items-center justify-between gap-2 text-xs">
                <div>
                  <span className="text-[10px] font-semibold text-[#52525B] block">
                    {isRetailItem ? 'Harga Beli' : 'Modal Bahan'}
                  </span>
                  <span className="font-mono font-bold text-[#141414] tabular-nums">
                    Rp {cogsData.cogs.toLocaleString('id-ID')}
                  </span>
                </div>
                <div className="text-right">
                  <span className="text-[10px] font-semibold text-[#52525B] block">
                    Keuntungan
                  </span>
                  <span className={`font-mono font-extrabold tabular-nums ${cogsData.status.textClass}`}>
                    Rp {cogsData.grossProfit.toLocaleString('id-ID')}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <div className="flex-1 h-1.5 bg-zinc-200 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full ${marginBarColor}`}
                    style={{ width: `${marginBarWidth}%` }}
                  />
                </div>
                <span
                  className={`font-mono text-[10px] font-extrabold px-2 py-0.5 rounded-md border shrink-0 tabular-nums ${cogsData.status.badgeClass}`}
                >
                  {cogsData.grossMarginPct}% • {cogsData.status.label}
                </span>
              </div>
            </div>
          )}

          {/* Kuota Starter / Stok Ritel / Ringkasan Resep */}
          {isStarter ? (
            <div className="space-y-2.5 bg-[#FAFAFA] border border-[#E5E5E5] rounded-xl p-3">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-bold text-[#141414] tabular-nums">
                  Sisa <span className="font-mono text-sm">{Number(prod.stock ?? 0)}</span> {unitLabel}
                </span>
                <span className="text-[10px] font-semibold text-[#52525B]">
                  Min. {prod.minLimit ?? 3} {unitLabel}
                </span>
              </div>

              {canQuickRestock && onQuickRestock && (
                <div className="pt-2 border-t border-zinc-200/70 space-y-2">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-[10px] font-bold text-[#52525B] mr-auto">
                      Tambah cepat:
                    </span>
                    {[5, 10].map((amt) => (
                      <button
                        key={amt}
                        type="button"
                        onClick={() => onQuickRestock(prod, amt)}
                        className="px-2.5 py-1 rounded-lg bg-white hover:bg-[#F59E0B] border border-[#E5E5E5] hover:border-[#F59E0B] text-[10px] font-extrabold text-[#141414] cursor-pointer transition-colors tabular-nums"
                      >
                        +{amt}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => setCustomAddOpen((v) => !v)}
                      className="px-2.5 py-1 rounded-lg bg-[#141414] hover:bg-zinc-800 text-[10px] font-bold text-[#F59E0B] cursor-pointer inline-flex items-center gap-0.5 transition-colors"
                    >
                      <Plus size={10} /> Lainnya
                    </button>
                  </div>

                  {customAddOpen && (
                    <form onSubmit={handleCustomAddSubmit} className="flex items-center gap-1.5">
                      <input
                        type="number"
                        inputMode="numeric"
                        min="1"
                        step="1"
                        value={customAddQty}
                        onChange={(e) => setCustomAddQty(e.target.value)}
                        className="w-20 bg-white border border-zinc-300 rounded-lg px-2 py-1 text-xs font-mono font-bold text-[#141414] focus:outline-none focus:border-[#F59E0B]"
                      />
                      <button
                        type="submit"
                        className="px-3 py-1 rounded-lg bg-[#F59E0B] hover:bg-[#D97706] text-[#141414] text-[10px] font-extrabold cursor-pointer"
                      >
                        Tambah
                      </button>
                    </form>
                  )}
                </div>
              )}

              {!isRetailItem && (
                <p className="text-[10px] text-[#52525B] flex items-center gap-1 pt-1 border-t border-zinc-200/70">
                  <Lock size={10} className="shrink-0 text-zinc-400" />
                  Resep bahan otomatis tersedia di Paket Pro
                </p>
              )}
            </div>
          ) : isRetailItem ? (
            <div className="flex items-center justify-between text-[11px] bg-[#FAFAFA] border border-[#E5E5E5] rounded-xl px-3 py-2">
              <span className="text-[#52525B] font-semibold">Stok di Toko</span>
              <span className="font-mono font-bold text-[#141414] tabular-nums">
                {prod.stock ?? 0} {unitLabel}{' '}
                <span className="text-zinc-400 font-normal">(Min {prod.minLimit ?? 5})</span>
              </span>
            </div>
          ) : (
            <div className="space-y-1.5 pt-1">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#52525B] flex items-center gap-1.5">
                <Layers size={11} className="text-[#D97706]" />
                Resep ({cleanRecipeList.length} bahan)
              </p>
              {cleanRecipeList.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {cleanRecipeList.slice(0, 3).map((rc, i) => {
                    const cleanIngName = String(rc.name || '').split(' | ')[0].trim();
                    return (
                      <span
                        key={i}
                        className="bg-[#FAFAFA] text-[#52525B] px-2 py-0.5 rounded-lg text-[11px] font-medium border border-[#E5E5E5] tabular-nums"
                      >
                        {cleanIngName}{' '}
                        <strong className="text-[#141414] font-mono font-bold">
                          {rc.qty} {rc.unit}
                        </strong>
                      </span>
                    );
                  })}
                  {cleanRecipeList.length > 3 && (
                    <span className="bg-[#FEF3C7] text-[#92400E] border border-[#FDE68A] px-2 py-0.5 rounded-lg text-[10px] font-bold">
                      +{cleanRecipeList.length - 3} lainnya
                    </span>
                  )}
                </div>
              ) : (
                <p className="text-[11px] text-[#B45309] bg-[#FFFBEB] border border-[#FDE68A] rounded-lg px-2.5 py-1.5 font-semibold">
                  Belum ada resep bahan — klik Edit untuk menambahkan.
                </p>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Footer Aksi */}
      {canEditMenu && (
        <div className="px-4 pb-4 pt-2 flex items-center gap-2">
          <button
            type="button"
            onClick={() => onEdit(prod)}
            className="flex-1 py-2.5 bg-[#FAFAFA] hover:bg-[#141414] hover:text-white border border-[#E5E5E5] hover:border-[#141414] text-[#141414] rounded-xl text-xs font-bold transition-colors cursor-pointer inline-flex items-center justify-center gap-1.5 active:scale-[0.99]"
          >
            <Edit3 size={13} /> {isRetailItem ? 'Edit Produk' : 'Edit Menu'}
          </button>
          <button
            type="button"
            onClick={() => onDelete(prod.id)}
            className="w-10 h-10 bg-white hover:bg-red-600 hover:text-white border border-[#E5E5E5] hover:border-red-600 text-red-600 rounded-xl transition-colors cursor-pointer inline-flex items-center justify-center active:scale-[0.99] shrink-0"
            title={isRetailItem ? 'Hapus Produk' : 'Hapus Menu'}
            aria-label={`Hapus ${prod.name}`}
          >
            <Trash2 size={15} />
          </button>
        </div>
      )}
    </motion.div>
  );
}
