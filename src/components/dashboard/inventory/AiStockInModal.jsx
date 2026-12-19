import { useState, useMemo, useRef, useEffect } from 'react';
import { motion } from 'framer-motion';
import {
  X,
  ScanText,
  ReceiptText,
  Cpu,
  Upload,
  FileSpreadsheet,
  FileText,
  Image as ImageIcon,
  Check,
  AlertTriangle,
  Trash2,
  Plus,
  Download,
  RefreshCw,
  Loader2,
  ArrowDownToLine
} from 'lucide-react';
import {
  AI_STOCK_CATEGORIES_FNB,
  AI_STOCK_CATEGORIES_RETAIL,
  AI_STOCK_UNITS,
  SAMPLE_SUPPLIER_NOTE_FNB,
  SAMPLE_SUPPLIER_NOTE_RETAIL,
  analyzeStockInInput,
  downloadSampleStockCsvTemplate,
  inferStockCategory
} from '../../../services/aiStockInService';

export default function AiStockInModal({
  isOpen,
  onClose,
  onConfirmBatchSave,
  existingInventory = [],
  businessType = 'fnb',
  mode = 'inventory', // 'inventory' | 'warehouse'
  locationLabel = '',
  isSimulationMode = false
}) {
  const [inputTab, setInputTab] = useState('file'); // 'file' | 'text'
  const [selectedFile, setSelectedFile] = useState(null);
  const [filePreviewUrl, setFilePreviewUrl] = useState('');
  const [noteText, setNoteText] = useState('');
  const [isDragging, setIsDragging] = useState(false);

  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [warningMsg, setWarningMsg] = useState('');

  const [engineLabel, setEngineLabel] = useState('');
  const [supplierNote, setSupplierNote] = useState('');
  const [rows, setRows] = useState([]);

  const fileInputRef = useRef(null);
  const categories =
    businessType === 'retail' ? AI_STOCK_CATEGORIES_RETAIL : AI_STOCK_CATEGORIES_FNB;

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && !isAnalyzing && !isSaving) {
        onClose?.();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, isAnalyzing, isSaving, onClose]);

  useEffect(() => {
    return () => {
      if (filePreviewUrl) URL.revokeObjectURL(filePreviewUrl);
    };
  }, [filePreviewUrl]);

  const handleSelectFile = (file) => {
    if (!file) return;
    if (filePreviewUrl) URL.revokeObjectURL(filePreviewUrl);
    setSelectedFile(file);
    setErrorMsg('');
    setWarningMsg('');
    if (file.type?.startsWith('image/')) {
      setFilePreviewUrl(URL.createObjectURL(file));
    } else {
      setFilePreviewUrl('');
    }
  };

  const handleResetAll = () => {
    if (filePreviewUrl) URL.revokeObjectURL(filePreviewUrl);
    setSelectedFile(null);
    setFilePreviewUrl('');
    setNoteText('');
    setRows([]);
    setEngineLabel('');
    setSupplierNote('');
    setErrorMsg('');
    setWarningMsg('');
  };

  const handleCloseModal = () => {
    if (isAnalyzing || isSaving) return;
    handleResetAll();
    onClose?.();
  };

  const handleAnalyze = async ({ overrideText = null, forceLocal = false } = {}) => {
    const useFile = inputTab === 'file' && overrideText === null ? selectedFile : null;
    const activeText = useFile ? '' : overrideText !== null ? overrideText : noteText;

    if (!useFile && !String(activeText || '').trim()) {
      setErrorMsg(
        inputTab === 'file'
          ? 'Pilih file Excel (.xlsx/.csv), PDF, atau foto struk terlebih dahulu.'
          : 'Tempel catatan belanja supplier terlebih dahulu.'
      );
      return;
    }

    setErrorMsg('');
    setWarningMsg('');
    setIsAnalyzing(true);
    try {
      const result = await analyzeStockInInput({
        file: useFile,
        text: activeText,
        existingInventory,
        businessType,
        mode,
        forceLocal: Boolean(forceLocal)
      });

      if (!result.ok) {
        setErrorMsg(result.error || 'Gagal membaca data barang masuk.');
        return;
      }

      setRows(result.items || []);
      setEngineLabel(result.engineLabel || 'AI Smart Stock-In');
      setSupplierNote(result.supplierNote || '');
      if (result.warning) setWarningMsg(result.warning);
    } catch (err) {
      setErrorMsg(err?.message || 'Terjadi kesalahan saat menganalisis file.');
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleTrySampleNote = async () => {
    const sample =
      businessType === 'retail' ? SAMPLE_SUPPLIER_NOTE_RETAIL : SAMPLE_SUPPLIER_NOTE_FNB;
    setInputTab('text');
    setNoteText(sample);
    await handleAnalyze({ overrideText: sample, forceLocal: isSimulationMode });
  };

  const updateRowField = (rowKey, field, value) => {
    setRows((prev) =>
      prev.map((row) => {
        if (row.rowKey !== rowKey) return row;
        const updated = { ...row, [field]: value };
        if (field === 'unit' && row.matchedRaw?.unit) {
          updated.unitMismatch =
            String(value || '').toLowerCase() !== String(row.matchedRaw.unit).toLowerCase();
        }
        return updated;
      })
    );
  };

  const removeRow = (rowKey) => {
    setRows((prev) => prev.filter((r) => r.rowKey !== rowKey));
  };

  const addManualRow = () => {
    setRows((prev) => [
      ...prev,
      {
        rowKey: `AIROW-MAN-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        selected: true,
        name: '',
        originalName: '',
        category: inferStockCategory('', businessType),
        qty: 1,
        unit: businessType === 'retail' ? 'pcs' : 'kg',
        detectedUnit: businessType === 'retail' ? 'pcs' : 'kg',
        unitMismatch: false,
        unitPrice: 0,
        expiryDate: '',
        minLimit: 5,
        notes: 'Tambahan manual',
        matchType: 'new',
        matchedItemId: null,
        matchedRaw: null,
        expiredBatchCount: 0,
        expiredStock: 0,
        disposeExpiredOnRestock: false
      }
    ]);
  };

  const selectedRows = useMemo(
    () => rows.filter((r) => r.selected && String(r.name || '').trim() && Number(r.qty) > 0),
    [rows]
  );

  const summary = useMemo(() => {
    let restockCount = 0;
    let newCount = 0;
    let estimatedTotal = 0;
    selectedRows.forEach((r) => {
      if (r.matchType === 'existing') restockCount += 1;
      else newCount += 1;
      estimatedTotal += (Number(r.qty) || 0) * (Number(r.unitPrice) || 0);
    });
    return {
      totalSelected: selectedRows.length,
      restockCount,
      newCount,
      estimatedTotal: Math.round(estimatedTotal)
    };
  }, [selectedRows]);

  const allChecked = rows.length > 0 && rows.every((r) => r.selected);

  const toggleSelectAll = () => {
    const nextVal = !allChecked;
    setRows((prev) => prev.map((r) => ({ ...r, selected: nextVal })));
  };

  const handleConfirmSave = async () => {
    if (selectedRows.length === 0 || isSaving) return;
    setErrorMsg('');
    setIsSaving(true);
    try {
      const res = await onConfirmBatchSave?.(selectedRows, {
        engineLabel,
        supplierNote: supplierNote || selectedFile?.name || 'AI Smart Stock-In'
      });
      if (res && res.ok === false) {
        setErrorMsg(res.error || 'Sebagian atau seluruh data gagal disimpan.');
        return;
      }
      handleResetAll();
      onClose?.();
    } catch (err) {
      setErrorMsg(err?.message || 'Gagal menyimpan stok masuk ke database.');
    } finally {
      setIsSaving(false);
    }
  };

  if (!isOpen) return null;

  const isPreviewStep = rows.length > 0;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div
        className="fixed inset-0 bg-[#141414]/65 backdrop-blur-sm"
        onClick={handleCloseModal}
      />

      <motion.div
        initial={{ opacity: 0, y: 18, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 14, scale: 0.98 }}
        transition={{ duration: 0.2 }}
        className="relative z-10 w-full max-w-5xl bg-white rounded-t-3xl sm:rounded-3xl border border-[#E5E5E5] shadow-2xl overflow-hidden flex flex-col max-h-[92vh]"
      >
        {/* Header */}
        <div className="shrink-0 bg-[#141414] text-white px-5 sm:px-6 py-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#F59E0B] text-[#141414] flex items-center justify-center shrink-0">
              <ScanText size={19} />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-sm sm:text-base font-extrabold tracking-tight truncate">
                  Input Stok AI (Smart Stock-In)
                </h2>
                {locationLabel && (
                  <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-md bg-zinc-800 border border-zinc-700 text-[#F59E0B] truncate max-w-[200px]">
                    {locationLabel}
                  </span>
                )}
              </div>
              <p className="text-[11px] text-zinc-400 truncate">
                Unggah Excel/CSV, foto struk, PDF nota, atau tempel chat supplier — AI isi otomatis lalu Anda verifikasi.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleCloseModal}
            disabled={isAnalyzing || isSaving}
            aria-label="Tutup modal Input Stok AI"
            className="w-8 h-8 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-300 flex items-center justify-center cursor-pointer shrink-0 disabled:opacity-50"
          >
            <X size={16} />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-4">
          {errorMsg && (
            <div className="bg-red-50 border border-red-200 text-red-800 rounded-2xl px-4 py-3 text-xs font-semibold flex items-start gap-2.5">
              <AlertTriangle size={15} className="text-red-600 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {warningMsg && (
            <div className="bg-amber-50 border border-amber-200 text-amber-900 rounded-2xl px-4 py-3 text-xs font-semibold flex items-start gap-2.5">
              <AlertTriangle size={15} className="text-[#D97706] shrink-0 mt-0.5" />
              <span>{warningMsg}</span>
            </div>
          )}

          {!isPreviewStep ? (
            <div className="space-y-4">
              {/* Bar Pilihan Input & Helper */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="inline-flex items-center p-1 bg-[#FAFAFA] border border-[#E5E5E5] rounded-xl w-fit">
                  <button
                    type="button"
                    onClick={() => {
                      setInputTab('file');
                      setErrorMsg('');
                    }}
                    className={`px-3.5 py-2 rounded-lg text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                      inputTab === 'file'
                        ? 'bg-[#141414] text-[#F59E0B]'
                        : 'text-[#52525B] hover:text-[#141414]'
                    }`}
                  >
                    <Upload size={13} />
                    <span>Upload File / Foto Nota</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setInputTab('text');
                      setErrorMsg('');
                    }}
                    className={`px-3.5 py-2 rounded-lg text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                      inputTab === 'text'
                        ? 'bg-[#141414] text-[#F59E0B]'
                        : 'text-[#52525B] hover:text-[#141414]'
                    }`}
                  >
                    <FileText size={13} />
                    <span>Tempel Teks / Chat WA</span>
                  </button>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() => downloadSampleStockCsvTemplate(businessType)}
                    className="h-9 px-3 rounded-xl bg-white hover:bg-[#FAFAFA] border border-[#E5E5E5] text-[#141414] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <Download size={13} className="text-[#D97706]" />
                    <span>Unduh Template CSV</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleTrySampleNote}
                    disabled={isAnalyzing}
                    className="h-9 px-3 rounded-xl bg-[#FEF3C7] hover:bg-[#FDE68A] border border-[#F59E0B]/40 text-[#92400E] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition-colors disabled:opacity-60"
                  >
                    <ReceiptText size={13} />
                    <span>Coba Contoh Nota</span>
                  </button>
                </div>
              </div>

              {inputTab === 'file' ? (
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDragging(true);
                  }}
                  onDragLeave={() => setIsDragging(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setIsDragging(false);
                    const dropped = e.dataTransfer?.files?.[0];
                    if (dropped) handleSelectFile(dropped);
                  }}
                  onClick={() => fileInputRef.current?.click()}
                  className={`rounded-2xl border-2 border-dashed p-6 sm:p-8 text-center cursor-pointer transition-all ${
                    isDragging
                      ? 'border-[#F59E0B] bg-[#FFFBEB]'
                      : selectedFile
                      ? 'border-emerald-400 bg-emerald-50/40'
                      : 'border-zinc-300 bg-[#FAFAFA] hover:border-[#F59E0B] hover:bg-[#FFFBEB]/40'
                  }`}
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".xlsx,.xls,.csv,.pdf,image/jpeg,image/png,image/webp"
                    className="hidden"
                    onChange={(e) => handleSelectFile(e.target.files?.[0] || null)}
                  />

                  {selectedFile ? (
                    <div className="flex flex-col items-center gap-3">
                      {filePreviewUrl ? (
                        <img
                          src={filePreviewUrl}
                          alt="Preview nota"
                          className="max-h-44 rounded-xl border border-[#E5E5E5] shadow-sm object-contain bg-white"
                        />
                      ) : (
                        <div className="w-12 h-12 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
                          <FileSpreadsheet size={24} />
                        </div>
                      )}
                      <div>
                        <p className="text-sm font-extrabold text-[#141414]">{selectedFile.name}</p>
                        <p className="text-xs text-[#52525B] mt-0.5">
                          {(selectedFile.size / 1024).toFixed(1)} KB • Klik lagi untuk mengganti file
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-col items-center gap-2.5">
                      <div className="w-12 h-12 rounded-2xl bg-[#141414] text-[#F59E0B] flex items-center justify-center">
                        <Upload size={22} />
                      </div>
                      <div>
                        <p className="text-sm font-extrabold text-[#141414]">
                          Tarik &amp; lepas file ke sini, atau klik untuk memilih
                        </p>
                        <p className="text-xs text-[#52525B] mt-1">
                          Mendukung <strong>Excel (.xlsx / .xls)</strong>, <strong>CSV</strong> (100% lokal &amp; instan), serta{' '}
                          <strong>Foto Struk (.jpg/.png)</strong> &amp; <strong>PDF Invoice</strong> (dibaca Gemini AI).
                        </p>
                      </div>
                      <div className="flex items-center justify-center gap-2 flex-wrap pt-1 text-[11px] font-semibold text-[#52525B]">
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-[#E5E5E5]">
                          <FileSpreadsheet size={12} className="text-emerald-600" /> Excel &amp; CSV (Lokal)
                        </span>
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-[#E5E5E5]">
                          <ImageIcon size={12} className="text-[#D97706]" /> Foto Struk &amp; PDF (Gemini AI)
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-2">
                  <label className="block text-xs font-extrabold text-[#141414]">
                    Tempel Daftar Belanja / Chat WhatsApp Supplier
                  </label>
                  <textarea
                    rows={6}
                    value={noteText}
                    onChange={(e) => setNoteText(e.target.value)}
                    placeholder={`Contoh:\nSusu Segar UHT 10 liter @22.000 exp 2027-02-15\nBiji Kopi Arabika 3 kg @180.000\nGula Aren Cair 5 liter total Rp135.000`}
                    className="w-full rounded-2xl border border-[#E5E5E5] bg-[#FAFAFA] focus:bg-white focus:border-[#F59E0B] focus:outline-none p-3.5 text-sm text-[#141414] font-medium placeholder:text-zinc-400"
                  />
                  <p className="text-[11px] text-[#52525B]">
                    Sistem otomatis membaca nama bahan, jumlah, satuan, harga satuan/total, dan tanggal kedaluwarsa (FEFO).
                  </p>
                </div>
              )}

              {/* Info Ringkas Hybrid */}
              <div className="bg-[#FAFAFA] border border-[#E5E5E5] rounded-2xl p-3.5 text-xs text-[#52525B] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <strong className="text-[#141414]">Aman &amp; Transparan:</strong> Hasil pembacaan AI{' '}
                  <strong>tidak langsung disimpan</strong> — Anda dapat memeriksa, mengedit angka/satuan, dan mencentang item yang ingin dimasukkan ke gudang.
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Bar Ringkasan Hasil Analisa */}
              <div className="bg-[#FAFAFA] border border-[#E5E5E5] rounded-2xl p-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-mono font-extrabold px-2.5 py-0.5 rounded-lg bg-[#141414] text-[#F59E0B]">
                      <Cpu size={11} />
                      {engineLabel}
                    </span>
                    {supplierNote && (
                      <span className="text-xs font-bold text-[#141414] truncate max-w-[260px]">
                        {supplierNote}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[#52525B] font-medium tabular-nums">
                    <strong className="text-[#141414]">{summary.totalSelected}</strong> item siap disimpan •{' '}
                    <span className="text-emerald-700 font-bold">{summary.restockCount} Restock bahan lama</span> •{' '}
                    <span className="text-blue-700 font-bold">{summary.newCount} Bahan baru</span>
                    {summary.estimatedTotal > 0 && (
                      <>
                        {' '}• Total estimasi belanja{' '}
                        <strong className="text-[#141414] font-mono">
                          Rp {summary.estimatedTotal.toLocaleString('id-ID')}
                        </strong>
                      </>
                    )}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={addManualRow}
                    className="h-8 px-3 rounded-xl bg-white hover:bg-zinc-100 border border-[#E5E5E5] text-[#141414] text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Plus size={13} /> Tambah Baris
                  </button>
                  <button
                    type="button"
                    onClick={handleResetAll}
                    className="h-8 px-3 rounded-xl bg-white hover:bg-zinc-100 border border-[#E5E5E5] text-[#52525B] text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <RefreshCw size={12} /> Ulangi Input
                  </button>
                </div>
              </div>

              {/* Tabel Preview Editable */}
              <div className="border border-[#E5E5E5] rounded-2xl overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse min-w-[780px]">
                    <thead>
                      <tr className="bg-[#FAFAFA] border-b border-[#E5E5E5] text-[10px] font-mono font-extrabold uppercase tracking-wider text-[#52525B]">
                        <th className="py-2.5 px-3 w-10 text-center">
                          <input
                            type="checkbox"
                            checked={allChecked}
                            onChange={toggleSelectAll}
                            aria-label="Pilih semua baris"
                            className="w-4 h-4 accent-[#F59E0B] cursor-pointer"
                          />
                        </th>
                        <th className="py-2.5 px-2.5">Nama Barang &amp; Status</th>
                        {mode === 'inventory' && <th className="py-2.5 px-2 w-36">Kategori</th>}
                        <th className="py-2.5 px-2 w-24">Jumlah</th>
                        <th className="py-2.5 px-2 w-24">Satuan</th>
                        <th className="py-2.5 px-2 w-32">Harga Satuan (Rp)</th>
                        <th className="py-2.5 px-2 w-36">Expired (FEFO)</th>
                        <th className="py-2.5 px-2 w-20">Min</th>
                        <th className="py-2.5 px-2 w-10 text-center">Hapus</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E5E5E5] text-xs">
                      {rows.map((row) => (
                        <tr
                          key={row.rowKey}
                          className={row.selected ? 'bg-white' : 'bg-zinc-50/80 opacity-60'}
                        >
                          <td className="py-2.5 px-3 text-center align-top pt-3.5">
                            <input
                              type="checkbox"
                              checked={row.selected}
                              onChange={(e) =>
                                updateRowField(row.rowKey, 'selected', e.target.checked)
                              }
                              className="w-4 h-4 accent-[#F59E0B] cursor-pointer"
                            />
                          </td>

                          <td className="py-2.5 px-2.5 align-top space-y-1.5">
                            <input
                              type="text"
                              value={row.name}
                              onChange={(e) => updateRowField(row.rowKey, 'name', e.target.value)}
                              placeholder="Nama bahan baku..."
                              className="w-full h-8 px-2.5 rounded-lg border border-[#E5E5E5] focus:border-[#F59E0B] focus:outline-none font-bold text-[#141414]"
                            />
                            <div className="flex items-center gap-1.5 flex-wrap">
                              {row.matchType === 'existing' ? (
                                <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200">
                                  <Check size={10} /> Restock Bahan Lama
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 border border-blue-200">
                                  + Bahan Baru
                                </span>
                              )}
                              {row.unitMismatch && (
                                <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 border border-amber-200">
                                  Nota: {row.detectedUnit} → Gudang: {row.unit}
                                </span>
                              )}
                            </div>

                            {mode === 'inventory' && row.expiredBatchCount > 0 && (
                              <label className="flex items-center gap-1.5 text-[10px] font-bold text-red-700 bg-red-50 border border-red-200 rounded-lg px-2 py-1 cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={Boolean(row.disposeExpiredOnRestock)}
                                  onChange={(e) =>
                                    updateRowField(
                                      row.rowKey,
                                      'disposeExpiredOnRestock',
                                      e.target.checked
                                    )
                                  }
                                  className="accent-red-600"
                                />
                                <span>
                                  Tarik {row.expiredBatchCount} batch expired ke Waste Loss
                                </span>
                              </label>
                            )}
                          </td>

                          {mode === 'inventory' && (
                            <td className="py-2.5 px-2 align-top">
                              <select
                                value={row.category}
                                onChange={(e) =>
                                  updateRowField(row.rowKey, 'category', e.target.value)
                                }
                                className="w-full h-8 px-2 rounded-lg border border-[#E5E5E5] bg-white focus:border-[#F59E0B] focus:outline-none font-semibold text-[#141414]"
                              >
                                {categories.map((cat) => (
                                  <option key={cat} value={cat}>
                                    {cat}
                                  </option>
                                ))}
                              </select>
                            </td>
                          )}

                          <td className="py-2.5 px-2 align-top">
                            <input
                              type="number"
                              step="any"
                              min="0.001"
                              value={row.qty}
                              onChange={(e) => updateRowField(row.rowKey, 'qty', e.target.value)}
                              className="w-full h-8 px-2 rounded-lg border border-[#E5E5E5] focus:border-[#F59E0B] focus:outline-none font-mono font-bold text-[#141414] tabular-nums"
                            />
                          </td>

                          <td className="py-2.5 px-2 align-top">
                            <select
                              value={row.unit}
                              onChange={(e) => updateRowField(row.rowKey, 'unit', e.target.value)}
                              className="w-full h-8 px-2 rounded-lg border border-[#E5E5E5] bg-white focus:border-[#F59E0B] focus:outline-none font-semibold text-[#141414]"
                            >
                              {AI_STOCK_UNITS.map((u) => (
                                <option key={u} value={u}>
                                  {u}
                                </option>
                              ))}
                            </select>
                          </td>

                          <td className="py-2.5 px-2 align-top">
                            <input
                              type="number"
                              min="0"
                              value={row.unitPrice}
                              onChange={(e) =>
                                updateRowField(row.rowKey, 'unitPrice', e.target.value)
                              }
                              className="w-full h-8 px-2 rounded-lg border border-[#E5E5E5] focus:border-[#F59E0B] focus:outline-none font-mono font-bold text-[#141414] tabular-nums"
                            />
                          </td>

                          <td className="py-2.5 px-2 align-top">
                            <input
                              type="date"
                              value={row.expiryDate || ''}
                              onChange={(e) =>
                                updateRowField(row.rowKey, 'expiryDate', e.target.value)
                              }
                              className="w-full h-8 px-2 rounded-lg border border-[#E5E5E5] focus:border-[#F59E0B] focus:outline-none font-mono text-[11px] text-[#141414]"
                            />
                          </td>

                          <td className="py-2.5 px-2 align-top">
                            <input
                              type="number"
                              step="any"
                              min="0"
                              value={row.minLimit}
                              onChange={(e) =>
                                updateRowField(row.rowKey, 'minLimit', e.target.value)
                              }
                              className="w-full h-8 px-2 rounded-lg border border-[#E5E5E5] focus:border-[#F59E0B] focus:outline-none font-mono text-[#141414] tabular-nums"
                            />
                          </td>

                          <td className="py-2.5 px-2 text-center align-top pt-3">
                            <button
                              type="button"
                              onClick={() => removeRow(row.rowKey)}
                              aria-label="Hapus baris"
                              className="w-7 h-7 rounded-lg hover:bg-red-50 text-zinc-400 hover:text-red-600 inline-flex items-center justify-center cursor-pointer transition-colors"
                            >
                              <Trash2 size={14} />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="shrink-0 bg-[#FAFAFA] border-t border-[#E5E5E5] px-5 sm:px-6 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <p className="text-[11px] text-[#52525B] font-medium">
            {isPreviewStep
              ? 'Semua perubahan akan otomatis membuat Batch FEFO & tercatat di Audit Trail.'
              : 'Tip: Upload Excel/CSV 100% lokal (unlimited); Foto Struk & PDF diproses Gemini AI.'}
          </p>

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={handleCloseModal}
              disabled={isAnalyzing || isSaving}
              className="h-10 px-4 rounded-xl bg-white hover:bg-zinc-100 border border-[#E5E5E5] text-[#52525B] text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              Batal
            </button>

            {!isPreviewStep ? (
              <button
                type="button"
                onClick={() => handleAnalyze()}
                disabled={isAnalyzing}
                className="h-10 px-5 rounded-xl bg-[#141414] hover:bg-zinc-800 text-[#F59E0B] text-xs font-extrabold inline-flex items-center gap-2 cursor-pointer shadow-sm disabled:opacity-60"
              >
                {isAnalyzing ? (
                  <>
                    <Loader2 size={15} className="animate-spin" />
                    <span>Membaca Nota...</span>
                  </>
                ) : (
                  <>
                    <ScanText size={15} />
                    <span>Analisa dengan AI</span>
                  </>
                )}
              </button>
            ) : (
              <button
                type="button"
                onClick={handleConfirmSave}
                disabled={isSaving || summary.totalSelected === 0}
                className="h-10 px-5 rounded-xl bg-[#F59E0B] hover:bg-[#D97706] text-[#141414] text-xs font-extrabold inline-flex items-center gap-2 cursor-pointer shadow-sm disabled:opacity-60"
              >
                {isSaving ? (
                  <>
                    <Loader2 size={15} className="animate-spin" />
                    <span>Menyimpan ke Gudang...</span>
                  </>
                ) : (
                  <>
                    <ArrowDownToLine size={15} />
                    <span>Simpan {summary.totalSelected} Barang ke Gudang</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      </motion.div>
    </div>
  );
}
