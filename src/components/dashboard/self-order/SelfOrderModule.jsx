import { useMemo, useState } from 'react';
import { AnimatePresence } from 'framer-motion';
import { ShoppingBag, ChevronRight } from 'lucide-react';

import MobileOnlyGuard from './MobileOnlyGuard';
import WelcomeScreen from './WelcomeScreen';
import MenuCatalog from './MenuCatalog';
import CartModal from './CartModal';
import SuccessScreen from './SuccessScreen';
import MenuCustomizationModal from '../pos/MenuCustomizationModal';
import { evaluateMenuStockStatus } from '../../../utils/cogsCalculator';

function formatTableLabel(rawTable = '') {
  const clean = String(rawTable || '').trim();
  if (!clean) return '';
  if (/^\d+$/.test(clean)) return `Meja ${clean.padStart(2, '0')}`;
  return clean;
}

export default function SelfOrderModule({
  products = [],
  ingredients = [],
  tables = [],
  paymentFlow = 'pay_first',
  addonConfig = null,
  onCheckout,
  onOpenTableQrPrint,
  setActiveTab
}) {
  const [step, setStep] = useState(1);
  const [tableNumber, setTableNumber] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [cart, setCart] = useState([]);
  const [orderNote, setOrderNote] = useState('');
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [customizingProduct, setCustomizingProduct] = useState(null);
  const [editingCartItem, setEditingCartItem] = useState(null);
  const [lastOrderSummary, setLastOrderSummary] = useState(null);

  const formattedTable = useMemo(() => formatTableLabel(tableNumber), [tableNumber]);

  const getRemainingStockForProduct = (productId, excludeCartKey = null) => {
    const prod = products.find((p) => String(p.id) === String(productId));
    if (!prod) return 0;
    const status = evaluateMenuStockStatus(prod, ingredients);
    if (status.isOutOfStock) return 0;
    const inCartQty = cart
      .filter(
        (item) =>
          String(item.id) === String(productId) &&
          (!excludeCartKey || item.cartKey !== excludeCartKey)
      )
      .reduce((sum, item) => sum + Number(item.qty || 0), 0);
    return Math.max(0, status.maxPortions - inCartQty);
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
        const mergedQty = previousCartKey ? current.qty + qty : current.qty + qty;
        next[existingIdx] = {
          ...current,
          qty: mergedQty,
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
          const nextQty = Number(item.qty || 0) + delta;
          return { ...item, qty: nextQty };
        })
        .filter((item) => item.qty > 0)
    );
  };

  const totalItems = cart.reduce((sum, item) => sum + item.qty, 0);
  const totalAmount = cart.reduce((sum, item) => sum + item.price * item.qty, 0);
  const customizedCount = cart.filter((item) => Boolean(item.note)).length;

  const handleCheckoutProcess = async () => {
    if (cart.length === 0) return;

    const cleanOrderNote = String(orderNote || '').trim();
    const payloadItems = cart.map((item, idx) => {
      if (idx === 0 && cleanOrderNote) {
        const mergedNote = item.note
          ? `${item.note} • Catatan Meja: ${cleanOrderNote}`
          : `Catatan Meja: ${cleanOrderNote}`;
        return { ...item, note: mergedNote };
      }
      return item;
    });

    const summary = {
      tableLabel: formattedTable || 'Meja',
      customerName: String(customerName || '').trim(),
      totalItems,
      totalAmount,
      customizedCount
    };

    await onCheckout?.(payloadItems, formattedTable, {
      customerName: summary.customerName,
      orderNote: cleanOrderNote
    });

    setIsCartOpen(false);
    setLastOrderSummary(summary);
    setCart([]);
    setOrderNote('');
    setStep(3);
  };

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
    <MobileOnlyGuard
      onBackToDashboard={() => setActiveTab?.('pos')}
      onOpenTableQrPrint={onOpenTableQrPrint}
    >
      {/* TAMPILAN MOBILE ONLY (Layar Penuh HP <= 768px) */}
      <div className="w-full min-h-screen pt-16 bg-[#FAFAFA] relative flex flex-col">
        {step === 1 && (
          <WelcomeScreen
            tableNumber={tableNumber}
            setTableNumber={setTableNumber}
            customerName={customerName}
            setCustomerName={setCustomerName}
            tables={tables}
            onNext={() => setStep(2)}
          />
        )}

        {step === 2 && (
          <>
            <MenuCatalog
              products={products}
              ingredients={ingredients}
              cart={cart}
              tableLabel={formattedTable}
              onChangeTable={() => setStep(1)}
              onOpenCustomize={handleOpenCustomize}
              onUpdateItemQty={handleUpdateItemQty}
            />

            {cart.length > 0 && (
              <div className="fixed bottom-[max(0.875rem,env(safe-area-inset-bottom))] inset-x-3.5 sm:inset-x-5 z-20 max-w-lg mx-auto">
                <button
                  type="button"
                  onClick={() => setIsCartOpen(true)}
                  className="w-full min-h-[54px] bg-[#141414] hover:bg-zinc-900 text-white rounded-2xl px-4 py-3 shadow-xl border border-zinc-800 flex items-center justify-between gap-3 active:scale-[0.98] transition-transform cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 bg-zinc-800 rounded-xl flex items-center justify-center relative shrink-0">
                      <ShoppingBag size={16} className="text-[#F59E0B]" />
                      <span className="absolute -top-1.5 -right-1.5 bg-[#F59E0B] text-[#141414] font-mono text-[10px] font-extrabold min-w-[18px] h-[18px] px-1 rounded-full flex items-center justify-center tabular-nums">
                        {totalItems}
                      </span>
                    </div>
                    <div className="text-left min-w-0">
                      <span className="text-xs font-bold text-white block leading-tight">
                        Lihat Pesanan
                      </span>
                      <span className="text-[11px] text-zinc-400 block truncate mt-0.5 tabular-nums">
                        {totalItems} item
                        {customizedCount > 0 ? ` • ${customizedCount} dengan catatan` : ''}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="font-mono font-extrabold text-sm text-[#F59E0B] tabular-nums">
                      Rp {totalAmount.toLocaleString('id-ID')}
                    </span>
                    <ChevronRight size={15} className="text-zinc-400" />
                  </div>
                </button>
              </div>
            )}
          </>
        )}

        {step === 3 && (
          <SuccessScreen
            tableLabel={lastOrderSummary?.tableLabel || formattedTable}
            orderSummary={lastOrderSummary}
            paymentFlow={paymentFlow}
            onOrderMore={() => setStep(2)}
            onReset={() => {
              setStep(1);
              setTableNumber('');
              setCustomerName('');
              setCart([]);
              setOrderNote('');
              setLastOrderSummary(null);
            }}
          />
        )}

        {/* Bottom Sheet Keranjang & Catatan Pesanan */}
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

        {/* Bottom Sheet Kustomisasi Add-on & Catatan per Menu */}
        <MenuCustomizationModal
          isOpen={Boolean(customizingProduct)}
          product={customizingProduct}
          editingCartItem={editingCartItem}
          maxAddableQty={customizingMaxQty}
          mode="customer"
          addonConfig={addonConfig}
          onClose={() => {
            setCustomizingProduct(null);
            setEditingCartItem(null);
          }}
          onConfirm={handleConfirmCustomization}
        />
      </div>
    </MobileOnlyGuard>
  );
}
