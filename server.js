// ===== Community Volunteer Connect System (CVCS) - Backend =====
// Stack: Node 22.5+ , Express, built-in SQLite (node:sqlite), JWT auth, bcrypt passwords
const express = require('express'), path = require('path');
const { DatabaseSync } = require('node:sqlite');
const bcrypt = require('bcryptjs'), jwt = require('jsonwebtoken');

const PORT = process.env.PORT || 3000;
const SECRET = process.env.JWT_SECRET || 'change-me';
const ADMIN_EMAIL = (process.env.ADMIN_EMAIL || 'admin@cvcs.bt').toLowerCase();
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'admin123';
if (SECRET === 'change-me') console.warn('! Using default JWT_SECRET. Set JWT_SECRET before going live.');

const db = new DatabaseSync(process.env.DB_FILE || 'cvcs.db');

// 1) DATABASE ---------------------------------------------------------------
db.exec(`
CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY, name TEXT, email TEXT UNIQUE, password TEXT,
  role TEXT, skills TEXT DEFAULT '', location TEXT DEFAULT '');
CREATE TABLE IF NOT EXISTS opportunities(id INTEGER PRIMARY KEY, org_id INTEGER, title TEXT, category TEXT,
  description TEXT, location TEXT, date TEXT, spots INTEGER DEFAULT 20, approval TEXT DEFAULT 'approved');
CREATE TABLE IF NOT EXISTS applications(id INTEGER PRIMARY KEY, user_id INTEGER, opp_id INTEGER,
  motivation TEXT, status TEXT DEFAULT 'pending', hours INTEGER DEFAULT 0, UNIQUE(user_id, opp_id));
CREATE TABLE IF NOT EXISTS notifications(id INTEGER PRIMARY KEY, user_id INTEGER, message TEXT,
  read INTEGER DEFAULT 0, created TEXT DEFAULT CURRENT_TIMESTAMP);`);
try { db.exec("ALTER TABLE opportunities ADD COLUMN approval TEXT DEFAULT 'approved'"); } catch {}   // old databases

// 2) SEED: demo organization + events (once) and the single admin account
if (!db.prepare('SELECT 1 FROM opportunities').get()) {
  const org = db.prepare('INSERT OR IGNORE INTO users(name,email,password,role) VALUES(?,?,?,?)')
    .run('Green City Organization', 'org@demo.bt', bcrypt.hashSync('demo123', 8), 'organization').lastInsertRowid
    || db.prepare("SELECT id FROM users WHERE email='org@demo.bt'").get().id;
  const ins = db.prepare('INSERT INTO opportunities(org_id,title,category,description,location,date) VALUES(?,?,?,?,?,?)');
  ins.run(org, 'Community Clean-Up Drive', 'Environment', 'Help clean our neighbourhood streets and parks.', 'Thimphu', '2026-12-05');
  ins.run(org, 'Food Distribution Program', 'Social', 'Pack and distribute meals to families in need.', 'Paro', '2026-12-12');
  ins.run(org, 'Tree Plantation Initiative', 'Environment', 'Plant saplings at the Eco-Park.', 'Thimphu', '2026-12-20');
  ins.run(org, 'Education Support Program', 'Education', 'Tutor school children after class.', 'Dewathang', '2027-01-10');
}
if (!db.prepare("SELECT 1 FROM users WHERE role='admin'").get())
  db.prepare('INSERT INTO users(name,email,password,role) VALUES(?,?,?,?)')
    .run('System Admin', ADMIN_EMAIL, bcrypt.hashSync(ADMIN_PASSWORD, 10), 'admin');

const app = express();
app.use(express.json({ limit: '50kb' }));
app.use(express.static(path.join(__dirname, 'public')));        // website + PWA files

// 3) HELPERS ----------------------------------------------------------------
const notify = (uid, msg) => db.prepare('INSERT INTO notifications(user_id,message) VALUES(?,?)').run(uid, msg);
const sign = u => jwt.sign({ id: u.id, role: u.role, name: u.name }, SECRET, { expiresIn: '7d' });
const clean = (s, max = 500) => String(s ?? '').trim().slice(0, max);
const isDate = s => /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(Date.parse(s));
function auth(...roles) {                                       // checks token, user still exists, and role
  return (req, res, next) => {
    try { req.user = jwt.verify((req.headers.authorization || '').replace('Bearer ', ''), SECRET); }
    catch { return res.status(401).json({ error: 'Please log in' }); }
    if (!db.prepare('SELECT 1 FROM users WHERE id=?').get(req.user.id)) return res.status(401).json({ error: 'Please log in' });
    if (roles.length && !roles.includes(req.user.role)) return res.status(403).json({ error: 'Not allowed' });
    next();
  };
}
const tries = new Map();                                        // tiny login rate-limit: 10 tries / 15 min / IP
function limiter(req, res, next) {
  const k = req.ip, now = Date.now(), t = tries.get(k) || { n: 0, at: now };
  if (now - t.at > 9e5) { t.n = 0; t.at = now; }
  if (++t.n > 10) return res.status(429).json({ error: 'Too many attempts. Try again later.' });
  tries.set(k, t); next();
}

// 4) AUTH ROUTES ------------------------------------------------------------
app.post('/api/register', limiter, (req, res) => {
  const name = clean(req.body.name, 80), email = clean(req.body.email, 120).toLowerCase(), password = req.body.password || '';
  if (!name || !/^\S+@\S+\.\S+$/.test(email) || password.length < 6) return res.status(400).json({ error: 'Enter name, a valid email and a password (6+ chars)' });
  const role = req.body.role === 'organization' ? 'organization' : 'volunteer';
  try {
    const id = db.prepare('INSERT INTO users(name,email,password,role) VALUES(?,?,?,?)')
      .run(name, email, bcrypt.hashSync(password, 10), role).lastInsertRowid;
    notify(id, 'Welcome to CVCS! ' + (role === 'organization' ? 'Create your first opportunity.' : 'Browse opportunities to get started.'));
    res.json({ token: sign({ id, role, name }), user: { name, role } });
  } catch { res.status(409).json({ error: 'Email already registered' }); }
});
app.post('/api/login', limiter, (req, res) => {
  const u = db.prepare('SELECT * FROM users WHERE email=?').get(clean(req.body.email, 120).toLowerCase());
  if (!u || !bcrypt.compareSync(req.body.password || '', u.password)) return res.status(401).json({ error: 'Wrong email or password' });
  res.json({ token: sign(u), user: { name: u.name, role: u.role } });
});

// 5) PROFILE + DASHBOARD STATS ------------------------------------------------
app.get('/api/me', auth(), (req, res) => {
  const u = db.prepare('SELECT id,name,email,role,skills,location FROM users WHERE id=?').get(req.user.id);
  const n = (sql) => db.prepare(sql).get(u.id).c;
  u.hours = n("SELECT COALESCE(SUM(hours),0) c FROM applications WHERE user_id=?");
  u.joined = n("SELECT COUNT(*) c FROM applications WHERE user_id=? AND status IN ('accepted','completed')");
  u.pending = n("SELECT COUNT(*) c FROM applications WHERE user_id=? AND status='pending'");
  u.events = n("SELECT COUNT(*) c FROM opportunities WHERE org_id=?");
  u.applicants = n(`SELECT COUNT(*) c FROM applications a JOIN opportunities o ON o.id=a.opp_id
                    WHERE o.org_id=? AND a.status='pending'`);
  res.json(u);
});
app.put('/api/me', auth(), (req, res) => {
  const name = clean(req.body.name, 80);
  if (!name) return res.status(400).json({ error: 'Name is required' });
  db.prepare('UPDATE users SET name=?,skills=?,location=? WHERE id=?').run(name, clean(req.body.skills, 200), clean(req.body.location, 100), req.user.id);
  res.json({ ok: true });
});
app.put('/api/me/password', auth(), (req, res) => {
  const u = db.prepare('SELECT * FROM users WHERE id=?').get(req.user.id);
  if (!bcrypt.compareSync(req.body.current || '', u.password)) return res.status(401).json({ error: 'Current password is wrong' });
  if ((req.body.next || '').length < 6) return res.status(400).json({ error: 'New password needs 6+ chars' });
  db.prepare('UPDATE users SET password=? WHERE id=?').run(bcrypt.hashSync(req.body.next, 10), u.id);
  res.json({ ok: true });
});

// 6) OPPORTUNITIES ------------------------------------------------------------
app.get('/api/opportunities', auth(), (req, res) => {
  const { q = '', category = '', location = '' } = req.query;
  res.json(db.prepare(`SELECT o.*, u.name org_name,
      (SELECT COUNT(*) FROM applications a WHERE a.opp_id=o.id AND a.status IN ('accepted','completed')) taken,
      (SELECT status FROM applications a WHERE a.opp_id=o.id AND a.user_id=?) my_status
    FROM opportunities o JOIN users u ON u.id=o.org_id
    WHERE (o.title LIKE ? OR o.description LIKE ?) AND o.category LIKE ? AND o.location LIKE ?
    AND (o.approval='approved' OR ?='admin' OR (?='organization' AND o.org_id=?)) ORDER BY o.date`)
    .all(req.user.id, `%${q}%`, `%${q}%`, `%${category}%`, `%${location}%`, req.user.role, req.user.role, req.user.id));
});
app.post('/api/opportunities', auth('organization'), (req, res) => {
  const title = clean(req.body.title, 120), date = clean(req.body.date, 10);
  const spots = Math.min(Math.max(parseInt(req.body.spots) || 20, 1), 1000);
  if (!title || !isDate(date)) return res.status(400).json({ error: 'Title and a valid date required' });
  db.prepare("INSERT INTO opportunities(org_id,title,category,description,location,date,spots,approval) VALUES(?,?,?,?,?,?,?,'pending')")
    .run(req.user.id, title, clean(req.body.category, 40), clean(req.body.description, 1000), clean(req.body.location, 100), date, spots);
  db.prepare("SELECT id FROM users WHERE role='admin'").all().forEach(a => notify(a.id, `New opportunity "${title}" needs approval`));
  res.json({ ok: true });
});
app.delete('/api/opportunities/:id', auth('organization'), (req, res) => {
  const o = db.prepare('SELECT * FROM opportunities WHERE id=? AND org_id=?').get(req.params.id, req.user.id);
  if (!o) return res.status(404).json({ error: 'Not found' });
  db.prepare('SELECT user_id FROM applications WHERE opp_id=?').all(o.id).forEach(a => notify(a.user_id, `"${o.title}" was cancelled by the organizer.`));
  db.prepare('DELETE FROM applications WHERE opp_id=?').run(o.id);
  db.prepare('DELETE FROM opportunities WHERE id=?').run(o.id);
  res.json({ ok: true });
});

// 7) APPLICATIONS -------------------------------------------------------------
app.post('/api/opportunities/:id/apply', auth('volunteer'), (req, res) => {
  const o = db.prepare('SELECT * FROM opportunities WHERE id=?').get(req.params.id);
  if (!o || o.approval !== 'approved') return res.status(404).json({ error: 'Not found' });
  const taken = db.prepare("SELECT COUNT(*) c FROM applications WHERE opp_id=? AND status IN ('accepted','completed')").get(o.id).c;
  if (taken >= o.spots) return res.status(409).json({ error: 'This event is full' });
  try {
    db.prepare('INSERT INTO applications(user_id,opp_id,motivation) VALUES(?,?,?)').run(req.user.id, o.id, clean(req.body.motivation, 500));
    notify(o.org_id, `${req.user.name} applied to ${o.title}`);
    notify(req.user.id, `Your application for ${o.title} is pending review.`);
    res.json({ ok: true });
  } catch { res.status(409).json({ error: 'You already applied' }); }
});
app.get('/api/applications/mine', auth('volunteer'), (req, res) => res.json(db.prepare(
  `SELECT a.*, o.title, o.date, o.location FROM applications a JOIN opportunities o ON o.id=a.opp_id
   WHERE a.user_id=? ORDER BY a.id DESC`).all(req.user.id)));
app.delete('/api/applications/:id', auth('volunteer'), (req, res) => {        // withdraw a pending application
  const a = db.prepare("SELECT * FROM applications WHERE id=? AND user_id=? AND status='pending'").get(req.params.id, req.user.id);
  if (!a) return res.status(404).json({ error: 'Only pending applications can be withdrawn' });
  db.prepare('DELETE FROM applications WHERE id=?').run(a.id);
  res.json({ ok: true });
});
app.get('/api/applications/org', auth('organization'), (req, res) => res.json(db.prepare(
  `SELECT a.*, o.title, u.name volunteer, u.skills FROM applications a JOIN opportunities o ON o.id=a.opp_id
   JOIN users u ON u.id=a.user_id WHERE o.org_id=? ORDER BY (a.status='pending') DESC, a.id DESC`).all(req.user.id)));
app.patch('/api/applications/:id', auth('organization'), (req, res) => {
  const { status } = req.body;
  if (!['accepted', 'rejected', 'completed'].includes(status)) return res.status(400).json({ error: 'Bad status' });
  const a = db.prepare(`SELECT a.*, o.title, o.spots FROM applications a JOIN opportunities o ON o.id=a.opp_id
    WHERE a.id=? AND o.org_id=?`).get(req.params.id, req.user.id);
  if (!a) return res.status(404).json({ error: 'Not found' });
  if (status === 'accepted' && a.status === 'pending') {
    const taken = db.prepare("SELECT COUNT(*) c FROM applications WHERE opp_id=? AND status IN ('accepted','completed')").get(a.opp_id).c;
    if (taken >= a.spots) return res.status(409).json({ error: 'No spots left for this event' });
  }
  const hours = status === 'completed' ? Math.min(Math.max(parseInt(req.body.hours) || 0, 0), 100) : a.hours;
  db.prepare('UPDATE applications SET status=?, hours=? WHERE id=?').run(status, hours, a.id);
  notify(a.user_id, `Your application for ${a.title} was ${status}${status === 'completed' ? ` (+${hours}h logged)` : ''}.`);
  res.json({ ok: true });
});

// 7b) ADMIN -------------------------------------------------------------------
app.get('/api/admin/stats', auth('admin'), (req, res) => res.json({
  pending: db.prepare("SELECT COUNT(*) c FROM opportunities WHERE approval='pending'").get().c,
  approved: db.prepare("SELECT COUNT(*) c FROM opportunities WHERE approval='approved'").get().c,
  users: db.prepare("SELECT COUNT(*) c FROM users WHERE role!='admin'").get().c }));
app.get('/api/admin/opportunities', auth('admin'), (req, res) => res.json(db.prepare(
  `SELECT o.*, u.name org_name FROM opportunities o JOIN users u ON u.id=o.org_id
   ORDER BY (o.approval='pending') DESC, o.id DESC`).all()));
app.patch('/api/admin/opportunities/:id', auth('admin'), (req, res) => {
  const { approval } = req.body;
  if (!['approved', 'rejected'].includes(approval)) return res.status(400).json({ error: 'Bad value' });
  const o = db.prepare('SELECT * FROM opportunities WHERE id=?').get(req.params.id);
  if (!o) return res.status(404).json({ error: 'Not found' });
  db.prepare('UPDATE opportunities SET approval=? WHERE id=?').run(approval, o.id);
  notify(o.org_id, `Your opportunity "${o.title}" was ${approval} by the admin.`);
  res.json({ ok: true });
});

// 8) NOTIFICATIONS ------------------------------------------------------------
app.get('/api/notifications', auth(), (req, res) =>
  res.json(db.prepare('SELECT * FROM notifications WHERE user_id=? ORDER BY id DESC LIMIT 100').all(req.user.id)));
app.get('/api/notifications/count', auth(), (req, res) =>
  res.json({ n: db.prepare('SELECT COUNT(*) c FROM notifications WHERE user_id=? AND read=0').get(req.user.id).c }));
app.post('/api/notifications/read', auth(), (req, res) => {
  db.prepare('UPDATE notifications SET read=1 WHERE user_id=?').run(req.user.id); res.json({ ok: true });
});

// 9) ERRORS + START -----------------------------------------------------------
app.use('/api', (req, res) => res.status(404).json({ error: 'Not found' }));
app.use((err, req, res, next) => res.status(err.status || 500).json({ error: err.status === 400 ? 'Bad request' : 'Server error' }));
app.listen(PORT, () => console.log(`CVCS running -> http://localhost:${PORT}`));
