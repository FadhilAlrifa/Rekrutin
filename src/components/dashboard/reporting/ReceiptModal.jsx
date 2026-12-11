import { motion, AnimatePresence } from 'framer-motion';
import { ArrowLeftRight, X } from 'lucide-react';
import { formatPaymentMethodLabel } from '../../../services/stockoService';

export default function ReceiptModal({
  selectedTx,
  onClose,
  formatDateTime,
  onOpenChangePayment
}) {
  if (!selectedTx) return null;

  const paymentHistory = Array.isArray(selectedTx.payment_method_history)
    ? selectedTx.payment_method_history
    : [];
  const latestChange = paymentHistory[0] || null;
  const canChangePayment =
    Boolean(onOpenChangePayment) &&
    selectedTx.kitchen_status !== 'cancelled_waste' &&
    selectedTx.payment_method !== 'refund_waste' &&
    Number(selectedTx.total_amount || 0) > 0;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="absolute inset-0 bg-zinc-900/60 backdrop-blur-sm cursor-pointer"
        />
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 15 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 15 }}
          className="relative w-full max-w-sm bg-white rounded-3xl p-6 shadow-2xl border border-[#E5E5E5] max-h-[90dvh] overflow-y-auto"
        >
          <button
            type="button"
            onClick={onClose}
            className="absolute top-4 right-4 w-8 h-8 rounded-full bg-zinc-100 text-zinc-500 hover:bg-zinc-200 flex items-center justify-center cursor-pointer"
          >
            <X size={16} />
          </button>

          <div className="text-center space-y-1 mb-6 mt-2">
            <img
              src="/logo-stocko.png"
              alt="Stocko Logo"
              className="w-12 h-12 object-contain mx-auto mb-3 grayscale opacity-80"
            />
            <h3 className="font-black text-zinc-900 text-lg">Stocko. POS</h3>
            <p className="text-[10px] text-zinc-400 font-mono">ID: {selectedTx.id}</p>
            <p className="text-[10px] text-zinc-400 font-medium tabular-nums">
              {formatDateTime(selectedTx.created_at)}
            </p>
            <p className="text-[11px] text-[#141414] font-bold pt-1">
              Kasir: {selectedTx.cashier_name || 'Kasir Aktif'}
            </p>
            {selectedTx.kitchen_status === 'cancelled_waste' && (
              <span className="inline-block font-mono text-[10px] font-bold bg-red-50 text-red-700 border border-red-200 px-2 py-0.5 rounded mt-1 tabular-nums">
                BATAL PASCA-PROSES (Waste: Rp{' '}
                {Number(selectedTx.waste_cost || 0).toLocaleString('id-ID')})
              </span>
            )}
          </div>

          <div className="border-t border-dashed border-zinc-300 py-4 space-y-3">
            {selectedTx.items &&
              selectedTx.items.map((item, i) => (
                <div key={i} className="flex justify-between text-xs text-zinc-700">
                  <div>
                    <p className="font-bold">{item.name}</p>
                    <p className="text-[10px] text-zinc-400 tabular-nums">
                      {item.qty} x Rp {Number(item.price).toLocaleString('id-ID')}
                    </p>
                  </div>
                  <div className="font-mono font-bold tabular-nums">
                    Rp {(Number(item.qty) * Number(item.price)).toLocaleString('id-ID')}
                  </div>
                </div>
              ))}
          </div>

          <div className="border-t border-dashed border-zinc-300 pt-4 flex justify-between items-center">
            <span className="text-sm font-extrabold text-[#141414]">Total Transaksi</span>
            <span className="text-base font-extrabold font-mono text-[#D97706] tabular-nums">
              Rp {Number(selectedTx.total_amount).toLocaleString('id-ID')}
            </span>
          </div>
          <div className="flex justify-between items-center pt-2">
            <span className="text-xs font-bold text-zinc-500 uppercase">Metode Pembayaran</span>
            <span className="text-xs font-black bg-[#FAFAFA] border border-[#E5E5E5] px-2.5 py-0.5 rounded-lg text-[#141414] uppercase tracking-wider">
              {formatPaymentMethodLabel(selectedTx.payment_method || 'cash')}
            </span>
          </div>

          {latestChange && (
            <div className="mt-3 bg-[#FFFBEB] border border-[#FDE68A] rounded-xl p-3 text-left space-y-1">
              <p className="font-mono text-[10px] font-extrabold uppercase text-[#B45309]">
                Diubah: {latestChange.fromLabel} → {latestChange.toLabel}
              </p>
              <p className="text-[11px] text-[#78350F] leading-snug">
                {latestChange.reason} ({latestChange.operatorName})
              </p>
            </div>
          )}

          {canChangePayment && (
            <button
              type="button"
              onClick={() => onOpenChangePayment(selectedTx)}
              className="mt-4 w-full py-2.5 px-4 rounded-xl bg-[#FEF3C7] hover:bg-[#F59E0B] border border-[#FDE68A] hover:border-[#F59E0B] text-[#141414] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <ArrowLeftRight size={14} /> Ganti Metode Pembayaran
            </button>
          )}

          <div className="mt-5 pt-4 border-t border-dashed border-zinc-200 text-center">
            <p className="text-[10px] text-zinc-400 font-medium uppercase tracking-widest">
              Terima Kasih
            </p>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
