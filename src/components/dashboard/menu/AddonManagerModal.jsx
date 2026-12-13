import { useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  X,
  Plus,
  Edit3,
  Trash2,
  SlidersHorizontal,
  Coffee,
  Croissant,
  UtensilsCrossed,
  RotateCcw,
  MessageSquare,
  Search,
  Layers,
  ChevronDown,
  ChevronUp,
  Star
} from 'lucide-react';
import {
  ADDON_GROUP_META,
  DEFAULT_GROUP_CONFIGS,
  QUICK_OPTION_GROUP_PRESETS,
  normalizeAddonConfig,
  detectProductAddonGroupId
} from '../../../utils/menuAddonConfig';
import { useNotify } from '../../common/NotificationContext';

function createLocalId(prefix = 'id') {
  return `${prefix}_${new Date().getTime()}_${Math.random().toString(36).slice(2, 6)}`;
}

function GroupIcon({ iconType, size = 14 }) {
  if (iconType === 'drink') return <Coffee size={size} />;
  if (iconType === 'bakery') return <Croissant size={size} />;
  return <UtensilsCrossed size={size} />;
}

/**
 * Editor reusable untuk "Opsi Pilihan Pelanggan" (Pilih 1),
 * mendukung edit nama grup, tambah/ubah/hapus pilihan, harga tambahan opsional,
 * penentuan pilihan standar (default), serta tambah grup pilihan baru (preset atau kustom).
 */
function OptionGroupsEditor({
  optionGroups = [],
  onChange,
  title = 'Opsi Pilihan Pelanggan (Pilih 1)',
  emptyText = 'Belum ada grup pilihan. Tambahkan grup seperti Level Pedas, Ukuran Gelas, atau Pilihan Kuah.'
}) {
  const [expandedGroupId, setExpandedGroupId] = useState(null);
  const [isAddingGroup, setIsAddingGroup] = useState(false);
  const [newGroupLabel, setNewGroupLabel] = useState('');
  const [newGroupChoicesText, setNewGroupChoicesText] = useState('');

  // State tambah/edit pilihan di dalam grup yang sedang dibuka
  const [newChoiceLabel, setNewChoiceLabel] = useState('');
  const [newChoicePrice, setNewChoicePrice] = useState('');
  const [editingChoiceKey, setEditingChoiceKey] = useState(null);
  const [editChoiceLabel, setEditChoiceLabel] = useState('');
  const [editChoicePrice, setEditChoicePrice] = useState('');

  const updateGroup = (groupId, updater) => {
    onChange(optionGroups.map((og) => (og.id === groupId ? updater(og) : og)));
  };

  const handleToggleActive = (groupId) => {
    updateGroup(groupId, (og) => ({ ...og, active: og.active === false }));
  };

  const handleDeleteGroup = (groupId) => {
    onChange(optionGroups.filter((og) => og.id !== groupId));
    if (expandedGroupId === groupId) setExpandedGroupId(null);
  };

  const handleRenameGroup = (groupId, nextLabel) => {
    updateGroup(groupId, (og) => ({ ...og, label: nextLabel }));
  };

  const handleSetDefaultChoice = (groupId, choiceId) => {
    updateGroup(groupId, (og) => ({
      ...og,
      choices: (og.choices || []).map((c) => ({ ...c, isDefault: c.id === choiceId }))
    }));
  };

  const handleAddChoice = (e, groupId) => {
    e.preventDefault();
    const label = newChoiceLabel.trim();
    if (!label) return;
    const price = Math.max(0, Number(String(newChoicePrice || '0').replace(/[^\d]/g, '')) || 0);
    const id = createLocalId('ch');

    updateGroup(groupId, (og) => {
      const existing = og.choices || [];
      return {
        ...og,
        choices: [...existing, { id, label, price, isDefault: existing.length === 0 }]
      };
    });
    setNewChoiceLabel('');
    setNewChoicePrice('');
  };

  const handleSaveChoiceEdit = (groupId, choiceId) => {
    const label = editChoiceLabel.trim();
    if (!label) return;
    const price = Math.max(0, Number(String(editChoicePrice || '0').replace(/[^\d]/g, '')) || 0);
    updateGroup(groupId, (og) => ({
      ...og,
      choices: (og.choices || []).map((c) => (c.id === choiceId ? { ...c, label, price } : c))
    }));
    setEditingChoiceKey(null);
  };

  const handleDeleteChoice = (groupId, choiceId) => {
    updateGroup(groupId, (og) => {
      const remaining = (og.choices || []).filter((c) => c.id !== choiceId);
      if (remaining.length > 0 && !remaining.some((c) => c.isDefault)) {
        remaining[0] = { ...remaining[0], isDefault: true };
      }
      return { ...og, choices: remaining };
    });
    if (editingChoiceKey === `${groupId}:${choiceId}`) {
      setEditingChoiceKey(null);
    }
  };

  const handleCreatePresetGroup = (preset) => {
    const exists = optionGroups.some(
      (og) => og.label.toLowerCase() === preset.label.toLowerCase()
    );
    const suffix = exists ? ` (${optionGroups.length + 1})` : '';
    const newId = createLocalId('opt');
    const newGroup = {
      id: newId,
      label: `${preset.label}${suffix}`,
      active: true,
      hideWhenTempHot: false,
      choices: preset.choices.map((c, idx) => ({
        id: `${newId}_c${idx}`,
        label: c.label,
        price: Number(c.price) || 0,
        isDefault: Boolean(c.isDefault)
      }))
    };
    onChange([...optionGroups, newGroup]);
    setExpandedGroupId(newId);
    setIsAddingGroup(false);
  };

  const handleCreateCustomGroup = (e) => {
    e.preventDefault();
    const label = newGroupLabel.trim();
    if (!label) return;
    const parsedChoices = newGroupChoicesText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const choiceList = parsedChoices.length > 0 ? parsedChoices : ['Standar', 'Pilihan 2'];
    const newId = createLocalId('opt');
    const newGroup = {
      id: newId,
      label,
      active: true,
      hideWhenTempHot: false,
      choices: choiceList.map((chLabel, idx) => ({
        id: `${newId}_c${idx}`,
        label: chLabel,
        price: 0,
        isDefault: idx === 0
      }))
    };
    onChange([...optionGroups, newGroup]);
    setNewGroupLabel('');
    setNewGroupChoicesText('');
    setExpandedGroupId(newId);
    setIsAddingGroup(false);
  };

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[11px] font-bold uppercase tracking-wider text-[#52525B]">
          {title}
        </span>
        <button
          type="button"
          onClick={() => setIsAddingGroup((prev) => !prev)}
          className="h-7 px-2.5 rounded-lg bg-[#FFFBEB] hover:bg-[#FEF3C7] border border-[#FDE68A] text-[#B45309] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer transition-colors"
        >
          <Plus size={12} />
          <span>{isAddingGroup ? 'Tutup Form' : 'Tambah Grup Pilihan'}</span>
        </button>
      </div>

      {/* Panel Tambah Grup Pilihan Baru */}
      {isAddingGroup && (
        <div className="bg-[#FAFAFA] border border-[#F59E0B] rounded-xl p-3 space-y-2.5">
          <div className="space-y-1.5">
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#52525B] block">
              Template Cepat (1 Klik)
            </span>
            <div className="flex flex-wrap gap-1.5">
              {QUICK_OPTION_GROUP_PRESETS.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => handleCreatePresetGroup(preset)}
                  className="px-2.5 py-1 rounded-lg bg-white hover:bg-[#FEF3C7] border border-[#E5E5E5] hover:border-[#F59E0B] text-[11px] font-semibold text-[#141414] cursor-pointer transition-colors"
                >
                  + {preset.label}
                </button>
              ))}
            </div>
          </div>

          <form onSubmit={handleCreateCustomGroup} className="pt-2 border-t border-zinc-200/80 space-y-2">
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#52525B] block">
              Atau Buat Grup Pilihan Sendiri
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                type="text"
                value={newGroupLabel}
                onChange={(e) => setNewGroupLabel(e.target.value)}
                placeholder="Nama grup (misal: Pilihan Sambal)"
                className="h-9 bg-white border border-[#E5E5E5] focus:border-[#F59E0B] rounded-lg px-3 text-xs font-medium text-[#141414] focus:outline-none"
              />
              <input
                type="text"
                value={newGroupChoicesText}
                onChange={(e) => setNewGroupChoicesText(e.target.value)}
                placeholder="Isi pilihan, pisah koma (misal: Matah, Bawang, Ijo)"
                className="h-9 bg-white border border-[#E5E5E5] focus:border-[#F59E0B] rounded-lg px-3 text-xs font-medium text-[#141414] focus:outline-none"
              />
            </div>
            <div className="flex justify-end">
              <button
                type="submit"
                className="h-8 px-3.5 rounded-lg bg-[#141414] hover:bg-zinc-800 text-[#F59E0B] text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus size={13} /> Buat Grup Pilihan
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Daftar Grup Pilihan */}
      {optionGroups.length === 0 ? (
        <p className="text-xs text-[#52525B] bg-[#FAFAFA] border border-dashed border-[#E5E5E5] rounded-xl p-3.5 text-center">
          {emptyText}
        </p>
      ) : (
        <div className="space-y-2">
          {optionGroups.map((og) => {
            const isExpanded = expandedGroupId === og.id;
            const isActive = og.active !== false;
            const defaultChoice =
              (og.choices || []).find((c) => c.isDefault) || (og.choices || [])[0];

            return (
              <div
                key={og.id}
                className={`border rounded-xl overflow-hidden transition-colors ${
                  isExpanded
                    ? 'border-[#F59E0B] bg-white'
                    : isActive
                    ? 'border-[#E5E5E5] bg-[#FAFAFA]'
                    : 'border-[#E5E5E5] bg-[#FAFAFA] opacity-70'
                }`}
              >
                {/* Baris Ringkas Grup */}
                <div className="px-3 py-2.5 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => handleToggleActive(og.id)}
                      className={`h-6 px-2 rounded-md text-[10px] font-bold border shrink-0 cursor-pointer transition-colors ${
                        isActive
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : 'bg-zinc-100 text-zinc-500 border-zinc-200'
                      }`}
                    >
                      {isActive ? 'Aktif' : 'Nonaktif'}
                    </button>

                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold text-[#141414] truncate">{og.label}</p>
                      <p className="text-[10px] text-[#52525B] truncate">
                        {(og.choices || []).length} pilihan
                        {defaultChoice ? ` • Standar: ${defaultChoice.label}` : ''}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setExpandedGroupId(isExpanded ? null : og.id);
                        setEditingChoiceKey(null);
                        setNewChoiceLabel('');
                        setNewChoicePrice('');
                      }}
                      className={`h-7 px-2.5 rounded-lg text-[11px] font-semibold border inline-flex items-center gap-1 cursor-pointer transition-colors ${
                        isExpanded
                          ? 'bg-[#141414] border-[#141414] text-[#F59E0B]'
                          : 'bg-white border-[#E5E5E5] text-[#141414] hover:border-zinc-300'
                      }`}
                    >
                      <span>{isExpanded ? 'Tutup' : 'Atur Isi'}</span>
                      {isExpanded ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
                    </button>

                    <button
                      type="button"
                      onClick={() => handleDeleteGroup(og.id)}
                      title={`Hapus grup ${og.label}`}
                      className="w-7 h-7 rounded-lg bg-white hover:bg-red-50 border border-[#E5E5E5] hover:border-red-200 text-red-600 flex items-center justify-center cursor-pointer"
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                </div>

                {/* Area Editor Detail Pilihan */}
                {isExpanded && (
                  <div className="px-3 pb-3 pt-2.5 border-t border-zinc-100 bg-white space-y-3">
                    <div className="space-y-1">
                      <label className="text-[10px] font-bold uppercase tracking-wider text-[#52525B] block">
                        Nama Grup Pilihan
                      </label>
                      <input
                        type="text"
                        value={og.label}
                        onChange={(e) => handleRenameGroup(og.id, e.target.value)}
                        className="w-full h-8 bg-[#FAFAFA] focus:bg-white border border-[#E5E5E5] focus:border-[#F59E0B] rounded-lg px-2.5 text-xs font-bold text-[#141414] focus:outline-none"
                      />
                    </div>

                    {/* Daftar Pilihan di Dalam Grup */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-[#52525B]">
                        <span>Daftar Pilihan</span>
                        <span className="font-normal normal-case text-zinc-400">
                          Klik bintang untuk jadikan standar
                        </span>
                      </div>

                      <div className="divide-y divide-zinc-100 border border-[#E5E5E5] rounded-xl overflow-hidden">
                        {(og.choices || []).map((ch) => {
                          const rowKey = `${og.id}:${ch.id}`;
                          const isEditing = editingChoiceKey === rowKey;

                          return (
                            <div
                              key={ch.id}
                              className="px-2.5 py-2 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                            >
                              {isEditing ? (
                                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-1.5 flex-1">
                                  <input
                                    type="text"
                                    value={editChoiceLabel}
                                    onChange={(e) => setEditChoiceLabel(e.target.value)}
                                    className="flex-1 h-7 bg-white border border-[#F59E0B] rounded-md px-2 text-xs font-semibold text-[#141414] focus:outline-none"
                                  />
                                  <div className="flex items-center gap-1.5">
                                    <div className="relative w-24">
                                      <span className="absolute left-2 top-1/2 -translate-y-1/2 text-[10px] font-mono text-zinc-400">
                                        Rp
                                      </span>
                                      <input
                                        type="text"
                                        inputMode="numeric"
                                        value={editChoicePrice}
                                        onChange={(e) =>
                                          setEditChoicePrice(e.target.value.replace(/[^\d]/g, ''))
                                        }
                                        className="w-full h-7 bg-white border border-[#F59E0B] rounded-md pl-6 pr-2 text-xs font-mono font-bold text-[#141414] tabular-nums focus:outline-none"
                                      />
                                    </div>
                                    <button
                                      type="button"
                                      onClick={() => handleSaveChoiceEdit(og.id, ch.id)}
                                      className="h-7 px-2 rounded-md bg-[#141414] text-[#F59E0B] text-[11px] font-bold cursor-pointer"
                                    >
                                      Simpan
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setEditingChoiceKey(null)}
                                      className="h-7 px-2 rounded-md border border-[#E5E5E5] text-[#52525B] text-[11px] font-semibold cursor-pointer"
                                    >
                                      Batal
                                    </button>
                                  </div>
                                </div>
                              ) : (
                                <>
                                  <div className="flex items-center gap-2 min-w-0">
                                    <button
                                      type="button"
                                      onClick={() => handleSetDefaultChoice(og.id, ch.id)}
                                      title={
                                        ch.isDefault
                                          ? 'Pilihan standar saat ini'
                                          : 'Jadikan pilihan standar'
                                      }
                                      className={`w-6 h-6 rounded-md border flex items-center justify-center shrink-0 cursor-pointer transition-colors ${
                                        ch.isDefault
                                          ? 'bg-[#FEF3C7] border-[#F59E0B] text-[#B45309]'
                                          : 'bg-[#FAFAFA] border-[#E5E5E5] text-zinc-300 hover:text-[#D97706]'
                                      }`}
                                    >
                                      <Star
                                        size={11}
                                        className={ch.isDefault ? 'fill-[#F59E0B]' : ''}
                                      />
                                    </button>
                                    <span className="text-xs font-semibold text-[#141414] truncate">
                                      {ch.label}
                                    </span>
                                    {ch.isDefault && (
                                      <span className="text-[9px] font-bold uppercase tracking-wider bg-[#FEF3C7] text-[#B45309] px-1.5 py-0.5 rounded shrink-0">
                                        Standar
                                      </span>
                                    )}
                                  </div>

                                  <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0">
                                    <span
                                      className={`font-mono text-[11px] font-bold tabular-nums ${
                                        ch.price > 0 ? 'text-[#B45309]' : 'text-[#52525B]'
                                      }`}
                                    >
                                      {ch.price > 0
                                        ? `+Rp ${Number(ch.price).toLocaleString('id-ID')}`
                                        : 'Gratis'}
                                    </span>
                                    <div className="flex items-center gap-1">
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setEditingChoiceKey(rowKey);
                                          setEditChoiceLabel(ch.label);
                                          setEditChoicePrice(String(ch.price ?? 0));
                                        }}
                                        title="Edit pilihan"
                                        className="w-6 h-6 rounded-md bg-[#FAFAFA] hover:bg-zinc-100 border border-[#E5E5E5] text-[#52525B] flex items-center justify-center cursor-pointer"
                                      >
                                        <Edit3 size={11} />
                                      </button>
                                      <button
                                        type="button"
                                        disabled={(og.choices || []).length <= 1}
                                        onClick={() => handleDeleteChoice(og.id, ch.id)}
                                        title={
                                          (og.choices || []).length <= 1
                                            ? 'Minimal 1 pilihan diperlukan'
                                            : 'Hapus pilihan'
                                        }
                                        className="w-6 h-6 rounded-md bg-white hover:bg-red-50 disabled:opacity-35 border border-[#E5E5E5] hover:border-red-200 text-red-600 flex items-center justify-center cursor-pointer disabled:cursor-not-allowed"
                                      >
                                        <Trash2 size={11} />
                                      </button>
                                    </div>
                                  </div>
                                </>
                              )}
                            </div>
                          );
                        })}
                      </div>

                      {/* Form Tambah Pilihan ke Grup */}
                      <form
                        onSubmit={(e) => handleAddChoice(e, og.id)}
                        className="flex flex-col sm:flex-row gap-1.5 pt-1"
                      >
                        <input
                          type="text"
                          value={newChoiceLabel}
                          onChange={(e) => setNewChoiceLabel(e.target.value)}
                          placeholder="Tambah pilihan (misal: Level 5 / Large)..."
                          className="flex-1 h-8 bg-[#FAFAFA] focus:bg-white border border-[#E5E5E5] focus:border-[#F59E0B] rounded-lg px-2.5 text-xs font-medium text-[#141414] focus:outline-none"
                        />
                        <div className="flex items-center gap-1.5">
                          <div className="relative flex-1 sm:w-28">
                            <span className="absolute left-2 top-1/2 -translate-y-1/2 text-[10px] font-mono text-zinc-400">
                              Rp
                            </span>
                            <input
                              type="text"
                              inputMode="numeric"
                              value={newChoicePrice}
                              onChange={(e) =>
                                setNewChoicePrice(e.target.value.replace(/[^\d]/g, ''))
                              }
                              placeholder="0 = Gratis"
                              className="w-full h-8 bg-[#FAFAFA] focus:bg-white border border-[#E5E5E5] focus:border-[#F59E0B] rounded-lg pl-6 pr-2 text-xs font-mono font-bold text-[#141414] tabular-nums focus:outline-none"
                            />
                          </div>
                          <button
                            type="submit"
                            className="h-8 px-3 rounded-lg bg-[#141414] hover:bg-zinc-800 text-[#F59E0B] text-xs font-bold inline-flex items-center gap-1 cursor-pointer shrink-0"
                          >
                            <Plus size={12} /> Tambah
                          </button>
                        </div>
                      </form>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function AddonManagerContent({ addonConfig, products = [], onClose, onSave }) {
  const { showConfirm, showAlert } = useNotify();
  const [draft, setDraft] = useState(() => normalizeAddonConfig(addonConfig));
  const [activeTab, setActiveTab] = useState('categories'); // 'categories' | 'per_menu'
  const [selectedGroupId, setSelectedGroupId] = useState('coffee_drink');
  const [newAddonLabel, setNewAddonLabel] = useState('');
  const [newAddonPrice, setNewAddonPrice] = useState('');
  const [newQuickNote, setNewQuickNote] = useState('');
  const [editingAddonId, setEditingAddonId] = useState(null);
  const [editLabel, setEditLabel] = useState('');
  const [editPrice, setEditPrice] = useState('');

  // State tab Khusus Per Menu
  const [menuSearch, setMenuSearch] = useState('');
  const [selectedProductId, setSelectedProductId] = useState(() =>
    products.length > 0 ? String(products[0].id) : ''
  );
  const [newMenuAddonLabel, setNewMenuAddonLabel] = useState('');
  const [newMenuAddonPrice, setNewMenuAddonPrice] = useState('');
  const [editingMenuAddonId, setEditingMenuAddonId] = useState(null);
  const [editMenuLabel, setEditMenuLabel] = useState('');
  const [editMenuPrice, setEditMenuPrice] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && !isSaving) onClose?.();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [onClose, isSaving]);

  const activeGroupMeta =
    ADDON_GROUP_META.find((g) => g.id === selectedGroupId) || ADDON_GROUP_META[0];
  const activeGroupCfg = draft.groups[selectedGroupId] || DEFAULT_GROUP_CONFIGS.coffee_drink;

  const filteredProducts = useMemo(() => {
    const q = menuSearch.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (p) =>
        String(p.name || '').toLowerCase().includes(q) ||
        String(p.category || '').toLowerCase().includes(q)
    );
  }, [products, menuSearch]);

  const effectiveSelectedProduct = useMemo(() => {
    if (products.length === 0) return null;
    return (
      products.find((p) => String(p.id) === String(selectedProductId)) ||
      filteredProducts[0] ||
      products[0]
    );
  }, [products, filteredProducts, selectedProductId]);

  const selectedProdKey = effectiveSelectedProduct ? String(effectiveSelectedProduct.id) : '';
  const selectedProdOverride = selectedProdKey
    ? draft.productOverrides[selectedProdKey] || {
        useGroupAddons: true,
        addons: [],
        optionGroups: []
      }
    : { useGroupAddons: true, addons: [], optionGroups: [] };

  const selectedProdGroupLabel = effectiveSelectedProduct
    ? ADDON_GROUP_META.find((g) => g.id === detectProductAddonGroupId(effectiveSelectedProduct))
        ?.label || 'Makanan Berat'
    : '';

  // --- Handlers Tab Per Kategori ---
  const handleChangeGroupOptionGroups = (nextOptionGroups) => {
    setDraft((prev) => ({
      ...prev,
      groups: {
        ...prev.groups,
        [selectedGroupId]: {
          ...prev.groups[selectedGroupId],
          optionGroups: nextOptionGroups
        }
      }
    }));
  };

  const handleAddGroupAddon = (e) => {
    e.preventDefault();
    const label = newAddonLabel.trim();
    if (!label) {
      showAlert({
        title: 'Nama Add-On Kosong',
        message: 'Masukkan nama add-on atau topping terlebih dahulu.',
        variant: 'warning'
      });
      return;
    }
    const price = Math.max(0, Number(String(newAddonPrice || '0').replace(/[^\d]/g, '')) || 0);
    const id = createLocalId('addon');

    setDraft((prev) => ({
      ...prev,
      groups: {
        ...prev.groups,
        [selectedGroupId]: {
          ...prev.groups[selectedGroupId],
          addons: [
            ...(prev.groups[selectedGroupId]?.addons || []),
            { id, label, price, active: true }
          ]
        }
      }
    }));
    setNewAddonLabel('');
    setNewAddonPrice('');
  };

  const handleToggleGroupAddonActive = (addonId) => {
    setDraft((prev) => ({
      ...prev,
      groups: {
        ...prev.groups,
        [selectedGroupId]: {
          ...prev.groups[selectedGroupId],
          addons: (prev.groups[selectedGroupId]?.addons || []).map((a) =>
            a.id === addonId ? { ...a, active: a.active === false } : a
          )
        }
      }
    }));
  };

  const handleStartEditGroupAddon = (addon) => {
    setEditingAddonId(addon.id);
    setEditLabel(addon.label);
    setEditPrice(String(addon.price ?? 0));
  };

  const handleSaveEditGroupAddon = () => {
    const label = editLabel.trim();
    if (!label) return;
    const price = Math.max(0, Number(String(editPrice || '0').replace(/[^\d]/g, '')) || 0);
    setDraft((prev) => ({
      ...prev,
      groups: {
        ...prev.groups,
        [selectedGroupId]: {
          ...prev.groups[selectedGroupId],
          addons: (prev.groups[selectedGroupId]?.addons || []).map((a) =>
            a.id === editingAddonId ? { ...a, label, price } : a
          )
        }
      }
    }));
    setEditingAddonId(null);
  };

  const handleDeleteGroupAddon = (addonId) => {
    setDraft((prev) => ({
      ...prev,
      groups: {
        ...prev.groups,
        [selectedGroupId]: {
          ...prev.groups[selectedGroupId],
          addons: (prev.groups[selectedGroupId]?.addons || []).filter((a) => a.id !== addonId)
        }
      }
    }));
    if (editingAddonId === addonId) setEditingAddonId(null);
  };

  const handleAddQuickNote = (e) => {
    e.preventDefault();
    const noteText = newQuickNote.trim();
    if (!noteText) return;
    setDraft((prev) => {
      const existing = prev.groups[selectedGroupId]?.quickNotes || [];
      if (existing.some((n) => n.toLowerCase() === noteText.toLowerCase())) return prev;
      return {
        ...prev,
        groups: {
          ...prev.groups,
          [selectedGroupId]: {
            ...prev.groups[selectedGroupId],
            quickNotes: [...existing, noteText]
          }
        }
      };
    });
    setNewQuickNote('');
  };

  const handleRemoveQuickNote = (noteText) => {
    setDraft((prev) => ({
      ...prev,
      groups: {
        ...prev.groups,
        [selectedGroupId]: {
          ...prev.groups[selectedGroupId],
          quickNotes: (prev.groups[selectedGroupId]?.quickNotes || []).filter(
            (n) => n !== noteText
          )
        }
      }
    }));
  };

  const handleResetSelectedGroup = async () => {
    const confirmed = await showConfirm({
      title: `Reset Add-On ${activeGroupMeta.label}?`,
      message:
        'Opsi pilihan pelanggan, daftar add-on, harga, dan catatan cepat pada kategori ini akan dikembalikan ke pengaturan bawaan Stocko.',
      confirmLabel: 'Ya, Reset',
      cancelLabel: 'Batal',
      variant: 'warning'
    });
    if (!confirmed) return;

    const fallback = DEFAULT_GROUP_CONFIGS[selectedGroupId];
    setDraft((prev) => ({
      ...prev,
      groups: {
        ...prev.groups,
        [selectedGroupId]: {
          optionGroups: (fallback.optionGroups || []).map((og) => ({
            ...og,
            choices: (og.choices || []).map((c) => ({ ...c }))
          })),
          addons: (fallback.addons || []).map((a) => ({ ...a })),
          quickNotes: [...(fallback.quickNotes || [])]
        }
      }
    }));
    setEditingAddonId(null);
  };

  // --- Handlers Tab Khusus Per Menu ---
  const updateSelectedProductOverride = (updater) => {
    if (!selectedProdKey) return;
    setDraft((prev) => {
      const cur = prev.productOverrides[selectedProdKey] || {
        useGroupAddons: true,
        addons: [],
        optionGroups: []
      };
      const nextOverride = updater(cur);
      const nextOverrides = { ...prev.productOverrides };
      const hasAddons = (nextOverride.addons || []).length > 0;
      const hasOptions = (nextOverride.optionGroups || []).length > 0;
      if (nextOverride.useGroupAddons && !hasAddons && !hasOptions) {
        delete nextOverrides[selectedProdKey];
      } else {
        nextOverrides[selectedProdKey] = nextOverride;
      }
      return { ...prev, productOverrides: nextOverrides };
    });
  };

  const handleAddMenuAddon = (e) => {
    e.preventDefault();
    const label = newMenuAddonLabel.trim();
    if (!label || !selectedProdKey) return;
    const price = Math.max(0, Number(String(newMenuAddonPrice || '0').replace(/[^\d]/g, '')) || 0);
    const id = createLocalId('menu_addon');

    updateSelectedProductOverride((cur) => ({
      ...cur,
      addons: [...(cur.addons || []), { id, label, price, active: true }]
    }));
    setNewMenuAddonLabel('');
    setNewMenuAddonPrice('');
  };

  const handleToggleMenuAddonActive = (addonId) => {
    updateSelectedProductOverride((cur) => ({
      ...cur,
      addons: (cur.addons || []).map((a) =>
        a.id === addonId ? { ...a, active: a.active === false } : a
      )
    }));
  };

  const handleSaveEditMenuAddon = () => {
    const label = editMenuLabel.trim();
    if (!label) return;
    const price = Math.max(0, Number(String(editMenuPrice || '0').replace(/[^\d]/g, '')) || 0);
    updateSelectedProductOverride((cur) => ({
      ...cur,
      addons: (cur.addons || []).map((a) =>
        a.id === editingMenuAddonId ? { ...a, label, price } : a
      )
    }));
    setEditingMenuAddonId(null);
  };

  const handleDeleteMenuAddon = (addonId) => {
    updateSelectedProductOverride((cur) => ({
      ...cur,
      addons: (cur.addons || []).filter((a) => a.id !== addonId)
    }));
    if (editingMenuAddonId === addonId) setEditingMenuAddonId(null);
  };

  const handleFinalSave = async () => {
    setIsSaving(true);
    try {
      await onSave?.(normalizeAddonConfig(draft));
      onClose?.();
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 20, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 20, scale: 0.98 }}
      transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
      className="relative w-full max-w-3xl bg-white rounded-t-3xl sm:rounded-2xl border border-[#E5E5E5] shadow-2xl flex flex-col max-h-[92dvh] overflow-hidden"
    >
      {/* Mobile Handle */}
      <div className="sm:hidden shrink-0 pt-2.5 pb-1 bg-white flex justify-center">
        <span className="w-10 h-1 rounded-full bg-zinc-300" />
      </div>

      {/* Fixed Header */}
      <div className="shrink-0 px-5 pt-3 sm:pt-5 pb-4 bg-white border-b border-[#E5E5E5] space-y-3.5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#141414] text-[#F59E0B] flex items-center justify-center shrink-0">
              <SlidersHorizontal size={18} />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-extrabold text-[#141414] leading-tight">
                Kelola Add-On &amp; Opsi Menu
              </h2>
              <p className="text-xs text-[#52525B] mt-0.5 leading-snug">
                Ubah opsi pilihan pelanggan, topping, harga tambahan, dan catatan cepat untuk Kasir (POS) &amp; Pesan dari Meja.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={isSaving}
            aria-label="Tutup Kelola Add-On"
            className="w-8 h-8 rounded-full bg-[#FAFAFA] hover:bg-zinc-100 border border-[#E5E5E5] text-[#52525B] hover:text-[#141414] flex items-center justify-center shrink-0 cursor-pointer transition-colors"
          >
            <X size={15} />
          </button>
        </div>

        {/* Mode Tabs */}
        <div className="inline-flex bg-[#FAFAFA] border border-[#E5E5E5] p-1 rounded-xl">
          <button
            type="button"
            onClick={() => setActiveTab('categories')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
              activeTab === 'categories'
                ? 'bg-[#141414] text-[#F59E0B]'
                : 'text-[#52525B] hover:text-[#141414]'
            }`}
          >
            <Layers size={13} />
            <span>Per Kategori</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('per_menu')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
              activeTab === 'per_menu'
                ? 'bg-[#141414] text-[#F59E0B]'
                : 'text-[#52525B] hover:text-[#141414]'
            }`}
          >
            <UtensilsCrossed size={13} />
            <span>Khusus Per Menu</span>
            {Object.keys(draft.productOverrides || {}).length > 0 && (
              <span className="font-mono text-[10px] px-1.5 py-0.5 rounded-md bg-[#F59E0B] text-[#141414] font-extrabold tabular-nums">
                {Object.keys(draft.productOverrides).length}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4 bg-[#FAFAFA] space-y-4">
        {activeTab === 'categories' ? (
          <>
            {/* Pilihan 4 Kategori Add-On */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {ADDON_GROUP_META.map((group) => {
                const isActive = selectedGroupId === group.id;
                const grpAddons = draft.groups[group.id]?.addons || [];
                const activeCnt = grpAddons.filter((a) => a.active !== false).length;

                return (
                  <button
                    key={group.id}
                    type="button"
                    onClick={() => {
                      setSelectedGroupId(group.id);
                      setEditingAddonId(null);
                    }}
                    className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-[#FFFBEB] border-[#F59E0B] ring-1 ring-[#F59E0B]'
                        : 'bg-white border-[#E5E5E5] hover:border-zinc-300'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span
                        className={`w-7 h-7 rounded-lg flex items-center justify-center ${
                          isActive
                            ? 'bg-[#141414] text-[#F59E0B]'
                            : 'bg-[#FAFAFA] border border-[#E5E5E5] text-[#52525B]'
                        }`}
                      >
                        <GroupIcon iconType={group.iconType} size={14} />
                      </span>
                      <span className="font-mono text-[10px] font-bold text-[#52525B] tabular-nums">
                        {activeCnt} aktif
                      </span>
                    </div>
                    <p className="text-xs font-bold text-[#141414] mt-2 leading-tight">
                      {group.label}
                    </p>
                  </button>
                );
              })}
            </div>

            {/* Info Kategori & Editor Opsi Pilihan Pelanggan (Custom Penuh) */}
            <div className="bg-white border border-[#E5E5E5] rounded-2xl p-4 space-y-3.5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2.5 border-b border-zinc-100">
                <div>
                  <h3 className="text-sm font-bold text-[#141414]">{activeGroupMeta.label}</h3>
                  <p className="text-[11px] text-[#52525B] mt-0.5">{activeGroupMeta.desc}</p>
                </div>
                <button
                  type="button"
                  onClick={handleResetSelectedGroup}
                  className="self-start sm:self-auto h-8 px-2.5 rounded-lg bg-[#FAFAFA] hover:bg-zinc-100 border border-[#E5E5E5] text-[#52525B] hover:text-[#141414] text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors shrink-0"
                >
                  <RotateCcw size={12} /> Reset Bawaan
                </button>
              </div>

              <OptionGroupsEditor
                key={`cat-opts-${selectedGroupId}`}
                optionGroups={activeGroupCfg.optionGroups || []}
                onChange={handleChangeGroupOptionGroups}
                title="Opsi Pilihan Pelanggan (Pilih 1)"
              />
            </div>

            {/* Daftar Topping & Add-On + Form Tambah */}
            <div className="bg-white border border-[#E5E5E5] rounded-2xl p-4 space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#141414]">
                  Daftar Topping &amp; Extra Add-On (Bisa Pilih Banyak)
                </span>
                <span className="text-[11px] text-[#52525B] tabular-nums">
                  {(activeGroupCfg.addons || []).length} item
                </span>
              </div>

              <form
                onSubmit={handleAddGroupAddon}
                className="flex flex-col sm:flex-row gap-2 bg-[#FAFAFA] border border-[#E5E5E5] p-2.5 rounded-xl"
              >
                <input
                  type="text"
                  value={newAddonLabel}
                  onChange={(e) => setNewAddonLabel(e.target.value)}
                  placeholder="Nama add-on baru (misal: Extra Keju, Susu Almond)..."
                  className="flex-1 h-9 bg-white border border-[#E5E5E5] rounded-lg px-3 text-xs font-medium text-[#141414] focus:outline-none focus:border-[#F59E0B]"
                />
                <div className="flex items-center gap-2">
                  <div className="relative flex-1 sm:w-36">
                    <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[11px] font-mono font-bold text-zinc-400">
                      Rp
                    </span>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={newAddonPrice}
                      onChange={(e) =>
                        setNewAddonPrice(e.target.value.replace(/[^\d]/g, ''))
                      }
                      placeholder="0 = Gratis"
                      className="w-full h-9 bg-white border border-[#E5E5E5] rounded-lg pl-8 pr-2.5 text-xs font-mono font-bold text-[#141414] tabular-nums focus:outline-none focus:border-[#F59E0B]"
                    />
                  </div>
                  <button
                    type="submit"
                    className="h-9 px-3.5 rounded-lg bg-[#F59E0B] hover:bg-[#D97706] text-[#141414] text-xs font-bold inline-flex items-center gap-1 cursor-pointer shrink-0 transition-colors"
                  >
                    <Plus size={14} /> Tambah
                  </button>
                </div>
              </form>

              {(activeGroupCfg.addons || []).length === 0 ? (
                <p className="text-xs text-[#52525B] text-center py-6 bg-[#FAFAFA] rounded-xl border border-dashed border-[#E5E5E5]">
                  Belum ada add-on di kategori ini. Tambahkan lewat form di atas.
                </p>
              ) : (
                <div className="divide-y divide-zinc-100 border border-[#E5E5E5] rounded-xl overflow-hidden">
                  {(activeGroupCfg.addons || []).map((addon) => {
                    const isEditing = editingAddonId === addon.id;
                    const isActive = addon.active !== false;

                    return (
                      <div
                        key={addon.id}
                        className={`px-3 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 transition-colors ${
                          isActive ? 'bg-white' : 'bg-[#FAFAFA] opacity-70'
                        }`}
                      >
                        {isEditing ? (
                          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 flex-1">
                            <input
                              type="text"
                              value={editLabel}
                              onChange={(e) => setEditLabel(e.target.value)}
                              className="flex-1 h-8 bg-white border border-[#F59E0B] rounded-lg px-2.5 text-xs font-semibold text-[#141414] focus:outline-none"
                            />
                            <div className="flex items-center gap-1.5">
                              <div className="relative w-28">
                                <span className="absolute left-2 top-1/2 -translate-y-1/2 text-[10px] font-mono text-zinc-400">
                                  Rp
                                </span>
                                <input
                                  type="text"
                                  inputMode="numeric"
                                  value={editPrice}
                                  onChange={(e) =>
                                    setEditPrice(e.target.value.replace(/[^\d]/g, ''))
                                  }
                                  className="w-full h-8 bg-white border border-[#F59E0B] rounded-lg pl-7 pr-2 text-xs font-mono font-bold text-[#141414] tabular-nums focus:outline-none"
                                />
                              </div>
                              <button
                                type="button"
                                onClick={handleSaveEditGroupAddon}
                                className="h-8 px-2.5 rounded-lg bg-[#141414] text-[#F59E0B] text-xs font-bold cursor-pointer"
                              >
                                Simpan
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingAddonId(null)}
                                className="h-8 px-2 rounded-lg border border-[#E5E5E5] text-[#52525B] text-xs font-semibold cursor-pointer"
                              >
                                Batal
                              </button>
                            </div>
                          </div>
                        ) : (
                          <>
                            <div className="flex items-center gap-2.5 min-w-0">
                              <button
                                type="button"
                                onClick={() => handleToggleGroupAddonActive(addon.id)}
                                className={`h-6 px-2 rounded-md text-[10px] font-bold border shrink-0 cursor-pointer transition-colors ${
                                  isActive
                                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                    : 'bg-zinc-100 text-zinc-500 border-zinc-200'
                                }`}
                              >
                                {isActive ? 'Aktif' : 'Nonaktif'}
                              </button>
                              <span className="text-xs font-semibold text-[#141414] truncate">
                                {addon.label}
                              </span>
                            </div>

                            <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0">
                              <span
                                className={`font-mono text-xs font-bold tabular-nums ${
                                  addon.price > 0 ? 'text-[#B45309]' : 'text-[#52525B]'
                                }`}
                              >
                                {addon.price > 0
                                  ? `+Rp ${Number(addon.price).toLocaleString('id-ID')}`
                                  : 'Gratis'}
                              </span>
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => handleStartEditGroupAddon(addon)}
                                  title="Edit add-on"
                                  className="w-7 h-7 rounded-lg bg-[#FAFAFA] hover:bg-zinc-100 border border-[#E5E5E5] text-[#52525B] hover:text-[#141414] flex items-center justify-center cursor-pointer"
                                >
                                  <Edit3 size={12} />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteGroupAddon(addon.id)}
                                  title="Hapus add-on"
                                  className="w-7 h-7 rounded-lg bg-white hover:bg-red-50 border border-[#E5E5E5] hover:border-red-200 text-red-600 flex items-center justify-center cursor-pointer"
                                >
                                  <Trash2 size={12} />
                                </button>
                              </div>
                            </div>
                          </>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Chip Catatan Cepat */}
            <div className="bg-white border border-[#E5E5E5] rounded-2xl p-4 space-y-3">
              <div className="flex items-center gap-1.5">
                <MessageSquare size={13} className="text-[#D97706]" />
                <span className="text-xs font-bold text-[#141414]">
                  Chip Catatan Cepat ({activeGroupMeta.label})
                </span>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {(activeGroupCfg.quickNotes || []).map((note) => (
                  <span
                    key={note}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#FAFAFA] border border-[#E5E5E5] text-xs font-medium text-[#141414]"
                  >
                    <span>{note}</span>
                    <button
                      type="button"
                      onClick={() => handleRemoveQuickNote(note)}
                      aria-label={`Hapus catatan ${note}`}
                      className="text-zinc-400 hover:text-red-600 cursor-pointer"
                    >
                      <X size={12} />
                    </button>
                  </span>
                ))}
                {(activeGroupCfg.quickNotes || []).length === 0 && (
                  <span className="text-xs text-zinc-400">Belum ada chip catatan cepat.</span>
                )}
              </div>

              <form onSubmit={handleAddQuickNote} className="flex gap-2">
                <input
                  type="text"
                  value={newQuickNote}
                  onChange={(e) => setNewQuickNote(e.target.value)}
                  placeholder="Tambah chip catatan baru (misal: Tanpa es batu)..."
                  className="flex-1 h-9 bg-[#FAFAFA] focus:bg-white border border-[#E5E5E5] focus:border-[#F59E0B] rounded-lg px-3 text-xs font-medium text-[#141414] focus:outline-none"
                />
                <button
                  type="submit"
                  className="h-9 px-3 rounded-lg bg-[#141414] hover:bg-zinc-800 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0"
                >
                  <Plus size={13} /> Tambah
                </button>
              </form>
            </div>
          </>
        ) : (
          /* TAB 2: KHUSUS PER MENU */
          <div className="space-y-4">
            {products.length === 0 ? (
              <div className="bg-white border border-[#E5E5E5] rounded-2xl p-8 text-center text-xs text-[#52525B]">
                Belum ada menu terdaftar. Tambahkan menu terlebih dahulu di Daftar Menu &amp; Resep.
              </div>
            ) : (
              <>
                <div className="bg-white border border-[#E5E5E5] rounded-2xl p-4 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#141414]">
                      Pilih Menu untuk Diatur Opsi &amp; Add-On Khususnya
                    </span>
                    <div className="relative w-full sm:w-56">
                      <Search
                        size={13}
                        className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400"
                      />
                      <input
                        type="text"
                        value={menuSearch}
                        onChange={(e) => setMenuSearch(e.target.value)}
                        placeholder="Cari nama menu..."
                        className="w-full h-8 bg-[#FAFAFA] border border-[#E5E5E5] rounded-lg pl-8 pr-3 text-xs font-medium text-[#141414] focus:outline-none focus:border-[#F59E0B]"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-40 overflow-y-auto pr-0.5">
                    {filteredProducts.map((prod) => {
                      const active = String(effectiveSelectedProduct?.id) === String(prod.id);
                      const ov = draft.productOverrides[String(prod.id)];
                      const customCount =
                        (ov?.addons || []).filter((a) => a.active !== false).length +
                        (ov?.optionGroups || []).filter((og) => og.active !== false).length;

                      return (
                        <button
                          key={prod.id}
                          type="button"
                          onClick={() => {
                            setSelectedProductId(String(prod.id));
                            setEditingMenuAddonId(null);
                          }}
                          className={`px-3 py-2 rounded-xl border text-left transition-colors cursor-pointer flex items-center justify-between gap-2 ${
                            active
                              ? 'bg-[#FFFBEB] border-[#F59E0B]'
                              : 'bg-[#FAFAFA] border-[#E5E5E5] hover:bg-white'
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-[#141414] truncate">{prod.name}</p>
                            <p className="text-[10px] text-[#52525B] truncate">
                              {prod.category || 'Menu'}
                            </p>
                          </div>
                          {customCount > 0 && (
                            <span className="font-mono text-[10px] font-bold bg-[#141414] text-[#F59E0B] px-1.5 py-0.5 rounded-md shrink-0 tabular-nums">
                              +{customCount}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {effectiveSelectedProduct && (
                  <div className="bg-white border border-[#E5E5E5] rounded-2xl p-4 space-y-4">
                    <div>
                      <h3 className="text-sm font-bold text-[#141414]">
                        {effectiveSelectedProduct.name}
                      </h3>
                      <p className="text-[11px] text-[#52525B] mt-0.5">
                        Kategori bawaan terdeteksi: <strong>{selectedProdGroupLabel}</strong>
                      </p>
                    </div>

                    {/* Mode Gabung vs Khusus */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          updateSelectedProductOverride((cur) => ({
                            ...cur,
                            useGroupAddons: true
                          }))
                        }
                        className={`p-3 rounded-xl border text-left cursor-pointer transition-colors ${
                          selectedProdOverride.useGroupAddons !== false
                            ? 'bg-[#FFFBEB] border-[#F59E0B]'
                            : 'bg-[#FAFAFA] border-[#E5E5E5]'
                        }`}
                      >
                        <p className="text-xs font-bold text-[#141414]">
                          Gabung dengan Kategori
                        </p>
                        <p className="text-[11px] text-[#52525B] mt-0.5">
                          Tampilkan opsi &amp; add-on khusus menu ini bersama daftar kategori {selectedProdGroupLabel}.
                        </p>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          updateSelectedProductOverride((cur) => ({
                            ...cur,
                            useGroupAddons: false
                          }))
                        }
                        className={`p-3 rounded-xl border text-left cursor-pointer transition-colors ${
                          selectedProdOverride.useGroupAddons === false
                            ? 'bg-[#FFFBEB] border-[#F59E0B]'
                            : 'bg-[#FAFAFA] border-[#E5E5E5]'
                        }`}
                      >
                        <p className="text-xs font-bold text-[#141414]">
                          Hanya Khusus Menu Ini
                        </p>
                        <p className="text-[11px] text-[#52525B] mt-0.5">
                          Ganti daftar kategori, tampilkan hanya opsi &amp; add-on di bawah ini saja.
                        </p>
                      </button>
                    </div>

                    {/* Opsi Pilihan Khusus Menu Ini */}
                    <div className="pt-2 border-t border-zinc-100">
                      <OptionGroupsEditor
                        key={`prod-opts-${selectedProdKey}`}
                        optionGroups={selectedProdOverride.optionGroups || []}
                        onChange={(nextOptionGroups) =>
                          updateSelectedProductOverride((cur) => ({
                            ...cur,
                            optionGroups: nextOptionGroups
                          }))
                        }
                        title={`Opsi Pilihan Khusus ${effectiveSelectedProduct.name}`}
                        emptyText="Belum ada opsi pilihan khusus untuk menu ini (akan mengikuti opsi kategori jika mode Gabung aktif)."
                      />
                    </div>

                    {/* Add-On Khusus Menu Ini */}
                    <div className="pt-3 border-t border-zinc-100 space-y-3">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-[#52525B] block">
                        Topping / Extra Add-On Khusus {effectiveSelectedProduct.name}
                      </span>

                      <form
                        onSubmit={handleAddMenuAddon}
                        className="flex flex-col sm:flex-row gap-2 bg-[#FAFAFA] border border-[#E5E5E5] p-2.5 rounded-xl"
                      >
                        <input
                          type="text"
                          value={newMenuAddonLabel}
                          onChange={(e) => setNewMenuAddonLabel(e.target.value)}
                          placeholder={`Add-on khusus ${effectiveSelectedProduct.name}...`}
                          className="flex-1 h-9 bg-white border border-[#E5E5E5] rounded-lg px-3 text-xs font-medium text-[#141414] focus:outline-none focus:border-[#F59E0B]"
                        />
                        <div className="flex items-center gap-2">
                          <div className="relative flex-1 sm:w-36">
                            <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[11px] font-mono font-bold text-zinc-400">
                              Rp
                            </span>
                            <input
                              type="text"
                              inputMode="numeric"
                              value={newMenuAddonPrice}
                              onChange={(e) =>
                                setNewMenuAddonPrice(e.target.value.replace(/[^\d]/g, ''))
                              }
                              placeholder="0 = Gratis"
                              className="w-full h-9 bg-white border border-[#E5E5E5] rounded-lg pl-8 pr-2.5 text-xs font-mono font-bold text-[#141414] tabular-nums focus:outline-none focus:border-[#F59E0B]"
                            />
                          </div>
                          <button
                            type="submit"
                            className="h-9 px-3.5 rounded-lg bg-[#F59E0B] hover:bg-[#D97706] text-[#141414] text-xs font-bold inline-flex items-center gap-1 cursor-pointer shrink-0"
                          >
                            <Plus size={14} /> Tambah
                          </button>
                        </div>
                      </form>

                      {(selectedProdOverride.addons || []).length === 0 ? (
                        <p className="text-xs text-[#52525B] text-center py-4 bg-[#FAFAFA] rounded-xl border border-dashed border-[#E5E5E5]">
                          Belum ada add-on khusus untuk menu ini.
                        </p>
                      ) : (
                        <div className="divide-y divide-zinc-100 border border-[#E5E5E5] rounded-xl overflow-hidden">
                          {(selectedProdOverride.addons || []).map((addon) => {
                            const isEditing = editingMenuAddonId === addon.id;
                            const isActive = addon.active !== false;

                            return (
                              <div
                                key={addon.id}
                                className={`px-3 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
                                  isActive ? 'bg-white' : 'bg-[#FAFAFA] opacity-70'
                                }`}
                              >
                                {isEditing ? (
                                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 flex-1">
                                    <input
                                      type="text"
                                      value={editMenuLabel}
                                      onChange={(e) => setEditMenuLabel(e.target.value)}
                                      className="flex-1 h-8 bg-white border border-[#F59E0B] rounded-lg px-2.5 text-xs font-semibold text-[#141414] focus:outline-none"
                                    />
                                    <div className="flex items-center gap-1.5">
                                      <div className="relative w-28">
                                        <span className="absolute left-2 top-1/2 -translate-y-1/2 text-[10px] font-mono text-zinc-400">
                                          Rp
                                        </span>
                                        <input
                                          type="text"
                                          inputMode="numeric"
                                          value={editMenuPrice}
                                          onChange={(e) =>
                                            setEditMenuPrice(e.target.value.replace(/[^\d]/g, ''))
                                          }
                                          className="w-full h-8 bg-white border border-[#F59E0B] rounded-lg pl-7 pr-2 text-xs font-mono font-bold text-[#141414] tabular-nums focus:outline-none"
                                        />
                                      </div>
                                      <button
                                        type="button"
                                        onClick={handleSaveEditMenuAddon}
                                        className="h-8 px-2.5 rounded-lg bg-[#141414] text-[#F59E0B] text-xs font-bold cursor-pointer"
                                      >
                                        Simpan
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setEditingMenuAddonId(null)}
                                        className="h-8 px-2 rounded-lg border border-[#E5E5E5] text-[#52525B] text-xs font-semibold cursor-pointer"
                                      >
                                        Batal
                                      </button>
                                    </div>
                                  </div>
                                ) : (
                                  <>
                                    <div className="flex items-center gap-2.5 min-w-0">
                                      <button
                                        type="button"
                                        onClick={() => handleToggleMenuAddonActive(addon.id)}
                                        className={`h-6 px-2 rounded-md text-[10px] font-bold border shrink-0 cursor-pointer ${
                                          isActive
                                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                            : 'bg-zinc-100 text-zinc-500 border-zinc-200'
                                        }`}
                                      >
                                        {isActive ? 'Aktif' : 'Nonaktif'}
                                      </button>
                                      <span className="text-xs font-semibold text-[#141414] truncate">
                                        {addon.label}
                                      </span>
                                    </div>

                                    <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0">
                                      <span
                                        className={`font-mono text-xs font-bold tabular-nums ${
                                          addon.price > 0 ? 'text-[#B45309]' : 'text-[#52525B]'
                                        }`}
                                      >
                                        {addon.price > 0
                                          ? `+Rp ${Number(addon.price).toLocaleString('id-ID')}`
                                          : 'Gratis'}
                                      </span>
                                      <div className="flex items-center gap-1">
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setEditingMenuAddonId(addon.id);
                                            setEditMenuLabel(addon.label);
                                            setEditMenuPrice(String(addon.price ?? 0));
                                          }}
                                          title="Edit add-on"
                                          className="w-7 h-7 rounded-lg bg-[#FAFAFA] hover:bg-zinc-100 border border-[#E5E5E5] text-[#52525B] hover:text-[#141414] flex items-center justify-center cursor-pointer"
                                        >
                                          <Edit3 size={12} />
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => handleDeleteMenuAddon(addon.id)}
                                          title="Hapus add-on"
                                          className="w-7 h-7 rounded-lg bg-white hover:bg-red-50 border border-[#E5E5E5] hover:border-red-200 text-red-600 flex items-center justify-center cursor-pointer"
                                        >
                                          <Trash2 size={12} />
                                        </button>
                                      </div>
                                    </div>
                                  </>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </div>

      {/* Fixed Footer */}
      <div className="shrink-0 px-5 py-3.5 bg-white border-t border-[#E5E5E5] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <p className="text-[11px] text-[#52525B]">
          Perubahan otomatis berlaku di <strong>Kasir (POS)</strong> dan <strong>Pesan dari Meja</strong>.
        </p>
        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            disabled={isSaving}
            className="h-10 px-4 rounded-xl bg-white hover:bg-[#FAFAFA] border border-[#E5E5E5] text-[#52525B] text-xs font-bold cursor-pointer transition-colors"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={handleFinalSave}
            disabled={isSaving}
            className="h-10 px-5 rounded-xl bg-[#F59E0B] hover:bg-[#D97706] disabled:opacity-60 text-[#141414] text-xs font-extrabold cursor-pointer transition-colors"
          >
            {isSaving ? 'Menyimpan...' : 'Simpan Pengaturan'}
          </button>
        </div>
      </div>
    </motion.div>
  );
}

export default function AddonManagerModal({
  isOpen,
  addonConfig,
  products = [],
  onClose,
  onSave
}) {
  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="absolute inset-0 bg-[#141414]/45 backdrop-blur-[2px] cursor-pointer"
          />
          <AddonManagerContent
            addonConfig={addonConfig}
            products={products}
            onClose={onClose}
            onSave={onSave}
          />
        </div>
      )}
    </AnimatePresence>
  );
}
