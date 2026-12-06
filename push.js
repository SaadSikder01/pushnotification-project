// push.js v4 — smart auto-detect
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

  // ═══ USER ID অটো-ডিটেক্ট ═══
  function getUserId() {
    // ১. localStorage (সবচেয়ে নির্ভরযোগ্য)
    const stored = localStorage.getItem('user_id') || localStorage.getItem('userId');
    if (stored) return stored;

    // ২. #me-label থেকে (@rahim → rahim)
    const label = document.getElementById('me-label');
    if (label) {
      const text = label.textContent.replace('@', '').trim();
      if (text) return text;
    }

    // ৩. body data-user-id
    const bodyUid = document.body.dataset.userId;
    if (bodyUid) return bodyUid;

    return null;
  }

  // ═══ RECIPIENT অটো-ডিটেক্ট ═══
  function getRecipientId() {
    // ১. active friend button
    const active = document.querySelector('.friend.active');
    if (active) {
      const text = active.textContent.replace('@', '').trim();
      if (text) return text;
    }

    // ২. data-recipient-id
    const chat = document.getElementById('chat');
    if (chat?.dataset.recipientId) return chat.dataset.recipientId;

    // ৩. localStorage (আপনার activeFriend)
    const stored = localStorage.getItem('active_recipient');
    if (stored) return stored;

    // ৪. body data
    if (document.body.dataset.recipientId) return document.body.dataset.recipientId;

    return null;
  }

  // ═══ MESSAGE অটো-ডিটেক্ট ═══
  function getMessage() {
    const ids = ['message', 'msg-input', 'messageInput', 'input-message', 'chat-input'];
    for (const id of ids) {
      const el = document.getElementById(id);
      if (el && el.value) return el.value.trim();
    }
    const textarea = document.querySelector('textarea');
    if (textarea && textarea.value) return textarea.value.trim();
    const input = document.querySelector('input[type="text"]:not([id*="user"])');
    if (input && input.value) return input.value.trim();
    return null;
  }

  // ═══ DEVICE ID ═══
  function getDeviceId() {
    let id = localStorage.getItem('__esara_device_id');
    if (!id) {
      id = 'dev_' + (crypto.randomUUID ? crypto.randomUUID() :
        Math.random().toString(36).slice(2) + Date.now().toString(36));
      localStorage.setItem('__esara_device_id', id);
    }
    return id;
  }

  // ═══ REGISTER ═══
  async function registerDevice(fcmToken) {
    const userId = getUserId();
    if (!userId || !fcmToken) {
      console.warn('[Esara] No user_id or token for registration');
      return;
    }
    try {
      const res = await fetch(`${API}/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ appId, publicKey, userId, deviceId: getDeviceId(), fcmToken }),
      });
      const data = await res.json();
      if (data.success) console.log('[Esara] ✅ Device registered:', userId);
      else console.error('[Esara] ❌ Register failed:', data.error);
      return data;
    } catch (err) {
      console.error('[Esara] ❌ Register error:', err);
    }
  }

  // ═══ AUTO FCM INIT ═══
  async function autoInit() {
    if (!window.Capacitor || !window.Capacitor.Plugins) {
      console.log('[Esara] Browser mode');
      return;
    }
    const { PushNotifications } = window.Capacitor.Plugins;
    if (!PushNotifications) return;

    try {
      let perm = await PushNotifications.checkPermissions();
      if (perm.receive === 'prompt') perm = await PushNotifications.requestPermissions();
      if (perm.receive !== 'granted') return;

      PushNotifications.addListener('registration', async (token) => {
        localStorage.setItem('__esara_fcm_token', token.value);
        await registerDevice(token.value);
      });
      PushNotifications.addListener('registrationError', (err) => {
        console.error('[Esara] ❌ FCM error:', err);
      });
      PushNotifications.addListener('pushNotificationReceived', (notif) => {
        console.log('[Esara] 🔔 Push:', notif);
      });

      await PushNotifications.register();
    } catch (err) {
      console.error('[Esara] ❌ Init error:', err);
    }
  }

  // ═══ localStorage.user_id সেভ হলে অটো register ═══
  const originalSetItem = localStorage.setItem.bind(localStorage);
  localStorage.setItem = function (key, value) {
    originalSetItem(key, value);
    if (key === 'user_id' || key === 'active_recipient') {
      const token = localStorage.getItem('__esara_fcm_token');
      if (token && key === 'user_id') registerDevice(token);
    }
  };

  window.__esaraRegister = registerDevice;

  // ═══ .esara() — ZERO CONFIG ═══
  Element.prototype.esara = async function (options) {
    const opts = options || {};

    // সব অটো-ডিটেক্ট (options দিলে সেটা প্রায়োরিটি পাবে)
    const recipientId = opts.recipientId || opts.to || getRecipientId();
    const message = opts.message || getMessage();
    const title = opts.title || 'New message';
    const senderId = opts.senderId || getUserId() || 'unknown';

    if (!recipientId || !message) {
      console.warn('[Esara] Missing:', { recipientId, message });
      return { success: false, error: 'Missing recipientId or message' };
    }

    console.log('[Esara] 📤 Sending:', { senderId, recipientId, message });

    try {
      const res = await fetch(`${API}/sendPush`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ appId, publicKey, senderId, recipientId, message, title }),
      });
      const data = await res.json();
      if (data.success) console.log(`[Esara] ✅ Sent (${data.sent}/${data.sent + data.failed})`);
      else console.error('[Esara] ❌ Failed:', data.error);
      return data;
    } catch (err) {
      console.error('[Esara] ❌ Error:', err);
      return { success: false, error: err.message };
    }
  };

  // 🎬 AUTO START
  autoInit();

  console.log('[Esara] 🥂 SDK v4 loaded — app:', appId);
})();
