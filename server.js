import { createServer as createHttpServer } from 'node:http';
import { randomBytes } from 'node:crypto';
import { mkdirSync, readFileSync, realpathSync } from 'node:fs';
import { networkInterfaces } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import qrcode from 'qrcode-generator';

const HERE = dirname(fileURLToPath(import.meta.url));
const MAX_ITEMS = 500;
const MAX_NEW_LISTS_PER_HOUR = 200;
const WHOLE_UNITS = new Set(['pieces', 'coils', 'rolls', 'boxes', 'packets', 'sets', 'pairs']);

const STATIC = {
  '/app.js': ['app.js', 'text/javascript; charset=utf-8'],
  '/catalogue.js': ['catalogue.js', 'text/javascript; charset=utf-8'],
  '/i18n.js': ['i18n.js', 'text/javascript; charset=utf-8'],
  '/icons.js': ['icons.js', 'text/javascript; charset=utf-8'],
  '/style.css': ['style.css', 'text/css; charset=utf-8'],
  '/favicon.svg': ['favicon.svg', 'image/svg+xml'],
};

// The app translates these messages, so each one needs a line in public/i18n.js.
class UserError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function openDatabase(file) {
  if (file !== ':memory:') mkdirSync(dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA synchronous = FULL;
    CREATE TABLE IF NOT EXISTS jobs (
      id INTEGER PRIMARY KEY,
      request_id TEXT NOT NULL UNIQUE,
      owner_token TEXT NOT NULL UNIQUE,
      electrician_token TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      address TEXT NOT NULL,
      note TEXT NOT NULL,
      electrician_name TEXT NOT NULL DEFAULT '',
      sent_at INTEGER,
      changed_at INTEGER
    );
    CREATE TABLE IF NOT EXISTS items (
      job_id INTEGER NOT NULL REFERENCES jobs(id),
      id TEXT NOT NULL,
      type TEXT NOT NULL,
      product TEXT NOT NULL,
      size TEXT NOT NULL,
      colour TEXT NOT NULL,
      qty REAL NOT NULL,
      unit TEXT NOT NULL,
      room TEXT NOT NULL,
      note TEXT NOT NULL,
      bought INTEGER NOT NULL DEFAULT 0,
      deleted INTEGER NOT NULL DEFAULT 0,
      rev INTEGER NOT NULL DEFAULT 1,
      created_at INTEGER NOT NULL,
      changed_at INTEGER NOT NULL,
      PRIMARY KEY (job_id, id)
    );
  `);
  return db;
}

function text(value, max, required = false) {
  if (value !== undefined && value !== null && typeof value !== 'string') {
    throw new UserError(400, 'That did not work. Please try again.');
  }
  const clean = (value ?? '').replace(/\s+/g, ' ').trim();
  if (required && !clean) throw new UserError(400, 'Something is missing. Check it and try again.');
  if (clean.length > max) throw new UserError(400, 'That text is too long. Make it shorter.');
  return clean;
}

function readItem(body) {
  const item = {
    type: text(body.type, 60, true),
    product: text(body.product, 100, true),
    size: text(body.size, 60),
    colour: text(body.colour, 40),
    unit: text(body.unit, 30, true),
    room: text(body.room, 60),
    note: text(body.note, 300),
    qty: body.qty,
  };
  if (typeof item.qty !== 'number' || !Number.isFinite(item.qty) || item.qty <= 0) {
    throw new UserError(400, 'Enter a quantity bigger than 0.');
  }
  if (item.qty > 100000) throw new UserError(400, 'That quantity is too big. Please check it.');
  if (WHOLE_UNITS.has(item.unit) && !Number.isInteger(item.qty)) {
    throw new UserError(400, 'Use a whole number.');
  }
  item.qty = Math.round(item.qty * 1000) / 1000;
  if (item.qty === 0) throw new UserError(400, 'Enter a quantity bigger than 0.');
  return item;
}

const ITEM_FIELDS = ['type', 'product', 'size', 'colour', 'qty', 'unit', 'room', 'note'];

function createStore(db) {
  let recent = [];
  const token = () => randomBytes(16).toString('base64url');
  const sql = (q) => db.prepare(q);
  const byRequest = sql('SELECT * FROM jobs WHERE request_id = ?');
  const byOwner = sql('SELECT * FROM jobs WHERE owner_token = ?');
  const byElectrician = sql('SELECT * FROM jobs WHERE electrician_token = ?');
  const insertJob = sql(`INSERT INTO jobs (request_id, owner_token, electrician_token, name, address, note)
    VALUES (?, ?, ?, ?, ?, ?)`);
  const listItems = sql(`SELECT id, type, product, size, colour, qty, unit, room, note, bought, rev, changed_at
    FROM items WHERE job_id = ? AND deleted = 0 ORDER BY created_at, rowid`);
  const getItem = sql('SELECT * FROM items WHERE job_id = ? AND id = ?');
  const countItems = sql('SELECT COUNT(*) AS n FROM items WHERE job_id = ? AND deleted = 0');
  const insertItem = sql(`INSERT INTO items
    (type, product, size, colour, qty, unit, room, note, job_id, id, created_at, changed_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
  const updateItem = sql(`UPDATE items SET type = ?, product = ?, size = ?, colour = ?, qty = ?, unit = ?,
    room = ?, note = ?, deleted = 0, rev = rev + 1, changed_at = ? WHERE job_id = ? AND id = ?`);
  const deleteItem = sql('UPDATE items SET deleted = 1, rev = rev + 1 WHERE job_id = ? AND id = ?');
  const setBought = sql('UPDATE items SET bought = ? WHERE job_id = ? AND id = ?');
  const touch = sql('UPDATE jobs SET changed_at = ? WHERE id = ?');
  const send = sql('UPDATE jobs SET sent_at = ?, changed_at = NULL, electrician_name = ? WHERE id = ?');

  const need = (job) => {
    if (!job) throw new UserError(404, 'This link does not work. Ask for the link again.');
    return job;
  };
  const view = (job) => ({
    name: job.name,
    address: job.address,
    note: job.note,
    electricianName: job.electrician_name,
    sentAt: job.sent_at,
    // Only changes made after sending matter to the homeowner.
    changedAt: job.sent_at ? job.changed_at : null,
    items: listItems.all(job.id).map(({ changed_at, ...i }) => ({
      ...i,
      bought: Boolean(i.bought),
      changed: Boolean(job.sent_at) && changed_at > job.sent_at,
    })),
  });
  const locked = () => new UserError(409, 'This was already bought, so it cannot be changed. Add a new product if you need more.');

  return {
    createJob(body) {
      const requestId = text(body.requestId, 64, true);
      if (requestId.length < 16) throw new UserError(400, 'That did not work. Please try again.');
      const name = text(body.name, 80, true);
      const address = text(body.address, 200);
      const note = text(body.note, 500);
      // A retry after a lost reply returns the first list instead of making a second.
      if (!byRequest.get(requestId)) {
        // Anyone can reach the hosted page, so stop a script from filling the disk.
        recent = recent.filter((t) => t > Date.now() - 3_600_000);
        if (recent.length >= MAX_NEW_LISTS_PER_HOUR) throw new UserError(429, 'Too many new lists right now. Please try again in an hour.');
        insertJob.run(requestId, token(), token(), name, address, note);
        recent.push(Date.now());
      }
      return { ownerToken: byRequest.get(requestId).owner_token };
    },
    ownerJob: (t) => need(byOwner.get(t)),
    electricianJob: (t) => need(byElectrician.get(t)),
    view,
    saveItem(job, id, body) {
      const item = readItem(body);
      const values = ITEM_FIELDS.map((f) => item[f]);
      const old = getItem.get(job.id, id);
      if (old && !old.deleted && ITEM_FIELDS.every((f) => old[f] === item[f])) return;
      if (old?.bought) throw locked();
      if (!old || old.deleted) {
        if (countItems.get(job.id).n >= MAX_ITEMS) throw new UserError(400, 'This list is full. It can hold up to 500 products.');
      }
      const now = Date.now();
      if (old) updateItem.run(...values, now, job.id, id);
      else insertItem.run(...values, job.id, id, now, now);
      touch.run(now, job.id);
    },
    removeItem(job, id) {
      const old = getItem.get(job.id, id);
      if (!old || old.deleted) return;
      if (old.bought) throw locked();
      deleteItem.run(job.id, id);
      touch.run(Date.now(), job.id);
    },
    send(job, body) {
      const name = text(body.name, 60);
      if (countItems.get(job.id).n === 0) throw new UserError(400, 'Add at least one product first.');
      send.run(Date.now(), name, job.id);
    },
    setBought(job, body) {
      if (!Array.isArray(body.items) || typeof body.bought !== 'boolean' || body.items.length > MAX_ITEMS) {
        throw new UserError(400, 'That did not work. Please try again.');
      }
      if (!job.sent_at) throw new UserError(409, 'The electrician has not sent the list yet.');
      db.exec('BEGIN IMMEDIATE');
      try {
        for (const { id, rev } of body.items) {
          const item = getItem.get(job.id, String(id));
          // Never mark something bought if it changed since the homeowner last saw it.
          if (!item || item.deleted || item.rev !== rev) {
            throw new UserError(409, 'The electrician just changed this. Check it and tick it again.');
          }
          setBought.run(body.bought ? 1 : 0, job.id, item.id);
        }
        db.exec('COMMIT');
      } catch (err) {
        db.exec('ROLLBACK');
        throw err;
      }
    },
  };
}

function lanAddress() {
  const found = [];
  for (const [name, addresses] of Object.entries(networkInterfaces())) {
    if (/^(utun|bridge|docker|veth|vmnet|awdl|llw)/.test(name)) continue;
    for (const a of addresses) if (a.family === 'IPv4' && !a.internal && !a.address.startsWith('169.254.')) found.push(a.address);
  }
  return found.find((a) => /^(192\.168|10|172\.(1[6-9]|2\d|3[01]))\./.test(a)) ?? found[0] ?? 'localhost';
}

// The link must open on another phone, so never hand out a "localhost" address.
function linkBase(req, publicUrl) {
  if (publicUrl) return publicUrl.replace(/\/+$/, '');
  const host = req.headers.host ?? '';
  const proto = req.headers['x-forwarded-proto'] === 'https' ? 'https' : 'http';
  if (/^[a-z0-9.-]+(:\d+)?$/i.test(host) && !/^(localhost|127\.)/i.test(host)) return `${proto}://${host}`;
  return `http://${lanAddress()}:${req.socket.localPort}`;
}

async function readBody(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 60_000) throw new UserError(413, 'That text is too long. Make it shorter.');
    chunks.push(chunk);
  }
  let body;
  try {
    body = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
  } catch {
    throw new UserError(400, 'That did not work. Please try again.');
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new UserError(400, 'That did not work. Please try again.');
  return body;
}

export function createServer({ dbFile = join(HERE, 'data', 'lists.db'), publicUrl = '' } = {}) {
  const db = openDatabase(dbFile);
  const store = createStore(db);

  async function api(req, path) {
    const [area, token, action, id] = path.split('/').slice(2);
    const m = req.method;
    if (area === 'jobs' && !token && m === 'POST') return store.createJob(await readBody(req));

    if (area === 'my' && token) {
      const job = store.ownerJob(token);
      const base = linkBase(req, publicUrl);
      const shareLink = `${base}/list/${job.electrician_token}`;
      if (!action && m === 'GET') return { ...store.view(job), shareLink, ownerLink: `${base}/my/${token}` };
      if (action === 'qr.svg' && m === 'GET') {
        const qr = qrcode(0, 'M');
        qr.addData(shareLink);
        qr.make();
        return { svg: qr.createSvgTag({ cellSize: 6, margin: 24, scalable: true }) };
      }
      if (action === 'bought' && m === 'POST') {
        store.setBought(job, await readBody(req));
        return store.view(job);
      }
    }

    if (area === 'list' && token) {
      const job = store.electricianJob(token);
      if (!action && m === 'GET') return store.view(job);
      if (action === 'items' && /^[\w-]{16,64}$/.test(id ?? '')) {
        if (m === 'PUT') store.saveItem(job, id, await readBody(req));
        else if (m === 'DELETE') store.removeItem(job, id);
        else throw new UserError(405, 'Not allowed.');
        return store.view(store.electricianJob(token));
      }
      if (action === 'send' && m === 'POST') {
        store.send(job, await readBody(req));
        return store.view(store.electricianJob(token));
      }
    }
    throw new UserError(404, 'Not found.');
  }

  const server = createHttpServer(async (req, res) => {
    const reply = (status, type, body) => {
      res.writeHead(status, {
        'Content-Type': type,
        'Cache-Control': 'no-store',
        'Referrer-Policy': 'no-referrer',
        'X-Content-Type-Options': 'nosniff',
        'X-Robots-Tag': 'noindex',
        'Content-Security-Policy': "default-src 'self'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
      });
      res.end(req.method === 'HEAD' ? undefined : body);
    };
    try {
      const path = req.url.split('?')[0];
      if (path.startsWith('/api/')) {
        const result = await api(req, path);
        if (result.svg) reply(200, 'image/svg+xml', result.svg);
        else reply(200, 'application/json; charset=utf-8', JSON.stringify(result));
      } else if (STATIC[path]) {
        const [file, type] = STATIC[path];
        reply(200, type, readFileSync(join(HERE, 'public', file)));
      } else {
        const known = path === '/' || /^\/(my|list)\/[\w-]+$/.test(path);
        reply(known ? 200 : 404, 'text/html; charset=utf-8', readFileSync(join(HERE, 'public', 'index.html')));
      }
    } catch (err) {
      if (!(err instanceof UserError)) console.error(err);
      const status = err instanceof UserError ? err.status : 500;
      const message = err instanceof UserError ? err.message : 'Something went wrong. Please try again.';
      reply(status, 'application/json; charset=utf-8', JSON.stringify({ error: message }));
    }
  });
  server.on('close', () => db.close());
  return server;
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT) || 4321;
  const publicUrl = process.env.PUBLIC_URL ?? '';
  const server = createServer({ publicUrl, dbFile: process.env.DB_FILE || undefined });
  server.on('error', (err) => {
    console.error(err.code === 'EADDRINUSE' ? `Port ${port} is busy. Try: PORT=${port + 1} npm start` : err);
    process.exit(1);
  });
  for (const signal of ['SIGTERM', 'SIGINT']) {
    process.once(signal, () => { server.close(() => process.exit(0)); server.closeAllConnections(); });
  }
  server.listen(port, '0.0.0.0', () => {
    console.log('\nHoik is running.\n');
    console.log(`  On this computer:           http://localhost:${port}`);
    console.log(`  On phones (same Wi-Fi):     ${publicUrl || `http://${lanAddress()}:${port}`}\n`);
  });
}
