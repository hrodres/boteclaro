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
bote y compartes un enlace; cada persona ve cuánto le toca y pulsa «Avisar».
Tú compruebas el dinero en tu banco y lo marcas como verificado.

**BoteClaro no mueve dinero**: solo registra avisos de pago y los verifica.

<p align="center">
  <img src="docs/screenshot-participante.png" alt="Vista participante en móvil" width="280">
  &nbsp;
  <img src="docs/screenshot-organizador.png" alt="Centro de control del organizador" width="280">
</p>

## Qué hace

**Vista participante** (`/?b=<token>`, pensada para móvil)

- Título, descripción, quién organiza (opcional), cuota y unidad de la cuota
  (por persona, por familia, por pareja o por grupo) y cuenta atrás en días,
  horas, minutos y segundos. La unidad solo adapta el texto («Faltan 2 de 2
  familias», «Paga 15,00 € por familia», «Añadir familia»): cada fila siempre
  es un pago de una cuota entera. Naranja si queda menos de 24 h, roja si
  venció.
- El plazo máximo es de 30 días desde que se crea el bote (se valida también al
  editarlo).
- «Faltan X de Y personas»: “En revisión” cuenta como participado y las filas
  «No paga» no cuentan en Y.
- Tarjeta «Cómo pagar» como pasos numerados: 1) Importe: el importe en su caja
  gris con icono, etiqueta «Importe», cifra grande en verde («15,00 €») y
  «por persona» (o familia/pareja/grupo) al lado;
  2) Método: los métodos que acepte el bote, cada uno en su caja gris con icono
  en círculo — Bizum (etiqueta, teléfono y botón Copiar), transferencia con
  IBAN (etiqueta, IBAN y botón Copiar), efectivo («En efectivo, en mano al
  organizador») y/o enlace de pago («Abrir enlace» y «Ver QR» en una fila; el
  QR solo existe cuando hay enlace); 3) Concepto: «Pon de concepto:» con el texto
  en su caja, botón Copiar y la ayuda «Así el organizador reconoce tu pago en
  el banco» (solo si hay Bizum o transferencia); 4) Avisar: «Avisa en la lista»
  pulsando «Avisar» en tu fila. El concepto es opcional (si está vacío se usa
  el título). Si el organizador aún no indicó método, la tarjeta solo dice eso.
- Añadir a la lista: el botón «¿Falta alguien? Añadir persona» está siempre
  visible (mientras no se llegue a 50), esté o no quien pulsa en la lista. El
  campo acepta varios nombres separados por líneas o comas (máximo 10): se
  crean varias filas pendientes, una por persona, y los que ya existan se
  omiten avisando. Así un padre puede apuntar a sus hijos y pagar solo por
  ellos (o por varios) sin duplicarse a sí mismo. Cada fila se avisa con
  «Avisar» por separado; tope fijo de 50 personas en total y sin duplicados
  (normalizando tildes y mayúsculas). Si la lista está vacía es la acción
  principal. Las filas creadas o avisadas desde este móvil quedan marcadas
  como «Tú».
- Buscador y filtros (Todos / Pendientes / Pagados / No pagan); el buscador
  busca por nombre en cualquier estado. La lista se titula «Participantes».
- En cada fila: nombre, estado, fecha del pago y nota pública.
- «Avisar» solo en pendientes: abre un modal «Avisar al organizador» con dos
  opciones: «Ya he pagado» (método — solo los que acepta el bote —, nota
  privada por defecto con casilla para hacerla pública) o «No pago» (avisa de que no paga en este bote y admite una
  nota con el motivo; la fila pasa a «No paga» igual que si lo marca el
  organizador, sale de «Faltan» y de los totales, y en el panel se indica
  «indicado por el participante»). El campo de nota y su casilla de pública
  siguen disponibles en ambas opciones; en «No pago» la etiqueta pasa a «¿Por
  qué no pagas? (opcional)». No pisa un aviso de pago existente y es reversible
  por el organizador. Comparte el límite de avisos
  (`POST /api/bote/:token/no-paga`).
- **Bote cerrado**: si el organizador finalizó el bote, la ficha muestra
  «Bote cerrado» con la fecha, el contador desaparece, se oculta «Cómo pagar»,
  las filas pendientes ya no tienen «Avisar» y la zona de altas dice que la
  lista no admite altas. La API responde 409 `cerrado` a avisos, «No paga» y
  autoapuntado.
- No se muestran totales de dinero, historial ni botones de edición.

**Centro de control** (`/?o=<token>` + PIN)

- Dinero verificado, en revisión y pendiente, barra de progreso y plazo.
- Confirmar (solo en revisión) → Verificado (botón verde). Rechazar → vuelve
  a Pendiente (botón con borde y texto rojos). Los botones de cada participante
  (Confirmar / Rechazar / Editar) van en una columna lateral a la derecha de la
  fila, como el botón de la vista del colaborador. Mismos filtros que la vista
  pública (incluido «No pagan»).
- Acciones del organizador agrupadas en dos bloques: «Compartir con el grupo»
  (Copiar resumen para WhatsApp, Copiar enlace, Ver como participante) y
  «Gestionar el bote» (Añadir personas, Editar bote y Finalizar bote).
- **Finalizar bote**: abre una confirmación que explica que se para el
  contador, se muestra «Bote cerrado» con la fecha y nadie más puede avisar,
  marcar «No paga» ni apuntarse (la lista, el dinero y el historial siguen
  visibles). Queda en el historial como `bote_finalizado`. Mientras está
  cerrado, la fila del plazo se sustituye por «Bote cerrado» con la fecha y un
  botón «Reabrir bote» (`bote_reabierto` en el historial). El resumen de
  WhatsApp cambia el plazo por «🔒 Bote cerrado el …».
- Editar cualquier participante: nombre, estado, método, fecha y hora, nota.
  El estado incluye **No paga**: la fila queda en gris, sale de «Faltan», de los
  totales de dinero y de la barra (útil cuando la lista tiene padres pero la
  cuota es por hijo), y se puede revertir a Pendiente. En la vista pública
  aparece como «No paga» y sin botón «Avisar».
- Añadir participantes de uno en uno o pegando varios nombres, sin duplicados.
- Editar título, descripción, organiza, unidad de la cuota (por persona,
  familia, pareja o grupo), cuota, plazo, formas de pago aceptadas (Bizum con
  su teléfono, efectivo, transferencia con IBAN y enlace de pago), concepto y
  PIN. Al menos una forma de pago es obligatoria; cada forma pide su dato.
- Copiar resumen para WhatsApp con iconos, cuota, plazo, datos de pago, lista
  por estado y enlace del grupo.
- Marca «Se apuntó» en los participantes que se añadieron ellos mismos.
- Historial cronológico de avisos, confirmaciones, rechazos y ediciones,
  colapsable: plegado por defecto con el número de movimientos y se abre con
  un clic (no se edita desde la app).

**Portada** (`/`)

- Crear un bote en tres pasos (el bote con la unidad de cuota, plazo y pago, personas y PIN) y obtener
  el enlace del grupo. Para entrar como organizador se abre ese mismo enlace y se pulsa
  «Modo Organizador» con el PIN.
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
- Organizador: `http://localhost:8090/?o=<token>` — PIN `123456`

### Docker

```bash
ADMIN_PASSWORD='algo-largo-y-secreto' docker compose up -d --build
```

Un solo contenedor, puerto 8090, datos en `./data:/data`. El
`docker-compose.yml` del repo es de ejemplo: cambia el puerto o el volumen si te
hace falta. Para HTTPS, pon `COOKIE_SECURE=1` en el entorno del contenedor.

### Admin (`/admin`)

Opcional. Se activa con la variable de entorno `ADMIN_PASSWORD` (8 caracteres o
más); sin ella `/admin` responde «Admin desactivado». El panel muestra todos los
botes y permite:

- borrar un bote (con confirmación),
- **regenerar el enlace de organizador** (el atajo `?o=` anterior deja de valer;
  el acceso con el enlace del grupo y el PIN sigue funcionando),
- **resetear el PIN** de organizador (se genera uno nuevo de 6 cifras),
- ver el título, la cuota, el progreso y el plazo de cada bote.

La contraseña se compara en tiempo constante, hay bloqueo de 15 minutos tras 5
fallos y la sesión es una cookie `HttpOnly` de 12 h. Cada acción de admin queda
en el historial del bote con autor «admin». El admin puede ver notas privadas de
cualquier bote: es la puerta que abre todo, protégelo (y no lo expongas fuera de
tu red sin HTTPS).

## Cómo funciona

- **Un proceso Node 24** (`server/server.js`) con SQLite embebido (`node:sqlite`).
  Sin framework HTTP ni ORM.
- **Frontend estático** en `public/`: JavaScript puro y Tailwind compilado a CSS.
  Todo el texto dinámico se pinta con `textContent`.
- **Dos tokens por bote**: el del grupo (para ver y avisar) y el secreto de
  organizador (para el centro de control). 128 bits aleatorios; el de grupo se
  guarda con SHA-256 y el de organizador solo como hash.
- **PIN de organizador**: 6–12 cifras al crearlo o cambiarlo (el login admite también
  PIN antiguos de 4–5 cifras ya guardados), `scrypt` con sal, contador de intentos y
  bloqueo de 15 minutos tras 5 fallos, en tabla. La sesión es una cookie
  `HttpOnly` `SameSite=Strict` de 12 h que se obtiene al validar el PIN.
- **Separación de roles**: con el token de grupo no se puede verificar, editar
  ni borrar. Los endpoints `/api/org/*` exigen la cookie de sesión.
- **Privacidad**: el payload público no contiene notas privadas, auditoría ni
  importes totales. Las fechas las pone el servidor.
- **Carrera**: el aviso es un `UPDATE ... WHERE estado='pendiente'`; si dos
  personas avisan a la vez, la segunda recibe 409 «ya avisó».
- **Actualización**: polling cada 30 s y al volver a la pestaña.
- **Cabeceras**: `Content-Security-Policy` estricta sin scripts inline, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `Permissions-Policy` y `Cross-Origin-Opener-Policy` en API y estáticos.
- **Límite por IP**: ventana deslizante en memoria por cubo (crear, avisos, autoapuntado y login); responde 429 con `Retry-After`.

### Un aviso es una declaración, no una prueba

Cualquiera con el enlace del grupo puede pulsar «Avisar» en una fila. El
organizador comprueba el dinero y solo él marca «Verificado». Los cambios
manuales aparecen en público como «Registrado o editado por el organizador» y
quedan en el historial. Un aviso rechazado no cuenta como edición: la fila
muestra «Aviso rechazado por el organizador» (y «· aviso rechazado» en el
panel) hasta que vuelva a avisar, se marque «No paga» o se edite la fila.

### Formas de pago

El organizador elige al crear el bote (y puede cambiarlas al editarlo) entre
Bizum, efectivo, transferencia y enlace de pago; al menos una. Cada una exige
su dato: teléfono para Bizum, IBAN para transferencia, URL para el enlace.
El aviso de pago solo acepta un método de los que acepta el bote (si llega
otro, 400). Los botes anteriores a esta regla derivan sus métodos de lo que
tenían (Bizum y/o enlace).

### Cuota y pagos

Al avisar se guarda el importe esperado en `importe_centavos`. La cuota se puede
editar mientras nadie haya avisado de un pago; en cuanto hay un aviso o un pago
registrado, la cuota queda bloqueada (el servidor devuelve 409 `cuota_bloqueada`
y el campo aparece deshabilitado en el centro de control). Para otra cuota, se
crea un bote nuevo.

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
tests/          api.test.js, api.exhaustive.test.js y uso.test.js (node:test) y ui.*.mjs (Chromium)
brand/          logo, icono y variante clara (SVG)
docs/           capturas
```

## Pruebas

```bash
npm test        # API + exhaustivas + prueba de uso real (node:test)
npm run test:ui # UI con Chromium (playwright-core)
```

La prueba de UI usa Chromium de Playwright. Si no lo tienes en la ruta por
defecto, pásala en `CHROME_PATH`:

```bash
CHROME_PATH=/ruta/a/chrome npm run test:ui
```

## Limitaciones

- No hay cuentas ni correo. Para entrar como organizador basta abrir el enlace
  del grupo, pulsar «Modo Organizador» y escribir el PIN; el enlace `?o=…` es
  solo un atajo. Si se olvida el PIN, lo resuelve el administrador de la
  instalación (ver Admin más abajo).
- Sin tiempo real: hasta 30 s de retraso.
- Sin importes parciales ni pagos conjuntos: cada fila paga una cuota entera
  (por persona, familia, pareja o grupo, según la unidad del bote).
- **Límite de peticiones por IP** en memoria (se reinicia al reiniciar el
  proceso): crear bote 10/h, avisos de pago 30/10 min, autoapuntado 20/10 min y
  login (PIN o admin) 20/10 min. Al pasarse responde `429 rate_limit` con
  `Retry-After` y «reintentar_en». Por defecto usa la IP de la conexión; si está
  detrás de un proxy de confianza, pon `TRUST_PROXY=1` para leer
  `X-Forwarded-For`. Quedan exentos quien tiene sesión de admin o de
  organizador (cookie válida) y las IPs de `RATE_LIMIT_EXEMPT` (lista separada
  por comas).
- Sin HTTPS incluido: ponlo detrás de un proxy o túnel si lo sacas de tu red.

## Licencia

MIT. Ver [LICENSE](LICENSE).

El código QR usa [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator)
de Kazuhiko Arase, licencia MIT (ver `public/vendor/qrcode.LICENSE.txt`).
