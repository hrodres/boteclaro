-- BoteClaro schema. SQLite. Aplicado en cada arranque (idempotente).
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS botes (
  id TEXT PRIMARY KEY,
  titulo TEXT NOT NULL,
  descripcion TEXT NOT NULL DEFAULT '',
  cuota_centavos INTEGER NOT NULL,
  plazo TEXT NOT NULL,                 -- ISO UTC
  bizum TEXT NOT NULL DEFAULT '',
  enlace_pago TEXT NOT NULL DEFAULT '',
  iban TEXT NOT NULL DEFAULT '',          -- cuenta si se acepta transferencia
  metodos TEXT NOT NULL DEFAULT '',       -- formas de pago aceptadas: bizum,efectivo,transferencia,enlace
  organizador TEXT NOT NULL DEFAULT '',  -- quién organiza, visible en la ficha
  concepto TEXT NOT NULL DEFAULT '',     -- concepto de pago; vacío = usar el título
  unidad TEXT NOT NULL DEFAULT 'persona', -- persona | familia | pareja | grupo (etiqueta de cada fila)
  token_grupo TEXT NOT NULL DEFAULT '',   -- en claro: el organizador lo necesita para compartir el enlace
  token_grupo_hash TEXT NOT NULL UNIQUE,
  token_org_hash TEXT NOT NULL UNIQUE,
  pin_hash TEXT NOT NULL,
  pin_salt TEXT NOT NULL,
  pin_intentos INTEGER NOT NULL DEFAULT 0,
  pin_bloqueado_hasta TEXT,
  creado_en TEXT NOT NULL,
  borrado_en TEXT,
  cerrado_en TEXT,                       -- ISO UTC cuando el organizador finaliza el bote
  es_demo INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS participantes (
  id TEXT PRIMARY KEY,
  bote_id TEXT NOT NULL REFERENCES botes(id) ON DELETE CASCADE,
  nombre TEXT NOT NULL,
  estado TEXT NOT NULL CHECK (estado IN ('pendiente','en_revision','verificado','no_paga')),
  metodo TEXT CHECK (metodo IS NULL OR metodo IN ('bizum','efectivo','transferencia','enlace','otro')),
  nota TEXT,                           -- privacidad por defecto
  nota_publica INTEGER NOT NULL DEFAULT 0,
  aviso_en TEXT,                       -- fecha/hora del pago declarado (ISO UTC)
  verificado_en TEXT,
  importe_centavos INTEGER,            -- snapshot al avisar; evita descuadres si cambia la cuota
  aviso_fuera_plazo INTEGER NOT NULL DEFAULT 0,
  editado_por_organizador INTEGER NOT NULL DEFAULT 0,
  apuntado INTEGER NOT NULL DEFAULT 0,  -- se apuntó él mismo desde el enlace
  aviso_rechazado INTEGER NOT NULL DEFAULT 0,  -- el organizador rechazó su último aviso
  creado_en TEXT NOT NULL,
  eliminado_en TEXT
);
CREATE INDEX IF NOT EXISTS idx_participantes_bote ON participantes(bote_id);

CREATE TABLE IF NOT EXISTS auditoria (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  bote_id TEXT NOT NULL REFERENCES botes(id) ON DELETE CASCADE,
  participante_id TEXT,
  accion TEXT NOT NULL,
  detalle TEXT NOT NULL DEFAULT '',
  autor TEXT NOT NULL,
  creado_en TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_auditoria_bote ON auditoria(bote_id);

CREATE TABLE IF NOT EXISTS sesiones (
  token_hash TEXT PRIMARY KEY,
  bote_id TEXT NOT NULL REFERENCES botes(id) ON DELETE CASCADE,
  expira_en TEXT NOT NULL,
  creado_en TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS admin_sesiones (
  token_hash TEXT PRIMARY KEY,
  expira_en TEXT NOT NULL,
  creado_en TEXT NOT NULL
);
