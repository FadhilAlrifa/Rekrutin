import { useState, useRef, useEffect, useMemo } from 'react';
import { evaluateMenuStockStatus, getSmartUpsellRecommendations } from '../../utils/cogsCalculator';
import { sortMenuCategories, groupProductsByCategory } from '../../utils/menuCategoryOrder';
import { ORDER_CHANNEL_LABELS } from '../../utils/orderStateMachine';
import { TABLE_STATUS_META } from '../../utils/tableQueueEngine';
import { getProductFallbackImage } from '../../data/simulationCatalog';
import {
  createCustomerDisplayPublisher,
  getCustomerDisplayUrl,
  getOrCreateCfdPairCode,
  rotateCfdPairCode,
  sanitizeCfdImageUrl
} from '../../utils/customerDisplaySync';
import MerchantWorkflowModal from './pos/MerchantWorkflowModal';
import KitchenOrdersDrawer from './pos/KitchenOrdersDrawer';
import { OrderModificationModal, OrderCancelModal, CashierShiftModal } from './pos/OrderActionModals';
import SettleBillModal from './pos/SettleBillModal';
import MenuCustomizationModal from './pos/MenuCustomizationModal';
import CustomerDisplayConnectModal from './pos/CustomerDisplayConnectModal';
import ChangePaymentMethodModal from './reporting/ChangePaymentMethodModal';
import {
  printThermalReceipt58mm,
  printEscPosViaSerial,
  isDirectSerialSupported,
  getConnectedDirectPrinterLabel,
  resetCachedSerialPort,
  normalizePaymentMethodLabel
} from '../../utils/thermalReceiptPrinter';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  ShoppingCart, CheckCircle2, MessageSquare, 
  Search, Trash2, Plus, Minus, CreditCard, Wallet, QrCode, AlertTriangle, ShieldAlert, TrendingUp, Receipt, SlidersHorizontal, UserCheck, X, LayoutGrid, Rows3, BellRing, ArrowRight, Monitor, Maximize2, Minimize2, Printer, HelpCircle
} from 'lucide-react';

export default function PosModule({
  products,
  ingredients = [],
  onCheckout,
  subscriptionPlan = 'pro',
  activeOutlet = 'Cabang Utama - Makassar',
  orders = [],
  merchantSettings = { defaultOrderChannel: 'dine_in', paymentFlow: 'pay_first', closedKitchenEnabled: true, requireCashierShift: true },
  onSaveMerchantSettings,
  currentOperator,
  onUpdateOperatorShift,
  onPlaceWorkflowOrder,
  onModifyOrder,
  onCancelOrder,
  onSettleOpenBill,
  onChangePaymentMethod,
  onReceiveClosedKitchenDemo,
  tables = [],
  externalTableLabel = '',
  onExternalTableLabelChange,
  onOpenTableMap,
  isSimulationMode = false,
  addonConfig = null,
  unreadSelfOrders = [],
  onDismissSelfOrderAlert,
  onClearUnreadSelfOrders,
  onOpenTableQrPrint,
  storeName = ''
}) {
  const [cart, setCart] = useState([]);
  const [selectedCategory, setSelectedCategory] = useState('Semua');
  const [searchQuery, setSearchQuery] = useState('');
  const [noteModalItem, setNoteModalItem] = useState(null);
  const [customNote, setCustomNote] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('qris');
  const [successMsg, setSuccessMsg] = useState(false);
  const [cashModalOpen, setCashModalOpen] = useState(false);
  const [cashReceived, setCashReceived] = useState('');
  const [receiptData, setReceiptData] = useState(null);
  const [isDirectPrinting, setIsDirectPrinting] = useState(false);
  const [printStatusMsg, setPrintStatusMsg] = useState(null); // { type: 'success' | 'error', text: string }
  const [showPos58Guide, setShowPos58Guide] = useState(false);
  const [isSubmittingCheckout, setIsSubmittingCheckout] = useState(false);
  const isSubmittingCheckoutRef = useRef(false);
  const prevOutletRef = useRef(activeOutlet);

  useEffect(() => {
    if (
      subscriptionPlan === 'enterprise' &&
      prevOutletRef.current &&
      prevOutletRef.current !== activeOutlet
    ) {
      setCart([]);
    }
    prevOutletRef.current = activeOutlet;
  }, [activeOutlet, subscriptionPlan]);
  const [posView, setPosView] = useState('catalog');
  const [isMobileCartOpen, setIsMobileCartOpen] = useState(false);
  const [catalogViewMode, setCatalogViewMode] = useState('compact'); // 'compact' (foto ringkas) | 'tiles' (super padat tanpa foto)
  const [orderChannel, setOrderChannel] = useState(
    externalTableLabel ? 'dine_in' : merchantSettings?.defaultOrderChannel || 'dine_in'
  );
  const [internalTableLabel, setInternalTableLabel] = useState('');
  const tableLabel =
    typeof onExternalTableLabelChange === 'function' ? externalTableLabel : internalTableLabel;
  const setTableLabel =
    typeof onExternalTableLabelChange === 'function'
      ? onExternalTableLabelChange
      : setInternalTableLabel;

  useEffect(() => {
    if (!isMobileCartOpen) return;
    const isMobileScreen = typeof window !== 'undefined' && window.innerWidth < 768;
    const prevOverflow = document.body.style.overflow;
    if (isMobileScreen) {
      document.body.style.overflow = 'hidden';
    }
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setIsMobileCartOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      if (isMobileScreen) {
        document.body.style.overflow = prevOverflow;
      }
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isMobileCartOpen]);
  const [workflowModalOpen, setWorkflowModalOpen] = useState(false);
  const [shiftModalOpen, setShiftModalOpen] = useState(false);
  const [modifyingOrder, setModifyingOrder] = useState(null);
  const [cancellingOrder, setCancellingOrder] = useState(null);
  const [settlingBillOrder, setSettlingBillOrder] = useState(null);
  const [changingPaymentOrder, setChangingPaymentOrder] = useState(null);
  const [customizingTarget, setCustomizingTarget] = useState(null);
  const cfdScopeKey = `${activeOutlet || 'default'}::${isSimulationMode ? 'sim' : 'live'}`;
  const [cfdPairCode, setCfdPairCode] = useState(() => getOrCreateCfdPairCode(cfdScopeKey));
  const [isCfdConnected, setIsCfdConnected] = useState(false);
  const [cfdModalOpen, setCfdModalOpen] = useState(false);
  const [isPosFullscreen, setIsPosFullscreen] = useState(false);
  const cfdPublisherRef = useRef(null);

  // Kunci overscroll browser saat mode Maximize aktif agar scroll ke atas di tablet/iPad tidak keluar dari mode maximize
  useEffect(() => {
    if (!isPosFullscreen) return undefined;
    const htmlEl = document.documentElement;
    const bodyEl = document.body;
    const prevHtmlOverscroll = htmlEl.style.overscrollBehavior;
    const prevBodyOverscroll = bodyEl.style.overscrollBehavior;
    const prevBodyOverflow = bodyEl.style.overflow;
    htmlEl.style.overscrollBehavior = 'none';
    bodyEl.style.overscrollBehavior = 'none';
    bodyEl.style.overflow = 'hidden';

    return () => {
      htmlEl.style.overscrollBehavior = prevHtmlOverscroll;
      bodyEl.style.overscrollBehavior = prevBodyOverscroll;
      bodyEl.style.overflow = prevBodyOverflow;
    };
  }, [isPosFullscreen]);

  const handleTogglePosFullscreen = async () => {
    const nextMaximized = !isPosFullscreen;
    setIsPosFullscreen(nextMaximized);
    try {
      const fsEl = document.fullscreenElement || document.webkitFullscreenElement;
      if (nextMaximized) {
        if (!fsEl) {
          const rootEl = document.documentElement;
          if (rootEl.requestFullscreen) {
            await rootEl.requestFullscreen({ navigationUI: 'hide' }).catch(() => {});
          } else if (rootEl.webkitRequestFullscreen) {
            rootEl.webkitRequestFullscreen();
          }
        }
      } else if (fsEl) {
        if (document.exitFullscreen) {
          await document.exitFullscreen().catch(() => {});
        } else if (document.webkitExitFullscreen) {
          document.webkitExitFullscreen();
        }
      }
    } catch {
      // Tetap gunakan mode Fokus Layar Penuh (fixed inset-0) meskipun browser tablet membatasi Fullscreen API
    }
  };

  const isStarter = subscriptionPlan === 'starter';
  const businessType = merchantSettings?.businessType || 'fnb';
  const isRetailBusiness = businessType === 'retail';
  const isTakeAwayOnlyFnb =
    !isRetailBusiness && merchantSettings?.fnbServiceMode === 'take_away_only';
  const availableChannels = isRetailBusiness
    ? [
        { id: 'take_away', label: 'Belanja di Toko' },
        ...(merchantSettings?.closedKitchenEnabled
          ? [{ id: 'online_closed_kitchen', label: 'Online Order' }]
          : [])
      ]
    : [
        ...(isTakeAwayOnlyFnb ? [] : [{ id: 'dine_in', label: 'Dine-In' }]),
        { id: 'take_away', label: 'Take-Away' },
        ...(merchantSettings?.closedKitchenEnabled
          ? [{ id: 'online_closed_kitchen', label: 'Online Order' }]
          : [])
      ];
  const effectiveOrderChannel = availableChannels.some((ch) => ch.id === orderChannel)
    ? orderChannel
    : availableChannels[0]?.id || 'take_away';
  const modeLabel = isRetailBusiness
    ? 'Toko Ritel'
    : isTakeAwayOnlyFnb
    ? 'F&B Take-Away'
    : 'F&B / Resto';
  const activeKitchenCount = orders.filter(
    (o) => o.kitchenStatus !== 'cancelled' && o.kitchenStatus !== 'cancelled_waste'
  ).length;
  const isPayLaterMode = !isStarter && !isRetailBusiness && merchantSettings?.paymentFlow === 'pay_later';

  const [stockAlertModal, setStockAlertModal] = useState({
    isOpen: false,
    title: '',
    message: '',
    missingIngredients: []
  });

  const normalizePosCategory = (cat) =>
    isStarter && !isRetailBusiness && (cat === 'Bakery' || cat === 'Dessert') ? 'Makanan' : cat;

  const categories =
    isStarter && !isRetailBusiness
      ? ['Semua', 'Makanan', 'Minuman']
      : ['Semua', ...sortMenuCategories(products.map((p) => p.category).filter(Boolean))];

  const getSubDescription = (prod) => {
    if (isRetailBusiness || prod.productMode === 'retail') {
      const parts = [];
      if (prod.sku) parts.push(`SKU: ${prod.sku}`);
      if (prod.variantLabel) parts.push(prod.variantLabel);
      if (parts.length > 0) return parts.join(' • ');
      return `Produk ritel (${prod.unit || 'pcs'})`;
    }
    const name = prod.name.toLowerCase();
    if (name.includes('kopi') || name.includes('americano')) return 'Espresso shot & fresh milk';
    if (name.includes('croissant') || name.includes('pain')) return 'Freshly baked buttery pastry';
    if (name.includes('ricebowl') || name.includes('nasi') || name.includes('spaghetti')) return 'Disajikan hangat dengan saus pilihan';
    if (name.includes('matcha') || name.includes('tea')) return 'Premium Japanese leaf extract';
    if (name.includes('cake')) return 'Rich chocolate & soft sponge';
    return 'Menu pilihan favorit berkualitas';
  };

  const convertToStandardBase = (qty, unit) => {
    const u = (unit || '').toLowerCase().trim();
    const q = Number(qty) || 0;
    if (u === 'kg' || u === 'kilogram') return q * 1000;
    if (u === 'gram' || u === 'g') return q;
    if (u === 'liter' || u === 'l') return q * 1000;
    if (u === 'ml' || u === 'milliliter') return q;
    return q;
  };

  const calculateDeductionInStorageUnit = (neededQty, neededUnit, storageUnit) => {
    const neededBase = convertToStandardBase(neededQty, neededUnit);
    const storageUnitLower = (storageUnit || '').toLowerCase().trim();
    if (storageUnitLower === 'kg' || storageUnitLower === 'kilogram' || storageUnitLower === 'liter' || storageUnitLower === 'l') {
      return neededBase / 1000;
    }
    return neededBase;
  };

  const getItemCartKey = (item) => item?.cartKey || `${String(item?.id)}::standard`;

  // FUNGSI UTAMA: Mensimulasikan penambahan kuantitas item (mendukung varian/add-on berbeda pada menu yang sama)
  const validateCartWithNewItem = (
    currentCart,
    targetProduct,
    deltaQty,
    targetCartKey = null,
    replacePreviousKey = null
  ) => {
    let simulatedCart = currentCart.map((c) => ({ ...c }));
    const resolvedKey = targetCartKey || `${String(targetProduct.id)}::standard`;

    if (replacePreviousKey) {
      simulatedCart = simulatedCart.filter((item) => getItemCartKey(item) !== replacePreviousKey);
    }

    const existingIndex = simulatedCart.findIndex((item) => getItemCartKey(item) === resolvedKey);

    if (existingIndex >= 0) {
      const newQty = simulatedCart[existingIndex].qty + deltaQty;
      if (newQty <= 0) {
        simulatedCart.splice(existingIndex, 1);
      } else {
        simulatedCart[existingIndex] = { ...simulatedCart[existingIndex], qty: newQty };
      }
    } else if (deltaQty > 0) {
      simulatedCart.push({ ...targetProduct, cartKey: resolvedKey, qty: deltaQty });
    }

    if (isStarter) {
      const qtyByProductId = new Map();
      for (const cartItem of simulatedCart) {
        const pid = String(cartItem.id);
        qtyByProductId.set(pid, (qtyByProductId.get(pid) || 0) + (Number(cartItem.qty) || 0));
      }
      for (const cartItem of simulatedCart) {
        const pid = String(cartItem.id);
        const totalRequested = qtyByProductId.get(pid) || 0;
        const availableQuota = Math.max(0, Math.floor(Number(cartItem.stock ?? 0)));
        if (totalRequested > availableQuota) {
          return {
            isValid: false,
            exceededIngredient: cartItem.name,
            required: totalRequested,
            stock: availableQuota,
            unit: isRetailBusiness || cartItem.productMode === 'retail' ? (cartItem.unit || 'pcs') : 'porsi'
          };
        }
      }
      return { isValid: true };
    }

    const accumulatedDemand = {};
    const retailQtyByProductId = new Map();

    for (const cartItem of simulatedCart) {
      const hasBomRecipe = Array.isArray(cartItem.recipe) && cartItem.recipe.length > 0;
      const isRetailItem = cartItem.productMode === 'retail' || (isRetailBusiness && !hasBomRecipe);

      if (isRetailItem) {
        const pid = String(cartItem.id);
        const nextTotal = (retailQtyByProductId.get(pid) || 0) + (Number(cartItem.qty) || 0);
        retailQtyByProductId.set(pid, nextTotal);
        const availableSkuStock = Number(cartItem.stock ?? 0);
        if (nextTotal > availableSkuStock) {
          return {
            isValid: false,
            exceededIngredient: cartItem.name,
            required: nextTotal,
            stock: availableSkuStock,
            unit: cartItem.unit || 'pcs'
          };
        }
        continue;
      }

      if (hasBomRecipe) {
        cartItem.recipe.forEach(req => {
          const reqClean = (req.name || '').split(' | ')[0].toLowerCase().trim();
          const foundIng = ingredients.find(
            ing => (ing.name || '').toLowerCase().includes(reqClean)
          );
          if (foundIng) {
            const ingKey = foundIng.name.toLowerCase().trim();
            const deductionPerPortion = calculateDeductionInStorageUnit(req.qty, req.unit, foundIng.unit);
            
            if (!accumulatedDemand[ingKey]) {
              accumulatedDemand[ingKey] = {
                name: (foundIng.name || '').split(' | ')[0],
                stock: foundIng.stock,
                unit: foundIng.unit,
                required: 0
              };
            }
            accumulatedDemand[ingKey].required += deductionPerPortion * cartItem.qty;
          }
        });
      }
    }

    for (let key in accumulatedDemand) {
      const demand = accumulatedDemand[key];
      if (demand.required > demand.stock) {
        return {
          isValid: false,
          exceededIngredient: demand.name,
          required: demand.required.toFixed(2),
          stock: demand.stock,
          unit: demand.unit
        };
      }
    }

    return { isValid: true };
  };

  // Hitung maksimal porsi / unit tersisa untuk satu produk mandiri
  const getMaxPossiblePortions = (product) => {
    if (isStarter) {
      return Math.max(0, Math.floor(Number(product?.stock ?? 0)));
    }
    const hasBomRecipe = Array.isArray(product?.recipe) && product.recipe.length > 0;
    if (product?.productMode === 'retail' || (isRetailBusiness && !hasBomRecipe)) {
      return Math.max(0, Math.floor(Number(product?.stock ?? 0)));
    }
    if (!hasBomRecipe) return 999;
    const safeIngredients = ingredients || [];
    let limits = [];

    for (let req of product.recipe) {
      const reqClean = (req.name || '').split(' | ')[0].toLowerCase().trim();
      const foundIng = safeIngredients.find(
        ing => (ing.name || '').toLowerCase().includes(reqClean)
      );
      if (!foundIng || foundIng.stock <= 0) return 0;

      const deductionPerPortion = calculateDeductionInStorageUnit(req.qty, req.unit, foundIng.unit);
      if (deductionPerPortion <= 0) continue;

      const possiblePortions = Math.floor(foundIng.stock / deductionPerPortion);
      limits.push(possiblePortions);
    }

    if (limits.length === 0) return 999;
    return Math.min(...limits);
  };

  const checkIsIngredientAvailable = (product) => {
    return getMaxPossiblePortions(product) > 0;
  };

  const showOutOfStockDetail = (product, stockEval) => {
    const missing = Array.isArray(stockEval?.missingIngredients) ? stockEval.missingIngredients : [];
    const isRetailProd = isRetailBusiness || product?.productMode === 'retail';

    if (missing.length > 0) {
      const namesList = missing.map((m) => m.name).join(', ');
      setStockAlertModal({
        isOpen: true,
        title: `Menu "${product.name}" Tidak Tersedia`,
        message: `Bahan baku berikut sedang habis atau tidak mencukupi untuk 1 porsi: ${namesList}. Segera koordinasikan dengan Stocker untuk restock.`,
        missingIngredients: missing
      });
      return;
    }

    setStockAlertModal({
      isOpen: true,
      title: `Menu "${product.name}" Habis`,
      message: isRetailProd
        ? `Stok unit produk "${product.name}" di toko sudah habis (0 ${product?.unit || 'pcs'}).`
        : isStarter
        ? `Kuota porsi "${product.name}" sudah habis (0 porsi). Tambah kuota porsi di Daftar Menu jika sudah restock.`
        : `Bahan baku untuk menu "${product.name}" sedang habis di gudang.`,
      missingIngredients: []
    });
  };

  const addToCart = (product, customPayload = null) => {
    const qtyToAdd = customPayload ? Math.max(1, Number(customPayload.qty) || 1) : 1;
    const targetKey = customPayload?.cartKey || `${String(product.id)}::standard`;
    const previousKey = customPayload?.previousCartKey || null;

    const validation = validateCartWithNewItem(
      cart,
      product,
      qtyToAdd,
      targetKey,
      previousKey
    );

    if (!validation.isValid) {
      setStockAlertModal({
        isOpen: true,
        title: isStarter ? 'Kuota Porsi Tidak Cukup' : 'Stok Bahan Gudang Tidak Cukup',
        message: isStarter
          ? `Sisa "${validation.exceededIngredient}" hanya ${validation.stock} ${validation.unit}. Tambah kuota porsi di Daftar Menu jika sudah belanja bahan.`
          : `Penghitungan kolektif gagal: Bahan "${validation.exceededIngredient}" di gudang tidak mencukupi untuk kombinasi pesanan ini. Stok tersedia: ${validation.stock} ${validation.unit}.`,
        missingIngredients: !isStarter
          ? [
              {
                name: validation.exceededIngredient,
                stock: validation.stock,
                unit: validation.unit,
                neededQty: validation.required,
                neededUnit: validation.unit,
                reason: Number(validation.stock) <= 0 ? 'habis' : 'kurang'
              }
            ]
          : []
      });
      return false;
    }

    const basePrice = Number(customPayload?.basePrice ?? product.basePrice ?? product.price ?? 0);
    const addonTotal = Number(customPayload?.addonTotal ?? 0);
    const finalPrice = Number(customPayload?.finalUnitPrice ?? basePrice + addonTotal);
    const finalNote = customPayload ? customPayload.note || '' : '';
    const selectedOptions = customPayload?.selectedOptions || null;

    if (receiptData) {
      setReceiptData(null);
    }

    setCart((prevCart) => {
      let working = prevCart;
      if (previousKey) {
        working = prevCart.filter((item) => getItemCartKey(item) !== previousKey);
      }
      const existingIdx = working.findIndex((item) => getItemCartKey(item) === targetKey);
      if (existingIdx >= 0) {
        return working.map((item, idx) =>
          idx === existingIdx
            ? {
                ...item,
                qty: previousKey && previousKey === targetKey ? qtyToAdd : item.qty + qtyToAdd,
                basePrice,
                addonTotal,
                price: finalPrice,
                note: finalNote,
                selectedOptions
              }
            : item
        );
      }
      return [
        ...working,
        {
          ...product,
          cartKey: targetKey,
          basePrice,
          addonTotal,
          price: finalPrice,
          qty: qtyToAdd,
          note: finalNote,
          selectedOptions
        }
      ];
    });
    return true;
  };

  const handleOpenCustomization = (prod, stockEval, unitSuffix, editingCartItem = null) => {
    const isRetailProd = isRetailBusiness || prod?.productMode === 'retail';
    if (isRetailProd && !editingCartItem) {
      addToCart(prod);
      return;
    }

    const existingSameProdQty = cart
      .filter(
        (item) =>
          item.id === prod.id &&
          (!editingCartItem || getItemCartKey(item) !== getItemCartKey(editingCartItem))
      )
      .reduce((sum, item) => sum + (Number(item.qty) || 0), 0);

    const maxBase = stockEval?.maxPortions ?? getMaxPossiblePortions(prod);
    const remainingForModal =
      maxBase >= 999 ? 99 : Math.max(0, maxBase - existingSameProdQty);

    if (!editingCartItem && remainingForModal <= 0) {
      addToCart(prod);
      return;
    }

    setCustomizingTarget({
      product: prod,
      editingCartItem,
      maxAddableQty: Math.max(1, remainingForModal),
      unitSuffix
    });
  };

  const updateQty = (cartKeyOrId, delta) => {
    const targetItem = cart.find(
      (item) => getItemCartKey(item) === cartKeyOrId || item.id === cartKeyOrId
    );
    if (!targetItem) return;
    const targetKey = getItemCartKey(targetItem);

    const validation = validateCartWithNewItem(cart, targetItem, delta, targetKey);

    if (!validation.isValid && delta > 0) {
      setStockAlertModal({
        isOpen: true,
        title: isStarter ? 'Batas Kuota Porsi Tercapai' : 'Batas Akumulasi Bahan Tercapai',
        message: isStarter
          ? `Jumlah "${validation.exceededIngredient}" sudah mencapai batas sisa (${validation.stock} ${validation.unit}).`
          : `Tidak dapat menambah jumlah pesanan karena bahan "${validation.exceededIngredient}" telah mencapai batas maksimal kombinasi di keranjang. Stok gudang: ${validation.stock} ${validation.unit}.`,
        missingIngredients: !isStarter
          ? [
              {
                name: validation.exceededIngredient,
                stock: validation.stock,
                unit: validation.unit,
                neededQty: validation.required,
                neededUnit: validation.unit,
                reason: 'kurang'
              }
            ]
          : []
      });
      return;
    }

    setCart(
      cart
        .map((item) => {
          if (getItemCartKey(item) === targetKey) {
            const newQty = item.qty + delta;
            if (newQty <= 0) return null;
            return { ...item, qty: newQty };
          }
          return item;
        })
        .filter(Boolean)
    );
  };

  const removeItem = (cartKeyOrId) =>
    setCart(
      cart.filter(
        (item) => getItemCartKey(item) !== cartKeyOrId && item.id !== cartKeyOrId
      )
    );

  const saveNote = () => {
    const targetKey = getItemCartKey(noteModalItem);
    setCart(
      cart.map((item) =>
        getItemCartKey(item) === targetKey ? { ...item, note: customNote } : item
      )
    );
    setNoteModalItem(null);
    setCustomNote('');
  };

  const totalPrice = cart.reduce((sum, item) => sum + (item.price * item.qty), 0);

  const activeBillAmount = settlingBillOrder ? Number(settlingBillOrder.totalAmount || 0) : totalPrice;

  const handleProcessPayment = () => {
    if (cart.length === 0) return;

    if (merchantSettings?.requireCashierShift && !currentOperator?.shiftActive) {
      setShiftModalOpen(true);
      return;
    }

    if (isPayLaterMode) {
      const targetTable =
        tableLabel.trim() ||
        (effectiveOrderChannel === 'online_closed_kitchen'
          ? 'Online Order'
          : isRetailBusiness
          ? 'Kasir Toko (Open Bill)'
          : isTakeAwayOnlyFnb
          ? 'Take-Away Open Bill'
          : 'Meja Open Bill');

      if (onPlaceWorkflowOrder) {
        onPlaceWorkflowOrder({
          items: cart,
          orderChannel: effectiveOrderChannel,
          paymentFlow: 'pay_later',
          paymentMethod: 'open_bill',
          tableNumber: targetTable
        });
      } else {
        onCheckout(cart, targetTable, 'open_bill');
      }
      setCart([]);
      setTableLabel('');
      setIsMobileCartOpen(false);
      setSuccessMsg(true);
      setTimeout(() => setSuccessMsg(false), 3000);
      return;
    }

    setSettlingBillOrder(null);
    if (paymentMethod === 'cash') {
      setIsMobileCartOpen(false);
      setCashModalOpen(true);
      setCashReceived('');
    } else {
      finalizeCheckout();
    }
  };

  const handleTriggerSettleOpenBill = (order) => {
    if (merchantSettings?.requireCashierShift && !currentOperator?.shiftActive) {
      setShiftModalOpen(true);
      return;
    }
    setSettlingBillOrder(order);
  };

  const handleConfirmSettleOpenBill = async ({ order, method, receivedAmount }) => {
    if (!order) return;
    const billTotal = Number(order.totalAmount || 0);
    const cashierName = currentOperator?.name || 'Kasir Aktif';
    await onSettleOpenBill?.(order, method);
    const kembalian = method === 'cash' ? Math.max(0, Number(receivedAmount || 0) - billTotal) : 0;

    setReceiptData({
      orderNumber: order.orderNumber,
      cart: [...(order.items || [])],
      total: billTotal,
      paymentMethod: method,
      cashierName,
      orderChannelLabel: ORDER_CHANNEL_LABELS[order.orderChannel] || 'Dine-In',
      outlet: order.tableNumber || 'Open Bill',
      received: method === 'cash' ? Number(receivedAmount || billTotal) : billTotal,
      change: kembalian,
      date: new Date().toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' })
    });

    setSettlingBillOrder(null);
    setSuccessMsg(true);
    setTimeout(() => setSuccessMsg(false), 3000);
  };

  const finalizeCheckout = async (received = 0, overrideMethod = null) => {
    if (isSubmittingCheckoutRef.current) return;
    isSubmittingCheckoutRef.current = true;
    setIsSubmittingCheckout(true);

    try {
      const usedMethod = overrideMethod || paymentMethod;
      const cashierName = currentOperator?.name || 'Kasir Aktif';

      if (settlingBillOrder) {
        const targetBill = settlingBillOrder;
        const billTotal = Number(targetBill.totalAmount || 0);
        setCashModalOpen(false);
        setSettlingBillOrder(null);

        await onSettleOpenBill?.(targetBill, usedMethod);
        const kembalian = usedMethod === 'cash' ? Math.max(0, received - billTotal) : 0;

        setReceiptData({
          orderNumber: targetBill.orderNumber,
          cart: [...(targetBill.items || [])],
          total: billTotal,
          paymentMethod: usedMethod,
          cashierName,
          orderChannelLabel: ORDER_CHANNEL_LABELS[targetBill.orderChannel] || 'Dine-In',
          outlet: targetBill.tableNumber || 'Open Bill',
          received: usedMethod === 'cash' ? received : billTotal,
          change: kembalian,
          date: new Date().toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' })
        });

        setSuccessMsg(true);
        setTimeout(() => setSuccessMsg(false), 3000);
        return;
      }

      if (cart.length === 0) return;

      const cartSnapshot = [...cart];
      const totalSnapshot = totalPrice;
      const tableSnapshot = tableLabel.trim();

      // Tutup modal tunai & kosongkan keranjang lebih awal agar respons instan dan anti double-click/spam
      setCashModalOpen(false);
      setIsMobileCartOpen(false);
      setCart([]);
      setTableLabel('');

      const baseOutlet =
        subscriptionPlan === 'enterprise'
          ? `Kasir (${activeOutlet.replace('Semua Cabang (Terpusat)', 'Cabang Utama - Makassar')})`
          : isRetailBusiness
          ? 'Kasir'
          : isTakeAwayOnlyFnb
          ? 'Take-Away Counter'
          : 'Kasir Utama';
      const sourceLabel = tableSnapshot ? `${tableSnapshot} • ${baseOutlet}` : baseOutlet;

      const placedOrder = onPlaceWorkflowOrder
        ? await onPlaceWorkflowOrder({
            items: cartSnapshot,
            orderChannel: effectiveOrderChannel,
            paymentFlow: 'pay_first',
            paymentMethod: usedMethod,
            tableNumber: sourceLabel
          })
        : null;

      if (!onPlaceWorkflowOrder) {
        await onCheckout(cartSnapshot, sourceLabel, usedMethod);
      }

      const kembalian = usedMethod === 'cash' ? received - totalSnapshot : 0;

      setReceiptData({
        orderNumber: placedOrder?.orderNumber || `POS-${new Date().getTime().toString().slice(-5)}`,
        cart: cartSnapshot,
        total: totalSnapshot,
        paymentMethod: usedMethod,
        cashierName,
        orderChannelLabel: ORDER_CHANNEL_LABELS[effectiveOrderChannel] || (isTakeAwayOnlyFnb ? 'Take-Away' : 'Dine-In'),
        outlet: sourceLabel,
        received: usedMethod === 'cash' ? received : totalSnapshot,
        change: kembalian,
        date: new Date().toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' })
      });

      setSuccessMsg(true);
      setTimeout(() => setSuccessMsg(false), 3000);
    } finally {
      isSubmittingCheckoutRef.current = false;
      setIsSubmittingCheckout(false);
    }
  };

  const upsellItems = isStarter
    ? []
    : getSmartUpsellRecommendations(cart, products, ingredients, 2, businessType);

  const activePosCategory = categories.includes(selectedCategory) ? selectedCategory : 'Semua';

  const filteredProducts = products.filter(p => {
    const matchesCategory =
      activePosCategory === 'Semua' || normalizePosCategory(p.category) === activePosCategory;
    const q = searchQuery.toLowerCase();
    const matchesSearch =
      p.name.toLowerCase().includes(q) ||
      (p.sku || '').toLowerCase().includes(q) ||
      (p.variantLabel || '').toLowerCase().includes(q);
    return matchesCategory && matchesSearch;
  });

  const groupedFilteredProducts =
    activePosCategory === 'Semua'
      ? groupProductsByCategory(filteredProducts, (cat) => normalizePosCategory(cat) || 'Lainnya')
      : [{ category: activePosCategory, items: filteredProducts }];

  const totalCartItems = cart.reduce((t, i) => t + i.qty, 0);

  const resolvedStoreDisplayName =
    String(storeName || merchantSettings?.businessName || '').trim() || 'Stocko Counter';

  const resolvedCfdOutletName =
    activeOutlet && !String(activeOutlet).toLowerCase().includes('semua cabang')
      ? activeOutlet
      : '';

  const cfdDisplayUrl = useMemo(
    () =>
      getCustomerDisplayUrl(cfdPairCode, {
        storeName: resolvedStoreDisplayName,
        outletName: resolvedCfdOutletName
      }),
    [cfdPairCode, resolvedStoreDisplayName, resolvedCfdOutletName]
  );

  const cfdFeaturedMenus = useMemo(
    () =>
      (products || [])
        .filter((p) => p && p.name && Number(p.price) > 0)
        .slice(0, 4)
        .map((p) => ({
          id: p.id,
          name: p.name,
          category: p.category || '',
          price: Number(p.price) || 0,
          image: sanitizeCfdImageUrl(p.image) || sanitizeCfdImageUrl(getProductFallbackImage(p.name, p.category, businessType))
        })),
    [products, businessType]
  );

  // Inisialisasi channel sinkronisasi Dual-Screen (Layar Pelanggan)
  useEffect(() => {
    const pub = createCustomerDisplayPublisher(cfdPairCode, {
      onDisplayPresenceChange: (connected) => setIsCfdConnected(Boolean(connected))
    });
    cfdPublisherRef.current = pub;
    return () => {
      pub.destroy();
      if (cfdPublisherRef.current === pub) {
        cfdPublisherRef.current = null;
      }
    };
  }, [cfdPairCode]);

  // Publikasikan state keranjang, metode bayar, modal tunai, & struk secara live ke Layar Pelanggan
  useEffect(() => {
    const pub = cfdPublisherRef.current;
    if (!pub) return;
    const channelLabel =
      effectiveOrderChannel === 'online_closed_kitchen'
        ? 'Online Order'
        : isRetailBusiness && effectiveOrderChannel === 'take_away'
        ? 'Belanja di Toko'
        : ORDER_CHANNEL_LABELS[effectiveOrderChannel] || 'Dine-In';

    const displayStatus =
      cart.length > 0
        ? cashModalOpen
          ? 'cash_payment'
          : 'ordering'
        : receiptData
        ? 'success'
        : 'idle';

    pub.publish({
      status: displayStatus,
      storeName: resolvedStoreDisplayName,
      outletName: resolvedCfdOutletName,
      businessType,
      paymentFlow: isPayLaterMode ? 'pay_later' : 'pay_first',
      paymentMethod: isPayLaterMode ? 'open_bill' : paymentMethod,
      orderChannelLabel: channelLabel,
      tableLabel: tableLabel.trim(),
      totalAmount: totalPrice,
      totalItems: totalCartItems,
      cashReceived: Number(cashReceived) || 0,
      items: cart.map((item) => ({
        id: item.id,
        cartKey: getItemCartKey(item),
        name: item.name,
        qty: Number(item.qty) || 1,
        price: Number(item.price) || 0,
        note: item.note || '',
        image:
          sanitizeCfdImageUrl(item.image) ||
          sanitizeCfdImageUrl(getProductFallbackImage(item.name, item.category, businessType))
      })),
      receipt: receiptData
        ? {
            orderNumber: receiptData.orderNumber || '',
            tableLabel:
              receiptData.outlet &&
              !String(receiptData.outlet).toLowerCase().includes('kasir') &&
              !String(receiptData.outlet).toLowerCase().includes('semua cabang')
                ? receiptData.outlet
                : '',
            total: Number(receiptData.total) || 0,
            paymentMethod: receiptData.paymentMethod || paymentMethod,
            received: Number(receiptData.received) || 0,
            change: Number(receiptData.change) || 0,
            date: receiptData.date || ''
          }
        : null,
      featuredMenus: cart.length > 0 ? [] : cfdFeaturedMenus
    });
  }, [
    cart,
    totalPrice,
    totalCartItems,
    paymentMethod,
    effectiveOrderChannel,
    tableLabel,
    cashModalOpen,
    cashReceived,
    receiptData,
    isPayLaterMode,
    isRetailBusiness,
    businessType,
    resolvedStoreDisplayName,
    resolvedCfdOutletName,
    cfdFeaturedMenus,
    cfdPairCode
  ]);

  const handleOpenCustomerDisplayWindow = () => {
    if (typeof window === 'undefined') return;
    window.open(
      cfdDisplayUrl,
      'stocko_customer_display',
      'noopener,width=1280,height=800'
    );
  };

  return (
    <div
      className={
        isPosFullscreen
          ? 'fixed inset-0 z-[55] h-[100dvh] w-screen flex flex-col overflow-hidden overscroll-none bg-[#FAFAFA]'
          : 'flex flex-col md:h-full md:max-h-full md:overflow-hidden overscroll-none bg-[#FAFAFA]'
      }
    >
      {/* 1. Compact Editorial Header POS (responsif HP, Tablet Portrait/Landscape, hingga Desktop) */}
      <div className="bg-white border-b border-[#E5E5E5] px-4 sm:px-5 py-2.5 sm:py-3 shrink-0 flex flex-col md:flex-row md:items-center justify-between gap-2.5">
        <div className="min-w-0 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-base sm:text-lg font-extrabold tracking-tight text-[#141414] leading-tight">
                Kasir (POS)
              </h1>
              {subscriptionPlan === 'enterprise' && (
                <span className="text-[10px] font-bold text-[#52525B] bg-[#FAFAFA] border border-[#E5E5E5] px-2 py-0.5 rounded-full truncate max-w-[160px]">
                  {activeOutlet}
                </span>
              )}
            </div>
            <p className="hidden xl:block text-[#52525B] text-[11px] font-medium mt-0.5 truncate">
              {isStarter
                ? 'Catat pesanan pelanggan. Kuota porsi menu otomatis berkurang saat transaksi selesai.'
                : 'Pilih menu pesanan. Stok bahan otomatis berkurang saat transaksi selesai.'}
            </p>
          </div>

          {isStarter && (
            <div className="flex items-center gap-1.5 shrink-0">
              {onOpenTableQrPrint && !isRetailBusiness && !isTakeAwayOnlyFnb && (
                <button
                  type="button"
                  onClick={() => onOpenTableQrPrint('')}
                  className="h-9 px-3 rounded-xl text-[11px] font-bold border bg-white hover:bg-[#FAFAFA] text-[#141414] border-[#E5E5E5] inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
                  title="Cetak Poster QR Meja"
                >
                  <QrCode size={14} className="text-[#D97706] shrink-0" />
                  <span className="hidden sm:inline">QR Meja</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setCfdModalOpen(true)}
                className={`h-9 px-3 rounded-xl text-[11px] font-bold border inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                  isCfdConnected
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : 'bg-[#FAFAFA] hover:bg-white text-[#141414] border-[#E5E5E5]'
                }`}
                title="Hubungkan Monitor / Tablet Layar Pelanggan"
              >
                <Monitor size={14} className={isCfdConnected ? 'text-emerald-600' : 'text-[#D97706]'} />
                <span>Layar Pelanggan</span>
                {isCfdConnected && <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />}
              </button>
              <button
                type="button"
                onClick={handleTogglePosFullscreen}
                aria-label={isPosFullscreen ? 'Keluar layar penuh' : 'Perbesar layar penuh'}
                title={isPosFullscreen ? 'Keluar Layar Penuh' : 'Layar Penuh (Maximize)'}
                className={`h-9 w-9 rounded-xl border inline-flex items-center justify-center cursor-pointer transition-colors shrink-0 ${
                  isPosFullscreen
                    ? 'bg-[#141414] text-[#F59E0B] border-[#141414]'
                    : 'bg-[#FAFAFA] hover:bg-white text-[#141414] border-[#E5E5E5]'
                }`}
              >
                {isPosFullscreen ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
              </button>
            </div>
          )}
        </div>

        {!isStarter && (
          <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between md:justify-end gap-2 shrink-0 w-full md:w-auto">
            <div className="flex items-center gap-1.5 overflow-x-auto sm:overflow-visible hide-scrollbar">
              {onOpenTableQrPrint && !isRetailBusiness && !isTakeAwayOnlyFnb && (
                <button
                  type="button"
                  onClick={() => onOpenTableQrPrint('')}
                  className="h-9 px-2.5 sm:px-3 rounded-xl text-[11px] font-bold border bg-white hover:bg-[#FAFAFA] text-[#141414] border-[#E5E5E5] inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0"
                  title="Cetak Poster QR Meja"
                >
                  <QrCode size={14} className="text-[#D97706] shrink-0" />
                  <span>QR Meja</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setCfdModalOpen(true)}
                className={`h-9 px-2.5 sm:px-3 rounded-xl text-[11px] font-bold border inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                  isCfdConnected
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : 'bg-white hover:bg-[#FAFAFA] text-[#141414] border-[#E5E5E5]'
                }`}
                title="Hubungkan Monitor / Tablet Layar Pelanggan"
              >
                <Monitor size={14} className={isCfdConnected ? 'text-emerald-600' : 'text-[#D97706]'} />
                <span className="hidden sm:inline">Layar Pelanggan</span>
                <span className="sm:hidden">Layar</span>
                {isCfdConnected && <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />}
              </button>
              <button
                type="button"
                onClick={handleTogglePosFullscreen}
                aria-label={isPosFullscreen ? 'Keluar layar penuh' : 'Perbesar layar penuh'}
                title={isPosFullscreen ? 'Keluar Layar Penuh' : 'Layar Penuh (Maximize)'}
                className={`h-9 w-9 rounded-xl border inline-flex items-center justify-center cursor-pointer transition-colors shrink-0 ${
                  isPosFullscreen
                    ? 'bg-[#141414] text-[#F59E0B] border-[#141414]'
                    : 'bg-white hover:bg-[#FAFAFA] text-[#141414] border-[#E5E5E5]'
                }`}
              >
                {isPosFullscreen ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
              </button>
              {isSimulationMode ? (
                <>
                  <button
                    type="button"
                    onClick={() => setShiftModalOpen(true)}
                    className={`h-9 px-2.5 rounded-xl text-[11px] font-bold border inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                      currentOperator?.shiftActive
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : 'bg-[#FEF3C7] text-[#B45309] border-[#FDE68A]'
                    }`}
                  >
                    <UserCheck size={13} className="shrink-0" />
                    <span className="max-w-[96px] truncate">{currentOperator?.name || 'Verifikasi Shift'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setWorkflowModalOpen(true)}
                    className="h-9 px-2.5 rounded-xl bg-white hover:bg-[#FAFAFA] border border-[#E5E5E5] text-[#141414] text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0"
                  >
                    <SlidersHorizontal size={12} className="text-[#D97706] shrink-0" />
                    <span className="hidden xl:inline">
                      {isRetailBusiness
                        ? `${modeLabel} • Bayar Langsung`
                        : `${modeLabel} • ${isPayLaterMode ? 'Bayar Nanti' : 'Bayar di Awal'}`}
                    </span>
                    <span className="xl:hidden">
                      {isRetailBusiness
                        ? 'Bayar Langsung'
                        : isPayLaterMode
                        ? 'Bayar Nanti'
                        : 'Bayar Awal'}
                    </span>
                  </button>
                </>
              ) : (
                <>
                  <span className="hidden sm:inline-flex h-9 px-2.5 rounded-xl text-[11px] font-bold border bg-emerald-50 text-emerald-700 border-emerald-200 items-center gap-1.5 whitespace-nowrap shrink-0">
                    <UserCheck size={12} className="shrink-0" />
                    <span className="max-w-[100px] truncate">
                      {currentOperator?.name || 'Petugas Aktif'}
                    </span>
                  </span>

                  <span className="hidden xl:inline-flex h-9 px-2.5 rounded-xl bg-[#FAFAFA] border border-[#E5E5E5] text-[#52525B] text-[11px] font-bold items-center gap-1.5 whitespace-nowrap shrink-0">
                    {isRetailBusiness
                      ? `${modeLabel} • Bayar Langsung`
                      : `${modeLabel} • ${isPayLaterMode ? 'Bayar Nanti' : 'Bayar di Awal'}`}
                  </span>
                </>
              )}
            </div>

            <div className="h-9 grid grid-cols-2 sm:flex items-center bg-zinc-100 border border-[#E5E5E5] p-0.5 rounded-xl shrink-0 w-full sm:w-auto">
              <button
                type="button"
                onClick={() => setPosView('catalog')}
                className={`h-8 px-3 rounded-lg text-[11px] font-bold cursor-pointer transition-colors whitespace-nowrap text-center ${
                  posView === 'catalog'
                    ? 'bg-[#141414] text-[#F59E0B]'
                    : 'text-[#52525B] hover:text-[#141414]'
                }`}
              >
                Katalog
              </button>
              <button
                type="button"
                onClick={() => {
                  setPosView('kitchen');
                  onClearUnreadSelfOrders?.();
                }}
                className={`h-8 px-3 rounded-lg text-[11px] font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap tabular-nums ${
                  posView === 'kitchen'
                    ? 'bg-[#141414] text-[#F59E0B]'
                    : unreadSelfOrders.length > 0
                    ? 'bg-[#FEF3C7] text-[#92400E] hover:bg-[#FDE68A]'
                    : 'text-[#52525B] hover:text-[#141414]'
                }`}
              >
                {unreadSelfOrders.length > 0 && posView !== 'kitchen' ? (
                  <BellRing size={12} className="shrink-0 text-[#D97706]" />
                ) : (
                  <Receipt size={12} className="shrink-0" />
                )}
                <span>
                  {isRetailBusiness
                    ? `Nota (${activeKitchenCount})`
                    : `Bill & Nota (${activeKitchenCount})`}
                </span>
                {unreadSelfOrders.length > 0 && posView !== 'kitchen' && (
                  <span className="ml-0.5 px-1.5 py-0.5 rounded-full bg-[#F59E0B] text-[#141414] font-mono text-[10px] font-extrabold leading-none">
                    +{unreadSelfOrders.length}
                  </span>
                )}
              </button>
            </div>
          </div>
        )}
      </div>

      {posView === 'kitchen' && !isStarter ? (
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-y-contain p-3.5 sm:p-5 lg:p-6">
          <div className="max-w-[1440px] mx-auto w-full">
            <KitchenOrdersDrawer
              orders={orders}
              merchantSettings={merchantSettings}
              businessType={businessType}
              onOpenModify={(order) => setModifyingOrder(order)}
              onOpenCancel={(order) => setCancellingOrder(order)}
              onSettleOpenBill={handleTriggerSettleOpenBill}
              onOpenChangePayment={onChangePaymentMethod ? setChangingPaymentOrder : undefined}
              onReceiveClosedKitchenDemo={isSimulationMode ? onReceiveClosedKitchenDemo : undefined}
              onViewReceipt={(order) =>
                setReceiptData({
                  orderNumber: order.orderNumber,
                  cart: order.items || [],
                  total: order.totalAmount || 0,
                  paymentMethod: order.paymentMethod || 'cash',
                  cashierName: order.cashierName || currentOperator?.name || 'Kasir Aktif',
                  orderChannelLabel:
                    ORDER_CHANNEL_LABELS[order.orderChannel] ||
                    (isRetailBusiness ? 'Belanja di Toko' : 'Dine-In'),
                  outlet: order.tableNumber || 'Kasir',
                  received: order.totalAmount || 0,
                  change: 0,
                  date: new Date(order.createdAt).toLocaleString('id-ID', {
                    dateStyle: 'medium',
                    timeStyle: 'short'
                  })
                })
              }
            />
          </div>
        </div>
      ) : (
        <div className="flex-1 min-h-0 flex flex-col md:flex-row md:overflow-hidden">
          {/* PANEL KIRI: Filter + Katalog Produk Ringkas (Scrollable Mandiri di Tablet & Desktop) */}
          <div className="flex-1 min-w-0 flex flex-col md:h-full md:overflow-hidden">
            {/* Banner Persisten Pesanan Baru dari QR Meja */}
            {!isStarter && unreadSelfOrders.length > 0 && (
              <div className="shrink-0 bg-[#FFFBEB] border-b border-[#FDE68A] px-4 sm:px-5 py-2 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="w-6 h-6 rounded-lg bg-[#F59E0B] text-[#141414] flex items-center justify-center shrink-0">
                    <BellRing size={13} />
                  </span>
                  <p className="text-xs font-bold text-[#141414] truncate">
                    {unreadSelfOrders.length === 1
                      ? `Pesanan baru masuk dari ${unreadSelfOrders[0]?.tableNumber || 'Meja QR'}`
                      : `${unreadSelfOrders.length} pesanan baru masuk dari Meja QR`}
                    {unreadSelfOrders[0]?.customerName ? (
                      <span className="font-medium text-[#52525B]">
                        {' '}• {unreadSelfOrders[0].customerName}
                      </span>
                    ) : null}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setIsMobileCartOpen(false);
                    setPosView('kitchen');
                    onClearUnreadSelfOrders?.();
                  }}
                  className="h-7 px-3 rounded-lg bg-[#F59E0B] hover:bg-[#D97706] text-[#141414] text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap shrink-0"
                >
                  <span>Lihat Bill & Nota</span>
                  <ArrowRight size={12} />
                </button>
              </div>
            )}

            {/* Toolbar Filter Kategori, Pencarian & Mode Padat */}
            <div className="shrink-0 px-3.5 sm:px-5 py-2.5 bg-[#FAFAFA] border-b border-[#E5E5E5] flex flex-col xl:flex-row xl:items-center justify-between gap-2.5">
              <div className="flex items-center p-1 bg-white border border-[#E5E5E5] rounded-xl overflow-x-auto hide-scrollbar w-full xl:w-fit max-w-full">
                {categories.map((cat, idx) => {
                  const isActive = activePosCategory === cat;
                  const catCount =
                    cat === 'Semua'
                      ? products.length
                      : products.filter((p) => normalizePosCategory(p.category) === cat).length;
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setSelectedCategory(cat)}
                      className={`px-3 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer whitespace-nowrap min-h-[30px] flex items-center gap-1.5 ${
                        isActive
                          ? 'bg-[#141414] text-white'
                          : 'text-[#52525B] hover:text-[#141414] hover:bg-[#FAFAFA]'
                      }`}
                    >
                      <span>{cat}</span>
                      <span
                        className={`font-mono text-[10px] tabular-nums ${
                          isActive ? 'text-[#F59E0B]' : 'text-zinc-400'
                        }`}
                      >
                        {catCount}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-2 w-full xl:w-auto shrink-0">
                <div className="relative flex-1 xl:w-52">
                  <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" />
                  <input
                    type="text"
                    placeholder={isRetailBusiness ? 'Cari produk / SKU...' : 'Cari menu...'}
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full h-9 bg-white border border-[#E5E5E5] text-[#141414] text-xs rounded-xl pl-8 pr-7 focus:outline-none focus:border-[#F59E0B] focus:ring-2 focus:ring-[#F59E0B]/20 transition-all font-medium"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      aria-label="Hapus pencarian"
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-[#141414] cursor-pointer"
                    >
                      <X size={13} />
                    </button>
                  )}
                </div>

                {/* Toggle Kerapatan Katalog: Foto Ringkas vs Mode Super Padat */}
                <div
                  className="h-9 flex items-center bg-white border border-[#E5E5E5] p-0.5 rounded-xl shrink-0"
                  role="group"
                  aria-label="Tampilan Katalog"
                >
                  <button
                    type="button"
                    onClick={() => setCatalogViewMode('compact')}
                    title="Grid Ringkas (dengan Foto)"
                    aria-label="Grid Ringkas dengan Foto"
                    className={`h-8 px-2 rounded-lg flex items-center gap-1 text-[10px] font-bold cursor-pointer transition-colors ${
                      catalogViewMode === 'compact'
                        ? 'bg-[#141414] text-[#F59E0B]'
                        : 'text-[#52525B] hover:text-[#141414]'
                    }`}
                  >
                    <LayoutGrid size={13} />
                    <span className="hidden xl:inline">Foto</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setCatalogViewMode('tiles')}
                    title="Mode Super Padat (Tanpa Foto)"
                    aria-label="Mode Super Padat Tanpa Foto"
                    className={`h-8 px-2 rounded-lg flex items-center gap-1 text-[10px] font-bold cursor-pointer transition-colors ${
                      catalogViewMode === 'tiles'
                        ? 'bg-[#141414] text-[#F59E0B]'
                        : 'text-[#52525B] hover:text-[#141414]'
                    }`}
                  >
                    <Rows3 size={13} />
                    <span className="hidden xl:inline">Padat</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Area Scroll Katalog Menu */}
            <div className="flex-1 min-h-0 overflow-y-auto overscroll-y-contain px-3.5 sm:px-5 py-3.5 sm:py-4 pb-24 md:pb-6">
              {filteredProducts.length === 0 ? (
                <div className="bg-white border border-[#E5E5E5] rounded-2xl p-10 text-center text-[#52525B] text-xs font-medium space-y-1.5">
                  <p className="font-bold text-[#141414] text-sm">
                    {isRetailBusiness ? 'Produk tidak ditemukan' : 'Menu tidak ditemukan'}
                  </p>
                  <p>Coba gunakan kata kunci pencarian lain atau pilih kategori Semua.</p>
                </div>
              ) : (
                <div className="space-y-5">
                  {groupedFilteredProducts.map((group) => (
                    <section key={group.category} className="space-y-2.5">
                      {activePosCategory === 'Semua' && (
                        <div className="flex items-center gap-2.5 pt-0.5">
                          <span className="w-2 h-2 rounded-full bg-[#F59E0B] shrink-0" />
                          <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#141414]">
                            {group.category}
                          </h2>
                          <span className="font-mono text-[10px] font-bold text-[#52525B] bg-white border border-[#E5E5E5] px-2 py-0.5 rounded-md tabular-nums">
                            {group.items.length}
                          </span>
                          <div className="flex-1 h-px bg-[#E5E5E5]" />
                        </div>
                      )}

                      <motion.div
                        layout
                        className={
                          catalogViewMode === 'tiles'
                            ? 'grid grid-cols-2 sm:grid-cols-[repeat(auto-fill,minmax(152px,1fr))] gap-2.5'
                            : 'grid grid-cols-2 sm:grid-cols-[repeat(auto-fill,minmax(172px,1fr))] gap-2.5 sm:gap-3'
                        }
                      >
                        <AnimatePresence mode="popLayout">
                          {group.items.map((prod) => {
                      const stockEval = evaluateMenuStockStatus(
                        prod,
                        ingredients,
                        businessType,
                        isStarter
                      );
                      const isAvailable =
                        stockEval.status !== 'out' && checkIsIngredientAvailable(prod);
                      const isLowStock = isAvailable && stockEval.status === 'low';
                      const maxPortions = stockEval.maxPortions;
                      const unitSuffix =
                        isRetailBusiness || prod.productMode === 'retail'
                          ? prod.unit || 'pcs'
                          : 'porsi';
                      const matchingCartLines = cart.filter((item) => item.id === prod.id);
                      const inCartQty = matchingCartLines.reduce(
                        (sum, item) => sum + (Number(item.qty) || 0),
                        0
                      );
                      const latestCartLineKey =
                        matchingCartLines.length > 0
                          ? getItemCartKey(matchingCartLines[matchingCartLines.length - 1])
                          : null;
                      const isRetailProd = isRetailBusiness || prod.productMode === 'retail';
                      const missingNames = stockEval.missingIngredientNames || [];
                      const missingLabel =
                        missingNames.length > 0
                          ? `Habis: ${missingNames.join(', ')}`
                          : isRetailProd
                          ? 'Stok produk habis'
                          : isStarter
                          ? 'Kuota porsi habis'
                          : 'Bahan baku habis';
                      const lowHint =
                        isLowStock && stockEval.lowIngredients?.length > 0
                          ? ` • ${stockEval.lowIngredients[0]}`
                          : '';
                      const stockShortLabel = !isAvailable
                        ? 'Habis'
                        : isLowStock
                        ? `Sisa ${maxPortions}`
                        : maxPortions >= 999
                        ? 'Ada'
                        : `${maxPortions}`;

                      if (catalogViewMode === 'tiles') {
                        return (
                          <motion.div
                            layout
                            initial={{ opacity: 0, scale: 0.97 }}
                            animate={{ opacity: 1, scale: 1 }}
                            exit={{ opacity: 0, scale: 0.97 }}
                            transition={{ duration: 0.18 }}
                            key={prod.id}
                            title={!isAvailable ? missingLabel : getSubDescription(prod)}
                            onClick={() =>
                              isAvailable
                                ? handleOpenCustomization(prod, stockEval, unitSuffix)
                                : showOutOfStockDetail(prod, stockEval)
                            }
                            className={`bg-white border rounded-xl p-3 flex flex-col justify-between gap-2 transition-all relative group select-none cursor-pointer ${
                              !isAvailable
                                ? 'border-red-200 bg-red-50/40 hover:border-red-300'
                                : inCartQty > 0
                                ? 'border-[#F59E0B] ring-1 ring-[#F59E0B]/40 bg-[#FFFBEB]/40'
                                : 'border-[#E5E5E5] hover:border-zinc-300 hover:shadow-sm'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1.5">
                              <span className="font-mono text-[9px] font-bold uppercase tracking-wide text-[#52525B] bg-[#FAFAFA] border border-[#E5E5E5] px-1.5 py-0.5 rounded truncate">
                                {normalizePosCategory(prod.category)}
                              </span>
                              <span
                                className={`inline-flex items-center gap-1 font-mono text-[9px] font-bold px-1.5 py-0.5 rounded tabular-nums shrink-0 ${
                                  !isAvailable
                                    ? 'bg-red-600 text-white'
                                    : isLowStock
                                    ? 'bg-[#FEF3C7] text-[#B45309] border border-[#FDE68A]'
                                    : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                }`}
                              >
                                <span
                                  className={`w-1.5 h-1.5 rounded-full ${
                                    !isAvailable
                                      ? 'bg-white'
                                      : isLowStock
                                      ? 'bg-[#F59E0B]'
                                      : 'bg-emerald-500'
                                  }`}
                                />
                                {stockShortLabel}
                              </span>
                            </div>

                            <h3
                              className={`font-bold text-[13px] leading-snug line-clamp-2 min-h-[2.25rem] transition-colors ${
                                !isAvailable
                                  ? 'text-zinc-500'
                                  : 'text-[#141414] group-hover:text-[#B45309]'
                              }`}
                            >
                              {prod.name}
                            </h3>

                            <div className="h-4 flex items-center min-w-0">
                              {!isAvailable ? (
                                <div
                                  title={missingLabel}
                                  className="text-red-600 text-[10px] font-bold flex items-center gap-1 min-w-0"
                                >
                                  <AlertTriangle size={10} className="shrink-0" />
                                  <span className="truncate">{missingLabel}</span>
                                </div>
                              ) : (
                                <span className="text-[10px] font-medium text-zinc-400 truncate">
                                  {isRetailProd
                                    ? prod.variantLabel || prod.sku || `Per ${unitSuffix}`
                                    : '+ Klik kartu untuk Add-on'}
                                </span>
                              )}
                            </div>

                            <div className="flex items-center justify-between gap-1.5 pt-2 border-t border-zinc-100">
                              <span className="font-mono font-extrabold text-[#141414] text-xs tabular-nums">
                                Rp {prod.price.toLocaleString('id-ID')}
                              </span>

                              {inCartQty > 0 && isAvailable ? (
                                <div
                                  onClick={(e) => e.stopPropagation()}
                                  className="inline-flex items-center gap-1 bg-[#141414] text-white rounded-lg p-0.5 shrink-0"
                                >
                                  <button
                                    type="button"
                                    aria-label={`Kurangi ${prod.name}`}
                                    onClick={() => latestCartLineKey && updateQty(latestCartLineKey, -1)}
                                    className="w-5 h-5 flex items-center justify-center rounded-md hover:bg-zinc-700 cursor-pointer"
                                  >
                                    <Minus size={11} />
                                  </button>
                                  <span className="font-mono text-[11px] font-extrabold text-[#F59E0B] min-w-[16px] text-center tabular-nums">
                                    {inCartQty}
                                  </span>
                                  <button
                                    type="button"
                                    title={isRetailProd ? `Tambah ${prod.name}` : 'Tambah dengan pilihan Add-on'}
                                    aria-label={`Tambah ${prod.name}`}
                                    onClick={() =>
                                      isRetailProd
                                        ? addToCart(prod)
                                        : handleOpenCustomization(prod, stockEval, unitSuffix)
                                    }
                                    className="w-5 h-5 flex items-center justify-center rounded-md hover:bg-zinc-700 cursor-pointer"
                                  >
                                    <Plus size={11} />
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  title={
                                    !isAvailable
                                      ? `Lihat bahan habis: ${missingLabel}`
                                      : isRetailProd
                                      ? `Tambah ${prod.name}`
                                      : 'Pilih Add-on & Tambah ke Keranjang'
                                  }
                                  aria-label={`Tambah ${prod.name}`}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    if (!isAvailable) {
                                      showOutOfStockDetail(prod, stockEval);
                                    } else if (isRetailProd) {
                                      addToCart(prod);
                                    } else {
                                      handleOpenCustomization(prod, stockEval, unitSuffix);
                                    }
                                  }}
                                  className={`w-7 h-7 rounded-lg flex items-center justify-center transition-colors shrink-0 cursor-pointer ${
                                    !isAvailable
                                      ? 'bg-red-100 text-red-600 hover:bg-red-200'
                                      : 'bg-[#141414] hover:bg-[#F59E0B] text-white hover:text-[#141414]'
                                  }`}
                                >
                                  {!isAvailable ? <AlertTriangle size={12} /> : <Plus size={13} />}
                                </button>
                              )}
                            </div>
                          </motion.div>
                        );
                      }

                      return (
                        <motion.div
                          layout
                          initial={{ opacity: 0, scale: 0.97 }}
                          animate={{ opacity: 1, scale: 1 }}
                          exit={{ opacity: 0, scale: 0.97 }}
                          transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                          key={prod.id}
                          title={!isAvailable ? missingLabel : getSubDescription(prod)}
                          onClick={() =>
                            isAvailable
                              ? handleOpenCustomization(prod, stockEval, unitSuffix)
                              : showOutOfStockDetail(prod, stockEval)
                          }
                          className={`bg-white border rounded-xl overflow-hidden flex flex-col justify-between transition-all relative group select-none cursor-pointer ${
                            !isAvailable
                              ? 'border-red-200 bg-red-50/20 hover:border-red-300'
                              : inCartQty > 0
                              ? 'border-[#F59E0B] ring-1 ring-[#F59E0B]/40 shadow-sm'
                              : 'border-[#E5E5E5] hover:border-zinc-300 hover:shadow-sm'
                          }`}
                        >
                          <div className="relative h-24 w-full overflow-hidden bg-zinc-100">
                            <img
                              src={prod.image || getProductFallbackImage(prod.name, prod.category)}
                              alt={prod.name}
                              onError={(e) => {
                                e.currentTarget.onerror = null;
                                e.currentTarget.src = getProductFallbackImage(
                                  prod.name,
                                  prod.category
                                );
                              }}
                              className={`w-full h-full object-cover transition-transform duration-300 ease-out ${
                                !isAvailable ? 'grayscale opacity-70' : 'group-hover:scale-105'
                              }`}
                            />
                            {inCartQty > 0 && (
                              <div className="absolute top-2 left-2">
                                <span className="bg-[#F59E0B] text-[#141414] px-1.5 py-0.5 rounded-md font-mono text-[10px] font-extrabold shadow-sm tabular-nums">
                                  {inCartQty}x
                                </span>
                              </div>
                            )}
                            <div className="absolute top-2 right-2 max-w-[calc(100%-3rem)]">
                              <span
                                className={`px-2 py-0.5 rounded-md font-mono text-[9px] font-bold uppercase tracking-wide flex items-center gap-1 shadow-sm truncate tabular-nums ${
                                  !isAvailable
                                    ? 'bg-red-600 text-white'
                                    : isLowStock
                                    ? 'bg-[#FEF3C7] text-[#B45309] border border-[#FDE68A]'
                                    : 'bg-[#141414]/90 text-white'
                                }`}
                              >
                                <span
                                  className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                                    !isAvailable
                                      ? 'bg-white'
                                      : isLowStock
                                      ? 'bg-[#F59E0B]'
                                      : 'bg-emerald-400'
                                  }`}
                                />
                                  <span className="truncate">
                                    {!isAvailable
                                      ? 'Habis'
                                      : isLowStock
                                      ? `Sisa ${maxPortions}${lowHint}`
                                      : maxPortions >= 999
                                      ? 'Ada'
                                      : `${maxPortions} ${
                                          isRetailProd ? unitSuffix : 'porsi'
                                        }`}
                                  </span>
                                </span>
                              </div>
                            {!isAvailable && (
                              <div
                                title={missingLabel}
                                className="absolute inset-x-0 bottom-0 bg-red-600/90 backdrop-blur-[2px] text-white px-2 py-1 text-[10px] font-bold flex items-center gap-1"
                              >
                                <AlertTriangle size={10} className="shrink-0" />
                                <span className="truncate">{missingLabel}</span>
                              </div>
                            )}
                          </div>

                          <div className="p-2.5 flex flex-col justify-between gap-2 flex-1 bg-white">
                            <div className="space-y-0.5">
                              <div className="flex items-center justify-between gap-1">
                                <span className="font-mono text-[9px] font-bold uppercase tracking-wide text-zinc-400 truncate">
                                  {normalizePosCategory(prod.category)}
                                </span>
                                {isAvailable && !isRetailProd && (
                                  <span className="font-mono text-[9px] font-bold text-[#B45309] opacity-80 group-hover:opacity-100 shrink-0">
                                    + Add-on
                                  </span>
                                )}
                              </div>
                              <h3
                                className={`font-bold text-[13px] leading-snug transition-colors line-clamp-2 min-h-[2.15rem] ${
                                  !isAvailable
                                    ? 'text-zinc-500'
                                    : 'text-[#141414] group-hover:text-[#B45309]'
                                }`}
                              >
                                {prod.name}
                              </h3>
                            </div>

                            <div className="flex items-center justify-between gap-1.5 pt-2 border-t border-zinc-100">
                              <span className="font-mono font-extrabold text-[#141414] text-xs sm:text-[13px] tabular-nums">
                                Rp {prod.price.toLocaleString('id-ID')}
                              </span>

                              {inCartQty > 0 && isAvailable ? (
                                <div
                                  onClick={(e) => e.stopPropagation()}
                                  className="inline-flex items-center gap-1 bg-[#141414] text-white rounded-lg p-0.5 shrink-0"
                                >
                                  <button
                                    type="button"
                                    aria-label={`Kurangi ${prod.name}`}
                                    onClick={() => latestCartLineKey && updateQty(latestCartLineKey, -1)}
                                    className="w-7 h-7 sm:w-8 sm:h-8 flex items-center justify-center rounded-md hover:bg-zinc-700 cursor-pointer"
                                  >
                                    <Minus size={12} />
                                  </button>
                                  <span className="font-mono text-xs font-extrabold text-[#F59E0B] min-w-[18px] text-center tabular-nums">
                                    {inCartQty}
                                  </span>
                                  <button
                                    type="button"
                                    title={isRetailProd ? `Tambah ${prod.name}` : 'Tambah dengan pilihan Add-on'}
                                    aria-label={`Tambah ${prod.name}`}
                                    onClick={() =>
                                      isRetailProd
                                        ? addToCart(prod)
                                        : handleOpenCustomization(prod, stockEval, unitSuffix)
                                    }
                                    className="w-7 h-7 sm:w-8 sm:h-8 flex items-center justify-center rounded-md hover:bg-zinc-700 cursor-pointer"
                                  >
                                    <Plus size={12} />
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  title={
                                    !isAvailable
                                      ? `Lihat bahan habis: ${missingLabel}`
                                      : isRetailProd
                                      ? `Tambah ${prod.name}`
                                      : 'Pilih Add-on & Tambah ke Keranjang'
                                  }
                                  aria-label={`Tambah ${prod.name}`}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    if (!isAvailable) {
                                      showOutOfStockDetail(prod, stockEval);
                                    } else if (isRetailProd) {
                                      addToCart(prod);
                                    } else {
                                      handleOpenCustomization(prod, stockEval, unitSuffix);
                                    }
                                  }}
                                  className={`w-8 h-8 sm:w-9 sm:h-9 rounded-xl flex items-center justify-center transition-all shrink-0 cursor-pointer ${
                                    !isAvailable
                                      ? 'bg-red-100 text-red-600 hover:bg-red-200'
                                      : 'bg-[#141414] hover:bg-[#F59E0B] text-white hover:text-[#141414] active:scale-95'
                                  }`}
                                >
                                  {!isAvailable ? <AlertTriangle size={14} /> : <Plus size={15} />}
                                </button>
                              )}
                            </div>
                          </div>
                        </motion.div>
                      );
                    })}
                        </AnimatePresence>
                      </motion.div>
                    </section>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Backdrop Mobile untuk Bottom Sheet Keranjang (< md / HP) */}
          {isMobileCartOpen && (
            <div
              onClick={() => setIsMobileCartOpen(false)}
              className="md:hidden fixed inset-0 bg-[#141414]/45 backdrop-blur-[2px] z-40"
              aria-hidden="true"
            />
          )}

          {/* PANEL KANAN: Bottom Sheet di HP (< md) • Fixed Docked Split-Screen di Tablet & Desktop (>= md) */}
          <aside
            id="pos-cart-panel"
            className={`${
              isMobileCartOpen
                ? 'fixed inset-x-0 bottom-0 z-40 max-h-[88dvh] rounded-t-3xl shadow-2xl border-t flex'
                : 'hidden md:flex'
            } md:static md:z-auto md:max-h-none md:rounded-none md:shadow-none w-full md:w-[318px] lg:w-[364px] xl:w-[404px] shrink-0 bg-white md:border-t-0 md:border-l border-[#E5E5E5] flex-col md:h-full overflow-hidden`}
          >
            {/* Mobile Drag Handle */}
            <div className="md:hidden shrink-0 pt-2.5 pb-1 bg-white flex justify-center">
              <span className="w-10 h-1 rounded-full bg-zinc-300" />
            </div>

            {/* Header Keranjang (Fixed Top) */}
            <div className="shrink-0 px-3.5 sm:px-4 py-2.5 border-b border-[#E5E5E5] flex items-center justify-between gap-2 bg-white">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-[#FEF3C7] text-[#B45309] flex items-center justify-center font-bold border border-[#FDE68A] shrink-0">
                  <ShoppingCart size={15} />
                </div>
                <div className="min-w-0">
                  <h3 className="font-extrabold text-[#141414] text-sm leading-tight truncate">
                    Keranjang Pesanan
                  </h3>
                  <p className="text-[10px] text-[#52525B] font-medium truncate tabular-nums">
                    {cart.length > 0
                      ? `${cart.length} menu • ${totalCartItems} item dipilih`
                      : 'Kasir siap menerima pesanan'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {cart.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setCart([])}
                    title="Kosongkan semua item keranjang"
                    className="px-2 py-1 rounded-lg text-[10px] font-bold text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                  >
                    Reset
                  </button>
                )}
                <span className="bg-[#141414] text-[#F59E0B] font-mono text-[11px] font-extrabold px-2.5 py-1 rounded-lg tabular-nums">
                  {totalCartItems} Item
                </span>
                <button
                  type="button"
                  onClick={() => setIsMobileCartOpen(false)}
                  aria-label="Tutup keranjang"
                  className="md:hidden w-8 h-8 rounded-full bg-[#FAFAFA] hover:bg-zinc-100 border border-[#E5E5E5] text-[#52525B] hover:text-[#141414] flex items-center justify-center cursor-pointer transition-colors"
                >
                  <X size={15} />
                </button>
              </div>
            </div>

            {/* Daftar Item Pesanan (Area Luas & Scroll Mandiri agar Pesanan Terpampang Jelas) */}
            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 py-3 space-y-2 bg-white">
              <AnimatePresence>
                {cart.length === 0 ? (
                  <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    className="h-full min-h-[110px] flex flex-col items-center justify-center text-[#52525B] space-y-1.5 text-center px-3 py-4"
                  >
                    <div className="w-12 h-12 rounded-2xl bg-[#FAFAFA] border border-[#E5E5E5] flex items-center justify-center text-zinc-300">
                      <ShoppingCart size={22} />
                    </div>
                    <p className="text-xs font-extrabold text-[#141414]">Belum ada pesanan</p>
                    <p className="text-[11px] text-[#52525B] max-w-[230px] leading-relaxed">
                      {isRetailBusiness
                        ? 'Ketuk produk di sebelah kiri untuk langsung menambahkannya ke keranjang.'
                        : 'Ketuk menu di sebelah kiri untuk langsung memasukkannya ke daftar pesanan.'}
                    </p>
                  </motion.div>
                ) : (
                  cart.map((item) => {
                    const itemKey = getItemCartKey(item);
                    const isRetailCartItem = isRetailBusiness || item.productMode === 'retail';
                    const baseProd = products.find((p) => p.id === item.id) || item;
                    const baseEval = evaluateMenuStockStatus(
                      baseProd,
                      ingredients,
                      businessType,
                      isStarter
                    );
                    const itemUnitSuffix = isRetailCartItem ? baseProd.unit || 'pcs' : 'porsi';

                    return (
                    <motion.div
                      layout
                      initial={{ opacity: 0, x: 8 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, scale: 0.96 }}
                      transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                      key={itemKey}
                      className="bg-[#FAFAFA] border border-[#E5E5E5] p-2.5 rounded-xl space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2.5">
                        <div className="flex items-start gap-2.5 min-w-0 flex-1">
                          <img
                            src={item.image || getProductFallbackImage(item.name, item.category)}
                            alt={item.name}
                            onError={(e) => {
                              e.currentTarget.onerror = null;
                              e.currentTarget.src = getProductFallbackImage(
                                item.name,
                                item.category
                              );
                            }}
                            className="w-9 h-9 rounded-lg object-cover shrink-0 border border-[#E5E5E5]"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="text-[13px] font-bold text-[#141414] leading-snug line-clamp-2">
                              {item.name}
                            </p>
                            <p className="text-[10px] font-mono font-semibold text-[#52525B] mt-0.5 tabular-nums">
                              @ Rp {item.price.toLocaleString('id-ID')}
                              {Number(item.addonTotal || 0) > 0 && (
                                <span className="text-[#B45309] ml-1">
                                  (Add-on +Rp {Number(item.addonTotal).toLocaleString('id-ID')})
                                </span>
                              )}
                            </p>
                            {item.note && (
                              <p className="text-[10px] font-semibold text-[#92400E] bg-[#FEF3C7] border border-[#FDE68A] rounded-md px-2 py-0.5 mt-1 leading-snug">
                                {item.note}
                              </p>
                            )}
                          </div>
                        </div>

                        <span className="font-mono text-xs font-extrabold text-[#141414] shrink-0 tabular-nums pt-0.5">
                          Rp {(item.price * item.qty).toLocaleString('id-ID')}
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-2 border-t border-zinc-200/70">
                        <div className="flex items-center gap-1.5 min-w-0">
                          {!isRetailCartItem && (
                            <button
                              type="button"
                              onClick={() =>
                                handleOpenCustomization(baseProd, baseEval, itemUnitSuffix, item)
                              }
                              className="text-[10px] font-bold inline-flex items-center gap-1 px-2 py-1 rounded-md border bg-white border-[#E5E5E5] text-[#141414] hover:border-[#F59E0B] hover:bg-[#FEF3C7] cursor-pointer transition-colors shrink-0"
                            >
                              <SlidersHorizontal size={10} className="text-[#D97706] shrink-0" />
                              <span>Add-on</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setNoteModalItem(item);
                              setCustomNote(item.note);
                            }}
                            className="text-[10px] font-bold inline-flex items-center gap-1 px-2 py-1 rounded-md border bg-white border-[#E5E5E5] text-[#52525B] hover:text-[#141414] cursor-pointer transition-colors shrink-0"
                          >
                            <MessageSquare size={10} className="shrink-0" />
                            <span>Catatan</span>
                          </button>
                          <button
                            type="button"
                            aria-label={`Hapus ${item.name}`}
                            onClick={() => removeItem(itemKey)}
                            className="text-zinc-400 hover:text-red-600 cursor-pointer p-1 rounded-md hover:bg-red-50 transition-colors"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>

                        <div className="flex items-center gap-1 bg-white border border-[#E5E5E5] rounded-lg p-0.5 shrink-0">
                          <button
                            type="button"
                            aria-label={`Kurangi ${item.name}`}
                            onClick={() => updateQty(itemKey, -1)}
                            className="w-7 h-7 sm:w-8 sm:h-8 flex items-center justify-center bg-[#FAFAFA] hover:bg-zinc-200/70 rounded-md text-[#141414] cursor-pointer active:scale-95 transition-all"
                          >
                            <Minus size={12} />
                          </button>
                          <span className="font-mono text-xs font-extrabold w-6 text-center text-[#141414] tabular-nums">
                            {item.qty}
                          </span>
                          <button
                            type="button"
                            aria-label={`Tambah ${item.name}`}
                            onClick={() => updateQty(itemKey, 1)}
                            className="w-7 h-7 sm:w-8 sm:h-8 flex items-center justify-center bg-[#FAFAFA] hover:bg-zinc-200/70 rounded-md text-[#141414] cursor-pointer active:scale-95 transition-all"
                          >
                            <Plus size={12} />
                          </button>
                        </div>
                      </div>
                    </motion.div>
                    );
                  })
                )}
              </AnimatePresence>
            </div>

            {/* Smart Upselling Strip Ringkas (tidak mengambil ruang daftar pesanan) */}
            {cart.length > 0 && upsellItems.length > 0 && (
              <div className="shrink-0 mx-4 mb-2.5 bg-[#FFFBEB] border border-[#FDE68A] rounded-xl px-3 py-2 space-y-1.5">
                <div className="flex items-center gap-1.5">
                  <TrendingUp size={12} className="text-[#D97706] shrink-0" />
                  <span className="text-[10px] font-extrabold text-[#92400E] uppercase tracking-wider">
                    Tawarkan Tambahan (Margin Tinggi)
                  </span>
                </div>
                <div className="flex items-center gap-1.5 overflow-x-auto hide-scrollbar">
                  {upsellItems.map((u) => (
                    <button
                      key={u.product.id}
                      type="button"
                      onClick={() => addToCart(u.product)}
                      className="shrink-0 bg-white hover:bg-[#141414] hover:text-white border border-[#FDE68A] hover:border-[#141414] rounded-lg px-2.5 py-1.5 text-left flex items-center gap-2 transition-colors cursor-pointer group"
                    >
                      <span className="text-[11px] font-bold text-[#141414] group-hover:text-white truncate max-w-[120px]">
                        {u.product.name}
                      </span>
                      <span className="font-mono text-[10px] font-extrabold text-[#B45309] group-hover:text-[#F59E0B] tabular-nums">
                        +Rp {Number(u.sellingPrice || 0).toLocaleString('id-ID')}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Footer Checkout Fixed Bottom (Selalu Terlihat Penuh di iPad/Tablet Tanpa Terpotong) */}
            <div className="shrink-0 border-t border-[#E5E5E5] bg-[#FAFAFA] px-3.5 sm:px-4 pt-2.5 pb-[max(0.75rem,env(safe-area-inset-bottom))] space-y-2">
              {/* Kanal Order & Nomor Meja Ringkas */}
              {!isStarter && (
                <div className="space-y-1.5">
                  <div
                    className={`grid gap-1 ${
                      availableChannels.length === 1
                        ? 'grid-cols-1'
                        : availableChannels.length === 2
                        ? 'grid-cols-2'
                        : 'grid-cols-3'
                    }`}
                  >
                    {availableChannels.map((ch) => (
                      <button
                        key={ch.id}
                        type="button"
                        onClick={() => setOrderChannel(ch.id)}
                        className={`min-h-[34px] py-1 px-2 rounded-lg text-[11px] font-bold border cursor-pointer transition-colors ${
                          effectiveOrderChannel === ch.id
                            ? 'bg-[#141414] text-[#F59E0B] border-[#141414]'
                            : 'bg-white text-[#52525B] border-[#E5E5E5] hover:text-[#141414]'
                        }`}
                      >
                        {ch.label}
                      </button>
                    ))}
                  </div>

                  {/* Quick Table Picker 1-Baris Horizontal Scrollable */}
                  {effectiveOrderChannel === 'dine_in' &&
                    !isRetailBusiness &&
                    !isTakeAwayOnlyFnb &&
                    tables.length > 0 && (
                      <div className="flex items-center gap-1.5">
                        <div className="flex items-center gap-1 overflow-x-auto hide-scrollbar flex-1 py-0.5">
                          {tables.map((tbl) => {
                            const isPicked =
                              String(tableLabel || '').trim().toLowerCase() ===
                              String(tbl.name || '').trim().toLowerCase();
                            const stMeta =
                              TABLE_STATUS_META[tbl.status] || TABLE_STATUS_META.available;
                            return (
                              <button
                                key={tbl.id}
                                type="button"
                                onClick={() => setTableLabel(tbl.name)}
                                title={`${tbl.name} (${tbl.capacity} kursi • ${stMeta.label})`}
                                className={`shrink-0 px-2 py-1 rounded-lg border text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer transition-colors tabular-nums ${
                                  isPicked
                                    ? 'bg-[#FEF3C7] border-[#F59E0B] text-[#141414]'
                                    : 'bg-white border-[#E5E5E5] text-[#52525B] hover:border-zinc-300 hover:text-[#141414]'
                                }`}
                              >
                                <span
                                  className={`w-1.5 h-1.5 rounded-full shrink-0 ${stMeta.dotClass}`}
                                />
                                <span>{tbl.name}</span>
                              </button>
                            );
                          })}
                        </div>
                        {onOpenTableMap && (
                          <button
                            type="button"
                            onClick={() => {
                              setIsMobileCartOpen(false);
                              onOpenTableMap();
                            }}
                            className="shrink-0 text-[10px] font-extrabold text-[#B45309] hover:text-[#141414] px-1.5 py-1 cursor-pointer transition-colors"
                          >
                            Denah →
                          </button>
                        )}
                      </div>
                    )}

                  <input
                    type="text"
                    placeholder={
                      isRetailBusiness
                        ? 'Nama Pembeli / No. Antrean (Opsional)'
                        : isTakeAwayOnlyFnb
                        ? 'Nama Pelanggan / No. Antrean (Opsional)'
                        : 'No. Meja / Nama Pelanggan (Opsional)'
                    }
                    value={tableLabel}
                    onChange={(e) => setTableLabel(e.target.value)}
                    className="w-full bg-white border border-[#E5E5E5] rounded-lg px-2.5 py-1.5 text-xs font-semibold text-[#141414] focus:outline-none focus:border-[#F59E0B]"
                  />
                </div>
              )}

              {/* Metode Pembayaran Ringkas 1 Baris */}
              {!isPayLaterMode && (
                <div className="grid grid-cols-3 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('qris')}
                    className={`min-h-[34px] py-1.5 px-2 rounded-lg text-[11px] font-bold border transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                      paymentMethod === 'qris'
                        ? 'bg-[#FEF3C7] border-[#F59E0B] text-[#B45309]'
                        : 'bg-white border-[#E5E5E5] text-[#52525B] hover:text-[#141414]'
                    }`}
                  >
                    <QrCode size={13} /> QRIS
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('cash')}
                    className={`min-h-[34px] py-1.5 px-2 rounded-lg text-[11px] font-bold border transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                      paymentMethod === 'cash'
                        ? 'bg-[#FEF3C7] border-[#F59E0B] text-[#B45309]'
                        : 'bg-white border-[#E5E5E5] text-[#52525B] hover:text-[#141414]'
                    }`}
                  >
                    <Wallet size={13} /> Tunai
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('card')}
                    className={`min-h-[34px] py-1.5 px-2 rounded-lg text-[11px] font-bold border transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                      paymentMethod === 'card'
                        ? 'bg-[#FEF3C7] border-[#F59E0B] text-[#B45309]'
                        : 'bg-white border-[#E5E5E5] text-[#52525B] hover:text-[#141414]'
                    }`}
                  >
                    <CreditCard size={13} /> Kartu
                  </button>
                </div>
              )}

              {/* Ringkasan Total & Tombol Bayar Utama */}
              <div className="pt-2 border-t border-[#E5E5E5] space-y-2">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-xs font-bold text-[#52525B]">Total Pembayaran</span>
                  <span className="font-mono text-lg sm:text-xl text-[#141414] font-extrabold tabular-nums">
                    Rp {totalPrice.toLocaleString('id-ID')}
                  </span>
                </div>

                <AnimatePresence>
                  {successMsg && (
                    <motion.div
                      initial={{ opacity: 0, y: -4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.2 }}
                      className="bg-emerald-50 border border-emerald-200 text-emerald-800 px-3 py-2 rounded-lg text-[11px] font-bold text-center flex items-center justify-center gap-1.5"
                    >
                      <CheckCircle2 size={14} className="text-emerald-600 shrink-0" />
                      <span>
                        {isStarter
                          ? 'Transaksi Berhasil • Kuota berkurang'
                          : 'Transaksi Sukses • Stok terpotong'}
                      </span>
                    </motion.div>
                  )}
                </AnimatePresence>

                <button
                  type="button"
                  onClick={handleProcessPayment}
                  disabled={cart.length === 0 || isSubmittingCheckout}
                  className="w-full min-h-[44px] bg-[#F59E0B] hover:bg-[#D97706] disabled:opacity-40 disabled:cursor-not-allowed text-[#141414] font-extrabold py-3 rounded-xl text-xs shadow-sm cursor-pointer transition-all active:scale-[0.99] tabular-nums"
                >
                  {isPayLaterMode
                    ? isRetailBusiness
                      ? 'Simpan Tagihan'
                      : 'Simpan Pesanan (Bayar Nanti)'
                    : cart.length > 0
                    ? `Proses Pembayaran • Rp ${totalPrice.toLocaleString('id-ID')}`
                    : 'Proses Pembayaran'}
                </button>
              </div>
            </div>
          </aside>
        </div>
      )}

      {/* Mobile Floating Cart Trigger (hanya HP < md; di Tablet & Desktop keranjang sudah fix di kanan) */}
      {posView === 'catalog' && cart.length > 0 && !isMobileCartOpen && (
        <div className="md:hidden fixed bottom-[max(1rem,env(safe-area-inset-bottom))] inset-x-4 z-30">
          <button
            type="button"
            onClick={() => setIsMobileCartOpen(true)}
            className="w-full bg-[#141414] text-white border border-zinc-800 rounded-2xl px-4 py-3.5 shadow-xl flex items-center justify-between gap-3 cursor-pointer active:scale-[0.99] transition-transform"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-[#F59E0B] text-[#141414] flex items-center justify-center font-extrabold text-xs font-mono tabular-nums shrink-0">
                {totalCartItems}
              </div>
              <span className="text-xs font-bold truncate">Lihat Keranjang &amp; Bayar</span>
            </div>
            <span className="font-mono text-sm font-extrabold text-[#F59E0B] tabular-nums shrink-0">
              Rp {totalPrice.toLocaleString('id-ID')}
            </span>
          </button>
        </div>
      )}

      {/* MODAL KUSTOMISASI & ADD-ON MENU (Less Sugar, Less Ice, Topping, Level Pedas) */}
      <MenuCustomizationModal
        isOpen={Boolean(customizingTarget)}
        product={customizingTarget?.product || null}
        editingCartItem={customizingTarget?.editingCartItem || null}
        maxAddableQty={customizingTarget?.maxAddableQty || 99}
        unitSuffix={customizingTarget?.unitSuffix || 'porsi'}
        addonConfig={addonConfig}
        onClose={() => setCustomizingTarget(null)}
        onConfirm={(payload) => {
          const ok = addToCart(payload.product, payload);
          if (ok) {
            setCustomizingTarget(null);
          }
        }}
      />

      {/* MODAL CATATAN DAPUR */}
      <AnimatePresence>
        {noteModalItem && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setNoteModalItem(null)} className="absolute inset-0 bg-zinc-950/40 cursor-pointer"></motion.div>
            <motion.div initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.96 }} transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }} className="relative w-full max-w-md bg-white rounded-2xl p-6 shadow-xl border border-zinc-200 space-y-4">
              <div className="flex justify-between items-center">
                <h4 className="font-bold text-[#141414] text-base flex items-center gap-2">
                  <MessageSquare size={18} className="text-[#D97706]" /> {isRetailBusiness ? 'Catatan Barang / Pembeli' : 'Catatan Dapur'}
                </h4>
                <span className="font-mono text-[11px] font-bold bg-[#FEF3C7] text-[#B45309] px-3 py-1 rounded-full border border-[#FDE68A]">{noteModalItem.name}</span>
              </div>
              <textarea 
                placeholder={isRetailBusiness ? 'Contoh: Bungkus terpisah, titip ambil sore...' : 'Contoh: Kurang manis, tanpa es batu...'} 
                value={customNote} 
                onChange={(e) => setCustomNote(e.target.value)} 
                rows={3} 
                className="w-full bg-[#FAFAFA] border border-zinc-200 rounded-xl p-3.5 text-xs font-medium text-[#141414] focus:outline-none focus:bg-white focus:border-[#F59E0B] focus:ring-2 focus:ring-[#F59E0B]/20 resize-none transition-all" 
              />
              <div className="flex justify-end gap-2.5 pt-1">
                <button onClick={() => setNoteModalItem(null)} className="px-4 py-2 text-xs font-bold text-[#52525B] hover:bg-zinc-100 rounded-lg cursor-pointer">Batal</button>
                <button onClick={saveNote} className="px-5 py-2 bg-[#F59E0B] hover:bg-[#D97706] text-[#141414] text-xs font-extrabold rounded-lg shadow-sm cursor-pointer transition-colors">Simpan Catatan</button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* MODAL ALERT STOK TIDAK CUKUP */}
      <AnimatePresence>
        {stockAlertModal.isOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setStockAlertModal({ ...stockAlertModal, isOpen: false })}
              className="absolute inset-0 bg-[#141414]/40 backdrop-blur-[4px] cursor-pointer"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.94, y: 14 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              transition={{ type: 'spring', stiffness: 420, damping: 30, mass: 0.85 }}
              className="relative w-full max-w-[420px] bg-white rounded-3xl border border-[#E5E5E5] shadow-[0_24px_64px_-16px_rgba(20,20,20,0.22)] overflow-hidden"
            >
              <div className="h-1.5 w-full bg-red-600" />
              <div className="px-6 pt-5 pb-3 flex items-center justify-between gap-3">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border font-mono text-[10px] font-bold uppercase tracking-wider bg-red-50 text-red-700 border-red-200">
                  <span className="w-1.5 h-1.5 rounded-full bg-red-600" />
                  Validasi Stok
                </span>
                <button
                  type="button"
                  onClick={() => setStockAlertModal({ ...stockAlertModal, isOpen: false })}
                  aria-label="Tutup peringatan stok"
                  className="w-8 h-8 rounded-full bg-[#FAFAFA] hover:bg-zinc-200/70 border border-[#E5E5E5] text-zinc-500 hover:text-[#141414] flex items-center justify-center transition-colors cursor-pointer"
                >
                  <X size={15} />
                </button>
              </div>
              <div className="px-6 pt-2 pb-5 flex items-start gap-4">
                <div className="w-12 h-12 rounded-2xl bg-red-50 text-red-600 border border-red-200 ring-4 ring-red-50/80 flex items-center justify-center shrink-0">
                  <ShieldAlert size={22} />
                </div>
                <div className="min-w-0 pt-0.5">
                  <h3 className="text-[17px] font-extrabold text-[#141414] tracking-tight leading-snug">
                    {stockAlertModal.title}
                  </h3>
                  <p className="text-[13px] text-[#52525B] font-medium leading-relaxed mt-1.5">
                    {stockAlertModal.message}
                  </p>
                  {Array.isArray(stockAlertModal.missingIngredients) &&
                    stockAlertModal.missingIngredients.length > 0 && (
                      <div className="mt-3 space-y-1.5">
                        <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-red-700">
                          Rincian Bahan Habis / Kurang:
                        </p>
                        <div className="space-y-1.5">
                          {stockAlertModal.missingIngredients.map((ing, idx) => (
                            <div
                              key={`${ing.name}-${idx}`}
                              className="bg-red-50 border border-red-200 rounded-xl px-3 py-2 flex items-center justify-between gap-2 text-xs"
                            >
                              <span className="font-bold text-red-900 truncate">{ing.name}</span>
                              <span className="font-mono text-[10px] font-bold text-red-700 shrink-0 tabular-nums">
                                {ing.reason === 'tidak_terdaftar'
                                  ? 'Belum ada di gudang'
                                  : `Sisa ${ing.stock} ${ing.unit}${
                                      ing.neededQty > 0
                                        ? ` • Butuh ${ing.neededQty} ${ing.neededUnit}`
                                        : ''
                                    }`}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                </div>
              </div>
              <div className="px-6 py-4 bg-[#FAFAFA] border-t border-[#E5E5E5] flex items-center justify-end">
                <button
                  type="button"
                  onClick={() => setStockAlertModal({ ...stockAlertModal, isOpen: false })}
                  className="w-full sm:w-auto px-6 py-2.5 bg-[#F59E0B] hover:bg-[#D97706] text-[#141414] font-extrabold rounded-xl text-xs cursor-pointer shadow-sm active:scale-[0.98] transition-all"
                >
                  Mengerti
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* MODAL KEMBALIAN TUNAI DENGAN QUICK SHORTCUT BUTTONS */}
      <AnimatePresence>
        {cashModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="absolute inset-0 bg-zinc-950/40 cursor-pointer" onClick={() => setCashModalOpen(false)}></motion.div>
            <motion.div initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.96 }} transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }} className="relative w-full max-w-sm bg-white rounded-2xl p-6 shadow-xl border border-zinc-200 space-y-4">
              <div className="text-center space-y-1">
                <h3 className="font-bold text-[#141414] text-base">Pembayaran Tunai</h3>
                <p className="text-xs text-[#52525B] font-medium">Total Tagihan: <span className="font-mono font-extrabold text-[#D97706] tabular-nums">Rp {activeBillAmount.toLocaleString('id-ID')}</span></p>
              </div>
              
              <div className="space-y-2">
                <label className="text-[11px] font-bold text-[#52525B]">Nominal Uang Diterima (Rp)</label>
                <input 
                  type="number" 
                  autoFocus
                  placeholder="Masukkan nominal uang" 
                  value={cashReceived} 
                  onChange={(e) => setCashReceived(e.target.value)} 
                  className="w-full bg-[#FAFAFA] border border-zinc-200 rounded-xl p-3 text-base font-bold focus:outline-none focus:bg-white focus:border-[#F59E0B] focus:ring-2 focus:ring-[#F59E0B]/20 transition-all text-center font-mono text-[#141414]"
                />

                {/* Tombol Cepat Nominal Uang (Quick Cash Buttons untuk Kemudahan Kasir) */}
                <div className="grid grid-cols-3 gap-1.5 pt-1">
                  <button
                    type="button"
                    onClick={() => setCashReceived(String(activeBillAmount))}
                    className="py-1.5 px-2 bg-[#FAFAFA] hover:bg-zinc-100 border border-zinc-200 text-[#141414] text-[11px] font-bold rounded-lg transition-colors cursor-pointer"
                  >
                    Uang Pas
                  </button>
                  {[50000, 100000].map(amt => (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => setCashReceived(String(amt))}
                      className="py-1.5 px-2 bg-[#FAFAFA] hover:bg-zinc-100 border border-zinc-200 text-[#141414] text-[11px] font-bold rounded-lg transition-colors cursor-pointer"
                    >
                      {amt >= 1000000 ? `${amt / 1000000}jt` : `${amt / 1000}rb`}
                    </button>
                  ))}
                </div>
              </div>

              {Number(cashReceived) >= activeBillAmount && (
                <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3 text-center space-y-0.5">
                  <p className="font-mono text-[10px] font-bold uppercase text-emerald-700 tracking-wider">Kembalian</p>
                  <p className="font-mono text-lg text-emerald-700 font-extrabold">Rp {(Number(cashReceived) - activeBillAmount).toLocaleString('id-ID')}</p>
                </div>
              )}

              <div className="flex justify-end gap-2.5 pt-2">
                <button onClick={() => setCashModalOpen(false)} className="w-full px-4 py-2.5 text-xs font-bold text-[#52525B] hover:bg-zinc-100 rounded-xl cursor-pointer transition-colors">Batal</button>
                <button
                  type="button"
                  onClick={() => finalizeCheckout(Number(cashReceived), 'cash')}
                  disabled={isSubmittingCheckout || !cashReceived || Number(cashReceived) < activeBillAmount}
                  className="w-full bg-[#F59E0B] hover:bg-[#D97706] disabled:opacity-40 disabled:cursor-not-allowed text-[#141414] text-xs font-extrabold rounded-xl shadow-sm cursor-pointer transition-all"
                >
                  {isSubmittingCheckout ? 'Memproses...' : 'Selesaikan Transaksi'}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* MODAL STRUK (RECEIPT) — DIOPTIMALKAN UNTUK THERMAL 58MM (EPPOS RPP02N-CE42 / POS-58) */}
      <AnimatePresence>
        {receiptData && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => {
                setReceiptData(null);
                setPrintStatusMsg(null);
                setShowPos58Guide(false);
              }}
              className="absolute inset-0 bg-zinc-900/60 backdrop-blur-sm cursor-pointer"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 15 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 15 }}
              transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
              className="relative w-full max-w-[360px] bg-white rounded-[1.75rem] shadow-2xl border border-zinc-200 overflow-hidden flex flex-col max-h-[92vh]"
            >
              {/* Bar Info Format 58mm */}
              <div className="px-4 py-2.5 bg-[#141414] text-white flex items-center justify-between gap-2 shrink-0">
                <div className="flex items-center gap-2 min-w-0">
                  <Printer size={14} className="text-[#F59E0B] shrink-0" />
                  <span className="text-[11px] font-mono font-bold tracking-tight truncate">
                    Struk Thermal 58mm • POS-58
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowPos58Guide((v) => !v)}
                  className="text-[10px] font-bold text-[#F59E0B] hover:underline inline-flex items-center gap-1 cursor-pointer shrink-0"
                  title="Panduan setting printer EPPOS RPP02N-CE42"
                >
                  <HelpCircle size={12} /> Tips POS-58
                </button>
              </div>

              {/* Pratinjau Struk Thermal 58mm (Proporsi nyata 48mm printable / 32 kolom) */}
              <div className="p-4 bg-[#F4F4F5] overflow-y-auto no-scrollbar flex flex-col items-center gap-3">
                <div
                  id="receipt-content"
                  className="w-full max-w-[260px] bg-white text-black font-mono px-4 py-5 rounded-xl border border-zinc-200 shadow-sm"
                >
                  <div className="text-center border-b border-dashed border-black pb-3 mb-3 space-y-0.5">
                    <h2 className="font-black text-lg text-black tracking-wide leading-tight">
                      STOCKO.
                    </h2>
                    <p className="text-[10px] text-zinc-800 font-semibold leading-snug">
                      {receiptData.outlet || 'Sistem Kasir Pintar UMKM'}
                    </p>
                    <p className="text-[10px] text-zinc-700 tabular-nums">{receiptData.date}</p>
                    <p className="text-[10px] text-black font-bold pt-1">
                      Kasir: {receiptData.cashierName || currentOperator?.name || 'Kasir Aktif'}
                    </p>
                    {(receiptData.orderNumber || receiptData.orderChannelLabel) && (
                      <p className="text-[10px] text-zinc-800 font-semibold">
                        {receiptData.orderNumber ? `${receiptData.orderNumber} • ` : ''}
                        {receiptData.orderChannelLabel || 'Dine-In'}
                      </p>
                    )}
                  </div>

                  <div className="space-y-2.5 mb-3">
                    {receiptData.cart.map((item, idx) => (
                      <div key={idx} className="text-[11px] leading-snug">
                        <p className="font-bold text-black break-words">{item.name}</p>
                        {item.note && (
                          <p className="text-[9.5px] text-zinc-700 italic mt-0.5 break-words">
                            * {item.note}
                          </p>
                        )}
                        <div className="flex justify-between items-baseline text-[10.5px] text-zinc-900 mt-0.5 tabular-nums">
                          <span>
                            {item.qty} x {Number(item.price || 0).toLocaleString('id-ID')}
                          </span>
                          <span className="font-bold">
                            {(Number(item.qty || 1) * Number(item.price || 0)).toLocaleString('id-ID')}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="border-t border-dashed border-black pt-2.5 space-y-1 text-[11px] tabular-nums">
                    <div className="flex justify-between font-black text-black text-[13px]">
                      <span>TOTAL</span>
                      <span>Rp {Number(receiptData.total || 0).toLocaleString('id-ID')}</span>
                    </div>
                    <div className="flex justify-between text-zinc-900 font-semibold">
                      <span>{normalizePaymentMethodLabel(receiptData.paymentMethod)}</span>
                      <span>Rp {Number(receiptData.received || 0).toLocaleString('id-ID')}</span>
                    </div>
                    {receiptData.paymentMethod === 'cash' && (
                      <div className="flex justify-between text-zinc-900 font-semibold">
                        <span>Kembalian</span>
                        <span>Rp {Number(receiptData.change || 0).toLocaleString('id-ID')}</span>
                      </div>
                    )}
                  </div>

                  <div className="text-center mt-4 pt-3 border-t border-dashed border-black space-y-0.5">
                    <p className="text-[11px] font-extrabold text-black">Terima Kasih</p>
                    <p className="text-[9.5px] text-zinc-700">Selamat menikmati!</p>
                  </div>
                </div>

                {/* Panel Tips Setting EPPOS RPP02N-CE42 (POS-58) */}
                {showPos58Guide && (
                  <div className="w-full bg-amber-50 border border-amber-200 rounded-xl p-3 text-[11px] text-amber-950 space-y-1.5 leading-relaxed">
                    <p className="font-extrabold text-amber-900">
                      Panduan Cepat EPPOS RPP02N-CE42 (POS-58):
                    </p>
                    <ul className="list-disc pl-4 space-y-0.5 text-[10.5px]">
                      <li>
                        <strong>Cetak Struk Thermal (Rekomendasi):</strong> Pastikan printer
                        menyala &amp; sudah ter-pair di Bluetooth, klik{' '}
                        <strong>Cetak Struk Thermal</strong> lalu pilih{' '}
                        <code className="font-mono font-bold">RPP02N-CE42 - Paired</code> (atau
                        port USB/COM aktif) → <strong>Connect</strong>. Struk langsung keluar rapi
                        58mm!
                      </li>
                      <li>
                        <strong>Cetak via Browser / PDF (58mm):</strong> Alternatif lewat dialog
                        print Windows/PDF — pilih <code className="font-mono font-bold">POS-58</code>,
                        set <strong>Paper size: 58×210mm</strong>, <strong>Margins: None</strong>,
                        dan <strong>Scale: Default</strong>.
                      </li>
                    </ul>
                  </div>
                )}

                {printStatusMsg && (
                  <div
                    className={`w-full rounded-xl px-3 py-2 text-[11px] font-bold border ${
                      printStatusMsg.type === 'success'
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                        : 'bg-red-50 border-red-200 text-red-700'
                    }`}
                  >
                    {printStatusMsg.text}
                  </div>
                )}
              </div>

              {/* Aksi Cetak (Utama: Direct ESC/POS Thermal RPP02N • Sekunder: Browser/PDF 58mm) */}
              <div className="p-3.5 bg-white border-t border-zinc-200 space-y-2 shrink-0">
                <div className="flex gap-2">
                  {isDirectSerialSupported() ? (
                    <button
                      type="button"
                      disabled={isDirectPrinting}
                      onClick={async () => {
                        setIsDirectPrinting(true);
                        setPrintStatusMsg(null);
                        try {
                          await printEscPosViaSerial({
                            ...receiptData,
                            cashierName:
                              receiptData.cashierName || currentOperator?.name || 'Kasir Aktif'
                          });
                          setPrintStatusMsg({
                            type: 'success',
                            text: 'Struk thermal 58mm berhasil dicetak ke EPPOS RPP02N.'
                          });
                        } catch (err) {
                          if (err?.name !== 'NotFoundError') {
                            setPrintStatusMsg({
                              type: 'error',
                              text: err?.message || 'Gagal mencetak ke printer thermal.'
                            });
                          }
                        } finally {
                          setIsDirectPrinting(false);
                        }
                      }}
                      className="flex-1 bg-[#141414] hover:bg-zinc-800 text-[#F59E0B] text-xs font-extrabold py-3 px-3 rounded-xl shadow-sm inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60"
                      title="Cetak langsung ESC/POS 58mm ke EPPOS RPP02N-CE42 (Bluetooth / USB)"
                    >
                      <Printer size={14} />
                      {isDirectPrinting ? 'Mencetak...' : 'Cetak Struk Thermal'}
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={isDirectPrinting}
                      onClick={async () => {
                        setPrintStatusMsg(null);
                        await printThermalReceipt58mm({
                          ...receiptData,
                          cashierName:
                            receiptData.cashierName || currentOperator?.name || 'Kasir Aktif'
                        });
                      }}
                      className="flex-1 bg-[#141414] hover:bg-zinc-800 text-[#F59E0B] text-xs font-extrabold py-3 px-3 rounded-xl shadow-sm inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60"
                    >
                      <Printer size={14} /> Cetak Struk (58mm)
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      setReceiptData(null);
                      setPrintStatusMsg(null);
                      setShowPos58Guide(false);
                    }}
                    className="px-5 bg-[#F59E0B] hover:bg-[#D97706] text-[#141414] text-xs font-extrabold py-3 rounded-xl shadow-sm cursor-pointer transition-colors"
                  >
                    Selesai
                  </button>
                </div>

                {isDirectSerialSupported() && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={isDirectPrinting}
                      onClick={async () => {
                        setPrintStatusMsg(null);
                        await printThermalReceipt58mm({
                          ...receiptData,
                          cashierName:
                            receiptData.cashierName || currentOperator?.name || 'Kasir Aktif'
                        });
                      }}
                      className="flex-1 bg-zinc-50 hover:bg-zinc-100 border border-zinc-200 text-zinc-700 text-[11px] font-bold py-2 px-3 rounded-xl inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
                      title="Alternatif cetak lewat dialog Print Browser / Simpan PDF 58mm"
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
                            type: 'success',
                            text: 'Koneksi printer direset. Klik "Cetak Struk Thermal" untuk memilih port lain.'
                          });
                        }}
                        className="px-2.5 py-2 rounded-xl border border-zinc-200 bg-white hover:bg-zinc-50 text-[10.5px] font-bold text-zinc-600 cursor-pointer shrink-0 transition-colors"
                        title="Pilih ulang perangkat / port printer thermal"
                      >
                        Ganti Port
                      </button>
                    )}
                  </div>
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* MODAL PENGATURAN ALUR TOKO & DAPUR */}
      <MerchantWorkflowModal
        key={workflowModalOpen ? 'wf-open' : 'wf-closed'}
        isOpen={workflowModalOpen}
        onClose={() => setWorkflowModalOpen(false)}
        settings={merchantSettings}
        onSave={(next) => {
          onSaveMerchantSettings?.(next);
          if (next?.defaultOrderChannel) setOrderChannel(next.defaultOrderChannel);
        }}
      />

      {/* MODAL AUTENTIKASI SHIFT KASIR */}
      <CashierShiftModal
        key={shiftModalOpen ? 'shift-open' : 'shift-closed'}
        isOpen={shiftModalOpen}
        onClose={() => setShiftModalOpen(false)}
        currentOperator={currentOperator}
        onVerifyShift={(op) => onUpdateOperatorShift?.(op)}
      />

      {/* MODAL NOTA CORET / REVISI ITEM */}
      {modifyingOrder && (
        <OrderModificationModal
          key={`${modifyingOrder.id}-${modifyingOrder.kitchenStatus}`}
          order={modifyingOrder}
          products={products}
          ingredients={ingredients}
          businessType={businessType}
          onClose={() => setModifyingOrder(null)}
          onConfirm={(payload) => {
            onModifyOrder?.(payload);
            setModifyingOrder(null);
          }}
        />
      )}

      {/* MODAL PEMBATALAN ORDER (KONDISI A VS KONDISI B) */}
      {cancellingOrder && (
        <OrderCancelModal
          key={`${cancellingOrder.id}-${cancellingOrder.kitchenStatus}`}
          order={cancellingOrder}
          ingredients={ingredients}
          businessType={businessType}
          onClose={() => setCancellingOrder(null)}
          onConfirm={(payload) => {
            onCancelOrder?.(payload);
            setCancellingOrder(null);
          }}
        />
      )}

      {/* MODAL BAYAR OPEN BILL (3 TAB: TUNAI / QRIS / KARTU EDC + KONFIRMASI EKSPLISIT) */}
      <SettleBillModal
        order={settlingBillOrder}
        onClose={() => setSettlingBillOrder(null)}
        onConfirm={handleConfirmSettleOpenBill}
      />

      {/* NOTIFIKASI LIVE PESANAN BARU DARI MEJA (QR SELF-ORDER) */}
      <AnimatePresence>
        {!isStarter && unreadSelfOrders.length > 0 && (() => {
          const latestOrder = unreadSelfOrders[0];
          const extraCount = unreadSelfOrders.length - 1;
          const previewItems = Array.isArray(latestOrder?.items) ? latestOrder.items : [];
          return (
            <motion.div
              key={latestOrder.id}
              initial={{ opacity: 0, y: -14, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -10, scale: 0.97 }}
              transition={{ duration: 0.2, ease: 'easeOut' }}
              role="status"
              aria-live="polite"
              className="fixed top-[72px] lg:top-4 right-3 sm:right-5 left-3 sm:left-auto sm:w-[376px] z-[55] bg-white border-2 border-[#F59E0B] rounded-2xl shadow-xl overflow-hidden"
            >
              <div className="bg-[#FFFBEB] border-b border-[#FDE68A] px-4 py-2.5 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="relative flex h-2.5 w-2.5 shrink-0">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#F59E0B] opacity-75" />
                    <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-[#D97706]" />
                  </span>
                  <BellRing size={14} className="text-[#B45309] shrink-0" />
                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#92400E] truncate">
                    Pesanan Baru dari Meja
                  </span>
                  {extraCount > 0 && (
                    <span className="font-mono text-[10px] font-extrabold bg-[#F59E0B] text-[#141414] px-1.5 py-0.5 rounded-md tabular-nums shrink-0">
                      +{extraCount} lagi
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => onDismissSelfOrderAlert?.(latestOrder.id)}
                  aria-label="Tutup notifikasi pesanan baru"
                  className="w-6 h-6 rounded-lg hover:bg-[#FDE68A]/70 text-[#92400E] flex items-center justify-center cursor-pointer transition-colors shrink-0"
                >
                  <X size={14} />
                </button>
              </div>

              <div className="p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-extrabold text-[#141414] leading-snug truncate">
                      {latestOrder.tableNumber || 'Meja QR'}
                      {latestOrder.customerName ? ` • ${latestOrder.customerName}` : ''}
                    </p>
                    <p className="font-mono text-[11px] font-semibold text-[#52525B] mt-0.5">
                      {latestOrder.orderNumber} •{' '}
                      {latestOrder.paymentStatus === 'paid' ? 'Sudah Bayar (QRIS)' : 'Open Bill'}
                    </p>
                  </div>
                  <span className="font-mono text-sm font-extrabold text-[#141414] tabular-nums shrink-0">
                    Rp {Number(latestOrder.totalAmount || 0).toLocaleString('id-ID')}
                  </span>
                </div>

                {previewItems.length > 0 && (
                  <div className="bg-[#FAFAFA] border border-[#E5E5E5] rounded-xl px-3 py-2 space-y-1">
                    {previewItems.slice(0, 2).map((item, idx) => (
                      <div key={idx} className="text-xs leading-snug">
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="truncate text-[#141414] font-semibold">
                            <span className="font-mono font-extrabold text-[#B45309] mr-1 tabular-nums">
                              {item.qty}x
                            </span>
                            {item.name}
                          </span>
                        </div>
                        {item.note && (
                          <p className="text-[10px] text-[#92400E] truncate pl-5">{item.note}</p>
                        )}
                      </div>
                    ))}
                    {previewItems.length > 2 && (
                      <p className="text-[10px] font-semibold text-[#52525B]">
                        +{previewItems.length - 2} menu lainnya
                      </p>
                    )}
                  </div>
                )}

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setIsMobileCartOpen(false);
                      if (posView !== 'kitchen') {
                        setPosView('kitchen');
                      }
                      onClearUnreadSelfOrders?.();
                    }}
                    className="flex-1 h-9 px-3 rounded-xl bg-[#F59E0B] hover:bg-[#D97706] text-[#141414] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <span>{posView === 'kitchen' ? 'Tandai Sudah Dilihat' : 'Lihat di Bill & Nota'}</span>
                    {posView !== 'kitchen' && <ArrowRight size={13} />}
                  </button>
                </div>
              </div>
            </motion.div>
          );
        })()}
      </AnimatePresence>

      {/* MODAL HUBUNGKAN LAYAR PELANGGAN (DUAL-SCREEN POS) */}
      <CustomerDisplayConnectModal
        isOpen={cfdModalOpen}
        onClose={() => setCfdModalOpen(false)}
        pairCode={cfdPairCode}
        displayUrl={cfdDisplayUrl}
        isDisplayConnected={isCfdConnected}
        onOpenWindow={handleOpenCustomerDisplayWindow}
        onRotateCode={() => {
          const next = rotateCfdPairCode(cfdScopeKey);
          setCfdPairCode(next);
          setIsCfdConnected(false);
        }}
      />

      {/* MODAL GANTI METODE PEMBAYARAN & REKONSILIASI */}
      <ChangePaymentMethodModal
        isOpen={Boolean(changingPaymentOrder)}
        onClose={() => setChangingPaymentOrder(null)}
        targetLabel={
          changingPaymentOrder
            ? `${changingPaymentOrder.orderNumber} • ${changingPaymentOrder.tableNumber || 'Kasir'}`
            : 'Pesanan'
        }
        currentMethod={changingPaymentOrder?.paymentMethod || 'cash'}
        amount={changingPaymentOrder?.totalAmount || 0}
        operatorName={currentOperator?.name || 'Kasir Aktif'}
        onConfirm={async ({ toMethod, reason }) => {
          if (!changingPaymentOrder || !onChangePaymentMethod) return;
          await onChangePaymentMethod({
            order: changingPaymentOrder,
            toMethod,
            reason
          });
        }}
      />
    </div>
  );
}
