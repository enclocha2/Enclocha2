// 💳 Deudas: préstamos y lo que se debe (ej: el préstamo de la máquina granizadora).
// Cada deuda tiene su cuota mensual y sus abonos. El saldo, las cuotas pagadas y la fecha
// estimada de terminar se calculan solos. La cuota del mes se descuenta en el cierre de mes.
import { randomUUID } from 'node:crypto';
import { sesion } from './auth.js';
import { leerDeudas, guardarDeudas, guardarAdjunto, leerAdjunto, borrarAdjunto, metaAdjuntos } from './store.js';
import { esStiv } from '../../catalog.js';
import { hoy, sumarMeses } from '../../fechas.js';

const FECHA = /^\d{4}-\d{2}-\d{2}$/, MES = /^\d{4}-\d{2}$/;
const leer = (req) => (typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {});
const txt = (s, n) => String(s ?? '').trim().slice(0, n);
const plata = (v) => Math.round(Number(v) || 0);
const err = (m) => Object.assign(new Error(m), { status: 400 });
export const METODOS_ABONO = { transferencia: '📲 Transferencia', caja: '💵 Efectivo', otro: '👛 Otro' };
export const DE_ABONO = { ventas: '💰 Ventas', presupuesto: '💼 Presupuesto', ahorro: '🐷 Ahorro', otro: '👛 Otra plata' };
const claveAdj = (id) => `deuda-abono:${id}`;

// Estado de una deuda (al día de hoy y para un mes dado)
export function estadoDeuda(d, mes = hoy().slice(0, 7)) {
  const abonos = d.abonos || [];
  const abonado = (d.pagadoAntes || 0) + abonos.reduce((t, a) => t + a.valor, 0);
  const saldo = Math.max(0, d.monto - abonado);
  const delMes = abonos.filter((a) => a.fecha.startsWith(mes));
  const abonadoMes = delMes.reduce((t, a) => t + a.valor, 0);
  // lo que se debía al empezar el mes (para no pedir más cuota de lo que quedaba)
  const antesDelMes = (d.pagadoAntes || 0) + abonos.filter((a) => a.fecha < `${mes}-01`).reduce((t, a) => t + a.valor, 0);
  const saldoInicioMes = Math.max(0, d.monto - antesDelMes);
  const empezo = !d.inicio || d.inicio.slice(0, 7) <= mes;
  const cuotaMes = d.activa === false || !empezo ? 0 : Math.min(d.cuota || 0, saldoInicioMes);
  const faltaMes = Math.max(0, cuotaMes - abonadoMes);
  const cuotasPagadas = d.cuota ? Math.floor(abonado / d.cuota) : 0;
  const cuotasFaltan = d.cuota ? Math.ceil(saldo / d.cuota) : null;
  const H = hoy(), mesHoy = H.slice(0, 7);
  // fecha estimada de la última cuota: si la de este mes ya está, se cuenta desde el otro
  const termina = saldo <= 0 || !cuotasFaltan ? null : sumarMeses(`${mesHoy}-01`, (estadoMesHoy(d) ? 1 : 0) + cuotasFaltan - 1).slice(0, 7);
  const vencida = mes === mesHoy && faltaMes > 0 && Number(H.slice(8)) > (d.diaPago || 31);
  return { abonado, saldo, pagada: saldo <= 0, abonadoMes, cuotaMes, faltaMes, cuotasPagadas, cuotasFaltan, termina, vencida,
    pct: d.monto ? Math.min(100, Math.round((abonado / d.monto) * 100)) : 0, abonosMes: delMes.length };
}
const estadoMesHoy = (d) => {
  const mes = hoy().slice(0, 7);
  return (d.abonos || []).filter((a) => a.fecha.startsWith(mes)).reduce((t, a) => t + a.valor, 0) >= (d.cuota || Infinity);
};

function validarDeuda(b) {
  const nombre = txt(b.nombre, 80);
  if (!nombre) throw err('Escribe el nombre de la deuda');
  const monto = plata(b.monto), cuota = plata(b.cuota), pagadoAntes = plata(b.pagadoAntes);
  if (!(monto > 0)) throw err('Escribe cuánto se debe en total');
  if (cuota < 0 || cuota > monto) throw err('La cuota no puede ser mayor que la deuda');
  if (pagadoAntes < 0 || pagadoAntes > monto) throw err('Lo ya pagado no puede ser mayor que la deuda');
  const inicio = FECHA.test(b.inicio || '') ? b.inicio : hoy();
  return { nombre, acreedor: txt(b.acreedor, 80), monto, cuota, pagadoAntes, inicio,
    diaPago: Math.min(Math.max(Math.round(Number(b.diaPago) || 1), 1), 31),
    cuotas: Math.max(0, Math.round(Number(b.cuotas) || 0)) || null, nota: txt(b.nota, 200), activa: b.activa !== false };
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const yo = await sesion(req);
  if (!yo) return res.status(401).json({ error: 'Inicia sesión' });
  if (!yo.puede('gastos', 'presupuesto', 'reportes')) return res.status(403).json({ error: 'No tienes permiso para ver las deudas' });
  const stiv = esStiv(yo.usuario);
  const q = req.query || Object.fromEntries(new URL(req.url, 'http://x').searchParams);
  try {
    // ---- comprobante de un abono ----
    if (q.adj) {
      const id = txt(q.id || leer(req).id, 64);
      const l = await leerDeudas(), ab = l.flatMap((d) => d.abonos || []).find((a) => a.id === id);
      if (!ab) return res.status(404).json({ error: 'No se encontró ese abono' });
      if (req.method === 'GET') { const a = await leerAdjunto(claveAdj(id)); return a ? res.status(200).json(a) : res.status(404).json({ error: 'Este abono no tiene comprobante' }); }
      if (!yo.puede('gastos')) return res.status(403).json({ error: 'No tienes permiso' });
      if (!stiv && ab.por !== yo.usuario) return res.status(403).json({ error: 'Solo Stiv o quien lo registró puede cambiar el comprobante' });
      if (req.method === 'DELETE') { await borrarAdjunto(claveAdj(id)); return res.status(200).json({ ok: true }); }
      const b = leer(req);
      if (typeof b.data !== 'string' || !/^data:(image\/(jpeg|png|webp)|application\/pdf);base64,/.test(b.data)) throw err('El archivo debe ser una foto (JPG/PNG) o un PDF');
      if (b.data.length > 950 * 1024) throw err('El archivo es muy pesado (máx. ~700 KB)');
      return res.status(200).json({ adjunto: await guardarAdjunto(claveAdj(id), { data: b.data, nombre: txt(b.nombre, 80) || 'comprobante', tipo: b.data.slice(5, b.data.indexOf(';')), subidoPor: yo.usuario }) });
    }

    if (req.method === 'GET') {
      const mes = MES.test(q.mes || '') ? q.mes : hoy().slice(0, 7);
      const l = await leerDeudas();
      const adj = await metaAdjuntos(l.flatMap((d) => (d.abonos || []).map((a) => claveAdj(a.id))));
      return res.status(200).json({
        mes, stiv, puedeAbonar: yo.puede('gastos'), metodos: METODOS_ABONO, de: DE_ABONO,
        deudas: l.map((d) => ({ ...d, abonos: (d.abonos || []).map((a) => ({ ...a, comprobante: !!adj[claveAdj(a.id)] })).sort((a, b) => b.fecha.localeCompare(a.fecha) || b.creado - a.creado), estado: estadoDeuda(d, mes) })),
      });
    }

    const b = leer(req), l = await leerDeudas();
    // Abonar (quien tenga permiso de gastos fijos)
    if (req.method === 'POST' && q.abono) {
      if (!yo.puede('gastos')) return res.status(403).json({ error: 'No tienes permiso para registrar abonos' });
      const d = l.find((x) => x.id === b.deudaId);
      if (!d) return res.status(404).json({ error: 'No se encontró la deuda' });
      const valor = plata(b.valor), { saldo } = estadoDeuda(d);
      if (!(valor > 0)) throw err('Escribe el valor del abono');
      if (valor > saldo) throw err(`El abono es mayor que lo que se debe ($${saldo.toLocaleString('es-CO')})`);
      if (!FECHA.test(b.fecha || '')) throw err('Fecha inválida');
      const abono = { id: randomUUID(), fecha: b.fecha, valor, metodo: METODOS_ABONO[b.metodo] ? b.metodo : 'transferencia',
        de: DE_ABONO[b.de] ? b.de : 'ventas', nota: txt(b.nota, 160), por: yo.usuario, creado: Date.now() };
      d.abonos = [...(d.abonos || []), abono];
      await guardarDeudas(l);
      return res.status(201).json({ abono, estado: estadoDeuda(d) });
    }
    // Desde aquí: solo Stiv (crear, editar, borrar deudas y abonos)
    if (!stiv) return res.status(403).json({ error: 'Solo Stiv puede crear, corregir o borrar deudas y abonos' });
    if (req.method === 'POST') {
      const d = { id: randomUUID(), ...validarDeuda(b), abonos: [], por: yo.usuario, creado: Date.now() };
      await guardarDeudas([...l, d]);
      return res.status(201).json({ deuda: d });
    }
    if (req.method === 'PUT') {
      const i = l.findIndex((x) => x.id === b.id);
      if (i < 0) return res.status(404).json({ error: 'No se encontró la deuda' });
      const datos = validarDeuda(b);
      const abonado = datos.pagadoAntes + (l[i].abonos || []).reduce((t, a) => t + a.valor, 0);
      if (abonado > datos.monto) throw err(`Ya se han abonado $${abonado.toLocaleString('es-CO')}: la deuda no puede quedar menor que eso`);
      l[i] = { ...l[i], ...datos, editadoPor: yo.usuario, editado: Date.now() };
      await guardarDeudas(l);
      return res.status(200).json({ deuda: l[i] });
    }
    if (req.method === 'DELETE') {
      if (q.abono) {
        const d = l.find((x) => (x.abonos || []).some((a) => a.id === q.abono));
        if (!d) return res.status(404).json({ error: 'No se encontró el abono' });
        d.abonos = d.abonos.filter((a) => a.id !== q.abono);
        await guardarDeudas(l); await borrarAdjunto(claveAdj(q.abono));
        return res.status(200).json({ ok: true });
      }
      const d = l.find((x) => x.id === q.id);
      if (!d) return res.status(404).json({ error: 'No se encontró la deuda' });
      await guardarDeudas(l.filter((x) => x.id !== q.id));
      for (const a of d.abonos || []) await borrarAdjunto(claveAdj(a.id));
      return res.status(200).json({ ok: true });
    }
    res.setHeader('Allow', 'GET, POST, PUT, DELETE');
    return res.status(405).json({ error: 'Método no permitido' });
  } catch (e) {
    if (e.status === 400 || e instanceof SyntaxError) return res.status(400).json({ error: e.message });
    console.error(e);
    return res.status(500).json({ error: 'Error del servidor' });
  }
}
