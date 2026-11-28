// ===== CVCS Frontend (3 Separate Desktops + 3-Angle Live Face Authentication) =====
const $ = s => document.querySelector(s), app = $('#app');
const WHO = { volunteer: 'Community', organization: 'Organizer', admin: 'Admin' };
const DESC = {
  volunteer: 'Discover local volunteer opportunities, join community drives, and track your service hours.',
  organization: 'Post volunteer events, manage spots, review applicants, and participate in community drives.',
  admin: 'Review submitted events, approve listings, and oversee the CVCS platform.'
};
const URL_TO_ROLE = {
  community: 'volunteer',
  organizer: 'organization',
  organization: 'organization',
  orginization: 'organization',
  admin: 'admin'
};
const ROLE_TO_URL = { volunteer: '/community', organization: '/organizer', admin: '/admin' };
const CATS = ['Environment', 'Social', 'Education', 'Health'];

function detectPortalRole() {
  const seg = (location.pathname.split('/')[1] || location.hash.replace(/^#\/?/, '').split('/')[0] || '').toLowerCase();
  return URL_TO_ROLE[seg] || null;
}

const store = sessionStorage;
const initialPortal = detectPortalRole();

let S = {
  token: store.getItem('t'),
  role: store.getItem('r'),
  tab: 'home',
  mode: 'login',
  err: '',
  who: initialPortal || store.getItem('r') || 'volunteer',
  unread: 0
};

if (initialPortal && S.role && initialPortal !== S.role) {
  store.clear();
  S.token = null;
  S.role = null;
  S.who = initialPortal;
}

let OPPS = {}, cat = '', fil = 'all', orgFil = 'all', orgEvtFil = 'all', query = '', openOnly = false;
let CURRENT_USER = null;
let CAPTURED_FACE = null;

function syncDesktopTheme() {
  const activeRole = S.token ? S.role : S.who;
  document.body.className = activeRole ? `role-${activeRole}` : '';
  document.title = activeRole ? `${WHO[activeRole]} Desktop · CVCS` : 'Community Volunteer Connect';
  const targetPath = ROLE_TO_URL[activeRole] || '/community';
  if (location.pathname !== targetPath) {
    history.replaceState(null, '', targetPath);
  }
}

const ICO = {
  home: '<path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/>',
  search: '<circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>',
  fileText: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/><line x1="10" y1="9" x2="8" y2="9"/>',
  bell: '<path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/>',
  user: '<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
  lock: '<rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
  camera: '<path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/>',
  logOut: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/>',
  calendar: '<rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>',
  checkCircle: '<path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/>',
  users: '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"/>',
  mapPin: '<path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/>',
  clock: '<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>',
  briefcase: '<rect x="2" y="7" width="20" height="14" rx="2" ry="2"/><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/>',
  phone: '<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/>',
  wrench: '<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/>',
  mail: '<path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/><polyline points="22,6 12,13 2,6"/>',
  check: '<polyline points="20 6 9 17 4 12"/>',
  trash: '<polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><line x1="10" y1="11" x2="10" y2="17"/><line x1="14" y1="11" x2="14" y2="17"/>',
  arrowLeft: '<line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 5 12 12 5"/>',
  arrowRight: '<line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/>',
  shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>',
  eye: '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>',
  eyeOff: '<path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/>',
  x: '<line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>'
};
const ico = (k, sz = 16) => `<svg class="ico" width="${sz}" height="${sz}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICO[k] || ''}</svg>`;

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const v = id => document.getElementById(id)?.value ?? '';
function toast(m) { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('on'), 2600); }

const todayStr = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const endOf = o => o.end_date || o.date || '';
const regDeadlineOf = o => o.reg_deadline || o.end_date || o.date || '';
const isRegClosed = o => {
  const dl = regDeadlineOf(o);
  return Boolean(dl && todayStr() > dl);
};
const isWorkEnded = o => {
  const end = endOf(o);
  return Boolean(end && todayStr() > end);
};
const dateRange = o => {
  const end = endOf(o);
  return (o.date && end && end !== o.date) ? `${o.date} → ${end}` : (o.date || end);
};
const isMyOrgEvent = (o, me) => {
  if (!me) return false;
  if (o.org_id != null && me.id != null) return Number(o.org_id) === Number(me.id);
  return (o.org_name || '').trim().toLowerCase() === (me.name || '').trim().toLowerCase();
};

// ---- 3-ANGLE LIVE FACE SCANNER (FRONT -> LEFT -> RIGHT) ----
let modelsReady = false;
async function loadFaceModels() {
  if (modelsReady) return;
  if (!window.faceapi) throw new Error('Face AI library not loaded. Refresh the page.');
  await Promise.all([
    faceapi.nets.tinyFaceDetector.loadFromUri('/models'),
    faceapi.nets.faceLandmark68TinyNet.loadFromUri('/models'),
    faceapi.nets.faceRecognitionNet.loadFromUri('/models')
  ]);
  modelsReady = true;
}

function detectPose(landmarks) {
  const pts = landmarks.positions;
  const leftEyeX = (pts[36].x + pts[39].x) / 2;
  const rightEyeX = (pts[42].x + pts[45].x) / 2;
  const noseX = pts[30].x;
  const eyeSpan = Math.max(rightEyeX - leftEyeX, 1);
  const ratio = (noseX - leftEyeX) / eyeSpan;
  if (ratio >= 0.36 && ratio <= 0.64) return 'front';
  if (ratio > 0.64) return 'left';
  if (ratio < 0.36) return 'right';
  return 'unknown';
}

function openFaceScannerModal(titleText = '3-Angle Face Verification') {
  return new Promise(async (resolve, reject) => {
    const bg = document.createElement('div');
    bg.className = 'modal-bg';
    bg.innerHTML = `<div class="modal-box" role="dialog" aria-modal="true" style="max-width:460px;padding:20px">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
        <h2 style="margin:0;font-size:1.15rem">${esc(titleText)}</h2>
        <button type="button" class="close-x" id="fc-close">${ico('x', 18)}</button>
      </div>
      <p id="fc-instr" style="font-weight:700;color:var(--g);margin:0 0 10px;font-size:15px">Loading camera & AI models...</p>
      <div style="position:relative;width:100%;aspect-ratio:4/3;background:#111;border-radius:14px;overflow:hidden;margin-bottom:12px">
        <video id="fc-vid" autoplay muted playsinline style="width:100%;height:100%;object-fit:cover;transform:scaleX(-1)"></video>
        <div id="fc-ring" style="position:absolute;inset:14%;border:3px dashed rgba(255,255,255,.75);border-radius:50%;pointer-events:none;transition:border-color .2s"></div>
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px;margin-bottom:10px;font-size:12px;font-weight:700">
        <div id="st-front" style="padding:8px;border-radius:8px;background:#f2f5f3;color:#555">1. Front</div>
        <div id="st-left" style="padding:8px;border-radius:8px;background:#f2f5f3;color:#555">2. Turn Left</div>
        <div id="st-right" style="padding:8px;border-radius:8px;background:#f2f5f3;color:#555">3. Turn Right</div>
      </div>
      <small id="fc-hint" style="display:block;color:var(--m)">Keep your face centered inside the oval in good lighting.</small>
    </div>`;
    document.body.append(bg);

    let stream = null;
    let active = true;
    const cleanup = () => {
      active = false;
      if (stream) stream.getTracks().forEach(t => t.stop());
      bg.remove();
    };
    bg.querySelector('#fc-close').onclick = () => { cleanup(); reject(new Error('Face scan cancelled')); };

    try {
      await loadFaceModels();
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: 640, height: 480 } });
      const vid = bg.querySelector('#fc-vid');
      vid.srcObject = stream;
      await vid.play();

      const steps = [
        { key: 'front', label: 'Step 1 of 3: Look straight FRONT at the camera', el: bg.querySelector('#st-front') },
        { key: 'left', label: 'Step 2 of 3: Slowly turn your head to the LEFT', el: bg.querySelector('#st-left') },
        { key: 'right', label: 'Step 3 of 3: Slowly turn your head to the RIGHT', el: bg.querySelector('#st-right') }
      ];
      let idx = 0;
      let holdFrames = 0;
      const result = {};
      const instr = bg.querySelector('#fc-instr');
      const ring = bg.querySelector('#fc-ring');
      const opts = new faceapi.TinyFaceDetectorOptions({ inputSize: 320, scoreThreshold: 0.5 });

      const loop = async () => {
        if (!active) return;
        const step = steps[idx];
        instr.textContent = step.label;
        step.el.style.background = '#e0f2fe';
        step.el.style.color = '#0369a1';

        const det = await faceapi.detectSingleFace(vid, opts).withFaceLandmarks(true).withFaceDescriptor();
        if (det) {
          const pose = detectPose(det.landmarks);
          if (pose === step.key) {
            holdFrames++;
            ring.style.borderColor = '#22c55e';
            if (holdFrames >= 4) {
              result[step.key] = Array.from(det.descriptor);
              step.el.style.background = '#dcfce7';
              step.el.style.color = '#15803d';
              step.el.textContent = '✓ ' + step.el.textContent.replace(/^\d+\.\s*/, '');
              holdFrames = 0;
              idx++;
              if (idx >= steps.length) {
                instr.textContent = '✓ All 3 angles verified!';
                setTimeout(() => { cleanup(); resolve(result); }, 450);
                return;
              }
            }
          } else {
            holdFrames = 0;
            ring.style.borderColor = '#f59e0b';
          }
        } else {
          holdFrames = 0;
          ring.style.borderColor = 'rgba(255,255,255,.75)';
        }
        if (active) setTimeout(loop, 180);
      };
      loop();
    } catch (err) {
      cleanup();
      reject(new Error(err.message || 'Could not access webcam'));
    }
  });
}

function confirmBox(title, message, confirmLabel = 'Confirm', cancelLabel = 'Cancel', iconName = 'trash') {
  return new Promise(resolve => {
    const bg = document.createElement('div');
    bg.className = 'modal-bg';
    bg.innerHTML = `<div class="modal-box" role="dialog" aria-modal="true" aria-labelledby="mb-t">
      <div class="modal-ico">${ico(iconName, 24)}</div>
      <h2 id="mb-t">${esc(title)}</h2>
      <p>${esc(message)}</p>
      <div class="modal-btns">
        <button type="button" class="btn o" id="mb-no">${esc(cancelLabel)}</button>
        <button type="button" class="btn r" id="mb-yes">${esc(confirmLabel)}</button>
      </div>
    </div>`;
    const finish = val => { document.removeEventListener('keydown', onKey); bg.remove(); resolve(val); };
    const onKey = e => { if (e.key === 'Escape') finish(false); };
    bg.onclick = e => { if (e.target === bg) finish(false); };
    document.addEventListener('keydown', onKey);
    document.body.append(bg);
    bg.querySelector('#mb-no').onclick = () => finish(false);
    bg.querySelector('#mb-yes').onclick = () => finish(true);
    bg.querySelector('#mb-yes').focus();
  });
}

async function api(path, method = 'GET', body) {
  const r = await fetch('/api' + path, { method, headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + S.token }, body: body && JSON.stringify(body) });
  const d = await r.json().catch(() => ({}));
  if (r.status === 401 && S.token && !path.startsWith('/login')) { logout(); throw new Error('Please log in again'); }
  if (!r.ok) throw new Error(d.error || 'Something went wrong');
  return d;
}
const act = async (fn, ok) => { try { await fn(); if (ok) toast(ok); } catch (e) { toast(e.message); } };

// ---- DEDICATED LOGIN / REGISTER / FACE FORGOT-PW SCREEN ----
function authView() {
  syncDesktopTheme();
  app.className = 'auth';
  const ad = S.who === 'admin', reg = S.mode === 'register' && !ad, fgt = S.mode === 'forgot' && !ad;
  const faceDone = Boolean(CAPTURED_FACE);
  app.innerHTML = `<div class="auth-split">
    <div class="auth-banner">
      <div class="logo"><img src="logo.jpeg" alt="CVCS Logo"></div>
      <span class="role-pill" style="margin-top:16px">${WHO[S.who]} Desktop</span>
      <h1>Community Volunteer Connect</h1>
      <p>${DESC[S.who]}</p>
    </div>
    <div class="auth-panel">
      <div class="auth-box">
        ${(fgt || reg) ? `<button type="button" class="back-btn" style="margin-bottom:14px" onclick="S.mode='login';S.err='';CAPTURED_FACE=null;authView()">${ico('arrowLeft', 16)} Back to Sign In</button>` : ''}
        <h1 style="margin-bottom:4px">${fgt ? 'Face ID Password Reset' : reg ? `Create ${WHO[S.who]} Account` : `${WHO[S.who]} Sign In`}</h1>
        <p style="margin-bottom:18px">${fgt ? 'Scan your face (Front, Left, Right) to verify you are the owner and set a new password.' : reg ? 'Complete your details and 3-angle Face ID scan to sign up.' : `Enter your ${WHO[S.who].toLowerCase()} credentials to open your desktop.`}</p>
        <form onsubmit="submitAuth();return false">
        ${fgt
          ? `<input id="e" type="email" placeholder="Registered email" autocomplete="email" required>
             <button type="button" class="btn ${faceDone ? '' : 'o'}" style="margin-bottom:12px" onclick="startFaceCapture('Verify Owner Face (Front, Left, Right)')">
               ${ico('camera', 17)} ${faceDone ? '✓ 3-Angle Face Verified (Re-scan)' : 'Scan Face (Front, Left, Right)'}
             </button>
             <input id="p" type="password" placeholder="New password (6+ chars)" autocomplete="new-password" required>`
          : `${reg ? `<input id="n" placeholder="${S.who == 'organization' ? 'Organization name' : 'Full name'}" autocomplete="name" required>` : ''}
             ${reg && S.who === 'volunteer' ? `<select id="g" required>
               <option value="">Select gender...</option>
               <option value="Female">Female</option>
               <option value="Male">Male</option>
             </select>` : ''}
             <input id="e" type="email" placeholder="Email address" autocomplete="email" required>
             <input id="p" type="password" placeholder="Password" autocomplete="${reg ? 'new-password' : 'current-password'}" required>
             ${reg ? `<button type="button" class="btn ${faceDone ? '' : 'o'}" style="margin-bottom:12px" onclick="startFaceCapture('Register 3-Angle Face ID')">
               ${ico('camera', 17)} ${faceDone ? '✓ Face ID Captured (Front, Left, Right)' : 'Scan Face to Sign Up (Front, Left, Right)'}
             </button>` : ''}
             ${!ad && !reg ? `<p style="text-align:right;margin:-4px 0 14px;font-size:13px;cursor:pointer;color:var(--g)" onclick="S.mode='forgot';S.err='';CAPTURED_FACE=null;authView()">Forgot password?</p>` : ''}`}
        <div class="err">${esc(S.err)}</div>
        <button class="btn">${fgt ? 'Reset Password' : `${reg ? 'Complete Sign Up' : 'Sign In to'} ${WHO[S.who]} Desktop`}</button></form>
        ${ad ? '<p class="center" style="padding:16px 0 4px">Restricted administrator access only.</p>'
             : fgt ? `<p class="center" style="padding:16px 0 4px;cursor:pointer" onclick="S.mode='login';S.err='';CAPTURED_FACE=null;authView()">Remembered your password? <b style="color:var(--g)">Login</b></p>`
             : `<p class="center" style="padding:16px 0 4px;cursor:pointer" onclick="S.mode='${reg ? 'login' : 'register'}';S.err='';CAPTURED_FACE=null;authView()">${reg ? 'Already have an account? <b style="color:var(--g)">Sign in</b>' : `New ${WHO[S.who].toLowerCase()}? <b style="color:var(--g)">Create an account</b>`}</p>`}
      </div>
    </div>
  </div>`;
}

async function startFaceCapture(label) {
  const savedName = v('n'), savedGender = v('g'), savedEmail = v('e'), savedPw = v('p');
  try {
    CAPTURED_FACE = await openFaceScannerModal(label);
    S.err = '';
    authView();
    if ($('#n')) $('#n').value = savedName;
    if ($('#g')) $('#g').value = savedGender;
    if ($('#e')) $('#e').value = savedEmail;
    if ($('#p')) $('#p').value = savedPw;
    toast('3-angle face scan completed!');
  } catch (e) {
    S.err = e.message;
    authView();
    if ($('#n')) $('#n').value = savedName;
    if ($('#g')) $('#g').value = savedGender;
    if ($('#e')) $('#e').value = savedEmail;
    if ($('#p')) $('#p').value = savedPw;
  }
}

async function submitAuth() {
  try {
    if (S.mode === 'forgot' && S.who !== 'admin') {
      if (!CAPTURED_FACE) throw new Error('Please scan your face (Front, Left, Right) first.');
      await api('/reset-password-face', 'POST', {
        email: v('e'),
        role: S.who,
        faceData: CAPTURED_FACE,
        password: v('p')
      });
      CAPTURED_FACE = null;
      S.mode = 'login';
      S.err = '';
      authView();
      return toast('Face verified! Password has been reset.');
    }

    const reg = S.mode === 'register' && S.who !== 'admin';
    if (reg && S.who === 'volunteer' && !v('g')) throw new Error('Please select Female or Male');
    if (reg && !CAPTURED_FACE) throw new Error('Please scan your face (Front, Left, Right) before signing up.');

    const d = await api(reg ? '/register' : '/login', 'POST', {
      name: reg ? v('n') : undefined,
      gender: reg && S.who === 'volunteer' ? v('g') : undefined,
      role: S.who,
      email: v('e'),
      password: v('p'),
      faceData: reg ? CAPTURED_FACE : undefined
    });
    if (!reg && d.user.role !== S.who) throw new Error(`This account belongs to ${WHO[d.user.role]}, not ${WHO[S.who]}.`);
    CAPTURED_FACE = null;
    S.token = d.token; S.role = d.user.role; S.tab = 'home'; S.err = '';
    store.setItem('t', S.token); store.setItem('r', S.role);
    render();
  } catch (e) { S.err = e.message; authView(); }
}

function logout() {
  const prevRole = S.role || S.who || 'volunteer';
  store.clear();
  CURRENT_USER = null;
  CAPTURED_FACE = null;
  S = { mode: 'login', tab: 'home', err: '', who: prevRole, unread: 0 };
  authView();
}

// ---- SHELL ----
function shell(html) {
  syncDesktopTheme();
  const r = S.role, org = r === 'organization';
  const tabs = r === 'admin'
    ? [['home', 'home', 'Dashboard'], ['review', 'checkCircle', 'Approvals'], ['explore', 'search', 'All Events'], ['alerts', 'bell', 'Alerts'], ['me', 'user', 'Profile'], ['security', 'lock', 'Security']]
    : org
      ? [['home', 'home', 'Organizer Desk'], ['explore', 'calendar', 'My Events'], ['review', 'users', 'Applicants'], ['explore_all', 'search', 'Explore & Join'], ['apps', 'fileText', 'Applied'], ['alerts', 'bell', 'Alerts'], ['me', 'user', 'Profile'], ['security', 'lock', 'Security']]
      : [['home', 'home', 'Home'], ['explore', 'search', 'Explore'], ['apps', 'fileText', 'Applied'], ['alerts', 'bell', 'Alerts'], ['me', 'user', 'Profile'], ['security', 'lock', 'Security']];
  app.className = '';
  app.innerHTML = `<div class="mob-top"><span class="badge cat" style="margin:0">${WHO[r]} Desktop</span><button type="button" class="mob-logout" onclick="logout()">${ico('logOut', 15)} Logout</button></div>`
    + html + `<nav>
    <div class="brand"><img src="logo.jpeg" alt=""><b>Community Volunteer Connect</b></div>
    <div class="desk-role-tag">${WHO[r]} Desktop</div>
    ${tabs.map(t => `<button class="${S.tab == t[0] ? 'on' : ''}" onclick="go('${t[0]}')"><span>${ico(t[1], 20)}</span>${t[2]}${t[0] == 'alerts' && S.unread ? `<i>${S.unread}</i>` : ''}</button>`).join('')}
    <button class="nav-logout" onclick="logout()"><span>${ico('logOut', 20)}</span>Logout</button>
  </nav>`;
  const mainPane = document.getElementById('app');
  if (mainPane) mainPane.scrollTop = 0;
  scrollTo(0, 0);
}
const go = t => { S.tab = t; if (t == 'alerts') { openNote = null; SEL.clear(); } render(); };
async function render() {
  if (!S.token) return authView();
  try {
    const [cntRes, meRes] = await Promise.all([api('/notifications/count'), api('/me')]);
    S.unread = cntRes.n;
    CURRENT_USER = meRes;
    const V = {
      home,
      explore,
      explore_all: () => explore(true),
      apps,
      alerts,
      me: profile,
      security: securityView,
      review: S.role === 'admin' ? adminReview : orgReview
    };
    await (V[S.tab] || home)();
  } catch (e) { if (S.token) toast(e.message); }
}

// ---- HOME ----
async function home() {
  const u = CURRENT_USER || await api('/me');
  if (u.role === 'admin') {
    const [s, ops] = await Promise.all([api('/admin/stats'), api('/admin/opportunities')]);
    const totalSpots = ops.reduce((sum, o) => sum + (o.spots || 0), 0);
    const recent = ops.slice(0, 4);
    return shell(`<div class="hero"><span class="role-pill">${ico('shield', 14)} Admin Control Desktop</span><h1 style="margin:2px 0">System Overview</h1>
      <div class="stats"><div><b>${s.pending}</b><small>Pending</small></div><div><b>${s.approved}</b><small>Approved</small></div><div><b>${s.users}</b><small>Users</small></div></div></div>
      <button class="btn" onclick="go('review')">Review opportunities ${s.pending ? `(${s.pending})` : ''}</button>

      <h3 style="margin:18px 0 10px">Quick Actions</h3>
      <div class="qa">
        <div class="card qa-card" onclick="go('review')">
          <div class="qa-ico">${ico('checkCircle', 22)}</div>
          <b>Approvals</b>
          <p>${s.pending} pending review</p>
        </div>
        <div class="card qa-card" onclick="go('explore')">
          <div class="qa-ico">${ico('calendar', 22)}</div>
          <b>All Events</b>
          <p>${totalSpots} total spots</p>
        </div>
        <div class="card qa-card" onclick="go('alerts')">
          <div class="qa-ico">${ico('bell', 22)}</div>
          <b>Alerts</b>
          <p>${S.unread} unread notices</p>
        </div>
        <div class="card qa-card" onclick="go('me')">
          <div class="qa-ico">${ico('settings', 22)}</div>
          <b>Settings</b>
          <p>Account & security</p>
        </div>
      </div>

      <div class="card" style="margin-bottom:16px">
        <h3 style="margin-bottom:10px">Events by Category</h3>
        ${CATS.map(c => {
          const count = ops.filter(o => o.category === c).length;
          const pct = ops.length ? Math.round((count / ops.length) * 100) : 0;
          return `<div style="margin-bottom:8px">
            <div style="display:flex;justify-content:space-between;font-size:13px;margin-bottom:3px"><span>${c}</span><b>${count}</b></div>
            <div style="background:#e6ece9;height:7px;border-radius:99px;overflow:hidden"><div style="background:var(--g);width:${pct}%;height:100%;border-radius:99px"></div></div>
          </div>`;
        }).join('')}
      </div>

      <h3 style="margin:0 0 10px">Recent Submissions</h3>
      <div class="grid">${recent.map(o => `<div class="card" tabindex="0" onclick="go('review')">
        <span class="badge cat">${esc(o.category)}</span><span class="badge ${o.approval}">${o.approval}</span>
        <h3 style="margin-top:6px">${esc(o.title)}</h3>
        <p>${esc(o.org_name)} · ${ico('calendar', 14)} Work: ${esc(dateRange(o))}</p>
      </div>`).join('') || '<p class="center">No events submitted yet</p>'}</div>`);
  }

  if (u.role === 'organization') {
    const td = todayStr();
    return shell(`<div class="hero">
      <div class="hero-top">
        <div>
          <span class="role-pill">${ico('briefcase', 14)} Organizer Desktop</span>
          <h1 style="margin:2px 0">${esc(u.name)}</h1>
        </div>
        <button type="button" class="hero-cta" onclick="go('explore_all')">${ico('search', 16)} Join Community Events</button>
      </div>
      <div class="stats"><div><b>${u.events}</b><small>My Events</small></div><div><b>${u.applicants}</b><small>Pending Applicants</small></div></div>
    </div>
    <div class="card"><h3>Post a New Volunteer Opportunity</h3><br><form onsubmit="createOpp();return false">
      <label class="fld"><span>Event title</span><input id="t" placeholder="Title" required></label>
      <label class="fld"><span>Category</span><select id="c">${CATS.map(c => `<option>${c}</option>`).join('')}</select></label>
      <label class="fld"><span>Location</span><input id="l" placeholder="Location"></label>
      <label class="fld"><span>Registration deadline (last day to apply)</span><input id="rd" type="date" min="${td}" required></label>
      <div class="date-pair">
        <label class="fld"><span>Work start date</span><input id="d" type="date" min="${td}" required onchange="syncDates()"></label>
        <label class="fld"><span>Work end date</span><input id="ed" type="date" min="${td}" required></label>
      </div>
      <label class="fld"><span>Volunteer spots</span><input id="sp" type="number" min="1" max="1000" placeholder="Volunteer spots (default 20)"></label>
      <label class="fld"><span>Description</span><textarea id="ds" placeholder="Description"></textarea></label>
      <button class="btn">Submit for admin approval</button></form></div>`);
  }

  const ops = await api('/opportunities');
  ops.forEach(o => OPPS[o.id] = o);
  const open = ops.filter(o => !o.my_status && !isRegClosed(o) && !isWorkEnded(o) && (!o.spots || (o.taken || 0) < o.spots)).slice(0, 6);
  shell(`<div class="hero">
    <span class="role-pill">${ico('user', 14)} Community Volunteer Desktop</span>
    <h1 style="margin:2px 0">${esc(u.name)}</h1>
    <div class="stats"><div><b>${u.hours}</b><small>Hours logged</small></div><div><b>${u.joined}</b><small>Events joined</small></div><div><b>${u.pending}</b><small>Pending review</small></div></div>
  </div>
  <div class="sec-head" style="margin-top:4px">
    <h3>Recommended for you</h3>
    <button type="button" class="link-btn" onclick="go('explore')">View all ${ico('arrowRight', 14)}</button>
  </div>
  <div class="grid">${open.map(o => oppCard(o, false)).join('') || `<div class="card center" style="grid-column:1/-1;padding:28px 16px"><p style="margin-bottom:12px">No open opportunities right now. Check your applications or explore past events.</p><button class="btn s" onclick="go('apps')">View my applications</button></div>`}</div>`);
}

function syncDates() {
  const s = document.getElementById('d'), e = document.getElementById('ed'), rd = document.getElementById('rd');
  if (!s || !s.value) return;
  if (e) {
    e.min = s.value;
    if (!e.value || e.value < s.value) e.value = s.value;
  }
  if (rd && !rd.value) {
    rd.value = s.value;
  }
}

const createOpp = () => act(async () => {
  const start = v('d'), end = v('ed') || start, deadline = v('rd') || start;
  if (end < start) throw new Error('Work end date cannot be earlier than work start date');
  if (deadline > end) throw new Error('Registration deadline cannot be after work end date');
  await api('/opportunities', 'POST', {
    title: v('t'),
    category: v('c'),
    location: v('l'),
    reg_deadline: deadline,
    date: start,
    end_date: end,
    spots: v('sp'),
    description: v('ds')
  });
  S.tab = 'explore'; render();
}, 'Sent to admin for approval');

const oppCard = (o, joinMode = false) => {
  const regClosed = isRegClosed(o);
  const ended = isWorkEnded(o);
  const left = o.spots ? Math.max(o.spots - (o.taken || 0), 0) : null;
  const spotTag = ended ? '<span class="spot-pill expired">Completed</span>'
    : regClosed ? '<span class="spot-pill expired">Reg. Closed</span>'
    : left === null ? ''
    : left === 0 ? '<span class="spot-pill full">Full</span>'
    : left <= 3 ? `<span class="spot-pill low">${left} left</span>`
    : `<span class="spot-pill">${left} spots left</span>`;
  return `<div class="card opp-card ${(regClosed || ended) ? 'is-expired' : ''}" style="cursor:default">
    <div class="opp-top">
      <div><span class="badge cat">${esc(o.category)}</span>${o.approval && o.approval != 'approved' ? `<span class="badge ${o.approval}">${o.approval}</span>` : ''}${o.my_status ? `<span class="badge ${o.my_status}">${o.my_status}</span>` : ''}</div>
      ${spotTag}
    </div>
    <h3>${esc(o.title)}</h3>
    <p class="opp-org">${ico('briefcase', 13)} ${esc(o.org_name)}</p>
    <p class="opp-desc">${esc(o.description) || 'No description provided.'}</p>
    <div class="opp-foot">
      <span class="meta-line">${ico('clock', 14)} Apply by: <b>${esc(regDeadlineOf(o))}</b> &nbsp;·&nbsp; ${ico('calendar', 14)} Work: ${esc(dateRange(o))} &nbsp;·&nbsp; ${ico('mapPin', 14)} ${esc(o.location)}</span>
      <button type="button" class="link-btn opp-more" onclick="detail(${o.id},${joinMode})" style="cursor:pointer;font-weight:700;padding:4px 8px;border-radius:8px">${joinMode ? 'View & Join' : 'Details'} ${ico('arrowRight', 13)}</button>
    </div>
  </div>`;
};

// ---- EXPLORE ----
async function explore(joinMode = false) {
  const orgOwn = S.role === 'organization' && !joinMode;
  const endpoint = joinMode
    ? `/opportunities?all=1&q=${encodeURIComponent(query)}&category=${encodeURIComponent(cat)}`
    : `/opportunities?q=${encodeURIComponent(query)}&category=${encodeURIComponent(cat)}`;
  let ops = await api(endpoint);
  if (orgOwn) ops = ops.filter(o => isMyOrgEvent(o, CURRENT_USER));
  ops.forEach(o => OPPS[o.id] = o);
  if (openOnly && !orgOwn) ops = ops.filter(o => !isRegClosed(o) && !isWorkEnded(o) && (!o.spots || (o.taken || 0) < o.spots));

  const title = orgOwn ? 'My Events' : joinMode ? 'Explore & Join Opportunities' : S.role === 'admin' ? 'All Events' : 'Explore Opportunities';
  const rerender = joinMode ? 'explore(true)' : 'explore(false)';

  shell(`<div class="sec-head" style="margin-bottom:12px">
    <h1 style="margin:0">${title}</h1>
    <span class="count-pill">${ops.length} ${ops.length === 1 ? 'event' : 'events'}</span>
  </div>
  <div class="search-row">
    <div class="search-wrap" style="flex:1;margin:0">${ico('search', 18)}<input id="q" type="search" placeholder="Search by title, organizer, or location..." value="${esc(query)}" onchange="query=this.value;${rerender}"></div>
    ${(query || cat || openOnly) ? `<button type="button" class="btn s o" style="margin:0" onclick="query='';cat='';openOnly=false;${rerender}">Clear</button>` : ''}
  </div>
  <div class="chips" style="margin-top:10px">
    ${['', ...CATS].map(c => `<span class="chip ${cat == c ? 'on' : ''}" tabindex="0" onclick="cat='${c}';${rerender}">${c || 'All'}</span>`).join('')}
    ${!orgOwn ? `<span class="chip ${openOnly ? 'on' : ''}" tabindex="0" onclick="openOnly=!openOnly;${rerender}">Open for registration</span>` : ''}
  </div>
  <div class="grid">${ops.map(o => oppCard(o, joinMode)).join('') || `<div class="card center" style="grid-column:1/-1;padding:32px 16px"><div style="color:var(--m);margin-bottom:8px">${ico('search', 34)}</div><p>No matching opportunities found</p></div>`}</div>`);
}

function detail(id, joinMode = false) {
  const o = OPPS[id]; if (!o) return;
  const el = document.createElement('div'); el.className = 'sheet';
  const closeSheet = () => { document.removeEventListener('keydown', onKey); el.remove(); };
  const onKey = e => { if (e.key === 'Escape') closeSheet(); };
  el.onclick = e => e.target == el && closeSheet();
  document.addEventListener('keydown', onKey);

  const isOwnEvent = S.role === 'organization' && isMyOrgEvent(o, CURRENT_USER);
  const canJoin = S.role === 'volunteer' || (S.role === 'organization' && (joinMode || !isOwnEvent));
  const regClosed = isRegClosed(o);
  const ended = isWorkEnded(o);
  const full = o.spots && (o.taken || 0) >= o.spots;
  const left = Math.max((o.spots || 0) - (o.taken || 0), 0);
  const pct = o.spots ? Math.min(100, Math.round(((o.taken || 0) / o.spots) * 100)) : 0;
  const endDate = endOf(o);
  const regDeadline = regDeadlineOf(o);
  let joinChoice = '';

  el.innerHTML = `<div role="dialog" aria-label="${esc(o.title)}">
    <div class="sheet-head">
      <div>
        <span class="badge cat">${esc(o.category)}</span>
        ${o.approval ? `<span class="badge ${o.approval}">${o.approval}</span>` : ''}
        ${ended ? '<span class="badge rejected">Work Ended</span>' : regClosed ? '<span class="badge rejected">Registration Closed</span>' : ''}
      </div>
      <button type="button" class="close-x" aria-label="Close" onclick="this.closest('.sheet').click()">${ico('x', 18)}</button>
    </div>
    <h1 style="margin:6px 0 14px">${esc(o.title)}</h1>
    <div class="detail-grid">
      <div><small>Organizer</small><b>${esc(o.org_name)}</b></div>
      <div><small>Location</small><b>${esc(o.location || 'TBD')}</b></div>
      <div><small>Registration Deadline</small><b>${esc(regDeadline || 'TBD')}</b></div>
      <div><small>Availability</small><b>${ended ? 'Work period ended' : regClosed ? 'Registration closed' : `${left} of ${o.spots} spots left`}</b></div>
      <div><small>Work Start Date</small><b>${esc(o.date || 'TBD')}</b></div>
      <div><small>Work End Date</small><b>${esc(endDate || 'TBD')}</b></div>
    </div>
    <div class="spot-bar"><div style="width:${pct}%"></div></div>
    <p style="color:var(--t);line-height:1.65;margin:16px 0 20px">${esc(o.description) || 'No description provided.'}</p>
    ${canJoin && isOwnEvent ? `<div class="status-note">This is your own organization's event.</div>`
      : canJoin && o.my_status ? `<div class="status-note">Your application status: <span class="badge ${o.my_status}" style="margin:0 0 0 6px">${o.my_status}</span></div>`
      : canJoin && regClosed ? `<div class="expired-note">${ico('clock', 20)}<div><b>Registration has closed</b><span>Applications closed on ${esc(regDeadline)}.</span></div></div>`
      : canJoin && full ? '<div class="status-note">All volunteer spots for this event have been filled.</div>'
      : canJoin ? `<div style="margin-bottom:14px">
          <span style="display:block;font-size:.86rem;font-weight:600;color:var(--m);margin-bottom:8px">Do you want to join and participate in this work?</span>
          <div style="display:flex;gap:10px">
            <button type="button" class="btn o" id="yn-yes" style="flex:1;padding:11px">Yes, I want to join</button>
            <button type="button" class="btn o" id="yn-no" style="flex:1;padding:11px">No</button>
          </div>
          <small id="yn-msg" style="display:block;margin-top:8px;color:var(--m);font-weight:600">Please select Yes or No above.</small>
        </div>
        <button class="btn" id="ap" disabled style="opacity:.5;cursor:not-allowed">Submit Application</button>` : ''}
    ${S.role == 'organization' && isOwnEvent ? `<button class="btn r" id="del" style="margin-top:10px">Delete event</button>` : ''}
    ${S.role == 'admin' ? `<div style="display:flex;gap:10px;margin-top:10px">
      <button class="btn" id="adm-app">Approve</button>
      <button class="btn r" id="adm-rej">Reject</button>
    </div>` : ''}
  </div>`;
  document.body.append(el);
  if ($('#yn-yes')) {
    const yesBtn = $('#yn-yes'), noBtn = $('#yn-no'), msg = $('#yn-msg'), apBtn = $('#ap');
    yesBtn.onclick = () => {
      joinChoice = 'Yes';
      yesBtn.className = 'btn';
      yesBtn.textContent = '✓ Yes, I want to join';
      noBtn.className = 'btn o';
      noBtn.textContent = 'No';
      msg.textContent = 'Selected: Yes — click Submit Application below.';
      msg.style.color = 'var(--g)';
      apBtn.disabled = false;
      apBtn.style.opacity = '1';
      apBtn.style.cursor = 'pointer';
    };
    noBtn.onclick = () => {
      joinChoice = 'No';
      noBtn.className = 'btn r';
      noBtn.textContent = '✕ No';
      yesBtn.className = 'btn o';
      yesBtn.textContent = 'Yes, I want to join';
      msg.textContent = 'Selected: No — application will not be submitted.';
      msg.style.color = '#c53030';
      apBtn.disabled = true;
      apBtn.style.opacity = '.5';
      apBtn.style.cursor = 'not-allowed';
    };
  }
  if ($('#ap')) $('#ap').onclick = () => act(async () => {
    if (isRegClosed(o)) throw new Error('Registration has closed');
    if (joinChoice !== 'Yes') throw new Error('Please select Yes first');
    await api(`/opportunities/${o.id}/apply`, 'POST', { motivation: 'Yes' });
    closeSheet(); S.tab = 'apps'; render();
  }, 'Application submitted');
  if ($('#del')) $('#del').onclick = async () => {
    const ok = await confirmBox('Delete this event?', 'This will permanently delete the event and all volunteer applications.', 'Confirm', 'Cancel');
    if (ok) act(async () => { await api('/opportunities/' + o.id, 'DELETE'); closeSheet(); explore(); }, 'Event deleted');
  };
  if ($('#adm-app')) $('#adm-app').onclick = () => { closeSheet(); decide(o.id, 'approved'); };
  if ($('#adm-rej')) $('#adm-rej').onclick = () => { closeSheet(); decide(o.id, 'rejected'); };
}

// ---- MY APPLICATIONS ----
async function apps() {
  const all = await api('/applications/mine');
  const a = all.filter(x => fil == 'all' || x.status == fil);
  const cnt = st => st === 'all' ? all.length : all.filter(x => x.status === st).length;
  shell(`<h1>My Applications</h1><div class="chips">${['all', 'pending', 'accepted', 'completed', 'rejected'].map(s => `<span class="chip ${fil == s ? 'on' : ''}" tabindex="0" onclick="fil='${s}';apps()">${s} (${cnt(s)})</span>`).join('')}</div>
  <div class="grid">${a.map(x => `<div class="card opp-card">
    <div class="opp-top"><span class="badge ${x.status}">${x.status}</span>${x.hours ? `<span class="spot-pill">${ico('clock', 12)} ${x.hours} hrs</span>` : ''}</div>
    <h3>${esc(x.title)}</h3>
    ${x.org_name ? `<p class="opp-org">${ico('briefcase', 13)} ${esc(x.org_name)}</p>` : ''}
    <p class="meta-line" style="margin-top:8px">${ico('calendar', 14)} Work: ${esc(dateRange(x))} &nbsp;·&nbsp; ${ico('mapPin', 14)} ${esc(x.location)}</p>
    ${x.status == 'pending' ? `<div style="margin-top:12px"><button class="btn s o" style="margin:0" onclick="withdraw(${x.id})">Withdraw application</button></div>` : ''}
  </div>`).join('') || `<div class="card center" style="grid-column:1/-1;padding:28px 16px"><p style="margin-bottom:12px">No applications in this category yet.</p><button class="btn s" onclick="go('${S.role === 'organization' ? 'explore_all' : 'explore'}')">Explore Opportunities</button></div>`}</div>`);
}
async function withdraw(id) {
  const ok = await confirmBox('Withdraw application?', 'Are you sure you want to withdraw this application?', 'Withdraw', 'Keep');
  if (ok) act(async () => { await api('/applications/' + id, 'DELETE'); apps(); }, 'Application withdrawn');
}

// ---- ORGANIZER: review applicants ----
async function orgReview() {
  const [a, allOps] = await Promise.all([api('/applications/org'), api('/opportunities')]);
  const myOps = allOps.filter(o => isMyOrgEvent(o, CURRENT_USER));
  const myOpIds = new Set(myOps.map(o => o.id));
  const myApps = a.filter(x => myOpIds.has(x.opp_id));

  const enrolledTotal = myApps.filter(x => x.status === 'accepted' || x.status === 'completed').length;
  const pendingTotal = myApps.filter(x => x.status === 'pending').length;

  const byEvent = orgEvtFil === 'all' ? myApps : myApps.filter(x => String(x.opp_id) === orgEvtFil);
  const filtered = byEvent.filter(x => orgFil === 'all' || x.status === orgFil);
  const cnt = st => st === 'all' ? byEvent.length : byEvent.filter(x => x.status === st).length;

  shell(`<div class="sec-head" style="margin-bottom:14px">
    <h1 style="margin:0">Applicants & Enrollment</h1>
    <span class="count-pill">${enrolledTotal} Enrolled · ${pendingTotal} Pending</span>
  </div>

  ${myOps.length ? `<div class="card" style="margin-bottom:16px">
    <h3 style="margin-bottom:10px">Enrollment in My Events (${myOps.length})</h3>
    <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:10px">
      ${myOps.map(o => {
        const enrolled = myApps.filter(x => x.opp_id === o.id && (x.status === 'accepted' || x.status === 'completed')).length;
        const pend = myApps.filter(x => x.opp_id === o.id && x.status === 'pending').length;
        const activeEvt = String(o.id) === orgEvtFil;
        return `<div style="padding:10px 12px;border:1.5px solid ${activeEvt ? 'var(--g)' : 'var(--line)'};border-radius:12px;cursor:pointer;background:${activeEvt ? 'rgba(30,64,175,.06)' : 'var(--bg)'}" onclick="orgEvtFil='${activeEvt ? 'all' : o.id}';orgReview()">
          <b style="display:block;font-size:.92rem">${esc(o.title)}</b>
          <small style="color:var(--g);font-weight:700">${enrolled} / ${o.spots} enrolled</small>${pend ? ` · <small style="color:#b7791f;font-weight:600">${pend} pending</small>` : ''}
        </div>`;
      }).join('')}
    </div>
  </div>` : '<div class="card" style="margin-bottom:16px"><p>You have not posted any events yet.</p></div>'}

  <div class="chips">
    ${['all', 'pending', 'accepted', 'completed', 'rejected'].map(s => `<span class="chip ${orgFil == s ? 'on' : ''}" tabindex="0" onclick="orgFil='${s}';orgReview()">${s} (${cnt(s)})</span>`).join('')}
    ${orgEvtFil !== 'all' ? `<span class="chip on" tabindex="0" onclick="orgEvtFil='all';orgReview()">Clear event filter ✕</span>` : ''}
  </div>

  <div class="grid">${filtered.map(x => {
    const g = (x.gender || '').trim();
    const gStyle = g.toLowerCase() === 'female' ? 'background:#fce7f3;color:#be185d' : g.toLowerCase() === 'male' ? 'background:#dbeafe;color:#1d4ed8' : '';
    return `<div class="card">
      <div class="opp-top">
        <div>
          <span class="badge ${x.status}">${x.status}</span>
          ${g ? `<span class="badge" style="${gStyle}">${esc(g)}</span>` : ''}
        </div>
        ${x.hours ? `<span class="spot-pill">${ico('clock', 12)} ${x.hours} hrs</span>` : ''}
      </div>
      <h3>${esc(x.volunteer)}</h3>
      <p class="opp-org">${ico('briefcase', 13)} ${esc(x.title)}</p>
      ${x.skills ? `<p class="meta-line" style="margin-top:6px">${ico('wrench', 14)} ${esc(x.skills)}</p>` : ''}
      ${[x.occupation && `${ico('briefcase', 14)} ${esc(x.occupation)}`, x.location && `${ico('mapPin', 14)} ${esc(x.location)}`, x.phone && `${ico('phone', 14)} ${esc(x.phone)}`, x.dob && `${ico('calendar', 14)} ${esc(x.dob)}`].filter(Boolean).map(t => `<p class="meta-line">${t}</p>`).join('')}
      ${x.motivation ? `<p style="margin-top:6px">Confirmed: <b>${esc(x.motivation)}</b></p>` : ''}
      <div style="margin-top:10px">
        ${x.status == 'pending' ? `<button class="btn s" onclick="setSt(${x.id},'accepted')">Accept</button><button class="btn s r" onclick="setSt(${x.id},'rejected')">Reject</button>` : ''}
        ${x.status == 'accepted' ? `<button class="btn s o" onclick="complete(${x.id})">Mark completed</button><button class="btn s r" onclick="rejectAccepted(${x.id},'${esc(x.volunteer)}')">Reject / Remove</button>` : ''}
        ${x.status == 'rejected' ? `<button class="btn s o" onclick="setSt(${x.id},'accepted')">Re-accept</button>` : ''}
      </div>
    </div>`;
  }).join('') || '<p class="center">No applicants in this filter</p>'}</div>`);
}
const setSt = (id, status, hours) => act(async () => { await api('/applications/' + id, 'PATCH', { status, hours }); orgReview(); }, `Applicant marked ${status}`);
async function rejectAccepted(id, name) {
  const ok = await confirmBox(`Remove ${name}?`, 'This volunteer was previously accepted. Rejecting them will remove them from the event and free up their spot.', 'Reject & Remove', 'Keep');
  if (ok) setSt(id, 'rejected');
}
function complete(id) { const h = prompt('How many hours did they volunteer?', '4'); if (h !== null) setSt(id, 'completed', parseInt(h) || 0); }

// ---- ADMIN: approve / reject ----
async function adminReview() {
  const a = await api('/admin/opportunities');
  a.forEach(o => OPPS[o.id] = o);
  shell(`<h1>Approvals</h1><div class="grid">${a.map(o => `<div class="card" tabindex="0" role="button" onclick="detail(${o.id})" onkeydown="if(event.key=='Enter')detail(${o.id})">
    <div class="opp-top">
      <div><span class="badge cat">${esc(o.category)}</span><span class="badge ${o.approval}">${o.approval}</span></div>
      <span class="opp-more">Open ${ico('arrowRight', 13)}</span>
    </div>
    <h3>${esc(o.title)}</h3>
    <p>${esc(o.org_name)}</p>
    <p class="meta-line">${ico('clock', 14)} Apply by: ${esc(regDeadlineOf(o))} &nbsp;·&nbsp; ${ico('calendar', 14)} Work: ${esc(dateRange(o))} &nbsp;·&nbsp; ${ico('mapPin', 14)} ${esc(o.location)} &nbsp;·&nbsp; ${ico('users', 14)} ${o.spots}</p>
    <p>${esc(o.description)}</p>
    <div style="margin-top:8px" onclick="event.stopPropagation()">
      <button class="btn s" onclick="decide(${o.id},'approved')">Approve</button>
      <button class="btn s r" onclick="decide(${o.id},'rejected')">Reject</button>
    </div>
  </div>`).join('') || '<p class="center">Nothing to review</p>'}</div>`);
}
const decide = (id, approval) => act(async () => { await api('/admin/opportunities/' + id, 'PATCH', { approval }); adminReview(); });

// ---- ALERTS ----
let NOTES = {}, NOTE_LIST = [], openNote = null, SEL = new Set();
const subj = m => /^Welcome/.test(m) ? 'Welcome to CVCS'
  : /^New opportunity posted:/.test(m) ? 'New opportunity'
  : /application for .+ is pending review/.test(m) ? 'Application received'
  : /application for .+ was (\w+)/.test(m) ? 'Application ' + m.match(/was (\w+)/)[1]
  : /applied to/.test(m) ? 'New application'
  : /needs approval/.test(m) ? 'Approval needed'
  : /opportunity .+ was (approved|rejected)/.test(m) ? 'Opportunity ' + m.match(/was (approved|rejected)/)[1]
  : /cancelled/.test(m) ? 'Event cancelled' : m.slice(0, 40);
const when = (c, full) => {
  const d = new Date(String(c).replace(' ', 'T') + 'Z'); if (isNaN(d)) return c;
  if (full) return d.toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
  return d.toDateString() == new Date().toDateString() ? d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : d.toLocaleDateString([], { day: 'numeric', month: 'short' });
};
const noteGo = m => (S.role == 'volunteer' || S.role == 'organization') && /^New opportunity posted:/i.test(m) ? ['apply', 'View & Apply']
  : /application for .+ was/i.test(m) ? ['apps', 'View my applications']
  : S.role == 'organization' && /applied to/.test(m) ? ['review', 'View applicants']
  : S.role == 'admin' && /needs approval/.test(m) ? ['review', 'Review approvals']
  : S.role == 'organization' && /opportunity/.test(m) ? ['explore', 'View my events'] : null;

async function openOppFromNote(id) {
  const msg = NOTES[id]?.message || '';
  const title = (msg.match(/New opportunity posted:\s*"([^"]+)"/) || [])[1] || '';
  openNote = null; cat = ''; query = '';
  S.tab = S.role === 'organization' ? 'explore_all' : 'explore';
  await render();
  if (title) {
    const match = Object.values(OPPS).find(o => o.title === title);
    if (match) detail(match.id, S.role === 'organization');
  }
}

function renderInbox() {
  const n = NOTE_LIST;
  const allChecked = n.length > 0 && SEL.size === n.length;
  const hasUnread = n.some(x => !x.read);
  const bar = n.length ? `<div class="inbox-bar">
    <label class="chk-wrap" title="Select all"><input type="checkbox" ${allChecked ? 'checked' : ''} onchange="toggleAll(this.checked)"><span>${SEL.size ? `${SEL.size} selected` : 'Select all'}</span></label>
    ${SEL.size ? `<button type="button" class="bin-btn active" title="Delete selected" onclick="bulkDelete()">${ico('trash', 16)}<span>Delete</span></button>
      <button class="btn s o" onclick="bulkRead(1)">Mark read</button>
      <button class="btn s o" onclick="bulkRead(0)">Mark unread</button>`
    : (hasUnread ? `<button class="btn s o" onclick="act(async()=>{await api('/notifications/read','POST');render()})">Mark all as read</button>` : '')}
  </div>` : '';

  shell(`<h1>Notifications</h1>${bar}
  ${n.length ? `<div class="inbox">${n.map(x => `<div class="mail ${x.read ? 'read' : 'unread'} ${SEL.has(x.id) ? 'selected' : ''}" onclick="openMsg(${x.id})">
    <input type="checkbox" class="mail-chk" ${SEL.has(x.id) ? 'checked' : ''} onclick="event.stopPropagation();toggleSel(${x.id},this.checked)" aria-label="Select notification">
    <span class="dot">${x.read ? '' : '●'}</span>
    <div class="txt"><b>${esc(subj(x.message))}</b><span>${esc(x.message)}</span></div>
    <time>${esc(when(x.created))}</time>
    <button type="button" class="mail-act" onclick="event.stopPropagation();toggleRead(${x.id},${x.read ? 0 : 1})"><span>${x.read ? 'Mark unread' : 'Mark read'}</span></button>
  </div>`).join('')}</div>` : '<p class="center">No notifications yet</p>'}`);
}

function toggleSel(id, checked) { checked ? SEL.add(id) : SEL.delete(id); renderInbox(); }
function toggleAll(checked) { SEL = checked ? new Set(NOTE_LIST.map(x => x.id)) : new Set(); renderInbox(); }
const toggleRead = (id, read) => act(async () => { await api('/notifications/' + id, 'PATCH', { read }); alerts(); });
const bulkRead = read => act(async () => {
  await Promise.all([...SEL].map(id => api('/notifications/' + id, 'PATCH', { read })));
  SEL.clear(); alerts();
});
async function bulkDelete() {
  const count = SEL.size;
  if (!count) return;
  const ok = await confirmBox(`Delete ${count} notification${count > 1 ? 's' : ''}?`, 'This cannot be undone.', 'Delete', 'Cancel');
  if (ok) act(async () => {
    await Promise.all([...SEL].map(id => api('/notifications/' + id, 'DELETE')));
    SEL.clear(); alerts();
  }, 'Deleted');
}

async function alerts() {
  NOTE_LIST = await api('/notifications');
  NOTES = Object.fromEntries(NOTE_LIST.map(x => [x.id, x]));
  SEL = new Set([...SEL].filter(id => NOTES[id]));
  if (openNote && NOTES[openNote]) {
    const x = NOTES[openNote], dest = noteGo(x.message);
    return shell(`<div class="mailbar">
      <button type="button" class="back-btn" onclick="openNote=null;alerts()">${ico('arrowLeft', 16)} Back to Inbox</button>
      <div class="mailbar-acts">
        <button class="btn s o" onclick="toggleRead(${x.id},0);openNote=null">${ico('mail', 15)} Mark unread</button>
        <button class="btn s r" onclick="delNote(${x.id})">${ico('trash', 15)} Delete</button>
      </div>
    </div>
    <div class="card msg narrow">
      <div class="msg-head"><div class="msg-from"><div class="msg-ava">${ico('bell', 20)}</div><div><b>CVCS System</b><span>${esc(when(x.created, true))}</span></div></div></div>
      <hr class="msg-div">
      <h1>${esc(subj(x.message))}</h1>
      <p class="body">${esc(x.message)}</p>
      ${dest ? `<div class="msg-foot"><button class="btn s msg-go" onclick="${dest[0] === 'apply' ? `openOppFromNote(${x.id})` : `openNote=null;go('${dest[0]}')`}">${esc(dest[1])} ${ico('arrowRight', 15)}</button></div>` : ''}
    </div>`);
  }
  renderInbox();
}
async function openMsg(id) {
  openNote = id;
  if (NOTES[id] && !NOTES[id].read) await api('/notifications/' + id, 'PATCH', { read: 1 }).catch(() => {});
  render();
}
async function delNote(id) {
  const ok = await confirmBox('Delete notification?', 'This message will be permanently removed.', 'Delete', 'Cancel');
  if (ok) act(async () => { await api('/notifications/' + id, 'DELETE'); openNote = null; alerts(); }, 'Deleted');
}

// ---- PROFILE ----
async function profile() {
  const u = await api('/me');
  CURRENT_USER = u;
  const org = u.role === 'organization', adm = u.role === 'admin';
  const ini = (u.name || '?').trim().split(/\s+/).map(p => p[0]).slice(0, 2).join('').toUpperCase();
  const priv = (k, val) => `<select id="${k}" class="priv" title="Visibility"><option value="0" ${!val ? 'selected' : ''}>Private</option><option value="1" ${val ? 'selected' : ''}>Public</option></select>`;

  const L = org
    ? {
        page: 'Organization Profile',
        name: 'Organization Name',
        occ: 'Organization Type',
        occPh: 'NGO, College Club, Community Group...',
        dob: 'Established Date',
        phone: 'Phone Number',
        loc: 'Location',
        skills: 'Focus Areas',
        skillsPh: 'Environment, Youth Education, Health...'
      }
    : adm
      ? {
          page: 'Admin Profile',
          name: 'Admin Name',
          occ: 'Role / Department',
          occPh: 'Platform Coordinator...',
          dob: 'Date of Birth',
          phone: 'Phone Number',
          loc: 'Location',
          skills: 'Responsibilities',
          skillsPh: 'Approvals, Moderation...'
        }
      : {
          page: 'My Profile',
          name: 'Full Name',
          occ: 'Occupation',
          occPh: 'Student, Engineer, Teacher...',
          dob: 'Date of Birth',
          phone: 'Phone Number',
          loc: 'Location',
          skills: 'Skills & Interests',
          skillsPh: 'First aid, Teaching, Gardening...'
        };

  shell(`<h1>${L.page}</h1>
  <div class="card" style="max-width:640px;margin:0">
    <div style="display:flex;align-items:center;gap:16px;padding-bottom:18px;margin-bottom:20px;border-bottom:1px solid var(--line)">
      <div class="avatar">${esc(ini)}</div>
      <div>
        <h3 style="margin:0 0 2px">${esc(u.name)}</h3>
        <p style="margin:0 0 6px;color:var(--m);font-size:.9rem">${esc(u.email)}</p>
        <span class="badge cat" style="margin:0">${WHO[u.role]}</span>
      </div>
    </div>

    <form onsubmit="saveProfile();return false">
      <div style="display:flex;flex-direction:column;gap:14px">
        <label class="fld" style="margin:0"><span>${L.name}</span><input id="pn" value="${esc(u.name)}" required></label>
        ${!org && !adm ? `<label class="fld" style="margin:0"><span>Gender</span><select id="pg" style="margin:0">
          <option value="" ${!u.gender ? 'selected' : ''}>Select gender...</option>
          <option value="Female" ${u.gender === 'Female' ? 'selected' : ''}>Female</option>
          <option value="Male" ${u.gender === 'Male' ? 'selected' : ''}>Male</option>
        </select></label>` : ''}
        <label class="fld" style="margin:0"><span>${L.occ}</span><div class="row"><input id="po" value="${esc(u.occupation)}" placeholder="${L.occPh}">${priv('po_p', u.occupation_public)}</div></label>
        <label class="fld" style="margin:0"><span>${L.dob}</span><div class="row"><input id="pd" type="date" value="${esc(u.dob)}">${priv('pd_p', u.dob_public)}</div></label>
        <label class="fld" style="margin:0"><span>${L.phone}</span><div class="row"><input id="pp" type="tel" value="${esc(u.phone)}" placeholder="+975 ...">${priv('pp_p', u.phone_public)}</div></label>
        <label class="fld" style="margin:0"><span>${L.loc}</span><div class="row"><input id="pl" value="${esc(u.location)}" placeholder="Deothang, Samdrup Jongkhar, Thimphu...">${priv('pl_p', u.location_public)}</div></label>
        <label class="fld" style="margin:0"><span>${L.skills}</span><input id="ps" value="${esc(u.skills)}" placeholder="${L.skillsPh}"></label>
      </div>
      <div style="margin-top:20px">
        <button class="btn">Save Changes</button>
      </div>
    </form>
  </div>`);
}
const saveProfile = () => act(async () => {
  await api('/me', 'PUT', {
    name: v('pn'), gender: v('pg'), occupation: v('po'), occupation_public: v('po_p'),
    dob: v('pd'), dob_public: v('pd_p'), phone: v('pp'), phone_public: v('pp_p'),
    location: v('pl'), location_public: v('pl_p'), skills: v('ps')
  });
  profile();
}, 'Profile updated');

// ---- SECURITY (Change Password + Update 3-Angle Face ID) ----
function securityView() {
  const hasFace = Boolean(CURRENT_USER && CURRENT_USER.has_face_id);
  shell(`<h1>Security</h1>
  <div class="card" style="max-width:640px;margin:0 0 18px">
    <h3>Change Password</h3>
    <p class="hint">Use at least 6 characters with a mix of uppercase, lowercase, and numbers.</p>
    <form onsubmit="changePw();return false">
      <label class="fld"><span>Current Password</span><div class="pw-wrap"><input id="cp" type="password" required autocomplete="current-password"><button type="button" class="pw-eye" onclick="togglePw('cp',this)">${ico('eye', 18)}</button></div></label>
      <label class="fld"><span>New Password</span><div class="pw-wrap"><input id="np" type="password" required minlength="6" autocomplete="new-password" oninput="checkPwStr(this.value)"><button type="button" class="pw-eye" onclick="togglePw('np',this)">${ico('eye', 18)}</button></div></label>
      <div class="pw-str"><div id="str-b" class="str-bar"><span></span><span></span><span></span></div><small id="str-t">Enter a new password</small></div>
      <label class="fld" style="margin-top:12px"><span>Confirm New Password</span><div class="pw-wrap"><input id="cnp" type="password" required minlength="6" autocomplete="new-password"><button type="button" class="pw-eye" onclick="togglePw('cnp',this)">${ico('eye', 18)}</button></div></label>
      <button class="btn">Update Password</button>
    </form>
  </div>

  ${S.role !== 'admin' ? `<div class="card" style="max-width:640px;margin:0">
    <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:8px">
      <h3 style="margin:0">3-Angle Face ID (Front, Left, Right)</h3>
      <span class="badge ${hasFace ? 'approved' : 'pending'}" style="margin:0">${hasFace ? 'Enrolled' : 'Not Set'}</span>
    </div>
    <p class="hint" style="margin-bottom:14px">Protects password resets so only your live face (Front, Left, and Right angles) can unlock your account if you forget your password.</p>
    <button type="button" class="btn o" onclick="enrollFaceInSecurity()">${ico('camera', 16)} ${hasFace ? 'Re-scan 3-Angle Face ID' : 'Enroll 3-Angle Face ID'}</button>
  </div>` : ''}`);
}

async function enrollFaceInSecurity() {
  await act(async () => {
    const faceData = await openFaceScannerModal('Enroll 3-Angle Face ID');
    await api('/me/face', 'POST', { faceData });
    render();
  }, '3-Angle Face ID saved!');
}

function togglePw(id, btn) {
  const inp = document.getElementById(id);
  const show = inp.type === 'password';
  inp.type = show ? 'text' : 'password';
  btn.innerHTML = ico(show ? 'eyeOff' : 'eye', 18);
}
function checkPwStr(pw) {
  const b = document.getElementById('str-b'), t = document.getElementById('str-t');
  if (!b || !t) return;
  let score = 0;
  if (pw.length >= 6) score++;
  if (pw.length >= 10 && /[0-9]/.test(pw)) score++;
  if (/[^A-Za-z0-9]/.test(pw) || (/[A-Z]/.test(pw) && /[a-z]/.test(pw) && /[0-9]/.test(pw))) score++;
  b.className = 'str-bar ' + (pw.length === 0 ? '' : score <= 1 ? 'weak' : score === 2 ? 'fair' : 'strong');
  t.textContent = pw.length === 0 ? 'Enter a new password' : score <= 1 ? 'Weak password' : score === 2 ? 'Fair password' : 'Strong password';
}
const changePw = () => act(async () => {
  if (v('np') !== v('cnp')) throw new Error('New passwords do not match');
  await api('/me/password', 'PUT', { current: v('cp'), next: v('np') });
  securityView();
}, 'Password changed');

// Boot
render();