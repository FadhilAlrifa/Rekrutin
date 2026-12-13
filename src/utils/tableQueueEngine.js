export const TABLE_AREAS = ['Indoor', 'Outdoor', 'VIP'];

export const DEFAULT_TABLE_ROOMS = [
  {
    id: 'room-indoor',
    name: 'Indoor',
    subtitle: 'Area utama ber-AC / non-smoking',
    style: 'indoor'
  },
  {
    id: 'room-outdoor',
    name: 'Outdoor',
    subtitle: 'Teras terbuka / area luar',
    style: 'outdoor'
  },
  {
    id: 'room-vip',
    name: 'VIP',
    subtitle: 'Ruang privat & kapasitas besar',
    style: 'vip'
  }
];

export const ROOM_PRESET_SUGGESTIONS = [
  { name: 'Smoking Area', subtitle: 'Area khusus merokok / ventilasi terbuka', style: 'smoking' },
  { name: 'Non-Smoking', subtitle: 'Area bebas asap rokok / ramah keluarga', style: 'indoor' },
  { name: 'Semi-Outdoor', subtitle: 'Area teduh dengan sirkulasi udara alami', style: 'outdoor' },
  { name: 'Rooftop', subtitle: 'Lantai atas terbuka / pemandangan luar', style: 'outdoor' },
  { name: 'Lantai 2', subtitle: 'Area tambahan lantai atas', style: 'indoor' },
  { name: 'Bar / Counter', subtitle: 'Kursi tinggi dekat barista / bar', style: 'smoking' },
  { name: 'Meeting Room', subtitle: 'Ruang rapat privat / kelompok besar', style: 'vip' },
  { name: 'Gazebo / Taman', subtitle: 'Area santai lesehan / taman', style: 'outdoor' }
];

export const TABLE_STATUS_META = {
  available: {
    id: 'available',
    label: 'Tersedia',
    shortLabel: 'Kosong',
    dotClass: 'bg-emerald-500',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    cardBorderClass: 'border-[#E5E5E5] hover:border-zinc-300',
    tileClass: 'bg-emerald-50 border-emerald-400 text-emerald-950 hover:bg-emerald-100/80',
    tileSeatClass: 'bg-emerald-400/70'
  },
  occupied: {
    id: 'occupied',
    label: 'Terisi',
    shortLabel: 'Terisi',
    dotClass: 'bg-[#F59E0B]',
    badgeClass: 'bg-[#FEF3C7] text-[#B45309] border-[#FDE68A]',
    cardBorderClass: 'border-[#F59E0B]',
    tileClass: 'bg-[#FEF3C7] border-[#F59E0B] text-[#141414] hover:bg-[#FDE68A]/70',
    tileSeatClass: 'bg-[#F59E0B]'
  },
  cleaning: {
    id: 'cleaning',
    label: 'Perlu Dibersihkan',
    shortLabel: 'Bersihkan',
    dotClass: 'bg-sky-500',
    badgeClass: 'bg-sky-50 text-sky-700 border-sky-200',
    cardBorderClass: 'border-sky-300',
    tileClass: 'bg-sky-50 border-sky-400 text-sky-950 hover:bg-sky-100/80',
    tileSeatClass: 'bg-sky-400'
  },
  reserved: {
    id: 'reserved',
    label: 'Dipesan',
    shortLabel: 'Dipesan',
    dotClass: 'bg-[#141414]',
    badgeClass: 'bg-[#141414] text-[#F59E0B] border-[#141414]',
    cardBorderClass: 'border-[#141414]',
    tileClass: 'bg-[#141414] border-[#141414] text-white hover:bg-zinc-800',
    tileSeatClass: 'bg-[#F59E0B]'
  }
};

export function createDefaultTables() {
  return [
    { id: 'tbl-1', code: 'M-01', name: 'Meja 01', area: 'Indoor', capacity: 2, status: 'available', guestName: '', partySize: 0, occupiedSince: null, activeOrderId: null, notes: '' },
    { id: 'tbl-2', code: 'M-02', name: 'Meja 02', area: 'Indoor', capacity: 2, status: 'available', guestName: '', partySize: 0, occupiedSince: null, activeOrderId: null, notes: '' },
    { id: 'tbl-3', code: 'M-03', name: 'Meja 03', area: 'Indoor', capacity: 4, status: 'available', guestName: '', partySize: 0, occupiedSince: null, activeOrderId: null, notes: '' },
    { id: 'tbl-4', code: 'M-04', name: 'Meja 04', area: 'Indoor', capacity: 4, status: 'available', guestName: '', partySize: 0, occupiedSince: null, activeOrderId: null, notes: '' },
    { id: 'tbl-5', code: 'M-05', name: 'Meja 05', area: 'Indoor', capacity: 6, status: 'available', guestName: '', partySize: 0, occupiedSince: null, activeOrderId: null, notes: '' },
    { id: 'tbl-6', code: 'M-06', name: 'Meja 06', area: 'Outdoor', capacity: 2, status: 'available', guestName: '', partySize: 0, occupiedSince: null, activeOrderId: null, notes: '' },
    { id: 'tbl-7', code: 'M-07', name: 'Meja 07', area: 'Outdoor', capacity: 4, status: 'available', guestName: '', partySize: 0, occupiedSince: null, activeOrderId: null, notes: '' },
    { id: 'tbl-8', code: 'M-08', name: 'Meja 08', area: 'Outdoor', capacity: 4, status: 'available', guestName: '', partySize: 0, occupiedSince: null, activeOrderId: null, notes: '' },
    { id: 'tbl-9', code: 'VIP-01', name: 'VIP 01', area: 'VIP', capacity: 6, status: 'available', guestName: '', partySize: 0, occupiedSince: null, activeOrderId: null, notes: '' },
    { id: 'tbl-10', code: 'VIP-02', name: 'VIP 02', area: 'VIP', capacity: 8, status: 'available', guestName: '', partySize: 0, occupiedSince: null, activeOrderId: null, notes: '' }
  ];
}

export function createSimulationTablesAndWaitlist() {
  const now = Date.now();
  const baseTables = createDefaultTables();
  const tables = baseTables.map((t) => {
    if (t.id === 'tbl-1') {
      return {
        ...t,
        status: 'occupied',
        guestName: 'Raka & Partner',
        partySize: 2,
        occupiedSince: new Date(now - 34 * 60000).toISOString(),
        notes: 'Dekat jendela'
      };
    }
    if (t.id === 'tbl-3') {
      return {
        ...t,
        status: 'occupied',
        guestName: 'Kel. Pratama',
        partySize: 4,
        occupiedSince: new Date(now - 72 * 60000).toISOString(),
        notes: 'Sudah selesai saji (Pay-First)'
      };
    }
    if (t.id === 'tbl-4') {
      return {
        ...t,
        status: 'cleaning',
        guestName: '',
        partySize: 0,
        occupiedSince: null,
        notes: 'Baru selesai bayar bill'
      };
    }
    if (t.id === 'tbl-9') {
      return {
        ...t,
        status: 'reserved',
        guestName: 'Tim Duluin (Reservasi)',
        partySize: 6,
        occupiedSince: new Date(now - 5 * 60000).toISOString(),
        notes: 'Meeting sore jam 18:00'
      };
    }
    return t;
  });

  const waitlist = [
    {
      id: 'wl-sim-1',
      queueCode: 'A-01',
      guestName: 'Budi Santoso',
      partySize: 4,
      preferredArea: 'Indoor',
      phone: '0812-3400-1122',
      notes: 'Butuh kursi anak (baby chair)',
      status: 'waiting',
      assignedTableId: null,
      assignedTableName: '',
      createdAt: new Date(now - 14 * 60000).toISOString(),
      seatedAt: null
    },
    {
      id: 'wl-sim-2',
      queueCode: 'A-02',
      guestName: 'Nadia Putri',
      partySize: 2,
      preferredArea: 'Outdoor',
      phone: '0856-9910-8833',
      notes: '',
      status: 'waiting',
      assignedTableId: null,
      assignedTableName: '',
      createdAt: new Date(now - 6 * 60000).toISOString(),
      seatedAt: null
    }
  ];

  return { tables, waitlist };
}

function normalizeToken(val) {
  return String(val || '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .replace(/^meja0*/, 'meja')
    .replace(/^m0*/, 'meja')
    .replace(/^vip0*/, 'vip');
}

export function normalizeTableMatch(tableLabel, tables = []) {
  const raw = String(tableLabel || '').trim();
  if (!raw || !Array.isArray(tables) || tables.length === 0) return null;

  // Pisahkan segmen jika label memuat suffix seperti "Meja 01 • Kasir Utama"
  const candidates = [
    raw,
    ...raw
      .split(/[•|,]/)
      .map((s) => s.trim())
      .filter(Boolean)
  ];

  for (const candidate of candidates) {
    const exact = tables.find(
      (t) =>
        String(t.id) === candidate ||
        String(t.name || '').toLowerCase() === candidate.toLowerCase() ||
        String(t.code || '').toLowerCase() === candidate.toLowerCase()
    );
    if (exact) return exact;

    // Match angka murni seperti "1" atau "01" -> "Meja 01"
    if (/^\d+$/.test(candidate)) {
      const num = Number(candidate);
      const byNum = tables.find((t) => {
        const m = String(t.name || '').match(/meja\s*0*(\d+)/i);
        return m && Number(m[1]) === num;
      });
      if (byNum) return byNum;
    }

    const targetTok = normalizeToken(candidate);
    if (targetTok) {
      const byTok = tables.find((t) => {
        const nameTok = normalizeToken(t.name);
        const codeTok = normalizeToken(t.code);
        return nameTok === targetTok || codeTok === targetTok;
      });
      if (byTok) return byTok;
    }
  }

  // Fallback ekstraksi pola "Meja 1", "M-01", "VIP 02" di dalam string bebas
  const vipMatch = raw.match(/\bvip[\s-]*0*(\d+)\b/i);
  if (vipMatch) {
    const num = Number(vipMatch[1]);
    const foundVip = tables.find((t) => {
      const m = String(t.name || t.code || '').match(/vip[\s-]*0*(\d+)/i);
      return m && Number(m[1]) === num;
    });
    if (foundVip) return foundVip;
  }

  const mejaMatch = raw.match(/\b(?:meja|m)[\s-]*0*(\d+)\b/i);
  if (mejaMatch) {
    const num = Number(mejaMatch[1]);
    const foundMeja = tables.find((t) => {
      const m = String(t.name || t.code || '').match(/(?:meja|m)[\s-]*0*(\d+)/i);
      return m && Number(m[1]) === num;
    });
    if (foundMeja) return foundMeja;
  }

  return null;
}

export function getElapsedMinutes(isoTimestamp, nowMs = Date.now()) {
  if (!isoTimestamp) return 0;
  const t = new Date(isoTimestamp).getTime();
  if (Number.isNaN(t)) return 0;
  return Math.max(0, Math.floor((nowMs - t) / 60000));
}

export function formatDurationBadge(minutes) {
  const m = Math.max(0, Number(minutes) || 0);
  if (m < 1) return 'Baru masuk';
  if (m < 60) return `${m} mnt`;
  const h = Math.floor(m / 60);
  const rem = m % 60;
  return rem > 0 ? `${h}j ${rem}m` : `${h} jam`;
}

export function isTableOverstay(table, linkedOrder = null, thresholdMinutes = 60, nowMs = Date.now()) {
  if (!table || table.status !== 'occupied' || !table.occupiedSince) return false;
  const elapsed = getElapsedMinutes(table.occupiedSince, nowMs);
  if (elapsed < thresholdMinutes) return false;

  // Di mode Pay-Later yang belum lunas, masih wajar makan; pengingat terutama berguna saat sudah lunas/selesai saji atau duduk lama
  if (linkedOrder) {
    if (linkedOrder.paymentStatus === 'paid' && linkedOrder.kitchenStatus === 'served') {
      return true;
    }
    return elapsed >= thresholdMinutes + 30;
  }
  return true;
}

export function findBestMatchingWaitlist(table, waitlist = []) {
  if (!table || !Array.isArray(waitlist)) return null;
  const waiting = waitlist.filter(
    (w) => w.status === 'waiting' && Number(w.partySize || 1) <= Number(table.capacity || 2)
  );
  if (waiting.length === 0) return null;

  const sorted = [...waiting].sort((a, b) => {
    const aAreaMatch =
      !a.preferredArea || a.preferredArea === 'Bebas' || a.preferredArea === table.area ? 1 : 0;
    const bAreaMatch =
      !b.preferredArea || b.preferredArea === 'Bebas' || b.preferredArea === table.area ? 1 : 0;
    if (aAreaMatch !== bAreaMatch) return bAreaMatch - aAreaMatch;
    return new Date(a.createdAt || 0).getTime() - new Date(b.createdAt || 0).getTime();
  });

  return sorted[0] || null;
}

export function findRecommendedTablesForGuest(guest, tables = []) {
  if (!guest || !Array.isArray(tables)) return [];
  const party = Math.max(1, Number(guest.partySize || 1));
  const areaPref = guest.preferredArea || 'Bebas';

  return tables
    .filter((t) => t.status === 'available' && Number(t.capacity || 2) >= party)
    .sort((a, b) => {
      const aMatch = areaPref === 'Bebas' || a.area === areaPref ? 1 : 0;
      const bMatch = areaPref === 'Bebas' || b.area === areaPref ? 1 : 0;
      if (aMatch !== bMatch) return bMatch - aMatch;
      // Kapasitas terkecil yang cukup dulu (best-fit agar meja besar tidak terbuang)
      if (Number(a.capacity) !== Number(b.capacity)) {
        return Number(a.capacity) - Number(b.capacity);
      }
      return String(a.code || a.name).localeCompare(String(b.code || b.name));
    });
}

export function getNextQueueCode(waitlist = []) {
  let maxNum = 0;
  (waitlist || []).forEach((item) => {
    const m = String(item.queueCode || '').match(/(\d+)/);
    if (m) maxNum = Math.max(maxNum, Number(m[1]));
  });
  return `A-${String(maxNum + 1).padStart(2, '0')}`;
}

export function getNextTableNumber(tables = [], area = 'Indoor') {
  const cleanArea = String(area || 'Indoor').trim();
  const lower = cleanArea.toLowerCase();
  const isVip = lower === 'vip' || lower.includes('vip');
  const isSmoking = lower.includes('smok');
  const isRooftop = lower.includes('roof');
  const isBar = lower.includes('bar') || lower.includes('counter');

  let prefix = 'Meja';
  let codePrefix = 'M-';
  let matcher = /^meja\s*0*(\d+)/i;

  if (isVip) {
    prefix = 'VIP';
    codePrefix = 'VIP-';
    matcher = /^vip\s*0*(\d+)/i;
  } else if (isSmoking) {
    prefix = 'SMK';
    codePrefix = 'SMK-';
    matcher = /^smk\s*0*(\d+)/i;
  } else if (isRooftop) {
    prefix = 'RT';
    codePrefix = 'RT-';
    matcher = /^rt\s*0*(\d+)/i;
  } else if (isBar) {
    prefix = 'BAR';
    codePrefix = 'BAR-';
    matcher = /^bar\s*0*(\d+)/i;
  }

  let maxNum = 0;
  (tables || []).forEach((t) => {
    const m = String(t.name || '').match(matcher);
    if (m) maxNum = Math.max(maxNum, Number(m[1]));
  });
  const next = String(maxNum + 1).padStart(2, '0');
  return {
    name: `${prefix} ${next}`,
    code: `${codePrefix}${next}`
  };
}

const TABLES_STORAGE_PREFIX = 'stocko_tables_layout_v1';
const WAITLIST_STORAGE_PREFIX = 'stocko_table_waitlist_v1';
const ROOMS_STORAGE_PREFIX = 'stocko_table_rooms_v1';

export function mergeTableRoomsWithTables(rooms = [], tables = []) {
  const base = Array.isArray(rooms) && rooms.length > 0 ? rooms : DEFAULT_TABLE_ROOMS;
  const result = [];
  const seen = new Set();

  base.forEach((r) => {
    const name = String(r?.name || r || '').trim();
    if (!name) return;
    const key = name.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    result.push({
      id: r?.id || `room-${key.replace(/[^a-z0-9]+/g, '-')}`,
      name,
      subtitle: r?.subtitle || '',
      style: r?.style || (key === 'vip' ? 'vip' : key === 'outdoor' ? 'outdoor' : 'indoor')
    });
  });

  (tables || []).forEach((t) => {
    const name = String(t?.area || '').trim();
    if (!name) return;
    const key = name.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    result.push({
      id: `room-${key.replace(/[^a-z0-9]+/g, '-')}`,
      name,
      subtitle: `Area ${name}`,
      style: key.includes('vip') ? 'vip' : key.includes('out') ? 'outdoor' : key.includes('smok') ? 'smoking' : 'indoor'
    });
  });

  return result.length > 0 ? result : [...DEFAULT_TABLE_ROOMS];
}

export function loadWorkspaceTableRooms(companyId, tables = []) {
  try {
    const key = companyId ? `${ROOMS_STORAGE_PREFIX}:${companyId}` : ROOMS_STORAGE_PREFIX;
    const raw = window.localStorage.getItem(key);
    if (!raw) return mergeTableRoomsWithTables(DEFAULT_TABLE_ROOMS, tables);
    const parsed = JSON.parse(raw);
    return mergeTableRoomsWithTables(Array.isArray(parsed) ? parsed : DEFAULT_TABLE_ROOMS, tables);
  } catch {
    return mergeTableRoomsWithTables(DEFAULT_TABLE_ROOMS, tables);
  }
}

export function saveWorkspaceTableRooms(companyId, rooms) {
  try {
    const key = companyId ? `${ROOMS_STORAGE_PREFIX}:${companyId}` : ROOMS_STORAGE_PREFIX;
    const safeRooms = Array.isArray(rooms) && rooms.length > 0 ? rooms : DEFAULT_TABLE_ROOMS;
    window.localStorage.setItem(key, JSON.stringify(safeRooms));
  } catch {
    // Abaikan jika storage dibatasi
  }
}

export function loadWorkspaceTables(companyId) {
  try {
    const key = companyId ? `${TABLES_STORAGE_PREFIX}:${companyId}` : TABLES_STORAGE_PREFIX;
    const raw = window.localStorage.getItem(key);
    if (!raw) return createDefaultTables();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : createDefaultTables();
  } catch {
    return createDefaultTables();
  }
}

export function saveWorkspaceTables(companyId, tables) {
  try {
    const key = companyId ? `${TABLES_STORAGE_PREFIX}:${companyId}` : TABLES_STORAGE_PREFIX;
    window.localStorage.setItem(key, JSON.stringify(Array.isArray(tables) ? tables : []));
  } catch {
    // Abaikan jika storage dibatasi
  }
}

export function loadWorkspaceWaitlist(companyId) {
  try {
    const key = companyId ? `${WAITLIST_STORAGE_PREFIX}:${companyId}` : WAITLIST_STORAGE_PREFIX;
    const raw = window.localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveWorkspaceWaitlist(companyId, waitlist) {
  try {
    const key = companyId ? `${WAITLIST_STORAGE_PREFIX}:${companyId}` : WAITLIST_STORAGE_PREFIX;
    window.localStorage.setItem(key, JSON.stringify(Array.isArray(waitlist) ? waitlist : []));
  } catch {
    // Abaikan jika storage dibatasi
  }
}
