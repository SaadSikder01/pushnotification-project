// push.js — Esara SDK v2
(function () {
  'use strict';

  // ═══ কনফিগ লোড (URL param বা global) ═══
  let CONFIG = window.__ESARA_CONFIG__ || {};

  const self = document.currentScript ||
    document.querySelector('script[src*="push.js"]');

  if (self && (!CONFIG.appId || !CONFIG.publicKey)) {
    try {
      const url = new URL(self.src, window.location.href);
      CONFIG = {
        appId: url.searchParams.get('app') || CONFIG.appId,
        publicKey: url.searchParams.get('key') || CONFIG.publicKey,
        apiUrl: url.searchParams.get('api') || CONFIG.apiUrl ||
          'https://drfpmrldruqdsjupmonu.supabase.co/functions/v1',
      };
    } catch (e) {
      console.warn('[Esara] Config parse error:', e);
    }
  }

  const { appId, publicKey, apiUrl } = CONFIG;

  if (!appId || !publicKey) {
    console.warn('[Esara] appId/publicKey missing. Add ?app=xxx&key=yyy to script src.');
    return;
  }

  const API = apiUrl;

  // ═══ হেল্পার ═══
  function getUserId() {
    return localStorage.getItem('user_id') ||
           localStorage.getItem('userId') ||
           null;
  }

  function getDeviceId() {
    let id = localStorage.getItem('__esara_device_id');
    if (!id) {
      id = 'dev_' + (crypto.randomUUID ? crypto.randomUUID() :
        Math.random().toString(36).slice(2) + Date.now().toString(36));
      localStorage.setItem('__esara_device_id', id);
    }
    return id;
  }

  // ═══ ডিভাইস রেজিস্টার ═══
  window.__esaraRegister = async function (fcmToken) {
    const userId = getUserId();
    if (!userId) {
      console.warn('[Esara] user_id not set — skipping registration');
      return;
    }
    if (!fcmToken) {
      console.warn('[Esara] No FCM token provided');
      return;
    }

    try {
      const res = await fetch(`${API}/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          appId, publicKey,
          userId,
          deviceId: getDeviceId(),
          fcmToken,
        }),
      });
      const data = await res.json();
      if (data.success) {
        console.log('[Esara] ✅ Device registered');
      } else {
        console.error('[Esara] ❌ Registration failed:', data.error);
      }
      return data;
    } catch (err) {
      console.error('[Esara] ❌ Registration error:', err);
      return { success: false, error: err.message };
    }
  };

  // ═══ মূল API: .esara() ═══
  Element.prototype.esara = async function (options) {
    const opts = options || {};

    const recipientId =
      opts.recipientId ||
      document.getElementById('chat')?.dataset.recipientId ||
      document.getElementById('chat')?.dataset.userId ||
      document.body.dataset.recipientId ||
      opts.to;

    const message =
      opts.message ||
      document.getElementById('message')?.value ||
      document.querySelector('input[type="text"]')?.value ||
      document.querySelector('textarea')?.value;

    const title = opts.title || 'New message';
    const senderId = opts.senderId || getUserId() || 'unknown';

    if (!recipientId || !message) {
      console.warn('[Esara] recipientId or message missing');
      return { success: false, error: 'Missing recipientId or message' };
    }

    try {
      const res = await fetch(`${API}/sendPush`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          appId, publicKey,
          senderId, recipientId, message, title,
        }),
      });
      const data = await res.json();
      if (data.success) {
        console.log(`[Esara] ✅ Sent (success: ${data.sent}, failed: ${data.failed})`);
      } else {
        console.error('[Esara] ❌ Push failed:', data.error);
      }
      return data;
    } catch (err) {
      console.error('[Esara] ❌ sendPush error:', err);
      return { success: false, error: err.message };
    }
  };

  console.log('[Esara] 🥂 SDK loaded — app:', appId);
})();
