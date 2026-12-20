import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import {
  X,
  MapPin,
  CheckCircle2,
  ShoppingBag,
  Minus,
  Plus,
  Trash2,
  SlidersHorizontal,
  MessageSquare
} from 'lucide-react';
import { getProductFallbackImage } from '../../../data/simulationCatalog';

const QUICK_ORDER_NOTES = [
  'Kirim minuman duluan',
  'Minta piring tambahan',
  'Alat makan lengkap',
  'Sajikan bersamaan'
];

export default function CartModal({
  cart = [],
  tableLabel = '',
  customerName = '',
  paymentFlow = 'pay_first',
  orderNote = '',
  setOrderNote,
  getRemainingStockForProduct,
  onUpdateItemQty,
  onEditItem,
  onClose,
  onCheckout
}) {
  const [isSubmitting, setIsSubmitting] = useState(false);

  const totalItems = cart.reduce((sum, item) => sum + item.qty, 0);
  const totalAmount = cart.reduce((sum, item) => sum + item.price * item.qty, 0);

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && !isSubmitting) onClose?.();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [onClose, isSubmitting]);

  const appendOrderQuickNote = (chipText) => {
    if (typeof setOrderNote !== 'function') return;
    setOrderNote((prev) => {
      const clean = String(prev || '').trim();
      if (!clean) return chipText;
      if (clean.toLowerCase().includes(chipText.toLowerCase())) return clean;
      return `${clean}, ${chipText}`;
    });
  };

  const handleConfirmOrder = async () => {
    if (cart.length === 0 || isSubmitting) return;
    setIsSubmitting(true);
    try {
      await onCheckout?.();
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 overflow-hidden">
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={() => {
          if (!isSubmitting) onClose?.();
        }}
        className="absolute inset-0 bg-[#141414]/45 backdrop-blur-[2px]"
      />

      <motion.div
        initial={{ opacity: 0, y: 64 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: 64 }}
        transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
        className="relative w-full max-w-lg bg-white rounded-t-3xl sm:rounded-2xl max-h-[90dvh] flex flex-col overflow-hidden border-t sm:border border-[#E5E5E5] shadow-2xl"
      >
        {/* Handle Bar Mobile */}
        <div className="sm:hidden shrink-0 pt-2.5 pb-1 bg-white flex justify-center">
          <span className="w-10 h-1 rounded-full bg-zinc-300" />
        </div>

        {/* Fixed Header */}
        <div className="shrink-0 px-5 pt-2.5 sm:pt-4 pb-3.5 border-b border-[#E5E5E5] flex items-center justify-between gap-3 bg-white">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#FAFAFA] border border-[#E5E5E5] text-[#141414] flex items-center justify-center shrink-0">
              <ShoppingBag size={17} />
            </div>
            <div className="min-w-0">
              <h3 className="font-bold text-[#141414] text-sm sm:text-base tracking-tight leading-tight">
                Ringkasan Pesanan
              </h3>
              <p className="text-[11px] font-medium text-[#52525B] flex items-center gap-1 mt-0.5 truncate">
                <MapPin size={11} className="text-[#D97706] shrink-0" />
                <span className="truncate">
                  {tableLabel || 'Meja'}
                  {customerName ? ` • ${customerName}` : ''} • {totalItems} item
                </span>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            aria-label="Tutup keranjang"
            className="w-8 h-8 rounded-full bg-[#FAFAFA] hover:bg-zinc-100 border border-[#E5E5E5] text-[#52525B] hover:text-[#141414] flex items-center justify-center transition-colors cursor-pointer shrink-0"
          >
            <X size={15} />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 min-h-0 overflow-y-auto px-4 py-3.5 space-y-3 bg-[#FAFAFA]">
          {cart.length === 0 ? (
            <div className="bg-white border border-[#E5E5E5] rounded-2xl py-12 px-6 text-center space-y-1">
              <p className="text-sm font-bold text-[#141414]">Keranjang masih kosong</p>
              <p className="text-xs text-[#52525B]">
                Pilih menu dari katalog untuk mulai memesan.
              </p>
            </div>
          ) : (
            <>
              <div className="space-y-2.5">
                {cart.map((item) => {
                  const remaining = getRemainingStockForProduct
                    ? getRemainingStockForProduct(item.id)
                    : 99;
                  const lineTotal = Number(item.price || 0) * Number(item.qty || 1);

                  return (
                    <div
                      key={item.cartKey || item.id}
                      className="bg-white border border-[#E5E5E5] rounded-2xl p-3.5 space-y-2.5"
                    >
                      <div className="flex items-start gap-3">
                        <img
                          src={item.image || getProductFallbackImage(item.name, item.category)}
                          alt={item.name}
                          onError={(e) => {
                            e.currentTarget.onerror = null;
                            e.currentTarget.src = getProductFallbackImage(item.name, item.category);
                          }}
                          className="w-12 h-12 rounded-xl object-cover bg-[#FAFAFA] border border-[#E5E5E5] shrink-0"
                        />

                        <div className="min-w-0 flex-1">
                          <div className="flex items-start justify-between gap-2">
                            <p className="font-bold text-[#141414] text-xs sm:text-sm leading-snug line-clamp-1">
                              {item.name}
                            </p>
                            <span className="font-mono font-extrabold text-[#141414] text-xs sm:text-sm shrink-0 tabular-nums">
                              Rp {lineTotal.toLocaleString('id-ID')}
                            </span>
                          </div>
                          <p className="font-mono text-[11px] font-medium text-[#52525B] mt-0.5 tabular-nums">
                            Rp {Number(item.price || 0).toLocaleString('id-ID')} / porsi
                            {Number(item.addonTotal || 0) > 0 && (
                              <span className="text-[#B45309]">
                                {' '}
                                (termasuk add-on +Rp {Number(item.addonTotal).toLocaleString('id-ID')})
                              </span>
                            )}
                          </p>
                        </div>
                      </div>

                      {item.note && (
                        <div className="bg-[#FFFBEB] border border-[#FDE68A] rounded-xl px-2.5 py-1.5 text-[11px] font-medium text-[#92400E] leading-relaxed">
                          {item.note}
                        </div>
                      )}

                      <div className="flex items-center justify-between gap-2 pt-1 border-t border-zinc-100">
                        <button
                          type="button"
                          onClick={() => onEditItem?.(item)}
                          className="text-[11px] font-semibold text-[#52525B] hover:text-[#141414] inline-flex items-center gap-1.5 py-1 cursor-pointer transition-colors"
                        >
                          <SlidersHorizontal size={12} className="text-[#D97706]" />
                          <span>{item.note ? 'Ubah Add-on / Catatan' : 'Tambah Add-on / Catatan'}</span>
                        </button>

                        <div className="inline-flex items-center gap-1 bg-[#FAFAFA] border border-[#E5E5E5] rounded-lg p-0.5">
                          <button
                            type="button"
                            onClick={() => onUpdateItemQty?.(item.cartKey, -1)}
                            aria-label={item.qty === 1 ? 'Hapus item' : 'Kurangi jumlah'}
                            className={`w-7 h-7 rounded-md flex items-center justify-center cursor-pointer transition-colors ${
                              item.qty === 1
                                ? 'text-red-600 hover:bg-red-50'
                                : 'text-[#141414] hover:bg-zinc-200/70'
                            }`}
                          >
                            {item.qty === 1 ? <Trash2 size={12} /> : <Minus size={12} />}
                          </button>
                          <span className="font-mono text-xs font-bold w-6 text-center text-[#141414] tabular-nums">
                            {item.qty}
                          </span>
                          <button
                            type="button"
                            disabled={remaining <= 0}
                            onClick={() => onUpdateItemQty?.(item.cartKey, 1)}
                            aria-label="Tambah jumlah"
                            className="w-7 h-7 rounded-md text-[#141414] hover:bg-zinc-200/70 disabled:opacity-40 flex items-center justify-center cursor-pointer disabled:cursor-not-allowed transition-colors"
                          >
                            <Plus size={12} />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Catatan Umum Meja / Pesanan */}
              {typeof setOrderNote === 'function' && (
                <div className="bg-white border border-[#E5E5E5] rounded-2xl p-3.5 space-y-2.5">
                  <label className="text-[11px] font-bold uppercase tracking-wider text-[#52525B] flex items-center gap-1.5">
                    <MessageSquare size={12} className="text-[#D97706]" />
                    Catatan Tambahan Pesanan <span className="font-normal normal-case text-zinc-400">(opsional)</span>
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {QUICK_ORDER_NOTES.map((chip) => (
                      <button
                        key={chip}
                        type="button"
                        onClick={() => appendOrderQuickNote(chip)}
                        className="px-2.5 py-1 rounded-lg bg-[#FAFAFA] hover:bg-[#FEF3C7] border border-[#E5E5E5] hover:border-[#F59E0B] text-[11px] font-medium text-[#52525B] hover:text-[#141414] cursor-pointer transition-colors"
                      >
                        + {chip}
                      </button>
                    ))}
                  </div>
                  <input
                    type="text"
                    value={orderNote}
                    onChange={(e) => setOrderNote(e.target.value)}
                    placeholder="Contoh: kirim minuman dulu, minta piring tambahan..."
                    className="w-full h-11 bg-[#FAFAFA] focus:bg-white border border-[#E5E5E5] focus:border-[#F59E0B] focus:ring-2 focus:ring-[#F59E0B]/20 rounded-xl px-3 text-xs font-medium text-[#141414] focus:outline-none transition-all"
                  />
                </div>
              )}
            </>
          )}
        </div>

        {/* Fixed Footer (+ Safe Area iOS/Android) */}
        <div className="shrink-0 px-4 pt-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))] bg-white border-t border-[#E5E5E5] space-y-3">
          <div className="flex items-end justify-between gap-2 px-1">
            <div>
              <span className="text-xs font-semibold text-[#52525B] block">Total Tagihan</span>
              <span className="text-[11px] text-zinc-400">
                {paymentFlow === 'pay_later'
                  ? 'Tagihan dicatat • bayar di kasir saat selesai'
                  : 'Pembayaran via QRIS atau kasir'}
              </span>
            </div>
            <span className="font-mono text-lg font-extrabold text-[#141414] tabular-nums">
              Rp {totalAmount.toLocaleString('id-ID')}
            </span>
          </div>

          <button
            type="button"
            onClick={handleConfirmOrder}
            disabled={cart.length === 0 || isSubmitting}
            className={`w-full h-12 font-bold rounded-xl text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer ${
              cart.length > 0 && !isSubmitting
                ? 'bg-[#F59E0B] hover:bg-[#D97706] text-[#141414] active:scale-[0.98]'
                : 'bg-zinc-200 text-zinc-400 cursor-not-allowed'
            }`}
          >
            <CheckCircle2 size={17} />
            <span className="tabular-nums">
              {isSubmitting
                ? 'Mengirim Pesanan...'
                : `Kirim Pesanan • Rp ${totalAmount.toLocaleString('id-ID')}`}
            </span>
          </button>
        </div>
      </motion.div>
    </div>
  );
}
