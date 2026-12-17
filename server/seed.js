import { newToken, sha256, hashPin } from './db.js';

// Bote de demostración. Solo se siembra si la base está vacía.
export function seedDemo(db, { now = new Date() } = {}) {
  const n = db.prepare('SELECT COUNT(*) AS n FROM botes').get().n;
  if (n > 0) return null;

  const id = newToken();
  const tokenGrupo = newToken();
  const tokenOrg = newToken();
  const { hash, salt } = hashPin('123456');
  const t = (msAgo) => new Date(now.getTime() - msAgo).toISOString();
  const HORA = 3600 * 1000;
  const DIA = 24 * HORA;

  const plazo = new Date(now.getTime() + 3 * DIA + 14 * HORA).toISOString();
  db.prepare(
    `INSERT INTO botes (id, titulo, descripcion, cuota_centavos, plazo, bizum, enlace_pago, iban, metodos,
       token_grupo,
       token_grupo_hash, token_org_hash, pin_hash, pin_salt, creado_en, es_demo)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,1)`
  ).run(
    id,
    'Regalo Profe Laura - 3ºB',
    'Entre todos para el regalo de fin de curso de la profe Laura. Cada persona pone 15 € y lo organiza Carmen (delegada).',
    1500,
    plazo,
    '600 123 456',
    '',
    'ES00 0000 0000 0000 0000 0000',
    'bizum,efectivo,transferencia',
    tokenGrupo,
    sha256(tokenGrupo),
    sha256(tokenOrg),
    hash,
    salt,
    t(2 * DIA)
  );

  const audit = db.prepare(
    'INSERT INTO auditoria (bote_id, participante_id, accion, detalle, autor, creado_en) VALUES (?,?,?,?,?,?)'
  );
  audit.run(id, null, 'bote_creado', 'Bote de demostración', 'organizador', t(2 * DIA));

  const insert = db.prepare(
    `INSERT INTO participantes (id, bote_id, nombre, estado, metodo, nota, nota_publica, aviso_en,
       verificado_en, importe_centavos, aviso_fuera_plazo, editado_por_organizador, creado_en)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`
  );

  // nombre, estado, método, nota, pública, aviso (hace), verificado (hace), editado
  const padres = [
    ['Ana Ruiz', 'verificado', 'bizum', null, 0, 1.5 * DIA, 1.2 * DIA, 0],
    ['Luis Gómez', 'verificado', 'efectivo', 'Me lo dio en mano en la puerta del cole', 1, 1.4 * DIA, 1.1 * DIA, 1],
    ['Marta Serrano', 'verificado', 'bizum', 'Bizum del regalo', 1, 1.3 * DIA, 1.0 * DIA, 0],
    ['Javier Pérez', 'verificado', 'transferencia', 'Transferencia del Banco X, ref. 4471', 0, 1.25 * DIA, 0.9 * DIA, 0],
    ['Carmen López', 'en_revision', 'bizum', 'Lo mando esta tarde', 1, 0.3 * DIA, null, 0],
    ['Rocío Martín', 'en_revision', 'efectivo', 'Se lo dejo a la profe mañana', 0, 0.2 * DIA, null, 0],
    ['David Torres', 'pendiente', null, null, 0, null, null, 0],
    ['Elena Vidal', 'pendiente', null, null, 0, null, null, 0],
    ['Pablo Navarro', 'pendiente', null, null, 0, null, null, 0],
  ];

  padres.forEach(([nombre, estado, metodo, nota, pub, avisoAgo, verAgo, editado], i) => {
    const pid = newToken();
    const creado = t(2 * DIA - i * 60000);
    insert.run(
      pid, id, nombre, estado, metodo, nota, pub,
      avisoAgo != null ? t(avisoAgo) : null,
      verAgo != null ? t(verAgo) : null,
      estado !== 'pendiente' ? 1500 : null,
      0, editado, creado
    );
    audit.run(id, pid, 'participante_anadido', `Alta de ${nombre}`, 'organizador', creado);
    if (estado !== 'pendiente') {
      audit.run(id, pid, 'aviso_pago', `${nombre} avisa: ${metodo}`, 'participante', t(avisoAgo));
    }
    if (estado === 'verificado') {
      if (editado) {
        audit.run(id, pid, 'participante_editado', `${nombre}: estado pendiente→verificado, metodo`, 'organizador', t(verAgo));
      } else {
        audit.run(id, pid, 'pago_confirmado', `${nombre} verificado (${metodo})`, 'organizador', t(verAgo));
      }
    }
  });

  return {
    id,
    tokenGrupo,
    tokenOrg,
    urlGrupo: `/?b=${tokenGrupo}`,
    urlOrg: `/?o=${tokenOrg}`,
  };
}
