import { useRef } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useGSAP } from '@gsap/react';
import { Layers, Clock, ShieldCheck, Zap, ArrowUpRight } from 'lucide-react';
import { animateSlideUpOnScroll } from './headingReveal';

gsap.registerPlugin(ScrollTrigger, useGSAP);

const OPERATIONAL_PILLARS = [
  {
    code: 'Takaran Resep',
    metric: '0,001 kg/L',
    title: 'Potong Stok Resep',
    desc: 'Penjualan langsung memotong gram & mililiter bahan di gudang.',
    target: 'features',
    icon: Layers
  },
  {
    code: 'Kedaluwarsa',
    metric: '≤ 30 Hari',
    title: 'Ingatkan Hampir Basi',
    desc: 'Prioritaskan bahan yang paling dekat tanggal kedaluwarsanya.',
    target: 'why-us',
    icon: Clock
  },
  {
    code: 'Anti Minus',
    metric: 'Otomatis',
    title: 'Cek Porsi Tersedia',
    desc: 'Menu yang bahannya habis otomatis terkunci di kasir & QR meja.',
    target: 'features',
    icon: ShieldCheck
  },
  {
    code: 'Pembayaran',
    metric: '< 3 Detik',
    title: 'Bayar & Cetak Struk',
    desc: 'QRIS, Tunai, Kartu, dan cetak struk tanpa antre panjang.',
    target: 'benefits',
    icon: Zap
  }
];

export default function OperationalStrip() {
  const sectionRef = useRef(null);

  useGSAP(
    () => {
      animateSlideUpOnScroll('.op-strip-card', sectionRef.current, {
        y: 28,
        duration: 0.8,
        stagger: 0.06
      });
    },
    { scope: sectionRef }
  );

  const handleJump = (targetId) => {
    const el = document.getElementById(targetId);
    if (!el) return;
    if (window.__lenis) {
      window.__lenis.scrollTo(el, { offset: -76, duration: 1.05 });
    } else {
      const y = el.getBoundingClientRect().top + window.scrollY - 76;
      window.scrollTo({ top: Math.max(0, y), behavior: 'smooth' });
    }
  };

  return (
    <section
      ref={sectionRef}
      aria-label="Standar Operasional Stocko"
      className="w-full bg-white border-y border-[#E5E5E5]"
    >
      <div className="max-w-7xl mx-auto px-0 sm:px-6">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-px bg-[#E5E5E5] sm:border-x border-[#E5E5E5]">
          {OPERATIONAL_PILLARS.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.code}
                type="button"
                onClick={() => handleJump(item.target)}
                data-cursor="Lihat"
                className="op-strip-card min-w-0 group text-left bg-white hover:bg-[#FAFAFA] transition-colors p-4 sm:p-6 lg:p-7 flex flex-col justify-between gap-3 sm:gap-5 gpu-accelerated cursor-pointer"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[9px] sm:text-[10px] font-bold uppercase tracking-[0.12em] text-[#D97706] truncate">
                    {item.code}
                  </span>
                  <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-[#FAFAFA] border border-[#E5E5E5] group-hover:border-[#F59E0B] group-hover:bg-[#FEF3C7] flex items-center justify-center text-[#52525B] group-hover:text-[#B45309] transition-colors shrink-0">
                    <Icon size={14} />
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="flex items-baseline justify-between gap-1.5">
                    <p className="text-lg sm:text-2xl lg:text-3xl font-extrabold tracking-tight text-[#141414] tabular-nums">
                      {item.metric}
                    </p>
                    <ArrowUpRight
                      size={15}
                      className="hidden sm:block text-zinc-400 group-hover:text-[#D97706] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform shrink-0"
                    />
                  </div>
                  <h3 className="text-xs sm:text-sm font-bold text-[#141414] leading-snug">
                    {item.title}
                  </h3>
                  <p className="text-[11px] sm:text-xs text-[#52525B] leading-relaxed">
                    {item.desc}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
