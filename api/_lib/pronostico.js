// Pronóstico de compras: cuánto insumo comprar para los próximos días según lo que se gasta por jornada.
// GET /api/inventario?r=pronostico&dias=7&margen=15
//  · Consumo: sale de los movimientos de venta del inventario (y de las semanas ya guardadas en "inv:semanas",
//    porque los movimientos solo guardan los últimos 3000).
//  · Se calcula el gasto POR JORNADA de cada insumo (las semanas recientes pesan más) y se multiplica por las
//    jornadas que vienen (cuenta festivos y días activados a mano).
//  · Comprar = lo que se va a gastar + margen de seguridad − lo que ya hay. Se redondea al empaque.
import { leerInventario, leerStock, leerPrestados, listarMovs, leerSemanas, guardarSemanas, comprasEntre, leerCostosManual, leerDiasAbiertos, leerResumen } from './store.js';
import { configActual } from './store.js';
import { stockDisponible, baseInactiva, normalizar } from '../../catalog.js';
import { jornadaDe, jornadaActual, inicioSemana, sumarDias, inicioJornada, horarioDe, hoy } from '../../fechas.js';

const MAX_MOVS = 3000;
const r3 = (n) => Math.round(n * 1000) / 1000;

// Consumo por semana a partir de los movimientos: { semana: { idItem: gastado, _j: jornadas con ventas } }
function semanasDeMovs(movs) {
  const out = {}, jornadas = {};
  for (const m of movs) {
    if (m.tipo !== 'venta' && m.tipo !== 'cancelado') continue;
    const j = jornadaDe(m.en), sem = inicioSemana(j);
    const o = (out[sem] ||= {});
    for (const [id, d] of Object.entries(m.deltas || {})) o[id] = r3((o[id] || 0) - Number(d || 0));
    if (m.tipo === 'venta') (jornadas[sem] ||= new Set()).add(j);
  }
  for (const [sem, set] of Object.entries(jornadas)) out[sem]._j = set.size;
  return out;
}

export async function pronostico(q) {
  const dias = Math.min(31, Math.max(1, Math.round(Number(q.dias) || 7)));
  const margen = Math.min(100, Math.max(0, Math.round(Number(q.margen ?? 15))));
  const [items, stockRaw, prestados, movs, guardadas, abiertos, cfg, costosManual, resumen] = await Promise.all([
    leerInventario(), leerStock(), leerPrestados(), listarMovs(MAX_MOVS), leerSemanas(), leerDiasAbiertos(), configActual(), leerCostosManual(), leerResumen(),
  ]);
  const stock = stockDisponible(stockRaw, items, prestados);
  const H = jornadaActual(), semActual = inicioSemana(H);

  // 1) Semanas completas: las de los movimientos se guardan para siempre (así no se pierden cuando la lista se llena)
  const deMovs = semanasDeMovs(movs);
  const completo = movs.length < MAX_MOVS; // si la lista no está llena, tenemos toda la historia
  const masVieja = movs.length ? movs[movs.length - 1].en : Date.now();
  const nuevas = {};
  for (const [sem, o] of Object.entries(deMovs)) {
    if (sem >= semActual || guardadas[sem]) continue;
    if (completo || inicioJornada(sem) > masVieja) nuevas[sem] = o; // la semana entera está dentro de los movimientos
  }
  await guardarSemanas(nuevas);
  const semanas = { ...guardadas, ...nuevas };
  // la semana en curso también cuenta (lo que va), si ya tuvo jornadas con ventas
  if (deMovs[semActual]?._j) semanas[semActual] = deMovs[semActual];
  const usadas = Object.keys(semanas).filter((s) => semanas[s]._j > 0).sort().reverse().slice(0, 6); // las 6 más recientes con ventas
  const pesos = usadas.map((_, i) => usadas.length - i); // la más reciente pesa más

  // 2) Jornadas que vienen (desde la de hoy)
  const periodo = Array.from({ length: dias }, (_, i) => sumarDias(H, i));
  // las del horario (jue–dom y festivos) más las que ya se activaron a mano
  const jornadasPeriodo = periodo.filter((d) => horarioDe(d) || abiertos.includes(d));

  // 3) Costo por unidad: última compra (6 meses) ÷ lo que entró al inventario, o el costo puesto a mano
  const hace = (n) => sumarDias(hoy(), -n);
  const compras = await comprasEntre(hace(180), hoy());
  const ultima = {}, presentacion = {};
  for (const c of [...compras].sort((a, b) => a.fecha.localeCompare(b.fecha) || (a.creado || 0) - (b.creado || 0))) {
    const id = c.inventario?.id;
    if (!id || !(c.inventario.cantidad > 0)) continue;
    ultima[id] = c.valor / c.inventario.cantidad;
    if (c.presentacion) presentacion[id] = c.presentacion;
  }
  const costoUnit = (id) => (id in costosManual ? costosManual[id] : ultima[id] ?? null);

  // 4) Cada insumo
  const lista = [];
  for (const it of items) {
    if (it.activo === false || it.reutilizable || it.soloCompras || baseInactiva(it, cfg)) continue;
    const porJornada = usadas.map((s) => (semanas[s][it.id] || 0) / semanas[s]._j);
    const sumP = pesos.reduce((a, b) => a + b, 0);
    const rate = sumP ? porJornada.reduce((t, x, i) => t + x * pesos[i], 0) / sumP : 0;
    const semanal = usadas.map((s) => ({ semana: s, gastado: r3(semanas[s][it.id] || 0), jornadas: semanas[s]._j }));
    const hay = Math.max(0, r3(stock[it.id] || 0));
    const necesita = r3(rate * jornadasPeriodo.length);
    const objetivo = r3(necesita * (1 + margen / 100));
    let comprar = Math.max(0, r3(objetivo - hay)), motivo = 'consumo';
    // sin ventas que lo gasten pero por debajo del mínimo: llegar al mínimo
    if (!rate && it.minimo && hay < it.minimo) { comprar = r3(it.minimo - hay); motivo = 'minimo'; }
    // redondear al empaque (el de la última compra, o el más pequeño)
    let emp = null;
    if (comprar > 0 && it.empaques?.length) {
      const e = it.empaques.find((x) => x.nombre === presentacion[it.id]) || [...it.empaques].sort((a, b) => a.unidades - b.unidades)[0];
      const n = Math.ceil(comprar / e.unidades - 1e-9);
      emp = { nombre: e.nombre, unidades: e.unidades, cantidad: n, total: r3(n * e.unidades) };
    }
    const unidadesCompra = emp ? emp.total : comprar;
    const cu = costoUnit(it.id);
    lista.push({
      id: it.id, nombre: it.nombre, categoria: it.categoria, unidad: it.unidad, minimo: it.minimo || 0,
      hay, porJornada: r3(rate), necesita, objetivo, comprar, motivo, empaque: emp,
      costoUnit: cu, costo: cu != null && unidadesCompra > 0 ? Math.round(cu * unidadesCompra) : null,
      diasAlcanza: rate > 0 ? Math.floor(hay / rate) : null, // jornadas que alcanza lo que hay
      semanal,
    });
  }

  // 5) Insumos que se compran sin llevar inventario (hielo, gas, bolsas de basura…): promedio semanal de las compras
  const desde8 = sumarDias(semActual, -56);
  const sinInv = {};
  for (const c of compras) {
    if (c.inventario || c.fecha < desde8 || c.fecha >= semActual) continue;
    const k = c.insumoId || normalizar(c.insumo);
    const o = (sinInv[k] ||= { insumo: c.insumo, unidad: c.unidad || 'und', cantidad: 0, valor: 0, veces: 0, primera: c.fecha });
    o.cantidad += Number(c.cantidad) || 0; o.valor += c.valor || 0; o.veces++;
    if (c.fecha < o.primera) o.primera = c.fecha;
  }
  const otras = Object.values(sinInv).map((o) => {
    const semanasN = Math.max(1, Math.min(8, Math.ceil((Date.parse(semActual) - Date.parse(inicioSemana(o.primera))) / (7 * 86400000))));
    const f = (dias / 7) / semanasN;
    return { insumo: o.insumo, unidad: o.unidad, cantidad: r3(o.cantidad * f), valor: Math.round(o.valor * f), veces: o.veces, semanas: semanasN };
  }).filter((o) => o.valor > 0).sort((a, b) => b.valor - a.valor);

  // 6) Ventas de las últimas semanas (para dar contexto) y proyección del periodo
  const ventasSem = {};
  for (const [dia, v] of Object.entries(resumen)) {
    const s = inicioSemana(dia);
    if (s < sumarDias(semActual, -42)) continue;
    const o = (ventasSem[s] ||= { semana: s, total: 0, jornadas: 0 });
    o.total += v.total || 0; if (v.n) o.jornadas++;
  }
  const ventas = Object.values(ventasSem).sort((a, b) => a.semana.localeCompare(b.semana));
  const cerradasV = ventas.filter((v) => v.semana < semActual && v.jornadas);
  const porJornadaV = cerradasV.length ? cerradasV.reduce((t, v) => t + v.total, 0) / cerradasV.reduce((t, v) => t + v.jornadas, 0) : 0;

  return {
    dias, margen, desde: periodo[0], hasta: periodo.at(-1), jornadas: jornadasPeriodo,
    semanasUsadas: usadas.map((s) => ({ semana: s, jornadas: semanas[s]._j, enCurso: s === semActual })),
    items: lista, otras,
    ventas, ventaPorJornada: Math.round(porJornadaV), ventaEsperada: Math.round(porJornadaV * jornadasPeriodo.length),
  };
}
