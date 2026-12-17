// Prueba de uso real: arranca el servidor de verdad con datos temporales
// (igual que en producción) y recorre los flujos principales por HTTP.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');

function puertoLibre() {
  return new Promise((resolve, reject) => {
    const s = net.createServer();
    s.once('error', reject);
    s.listen(0, '127.0.0.1', () => {
      const { port } = s.address();
      s.close(() => resolve(port));
    });
  });
}

const dormir = (ms) => new Promise((r) => setTimeout(r, ms));

async function arrancar() {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bc-uso-'));
  const port = await puertoLibre();
  const base = `http://127.0.0.1:${port}`;
  const srv = spawn(process.execPath, ['server/server.js'], {
    cwd: root,
    env: {
      ...process.env,
      DATA_DIR: dataDir,
      PORT: String(port),
      ADMIN_PASSWORD: 'clave-admin-de-uso',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let salida = '';
  srv.stdout.on('data', (d) => { salida += d; });
  srv.stderr.on('data', (d) => { salida += d; });
  let listo = false;
  for (let i = 0; i < 80; i++) {
    try {
      const r = await fetch(`${base}/api/salud`);
      if (r.ok) { listo = true; break; }
    } catch { /* aún arrancando */ }
    await dormir(100);
  }
  if (!listo) {
    srv.kill();
    fs.rmSync(dataDir, { recursive: true, force: true });
    throw new Error('El servidor no arrancó:\n' + salida);
  }
  const parar = async () => {
    srv.kill('SIGTERM');
    await dormir(150);
    fs.rmSync(dataDir, { recursive: true, force: true });
  };
  return { base, dataDir, parar, salida: () => salida };
}

const json = async (res) => {
  const text = await res.text();
  try { return JSON.parse(text); } catch { return null; }
};

test('prueba de uso real: servidor real, demo, unidades, tope y plazo vencido', async (t) => {
  const { base, dataDir, parar } = await arrancar();
  t.after(parar);

  const api = async (ruta, { method = 'GET', body, cookie } = {}) => {
    const res = await fetch(base + ruta, {
      method,
      headers: {
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(cookie ? { Cookie: cookie } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    return { status: res.status, json: await json(res), res };
  };

  const plazo = () => new Date(Date.now() + 24 * 3600 * 1000).toISOString();

  await t.test('arranque: salud, assets versionados y demo coherente', async () => {
    const salud = await api('/api/salud');
    assert.equal(salud.status, 200);
    assert.deepEqual(salud.json, { ok: true, servicio: 'boteclaro' });

    const html = await (await fetch(base + '/')).text();
    assert.match(html, /app\.js\?v=\d+-\d+/);

    const demoRef = await api('/api/demo');
    assert.equal(demoRef.status, 200);
    const demo = await api(`/api/bote/${demoRef.json.token_grupo}`);
    assert.equal(demo.status, 200);
    assert.equal(demo.json.unidad, 'persona');
    assert.equal(demo.json.counts.total, 9);
    assert.match(demo.json.descripcion, /Cada persona pone 15 €/);
    assert.doesNotMatch(demo.json.descripcion, /Cada familia/);
  });

  const unidades = [
    { key: 'persona', uni: 'persona', plural: 'personas', esta: 'Esta', otra: 'Otra', marcada: 'marcada' },
    { key: 'familia', uni: 'familia', plural: 'familias', esta: 'Esta', otra: 'Otra', marcada: 'marcada' },
    { key: 'pareja', uni: 'pareja', plural: 'parejas', esta: 'Esta', otra: 'Otra', marcada: 'marcada' },
    { key: 'grupo', uni: 'grupo', plural: 'grupos', esta: 'Este', otra: 'Otro', marcada: 'marcado' },
  ];

  await t.test('unidades: concordancia de los mensajes del servidor y tope de 50', async () => {
    for (const u of unidades) {
      const relleno = Array.from({ length: 48 }, (_, i) => `Relleno ${i + 1}`);
      const creado = await api('/api/botes', {
        method: 'POST',
        body: {
          titulo: `Uso ${u.key}`, descripcion: '', cuota_centavos: 1000, plazo: plazo(),
          unidad: u.key, pin: '123456', participantes: ['Primero', 'Segundo', ...relleno],
          metodos: ['bizum'], bizum: '600 123 456',
        },
      });
      assert.equal(creado.status, 201, JSON.stringify(creado.json));
      const tok = creado.json.token_grupo;

      const login = await api('/api/org/sesion', {
        method: 'POST', body: { token: creado.json.token_organizador, pin: '123456' },
      });
      assert.equal(login.status, 200);
      const cookie = login.res.headers.get('set-cookie').split(';')[0];

      const pub = await api(`/api/bote/${tok}`);
      assert.equal(pub.status, 200);
      assert.equal(pub.json.participantes.length, 50);
      const primero = pub.json.participantes.find((p) => p.nombre === 'Primero');
      const segundo = pub.json.participantes.find((p) => p.nombre === 'Segundo');

      assert.equal((await api(`/api/org/participantes/${primero.id}`, {
        method: 'PATCH', cookie, body: { estado: 'no_paga' },
      })).status, 200);

      // Avisar a quien está marcado «No paga»
      const avNoPaga = await api(`/api/bote/${tok}/avisos`, {
        method: 'POST', body: { participante_id: primero.id, metodo: 'bizum' },
      });
      assert.equal(avNoPaga.status, 409);
      assert.equal(avNoPaga.json.mensaje, `${u.esta} ${u.uni} está ${u.marcada} como «No paga» en este bote.`);

      // Volver a declarar «No paga»
      const npDup = await api(`/api/bote/${tok}/no-paga`, {
        method: 'POST', body: { participante_id: primero.id },
      });
      assert.equal(npDup.status, 409);
      assert.equal(npDup.json.mensaje, `${u.esta} ${u.uni} ya está ${u.marcada} como «No paga».`);

      // Aviso duplicado
      assert.equal((await api(`/api/bote/${tok}/avisos`, {
        method: 'POST', body: { participante_id: segundo.id, metodo: 'bizum' },
      })).status, 200);
      const dup = await api(`/api/bote/${tok}/avisos`, {
        method: 'POST', body: { participante_id: segundo.id, metodo: 'bizum' },
      });
      assert.equal(dup.status, 409);
      assert.equal(dup.json.mensaje, `${u.otra} ${u.uni} ya avisó de este pago. El organizador lo está revisando.`);

      // Tope de 50 con el plural de la unidad
      const lleno = await api(`/api/bote/${tok}/apuntarse`, {
        method: 'POST', body: { nombre: 'Sobra' },
      });
      assert.equal(lleno.status, 409);
      assert.equal(lleno.json.error, 'lleno');
      assert.equal(lleno.json.mensaje, `La lista está llena (50 ${u.plural} como máximo).`);
    }
  });

  await t.test('orden: los nombres pegados en bloque salen en el orden escrito', async () => {
    const nombres = ['Zoe', 'Ana', 'Marta', 'Luis', 'Bea', 'Carlos', 'Nuria', 'Iván', 'Olga', 'Pablo'];
    const creado = await api('/api/botes', {
      method: 'POST',
      body: {
        titulo: 'Uso orden', descripcion: '', cuota_centavos: 1000, plazo: plazo(),
        pin: '123456', participantes: nombres, metodos: ['bizum'], bizum: '600 123 456',
      },
    });
    assert.equal(creado.status, 201);
    const pub = await api(`/api/bote/${creado.json.token_grupo}`);
    const orden = pub.json.participantes.map((p) => p.nombre);
    assert.deepEqual(orden, nombres);
  });

  await t.test('plazo vencido: el aviso se marca «fuera de plazo» y queda en auditoría', async () => {
    const creado = await api('/api/botes', {
      method: 'POST',
      body: {
        titulo: 'Uso plazo vencido', descripcion: '', cuota_centavos: 1000, plazo: plazo(),
        pin: '123456', participantes: ['Tarde'], metodos: ['bizum'], bizum: '600 123 456',
      },
    });
    assert.equal(creado.status, 201);
    const tok = creado.json.token_grupo;

    // El servidor no permite crear con plazo pasado, así que lo vencemos en la base
    const db = new DatabaseSync(path.join(dataDir, 'boteclaro.db'));
    try {
      db.prepare('UPDATE botes SET plazo = ? WHERE titulo = ?')
        .run(new Date(Date.now() - 60_000).toISOString(), 'Uso plazo vencido');
    } finally { db.close(); }

    const pub = await api(`/api/bote/${tok}`);
    const tarde = pub.json.participantes.find((p) => p.nombre === 'Tarde');
    const aviso = await api(`/api/bote/${tok}/avisos`, {
      method: 'POST', body: { participante_id: tarde.id, metodo: 'bizum' },
    });
    assert.equal(aviso.status, 200);

    const pub2 = await api(`/api/bote/${tok}`);
    const tarde2 = pub2.json.participantes.find((p) => p.nombre === 'Tarde');
    assert.equal(tarde2.aviso_fuera_plazo, true);

    const login = await api('/api/org/sesion', {
      method: 'POST', body: { token: creado.json.token_organizador, pin: '123456' },
    });
    const cookie = login.res.headers.get('set-cookie').split(';')[0];
    const org = await api('/api/org/bote', { cookie });
    assert.equal(org.status, 200);
    assert.ok(org.json.auditoria.some((a) => /fuera de plazo/.test(a.detalle)),
      'la auditoría debe recoger «fuera de plazo»');
  });
});
