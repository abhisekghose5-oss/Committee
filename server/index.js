require('dotenv').config();
const express = require('express');
const helmet = require('helmet');
const { rateLimit } = require('express-rate-limit');
const crypto = require('crypto');
const path = require('path');
const {
  initDb,
  getStorageMode,
  insertSubmission,
  listSubmissions,
  updateSubmissionStatus,
  deleteSubmission,
  getStats,
  closeDb,
} = require('./db');

const app = express();
const PORT = process.env.PORT || 3000;
const ADMIN_TOKEN = process.env.ADMIN_TOKEN;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

app.use(helmet({ contentSecurityPolicy: false })); // turn CSP on after moving public inline onclick handlers
app.use(express.json({ limit: '10kb' }));
app.use('/api', rateLimit({ windowMs: 15 * 60 * 1000, limit: 100 }));

// Helpers
function clean(value, max) {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

function isAuthorized(req) {
  const provided = req.get('x-admin-token');
  if (!ADMIN_TOKEN || typeof provided !== 'string') return false;
  const a = Buffer.from(provided);
  const b = Buffer.from(ADMIN_TOKEN);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function requireAdmin(req, res, next) {
  if (!isAuthorized(req)) return res.status(401).json({ error: 'Unauthorized' });
  next();
}

function csvCell(value) {
  let str = value == null ? '' : String(value);
  // Prevent CSV formula injection in Excel / Google Sheets
  if (/^[=+\-@\t\r]/.test(str)) str = `'${str}`;
  return `"${str.replace(/"/g, '""')}"`;
}

// Ensure database is initialized once (supports both persistent servers and Vercel serverless)
let dbInitPromise = null;
function ensureDb() {
  if (!dbInitPromise) {
    dbInitPromise = initDb().catch((err) => {
      dbInitPromise = null;
      throw err;
    });
  }
  return dbInitPromise;
}

app.use('/api', async (req, res, next) => {
  try {
    await ensureDb();
    next();
  } catch (err) {
    next(err);
  }
});

// Public routes
app.get('/api/health', (req, res) => {
  res.json({ ok: true, storage: getStorageMode() });
});

app.post('/api/join', async (req, res, next) => {
  try {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const name = clean(body.name, 100);
    const phone = clean(body.phone, 15);
    const message = clean(body.message, 500);
    if (!name || !/^\+?[0-9 ]{10,15}$/.test(phone)) {
      return res.status(400).json({ error: 'Name and a valid phone number are required.' });
    }
    const saved = await insertSubmission('join', {
      status: 'submitted',
      name,
      phone,
      message,
    });
    res.json({ ok: true, id: saved.id });
  } catch (err) {
    next(err);
  }
});

app.post('/api/donations', async (req, res, next) => {
  try {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const name = clean(body.name, 100);
    const amount = Number(body.amount);
    const upiRef = clean(body.upiRef, 50);
    const message = clean(body.message, 500);
    const status = body.status === 'intent' || upiRef.endsWith('(intent)') ? 'intent' : 'claimed';

    if (!Number.isInteger(amount) || amount < 1 || amount > 100000) {
      return res.status(400).json({ error: 'Enter a whole-rupee amount between 1 and 100000.' });
    }
    const saved = await insertSubmission('donation', {
      status,
      name,
      amount,
      upiRef,
      message,
    });
    res.json({ ok: true, id: saved.id });
  } catch (err) {
    next(err);
  }
});

// Admin API routes (protected by x-admin-token)
app.get('/api/admin/stats', requireAdmin, async (req, res, next) => {
  try {
    res.json(await getStats());
  } catch (err) {
    next(err);
  }
});

app.get('/api/admin/submissions', requireAdmin, async (req, res, next) => {
  try {
    const rows = await listSubmissions({
      type: req.query.type,
      status: req.query.status,
      search: req.query.search,
    });
    res.json(rows);
  } catch (err) {
    next(err);
  }
});

app.patch('/api/admin/submissions/:id', requireAdmin, async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!UUID_RE.test(id) && getStorageMode() === 'postgres') {
      return res.status(400).json({ error: 'Invalid submission ID.' });
    }
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const nextStatus = clean(body.status, 20);
    const result = await updateSubmissionStatus(id, nextStatus);
    if (result.error === 'not_found') {
      return res.status(404).json({ error: 'Submission not found.' });
    }
    if (result.error === 'invalid_status') {
      return res.status(400).json({
        error: `Invalid status. Allowed: ${result.allowed.join(', ')}`,
      });
    }
    if (result.error) {
      return res.status(400).json({ error: 'Invalid request.' });
    }
    res.json({ ok: true, record: result.record });
  } catch (err) {
    next(err);
  }
});

app.delete('/api/admin/submissions/:id', requireAdmin, async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!UUID_RE.test(id) && getStorageMode() === 'postgres') {
      return res.status(400).json({ error: 'Invalid submission ID.' });
    }
    const deleted = await deleteSubmission(id);
    if (!deleted) return res.status(404).json({ error: 'Submission not found.' });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

app.get('/api/admin/export.csv', requireAdmin, async (req, res, next) => {
  try {
    const rows = await listSubmissions({
      type: req.query.type,
      status: req.query.status,
      search: req.query.search,
    });
    const headers = ['id', 'type', 'status', 'name', 'phone', 'amount', 'upiRef', 'message', 'receivedAt', 'updatedAt'];
    const lines = [headers.join(',')];
    for (const row of rows) {
      lines.push(headers.map((h) => csvCell(row[h])).join(','));
    }
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="submissions.csv"');
    res.send(lines.join('\r\n'));
  } catch (err) {
    next(err);
  }
});

// Admin dashboard UI (no secrets embedded; prompts for x-admin-token)
app.get('/admin', (req, res) => {
  res.sendFile(path.join(__dirname, 'admin.html'));
});
app.get('/admin.js', (req, res) => {
  res.sendFile(path.join(__dirname, 'admin.js'));
});

// Block private folders and dotfiles BEFORE serving static files.
app.use(['/server', '/node_modules', '/projects', '/.git', '/.gitignore'], (req, res) => res.sendStatus(404));

// Serve the website from the repo root
app.use(express.static(path.join(__dirname, '..')));

// Global error handler (malformed JSON, DB errors, etc.)
app.use((err, req, res, next) => {
  if (err && err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Invalid JSON request body.' });
  }
  console.error('Server error:', err.message);
  if (res.headersSent) return next(err);
  res.status(500).json({ error: 'Internal server error.' });
});

async function start() {
  try {
    const mode = await ensureDb();
    if (mode === 'postgres') {
      console.log('Connected to PostgreSQL storage.');
    } else {
      console.log('DATABASE_URL not set — using local JSON file (dev only).');
    }

    const server = app.listen(PORT, () => console.log(`Running at http://localhost:${PORT}`));

    const shutdown = async () => {
      server.close();
      await closeDb();
      process.exit(0);
    };
    process.on('SIGINT', shutdown);
    process.on('SIGTERM', shutdown);
  } catch (err) {
    console.error('Failed to start server:', err.message);
    process.exit(1);
  }
}

if (require.main === module) {
  start();
}

module.exports = app;
