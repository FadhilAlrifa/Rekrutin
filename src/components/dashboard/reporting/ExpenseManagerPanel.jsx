import { useState, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Plus,
  Edit3,
  Trash2,
  X,
  Calendar,
  Tag,
  FileText,
  Wallet,
  Check,
  ReceiptText,
  Download
} from 'lucide-react';

export const EXPENSE_CATEGORIES = [
  'Bahan Baku',
  'Operasional',
  'Gaji/Upah',
  'Utilitas',
  'Lainnya'
];

const CATEGORY_BADGE_MAP = {
  'Bahan Baku': 'bg-[#FEF3C7] text-[#B45309] border-[#FDE68A]',
  Operasional: 'bg-sky-50 text-sky-700 border-sky-200',
  'Gaji/Upah': 'bg-purple-50 text-purple-700 border-purple-200',
  Utilitas: 'bg-zinc-100 text-[#141414] border-zinc-300',
  Lainnya: 'bg-zinc-50 text-[#52525B] border-zinc-200'
};

const getTodayLocalIso = () => {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().split('T')[0];
};

const formatIDR = (val) => `Rp ${Math.round(Number(val) || 0).toLocaleString('id-ID')}`;

export default function ExpenseManagerPanel({
  expenses = [],
  filterLabel = 'Semua Waktu',
  onAddExpense,
  onUpdateExpense,
  onDeleteExpense,
  onExportCsv
}) {
  const [selectedCategory, setSelectedCategory] = useState('Semua');
  const [isFormOpen, setIsFormOpen] = useState(true);
  const [editingId, setEditingId] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [formData, setFormData] = useState(() => ({
    tanggal: getTodayLocalIso(),
    judul_pengeluaran: '',
    kategori: 'Bahan Baku',
    nominal: '',
    catatan: ''
  }));

  const resetForm = () => {
    setEditingId(null);
    setFormData({
      tanggal: getTodayLocalIso(),
      judul_pengeluaran: '',
      kategori: 'Bahan Baku',
      nominal: '',
      catatan: ''
    });
  };

  const handleStartEdit = (exp) => {
    setEditingId(exp.id);
    setFormData({
      tanggal: String(exp.tanggal || getTodayLocalIso()).slice(0, 10),
      judul_pengeluaran: exp.judul_pengeluaran || '',
      kategori: exp.kategori || 'Operasional',
      nominal: String(exp.nominal ?? ''),
      catatan: exp.catatan || ''
    });
    setIsFormOpen(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const numericNominal = Number(formData.nominal);
    if (!formData.judul_pengeluaran.trim() || !Number.isFinite(numericNominal) || numericNominal <= 0) {
      return;
    }

    setIsSubmitting(true);
    try {
      const payload = {
        tanggal: formData.tanggal || getTodayLocalIso(),
        judul_pengeluaran: formData.judul_pengeluaran.trim(),
        kategori: formData.kategori || 'Operasional',
        nominal: Math.round(numericNominal),
        catatan: formData.catatan.trim()
      };

      if (editingId) {
        await onUpdateExpense?.(editingId, payload);
      } else {
        await onAddExpense?.(payload);
      }
      resetForm();
    } finally {
      setIsSubmitting(false);
    }
  };

  const visibleExpenses = useMemo(() => {
    const list =
      selectedCategory === 'Semua'
        ? expenses
        : expenses.filter((e) => e.kategori === selectedCategory);
    return [...list].sort((a, b) => String(b.tanggal).localeCompare(String(a.tanggal)));
  }, [expenses, selectedCategory]);

  const filteredTotal = useMemo(
    () => visibleExpenses.reduce((sum, item) => sum + (Number(item.nominal) || 0), 0),
    [visibleExpenses]
  );

  return (
    <div className="space-y-6">
      {/* Header Toolbar & Toggle Form */}
      <div className="bg-white border border-zinc-200 rounded-2xl p-5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#141414] text-[#F59E0B] flex items-center justify-center shrink-0">
            <ReceiptText size={18} />
          </div>
          <div>
            <h2 className="text-base font-extrabold text-[#141414]">
              Catat &amp; Kelola Pengeluaran ({filterLabel})
            </h2>
            <p className="text-xs text-[#52525B] font-medium mt-0.5">
              Catat pembelian bahan baku, gas, listrik, gaji, hingga biaya operasional lainnya agar arus kas langsung terbaca.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 min-[400px]:grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 w-full sm:w-auto shrink-0">
          {onExportCsv && (
            <button
              type="button"
              onClick={onExportCsv}
              className="px-3.5 py-2.5 min-h-[40px] rounded-xl bg-[#FAFAFA] hover:bg-zinc-100 border border-zinc-200 text-[#141414] text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
            >
              <Download size={13} /> CSV Pengeluaran
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              if (editingId) resetForm();
              setIsFormOpen((v) => !v);
            }}
            className="px-4 py-2.5 min-h-[40px] rounded-xl bg-[#F59E0B] hover:bg-[#D97706] text-[#141414] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 shadow-sm cursor-pointer transition-colors whitespace-nowrap"
          >
            {isFormOpen && !editingId ? <X size={14} /> : <Plus size={14} />}
            <span>{isFormOpen && !editingId ? 'Tutup Form' : 'Tambah Pengeluaran'}</span>
          </button>
        </div>
      </div>

      {/* Form Input / Edit Pengeluaran dengan Framer Motion */}
      <AnimatePresence initial={false}>
        {isFormOpen && (
          <motion.form
            key={editingId || 'new-expense-form'}
            initial={{ opacity: 0, y: -10, scale: 0.99 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -10, scale: 0.99 }}
            transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
            onSubmit={handleSubmit}
            className="bg-white border-2 border-[#F59E0B]/40 rounded-2xl p-4 sm:p-6 shadow-sm space-y-4"
          >
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-zinc-100">
              <div className="flex items-center gap-2">
                <span className="font-mono text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-[#FEF3C7] text-[#B45309] border border-[#FDE68A]">
                  {editingId ? 'Mode Edit Pengeluaran' : 'Pengeluaran Baru'}
                </span>
              </div>
              {editingId && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="text-xs font-bold text-[#52525B] hover:text-[#141414] inline-flex items-center gap-1 cursor-pointer"
                >
                  <X size={13} /> Batal Edit
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
              <div>
                <label className="block text-[11px] font-bold text-[#52525B] mb-1.5 flex items-center gap-1">
                  <Calendar size={12} className="text-[#D97706]" /> Tanggal <span className="text-red-600">*</span>
                </label>
                <input
                  type="date"
                  required
                  value={formData.tanggal}
                  onChange={(e) => setFormData({ ...formData, tanggal: e.target.value })}
                  className="w-full bg-[#FAFAFA] border border-zinc-200 rounded-xl px-3.5 py-2.5 text-xs font-bold text-[#141414] focus:outline-none focus:bg-white focus:border-[#F59E0B]"
                />
              </div>

              <div className="lg:col-span-2">
                <label className="block text-[11px] font-bold text-[#52525B] mb-1.5 flex items-center gap-1">
                  <FileText size={12} className="text-[#D97706]" /> Judul Pengeluaran <span className="text-red-600">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="Contoh: Beli Gas LPG, Restock Bahan Baku, Token Listrik"
                  value={formData.judul_pengeluaran}
                  onChange={(e) =>
                    setFormData({ ...formData, judul_pengeluaran: e.target.value })
                  }
                  className="w-full bg-[#FAFAFA] border border-zinc-200 rounded-xl px-3.5 py-2.5 text-xs font-bold text-[#141414] focus:outline-none focus:bg-white focus:border-[#F59E0B]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[#52525B] mb-1.5 flex items-center gap-1">
                  <Tag size={12} className="text-[#D97706]" /> Kategori <span className="text-red-600">*</span>
                </label>
                <select
                  value={formData.kategori}
                  onChange={(e) => setFormData({ ...formData, kategori: e.target.value })}
                  className="w-full bg-[#FAFAFA] border border-zinc-200 rounded-xl px-3.5 py-2.5 text-xs font-bold text-[#141414] focus:outline-none focus:bg-white focus:border-[#F59E0B]"
                >
                  {EXPENSE_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              <div>
                <label className="block text-[11px] font-bold text-[#52525B] mb-1.5 flex items-center justify-between">
                  <span className="inline-flex items-center gap-1">
                    <Wallet size={12} className="text-[#D97706]" /> Nominal (Rp) <span className="text-red-600">*</span>
                  </span>
                  {Number(formData.nominal) > 0 && (
                    <span className="font-mono text-[10px] font-extrabold text-[#B45309]">
                      {formatIDR(formData.nominal)}
                    </span>
                  )}
                </label>
                <input
                  type="number"
                  min="1"
                  step="1"
                  required
                  placeholder="Contoh: 85000"
                  value={formData.nominal}
                  onChange={(e) => setFormData({ ...formData, nominal: e.target.value })}
                  className="w-full bg-[#FAFAFA] border border-zinc-200 rounded-xl px-3.5 py-2.5 text-xs font-mono font-bold text-[#141414] focus:outline-none focus:bg-white focus:border-[#F59E0B]"
                />
              </div>

              <div className="lg:col-span-2">
                <label className="block text-[11px] font-bold text-[#52525B] mb-1.5">
                  Catatan Tambahan (Opsional)
                </label>
                <textarea
                  rows={1}
                  placeholder="Misal: Nota supplier pagi, 2 tabung LPG, atau keterangan shift..."
                  value={formData.catatan}
                  onChange={(e) => setFormData({ ...formData, catatan: e.target.value })}
                  className="w-full bg-[#FAFAFA] border border-zinc-200 rounded-xl px-3.5 py-2.5 text-xs font-medium text-[#141414] focus:outline-none focus:bg-white focus:border-[#F59E0B] resize-y"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              {editingId && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="px-4 py-2.5 rounded-xl bg-white border border-zinc-200 text-xs font-bold text-[#52525B] hover:text-[#141414] cursor-pointer"
                >
                  Batal
                </button>
              )}
              <button
                type="submit"
                disabled={isSubmitting || !formData.judul_pengeluaran.trim() || !(Number(formData.nominal) > 0)}
                className="px-5 py-2.5 rounded-xl bg-[#141414] hover:bg-zinc-800 disabled:opacity-40 text-[#F59E0B] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <Check size={14} />
                <span>
                  {isSubmitting
                    ? 'Menyimpan...'
                    : editingId
                    ? 'Simpan Perubahan'
                    : 'Simpan Pengeluaran'}
                </span>
              </button>
            </div>
          </motion.form>
        )}
      </AnimatePresence>

      {/* Filter Kategori + Daftar Riwayat Pengeluaran */}
      <div className="bg-white border border-zinc-200 rounded-2xl p-5 sm:p-6 shadow-sm space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-zinc-100 pb-4">
          <div className="flex items-center p-1 bg-zinc-100 rounded-xl overflow-x-auto hide-scrollbar w-fit max-w-full">
            {['Semua', ...EXPENSE_CATEGORIES].map((cat) => {
              const active = selectedCategory === cat;
              const count =
                cat === 'Semua'
                  ? expenses.length
                  : expenses.filter((e) => e.kategori === cat).length;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`px-3 py-1.5 rounded-lg text-[11px] font-bold whitespace-nowrap cursor-pointer transition-all flex items-center gap-1.5 ${
                    active ? 'bg-[#141414] text-white shadow-sm' : 'text-[#52525B] hover:text-[#141414]'
                  }`}
                >
                  <span>{cat}</span>
                  <span className={`font-mono text-[10px] ${active ? 'text-[#F59E0B]' : 'text-zinc-400'}`}>
                    {count}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="text-left md:text-right">
            <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#52525B] block">
              Subtotal Terfilter ({visibleExpenses.length} item)
            </span>
            <span className="font-mono text-base font-extrabold text-[#141414]">
              {formatIDR(filteredTotal)}
            </span>
          </div>
        </div>

        {visibleExpenses.length === 0 ? (
          <div className="py-12 text-center space-y-1.5">
            <ReceiptText size={28} className="mx-auto text-zinc-300" />
            <p className="text-sm font-bold text-[#141414]">
              Belum ada catatan pengeluaran pada periode ini
            </p>
            <p className="text-xs text-[#52525B]">
              Tambahkan pengeluaran melalui form di atas atau ubah filter periode laporan.
            </p>
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-zinc-200 font-mono text-[10px] font-bold uppercase tracking-wider text-[#52525B]">
                    <th className="py-3 px-3">Tanggal</th>
                    <th className="py-3 px-3">Judul Pengeluaran</th>
                    <th className="py-3 px-3">Kategori</th>
                    <th className="py-3 px-3">Catatan</th>
                    <th className="py-3 px-3 text-right">Nominal</th>
                    <th className="py-3 px-3 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  <AnimatePresence initial={false}>
                    {visibleExpenses.map((exp) => (
                      <motion.tr
                        key={exp.id}
                        layout
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, x: -16 }}
                        transition={{ duration: 0.2 }}
                        className="hover:bg-[#FAFAFA] transition-colors"
                      >
                        <td className="py-3.5 px-3 font-mono text-[11px] font-bold text-[#52525B] whitespace-nowrap">
                          {new Date(`${exp.tanggal}T00:00:00`).toLocaleDateString('id-ID', {
                            day: '2-digit',
                            month: 'short',
                            year: 'numeric'
                          })}
                        </td>
                        <td className="py-3.5 px-3 font-bold text-[#141414]">
                          {exp.judul_pengeluaran}
                          {exp.created_by && (
                            <span className="block text-[10px] font-medium text-[#52525B]">
                              Dicatat: {exp.created_by}
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 px-3">
                          <span
                            className={`inline-block font-mono text-[10px] font-bold px-2.5 py-0.5 rounded-full border ${
                              CATEGORY_BADGE_MAP[exp.kategori] || CATEGORY_BADGE_MAP.Lainnya
                            }`}
                          >
                            {exp.kategori}
                          </span>
                        </td>
                        <td className="py-3.5 px-3 text-[#52525B] max-w-xs truncate">
                          {exp.catatan || '-'}
                        </td>
                        <td className="py-3.5 px-3 text-right font-mono font-extrabold text-[#141414] whitespace-nowrap">
                          {formatIDR(exp.nominal)}
                        </td>
                        <td className="py-3.5 px-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleStartEdit(exp)}
                              className="p-1.5 rounded-lg bg-[#FAFAFA] hover:bg-zinc-200/70 border border-zinc-200 text-[#141414] cursor-pointer transition-colors"
                              title="Edit pengeluaran"
                            >
                              <Edit3 size={13} />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteExpense?.(exp.id)}
                              className="p-1.5 rounded-lg bg-red-50 hover:bg-red-100 border border-red-200 text-red-600 cursor-pointer transition-colors"
                              title="Hapus pengeluaran"
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        </td>
                      </motion.tr>
                    ))}
                  </AnimatePresence>
                </tbody>
              </table>
            </div>

            {/* Mobile Card List */}
            <div className="md:hidden space-y-3">
              <AnimatePresence initial={false}>
                {visibleExpenses.map((exp) => (
                  <motion.div
                    key={exp.id}
                    layout
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.96 }}
                    transition={{ duration: 0.2 }}
                    className="bg-[#FAFAFA] border border-zinc-200 rounded-xl p-4 space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span
                          className={`inline-block font-mono text-[10px] font-bold px-2 py-0.5 rounded-full border mb-1 ${
                            CATEGORY_BADGE_MAP[exp.kategori] || CATEGORY_BADGE_MAP.Lainnya
                          }`}
                        >
                          {exp.kategori}
                        </span>
                        <h4 className="text-xs font-extrabold text-[#141414]">
                          {exp.judul_pengeluaran}
                        </h4>
                        <p className="text-[10px] font-mono text-[#52525B] mt-0.5">
                          {new Date(`${exp.tanggal}T00:00:00`).toLocaleDateString('id-ID', {
                            day: '2-digit',
                            month: 'short',
                            year: 'numeric'
                          })}
                        </p>
                      </div>
                      <span className="font-mono text-sm font-extrabold text-[#141414] shrink-0">
                        {formatIDR(exp.nominal)}
                      </span>
                    </div>

                    {exp.catatan && (
                      <p className="text-[11px] text-[#52525B] leading-snug">{exp.catatan}</p>
                    )}

                    <div className="flex items-center justify-end gap-2 pt-2 border-t border-zinc-200/70">
                      <button
                        type="button"
                        onClick={() => handleStartEdit(exp)}
                        className="px-3 py-1.5 rounded-lg bg-white border border-zinc-200 text-[11px] font-bold text-[#141414] inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Edit3 size={12} /> Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteExpense?.(exp.id)}
                        className="px-3 py-1.5 rounded-lg bg-red-50 border border-red-200 text-[11px] font-bold text-red-600 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Trash2 size={12} /> Hapus
                      </button>
                    </div>
                  </motion.div>
                ))}
              </AnimatePresence>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
