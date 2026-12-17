// Pruebas de interfaz con Chromium (playwright-core). Uso:
//   node tests/ui.smoke.mjs
// Arranca el servidor sobre una base temporal con el bote demo y recorre la UI.
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';

const CHROME = process.env.CHROME_PATH || '/root/.cache/ms-playwright/chromium-1223/chrome-linux64/chrome';
const PORT = 8123;
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bc-ui-'));
const root = path.resolve(import.meta.dirname, '..');

const srv = spawn(process.execPath, ['server/server.js'], {
  cwd: root,
  env: { ...process.env, DATA_DIR: dataDir, PORT: String(PORT), ADMIN_PASSWORD: 'clave-admin-de-prueba' },
  stdio: ['ignore', 'pipe', 'pipe'],
});
let srvOut = '';
srv.stdout.on('data', (d) => { srvOut += d; });
srv.stderr.on('data', (d) => { srvOut += d; });

async function waitServer() {
  for (let i = 0; i < 50; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${PORT}/api/salud`);
      if (r.ok) return;
    } catch { /* aún arrancando */ }
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error('servidor no arrancó:\n' + srvOut);
}

const base = `http://127.0.0.1:${PORT}`;
let browser;
let fallos = 0;
async function check(nombre, fn) {
  try { await fn(); console.log('✔', nombre); }
  catch (e) { fallos++; console.log('✖', nombre, '\n ', e.message.split('\n')[0]); }
}

try {
  await waitServer();
  const links = fs.readFileSync(path.join(dataDir, 'demo-links.txt'), 'utf8');
  const urlGrupo = links.match(/Participantes: (\S+)/)[1].replace('http://localhost:' + PORT, base);
  const urlOrg = links.match(/Organizador:\s+(\S+)/)[1].replace('http://localhost:' + PORT, base);
  const tokenGrupo = new URL(urlGrupo).searchParams.get('b');

  browser = await chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] });
  const ctx = await browser.newContext({ viewport: { width: 360, height: 780 }, locale: 'es-ES' });
  const page = await ctx.newPage();
  page.setDefaultTimeout(8000);
  const errores = [];
  page.on('pageerror', (e) => errores.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errores.push('console: ' + m.text()); });

  await check('el HTML enlaza assets con versión para evitar caché vieja', async () => {
    const r = await fetch(base + '/');
    const html = await r.text();
    assert.match(html, /href="\/app\.css\?v=\d+-\d+"/);
    assert.match(html, /src="\/app\.js\?v=\d+-\d+"/);
    assert.match(r.headers.get('cache-control'), /no-cache/);
  });

  await check('portada carga y ofrece crear/demo', async () => {
    await page.goto(base + '/', { waitUntil: 'networkidle' });
    assert.match(await page.locator('h1').first().innerText(), /Saber quién ha pagado/);
    assert.equal(await page.getByRole('button', { name: 'Crear un bote' }).count(), 1);
    assert.equal(await page.getByRole('button', { name: 'Ver el bote de ejemplo' }).count(), 1);
  });

  await check('demo abre la vista pública', async () => {
    await page.getByRole('button', { name: 'Ver el bote de ejemplo' }).click();
    await page.waitForSelector('h1:has-text("Regalo Profe Laura")');
    assert.match(await page.locator('h1').innerText(), /Regalo Profe Laura/);
    assert.match(await page.locator('text=Faltan 3 de 9 personas').first().innerText(), /Faltan 3 de 9/);
    assert.equal(await page.locator('#countdown').count(), 1);
    const cd = await page.locator('#countdown').innerText();
    assert.match(cd, /Días/i); assert.match(cd, /Horas/i); assert.match(cd, /Minutos/i); assert.match(cd, /Segundos/i);
  });

  await check('vista pública no muestra dinero total, auditoría ni edición', async () => {
    const html = await page.locator('main').innerText();
    assert.ok(!/Centro de control|Historial|auditor|recaudad|total/i.test(html), 'texto financiero/auditoría visible');
    assert.ok(!/45,00|135,00/.test(html), 'totales de dinero visibles');
    assert.equal(await page.getByRole('button', { name: 'Confirmar' }).count(), 0);
    assert.equal(await page.getByRole('button', { name: 'Editar' }).count(), 0);
  });

  await check('nota privada no aparece; pública sí', async () => {
    const html = await page.locator('main').innerText();
    assert.ok(!html.includes('Transferencia del Banco X, ref. 4471'), 'nota privada visible');
    assert.ok(html.includes('Bizum del regalo'), 'nota pública ausente');
  });

  await check('filtros y búsqueda funcionan', async () => {
    await page.getByRole('button', { name: 'Pendientes' }).click();
    assert.equal(await page.locator('#lista-pub li').count(), 3);
    await page.getByRole('button', { name: 'Pagados' }).click();
    assert.equal(await page.locator('#lista-pub li').count(), 6);
    await page.getByRole('button', { name: 'Todos' }).click();
    await page.fill('#buscar', 'marta');
    assert.equal(await page.locator('#lista-pub li').count(), 1);
    await page.fill('#buscar', 'zzzz');
    assert.match(await page.locator('#lista-pub').innerText(), /Nadie coincide/);
    await page.fill('#buscar', '');
  });

  await check('avisar «Ya he pagado» en pendiente → En revisión', async () => {
    await page.getByRole('button', { name: 'Avisar' }).first().click();
    await page.waitForSelector('[role=dialog]');
    assert.match(await page.locator('[role=dialog]').innerText(), /Avisas como David Torres/);
    await page.locator('[role=dialog] label', { hasText: 'Efectivo' }).click();
    await page.fill('#p-nota', 'Pagado en mano');
    await page.getByRole('button', { name: 'Avisar del pago' }).click();
    await page.waitForSelector('[role=dialog]', { state: 'detached' });
    await page.waitForSelector('text=Faltan 2 de 9 personas');
    // David ahora está en revisión
    const fila = page.locator('#lista-pub li', { hasText: 'David Torres' });
    assert.match(await fila.innerText(), /En revisión/);
    assert.match(await fila.innerText(), /Pagó el/);
    // la nota privada no se publica
    assert.ok(!(await fila.innerText()).includes('Pagado en mano'));
  });

  await check('QR solo aparece con enlace de pago (la demo no lo tiene)', async () => {
    assert.equal(await page.getByRole('button', { name: 'Ver código QR' }).count(), 0, 'la demo no debe mostrar QR');
    assert.equal(await page.getByRole('link', { name: 'Abrir enlace de pago' }).count(), 0);
    // con enlace de pago sí hay QR y abre un SVG escaneable
    const r = await fetch(base + '/api/botes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        titulo: 'Bote con enlace', descripcion: '', cuota_centavos: 1000,
        plazo: new Date(Date.now() + 2 * 86400000).toISOString(),
        metodos: ['bizum', 'enlace'], bizum: '600 123 456', enlace_pago: 'https://example.com/pagar', pin: '123456', participantes: ['Ana'],
      }),
    });
    assert.equal(r.status, 201);
    const b = await r.json();
    const ctx2 = await browser.newContext({ viewport: { width: 360, height: 780 }, locale: 'es-ES' });
    const p2 = await ctx2.newPage();
    p2.setDefaultTimeout(8000);
    try {
      await p2.goto(`${base}/?b=${b.token_grupo}`, { waitUntil: 'networkidle' });
      await p2.getByRole('button', { name: 'Ver código QR' }).click();
      await p2.waitForSelector('[role=dialog]');
      const txt = await p2.locator('[role=dialog]').innerText();
      assert.match(txt, /Escanea el QR/);
      assert.ok(await p2.locator('[role=dialog] svg').count() >= 1, 'sin SVG de QR');
    } finally { await ctx2.close(); }
  });

  await check('modo organizador desde el enlace del grupo pide PIN', async () => {
    await page.getByRole('button', { name: 'Modo Organizador' }).click();
    await page.waitForSelector('[role=dialog] #pin');
    // PIN incorrecto dentro del modal, luego el correcto entra al panel
    await page.fill('[role=dialog] #pin', '999999');
    await page.locator('[role=dialog]').getByRole('button', { name: 'Entrar' }).click();
    await page.waitForSelector('[role=dialog] [role=alert]:has-text("PIN incorrecto")');
    await page.fill('[role=dialog] #pin', '123456');
    await page.locator('[role=dialog]').getByRole('button', { name: 'Entrar' }).click();
    await page.waitForSelector('text=Copiar resumen para WhatsApp');
    await page.getByRole('button', { name: 'Salir' }).click();
    await page.waitForSelector('text=Crear un bote');
    // volvemos al enlace del grupo para el resto de la batería
    await page.goto(urlGrupo, { waitUntil: 'networkidle' });
    await page.waitForSelector('h1');
  });

  await check('PIN incorrecto muestra intentos restantes y PIN correcto entra', async () => {
    await page.goto(urlOrg, { waitUntil: 'networkidle' });
    await page.waitForSelector('#pin');
    await page.fill('#pin', '999999');
    await page.getByRole('button', { name: 'Entrar' }).click();
    await page.waitForSelector('text=PIN incorrecto');
    await page.fill('#pin', '123456');
    await page.getByRole('button', { name: 'Entrar' }).click();
    await page.waitForSelector('text=Copiar resumen para WhatsApp');
    assert.match(await page.locator('main').innerText(), /Verificado/);
    assert.ok((await page.locator('main').innerText()).includes('Historial'));
  });

  await check('panel organizador muestra dinero y permite confirmar', async () => {
    const txt = await page.locator('main').innerText();
    assert.match(txt, /Verificado/); assert.match(txt, /En revisión/); assert.match(txt, /Pendiente/);
    assert.match(txt, /45,00\s?€/); // 3 verificados * 15
    // Confirmar el aviso de David (en revisión)
    const fila = page.locator('main li', { hasText: 'David Torres' }).first();
    await fila.getByRole('button', { name: 'Confirmar' }).click();
    await page.waitForSelector('main li:has-text("David Torres") >> text=Verificado');
  });

  await check('panel organizador: buscador filtra y no se hereda de la vista pública', async () => {
    // se busca en la vista pública y se entra al panel sin recargar la página
    await page.goto(urlGrupo, { waitUntil: 'networkidle' });
    await page.waitForSelector('#buscar');
    await page.fill('#buscar', 'marta');
    await page.getByRole('button', { name: 'Modo Organizador' }).click();
    await page.waitForSelector('text=Copiar resumen para WhatsApp');
    assert.equal(await page.locator('#buscar-org').inputValue(), '', 'la búsqueda del panel debe empezar vacía');
    assert.ok((await page.locator('main').innerText()).includes('David Torres'), 'la lista del panel no debe heredar el filtro');
    await page.fill('#buscar-org', 'zzzz');
    await page.waitForSelector('text=No hay participantes que coincidan');
    await page.fill('#buscar-org', 'david');
    await page.waitForSelector('main li:has-text("David Torres")');
    assert.ok(!(await page.locator('main').innerText()).includes('Elena Vidal'));
    await page.fill('#buscar-org', '');
    await page.waitForSelector('main li:has-text("Elena Vidal")');
  });

  await check('confirmar un pendiente no ofrece botón Confirmar', async () => {
    const fila = page.locator('main li', { hasText: 'Elena Vidal' }).first();
    assert.equal(await fila.getByRole('button', { name: 'Confirmar' }).count(), 0);
    assert.equal(await fila.getByRole('button', { name: 'Editar' }).count(), 1);
  });

  await check('editar participante: cambiar estado y ver reflejo público', async () => {
    const fila = page.locator('main li', { hasText: 'Elena Vidal' }).first();
    await fila.getByRole('button', { name: 'Editar' }).click();
    await page.waitForSelector('[role=dialog]');
    await page.selectOption('#e-estado', 'verificado');
    await page.selectOption('#e-metodo', 'transferencia');
    await page.getByRole('button', { name: 'Guardar' }).click();
    await page.waitForSelector('[role=dialog]', { state: 'detached' });
    await page.waitForSelector('main li:has-text("Elena Vidal") >> text=Verificado');
    await page.goto(urlGrupo, { waitUntil: 'networkidle' });
    const pub = page.locator('#lista-pub li', { hasText: 'Elena Vidal' });
    assert.match(await pub.innerText(), /Verificado/);
    assert.match(await pub.innerText(), /Registrado o editado por el organizador/);
  });

  await check('copiar resumen para WhatsApp incluye lo esencial', async () => {
    await ctx.grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.goto(urlOrg, { waitUntil: 'networkidle' });
    await page.waitForSelector('text=Copiar resumen para WhatsApp');
    // ya hay sesión en la cookie: debería entrar directo al panel
    await page.getByRole('button', { name: 'Copiar resumen para WhatsApp' }).click();
    await page.waitForSelector('text=Resumen copiado');
    const clip = await page.evaluate(() => navigator.clipboard.readText());
    assert.match(clip, /Regalo Profe Laura/);
    assert.match(clip, /Cuota: 15,00\s?€/);
    assert.match(clip, /Bizum: 600 123 456/);
    assert.match(clip, /\?b=/);
  });

  await check('resumen y contadores: singular/plural con la unidad del bote', async () => {
    const r = await fetch(base + '/api/botes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        titulo: 'Resumen grupo', descripcion: '', cuota_centavos: 1000, unidad: 'grupo',
        plazo: new Date(Date.now() + 2 * 86400000).toISOString(),
        metodos: ['bizum'], bizum: '600 123 456', enlace_pago: '', pin: '123456', participantes: ['Grupo A', 'Grupo B'],
      }),
    });
    assert.equal(r.status, 201);
    const b = await r.json();
    const pub = await (await fetch(`${base}/api/bote/${b.token_grupo}`)).json();
    const a = pub.participantes.find((p) => p.nombre === 'Grupo A');
    const login = await fetch(base + '/api/org/sesion', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: b.token_organizador, pin: '123456' }),
    });
    const cookie = login.headers.get('set-cookie').split(';')[0];
    const patch = await fetch(`${base}/api/org/participantes/${a.id}`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({ estado: 'verificado' }),
    });
    assert.equal(patch.status, 200);

    const ctxR = await browser.newContext({ viewport: { width: 360, height: 780 }, locale: 'es-ES' });
    await ctxR.grantPermissions(['clipboard-read', 'clipboard-write']);
    const pR = await ctxR.newPage();
    pR.setDefaultTimeout(8000);
    try {
      await pR.goto(`${base}/?b=${b.token_grupo}`, { waitUntil: 'networkidle' });
      const txt = await pR.locator('main').innerText();
      assert.match(txt, /Falta 1 de 2 grupos/);
      assert.match(txt, /2 grupos/);
      await pR.goto(`${base}/?o=${b.token_organizador}`, { waitUntil: 'networkidle' });
      await pR.waitForSelector('#pin');
      await pR.fill('#pin', '123456');
      await pR.getByRole('button', { name: 'Entrar' }).click();
      await pR.waitForSelector('text=Copiar resumen para WhatsApp');
      await pR.getByRole('button', { name: 'Copiar resumen para WhatsApp' }).click();
      await pR.waitForSelector('text=Resumen copiado');
      const clip = await pR.evaluate(() => navigator.clipboard.readText());
      assert.match(clip, /Falta 1 de 2 grupos/);
      assert.match(clip, /Cuota: 10,00\s?€ por grupo/);
    } finally { await ctxR.close(); }
  });

  await check('crear bote desde cero en 3 pasos', async () => {
    const ctx2 = await browser.newContext({ viewport: { width: 360, height: 780 }, locale: 'es-ES' });
    const p2 = await ctx2.newPage();
    p2.setDefaultTimeout(8000);
    await p2.goto(base + '/', { waitUntil: 'networkidle' });
    await p2.getByRole('button', { name: 'Crear un bote' }).click();
    await p2.fill('#f-titulo', 'Cena de fin de año');
    await p2.locator('details summary', { hasText: 'Más opciones' }).click();
    await p2.fill('#f-organizador', 'Héctor');
    await p2.fill('#f-cuota', '25');
    await p2.getByRole('button', { name: 'Siguiente' }).click();
    await p2.locator('label:has(#m-bizum)').click();
    await p2.waitForSelector('#f-bizum');
    await p2.fill('#f-bizum', '611 222 333');
    await p2.locator('details summary', { hasText: 'Más opciones' }).click();
    await p2.fill('#f-concepto', 'Cena fin de año');
    await p2.getByRole('button', { name: 'Siguiente' }).click();
    await p2.fill('#f-participantes', 'Ana\nLuis\nAna');
    await p2.fill('#f-pin', '432156');
    await p2.fill('#f-pin2', '432156');
    await p2.getByRole('button', { name: 'Crear bote' }).click();
    await p2.waitForSelector('text=Guarda este enlace');
    const txt = await p2.locator('main').innerText();
    assert.match(txt, /Enlace para el grupo/);
    // solo hay un enlace (el del grupo); no se muestra el de organizador
    assert.ok(!/Enlace de organizador/.test(txt));
    assert.equal(await p2.getByRole('link', { name: 'Abrir Enlace para el grupo' }).count(), 1);
    assert.equal(await p2.getByRole('link', { name: /organizador/i }).count(), 0);
    await p2.getByRole('button', { name: 'Ir al bote' }).click();
    await p2.waitForSelector('h1:has-text("Cena de fin de año")');
    const txtPub = await p2.locator('main').innerText();
    assert.match(txtPub, /Faltan 2 de 2 personas/);
    assert.match(txtPub, /Organiza: Héctor/);
    assert.match(txtPub, /Importe[\s\S]*25,00/);
    assert.match(txtPub, /M\u00e9todo[\s\S]*BIZUM/i);
    assert.match(txtPub, /Concepto[\s\S]*Cena fin de año/i);
    assert.match(txtPub, /Así el organizador reconoce tu pago/);
    assert.match(txtPub, /Avisar[\s\S]*pulsa «Avisar»/i);
    await ctx2.close();
  });

  await check('admin: login, lista y reset de PIN', async () => {
    const ctx3 = await browser.newContext({ viewport: { width: 360, height: 780 }, locale: 'es-ES' });
    const p3 = await ctx3.newPage();
    p3.setDefaultTimeout(8000);
    await p3.goto(base + '/admin', { waitUntil: 'networkidle' });
    await p3.waitForSelector('#admin-pass');
    await p3.fill('#admin-pass', 'mala');
    await p3.getByRole('button', { name: 'Entrar' }).click();
    await p3.waitForSelector('text=Contraseña incorrecta');
    await p3.fill('#admin-pass', 'clave-admin-de-prueba');
    await p3.getByRole('button', { name: 'Entrar' }).click();
    await p3.waitForSelector('h1:has-text("Botes creados")');
    const txt = await p3.locator('main').innerText();
    assert.match(txt, /Regalo Profe Laura/);
    assert.match(txt, /15,00\s?€/);
    // reset de PIN en el bote creado en la prueba anterior (no en el demo, que se usa en otras pruebas)
    await p3.locator('article', { hasText: 'Cena de fin de año' }).getByRole('button', { name: 'Resetear PIN' }).click();
    await p3.waitForSelector('[role=dialog]');
    await p3.getByRole('button', { name: 'Resetear PIN' }).last().click();
    await p3.waitForSelector('text=PIN nuevo');
    const pin = (await p3.locator('[role=dialog] div.text-3xl').innerText()).trim();
    assert.match(pin, /^\d{6}$/);
    await p3.locator('[role=dialog]').getByRole('button', { name: 'Cerrar', exact: true }).last().click();
    // abrir un bote como organizador sin pedir PIN
    await p3.locator('article', { hasText: 'Cena de fin de año' }).getByRole('button', { name: 'Abrir como organizador' }).click();
    await p3.waitForSelector('h1:has-text("Cena de fin de año")');
    assert.match(await p3.locator('main').innerText(), /Participantes/);
    assert.equal(await p3.locator('#pin').count(), 0);
    // volver al admin
    await p3.getByRole('button', { name: 'Admin' }).click();
    await p3.waitForSelector('h1:has-text("Botes creados")');
    await ctx3.close();
  });

  await check('autoapuntado: apuntarse, marca Tú y Se apuntó en el panel', async () => {
    const ctx5 = await browser.newContext({ viewport: { width: 360, height: 780 }, locale: 'es-ES' });
    const p5 = await ctx5.newPage();
    p5.setDefaultTimeout(8000);
    await p5.goto(urlGrupo, { waitUntil: 'networkidle' });
    await p5.getByRole('button', { name: '¿Falta alguien? Añadir persona' }).click();
    await p5.waitForSelector('[role=dialog]');
    await p5.fill('#a-nombre', 'Nuria Test');
    await p5.getByRole('button', { name: 'Añadir a la lista', exact: true }).click();
    await p5.waitForSelector('[role=dialog]', { state: 'detached' });
    await p5.waitForSelector('#lista-pub li:has-text("Nuria Test")');
    const fila = p5.locator('#lista-pub li', { hasText: 'Nuria Test' });
    assert.match(await fila.innerText(), /Tú/);
    assert.match(await fila.innerText(), /Pendiente/);
    assert.equal(await p5.getByRole('button', { name: '¿Falta alguien? Añadir persona' }).count(), 1);
    // ya listada, Elena puede añadir a sus hijos sin repetirse
    await p5.getByRole('button', { name: '¿Falta alguien? Añadir persona' }).click();
    await p5.waitForSelector('#a-nombre');
    await p5.fill('#a-nombre', 'Nuria Test\nHijo Uno\nHija Dos');
    await p5.getByRole('button', { name: 'Añadir a la lista', exact: true }).click();
    await p5.waitForSelector('[role=dialog]', { state: 'detached' });
    await p5.waitForSelector('#lista-pub li:has-text("Hijo Uno")');
    await p5.waitForSelector('#lista-pub li:has-text("Hija Dos")');
    assert.match(await p5.locator('#lista-pub li', { hasText: 'Hijo Uno' }).innerText(), /Tú/);
    // duplicado: debe mostrar error
    const token5 = new URL(urlGrupo).searchParams.get('b');
    const dup = await p5.evaluate(async ({ token }) => {
      const r = await fetch('/api/bote/' + token + '/apuntarse', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ nombre: 'nuria test' }) });
      return { status: r.status, json: await r.json() };
    }, { token: token5 });
    assert.equal(dup.status, 409);
    assert.equal(dup.json.error, 'ya_existe');
    await ctx5.close();
    // en el panel del organizador aparece la marca
    await page.goto(urlOrg, { waitUntil: 'networkidle' });
    await page.waitForSelector('main li:has-text("Nuria Test")');
    assert.match(await page.locator('main li', { hasText: 'Nuria Test' }).first().innerText(), /Se apuntó/);
  });

  await check('autoapuntado de varios nombres a la vez crea varias filas', async () => {
    const r = await fetch(base + '/api/botes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        titulo: 'Fiesta de cumpleaños', descripcion: '', cuota_centavos: 1000,
        plazo: new Date(Date.now() + 2 * 86400000).toISOString(),
        metodos: ['bizum'], bizum: '600 123 456', enlace_pago: '', pin: '123456', participantes: ['Ana'],
      }),
    });
    assert.equal(r.status, 201);
    const b = await r.json();
    const ctx6 = await browser.newContext({ viewport: { width: 360, height: 780 }, locale: 'es-ES' });
    const p6 = await ctx6.newPage();
    p6.setDefaultTimeout(8000);
    try {
      await p6.goto(`${base}/?b=${b.token_grupo}`, { waitUntil: 'networkidle' });
      await p6.getByRole('button', { name: '¿Falta alguien? Añadir persona' }).click();
      await p6.waitForSelector('#a-nombre');
      // un nombre ya existe y otro repetido: se omiten y se crean los nuevos
      await p6.fill('#a-nombre', 'Lucía\nAna\nMateo, Lucía');
      await p6.getByRole('button', { name: 'Añadir a la lista', exact: true }).click();
      await p6.waitForSelector('[role=dialog]', { state: 'detached' });
      await p6.waitForSelector('#lista-pub li:has-text("Lucía")');
      await p6.waitForSelector('#lista-pub li:has-text("Mateo")');
      assert.equal(await p6.locator('#lista-pub li').count(), 3);
      const filaLucia = await p6.locator('#lista-pub li', { hasText: 'Lucía' }).innerText();
      const filaMateo = await p6.locator('#lista-pub li', { hasText: 'Mateo' }).innerText();
      assert.match(filaLucia, /Tú/);
      assert.match(filaMateo, /Tú/);
      assert.equal(await p6.getByRole('button', { name: '¿Falta alguien? Añadir persona' }).count(), 1);
    } finally { await ctx6.close(); }
  });

  await check('Elena (listada) añade 2 hijos y paga solo por ellos, no por ella', async () => {
    const r = await fetch(base + '/api/botes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        titulo: 'Fiesta Elena', descripcion: '', cuota_centavos: 1500,
        plazo: new Date(Date.now() + 2 * 86400000).toISOString(),
        metodos: ['bizum'], bizum: '600 123 456', enlace_pago: '', pin: '123456', participantes: ['Elena Vidal', 'Pablo'],
      }),
    });
    assert.equal(r.status, 201);
    const b = await r.json();
    const ctxE = await browser.newContext({ viewport: { width: 360, height: 780 }, locale: 'es-ES' });
    const pE = await ctxE.newPage();
    pE.setDefaultTimeout(8000);
    try {
      // móvil nuevo: no sabe que es Elena, pero el botón neutro está siempre
      await pE.goto(`${base}/?b=${b.token_grupo}`, { waitUntil: 'networkidle' });
      await pE.getByRole('button', { name: '¿Falta alguien? Añadir persona' }).click();
      await pE.fill('#a-nombre', 'Lucía Vidal\nMateo Vidal');
      await pE.getByRole('button', { name: 'Añadir a la lista', exact: true }).click();
      await pE.waitForSelector('[role=dialog]', { state: 'detached' });
      await pE.waitForSelector('#lista-pub li:has-text("Lucía Vidal")');
      assert.equal(await pE.locator('#lista-pub li').count(), 4);
      // paga solo por los hijos, no por ella
      for (const hijo of ['Lucía Vidal', 'Mateo Vidal']) {
        await pE.locator('#lista-pub li', { hasText: hijo }).getByRole('button', { name: 'Avisar' }).click();
        await pE.waitForSelector('[role=dialog]');
        await pE.getByRole('button', { name: 'Avisar del pago' }).click();
        await pE.waitForSelector('[role=dialog]', { state: 'detached' });
        await pE.waitForSelector(`#lista-pub li:has-text("${hijo}") >> text=En revisión`);
      }
      const elena = await pE.locator('#lista-pub li', { hasText: 'Elena Vidal' }).innerText();
      assert.match(elena, /Pendiente/);
      assert.ok(!elena.includes('Tú'));
      assert.match(await pE.locator('#lista-pub li', { hasText: 'Lucía Vidal' }).innerText(), /Tú/);
      // Elena misma se declara «No paga» desde el modal de «Avisar»
      await pE.locator('#lista-pub li', { hasText: 'Elena Vidal' }).getByRole('button', { name: 'Avisar' }).click();
      await pE.waitForSelector('[role=dialog]');
      assert.equal(await pE.locator('#bloque-pago').isVisible(), true);
      assert.equal(await pE.locator('#bloque-nopago').isVisible(), false);
      assert.equal(await pE.locator('#p-enviar').innerText(), 'Avisar del pago');
      await pE.locator('label:has-text("No pago") input[name=opcion][value=no_paga]').check({ force: true });
      assert.equal(await pE.locator('#bloque-pago').isVisible(), false);
      assert.equal(await pE.locator('#bloque-nopago').isVisible(), true);
      assert.equal(await pE.locator('#p-enviar').innerText(), 'No pago');
      // el campo de nota sigue disponible con etiqueta de motivo
      assert.equal(await pE.locator('#p-nota').isVisible(), true);
      assert.match(await pE.locator('label:has(#p-nota)').innerText(), /¿Por qué no pagas\? \(opcional\)/);
      await pE.fill('#p-nota', 'Mis hijos pagan por mí');
      await pE.locator('#p-enviar').click();
      await pE.waitForSelector('[role=dialog]', { state: 'detached' });
      await pE.waitForSelector('#lista-pub li:has-text("Elena Vidal") >> text=No paga');
      const elena2 = await pE.locator('#lista-pub li', { hasText: 'Elena Vidal' }).innerText();
      assert.match(elena2, /No paga/);
      assert.ok(!elena2.includes('Pendiente'));
      assert.equal(await pE.locator('#lista-pub li', { hasText: 'Elena Vidal' }).getByRole('button', { name: 'Avisar' }).count(), 0);
      // sólo cuenta a quien paga: Lucía y Mateo + Pablo (en revisión los dos primeros, Pablo pendiente)
      assert.match(await pE.locator('main').innerText(), /Falta 1 de 3 personas/);
      // panel del organizador: la fila queda No paga y marca que lo indicó el participante
      const ctxO = await browser.newContext({ viewport: { width: 360, height: 780 }, locale: 'es-ES' });
      const pO = await ctxO.newPage();
      pO.setDefaultTimeout(8000);
      try {
        await pO.goto(base + '/?o=' + b.token_organizador, { waitUntil: 'networkidle' });
        await pO.fill('#pin', '123456');
        await pO.getByRole('button', { name: 'Entrar' }).click();
        await pO.waitForSelector('main li:has-text("Elena Vidal")');
        const filaOrgElena = pO.locator('main li', { hasText: 'Elena Vidal' }).first();
        const tOrg = await filaOrgElena.innerText();
        assert.match(tOrg, /No paga/, 'TEXTO: ' + tOrg.replace(/\n/g, ' | '));
        assert.match(tOrg, /indicado por el participante/, 'TEXTO: ' + tOrg.replace(/\n/g, ' | '));
        assert.match(tOrg, /Mis hijos pagan por mí/, 'TEXTO: ' + tOrg.replace(/\n/g, ' | '));
      } finally { await ctxO.close(); }
    } finally { await ctxE.close(); }
  });

  await check('estado No paga: sale de Faltan y del dinero, reversible', async () => {
    const r = await fetch(base + '/api/botes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        titulo: 'Cumple con Elena', descripcion: '', cuota_centavos: 1500,
        plazo: new Date(Date.now() + 2 * 86400000).toISOString(),
        metodos: ['bizum'], bizum: '600 123 456', enlace_pago: '', pin: '123456', participantes: ['Elena Vidal', 'Pablo'],
      }),
    });
    assert.equal(r.status, 201);
    const b = await r.json();
    const ctx7 = await browser.newContext({ viewport: { width: 360, height: 780 }, locale: 'es-ES' });
    const p7 = await ctx7.newPage();
    p7.setDefaultTimeout(8000);
    try {
      await p7.goto(`${base}/?o=${b.token_organizador}`, { waitUntil: 'networkidle' });
      await p7.fill('#pin', '123456');
      await p7.getByRole('button', { name: 'Entrar' }).click();
      await p7.waitForSelector('text=Centro de control');
      await p7.waitForSelector('main li:has-text("Elena Vidal")');
      // abrir editar en la fila de Elena y marcarla No paga
      await p7.locator('main li', { hasText: 'Elena Vidal' }).getByRole('button', { name: 'Editar' }).click();
      await p7.waitForSelector('#e-estado');
      await p7.selectOption('#e-estado', 'no_paga');
      await p7.locator('#e-guardar').click();
      await p7.waitForSelector('[role=dialog]', { state: 'detached' });
      await p7.waitForSelector('main li:has-text("Elena Vidal") >> text=No paga');
      const txt = await p7.locator('main').innerText();
      assert.match(txt, /No paga/);
      assert.match(txt, /1 persona · 1 no paga/);
      // pública: también excluida y sin botón Avisar en su fila
      await p7.goto(`${base}/?b=${b.token_grupo}`, { waitUntil: 'networkidle' });
      await p7.waitForSelector('#lista-pub li:has-text("Elena Vidal")');
      const filaPub = p7.locator('#lista-pub li', { hasText: 'Elena Vidal' });
      assert.match(await filaPub.innerText(), /No paga/);
      assert.equal(await filaPub.getByRole('button', { name: 'Avisar' }).count(), 0);
      assert.match(await p7.locator('main').innerText(), /Falta 1 de 1 persona/);
      // reversible
      await p7.goto(`${base}/?o=${b.token_organizador}`, { waitUntil: 'networkidle' });
      if (await p7.locator('#pin').count()) {
        await p7.fill('#pin', '123456');
        await p7.getByRole('button', { name: 'Entrar' }).click();
      }
      await p7.waitForSelector('main li:has-text("Elena Vidal")');
      await p7.locator('main li', { hasText: 'Elena Vidal' }).getByRole('button', { name: 'Editar' }).click();
      await p7.selectOption('#e-estado', 'pendiente');
      await p7.locator('#e-guardar').click();
      await p7.waitForSelector('[role=dialog]', { state: 'detached' });
      await p7.waitForFunction(() => document.querySelector('main')?.innerText.includes('2 personas') && !document.querySelector('main')?.innerText.includes('no paga'));
    } finally { await ctx7.close(); }
  });

  await check('filtro «No pagan» en pública y panel; botones del panel en columna lateral', async () => {
    const r = await fetch(base + '/api/botes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        titulo: 'Filtro No pagan', descripcion: '', cuota_centavos: 1500,
        plazo: new Date(Date.now() + 2 * 86400000).toISOString(),
        metodos: ['bizum'], bizum: '600 123 456', enlace_pago: '', pin: '123456', participantes: ['Ana', 'Luis', 'Marta'],
      }),
    });
    assert.equal(r.status, 201);
    const b = await r.json();
    const orgLogin = await fetch(base + '/api/org/sesion', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: b.token_organizador, pin: '123456' }),
    });
    const cookie = orgLogin.headers.get('set-cookie').split(';')[0];
    const pub = await (await fetch(`${base}/api/bote/${b.token_grupo}`)).json();
    const marta = pub.participantes.find((x) => x.nombre === 'Marta');
    const patch = await fetch(`${base}/api/org/participantes/${marta.id}`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({ estado: 'no_paga' }),
    });
    assert.equal(patch.status, 200);
    const ctxF = await browser.newContext({ viewport: { width: 360, height: 780 }, locale: 'es-ES' });
    const pF = await ctxF.newPage();
    pF.setDefaultTimeout(8000);
    try {
      await pF.goto(`${base}/?b=${b.token_grupo}`, { waitUntil: 'networkidle' });
      await pF.getByRole('button', { name: 'No pagan', exact: true }).click();
      await pF.waitForSelector('#lista-pub li:has-text("Marta")');
      assert.equal(await pF.locator('#lista-pub li').count(), 1);
      await pF.getByRole('button', { name: 'Todos', exact: true }).click();
      await pF.waitForSelector('#lista-pub li:has-text("Ana")');
      // panel: filtro No pagan y botones Editar en columna lateral (misma fila)
      await pF.goto(`${base}/?o=${b.token_organizador}`, { waitUntil: 'networkidle' });
      await pF.fill('#pin', '123456');
      await pF.getByRole('button', { name: 'Entrar' }).click();
      await pF.waitForSelector('main li:has-text("Marta")');
      const fila = pF.locator('main li', { hasText: 'Marta' }).first();
      const btnEd = fila.getByRole('button', { name: 'Editar' });
      const boxLi = await fila.boundingBox();
      const boxBtn = await btnEd.boundingBox();
      assert.ok(boxBtn.x > boxLi.x + boxLi.width / 2, 'Editar debe quedar a la derecha de la fila');
      assert.ok(Math.abs((boxBtn.y + boxBtn.height / 2) - (boxLi.y + 60)) < 70);
      await pF.getByRole('button', { name: 'No pagan', exact: true }).click();
      await pF.waitForFunction(() => document.querySelectorAll('main ul li').length === 1);
    } finally { await ctxF.close(); }
  });

  await check('unidad de la cuota: por familia cambia textos en público y panel, y el asistente la envía', async () => {
    // 1) bote creado por API con unidad familia
    const r = await fetch(base + '/api/botes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        titulo: 'Fiesta de fin de curso', descripcion: '', cuota_centavos: 1500, unidad: 'familia',
        plazo: new Date(Date.now() + 2 * 86400000).toISOString(),
        metodos: ['bizum'], bizum: '600 123 456', enlace_pago: '', pin: '123456', participantes: ['Familia Ruiz', 'Familia Gómez'],
      }),
    });
    assert.equal(r.status, 201);
    const b = await r.json();
    const ctxU = await browser.newContext({ viewport: { width: 360, height: 780 }, locale: 'es-ES' });
    const pU = await ctxU.newPage();
    pU.setDefaultTimeout(8000);
    try {
      await pU.goto(`${base}/?b=${b.token_grupo}`, { waitUntil: 'networkidle' });
      const txt = await pU.locator('main').innerText();
      assert.match(txt, /Faltan 2 de 2 familias/);
      assert.match(txt, /15,00\s?€[\s\S]*por familia/);
      assert.match(txt, /2 familias/);
      assert.equal(await pU.getByRole('button', { name: '¿Falta alguna familia? Añadir familia' }).count(), 1);
      assert.ok(!/personas/.test(txt), 'no debe decir personas en un bote por familia: ' + txt.slice(0, 200));
    } finally { await ctxU.close(); }

    // 2) panel del organizador: contadores, botón y modal usan la unidad
    const ctxO = await browser.newContext({ viewport: { width: 360, height: 780 }, locale: 'es-ES' });
    const pO = await ctxO.newPage();
    pO.setDefaultTimeout(8000);
    try {
      await pO.goto(`${base}/?o=${b.token_organizador}`, { waitUntil: 'networkidle' });
      await pO.fill('#pin', '123456');
      await pO.getByRole('button', { name: 'Entrar' }).click();
      await pO.waitForSelector('text=Copiar resumen para WhatsApp');
      const tOrg = await pO.locator('main').innerText();
      assert.match(tOrg, /2 familias/);
      assert.match(tOrg, /fam\./);
      await pO.getByRole('button', { name: 'Añadir familias' }).click();
      await pO.waitForSelector('#a-nombres');
      assert.match(await pO.locator('[role=dialog]').innerText(), /Nombre o nombres de la familia/);
      await pO.getByRole('button', { name: 'Cancelar' }).click();
      // editar bote: el selector de unidad viene en familia y se puede cambiar
      await pO.getByRole('button', { name: 'Editar bote' }).click();
      await pO.waitForSelector('#b-unidad');
      assert.equal(await pO.locator('#b-unidad').inputValue(), 'familia');
      await pO.locator('#b-unidad').selectOption('pareja');
      await pO.getByRole('button', { name: 'Guardar cambios' }).click();
      await pO.waitForSelector('[role=dialog]', { state: 'detached' });
      await pO.waitForFunction(() => document.querySelector('main')?.innerText.includes('2 parejas'));
    } finally { await ctxO.close(); }

    // 3) el asistente de creación envía la unidad elegida
    const ctxC = await browser.newContext({ viewport: { width: 360, height: 780 }, locale: 'es-ES' });
    const pC = await ctxC.newPage();
    pC.setDefaultTimeout(8000);
    try {
      await pC.goto(base + '/', { waitUntil: 'networkidle' });
      await pC.getByRole('button', { name: 'Crear un bote' }).click();
      await pC.waitForSelector('#f-titulo');
      assert.equal(await pC.locator('input[name=f-unidad]:checked').inputValue(), 'persona');
      await pC.locator('input[name=f-unidad][value=familia]').check({ force: true });
      await pC.fill('#f-titulo', 'Regalo con familia');
      assert.match(await pC.locator('label:has(#f-cuota)').innerText(), /Cuota por familia/);
      await pC.getByRole('button', { name: 'Siguiente' }).click();
      await pC.locator('label:has(#m-efectivo)').click();
      await pC.getByRole('button', { name: 'Siguiente' }).click();
      await pC.fill('#f-participantes', 'Familia Uno');
      await pC.fill('#f-pin', '123456');
      await pC.fill('#f-pin2', '123456');
      await pC.getByRole('button', { name: 'Crear bote' }).click();
      await pC.waitForSelector('text=Guarda este enlace');
      const hrefGrupo = await pC.getByRole('link', { name: 'Abrir Enlace para el grupo' }).getAttribute('href');
      const tok = new URL(hrefGrupo).searchParams.get('b');
      const pub = await (await fetch(`${base}/api/bote/${tok}`)).json();
      assert.equal(pub.unidad, 'familia');
    } finally { await ctxC.close(); }
  });

  await check('cuenta atrás muestra segundos', async () => {
    const ctx4 = await browser.newContext({ viewport: { width: 360, height: 780 }, locale: 'es-ES' });
    const p4 = await ctx4.newPage();
    p4.setDefaultTimeout(8000);
    await p4.goto(urlGrupo, { waitUntil: 'networkidle' });
    const seg = await p4.locator('#countdown [data-cd="s"]').innerText();
    assert.match(seg, /^\d+$/);
    const cls = await p4.locator('#countdown [data-cd="s"]').getAttribute('class');
    assert.match(cls, /text-2xl/);
    await ctx4.close();
  });

  await check('sin errores de JS en consola', async () => {
    // quitamos el 401 esperado de /api/org/bote al pulsar Modo Organizador sin sesión (es una comprobación normal)
    const reales = errores.filter((e) => !/401|Failed to load resource/.test(e));
    assert.deepEqual(reales, []);
  });
} finally {
  if (browser) await browser.close();
  srv.kill();
  fs.rmSync(dataDir, { recursive: true, force: true });
}
console.log(fallos ? `\n${fallos} prueba(s) fallida(s)` : '\nTodo OK');
process.exit(fallos ? 1 : 0);
