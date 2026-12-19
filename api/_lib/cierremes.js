// 📅 Cierre de mes: ventas − compras − gastos del cajón − gastos fijos − cuotas de deudas = lo que quedó.
// Los gastos fijos y las cuotas se descuentan COMPLETOS aunque no se hayan registrado como pagados
// (lo que falte sale como "pendiente"), para que la utilidad no se vea más grande de lo que es.
// Stiv cierra el mes: queda guardada la foto de los números, quién cerró, cuándo y la observación.
import { sesion } from './auth.js';
import { leerResumen, comprasEntre, leerGastosFijos, leerPagosFijos, listarCierres, leerDeudas, leerCierresMes, guardarCierresMes, leerAhorroMovs, leerCambios } from './store.js';
import { estadoDeuda } from './deudas.js';
import { esStiv, CATEGORIAS_FIJO, PERIODOS_FIJO, CATEGORIAS_COMPRA, efectivoCompra, transferCompra, origenDe } from '../../catalog.js';
import { hoy, finMes, diasEntre, horarioDe } from '../../fechas.js';

const MES = /^\d{4}-\d{2}$/;
const sumarMesesM = (mes, n) => { const [a, m] = mes.split('-').map(Number), t = a * 12 + (m - 1) + n; return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}`; };
const leer = (req) => (typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {});

export async function calcularMes(mes) {
  const desde = `${mes}-01`, hasta = finMes(desde), H = hoy();
  const [resumen, compras, fijos, pagos, cierres, deudas, ahorroMovs, cambios] = await Promise.all([
    leerResumen(), comprasEntre(desde, hasta), leerGastosFijos(), leerPagosFijos(mes), listarCierres(70), leerDeudas(), leerAhorroMovs(), leerCambios(),
  ]);
  // Ventas (por jornada)
  const dias = Object.entries(resumen).filter(([d]) => d.startsWith(mes));
  const sum = (k) => dias.reduce((t, [, v]) => t + (v[k] || 0), 0);
  const ventas = { total: sum('total'), efectivo: sum('efectivo'), transferencia: sum('transferencia'), n: sum('n'), jornadas: dias.filter(([, v]) => (v.total || 0) > 0).length };
  // Compras (por categoría)
  const porCat = {};
  for (const c of compras) porCat[c.categoria || 'otros'] = (porCat[c.categoria || 'otros'] || 0) + c.valor;
  const catNom = Object.fromEntries((CATEGORIAS_COMPRA || []).map((c) => [c.id, `${c.icono || ''} ${c.nombre}`.trim()]));
  const comprasR = { total: compras.reduce((t, c) => t + c.valor, 0), n: compras.length,
    porCategoria: Object.entries(porCat).map(([id, total]) => ({ id, nombre: catNom[id] || id, total })).sort((a, b) => b.total - a.total) };
  // Gastos anotados en los cierres de caja diarios
  const cierresMes = cierres.filter((c) => c.jornada.startsWith(mes));
  const caja = { total: cierresMes.reduce((t, c) => t + (c.totalGastos || 0), 0), n: cierresMes.reduce((t, c) => t + (c.gastos?.length || 0), 0) };
  // Gastos fijos: se descuenta lo que toca pagar en el mes (o lo pagado, si fue más)
  const ico = Object.fromEntries(CATEGORIAS_FIJO.map((c) => [c.id, c.icono])), veces = Object.fromEntries(PERIODOS_FIJO.map((p) => [p.id, p.veces]));
  const filasFijos = fijos.filter((g) => g.activo !== false).map((g) => {
    const esperado = g.valor * (veces[g.periodo] || 1), pagado = pagos.filter((p) => p.gastoId === g.id).reduce((t, p) => t + p.valor, 0);
    return { id: g.id, nombre: g.nombre, icono: ico[g.categoria] || '📌', esperado, pagado, descuenta: Math.max(esperado, pagado), falta: Math.max(0, esperado - pagado) };
  });
  for (const p of pagos) if (!filasFijos.some((f) => f.id === p.gastoId)) { // pagos de gastos que ya no están activos
    let f = filasFijos.find((x) => x.id === p.gastoId);
    if (!f) filasFijos.push(f = { id: p.gastoId, nombre: p.nombre, icono: ico[p.categoria] || '📌', esperado: 0, pagado: 0, descuenta: 0, falta: 0 });
    f.pagado += p.valor; f.descuenta += p.valor;
  }
  const fijosR = { total: filasFijos.reduce((t, f) => t + f.descuenta, 0), pagado: filasFijos.reduce((t, f) => t + f.pagado, 0), falta: filasFijos.reduce((t, f) => t + f.falta, 0), lista: filasFijos };
  // Deudas: la cuota del mes (o lo abonado, si fue más)
  const filasDeudas = deudas.map((d) => {
    const e = estadoDeuda(d, mes);
    return { id: d.id, nombre: d.nombre, acreedor: d.acreedor || '', cuota: e.cuotaMes, abonado: e.abonadoMes, descuenta: Math.max(e.cuotaMes, e.abonadoMes), falta: e.faltaMes, saldo: e.saldo };
  }).filter((f) => f.descuenta > 0);
  const deudasR = { total: filasDeudas.reduce((t, f) => t + f.descuenta, 0), pagado: filasDeudas.reduce((t, f) => t + f.abonado, 0), falta: filasDeudas.reduce((t, f) => t + f.falta, 0), lista: filasDeudas };
  // Jornadas del mes que ya pasaron y no tienen cierre de caja
  const sinCierre = diasEntre(desde, hasta < H ? hasta : H).filter((d) => d < H && horarioDe(d) && (resumen[d]?.total || 0) > 0 && !cierresMes.some((c) => c.jornada === d));
  const antesDeFijos = ventas.total - comprasR.total - caja.total;
  const utilidad = antesDeFijos - fijosR.total - deudasR.total;

  // 💵📲 ¿CUÁNTO DEBE HABER? Movimientos de plata del mes, separados en efectivo y transferencia.
  // Solo lo que de verdad se pagó (lo pendiente sale aparte). Lo pagado con el ahorro o del bolsillo no sale de la plata del negocio.
  const enMes = (f) => f >= desde && f <= hasta;
  const delNegocio = compras.filter((c) => origenDe(c) !== 'ahorro');
  const abonosMes = deudas.flatMap((d) => (d.abonos || []).filter((a) => enMes(a.fecha) && a.de !== 'ahorro').map((a) => ({ ...a, deuda: d.nombre })));
  const pagFijo = (m) => pagos.filter((p) => p.metodo === m).reduce((t, p) => t + p.valor, 0);
  const abono = (m) => abonosMes.filter((a) => a.metodo === m).reduce((t, a) => t + a.valor, 0);
  const alAhorro = ahorroMovs.filter((m) => m.tipo === 'entra' && enMes(m.fecha));
  const camb = cambios.filter((c) => enMes(c.fecha) && !c.anulado && (c.de || 'ventas') === 'ventas');
  const cb = (t) => camb.filter((c) => c.tipo === t).reduce((a, c) => a + c.valor, 0);
  const fila = (id, nombre, ef, tr, signo, hint = '') => ({ id, nombre, efectivo: ef, transferencia: tr, signo, hint });
  const movs = [
    fila('ventas', '💰 Ventas', ventas.efectivo, ventas.transferencia, 1, `${ventas.n} ventas`),
    fila('compras', '🛒 Compras pagadas', delNegocio.reduce((t, c) => t + efectivoCompra(c), 0), delNegocio.reduce((t, c) => t + transferCompra(c), 0), -1,
      compras.length - delNegocio.length ? 'sin las pagadas con el ahorro' : ''),
    fila('caja', '🧾 Gastos del cajón (cierres diarios)', caja.total, 0, -1),
    fila('fijos', '🏦 Gastos fijos pagados', pagFijo('caja'), pagFijo('transferencia'), -1),
    fila('deudas', '💳 Abonos a deudas', abono('caja'), abono('transferencia'), -1),
    fila('cambios', '💱 Efectivo ⇄ transferencia', cb('tr_a_ef') - cb('ef_a_tr'), cb('ef_a_tr') - cb('tr_a_ef'), 1, 'lo que se pasó de un lado al otro'),
    fila('ahorro', '🐷 Pasado al ahorro', alAhorro.filter((m) => m.desde === 'cajon' || m.desde === 'ventas').reduce((t, m) => t + m.valor, 0),
      alAhorro.filter((m) => m.desde === 'transferencia').reduce((t, m) => t + m.valor, 0), -1, 'sigue siendo tuya, pero está guardada aparte'),
  ].filter((f) => f.id === 'ventas' || f.efectivo || f.transferencia);
  const neto = (k) => movs.reduce((t, f) => t + f.signo * f[k], 0);
  const plata = { movs, efectivo: neto('efectivo'), transferencia: neto('transferencia'),
    pendiente: fijosR.falta + deudasR.falta, pendienteFijos: fijosR.falta, pendienteDeudas: deudasR.falta };
  plata.total = plata.efectivo + plata.transferencia;

  return { mes, enCurso: mes >= H.slice(0, 7), ventas, compras: comprasR, caja, fijos: fijosR, deudas: deudasR, sinCierre, plata,
    saldoDeudas: deudas.reduce((t, d) => t + estadoDeuda(d).saldo, 0),
    antesDeFijos, utilidad, margen: ventas.total ? Math.round((utilidad / ventas.total) * 100) : 0 };
}

const resumenDe = (c) => ({ ventas: c.ventas.total, compras: c.compras.total, caja: c.caja.total, fijos: c.fijos.total, deudas: c.deudas.total, utilidad: c.utilidad });

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const yo = await sesion(req);
  if (!yo) return res.status(401).json({ error: 'Inicia sesión' });
  if (!yo.puede('reportes')) return res.status(403).json({ error: 'No tienes permiso para ver el cierre de mes' });
  const q = req.query || Object.fromEntries(new URL(req.url, 'http://x').searchParams);
  const stiv = esStiv(yo.usuario);
  try {
    if (req.method === 'GET') {
      const mes = MES.test(q.mes || '') ? q.mes : hoy().slice(0, 7);
      const [calc, todos] = await Promise.all([calcularMes(mes), leerCierresMes()]);
      const cierre = todos[mes] || null;
      const ant = todos[`${sumarMesesM(mes, -1)}`];
      const sugerido = ant ? { efectivo: ant.real?.efectivo ?? ant.debeHaber?.efectivo ?? 0, transferencia: ant.real?.transferencia ?? ant.debeHaber?.transferencia ?? 0, de: ant.mes } : null;
      const r = resumenDe(calc);
      const cambio = cierre ? Object.keys(r).filter((k) => r[k] !== cierre.resumen[k]) : [];
      const historial = Object.values(todos).sort((a, b) => b.mes.localeCompare(a.mes)).map((c) => ({ mes: c.mes, resumen: c.resumen, debeHaber: c.debeHaber, real: c.real, diferencia: c.diferencia, notas: c.notas, cerradoPor: c.cerradoPor, cerradoEn: c.cerradoEn }));
      return res.status(200).json({ calc, cierre, cambio, historial, stiv, sugerido });
    }
    if (!stiv) return res.status(403).json({ error: 'Solo Stiv puede cerrar o reabrir el mes' });
    const b = leer(req);
    if (!MES.test(b.mes || '')) return res.status(400).json({ error: 'Mes inválido' });
    if (b.mes > hoy().slice(0, 7)) return res.status(400).json({ error: 'Ese mes todavía no ha empezado' });
    const todos = await leerCierresMes();
    if (req.method === 'PUT') { // cerrar (o volver a cerrar con los números de ahora)
      const calc = await calcularMes(b.mes), antes = todos[b.mes];
      const n = (v) => (v === '' || v === null || v === undefined || !Number.isFinite(Number(v)) ? null : Math.round(Number(v)));
      const inicial = { efectivo: n(b.inicial?.efectivo) ?? 0, transferencia: n(b.inicial?.transferencia) ?? 0 };
      const debeHaber = { efectivo: inicial.efectivo + calc.plata.efectivo, transferencia: inicial.transferencia + calc.plata.transferencia };
      const real = n(b.real?.efectivo) === null && n(b.real?.transferencia) === null ? null : { efectivo: n(b.real?.efectivo) ?? 0, transferencia: n(b.real?.transferencia) ?? 0 };
      todos[b.mes] = { mes: b.mes, resumen: resumenDe(calc), detalle: calc, inicial, debeHaber, real,
        diferencia: real ? { efectivo: real.efectivo - debeHaber.efectivo, transferencia: real.transferencia - debeHaber.transferencia } : null,
        notas: String(b.notas ?? '').trim().slice(0, 1000),
        cerradoPor: yo.usuario, cerradoEn: Date.now(),
        anteriores: antes ? [...(antes.anteriores || []), { resumen: antes.resumen, cerradoPor: antes.cerradoPor, cerradoEn: antes.cerradoEn }].slice(-10) : [] };
      await guardarCierresMes(todos);
      return res.status(200).json({ cierre: todos[b.mes] });
    }
    if (req.method === 'DELETE') { delete todos[b.mes]; await guardarCierresMes(todos); return res.status(200).json({ ok: true }); }
    res.setHeader('Allow', 'GET, PUT, DELETE');
    return res.status(405).json({ error: 'Método no permitido' });
  } catch (e) {
    if (e instanceof SyntaxError) return res.status(400).json({ error: 'Datos inválidos' });
    console.error(e);
    return res.status(500).json({ error: 'Error del servidor' });
  }
}
