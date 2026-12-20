import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import QRCode from 'qrcode';
import {
  Check,
  Copy,
  ExternalLink,
  Monitor,
  RefreshCw,
  Smartphone,
  Wifi,
  X
} from 'lucide-react';

export default function CustomerDisplayConnectModal({
  isOpen,
  onClose,
  pairCode = '',
  displayUrl = '',
  isDisplayConnected = false,
  onOpenWindow,
  onRotateCode
}) {
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!isOpen || !displayUrl) return undefined;
    let active = true;
    QRCode.toDataURL(displayUrl, {
      width: 220,
      margin: 1,
      color: { dark: '#141414', light: '#FFFFFF' }
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [isOpen, displayUrl]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const handleCopyLink = async () => {
    if (!displayUrl) return;
    try {
      await navigator.clipboard.writeText(displayUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback jika clipboard API dibatasi
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-zinc-950/50 cursor-pointer"
          />

          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 16 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            role="dialog"
            aria-modal="true"
            aria-labelledby="cfd-connect-title"
            className="relative z-10 w-full max-w-lg bg-white border-t sm:border border-[#E5E5E5] rounded-t-3xl sm:rounded-3xl shadow-2xl overflow-hidden max-h-[94dvh] sm:max-h-[92dvh] flex flex-col"
          >
            {/* Mobile Drag Handle */}
            <div className="sm:hidden shrink-0 pt-2.5 pb-1 bg-white flex justify-center">
              <span className="w-10 h-1 rounded-full bg-zinc-300" />
            </div>

            {/* Header */}
            <div className="px-4 sm:px-6 pt-2 sm:pt-4 pb-3.5 sm:pb-4 border-b border-[#E5E5E5] flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-2xl bg-[#141414] text-[#F59E0B] flex items-center justify-center shrink-0">
                  <Monitor size={18} />
                </div>
                <div className="min-w-0">
                  <h2 id="cfd-connect-title" className="text-base font-extrabold text-[#141414] leading-tight">
                    Layar Pelanggan (Dual-Screen)
                  </h2>
                  <p className="text-xs text-[#52525B] mt-0.5 truncate">
                    Tampilkan rincian pesanan &amp; QRIS langsung di monitor atau tablet pelanggan.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Tutup dialog layar pelanggan"
                className="min-h-[36px] min-w-[36px] rounded-xl hover:bg-zinc-100 text-[#52525B] hover:text-[#141414] flex items-center justify-center cursor-pointer transition-colors"
              >
                <X size={18} />
              </button>
            </div>

            {/* Body */}
            <div className="p-4 sm:p-6 pb-[max(1.25rem,env(safe-area-inset-bottom))] overflow-y-auto overscroll-y-contain space-y-4 sm:space-y-5">
              {/* Status Koneksi */}
              <div
                className={`rounded-2xl px-4 py-3 border flex items-center justify-between gap-3 ${
                  isDisplayConnected
                    ? 'bg-emerald-50 border-emerald-200'
                    : 'bg-[#FAFAFA] border-[#E5E5E5]'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                      isDisplayConnected ? 'bg-emerald-600' : 'bg-[#F59E0B]'
                    }`}
                  />
                  <div className="min-w-0">
                    <p className="text-xs font-extrabold text-[#141414]">
                      {isDisplayConnected
                        ? 'Layar Pelanggan Sedang Terhubung Live'
                        : 'Siap Dihubungkan ke Monitor / Tablet Kedua'}
                    </p>
                    <p className="text-[11px] text-[#52525B]">
                      Setiap menu, add-on, dan total di kasir otomatis tersinkron secara real-time.
                    </p>
                  </div>
                </div>
                <Wifi
                  size={16}
                  className={isDisplayConnected ? 'text-emerald-600 shrink-0' : 'text-zinc-400 shrink-0'}
                />
              </div>

              {/* Opsi 1: Monitor Kedua di Perangkat yang Sama */}
              <div className="bg-[#FFFBEB] border border-[#FDE68A] rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <p className="text-xs font-extrabold text-[#141414]">
                    1. Monitor Kedua / Split-Screen (1 Laptop)
                  </p>
                  <p className="text-[11px] text-[#52525B]">
                    Buka jendela baru lalu geser ke monitor pelanggan &amp; tekan tombol layar penuh.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onOpenWindow}
                  className="min-h-[42px] px-4 py-2 rounded-xl bg-[#F59E0B] hover:bg-[#D97706] text-[#141414] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors shrink-0 whitespace-nowrap"
                >
                  <ExternalLink size={14} />
                  <span>Buka Layar Pelanggan</span>
                </button>
              </div>

              {/* Opsi 2: Perangkat Terpisah (Tablet / iPad / HP) */}
              <div className="bg-[#FAFAFA] border border-[#E5E5E5] rounded-2xl p-4 sm:p-5 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Smartphone size={15} className="text-[#D97706]" />
                    <p className="text-xs font-extrabold text-[#141414]">
                      2. Tablet / Monitor Terpisah (2 Perangkat)
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={onRotateCode}
                    className="text-[11px] font-bold text-[#52525B] hover:text-[#141414] inline-flex items-center gap-1 cursor-pointer transition-colors"
                    title="Buat kode pairing baru"
                  >
                    <RefreshCw size={11} /> Ganti Kode
                  </button>
                </div>

                <div className="flex flex-col sm:flex-row items-center gap-4">
                  <div className="p-2.5 bg-white border border-[#E5E5E5] rounded-2xl shrink-0">
                    {qrDataUrl ? (
                      <img
                        src={qrDataUrl}
                        alt="QR Code Layar Pelanggan"
                        className="w-32 h-32 object-contain block"
                      />
                    ) : (
                      <div className="w-32 h-32 bg-zinc-100 rounded-xl" />
                    )}
                  </div>

                  <div className="flex-1 w-full space-y-3 text-center sm:text-left">
                    <div>
                      <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#52525B] block">
                        Kode Pairing Layar
                      </span>
                      <p className="font-mono text-2xl font-extrabold tracking-[0.22em] text-[#141414] mt-0.5 tabular-nums">
                        {pairCode}
                      </p>
                    </div>

                    <p className="text-[11px] text-[#52525B] leading-relaxed">
                      Scan QR di samping menggunakan tablet/HP kedua, atau salin tautan di bawah tanpa perlu login ulang.
                    </p>

                    <button
                      type="button"
                      onClick={handleCopyLink}
                      className="w-full sm:w-auto min-h-[38px] px-3.5 py-2 rounded-xl bg-white hover:bg-zinc-100 border border-[#E5E5E5] text-[#141414] text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                    >
                      {copied ? (
                        <>
                          <Check size={13} className="text-emerald-600" />
                          <span className="text-emerald-700">Tautan Tersalin!</span>
                        </>
                      ) : (
                        <>
                          <Copy size={13} className="text-[#D97706]" />
                          <span>Salin Tautan Layar</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
