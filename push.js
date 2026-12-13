// push.js v5 — full auto-detect (localStorage.setItem লাগবে না)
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
  if (!appId || !publicKey) return console.warn('[Esara] appId/publicKey missing');

  const API = apiUrl;
  let lastRegisteredUser = null;

  function normalize(s) {
    return String(s || '').trim().toLowerCase();
  }

  // ═══ USER ID অটো-ডিটেক্ট ═══
  function getUserId() {
    // ১. localStorage (explicit override থাকলে সেটা প্রায়োরিটি)
    const stored = localStorage.getItem('user_id') || localStorage.getItem('userId');
    if (stored) return stored;

    // ২. #me-label
    const label = document.getElementById('me-label');
    if (label) {
      const t = label.textContent.replace('@', '').trim();
      if (t) return normalize(t);
    }

    // ৩. Username input (আপনার ক্ষেত্রে #myUsername)
    const ids = ['myUsername', 'username', 'user-id', 'userId', 'my-user-id'];
    for (const id of ids) {
      const el = document.getElementById(id);
      if (el?.value?.trim()) return normalize(el.value);
    }

    // ৪. Placeholder heuristic (username / ইউজারনেম)
    for (const el of document.querySelectorAll('input[type="text"]')) {
      const ph = (el.placeholder || '').toLowerCase();
      if ((ph.includes('username') || ph.includes('ইউজারনেম')) &&
          !ph.includes('search') && !ph.includes('খুঁজুন') &&
          el.value?.trim()) {
        return normalize(el.value);
      }
    }

    return null;
  }

  // ═══ RECIPIENT অটো-ডিটেক্ট ═══
  function getRecipientId() {
    const active = document.querySelector('.friend.active');
    if (active) {
      const t = active.textContent.replace('@', '').trim();
      if (t) return normalize(t);
    }

    const ids = ['friendUsername', 'friend-input', 'friend', 'to', 'recipient'];
    for (const id of ids) {
      const el = document.getElementById(id);
      if (el?.value?.trim()) return normalize(el.value);
    }

    for (const el of document.querySelectorAll('input[type="text"]')) {
      const ph = (el.placeholder || '').toLowerCase();
      if ((ph.includes('friend') || ph.includes('বন্ধু') || ph.includes('recipient')) &&
          !ph.includes('search') && el.value?.trim()) {
        return normalize(el.value);
      }
    }

    const stored = localStorage.getItem('active_recipient');
    if (stored) return stored;

    return document.body.dataset.recipientId || null;
  }

  // ═══ MESSAGE অটো-ডিটেক্ট ═══
  function getMessage() {
    const ids = ['message', 'msg-input', 'messageInput', 'input-message', 'chat-input'];
    for (const id of ids) {
      const el = document.getElementById(id);
      if (el?.value?.trim()) return el.value.trim();
    }
    const ta = document.querySelector('textarea');
    if (ta?.value?.trim()) return ta.value.trim();
    return null;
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

  async function registerDevice(fcmToken, explicitUserId) {
    const userId = explicitUserId || getUserId();
    if (!userId || !fcmToken) return;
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

  async function tryRegister() {
    const token = localStorage.getItem('__esara_fcm_token');
    if (!token) return;
    const userId = getUserId();
    if (!userId) return;
    if (lastRegisteredUser === userId) return; // already done
    const result = await registerDevice(token, userId);
    if (result?.success) lastRegisteredUser = userId;
  }

  let debounce = null;
  function scheduleRegister() {
    if (debounce) clearTimeout(debounce);
    debounce = setTimeout(tryRegister, 300);
  }

  function setupUserWatcher() {
    // username input
    ['myUsername', 'username', 'user-id', 'userId', 'my-user-id'].forEach(id => {
      const el = document.getElementById(id);
      if (el) {
        el.addEventListener('input', scheduleRegister);
        el.addEventListener('change', scheduleRegister);
      }
    });

    // login/connect button
    ['connectBtn', 'loginBtn', 'login-btn', 'loginButton'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.addEventListener('click', () => setTimeout(scheduleRegister, 500));
    });

    // form submit
    document.addEventListener('submit', () => setTimeout(scheduleRegister, 500));

    // placeholder heuristic
    document.querySelectorAll('input[type="text"]').forEach(el => {
      const ph = (el.placeholder || '').toLowerCase();
      if (ph.includes('username') || ph.includes('ইউজারনেম')) {
        el.addEventListener('input', scheduleRegister);
      }
    });
  }

  async function autoInit() {
    if (!window.Capacitor || !window.Capacitor.Plugins) {
      console.log('[Esara] Browser mode');
      setupUserWatcher();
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
        await tryRegister();
      });
      PushNotifications.addListener('registrationError', err =>
        console.error('[Esara] ❌ FCM error:', err));
      PushNotifications.addListener('pushNotificationReceived', notif =>
        console.log('[Esara] 🔔 Push:', notif));

      await PushNotifications.register();
      setupUserWatcher();
    } catch (err) {
      console.error('[Esara] ❌ Init error:', err);
    }
  }

  // backward compat — কেউ manually setItem করলে
  const _setItem = localStorage.setItem.bind(localStorage);
  localStorage.setItem = function (k, v) {
    _setItem(k, v);
    if (k === 'user_id' || k === 'userId') setTimeout(tryRegister, 100);
  };

  window.__esaraRegister = registerDevice;

  // ═══ .esara() ═══
  Element.prototype.esara = async function (options) {
    const opts = options || {};
    const recipientId = normalize(opts.recipientId || opts.to || getRecipientId());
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

  autoInit();
  console.log('[Esara] 🥂 SDK v5 loaded — app:', appId);
})();
