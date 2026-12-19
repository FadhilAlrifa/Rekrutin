import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Store, Edit3, Trash2, X, CreditCard, MessageCircle, CheckCircle2 } from 'lucide-react';
import {
  buildWhatsAppPaymentConfirmationUrl,
  getSubscriptionPlanById
} from '../../../data/subscriptionPlans';

const EXTRA_BRANCH_MONTHLY_FEE = getSubscriptionPlanById('enterprise').monthlyPrice;

export default function EnterpriseBranchModal({
  isOpen,
  onClose,
  locations = [],
  onAddOutletLocation,
  onRenameOutletLocation,
  onDeleteOutletLocation,
  onAfterDeleteOutlet,
  extraOutletSlots = 0,
  onUnlockExtraOutletSlot,
  isSimulationMode = false,
  businessName = 'Usaha Enterprise'
}) {
  const outletLocations = locations.filter((l) => l.type === 'outlet');
  const maxOutletQuota = 1 + Math.max(0, Number(extraOutletSlots) || 0);
  const [newOutletName, setNewOutletName] = useState('');
  const [editingOutletId, setEditingOutletId] = useState('');
  const [editingOutletName, setEditingOutletName] = useState('');
  const [isBusy, setIsBusy] = useState(false);
  const [pendingPaidBranchName, setPendingPaidBranchName] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('qris');
  const [branchInvoiceCode, setBranchInvoiceCode] = useState('');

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
      const res = await onAddOutletLocation?.(newOutletName.trim());
      if (res?.requiresPayment) {
        setPendingPaidBranchName(res.pendingName || newOutletName.trim());
        setBranchInvoiceCode(`BR-${Date.now().toString().slice(-6)}`);
      } else {
        setNewOutletName('');
        setPendingPaidBranchName('');
      }
    } finally {
      setIsBusy(false);
    }
  };

  const handleConfirmBranchAddonPayment = async () => {
    if (!pendingPaidBranchName || !onUnlockExtraOutletSlot) return;
    setIsBusy(true);
    try {
      const res = await onUnlockExtraOutletSlot(pendingPaidBranchName);
      if (res?.ok !== false) {
        setPendingPaidBranchName('');
        setBranchInvoiceCode('');
        setNewOutletName('');
      }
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

            <div className="flex items-center justify-between gap-2 bg-[#FAFAFA] border border-zinc-200 rounded-xl px-3.5 py-2.5">
              <div>
                <p className="text-[11px] font-extrabold text-[#141414]">
                  Kuota Cabang Aktif: {outletLocations.length} / {maxOutletQuota} Outlet
                </p>
                <p className="text-[10px] text-[#52525B]">
                  Cabang ke-1 termasuk paket • Cabang tambahan: <span className="font-bold text-[#B45309]">Rp {EXTRA_BRANCH_MONTHLY_FEE.toLocaleString('id-ID')}/bln</span>
                </p>
              </div>
              <span className="font-mono text-[10px] font-bold uppercase px-2 py-0.5 rounded-lg bg-[#FEF3C7] text-[#B45309] border border-[#FDE68A] shrink-0">
                {outletLocations.length >= maxOutletQuota ? 'Perlu Slot' : 'Tersedia'}
              </span>
            </div>

            {pendingPaidBranchName && (
              <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-xs font-extrabold text-amber-950">
                      Tambah Cabang &ldquo;{pendingPaidBranchName}&rdquo; — Rp {EXTRA_BRANCH_MONTHLY_FEE.toLocaleString('id-ID')}/bln
                    </p>
                    <p className="text-[11px] text-amber-900 mt-0.5">
                      Kuota cabang paket Anda ({maxOutletQuota} outlet) sudah terpakai penuh. Aktifkan 1 slot cabang tambahan untuk melanjutkan.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPendingPaidBranchName('')}
                    className="text-amber-900 hover:text-amber-950 p-1 cursor-pointer"
                    aria-label="Batalkan tambah cabang berbayar"
                  >
                    <X size={14} />
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  {[
                    { id: 'qris', label: 'QRIS' },
                    { id: 'bank_transfer', label: 'Transfer Bank' }
                  ].map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setPaymentMethod(m.id)}
                      className={`px-3 py-1.5 rounded-xl text-[11px] font-extrabold border cursor-pointer transition-colors ${
                        paymentMethod === m.id
                          ? 'bg-[#141414] text-[#F59E0B] border-[#141414]'
                          : 'bg-white text-[#52525B] border-amber-200 hover:text-[#141414]'
                      }`}
                    >
                      <CreditCard size={12} className="inline mr-1" />
                      {m.label}
                    </button>
                  ))}
                </div>

                <div className="flex flex-col sm:flex-row gap-2">
                  {!isSimulationMode && (
                    <a
                      href={buildWhatsAppPaymentConfirmationUrl({
                        invoiceId: branchInvoiceCode || 'BR-ADDON',
                        planId: 'enterprise',
                        billingCycle: 'monthly',
                        businessName: `${businessName} (Tambah Cabang: ${pendingPaidBranchName})`,
                        amount: EXTRA_BRANCH_MONTHLY_FEE,
                        paymentMethod: paymentMethod === 'bank_transfer' ? 'va_bank' : paymentMethod
                      })}
                      target="_blank"
                      rel="noreferrer"
                      className="flex-1 min-h-[38px] px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-extrabold inline-flex items-center justify-center gap-1.5"
                    >
                      <MessageCircle size={13} /> Konfirmasi Bayar WA
                    </a>
                  )}
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={handleConfirmBranchAddonPayment}
                    className="flex-1 min-h-[38px] px-3 py-2 rounded-xl bg-[#141414] hover:bg-zinc-800 text-[#F59E0B] text-[11px] font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <CheckCircle2 size={13} />
                    {isSimulationMode
                      ? `Simulasi Bayar Rp ${EXTRA_BRANCH_MONTHLY_FEE.toLocaleString('id-ID')}`
                      : 'Aktifkan Slot Cabang'}
                  </button>
                </div>
              </div>
            )}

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
