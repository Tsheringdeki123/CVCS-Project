// ===== CVCS Frontend (mobile-app style single page, works as website + installed app) =====
const $ = s => document.querySelector(s), app = $('#app');
const WHO = { volunteer: 'Community', organization: 'Organizer', admin: 'Admin' };
const CATS = ['Environment', 'Social', 'Education', 'Health'];
let S = { token: localStorage.getItem('t'), role: localStorage.getItem('r'), tab: 'home', mode: 'login', err: '',
          who: localStorage.getItem('r') || 'volunteer', unread: 0 };
let OPPS = {}, cat = '', fil = 'all', query = '';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const v = id => document.getElementById(id).value;
function toast(m) { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('on'), 2400); }

// api(): one helper for every server call; attaches the login token
async function api(path, method = 'GET', body) {
  const r = await fetch('/api' + path, { method, headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + S.token }, body: body && JSON.stringify(body) });
  const d = await r.json().catch(() => ({}));
  if (r.status === 401 && S.token && !path.startsWith('/login')) { logout(); throw new Error('Please log in again'); }
  if (!r.ok) throw new Error(d.error || 'Something went wrong');
  return d;
}
const act = async (fn, ok) => { try { await fn(); if (ok) toast(ok); } catch (e) { toast(e.message); } };

// ---- AUTH SCREEN ----
function authView() {
  const ad = S.who === 'admin', reg = S.mode === 'register' && !ad;
 app.innerHTML=`<div class="center"><div class="logo"><img src="img/logo.jpeg" alt="Logo" style="width:80px;height:80px;object-fit:contain;mix-blend-mode:multiply;"></div><h1>Community Volunteer Connect</h1>
  <p style="margin-bottom:16px">Build stronger communities together</p></div>
  <div class="chips" role="tablist">${Object.keys(WHO).map(k => `<span class="chip ${S.who == k ? 'on' : ''}" tabindex="0" role="tab" onclick="S.who='${k}';S.err='';authView()">${WHO[k]}</span>`).join('')}</div>
  <form onsubmit="submitAuth();return false">
  ${reg ? `<input id="n" placeholder="${S.who == 'organization' ? 'Organization name' : 'Full name'}" autocomplete="name">` : ''}
  <input id="e" type="email" placeholder="Email" autocomplete="email"><input id="p" type="password" placeholder="Password" autocomplete="${reg ? 'new-password' : 'current-password'}">
  <div class="err">${esc(S.err)}</div><button class="btn">${reg ? 'Register' : 'Login'} as ${WHO[S.who]}</button></form>
  ${ad ? '<p class="center">Admin has one fixed account (no sign-up)</p>'
       : `<p class="center" style="cursor:pointer" onclick="S.mode='${reg ? 'login' : 'register'}';S.err='';authView()">${reg ? 'Have an account? <b style="color:var(--g)">Login</b>' : 'New here? <b style="color:var(--g)">Sign up</b>'}</p>`}`;
}
async function submitAuth() {
  try {
    const reg = S.mode === 'register' && S.who !== 'admin';
    const d = await api(reg ? '/register' : '/login', 'POST', { name: reg ? v('n') : undefined, role: S.who, email: v('e'), password: v('p') });
    if (!reg && d.user.role !== S.who) throw new Error('This is not a ' + WHO[S.who] + ' account');
    S.token = d.token; S.role = d.user.role; S.tab = 'home'; S.err = '';
    localStorage.setItem('t', S.token); localStorage.setItem('r', S.role); render();
  } catch (e) { S.err = e.message; authView(); }
}
function logout() { localStorage.clear(); S = { mode: 'login', tab: 'home', err: '', who: S.who || 'volunteer', unread: 0 }; authView(); }

// ---- SHELL: bottom tab bar (different tabs per role) ----
function shell(html) {
  const r = S.role, org = r === 'organization';
  const tabs = r === 'admin' ? [['home', '🏠', 'Home'], ['review', '✅', 'Approvals'], ['explore', '🔍', 'All events'], ['alerts', '🔔', 'Alerts'], ['me', '👤', 'Profile']]
    : [['home', '🏠', 'Home'], ['explore', org ? '🗓️' : '🔍', org ? 'My events' : 'Explore'], [org ? 'review' : 'apps', org ? '📋' : '📄', org ? 'Applicants' : 'Applied'], ['alerts', '🔔', 'Alerts'], ['me', '👤', 'Profile']];
  app.innerHTML = html + `<nav>${tabs.map(t => `<button class="${S.tab == t[0] ? 'on' : ''}" onclick="go('${t[0]}')"><span>${t[1]}</span>${t[2]}${t[0] == 'alerts' && S.unread ? `<i>${S.unread}</i>` : ''}</button>`).join('')}</nav>`;
  scrollTo(0, 0);
}
const go = t => { S.tab = t; render(); };
async function render() {
  if (!S.token) return authView();
  try {
    S.unread = (await api('/notifications/count')).n;
    const V = { home, explore, apps, alerts, me: profile, review: S.role === 'admin' ? adminReview : orgReview };
    await (V[S.tab] || home)();
  } catch (e) { if (S.token) toast(e.message); }
}

// ---- HOME ----
async function home() {
  const u = await api('/me');
  if (u.role === 'admin') {
    const s = await api('/admin/stats');
    return shell(`<div class="hero"><small>Administrator</small><h1 style="margin:2px 0">Control Panel 🛡️</h1>
      <div class="stats"><div><b>${s.pending}</b><small>Pending</small></div><div><b>${s.approved}</b><small>Approved</small></div><div><b>${s.users}</b><small>Users</small></div></div></div>
      <button class="btn" onclick="go('review')">Review opportunities</button>`);
  }
  const org = u.role === 'organization';
  const ops = org ? [] : await api('/opportunities');
  ops.forEach(o => OPPS[o.id] = o);
  const open = ops.filter(o => !o.my_status).slice(0, 3);
  shell(`<div class="hero"><small>Welcome back,</small><h1 style="margin:2px 0">${esc(u.name)} 👋</h1>
   ${org ? `<div class="stats"><div><b>${u.events}</b><small>Events</small></div><div><b>${u.applicants}</b><small>New applicants</small></div></div>`
         : `<div class="stats"><div><b>${u.hours}</b><small>Hours</small></div><div><b>${u.joined}</b><small>Joined</small></div><div><b>${u.pending}</b><small>Pending</small></div></div>`}</div>
   ${org ? `<div class="card"><h3>Create opportunity</h3><br><form onsubmit="createOpp();return false"><input id="t" placeholder="Title" required>
     <select id="c">${CATS.map(c => `<option>${c}</option>`).join('')}</select>
     <input id="l" placeholder="Location"><input id="d" type="date" min="${new Date().toISOString().slice(0, 10)}" required>
     <input id="sp" type="number" min="1" max="1000" placeholder="Volunteer spots (default 20)">
     <textarea id="ds" placeholder="Description"></textarea><button class="btn">Submit for approval</button></form></div>`
   : `<h3>Recommended for you</h3><br>${open.map(oppCard).join('') || '<p class="center">You have applied to everything. Check Explore later.</p>'}`}`);
}
const createOpp = () => act(async () => {
  await api('/opportunities', 'POST', { title: v('t'), category: v('c'), location: v('l'), date: v('d'), spots: v('sp'), description: v('ds') });
  S.tab = 'explore'; render();
}, 'Sent to admin for approval ✅');

const oppCard = o => `<div class="card" tabindex="0" role="button" onclick="detail(${o.id})" onkeydown="if(event.key=='Enter')detail(${o.id})">
 <span class="badge cat">${esc(o.category)}</span>${o.approval && o.approval != 'approved' ? `<span class="badge ${o.approval}">${o.approval}</span>` : ''}${o.my_status ? `<span class="badge ${o.my_status}">${o.my_status}</span>` : ''}
 <h3>${esc(o.title)}</h3><p>${esc(o.org_name)}</p><p>📅 ${esc(o.date)} · 📍 ${esc(o.location)}${o.spots ? ` · 👥 ${Math.max(o.spots - (o.taken || 0), 0)} left` : ''}</p></div>`;

// ---- EXPLORE ----
async function explore() {
  const org = S.role === 'organization';
  const ops = await api(`/opportunities?q=${encodeURIComponent(query)}&category=${encodeURIComponent(cat)}`);
  ops.forEach(o => OPPS[o.id] = o);
  shell(`<h1>${org ? 'My events' : S.role === 'admin' ? 'All events' : 'Explore'}</h1>
  <input id="q" type="search" placeholder="🔍 Search..." value="${esc(query)}" onchange="query=this.value;explore()">
  <div class="chips">${['', ...CATS].map(c => `<span class="chip ${cat == c ? 'on' : ''}" tabindex="0" onclick="cat='${c}';explore()">${c || 'All'}</span>`).join('')}</div>
  ${ops.map(oppCard).join('') || '<div class="center"><div class="logo">🔎</div><p>No opportunities found</p></div>'}`);
}
function detail(id) {
  const o = OPPS[id]; if (!o) return;
  const el = document.createElement('div'); el.className = 'sheet'; el.onclick = e => e.target == el && el.remove();
  const vol = S.role == 'volunteer', full = o.spots && (o.taken || 0) >= o.spots;
  el.innerHTML = `<div role="dialog" aria-label="${esc(o.title)}"><h1>${esc(o.title)}</h1>
  <p>${esc(o.org_name)} · ${esc(o.date)} · ${esc(o.location)}</p><br><p style="color:var(--t)">${esc(o.description) || 'No description provided.'}</p><br>
  <p>👥 ${Math.max(o.spots - (o.taken || 0), 0)} of ${o.spots} spots left</p><br>
  ${vol && o.my_status ? `<span class="badge ${o.my_status}">You: ${o.my_status}</span>`
    : vol && full ? '<p>This event is full.</p>'
    : vol ? `<textarea id="mo" placeholder="Why do you want to join?"></textarea><button class="btn" id="ap">Apply Now</button>` : ''}
  ${S.role == 'organization' ? `<button class="btn r" id="del">Delete event</button>` : ''}</div>`;
  document.body.append(el);
  if ($('#ap')) $('#ap').onclick = () => act(async () => { await api(`/opportunities/${o.id}/apply`, 'POST', { motivation: v('mo') }); el.remove(); S.tab = 'apps'; render(); }, 'Application submitted ✅');
  if ($('#del')) $('#del').onclick = () => confirm('Delete this event and its applications?') && act(async () => { await api('/opportunities/' + o.id, 'DELETE'); el.remove(); explore(); }, 'Event deleted');
}

// ---- MY APPLICATIONS (volunteer) ----
async function apps() {
  const a = (await api('/applications/mine')).filter(x => fil == 'all' || x.status == fil);
  shell(`<h1>My Applications</h1><div class="chips">${['all', 'pending', 'accepted', 'rejected', 'completed'].map(s => `<span class="chip ${fil == s ? 'on' : ''}" tabindex="0" onclick="fil='${s}';apps()">${s}</span>`).join('')}</div>
  ${a.map(x => `<div class="card"><span class="badge ${x.status}">${x.status}</span><h3>${esc(x.title)}</h3><p>📅 ${esc(x.date)} · 📍 ${esc(x.location)}</p>${x.hours ? `<p>⏱ ${x.hours} hours</p>` : ''}
  ${x.status == 'pending' ? `<button class="btn s o" onclick="withdraw(${x.id})">Withdraw</button>` : ''}</div>`).join('') || '<p class="center">Nothing here yet</p>'}`);
}
const withdraw = id => confirm('Withdraw this application?') && act(async () => { await api('/applications/' + id, 'DELETE'); apps(); }, 'Application withdrawn');

// ---- ORGANIZER: review applicants ----
async function orgReview() {
  const a = await api('/applications/org');
  shell(`<h1>Applicants</h1>${a.map(x => `<div class="card"><span class="badge ${x.status}">${x.status}</span><h3>${esc(x.volunteer)}</h3><p>${esc(x.title)}</p>
  ${x.skills ? `<p>🛠 ${esc(x.skills)}</p>` : ''}${x.motivation ? `<p>“${esc(x.motivation)}”</p>` : ''}${x.hours ? `<p>⏱ ${x.hours} hours</p>` : ''}
  ${x.status == 'pending' ? `<button class="btn s" onclick="setSt(${x.id},'accepted')">Accept</button><button class="btn s r" onclick="setSt(${x.id},'rejected')">Reject</button>` : ''}
  ${x.status == 'accepted' ? `<button class="btn s o" onclick="complete(${x.id})">Mark completed</button>` : ''}</div>`).join('') || '<p class="center">No applicants yet</p>'}`);
}
const setSt = (id, status, hours) => act(async () => { await api('/applications/' + id, 'PATCH', { status, hours }); orgReview(); });
function complete(id) { const h = prompt('How many hours did they volunteer?', '4'); if (h !== null) setSt(id, 'completed', parseInt(h) || 0); }

// ---- ADMIN: approve / reject ----
async function adminReview() {
  const a = await api('/admin/opportunities');
  shell(`<h1>Approvals</h1>${a.map(o => `<div class="card"><span class="badge ${o.approval}">${o.approval}</span><h3>${esc(o.title)}</h3>
  <p>${esc(o.org_name)} · ${esc(o.category)}</p><p>📅 ${esc(o.date)} · 📍 ${esc(o.location)} · 👥 ${o.spots}</p><p>${esc(o.description)}</p>
  <button class="btn s" onclick="decide(${o.id},'approved')">Approve</button><button class="btn s r" onclick="decide(${o.id},'rejected')">Reject</button></div>`).join('') || '<p class="center">Nothing to review</p>'}`);
}
const decide = (id, approval) => act(async () => { await api('/admin/opportunities/' + id, 'PATCH', { approval }); adminReview(); });

// ---- ALERTS ----
async function alerts() {
  const n = await api('/notifications');
  shell(`<h1>Notifications</h1><button class="btn s o" onclick="act(async()=>{await api('/notifications/read','POST');render()})">Mark all as read</button><br><br>
  ${n.map(x => `<div class="card">${x.read ? '' : '<span class="dot">●</span>'}${esc(x.message)}<p>${esc(x.created)}</p></div>`).join('') || '<p class="center">No notifications</p>'}`);
}

// ---- PROFILE ----
async function profile() {
  const u = await api('/me'), vol = u.role === 'volunteer';
  shell(`<h1>Profile</h1><div class="card"><h3>${esc(u.email)}</h3><p>${WHO[u.role]}</p></div>
  <input id="pn" value="${esc(u.name)}" placeholder="Name">
  ${vol ? `<input id="ps" value="${esc(u.skills)}" placeholder="Skills (e.g. teaching, first aid)">` : ''}<input id="pl" value="${esc(u.location)}" placeholder="Location">
  <button class="btn" onclick="act(()=>api('/me','PUT',{name:v('pn'),skills:${vol ? "v('ps')" : "''"},location:v('pl')}),'Saved')">Save changes</button><br><br>
  <div class="card"><h3>Change password</h3><br><input id="cp" type="password" placeholder="Current password"><input id="np" type="password" placeholder="New password (6+ chars)">
  <button class="btn o" onclick="act(async()=>{await api('/me/password','PUT',{current:v('cp'),next:v('np')});cp.value=np.value=''},'Password updated')">Update password</button></div>
  <button class="btn r" onclick="logout()">Logout</button>`);
}
render();
