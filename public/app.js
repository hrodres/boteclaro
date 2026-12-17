// BoteClaro — frontend sin framework. Todo el texto dinámico se pinta con textContent.

// ------------------------------------------------------------------ estado
const S = {
  view: 'home',
  tokenGrupo: null,
  orgToken: null,
  pub: null,
  org: null,
  offset: 0,
  cargando: false,
  networkError: false,
  filtro: 'todos',
  busqueda: '',
  modalAbierto: false,
  ultimaSync: 0,
  firmaPub: '',
  firmaOrg: '',
  orgReloj: null,
  reloj: null,
  polling: null,
  creado: null,
  create: null,
  orgExpirada: false,
  admin: null,
  adminBotes: null,
  adminError: null,
  adminBoteId: null,
  apuntando: false,
};

const ICONS = {
  copy: '<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
  qr: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3h-3zM20 13v1M13 20h1M18 17h3v4h-3z"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  alert: '<path d="M12 9v4M12 17h.01"/><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
  trash: '<path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6M14 11v6"/>',
  lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 11h18"/>',
  phone: '<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.4 2.1L8.1 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2Z"/>',
  link: '<path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/>',
  left: '<path d="m15 18-6-6 6-6"/>',
  right: '<path d="m9 18 6-6-6-6"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8"/>',
  share: '<path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/><path d="m16 6-4-4-4 4M12 2v13"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 16v-4M12 8h.01"/>',
  eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
  shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z"/><path d="m9 12 2 2 4-4"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5M21 12H9"/>',
  wallet: '<path d="M19 7V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-2"/><path d="M21 12h-6a2 2 0 0 0 0 4h6v-4Z"/>',
  efectivo: '<rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="2.6"/><path d="M6 12h.01M18 12h.01"/>',
  banco: '<path d="M3 10 12 4l9 6"/><path d="M5 10v8M19 10v8M9 10v8M15 10v8M3 20h18"/>',
  punto: '<circle cx="12" cy="12" r="3.5" fill="currentColor"/>',
};

const ESTADOS = {
  pendiente: { label: 'Pendiente', chip: 'bg-stone-100 text-stone-700 ring-stone-200', dot: 'bg-stone-400', fila: 'border-l-stone-300 bg-white' },
  en_revision: { label: 'En revisión', chip: 'bg-amber-50 text-amber-800 ring-amber-300', dot: 'bg-amber-500', fila: 'border-l-amber-500 bg-amber-50/60' },
  verificado: { label: 'Verificado', chip: 'bg-emerald-50 text-emerald-800 ring-emerald-300', dot: 'bg-emerald-500', fila: 'border-l-emerald-500 bg-emerald-50/50' },
  no_paga: { label: 'No paga', chip: 'bg-stone-100 text-stone-500 ring-stone-200', dot: 'bg-stone-300', fila: 'border-l-stone-300 bg-stone-50/70' },
};

const METODOS = { bizum: 'Bizum', efectivo: 'Efectivo', transferencia: 'Transferencia', enlace: 'Enlace de pago', otro: 'Otro' };
const METODOS_BOTE = ['bizum', 'efectivo', 'transferencia', 'enlace'];
const metodosBote = (b) => {
  const m = String(b?.metodos || '').split(',').filter((x) => METODOS_BOTE.includes(x));
  if (m.length) return m;
  const d = [];
  if (b?.bizum) d.push('bizum');
  if (b?.enlace_pago) d.push('enlace');
  return d;
};

// La cuota puede ser por persona, por familia, por pareja o por grupo. Solo cambia el texto
// que rodea a cada fila; el cálculo (una fila = un pago) es siempre el mismo.
const UNIDADES = {
  persona: {
    label: 'Por persona', por: 'por persona', uno: 'persona', plural: 'personas', corto: 'pers.',
    cada: 'Cada persona', faltaAlguien: '¿Falta alguien? Añadir persona', anadirTitulo: 'Añadir personas',
    anadirNombre: 'Nombre o nombres', anadirUno: 'nombre',
    noPaga: (n) => `${n} no paga${n === 1 ? '' : 'n'}`,
    filaNoPaga: 'Esta persona no paga en este bote',
  },
  familia: {
    label: 'Por familia', por: 'por familia', uno: 'familia', plural: 'familias', corto: 'fam.',
    cada: 'Cada familia', faltaAlguien: '¿Falta alguna familia? Añadir familia', anadirTitulo: 'Añadir familias',
    anadirNombre: 'Nombre o nombres de la familia', anadirUno: 'familia',
    noPaga: (n) => `${n} no paga${n === 1 ? '' : 'n'}`,
    filaNoPaga: 'Esta familia no paga en este bote',
  },
  pareja: {
    label: 'Por pareja', por: 'por pareja', uno: 'pareja', plural: 'parejas', corto: 'parejas',
    cada: 'Cada pareja', faltaAlguien: '¿Falta alguna pareja? Añadir pareja', anadirTitulo: 'Añadir parejas',
    anadirNombre: 'Nombre o nombres de la pareja', anadirUno: 'pareja',
    noPaga: (n) => `${n} no paga${n === 1 ? '' : 'n'}`,
    filaNoPaga: 'Esta pareja no paga en este bote',
  },
  grupo: {
    label: 'Por grupo', por: 'por grupo', uno: 'grupo', plural: 'grupos', corto: 'grupos',
    cada: 'Cada grupo', faltaAlguien: '¿Falta algún grupo? Añadir grupo', anadirTitulo: 'Añadir grupos',
    anadirNombre: 'Nombre o nombres del grupo', anadirUno: 'grupo',
    noPaga: (n) => `${n} no paga${n === 1 ? '' : 'n'}`,
    filaNoPaga: 'Este grupo no paga en este bote',
  },
};
const unidadDe = (bote) => UNIDADES[bote?.unidad] || UNIDADES.persona;
const cuentaUnidad = (u, n) => `${n} ${n === 1 ? u.uno : u.plural}`;

// ------------------------------------------------------------------ utilidades DOM
function el(tag, attrs, ...kids) {
  const n = document.createElement(tag);
  if (attrs) {
    for (const [k, v] of Object.entries(attrs)) {
      if (v == null || v === false) continue;
      if (k === 'class') n.className = v;
      else if (k.startsWith('on') && typeof v === 'function') n.addEventListener(k.slice(2).toLowerCase(), v);
      else if (k === 'value') n.value = v;
      else if (k === 'checked' || k === 'disabled' || k === 'selected') n[k] = !!v;
      else n.setAttribute(k, v === true ? '' : String(v));
    }
  }
  append(n, kids);
  return n;
}

const ICONO_METODO = { bizum: 'phone', efectivo: 'efectivo', transferencia: 'banco', enlace: 'link', otro: 'wallet' };
function iconoMetodo(val, cls = 'h-4 w-4') {
  return ICONO_METODO[val] ? icon(ICONO_METODO[val], cls) : null;
}

function append(n, kids) {
  for (const kid of kids.flat(Infinity)) {
    if (kid == null || kid === false) continue;
    n.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
  }
}

function icon(name, cls = 'h-4 w-4') {
  const span = document.createElement('span');
  span.className = 'inline-flex shrink-0 ' + cls;
  span.setAttribute('aria-hidden', 'true');
  span.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="h-full w-full">${ICONS[name] || ''}</svg>`;
  return span;
}

// ------------------------------------------------------------------ formato
const EUR = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' });
const money = (c) => EUR.format((Number(c) || 0) / 100);

function fechaCorta(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  return d.toLocaleString('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false });
}

function fechaLarga(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  return d.toLocaleString('es-ES', { weekday: 'short', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', hour12: false });
}

function toLocalInput(iso) {
  const d = iso ? new Date(iso) : new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

function iniciales(nombre) {
  return String(nombre).trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() || '').join('');
}

function norm(s) {
  return String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
}

// Ids de participantes creados/avisados desde este navegador (puede haber varios: hijos, familia…)
function misIds(token) {
  try {
    const raw = localStorage.getItem('bc_yo_' + token);
    if (!raw) return [];
    if (raw.startsWith('[')) { const a = JSON.parse(raw); return Array.isArray(a) ? a : []; }
    return [raw]; // formato antiguo: un solo id
  } catch { return []; }
}

function guardarMisIds(token, ids) {
  try {
    const set = new Set(misIds(token));
    for (const id of ids) if (id) set.add(id);
    localStorage.setItem('bc_yo_' + token, JSON.stringify([...set]));
  } catch { /* modo privado */ }
}

function restante(plazoIso) {
  return Date.parse(plazoIso) - (Date.now() + S.offset);
}

function textoRestante(plazoIso) {
  const ms = restante(plazoIso);
  if (ms <= 0) return 'plazo vencido';
  const d = Math.floor(ms / 86400000);
  const h = Math.floor(ms / 3600000) % 24;
  const m = Math.floor(ms / 60000) % 60;
  if (d > 0) return `${d} d ${h} h`;
  if (h > 0) return `${h} h ${m} min`;
  return `${Math.max(1, m)} min`;
}

// ------------------------------------------------------------------ red
async function api(path, { method = 'GET', body } = {}) {
  const res = await fetch(path, {
    method,
    credentials: 'same-origin',
    headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  let json = null;
  try { json = await res.json(); } catch { /* respuesta no JSON */ }
  return { status: res.status, ok: res.ok, json };
}

function mensajeError(r, fallback = 'Algo no ha ido bien. Inténtalo de nuevo.') {
  if (!r) return 'Sin conexión con el servidor. Comprueba tu red e inténtalo otra vez.';
  const j = r.json || {};
  if (r.status === 0) return 'Sin conexión con el servidor.';
  if (j.error === 'validacion') return (typeof j.mensaje === 'string' && j.mensaje.trim()) ? j.mensaje : 'Revisa los campos marcados.';
  if (j.error === 'bloqueado') return `Demasiados intentos fallidos. Vuelve a probar en ${j.minutos} minutos.`;
  if (j.error === 'ya_avisado') return j.mensaje || 'Otra persona ya avisó de este pago.';
  if (j.error === 'sesion') return 'La sesión ha caducado. Vuelve a entrar desde el enlace del grupo o de organizador.';
  if (j.error === 'estado_invalido') return (typeof j.mensaje === 'string' && j.mensaje.trim()) ? j.mensaje : 'Ese participante ya no está en revisión. Actualiza la lista.';
  if (j.error === 'cerrado') return j.mensaje || 'El bote está cerrado.';
  if (r.status === 429) return 'Demasiados intentos. Espera un poco.';
  if (typeof j.mensaje === 'string' && j.mensaje.trim()) return j.mensaje;
  return fallback;
}

// ------------------------------------------------------------------ toasts y modales
function toast(msg, tipo = 'ok') {
  const box = document.getElementById('toasts');
  if (!box) return;
  const t = el('div', {
    class: 'pointer-events-auto max-w-[92vw] rounded-full px-4 py-2 text-center text-sm font-medium shadow-lg ' +
      (tipo === 'error' ? 'bg-red-700 text-white' : 'bg-stone-900 text-white'),
    role: 'status',
  }, msg);
  box.append(t);
  setTimeout(() => t.remove(), 3800);
}

async function copiar(texto, msg = 'Copiado al portapapeles') {
  let ok = false;
  try {
    if (navigator.clipboard && window.isSecureContext) { await navigator.clipboard.writeText(texto); ok = true; }
  } catch { /* probamos el método clásico */ }
  if (!ok) {
    const ta = document.createElement('textarea');
    ta.value = texto;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.append(ta);
    ta.select();
    try { ok = document.execCommand('copy'); } catch { ok = false; }
    ta.remove();
  }
  toast(ok ? msg : 'No se pudo copiar. Selecciona el texto y cópialo a mano.', ok ? 'ok' : 'error');
  return ok;
}

let ultimoFoco = null;

function abrirModal(build) {
  cerrarModal(true);
  ultimoFoco = document.activeElement;
  S.modalAbierto = true;
  const root = document.getElementById('modales');
  const panel = el('div', {
    class: 'relative max-h-[92dvh] w-full overflow-y-auto rounded-t-3xl bg-white p-5 shadow-2xl ring-1 ring-stone-900/5 sm:max-w-md sm:rounded-3xl',
    role: 'dialog', 'aria-modal': 'true',
  });
  const backdrop = el('div', {
    class: 'fixed inset-0 z-50 flex items-end justify-center bg-stone-950/45 sm:items-center sm:p-4',
    onclick: (e) => { if (e.target === backdrop) cerrarModal(); },
    onkeydown: trapTab,
  }, panel);
  root.replaceChildren(backdrop);
  build(panel);
  document.body.classList.add('overflow-hidden');
  const focusable = panel.querySelector('input:not([type=checkbox]):not([type=radio]), select, textarea, button');
  if (focusable) focusable.focus();
}

function trapTab(e) {
  if (e.key !== 'Tab') return;
  const panel = e.currentTarget;
  const items = [...panel.querySelectorAll('button, [href], input, select, textarea')].filter((x) => !x.disabled && x.offsetParent !== null);
  if (!items.length) return;
  const first = items[0], last = items[items.length - 1];
  if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
}

function cerrarModal(silencioso = false) {
  if (!S.modalAbierto && !document.getElementById('modales')?.firstChild) return;
  const root = document.getElementById('modales');
  if (root) root.replaceChildren();
  document.body.classList.remove('overflow-hidden');
  S.modalAbierto = false;
  if (!silencioso) {
    render();
    if (ultimoFoco && document.contains(ultimoFoco)) { try { ultimoFoco.focus(); } catch { /* nada */ } }
  }
  ultimoFoco = null;
}

function modalHeader(panel, titulo, subtitulo) {
  panel.append(el('div', { class: 'mb-4 flex items-start justify-between gap-3' },
    el('div', null,
      el('h2', { class: 'text-lg font-bold tracking-tight' }, titulo),
      subtitulo ? el('p', { class: 'mt-0.5 text-sm text-stone-500' }, subtitulo) : null,
    ),
    el('button', {
      type: 'button', class: 'inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-stone-500 hover:bg-stone-100', 'aria-label': 'Cerrar',
      onclick: () => cerrarModal(),
    }, icon('x', 'h-5 w-5')),
  ));
}

function campo(label, control, hint) {
  return el('label', { class: 'block' },
    el('span', { class: 'mb-1 block text-sm font-medium text-stone-700' }, label),
    control,
    hint ? el('span', { class: 'mt-1 block text-xs text-stone-500' }, hint) : null,
  );
}

const INPUT = 'w-full rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-base text-stone-900 outline-none placeholder:text-stone-400 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 min-h-11';
const BTN_PRIMARY = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-emerald-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2 disabled:opacity-60';
const BTN_SECONDARY = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-stone-300 bg-white px-4 py-2.5 text-sm font-semibold text-stone-800 hover:bg-stone-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-stone-400 disabled:opacity-60';
const BTN_GHOST = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-3 py-2 text-sm font-medium text-stone-600 hover:bg-stone-100 disabled:opacity-60';
const BTN_WARN = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-amber-300 bg-white px-4 py-2.5 text-sm font-semibold text-amber-800 hover:bg-amber-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 disabled:opacity-60';

// ------------------------------------------------------------------ reloj y polling
function pintarReloj() {
  const plazo = S.pub?.plazo || S.org?.bote?.plazo;
  const root = document.getElementById('countdown');
  if (!plazo || !root) return;
  const cerrado = S.pub?.cerrado_en || S.org?.bote?.cerrado_en;
  if (cerrado) {
    for (const k of ['d', 'h', 'm', 's']) root.querySelector(`[data-cd="${k}"]`).textContent = '0';
    const nota = document.getElementById('cd-nota');
    if (nota) {
      nota.textContent = `Bote cerrado el ${fechaCorta(cerrado)}`;
      nota.className = 'mt-2 text-center text-xs font-medium text-stone-600';
    }
    return;
  }
  const ms = restante(plazo);
  const vencido = ms <= 0;
  const naranja = !vencido && ms < 86400000;
  const d = vencido ? 0 : Math.floor(ms / 86400000);
  const h = vencido ? 0 : Math.floor(ms / 3600000) % 24;
  const m = vencido ? 0 : Math.floor(ms / 60000) % 60;
  const s = vencido ? 0 : Math.floor(ms / 1000) % 60;
  root.querySelector('[data-cd="d"]').textContent = String(d);
  root.querySelector('[data-cd="h"]').textContent = String(h);
  root.querySelector('[data-cd="m"]').textContent = String(m);
  root.querySelector('[data-cd="s"]').textContent = String(s);
  const tono = vencido ? 'bg-red-50 text-red-700 ring-red-300' : naranja ? 'bg-orange-50 text-orange-700 ring-orange-300' : 'bg-stone-50 text-stone-900 ring-stone-200';
  for (const box of root.querySelectorAll('.cd-box')) box.className = 'cd-box rounded-2xl px-2 py-3 text-center ring-1 ' + tono;
  const nota = document.getElementById('cd-nota');
  if (nota) {
    nota.textContent = vencido ? `El plazo terminó el ${fechaLarga(plazo)}` : naranja ? 'Queda menos de un día' : `Plazo: ${fechaLarga(plazo)}`;
    nota.className = 'mt-2 text-center text-xs ' + (vencido ? 'font-medium text-red-700' : naranja ? 'font-medium text-orange-700' : 'text-stone-500');
  }
}

function construirCountdown() {
  const caja = (label, key) => el('div', { class: 'cd-box rounded-2xl px-2 py-3 text-center ring-1 bg-stone-50 text-stone-900 ring-stone-200' },
    el('div', { class: 'text-2xl font-bold tabular-nums', 'data-cd': key }, '0'),
    el('div', { class: 'text-[10px] font-medium uppercase tracking-tight opacity-80' }, label),
  );
  return el('div', null,
    el('div', { id: 'countdown', class: 'grid grid-cols-4 gap-2' },
      caja('Días', 'd'), caja('Horas', 'h'), caja('Minutos', 'm'), caja('Segundos', 's')),
    el('p', { id: 'cd-nota', class: 'mt-2 text-center text-xs text-stone-500' }, ''),
  );
}

function iniciarReloj() {
  if (S.reloj) clearInterval(S.reloj);
  pintarReloj();
  if (S.view === 'public' && S.pub?.cerrado_en) { S.reloj = null; return; }
  S.reloj = setInterval(pintarReloj, 1000);
}

function pararReloj() {
  if (S.reloj) { clearInterval(S.reloj); S.reloj = null; }
  if (S.orgReloj) { clearInterval(S.orgReloj); S.orgReloj = null; }
}

function iniciarPolling() {
  if (S.polling) clearInterval(S.polling);
  S.polling = setInterval(() => {
    if (document.hidden) return;
    if (S.view === 'public' || S.view === 'org') refrescar(true);
  }, 30000);
}

function pararPolling() {
  if (S.polling) { clearInterval(S.polling); S.polling = null; }
}

async function refrescar(auto = true) {
  if (S.view === 'public') return cargarPublico();
  if (S.view === 'org') return cargarOrg();
}

// ------------------------------------------------------------------ carga de datos
// Firma estable de la respuesta: ignora `ahora` para detectar cambios reales.
const firmaDatos = (j) => JSON.stringify(j, (k, v) => (k === 'ahora' ? undefined : v));

async function cargarPublico() {
  if (!S.tokenGrupo) return;
  try {
    const r = await api('/api/bote/' + encodeURIComponent(S.tokenGrupo));
    if (r.status === 404) { S.pub = null; S.networkError = false; S.cargando = false; S.view = 'noencontrado'; if (!S.modalAbierto) render(); return; }
    if (!r.ok) { S.networkError = true; S.cargando = false; if (!S.modalAbierto) render(); return; }
    const firma = firmaDatos(r.json);
    const igual = firma === S.firmaPub && !!S.pub && !S.networkError;
    S.pub = r.json;
    S.firmaPub = firma;
    S.offset = Date.parse(r.json.ahora) - Date.now();
    S.ultimaSync = Date.now();
    S.networkError = false;
    S.cargando = false;
    if (!S.modalAbierto && !igual) render();
  } catch {
    S.networkError = true;
    S.cargando = false;
    if (!S.modalAbierto) render();
  }
}

async function cargarOrg() {
  try {
    const r = await api('/api/org/bote');
    if (r.status === 401) {
      S.org = null;
      S.ultimaSync = Date.now();
      if (S.orgToken) { S.view = 'pin'; }
      else { S.orgExpirada = true; S.view = 'org'; }
      if (!S.modalAbierto) render();
      return;
    }
    if (!r.ok) { S.networkError = true; S.cargando = false; if (!S.modalAbierto) render(); return; }
    const firma = firmaDatos(r.json);
    const igual = firma === S.firmaOrg && !!S.org && !S.networkError;
    S.org = r.json;
    S.firmaOrg = firma;
    if (r.json.bote?.token_grupo) S.tokenGrupo = r.json.bote.token_grupo;
    S.offset = Date.parse(r.json.ahora) - Date.now();
    S.ultimaSync = Date.now();
    S.networkError = false;
    S.cargando = false;
    if (!S.modalAbierto && !igual) render();
  } catch {
    S.networkError = true;
    S.cargando = false;
    if (!S.modalAbierto) render();
  }
}

// ------------------------------------------------------------------ navegación
function irA(view) {
  S.view = view;
  S.cargando = false;
  if (view !== 'public' && view !== 'org') { pararReloj(); pararPolling(); }
  render();
}

function irInicio() {
  S.view = 'home';
  S.pub = null;
  S.tokenGrupo = null;
  S.creado = null;
  history.replaceState({}, '', '/');
  pararReloj(); pararPolling();
  render();
}

function abrirPublico(token, { push = false } = {}) {
  S.tokenGrupo = token;
  S.view = 'public';
  S.pub = null;
  S.cargando = true;
  S.filtro = 'todos';
  S.busqueda = '';
  if (push) history.replaceState({}, '', '/?b=' + encodeURIComponent(token));
  render();
  cargarPublico().then(() => {
    if (S.view === 'public') { iniciarReloj(); iniciarPolling(); }
  });
}

// ------------------------------------------------------------------ render raíz
function render() {
  const app = document.getElementById('app');
  if (!app) return;
  const y = window.scrollY;
  const claveVista = S.view + '|' + (S.tokenGrupo || S.org?.bote?.id || S.adminBoteId || '');
  const mismaVista = S._vistaRender === claveVista;
  document.getElementById('offline')?.classList.toggle('hidden', !(S.networkError || !navigator.onLine));
  app.replaceChildren();
  switch (S.view) {
    case 'home': renderHome(app); break;
    case 'create': renderCreate(app); break;
    case 'public': renderPublic(app); break;
    case 'pin': renderPin(app); break;
    case 'org': renderOrg(app); break;
    case 'created': renderCreated(app); break;
    case 'admin': renderAdmin(app); break;
    default: renderNoEncontrado(app);
  }
  S._vistaRender = claveVista;
  window.scrollTo(0, mismaVista ? y : 0);
}

function cabecera(accion) {
  return el('header', { class: 'sticky top-0 z-30 border-b border-stone-200/70 bg-stone-50/90 backdrop-blur' },
    el('div', { class: 'mx-auto flex max-w-md items-center justify-between gap-2 px-4 py-2.5' },
      el('button', { type: 'button', class: 'flex min-h-11 items-center gap-2 rounded-xl pr-2 text-[15px] font-bold tracking-tight text-stone-900', onclick: irInicio },
        el('span', { class: 'flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-600 text-white', 'aria-hidden': 'true' },
          el('span', { class: 'text-sm font-black' }, 'B')),
        'BoteClaro',
      ),
      accion || null,
    ),
  );
}

// ------------------------------------------------------------------ portada
function renderHome(app) {
  app.append(
    cabecera(),
    el('main', { id: 'contenido', class: 'mx-auto max-w-md space-y-4 px-4 pb-16 pt-6' },
      el('section', { class: 'rounded-3xl bg-white p-6 shadow-sm ring-1 ring-stone-200/70' },
        el('h1', { class: 'text-3xl font-extrabold leading-tight tracking-tight' }, 'Saber quién ha pagado,', el('br'), 'sin copiar y pegar listas.'),
        el('p', { class: 'mt-3 text-[15px] leading-relaxed text-stone-600' }, 'Para regalos del cole, cenas de amigos o cualquier bote del grupo de WhatsApp. Tú creas el bote; cada persona marca su pago y tú confirmas lo que ves en el banco.'),
        el('div', { class: 'mt-5 flex flex-col gap-2' },
          el('button', { type: 'button', class: BTN_PRIMARY + ' w-full text-base', onclick: () => { S.create = nuevoCrear(); irA('create'); } }, icon('plus', 'h-5 w-5'), 'Crear un bote'),
          el('button', { type: 'button', id: 'btn-demo', class: BTN_SECONDARY + ' w-full', onclick: abrirDemo }, icon('eye', 'h-4 w-4'), 'Ver el bote de ejemplo'),
        ),
        el('p', { id: 'demo-aviso', class: 'mt-2 hidden text-center text-xs text-stone-500' }, 'El bote de ejemplo solo está disponible en la instalación con datos de demostración.'),
      ),
      el('section', { class: 'grid grid-cols-1 gap-2 text-sm text-stone-600' },
        rasgo('Sin registro', 'Los participantes entran con un enlace. No hay cuentas ni contraseñas.'),
        rasgo('Cada uno avisa, tú confirmas', 'Cada persona avisa de su pago; solo el organizador lo da por bueno.'),
        rasgo('Pensado para el móvil', 'Se entiende en cinco segundos y se usa desde WhatsApp.'),
      ),
      el('p', { class: 'px-2 text-center text-xs text-stone-500' }, 'BoteClaro no mueve dinero: solo registra y verifica pagos hechos por fuera.'),
    ),
  );
}

function rasgo(t, d) {
  return el('div', { class: 'flex gap-3 rounded-2xl bg-white/70 p-3 ring-1 ring-stone-200/60' },
    el('span', { class: 'mt-0.5 text-emerald-600' }, icon('check', 'h-4 w-4')),
    el('div', null, el('div', { class: 'font-semibold text-stone-900' }, t), el('div', { class: 'text-xs leading-relaxed' }, d)),
  );
}

async function abrirDemo() {
  try {
    const r = await api('/api/demo');
    if (r.ok && r.json.token_grupo) { abrirPublico(r.json.token_grupo, { push: true }); return; }
  } catch { /* cae al aviso */ }
  document.getElementById('demo-aviso')?.classList.remove('hidden');
}

// ------------------------------------------------------------------ asistente de creación
function nuevoCrear() {
  const base = new Date(Date.now() + 3 * 86400000);
  base.setHours(20, 0, 0, 0);
  return {
    step: 1, error: null,
    datos: { titulo: '', descripcion: '', organizador: '', cuota: '15', unidad: 'persona', plazo: toLocalInput(base.toISOString()), bizum: '', iban: '', concepto: '', enlace_pago: '', metodos: [], participantes: '', pin: '', pin2: '' },
  };
}

function renderCreate(app) {
  const c = S.create || (S.create = nuevoCrear());
  const d = c.datos;
  const pasos = ['El bote', 'Plazo y pago', 'Personas y PIN'];

  const contenido = el('div', { class: 'space-y-4' });

  if (c.step === 1) {
    contenido.append(
      campo('Título', el('input', { class: INPUT, id: 'f-titulo', maxlength: 80, placeholder: 'Regalo Profe Laura - 3ºB', value: d.titulo, autocomplete: 'off' }), 'Lo que verá todo el mundo.'),
      el('details', { class: 'group rounded-2xl border border-stone-200 p-3' },
        el('summary', { class: 'flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 text-sm font-semibold text-stone-700 [&::-webkit-details-marker]:hidden' }, 'Más opciones (descripción y quién organiza)', el('span', { class: 'text-stone-400 transition-transform group-open:rotate-180' }, icon('down', 'h-4 w-4'))),
        el('div', { class: 'mt-2 space-y-4' },
          campo('Descripción breve (opcional)', el('textarea', { class: INPUT + ' min-h-[88px]', id: 'f-desc', maxlength: 500, placeholder: 'Para qué es el bote, detalles útiles…', value: d.descripcion })),
          campo('Organiza (opcional)', el('input', { class: INPUT, id: 'f-organizador', maxlength: 60, placeholder: 'Carmen (delegada)', value: d.organizador, autocomplete: 'off' }), 'Nombre de quien lleva el bote. Se muestra en la ficha pública.'),
        ),
      ),
      campo('¿La cuota es por…?', el('div', { class: 'grid grid-cols-2 gap-2', role: 'radiogroup', 'aria-label': 'La cuota es por' },
        ...Object.entries(UNIDADES).map(([val, u]) =>
          el('label', { class: 'block cursor-pointer' },
            el('input', { type: 'radio', name: 'f-unidad', value: val, class: 'peer sr-only', checked: d.unidad === val, onchange: () => { leerPaso(c); d.unidad = val; render(); } }),
            el('span', { class: 'flex min-h-11 items-center justify-center rounded-xl border border-stone-300 bg-white px-1 text-center text-sm font-semibold text-stone-700 peer-checked:border-emerald-600 peer-checked:bg-emerald-50 peer-checked:text-emerald-800 peer-focus-visible:ring-2 peer-focus-visible:ring-emerald-600' }, u.label),
          )),
      ), 'Cada fila de la lista será una persona, una familia, una pareja o un grupo y pagará la cuota entera.'),
      campo(`Cuota ${unidadDe(d).por} (€)`, el('input', { class: INPUT, id: 'f-cuota', type: 'number', inputmode: 'decimal', min: '1', step: '0.01', value: d.cuota }), `${unidadDe(d).cada} sabrá exactamente cuánto le toca.`),
    );
  } else if (c.step === 2) {
    const marcarMetodo = () => {
      // el checkbox ya ha cambiado en el DOM: leerPaso deriva d.metodos de lo marcado
      leerPaso(c);
      c.error = null;
      render();
    };
    const checkMetodo = (val, label, extra) => el('label', { class: 'flex cursor-pointer items-start gap-2.5 rounded-xl border border-stone-200 p-3' },
      el('input', { type: 'checkbox', id: 'm-' + val, class: 'mt-0.5 h-5 w-5 accent-emerald-600', checked: d.metodos.includes(val), onchange: () => marcarMetodo() }),
      el('span', { class: 'min-w-0 flex-1' },
        el('span', { class: 'flex items-center gap-2 text-sm font-semibold text-stone-800' }, iconoMetodo(val, 'h-4 w-4'), label),
        extra ? el('span', { class: 'mt-0.5 block text-xs leading-relaxed text-stone-500' }, extra) : null,
      ),
    );
    contenido.append(
      campo('Fecha y hora límite', el('input', { class: INPUT, id: 'f-plazo', type: 'datetime-local', value: d.plazo }), 'Se muestra en la hora local de cada móvil.'),
      el('fieldset', { class: 'space-y-2' },
        el('legend', { class: 'mb-1 text-sm font-medium text-stone-700' }, '¿Cómo quieres cobrar? (elige al menos una)'),
        checkMetodo('bizum', 'Bizum', 'Te pagarán por Bizum.'),
        checkMetodo('efectivo', 'Efectivo', 'Te pagarán en mano.'),
        checkMetodo('transferencia', 'Transferencia', 'Te pagarán por transferencia bancaria.'),
        checkMetodo('enlace', 'Enlace de pago', 'Un enlace (o QR) para pagar.'),
        d.metodos.includes('bizum') ? campo('Teléfono para Bizum', el('input', { class: INPUT, id: 'f-bizum', inputmode: 'tel', maxlength: 30, placeholder: '600 123 456', value: d.bizum })) : null,
        d.metodos.includes('transferencia') ? campo('IBAN de la cuenta', el('input', { class: INPUT, id: 'f-iban', maxlength: 40, placeholder: 'ES00 0000 0000 0000 0000 0000', value: d.iban }), 'Se muestra en la ficha para hacer la transferencia.') : null,
        d.metodos.includes('enlace') ? campo('Enlace de pago', el('input', { class: INPUT, id: 'f-enlace', type: 'url', inputmode: 'url', maxlength: 500, placeholder: 'https://…', value: d.enlace_pago }), 'Si lo pones, el QR abrirá este enlace.') : null,
      ),
      el('details', { class: 'group rounded-2xl border border-stone-200 p-3' },
        el('summary', { class: 'flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 text-sm font-semibold text-stone-700 [&::-webkit-details-marker]:hidden' }, 'Más opciones (concepto del pago)', el('span', { class: 'text-stone-400 transition-transform group-open:rotate-180' }, icon('down', 'h-4 w-4'))),
        el('div', { class: 'mt-2' },
          campo('Concepto del pago (opcional)', el('input', { class: INPUT, id: 'f-concepto', maxlength: 80, placeholder: 'Cumple de Marta', value: d.concepto }), 'Lo que se pide poner en el concepto del Bizum o transferencia. Si lo dejas vacío, se usa el título.'),
        ),
      ),
    );
  } else {
    contenido.append(
      campo('Participantes (uno por línea)', el('textarea', { class: INPUT + ' min-h-[120px]', id: 'f-participantes', placeholder: 'Ana Ruiz\nLuis Gómez\nMarta Serrano', value: d.participantes }), 'Puedes añadir más luego desde el centro de control.'),
      campo('PIN de organizador (6 a 12 cifras)', el('input', { class: INPUT, id: 'f-pin', type: 'password', inputmode: 'numeric', autocomplete: 'new-password', maxlength: 12, placeholder: '••••••', value: d.pin }), 'Lo pediremos para entrar en el centro de control. No lo compartas.'),
      campo('Repite el PIN', el('input', { class: INPUT, id: 'f-pin2', type: 'password', inputmode: 'numeric', autocomplete: 'new-password', maxlength: 12, placeholder: '••••••', value: d.pin2 })),
    );
  }

  if (c.error) {
    contenido.append(el('p', { class: 'rounded-xl bg-red-50 px-3 py-2 text-sm font-medium text-red-700', role: 'alert' }, c.error));
  }

  const pie = el('div', { class: 'flex items-center justify-between gap-2 pt-1' },
    c.step > 1
      ? el('button', { type: 'button', class: BTN_SECONDARY, onclick: () => { leerPaso(c); c.step--; c.error = null; render(); } }, icon('left', 'h-4 w-4'), 'Atrás')
      : el('button', { type: 'button', class: BTN_GHOST, onclick: irInicio }, 'Cancelar'),
    c.step < 3
      ? el('button', { type: 'button', class: BTN_PRIMARY + ' flex-1', onclick: () => { if (leerPaso(c, true)) { c.step++; c.error = null; } render(); } }, 'Siguiente', icon('right', 'h-4 w-4'))
      : el('button', { type: 'submit', id: 'btn-crear', class: BTN_PRIMARY + ' flex-1' }, 'Crear bote'),
  );

  const form = el('form', {
    class: 'space-y-4', novalidate: true,
    onsubmit: async (e) => {
      e.preventDefault();
      if (c.step < 3) { if (leerPaso(c, true)) { c.step++; c.error = null; render(); } return; }
      if (!leerPaso(c, true)) { render(); return; }
      const btn = document.getElementById('btn-crear');
      if (btn) { btn.disabled = true; btn.textContent = 'Creando…'; }
      const cuota = Math.round(Number(d.cuota) * 100);
      const body = {
        titulo: d.titulo.trim(), descripcion: d.descripcion.trim(), cuota_centavos: cuota,
        unidad: d.unidad,
        plazo: new Date(d.plazo).toISOString(), bizum: d.bizum.trim(), iban: d.iban.trim(), enlace_pago: d.enlace_pago.trim(),
        metodos: d.metodos,
        organizador: d.organizador.trim(), concepto: d.concepto.trim(),
        pin: d.pin, participantes: d.participantes.split(/\r?\n/).map((x) => x.trim()).filter(Boolean),
      };
      let r;
      try { r = await api('/api/botes', { method: 'POST', body }); }
      catch { c.error = 'Sin conexión con el servidor. No se ha creado nada.'; render(); return; }
      if (!r.ok) {
        c.error = r.json?.error === 'validacion' ? 'Revisa los campos: falta algún dato o no tiene el formato correcto.' : mensajeError(r);
        render(); return;
      }
      S.creado = r.json;
      S.create = null;
      S.view = 'created';
      history.replaceState({}, '', '/');
      render();
    },
  }, contenido, pie);

  app.append(
    cabecera(),
    el('main', { id: 'contenido', class: 'mx-auto max-w-md px-4 pb-16 pt-5' },
      el('div', { class: 'mb-4' },
        el('div', { class: 'flex items-center justify-between text-xs font-medium text-stone-500' },
          el('span', null, `Paso ${c.step} de 3`),
          el('span', null, pasos[c.step - 1]),
        ),
        el('div', { class: 'mt-2 flex gap-1.5', 'aria-hidden': 'true' },
          [1, 2, 3].map((n) => el('span', { class: 'h-1.5 flex-1 rounded-full ' + (n <= c.step ? 'bg-emerald-600' : 'bg-stone-200') })),
        ),
      ),
      el('section', { class: 'rounded-3xl bg-white p-5 shadow-sm ring-1 ring-stone-200/70' },
        el('h1', { class: 'mb-4 text-xl font-bold tracking-tight' }, pasos[c.step - 1]),
        form,
      ),
    ),
  );
}

function leerPaso(c, validar = false) {
  const v = (id) => document.getElementById(id)?.value ?? '';
  const d = c.datos;
  if (c.step === 1) {
    d.titulo = v('f-titulo'); d.descripcion = v('f-desc'); d.organizador = v('f-organizador'); d.cuota = v('f-cuota');
    const selUnidad = document.querySelector('input[name="f-unidad"]:checked');
    if (selUnidad) d.unidad = selUnidad.value;
    if (!validar) return true;
    if (!d.titulo.trim()) { c.error = 'Pon un título al bote.'; return false; }
    const cuota = Number(d.cuota);
    if (!Number.isFinite(cuota) || cuota < 1) { c.error = 'La cuota debe ser al menos 1 €.'; return false; }
    if (cuota > 100000) { c.error = 'La cuota es demasiado alta.'; return false; }
  } else if (c.step === 2) {
    d.plazo = v('f-plazo'); d.bizum = v('f-bizum'); d.iban = v('f-iban'); d.concepto = v('f-concepto'); d.enlace_pago = v('f-enlace');
    const activos = ['bizum', 'efectivo', 'transferencia', 'enlace'].filter((m) => document.getElementById('m-' + m)?.checked);
    d.metodos = activos;
    if (!validar) return true;
    if (!d.plazo || !Number.isFinite(Date.parse(d.plazo))) { c.error = 'Elige una fecha y hora límite válidas.'; return false; }
    if (Date.parse(d.plazo) <= Date.now()) { c.error = 'El plazo tiene que estar en el futuro.'; return false; }
    if (Date.parse(d.plazo) > Date.now() + 30 * 86400000) { c.error = 'El plazo máximo es de 30 días.'; return false; }
    if (!d.metodos.length) { c.error = 'Elige al menos una forma de pago.'; return false; }
    if (d.metodos.includes('bizum')) {
      if (!d.bizum.trim()) { c.error = 'Pon el teléfono para Bizum o desmarca Bizum.'; return false; }
      if (!/^[0-9 +.\-]+$/.test(d.bizum.trim())) { c.error = 'El teléfono de Bizum solo puede tener números, espacios o guiones.'; return false; }
    }
    if (d.metodos.includes('transferencia')) {
      if (!d.iban.trim()) { c.error = 'Pon el IBAN o desmarca Transferencia.'; return false; }
      if (!/^[A-Za-z]{2}\d{2}[A-Za-z0-9]{10,30}$/.test(d.iban.replace(/\s+/g, ''))) { c.error = 'El IBAN no parece válido.'; return false; }
    }
    if (d.metodos.includes('enlace')) {
      if (!d.enlace_pago.trim()) { c.error = 'Pon el enlace de pago o desmarca Enlace.'; return false; }
      if (!/^https?:\/\//i.test(d.enlace_pago.trim())) { c.error = 'El enlace de pago debe empezar por https://'; return false; }
    }
  } else {
    d.participantes = v('f-participantes'); d.pin = v('f-pin'); d.pin2 = v('f-pin2');
    if (!validar) return true;
    if (!/^\d{6,12}$/.test(d.pin)) { c.error = 'El PIN debe tener entre 6 y 12 cifras.'; return false; }
    if (d.pin !== d.pin2) { c.error = 'Los dos PIN no coinciden.'; return false; }
  }
  return true;
}

// ------------------------------------------------------------------ bote creado
function renderCreated(app) {
  const c = S.creado;
  if (!c) { irInicio(); return; }
  const linkGrupo = location.origin + '/?b=' + c.token_grupo;
  app.append(
    cabecera(),
    el('main', { id: 'contenido', class: 'mx-auto max-w-md space-y-4 px-4 pb-16 pt-6' },
      el('section', { class: 'rounded-3xl bg-white p-5 shadow-sm ring-1 ring-stone-200/70' },
        el('div', { class: 'mb-1 inline-flex items-center gap-2 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800' }, icon('check', 'h-3.5 w-3.5'), 'Bote creado'),
        el('h1', { class: 'text-xl font-bold tracking-tight' }, 'Guarda este enlace'),
        el('p', { class: 'mt-1 text-sm text-stone-600' }, 'No hay cuentas ni correo: guarda el enlace. Para entrar como organizador, ábrelo, pulsa «Modo Organizador» y escribe tu PIN.'),
        el('div', { class: 'mt-4 space-y-3' },
          bloqueEnlace('Enlace para el grupo', 'Compártelo en WhatsApp. Con él se ve la lista y se avisa de un pago.', linkGrupo, true),
          el('button', {
            type: 'button', class: BTN_PRIMARY + ' w-full',
            onclick: () => {
              const txt = `Te paso el bote para el regalo. Entra, mira quién falta y marca tu pago cuando lo hagas: ${linkGrupo}`;
              window.open('https://wa.me/?text=' + encodeURIComponent(txt), '_blank', 'noopener,noreferrer');
            },
          }, icon('share', 'h-4 w-4'), 'Compartir por WhatsApp'),
          el('button', { type: 'button', class: BTN_SECONDARY + ' w-full', onclick: () => abrirPublico(c.token_grupo, { push: true }) }, 'Ir al bote'),
        ),
      ),
    ),
  );
}

function bloqueEnlace(label, desc, url, destacar) {
  return el('div', { class: 'rounded-2xl border border-stone-200 p-3' },
    el('div', { class: 'text-sm font-semibold' }, label),
    el('p', { class: 'mt-0.5 text-xs leading-relaxed text-stone-500' }, desc),
    el('div', { class: 'mt-2 flex items-center gap-2' },
      el('code', { class: 'min-w-0 flex-1 truncate rounded-lg bg-stone-100 px-2 py-2 text-[11px] text-stone-700' }, url),
      el('a', { class: 'inline-flex h-11 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-stone-300 bg-white px-3 text-xs font-semibold text-stone-800 hover:bg-stone-50', href: url, target: '_blank', rel: 'noopener noreferrer', 'aria-label': 'Abrir ' + label }, icon('eye', 'h-4 w-4'), 'Abrir'),
      el('button', { type: 'button', class: 'inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ' + (destacar ? 'bg-emerald-600 text-white' : 'border border-stone-300 text-stone-700'), 'aria-label': 'Copiar ' + label, onclick: () => copiar(url, 'Enlace copiado') }, icon('copy', 'h-4 w-4')),
    ),
  );
}

// ------------------------------------------------------------------ vista pública
function chipEstado(estado) {
  const e = ESTADOS[estado] || ESTADOS.pendiente;
  return el('span', { class: 'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ' + e.chip },
    el('span', { class: 'h-1.5 w-1.5 rounded-full ' + e.dot, 'aria-hidden': 'true' }), e.label);
}

function vacio(texto) {
  return el('p', { class: 'px-2 py-6 text-center text-sm text-stone-500' }, texto);
}

function renderPublic(app) {
  if (!S.tokenGrupo) { irInicio(); return; }
  if (!S.pub) {
    app.append(cabecera(), el('main', { id: 'contenido', class: 'mx-auto max-w-md px-4 pt-10' },
      S.networkError
        ? el('div', { class: 'rounded-3xl bg-white p-6 text-center shadow-sm ring-1 ring-stone-200/70' },
          icon('alert', 'mx-auto h-8 w-8 text-amber-600'),
          el('h1', { class: 'mt-3 text-lg font-bold' }, 'No hay conexión con el servidor'),
          el('p', { class: 'mt-1 text-sm text-stone-600' }, 'El bote sigue ahí. En cuanto vuelva la red se cargará solo.'),
          el('button', { type: 'button', class: BTN_PRIMARY + ' mt-4 w-full', onclick: () => cargarPublico() }, 'Reintentar'))
        : el('p', { class: 'text-center text-sm text-stone-500' }, 'Cargando el bote…')));
    return;
  }
  const p = S.pub;
  const c = p.counts;
  const u = unidadDe(p);
  const hechos = c.total - c.pendientes;
  const pctPagado = c.total ? Math.round((c.verificados + c.en_revision) / c.total * 100) : 0;
  const conceptoPago = (p.concepto || p.titulo || '').trim();

  const numPaso = (n) => el('span', { class: 'flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-sm font-bold tabular-nums text-white', 'aria-hidden': 'true' }, String(n));
  const pasosPago = [];
  const metodos = metodosBote(p);
  if (metodos.length) {
    const opciones = [];
    if (metodos.includes('bizum') && p.bizum) {
      opciones.push(el('div', { class: 'flex items-center gap-2 rounded-2xl bg-stone-50 p-2.5 ring-1 ring-stone-200' },
        el('div', { class: 'min-w-0 flex-1' },
          el('div', { class: 'flex items-center gap-1 text-[11px] font-medium uppercase tracking-wide text-stone-500' }, icon('phone', 'h-3.5 w-3.5'), 'Bizum'),
          el('div', { class: 'text-lg font-bold tabular-nums tracking-tight text-stone-900' }, p.bizum)),
        el('button', { type: 'button', class: 'inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl bg-emerald-600 px-3 text-sm font-semibold text-white hover:bg-emerald-700', 'aria-label': 'Copiar número de Bizum ' + p.bizum, onclick: () => copiar(p.bizum, 'Número copiado') }, icon('copy', 'h-4 w-4'), 'Copiar'),
      ));
    }
    if (metodos.includes('transferencia') && p.iban) {
      opciones.push(el('div', { class: 'flex items-center gap-2 rounded-2xl bg-stone-50 p-2.5 ring-1 ring-stone-200' },
        el('div', { class: 'min-w-0 flex-1' },
          el('div', { class: 'flex items-center gap-1 text-[11px] font-medium uppercase tracking-wide text-stone-500' }, icon('banco', 'h-3.5 w-3.5'), 'Transferencia'),
          el('div', { class: 'break-all text-sm font-bold tracking-tight text-stone-900' }, p.iban)),
        el('button', { type: 'button', class: 'inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl bg-emerald-600 px-3 text-sm font-semibold text-white hover:bg-emerald-700', 'aria-label': 'Copiar IBAN ' + p.iban, onclick: () => copiar(p.iban, 'IBAN copiado') }, icon('copy', 'h-4 w-4'), 'Copiar'),
      ));
    }
    if (metodos.includes('efectivo')) {
      opciones.push(el('div', { class: 'flex items-center gap-2 rounded-2xl bg-stone-50 p-2.5 text-sm leading-relaxed text-stone-700 ring-1 ring-stone-200' },
        el('span', { class: 'flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white text-stone-600 ring-1 ring-stone-200' }, icon('efectivo', 'h-4 w-4')),
        el('p', null, p.organizador ? `En efectivo, en mano a ${p.organizador}.` : 'En efectivo, en mano al organizador.')));
    }
    if (metodos.includes('enlace') && p.enlace_pago) {
      opciones.push(el('div', { class: 'grid grid-cols-2 gap-2' },
        el('a', { href: p.enlace_pago, target: '_blank', rel: 'noopener noreferrer', class: BTN_PRIMARY + ' w-full text-sm', 'aria-label': 'Abrir enlace de pago' }, icon('link', 'h-4 w-4'), 'Abrir enlace'),
        el('button', { type: 'button', class: BTN_SECONDARY + ' w-full text-sm', 'aria-label': 'Ver código QR', onclick: abrirQR }, icon('qr', 'h-4 w-4'), 'Ver QR'),
      ));
    }
    pasosPago.push(el('li', { class: 'flex gap-3' }, numPaso(pasosPago.length + 1),
      el('div', { class: 'min-w-0 flex-1' },
        el('p', { class: 'font-semibold leading-snug text-stone-900' }, 'Cuánto'),
        el('p', { class: 'mt-1 text-sm leading-relaxed text-stone-700' }, 'Paga ', el('span', { class: 'font-extrabold text-emerald-700' }, money(p.cuota_centavos)), ' ', u.por),
      )));
    pasosPago.push(el('li', { class: 'flex gap-3' }, numPaso(pasosPago.length + 1),
      el('div', { class: 'min-w-0 flex-1' },
        el('p', { class: 'font-semibold leading-snug text-stone-900' }, 'Cómo'),
        el('div', { class: 'mt-2 space-y-2' }, opciones),
      )));
    if (metodos.includes('bizum') || metodos.includes('transferencia')) {
      pasosPago.push(el('li', { class: 'flex gap-3' }, numPaso(pasosPago.length + 1),
        el('div', { class: 'min-w-0 flex-1' },
          el('p', { class: 'font-semibold leading-snug text-stone-900' }, 'Qué'),
          el('p', { class: 'mt-1 text-sm leading-relaxed text-stone-600' }, 'Pon de concepto:'),
          el('div', { class: 'mt-1.5 flex items-center gap-2' },
            el('span', { class: 'min-w-0 flex-1 truncate rounded-xl bg-stone-50 px-3 py-2 text-sm font-bold text-stone-900 ring-1 ring-stone-200' }, conceptoPago),
            el('button', { type: 'button', class: 'inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl border border-stone-300 bg-white px-3 text-xs font-semibold text-stone-700 hover:bg-stone-50', 'aria-label': 'Copiar concepto ' + conceptoPago, onclick: () => copiar(conceptoPago, 'Concepto copiado') }, icon('copy', 'h-4 w-4'), 'Copiar'),
          ),
          el('p', { class: 'mt-1 text-xs text-stone-500' }, 'Así el organizador reconoce tu pago en el banco.'),
        )));
    }
  }
  pasosPago.push(el('li', { class: 'flex gap-3' }, numPaso(pasosPago.length + 1),
    el('div', { class: 'min-w-0 flex-1' },
      el('p', { class: 'font-semibold leading-snug text-stone-900' }, 'Aviso'),
      el('p', { class: 'mt-1 text-sm leading-relaxed text-stone-600' }, 'Cuando hayas pagado, pulsa «Avisar» en tu fila (aquí abajo). El organizador lo comprueba en su banco y lo marca como verificado.'),
    )));

  const tarjetaPago = el('section', { class: 'rounded-3xl bg-white p-5 shadow-sm ring-1 ring-stone-200/70' },
    el('h2', { class: 'text-base font-bold tracking-tight' }, 'Cómo pagar'),
    metodos.length
      ? el('ol', { class: 'mt-4 space-y-4', 'aria-label': 'Pasos para pagar' }, pasosPago)
      : el('p', { class: 'mt-2 text-sm text-stone-500' }, 'El organizador aún no ha indicado cómo pagar.'),
  );

  const lista = construirListaPublica();
  const cont = el('div', { id: 'lista-pub' }, lista);

  const buscador = el('input', {
    class: INPUT + ' pl-10', id: 'buscar', type: 'search', placeholder: 'Buscar por nombre', value: S.busqueda,
    'aria-label': 'Buscar participante por nombre', autocomplete: 'off',
    oninput: (e) => {
      S.busqueda = e.target.value;
      cont.replaceChildren(construirListaPublica());
    },
  });

  const filtros = el('div', { class: 'mt-2 flex flex-wrap items-center gap-2', role: 'group', 'aria-label': 'Filtrar participantes' },
    ...[['todos', 'Todos'], ['pendientes', 'Pendientes'], ['pagados', 'Pagados'], ['no_pagan', 'No pagan']].map(([key, label]) =>
      el('button', {
        type: 'button', 'aria-pressed': S.filtro === key ? 'true' : 'false',
        class: 'min-h-11 rounded-full px-3.5 text-sm font-semibold ring-1 transition ' + (S.filtro === key ? 'bg-stone-900 text-white ring-stone-900' : 'bg-white text-stone-700 ring-stone-300 hover:bg-stone-50'),
        onclick: () => { S.filtro = key; render(); },
      }, label)),
  );

  app.append(
    cabecera(el('button', { type: 'button', class: 'min-h-11 rounded-xl px-2 text-xs font-medium text-stone-500 underline decoration-stone-300 underline-offset-2 hover:text-stone-800', onclick: clicModoOrganizador }, 'Modo Organizador')),
    el('main', { id: 'contenido', class: 'mx-auto max-w-md space-y-4 px-4 pb-16 pt-5' },
      el('section', { class: 'rounded-3xl bg-white p-5 shadow-sm ring-1 ring-stone-200/70' },
        el('h1', { class: 'text-2xl font-extrabold leading-tight tracking-tight' }, p.titulo),
        p.descripcion ? el('p', { class: 'mt-1.5 text-sm leading-relaxed text-stone-600' }, p.descripcion) : null,
        p.organizador ? el('p', { class: 'mt-2 inline-flex items-center gap-1.5 rounded-full bg-stone-100 px-2.5 py-1 text-xs font-medium text-stone-700 ring-1 ring-stone-200' }, icon('users', 'h-3.5 w-3.5'), `Organiza: ${p.organizador}`) : null,
        el('div', { class: 'mt-4 rounded-2xl bg-emerald-50 px-4 py-3 ring-1 ring-emerald-100' },
          el('div', { class: 'text-[11px] font-semibold uppercase tracking-wide text-emerald-700' }, 'Te toca poner'),
          el('div', { class: 'flex items-baseline justify-between gap-2' },
            el('div', { class: 'text-3xl font-extrabold tracking-tight text-emerald-800' }, money(p.cuota_centavos)),
            el('div', { class: 'text-xs font-medium text-emerald-800/80' }, u.por),
          ),
        ),
        p.cerrado_en
          ? el('div', { class: 'mt-4 rounded-2xl bg-stone-100 px-4 py-3 text-sm font-medium text-stone-700 ring-1 ring-stone-200' },
            icon('lock', 'h-4 w-4'), ' Bote cerrado',
            el('p', { class: 'mt-1 text-xs font-normal text-stone-500' }, `Finalizado el ${fechaLarga(p.cerrado_en)}. La lista ya no admite avisos ni altas.`))
          : el('div', { class: 'mt-4' }, construirCountdown()),
      ),
      el('section', { class: 'rounded-3xl bg-white p-5 shadow-sm ring-1 ring-stone-200/70' },
        el('div', { class: 'flex items-baseline justify-between gap-2' },
          el('h2', { class: 'text-base font-bold tracking-tight' }, c.pendientes === 0 ? '¡Ya está todo el mundo!' : `${c.pendientes === 1 ? 'Falta' : 'Faltan'} ${c.pendientes} de ${cuentaUnidad(u, c.total)}`),
          c.en_revision ? el('span', { class: 'text-xs font-medium text-amber-700' }, `${c.en_revision} en revisión`) : null,
        ),
        el('div', { class: 'mt-3 flex h-2.5 w-full overflow-hidden rounded-full bg-stone-200', role: 'img', 'aria-label': `${c.verificados} verificados, ${c.en_revision} en revisión, ${c.pendientes} pendientes de ${c.total}` },
          c.verificados ? el('div', { class: 'bg-emerald-500', style: `width:${(c.verificados / c.total) * 100}%` }) : null,
          c.en_revision ? el('div', { class: 'bg-amber-400', style: `width:${(c.en_revision / c.total) * 100}%` }) : null,
        ),
        el('p', { class: 'mt-2 text-xs leading-relaxed text-stone-500' }, `${hechos} de ${c.total} ya se han movido (${pctPagado} %). Avisar es solo un aviso: si es un pago, el organizador lo comprueba en su banco y lo da por bueno.`),
      ),
      p.cerrado_en
        ? el('section', { class: 'rounded-3xl bg-white p-5 shadow-sm ring-1 ring-stone-200/70' },
          el('h2', { class: 'flex items-center gap-1.5 text-base font-bold tracking-tight text-stone-700' }, icon('lock', 'h-4 w-4'), 'Bote cerrado'),
          el('p', { class: 'mt-2 text-sm leading-relaxed text-stone-600' }, `El organizador finalizó este bote el ${fechaLarga(p.cerrado_en)}. La lista se queda como está y ya no se aceptan avisos de pago ni altas.`),
        )
        : tarjetaPago,
      el('section', null,
        el('div', { class: 'mb-2 flex items-center justify-between px-1' },
          el('h2', { class: 'text-base font-bold tracking-tight' }, 'Participantes'),
          el('span', { class: 'text-xs text-stone-500' }, `${cuentaUnidad(u, c.total)}${c.no_pagan ? ` · ${u.noPaga(c.no_pagan)}` : ''}`),
        ),
        el('div', { class: 'relative' },
          el('span', { class: 'pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-stone-400' }, icon('search', 'h-4 w-4')),
          buscador,
        ),
        filtros,
        el('div', { class: 'mt-2' }, cont),
        (() => {
          const lleno = p.participantes.length >= 50;
          return el('div', { id: 'apuntarse-zona', class: 'mt-3 flex flex-col items-center gap-1 px-1' },
            p.cerrado_en
              ? el('p', { class: 'text-xs text-stone-500' }, 'El bote está cerrado: la lista ya no admite altas.')
              : lleno
                ? el('p', { class: 'text-xs text-stone-500' }, `La lista está llena (${cuentaUnidad(u, 50)}).`)
                : el('button', { type: 'button', class: (c.total === 0 ? BTN_PRIMARY + ' w-full' : BTN_SECONDARY + ' w-full'), onclick: abrirApuntarse }, icon('plus', 'h-4 w-4'), u.faltaAlguien),
          );
        })(),
      ),
      el('footer', { class: 'space-y-2 px-1 pt-2 text-center' },
        el('p', { class: 'text-xs text-stone-500' }, 'BoteClaro solo registra avisos de pago. El dinero se mueve por tu banco o en mano.'),
        el('button', { type: 'button', class: 'min-h-11 text-xs font-medium text-stone-600 underline underline-offset-2', onclick: abrirPrivacidad }, 'Privacidad y cómo funciona'),
      ),
    ),
  );
  iniciarReloj();
}

function construirListaPublica() {
  const p = S.pub;
  if (!p) return vacio('');
  const q = norm(S.busqueda);
  let rows = p.participantes.filter((x) => !q || norm(x.nombre).includes(q));
  if (S.filtro === 'pendientes') rows = rows.filter((x) => x.estado === 'pendiente');
  else if (S.filtro === 'pagados') rows = rows.filter((x) => x.estado === 'en_revision' || x.estado === 'verificado');
  else if (S.filtro === 'no_pagan') rows = rows.filter((x) => x.estado === 'no_paga');
  if (!rows.length) {
    return vacio(S.busqueda ? `Nadie coincide con «${S.busqueda}».` : S.filtro === 'pendientes' ? 'No queda nadie pendiente. ¡Bien!' : S.filtro === 'pagados' ? 'Todavía nadie ha avisado de un pago.' : S.filtro === 'no_pagan' ? 'Nadie está marcado como «No paga».' : 'Aún no hay participantes.');
  }
  return el('ul', { class: 'divide-y divide-stone-200/70 overflow-hidden rounded-3xl bg-white ring-1 ring-stone-200/70' }, rows.map((x) => filaPublica(x)));
}

function filaPublica(x) {
  const e = ESTADOS[x.estado] || ESTADOS.pendiente;
  const soyYo = misIds(S.tokenGrupo).includes(x.id);
  const detalles = [];
  if (x.aviso_en) detalles.push(el('span', { class: 'inline-flex items-center gap-1' }, icon('clock', 'h-3 w-3'), `Pagó el ${fechaCorta(x.aviso_en)}`));
  if (x.verificado_en) detalles.push(el('span', { class: 'inline-flex items-center gap-1 text-emerald-700' }, icon('check', 'h-3 w-3'), `Verificado ${fechaCorta(x.verificado_en)}`));
  return el('li', { class: 'flex items-start gap-3 border-l-4 p-3.5 ' + e.fila, 'data-estado': x.estado },
    el('span', { class: 'flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/80 text-xs font-bold text-stone-600 ring-1 ring-stone-200', 'aria-hidden': 'true' }, iniciales(x.nombre)),
    el('div', { class: 'min-w-0 flex-1' },
      el('div', { class: 'flex flex-wrap items-center gap-x-2 gap-y-1' },
        chipEstado(x.estado),
        soyYo ? el('span', { class: 'rounded-full bg-emerald-600 px-2 py-0.5 text-[11px] font-semibold text-white' }, 'Tú') : null,
        x.aviso_fuera_plazo ? el('span', { class: 'rounded-full bg-red-50 px-2 py-0.5 text-[11px] font-semibold text-red-700 ring-1 ring-red-200' }, 'Fuera de plazo') : null,
      ),
      el('div', { class: 'mt-1 font-semibold leading-tight' }, x.nombre),
      detalles.length ? el('div', { class: 'mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-stone-500' }, detalles)
        : el('div', { class: 'mt-1 text-xs text-stone-500' }, x.estado === 'no_paga' ? unidadDe(S.pub).filaNoPaga : 'Aún no ha avisado'),
      x.nota_publica ? el('p', { class: 'mt-1.5 rounded-xl bg-white/70 px-3 py-2 text-sm text-stone-700 ring-1 ring-stone-200/70' }, `«${x.nota_publica}»`) : null,
      x.aviso_rechazado && x.estado === 'pendiente' ? el('p', { class: 'mt-1 text-[11px] font-semibold text-red-700' }, 'Aviso rechazado por el organizador') : null,
      x.editado_por_organizador ? el('p', { class: 'mt-1 text-[11px] text-stone-500' }, 'Registrado o editado por el organizador') : null,
    ),
    x.estado === 'pendiente' && !S.pub?.cerrado_en
      ? el('button', { type: 'button', class: 'inline-flex min-h-11 shrink-0 items-center justify-center rounded-xl bg-emerald-600 px-3 text-sm font-semibold text-white hover:bg-emerald-700', 'aria-label': `Avisar sobre ${x.nombre}`, onclick: () => abrirPago(x) }, 'Avisar')
      : null,
  );
}

function abrirPago(x) {
  if (S.pub?.cerrado_en) { toast('El bote está cerrado.', 'error'); return; }
  abrirModal((panel) => {
    modalHeader(panel, 'Avisar al organizador', `Avisas como ${x.nombre}`);
    const error = el('p', { class: 'hidden rounded-xl bg-red-50 px-3 py-2 text-sm font-medium text-red-700', role: 'alert' });
    const form = el('form', { class: 'space-y-4', novalidate: true }, (() => {
      const opcion = [['pago', 'Ya he pagado'], ['no_paga', 'No pago']].map(([val, label], i) =>
        el('label', { class: 'block cursor-pointer' },
          el('input', { type: 'radio', name: 'opcion', value: val, class: 'peer sr-only', checked: i === 0 }),
          el('span', { class: 'flex min-h-11 items-center justify-center rounded-xl border border-stone-300 bg-white px-2 text-sm font-semibold text-stone-700 peer-checked:border-emerald-600 peer-checked:bg-emerald-50 peer-checked:text-emerald-800 peer-focus-visible:ring-2 peer-focus-visible:ring-emerald-600' }, label),
        ));
      const campoNota = campo('Nota para el organizador (opcional)', el('textarea', {
        class: INPUT + ' min-h-[76px]', id: 'p-nota', maxlength: 300,
        placeholder: 'Ej.: Bizum del martes, a nombre de mi pareja…',
      }));
      const aceptados = metodosBote(S.pub);
      const lista = aceptados.length ? aceptados : ['efectivo'];
      const metodos = lista.map((val, i) =>
        el('label', { class: 'block cursor-pointer' },
          el('input', { type: 'radio', name: 'metodo', value: val, class: 'peer sr-only', checked: i === 0 }),
          el('span', { class: 'flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-stone-300 bg-white px-2 text-sm font-semibold text-stone-700 peer-checked:border-emerald-600 peer-checked:bg-emerald-50 peer-checked:text-emerald-800 peer-focus-visible:ring-2 peer-focus-visible:ring-emerald-600' }, iconoMetodo(val, 'h-4 w-4'), METODOS[val] || val),
        ));
      return [
        el('p', { class: 'text-sm leading-relaxed text-stone-600' }, 'Elige qué quieres avisar al organizador. Si es un pago, lo comprobará en su banco y lo marcará como verificado.'),
        el('fieldset', null,
          el('legend', { class: 'mb-1.5 text-sm font-medium text-stone-700' }, '¿Qué ha pasado?'),
          el('div', { class: 'grid grid-cols-2 gap-2' }, opcion),
        ),
        el('div', { id: 'bloque-pago' },
          el('fieldset', null,
            el('legend', { class: 'mb-1.5 text-sm font-medium text-stone-700' }, '¿Cómo lo has pagado?'),
            el('div', { class: 'grid grid-cols-2 gap-2' }, metodos),
          ),
        ),
        el('div', { id: 'bloque-nopago', class: 'hidden' },
          el('p', { class: 'rounded-xl bg-stone-50 px-3 py-2 text-sm leading-relaxed text-stone-700' }, `Se marcará la fila de ${x.nombre} como «No paga» y dejará de contar en el bote. El organizador lo verá y podrá cambiarlo si hace falta.`),
        ),
        campoNota,
        el('label', { class: 'flex cursor-pointer items-start gap-2.5 rounded-xl bg-stone-50 p-3' },
          el('input', { type: 'checkbox', id: 'p-publica', class: 'mt-0.5 h-5 w-5 accent-emerald-600' }),
          el('span', { class: 'text-sm leading-snug text-stone-700' }, 'Mostrar esta nota en la lista pública', el('span', { class: 'mt-0.5 block text-xs text-stone-500' }, 'Si no la marcas, solo la ve el organizador.')),
        ),
        error,
        el('div', { class: 'flex gap-2' },
          el('button', { type: 'button', class: BTN_SECONDARY + ' flex-1', onclick: () => cerrarModal() }, 'Cancelar'),
          el('button', { type: 'submit', id: 'p-enviar', class: BTN_PRIMARY + ' flex-1' }, 'Avisar del pago'),
        ),
      ];
    })());
    const bloquePago = form.querySelector('#bloque-pago');
    const bloqueNoPago = form.querySelector('#bloque-nopago');
    const btnEnviar = form.querySelector('#p-enviar');
    const notaEl = form.querySelector('#p-nota');
    const notaLabel = form.querySelector('#p-nota').parentElement.querySelector('span');
    const sincronizar = () => {
      const esNoPago = form.querySelector('input[name=opcion]:checked')?.value === 'no_paga';
      bloquePago.classList.toggle('hidden', esNoPago);
      bloqueNoPago.classList.toggle('hidden', !esNoPago);
      notaLabel.textContent = esNoPago ? '¿Por qué no pagas? (opcional)' : 'Nota para el organizador (opcional)';
      notaEl.placeholder = esNoPago
        ? 'Ej.: Mis hijos ya pagan por mí, no voy a la cena…'
        : 'Ej.: Bizum del martes, a nombre de mi pareja…';
      btnEnviar.textContent = esNoPago ? 'No pago' : 'Avisar del pago';
    };
    form.addEventListener('change', (e) => {
      if (e.target?.name === 'opcion') { error.classList.add('hidden'); sincronizar(); }
    });
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      error.classList.add('hidden');
      const esNoPago = form.querySelector('input[name=opcion]:checked')?.value === 'no_paga';
      const metodo = form.querySelector('input[name=metodo]:checked')?.value || metodosBote(S.pub)[0] || 'efectivo';
      const nota = document.getElementById('p-nota').value.trim();
      const notaPublica = document.getElementById('p-publica').checked;
      const btn = document.getElementById('p-enviar');
      const textoBoton = esNoPago ? 'No pago' : 'Avisar del pago';
      btn.disabled = true; btn.textContent = 'Enviando…';
      let r;
      try {
        r = await api(
          `/api/bote/${encodeURIComponent(S.tokenGrupo)}/${esNoPago ? 'no-paga' : 'avisos'}`,
          {
            method: 'POST',
            body: esNoPago
              ? { participante_id: x.id, nota: nota || null, nota_publica: notaPublica }
              : { participante_id: x.id, metodo, nota: nota || null, nota_publica: notaPublica },
          },
        );
      } catch {
        error.textContent = esNoPago
          ? 'Sin conexión. No se ha guardado; inténtalo de nuevo cuando vuelva la red.'
          : 'Sin conexión. No se ha guardado el aviso; inténtalo de nuevo cuando vuelva la red.';
        error.classList.remove('hidden'); btn.disabled = false; btn.textContent = textoBoton;
        return;
      }
      if (!r.ok) {
        error.textContent = mensajeError(r);
        error.classList.remove('hidden'); btn.disabled = false; btn.textContent = textoBoton;
        if (r.status === 409) cargarPublico();
        return;
      }
      guardarMisIds(S.tokenGrupo, [x.id]);
      cerrarModal();
      toast(esNoPago ? 'Marcado como «No paga». El organizador lo verá.' : 'Aviso enviado. El organizador lo revisará.');
      await cargarPublico();
    });
    panel.append(form);
  });
}

const MAX_NOMBRES_A_LA_VEZ = 10;

function separarNombres(texto) {
  const out = [];
  const vistos = new Set();
  for (const parte of String(texto).split(/[\n,;]+/)) {
    const nombre = parte.trim().replace(/\s+/g, ' ');
    if (!nombre) continue;
    const key = norm(nombre);
    if (vistos.has(key)) continue;
    vistos.add(key);
    out.push(nombre);
  }
  return out;
}

function abrirApuntarse() {
  const u = unidadDe(S.pub);
  abrirModal((panel) => {
    modalHeader(panel, 'Añadir a la lista', 'Escribe los nombres tal como os conoce el grupo');
    const error = el('p', { class: 'hidden rounded-xl bg-red-50 px-3 py-2 text-sm font-medium text-red-700', role: 'alert' });
    const form = el('form', { class: 'space-y-4', novalidate: true },
      campo(u.anadirNombre, el('textarea', { class: INPUT + ' min-h-[96px]', id: 'a-nombre', maxlength: 660, placeholder: 'Ej.: Nuria García\nEj.: Lucía y Mateo si pagas por tus hijos', autocomplete: 'name' }), 'Uno por línea (o separados por comas). Si ya estás en la lista, escribe solo a las personas que añades (por ejemplo, tus hijos); los nombres que ya existan se omiten.'),
      error,
      el('div', { class: 'flex gap-2' },
        el('button', { type: 'button', class: BTN_SECONDARY + ' flex-1', onclick: () => cerrarModal() }, 'Cancelar'),
        el('button', { type: 'submit', id: 'a-enviar', class: BTN_PRIMARY + ' flex-1' }, 'Añadir a la lista'),
      ),
    );
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      error.classList.add('hidden');
      const nombres = separarNombres(document.getElementById('a-nombre').value);
      if (!nombres.length) { error.textContent = 'Escribe tu nombre.'; error.classList.remove('hidden'); return; }
      if (nombres.length > MAX_NOMBRES_A_LA_VEZ) { error.textContent = `Puedes apuntar como máximo ${cuentaUnidad(u, MAX_NOMBRES_A_LA_VEZ)} a la vez.`; error.classList.remove('hidden'); return; }
      if (nombres.some((n) => n.length > 60)) { error.textContent = 'Cada nombre puede tener como máximo 60 caracteres.'; error.classList.remove('hidden'); return; }
      const btn = document.getElementById('a-enviar');
      btn.disabled = true; btn.textContent = 'Añadiendo…';
      let r;
      try {
        r = await api(`/api/bote/${encodeURIComponent(S.tokenGrupo)}/apuntarse`, {
          method: 'POST', body: { nombres },
        });
      } catch {
        error.textContent = 'Sin conexión. No se ha podido apuntar; inténtalo de nuevo.';
        error.classList.remove('hidden'); btn.disabled = false; btn.textContent = 'Añadir a la lista';
        return;
      }
      if (!r.ok) {
        error.textContent = r.json?.mensaje || mensajeError(r);
        error.classList.remove('hidden'); btn.disabled = false; btn.textContent = 'Añadir a la lista';
        if (r.status === 409) cargarPublico();
        return;
      }
      const creados = r.json.participantes || [];
      const omitidos = r.json.omitidos || [];
      guardarMisIds(S.tokenGrupo, creados.map((p) => p.id));
      cerrarModal();
      if (omitidos.length) {
        toast(`${creados.length} ${creados.length === 1 ? u.uno : u.plural} apuntado${creados.length === 1 ? '' : 's'}. Ya estaban: ${omitidos.map((o) => o.nombre).join(', ')}.`);
      } else if (creados.length === 1) {
        toast('Añadido a la lista. Pulsa «Avisar» en su fila cuando pagues.');
      } else {
        toast(`${creados.length} ${u.plural} apuntados. Pulsa «Avisar» en su fila.`);
      }
      await cargarPublico();
    });
    panel.append(form);
  });
}

function abrirQR() {
  const p = S.pub;
  if (!p || !p.enlace_pago) return;
  abrirModal((panel) => {
    modalHeader(panel, 'Pagar con el móvil');
    let svg = null;
    try {
      const qr = qrcode(0, 'M');
      qr.addData(p.enlace_pago);
      qr.make();
      const div = document.createElement('div');
      div.innerHTML = qr.createSvgTag({ cellSize: 8, margin: 32, scalable: true, alt: 'Código QR' });
      svg = div.firstElementChild;
      if (svg) { svg.setAttribute('class', 'mx-auto h-auto w-56 max-w-full'); svg.style.background = '#fff'; }
    } catch { svg = null; }
    panel.append(
      el('div', { class: 'rounded-2xl bg-white p-3 ring-1 ring-stone-200' }, svg || el('p', { class: 'p-6 text-center text-sm text-stone-500' }, 'No se pudo generar el QR.')),
      el('p', { class: 'mt-3 text-center text-sm text-stone-600' }, 'Escanea el QR con la cámara del móvil y se abrirá el enlace de pago.'),
      el('button', { type: 'button', class: BTN_SECONDARY + ' mt-3 w-full', onclick: () => cerrarModal() }, 'Cerrar'),
    );
  });
}

// ------------------------------------------------------------------ modo organizador: PIN
async function clicModoOrganizador() {
  try {
    const r = await api('/api/org/bote');
    if (r.ok) {
      S.org = r.json;
      S.offset = Date.parse(r.json.ahora) - Date.now();
      S.busqueda = '';
      S.filtro = 'todos';
      S.view = 'org'; S.ultimaSync = Date.now(); S.cargando = false;
      render(); iniciarPolling();
      return;
    }
  } catch { /* sin sesión: pedimos PIN */ }
  const token = S.orgToken || S.tokenGrupo;
  if (!token) { toast('Abre el enlace del grupo para entrar como organizador.', 'error'); return; }
  abrirModal((panel) => {
    modalHeader(panel, 'Modo Organizador');
    const err = el('p', { class: 'hidden mt-2 rounded-xl bg-red-50 px-3 py-2 text-sm font-medium text-red-700', role: 'alert' });
    const input = el('input', {
      class: INPUT + ' mt-3 text-center text-2xl tracking-[0.35em] tabular-nums', id: 'pin', type: 'password',
      inputmode: 'numeric', autocomplete: 'off', maxlength: 12, 'aria-label': 'PIN de organizador', placeholder: '••••••',
    });
    const form = el('form', {
      class: 'mt-1', novalidate: true,
      onsubmit: async (e) => {
        e.preventDefault();
        err.classList.add('hidden');
        const pin = input.value.trim();
        if (!/^\d{4,12}$/.test(pin)) { err.textContent = 'El PIN tiene entre 4 y 12 cifras.'; err.classList.remove('hidden'); return; }
        const btn = form.querySelector('button[type=submit]');
        btn.disabled = true; btn.textContent = 'Comprobando…';
        const r = await intentarLoginPin(token, pin);
        if (!r.ok) {
          err.textContent = mensajeLoginPin(r);
          err.classList.remove('hidden'); btn.disabled = false; btn.textContent = 'Entrar';
          if (r.status === 401 || r.status === 429) input.select();
          return;
        }
        entrarAlPanel();
      },
    },
      el('p', { class: 'text-sm leading-relaxed text-stone-600' }, 'Introduce el PIN de organizador para ver y verificar los pagos.'),
      input, err,
      el('button', { type: 'submit', class: BTN_PRIMARY + ' mt-3 w-full' }, 'Entrar'),
    );
    panel.append(form, el('button', { type: 'button', class: BTN_SECONDARY + ' mt-2 w-full', onclick: () => cerrarModal() }, 'Cerrar'));
  });
}

async function intentarLoginPin(token, pin) {
  try { return await api('/api/org/sesion', { method: 'POST', body: { token, pin } }); }
  catch { return { status: 0, ok: false, json: null }; }
}

function mensajeLoginPin(r) {
  const j = r.json || {};
  if (r.status === 0) return 'Sin conexión con el servidor.';
  if (j.error === 'credenciales') {
    return j.intentos_restantes != null
      ? `PIN incorrecto. Te quedan ${j.intentos_restantes} intentos.`
      : (j.minutos != null ? `Demasiados intentos. Prueba de nuevo en ${j.minutos} minutos.` : 'PIN incorrecto.');
  }
  return mensajeError(r);
}

function entrarAlPanel() {
  sessionStorage.setItem('bc_org', '1');
  S.orgToken = null;
  S.orgExpirada = false;
  S.busqueda = '';
  S.filtro = 'todos';
  cerrarModal(true);
  history.replaceState({}, '', '/');
  S.view = 'org'; S.cargando = true; render();
  cargarOrg().then(() => { if (S.view === 'org') iniciarPolling(); });
}

function renderPin(app) {
  app.append(
    cabecera(),
    el('main', { id: 'contenido', class: 'mx-auto max-w-sm space-y-4 px-4 pb-16 pt-8' },
      el('section', { class: 'rounded-3xl bg-white p-6 shadow-sm ring-1 ring-stone-200/70' },
        el('span', { class: 'inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-stone-900 text-white' }, icon('lock', 'h-6 w-6')),
        el('h1', { class: 'mt-4 text-xl font-bold tracking-tight' }, 'Centro de control'),
        S.orgExpirada && !(S.orgToken || S.tokenGrupo)
          ? el('div', null,
            el('p', { class: 'mt-2 text-sm leading-relaxed text-stone-600' }, 'La sesión ha caducado. Vuelve a entrar desde el enlace del grupo: ábrelo y pulsa «Modo Organizador».'),
            el('button', { type: 'button', class: BTN_PRIMARY + ' mt-4 w-full', onclick: irInicio }, 'Volver al inicio'))
          : el('div', null,
            el('p', { class: 'mt-2 text-sm leading-relaxed text-stone-600' }, S.orgExpirada ? 'La sesión ha caducado. Introduce de nuevo tu PIN de organizador para entrar.' : 'Introduce el PIN de organizador para ver y verificar los pagos.'),
            (() => {
              const err = el('p', { class: 'hidden rounded-xl bg-red-50 px-3 py-2 text-sm font-medium text-red-700', role: 'alert' });
              const input = el('input', {
                class: INPUT + ' mt-4 text-center text-2xl tracking-[0.35em] tabular-nums', id: 'pin', type: 'password',
                inputmode: 'numeric', autocomplete: 'off', maxlength: 12, 'aria-label': 'PIN de organizador', placeholder: '••••••',
              });
              const form = el('form', {
                class: 'mt-3', novalidate: true,
                onsubmit: async (e) => {
                  e.preventDefault();
                  err.classList.add('hidden');
                  const pin = input.value.trim();
                  if (!/^\d{4,12}$/.test(pin)) { err.textContent = 'El PIN tiene entre 4 y 12 cifras.'; err.classList.remove('hidden'); return; }
                  const btn = form.querySelector('button[type=submit]');
                  btn.disabled = true; btn.textContent = 'Comprobando…';
                  const r = await intentarLoginPin(S.orgToken || S.tokenGrupo, pin);
                  if (!r.ok) {
                    err.textContent = mensajeLoginPin(r);
                    err.classList.remove('hidden'); btn.disabled = false; btn.textContent = 'Entrar';
                    if (r.status === 401 || r.status === 429) input.select();
                    return;
                  }
                  entrarAlPanel();
                },
              }, input, err, el('button', { type: 'submit', class: BTN_PRIMARY + ' mt-3 w-full' }, 'Entrar'));
              return form;
            })(),
            el('button', { type: 'button', class: 'mt-3 min-h-11 w-full text-xs font-medium text-stone-500 underline underline-offset-2', onclick: () => { history.replaceState({}, '', '/'); irInicio(); } }, 'Volver al inicio'),
          ),
      ),
    ),
  );
}

// ------------------------------------------------------------------ centro de control
function renderOrg(app) {
  if (!S.org) {
    if (S.orgExpirada) { S.view = 'pin'; render(); return; }
    app.append(cabecera(), el('main', { id: 'contenido', class: 'mx-auto max-w-md px-4 pt-10' },
      S.networkError
        ? el('div', { class: 'rounded-3xl bg-white p-6 text-center shadow-sm ring-1 ring-stone-200/70' },
          el('h1', { class: 'text-lg font-bold' }, 'No hay conexión con el servidor'),
          el('button', { type: 'button', class: BTN_PRIMARY + ' mt-4 w-full', onclick: () => cargarOrg() }, 'Reintentar'))
        : el('p', { class: 'text-center text-sm text-stone-500' }, 'Cargando el centro de control…')));
    return;
  }
  const d = S.org;
  const b = d.bote, c = d.counts, m = d.dinero;
  const u = unidadDe(b);
  const total = Math.max(1, m.total_centavos);
  const pct = (v) => Math.round((v / total) * 100);

  const resumen = el('section', { class: 'rounded-3xl bg-white p-5 shadow-sm ring-1 ring-stone-200/70' },
    el('div', { class: 'flex items-start justify-between gap-3' },
      el('div', { class: 'min-w-0' },
        el('p', { class: 'text-[11px] font-semibold uppercase tracking-wider text-emerald-700' }, 'Centro de control'),
        el('h1', { class: 'text-xl font-extrabold leading-tight tracking-tight' }, b.titulo),
      ),
      el('button', { type: 'button', class: BTN_GHOST + ' shrink-0 px-2 text-xs', title: 'Cerrar sesión', onclick: cerrarSesion }, icon('logout', 'h-4 w-4'), 'Salir'),
    ),
    el('div', { class: 'mt-4 grid grid-cols-3 gap-2 text-center' },
      el('div', { class: 'rounded-2xl bg-emerald-50 p-2.5 ring-1 ring-emerald-100' },
        el('div', { class: 'flex items-center justify-center gap-1 text-[11px] font-semibold text-emerald-700' }, icon('check', 'h-3.5 w-3.5'), 'Verificado'),
        el('div', { class: 'mt-0.5 text-[15px] font-extrabold tabular-nums text-emerald-800' }, money(m.verificado_centavos)),
        el('div', { class: 'text-[11px] text-emerald-700/80' }, `${c.verificados} ${u.corto}`),
      ),
      el('div', { class: 'rounded-2xl bg-amber-50 p-2.5 ring-1 ring-amber-100' },
        el('div', { class: 'flex items-center justify-center gap-1 text-[11px] font-semibold text-amber-700' }, icon('clock', 'h-3.5 w-3.5'), 'En revisión'),
        el('div', { class: 'mt-0.5 text-[15px] font-extrabold tabular-nums text-amber-800' }, money(m.en_revision_centavos)),
        el('div', { class: 'text-[11px] text-amber-700/80' }, `${c.en_revision} ${u.corto}`),
      ),
      el('div', { class: 'rounded-2xl bg-stone-100 p-2.5 ring-1 ring-stone-200' },
        el('div', { class: 'flex items-center justify-center gap-1 text-[11px] font-semibold text-stone-600' }, icon('punto', 'h-3.5 w-3.5'), 'Pendiente'),
        el('div', { class: 'mt-0.5 text-[15px] font-extrabold tabular-nums text-stone-800' }, money(m.pendiente_centavos)),
        el('div', { class: 'text-[11px] text-stone-500' }, `${c.pendientes} ${u.corto}`),
      ),
    ),
    el('div', { class: 'mt-3 flex h-2.5 w-full overflow-hidden rounded-full bg-stone-200', role: 'img', 'aria-label': `Verificado ${pct(m.verificado_centavos)} %, en revisión ${pct(m.en_revision_centavos)} %, pendiente ${pct(m.pendiente_centavos)} %` },
      m.verificado_centavos ? el('div', { class: 'bg-emerald-500', style: `width:${pct(m.verificado_centavos)}%` }) : null,
      m.en_revision_centavos ? el('div', { class: 'bg-amber-400', style: `width:${pct(m.en_revision_centavos)}%` }) : null,
    ),
    el('p', { class: 'mt-2 text-xs text-stone-500' }, `${money(m.verificado_centavos)} verificados de ${money(m.total_centavos)} en el bote. Cuota actual: ${money(b.cuota_centavos)}.`),
    b.cerrado_en
      ? el('div', { class: 'mt-3 flex items-center justify-between gap-2 rounded-2xl bg-stone-100 px-3 py-2 ring-1 ring-stone-200' },
        el('div', { class: 'text-xs text-stone-700' }, el('span', { class: 'inline-flex items-center gap-1 font-semibold text-stone-900' }, icon('lock', 'h-3.5 w-3.5'), 'Bote cerrado'), el('span', { class: 'block text-[11px] text-stone-500' }, `Finalizado el ${fechaLarga(b.cerrado_en)}`)),
        el('button', { type: 'button', id: 'btn-reabrir', class: BTN_SECONDARY + ' shrink-0 px-3 text-xs', onclick: reabrirBote }, 'Reabrir bote'),
      )
      : el('div', { class: 'mt-3 flex items-center justify-between gap-2 rounded-2xl bg-stone-50 px-3 py-2 ring-1 ring-stone-200' },
        el('div', { class: 'text-xs text-stone-600' }, el('span', { class: 'font-semibold text-stone-900' }, 'Plazo: '), fechaLarga(b.plazo)),
        el('span', { class: 'text-xs font-semibold tabular-nums text-stone-700', id: 'org-restante' }, textoRestante(b.plazo)),
      ),
    el('div', { class: 'mt-4 space-y-3' },
      el('div', null,
        el('p', { class: 'mb-1.5 px-1 text-[11px] font-semibold uppercase tracking-wider text-stone-500' }, 'Compartir con el grupo'),
        el('button', { type: 'button', class: BTN_PRIMARY + ' w-full', onclick: copiarResumen }, icon('share', 'h-4 w-4'), 'Copiar resumen para WhatsApp'),
        b.token_grupo
          ? el('div', { class: 'mt-2 grid grid-cols-2 gap-2' },
            el('button', { type: 'button', class: BTN_SECONDARY, 'aria-label': 'Copiar enlace del grupo', onclick: () => copiar(location.origin + '/?b=' + b.token_grupo, 'Enlace del grupo copiado.') }, icon('link', 'h-4 w-4'), 'Copiar enlace'),
            el('a', { class: BTN_SECONDARY, href: '/?b=' + encodeURIComponent(b.token_grupo), target: '_blank', rel: 'noopener' }, icon('eye', 'h-4 w-4'), 'Ver como participante'),
          )
          : null,
      ),
      el('div', null,
        el('p', { class: 'mb-1.5 px-1 text-[11px] font-semibold uppercase tracking-wider text-stone-500' }, 'Gestionar el bote'),
        el('div', { class: 'grid grid-cols-2 gap-2' },
          el('button', { type: 'button', class: BTN_SECONDARY, onclick: abrirAnadir }, icon('plus', 'h-4 w-4'), u.anadirTitulo),
          el('button', { type: 'button', class: BTN_SECONDARY, onclick: abrirEditarBote }, icon('edit', 'h-4 w-4'), 'Editar bote'),
          b.cerrado_en
            ? null
            : el('button', { type: 'button', id: 'btn-finalizar', class: BTN_SECONDARY + ' col-span-2', onclick: abrirFinalizar }, icon('lock', 'h-4 w-4'), 'Finalizar bote'),
        ),
      ),
    ),
  );

  const cont = el('div', null, construirListaOrg());

  const buscadorOrg = el('input', {
    class: INPUT + ' pl-10 mb-2', id: 'buscar-org', type: 'search', placeholder: 'Buscar por nombre', value: S.busqueda,
    'aria-label': 'Buscar participante por nombre', autocomplete: 'off',
    oninput: (e) => {
      S.busqueda = e.target.value;
      cont.replaceChildren(construirListaOrg());
    },
  });

  const filtrosOrg = el('div', { class: 'mb-2 flex flex-wrap items-center gap-2', role: 'group', 'aria-label': 'Filtrar participantes' },
    ...[['todos', 'Todos'], ['pendientes', 'Pendientes'], ['pagados', 'Pagados'], ['no_pagan', 'No pagan']].map(([key, label]) =>
      el('button', {
        type: 'button', 'aria-pressed': S.filtro === key ? 'true' : 'false',
        class: 'min-h-11 rounded-full px-3.5 text-sm font-semibold ring-1 transition ' + (S.filtro === key ? 'bg-stone-900 text-white ring-stone-900' : 'bg-white text-stone-700 ring-stone-300 hover:bg-stone-50'),
        onclick: () => { S.filtro = key; render(); },
      }, label)),
  );

  const seccionLista = el('section', null,
    el('div', { class: 'mb-2 flex items-center justify-between px-1' },
      el('h2', { class: 'text-base font-bold tracking-tight' }, 'Participantes'),
      el('span', { class: 'text-xs text-stone-500' }, `${cuentaUnidad(u, c.total)}${c.no_pagan ? ` · ${u.noPaga(c.no_pagan)}` : ''}`),
    ),
    buscadorOrg,
    filtrosOrg,
    cont,
  );

  const auditoria = el('section', { class: 'rounded-3xl bg-white shadow-sm ring-1 ring-stone-200/70' },
    el('details', { class: 'group p-5' },
      el('summary', { class: 'flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 rounded-2xl [&::-webkit-details-marker]:hidden' },
        el('div', { class: 'flex items-center gap-2' },
          el('h2', { class: 'text-base font-bold tracking-tight' }, 'Historial'),
          d.auditoria.length ? el('span', { class: 'rounded-full bg-stone-100 px-2 py-0.5 text-[11px] font-semibold tabular-nums text-stone-600' }, String(d.auditoria.length)) : null,
        ),
        el('span', { class: 'flex h-9 w-9 items-center justify-center rounded-full text-stone-500 transition-transform group-open:rotate-180' }, icon('down', 'h-4 w-4')),
      ),
      el('p', { class: 'mt-0.5 text-xs text-stone-500' }, 'Registro cronológico de avisos, confirmaciones y cambios. No se puede editar desde la app.'),
      d.auditoria.length
        ? el('ol', { class: 'mt-3 max-h-96 space-y-2.5 overflow-y-auto pr-1' }, d.auditoria.map((a) =>
          el('li', { class: 'flex gap-2.5 text-sm' },
            el('span', { class: 'mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full ' + (a.autor === 'organizador' ? 'bg-emerald-500' : 'bg-stone-400'), 'aria-hidden': 'true' }),
            el('div', { class: 'min-w-0' },
              el('p', { class: 'leading-snug text-stone-800' }, a.detalle),
              el('p', { class: 'text-[11px] text-stone-500' }, `${fechaCorta(a.creado_en)} · ${a.autor === 'organizador' ? 'organizador' : 'participante'}`),
            ),
          )))
        : el('p', { class: 'mt-3 text-sm text-stone-500' }, 'Sin movimientos todavía.'),
    ),
  );

  const desdeAdmin = !!S.adminBoteId && S.admin?.ok;
  app.append(
    cabecera(
      el('div', { class: 'flex items-center gap-1.5' },
        desdeAdmin ? el('button', { type: 'button', class: BTN_GHOST + ' px-2 text-xs', onclick: volverAdmin }, icon('left', 'h-4 w-4'), 'Admin') : null,
        el('span', { class: 'inline-flex items-center gap-1.5 rounded-full bg-stone-900 px-2.5 py-1 text-[11px] font-semibold text-white' }, icon('lock', 'h-3 w-3'), desdeAdmin ? 'Admin · Organizador' : 'Organizador'),
      ),
    ),
    el('main', { id: 'contenido', class: 'mx-auto max-w-md space-y-4 px-4 pb-16 pt-5' },
      resumen, seccionLista, auditoria,
      el('p', { class: 'px-2 text-center text-xs text-stone-500' }, 'Los cambios manuales aparecen en la vista pública como «Registrado o editado por el organizador».'),
    ),
  );
  iniciarReloj();
  // actualiza el texto "quedan X" del plazo en el panel (un único intervalo)
  if (S.orgReloj) clearInterval(S.orgReloj);
  S.orgReloj = setInterval(() => {
    const n = document.getElementById('org-restante');
    if (!n || !S.org) { clearInterval(S.orgReloj); S.orgReloj = null; return; }
    if (S.org.bote.cerrado_en) return;
    n.textContent = textoRestante(S.org.bote.plazo);
  }, 30000);
}

function construirListaOrg() {
  const d = S.org;
  if (!d) return vacio('');
  const q = norm(S.busqueda);
  let rows = d.participantes.filter((x) => !q || norm(x.nombre).includes(q));
  if (S.filtro === 'pendientes') rows = rows.filter((x) => x.estado === 'pendiente');
  else if (S.filtro === 'pagados') rows = rows.filter((x) => x.estado === 'en_revision' || x.estado === 'verificado');
  else if (S.filtro === 'no_pagan') rows = rows.filter((x) => x.estado === 'no_paga');
  if (!rows.length) return vacio('No hay participantes que coincidan.');
  return el('ul', { class: 'divide-y divide-stone-200/70 overflow-hidden rounded-3xl bg-white ring-1 ring-stone-200/70' }, rows.map((x) => filaOrg(x)));
}

function filaOrg(x) {
  const importe = x.importe_centavos ?? S.org.bote.cuota_centavos;
  const detalles = [];
  if (x.aviso_en) detalles.push(`Avisó ${fechaCorta(x.aviso_en)}`);
  if (x.verificado_en) detalles.push(`Verificado ${fechaCorta(x.verificado_en)}`);
  const metodoTxt = x.metodo ? (METODOS[x.metodo] || x.metodo) : null;
  const e = ESTADOS[x.estado] || ESTADOS.pendiente;
  const botonLateral = 'inline-flex min-h-11 w-full items-center justify-center gap-1 rounded-xl px-2 text-xs font-semibold';
  return el('li', { class: 'flex items-start gap-3 border-l-4 p-3.5 ' + e.fila, 'data-estado': x.estado },
    el('span', { class: 'flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/80 text-xs font-bold text-stone-600 ring-1 ring-stone-200', 'aria-hidden': 'true' }, iniciales(x.nombre)),
    el('div', { class: 'min-w-0 flex-1' },
      el('div', { class: 'flex flex-wrap items-center gap-x-2 gap-y-1' },
        chipEstado(x.estado),
        x.apuntado ? el('span', { class: 'rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800 ring-1 ring-emerald-200' }, 'Se apuntó') : null,
        x.aviso_fuera_plazo ? el('span', { class: 'rounded-full bg-red-50 px-2 py-0.5 text-[11px] font-semibold text-red-700 ring-1 ring-red-200' }, 'Fuera de plazo') : null,
      ),
      el('div', { class: 'mt-1 font-semibold leading-tight' }, x.nombre),
      el('div', { class: 'mt-0.5 text-xs text-stone-500' }, `${x.estado === 'no_paga' ? 'No paga' : money(importe)}${x.estado === 'no_paga' && !x.editado_por_organizador ? ' · indicado por el participante' : ''}${x.editado_por_organizador ? ' · editado por el organizador' : ''}${x.aviso_rechazado && x.estado === 'pendiente' ? ' · aviso rechazado' : ''}`),
      (detalles.length || metodoTxt)
        ? el('div', { class: 'mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs text-stone-500' },
          detalles.length ? el('span', null, detalles.join(' · ')) : null,
          metodoTxt ? el('span', { class: 'inline-flex items-center gap-1' }, iconoMetodo(x.metodo, 'h-3.5 w-3.5'), metodoTxt) : null)
        : null,
      x.nota_privada || x.nota_es_publica
        ? el('div', { class: 'mt-1.5 rounded-xl px-3 py-2 text-sm ring-1 ' + (x.nota_es_publica ? 'bg-stone-50 text-stone-700 ring-stone-200' : 'bg-amber-50 text-amber-950 ring-amber-200') },
          el('span', { class: 'mr-1 inline-flex align-middle text-amber-700' }, icon('lock', 'h-3.5 w-3.5')),
          x.nota_privada ? el('span', { class: 'text-[11px] font-semibold uppercase tracking-wide text-amber-700' }, 'Nota privada · ') : el('span', { class: 'text-[11px] font-semibold uppercase tracking-wide text-stone-500' }, 'Nota pública · '),
          x.nota_privada || x.nota_publica)
        : null,
    ),
    el('div', { class: 'flex w-[108px] shrink-0 flex-col items-stretch gap-1' },
      el('span', { class: 'mb-0.5 text-right text-sm font-bold tabular-nums text-stone-700' }, x.estado === 'no_paga' ? '—' : money(importe)),
      x.estado === 'en_revision'
        ? el('button', { type: 'button', class: botonLateral + ' bg-emerald-600 text-white hover:bg-emerald-700', onclick: () => confirmarPago(x) }, icon('check', 'h-3.5 w-3.5'), 'Confirmar')
        : null,
      x.estado === 'en_revision'
        ? el('button', { type: 'button', class: botonLateral + ' border border-red-300 bg-white text-red-700 hover:bg-red-50', onclick: () => rechazarPago(x) }, icon('x', 'h-3.5 w-3.5'), 'Rechazar')
        : null,
      el('button', { type: 'button', class: botonLateral + ' border border-stone-300 bg-white text-stone-800 hover:bg-stone-50', onclick: () => abrirEditarParticipante(x) }, icon('edit', 'h-4 w-4'), 'Editar'),
    ),
  );
}

async function confirmarPago(x) {
  const r = await accion(async () => api(`/api/org/participantes/${x.id}/confirmar`, { method: 'POST' }));
  if (r && r.ok) { S.org = r.json; toast(`Pago de ${x.nombre} verificado.`); render(); }
}

async function rechazarPago(x) {
  abrirModal((panel) => {
    modalHeader(panel, 'Rechazar aviso', x.nombre);
    panel.append(
      el('p', { class: 'text-sm leading-relaxed text-stone-600' }, 'El participante volverá a estar pendiente y podrá avisar de nuevo. El aviso rechazado queda en el historial.'),
      el('div', { class: 'mt-4 flex gap-2' },
        el('button', { type: 'button', class: BTN_SECONDARY + ' flex-1', onclick: () => cerrarModal() }, 'Cancelar'),
        el('button', { type: 'button', id: 'btn-rechazar', class: 'inline-flex min-h-11 flex-1 items-center justify-center rounded-xl bg-red-600 px-4 text-sm font-semibold text-white hover:bg-red-700', onclick: async () => {
          const r = await accion(async () => api(`/api/org/participantes/${x.id}/rechazar`, { method: 'POST' }));
          if (r && r.ok) { S.org = r.json; cerrarModal(); toast(`Aviso de ${x.nombre} rechazado. Vuelve a pendiente.`); render(); }
        } }, 'Rechazar aviso'),
      ),
    );
  });
}

async function accion(fn) {
  try {
    const r = await fn();
    if (!r.ok) { toast(mensajeError(r), 'error'); if (r.status === 401) { S.view = 'pin'; render(); } return null; }
    return r;
  } catch {
    toast('Sin conexión. No se ha guardado el cambio.', 'error');
    return null;
  }
}

function abrirEditarParticipante(x) {
  abrirModal((panel) => {
    modalHeader(panel, 'Editar participante', x.nombre);
    const err = el('p', { class: 'hidden rounded-xl bg-red-50 px-3 py-2 text-sm font-medium text-red-700', role: 'alert' });
    const selEstado = el('select', { class: INPUT, id: 'e-estado' },
      el('option', { value: 'pendiente', selected: x.estado === 'pendiente' }, 'Pendiente'),
      el('option', { value: 'en_revision', selected: x.estado === 'en_revision' }, 'En revisión'),
      el('option', { value: 'verificado', selected: x.estado === 'verificado' }, 'Verificado'),
      el('option', { value: 'no_paga', selected: x.estado === 'no_paga' }, 'No paga'),
    );
    const selMetodo = el('select', { class: INPUT, id: 'e-metodo' },
      el('option', { value: '', selected: !x.metodo }, 'Sin indicar'),
      ...Object.entries(METODOS).map(([v, l]) => el('option', { value: v, selected: x.metodo === v }, l)),
    );
    const form = el('form', { class: 'space-y-4', novalidate: true },
      campo('Nombre', el('input', { class: INPUT, id: 'e-nombre', maxlength: 60, value: x.nombre })),
      campo('Estado', selEstado, 'Verificado solo debería estar si lo has comprobado en tu banco.'),
      campo('Método de pago', selMetodo),
      campo('Fecha y hora en que pagó', el('input', { class: INPUT, id: 'e-fecha', type: 'datetime-local', value: x.aviso_en ? toLocalInput(x.aviso_en) : '' }), 'Si lo dejas vacío al pasarlo a verificado, se usará la hora actual.'),
      campo('Nota', el('textarea', { class: INPUT + ' min-h-[76px]', id: 'e-nota', maxlength: 300, value: x.nota_privada || x.nota_publica || '' })),
      el('label', { class: 'flex cursor-pointer items-start gap-2.5 rounded-xl bg-stone-50 p-3' },
        el('input', { type: 'checkbox', id: 'e-publica', class: 'mt-0.5 h-5 w-5 accent-emerald-600', checked: !!x.nota_es_publica }),
        el('span', { class: 'text-sm leading-snug text-stone-700' }, 'Mostrar la nota en la lista pública', el('span', { class: 'mt-0.5 block text-xs text-stone-500' }, 'Sin marcar, solo la ves tú (candado en este panel).')),
      ),
      el('p', { class: 'rounded-xl bg-stone-50 px-3 py-2 text-xs leading-relaxed text-stone-500' }, 'Cualquier cambio manual se mostrará en la vista pública como «Registrado o editado por el organizador» y quedará en el historial.'),
      err,
      el('div', { class: 'flex gap-2' },
        el('button', { type: 'button', class: BTN_SECONDARY + ' flex-1', onclick: () => cerrarModal() }, 'Cancelar'),
        el('button', { type: 'submit', id: 'e-guardar', class: BTN_PRIMARY + ' flex-1' }, 'Guardar'),
      ),
      el('button', { type: 'button', id: 'e-eliminar', class: 'inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl px-3 text-sm font-medium text-red-700 hover:bg-red-50' }, icon('trash', 'h-4 w-4'), 'Eliminar participante'),
    );
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      err.classList.add('hidden');
      const nombre = document.getElementById('e-nombre').value.trim();
      if (!nombre) { err.textContent = 'El nombre no puede estar vacío.'; err.classList.remove('hidden'); return; }
      const fecha = document.getElementById('e-fecha').value;
      const body = {
        nombre,
        estado: document.getElementById('e-estado').value,
        metodo: document.getElementById('e-metodo').value || null,
        aviso_en: fecha ? new Date(fecha).toISOString() : null,
        nota: document.getElementById('e-nota').value.trim() || null,
        nota_publica: document.getElementById('e-publica').checked,
      };
      const btn = document.getElementById('e-guardar');
      btn.disabled = true; btn.textContent = 'Guardando…';
      let r;
      try { r = await api(`/api/org/participantes/${x.id}`, { method: 'PATCH', body }); }
      catch {
        err.textContent = 'Sin conexión. No se ha guardado el cambio.';
        err.classList.remove('hidden'); btn.disabled = false; btn.textContent = 'Guardar'; return;
      }
      if (!r.ok) {
        if (r.status === 401) { S.view = 'pin'; render(); return; }
        err.textContent = mensajeError(r); err.classList.remove('hidden');
        btn.disabled = false; btn.textContent = 'Guardar'; return;
      }
      S.org = r.json; cerrarModal(); toast(`${nombre} actualizado.`); render();
    });
    // eliminar en dos pasos
    let armado = false;
    const btnDel = form.querySelector('#e-eliminar');
    btnDel.addEventListener('click', async () => {
      if (!armado) { armado = true; btnDel.textContent = '¿Seguro? Pulsa otra vez para eliminar'; btnDel.classList.add('bg-red-50'); return; }
      btnDel.disabled = true; btnDel.textContent = 'Eliminando…';
      const r = await accion(async () => api(`/api/org/participantes/${x.id}`, { method: 'DELETE' }));
      if (r) { S.org = r.json; cerrarModal(); toast(`${x.nombre} eliminado.`); render(); }
      else { btnDel.disabled = false; armado = false; btnDel.textContent = 'Eliminar participante'; btnDel.classList.remove('bg-red-50'); }
    });
    panel.append(form);
  });
}

function abrirAnadir() {
  abrirModal((panel) => {
    modalHeader(panel, UNIDADES[S.org.bote.unidad]?.anadirTitulo || 'Añadir participantes', 'Uno por línea o separados por saltos de línea');
    const err = el('p', { class: 'hidden rounded-xl bg-red-50 px-3 py-2 text-sm font-medium text-red-700', role: 'alert' });
    const u = unidadDe(S.org.bote);
    const form = el('form', { class: 'space-y-4', novalidate: true },
      campo(u.anadirNombre, el('textarea', { class: INPUT + ' min-h-[140px]', id: 'a-nombres', placeholder: 'Ana Ruiz\nLuis Gómez\nMarta Serrano' }), 'Los nombres repetidos (aunque cambien mayúsculas o tildes) se ignoran.'),
      err,
      el('div', { class: 'flex gap-2' },
        el('button', { type: 'button', class: BTN_SECONDARY + ' flex-1', onclick: () => cerrarModal() }, 'Cancelar'),
        el('button', { type: 'submit', id: 'a-guardar', class: BTN_PRIMARY + ' flex-1' }, 'Añadir'),
      ),
    );
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      err.classList.add('hidden');
      const nombres = document.getElementById('a-nombres').value.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
      if (!nombres.length) { err.textContent = 'Escribe al menos un nombre.'; err.classList.remove('hidden'); return; }
      const btn = document.getElementById('a-guardar');
      btn.disabled = true; btn.textContent = 'Añadiendo…';
      const r = await accion(async () => api('/api/org/participantes', { method: 'POST', body: { nombres } }));
      if (r) {
        S.org = r.json;
        cerrarModal();
        toast(r.json.added ? `${r.json.added} participante${r.json.added === 1 ? '' : 's'} añadido${r.json.added === 1 ? '' : 's'}${r.json.skipped?.length ? `. Ya estaban: ${r.json.skipped.join(', ')}.` : '.'}` : `Ninguno nuevo. Ya estaban: ${(r.json.skipped || []).join(', ')}.`, r.json.added ? 'ok' : 'error');
        render();
      } else { btn.disabled = false; btn.textContent = 'Añadir'; }
    });
    panel.append(form);
  });
}

function abrirEditarBote() {
  const b = S.org.bote;
  const cuotaBloqueada = !!b.cuota_bloqueada;
  abrirModal((panel) => {
    modalHeader(panel, 'Editar bote', 'Cambios visibles para todo el grupo');
    const err = el('p', { class: 'hidden rounded-xl bg-red-50 px-3 py-2 text-sm font-medium text-red-700', role: 'alert' });
    const form = el('form', { class: 'space-y-4', novalidate: true },
      campo('Título', el('input', { class: INPUT, id: 'b-titulo', maxlength: 80, value: b.titulo })),
      campo('Descripción', el('textarea', { class: INPUT + ' min-h-[72px]', id: 'b-desc', maxlength: 500, value: b.descripcion })),
      campo('Organiza', el('input', { class: INPUT, id: 'b-organizador', maxlength: 60, placeholder: 'Carmen (delegada)', value: b.organizador })),
      campo('¿La cuota es por…?', el('select', { class: INPUT, id: 'b-unidad' },
        ...Object.entries(UNIDADES).map(([val, uo]) => el('option', { value: val, selected: b.unidad === val }, uo.label)),
      ), 'Solo cambia el texto de la lista (persona, familia, pareja o grupo); cada fila sigue siendo un pago.'),
      campo(`Cuota ${unidadDe(b).por} (€)`, el('input', { class: INPUT + (cuotaBloqueada ? ' bg-stone-100 text-stone-500' : ''), id: 'b-cuota', type: 'number', inputmode: 'decimal', min: '1', step: '0.01', value: (b.cuota_centavos / 100).toFixed(2), disabled: cuotaBloqueada }), cuotaBloqueada ? 'Hay pagos registrados: la cuota ya no se puede cambiar. Si necesitas otra cuota, crea un bote nuevo.' : 'Lo ya verificado conserva el importe con el que se registró.'),
      campo('Fecha y hora límite', el('input', { class: INPUT, id: 'b-plazo', type: 'datetime-local', value: toLocalInput(b.plazo) })),
      el('fieldset', { class: 'space-y-2' },
        el('legend', { class: 'mb-1 text-sm font-medium text-stone-700' }, '¿Cómo quieres cobrar? (elige al menos una)'),
        ...METODOS_BOTE.map((val) => el('label', { class: 'flex cursor-pointer items-center gap-2.5 rounded-xl border border-stone-200 p-3' },
          el('input', { type: 'checkbox', id: 'b-m-' + val, class: 'h-5 w-5 accent-emerald-600', checked: metodosBote(b).includes(val) }),
          el('span', { class: 'flex items-center gap-2 text-sm font-semibold text-stone-800' }, iconoMetodo(val, 'h-4 w-4'), METODOS[val]),
        )),
        el('div', { id: 'b-f-bizum', class: metodosBote(b).includes('bizum') ? '' : 'hidden' },
          campo('Teléfono para Bizum', el('input', { class: INPUT, id: 'b-bizum', inputmode: 'tel', maxlength: 30, value: b.bizum })),
        ),
        el('div', { id: 'b-f-transferencia', class: metodosBote(b).includes('transferencia') ? '' : 'hidden' },
          campo('IBAN de la cuenta', el('input', { class: INPUT, id: 'b-iban', maxlength: 40, placeholder: 'ES00 0000 0000 0000 0000 0000', value: b.iban || '' })),
        ),
        el('div', { id: 'b-f-enlace', class: metodosBote(b).includes('enlace') ? '' : 'hidden' },
          campo('Enlace de pago', el('input', { class: INPUT, id: 'b-enlace', type: 'url', maxlength: 500, placeholder: 'https://…', value: b.enlace_pago })),
        ),
      ),
      campo('Concepto del pago', el('input', { class: INPUT, id: 'b-concepto', maxlength: 80, placeholder: 'Si lo dejas vacío, se usa el título', value: b.concepto })),
      campo('Nuevo PIN (opcional)', el('input', { class: INPUT, id: 'b-pin', type: 'password', inputmode: 'numeric', autocomplete: 'new-password', maxlength: 12, placeholder: 'Dejar vacío para no cambiar' }), 'Si lo cambias, el PIN anterior deja de funcionar.'),
      err,
      el('div', { class: 'flex gap-2' },
        el('button', { type: 'button', class: BTN_SECONDARY + ' flex-1', onclick: () => cerrarModal() }, 'Cancelar'),
        el('button', { type: 'submit', id: 'b-guardar', class: BTN_PRIMARY + ' flex-1' }, 'Guardar cambios'),
      ),
    );
    const sincronizarMetodos = () => {
      for (const val of METODOS_BOTE) {
        const on = document.getElementById('b-m-' + val)?.checked;
        const f = document.getElementById('b-f-' + val);
        if (f) f.classList.toggle('hidden', !on);
      }
    };
    form.addEventListener('change', (e) => {
      if (e.target?.id?.startsWith('b-m-')) sincronizarMetodos();
    });
    const zonaPeligro = el('div', { class: 'mt-4 rounded-2xl border border-red-200 bg-red-50/60 p-3' },
      el('p', { class: 'text-sm font-semibold text-red-800' }, 'Borrar el bote'),
      el('p', { class: 'mt-0.5 text-xs leading-relaxed text-red-700' }, 'Elimina el bote, los participantes y el historial. No se puede deshacer.'),
      el('button', { type: 'button', id: 'b-borrar', class: 'mt-2 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-red-300 bg-white px-3 text-sm font-semibold text-red-700 hover:bg-red-50' }, icon('trash', 'h-4 w-4'), 'Borrar bote y todos los datos'),
    );
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      err.classList.add('hidden');
      const titulo = document.getElementById('b-titulo').value.trim();
      const cuota = Number(document.getElementById('b-cuota').value);
      const plazo = document.getElementById('b-plazo').value;
      const pin = document.getElementById('b-pin').value.trim();
      if (!titulo) { err.textContent = 'El título no puede estar vacío.'; err.classList.remove('hidden'); return; }
      if (!cuotaBloqueada && (!Number.isFinite(cuota) || cuota < 1)) { err.textContent = 'La cuota debe ser al menos 1 €.'; err.classList.remove('hidden'); return; }
      if (!plazo || !Number.isFinite(Date.parse(plazo))) { err.textContent = 'La fecha límite no es válida.'; err.classList.remove('hidden'); return; }
      if (Date.parse(plazo) > Date.now() + 30 * 86400000) { err.textContent = 'El plazo máximo es de 30 días.'; err.classList.remove('hidden'); return; }
      if (pin && !/^\d{6,12}$/.test(pin)) { err.textContent = 'El PIN debe tener entre 6 y 12 cifras.'; err.classList.remove('hidden'); return; }
      const metodosSel = METODOS_BOTE.filter((val) => document.getElementById('b-m-' + val)?.checked);
      const bizum = document.getElementById('b-bizum').value.trim();
      const iban = document.getElementById('b-iban').value.trim();
      const enlace = document.getElementById('b-enlace').value.trim();
      if (!metodosSel.length) { err.textContent = 'Elige al menos una forma de pago.'; err.classList.remove('hidden'); return; }
      if (metodosSel.includes('bizum') && !bizum) { err.textContent = 'Pon el teléfono para Bizum o desmarca Bizum.'; err.classList.remove('hidden'); return; }
      if (metodosSel.includes('transferencia') && !iban) { err.textContent = 'Pon el IBAN o desmarca Transferencia.'; err.classList.remove('hidden'); return; }
      if (metodosSel.includes('enlace') && !enlace) { err.textContent = 'Pon el enlace de pago o desmarca Enlace.'; err.classList.remove('hidden'); return; }
      const body = {
        titulo, descripcion: document.getElementById('b-desc').value.trim(),
        unidad: document.getElementById('b-unidad').value,
        ...(cuotaBloqueada ? {} : { cuota_centavos: Math.round(cuota * 100) }),
        plazo: new Date(plazo).toISOString(),
        bizum, iban, enlace_pago: enlace, metodos: metodosSel,
        organizador: document.getElementById('b-organizador').value.trim(), concepto: document.getElementById('b-concepto').value.trim(),
      };
      if (pin) body.pin = pin;
      const btn = document.getElementById('b-guardar');
      btn.disabled = true; btn.textContent = 'Guardando…';
      let r;
      try { r = await api('/api/org/bote', { method: 'PATCH', body }); }
      catch {
        err.textContent = 'Sin conexión. No se ha guardado el cambio.';
        err.classList.remove('hidden'); btn.disabled = false; btn.textContent = 'Guardar cambios'; return;
      }
      if (!r.ok) {
        if (r.status === 401) { S.view = 'pin'; render(); return; }
        err.textContent = mensajeError(r); err.classList.remove('hidden');
        btn.disabled = false; btn.textContent = 'Guardar cambios'; return;
      }
      S.org = r.json; cerrarModal(); toast(pin ? 'Bote actualizado. PIN cambiado.' : 'Bote actualizado.'); render();
    });
    let armado = false;
    const btnDel = zonaPeligro.querySelector('#b-borrar');
    btnDel.addEventListener('click', async () => {
      if (!armado) { armado = true; btnDel.textContent = '¿Seguro? Pulsa otra vez para borrar todo'; return; }
      btnDel.disabled = true; btnDel.textContent = 'Borrando…';
      try {
        const r = await api('/api/org/bote', { method: 'DELETE' });
        if (!r.ok) { toast(mensajeError(r), 'error'); btnDel.disabled = false; btnDel.textContent = 'Borrar bote y todos los datos'; armado = false; return; }
      } catch { toast('Sin conexión. No se ha borrado nada.', 'error'); btnDel.disabled = false; btnDel.textContent = 'Borrar bote y todos los datos'; armado = false; return; }
      sessionStorage.removeItem('bc_org');
      S.org = null; S.orgToken = null; S.orgExpirada = false;
      cerrarModal(true);
      toast('Bote y datos eliminados.');
      irInicio();
    });
    panel.append(form, zonaPeligro);
  });
}

function abrirFinalizar() {
  abrirModal((panel) => {
    modalHeader(panel, 'Finalizar bote', 'La lista queda en solo lectura');
    const err = el('p', { class: 'hidden rounded-xl bg-red-50 px-3 py-2 text-sm font-medium text-red-700', role: 'alert' });
    panel.append(
      el('div', { class: 'space-y-2 text-sm leading-relaxed text-stone-700' },
        el('p', null, 'Al finalizar el bote:'),
        el('ul', { class: 'list-disc space-y-1 pl-5' },
          el('li', null, 'Se para el contador y se muestra «Bote cerrado» con la fecha.'),
          el('li', null, 'Nadie más puede avisar pagos, marcar «No paga» ni apuntarse.'),
          el('li', null, 'La lista, el dinero y el historial se siguen viendo como hasta ahora.'),
        ),
        el('p', { class: 'rounded-xl bg-stone-50 px-3 py-2 text-xs text-stone-600' }, 'Podrás reabrirlo desde el panel si necesitas volver a aceptar avisos.'),
      ),
      err,
      el('div', { class: 'mt-4 flex gap-2' },
        el('button', { type: 'button', class: BTN_SECONDARY + ' flex-1', onclick: () => cerrarModal() }, 'Cancelar'),
        el('button', { type: 'button', id: 'btn-finalizar-si', class: BTN_PRIMARY + ' flex-1' }, icon('lock', 'h-4 w-4'), 'Finalizar bote'),
      ),
    );
    const btn = panel.querySelector('#btn-finalizar-si');
    btn.addEventListener('click', async () => {
      btn.disabled = true; btn.textContent = 'Finalizando…';
      let r;
      try { r = await api('/api/org/bote/finalizar', { method: 'POST' }); }
      catch { err.textContent = 'Sin conexión. No se ha finalizado el bote.'; err.classList.remove('hidden'); btn.disabled = false; btn.textContent = 'Finalizar bote'; return; }
      if (!r.ok) {
        if (r.status === 401) { S.view = 'pin'; render(); return; }
        err.textContent = mensajeError(r); err.classList.remove('hidden'); btn.disabled = false; btn.textContent = 'Finalizar bote'; return;
      }
      S.org = r.json;
      cerrarModal(true);
      toast('Bote finalizado. La lista queda en solo lectura.');
      render();
    });
  });
}

async function reabrirBote() {
  const r = await accion(() => api('/api/org/bote/reabrir', { method: 'POST' }));
  if (!r) return;
  S.org = r.json;
  toast('Bote reabierto. Vuelve a aceptar avisos.');
  render();
}

async function copiarResumen() {
  // datos frescos antes de copiar
  try {
    const r = await api('/api/org/bote');
    if (r.ok) { S.org = r.json; S.offset = Date.parse(r.json.ahora) - Date.now(); }
  } catch { /* usamos los últimos datos conocidos */ }
  await copiar(resumenWhatsApp(S.org), 'Resumen copiado. Pégalo en el grupo de WhatsApp.');
}

function resumenWhatsApp(d) {
  const b = d.bote, c = d.counts;
  const u = unidadDe(b);
  const link = location.origin + '/?b=' + b.token_grupo;
  const porEstado = { pendiente: [], en_revision: [], verificado: [], no_paga: [] };
  for (const p of d.participantes) (porEstado[p.estado] || porEstado.pendiente).push(p.nombre);
  const ms = Math.max(0, restante(b.plazo));
  const dd = Math.floor(ms / 86400000), hh = Math.floor(ms / 3600000) % 24;
  const plazo = ms <= 0 ? 'plazo vencido' : `quedan ${dd} d ${hh} h`;
  const lines = [];
  lines.push(`*${b.titulo}* 🎁`);
  if (b.descripcion) lines.push(b.descripcion);
  if (b.organizador) lines.push(`Organiza: ${b.organizador}`);
  lines.push('');
  lines.push(`💶 Cuota: ${money(b.cuota_centavos)} ${unidadDe(b).por}`);
  if (b.bizum && b.concepto) lines.push(`📝 Concepto: ${b.concepto}`);
  lines.push(b.cerrado_en
    ? `🔒 Bote cerrado el ${fechaCorta(b.cerrado_en)}`
    : `⏳ ${plazo} · hasta el ${fechaCorta(b.plazo)}`);
  if (b.bizum) lines.push(`📱 Bizum: ${b.bizum}`);
  if (b.enlace_pago) lines.push(`🔗 Pagar: ${b.enlace_pago}`);
  lines.push(`👥 ${c.faltan === 1 ? 'Falta' : 'Faltan'} ${c.faltan} de ${cuentaUnidad(u, c.total)} · ${c.verificados} verificados, ${c.en_revision} en revisión`);
  lines.push('');
  if (porEstado.verificado.length) lines.push(`✅ Verificados (${porEstado.verificado.length}): ${porEstado.verificado.join(', ')}`);
  if (porEstado.en_revision.length) lines.push(`🟡 En revisión (${porEstado.en_revision.length}): ${porEstado.en_revision.join(', ')}`);
  if (porEstado.pendiente.length) lines.push(`⏳ Pendientes (${porEstado.pendiente.length}): ${porEstado.pendiente.join(', ')}`);
  if (porEstado.no_paga.length) lines.push(`⚪ No paga (${porEstado.no_paga.length}): ${porEstado.no_paga.join(', ')}`);
  lines.push('');
  lines.push(`👉 Mira la lista y apunta tu pago aquí: ${link}`);
  lines.push('— BoteClaro');
  return lines.join('\n');
}

async function cerrarSesion() {
  try { await api('/api/org/salir', { method: 'POST' }); } catch { /* da igual */ }
  sessionStorage.removeItem('bc_org');
  try { sessionStorage.removeItem('bc_admin_org'); } catch { /* modo privado */ }
  S.org = null; S.orgToken = null; S.orgExpirada = false; S.adminBoteId = null;
  irInicio();
}

// ------------------------------------------------------------------ privacidad
function abrirPrivacidad() {
  abrirModal((panel) => {
    modalHeader(panel, 'Privacidad y cómo funciona', 'BoteClaro');
    panel.append(
      el('div', { class: 'space-y-3 text-sm leading-relaxed text-stone-700' },
        el('p', null, el('strong', null, 'Qué guardamos. '), 'Solo el nombre que escribe el organizador, el estado del pago, el método, la fecha y la nota opcional. No hay cuentas, correos ni contraseñas.'),
        el('p', null, el('strong', null, 'Quién ve qué. '), 'La vista pública muestra nombres, estado, fecha del pago y solo las notas marcadas como públicas. Las notas privadas, el historial y los totales solo se ven en el centro de control.'),
        el('p', null, el('strong', null, 'Un aviso no es una prueba. '), 'Cualquiera con el enlace del grupo puede pulsar «Avisar» en una fila y declarar si paga o no. Es una declaración: el organizador comprueba el dinero y solo él marca «Verificado».'),
        el('p', null, el('strong', null, 'Dónde está. '), 'En el servidor de esta instalación. El responsable del tratamiento es quien organiza el bote.'),
        el('p', null, el('strong', null, 'Cuánto dura. '), 'Hasta que el organizador borra el bote: entonces se eliminan participantes, avisos e historial.'),
        el('p', null, el('strong', null, 'Pagos. '), 'BoteClaro no procesa dinero ni se conecta con tu banco. El Bizum o la transferencia se hacen por fuera, en tu app.'),
        el('p', { class: 'rounded-xl bg-stone-50 px-3 py-2 text-xs text-stone-600' }, 'Si esta instalación no va por HTTPS, no la uses con datos reales fuera de tu red.'),
      ),
      el('button', { type: 'button', class: BTN_PRIMARY + ' mt-4 w-full', onclick: () => cerrarModal() }, 'Entendido'),
    );
  });
}

function renderNoEncontrado(app) {
  app.append(cabecera(), el('main', { id: 'contenido', class: 'mx-auto max-w-md px-4 pt-10' },
    el('div', { class: 'rounded-3xl bg-white p-6 text-center shadow-sm ring-1 ring-stone-200/70' },
      icon('alert', 'mx-auto h-8 w-8 text-amber-600'),
      el('h1', { class: 'mt-3 text-lg font-bold' }, 'Este bote no existe o ya no está'),
      el('p', { class: 'mt-1 text-sm leading-relaxed text-stone-600' }, 'Puede que el enlace esté incompleto o que el bote ya no exista.'),
      el('button', { type: 'button', class: BTN_PRIMARY + ' mt-4 w-full', onclick: irInicio }, 'Ir al inicio'),
    ),
  ));
}

// ------------------------------------------------------------------ admin
async function cargarAdmin() {
  try {
    const r = await api('/api/admin/botes');
    if (r.ok) { S.admin = { ok: true }; S.adminBotes = r.json.botes; S.adminError = null; }
    else if (r.status === 401) { S.admin = null; S.adminBotes = null; S.adminError = null; }
    else if (r.json?.error === 'admin_no_configurado') { S.admin = null; S.adminBotes = null; S.adminError = 'no_configurado'; }
    else { S.admin = null; S.adminBotes = null; S.adminError = 'error'; }
  } catch {
    S.admin = null; S.adminBotes = null; S.adminError = 'red';
  }
  if (S.view === 'admin' && !S.modalAbierto) render();
}

function renderAdmin(app) {
  if (S.admin?.ok) { renderAdminLista(app); return; }
  const contenido = [];
  if (S.adminError === 'no_configurado') {
    contenido.push(
      icon('lock', 'mx-auto h-8 w-8 text-stone-400'),
      el('h1', { class: 'mt-3 text-xl font-bold tracking-tight' }, 'Admin desactivado'),
      el('p', { class: 'mt-2 text-sm leading-relaxed text-stone-600' }, 'Define la variable de entorno ADMIN_PASSWORD (8 caracteres o más) y reinicia el servidor para activar el panel.'),
    );
  } else if (S.adminError === 'red') {
    contenido.push(
      el('h1', { class: 'text-xl font-bold tracking-tight' }, 'Sin conexión'),
      el('p', { class: 'mt-2 text-sm text-stone-600' }, 'No se pudo contactar con el servidor.'),
      el('button', { type: 'button', class: BTN_PRIMARY + ' mt-4 w-full', onclick: () => cargarAdmin() }, 'Reintentar'),
    );
  } else {
    const err = el('p', { class: 'hidden rounded-xl bg-red-50 px-3 py-2 text-sm font-medium text-red-700', role: 'alert' });
    const input = el('input', { class: INPUT + ' mt-4', id: 'admin-pass', type: 'password', autocomplete: 'current-password', 'aria-label': 'Contraseña de administración', placeholder: 'Contraseña de admin' });
    const form = el('form', {
      class: 'mt-3', novalidate: true,
      onsubmit: async (e) => {
        e.preventDefault();
        err.classList.add('hidden');
        const password = input.value;
        if (!password) { err.textContent = 'Escribe la contraseña.'; err.classList.remove('hidden'); return; }
        const btn = form.querySelector('button[type=submit]');
        btn.disabled = true; btn.textContent = 'Comprobando…';
        let r;
        try { r = await api('/api/admin/sesion', { method: 'POST', body: { password } }); }
        catch { err.textContent = 'Sin conexión con el servidor.'; err.classList.remove('hidden'); btn.disabled = false; btn.textContent = 'Entrar'; return; }
        if (!r.ok) {
          err.textContent = r.json?.error === 'credenciales'
            ? (r.json.intentos_restantes != null
              ? `Contraseña incorrecta. Te quedan ${r.json.intentos_restantes} intentos.`
              : (r.json.minutos != null ? `Demasiados intentos fallidos. Vuelve a probar en ${r.json.minutos} minutos.` : 'Contraseña incorrecta.'))
            : (r.json?.error === 'bloqueado' ? `Demasiados intentos. Prueba en ${r.json.minutos} minutos.` : (r.json?.error === 'admin_no_configurado' ? 'El panel de admin no está configurado.' : mensajeError(r)));
          err.classList.remove('hidden'); btn.disabled = false; btn.textContent = 'Entrar';
          if (r.status === 401 || r.status === 429) input.select();
          return;
        }
        S.admin = { ok: true };
        await cargarAdmin();
      },
    },
      input, err,
      el('button', { type: 'submit', class: BTN_PRIMARY + ' mt-3 w-full' }, 'Entrar'),
    );
    contenido.push(
      el('span', { class: 'inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-stone-900 text-white' }, icon('shield', 'h-6 w-6')),
      el('h1', { class: 'mt-4 text-xl font-bold tracking-tight' }, 'Administración'),
      el('p', { class: 'mt-2 text-sm leading-relaxed text-stone-600' }, 'Solo para la persona que mantiene esta instalación.'),
      form,
    );
  }
  app.append(
    cabecera(),
    el('main', { id: 'contenido', class: 'mx-auto max-w-md px-4 pb-16 pt-8' },
      el('section', { class: 'rounded-3xl bg-white p-6 shadow-sm ring-1 ring-stone-200/70' }, contenido)),
  );
}

function renderAdminLista(app) {
  const botes = S.adminBotes || [];
  const lista = el('div', { class: 'space-y-3' },
    botes.length
      ? botes.map((b) => tarjetaAdminBote(b))
      : el('p', { class: 'rounded-3xl bg-white px-4 py-8 text-center text-sm text-stone-500 ring-1 ring-stone-200/70' }, 'No hay botes todavía.'),
  );
  app.append(
    cabecera(el('button', { type: 'button', class: BTN_GHOST + ' px-2 text-xs', onclick: salirAdmin }, icon('logout', 'h-4 w-4'), 'Salir')),
    el('main', { id: 'contenido', class: 'mx-auto max-w-md space-y-4 px-4 pb-16 pt-5' },
      el('div', { class: 'flex items-end justify-between gap-2 px-1' },
        el('div', null,
          el('p', { class: 'text-[11px] font-semibold uppercase tracking-wider text-emerald-700' }, 'Administración'),
          el('h1', { class: 'text-xl font-extrabold tracking-tight' }, 'Botes creados'),
        ),
        el('button', { type: 'button', class: BTN_GHOST + ' px-2 text-xs', onclick: () => cargarAdmin() }, 'Actualizar'),
      ),
      lista,
      el('p', { class: 'px-2 text-center text-xs text-stone-500' }, 'El admin puede ver notas privadas de cualquier bote. Cada acción queda en el historial del bote con autor «admin».'),
    ),
  );
}

function tarjetaAdminBote(b) {
  const c = b.counts;
  const vencido = Date.parse(b.plazo) <= Date.now();
  return el('article', { class: 'rounded-3xl bg-white p-4 shadow-sm ring-1 ring-stone-200/70' },
    el('div', { class: 'flex items-start justify-between gap-2' },
      el('h2', { class: 'text-base font-bold leading-tight tracking-tight' }, b.titulo),
      b.es_demo ? el('span', { class: 'shrink-0 rounded-full bg-stone-100 px-2 py-0.5 text-[11px] font-semibold text-stone-600 ring-1 ring-stone-200' }, 'demo') : null,
    ),
    el('p', { class: 'mt-1 text-xs text-stone-500' }, `${money(b.cuota_centavos)} · ${c.verificados}/${c.total} verificados · ${c.en_revision} en revisión · ${c.pendientes} pendientes`),
    el('p', { class: 'mt-0.5 text-xs ' + (vencido ? 'font-medium text-red-700' : 'text-stone-500') }, `Plazo: ${fechaLarga(b.plazo)}${vencido ? ' · vencido' : ''}`),
    el('p', { class: 'mt-0.5 text-[11px] text-stone-400' }, `Creado ${fechaCorta(b.creado_en)}`),
    el('div', { class: 'mt-3 grid grid-cols-2 gap-2' },
      b.token_grupo
        ? el('a', { class: BTN_SECONDARY + ' text-xs', href: '/?b=' + encodeURIComponent(b.token_grupo), target: '_blank', rel: 'noopener' }, icon('eye', 'h-4 w-4'), 'Ver público')
        : null,
      el('button', { type: 'button', class: BTN_SECONDARY + ' text-xs', onclick: () => adminEntrarOrganizador(b) }, icon('lock', 'h-4 w-4'), 'Abrir como organizador'),
      el('button', { type: 'button', class: BTN_SECONDARY + ' text-xs', onclick: () => adminRegenerarEnlace(b) }, icon('link', 'h-4 w-4'), 'Regenerar enlace'),
      el('button', { type: 'button', class: BTN_SECONDARY + ' text-xs', onclick: () => adminResetPin(b) }, icon('lock', 'h-4 w-4'), 'Resetear PIN'),
      el('button', { type: 'button', class: 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-red-200 bg-white px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-50', onclick: () => adminBorrarBote(b) }, icon('trash', 'h-4 w-4'), 'Borrar'),
    ),
  );
}

async function adminEntrarOrganizador(b) {
  try {
    const r = await api(`/api/admin/botes/${b.id}/sesion-organizador`, { method: 'POST' });
    if (!r.ok) { toast(mensajeError(r), 'error'); return; }
    const o = await api('/api/org/bote');
    if (!o.ok) { toast('No se pudo abrir el centro de control.', 'error'); return; }
    S.adminBoteId = b.id;
    S.org = o.json;
    S.busqueda = '';
    S.filtro = 'todos';
    if (o.json.bote?.token_grupo) S.tokenGrupo = o.json.bote.token_grupo;
    S.offset = Date.parse(o.json.ahora) - Date.now();
    S.ultimaSync = Date.now();
    S.orgExpirada = false;
    S.orgToken = null;
    try { sessionStorage.setItem('bc_admin_org', b.id); } catch { /* modo privado */ }
    sessionStorage.setItem('bc_org', '1');
    history.replaceState({}, '', '/');
    S.view = 'org';
    render(); iniciarPolling();
  } catch {
    toast('Sin conexión. No se ha abierto el centro de control.', 'error');
  }
}

function adminBorrarBote(b) {
  abrirModal((panel) => {
    modalHeader(panel, 'Borrar bote', b.titulo);
    panel.append(
      el('p', { class: 'text-sm leading-relaxed text-stone-600' }, 'Se eliminan el bote, sus participantes, avisos e historial. No se puede deshacer.'),
      el('div', { class: 'mt-4 flex gap-2' },
        el('button', { type: 'button', class: BTN_SECONDARY + ' flex-1', onclick: () => cerrarModal() }, 'Cancelar'),
        el('button', { type: 'button', id: 'admin-borrar', class: 'inline-flex min-h-11 flex-1 items-center justify-center rounded-xl bg-red-700 px-4 text-sm font-semibold text-white hover:bg-red-800', onclick: async () => {
          const r = await accion(async () => api(`/api/admin/botes/${b.id}`, { method: 'DELETE' }));
          if (r) { cerrarModal(); toast('Bote eliminado.'); await cargarAdmin(); }
        } }, 'Borrar definitivamente'),
      ),
    );
  });
}

function adminRegenerarEnlace(b) {
  abrirModal((panel) => {
    modalHeader(panel, 'Regenerar enlace de organizador', b.titulo);
    panel.append(
      el('p', { class: 'text-sm leading-relaxed text-stone-600' }, 'El enlace de organizador anterior deja de funcionar y se cierran sus sesiones abiertas. El PIN no cambia.'),
      el('div', { class: 'mt-4 flex gap-2' },
        el('button', { type: 'button', class: BTN_SECONDARY + ' flex-1', onclick: () => cerrarModal() }, 'Cancelar'),
        el('button', { type: 'button', id: 'admin-regen', class: BTN_PRIMARY + ' flex-1', onclick: async () => {
          const r = await accion(async () => api(`/api/admin/botes/${b.id}/regenerar-enlace`, { method: 'POST' }));
          if (!r) return;
          const url = location.origin + '/?o=' + r.json.token_organizador;
          cerrarModal(true);
          abrirModal((p2) => {
            modalHeader(p2, 'Nuevo enlace de organizador', b.titulo);
            p2.append(
              el('p', { class: 'text-sm leading-relaxed text-stone-600' }, 'Cópialo y entrégalo a quien organice el bote. No se volverá a mostrar.'),
              el('code', { class: 'mt-3 block break-all rounded-xl bg-stone-100 px-3 py-2 text-[11px] text-stone-700' }, url),
              el('a', { class: BTN_SECONDARY + ' mt-3 w-full', href: url, target: '_blank', rel: 'noopener noreferrer' }, icon('eye', 'h-4 w-4'), 'Abrir enlace'),
              el('button', { type: 'button', class: BTN_PRIMARY + ' mt-2 w-full', onclick: () => copiar(url, 'Enlace copiado') }, icon('copy', 'h-4 w-4'), 'Copiar enlace'),
              el('button', { type: 'button', class: BTN_SECONDARY + ' mt-2 w-full', onclick: () => { cerrarModal(); cargarAdmin(); } }, 'Cerrar'),
            );
          });
        } }, 'Regenerar'),
      ),
    );
  });
}

function adminResetPin(b) {
  abrirModal((panel) => {
    modalHeader(panel, 'Resetear PIN de organizador', b.titulo);
    panel.append(
      el('p', { class: 'text-sm leading-relaxed text-stone-600' }, 'Se genera un PIN nuevo de 6 cifras y se desbloquea el acceso. El PIN anterior deja de funcionar.'),
      el('div', { class: 'mt-4 flex gap-2' },
        el('button', { type: 'button', class: BTN_SECONDARY + ' flex-1', onclick: () => cerrarModal() }, 'Cancelar'),
        el('button', { type: 'button', id: 'admin-pin', class: BTN_PRIMARY + ' flex-1', onclick: async () => {
          const r = await accion(async () => api(`/api/admin/botes/${b.id}/reset-pin`, { method: 'POST' }));
          if (!r) return;
          cerrarModal(true);
          abrirModal((p2) => {
            modalHeader(p2, 'PIN nuevo', b.titulo);
            p2.append(
              el('p', { class: 'text-sm leading-relaxed text-stone-600' }, 'Comunícalo solo a quien organice el bote. No se volverá a mostrar.'),
              el('div', { class: 'mt-3 rounded-2xl bg-stone-100 px-4 py-4 text-center text-3xl font-extrabold tracking-[0.3em] tabular-nums' }, r.json.pin),
              el('button', { type: 'button', class: BTN_PRIMARY + ' mt-3 w-full', onclick: () => copiar(r.json.pin, 'PIN copiado') }, icon('copy', 'h-4 w-4'), 'Copiar PIN'),
              el('button', { type: 'button', class: BTN_SECONDARY + ' mt-2 w-full', onclick: () => { cerrarModal(); cargarAdmin(); } }, 'Cerrar'),
            );
          });
        } }, 'Resetear PIN'),
      ),
    );
  });
}

function volverAdmin() {
  S.adminBoteId = null;
  try { sessionStorage.removeItem('bc_admin_org'); } catch { /* modo privado */ }
  S.org = null;
  S.view = 'admin';
  history.replaceState({}, '', '/admin');
  render();
  cargarAdmin();
}

async function salirAdmin() {
  try { await api('/api/admin/salir', { method: 'POST' }); } catch { /* nada */ }
  S.admin = null; S.adminBotes = null;
  irInicio();
}

// ------------------------------------------------------------------ arranque
function init() {
  window.addEventListener('offline', () => { S.networkError = true; document.getElementById('offline')?.classList.remove('hidden'); });
  window.addEventListener('online', () => { S.networkError = false; document.getElementById('offline')?.classList.add('hidden'); refrescar(); });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && (S.view === 'public' || S.view === 'org') && Date.now() - S.ultimaSync > 8000) refrescar();
  });
  window.addEventListener('focus', () => {
    if ((S.view === 'public' || S.view === 'org') && Date.now() - S.ultimaSync > 15000) refrescar();
  });
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && S.modalAbierto) cerrarModal(); });

  const params = new URLSearchParams(location.search);
  const b = params.get('b');
  const o = params.get('o');

  if (location.pathname === '/admin') {
    S.view = 'admin';
    render();
    cargarAdmin();
    return;
  }
  if (b) { abrirPublico(b); return; }
  if (o) {
    S.orgToken = o;
    S.view = 'pin';
    // si ya hay sesión válida en esta cookie, entra directo
    api('/api/org/bote').then((r) => {
      if (r.ok) {
        S.org = r.json; S.offset = Date.parse(r.json.ahora) - Date.now();
        S.view = 'org'; S.ultimaSync = Date.now();
        sessionStorage.setItem('bc_org', '1');
        history.replaceState({}, '', '/');
        render(); iniciarPolling();
      } else {
        S.cargando = false; render();
      }
    }).catch(() => { S.cargando = false; render(); });
    return;
  }
  if (sessionStorage.getItem('bc_org') === '1') {
    try {
      const aid = sessionStorage.getItem('bc_admin_org');
      if (aid) { S.adminBoteId = aid; S.admin = { ok: true }; }
    } catch { /* modo privado */ }
    S.view = 'org';
    render();
    cargarOrg().then(() => { if (S.view === 'org') iniciarPolling(); });
    return;
  }
  render();
}

init();
