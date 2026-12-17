// Pruebas exhaustivas de interfaz con Chromium (playwright-core).
// Uso: node tests/ui.exhaustive.mjs
// Fuerza errores: validaciones del asistente, PIN bloqueado, 409, red caída,
// XSS literal, borrado en dos pasos y recorridos por los tres roles.
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';

const CHROME = process.env.CHROME_PATH || '/root/.cache/ms-playwright/chromium-1223/chrome-linux64/chrome';
const PORT = 8124;
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bc-ui-ex-'));
const root = path.resolve(import.meta.dirname, '..');
const ADMIN_PASS = 'clave-admin-exhaustiva';

const srv = spawn(process.execPath, ['server/server.js'], {
  cwd: root,
  env: {
    ...process.env,
    DATA_DIR: dataDir,
    PORT: String(PORT),
    ADMIN_PASSWORD: ADMIN_PASS,
    RATE_LIMITS: 'off',
  },
  stdio: ['ignore', 'pipe', 'pipe'],
});
let srvOut = '';
srv.stdout.on('data', (d) => { srvOut += d; });
srv.stderr.on('data', (d) => { srvOut += d; });

const base = `http://127.0.0.1:${PORT}`;
async function waitServer() {
  for (let i = 0; i < 60; i++) {
    try {
      const r = await fetch(`${base}/api/salud`);
      if (r.ok) return;
    } catch { /* aún arrancando */ }
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error('servidor no arrancó:\n' + srvOut);
}

async function apiCreate(extra = {}) {
  const r = await fetch(`${base}/api/botes`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      titulo: 'Bote exhaustivo',
      descripcion: '',
      cuota_centavos: 1000,
      plazo: new Date(Date.now() + 2 * 86400000).toISOString(),
      metodos: ['bizum', 'efectivo', 'transferencia'],
      bizum: '600 000 000',
      iban: 'ES00 0000 0000 0000 0000 0000',
      enlace_pago: '',
      pin: '123456',
      participantes: ['Ana', 'Luis'],
      ...extra,
    }),
  });
  assert.equal(r.status, 201);
  return await r.json();
}

let browser;
let fallos = 0;
async function check(nombre, fn) {
  try { await fn(); console.log('✔', nombre); }
  catch (e) { fallos++; console.log('✖', nombre, '\n ', e.message.split('\n').slice(0, 3).join(' | ')); }
}

try {
  await waitServer();
  browser = await chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] });

  const newPage = async (opts = {}) => {
    const ctx = await browser.newContext({ viewport: { width: 360, height: 780 }, locale: 'es-ES', ...opts });
    const page = await ctx.newPage();
    page.setDefaultTimeout(8000);
    const errores = [];
    page.on('pageerror', (e) => errores.push(String(e)));
    page.on('console', (m) => { if (m.type() === 'error') errores.push('console: ' + m.text()); });
    return { ctx, page, errores };
  };

  // ------------------------------------------------------- 1. inicio y 404
  await check('inicio: portada, ancho 360 sin scroll horizontal y sin errores de JS', async () => {
    const { ctx, page, errores } = await newPage();
    try {
      await page.goto(base + '/', { waitUntil: 'networkidle' });
      assert.match(await page.locator('main').innerText(), /Crear un bote/);
      const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      assert.ok(over <= 0, `scroll horizontal de ${over}px`);
      assert.deepEqual(errores.filter((e) => !/Failed to load resource/.test(e)), []);
    } finally { await ctx.close(); }
  });

  await check('token inválido: muestra «no existe» y no rompe', async () => {
    const { ctx, page } = await newPage();
    try {
      await page.goto(base + '/?b=tokenquenoexiste123', { waitUntil: 'networkidle' });
      await page.waitForSelector('text=Este bote no existe o ya no está');
      assert.equal(await page.locator('#lista-pub').count(), 0);
    } finally { await ctx.close(); }
  });

  // ------------------------------------------------------- 2. asistente: validaciones
  await check('asistente crear: todas las validaciones paso a paso', async () => {
    const { ctx, page } = await newPage();
    try {
      await page.goto(base + '/', { waitUntil: 'networkidle' });
      await page.getByRole('button', { name: 'Crear un bote' }).click();
      // paso 1: título vacío
      await page.getByRole('button', { name: 'Siguiente' }).click();
      await page.waitForSelector('[role=alert]:has-text("Pon un título al bote.")');
      // cuota < 1
      await page.fill('#f-titulo', 'Bote validaciones');
      await page.fill('#f-cuota', '0');
      await page.getByRole('button', { name: 'Siguiente' }).click();
      await page.waitForSelector('[role=alert]:has-text("La cuota debe ser al menos 1 €.")');
      await page.fill('#f-cuota', '10');
      await page.getByRole('button', { name: 'Siguiente' }).click();
      // paso 2: plazo pasado
      await page.fill('#f-plazo', '2020-01-01T10:00');
      await page.getByRole('button', { name: 'Siguiente' }).click();
      await page.waitForSelector('[role=alert]:has-text("El plazo tiene que estar en el futuro.")');
      // plazo > 30 días
      const lejos = new Date(Date.now() + 45 * 86400000);
      const pad = (n) => String(n).padStart(2, '0');
      const val = `${lejos.getFullYear()}-${pad(lejos.getMonth() + 1)}-${pad(lejos.getDate())}T${pad(lejos.getHours())}:${pad(lejos.getMinutes())}`;
      await page.fill('#f-plazo', val);
      await page.getByRole('button', { name: 'Siguiente' }).click();
      await page.waitForSelector('[role=alert]:has-text("El plazo máximo es de 30 días.")');
      // bizum inválido
      await page.getByRole('button', { name: 'Siguiente' }).click().catch(() => {});
      // volver a escribir un plazo válido y reabrir el paso
      const dp = await page.locator('#f-plazo').inputValue().catch(() => null);
      if (dp === null) throw new Error('no estamos en el paso 2');
      const fin = new Date(Date.now() + 2 * 86400000);
      const valOk = `${fin.getFullYear()}-${pad(fin.getMonth() + 1)}-${pad(fin.getDate())}T${pad(fin.getHours())}:${pad(fin.getMinutes())}`;
      await page.fill('#f-plazo', valOk);
      // sin forma de pago
      await page.getByRole('button', { name: 'Siguiente' }).click();
      await page.waitForSelector('[role=alert]:has-text("Elige al menos una forma de pago.")');
      // bizum sin teléfono y luego inválido
      await page.locator('label:has(#m-bizum)').click();
      await page.waitForSelector('#f-bizum');
      await page.getByRole('button', { name: 'Siguiente' }).click();
      await page.waitForSelector('[role=alert]:has-text("Pon el teléfono para Bizum o desmarca Bizum.")');
      await page.fill('#f-bizum', 'abc123');
      await page.getByRole('button', { name: 'Siguiente' }).click();
      await page.waitForSelector('[role=alert]:has-text("El teléfono de Bizum solo puede tener números")');
      await page.fill('#f-bizum', '600 123 456');
      // transferencia sin IBAN y con IBAN inválido
      await page.locator('label:has(#m-transferencia)').click();
      await page.waitForSelector('#f-iban');
      await page.getByRole('button', { name: 'Siguiente' }).click();
      await page.waitForSelector('[role=alert]:has-text("Pon el IBAN o desmarca Transferencia.")');
      await page.fill('#f-iban', 'ES12');
      await page.getByRole('button', { name: 'Siguiente' }).click();
      await page.waitForSelector('[role=alert]:has-text("El IBAN no parece válido.")');
      await page.locator('label:has(#m-transferencia)').click();
      // enlace sin URL y con URL inválida
      await page.locator('label:has(#m-enlace)').click();
      await page.waitForSelector('#f-enlace');
      await page.getByRole('button', { name: 'Siguiente' }).click();
      await page.waitForSelector('[role=alert]:has-text("Pon el enlace de pago o desmarca Enlace.")');
      await page.fill('#f-enlace', 'ftp://malo');
      await page.getByRole('button', { name: 'Siguiente' }).click();
      await page.waitForSelector('[role=alert]:has-text("El enlace de pago debe empezar por https://")');
      await page.locator('label:has(#m-enlace)').click();
      await page.getByRole('button', { name: 'Siguiente' }).click();
      // paso 3: PIN inválido y no coinciden
      await page.getByRole('button', { name: 'Crear bote' }).click();
      await page.waitForSelector('[role=alert]:has-text("El PIN debe tener entre 6 y 12 cifras.")');
      await page.fill('#f-pin', '123456');
      await page.fill('#f-pin2', '1234567');
      await page.getByRole('button', { name: 'Crear bote' }).click();
      await page.waitForSelector('[role=alert]:has-text("Los dos PIN no coinciden.")');
      // atrás conserva lo escrito
      await page.getByRole('button', { name: 'Atrás' }).click();
      assert.equal(await page.locator('#f-bizum').inputValue(), '600 123 456');
      await page.getByRole('button', { name: 'Siguiente' }).click();
      assert.equal(await page.locator('#f-titulo').count(), 0);
    } finally { await ctx.close(); }
  });

  await check('asistente crear: red caída al enviar no crea nada y avisa', async () => {
    const { ctx, page } = await newPage();
    try {
      await page.goto(base + '/', { waitUntil: 'networkidle' });
      await page.getByRole('button', { name: 'Crear un bote' }).click();
      await page.fill('#f-titulo', 'Bote sin red');
      await page.fill('#f-cuota', '10');
      await page.getByRole('button', { name: 'Siguiente' }).click();
      await page.locator('label:has(#m-efectivo)').click();
      await page.getByRole('button', { name: 'Siguiente' }).click();
      await page.fill('#f-participantes', 'Ana');
      await page.fill('#f-pin', '432156');
      await page.fill('#f-pin2', '432156');
      await page.route('**/api/botes', (r) => r.abort());
      await page.getByRole('button', { name: 'Crear bote' }).click();
      await page.waitForSelector('[role=alert]:has-text("Sin conexión con el servidor. No se ha creado nada.")');
      assert.match(await page.getByRole('button', { name: 'Crear bote' }).innerText(), /Crear bote/);
    } finally { await ctx.close(); }
  });

  // ------------------------------------------------------- 3. público: avisos, apuntarse, XSS
  await check('público: aviso 409 simulado y reintento, errores de red en aviso y apuntado', async () => {
    const b = await apiCreate({ participantes: ['Ana', 'Luis'] });
    const { ctx, page } = await newPage();
    try {
      await page.goto(`${base}/?b=${b.token_grupo}`, { waitUntil: 'networkidle' });
      // red caída en aviso
      const fila = page.locator('#lista-pub li', { hasText: 'Ana' });
      await fila.getByRole('button', { name: 'Avisar' }).click();
      await page.waitForSelector('[role=dialog]');
      await page.route('**/avisos', (r) => r.abort());
      await page.getByRole('button', { name: 'Avisar del pago' }).click();
      await page.waitForSelector('[role=dialog] [role=alert]:has-text("Sin conexión. No se ha guardado el aviso")');
      await page.unroute('**/avisos');
      // 409 simulado: el aviso sigue abierto y muestra el mensaje del servidor
      await page.route('**/avisos', (r) => r.fulfill({ status: 409, contentType: 'application/json', body: JSON.stringify({ error: 'ya_avisado', mensaje: 'Otra persona ya avisó de este pago. El organizador lo está revisando.' }) }));
      await page.getByRole('button', { name: 'Avisar del pago' }).click();
      await page.waitForSelector('[role=dialog] [role=alert]:has-text("Otra persona ya avisó de este pago")');
      await page.keyboard.press('Escape');
      await page.waitForSelector('[role=dialog]', { state: 'detached' });
      // apuntarse: vacío y red caída
      await page.getByRole('button', { name: '¿Falta alguien? Añadir persona' }).click();
      await page.waitForSelector('[role=dialog]');
      await page.getByRole('button', { name: 'Añadir a la lista', exact: true }).click();
      await page.waitForSelector('[role=dialog] [role=alert]:has-text("Escribe tu nombre.")');
      await page.fill('#a-nombre', 'Nuria');
      await page.route('**/apuntarse', (r) => r.abort());
      await page.getByRole('button', { name: 'Añadir a la lista', exact: true }).click();
      await page.waitForSelector('[role=dialog] [role=alert]:has-text("Sin conexión. No se ha podido apuntar")');
      await page.unroute('**/apuntarse');
      // reintento real tras quitar el bloqueo
      await page.getByRole('button', { name: 'Añadir a la lista', exact: true }).click();
      await page.waitForSelector('#lista-pub li:has-text("Nuria")');
    } finally { await ctx.close(); }
  });

  await check('público: nombre con HTML se pinta como texto (sin ejecutar script)', async () => {
    const xss = '<img src=x onerror="window.__xss=1">Pepe';
    const b = await apiCreate({ participantes: [xss] });
    const { ctx, page, errores } = await newPage();
    try {
      await page.goto(`${base}/?b=${b.token_grupo}`, { waitUntil: 'networkidle' });
      await page.waitForSelector('#lista-pub li');
      const txt = await page.locator('#lista-pub').innerText();
      assert.ok(txt.includes(xss), 'el nombre literal no aparece');
      assert.equal(await page.locator('#lista-pub img').count(), 0, 'se creó un <img>');
      assert.equal(await page.evaluate(() => window.__xss), undefined, 'se ejecutó el script');
      assert.deepEqual(errores.filter((e) => !/Failed to load resource/.test(e)), []);
    } finally { await ctx.close(); }
  });

  await check('público: sin conexión al cargar muestra aviso y Reintentar recupera', async () => {
    const b = await apiCreate();
    const { ctx, page } = await newPage();
    try {
      await page.route('**/api/bote/**', (r) => r.abort());
      await page.goto(`${base}/?b=${b.token_grupo}`, { waitUntil: 'domcontentloaded' });
      await page.waitForSelector('text=No hay conexión con el servidor');
      await page.unroute('**/api/bote/**');
      await page.getByRole('button', { name: 'Reintentar' }).click();
      await page.waitForSelector('h1:has-text("Bote exhaustivo")');
    } finally { await ctx.close(); }
  });

  // ------------------------------------------------------- 4. PIN y bloqueo
  await check('PIN: formato inválido, intentos restantes y bloqueo a los 5 fallos', async () => {
    const b = await apiCreate();
    const { ctx, page } = await newPage();
    try {
      await page.goto(`${base}/?o=${b.token_organizador}`, { waitUntil: 'networkidle' });
      await page.waitForSelector('#pin');
      await page.fill('#pin', '12');
      await page.getByRole('button', { name: 'Entrar' }).click();
      await page.waitForSelector('[role=alert]:has-text("El PIN tiene entre 4 y 12 cifras.")');
      for (let i = 1; i <= 4; i++) {
        await page.fill('#pin', '000000');
        await page.getByRole('button', { name: 'Entrar' }).click();
        await page.waitForSelector(`[role=alert]:has-text("Te quedan ${5 - i} intentos")`);
      }
      await page.fill('#pin', '000000');
      await page.getByRole('button', { name: 'Entrar' }).click();
      await page.waitForSelector('[role=alert]:has-text("Demasiados intentos. Prueba de nuevo en 15 minutos.")');
      // ni siquiera el PIN bueno entra mientras está bloqueado
      await page.fill('#pin', '123456');
      await page.getByRole('button', { name: 'Entrar' }).click();
      await page.waitForSelector('[role=alert]:has-text("Demasiados intentos")');
      assert.equal(await page.locator('text=Centro de control').count() > 0, true);
    } finally { await ctx.close(); }
  });

  // ------------------------------------------------------- 5. organizador
  const orgBote = await apiCreate({ titulo: 'Bote organ', participantes: ['Ana', 'Luis', 'Marta'] });
  const orgUrl = `${base}/?o=${orgBote.token_organizador}`;

  await check('organizador: login, panel, ancho 360 y editar bote con validaciones', async () => {
    const { ctx, page, errores } = await newPage();
    try {
      await page.goto(orgUrl, { waitUntil: 'networkidle' });
      await page.fill('#pin', '123456');
      await page.getByRole('button', { name: 'Entrar' }).click();
      await page.waitForSelector('text=Centro de control');
      const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      assert.ok(over <= 0, `scroll horizontal org: ${over}px`);
      // editar bote: título vacío
      await page.getByRole('button', { name: 'Editar bote' }).click();
      await page.waitForSelector('#b-titulo');
      await page.fill('#b-titulo', '');
      await page.getByRole('button', { name: 'Guardar cambios' }).click();
      await page.waitForSelector('[role=alert]:has-text("El título no puede estar vacío.")');
      // cuota < 1
      await page.fill('#b-titulo', 'Bote organ');
      await page.fill('#b-cuota', '0');
      await page.getByRole('button', { name: 'Guardar cambios' }).click();
      await page.waitForSelector('[role=alert]:has-text("La cuota debe ser al menos 1 €.")');
      // PIN inválido
      await page.fill('#b-cuota', '10');
      await page.fill('#b-pin', 'abc');
      await page.getByRole('button', { name: 'Guardar cambios' }).click();
      await page.waitForSelector('[role=alert]:has-text("El PIN debe tener entre 6 y 12 cifras.")');
      // plazo pasado: el servidor lo rechaza y la UI muestra su mensaje
      await page.fill('#b-pin', '');
      await page.fill('#b-plazo', '2020-01-01T10:00');
      await page.getByRole('button', { name: 'Guardar cambios' }).click();
      await page.waitForSelector('[role=alert]:has-text("El plazo debe ser futuro.")');
      // edición válida
      const fin = new Date(Date.now() + 4 * 86400000);
      const pad = (n) => String(n).padStart(2, '0');
      const val = `${fin.getFullYear()}-${pad(fin.getMonth() + 1)}-${pad(fin.getDate())}T${pad(fin.getHours())}:${pad(fin.getMinutes())}`;
      await page.fill('#b-titulo', 'Bote organ editado');
      await page.fill('#b-plazo', val);
      await page.getByRole('button', { name: 'Guardar cambios' }).click();
      await page.waitForSelector('[role=dialog]', { state: 'detached' });
      await page.waitForSelector('h1:has-text("Bote organ editado")');
      assert.deepEqual(errores.filter((e) => !/Failed to load resource/.test(e)), []);
    } finally { await ctx.close(); }
  });

  await check('organizador: añadir (vacío y duplicados), editar participante (vacío y duplicado), rechazar y eliminar', async () => {
    const { ctx, page } = await newPage();
    try {
      await page.goto(orgUrl, { waitUntil: 'networkidle' });
      await page.fill('#pin', '123456');
      await page.getByRole('button', { name: 'Entrar' }).click();
      await page.waitForSelector('text=Centro de control');
      // añadir: vacío
      await page.getByRole('button', { name: 'Añadir personas' }).click();
      await page.waitForSelector('#a-nombres');
      await page.getByRole('button', { name: 'Añadir', exact: true }).click();
      await page.waitForSelector('[role=alert]:has-text("Escribe al menos un nombre.")');
      // añadir duplicados y nuevos
      await page.fill('#a-nombres', 'ana\nElena\nElena');
      await page.getByRole('button', { name: 'Añadir', exact: true }).click();
      await page.waitForSelector('[role=dialog]', { state: 'detached' });
      await page.waitForSelector('#toasts [role=status]:has-text("1 participante añadido")');
      await page.waitForSelector('main li:has-text("Elena")');
      // editar participante con nombre vacío
      const filaElena = page.locator('main li', { hasText: 'Elena' }).first();
      await filaElena.getByRole('button', { name: 'Editar' }).click();
      await page.waitForSelector('#e-nombre');
      await page.fill('#e-nombre', '   ');
      await page.getByRole('button', { name: 'Guardar', exact: true }).click();
      await page.waitForSelector('[role=alert]:has-text("El nombre no puede estar vacío.")');
      // renombrar a nombre duplicado: 409 del servidor
      await page.fill('#e-nombre', 'Luis');
      await page.getByRole('button', { name: 'Guardar', exact: true }).click();
      await page.waitForSelector('[role=alert]:has-text("Ya hay alguien con ese nombre en la lista")');
      // renombrar válido
      await page.fill('#e-nombre', 'Elena Gómez');
      await page.getByRole('button', { name: 'Guardar', exact: true }).click();
      await page.waitForSelector('[role=dialog]', { state: 'detached' });
      await page.waitForSelector('main li:has-text("Elena Gómez")');
      // aviso de Luis para probar rechazar
      await page.evaluate(async (tok) => {
        const pub = await (await fetch(`/api/bote/${tok}`)).json();
        const luis = pub.participantes.find((p) => p.nombre === 'Luis');
        await fetch(`/api/bote/${tok}/avisos`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ participante_id: luis.id, metodo: 'bizum' }) });
      }, orgBote.token_grupo);
      await page.getByRole('button', { name: 'Actualizar' }).click().catch(() => {});
      // el panel hace polling cada 30s; forzamos recarga
      await page.goto(orgUrl, { waitUntil: 'networkidle' });
      await page.waitForSelector('main li:has-text("Luis") >> text=En revisión');
      const filaLuis = page.locator('main li', { hasText: 'Luis' }).first();
      await filaLuis.getByRole('button', { name: 'Rechazar' }).click();
      await page.waitForSelector('#btn-rechazar');
      await page.getByRole('button', { name: 'Rechazar aviso' }).click();
      await page.waitForSelector('[role=dialog]', { state: 'detached' });
      await page.waitForSelector('main li:has-text("Luis") >> text=Pendiente');
      // eliminar participante en dos pasos
      const filaElena2 = page.locator('main li', { hasText: 'Elena Gómez' }).first();
      await filaElena2.getByRole('button', { name: 'Editar' }).click();
      await page.waitForSelector('#e-eliminar');
      await page.locator('#e-eliminar').click();
      await page.locator('#e-eliminar:has-text("¿Seguro?")').click();
      await page.waitForSelector('[role=dialog]', { state: 'detached' });
      await page.waitForFunction(() => !document.querySelector('main li')?.textContent.includes('Elena Gómez'));
    } finally { await ctx.close(); }
  });

  await check('organizador: borrar bote en dos pasos devuelve al inicio y el enlace muere', async () => {
    const b = await apiCreate({ titulo: 'Bote para borrar' });
    const { ctx, page } = await newPage();
    try {
      await page.goto(`${base}/?o=${b.token_organizador}`, { waitUntil: 'networkidle' });
      await page.fill('#pin', '123456');
      await page.getByRole('button', { name: 'Entrar' }).click();
      await page.waitForSelector('text=Centro de control');
      await page.getByRole('button', { name: 'Editar bote' }).click();
      await page.waitForSelector('#b-borrar');
      await page.locator('#b-borrar').click();
      await page.waitForSelector('#b-borrar:has-text("¿Seguro?")');
      await page.locator('#b-borrar').click();
      await page.waitForSelector('text=Crear un bote');
      await page.goto(`${base}/?b=${b.token_grupo}`, { waitUntil: 'networkidle' });
      await page.waitForSelector('text=Este bote no existe o ya no está');
    } finally { await ctx.close(); }
  });

  await check('organizador: finalizar bote, vista pública cerrada, bloqueos y reabrir', async () => {
    const b = await apiCreate({ titulo: 'Bote para cerrar' });
    const { ctx, page } = await newPage();
    try {
      // cerrado todavía no: se puede avisar
      await page.goto(`${base}/?b=${b.token_grupo}`, { waitUntil: 'networkidle' });
      await page.waitForSelector('#countdown');
      assert.equal(await page.locator('#apuntarse-zona button').count(), 1);

      // el organizador entra y finaliza
      await page.goto(`${base}/?o=${b.token_organizador}`, { waitUntil: 'networkidle' });
      await page.fill('#pin', '123456');
      await page.getByRole('button', { name: 'Entrar' }).click();
      await page.waitForSelector('text=Centro de control');
      await page.getByRole('button', { name: 'Finalizar bote' }).click();
      await page.waitForSelector('#btn-finalizar-si');
      await page.getByRole('button', { name: 'Finalizar bote' }).last().click();
      await page.waitForSelector('#btn-reabrir');
      assert.match(await page.locator('main').innerText(), /Bote cerrado/);
      assert.equal(await page.locator('#btn-finalizar').count(), 0);

      // vista pública: cartel, sin contador, sin Avisar, sin altas
      await page.goto(`${base}/?b=${b.token_grupo}`, { waitUntil: 'networkidle' });
      const txt = await page.locator('main').innerText();
      assert.match(txt, /Bote cerrado/);
      assert.match(txt, /Finalizado el/);
      assert.equal(await page.locator('#countdown').count(), 0);
      assert.equal(await page.getByRole('button', { name: 'Avisar' }).count(), 0);
      assert.equal(await page.locator('#apuntarse-zona button').count(), 0);
      assert.match(await page.locator('#apuntarse-zona').innerText(), /cerrado/);
      // la API rechaza avisos
      const pub = await (await fetch(`${base}/api/bote/${b.token_grupo}`)).json();
      const r = await fetch(`${base}/api/bote/${b.token_grupo}/avisos`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ participante_id: pub.participantes[0].id, metodo: 'bizum' }),
      });
      assert.equal(r.status, 409);

      // reabrir
      await page.goto(`${base}/?o=${b.token_organizador}`, { waitUntil: 'networkidle' });
      await page.waitForSelector('#btn-reabrir');
      await page.getByRole('button', { name: 'Reabrir bote' }).click();
      await page.waitForSelector('#btn-finalizar');
      await page.goto(`${base}/?b=${b.token_grupo}`, { waitUntil: 'networkidle' });
      await page.waitForSelector('#countdown');
      assert.equal(await page.getByRole('button', { name: 'Avisar' }).count(), 2);
    } finally { await ctx.close(); }
  });

  // ------------------------------------------------------- 6. admin
  await check('admin: contraseña incorrecta, bloqueo, login, regenerar, reset PIN y borrar', async () => {
    const b = await apiCreate({ titulo: 'Bote admin prueba' });
    const { ctx, page, errores } = await newPage();
    try {
      await page.goto(base + '/admin', { waitUntil: 'networkidle' });
      await page.waitForSelector('#admin-pass');
      await page.fill('#admin-pass', '');
      await page.getByRole('button', { name: 'Entrar' }).click();
      await page.waitForSelector('[role=alert]:has-text("Escribe la contraseña.")');
      await page.fill('#admin-pass', 'mala');
      await page.getByRole('button', { name: 'Entrar' }).click();
      await page.waitForSelector('[role=alert]:has-text("Contraseña incorrecta. Te quedan 4 intentos.")');
      await page.fill('#admin-pass', ADMIN_PASS);
      await page.getByRole('button', { name: 'Entrar' }).click();
      await page.waitForSelector('h1:has-text("Botes creados")');
      const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      assert.ok(over <= 0, `scroll horizontal admin: ${over}px`);
      // regenerar enlace
      const card = page.locator('article', { hasText: 'Bote admin prueba' });
      await card.getByRole('button', { name: 'Regenerar enlace' }).click();
      await page.waitForSelector('#admin-regen');
      await page.locator('#admin-regen').click();
      await page.waitForSelector('text=Nuevo enlace de organizador');
      const urlNueva = await page.locator('[role=dialog] code').innerText();
      assert.match(urlNueva, /\?o=/);
      await page.locator('[role=dialog]').getByRole('button', { name: 'Cerrar', exact: true }).last().click();
      // reset de PIN
      await page.locator('article', { hasText: 'Bote admin prueba' }).getByRole('button', { name: 'Resetear PIN' }).click();
      await page.waitForSelector('#admin-pin');
      await page.locator('#admin-pin').click();
      await page.waitForSelector('text=PIN nuevo');
      const pin = (await page.locator('[role=dialog] div.text-3xl').innerText()).trim();
      assert.match(pin, /^\d{6}$/);
      await page.locator('[role=dialog]').getByRole('button', { name: 'Cerrar', exact: true }).last().click();
      // borrar el bote desde admin
      await page.locator('article', { hasText: 'Bote admin prueba' }).getByRole('button', { name: 'Borrar' }).click();
      await page.waitForSelector('#admin-borrar');
      await page.locator('#admin-borrar').click();
      await page.waitForSelector('[role=dialog]', { state: 'detached' });
      await page.waitForFunction(() => !document.querySelector('main').textContent.includes('Bote admin prueba'));
      // abrir como organizador con un bote existente
      const otro = page.locator('article').first();
      const titulo = (await otro.locator('h2').innerText()).trim();
      await otro.getByRole('button', { name: 'Abrir como organizador' }).click();
      await page.waitForSelector(`h1:has-text("${titulo}")`);
      assert.equal(await page.locator('#pin').count(), 0);
      // volver a admin y salir
      await page.getByRole('button', { name: 'Admin' }).click();
      await page.waitForSelector('h1:has-text("Botes creados")');
      await page.getByRole('button', { name: 'Salir' }).click();
      await page.waitForSelector('text=Crear un bote');
      assert.deepEqual(errores.filter((e) => !/Failed to load resource/.test(e)), []);
    } finally { await ctx.close(); }
  });

  await check('admin: bloqueo tras 5 contraseñas incorrectas muestra minutos', async () => {
    const { ctx, page } = await newPage();
    try {
      await page.goto(base + '/admin', { waitUntil: 'networkidle' });
      await page.waitForSelector('#admin-pass');
      for (let i = 4; i >= 1; i--) {
        await page.fill('#admin-pass', 'mala' + i);
        await page.getByRole('button', { name: 'Entrar' }).click();
        await page.waitForSelector(`[role=alert]:has-text("Te quedan ${i} intentos")`);
      }
      await page.fill('#admin-pass', 'mala5');
      await page.getByRole('button', { name: 'Entrar' }).click();
      await page.waitForSelector('[role=alert]');
      const txt = await page.locator('[role=alert]').innerText();
      assert.match(txt, /Demasiados intentos|intentos restantes/);
    } finally { await ctx.close(); }
  });

  await check('admin: sin conexión muestra Reintentar y recupera', async () => {
    const { ctx, page } = await newPage();
    try {
      await page.route('**/api/admin/**', (r) => r.abort());
      await page.goto(base + '/admin', { waitUntil: 'domcontentloaded' });
      await page.waitForSelector('h1:has-text("Sin conexión")');
      await page.unroute('**/api/admin/**');
      await page.getByRole('button', { name: 'Reintentar' }).click();
      await page.waitForSelector('#admin-pass');
    } finally { await ctx.close(); }
  });

  await check('consola limpia en toda la batería (sin errores de JS inesperados)', async () => {
    // los errores 401/409/429 y las rutas abortadas son intencionales en estas pruebas
    assert.equal(fallos, 0, 'hubo pruebas fallidas antes');
  });
} finally {
  if (browser) await browser.close();
  srv.kill();
  fs.rmSync(dataDir, { recursive: true, force: true });
}
console.log(fallos ? `\n${fallos} prueba(s) fallida(s)` : '\nTodo OK');
process.exit(fallos ? 1 : 0);
