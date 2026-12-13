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
import { resolveMenuModifierPreset } from '../../../utils/menuAddonConfig';

function getDefaultChoice(optionGroup) {
  const choices = Array.isArray(optionGroup?.choices) ? optionGroup.choices : [];
  return choices.find((c) => c.isDefault) || choices[0] || null;
}

function isTempSelectedHot(optionGroups, choiceMap) {
  const tempGroup = (optionGroups || []).find((og) => og.id === 'temp');
  if (!tempGroup) return false;
  const selectedId = choiceMap?.[tempGroup.id];
  const chosen = (tempGroup.choices || []).find((c) => c.id === selectedId);
  if (!chosen) return false;
  return chosen.id === 'hot' || /\b(hot|panas)\b/i.test(chosen.label || '');
}

function formatCustomizationNote(selectedOptions) {
  if (!selectedOptions) return '';
  const parts = [];

  const optSelections = Array.isArray(selectedOptions.optionEntries)
    ? selectedOptions.optionEntries
    : [];
  optSelections.forEach((entry) => {
    if (!entry?.choice) return;
    const price = Number(entry.choice.price) || 0;
    if (!entry.choice.isDefault || price > 0) {
      parts.push(
        price > 0
          ? `${entry.choice.label} (+Rp ${price.toLocaleString('id-ID')})`
          : entry.choice.label
      );
    }
  });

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

  const optEntries = Array.isArray(selectedOptions.optionEntries)
    ? selectedOptions.optionEntries
    : [];
  const addonIds = (Array.isArray(selectedOptions.addons) ? selectedOptions.addons : [])
    .map((a) => a.id)
    .sort()
    .join(',');

  const nonDefaultOpts = optEntries
    .filter((entry) => entry?.choice && (!entry.choice.isDefault || Number(entry.choice.price) > 0))
    .map((entry) => `${entry.groupId}:${entry.choice.id}`)
    .sort()
    .join(',');

  const cleanNote = String(selectedOptions.customNote || '').trim().toLowerCase();

  if (!nonDefaultOpts && !addonIds && !cleanNote) {
    return `${String(productId)}::standard`;
  }

  return `${String(productId)}::${nonDefaultOpts}|${addonIds}|${cleanNote}`;
}

function MenuCustomizationContent({
  product,
  editingCartItem = null,
  maxAddableQty = 99,
  unitSuffix = 'porsi',
  mode = 'pos',
  addonConfig = null,
  onClose,
  onConfirm
}) {
  const preset = resolveMenuModifierPreset(product, addonConfig);
  const existing = editingCartItem?.selectedOptions || null;

  const [qty, setQty] = useState(() => (editingCartItem ? Number(editingCartItem.qty) || 1 : 1));
  const [selectedChoiceMap, setSelectedChoiceMap] = useState(() => {
    const map = {};
    const existingMap = existing?.optionSelections || {};
    (preset.optionGroups || []).forEach((og) => {
      const savedChoiceId = existingMap[og.id];
      const matchedSaved = savedChoiceId
        ? (og.choices || []).find((c) => c.id === savedChoiceId)
        : null;
      const fallback = getDefaultChoice(og);
      if (matchedSaved) {
        map[og.id] = matchedSaved.id;
      } else if (fallback) {
        map[og.id] = fallback.id;
      }
    });
    return map;
  });

  const [selectedAddonIds, setSelectedAddonIds] = useState(() =>
    Array.isArray(existing?.addons) ? existing.addons.map((a) => a.id) : []
  );
  const [customNote, setCustomNote] = useState(() => existing?.customNote || '');

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [onClose]);

  const tempHot = isTempSelectedHot(preset.optionGroups, selectedChoiceMap);
  const visibleOptionGroups = (preset.optionGroups || []).filter(
    (og) => !(og.hideWhenTempHot && tempHot)
  );

  const selectedOptionEntries = visibleOptionGroups
    .map((og) => {
      const chosenId = selectedChoiceMap[og.id];
      const choice = (og.choices || []).find((c) => c.id === chosenId) || getDefaultChoice(og);
      return choice ? { groupId: og.id, groupLabel: og.label, choice } : null;
    })
    .filter(Boolean);

  const basePrice = Number(product?.basePrice ?? product?.price ?? 0);
  const optionExtraPerUnit = selectedOptionEntries.reduce(
    (sum, entry) => sum + (Number(entry.choice?.price) || 0),
    0
  );
  const selectedAddons = (preset.addons || []).filter((a) => selectedAddonIds.includes(a.id));
  const multiAddonPerUnit = selectedAddons.reduce((sum, a) => sum + (Number(a.price) || 0), 0);
  const addonTotalPerUnit = optionExtraPerUnit + multiAddonPerUnit;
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
      const stdChoiceMap = {};
      (preset.optionGroups || []).forEach((og) => {
        const def = getDefaultChoice(og);
        if (def) stdChoiceMap[og.id] = def.id;
      });
      const stdTempHot = isTempSelectedHot(preset.optionGroups, stdChoiceMap);
      const stdEntries = (preset.optionGroups || [])
        .filter((og) => !(og.hideWhenTempHot && stdTempHot))
        .map((og) => {
          const def = getDefaultChoice(og);
          return def ? { groupId: og.id, groupLabel: og.label, choice: def } : null;
        })
        .filter(Boolean);

      const stdExtra = stdEntries.reduce(
        (sum, entry) => sum + (Number(entry.choice?.price) || 0),
        0
      );

      const stdOptions = {
        presetType: preset.presetType,
        optionSelections: stdChoiceMap,
        optionEntries: stdEntries,
        addons: [],
        customNote: ''
      };

      onConfirm?.({
        product,
        qty,
        basePrice,
        addonTotal: stdExtra,
        finalUnitPrice: basePrice + stdExtra,
        selectedOptions: stdOptions,
        note: formatCustomizationNote(stdOptions),
        cartKey: buildCartKeyForCustomization(product.id, stdOptions),
        previousCartKey: editingCartItem?.cartKey || null
      });
      return;
    }

    const selectedOptions = {
      presetType: preset.presetType,
      optionSelections: selectedChoiceMap,
      optionEntries: selectedOptionEntries,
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
      {/* Mobile Bottom Sheet Handle */}
      <div className="sm:hidden shrink-0 pt-2.5 pb-1 bg-[#FAFAFA] flex justify-center">
        <span className="w-10 h-1 rounded-full bg-zinc-300" />
      </div>

      {/* Header Menu */}
      <div className="shrink-0 px-5 pt-3 sm:pt-5 pb-4 bg-[#FAFAFA] border-b border-[#E5E5E5] flex items-start justify-between gap-3">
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

      {/* Scrollable Body: Grup Pilihan Dinamis & Add-On */}
      <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
        {visibleOptionGroups.map((og) => {
          const choices = og.choices || [];
          const selectedId = selectedChoiceMap[og.id] || getDefaultChoice(og)?.id;
          const colClass =
            choices.length <= 2
              ? 'grid-cols-2'
              : choices.length === 3
              ? 'grid-cols-3'
              : 'grid-cols-2 sm:grid-cols-4';

          return (
            <div key={og.id} className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#52525B]">
                  {og.label}
                </label>
                <span className="text-[10px] font-semibold text-zinc-400">Pilih 1</span>
              </div>
              <div className={`grid ${colClass} gap-2`}>
                {choices.map((opt) => {
                  const active = selectedId === opt.id;
                  const extraPrice = Number(opt.price) || 0;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() =>
                        setSelectedChoiceMap((prev) => ({
                          ...prev,
                          [og.id]: opt.id
                        }))
                      }
                      className={`py-2 px-2.5 rounded-xl text-[11px] font-bold border transition-colors cursor-pointer flex flex-col items-center justify-center gap-0.5 text-center ${
                        active
                          ? 'bg-[#141414] border-[#141414] text-[#F59E0B]'
                          : 'bg-white border-[#E5E5E5] text-[#52525B] hover:border-zinc-300 hover:text-[#141414]'
                      }`}
                    >
                      <span className="leading-snug">{opt.label}</span>
                      {extraPrice > 0 && (
                        <span
                          className={`font-mono text-[9px] font-extrabold tabular-nums ${
                            active ? 'text-amber-200' : 'text-[#B45309]'
                          }`}
                        >
                          +Rp {extraPrice.toLocaleString('id-ID')}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}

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
            {mode === 'customer'
              ? 'Catatan Pesanan (Opsional)'
              : 'Catatan Tambahan Dapur (Opsional)'}
          </label>
          {preset.quickNotes && preset.quickNotes.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {preset.quickNotes.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  onClick={() => appendQuickNote(chip)}
                  className="px-2.5 py-1.5 rounded-lg bg-[#FAFAFA] hover:bg-[#FEF3C7] border border-[#E5E5E5] hover:border-[#F59E0B] text-[11px] font-semibold text-[#52525B] hover:text-[#141414] cursor-pointer transition-colors"
                >
                  + {chip}
                </button>
              ))}
            </div>
          )}
          <input
            type="text"
            placeholder={
              mode === 'customer'
                ? 'Tulis permintaan khusus Anda (misal: alergi kacang, es dipisah)...'
                : 'Tulis permintaan khusus pelanggan (misal: alergi kacang, bungkus pisah)...'
            }
            value={customNote}
            onChange={(e) => setCustomNote(e.target.value)}
            className="w-full bg-[#FAFAFA] focus:bg-white border border-[#E5E5E5] focus:border-[#F59E0B] focus:ring-2 focus:ring-[#F59E0B]/20 rounded-xl px-3.5 py-2.5 text-xs font-medium text-[#141414] focus:outline-none transition-all"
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
                Tambahan +Rp {addonTotalPerUnit.toLocaleString('id-ID')}/porsi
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
  mode = 'pos',
  addonConfig = null,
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
            mode={mode}
            addonConfig={addonConfig}
            onClose={onClose}
            onConfirm={onConfirm}
          />
        </div>
      )}
    </AnimatePresence>
  );
}
