import { useState } from 'react';
import {
  X,
  Check,
  CreditCard,
  QrCode,
  Building2,
  Wallet,
  CalendarClock,
  ShieldCheck,
  Receipt,
  Loader2,
  Lock,
  MessageCircle,
  RefreshCw,
  Clock
} from 'lucide-react';
import {
  SUBSCRIPTION_PLANS,
  SUBSCRIPTION_PAYMENT_METHODS,
  buildWhatsAppPaymentConfirmationUrl,
  formatRupiah,
  getSubscriptionPlanById,
  getSubscriptionPlanPrice
} from '../../../data/subscriptionPlans';

const PAYMENT_ICON_MAP = {
  qris: QrCode,
  va_bank: Building2,
  ewallet: Wallet
};

function formatDateLong(iso) {
  if (!iso) return '-';
  try {
    return new Date(iso).toLocaleDateString('id-ID', {
      day: 'numeric',
      month: 'long',
      year: 'numeric'
    });
  } catch {
    return '-';
  }
}

export default function SubscriptionBillingModal({
  isOpen,
  onClose,
  subscriptionState,
  invoices = [],
  businessName = 'Usaha Anda',
  isSimulationMode = false,
  onCreateInvoice,
  onConfirmPayment,
  onRefreshSubscription,
  onSelectSimulationPreset
}) {
  const [selectedPlanId, setSelectedPlanId] = useState(
    subscriptionState?.preferredPlanId || subscriptionState?.effectivePlanId || 'pro'
  );
  const [billingCycle, setBillingCycle] = useState(subscriptionState?.billingCycle || 'monthly');
  const [paymentMethod, setPaymentMethod] = useState(subscriptionState?.paymentMethod || 'qris');
  const [pendingInvoice, setPendingInvoice] = useState(null);
  const [submittedInvoice, setSubmittedInvoice] = useState(null);
  const [paymentRef, setPaymentRef] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);

  if (!isOpen) return null;

  const waitingInvoice =
    submittedInvoice ||
    (Array.isArray(invoices)
      ? invoices.find((inv) => inv.status === 'waiting_verification')
      : null);

  const currentPlan = getSubscriptionPlanById(subscriptionState?.effectivePlanId || 'pro');
  const pricing = getSubscriptionPlanPrice(selectedPlanId, billingCycle);
  const activePaymentInfo =
    SUBSCRIPTION_PAYMENT_METHODS.find((m) => m.id === paymentMethod) ||
    SUBSCRIPTION_PAYMENT_METHODS[0];

  const handleGenerateInvoice = async () => {
    setIsSubmitting(true);
    try {
      const res = await onCreateInvoice?.({
        planId: selectedPlanId,
        billingCycle,
        paymentMethod
      });
      if (res?.success && res?.invoice) {
        setPendingInvoice(res.invoice);
        setSubmittedInvoice(null);
        setPaymentRef('');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCompletePayment = async () => {
    if (!pendingInvoice) return;
    setIsSubmitting(true);
    try {
      const res = await onConfirmPayment?.({
        invoice: pendingInvoice,
        paymentReference: paymentRef.trim()
      });
      if (res?.success) {
        if (res.awaitingVerification) {
          setSubmittedInvoice(
            res.submittedInvoice || {
              ...pendingInvoice,
              status: 'waiting_verification',
              paymentReference: paymentRef.trim()
            }
          );
          setPendingInvoice(null);
          setPaymentRef('');
        } else {
          setPendingInvoice(null);
          setSubmittedInvoice(null);
          setPaymentRef('');
        }
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRefreshStatus = async () => {
    if (!onRefreshSubscription) return;
    setIsRefreshing(true);
    try {
      await onRefreshSubscription();
    } finally {
      setIsRefreshing(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[90] bg-zinc-950/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-5 overflow-hidden"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-4xl bg-white rounded-t-3xl sm:rounded-3xl border-t sm:border border-[#E5E5E5] shadow-2xl overflow-hidden max-h-[94dvh] sm:max-h-[92dvh] flex flex-col"
      >
        {/* Header */}
        <div className="px-4 sm:px-6 py-3.5 sm:py-4 bg-[#141414] text-white flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#F59E0B] text-[#141414] flex items-center justify-center shrink-0">
              <CreditCard size={19} />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-extrabold tracking-tight truncate">
                Langganan &amp; Pembayaran Stocko
              </h2>
              <p className="text-[11px] text-zinc-400 font-medium truncate">
                Kelola paket bulanan atau tahunan, cek sisa masa aktif, dan riwayat tagihan.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal langganan"
            className="w-9 h-9 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-300 hover:text-white flex items-center justify-center cursor-pointer transition-colors shrink-0"
          >
            <X size={18} />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] overflow-y-auto overscroll-y-contain space-y-5 sm:space-y-6">
          {/* Status Langganan Saat Ini */}
          <div className="bg-[#FAFAFA] border border-[#E5E5E5] rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-[10px] font-extrabold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-[#141414] text-[#F59E0B]">
                  {currentPlan.name}
                </span>
                <span
                  className={`font-mono text-[10px] font-bold px-2.5 py-0.5 rounded-full border ${
                    subscriptionState?.isExpired
                      ? 'bg-red-100 text-red-700 border-red-200'
                      : subscriptionState?.isTrialing
                      ? 'bg-[#FEF3C7] text-[#B45309] border-[#FDE68A]'
                      : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  }`}
                >
                  {subscriptionState?.isExpired
                    ? 'Masa Aktif Berakhir'
                    : subscriptionState?.isTrialing
                    ? `Uji Coba Gratis • Sisa ${subscriptionState.daysRemaining} Hari`
                    : `Aktif ${subscriptionState?.billingCycle === 'yearly' ? 'Tahunan' : 'Bulanan'} • Sisa ${subscriptionState?.daysRemaining} Hari`}
                </span>
              </div>
              <p className="text-xs text-[#52525B] font-medium flex items-center gap-1.5">
                <CalendarClock size={13} className="text-[#D97706] shrink-0" />
                <span>
                  Berlaku sampai: <strong className="text-[#141414]">{formatDateLong(subscriptionState?.periodEndIso)}</strong>
                </span>
              </p>
            </div>

            {isSimulationMode && onSelectSimulationPreset && (
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onSelectSimulationPreset('trial_14')}
                  className="px-2.5 py-1.5 rounded-lg bg-white border border-zinc-200 hover:border-[#F59E0B] text-[11px] font-bold text-[#141414] cursor-pointer"
                >
                  Trial 14 Hr
                </button>
                <button
                  type="button"
                  onClick={() => onSelectSimulationPreset('trial_expiring')}
                  className="px-2.5 py-1.5 rounded-lg bg-[#FEF3C7] border border-[#FDE68A] hover:bg-[#FDE68A] text-[11px] font-bold text-[#B45309] cursor-pointer"
                >
                  Sisa 2 Hr
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onSelectSimulationPreset('expired');
                    onClose?.();
                  }}
                  className="px-2.5 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-[11px] font-bold text-white inline-flex items-center gap-1 cursor-pointer"
                >
                  <Lock size={11} />
                  <span>Tes Paket Habis</span>
                </button>
              </div>
            )}
          </div>

          {/* Status Menunggu Verifikasi Admin STOCKO (Akun Asli) */}
          {!isSimulationMode && waitingInvoice && !pendingInvoice && (
            <div className="bg-blue-50/80 border-2 border-blue-200 rounded-2xl p-4 sm:p-5 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0">
                    <Clock size={18} />
                  </div>
                  <div className="space-y-0.5">
                    <span className="font-mono text-[10px] font-extrabold uppercase tracking-wider text-blue-700">
                      Menunggu Verifikasi Admin STOCKO
                    </span>
                    <h3 className="text-sm font-extrabold text-[#141414]">
                      Konfirmasi Pembayaran {waitingInvoice.id} Diterima
                    </h3>
                    <p className="text-xs text-[#52525B] font-medium">
                      Paket <strong>{getSubscriptionPlanById(waitingInvoice.planId).name}</strong> (
                      {waitingInvoice.billingCycle === 'yearly' ? 'Tahunan' : 'Bulanan'} •{' '}
                      <strong>{formatRupiah(waitingInvoice.amount)}</strong>) akan aktif segera
                      setelah Tim Billing STOCKO memverifikasi mutasi pembayaran Anda.
                    </p>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <a
                  href={buildWhatsAppPaymentConfirmationUrl({
                    invoiceId: waitingInvoice.id,
                    planId: waitingInvoice.planId,
                    billingCycle: waitingInvoice.billingCycle,
                    amount: waitingInvoice.amount,
                    businessName,
                    paymentMethod: waitingInvoice.paymentMethod,
                    paymentReference: waitingInvoice.paymentReference
                  })}
                  target="_blank"
                  rel="noreferrer"
                  className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold inline-flex items-center gap-1.5 transition-colors"
                >
                  <MessageCircle size={14} />
                  <span>Kirim Bukti via WhatsApp Admin STOCKO</span>
                </a>

                {onRefreshSubscription && (
                  <button
                    type="button"
                    disabled={isRefreshing}
                    onClick={handleRefreshStatus}
                    className="px-3.5 py-2.5 rounded-xl bg-white border border-blue-200 hover:bg-blue-100/50 text-blue-900 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                  >
                    <RefreshCw size={13} className={isRefreshing ? 'animate-spin' : ''} />
                    <span>Cek Status Aktivasi</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {!pendingInvoice ? (
            <>
              {/* Toggle Bulanan vs Tahunan */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-extrabold text-[#141414]">
                    1. Pilih Siklus &amp; Paket Langganan
                  </h3>
                  <p className="text-xs text-[#52525B] font-medium">
                    Pilih bayar bulanan yang fleksibel atau tahunan dengan diskon 20%.
                  </p>
                </div>

                <div className="inline-flex items-center bg-zinc-100 border border-zinc-200 p-1 rounded-xl w-fit">
                  <button
                    type="button"
                    onClick={() => setBillingCycle('monthly')}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-extrabold transition-all cursor-pointer ${
                      billingCycle === 'monthly'
                        ? 'bg-[#141414] text-[#F59E0B] shadow-sm'
                        : 'text-[#52525B] hover:text-[#141414]'
                    }`}
                  >
                    Bulanan
                  </button>
                  <button
                    type="button"
                    onClick={() => setBillingCycle('yearly')}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-extrabold inline-flex items-center gap-1.5 transition-all cursor-pointer ${
                      billingCycle === 'yearly'
                        ? 'bg-[#141414] text-[#F59E0B] shadow-sm'
                        : 'text-[#52525B] hover:text-[#141414]'
                    }`}
                  >
                    <span>Tahunan</span>
                    <span className="bg-emerald-500 text-white text-[9px] font-mono px-1.5 py-0.5 rounded-full">
                      Diskon 20%
                    </span>
                  </button>
                </div>
              </div>

              {/* 3 Kartu Paket */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
                {SUBSCRIPTION_PLANS.map((plan) => {
                  const isSelected = selectedPlanId === plan.id;
                  const pInfo = getSubscriptionPlanPrice(plan.id, billingCycle);
                  const PlanIcon = plan.icon;

                  return (
                    <button
                      key={plan.id}
                      type="button"
                      onClick={() => setSelectedPlanId(plan.id)}
                      className={`text-left p-4 rounded-2xl border-2 transition-all cursor-pointer flex flex-col justify-between gap-3 ${
                        isSelected
                          ? 'bg-[#FEF3C7]/40 border-[#F59E0B] shadow-sm'
                          : 'bg-white border-[#E5E5E5] hover:border-zinc-300'
                      }`}
                    >
                      <div className="space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <div
                              className={`w-8 h-8 rounded-xl flex items-center justify-center ${
                                isSelected
                                  ? 'bg-[#141414] text-[#F59E0B]'
                                  : 'bg-[#FAFAFA] border border-[#E5E5E5] text-[#D97706]'
                              }`}
                            >
                              <PlanIcon size={15} />
                            </div>
                            <div>
                              <p className="text-xs font-extrabold text-[#141414] leading-tight">
                                {plan.name.replace('Paket ', '')}
                              </p>
                              <p className="text-[10px] text-[#52525B] font-medium">
                                {plan.subtitle}
                              </p>
                            </div>
                          </div>
                          <span
                            className={`w-5 h-5 rounded-full border flex items-center justify-center shrink-0 ${
                              isSelected
                                ? 'bg-[#F59E0B] border-[#F59E0B] text-[#141414]'
                                : 'bg-white border-zinc-300 text-transparent'
                            }`}
                          >
                            <Check size={11} strokeWidth={3} />
                          </span>
                        </div>

                        <div className="pt-1">
                          {billingCycle === 'yearly' && (
                            <div className="flex items-center gap-1.5 mb-0.5">
                              <span className="font-mono text-[11px] font-semibold text-zinc-400 line-through tabular-nums">
                                {formatRupiah(pInfo.originalTotalAmount)}
                              </span>
                              <span className="font-mono text-[9px] font-extrabold bg-emerald-50 text-emerald-700 border border-emerald-200 px-1.5 py-0.5 rounded">
                                Diskon {pInfo.discountPct}%
                              </span>
                            </div>
                          )}
                          <p className="font-mono text-lg font-black text-[#141414] tabular-nums">
                            {formatRupiah(pInfo.totalAmount)}
                            <span className="text-[10px] font-semibold text-[#52525B] ml-1">
                              {pInfo.periodLabel}
                            </span>
                          </p>
                          {billingCycle === 'yearly' ? (
                            <p className="text-[10px] font-bold text-emerald-700 mt-0.5">
                              Setara {formatRupiah(pInfo.monthlyEquivalent)}/bln • Hemat{' '}
                              {formatRupiah(pInfo.savingsAmount)}
                            </p>
                          ) : (
                            <p className="text-[10px] font-medium text-[#52525B] mt-0.5">
                              Aktif 30 hari penuh • Bisa upgrade kapan saja
                            </p>
                          )}
                        </div>

                        <ul className="space-y-1 pt-2 border-t border-zinc-200/70">
                          {plan.included.slice(0, 3).map((feat, i) => (
                            <li
                              key={i}
                              className="flex items-start gap-1.5 text-[10px] text-[#52525B] font-medium leading-snug"
                            >
                              <Check size={11} className="text-[#D97706] shrink-0 mt-0.5" />
                              <span className="line-clamp-2">{feat}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Metode Pembayaran */}
              <div className="space-y-2.5">
                <h3 className="text-sm font-extrabold text-[#141414]">
                  2. Pilih Metode Pembayaran
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {SUBSCRIPTION_PAYMENT_METHODS.map((pm) => {
                    const active = paymentMethod === pm.id;
                    const Icon = PAYMENT_ICON_MAP[pm.id] || CreditCard;
                    return (
                      <button
                        key={pm.id}
                        type="button"
                        onClick={() => setPaymentMethod(pm.id)}
                        className={`text-left p-3.5 rounded-2xl border-2 transition-all cursor-pointer flex items-start gap-3 ${
                          active
                            ? 'bg-[#FEF3C7]/35 border-[#F59E0B]'
                            : 'bg-[#FAFAFA] border-[#E5E5E5] hover:border-zinc-300'
                        }`}
                      >
                        <div
                          className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                            active
                              ? 'bg-[#141414] text-[#F59E0B]'
                              : 'bg-white border border-[#E5E5E5] text-[#D97706]'
                          }`}
                        >
                          <Icon size={16} />
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-extrabold text-[#141414] leading-snug">
                            {pm.title}
                          </p>
                          <p className="text-[10px] text-[#52525B] font-medium mt-0.5 leading-snug line-clamp-2">
                            {pm.desc}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Ringkasan & Tombol Buat Tagihan */}
              <div className="bg-[#141414] text-white rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <p className="text-[11px] font-bold text-zinc-400">
                    Total Tagihan ({pricing.plan.name} •{' '}
                    {billingCycle === 'yearly' ? 'Tahunan 365 Hari' : 'Bulanan 30 Hari'})
                  </p>
                  <div className="flex items-baseline gap-2">
                    <span className="font-mono text-2xl font-black text-[#F59E0B] tabular-nums">
                      {formatRupiah(pricing.totalAmount)}
                    </span>
                    {pricing.savingsAmount > 0 && (
                      <span className="text-[11px] font-bold text-emerald-400">
                        Hemat {formatRupiah(pricing.savingsAmount)}
                      </span>
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={handleGenerateInvoice}
                  className="px-5 py-3 rounded-xl bg-[#F59E0B] hover:bg-[#D97706] text-[#141414] text-xs font-extrabold inline-flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-60"
                >
                  {isSubmitting ? <Loader2 size={15} className="animate-spin" /> : <CreditCard size={15} />}
                  <span>Lanjut ke Pembayaran</span>
                </button>
              </div>
            </>
          ) : (
            /* Langkah Konfirmasi Pembayaran Invoice */
            <div className="bg-[#FFFBEB]/60 border-2 border-[#F59E0B] rounded-2xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#FDE68A]">
                <div>
                  <span className="font-mono text-[10px] font-extrabold uppercase tracking-wider text-[#B45309]">
                    Tagihan Aktif • Menunggu Pembayaran
                  </span>
                  <h3 className="text-base font-extrabold text-[#141414] mt-0.5">
                    {pendingInvoice.id}
                  </h3>
                </div>
                <span className="font-mono text-xl font-black text-[#141414] tabular-nums">
                  {formatRupiah(pendingInvoice.amount)}
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="bg-white border border-[#E5E5E5] rounded-2xl p-4 space-y-2">
                  <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#52525B]">
                    Instruksi {activePaymentInfo.title}
                  </p>
                  <p className="text-xs font-bold text-[#141414]">
                    {activePaymentInfo.accountLabel}
                  </p>
                  <p className="font-mono text-xs font-bold text-[#B45309] bg-[#FEF3C7]/60 border border-[#FDE68A] rounded-xl px-3 py-2">
                    {activePaymentInfo.accountDetail}
                  </p>
                  <p className="text-[11px] text-[#52525B] leading-relaxed">
                    Paket <strong>{getSubscriptionPlanById(pendingInvoice.planId).name}</strong> (
                    {pendingInvoice.billingCycle === 'yearly' ? '365 hari / Tahunan' : '30 hari / Bulanan'}
                    ) akan langsung aktif setelah pembayaran dikonfirmasi.
                  </p>
                </div>

                <div className="bg-white border border-[#E5E5E5] rounded-2xl p-4 flex flex-col justify-between gap-3">
                  <div className="space-y-2">
                    <label
                      htmlFor="billing-payment-ref"
                      className="block text-xs font-extrabold text-[#141414]"
                    >
                      Nomor Referensi / Catatan Pembayaran (Opsional)
                    </label>
                    <input
                      id="billing-payment-ref"
                      type="text"
                      value={paymentRef}
                      onChange={(e) => setPaymentRef(e.target.value)}
                      placeholder="Contoh: TRF-BCA-98213 atau QRIS-LUNAS"
                      className="w-full bg-[#FAFAFA] border border-[#E5E5E5] rounded-xl px-3.5 py-2.5 text-xs font-semibold text-[#141414] focus:outline-none focus:border-[#F59E0B]"
                    />
                    <p className="text-[10px] text-[#52525B]">
                      {isSimulationMode
                        ? 'Mode Simulasi: klik tombol di bawah untuk langsung menyimulasikan pembayaran lunas.'
                        : 'Setelah Anda klik tombol di bawah, status berubah menjadi Menunggu Verifikasi Admin STOCKO dan Anda dapat mengirim bukti transfer via WhatsApp.'}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={isSubmitting}
                      onClick={() => setPendingInvoice(null)}
                      className="px-3.5 py-2.5 rounded-xl border border-[#E5E5E5] bg-white hover:bg-zinc-50 text-xs font-bold text-[#52525B] cursor-pointer"
                    >
                      Ganti Paket
                    </button>
                    <button
                      type="button"
                      disabled={isSubmitting}
                      onClick={handleCompletePayment}
                      className="flex-1 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                    >
                      {isSubmitting ? (
                        <Loader2 size={14} className="animate-spin" />
                      ) : (
                        <ShieldCheck size={14} />
                      )}
                      <span>
                        {isSimulationMode
                          ? 'Simulasikan Lunas & Aktifkan'
                          : 'Saya Sudah Bayar — Kirim Verifikasi'}
                      </span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Riwayat Tagihan */}
          {Array.isArray(invoices) && invoices.length > 0 && (
            <div className="space-y-2.5">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#52525B] flex items-center gap-1.5">
                <Receipt size={13} className="text-[#D97706]" />
                <span>Riwayat Tagihan Terakhir</span>
              </h3>
              <div className="border border-[#E5E5E5] rounded-2xl overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#FAFAFA] border-b border-[#E5E5E5] text-[10px] font-bold uppercase text-[#52525B]">
                      <tr>
                        <th className="px-3.5 py-2.5">Invoice</th>
                        <th className="px-3.5 py-2.5">Paket</th>
                        <th className="px-3.5 py-2.5">Nominal</th>
                        <th className="px-3.5 py-2.5">Status</th>
                        <th className="px-3.5 py-2.5">Tanggal</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E5E5E5]">
                      {invoices.slice(0, 6).map((inv) => (
                        <tr key={inv.id} className="bg-white">
                          <td className="px-3.5 py-2.5 font-mono font-bold text-[#141414]">
                            {inv.id}
                          </td>
                          <td className="px-3.5 py-2.5 font-semibold text-[#52525B]">
                            {getSubscriptionPlanById(inv.planId).name.replace('Paket ', '')} •{' '}
                            {inv.billingCycle === 'yearly' ? 'Tahunan' : 'Bulanan'}
                          </td>
                          <td className="px-3.5 py-2.5 font-mono font-bold text-[#141414] tabular-nums">
                            {formatRupiah(inv.amount)}
                          </td>
                          <td className="px-3.5 py-2.5">
                            <span
                              className={`font-mono text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                                inv.status === 'paid'
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                  : inv.status === 'waiting_verification'
                                  ? 'bg-blue-50 text-blue-700 border-blue-200'
                                  : 'bg-[#FEF3C7] text-[#B45309] border-[#FDE68A]'
                              }`}
                            >
                              {inv.status === 'paid'
                                ? 'Lunas'
                                : inv.status === 'waiting_verification'
                                ? 'Menunggu Verifikasi'
                                : 'Menunggu Bayar'}
                            </span>
                          </td>
                          <td className="px-3.5 py-2.5 text-[#52525B]">
                            {formatDateLong(inv.paidAt || inv.createdAt)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
