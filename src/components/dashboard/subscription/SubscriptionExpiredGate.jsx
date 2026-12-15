import { useState } from 'react';
import {
  Lock,
  ShieldCheck,
  Check,
  CreditCard,
  QrCode,
  Building2,
  Wallet,
  LogOut,
  Loader2,
  RotateCcw,
  Users,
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

export default function SubscriptionExpiredGate({
  subscriptionState,
  invoices = [],
  userRole = 'superadmin',
  businessName = 'Usaha Anda',
  isSimulationMode = false,
  onCreateInvoice,
  onConfirmPayment,
  onRefreshSubscription,
  onLogout,
  onSwitchRole,
  onResetSimulationTrial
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

  const isOwner = userRole === 'superadmin';
  const waitingInvoice =
    submittedInvoice ||
    (Array.isArray(invoices)
      ? invoices.find((inv) => inv.status === 'waiting_verification')
      : null);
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

  // Tampilan Terkunci Sopan untuk Karyawan (Kasir / Stocker / Waiter / Finance)
  if (!isOwner) {
    return (
      <div className="min-h-screen bg-[#FAFAFA] flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-white border border-[#E5E5E5] rounded-3xl shadow-xl p-6 sm:p-8 text-center space-y-5">
          <div className="w-16 h-16 rounded-2xl bg-red-50 border border-red-200 text-red-600 flex items-center justify-center mx-auto">
            <Lock size={30} />
          </div>

          <div className="space-y-2">
            <span className="font-mono text-[10px] font-extrabold uppercase tracking-wider px-2.5 py-1 rounded-full bg-red-100 text-red-700 border border-red-200">
              Akses Sementara Dikunci
            </span>
            <h1 className="text-xl font-extrabold text-[#141414] tracking-tight">
              Masa Aktif Paket Toko Telah Berakhir
            </h1>
            <p className="text-xs text-[#52525B] font-medium leading-relaxed">
              Operasional kasir, gudang, dan laporan untuk <strong>{businessName}</strong> dijeda
              sementara hingga <strong>Owner / Admin</strong> memperbarui pembayaran paket
              langganan Stocko.
            </p>
          </div>

          <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-3.5 text-left flex items-start gap-2.5">
            <ShieldCheck size={16} className="text-emerald-600 shrink-0 mt-0.5" />
            <p className="text-[11px] text-emerald-900 font-medium leading-relaxed">
              Semua data menu, stok gudang, dan transaksi toko tetap tersimpan aman dan langsung
              bisa diakses kembali setelah paket diperpanjang.
            </p>
          </div>

          <div className="flex flex-col gap-2 pt-1">
            {!isSimulationMode && onRefreshSubscription && (
              <button
                type="button"
                disabled={isRefreshing}
                onClick={handleRefreshStatus}
                className="w-full py-2.5 rounded-xl bg-[#141414] hover:bg-zinc-800 text-[#F59E0B] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                <RefreshCw size={14} className={isRefreshing ? 'animate-spin' : ''} />
                <span>Cek Status Langganan</span>
              </button>
            )}
            {isSimulationMode && onSwitchRole && (
              <button
                type="button"
                onClick={() => onSwitchRole('superadmin')}
                className="w-full py-2.5 rounded-xl bg-[#141414] hover:bg-zinc-800 text-[#F59E0B] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Users size={14} />
                <span>Pindah ke Role Admin untuk Perpanjang (Demo)</span>
              </button>
            )}
            <button
              type="button"
              onClick={onLogout}
              className="w-full py-2.5 rounded-xl bg-white border border-[#E5E5E5] hover:bg-zinc-50 text-[#52525B] text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <LogOut size={14} />
              <span>Keluar Akun</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Tampilan Terkunci + Perpanjangan Langsung untuk Owner / Superadmin
  return (
    <div className="min-h-screen bg-[#FAFAFA] py-6 sm:py-10 px-4">
      <div className="max-w-4xl mx-auto space-y-5">
        {/* Header Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <img src="/logo-stocko.png" alt="Stocko Logo" className="w-9 h-9 object-contain" />
            <div>
              <span className="font-extrabold text-lg text-[#141414] tracking-tight">
                Stocko<span className="text-[#F59E0B]">.</span>
              </span>
              <p className="text-[11px] text-[#52525B] font-semibold -mt-0.5">{businessName}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isSimulationMode && onSwitchRole && (
              <button
                type="button"
                onClick={() => onSwitchRole('kasir')}
                className="px-3 py-2 rounded-xl bg-white border border-zinc-200 hover:border-zinc-300 text-[11px] font-bold text-[#52525B] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Users size={13} />
                <span>Lihat Tampilan Kasir</span>
              </button>
            )}
            {isSimulationMode && onResetSimulationTrial && (
              <button
                type="button"
                onClick={onResetSimulationTrial}
                className="px-3 py-2 rounded-xl bg-[#FEF3C7] border border-[#FDE68A] hover:bg-[#FDE68A] text-[11px] font-bold text-[#B45309] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw size={13} />
                <span>Reset Demo Trial 14 Hr</span>
              </button>
            )}
            <button
              type="button"
              onClick={onLogout}
              className="px-3.5 py-2 rounded-xl bg-white border border-[#E5E5E5] hover:bg-red-50 hover:border-red-200 hover:text-red-700 text-xs font-bold text-[#52525B] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <LogOut size={14} />
              <span>Keluar</span>
            </button>
          </div>
        </div>

        {/* Main Card */}
        <div className="bg-white border border-[#E5E5E5] rounded-3xl shadow-xl overflow-hidden">
          <div className="bg-[#141414] text-white p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3.5">
              <div className="w-12 h-12 rounded-2xl bg-red-600 text-white flex items-center justify-center shrink-0">
                <Lock size={22} />
              </div>
              <div className="space-y-1">
                <span className="font-mono text-[10px] font-extrabold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-red-500/20 text-red-300 border border-red-500/40">
                  Masa Aktif Berakhir • {formatDateLong(subscriptionState?.periodEndIso)}
                </span>
                <h1 className="text-lg sm:text-xl font-extrabold tracking-tight">
                  Perbarui Pembayaran untuk Melanjutkan Operasional
                </h1>
                <p className="text-xs text-zinc-400 font-medium leading-relaxed">
                  Akses Kasir POS, Gudang, dan Laporan dikunci sementara hingga paket diperpanjang.
                </p>
              </div>
            </div>

            <div className="bg-emerald-500/15 border border-emerald-500/30 rounded-2xl px-3.5 py-2.5 flex items-center gap-2 shrink-0">
              <ShieldCheck size={16} className="text-emerald-400 shrink-0" />
              <span className="text-[11px] font-bold text-emerald-300">
                Data Usaha Anda 100% Aman
              </span>
            </div>
          </div>

          <div className="p-5 sm:p-6 space-y-6">
            {/* Banner Menunggu Verifikasi Admin STOCKO (Akun Asli) */}
            {!isSimulationMode && waitingInvoice && !pendingInvoice && (
              <div className="bg-blue-50/90 border-2 border-blue-200 rounded-2xl p-4 sm:p-5 space-y-3">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0">
                    <Clock size={18} />
                  </div>
                  <div className="space-y-1">
                    <span className="font-mono text-[10px] font-extrabold uppercase tracking-wider text-blue-700">
                      Menunggu Verifikasi Admin STOCKO
                    </span>
                    <h3 className="text-sm font-extrabold text-[#141414]">
                      Konfirmasi Pembayaran {waitingInvoice.id} Sudah Terkirim
                    </h3>
                    <p className="text-xs text-[#52525B] font-medium leading-relaxed">
                      Tim Billing STOCKO akan memeriksa mutasi pembayaran Anda sebesar{' '}
                      <strong className="text-[#141414]">
                        {formatRupiah(waitingInvoice.amount)}
                      </strong>{' '}
                      untuk{' '}
                      <strong>{getSubscriptionPlanById(waitingInvoice.planId).name}</strong> (
                      {waitingInvoice.billingCycle === 'yearly' ? 'Tahunan' : 'Bulanan'}). Kirim
                      bukti transfer via WhatsApp agar aktivasi lebih cepat, lalu klik{' '}
                      <strong>Cek Status Aktivasi</strong> setelah disetujui.
                    </p>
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
                      className="px-4 py-2.5 rounded-xl bg-white border border-blue-200 hover:bg-blue-100/60 text-blue-900 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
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
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h2 className="text-sm font-extrabold text-[#141414]">
                      Pilih Paket &amp; Siklus Langganan
                    </h2>
                    <p className="text-xs text-[#52525B] font-medium">
                      Begitu pembayaran dikonfirmasi, seluruh fitur &amp; akun staf langsung terbuka otomatis.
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

                {/* 3 Plan Cards */}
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
                            ? 'bg-[#FEF3C7]/45 border-[#F59E0B] shadow-sm'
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
                                <p className="text-xs font-extrabold text-[#141414]">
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

                          <div>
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
                                Aktif 30 hari penuh
                              </p>
                            )}
                          </div>

                          <ul className="space-y-1 pt-2 border-t border-zinc-200/70">
                            {plan.included.slice(0, 3).map((feat, idx) => (
                              <li
                                key={idx}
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
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {SUBSCRIPTION_PAYMENT_METHODS.map((pm) => {
                    const active = paymentMethod === pm.id;
                    const Icon = PAYMENT_ICON_MAP[pm.id] || CreditCard;
                    return (
                      <button
                        key={pm.id}
                        type="button"
                        onClick={() => setPaymentMethod(pm.id)}
                        className={`text-left p-3.5 rounded-2xl border-2 transition-all cursor-pointer flex items-center gap-3 ${
                          active
                            ? 'bg-[#FEF3C7]/40 border-[#F59E0B]'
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
                          <p className="text-xs font-extrabold text-[#141414] truncate">{pm.title}</p>
                          <p className="text-[10px] text-[#52525B] truncate">{pm.desc}</p>
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* CTA Bayar */}
                <div className="bg-[#141414] text-white rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <p className="text-[11px] font-bold text-zinc-400">
                      Total Perpanjangan ({pricing.plan.name} •{' '}
                      {billingCycle === 'yearly' ? 'Tahunan 365 Hari' : 'Bulanan 30 Hari'})
                    </p>
                    <p className="font-mono text-2xl font-black text-[#F59E0B] tabular-nums">
                      {formatRupiah(pricing.totalAmount)}
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={handleGenerateInvoice}
                    className="px-6 py-3 rounded-xl bg-[#F59E0B] hover:bg-[#D97706] text-[#141414] text-xs font-extrabold inline-flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-60"
                  >
                    {isSubmitting ? <Loader2 size={15} className="animate-spin" /> : <CreditCard size={15} />}
                    <span>Update Pembayaran &amp; Buka Akses</span>
                  </button>
                </div>
              </>
            ) : (
              /* Checkout Konfirmasi Invoice */
              <div className="bg-[#FFFBEB]/70 border-2 border-[#F59E0B] rounded-2xl p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#FDE68A]">
                  <div>
                    <span className="font-mono text-[10px] font-extrabold uppercase tracking-wider text-[#B45309]">
                      Tagihan Perpanjangan • Menunggu Pembayaran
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
                      {activePaymentInfo.title}
                    </p>
                    <p className="text-xs font-bold text-[#141414]">
                      {activePaymentInfo.accountLabel}
                    </p>
                    <p className="font-mono text-xs font-bold text-[#B45309] bg-[#FEF3C7]/60 border border-[#FDE68A] rounded-xl px-3 py-2">
                      {activePaymentInfo.accountDetail}
                    </p>
                    <p className="text-[11px] text-[#52525B]">
                      Paket <strong>{getSubscriptionPlanById(pendingInvoice.planId).name}</strong> (
                      {pendingInvoice.billingCycle === 'yearly' ? 'Tahunan 365 hari' : 'Bulanan 30 hari'}
                      ) langsung aktif kembali setelah konfirmasi.
                    </p>
                  </div>

                  <div className="bg-white border border-[#E5E5E5] rounded-2xl p-4 flex flex-col justify-between gap-3">
                    <div className="space-y-2">
                      <label
                        htmlFor="locked-payment-ref"
                        className="block text-xs font-extrabold text-[#141414]"
                      >
                        Nomor Referensi / Bukti Transfer (Opsional)
                      </label>
                      <input
                        id="locked-payment-ref"
                        type="text"
                        value={paymentRef}
                        onChange={(e) => setPaymentRef(e.target.value)}
                        placeholder="Contoh: TRF-BCA-98213 atau QRIS-LUNAS"
                        className="w-full bg-[#FAFAFA] border border-[#E5E5E5] rounded-xl px-3.5 py-2.5 text-xs font-semibold text-[#141414] focus:outline-none focus:border-[#F59E0B]"
                      />
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={isSubmitting}
                        onClick={() => setPendingInvoice(null)}
                        className="px-3.5 py-2.5 rounded-xl border border-[#E5E5E5] bg-white hover:bg-zinc-50 text-xs font-bold text-[#52525B] cursor-pointer"
                      >
                        Kembali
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
                            ? 'Simulasikan Lunas & Buka Akses'
                            : 'Saya Sudah Bayar — Kirim Verifikasi'}
                        </span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
