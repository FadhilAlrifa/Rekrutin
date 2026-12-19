import { useMemo, useState } from 'react';
import {
  Minus,
  Plus,
  Search,
  X,
  MapPin,
  SlidersHorizontal,
  AlertCircle,
  LayoutGrid,
  Coffee,
  Utensils,
  Croissant,
  Cake,
  ChevronRight
} from 'lucide-react';
import { evaluateMenuStockStatus } from '../../../utils/cogsCalculator';
import { sortMenuCategories, groupProductsByCategory } from '../../../utils/menuCategoryOrder';
import { getProductFallbackImage } from '../../../data/simulationCatalog';
import { useNotify } from '../../common/NotificationContext';

const CATEGORY_ICONS = {
  Semua: LayoutGrid,
  Minuman: Coffee,
  Makanan: Utensils,
  Bakery: Croissant,
  Dessert: Cake
};

export default function MenuCatalog({
  products = [],
  ingredients = [],
  cart = [],
  tableLabel = '',
  onChangeTable,
  onOpenCustomize,
  onUpdateItemQty
}) {
  const { showAlert } = useNotify();
  const [activeCategory, setActiveCategory] = useState('Semua');
  const [searchQuery, setSearchQuery] = useState('');

  const categories = useMemo(
    () => ['Semua', ...sortMenuCategories(products.map((item) => item.category).filter(Boolean))],
    [products]
  );

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((p) => {
      const matchCat = activeCategory === 'Semua' || p.category === activeCategory;
      const matchSearch =
        !q ||
        String(p.name || '').toLowerCase().includes(q) ||
        String(p.desc || '').toLowerCase().includes(q) ||
        String(p.category || '').toLowerCase().includes(q);
      return matchCat && matchSearch;
    });
  }, [products, activeCategory, searchQuery]);

  const groupedProducts = useMemo(() => {
    if (activeCategory !== 'Semua') {
      return [{ category: activeCategory, items: filteredProducts }];
    }
    return groupProductsByCategory(filteredProducts, (cat) => cat || 'Lainnya');
  }, [activeCategory, filteredProducts]);

  const handleCardSelect = (menu, stockStatus, remainingAddable) => {
    if (stockStatus.isOutOfStock) {
      showAlert({
        title: 'Menu Sedang Habis',
        message: stockStatus.missingSummary
          ? `Maaf, ${menu.name} belum dapat dipesan karena bahan ${stockStatus.missingSummary} sedang habis.`
          : `Maaf, ${menu.name} sedang tidak tersedia saat ini.`,
        variant: 'warning'
      });
      return;
    }
    if (remainingAddable <= 0) {
      showAlert({
        title: 'Batas Stok Tercapai',
        message: `Jumlah ${menu.name} di keranjang Anda sudah mencapai batas maksimal stok yang tersedia.`,
        variant: 'warning'
      });
      return;
    }
    onOpenCustomize?.(menu, null);
  };

  const handleIncrementLine = (menu, cartLine, remainingAddable) => {
    if (remainingAddable <= 0) {
      showAlert({
        title: 'Batas Stok Tercapai',
        message: `Stok bahan untuk ${menu.name} tidak cukup untuk menambah porsi lagi.`,
        variant: 'warning'
      });
      return;
    }
    onUpdateItemQty?.(cartLine.cartKey, 1);
  };

  return (
    <div className="flex flex-col flex-1 bg-[#FAFAFA]">
      {/* Sticky Minimalist Header (menempel tepat di bawah top bar mobile h-16) */}
      <div className="sticky top-16 z-20 bg-white/95 backdrop-blur-md border-b border-[#E5E5E5] px-4 pt-3 pb-3 space-y-2.5">
        {/* Baris Meja Aktif */}
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onChangeTable}
            className="inline-flex items-center gap-1.5 bg-[#FAFAFA] hover:bg-[#FFFBEB] border border-[#E5E5E5] hover:border-[#F59E0B] rounded-xl px-2.5 py-1.5 transition-colors cursor-pointer max-w-[65%]"
          >
            <MapPin size={13} className="text-[#D97706] shrink-0" />
            <span className="text-xs font-bold text-[#141414] truncate">
              {tableLabel || 'Pilih Meja'}
            </span>
            <span className="text-[10px] font-semibold text-[#52525B] shrink-0">• Ganti</span>
          </button>

          <span className="text-[11px] font-medium text-[#52525B] inline-flex items-center gap-1 shrink-0">
            <SlidersHorizontal size={11} className="text-[#D97706]" />
            <span>Ketuk untuk add-on</span>
          </span>
        </div>

        {/* Pencarian Minimalis */}
        <div className="relative">
          <Search
            size={15}
            className="absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-400 pointer-events-none"
          />
          <input
            type="text"
            placeholder="Cari menu makanan atau minuman..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full h-10 bg-[#FAFAFA] border border-[#E5E5E5] rounded-xl pl-10 pr-9 text-xs font-medium text-[#141414] placeholder:text-zinc-400 focus:outline-none focus:bg-white focus:border-[#F59E0B] focus:ring-2 focus:ring-[#F59E0B]/20 transition-all"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Hapus pencarian"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full hover:bg-zinc-200/70 text-zinc-500 flex items-center justify-center cursor-pointer"
            >
              <X size={13} />
            </button>
          )}
        </div>

        {/* Filter Kategori Ringkas */}
        {categories.length > 1 && (
          <div className="flex items-center gap-1.5 overflow-x-auto hide-scrollbar">
            {categories.map((cat) => {
              const IconComponent = CATEGORY_ICONS[cat] || LayoutGrid;
              const isActive = activeCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setActiveCategory(cat)}
                  className={`h-8 px-3 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer inline-flex items-center gap-1.5 shrink-0 ${
                    isActive
                      ? 'bg-[#141414] text-white'
                      : 'bg-[#FAFAFA] border border-[#E5E5E5] text-[#52525B] hover:text-[#141414]'
                  }`}
                >
                  <IconComponent
                    size={12}
                    className={isActive ? 'text-[#F59E0B]' : 'text-zinc-400'}
                  />
                  <span>{cat}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Daftar Menu Minimalis Mobile-First */}
      <div className="flex-1 px-4 pt-3.5 pb-28 max-w-2xl w-full mx-auto">
        {filteredProducts.length === 0 ? (
          <div className="bg-white border border-[#E5E5E5] rounded-2xl p-10 text-center space-y-1.5">
            <p className="text-sm font-bold text-[#141414]">Menu tidak ditemukan</p>
            <p className="text-xs text-[#52525B]">
              Coba kata kunci lain atau pilih kategori Semua.
            </p>
          </div>
        ) : (
          <div className="space-y-5">
            {groupedProducts.map((group) => {
              const GroupIcon = CATEGORY_ICONS[group.category] || LayoutGrid;
              return (
                <section key={group.category} className="space-y-2.5">
                  {activeCategory === 'Semua' && (
                    <div className="flex items-center gap-2 pt-0.5">
                      <span className="w-6 h-6 rounded-lg bg-[#FFFBEB] border border-[#FDE68A] text-[#B45309] flex items-center justify-center shrink-0">
                        <GroupIcon size={12} />
                      </span>
                      <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#141414]">
                        {group.category}
                      </h2>
                      <span className="font-mono text-[10px] font-bold text-[#52525B] bg-white border border-[#E5E5E5] px-2 py-0.5 rounded-md tabular-nums">
                        {group.items.length}
                      </span>
                      <div className="flex-1 h-px bg-[#E5E5E5]" />
                    </div>
                  )}

                  <div className="space-y-2.5">
                    {group.items.map((menu) => {
              const stockStatus = evaluateMenuStockStatus(menu, ingredients);
              const isAvailable = !stockStatus.isOutOfStock;
              const cartLines = cart.filter((item) => String(item.id) === String(menu.id));
              const totalQtyInCart = cartLines.reduce((sum, item) => sum + item.qty, 0);
              const remainingAddable = Math.max(0, stockStatus.maxPortions - totalQtyInCart);
              const singleLine = cartLines.length === 1 ? cartLines[0] : null;
              const hasAnyNotes = cartLines.some((item) => Boolean(item.note));

              return (
                <div
                  key={menu.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => handleCardSelect(menu, stockStatus, remainingAddable)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      handleCardSelect(menu, stockStatus, remainingAddable);
                    }
                  }}
                  className={`p-3 rounded-2xl border transition-colors flex items-stretch gap-3 text-left ${
                    isAvailable
                      ? totalQtyInCart > 0
                        ? 'bg-white border-[#F59E0B] cursor-pointer'
                        : 'bg-white border-[#E5E5E5] hover:border-zinc-300 cursor-pointer'
                      : 'bg-zinc-50 border-[#E5E5E5] opacity-70 cursor-not-allowed'
                  }`}
                >
                  {/* Thumbnail Menu */}
                  <div className="relative w-[84px] h-[84px] rounded-xl overflow-hidden bg-[#FAFAFA] border border-[#E5E5E5] shrink-0 self-center">
                    <img
                      src={menu.image || getProductFallbackImage(menu.name, menu.category)}
                      alt={menu.name}
                      onError={(e) => {
                        e.currentTarget.onerror = null;
                        e.currentTarget.src = getProductFallbackImage(menu.name, menu.category);
                      }}
                      className={`w-full h-full object-cover ${!isAvailable ? 'grayscale-[35%]' : ''}`}
                    />
                    {!isAvailable && (
                      <div className="absolute inset-0 bg-[#141414]/50 flex items-center justify-center p-1">
                        <span className="text-[10px] font-bold uppercase tracking-wide text-white bg-red-600 px-2 py-0.5 rounded-md inline-flex items-center gap-1">
                          <AlertCircle size={10} /> Habis
                        </span>
                      </div>
                    )}
                    {isAvailable && totalQtyInCart > 0 && (
                      <span className="absolute top-1.5 left-1.5 min-w-[20px] h-5 px-1.5 rounded-md bg-[#141414] text-[#F59E0B] font-mono text-[10px] font-extrabold flex items-center justify-center tabular-nums">
                        {totalQtyInCart}x
                      </span>
                    )}
                  </div>

                  {/* Info & Kontrol Aksi */}
                  <div className="flex-1 min-w-0 flex flex-col justify-between py-0.5 gap-1.5">
                    <div className="space-y-0.5 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-semibold uppercase tracking-wider text-[#52525B] truncate">
                          {menu.category || 'Menu'}
                        </span>
                        {isAvailable && stockStatus.maxPortions > 0 && stockStatus.maxPortions <= 5 && (
                          <span className="font-mono text-[10px] font-bold text-[#B45309] bg-[#FEF3C7] px-1.5 py-0.5 rounded-md shrink-0 tabular-nums">
                            Sisa {stockStatus.maxPortions}
                          </span>
                        )}
                      </div>

                      <h3 className="text-sm font-bold text-[#141414] leading-snug line-clamp-1">
                        {menu.name}
                      </h3>

                      {!isAvailable ? (
                        <p className="text-[11px] font-medium text-red-600 line-clamp-1">
                          {stockStatus.missingSummary
                            ? `Bahan habis: ${stockStatus.missingSummary}`
                            : 'Sedang tidak tersedia'}
                        </p>
                      ) : hasAnyNotes ? (
                        <p className="text-[11px] font-medium text-[#B45309] line-clamp-1">
                          {cartLines.length > 1
                            ? `${cartLines.length} varian di keranjang`
                            : singleLine?.note}
                        </p>
                      ) : menu.desc ? (
                        <p className="text-[11px] text-[#52525B] line-clamp-1">{menu.desc}</p>
                      ) : (
                        <p className="text-[11px] text-zinc-400 line-clamp-1">
                          Bisa atur add-on &amp; catatan
                        </p>
                      )}
                    </div>

                    {/* Baris Harga & Tombol */}
                    <div className="flex items-center justify-between gap-2 pt-0.5">
                      <span className="font-mono text-[13px] font-extrabold text-[#141414] tabular-nums">
                        Rp {Number(menu.price || 0).toLocaleString('id-ID')}
                      </span>

                      <div
                        className="flex items-center gap-1.5 shrink-0"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {!isAvailable ? (
                          <span className="h-8 px-2.5 rounded-lg bg-zinc-100 text-zinc-400 text-[11px] font-semibold inline-flex items-center">
                            Habis
                          </span>
                        ) : totalQtyInCart === 0 ? (
                          <button
                            type="button"
                            onClick={() => handleCardSelect(menu, stockStatus, remainingAddable)}
                            className="h-8 px-3 rounded-lg bg-[#FAFAFA] hover:bg-[#FEF3C7] border border-[#E5E5E5] hover:border-[#F59E0B] text-[#141414] text-xs font-bold inline-flex items-center gap-1 cursor-pointer active:scale-95 transition-colors"
                          >
                            <Plus size={13} className="text-[#D97706]" />
                            <span>Pesan</span>
                          </button>
                        ) : singleLine ? (
                          <>
                            <button
                              type="button"
                              onClick={() => onOpenCustomize?.(menu, singleLine)}
                              title="Atur add-on & catatan"
                              aria-label={`Atur add-on ${menu.name}`}
                              className="w-8 h-8 rounded-lg bg-[#FAFAFA] hover:bg-[#FEF3C7] border border-[#E5E5E5] hover:border-[#F59E0B] text-[#52525B] hover:text-[#141414] flex items-center justify-center cursor-pointer transition-colors"
                            >
                              <SlidersHorizontal size={13} />
                            </button>
                            <div className="inline-flex items-center bg-[#141414] text-white rounded-lg p-0.5 gap-0.5">
                              <button
                                type="button"
                                onClick={() => onUpdateItemQty?.(singleLine.cartKey, -1)}
                                aria-label="Kurangi jumlah"
                                className="w-7 h-7 rounded-md hover:bg-zinc-800 flex items-center justify-center cursor-pointer transition-colors"
                              >
                                <Minus size={12} />
                              </button>
                              <span className="font-mono text-xs font-bold w-5 text-center tabular-nums">
                                {singleLine.qty}
                              </span>
                              <button
                                type="button"
                                disabled={remainingAddable <= 0}
                                onClick={() => handleIncrementLine(menu, singleLine, remainingAddable)}
                                aria-label="Tambah jumlah"
                                className="w-7 h-7 rounded-md bg-[#F59E0B] hover:bg-[#D97706] disabled:opacity-40 text-[#141414] flex items-center justify-center cursor-pointer disabled:cursor-not-allowed transition-colors"
                              >
                                <Plus size={12} />
                              </button>
                            </div>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleCardSelect(menu, stockStatus, remainingAddable)}
                            className="h-8 px-2.5 rounded-lg bg-[#141414] text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer active:scale-95 transition-colors"
                          >
                            <span>+ Varian</span>
                            <ChevronRight size={12} className="text-[#F59E0B]" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
                  </div>
                </section>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
