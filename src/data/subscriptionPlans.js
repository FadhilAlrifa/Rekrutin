import { Store, Layers, Building2 } from 'lucide-react';

export const FREE_TRIAL_DAYS = 14;
export const FREE_TRIAL_PLAN_ID = 'pro';

// Ganti nomor WhatsApp & info rekening di bawah dengan data resmi Tim STOCKO sebelum go-live
export const STOCKO_BILLING_CONTACT = {
  whatsappNumber: '6281244007900',
  adminLabel: 'Admin Billing STOCKO'
};

export const BILLING_CYCLES = {
  monthly: {
    id: 'monthly',
    label: 'Bulanan',
    shortLabel: '/ bulan',
    durationDays: 30,
    badge: ''
  },
  yearly: {
    id: 'yearly',
    label: 'Tahunan',
    shortLabel: '/ tahun',
    durationDays: 365,
    badge: 'Diskon 20%'
  }
};

export const SUBSCRIPTION_PAYMENT_METHODS = [
  {
    id: 'qris',
    title: 'QRIS Instan',
    desc: 'Scan QRIS dari semua e-wallet & mobile banking (BCA, Mandiri, BRI, BNI, GoPay, OVO, Dana).',
    accountLabel: 'QRIS Merchant STOCKO POS (PT Stocko Inovasi Nusantara)',
    accountDetail: 'NMID: ID1026000849120 • Scan QRIS di bawah atau transfer nominal persis'
  },
  {
    id: 'va_bank',
    title: 'Transfer Bank / Virtual Account',
    desc: 'Transfer melalui BCA, Mandiri, BRI, atau BNI dengan verifikasi nomor referensi.',
    accountLabel: 'Bank BCA — Virtual Account STOCKO',
    accountDetail: '8801 0812 4400 7900 a.n. STOCKO POS INDONESIA'
  },
  {
    id: 'ewallet',
    title: 'E-Wallet (GoPay / OVO / Dana)',
    desc: 'Pembayaran praktis langsung dari saldo e-wallet usaha Anda.',
    accountLabel: 'GoPay / OVO / Dana Bisnis STOCKO',
    accountDetail: '0812-4400-7900 a.n. STOCKO BILLING'
  }
];

export const SUBSCRIPTION_PLANS = [
  {
    id: 'starter',
    name: 'Paket Starter',
    subtitle: 'Kasir & Kuota Stok Menu',
    price: 'Rp79.000',
    period: '/ bulan',
    monthlyPrice: 79000,
    yearlyPrice: 758400,
    yearlySavings: 189600,
    icon: Store,
    target: 'Kedai kecil, booth minuman, atau toko pemula yang butuh kasir cepat dengan kontrol kuota porsi per menu.',
    highlight: false,
    included: [
      'Kasir POS lengkap (Tunai, QRIS, Kartu, & catatan dapur)',
      'Cetak struk transaksi langsung tanpa tab baru',
      'Kuota porsi/stok per menu (berkurang otomatis saat terjual & peringatan menipis)',
      'Laporan penjualan harian & unduh rekap CSV',
      'Akses untuk 1 Admin & maks. 1 Kasir'
    ],
    excluded: [
      'Potong stok bahan baku otomatis sesuai resep (BOM)',
      'Pengingat bahan kedaluwarsa (FEFO) & akun Stocker gudang',
      'Pesan mandiri dari meja (QR), Bayar Nanti (Open Bill), & Saran AI'
    ]
  },
  {
    id: 'pro',
    name: 'Paket Pro / Business',
    subtitle: 'Smart Inventory & Automated BOM',
    price: 'Rp199.000',
    period: '/ bulan',
    monthlyPrice: 199000,
    yearlyPrice: 1910400,
    yearlySavings: 477600,
    icon: Layers,
    target: 'Kafe, restoran menengah, atau kedai dengan inventaris bahan baku aktif yang ingin mencegah kerugian & food waste.',
    highlight: true,
    included: [
      'Real-Time Automated BOM Engine (konversi gram/ml ke kg/liter presisi 3 desimal)',
      'Cross-Menu Validation (cegah pesanan jika stok bahan gudang kurang)',
      'FIFO/FEFO Early Warning (peringatan bahan ≤ 30 hari & stok kritis)',
      'Modul Self-Order Kiosk (pesan mandiri dari meja pelanggan)',
      'Full RBAC: Superadmin, Kasir POS, dan Stocker Gudang',
      'Advanced Reporting (4 metrik utama, tren, produk terlaris, metode bayar, & CSV)'
    ],
    excluded: [
      'Manajemen Multi-Outlet & Central Kitchen Sync',
      'Advanced Log Mutasi Stok Antar-Cabang'
    ]
  },
  {
    id: 'enterprise',
    name: 'Paket Enterprise / Franchise',
    subtitle: 'Multi-Outlet & Central Kitchen',
    price: 'Rp349.000',
    period: '/ outlet / bln',
    monthlyPrice: 349000,
    yearlyPrice: 3350400,
    yearlySavings: 837600,
    icon: Building2,
    target: 'Bisnis F&B berantai, waralaba (franchise), atau cloud kitchen dengan banyak cabang dan gudang pusat.',
    highlight: false,
    included: [
      'Seluruh fitur lengkap dari Paket Pro / Business',
      'Manajemen Multi-Outlet (inventaris & laporan terpusat semua cabang)',
      'Central Kitchen Integration (sinkronisasi pasokan gudang pusat ke gerai)',
      'Advanced Log Mutasi Stok (pelacakan riwayat keluar-masuk antar-cabang)',
      'Akun karyawan tanpa batas & Dukungan teknis prioritas 24/7'
    ],
    excluded: []
  }
];

export function formatRupiah(amount) {
  return `Rp${Math.max(0, Math.round(Number(amount) || 0)).toLocaleString('id-ID')}`;
}

export function getSubscriptionPlanById(planId) {
  return SUBSCRIPTION_PLANS.find((p) => p.id === planId) || SUBSCRIPTION_PLANS[1];
}

export function getSubscriptionPlanPrice(planId, billingCycle = 'monthly') {
  const plan = getSubscriptionPlanById(planId);
  const isYearly = billingCycle === 'yearly';
  const totalAmount = isYearly ? plan.yearlyPrice : plan.monthlyPrice;
  const originalTotalAmount = isYearly ? plan.monthlyPrice * 12 : plan.monthlyPrice;
  const monthlyEquivalent = isYearly ? Math.round(plan.yearlyPrice / 12) : plan.monthlyPrice;
  return {
    plan,
    billingCycle: isYearly ? 'yearly' : 'monthly',
    totalAmount,
    originalTotalAmount,
    discountPct: isYearly ? 20 : 0,
    monthlyEquivalent,
    savingsAmount: isYearly ? plan.yearlySavings : 0,
    durationDays: isYearly ? 365 : 30,
    periodLabel: isYearly ? '/ tahun' : plan.id === 'enterprise' ? '/ outlet / bln' : '/ bulan'
  };
}

export function buildWhatsAppPaymentConfirmationUrl({
  invoiceId = '',
  planId = 'pro',
  billingCycle = 'monthly',
  amount = 0,
  businessName = 'Usaha Saya',
  paymentMethod = 'qris',
  paymentReference = ''
} = {}) {
  const plan = getSubscriptionPlanById(planId);
  const pmLabel =
    SUBSCRIPTION_PAYMENT_METHODS.find((m) => m.id === paymentMethod)?.title || paymentMethod;
  const cycleLabel = billingCycle === 'yearly' ? 'Tahunan (365 hari)' : 'Bulanan (30 hari)';
  const lines = [
    `Halo ${STOCKO_BILLING_CONTACT.adminLabel}, saya ingin konfirmasi pembayaran langganan STOCKO:`,
    `- Invoice: ${invoiceId}`,
    `- Nama Usaha: ${businessName}`,
    `- Paket: ${plan.name} (${cycleLabel})`,
    `- Nominal: ${formatRupiah(amount)}`,
    `- Metode: ${pmLabel}`,
    ...(paymentReference ? [`- Referensi Transfer: ${paymentReference}`] : []),
    '',
    'Berikut saya lampirkan bukti pembayarannya. Mohon bantu aktivasi akun kami. Terima kasih.'
  ];
  const digits = String(STOCKO_BILLING_CONTACT.whatsappNumber || '').replace(/[^0-9]/g, '');
  return `https://wa.me/${digits}?text=${encodeURIComponent(lines.join('\n'))}`;
}

