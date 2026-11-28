const express = require('express');
const sqlite3 = require('sqlite3').verbose();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;
const SECRET = process.env.JWT_SECRET || 'cvcs_secret_key_2026';

app.use(express.json({ limit: '1mb' }));
app.use(express.static(path.join(__dirname, 'public')));

const db = new sqlite3.Database(path.join(__dirname, 'cvcs.db'));

const run = (sql, p = []) => new Promise((res, rej) => db.run(sql, p, function (err) { err ? rej(err) : res(this); }));
const get = (sql, p = []) => new Promise((res, rej) => db.get(sql, p, (err, row) => err ? rej(err) : res(row)));
const all = (sql, p = []) => new Promise((res, rej) => db.all(sql, p, (err, rows) => err ? rej(err) : res(rows)));

const todayStr = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

function faceDistance(a, b) {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== 128 || b.length !== 128) return 999;
  let sum = 0;
  for (let i = 0; i < 128; i++) {
    const d = Number(a[i]) - Number(b[i]);
    sum += d * d;
  }
  return Math.sqrt(sum);
}

function validateFaceAngles(faceData) {
  if (!faceData || typeof faceData !== 'object') return false;
  for (const angle of ['front', 'left', 'right']) {
    if (!Array.isArray(faceData[angle]) || faceData[angle].length !== 128) return false;
  }
  return true;
}

async function initDb() {
  await run(`CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT UNIQUE NOT NULL,
    password TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'volunteer',
    gender TEXT DEFAULT '',
    occupation TEXT DEFAULT '',
    occupation_public INTEGER DEFAULT 0,
    dob TEXT DEFAULT '',
    dob_public INTEGER DEFAULT 0,
    phone TEXT DEFAULT '',
    phone_public INTEGER DEFAULT 0,
    location TEXT DEFAULT '',
    location_public INTEGER DEFAULT 0,
    skills TEXT DEFAULT '',
    face_descriptors TEXT DEFAULT '',
    reset_attempts INTEGER DEFAULT 0
  )`);

  await run(`CREATE TABLE IF NOT EXISTS opportunities (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    org_id INTEGER NOT NULL,
    org_name TEXT NOT NULL,
    title TEXT NOT NULL,
    category TEXT NOT NULL,
    location TEXT DEFAULT '',
    reg_deadline TEXT DEFAULT '',
    date TEXT DEFAULT '',
    end_date TEXT DEFAULT '',
    spots INTEGER DEFAULT 20,
    description TEXT DEFAULT '',
    approval TEXT DEFAULT 'pending',
    created DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);

  await run(`CREATE TABLE IF NOT EXISTS applications (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    opp_id INTEGER NOT NULL,
    user_id INTEGER NOT NULL,
    motivation TEXT DEFAULT '',
    status TEXT DEFAULT 'pending',
    hours INTEGER DEFAULT 0,
    created DATETIME DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(opp_id, user_id)
  )`);

  await run(`CREATE TABLE IF NOT EXISTS notifications (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    message TEXT NOT NULL,
    read INTEGER DEFAULT 0,
    created DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);

  for (const col of [
    `ALTER TABLE users ADD COLUMN gender TEXT DEFAULT ''`,
    `ALTER TABLE users ADD COLUMN occupation TEXT DEFAULT ''`,
    `ALTER TABLE users ADD COLUMN occupation_public INTEGER DEFAULT 0`,
    `ALTER TABLE users ADD COLUMN dob TEXT DEFAULT ''`,
    `ALTER TABLE users ADD COLUMN dob_public INTEGER DEFAULT 0`,
    `ALTER TABLE users ADD COLUMN phone TEXT DEFAULT ''`,
    `ALTER TABLE users ADD COLUMN phone_public INTEGER DEFAULT 0`,
    `ALTER TABLE users ADD COLUMN location TEXT DEFAULT ''`,
    `ALTER TABLE users ADD COLUMN location_public INTEGER DEFAULT 0`,
    `ALTER TABLE users ADD COLUMN skills TEXT DEFAULT ''`,
    `ALTER TABLE users ADD COLUMN face_descriptors TEXT DEFAULT ''`,
    `ALTER TABLE users ADD COLUMN reset_attempts INTEGER DEFAULT 0`,
    `ALTER TABLE opportunities ADD COLUMN reg_deadline TEXT DEFAULT ''`,
    `ALTER TABLE opportunities ADD COLUMN end_date TEXT DEFAULT ''`,
    `ALTER TABLE opportunities ADD COLUMN org_name TEXT DEFAULT ''`
  ]) {
    await run(col).catch(() => {});
  }

  await run(`UPDATE opportunities SET org_name = COALESCE((SELECT name FROM users WHERE users.id = opportunities.org_id), '') WHERE org_name IS NULL OR org_name = ''`).catch(() => {});
  await run(`UPDATE opportunities SET reg_deadline = date WHERE reg_deadline IS NULL OR reg_deadline = ''`).catch(() => {});

  const adminEmail = 'admin@cvcs.bt';
  const existingAdmin = await get(`SELECT id FROM users WHERE email = ?`, [adminEmail]);
  if (!existingAdmin) {
    const hash = await bcrypt.hash('admin123', 10);
    await run(`INSERT INTO users (name, email, password, role) VALUES (?, ?, ?, 'admin')`, ['CVCS Admin', adminEmail, hash]);
  }
}

function auth(req, res, next) {
  const h = req.headers.authorization || '';
  const token = h.startsWith('Bearer ') ? h.slice(7) : '';
  if (!token) return res.status(401).json({ error: 'Unauthorized' });
  try {
    req.user = jwt.verify(token, SECRET);
    next();
  } catch {
    res.status(401).json({ error: 'Invalid session' });
  }
}

async function notify(userId, message) {
  await run(`INSERT INTO notifications (user_id, message) VALUES (?, ?)`, [userId, message]);
}

// ---- AUTH ROUTES ----
app.post('/api/register', async (req, res) => {
  try {
    const { name, email, password, role, gender, faceData } = req.body;
    if (!name || !email || !password) return res.status(400).json({ error: 'All fields are required' });
    if (password.length < 6) return res.status(400).json({ error: 'Password must be at least 6 characters' });
    if (!validateFaceAngles(faceData)) {
      return res.status(400).json({ error: 'Complete 3-angle face scan (Front, Left, Right) is required to sign up.' });
    }

    const safeRole = role === 'organization' ? 'organization' : 'volunteer';
    const safeGender = safeRole === 'volunteer' && (gender === 'Female' || gender === 'Male') ? gender : '';
    const hash = await bcrypt.hash(password, 10);

    const r = await run(
      `INSERT INTO users (name, email, password, role, gender, face_descriptors) VALUES (?, ?, ?, ?, ?, ?)`,
      [name.trim(), email.trim().toLowerCase(), hash, safeRole, safeGender, JSON.stringify(faceData)]
    );
    await notify(r.lastID, `Welcome to CVCS, ${name.trim()}! Your 3-angle Face ID is active.`);
    const user = { id: r.lastID, name: name.trim(), email: email.trim().toLowerCase(), role: safeRole };
    const token = jwt.sign(user, SECRET, { expiresIn: '7d' });
    res.json({ token, user });
  } catch (e) {
    if (String(e.message).includes('UNIQUE')) return res.status(400).json({ error: 'Email is already registered' });
    res.status(500).json({ error: e.message });
  }
});

app.post('/api/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    const u = await get(`SELECT * FROM users WHERE email = ?`, [(email || '').trim().toLowerCase()]);
    if (!u || !(await bcrypt.compare(password || '', u.password))) {
      return res.status(400).json({ error: 'Invalid email or password' });
    }
    const payload = { id: u.id, name: u.name, email: u.email, role: u.role };
    const token = jwt.sign(payload, SECRET, { expiresIn: '7d' });
    res.json({ token, user: payload });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.post('/api/reset-password-face', async (req, res) => {
  try {
    const { email, role, faceData, password } = req.body;
    if (!email || !password) return res.status(400).json({ error: 'Email and new password are required' });
    if (password.length < 6) return res.status(400).json({ error: 'New password must be at least 6 characters' });
    if (!validateFaceAngles(faceData)) {
      return res.status(400).json({ error: 'Please complete the Front, Left, and Right face scan first.' });
    }

    const u = await get(`SELECT * FROM users WHERE email = ? AND role = ?`, [(email || '').trim().toLowerCase(), role]);
    if (!u) return res.status(404).json({ error: 'Account not found for this role' });
    if (!u.face_descriptors) {
      return res.status(400).json({ error: 'Face ID was not registered on this account. Log in and enroll Face ID in Security.' });
    }
    if ((u.reset_attempts || 0) >= 6) {
      return res.status(429).json({ error: 'Too many failed face verification attempts. Contact Admin.' });
    }

    const stored = JSON.parse(u.face_descriptors);
    const dFront = faceDistance(stored.front, faceData.front);
    const dLeft = faceDistance(stored.left, faceData.left);
    const dRight = faceDistance(stored.right, faceData.right);

    const THRESHOLD = 0.50;
    if (dFront > THRESHOLD || dLeft > THRESHOLD || dRight > THRESHOLD) {
      await run(`UPDATE users SET reset_attempts = COALESCE(reset_attempts, 0) + 1 WHERE id = ?`, [u.id]);
      return res.status(400).json({ error: 'Face did not match the registered account owner.' });
    }

    const newHash = await bcrypt.hash(password, 10);
    await run(`UPDATE users SET password = ?, reset_attempts = 0 WHERE id = ?`, [newHash, u.id]);
    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// ---- PROFILE & SECURITY ----
app.get('/api/me', auth, async (req, res) => {
  try {
    const u = await get(
      `SELECT id, name, email, role, gender, occupation, occupation_public, dob, dob_public, phone, phone_public, location, location_public, skills,
              CASE WHEN face_descriptors IS NOT NULL AND face_descriptors != '' THEN 1 ELSE 0 END AS has_face_id
       FROM users WHERE id = ?`,
      [req.user.id]
    );
    if (!u) return res.status(404).json({ error: 'User not found' });

    if (u.role === 'organization') {
      const ev = await get(`SELECT COUNT(*) AS c FROM opportunities WHERE org_id = ?`, [u.id]);
      const ap = await get(
        `SELECT COUNT(*) AS c FROM applications a JOIN opportunities o ON a.opp_id = o.id WHERE o.org_id = ? AND a.status = 'pending'`,
        [u.id]
      );
      u.events = ev.c;
      u.applicants = ap.c;
    } else if (u.role === 'volunteer') {
      const hr = await get(`SELECT COALESCE(SUM(hours), 0) AS h FROM applications WHERE user_id = ? AND status = 'completed'`, [u.id]);
      const jn = await get(`SELECT COUNT(*) AS c FROM applications WHERE user_id = ? AND status IN ('accepted', 'completed')`, [u.id]);
      const pn = await get(`SELECT COUNT(*) AS c FROM applications WHERE user_id = ? AND status = 'pending'`, [u.id]);
      u.hours = hr.h;
      u.joined = jn.c;
      u.pending = pn.c;
    }
    res.json(u);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.put('/api/me', auth, async (req, res) => {
  try {
    const {
      name, gender, occupation, occupation_public,
      dob, dob_public, phone, phone_public,
      location, location_public, skills
    } = req.body;
    await run(
      `UPDATE users SET name=?, gender=?, occupation=?, occupation_public=?, dob=?, dob_public=?, phone=?, phone_public=?, location=?, location_public=?, skills=? WHERE id=?`,
      [
        (name || req.user.name).trim(),
        gender || '',
        occupation || '',
        Number(occupation_public) ? 1 : 0,
        dob || '',
        Number(dob_public) ? 1 : 0,
        phone || '',
        Number(phone_public) ? 1 : 0,
        location || '',
        Number(location_public) ? 1 : 0,
        skills || '',
        req.user.id
      ]
    );
    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.put('/api/me/password', auth, async (req, res) => {
  try {
    const { current, next } = req.body;
    if (!next || next.length < 6) return res.status(400).json({ error: 'New password must be 6+ characters' });
    const u = await get(`SELECT * FROM users WHERE id = ?`, [req.user.id]);
    if (!(await bcrypt.compare(current || '', u.password))) return res.status(400).json({ error: 'Current password is incorrect' });
    const hash = await bcrypt.hash(next, 10);
    await run(`UPDATE users SET password = ? WHERE id = ?`, [hash, req.user.id]);
    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.post('/api/me/face', auth, async (req, res) => {
  try {
    const { faceData } = req.body;
    if (!validateFaceAngles(faceData)) {
      return res.status(400).json({ error: 'Complete 3-angle face scan (Front, Left, Right) is required.' });
    }
    await run(`UPDATE users SET face_descriptors = ?, reset_attempts = 0 WHERE id = ?`, [JSON.stringify(faceData), req.user.id]);
    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// ---- OPPORTUNITIES ----
app.get('/api/opportunities', auth, async (req, res) => {
  try {
    const q = `%${(req.query.q || '').trim()}%`;
    const cat = (req.query.category || '').trim();
    const browseAll = req.query.all === '1';

    let sql = `
      SELECT o.*,
        COALESCE(NULLIF(o.org_name, ''), (SELECT name FROM users WHERE users.id = o.org_id), '') AS org_name,
        (SELECT COUNT(*) FROM applications a WHERE a.opp_id = o.id AND a.status IN ('accepted', 'completed')) AS taken,
        (SELECT status FROM applications a WHERE a.opp_id = o.id AND a.user_id = ?) AS my_status
      FROM opportunities o
      WHERE (o.title LIKE ? OR o.org_name LIKE ? OR o.location LIKE ?)
    `;
    const params = [req.user.id, q, q, q];

    if (cat) {
      sql += ` AND o.category = ?`;
      params.push(cat);
    }

    if (req.user.role === 'organization' && !browseAll) {
      sql += ` AND o.org_id = ?`;
      params.push(req.user.id);
    } else if (req.user.role === 'volunteer' || (req.user.role === 'organization' && browseAll)) {
      sql += ` AND o.approval = 'approved'`;
    }

    sql += ` ORDER BY o.id DESC`;
    const rows = await all(sql, params);
    res.json(rows);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.post('/api/opportunities', auth, async (req, res) => {
  try {
    if (req.user.role !== 'organization') return res.status(403).json({ error: 'Only organizations can post events' });
    const u = await get(`SELECT name FROM users WHERE id = ?`, [req.user.id]);
    const { title, category, location, reg_deadline, date, end_date, spots, description } = req.body;
    if (!title || !date) return res.status(400).json({ error: 'Title and work start date are required' });
    const workEnd = end_date || date;
    const deadline = reg_deadline || date;
    if (workEnd < date) return res.status(400).json({ error: 'Work end date cannot be earlier than work start date' });
    if (deadline > workEnd) return res.status(400).json({ error: 'Registration deadline cannot be after work end date' });

    const r = await run(
      `INSERT INTO opportunities (org_id, org_name, title, category, location, reg_deadline, date, end_date, spots, description, approval)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')`,
      [req.user.id, u.name, title.trim(), category || 'Environment', location || '', deadline, date, workEnd, parseInt(spots) || 20, description || '']
    );
    const admins = await all(`SELECT id FROM users WHERE role = 'admin'`);
    for (const adm of admins) {
      await notify(adm.id, `New opportunity "${title.trim()}" by ${u.name} needs approval.`);
    }
    res.json({ id: r.lastID });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.delete('/api/opportunities/:id', auth, async (req, res) => {
  try {
    const o = await get(`SELECT * FROM opportunities WHERE id = ?`, [req.params.id]);
    if (!o) return res.status(404).json({ error: 'Event not found' });
    if (req.user.role !== 'admin' && o.org_id !== req.user.id) return res.status(403).json({ error: 'Forbidden' });
    await run(`DELETE FROM applications WHERE opp_id = ?`, [o.id]);
    await run(`DELETE FROM opportunities WHERE id = ?`, [o.id]);
    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// ---- APPLICATIONS ----
app.post('/api/opportunities/:id/apply', auth, async (req, res) => {
  try {
    if (req.user.role === 'admin') return res.status(403).json({ error: 'Admins cannot apply to events' });
    const o = await get(`SELECT * FROM opportunities WHERE id = ?`, [req.params.id]);
    if (!o || o.approval !== 'approved') return res.status(400).json({ error: 'Opportunity is not open' });
    if (o.org_id === req.user.id) return res.status(400).json({ error: 'You cannot apply to your own organization event' });

    const cutoff = o.reg_deadline || o.end_date || o.date;
    if (cutoff && todayStr() > cutoff) {
      return res.status(400).json({ error: `Registration closed on ${cutoff}` });
    }

    const takenRow = await get(`SELECT COUNT(*) AS c FROM applications WHERE opp_id = ? AND status IN ('accepted', 'completed')`, [o.id]);
    if (o.spots && takenRow.c >= o.spots) return res.status(400).json({ error: 'No volunteer spots remaining' });

    const u = await get(`SELECT name FROM users WHERE id = ?`, [req.user.id]);
    await run(
      `INSERT INTO applications (opp_id, user_id, motivation, status) VALUES (?, ?, ?, 'pending')`,
      [o.id, req.user.id, req.body.motivation || 'Yes']
    );
    await notify(req.user.id, `Your application for "${o.title}" is pending review.`);
    await notify(o.org_id, `${u.name} applied to "${o.title}".`);
    res.json({ ok: true });
  } catch (e) {
    if (String(e.message).includes('UNIQUE')) return res.status(400).json({ error: 'You already applied to this event' });
    res.status(500).json({ error: e.message });
  }
});

app.get('/api/applications/mine', auth, async (req, res) => {
  try {
    const rows = await all(
      `SELECT a.*, o.title,
              COALESCE(NULLIF(o.org_name, ''), (SELECT name FROM users WHERE users.id = o.org_id), '') AS org_name,
              o.location, o.reg_deadline, o.date, o.end_date
       FROM applications a
       JOIN opportunities o ON a.opp_id = o.id
       WHERE a.user_id = ?
       ORDER BY a.id DESC`,
      [req.user.id]
    );
    res.json(rows);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.delete('/api/applications/:id', auth, async (req, res) => {
  try {
    const a = await get(`SELECT * FROM applications WHERE id = ? AND user_id = ?`, [req.params.id, req.user.id]);
    if (!a) return res.status(404).json({ error: 'Application not found' });
    await run(`DELETE FROM applications WHERE id = ?`, [a.id]);
    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.get('/api/applications/org', auth, async (req, res) => {
  try {
    if (req.user.role !== 'organization') return res.status(403).json({ error: 'Forbidden' });
    const rows = await all(
      `SELECT a.*, o.title, u.name AS volunteer, u.gender, u.skills,
              CASE WHEN u.occupation_public=1 THEN u.occupation ELSE '' END AS occupation,
              CASE WHEN u.location_public=1 THEN u.location ELSE '' END AS location,
              CASE WHEN u.phone_public=1 THEN u.phone ELSE '' END AS phone,
              CASE WHEN u.dob_public=1 THEN u.dob ELSE '' END AS dob
       FROM applications a
       JOIN opportunities o ON a.opp_id = o.id
       JOIN users u ON a.user_id = u.id
       WHERE o.org_id = ?
       ORDER BY a.id DESC`,
      [req.user.id]
    );
    res.json(rows);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.patch('/api/applications/:id', auth, async (req, res) => {
  try {
    if (req.user.role !== 'organization') return res.status(403).json({ error: 'Forbidden' });
    const appRow = await get(
      `SELECT a.*, o.title, o.org_id FROM applications a JOIN opportunities o ON a.opp_id = o.id WHERE a.id = ?`,
      [req.params.id]
    );
    if (!appRow || appRow.org_id !== req.user.id) return res.status(404).json({ error: 'Application not found' });
    const { status, hours } = req.body;
    await run(`UPDATE applications SET status = ?, hours = COALESCE(?, hours) WHERE id = ?`, [status, hours ?? null, appRow.id]);
    await notify(appRow.user_id, `Your application for "${appRow.title}" was ${status}.`);
    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// ---- ADMIN ROUTES ----
app.get('/api/admin/stats', auth, async (req, res) => {
  try {
    if (req.user.role !== 'admin') return res.status(403).json({ error: 'Forbidden' });
    const p = await get(`SELECT COUNT(*) AS c FROM opportunities WHERE approval = 'pending'`);
    const a = await get(`SELECT COUNT(*) AS c FROM opportunities WHERE approval = 'approved'`);
    const u = await get(`SELECT COUNT(*) AS c FROM users`);
    res.json({ pending: p.c, approved: a.c, users: u.c });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.get('/api/admin/opportunities', auth, async (req, res) => {
  try {
    if (req.user.role !== 'admin') return res.status(403).json({ error: 'Forbidden' });
    const rows = await all(
      `SELECT o.*,
        COALESCE(NULLIF(o.org_name, ''), (SELECT name FROM users WHERE users.id = o.org_id), '') AS org_name,
        (SELECT COUNT(*) FROM applications a WHERE a.opp_id = o.id AND a.status IN ('accepted', 'completed')) AS taken
       FROM opportunities o
       ORDER BY CASE WHEN o.approval='pending' THEN 0 ELSE 1 END, o.id DESC`
    );
    res.json(rows);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.patch('/api/admin/opportunities/:id', auth, async (req, res) => {
  try {
    if (req.user.role !== 'admin') return res.status(403).json({ error: 'Forbidden' });
    const o = await get(`SELECT * FROM opportunities WHERE id = ?`, [req.params.id]);
    if (!o) return res.status(404).json({ error: 'Not found' });
    const { approval } = req.body;
    await run(`UPDATE opportunities SET approval = ? WHERE id = ?`, [approval, o.id]);
    await notify(o.org_id, `Your opportunity "${o.title}" was ${approval}.`);
    if (approval === 'approved') {
      const org = await get(`SELECT name FROM users WHERE id = ?`, [o.org_id]);
      const orgLabel = o.org_name || (org && org.name) || 'Organizer';
      const users = await all(`SELECT id FROM users WHERE role IN ('volunteer', 'organization') AND id != ?`, [o.org_id]);
      for (const u of users) {
        await notify(u.id, `New opportunity posted: "${o.title}" by ${orgLabel}.`);
      }
    }
    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// ---- NOTIFICATIONS ----
app.get('/api/notifications/count', auth, async (req, res) => {
  const r = await get(`SELECT COUNT(*) AS n FROM notifications WHERE user_id = ? AND read = 0`, [req.user.id]);
  res.json({ n: r ? r.n : 0 });
});

app.get('/api/notifications', auth, async (req, res) => {
  const rows = await all(`SELECT * FROM notifications WHERE user_id = ? ORDER BY id DESC`, [req.user.id]);
  res.json(rows);
});

app.post('/api/notifications/read', auth, async (req, res) => {
  await run(`UPDATE notifications SET read = 1 WHERE user_id = ?`, [req.user.id]);
  res.json({ ok: true });
});

app.patch('/api/notifications/:id', auth, async (req, res) => {
  await run(`UPDATE notifications SET read = ? WHERE id = ? AND user_id = ?`, [req.body.read ? 1 : 0, req.params.id, req.user.id]);
  res.json({ ok: true });
});

app.delete('/api/notifications/:id', auth, async (req, res) => {
  await run(`DELETE FROM notifications WHERE id = ? AND user_id = ?`, [req.params.id, req.user.id]);
  res.json({ ok: true });
});

// SPA Fallback
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

initDb().then(() => {
  app.listen(PORT, () => console.log(`CVCS running on http://localhost:${PORT}`));
});