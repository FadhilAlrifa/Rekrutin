import { useEffect, useMemo, useState } from 'react';
import {
  LayoutGrid,
  Users,
  Plus,
  Clock,
  CheckCircle2,
  ArrowRightLeft,
  Store,
  UserPlus,
  Edit3,
  Trash2,
  X,
  AlertCircle,
  BellRing,
  CalendarClock,
  Phone,
  Armchair,
  RotateCcw,
  Wallet,
  RefreshCw,
  DoorOpen,
  QrCode
} from 'lucide-react';
import SettleBillModal from '../pos/SettleBillModal';
import {
  DEFAULT_TABLE_ROOMS,
  ROOM_PRESET_SUGGESTIONS,
  TABLE_STATUS_META,
  mergeTableRoomsWithTables,
  normalizeTableMatch,
  getElapsedMinutes,
  formatDurationBadge,
  isTableOverstay,
  findBestMatchingWaitlist,
  findRecommendedTablesForGuest,
  getNextTableNumber
} from '../../../utils/tableQueueEngine';
import { useNotify } from '../../common/NotificationContext';

const PAX_PRESETS = [2, 4, 6, 8];

export default function TableQueueModule({
  tables = [],
  waitlist = [],
  rooms = DEFAULT_TABLE_ROOMS,
  orders = [],
  userRole = 'superadmin',
  onAddRoom,
  onDeleteRoom,
  onAddTable,
  onUpdateTable,
  onDeleteTable,
  onUpdateTableStatus,
  onMoveTable,
  onAddWaitlist,
  onSeatWaitlistGuest,
  onCancelWaitlistGuest,
  onOpenPosForTable,
  onSettleOpenBill,
  lastSyncedAt = null,
  isSyncingTables = false,
  onSyncTables,
  onOpenTableQrPrint
}) {
  const { showConfirm, showToast } = useNotify();
  const isWaiter = userRole === 'waiter';
  const canManageLayout = userRole === 'superadmin' || userRole === 'kasir';
  const canUsePosOrPay = userRole === 'superadmin' || userRole === 'kasir';

  const [selectedArea, setSelectedArea] = useState('Semua');
  const [statusFilter, setStatusFilter] = useState('all');
  const [selectedTableId, setSelectedTableId] = useState(() => tables[0]?.id || null);
  const [waitlistTab, setWaitlistTab] = useState('waiting'); // 'waiting' | 'history'
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Modals
  const [waitlistModalOpen, setWaitlistModalOpen] = useState(false);
  const [roomModalOpen, setRoomModalOpen] = useState(false);
  const [tableModalState, setTableModalState] = useState(null); // null | { mode: 'add', defaultArea? } | { mode: 'edit', table }
  const [seatModalState, setSeatModalState] = useState(null); // null | { mode: 'walkin' | 'reserve', table } | { mode: 'waitlist', guest }
  const [movingTable, setMovingTable] = useState(null);
  const [settlingBillOrder, setSettlingBillOrder] = useState(null);

  // Refresh durasi duduk & tunggu setiap 30 detik secara ringan
  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);

  // Map setiap meja ke SEMUA order aktif dalam sesi duduk saat ini (termasuk pesan tambahan / repeat order)
  const tableOrdersMap = useMemo(() => {
    const map = new Map();
    const validOrders = (orders || []).filter(
      (o) => o.kitchenStatus !== 'cancelled' && o.kitchenStatus !== 'cancelled_waste'
    );

    tables.forEach((tbl) => {
      if (tbl.status !== 'occupied') {
        map.set(tbl.id, []);
        return;
      }

      const trackedIds = new Set(
        [
          ...(Array.isArray(tbl.activeOrderIds) ? tbl.activeOrderIds : []),
          ...(tbl.activeOrderId ? [tbl.activeOrderId] : [])
        ].map((id) => String(id))
      );

      const occTime = tbl.occupiedSince ? new Date(tbl.occupiedSince).getTime() : 0;
      const clearedTime = tbl.sessionClearedAt ? new Date(tbl.sessionClearedAt).getTime() : 0;
      // Cegah order tamu sebelumnya bocor ke sesi tamu baru bila meja baru dibersihkan < 10 menit lalu
      const minOrderTime = Math.max(occTime ? occTime - 5000 : 0, clearedTime);

      const matched = validOrders
        .filter((o) => {
          if (trackedIds.has(String(o.id))) return true;
          const isTableMatch = Boolean(normalizeTableMatch(o.tableNumber, [tbl]));
          if (!isTableMatch) return false;
          if (minOrderTime <= 0) return true;
          const ordTime = new Date(o.createdAt || 0).getTime();
          return ordTime >= minOrderTime;
        })
        .sort((a, b) => new Date(a.createdAt || 0).getTime() - new Date(b.createdAt || 0).getTime());

      map.set(tbl.id, matched);
    });
    return map;
  }, [tables, orders]);

  const counts = useMemo(() => {
    const c = { available: 0, occupied: 0, cleaning: 0, reserved: 0 };
    tables.forEach((t) => {
      if (c[t.status] !== undefined) c[t.status] += 1;
    });
    return c;
  }, [tables]);

  const waitingList = useMemo(
    () =>
      (waitlist || [])
        .filter((w) => w.status === 'waiting')
        .sort((a, b) => new Date(a.createdAt || 0).getTime() - new Date(b.createdAt || 0).getTime()),
    [waitlist]
  );

  const historyWaitlist = useMemo(
    () =>
      (waitlist || [])
        .filter((w) => w.status !== 'waiting')
        .sort(
          (a, b) =>
            new Date(b.seatedAt || b.createdAt || 0).getTime() -
            new Date(a.seatedAt || a.createdAt || 0).getTime()
        ),
    [waitlist]
  );

  const totalWaitingPax = waitingList.reduce((sum, w) => sum + (Number(w.partySize) || 1), 0);

  // Cari pasangan meja tersedia <-> antrean menunggu paling cocok untuk banner rekomendasi cepat
  const topSmartMatch = (() => {
    for (const guest of waitingList) {
      const recTables = findRecommendedTablesForGuest(guest, tables);
      if (recTables.length > 0) {
        return { guest, table: recTables[0] };
      }
    }
    return null;
  })();

  const effectiveRooms = useMemo(
    () => mergeTableRoomsWithTables(rooms, tables),
    [rooms, tables]
  );

  const areaNames = useMemo(() => effectiveRooms.map((r) => r.name), [effectiveRooms]);

  const effectiveSelectedArea =
    selectedArea === 'Semua' || areaNames.includes(selectedArea) ? selectedArea : 'Semua';

  const filteredTables = useMemo(() => {
    return tables.filter((t) => {
      const areaOk = effectiveSelectedArea === 'Semua' || t.area === effectiveSelectedArea;
      const statusOk = statusFilter === 'all' || t.status === statusFilter;
      return areaOk && statusOk;
    });
  }, [tables, effectiveSelectedArea, statusFilter]);

  const groupedByArea = useMemo(() => {
    const groups = new Map();
    const areasOrder =
      effectiveSelectedArea === 'Semua' ? areaNames : [effectiveSelectedArea];

    areasOrder.forEach((area) => {
      const items = filteredTables.filter((t) => t.area === area);
      // Tampilkan juga ruangan yang belum punya meja saat statusFilter === 'all' agar user bisa langsung isi meja
      if (items.length > 0 || statusFilter === 'all') {
        groups.set(area, items);
      }
    });
    return Array.from(groups.entries());
  }, [filteredTables, effectiveSelectedArea, areaNames, statusFilter]);

  const handleMarkTableClean = (table) => {
    onUpdateTableStatus?.(table.id, 'available');
    const matchedGuest = findBestMatchingWaitlist(table, waitingList);
    if (matchedGuest) {
      showToast({
        title: `${table.name} siap ditempati!`,
        message: `Cocok untuk antrean ${matchedGuest.queueCode} (${matchedGuest.guestName}, ${matchedGuest.partySize} org).`,
        variant: 'info',
        duration: 5000
      });
    } else {
      showToast({
        title: `${table.name} kini Tersedia`,
        message: 'Meja sudah dibersihkan dan siap menerima tamu baru.',
        variant: 'success'
      });
    }
  };

  const handleGuestLeftToCleaning = (table) => {
    const linkedOrders = tableOrdersMap.get(table.id) || [];
    const unpaidOrders = linkedOrders.filter((o) => o.paymentStatus === 'unpaid');
    if (unpaidOrders.length > 0) {
      const totalUnpaid = unpaidOrders.reduce((sum, o) => sum + (Number(o.totalAmount) || 0), 0);
      const orderCodes = unpaidOrders.map((o) => o.orderNumber).join(', ');
      showConfirm({
        title: `${table.name} Masih Memiliki Tagihan Belum Lunas`,
        message: `${unpaidOrders.length} pesanan (${orderCodes}) senilai Rp ${totalUnpaid.toLocaleString('id-ID')} masih belum dibayar. Tetap tandai tamu pulang & meja perlu dibersihkan?`,
        confirmLabel: 'Ya, Tandai Perlu Dibersihkan',
        cancelLabel: 'Kembali',
        variant: 'warning',
        onConfirm: () => {
          onUpdateTableStatus?.(table.id, 'cleaning');
          showToast({
            title: `${table.name} masuk status Perlu Dibersihkan`,
            message: 'Klik "Selesai Bersih" setelah meja dirapikan.',
            variant: 'info'
          });
        }
      });
      return;
    }

    onUpdateTableStatus?.(table.id, 'cleaning');
    showToast({
      title: `${table.name} — Perlu Dibersihkan`,
      message: 'Tamu selesai. Klik "Selesai Bersih" saat meja siap digunakan kembali.',
      variant: 'info'
    });
  };

  const handleCancelReservation = (table) => {
    onUpdateTableStatus?.(table.id, 'available');
    showToast({
      title: `Reservasi ${table.name} dibatalkan`,
      message: `${table.name} kembali berstatus Tersedia.`,
      variant: 'info'
    });
  };

  const activeSelectedTable =
    tables.find((t) => t.id === selectedTableId) || filteredTables[0] || tables[0] || null;
  const activeSelectedOrders = activeSelectedTable
    ? tableOrdersMap.get(activeSelectedTable.id) || []
    : [];
  const activeSelectedUnpaidOrders = activeSelectedOrders.filter(
    (o) => o.paymentStatus === 'unpaid'
  );
  const activeSelectedTotalAmount = activeSelectedOrders.reduce(
    (sum, o) => sum + (Number(o.totalAmount) || 0),
    0
  );
  const activeSelectedTotalItems = activeSelectedOrders.reduce(
    (sum, o) => sum + (o.items || []).reduce((s, it) => s + (Number(it.qty) || 0), 0),
    0
  );
  const activeSelectedLatestOrder =
    activeSelectedOrders.length > 0
      ? activeSelectedOrders[activeSelectedOrders.length - 1]
      : null;
  const activeSelectedStatusMeta = activeSelectedTable
    ? TABLE_STATUS_META[activeSelectedTable.status] || TABLE_STATUS_META.available
    : null;
  const activeSelectedElapsed = activeSelectedTable
    ? getElapsedMinutes(activeSelectedTable.occupiedSince, nowMs)
    : 0;
  const activeSelectedOverstay = activeSelectedTable
    ? isTableOverstay(activeSelectedTable, activeSelectedLatestOrder, 60, nowMs)
    : false;
  const activeSelectedWaitlistMatch =
    activeSelectedTable && activeSelectedTable.status === 'available'
      ? findBestMatchingWaitlist(activeSelectedTable, waitingList)
      : null;

  const getRoomClusterMeta = (areaName) => {
    const roomObj = effectiveRooms.find((r) => r.name === areaName);
    const style =
      roomObj?.style ||
      (areaName === 'VIP'
        ? 'vip'
        : areaName === 'Outdoor'
        ? 'outdoor'
        : String(areaName || '').toLowerCase().includes('smok')
        ? 'smoking'
        : 'indoor');

    if (style === 'vip') {
      return {
        title: areaName.toLowerCase().startsWith('ruang') ? areaName : `Ruangan ${areaName}`,
        subtitle: roomObj?.subtitle || 'Ruang privat & kapasitas besar',
        frameClass: 'bg-white border-2 border-[#141414]',
        headerBadgeClass: 'bg-[#141414] text-[#F59E0B] border-[#141414]'
      };
    }
    if (style === 'smoking') {
      return {
        title: areaName,
        subtitle: roomObj?.subtitle || 'Area khusus merokok / ventilasi terbuka',
        frameClass: 'bg-white border-2 border-[#F59E0B]',
        headerBadgeClass: 'bg-[#FEF3C7] text-[#92400E] border-[#F59E0B]'
      };
    }
    if (style === 'outdoor') {
      return {
        title: areaName.toLowerCase().startsWith('area') ? areaName : `Area ${areaName}`,
        subtitle: roomObj?.subtitle || 'Teras terbuka / area luar',
        frameClass: 'bg-white border-2 border-dashed border-zinc-300',
        headerBadgeClass: 'bg-[#FEF3C7] text-[#B45309] border-[#FDE68A]'
      };
    }
    return {
      title: areaName.toLowerCase().startsWith('ruang') ? areaName : `Ruangan ${areaName}`,
      subtitle: roomObj?.subtitle || 'Area utama ber-AC / non-smoking',
      frameClass: 'bg-white border-2 border-[#E5E5E5]',
      headerBadgeClass: 'bg-[#FAFAFA] text-[#141414] border-[#E5E5E5]'
    };
  };

  return (
    <div className="space-y-6 pb-16">
      {/* 1. HEADER & ACTION BAR */}
      <div className="bg-white border border-[#E5E5E5] rounded-2xl p-4 sm:p-5 lg:p-6 shadow-sm flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5 min-w-0 flex-1">
          <div className="w-11 h-11 rounded-xl bg-[#141414] text-[#F59E0B] flex items-center justify-center shrink-0">
            <LayoutGrid size={21} />
          </div>
          <div className="space-y-1 min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl sm:text-2xl font-extrabold text-[#141414] tracking-tight">
                Denah &amp; Antrean Meja
              </h1>
              {isWaiter && (
                <span className="font-mono text-[10px] font-bold uppercase px-2.5 py-0.5 rounded-full bg-[#FEF3C7] text-[#B45309] border border-[#FDE68A]">
                  Pelayan
                </span>
              )}
            </div>
            <p className="text-xs text-[#52525B] font-medium max-w-2xl leading-relaxed">
              {isWaiter
                ? 'Pantau ketersediaan meja, tandai meja selesai dibersihkan, pindahkan meja tamu, dan kelola daftar antrean.'
                : 'Kelola ketersediaan meja per ruangan, daftar antrean tamu, perpindahan meja, dan pesanan yang sedang berlangsung.'}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 w-full xl:w-auto shrink-0">
          {onSyncTables && (
            <button
              type="button"
              onClick={() => onSyncTables()}
              disabled={isSyncingTables}
              title={
                lastSyncedAt
                  ? `Terakhir diperbarui pukul ${new Date(lastSyncedAt).toLocaleTimeString('id-ID', {
                      hour: '2-digit',
                      minute: '2-digit'
                    })}`
                  : 'Perbarui data meja terbaru'
              }
              className="px-3.5 py-2 min-h-[40px] rounded-xl bg-white hover:bg-[#FAFAFA] border border-[#E5E5E5] text-[#141414] text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors disabled:opacity-60 whitespace-nowrap"
            >
              <RefreshCw size={14} className={isSyncingTables ? 'animate-spin text-[#F59E0B]' : ''} />
              {isSyncingTables ? 'Memuat...' : 'Perbarui'}
            </button>
          )}
          {onOpenTableQrPrint && !isWaiter && (
            <button
              type="button"
              onClick={() => onOpenTableQrPrint('')}
              className="px-3.5 py-2 min-h-[40px] rounded-xl bg-white hover:bg-[#FFFBEB] border border-[#E5E5E5] hover:border-[#F59E0B] text-[#141414] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
            >
              <QrCode size={15} className="text-[#D97706] shrink-0" /> Cetak QR Meja
            </button>
          )}
          {canManageLayout && onAddRoom && (
            <button
              type="button"
              onClick={() => setRoomModalOpen(true)}
              className="px-3.5 py-2 min-h-[40px] rounded-xl bg-white hover:bg-[#FEF3C7] border border-[#E5E5E5] hover:border-[#F59E0B] text-[#141414] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
            >
              <DoorOpen size={15} className="text-[#D97706] shrink-0" /> Tambah Ruangan
            </button>
          )}
          {canManageLayout && (
            <button
              type="button"
              onClick={() =>
                setTableModalState({
                  mode: 'add',
                  defaultArea: effectiveSelectedArea !== 'Semua' ? effectiveSelectedArea : areaNames[0] || 'Indoor'
                })
              }
              className="px-3.5 py-2 min-h-[40px] rounded-xl bg-[#FAFAFA] hover:bg-zinc-100 border border-[#E5E5E5] text-[#141414] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
            >
              <Plus size={15} className="shrink-0" /> Tambah Meja
            </button>
          )}
          <button
            type="button"
            onClick={() => setWaitlistModalOpen(true)}
            className="col-span-2 sm:col-span-1 px-4 py-2 min-h-[40px] rounded-xl bg-[#F59E0B] hover:bg-[#D97706] text-[#141414] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer shadow-sm transition-colors whitespace-nowrap"
          >
            <UserPlus size={15} className="shrink-0" /> Tambah Antrean
          </button>
        </div>
      </div>

      {/* 2. SMART MATCH BANNER (Muncul otomatis jika ada meja kosong yang cocok dengan antrean) */}
      {topSmartMatch && (
        <div className="bg-[#FFFBEB] border-2 border-[#F59E0B] rounded-2xl p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#F59E0B] text-[#141414] flex items-center justify-center shrink-0">
              <BellRing size={18} />
            </div>
            <div>
              <p className="font-mono text-[10px] font-extrabold uppercase tracking-wider text-[#B45309]">
                Rekomendasi Penempatan Otomatis
              </p>
              <p className="text-xs sm:text-sm font-bold text-[#141414] mt-0.5">
                <span className="font-mono font-extrabold text-[#B45309]">
                  {topSmartMatch.table.name}
                </span>{' '}
                ({topSmartMatch.table.capacity} kursi • {topSmartMatch.table.area}) tersedia dan cocok untuk antrean{' '}
                <strong>
                  {topSmartMatch.guest.queueCode} — {topSmartMatch.guest.guestName}
                </strong>{' '}
                ({topSmartMatch.guest.partySize} org).
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setSeatModalState({ mode: 'waitlist', guest: topSmartMatch.guest })}
            className="px-4 py-2.5 rounded-xl bg-[#141414] hover:bg-zinc-800 text-[#F59E0B] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer transition-colors"
          >
            <CheckCircle2 size={14} /> Panggil &amp; Dudukkan
          </button>
        </div>
      )}

      {/* 3. RINGKASAN STATUS MEJA & ANTREAN */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <button
          type="button"
          onClick={() => setStatusFilter(statusFilter === 'available' ? 'all' : 'available')}
          className={`text-left bg-white rounded-2xl p-4 border-2 transition-colors cursor-pointer ${
            statusFilter === 'available' ? 'border-emerald-500' : 'border-[#E5E5E5] hover:border-zinc-300'
          }`}
        >
          <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-emerald-700">
            <span className="w-2 h-2 rounded-full bg-emerald-500" /> Tersedia
          </span>
          <p className="text-2xl font-extrabold font-mono tabular-nums text-[#141414] mt-1">
            {counts.available}{' '}
            <span className="text-xs font-sans font-semibold text-[#52525B]">/ {tables.length} Meja</span>
          </p>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter(statusFilter === 'occupied' ? 'all' : 'occupied')}
          className={`text-left bg-white rounded-2xl p-4 border-2 transition-colors cursor-pointer ${
            statusFilter === 'occupied' ? 'border-[#F59E0B]' : 'border-[#E5E5E5] hover:border-zinc-300'
          }`}
        >
          <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-[#B45309]">
            <span className="w-2 h-2 rounded-full bg-[#F59E0B]" /> Terisi
          </span>
          <p className="text-2xl font-extrabold font-mono tabular-nums text-[#141414] mt-1">
            {counts.occupied}{' '}
            <span className="text-xs font-sans font-semibold text-[#52525B]">
              {counts.reserved > 0 ? `(+${counts.reserved} dipesan)` : 'Meja'}
            </span>
          </p>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter(statusFilter === 'cleaning' ? 'all' : 'cleaning')}
          className={`text-left bg-white rounded-2xl p-4 border-2 transition-colors cursor-pointer ${
            statusFilter === 'cleaning' ? 'border-sky-500' : 'border-[#E5E5E5] hover:border-zinc-300'
          }`}
        >
          <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-sky-700">
            <span className="w-2 h-2 rounded-full bg-sky-500" /> Perlu Dibersihkan
          </span>
          <p className="text-2xl font-extrabold font-mono tabular-nums text-[#141414] mt-1">
            {counts.cleaning}{' '}
            <span className="text-xs font-sans font-semibold text-[#52525B]">Meja</span>
          </p>
        </button>

        <div className="bg-white border-2 border-[#E5E5E5] rounded-2xl p-4">
          <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-[#52525B]">
            <Users size={12} className="text-[#D97706]" /> Antrean Menunggu
          </span>
          <p className="text-2xl font-extrabold font-mono tabular-nums text-[#141414] mt-1">
            {waitingList.length}{' '}
            <span className="text-xs font-sans font-semibold text-[#52525B]">
              ({totalWaitingPax} org)
            </span>
          </p>
        </div>
      </div>

      {/* 4. FILTER BAR AREA & STATUS */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center p-1 bg-zinc-200/70 rounded-xl overflow-x-auto hide-scrollbar w-fit max-w-full">
          {['Semua', ...areaNames].map((area) => {
            const active = effectiveSelectedArea === area;
            const areaCount =
              area === 'Semua'
                ? tables.length
                : tables.filter((t) => t.area === area).length;
            return (
              <button
                key={area}
                type="button"
                onClick={() => setSelectedArea(area)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
                  active ? 'bg-[#141414] text-white shadow-sm' : 'text-[#52525B] hover:text-[#141414]'
                }`}
              >
                <span>{area === 'Semua' ? 'Semua Area' : area}</span>
                <span
                  className={`font-mono text-[10px] tabular-nums ${
                    active ? 'text-[#F59E0B]' : 'text-zinc-400'
                  }`}
                >
                  {areaCount}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto sm:flex-wrap hide-scrollbar w-full sm:w-auto pb-0.5 sm:pb-0">
          {[
            { id: 'all', label: 'Semua Status' },
            { id: 'available', label: 'Tersedia' },
            { id: 'occupied', label: 'Terisi' },
            { id: 'cleaning', label: 'Bersihkan' },
            { id: 'reserved', label: 'Dipesan' }
          ].map((st) => (
            <button
              key={st.id}
              type="button"
              onClick={() => setStatusFilter(st.id)}
              className={`px-3 py-1.5 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                statusFilter === st.id
                  ? 'bg-[#FEF3C7] border-[#F59E0B] text-[#141414]'
                  : 'bg-white border-[#E5E5E5] text-[#52525B] hover:text-[#141414]'
              }`}
            >
              {st.label}
            </button>
          ))}
        </div>
      </div>

      {/* 5. MAIN 2-COLUMN LAYOUT: DENAH CLUSTER RUANGAN (KIRI) + INSPECTOR & ANTREAN (KANAN) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* KIRI: DENAH VISUAL PER CLUSTER RUANGAN (KOTAK-KOTAK MEJA BERWARNA) */}
        <div className="lg:col-span-8 space-y-4">
          {/* Legenda Warna Kotak Meja */}
          <div className="bg-white border border-[#E5E5E5] rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            <span className="font-mono text-[10px] font-extrabold uppercase tracking-wider text-[#52525B]">
              Legenda Warna Denah (Klik Kotak Meja)
            </span>
            <div className="flex flex-wrap items-center gap-3 text-[11px] font-bold text-[#141414]">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3.5 h-3.5 rounded bg-emerald-50 border-2 border-emerald-500" />
                Tersedia
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3.5 h-3.5 rounded bg-[#FEF3C7] border-2 border-[#F59E0B]" />
                Terisi
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3.5 h-3.5 rounded bg-sky-50 border-2 border-sky-500" />
                Bersihkan
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3.5 h-3.5 rounded bg-[#141414] border-2 border-[#141414]" />
                Dipesan
              </span>
            </div>
          </div>

          {/* Kanvas Denah Lantai dengan Cluster Ruangan */}
          {groupedByArea.length === 0 ? (
            <div className="bg-white border border-[#E5E5E5] rounded-2xl p-12 text-center space-y-2">
              <LayoutGrid size={30} className="mx-auto text-zinc-300" />
              <p className="text-sm font-extrabold text-[#141414]">Tidak ada meja sesuai filter</p>
              <p className="text-xs text-[#52525B]">
                Ubah filter area/status atau tambahkan meja baru pada denah restoran.
              </p>
            </div>
          ) : (
            <div className="bg-[#FAFAFA] border border-[#E5E5E5] rounded-3xl p-4 sm:p-5 space-y-5">
              {groupedByArea.map(([areaName, areaTables]) => {
                const areaAvailable = areaTables.filter((t) => t.status === 'available').length;
                const clusterMeta = getRoomClusterMeta(areaName);

                return (
                  <section
                    key={areaName}
                    aria-label={clusterMeta.title}
                    className={`rounded-2xl p-4 sm:p-5 space-y-4 shadow-sm ${clusterMeta.frameClass}`}
                  >
                    {/* Header Cluster Ruangan */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-zinc-100">
                      <div className="flex items-center gap-2.5">
                        <span
                          className={`font-mono text-[10px] font-extrabold uppercase tracking-[0.14em] px-2.5 py-1 rounded-lg border ${clusterMeta.headerBadgeClass}`}
                        >
                          {clusterMeta.title}
                        </span>
                        <span className="text-[11px] font-medium text-[#52525B] hidden sm:inline">
                          {clusterMeta.subtitle}
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        <span className="font-mono text-[10px] font-bold px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 tabular-nums">
                          {areaAvailable}/{areaTables.length} Kosong
                        </span>
                        {canManageLayout && (
                          <button
                            type="button"
                            onClick={() =>
                              setTableModalState({ mode: 'add', defaultArea: areaName })
                            }
                            title={`Tambah meja di ${areaName}`}
                            className="px-2.5 py-1 rounded-lg bg-[#FAFAFA] hover:bg-[#FEF3C7] border border-[#E5E5E5] hover:border-[#F59E0B] text-[10px] font-extrabold text-[#141414] inline-flex items-center gap-1 cursor-pointer transition-colors"
                          >
                            <Plus size={11} /> Meja
                          </button>
                        )}
                        {canManageLayout &&
                          onDeleteRoom &&
                          tables.filter((t) => t.area === areaName).length === 0 &&
                          effectiveRooms.length > 1 && (
                            <button
                              type="button"
                              onClick={() => onDeleteRoom(areaName)}
                              title={`Hapus ruangan kosong ${areaName}`}
                              className="p-1.5 rounded-lg bg-red-50 hover:bg-red-100 border border-red-200 text-red-600 cursor-pointer transition-colors"
                            >
                              <Trash2 size={12} />
                            </button>
                          )}
                      </div>
                    </div>

                    {/* Grid Kotak-Kotak Meja Berwarna di Dalam Ruangan */}
                    {areaTables.length === 0 ? (
                      <div className="bg-[#FAFAFA] border border-dashed border-[#E5E5E5] rounded-xl p-6 text-center space-y-2">
                        <p className="text-xs font-bold text-[#141414]">
                          Belum ada meja di {clusterMeta.title}
                        </p>
                        <p className="text-[11px] text-[#52525B]">
                          Tambahkan meja baru agar ruangan ini dapat langsung dipakai di POS &amp; Antrean.
                        </p>
                        {canManageLayout && (
                          <button
                            type="button"
                            onClick={() =>
                              setTableModalState({ mode: 'add', defaultArea: areaName })
                            }
                            className="mt-1 px-3.5 py-2 rounded-xl bg-[#F59E0B] hover:bg-[#D97706] text-[#141414] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                          >
                            <Plus size={13} /> Tambah Meja di {areaName}
                          </button>
                        )}
                      </div>
                    ) : (
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3 sm:gap-4 pt-1">
                      {areaTables.map((table) => {
                        const statusMeta =
                          TABLE_STATUS_META[table.status] || TABLE_STATUS_META.available;
                        const linkedOrders = tableOrdersMap.get(table.id) || [];
                        const latestOrder =
                          linkedOrders.length > 0
                            ? linkedOrders[linkedOrders.length - 1]
                            : null;
                        const hasUnpaid = linkedOrders.some((o) => o.paymentStatus === 'unpaid');
                        const totalItemCount = linkedOrders.reduce(
                          (sum, o) =>
                            sum + (o.items || []).reduce((s, it) => s + (Number(it.qty) || 0), 0),
                          0
                        );
                        const elapsedMin = getElapsedMinutes(table.occupiedSince, nowMs);
                        const overstay = isTableOverstay(table, latestOrder, 60, nowMs);
                        const isSelected = activeSelectedTable?.id === table.id;
                        const isLargeTable = Number(table.capacity || 2) >= 6;
                        const seatsPerSide = Math.max(
                          1,
                          Math.min(4, Math.ceil(Number(table.capacity || 2) / 2))
                        );

                        return (
                          <div
                            key={table.id}
                            className={`flex flex-col items-center gap-1 ${
                              isLargeTable ? 'col-span-2' : 'col-span-1'
                            }`}
                          >
                            {/* Indikator Kursi Atas */}
                            <div
                              className="flex items-center justify-center gap-2 w-full px-4"
                              aria-hidden="true"
                            >
                              {Array.from({ length: seatsPerSide }).map((_, idx) => (
                                <span
                                  key={idx}
                                  className={`h-1.5 flex-1 max-w-[26px] rounded-full ${statusMeta.tileSeatClass}`}
                                />
                              ))}
                            </div>

                            {/* Kotak Meja Utama Berwarna */}
                            <button
                              type="button"
                              onClick={() => setSelectedTableId(table.id)}
                              className={`w-full min-h-[104px] rounded-2xl border-2 p-3 text-left flex flex-col justify-between transition-all cursor-pointer relative ${
                                statusMeta.tileClass
                              } ${
                                isSelected
                                  ? 'ring-2 ring-offset-2 ring-[#141414] shadow-md'
                                  : 'shadow-xs'
                              }`}
                            >
                              {/* Badge Overstay / Cek Meja */}
                              {overstay && (
                                <span
                                  title="Durasi duduk sudah lama — cek apakah tamu sudah pulang"
                                  className="absolute -top-2 -right-2 px-1.5 py-0.5 rounded-full bg-red-600 text-white font-mono text-[9px] font-extrabold shadow-sm"
                                >
                                  Cek!
                                </span>
                              )}

                              <div className="flex items-start justify-between gap-1.5">
                                <span className="font-mono text-[10px] font-extrabold opacity-75">
                                  {table.code}
                                </span>
                                <span
                                  className={`font-mono text-[9px] font-bold px-1.5 py-0.5 rounded tabular-nums ${
                                    table.status === 'reserved'
                                      ? 'bg-zinc-800 text-[#F59E0B]'
                                      : 'bg-white/80 text-[#141414]'
                                  }`}
                                >
                                  {table.capacity}p
                                </span>
                              </div>

                              <div className="my-1">
                                <p className="text-sm font-extrabold tracking-tight leading-tight truncate">
                                  {table.name}
                                </p>
                                <p
                                  className={`text-[10px] font-semibold truncate mt-0.5 ${
                                    table.status === 'reserved'
                                      ? 'text-zinc-300'
                                      : 'opacity-80'
                                  }`}
                                >
                                  {table.status === 'available'
                                    ? 'Kosong'
                                    : table.status === 'cleaning'
                                    ? 'Perlu Bersih'
                                    : linkedOrders.length > 0 && table.status === 'occupied'
                                    ? `${linkedOrders.length} order • ${totalItemCount} item`
                                    : table.guestName ||
                                      (table.status === 'reserved' ? 'Reservasi' : 'Tamu Langsung')}
                                </p>
                              </div>

                              <div className="flex items-center justify-between gap-1 pt-1 border-t border-black/10">
                                <span className="font-mono text-[9px] font-extrabold uppercase tracking-wider truncate">
                                  {table.status === 'occupied'
                                    ? formatDurationBadge(elapsedMin)
                                    : statusMeta.shortLabel}
                                </span>
                                {linkedOrders.length > 0 && table.status === 'occupied' && (
                                  <span
                                    className={`font-mono text-[9px] font-extrabold px-1.5 py-0.5 rounded uppercase ${
                                      hasUnpaid
                                        ? 'bg-[#141414] text-[#F59E0B]'
                                        : 'bg-emerald-600 text-white'
                                    }`}
                                  >
                                    {hasUnpaid ? 'Tagihan' : 'Lunas'}
                                  </span>
                                )}
                              </div>
                            </button>

                            {/* Indikator Kursi Bawah */}
                            <div
                              className="flex items-center justify-center gap-2 w-full px-4"
                              aria-hidden="true"
                            >
                              {Array.from({ length: seatsPerSide }).map((_, idx) => (
                                <span
                                  key={idx}
                                  className={`h-1.5 flex-1 max-w-[26px] rounded-full ${statusMeta.tileSeatClass}`}
                                />
                              ))}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                    )}
                  </section>
                );
              })}
            </div>
          )}
        </div>

        {/* KANAN: PANEL INSPECTOR MEJA TERPILIH + ANTREAN MEJA (WAITLIST) */}
        <div className="lg:col-span-4 space-y-5 lg:sticky lg:top-6">
          {/* PANEL DETAIL & AKSI MEJA TERPILIH */}
          {activeSelectedTable && activeSelectedStatusMeta && (
            <div className="bg-white border-2 border-[#141414] rounded-2xl p-5 shadow-sm space-y-4">
              <div className="flex items-start justify-between gap-2 pb-3 border-b border-zinc-100">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h2 className="text-base font-extrabold text-[#141414] tracking-tight">
                      {activeSelectedTable.name}
                    </h2>
                    <span
                      className={`font-mono text-[10px] font-bold px-2 py-0.5 rounded-lg border inline-flex items-center gap-1 ${activeSelectedStatusMeta.badgeClass}`}
                    >
                      <span className={`w-1.5 h-1.5 rounded-full ${activeSelectedStatusMeta.dotClass}`} />
                      {activeSelectedStatusMeta.label}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#52525B] font-semibold mt-1 inline-flex items-center gap-1.5 tabular-nums">
                    <Armchair size={12} className="text-[#D97706]" />
                    {activeSelectedTable.capacity} Kursi • Area {activeSelectedTable.area} ({activeSelectedTable.code})
                  </p>
                </div>

                {canManageLayout && (
                  <button
                    type="button"
                    onClick={() =>
                      setTableModalState({ mode: 'edit', table: activeSelectedTable })
                    }
                    title="Edit / Hapus Meja"
                    className="w-8 h-8 rounded-lg bg-[#FAFAFA] hover:bg-zinc-100 border border-[#E5E5E5] text-[#52525B] hover:text-[#141414] flex items-center justify-center shrink-0 cursor-pointer transition-colors"
                  >
                    <Edit3 size={14} />
                  </button>
                )}
              </div>

              {/* Detail Status Meja Terpilih */}
              {activeSelectedTable.status === 'occupied' && (
                <div className="bg-[#FAFAFA] border border-[#E5E5E5] rounded-xl p-3.5 space-y-2">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-extrabold text-[#141414] truncate">
                      {activeSelectedTable.guestName || 'Tamu Langsung'}
                      {activeSelectedTable.partySize > 0 && (
                        <span className="text-[#52525B] font-semibold ml-1 tabular-nums">
                          ({activeSelectedTable.partySize} org)
                        </span>
                      )}
                    </span>
                    <span className="font-mono text-[10px] font-bold text-[#52525B] inline-flex items-center gap-1 shrink-0 tabular-nums">
                      <Clock size={11} className="text-[#D97706]" />
                      {formatDurationBadge(activeSelectedElapsed)}
                    </span>
                  </div>

                  {activeSelectedOrders.length > 0 ? (
                    <div className="pt-2 border-t border-zinc-200/80 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[10px] font-extrabold uppercase tracking-wider text-[#52525B] tabular-nums">
                          Rincian Pesanan ({activeSelectedOrders.length} Order • {activeSelectedTotalItems} Item)
                        </span>
                      </div>

                      <div className="space-y-2 max-h-[260px] overflow-y-auto pr-0.5 hide-scrollbar">
                        {activeSelectedOrders.map((ord, idx) => (
                          <div
                            key={ord.id || idx}
                            className="bg-white border border-[#E5E5E5] rounded-xl p-2.5 space-y-2"
                          >
                            <div className="flex items-center justify-between gap-1.5 flex-wrap">
                              <span className="font-mono text-[10px] font-extrabold text-[#141414]">
                                {idx === 0 ? 'Pesanan #1' : `Tambahan #${idx + 1}`}{' '}
                                <span className="text-[#52525B] font-semibold">({ord.orderNumber})</span>
                              </span>
                              <span
                                className={`font-mono text-[9px] font-bold px-1.5 py-0.5 rounded border uppercase ${
                                  ord.paymentStatus === 'paid'
                                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                    : 'bg-[#FEF3C7] text-[#B45309] border-[#FDE68A]'
                                }`}
                              >
                                {ord.paymentStatus === 'unpaid'
                                  ? 'Belum Bayar'
                                  : ord.paymentStatus === 'paid'
                                  ? 'Lunas'
                                  : ord.paymentStatus}
                              </span>
                            </div>

                            {/* Daftar Item Menu pada Order ini */}
                            <div className="space-y-1 border-t border-zinc-100 pt-1.5">
                              {(ord.items || []).map((it, iIdx) => (
                                <div
                                  key={iIdx}
                                  className="flex items-center justify-between gap-2 text-[11px]"
                                >
                                  <span className="font-semibold text-[#141414] truncate">
                                    <span className="font-mono font-extrabold text-[#B45309] mr-1 tabular-nums">
                                      {it.qty}x
                                    </span>
                                    {it.name}
                                  </span>
                                  <span className="font-mono font-bold text-[#52525B] shrink-0 tabular-nums">
                                    Rp {((Number(it.price) || 0) * (Number(it.qty) || 0)).toLocaleString('id-ID')}
                                  </span>
                                </div>
                              ))}
                            </div>

                            {/* Tombol Bayar Per Order (Khusus Admin & Kasir) */}
                            {canUsePosOrPay && ord.paymentStatus === 'unpaid' && onSettleOpenBill && (
                              <div className="flex justify-end pt-1.5 border-t border-zinc-100">
                                <button
                                  type="button"
                                  onClick={() => setSettlingBillOrder(ord)}
                                  className="px-2.5 py-1 rounded-lg bg-[#F59E0B] hover:bg-[#D97706] text-[#141414] text-[10px] font-extrabold inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <Wallet size={11} /> Bayar Bill
                                </button>
                              </div>
                            )}
                          </div>
                        ))}
                      </div>

                      <div className="flex items-center justify-between text-xs pt-1.5 border-t border-zinc-200/80">
                        <span className="text-[#52525B] font-bold">Total Akumulasi Meja</span>
                        <span className="font-mono font-extrabold text-[#141414] tabular-nums">
                          Rp {activeSelectedTotalAmount.toLocaleString('id-ID')}
                        </span>
                      </div>
                    </div>
                  ) : (
                    <p className="text-[11px] text-[#52525B] font-medium">
                      Tamu sudah duduk — belum ada order POS masuk.
                    </p>
                  )}

                  {activeSelectedOverstay && (
                    <div className="flex items-center gap-1.5 text-[10px] font-bold text-red-700 bg-red-50 border border-red-200 rounded-lg px-2.5 py-1.5">
                      <AlertCircle size={12} className="shrink-0" />
                      <span>Cek meja — durasi duduk sudah lama. Tamu sudah pulang?</span>
                    </div>
                  )}
                </div>
              )}

              {activeSelectedTable.status === 'cleaning' && (
                <div className="bg-sky-50 border border-sky-200 rounded-xl p-3.5 space-y-1">
                  <p className="text-xs font-extrabold text-sky-900 flex items-center gap-1.5">
                    <Clock size={13} /> Menunggu Dibersihkan
                  </p>
                  <p className="text-[11px] text-sky-800/90 leading-snug">
                    {activeSelectedTable.notes ||
                      'Tamu selesai. Klik tombol di bawah jika meja sudah bersih & siap dipakai.'}
                  </p>
                </div>
              )}

              {activeSelectedTable.status === 'reserved' && (
                <div className="bg-[#FAFAFA] border border-[#E5E5E5] rounded-xl p-3.5 space-y-1">
                  <p className="text-xs font-extrabold text-[#141414] flex items-center gap-1.5">
                    <CalendarClock size={13} className="text-[#D97706]" />
                    {activeSelectedTable.guestName || 'Reservasi Meja'}
                  </p>
                  <p className="text-[11px] text-[#52525B] tabular-nums">
                    {activeSelectedTable.partySize || activeSelectedTable.capacity} org
                    {activeSelectedTable.notes ? ` • ${activeSelectedTable.notes}` : ''}
                  </p>
                </div>
              )}

              {activeSelectedTable.status === 'available' && (
                <div className="bg-emerald-50/70 border border-emerald-200 rounded-xl p-3.5">
                  {activeSelectedWaitlistMatch ? (
                    <div className="space-y-1">
                      <p className="font-mono text-[9px] font-extrabold uppercase text-[#B45309]">
                        Rekomendasi Antrean Cocok
                      </p>
                      <p className="text-xs font-extrabold text-[#141414]">
                        {activeSelectedWaitlistMatch.queueCode} •{' '}
                        {activeSelectedWaitlistMatch.guestName} (
                        {activeSelectedWaitlistMatch.partySize} org)
                      </p>
                    </div>
                  ) : (
                    <p className="text-xs font-semibold text-emerald-900">
                      Meja bersih &amp; siap digunakan untuk tamu langsung, reservasi, atau mulai pesan di kasir.
                    </p>
                  )}
                </div>
              )}

              {/* Tombol Aksi 1-Tap untuk Meja Terpilih */}
              <div className="flex flex-wrap gap-2">
                {activeSelectedTable.status === 'available' && (
                  <>
                    {activeSelectedWaitlistMatch && (
                      <button
                        type="button"
                        onClick={() => {
                          onSeatWaitlistGuest?.(
                            activeSelectedWaitlistMatch.id,
                            activeSelectedTable.id
                          );
                          showToast({
                            title: `${activeSelectedWaitlistMatch.guestName} duduk di ${activeSelectedTable.name}`,
                            message: `Antrean ${activeSelectedWaitlistMatch.queueCode} ditempatkan otomatis.`,
                            variant: 'success'
                          });
                        }}
                        className="w-full py-2.5 px-3 rounded-xl bg-[#F59E0B] hover:bg-[#D97706] text-[#141414] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                      >
                        <CheckCircle2 size={14} /> Dudukkan {activeSelectedWaitlistMatch.queueCode}
                      </button>
                    )}
                    {canUsePosOrPay && (
                      <button
                        type="button"
                        onClick={() => onOpenPosForTable?.(activeSelectedTable)}
                        className="flex-1 py-2.5 px-3 rounded-xl bg-[#141414] hover:bg-zinc-800 text-[#F59E0B] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                      >
                        <Store size={13} /> Buka POS
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        setSeatModalState({ mode: 'walkin', table: activeSelectedTable })
                      }
                      className={`${
                        canUsePosOrPay ? 'px-3' : 'flex-1 px-3'
                      } py-2.5 rounded-xl bg-[#FAFAFA] hover:bg-zinc-100 border border-[#E5E5E5] text-[#141414] text-xs font-bold cursor-pointer transition-colors`}
                    >
                      Tandai Duduk / Reservasi
                    </button>
                  </>
                )}

                {activeSelectedTable.status === 'occupied' && (
                  <>
                    {canUsePosOrPay && activeSelectedUnpaidOrders.length > 0 && onSettleOpenBill && (
                      <button
                        type="button"
                        onClick={() => setSettlingBillOrder(activeSelectedUnpaidOrders[0])}
                        className="w-full py-2.5 px-3 rounded-xl bg-[#F59E0B] hover:bg-[#D97706] text-[#141414] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer shadow-sm transition-colors tabular-nums"
                      >
                        <Wallet size={14} /> Bayar Bill {activeSelectedUnpaidOrders[0].orderNumber} (Rp{' '}
                        {Number(activeSelectedUnpaidOrders[0].totalAmount || 0).toLocaleString('id-ID')})
                      </button>
                    )}
                    {canUsePosOrPay && (
                      <button
                        type="button"
                        onClick={() => onOpenPosForTable?.(activeSelectedTable)}
                        className="flex-1 py-2.5 px-3 rounded-xl bg-[#141414] hover:bg-zinc-800 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                      >
                        <Store size={13} /> + Tambah Pesanan
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setMovingTable(activeSelectedTable)}
                      className={`${
                        canUsePosOrPay ? 'px-3.5' : 'flex-1 px-3.5'
                      } py-2.5 rounded-xl bg-[#FAFAFA] hover:bg-zinc-100 border border-[#E5E5E5] text-[#141414] text-xs font-bold inline-flex items-center justify-center gap-1 cursor-pointer transition-colors`}
                    >
                      <ArrowRightLeft size={13} /> Pindah Meja
                    </button>
                    <button
                      type="button"
                      onClick={() => handleGuestLeftToCleaning(activeSelectedTable)}
                      className="w-full py-2.5 px-3 rounded-xl bg-[#FEF3C7] hover:bg-[#F59E0B] border border-[#FDE68A] hover:border-[#F59E0B] text-[#141414] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                    >
                      <RotateCcw size={13} /> Tamu Pulang → Bersihkan
                    </button>
                  </>
                )}

                {activeSelectedTable.status === 'cleaning' && (
                  <button
                    type="button"
                    onClick={() => handleMarkTableClean(activeSelectedTable)}
                    className="w-full py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <CheckCircle2 size={14} /> Selesai Bersih → Tersedia
                  </button>
                )}

                {activeSelectedTable.status === 'reserved' && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        onUpdateTableStatus?.(activeSelectedTable.id, 'occupied', {
                          guestName: activeSelectedTable.guestName,
                          partySize: activeSelectedTable.partySize
                        });
                        showToast({
                          title: `Tamu reservasi duduk di ${activeSelectedTable.name}`,
                          message: 'Meja mulai digunakan oleh tamu.',
                          variant: 'success'
                        });
                      }}
                      className="flex-1 py-2.5 px-3 rounded-xl bg-[#F59E0B] hover:bg-[#D97706] text-[#141414] text-xs font-extrabold inline-flex items-center justify-center gap-1 cursor-pointer transition-colors"
                    >
                      <CheckCircle2 size={13} /> Tamu Datang
                    </button>
                    <button
                      type="button"
                      onClick={() => handleCancelReservation(activeSelectedTable)}
                      className="px-3.5 py-2.5 rounded-xl bg-[#FAFAFA] hover:bg-red-50 border border-[#E5E5E5] hover:border-red-200 text-[#52525B] hover:text-red-700 text-xs font-bold cursor-pointer transition-colors"
                    >
                      Batalkan
                    </button>
                  </>
                )}
              </div>
            </div>
          )}

          {/* PANEL ANTREAN MEJA (WAITLIST PINTAR) */}
          <div className="bg-white border border-[#E5E5E5] rounded-2xl p-5 shadow-sm space-y-4">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-zinc-100">
              <div>
                <h2 className="text-sm font-extrabold text-[#141414] flex items-center gap-2">
                  <Users size={16} className="text-[#D97706]" /> Daftar Antrean Meja
                </h2>
                <p className="text-[11px] text-[#52525B] font-medium mt-0.5">
                  Cocokkan kapasitas kursi secara otomatis saat meja kosong.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setWaitlistModalOpen(true)}
                aria-label="Tambah antrean"
                className="w-8 h-8 rounded-xl bg-[#F59E0B] hover:bg-[#D97706] text-[#141414] flex items-center justify-center shrink-0 cursor-pointer transition-colors"
              >
                <Plus size={16} />
              </button>
            </div>

            {/* Sub-tab Menunggu vs Riwayat */}
            <div className="grid grid-cols-2 gap-1 bg-zinc-200/70 p-1 rounded-xl">
              <button
                type="button"
                onClick={() => setWaitlistTab('waiting')}
                className={`py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                  waitlistTab === 'waiting'
                    ? 'bg-[#141414] text-[#F59E0B]'
                    : 'text-[#52525B] hover:text-[#141414]'
                }`}
              >
                Menunggu ({waitingList.length})
              </button>
              <button
                type="button"
                onClick={() => setWaitlistTab('history')}
                className={`py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                  waitlistTab === 'history'
                    ? 'bg-[#141414] text-[#F59E0B]'
                    : 'text-[#52525B] hover:text-[#141414]'
                }`}
              >
                Riwayat ({historyWaitlist.length})
              </button>
            </div>

            {/* Daftar Antrean */}
            {waitlistTab === 'waiting' ? (
              waitingList.length === 0 ? (
                <div className="py-10 text-center space-y-2 border border-dashed border-zinc-200 rounded-xl bg-[#FAFAFA]">
                  <Users size={26} className="mx-auto text-zinc-300" />
                  <p className="text-xs font-bold text-[#141414]">Belum ada antrean menunggu</p>
                  <p className="text-[11px] text-[#52525B] px-4">
                    Saat meja penuh, catat nama &amp; jumlah tamu di sini agar tidak terlewat.
                  </p>
                </div>
              ) : (
                <div className="space-y-3 max-h-[520px] overflow-y-auto pr-1 hide-scrollbar">
                  {waitingList.map((guest) => {
                    const waitMins = getElapsedMinutes(guest.createdAt, nowMs);
                    const recTables = findRecommendedTablesForGuest(guest, tables);
                    const bestTable = recTables[0] || null;

                    return (
                      <div
                        key={guest.id}
                        className={`rounded-xl border p-3.5 space-y-2.5 transition-colors ${
                          bestTable
                            ? 'bg-[#FFFBEB] border-[#F59E0B]'
                            : 'bg-[#FAFAFA] border-[#E5E5E5]'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-mono text-[11px] font-extrabold px-2 py-0.5 rounded-md bg-[#141414] text-[#F59E0B] tabular-nums">
                                {guest.queueCode}
                              </span>
                              <span className="text-xs font-extrabold text-[#141414] truncate">
                                {guest.guestName}
                              </span>
                            </div>
                            <div className="flex items-center gap-2 mt-1 text-[11px] text-[#52525B] font-semibold flex-wrap tabular-nums">
                              <span>{guest.partySize} Orang</span>
                              <span>•</span>
                              <span>Area: {guest.preferredArea || 'Bebas'}</span>
                            </div>
                          </div>

                          <span className="font-mono text-[10px] font-bold text-[#52525B] inline-flex items-center gap-1 shrink-0 tabular-nums">
                            <Clock size={11} className="text-[#D97706]" />
                            {formatDurationBadge(waitMins)}
                          </span>
                        </div>

                        {(guest.phone || guest.notes) && (
                          <div className="text-[11px] text-[#52525B] space-y-0.5">
                            {guest.phone && (
                              <p className="inline-flex items-center gap-1 font-mono tabular-nums">
                                <Phone size={10} /> {guest.phone}
                              </p>
                            )}
                            {guest.notes && <p className="italic">Catatan: {guest.notes}</p>}
                          </div>
                        )}

                        {bestTable ? (
                          <div className="text-[10px] font-mono font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-2.5 py-1 flex items-center justify-between">
                            <span>Meja Cocok Tersedia</span>
                            <span>
                              {bestTable.name} ({bestTable.capacity} kursi)
                            </span>
                          </div>
                        ) : (
                          <div className="text-[10px] font-mono font-bold text-[#52525B] bg-white border border-[#E5E5E5] rounded-lg px-2.5 py-1">
                            Menunggu meja kapasitas ≥ {guest.partySize} kursi kosong
                          </div>
                        )}

                        <div className="flex items-center gap-1.5 pt-1">
                          <button
                            type="button"
                            disabled={recTables.length === 0}
                            onClick={() => setSeatModalState({ mode: 'waitlist', guest })}
                            className="flex-1 py-2 px-3 rounded-xl bg-[#F59E0B] hover:bg-[#D97706] disabled:bg-zinc-200 disabled:text-zinc-400 disabled:cursor-not-allowed text-[#141414] text-[11px] font-extrabold inline-flex items-center justify-center gap-1 cursor-pointer transition-colors"
                          >
                            <CheckCircle2 size={13} /> Panggil &amp; Dudukkan
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              onCancelWaitlistGuest?.(guest.id);
                              showToast({
                                title: `Antrean ${guest.queueCode} dilewati`,
                                message: `${guest.guestName} dipindahkan ke riwayat antrean.`,
                                variant: 'info'
                              });
                            }}
                            className="px-2.5 py-2 rounded-xl bg-white hover:bg-red-50 border border-[#E5E5E5] hover:border-red-200 text-[#52525B] hover:text-red-700 text-[11px] font-bold cursor-pointer transition-colors"
                          >
                            Lewati
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )
            ) : historyWaitlist.length === 0 ? (
              <p className="text-xs text-[#52525B] text-center py-8">
                Belum ada riwayat antrean hari ini.
              </p>
            ) : (
              <div className="space-y-2.5 max-h-[460px] overflow-y-auto pr-1 hide-scrollbar">
                {historyWaitlist.slice(0, 20).map((item) => (
                  <div
                    key={item.id}
                    className="rounded-xl border border-[#E5E5E5] bg-[#FAFAFA] p-3 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[#141414] truncate">
                        <span className="font-mono text-[#52525B] mr-1.5">{item.queueCode}</span>
                        {item.guestName} ({item.partySize} org)
                      </p>
                      <p className="text-[10px] text-[#52525B] mt-0.5">
                        {item.status === 'seated'
                          ? `Ditempatkan di ${item.assignedTableName || 'Meja'}`
                          : 'Dilewati / Batal'}
                      </p>
                    </div>
                    <span
                      className={`font-mono text-[9px] font-bold uppercase px-2 py-0.5 rounded-md border shrink-0 ${
                        item.status === 'seated'
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : 'bg-zinc-100 text-zinc-500 border-zinc-200'
                      }`}
                    >
                      {item.status === 'seated' ? 'Duduk' : 'Batal'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ================= MODALS ================= */}
      {roomModalOpen && (
        <RoomFormModal
          existingRooms={effectiveRooms}
          onClose={() => setRoomModalOpen(false)}
          onSave={(payload) => {
            const ok = onAddRoom?.(payload);
            if (ok !== false) {
              setSelectedArea(payload.name);
              setRoomModalOpen(false);
            }
          }}
        />
      )}

      {waitlistModalOpen && (
        <AddWaitlistModal
          areaNames={areaNames}
          onClose={() => setWaitlistModalOpen(false)}
          onSubmit={(payload) => {
            onAddWaitlist?.(payload);
            setWaitlistModalOpen(false);
            showToast({
              title: `${payload.guestName} masuk antrean`,
              message: `Tamu ${payload.partySize} orang (Area: ${payload.preferredArea}) tercatat di daftar antrean.`,
              variant: 'success'
            });
          }}
        />
      )}

      {tableModalState && (
        <TableFormModal
          mode={tableModalState.mode}
          table={tableModalState.table}
          defaultArea={tableModalState.defaultArea}
          areaNames={areaNames}
          onOpenAddRoom={
            canManageLayout && onAddRoom
              ? () => {
                  setTableModalState(null);
                  setRoomModalOpen(true);
                }
              : undefined
          }
          existingTables={tables}
          onClose={() => setTableModalState(null)}
          onSave={(payload) => {
            if (tableModalState.mode === 'add') {
              onAddTable?.(payload);
              showToast({
                title: `${payload.name} ditambahkan`,
                message: `Meja kapasitas ${payload.capacity} kursi di Area ${payload.area} siap dipakai.`,
                variant: 'success'
              });
            } else {
              onUpdateTable?.(tableModalState.table.id, payload);
              showToast({
                title: `${payload.name} diperbarui`,
                message: 'Pengaturan area dan kapasitas kursi berhasil disimpan.',
                variant: 'success'
              });
            }
            setTableModalState(null);
          }}
          onDelete={(tbl) => {
            if (tbl.status !== 'available') {
              showToast({
                title: 'Meja sedang digunakan',
                message: 'Kosongkan meja terlebih dahulu sebelum menghapusnya dari denah.',
                variant: 'warning'
              });
              return;
            }
            showConfirm({
              title: `Hapus ${tbl.name} dari Denah?`,
              message: 'Meja akan dihapus dari daftar denah operasional restoran.',
              confirmLabel: 'Hapus Meja',
              cancelLabel: 'Batal',
              variant: 'danger',
              onConfirm: () => {
                onDeleteTable?.(tbl.id);
                setTableModalState(null);
                showToast({
                  title: `${tbl.name} dihapus`,
                  message: 'Denah meja telah diperbarui.',
                  variant: 'info'
                });
              }
            });
          }}
        />
      )}

      {seatModalState && (
        <SeatGuestModal
          state={seatModalState}
          tables={tables}
          canOpenPos={canUsePosOrPay}
          onClose={() => setSeatModalState(null)}
          onConfirm={({ tableId, guestName, partySize, mode, notes, openPosAfter }) => {
            const targetTable = tables.find((t) => t.id === tableId);
            if (!targetTable) return;
            if (seatModalState.mode === 'waitlist') {
              onSeatWaitlistGuest?.(seatModalState.guest.id, tableId);
              showToast({
                title: `${seatModalState.guest.guestName} duduk di ${targetTable.name}`,
                message: 'Status meja otomatis berubah menjadi Terisi.',
                variant: 'success'
              });
            } else {
              const nextStatus = mode === 'reserve' ? 'reserved' : 'occupied';
              onUpdateTableStatus?.(tableId, nextStatus, {
                guestName: guestName.trim() || (mode === 'reserve' ? 'Reservasi' : 'Tamu Langsung'),
                partySize: Number(partySize) || targetTable.capacity,
                notes: notes.trim()
              });
              showToast({
                title:
                  nextStatus === 'reserved'
                    ? `${targetTable.name} ditandai Dipesan`
                    : `${targetTable.name} kini Terisi`,
                message: guestName.trim()
                  ? `Atas nama ${guestName.trim()} (${partySize} org).`
                  : `Kapasitas ${partySize} orang.`,
                variant: 'success'
              });
            }
            setSeatModalState(null);
            if (openPosAfter) {
              onOpenPosForTable?.({
                ...targetTable,
                status: 'occupied',
                guestName: guestName.trim() || seatModalState.guest?.guestName || ''
              });
            }
          }}
        />
      )}

      {movingTable && (
        <MoveTableModal
          sourceTable={movingTable}
          availableTables={tables.filter((t) => t.status === 'available' && t.id !== movingTable.id)}
          onClose={() => setMovingTable(null)}
          onConfirm={(targetTableId) => {
            const dest = tables.find((t) => t.id === targetTableId);
            onMoveTable?.(movingTable.id, targetTableId);
            setMovingTable(null);
            if (dest) {
              showToast({
                title: `Pindah Meja: ${movingTable.name} → ${dest.name}`,
                message: `${movingTable.name} masuk status Perlu Dibersihkan dan pesanan dipindahkan ke ${dest.name}.`,
                variant: 'success'
              });
            }
          }}
        />
      )}

      <SettleBillModal
        order={settlingBillOrder}
        onClose={() => setSettlingBillOrder(null)}
        onConfirm={async ({ order, method }) => {
          await onSettleOpenBill?.(order, method);
          setSettlingBillOrder(null);
        }}
      />
    </div>
  );
}

/* ==================== SUB-MODALS ==================== */

function AddWaitlistModal({ areaNames = ['Indoor', 'Outdoor', 'VIP'], onClose, onSubmit }) {
  const [guestName, setGuestName] = useState('');
  const [partySize, setPartySize] = useState(2);
  const [preferredArea, setPreferredArea] = useState('Bebas');
  const [phone, setPhone] = useState('');
  const [notes, setNotes] = useState('');

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!guestName.trim()) return;
    onSubmit({
      guestName: guestName.trim(),
      partySize: Math.max(1, Number(partySize) || 1),
      preferredArea,
      phone: phone.trim(),
      notes: notes.trim()
    });
  };

  return (
    <div
      className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center bg-[#141414]/55 backdrop-blur-[2px] p-0 sm:p-4"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <form
        onSubmit={handleSubmit}
        className="w-full sm:max-w-md bg-white border border-[#E5E5E5] rounded-t-3xl sm:rounded-2xl shadow-2xl flex flex-col max-h-[92dvh] overflow-hidden"
      >
        <div className="sm:hidden flex justify-center pt-2.5 pb-1">
          <span className="w-10 h-1 rounded-full bg-zinc-200" />
        </div>
        <div className="px-5 py-4 border-b border-[#E5E5E5] flex items-center justify-between">
          <div>
            <h3 className="text-base font-extrabold text-[#141414]">Tambah Antrean Meja</h3>
            <p className="text-xs text-[#52525B]">
              Sistem akan mencocokkan meja kosong sesuai jumlah orang &amp; area.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg hover:bg-[#FAFAFA] flex items-center justify-center text-[#52525B] cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        <div className="p-5 space-y-4 overflow-y-auto">
          <div>
            <label className="block text-[11px] font-mono font-bold uppercase text-[#52525B] mb-1.5">
              Nama Tamu *
            </label>
            <input
              type="text"
              required
              autoFocus
              value={guestName}
              onChange={(e) => setGuestName(e.target.value)}
              placeholder="Contoh: Ibu Rina / Budi"
              className="w-full bg-[#FAFAFA] border border-[#E5E5E5] rounded-xl px-3.5 py-2.5 text-sm font-semibold text-[#141414] focus:outline-none focus:bg-white focus:border-[#F59E0B]"
            />
          </div>

          <div>
            <label className="block text-[11px] font-mono font-bold uppercase text-[#52525B] mb-1.5">
              Jumlah Orang (Pax)
            </label>
            <div className="flex items-center gap-2 flex-wrap">
              {PAX_PRESETS.map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setPartySize(n)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-extrabold border-2 cursor-pointer tabular-nums transition-colors ${
                    Number(partySize) === n
                      ? 'bg-[#FEF3C7] border-[#F59E0B] text-[#141414]'
                      : 'bg-[#FAFAFA] border-[#E5E5E5] text-[#52525B]'
                  }`}
                >
                  {n} Org
                </button>
              ))}
              <input
                type="number"
                inputMode="numeric"
                min={1}
                max={30}
                value={partySize}
                onChange={(e) => setPartySize(e.target.value)}
                className="w-20 bg-[#FAFAFA] border border-[#E5E5E5] rounded-xl px-3 py-2 text-xs font-mono font-extrabold text-[#141414] tabular-nums focus:outline-none focus:border-[#F59E0B]"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-mono font-bold uppercase text-[#52525B] mb-1.5">
              Preferensi Area
            </label>
            <div className="flex flex-wrap gap-2">
              {['Bebas', ...areaNames].map((area) => (
                <button
                  key={area}
                  type="button"
                  onClick={() => setPreferredArea(area)}
                  className={`py-2 px-3 rounded-xl text-xs font-bold border-2 cursor-pointer transition-colors ${
                    preferredArea === area
                      ? 'bg-[#141414] border-[#141414] text-[#F59E0B]'
                      : 'bg-[#FAFAFA] border-[#E5E5E5] text-[#52525B]'
                  }`}
                >
                  {area}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-mono font-bold uppercase text-[#52525B] mb-1">
                No. HP / WA (Opsional)
              </label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="0812xxxx"
                className="w-full bg-[#FAFAFA] border border-[#E5E5E5] rounded-xl px-3 py-2 text-xs font-semibold text-[#141414] focus:outline-none focus:bg-white focus:border-[#F59E0B]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-mono font-bold uppercase text-[#52525B] mb-1">
                Catatan (Opsional)
              </label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Kursi anak, dekat colokan..."
                className="w-full bg-[#FAFAFA] border border-[#E5E5E5] rounded-xl px-3 py-2 text-xs font-semibold text-[#141414] focus:outline-none focus:bg-white focus:border-[#F59E0B]"
              />
            </div>
          </div>
        </div>

        <div className="px-5 py-4 border-t border-[#E5E5E5] bg-[#FAFAFA] flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 min-h-[42px] rounded-xl bg-white border border-[#E5E5E5] text-xs font-bold text-[#52525B] cursor-pointer"
          >
            Batal
          </button>
          <button
            type="submit"
            className="px-5 py-2.5 min-h-[42px] rounded-xl bg-[#F59E0B] hover:bg-[#D97706] text-[#141414] text-xs font-extrabold cursor-pointer transition-colors"
          >
            Simpan Antrean
          </button>
        </div>
      </form>
    </div>
  );
}

function TableFormModal({
  mode,
  table,
  defaultArea,
  areaNames = ['Indoor', 'Outdoor', 'VIP'],
  onOpenAddRoom,
  existingTables,
  onClose,
  onSave,
  onDelete
}) {
  const initialArea =
    mode === 'edit'
      ? table.area
      : defaultArea && areaNames.includes(defaultArea)
      ? defaultArea
      : areaNames[0] || 'Indoor';
  const initialSuggestion = getNextTableNumber(existingTables, initialArea);
  const [name, setName] = useState(mode === 'edit' ? table.name : initialSuggestion.name);
  const [code, setCode] = useState(mode === 'edit' ? table.code : initialSuggestion.code);
  const [area, setArea] = useState(initialArea);
  const [capacity, setCapacity] = useState(mode === 'edit' ? table.capacity : 4);

  const handleAreaChange = (nextArea) => {
    setArea(nextArea);
    if (mode === 'add') {
      const sug = getNextTableNumber(existingTables, nextArea);
      setName(sug.name);
      setCode(sug.code);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!name.trim()) return;
    onSave({
      name: name.trim(),
      code: code.trim() || name.trim().toUpperCase().slice(0, 6),
      area,
      capacity: Math.max(1, Number(capacity) || 2)
    });
  };

  return (
    <div
      className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center bg-[#141414]/55 backdrop-blur-[2px] p-0 sm:p-4"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <form
        onSubmit={handleSubmit}
        className="w-full sm:max-w-md bg-white border border-[#E5E5E5] rounded-t-3xl sm:rounded-2xl shadow-2xl flex flex-col max-h-[92dvh] overflow-hidden"
      >
        <div className="px-5 py-4 border-b border-[#E5E5E5] flex items-center justify-between">
          <h3 className="text-base font-extrabold text-[#141414]">
            {mode === 'add' ? 'Tambah Meja Baru' : `Edit ${table.name}`}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg hover:bg-[#FAFAFA] flex items-center justify-center text-[#52525B] cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        <div className="p-5 space-y-4 overflow-y-auto">
          <div>
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <label className="block text-[11px] font-mono font-bold uppercase text-[#52525B]">
                Ruangan / Area Penempatan
              </label>
              {onOpenAddRoom && (
                <button
                  type="button"
                  onClick={onOpenAddRoom}
                  className="text-[11px] font-extrabold text-[#B45309] hover:text-[#141414] inline-flex items-center gap-1 cursor-pointer transition-colors"
                >
                  <Plus size={12} /> Ruangan Baru
                </button>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              {areaNames.map((a) => (
                <button
                  key={a}
                  type="button"
                  onClick={() => handleAreaChange(a)}
                  className={`py-2 px-3.5 rounded-xl text-xs font-bold border-2 cursor-pointer transition-colors ${
                    area === a
                      ? 'bg-[#FEF3C7] border-[#F59E0B] text-[#141414]'
                      : 'bg-[#FAFAFA] border-[#E5E5E5] text-[#52525B]'
                  }`}
                >
                  {a}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-mono font-bold uppercase text-[#52525B] mb-1">
                Nama Meja *
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Meja 09"
                className="w-full bg-[#FAFAFA] border border-[#E5E5E5] rounded-xl px-3.5 py-2.5 text-sm font-bold text-[#141414] focus:outline-none focus:bg-white focus:border-[#F59E0B]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-mono font-bold uppercase text-[#52525B] mb-1">
                Kode
              </label>
              <input
                type="text"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="M-09"
                className="w-full bg-[#FAFAFA] border border-[#E5E5E5] rounded-xl px-3 py-2.5 text-sm font-mono font-bold text-[#141414] focus:outline-none focus:bg-white focus:border-[#F59E0B]"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-mono font-bold uppercase text-[#52525B] mb-1.5">
              Kapasitas Kursi
            </label>
            <div className="flex items-center gap-2 flex-wrap">
              {PAX_PRESETS.map((cap) => (
                <button
                  key={cap}
                  type="button"
                  onClick={() => setCapacity(cap)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-extrabold border-2 cursor-pointer tabular-nums ${
                    Number(capacity) === cap
                      ? 'bg-[#141414] border-[#141414] text-[#F59E0B]'
                      : 'bg-[#FAFAFA] border-[#E5E5E5] text-[#52525B]'
                  }`}
                >
                  {cap} Kursi
                </button>
              ))}
              <input
                type="number"
                inputMode="numeric"
                min={1}
                max={24}
                value={capacity}
                onChange={(e) => setCapacity(e.target.value)}
                className="w-20 bg-[#FAFAFA] border border-[#E5E5E5] rounded-xl px-3 py-2 text-xs font-mono font-extrabold text-[#141414] tabular-nums focus:outline-none focus:border-[#F59E0B]"
              />
            </div>
          </div>
        </div>

        <div className="px-5 py-4 border-t border-[#E5E5E5] bg-[#FAFAFA] flex items-center justify-between gap-2">
          {mode === 'edit' ? (
            <button
              type="button"
              onClick={() => onDelete(table)}
              className="px-3.5 py-2 rounded-xl bg-red-50 hover:bg-red-100 border border-red-200 text-red-700 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
            >
              <Trash2 size={13} /> Hapus
            </button>
          ) : (
            <span />
          )}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl bg-white border border-[#E5E5E5] text-xs font-bold text-[#52525B] cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              className="px-5 py-2.5 rounded-xl bg-[#F59E0B] hover:bg-[#D97706] text-[#141414] text-xs font-extrabold cursor-pointer"
            >
              Simpan Meja
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}

function RoomFormModal({ existingRooms = [], onClose, onSave }) {
  const [name, setName] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [style, setStyle] = useState('smoking');
  const [initialTablesCount, setInitialTablesCount] = useState(2);

  const existingNamesSet = new Set(
    existingRooms.map((r) => String(r.name || '').trim().toLowerCase())
  );

  const handleApplyPreset = (preset) => {
    setName(preset.name);
    setSubtitle(preset.subtitle);
    setStyle(preset.style || 'indoor');
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!name.trim()) return;
    onSave({
      name: name.trim(),
      subtitle: subtitle.trim(),
      style,
      initialTablesCount
    });
  };

  return (
    <div
      className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center bg-[#141414]/55 backdrop-blur-[2px] p-0 sm:p-4"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <form
        onSubmit={handleSubmit}
        className="w-full sm:max-w-lg bg-white border border-[#E5E5E5] rounded-t-3xl sm:rounded-2xl shadow-2xl flex flex-col max-h-[92dvh] overflow-hidden"
      >
        <div className="sm:hidden flex justify-center pt-2.5 pb-1">
          <span className="w-10 h-1 rounded-full bg-zinc-200" />
        </div>
        <div className="px-5 py-4 border-b border-[#E5E5E5] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#FEF3C7] border border-[#FDE68A] text-[#B45309] flex items-center justify-center shrink-0">
              <DoorOpen size={17} />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-[#141414]">Tambah Ruangan / Area</h3>
              <p className="text-xs text-[#52525B]">
                Buat zona baru seperti Smoking Area, Non-Smoking, Rooftop, atau Lantai 2.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg hover:bg-[#FAFAFA] flex items-center justify-center text-[#52525B] cursor-pointer shrink-0"
          >
            <X size={16} />
          </button>
        </div>

        <div className="p-5 space-y-4 overflow-y-auto">
          <div>
            <label className="block text-[11px] font-mono font-bold uppercase text-[#52525B] mb-1.5">
              Pilihan Cepat Populer
            </label>
            <div className="flex flex-wrap gap-1.5">
              {ROOM_PRESET_SUGGESTIONS.map((preset) => {
                const alreadyExists = existingNamesSet.has(preset.name.toLowerCase());
                const isPicked = name.trim().toLowerCase() === preset.name.toLowerCase();
                return (
                  <button
                    key={preset.name}
                    type="button"
                    disabled={alreadyExists}
                    onClick={() => handleApplyPreset(preset)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors ${
                      alreadyExists
                        ? 'bg-zinc-100 border-zinc-200 text-zinc-400 cursor-not-allowed line-through'
                        : isPicked
                        ? 'bg-[#141414] border-[#141414] text-[#F59E0B] cursor-pointer'
                        : 'bg-[#FAFAFA] border-[#E5E5E5] text-[#141414] hover:border-[#F59E0B] hover:bg-[#FEF3C7] cursor-pointer'
                    }`}
                  >
                    {preset.name}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-mono font-bold uppercase text-[#52525B] mb-1">
                Nama Ruangan / Area *
              </label>
              <input
                type="text"
                required
                autoFocus
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Contoh: Smoking Indoor"
                className="w-full bg-[#FAFAFA] border border-[#E5E5E5] rounded-xl px-3.5 py-2.5 text-sm font-bold text-[#141414] focus:outline-none focus:bg-white focus:border-[#F59E0B]"
              />
            </div>

            <div>
              <label className="block text-[11px] font-mono font-bold uppercase text-[#52525B] mb-1">
                Keterangan Singkat
              </label>
              <input
                type="text"
                value={subtitle}
                onChange={(e) => setSubtitle(e.target.value)}
                placeholder="Contoh: Khusus merokok, ada exhaust"
                className="w-full bg-[#FAFAFA] border border-[#E5E5E5] rounded-xl px-3.5 py-2.5 text-sm font-medium text-[#141414] focus:outline-none focus:bg-white focus:border-[#F59E0B]"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-mono font-bold uppercase text-[#52525B] mb-1.5">
              Gaya Bingkai Denah
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {[
                { id: 'indoor', label: 'Indoor / AC' },
                { id: 'smoking', label: 'Smoking' },
                { id: 'outdoor', label: 'Outdoor' },
                { id: 'vip', label: 'VIP / Privat' }
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setStyle(opt.id)}
                  className={`py-2 px-2.5 rounded-xl text-xs font-bold border-2 cursor-pointer transition-colors ${
                    style === opt.id
                      ? 'bg-[#FEF3C7] border-[#F59E0B] text-[#141414]'
                      : 'bg-[#FAFAFA] border-[#E5E5E5] text-[#52525B]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-mono font-bold uppercase text-[#52525B] mb-1.5">
              Buat Meja Awal Otomatis
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {[
                { count: 0, label: 'Kosong dulu' },
                { count: 2, label: '+2 Meja' },
                { count: 4, label: '+4 Meja' },
                { count: 6, label: '+6 Meja' }
              ].map((opt) => (
                <button
                  key={opt.count}
                  type="button"
                  onClick={() => setInitialTablesCount(opt.count)}
                  className={`py-2 px-2 rounded-xl text-xs font-extrabold border-2 cursor-pointer transition-colors tabular-nums ${
                    initialTablesCount === opt.count
                      ? 'bg-[#141414] border-[#141414] text-[#F59E0B]'
                      : 'bg-[#FAFAFA] border-[#E5E5E5] text-[#52525B]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="px-5 py-4 border-t border-[#E5E5E5] bg-[#FAFAFA] flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 min-h-[42px] rounded-xl bg-white border border-[#E5E5E5] text-xs font-bold text-[#52525B] cursor-pointer"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={!name.trim()}
            className="px-5 py-2.5 min-h-[42px] rounded-xl bg-[#F59E0B] hover:bg-[#D97706] disabled:opacity-40 text-[#141414] text-xs font-extrabold cursor-pointer transition-colors"
          >
            Simpan Ruangan
          </button>
        </div>
      </form>
    </div>
  );
}

function SeatGuestModal({ state, tables, canOpenPos = true, onClose, onConfirm }) {
  const isWaitlist = state.mode === 'waitlist';
  const recTables = isWaitlist
    ? findRecommendedTablesForGuest(state.guest, tables)
    : [state.table].filter(Boolean);

  const [selectedTableId, setSelectedTableId] = useState(recTables[0]?.id || '');
  const [seatType, setSeatType] = useState('walkin'); // 'walkin' | 'reserve'
  const [guestName, setGuestName] = useState(isWaitlist ? state.guest.guestName : '');
  const [partySize, setPartySize] = useState(
    isWaitlist ? state.guest.partySize : state.table?.capacity || 2
  );
  const [notes, setNotes] = useState(isWaitlist ? state.guest.notes || '' : '');
  const [openPosAfter, setOpenPosAfter] = useState(canOpenPos);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!selectedTableId) return;
    onConfirm({
      tableId: selectedTableId,
      guestName,
      partySize,
      mode: isWaitlist ? 'walkin' : seatType,
      notes,
      openPosAfter: !canOpenPos || (seatType === 'reserve' && !isWaitlist) ? false : openPosAfter
    });
  };

  return (
    <div
      className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center bg-[#141414]/55 backdrop-blur-[2px] p-0 sm:p-4"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <form
        onSubmit={handleSubmit}
        className="w-full sm:max-w-md bg-white border border-[#E5E5E5] rounded-t-3xl sm:rounded-2xl shadow-2xl flex flex-col max-h-[92dvh] overflow-hidden"
      >
        <div className="px-5 py-4 border-b border-[#E5E5E5] flex items-center justify-between">
          <div>
            <h3 className="text-base font-extrabold text-[#141414]">
              {isWaitlist
                ? `Dudukkan Antrean ${state.guest.queueCode}`
                : `Atur Tamu — ${state.table.name}`}
            </h3>
            <p className="text-xs text-[#52525B]">
              {isWaitlist
                ? `${state.guest.guestName} • ${state.guest.partySize} orang (Area: ${state.guest.preferredArea || 'Bebas'})`
                : `Kapasitas ${state.table.capacity} kursi • Area ${state.table.area}`}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg hover:bg-[#FAFAFA] flex items-center justify-center text-[#52525B] cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        <div className="p-5 space-y-4 overflow-y-auto">
          {isWaitlist ? (
            <div className="space-y-2">
              <label className="block text-[11px] font-mono font-bold uppercase text-[#52525B]">
                Pilih Meja Tersedia (Urutan Paling Cocok)
              </label>
              <div className="grid grid-cols-2 gap-2">
                {recTables.map((t, idx) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setSelectedTableId(t.id)}
                    className={`p-3 rounded-xl border-2 text-left cursor-pointer transition-colors ${
                      selectedTableId === t.id
                        ? 'bg-[#FFFBEB] border-[#F59E0B]'
                        : 'bg-[#FAFAFA] border-[#E5E5E5] hover:bg-white'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-xs font-extrabold text-[#141414]">{t.name}</span>
                      {idx === 0 && (
                        <span className="text-[9px] font-mono font-bold bg-[#141414] text-[#F59E0B] px-1.5 py-0.5 rounded">
                          Pas
                        </span>
                      )}
                    </div>
                    <p className="text-[10px] text-[#52525B] mt-0.5 tabular-nums">
                      {t.capacity} kursi • {t.area}
                    </p>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setSeatType('walkin')}
                  className={`py-2.5 px-3 rounded-xl text-xs font-extrabold border-2 cursor-pointer ${
                    seatType === 'walkin'
                      ? 'bg-[#FEF3C7] border-[#F59E0B] text-[#141414]'
                      : 'bg-[#FAFAFA] border-[#E5E5E5] text-[#52525B]'
                  }`}
                >
                  Tandai Terisi (Duduk)
                </button>
                <button
                  type="button"
                  onClick={() => setSeatType('reserve')}
                  className={`py-2.5 px-3 rounded-xl text-xs font-extrabold border-2 cursor-pointer ${
                    seatType === 'reserve'
                      ? 'bg-[#141414] border-[#141414] text-[#F59E0B]'
                      : 'bg-[#FAFAFA] border-[#E5E5E5] text-[#52525B]'
                  }`}
                >
                  Reservasi / Dipesan
                </button>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-2">
                  <label className="block text-[11px] font-mono font-bold uppercase text-[#52525B] mb-1">
                    Nama Tamu (Opsional)
                  </label>
                  <input
                    type="text"
                    value={guestName}
                    onChange={(e) => setGuestName(e.target.value)}
                    placeholder="Contoh: Ibu Rina / Tamu Langsung"
                    className="w-full bg-[#FAFAFA] border border-[#E5E5E5] rounded-xl px-3 py-2 text-xs font-semibold text-[#141414] focus:outline-none focus:bg-white focus:border-[#F59E0B]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-mono font-bold uppercase text-[#52525B] mb-1">
                    Jumlah Org
                  </label>
                  <input
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={24}
                    value={partySize}
                    onChange={(e) => setPartySize(e.target.value)}
                    className="w-full bg-[#FAFAFA] border border-[#E5E5E5] rounded-xl px-3 py-2 text-xs font-mono font-extrabold text-[#141414] tabular-nums focus:outline-none focus:border-[#F59E0B]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-mono font-bold uppercase text-[#52525B] mb-1">
                  Catatan (Opsional)
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Contoh: Jam kedatangan 19:00 / request khusus"
                  className="w-full bg-[#FAFAFA] border border-[#E5E5E5] rounded-xl px-3 py-2 text-xs font-semibold text-[#141414] focus:outline-none focus:bg-white focus:border-[#F59E0B]"
                />
              </div>
            </>
          )}

          {canOpenPos && (isWaitlist || seatType === 'walkin') && (
            <label className="flex items-center gap-2.5 bg-[#FAFAFA] border border-[#E5E5E5] rounded-xl px-3.5 py-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={openPosAfter}
                onChange={(e) => setOpenPosAfter(e.target.checked)}
                className="accent-[#F59E0B] w-4 h-4"
              />
              <span className="text-xs font-bold text-[#141414]">
                Langsung buka Kasir (POS) untuk meja ini
              </span>
            </label>
          )}
        </div>

        <div className="px-5 py-4 border-t border-[#E5E5E5] bg-[#FAFAFA] flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl bg-white border border-[#E5E5E5] text-xs font-bold text-[#52525B] cursor-pointer"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={!selectedTableId}
            className="px-5 py-2.5 rounded-xl bg-[#F59E0B] hover:bg-[#D97706] disabled:opacity-50 text-[#141414] text-xs font-extrabold cursor-pointer"
          >
            Konfirmasi
          </button>
        </div>
      </form>
    </div>
  );
}

function MoveTableModal({ sourceTable, availableTables, onClose, onConfirm }) {
  const [targetId, setTargetId] = useState(availableTables[0]?.id || '');

  return (
    <div
      className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center bg-[#141414]/55 backdrop-blur-[2px] p-0 sm:p-4"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="w-full sm:max-w-md bg-white border border-[#E5E5E5] rounded-t-3xl sm:rounded-2xl shadow-2xl flex flex-col max-h-[92dvh] overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E5E5E5] flex items-center justify-between">
          <div>
            <h3 className="text-base font-extrabold text-[#141414]">
              Pindah Meja dari {sourceTable.name}
            </h3>
            <p className="text-xs text-[#52525B]">
              Order aktif &amp; status tamu otomatis berpindah ke meja tujuan.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg hover:bg-[#FAFAFA] flex items-center justify-center text-[#52525B] cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        <div className="p-5 space-y-3 overflow-y-auto">
          {availableTables.length === 0 ? (
            <div className="text-center py-6 space-y-1.5">
              <RotateCcw size={24} className="mx-auto text-zinc-300" />
              <p className="text-xs font-bold text-[#141414]">Tidak ada meja tersedia saat ini</p>
              <p className="text-[11px] text-[#52525B]">
                Bersihkan meja lain terlebih dahulu agar bisa dijadikan meja tujuan.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2.5">
              {availableTables.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTargetId(t.id)}
                  className={`p-3 rounded-xl border-2 text-left cursor-pointer transition-colors ${
                    targetId === t.id
                      ? 'bg-[#FFFBEB] border-[#F59E0B]'
                      : 'bg-[#FAFAFA] border-[#E5E5E5] hover:bg-white'
                  }`}
                >
                  <span className="block text-xs font-extrabold text-[#141414]">{t.name}</span>
                  <span className="block text-[10px] text-[#52525B] mt-0.5 tabular-nums">
                    {t.capacity} kursi • {t.area}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="px-5 py-4 border-t border-[#E5E5E5] bg-[#FAFAFA] flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl bg-white border border-[#E5E5E5] text-xs font-bold text-[#52525B] cursor-pointer"
          >
            Batal
          </button>
          <button
            type="button"
            disabled={!targetId}
            onClick={() => targetId && onConfirm(targetId)}
            className="px-5 py-2.5 rounded-xl bg-[#F59E0B] hover:bg-[#D97706] disabled:opacity-50 text-[#141414] text-xs font-extrabold cursor-pointer"
          >
            Pindahkan Sekarang
          </button>
        </div>
      </div>
    </div>
  );
}
