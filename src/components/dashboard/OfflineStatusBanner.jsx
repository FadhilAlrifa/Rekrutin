import { WifiOff, CloudUpload, RefreshCw, Wifi } from 'lucide-react';
import { formatOfflineQueueLabel } from '../../services/offlineSyncService';

export default function OfflineStatusBanner({
  isOffline = false,
  isSimulatedOffline = false,
  pendingCount = 0,
  queueSummary = null,
  isSyncing = false,
  isPosFullWorkspace = false,
  onSyncNow,
  onToggleSimulatedOffline
}) {
  if (!isOffline && pendingCount === 0 && !isSyncing) return null;

  const summaryLabel =
    formatOfflineQueueLabel(queueSummary) || (pendingCount > 0 ? `${pendingCount} antrean` : '');

  return (
    <div
      className={`rounded-2xl border px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 shadow-sm ${
        isPosFullWorkspace ? 'mx-4 mt-3 shrink-0' : ''
      } ${
        isOffline
          ? 'bg-zinc-900 border-zinc-700 text-white'
          : 'bg-[#FFFBEB] border-[#FDE68A] text-[#141414]'
      }`}
    >
      <div className="flex items-center gap-2.5 min-w-0">
        <div
          className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
            isOffline
              ? 'bg-[#F59E0B] text-[#141414]'
              : 'bg-[#141414] text-[#F59E0B]'
          }`}
        >
          {isOffline ? (
            <WifiOff size={15} />
          ) : (
            <CloudUpload size={15} className={isSyncing ? 'animate-pulse' : ''} />
          )}
        </div>

        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-extrabold tracking-tight">
              {isOffline
                ? isSimulatedOffline
                  ? 'Simulasi Mode Offline Aktif'
                  : 'Mode Offline Aktif (Tanpa Internet)'
                : isSyncing
                ? 'Menyinkronkan Data Offline ke Supabase...'
                : 'Ada Data Offline Belum Tersinkron'}
            </span>
            {pendingCount > 0 && summaryLabel && (
              <span
                className={`font-mono text-[10px] font-extrabold px-2 py-0.5 rounded-full border ${
                  isOffline
                    ? 'bg-[#F59E0B]/20 text-[#F59E0B] border-[#F59E0B]/40'
                    : 'bg-[#FEF3C7] text-[#B45309] border-[#FDE68A]'
                }`}
              >
                {summaryLabel} menunggu sinkron
              </span>
            )}
          </div>
          <p
            className={`text-[11px] font-medium truncate ${
              isOffline ? 'text-zinc-300' : 'text-[#52525B]'
            }`}
          >
            {isOffline
              ? 'Kasir POS, cetak struk, & potong stok tetap berjalan normal. Transaksi disimpan di perangkat dan otomatis naik ke Supabase saat online.'
              : `${summaryLabel} belum terkonfirmasi di Supabase. Klik Sinkronkan Sekarang untuk mengirim ulang.`}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 shrink-0">
        {isSimulatedOffline && onToggleSimulatedOffline && (
          <button
            type="button"
            onClick={() => onToggleSimulatedOffline(false)}
            className="px-3.5 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-[11px] font-extrabold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Wifi size={13} />
            <span>Kembali Online &amp; Sinkronkan</span>
          </button>
        )}

        {!isOffline && pendingCount > 0 && onSyncNow && (
          <button
            type="button"
            disabled={isSyncing}
            onClick={onSyncNow}
            className="px-3.5 py-1.5 rounded-xl bg-[#141414] hover:bg-zinc-800 text-[#F59E0B] text-[11px] font-extrabold inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60"
          >
            <RefreshCw size={12} className={isSyncing ? 'animate-spin' : ''} />
            <span>{isSyncing ? 'Menyinkronkan...' : 'Sinkronkan Sekarang'}</span>
          </button>
        )}
      </div>
    </div>
  );
}
