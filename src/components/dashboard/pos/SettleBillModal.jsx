import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  CreditCard,
  QrCode,
  ShieldCheck,
  Wallet,
  X
} from 'lucide-react';

const METHOD_TABS = [
  { id: 'cash', label: 'Tunai', icon: Wallet },
  { id: 'qris', label: 'QRIS', icon: QrCode },
  { id: 'card', label: 'Kartu / EDC', icon: CreditCard }
];

export default function SettleBillModal({ order, onClose, onConfirm }) {
  if (!order) return null;
  return (
    <SettleBillModalContent
      key={order.id || order.orderNumber}
      order={order}
      onClose={onClose}
      onConfirm={onConfirm}
    />
  );
}

function SettleBillModalContent({ order, onClose, onConfirm }) {
  const totalAmount = Number(order.totalAmount || 0);
  const [method, setMethod] = useState('cash'); // 'cash' | 'qris' | 'card'
  const [cashReceived, setCashReceived] = useState(String(totalAmount || ''));
  const [cardType, setCardType] = useState('Debit');
  const [refCode, setRefCode] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && !submitting) onClose?.();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [submitting, onClose]);

  const numericCash = Number(cashReceived || 0);
  const cashChange = Math.max(0, numericCash - totalAmount);
  const isCashValid = numericCash >= totalAmount && totalAmount > 0;
  const canConfirm = !submitting && (method !== 'cash' || isCashValid);

  const quickCashOptions = [
    { label: 'Uang Pas', amount: totalAmount },
    { label: '50rb', amount: 50000 },
    { label: '100rb', amount: 100000 },
    { label: '200rb', amount: 200000 }
  ];

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!canConfirm) return;
    setSubmitting(true);
    try {
      const receivedAmount = method === 'cash' ? numericCash : totalAmount;
      const paymentNote =
        method === 'card'
          ? `${cardType}${refCode.trim() ? ` • Ref: ${refCode.trim()}` : ''}`
          : method === 'qris' && refCode.trim()
          ? `Ref QRIS: ${refCode.trim()}`
          : '';
      await onConfirm?.({
        order,
        method,
        receivedAmount,
        paymentNote
      });
      onClose?.();
    } finally {
      setSubmitting(false);
    }
  };

  const confirmButtonLabel =
    method === 'cash'
      ? 'Konfirmasi Bayar Tunai'
      : method === 'qris'
      ? 'Konfirmasi QRIS Lunas'
      : 'Konfirmasi EDC Lunas';

  return (
    <div
      className="fixed inset-0 z-[85] flex items-end sm:items-center justify-center bg-[#141414]/55 backdrop-blur-[2px] p-0 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose?.();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="settle-bill-title"
    >
      <form
        onSubmit={handleSubmit}
        className="w-full sm:max-w-md bg-white border border-[#E5E5E5] rounded-t-3xl sm:rounded-2xl shadow-2xl flex flex-col max-h-[92dvh] overflow-hidden"
      >
        <div className="sm:hidden flex justify-center pt-2.5 pb-1 shrink-0">
          <span className="w-10 h-1 rounded-full bg-zinc-200" />
        </div>

        {/* Header */}
        <div className="px-5 py-4 border-b border-[#E5E5E5] flex items-start justify-between gap-3 shrink-0">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 id="settle-bill-title" className="text-base font-extrabold text-[#141414]">
                Bayar Open Bill
              </h3>
              <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded-md bg-[#FAFAFA] border border-[#E5E5E5] text-[#52525B]">
                {order.orderNumber}
              </span>
            </div>
            <p className="text-xs text-[#52525B] mt-0.5">
              {order.tableNumber || 'Dine-In'} • {(order.items || []).reduce((s, i) => s + (Number(i.qty) || 0), 0)} item
            </p>
          </div>

          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="Tutup modal bayar"
            className="w-8 h-8 rounded-lg hover:bg-[#FAFAFA] border border-transparent hover:border-[#E5E5E5] text-[#52525B] hover:text-[#141414] flex items-center justify-center cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4 overflow-y-auto">
          {/* Ringkasan Tagihan */}
          <div className="bg-[#FAFAFA] border border-[#E5E5E5] rounded-xl p-4 flex items-center justify-between gap-3">
            <div>
              <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#52525B]">
                Total Tagihan
              </p>
              <p className="text-[11px] text-[#52525B] mt-0.5">
                Pilih metode lalu konfirmasi setelah pembayaran diterima.
              </p>
            </div>
            <span className="font-mono text-xl font-extrabold text-[#141414] tabular-nums shrink-0">
              Rp {totalAmount.toLocaleString('id-ID')}
            </span>
          </div>

          {/* 3 Tab Pemilih Metode (Hanya memilih tab, TIDAK langsung melunasi) */}
          <div className="space-y-1.5">
            <label className="block font-mono text-[10px] font-bold uppercase tracking-wider text-[#52525B]">
              1. Pilih Metode Pembayaran
            </label>
            <div className="grid grid-cols-3 gap-2">
              {METHOD_TABS.map((tab) => {
                const Icon = tab.icon;
                const active = method === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setMethod(tab.id)}
                    className={`py-3 px-2 rounded-xl border-2 text-xs font-extrabold flex flex-col items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                      active
                        ? 'bg-[#FEF3C7] border-[#F59E0B] text-[#141414]'
                        : 'bg-[#FAFAFA] border-[#E5E5E5] text-[#52525B] hover:bg-white hover:text-[#141414]'
                    }`}
                  >
                    <Icon size={16} className={active ? 'text-[#B45309]' : 'text-zinc-400'} />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Konten Langkah 2 Sesuai Metode Terpilih */}
          {method === 'cash' && (
            <div className="space-y-3 bg-white border border-[#E5E5E5] rounded-xl p-4">
              <div>
                <label className="block font-mono text-[10px] font-bold uppercase tracking-wider text-[#52525B] mb-1.5">
                  2. Nominal Uang Diterima (Rp)
                </label>
                <input
                  type="number"
                  inputMode="numeric"
                  autoFocus
                  placeholder="Masukkan nominal uang"
                  value={cashReceived}
                  onChange={(e) => setCashReceived(e.target.value)}
                  className="w-full bg-[#FAFAFA] border border-[#E5E5E5] rounded-xl px-4 py-3 text-lg font-extrabold font-mono text-center text-[#141414] tabular-nums focus:outline-none focus:bg-white focus:border-[#F59E0B] focus:ring-2 focus:ring-[#F59E0B]/20"
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {quickCashOptions.map((opt) => (
                  <button
                    key={opt.label}
                    type="button"
                    onClick={() => setCashReceived(String(opt.amount))}
                    className="min-h-[38px] py-2 px-2 rounded-lg bg-[#FAFAFA] hover:bg-[#FEF3C7] border border-[#E5E5E5] hover:border-[#F59E0B] text-[11px] font-bold text-[#141414] cursor-pointer transition-colors tabular-nums"
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              {isCashValid ? (
                <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3 flex items-center justify-between">
                  <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-emerald-700">
                    Kembalian
                  </span>
                  <span className="font-mono text-base font-extrabold text-emerald-700 tabular-nums">
                    Rp {cashChange.toLocaleString('id-ID')}
                  </span>
                </div>
              ) : (
                <p className="text-[11px] font-semibold text-red-600">
                  Nominal uang diterima harus minimal Rp {totalAmount.toLocaleString('id-ID')}.
                </p>
              )}
            </div>
          )}

          {method === 'qris' && (
            <div className="space-y-3 bg-[#FFFBEB] border border-[#FDE68A] rounded-xl p-4">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-white border border-[#FDE68A] text-[#B45309] flex items-center justify-center shrink-0">
                  <QrCode size={20} />
                </div>
                <div className="space-y-1">
                  <p className="text-xs font-extrabold text-[#141414]">
                    Verifikasi Pembayaran QRIS
                  </p>
                  <p className="text-[11px] text-[#78350F] leading-relaxed">
                    Minta pelanggan scan QRIS senilai{' '}
                    <strong className="font-mono tabular-nums">
                      Rp {totalAmount.toLocaleString('id-ID')}
                    </strong>
                    . Pastikan notifikasi masuk di perangkat kasir sebelum menekan tombol konfirmasi.
                  </p>
                </div>
              </div>

              <div>
                <label className="block font-mono text-[10px] font-bold uppercase tracking-wider text-[#78350F] mb-1">
                  No. Referensi QRIS (Opsional)
                </label>
                <input
                  type="text"
                  value={refCode}
                  onChange={(e) => setRefCode(e.target.value)}
                  placeholder="Contoh: RRN / 4 digit akhir mutasi"
                  className="w-full bg-white border border-[#FDE68A] rounded-xl px-3.5 py-2.5 text-xs font-mono font-semibold text-[#141414] focus:outline-none focus:border-[#F59E0B]"
                />
              </div>
            </div>
          )}

          {method === 'card' && (
            <div className="space-y-3 bg-[#FAFAFA] border border-[#E5E5E5] rounded-xl p-4">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#141414] text-[#F59E0B] flex items-center justify-center shrink-0">
                  <CreditCard size={19} />
                </div>
                <div className="space-y-1">
                  <p className="text-xs font-extrabold text-[#141414]">
                    Verifikasi Mesin EDC / Kartu
                  </p>
                  <p className="text-[11px] text-[#52525B] leading-relaxed">
                    Proses kartu sebesar{' '}
                    <strong className="font-mono text-[#141414] tabular-nums">
                      Rp {totalAmount.toLocaleString('id-ID')}
                    </strong>{' '}
                    di mesin EDC, lalu pastikan struk berstatus <strong>APPROVED</strong> sebelum konfirmasi.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                {['Debit', 'Kredit'].map((type) => (
                  <button
                    key={type}
                    type="button"
                    onClick={() => setCardType(type)}
                    className={`py-2 rounded-xl border-2 text-xs font-bold cursor-pointer transition-colors ${
                      cardType === type
                        ? 'bg-[#141414] border-[#141414] text-[#F59E0B]'
                        : 'bg-white border-[#E5E5E5] text-[#52525B]'
                    }`}
                  >
                    Kartu {type}
                  </button>
                ))}
              </div>

              <div>
                <label className="block font-mono text-[10px] font-bold uppercase tracking-wider text-[#52525B] mb-1">
                  Approval Code / No. Ref EDC (Opsional)
                </label>
                <input
                  type="text"
                  value={refCode}
                  onChange={(e) => setRefCode(e.target.value)}
                  placeholder="Contoh: APPR 482910"
                  className="w-full bg-white border border-[#E5E5E5] rounded-xl px-3.5 py-2.5 text-xs font-mono font-semibold text-[#141414] focus:outline-none focus:border-[#F59E0B]"
                />
              </div>
            </div>
          )}
        </div>

        {/* Sticky Footer (+ Safe Area HP) */}
        <div className="px-4 sm:px-5 pt-3.5 pb-[max(1rem,env(safe-area-inset-bottom))] border-t border-[#E5E5E5] bg-[#FAFAFA] flex flex-col-reverse sm:flex-row justify-end gap-2 shrink-0">
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="w-full sm:w-auto px-4 py-2.5 min-h-[44px] rounded-xl bg-white hover:bg-zinc-100 border border-[#E5E5E5] text-xs font-bold text-[#52525B] cursor-pointer"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={!canConfirm}
            className="w-full sm:w-auto px-5 py-2.5 min-h-[44px] rounded-xl bg-[#F59E0B] hover:bg-[#D97706] disabled:opacity-45 disabled:cursor-not-allowed text-[#141414] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
          >
            {method === 'cash' ? <CheckCircle2 size={15} /> : <ShieldCheck size={15} />}
            {submitting ? 'Memproses...' : confirmButtonLabel}
          </button>
        </div>
      </form>
    </div>
  );
}
