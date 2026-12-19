import * as XLSX from 'xlsx';
import { isEffectiveOffline } from './offlineSyncService';
import { summarizeIngredientBatches } from '../utils/fefoBatchEngine';

export const AI_STOCK_CATEGORIES_FNB = [
  'Bahan Minuman',
  'Bahan Makanan',
  'Bumbu & Saus',
  'Kemasan',
  'Lainnya'
];

export const AI_STOCK_CATEGORIES_RETAIL = [
  'Produk Ritel',
  'Bahan Minuman',
  'Bahan Makanan',
  'Kemasan',
  'Lainnya'
];

export const AI_STOCK_UNITS = [
  'kg',
  'gram',
  'liter',
  'ml',
  'pcs',
  'pack',
  'botol',
  'kaleng',
  'bungkus',
  'dus'
];

export const SAMPLE_SUPPLIER_NOTE_FNB = `Nota Belanja Supplier Makmur Makassar
Susu Segar UHT 10 liter @22.000 exp 2027-02-15
Biji Kopi Arabika 3 kg @180.000 exp 2027-08-20
Gula Aren Cair 5 liter total Rp135.000 exp 2027-05-10
Bubuk Matcha 1.5 kg @165.000 exp 2027-06-30
Sirup Vanilla Premium 4 botol @48.000 exp 2027-09-01`;

export const SAMPLE_SUPPLIER_NOTE_RETAIL = `Nota Distributor Ritel Sulsel
Air Mineral 600ml 24 botol @3.200 exp 2027-10-01
Mie Instan Goreng 40 bungkus @2.800 exp 2027-04-15
Kopi Kemasan Kaleng 12 kaleng @7.500 exp 2027-07-20
Roti Tawar Gandum 10 pack @13.500 exp 2026-12-28`;

export function normalizeUnit(rawUnit, fallback = 'pcs') {
  const clean = String(rawUnit || '')
    .toLowerCase()
    .replace(/[^a-z]/g, '')
    .trim();

  if (!clean) return fallback;
  if (['kg', 'kilo', 'kilogram', 'kgs'].includes(clean)) return 'kg';
  if (['g', 'gr', 'gram', 'grams', 'grm'].includes(clean)) return 'gram';
  if (['l', 'lt', 'ltr', 'liter', 'litre', 'liters'].includes(clean)) return 'liter';
  if (['ml', 'mililiter', 'milliliter', 'cc'].includes(clean)) return 'ml';
  if (['pcs', 'pc', 'bh', 'buah', 'biji', 'unit', 'cup', 'gelas', 'porsi', 'butir', 'lembar'].includes(clean)) {
    return 'pcs';
  }
  if (['pack', 'pak', 'pck', 'kantong', 'sachet', 'box', 'kotak', 'ball', 'bal'].includes(clean)) {
    return 'pack';
  }
  if (['btl', 'botol', 'bottle'].includes(clean)) return 'botol';
  if (['klg', 'kaleng', 'can', 'tin'].includes(clean)) return 'kaleng';
  if (['bks', 'bungkus', 'pouch'].includes(clean)) return 'bungkus';
  if (['dus', 'kardus', 'ctn', 'karton', 'carton'].includes(clean)) return 'dus';

  return AI_STOCK_UNITS.includes(clean) ? clean : fallback;
}

export function inferStockCategory(itemName = '', businessType = 'fnb') {
  const n = String(itemName || '').toLowerCase();
  if (businessType === 'retail') return 'Produk Ritel';
  if (/(cup|gelas|sedotan|straw|lid|tutup|plastik|kantong|paper|box|dus|kemasan|botol kosong|packaging)/.test(n)) {
    return 'Kemasan';
  }
  if (/(garam|gula pasir|kecap|saus|saos|sambal|lada|merica|bumbu|rempah|kaldu|minyak goreng|mentega|margarin|cuka|mayo)/.test(n)) {
    return 'Bumbu & Saus';
  }
  if (/(susu|milk|kopi|espresso|arabika|robusta|matcha|teh|tea|sirup|syrup|gula aren|coklat|cocoa|krimer|creamer|soda|air mineral|boba|jelly|oat|almond|taro|vanilla|caramel)/.test(n)) {
    return 'Bahan Minuman';
  }
  if (/(ayam|daging|sapi|ikan|udang|telur|tepung|beras|roti|croissant|keju|butter|sayur|buah|kentang|mie|pasta|sosis|nugget|bakso|tahu|tempe|bawang)/.test(n)) {
    return 'Bahan Makanan';
  }
  return 'Bahan Minuman';
}

export function normalizeIndonesianNumber(rawVal) {
  if (typeof rawVal === 'number' && Number.isFinite(rawVal)) return rawVal;
  let str = String(rawVal || '').trim().toLowerCase();
  if (!str) return 0;

  let multiplier = 1;
  if (/(jt|juta)\b/.test(str)) {
    multiplier = 1000000;
    str = str.replace(/(jt|juta)/g, '');
  } else if (/(rb|ribu|k)\b/.test(str)) {
    multiplier = 1000;
    str = str.replace(/(rb|ribu|k)/g, '');
  }

  str = str.replace(/rp\.?/gi, '').replace(/\s+/g, '').replace(/[^0-9.,-]/g, '');
  if (!str) return 0;

  // Format Indonesia: 185.000 atau 1.250.000 (titik sebagai pemisah ribuan)
  if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(str)) {
    str = str.replace(/\./g, '').replace(',', '.');
  } else if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(str)) {
    str = str.replace(/,/g, '');
  } else if (str.includes(',') && !str.includes('.')) {
    const parts = str.split(',');
    if (parts[1] && parts[1].length === 3 && parts[0].length <= 3) {
      str = parts.join('');
    } else {
      str = str.replace(',', '.');
    }
  }

  const parsed = Number(str);
  return Number.isFinite(parsed) ? parsed * multiplier : 0;
}

const MONTH_MAP = {
  jan: '01', januari: '01', january: '01',
  feb: '02', februari: '02', february: '02',
  mar: '03', maret: '03', march: '03',
  apr: '04', april: '04',
  mei: '05', may: '05',
  jun: '06', juni: '06', june: '06',
  jul: '07', juli: '07', july: '07',
  agu: '08', ags: '08', agustus: '08', aug: '08', august: '08',
  sep: '09', sept: '09', september: '09',
  okt: '10', oktober: '10', oct: '10', october: '10',
  nov: '11', november: '11',
  des: '12', desember: '12', dec: '12', december: '12'
};

export function normalizeDateString(rawVal) {
  if (!rawVal) return '';
  // Serial date dari Excel (misal 46400)
  if (typeof rawVal === 'number' && rawVal > 20000 && rawVal < 80000) {
    const excelEpoch = new Date(Date.UTC(1899, 11, 30));
    const dt = new Date(excelEpoch.getTime() + rawVal * 86400000);
    if (!Number.isNaN(dt.getTime())) {
      return dt.toISOString().slice(0, 10);
    }
  }

  const str = String(rawVal).trim();
  if (!str) return '';

  // YYYY-MM-DD
  const isoMatch = str.match(/(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (isoMatch) {
    const [, y, m, d] = isoMatch;
    return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  }

  // DD/MM/YYYY atau DD-MM-YYYY
  const dmyMatch = str.match(/(\d{1,2})[-/](\d{1,2})[-/](\d{2,4})/);
  if (dmyMatch) {
    let [, d, m, y] = dmyMatch;
    if (y.length === 2) y = `20${y}`;
    if (Number(m) >= 1 && Number(m) <= 12 && Number(d) >= 1 && Number(d) <= 31) {
      return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    }
  }

  // "15 Jan 2027" atau "15 Januari 2027"
  const textMatch = str.toLowerCase().match(/(\d{1,2})\s+([a-z]+)\s+(\d{4})/);
  if (textMatch) {
    const [, d, mon, y] = textMatch;
    const mm = MONTH_MAP[mon];
    if (mm) {
      return `${y}-${mm}-${String(d).padStart(2, '0')}`;
    }
  }

  return '';
}

function cleanDisplayName(raw = '') {
  return String(raw || '')
    .split(' | ')[0]
    .replace(/^[\d.\-*•]+\s+/, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Parser Spreadsheet Lokal (.xlsx, .xls, .csv) — 100% lokal, gratis & instan.
 */
export async function parseSpreadsheetFileLocally(file, businessType = 'fnb') {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array' });
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) {
    return { items: [], supplierNote: '' };
  }
  const sheet = workbook.Sheets[firstSheetName];
  const rows = XLSX.utils.sheet_to_json(sheet, { defval: '' });
  if (!Array.isArray(rows) || rows.length === 0) {
    return { items: [], supplierNote: '' };
  }

  const pickField = (row, patterns) => {
    const keys = Object.keys(row);
    for (const pat of patterns) {
      const found = keys.find((k) => pat.test(String(k).toLowerCase().trim()));
      if (found !== undefined && row[found] !== '' && row[found] !== null && row[found] !== undefined) {
        return row[found];
      }
    }
    return '';
  };

  const items = [];
  rows.forEach((row) => {
    const rawName = pickField(row, [
      /^(nama|nama.?barang|nama.?bahan|nama.?produk|barang|bahan|item|produk|deskripsi|menu)/
    ]);
    const name = cleanDisplayName(rawName);
    if (!name || /^(total|subtotal|grand\s*total|pajak|ongkir|diskon)$/i.test(name)) {
      return;
    }

    const rawQty = pickField(row, [/^(qty|jumlah|jml|stok.?masuk|masuk|berat|volume|kuantitas|banyak)/]);
    const rawUnit = pickField(row, [/^(satuan|unit|uom|ukuran)/]);
    const rawCategory = pickField(row, [/^(kategori|category|jenis|grup|kelompok)/]);
    const rawUnitPrice = pickField(row, [
      /^(harga.?satuan|harga.?beli|harga.?unit|unit.?price|price|harga|modal|hpp)/
    ]);
    const rawTotalPrice = pickField(row, [/^(total|subtotal|jumlah.?harga|nilai)/]);
    const rawExpiry = pickField(row, [/^(exp|expired|expiry|kedaluwarsa|kadaluarsa|tgl.?exp|tanggal.?exp)/]);
    const rawMinLimit = pickField(row, [/^(min|min.?limit|batas.?min|buffer|stok.?min)/]);

    // Tangani kasus qty mengandung satuan seperti "10 liter"
    let qty = normalizeIndonesianNumber(rawQty);
    let unit = normalizeUnit(rawUnit, '');
    if (!unit && typeof rawQty === 'string') {
      const unitInQty = rawQty.match(/[a-zA-Z]+/);
      if (unitInQty) unit = normalizeUnit(unitInQty[0], '');
    }
    if (!qty || qty <= 0) qty = 1;
    if (!unit) unit = businessType === 'retail' ? 'pcs' : 'kg';

    let unitPrice = Math.round(normalizeIndonesianNumber(rawUnitPrice));
    const totalPrice = Math.round(normalizeIndonesianNumber(rawTotalPrice));
    if (unitPrice <= 0 && totalPrice > 0 && qty > 0) {
      unitPrice = Math.round(totalPrice / qty);
    }

    const validCategories =
      businessType === 'retail' ? AI_STOCK_CATEGORIES_RETAIL : AI_STOCK_CATEGORIES_FNB;
    const rawCatText = String(rawCategory || '').trim();
    const matchedCat =
      validCategories.find((c) => c.toLowerCase() === rawCatText.toLowerCase()) ||
      inferStockCategory(name, businessType);

    items.push({
      name,
      category: matchedCat,
      qty: Number(qty.toFixed(3)),
      unit,
      unitPrice: Math.max(0, unitPrice),
      expiryDate: normalizeDateString(rawExpiry),
      minLimit: normalizeIndonesianNumber(rawMinLimit) > 0 ? normalizeIndonesianNumber(rawMinLimit) : 5,
      notes: `Import ${file.name}`
    });
  });

  return {
    items,
    supplierNote: `Spreadsheet: ${file.name}`
  };
}

/**
 * Parser Teks Bebas / Chat WhatsApp Lokal — fallback cepat saat offline / simulasi / tanpa API Key.
 */
export function parseFreeTextLocally(rawText = '', businessType = 'fnb') {
  const lines = String(rawText || '')
    .split(/\r?\n|;/)
    .map((l) => l.trim())
    .filter((l) => l.length >= 3);

  const items = [];
  const unitTokenRegex =
    /\b(\d+(?:[.,]\d+)?)\s*(kg|kilo|kilogram|gram|gr|g|liter|ltr|lt|l|ml|pcs|pc|bh|buah|biji|pack|pak|botol|btl|kaleng|klg|bungkus|bks|dus|kardus|cup|unit)\b/i;

  for (const originalLine of lines) {
    if (
      /^(nota|invoice|faktur|supplier|distributor|tanggal|tgl|total\b|grand\s*total|subtotal|ongkir|ongkos\s*kirim|biaya\s*kirim|pajak|ppn|diskon|potongan|kembalian|pembayaran|tunai|transfer|rekening|bca|mandiri|bri|bni|terima\s*kasih|makasih|thanks|halo|hai|selamat|assalam)/i.test(
        originalLine
      )
    ) {
      continue;
    }

    let working = originalLine;

    // 1. Ekstrak tanggal expired
    let expiryDate = '';
    const expMatch = working.match(
      /(?:exp(?:ired)?|kadaluarsa|kedaluwarsa|ed)\s*[:=]?\s*(\d{4}[-/]\d{1,2}[-/]\d{1,2}|\d{1,2}[-/]\d{1,2}[-/]\d{2,4}|\d{1,2}\s+[a-zA-Z]+\s+\d{4})/i
    );
    if (expMatch) {
      expiryDate = normalizeDateString(expMatch[1]);
      working = working.replace(expMatch[0], ' ');
    }

    // 2. Ekstrak qty & satuan lebih dulu agar angka qty tidak tertukar angka harga
    let qty = 0;
    let unit = '';
    const qtyUnitMatch = working.match(unitTokenRegex);
    if (qtyUnitMatch) {
      qty = normalizeIndonesianNumber(qtyUnitMatch[1]);
      unit = normalizeUnit(qtyUnitMatch[2], 'pcs');
      working = working.replace(qtyUnitMatch[0], ' ');
    }

    // 3. Ekstrak harga (dukung "total Rp90.000", "harga 176rb total", "@185.000", "45rb/btl", "Rp 28rb")
    let unitPrice = 0;
    let isTotalPrice = false;

    const totalBeforeMatch = working.match(
      /(?:total|subtotal|=)\s*(?:rp\.?\s*)?(\d+(?:[.,]\d+)*(?:\s*(?:rb|ribu|k|jt|juta))?)/i
    );
    const totalAfterMatch = working.match(
      /(?:harga\s*[:=]?\s*|rp\.?\s*)?(\d+(?:[.,]\d+)*(?:\s*(?:rb|ribu|k|jt|juta))?)\s*(?:total|subtotal)\b/i
    );
    const perUnitSlashMatch = working.match(
      /(?:@|harga\s*[:=]?\s*|rp\.?\s*)?(\d+(?:[.,]\d+)*(?:\s*(?:rb|ribu|k|jt|juta))?)\s*\/\s*[a-zA-Z]+/i
    );
    const atPriceMatch = working.match(
      /(?:@|harga\s*[:=]?\s*|rp\.?\s*)(\d+(?:[.,]\d+)*(?:\s*(?:rb|ribu|k|jt|juta))?)/i
    );
    const bareSuffixPriceMatch = working.match(/\b(\d+(?:[.,]\d+)*\s*(?:rb|ribu|k|jt|juta))\b/i);

    if (totalBeforeMatch) {
      unitPrice = Math.round(normalizeIndonesianNumber(totalBeforeMatch[1]));
      isTotalPrice = true;
      working = working.replace(totalBeforeMatch[0], ' ');
    } else if (totalAfterMatch) {
      unitPrice = Math.round(normalizeIndonesianNumber(totalAfterMatch[1]));
      isTotalPrice = true;
      working = working.replace(totalAfterMatch[0], ' ');
    } else if (perUnitSlashMatch) {
      unitPrice = Math.round(normalizeIndonesianNumber(perUnitSlashMatch[1]));
      working = working.replace(perUnitSlashMatch[0], ' ');
    } else if (atPriceMatch) {
      unitPrice = Math.round(normalizeIndonesianNumber(atPriceMatch[1]));
      working = working.replace(atPriceMatch[0], ' ');
    } else if (bareSuffixPriceMatch) {
      unitPrice = Math.round(normalizeIndonesianNumber(bareSuffixPriceMatch[1]));
      working = working.replace(bareSuffixPriceMatch[0], ' ');
    }

    if (isTotalPrice && qty > 0 && unitPrice > 0) {
      unitPrice = Math.round(unitPrice / qty);
    }

    // Abaikan baris non-barang yang tidak punya qty/satuan maupun harga yang jelas
    if (!qtyUnitMatch && unitPrice <= 0) {
      continue;
    }

    // 4. Bersihkan nama bahan
    const cleanedName = cleanDisplayName(
      working
        .replace(/[-–—|,:()]+/g, ' ')
        .replace(/\b(total|harga|satuan|per|masuk|restock|stok)\b/gi, ' ')
        .replace(/\s+/g, ' ')
        .trim()
    );

    if (!cleanedName || cleanedName.length < 2) continue;
    if (!qty || qty <= 0) qty = 1;
    if (!unit) unit = businessType === 'retail' ? 'pcs' : 'kg';

    items.push({
      name: cleanedName,
      category: inferStockCategory(cleanedName, businessType),
      qty: Number(qty.toFixed(3)),
      unit,
      unitPrice: Math.max(0, unitPrice),
      expiryDate,
      minLimit: 5,
      notes: 'Smart Parser Lokal'
    });
  }

  return {
    items,
    supplierNote: 'Catatan teks supplier'
  };
}

/**
 * Kompres foto struk sebelum dikirim ke API agar cepat & ringan.
 */
async function compressImageFileToBase64(file, maxDimension = 1024, quality = 0.78) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Format gambar tidak dapat dibaca browser.'));
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDimension || height > maxDimension) {
          const ratio = Math.min(maxDimension / width, maxDimension / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        const base64 = dataUrl.split(',')[1] || '';
        resolve({ base64, mimeType: 'image/jpeg' });
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

async function readBinaryFileAsBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca file.'));
    reader.onload = () => {
      const result = String(reader.result || '');
      const base64 = result.includes(',') ? result.split(',')[1] : result;
      resolve(base64);
    };
    reader.readAsDataURL(file);
  });
}

/**
 * Cocokkan daftar hasil baca AI/Parser dengan stok gudang yang sudah ada (Pro maupun Enterprise).
 */
export function matchParsedItemsWithInventory(
  rawItems = [],
  existingInventory = [],
  { businessType = 'fnb', mode = 'inventory' } = {}
) {
  const normalizedCatalog = (existingInventory || []).map((entry) => {
    const rawName = mode === 'warehouse' ? entry.itemName : entry.name;
    const parts = String(rawName || '').split(' | ');
    const baseName = (parts[0] || '').trim();
    const category =
      (parts[1] || '').trim() || inferStockCategory(baseName, businessType);
    const batchSummary =
      mode === 'inventory'
        ? summarizeIngredientBatches(entry)
        : {
            expiredBatchCount: Array.isArray(entry.batches)
              ? entry.batches.filter(
                  (b) =>
                    Number(b.qty) > 0 &&
                    b.expiryDate &&
                    String(b.expiryDate).slice(0, 10) < new Date().toISOString().slice(0, 10)
                ).length
              : 0,
            expiredStock: 0
          };
    return {
      id: mode === 'warehouse' ? entry.itemId : entry.id,
      rowId: entry.id,
      baseName,
      lower: baseName.toLowerCase(),
      category,
      unit: entry.unit || 'pcs',
      minLimit: Number(entry.minLimit ?? 5),
      currentPrice: Number(
        mode === 'warehouse'
          ? entry.unitCost ?? 0
          : entry.currentMarketPrice ?? entry.unitPrice ?? 0
      ),
      expiredBatchCount: batchSummary.expiredBatchCount || 0,
      expiredStock: batchSummary.expiredStock || 0,
      raw: entry
    };
  });

  const tokenize = (str) =>
    String(str || '')
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 2);

  const findBestMatch = (itemName) => {
    const q = cleanDisplayName(itemName).toLowerCase();
    if (!q) return null;
    // 1. Persis sama
    const exact = normalizedCatalog.find((c) => c.lower === q);
    if (exact) return exact;
    // 2. Salah satu mengandung yang lain (minimal 4 karakter)
    if (q.length >= 4) {
      const partial = normalizedCatalog.find(
        (c) => c.lower.includes(q) || (c.lower.length >= 4 && q.includes(c.lower))
      );
      if (partial) return partial;
    }
    // 3. Pencocokan kata (misal "susu uht" -> "Susu Segar UHT")
    const qTokens = tokenize(q);
    if (qTokens.length >= 2) {
      const tokenMatch = normalizedCatalog.find((c) => {
        const cTokens = tokenize(c.lower);
        return (
          qTokens.every((t) => cTokens.includes(t)) ||
          (cTokens.length >= 2 && cTokens.every((t) => qTokens.includes(t)))
        );
      });
      if (tokenMatch) return tokenMatch;
    }
    return null;
  };

  return (rawItems || [])
    .filter((it) => it && cleanDisplayName(it.name))
    .map((it, idx) => {
      const name = cleanDisplayName(it.name);
      const matched = findBestMatch(name);
      const normalizedUnit = normalizeUnit(
        it.unit,
        matched?.unit || (businessType === 'retail' ? 'pcs' : 'kg')
      );
      const qty = Math.max(0.001, Number(normalizeIndonesianNumber(it.qty)) || 1);
      const unitPrice = Math.max(
        0,
        Math.round(normalizeIndonesianNumber(it.unitPrice)) || (matched?.currentPrice || 0)
      );
      const unitMismatch = Boolean(
        matched && matched.unit && matched.unit.toLowerCase() !== normalizedUnit.toLowerCase()
      );

      return {
        rowKey: `AIROW-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
        selected: true,
        name: matched ? matched.baseName : name,
        originalName: name,
        category: matched?.category || it.category || inferStockCategory(name, businessType),
        qty: Number(qty.toFixed(3)),
        unit: matched ? matched.unit : normalizedUnit,
        detectedUnit: normalizedUnit,
        unitMismatch,
        unitPrice,
        expiryDate: normalizeDateString(it.expiryDate),
        minLimit: matched ? matched.minLimit : Number(it.minLimit || 5),
        notes: String(it.notes || ''),
        matchType: matched ? 'existing' : 'new',
        matchedItemId: matched ? matched.id : null,
        matchedRaw: matched ? matched.raw : null,
        expiredBatchCount: matched?.expiredBatchCount || 0,
        expiredStock: matched?.expiredStock || 0,
        disposeExpiredOnRestock: false
      };
    });
}

/**
 * Entry point utama Hybrid AI Stocker:
 * - Excel (.xlsx/.xls) & CSV (.csv): 100% Smart Parser Lokal (instan, unlimited, Rp0)
 * - Foto Struk (.jpg/.png/.webp) & PDF (.pdf): Gemini API (/api/ai-stock-in)
 * - Teks bebas / Chat WA: Gemini API jika online & tersedia, otomatis fallback ke Smart Parser Lokal
 */
export async function analyzeStockInInput({
  file = null,
  text = '',
  existingInventory = [],
  businessType = 'fnb',
  mode = 'inventory',
  forceLocal = false
} = {}) {
  const existingSummary = (existingInventory || []).map((entry) => {
    const rawName = mode === 'warehouse' ? entry.itemName : entry.name;
    const parts = String(rawName || '').split(' | ');
    return {
      name: (parts[0] || '').trim(),
      category: (parts[1] || '').trim() || inferStockCategory(parts[0], businessType),
      unit: entry.unit || 'pcs'
    };
  });

  // Jalur 1: File Excel / CSV -> selalu lokal (instan & hemat kuota API!)
  if (file) {
    const lowerName = String(file.name || '').toLowerCase();
    const isSpreadsheet =
      lowerName.endsWith('.xlsx') ||
      lowerName.endsWith('.xls') ||
      lowerName.endsWith('.csv') ||
      file.type.includes('spreadsheet') ||
      file.type.includes('excel') ||
      file.type === 'text/csv';

    if (isSpreadsheet) {
      const parsed = await parseSpreadsheetFileLocally(file, businessType);
      const matched = matchParsedItemsWithInventory(parsed.items, existingInventory, {
        businessType,
        mode
      });
      return {
        ok: true,
        engine: 'local_spreadsheet',
        engineLabel: 'Smart Parser Excel/CSV (Lokal • Tanpa Kuota API)',
        supplierNote: parsed.supplierNote,
        items: matched,
        warning:
          matched.length === 0
            ? 'Tidak ada baris barang yang terbaca. Pastikan file memiliki kolom Nama Barang & Jumlah.'
            : ''
      };
    }

    // File Gambar atau PDF -> Gemini Multimodal API
    const isImage = file.type.startsWith('image/') || /\.(jpg|jpeg|png|webp)$/i.test(lowerName);
    const isPdf = file.type === 'application/pdf' || lowerName.endsWith('.pdf');

    if (!isImage && !isPdf) {
      return {
        ok: false,
        error: 'Format file belum didukung. Gunakan .xlsx, .xls, .csv, .pdf, atau foto .jpg/.png/.webp.'
      };
    }

    if (isEffectiveOffline()) {
      return {
        ok: false,
        error:
          'Mode Offline aktif: pemindaian Foto/PDF membutuhkan koneksi internet ke Gemini AI. Untuk mode offline, gunakan file Excel/CSV atau tempel teks nota.'
      };
    }

    let fileBase64;
    let mimeType = file.type || (isPdf ? 'application/pdf' : 'image/jpeg');
    if (isImage) {
      const compressed = await compressImageFileToBase64(file);
      fileBase64 = compressed.base64;
      mimeType = compressed.mimeType;
    } else {
      fileBase64 = await readBinaryFileAsBase64(file);
    }

    let resp;
    try {
      resp = await fetch('/api/ai-stock-in', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal:
          typeof AbortSignal !== 'undefined' && AbortSignal.timeout
            ? AbortSignal.timeout(45000)
            : undefined,
        body: JSON.stringify({
          fileBase64,
          mimeType,
          fileName: file.name,
          text: text.trim(),
          existingItems: existingSummary,
          businessType
        })
      });
    } catch (fetchErr) {
      const isTimeout =
        fetchErr?.name === 'TimeoutError' ||
        String(fetchErr?.message || '').toLowerCase().includes('timed out');
      return {
        ok: false,
        code: isTimeout ? 'TIMEOUT' : 'NETWORK_ERROR',
        error: isTimeout
          ? 'Koneksi ke Gemini AI sedang lambat/sibuk (timeout). Silakan klik "Analisa dengan AI" sekali lagi.'
          : fetchErr?.message || 'Gagal terhubung ke server AI lokal.'
      };
    }

    const data = await resp.json().catch(() => ({}));
    if (!resp.ok || !data?.ok) {
      return {
        ok: false,
        code: data?.code || 'AI_ERROR',
        error:
          data?.code === 'MISSING_API_KEY'
            ? 'GEMINI_API_KEY belum dipasang di file .env.local. Tambahkan GEMINI_API_KEY dari Google AI Studio (gratis) lalu restart npm run dev untuk memindai foto struk/PDF — atau gunakan upload Excel/CSV & tempel teks yang langsung jalan lokal.'
            : data?.error || 'Gagal membaca dokumen dengan Gemini AI.'
      };
    }

    const matched = matchParsedItemsWithInventory(data.items || [], existingInventory, {
      businessType,
      mode
    });
    return {
      ok: true,
      engine: 'gemini',
      engineLabel: `Gemini AI (${data.model || 'Multimodal'})`,
      supplierNote: data.supplierNote || file.name,
      items: matched,
      warning:
        matched.length === 0
          ? 'Gemini AI tidak menemukan baris barang pada dokumen ini. Coba foto yang lebih jelas.'
          : ''
    };
  }

  // Jalur 2: Teks bebas / Chat WA Supplier (Hybrid: Gemini jika online & tersedia, fallback lokal otomatis)
  const cleanText = String(text || '').trim();
  if (!cleanText) {
    return { ok: false, error: 'Masukkan catatan belanja atau pilih file terlebih dahulu.' };
  }

  if (!forceLocal && !isEffectiveOffline()) {
    try {
      const resp = await fetch('/api/ai-stock-in', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(15000) : undefined,
        body: JSON.stringify({
          text: cleanText,
          existingItems: existingSummary,
          businessType
        })
      });
      const data = await resp.json().catch(() => ({}));
      if (resp.ok && data?.ok && Array.isArray(data.items) && data.items.length > 0) {
        const matched = matchParsedItemsWithInventory(data.items, existingInventory, {
          businessType,
          mode
        });
        return {
          ok: true,
          engine: 'gemini',
          engineLabel: `Gemini AI (${data.model || 'Hybrid'})`,
          supplierNote: data.supplierNote || 'Analisis teks Gemini AI',
          items: matched,
          warning: ''
        };
      }
    } catch {
      // Fallback otomatis ke parser lokal di bawah
    }
  }

  // Fallback otomatis / Mode Lokal
  const localParsed = parseFreeTextLocally(cleanText, businessType);
  const matched = matchParsedItemsWithInventory(localParsed.items, existingInventory, {
    businessType,
    mode
  });
  return {
    ok: true,
    engine: 'local_text',
    engineLabel: forceLocal
      ? 'Smart Parser Lokal (Mode Simulasi • Instan)'
      : 'Smart Parser Lokal (Fallback Otomatis)',
    supplierNote: localParsed.supplierNote,
    items: matched,
    warning:
      matched.length === 0
        ? 'Belum ada baris barang yang terdeteksi. Format contoh: "Susu Segar UHT 10 liter @22.000 exp 2027-02-15".'
        : ''
  };
}

export function downloadSampleStockCsvTemplate(businessType = 'fnb') {
  const rows =
    businessType === 'retail'
      ? [
          ['Nama Barang', 'Kategori', 'Jumlah', 'Satuan', 'Harga Satuan', 'Expired', 'Batas Min'],
          ['Air Mineral 600ml', 'Produk Ritel', '24', 'botol', '3200', '2027-10-01', '12'],
          ['Mie Instan Goreng', 'Produk Ritel', '40', 'bungkus', '2800', '2027-04-15', '15'],
          ['Roti Tawar Gandum', 'Produk Ritel', '10', 'pack', '13500', '2026-12-28', '5']
        ]
      : [
          ['Nama Barang', 'Kategori', 'Jumlah', 'Satuan', 'Harga Satuan', 'Expired', 'Batas Min'],
          ['Susu Segar UHT', 'Bahan Minuman', '10', 'liter', '22000', '2027-02-15', '3'],
          ['Biji Kopi Arabika', 'Bahan Minuman', '3', 'kg', '180000', '2027-08-20', '1.5'],
          ['Gula Aren Cair', 'Bahan Minuman', '5', 'liter', '27000', '2027-05-10', '2'],
          ['Sirup Vanilla Premium', 'Bahan Minuman', '4', 'botol', '48000', '2027-09-01', '2']
        ];

  const csvContent = rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `template-stok-masuk-stocko-${businessType}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
