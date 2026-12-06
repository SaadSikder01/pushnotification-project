import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';

const SUPABASE_URL = 'https://drfpmrldruqdsjupmonu.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImRyZnBtcmxkcnVxZHNqdXBtb251Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY0NzYwMzcsImV4cCI6MjExMjA1MjAzN30.9OmEZW0QKv76D0bxbOnb0AxRhHdtV0hMPUlcVmBP3ho';
const FUNCTIONS_URL = `${SUPABASE_URL}/functions/v1`;

const DEV_TYPE_LABELS = {
  android: 'Android Developer',
  ios: 'iOS Developer',
  web: 'Web Developer',
  fullstack: 'Full-Stack Developer',
  crossplatform: 'Cross-Platform Developer',
  other: 'Developer',
};

const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

let currentUser = null;
let projects = [];
let activeProjectId = null;

// ═══════════════ HELPERS ═══════════════
function showScreen(id) {
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  document.getElementById(id).classList.add('active');
}

function setStatus(elId, msg, type = 'info') {
  const el = document.getElementById(elId);
  if (!el) return;
  el.textContent = msg;
  el.className = 'status' + (msg ? ' status-' + type : '');
}

function setLoading(btnId, loading) {
  const btn = document.getElementById(btnId);
  if (!btn) return;
  if (loading) {
    btn.disabled = true;
    btn.dataset.originalText = btn.textContent;
    btn.innerHTML = '<span class="spinner"></span> Please wait...';
  } else {
    btn.disabled = false;
    if (btn.dataset.originalText) btn.textContent = btn.dataset.originalText;
  }
}

// ═══════════════ AUTH ═══════════════
window.switchTab = function (tab) {
  document.querySelectorAll('.tab').forEach(t => {
    t.classList.toggle('active', t.dataset.tab === tab);
  });
  document.getElementById('signinForm').style.display = tab === 'signin' ? '' : 'none';
  document.getElementById('signupForm').style.display = tab === 'signup' ? '' : 'none';
  setStatus('loginStatus', '');
  setStatus('signupStatus', '');
};

window.handleSignup = async function (e) {
  e.preventDefault();
  const fullName = document.getElementById('signupName').value.trim();
  const email = document.getElementById('signupEmail').value.trim();
  const password = document.getElementById('signupPassword').value;
  const confirm = document.getElementById('signupConfirm').value;
  const devType = document.querySelector('input[name="devType"]:checked')?.value || 'other';

  if (password !== confirm) {
    setStatus('signupStatus', 'Passwords do not match.', 'err');
    return;
  }
  if (password.length < 6) {
    setStatus('signupStatus', 'Password must be at least 6 characters.', 'err');
    return;
  }

  setLoading('signupBtn', true);
  setStatus('signupStatus', 'Creating your account...', 'info');

  const { error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: {
        full_name: fullName,
        developer_type: devType,
      },
    },
  });

  setLoading('signupBtn', false);

  if (error) {
    setStatus('signupStatus', error.message, 'err');
    return;
  }

  setStatus('signupStatus', 'Account created! Check your email to confirm, then sign in.', 'ok');
  setTimeout(() => switchTab('signin'), 2000);
};

window.handleLogin = async function (e) {
  e.preventDefault();
  const email = document.getElementById('loginEmail').value.trim();
  const password = document.getElementById('loginPassword').value;

  setLoading('loginBtn', true);
  setStatus('loginStatus', 'Signing in...', 'info');

  const { data, error } = await supabase.auth.signInWithPassword({ email, password });

  setLoading('loginBtn', false);

  if (error) {
    setStatus('loginStatus', error.message, 'err');
    return;
  }

  currentUser = data.user;
  await enterDashboard();
};

window.handleLogout = async function () {
  await supabase.auth.signOut();
  currentUser = null;
  projects = [];
  showScreen('authScreen');
};

async function enterDashboard() {
  const meta = currentUser.user_metadata || {};
  const fullName = meta.full_name || currentUser.email;
  const devType = meta.developer_type || 'other';

  document.getElementById('userName').textContent = fullName;
  document.getElementById('userRole').textContent = DEV_TYPE_LABELS[devType] || 'Developer';
  document.getElementById('userAvatar').textContent = (fullName[0] || 'E').toUpperCase();

  showScreen('dashboardScreen');
  await loadProjects();
}

// ═══════════════ PROJECTS ═══════════════
async function loadProjects() {
  const grid = document.getElementById('projectsGrid');
  grid.innerHTML = '<div class="empty-state"><h3>Loading projects...</h3></div>';

  const { data, error } = await supabase
    .from('projects')
    .select('app_id, public_key, created_at, google_services_json')
    .order('created_at', { ascending: false });

  if (error) {
    grid.innerHTML = `<div class="empty-state"><h3>Error</h3><p>${error.message}</p></div>`;
    return;
  }

  projects = data || [];

  if (projects.length === 0) {
    grid.innerHTML = `
      <div class="empty-state">
        <h3>No projects yet</h3>
        <p>Create your first project to start sending push notifications.</p>
        <button class="btn-new-project" onclick="openCreateModal()">
          <span style="font-size:1.1rem;">+</span> Create First Project
        </button>
      </div>`;
    return;
  }

  grid.innerHTML = projects.map(p => {
    const ready = !!p.google_services_json;
    const date = new Date(p.created_at).toLocaleDateString('en-US', {
      year: 'numeric', month: 'short', day: 'numeric',
    });
    return `
      <div class="project-card" onclick="openDetailModal('${p.app_id}')">
        <div class="project-card-header">
          <span class="project-status ${ready ? 'status-ready' : 'status-pending'}">
            ${ready ? 'Ready' : 'Setup pending'}
          </span>
        </div>
        <div class="project-id">${p.app_id}</div>
        <div class="project-date">Created ${date}</div>
      </div>
    `;
  }).join('');
}

// ═══════════════ CREATE PROJECT MODAL ═══════════════
window.openCreateModal = function () {
  document.getElementById('firebaseFile').value = '';
  setStatus('createStatus', '');
  document.getElementById('createModal').classList.add('open');
};

window.closeCreateModal = function () {
  document.getElementById('createModal').classList.remove('open');
};

window.handleCreateProject = async function () {
  const fileInput = document.getElementById('firebaseFile');
  if (!fileInput.files[0]) {
    setStatus('createStatus', 'Please select a Firebase JSON file.', 'err');
    return;
  }

  setLoading('createBtn', true);
  setStatus('createStatus', 'Creating project...', 'info');

  try {
    const firebaseJson = JSON.parse(await fileInput.files[0].text());
    const { data, error } = await supabase.functions.invoke('createProject', {
      body: { firebaseJson },
    });
    if (error) throw new Error(error.message);
    if (data.error) throw new Error(data.error);

    setStatus('createStatus', `Success! App ID: ${data.appId}`, 'ok');
    await loadProjects();
    setTimeout(() => closeCreateModal(), 1200);
  } catch (err) {
    setStatus('createStatus', err.message, 'err');
  } finally {
    setLoading('createBtn', false);
  }
};

// ═══════════════ PROJECT DETAIL MODAL ═══════════════
window.openDetailModal = function (appId) {
  const p = projects.find(x => x.app_id === appId);
  if (!p) return;
  activeProjectId = appId;

  document.getElementById('detailAppId').textContent = p.app_id;
  document.getElementById('detailPublicKey').textContent = p.public_key;
  document.getElementById('detailScriptTag').textContent =
    `<script src="https://esara.vercel.app/push.js?app=${p.app_id}&key=${p.public_key}"><\/script>`;

  const gsBox = document.getElementById('gsStatusBox');
  if (p.google_services_json) {
    gsBox.textContent = 'Google Services JSON is uploaded and ready.';
    gsBox.className = 'gs-status gs-status-ok';
  } else {
    gsBox.textContent = 'Google Services JSON not uploaded yet. Push will not work on Android without it.';
    gsBox.className = 'gs-status gs-status-warn';
  }

  document.getElementById('gsFile').value = '';
  setStatus('gsUploadStatus', '');

  document.getElementById('detailModal').classList.add('open');
};

window.closeDetailModal = function () {
  document.getElementById('detailModal').classList.remove('open');
  activeProjectId = null;
};

window.handleUploadGoogleServices = async function () {
  const fileInput = document.getElementById('gsFile');
  if (!fileInput.files[0]) {
    setStatus('gsUploadStatus', 'Please select a file.', 'err');
    return;
  }
  if (!activeProjectId) return;

  setLoading('gsUploadBtn', true);
  setStatus('gsUploadStatus', 'Uploading...', 'info');

  try {
    const googleServicesJson = JSON.parse(await fileInput.files[0].text());
    const { data, error } = await supabase.functions.invoke('uploadGoogleServices', {
      body: { appId: activeProjectId, googleServicesJson },
    });
    if (error) throw new Error(error.message);
    if (data.error) throw new Error(data.error);

    setStatus('gsUploadStatus', `Uploaded! Package: ${data.packageName}`, 'ok');
    await loadProjects();

    // Refresh detail view
    const updated = projects.find(x => x.app_id === activeProjectId);
    if (updated) {
      const gsBox = document.getElementById('gsStatusBox');
      gsBox.textContent = 'Google Services JSON is uploaded and ready.';
      gsBox.className = 'gs-status gs-status-ok';
    }
  } catch (err) {
    setStatus('gsUploadStatus', err.message, 'err');
  } finally {
    setLoading('gsUploadBtn', false);
  }
};

// ═══════════════ COPY ═══════════════
window.copyText = function (elId, btnEl) {
  const el = document.getElementById(elId);
  if (!el) return;
  navigator.clipboard.writeText(el.textContent).then(() => {
    const original = btnEl.textContent;
    btnEl.textContent = 'Copied!';
    setTimeout(() => { btnEl.textContent = original; }, 1400);
  });
};

// ═══════════════ INIT ═══════════════
supabase.auth.getSession().then(async ({ data: { session } }) => {
  if (session) {
    currentUser = session.user;
    await enterDashboard();
  } else {
    showScreen('authScreen');
  }
});

// Close modals on Escape
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    closeCreateModal();
    closeDetailModal();
  }
});
