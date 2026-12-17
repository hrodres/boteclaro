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
  if (!cols.includes('unidad')) db.exec("ALTER TABLE botes ADD COLUMN unidad TEXT NOT NULL DEFAULT 'persona'");
  if (!cols.includes('iban')) db.exec("ALTER TABLE botes ADD COLUMN iban TEXT NOT NULL DEFAULT ''");
  if (!cols.includes('metodos')) db.exec("ALTER TABLE botes ADD COLUMN metodos TEXT NOT NULL DEFAULT ''");
  if (!cols.includes('cerrado_en')) db.exec('ALTER TABLE botes ADD COLUMN cerrado_en TEXT');
  // Botes anteriores: derivar las formas de pago de lo que ya tenían (Bizum y/o enlace).
  const sinMetodos = db.prepare("SELECT id, bizum, enlace_pago, es_demo FROM botes WHERE metodos = ''").all();
  const updMetodos = db.prepare('UPDATE botes SET metodos = ?, iban = CASE WHEN iban = ? THEN ? ELSE iban END WHERE id = ?');
  for (const b of sinMetodos) {
    const ms = [];
    if (b.bizum) ms.push('bizum');
    if (b.enlace_pago) ms.push('enlace');
    if (b.es_demo) {
      for (const m of ['bizum', 'efectivo', 'transferencia']) if (!ms.includes(m)) ms.push(m);
      updMetodos.run(ms.join(','), '', 'ES00 0000 0000 0000 0000 0000', b.id);
    } else if (ms.length) {
      updMetodos.run(ms.join(','), '', '', b.id);
    }
  }
  const pcols = db.prepare('PRAGMA table_info(participantes)').all().map((c) => c.name);
  if (!pcols.includes('apuntado')) db.exec('ALTER TABLE participantes ADD COLUMN apuntado INTEGER NOT NULL DEFAULT 0');
  if (!pcols.includes('aviso_rechazado')) db.exec('ALTER TABLE participantes ADD COLUMN aviso_rechazado INTEGER NOT NULL DEFAULT 0');
  // Migración: añadir el estado 'no_paga' al CHECK de participantes (SQLite no permite ALTER CHECK).
  const partSql = db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='participantes'").get()?.sql || '';
  if (!partSql.includes("'no_paga'") || !partSql.includes("'enlace'")) {
    db.exec('PRAGMA foreign_keys = OFF');
    db.exec('BEGIN');
    try {
      db.exec(`CREATE TABLE participantes_new (
        id TEXT PRIMARY KEY,
        bote_id TEXT NOT NULL REFERENCES botes(id) ON DELETE CASCADE,
        nombre TEXT NOT NULL,
        estado TEXT NOT NULL CHECK (estado IN ('pendiente','en_revision','verificado','no_paga')),
        metodo TEXT CHECK (metodo IS NULL OR metodo IN ('bizum','efectivo','transferencia','enlace','otro')),
        nota TEXT,
        nota_publica INTEGER NOT NULL DEFAULT 0,
        aviso_en TEXT,
        verificado_en TEXT,
        importe_centavos INTEGER,
        aviso_fuera_plazo INTEGER NOT NULL DEFAULT 0,
        editado_por_organizador INTEGER NOT NULL DEFAULT 0,
        apuntado INTEGER NOT NULL DEFAULT 0,
        aviso_rechazado INTEGER NOT NULL DEFAULT 0,
        creado_en TEXT NOT NULL,
        eliminado_en TEXT
      )`);
      db.exec(`INSERT INTO participantes_new (id, bote_id, nombre, estado, metodo, nota, nota_publica, aviso_en,
        verificado_en, importe_centavos, aviso_fuera_plazo, editado_por_organizador, apuntado, aviso_rechazado, creado_en, eliminado_en)
        SELECT id, bote_id, nombre, estado, metodo, nota, nota_publica, aviso_en,
        verificado_en, importe_centavos, aviso_fuera_plazo, editado_por_organizador, apuntado, aviso_rechazado, creado_en, eliminado_en
        FROM participantes`);
      db.exec('DROP TABLE participantes');
      db.exec('ALTER TABLE participantes_new RENAME TO participantes');
      db.exec('CREATE INDEX IF NOT EXISTS idx_participantes_bote ON participantes(bote_id)');
      db.exec('COMMIT');
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    } finally {
      db.exec('PRAGMA foreign_keys = ON');
    }
  }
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
