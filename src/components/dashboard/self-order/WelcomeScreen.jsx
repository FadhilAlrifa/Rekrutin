import { motion } from 'framer-motion';
import { ArrowRight, Armchair } from 'lucide-react';
import { useNotify } from '../../common/NotificationContext';
import { TABLE_STATUS_META } from '../../../utils/tableQueueEngine';

export default function WelcomeScreen({ tableNumber, setTableNumber, tables = [], onNext }) {
  const { showAlert } = useNotify();

  const extractTableInputValue = (tbl) => {
    const m = String(tbl.name || '').match(/^meja\s*0*(\d+)$/i);
    if (m) return m[1];
    return tbl.name || tbl.code || '';
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -16 }}
      className="flex flex-col items-center justify-center min-h-full flex-1 p-6 relative overflow-hidden bg-[#FAFAFA]"
    >
      <div className="w-full max-w-sm space-y-7">
        <div className="text-center">
          <img
            src="/logo-stocko.png"
            alt="Stocko Logo"
            className="w-20 h-20 object-contain mx-auto mb-5"
          />
          <span className="font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-[#B45309] bg-[#FEF3C7] border border-[#FDE68A] px-3 py-1 rounded-full inline-block mb-3">
            QR Self-Order Kiosk
          </span>
          <h1 className="text-3xl font-extrabold text-[#141414] tracking-tight">Stocko Resto.</h1>
          <p className="text-xs font-medium text-[#52525B] mt-2">
            Pesan menu favorit Anda langsung dari meja.
          </p>
        </div>

        <div className="bg-white border border-zinc-200 rounded-2xl p-6 shadow-sm space-y-4">
          {tables.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#52525B]">
                  Pilih Meja Anda
                </label>
                <span className="text-[10px] font-semibold text-[#52525B] inline-flex items-center gap-2">
                  <span className="inline-flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" /> Kosong
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#F59E0B]" /> Terisi
                  </span>
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2 max-h-40 overflow-y-auto pr-0.5 hide-scrollbar">
                {tables.map((tbl) => {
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
                      className={`p-2 rounded-xl border-2 text-left transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-[#FFFBEB] border-[#F59E0B]'
                          : 'bg-[#FAFAFA] border-[#E5E5E5] hover:bg-white'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-[11px] font-extrabold text-[#141414] truncate">
                          {tbl.name}
                        </span>
                        <span className={`w-2 h-2 rounded-full shrink-0 ${meta.dotClass}`} />
                      </div>
                      <span className="text-[9px] font-mono text-[#52525B] inline-flex items-center gap-0.5 mt-0.5 tabular-nums">
                        <Armchair size={9} /> {tbl.capacity} • {tbl.area}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="space-y-1.5">
            <label className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#52525B] ml-1">
              Nomor / Nama Meja
            </label>
            <div className="relative">
              <span className="absolute left-4 top-1/2 -translate-y-1/2 text-[#52525B] font-bold text-xs">
                Meja
              </span>
              <input
                type="text"
                placeholder="01 atau VIP 01"
                value={tableNumber}
                onChange={(e) => setTableNumber(e.target.value)}
                className="w-full bg-[#FAFAFA] border border-zinc-200 rounded-xl pl-14 pr-4 py-3.5 text-base font-extrabold font-mono text-[#141414] focus:outline-none focus:bg-white focus:border-[#F59E0B] focus:ring-2 focus:ring-[#F59E0B]/20 transition-all"
              />
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              if (String(tableNumber || '').trim()) onNext();
              else
                showAlert({
                  title: 'Nomor Meja Diperlukan',
                  message:
                    'Mohon pilih atau masukkan nomor meja Anda terlebih dahulu sebelum melihat katalog menu.',
                  variant: 'warning'
                });
            }}
            className="w-full bg-[#F59E0B] hover:bg-[#D97706] text-[#141414] font-extrabold py-4 rounded-xl text-sm flex items-center justify-center gap-2 cursor-pointer shadow-sm active:scale-95 transition-all"
          >
            Lihat Menu <ArrowRight size={18} />
          </button>
        </div>
      </div>
    </motion.div>
  );
}
