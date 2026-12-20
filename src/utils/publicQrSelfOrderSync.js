import { supabase } from '../services/supabaseClient';
import { evaluateMenuStockStatus } from './cogsCalculator';
import { getProductFallbackImage } from '../data/simulationCatalog';

const QR_ROOM_CODE_PREFIX = 'stocko_qr_selforder_code_v1:';
const QR_CATALOG_CACHE_PREFIX = 'stocko_qr_selforder_catalog_v1:';
const QR_BC_PREFIX = 'stocko_qr_selforder_bc_v1:';
const QR_RT_PREFIX = 'stocko-qr-selforder-';
const MAX_IMAGE_CHUNK_BYTES = 18000;

const thumbCache = new Map();

function sanitizePublicImageUrl(rawUrl = '') {
  const str = String(rawUrl || '').trim();
  if (!str) return '';
  if (/^data:image\/svg\+xml/i.test(str)) return '';
  if (/^data:image\//i.test(str) || /^blob:/i.test(str)) return '';
  if (str.length > 2048) return '';
  if (/^https?:\/\//i.test(str) || str.startsWith('/')) return str;
  return '';
}

function isCompressibleLocalImage(rawUrl = '') {
  const str = String(rawUrl || '').trim();
  if (!str) return false;
  if (/^data:image\/svg\+xml/i.test(str)) return false;
  return /^data:image\//i.test(str) || /^blob:/i.test(str);
}

function makeImageCacheKey(raw = '') {
  const s = String(raw || '');
  return `${s.length}:${s.slice(0, 64)}:${s.slice(-32)}`;
}

/**
 * Kompres foto menu (base64/blob) menjadi thumbnail persegi ringan (~3-5 KB)
 * agar bisa dikirim cepat ke HP pengunjung lewat Supabase Realtime Broadcast.
 */
function compressMenuImageToThumb(rawSrc) {
  if (!isCompressibleLocalImage(rawSrc) || typeof document === 'undefined') {
    return Promise.resolve('');
  }
  const cacheKey = makeImageCacheKey(rawSrc);
  if (thumbCache.has(cacheKey)) {
    return Promise.resolve(thumbCache.get(cacheKey));
  }

  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const w = img.naturalWidth || img.width || 0;
        const h = img.naturalHeight || img.height || 0;
        if (!w || !h) {
          resolve('');
          return;
        }

        const encodeAt = (size, quality) => {
          const canvas = document.createElement('canvas');
          canvas.width = size;
          canvas.height = size;
          const ctx = canvas.getContext('2d');
          if (!ctx) return '';

          // Center-crop persegi (object-cover)
          const minSide = Math.min(w, h);
          const sx = (w - minSide) / 2;
          const sy = (h - minSide) / 2;
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, size, size);
          ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
          return canvas.toDataURL('image/jpeg', quality);
        };

        let dataUrl = encodeAt(160, 0.64);
        if (dataUrl.length > 12000) {
          dataUrl = encodeAt(128, 0.54);
        }
        if (dataUrl.length > 15000) {
          dataUrl = encodeAt(96, 0.48);
        }

        thumbCache.set(cacheKey, dataUrl);
        if (thumbCache.size > 160) {
          const oldest = thumbCache.keys().next().value;
          if (oldest) thumbCache.delete(oldest);
        }
        resolve(dataUrl);
      } catch {
        resolve('');
      }
    };
    img.onerror = () => resolve('');
    img.src = rawSrc;
  });
}

export function sanitizeQrRoomCode(raw = '') {
  return String(raw || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 8);
}

function generateQrRoomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i += 1) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

export function getOrCreateQrRoomCode(scopeKey = 'default') {
  const cleanScope = String(scopeKey || 'default').trim().toLowerCase() || 'default';
  const key = `${QR_ROOM_CODE_PREFIX}${cleanScope}`;
  try {
    const existing = sanitizeQrRoomCode(window.localStorage.getItem(key) || '');
    if (existing.length >= 4) return existing;
    const fresh = generateQrRoomCode();
    window.localStorage.setItem(key, fresh);
    return fresh;
  } catch {
    return generateQrRoomCode();
  }
}

export function rotateQrRoomCode(scopeKey = 'default') {
  const cleanScope = String(scopeKey || 'default').trim().toLowerCase() || 'default';
  const key = `${QR_ROOM_CODE_PREFIX}${cleanScope}`;
  const fresh = generateQrRoomCode();
  try {
    window.localStorage.setItem(key, fresh);
  } catch {
    // Abaikan jika storage terbatas
  }
  return fresh;
}

export function getPublicQrSelfOrderUrl(
  roomCode,
  { table = '', storeName = '' } = {}
) {
  const code = sanitizeQrRoomCode(roomCode);
  const base =
    typeof window !== 'undefined' ? window.location.origin : 'https://stocko-duluinnovation.vercel.app';
  const url = new URL(base);
  url.searchParams.set('selforder', '1');
  url.searchParams.set('code', code);
  if (table && String(table).trim()) {
    url.searchParams.set('table', String(table).trim().slice(0, 32));
  }
  if (storeName && String(storeName).trim()) {
    url.searchParams.set('store', String(storeName).trim().slice(0, 48));
  }
  return url.toString();
}

/**
 * Bangun katalog ringan untuk dikirim ke HP pengunjung (tanpa resep/HPP rahasia dan tanpa gambar base64 berat).
 */
export function buildLightQrCatalogSnapshot({
  storeName = 'Stocko Cafe',
  paymentFlow = 'pay_first',
  businessType = 'fnb',
  isStarter = false,
  products = [],
  ingredients = [],
  tables = [],
  addonConfig = null
}) {
  const lightProducts = (products || [])
    .filter((p) => p && p.name)
    .slice(0, 80)
    .map((p) => {
      const stockStatus = evaluateMenuStockStatus(p, ingredients, businessType, isStarter);
      return {
        id: p.id,
        name: String(p.name || '').slice(0, 80),
        category: String(p.category || 'Menu').slice(0, 32),
        price: Math.max(0, Number(p.price) || 0),
        desc: String(p.desc || '').slice(0, 100),
        image:
          sanitizePublicImageUrl(p.image) ||
          sanitizePublicImageUrl(getProductFallbackImage(p.name, p.category, businessType)),
        remoteStockStatus: {
          isOutOfStock: Boolean(stockStatus?.isOutOfStock || stockStatus?.status === 'out'),
          status: stockStatus?.status || 'available',
          maxPortions:
            Number.isFinite(Number(stockStatus?.maxPortions))
              ? Number(stockStatus.maxPortions)
              : 99,
          missingSummary: String(stockStatus?.missingSummary || '').slice(0, 80)
        }
      };
    });

  const lightTables = (tables || []).slice(0, 40).map((t) => ({
    id: t.id,
    name: String(t.name || '').slice(0, 32),
    code: String(t.code || '').slice(0, 16),
    area: String(t.area || '').slice(0, 24),
    capacity: Number(t.capacity) || 4,
    status: t.status || 'available'
  }));

  return {
    storeName: String(storeName || 'Stocko Cafe').slice(0, 48),
    paymentFlow: paymentFlow === 'pay_later' ? 'pay_later' : 'pay_first',
    businessType: businessType || 'fnb',
    products: lightProducts,
    tables: lightTables,
    addonConfig: addonConfig || null,
    updatedAt: new Date().toISOString()
  };
}

function readCachedCatalog(code) {
  if (!code || typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(`${QR_CATALOG_CACHE_PREFIX}${code}`);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function writeCachedCatalog(code, catalog) {
  if (!code || typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(`${QR_CATALOG_CACHE_PREFIX}${code}`, JSON.stringify(catalog));
  } catch {
    // Abaikan jika kuota penuh
  }
}

/**
 * Host side (berjalan di Laptop Kasir / Dashboard Booth).
 * Membalas permintaan katalog dari HP pengunjung dan menerima pesanan masuk secara real-time.
 */
export function createQrOrderHost(
  roomCode,
  { onIncomingOrder, onGuestActivity } = {}
) {
  const code = sanitizeQrRoomCode(roomCode);
  if (!code || typeof window === 'undefined') {
    return { publishCatalog: () => {}, syncProductImages: () => {}, destroy: () => {} };
  }

  let latestCatalog = readCachedCatalog(code);
  const latestThumbMap = new Map();
  let imageJobToken = 0;
  let chunkTimers = [];
  let bc = null;
  let rtChannel = null;
  let rtReady = false;
  const processedOrderIds = new Set();

  const clearChunkTimers = () => {
    chunkTimers.forEach((id) => window.clearTimeout(id));
    chunkTimers = [];
  };

  const sendRaw = (eventName, payload) => {
    if (bc) {
      try {
        bc.postMessage({ type: eventName, payload });
      } catch {
        // Abaikan
      }
    }
    if (rtChannel && rtReady) {
      try {
        rtChannel.send({
          type: 'broadcast',
          event: eventName,
          payload
        });
      } catch {
        // Abaikan
      }
    }
  };

  const broadcastImageChunks = () => {
    clearChunkTimers();
    if (latestThumbMap.size === 0) return;

    const chunks = [];
    let current = [];
    let currentBytes = 0;

    latestThumbMap.forEach((dataUrl, id) => {
      if (!dataUrl) return;
      const entryBytes = dataUrl.length + String(id).length + 32;
      if (current.length > 0 && currentBytes + entryBytes > MAX_IMAGE_CHUNK_BYTES) {
        chunks.push(current);
        current = [];
        currentBytes = 0;
      }
      current.push({ id, dataUrl });
      currentBytes += entryBytes;
    });
    if (current.length > 0) {
      chunks.push(current);
    }

    chunks.forEach((batch, idx) => {
      const tid = window.setTimeout(() => {
        sendRaw('qr_catalog_images', {
          roomCode: code,
          images: batch
        });
      }, idx * 75);
      chunkTimers.push(tid);
    });
  };

  const syncProductImages = async (rawProducts = []) => {
    const token = ++imageJobToken;
    const candidates = (rawProducts || [])
      .filter((p) => p && p.id != null && isCompressibleLocalImage(p.image))
      .slice(0, 60);

    const activeIds = new Set(candidates.map((p) => String(p.id)));
    Array.from(latestThumbMap.keys()).forEach((existingId) => {
      if (!activeIds.has(existingId)) {
        latestThumbMap.delete(existingId);
      }
    });

    if (candidates.length === 0) return;

    const results = await Promise.all(
      candidates.map(async (p) => ({
        id: String(p.id),
        dataUrl: await compressMenuImageToThumb(p.image)
      }))
    );

    if (token !== imageJobToken) return;

    let hasAny = false;
    results.forEach(({ id, dataUrl }) => {
      if (dataUrl) {
        latestThumbMap.set(id, dataUrl);
        hasAny = true;
      }
    });

    if (hasAny) {
      broadcastImageChunks();
    }
  };

  const publishCatalog = (snapshot) => {
    if (!snapshot) return;
    const stamped = { ...snapshot, roomCode: code, updatedAt: new Date().toISOString() };
    latestCatalog = stamped;
    writeCachedCatalog(code, stamped);
    sendRaw('qr_catalog_snapshot', stamped);
  };

  const handleCatalogRequest = () => {
    onGuestActivity?.('catalog_request');
    if (latestCatalog) {
      sendRaw('qr_catalog_snapshot', latestCatalog);
    }
    if (latestThumbMap.size > 0) {
      broadcastImageChunks();
    }
  };

  const handleIncomingOrderPayload = async (payload) => {
    if (!payload || !payload.orderRequestId || !Array.isArray(payload.items) || payload.items.length === 0) {
      return;
    }
    const reqId = String(payload.orderRequestId);
    if (processedOrderIds.has(reqId)) {
      // Sudah diproses sebelumnya — kirim ulang ACK agar HP pengunjung langsung selesai
      sendRaw('qr_order_ack', {
        orderRequestId: reqId,
        ok: true,
        duplicate: true,
        tableLabel: payload.tableLabel || 'Meja QR'
      });
      return;
    }
    processedOrderIds.add(reqId);
    if (processedOrderIds.size > 200) {
      const first = processedOrderIds.values().next().value;
      if (first) processedOrderIds.delete(first);
    }

    onGuestActivity?.('order_received');
    try {
      const result = await onIncomingOrder?.(payload);
      sendRaw('qr_order_ack', {
        orderRequestId: reqId,
        ok: true,
        orderNumber: result?.orderNumber || '',
        tableLabel: payload.tableLabel || 'Meja QR',
        totalAmount: Number(result?.totalAmount ?? payload.totalAmount) || 0
      });
    } catch (err) {
      processedOrderIds.delete(reqId);
      sendRaw('qr_order_ack', {
        orderRequestId: reqId,
        ok: false,
        error: err?.message || 'Gagal memproses pesanan di kasir.'
      });
    }
  };

  if ('BroadcastChannel' in window) {
    try {
      bc = new window.BroadcastChannel(`${QR_BC_PREFIX}${code}`);
      bc.onmessage = (evt) => {
        const msg = evt?.data;
        if (!msg) return;
        if (msg.type === 'qr_request_catalog') {
          handleCatalogRequest();
        } else if (msg.type === 'qr_submit_order') {
          handleIncomingOrderPayload(msg.payload);
        }
      };
    } catch {
      bc = null;
    }
  }

  try {
    rtChannel = supabase
      .channel(`${QR_RT_PREFIX}${code}`, {
        config: { broadcast: { self: false } }
      })
      .on('broadcast', { event: 'qr_request_catalog' }, () => {
        handleCatalogRequest();
      })
      .on('broadcast', { event: 'qr_submit_order' }, (msg) => {
        handleIncomingOrderPayload(msg?.payload);
      })
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          rtReady = true;
          if (latestCatalog) {
            sendRaw('qr_catalog_snapshot', latestCatalog);
          }
          if (latestThumbMap.size > 0) {
            broadcastImageChunks();
          }
        }
      });
  } catch {
    rtChannel = null;
  }

  return {
    publishCatalog,
    syncProductImages,
    destroy: () => {
      imageJobToken += 1;
      clearChunkTimers();
      if (bc) {
        try {
          bc.close();
        } catch {
          // Abaikan
        }
      }
      if (rtChannel) {
        try {
          supabase.removeChannel(rtChannel);
        } catch {
          // Abaikan
        }
      }
    }
  };
}

/**
 * Guest side (berjalan di HP Pengunjung / Investor tanpa login).
 */
export function createQrOrderGuest(
  roomCode,
  { onCatalog, onConnectionChange } = {}
) {
  const code = sanitizeQrRoomCode(roomCode);
  if (!code || typeof window === 'undefined') {
    return {
      requestCatalog: () => {},
      submitOrder: async () => ({ ok: false, error: 'Kode QR tidak valid.' }),
      destroy: () => {}
    };
  }

  let bc = null;
  let rtChannel = null;
  let rtReady = false;
  let hasLiveCatalog = false;
  let latestCatalogState = null;
  const receivedImageMap = new Map();
  const pendingAcks = new Map();

  const cached = readCachedCatalog(code);
  if (cached) {
    latestCatalogState = cached;
    (cached.products || []).forEach((p) => {
      if (p && p.id != null && p.image && /^data:image\//i.test(String(p.image))) {
        receivedImageMap.set(String(p.id), p.image);
      }
    });
    onCatalog?.(cached);
  }

  const applyReceivedImages = (catalogObj) => {
    if (!catalogObj || !Array.isArray(catalogObj.products)) return catalogObj;
    let changed = false;
    const mergedProducts = catalogObj.products.map((p) => {
      const thumb = receivedImageMap.get(String(p?.id));
      if (!thumb) return p;
      const curImg = String(p?.image || '');
      if (curImg && !/^data:image\//i.test(curImg)) return p;
      if (curImg === thumb) return p;
      changed = true;
      return { ...p, image: thumb };
    });
    return changed ? { ...catalogObj, products: mergedProducts } : catalogObj;
  };

  const sendRaw = (eventName, payload) => {
    if (bc) {
      try {
        bc.postMessage({ type: eventName, payload });
      } catch {
        // Abaikan
      }
    }
    if (rtChannel && rtReady) {
      try {
        rtChannel.send({
          type: 'broadcast',
          event: eventName,
          payload
        });
      } catch {
        // Abaikan
      }
    }
  };

  const handleCatalogSnapshot = (payload) => {
    if (!payload || !Array.isArray(payload.products)) return;
    hasLiveCatalog = true;
    onConnectionChange?.('connected');
    const merged = applyReceivedImages(payload);
    latestCatalogState = merged;
    writeCachedCatalog(code, merged);
    onCatalog?.(merged);
  };

  const handleCatalogImages = (payload) => {
    const entries = Array.isArray(payload?.images) ? payload.images : [];
    if (entries.length === 0) return;
    let updatedAny = false;
    entries.forEach((entry) => {
      const idKey = entry?.id != null ? String(entry.id) : '';
      const url = typeof entry?.dataUrl === 'string' ? entry.dataUrl : '';
      if (idKey && /^data:image\/(jpeg|jpg|png|webp);base64,/i.test(url)) {
        if (receivedImageMap.get(idKey) !== url) {
          receivedImageMap.set(idKey, url);
          updatedAny = true;
        }
      }
    });
    if (updatedAny && latestCatalogState) {
      const merged = applyReceivedImages(latestCatalogState);
      latestCatalogState = merged;
      writeCachedCatalog(code, merged);
      onCatalog?.(merged);
    }
  };

  const handleOrderAck = (ack) => {
    if (!ack?.orderRequestId) return;
    const pending = pendingAcks.get(String(ack.orderRequestId));
    if (pending) {
      pending.resolve(ack);
      pendingAcks.delete(String(ack.orderRequestId));
    }
  };

  const requestCatalog = () => {
    sendRaw('qr_request_catalog', { roomCode: code, ts: new Date().getTime() });
  };

  if ('BroadcastChannel' in window) {
    try {
      bc = new window.BroadcastChannel(`${QR_BC_PREFIX}${code}`);
      bc.onmessage = (evt) => {
        const msg = evt?.data;
        if (!msg) return;
        if (msg.type === 'qr_catalog_snapshot') {
          handleCatalogSnapshot(msg.payload);
        } else if (msg.type === 'qr_catalog_images') {
          handleCatalogImages(msg.payload);
        } else if (msg.type === 'qr_order_ack') {
          handleOrderAck(msg.payload);
        }
      };
      requestCatalog();
    } catch {
      bc = null;
    }
  }

  try {
    rtChannel = supabase
      .channel(`${QR_RT_PREFIX}${code}`, {
        config: { broadcast: { self: false } }
      })
      .on('broadcast', { event: 'qr_catalog_snapshot' }, (msg) => {
        handleCatalogSnapshot(msg?.payload);
      })
      .on('broadcast', { event: 'qr_catalog_images' }, (msg) => {
        handleCatalogImages(msg?.payload);
      })
      .on('broadcast', { event: 'qr_order_ack' }, (msg) => {
        handleOrderAck(msg?.payload);
      })
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          rtReady = true;
          requestCatalog();
        }
      });
  } catch {
    rtChannel = null;
  }

  // Ulangi permintaan katalog otomatis setiap 2.5 detik sampai kasir merespons
  const retryTimer = window.setInterval(() => {
    if (!hasLiveCatalog) {
      requestCatalog();
    }
  }, 2500);

  const submitOrder = (orderPayload) => {
    const orderRequestId = `QRO-${new Date().getTime()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
    const fullPayload = {
      ...orderPayload,
      orderRequestId,
      roomCode: code,
      submittedAt: new Date().toISOString()
    };

    return new Promise((resolve) => {
      let settled = false;
      const done = (res) => {
        if (settled) return;
        settled = true;
        window.clearInterval(resendTimer);
        window.clearTimeout(timeoutTimer);
        pendingAcks.delete(orderRequestId);
        resolve(res);
      };

      pendingAcks.set(orderRequestId, { resolve: done });
      sendRaw('qr_submit_order', fullPayload);

      const resendTimer = window.setInterval(() => {
        sendRaw('qr_submit_order', fullPayload);
      }, 1500);

      const timeoutTimer = window.setTimeout(() => {
        done({
          ok: false,
          timeout: true,
          error: 'Kasir belum merespons. Pastikan layar Kasir Stocko sedang terbuka, lalu coba kirim lagi.'
        });
      }, 10000);
    });
  };

  return {
    requestCatalog,
    submitOrder,
    destroy: () => {
      window.clearInterval(retryTimer);
      pendingAcks.forEach((entry) =>
        entry.resolve({ ok: false, error: 'Koneksi ditutup.' })
      );
      pendingAcks.clear();
      if (bc) {
        try {
          bc.close();
        } catch {
          // Abaikan
        }
      }
      if (rtChannel) {
        try {
          supabase.removeChannel(rtChannel);
        } catch {
          // Abaikan
        }
      }
    }
  };
}
