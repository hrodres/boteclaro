<p align="center">
  <img src="brand/logo.svg" alt="BoteClaro" width="360">
</p>

<p align="center">
  <strong>Botes compartidos para grupos de WhatsApp.</strong><br>
  Sin listas copiadas y pegadas. Sin registro. Sin dinero que se mueva por aquí.
</p>

<p align="center">
  <a href="LICENSE"><img alt="Licencia MIT" src="https://img.shields.io/badge/licencia-MIT-059669.svg"></a>
  <img alt="Node 24+" src="https://img.shields.io/badge/node-24%2B-1c1917.svg">
  <img alt="SQLite" src="https://img.shields.io/badge/almac%C3%A9n-SQLite-1c1917.svg">
  <img alt="Sin dependencias de producción" src="https://img.shields.io/badge/producci%C3%B3n-0%20dependencias-059669.svg">
</p>

Para regalos del cole, cenas de amigos o cualquier bote del grupo. Tú creas el
bote y compartes un enlace; cada persona ve cuánto le toca y pulsa «Ya he pagado».
Tú compruebas el dinero en tu banco y lo marcas como verificado.

**BoteClaro no mueve dinero**: solo registra avisos de pago y los verifica.

<p align="center">
  <img src="docs/screenshot-participante.png" alt="Vista participante en móvil" width="280">
  &nbsp;
  <img src="docs/screenshot-organizador.png" alt="Centro de control del organizador" width="280">
</p>

## Qué hace

**Vista participante** (`/?b=<token>`, pensada para móvil)

- Título, descripción, cuota por persona y cuenta atrás en días, horas y minutos.
  Naranja si queda menos de 24 h, roja si venció.
- «Faltan X de Y personas»: “En revisión” cuenta como participado.
- Teléfono para Bizum con botón de copiar, enlace de pago opcional y QR. Si no
  hay enlace, el QR muestra número, importe y concepto y avisa de que no abre Bizum.
- Buscador, filtros (Todos / Pendientes / Pagados) y agrupación por estado.
- En cada fila: nombre, estado, fecha del pago y nota pública.
- «Ya he pagado» solo en pendientes: método, nota privada por defecto con casilla
  para hacerla pública.
- No se muestran totales de dinero, historial ni botones de edición.

**Centro de control** (`/?o=<token>` + PIN)

- Dinero verificado, en revisión y pendiente, barra de progreso y plazo.
- Confirmar (solo en revisión) → Verificado. Rechazar → vuelve a Pendiente.
- Editar cualquier participante: nombre, estado, método, fecha y hora, nota.
- Añadir participantes de uno en uno o pegando varios nombres, sin duplicados.
- Editar título, descripción, cuota, plazo, Bizum, enlace y PIN.
- Copiar resumen para WhatsApp con iconos, cuota, plazo, datos de pago, lista
  por estado y enlace del grupo.
- Historial cronológico de avisos, confirmaciones, rechazos y ediciones.

**Portada** (`/`)

- Crear un bote en tres pasos (el bote, plazo y pago, personas y PIN) y obtener
  los dos enlaces: el del grupo y el secreto de organizador.
- Ver el bote de ejemplo si la instalación lo tiene sembrado.

## Cómo se ejecuta

Requisitos: Node 24 o superior. Sin dependencias de producción.

```bash
npm ci
npm run build          # compila Tailwind -> public/app.css
DATA_DIR=./data PORT=8090 npm start
```

Al primer arranque sobre una base vacía se crea el bote de demostración
«Regalo Profe Laura - 3ºB» y los enlaces se escriben en `data/demo-links.txt`
(también salen en el log):

- Participantes: `http://localhost:8090/?b=<token>`
- Organizador: `http://localhost:8090/?o=<token>` — PIN `1234`

### Docker

```bash
docker compose up -d --build
```

Un solo contenedor, puerto 8090, datos en `./data:/data`. El
`docker-compose.yml` del repo es de ejemplo: cambia el puerto o el volumen si te
hace falta. Para HTTPS, pon `COOKIE_SECURE=1` en el entorno del contenedor.

## Cómo funciona

- **Un proceso Node 24** (`server/server.js`) con SQLite embebido (`node:sqlite`).
  Sin framework HTTP ni ORM.
- **Frontend estático** en `public/`: JavaScript puro y Tailwind compilado a CSS.
  Todo el texto dinámico se pinta con `textContent`.
- **Dos tokens por bote**: el del grupo (para ver y avisar) y el secreto de
  organizador (para el centro de control). 128 bits aleatorios; el de grupo se
  guarda con SHA-256 y el de organizador solo como hash.
- **PIN de organizador**: 4–8 cifras, `scrypt` con sal, contador de intentos y
  bloqueo de 15 minutos tras 5 fallos, en tabla. La sesión es una cookie
  `HttpOnly` `SameSite=Strict` de 12 h que se obtiene al validar el PIN.
- **Separación de roles**: con el token de grupo no se puede verificar, editar
  ni borrar. Los endpoints `/api/org/*` exigen la cookie de sesión.
- **Privacidad**: el payload público no contiene notas privadas, auditoría ni
  importes totales. Las fechas las pone el servidor.
- **Carrera**: el aviso es un `UPDATE ... WHERE estado='pendiente'`; si dos
  personas avisan a la vez, la segunda recibe 409 «ya avisó».
- **Actualización**: polling cada 30 s y al volver a la pestaña.

### Un aviso es una declaración, no una prueba

Cualquiera con el enlace del grupo puede pulsar «Ya he pagado» en una fila. El
organizador comprueba el dinero y solo él marca «Verificado». Los cambios
manuales aparecen en público como «Registrado o editado por el organizador» y
quedan en el historial.

### Cuota y pagos ya verificados

Al avisar se guarda el importe esperado en `importe_centavos`; cambiar la cuota
después no altera lo ya verificado.

## Estructura

```
server/
  server.js     API HTTP, sesiones, permisos, auditoría
  db.js         apertura de SQLite, tokens y PIN
  schema.sql    tablas (idempotente)
  seed.js       bote de demostración
public/
  index.html    página única
  app.js        vistas participante y organizador, modales
  app.css       Tailwind compilado (generado)
  vendor/       qrcode-generator 1.4.4 (MIT)
src/input.css   entrada de Tailwind
tests/          api.test.js (node:test) y ui.smoke.mjs (Chromium)
brand/          logo, icono y variante clara (SVG)
docs/           capturas
```

## Pruebas

```bash
npm test        # API: 10 pruebas con node:test
npm run test:ui # UI con Chromium (playwright-core)
```

La prueba de UI usa Chromium de Playwright. Si no lo tienes en la ruta por
defecto, pásala en `CHROME_PATH`:

```bash
CHROME_PATH=/ruta/a/chrome npm run test:ui
```

## Limitaciones

- No hay cuentas: el enlace de organizador es la credencial; si se pierde, no se
  recupera desde la app.
- No hay correo ni notificaciones.
- Sin tiempo real: hasta 30 s de retraso.
- Sin importes parciales ni pagos conjuntos: la cuota es por persona.
- Sin panel de administración ni límite de peticiones por IP.
- Sin HTTPS incluido: ponlo detrás de un proxy o túnel si lo sacas de tu red.

## Licencia

MIT. Ver [LICENSE](LICENSE).

El código QR usa [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator)
de Kazuhiko Arase, licencia MIT (ver `public/vendor/qrcode.LICENSE.txt`).
