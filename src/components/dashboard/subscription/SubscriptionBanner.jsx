import { Clock, CreditCard, ShieldAlert } from 'lucide-react';
import { getSubscriptionPlanById } from '../../../data/subscriptionPlans';

function formatEndDate(iso) {
  if (!iso) return '-';
  try {
    return new Date(iso).toLocaleDateString('id-ID', {
      day: 'numeric',
      month: 'short',
      year: 'numeric'
    });
  } catch {
    return '-';
  }
}

export default function SubscriptionBanner({
  subscriptionState,
  userRole = 'superadmin',
  isSimulationMode = false,
  isPosFullWorkspace = false,
  onOpenBillingModal,
  onSelectSimulationPreset
}) {
  if (!subscriptionState || subscriptionState.isLocked) return null;

  const isOwner = userRole === 'superadmin';
  const showBanner = isOwner && (subscriptionState.shouldShowReminder || isSimulationMode);
  if (!showBanner) return null;

  const plan = getSubscriptionPlanById(subscriptionState.effectivePlanId);
  const isUrgent = subscriptionState.daysRemaining <= 3;

  return (
    <div
      className={`rounded-2xl border px-4 py-2.5 flex flex-col md:flex-row md:items-center justify-between gap-2.5 shadow-sm ${
        isPosFullWorkspace ? 'mx-4 mt-3 shrink-0' : ''
      } ${
        isUrgent
          ? 'bg-red-50 border-red-200 text-red-950'
          : subscriptionState.isTrialing
          ? 'bg-[#FFFBEB] border-[#FDE68A] text-[#141414]'
          : 'bg-white border-[#E5E5E5] text-[#141414]'
      }`}
    >
      <div className="flex items-center gap-2.5 min-w-0">
        <div
          className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
            isUrgent
              ? 'bg-red-600 text-white'
              : subscriptionState.isTrialing
              ? 'bg-[#141414] text-[#F59E0B]'
              : 'bg-emerald-600 text-white'
          }`}
        >
          {isUrgent ? <ShieldAlert size={16} /> : <Clock size={15} />}
        </div>

        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-extrabold tracking-tight">
              {subscriptionState.isTrialing
                ? `Uji Coba Gratis 14 Hari (${plan.name.replace('Paket ', '')})`
                : `${plan.name} (${subscriptionState.billingCycle === 'yearly' ? 'Tahunan' : 'Bulanan'})`}
            </span>
            <span
              className={`font-mono text-[10px] font-extrabold px-2 py-0.5 rounded-full border ${
                isUrgent
                  ? 'bg-red-600 text-white border-red-600'
                  : subscriptionState.isTrialing
                  ? 'bg-[#FEF3C7] text-[#B45309] border-[#FDE68A]'
                  : 'bg-emerald-50 text-emerald-700 border-emerald-200'
              }`}
            >
              Sisa {subscriptionState.daysRemaining} hari
            </span>
          </div>
          <p className="text-[11px] text-[#52525B] font-medium sm:truncate leading-relaxed mt-0.5 sm:mt-0">
            {isUrgent
              ? `Masa aktif berakhir ${formatEndDate(subscriptionState.periodEndIso)}. Segera perpanjang agar akses operasional tidak terkunci.`
              : subscriptionState.isTrialing
              ? `Aktif penuh hingga ${formatEndDate(subscriptionState.periodEndIso)}. Pilih paket Bulanan atau Tahunan (diskon 20%) kapan saja.`
              : `Aktif hingga ${formatEndDate(subscriptionState.periodEndIso)}.`}
          </p>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2 shrink-0 w-full md:w-auto">
        {isSimulationMode && onSelectSimulationPreset && (
          <select
            aria-label="Uji skenario langganan demo"
            value={
              subscriptionState.isTrialing && subscriptionState.daysRemaining <= 3
                ? 'trial_expiring'
                : subscriptionState.isTrialing
                ? 'trial_14'
                : subscriptionState.billingCycle === 'yearly'
                ? 'active_yearly'
                : 'active_monthly'
            }
            onChange={(e) => onSelectSimulationPreset(e.target.value)}
            className="bg-white border border-zinc-300 text-[#141414] text-[11px] font-bold rounded-xl px-2.5 py-2 sm:py-1.5 min-h-[38px] sm:min-h-0 focus:outline-none focus:border-[#F59E0B] cursor-pointer"
          >
            <option value="trial_14">Demo: Trial 14 Hari</option>
            <option value="trial_expiring">Demo: Hampir Habis (2 Hari)</option>
            <option value="expired">Demo: Paket Habis (Kunci Akses)</option>
            <option value="active_monthly">Demo: Aktif Bulanan</option>
            <option value="active_yearly">Demo: Aktif Tahunan</option>
          </select>
        )}

        <button
          type="button"
          onClick={onOpenBillingModal}
          className={`w-full sm:w-auto min-h-[38px] sm:min-h-0 px-3.5 py-2 sm:py-1.5 rounded-xl text-[11px] font-extrabold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer active:scale-[0.98] whitespace-nowrap ${
            isUrgent
              ? 'bg-red-600 hover:bg-red-700 text-white'
              : 'bg-[#141414] hover:bg-zinc-800 text-[#F59E0B]'
          }`}
        >
          <CreditCard size={13} />
          <span>{subscriptionState.isTrialing ? 'Aktifkan Paket' : 'Kelola Langganan'}</span>
        </button>
      </div>
    </div>
  );
}
