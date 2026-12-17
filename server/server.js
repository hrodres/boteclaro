import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { openDb, sha256, newToken, hashPin, verifyPin } from './db.js';
import { seedDemo } from './seed.js';

const COOKIE = 'bc_sesion';
const COOKIE_ADMIN = 'bc_admin';
const MAX_BODY = 64 * 1024;
const PIN_MAX_INTENTOS = 5;
const PIN_BLOQUEO_MS = 15 * 60 * 1000;
const SESION_MS = 12 * 60 * 60 * 1000;
const MAX_PLAZO_MS = 30 * 24 * 60 * 60 * 1000;
const MAX_PARTICIPANTES = 50;
const MAX_APUNTAR_A_LA_VEZ = 10;
const ADMIN_MAX_INTENTOS = 5;
const ADMIN_BLOQUEO_MS = 15 * 60 * 1000;

const RATE_LIMITS = {
  crear: { max: 10, ventanaMs: 60 * 60 * 1000 },      // botes nuevos por IP y hora
  avisos: { max: 30, ventanaMs: 10 * 60 * 1000 },     // avisos de pago por IP y 10 min
  apuntarse: { max: 20, ventanaMs: 10 * 60 * 1000 },  // altas desde el enlace por IP y 10 min
  login: { max: 20, ventanaMs: 10 * 60 * 1000 },      // intentos de PIN/contraseña por IP y 10 min
};

const SEG_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'X-Frame-Options': 'DENY',
  'Content-Security-Policy': "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  'Cross-Origin-Opener-Policy': 'same-origin',
};

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
};

const nowIso = () => new Date().toISOString();

function send(res, status, payload, headers = {}) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...SEG_HEADERS,
    ...headers,
  });
  res.end(body);
}

function fail(res, status, code, extra = {}) {
  send(res, status, { error: code, ...extra });
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > MAX_BODY) {
        reject(Object.assign(new Error('grande'), { status: 413 }));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => {
      if (!chunks.length) return resolve({});
      try {
        const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8'));
        resolve(parsed && typeof parsed === 'object' ? parsed : {});
      } catch {
        reject(Object.assign(new Error('json'), { status: 400 }));
      }
    });
    req.on('error', reject);
  });
}

function parseCookies(req) {
  const out = {};
  for (const part of (req.headers.cookie || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0) {
      const raw = part.slice(i + 1).trim();
      try { out[part.slice(0, i).trim()] = decodeURIComponent(raw); }
      catch { out[part.slice(0, i).trim()] = raw; }
    }
  }
  return out;
}

function clientIp(req) {
  if (process.env.TRUST_PROXY === '1') {
    const xff = req.headers['x-forwarded-for'];
    if (typeof xff === 'string' && xff.trim()) return xff.split(',')[0].trim();
  }
  return req.socket.remoteAddress || 'desconocida';
}

function str(v, max) {
  if (typeof v !== 'string') return null;
  const s = v.trim();
  if (!s || s.length > max) return null;
  return s;
}

function optStr(v, max) {
  if (v === undefined || v === null) return '';
  if (typeof v !== 'string' || v.trim().length > max) return null;
  return v.trim();
}

function validEnlace(v) {
  if (!v) return true;
  try {
    const u = new URL(v);
    return u.protocol === 'https:' || u.protocol === 'http:';
  } catch {
    return false;
  }
}

function validPlazo(v) {
  if (typeof v !== 'string') return false;
  const t = Date.parse(v);
  return Number.isFinite(t) && t > 0;
}

function normNombre(s) {
  return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
}

function addAudit(db, boteId, participanteId, accion, detalle, autor, cuando = nowIso()) {
  db.prepare(
    'INSERT INTO auditoria (bote_id, participante_id, accion, detalle, autor, creado_en) VALUES (?,?,?,?,?,?)'
  ).run(boteId, participanteId, accion, detalle.slice(0, 500), autor, cuando);
}

function publicParticipante(p) {
  return {
    id: p.id,
    nombre: p.nombre,
    estado: p.estado,
    metodo: p.metodo,
    aviso_en: p.aviso_en,
    verificado_en: p.verificado_en,
    nota_publica: p.nota_publica ? p.nota : null,
    editado_por_organizador: !!p.editado_por_organizador,
    aviso_rechazado: !!p.aviso_rechazado,
    aviso_fuera_plazo: !!p.aviso_fuera_plazo,
    apuntado: !!p.apuntado,
  };
}

function counts(rows) {
  // total = personas que pagan (se excluyen las filas marcadas «No paga»)
  const c = { total: 0, no_pagan: 0, pendientes: 0, en_revision: 0, verificados: 0 };
  for (const p of rows) {
    if (p.estado === 'no_paga') { c.no_pagan++; continue; }
    c.total++;
    if (p.estado === 'pendiente') c.pendientes++;
    else if (p.estado === 'en_revision') c.en_revision++;
    else if (p.estado === 'verificado') c.verificados++;
  }
  c.faltan = c.pendientes;
  return c;
}

export function createApp({ db, publicDir, adminPassword = '', rateLimits = RATE_LIMITS, exemptIps = [] }) {
  const adminFails = { intentos: 0, hasta: 0 };
  const limites = rateLimits === false ? null : Object.fromEntries(
    Object.keys(RATE_LIMITS).map((k) => [k, { ...RATE_LIMITS[k], ...(rateLimits?.[k] || {}) }])
  );
  const hits = new Map();
  const exentas = new Set((exemptIps || []).map((x) => String(x).trim()).filter(Boolean));

  function tieneSesionAdmin(req) {
    if (!adminConfigured()) return false;
    const token = parseCookies(req)[COOKIE_ADMIN];
    if (!token) return false;
    const s = stmt.adminSesion.get(sha256(token));
    return !!(s && s.expira_en > nowIso());
  }

  function tieneSesionOrg(req) {
    const token = parseCookies(req)[COOKIE];
    if (!token) return false;
    const s = stmt.sesion.get(sha256(token));
    return !!(s && s.expira_en > nowIso());
  }

  function limitar(req, res, bucket) {
    if (!limites) return true;
    const cfg = limites[bucket];
    if (!cfg) return true;
    // El superadmin con sesión y el organizador con sesión válida no se limitan.
    if (tieneSesionAdmin(req) || tieneSesionOrg(req)) return true;
    if (exentas.size && exentas.has(clientIp(req))) return true;
    const key = bucket + ':' + clientIp(req);
    const now = Date.now();
    let e = hits.get(key);
    if (!e || e.reset <= now) { e = { count: 0, reset: now + cfg.ventanaMs }; hits.set(key, e); }
    e.count++;
    if (hits.size > 5000) {
      for (const [k, v] of hits) if (v.reset <= now) hits.delete(k);
    }
    if (e.count > cfg.max) {
      const secs = Math.max(1, Math.ceil((e.reset - now) / 1000));
      res.setHeader('Retry-After', String(secs));
      fail(res, 429, 'rate_limit', { reintentar_en: secs, mensaje: `Demasiadas peticiones. Prueba de nuevo en ${secs} s.` });
      return false;
    }
    return true;
  }
  const UNIDADES = ['persona', 'familia', 'pareja', 'grupo'];
  const unidadTxt = (bote) => ({ persona: 'persona', familia: 'familia', pareja: 'pareja', grupo: 'grupo' }[bote?.unidad] || 'persona');
  const unidadPlural = (bote) => ({ persona: 'personas', familia: 'familias', pareja: 'parejas', grupo: 'grupos' }[bote?.unidad] || 'personas');
  const estaTxt = (bote) => (bote?.unidad === 'grupo' ? 'Este' : 'Esta');
  const otraTxt = (bote) => (bote?.unidad === 'grupo' ? 'Otro' : 'Otra');
  const marcadaTxt = (bote) => (bote?.unidad === 'grupo' ? 'marcado' : 'marcada');

  const stmt = {
    boteByGrupo: db.prepare('SELECT * FROM botes WHERE token_grupo_hash = ? AND borrado_en IS NULL'),
    boteByOrg: db.prepare('SELECT * FROM botes WHERE token_org_hash = ? AND borrado_en IS NULL'),
    boteById: db.prepare('SELECT * FROM botes WHERE id = ? AND borrado_en IS NULL'),
    participantes: db.prepare(
      'SELECT * FROM participantes WHERE bote_id = ? AND eliminado_en IS NULL ORDER BY creado_en, rowid'
    ),
    participante: db.prepare(
      'SELECT * FROM participantes WHERE id = ? AND bote_id = ? AND eliminado_en IS NULL'
    ),
    sesion: db.prepare('SELECT * FROM sesiones WHERE token_hash = ?'),
    adminSesion: db.prepare('SELECT * FROM admin_sesiones WHERE token_hash = ?'),
    botesTodos: db.prepare('SELECT * FROM botes WHERE borrado_en IS NULL ORDER BY creado_en DESC'),
    audit: db.prepare(
      'SELECT id, participante_id, accion, detalle, autor, creado_en FROM auditoria WHERE bote_id = ? ORDER BY creado_en DESC, id DESC'
    ),
  };

  function loadOrg(req, res) {
    const cookies = parseCookies(req);
    const token = cookies[COOKIE];
    if (!token) { fail(res, 401, 'sesion'); return null; }
    const s = stmt.sesion.get(sha256(token));
    if (!s || s.expira_en <= nowIso()) { fail(res, 401, 'sesion'); return null; }
    const bote = stmt.boteById.get(s.bote_id);
    if (!bote) { fail(res, 401, 'sesion'); return null; }
    return { bote, sesion: s };
  }

  function adminConfigured() {
    return typeof adminPassword === 'string' && adminPassword.length >= 8;
  }

  function checkAdminPassword(pw) {
    if (typeof pw !== 'string') return false;
    const a = crypto.createHash('sha256').update(pw).digest();
    const b = crypto.createHash('sha256').update(adminPassword).digest();
    return crypto.timingSafeEqual(a, b);
  }

  function loadAdmin(req, res) {
    if (!adminConfigured()) { fail(res, 503, 'admin_no_configurado'); return false; }
    const token = parseCookies(req)[COOKIE_ADMIN];
    if (!token) { fail(res, 401, 'sesion'); return false; }
    const s = stmt.adminSesion.get(sha256(token));
    if (!s || s.expira_en <= nowIso()) { fail(res, 401, 'sesion'); return false; }
    return true;
  }

  function adminBoteSummary(bote) {
    const rows = stmt.participantes.all(bote.id);
    return {
      id: bote.id,
      titulo: bote.titulo,
      cuota_centavos: bote.cuota_centavos,
      plazo: bote.plazo,
      creado_en: bote.creado_en,
      cerrado_en: bote.cerrado_en || null,
      es_demo: !!bote.es_demo,
      token_grupo: bote.token_grupo,
      counts: counts(rows),
    };
  }

  function orgPayload(bote) {
    const rows = stmt.participantes.all(bote.id);
    const c = counts(rows);
    let verificado = 0, enRevision = 0, pendiente = 0;
    for (const p of rows) {
      if (p.estado === 'no_paga') continue;
      const importe = p.importe_centavos ?? bote.cuota_centavos;
      if (p.estado === 'verificado') verificado += importe;
      else if (p.estado === 'en_revision') enRevision += importe;
      else pendiente += bote.cuota_centavos;
    }
    return {
      bote: {
        id: bote.id,
        titulo: bote.titulo,
        descripcion: bote.descripcion,
        cuota_centavos: bote.cuota_centavos,
        plazo: bote.plazo,
        bizum: bote.bizum,
        enlace_pago: bote.enlace_pago,
        iban: bote.iban,
        metodos: bote.metodos,
        organizador: bote.organizador,
        concepto: bote.concepto,
        unidad: bote.unidad,
        creado_en: bote.creado_en,
        cerrado_en: bote.cerrado_en || null,
        token_grupo: bote.token_grupo,
        es_demo: !!bote.es_demo,
        cuota_bloqueada: rows.some((p) => (p.estado !== 'pendiente' && p.estado !== 'no_paga') || p.aviso_en || p.importe_centavos != null),
      },
      counts: c,
      dinero: {
        verificado_centavos: verificado,
        en_revision_centavos: enRevision,
        pendiente_centavos: pendiente,
        total_centavos: verificado + enRevision + pendiente,
        objetivo_centavos: c.total * bote.cuota_centavos,
      },
      participantes: rows.map((p) => ({
        ...publicParticipante(p),
        nota_privada: p.nota_publica ? null : p.nota,
        nota_es_publica: !!p.nota_publica,
        importe_centavos: p.importe_centavos,
        creado_en: p.creado_en,
      })),
      auditoria: stmt.audit.all(bote.id),
    };
  }

  function validPin(v) {
    return typeof v === 'string' && /^\d{6,12}$/.test(v);
  }

  const METODOS_PAGO = ['bizum', 'efectivo', 'transferencia', 'enlace'];

  function normMetodos(v) {
    if (Array.isArray(v)) {
      if (!v.every((x) => typeof x === 'string')) return null;
      return [...new Set(v)].filter((x) => METODOS_PAGO.includes(x));
    }
    if (typeof v === 'string') return [...new Set(v.split(',').map((x) => x.trim()).filter(Boolean))].filter((x) => METODOS_PAGO.includes(x));
    return null;
  }

  function normIban(v) {
    return String(v || '').replace(/\s+/g, '').toUpperCase();
  }

  function validIban(v) {
    const x = normIban(v);
    return /^[A-Z]{2}\d{2}[A-Z0-9]{10,30}$/.test(x) && x.length <= 34;
  }

  function erroresMetodos(metodos, bizum, iban, enlace) {
    const errs = [];
    const m = normMetodos(metodos) || [];
    if (!m.length) errs.push('metodos');
    if (m.includes('bizum') && !String(bizum || '').trim()) errs.push('bizum');
    if (m.includes('transferencia') && !String(iban || '').trim()) errs.push('iban');
    if (m.includes('enlace') && !String(enlace || '').trim()) errs.push('enlace_pago');
    return errs;
  }

  function normalizeBoteInput(body, { requireAll }) {
    const out = {};
    const errores = [];
    if (requireAll || body.titulo !== undefined) {
      const t = str(body.titulo, 80);
      if (!t) errores.push('titulo'); else out.titulo = t;
    }
    if (requireAll || body.descripcion !== undefined) {
      const d = optStr(body.descripcion ?? '', 500);
      if (d === null) errores.push('descripcion'); else out.descripcion = d;
    }
    if (requireAll || body.cuota_centavos !== undefined) {
      const c = Number(body.cuota_centavos);
      if (!Number.isInteger(c) || c < 100 || c > 10_000_000) errores.push('cuota_centavos'); else out.cuota_centavos = c;
    }
    if (requireAll || body.plazo !== undefined) {
      if (!validPlazo(body.plazo)) errores.push('plazo'); else out.plazo = new Date(body.plazo).toISOString();
    }
    if (requireAll || body.bizum !== undefined) {
      const b = optStr(body.bizum ?? '', 30);
      if (b === null || !/^[0-9 +.-]*$/.test(b)) errores.push('bizum'); else out.bizum = b;
    }
    if (requireAll || body.enlace_pago !== undefined) {
      const e = optStr(body.enlace_pago ?? '', 500);
      if (e === null || !validEnlace(e)) errores.push('enlace_pago'); else out.enlace_pago = e;
    }
    if (requireAll || body.iban !== undefined) {
      const i = optStr(body.iban ?? '', 40);
      if (i === null || (i && !validIban(i))) errores.push('iban'); else out.iban = normIban(i);
    }
    if (requireAll || body.metodos !== undefined) {
      const m = normMetodos(body.metodos === undefined ? [] : body.metodos);
      if (m === null) errores.push('metodos'); else out.metodos = m.join(',');
    }
    if (requireAll || body.organizador !== undefined) {
      const o = optStr(body.organizador ?? '', 60);
      if (o === null) errores.push('organizador'); else out.organizador = o;
    }
    if (requireAll || body.concepto !== undefined) {
      const c = optStr(body.concepto ?? '', 80);
      if (c === null) errores.push('concepto'); else out.concepto = c;
    }
    if (requireAll || body.unidad !== undefined) {
      const u = body.unidad === undefined ? 'persona' : body.unidad;
      if (!UNIDADES.includes(u)) errores.push('unidad'); else out.unidad = u;
    }
    if (requireAll || body.pin !== undefined) {
      if (!validPin(body.pin)) errores.push('pin'); else out.pin = body.pin;
    }
    return { out, errores };
  }

  function createBote(input, { demo = false } = {}) {
    const id = newToken();
    const tokenGrupo = newToken();
    const tokenOrg = newToken();
    const { hash, salt } = hashPin(input.pin);
    db.prepare(
      `INSERT INTO botes (id, titulo, descripcion, cuota_centavos, plazo, bizum, enlace_pago, iban, metodos, organizador, concepto, unidad,
        token_grupo, token_grupo_hash, token_org_hash, pin_hash, pin_salt, creado_en)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`
    ).run(
      id, input.titulo, input.descripcion, input.cuota_centavos, input.plazo,
      input.bizum, input.enlace_pago, input.iban ?? '', input.metodos ?? '',
      input.organizador ?? '', input.concepto ?? '', input.unidad ?? 'persona',
      tokenGrupo, sha256(tokenGrupo), sha256(tokenOrg), hash, salt, nowIso()
    );
    addAudit(db, id, null, 'bote_creado', demo ? 'Bote de demostración' : 'Bote creado', 'organizador');
    return { id, tokenGrupo, tokenOrg, bote: stmt.boteById.get(id) };
  }

  function addParticipantes(boteId, nombres) {
    const existing = new Set(stmt.participantes.all(boteId).map((p) => normNombre(p.nombre)));
    const added = [];
    const skipped = [];
    for (const raw of nombres) {
      const nombre = str(raw, 60);
      if (!nombre) continue;
      const key = normNombre(nombre);
      if (existing.has(key)) { skipped.push(nombre); continue; }
      existing.add(key);
      const id = newToken();
      db.prepare(
        'INSERT INTO participantes (id, bote_id, nombre, estado, creado_en) VALUES (?,?,?,?,?)'
      ).run(id, boteId, nombre, 'pendiente', nowIso());
      addAudit(db, boteId, id, 'participante_anadido', `Alta de ${nombre}`, 'organizador');
      added.push(stmt.participante.get(id, boteId));
    }
    return { added, skipped };
  }

  async function handle(req, res) {
    const url = new URL(req.url, 'http://localhost');
    const pathname = url.pathname;
    const method = req.method || 'GET';

    if (pathname === '/api/salud' && method === 'GET') {
      return send(res, 200, { ok: true, servicio: 'boteclaro' });
    }

    if (pathname === '/api/demo' && method === 'GET') {
      const d = db.prepare('SELECT token_grupo, titulo FROM botes WHERE es_demo = 1 AND borrado_en IS NULL LIMIT 1').get();
      if (!d || !d.token_grupo) return fail(res, 404, 'no_encontrado');
      return send(res, 200, { token_grupo: d.token_grupo, titulo: d.titulo });
    }

    // ---- Crear bote ----
    if (pathname === '/api/botes' && method === 'POST') {
      if (!limitar(req, res, 'crear')) return;
      const body = await readBody(req);
      const { out, errores } = normalizeBoteInput(body, { requireAll: true });
      for (const c of erroresMetodos(out.metodos, out.bizum, out.iban, out.enlace_pago)) {
        if (!errores.includes(c)) errores.push(c);
      }
      if (errores.length) return fail(res, 400, 'validacion', { campos: errores });
      if (Date.parse(out.plazo) <= Date.now()) return fail(res, 400, 'validacion', { campos: ['plazo'] });
      if (Date.parse(out.plazo) > Date.now() + MAX_PLAZO_MS) return fail(res, 400, 'validacion', { campos: ['plazo'], mensaje: 'El plazo máximo es de 30 días.' });
      const b = createBote(out);
      let participantes = [];
      if (Array.isArray(body.participantes)) {
        participantes = body.participantes.slice(0, 200);
        addParticipantes(b.id, participantes);
      }
      return send(res, 201, {
        token_grupo: b.tokenGrupo,
        token_organizador: b.tokenOrg,
      });
    }

    // ---- Vista pública ----
    let m = pathname.match(/^\/api\/bote\/([A-Za-z0-9_-]{10,64})$/);
    if (m && method === 'GET') {
      const bote = stmt.boteByGrupo.get(sha256(m[1]));
      if (!bote) return fail(res, 404, 'no_encontrado');
      const rows = stmt.participantes.all(bote.id);
      return send(res, 200, {
        titulo: bote.titulo,
        descripcion: bote.descripcion,
        cuota_centavos: bote.cuota_centavos,
        plazo: bote.plazo,
        bizum: bote.bizum,
        enlace_pago: bote.enlace_pago,
        iban: bote.iban,
        metodos: bote.metodos,
        organizador: bote.organizador,
        concepto: bote.concepto,
        unidad: bote.unidad,
        cerrado_en: bote.cerrado_en || null,
        counts: counts(rows),
        participantes: rows.map(publicParticipante),
        ahora: nowIso(),
      });
    }

    // ---- Aviso de pago (participante) ----
    m = pathname.match(/^\/api\/bote\/([A-Za-z0-9_-]{10,64})\/avisos$/);
    if (m && method === 'POST') {
      if (!limitar(req, res, 'avisos')) return;
      const bote = stmt.boteByGrupo.get(sha256(m[1]));
      if (!bote) return fail(res, 404, 'no_encontrado');
      if (bote.cerrado_en) return fail(res, 409, 'cerrado', { mensaje: 'El bote está cerrado. El organizador ya no acepta más avisos.' });
      const body = await readBody(req);
      const pid = str(body.participante_id, 64);
      const aceptados = String(bote.metodos || '').split(',').filter(Boolean);
      const metodo = typeof body.metodo === 'string' && aceptados.includes(body.metodo) ? body.metodo : null;
      if (!pid || !metodo) return fail(res, 400, 'validacion', { campos: ['metodo'] });
      const nota = body.nota === undefined || body.nota === null ? null : optStr(body.nota, 300);
      if (body.nota !== undefined && body.nota !== null && nota === null) return fail(res, 400, 'validacion');
      const notaPublica = body.nota_publica ? 1 : 0;

      const p = stmt.participante.get(pid, bote.id);
      if (!p) return fail(res, 404, 'no_encontrado');
      if (p.estado === 'no_paga') {
        return fail(res, 409, 'estado_invalido', { mensaje: `${estaTxt(bote)} ${unidadTxt(bote)} está ${marcadaTxt(bote)} como «No paga» en este bote.` });
      }
      if (p.estado !== 'pendiente') {
        return fail(res, 409, 'ya_avisado', {
          mensaje: `${otraTxt(bote)} ${unidadTxt(bote)} ya avisó de este pago. El organizador lo está revisando.`,
        });
      }
      const ts = nowIso();
      const fuera = ts > bote.plazo ? 1 : 0;
      const r = db.prepare(
        `UPDATE participantes SET estado='en_revision', metodo=?, nota=?, nota_publica=?, aviso_en=?,
           importe_centavos=?, aviso_fuera_plazo=?, editado_por_organizador=0, aviso_rechazado=0
         WHERE id=? AND bote_id=? AND estado='pendiente' AND eliminado_en IS NULL`
      ).run(metodo, nota, notaPublica, ts, bote.cuota_centavos, fuera, pid, bote.id);
      if (r.changes !== 1) {
        return fail(res, 409, 'ya_avisado', {
          mensaje: `${otraTxt(bote)} ${unidadTxt(bote)} ya avisó de este pago. El organizador lo está revisando.`,
        });
      }
      addAudit(db, bote.id, pid, 'aviso_pago', `${p.nombre} avisa: ${metodo}${fuera ? ' (fuera de plazo)' : ''}`, 'participante', ts);
      return send(res, 200, { ok: true, estado: 'en_revision', aviso_en: ts });
    }

    // ---- Declaración «No paga» (participante) ----
    m = pathname.match(/^\/api\/bote\/([A-Za-z0-9_-]{10,64})\/no-paga$/);
    if (m && method === 'POST') {
      if (!limitar(req, res, 'avisos')) return;
      const bote = stmt.boteByGrupo.get(sha256(m[1]));
      if (!bote) return fail(res, 404, 'no_encontrado');
      if (bote.cerrado_en) return fail(res, 409, 'cerrado', { mensaje: 'El bote está cerrado. El organizador ya no acepta más cambios.' });
      const body = await readBody(req);
      const pid = str(body.participante_id, 64);
      if (!pid) return fail(res, 400, 'validacion');
      // La nota es opcional: sirve para explicar por qué no paga.
      const notaRaw = body.nota === undefined || body.nota === null ? null : optStr(body.nota, 300);
      if (body.nota !== undefined && body.nota !== null && notaRaw === null) return fail(res, 400, 'validacion', { campos: ['nota'] });
      const p = stmt.participante.get(pid, bote.id);
      if (!p) return fail(res, 404, 'no_encontrado');
      if (p.estado !== 'pendiente') {
        return fail(res, 409, 'estado_invalido', {
          mensaje: p.estado === 'no_paga'
            ? `${estaTxt(bote)} ${unidadTxt(bote)} ya está ${marcadaTxt(bote)} como «No paga».`
            : `${estaTxt(bote)} ${unidadTxt(bote)} ya tiene un pago avisado o verificado.`,
        });
      }
      const notaFinal = body.nota === undefined ? p.nota : notaRaw;
      const notaPublicaFinal = body.nota_publica === undefined ? (p.nota_publica ? 1 : 0) : (body.nota_publica ? 1 : 0);
      const ts = nowIso();
      const r = db.prepare(
        `UPDATE participantes SET estado='no_paga', metodo=NULL, aviso_en=NULL, verificado_en=NULL,
           importe_centavos=NULL, aviso_fuera_plazo=0, editado_por_organizador=0, aviso_rechazado=0, nota=?, nota_publica=?
         WHERE id=? AND bote_id=? AND estado='pendiente' AND eliminado_en IS NULL`
      ).run(notaFinal, notaPublicaFinal, pid, bote.id);
      if (r.changes !== 1) {
        return fail(res, 409, 'estado_invalido', { mensaje: 'La fila ya no está pendiente. Actualiza la lista.' });
      }
      addAudit(db, bote.id, pid, 'no_paga_declarado', `${p.nombre} indica que no paga${notaFinal ? `: ${notaFinal}` : ''}`, 'participante', ts);
      return send(res, 200, { ok: true, estado: 'no_paga' });
    }

    // ---- Autoapuntado (participante) ----
    m = pathname.match(/^\/api\/bote\/([A-Za-z0-9_-]{10,64})\/apuntarse$/);
    if (m && method === 'POST') {
      if (!limitar(req, res, 'apuntarse')) return;
      const bote = stmt.boteByGrupo.get(sha256(m[1]));
      if (!bote) return fail(res, 404, 'no_encontrado');
      if (bote.cerrado_en) return fail(res, 409, 'cerrado', { mensaje: 'El bote está cerrado. El organizador ya no acepta nuevas personas.' });
      const body = await readBody(req);
      // Acepta { nombres: [...] } (varios) y el antiguo { nombre: '...' }.
      let entrantes;
      if (body.nombres !== undefined) {
        if (!Array.isArray(body.nombres) || body.nombres.length === 0 || body.nombres.length > MAX_APUNTAR_A_LA_VEZ) {
          return fail(res, 400, 'validacion');
        }
        entrantes = body.nombres;
      } else {
        entrantes = [body.nombre];
      }
      const nombres = entrantes.map((n) => str(n, 60));
      if (nombres.some((n) => !n)) return fail(res, 400, 'validacion');

      const rows = stmt.participantes.all(bote.id);
      if (rows.length >= MAX_PARTICIPANTES) {
        return fail(res, 409, 'lleno', { mensaje: `La lista está llena (50 ${unidadPlural(bote)} como máximo).` });
      }
      const existentes = new Set(rows.map((p) => normNombre(p.nombre)));
      const ts = nowIso();
      const creados = [];
      const omitidos = [];
      for (const nombre of nombres) {
        const key = normNombre(nombre);
        if (existentes.has(key)) { omitidos.push({ nombre, motivo: 'ya_existe' }); continue; }
        if (rows.length + creados.length >= MAX_PARTICIPANTES) { omitidos.push({ nombre, motivo: 'lleno' }); continue; }
        const id = newToken();
        db.prepare(
          'INSERT INTO participantes (id, bote_id, nombre, estado, apuntado, creado_en) VALUES (?,?,?,?,?,?)'
        ).run(id, bote.id, nombre, 'pendiente', 1, ts);
        addAudit(db, bote.id, id, 'participante_apuntado', `${nombre} se ha apuntado desde el enlace`, 'participante', ts);
        existentes.add(key);
        creados.push(stmt.participante.get(id, bote.id));
      }
      if (creados.length === 0) {
        if (omitidos.some((o) => o.motivo === 'lleno')) {
          return fail(res, 409, 'lleno', { mensaje: `La lista está llena (50 ${unidadPlural(bote)} como máximo).` });
        }
        return fail(res, 409, 'ya_existe', {
          mensaje: nombres.length === 1
            ? 'Ya hay alguien con ese nombre en la lista. Búscalo y usa su fila.'
            : 'Esos nombres ya están en la lista. Búscalos y usa su fila.',
          omitidos,
        });
      }
      const publicos = creados.map(publicParticipante);
      const payload = { ok: true, participantes: publicos, omitidos };
      if (publicos.length === 1) payload.participante = publicos[0];
      return send(res, 201, payload);
    }

    // ---- Login organizador ----
    if (pathname === '/api/org/sesion' && method === 'POST') {
      if (!limitar(req, res, 'login')) return;
      const body = await readBody(req);
      const tok = typeof body.token === 'string' ? body.token : '';
      // Vale el enlace de organizador (?o=) o el del grupo (?b=): el PIN es la credencial.
      const bote = tok.length >= 10 ? (stmt.boteByOrg.get(sha256(tok)) || stmt.boteByGrupo.get(sha256(tok))) : null;
      if (!bote) return fail(res, 401, 'credenciales');
      const ts = nowIso();
      if (bote.pin_bloqueado_hasta && bote.pin_bloqueado_hasta > ts) {
        const restante = Math.ceil((Date.parse(bote.pin_bloqueado_hasta) - Date.parse(ts)) / 60000);
        return fail(res, 429, 'bloqueado', { minutos: restante });
      }
      // En login aceptamos también PIN antiguos de 4-5 cifras ya guardados; los nuevos exigen 6-12.
      const pinFormatoLogin = typeof body.pin === 'string' && /^\d{4,12}$/.test(body.pin);
      const ok = pinFormatoLogin && verifyPin(body.pin, bote.pin_hash, bote.pin_salt);
      if (!ok) {
        let intentos = bote.pin_intentos + 1;
        let bloqueado = null;
        if (intentos >= PIN_MAX_INTENTOS) {
          intentos = PIN_MAX_INTENTOS;
          bloqueado = new Date(Date.now() + PIN_BLOQUEO_MS).toISOString();
        }
        db.prepare('UPDATE botes SET pin_intentos=?, pin_bloqueado_hasta=? WHERE id=?').run(intentos, bloqueado, bote.id);
        return fail(res, 401, 'credenciales', bloqueado ? { minutos: PIN_BLOQUEO_MS / 60000 } : { intentos_restantes: PIN_MAX_INTENTOS - intentos });
      }
      db.prepare('UPDATE botes SET pin_intentos=0, pin_bloqueado_hasta=NULL WHERE id=?').run(bote.id);
      const token = newToken() + newToken();
      const expira = new Date(Date.now() + SESION_MS).toISOString();
      db.prepare('INSERT INTO sesiones (token_hash, bote_id, expira_en, creado_en) VALUES (?,?,?,?)')
        .run(sha256(token), bote.id, expira, ts);
      db.prepare('DELETE FROM sesiones WHERE expira_en <= ?').run(ts);
      const secure = process.env.COOKIE_SECURE === '1' ? '; Secure' : '';
      return send(res, 200, { ok: true }, {
        'Set-Cookie': `${COOKIE}=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${SESION_MS / 1000}${secure}`,
      });
    }

    if (pathname === '/api/org/salir' && method === 'POST') {
      const c = parseCookies(req)[COOKIE];
      if (c) db.prepare('DELETE FROM sesiones WHERE token_hash = ?').run(sha256(c));
      return send(res, 200, { ok: true }, { 'Set-Cookie': `${COOKIE}=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0` });
    }

    // ---- Admin ----
    if (pathname === '/api/admin/sesion' && method === 'POST') {
      if (!adminConfigured()) return fail(res, 503, 'admin_no_configurado');
      if (!limitar(req, res, 'login')) return;
      const now = Date.now();
      if (adminFails.hasta > now) {
        return fail(res, 429, 'bloqueado', { minutos: Math.ceil((adminFails.hasta - now) / 60000) });
      }
      const body = await readBody(req);
      if (!checkAdminPassword(body.password)) {
        adminFails.intentos++;
        if (adminFails.intentos >= ADMIN_MAX_INTENTOS) {
          adminFails.intentos = 0;
          adminFails.hasta = now + ADMIN_BLOQUEO_MS;
          return fail(res, 401, 'credenciales', { minutos: ADMIN_BLOQUEO_MS / 60000 });
        }
        return fail(res, 401, 'credenciales', { intentos_restantes: ADMIN_MAX_INTENTOS - adminFails.intentos });
      }
      adminFails.intentos = 0;
      adminFails.hasta = 0;
      const token = newToken() + newToken();
      const ts = nowIso();
      const expira = new Date(Date.now() + SESION_MS).toISOString();
      db.prepare('INSERT INTO admin_sesiones (token_hash, expira_en, creado_en) VALUES (?,?,?)').run(sha256(token), expira, ts);
      db.prepare('DELETE FROM admin_sesiones WHERE expira_en <= ?').run(ts);
      const secure = process.env.COOKIE_SECURE === '1' ? '; Secure' : '';
      return send(res, 200, { ok: true }, {
        'Set-Cookie': `${COOKIE_ADMIN}=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${SESION_MS / 1000}${secure}`,
      });
    }

    if (pathname === '/api/admin/salir' && method === 'POST') {
      const c = parseCookies(req)[COOKIE_ADMIN];
      if (c) db.prepare('DELETE FROM admin_sesiones WHERE token_hash = ?').run(sha256(c));
      return send(res, 200, { ok: true }, { 'Set-Cookie': `${COOKIE_ADMIN}=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0` });
    }

    if (pathname.startsWith('/api/admin/')) {
      if (!loadAdmin(req, res)) return;

      if (pathname === '/api/admin/botes' && method === 'GET') {
        return send(res, 200, { botes: stmt.botesTodos.all().map(adminBoteSummary), ahora: nowIso() });
      }

      m = pathname.match(/^\/api\/admin\/botes\/([A-Za-z0-9_-]{6,64})$/);
      if (m && method === 'DELETE') {
        const bote = stmt.boteById.get(m[1]);
        if (!bote) return fail(res, 404, 'no_encontrado');
        db.prepare('DELETE FROM botes WHERE id = ?').run(bote.id);
        return send(res, 200, { ok: true });
      }

      m = pathname.match(/^\/api\/admin\/botes\/([A-Za-z0-9_-]{6,64})\/(regenerar-enlace|reset-pin|sesion-organizador)$/);
      if (m && method === 'POST') {
        const bote = stmt.boteById.get(m[1]);
        if (!bote) return fail(res, 404, 'no_encontrado');
        if (m[2] === 'sesion-organizador') {
          const token = newToken() + newToken();
          const ts = nowIso();
          const expira = new Date(Date.now() + SESION_MS).toISOString();
          db.prepare('INSERT INTO sesiones (token_hash, bote_id, expira_en, creado_en) VALUES (?,?,?,?)')
            .run(sha256(token), bote.id, expira, ts);
          db.prepare('DELETE FROM sesiones WHERE expira_en <= ?').run(ts);
          addAudit(db, bote.id, null, 'admin_sesion_organizador', 'Admin ha abierto el centro de control como organizador', 'admin');
          const sec = process.env.COOKIE_SECURE === '1' ? '; Secure' : '';
          return send(res, 200, { ok: true }, {
            'Set-Cookie': `${COOKIE}=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${SESION_MS / 1000}${sec}`,
          });
        }
        if (m[2] === 'regenerar-enlace') {
          const tokenOrg = newToken();
          db.prepare('UPDATE botes SET token_org_hash = ? WHERE id = ?').run(sha256(tokenOrg), bote.id);
          db.prepare('DELETE FROM sesiones WHERE bote_id = ?').run(bote.id);
          addAudit(db, bote.id, null, 'admin_enlace_regenerado', 'Enlace de organizador regenerado por admin', 'admin');
          return send(res, 200, { token_organizador: tokenOrg });
        }
        const pin = String(crypto.randomInt(0, 1000000)).padStart(6, '0');
        const { hash, salt } = hashPin(pin);
        db.prepare('UPDATE botes SET pin_hash = ?, pin_salt = ?, pin_intentos = 0, pin_bloqueado_hasta = NULL WHERE id = ?')
          .run(hash, salt, bote.id);
        db.prepare('DELETE FROM sesiones WHERE bote_id = ?').run(bote.id);
        addAudit(db, bote.id, null, 'admin_pin_reseteado', 'PIN de organizador reseteado por admin', 'admin');
        return send(res, 200, { pin });
      }
    }

    // ---- Endpoints de organizador (cookie de sesión) ----
    if (pathname.startsWith('/api/org/')) {
      const org = loadOrg(req, res);
      if (!org) return;
      const { bote } = org;

      if (pathname === '/api/org/bote' && method === 'GET') {
        return send(res, 200, { ...orgPayload(bote), ahora: nowIso() });
      }

      if (pathname === '/api/org/bote/finalizar' && method === 'POST') {
        if (bote.cerrado_en) return fail(res, 409, 'ya_cerrado', { mensaje: 'El bote ya está cerrado.' });
        const ts = nowIso();
        db.prepare('UPDATE botes SET cerrado_en=? WHERE id=?').run(ts, bote.id);
        addAudit(db, bote.id, null, 'bote_finalizado', 'El organizador finaliza el bote', 'organizador', ts);
        return send(res, 200, { ...orgPayload(stmt.boteById.get(bote.id)), ahora: nowIso() });
      }

      if (pathname === '/api/org/bote/reabrir' && method === 'POST') {
        if (!bote.cerrado_en) return fail(res, 409, 'abierto', { mensaje: 'El bote no está cerrado.' });
        const ts = nowIso();
        db.prepare('UPDATE botes SET cerrado_en=NULL WHERE id=?').run(bote.id);
        addAudit(db, bote.id, null, 'bote_reabierto', 'El organizador reabre el bote', 'organizador', ts);
        return send(res, 200, { ...orgPayload(stmt.boteById.get(bote.id)), ahora: nowIso() });
      }

      if (pathname === '/api/org/bote' && method === 'PATCH') {
        const body = await readBody(req);
        const { out, errores } = normalizeBoteInput(body, { requireAll: false });
        if (errores.length) return fail(res, 400, 'validacion', { campos: errores });
        if (out.plazo !== undefined && Date.parse(out.plazo) <= Date.now()) {
          return fail(res, 400, 'validacion', { campos: ['plazo'], mensaje: 'El plazo debe ser futuro.' });
        }
        if (out.plazo !== undefined && Date.parse(out.plazo) > Date.now() + MAX_PLAZO_MS) {
          return fail(res, 400, 'validacion', { campos: ['plazo'], mensaje: 'El plazo máximo es de 30 días.' });
        }
        if (out.cuota_centavos !== undefined && out.cuota_centavos !== bote.cuota_centavos) {
          const conPagos = stmt.participantes.all(bote.id).some((p) => (p.estado !== 'pendiente' && p.estado !== 'no_paga') || p.aviso_en || p.importe_centavos != null);
          if (conPagos) {
            return fail(res, 409, 'cuota_bloqueada', {
              campos: ['cuota_centavos'],
              mensaje: 'La cuota ya no se puede cambiar: hay pagos registrados. Si necesitas otra cuota, crea un bote nuevo.',
            });
          }
        }
        const sets = [];
        const vals = [];
        const cambios = [];
        const mMetodos = out.metodos !== undefined ? out.metodos : bote.metodos;
        const mBizum = out.bizum !== undefined ? out.bizum : bote.bizum;
        const mIban = out.iban !== undefined ? out.iban : bote.iban;
        const mEnlace = out.enlace_pago !== undefined ? out.enlace_pago : bote.enlace_pago;
        const errsMet = erroresMetodos(mMetodos, mBizum, mIban, mEnlace);
        if (errsMet.length) return fail(res, 400, 'validacion', { campos: errsMet });
        for (const k of ['titulo', 'descripcion', 'cuota_centavos', 'plazo', 'bizum', 'enlace_pago', 'iban', 'metodos', 'organizador', 'concepto', 'unidad']) {
          if (out[k] !== undefined) {
            sets.push(`${k} = ?`);
            vals.push(out[k]);
            if (String(out[k]) !== String(bote[k])) cambios.push(k);
          }
        }
        if (out.pin !== undefined) {
          const { hash, salt } = hashPin(out.pin);
          sets.push('pin_hash = ?', 'pin_salt = ?', 'pin_intentos = 0', 'pin_bloqueado_hasta = NULL');
          vals.push(hash, salt);
          cambios.push('pin');
        }
        if (sets.length) {
          vals.push(bote.id);
          db.prepare(`UPDATE botes SET ${sets.join(', ')} WHERE id = ?`).run(...vals);
          addAudit(db, bote.id, null, 'bote_editado', `Campos: ${cambios.join(', ') || 'sin cambios'}`, 'organizador');
        }
        return send(res, 200, orgPayload(stmt.boteById.get(bote.id)));
      }

      if (pathname === '/api/org/bote' && method === 'DELETE') {
        const body = await readBody(req).catch(() => ({}));
        db.prepare('DELETE FROM botes WHERE id = ?').run(bote.id);
        return send(res, 200, { ok: true }, { 'Set-Cookie': `${COOKIE}=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0` });
      }

      if (pathname === '/api/org/participantes' && method === 'POST') {
        const body = await readBody(req);
        let nombres = [];
        if (Array.isArray(body.nombres)) nombres = body.nombres;
        else if (typeof body.nombres === 'string') nombres = body.nombres.split(/\r?\n/);
        if (typeof body.nombre === 'string') nombres.push(body.nombre);
        nombres = nombres.slice(0, 200).map((n) => (typeof n === 'string' ? n.trim() : ''));
        if (!nombres.some(Boolean)) return fail(res, 400, 'validacion');
        const r = addParticipantes(bote.id, nombres);
        return send(res, 201, { added: r.added.length, skipped: r.skipped, ...orgPayload(stmt.boteById.get(bote.id)) });
      }

      m = pathname.match(/^\/api\/org\/participantes\/([A-Za-z0-9_-]{6,64})$/);
      if (m && method === 'PATCH') {
        const p = stmt.participante.get(m[1], bote.id);
        if (!p) return fail(res, 404, 'no_encontrado');
        const body = await readBody(req);
        const errs = [];
        const sets = [];
        const vals = [];
        const cambios = [];

        let nuevo = { ...p };
        if (body.nombre !== undefined) {
          const nombre = str(body.nombre, 60);
          if (!nombre) errs.push('nombre');
          else {
            const key = normNombre(nombre);
            const repetido = stmt.participantes.all(bote.id).some((x) => x.id !== p.id && normNombre(x.nombre) === key);
            if (repetido) {
              return fail(res, 409, 'ya_existe', {
                mensaje: 'Ya hay alguien con ese nombre en la lista. Elige otro o usa su fila.',
              });
            }
            nuevo.nombre = nombre;
          }
        }
        if (body.estado !== undefined) {
          if (!['pendiente', 'en_revision', 'verificado', 'no_paga'].includes(body.estado)) errs.push('estado');
          else nuevo.estado = body.estado;
        }
        if (body.metodo !== undefined) {
          if (body.metodo !== null && !['bizum', 'efectivo', 'transferencia', 'enlace', 'otro'].includes(body.metodo)) errs.push('metodo');
          else nuevo.metodo = body.metodo;
        }
        nuevo.aviso_rechazado = 0;
        if (body.aviso_en !== undefined) {
          if (body.aviso_en === null || body.aviso_en === '') nuevo.aviso_en = null;
          else if (!validPlazo(body.aviso_en)) errs.push('aviso_en');
          else nuevo.aviso_en = new Date(body.aviso_en).toISOString();
        }
        if (body.nota !== undefined) {
          if (body.nota === null || body.nota === '') nuevo.nota = null;
          else {
            const n = optStr(body.nota, 300);
            if (n === null) errs.push('nota'); else nuevo.nota = n;
          }
        }
        if (body.nota_publica !== undefined) nuevo.nota_publica = body.nota_publica ? 1 : 0;
        if (errs.length) return fail(res, 400, 'validacion', { campos: errs });

        const ts = nowIso();
        if (nuevo.estado !== p.estado) cambios.push(`estado ${p.estado}→${nuevo.estado}`);
        if (nuevo.nombre !== p.nombre) cambios.push('nombre');
        if (nuevo.metodo !== p.metodo) cambios.push('metodo');
        if (nuevo.aviso_en !== p.aviso_en) cambios.push('aviso_en');
        if ((nuevo.nota || null) !== (p.nota || null)) cambios.push('nota');
        if (nuevo.nota_publica !== p.nota_publica) cambios.push('visibilidad_nota');

        // Reglas de estado
        if (nuevo.estado === 'pendiente' || nuevo.estado === 'no_paga') {
          nuevo.aviso_en = null;
          nuevo.verificado_en = null;
          nuevo.metodo = null;
          nuevo.importe_centavos = null;
          nuevo.aviso_fuera_plazo = 0;
        } else {
          if (nuevo.estado === 'verificado' && !p.verificado_en) nuevo.verificado_en = ts;
          if (nuevo.estado !== 'verificado') nuevo.verificado_en = null;
          if (!nuevo.aviso_en) nuevo.aviso_en = ts;
          if (nuevo.importe_centavos == null) nuevo.importe_centavos = bote.cuota_centavos;
          nuevo.aviso_fuera_plazo = nuevo.aviso_en > bote.plazo ? 1 : 0;
        }
        nuevo.editado_por_organizador = 1;
        db.prepare(
          `UPDATE participantes SET nombre=?, estado=?, metodo=?, nota=?, nota_publica=?, aviso_en=?,
             verificado_en=?, importe_centavos=?, aviso_fuera_plazo=?, editado_por_organizador=?, aviso_rechazado=?
           WHERE id=? AND bote_id=?`
        ).run(
          nuevo.nombre, nuevo.estado, nuevo.metodo, nuevo.nota, nuevo.nota_publica ? 1 : 0,
          nuevo.aviso_en, nuevo.verificado_en, nuevo.importe_centavos, nuevo.aviso_fuera_plazo, 1, 0,
          p.id, bote.id
        );
        addAudit(db, bote.id, p.id, 'participante_editado', `${p.nombre}: ${cambios.join(', ') || 'sin cambios'}`, 'organizador', ts);
        return send(res, 200, orgPayload(stmt.boteById.get(bote.id)));
      }

      if (m && method === 'DELETE') {
        const p = stmt.participante.get(m[1], bote.id);
        if (!p) return fail(res, 404, 'no_encontrado');
        db.prepare('UPDATE participantes SET eliminado_en=? WHERE id=? AND bote_id=?').run(nowIso(), p.id, bote.id);
        addAudit(db, bote.id, p.id, 'participante_eliminado', `${p.nombre} eliminado`, 'organizador');
        return send(res, 200, orgPayload(stmt.boteById.get(bote.id)));
      }

      m = pathname.match(/^\/api\/org\/participantes\/([A-Za-z0-9_-]{6,64})\/(confirmar|rechazar)$/);
      if (m && method === 'POST') {
        const p = stmt.participante.get(m[1], bote.id);
        if (!p) return fail(res, 404, 'no_encontrado');
        const ts = nowIso();
        if (m[2] === 'confirmar') {
          if (p.estado !== 'en_revision') return fail(res, 409, 'estado_invalido');
          const r = db.prepare(
            `UPDATE participantes SET estado='verificado', verificado_en=?
             WHERE id=? AND bote_id=? AND estado='en_revision' AND eliminado_en IS NULL`
          ).run(ts, p.id, bote.id);
          if (r.changes !== 1) return fail(res, 409, 'estado_invalido');
          addAudit(db, bote.id, p.id, 'pago_confirmado', `${p.nombre} verificado (${p.metodo || 'método sin indicar'})`, 'organizador', ts);
        } else {
          if (p.estado !== 'en_revision') return fail(res, 409, 'estado_invalido');
          const r = db.prepare(
            `UPDATE participantes SET estado='pendiente', metodo=NULL, aviso_en=NULL, verificado_en=NULL,
               importe_centavos=NULL, aviso_fuera_plazo=0, editado_por_organizador=0, aviso_rechazado=1
             WHERE id=? AND bote_id=? AND estado='en_revision' AND eliminado_en IS NULL`
          ).run(p.id, bote.id);
          if (r.changes !== 1) return fail(res, 409, 'estado_invalido');
          addAudit(db, bote.id, p.id, 'pago_rechazado', `${p.nombre} devuelto a pendiente`, 'organizador', ts);
        }
        return send(res, 200, orgPayload(stmt.boteById.get(bote.id)));
      }
    }

    // ---- Estáticos ----
    if (method === 'GET' && !pathname.startsWith('/api/')) {
      if (!publicDir) return fail(res, 404, 'no_encontrado');
      let rel = decodeURIComponent(pathname);
      if (rel === '/' || rel === '/admin') rel = '/index.html';
      const root = path.resolve(publicDir);
      const file = path.resolve(root, '.' + path.normalize(rel));
      if (file !== root && !file.startsWith(root + path.sep)) return fail(res, 403, 'prohibido');
      try {
        let data = fs.readFileSync(file);
        if (path.extname(file) === '.html') {
          data = Buffer.from(versionAssets(data.toString('utf8')), 'utf8');
        }
        res.writeHead(200, {
          'Content-Type': MIME[path.extname(file)] || 'application/octet-stream',
          'Cache-Control': path.extname(file) === '.html' ? 'no-cache' : 'public, max-age=300',
          ...SEG_HEADERS,
        });
        return res.end(data);
      } catch {
        return fail(res, 404, 'no_encontrado');
      }
    }

    return fail(res, 404, 'no_encontrado');
  }

  function versionAssets(html) {
    if (!publicDir) return html;
    const stamp = (rel) => {
      try {
        const st = fs.statSync(path.join(publicDir, rel));
        return `${Math.round(st.mtimeMs)}-${st.size}`;
      } catch { return null; }
    };
    return html
      .replace('href="/app.css"', (m) => { const v = stamp('app.css'); return v ? `href="/app.css?v=${v}"` : m; })
      .replace('src="/app.js"', (m) => { const v = stamp('app.js'); return v ? `src="/app.js?v=${v}"` : m; })
      .replace('src="/vendor/qrcode.min.js"', (m) => { const v = stamp('vendor/qrcode.min.js'); return v ? `src="/vendor/qrcode.min.js?v=${v}"` : m; });
  }

  const server = http.createServer((req, res) => {
    handle(req, res).catch((err) => {
      const status = err && err.status ? err.status : 500;
      if (status === 500) console.error(err);
      if (!res.headersSent) fail(res, status, status === 413 ? 'demasiado_grande' : 'error');
      else res.end();
    });
  });
  return server;
}

export function startFromEnv() {
  const dataDir = process.env.DATA_DIR || './data';
  const port = Number(process.env.PORT || 8090);
  const db = openDb(path.join(dataDir, 'boteclaro.db'));
  const publicDir = path.join(path.dirname(new URL(import.meta.url).pathname), '..', 'public');
  const demo = seedDemo(db);
  // El demo creado antes del cambio de PIN (1234) se migra a 123456 al arrancar.
  {
    const filaDemo = db.prepare('SELECT id, pin_hash, pin_salt FROM botes WHERE es_demo = 1 AND borrado_en IS NULL LIMIT 1').get();
    if (filaDemo && verifyPin('1234', filaDemo.pin_hash, filaDemo.pin_salt)) {
      const { hash, salt } = hashPin('123456');
      db.prepare('UPDATE botes SET pin_hash = ?, pin_salt = ? WHERE id = ?').run(hash, salt, filaDemo.id);
    }
  }
  if (demo) {
    console.log('Bote demo creado:');
    console.log(`  Participantes: http://localhost:${port}${demo.urlGrupo}`);
    console.log(`  Organizador:   http://localhost:${port}${demo.urlOrg}  (PIN 123456)`);
    try {
      fs.writeFileSync(
        path.join(dataDir, 'demo-links.txt'),
        `Participantes: http://localhost:${port}${demo.urlGrupo}\nOrganizador:   http://localhost:${port}${demo.urlOrg}\nPIN: 123456\n`
      );
    } catch { /* sin permisos: solo se pierde la comodidad */ }
  }
  const adminPassword = process.env.ADMIN_PASSWORD || '';
  if (!adminPassword) console.log('Admin desactivado (define ADMIN_PASSWORD de 8+ caracteres para activarlo)');
  const exemptIps = (process.env.RATE_LIMIT_EXEMPT || '').split(',').map((x) => x.trim()).filter(Boolean);
  if (exemptIps.length) console.log(`Rate limit exento para IPs: ${exemptIps.join(', ')}`);
  const rateLimits = process.env.RATE_LIMITS === 'off' ? false : RATE_LIMITS;
  if (rateLimits === false) console.log('Rate limit desactivado (RATE_LIMITS=off)');
  const app = createApp({ db, publicDir, adminPassword, exemptIps, rateLimits });
  app.listen(port, '0.0.0.0', () => console.log(`BoteClaro escuchando en http://0.0.0.0:${port}`));
  return { app, db };
}

if (process.argv[1] && process.argv[1].endsWith('server.js')) {
  startFromEnv();
}
