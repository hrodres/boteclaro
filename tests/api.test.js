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
  const call = async (path, { method = 'GET', body, cookie } = {}) => {
    const res = await fetch(base + path, {
      method,
      headers: {
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(cookie ? { Cookie: cookie } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const text = await res.text();
    let json = null;
    try { json = JSON.parse(text); } catch { /* html */ }
    return { status: res.status, json, headers: res.headers };
  };
  const close = () => new Promise((r) => app.close(r));
  return { db, call, close };
}

const boteInput = (extra = {}) => ({
  titulo: 'Regalo Profe Laura - 3ºB',
  descripcion: 'Entre todos para el regalo de fin de curso',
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
  const login = await call('/api/org/sesion', {
    method: 'POST',
    body: { token: r.json.token_organizador, pin: '123456' },
  });
  assert.equal(login.status, 200);
  const cookie = login.headers.get('set-cookie').split(';')[0];
  return { grupo: r.json.token_grupo, org: r.json.token_organizador, cookie };
}

test('crear bote y verlo en público', async () => {
  const { call, close } = await start();
  try {
    const r = await call('/api/botes', { method: 'POST', body: boteInput() });
    assert.equal(r.status, 201);
    const pub = await call(`/api/bote/${r.json.token_grupo}`);
    assert.equal(pub.status, 200);
    assert.equal(pub.json.titulo, 'Regalo Profe Laura - 3ºB');
    assert.equal(pub.json.cuota_centavos, 1500);
    assert.equal(pub.json.counts.total, 3);
    assert.equal(pub.json.counts.faltan, 3);
    assert.equal(pub.json.participantes.length, 3);
    assert.equal((await call('/api/bote/tokeninventado123')).status, 404);
  } finally { await close(); }
});

test('el token de grupo no puede verificar, editar ni borrar (ni por API directa)', async () => {
  const { call, close } = await start();
  try {
    const { grupo } = await createWithOrg(call);
    const pub = await call(`/api/bote/${grupo}`);
    const pid = pub.json.participantes[0].id;

    // Sin cookie de organizador, cualquier intento acaba en 401.
    for (const [method, path, body] of [
      ['GET', '/api/org/bote'],
      ['PATCH', '/api/org/bote', { titulo: 'Hackeado' }],
      ['DELETE', '/api/org/bote'],
      ['POST', '/api/org/participantes', { nombres: 'X' }],
      ['PATCH', `/api/org/participantes/${pid}`, { estado: 'verificado' }],
      ['DELETE', `/api/org/participantes/${pid}`],
      ['POST', `/api/org/participantes/${pid}/confirmar`],
      ['POST', `/api/org/participantes/${pid}/rechazar`],
    ]) {
      const r = await call(path, { method, body, cookie: `bc_sesion=${grupo}` });
      assert.equal(r.status, 401, `${method} ${path}`);
    }
    // El estado no ha cambiado.
    const after = await call(`/api/bote/${grupo}`);
    assert.equal(after.json.participantes[0].estado, 'pendiente');
  } finally { await close(); }
});

test('la vista pública no filtra notas privadas, auditoría ni totales de dinero', async () => {
  const { call, close } = await start();
  try {
    const { grupo, cookie } = await createWithOrg(call);
    const pub = await call(`/api/bote/${grupo}`);
    const pid = pub.json.participantes[0].id;
    const aviso = await call(`/api/bote/${grupo}/avisos`, {
      method: 'POST',
      body: { participante_id: pid, metodo: 'bizum', nota: 'Pago secreto de Ana', nota_publica: false },
    });
    assert.equal(aviso.status, 200);
    const p2 = pub.json.participantes[1].id;
    await call(`/api/bote/${grupo}/avisos`, {
      method: 'POST',
      body: { participante_id: p2, metodo: 'efectivo', nota: 'Le di el sobre a la profe', nota_publica: true },
    });

    const after = await call(`/api/bote/${grupo}`);
    const raw = JSON.stringify(after.json);
    assert.ok(!raw.includes('Pago secreto de Ana'), 'nota privada filtrada');
    assert.ok(!raw.includes('auditoria'), 'auditoría filtrada');
    assert.ok(!raw.includes('dinero'), 'totales filtrados');
    assert.ok(!raw.includes('nota_privada'));
    const ana = after.json.participantes.find((x) => x.id === pid);
    assert.equal(ana.estado, 'en_revision');
    assert.equal(ana.nota_publica, null);
    assert.ok(ana.aviso_en);
    const luis = after.json.participantes.find((x) => x.id === p2);
    assert.equal(luis.nota_publica, 'Le di el sobre a la profe');
    assert.equal(after.json.counts.faltan, 1);
  } finally { await close(); }
});

test('doble aviso simultáneo: el primero gana y el segundo recibe 409', async () => {
  const { call, close } = await start();
  try {
    const { grupo } = await createWithOrg(call);
    const pub = await call(`/api/bote/${grupo}`);
    const pid = pub.json.participantes[0].id;
    const [a, b] = await Promise.all([
      call(`/api/bote/${grupo}/avisos`, { method: 'POST', body: { participante_id: pid, metodo: 'bizum' } }),
      call(`/api/bote/${grupo}/avisos`, { method: 'POST', body: { participante_id: pid, metodo: 'efectivo' } }),
    ]);
    const statuses = [a.status, b.status].sort();
    assert.deepEqual(statuses, [200, 409]);
    const perdedor = a.status === 409 ? a : b;
    assert.equal(perdedor.json.error, 'ya_avisado');
    assert.match(perdedor.json.mensaje, /ya avisó/);
  } finally { await close(); }
});

test('PIN: 5 fallos bloquean 15 minutos; el acierto reinicia', async () => {
  const { call, close } = await start();
  try {
    const { org } = await createWithOrg(call);
    for (let i = 0; i < 4; i++) {
      const r = await call('/api/org/sesion', { method: 'POST', body: { token: org, pin: '000000' } });
      assert.equal(r.status, 401);
      assert.equal(r.json.intentos_restantes, 4 - i);
    }
    const quinta = await call('/api/org/sesion', { method: 'POST', body: { token: org, pin: '000000' } });
    assert.equal(quinta.status, 401);
    assert.ok(quinta.json.minutos >= 14);
    const bloqueado = await call('/api/org/sesion', { method: 'POST', body: { token: org, pin: '123456' } });
    assert.equal(bloqueado.status, 429);
    assert.equal(bloqueado.json.error, 'bloqueado');
  } finally { await close(); }
});

test('control del organizador: confirmar, rechazar, editar y auditar', async () => {
  const { call, close } = await start();
  try {
    const { grupo, cookie } = await createWithOrg(call);
    const pub = await call(`/api/bote/${grupo}`);
    const [a, b] = pub.json.participantes;
    await call(`/api/bote/${grupo}/avisos`, { method: 'POST', body: { participante_id: a.id, metodo: 'bizum' } });
    await call(`/api/bote/${grupo}/avisos`, { method: 'POST', body: { participante_id: b.id, metodo: 'efectivo' } });

    const ok = await call(`/api/org/participantes/${a.id}/confirmar`, { method: 'POST', cookie });
    assert.equal(ok.status, 200);
    let pa = ok.json.participantes.find((x) => x.id === a.id);
    assert.equal(pa.estado, 'verificado');
    assert.ok(pa.verificado_en);
    assert.equal(ok.json.participantes.find((x) => x.id === b.id).estado, 'en_revision');
    assert.equal(ok.json.dinero.verificado_centavos, 1500);
    assert.equal(ok.json.dinero.en_revision_centavos, 1500);
    assert.equal(ok.json.dinero.pendiente_centavos, 1500);

    // No se puede confirmar dos veces ni confirmar un pendiente.
    assert.equal((await call(`/api/org/participantes/${a.id}/confirmar`, { method: 'POST', cookie })).status, 409);

    const rej = await call(`/api/org/participantes/${b.id}/rechazar`, { method: 'POST', cookie });
    assert.equal(rej.json.participantes.find((x) => x.id === b.id).estado, 'pendiente');

    // Edición manual: estado verificado, fecha y método.
    const fecha = new Date(Date.now() - 3600000).toISOString();
    const ed = await call(`/api/org/participantes/${b.id}`, {
      method: 'PATCH',
      cookie,
      body: { estado: 'verificado', metodo: 'transferencia', aviso_en: fecha, nota: 'Transferencia', nota_publica: true },
    });
    assert.equal(ed.status, 200);
    const pb = ed.json.participantes.find((x) => x.id === b.id);
    assert.equal(pb.estado, 'verificado');
    assert.equal(pb.editado_por_organizador, true);

    // La vista pública muestra que fue editado por el organizador.
    const vuelta = await call(`/api/bote/${grupo}`);
    assert.equal(vuelta.json.participantes.find((x) => x.id === b.id).editado_por_organizador, true);

    const acciones = ok.json.auditoria.map((x) => x.accion);
    const final = (await call('/api/org/bote', { cookie })).json.auditoria.map((x) => x.accion);
    assert.ok(final.includes('pago_confirmado'));
    assert.ok(final.includes('pago_rechazado'));
    assert.ok(final.includes('participante_editado'));
    assert.ok(final.includes('aviso_pago'));
    assert.ok(acciones.length >= 2);
  } finally { await close(); }
});

test('la cuota se puede cambiar mientras nadie ha pagado y queda bloqueada en cuanto hay pagos', async () => {
  const { call, close } = await start();
  try {
    const { grupo, cookie } = await createWithOrg(call);
    const pub = await call(`/api/bote/${grupo}`);
    const pid = pub.json.participantes[0].id;
    // sin pagos: se cambia sin problema
    const antes = await call('/api/org/bote', { method: 'PATCH', cookie, body: { cuota_centavos: 2000 } });
    assert.equal(antes.status, 200);
    assert.equal(antes.json.bote.cuota_centavos, 2000);
    assert.equal(antes.json.bote.cuota_bloqueada, false);
    // con un aviso (aunque no esté confirmado) la cuota queda bloqueada
    const aviso = await call(`/api/bote/${grupo}/avisos`, { method: 'POST', body: { participante_id: pid, metodo: 'bizum' } });
    assert.equal(aviso.status, 200);
    const org = await call('/api/org/bote', { cookie });
    assert.equal(org.json.bote.cuota_bloqueada, true);
    const bloqueada = await call('/api/org/bote', { method: 'PATCH', cookie, body: { cuota_centavos: 3000 } });
    assert.equal(bloqueada.status, 409);
    assert.equal(bloqueada.json.error, 'cuota_bloqueada');
    assert.equal(bloqueada.json.campos[0], 'cuota_centavos');
    // otros campos sí se pueden editar con pagos
    const titulo = await call('/api/org/bote', { method: 'PATCH', cookie, body: { titulo: 'Regalo Profe Laura - 3ºB (editado)' } });
    assert.equal(titulo.status, 200);
    // confirmar el pago
    await call(`/api/org/participantes/${pid}/confirmar`, { method: 'POST', cookie });
    const tras = await call('/api/org/bote', { method: 'PATCH', cookie, body: { cuota_centavos: 2500 } });
    assert.equal(tras.status, 409);
    assert.equal(tras.json.error, 'cuota_bloqueada');
    // mandar la misma cuota que ya hay no es un cambio y no bloquea
    const misma = await call('/api/org/bote', { method: 'PATCH', cookie, body: { cuota_centavos: 2000 } });
    assert.equal(misma.status, 200);
    // el snapshot del importe ya registrado sigue intacto
    assert.equal(misma.json.participantes.find((x) => x.id === pid).importe_centavos, 2000);
  } finally { await close(); }
});

test('añadir participantes sin duplicados (normalizando acentos y espacios)', async () => {
  const { call, close } = await start();
  try {
    const { cookie } = await createWithOrg(call);
    const r = await call('/api/org/participantes', {
      method: 'POST',
      cookie,
      body: { nombres: 'ANA\nMarta\n  José  \nJose\nNuevo' },
    });
    assert.equal(r.status, 201);
    assert.equal(r.json.added, 2);
    assert.equal(r.json.skipped.length, 3);
    assert.equal(r.json.counts.total, 5);
  } finally { await close(); }
});

test('borrar el bote elimina todos sus datos', async () => {
  const { call, close, db } = await start();
  try {
    const { cookie } = await createWithOrg(call);
    const del = await call('/api/org/bote', { method: 'DELETE', cookie });
    assert.equal(del.status, 200);
    assert.equal(db.prepare('SELECT COUNT(*) n FROM botes').get().n, 0);
    assert.equal(db.prepare('SELECT COUNT(*) n FROM participantes').get().n, 0);
    assert.equal(db.prepare('SELECT COUNT(*) n FROM auditoria').get().n, 0);
    assert.equal(db.prepare('SELECT COUNT(*) n FROM sesiones').get().n, 0);
  } finally { await close(); }
});

test('validación de entradas', async () => {
  const { call, close } = await start();
  try {
    const malo = await call('/api/botes', { method: 'POST', body: boteInput({ cuota_centavos: 10 }) });
    assert.equal(malo.status, 400);
    const pin = await call('/api/botes', { method: 'POST', body: boteInput({ pin: '12' }) });
    assert.equal(pin.status, 400);
    const enlace = await call('/api/botes', { method: 'POST', body: boteInput({ enlace_pago: 'javascript:alert(1)' }) });
    assert.equal(enlace.status, 400);
    const plazo = await call('/api/botes', { method: 'POST', body: boteInput({ plazo: 'ayer' }) });
    assert.equal(plazo.status, 400);
  } finally { await close(); }
});


test('el plazo máximo es de 30 días al crear y al editar', async () => {
  const { call, close } = await start();
  try {
    const r = await call('/api/botes', { method: 'POST', body: boteInput({ plazo: new Date(Date.now() + 31 * 86400000).toISOString() }) });
    assert.equal(r.status, 400);
    assert.deepEqual(r.json.campos, ['plazo']);
    const borde = await call('/api/botes', { method: 'POST', body: boteInput({ plazo: new Date(Date.now() + 29 * 86400000).toISOString() }) });
    assert.equal(borde.status, 201);
    const { cookie } = await createWithOrg(call);
    const p = await call('/api/org/bote', { method: 'PATCH', cookie, body: { plazo: new Date(Date.now() + 45 * 86400000).toISOString() } });
    assert.equal(p.status, 400);
    assert.deepEqual(p.json.campos, ['plazo']);
    const ok = await call('/api/org/bote', { method: 'PATCH', cookie, body: { plazo: new Date(Date.now() + 10 * 86400000).toISOString() } });
    assert.equal(ok.status, 200);
  } finally { await close(); }
});

test('admin: sin configurar no deja entrar; con contraseña lista, borra y regenera', async () => {
  const off = await start();
  try {
    const r = await off.call('/api/admin/sesion', { method: 'POST', body: { password: 'loquesea123' } });
    assert.equal(r.status, 503);
    assert.equal(r.json.error, 'admin_no_configurado');
    assert.equal((await off.call('/api/admin/botes')).status, 503);
  } finally { await off.close(); }

  const { call, close } = await start({ adminPassword: 'clave-admin-123' });
  try {
    const b1 = await createWithOrg(call, { titulo: 'Bote uno' });
    const b2 = await createWithOrg(call, { titulo: 'Bote dos' });
    // sin sesión no se ve nada
    assert.equal((await call('/api/admin/botes')).status, 401);
    assert.equal((await call(`/api/admin/botes/${b1.org}`, { method: 'DELETE' })).status, 401);
    // contraseña incorrecta cuenta intentos
    const mal = await call('/api/admin/sesion', { method: 'POST', body: { password: 'otra' } });
    assert.equal(mal.status, 401);
    assert.equal(mal.json.intentos_restantes, 4);
    // login correcto
    const login = await call('/api/admin/sesion', { method: 'POST', body: { password: 'clave-admin-123' } });
    assert.equal(login.status, 200);
    const cookie = login.headers.get('set-cookie').split(';')[0];
    assert.match(login.headers.get('set-cookie'), /HttpOnly/);
    const lista = await call('/api/admin/botes', { cookie });
    assert.equal(lista.status, 200);
    assert.deepEqual(lista.json.botes.map((b) => b.titulo).sort(), ['Bote dos', 'Bote uno']);

    // regenerar enlace: el anterior deja de valer y el nuevo entra con su PIN
    const regen = await call(`/api/admin/botes/${b1.grupo && (await call('/api/bote/' + b1.grupo)).json ? lista.json.botes.find((b) => b.titulo === 'Bote uno').id : ''}/regenerar-enlace`, { method: 'POST', cookie });
    assert.equal(regen.status, 200);
    assert.ok(regen.json.token_organizador);
    const id1 = lista.json.botes.find((b) => b.titulo === 'Bote uno').id;
    const viejo = await call('/api/org/sesion', { method: 'POST', body: { token: b1.org, pin: '123456' } });
    assert.equal(viejo.status, 401);
    const nuevo = await call('/api/org/sesion', { method: 'POST', body: { token: regen.json.token_organizador, pin: '123456' } });
    assert.equal(nuevo.status, 200);

    // reset PIN: PIN nuevo de 6 cifras, el viejo no vale
    const rp = await call(`/api/admin/botes/${id1}/reset-pin`, { method: 'POST', cookie });
    assert.equal(rp.status, 200);
    assert.match(rp.json.pin, /^\d{6}$/);
    const conNuevo = await call('/api/org/sesion', { method: 'POST', body: { token: regen.json.token_organizador, pin: rp.json.pin } });
    assert.equal(conNuevo.status, 200);

    // borrar bote
    const del = await call(`/api/admin/botes/${id1}`, { method: 'DELETE', cookie });
    assert.equal(del.status, 200);
    const lista2 = await call('/api/admin/botes', { cookie });
    assert.deepEqual(lista2.json.botes.map((b) => b.titulo), ['Bote dos']);

    // los cambios de admin quedan en la auditoría del bote borrado no aplica; pero en b2 creamos y comprobamos que el acceso admin por cookie caduca al salir
    const salir = await call('/api/admin/salir', { method: 'POST', cookie });
    assert.equal(salir.status, 200);
    assert.equal((await call('/api/admin/botes', { cookie })).status, 401);
  } finally { await close(); }
});

test('admin: abrir el centro de control como organizador sin PIN', async () => {
  const { call, close } = await start({ adminPassword: 'clave-admin-123' });
  try {
    const b = await createWithOrg(call, { titulo: 'Bote admin-org' });
    const id = (await call('/api/bote/' + b.grupo)).json && (await call('/api/admin/sesion', { method: 'POST', body: { password: 'clave-admin-123' } })).headers.get('set-cookie').split(';')[0];
    const cookieAdmin = id;
    // sin cookie admin no se puede
    const sin = await call(`/api/admin/botes/x/sesion-organizador`, { method: 'POST' });
    assert.equal(sin.status, 401);
    // con cookie admin: hace falta el id real
    const lista = await call('/api/admin/botes', { cookie: cookieAdmin });
    const bote = lista.json.botes.find((x) => x.titulo === 'Bote admin-org');
    const r = await call(`/api/admin/botes/${bote.id}/sesion-organizador`, { method: 'POST', cookie: cookieAdmin });
    assert.equal(r.status, 200);
    const sc = r.headers.get('set-cookie');
    assert.match(sc, /bc_sesion=/);
    assert.match(sc, /HttpOnly/);
    const cookieOrg = sc.split(';')[0];
    // ahora /api/org/bote responde sin PIN
    const org = await call('/api/org/bote', { cookie: cookieOrg });
    assert.equal(org.status, 200);
    assert.equal(org.json.bote.titulo, 'Bote admin-org');
    // la auditoría lo registra con autor admin
    const aud = org.json.auditoria.find((a) => a.accion === 'admin_sesion_organizador');
    assert.ok(aud, 'auditoría admin_sesion_organizador');
    assert.equal(aud.autor, 'admin');
    // bote inexistente
    assert.equal((await call('/api/admin/botes/inexistente123/sesion-organizador', { method: 'POST', cookie: cookieAdmin })).status, 404);
  } finally { await close(); }
});

test('admin: 5 fallos bloquean la contraseña', async () => {
  const { call, close } = await start({ adminPassword: 'clave-admin-123' });
  try {
    for (let i = 0; i < 4; i++) {
      const r = await call('/api/admin/sesion', { method: 'POST', body: { password: 'mala' } });
      assert.equal(r.json.intentos_restantes, 4 - i);
    }
    const q = await call('/api/admin/sesion', { method: 'POST', body: { password: 'mala' } });
    assert.equal(q.json.error, 'credenciales');
    assert.ok(q.json.minutos >= 14);
    const bloqueado = await call('/api/admin/sesion', { method: 'POST', body: { password: 'clave-admin-123' } });
    assert.equal(bloqueado.status, 429);
    assert.equal(bloqueado.json.error, 'bloqueado');
  } finally { await close(); }
});

test('organizador y concepto: se crean, se editan y salen en la vista pública', async () => {
  const { call, close } = await start();
  try {
    const r = await call('/api/botes', { method: 'POST', body: boteInput({ organizador: 'Héctor', concepto: 'Cumple de Marta' }) });
    assert.equal(r.status, 201);
    let pub = await call(`/api/bote/${r.json.token_grupo}`);
    assert.equal(pub.json.organizador, 'Héctor');
    assert.equal(pub.json.concepto, 'Cumple de Marta');
    assert.ok(!('token_organizador' in pub.json));
    const { cookie, grupo } = await createWithOrg(call);
    let pub2 = await call(`/api/bote/${grupo}`);
    assert.equal(pub2.json.organizador, '');
    assert.equal(pub2.json.concepto, '');
    const p = await call('/api/org/bote', { method: 'PATCH', cookie, body: { organizador: 'Carmen', concepto: 'Regalo profe' } });
    assert.equal(p.status, 200);
    assert.equal(p.json.bote.organizador, 'Carmen');
    assert.equal(p.json.bote.concepto, 'Regalo profe');
    pub2 = await call(`/api/bote/${grupo}`);
    assert.equal(pub2.json.organizador, 'Carmen');
    assert.equal(pub2.json.concepto, 'Regalo profe');
    const largo = await call('/api/org/bote', { method: 'PATCH', cookie, body: { organizador: 'x'.repeat(61) } });
    assert.equal(largo.status, 400);
    assert.ok(largo.json.campos.includes('organizador'));
    const largo2 = await call('/api/org/bote', { method: 'PATCH', cookie, body: { concepto: 'x'.repeat(81) } });
    assert.equal(largo2.status, 400);
    assert.ok(largo2.json.campos.includes('concepto'));
  } finally { await close(); }
});

test('unidad de la cuota: persona por defecto, familia/pareja válidas, inválida 400 y editable', async () => {
  const { call, close } = await start();
  try {
    // por defecto: persona
    const r = await call('/api/botes', { method: 'POST', body: boteInput({ participantes: ['Ana'] }) });
    assert.equal(r.status, 201);
    let pub = await call(`/api/bote/${r.json.token_grupo}`);
    assert.equal(pub.json.unidad, 'persona');

    // familia explícita: sale en público y en el panel
    const r2 = await call('/api/botes', { method: 'POST', body: boteInput({ unidad: 'familia', participantes: ['Familia García'] }) });
    assert.equal(r2.status, 201);
    pub = await call(`/api/bote/${r2.json.token_grupo}`);
    assert.equal(pub.json.unidad, 'familia');
    // pareja y grupo también valen
    const r3 = await call('/api/botes', { method: 'POST', body: boteInput({ unidad: 'pareja' }) });
    assert.equal(r3.status, 201);
    const r4 = await call('/api/botes', { method: 'POST', body: boteInput({ unidad: 'grupo' }) });
    assert.equal(r4.status, 201);
    assert.equal((await call(`/api/bote/${r4.json.token_grupo}`)).json.unidad, 'grupo');

    // valor inválido → 400 con campo unidad
    const mal = await call('/api/botes', { method: 'POST', body: boteInput({ unidad: 'pueblo' }) });
    assert.equal(mal.status, 400);
    assert.ok(mal.json.campos.includes('unidad'));

    // el organizador puede cambiarla y se refleja en público y panel
    const { cookie, grupo } = await createWithOrg(call, { unidad: 'persona' });
    const patch = await call('/api/org/bote', { method: 'PATCH', cookie, body: { unidad: 'pareja' } });
    assert.equal(patch.status, 200);
    assert.equal(patch.json.bote.unidad, 'pareja');
    pub = await call(`/api/bote/${grupo}`);
    assert.equal(pub.json.unidad, 'pareja');
    const malPatch = await call('/api/org/bote', { method: 'PATCH', cookie, body: { unidad: 'nada' } });
    assert.equal(malPatch.status, 400);

    // los mensajes de servidor usan la unidad (ya marcada No paga / duplicado)
    const b = await call('/api/botes', { method: 'POST', body: boteInput({ unidad: 'familia', participantes: ['Familia Ruiz'] }) });
    const tok = b.json.token_grupo;
    const fam = (await call(`/api/bote/${tok}`)).json.participantes[0];
    assert.equal((await call(`/api/bote/${tok}/apuntarse`, { method: 'POST', body: { nombre: 'familia ruiz' } })).status, 409);
    const login = await call('/api/org/sesion', { method: 'POST', body: { token: b.json.token_organizador, pin: '123456' } });
    const ck = login.headers.get('set-cookie').split(';')[0];
    assert.equal((await call(`/api/org/participantes/${fam.id}`, { method: 'PATCH', cookie: ck, body: { estado: 'no_paga' } })).status, 200);
    const aviso = await call(`/api/bote/${tok}/avisos`, { method: 'POST', body: { participante_id: fam.id, metodo: 'bizum' } });
    assert.equal(aviso.status, 409);
    assert.match(aviso.json.mensaje, /Esta familia está marcada como «No paga»/);

    // unidad grupo: concordancia en masculino y plural del tope
    const g = await call('/api/botes', { method: 'POST', body: boteInput({ unidad: 'grupo', participantes: ['Grupo Rojo'] }) });
    const gtok = g.json.token_grupo;
    const gr = (await call(`/api/bote/${gtok}`)).json.participantes[0];
    const glogin = await call('/api/org/sesion', { method: 'POST', body: { token: g.json.token_organizador, pin: '123456' } });
    const gck = glogin.headers.get('set-cookie').split(';')[0];
    assert.equal((await call(`/api/org/participantes/${gr.id}`, { method: 'PATCH', cookie: gck, body: { estado: 'no_paga' } })).status, 200);
    const gaviso = await call(`/api/bote/${gtok}/avisos`, { method: 'POST', body: { participante_id: gr.id, metodo: 'bizum' } });
    assert.equal(gaviso.status, 409);
    assert.match(gaviso.json.mensaje, /^Este grupo está marcado como «No paga»/);
    const gnp = await call(`/api/bote/${gtok}/no-paga`, { method: 'POST', body: { participante_id: gr.id } });
    assert.equal(gnp.status, 409);
    assert.match(gnp.json.mensaje, /^Este grupo ya está marcado como «No paga»/);
    const segundo = (await call('/api/botes', { method: 'POST', body: boteInput({ unidad: 'grupo', participantes: ['Grupo Azul'] }) }));
    const stok2 = segundo.json.token_grupo;
    const az = (await call(`/api/bote/${stok2}`)).json.participantes[0];
    await call(`/api/bote/${stok2}/avisos`, { method: 'POST', body: { participante_id: az.id, metodo: 'bizum' } });
    const dup = await call(`/api/bote/${stok2}/avisos`, { method: 'POST', body: { participante_id: az.id, metodo: 'bizum' } });
    assert.equal(dup.status, 409);
    assert.match(dup.json.mensaje, /^Otro grupo ya avisó/);
  } finally { await close(); }
});

test('autoapuntado: crea participante, rechaza duplicados y respeta el tope de 50', async () => {
  // esta prueba hace 50 altas seguidas: subimos el límite por IP solo aquí
  const { call, close } = await start({ rateLimits: { apuntarse: { max: 100 } } });
  try {
    const r = await call('/api/botes', { method: 'POST', body: boteInput({ participantes: [] }) });
    const grupo = r.json.token_grupo;
    const a = await call(`/api/bote/${grupo}/apuntarse`, { method: 'POST', body: { nombre: '  Núria  ' } });
    assert.equal(a.status, 201);
    assert.equal(a.json.participante.nombre, 'Núria');
    assert.equal(a.json.participante.estado, 'pendiente');
    assert.equal(a.json.participante.apuntado, true);
    // duplicado normalizado (tildes/mayúsculas/espacios)
    const dup = await call(`/api/bote/${grupo}/apuntarse`, { method: 'POST', body: { nombre: 'nuria' } });
    assert.equal(dup.status, 409);
    assert.equal(dup.json.error, 'ya_existe');
    // nombre vacío o demasiado largo
    assert.equal((await call(`/api/bote/${grupo}/apuntarse`, { method: 'POST', body: { nombre: '   ' } })).status, 400);
    assert.equal((await call(`/api/bote/${grupo}/apuntarse`, { method: 'POST', body: { nombre: 'x'.repeat(61) } })).status, 400);
    // tope 50
    for (let i = 1; i < 50; i++) {
      const x = await call(`/api/bote/${grupo}/apuntarse`, { method: 'POST', body: { nombre: 'Persona ' + i } });
      assert.equal(x.status, 201);
    }
    const lleno = await call(`/api/bote/${grupo}/apuntarse`, { method: 'POST', body: { nombre: 'Sobra' } });
    assert.equal(lleno.status, 409);
    assert.equal(lleno.json.error, 'lleno');
    const pub = await call(`/api/bote/${grupo}`);
    assert.equal(pub.json.counts.total, 50);
    // se apuntó queda en auditoría y el panel lo ve
    const login = await call('/api/org/sesion', { method: 'POST', body: { token: r.json.token_organizador, pin: '123456' } });
    const cookie = login.headers.get('set-cookie').split(';')[0];
    const org = await call('/api/org/bote', { cookie });
    assert.ok(org.json.auditoria.some((x) => x.accion === 'participante_apuntado' && /Núria/.test(x.detalle)));
    assert.equal(org.json.participantes[0].apuntado, true);
    // token inválido
    assert.equal((await call('/api/bote/noexiste12345/apuntarse', { method: 'POST', body: { nombre: 'Ana' } })).status, 404);
  } finally { await close(); }
});

test('límite por IP: crear bote devuelve 429 con Retry-After', async () => {
  const { call, close } = await start({ rateLimits: { crear: { max: 3 } } });
  try {
    for (let i = 0; i < 3; i++) {
      const r = await call('/api/botes', { method: 'POST', body: boteInput({ participantes: [] }) });
      assert.equal(r.status, 201, 'creación ' + i);
    }
    const cortado = await call('/api/botes', { method: 'POST', body: boteInput({ participantes: [] }) });
    assert.equal(cortado.status, 429);
    assert.equal(cortado.json.error, 'rate_limit');
    assert.ok(cortado.json.reintentar_en > 0);
    assert.match(cortado.headers.get('retry-after'), /^\d+$/);
  } finally { await close(); }
});

test('límite por IP: avisos de pago devuelven 429 y no cambian el estado', async () => {
  const { call, close } = await start({ rateLimits: { avisos: { max: 2 } } });
  try {
    const r = await call('/api/botes', { method: 'POST', body: boteInput() });
    assert.equal(r.status, 201);
    const token = r.json.token_grupo;
    const pub = await call(`/api/bote/${token}`);
    const ids = pub.json.participantes.map((p) => p.id);
    assert.equal((await call(`/api/bote/${token}/avisos`, { method: 'POST', body: { participante_id: ids[0], metodo: 'bizum' } })).status, 200);
    assert.equal((await call(`/api/bote/${token}/avisos`, { method: 'POST', body: { participante_id: ids[1], metodo: 'bizum' } })).status, 200);
    const bloqueado = await call(`/api/bote/${token}/avisos`, { method: 'POST', body: { participante_id: ids[2], metodo: 'bizum' } });
    assert.equal(bloqueado.status, 429);
    assert.equal(bloqueado.json.error, 'rate_limit');
    const despues = await call(`/api/bote/${token}`);
    assert.equal(despues.json.participantes.find((p) => p.id === ids[2]).estado, 'pendiente');
  } finally { await close(); }
});

test('límite por IP: login de organizador devuelve 429 aunque el PIN sea correcto', async () => {
  const { call, close } = await start({ rateLimits: { login: { max: 2 } } });
  try {
    const r = await call('/api/botes', { method: 'POST', body: boteInput({ participantes: [] }) });
    assert.equal(r.status, 201);
    const tok = r.json.token_organizador;
    assert.equal((await call('/api/org/sesion', { method: 'POST', body: { token: tok, pin: '000000' } })).status, 401);
    assert.equal((await call('/api/org/sesion', { method: 'POST', body: { token: tok, pin: '000000' } })).status, 401);
    const loginCortado = await call('/api/org/sesion', { method: 'POST', body: { token: tok, pin: '123456' } });
    assert.equal(loginCortado.status, 429);
    assert.equal(loginCortado.json.error, 'rate_limit');
  } finally { await close(); }
});

test('cabeceras de seguridad en API y HTML', async () => {
  const { call, close } = await start();
  try {
    const api = await call('/api/salud');
    for (const h of ['x-content-type-options', 'referrer-policy', 'x-frame-options', 'content-security-policy']) {
      assert.ok(api.headers.get(h), 'falta ' + h);
    }
    assert.match(api.headers.get('content-security-policy'), /default-src 'self'/);
    assert.equal(api.headers.get('x-frame-options'), 'DENY');
    const r = await call('/');
    // api.test no sirve estáticos (publicDir null): 404 también debe llevar cabeceras
    assert.ok(r.headers.get('x-frame-options'));
    assert.ok(r.headers.get('content-security-policy'));
  } finally { await close(); }
});

test('límite por IP: exención por lista de IPs', async () => {
  const { call, close } = await start({
    rateLimits: { crear: { max: 1 } },
    exemptIps: ['127.0.0.1'],
  });
  try {
    assert.equal((await call('/api/botes', { method: 'POST', body: boteInput({ participantes: [] }) })).status, 201);
    assert.equal((await call('/api/botes', { method: 'POST', body: boteInput({ participantes: [] }) })).status, 201);
    assert.equal((await call('/api/botes', { method: 'POST', body: boteInput({ participantes: [] }) })).status, 201);
  } finally { await close(); }
});

test('límite por IP: sesión de admin u organizador no se limita', async () => {
  const { call, close } = await start({
    adminPassword: 'clave-admin-123',
    rateLimits: { avisos: { max: 1 } },
  });
  try {
    const r = await call('/api/botes', { method: 'POST', body: boteInput() });
    assert.equal(r.status, 201);
    const token = r.json.token_grupo;
    const pub = await call(`/api/bote/${token}`);
    const [p1, p2, p3] = pub.json.participantes.map((p) => p.id);

    // 1er aviso sin sesión: pasa; 2º sin sesión: cortado
    assert.equal((await call(`/api/bote/${token}/avisos`, { method: 'POST', body: { participante_id: p1, metodo: 'bizum' } })).status, 200);
    const cortado = await call(`/api/bote/${token}/avisos`, { method: 'POST', body: { participante_id: p2, metodo: 'bizum' } });
    assert.equal(cortado.status, 429);
    assert.equal(cortado.json.error, 'rate_limit');
    // el participante no ha cambiado de estado
    const tras = await call(`/api/bote/${token}`);
    assert.equal(tras.json.participantes.find((x) => x.id === p2).estado, 'pendiente');

    // con cookie de organizador, el mismo aviso pasa
    const loginOrg = await call('/api/org/sesion', { method: 'POST', body: { token: r.json.token_organizador, pin: '123456' } });
    const cookieOrg = loginOrg.headers.get('set-cookie').split(';')[0];
    const conOrg = await call(`/api/bote/${token}/avisos`, { method: 'POST', body: { participante_id: p2, metodo: 'bizum' }, cookie: cookieOrg });
    assert.equal(conOrg.status, 200);

    // y con cookie de admin, el tercero también
    const loginAdmin = await call('/api/admin/sesion', { method: 'POST', body: { password: 'clave-admin-123' } });
    const cookieAdmin = loginAdmin.headers.get('set-cookie').split(';')[0];
    const conAdmin = await call(`/api/bote/${token}/avisos`, { method: 'POST', body: { participante_id: p3, metodo: 'efectivo' }, cookie: cookieAdmin });
    assert.equal(conAdmin.status, 200);
  } finally { await close(); }
});

test('límite por IP: sin lista de exenciones no exime a 127.0.0.1', async () => {
  const { call, close } = await start({ rateLimits: { crear: { max: 1 } } });
  try {
    assert.equal((await call('/api/botes', { method: 'POST', body: boteInput({ participantes: [] }) })).status, 201);
    assert.equal((await call('/api/botes', { method: 'POST', body: boteInput({ participantes: [] }) })).status, 429);
  } finally { await close(); }
});

test('métodos de pago: el organizador elige cómo cobrar y el aviso solo acepta esos', async () => {
  const { call, close } = await start();
  try {
    // sin métodos no se crea
    const sin = await call('/api/botes', { method: 'POST', body: boteInput({ metodos: [] }) });
    assert.equal(sin.status, 400);
    // bizum sin teléfono no vale
    const sinBizum = await call('/api/botes', { method: 'POST', body: boteInput({ metodos: ['bizum'], bizum: '' }) });
    assert.equal(sinBizum.status, 400);
    // transferencia sin IBAN no vale
    const sinIban = await call('/api/botes', { method: 'POST', body: boteInput({ metodos: ['transferencia'], iban: '' }) });
    assert.equal(sinIban.status, 400);
    // enlace sin URL no vale
    const sinEnlace = await call('/api/botes', { method: 'POST', body: boteInput({ metodos: ['enlace'], enlace_pago: '' }) });
    assert.equal(sinEnlace.status, 400);

    // bote solo efectivo y transferencia con IBAN
    const r = await call('/api/botes', {
      method: 'POST',
      body: boteInput({ metodos: ['efectivo', 'transferencia'], iban: 'es00 0000 0000 0000 0000 0000', bizum: '', enlace_pago: '' }),
    });
    assert.equal(r.status, 201);
    const grupo = r.json.token_grupo;
    const pub = await call(`/api/bote/${grupo}`);
    assert.equal(pub.json.metodos, 'efectivo,transferencia');
    assert.equal(pub.json.iban, 'ES00' + '0'.repeat(20));
    const pid = pub.json.participantes[0].id;

    // bizum no aceptado aunque antes valiera
    assert.equal((await call(`/api/bote/${grupo}/avisos`, { method: 'POST', body: { participante_id: pid, metodo: 'bizum' } })).status, 400);
    assert.equal((await call(`/api/bote/${grupo}/avisos`, { method: 'POST', body: { participante_id: pid, metodo: 'enlace' } })).status, 400);
    // efectivo sí
    assert.equal((await call(`/api/bote/${grupo}/avisos`, { method: 'POST', body: { participante_id: pid, metodo: 'efectivo' } })).status, 200);

    // editar bote: no se puede quitar todo ni dejar transferencia sin IBAN
    const login = await call('/api/org/sesion', { method: 'POST', body: { token: r.json.token_organizador, pin: '123456' } });
    const cookie = login.headers.get('set-cookie').split(';')[0];
    assert.equal((await call('/api/org/bote', { method: 'PATCH', cookie, body: { metodos: [] } })).status, 400);
    assert.equal((await call('/api/org/bote', { method: 'PATCH', cookie, body: { metodos: ['transferencia'], iban: '' } })).status, 400);
    const ok = await call('/api/org/bote', { method: 'PATCH', cookie, body: { metodos: ['efectivo'] } });
    assert.equal(ok.status, 200);
    assert.equal(ok.json.bote.metodos, 'efectivo');
  } finally { await close(); }
});

test('rechazar un aviso marca «aviso rechazado» y no «editado por el organizador»', async () => {
  const { call, close } = await start();
  try {
    const { grupo, cookie } = await createWithOrg(call);
    const pub = await call(`/api/bote/${grupo}`);
    const pid = pub.json.participantes[0].id;
    assert.equal((await call(`/api/bote/${grupo}/avisos`, { method: 'POST', body: { participante_id: pid, metodo: 'bizum' } })).status, 200);
    const rej = await call(`/api/org/participantes/${pid}/rechazar`, { method: 'POST', cookie });
    assert.equal(rej.status, 200);
    let p = (await call(`/api/bote/${grupo}`)).json.participantes.find((x) => x.id === pid);
    assert.equal(p.estado, 'pendiente');
    assert.equal(p.aviso_rechazado, true);
    assert.equal(p.editado_por_organizador, false);
    // al volver a avisar se limpia
    assert.equal((await call(`/api/bote/${grupo}/avisos`, { method: 'POST', body: { participante_id: pid, metodo: 'bizum' } })).status, 200);
    p = (await call(`/api/bote/${grupo}`)).json.participantes.find((x) => x.id === pid);
    assert.equal(p.aviso_rechazado, false);
  } finally { await close(); }
});

test('cerrar el bote: finalizar bloquea avisos y altas, la vista pública lo refleja y reabrir lo deshace', async () => {
  const { call, close } = await start();
  try {
    const { grupo, cookie } = await createWithOrg(call);
    const pub = await call(`/api/bote/${grupo}`);
    assert.equal(pub.json.cerrado_en, null);
    // reabrir un bote abierto no vale
    assert.equal((await call('/api/org/bote/reabrir', { method: 'POST', cookie })).status, 409);

    const fin = await call('/api/org/bote/finalizar', { method: 'POST', cookie });
    assert.equal(fin.status, 200);
    assert.ok(fin.json.bote.cerrado_en);

    const tras = await call(`/api/bote/${grupo}`);
    assert.ok(tras.json.cerrado_en);
    const pid = tras.json.participantes[0].id;
    // aviso de pago bloqueado
    const av = await call(`/api/bote/${grupo}/avisos`, { method: 'POST', body: { participante_id: pid, metodo: 'bizum' } });
    assert.equal(av.status, 409);
    assert.equal(av.json.error, 'cerrado');
    // no paga bloqueado
    const np = await call(`/api/bote/${grupo}/no-paga`, { method: 'POST', body: { participante_id: pid } });
    assert.equal(np.status, 409);
    assert.equal(np.json.error, 'cerrado');
    // apuntarse bloqueado
    const ap = await call(`/api/bote/${grupo}/apuntarse`, { method: 'POST', body: { nombres: ['Nueva'] } });
    assert.equal(ap.status, 409);
    assert.equal(ap.json.error, 'cerrado');
    // no ha cambiado nada
    const intacto = await call(`/api/bote/${grupo}`);
    assert.equal(intacto.json.participantes[0].estado, 'pendiente');
    assert.equal(intacto.json.counts.total, 3);

    // finalizar dos veces no vale
    assert.equal((await call('/api/org/bote/finalizar', { method: 'POST', cookie })).status, 409);

    // reabrir
    const re = await call('/api/org/bote/reabrir', { method: 'POST', cookie });
    assert.equal(re.status, 200);
    assert.equal(re.json.bote.cerrado_en, null);
    assert.equal((await call(`/api/bote/${grupo}/avisos`, { method: 'POST', body: { participante_id: pid, metodo: 'bizum' } })).status, 200);

    // el historial recoge ambos movimientos
    const org = await call('/api/org/bote', { cookie });
    const acciones = org.json.auditoria.map((x) => x.accion);
    assert.ok(acciones.includes('bote_finalizado'));
    assert.ok(acciones.includes('bote_reabierto'));
  } finally { await close(); }
});
