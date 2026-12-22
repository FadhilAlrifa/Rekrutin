// Thermal Receipt Printer Engine — Dioptimalkan untuk POS-58 / EPPOS RPP02N-CE42 (58mm, 48mm printable / 32 char ESC/POS)

const PAPER_COLS_58MM = 32;

// Cache koneksi langsung (session-scoped) agar cetak berikutnya 1 klik tanpa pairing ulang
let cachedBleCharacteristic = null;
let cachedBleDeviceName = '';
let cachedSerialPort = null;

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatIdr(amount) {
  const num = Number(amount) || 0;
  return num.toLocaleString('id-ID');
}

export function normalizePaymentMethodLabel(method) {
  const m = String(method || 'cash').toLowerCase();
  if (m === 'cash' || m === 'tunai') return 'TUNAI';
  if (m === 'qris') return 'QRIS';
  if (m === 'card' || m === 'kartu' || m === 'debit' || m === 'edc') return 'KARTU / EDC';
  if (m === 'transfer') return 'TRANSFER';
  return m.toUpperCase();
}

export function normalizeReceiptPayload(raw = {}) {
  const items = Array.isArray(raw.cart)
    ? raw.cart
    : Array.isArray(raw.items)
    ? raw.items
    : [];
  const total = Number(raw.total ?? raw.total_amount ?? 0) || 0;
  const paymentMethod = String(raw.paymentMethod ?? raw.payment_method ?? 'cash').toLowerCase();
  const received = Number(raw.received ?? total) || total;
  const change =
    raw.change !== undefined && raw.change !== null
      ? Number(raw.change) || 0
      : paymentMethod === 'cash'
      ? Math.max(0, received - total)
      : 0;

  return {
    storeName: raw.storeName || 'STOCKO.',
    outlet: raw.outlet || raw.outletName || 'Sistem Kasir Pintar UMKM',
    date: raw.date || new Date().toLocaleString('id-ID'),
    cashierName: raw.cashierName || raw.cashier_name || 'Kasir Aktif',
    orderNumber: raw.orderNumber || raw.order_number || (raw.id ? String(raw.id).slice(0, 12) : ''),
    orderChannelLabel: raw.orderChannelLabel || raw.table_number || 'Dine-In',
    cart: items.map((it) => ({
      name: String(it?.name || 'Item').trim(),
      qty: Number(it?.qty ?? it?.quantity ?? 1) || 1,
      price: Number(it?.price ?? it?.unit_price ?? 0) || 0,
      note: String(it?.note || '').trim()
    })),
    total,
    paymentMethod,
    paymentLabel: normalizePaymentMethodLabel(paymentMethod),
    received,
    change,
    footerNote: raw.footerNote || 'Terima Kasih',
    footerSub: raw.footerSub || 'Selamat menikmati!'
  };
}

/**
 * Bangun dokumen HTML khusus printer thermal 58mm (EPPOS RPP02N-CE42 / POS-58).
 * - Area cetak efektif 48mm (384 dot @ 203 DPI), rata kiri x=0 agar TIDAK PERNAH terpotong margin A4.
 * - @page size: 58mm auto; margin: 0; agar kertas berhenti tepat setelah baris terakhir (tidak keluar panjang).
 * - Semua teks hitam pekat #000 dengan kontras tinggi untuk thermal head 203 DPI.
 */
export function buildThermal58mmHtml(rawReceipt) {
  const r = normalizeReceiptPayload(rawReceipt);
  const metaOrderLine = [r.orderNumber, r.orderChannelLabel].filter(Boolean).join(' • ');

  const itemRowsHtml = r.cart
    .map((item) => {
      const subtotal = item.qty * item.price;
      const noteHtml = item.note
        ? `<div class="item-note">* ${escapeHtml(item.note)}</div>`
        : '';
      return `
        <div class="item-block">
          <div class="item-name">${escapeHtml(item.name)}</div>
          ${noteHtml}
          <div class="row item-calc">
            <span>${item.qty} x ${formatIdr(item.price)}</span>
            <span class="num">${formatIdr(subtotal)}</span>
          </div>
        </div>
      `;
    })
    .join('');

  const changeRowHtml =
    r.paymentMethod === 'cash'
      ? `
        <div class="row">
          <span>Kembalian</span>
          <span class="num">Rp ${formatIdr(r.change)}</span>
        </div>
      `
      : '';

  return `<!DOCTYPE html>
<html lang="id">
<head>
<meta charset="UTF-8" />
<title>Struk ${escapeHtml(r.orderNumber || 'STOCKO')}</title>
<style>
  @page {
    size: 58mm 120mm;
    margin: 0mm !important;
  }
  * {
    box-sizing: border-box;
    margin: 0;
    padding: 0;
    color: #000000 !important;
    background: transparent !important;
    -webkit-print-color-adjust: exact !important;
    print-color-adjust: exact !important;
  }
  html, body {
    width: 48mm;
    max-width: 48mm;
    margin: 0 !important;
    padding: 0 !important;
    background: #ffffff !important;
    font-family: 'Consolas', 'Courier New', 'Lucida Console', monospace;
    font-size: 11px;
    line-height: 1.35;
    font-weight: 700;
  }
  .receipt {
    width: 48mm;
    max-width: 48mm;
    padding: 2mm 1.5mm 3mm 1.5mm;
  }
  .center {
    text-align: center;
  }
  .store-title {
    font-size: 16px;
    font-weight: 900;
    letter-spacing: 0.5px;
    line-height: 1.15;
  }
  .meta-line {
    font-size: 9.5px;
    font-weight: 600;
    margin-top: 2px;
    word-break: break-word;
  }
  .meta-bold {
    font-size: 10px;
    font-weight: 800;
    margin-top: 3px;
  }
  .divider {
    border: 0;
    border-top: 1px dashed #000000;
    margin: 5px 0;
    height: 0;
  }
  .divider-strong {
    border: 0;
    border-top: 1.5px solid #000000;
    margin: 5px 0;
    height: 0;
  }
  .item-block {
    margin-bottom: 5px;
  }
  .item-name {
    font-size: 10.5px;
    font-weight: 800;
    word-break: break-word;
  }
  .item-note {
    font-size: 9px;
    font-style: italic;
    margin-top: 1px;
    word-break: break-word;
  }
  .row {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    gap: 4px;
    font-size: 10px;
    margin-top: 2px;
  }
  .item-calc {
    font-size: 10px;
  }
  .num {
    white-space: nowrap;
    font-variant-numeric: tabular-nums;
    text-align: right;
  }
  .total-row {
    font-size: 12.5px;
    font-weight: 900;
    margin: 3px 0;
  }
  .footer {
    margin-top: 6px;
    text-align: center;
  }
  .footer-main {
    font-size: 10.5px;
    font-weight: 800;
  }
  .footer-sub {
    font-size: 9px;
    margin-top: 2px;
  }
  .tear-space {
    height: 5mm;
  }
</style>
</head>
<body>
  <div class="receipt">
    <div class="center">
      <div class="store-title">${escapeHtml(r.storeName)}</div>
      <div class="meta-line">${escapeHtml(r.outlet)}</div>
      <div class="meta-line">${escapeHtml(r.date)}</div>
      <div class="meta-bold">Kasir: ${escapeHtml(r.cashierName)}</div>
      ${metaOrderLine ? `<div class="meta-line">${escapeHtml(metaOrderLine)}</div>` : ''}
    </div>

    <hr class="divider" />

    <div class="items">
      ${itemRowsHtml}
    </div>

    <hr class="divider" />

    <div class="row total-row">
      <span>TOTAL</span>
      <span class="num">Rp ${formatIdr(r.total)}</span>
    </div>
    <div class="row">
      <span>${escapeHtml(r.paymentLabel)}</span>
      <span class="num">Rp ${formatIdr(r.received)}</span>
    </div>
    ${changeRowHtml}

    <hr class="divider" />

    <div class="footer">
      <div class="footer-main">${escapeHtml(r.footerNote)}</div>
      <div class="footer-sub">${escapeHtml(r.footerSub)}</div>
    </div>
    <div class="tear-space"></div>
  </div>
</body>
</html>`;
}

/**
 * Cetak struk 58mm melalui driver printer OS (POS-58 / EPPOS RPP02N-CE42) tanpa bug kertas kosong.
 * Menggunakan offscreen iframe dengan dimensi nyata (BUKAN display:none) & cleanup setelah afterprint.
 */
export function printThermalReceipt58mm(rawReceipt) {
  return new Promise((resolve) => {
    const html = buildThermal58mmHtml(rawReceipt);
    const iframe = document.createElement('iframe');
    iframe.setAttribute('aria-hidden', 'true');
    iframe.style.position = 'fixed';
    iframe.style.left = '-9999px';
    iframe.style.top = '0';
    iframe.style.width = '58mm';
    iframe.style.height = '220mm';
    iframe.style.border = '0';
    iframe.style.opacity = '0';
    iframe.style.pointerEvents = 'none';

    let cleaned = false;
    const cleanup = () => {
      if (cleaned) return;
      cleaned = true;
      try {
        if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
      } catch {
        // ignore cleanup error
      }
      resolve({ ok: true, mode: 'browser-58mm' });
    };

    document.body.appendChild(iframe);

    const win = iframe.contentWindow;
    const doc = win?.document;
    if (!win || !doc) {
      cleanup();
      return;
    }

    doc.open();
    doc.write(html);
    doc.close();

    win.addEventListener('afterprint', () => {
      setTimeout(cleanup, 300);
    });

    // Ukur tinggi asli isi struk lalu suntikkan @page dengan tinggi eksak (mm)
    // Ini mengatasi bug driver POS-58 Windows yang default-nya 58 x 3276 mm (pita super panjang 3 meter!)
    const triggerPrint = () => {
      try {
        const receiptEl = doc.querySelector('.receipt');
        const measuredPx = receiptEl ? Math.ceil(receiptEl.getBoundingClientRect().height || receiptEl.scrollHeight) : 280;
        const exactHeightMm = Math.max(58, Math.ceil(measuredPx / 3.7795) + 8);
        const pageStyle = doc.createElement('style');
        pageStyle.textContent = `
          @page {
            size: 58mm ${exactHeightMm}mm !important;
            margin: 0mm !important;
          }
          html, body {
            width: 48mm !important;
            height: ${exactHeightMm}mm !important;
            overflow: hidden !important;
          }
        `;
        doc.head.appendChild(pageStyle);

        requestAnimationFrame(() => {
          setTimeout(() => {
            try {
              win.focus();
              win.print();
            } catch {
              cleanup();
            }
          }, 120);
        });
      } catch {
        cleanup();
      }
    };

    if (doc.readyState === 'complete') {
      requestAnimationFrame(() => setTimeout(triggerPrint, 120));
    } else {
      iframe.onload = () => {
        requestAnimationFrame(() => setTimeout(triggerPrint, 120));
      };
    }

    // Fallback cleanup 60 detik agar iframe tidak pernah tertinggal jika browser tidak menembakkan afterprint
    setTimeout(cleanup, 60000);
  });
}

// ---------- ESC/POS RAW GENERATOR (32 KARAKTER / BARIS — KHUSUS EPPOS RPP02N-CE42 POS-58) ----------

function toAsciiSafe(str) {
  return String(str ?? '')
    .replace(/[•·]/g, '-')
    .replace(/[–—]/g, '-')
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function wrapText(text, maxWidth = PAPER_COLS_58MM) {
  const clean = toAsciiSafe(text);
  if (!clean) return [];
  const words = clean.split(' ');
  const lines = [];
  let current = '';
  for (const w of words) {
    if (!current) {
      current = w.slice(0, maxWidth);
    } else if (current.length + 1 + w.length <= maxWidth) {
      current += ` ${w}`;
    } else {
      lines.push(current);
      current = w.slice(0, maxWidth);
    }
  }
  if (current) lines.push(current);
  return lines;
}

function formatColumns(left, right, width = PAPER_COLS_58MM) {
  const l = toAsciiSafe(left);
  const r = toAsciiSafe(right);
  const spaceCount = width - l.length - r.length;
  if (spaceCount >= 1) {
    return l + ' '.repeat(spaceCount) + r;
  }
  const maxLeft = Math.max(4, width - r.length - 1);
  return l.slice(0, maxLeft) + ' ' + r;
}

/**
 * Menghasilkan byte perintah ESC/POS mentah untuk EPPOS RPP02N-CE42 (58mm / 32 karakter per baris).
 * Keunggulan: 100% bypass driver Windows -> tidak pernah keluar kertas panjang kosong!
 */
export function buildEscPos58mmBytes(rawReceipt) {
  const r = normalizeReceiptPayload(rawReceipt);
  const encoder = new TextEncoder();
  const chunks = [];

  const pushBytes = (...bytes) => chunks.push(new Uint8Array(bytes));
  const pushLine = (text = '') => chunks.push(encoder.encode(`${text}\n`));

  const DASH = '-'.repeat(PAPER_COLS_58MM);
  const DOUBLE = '='.repeat(PAPER_COLS_58MM);

  // ESC @ : Reset & Inisialisasi Printer
  pushBytes(0x1b, 0x40);
  // ESC 2 : Line spacing normal
  pushBytes(0x1b, 0x32);

  // Header Tengah + Judul Besar Tebal
  pushBytes(0x1b, 0x61, 0x01); // Align Center
  pushBytes(0x1b, 0x45, 0x01); // Bold ON
  pushBytes(0x1d, 0x21, 0x11); // Double width & height
  pushLine(toAsciiSafe(r.storeName));
  pushBytes(0x1d, 0x21, 0x00); // Normal size
  pushBytes(0x1b, 0x45, 0x00); // Bold OFF

  for (const line of wrapText(r.outlet, PAPER_COLS_58MM)) {
    pushLine(line);
  }
  pushLine(toAsciiSafe(r.date));
  pushBytes(0x1b, 0x45, 0x01);
  pushLine(toAsciiSafe(`Kasir: ${r.cashierName}`));
  pushBytes(0x1b, 0x45, 0x00);

  const orderMeta = [r.orderNumber, r.orderChannelLabel].filter(Boolean).join(' - ');
  if (orderMeta) {
    for (const line of wrapText(orderMeta, PAPER_COLS_58MM)) {
      pushLine(line);
    }
  }

  // Daftar Item (Align Left)
  pushBytes(0x1b, 0x61, 0x00);
  pushLine(DASH);

  for (const item of r.cart) {
    const subtotal = item.qty * item.price;
    pushBytes(0x1b, 0x45, 0x01);
    for (const nameLine of wrapText(item.name, PAPER_COLS_58MM)) {
      pushLine(nameLine);
    }
    pushBytes(0x1b, 0x45, 0x00);
    if (item.note) {
      for (const noteLine of wrapText(`* ${item.note}`, PAPER_COLS_58MM)) {
        pushLine(noteLine);
      }
    }
    pushLine(formatColumns(` ${item.qty} x ${formatIdr(item.price)}`, formatIdr(subtotal)));
  }

  pushLine(DASH);

  // Total & Pembayaran
  pushBytes(0x1b, 0x45, 0x01);
  pushLine(formatColumns('TOTAL', `Rp ${formatIdr(r.total)}`));
  pushBytes(0x1b, 0x45, 0x00);
  pushLine(formatColumns(r.paymentLabel, `Rp ${formatIdr(r.received)}`));
  if (r.paymentMethod === 'cash') {
    pushLine(formatColumns('Kembalian', `Rp ${formatIdr(r.change)}`));
  }

  pushLine(DOUBLE);

  // Footer Tengah
  pushBytes(0x1b, 0x61, 0x01);
  pushBytes(0x1b, 0x45, 0x01);
  pushLine(toAsciiSafe(r.footerNote));
  pushBytes(0x1b, 0x45, 0x00);
  if (r.footerSub) pushLine(toAsciiSafe(r.footerSub));

  // ESC d 3 : Gulung tepat 3 baris supaya pas di pisau sobek EPPOS RPP02N-CE42 (tidak boros kertas!)
  pushBytes(0x1b, 0x64, 0x03);
  // Kembali ke rata kiri
  pushBytes(0x1b, 0x61, 0x00);

  const totalLen = chunks.reduce((acc, c) => acc + c.length, 0);
  const out = new Uint8Array(totalLen);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.length;
  }
  return out;
}

export function isDirectBluetoothSupported() {
  return typeof navigator !== 'undefined' && Boolean(navigator.bluetooth);
}

export function isDirectSerialSupported() {
  return typeof navigator !== 'undefined' && Boolean(navigator.serial);
}

export function getConnectedDirectPrinterLabel() {
  if (cachedBleCharacteristic && cachedBleDeviceName) return `BT: ${cachedBleDeviceName}`;
  if (cachedSerialPort) return 'Thermal RPP02N (Terhubung)';
  return '';
}

export function resetCachedSerialPort() {
  if (cachedSerialPort) {
    cachedSerialPort.close?.().catch(() => {});
  }
  cachedSerialPort = null;
}

async function writeChunkedBle(characteristic, bytes) {
  // Chunk 100 byte + jeda 25ms agar buffer kecil EPPOS RPP02N tidak overflow
  const chunkSize = 100;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.slice(i, i + chunkSize);
    if (characteristic.properties?.writeWithoutResponse && characteristic.writeValueWithoutResponse) {
      await characteristic.writeValueWithoutResponse(slice);
    } else {
      await characteristic.writeValue(slice);
    }
    await new Promise((r) => setTimeout(r, 25));
  }
}

/**
 * Cetak langsung ESC/POS via Web Bluetooth (EPPOS RPP02N-CE42 / RPP02N / MTP-2 / POS-58 BLE).
 */
export async function printEscPosViaBluetooth(rawReceipt) {
  if (!isDirectBluetoothSupported()) {
    throw new Error('Browser ini belum mendukung Web Bluetooth. Gunakan Chrome/Edge terbaru atau tombol Cetak Struk (58mm).');
  }

  const bytes = buildEscPos58mmBytes(rawReceipt);

  // Gunakan koneksi BLE yang sudah terhubung di sesi ini jika masih aktif
  if (cachedBleCharacteristic?.service?.device?.gatt?.connected) {
    try {
      await writeChunkedBle(cachedBleCharacteristic, bytes);
      return { ok: true, mode: 'bluetooth', deviceName: cachedBleDeviceName };
    } catch {
      cachedBleCharacteristic = null;
      cachedBleDeviceName = '';
    }
  }

  // Daftar UUID GATT standar printer thermal 58mm (termasuk varian BLE EPPOS RPP02N / RPP02N-CE42)
  const knownServices = [
    '000018f0-0000-1000-8000-00805f9b34fb',
    'e7810a71-73ae-499d-8c15-faa9aef0c3f2',
    '49535343-fe7d-4ae5-8fa9-9fafd205e455',
    '0000ff00-0000-1000-8000-00805f9b34fb',
    '0000ffe0-0000-1000-8000-00805f9b34fb',
    '0000fee7-0000-1000-8000-00805f9b34fb',
    '0000ae30-0000-1000-8000-00805f9b34fb',
    'bef8d6c9-9c21-4c9e-b632-bd58c1009f9f'
  ];

  const device = await navigator.bluetooth.requestDevice({
    acceptAllDevices: true,
    optionalServices: knownServices
  });

  const server = await device.gatt.connect();
  let writableChar = null;

  for (const svcUuid of knownServices) {
    try {
      const service = await server.getPrimaryService(svcUuid);
      const chars = await service.getCharacteristics();
      const found = chars.find(
        (c) => c.properties?.write || c.properties?.writeWithoutResponse
      );
      if (found) {
        writableChar = found;
        break;
      }
    } catch {
      // Lanjut cek service berikutnya
    }
  }

  if (!writableChar) {
    throw new Error(
      'EPPOS RPP02N di Windows menggunakan Bluetooth Classic (SPP/COM), bukan BLE. Klik tombol "Direct BT / USB (COM)" lalu pilih "Standard Serial over Bluetooth link (COM...)".'
    );
  }

  cachedBleCharacteristic = writableChar;
  cachedBleDeviceName = device.name || 'EPPOS RPP02N';
  await writeChunkedBle(writableChar, bytes);
  return { ok: true, mode: 'bluetooth', deviceName: cachedBleDeviceName };
}

/**
 * Cetak langsung ESC/POS via USB / Bluetooth Virtual COM Port (Web Serial API — sangat stabil untuk EPPOS RPP02N-CE42 di Windows!).
 */
export async function printEscPosViaSerial(rawReceipt) {
  if (!isDirectSerialSupported()) {
    throw new Error('Browser ini belum mendukung Web Serial. Gunakan Chrome/Edge di PC/Laptop atau tombol Cetak Struk (58mm).');
  }

  const bytes = buildEscPos58mmBytes(rawReceipt);
  let port = cachedSerialPort;

  if (!port) {
    port = await navigator.serial.requestPort();
  }

  try {
    if (!port.readable && !port.writable) {
      await port.open({ baudRate: 9600 });
    }
  } catch (openErr) {
    cachedSerialPort = null;
    await port.close?.().catch(() => {});
    const detail = openErr?.message || 'Port COM tidak dapat dibuka';
    throw new Error(
      `Gagal membuka printer (${detail}). Klik tombol lagi lalu pilih "RPP02N-CE42 - Paired" atau port COM/USB aktif printer, dan pastikan printer menyala.`,
      { cause: openErr }
    );
  }

  // Simpan cache port HANYA setelah port berhasil dibuka agar tidak terkunci di port yang salah
  cachedSerialPort = port;

  const writer = port.writable.getWriter();
  try {
    // Kirim per 128 byte agar buffer EPPOS RPP02N tidak overflow
    for (let i = 0; i < bytes.length; i += 128) {
      await writer.write(bytes.slice(i, i + 128));
      await new Promise((r) => setTimeout(r, 15));
    }
  } catch (writeErr) {
    cachedSerialPort = null;
    throw writeErr;
  } finally {
    try {
      writer.releaseLock();
    } catch {
      // Abaikan jika lock sudah dilepas
    }
    // Beri jeda 250ms agar data Bluetooth SPP terkirim tuntas lalu lepas port agar tidak bentrok dengan driver Windows
    await new Promise((r) => setTimeout(r, 250));
    await port.close?.().catch(() => {});
  }

  return { ok: true, mode: 'serial' };
}
