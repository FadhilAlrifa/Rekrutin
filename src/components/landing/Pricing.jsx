import { useState, useRef } from 'react';
import { motion } from 'framer-motion';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useGSAP } from '@gsap/react';
import { Check, X, Award } from 'lucide-react';
import {
  SUBSCRIPTION_PLANS,
  FREE_TRIAL_DAYS,
  formatRupiah,
  getSubscriptionPlanPrice
} from '../../data/subscriptionPlans';
import MaskedWords from './MaskedWords';
import {
  animateMaskedWordsOnScroll,
  animateSlideUpOnScroll,
  animateZoomSlideUpOnScroll
} from './headingReveal';

gsap.registerPlugin(ScrollTrigger, useGSAP);

export default function Pricing({ onSelectPlan, onSimulatePlan }) {
  const sectionRef = useRef(null);
  const headingRef = useRef(null);
  const [billingCycle, setBillingCycle] = useState('monthly');
  const [mobilePlanId, setMobilePlanId] = useState(
    () => SUBSCRIPTION_PLANS.find((p) => p.highlight)?.id || SUBSCRIPTION_PLANS[0]?.id || 'pro'
  );

  useGSAP(
    () => {
      animateMaskedWordsOnScroll(headingRef.current);
      animateSlideUpOnScroll('.pricing-sub-reveal', sectionRef.current, {
        y: 20,
        duration: 0.75,
        stagger: 0.06
      });
      animateZoomSlideUpOnScroll('.pricing-card-reveal', '.pricing-grid-trigger', {
        y: 26,
        scale: 0.98,
        duration: 0.8,
        stagger: 0.06
      });
    },
    { scope: sectionRef }
  );

  return (
    <section
      ref={sectionRef}
      id="harga"
      className="py-14 sm:py-20 md:py-28 bg-white text-[#141414] relative border-b border-[#E5E5E5] overflow-hidden"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 relative z-10">
        {/* Editorial Section Header */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-8 items-end pb-8 sm:pb-12 border-b border-[#E5E5E5] mb-8 sm:mb-12">
          <div className="lg:col-span-7 space-y-2.5">
            <span className="pricing-sub-reveal text-xs text-[#D97706] font-bold block gpu-accelerated">
              Pilihan Paket
            </span>
            <h2
              ref={headingRef}
              className="text-3xl sm:text-5xl font-extrabold tracking-tight leading-[1.08] text-[#141414]"
            >
              <MaskedWords
                segments={[
                  { text: 'Pilih Paket' },
                  { text: 'Sesuai', className: 'font-serif italic font-normal text-[#F59E0B]' },
                  { text: 'Kebutuhan Usaha.' }
                ]}
              />
            </h2>
          </div>

          <div className="pricing-sub-reveal lg:col-span-5 flex flex-col lg:items-end gap-3.5 gpu-accelerated">
            <p className="text-[#52525B] font-medium text-xs sm:text-sm lg:text-right leading-relaxed">
              Mulai gratis dengan <strong>uji coba {FREE_TRIAL_DAYS} hari fitur Pro</strong>, lalu lanjutkan paket bulanan atau tahunan sesuai skala usaha.
            </p>

            {/* Billing Cycle Switcher */}
            <div className="grid grid-cols-2 sm:inline-flex items-center bg-[#FAFAFA] p-1 rounded-full border border-[#E5E5E5] w-full sm:w-auto lg:self-end">
              <button
                type="button"
                onClick={() => setBillingCycle('monthly')}
                className={`relative px-4 sm:px-5 py-2 rounded-full text-xs font-bold transition-colors cursor-pointer text-center ${
                  billingCycle === 'monthly'
                    ? 'text-white'
                    : 'text-[#52525B] hover:text-[#141414]'
                }`}
              >
                {billingCycle === 'monthly' && (
                  <motion.div
                    layoutId="billingTogglePill"
                    transition={{ duration: 0.25, ease: [0.16, 1, 0.36, 1] }}
                    className="absolute inset-0 bg-[#141414] rounded-full"
                  />
                )}
                <span className="relative z-10">Bulanan</span>
              </button>

              <button
                type="button"
                onClick={() => setBillingCycle('annual')}
                className={`relative px-3.5 sm:px-5 py-2 rounded-full text-xs font-bold transition-colors cursor-pointer flex items-center justify-center gap-1.5 ${
                  billingCycle === 'annual' ? 'text-white' : 'text-[#52525B] hover:text-[#141414]'
                }`}
              >
                {billingCycle === 'annual' && (
                  <motion.div
                    layoutId="billingTogglePill"
                    transition={{ duration: 0.25, ease: [0.16, 1, 0.36, 1] }}
                    className="absolute inset-0 bg-[#141414] rounded-full"
                  />
                )}
                <span className="relative z-10">Tahunan</span>
                <span className="relative z-10 font-mono bg-[#F59E0B] text-[#141414] text-[9px] sm:text-[10px] font-bold px-1.5 py-0.5 rounded-full whitespace-nowrap">
                  -20%
                </span>
              </button>
            </div>
          </div>
        </div>

        {/* Mobile Plan Selector Tabs (1 paket fokus per layar di HP, 3 kolom di desktop) */}
        <div className="lg:hidden grid grid-cols-3 gap-1 bg-[#FAFAFA] border border-[#E5E5E5] p-1 rounded-xl mb-5">
          {SUBSCRIPTION_PLANS.map((plan) => {
            const active = mobilePlanId === plan.id;
            const mobileShortLabels = {
              starter: 'Starter',
              pro: 'Pro',
              enterprise: 'Enterprise'
            };
            const shortName =
              mobileShortLabels[plan.id] || plan.name.replace(/^Paket\s+/i, '').split('/')[0].trim();
            return (
              <button
                key={plan.id}
                type="button"
                onClick={() => setMobilePlanId(plan.id)}
                className={`min-w-0 overflow-hidden py-2 px-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer flex flex-col items-center justify-center gap-0.5 ${
                  active
                    ? 'bg-[#141414] text-[#F59E0B]'
                    : 'text-[#52525B] hover:text-[#141414]'
                }`}
              >
                <span className="max-w-full truncate leading-tight">{shortName}</span>
                {plan.highlight && (
                  <span
                    className={`text-[9px] font-mono font-bold leading-none ${
                      active ? 'text-amber-200' : 'text-[#D97706]'
                    }`}
                  >
                    Populer
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* 3-Column Editorial Pricing Grid */}
        <div className="pricing-grid-trigger grid grid-cols-1 lg:grid-cols-3 gap-6 items-stretch">
          {SUBSCRIPTION_PLANS.map((plan) => {
            const Icon = plan.icon;
            const annualPricing = getSubscriptionPlanPrice(plan.id, 'yearly');
            const displayPrice =
              billingCycle === 'annual' ? formatRupiah(annualPricing.totalAmount) : plan.price;
            const displayPeriod = billingCycle === 'annual' ? '/ tahun' : plan.period;
            const isMobileSelected = mobilePlanId === plan.id;

            return (
              <div
                key={plan.id}
                data-cursor="Select"
                className={`pricing-card-reveal relative rounded-2xl sm:rounded-3xl p-5 sm:p-7 flex-col justify-between transition-colors duration-200 gpu-accelerated ${
                  isMobileSelected ? 'flex' : 'hidden lg:flex'
                } ${
                  plan.highlight
                    ? 'bg-white border-2 border-[#F59E0B] shadow-[0_20px_50px_-15px_rgba(245,158,11,0.16)]'
                    : 'bg-[#FAFAFA] border border-[#E5E5E5] hover:border-zinc-300'
                }`}
              >
                {plan.highlight && (
                  <div className="hidden lg:inline-flex absolute -top-3.5 left-1/2 -translate-x-1/2 bg-[#F59E0B] text-[#141414] font-mono text-[10px] font-extrabold uppercase tracking-wider px-4 py-1 rounded-full whitespace-nowrap items-center gap-1.5 shadow-sm">
                    <Award size={12} /> Paling Populer
                  </div>
                )}

                <div className="space-y-5">
                  {/* Top Header */}
                  <div className="flex items-start justify-between gap-3 pt-0.5">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 flex-wrap mb-2">
                        {plan.badge && (
                          <span
                            className={`inline-block font-mono text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full border ${
                              plan.highlight
                                ? 'bg-[#FEF3C7] text-[#B45309] border-[#FDE68A]'
                                : 'bg-white text-[#52525B] border-[#E5E5E5]'
                            }`}
                          >
                            {plan.badge}
                          </span>
                        )}
                        {plan.highlight && (
                          <span className="lg:hidden inline-flex items-center gap-1 bg-[#F59E0B] text-[#141414] font-mono text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full">
                            <Award size={10} /> Populer
                          </span>
                        )}
                      </div>
                      <h3 className="text-xl sm:text-2xl font-extrabold tracking-tight text-[#141414]">
                        {plan.name}
                      </h3>
                      <p className="text-xs font-bold mt-0.5 text-[#D97706]">{plan.subtitle}</p>
                    </div>
                    <div
                      className={`w-10 h-10 sm:w-11 sm:h-11 rounded-xl sm:rounded-2xl flex items-center justify-center shrink-0 border ${
                        plan.highlight
                          ? 'bg-[#F59E0B] text-[#141414] border-[#F59E0B]'
                          : 'bg-white text-[#D97706] border-[#E5E5E5]'
                      }`}
                    >
                      <Icon size={19} />
                    </div>
                  </div>

                  {/* Price */}
                  <div className="pb-5 border-b border-[#E5E5E5]">
                    {billingCycle === 'annual' && (
                      <div className="flex items-center gap-2 mb-1">
                        <span className="font-mono text-xs sm:text-sm font-semibold text-zinc-400 line-through tabular-nums">
                          {formatRupiah(annualPricing.originalTotalAmount)}
                        </span>
                        <span className="font-mono text-[10px] font-extrabold bg-emerald-50 text-emerald-700 border border-emerald-200 px-1.5 py-0.5 rounded-md">
                          Diskon {annualPricing.discountPct}%
                        </span>
                      </div>
                    )}
                    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                      <span className="text-2xl sm:text-3xl md:text-4xl font-black tracking-tight font-mono text-[#141414] tabular-nums">
                        {displayPrice}
                      </span>
                      <span className="text-xs font-mono text-[#52525B] whitespace-nowrap">
                        {displayPeriod}
                      </span>
                    </div>

                    {billingCycle === 'annual' && (
                      <p className="font-mono text-[11px] font-bold text-emerald-700 mt-1.5 tabular-nums">
                        Setara {formatRupiah(annualPricing.monthlyEquivalent)}/bln • Hemat{' '}
                        {formatRupiah(annualPricing.savingsAmount)}
                      </p>
                    )}

                    <p className="text-xs font-medium mt-2.5 leading-relaxed text-[#52525B]">
                      {plan.target}
                    </p>
                  </div>

                  {/* Included */}
                  <div className="space-y-2.5">
                    <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-[#52525B]">
                      Fitur Utama:
                    </p>
                    {plan.included.map((feat, i) => (
                      <div
                        key={i}
                        className="flex items-start gap-2.5 text-xs font-medium leading-relaxed"
                      >
                        <div className="w-5 h-5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center shrink-0 mt-0.5">
                          <Check size={11} />
                        </div>
                        <span className="text-[#141414]">{feat}</span>
                      </div>
                    ))}
                  </div>

                  {/* Excluded */}
                  {plan.excluded.length > 0 && (
                    <div className="space-y-2 pt-3.5 border-t border-[#E5E5E5]">
                      <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-[#52525B]">
                        Tidak Termasuk:
                      </p>
                      {plan.excluded.map((ex, i) => (
                        <div
                          key={i}
                          className="flex items-start gap-2.5 text-xs font-medium leading-relaxed opacity-75"
                        >
                          <div className="w-5 h-5 rounded-full bg-zinc-200 text-[#52525B] flex items-center justify-center shrink-0 mt-0.5">
                            <X size={11} />
                          </div>
                          <span className="text-[#52525B]">{ex}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* CTAs */}
                <div className="pt-6 mt-5 space-y-2">
                  <button
                    type="button"
                    onClick={() => onSelectPlan?.(plan.id)}
                    className={`w-full h-11 px-6 rounded-full text-xs font-extrabold transition-colors cursor-pointer active:scale-[0.98] ${
                      plan.highlight
                        ? 'bg-[#F59E0B] hover:bg-[#D97706] text-[#141414]'
                        : 'bg-[#141414] hover:bg-zinc-800 text-white'
                    }`}
                  >
                    Pilih {plan.name}
                  </button>
                  <button
                    type="button"
                    onClick={() => onSimulatePlan?.(plan.id)}
                    className="w-full py-2.5 px-4 rounded-full text-[11px] font-semibold text-[#52525B] hover:text-[#141414] hover:bg-zinc-200/70 transition-colors cursor-pointer"
                  >
                    Simulasikan Mode {plan.name.replace('Paket ', '')}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
