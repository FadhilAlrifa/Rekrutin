import { useState, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useGSAP } from '@gsap/react';
import { ChevronDown, MessageSquare } from 'lucide-react';
import MaskedWords from './MaskedWords';
import { animateMaskedWordsOnScroll, animateSlideUpOnScroll } from './headingReveal';

gsap.registerPlugin(ScrollTrigger, useGSAP);

export default function FAQ() {
  const sectionRef = useRef(null);
  const headingRef = useRef(null);
  const [activeIndex, setActiveIndex] = useState(0);

  const faqs = [
    {
      tag: 'Kedaluwarsa',
      q: 'Bagaimana pengingat bahan hampir kedaluwarsa bekerja di Stocko?',
      a: 'Saat mencatat barang masuk, sistem menyimpan tanggal kedaluwarsa per batch bahan baku. Stocko otomatis mendahulukan pemakaian batch yang paling cepat kedaluwarsa (≤ 30 hari) dan menampilkannya di menu Peringatan Bahan.'
    },
    {
      tag: 'Stok Resep',
      q: 'Apakah kasir langsung terhubung dengan stok bahan mentah di gudang?',
      a: 'Ya. Setiap transaksi penjualan di kasir maupun QR Meja otomatis mengonversi satuan resep (gram/ml ke kg/liter) dan memotong stok bahan baku di gudang secara langsung.'
    },
    {
      tag: 'Cek Bahan',
      q: 'Apa yang terjadi jika bahan baku di gudang habis saat kasir melayani pesanan?',
      a: 'Stocko otomatis mengecek kebutuhan bahan dari seluruh pesanan di keranjang. Jika bahan tidak cukup, menu langsung ditandai habis beserta info bahan apa yang kosong sebelum transaksi diproses.'
    },
    {
      tag: 'Hak Akses',
      q: 'Bisakah memisahkan akses antara Kasir, Pelayan, Keuangan, dan Gudang?',
      a: 'Tentu. Pemilik usaha bisa membuat akun khusus untuk Kasir, Pelayan (kelola denah meja), Keuangan (laporan & rekapan), dan Petugas Gudang (stok bahan) dengan batasan halaman masing-masing.'
    }
  ];

  useGSAP(
    () => {
      animateMaskedWordsOnScroll(headingRef.current);
      animateSlideUpOnScroll('.faq-reveal', sectionRef.current, {
        y: 22,
        duration: 0.7,
        stagger: 0.06
      });
    },
    { scope: sectionRef }
  );

  return (
    <section
      ref={sectionRef}
      id="faq"
      className="py-14 sm:py-20 md:py-28 bg-[#FAFAFA] text-[#141414] border-b border-[#E5E5E5] relative overflow-hidden"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 relative z-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-12 items-start">
          {/* Left Column */}
          <div className="lg:col-span-4 lg:sticky lg:top-28 space-y-5">
            <div className="space-y-2.5">
              <span className="faq-reveal text-xs text-[#D97706] font-bold block gpu-accelerated">
                Tanya Jawab
              </span>
              <h2
                ref={headingRef}
                className="text-3xl sm:text-5xl font-extrabold text-[#141414] tracking-tight leading-[1.08]"
              >
                <MaskedWords
                  segments={[
                    { text: 'Pertanyaan' },
                    { text: 'Umum.', className: 'font-serif italic font-normal text-[#F59E0B]' }
                  ]}
                />
              </h2>
              <p className="faq-reveal text-[#52525B] text-xs sm:text-sm font-medium leading-relaxed gpu-accelerated">
                Jawaban singkat seputar pemotongan stok resep, pengingat kedaluwarsa, dan pengaturan tim di Stocko.
              </p>
            </div>

            {/* Kartu Konsultasi — Desktop Sidebar */}
            <div className="hidden lg:block faq-reveal bg-white border border-[#E5E5E5] rounded-2xl p-5 space-y-4 gpu-accelerated">
              <div className="w-10 h-10 rounded-xl bg-[#FEF3C7] border border-[#FDE68A] text-[#D97706] flex items-center justify-center">
                <MessageSquare size={18} />
              </div>
              <div className="space-y-1">
                <p className="text-base font-bold text-[#141414]">Butuh bantuan setup?</p>
                <p className="text-xs text-[#52525B] font-medium leading-relaxed">
                  Tim kami siap membantu memasukkan daftar menu dan takaran resep gerai Anda.
                </p>
              </div>
              <a
                href="mailto:hello@duluin.com"
                data-cursor="Email"
                className="w-full bg-[#141414] hover:bg-zinc-800 text-white font-bold text-xs py-3 rounded-full transition-colors flex items-center justify-center cursor-pointer"
              >
                Hubungi Tim Kami
              </a>
            </div>
          </div>

          {/* Right Column: Editorial Accordion */}
          <div className="lg:col-span-8 space-y-3">
            {faqs.map((faq, index) => {
              const isOpen = activeIndex === index;
              return (
                <div
                  key={index}
                  className={`faq-reveal rounded-2xl border transition-colors duration-200 overflow-hidden gpu-accelerated ${
                    isOpen
                      ? 'bg-white border-[#F59E0B]'
                      : 'bg-white border-[#E5E5E5] hover:border-zinc-300'
                  }`}
                >
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setActiveIndex(isOpen ? null : index)}
                    className="w-full text-left p-4 sm:p-5 flex justify-between items-center gap-3 focus:outline-none cursor-pointer"
                  >
                    <div className="space-y-1 pr-1 min-w-0">
                      <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-[#D97706] block">
                        {faq.tag}
                      </span>
                      <p className="font-bold text-xs sm:text-base text-[#141414] leading-snug">
                        {faq.q}
                      </p>
                    </div>
                    <motion.div
                      animate={{ rotate: isOpen ? 180 : 0 }}
                      transition={{ duration: 0.2 }}
                      className={`shrink-0 w-8 h-8 sm:w-9 sm:h-9 rounded-full flex items-center justify-center border transition-colors ${
                        isOpen
                          ? 'bg-[#F59E0B] text-[#141414] border-[#F59E0B]'
                          : 'bg-[#FAFAFA] text-[#52525B] border-[#E5E5E5]'
                      }`}
                    >
                      <ChevronDown size={16} />
                    </motion.div>
                  </button>

                  <AnimatePresence initial={false}>
                    {isOpen && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.22, ease: [0.16, 1, 0.36, 1] }}
                        className="overflow-hidden"
                      >
                        <div className="px-4 sm:px-5 pb-4 sm:pb-5 pt-3 text-[#52525B] text-xs sm:text-sm font-medium leading-relaxed border-t border-zinc-100">
                          {faq.a}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              );
            })}

            {/* Kartu Konsultasi Ringkas — Mobile (di bawah daftar FAQ) */}
            <div className="lg:hidden bg-white border border-[#E5E5E5] rounded-2xl p-4 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-[#FEF3C7] border border-[#FDE68A] text-[#D97706] flex items-center justify-center shrink-0">
                  <MessageSquare size={16} />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-[#141414]">Butuh bantuan setup?</p>
                  <p className="text-[11px] text-[#52525B] truncate">
                    Kami bantu siapkan menu &amp; resep gerai Anda.
                  </p>
                </div>
              </div>
              <a
                href="mailto:hello@duluin.com"
                className="h-9 px-3.5 rounded-xl bg-[#141414] text-white font-bold text-[11px] flex items-center justify-center shrink-0 whitespace-nowrap"
              >
                Hubungi
              </a>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
