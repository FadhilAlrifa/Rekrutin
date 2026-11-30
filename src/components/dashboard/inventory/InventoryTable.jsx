import { motion } from 'framer-motion';
import {
  Clock,
  ShieldCheck,
  AlertTriangle,
  AlertOctagon,
  Edit3,
  Trash2,
  CalendarDays,
  Package,
  Tag,
  TrendingUp,
  TrendingDown,
  Plus,
  ArrowUpRight,
  Layers
} from 'lucide-react';
import {
  evaluateIngredientStatus,
  parseLocalDate,
  checkExpiryStatus as defaultCheckExpiryStatus
} from '../../../utils/inventoryStatus';
import { computeIngredientPriceComparison } from '../../../utils/cogsCalculator';

export default function InventoryTable({
  activeSub,
  filteredProducts = [],
  filteredIngredients = [],
  checkExpiryStatus = defaultCheckExpiryStatus,
  handleOpenEdit,
  handleDeleteIngredient,
  handleOpenPriceModal,
  handleQuickStockIn,
  handleOpenStockOut
}) {
  const formatTanggal = (dateString) => {
    if (!dateString) return '-';
    const parsed = parseLocalDate(dateString);
    if (!parsed) return dateString;
    return parsed.toLocaleDateString('id-ID', {
      day: 'numeric',
      month: 'short',
      year: 'numeric'
    });
  };

  if (activeSub === 'products') {
    return (
      <div className="overflow-x-auto -mx-4 px-4 md:mx-0 md:px-0">
        <table className="w-full text-left border-collapse min-w-[600px]">
          <thead>
            <tr className="border-b border-zinc-200 font-mono text-[10px] font-bold uppercase text-[#52525B]">
              <th className="pb-4 px-3 md:px-4">Nama Produk Akhir</th>
              <th className="pb-4 px-3 md:px-4">Kategori</th>
              <th className="pb-4 px-3 md:px-4">Stok Kasir</th>
              <th className="pb-4 px-3 md:px-4">Masa Kedaluwarsa</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100 text-xs font-medium">
            {filteredProducts.map((p, idx) => {
              const expiryStatus = checkExpiryStatus(p.expiryDate);
              let rowColor = 'hover:bg-[#FAFAFA]';
              if (expiryStatus === 'expired') rowColor = 'bg-red-50/50 hover:bg-red-50';
              else if (expiryStatus === 'hampir') rowColor = 'bg-[#FEF3C7]/35 hover:bg-[#FEF3C7]/60';

              return (
                <motion.tr
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: idx * 0.03 }}
                  key={p.id}
                  className={`${rowColor} transition-colors`}
                >
                  <td className="py-4 px-3 md:px-4 font-bold text-[#141414] text-xs md:text-sm flex items-center gap-2.5">
                    <img
                      src={p.image}
                      alt={p.name}
                      className="w-8 h-8 md:w-9 md:h-9 rounded-xl object-cover border border-zinc-200 shrink-0"
                    />
                    <span className="truncate max-w-[160px] sm:max-w-xs">{p.name}</span>
                  </td>
                  <td className="py-4 px-3 md:px-4">
                    <span className="bg-[#FEF3C7] text-[#B45309] border border-[#FDE68A] px-2.5 py-1 rounded-full font-mono text-[10px] font-bold uppercase whitespace-nowrap">
                      {p.category}
                    </span>
                  </td>
                  <td className="py-4 px-3 md:px-4 font-mono font-bold text-[#141414] whitespace-nowrap tabular-nums">
                    {p.stock} unit
                  </td>
                  <td className="py-4 px-3 md:px-4 text-[#52525B] font-semibold whitespace-nowrap tabular-nums">
                    <div className="flex items-center gap-1.5">
                      <Clock size={14} className={expiryStatus === 'aman' ? 'text-zinc-400' : 'text-red-600'} />
                      <span className={expiryStatus !== 'aman' ? 'font-bold text-red-600' : ''}>
                        {p.expiryDate || 'Tidak ada'}
                      </span>
                    </div>
                  </td>
                </motion.tr>
              );
            })}
          </tbody>
        </table>
      </div>
    );
  }

  if (filteredIngredients.length === 0) {
    return (
      <div className="py-12 px-4 text-center space-y-2">
        <div className="w-12 h-12 rounded-2xl bg-[#FAFAFA] border border-[#E5E5E5] text-zinc-400 flex items-center justify-center mx-auto">
          <Package size={22} />
        </div>
        <p className="text-sm font-extrabold text-[#141414]">Tidak ada bahan baku ditemukan</p>
        <p className="text-xs text-[#52525B] font-medium max-w-xs mx-auto">
          Coba ubah kata kunci pencarian atau pilih filter status lainnya, atau catat barang masuk baru.
        </p>
      </div>
    );
  }

  return (
    <>
      {/* 1. MOBILE INVENTORY CARDS (< 768px) — Nyaman 1 tangan, tanpa scroll horizontal */}
      <div className="md:hidden space-y-3">
        {filteredIngredients.map((ing) => {
          const nameParts = (ing.name || '').split(' | ');
          const ingName = nameParts[0];
          const ingCategory = nameParts[1] || 'Bahan Umum';

          const {
            diffDays,
            effectiveExpiryDate,
            usableStock,
            expiredStock,
            batchCount,
            expiredBatchCount,
            isExpired,
            isNearExpiry,
            isBelowMin,
            isHealthy
          } = evaluateIngredientStatus(ing);
          const ratioCap = Math.max(Number(ing.minLimit) * 3 || 10, Number(ing.stock) || 1);
          const stockPct = Math.min(100, Math.max(6, Math.round((Number(ing.stock) / ratioCap) * 100)));
          const priceInfo = computeIngredientPriceComparison(ing);

          let cardTone = 'bg-white border-[#E5E5E5]';
          if (isExpired || isBelowMin) cardTone = 'bg-red-50/35 border-red-200';
          else if (isNearExpiry) cardTone = 'bg-[#FEF3C7]/25 border-[#FDE68A]';

          return (
            <div
              key={ing.id}
              className={`rounded-2xl border p-4 space-y-3.5 transition-colors ${cardTone}`}
            >
              {/* Header Kartu: Nama + Kategori + Badge Status */}
              <div className="flex items-start justify-between gap-2.5">
                <div className="flex items-start gap-2.5 min-w-0 flex-1">
                  <div className="w-9 h-9 rounded-xl bg-[#FAFAFA] border border-[#E5E5E5] text-[#D97706] flex items-center justify-center shrink-0 mt-0.5">
                    <Package size={16} />
                  </div>
                  <div className="min-w-0">
                    <h4 className="font-extrabold text-sm text-[#141414] leading-snug break-words">
                      {ingName}
                    </h4>
                    <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                      <span className="text-[11px] font-semibold text-[#52525B]">{ingCategory}</span>
                      {(batchCount > 1 || expiredBatchCount > 0) && (
                        <button
                          type="button"
                          onClick={() => handleOpenEdit(ing)}
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-md border inline-flex items-center gap-1 cursor-pointer tabular-nums ${
                            expiredBatchCount > 0
                              ? 'bg-red-50 text-red-700 border-red-200'
                              : 'bg-[#FEF3C7] text-[#B45309] border-[#FDE68A]'
                          }`}
                        >
                          <Layers size={10} /> {batchCount} Batch
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* Status Badges */}
                <div className="flex flex-wrap justify-end gap-1 shrink-0 max-w-[44%]">
                  {isExpired && (
                    <span className="bg-red-50 text-red-700 border border-red-200 px-2 py-0.5 rounded-md text-[10px] font-bold inline-flex items-center gap-1 whitespace-nowrap">
                      <AlertOctagon size={10} /> Expired
                    </span>
                  )}
                  {isBelowMin && (
                    <span className="bg-red-50 text-red-700 border border-red-200 px-2 py-0.5 rounded-md text-[10px] font-bold inline-flex items-center gap-1 whitespace-nowrap">
                      <AlertTriangle size={10} /> Restock
                    </span>
                  )}
                  {isNearExpiry && (
                    <span className="bg-[#FEF3C7] text-[#B45309] border border-[#FDE68A] px-2 py-0.5 rounded-md text-[10px] font-bold inline-flex items-center gap-1 whitespace-nowrap">
                      <Clock size={10} /> Hampir Exp
                    </span>
                  )}
                  {isHealthy && (
                    <span className="bg-emerald-50 text-emerald-700 border border-emerald-200 px-2 py-0.5 rounded-md text-[10px] font-bold inline-flex items-center gap-1 whitespace-nowrap">
                      <ShieldCheck size={10} /> Aman
                    </span>
                  )}
                </div>
              </div>

              {/* Grid Sisa Stok & Batch FEFO Terdekat */}
              <div className="grid grid-cols-2 gap-2.5">
                <div className="bg-[#FAFAFA] border border-[#E5E5E5] rounded-xl p-3 space-y-1.5">
                  <span className="block font-mono text-[10px] font-bold uppercase tracking-wider text-[#52525B]">
                    Sisa Stok
                  </span>
                  <div className={`font-mono text-base font-extrabold leading-tight tabular-nums ${isBelowMin ? 'text-red-600' : 'text-[#141414]'}`}>
                    {ing.stock}{' '}
                    <span className="text-xs font-semibold text-[#52525B]">{ing.unit}</span>
                  </div>
                  {expiredStock > 0 && (
                    <span className="block font-mono text-[10px] font-bold text-red-600 tabular-nums">
                      Layak {usableStock} • Exp {expiredStock}
                    </span>
                  )}
                  <div className="flex items-center gap-1.5 pt-0.5">
                    <div className="flex-1 h-1.5 bg-zinc-200 rounded-full overflow-hidden">
                      <div
                        style={{ width: `${stockPct}%` }}
                        className={`h-full rounded-full ${
                          isExpired || isBelowMin
                            ? 'bg-red-600'
                            : isNearExpiry
                            ? 'bg-[#F59E0B]'
                            : 'bg-emerald-600'
                        }`}
                      />
                    </div>
                    <span className="font-mono text-[10px] font-semibold text-[#52525B] tabular-nums shrink-0">
                      Min {ing.minLimit}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => handleOpenEdit(ing)}
                  className="bg-[#FAFAFA] hover:bg-zinc-100 border border-[#E5E5E5] rounded-xl p-3 text-left space-y-1 cursor-pointer transition-colors"
                >
                  <span className="block font-mono text-[10px] font-bold uppercase tracking-wider text-[#52525B]">
                    FEFO Terdekat
                  </span>
                  <div className="flex items-center gap-1 flex-wrap">
                    <span
                      className={`font-mono text-xs font-extrabold tabular-nums ${
                        isExpired
                          ? 'text-red-600'
                          : isNearExpiry
                          ? 'text-[#B45309]'
                          : 'text-[#141414]'
                      }`}
                    >
                      {formatTanggal(effectiveExpiryDate)}
                    </span>
                    {isExpired && diffDays !== null && (
                      <span className="font-mono text-[10px] font-bold text-red-600 tabular-nums">
                        (-{Math.abs(diffDays)}h)
                      </span>
                    )}
                    {isNearExpiry && diffDays !== null && (
                      <span className="font-mono text-[10px] font-bold text-[#B45309] tabular-nums">
                        ({diffDays === 0 ? 'Hari ini' : `H-${diffDays}`})
                      </span>
                    )}
                  </div>
                  <span className="block font-mono text-[10px] font-medium text-[#52525B] tabular-nums truncate">
                    Masuk: {formatTanggal(ing.entryDate)}
                  </span>
                </button>
              </div>

              {/* Strip Harga Pasar & Selisih */}
              <div className="bg-[#FAFAFA] border border-[#E5E5E5] rounded-xl px-3 py-2.5 flex items-center justify-between gap-2">
                {!priceInfo.hasPrice ? (
                  <>
                    <span className="text-[11px] font-semibold text-[#52525B]">
                      Harga pasar belum diatur
                    </span>
                    {handleOpenPriceModal && (
                      <button
                        type="button"
                        onClick={() => handleOpenPriceModal(ing)}
                        className="text-[11px] font-extrabold text-[#B45309] underline cursor-pointer shrink-0"
                      >
                        Atur Harga
                      </button>
                    )}
                  </>
                ) : (
                  <>
                    <div className="min-w-0">
                      <div className="font-mono text-xs font-extrabold text-[#141414] tabular-nums">
                        Rp {priceInfo.marketPrice.toLocaleString('id-ID')}{' '}
                        <span className="text-[10px] font-medium text-[#52525B]">/{ing.unit}</span>
                      </div>
                      <span className="font-mono text-[10px] text-[#52525B] tabular-nums">
                        Awal: Rp {priceInfo.initialPrice.toLocaleString('id-ID')}
                      </span>
                    </div>
                    {priceInfo.trend === 'up' ? (
                      <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-md bg-red-50 text-red-700 border border-red-200 font-mono text-[10px] font-bold tabular-nums shrink-0">
                        <TrendingUp size={10} /> {priceInfo.formattedDiff}
                      </span>
                    ) : priceInfo.trend === 'down' ? (
                      <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 font-mono text-[10px] font-bold tabular-nums shrink-0">
                        <TrendingDown size={10} /> {priceInfo.formattedDiff}
                      </span>
                    ) : (
                      <span className="font-mono text-[10px] font-semibold text-[#52525B] shrink-0">
                        Stabil
                      </span>
                    )}
                  </>
                )}
              </div>

              {/* Tombol Aksi Cepat Jempol (>= 44px) */}
              <div className="grid grid-cols-2 gap-2 pt-0.5">
                {handleQuickStockIn && (
                  <button
                    type="button"
                    onClick={() => handleQuickStockIn(ing)}
                    className="min-h-[44px] px-3 py-2 rounded-xl bg-[#F59E0B] hover:bg-[#D97706] text-[#141414] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer active:scale-[0.98] transition-all shadow-sm"
                  >
                    <Plus size={15} strokeWidth={2.5} /> Barang Masuk
                  </button>
                )}
                {handleOpenStockOut && (
                  <button
                    type="button"
                    onClick={() => handleOpenStockOut(ing)}
                    disabled={Number(ing.stock) <= 0}
                    className="min-h-[44px] px-3 py-2 rounded-xl bg-white hover:bg-[#FAFAFA] border border-[#E5E5E5] text-[#141414] disabled:opacity-45 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer active:scale-[0.98] transition-all"
                  >
                    <ArrowUpRight size={15} className="text-red-600" /> Keluar / Waste
                  </button>
                )}
              </div>

              {/* Aksi Sekunder (Batch/Edit, Harga, Hapus) */}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleOpenEdit(ing)}
                  className="flex-1 min-h-[40px] px-3 rounded-xl bg-[#FAFAFA] hover:bg-zinc-100 border border-[#E5E5E5] text-[#141414] text-[11px] font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Edit3 size={13} /> Batch &amp; Edit
                </button>
                {handleOpenPriceModal && (
                  <button
                    type="button"
                    onClick={() => handleOpenPriceModal(ing)}
                    className="flex-1 min-h-[40px] px-3 rounded-xl bg-[#FEF3C7]/70 hover:bg-[#FEF3C7] border border-[#FDE68A] text-[#B45309] text-[11px] font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Tag size={13} /> Harga
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleDeleteIngredient(ing.id, ing.name)}
                  aria-label={`Hapus ${ingName}`}
                  className="min-h-[40px] w-11 rounded-xl bg-red-50 hover:bg-red-600 hover:text-white border border-red-200 text-red-600 inline-flex items-center justify-center cursor-pointer transition-colors shrink-0"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* 2. DESKTOP ANALYTICS TABLE (>= 768px) */}
      <div className="hidden md:block overflow-x-auto">
        <table className="w-full text-left border-collapse min-w-[680px] lg:min-w-0">
          <thead>
            <tr className="border-b border-zinc-200 text-[10px] font-bold uppercase tracking-wider text-[#52525B]">
              <th className="pb-3 px-2.5">Bahan Gudang</th>
              <th className="pb-3 px-2.5">Stok</th>
              <th className="pb-3 px-2.5">Harga Bahan</th>
              <th className="pb-3 px-2.5">Masuk &amp; Exp</th>
              <th className="pb-3 px-2.5">Status</th>
              <th className="pb-3 px-2.5 text-right">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100 text-[13px] font-medium text-[#52525B]">
            {filteredIngredients.map((ing, idx) => {
              const nameParts = (ing.name || '').split(' | ');
              const ingName = nameParts[0];
              const ingCategory = nameParts[1] || 'Bahan Umum';

              const {
                diffDays,
                effectiveExpiryDate,
                usableStock,
                expiredStock,
                batchCount,
                expiredBatchCount,
                isExpired,
                isNearExpiry,
                isBelowMin,
                isHealthy
              } = evaluateIngredientStatus(ing);
              const ratioCap = Math.max(Number(ing.minLimit) * 3 || 10, Number(ing.stock) || 1);
              const stockPct = Math.min(100, Math.max(6, Math.round((Number(ing.stock) / ratioCap) * 100)));

              let rowColor = 'hover:bg-[#FAFAFA]';
              if (isExpired || isBelowMin) rowColor = 'bg-red-50/40 hover:bg-red-50/70';
              else if (isNearExpiry) rowColor = 'bg-[#FEF3C7]/35 hover:bg-[#FEF3C7]/60';

              return (
                <motion.tr
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: idx * 0.03 }}
                  key={ing.id}
                  className={`${rowColor} transition-colors`}
                >
                  <td className="py-3 px-2.5 font-bold text-[#141414] text-[13px]">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-8 h-8 rounded-lg bg-[#FAFAFA] text-[#D97706] flex items-center justify-center shrink-0 border border-zinc-200">
                        <Package size={14} />
                      </div>
                      <div className="flex flex-col min-w-0">
                        <span className="truncate max-w-[140px] xl:max-w-[200px]">{ingName}</span>
                        <div className="flex flex-wrap items-center gap-1 mt-0.5">
                          <span className="text-[11px] font-medium text-[#52525B] truncate">{ingCategory}</span>
                          {(batchCount > 1 || expiredBatchCount > 0) && (
                            <button
                              type="button"
                              onClick={() => handleOpenEdit(ing)}
                              className={`text-[9px] font-bold px-1.5 py-0.5 rounded border cursor-pointer transition-colors tabular-nums ${
                                expiredBatchCount > 0
                                  ? 'bg-red-50 text-red-700 border-red-200 hover:bg-red-100'
                                  : 'bg-[#FEF3C7] text-[#B45309] border-[#FDE68A] hover:bg-[#FDE68A]'
                              }`}
                              title="Klik untuk melihat rincian batch"
                            >
                              {batchCount} Batch
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  </td>

                  <td className="py-3 px-2.5 whitespace-nowrap">
                    <div className={`font-mono font-bold text-[13px] tabular-nums ${isBelowMin ? 'text-red-600' : 'text-[#141414]'}`}>
                      {ing.stock} <span className="text-[11px] text-[#52525B] font-medium">{ing.unit}</span>
                    </div>
                    {expiredStock > 0 && (
                      <span className="block font-mono text-[10px] font-bold text-red-600 tabular-nums">
                        Layak: {usableStock} • Exp: {expiredStock}
                      </span>
                    )}
                    <div className="flex items-center gap-1.5 mt-1">
                      <div className="w-12 h-1.5 bg-zinc-200 rounded-full overflow-hidden">
                        <div
                          style={{ width: `${stockPct}%` }}
                          className={`h-full rounded-full ${
                            isExpired || isBelowMin
                              ? 'bg-red-600'
                              : isNearExpiry
                              ? 'bg-[#F59E0B]'
                              : 'bg-emerald-600'
                          }`}
                        />
                      </div>
                      <span className="font-mono text-[10px] text-[#52525B] tabular-nums">Min {ing.minLimit}</span>
                    </div>
                  </td>

                  <td className="py-3 px-2.5 whitespace-nowrap">
                    {(() => {
                      const priceInfo = computeIngredientPriceComparison(ing);
                      if (!priceInfo.hasPrice) {
                        return (
                          <span className="text-[10px] font-bold text-[#B45309] bg-[#FEF3C7] border border-[#FDE68A] px-2 py-0.5 rounded-md">
                            Belum diset
                          </span>
                        );
                      }
                      return (
                        <div className="space-y-0.5">
                          <div className="flex items-baseline gap-1">
                            <span className="font-mono font-extrabold text-[#141414] text-xs tabular-nums">
                              Rp {priceInfo.marketPrice.toLocaleString('id-ID')}
                            </span>
                            <span className="text-[10px] text-[#52525B] font-mono">
                              /{ing.unit}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-1">
                            <span className="text-[10px] font-mono font-medium text-[#52525B] tabular-nums">
                              Awal: Rp {priceInfo.initialPrice.toLocaleString('id-ID')}
                            </span>
                            {priceInfo.trend === 'up' ? (
                              <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-red-50 text-red-700 border border-red-200 font-mono text-[9px] font-bold tabular-nums">
                                <TrendingUp size={9} /> {priceInfo.formattedDiff}
                              </span>
                            ) : priceInfo.trend === 'down' ? (
                              <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 font-mono text-[9px] font-bold tabular-nums">
                                <TrendingDown size={9} /> {priceInfo.formattedDiff}
                              </span>
                            ) : null}
                          </div>
                        </div>
                      );
                    })()}
                  </td>

                  <td className="py-3 px-2.5 text-[#52525B] whitespace-nowrap">
                    <div className="flex items-center gap-1 text-xs tabular-nums">
                      <Clock
                        size={13}
                        className={
                          isExpired
                            ? 'text-red-600 shrink-0'
                            : isNearExpiry
                            ? 'text-[#D97706] shrink-0'
                            : 'text-zinc-400 shrink-0'
                        }
                      />
                      <span
                        className={
                          isExpired
                            ? 'font-bold text-red-600'
                            : isNearExpiry
                            ? 'font-bold text-[#B45309]'
                            : 'font-semibold text-[#141414]'
                        }
                      >
                        {formatTanggal(effectiveExpiryDate)}
                      </span>
                      {isExpired && diffDays !== null && (
                        <span className="font-mono text-[10px] font-bold text-red-600 tabular-nums">
                          (-{Math.abs(diffDays)}h)
                        </span>
                      )}
                      {isNearExpiry && diffDays !== null && (
                        <span className="font-mono text-[10px] font-bold text-[#B45309] tabular-nums">
                          ({diffDays === 0 ? 'Hari ini' : `H-${diffDays}`})
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1 text-[10px] text-[#52525B] mt-0.5 tabular-nums">
                      <CalendarDays size={11} className="text-zinc-400 shrink-0" />
                      <span>Masuk: {formatTanggal(ing.entryDate)}</span>
                    </div>
                    {batchCount > 1 && (
                      <button
                        type="button"
                        onClick={() => handleOpenEdit(ing)}
                        className="mt-0.5 text-[10px] font-semibold text-[#B45309] hover:underline cursor-pointer block tabular-nums"
                      >
                        +{batchCount - 1} batch lain
                      </button>
                    )}
                  </td>

                  <td className="py-3 px-2.5 whitespace-nowrap">
                    <div className="flex flex-wrap items-center gap-1">
                      {isExpired && (
                        <span className="bg-red-50 text-red-700 border border-red-200 px-2 py-0.5 rounded-md text-[10px] font-bold inline-flex items-center gap-1 whitespace-nowrap">
                          <AlertOctagon size={11} /> Expired
                        </span>
                      )}
                      {isBelowMin && (
                        <span className="bg-red-50 text-red-700 border border-red-200 px-2 py-0.5 rounded-md text-[10px] font-bold inline-flex items-center gap-1 whitespace-nowrap">
                          <AlertTriangle size={11} /> Restock
                        </span>
                      )}
                      {isNearExpiry && (
                        <span className="bg-[#FEF3C7] text-[#B45309] border border-[#FDE68A] px-2 py-0.5 rounded-md text-[10px] font-bold inline-flex items-center gap-1 whitespace-nowrap">
                          <Clock size={11} /> Hampir Exp
                        </span>
                      )}
                      {isHealthy && (
                        <span className="bg-emerald-50 text-emerald-700 border border-emerald-200 px-2 py-0.5 rounded-md text-[10px] font-bold inline-flex items-center gap-1 whitespace-nowrap">
                          <ShieldCheck size={11} /> Aman
                        </span>
                      )}
                    </div>
                  </td>

                  <td className="py-3 px-2.5 text-right whitespace-nowrap">
                    <div className="inline-flex items-center justify-end gap-1">
                      {handleQuickStockIn && (
                        <button
                          type="button"
                          onClick={() => handleQuickStockIn(ing)}
                          className="px-2 py-1.5 bg-[#F59E0B] hover:bg-[#D97706] text-[#141414] rounded-lg font-extrabold transition-colors cursor-pointer inline-flex items-center gap-0.5 text-[11px] active:scale-95"
                          title="Tambah Stok Masuk (Batch Baru)"
                        >
                          <Plus size={12} /> <span className="hidden xl:inline">Masuk</span>
                        </button>
                      )}
                      {handleOpenStockOut && (
                        <button
                          type="button"
                          onClick={() => handleOpenStockOut(ing)}
                          disabled={Number(ing.stock) <= 0}
                          className="px-2 py-1.5 bg-white hover:bg-zinc-100 border border-zinc-200 text-[#141414] disabled:opacity-45 rounded-lg font-bold transition-colors cursor-pointer inline-flex items-center gap-0.5 text-[11px] active:scale-95"
                          title="Catat Stok Keluar / Waste"
                        >
                          <ArrowUpRight size={12} className="text-red-600" />{' '}
                          <span className="hidden xl:inline">Keluar</span>
                        </button>
                      )}
                      {handleOpenPriceModal && (
                        <button
                          type="button"
                          onClick={() => handleOpenPriceModal(ing)}
                          className="px-2 py-1.5 bg-[#FEF3C7] hover:bg-[#F59E0B] border border-[#FDE68A] text-[#B45309] hover:text-[#141414] rounded-lg font-bold transition-colors cursor-pointer inline-flex items-center gap-1 text-[11px] active:scale-95"
                          title="Update Harga Bahan"
                        >
                          <Tag size={12} /> <span className="hidden xl:inline">Harga</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleOpenEdit(ing)}
                        className="px-2 py-1.5 bg-[#FAFAFA] hover:bg-zinc-200 border border-zinc-200 text-[#141414] rounded-lg font-bold transition-colors cursor-pointer inline-flex items-center gap-1 text-[11px] active:scale-95"
                        title="Edit & Detail Batch"
                      >
                        <Edit3 size={12} /> <span className="hidden xl:inline">Edit</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteIngredient(ing.id, ing.name)}
                        className="p-1.5 bg-red-50 hover:bg-red-600 hover:text-white border border-red-200 text-red-600 rounded-lg font-bold transition-colors cursor-pointer inline-flex items-center justify-center active:scale-95"
                        title="Hapus Barang"
                        aria-label={`Hapus ${ingName}`}
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </td>
                </motion.tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}
