import { useState, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useGSAP } from '@gsap/react';
import {
  Layers,
  ShieldCheck,
  CheckCircle2,
  XCircle,
  SlidersHorizontal,
  Store,
  Clock,
  QrCode,
  Package,
  Building2,
  TrendingUp
} from 'lucide-react';
import MaskedWords from './MaskedWords';
import {
  animateMaskedWordsOnScroll,
  animateSlideUpOnScroll,
  animateZoomSlideUpOnScroll
} from './headingReveal';

gsap.registerPlugin(ScrollTrigger, useGSAP);

const SCROLL_STEPS = [
  {
    num: '01',
    shortLabel: 'Kasir',
    badge: 'Kasir & QR Meja',
    title: 'Transaksi Kasir & QR Meja Instan',
    desc: 'Pesanan masuk dari kasir atau scan QR di meja pelanggan. Sistem langsung cek kecukupan bahan sebelum pembayaran diproses.',
    icon: Store
  },
  {
    num: '02',
    shortLabel: 'Resep',
    badge: 'Potong Stok Resep',
    title: 'Stok Gudang Terpotong Otomatis',
    desc: 'Begitu transaksi selesai, sistem menghitung takaran resep (gram/ml ke kg/liter) dan langsung memotong stok bahan di gudang.',
    icon: Layers
  },
  {
    num: '03',
    shortLabel: 'Cek Exp',
    badge: 'Kedaluwarsa & Cabang',
    title: 'Pengingat Bahan Hampir Basi & Laporan Cabang',
    desc: 'Bahan yang paling dekat tanggal kedaluwarsanya (≤ 30 hari) diingatkan untuk dipakai duluan, dan laporan semua cabang terkumpul otomatis.',
    icon: ShieldCheck
  }
];

export default function WhyChooseUs() {
  const sectionRef = useRef(null);
  const headingRef = useRef(null);
  const pinWrapperRef = useRef(null);
  const progressFillRef = useRef(null);
  const [mode, setMode] = useState('stocko');
  const [mobileStep, setMobileStep] = useState(0);

  useGSAP(
    () => {
      animateMaskedWordsOnScroll(headingRef.current);
      animateSlideUpOnScroll('.why-sub-reveal', sectionRef.current, {
        y: 20,
        duration: 0.75,
        stagger: 0.06
      });
      animateZoomSlideUpOnScroll('.why-compare-card', '.why-compare-card', {
        y: 24,
        scale: 0.98,
        duration: 0.8
      });
      animateSlideUpOnScroll('.why-compare-metric', '.why-compare-card', {
        y: 22,
        duration: 0.75,
        stagger: 0.06,
        delay: 0.08
      });

      const mm = gsap.matchMedia();

      mm.add('(min-width: 1024px)', () => {
        const stepCards = gsap.utils.toArray('.scrolly-step-item');
        const visualPanels = gsap.utils.toArray('.scrolly-visual-panel');

        gsap.set(visualPanels[1], { autoAlpha: 0, y: 40, scale: 0.96 });
        gsap.set(visualPanels[2], { autoAlpha: 0, y: 40, scale: 0.96 });
        gsap.set(stepCards[1], { opacity: 0.35, x: 0 });
        gsap.set(stepCards[2], { opacity: 0.35, x: 0 });
        gsap.set(stepCards[0], { opacity: 1, x: 6 });

        const tl = gsap.timeline({
          scrollTrigger: {
            trigger: pinWrapperRef.current,
            start: 'top top',
            end: '+=200%',
            pin: true,
            scrub: 1,
            anticipatePin: 1
          }
        });

        tl.fromTo(
          progressFillRef.current,
          { scaleY: 0.15 },
          { scaleY: 1, duration: 2, ease: 'none' },
          0
        );

        tl.to(stepCards[0], { opacity: 0.35, x: 0, duration: 0.8, ease: 'power2.inOut' }, 0.15)
          .to(stepCards[1], { opacity: 1, x: 6, duration: 0.8, ease: 'power2.inOut' }, 0.15)
          .to(visualPanels[0], { autoAlpha: 0, y: -36, scale: 0.96, duration: 0.85, ease: 'power2.inOut' }, 0.15)
          .to(visualPanels[1], { autoAlpha: 1, y: 0, scale: 1, duration: 0.85, ease: 'power2.inOut' }, 0.2);

        tl.to(stepCards[1], { opacity: 0.35, x: 0, duration: 0.8, ease: 'power2.inOut' }, 1.15)
          .to(stepCards[2], { opacity: 1, x: 6, duration: 0.8, ease: 'power2.inOut' }, 1.15)
          .to(visualPanels[1], { autoAlpha: 0, y: -36, scale: 0.96, duration: 0.85, ease: 'power2.inOut' }, 1.15)
          .to(visualPanels[2], { autoAlpha: 1, y: 0, scale: 1, duration: 0.85, ease: 'power2.inOut' }, 1.2);
      });
    },
    { scope: sectionRef }
  );

  const comparisonData = {
    manual: {
      metrics: [
        { label: 'Akurasi Stok Fisik vs Kasir', pct: 64, val: 'Rentan Selisih (64%)' },
        { label: 'Waktu Rekapitulasi Harian', pct: 35, val: 'Lambat • 1-2 Jam/Hari' },
        { label: 'Deteksi Bahan Hampir Basi', pct: 25, val: 'Cek Fisik Manual' }
      ],
      points: [
        'Rekap stok bahan baku dilakukan manual di akhir shift atau akhir bulan.',
        'Sering terjadi selisih antara jumlah penjualan kasir dan stok fisik di gudang.',
        'Bahan baku kedaluwarsa terlewat karena tidak ada sistem peringatan dini.',
        'Pemilik harus menggabungkan laporan keuangan dari beberapa file terpisah.'
      ]
    },
    stocko: {
      metrics: [
        { label: 'Akurasi Stok Fisik vs Kasir', pct: 99, val: 'Presisi 3 Desimal (99,9%)' },
        { label: 'Waktu Rekapitulasi Harian', pct: 98, val: 'Instan • Otomatis' },
        { label: 'Deteksi Bahan Hampir Basi', pct: 96, val: 'Pengingat ≤ 30 Hari' }
      ],
      points: [
        'Stok bahan baku (kopi, susu, cup, sirup) terpotong otomatis saat kasir checkout.',
        'Validasi lintas menu mencegah pesanan masuk jika bahan di gudang sudah habis.',
        'Peringatan dini otomatis mendeteksi bahan yang mendekati masa kedaluwarsa.',
        'Laporan omzet, menu terlaris, dan mutasi stok tersedia langsung dalam satu layar.'
      ]
    }
  };

  const current = comparisonData[mode];
  const activeMobileStepObj = SCROLL_STEPS[mobileStep] || SCROLL_STEPS[0];

  return (
    <section
      ref={sectionRef}
      id="why-us"
      className="bg-[#111111] text-[#FAFAFA] relative border-b border-zinc-800 overflow-x-clip"
    >
      {/* PINNED SCROLLYTELLING (Desktop) / TABBED INTERACTIVE PREVIEW (Mobile) */}
      <div
        ref={pinWrapperRef}
        className="lg:min-h-screen flex flex-col justify-center py-14 sm:py-16 lg:py-12 relative z-10"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 w-full space-y-6 sm:space-y-8 lg:space-y-10">
          {/* Editorial Header */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-6 items-end pb-5 sm:pb-6 border-b border-zinc-800">
            <div className="lg:col-span-8 space-y-2.5">
              <span className="why-sub-reveal text-xs text-[#F59E0B] font-bold block gpu-accelerated">
                Cara Kerja
              </span>
              <h2
                ref={headingRef}
                className="text-3xl sm:text-5xl font-extrabold tracking-tight leading-[1.08] text-[#FAFAFA]"
              >
                <MaskedWords
                  segments={[
                    { text: 'Dari Meja Kasir,' },
                    {
                      text: 'Stok Gudang',
                      className: 'font-serif italic font-normal text-[#F59E0B]'
                    },
                    { text: 'Ikut Terjaga.' }
                  ]}
                />
              </h2>
            </div>
            <div className="lg:col-span-4 why-sub-reveal gpu-accelerated">
              <p className="text-zinc-400 font-medium text-xs sm:text-sm leading-relaxed">
                <span className="lg:hidden">
                  Ketuk langkah 01–03 di bawah untuk melihat bagaimana pesanan kasir otomatis menjaga stok gudang.
                </span>
                <span className="hidden lg:inline">
                  Scroll ke bawah untuk melihat bagaimana transaksi kasir terhubung langsung ke stok gudang.
                </span>
              </p>
            </div>
          </div>

          {/* MOBILE COMPACT STEP TABS (hanya tampil < lg, langsung di atas visual card!) */}
          <div className="lg:hidden space-y-3">
            <div className="grid grid-cols-3 gap-1.5 bg-[#18181B] border border-zinc-800 p-1 rounded-xl">
              {SCROLL_STEPS.map((step, idx) => {
                const active = mobileStep === idx;
                return (
                  <button
                    key={step.num}
                    type="button"
                    onClick={() => setMobileStep(idx)}
                    className={`min-w-0 overflow-hidden py-2 px-1.5 rounded-lg text-[11px] font-bold transition-colors cursor-pointer flex items-center justify-center gap-1 ${
                      active
                        ? 'bg-[#F59E0B] text-[#141414]'
                        : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    <span className="font-mono shrink-0">{step.num}</span>
                    <span className="truncate">{step.shortLabel}</span>
                  </button>
                );
              })}
            </div>

            <div className="bg-[#18181B] border border-zinc-800 rounded-xl p-3.5 space-y-1">
              <h3 className="text-sm font-bold text-[#FAFAFA]">{activeMobileStepObj.title}</h3>
              <p className="text-xs text-zinc-400 leading-relaxed">{activeMobileStepObj.desc}</p>
            </div>
          </div>

          {/* 2-Column Pinned Stage */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10 items-center">
            {/* Left Column: Desktop Step Stack */}
            <div className="hidden lg:block lg:col-span-5 relative pl-8 space-y-4">
              <div className="absolute left-0 top-3 bottom-3 w-0.5 bg-zinc-800 rounded-full overflow-hidden">
                <div
                  ref={progressFillRef}
                  style={{ transform: 'scaleY(0.15)' }}
                  className="w-full h-full bg-[#F59E0B] origin-top gpu-accelerated"
                />
              </div>

              {SCROLL_STEPS.map((step) => {
                const Icon = step.icon;
                return (
                  <div
                    key={step.num}
                    className="scrolly-step-item w-full text-left bg-[#18181B] border border-zinc-800 rounded-2xl p-5 space-y-2 gpu-accelerated"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold text-[#F59E0B]">
                        {step.num}. {step.badge}
                      </span>
                      <Icon size={15} className="text-[#F59E0B]" />
                    </div>
                    <h3 className="text-lg font-bold text-[#FAFAFA]">{step.title}</h3>
                    <p className="text-xs text-zinc-400 leading-relaxed">{step.desc}</p>
                  </div>
                );
              })}
            </div>

            {/* Right Column: Visual Panels */}
            <div className="lg:col-span-7">
              <div
                data-cursor="Explore"
                className="agency-card-dark p-4 sm:p-6 lg:p-8 lg:min-h-[390px] relative flex items-center justify-center overflow-hidden"
              >
                {/* STAGE 01 VISUAL */}
                <div
                  className={`scrolly-visual-panel w-full space-y-4 gpu-accelerated ${
                    mobileStep === 0 ? 'block' : 'hidden lg:block'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 border-b border-zinc-800 pb-3.5">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-9 h-9 rounded-xl bg-[#F59E0B] text-[#141414] flex items-center justify-center shrink-0">
                        <QrCode size={18} />
                      </div>
                      <div className="min-w-0">
                        <span className="text-[10px] sm:text-[11px] font-bold text-[#F59E0B] block">
                          Langkah 1 • Kasir &amp; QR Meja
                        </span>
                        <h4 className="text-sm sm:text-base font-bold text-[#FAFAFA] truncate">
                          Pesanan Masuk #ORD-8821
                        </h4>
                      </div>
                    </div>
                    <span className="font-mono text-[10px] sm:text-xs font-bold text-emerald-400 bg-emerald-500/10 border border-emerald-500/25 px-2.5 py-1 rounded-full shrink-0">
                      QRIS Lunas
                    </span>
                  </div>

                  <div className="space-y-2.5">
                    <div className="bg-[#111111] border border-zinc-800 rounded-xl p-3.5 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs sm:text-sm font-bold text-[#FAFAFA] truncate">
                          2x Kopi Susu Aren (Dingin)
                        </p>
                        <p className="text-[11px] text-zinc-400 truncate">
                          Catatan: Kurang manis • Meja 04
                        </p>
                      </div>
                      <span className="font-mono font-bold text-[#FAFAFA] text-xs sm:text-sm shrink-0 tabular-nums">
                        Rp 44.000
                      </span>
                    </div>
                    <div className="bg-[#111111] border border-zinc-800 rounded-xl p-3.5 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs sm:text-sm font-bold text-[#FAFAFA] truncate">
                          1x Butter Croissant Artisan
                        </p>
                        <p className="text-[11px] text-zinc-400 truncate">
                          Dipanaskan • Makan di Tempat
                        </p>
                      </div>
                      <span className="font-mono font-bold text-[#FAFAFA] text-xs sm:text-sm shrink-0 tabular-nums">
                        Rp 25.000
                      </span>
                    </div>
                  </div>

                  <div className="bg-emerald-950/40 border border-emerald-800/50 rounded-xl p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="text-emerald-300 font-semibold flex items-center gap-1.5">
                      <CheckCircle2 size={14} /> Cek Stok Bahan: Tersedia
                    </span>
                    <span className="font-mono font-bold text-[#FAFAFA] tabular-nums">
                      Total: Rp 69.000
                    </span>
                  </div>
                </div>

                {/* STAGE 02 VISUAL */}
                <div
                  className={`scrolly-visual-panel w-full lg:w-auto lg:block lg:absolute lg:inset-8 space-y-4 gpu-accelerated ${
                    mobileStep === 1 ? 'block' : 'hidden lg:block'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 border-b border-zinc-800 pb-3.5">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-9 h-9 rounded-xl bg-[#F59E0B] text-[#141414] flex items-center justify-center shrink-0">
                        <Layers size={18} />
                      </div>
                      <div className="min-w-0">
                        <span className="text-[10px] sm:text-[11px] font-bold text-[#F59E0B] block">
                          Langkah 2 • Hitung Takaran Resep
                        </span>
                        <h4 className="text-sm sm:text-base font-bold text-[#FAFAFA] truncate">
                          Potong Takaran Bahan Otomatis
                        </h4>
                      </div>
                    </div>
                    <span className="font-mono text-[10px] sm:text-xs font-bold text-[#141414] bg-[#F59E0B] px-2.5 py-1 rounded-full shrink-0">
                      3 Desimal
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 sm:gap-3">
                    <div className="bg-[#111111] border border-zinc-800 rounded-xl p-3 sm:p-4 flex sm:block items-center justify-between gap-2 sm:space-y-1">
                      <div>
                        <span className="font-mono text-[10px] uppercase text-zinc-400 block">
                          Biji Kopi
                        </span>
                        <p className="text-[11px] text-zinc-400 sm:hidden">2 cup × 18g</p>
                      </div>
                      <div className="text-right sm:text-left">
                        <p className="text-base sm:text-lg font-black text-red-400 font-mono tabular-nums whitespace-nowrap">
                          -0.036 kg
                        </p>
                        <p className="hidden sm:block text-[11px] text-zinc-400">2 cup × 18g</p>
                      </div>
                    </div>
                    <div className="bg-[#111111] border border-zinc-800 rounded-xl p-3 sm:p-4 flex sm:block items-center justify-between gap-2 sm:space-y-1">
                      <div>
                        <span className="font-mono text-[10px] uppercase text-zinc-400 block">
                          Susu UHT
                        </span>
                        <p className="text-[11px] text-zinc-400 sm:hidden">2 cup × 120ml</p>
                      </div>
                      <div className="text-right sm:text-left">
                        <p className="text-base sm:text-lg font-black text-red-400 font-mono tabular-nums whitespace-nowrap">
                          -0.240 L
                        </p>
                        <p className="hidden sm:block text-[11px] text-zinc-400">2 cup × 120ml</p>
                      </div>
                    </div>
                    <div className="bg-[#111111] border border-zinc-800 rounded-xl p-3 sm:p-4 flex sm:block items-center justify-between gap-2 sm:space-y-1">
                      <div>
                        <span className="font-mono text-[10px] uppercase text-zinc-400 block">
                          Gula Aren
                        </span>
                        <p className="text-[11px] text-zinc-400 sm:hidden">2 cup × 25ml</p>
                      </div>
                      <div className="text-right sm:text-left">
                        <p className="text-base sm:text-lg font-black text-red-400 font-mono tabular-nums whitespace-nowrap">
                          -0.050 L
                        </p>
                        <p className="hidden sm:block text-[11px] text-zinc-400">2 cup × 25ml</p>
                      </div>
                    </div>
                  </div>

                  <div className="bg-[#111111] border border-zinc-800 rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2">
                      <Package size={15} className="text-[#F59E0B] shrink-0" />
                      <span className="font-semibold text-zinc-200">
                        Stok gudang langsung terupdate otomatis
                      </span>
                    </div>
                    <span className="text-emerald-400 font-mono text-[11px] font-bold">
                      Tanpa Hitung Manual
                    </span>
                  </div>
                </div>

                {/* STAGE 03 VISUAL */}
                <div
                  className={`scrolly-visual-panel w-full lg:w-auto lg:block lg:absolute lg:inset-8 space-y-4 gpu-accelerated ${
                    mobileStep === 2 ? 'block' : 'hidden lg:block'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 border-b border-zinc-800 pb-3.5">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 flex items-center justify-center shrink-0">
                        <ShieldCheck size={18} />
                      </div>
                      <div className="min-w-0">
                        <span className="text-[10px] sm:text-[11px] font-bold text-emerald-400 block">
                          Langkah 3 • Kedaluwarsa &amp; Cabang
                        </span>
                        <h4 className="text-sm sm:text-base font-bold text-[#FAFAFA] truncate">
                          Pengingat Exp &amp; Sinkron Cabang
                        </h4>
                      </div>
                    </div>
                    <span className="font-mono text-[10px] sm:text-xs font-bold text-emerald-400 bg-emerald-500/10 border border-emerald-500/25 px-2.5 py-1 rounded-full shrink-0">
                      99,9% Akurat
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="bg-[#111111] border border-[#F59E0B]/50 rounded-xl p-3.5 space-y-1">
                      <div className="flex items-center justify-between text-xs font-bold text-[#F59E0B]">
                        <span className="flex items-center gap-1.5">
                          <Clock size={13} /> Pakai Duluan
                        </span>
                        <span className="font-mono">9 Hari</span>
                      </div>
                      <p className="text-sm font-bold text-[#FAFAFA]">Susu UHT Batch #MK-14</p>
                      <p className="text-[11px] text-zinc-400">Mendahului Batch #MK-15</p>
                    </div>

                    <div className="bg-[#111111] border border-zinc-800 rounded-xl p-3.5 space-y-1">
                      <div className="flex items-center justify-between text-xs font-bold text-emerald-400">
                        <span className="flex items-center gap-1.5">
                          <Building2 size={13} /> Semua Cabang
                        </span>
                        <span className="font-mono">Aktif</span>
                      </div>
                      <p className="text-sm font-bold text-[#FAFAFA]">Makassar • Bandung • Jakarta</p>
                      <p className="text-[11px] text-zinc-400">Laporan &amp; mutasi terpusat</p>
                    </div>
                  </div>

                  <div className="bg-[#111111] border border-zinc-800 rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="text-zinc-300 font-semibold flex items-center gap-2">
                      <TrendingUp size={14} className="text-emerald-400 shrink-0" /> Cocokkan Kasir &amp; Gudang
                    </span>
                    <span className="font-mono font-bold text-[#F59E0B] tabular-nums">
                      Selisih: Rp 0
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* EDITORIAL COMPARISON MATRIX */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 pb-14 sm:pb-20 md:pb-24 relative z-10">
        <div className="why-compare-card agency-card-dark p-4 sm:p-8 lg:p-10 space-y-6 sm:space-y-8 gpu-accelerated">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-zinc-800 pb-5">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#111111] border border-zinc-800 flex items-center justify-center text-[#F59E0B] shrink-0">
                <SlidersHorizontal size={17} />
              </div>
              <div>
                <h3 className="text-base sm:text-xl font-bold text-[#FAFAFA]">
                  Cara Lama vs Pakai Stocko
                </h3>
                <p className="text-[11px] sm:text-xs text-zinc-400">
                  Bandingkan pencatatan manual dengan stok otomatis.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:inline-flex bg-[#111111] p-1 rounded-full border border-zinc-800 w-full sm:w-auto">
              {[
                { id: 'manual', label: 'Cara Manual' },
                { id: 'stocko', label: 'Pakai Stocko' }
              ].map((tab) => {
                const active = mode === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setMode(tab.id)}
                    className={`relative px-4 sm:px-5 py-2 rounded-full text-xs font-bold transition-colors cursor-pointer text-center ${
                      active ? 'text-[#141414]' : 'text-zinc-400 hover:text-[#FAFAFA]'
                    }`}
                  >
                    {active && (
                      <motion.div
                        layoutId="compareModePill"
                        transition={{ duration: 0.25, ease: [0.16, 1, 0.36, 1] }}
                        className={`absolute inset-0 rounded-full ${
                          tab.id === 'stocko' ? 'bg-[#F59E0B]' : 'bg-[#FAFAFA]'
                        }`}
                      />
                    )}
                    <span className="relative z-10">{tab.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 sm:gap-4">
            {current.metrics.map((m, idx) => (
              <div
                key={idx}
                className="why-compare-metric bg-[#111111] border border-zinc-800 rounded-xl sm:rounded-2xl p-4 sm:p-5 space-y-2 gpu-accelerated"
              >
                <span className="font-mono text-[10px] sm:text-[11px] uppercase tracking-wider text-zinc-400 block">
                  {m.label}
                </span>
                <p
                  className={`text-xs sm:text-sm font-bold font-mono ${
                    mode === 'stocko' ? 'text-[#F59E0B]' : 'text-red-400'
                  }`}
                >
                  {m.val}
                </p>
                <div className="h-1.5 w-full bg-zinc-800 rounded-full overflow-hidden">
                  <motion.div
                    animate={{ width: `${m.pct}%` }}
                    transition={{ duration: 0.35, ease: [0.16, 1, 0.36, 1] }}
                    className={`h-full rounded-full ${
                      mode === 'stocko' ? 'bg-[#F59E0B]' : 'bg-red-500'
                    }`}
                  />
                </div>
              </div>
            ))}
          </div>

          <AnimatePresence mode="wait">
            <motion.div
              key={mode}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2 }}
              className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4"
            >
              {current.points.map((text, idx) => (
                <div
                  key={idx}
                  className={`p-3.5 sm:p-4 rounded-xl sm:rounded-2xl border flex items-start gap-2.5 text-xs sm:text-sm font-medium leading-relaxed ${
                    mode === 'stocko'
                      ? 'bg-[#111111] border-emerald-800/60 text-zinc-200'
                      : 'bg-[#111111] border-red-900/50 text-zinc-300'
                  }`}
                >
                  {mode === 'stocko' ? (
                    <CheckCircle2 size={16} className="text-emerald-400 shrink-0 mt-0.5" />
                  ) : (
                    <XCircle size={16} className="text-red-400 shrink-0 mt-0.5" />
                  )}
                  <span>{text}</span>
                </div>
              ))}
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    </section>
  );
}
