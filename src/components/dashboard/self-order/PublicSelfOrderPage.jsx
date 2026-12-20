import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence } from 'framer-motion';
import {
  ShoppingBag,
  ChevronRight,
  Wifi,
  WifiOff,
  RefreshCw,
  MapPin,
  Store,
  Loader2,
  QrCode,
  ArrowRight
} from 'lucide-react';
import NotificationProvider from '../../common/NotificationProvider';
import { useNotify } from '../../common/NotificationContext';
import WelcomeScreen from './WelcomeScreen';
import MenuCatalog from './MenuCatalog';
import CartModal from './CartModal';
import SuccessScreen from './SuccessScreen';
import MenuCustomizationModal from '../pos/MenuCustomizationModal';
import {
  createQrOrderGuest,
  sanitizeQrRoomCode
} from '../../../utils/publicQrSelfOrderSync';
import { createSimulationFnbProducts } from '../../../data/simulationCatalog';
import { createDefaultTables } from '../../../utils/tableQueueEngine';

function formatTableLabel(rawTable = '') {
  const clean = String(rawTable || '').trim();
  if (!clean) return '';
  if (/^\d+$/.test(clean)) return `Meja ${clean.padStart(2, '0')}`;
  return clean;
}

function PublicSelfOrderContent({
  initialCode = '',
  initialTable = '',
  initialStoreName = ''
}) {
  const { showAlert, showToast } = useNotify();
  const [roomCode, setRoomCode] = useState(() => sanitizeQrRoomCode(initialCode));
  const [manualCodeInput, setManualCodeInput] = useState('');
  const [catalog, setCatalog] = useState(null);
  const [connectionStatus, setConnectionStatus] = useState('connecting'); // 'connecting' | 'connected' | 'fallback'
  const [showSlowHint, setShowSlowHint] = useState(false);
  const [isFallbackDemo, setIsFallbackDemo] = useState(false);
  const [isSubmittingOrder, setIsSubmittingOrder] = useState(false);

  const initialCleanTable = String(initialTable || '').trim();
  const [step, setStep] = useState(() => (initialCleanTable ? 2 : 1));
  const [tableNumber, setTableNumber] = useState(initialCleanTable);
  const [customerName, setCustomerName] = useState('');
  const [cart, setCart] = useState([]);
  const [orderNote, setOrderNote] = useState('');
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [customizingProduct, setCustomizingProduct] = useState(null);
  const [editingCartItem, setEditingCartItem] = useState(null);
  const [lastOrderSummary, setLastOrderSummary] = useState(null);

  const guestClientRef = useRef(null);

  useEffect(() => {
    if (!roomCode) return undefined;
    const client = createQrOrderGuest(roomCode, {
      onCatalog: (snapshot) => {
        setCatalog(snapshot);
        setIsFallbackDemo(false);
        setConnectionStatus('connected');
      },
      onConnectionChange: (st) => {
        setConnectionStatus(st);
      }
    });
    guestClientRef.current = client;

    const slowTimer = window.setTimeout(() => {
      setShowSlowHint(true);
    }, 4500);

    return () => {
      window.clearTimeout(slowTimer);
      client.destroy();
      if (guestClientRef.current === client) {
        guestClientRef.current = null;
      }
    };
  }, [roomCode]);

  const products = useMemo(
    () => (Array.isArray(catalog?.products) ? catalog.products : []),
    [catalog]
  );
  const tables = useMemo(
    () => (Array.isArray(catalog?.tables) ? catalog.tables : []),
    [catalog]
  );
  const storeName =
    String(catalog?.storeName || initialStoreName || 'Stocko').trim() || 'Stocko';
  const paymentFlow = catalog?.paymentFlow || 'pay_first';
  const addonConfig = catalog?.addonConfig || null;
  const formattedTable = useMemo(() => formatTableLabel(tableNumber), [tableNumber]);

  const handleActivateFallbackDemo = () => {
    const simProducts = createSimulationFnbProducts();
    const demoProducts = (simProducts || []).map((p) => ({
      id: p.id,
      name: p.name,
      category: p.category || 'Menu',
      price: Number(p.price) || 0,
      desc: p.desc || '',
      image: p.image || '',
      remoteStockStatus: {
        isOutOfStock: false,
        status: 'available',
        maxPortions: 50,
        missingSummary: ''
      }
    }));
    setCatalog({
      storeName: initialStoreName || 'Stocko Booth Demo',
      paymentFlow: 'pay_first',
      businessType: 'fnb',
      products: demoProducts,
      tables: createDefaultTables(),
      addonConfig: null
    });
    setIsFallbackDemo(true);
    setConnectionStatus('fallback');
  };

  const getRemainingStockForProduct = (productId, excludeCartKey = null) => {
    const prod = products.find((p) => String(p.id) === String(productId));
    if (!prod) return 0;
    const status = prod.remoteStockStatus;
    if (status?.isOutOfStock) return 0;
    const maxPortions = Number.isFinite(Number(status?.maxPortions))
      ? Number(status.maxPortions)
      : 99;
    const inCartQty = cart
      .filter(
        (item) =>
          String(item.id) === String(productId) &&
          (!excludeCartKey || item.cartKey !== excludeCartKey)
      )
      .reduce((sum, item) => sum + Number(item.qty || 0), 0);
    return Math.max(0, maxPortions - inCartQty);
  };

  const handleOpenCustomize = (menu, existingItem = null) => {
    setIsCartOpen(false);
    setCustomizingProduct(menu);
    setEditingCartItem(existingItem);
  };

  const handleEditCartItem = (cartItem) => {
    const matchedProd =
      products.find((p) => String(p.id) === String(cartItem.id)) || cartItem;
    handleOpenCustomize(matchedProd, cartItem);
  };

  const handleConfirmCustomization = ({
    product,
    qty,
    basePrice,
    addonTotal,
    finalUnitPrice,
    selectedOptions,
    note,
    cartKey,
    previousCartKey
  }) => {
    setCart((prev) => {
      const next = previousCartKey
        ? prev.filter((item) => item.cartKey !== previousCartKey)
        : [...prev];

      const existingIdx = next.findIndex((item) => item.cartKey === cartKey);
      if (existingIdx >= 0) {
        const current = next[existingIdx];
        next[existingIdx] = {
          ...current,
          qty: current.qty + qty,
          basePrice,
          addonTotal,
          price: finalUnitPrice,
          selectedOptions,
          note
        };
        return next;
      }

      return [
        ...next,
        {
          ...product,
          basePrice,
          addonTotal,
          price: finalUnitPrice,
          selectedOptions,
          note,
          cartKey,
          qty
        }
      ];
    });

    setCustomizingProduct(null);
    setEditingCartItem(null);
  };

  const handleUpdateItemQty = (cartKey, delta) => {
    setCart((prev) =>
      prev
        .map((item) => {
          if (item.cartKey !== cartKey) return item;
          return { ...item, qty: Number(item.qty || 0) + delta };
        })
        .filter((item) => item.qty > 0)
    );
  };

  const totalItems = cart.reduce((sum, item) => sum + item.qty, 0);
  const totalAmount = cart.reduce((sum, item) => sum + item.price * item.qty, 0);
  const customizedCount = cart.filter((item) => Boolean(item.note)).length;

  const handleCheckoutProcess = async () => {
    if (cart.length === 0 || isSubmittingOrder) return;
    setIsSubmittingOrder(true);

    try {
      const cleanOrderNote = String(orderNote || '').trim();
      const payloadItems = cart.map((item, idx) => {
        const base = {
          id: item.id,
          name: item.name,
          category: item.category || 'Menu',
          price: Number(item.price) || 0,
          basePrice: Number(item.basePrice ?? item.price) || 0,
          addonTotal: Number(item.addonTotal) || 0,
          qty: Number(item.qty) || 1,
          note: item.note || '',
          cartKey: item.cartKey,
          selectedOptions: item.selectedOptions || null
        };
        if (idx === 0 && cleanOrderNote) {
          base.note = base.note
            ? `${base.note} • Catatan Meja: ${cleanOrderNote}`
            : `Catatan Meja: ${cleanOrderNote}`;
        }
        return base;
      });

      const resolvedTable = formattedTable || 'Meja Booth';
      const cleanCustomer = String(customerName || '').trim();

      if (isFallbackDemo) {
        setIsCartOpen(false);
        setLastOrderSummary({
          orderNumber: `DEMO-${new Date().getTime().toString().slice(-5)}`,
          tableLabel: resolvedTable,
          customerName: cleanCustomer,
          totalItems,
          totalAmount,
          customizedCount
        });
        setCart([]);
        setOrderNote('');
        setStep(3);
        return;
      }

      const ack = await guestClientRef.current?.submitOrder({
        items: payloadItems,
        tableLabel: resolvedTable,
        customerName: cleanCustomer,
        orderNote: cleanOrderNote,
        totalAmount
      });

      if (!ack?.ok) {
        showAlert({
          title: 'Pesanan Belum Terkirim',
          message:
            ack?.error ||
            'Pastikan layar Kasir Stocko di booth sedang terbuka dan terhubung internet, lalu ketuk kirim lagi.',
          variant: 'warning'
        });
        return;
      }

      setIsCartOpen(false);
      setLastOrderSummary({
        orderNumber: ack.orderNumber || '',
        tableLabel: ack.tableLabel || resolvedTable,
        customerName: cleanCustomer,
        totalItems,
        totalAmount: Number(ack.totalAmount || totalAmount),
        customizedCount
      });
      setCart([]);
      setOrderNote('');
      setStep(3);
      showToast({
        title: 'Pesanan masuk ke Kasir',
        message: `${resolvedTable} berhasil dikirim ke POS Kasir.`,
        variant: 'success'
      });
    } finally {
      setIsSubmittingOrder(false);
    }
  };

  const handleManualCodeSubmit = (e) => {
    e.preventDefault();
    const clean = sanitizeQrRoomCode(manualCodeInput);
    if (clean.length < 4) return;
    setRoomCode(clean);
    setShowSlowHint(false);
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('selforder', '1');
      url.searchParams.set('code', clean);
      window.history.replaceState({}, '', url.toString());
    } catch {
      // Abaikan
    }
  };

  // Jika dibuka tanpa ?code=
  if (!roomCode) {
    return (
      <div className="min-h-[100dvh] bg-[#FAFAFA] text-[#141414] flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-white border border-[#E5E5E5] rounded-3xl p-6 sm:p-7 shadow-sm space-y-5">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-[#141414] text-[#F59E0B] flex items-center justify-center shrink-0">
              <QrCode size={22} />
            </div>
            <div>
              <span className="font-mono text-[10px] font-extrabold uppercase tracking-wider bg-[#FEF3C7] text-[#92400E] border border-[#FDE68A] px-2 py-0.5 rounded-md">
                Pesan dari Meja
              </span>
              <h1 className="text-lg font-extrabold text-[#141414] mt-1">
                Masukkan Kode QR Outlet
              </h1>
            </div>
          </div>

          <p className="text-xs text-[#52525B] leading-relaxed">
            Scan QR yang tersedia di meja/booth, atau masukkan 6 karakter kode QR dari layar Kasir Stocko.
          </p>

          <form onSubmit={handleManualCodeSubmit} className="space-y-3.5">
            <input
              type="text"
              value={manualCodeInput}
              onChange={(e) => setManualCodeInput(sanitizeQrRoomCode(e.target.value))}
              placeholder="Contoh: K7P4M9"
              maxLength={8}
              autoFocus
              className="w-full h-12 bg-[#FAFAFA] border-2 border-[#E5E5E5] focus:border-[#F59E0B] focus:bg-white rounded-xl px-4 text-center font-mono text-xl font-extrabold tracking-[0.24em] text-[#141414] uppercase focus:outline-none"
            />
            <button
              type="submit"
              disabled={manualCodeInput.length < 4}
              className="w-full min-h-[46px] bg-[#F59E0B] hover:bg-[#D97706] disabled:opacity-40 text-[#141414] font-extrabold text-xs rounded-xl inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
            >
              <span>Buka Daftar Menu</span>
              <ArrowRight size={15} />
            </button>
          </form>
        </div>
      </div>
    );
  }

  const customizingMaxQty = customizingProduct
    ? Math.max(
        1,
        getRemainingStockForProduct(
          customizingProduct.id,
          editingCartItem?.cartKey || null
        )
      )
    : 99;

  return (
    <div className="min-h-[100dvh] bg-[#FAFAFA] text-[#141414] flex flex-col">
      {/* Top Bar Brand Publik (fixed h-16 agar klop dengan sticky header MenuCatalog top-16) */}
      <header className="sticky top-0 z-30 h-16 bg-white border-b border-[#E5E5E5] shrink-0">
        <div className="max-w-5xl w-full h-full mx-auto px-3.5 sm:px-5 flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src="/logo-stocko.png"
              alt="Stocko"
              className="w-8 h-8 object-contain shrink-0"
            />
            <div className="min-w-0">
              <h1 className="text-sm sm:text-base font-extrabold text-[#141414] tracking-tight truncate leading-tight">
                {storeName}
              </h1>
              <p className="text-[10px] sm:text-[11px] font-semibold text-[#52525B] truncate">
                Pesan Mandiri dari Meja • Stocko.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {formattedTable && (
              <span className="inline-flex items-center gap-1 bg-[#FEF3C7] border border-[#F59E0B] text-[#141414] text-[11px] font-extrabold px-2.5 py-1 rounded-lg max-w-[116px] sm:max-w-[160px] truncate">
                <MapPin size={11} className="text-[#D97706] shrink-0" />
                <span className="truncate">{formattedTable}</span>
              </span>
            )}
            <span
              className={`inline-flex items-center gap-1 px-2 sm:px-2.5 py-1 rounded-lg border text-[10px] font-bold whitespace-nowrap ${
                connectionStatus === 'connected'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                  : 'bg-[#FFFBEB] border-[#FDE68A] text-[#B45309]'
              }`}
            >
              {connectionStatus === 'connected' ? (
                <>
                  <Wifi size={11} />
                  <span className="hidden sm:inline">Live</span>
                </>
              ) : (
                <>
                  <WifiOff size={11} />
                  <span className="hidden sm:inline">{isFallbackDemo ? 'Demo' : 'Tunggu'}</span>
                </>
              )}
            </span>
          </div>
        </div>
      </header>

      {/* Konten Utama: Loading Katalog vs Self-Order Steps */}
      {!catalog ? (
        <div className="flex-1 flex items-center justify-center p-5">
          <div className="w-full max-w-sm bg-white border border-[#E5E5E5] rounded-3xl p-6 text-center space-y-4 shadow-sm">
            <div className="w-12 h-12 rounded-2xl bg-[#FFFBEB] border border-[#FDE68A] text-[#D97706] flex items-center justify-center mx-auto">
              <Loader2 size={22} className="animate-spin" />
            </div>
            <div className="space-y-1">
              <h2 className="text-base font-extrabold text-[#141414]">
                Memuat Menu {storeName}
              </h2>
              <p className="text-xs text-[#52525B] leading-relaxed">
                Menghubungkan ke kasir untuk mengambil menu dan ketersediaan stok terbaru...
              </p>
            </div>

            {showSlowHint && (
              <div className="pt-2 border-t border-[#E5E5E5] space-y-2.5">
                <p className="text-[11px] text-[#52525B]">
                  Belum terhubung? Pastikan layar Kasir Stocko di meja/booth sedang aktif, atau coba mode demo.
                </p>
                <div className="flex flex-col gap-2">
                  <button
                    type="button"
                    onClick={() => guestClientRef.current?.requestCatalog()}
                    className="w-full h-10 bg-[#141414] hover:bg-zinc-800 text-[#F59E0B] font-bold text-xs rounded-xl inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <RefreshCw size={13} />
                    <span>Muat Ulang Koneksi</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleActivateFallbackDemo}
                    className="w-full h-10 bg-[#FAFAFA] hover:bg-zinc-100 border border-[#E5E5E5] text-[#141414] font-bold text-xs rounded-xl inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Store size={13} className="text-[#D97706]" />
                    <span>Lihat Menu Simulasi</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="w-full flex-1 flex flex-col">
          {isFallbackDemo && (
            <div className="bg-[#FFFBEB] border-b border-[#FDE68A] px-4 py-2 text-center text-[11px] font-semibold text-[#92400E]">
              Mode Pratinjau Simulasi • Buka layar Kasir Stocko untuk sinkronisasi pesanan live.
            </div>
          )}

          <AnimatePresence mode="wait">
            {step === 1 && (
              <WelcomeScreen
                key="public-welcome"
                tableNumber={tableNumber}
                setTableNumber={setTableNumber}
                customerName={customerName}
                setCustomerName={setCustomerName}
                tables={tables}
                onNext={() => setStep(2)}
              />
            )}

            {step === 2 && (
              <MenuCatalog
                key="public-catalog"
                products={products}
                ingredients={[]}
                cart={cart}
                tableLabel={formattedTable}
                onChangeTable={() => setStep(1)}
                onOpenCustomize={handleOpenCustomize}
                onUpdateItemQty={handleUpdateItemQty}
              />
            )}

            {step === 3 && (
              <SuccessScreen
                key="public-success"
                tableLabel={formattedTable}
                orderSummary={lastOrderSummary}
                paymentFlow={paymentFlow}
                onOrderMore={() => setStep(2)}
                onReset={() => {
                  setStep(initialCleanTable ? 2 : 1);
                  if (!initialCleanTable) {
                    setTableNumber('');
                  }
                  setCustomerName('');
                  setOrderNote('');
                  setCart([]);
                  setLastOrderSummary(null);
                }}
              />
            )}
          </AnimatePresence>

          {/* Bar Keranjang Mengambang (Sticky Bottom + Safe Area HP) */}
          {step === 2 && totalItems > 0 && !isCartOpen && !customizingProduct && (
            <div className="fixed bottom-[max(0.875rem,env(safe-area-inset-bottom))] inset-x-3.5 sm:inset-x-5 z-30 max-w-lg mx-auto">
              <button
                type="button"
                onClick={() => setIsCartOpen(true)}
                className="w-full min-h-[54px] bg-[#141414] hover:bg-zinc-900 text-white px-4 py-3 rounded-2xl shadow-xl flex items-center justify-between gap-3 cursor-pointer active:scale-[0.98] transition-all"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-9 h-9 bg-[#F59E0B] text-[#141414] rounded-xl flex items-center justify-center shrink-0">
                    <ShoppingBag size={17} />
                  </span>
                  <div className="text-left min-w-0">
                    <p className="text-xs font-bold text-white leading-tight truncate tabular-nums">
                      {totalItems} item di keranjang
                    </p>
                    <p className="text-[11px] text-zinc-400 truncate mt-0.5">
                      {formattedTable || 'Pilih Meja'}
                      {customizedCount > 0 ? ` • ${customizedCount} catatan` : ' • Ketuk untuk kirim'}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <span className="font-mono text-sm font-extrabold text-[#F59E0B] tabular-nums">
                    Rp {totalAmount.toLocaleString('id-ID')}
                  </span>
                  <ChevronRight size={16} className="text-zinc-400" />
                </div>
              </button>
            </div>
          )}

          {/* Dialog Kustomisasi Add-On & Catatan */}
          <MenuCustomizationModal
            isOpen={Boolean(customizingProduct)}
            product={customizingProduct}
            editingCartItem={editingCartItem}
            maxAddableQty={customizingMaxQty}
            mode="customer"
            unitSuffix="porsi"
            addonConfig={addonConfig}
            onClose={() => {
              setCustomizingProduct(null);
              setEditingCartItem(null);
            }}
            onConfirm={handleConfirmCustomization}
          />

          {/* Bottom Sheet Keranjang & Konfirmasi Kirim Pesanan (hanya tampil saat dibuka) */}
          <AnimatePresence>
            {isCartOpen && (
              <CartModal
                cart={cart}
                tableLabel={formattedTable}
                customerName={customerName}
                paymentFlow={paymentFlow}
                orderNote={orderNote}
                setOrderNote={setOrderNote}
                getRemainingStockForProduct={getRemainingStockForProduct}
                onUpdateItemQty={handleUpdateItemQty}
                onEditItem={handleEditCartItem}
                onClose={() => setIsCartOpen(false)}
                onCheckout={handleCheckoutProcess}
              />
            )}
          </AnimatePresence>
        </div>
      )}
    </div>
  );
}

export default function PublicSelfOrderPage(props) {
  return (
    <NotificationProvider>
      <PublicSelfOrderContent {...props} />
    </NotificationProvider>
  );
}
