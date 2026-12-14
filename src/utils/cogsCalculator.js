import { convertToStandardBase, calculateDeductionInStorageUnit } from './stockValidator.js';

/**
 * Ekstrak nama bersih bahan baku tanpa suffix kategori ("Nama | Kategori").
 */
export function cleanIngredientName(name) {
  return String(name || '').split(' | ')[0].trim();
}

/**
 * Mencari bahan baku di daftar inventori berdasarkan item resep BOM.
 */
export function findMatchingIngredient(recipeItem, ingredients = []) {
  const target = cleanIngredientName(recipeItem?.name).toLowerCase();
  if (!target) return null;
  return (
    ingredients.find((ing) => cleanIngredientName(ing.name).toLowerCase() === target) ||
    ingredients.find((ing) => (ing.name || '').toLowerCase().includes(target)) ||
    null
  );
}

/**
 * Ambil harga aktif bahan baku (memprioritaskan currentMarketPrice lalu fallback ke unitPrice).
 */
export function resolveIngredientMarketPrice(ingredient) {
  if (!ingredient) return 0;
  return Math.max(
    0,
    Number(
      ingredient.currentMarketPrice ??
        ingredient.current_market_price ??
        ingredient.unitPrice ??
        ingredient.unit_price ??
        0
    ) || 0
  );
}

/**
 * Ambil harga beli awal bahan baku (fallback ke harga aktif jika belum diset terpisah).
 */
export function resolveIngredientInitialPrice(ingredient) {
  if (!ingredient) return 0;
  const rawInitial = Number(
    ingredient.initialPurchasePrice ?? ingredient.initial_purchase_price ?? 0
  );
  if (rawInitial > 0) return rawInitial;
  return resolveIngredientMarketPrice(ingredient);
}

/**
 * Bandingkan Harga Beli Awal vs Harga Pasar Terbaru untuk indikator owner di tabel/modal.
 */
export function computeIngredientPriceComparison(ingredient, overrideMarketPrice = null) {
  const initialPrice = resolveIngredientInitialPrice(ingredient);
  const marketPrice =
    overrideMarketPrice !== null
      ? Math.max(0, Number(overrideMarketPrice) || 0)
      : resolveIngredientMarketPrice(ingredient);
  const diffAmount = Math.round(marketPrice - initialPrice);
  const diffPct =
    initialPrice > 0
      ? Number((((marketPrice - initialPrice) / initialPrice) * 100).toFixed(1))
      : marketPrice > 0
      ? 100
      : 0;

  let trend = 'flat';
  if (diffAmount > 0) trend = 'up';
  else if (diffAmount < 0) trend = 'down';

  const absPctLabel = Math.abs(diffPct).toLocaleString('id-ID', {
    maximumFractionDigits: 1
  });

  let formattedDiff = 'Sama dengan awal';
  if (diffAmount > 0) {
    formattedDiff = `+Rp ${diffAmount.toLocaleString('id-ID')} (+${absPctLabel}%)`;
  } else if (diffAmount < 0) {
    formattedDiff = `-Rp ${Math.abs(diffAmount).toLocaleString('id-ID')} (-${absPctLabel}%)`;
  }

  return {
    initialPrice,
    marketPrice,
    diffAmount,
    diffPct,
    trend,
    hasPrice: initialPrice > 0 || marketPrice > 0,
    formattedDiff
  };
}

/**
 * Hitung biaya (Rp) satu komponen resep berdasarkan Harga Pasar Terbaru bahan baku di gudang.
 * Menangani konversi satuan lintas unit (mis. gram/ml terhadap kg/liter).
 */
export function calculateRecipeItemCost(recipeItem, ingredient) {
  if (!recipeItem || !ingredient) return 0;
  const unitPrice = resolveIngredientMarketPrice(ingredient);
  if (unitPrice <= 0) return 0;

  const neededQty = Number(recipeItem.qty) || 0;
  if (neededQty <= 0) return 0;

  const storageUnit = (ingredient.unit || '').toLowerCase().trim();
  const recipeUnit = (recipeItem.unit || '').toLowerCase().trim();

  // Jika satuan identik (termasuk pcs/unit/cup), hitung langsung proporsional
  if (storageUnit === recipeUnit) {
    return neededQty * unitPrice;
  }

  // Konversi melalui standard base (kg->gram, liter->ml)
  const neededInStorageUnits = calculateDeductionInStorageUnit(neededQty, recipeUnit, storageUnit);
  // Pastikan jika recipeUnit = kg dan storageUnit = gram -> neededBase = neededQty*1000, storage = neededBase
  const baseNeeded = convertToStandardBase(neededQty, recipeUnit);
  const baseStorageUnit = convertToStandardBase(1, storageUnit);

  if (baseStorageUnit > 0) {
    return (baseNeeded / baseStorageUnit) * unitPrice;
  }

  return neededInStorageUnits * unitPrice;
}

/**
 * Kembalikan label status kesehatan margin:
 * - Sehat > 50%
 * - Waspada 30% - 50%
 * - Kritis < 30%
 */
export function getMarginStatus(marginPct) {
  if (marginPct > 50) {
    return {
      key: 'sehat',
      label: 'Sehat',
      badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      dotClass: 'bg-emerald-600',
      textClass: 'text-emerald-700'
    };
  }
  if (marginPct >= 30) {
    return {
      key: 'waspada',
      label: 'Waspada',
      badgeClass: 'bg-[#FEF3C7] text-[#B45309] border-[#FDE68A]',
      dotClass: 'bg-[#F59E0B]',
      textClass: 'text-[#B45309]'
    };
  }
  return {
    key: 'kritis',
    label: 'Kritis',
    badgeClass: 'bg-red-50 text-red-700 border-red-200',
    dotClass: 'bg-red-600',
    textClass: 'text-red-600'
  };
}

/**
 * Kalkulasi HPP (COGS), Laba Kotor, dan Gross Margin % sebuah menu secara otomatis.
 */
export function calculateMenuCogs(product, ingredients = [], businessType = 'fnb') {
  const sellingPrice = Number(product?.price) || 0;
  const recipe = Array.isArray(product?.recipe) ? product.recipe : [];
  const purchasePrice = Number(product?.purchasePrice ?? product?.purchase_price ?? 0);
  const isRetailSku =
    product?.productMode === 'retail' ||
    (businessType === 'retail' && recipe.length === 0) ||
    (purchasePrice > 0 && recipe.length === 0);

  if (isRetailSku) {
    const roundedCogs = Math.round(purchasePrice);
    const grossProfit = sellingPrice - roundedCogs;
    const grossMarginPct =
      sellingPrice > 0 ? Number(((grossProfit / sellingPrice) * 100).toFixed(1)) : 0;

    return {
      cogs: roundedCogs,
      sellingPrice,
      grossProfit,
      grossMarginPct,
      status: getMarginStatus(grossMarginPct),
      missingPriceIngredients: roundedCogs <= 0 ? [product?.name || 'Produk Ritel'] : [],
      hasRecipe: roundedCogs > 0,
      isRetailSku: true,
      breakdown: [
        {
          ingredientId: null,
          name: `Harga Beli ${product?.name || 'SKU'}`,
          qty: 1,
          unit: product?.unit || 'pcs',
          storageUnit: product?.unit || 'pcs',
          unitPrice: roundedCogs,
          cost: roundedCogs
        }
      ]
    };
  }

  let cogs = 0;
  const missingPriceIngredients = [];
  const breakdown = [];

  recipe.forEach((rc) => {
    if (!rc?.name) return;
    const ing = findMatchingIngredient(rc, ingredients);
    const unitPrice = resolveIngredientMarketPrice(ing);
    const itemCost = ing ? calculateRecipeItemCost(rc, ing) : 0;

    if (!ing || unitPrice <= 0) {
      missingPriceIngredients.push(cleanIngredientName(rc.name));
    }

    cogs += itemCost;
    breakdown.push({
      ingredientId: ing?.id || null,
      name: cleanIngredientName(rc.name),
      qty: Number(rc.qty) || 0,
      unit: rc.unit || 'gram',
      storageUnit: ing?.unit || rc.unit || 'pcs',
      unitPrice,
      cost: Math.round(itemCost)
    });
  });

  const roundedCogs = Math.round(cogs);
  const grossProfit = sellingPrice - roundedCogs;
  const grossMarginPct =
    sellingPrice > 0 ? Number(((grossProfit / sellingPrice) * 100).toFixed(1)) : 0;

  return {
    cogs: roundedCogs,
    sellingPrice,
    grossProfit,
    grossMarginPct,
    status: getMarginStatus(grossMarginPct),
    missingPriceIngredients,
    hasRecipe: recipe.length > 0,
    isRetailSku: false,
    breakdown
  };
}

/**
 * Analisis dampak perubahan harga 1 bahan baku terhadap HPP & margin semua menu terkait.
 */
export function analyzeIngredientPriceImpact(ingredient, newPrice, products = [], allIngredients = []) {
  if (!ingredient) return [];
  const cleanTarget = cleanIngredientName(ingredient.name).toLowerCase();
  const parsedNewPrice = Number(newPrice) || 0;

  const updatedIngredients = allIngredients.map((ing) =>
    String(ing.id) === String(ingredient.id)
      ? {
          ...ing,
          unitPrice: parsedNewPrice,
          unit_price: parsedNewPrice,
          currentMarketPrice: parsedNewPrice,
          current_market_price: parsedNewPrice
        }
      : ing
  );

  return products
    .filter((prod) =>
      Array.isArray(prod.recipe) &&
      prod.recipe.some((rc) => {
        const rcName = cleanIngredientName(rc?.name).toLowerCase();
        return rcName === cleanTarget || (ingredient.name || '').toLowerCase().includes(rcName);
      })
    )
    .map((prod) => {
      const before = calculateMenuCogs(prod, allIngredients);
      const after = calculateMenuCogs(prod, updatedIngredients);
      return {
        id: prod.id,
        name: prod.name,
        sellingPrice: before.sellingPrice,
        oldCogs: before.cogs,
        newCogs: after.cogs,
        deltaCogs: after.cogs - before.cogs,
        oldMarginPct: before.grossMarginPct,
        newMarginPct: after.grossMarginPct,
        newStatus: after.status
      };
    });
}

/**
 * Hitung maksimal porsi tersisa & status stok detail untuk kasir POS.
 */
export function evaluateMenuStockStatus(
  product,
  ingredients = [],
  businessType = 'fnb',
  useDirectQuota = false
) {
  const recipe = Array.isArray(product?.recipe) ? product.recipe : [];
  const isRetailItem =
    product?.productMode === 'retail' || (businessType === 'retail' && recipe.length === 0);

  if (useDirectQuota || isRetailItem) {
    const currentStock = Number(product?.stock ?? 0);
    const defaultMin = useDirectQuota && !isRetailItem ? 3 : 5;
    const minLimit = Number(product?.minLimit ?? product?.min_stock_threshold ?? defaultMin);
    const unit =
      isRetailItem || businessType === 'retail' ? product?.unit || 'pcs' : 'porsi';

    if (currentStock <= 0) {
      return {
        status: 'out',
        maxPortions: 0,
        hasLowBufferIngredient: true,
        missingIngredients: [],
        missingIngredientNames: [],
        missingSummary: '',
        lowIngredients: [],
        label: 'Habis'
      };
    }

    if (currentStock <= minLimit) {
      return {
        status: 'low',
        maxPortions: currentStock,
        hasLowBufferIngredient: true,
        missingIngredients: [],
        missingIngredientNames: [],
        missingSummary: '',
        lowIngredients: [],
        label: `Menipis • Sisa ${currentStock} ${unit}`
      };
    }

    return {
      status: 'available',
      maxPortions: currentStock,
      hasLowBufferIngredient: false,
      missingIngredients: [],
      missingIngredientNames: [],
      missingSummary: '',
      lowIngredients: [],
      label: `Stok: ${currentStock} ${unit}`
    };
  }

  if (recipe.length === 0) {
    return {
      status: 'available',
      maxPortions: 999,
      hasLowBufferIngredient: false,
      missingIngredients: [],
      missingIngredientNames: [],
      missingSummary: '',
      lowIngredients: [],
      label: 'Tersedia'
    };
  }

  let minPortions = Infinity;
  let hasLowBufferIngredient = false;
  const missingIngredients = [];
  const lowIngredients = [];

  for (const req of recipe) {
    const reqName = cleanIngredientName(req?.name) || 'Bahan Resep';
    const foundIng = findMatchingIngredient(req, ingredients);

    if (!foundIng) {
      minPortions = 0;
      hasLowBufferIngredient = true;
      missingIngredients.push({
        name: reqName,
        stock: 0,
        unit: req?.unit || '',
        neededQty: Number(req?.qty) || 0,
        neededUnit: req?.unit || '',
        reason: 'tidak_terdaftar'
      });
      continue;
    }

    const ingCleanName = cleanIngredientName(foundIng.name) || reqName;
    const ingStock = Math.max(0, Number(foundIng.stock) || 0);
    const perPortion = calculateDeductionInStorageUnit(req.qty, req.unit, foundIng.unit);

    if (ingStock <= 0 || (perPortion > 0 && ingStock < perPortion)) {
      minPortions = 0;
      hasLowBufferIngredient = true;
      missingIngredients.push({
        name: ingCleanName,
        stock: ingStock,
        unit: foundIng.unit || '',
        neededQty: Number(req?.qty) || 0,
        neededUnit: req?.unit || foundIng.unit || '',
        reason: ingStock <= 0 ? 'habis' : 'kurang'
      });
      continue;
    }

    const threshold = Number(foundIng.minLimit ?? foundIng.min_stock_threshold ?? 0);
    if (ingStock <= threshold) {
      hasLowBufferIngredient = true;
      lowIngredients.push(ingCleanName);
    }

    if (perPortion > 0) {
      const possible = Math.floor(ingStock / perPortion);
      if (possible < minPortions) minPortions = possible;
      if (possible <= 5 && !lowIngredients.includes(ingCleanName)) {
        lowIngredients.push(ingCleanName);
      }
    }
  }

  if (minPortions === Infinity) minPortions = 999;
  const missingIngredientNames = Array.from(new Set(missingIngredients.map((m) => m.name)));
  const missingSummary = missingIngredientNames.join(', ');

  if (minPortions <= 0 || missingIngredients.length > 0) {
    return {
      status: 'out',
      maxPortions: 0,
      hasLowBufferIngredient: true,
      missingIngredients,
      missingIngredientNames,
      missingSummary,
      lowIngredients,
      label: missingSummary ? `Habis: ${missingSummary}` : 'Habis'
    };
  }

  if (minPortions <= 5 || hasLowBufferIngredient) {
    return {
      status: 'low',
      maxPortions: minPortions,
      hasLowBufferIngredient: true,
      missingIngredients: [],
      missingIngredientNames: [],
      missingSummary: '',
      lowIngredients,
      label: minPortions < 999 ? `Menipis • Sisa ${minPortions}` : 'Bahan Menipis'
    };
  }

  return {
    status: 'available',
    maxPortions: minPortions,
    hasLowBufferIngredient: false,
    missingIngredients: [],
    missingIngredientNames: [],
    missingSummary: '',
    lowIngredients: [],
    label: minPortions < 999 ? `Maks: ${minPortions}` : 'Tersedia'
  };
}

/**
 * Mesin Smart Upselling untuk layar POS Kasir:
 * Memprioritaskan menu dengan Margin Tinggi DAN Stok Bahan Baku Aman (tidak menipis/habis).
 */
export function getSmartUpsellRecommendations(
  cart = [],
  products = [],
  ingredients = [],
  limit = 3,
  businessType = 'fnb'
) {
  if (!Array.isArray(cart) || cart.length === 0) return [];

  const cartIds = new Set(cart.map((c) => String(c.id)));
  const cartCategories = new Set(cart.map((c) => (c.category || '').toLowerCase()));
  const highMarginFloor = businessType === 'retail' ? 30 : 45;

  const candidates = products
    .filter((prod) => !cartIds.has(String(prod.id)))
    .map((prod) => {
      const cogsData = calculateMenuCogs(prod, ingredients, businessType);
      const stockInfo = evaluateMenuStockStatus(prod, ingredients, businessType);

      // Syarat ketat 2: Bahan baku / stok SKU harus aman (tidak habis dan tidak sedang menipis)
      const isStockSafe = stockInfo.status === 'available' && stockInfo.maxPortions >= 5;
      // Syarat ketat 1: Margin keuntungan tinggi
      const isHighMargin = cogsData.grossMarginPct >= highMarginFloor && cogsData.grossProfit > 0;

      // Boost kategori pelengkap (mis. Bakery/Dessert/Makanan ketika keranjang berisi Minuman)
      const isComplementary = !cartCategories.has((prod.category || '').toLowerCase());

      return {
        product: prod,
        ...cogsData,
        stockInfo,
        isStockSafe,
        isHighMargin,
        isComplementary,
        score:
          (isHighMargin ? 1000 : cogsData.grossMarginPct * 10) +
          (isComplementary ? 250 : 0) +
          Math.min(cogsData.grossProfit / 100, 300)
      };
    })
    .filter((c) => c.isStockSafe && c.grossProfit > 0)
    .sort((a, b) => b.score - a.score);

  return candidates.slice(0, limit);
}

/**
 * Klasifikasi Menu Engineering Matrix (Stars, Plowhorses, Puzzles, Dogs) + Tren Volume vs Profit.
 */
export function computeMenuEngineering(
  products = [],
  ingredients = [],
  transactions = [],
  businessType = 'fnb'
) {
  const salesMap = {};
  const dailyTrendMap = {};

  const cogsByProdId = {};
  const cogsByProdName = {};
  products.forEach((prod) => {
    const info = calculateMenuCogs(prod, ingredients, businessType);
    cogsByProdId[String(prod.id)] = info;
    cogsByProdName[(prod.name || '').toLowerCase().trim()] = info;
  });

  let estimatedFallbackCount = 0;

  transactions.forEach((tx) => {
    if (tx.kitchen_status === 'cancelled_waste' || tx.payment_method === 'refund_waste') {
      return;
    }
    const dateKey = tx.created_at
      ? new Date(tx.created_at).toLocaleDateString('id-ID', { day: '2-digit', month: 'short' })
      : 'Hari Ini';
    const rawSortDate = tx.created_at ? new Date(tx.created_at).setHours(0, 0, 0, 0) : 0;

    if (!dailyTrendMap[dateKey]) {
      dailyTrendMap[dateKey] = {
        dateLabel: dateKey,
        sortTs: rawSortDate,
        qtySold: 0,
        revenue: 0,
        totalProfit: 0
      };
    }

    const items = Array.isArray(tx.items) ? tx.items : [];
    items.forEach((item) => {
      const qty = Number(item.qty) || 0;
      const price = Number(item.price) || 0;
      const nameKey = (item.name || '').toLowerCase().trim();
      const cogsInfo = cogsByProdId[String(item.id)] || cogsByProdName[nameKey];
      if (!cogsInfo) estimatedFallbackCount += 1;
      const unitCogs = cogsInfo ? cogsInfo.cogs : Math.round(price * 0.45);
      const itemProfit = (price - unitCogs) * qty;

      if (!salesMap[nameKey]) {
        salesMap[nameKey] = { qtySold: 0, revenue: 0 };
      }
      salesMap[nameKey].qtySold += qty;
      salesMap[nameKey].revenue += price * qty;

      dailyTrendMap[dateKey].qtySold += qty;
      dailyTrendMap[dateKey].revenue += price * qty;
      dailyTrendMap[dateKey].totalProfit += itemProfit;
    });
  });

  const rows = products.map((prod) => {
    const cogsInfo = cogsByProdId[String(prod.id)] || calculateMenuCogs(prod, ingredients, businessType);
    const sales = salesMap[(prod.name || '').toLowerCase().trim()] || { qtySold: 0, revenue: 0 };
    const totalProfit = sales.qtySold * cogsInfo.grossProfit;

    return {
      id: prod.id,
      name: prod.name,
      category: prod.category,
      image: prod.image,
      qtySold: sales.qtySold,
      revenue: sales.revenue,
      sellingPrice: cogsInfo.sellingPrice,
      unitCogs: cogsInfo.cogs,
      unitProfit: cogsInfo.grossProfit,
      marginPct: cogsInfo.grossMarginPct,
      marginStatus: cogsInfo.status,
      totalProfit,
      missingPriceIngredients: cogsInfo.missingPriceIngredients,
      hasRecipe: cogsInfo.hasRecipe
    };
  });

  const activeRows = rows.filter((r) => r.qtySold > 0);
  const avgVolume =
    activeRows.length > 0
      ? activeRows.reduce((s, r) => s + r.qtySold, 0) / activeRows.length
      : 0;
  const avgMargin =
    rows.length > 0
      ? Math.max(
          businessType === 'retail' ? 28 : 45,
          Math.min(
            65,
            rows.reduce((s, r) => s + r.marginPct, 0) / rows.length
          )
        )
      : 50;

  const classified = rows.map((row) => {
    if (row.qtySold <= 0) {
      return {
        ...row,
        quadrant: 'unranked'
      };
    }

    const highVolume = row.qtySold >= avgVolume;
    const highMargin = row.marginPct >= avgMargin;

    let quadrant = 'dogs';
    if (highVolume && highMargin) quadrant = 'stars';
    else if (highVolume && !highMargin) quadrant = 'plowhorses';
    else if (!highVolume && highMargin) quadrant = 'puzzles';

    return {
      ...row,
      quadrant
    };
  });

  const trendSeries = Object.values(dailyTrendMap)
    .sort((a, b) => a.sortTs - b.sortTs)
    .slice(-7);

  return {
    items: classified,
    benchmarks: {
      avgVolume: Number(avgVolume.toFixed(1)),
      avgMargin: Number(avgMargin.toFixed(1))
    },
    counts: {
      stars: classified.filter((i) => i.quadrant === 'stars').length,
      plowhorses: classified.filter((i) => i.quadrant === 'plowhorses').length,
      puzzles: classified.filter((i) => i.quadrant === 'puzzles').length,
      dogs: classified.filter((i) => i.quadrant === 'dogs').length,
      unranked: classified.filter((i) => i.quadrant === 'unranked').length
    },
    estimatedFallbackCount,
    trendSeries
  };
}

/**
 * Stocko AI Insights Engine:
 * Menghasilkan 5 rekomendasi bisnis terstruktur & actionable dari data aktual.
 */
export function generateAiInsights({
  products = [],
  ingredients = [],
  transactions = [],
  priceHistory = [],
  seasonalForecast = null,
  businessType = 'fnb'
}) {
  const engineering = computeMenuEngineering(products, ingredients, transactions, businessType);
  const items = engineering.items;

  const unitLabel = businessType === 'retail' ? 'unit' : 'porsi';

  // 1. Analisis Margin — utamakan menu yang benar-benar terjual di cabang/periode terpilih
  const soldItems = items.filter((r) => r.qtySold > 0);
  const hasActualSales = soldItems.length > 0;
  const marginPool = hasActualSales ? soldItems : items;
  const sortedByTopProfit = [...marginPool].sort((a, b) =>
    hasActualSales
      ? b.totalProfit - a.totalProfit || b.marginPct - a.marginPct
      : b.marginPct - a.marginPct
  );
  const sortedByLowestMargin = [...marginPool].sort(
    (a, b) => a.marginPct - b.marginPct || a.totalProfit - b.totalProfit
  );
  const topMargin = sortedByTopProfit[0];
  const lowestMargin = sortedByLowestMargin[0];

  // 2. Analisis Popularitas
  const sortedByVolume = [...items].sort((a, b) => b.qtySold - a.qtySold);
  const mostPopular = sortedByVolume[0];
  const leastPopular = sortedByVolume[sortedByVolume.length - 1];

  // 3. Peluang Upselling (Puzzles / High Margin + Safe Stock)
  const upsellFloor = businessType === 'retail' ? 30 : 45;
  const upsellCandidates = items
    .filter((row) => {
      const prodObj = products.find((p) => String(p.id) === String(row.id));
      const stockEval = evaluateMenuStockStatus(prodObj, ingredients, businessType);
      return row.marginPct >= upsellFloor && stockEval.status === 'available';
    })
    .sort((a, b) => (a.quadrant === 'puzzles' ? -1 : 1) || b.marginPct - a.marginPct);

  // 4. Evaluasi Harga Jual (lonjakan harga bahan atau margin < 40%)
  const recentHikes = priceHistory.filter((h) => Number(h.changePct) > 0);
  const vulnerableMenus = items.filter((r) => r.marginPct < 40 && r.sellingPrice > 0);
  const targetFixMenu = vulnerableMenus[0] || lowestMargin;
  const recommendedPrice =
    targetFixMenu && targetFixMenu.unitCogs > 0
      ? Math.ceil((targetFixMenu.unitCogs / 0.45) / 500) * 500 // Target margin ~55% dibulatkan ke Rp500
      : null;

  // 5. Prediksi & Saran Stok berdasarkan burn rate harian transaksi
  const timestamps = transactions
    .map((t) => new Date(t.created_at).getTime())
    .filter((ms) => !Number.isNaN(ms));
  const spanDays =
    timestamps.length >= 2
      ? Math.max(1, Math.ceil((Math.max(...timestamps) - Math.min(...timestamps)) / 86400000))
      : 7;

  const usageByIngId = {};
  transactions.forEach((tx) => {
    (tx.items || []).forEach((cartItem) => {
      const prod =
        products.find((p) => String(p.id) === String(cartItem.id)) ||
        products.find((p) => (p.name || '').toLowerCase() === (cartItem.name || '').toLowerCase());
      if (!prod?.recipe) return;

      prod.recipe.forEach((rc) => {
        const ing = findMatchingIngredient(rc, ingredients);
        if (!ing) return;
        const perUnit = calculateDeductionInStorageUnit(rc.qty, rc.unit, ing.unit);
        usageByIngId[ing.id] = (usageByIngId[ing.id] || 0) + perUnit * (Number(cartItem.qty) || 0);
      });
    });
  });

  const restockPredictions =
    businessType === 'retail'
      ? products
          .map((prod) => {
            const matchedSales = items.find((it) => String(it.id) === String(prod.id));
            const dailyRate = (matchedSales?.qtySold || 0) / spanDays;
            const currentStock = Number(prod.stock ?? 0);
            const minLimit = Number(prod.minLimit ?? prod.min_stock_threshold ?? 5);
            const daysLeft =
              dailyRate > 0 ? Math.floor(currentStock / dailyRate) : currentStock <= minLimit ? 1 : 30;
            const suggestedRestock =
              dailyRate > 0
                ? Math.max(minLimit * 2, Math.ceil(dailyRate * 7 - currentStock))
                : Math.max(minLimit * 2, 10);

            return {
              id: prod.id,
              name: prod.name,
              stock: currentStock,
              unit: prod.unit || 'pcs',
              minLimit,
              dailyRate: Number(dailyRate.toFixed(2)),
              daysLeft,
              suggestedRestock: Number(suggestedRestock.toFixed(0)),
              isUrgent: currentStock <= minLimit || daysLeft <= 5
            };
          })
          .sort((a, b) => a.daysLeft - b.daysLeft)
      : ingredients
          .map((ing) => {
            const totalUsed = usageByIngId[ing.id] || 0;
            const dailyRate = totalUsed / spanDays;
            const currentStock = Number(ing.stock) || 0;
            const minLimit = Number(ing.minLimit) || 1;
            const daysLeft = dailyRate > 0 ? Math.floor(currentStock / dailyRate) : currentStock <= minLimit ? 1 : 30;
            const suggestedRestock =
              dailyRate > 0 ? Math.max(minLimit * 2, Math.ceil(dailyRate * 7 - currentStock)) : Math.max(minLimit * 2, 5);

            return {
              id: ing.id,
              name: cleanIngredientName(ing.name),
              stock: currentStock,
              unit: ing.unit,
              minLimit,
              dailyRate: Number(dailyRate.toFixed(3)),
              daysLeft,
              suggestedRestock: Number(suggestedRestock.toFixed(2)),
              isUrgent: currentStock <= minLimit || daysLeft <= 5
            };
          })
          .sort((a, b) => a.daysLeft - b.daysLeft);

  const urgentStock = restockPredictions.filter((r) => r.isUrgent);

  return [
    {
      id: 'margin',
      code: 'Keuntungan Menu',
      title: hasActualSales ? 'Untung Aktual Penjualan' : 'Belum Ada Transaksi',
      status: !hasActualSales
        ? 'neutral'
        : lowestMargin && lowestMargin.marginPct < 30
        ? 'critical'
        : 'healthy',
      headline: !hasActualSales
        ? 'Belum ada data penjualan di cabang/periode ini'
        : `Untung tertinggi terjual: ${topMargin.name} (Rp ${topMargin.totalProfit.toLocaleString('id-ID')})`,
      detail: !hasActualSales
        ? 'Lakukan transaksi di Kasir POS atau QR Meja terlebih dahulu agar sistem dapat menampilkan menu yang paling menguntungkan secara aktual di cabang ini.'
        : soldItems.length > 1 && lowestMargin && lowestMargin.id !== topMargin.id
        ? `${topMargin.name} terjual ${topMargin.qtySold} ${unitLabel} dengan untung kotor ${topMargin.marginPct}% (Rp ${topMargin.unitProfit.toLocaleString('id-ID')}/${unitLabel}). Dari menu yang terjual di cabang ini, ${lowestMargin.name} punya untung paling tipis (${lowestMargin.marginPct}% • Rp ${lowestMargin.unitProfit.toLocaleString('id-ID')}/${unitLabel}).`
        : `${topMargin.name} terjual ${topMargin.qtySold} ${unitLabel} dengan total laba kotor Rp ${topMargin.totalProfit.toLocaleString('id-ID')} (${topMargin.marginPct}% per ${unitLabel}).`,
      action: !hasActualSales
        ? 'Buka Kasir (POS) untuk mulai mencatat transaksi'
        : lowestMargin && lowestMargin.marginPct < 40
        ? `Cek ulang takaran bahan atau harga ${lowestMargin.name}`
        : 'Pertahankan konsistensi takaran resep harian'
    },
    {
      id: 'popularity',
      code: 'Menu Terlaris',
      title: 'Paling Laku & Paling Sepi',
      status: 'neutral',
      headline:
        mostPopular && mostPopular.qtySold > 0
          ? `Paling laku: ${mostPopular.name} (${mostPopular.qtySold} ${unitLabel})`
          : 'Belum ada transaksi penjualan pada periode ini',
      detail:
        mostPopular && leastPopular && mostPopular.qtySold > 0
          ? `${mostPopular.name} menyumbang omzet Rp ${mostPopular.revenue.toLocaleString('id-ID')}. Menu yang paling jarang dibeli saat ini adalah ${leastPopular.name} (${leastPopular.qtySold} ${unitLabel}).`
          : 'Begitu ada penjualan di Kasir POS atau QR Meja, peringkat menu terlaris akan tampil otomatis di sini.',
      action:
        leastPopular && leastPopular.qtySold === 0
          ? `Coba buatkan promo paket untuk ${leastPopular.name}`
          : 'Pastikan bahan menu terlaris selalu tersedia di gudang'
    },
    {
      id: 'upselling',
      code: 'Peluang Tambahan',
      title: hasActualSales ? 'Cocok Ditawarkan Kasir' : 'Menunggu Data Penjualan',
      status: hasActualSales ? 'amber' : 'neutral',
      headline: !hasActualSales
        ? 'Belum ada data penjualan untuk saran menu tambahan'
        : upsellCandidates.length > 0
        ? `Tawarkan ${upsellCandidates[0].name} (Untung ${upsellCandidates[0].marginPct}%)`
        : 'Lengkapi harga bahan untuk melihat saran menu tambahan',
      detail: !hasActualSales
        ? 'Setelah cabang ini mulai mencatat penjualan, sistem akan otomatis merekomendasikan menu bermargin tebal dengan stok aman untuk ditawarkan kasir.'
        : upsellCandidates.length > 0
        ? `${upsellCandidates
            .slice(0, 2)
            .map((u) => `${u.name} (+Rp ${u.unitProfit.toLocaleString('id-ID')})`)
            .join(' dan ')} untungnya besar dan stok bahannya aman, sehingga cocok ditawarkan sebagai menu tambahan saat pelanggan memesan.`
        : 'Pastikan minimal ada 1 menu dengan keuntungan di atas 45% dan stok bahan aman.',
      action: hasActualSales
        ? 'Otomatis muncul sebagai saran di layar Kasir'
        : 'Mulai transaksi di Kasir (POS)'
    },
    {
      id: 'pricing',
      code: 'Cek Harga Jual',
      title: 'Dampak Kenaikan Harga Bahan',
      status: vulnerableMenus.length > 0 || recentHikes.length > 0 ? 'critical' : 'healthy',
      headline:
        vulnerableMenus.length > 0
          ? `${vulnerableMenus.length} menu untungnya di bawah batas aman 40%`
          : recentHikes.length > 0
          ? `Ada ${recentHikes.length} bahan baku yang harganya naik`
          : 'Semua harga jual masih di batas aman',
      detail:
        vulnerableMenus.length > 0 && recommendedPrice
          ? `${targetFixMenu.name} saat ini untungnya ${targetFixMenu.marginPct}% (modal bahan Rp ${targetFixMenu.unitCogs.toLocaleString('id-ID')}). Anda bisa mempertimbangkan harga sekitar Rp ${recommendedPrice.toLocaleString('id-ID')} agar untung kembali di kisaran 55%.`
          : recentHikes.length > 0
          ? `Kenaikan harga terakhir terjadi pada ${recentHikes[0].ingredientName} (+${recentHikes[0].changePct}%). Cek dampaknya di Peta Performa Menu.`
          : 'Belum ada kenaikan harga bahan yang membuat keuntungan menu menipis drastis.',
      action: vulnerableMenus.length > 0 ? 'Cek harga jual di Daftar Menu & Resep' : 'Pantau perubahan harga beli bahan mingguan'
    },
    {
      id: 'stock',
      code: 'Saran Belanja Stok',
      title: 'Perkiraan Ketahanan Gudang',
      status: urgentStock.length > 0 ? 'critical' : 'healthy',
      headline:
        urgentStock.length > 0
          ? `${urgentStock.length} bahan perlu segera dibeli ulang`
          : 'Stok gudang masih aman (> 5 hari)',
      detail:
        urgentStock.length > 0
          ? `Prioritas belanja: ${urgentStock
              .slice(0, 2)
              .map((u) => `${u.name} (sisa ${u.stock} ${u.unit}, saran beli +${u.suggestedRestock} ${u.unit})`)
              .join('; ')}.`
          : restockPredictions.length > 0
          ? `Sisa stok saat ini masih cukup untuk menutup pemakaian harian pada ${restockPredictions.length} bahan.`
          : 'Belum ada bahan baku yang tercatat di gudang.',
      action: urgentStock.length > 0 ? 'Catat barang masuk di Stok Bahan Gudang' : 'Stok cukup untuk kebutuhan 7 hari ke depan'
    },
    ...(seasonalForecast
      ? [
          {
            id: 'seasonal',
            code: 'Persiapan Hari Besar',
            title: `Menjelang ${seasonalForecast.selectedEvent?.name || 'Hari Besar'}`,
            status: seasonalForecast.summary?.raiseBufferCount > 0 ? 'amber' : 'healthy',
            headline:
              seasonalForecast.summary?.raiseBufferCount > 0
                ? `${seasonalForecast.summary.raiseBufferCount} bahan perlu disiapkan ekstra (+${seasonalForecast.liftPct}%)`
                : `Stok siap menghadapi ${seasonalForecast.selectedEvent?.name || 'periode ramai'}`,
            detail:
              seasonalForecast.ingredientForecasts?.length > 0
                ? `Perkiraan ${seasonalForecast.horizonDays} hari ke depan membutuhkan tambahan stok pada ${seasonalForecast.ingredientForecasts
                    .slice(0, 2)
                    .map((f) => `${f.name} (butuh ~${f.projectedNeed} ${f.unit}, stok min ${f.recommendedBuffer} ${f.unit})`)
                    .join(' dan ')}.`
                : 'Tambahkan bahan baku di gudang untuk melihat perkiraan kebutuhan hari besar.',
            action: 'Buka Jadwal Musiman & Stok'
          }
        ]
      : [])
  ];
}
