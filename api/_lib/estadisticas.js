import { efectivoCompra, transferCompra } from '../../catalog.js';
// Estadísticas mensuales: ventas vs gastos de los últimos meses + detalle del mes escogido.
import { sesion } from './auth.js';
import { leerHistorico, guardarHistorico, leerResumen, comprasEntre, pagosFijosAnio, listarCierres, ventasEntre, migrarVentas, recalcularResumenJornadas, leerPagosFijos, enSede, sedeActual } from './store.js';
import { sedesCache } from './sede.js';

// Totales del mes en cada sede (para compararlas). Solo para quien no está fijo en una sede.
async function compararSedes(mes) {
  const sedes = (await sedesCache()).filter((s) => s.activa !== false);
  if (sedes.length < 2) return null;
  const desde = `${mes}-01`, hasta = finMes(desde);
  return Promise.all(sedes.map((s) => enSede(s.id, async () => {
    const [resumen, compras, pagos, cierres] = await Promise.all([leerResumen(), comprasEntre(desde, hasta), leerPagosFijos(mes), listarCierres(40)]);
    const dias = Object.entries(resumen).filter(([d]) => d.startsWith(mes));
    const ventas = dias.reduce((t, [, v]) => t + (v.total || 0), 0), n = dias.reduce((t, [, v]) => t + (v.n || 0), 0);
    const c = compras.reduce((t, x) => t + x.valor, 0), fijos = pagos.reduce((t, x) => t + x.valor, 0);
    const caja = cierres.filter((x) => x.jornada.startsWith(mes)).reduce((t, x) => t + (x.totalGastos || 0), 0);
    return { id: s.id, nombre: s.nombre, ventas, n, compras: c, fijos, caja, gastos: c + fijos + caja, utilidad: ventas - c - fijos - caja,
      jornadas: dias.filter(([, v]) => (v.total || 0) > 0).length };
  })));
}
import { finMes, sumarMeses, inicioJornada, finJornada, jornadaDe, horaJornada, diaSemana, diasEntre, horarioDe, hoy } from '../../fechas.js';

const MES = /^\d{4}-\d{2}$/;

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const yo = await sesion(req);
  if (!yo) return res.status(401).json({ error: 'Inicia sesión' });
  if (!yo.puede('reportes')) return res.status(403).json({ error: 'No tienes permiso para ver reportes' });
  const q = req.query || Object.fromEntries(new URL(req.url, 'http://x').searchParams);

  // Meses anteriores escritos a mano
  if (q.r2 === 'historico') {
    if (req.method === 'GET') return res.status(200).json({ historico: await leerHistorico() });
    if (!yo.puede('reportes')) return res.status(403).json({ error: 'No tienes permiso' });
    const b = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
    if (!MES.test(b.mes || '')) return res.status(400).json({ error: 'Mes inválido' });
    if (b.mes >= hoy().slice(0, 7)) return res.status(400).json({ error: 'Solo meses anteriores al actual' });
    const h = await leerHistorico();
    if (req.method === 'DELETE') delete h[b.mes];
    else {
      const n = (v) => Math.max(0, Math.round(Number(v) || 0));
      const d = { ventasEf: n(b.ventasEf), ventasTr: n(b.ventasTr), comprasEf: n(b.comprasEf), comprasTr: n(b.comprasTr) };
      // También se puede escribir solo el TOTAL del mes (sin separar efectivo/transferencia): lo que no se separe queda en "Sin"
      for (const k of ['ventas', 'compras']) {
        const tot = n(b[k + 'Total']), sep = d[k + 'Ef'] + d[k + 'Tr'];
        if (tot && tot < sep) return res.status(400).json({ error: `El total de ${k} es menor que efectivo + transferencia` });
        d[k + 'Sin'] = tot ? tot - sep : 0;
      }
      if (!d.ventasEf && !d.ventasTr && !d.ventasSin && !d.comprasEf && !d.comprasTr && !d.comprasSin) return res.status(400).json({ error: 'Escribe al menos un valor' });
      h[b.mes] = d;
    }
    return res.status(200).json({ historico: await guardarHistorico(h) });
  }
  if (!MES.test(q.mes || '')) return res.status(400).json({ error: 'Mes inválido' });

  try {
    await migrarVentas(); await recalcularResumenJornadas();
    const n = Math.min(Math.max(Number(q.meses) || 12, 3), 24);
    const meses = Array.from({ length: n }, (_, i) => sumarMeses(`${q.mes}-01`, i - n + 1).slice(0, 7));
    const desde = `${meses[0]}-01`, hasta = finMes(`${q.mes}-01`);
    const anios = [...new Set(meses.map((m) => m.slice(0, 4)))];

    const [resumen, compras, pagosPorAnio, cierres, historico] = await Promise.all([
      leerResumen(), comprasEntre(desde, hasta), Promise.all(anios.map(pagosFijosAnio)), listarCierres(800), leerHistorico(),
    ]);
    const pagosPorMes = Object.assign({}, ...pagosPorAnio);
    const hoyJ = hoy();
    // Si el mes escogido es el actual, para comparar justo se corta el mes anterior en el mismo día
    const corte = q.mes === hoyJ.slice(0, 7) ? Number(hoyJ.slice(8, 10)) : null;

    // ---------- Totales por mes ----------
    const porMes = meses.map((mes) => {
      const dias = Object.entries(resumen).filter(([d]) => d.startsWith(mes));
      const ventas = dias.reduce((s, [, v]) => s + (v.total || 0), 0);
      const c = compras.filter((x) => x.fecha.startsWith(mes));
      const comprasT = c.reduce((s, x) => s + x.valor, 0);
      const fijos = (pagosPorMes[mes] || []).reduce((s, p) => s + p.valor, 0);
      const caja = cierres.filter((x) => x.jornada.startsWith(mes)).reduce((s, x) => s + (x.totalGastos || 0), 0);
      const gastos = comprasT + fijos + caja;
      const programadas = diasEntre(`${mes}-01`, finMes(`${mes}-01`)).filter((d) => horarioDe(d));
      const porCat = {};
      for (const x of c) porCat[x.categoria] = (porCat[x.categoria] || 0) + x.valor;
      // totales hasta el día "corte" (para comparar contra un mes en curso)
      const hastaDia = (f) => !corte || Number(f.slice(8, 10)) <= corte;
      const diasC = dias.filter(([d]) => hastaDia(d));
      const gastosC = c.filter((x) => hastaDia(x.fecha)).reduce((s, x) => s + x.valor, 0)
        + (pagosPorMes[mes] || []).filter((p) => hastaDia(p.fecha)).reduce((s, p) => s + p.valor, 0)
        + cierres.filter((x) => x.jornada.startsWith(mes) && hastaDia(x.jornada)).reduce((s, x) => s + (x.totalGastos || 0), 0);
      const alDia = corte ? {
        ventas: diasC.reduce((s, [, v]) => s + (v.total || 0), 0), gastos: gastosC,
        compras: c.filter((x) => hastaDia(x.fecha)).reduce((s, x) => s + x.valor, 0),
        n: diasC.reduce((s, [, v]) => s + (v.n || 0), 0), jornadas: diasC.filter(([, v]) => (v.total || 0) > 0).length,
      } : null;
      const comprasEf = c.reduce((s, x) => s + efectivoCompra(x), 0);
      const comprasTr = c.reduce((s, x) => s + transferCompra(x), 0);
      const h = historico[mes];
      if (h && !dias.length && !c.length) {
        // mes de antes de la app: se usan los totales escritos a mano
        const v = h.ventasEf + h.ventasTr + (h.ventasSin || 0), cm = h.comprasEf + h.comprasTr + (h.comprasSin || 0), g = cm + fijos + caja;
        return { alDia: null, mes, manual: true, ventas: v, efectivo: h.ventasEf, transferencia: h.ventasTr, n: 0, jornadas: 0,
          jornadasProgramadas: programadas.length, jornadasTranscurridas: programadas.filter((d) => d <= hoyJ).length,
          compras: cm, comprasEf: h.comprasEf, comprasTr: h.comprasTr, comprasOtro: h.comprasSin || 0, comprasPorCat: {}, fijos, caja, gastos: g, utilidad: v - g };
      }
      return {
        alDia,
        comprasEf, comprasTr, comprasOtro: comprasT - comprasEf - comprasTr,
        mes, ventas,
        efectivo: dias.reduce((s, [, v]) => s + (v.efectivo || 0), 0),
        transferencia: dias.reduce((s, [, v]) => s + (v.transferencia || 0), 0),
        n: dias.reduce((s, [, v]) => s + (v.n || 0), 0),
        jornadas: dias.filter(([, v]) => (v.total || 0) > 0).length,
        jornadasProgramadas: programadas.length,
        jornadasTranscurridas: programadas.filter((d) => d <= hoyJ).length,
        compras: comprasT, comprasPorCat: porCat, fijos, caja, gastos, utilidad: ventas - gastos,
      };
    });

    // ---------- Detalle del mes escogido ----------
    const ventas = await ventasEntre(inicioJornada(`${q.mes}-01`), finJornada(hasta));
    const porJornada = {}, porHora = {}, productos = {};
    for (const v of ventas) {
      const j = jornadaDe(v.pa);
      porJornada[j] = (porJornada[j] || 0) + v.t;
      const h = horaJornada(v.pa) % 24;
      porHora[h] = (porHora[h] || 0) + v.t;
      for (const [nom, cant, sub, cat] of v.it || []) {
        if (nom === 'Domicilio') continue;
        const p = (productos[nom] ||= { nombre: nom, cat, cant: 0, total: 0 });
        p.cant += cant; p.total += sub;
      }
    }
    // promedio por día de la semana (solo jornadas con ventas)
    const semana = Array.from({ length: 7 }, () => ({ total: 0, jornadas: 0 }));
    for (const [j, t] of Object.entries(porJornada)) { const d = semana[diaSemana(j)]; d.total += t; d.jornadas++; }
    const mejorJornada = Object.entries(porJornada).sort((a, b) => b[1] - a[1])[0] || null;
    const domicilios = ventas.filter((v) => v.dom).length;

    // Mismo mes del año pasado (si hay datos)
    const mesAnt = `${Number(q.mes.slice(0, 4)) - 1}${q.mes.slice(4)}`;
    const ventasAnioPasado = Object.entries(resumen).filter(([d]) => d.startsWith(mesAnt)).reduce((s, [, v]) => s + (v.total || 0), 0);

    return res.status(200).json({
      mes: q.mes, porMes, corte, sede: sedeActual(),
      porSede: yo.sede ? null : await compararSedes(q.mes),
      detalle: {
        porDiaSemana: semana.map((d, i) => ({ dia: i, total: d.total, jornadas: d.jornadas, promedio: d.jornadas ? Math.round(d.total / d.jornadas) : 0 })),
        porHora: Object.entries(porHora).map(([h, t]) => ({ hora: Number(h), total: t })).sort((a, b) => b.total - a.total),
        topProductos: Object.values(productos).sort((a, b) => b.cant - a.cant).slice(0, 8),
        mejorJornada: mejorJornada ? { fecha: mejorJornada[0], total: mejorJornada[1] } : null,
        domicilios, ventasAnioPasado,
      },
    });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: 'Error del servidor' });
  }
}
