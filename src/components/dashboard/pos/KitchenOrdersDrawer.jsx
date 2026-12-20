import { useMemo, useState } from 'react';
import {
  Clock,
  FileEdit,
  XCircle,
  Wallet,
  Globe,
  User,
  Receipt,
  ArrowLeftRight,
  Search,
  X,
  LayoutGrid,
  List,
  MapPin,
  QrCode
} from 'lucide-react';
import { ORDER_CHANNEL_LABELS } from '../../../utils/orderStateMachine';
import { formatPaymentMethodLabel } from '../../../services/stockoService';

function formatCleanTable(rawTable = '') {
  const text = String(rawTable || '').trim();
  if (!text) return 'Kasir';
  // Hindari duplikasi seperti "Meja 02 • Kasir Utama"
  const cleaned = text.replace(/\s*•\s*Kasir Utama$/i, '').trim();
  return cleaned || text;
}

function formatChannelLabel(channel, isRetail) {
  if (isRetail && channel === 'take_away') return 'Belanja di Toko';
  if (channel === 'dine_in') return 'Makan di Tempat';
  if (channel === 'take_away') return 'Bawa Pulang';
  if (channel === 'online_closed_kitchen') return 'Online Order';
  return ORDER_CHANNEL_LABELS[channel] || channel || 'Langsung';
}

function isQrSelfOrder(order) {
  if (!order) return false;
  if (order.cashierId === 'self-order-qr' || order.cashierRole === 'self_order') return true;
  return String(order.cashierName || '').toLowerCase().includes('qr meja');
}

export default function KitchenOrdersDrawer({
  orders = [],
  merchantSettings,
  businessType = 'fnb',
  onOpenModify,
  onOpenCancel,
  onSettleOpenBill,
  onOpenChangePayment,
  onReceiveClosedKitchenDemo,
  onViewReceipt
}) {
  const isRetail = businessType === 'retail';
  const [viewFilter, setViewFilter] = useState('active'); // 'active' | 'cancelled'
  const [paymentPill, setPaymentPill] = useState('all'); // 'all' | 'unpaid' | 'paid'
  const [viewMode, setViewMode] = useState('grid'); // 'grid' | 'table'
  const [searchQuery, setSearchQuery] = useState('');

  const activeOrders = useMemo(
    () =>
      orders.filter(
        (o) => o.kitchenStatus !== 'cancelled' && o.kitchenStatus !== 'cancelled_waste'
      ),
    [orders]
  );

  const cancelledOrders = useMemo(
    () =>
      orders.filter(
        (o) => o.kitchenStatus === 'cancelled' || o.kitchenStatus === 'cancelled_waste'
      ),
    [orders]
  );

  const displayedOrders = useMemo(() => {
    const base = viewFilter === 'active' ? activeOrders : cancelledOrders;
    const q = searchQuery.trim().toLowerCase();

    return base.filter((o) => {
      if (viewFilter === 'active' && paymentPill !== 'all') {
        if (paymentPill === 'unpaid' && o.paymentStatus !== 'unpaid') return false;
        if (paymentPill === 'paid' && o.paymentStatus !== 'paid') return false;
      }
      if (!q) return true;
      const matchNumber = String(o.orderNumber || '').toLowerCase().includes(q);
      const matchTable = String(o.tableNumber || '').toLowerCase().includes(q);
      const matchCustomer = String(o.customerName || '').toLowerCase().includes(q);
      const matchCashier = String(o.cashierName || '').toLowerCase().includes(q);
      const matchItem = (o.items || []).some((it) =>
        String(it.name || '').toLowerCase().includes(q)
      );
      return matchNumber || matchTable || matchCustomer || matchCashier || matchItem;
    });
  }, [viewFilter, activeOrders, cancelledOrders, paymentPill, searchQuery]);

  const paymentCounts = useMemo(
    () => ({
      all: activeOrders.length,
      unpaid: activeOrders.filter((o) => o.paymentStatus === 'unpaid').length,
      paid: activeOrders.filter((o) => o.paymentStatus === 'paid').length
    }),
    [activeOrders]
  );

  const activeTotalAmount = useMemo(
    () =>
      displayedOrders.reduce(
        (sum, o) =>
          o.kitchenStatus === 'cancelled' || o.kitchenStatus === 'cancelled_waste'
            ? sum
            : sum + Number(o.totalAmount || 0),
        0
      ),
    [displayedOrders]
  );

  const formatTime = (iso) => {
    if (!iso) return '-';
    return new Date(iso).toLocaleTimeString('id-ID', {
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  return (
    <div className="space-y-4">
      {/* Toolbar Terpadu: Judul, Tab Status, Filter Pembayaran, Pencarian & Mode Tampilan */}
      <div className="bg-white border border-[#E5E5E5] rounded-2xl p-3.5 sm:p-4 space-y-3">
        {/* Baris 1: Judul + Segmented Switch + View Toggle */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#141414] text-[#F59E0B] flex items-center justify-center shrink-0">
              <Receipt size={17} />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-sm sm:text-[15px] font-extrabold text-[#141414] leading-tight">
                  {isRetail ? 'Daftar Nota & Revisi' : 'Daftar Bill & Nota'}
                </h2>
                {viewFilter === 'active' && displayedOrders.length > 0 && (
                  <span className="font-mono text-[11px] font-bold text-[#52525B] bg-[#FAFAFA] border border-[#E5E5E5] px-2 py-0.5 rounded-md tabular-nums">
                    Total Rp {activeTotalAmount.toLocaleString('id-ID')}
                  </span>
                )}
              </div>
              <p className="text-[11px] text-[#52525B] mt-0.5 truncate">
                {isRetail
                  ? 'Lihat struk, ganti metode bayar, revisi item, atau proses retur.'
                  : 'Kelola tagihan, cetak ulang nota, ganti pembayaran, nota coret, dan pembatalan.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {merchantSettings?.closedKitchenEnabled && onReceiveClosedKitchenDemo && (
              <button
                type="button"
                onClick={onReceiveClosedKitchenDemo}
                className="h-9 px-3 rounded-xl bg-[#FEF3C7] hover:bg-[#FDE68A] border border-[#FDE68A] text-[#B45309] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
              >
                <Globe size={13} /> Terima Online Order
              </button>
            )}

            <div className="h-9 grid grid-cols-2 sm:flex items-center bg-[#FAFAFA] border border-[#E5E5E5] p-0.5 rounded-xl w-full sm:w-auto">
              <button
                type="button"
                onClick={() => setViewFilter('active')}
                className={`h-full px-3 rounded-lg text-xs font-bold cursor-pointer transition-colors whitespace-nowrap tabular-nums text-center ${
                  viewFilter === 'active'
                    ? 'bg-[#141414] text-[#F59E0B]'
                    : 'text-[#52525B] hover:text-[#141414]'
                }`}
              >
                Aktif ({activeOrders.length})
              </button>
              <button
                type="button"
                onClick={() => setViewFilter('cancelled')}
                className={`h-full px-3 rounded-lg text-xs font-bold cursor-pointer transition-colors whitespace-nowrap tabular-nums text-center ${
                  viewFilter === 'cancelled'
                    ? 'bg-[#141414] text-[#F59E0B]'
                    : 'text-[#52525B] hover:text-[#141414]'
                }`}
              >
                Dibatalkan ({cancelledOrders.length})
              </button>
            </div>

            <div className="hidden md:inline-flex h-9 items-center bg-[#FAFAFA] border border-[#E5E5E5] p-0.5 rounded-xl">
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                title="Tampilan Kartu"
                aria-label="Tampilan Kartu"
                className={`h-full px-2.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                  viewMode === 'grid'
                    ? 'bg-white text-[#141414] border border-[#E5E5E5]'
                    : 'text-[#52525B] hover:text-[#141414]'
                }`}
              >
                <LayoutGrid size={13} />
                <span>Kartu</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('table')}
                title="Tampilan Tabel"
                aria-label="Tampilan Tabel"
                className={`h-full px-2.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                  viewMode === 'table'
                    ? 'bg-white text-[#141414] border border-[#E5E5E5]'
                    : 'text-[#52525B] hover:text-[#141414]'
                }`}
              >
                <List size={13} />
                <span>Tabel</span>
              </button>
            </div>
          </div>
        </div>

        {/* Baris 2: Filter Status Pembayaran + Pencarian */}
        <div className="pt-2.5 border-t border-zinc-100 flex flex-col md:flex-row md:items-center justify-between gap-2.5">
          {viewFilter === 'active' ? (
            <div className="flex items-center gap-1.5 overflow-x-auto hide-scrollbar pb-0.5 md:pb-0">
              {[
                { id: 'all', label: 'Semua' },
                ...(!isRetail ? [{ id: 'unpaid', label: 'Belum Bayar' }] : []),
                { id: 'paid', label: 'Sudah Lunas' }
              ].map((pill) => {
                const active = paymentPill === pill.id;
                const cnt = paymentCounts[pill.id] || 0;
                return (
                  <button
                    key={pill.id}
                    type="button"
                    onClick={() => setPaymentPill(pill.id)}
                    className={`h-8 px-3 rounded-lg text-xs font-semibold border transition-colors cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-[#FFFBEB] border-[#F59E0B] text-[#141414]'
                        : 'bg-[#FAFAFA] border-[#E5E5E5] text-[#52525B] hover:text-[#141414]'
                    }`}
                  >
                    <span>{pill.label}</span>
                    <span
                      className={`font-mono text-[10px] font-bold px-1.5 py-0.5 rounded-md tabular-nums ${
                        active ? 'bg-[#F59E0B]/20 text-[#92400E]' : 'bg-zinc-200/70 text-[#52525B]'
                      }`}
                    >
                      {cnt}
                    </span>
                  </button>
                );
              })}
            </div>
          ) : (
            <span className="text-xs font-medium text-[#52525B]">
              Menampilkan riwayat pesanan yang dibatalkan
            </span>
          )}

          <div className="relative w-full md:w-72 shrink-0">
            <Search
              size={14}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400 pointer-events-none"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari meja, no. order, kasir, atau menu..."
              className="w-full h-10 md:h-9 bg-[#FAFAFA] border border-[#E5E5E5] rounded-xl pl-9 pr-8 text-xs font-medium text-[#141414] placeholder:text-zinc-400 focus:outline-none focus:bg-white focus:border-[#F59E0B] focus:ring-2 focus:ring-[#F59E0B]/20 transition-all"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Hapus pencarian"
                className="absolute right-2 top-1/2 -translate-y-1/2 w-5 h-5 rounded-full hover:bg-zinc-200 text-zinc-500 flex items-center justify-center cursor-pointer"
              >
                <X size={12} />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Konten Daftar Bill & Nota */}
      {displayedOrders.length === 0 ? (
        <div className="bg-white border border-[#E5E5E5] rounded-2xl p-10 sm:p-12 text-center space-y-2">
          <Receipt size={28} className="mx-auto text-zinc-300" />
          <p className="text-sm font-bold text-[#141414]">
            {searchQuery.trim()
              ? 'Pesanan tidak ditemukan'
              : viewFilter === 'active'
              ? 'Belum ada daftar bill atau nota aktif'
              : 'Belum ada pesanan yang dibatalkan'}
          </p>
          <p className="text-xs text-[#52525B] max-w-md mx-auto">
            {searchQuery.trim()
              ? 'Coba kata kunci lain atau hapus pencarian untuk melihat seluruh daftar.'
              : 'Transaksi dari Kasir (POS) maupun Pesan dari Meja akan muncul otomatis di sini.'}
          </p>
        </div>
      ) : (
        <>
          {/* Tampilan Tabel Ringkas (Desktop & Tablet >= md saat memilih mode Tabel) */}
          {viewMode === 'table' && (
            <div className="hidden md:block bg-white border border-[#E5E5E5] rounded-2xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-[#FAFAFA] border-b border-[#E5E5E5] text-[10px] font-bold uppercase tracking-wider text-[#52525B]">
                      <th className="py-3 px-4">Order &amp; Waktu</th>
                      <th className="py-3 px-4">Meja / Layanan</th>
                      <th className="py-3 px-4">Item Pesanan</th>
                      <th className="py-3 px-4">Status &amp; Bayar</th>
                      <th className="py-3 px-4 text-right">Total</th>
                      <th className="py-3 px-4 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100 text-xs">
                    {displayedOrders.map((order) => {
                      const isCancelled =
                        order.kitchenStatus === 'cancelled' ||
                        order.kitchenStatus === 'cancelled_waste';
                      const tableDisplay = formatCleanTable(order.tableNumber);
                      const channelText = formatChannelLabel(order.orderChannel, isRetail);
                      const items = order.items || [];
                      const fromQrTable = isQrSelfOrder(order);

                      return (
                        <tr key={order.id} className="hover:bg-[#FAFAFA]/70 transition-colors">
                          <td className="py-3 px-4 align-top whitespace-nowrap">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <p className="font-mono font-extrabold text-[#141414]">
                                {order.orderNumber}
                              </p>
                              {fromQrTable && (
                                <span className="inline-flex items-center gap-1 bg-[#FEF3C7] text-[#B45309] border border-[#FDE68A] text-[10px] font-bold px-1.5 py-0.5 rounded-md whitespace-nowrap">
                                  <QrCode size={10} className="shrink-0" />
                                  QR Meja
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-[#52525B] mt-0.5 inline-flex items-center gap-1 tabular-nums">
                              <Clock size={11} className="text-zinc-400" />
                              <span>{formatTime(order.createdAt)}</span>
                              <span>• {order.cashierName || 'Kasir'}</span>
                            </p>
                          </td>

                          <td className="py-3 px-4 align-top whitespace-nowrap">
                            <span className="inline-flex items-center gap-1 font-bold text-[#141414]">
                              <MapPin size={11} className="text-[#D97706]" />
                              {tableDisplay}
                            </span>
                            {order.customerName && (
                              <span className="text-[11px] text-[#52525B] block mt-0.5">
                                {order.customerName}
                              </span>
                            )}
                            <span className="text-[11px] text-zinc-400 block">{channelText}</span>
                          </td>

                          <td className="py-3 px-4 align-top max-w-xs">
                            <div className="space-y-1">
                              {items.slice(0, 3).map((item, idx) => (
                                <div key={idx} className="leading-snug">
                                  <span className="font-mono font-bold text-[#B45309] mr-1 tabular-nums">
                                    {item.qty}x
                                  </span>
                                  <span className="font-semibold text-[#141414]">{item.name}</span>
                                  {item.note && (
                                    <p className="text-[10px] text-[#92400E] truncate">
                                      {item.note}
                                    </p>
                                  )}
                                </div>
                              ))}
                              {items.length > 3 && (
                                <p className="text-[10px] font-semibold text-[#52525B]">
                                  +{items.length - 3} item lainnya
                                </p>
                              )}
                            </div>
                          </td>

                          <td className="py-3 px-4 align-top whitespace-nowrap">
                            <div className="flex flex-col items-start gap-1">
                              <span
                                className={`text-[10px] font-bold px-2 py-0.5 rounded-md border ${
                                  isCancelled
                                    ? 'bg-red-50 text-red-700 border-red-200'
                                    : order.paymentStatus === 'paid'
                                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                    : 'bg-[#FEF3C7] text-[#B45309] border-[#FDE68A]'
                                }`}
                              >
                                {isCancelled
                                  ? order.kitchenStatus === 'cancelled_waste'
                                    ? 'Batal (Bahan Terpakai)'
                                    : 'Dibatalkan'
                                  : order.paymentStatus === 'paid'
                                  ? 'Lunas'
                                  : 'Belum Bayar'}
                              </span>
                              {order.paymentStatus === 'paid' && !isCancelled && (
                                <span className="font-mono text-[10px] font-semibold text-[#52525B] uppercase">
                                  {formatPaymentMethodLabel(order.paymentMethod || 'cash')}
                                </span>
                              )}
                            </div>
                          </td>

                          <td className="py-3 px-4 align-top text-right whitespace-nowrap">
                            <span
                              className={`font-mono font-extrabold text-sm tabular-nums ${
                                isCancelled ? 'line-through text-zinc-400' : 'text-[#141414]'
                              }`}
                            >
                              Rp {Number(order.totalAmount || 0).toLocaleString('id-ID')}
                            </span>
                          </td>

                          <td className="py-3 px-4 align-top text-right whitespace-nowrap">
                            {!isCancelled ? (
                              <div className="inline-flex items-center gap-1.5">
                                {!isRetail && order.paymentStatus === 'unpaid' ? (
                                  <button
                                    type="button"
                                    onClick={() => onSettleOpenBill(order)}
                                    className="h-8 px-2.5 rounded-lg bg-[#F59E0B] hover:bg-[#D97706] text-[#141414] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer transition-colors"
                                  >
                                    <Wallet size={12} /> Bayar
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => onViewReceipt(order)}
                                    className="h-8 px-2.5 rounded-lg bg-[#141414] hover:bg-zinc-800 text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors"
                                  >
                                    <Receipt size={12} /> Nota
                                  </button>
                                )}
                                {order.paymentStatus === 'paid' && onOpenChangePayment && (
                                  <button
                                    type="button"
                                    onClick={() => onOpenChangePayment(order)}
                                    title="Ganti Metode Pembayaran"
                                    className="h-8 px-2 rounded-lg bg-[#FFFBEB] hover:bg-[#FEF3C7] border border-[#FDE68A] text-[#B45309] text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors"
                                  >
                                    <ArrowLeftRight size={12} />
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => onOpenModify(order)}
                                  title="Nota Coret / Ubah Item"
                                  className="h-8 px-2 rounded-lg bg-[#FAFAFA] hover:bg-zinc-100 border border-[#E5E5E5] text-[#52525B] hover:text-[#141414] text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors"
                                >
                                  <FileEdit size={12} />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onOpenCancel(order)}
                                  title="Batalkan Pesanan"
                                  className="h-8 px-2 rounded-lg bg-white hover:bg-red-50 border border-[#E5E5E5] hover:border-red-200 text-red-600 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors"
                                >
                                  <XCircle size={12} />
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => onViewReceipt(order)}
                                className="h-8 px-2.5 rounded-lg bg-[#FAFAFA] hover:bg-zinc-100 border border-[#E5E5E5] text-[#141414] text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors"
                              >
                                <Receipt size={12} /> Detail
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Grid Kartu Responsif (selalu tampil di mobile, dan di desktop saat mode Kartu) */}
          <div
            className={`grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-3.5 sm:gap-4 ${
              viewMode === 'table' ? 'md:hidden' : ''
            }`}
          >
            {displayedOrders.map((order) => {
              const isCancelled =
                order.kitchenStatus === 'cancelled' ||
                order.kitchenStatus === 'cancelled_waste';
              const channelText = formatChannelLabel(order.orderChannel, isRetail);
              const tableDisplay = formatCleanTable(order.tableNumber);
              const paymentMethodText = formatPaymentMethodLabel(order.paymentMethod || 'cash');
              const fromQrTable = isQrSelfOrder(order);

              return (
                <article
                  key={order.id}
                  className={`bg-white border rounded-2xl p-4 flex flex-col gap-3 transition-colors ${
                    order.paymentStatus === 'unpaid' && !isCancelled
                      ? 'border-[#F59E0B]'
                      : order.kitchenStatus === 'cancelled_waste'
                      ? 'border-red-200'
                      : 'border-[#E5E5E5] hover:border-zinc-300'
                  }`}
                >
                  {/* Header Kartu: No. Order, Meja, Status & Meta Ringkas */}
                  <div className="space-y-2 pb-2.5 border-b border-zinc-100">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex items-center gap-1.5 flex-wrap">
                        <span className="font-mono text-xs font-extrabold text-[#141414] tracking-tight">
                          {order.orderNumber}
                        </span>
                        <span className="inline-flex items-center gap-1 bg-[#FAFAFA] border border-[#E5E5E5] text-[#141414] text-[11px] font-bold px-2 py-0.5 rounded-md truncate max-w-[140px]">
                          <MapPin size={10} className="text-[#D97706] shrink-0" />
                          <span className="truncate">{tableDisplay}</span>
                        </span>
                        {fromQrTable && (
                          <span className="inline-flex items-center gap-1 bg-[#FEF3C7] text-[#B45309] border border-[#FDE68A] text-[10px] font-bold px-1.5 py-0.5 rounded-md whitespace-nowrap">
                            <QrCode size={10} className="shrink-0" />
                            QR Meja
                          </span>
                        )}
                      </div>

                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-md border shrink-0 whitespace-nowrap ${
                          isCancelled
                            ? order.kitchenStatus === 'cancelled_waste'
                              ? 'bg-red-50 text-red-700 border-red-200'
                              : 'bg-zinc-100 text-[#52525B] border-zinc-200'
                            : order.paymentStatus === 'paid'
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : order.paymentStatus === 'refunded'
                            ? 'bg-zinc-100 text-[#52525B] border-zinc-200'
                            : 'bg-[#FEF3C7] text-[#B45309] border-[#FDE68A]'
                        }`}
                      >
                        {isCancelled
                          ? order.kitchenStatus === 'cancelled_waste'
                            ? 'Batal (Terpakai)'
                            : 'Dibatalkan'
                          : order.paymentStatus === 'unpaid'
                          ? 'Belum Bayar'
                          : order.paymentStatus === 'paid'
                          ? 'Lunas'
                          : 'Dikembalikan'}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2 text-[11px] text-[#52525B]">
                      <div className="flex items-center gap-1.5 min-w-0 truncate">
                        <Clock size={11} className="text-zinc-400 shrink-0" />
                        <span className="font-mono tabular-nums shrink-0">
                          {formatTime(order.createdAt)}
                        </span>
                        <span className="text-zinc-300">•</span>
                        <span className="truncate">{channelText}</span>
                        {order.customerName && (
                          <>
                            <span className="text-zinc-300">•</span>
                            <span className="font-semibold text-[#141414] truncate">
                              {order.customerName}
                            </span>
                          </>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#52525B]">
                          <User size={11} className="text-zinc-400" />
                          <span className="max-w-[70px] truncate">
                            {order.cashierName || 'Kasir'}
                          </span>
                        </span>
                        {order.paymentStatus === 'paid' && !isCancelled && (
                          <span className="font-mono text-[10px] font-bold uppercase bg-[#FAFAFA] border border-[#E5E5E5] text-[#141414] px-1.5 py-0.5 rounded">
                            {paymentMethodText}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Badge Ganti Metode Bayar (jika pernah diubah) */}
                  {Array.isArray(order.paymentMethodHistory) &&
                    order.paymentMethodHistory.length > 0 && (
                      <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#FFFBEB] border border-[#FDE68A] text-[10px] font-semibold text-[#B45309] w-fit">
                        <ArrowLeftRight size={11} className="shrink-0" />
                        <span>
                          Diubah: {order.paymentMethodHistory[0].fromLabel} →{' '}
                          {order.paymentMethodHistory[0].toLabel}
                        </span>
                      </div>
                    )}

                  {/* Daftar Item Pesanan (flex-1 agar tinggi footer sejajar rapi) */}
                  <div className="flex-1 bg-[#FAFAFA] border border-[#E5E5E5] rounded-xl p-3 space-y-2">
                    {(order.items || []).map((item, idx) => (
                      <div
                        key={idx}
                        className="flex justify-between items-start text-xs gap-2.5"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-baseline gap-1.5">
                            <span className="font-mono text-[11px] font-extrabold text-[#B45309] shrink-0 tabular-nums">
                              {item.qty}x
                            </span>
                            <span className="font-semibold text-[#141414] leading-snug break-words">
                              {item.name}
                            </span>
                          </div>
                          {item.note && (
                            <p className="text-[11px] text-[#92400E] mt-0.5 pl-5 leading-snug break-words">
                              {item.note}
                            </p>
                          )}
                        </div>
                        <span className="font-mono text-xs font-bold text-[#52525B] tabular-nums shrink-0">
                          Rp{' '}
                          {(
                            (Number(item.price) || 0) * (Number(item.qty) || 0)
                          ).toLocaleString('id-ID')}
                        </span>
                      </div>
                    ))}
                  </div>

                  {/* Jejak Nota Coret / Revisi */}
                  {Array.isArray(order.revisionHistory) && order.revisionHistory.length > 0 && (
                    <div className="bg-[#FFFBEB] border border-[#FDE68A] rounded-xl px-3 py-2 space-y-1">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-[#B45309]">
                        Revisi Nota ({order.revisionHistory.length})
                      </p>
                      {order.revisionHistory.slice(0, 2).map((rev) => (
                        <p key={rev.id} className="text-[11px] text-[#78350F] leading-snug">
                          • <span className="font-semibold">{rev.summary}</span> — {rev.reason}
                        </p>
                      ))}
                    </div>
                  )}

                  {/* Info Kerugian jika Batal Setelah Diproses */}
                  {order.kitchenStatus === 'cancelled_waste' && (
                    <div className="bg-red-50 border border-red-200 rounded-xl px-3 py-2 text-[11px] text-red-700 font-semibold tabular-nums flex items-center justify-between gap-2">
                      <span>{isRetail ? 'Kerugian Retur' : 'Kerugian Bahan'}</span>
                      <span className="font-mono font-extrabold">
                        Rp {Number(order.wasteCost || 0).toLocaleString('id-ID')}
                      </span>
                    </div>
                  )}

                  {/* Footer Total & Tombol Aksi 2-Baris Rapi (Anti-Wrap) */}
                  <div className="pt-2.5 border-t border-zinc-100 space-y-2.5 mt-auto">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-xs font-semibold text-[#52525B]">Total Tagihan</span>
                      <span
                        className={`font-mono text-base font-extrabold tabular-nums ${
                          isCancelled ? 'line-through text-zinc-400' : 'text-[#141414]'
                        }`}
                      >
                        Rp {Number(order.totalAmount || 0).toLocaleString('id-ID')}
                      </span>
                    </div>

                    {!isCancelled ? (
                      <div className="space-y-1.5">
                        {/* Baris Aksi Utama */}
                        {!isRetail && order.paymentStatus === 'unpaid' ? (
                          <button
                            type="button"
                            onClick={() => onSettleOpenBill(order)}
                            className="w-full h-9 px-3 rounded-xl bg-[#F59E0B] hover:bg-[#D97706] text-[#141414] text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
                          >
                            <Wallet size={14} className="shrink-0" />
                            <span>Bayar Tagihan</span>
                          </button>
                        ) : (
                          <div
                            className={`grid gap-1.5 ${
                              order.paymentStatus === 'paid' && onOpenChangePayment
                                ? 'grid-cols-2'
                                : 'grid-cols-1'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => onViewReceipt(order)}
                              className="h-9 px-3 rounded-xl bg-[#141414] hover:bg-zinc-800 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
                            >
                              <Receipt size={13} className="shrink-0" />
                              <span>Lihat Nota</span>
                            </button>

                            {order.paymentStatus === 'paid' && onOpenChangePayment && (
                              <button
                                type="button"
                                onClick={() => onOpenChangePayment(order)}
                                title="Ganti Metode Pembayaran"
                                className="h-9 px-3 rounded-xl bg-[#FFFBEB] hover:bg-[#FEF3C7] border border-[#FDE68A] text-[#B45309] text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
                              >
                                <ArrowLeftRight size={13} className="shrink-0" />
                                <span>Ganti Bayar</span>
                              </button>
                            )}
                          </div>
                        )}

                        {/* Baris Aksi Sekunder (Coret & Batal) */}
                        <div className="grid grid-cols-2 gap-1.5">
                          <button
                            type="button"
                            onClick={() => onOpenModify(order)}
                            title="Nota Coret / Tambah Item"
                            className="h-8 px-2.5 rounded-lg bg-[#FAFAFA] hover:bg-zinc-100 border border-[#E5E5E5] text-[#52525B] hover:text-[#141414] text-[11px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
                          >
                            <FileEdit size={12} className="shrink-0" />
                            <span>Nota Coret</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => onOpenCancel(order)}
                            title="Batalkan Pesanan"
                            className="h-8 px-2.5 rounded-lg bg-white hover:bg-red-50 border border-[#E5E5E5] hover:border-red-200 text-red-600 text-[11px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
                          >
                            <XCircle size={12} className="shrink-0" />
                            <span>Batalkan</span>
                          </button>
                        </div>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onViewReceipt(order)}
                        className="w-full h-9 rounded-xl bg-[#FAFAFA] hover:bg-zinc-100 border border-[#E5E5E5] text-[#141414] text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
                      >
                        <Receipt size={13} className="shrink-0" />
                        <span>Lihat Detail Nota</span>
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
