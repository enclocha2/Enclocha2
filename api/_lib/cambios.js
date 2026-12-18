// Cambios de plata: cuando pasas plata de EFECTIVO a TRANSFERENCIA o de TRANSFERENCIA a EFECTIVO.
// Cada cambio queda registrado (quién, cuándo, cuánto, por qué, a qué cuenta, comprobante) y se tiene en cuenta en el cierre de caja:
//   💵→📲 efectivo a transferencia: sale efectivo del cajón y entra a la cuenta
//   📲→💵 transferencia a efectivo: entra efectivo al cajón y sale de la cuenta
// Nada se borra: si algo quedó mal, Stiv lo corrige (queda el historial) o lo anula (queda tachado con el motivo).
import { randomUUID } from 'node:crypto';
import { leerCambios, guardarCambios, guardarAdjunto, leerAdjunto, borrarAdjunto, metaAdjuntos } from './store.js';
import { esStiv } from '../../catalog.js';

const FECHA = /^\d{4}-\d{2}-\d{2}$/;
const leer = (req) => (typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {});
const txt = (s, n) => String(s ?? '').trim().slice(0, n);
export const TIPOS_CAMBIO = { ef_a_tr: '💵 → 📲 Efectivo a transferencia', tr_a_ef: '📲 → 💵 Transferencia a efectivo' };
export const MOTIVOS_CAMBIO = {
  ef_a_tr: ['Consigné el efectivo en la cuenta', 'Un cliente me dio efectivo y le transferí', 'Pagué algo por transferencia con plata del cajón'],
  tr_a_ef: ['Saqué plata de la cuenta (cajero / corresponsal)', 'Un cliente me transfirió y le di efectivo', 'Faltaba sencillo / base para el cajón'],
};
export const CUENTAS_CAMBIO = ['Nequi', 'Bancolombia', 'Daviplata', 'Bre-B'];
// ¿De qué plata es? (los registros viejos sin "de" son de ventas y cuentan en el cierre)
export const DE_CAMBIO = { ventas: '💰 Ventas', presupuesto: '💼 Presupuesto', ahorro: '🐷 Ahorro', otro: '👛 Otra plata' };
const cuentaEnCierre = (c) => c.enCierre !== false;
const claveAdj = (id) => `cambio:${id}`;

// Totales de una jornada para el cierre de caja (los anulados no cuentan)
export async function cambiosDeJornada(jornada) {
  const l = (await leerCambios()).filter((c) => c.fecha === jornada && !c.anulado && cuentaEnCierre(c));
  const aTransferencia = l.filter((c) => c.tipo === 'ef_a_tr').reduce((t, c) => t + c.valor, 0);
  const aEfectivo = l.filter((c) => c.tipo === 'tr_a_ef').reduce((t, c) => t + c.valor, 0);
  return { n: l.length, aTransferencia, aEfectivo, lista: l.map((c) => ({ id: c.id, tipo: c.tipo, de: c.de || 'ventas', valor: c.valor, motivo: c.motivo, cuenta: c.cuenta, por: c.por })) };
}

function validar(b) {
  const tipo = b.tipo === 'tr_a_ef' ? 'tr_a_ef' : b.tipo === 'ef_a_tr' ? 'ef_a_tr' : null;
  if (!tipo) throw new Error('Escoge hacia dónde pasó la plata');
  const valor = Math.round(Number(b.valor) || 0);
  if (!(valor > 0) || valor > 1_000_000_000) throw new Error('Escribe un valor válido');
  if (!FECHA.test(b.fecha || '')) throw new Error('Fecha inválida');
  const motivo = txt(b.motivo, 100);
  if (!motivo) throw new Error('Escribe el motivo del cambio');
  const de = DE_CAMBIO[b.de] ? b.de : 'ventas';
  return { tipo, de, enCierre: b.enCierre === undefined ? de === 'ventas' : !!b.enCierre, valor, fecha: b.fecha, motivo, cuenta: txt(b.cuenta, 40), nota: txt(b.nota, 200) };
}
const CAMPOS = ['tipo', 'de', 'enCierre', 'valor', 'fecha', 'motivo', 'cuenta', 'nota'];

export default async function cambios(req, res, yo) {
  const q = req.query || Object.fromEntries(new URL(req.url, 'http://x').searchParams);
  const stiv = esStiv(yo.usuario);
  try {
    // ---- comprobante (foto o PDF) de un cambio ----
    if (q.adj) {
      const id = txt(q.id || leer(req).id, 64);
      const l = await leerCambios(), c = l.find((x) => x.id === id);
      if (!c) return res.status(404).json({ error: 'No se encontró ese cambio' });
      if (req.method === 'GET') { const a = await leerAdjunto(claveAdj(id)); return a ? res.status(200).json(a) : res.status(404).json({ error: 'Este cambio no tiene comprobante' }); }
      if (!stiv && c.por !== yo.usuario) return res.status(403).json({ error: 'Solo Stiv o quien lo registró puede cambiar el comprobante' });
      if (req.method === 'DELETE') { await borrarAdjunto(claveAdj(id)); return res.status(200).json({ ok: true }); }
      if (req.method === 'PUT') {
        const b = leer(req);
        if (typeof b.data !== 'string' || !/^data:(image\/(jpeg|png|webp)|application\/pdf);base64,/.test(b.data)) return res.status(400).json({ error: 'El archivo debe ser una foto (JPG/PNG) o un PDF' });
        if (b.data.length > 950 * 1024) return res.status(400).json({ error: 'El archivo es muy pesado (máx. ~700 KB)' });
        return res.status(200).json({ adjunto: await guardarAdjunto(claveAdj(id), { data: b.data, nombre: txt(b.nombre, 80) || 'comprobante', tipo: b.data.slice(5, b.data.indexOf(';')), subidoPor: yo.usuario }) });
      }
    }

    if (req.method === 'GET') {
      const desde = FECHA.test(q.desde || '') ? q.desde : '0000-00-00', hasta = FECHA.test(q.hasta || '') ? q.hasta : '9999-12-31';
      const lista = (await leerCambios()).filter((c) => c.fecha >= desde && c.fecha <= hasta)
        .sort((a, b) => b.fecha.localeCompare(a.fecha) || b.creado - a.creado);
      const adjuntos = await metaAdjuntos(lista.map((c) => claveAdj(c.id)));
      return res.status(200).json({ cambios: lista.map((c) => ({ ...c, comprobante: !!adjuntos[claveAdj(c.id)] })), tipos: TIPOS_CAMBIO, de: DE_CAMBIO, motivos: MOTIVOS_CAMBIO, cuentas: CUENTAS_CAMBIO, stiv, yo: yo.usuario });
    }

    const b = leer(req);
    if (req.method === 'POST') {
      const datos = validar(b);
      const c = { id: randomUUID(), ...datos, por: yo.usuario, creado: Date.now(), cambios: [] };
      await guardarCambios([...(await leerCambios()), c]);
      return res.status(201).json({ cambio: c });
    }

    // Corregir: solo Stiv. Queda el historial de qué se cambió, antes y después.
    if (req.method === 'PUT') {
      if (!stiv) return res.status(403).json({ error: 'Solo Stiv puede corregir los cambios de plata' });
      const l = await leerCambios(), i = l.findIndex((x) => x.id === b.id);
      if (i < 0) return res.status(404).json({ error: 'No se encontró ese cambio' });
      if (l[i].anulado) return res.status(400).json({ error: 'Este cambio está anulado' });
      const datos = validar(b), antes = {}, despues = {};
      const viejo = { de: 'ventas', enCierre: true, ...l[i] }; // registros viejos
      for (const k of CAMPOS) if (viejo[k] !== datos[k]) { antes[k] = viejo[k] ?? ''; despues[k] = datos[k]; }
      if (!Object.keys(despues).length) return res.status(200).json({ cambio: l[i] });
      l[i] = { ...l[i], ...datos, cambios: [...(l[i].cambios || []), { por: yo.usuario, en: Date.now(), antes, despues }] };
      await guardarCambios(l);
      return res.status(200).json({ cambio: l[i] });
    }

    // Anular (no se borra): solo Stiv, con motivo. Se puede reactivar.
    if (req.method === 'PATCH') {
      if (!stiv) return res.status(403).json({ error: 'Solo Stiv puede anular los cambios de plata' });
      const l = await leerCambios(), i = l.findIndex((x) => x.id === b.id);
      if (i < 0) return res.status(404).json({ error: 'No se encontró ese cambio' });
      if (b.anular) {
        const motivo = txt(b.motivo, 120);
        if (!motivo) return res.status(400).json({ error: 'Escribe por qué lo anulas' });
        l[i] = { ...l[i], anulado: { por: yo.usuario, en: Date.now(), motivo } };
      } else {
        const { anulado, ...resto } = l[i];
        if (!anulado) return res.status(200).json({ cambio: l[i] });
        l[i] = { ...resto, cambios: [...(l[i].cambios || []), { por: yo.usuario, en: Date.now(), reactivado: true, antes: { anulado: anulado.motivo } }] };
      }
      await guardarCambios(l);
      return res.status(200).json({ cambio: l[i] });
    }

    res.setHeader('Allow', 'GET, POST, PUT, PATCH');
    return res.status(405).json({ error: 'Método no permitido' });
  } catch (e) {
    if (e instanceof SyntaxError || /^(Escoge|Escribe|Fecha)/.test(e.message)) return res.status(400).json({ error: e.message });
    console.error(e);
    return res.status(500).json({ error: 'Error del servidor' });
  }
}
