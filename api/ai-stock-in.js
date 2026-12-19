import process from 'node:process';
import { GoogleGenAI } from '@google/genai';

const MODEL_CANDIDATES = [
  { model: 'gemini-3.5-flash-lite', thinkingLevel: 'minimal' },
  { model: 'gemini-3.1-flash-lite', thinkingLevel: 'minimal' }
];

const STOCK_IN_JSON_SCHEMA = {
  type: 'object',
  properties: {
    supplierNote: {
      type: 'string',
      description: 'Nama supplier atau ringkasan singkat nota (kosongkan jika tidak ada).'
    },
    items: {
      type: 'array',
      description: 'Daftar seluruh barang/bahan baku yang masuk pada nota atau teks.',
      items: {
        type: 'object',
        properties: {
          name: {
            type: 'string',
            description: 'Nama produk/bahan baku persis seperti tertulis pada nota atau dokumen, rapi tanpa kode SKU/qty.'
          },
          category: {
            type: 'string',
            description: 'Kategori usaha: pilih salah satu dari Bahan Minuman, Bahan Makanan, Bumbu & Saus, Kemasan, atau Produk Ritel.'
          },
          qty: {
            type: 'number',
            description: 'Jumlah stok masuk dalam angka desimal/bulat positif (misal 10 atau 2.5).'
          },
          unit: {
            type: 'string',
            description: 'Satuan baku: pilih salah satu dari kg, gram, liter, ml, pcs, pack, botol, kaleng, bungkus, dus.'
          },
          unitPrice: {
            type: 'number',
            description: 'Harga beli PER SATUAN dalam Rupiah penuh tanpa titik/koma (jika nota hanya tulis harga total, bagi total dengan qty; isi 0 jika tidak tercantum).'
          },
          expiryDate: {
            type: 'string',
            description: 'Tanggal kedaluwarsa format YYYY-MM-DD jika tercantum di nota/teks, atau string kosong "" jika tidak ada.'
          },
          notes: {
            type: 'string',
            description: 'Catatan singkat opsional (misal merk atau info konversi harga).'
          }
        },
        required: ['name', 'category', 'qty', 'unit', 'unitPrice', 'expiryDate']
      }
    }
  },
  required: ['items']
};

function buildSystemInstruction(existingItems = [], businessType = 'fnb') {
  const existingCatalog = (existingItems || [])
    .slice(0, 80)
    .map((it) => `- ${it.name} (satuan: ${it.unit || 'pcs'}, kategori: ${it.category || 'Bahan Minuman'})`)
    .join('\n');

  const isRetail = businessType === 'retail';
  return [
    'Anda adalah asisten AI Gudang (Stocker) untuk aplikasi POS & Inventaris STOCKO di Indonesia.',
    'Tugas Anda: mengekstrak daftar barang masuk dari foto struk/nota belanja, PDF invoice, atau teks/chat WhatsApp supplier menjadi JSON terstruktur yang sangat akurat.',
    '',
    'Aturan Penting:',
    '1. Ekstrak nama barang PERSIS sesuai yang tertulis di foto struk/PDF/teks. HANYA gunakan nama dari katalog gudang di bawah jika barang di nota BENAR-BENAR produk yang sama (misal singkatan/variasi ejaan). Jika produk di nota belum ada di katalog (produk baru), WAJIB tulis nama asli produk dari nota tersebut—JANGAN PERNAH menggantinya dengan barang lain dari katalog.',
    '2. Normalisasi satuan ke salah satu dari: kg, gram, liter, ml, pcs, pack, botol, kaleng, bungkus, dus. Contoh: "Ltr"/"L" -> "liter", "gr"/"g" -> "gram", "bh"/"biji"/"buah" -> "pcs".',
    '3. Harga wajib berupa harga beli PER 1 SATUAN (unitPrice) dalam angka Rupiah penuh (contoh: "22rb" -> 22000, "Rp 185.000" -> 185000). Jika nota hanya menuliskan harga subtotal/total baris (misal 10 liter = Rp 220.000), hitung harga satuannya (220000 / 10 = 22000).',
    '4. Abaikan baris pajak, ongkir, subtotal, grand total, kembalian, atau nama kasir—ekstrak HANYA item barang/bahan baku.',
    `5. Pilih kategori yang sesuai (${isRetail ? 'Produk Ritel, Bahan Minuman, Bahan Makanan, Kemasan' : 'Bahan Minuman, Bahan Makanan, Bumbu & Saus, Kemasan'}).`,
    '6. Untuk expiryDate, gunakan format YYYY-MM-DD hanya jika tanggal kedaluwarsa tercantum; jika tidak ada, kembalikan "".',
    existingCatalog ? `\nDaftar Katalog Gudang Saat Ini:\n${existingCatalog}` : ''
  ].join('\n');
}

export async function processAiStockInRequest(body = {}, apiKeyOverride = '') {
  const apiKey = String(apiKeyOverride || process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) {
    return {
      status: 503,
      payload: {
        ok: false,
        code: 'MISSING_API_KEY',
        error: 'GEMINI_API_KEY belum diatur di .env.local atau environment server.'
      }
    };
  }

  const text = String(body?.text || '').trim();
  const fileBase64 = String(body?.fileBase64 || '').trim();
  const mimeType = String(body?.mimeType || '').trim().toLowerCase();
  const fileName = String(body?.fileName || '').trim();
  const existingItems = Array.isArray(body?.existingItems) ? body.existingItems : [];
  const businessType = body?.businessType === 'retail' ? 'retail' : 'fnb';

  if (!text && !fileBase64) {
    return {
      status: 400,
      payload: {
        ok: false,
        code: 'EMPTY_INPUT',
        error: 'Kirimkan teks nota atau file (gambar/PDF) untuk diproses AI.'
      }
    };
  }

  const inputBlocks = [];
  if (fileBase64 && mimeType) {
    if (mimeType.startsWith('image/')) {
      inputBlocks.push({
        type: 'image',
        data: fileBase64,
        mime_type: mimeType
      });
    } else if (mimeType === 'application/pdf') {
      inputBlocks.push({
        type: 'document',
        data: fileBase64,
        mime_type: 'application/pdf'
      });
    }
  }

  const promptLines = [
    fileName ? `Nama file: ${fileName}` : '',
    text ? `Isi catatan/teks supplier:\n${text}` : '',
    'Ekstrak seluruh daftar barang masuk menjadi JSON sesuai skema yang ditetapkan.'
  ].filter(Boolean);

  inputBlocks.push({
    type: 'text',
    text: promptLines.join('\n\n')
  });

  const client = new GoogleGenAI({ apiKey });
  const systemInstruction = buildSystemInstruction(existingItems, businessType);

  let lastError = null;
  for (const candidate of MODEL_CANDIDATES) {
    try {
      const interaction = await client.interactions.create(
        {
          model: candidate.model,
          input: inputBlocks,
          system_instruction: systemInstruction,
          generation_config: {
            thinking_level: candidate.thinkingLevel
          },
          response_format: STOCK_IN_JSON_SCHEMA,
          store: false
        },
        {
          timeout_ms: 16000,
          retries: { strategy: 'none' }
        }
      );

      const rawText = String(interaction?.output_text || '').trim();
      if (!rawText) {
        throw new Error('Respons AI kosong.');
      }

      const cleanedJson = rawText
        .replace(/^```json\s*/i, '')
        .replace(/^```\s*/i, '')
        .replace(/```$/i, '')
        .trim();

      const parsed = JSON.parse(cleanedJson);
      const items = Array.isArray(parsed?.items) ? parsed.items : [];

      return {
        status: 200,
        payload: {
          ok: true,
          engine: 'gemini',
          model: candidate.model,
          supplierNote: String(parsed?.supplierNote || ''),
          items
        }
      };
    } catch (err) {
      lastError = err;
      const errMsg = String(err?.message || err || '').toLowerCase();
      if (errMsg.includes('api key') || errMsg.includes('unauthorized') || errMsg.includes('401')) {
        break;
      }
    }
  }

  const msg = String(lastError?.message || 'Gagal menghubungi Gemini API.');
  const isRateLimit = msg.includes('429') || msg.toLowerCase().includes('quota') || msg.toLowerCase().includes('rate');
  return {
    status: isRateLimit ? 429 : 502,
    payload: {
      ok: false,
      code: isRateLimit ? 'RATE_LIMIT' : 'AI_ERROR',
      error: isRateLimit
        ? 'Kuota permintaan Gemini API sedang padat/mencapai batas sementara. Silakan coba lagi sebentar lagi atau gunakan unggahan Excel/CSV.'
        : `Gagal memproses dengan Gemini AI: ${msg}`
    }
  };
}

// Vercel Serverless Function Handler
export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.status(405).json({ ok: false, error: 'Method not allowed' });
    return;
  }

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
    const result = await processAiStockInRequest(body);
    res.status(result.status).json(result.payload);
  } catch (err) {
    res.status(500).json({
      ok: false,
      code: 'SERVER_ERROR',
      error: err?.message || 'Terjadi kesalahan internal server AI.'
    });
  }
}
