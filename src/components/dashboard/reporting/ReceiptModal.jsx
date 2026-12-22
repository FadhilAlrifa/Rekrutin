import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ArrowLeftRight, Printer, X } from 'lucide-react';
import { formatPaymentMethodLabel } from '../../../services/stockoService';
import {
  printThermalReceipt58mm,
  printEscPosViaSerial,
  isDirectSerialSupported,
  getConnectedDirectPrinterLabel,
  resetCachedSerialPort
} from '../../../utils/thermalReceiptPrinter';

export default function ReceiptModal({
  selectedTx,
  onClose,
  formatDateTime,
  onOpenChangePayment
}) {
  const [isDirectPrinting, setIsDirectPrinting] = useState(false);
  const [printStatusMsg, setPrintStatusMsg] = useState(null);

  if (!selectedTx) return null;

  const activePrintStatus =
    printStatusMsg && printStatusMsg.txId === selectedTx.id ? printStatusMsg : null;

  const receiptPayload = {
    outlet: selectedTx.outlet || 'Sistem Kasir Pintar UMKM',
    date: formatDateTime(selectedTx.created_at),
    cashierName: selectedTx.cashier_name || 'Kasir Aktif',
    orderNumber: selectedTx.order_number || String(selectedTx.id || '').slice(0, 12),
    orderChannelLabel: selectedTx.table_number || 'Dine-In',
    cart: selectedTx.items || [],
    total: Number(selectedTx.total_amount || 0),
    paymentMethod: selectedTx.payment_method || 'cash',
    received: Number(selectedTx.total_amount || 0),
    change: 0
  };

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

          {activePrintStatus && (
            <div
              className={`mt-3 rounded-xl px-3 py-2 text-[11px] font-bold border ${
                activePrintStatus.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-red-50 border-red-200 text-red-700'
              }`}
            >
              {activePrintStatus.text}
            </div>
          )}

          <div className="mt-4 flex flex-col gap-2">
            {isDirectSerialSupported() ? (
              <>
                <button
                  type="button"
                  disabled={isDirectPrinting}
                  onClick={async () => {
                    setIsDirectPrinting(true);
                    setPrintStatusMsg(null);
                    try {
                      await printEscPosViaSerial(receiptPayload);
                      setPrintStatusMsg({
                        txId: selectedTx.id,
                        type: 'success',
                        text: 'Struk ulang 58mm berhasil dicetak ke EPPOS RPP02N.'
                      });
                    } catch (err) {
                      if (err?.name !== 'NotFoundError') {
                        setPrintStatusMsg({
                          txId: selectedTx.id,
                          type: 'error',
                          text: err?.message || 'Gagal mencetak ke printer thermal.'
                        });
                      }
                    } finally {
                      setIsDirectPrinting(false);
                    }
                  }}
                  className="w-full py-2.5 px-4 rounded-xl bg-[#141414] hover:bg-zinc-800 text-[#F59E0B] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60"
                  title="Cetak ulang langsung ESC/POS 58mm ke EPPOS RPP02N-CE42 (Bluetooth / USB)"
                >
                  <Printer size={14} />
                  {isDirectPrinting ? 'Mencetak...' : 'Cetak Ulang Struk Thermal'}
                </button>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={isDirectPrinting}
                    onClick={() => {
                      setPrintStatusMsg(null);
                      printThermalReceipt58mm(receiptPayload);
                    }}
                    className="flex-1 py-2 px-3 rounded-xl bg-zinc-50 hover:bg-zinc-100 border border-zinc-200 text-zinc-700 text-[11px] font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <Printer size={12} className="text-zinc-500 shrink-0" />
                    <span>Cetak via Browser / PDF (58mm)</span>
                  </button>
                  {getConnectedDirectPrinterLabel() && (
                    <button
                      type="button"
                      disabled={isDirectPrinting}
                      onClick={() => {
                        resetCachedSerialPort();
                        setPrintStatusMsg({
                          txId: selectedTx.id,
                          type: 'success',
                          text: 'Koneksi printer direset. Klik "Cetak Ulang Struk Thermal" untuk memilih port lain.'
                        });
                      }}
                      className="px-2.5 py-2 rounded-xl border border-zinc-200 bg-white hover:bg-zinc-50 text-[10.5px] font-bold text-zinc-600 cursor-pointer shrink-0 transition-colors"
                      title="Pilih ulang perangkat / port printer thermal"
                    >
                      Ganti Port
                    </button>
                  )}
                </div>
              </>
            ) : (
              <button
                type="button"
                onClick={() => printThermalReceipt58mm(receiptPayload)}
                className="w-full py-2.5 px-4 rounded-xl bg-[#141414] hover:bg-zinc-800 text-[#F59E0B] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <Printer size={14} /> Cetak Ulang Struk (58mm)
              </button>
            )}

            {canChangePayment && (
              <button
                type="button"
                onClick={() => onOpenChangePayment(selectedTx)}
                className="w-full py-2.5 px-4 rounded-xl bg-[#FEF3C7] hover:bg-[#F59E0B] border border-[#FDE68A] hover:border-[#F59E0B] text-[#141414] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <ArrowLeftRight size={14} /> Ganti Metode Pembayaran
              </button>
            )}
          </div>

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
