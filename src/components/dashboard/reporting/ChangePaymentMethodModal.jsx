import { useEffect, useState } from 'react';
import {
  ArrowRight,
  ArrowLeftRight,
  CreditCard,
  QrCode,
  ShieldCheck,
  Wallet,
  X
} from 'lucide-react';
import {
  formatPaymentMethodLabel,
  normalizePaymentMethodKey
} from '../../../services/stockoService';

const PAYMENT_OPTIONS = [
  {
    id: 'qris',
    label: 'QRIS',
    desc: 'Dompet digital & transfer QR',
    icon: QrCode
  },
  {
    id: 'cash',
    label: 'Tunai',
    desc: 'Uang fisik di laci kasir',
    icon: Wallet
  },
  {
    id: 'card',
    label: 'Kartu',
    desc: 'Debit / kredit mesin EDC',
    icon: CreditCard
  }
];

const QUICK_REASONS = [
  'Pelanggan ganti bayar tunai',
  'Kendala scan / jaringan QRIS',
  'Pelanggan ganti ke QRIS',
  'Salah pilih metode di kasir'
];

export default function ChangePaymentMethodModal(props) {
  if (!props.isOpen) return null;
  const modalKey = `${props.targetLabel || 'tx'}-${normalizePaymentMethodKey(props.currentMethod)}`;
  return <ChangePaymentMethodModalContent key={modalKey} {...props} />;
}

function ChangePaymentMethodModalContent({
  onClose,
  targetLabel = 'Transaksi',
  currentMethod = 'qris',
  amount = 0,
  operatorName = 'Kasir Aktif',
  onConfirm
}) {
  const normalizedCurrent = normalizePaymentMethodKey(currentMethod);
  const defaultNextMethod =
    normalizedCurrent === 'qris' ? 'cash' : normalizedCurrent === 'cash' ? 'qris' : 'cash';

  const [selectedMethod, setSelectedMethod] = useState(defaultNextMethod);
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && !submitting) onClose?.();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [submitting, onClose]);

  const currentLabel = formatPaymentMethodLabel(normalizedCurrent);
  const nextLabel = formatPaymentMethodLabel(selectedMethod);
  const numericAmount = Number(amount || 0);
  const formattedAmount = `Rp ${numericAmount.toLocaleString('id-ID')}`;
  const isSameMethod = selectedMethod === normalizedCurrent;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isSameMethod || submitting) return;
    setSubmitting(true);
    try {
      await onConfirm?.({
        fromMethod: normalizedCurrent,
        toMethod: selectedMethod,
        reason:
          reason.trim() ||
          `Pelanggan mengganti metode pembayaran dari ${currentLabel} ke ${nextLabel}`
      });
      onClose?.();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center bg-[#141414]/55 backdrop-blur-[2px] p-0 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose?.();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="change-payment-title"
    >
      <form
        onSubmit={handleSubmit}
        className="w-full sm:max-w-lg bg-white border border-[#E5E5E5] rounded-t-3xl sm:rounded-2xl shadow-2xl flex flex-col max-h-[92dvh] overflow-hidden"
      >
        {/* Mobile drag handle */}
        <div className="sm:hidden flex justify-center pt-2.5 pb-1 shrink-0">
          <span className="w-10 h-1 rounded-full bg-zinc-200" />
        </div>

        {/* Sticky Header */}
        <div className="px-5 sm:px-6 py-4 border-b border-[#E5E5E5] flex items-start justify-between gap-3 shrink-0 bg-white">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#FEF3C7] border border-[#FDE68A] text-[#B45309] flex items-center justify-center shrink-0">
              <ArrowLeftRight size={18} />
            </div>
            <div>
              <h3
                id="change-payment-title"
                className="text-base font-extrabold text-[#141414] leading-snug"
              >
                Ganti Metode Pembayaran
              </h3>
              <p className="text-xs text-[#52525B] mt-0.5">
                Rekap metode lama dan baru akan direkonsiliasi otomatis tanpa nominal ganda.
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="Tutup modal"
            className="w-8 h-8 rounded-lg border border-transparent hover:border-[#E5E5E5] hover:bg-[#FAFAFA] text-[#52525B] hover:text-[#141414] flex items-center justify-center transition-colors cursor-pointer shrink-0"
          >
            <X size={16} />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="px-5 sm:px-6 py-5 space-y-5 overflow-y-auto">
          {/* Info Transaksi Saat Ini */}
          <div className="bg-[#FAFAFA] border border-[#E5E5E5] rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#52525B]">
                Transaksi &amp; Metode Saat Ini
              </p>
              <div className="flex items-center gap-2 mt-1 flex-wrap">
                <span className="text-xs font-bold text-[#141414] truncate">{targetLabel}</span>
                <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-mono font-extrabold uppercase bg-white border border-[#E5E5E5] text-[#141414]">
                  {currentLabel}
                </span>
              </div>
            </div>
            <div className="text-right">
              <p className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#52525B]">
                Nominal Transaksi
              </p>
              <p className="text-base font-mono font-extrabold text-[#141414] tabular-nums mt-0.5">
                {formattedAmount}
              </p>
            </div>
          </div>

          {/* Pilihan Metode Baru */}
          <div className="space-y-2">
            <label className="block text-[11px] font-mono font-bold uppercase tracking-wider text-[#52525B]">
              Pilih Metode Pembayaran Baru
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {PAYMENT_OPTIONS.map((opt) => {
                const Icon = opt.icon;
                const isCurrent = opt.id === normalizedCurrent;
                const isSelected = opt.id === selectedMethod && !isCurrent;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={isCurrent || submitting}
                    onClick={() => setSelectedMethod(opt.id)}
                    className={`text-left p-3.5 rounded-xl border-2 transition-colors flex sm:flex-col items-center sm:items-start gap-3 sm:gap-2 min-h-[56px] ${
                      isCurrent
                        ? 'bg-[#FAFAFA] border-[#E5E5E5] opacity-60 cursor-not-allowed'
                        : isSelected
                        ? 'bg-[#FFFBEB] border-[#F59E0B] cursor-pointer'
                        : 'bg-white border-[#E5E5E5] hover:border-zinc-300 cursor-pointer'
                    }`}
                  >
                    <div
                      className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                        isSelected
                          ? 'bg-[#F59E0B] text-[#141414]'
                          : 'bg-[#FAFAFA] border border-[#E5E5E5] text-[#52525B]'
                      }`}
                    >
                      <Icon size={16} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="text-xs font-extrabold text-[#141414]">{opt.label}</span>
                        {isCurrent && (
                          <span className="text-[9px] font-mono font-bold uppercase px-1.5 py-0.5 rounded bg-zinc-200 text-[#52525B]">
                            Saat Ini
                          </span>
                        )}
                      </div>
                      <p className="text-[10px] text-[#52525B] mt-0.5 leading-snug">{opt.desc}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Pratinjau Rekonsiliasi Otomatis */}
          {!isSameMethod && (
            <div className="bg-[#FFFBEB] border border-[#FDE68A] rounded-xl p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-mono font-extrabold uppercase tracking-wider text-[#B45309]">
                  Pratinjau Rekonsiliasi Rekapan
                </span>
                <span className="inline-flex items-center gap-1 text-[11px] font-mono font-extrabold text-[#141414]">
                  {currentLabel} <ArrowRight size={12} className="text-[#D97706]" /> {nextLabel}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs font-mono tabular-nums">
                <div className="bg-white border border-[#FDE68A] rounded-lg px-3 py-2">
                  <p className="text-[10px] text-[#52525B] font-sans font-semibold">
                    Rekap {currentLabel}
                  </p>
                  <p className="font-extrabold text-red-600 mt-0.5">- {formattedAmount}</p>
                </div>
                <div className="bg-white border border-[#FDE68A] rounded-lg px-3 py-2">
                  <p className="text-[10px] text-[#52525B] font-sans font-semibold">
                    Rekap {nextLabel}
                  </p>
                  <p className="font-extrabold text-emerald-700 mt-0.5">+ {formattedAmount}</p>
                </div>
              </div>
              <p className="text-[11px] text-[#78350F] leading-relaxed">
                Total omzet periode tetap{' '}
                <strong className="font-mono tabular-nums">{formattedAmount}</strong> (tidak
                dihitung ganda). Perubahan dicatat di Audit Trail atas nama{' '}
                <strong>{operatorName}</strong>.
              </p>
            </div>
          )}

          {/* Catatan / Alasan */}
          <div className="space-y-2">
            <label
              htmlFor="payment-change-reason"
              className="block text-[11px] font-mono font-bold uppercase tracking-wider text-[#52525B]"
            >
              Alasan / Catatan Rekonsiliasi (Opsional)
            </label>
            <div className="flex flex-wrap gap-1.5">
              {QUICK_REASONS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setReason(preset)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
                    reason === preset
                      ? 'bg-[#FEF3C7] border-[#F59E0B] text-[#141414]'
                      : 'bg-[#FAFAFA] border-[#E5E5E5] text-[#52525B] hover:border-zinc-300 hover:text-[#141414]'
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>
            <input
              id="payment-change-reason"
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={`Contoh: Pelanggan ganti bayar ${nextLabel.toLowerCase()} saat konfirmasi`}
              className="w-full bg-white border border-[#E5E5E5] rounded-xl px-3.5 py-2.5 text-xs font-medium text-[#141414] placeholder:text-zinc-400 focus:outline-none focus:border-[#F59E0B] focus:ring-2 focus:ring-[#F59E0B]/20"
            />
          </div>
        </div>

        {/* Sticky Footer */}
        <div className="px-5 sm:px-6 py-4 border-t border-[#E5E5E5] bg-[#FAFAFA] flex flex-col-reverse sm:flex-row sm:items-center justify-end gap-2.5 shrink-0">
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="w-full sm:w-auto px-4 py-2.5 min-h-[44px] rounded-xl bg-white hover:bg-zinc-100 border border-[#E5E5E5] text-xs font-bold text-[#141414] transition-colors cursor-pointer"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={isSameMethod || submitting}
            className="w-full sm:w-auto px-5 py-2.5 min-h-[44px] rounded-xl bg-[#F59E0B] hover:bg-[#D97706] disabled:opacity-50 disabled:cursor-not-allowed text-[#141414] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
          >
            <ShieldCheck size={15} />
            {submitting
              ? 'Memproses Rekonsiliasi...'
              : `Konfirmasi Pindah ke ${nextLabel}`}
          </button>
        </div>
      </form>
    </div>
  );
}
