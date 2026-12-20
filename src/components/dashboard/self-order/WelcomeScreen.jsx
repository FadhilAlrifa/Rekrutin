import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowRight, Armchair, User, MapPin } from 'lucide-react';
import { useNotify } from '../../common/NotificationContext';
import { TABLE_STATUS_META } from '../../../utils/tableQueueEngine';

export default function WelcomeScreen({
  tableNumber,
  setTableNumber,
  customerName = '',
  setCustomerName,
  tables = [],
  onNext
}) {
  const { showAlert } = useNotify();
  const [selectedArea, setSelectedArea] = useState('Semua');

  const extractTableInputValue = (tbl) => {
    const m = String(tbl.name || '').match(/^meja\s*0*(\d+)$/i);
    if (m) return m[1];
    return tbl.name || tbl.code || '';
  };

  const areas = useMemo(() => {
    const unique = Array.from(
      new Set((tables || []).map((t) => String(t.area || '').trim()).filter(Boolean))
    );
    return unique.length > 1 ? ['Semua', ...unique] : [];
  }, [tables]);

  const filteredTables = useMemo(() => {
    if (selectedArea === 'Semua' || areas.length === 0) return tables;
    return tables.filter((t) => String(t.area || '').trim() === selectedArea);
  }, [tables, selectedArea, areas.length]);

  const handleContinue = () => {
    if (String(tableNumber || '').trim()) {
      onNext();
      return;
    }
    showAlert({
      title: 'Pilih Nomor Meja',
      message: 'Silakan pilih atau ketik nomor meja Anda terlebih dahulu sebelum melihat menu.',
      variant: 'warning'
    });
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -12 }}
      transition={{ duration: 0.2 }}
      className="flex flex-col items-center justify-center flex-1 px-4 py-6 bg-[#FAFAFA]"
    >
      <div className="w-full max-w-md space-y-5">
        {/* Header Brand Minimalis */}
        <div className="text-center space-y-2">
          <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-white border border-[#E5E5E5] mx-auto">
            <img
              src="/logo-stocko.png"
              alt="Stocko Logo"
              className="w-8 h-8 object-contain"
            />
          </div>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#B45309]">
              Pesan dari Meja
            </p>
            <h1 className="text-2xl font-extrabold text-[#141414] tracking-tight mt-0.5">
              Stocko<span className="text-[#F59E0B]">.</span>
            </h1>
            <p className="text-xs text-[#52525B] mt-1">
              Pilih meja Anda untuk mulai memilih menu &amp; catatan pesanan.
            </p>
          </div>
        </div>

        {/* Kartu Pemilihan Meja */}
        <div className="bg-white border border-[#E5E5E5] rounded-2xl p-4 sm:p-5 space-y-4">
          {tables.length > 0 && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#52525B]">
                  Pilih Meja
                </span>
                <div className="flex items-center gap-2.5 text-[10px] font-medium text-[#52525B]">
                  <span className="inline-flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" /> Tersedia
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#F59E0B]" /> Terisi
                  </span>
                </div>
              </div>

              {areas.length > 0 && (
                <div className="flex items-center gap-1.5 overflow-x-auto hide-scrollbar pb-0.5">
                  {areas.map((area) => {
                    const active = selectedArea === area;
                    return (
                      <button
                        key={area}
                        type="button"
                        onClick={() => setSelectedArea(area)}
                        className={`h-7 px-2.5 rounded-lg text-[11px] font-semibold whitespace-nowrap transition-colors cursor-pointer shrink-0 ${
                          active
                            ? 'bg-[#141414] text-white'
                            : 'bg-[#FAFAFA] text-[#52525B] border border-[#E5E5E5] hover:text-[#141414]'
                        }`}
                      >
                        {area}
                      </button>
                    );
                  })}
                </div>
              )}

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-48 overflow-y-auto pr-0.5 hide-scrollbar">
                {filteredTables.map((tbl) => {
                  const val = extractTableInputValue(tbl);
                  const isSelected =
                    String(tableNumber).trim().toLowerCase() === String(val).trim().toLowerCase() ||
                    String(tableNumber).trim().toLowerCase() === String(tbl.name || '').toLowerCase();
                  const meta = TABLE_STATUS_META[tbl.status] || TABLE_STATUS_META.available;

                  return (
                    <button
                      key={tbl.id}
                      type="button"
                      onClick={() => setTableNumber(val)}
                      className={`p-2.5 rounded-xl border text-left transition-colors cursor-pointer active:scale-[0.98] ${
                        isSelected
                          ? 'bg-[#FFFBEB] border-[#F59E0B] ring-1 ring-[#F59E0B]'
                          : 'bg-[#FAFAFA] border-[#E5E5E5] hover:bg-white'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-xs font-bold text-[#141414] truncate">
                          {tbl.name}
                        </span>
                        <span className={`w-2 h-2 rounded-full shrink-0 ${meta.dotClass}`} />
                      </div>
                      <span className="text-[10px] text-[#52525B] inline-flex items-center gap-1 mt-1 tabular-nums truncate w-full">
                        <Armchair size={10} className="shrink-0 text-zinc-400" />
                        <span>{tbl.capacity}</span>
                        {tbl.area && <span className="truncate">• {tbl.area}</span>}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Input Nomor Meja & Nama Pemesan (Opsional) */}
          <div className="space-y-3 pt-1">
            <div className="space-y-1.5">
              <label className="text-[11px] font-bold uppercase tracking-wider text-[#52525B] flex items-center gap-1.5">
                <MapPin size={11} className="text-[#D97706]" />
                Nomor / Nama Meja
              </label>
              <input
                type="text"
                placeholder="Contoh: 01 atau VIP 01"
                value={tableNumber}
                onChange={(e) => setTableNumber(e.target.value)}
                className="w-full h-11 bg-[#FAFAFA] border border-[#E5E5E5] rounded-xl px-3.5 text-sm font-bold text-[#141414] focus:outline-none focus:bg-white focus:border-[#F59E0B] focus:ring-2 focus:ring-[#F59E0B]/20 transition-all"
              />
            </div>

            {typeof setCustomerName === 'function' && (
              <div className="space-y-1.5">
                <label className="text-[11px] font-bold uppercase tracking-wider text-[#52525B] flex items-center gap-1.5">
                  <User size={11} className="text-zinc-400" />
                  Nama Pemesan <span className="font-normal normal-case text-zinc-400">(opsional)</span>
                </label>
                <input
                  type="text"
                  placeholder="Nama panggilan Anda..."
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  className="w-full h-11 bg-[#FAFAFA] border border-[#E5E5E5] rounded-xl px-3.5 text-xs font-medium text-[#141414] focus:outline-none focus:bg-white focus:border-[#F59E0B] focus:ring-2 focus:ring-[#F59E0B]/20 transition-all"
                />
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={handleContinue}
            className="w-full h-12 bg-[#F59E0B] hover:bg-[#D97706] text-[#141414] font-bold rounded-xl text-sm flex items-center justify-center gap-2 cursor-pointer active:scale-[0.98] transition-all"
          >
            <span>Lihat Menu</span>
            <ArrowRight size={16} />
          </button>
        </div>
      </div>
    </motion.div>
  );
}
