import { useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import QRCode from 'qrcode';
import {
  CheckCircle2,
  Clock,
  CreditCard,
  MapPin,
  Maximize2,
  Minimize2,
  Monitor,
  QrCode,
  Receipt,
  ShieldCheck,
  ShoppingBag,
  Store,
  UtensilsCrossed,
  Wallet,
  Wifi,
  WifiOff,
  ArrowRight
} from 'lucide-react';
import { subscribeCustomerDisplay } from '../../../utils/customerDisplaySync';

function formatRupiah(value) {
  return `Rp ${Math.max(0, Math.round(Number(value) || 0)).toLocaleString('id-ID')}`;
}

function formatPaymentLabel(method) {
  const m = String(method || '').toLowerCase();
  if (m === 'qris') return 'QRIS';
  if (m === 'cash' || m === 'tunai') return 'Tunai';
  if (m === 'card' || m === 'kartu') return 'Kartu Debit / Kredit';
  if (m === 'open_bill') return 'Bayar Nanti (Open Bill)';
  return method || 'QRIS';
}

function sanitizeInputCode(raw = '') {
  return String(raw || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 8);
}

export default function CustomerDisplayView({ initialCode = '', initialStoreName = '', initialOutletName = '' }) {
  const [pairCode, setPairCode] = useState(() => sanitizeInputCode(initialCode));
  const [manualCodeInput, setManualCodeInput] = useState('');
  const [displayState, setDisplayState] = useState(null);
  const [connectionStatus, setConnectionStatus] = useState('waiting');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [clockLabel, setClockLabel] = useState(() =>
    new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })
  );
  const [activeSlideIdx, setActiveSlideIdx] = useState(0);
  const [qrisDataUrl, setQrisDataUrl] = useState('');
  const [dismissedReceiptId, setDismissedReceiptId] = useState('');

  // Jam digital real-time (update per 15 detik, hemat CPU)
  useEffect(() => {
    const updateClock = () => {
      setClockLabel(
        new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })
      );
    };
    const timer = window.setInterval(updateClock, 15000);
    return () => window.clearInterval(timer);
  }, []);

  // Pantau status fullscreen browser
  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  // Berlangganan pembaruan live dari Kasir (BroadcastChannel + localStorage + Supabase Realtime)
  useEffect(() => {
    if (!pairCode) return undefined;
    const unsubscribe = subscribeCustomerDisplay(pairCode, {
      onState: (nextState) => {
        setDisplayState(nextState);
      },
      onConnectionChange: (status) => {
        setConnectionStatus(status);
      }
    });
    return () => unsubscribe?.();
  }, [pairCode]);

  const items = useMemo(
    () => (Array.isArray(displayState?.items) ? displayState.items : []),
    [displayState]
  );
  const featuredMenus = useMemo(
    () => (Array.isArray(displayState?.featuredMenus) ? displayState.featuredMenus : []),
    [displayState]
  );

  // Auto-rotasi showcase menu unggulan saat layar sedang Idle
  useEffect(() => {
    if (featuredMenus.length <= 1 || items.length > 0) return undefined;
    const timer = window.setInterval(() => {
      setActiveSlideIdx((prev) => (prev + 1) % featuredMenus.length);
    }, 5500);
    return () => window.clearInterval(timer);
  }, [featuredMenus.length, items.length]);

  const receipt = displayState?.receipt || null;
  const receiptKey = receipt ? `${receipt.orderNumber || ''}-${receipt.total || 0}-${receipt.date || ''}` : '';
  const isShowingSuccess =
    items.length === 0 &&
    displayState?.status === 'success' &&
    Boolean(receipt) &&
    dismissedReceiptId !== receiptKey;

  // Auto-kembali ke layar sambutan setelah 7 detik selesai transaksi
  useEffect(() => {
    if (!isShowingSuccess || !receiptKey) return undefined;
    const timer = window.setTimeout(() => {
      setDismissedReceiptId(receiptKey);
    }, 7000);
    return () => window.clearTimeout(timer);
  }, [isShowingSuccess, receiptKey]);

  const storeName =
    displayState?.storeName || initialStoreName || 'Stocko Counter';
  const rawOutletName = String(displayState?.outletName || initialOutletName || '').trim();
  const isGenericAllBranches =
    !rawOutletName ||
    rawOutletName.toLowerCase().includes('semua cabang') ||
    rawOutletName.toLowerCase() === 'kasir utama' ||
    rawOutletName.toLowerCase() === storeName.trim().toLowerCase();
  const outletName = isGenericAllBranches ? '' : rawOutletName;
  const activeTableLabel = String(displayState?.tableLabel || '').trim();
  const activeChannelLabel =
    displayState?.orderChannelLabel || (displayState?.businessType === 'retail' ? 'Belanja di Toko' : 'Dine-In');
  const businessType = displayState?.businessType || 'fnb';
  const isRetail = businessType === 'retail';
  const totalAmount = Number(displayState?.totalAmount || 0);
  const totalItems = Number(displayState?.totalItems || 0);
  const paymentMethod = displayState?.paymentMethod || 'qris';
  const isCashPaymentOpen = displayState?.status === 'cash_payment';
  const cashReceived = Number(displayState?.cashReceived || 0);
  const cashChange = Math.max(0, cashReceived - totalAmount);
  const isPayLater = displayState?.paymentFlow === 'pay_later';

  // Generate QRIS SVG/DataURL lokal (100% jalan offline) saat metode bayar QRIS aktif
  const qrisPayloadString = useMemo(() => {
    if (items.length === 0 || paymentMethod !== 'qris' || isPayLater) return '';
    return `STOCKO-QRIS|MERCHANT:${storeName}|OUTLET:${outletName}|TOTAL:${Math.round(totalAmount)}|ITEMS:${totalItems}`;
  }, [items.length, paymentMethod, isPayLater, storeName, outletName, totalAmount, totalItems]);

  useEffect(() => {
    if (!qrisPayloadString) return undefined;
    let active = true;
    QRCode.toDataURL(qrisPayloadString, {
      width: 240,
      margin: 1,
      color: { dark: '#141414', light: '#FFFFFF' }
    })
      .then((url) => {
        if (active) setQrisDataUrl(url);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [qrisPayloadString]);

  const handleToggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen?.();
      } else {
        await document.exitFullscreen?.();
      }
    } catch {
      // Abaikan jika browser membatasi fullscreen
    }
  };

  const handleConnectManualCode = (e) => {
    e.preventDefault();
    const clean = sanitizeInputCode(manualCodeInput);
    if (clean.length < 4) return;
    setPairCode(clean);
    try {
      const nextUrl = new URL(window.location.href);
      nextUrl.searchParams.set('display', 'customer');
      nextUrl.searchParams.set('code', clean);
      window.history.replaceState({}, '', nextUrl.toString());
    } catch {
      // Abaikan
    }
  };

  const safeSlideIdx = featuredMenus.length > 0 ? activeSlideIdx % featuredMenus.length : 0;
  const activeFeatured = featuredMenus[safeSlideIdx] || null;

  // Layar Pairing Manual bila dibuka tanpa parameter ?code=
  if (!pairCode) {
    return (
      <div className="min-h-[100dvh] bg-[#FAFAFA] text-[#141414] cfd-dot-grid flex items-center justify-center p-4 sm:p-8 relative overflow-hidden">
        {/* Ornamen Geometris Statis Berputar Lembut */}
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center opacity-60" aria-hidden="true">
          <div className="w-[540px] h-[540px] rounded-full border border-[#E5E5E5] cfd-orbit-slow flex items-center justify-center">
            <div className="w-3 h-3 rounded-full bg-[#F59E0B] -translate-y-[270px]" />
          </div>
        </div>

        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
          className="relative z-10 w-full max-w-md bg-white border border-[#E5E5E5] rounded-3xl p-6 sm:p-8 shadow-xl space-y-6"
        >
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-[#141414] text-[#F59E0B] flex items-center justify-center shrink-0">
              <Monitor size={22} />
            </div>
            <div>
              <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-[#B45309] bg-[#FEF3C7] border border-[#FDE68A] px-2 py-0.5 rounded-md">
                Layar Pelanggan POS
              </span>
              <h1 className="text-xl font-extrabold tracking-tight text-[#141414] mt-1">
                Hubungkan ke Kasir
              </h1>
            </div>
          </div>

          <p className="text-sm text-[#52525B] leading-relaxed">
            Masukkan <strong className="text-[#141414]">6 karakter Kode Layar</strong> yang tampil pada tombol{' '}
            <strong className="text-[#141414]">Layar Pelanggan</strong> di perangkat Kasir Stocko.
          </p>

          <form onSubmit={handleConnectManualCode} className="space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="cfd-manual-code"
                className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#52525B] block"
              >
                Kode Layar Kasir
              </label>
              <input
                id="cfd-manual-code"
                type="text"
                value={manualCodeInput}
                onChange={(e) => setManualCodeInput(sanitizeInputCode(e.target.value))}
                placeholder="Contoh: A7K9P2"
                maxLength={8}
                autoFocus
                className="w-full h-14 bg-[#FAFAFA] border-2 border-[#E5E5E5] focus:border-[#F59E0B] focus:bg-white rounded-2xl px-4 text-center font-mono text-2xl font-extrabold tracking-[0.28em] text-[#141414] uppercase focus:outline-none transition-colors"
              />
            </div>

            <button
              type="submit"
              disabled={manualCodeInput.length < 4}
              className="w-full min-h-[48px] bg-[#F59E0B] hover:bg-[#D97706] disabled:opacity-40 disabled:cursor-not-allowed text-[#141414] font-extrabold text-sm rounded-2xl inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
            >
              <span>Mulai Tampilkan Layar Pelanggan</span>
              <ArrowRight size={16} />
            </button>
          </form>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="min-h-[100dvh] md:h-[100dvh] md:overflow-hidden overscroll-none bg-[#FAFAFA] text-[#141414] flex flex-col selection:bg-[#F59E0B]/30">
      {/* TOP BAR EDITORIAL */}
      <header className="shrink-0 bg-white border-b border-[#E5E5E5] px-3.5 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-2.5 sm:gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-[#141414] text-[#F59E0B] flex items-center justify-center shrink-0 font-extrabold text-sm tracking-tight">
            S.
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="text-sm sm:text-base font-extrabold tracking-tight text-[#141414] truncate">
                {storeName}
              </h1>
              {outletName && (
                <span className="hidden sm:inline-flex items-center gap-1 font-mono text-[10px] font-bold uppercase tracking-wider bg-[#FAFAFA] border border-[#E5E5E5] text-[#52525B] px-2 py-0.5 rounded-md truncate max-w-[180px]">
                  <Store size={10} className="text-[#D97706] shrink-0" />
                  {outletName}
                </span>
              )}
            </div>
            <p className="text-[11px] text-[#52525B] font-medium truncate">
              Layar Informasi Pesanan Pelanggan
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-[11px] font-bold whitespace-nowrap ${
              connectionStatus === 'connected'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                : 'bg-[#FFFBEB] border-[#FDE68A] text-[#B45309]'
            }`}
          >
            {connectionStatus === 'connected' ? (
              <>
                <span className="relative flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-500 opacity-75" />
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-600" />
                </span>
                <Wifi size={12} className="shrink-0" />
                <span className="hidden sm:inline">Terhubung Live</span>
              </>
            ) : (
              <>
                <WifiOff size={12} className="shrink-0" />
                <span className="hidden sm:inline">Menunggu Kasir</span>
              </>
            )}
          </span>

          <span className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-[#FAFAFA] border border-[#E5E5E5] font-mono text-[11px] font-bold text-[#52525B] tabular-nums">
            <span>KODE</span>
            <strong className="text-[#141414] tracking-wider">{pairCode}</strong>
          </span>

          <span className="hidden min-[420px]:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-[#FAFAFA] border border-[#E5E5E5] font-mono text-xs font-extrabold text-[#141414] tabular-nums">
            <Clock size={12} className="text-[#D97706]" />
            {clockLabel}
          </span>

          <button
            type="button"
            onClick={handleToggleFullscreen}
            aria-label={isFullscreen ? 'Keluar layar penuh' : 'Tampilkan layar penuh'}
            title={isFullscreen ? 'Keluar Layar Penuh' : 'Layar Penuh'}
            className="min-h-[40px] min-w-[40px] rounded-xl bg-white hover:bg-[#FAFAFA] border border-[#E5E5E5] text-[#141414] flex items-center justify-center cursor-pointer transition-colors"
          >
            {isFullscreen ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
          </button>
        </div>
      </header>

      {/* BODY UTAMA: 3 STATE (SUCCESS | ACTIVE ORDER | IDLE WELCOME) */}
      <main className="flex-1 min-h-0 p-3.5 sm:p-5 lg:p-7 flex flex-col">
        <AnimatePresence mode="wait">
          {isShowingSuccess && receipt ? (
            /* ================= STATE 3: TRANSAKSI BERHASIL ================= */
            <motion.section
              key={`success-${receiptKey}`}
              initial={{ opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.98 }}
              transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
              className="flex-1 bg-white border-2 border-[#F59E0B] rounded-3xl p-6 sm:p-10 flex flex-col items-center justify-center text-center relative overflow-hidden cfd-dot-grid"
            >
              <div className="relative mb-6">
                <span className="absolute inset-0 rounded-full border-2 border-emerald-500/40 cfd-pulse-ring" aria-hidden="true" />
                <div className="w-20 h-20 rounded-full bg-emerald-50 border-2 border-emerald-500 text-emerald-600 flex items-center justify-center relative z-10">
                  <CheckCircle2 size={40} strokeWidth={2.2} />
                </div>
              </div>

              <div className="flex items-center justify-center gap-2 flex-wrap">
                <span className="font-mono text-xs font-extrabold uppercase tracking-widest bg-[#FEF3C7] text-[#92400E] border border-[#FDE68A] px-3 py-1 rounded-full">
                  Pembayaran Berhasil
                </span>
                {receipt.tableLabel && (
                  <span className="inline-flex items-center gap-1.5 bg-[#F59E0B] text-[#141414] text-xs font-extrabold px-3.5 py-1 rounded-full">
                    <MapPin size={13} />
                    <span>{receipt.tableLabel}</span>
                  </span>
                )}
              </div>

              <h2 className="text-2xl sm:text-4xl font-extrabold tracking-tight text-[#141414] mt-4">
                Terima Kasih atas Pesanan Anda
              </h2>
              <p className="text-sm sm:text-base text-[#52525B] font-medium mt-2 max-w-lg">
                {isRetail
                  ? 'Transaksi Anda telah selesai. Selamat berbelanja kembali!'
                  : 'Pesanan Anda sedang disiapkan oleh tim kami. Mohon tunggu sebentar ya.'}
              </p>

              <div className="mt-7 w-full max-w-xl grid grid-cols-1 sm:grid-cols-3 gap-3 text-left">
                <div className="bg-[#FAFAFA] border border-[#E5E5E5] rounded-2xl p-4">
                  <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#52525B] block">
                    Nomor Pesanan
                  </span>
                  <p className="font-mono text-base font-extrabold text-[#141414] mt-1 tabular-nums truncate">
                    {receipt.orderNumber || 'POS-OK'}
                  </p>
                </div>

                <div className="bg-[#141414] text-white rounded-2xl p-4">
                  <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-zinc-400 block">
                    Total Dibayar ({formatPaymentLabel(receipt.paymentMethod)})
                  </span>
                  <p className="font-mono text-lg font-extrabold text-[#F59E0B] mt-1 tabular-nums">
                    {formatRupiah(receipt.total)}
                  </p>
                </div>

                <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4">
                  <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-emerald-700 block">
                    {receipt.paymentMethod === 'cash' ? 'Kembalian Tunai' : 'Status Pembayaran'}
                  </span>
                  <p className="font-mono text-lg font-extrabold text-emerald-700 mt-1 tabular-nums">
                    {receipt.paymentMethod === 'cash' ? formatRupiah(receipt.change || 0) : 'LUNAS'}
                  </p>
                </div>
              </div>

              {/* Garis hitung mundur kembali ke layar sambutan */}
              <div className="mt-8 w-full max-w-md space-y-2">
                <div className="h-1.5 w-full bg-zinc-200 rounded-full overflow-hidden">
                  <motion.div
                    initial={{ scaleX: 1 }}
                    animate={{ scaleX: 0 }}
                    transition={{ duration: 7, ease: 'linear' }}
                    style={{ transformOrigin: 'left center' }}
                    className="h-full w-full bg-[#F59E0B]"
                  />
                </div>
                <p className="text-[11px] font-medium text-[#52525B]">
                  Layar otomatis kembali siap melayani pelanggan berikutnya...
                </p>
              </div>
            </motion.section>
          ) : items.length > 0 ? (
            /* ================= STATE 2: PESANAN AKTIF (LIVE CART) ================= */
            <motion.section
              key="ordering-view"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
              className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-12 gap-4 lg:gap-6"
            >
              {/* KIRI (7 KOLOM): DAFTAR ITEM PESANAN LIVE */}
              <div className="md:col-span-7 bg-white border border-[#E5E5E5] rounded-3xl flex flex-col min-h-0 overflow-hidden shadow-sm">
                <div className="px-5 sm:px-6 py-4 border-b border-[#E5E5E5] flex flex-wrap items-center justify-between gap-3 shrink-0">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-[#FEF3C7] border border-[#FDE68A] text-[#B45309] flex items-center justify-center shrink-0">
                      <Receipt size={19} />
                    </div>
                    <div className="min-w-0">
                      <h2 className="text-base sm:text-lg font-extrabold text-[#141414] leading-tight">
                        Pesanan Anda
                      </h2>
                      <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                        <span className="text-xs font-bold text-[#52525B]">
                          {activeChannelLabel}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 flex-wrap shrink-0">
                    {activeTableLabel && (
                      <div className="inline-flex items-center gap-2 bg-[#FEF3C7] border-2 border-[#F59E0B] text-[#141414] px-3.5 py-1.5 rounded-xl shadow-sm">
                        <span className="w-6 h-6 rounded-lg bg-[#F59E0B] text-[#141414] flex items-center justify-center shrink-0">
                          <MapPin size={14} strokeWidth={2.5} />
                        </span>
                        <div className="leading-none">
                          <span className="block font-mono text-[9px] font-extrabold uppercase tracking-wider text-[#92400E]">
                            Nomor Meja
                          </span>
                          <span className="block text-sm font-extrabold text-[#141414] tracking-tight mt-0.5">
                            {activeTableLabel}
                          </span>
                        </div>
                      </div>
                    )}

                    <span className="font-mono text-xs font-extrabold bg-[#141414] text-[#F59E0B] px-3.5 py-2.5 rounded-xl tabular-nums">
                      {totalItems} Item
                    </span>
                  </div>
                </div>

                <div className="flex-1 overflow-y-auto overscroll-y-contain p-4 sm:p-5 space-y-2.5">
                  <AnimatePresence initial={false}>
                    {items.map((item, idx) => {
                      const lineTotal = (Number(item.price) || 0) * (Number(item.qty) || 0);
                      return (
                        <motion.div
                          key={item.cartKey || `${item.id}-${idx}`}
                          layout
                          initial={{ opacity: 0, x: -12 }}
                          animate={{ opacity: 1, x: 0 }}
                          exit={{ opacity: 0, x: 12 }}
                          transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                          className="bg-[#FAFAFA] border border-[#E5E5E5] rounded-2xl p-3.5 sm:p-4 flex items-start justify-between gap-3.5"
                        >
                          <div className="flex items-start gap-3.5 min-w-0 flex-1">
                            {item.image ? (
                              <img
                                src={item.image}
                                alt={item.name}
                                className="w-12 h-12 sm:w-14 sm:h-14 rounded-xl object-cover border border-[#E5E5E5] shrink-0 bg-white"
                              />
                            ) : (
                              <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-xl bg-white border border-[#E5E5E5] text-[#D97706] flex items-center justify-center shrink-0">
                                {isRetail ? <ShoppingBag size={20} /> : <UtensilsCrossed size={20} />}
                              </div>
                            )}

                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="font-mono text-xs font-extrabold bg-[#F59E0B] text-[#141414] px-2 py-0.5 rounded-lg tabular-nums shrink-0">
                                  {item.qty}x
                                </span>
                                <h3 className="text-sm sm:text-base font-extrabold text-[#141414] leading-snug break-words">
                                  {item.name}
                                </h3>
                              </div>

                              <p className="font-mono text-xs text-[#52525B] mt-1 tabular-nums">
                                @ {formatRupiah(item.price)}
                              </p>

                              {item.note && (
                                <p className="mt-2 inline-block text-xs font-semibold text-[#92400E] bg-[#FFFBEB] border border-[#FDE68A] px-2.5 py-1 rounded-lg break-words">
                                  {item.note}
                                </p>
                              )}
                            </div>
                          </div>

                          <div className="text-right shrink-0 pt-0.5">
                            <p className="font-mono text-base sm:text-lg font-extrabold text-[#141414] tabular-nums">
                              {formatRupiah(lineTotal)}
                            </p>
                          </div>
                        </motion.div>
                      );
                    })}
                  </AnimatePresence>
                </div>

                <div className="px-5 sm:px-6 py-3.5 bg-[#FAFAFA] border-t border-[#E5E5E5] flex items-center justify-between gap-2 text-xs text-[#52525B] shrink-0">
                  <span className="inline-flex items-center gap-1.5 font-medium">
                    <ShieldCheck size={14} className="text-emerald-600 shrink-0" />
                    Mohon periksa kembali item &amp; catatan pesanan Anda.
                  </span>
                  <span className="font-mono text-[11px] font-bold text-[#141414] tabular-nums shrink-0">
                    {items.length} baris
                  </span>
                </div>
              </div>

              {/* KANAN (5 KOLOM): PANEL TOTAL & METODE PEMBAYARAN KONTRAS TINGGI */}
              <div className="md:col-span-5 bg-[#141414] text-white rounded-3xl p-5 lg:p-6 xl:p-7 flex flex-col justify-between gap-4 lg:gap-5 shadow-xl relative min-h-0 overflow-y-auto overscroll-y-contain">
                {/* Dekorasi cincin sudut statis berputar pelan */}
                <div
                  className="pointer-events-none absolute -top-20 -right-20 w-56 h-56 rounded-full border border-zinc-800 cfd-orbit-slow flex items-start justify-center"
                  aria-hidden="true"
                >
                  <span className="w-2 h-2 rounded-full bg-[#F59E0B] -mt-1" />
                </div>

                {/* Header Total */}
                <div className="relative z-10 space-y-1.5 border-b border-zinc-800 pb-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] font-bold uppercase tracking-widest text-zinc-400">
                      Total Tagihan
                    </span>
                    <span className="font-mono text-[10px] font-extrabold uppercase px-2.5 py-1 rounded-lg bg-[#F59E0B]/15 text-[#F59E0B] border border-[#F59E0B]/30">
                      {isPayLater ? 'Bayar Nanti' : formatPaymentLabel(paymentMethod)}
                    </span>
                  </div>
                  <p className="font-mono text-3xl sm:text-4xl xl:text-5xl font-extrabold text-[#F59E0B] tracking-tight tabular-nums">
                    {formatRupiah(totalAmount)}
                  </p>
                  <p className="text-xs text-zinc-400 font-medium tabular-nums">
                    Termasuk {totalItems} item pesanan • Harga transparan tanpa biaya tersembunyi
                  </p>
                </div>

                {/* Blok Instruksi Bayar Kontekstual */}
                <div className="relative z-10 flex-1 flex flex-col justify-center">
                  {isCashPaymentOpen ? (
                    <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-4">
                      <div className="flex items-center gap-2 text-[#F59E0B]">
                        <Wallet size={18} />
                        <span className="text-xs font-extrabold uppercase tracking-wider">
                          Pembayaran Tunai
                        </span>
                      </div>
                      <div className="space-y-2.5">
                        <div className="flex items-center justify-between text-sm">
                          <span className="text-zinc-400 font-medium">Uang Diterima</span>
                          <span className="font-mono font-extrabold text-white text-lg tabular-nums">
                            {cashReceived > 0 ? formatRupiah(cashReceived) : 'Menunggu...'}
                          </span>
                        </div>
                        <div className="h-px bg-zinc-800" />
                        <div className="flex items-center justify-between">
                          <span className="text-emerald-400 font-bold text-sm">Kembalian</span>
                          <span className="font-mono font-extrabold text-emerald-400 text-2xl tabular-nums">
                            {cashReceived >= totalAmount ? formatRupiah(cashChange) : 'Rp 0'}
                          </span>
                        </div>
                      </div>
                    </div>
                  ) : isPayLater ? (
                    <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-2.5">
                      <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#F59E0B] uppercase tracking-wider">
                        <Receipt size={15} /> Mode Open Bill
                      </span>
                      <p className="text-sm text-zinc-200 font-semibold leading-relaxed">
                        Pesanan dicatat ke tagihan meja dan dapat dibayar setelah selesai bersantap.
                      </p>
                    </div>
                  ) : paymentMethod === 'qris' ? (
                    <div className="bg-white text-[#141414] rounded-2xl p-4 sm:p-5 flex flex-col items-center text-center gap-3">
                      <div className="flex items-center gap-2">
                        <QrCode size={16} className="text-[#D97706]" />
                        <span className="font-mono text-xs font-extrabold uppercase tracking-wider text-[#141414]">
                          Scan QRIS untuk Membayar
                        </span>
                      </div>

                      <div className="relative p-2.5 bg-[#FAFAFA] border-2 border-[#141414] rounded-2xl overflow-hidden">
                        {qrisDataUrl ? (
                          <img
                            src={qrisDataUrl}
                            alt="Kode QRIS Pembayaran"
                            className="w-36 h-36 xl:w-44 xl:h-44 object-contain block"
                          />
                        ) : (
                          <div className="w-36 h-36 xl:w-44 xl:h-44 flex items-center justify-center text-zinc-400">
                            <QrCode size={48} />
                          </div>
                        )}
                        {/* Garis scan amber animasi statis */}
                        <div
                          className="pointer-events-none absolute left-2 right-2 top-2 h-0.5 bg-[#F59E0B] cfd-scan-line"
                          aria-hidden="true"
                        />
                      </div>

                      <p className="text-xs text-[#52525B] font-medium">
                        Mendukung seluruh M-Banking &amp; E-Wallet (GoPay, OVO, Dana, ShopeePay)
                      </p>
                    </div>
                  ) : paymentMethod === 'card' ? (
                    <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-3 text-center">
                      <div className="w-12 h-12 rounded-2xl bg-[#F59E0B]/15 border border-[#F59E0B]/30 text-[#F59E0B] mx-auto flex items-center justify-center cfd-float-gentle">
                        <CreditCard size={24} />
                      </div>
                      <h3 className="text-base font-extrabold text-white">
                        Pembayaran Kartu Debit / Kredit
                      </h3>
                      <p className="text-xs text-zinc-400 leading-relaxed">
                        Silakan tempelkan (tap) atau masukkan kartu Anda pada mesin EDC di meja kasir.
                      </p>
                    </div>
                  ) : (
                    <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-3 text-center">
                      <div className="w-12 h-12 rounded-2xl bg-[#F59E0B]/15 border border-[#F59E0B]/30 text-[#F59E0B] mx-auto flex items-center justify-center cfd-float-gentle">
                        <Wallet size={24} />
                      </div>
                      <h3 className="text-base font-extrabold text-white">
                        Pembayaran Tunai di Kasir
                      </h3>
                      <p className="text-xs text-zinc-400 leading-relaxed">
                        Nominal uang diterima dan kembalian akan langsung tampil di layar ini saat kasir memproses pembayaran.
                      </p>
                    </div>
                  )}
                </div>

                {/* Footer Brand */}
                <div className="relative z-10 pt-3 border-t border-zinc-800 flex items-center justify-between text-[11px] text-zinc-500">
                  <span className="font-bold text-zinc-300">Powered by Stocko.</span>
                  <span className="font-mono">Dual-Screen Live POS</span>
                </div>
              </div>
            </motion.section>
          ) : (
            /* ================= STATE 1: IDLE / SELAMAT DATANG ================= */
            <motion.section
              key="idle-view"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
              className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-12 gap-4 lg:gap-6"
            >
              {/* KIRI (7 KOLOM): HERO SAMBUTAN + ANIMASI GEOMETRIS STATIS + SHOWCASE MENU */}
              <div className="md:col-span-7 bg-white border border-[#E5E5E5] rounded-3xl p-5 sm:p-7 lg:p-9 flex flex-col justify-between relative min-h-0 overflow-y-auto overscroll-y-contain cfd-dot-grid shadow-sm">
                {/* Cincin arsitektural statis berputar halus di sudut kanan atas */}
                <div
                  className="pointer-events-none absolute -top-24 -right-24 w-72 h-72 sm:w-96 sm:h-96 flex items-center justify-center opacity-80"
                  aria-hidden="true"
                >
                  <div className="w-full h-full rounded-full border border-[#E5E5E5] cfd-orbit-slow flex items-start justify-center">
                    <span className="w-3 h-3 rounded-full bg-[#F59E0B] -mt-1.5" />
                  </div>
                  <div className="absolute w-[70%] h-[70%] rounded-full border border-dashed border-zinc-300 cfd-orbit-reverse flex items-end justify-center">
                    <span className="w-2 h-2 rounded-full bg-[#141414] -mb-1" />
                  </div>
                </div>

                <div className="relative z-10 space-y-4 max-w-xl">
                  <span className="inline-flex items-center gap-2 font-mono text-[11px] font-extrabold uppercase tracking-widest bg-[#FEF3C7] text-[#92400E] border border-[#FDE68A] px-3 py-1 rounded-full">
                    <span className="w-2 h-2 rounded-full bg-[#F59E0B]" />
                    Siap Melayani Anda
                  </span>

                  <h2 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-[#141414] leading-[1.12]">
                    Selamat Datang di{' '}
                    <span className="text-[#D97706]">{storeName}</span>
                  </h2>

                  <p className="text-sm sm:text-base text-[#52525B] font-medium leading-relaxed">
                    Silakan sebutkan pesanan Anda di kasir. Rincian item, catatan add-on, dan total pembayaran akan tampil transparan di layar ini secara langsung.
                  </p>
                </div>

                {/* Showcase Menu Unggulan (Otomatis berganti lembut saat idle) */}
                {activeFeatured ? (
                  <div className="relative z-10 mt-6 pt-5 border-t border-[#E5E5E5]">
                    <div className="flex items-center justify-between gap-2 mb-3">
                      <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-[#52525B]">
                        {isRetail ? 'Produk Pilihan Hari Ini' : 'Rekomendasi Menu Hari Ini'}
                      </span>
                      {featuredMenus.length > 1 && (
                        <div className="flex items-center gap-1.5">
                          {featuredMenus.map((m, i) => (
                            <span
                              key={m.id || i}
                              className={`h-1.5 rounded-full transition-all duration-300 ${
                                i === safeSlideIdx ? 'w-6 bg-[#F59E0B]' : 'w-1.5 bg-zinc-300'
                              }`}
                            />
                          ))}
                        </div>
                      )}
                    </div>

                    <AnimatePresence mode="wait">
                      <motion.div
                        key={activeFeatured.id || safeSlideIdx}
                        initial={{ opacity: 0, x: 14 }}
                        animate={{ opacity: 1, x: 0 }}
                        exit={{ opacity: 0, x: -14 }}
                        transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
                        className="bg-[#FAFAFA] border border-[#E5E5E5] rounded-2xl p-3.5 sm:p-4 flex items-center justify-between gap-4"
                      >
                        <div className="flex items-center gap-3.5 min-w-0">
                          {activeFeatured.image ? (
                            <img
                              src={activeFeatured.image}
                              alt={activeFeatured.name}
                              className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl object-cover border border-[#E5E5E5] shrink-0 bg-white"
                            />
                          ) : (
                            <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-white border border-[#E5E5E5] text-[#D97706] flex items-center justify-center shrink-0">
                              {isRetail ? <ShoppingBag size={26} /> : <UtensilsCrossed size={26} />}
                            </div>
                          )}
                          <div className="min-w-0">
                            {activeFeatured.category && (
                              <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#B45309] bg-[#FEF3C7] px-2 py-0.5 rounded-md inline-block mb-1">
                                {activeFeatured.category}
                              </span>
                            )}
                            <h3 className="text-base sm:text-lg font-extrabold text-[#141414] truncate">
                              {activeFeatured.name}
                            </h3>
                            <p className="text-xs text-[#52525B] truncate">
                              Tersedia sekarang • Pesan langsung di kasir
                            </p>
                          </div>
                        </div>

                        <div className="text-right shrink-0">
                          <span className="font-mono text-lg sm:text-xl font-extrabold text-[#141414] tabular-nums">
                            {formatRupiah(activeFeatured.price)}
                          </span>
                        </div>
                      </motion.div>
                    </AnimatePresence>
                  </div>
                ) : (
                  <div className="relative z-10 mt-6 pt-5 border-t border-[#E5E5E5] flex items-center justify-between text-xs text-[#52525B]">
                    <span className="font-medium">Stok bahan &amp; menu terpantau real-time</span>
                    <span className="font-mono font-bold text-[#141414]">Stocko. POS</span>
                  </div>
                )}
              </div>

              {/* KANAN (5 KOLOM): STATUS KONTER & METODE PEMBAYARAN */}
              <div className="md:col-span-5 bg-[#141414] text-white rounded-3xl p-5 sm:p-6 lg:p-8 flex flex-col justify-between gap-5 lg:gap-6 shadow-xl relative min-h-0 overflow-y-auto overscroll-y-contain">
                <div className="space-y-4 relative z-10">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-zinc-400">
                      Status Konter Kasir
                    </span>
                    <div className="flex items-end gap-1 h-4" aria-hidden="true">
                      <span className="w-1 h-full rounded-full bg-[#F59E0B] origin-bottom cfd-bar-1" />
                      <span className="w-1 h-full rounded-full bg-[#F59E0B] origin-bottom cfd-bar-2" />
                      <span className="w-1 h-full rounded-full bg-[#F59E0B] origin-bottom cfd-bar-3" />
                    </div>
                  </div>

                  <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-3 cfd-float-gentle">
                    <div className="w-11 h-11 rounded-2xl bg-[#F59E0B] text-[#141414] flex items-center justify-center">
                      <Monitor size={22} />
                    </div>
                    <h3 className="text-lg font-extrabold text-white leading-snug">
                      Menunggu Pesanan Berikutnya
                    </h3>
                    <p className="text-xs text-zinc-400 leading-relaxed">
                      Begitu kasir memilih menu, daftar pesanan dan nominal tagihan akan langsung muncul otomatis di layar ini.
                    </p>
                  </div>
                </div>

                <div className="space-y-3 relative z-10">
                  <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-zinc-400 block">
                    Metode Pembayaran Tersedia
                  </span>
                  <div className="grid grid-cols-3 gap-2.5">
                    {[
                      { icon: QrCode, label: 'QRIS' },
                      { icon: Wallet, label: 'Tunai' },
                      { icon: CreditCard, label: 'Kartu' }
                    ].map(({ icon: Icon, label }) => (
                      <div
                        key={label}
                        className="bg-zinc-900 border border-zinc-800 rounded-2xl p-3 flex flex-col items-center justify-center gap-1.5 text-center"
                      >
                        <Icon size={18} className="text-[#F59E0B]" />
                        <span className="text-xs font-bold text-zinc-200">{label}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="pt-3 border-t border-zinc-800 flex items-center justify-between text-[11px] text-zinc-500 relative z-10">
                  <span className="font-bold text-zinc-300">{outletName || storeName}</span>
                  <span className="font-mono">Stocko Dual-Screen</span>
                </div>
              </div>
            </motion.section>
          )}
        </AnimatePresence>
      </main>
    </div>
  );
}
