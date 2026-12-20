import QRCode from 'qrcode';

function drawRoundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawWrappedLines(ctx, text, x, startY, maxWidth, lineHeight) {
  const words = String(text || '').trim().split(/\s+/);
  let line = '';
  let y = startY;
  for (let i = 0; i < words.length; i += 1) {
    const candidate = line ? `${line} ${words[i]}` : words[i];
    if (ctx.measureText(candidate).width > maxWidth && line) {
      ctx.fillText(line, x, y);
      line = words[i];
      y += lineHeight;
    } else {
      line = candidate;
    }
  }
  if (line) {
    ctx.fillText(line, x, y);
  }
  return y;
}

function loadImage(src) {
  return new Promise((resolve) => {
    if (!src) {
      resolve(null);
      return;
    }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function extractTableHeroNumber(tableLabel = '') {
  const clean = String(tableLabel || '').trim();
  if (!clean) return 'QR';
  const match = clean.match(/(\d+)/);
  if (match) return match[1].padStart(2, '0');
  return clean.slice(0, 6).toUpperCase();
}

function drawStepPhoneIcon(ctx, x, y) {
  ctx.save();
  ctx.translate(x, y);
  // Frame ponsel
  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = '#141414';
  ctx.lineWidth = 7;
  drawRoundedRect(ctx, 18, 4, 96, 152, 20);
  ctx.fill();
  ctx.stroke();

  // Speaker bar
  ctx.beginPath();
  ctx.moveTo(50, 24);
  ctx.lineTo(82, 24);
  ctx.strokeStyle = '#141414';
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.stroke();

  // Mini QR amber di layar ponsel
  ctx.fillStyle = '#FEF3C7';
  ctx.strokeStyle = '#F59E0B';
  ctx.lineWidth = 5;
  drawRoundedRect(ctx, 36, 46, 60, 60, 10);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#141414';
  ctx.fillRect(48, 58, 14, 14);
  ctx.fillRect(70, 58, 14, 14);
  ctx.fillRect(48, 80, 14, 14);
  ctx.fillStyle = '#D97706';
  ctx.fillRect(70, 80, 14, 14);

  // Tombol bawah
  ctx.beginPath();
  ctx.arc(66, 132, 7, 0, Math.PI * 2);
  ctx.fillStyle = '#141414';
  ctx.fill();
  ctx.restore();
}

function drawStepMenuIcon(ctx, x, y) {
  ctx.save();
  ctx.translate(x, y);
  // Kartu menu
  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = '#141414';
  ctx.lineWidth = 7;
  drawRoundedRect(ctx, 12, 12, 102, 132, 18);
  ctx.fill();
  ctx.stroke();

  // Garis menu
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#F59E0B';
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.moveTo(34, 48);
  ctx.lineTo(92, 48);
  ctx.stroke();

  ctx.strokeStyle = '#141414';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(34, 78);
  ctx.lineTo(88, 78);
  ctx.moveTo(34, 106);
  ctx.lineTo(70, 106);
  ctx.stroke();

  // Badge centang Solid Amber
  ctx.beginPath();
  ctx.arc(102, 126, 28, 0, Math.PI * 2);
  ctx.fillStyle = '#F59E0B';
  ctx.fill();
  ctx.strokeStyle = '#141414';
  ctx.lineWidth = 6;
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(90, 126);
  ctx.lineTo(98, 135);
  ctx.lineTo(115, 117);
  ctx.strokeStyle = '#141414';
  ctx.lineWidth = 7;
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.restore();
}

function drawStepServeIcon(ctx, x, y) {
  ctx.save();
  ctx.translate(x, y);
  // Kubah saji (cloche)
  ctx.beginPath();
  ctx.arc(66, 104, 48, Math.PI, 0, false);
  ctx.closePath();
  ctx.fillStyle = '#FEF3C7';
  ctx.fill();
  ctx.strokeStyle = '#141414';
  ctx.lineWidth = 7;
  ctx.stroke();

  // Pegangan atas
  ctx.beginPath();
  ctx.arc(66, 46, 11, 0, Math.PI * 2);
  ctx.fillStyle = '#F59E0B';
  ctx.fill();
  ctx.strokeStyle = '#141414';
  ctx.lineWidth = 6;
  ctx.stroke();

  // Baki bawah
  ctx.fillStyle = '#141414';
  drawRoundedRect(ctx, 8, 104, 116, 18, 9);
  ctx.fill();

  // Garis aksen gerak halus
  ctx.strokeStyle = '#F59E0B';
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(26, 140);
  ctx.lineTo(106, 140);
  ctx.stroke();
  ctx.restore();
}

function drawTablePinIcon(ctx, x, y) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = '#F59E0B';
  drawRoundedRect(ctx, 0, 0, 76, 76, 20);
  ctx.fill();

  // Meja kecil + tanda centang/pin
  ctx.strokeStyle = '#141414';
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(16, 32);
  ctx.lineTo(60, 32);
  ctx.moveTo(24, 32);
  ctx.lineTo(24, 58);
  ctx.moveTo(52, 32);
  ctx.lineTo(52, 58);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(38, 19, 6, 0, Math.PI * 2);
  ctx.fillStyle = '#141414';
  ctx.fill();
  ctx.restore();
}

/**
 * Merender poster QR Meja ukuran ISO A4 asli (2480 x 3508 px @ 300 DPI / 210 x 297 mm).
 * Estetika Specialty Cafe Standee + Swiss Editorial (berlogo resmi Stocko, ikon vektor tajam,
 * komposisi seimbang, tanpa gradien & tanpa tampilan generik).
 */
export async function renderTableQrPosterA4({
  qrUrl,
  storeName = 'Stocko',
  tableLabel = 'Meja 04',
  logoSrc = '/logo-stocko-full.png'
}) {
  if (!qrUrl) return '';

  const qrDataUrl = await QRCode.toDataURL(qrUrl, {
    width: 1024,
    margin: 2,
    errorCorrectionLevel: 'H',
    color: { dark: '#141414', light: '#FFFFFF' }
  });

  const [qrImg, logoImg] = await Promise.all([loadImage(qrDataUrl), loadImage(logoSrc)]);

  const W = 2480;
  const H = 3508;
  const OUTER = 96;
  const CARD_X = OUTER;
  const CARD_Y = OUTER;
  const CARD_W = W - OUTER * 2;
  const CARD_H = H - OUTER * 2;
  const PAD = 112;
  const LEFT = CARD_X + PAD;
  const RIGHT = CARD_X + CARD_W - PAD;
  const CONTENT_W = RIGHT - LEFT;

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const safeStore = String(storeName || 'Stocko').trim().slice(0, 28);
  const safeTable = String(tableLabel || '').trim();
  const tableNum = extractTableHeroNumber(safeTable);
  const tableFullUpper = safeTable ? safeTable.toUpperCase() : 'PILIH MEJA';

  // 1. Latar Kertas Hangat (#F6F4EF) + Kartu Putih Mengambang (#FFFFFF)
  ctx.fillStyle = '#F6F4EF';
  ctx.fillRect(0, 0, W, H);

  ctx.fillStyle = '#FFFFFF';
  drawRoundedRect(ctx, CARD_X, CARD_Y, CARD_W, CARD_H, 68);
  ctx.fill();
  ctx.strokeStyle = '#E5E2DC';
  ctx.lineWidth = 5;
  drawRoundedRect(ctx, CARD_X, CARD_Y, CARD_W, CARD_H, 68);
  ctx.stroke();

  // Pita aksen Solid Amber bersih di puncak kartu
  ctx.save();
  drawRoundedRect(ctx, CARD_X, CARD_Y, CARD_W, CARD_H, 68);
  ctx.clip();
  ctx.fillStyle = '#F59E0B';
  ctx.fillRect(CARD_X, CARD_Y, CARD_W, 28);
  ctx.restore();

  // 2. MASTHEAD: Logo Resmi Stocko (Kiri) + Lencana Nomor Meja Kontras Tinggi (Kanan)
  const topY = CARD_Y + 96;
  if (logoImg && logoImg.width > 0 && logoImg.height > 0) {
    const logoH = 260;
    const aspect = logoImg.width / logoImg.height;
    const logoW = Math.min(540, logoH * aspect);
    const drawnH = logoW / aspect;
    ctx.drawImage(logoImg, LEFT - 22, topY - 12, logoW, drawnH);
  } else {
    ctx.fillStyle = '#141414';
    ctx.font = '900 104px system-ui, -apple-system, Segoe UI, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('Stocko.', LEFT, topY + 34);
  }

  // Pill Nomor Meja di Kanan Atas (ringkas, tegas, seperti kafe modern)
  const pillW = 330;
  const pillH = 204;
  const pillX = RIGHT - pillW;
  const pillY = topY + 14;
  ctx.fillStyle = '#141414';
  drawRoundedRect(ctx, pillX, pillY, pillW, pillH, 34);
  ctx.fill();

  ctx.fillStyle = '#F59E0B';
  drawRoundedRect(ctx, pillX, pillY, 22, pillH, 11);
  ctx.fill();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#A1A1AA';
  ctx.font = '700 28px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText('MEJA', pillX + pillW / 2 + 8, pillY + 56);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '900 108px system-ui, -apple-system, Segoe UI, sans-serif';
  ctx.fillText(tableNum, pillX + pillW / 2 + 8, pillY + 138);

  // Garis pemisah tipis
  const divider1Y = topY + 308;
  ctx.fillStyle = '#E5E2DC';
  ctx.fillRect(LEFT, divider1Y, CONTENT_W, 4);

  // 3. HERO BANNER TENGAH: PESAN DI SINI / TANPA ANTRI (Terbaca dari 3 Meter!)
  const heroCenterX = W / 2;
  const heroTop = divider1Y + 86;

  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#B45309';
  ctx.font = '800 34px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText(`${safeStore.toUpperCase()}  •  SELF-ORDER`, heroCenterX, heroTop);

  // Kotak Bingkai Tipografi "PESAN DI SINI"
  const titleBoxW = 1440;
  const titleBoxH = 204;
  const titleBoxX = heroCenterX - titleBoxW / 2;
  const titleBoxY = heroTop + 70;
  ctx.fillStyle = '#FFFFFF';
  drawRoundedRect(ctx, titleBoxX, titleBoxY, titleBoxW, titleBoxH, 32);
  ctx.fill();
  ctx.strokeStyle = '#141414';
  ctx.lineWidth = 10;
  drawRoundedRect(ctx, titleBoxX, titleBoxY, titleBoxW, titleBoxH, 32);
  ctx.stroke();

  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#141414';
  ctx.font = '900 122px system-ui, -apple-system, Segoe UI, sans-serif';
  ctx.fillText('PESAN DI SINI', heroCenterX, titleBoxY + titleBoxH / 2 + 4);

  // Bar "TANPA ANTRI" menyatu persis di bawahnya
  const subBarW = 920;
  const subBarH = 108;
  const subBarX = heroCenterX - subBarW / 2;
  const subBarY = titleBoxY + titleBoxH - 14;
  ctx.fillStyle = '#141414';
  drawRoundedRect(ctx, subBarX, subBarY, subBarW, subBarH, 26);
  ctx.fill();

  ctx.fillStyle = '#F59E0B';
  ctx.font = '900 52px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText('TANPA ANTRI', heroCenterX, subBarY + subBarH / 2 + 2);

  // 4. BAGIAN UTAMA 2 KOLOM: QR BESAR (KIRI) + 3 LANGKAH BERIKON (KANAN)
  const coreY = subBarY + subBarH + 112;
  const qrColW = 1130;
  const innerQrPad = 48;
  const qrWhiteBox = qrColW - innerQrPad * 2;
  const qrFooterGap = 44;
  const qrFooterH = 112;
  const qrCardH = innerQrPad + qrWhiteBox + qrFooterGap + qrFooterH + innerQrPad;
  const colGap = 86;
  const rightColX = LEFT + qrColW + colGap;
  const rightColW = CONTENT_W - qrColW - colGap;

  // Kartu QR Hangat + Frame Hitam Tajam
  ctx.fillStyle = '#FAF8F4';
  drawRoundedRect(ctx, LEFT, coreY, qrColW, qrCardH, 44);
  ctx.fill();
  ctx.strokeStyle = '#E5E2DC';
  ctx.lineWidth = 4;
  drawRoundedRect(ctx, LEFT, coreY, qrColW, qrCardH, 44);
  ctx.stroke();

  ctx.fillStyle = '#FFFFFF';
  drawRoundedRect(ctx, LEFT + innerQrPad, coreY + innerQrPad, qrWhiteBox, qrWhiteBox, 32);
  ctx.fill();
  ctx.strokeStyle = '#141414';
  ctx.lineWidth = 8;
  drawRoundedRect(ctx, LEFT + innerQrPad, coreY + innerQrPad, qrWhiteBox, qrWhiteBox, 32);
  ctx.stroke();

  if (qrImg) {
    const qrDraw = qrWhiteBox - 80;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(
      qrImg,
      LEFT + innerQrPad + 40,
      coreY + innerQrPad + 40,
      qrDraw,
      qrDraw
    );
    ctx.imageSmoothingEnabled = true;
  }

  // Strip gelap di bagian bawah kotak QR
  const qrFooterY = coreY + innerQrPad + qrWhiteBox + qrFooterGap;
  ctx.fillStyle = '#141414';
  drawRoundedRect(ctx, LEFT + innerQrPad, qrFooterY, qrWhiteBox, qrFooterH, 24);
  ctx.fill();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 38px system-ui, -apple-system, Segoe UI, sans-serif';
  ctx.fillText('SCAN DENGAN KAMERA HP', LEFT + qrColW / 2, qrFooterY + qrFooterH / 2 + 2);

  // KOLOM KANAN: 3 LANGKAH VISUAL (Ikon Vektor + Tipografi Ringkas, Tanpa Dinding Teks)
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#71717A';
  ctx.font = '800 32px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText('3 LANGKAH MUDAH', rightColX, coreY + 12);

  ctx.fillStyle = '#F59E0B';
  ctx.fillRect(rightColX, coreY + 62, 108, 8);

  const visualSteps = [
    {
      num: '1',
      badge: 'SCAN',
      badgeDark: true,
      title: 'QR Code',
      sub: 'Arahkan kamera HP lalu ketuk tautan menu.',
      drawIcon: drawStepPhoneIcon
    },
    {
      num: '2',
      badge: 'PILIH MENU',
      badgeDark: true,
      title: '& Catatan',
      sub: 'Atur porsi, level gula, es, atau topping.',
      drawIcon: drawStepMenuIcon
    },
    {
      num: '3',
      badge: 'DIANTAR',
      badgeDark: false,
      title: 'Ke Meja Anda',
      sub: 'Pesanan masuk kasir & segera disiapkan.',
      drawIcon: drawStepServeIcon
    }
  ];

  const stepStartY = coreY + 128;
  const stepHeight = 408;

  visualSteps.forEach((st, idx) => {
    const sy = stepStartY + idx * stepHeight;

    // Lingkaran nomor Solid Amber
    ctx.beginPath();
    ctx.arc(rightColX + 36, sy + 76, 36, 0, Math.PI * 2);
    ctx.fillStyle = '#F59E0B';
    ctx.fill();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#141414';
    ctx.font = '900 40px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText(st.num, rightColX + 36, sy + 78);

    // Ikon vektor bersih di sebelah nomor
    st.drawIcon(ctx, rightColX + 94, sy + 2);

    // Label langkah besar + subjudul pendek
    const textX = rightColX + 252;
    const textMaxW = rightColW - 252;

    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.font = '900 42px system-ui, -apple-system, Segoe UI, sans-serif';
    const badgeMetrics = ctx.measureText(st.badge);
    const badgePadX = 28;
    const badgeW = badgeMetrics.width + badgePadX * 2;
    const badgeH = 74;

    ctx.fillStyle = st.badgeDark ? '#141414' : '#F59E0B';
    drawRoundedRect(ctx, textX, sy + 10, badgeW, badgeH, 18);
    ctx.fill();

    ctx.fillStyle = st.badgeDark ? '#F59E0B' : '#141414';
    ctx.fillText(st.badge, textX + badgePadX, sy + 49);

    ctx.textBaseline = 'top';
    ctx.fillStyle = '#141414';
    ctx.font = '800 46px system-ui, -apple-system, Segoe UI, sans-serif';
    ctx.fillText(st.title, textX, sy + 104);

    ctx.fillStyle = '#52525B';
    ctx.font = '500 32px system-ui, -apple-system, Segoe UI, sans-serif';
    drawWrappedLines(ctx, st.sub, textX, sy + 168, textMaxW, 46);

    // Garis pemisah antar langkah
    if (idx < visualSteps.length - 1) {
      ctx.fillStyle = '#E5E2DC';
      ctx.fillRect(rightColX, sy + stepHeight - 54, rightColW, 3);
    }
  });

  // 5. BAND BAWAH: CATATAN MEJA (KIRI) + ANGKA MEJA BESAR (KANAN)
  const bottomBandY = coreY + qrCardH + 104;
  ctx.fillStyle = '#E5E2DC';
  ctx.fillRect(LEFT, bottomBandY, CONTENT_W, 4);

  const anchorRowY = bottomBandY + 86;
  const noticeW = 1320;
  const noticeH = 480;

  // Kartu Catatan Meja
  ctx.fillStyle = '#FFFBEB';
  drawRoundedRect(ctx, LEFT, anchorRowY, noticeW, noticeH, 36);
  ctx.fill();
  ctx.strokeStyle = '#FDE68A';
  ctx.lineWidth = 4;
  drawRoundedRect(ctx, LEFT, anchorRowY, noticeW, noticeH, 36);
  ctx.stroke();

  // Aksen kiri Solid Amber
  ctx.fillStyle = '#F59E0B';
  drawRoundedRect(ctx, LEFT, anchorRowY, 20, noticeH, 10);
  ctx.fill();

  drawTablePinIcon(ctx, LEFT + 64, anchorRowY + 64);

  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#141414';
  ctx.font = '800 46px system-ui, -apple-system, Segoe UI, sans-serif';
  ctx.fillText('Mohon tidak memindahkan kartu meja', LEFT + 172, anchorRowY + 66);

  ctx.fillStyle = '#52525B';
  ctx.font = '500 34px system-ui, -apple-system, Segoe UI, sans-serif';
  drawWrappedLines(
    ctx,
    `QR ini terhubung otomatis ke ${safeTable || 'meja ini'} di sistem kasir agar pesanan Anda langsung diantar ke tempat yang tepat.`,
    LEFT + 172,
    anchorRowY + 144,
    noticeW - 228,
    52
  );

  // Strip informasi ringkas di bawah catatan
  const noteDividerY = anchorRowY + 344;
  ctx.fillStyle = '#FDE68A';
  ctx.fillRect(LEFT + 64, noteDividerY, noticeW - 120, 3);

  ctx.fillStyle = '#92400E';
  ctx.font = '700 30px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText('TANPA INSTAL APLIKASI   •   LANGSUNG DARI BROWSER HP', LEFT + 64, noteDividerY + 46);

  // Anchor Nomor Meja Besar (Kanan Bawah — menonjol seperti referensi kafe modern)
  const stampX = LEFT + noticeW + 64;
  const stampW = CONTENT_W - noticeW - 64;
  const stampH = noticeH;

  ctx.fillStyle = '#FAF8F4';
  drawRoundedRect(ctx, stampX, anchorRowY, stampW, stampH, 36);
  ctx.fill();
  ctx.strokeStyle = '#141414';
  ctx.lineWidth = 7;
  drawRoundedRect(ctx, stampX, anchorRowY, stampW, stampH, 36);
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#71717A';
  ctx.font = '800 32px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText('NOMOR MEJA', stampX + stampW / 2, anchorRowY + 52);

  ctx.fillStyle = '#141414';
  ctx.font = '900 242px system-ui, -apple-system, Segoe UI, sans-serif';
  ctx.fillText(tableNum, stampX + stampW / 2, anchorRowY + 114);

  // Garis aksen amber tegas di bawah angka meja
  ctx.fillStyle = '#F59E0B';
  drawRoundedRect(ctx, stampX + stampW / 2 - 160, anchorRowY + stampH - 52, 320, 16, 8);
  ctx.fill();

  // 6. FOOTER TENANG DI PALING BAWAH
  const footerY = CARD_Y + CARD_H - 96;
  ctx.fillStyle = '#E5E2DC';
  ctx.fillRect(LEFT, footerY - 46, CONTENT_W, 2);

  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#71717A';
  ctx.font = '600 28px system-ui, -apple-system, Segoe UI, sans-serif';
  ctx.fillText(
    `Tanpa instal aplikasi • ${tableFullUpper} • Powered by Stocko.`,
    LEFT,
    footerY + 10
  );

  ctx.textAlign = 'right';
  ctx.fillStyle = '#52525B';
  ctx.font = '700 28px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText('stocko-duluinnovation.vercel.app', RIGHT, footerY + 10);

  return canvas.toDataURL('image/png');
}
