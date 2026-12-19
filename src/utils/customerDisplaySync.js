import { supabase } from '../services/supabaseClient';

const CFD_PAIR_CODE_KEY_PREFIX = 'stocko_cfd_pair_code_v1:';
const CFD_STATE_KEY_PREFIX = 'stocko_cfd_state_v1:';
const CFD_BC_PREFIX = 'stocko_cfd_bc_v1:';
const CFD_RT_PREFIX = 'stocko-cfd-live-';

function sanitizePairCode(raw = '') {
  return String(raw || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 8);
}

export function generateCfdPairCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i += 1) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

export function getOrCreateCfdPairCode(scopeKey = 'default') {
  const cleanScope = String(scopeKey || 'default').trim().toLowerCase() || 'default';
  const storageKey = `${CFD_PAIR_CODE_KEY_PREFIX}${cleanScope}`;
  try {
    const existing = sanitizePairCode(window.localStorage.getItem(storageKey) || '');
    if (existing.length >= 4) return existing;
    const fresh = generateCfdPairCode();
    window.localStorage.setItem(storageKey, fresh);
    return fresh;
  } catch {
    return generateCfdPairCode();
  }
}

export function rotateCfdPairCode(scopeKey = 'default') {
  const cleanScope = String(scopeKey || 'default').trim().toLowerCase() || 'default';
  const storageKey = `${CFD_PAIR_CODE_KEY_PREFIX}${cleanScope}`;
  const fresh = generateCfdPairCode();
  try {
    window.localStorage.setItem(storageKey, fresh);
  } catch {
    // Abaikan jika storage terbatas
  }
  return fresh;
}

export function getCustomerDisplayUrl(pairCode, { storeName = '', outletName = '' } = {}) {
  const code = sanitizePairCode(pairCode);
  if (typeof window === 'undefined') return `/?display=customer&code=${code}`;
  const url = new URL(window.location.origin);
  url.searchParams.set('display', 'customer');
  url.searchParams.set('code', code);
  if (storeName) url.searchParams.set('store', storeName.slice(0, 48));
  if (outletName) url.searchParams.set('outlet', outletName.slice(0, 48));
  return url.toString();
}

export function readCfdCachedState(pairCode) {
  const code = sanitizePairCode(pairCode);
  if (!code || typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(`${CFD_STATE_KEY_PREFIX}${code}`);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function writeCfdCachedState(pairCode, payload) {
  const code = sanitizePairCode(pairCode);
  if (!code || typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(`${CFD_STATE_KEY_PREFIX}${code}`, JSON.stringify(payload));
  } catch {
    // Abaikan kuota penuh
  }
}

/**
 * Buat publisher dari sisi Kasir (Device 1) ke Layar Pelanggan (Device 2).
 * Mendukung 2 jalur sinkronisasi sekaligus:
 * 1) BroadcastChannel + localStorage (instan < 20ms untuk dual-monitor / 2 tab di device yang sama)
 * 2) Supabase Realtime Broadcast (lintas perangkat: laptop kasir <-> tablet/HP layar pelanggan)
 */
export function createCustomerDisplayPublisher(pairCode, { onDisplayPresenceChange } = {}) {
  const code = sanitizePairCode(pairCode);
  if (!code || typeof window === 'undefined') {
    return { publish: () => {}, destroy: () => {} };
  }

  let latestPayload = readCfdCachedState(code);
  let lastDisplaySeenAt = 0;
  let isConnected = false;
  let bc = null;
  let rtChannel = null;
  let rtReady = false;

  const markDisplayAlive = () => {
    lastDisplaySeenAt = new Date().getTime();
    if (!isConnected) {
      isConnected = true;
      onDisplayPresenceChange?.(true);
    }
  };

  const presenceTimer = window.setInterval(() => {
    if (isConnected && new Date().getTime() - lastDisplaySeenAt > 18000) {
      isConnected = false;
      onDisplayPresenceChange?.(false);
    }
  }, 5000);

  const sendRaw = (eventName, data) => {
    if (bc) {
      try {
        bc.postMessage({ type: eventName, payload: data });
      } catch {
        // Abaikan jika channel sudah ditutup
      }
    }
    if (rtChannel && rtReady) {
      try {
        rtChannel.send({
          type: 'broadcast',
          event: eventName,
          payload: data
        });
      } catch {
        // Abaikan error transport sementara
      }
    }
  };

  const publish = (payload) => {
    if (!payload) return;
    const stamped = {
      ...payload,
      pairCode: code,
      updatedAt: new Date().toISOString()
    };
    latestPayload = stamped;
    writeCfdCachedState(code, stamped);
    sendRaw('cfd_state', stamped);
  };

  if ('BroadcastChannel' in window) {
    try {
      bc = new window.BroadcastChannel(`${CFD_BC_PREFIX}${code}`);
      bc.onmessage = (evt) => {
        const msg = evt?.data;
        if (!msg) return;
        if (msg.type === 'cfd_request_sync' || msg.type === 'cfd_display_ping') {
          markDisplayAlive();
          if (latestPayload) {
            sendRaw('cfd_state', latestPayload);
          } else {
            sendRaw('cfd_cashier_pong', { pairCode: code, ts: new Date().getTime() });
          }
        }
      };
    } catch {
      bc = null;
    }
  }

  try {
    rtChannel = supabase
      .channel(`${CFD_RT_PREFIX}${code}`, {
        config: { broadcast: { self: false } }
      })
      .on('broadcast', { event: 'cfd_request_sync' }, () => {
        markDisplayAlive();
        if (latestPayload) {
          sendRaw('cfd_state', latestPayload);
        } else {
          sendRaw('cfd_cashier_pong', { pairCode: code, ts: new Date().getTime() });
        }
      })
      .on('broadcast', { event: 'cfd_display_ping' }, () => {
        markDisplayAlive();
        sendRaw('cfd_cashier_pong', { pairCode: code, ts: new Date().getTime() });
      })
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          rtReady = true;
          if (latestPayload) {
            sendRaw('cfd_state', latestPayload);
          }
        }
      });
  } catch {
    rtChannel = null;
  }

  return {
    publish,
    destroy: () => {
      window.clearInterval(presenceTimer);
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
 * Subscriber untuk Layar Pelanggan (Device 2 / Monitor Kedua).
 */
export function subscribeCustomerDisplay(
  pairCode,
  { onState, onConnectionChange } = {}
) {
  const code = sanitizePairCode(pairCode);
  if (!code || typeof window === 'undefined') {
    return () => {};
  }

  let bc = null;
  let rtChannel = null;
  let rtReady = false;
  let lastCashierSeenAt = 0;

  const notifyCashierAlive = () => {
    lastCashierSeenAt = new Date().getTime();
    onConnectionChange?.('connected');
  };

  const applyIncomingState = (payload) => {
    if (!payload || typeof payload !== 'object') return;
    notifyCashierAlive();
    writeCfdCachedState(code, payload);
    onState?.(payload);
  };

  // Muat snapshot lokal jika dibuka di perangkat yang sama
  const cached = readCfdCachedState(code);
  if (cached) {
    onState?.(cached);
  }

  const requestSync = () => {
    if (bc) {
      try {
        bc.postMessage({ type: 'cfd_request_sync', payload: { pairCode: code } });
      } catch {
        // Abaikan
      }
    }
    if (rtChannel && rtReady) {
      try {
        rtChannel.send({
          type: 'broadcast',
          event: 'cfd_request_sync',
          payload: { pairCode: code }
        });
      } catch {
        // Abaikan
      }
    }
  };

  const sendPing = () => {
    if (bc) {
      try {
        bc.postMessage({ type: 'cfd_display_ping', payload: { pairCode: code } });
      } catch {
        // Abaikan
      }
    }
    if (rtChannel && rtReady) {
      try {
        rtChannel.send({
          type: 'broadcast',
          event: 'cfd_display_ping',
          payload: { pairCode: code }
        });
      } catch {
        // Abaikan
      }
    }
  };

  const handleStorage = (e) => {
    if (e.key === `${CFD_STATE_KEY_PREFIX}${code}` && e.newValue) {
      try {
        applyIncomingState(JSON.parse(e.newValue));
      } catch {
        // Abaikan
      }
    }
  };
  window.addEventListener('storage', handleStorage);

  if ('BroadcastChannel' in window) {
    try {
      bc = new window.BroadcastChannel(`${CFD_BC_PREFIX}${code}`);
      bc.onmessage = (evt) => {
        const msg = evt?.data;
        if (!msg) return;
        if (msg.type === 'cfd_state') {
          applyIncomingState(msg.payload);
        } else if (msg.type === 'cfd_cashier_pong') {
          notifyCashierAlive();
        }
      };
      requestSync();
    } catch {
      bc = null;
    }
  }

  try {
    rtChannel = supabase
      .channel(`${CFD_RT_PREFIX}${code}`, {
        config: { broadcast: { self: false } }
      })
      .on('broadcast', { event: 'cfd_state' }, (msg) => {
        applyIncomingState(msg?.payload);
      })
      .on('broadcast', { event: 'cfd_cashier_pong' }, () => {
        notifyCashierAlive();
      })
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          rtReady = true;
          requestSync();
        }
      });
  } catch {
    rtChannel = null;
  }

  const heartbeatTimer = window.setInterval(() => {
    sendPing();
    if (lastCashierSeenAt > 0 && new Date().getTime() - lastCashierSeenAt > 20000) {
      onConnectionChange?.('waiting');
    }
  }, 6000);

  return () => {
    window.clearInterval(heartbeatTimer);
    window.removeEventListener('storage', handleStorage);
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
  };
}
