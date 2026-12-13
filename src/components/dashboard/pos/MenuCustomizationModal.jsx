import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  X,
  Plus,
  Minus,
  Check,
  SlidersHorizontal,
  MessageSquare,
  Coffee,
  UtensilsCrossed,
  Croissant
} from 'lucide-react';
import { getProductFallbackImage } from '../../../data/simulationCatalog';

const DRINK_ICE_OPTIONS = [
  { id: 'normal_ice', label: 'Normal Ice', isDefault: true },
  { id: 'less_ice', label: 'Less Ice' },
  { id: 'no_ice', label: 'No Ice' },
  { id: 'extra_ice', label: 'Extra Ice' }
];

const DRINK_SUGAR_OPTIONS = [
  { id: 'normal_sugar', label: 'Normal Sugar (100%)', shortLabel: 'Normal Sugar', isDefault: true },
  { id: 'less_sugar', label: 'Less Sugar (50%)', shortLabel: 'Less Sugar' },
  { id: 'no_sugar', label: 'No Sugar (0%)', shortLabel: 'No Sugar' },
  { id: 'extra_sugar', label: 'Extra Sugar', shortLabel: 'Extra Sugar' }
];

const DRINK_TEMP_OPTIONS = [
  { id: 'iced', label: 'Dingin (Es)', shortLabel: 'Dingin', isDefault: true },
  { id: 'hot', label: 'Panas (Hot)', shortLabel: 'Panas' }
];

const COFFEE_ADDONS = [
  { id: 'extra_shot', label: 'Extra Espresso Shot', price: 5000 },
  { id: 'oat_milk', label: 'Ganti Oat Milk', price: 8000 },
  { id: 'almond_milk', label: 'Ganti Almond / Soy Milk', price: 7000 },
  { id: 'whipped_cream', label: 'Whipped Cream', price: 4000 },
  { id: 'flavor_syrup', label: 'Sirup Karamel / Hazelnut', price: 4000 },
  { id: 'boba_jelly', label: 'Boba / Jelly', price: 4000 }
];

const NON_COFFEE_ADDONS = [
  { id: 'boba_pearl', label: 'Boba / Brown Sugar Pearl', price: 4000 },
  { id: 'cheese_foam', label: 'Cheese Foam', price: 5000 },
  { id: 'grass_jelly', label: 'Jelly / Cincau', price: 4000 },
  { id: 'whipped_cream', label: 'Whipped Cream', price: 4000 },
  { id: 'nata_de_coco', label: 'Nata de Coco', price: 3000 },
  { id: 'oat_milk', label: 'Ganti Oat Milk', price: 8000 }
];

const BAKERY_SERVING_OPTIONS = [
  { id: 'room_temp', label: 'Suhu Ruang', shortLabel: 'Suhu Ruang', isDefault: true },
  { id: 'reheat', label: 'Hangatkan (Reheat)', shortLabel: 'Hangatkan' },
  { id: 'cut_half', label: 'Potong Jadi 2', shortLabel: 'Potong 2' }
];

const BAKERY_ADDONS = [
  { id: 'ice_cream_scoop', label: 'Es Krim Vanilla (1 Scoop)', price: 8000 },
  { id: 'choco_caramel_sauce', label: 'Saus Cokelat / Karamel', price: 4000 },
  { id: 'extra_butter_jam', label: 'Extra Butter / Selai', price: 4000 },
  { id: 'grated_cheese', label: 'Keju Parut', price: 4000 },
  { id: 'separate_box', label: 'Kotak Bungkus Terpisah', price: 0 }
];

const FOOD_SPICE_OPTIONS = [
  { id: 'no_spicy', label: 'Tidak Pedas', shortLabel: 'Tidak Pedas' },
  { id: 'medium_spicy', label: 'Sedang', shortLabel: 'Pedas Sedang', isDefault: true },
  { id: 'spicy', label: 'Pedas', shortLabel: 'Pedas' },
  { id: 'extra_spicy', label: 'Extra Pedas', shortLabel: 'Extra Pedas' }
];

const FOOD_ADDONS = [
  { id: 'fried_egg', label: 'Telur Mata Sapi / Dadar', price: 5000 },
  { id: 'extra_cheese', label: 'Extra Keju / Mozzarella', price: 6000 },
  { id: 'extra_sambal', label: 'Extra Sambal', price: 3000 },
  { id: 'extra_rice', label: 'Tambah Nasi Putih', price: 5000 },
  { id: 'sambal_separate', label: 'Sambal Dipisah', price: 0 },
  { id: 'no_veggies', label: 'Tanpa Bawang / Sayur', price: 0 }
];

function resolveMenuModifierPreset(product) {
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
    /\b(kopi|coffee|latte|americano|espresso|cappuccino|macchiato|mocha|matcha|tea|teh|es|ice|iced|jus|juice|boba|milkshake|squash|soda|cokelat|chocolate|frappe)\b/i.test(
      name
    );

  if (isDrink) {
    const isCoffee = /\b(kopi|coffee|latte|americano|espresso|cappuccino|macchiato|mocha|aren)\b/i.test(
      combined
    );
    const defaultTemp = /\b(hot|panas|hangat)\b/i.test(name) ? 'hot' : 'iced';
    return {
      presetType: isCoffee ? 'coffee_drink' : 'non_coffee_drink',
      badgeLabel: isCoffee ? 'Kustomisasi Kopi & Minuman' : 'Kustomisasi Minuman',
      iconType: 'drink',
      defaultTemp,
      tempOptions: DRINK_TEMP_OPTIONS,
      iceOptions: DRINK_ICE_OPTIONS,
      sugarOptions: DRINK_SUGAR_OPTIONS,
      addons: isCoffee ? COFFEE_ADDONS : NON_COFFEE_ADDONS,
      quickNotes: ['Es dipisah', 'Sedotan terpisah', 'Gelas terpisah', 'Kurangi susu']
    };
  }

  const isBakery =
    cat.includes('bakery') ||
    cat.includes('pastry') ||
    cat.includes('dessert') ||
    cat.includes('snack') ||
    cat.includes('kue') ||
    cat.includes('cake') ||
    /\b(croissant|cake|pastry|roti|toast|waffle|pancake|donut|brownie|cookie|muffin|pudding|kentang|fries)\b/i.test(
      name
    );

  if (isBakery) {
    return {
      presetType: 'bakery_dessert',
      badgeLabel: 'Kustomisasi Bakery & Snack',
      iconType: 'bakery',
      servingOptions: BAKERY_SERVING_OPTIONS,
      addons: BAKERY_ADDONS,
      quickNotes: ['Saus dipisah', 'Tanpa taburan gula', 'Kirim bareng minuman', 'Bungkus rapi']
    };
  }

  return {
    presetType: 'main_food',
    badgeLabel: 'Kustomisasi Makanan & Topping',
    iconType: 'food',
    spiceOptions: FOOD_SPICE_OPTIONS,
    addons: FOOD_ADDONS,
    quickNotes: ['Kuah dipisah', 'Jangan terlalu asin', 'Tanpa MSG', 'Alat makan lengkap']
  };
}

function formatCustomizationNote(selectedOptions) {
  if (!selectedOptions) return '';
  const parts = [];

  if (selectedOptions.temp && selectedOptions.temp.id !== selectedOptions.defaultTemp) {
    parts.push(selectedOptions.temp.shortLabel || selectedOptions.temp.label);
  }
  if (
    selectedOptions.ice &&
    !selectedOptions.ice.isDefault &&
    selectedOptions.temp?.id !== 'hot'
  ) {
    parts.push(selectedOptions.ice.label);
  }
  if (selectedOptions.sugar && !selectedOptions.sugar.isDefault) {
    parts.push(selectedOptions.sugar.shortLabel || selectedOptions.sugar.label);
  }
  if (selectedOptions.serving && !selectedOptions.serving.isDefault) {
    parts.push(selectedOptions.serving.shortLabel || selectedOptions.serving.label);
  }
  if (selectedOptions.spice && !selectedOptions.spice.isDefault) {
    parts.push(selectedOptions.spice.shortLabel || selectedOptions.spice.label);
  }

  const addons = Array.isArray(selectedOptions.addons) ? selectedOptions.addons : [];
  if (addons.length > 0) {
    const addonLabels = addons.map((a) =>
      a.price > 0
        ? `+${a.label} (+Rp ${Number(a.price).toLocaleString('id-ID')})`
        : a.label
    );
    parts.push(addonLabels.join(', '));
  }

  const cleanCustom = String(selectedOptions.customNote || '').trim();
  if (cleanCustom) {
    parts.push(cleanCustom);
  }

  return parts.join(' • ');
}

function buildCartKeyForCustomization(productId, selectedOptions) {
  if (!selectedOptions) return `${String(productId)}::standard`;
  const addonIds = (Array.isArray(selectedOptions.addons) ? selectedOptions.addons : [])
    .map((a) => a.id)
    .sort()
    .join(',');
  const signature = [
    selectedOptions.temp?.id || '',
    selectedOptions.temp?.id === 'hot' ? '' : selectedOptions.ice?.id || '',
    selectedOptions.sugar?.id || '',
    selectedOptions.serving?.id || '',
    selectedOptions.spice?.id || '',
    addonIds,
    String(selectedOptions.customNote || '').trim().toLowerCase()
  ].join('|');

  const isPureDefault =
    (!selectedOptions.temp || selectedOptions.temp.id === selectedOptions.defaultTemp) &&
    (!selectedOptions.ice || selectedOptions.ice.isDefault || selectedOptions.temp?.id === 'hot') &&
    (!selectedOptions.sugar || selectedOptions.sugar.isDefault) &&
    (!selectedOptions.serving || selectedOptions.serving.isDefault) &&
    (!selectedOptions.spice || selectedOptions.spice.isDefault) &&
    addonIds === '' &&
    !String(selectedOptions.customNote || '').trim();

  if (isPureDefault) return `${String(productId)}::standard`;
  return `${String(productId)}::${signature}`;
}

function MenuCustomizationContent({
  product,
  editingCartItem = null,
  maxAddableQty = 99,
  unitSuffix = 'porsi',
  onClose,
  onConfirm
}) {
  const preset = resolveMenuModifierPreset(product);
  const existing = editingCartItem?.selectedOptions || null;

  const [qty, setQty] = useState(() => (editingCartItem ? Number(editingCartItem.qty) || 1 : 1));
  const [selectedTempId, setSelectedTempId] = useState(
    () => existing?.temp?.id || preset.defaultTemp || 'iced'
  );
  const [selectedIceId, setSelectedIceId] = useState(
    () => existing?.ice?.id || 'normal_ice'
  );
  const [selectedSugarId, setSelectedSugarId] = useState(
    () => existing?.sugar?.id || 'normal_sugar'
  );
  const [selectedServingId, setSelectedServingId] = useState(
    () => existing?.serving?.id || 'room_temp'
  );
  const [selectedSpiceId, setSelectedSpiceId] = useState(
    () => existing?.spice?.id || 'medium_spicy'
  );
  const [selectedAddonIds, setSelectedAddonIds] = useState(() =>
    Array.isArray(existing?.addons) ? existing.addons.map((a) => a.id) : []
  );
  const [customNote, setCustomNote] = useState(() => existing?.customNote || '');

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const basePrice = Number(product?.basePrice ?? product?.price ?? 0);
  const selectedAddons = (preset.addons || []).filter((a) => selectedAddonIds.includes(a.id));
  const addonTotalPerUnit = selectedAddons.reduce((sum, a) => sum + (Number(a.price) || 0), 0);
  const finalUnitPrice = basePrice + addonTotalPerUnit;
  const lineTotal = finalUnitPrice * qty;
  const effectiveMaxQty = Math.max(1, Number(maxAddableQty) || 1);

  const toggleAddon = (addonId) => {
    setSelectedAddonIds((prev) =>
      prev.includes(addonId) ? prev.filter((id) => id !== addonId) : [...prev, addonId]
    );
  };

  const appendQuickNote = (chipText) => {
    setCustomNote((prev) => {
      const clean = String(prev || '').trim();
      if (!clean) return chipText;
      if (clean.toLowerCase().includes(chipText.toLowerCase())) return clean;
      return `${clean}, ${chipText}`;
    });
  };

  const handleSubmit = (useStandardOnly = false) => {
    if (useStandardOnly) {
      const stdOptions = {
        presetType: preset.presetType,
        defaultTemp: preset.defaultTemp || null,
        temp: preset.tempOptions
          ? preset.tempOptions.find((t) => t.id === preset.defaultTemp) || preset.tempOptions[0]
          : null,
        ice: preset.iceOptions ? preset.iceOptions[0] : null,
        sugar: preset.sugarOptions ? preset.sugarOptions[0] : null,
        serving: preset.servingOptions ? preset.servingOptions[0] : null,
        spice: preset.spiceOptions
          ? preset.spiceOptions.find((s) => s.isDefault) || preset.spiceOptions[0]
          : null,
        addons: [],
        customNote: ''
      };
      onConfirm?.({
        product,
        qty,
        basePrice,
        addonTotal: 0,
        finalUnitPrice: basePrice,
        selectedOptions: stdOptions,
        note: '',
        cartKey: buildCartKeyForCustomization(product.id, stdOptions),
        previousCartKey: editingCartItem?.cartKey || null
      });
      return;
    }

    const tempObj = preset.tempOptions
      ? preset.tempOptions.find((t) => t.id === selectedTempId) || preset.tempOptions[0]
      : null;
    const iceObj =
      preset.iceOptions && selectedTempId !== 'hot'
        ? preset.iceOptions.find((i) => i.id === selectedIceId) || preset.iceOptions[0]
        : null;
    const sugarObj = preset.sugarOptions
      ? preset.sugarOptions.find((s) => s.id === selectedSugarId) || preset.sugarOptions[0]
      : null;
    const servingObj = preset.servingOptions
      ? preset.servingOptions.find((s) => s.id === selectedServingId) || preset.servingOptions[0]
      : null;
    const spiceObj = preset.spiceOptions
      ? preset.spiceOptions.find((s) => s.id === selectedSpiceId) || preset.spiceOptions[0]
      : null;

    const selectedOptions = {
      presetType: preset.presetType,
      defaultTemp: preset.defaultTemp || null,
      temp: tempObj,
      ice: iceObj,
      sugar: sugarObj,
      serving: servingObj,
      spice: spiceObj,
      addons: selectedAddons,
      customNote: customNote.trim()
    };

    const note = formatCustomizationNote(selectedOptions);
    const cartKey = buildCartKeyForCustomization(product.id, selectedOptions);

    onConfirm?.({
      product,
      qty,
      basePrice,
      addonTotal: addonTotalPerUnit,
      finalUnitPrice,
      selectedOptions,
      note,
      cartKey,
      previousCartKey: editingCartItem?.cartKey || null
    });
  };

  const PresetIcon =
    preset.iconType === 'drink'
      ? Coffee
      : preset.iconType === 'bakery'
      ? Croissant
      : UtensilsCrossed;

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.96, y: 16 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.96, y: 12 }}
      transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
      className="relative w-full max-w-lg bg-white rounded-t-3xl sm:rounded-3xl border border-[#E5E5E5] shadow-2xl flex flex-col max-h-[92dvh] overflow-hidden"
    >
      {/* Header Menu */}
      <div className="shrink-0 px-5 pt-5 pb-4 bg-[#FAFAFA] border-b border-[#E5E5E5] flex items-start justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <img
            src={product.image || getProductFallbackImage(product.name, product.category)}
            alt={product.name}
            onError={(e) => {
              e.currentTarget.onerror = null;
              e.currentTarget.src = getProductFallbackImage(product.name, product.category);
            }}
            className="w-14 h-14 rounded-2xl object-cover border border-[#E5E5E5] shrink-0 bg-zinc-100"
          />
          <div className="min-w-0">
            <span className="inline-flex items-center gap-1 font-mono text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-[#FEF3C7] text-[#B45309] border border-[#FDE68A]">
              <PresetIcon size={10} />
              {preset.badgeLabel}
            </span>
            <h3 className="text-base sm:text-lg font-extrabold text-[#141414] leading-snug mt-1 truncate">
              {product.name}
            </h3>
            <div className="flex items-center gap-2 mt-0.5 text-xs">
              <span className="font-mono font-extrabold text-[#141414] tabular-nums">
                Rp {basePrice.toLocaleString('id-ID')}
              </span>
              {maxAddableQty < 999 && (
                <>
                  <span className="text-zinc-300">•</span>
                  <span className="font-mono text-[11px] font-semibold text-[#52525B] tabular-nums">
                    Tersedia maks {effectiveMaxQty} {unitSuffix}
                  </span>
                </>
              )}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup dialog kustomisasi menu"
          className="w-8 h-8 rounded-full bg-white hover:bg-zinc-100 border border-[#E5E5E5] text-[#52525B] hover:text-[#141414] flex items-center justify-center shrink-0 cursor-pointer transition-colors"
        >
          <X size={15} />
        </button>
      </div>

      {/* Scrollable Body: Pilihan Modifier & Add-on */}
      <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
        {/* Minuman: Suhu Penyajian */}
        {preset.tempOptions && (
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#52525B]">
                Suhu Penyajian
              </label>
              <span className="text-[10px] font-semibold text-zinc-400">Pilih 1</span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {preset.tempOptions.map((opt) => {
                const active = selectedTempId === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setSelectedTempId(opt.id)}
                    className={`py-2.5 px-3 rounded-xl text-xs font-bold border transition-colors cursor-pointer flex items-center justify-center gap-1.5 ${
                      active
                        ? 'bg-[#FEF3C7] border-[#F59E0B] text-[#141414]'
                        : 'bg-[#FAFAFA] border-[#E5E5E5] text-[#52525B] hover:border-zinc-300 hover:text-[#141414]'
                    }`}
                  >
                    {active && <Check size={13} className="text-[#D97706] shrink-0" />}
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Minuman Dingin: Tingkat Es (Ice Level) */}
        {preset.iceOptions && selectedTempId !== 'hot' && (
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#52525B]">
                Tingkat Es (Ice Level)
              </label>
              <span className="text-[10px] font-semibold text-zinc-400">Pilih 1</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {preset.iceOptions.map((opt) => {
                const active = selectedIceId === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setSelectedIceId(opt.id)}
                    className={`py-2 px-2.5 rounded-xl text-[11px] font-bold border transition-colors cursor-pointer text-center ${
                      active
                        ? 'bg-[#141414] border-[#141414] text-[#F59E0B]'
                        : 'bg-white border-[#E5E5E5] text-[#52525B] hover:border-zinc-300 hover:text-[#141414]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Minuman: Tingkat Gula (Sugar Level) */}
        {preset.sugarOptions && (
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#52525B]">
                Tingkat Gula (Sugar Level)
              </label>
              <span className="text-[10px] font-semibold text-zinc-400">Pilih 1</span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {preset.sugarOptions.map((opt) => {
                const active = selectedSugarId === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setSelectedSugarId(opt.id)}
                    className={`py-2 px-3 rounded-xl text-[11px] font-bold border transition-colors cursor-pointer flex items-center justify-between gap-2 ${
                      active
                        ? 'bg-[#141414] border-[#141414] text-[#F59E0B]'
                        : 'bg-white border-[#E5E5E5] text-[#52525B] hover:border-zinc-300 hover:text-[#141414]'
                    }`}
                  >
                    <span className="truncate">{opt.label}</span>
                    {active && <Check size={12} className="shrink-0" />}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Bakery / Snack: Cara Penyajian */}
        {preset.servingOptions && (
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#52525B]">
                Cara Penyajian
              </label>
              <span className="text-[10px] font-semibold text-zinc-400">Pilih 1</span>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {preset.servingOptions.map((opt) => {
                const active = selectedServingId === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setSelectedServingId(opt.id)}
                    className={`py-2 px-2.5 rounded-xl text-[11px] font-bold border transition-colors cursor-pointer text-center ${
                      active
                        ? 'bg-[#141414] border-[#141414] text-[#F59E0B]'
                        : 'bg-white border-[#E5E5E5] text-[#52525B] hover:border-zinc-300 hover:text-[#141414]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Makanan Berat: Level Pedas */}
        {preset.spiceOptions && (
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#52525B]">
                Level Pedas
              </label>
              <span className="text-[10px] font-semibold text-zinc-400">Pilih 1</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {preset.spiceOptions.map((opt) => {
                const active = selectedSpiceId === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setSelectedSpiceId(opt.id)}
                    className={`py-2 px-2.5 rounded-xl text-[11px] font-bold border transition-colors cursor-pointer text-center ${
                      active
                        ? 'bg-[#141414] border-[#141414] text-[#F59E0B]'
                        : 'bg-white border-[#E5E5E5] text-[#52525B] hover:border-zinc-300 hover:text-[#141414]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Topping & Extra Add-on (Multi-select) */}
        {preset.addons && preset.addons.length > 0 && (
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#52525B] flex items-center gap-1.5">
                <SlidersHorizontal size={11} className="text-[#D97706]" />
                Topping &amp; Extra Add-on
              </label>
              <span className="text-[10px] font-semibold text-zinc-400">
                Opsional (bisa lebih dari 1)
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {preset.addons.map((addon) => {
                const active = selectedAddonIds.includes(addon.id);
                return (
                  <button
                    key={addon.id}
                    type="button"
                    onClick={() => toggleAddon(addon.id)}
                    className={`px-3 py-2.5 rounded-xl border text-left transition-colors cursor-pointer flex items-center justify-between gap-2 ${
                      active
                        ? 'bg-[#FEF3C7] border-[#F59E0B] text-[#141414]'
                        : 'bg-[#FAFAFA] border-[#E5E5E5] text-[#141414] hover:border-zinc-300'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`w-4 h-4 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                          active
                            ? 'bg-[#141414] border-[#141414] text-[#F59E0B]'
                            : 'bg-white border-zinc-300'
                        }`}
                      >
                        {active && <Check size={11} strokeWidth={3} />}
                      </span>
                      <span className="text-xs font-bold truncate">{addon.label}</span>
                    </div>
                    <span
                      className={`font-mono text-[10px] font-extrabold shrink-0 tabular-nums ${
                        addon.price > 0 ? 'text-[#B45309]' : 'text-[#52525B]'
                      }`}
                    >
                      {addon.price > 0 ? `+Rp ${addon.price.toLocaleString('id-ID')}` : 'Gratis'}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Catatan Dapur Tambahan + Quick Chips */}
        <div className="space-y-2">
          <label className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#52525B] flex items-center gap-1.5">
            <MessageSquare size={11} className="text-[#D97706]" />
            Catatan Tambahan Dapur (Opsional)
          </label>
          {preset.quickNotes && preset.quickNotes.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {preset.quickNotes.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  onClick={() => appendQuickNote(chip)}
                  className="px-2.5 py-1 rounded-lg bg-[#FAFAFA] hover:bg-[#FEF3C7] border border-[#E5E5E5] hover:border-[#F59E0B] text-[10px] font-bold text-[#52525B] hover:text-[#141414] cursor-pointer transition-colors"
                >
                  + {chip}
                </button>
              ))}
            </div>
          )}
          <input
            type="text"
            placeholder="Tulis permintaan khusus pelanggan (misal: alergi kacang, bungkus pisah)..."
            value={customNote}
            onChange={(e) => setCustomNote(e.target.value)}
            className="w-full bg-[#FAFAFA] focus:bg-white border border-[#E5E5E5] focus:border-[#F59E0B] focus:ring-2 focus:ring-[#F59E0B]/20 rounded-xl px-3.5 py-2.5 text-xs font-semibold text-[#141414] focus:outline-none transition-all"
          />
        </div>
      </div>

      {/* Footer: Qty Stepper + Total & Tombol Tambah */}
      <div className="shrink-0 px-5 py-4 bg-[#FAFAFA] border-t border-[#E5E5E5] space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#52525B]">
              Jumlah
            </span>
            <div className="inline-flex items-center gap-1 bg-white border border-[#E5E5E5] rounded-xl p-1">
              <button
                type="button"
                onClick={() => setQty((q) => Math.max(1, q - 1))}
                aria-label="Kurangi jumlah"
                className="w-7 h-7 rounded-lg bg-[#FAFAFA] hover:bg-zinc-200/70 flex items-center justify-center text-[#141414] cursor-pointer"
              >
                <Minus size={13} />
              </button>
              <span className="font-mono text-sm font-extrabold w-7 text-center text-[#141414] tabular-nums">
                {qty}
              </span>
              <button
                type="button"
                disabled={qty >= effectiveMaxQty}
                onClick={() => setQty((q) => Math.min(effectiveMaxQty, q + 1))}
                aria-label="Tambah jumlah"
                className="w-7 h-7 rounded-lg bg-[#FAFAFA] hover:bg-zinc-200/70 disabled:opacity-40 flex items-center justify-center text-[#141414] cursor-pointer disabled:cursor-not-allowed"
              >
                <Plus size={13} />
              </button>
            </div>
          </div>

          <div className="text-right">
            {addonTotalPerUnit > 0 && (
              <p className="font-mono text-[10px] font-bold text-[#B45309] tabular-nums">
                Add-on +Rp {addonTotalPerUnit.toLocaleString('id-ID')}/porsi
              </p>
            )}
            <p className="font-mono text-base sm:text-lg font-extrabold text-[#141414] tabular-nums">
              Rp {lineTotal.toLocaleString('id-ID')}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {!editingCartItem && (
            <button
              type="button"
              onClick={() => handleSubmit(true)}
              className="px-3.5 py-3 rounded-xl bg-white hover:bg-zinc-100 border border-[#E5E5E5] text-[#141414] text-xs font-bold cursor-pointer transition-colors shrink-0"
            >
              Standar Saja
            </button>
          )}
          <button
            type="button"
            onClick={() => handleSubmit(false)}
            className="flex-1 py-3 px-4 rounded-xl bg-[#F59E0B] hover:bg-[#D97706] text-[#141414] text-xs font-extrabold shadow-sm cursor-pointer transition-all active:scale-[0.99] tabular-nums"
          >
            {editingCartItem
              ? `Simpan Perubahan • Rp ${lineTotal.toLocaleString('id-ID')}`
              : `Tambahkan ke Keranjang • Rp ${lineTotal.toLocaleString('id-ID')}`}
          </button>
        </div>
      </div>
    </motion.div>
  );
}

export default function MenuCustomizationModal({
  isOpen,
  product,
  editingCartItem = null,
  maxAddableQty = 99,
  unitSuffix = 'porsi',
  onClose,
  onConfirm
}) {
  return (
    <AnimatePresence>
      {isOpen && product && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="absolute inset-0 bg-[#141414]/45 backdrop-blur-[3px] cursor-pointer"
          />
          <MenuCustomizationContent
            key={`${product.id}-${editingCartItem?.cartKey || 'new'}`}
            product={product}
            editingCartItem={editingCartItem}
            maxAddableQty={maxAddableQty}
            unitSuffix={unitSuffix}
            onClose={onClose}
            onConfirm={onConfirm}
          />
        </div>
      )}
    </AnimatePresence>
  );
}
