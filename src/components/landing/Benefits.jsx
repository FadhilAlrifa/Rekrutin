import { useState, useRef } from 'react';
import { motion } from 'framer-motion';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useGSAP } from '@gsap/react';
import { Package, Store, Check } from 'lucide-react';
import MaskedWords from './MaskedWords';
import { animateMaskedWordsOnScroll, animateSlideUpOnScroll } from './headingReveal';

gsap.registerPlugin(ScrollTrigger, useGSAP);

export default function Benefits() {
  const sectionRef = useRef(null);
  const headingRef = useRef(null);
  const [mobileGroup, setMobileGroup] = useState('owner'); // 'owner' | 'cashier'
  const [activeOwnerIdx, setActiveOwnerIdx] = useState(0);
  const [activeCashierIdx, setActiveCashierIdx] = useState(0);

  const ownerBenefits = [
    {
      title: 'Pantau pergerakan stok bahan langsung',
      metric: 'Real-Time',
      detail:
        'Stok bahan mentah langsung berkurang mengikuti gramasi resep setiap menu yang terjual.'
    },
    {
      title: 'Peringatan dini bahan hampir kedaluwarsa',
      metric: 'Kurangi Waste',
      detail:
        'Notifikasi otomatis ≤ 30 hari sebelum tanggal kedaluwarsa untuk rotasi stok yang tertib.'
    },
    {
      title: 'Laporan omzet & menu terlaris otomatis',
      metric: '1-Klik Ekspor',
      detail:
        'Rekap transaksi harian, bulanan, dan metode pembayaran tanpa olah spreadsheet manual.'
    },
    {
      title: 'Cegah kebocoran & selisih stok fisik',
      metric: 'Akses Terpisah',
      detail: 'Akses akun dipisah rapi antara Pemilik, Kasir, Pelayan, Keuangan, dan Gudang.'
    }
  ];

  const cashierBenefits = [
    {
      title: 'Proses pembayaran di kasir lebih cepat',
      metric: '< 3 Detik',
      detail:
        'Dilengkapi tombol cepat Uang Pas, 50rb, dan 100rb untuk mempercepat antrean kasir.'
    },
    {
      title: 'Catat add-on & permintaan pelanggan rapi',
      metric: 'Minim Salah',
      detail:
        'Tambahkan pilihan es, gula, level pedas, atau topping langsung pada item pesanan.'
    },
    {
      title: 'Cetak struk instan & bayar QRIS / Kartu',
      metric: 'QRIS • Tunai',
      detail: 'Langsung cetak struk tanpa membuka tab baru yang mengganggu layar kasir.'
    },
    {
      title: 'Validasi stok otomatis sebelum pesanan dibuat',
      metric: 'Anti Minus',
      detail:
        'Kasir langsung tahu batas porsi yang bisa dijual serta bahan apa yang sedang habis.'
    }
  ];

  useGSAP(
    () => {
      animateMaskedWordsOnScroll(headingRef.current);
      animateSlideUpOnScroll('.benefits-reveal', sectionRef.current, {
        y: 26,
        duration: 0.75,
        stagger: 0.06
      });
    },
    { scope: sectionRef }
  );

  return (
    <section
      ref={sectionRef}
      id="benefits"
      className="py-14 sm:py-20 md:py-28 bg-[#FAFAFA] text-[#141414] border-b border-[#E5E5E5] overflow-hidden relative"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-8 sm:space-y-12">
        {/* Editorial Header */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-6 items-end pb-6 sm:pb-10 border-b border-[#E5E5E5]">
          <div className="lg:col-span-8 space-y-2.5">
            <span className="benefits-reveal text-xs text-[#D97706] font-bold block gpu-accelerated">
              Manfaat
            </span>
            <h2
              ref={headingRef}
              className="text-3xl sm:text-5xl font-extrabold tracking-tight leading-[1.08] text-[#141414]"
            >
              <MaskedWords
                segments={[
                  { text: 'Dirancang Untuk Pemilik &' },
                  {
                    text: 'Tim Operasional.',
                    className: 'font-serif italic font-normal text-[#F59E0B]'
                  }
                ]}
              />
            </h2>
          </div>
          <div className="lg:col-span-4 benefits-reveal gpu-accelerated">
            <p className="text-[#52525B] font-medium text-xs sm:text-sm leading-relaxed">
              Ketuk tiap poin untuk melihat manfaat langsung bagi pemilik usaha, petugas gudang, dan kasir.
            </p>
          </div>
        </div>

        {/* Mobile Tab Switcher (mengurangi tumpukan panjang di layar HP) */}
        <div className="lg:hidden grid grid-cols-2 gap-1.5 bg-white border border-[#E5E5E5] p-1 rounded-xl">
          <button
            type="button"
            onClick={() => setMobileGroup('owner')}
            className={`py-2.5 px-3 rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
              mobileGroup === 'owner'
                ? 'bg-[#141414] text-[#F59E0B]'
                : 'text-[#52525B] hover:text-[#141414]'
            }`}
          >
            <Package size={14} />
            <span>Pemilik &amp; Gudang</span>
          </button>
          <button
            type="button"
            onClick={() => setMobileGroup('cashier')}
            className={`py-2.5 px-3 rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
              mobileGroup === 'cashier'
                ? 'bg-[#141414] text-[#F59E0B]'
                : 'text-[#52525B] hover:text-[#141414]'
            }`}
          >
            <Store size={14} />
            <span>Kasir &amp; Pelayan</span>
          </button>
        </div>

        {/* Architectural Grid 2-Column Split */}
        <div className="grid grid-cols-1 lg:grid-cols-2 border border-[#E5E5E5] rounded-2xl sm:rounded-3xl overflow-hidden lg:divide-x divide-[#E5E5E5] bg-white shadow-[0_16px_44px_-16px_rgba(0,0,0,0.05)]">
          {/* Pemilik & Gudang */}
          <div
            data-cursor="Explore"
            className={`benefits-reveal p-4 sm:p-8 lg:p-10 space-y-5 sm:space-y-6 gpu-accelerated ${
              mobileGroup === 'owner' ? 'block' : 'hidden lg:block'
            }`}
          >
            <div className="flex items-center gap-3.5 pb-4 sm:pb-6 border-b border-[#E5E5E5]">
              <div className="w-11 h-11 rounded-2xl bg-[#FEF3C7] border border-[#FDE68A] flex items-center justify-center shrink-0 text-[#D97706]">
                <Package size={22} />
              </div>
              <div>
                <span className="font-mono text-[10px] uppercase tracking-widest text-[#D97706] font-bold">
                  Pemilik &amp; Gudang
                </span>
                <h3 className="text-lg sm:text-2xl font-extrabold text-[#141414]">
                  Kontrol Stok &amp; Untung
                </h3>
              </div>
            </div>

            <div className="space-y-2.5 sm:space-y-3">
              {ownerBenefits.map((item, i) => {
                const isActive = activeOwnerIdx === i;
                return (
                  <button
                    key={i}
                    type="button"
                    onClick={() => setActiveOwnerIdx(i)}
                    onMouseEnter={() => setActiveOwnerIdx(i)}
                    className={`w-full text-left p-3.5 sm:p-4 rounded-xl sm:rounded-2xl border transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-[#FFFBEB] border-[#F59E0B]'
                        : 'bg-[#FAFAFA] border-[#E5E5E5] hover:border-zinc-300'
                    }`}
                  >
                    <div className="flex items-start gap-2.5">
                      <div
                        className={`w-5 h-5 sm:w-6 sm:h-6 rounded-full flex items-center justify-center shrink-0 mt-0.5 transition-colors ${
                          isActive ? 'bg-[#F59E0B] text-[#141414]' : 'bg-zinc-200 text-[#52525B]'
                        }`}
                      >
                        <Check size={12} strokeWidth={2.5} />
                      </div>
                      <div className="min-w-0 flex-1 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1.5 sm:gap-2">
                        <span className="font-bold text-[#141414] text-xs sm:text-sm leading-snug">
                          {item.title}
                        </span>
                        <span className="self-start sm:self-auto font-mono text-[10px] font-bold text-[#B45309] bg-[#FEF3C7] border border-[#FDE68A] px-2 py-0.5 rounded-full shrink-0 whitespace-nowrap">
                          {item.metric}
                        </span>
                      </div>
                    </div>
                    {isActive && (
                      <motion.p
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        transition={{ duration: 0.2 }}
                        className="text-xs text-[#52525B] font-medium pl-7 sm:pl-8 pt-2 leading-relaxed"
                      >
                        {item.detail}
                      </motion.p>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Kasir & Pelayan */}
          <div
            data-cursor="Explore"
            className={`benefits-reveal p-4 sm:p-8 lg:p-10 space-y-5 sm:space-y-6 gpu-accelerated ${
              mobileGroup === 'cashier' ? 'block' : 'hidden lg:block'
            }`}
          >
            <div className="flex items-center gap-3.5 pb-4 sm:pb-6 border-b border-[#E5E5E5]">
              <div className="w-11 h-11 rounded-2xl bg-[#141414] flex items-center justify-center shrink-0 text-[#F59E0B]">
                <Store size={22} />
              </div>
              <div>
                <span className="font-mono text-[10px] uppercase tracking-widest text-[#52525B] font-bold">
                  Kasir &amp; Pelayan
                </span>
                <h3 className="text-lg sm:text-2xl font-extrabold text-[#141414]">
                  Pelayanan Cepat &amp; Rapi
                </h3>
              </div>
            </div>

            <div className="space-y-2.5 sm:space-y-3">
              {cashierBenefits.map((item, i) => {
                const isActive = activeCashierIdx === i;
                return (
                  <button
                    key={i}
                    type="button"
                    onClick={() => setActiveCashierIdx(i)}
                    onMouseEnter={() => setActiveCashierIdx(i)}
                    className={`w-full text-left p-3.5 sm:p-4 rounded-xl sm:rounded-2xl border transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-[#FFFBEB] border-[#F59E0B]'
                        : 'bg-[#FAFAFA] border-[#E5E5E5] hover:border-zinc-300'
                    }`}
                  >
                    <div className="flex items-start gap-2.5">
                      <div
                        className={`w-5 h-5 sm:w-6 sm:h-6 rounded-full flex items-center justify-center shrink-0 mt-0.5 transition-colors ${
                          isActive ? 'bg-[#F59E0B] text-[#141414]' : 'bg-zinc-200 text-[#52525B]'
                        }`}
                      >
                        <Check size={12} strokeWidth={2.5} />
                      </div>
                      <div className="min-w-0 flex-1 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1.5 sm:gap-2">
                        <span className="font-bold text-[#141414] text-xs sm:text-sm leading-snug">
                          {item.title}
                        </span>
                        <span className="self-start sm:self-auto font-mono text-[10px] font-bold text-[#141414] bg-white border border-[#E5E5E5] px-2 py-0.5 rounded-full shrink-0 whitespace-nowrap">
                          {item.metric}
                        </span>
                      </div>
                    </div>
                    {isActive && (
                      <motion.p
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        transition={{ duration: 0.2 }}
                        className="text-xs text-[#52525B] font-medium pl-7 sm:pl-8 pt-2 leading-relaxed"
                      >
                        {item.detail}
                      </motion.p>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
