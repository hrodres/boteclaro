import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export function openDb(file) {
  if (file !== ':memory:') fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  try { db.exec('PRAGMA journal_mode = WAL'); } catch { /* :memory: */ }
  db.exec('PRAGMA foreign_keys = ON');
  db.exec(fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8'));
  const cols = db.prepare('PRAGMA table_info(botes)').all().map((c) => c.name);
  if (!cols.includes('es_demo')) db.exec('ALTER TABLE botes ADD COLUMN es_demo INTEGER NOT NULL DEFAULT 0');
  if (!cols.includes('token_grupo')) db.exec("ALTER TABLE botes ADD COLUMN token_grupo TEXT NOT NULL DEFAULT ''");
  if (!cols.includes('organizador')) db.exec("ALTER TABLE botes ADD COLUMN organizador TEXT NOT NULL DEFAULT ''");
  if (!cols.includes('concepto')) db.exec("ALTER TABLE botes ADD COLUMN concepto TEXT NOT NULL DEFAULT ''");
  const pcols = db.prepare('PRAGMA table_info(participantes)').all().map((c) => c.name);
  if (!pcols.includes('apuntado')) db.exec('ALTER TABLE participantes ADD COLUMN apuntado INTEGER NOT NULL DEFAULT 0');
  return db;
}

export const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');
export const newToken = () => crypto.randomBytes(16).toString('base64url');

export function hashPin(pin) {
  const salt = crypto.randomBytes(16).toString('hex');
  return { hash: crypto.scryptSync(pin, salt, 32).toString('hex'), salt };
}

export function verifyPin(pin, hashHex, salt) {
  const got = crypto.scryptSync(pin, salt, 32);
  const want = Buffer.from(hashHex, 'hex');
  return got.length === want.length && crypto.timingSafeEqual(got, want);
}
