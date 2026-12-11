import { useState } from 'react';
import {
  ChefHat,
  Clock,
  CheckCircle2,
  Flame,
  FileEdit,
  XCircle,
  Wallet,
  Globe,
  UserCheck,
  Receipt,
  Package,
  ArrowLeftRight,
  Search
} from 'lucide-react';
import {
  ORDER_CHANNEL_LABELS,
  PAYMENT_FLOW_LABELS,
  getOrderStatusMeta
} from '../../../utils/orderStateMachine';
import { formatPaymentMethodLabel } from '../../../services/stockoService';

export default function KitchenOrdersDrawer({
  orders = [],
  merchantSettings,
  businessType = 'fnb',
  onTransitionStatus,
  onOpenModify,
  onOpenCancel,
  onSettleOpenBill,
  onOpenChangePayment,
  onReceiveClosedKitchenDemo,
  onViewReceipt
}) {
  const isRetail = businessType === 'retail';
  const [viewFilter, setViewFilter] = useState('active'); // 'active' | 'history'
  const [statusPill, setStatusPill] = useState('all'); // 'all' | 'queued' | 'preparing' | 'ready' | 'unpaid'
  const [searchQuery, setSearchQuery] = useState('');

  const activeOrders = orders.filter(
    (o) =>
      o.kitchenStatus !== 'served' &&
      o.kitchenStatus !== 'cancelled' &&
      o.kitchenStatus !== 'cancelled_waste' ||
      (o.paymentStatus === 'unpaid' && o.kitchenStatus === 'served')
  );

  const historyOrders = orders.filter(
    (o) =>
      (o.kitchenStatus === 'served' && o.paymentStatus !== 'unpaid') ||
      o.kitchenStatus === 'cancelled' ||
      o.kitchenStatus === 'cancelled_waste'
  );

  const baseDisplayedOrders = viewFilter === 'active' ? activeOrders : historyOrders;
  const displayedOrders = baseDisplayedOrders.filter((o) => {
    if (viewFilter === 'active' && statusPill !== 'all') {
      if (statusPill === 'unpaid' && o.paymentStatus !== 'unpaid') return false;
      if (statusPill !== 'unpaid' && o.kitchenStatus !== statusPill) return false;
    }
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    const matchNumber = String(o.orderNumber || '').toLowerCase().includes(q);
    const matchTable = String(o.tableNumber || '').toLowerCase().includes(q);
    const matchItem = (o.items || []).some((it) =>
      String(it.name || '').toLowerCase().includes(q)
    );
    return matchNumber || matchTable || matchItem;
  });

  const activeStatusCounts = {
    all: activeOrders.length,
    queued: activeOrders.filter((o) => o.kitchenStatus === 'queued').length,
    preparing: activeOrders.filter((o) => o.kitchenStatus === 'preparing').length,
    ready: activeOrders.filter((o) => o.kitchenStatus === 'ready').length,
    unpaid: activeOrders.filter((o) => o.paymentStatus === 'unpaid').length
  };

  const formatTime = (iso) => {
    if (!iso) return '-';
    return new Date(iso).toLocaleTimeString('id-ID', {
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  return (
    <div className="space-y-4">
      {/* Header Bar */}
      <div className="bg-white border border-zinc-200 rounded-2xl p-4 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#141414] text-[#F59E0B] flex items-center justify-center shrink-0">
            {isRetail ? <Receipt size={19} /> : <ChefHat size={19} />}
          </div>
          <div>
            <h2 className="text-sm font-extrabold text-[#141414]">
              {isRetail ? 'Antrean Online Order & Riwayat Nota' : 'Antrean Dapur (KDS) & Open Bill'}
            </h2>
            <p className="text-[11px] text-[#52525B] font-medium">
              {isRetail
                ? 'Siapkan pesanan online, cetak ulang struk, revisi nota barang, atau proses retur.'
                : 'Kelola status masak, pembayaran Open Bill, Nota Coret, dan pembatalan (Kondisi A/B).'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {merchantSettings?.closedKitchenEnabled && (
            <button
              type="button"
              onClick={onReceiveClosedKitchenDemo}
              className="px-3.5 py-2 rounded-xl bg-[#FEF3C7] hover:bg-[#FDE68A] border border-[#FDE68A] text-[#B45309] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <Globe size={14} /> Terima Online Order
            </button>
          )}

          <div className="flex items-center bg-zinc-200/70 p-1 rounded-xl">
            <button
              type="button"
              onClick={() => setViewFilter('active')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-all ${
                viewFilter === 'active'
                  ? 'bg-[#141414] text-[#F59E0B]'
                  : 'text-[#52525B] hover:text-[#141414]'
              }`}
            >
              Aktif ({activeOrders.length})
            </button>
            <button
              type="button"
              onClick={() => setViewFilter('history')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-all ${
                viewFilter === 'history'
                  ? 'bg-[#141414] text-[#F59E0B]'
                  : 'text-[#52525B] hover:text-[#141414]'
              }`}
            >
              Selesai / Batal ({historyOrders.length})
            </button>
          </div>
        </div>
      </div>

      {/* Filter Cepat Status & Pencarian Meja/Order (Membantu Kasir Saat Antrean Ramai) */}
      <div className="bg-white border border-zinc-200 rounded-2xl p-3.5 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-3">
        {viewFilter === 'active' ? (
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { id: 'all', label: 'Semua' },
              { id: 'queued', label: isRetail ? 'Menunggu' : 'Antrean' },
              { id: 'preparing', label: isRetail ? 'Disiapkan' : 'Dimasak' },
              { id: 'ready', label: isRetail ? 'Siap Diambil' : 'Siap Saji' },
              ...(!isRetail ? [{ id: 'unpaid', label: 'Belum Bayar' }] : [])
            ].map((pill) => {
              const active = statusPill === pill.id;
              const cnt = activeStatusCounts[pill.id] || 0;
              return (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => setStatusPill(pill.id)}
                  className={`px-3 py-1.5 rounded-xl text-[11px] font-bold border transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                    active
                      ? 'bg-[#FEF3C7] border-[#F59E0B] text-[#141414]'
                      : 'bg-[#FAFAFA] border-[#E5E5E5] text-[#52525B] hover:text-[#141414]'
                  }`}
                >
                  <span>{pill.label}</span>
                  <span className="font-mono text-[10px] tabular-nums opacity-75">{cnt}</span>
                </button>
              );
            })}
          </div>
        ) : (
          <span className="text-xs font-bold text-[#52525B] px-1">
            Menampilkan riwayat pesanan selesai &amp; batal
          </span>
        )}

        <div className="relative w-full md:w-64 shrink-0">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari meja, no. order, atau menu..."
            className="w-full bg-[#FAFAFA] border border-[#E5E5E5] rounded-xl pl-9 pr-3 py-1.5 text-xs font-semibold text-[#141414] focus:outline-none focus:bg-white focus:border-[#F59E0B]"
          />
        </div>
      </div>

      {/* Grid Kartu Order */}
      {displayedOrders.length === 0 ? (
        <div className="bg-white border border-zinc-200 rounded-2xl p-12 text-center space-y-2">
          {isRetail ? (
            <Receipt size={32} className="mx-auto text-zinc-300" />
          ) : (
            <ChefHat size={32} className="mx-auto text-zinc-300" />
          )}
          <p className="text-sm font-bold text-[#141414]">
            {viewFilter === 'active'
              ? isRetail
                ? 'Belum ada Online Order yang perlu disiapkan'
                : 'Belum ada antrean dapur atau Open Bill aktif'
              : isRetail
              ? 'Belum ada riwayat nota / batal'
              : 'Belum ada riwayat order dapur / batal'}
          </p>
          <p className="text-xs text-[#52525B]">
            {isRetail
              ? 'Transaksi kasir langsung otomatis tercatat sebagai Selesai. Gunakan Terima Online Order jika ada pesanan online.'
              : 'Buat transaksi dari tab Katalog POS atau klik Terima Online Order.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {displayedOrders.map((order) => {
            const kMeta = getOrderStatusMeta(order.kitchenStatus, businessType);
            const isClosedOrCancelled =
              order.kitchenStatus === 'cancelled' || order.kitchenStatus === 'cancelled_waste';
            const channelText =
              isRetail && order.orderChannel === 'take_away'
                ? 'Belanja di Toko'
                : ORDER_CHANNEL_LABELS[order.orderChannel] || order.orderChannel;

            return (
              <div
                key={order.id}
                className={`bg-white border rounded-2xl p-5 shadow-sm flex flex-col justify-between space-y-4 ${
                  order.paymentStatus === 'unpaid' && !isClosedOrCancelled
                    ? 'border-[#F59E0B]'
                    : order.kitchenStatus === 'cancelled_waste'
                    ? 'border-red-200'
                    : 'border-zinc-200'
                }`}
              >
                <div className="space-y-3">
                  {/* Top Meta */}
                  <div className="flex items-start justify-between gap-2 border-b border-zinc-100 pb-3">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono text-xs font-extrabold text-[#141414]">
                          {order.orderNumber}
                        </span>
                        <span className={`font-mono text-[10px] font-bold px-2 py-0.5 rounded-md border ${kMeta.badgeClass}`}>
                          {kMeta.label}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#52525B] font-medium mt-1 flex items-center gap-2 flex-wrap">
                        <span className="inline-flex items-center gap-1">
                          <Clock size={11} /> {formatTime(order.createdAt)}
                        </span>
                        <span>•</span>
                        <span>{channelText}</span>
                        <span>•</span>
                        <span>{order.tableNumber}</span>
                      </p>
                    </div>

                    <span
                      className={`font-mono text-[10px] font-bold px-2 py-1 rounded-lg border uppercase shrink-0 ${
                        order.paymentStatus === 'paid'
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : order.paymentStatus === 'refunded'
                          ? 'bg-zinc-100 text-[#52525B] border-zinc-200'
                          : 'bg-[#FEF3C7] text-[#B45309] border-[#FDE68A]'
                      }`}
                    >
                      {order.paymentStatus}
                    </span>
                  </div>

                  {/* Cashier & Flow Badges */}
                  <div className="flex items-center justify-between gap-2 text-[10px] font-mono text-[#52525B] flex-wrap">
                    <span className="inline-flex items-center gap-1 font-bold text-[#141414]">
                      <UserCheck size={12} className="text-[#D97706]" /> {order.cashierName || 'Kasir'}
                    </span>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {order.paymentStatus === 'paid' && (
                        <span className="bg-white border border-zinc-200 px-2 py-0.5 rounded font-bold text-[#141414] uppercase">
                          {formatPaymentMethodLabel(order.paymentMethod || 'cash')}
                        </span>
                      )}
                      <span className="bg-[#FAFAFA] border border-zinc-200 px-2 py-0.5 rounded">
                        {PAYMENT_FLOW_LABELS[order.paymentFlow] || order.paymentFlow}
                      </span>
                    </div>
                  </div>

                  {Array.isArray(order.paymentMethodHistory) && order.paymentMethodHistory.length > 0 && (
                    <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#FEF3C7] border border-[#FDE68A] font-mono text-[10px] font-bold text-[#B45309]">
                      <ArrowLeftRight size={11} />
                      Diubah: {order.paymentMethodHistory[0].fromLabel} → {order.paymentMethodHistory[0].toLabel}
                    </div>
                  )}

                  {/* Item Pesanan */}
                  <div className="bg-[#FAFAFA] border border-zinc-200 rounded-xl p-3 space-y-1.5">
                    {(order.items || []).map((item, idx) => (
                      <div key={idx} className="flex justify-between text-xs">
                        <span className="font-semibold text-[#141414]">
                          <span className="font-mono font-extrabold text-[#B45309] mr-1.5">
                            {item.qty}x
                          </span>
                          {item.name}
                        </span>
                        <span className="font-mono font-bold text-[#52525B]">
                          Rp {((Number(item.price) || 0) * (Number(item.qty) || 0)).toLocaleString('id-ID')}
                        </span>
                      </div>
                    ))}
                  </div>

                  {/* Transparansi Nota Coret / Riwayat Revisi */}
                  {Array.isArray(order.revisionHistory) && order.revisionHistory.length > 0 && (
                    <div className="bg-[#FEF3C7]/60 border border-[#FDE68A] rounded-xl p-2.5 space-y-1">
                      <p className="font-mono text-[9px] font-bold uppercase text-[#B45309]">
                        Jejak Revisi / Pembatalan ({order.revisionHistory.length})
                      </p>
                      {order.revisionHistory.slice(0, 2).map((rev) => (
                        <p key={rev.id} className="text-[10px] text-[#78350F] leading-snug">
                          • <span className="font-bold">{rev.summary}</span> — {rev.reason} (
                          {rev.operatorName})
                        </p>
                      ))}
                    </div>
                  )}

                  {/* Waste Cost Info jika Cancelled Waste */}
                  {order.kitchenStatus === 'cancelled_waste' && (
                    <div className="bg-red-50 border border-red-200 rounded-xl p-2.5 text-[11px] text-red-700 font-semibold">
                      {isRetail ? 'Kerugian Barang Rusak / Retur:' : 'Kerugian Waste HPP Tercatat:'}{' '}
                      <span className="font-mono font-extrabold">Rp {Number(order.wasteCost || 0).toLocaleString('id-ID')}</span>
                    </div>
                  )}
                </div>

                {/* Footer Total & Actions */}
                <div className="pt-3 border-t border-zinc-100 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-[#52525B]">Total Tagihan</span>
                    <span
                      className={`font-mono text-base font-extrabold ${
                        isClosedOrCancelled ? 'line-through text-zinc-400' : 'text-[#141414]'
                      }`}
                    >
                      Rp {Number(order.totalAmount || 0).toLocaleString('id-ID')}
                    </span>
                  </div>

                  {!isClosedOrCancelled && (
                    <div className="flex flex-wrap gap-1.5">
                      {order.kitchenStatus === 'queued' && (
                        <>
                          <button
                            type="button"
                            onClick={() => onTransitionStatus(order, 'preparing')}
                            className="flex-1 px-3 py-2 rounded-xl bg-[#141414] hover:bg-zinc-800 text-[#F59E0B] text-[11px] font-extrabold inline-flex items-center justify-center gap-1 cursor-pointer"
                          >
                            {isRetail ? <Package size={13} /> : <Flame size={13} />}{' '}
                            {isRetail ? 'Siapkan Barang' : 'Mulai Masak'}
                          </button>
                          <button
                            type="button"
                            onClick={() => onTransitionStatus(order, 'served')}
                            title="Langsung selesaikan pesanan dalam 1 klik"
                            className="px-2.5 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-600 border border-emerald-200 hover:border-emerald-600 text-emerald-700 hover:text-white text-[11px] font-extrabold inline-flex items-center justify-center gap-1 cursor-pointer transition-colors"
                          >
                            <CheckCircle2 size={13} /> Selesai
                          </button>
                        </>
                      )}
                      {order.kitchenStatus === 'preparing' && (
                        <>
                          <button
                            type="button"
                            onClick={() => onTransitionStatus(order, 'ready')}
                            className="flex-1 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-extrabold inline-flex items-center justify-center gap-1 cursor-pointer"
                          >
                            <CheckCircle2 size={13} /> {isRetail ? 'Siap Diambil' : 'Siap Saji'}
                          </button>
                          <button
                            type="button"
                            onClick={() => onTransitionStatus(order, 'served')}
                            title="Langsung selesaikan penyajian dalam 1 klik"
                            className="px-2.5 py-2 rounded-xl bg-[#FAFAFA] hover:bg-[#141414] border border-zinc-200 hover:border-[#141414] text-[#141414] hover:text-[#F59E0B] text-[11px] font-extrabold inline-flex items-center justify-center gap-1 cursor-pointer transition-colors"
                          >
                            <CheckCircle2 size={13} /> Selesai
                          </button>
                        </>
                      )}
                      {order.kitchenStatus === 'ready' && (
                        <button
                          type="button"
                          onClick={() => onTransitionStatus(order, 'served')}
                          className="flex-1 px-3 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-white text-[11px] font-extrabold inline-flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <CheckCircle2 size={13} /> {isRetail ? 'Selesai / Diserahkan' : 'Selesai Saji'}
                        </button>
                      )}

                      {!isRetail && order.paymentStatus === 'unpaid' && (
                        <button
                          type="button"
                          onClick={() => onSettleOpenBill(order)}
                          className="flex-1 px-3 py-2 rounded-xl bg-[#F59E0B] hover:bg-[#D97706] text-[#141414] text-[11px] font-extrabold inline-flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <Wallet size={13} /> Bayar Bill
                        </button>
                      )}

                      {order.kitchenStatus === 'served' && (
                        <button
                          type="button"
                          onClick={() => onViewReceipt(order)}
                          className="flex-1 px-3 py-2 rounded-xl bg-[#FAFAFA] hover:bg-zinc-100 border border-zinc-200 text-[#141414] text-[11px] font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <Receipt size={13} /> Lihat Nota
                        </button>
                      )}

                      {order.paymentStatus === 'paid' && onOpenChangePayment && (
                        <button
                          type="button"
                          onClick={() => onOpenChangePayment(order)}
                          className="px-2.5 py-2 rounded-xl bg-[#FFFBEB] hover:bg-[#F59E0B] border border-[#FDE68A] hover:border-[#F59E0B] text-[#B45309] hover:text-[#141414] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer transition-colors"
                          title="Ganti Metode Pembayaran (QRIS / Tunai / Kartu)"
                        >
                          <ArrowLeftRight size={13} /> Ganti Bayar
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => onOpenModify(order)}
                        className="px-2.5 py-2 rounded-xl bg-[#FAFAFA] hover:bg-zinc-100 border border-zinc-200 text-[#141414] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                        title="Nota Coret / Tambah Item"
                      >
                        <FileEdit size={13} /> Coret
                      </button>

                      <button
                        type="button"
                        onClick={() => onOpenCancel(order)}
                        className="px-2.5 py-2 rounded-xl bg-red-50 hover:bg-red-100 border border-red-200 text-red-700 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                        title="Batalkan Pesanan"
                      >
                        <XCircle size={13} /> Batal
                      </button>
                    </div>
                  )}

                  {isClosedOrCancelled && (
                    <button
                      type="button"
                      onClick={() => onViewReceipt(order)}
                      className="w-full py-2 rounded-xl bg-[#FAFAFA] hover:bg-zinc-100 border border-zinc-200 text-[#141414] text-[11px] font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Receipt size={13} /> Lihat Detail Nota
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
