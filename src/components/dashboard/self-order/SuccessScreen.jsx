import { motion } from 'framer-motion';
import { CheckCircle2, MapPin, Plus, RotateCcw } from 'lucide-react';

export default function SuccessScreen({
  tableLabel = '',
  orderSummary = null,
  paymentFlow = 'pay_first',
  onOrderMore,
  onReset
}) {
  const displayTable = orderSummary?.tableLabel || tableLabel || 'Meja Anda';

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22 }}
      className="flex flex-col items-center justify-center flex-1 px-4 py-8 bg-[#FAFAFA]"
    >
      <div className="bg-white w-full max-w-md rounded-2xl p-6 sm:p-7 border border-[#E5E5E5] text-center space-y-5">
        <div className="w-16 h-16 bg-emerald-50 border border-emerald-200 text-emerald-600 rounded-2xl flex items-center justify-center mx-auto">
          <CheckCircle2 size={34} />
        </div>

        <div className="space-y-1.5">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold bg-[#FAFAFA] border border-[#E5E5E5] text-[#141414] px-3 py-1 rounded-full">
            <MapPin size={11} className="text-[#D97706]" />
            <span>{displayTable}</span>
            {orderSummary?.customerName && <span>• {orderSummary.customerName}</span>}
          </span>
          <h2 className="text-xl font-extrabold text-[#141414] tracking-tight pt-1">
            Pesanan Diterima
          </h2>
          <p className="text-xs text-[#52525B] leading-relaxed">
            Pesanan Anda sudah masuk dan sedang disiapkan.{' '}
            {paymentFlow === 'pay_later'
              ? 'Tagihan akan digabungkan pada meja Anda dan dapat dibayar di kasir.'
              : 'Silakan selesaikan pembayaran sesuai instruksi kasir atau QRIS.'}
          </p>
        </div>

        {orderSummary && (
          <div className="bg-[#FAFAFA] border border-[#E5E5E5] rounded-xl p-3.5 space-y-1.5 text-xs">
            {orderSummary.orderNumber && (
              <div className="flex items-center justify-between text-[#52525B] pb-1 border-b border-[#E5E5E5]">
                <span>Nomor Pesanan</span>
                <span className="font-mono font-extrabold text-[#141414] tabular-nums">
                  {orderSummary.orderNumber}
                </span>
              </div>
            )}
            <div className="flex items-center justify-between text-[#52525B]">
              <span>Jumlah Pesanan</span>
              <span className="font-mono font-bold text-[#141414] tabular-nums">
                {orderSummary.totalItems} item
              </span>
            </div>
            {orderSummary.customizedCount > 0 && (
              <div className="flex items-center justify-between text-[#52525B]">
                <span>Catatan / Add-on</span>
                <span className="font-semibold text-[#B45309] tabular-nums">
                  {orderSummary.customizedCount} item khusus
                </span>
              </div>
            )}
            <div className="flex items-center justify-between pt-1.5 border-t border-[#E5E5E5]">
              <span className="font-bold text-[#141414]">Total</span>
              <span className="font-mono font-extrabold text-sm text-[#141414] tabular-nums">
                Rp {Number(orderSummary.totalAmount || 0).toLocaleString('id-ID')}
              </span>
            </div>
          </div>
        )}

        <div className="space-y-2 pt-1">
          {onOrderMore && (
            <button
              type="button"
              onClick={onOrderMore}
              className="w-full h-11 bg-[#F59E0B] hover:bg-[#D97706] text-[#141414] font-bold rounded-xl text-xs inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer active:scale-[0.98]"
            >
              <Plus size={15} />
              <span>Pesan Menu Tambahan</span>
            </button>
          )}
          <button
            type="button"
            onClick={onReset}
            className="w-full h-10 bg-white hover:bg-[#FAFAFA] border border-[#E5E5E5] text-[#52525B] hover:text-[#141414] font-semibold rounded-xl text-xs inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
          >
            <RotateCcw size={13} />
            <span>Selesai / Ganti Meja</span>
          </button>
        </div>
      </div>
    </motion.div>
  );
}
