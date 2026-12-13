export const DRINK_TEMP_CHOICES = [
  { id: 'iced', label: 'Dingin (Es)', price: 0, isDefault: true },
  { id: 'hot', label: 'Panas (Hot)', price: 0, isDefault: false }
];

export const DRINK_ICE_CHOICES = [
  { id: 'normal_ice', label: 'Normal Ice', price: 0, isDefault: true },
  { id: 'less_ice', label: 'Less Ice', price: 0, isDefault: false },
  { id: 'no_ice', label: 'No Ice', price: 0, isDefault: false },
  { id: 'extra_ice', label: 'Extra Ice', price: 0, isDefault: false }
];

export const DRINK_SUGAR_CHOICES = [
  { id: 'normal_sugar', label: 'Normal Sugar (100%)', price: 0, isDefault: true },
  { id: 'less_sugar', label: 'Less Sugar (50%)', price: 0, isDefault: false },
  { id: 'no_sugar', label: 'No Sugar (0%)', price: 0, isDefault: false },
  { id: 'extra_sugar', label: 'Extra Sugar', price: 0, isDefault: false }
];

export const BAKERY_SERVING_CHOICES = [
  { id: 'room_temp', label: 'Suhu Ruang', price: 0, isDefault: true },
  { id: 'reheat', label: 'Hangatkan (Reheat)', price: 0, isDefault: false },
  { id: 'cut_half', label: 'Potong Jadi 2', price: 0, isDefault: false }
];

export const FOOD_SPICE_CHOICES = [
  { id: 'no_spicy', label: 'Tidak Pedas', price: 0, isDefault: false },
  { id: 'medium_spicy', label: 'Sedang', price: 0, isDefault: true },
  { id: 'spicy', label: 'Pedas', price: 0, isDefault: false },
  { id: 'extra_spicy', label: 'Extra Pedas', price: 0, isDefault: false }
];

export const QUICK_OPTION_GROUP_PRESETS = [
  {
    label: 'Ukuran Gelas',
    choices: [
      { label: 'Regular', price: 0, isDefault: true },
      { label: 'Large', price: 4000, isDefault: false }
    ]
  },
  {
    label: 'Pilihan Kuah',
    choices: [
      { label: 'Kuah Kaldu', price: 0, isDefault: true },
      { label: 'Kuah Pedas', price: 0, isDefault: false },
      { label: 'Kuah Tomyum', price: 3000, isDefault: false }
    ]
  },
  {
    label: 'Jenis Mie',
    choices: [
      { label: 'Mie Kecil', price: 0, isDefault: true },
      { label: 'Mie Lebar', price: 0, isDefault: false },
      { label: 'Bihun / Kwetiau', price: 0, isDefault: false }
    ]
  },
  {
    label: 'Pilihan Saus',
    choices: [
      { label: 'Saus Original', price: 0, isDefault: true },
      { label: 'Saus Keju', price: 3000, isDefault: false },
      { label: 'Saus BBQ / Blackpepper', price: 2000, isDefault: false }
    ]
  },
  {
    label: 'Tingkat Kematangan',
    choices: [
      { label: 'Medium', price: 0, isDefault: false },
      { label: 'Well Done', price: 0, isDefault: true }
    ]
  }
];

export const ADDON_GROUP_META = [
  {
    id: 'coffee_drink',
    label: 'Kopi & Espresso',
    badgeLabel: 'Kustomisasi Kopi & Minuman',
    desc: 'Berlaku untuk semua menu kopi, latte, americano, espresso, dan kopi susu.',
    iconType: 'drink'
  },
  {
    id: 'non_coffee_drink',
    label: 'Minuman Non-Kopi',
    badgeLabel: 'Kustomisasi Minuman',
    desc: 'Berlaku untuk teh, matcha, cokelat, jus, boba, soda, dan minuman lainnya.',
    iconType: 'drink'
  },
  {
    id: 'bakery_dessert',
    label: 'Bakery, Kue & Snack',
    badgeLabel: 'Kustomisasi Bakery & Snack',
    desc: 'Berlaku untuk roti, croissant, pastry, dessert, kue, dan camilan.',
    iconType: 'bakery'
  },
  {
    id: 'main_food',
    label: 'Makanan Berat',
    badgeLabel: 'Kustomisasi Makanan & Topping',
    desc: 'Berlaku untuk nasi, mie, bakso, ayam, rice bowl, dan hidangan utama.',
    iconType: 'food'
  }
];

export const DEFAULT_GROUP_CONFIGS = {
  coffee_drink: {
    optionGroups: [
      {
        id: 'temp',
        label: 'Suhu Penyajian',
        active: true,
        choices: DRINK_TEMP_CHOICES
      },
      {
        id: 'ice',
        label: 'Tingkat Es (Ice Level)',
        active: true,
        hideWhenTempHot: true,
        choices: DRINK_ICE_CHOICES
      },
      {
        id: 'sugar',
        label: 'Tingkat Gula (Sugar Level)',
        active: true,
        choices: DRINK_SUGAR_CHOICES
      }
    ],
    addons: [
      { id: 'extra_shot', label: 'Extra Espresso Shot', price: 5000, active: true },
      { id: 'oat_milk', label: 'Ganti Oat Milk', price: 8000, active: true },
      { id: 'almond_milk', label: 'Ganti Almond / Soy Milk', price: 7000, active: true },
      { id: 'whipped_cream', label: 'Whipped Cream', price: 4000, active: true },
      { id: 'flavor_syrup', label: 'Sirup Karamel / Hazelnut', price: 4000, active: true },
      { id: 'boba_jelly', label: 'Boba / Jelly', price: 4000, active: true }
    ],
    quickNotes: ['Es dipisah', 'Sedotan terpisah', 'Gelas terpisah', 'Kurangi susu']
  },
  non_coffee_drink: {
    optionGroups: [
      {
        id: 'temp',
        label: 'Suhu Penyajian',
        active: true,
        choices: DRINK_TEMP_CHOICES
      },
      {
        id: 'ice',
        label: 'Tingkat Es (Ice Level)',
        active: true,
        hideWhenTempHot: true,
        choices: DRINK_ICE_CHOICES
      },
      {
        id: 'sugar',
        label: 'Tingkat Gula (Sugar Level)',
        active: true,
        choices: DRINK_SUGAR_CHOICES
      }
    ],
    addons: [
      { id: 'boba_pearl', label: 'Boba / Brown Sugar Pearl', price: 4000, active: true },
      { id: 'cheese_foam', label: 'Cheese Foam', price: 5000, active: true },
      { id: 'grass_jelly', label: 'Jelly / Cincau', price: 4000, active: true },
      { id: 'whipped_cream', label: 'Whipped Cream', price: 4000, active: true },
      { id: 'nata_de_coco', label: 'Nata de Coco', price: 3000, active: true },
      { id: 'oat_milk', label: 'Ganti Oat Milk', price: 8000, active: true }
    ],
    quickNotes: ['Es dipisah', 'Sedotan terpisah', 'Gelas terpisah', 'Kurangi susu']
  },
  bakery_dessert: {
    optionGroups: [
      {
        id: 'serving',
        label: 'Cara Penyajian',
        active: true,
        choices: BAKERY_SERVING_CHOICES
      }
    ],
    addons: [
      { id: 'ice_cream_scoop', label: 'Es Krim Vanilla (1 Scoop)', price: 8000, active: true },
      { id: 'choco_caramel_sauce', label: 'Saus Cokelat / Karamel', price: 4000, active: true },
      { id: 'extra_butter_jam', label: 'Extra Butter / Selai', price: 4000, active: true },
      { id: 'grated_cheese', label: 'Keju Parut', price: 4000, active: true },
      { id: 'separate_box', label: 'Kotak Bungkus Terpisah', price: 0, active: true }
    ],
    quickNotes: ['Saus dipisah', 'Tanpa taburan gula', 'Kirim bareng minuman', 'Bungkus rapi']
  },
  main_food: {
    optionGroups: [
      {
        id: 'spice',
        label: 'Level Pedas',
        active: true,
        choices: FOOD_SPICE_CHOICES
      }
    ],
    addons: [
      { id: 'fried_egg', label: 'Telur Mata Sapi / Dadar', price: 5000, active: true },
      { id: 'extra_cheese', label: 'Extra Keju / Mozzarella', price: 6000, active: true },
      { id: 'extra_sambal', label: 'Extra Sambal', price: 3000, active: true },
      { id: 'extra_rice', label: 'Tambah Nasi Putih', price: 5000, active: true },
      { id: 'sambal_separate', label: 'Sambal Dipisah', price: 0, active: true },
      { id: 'no_veggies', label: 'Tanpa Bawang / Sayur', price: 0, active: true }
    ],
    quickNotes: ['Kuah dipisah', 'Jangan terlalu asin', 'Tanpa MSG', 'Alat makan lengkap']
  }
};

function normalizeOptionGroup(og, fallbackIdx = 0) {
  const rawChoices = Array.isArray(og?.choices) ? og.choices : [];
  const choices = rawChoices
    .map((c, idx) => ({
      id: String(c?.id || `choice_${fallbackIdx}_${idx}`),
      label: String(c?.label || '').trim(),
      price: Math.max(0, Number(c?.price) || 0),
      isDefault: Boolean(c?.isDefault)
    }))
    .filter((c) => c.label);

  if (choices.length > 0 && !choices.some((c) => c.isDefault)) {
    choices[0].isDefault = true;
  }

  return {
    id: String(og?.id || `opt_group_${fallbackIdx}`),
    label: String(og?.label || '').trim(),
    active: og?.active !== false,
    hideWhenTempHot: Boolean(og?.hideWhenTempHot),
    choices
  };
}

function cloneGroupConfig(groupCfg) {
  return {
    optionGroups: (groupCfg.optionGroups || []).map((og, idx) => normalizeOptionGroup(og, idx)),
    addons: (groupCfg.addons || []).map((a, idx) => ({
      id: String(a.id || `addon_${idx}`),
      label: String(a.label || '').trim(),
      price: Math.max(0, Number(a.price) || 0),
      active: a.active !== false
    })),
    quickNotes: Array.isArray(groupCfg.quickNotes)
      ? groupCfg.quickNotes.map((n) => String(n || '').trim()).filter(Boolean)
      : []
  };
}

export function createDefaultAddonConfig() {
  return {
    version: 2,
    groups: {
      coffee_drink: cloneGroupConfig(DEFAULT_GROUP_CONFIGS.coffee_drink),
      non_coffee_drink: cloneGroupConfig(DEFAULT_GROUP_CONFIGS.non_coffee_drink),
      bakery_dessert: cloneGroupConfig(DEFAULT_GROUP_CONFIGS.bakery_dessert),
      main_food: cloneGroupConfig(DEFAULT_GROUP_CONFIGS.main_food)
    },
    productOverrides: {}
  };
}

export function normalizeAddonConfig(raw) {
  const base = createDefaultAddonConfig();
  if (!raw || typeof raw !== 'object') return base;

  const rawGroups = raw.groups && typeof raw.groups === 'object' ? raw.groups : {};
  Object.keys(base.groups).forEach((groupId) => {
    const incoming = rawGroups[groupId];
    if (!incoming || typeof incoming !== 'object') return;

    let optionGroups;
    if (Array.isArray(incoming.optionGroups)) {
      optionGroups = incoming.optionGroups
        .map((og, idx) => normalizeOptionGroup(og, idx))
        .filter((og) => og.label);
    } else {
      // Migrasi aman dari format v1 (showTemp / showIce / showSugar / showServing / showSpice)
      optionGroups = base.groups[groupId].optionGroups.map((og) => {
        if (og.id === 'temp' && typeof incoming.showTemp === 'boolean') {
          return { ...og, active: incoming.showTemp };
        }
        if (og.id === 'ice' && typeof incoming.showIce === 'boolean') {
          return { ...og, active: incoming.showIce };
        }
        if (og.id === 'sugar' && typeof incoming.showSugar === 'boolean') {
          return { ...og, active: incoming.showSugar };
        }
        if (og.id === 'serving' && typeof incoming.showServing === 'boolean') {
          return { ...og, active: incoming.showServing };
        }
        if (og.id === 'spice' && typeof incoming.showSpice === 'boolean') {
          return { ...og, active: incoming.showSpice };
        }
        return og;
      });
    }

    const addons = Array.isArray(incoming.addons)
      ? incoming.addons
          .map((a, idx) => ({
            id: String(a?.id || `${groupId}_addon_${idx}`),
            label: String(a?.label || '').trim(),
            price: Math.max(0, Number(a?.price) || 0),
            active: a?.active !== false
          }))
          .filter((a) => a.label)
      : base.groups[groupId].addons;

    const quickNotes = Array.isArray(incoming.quickNotes)
      ? incoming.quickNotes.map((n) => String(n || '').trim()).filter(Boolean)
      : base.groups[groupId].quickNotes;

    base.groups[groupId] = {
      optionGroups,
      addons,
      quickNotes
    };
  });

  const rawOverrides =
    raw.productOverrides && typeof raw.productOverrides === 'object' ? raw.productOverrides : {};
  Object.entries(rawOverrides).forEach(([prodId, ov]) => {
    if (!ov || typeof ov !== 'object') return;
    const cleanAddons = Array.isArray(ov.addons)
      ? ov.addons
          .map((a, idx) => ({
            id: String(a?.id || `prod_${prodId}_addon_${idx}`),
            label: String(a?.label || '').trim(),
            price: Math.max(0, Number(a?.price) || 0),
            active: a?.active !== false
          }))
          .filter((a) => a.label)
      : [];

    const cleanOptionGroups = Array.isArray(ov.optionGroups)
      ? ov.optionGroups
          .map((og, idx) => normalizeOptionGroup(og, idx))
          .filter((og) => og.label)
      : [];

    base.productOverrides[String(prodId)] = {
      useGroupAddons: ov.useGroupAddons !== false,
      addons: cleanAddons,
      optionGroups: cleanOptionGroups
    };
  });

  return base;
}

function getAddonStorageKey(companyId) {
  const cid = String(companyId || '').trim();
  return cid ? `stocko_addon_config_v1::${cid}` : 'stocko_addon_config_v1::default';
}

export function loadWorkspaceAddonConfig(companyId) {
  try {
    const raw = localStorage.getItem(getAddonStorageKey(companyId));
    if (!raw) return createDefaultAddonConfig();
    return normalizeAddonConfig(JSON.parse(raw));
  } catch {
    return createDefaultAddonConfig();
  }
}

export function saveWorkspaceAddonConfig(companyId, config) {
  const normalized = normalizeAddonConfig(config);
  try {
    localStorage.setItem(getAddonStorageKey(companyId), JSON.stringify(normalized));
  } catch {
    // Abaikan kuota storage
  }
  return normalized;
}

export function detectProductAddonGroupId(product) {
  const cat = String(product?.category || '').toLowerCase();
  const name = String(product?.name || '').toLowerCase();
  const combined = `${cat} ${name}`;

  const isDrink =
    cat.includes('minuman') ||
    cat.includes('drink') ||
    cat.includes('beverage') ||
    cat.includes('coffee') ||
    cat.includes('kopi') ||
    cat.includes('teh') ||
    cat.includes('tea') ||
    /\b(kopi|coffee|latte|americano|espresso|cappuccino|macchiato|mocha|matcha|tea|teh|es|ice|iced|jus|juice|boba|milkshake|squash|soda|cokelat|chocolate|frappe|susu|milk)\b/i.test(
      name
    );

  if (isDrink) {
    const isCoffee = /\b(kopi|coffee|latte|americano|espresso|cappuccino|macchiato|mocha|aren)\b/i.test(
      combined
    );
    return isCoffee ? 'coffee_drink' : 'non_coffee_drink';
  }

  const isBakery =
    cat.includes('bakery') ||
    cat.includes('pastry') ||
    cat.includes('dessert') ||
    cat.includes('snack') ||
    cat.includes('kue') ||
    cat.includes('cake') ||
    /\b(croissant|cake|ciskek|cheesecake|pastry|roti|toast|waffle|pancake|donut|brownie|cookie|muffin|pudding|kentang|fries)\b/i.test(
      name
    );

  if (isBakery) return 'bakery_dessert';
  return 'main_food';
}

export function resolveMenuModifierPreset(product, addonConfig = null) {
  const cfg = normalizeAddonConfig(addonConfig);
  const groupId = detectProductAddonGroupId(product);
  const groupMeta = ADDON_GROUP_META.find((g) => g.id === groupId) || ADDON_GROUP_META[3];
  const groupCfg = cfg.groups[groupId] || cloneGroupConfig(DEFAULT_GROUP_CONFIGS.main_food);

  const prodOverride = product?.id != null ? cfg.productOverrides[String(product.id)] : null;
  const activeGroupAddons = (groupCfg.addons || []).filter((a) => a.active !== false);
  const activeProdAddons = prodOverride
    ? (prodOverride.addons || []).filter((a) => a.active !== false)
    : [];

  let resolvedAddons = activeGroupAddons;
  if (prodOverride) {
    if (prodOverride.useGroupAddons === false) {
      resolvedAddons = activeProdAddons;
    } else if (activeProdAddons.length > 0) {
      const seenLabels = new Set(activeProdAddons.map((a) => a.label.toLowerCase()));
      resolvedAddons = [
        ...activeProdAddons,
        ...activeGroupAddons.filter((a) => !seenLabels.has(a.label.toLowerCase()))
      ];
    }
  }

  // Resolve option groups (kategori + override khusus menu bila ada)
  const name = String(product?.name || '').toLowerCase();
  const isHotName = /\b(hot|panas|hangat)\b/i.test(name);

  const baseOptionGroups = (groupCfg.optionGroups || [])
    .filter((og) => og.active !== false && Array.isArray(og.choices) && og.choices.length > 0)
    .map((og) => {
      if (og.id === 'temp' && isHotName) {
        const hasHot = og.choices.some((c) => c.id === 'hot');
        if (hasHot) {
          return {
            ...og,
            choices: og.choices.map((c) => ({ ...c, isDefault: c.id === 'hot' }))
          };
        }
      }
      return og;
    });

  const prodOptionGroups = prodOverride
    ? (prodOverride.optionGroups || []).filter(
        (og) => og.active !== false && Array.isArray(og.choices) && og.choices.length > 0
      )
    : [];

  let resolvedOptionGroups = baseOptionGroups;
  if (prodOverride && prodOptionGroups.length > 0) {
    if (prodOverride.useGroupAddons === false) {
      resolvedOptionGroups = prodOptionGroups;
    } else {
      const seenOptLabels = new Set(prodOptionGroups.map((o) => o.label.toLowerCase()));
      resolvedOptionGroups = [
        ...prodOptionGroups,
        ...baseOptionGroups.filter((o) => !seenOptLabels.has(o.label.toLowerCase()))
      ];
    }
  }

  return {
    presetType: groupId,
    badgeLabel: groupMeta.badgeLabel,
    iconType: groupMeta.iconType,
    optionGroups: resolvedOptionGroups,
    addons: resolvedAddons,
    quickNotes: Array.isArray(groupCfg.quickNotes) ? groupCfg.quickNotes : []
  };
}

export function countActiveAddons(addonConfig) {
  const cfg = normalizeAddonConfig(addonConfig);
  const groupTotal = Object.values(cfg.groups).reduce(
    (sum, g) => sum + (g.addons || []).filter((a) => a.active !== false).length,
    0
  );
  const customTotal = Object.values(cfg.productOverrides).reduce(
    (sum, ov) => sum + (ov.addons || []).filter((a) => a.active !== false).length,
    0
  );
  return groupTotal + customTotal;
}
