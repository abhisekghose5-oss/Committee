const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { Pool } = require('pg');

const DATA_DIR = path.join(__dirname, 'data');
const DATA_FILE = path.join(DATA_DIR, 'submissions.json');
const SCHEMA_FILE = path.join(__dirname, 'schema.sql');

const DATABASE_URL = process.env.DATABASE_URL;
const IS_PRODUCTION = process.env.NODE_ENV === 'production';

const ALLOWED_STATUSES = {
  join: ['submitted', 'contacted', 'rejected'],
  donation: ['intent', 'claimed', 'verified', 'rejected'],
};

let pool = null;
let mode = 'json';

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

function mapRow(row) {
  const base = {
    id: row.id,
    type: row.type,
    status: row.status,
    receivedAt: row.received_at instanceof Date ? row.received_at.toISOString() : row.received_at,
    updatedAt: row.updated_at instanceof Date ? row.updated_at.toISOString() : (row.updated_at || row.received_at),
    name: row.name,
  };
  if (row.type === 'join') {
    return { ...base, phone: row.phone, message: row.message };
  }
  return {
    ...base,
    amount: row.amount,
    upiRef: row.upi_ref,
    message: row.message,
  };
}

function readJsonFile() {
  return JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
}

function writeJsonFile(list) {
  const tmpFile = `${DATA_FILE}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(list, null, 2));
  fs.renameSync(tmpFile, DATA_FILE);
}

async function initDb() {
  if (DATABASE_URL) {
    pool = new Pool({
      connectionString: DATABASE_URL,
      ssl: resolveSsl(DATABASE_URL),
    });
    const schemaSql = fs.readFileSync(SCHEMA_FILE, 'utf8');
    await pool.query(schemaSql);
    mode = 'postgres';
    return mode;
  }

  if (IS_PRODUCTION) {
    throw new Error('DATABASE_URL is required when NODE_ENV=production.');
  }

  fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(DATA_FILE)) fs.writeFileSync(DATA_FILE, '[]');
  mode = 'json';
  return mode;
}

function getStorageMode() {
  return mode;
}

async function insertSubmission(type, record) {
  const id = crypto.randomUUID();
  const status = record.status || (type === 'join' ? 'submitted' : 'claimed');
  const now = new Date().toISOString();

  if (mode === 'postgres') {
    const result = await pool.query(
      `INSERT INTO submissions (id, type, status, name, phone, amount, upi_ref, message, received_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NOW(), NOW())
       RETURNING *`,
      [
        id,
        type,
        status,
        record.name || '',
        record.phone || '',
        record.amount ?? null,
        record.upiRef || '',
        record.message || '',
      ]
    );
    return mapRow(result.rows[0]);
  }

  const list = readJsonFile();
  const entry = {
    id,
    type,
    status,
    receivedAt: now,
    updatedAt: now,
    ...record,
  };
  list.push(entry);
  writeJsonFile(list);
  return entry;
}

async function listSubmissions({ type, status, search } = {}) {
  const validType = type === 'join' || type === 'donation' ? type : null;
  const allStatuses = [...ALLOWED_STATUSES.join, ...ALLOWED_STATUSES.donation];
  const validStatus = allStatuses.includes(status) ? status : null;
  const q = typeof search === 'string' ? search.trim().toLowerCase() : '';

  if (mode === 'postgres') {
    const conditions = [];
    const params = [];
    if (validType) {
      params.push(validType);
      conditions.push(`type = $${params.length}`);
    }
    if (validStatus) {
      params.push(validStatus);
      conditions.push(`status = $${params.length}`);
    }
    if (q) {
      params.push(`%${q}%`);
      const idx = params.length;
      conditions.push(`(LOWER(name) LIKE $${idx} OR LOWER(phone) LIKE $${idx} OR LOWER(upi_ref) LIKE $${idx} OR LOWER(message) LIKE $${idx})`);
    }
    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const result = await pool.query(
      `SELECT * FROM submissions ${where} ORDER BY received_at DESC`,
      params
    );
    return result.rows.map(mapRow);
  }

  let list = readJsonFile();
  if (validType) list = list.filter((item) => item.type === validType);
  if (validStatus) list = list.filter((item) => item.status === validStatus);
  if (q) {
    list = list.filter((item) =>
      [item.name, item.phone, item.upiRef, item.message]
        .some((val) => typeof val === 'string' && val.toLowerCase().includes(q))
    );
  }
  return list.sort((a, b) => (a.receivedAt < b.receivedAt ? 1 : -1));
}

async function updateSubmissionStatus(id, nextStatus) {
  if (!id || typeof id !== 'string') return { error: 'invalid_id' };

  if (mode === 'postgres') {
    const found = await pool.query('SELECT * FROM submissions WHERE id = $1', [id]);
    if (found.rows.length === 0) return { error: 'not_found' };
    const existing = found.rows[0];
    if (!ALLOWED_STATUSES[existing.type]?.includes(nextStatus)) {
      return { error: 'invalid_status', allowed: ALLOWED_STATUSES[existing.type] };
    }
    const updated = await pool.query(
      'UPDATE submissions SET status = $1, updated_at = NOW() WHERE id = $2 RETURNING *',
      [nextStatus, id]
    );
    return { record: mapRow(updated.rows[0]) };
  }

  const list = readJsonFile();
  const idx = list.findIndex((item) => String(item.id) === id);
  if (idx === -1) return { error: 'not_found' };
  const existing = list[idx];
  if (!ALLOWED_STATUSES[existing.type]?.includes(nextStatus)) {
    return { error: 'invalid_status', allowed: ALLOWED_STATUSES[existing.type] };
  }
  const updated = { ...existing, status: nextStatus, updatedAt: new Date().toISOString() };
  list[idx] = updated;
  writeJsonFile(list);
  return { record: updated };
}

async function deleteSubmission(id) {
  if (!id || typeof id !== 'string') return false;

  if (mode === 'postgres') {
    const result = await pool.query('DELETE FROM submissions WHERE id = $1 RETURNING id', [id]);
    return result.rowCount > 0;
  }

  const list = readJsonFile();
  const next = list.filter((item) => String(item.id) !== id);
  if (next.length === list.length) return false;
  writeJsonFile(next);
  return true;
}

async function getStats() {
  if (mode === 'postgres') {
    const result = await pool.query(`
      SELECT
        COUNT(*) FILTER (WHERE type = 'join')::int AS join_total,
        COUNT(*) FILTER (WHERE type = 'join' AND status = 'submitted')::int AS join_pending,
        COUNT(*) FILTER (WHERE type = 'donation')::int AS donation_total,
        COUNT(*) FILTER (WHERE type = 'donation' AND status = 'verified')::int AS donation_verified_count,
        COALESCE(SUM(amount) FILTER (WHERE type = 'donation' AND status = 'verified'), 0)::int AS donation_verified_amount,
        COALESCE(SUM(amount) FILTER (WHERE type = 'donation' AND status = 'claimed'), 0)::int AS donation_claimed_amount
      FROM submissions
    `);
    const r = result.rows[0];
    return {
      storage: mode,
      joinTotal: r.join_total,
      joinPending: r.join_pending,
      donationTotal: r.donation_total,
      donationVerifiedCount: r.donation_verified_count,
      donationVerifiedAmount: r.donation_verified_amount,
      donationClaimedAmount: r.donation_claimed_amount,
    };
  }

  const list = readJsonFile();
  return {
    storage: mode,
    joinTotal: list.filter((x) => x.type === 'join').length,
    joinPending: list.filter((x) => x.type === 'join' && x.status === 'submitted').length,
    donationTotal: list.filter((x) => x.type === 'donation').length,
    donationVerifiedCount: list.filter((x) => x.type === 'donation' && x.status === 'verified').length,
    donationVerifiedAmount: list
      .filter((x) => x.type === 'donation' && x.status === 'verified')
      .reduce((sum, x) => sum + (Number(x.amount) || 0), 0),
    donationClaimedAmount: list
      .filter((x) => x.type === 'donation' && x.status === 'claimed')
      .reduce((sum, x) => sum + (Number(x.amount) || 0), 0),
  };
}

async function closeDb() {
  if (pool) {
    await pool.end();
    pool = null;
  }
}

module.exports = {
  ALLOWED_STATUSES,
  initDb,
  getStorageMode,
  insertSubmission,
  listSubmissions,
  updateSubmissionStatus,
  deleteSubmission,
  getStats,
  closeDb,
};
