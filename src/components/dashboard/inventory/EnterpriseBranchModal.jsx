import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Store, Edit3, Trash2, X } from 'lucide-react';

export default function EnterpriseBranchModal({
  isOpen,
  onClose,
  locations = [],
  onAddOutletLocation,
  onRenameOutletLocation,
  onDeleteOutletLocation,
  onAfterDeleteOutlet
}) {
  const outletLocations = locations.filter((l) => l.type === 'outlet');
  const [newOutletName, setNewOutletName] = useState('');
  const [editingOutletId, setEditingOutletId] = useState('');
  const [editingOutletName, setEditingOutletName] = useState('');
  const [isBusy, setIsBusy] = useState(false);

  useEffect(() => {
    if (!isOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && !isBusy) onClose?.();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, isBusy, onClose]);

  const handleCreateOutlet = async (e) => {
    e.preventDefault();
    if (!newOutletName.trim()) return;
    setIsBusy(true);
    try {
      await onAddOutletLocation?.(newOutletName.trim());
      setNewOutletName('');
    } finally {
      setIsBusy(false);
    }
  };

  const handleSaveRenameOutlet = async (locId) => {
    if (!editingOutletName.trim()) return;
    setIsBusy(true);
    try {
      const res = await onRenameOutletLocation?.(locId, editingOutletName.trim());
      if (res?.ok !== false) {
        setEditingOutletId('');
        setEditingOutletName('');
      }
    } finally {
      setIsBusy(false);
    }
  };

  const handleDeleteOutlet = async (loc) => {
    setIsBusy(true);
    try {
      const res = await onDeleteOutletLocation?.(loc);
      if (res?.ok !== false) {
        onAfterDeleteOutlet?.(loc);
      }
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            onClick={() => !isBusy && onClose?.()}
            className="fixed inset-0 bg-zinc-950/50 cursor-pointer"
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.97 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.97 }}
            role="dialog"
            aria-modal="true"
            className="relative w-full max-w-md bg-white rounded-3xl p-6 shadow-2xl border border-zinc-200 z-10 space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-extrabold text-[#141414] text-base">
                  Kelola Cabang Outlet Enterprise
                </h3>
                <p className="text-[11px] text-[#52525B]">
                  Tambah, ubah nama, atau hapus cabang outlet perusahaan Anda.
                </p>
              </div>
              <button
                type="button"
                aria-label="Tutup dialog"
                onClick={() => !isBusy && onClose?.()}
                className="p-1.5 rounded-xl hover:bg-zinc-100 cursor-pointer"
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleCreateOutlet} className="flex gap-2">
              <label htmlFor="ent-branch-new-name" className="sr-only">
                Nama Cabang Baru
              </label>
              <input
                id="ent-branch-new-name"
                type="text"
                required
                placeholder="Tambah cabang baru (mis. Cabang Sudirman)"
                value={newOutletName}
                onChange={(e) => setNewOutletName(e.target.value)}
                className="flex-1 min-h-[42px] bg-[#FAFAFA] border border-zinc-200 rounded-xl px-3.5 py-2 text-xs font-bold"
              />
              <button
                type="submit"
                disabled={isBusy || !newOutletName.trim()}
                className="min-h-[42px] px-4 py-2 rounded-xl bg-[#F59E0B] hover:bg-[#D97706] text-[#141414] text-xs font-extrabold cursor-pointer disabled:opacity-50 shrink-0"
              >
                + Tambah
              </button>
            </form>

            <div className="space-y-2 pt-2 border-t border-zinc-100">
              <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#52525B] block">
                Daftar Cabang Terdaftar ({outletLocations.length})
              </span>

              {outletLocations.length === 0 ? (
                <p className="text-xs text-[#52525B] bg-[#FAFAFA] border border-dashed border-zinc-300 rounded-xl p-4 text-center">
                  Belum ada cabang outlet. Tambahkan cabang pertama di atas.
                </p>
              ) : (
                <div className="space-y-2">
                  {outletLocations.map((loc) => {
                    const isEditing = editingOutletId === loc.id;
                    return (
                      <div
                        key={loc.id}
                        className="bg-[#FAFAFA] border border-zinc-200 rounded-xl p-3 flex items-center justify-between gap-2"
                      >
                        {isEditing ? (
                          <div className="flex-1 flex items-center gap-2">
                            <input
                              type="text"
                              value={editingOutletName}
                              onChange={(e) => setEditingOutletName(e.target.value)}
                              className="flex-1 min-h-[36px] bg-white border border-zinc-300 rounded-lg px-2.5 py-1 text-xs font-bold"
                            />
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleSaveRenameOutlet(loc.id)}
                              className="min-h-[36px] px-3 py-1 rounded-lg bg-[#141414] text-[#F59E0B] text-xs font-extrabold cursor-pointer"
                            >
                              Simpan
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingOutletId('')}
                              className="min-h-[36px] px-2.5 py-1 rounded-lg bg-white border border-zinc-200 text-xs font-bold text-[#52525B] cursor-pointer"
                            >
                              Batal
                            </button>
                          </div>
                        ) : (
                          <>
                            <div className="flex items-center gap-2 min-w-0">
                              <Store size={14} className="text-emerald-700 shrink-0" aria-hidden="true" />
                              <span className="text-xs font-extrabold text-[#141414] truncate">
                                {loc.name}
                              </span>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                aria-label={`Ubah nama ${loc.name}`}
                                onClick={() => {
                                  setEditingOutletId(loc.id);
                                  setEditingOutletName(loc.name);
                                }}
                                className="min-h-[34px] px-2.5 py-1 rounded-lg bg-white hover:bg-zinc-100 border border-zinc-200 text-[#52525B] hover:text-[#141414] cursor-pointer"
                              >
                                <Edit3 size={13} aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                aria-label={`Hapus ${loc.name}`}
                                disabled={isBusy}
                                onClick={() => handleDeleteOutlet(loc)}
                                className="min-h-[34px] px-2.5 py-1 rounded-lg bg-white hover:bg-red-50 border border-zinc-200 hover:border-red-200 text-[#52525B] hover:text-red-700 cursor-pointer disabled:opacity-50"
                              >
                                <Trash2 size={13} aria-hidden="true" />
                              </button>
                            </div>
                          </>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
