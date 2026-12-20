import { useState, useEffect } from 'react';
import { Smartphone, MonitorX, ArrowLeft, QrCode } from 'lucide-react';

const MOBILE_MAX_WIDTH = 768;

function checkIsMobileViewport() {
  if (typeof window === 'undefined') return false;
  return window.innerWidth <= MOBILE_MAX_WIDTH;
}

export default function MobileOnlyGuard({ onBackToDashboard, onOpenTableQrPrint, children }) {
  const [isMobileView, setIsMobileView] = useState(checkIsMobileViewport);

  useEffect(() => {
    const handleResize = () => {
      setIsMobileView(checkIsMobileViewport());
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  if (!isMobileView) {
    return (
      <div className="min-h-screen w-full bg-[#FAFAFA] text-[#141414] flex items-center justify-center p-6">
        <div className="w-full max-w-md bg-white border border-[#E5E5E5] rounded-2xl p-8 text-center space-y-6">
          <div className="w-14 h-14 rounded-2xl bg-[#FAFAFA] border border-[#E5E5E5] text-[#141414] flex items-center justify-center mx-auto relative">
            <Smartphone size={24} />
            <span className="w-6 h-6 rounded-full bg-[#141414] text-[#F59E0B] flex items-center justify-center absolute -bottom-1.5 -right-1.5 border-2 border-white">
              <MonitorX size={11} />
            </span>
          </div>

          <div className="space-y-2">
            <span className="inline-block font-mono text-[10px] font-bold uppercase tracking-[0.14em] px-2.5 py-1 rounded-full bg-[#FEF3C7] text-[#B45309] border border-[#FDE68A]">
              Khusus Perangkat Ponsel
            </span>
            <h1 className="text-2xl font-extrabold tracking-tight text-[#141414]">
              Hanya Bisa Dibuka di HP
            </h1>
            <p className="text-xs sm:text-sm text-[#52525B] leading-relaxed">
              Halaman <strong>Pesan dari Meja</strong> dirancang khusus untuk pelanggan yang memindai QR lewat smartphone.
            </p>
          </div>

          <div className="bg-[#FAFAFA] border border-[#E5E5E5] rounded-xl px-4 py-3 text-[11px] text-[#52525B] leading-relaxed">
            Gunakan perangkat ponsel atau ubah ukuran layar ke mode mobile (&le; 768px) untuk melihat tampilan pemesanan pelanggan.
          </div>

          <div className="space-y-2.5">
            {onOpenTableQrPrint && (
              <button
                type="button"
                onClick={() => onOpenTableQrPrint('')}
                className="w-full h-11 px-5 rounded-xl bg-[#F59E0B] hover:bg-[#D97706] text-[#141414] text-xs font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors active:scale-[0.98]"
              >
                <QrCode size={15} /> Cetak Poster QR Meja (A4)
              </button>
            )}
            {onBackToDashboard && (
              <button
                type="button"
                onClick={onBackToDashboard}
                className="w-full h-11 px-5 rounded-xl bg-[#141414] hover:bg-zinc-800 text-white text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors active:scale-[0.98]"
              >
                <ArrowLeft size={14} /> Kembali ke Kasir
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  return children;
}
