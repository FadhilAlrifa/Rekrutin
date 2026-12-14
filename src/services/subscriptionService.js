import { supabase } from './supabaseClient';
import {
  FREE_TRIAL_DAYS,
  FREE_TRIAL_PLAN_ID,
  getSubscriptionPlanPrice
} from '../data/subscriptionPlans';

const SUB_LOCAL_PREFIX = 'stocko_subscription_v1';
const INV_LOCAL_PREFIX = 'stocko_subscription_invoices_v1';

const DAY_MS = 86400000;

function readJson(key, fallback) {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function writeJson(key, value) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Abaikan kuota penuh
  }
}

function getSubKey(companyId) {
  return `${SUB_LOCAL_PREFIX}:${String(companyId || 'default')}`;
}

function getInvKey(companyId) {
  return `${INV_LOCAL_PREFIX}:${String(companyId || 'default')}`;
}

export function normalizeSubscriptionRow(row = {}) {
  const nowIso = new Date().toISOString();
  const defaultEndIso = new Date(Date.now() + FREE_TRIAL_DAYS * DAY_MS).toISOString();
  const rawMethod = String(row.payment_method || row.paymentMethod || 'qris').toLowerCase();
  const normalizedMethod = rawMethod === 'qris_ewallet' ? 'qris' : rawMethod;
  return {
    companyId: String(row.company_id || row.companyId || 'SIM-COMPANY'),
    planId: row.plan_id || row.planId || FREE_TRIAL_PLAN_ID,
    preferredPlanId: row.preferred_plan_id || row.preferredPlanId || row.plan_id || row.planId || FREE_TRIAL_PLAN_ID,
    billingCycle: (row.billing_cycle || row.billingCycle) === 'yearly' ? 'yearly' : 'monthly',
    status: row.status || 'trialing',
    trialStartedAt: row.trial_started_at || row.trialStartedAt || nowIso,
    trialEndsAt: row.trial_ends_at || row.trialEndsAt || defaultEndIso,
    currentPeriodStart: row.current_period_start || row.currentPeriodStart || nowIso,
    currentPeriodEnd: row.current_period_end || row.currentPeriodEnd || defaultEndIso,
    paymentMethod: normalizedMethod,
    lastPaidAt: row.last_paid_at || row.lastPaidAt || null,
    serverNow: row.server_now || row.serverNow || null
  };
}

export function normalizeInvoiceRow(row = {}) {
  return {
    id: String(row.id || `INV-${Date.now()}`),
    companyId: String(row.company_id || row.companyId || 'SIM-COMPANY'),
    planId: row.plan_id || row.planId || 'pro',
    billingCycle: (row.billing_cycle || row.billingCycle) === 'yearly' ? 'yearly' : 'monthly',
    amount: Math.max(0, Number(row.amount) || 0),
    paymentMethod: row.payment_method || row.paymentMethod || 'qris',
    paymentProvider: row.payment_provider || row.paymentProvider || 'manual_qris',
    paymentReference: row.payment_reference || row.paymentReference || '',
    status: row.status || 'pending',
    periodDays: Number(row.period_days || row.periodDays) || 30,
    paidAt: row.paid_at || row.paidAt || null,
    createdAt: row.created_at || row.createdAt || new Date().toISOString()
  };
}

/**
 * Evaluasi status langganan, sisa hari, dan kondisi hard-lock.
 * Menggunakan waktu server (`serverNow`) bila tersedia agar tidak terpengaruh jam lokal perangkat.
 */
export function evaluateSubscriptionState(subscription, explicitNowMs = null) {
  if (!subscription) {
    return {
      status: 'trialing',
      isTrialing: true,
      isActive: false,
      isExpired: false,
      isLocked: false,
      daysRemaining: FREE_TRIAL_DAYS,
      hoursRemaining: FREE_TRIAL_DAYS * 24,
      effectivePlanId: FREE_TRIAL_PLAN_ID,
      preferredPlanId: FREE_TRIAL_PLAN_ID,
      billingCycle: 'monthly',
      periodEndIso: new Date(Date.now() + FREE_TRIAL_DAYS * DAY_MS).toISOString(),
      shouldShowReminder: true
    };
  }

  const normalized = normalizeSubscriptionRow(subscription);
  const nowMs =
    explicitNowMs !== null
      ? explicitNowMs
      : normalized.serverNow
      ? new Date(normalized.serverNow).getTime()
      : Date.now();
  const endMs = new Date(normalized.currentPeriodEnd).getTime();
  const diffMs = Number.isFinite(endMs) ? endMs - nowMs : 0;

  const isExpired = normalized.status === 'expired' || diffMs <= 0;
  const isTrialing = !isExpired && normalized.status === 'trialing';
  const isActive = !isExpired && normalized.status === 'active';
  const daysRemaining = isExpired ? 0 : Math.max(1, Math.ceil(diffMs / DAY_MS));
  const hoursRemaining = isExpired ? 0 : Math.max(1, Math.ceil(diffMs / 3600000));

  return {
    status: isExpired ? 'expired' : normalized.status,
    isTrialing,
    isActive,
    isExpired,
    isLocked: isExpired,
    daysRemaining,
    hoursRemaining,
    effectivePlanId: normalized.planId,
    preferredPlanId: normalized.preferredPlanId,
    billingCycle: normalized.billingCycle,
    periodEndIso: normalized.currentPeriodEnd,
    paymentMethod: normalized.paymentMethod,
    shouldShowReminder: !isExpired && (isTrialing || daysRemaining <= 7)
  };
}

/**
 * Buat preset langganan untuk Mode Simulasi / Demo cepat 1-klik.
 */
export function buildSimulationSubscriptionPreset(presetId = 'trial_14', activePlanId = 'pro') {
  const now = Date.now();
  const plan = ['starter', 'pro', 'enterprise'].includes(activePlanId) ? activePlanId : 'pro';

  if (presetId === 'expired') {
    const expiredIso = new Date(now - 2 * 3600000).toISOString();
    return normalizeSubscriptionRow({
      companyId: 'SIM-COMPANY',
      planId: plan,
      preferredPlanId: plan,
      billingCycle: 'monthly',
      status: 'expired',
      trialStartedAt: new Date(now - 15 * DAY_MS).toISOString(),
      trialEndsAt: expiredIso,
      currentPeriodStart: new Date(now - 15 * DAY_MS).toISOString(),
      currentPeriodEnd: expiredIso,
      paymentMethod: 'qris',
      serverNow: new Date(now).toISOString()
    });
  }

  if (presetId === 'trial_expiring') {
    const endIso = new Date(now + 2 * DAY_MS).toISOString();
    return normalizeSubscriptionRow({
      companyId: 'SIM-COMPANY',
      planId: plan,
      preferredPlanId: plan,
      billingCycle: 'monthly',
      status: 'trialing',
      trialStartedAt: new Date(now - 12 * DAY_MS).toISOString(),
      trialEndsAt: endIso,
      currentPeriodStart: new Date(now - 12 * DAY_MS).toISOString(),
      currentPeriodEnd: endIso,
      paymentMethod: 'qris',
      serverNow: new Date(now).toISOString()
    });
  }

  if (presetId === 'active_monthly') {
    const endIso = new Date(now + 30 * DAY_MS).toISOString();
    return normalizeSubscriptionRow({
      companyId: 'SIM-COMPANY',
      planId: plan,
      preferredPlanId: plan,
      billingCycle: 'monthly',
      status: 'active',
      trialStartedAt: new Date(now - 14 * DAY_MS).toISOString(),
      trialEndsAt: new Date(now).toISOString(),
      currentPeriodStart: new Date(now).toISOString(),
      currentPeriodEnd: endIso,
      paymentMethod: 'qris',
      lastPaidAt: new Date(now).toISOString(),
      serverNow: new Date(now).toISOString()
    });
  }

  if (presetId === 'active_yearly') {
    const endIso = new Date(now + 365 * DAY_MS).toISOString();
    return normalizeSubscriptionRow({
      companyId: 'SIM-COMPANY',
      planId: plan,
      preferredPlanId: plan,
      billingCycle: 'yearly',
      status: 'active',
      trialStartedAt: new Date(now - 14 * DAY_MS).toISOString(),
      trialEndsAt: new Date(now).toISOString(),
      currentPeriodStart: new Date(now).toISOString(),
      currentPeriodEnd: endIso,
      paymentMethod: 'va_bank',
      lastPaidAt: new Date(now).toISOString(),
      serverNow: new Date(now).toISOString()
    });
  }

  // Default: trial_14 (Uji coba gratis 14 hari)
  const endIso = new Date(now + FREE_TRIAL_DAYS * DAY_MS).toISOString();
  return normalizeSubscriptionRow({
    companyId: 'SIM-COMPANY',
    planId: plan,
    preferredPlanId: plan,
    billingCycle: 'monthly',
    status: 'trialing',
    trialStartedAt: new Date(now).toISOString(),
    trialEndsAt: endIso,
    currentPeriodStart: new Date(now).toISOString(),
    currentPeriodEnd: endIso,
    paymentMethod: 'qris',
    serverNow: new Date(now).toISOString()
  });
}

function createLocalTrialRecord(companyId, preferredPlan = 'pro', billingCycle = 'monthly', paymentMethod = 'qris') {
  const now = Date.now();
  const endIso = new Date(now + FREE_TRIAL_DAYS * DAY_MS).toISOString();
  const trialPlan = preferredPlan === 'enterprise' ? 'enterprise' : FREE_TRIAL_PLAN_ID;
  const sub = normalizeSubscriptionRow({
    companyId,
    planId: trialPlan,
    preferredPlanId: preferredPlan || FREE_TRIAL_PLAN_ID,
    billingCycle: billingCycle === 'yearly' ? 'yearly' : 'monthly',
    status: 'trialing',
    trialStartedAt: new Date(now).toISOString(),
    trialEndsAt: endIso,
    currentPeriodStart: new Date(now).toISOString(),
    currentPeriodEnd: endIso,
    paymentMethod: paymentMethod || 'qris'
  });
  writeJson(getSubKey(companyId), sub);
  return sub;
}

/**
 * Ambil atau inisialisasi langganan perusahaan dari Supabase RPC (dengan fallback lokal aman).
 */
export async function fetchOrInitCompanySubscription({
  companyId,
  preferredPlan = 'pro',
  billingCycle = 'monthly',
  paymentMethod = 'qris',
  isSimulationMode = false
} = {}) {
  if (isSimulationMode || !companyId) {
    const sub = buildSimulationSubscriptionPreset('trial_14', preferredPlan || FREE_TRIAL_PLAN_ID);
    return { subscription: sub, invoices: [], source: 'simulation' };
  }

  try {
    const { data, error } = await supabase.rpc('get_or_init_my_subscription', {
      p_preferred_plan: preferredPlan || 'pro',
      p_billing_cycle: billingCycle || 'monthly',
      p_payment_method: paymentMethod || 'qris'
    });

    if (!error && data?.subscription) {
      const subscription = normalizeSubscriptionRow({
        ...data.subscription,
        server_now: data.server_now
      });
      const invoices = Array.isArray(data.invoices)
        ? data.invoices.map(normalizeInvoiceRow)
        : [];
      writeJson(getSubKey(companyId), subscription);
      writeJson(getInvKey(companyId), invoices);
      return { subscription, invoices, source: 'supabase' };
    }
  } catch {
    // Fallback lokal jika RPC migrasi belum dijalankan di Supabase
  }

  const cached = readJson(getSubKey(companyId), null);
  const subscription = cached
    ? normalizeSubscriptionRow({ ...cached, serverNow: new Date().toISOString() })
    : createLocalTrialRecord(companyId, preferredPlan, billingCycle, paymentMethod);
  const invoices = readJson(getInvKey(companyId), []).map(normalizeInvoiceRow);
  return { subscription, invoices, source: 'local_fallback' };
}

/**
 * Buat invoice baru untuk pembayaran paket Bulanan / Tahunan.
 */
export async function createSubscriptionInvoiceRecord({
  companyId,
  planId,
  billingCycle = 'monthly',
  paymentMethod = 'qris',
  isSimulationMode = false
}) {
  const pricing = getSubscriptionPlanPrice(planId, billingCycle);

  if (!isSimulationMode && companyId) {
    try {
      const { data, error } = await supabase.rpc('create_subscription_invoice', {
        p_plan_id: pricing.plan.id,
        p_billing_cycle: pricing.billingCycle,
        p_payment_method: paymentMethod || 'qris'
      });
      if (!error && data?.id) {
        const inv = normalizeInvoiceRow(data);
        const existing = readJson(getInvKey(companyId), []);
        writeJson(getInvKey(companyId), [inv, ...existing.filter((i) => i.id !== inv.id)].slice(0, 20));
        return { success: true, invoice: inv, source: 'supabase' };
      }
    } catch {
      // Fallback lokal
    }
  }

  const now = new Date();
  const datePart = now.toISOString().slice(0, 10).replace(/-/g, '');
  const randPart = Math.random().toString(36).slice(2, 8).toUpperCase();
  const invoice = normalizeInvoiceRow({
    id: `INV-${datePart}-${randPart}`,
    companyId: companyId || 'SIM-COMPANY',
    planId: pricing.plan.id,
    billingCycle: pricing.billingCycle,
    amount: pricing.totalAmount,
    paymentMethod: paymentMethod || 'qris',
    paymentProvider: isSimulationMode ? 'simulation_demo' : 'manual_qris',
    status: 'pending',
    periodDays: pricing.durationDays,
    createdAt: now.toISOString()
  });

  if (!isSimulationMode && companyId) {
    const existing = readJson(getInvKey(companyId), []);
    writeJson(getInvKey(companyId), [invoice, ...existing].slice(0, 20));
  }

  return { success: true, invoice, source: isSimulationMode ? 'simulation' : 'local_fallback' };
}

/**
 * Kirim konfirmasi pembayaran:
 * - Di Mode Simulasi: langsung aktifkan (+30/+365 hari) agar mudah didemokan.
 * - Di Akun Asli (Live): ubah status invoice ke 'waiting_verification' di Supabase
 *   tanpa membuka kunci sendiri (hanya Tim Admin STOCKO yang dapat approve setelah cek mutasi).
 */
export async function confirmSubscriptionInvoicePayment({
  companyId,
  invoice,
  currentSubscription,
  paymentReference = '',
  isSimulationMode = false
}) {
  if (!invoice?.id) {
    return { success: false, message: 'Data invoice tidak valid.' };
  }

  // AKUN ASLI (LIVE): Wajib verifikasi manual Tim STOCKO (tidak self-unlock!)
  if (!isSimulationMode && companyId) {
    try {
      const { data, error } = await supabase.rpc('submit_subscription_payment_confirmation', {
        p_invoice_id: invoice.id,
        p_payment_reference: paymentReference || ''
      });
      if (!error && data?.subscription) {
        const subscription = normalizeSubscriptionRow({
          ...data.subscription,
          server_now: data.server_now
        });
        const invoices = Array.isArray(data.invoices)
          ? data.invoices.map(normalizeInvoiceRow)
          : [];
        const submittedInvoice =
          invoices.find((i) => i.id === invoice.id) ||
          normalizeInvoiceRow({
            ...invoice,
            status: 'waiting_verification',
            paymentReference: paymentReference || 'MENUNGGU-VERIFIKASI'
          });
        writeJson(getSubKey(companyId), subscription);
        writeJson(getInvKey(companyId), invoices);
        return {
          success: true,
          awaitingVerification: true,
          subscription,
          invoices,
          submittedInvoice,
          source: 'supabase'
        };
      }
    } catch {
      // Fallback lokal aman jika RPC belum dijalankan di Supabase
    }

    const submittedInvoice = normalizeInvoiceRow({
      ...invoice,
      status: 'waiting_verification',
      paymentReference: paymentReference || 'MENUNGGU-VERIFIKASI'
    });
    const existing = readJson(getInvKey(companyId), []).map(normalizeInvoiceRow);
    const updatedInvoices = [
      submittedInvoice,
      ...existing.filter((i) => i.id !== submittedInvoice.id)
    ].slice(0, 20);
    writeJson(getInvKey(companyId), updatedInvoices);

    return {
      success: true,
      awaitingVerification: true,
      subscription: currentSubscription,
      invoices: updatedInvoices,
      submittedInvoice,
      source: 'local_fallback'
    };
  }

  // MODE SIMULASI: langsung aktifkan +30 / +365 hari untuk kemudahan demo
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const prevEndMs = currentSubscription?.currentPeriodEnd
    ? new Date(currentSubscription.currentPeriodEnd).getTime()
    : 0;
  const baseStartMs =
    currentSubscription?.status === 'active' && prevEndMs > nowMs ? prevEndMs : nowMs;
  const durationDays = invoice.billingCycle === 'yearly' ? 365 : 30;
  const nextEndIso = new Date(baseStartMs + durationDays * DAY_MS).toISOString();

  const updatedSub = normalizeSubscriptionRow({
    ...(currentSubscription || {}),
    companyId: companyId || 'SIM-COMPANY',
    planId: invoice.planId,
    preferredPlanId: invoice.planId,
    billingCycle: invoice.billingCycle,
    status: 'active',
    currentPeriodStart: nowIso,
    currentPeriodEnd: nextEndIso,
    paymentMethod: invoice.paymentMethod || 'qris',
    lastPaidAt: nowIso,
    serverNow: nowIso
  });

  const paidInvoice = normalizeInvoiceRow({
    ...invoice,
    status: 'paid',
    paymentReference: paymentReference || `DEMO-PAID-${nowMs.toString().slice(-6)}`,
    paidAt: nowIso
  });

  return {
    success: true,
    awaitingVerification: false,
    subscription: updatedSub,
    invoices: [paidInvoice],
    paidInvoice,
    source: 'simulation'
  };
}
