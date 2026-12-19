function getCategoryRank(categoryName = '') {
  const clean = String(categoryName || '').trim().toLowerCase();
  if (!clean || clean === 'lainnya') return 99;
  if (clean.includes('makanan') || clean === 'food' || clean.includes('rice') || clean.includes('nasi') || clean.includes('mie')) {
    return 0;
  }
  if (clean.includes('minuman') || clean.includes('kopi') || clean.includes('coffee') || clean.includes('tea') || clean.includes('drink') || clean.includes('beverage')) {
    return 1;
  }
  if (clean.includes('snack') || clean.includes('cemilan') || clean.includes('camilan') || clean.includes('appetizer')) {
    return 2;
  }
  if (clean.includes('bakery') || clean.includes('pastry') || clean.includes('roti')) {
    return 3;
  }
  if (clean.includes('dessert') || clean.includes('kue') || clean.includes('cake')) {
    return 4;
  }
  return 50;
}

export function sortMenuCategories(rawCategories = []) {
  const unique = Array.from(
    new Set(
      (rawCategories || [])
        .map((c) => String(c || '').trim())
        .filter(Boolean)
    )
  );
  return unique.sort((a, b) => {
    const rankDiff = getCategoryRank(a) - getCategoryRank(b);
    if (rankDiff !== 0) return rankDiff;
    return a.localeCompare(b, 'id-ID');
  });
}

export function groupProductsByCategory(products = [], normalizeCategory = (cat) => cat || 'Lainnya') {
  const map = new Map();
  (products || []).forEach((prod) => {
    const normalized = String(normalizeCategory(prod?.category) || 'Lainnya').trim() || 'Lainnya';
    if (!map.has(normalized)) {
      map.set(normalized, []);
    }
    map.get(normalized).push(prod);
  });

  const sortedNames = sortMenuCategories(Array.from(map.keys()));
  return sortedNames.map((category) => ({
    category,
    items: map.get(category) || []
  }));
}
