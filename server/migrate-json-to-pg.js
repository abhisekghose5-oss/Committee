require('dotenv').config();
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { Pool } = require('pg');

const DATA_FILE = path.join(__dirname, 'data', 'submissions.json');
const SCHEMA_FILE = path.join(__dirname, 'schema.sql');
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function resolveSsl(connectionString) {
  if (process.env.DATABASE_SSL === 'false') return false;
  if (process.env.DATABASE_SSL === 'true') {
    return { rejectUnauthorized: process.env.DATABASE_SSL_STRICT === 'true' };
  }
  try {
    const host = new URL(connectionString).hostname;
    if (host === 'localhost' || host === '127.0.0.1' || host === '::1') return false;
    return { rejectUnauthorized: process.env.DATABASE_SSL_STRICT === 'true' };
  } catch {
    return false;
  }
}

async function migrate() {
  if (!process.env.DATABASE_URL) {
    throw new Error('DATABASE_URL must be set in server/.env before running migration.');
  }
  if (!fs.existsSync(DATA_FILE)) {
    console.log('No server/data/submissions.json found — nothing to migrate.');
    return;
  }

  const list = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
  if (!Array.isArray(list) || list.length === 0) {
    console.log('submissions.json is empty — nothing to migrate.');
    return;
  }

  const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: resolveSsl(process.env.DATABASE_URL),
  });

  try {
    await pool.query(fs.readFileSync(SCHEMA_FILE, 'utf8'));
    let inserted = 0;

    for (const item of list) {
      const id = typeof item.id === 'string' && UUID_RE.test(item.id)
        ? item.id
        : crypto.randomUUID();
      const type = item.type === 'join' ? 'join' : 'donation';
      const defaultStatus = type === 'join' ? 'submitted' : 'claimed';
      const status = item.status || (type === 'donation' && String(item.upiRef || '').endsWith('(intent)') ? 'intent' : defaultStatus);
      const receivedAt = item.receivedAt || new Date().toISOString();

      const res = await pool.query(
        `INSERT INTO submissions (id, type, status, name, phone, amount, upi_ref, message, received_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $9)
         ON CONFLICT (id) DO NOTHING`,
        [
          id,
          type,
          status,
          String(item.name || '').slice(0, 100),
          String(item.phone || '').slice(0, 15),
          type === 'donation' ? Number(item.amount) || null : null,
          String(item.upiRef || '').slice(0, 50),
          String(item.message || '').slice(0, 500),
          receivedAt,
        ]
      );
      inserted += res.rowCount;
    }

    console.log(`Migration complete: ${inserted} new row(s) inserted out of ${list.length}.`);
  } finally {
    await pool.end();
  }
}

migrate().catch((err) => {
  console.error('Migration failed:', err.message);
  process.exit(1);
});
