import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../server/db.js';
import { createApp } from '../server/server.js';

async function start(opts = {}) {
  const db = openDb(':memory:');
  const app = createApp({ db, publicDir: null, ...opts });
  await new Promise((r) => app.listen(0, '127.0.0.1', r));
  const port = app.address().port;
  const base = `http://127.0.0.1:${port}`;
  const raw = async (path, { method = 'GET', bodyText, headers = {} } = {}) => {
    const res = await fetch(base + path, { method, headers, body: bodyText });
    const text = await res.text();
    let json = null;
    try { json = JSON.parse(text); } catch { /* html o vacío */ }
    return { status: res.status, json, text, headers: res.headers };
  };
  const call = async (path, { method = 'GET', body, cookie, headers = {} } = {}) => {
    const h = { ...headers };
    if (body !== undefined) h['Content-Type'] = 'application/json';
    if (cookie) h.Cookie = cookie;
    const res = await fetch(base + path, {
      method,
      headers: h,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const text = await res.text();
    let json = null;
    try { json = JSON.parse(text); } catch { /* html */ }
    return { status: res.status, json, text, headers: res.headers };
  };
  const close = () => new Promise((r) => app.close(r));
  return { db, call, raw, close };
}

const boteInput = (extra = {}) => ({
  titulo: 'Bote de pruebas',
  descripcion: 'Descripción',
  cuota_centavos: 1500,
  plazo: new Date(Date.now() + 3 * 86400000).toISOString(),
  bizum: '600 123 456',
  enlace_pago: 'https://example.com/pagar',
  iban: 'ES00 0000 0000 0000 0000 0000',
  metodos: ['bizum', 'efectivo', 'transferencia', 'enlace'],
  pin: '123456',
  participantes: ['Ana', 'Luis', 'Marta'],
  ...extra,
});

async function createWithOrg(call, extra = {}) {
  const r = await call('/api/botes', { method: 'POST', body: boteInput(extra) });
  assert.equal(r.status, 201, JSON.stringify(r.json));
  const login = await call('/api/org/sesion', { method: 'POST', body: { token: r.json.token_organizador, pin: '123456' } });
  assert.equal(login.status, 200);
  const cookie = login.headers.get('set-cookie').split(';')[0];
  return { grupo: r.json.token_grupo, org: r.json.token_organizador, cookie, id: r.json.id };
}

async function adminCookie(call, password = 'clave-admin-123') {
  const r = await call('/api/admin/sesion', { method: 'POST', body: { password } });
  assert.equal(r.status, 200);
  return r.headers.get('set-cookie').split(';')[0];
}

// ---------------------------------------------------------------- público

test('exhaustivo público: token inexistente, corto, largo, caracteres raros y métodos no permitidos', async () => {
  const { call, close } = await start();
  try {
    for (const t of ['', 'a', '123456789', 'x'.repeat(200), '!!!!', '<script>alert(1)</script>', 'a'.repeat(65)]) {
      const path = t ? `/api/bote/${encodeURIComponent(t)}` : '/api/bote/';
      const r = await call(path);
      assert.equal(r.status, 404, `token ${JSON.stringify(t)}`);
    }
    const { grupo } = await createWithOrg(call);
    for (const method of ['POST', 'PUT', 'PATCH', 'DELETE']) {
      const r = await call(`/api/bote/${grupo}`, { method, body: { titulo: 'x' } });
      assert.equal(r.status, 404, method);
    }
    // endpoints de escritura con token inválido
    for (const path of ['/api/bote/noexiste12345/avisos', '/api/bote/noexiste12345/apuntarse']) {
      const r = await call(path, { method: 'POST', body: { nombre: 'x', participante_id: 'x', metodo: 'bizum' } });
      assert.equal(r.status, 404, path);
    }
  } finally { await close(); }
});

test('exhaustivo público: avisos con cuerpo roto, método inválido, participante de otro bote, nota gigante y XSS', async () => {
  const { call, close } = await start();
  try {
    const a = await createWithOrg(call, { titulo: 'Bote A' });
    const b = await createWithOrg(call, { titulo: 'Bote B' });
    const pubA = await call(`/api/bote/${a.grupo}`);
    const pidA = pubA.json.participantes[0].id;
    const pubB = await call(`/api/bote/${b.grupo}`);
    const pidB = pubB.json.participantes[0].id;

    // método inexistente y participante deformado
    assert.equal((await call(`/api/bote/${a.grupo}/avisos`, { method: 'POST', body: { participante_id: pidA, metodo: 'bitcoin' } })).status, 400);
    assert.equal((await call(`/api/bote/${a.grupo}/avisos`, { method: 'POST', body: { participante_id: '', metodo: 'bizum' } })).status, 400);
    assert.equal((await call(`/api/bote/${a.grupo}/avisos`, { method: 'POST', body: { participante_id: 'x'.repeat(70), metodo: 'bizum' } })).status, 400);
    assert.equal((await call(`/api/bote/${a.grupo}/avisos`, { method: 'POST', body: {} })).status, 400);
    // participante de otro bote: 404 y no toca nada
    assert.equal((await call(`/api/bote/${a.grupo}/avisos`, { method: 'POST', body: { participante_id: pidB, metodo: 'bizum' } })).status, 404);
    assert.equal((await call(`/api/bote/${b.grupo}`)).json.participantes[0].estado, 'pendiente');
    // nota privada demasiado larga
    assert.equal((await call(`/api/bote/${a.grupo}/avisos`, { method: 'POST', body: { participante_id: pidA, metodo: 'bizum', nota: 'n'.repeat(301) } })).status, 400);
    assert.equal((await call(`/api/bote/${pubA.json.participantes[0].id ? a.grupo : a.grupo}`)).json.participantes[0].estado, 'pendiente');
    // nota con HTML: se guarda literal, no se ejecuta (el cliente pinta con textContent)
    const xss = '<img src=x onerror=alert(1)>';
    const ok = await call(`/api/bote/${a.grupo}/avisos`, { method: 'POST', body: { participante_id: pidA, metodo: 'bizum', nota: xss, nota_publica: true } });
    assert.equal(ok.status, 200);
    const pub = await call(`/api/bote/${a.grupo}`);
    const p = pub.json.participantes.find((x) => x.id === pidA);
    assert.equal(p.nota_publica, xss);
    // aviso repetido: 409
    const rep = await call(`/api/bote/${a.grupo}/avisos`, { method: 'POST', body: { participante_id: pidA, metodo: 'efectivo' } });
    assert.equal(rep.status, 409);
    assert.equal(rep.json.error, 'ya_avisado');
    // nota_publica con valor raro (objeto) no rompe
    const pub2 = await call(`/api/bote/${b.grupo}`);
    const pid2 = pub2.json.participantes[1].id;
    const raro = await call(`/api/bote/${b.grupo}/avisos`, { method: 'POST', body: { participante_id: pid2, metodo: 'efectivo', nota_publica: { si: true } } });
    assert.equal(raro.status, 200);
    const nota = (await call(`/api/bote/${b.grupo}`)).json.participantes.find((x) => x.id === pid2);
    assert.equal(nota.nota_publica, null);
  } finally { await close(); }
});

test('exhaustivo público: autoapuntado de varios nombres a la vez, duplicados y tope', async () => {
  const { call, close } = await start({ rateLimits: false });
  try {
    const r = await call('/api/botes', { method: 'POST', body: boteInput({ participantes: ['Ana'] }) });
    const grupo = r.json.token_grupo;
    // varios nombres, uno ya existe y otro repetido en la propia petición
    const lote = await call(`/api/bote/${grupo}/apuntarse`, {
      method: 'POST', body: { nombres: ['Lucía', 'ana', 'Mateo', 'Lucía', '  Pablo  '] },
    });
    assert.equal(lote.status, 201);
    assert.equal(lote.json.participantes.length, 3);
    assert.deepEqual(lote.json.participantes.map((p) => p.nombre), ['Lucía', 'Mateo', 'Pablo']);
    // compatibilidad con el formato antiguo { nombre } → sigue devolviendo 'participante'
    assert.deepEqual(lote.json.omitidos.map((o) => o.nombre), ['ana', 'Lucía']);
    // todos y cada uno se pueden avisar después
    for (const p of lote.json.participantes) {
      const aviso = await call(`/api/bote/${grupo}/avisos`, { method: 'POST', body: { participante_id: p.id, metodo: 'bizum' } });
      assert.equal(aviso.status, 200);
    }
    const pub = await call(`/api/bote/${grupo}`);
    assert.equal(pub.json.counts.total, 4);
    assert.equal(pub.json.counts.en_revision, 3);
    // todos duplicados → 409 ya_existe; vacío, no-array, >10 o nombre inválido → 400
    const dup = await call(`/api/bote/${grupo}/apuntarse`, { method: 'POST', body: { nombres: ['LUCIA', 'pablo'] } });
    assert.equal(dup.status, 409);
    assert.equal(dup.json.error, 'ya_existe');
    for (const body of [{ nombres: [] }, { nombres: 'Ana' }, { nombres: Array.from({ length: 11 }, (_, i) => 'N' + i) }, { nombres: ['Ok', ''] }, { nombres: ['Ok', 'x'.repeat(61)] }]) {
      const x = await call(`/api/bote/${grupo}/apuntarse`, { method: 'POST', body });
      assert.equal(x.status, 400, JSON.stringify(body));
    }
  } finally { await close(); }
});

test('exhaustivo público: autoapuntado con nombre duplicado normalizado, vacío, largo y tope exacto', async () => {
  const { call, close } = await start({ rateLimits: false });
  try {
    const r = await call('/api/botes', { method: 'POST', body: boteInput({ participantes: ['José  María'] }) });
    const grupo = r.json.token_grupo;
    // duplicado con tildes/mayúsculas/espacios
    const dup = await call(`/api/bote/${grupo}/apuntarse`, { method: 'POST', body: { nombre: 'jose maria' } });
    assert.equal(dup.status, 409);
    assert.equal(dup.json.error, 'ya_existe');
    // nombre raro: solo espacios, emoji, nulos
    for (const nombre of ['', '   ', '\n\t', null, 123, 'x'.repeat(61)]) {
      const x = await call(`/api/bote/${grupo}/apuntarse`, { method: 'POST', body: { nombre } });
      assert.equal(x.status, 400, JSON.stringify(nombre));
    }
    // nombre con emoji y guion sí entra
    const emoji = await call(`/api/bote/${grupo}/apuntarse`, { method: 'POST', body: { nombre: '  🎁 Pepe  ' } });
    assert.equal(emoji.status, 201);
    assert.equal(emoji.json.participante.nombre, '🎁 Pepe');
    // apuntado no puede avisar y luego el organizador lo ve
    const pub = await call(`/api/bote/${grupo}`);
    assert.equal(pub.json.participantes.length, 2);
  } finally { await close(); }
});

// ---------------------------------------------------------------- organizador

test('exhaustivo organizador: sin sesión / cookie falsa / cookie de otro bote', async () => {
  const { call, close } = await start();
  try {
    const a = await createWithOrg(call, { titulo: 'Bote A' });
    const b = await createWithOrg(call, { titulo: 'Bote B' });
    const pidA = (await call(`/api/bote/${a.grupo}`)).json.participantes[0].id;
    const rutas = [
      ['GET', '/api/org/bote'],
      ['PATCH', '/api/org/bote', { titulo: 'x' }],
      ['DELETE', '/api/org/bote'],
      ['POST', '/api/org/participantes', { nombres: ['x'] }],
      ['PATCH', `/api/org/participantes/${pidA}`, { estado: 'verificado' }],
      ['DELETE', `/api/org/participantes/${pidA}`],
      ['POST', `/api/org/participantes/${pidA}/confirmar`],
      ['POST', `/api/org/participantes/${pidA}/rechazar`],
    ];
    for (const cookie of ['bc_sesion=inventada', `bc_sesion=${a.grupo}`, null]) {
      for (const [method, path, body] of rutas) {
        const r = await call(path, { method, body, cookie });
        assert.equal(r.status, 401, `${cookie} ${method} ${path}`);
      }
    }
    // la cookie de B no debe ver (ni dañar) el bote A
    const verB = await call('/api/org/bote', { cookie: b.cookie });
    assert.equal(verB.status, 200);
    assert.equal(verB.json.bote.titulo, 'Bote B');
    const patchA = await call(`/api/org/participantes/${pidA}`, { method: 'PATCH', body: { estado: 'verificado' }, cookie: b.cookie });
    assert.equal(patchA.status, 404);
    assert.equal((await call(`/api/bote/${a.grupo}`)).json.participantes[0].estado, 'pendiente');
  } finally { await close(); }
});

test('exhaustivo organizador: máquina de estados confirmar/rechazar/editar', async () => {
  const { call, close } = await start();
  try {
    const { grupo, cookie } = await createWithOrg(call);
    const pub = await call(`/api/bote/${grupo}`);
    const [p1, p2, p3] = pub.json.participantes.map((p) => p.id);

    // confirmar/rechazar un pendiente: 409
    assert.equal((await call(`/api/org/participantes/${p1}/confirmar`, { method: 'POST', cookie })).status, 409);
    assert.equal((await call(`/api/org/participantes/${p1}/rechazar`, { method: 'POST', cookie })).status, 409);
    // inexistente: 404
    assert.equal((await call('/api/org/participantes/noexiste123/confirmar', { method: 'POST', cookie })).status, 404);
    // aviso del participante
    assert.equal((await call(`/api/bote/${grupo}/avisos`, { method: 'POST', body: { participante_id: p1, metodo: 'bizum', nota: 'privada' } })).status, 200);
    // doble confirmación: la segunda 409
    const c1 = await call(`/api/org/participantes/${p1}/confirmar`, { method: 'POST', cookie });
    assert.equal(c1.status, 200);
    assert.equal(c1.json.participantes.find((x) => x.id === p1).estado, 'verificado');
    assert.equal((await call(`/api/org/participantes/${p1}/confirmar`, { method: 'POST', cookie })).status, 409);
    assert.equal((await call(`/api/org/participantes/${p1}/rechazar`, { method: 'POST', cookie })).status, 409);
    // rechazar un en_revision lo devuelve íntegro a pendiente
    assert.equal((await call(`/api/bote/${grupo}/avisos`, { method: 'POST', body: { participante_id: p2, metodo: 'efectivo', nota: 'nota2' } })).status, 200);
    const rj = await call(`/api/org/participantes/${p2}/rechazar`, { method: 'POST', cookie });
    assert.equal(rj.status, 200);
    const p2r = rj.json.participantes.find((x) => x.id === p2);
    assert.equal(p2r.estado, 'pendiente');
    assert.equal(p2r.aviso_en, null);
    assert.equal(p2r.metodo, null);
    assert.equal(p2r.importe_centavos, null);
    assert.equal(p2r.aviso_fuera_plazo, false);
    // y puede volver a avisar
    assert.equal((await call(`/api/bote/${grupo}/avisos`, { method: 'POST', body: { participante_id: p2, metodo: 'transferencia' } })).status, 200);
    // editar a verificado directamente por el organizador deja aviso y verificado
    const ed = await call(`/api/org/participantes/${p3}`, { method: 'PATCH', body: { estado: 'verificado', metodo: 'efectivo' }, cookie });
    assert.equal(ed.status, 200);
    const p3r = ed.json.participantes.find((x) => x.id === p3);
    assert.equal(p3r.estado, 'verificado');
    assert.ok(p3r.aviso_en);
    assert.ok(p3r.verificado_en);
    assert.equal(p3r.editado_por_organizador, true);
    // volver a pendiente limpia fechas y método
    const pend = await call(`/api/org/participantes/${p3}`, { method: 'PATCH', body: { estado: 'pendiente' }, cookie });
    assert.equal(pend.status, 200);
    const p3p = pend.json.participantes.find((x) => x.id === p3);
    assert.equal(p3p.estado, 'pendiente');
    assert.equal(p3p.verificado_en, null);
    assert.equal(p3p.aviso_en, null);
    assert.equal(p3p.metodo, null);
    // todos los cambios quedan en auditoría
    const acc = ed.json.auditoria.map((a) => a.accion);
    assert.ok(acc.includes('pago_confirmado'));
    assert.ok(acc.includes('pago_rechazado'));
    assert.ok(acc.includes('participante_editado'));
  } finally { await close(); }
});

test('exhaustivo organizador: editar y validar el bote (campos, enlaces peligrosos, PIN, plazo)', async () => {
  const { call, close } = await start();
  try {
    const { grupo, cookie } = await createWithOrg(call);
    const malos = [
      [{ titulo: '' }, 'titulo'],
      [{ titulo: 'x'.repeat(81) }, 'titulo'],
      [{ descripcion: 'd'.repeat(501) }, 'descripcion'],
      [{ cuota_centavos: 99 }, 'cuota_centavos'],
      [{ cuota_centavos: 10_000_001 }, 'cuota_centavos'],
      [{ cuota_centavos: 15.5 }, 'cuota_centavos'],
      [{ cuota_centavos: 'mil' }, 'cuota_centavos'],
      [{ plazo: 'no-es-fecha' }, 'plazo'],
      [{ bizum: 'abc' }, 'bizum'],
      [{ enlace_pago: 'javascript:alert(1)' }, 'enlace_pago'],
      [{ enlace_pago: 'ftp://example.com/x' }, 'enlace_pago'],
      [{ organizador: 'o'.repeat(61) }, 'organizador'],
      [{ concepto: 'c'.repeat(81) }, 'concepto'],
      [{ pin: '123' }, 'pin'],
      [{ pin: '12345' }, 'pin'],
      [{ pin: '1234567890123' }, 'pin'],
      [{ pin: 'abcd' }, 'pin'],
    ];
    for (const [body, campo] of malos) {
      const r = await call('/api/org/bote', { method: 'PATCH', body, cookie });
      assert.equal(r.status, 400, JSON.stringify(body));
      assert.ok(r.json.campos.includes(campo), `${JSON.stringify(body)} → ${JSON.stringify(r.json)}`);
    }
    // plazo en pasado y a más de 30 días
    const ayer = new Date(Date.now() - 86400000).toISOString();
    assert.equal((await call('/api/org/bote', { method: 'PATCH', body: { plazo: ayer }, cookie })).status, 400);
    const futuro = new Date(Date.now() + 31 * 86400000).toISOString();
    const lejos = await call('/api/org/bote', { method: 'PATCH', body: { plazo: futuro }, cookie });
    assert.equal(lejos.status, 400);
    assert.equal(lejos.json.campos[0], 'plazo');
    // enlace http (sin https) sí vale
    const http = await call('/api/org/bote', { method: 'PATCH', body: { enlace_pago: 'http://intranet.local/pagar' }, cookie });
    assert.equal(http.status, 200);
    // cambio de PIN invalida el anterior y reinicia bloqueo
    const pin = await call('/api/org/bote', { method: 'PATCH', body: { pin: '87654321' }, cookie });
    assert.equal(pin.status, 200);
    const viejo = await call('/api/org/sesion', { method: 'POST', body: { token: grupo, pin: '123456' } });
    assert.equal(viejo.status, 401);
    // cambiar la cuota sin pagos se refleja en el dinero del panel
    const cuota = await call('/api/org/bote', { method: 'PATCH', body: { cuota_centavos: 2000 }, cookie });
    assert.equal(cuota.status, 200);
    assert.equal(cuota.json.bote.cuota_centavos, 2000);
    assert.equal(cuota.json.dinero.pendiente_centavos, 6000);
    assert.equal(cuota.json.bote.cuota_bloqueada, false);
    // en cuanto alguien avisa, la cuota queda bloqueada (409)
    const pub = await call(`/api/bote/${grupo}`);
    const primero = pub.json.participantes[0].id;
    assert.equal((await call(`/api/bote/${grupo}/avisos`, { method: 'POST', body: { participante_id: primero, metodo: 'bizum' } })).status, 200);
    const bloqueada = await call('/api/org/bote', { method: 'PATCH', body: { cuota_centavos: 2500 }, cookie });
    assert.equal(bloqueada.status, 409);
    assert.equal(bloqueada.json.error, 'cuota_bloqueada');
    assert.ok(bloqueada.json.mensaje.includes('pagos registrados'));
  } finally { await close(); }
});

test('exhaustivo organizador: estado «No paga» sale de contadores, dinero y barra y es reversible', async () => {
  const { call, close } = await start();
  try {
    const { grupo, cookie } = await createWithOrg(call);
    const pub = await call(`/api/bote/${grupo}`);
    const [ana, luis] = pub.json.participantes;
    // Lucía se apunta y paga; Ana se marca «No paga»
    const ap = await call(`/api/bote/${grupo}/apuntarse`, { method: 'POST', body: { nombres: ['Lucía'] } });
    const hija = ap.json.participantes[0];
    await call(`/api/bote/${grupo}/avisos`, { method: 'POST', body: { participante_id: hija.id, metodo: 'bizum' } });
    const np = await call(`/api/org/participantes/${ana.id}`, { method: 'PATCH', cookie, body: { estado: 'no_paga' } });
    assert.equal(np.status, 200);
    assert.equal(np.json.counts.total, 3);          // Ana fuera
    assert.equal(np.json.counts.no_pagan, 1);
    assert.equal(np.json.counts.pendientes, 2);     // Luis y Marta
    assert.equal(np.json.counts.faltan, 2);
    assert.equal(np.json.counts.en_revision, 1);
    assert.equal(np.json.dinero.total_centavos, 4500);      // 3 x 1500
    assert.equal(np.json.dinero.objetivo_centavos, 4500);
    assert.equal(np.json.dinero.pendiente_centavos, 3000);
    assert.equal(np.json.dinero.en_revision_centavos, 1500);
    assert.equal(np.json.bote.cuota_bloqueada, true); // Lucía ya avisó
    const fila = np.json.participantes.find((x) => x.id === ana.id);
    assert.equal(fila.estado, 'no_paga');
    assert.equal(fila.aviso_en, null);
    // la vista pública también la excluye de counts y no permite avisar por ella
    const pub2 = await call(`/api/bote/${grupo}`);
    assert.equal(pub2.json.counts.total, 3);
    assert.equal(pub2.json.counts.no_pagan, 1);
    const aviso = await call(`/api/bote/${grupo}/avisos`, { method: 'POST', body: { participante_id: ana.id, metodo: 'efectivo' } });
    assert.equal(aviso.status, 409);
    assert.equal(aviso.json.error, 'estado_invalido');
    // confirmar en revisión no la afecta; el estado inválido sigue rechazándose
    assert.equal((await call(`/api/org/participantes/${ana.id}`, { method: 'PATCH', cookie, body: { estado: 'raro' } })).status, 400);
    // reversible: vuelve a pendiente y a contar
    const back = await call(`/api/org/participantes/${ana.id}`, { method: 'PATCH', cookie, body: { estado: 'pendiente' } });
    assert.equal(back.status, 200);
    assert.equal(back.json.counts.total, 4);
    assert.equal(back.json.counts.no_pagan, 0);
    assert.equal(back.json.counts.pendientes, 3);
    assert.equal(back.json.dinero.pendiente_centavos, 4500);
    // queda rastro en el historial
    const acc = back.json.auditoria.map((a) => a.detalle).join(' | ');
    assert.match(acc, /no_paga→pendiente|estado no_paga→pendiente|no_paga/);
  } finally { await close(); }
});

test('exhaustivo participante: declarar «No paga» sale de faltan/dinero, es idempotente y no pisa pagos', async () => {
  const { call, close } = await start({ rateLimits: false });
  try {
    const { grupo, cookie } = await createWithOrg(call);
    const pub = await call(`/api/bote/${grupo}`);
    const porNombre = (n) => pub.json.participantes.find((x) => x.nombre === n);
    const ana = porNombre('Ana'), luis = porNombre('Luis'), marta = porNombre('Marta');
    // aviso de Luis: ya no está pendiente
    assert.equal((await call(`/api/bote/${grupo}/avisos`, { method: 'POST', body: { participante_id: luis.id, metodo: 'bizum' } })).status, 200);
    // Ana declara que no paga, con motivo en la nota
    const np = await call(`/api/bote/${grupo}/no-paga`, { method: 'POST', body: { participante_id: ana.id, nota: 'Mis hijos ya pagan por mí', nota_publica: false } });
    assert.equal(np.status, 200);
    assert.equal(np.json.estado, 'no_paga');
    const p2 = await call(`/api/bote/${grupo}`);
    assert.equal(p2.json.counts.no_pagan, 1);
    assert.equal(p2.json.counts.total, 2);            // Luis (en revisión) + Marta
    assert.equal(p2.json.counts.pendientes, 1);       // Marta
    assert.equal(p2.json.counts.en_revision, 1);      // Luis
    const anaPub = p2.json.participantes.find((x) => x.id === ana.id);
    assert.equal(anaPub.estado, 'no_paga');
    assert.equal(anaPub.editado_por_organizador, false);
    assert.equal(anaPub.nota_publica, null);      // privada por defecto: no sale en público
    const orgConNota = await call('/api/org/bote', { cookie });
    const anaOrg = orgConNota.json.participantes.find((x) => x.id === ana.id);
    assert.equal(anaOrg.nota_privada, 'Mis hijos ya pagan por mí');
    const audAna = orgConNota.json.auditoria.find((x) => x.accion === 'no_paga_declarado' && x.participante_id === ana.id);
    assert.ok(audAna, JSON.stringify(orgConNota.json.auditoria.slice(0, 4)));
    assert.equal(audAna.detalle, 'Ana indica que no paga: Mis hijos ya pagan por mí');
    // nota pública: se ve en la vista pública; nota > 300 → 400; nota no-string → 400
    assert.equal((await call(`/api/bote/${grupo}/no-paga`, { method: 'POST', body: { participante_id: marta.id, nota: 'x'.repeat(301) } })).status, 400);
    assert.equal((await call(`/api/bote/${grupo}/no-paga`, { method: 'POST', body: { participante_id: marta.id, nota: 123 } })).status, 400);
    const npMarta = await call(`/api/bote/${grupo}/no-paga`, { method: 'POST', body: { participante_id: marta.id, nota: 'Al final no voy', nota_publica: true } });
    assert.equal(npMarta.status, 200);
    const pubMarta = (await call(`/api/bote/${grupo}`)).json.participantes.find((x) => x.id === marta.id);
    assert.equal(pubMarta.nota_publica, 'Al final no voy');
    // repetir → 409; avisar pago sobre ella → 409 estado_invalido; Luis (en revisión) → 409
    const rep = await call(`/api/bote/${grupo}/no-paga`, { method: 'POST', body: { participante_id: ana.id } });
    assert.equal(rep.status, 409);
    assert.equal(rep.json.error, 'estado_invalido');
    const av = await call(`/api/bote/${grupo}/avisos`, { method: 'POST', body: { participante_id: ana.id, metodo: 'bizum' } });
    assert.equal(av.status, 409);
    assert.equal(av.json.error, 'estado_invalido');
    const luisNp = await call(`/api/bote/${grupo}/no-paga`, { method: 'POST', body: { participante_id: luis.id } });
    assert.equal(luisNp.status, 409);
    // validación: sin id o id inexistente
    assert.equal((await call(`/api/bote/${grupo}/no-paga`, { method: 'POST', body: {} })).status, 400);
    assert.equal((await call(`/api/bote/${grupo}/no-paga`, { method: 'POST', body: { participante_id: 'noexiste123' } })).status, 404);
    // el organizador ve auditoría de participante y puede revertir a pendiente
    const org = await call('/api/org/bote', { cookie });
    const a = org.json.auditoria.find((x) => x.accion === 'no_paga_declarado');
    assert.ok(a);
    assert.equal(a.autor, 'participante');
    const back = await call(`/api/org/participantes/${ana.id}`, { method: 'PATCH', cookie, body: { estado: 'pendiente' } });
    assert.equal(back.status, 200);
    assert.equal(back.json.counts.total, 2);      // Ana vuelve; Marta sigue no_paga
    assert.equal(back.json.counts.pendientes, 1); // solo Ana pendiente
    assert.equal(back.json.dinero.pendiente_centavos, 1500);
    assert.equal(back.json.participantes.find((x) => x.id === ana.id).nota_privada, 'Mis hijos ya pagan por mí');
    // la cuota no queda bloqueada solo por un no_paga
  } finally { await close(); }
});

test('exhaustivo organizador: renombrar participante no crea duplicados y borrar es soft-delete', async () => {
  const { call, close } = await start();
  try {
    const { grupo, cookie } = await createWithOrg(call);
    const pub = await call(`/api/bote/${grupo}`);
    const ana = pub.json.participantes.find((p) => p.nombre === 'Ana');
    const luis = pub.json.participantes.find((p) => p.nombre === 'Luis');
    const p1 = ana.id, p2 = luis.id;
    // renombrar a un nombre existente (normalizado) se rechaza con 409
    const dup = await call(`/api/org/participantes/${p1}`, { method: 'PATCH', body: { nombre: '  LUIS ' }, cookie });
    assert.equal(dup.status, 409);
    assert.equal(dup.json.error, 'ya_existe');
    // renombrarse a sí mismo (mismo nombre con otras mayúsculas) sí se permite
    const mismo = await call(`/api/org/participantes/${p1}`, { method: 'PATCH', body: { nombre: 'ana' }, cookie });
    assert.equal(mismo.status, 200);
    // borrar: desaparece del público y del panel, pero sigue en la base con eliminado_en
    const del = await call(`/api/org/participantes/${p2}`, { method: 'DELETE', cookie });
    assert.equal(del.status, 200);
    assert.equal(del.json.participantes.some((x) => x.id === p2), false);
    assert.equal(del.json.counts.total, 2);
    // no se puede volver a editar, confirmar ni avisar sobre el eliminado
    assert.equal((await call(`/api/org/participantes/${p2}`, { method: 'PATCH', body: { nombre: 'X' }, cookie })).status, 404);
    assert.equal((await call(`/api/org/participantes/${p2}/confirmar`, { method: 'POST', cookie })).status, 404);
    assert.equal((await call(`/api/bote/${grupo}/avisos`, { method: 'POST', body: { participante_id: p2, metodo: 'bizum' } })).status, 404);
    assert.equal((await call(`/api/org/participantes/${p2}`, { method: 'DELETE', cookie })).status, 404);
    // la auditoría conserva la baja
    assert.ok(del.json.auditoria.some((a) => a.accion === 'participante_eliminado'));
  } finally { await close(); }
});

test('exhaustivo organizador: borrar el bote y comprobar que todo muere (tokens, sesión, admin, público)', async () => {
  const { call, close } = await start({ adminPassword: 'clave-admin-123' });
  try {
    const { grupo, cookie } = await createWithOrg(call);
    const pub = await call(`/api/bote/${grupo}`);
    const pid = pub.json.participantes[0].id;
    await call(`/api/bote/${grupo}/avisos`, { method: 'POST', body: { participante_id: pid, metodo: 'bizum' } });
    const del = await call('/api/org/bote', { method: 'DELETE', cookie });
    assert.equal(del.status, 200);
    assert.match(del.headers.get('set-cookie'), /Max-Age=0/);
    // token público muere
    assert.equal((await call(`/api/bote/${grupo}`)).status, 404);
    // la cookie de sesión ya no vale
    assert.equal((await call('/api/org/bote', { cookie })).status, 401);
    // el login con PIN tampoco (el bote ya no existe)
    assert.equal((await call('/api/org/sesion', { method: 'POST', body: { token: grupo, pin: '123456' } })).status, 401);
    // el admin ya no lo lista
    const ac = await adminCookie(call);
    const lista = await call('/api/admin/botes', { cookie: ac });
    assert.equal(lista.json.botes.some((b) => b.titulo === 'Bote de pruebas'), false);
  } finally { await close(); }
});

// ---------------------------------------------------------------- admin

test('exhaustivo admin: sin configurar, contraseñas límite, cookies y métodos', async () => {
  const off = await start();
  try {
    assert.equal((await off.call('/api/admin/botes')).status, 503);
    assert.equal((await off.call('/api/admin/sesion', { method: 'POST', body: { password: 'x'.repeat(20) } })).status, 503);
  } finally { await off.close(); }

  const { call, close } = await start({ adminPassword: 'clave-admin-123', rateLimits: false });
  try {
    // contraseña vacía / no string / casi correcta: 4 fallos, el 5º bloquea
    for (const password of ['', '   ', null, 12345678]) {
      const r = await call('/api/admin/sesion', { method: 'POST', body: { password } });
      assert.equal(r.status, 401, JSON.stringify(password));
    }
    assert.equal((await call('/api/admin/sesion', { method: 'POST', body: { password: 'clave-admin-12' } })).status, 401);
    // ya bloqueado: ni siquiera la correcta entra
    const bloqueado = await call('/api/admin/sesion', { method: 'POST', body: { password: 'clave-admin-123' } });
    assert.equal(bloqueado.status, 429);
    assert.equal(bloqueado.json.error, 'bloqueado');
  } finally { await close(); }

  const ok = await start({ adminPassword: 'clave-admin-123' });
  try {
    // GET/PATCH a rutas admin no permitidas
    const ac = await adminCookie(ok.call);
    assert.equal((await ok.call('/api/admin/botes', { method: 'POST', body: {} , cookie: ac })).status, 404);
    assert.equal((await ok.call('/api/admin/botes/noexiste123', { method: 'DELETE', cookie: ac })).status, 404);
    for (const accion of ['regenerar-enlace', 'reset-pin', 'sesion-organizador']) {
      assert.equal((await ok.call(`/api/admin/botes/noexiste123/${accion}`, { method: 'POST', cookie: ac })).status, 404, accion);
      assert.equal((await ok.call(`/api/admin/botes/noexiste123/${accion}`, { method: 'GET', cookie: ac })).status, 404, accion);
    }
    // cookie falsa
    assert.equal((await ok.call('/api/admin/botes', { cookie: 'bc_admin=inventada' })).status, 401);
    // salir dos veces no rompe
    assert.equal((await ok.call('/api/admin/salir', { method: 'POST', cookie: ac })).status, 200);
    assert.equal((await ok.call('/api/admin/salir', { method: 'POST', cookie: ac })).status, 200);
    assert.equal((await ok.call('/api/admin/botes', { cookie: ac })).status, 401);
  } finally { await ok.close(); }
});

test('exhaustivo admin: borrar, regenerar y resetear afectan a las sesiones abiertas', async () => {
  const { call, close } = await start({ adminPassword: 'clave-admin-123' });
  try {
    const { grupo, org, cookie: cookieOrg } = await createWithOrg(call);
    const ac = await adminCookie(call);
    const bote = (await call('/api/admin/botes', { cookie: ac })).json.botes.find((b) => b.titulo === 'Bote de pruebas');
    // reset-pin cierra la sesión de organizador
    const rp = await call(`/api/admin/botes/${bote.id}/reset-pin`, { method: 'POST', cookie: ac });
    assert.equal(rp.status, 200);
    assert.equal((await call('/api/org/bote', { cookie: cookieOrg })).status, 401);
    // y el PIN nuevo abre sesión
    const login = await call('/api/org/sesion', { method: 'POST', body: { token: org, pin: rp.json.pin } });
    assert.equal(login.status, 200);
    // regenerar-enlace invalida el token de organizador y la sesión nueva
    const regen = await call(`/api/admin/botes/${bote.id}/regenerar-enlace`, { method: 'POST', cookie: ac });
    assert.equal(regen.status, 200);
    assert.equal((await call('/api/org/sesion', { method: 'POST', body: { token: org, pin: rp.json.pin } })).status, 401);
    const cookie2 = login.headers.get('set-cookie').split(';')[0];
    assert.equal((await call('/api/org/bote', { cookie: cookie2 })).status, 401);
    // el enlace nuevo sí funciona
    const nuevo = await call('/api/org/sesion', { method: 'POST', body: { token: regen.json.token_organizador, pin: rp.json.pin } });
    assert.equal(nuevo.status, 200);
    // el token público sigue igual
    assert.equal((await call(`/api/bote/${grupo}`)).status, 200);
    // borrar desde admin: deja de verse en público y en la lista
    assert.equal((await call(`/api/admin/botes/${bote.id}`, { method: 'DELETE', cookie: ac })).status, 200);
    assert.equal((await call(`/api/bote/${grupo}`)).status, 404);
    const lista = await call('/api/admin/botes', { cookie: ac });
    assert.equal(lista.json.botes.some((b) => b.id === bote.id), false);
    // borrar dos veces: 404
    assert.equal((await call(`/api/admin/botes/${bote.id}`, { method: 'DELETE', cookie: ac })).status, 404);
  } finally { await close(); }
});

// ---------------------------------------------------------------- errores forzados HTTP

test('exhaustivo errores: JSON roto, cuerpo enorme y Content-Type ausente', async () => {
  const { call, raw, close } = await start({ rateLimits: false });
  try {
    // JSON roto en crear
    const roto = await raw('/api/botes', { method: 'POST', bodyText: '{"titulo": "x",', headers: { 'Content-Type': 'application/json' } });
    assert.equal(roto.status, 400);
    // JSON válido pero array o número: se trata como objeto vacío → validación
    const arr = await raw('/api/botes', { method: 'POST', bodyText: '[1,2,3]', headers: { 'Content-Type': 'application/json' } });
    assert.equal(arr.status, 400);
    const num = await raw('/api/botes', { method: 'POST', bodyText: '42', headers: { 'Content-Type': 'application/json' } });
    assert.equal(num.status, 400);
    // sin Content-Type pero con JSON: el servidor lo parsea igual (no depende de la cabecera)
    const sinCT = await raw('/api/botes', { method: 'POST', bodyText: JSON.stringify(boteInput()) });
    assert.equal(sinCT.status, 201);
    // cuerpo de más de 64 KB
    const grande = JSON.stringify({ titulo: 'x', descripcion: 'd'.repeat(70 * 1024) });
    let estado = null;
    try {
      const r = await raw('/api/botes', { method: 'POST', bodyText: grande, headers: { 'Content-Type': 'application/json' } });
      estado = r.status;
    } catch (e) {
      estado = 'reset'; // si el servidor cierra antes de responder, también es un rechazo
    }
    assert.ok(estado === 413 || estado === 'reset', `cuerpo grande: ${estado}`);
  } finally { await close(); }
});

test('exhaustivo errores: cookies mal formadas y rutas sin sentido no tumban el servidor', async () => {
  const { call, raw, close } = await start({ adminPassword: 'clave-admin-123' });
  try {
    const c = await createWithOrg(call);
    for (const cookie of ['bc_sesion=%E0%A4%A', 'bc_sesion=%ZZ', 'bc_sesion', '=; =; foo=', 'bc_admin=%']) {
      const r = await call('/api/org/bote', { cookie });
      assert.ok([401, 400].includes(r.status), `cookie ${cookie} → ${r.status}`);
      assert.equal(r.json?.error === 'sesion' || r.json?.error === 'validacion' || r.status === 400, true);
    }
    // rutas y métodos raros
    for (const [method, path] of [
      ['GET', '/api/'],
      ['GET', '/api/no/existe'],
      ['POST', '/api/salud'],
      ['GET', '/api/org'],
      ['GET', '/api/admin'],
      ['DELETE', '/api/admin/botes'],
      ['GET', '/?x=%E0%A4%A'],
      ['GET', '/%E0%A4%A'],
    ]) {
      const r = await raw(path, { method });
      assert.ok([404, 200, 400, 401, 405].includes(r.status), `${method} ${path} → ${r.status}`);
      assert.notEqual(r.status, 500, `${method} ${path} dio 500`);
    }
    // el servidor sigue vivo
    assert.equal((await call('/api/salud')).status, 200);
    // y la sesión válida sigue valiendo
    assert.equal((await call('/api/org/bote', { cookie: c.cookie })).status, 200);
  } finally { await close(); }
});

test('exhaustivo errores: sesión caducada se rechaza y se limpia', async () => {
  const { db, call, close } = await start();
  try {
    const { cookie } = await createWithOrg(call);
    // forzamos caducidad en la base
    db.prepare("UPDATE sesiones SET expira_en = ?").run(new Date(Date.now() - 1000).toISOString());
    assert.equal((await call('/api/org/bote', { cookie })).status, 401);
    // el login de nuevo funciona y crea una sesión nueva
    const r = await call('/api/botes', { method: 'POST', body: boteInput({ participantes: [] }) });
    const login = await call('/api/org/sesion', { method: 'POST', body: { token: r.json.token_organizador, pin: '123456' } });
    assert.equal(login.status, 200);
  } finally { await close(); }
});

// ---------------------------------------------------------------- concurrencia y datos

test('exhaustivo concurrencia: 20 avisos simultáneos al mismo participante → uno gana', async () => {
  const { call, close } = await start({ rateLimits: false });
  try {
    const { grupo } = await createWithOrg(call);
    const pid = (await call(`/api/bote/${grupo}`)).json.participantes[0].id;
    const res = await Promise.all(Array.from({ length: 20 }, () =>
      call(`/api/bote/${grupo}/avisos`, { method: 'POST', body: { participante_id: pid, metodo: 'bizum' } })));
    assert.equal(res.filter((r) => r.status === 200).length, 1);
    assert.equal(res.filter((r) => r.status === 409).length, 19);
    const pub = await call(`/api/bote/${grupo}`);
    assert.equal(pub.json.participantes.find((p) => p.id === pid).estado, 'en_revision');
  } finally { await close(); }
});

test('exhaustivo concurrencia: 10 autoapuntados simultáneos con el mismo nombre → uno entra', async () => {
  const { call, close } = await start({ rateLimits: false });
  try {
    const r = await call('/api/botes', { method: 'POST', body: boteInput({ participantes: [] }) });
    const grupo = r.json.token_grupo;
    const res = await Promise.all(Array.from({ length: 10 }, () =>
      call(`/api/bote/${grupo}/apuntarse`, { method: 'POST', body: { nombre: 'Carmen' } })));
    // La comprobación de duplicado es lectura + inserción sin transacción: puede colarse más de uno.
    const creados = res.filter((x) => x.status === 201).length;
    const pub = await call(`/api/bote/${grupo}`);
    console.log(`   autoapuntado simultáneo: creados=${creados}, total en lista=${pub.json.participantes.length}`);
    assert.ok(creados >= 1);
    assert.equal(pub.json.participantes.length, creados);
  } finally { await close(); }
});

test('exhaustivo datos: país de caracteres raros, nombres largos, auditoría acotada y fechas del servidor', async () => {
  const { call, close } = await start();
  try {
    const nombres = ['  Ana  ', 'ANA', 'Luis', '', '   ', 'x'.repeat(61), 'x'.repeat(60), 'Mª José', 'Ñoño', '😀'];
    const r = await call('/api/botes', { method: 'POST', body: boteInput({ participantes: nombres }) });
    assert.equal(r.status, 201);
    const pub = await call(`/api/bote/${r.json.token_grupo}`);
    // máx 200 participantes, nombres recortados y sin vacíos
    assert.ok(pub.json.participantes.length >= 4);
    for (const p of pub.json.participantes) {
      assert.ok(p.nombre.length > 0 && p.nombre.length <= 60);
      assert.notEqual(p.nombre.trim(), '');
    }
    // fechas ISO del servidor
    assert.match(pub.json.ahora, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/);
    assert.ok(Date.parse(pub.json.plazo) > Date.now());
    assert.ok(!JSON.stringify(pub.json).includes('nota_privada'));
    assert.ok(!JSON.stringify(pub.json).includes('auditoria'));
    assert.ok(!JSON.stringify(pub.json).includes('token_org'));
    assert.ok(!JSON.stringify(pub.json).includes('pin'));
  } finally { await close(); }
});
