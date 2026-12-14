import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Menu, X, Store } from 'lucide-react';

const NAV_LINKS = [
  { key: 'beranda', label: 'Beranda', id: '#' },
  { key: 'fitur', label: 'Fitur', id: 'features' },
  { key: 'keunggulan', label: 'Alur Kerja', id: 'why-us' },
  { key: 'harga', label: 'Harga', id: 'harga' },
  { key: 'faq', label: 'FAQ', id: 'faq' }
];

export default function Navbar({ onOpenRegister, onOpenLogin, onOpenApp }) {
  const [isOpen, setIsOpen] = useState(false);
  const [activeSection, setActiveSection] = useState('beranda');
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const handleScroll = () => {
      const y = window.scrollY;
      setScrolled(y > 24);

      const faqEl = document.getElementById('faq');
      const hargaEl = document.getElementById('harga');
      const whyEl = document.getElementById('why-us');
      const featuresEl = document.getElementById('features');

      if (faqEl && faqEl.getBoundingClientRect().top <= 280) {
        setActiveSection('faq');
      } else if (hargaEl && hargaEl.getBoundingClientRect().top <= 280) {
        setActiveSection('harga');
      } else if (whyEl && whyEl.getBoundingClientRect().top <= 280) {
        setActiveSection('keunggulan');
      } else if (featuresEl && featuresEl.getBoundingClientRect().top <= 280) {
        setActiveSection('fitur');
      } else {
        setActiveSection('beranda');
      }
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen]);

  const scrollToSection = (e, id, sectionKey) => {
    e.preventDefault();
    setActiveSection(sectionKey);
    setIsOpen(false);
    if (id === '#') {
      if (window.__lenis) {
        window.__lenis.scrollTo(0, { duration: 1.1 });
      } else {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
      return;
    }
    const target = document.getElementById(id);
    if (target) {
      if (window.__lenis) {
        window.__lenis.scrollTo(target, { offset: -76, duration: 1.1 });
      } else {
        const y = target.getBoundingClientRect().top + window.scrollY - 76;
        window.scrollTo({ top: Math.max(0, y), behavior: 'smooth' });
      }
    }
  };

  return (
    <>
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setIsOpen(false)}
            className="fixed inset-0 bg-[#141414]/30 backdrop-blur-[1px] z-40 md:hidden"
            aria-hidden="true"
          />
        )}
      </AnimatePresence>

      <motion.nav
        initial={{ y: -20, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.35, ease: [0.16, 1, 0.36, 1] }}
        className="fixed w-full top-0 left-0 right-0 z-50 md:px-6 md:pt-4 pointer-events-none"
      >
        <div
          className={`max-w-7xl mx-auto pointer-events-auto h-16 md:h-auto px-4 sm:px-5 md:py-2.5 flex items-center justify-between gap-2 transition-all duration-300 md:rounded-full border-b md:border border-[#E5E5E5] ${
            scrolled
              ? 'bg-white/95 backdrop-blur-xl md:shadow-[0_14px_36px_-10px_rgba(0,0,0,0.08)]'
              : 'bg-white md:shadow-[0_4px_16px_-6px_rgba(0,0,0,0.04)]'
          }`}
        >
          {/* Brand Logo */}
          <button
            type="button"
            className="flex items-center gap-2 cursor-pointer group shrink-0"
            onClick={(e) => scrollToSection(e, '#', 'beranda')}
          >
            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-[#FAFAFA] border border-zinc-200 flex items-center justify-center group-hover:border-[#F59E0B] transition-colors">
              <img src="/logo-stocko.png" alt="Stocko Logo" className="w-5 h-5 object-contain" />
            </div>
            <span className="text-base sm:text-lg font-extrabold tracking-tight text-[#141414]">
              Stocko<span className="text-[#F59E0B]">.</span>
            </span>
            <span className="hidden xl:inline-block text-[11px] font-semibold text-[#52525B] border-l border-zinc-200 pl-2.5">
              Kasir &amp; Stok
            </span>
          </button>

          {/* Desktop Sliding Pill Navigation */}
          <div className="hidden lg:flex items-center gap-1 bg-[#FAFAFA] p-1 rounded-full border border-zinc-200">
            {NAV_LINKS.map((link) => {
              const isActive = activeSection === link.key;
              return (
                <a
                  key={link.key}
                  href={link.id === '#' ? '#' : `#${link.id}`}
                  onClick={(e) => scrollToSection(e, link.id, link.key)}
                  className={`relative px-4 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                    isActive ? 'text-white' : 'text-[#52525B] hover:text-[#141414]'
                  }`}
                >
                  {isActive && (
                    <motion.div
                      layoutId="navPill"
                      transition={{ duration: 0.35, ease: [0.16, 1, 0.36, 1] }}
                      className="absolute inset-0 bg-[#141414] rounded-full"
                    />
                  )}
                  <span className="relative z-10">{link.label}</span>
                </a>
              );
            })}
          </div>

          {/* Desktop Actions */}
          <div className="hidden md:flex items-center gap-2">
            <button
              type="button"
              onClick={onOpenApp}
              data-cursor="Try POS"
              className="font-semibold text-xs text-[#141414] hover:text-[#D97706] px-3.5 py-2 rounded-full hover:bg-[#FAFAFA] transition-colors cursor-pointer flex items-center gap-1.5"
            >
              <Store size={14} className="text-[#F59E0B]" />
              <span>Simulasi POS</span>
            </button>
            <button
              type="button"
              onClick={onOpenLogin}
              className="font-semibold text-xs text-[#52525B] hover:text-[#141414] px-3.5 py-2 rounded-full hover:bg-[#FAFAFA] transition-colors cursor-pointer"
            >
              Masuk
            </button>
            <motion.button
              type="button"
              whileHover={{ y: -1 }}
              whileTap={{ scale: 0.97 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.36, 1] }}
              onClick={onOpenRegister}
              data-cursor="Start"
              className="bg-[#F59E0B] hover:bg-[#D97706] text-[#141414] font-extrabold text-xs px-5 py-2.5 rounded-full transition-colors shrink-0 cursor-pointer whitespace-nowrap"
            >
              Coba Gratis
            </motion.button>
          </div>

          {/* Mobile Quick CTA + Menu Button */}
          <div className="flex md:hidden items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onOpenRegister}
              className="h-9 px-3.5 rounded-full bg-[#F59E0B] hover:bg-[#D97706] text-[#141414] font-extrabold text-xs cursor-pointer active:scale-95 transition-transform whitespace-nowrap"
            >
              Coba Gratis
            </button>
            <button
              type="button"
              aria-label={isOpen ? 'Tutup Menu' : 'Buka Menu'}
              aria-expanded={isOpen}
              className="text-[#141414] w-10 h-10 flex items-center justify-center rounded-full bg-[#FAFAFA] border border-[#E5E5E5] hover:bg-zinc-100 cursor-pointer transition-colors"
              onClick={() => setIsOpen(!isOpen)}
            >
              {isOpen ? <X size={19} /> : <Menu size={19} />}
            </button>
          </div>
        </div>

        {/* Mobile Dropdown */}
        <AnimatePresence>
          {isOpen && (
            <motion.div
              initial={{ opacity: 0, y: -8, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8, scale: 0.98 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.36, 1] }}
              className="mx-3 sm:mx-4 md:mx-auto max-w-7xl mt-2 pointer-events-auto bg-white border border-[#E5E5E5] p-3.5 rounded-2xl shadow-xl flex flex-col gap-1 md:hidden text-[#141414]"
            >
              {NAV_LINKS.map((link) => (
                <a
                  key={link.key}
                  href={link.id === '#' ? '#' : `#${link.id}`}
                  onClick={(e) => scrollToSection(e, link.id, link.key)}
                  className={`font-semibold text-sm py-2.5 px-3.5 rounded-xl transition-colors ${
                    activeSection === link.key
                      ? 'bg-[#FEF3C7] text-[#B45309]'
                      : 'text-[#52525B] hover:bg-[#FAFAFA]'
                  }`}
                >
                  {link.label}
                </a>
              ))}

              <hr className="border-zinc-200 my-1.5" />

              <div className="grid grid-cols-2 gap-2 pt-0.5">
                <button
                  type="button"
                  onClick={() => {
                    setIsOpen(false);
                    onOpenApp?.();
                  }}
                  className="font-bold text-xs py-3 px-3 rounded-xl bg-[#FAFAFA] border border-[#E5E5E5] text-[#141414] flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                >
                  <Store size={14} className="text-[#D97706]" />
                  <span>Simulasi POS</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setIsOpen(false);
                    onOpenLogin?.();
                  }}
                  className="font-bold text-xs py-3 px-3 rounded-xl bg-[#141414] text-white flex items-center justify-center cursor-pointer transition-colors"
                >
                  Masuk Akun
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.nav>
    </>
  );
}
