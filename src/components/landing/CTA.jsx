import { useRef } from 'react';
import { motion, useMotionValue, useSpring } from 'framer-motion';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useGSAP } from '@gsap/react';
import { Store, CheckCircle2 } from 'lucide-react';
import MaskedWords from './MaskedWords';
import {
  animateMaskedWordsOnScroll,
  animateSlideUpOnScroll,
  animateZoomSlideUpOnScroll
} from './headingReveal';

gsap.registerPlugin(ScrollTrigger, useGSAP);

function MagneticCtaButton({ children, onClick, className, cursorLabel }) {
  const ref = useRef(null);
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const springX = useSpring(x, { stiffness: 180, damping: 22, mass: 0.4 });
  const springY = useSpring(y, { stiffness: 180, damping: 22, mass: 0.4 });

  const handleMouseMove = (e) => {
    if (!ref.current || window.innerWidth < 1024) return;
    const rect = ref.current.getBoundingClientRect();
    x.set((e.clientX - (rect.left + rect.width / 2)) * 0.24);
    y.set((e.clientY - (rect.top + rect.height / 2)) * 0.24);
  };

  const handleMouseLeave = () => {
    x.set(0);
    y.set(0);
  };

  return (
    <motion.button
      ref={ref}
      type="button"
      onClick={onClick}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      data-cursor={cursorLabel}
      style={{ x: springX, y: springY }}
      whileTap={{ scale: 0.98 }}
      className={`${className} gpu-accelerated`}
    >
      {children}
    </motion.button>
  );
}

export default function CTA({ onOpenApp, onOpenRegister }) {
  const sectionRef = useRef(null);
  const headingRef = useRef(null);

  useGSAP(
    () => {
      animateZoomSlideUpOnScroll('.cta-card-reveal', sectionRef.current, {
        y: 24,
        scale: 0.98,
        duration: 0.8
      });
      animateMaskedWordsOnScroll(headingRef.current);
      animateSlideUpOnScroll('.cta-reveal', sectionRef.current, {
        y: 20,
        duration: 0.75,
        stagger: 0.06
      });
    },
    { scope: sectionRef }
  );

  return (
    <section
      ref={sectionRef}
      className="relative py-14 sm:py-20 md:py-28 overflow-hidden bg-white"
    >
      <div className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 text-center">
        <div className="cta-card-reveal bg-[#FAFAFA] border border-[#E5E5E5] rounded-2xl sm:rounded-3xl p-6 sm:p-12 md:p-16 relative overflow-hidden space-y-5 sm:space-y-7 gpu-accelerated">
          <span className="cta-reveal text-xs text-[#D97706] font-bold block gpu-accelerated">
            Siap Dicoba
          </span>

          <h2
            ref={headingRef}
            className="text-3xl sm:text-5xl lg:text-6xl font-extrabold text-[#141414] tracking-tight leading-[1.08] max-w-3xl mx-auto"
          >
            <MaskedWords
              segments={[
                { text: 'Rapikan Kasir &' },
                { text: 'Stok Gudang', className: 'font-serif italic font-normal text-[#F59E0B]' },
                { text: 'Usahamu Sekarang.' }
              ]}
            />
          </h2>

          <p className="cta-reveal text-xs sm:text-base text-[#52525B] font-medium max-w-xl mx-auto leading-relaxed gpu-accelerated">
            Catat penjualan kasir, potong stok bahan baku otomatis, dan pantau tanggal kedaluwarsa dalam satu aplikasi.
          </p>

          <div className="cta-reveal flex flex-col sm:flex-row items-center justify-center gap-3 sm:gap-4 pt-1 gpu-accelerated">
            <MagneticCtaButton
              onClick={onOpenRegister}
              cursorLabel="Start"
              className="w-full sm:w-auto bg-[#F59E0B] hover:bg-[#D97706] text-[#141414] font-extrabold px-7 sm:px-9 h-12 sm:h-14 rounded-full text-xs sm:text-sm transition-colors cursor-pointer"
            >
              Mulai Uji Coba Gratis 14 Hari
            </MagneticCtaButton>

            <MagneticCtaButton
              onClick={onOpenApp}
              cursorLabel="Try POS"
              className="w-full sm:w-auto bg-white hover:bg-zinc-100 text-[#141414] border border-zinc-300 font-bold px-7 sm:px-9 h-12 sm:h-14 rounded-full text-xs sm:text-sm transition-colors flex items-center justify-center gap-2 cursor-pointer"
            >
              <Store size={16} className="text-[#D97706]" /> Buka Simulasi POS
            </MagneticCtaButton>
          </div>

          <div className="pt-2 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 font-mono text-[11px] text-[#52525B]">
            <span className="flex items-center gap-1.5">
              <CheckCircle2 size={13} className="text-emerald-600 shrink-0" /> Aktivasi Kode OTP Email
            </span>
            <span className="flex items-center gap-1.5">
              <CheckCircle2 size={13} className="text-emerald-600 shrink-0" /> Simulasi Tanpa Login
            </span>
            <span className="flex items-center gap-1.5">
              <CheckCircle2 size={13} className="text-emerald-600 shrink-0" /> Bebas Biaya Setup
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
