import { useState } from 'react';
import { Receipt, Eye, Calendar, MapPin, ArrowLeftRight } from 'lucide-react';
import { formatPaymentMethodLabel } from '../../../services/stockoService';

export default function TransactionHistory({
  transactions,
  formatDateTime,
  onSelectTx,
  onChangePaymentTx
}) {
  const [selectedDate, setSelectedDate] = useState('');

  // Logika filter transaksi berdasarkan tanggal lokal yang dipilih pada input date
  const filteredByDateTransactions = transactions.filter(tx => {
    if (!selectedDate) return true;
    const txDate = new Date(tx.created_at);
    const localISODate = new Date(txDate.getTime() - (txDate.getTimezoneOffset() * 60000)).toISOString().split('T')[0];
    return localISODate === selectedDate;
  });

  return (
    <div className="bg-white border border-zinc-200 rounded-2xl p-4 sm:p-6 shadow-sm space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-zinc-100">
        <h3 className="text-sm font-extrabold text-[#141414] flex items-center gap-2">
          <Receipt size={16} className="text-[#D97706]"/> Riwayat Transaksi Terbaru
        </h3>

        {/* Input Filter Berdasarkan Hari / Tanggal */}
        <div className="flex items-center gap-2 bg-[#FAFAFA] border border-zinc-200 rounded-xl px-3 py-1.5 w-full sm:w-auto">
          <Calendar size={14} className="text-zinc-400 shrink-0" />
          <input 
            type="date" 
            value={selectedDate} 
            onChange={(e) => setSelectedDate(e.target.value)} 
            className="bg-transparent text-xs font-bold text-[#141414] focus:outline-none cursor-pointer flex-1 sm:flex-none min-w-0"
          />
          {selectedDate && (
            <button 
              type="button"
              onClick={() => setSelectedDate('')} 
              className="text-[10px] font-bold text-red-600 hover:underline ml-1 cursor-pointer shrink-0"
              title="Reset Filter Tanggal"
            >
              Reset
            </button>
          )}
        </div>
      </div>

      {filteredByDateTransactions.length === 0 ? (
        <p className="text-xs text-[#52525B] font-medium text-center py-6">
          {selectedDate ? `Tidak ada transaksi pada tanggal ${selectedDate}.` : "Belum ada data transaksi."}
        </p>
      ) : (
        <>
          {/* Mobile Card List (< sm) agar nyaman tanpa scroll horizontal */}
          <div className="sm:hidden space-y-2.5 max-h-[380px] overflow-y-auto pr-0.5">
            {filteredByDateTransactions.slice(0, 50).map((tx, idx) => {
              const latestChange = Array.isArray(tx.payment_method_history)
                ? tx.payment_method_history[0]
                : null;
              const canChangePayment =
                Boolean(onChangePaymentTx) &&
                tx.kitchen_status !== 'cancelled_waste' &&
                tx.payment_method !== 'refund_waste' &&
                Number(tx.total_amount || 0) > 0;

              return (
                <div
                  key={tx.id || idx}
                  className="bg-[#FAFAFA] border border-zinc-200 rounded-xl p-3 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-mono text-[10px] font-semibold text-[#52525B] tabular-nums">
                        {formatDateTime(tx.created_at)}
                      </p>
                      <span className="mt-1 inline-flex items-center gap-1 bg-[#FEF3C7] text-[#B45309] border border-[#FDE68A] px-2 py-0.5 rounded-md font-mono text-[10px] font-bold max-w-full truncate">
                        <MapPin size={10} className="shrink-0" />
                        <span className="truncate">
                          {tx.table_number || 'Takeaway / Kasir'} • {tx.cashier_name || 'Kasir'}
                        </span>
                      </span>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="font-mono text-sm font-extrabold text-[#141414] tabular-nums">
                        Rp {Number(tx.total_amount).toLocaleString('id-ID')}
                      </p>
                      <span className="inline-block mt-0.5 px-1.5 py-0.5 rounded bg-white border border-zinc-200 font-mono text-[9px] font-bold text-[#52525B] uppercase tracking-wider">
                        {formatPaymentMethodLabel(tx.payment_method || 'cash')}
                      </span>
                    </div>
                  </div>

                  {latestChange && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#FEF3C7] border border-[#FDE68A] font-mono text-[9px] font-bold text-[#B45309]">
                      Diubah: {latestChange.fromLabel} → {latestChange.toLabel}
                    </span>
                  )}

                  <div className="flex items-center justify-end gap-2 pt-2 border-t border-zinc-200/70">
                    {canChangePayment && (
                      <button
                        type="button"
                        onClick={() => onChangePaymentTx(tx)}
                        className="min-h-[34px] px-3 py-1 bg-[#FFFBEB] border border-[#FDE68A] text-[#B45309] hover:bg-[#F59E0B] hover:border-[#F59E0B] hover:text-[#141414] rounded-lg text-[11px] font-bold cursor-pointer inline-flex items-center gap-1 transition-colors"
                      >
                        <ArrowLeftRight size={11} /> Ganti Bayar
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onSelectTx(tx)}
                      className="min-h-[34px] px-3 py-1 bg-white border border-zinc-200 text-[#141414] hover:bg-[#141414] hover:text-white rounded-lg text-[11px] font-bold cursor-pointer inline-flex items-center gap-1 transition-colors"
                    >
                      <Eye size={12} /> Lihat Nota
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Desktop & Tablet Table (>= sm) */}
          <div className="hidden sm:block overflow-x-auto overflow-y-auto max-h-[340px] hide-scrollbar pr-1">
            <table className="w-full text-left border-collapse min-w-[500px]">
              <thead>
                <tr className="border-b border-zinc-200 font-mono text-[10px] font-bold uppercase text-[#52525B] sticky top-0 bg-white z-10">
                  <th className="pb-3 px-2">Waktu</th>
                  <th className="pb-3 px-2">Sumber / Meja</th>
                  <th className="pb-3 px-2">Total &amp; Metode</th>
                  <th className="pb-3 px-2 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 text-xs font-medium">
                {filteredByDateTransactions.slice(0, 50).map((tx, idx) => {
                  const latestChange = Array.isArray(tx.payment_method_history)
                    ? tx.payment_method_history[0]
                    : null;
                  const canChangePayment =
                    Boolean(onChangePaymentTx) &&
                    tx.kitchen_status !== 'cancelled_waste' &&
                    tx.payment_method !== 'refund_waste' &&
                    Number(tx.total_amount || 0) > 0;

                  return (
                    <tr key={tx.id || idx} className="hover:bg-[#FAFAFA] transition-colors">
                      <td className="py-3 px-2 text-[#52525B] font-medium tabular-nums whitespace-nowrap">
                        {formatDateTime(tx.created_at)}
                      </td>
                      <td className="py-3 px-2">
                        <span className="inline-flex items-center gap-1 bg-[#FEF3C7] text-[#B45309] border border-[#FDE68A] px-2.5 py-1 rounded-lg font-mono text-[10px] font-bold">
                          <MapPin size={10} /> {tx.table_number || 'Takeaway / Kasir'} • {tx.cashier_name || 'Kasir'}
                        </span>
                      </td>
                      <td className="py-3 px-2">
                        <div className="font-mono font-bold text-[#141414] tabular-nums whitespace-nowrap">
                          Rp {Number(tx.total_amount).toLocaleString('id-ID')}
                        </div>
                        <div className="flex items-center gap-1.5 flex-wrap mt-1">
                          <span className="inline-block px-1.5 py-0.5 rounded bg-[#FAFAFA] border border-zinc-200 font-mono text-[9px] font-bold text-[#52525B] uppercase tracking-wider">
                            {formatPaymentMethodLabel(tx.payment_method || 'cash')}
                          </span>
                          {latestChange && (
                            <span
                              title={`Alasan: ${latestChange.reason || '-'} (${latestChange.operatorName || 'Kasir'})`}
                              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#FEF3C7] border border-[#FDE68A] font-mono text-[9px] font-bold text-[#B45309]"
                            >
                              Diubah: {latestChange.fromLabel} → {latestChange.toLabel}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-2 text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          {canChangePayment && (
                            <button
                              type="button"
                              onClick={() => onChangePaymentTx(tx)}
                              title="Ganti Metode Pembayaran"
                              className="px-2.5 py-1.5 bg-[#FFFBEB] border border-[#FDE68A] text-[#B45309] hover:bg-[#F59E0B] hover:border-[#F59E0B] hover:text-[#141414] rounded-lg text-[10px] font-bold cursor-pointer inline-flex items-center gap-1 transition-colors whitespace-nowrap"
                            >
                              <ArrowLeftRight size={11} /> Ganti
                            </button>
                          )}
                          <button 
                            type="button"
                            onClick={() => onSelectTx(tx)}
                            className="px-2.5 py-1.5 bg-[#FAFAFA] border border-zinc-200 text-[#141414] hover:bg-[#141414] hover:text-white rounded-lg text-[10px] font-bold cursor-pointer inline-flex items-center gap-1 transition-colors whitespace-nowrap"
                          >
                            <Eye size={12}/> Nota
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}