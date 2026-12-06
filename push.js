// push.js v3 — zero-config FCM registration
(function () {
  'use strict';

  let CONFIG = window.__ESARA_CONFIG__ || {};
  const self = document.currentScript || document.querySelector('script[src*="push.js"]');

  if (self && (!CONFIG.appId || !CONFIG.publicKey)) {
    try {
      const url = new URL(self.src, window.location.href);
      CONFIG = {
        appId: url.searchParams.get('app') || CONFIG.appId,
        publicKey: url.searchParams.get('key') || CONFIG.publicKey,
        apiUrl: url.searchParams.get('api') || CONFIG.apiUrl ||
          'https://drfpmrldruqdsjupmonu.supabase.co/functions/v1',
      };
    } catch (e) {}
  }

  const { appId, publicKey, apiUrl } = CONFIG;
  if (!appId || !publicKey) {
    console.warn('[Esara] appId/publicKey missing');
    return;
  }

  const API = apiUrl;

  function getUserId() {
    return localStorage.getItem('user_id') || localStorage.getItem('userId');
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

  async function registerDevice(fcmToken) {
    const userId = getUserId();
    if (!userId || !fcmToken) return;
    try {
      const res = await fetch(`${API}/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ appId, publicKey, userId, deviceId: getDeviceId(), fcmToken }),
      });
      const data = await res.json();
      if (data.success) console.log('[Esara] ✅ Device registered for user:', userId);
      else console.error('[Esara] ❌ Register failed:', data.error);
      return data;
    } catch (err) {
      console.error('[Esara] ❌ Register error:', err);
    }
  }

  // 🚀 AUTO FCM INIT — developer-এর কিছুই লাগবে না
  async function autoInit() {
    if (!window.Capacitor || !window.Capacitor.Plugins) {
      console.log('[Esara] Browser mode — FCM disabled');
      return;
    }
    const { PushNotifications } = window.Capacitor.Plugins;
    if (!PushNotifications) {
      console.warn('[Esara] PushNotifications plugin not found');
      return;
    }
    try {
      let perm = await PushNotifications.checkPermissions();
      if (perm.receive === 'prompt') perm = await PushNotifications.requestPermissions();
      if (perm.receive !== 'granted') {
        console.warn('[Esara] Notification permission denied');
        return;
      }

      PushNotifications.addListener('registration', async (token) => {
        console.log('[Esara] ✅ FCM token received');
        localStorage.setItem('__esara_fcm_token', token.value);
        await registerDevice(token.value);
      });

      PushNotifications.addListener('registrationError', (err) => {
        console.error('[Esara] ❌ FCM error:', err);
      });

      PushNotifications.addListener('pushNotificationReceived', (notif) => {
        console.log('[Esara] 🔔 Push received:', notif);
      });

      await PushNotifications.register();
    } catch (err) {
      console.error('[Esara] ❌ Init error:', err);
    }
  }

  // user_id সেভ হলে নিজেই register করে
  const originalSetItem = localStorage.setItem.bind(localStorage);
  localStorage.setItem = function (key, value) {
    originalSetItem(key, value);
    if (key === 'user_id') {
      const token = localStorage.getItem('__esara_fcm_token');
      if (token) registerDevice(token);
    }
  };

  window.__esaraRegister = registerDevice;

  // 🎯 .esara() — এক লাইন
  Element.prototype.esara = async function (options) {
    const opts = options || {};

    const recipientId = opts.recipientId || opts.to ||
      document.querySelector('[data-recipient-id]')?.dataset.recipientId ||
      document.body.dataset.recipientId ||
      localStorage.getItem('active_recipient');

    const message = opts.message ||
      document.getElementById('message')?.value ||
      document.getElementById('msg-input')?.value ||
      document.querySelector('textarea')?.value;

    const title = opts.title || 'New message';
    const senderId = opts.senderId || getUserId() || 'unknown';

    if (!recipientId || !message) {
      console.warn('[Esara] Missing recipientId or message');
      return { success: false, error: 'Missing recipientId or message' };
    }

    try {
      const res = await fetch(`${API}/sendPush`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ appId, publicKey, senderId, recipientId, message, title }),
      });
      const data = await res.json();
      if (data.success) console.log(`[Esara] ✅ Sent (${data.sent}/${data.sent + data.failed})`);
      else console.error('[Esara] ❌ Push failed:', data.error);
      return data;
    } catch (err) {
      console.error('[Esara] ❌ sendPush error:', err);
      return { success: false, error: err.message };
    }
  };

  // 🎬 AUTO START
  autoInit();

  console.log('[Esara] 🥂 SDK v3 loaded — app:', appId);
})();
