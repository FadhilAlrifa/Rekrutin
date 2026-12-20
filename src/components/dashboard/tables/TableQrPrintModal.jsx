import { useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Loader2,
  MapPin,
  Printer,
  QrCode,
  Store,
  X
} from 'lucide-react';
import { getPublicQrSelfOrderUrl } from '../../../utils/publicQrSelfOrderSync';
import { renderTableQrPosterA4 } from '../../../utils/qrPosterA4Renderer';

function resolveInitialTable(tables = [], preferredTable = '') {
  if (preferredTable && String(preferredTable).trim()) {
    return String(preferredTable).trim();
  }
  const list = Array.isArray(tables) ? tables : [];
  const meja4 = list.find((t) => /meja\s*0*4\b/i.test(String(t?.name || '')));
  if (meja4?.name) return meja4.name;
  return list[0]?.name || 'Meja 04';
}

export default function TableQrPrintModal({
  isOpen,
  onClose,
  roomCode = 'STOCKO04',
  storeName = 'Stocko',
  tables = [],
  initialTable = ''
}) {
  const [selectedTable, setSelectedTable] = useState(() =>
    resolveInitialTable(tables, initialTable)
  );
  const [customTableInput, setCustomTableInput] = useState('');
  const [posterStoreName, setPosterStoreName] = useState(storeName || 'Stocko');
  const [posterPreviewUrl, setPosterPreviewUrl] = useState('');
  const [isRendering, setIsRendering] = useState(false);
  const [copied, setCopied] = useState(false);

  const effectiveTable =
    selectedTable === '__custom__'
      ? customTableInput.trim()
      : selectedTable === '__any__'
      ? ''
      : selectedTable;

  const effectiveStoreName = String(posterStoreName || storeName || 'Stocko').trim();

  const qrUrl = useMemo(
    () =>
      getPublicQrSelfOrderUrl(roomCode, {
        table: effectiveTable,
        storeName: effectiveStoreName
      }),
    [roomCode, effectiveTable, effectiveStoreName]
  );

  useEffect(() => {
    if (!isOpen || !qrUrl) return undefined;
    let active = true;
    Promise.resolve().then(() => {
      if (active) setIsRendering(true);
    });
    renderTableQrPosterA4({
      qrUrl,
      storeName: effectiveStoreName,
      tableLabel: effectiveTable,
      logoSrc: '/logo-stocko-full.png'
    })
      .then((dataUrl) => {
        if (active) {
          setPosterPreviewUrl(dataUrl);
          setIsRendering(false);
        }
      })
      .catch(() => {
        if (active) setIsRendering(false);
      });
    return () => {
      active = false;
    };
  }, [isOpen, qrUrl, effectiveStoreName, effectiveTable]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const tableOptions = useMemo(() => {
    const existingNames = new Set((tables || []).map((t) => String(t?.name || '').trim()));
    const list = [];
    (tables || []).slice(0, 14).forEach((t) => {
      if (t?.name) list.push({ id: t.name, label: t.name });
    });
    if (!existingNames.has('Meja 04')) {
      list.unshift({ id: 'Meja 04', label: 'Meja 04' });
    }
    list.push({ id: '__any__', label: 'Bebas Pilih Meja' });
    list.push({ id: '__custom__', label: '+ Meja Lain' });
    return list;
  }, [tables]);

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(qrUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Abaikan jika clipboard dibatasi browser
    }
  };

  const handleDownloadPng = () => {
    if (!posterPreviewUrl) return;
    const slug = String(effectiveTable || 'self-order')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-');
    const link = document.createElement('a');
    link.download = `Poster-QR-A4-${slug}.png`;
    link.href = posterPreviewUrl;
    link.click();
  };

  const handlePrintA4 = () => {
    if (!posterPreviewUrl) return;
    const printWin = window.open('', '_blank', 'width=920,height=1140');
    if (!printWin) return;
    printWin.document.write(`<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="utf-8" />
  <title>Poster QR A4 - ${effectiveTable || effectiveStoreName}</title>
  <style>
    @page { size: A4 portrait; margin: 0; }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body { width: 210mm; height: 297mm; background: #FAF9F6; }
    img { width: 210mm; height: 297mm; object-fit: contain; display: block; }
  </style>
</head>
<body>
  <img src="${posterPreviewUrl}" alt="Poster QR Meja A4" onload="window.focus(); setTimeout(() => window.print(), 250);" />
</body>
</html>`);
    printWin.document.close();
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 lg:p-5">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-zinc-950/55 cursor-pointer"
          />

          <motion.div
            initial={{ opacity: 0, scale: 0.97, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 16 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            role="dialog"
            aria-modal="true"
            aria-labelledby="table-qr-print-title"
            className="relative z-10 w-full max-w-4xl bg-white border-t sm:border border-[#E5E5E5] rounded-t-3xl sm:rounded-3xl shadow-2xl overflow-hidden max-h-[94dvh] sm:max-h-[92dvh] flex flex-col"
          >
            {/* Mobile Drag Handle */}
            <div className="sm:hidden shrink-0 pt-2.5 pb-1 bg-white flex justify-center">
              <span className="w-10 h-1 rounded-full bg-zinc-300" />
            </div>

            {/* Header Modal */}
            <div className="px-4 sm:px-6 pt-2 sm:pt-4 pb-3.5 sm:pb-4 border-b border-[#E5E5E5] flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl sm:rounded-2xl bg-[#141414] text-[#F59E0B] flex items-center justify-center shrink-0">
                  <QrCode size={18} />
                </div>
                <div className="min-w-0">
                  <h2 id="table-qr-print-title" className="text-sm sm:text-base font-extrabold text-[#141414] leading-tight truncate">
                    Cetak QR Meja (Format A4)
                  </h2>
                  <p className="text-[11px] sm:text-xs text-[#52525B] mt-0.5 truncate">
                    Siapkan poster QR siap cetak untuk ditempatkan di meja pelanggan.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Tutup dialog cetak QR meja"
                className="min-h-[38px] min-w-[38px] rounded-xl hover:bg-zinc-100 text-[#52525B] hover:text-[#141414] flex items-center justify-center cursor-pointer transition-colors shrink-0"
              >
                <X size={18} />
              </button>
            </div>

            {/* Konten 2 Kolom: Pratinjau di atas pada HP, di kanan pada Desktop */}
            <div className="flex-1 min-h-0 overflow-y-auto overscroll-y-contain grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-[#E5E5E5]">
              {/* Pengaturan Meja & Opsi */}
              <div className="order-2 lg:order-1 lg:col-span-6 p-4 sm:p-6 flex flex-col justify-between gap-4 sm:gap-5">
                <div className="space-y-4 sm:space-y-5">
                  {/* Pilih Meja */}
                  <div className="space-y-2">
                    <label className="text-[11px] font-extrabold uppercase tracking-wider text-[#52525B] inline-flex items-center gap-1.5">
                      <MapPin size={12} className="text-[#D97706]" />
                      <span>Nomor Meja</span>
                    </label>
                    <div className="flex sm:flex-wrap gap-1.5 overflow-x-auto sm:overflow-visible hide-scrollbar pb-1 sm:pb-0">
                      {tableOptions.map((opt) => {
                        const active = selectedTable === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setSelectedTable(opt.id)}
                            className={`h-9 sm:h-8 px-3 rounded-lg text-xs font-bold border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                              active
                                ? 'bg-[#141414] text-[#F59E0B] border-[#141414]'
                                : 'bg-[#FAFAFA] text-[#52525B] border-[#E5E5E5] hover:text-[#141414]'
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>

                    {selectedTable === '__custom__' && (
                      <input
                        type="text"
                        value={customTableInput}
                        onChange={(e) => setCustomTableInput(e.target.value)}
                        placeholder="Ketik nomor meja, misal: Meja 09 atau VIP 01"
                        className="w-full h-11 sm:h-10 bg-[#FAFAFA] border border-[#E5E5E5] focus:border-[#F59E0B] focus:bg-white rounded-xl px-3.5 text-xs font-bold text-[#141414] focus:outline-none mt-2"
                      />
                    )}
                  </div>

                  {/* Nama Usaha di Poster */}
                  <div className="space-y-1.5">
                    <label
                      htmlFor="qr-poster-store-name"
                      className="text-[11px] font-extrabold uppercase tracking-wider text-[#52525B] inline-flex items-center gap-1.5"
                    >
                      <Store size={12} className="text-[#D97706]" />
                      <span>Nama Usaha pada Poster</span>
                    </label>
                    <input
                      id="qr-poster-store-name"
                      type="text"
                      value={posterStoreName}
                      onChange={(e) => setPosterStoreName(e.target.value)}
                      placeholder="Nama kafe atau restoran"
                      maxLength={32}
                      className="w-full h-11 sm:h-10 bg-[#FAFAFA] border border-[#E5E5E5] focus:border-[#F59E0B] focus:bg-white rounded-xl px-3.5 text-xs font-bold text-[#141414] focus:outline-none"
                    />
                  </div>

                  {/* Spesifikasi Cetak */}
                  <div className="bg-[#FAFAFA] border border-[#E5E5E5] rounded-2xl p-3.5 sm:p-4 space-y-2">
                    <p className="text-xs font-extrabold text-[#141414]">
                      Spesifikasi File Cetak
                    </p>
                    <div className="grid grid-cols-2 gap-2 text-[11px] text-[#52525B]">
                      <div>
                        <span className="block text-[10px] font-mono uppercase text-zinc-400">Ukuran Kertas</span>
                        <strong className="text-[#141414] tabular-nums">ISO A4 (210 × 297 mm)</strong>
                      </div>
                      <div>
                        <span className="block text-[10px] font-mono uppercase text-zinc-400">Resolusi</span>
                        <strong className="text-[#141414] tabular-nums">300 DPI (2480 × 3508 px)</strong>
                      </div>
                    </div>
                    <p className="text-[11px] text-[#52525B] leading-relaxed pt-1 border-t border-[#E5E5E5]">
                      Pesanan yang dipindai dari QR ini otomatis masuk ke Kasir (POS), memperbarui status meja, dan memotong stok bahan baku sesuai resep.
                    </p>
                  </div>

                  {/* Tautan Uji Coba & Salin */}
                  <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handleCopyUrl}
                      className="h-10 sm:h-9 px-3 sm:px-3.5 rounded-xl bg-white hover:bg-[#FAFAFA] border border-[#E5E5E5] text-[#141414] text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                    >
                      {copied ? (
                        <>
                          <Check size={13} className="text-emerald-600 shrink-0" />
                          <span className="text-emerald-700 truncate">Tersalin</span>
                        </>
                      ) : (
                        <>
                          <Copy size={13} className="text-[#D97706] shrink-0" />
                          <span className="truncate">Salin Tautan</span>
                        </>
                      )}
                    </button>

                    <a
                      href={qrUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="h-10 sm:h-9 px-3 sm:px-3.5 rounded-xl bg-white hover:bg-[#FAFAFA] border border-[#E5E5E5] text-[#141414] text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <ExternalLink size={13} className="text-[#D97706] shrink-0" />
                      <span className="truncate">Pratinjau Menu</span>
                    </a>
                  </div>
                </div>

                {/* Tombol Aksi Utama (Desktop inline) */}
                <div className="hidden lg:grid grid-cols-2 gap-2.5 pt-3 border-t border-[#E5E5E5]">
                  <button
                    type="button"
                    disabled={!posterPreviewUrl || isRendering}
                    onClick={handleDownloadPng}
                    className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#F59E0B] hover:bg-[#D97706] disabled:opacity-40 text-[#141414] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors shadow-sm"
                  >
                    <Download size={15} />
                    <span>Unduh PNG A4</span>
                  </button>

                  <button
                    type="button"
                    disabled={!posterPreviewUrl || isRendering}
                    onClick={handlePrintA4}
                    className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#141414] hover:bg-zinc-800 disabled:opacity-40 text-[#F59E0B] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors shadow-sm"
                  >
                    <Printer size={15} />
                    <span>Cetak / PDF A4</span>
                  </button>
                </div>
              </div>

              {/* Pratinjau Nyata Kertas A4 (tampil di atas pada HP/Tablet) */}
              <div className="order-1 lg:order-2 lg:col-span-6 bg-[#FAFAFA] p-4 sm:p-6 flex flex-col items-center justify-center gap-2.5 sm:gap-3">
                <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-[#52525B]">
                  Pratinjau Kertas A4
                </span>
                <div className="w-full max-w-[200px] sm:max-w-[260px] lg:max-w-[330px] aspect-[210/297] bg-white border border-[#E5E5E5] rounded-xl shadow-lg overflow-hidden flex items-center justify-center relative">
                  {posterPreviewUrl ? (
                    <img
                      src={posterPreviewUrl}
                      alt={`Pratinjau Poster QR A4 ${effectiveTable || effectiveStoreName}`}
                      className="w-full h-full object-contain block"
                    />
                  ) : (
                    <div className="flex flex-col items-center gap-2 text-[#52525B] px-4 text-center">
                      <Loader2 size={22} className="animate-spin text-[#D97706]" />
                      <span className="text-xs font-semibold">Menyiapkan desain A4...</span>
                    </div>
                  )}
                  {isRendering && posterPreviewUrl && (
                    <div className="absolute inset-0 bg-white/60 flex items-center justify-center">
                      <Loader2 size={20} className="animate-spin text-[#D97706]" />
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Sticky Bottom Footer untuk HP & Tablet agar tombol unduh & cetak selalu terjangkau */}
            <div className="lg:hidden shrink-0 px-4 pt-3 pb-[max(0.875rem,env(safe-area-inset-bottom))] bg-white border-t border-[#E5E5E5] grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={!posterPreviewUrl || isRendering}
                onClick={handleDownloadPng}
                className="min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#F59E0B] hover:bg-[#D97706] disabled:opacity-40 text-[#141414] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors shadow-sm"
              >
                <Download size={15} />
                <span>Unduh PNG A4</span>
              </button>

              <button
                type="button"
                disabled={!posterPreviewUrl || isRendering}
                onClick={handlePrintA4}
                className="min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#141414] hover:bg-zinc-800 disabled:opacity-40 text-[#F59E0B] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors shadow-sm"
              >
                <Printer size={15} />
                <span>Cetak / PDF A4</span>
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
