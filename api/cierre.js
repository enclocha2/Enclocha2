import { partesDe } from '../catalog.js';
import { sesion } from './_lib/auth.js';
import { saleDeCaja, montoCaja } from '../catalog.js';
import { ahorroDelCajon } from './_lib/ahorro.js';
import cambiosPlata, { cambiosDeJornada } from './_lib/cambios.js';
import { ventasEntre, listar, leerCierre, guardarCierre, listarCierres, migrarVentas, comprasEntre, leerChecklist, guardarChecklist, leerMarcas, marcarCheck } from './_lib/store.js';
import { esStiv } from '../catalog.js';
import { inicioJornada, finJornada } from '../fechas.js';
import { conSede } from './_lib/sede.js';

const FECHA = /^\d{4}-\d{2}-\d{2}$/;
// Lista sugerida la primera vez (se puede cambiar toda desde la hoja de cierre)
const CHECKLIST_INICIAL = [
  'Lavar y apagar las máquinas granizadoras', 'Guardar las bases y la fruta en la nevera', 'Limpiar mesones y barra',
  'Sacar la basura', 'Revisar que no queden cuentas por cobrar', 'Apagar luces y equipos',
].map((texto, i) => ({ id: 'c' + (i + 1), texto }));
const checklistActual = async () => (await leerChecklist()) ?? CHECKLIST_INICIAL;
export const DENOMINACIONES = [100000, 50000, 20000, 10000, 5000, 2000, 1000, 500, 200, 100, 50];
const entero = (n, max = 1e9) => Math.min(Math.max(Math.round(Number(n) || 0), 0), max);
const txt = (s, max) => String(s ?? '').trim().slice(0, max);

// Lo que dice el sistema para una jornada: ventas cobradas y pedidos sin cobrar
async function sistema(jornada) {
  const ini = inicioJornada(jornada), fin = finJornada(jornada);
  // todo se busca al mismo tiempo (no dependen entre sí): menos espera si la base de datos está lejos
  const [ventas, listaPedidos, comprasDia, ahorroDia, cambios] = await Promise.all([ventasEntre(ini, fin), listar(300), comprasEntre(jornada, jornada), ahorroDelCajon(jornada), cambiosDeJornada(jornada)]);
  const r = { n: ventas.length, total: 0, efectivo: 0, transferencia: 0, porUsuario: {} };
  for (const v of ventas) {
    const pt = partesDe(v); // una venta mixta suma a efectivo y a transferencia
    r.total += v.t;
    r.efectivo += pt.efectivo; r.transferencia += pt.transferencia;
    const u = (r.porUsuario[v.cb || '—'] ||= { efectivo: 0, transferencia: 0, n: 0 });
    u.efectivo += pt.efectivo; u.transferencia += pt.transferencia; u.n++;
  }
  const pendientes = listaPedidos.filter((p) => p.creado >= ini && p.creado <= fin && p.estado !== 'cancelado' && !p.pago?.pagado);
  const compras = comprasDia.filter(saleDeCaja);
  // también la plata que se pasó del cajón al ahorro ese día
  const alAhorro = ahorroDia.map((m) => ({ insumo: `🐷 Al ahorro${m.concepto && m.concepto !== 'Ahorro' ? ': ' + m.concepto : ''}`, valor: m.valor, por: m.por }));
  // "Sale de caja" escogido = todo el valor (da igual cómo se pagó). Compras viejas mixtas: solo la parte en efectivo
  const salidas = [...compras.map((c) => ({ insumo: c.insumo + (!c.origenElegido && c.pago === 'mixto' ? ' (parte en efectivo)' : ''), valor: montoCaja(c), por: c.registradoPor })), ...alAhorro];
  r.comprasCaja = { n: salidas.length, total: salidas.reduce((s, c) => s + c.valor, 0), lista: salidas };
  r.cambios = cambios; // 💵⇄📲 efectivo ↔ transferencia de esa jornada
  r.pendientes = { n: pendientes.length, total: pendientes.reduce((s, p) => s + p.total, 0), clientes: [...new Set(pendientes.map((p) => p.cliente))].slice(0, 20) };
  return r;
}

async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const yo = await sesion(req);
  if (!yo) return res.status(401).json({ error: 'Inicia sesión' });
  const usuario = yo.usuario;
  if (!yo.puede('cierre')) return res.status(403).json({ error: 'No tienes permiso para el cierre de caja' });

  try {
    const q = req.query || Object.fromEntries(new URL(req.url, 'http://x').searchParams);
    if (q.r === 'cambios') return cambiosPlata(req, res, yo);

    // ---------- Checklist antes del cierre ----------
    if (q.r === 'checklist') {
      const b = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
      if (req.method === 'GET') {
        if (!FECHA.test(q.jornada || '')) return res.status(400).json({ error: 'Jornada inválida' });
        return res.status(200).json({ items: await checklistActual(), marcas: await leerMarcas(q.jornada), puedeEditar: yo.puede('configuracion') || esStiv(usuario) });
      }
      // marcar / desmarcar un punto en una jornada
      if (req.method === 'PATCH') {
        if (!FECHA.test(b.jornada || '')) return res.status(400).json({ error: 'Jornada inválida' });
        const items = await checklistActual();
        if (!items.some((i) => i.id === b.id)) return res.status(400).json({ error: 'Ese punto ya no está en la lista' });
        await marcarCheck(b.jornada, b.id, b.hecho ? { por: usuario, en: Date.now() } : null);
        return res.status(200).json({ marcas: await leerMarcas(b.jornada) });
      }
      // editar la lista (agregar, quitar, cambiar el orden)
      if (req.method === 'PUT') {
        if (!yo.puede('configuracion') && !esStiv(usuario)) return res.status(403).json({ error: 'Solo un administrador puede cambiar la lista' });
        const vistos = new Set();
        const items = (Array.isArray(b.items) ? b.items : []).slice(0, 40).map((i) => ({ id: txt(i.id, 20) || 'c' + Math.random().toString(36).slice(2, 9), texto: txt(i.texto, 120) }))
          .filter((i) => i.texto && !vistos.has(i.id) && vistos.add(i.id));
        await guardarChecklist(items);
        return res.status(200).json({ items });
      }
    }

    if (req.method === 'GET') {
      if (q.lista) return res.status(200).json({ cierres: await listarCierres(Number(q.lista) || 60) });
      if (!FECHA.test(q.jornada || '')) return res.status(400).json({ error: 'Jornada inválida' });
      await migrarVentas();
      const [cierre, actual, historial] = await Promise.all([leerCierre(q.jornada), sistema(q.jornada), listarCierres(10)]);
      const anterior = historial.find((c) => c.jornada < q.jornada) || null;
      // ¿Cambiaron las ventas después de cerrar?
      const cambios = cierre && (cierre.sistema.total !== actual.total || cierre.sistema.efectivo !== actual.efectivo || cierre.sistema.n !== actual.n || (cierre.sistema.comprasCaja?.total || 0) !== actual.comprasCaja.total || (cierre.sistema.cambios?.aTransferencia || 0) !== actual.cambios.aTransferencia || (cierre.sistema.cambios?.aEfectivo || 0) !== actual.cambios.aEfectivo);
      return res.status(200).json({ cierre, sistema: actual, baseSugerida: anterior?.baseSiguiente ?? null, cambiosDespues: !!cambios });
    }

    if (req.method === 'PUT') {
      const b = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
      if (!FECHA.test(b.jornada || '')) return res.status(400).json({ error: 'Jornada inválida' });

      // ÚNICO requisito para cerrar: el checklist completo
      const lista = await checklistActual(), marcas = await leerMarcas(b.jornada);
      const faltan = lista.filter((i) => !marcas[i.id]);
      if (faltan.length) return res.status(400).json({ error: `Falta completar el checklist: ${faltan.map((i) => i.texto).join(', ')}`, faltan });

      const s = await sistema(b.jornada);
      const conteo = {};
      for (const d of DENOMINACIONES) { const n = entero(b.conteo?.[d], 100000); if (n) conteo[d] = n; }
      const contadoBilletes = Object.entries(conteo).reduce((t, [d, n]) => t + Number(d) * n, 0);
      // Efectivo que hay realmente en la caja: lo que se escribe (o, si no se escribe, la suma del conteo de billetes)
      const efectivoReal = b.efectivoReal === '' || b.efectivoReal == null ? null : entero(b.efectivoReal);
      const contado = efectivoReal ?? contadoBilletes;
      const gastos = (Array.isArray(b.gastos) ? b.gastos : []).slice(0, 50)
        .map((g) => ({ concepto: txt(g.concepto, 80) || 'Gasto', valor: entero(g.valor) })).filter((g) => g.valor > 0);
      const totalGastos = gastos.reduce((t, g) => t + g.valor, 0);
      const base = entero(b.base);
      const esperadoEfectivo = base + s.efectivo - totalGastos - s.comprasCaja.total - s.cambios.aTransferencia + s.cambios.aEfectivo;
      const esperadoTransferencia = s.transferencia + s.cambios.aTransferencia - s.cambios.aEfectivo;
      const transferenciasVerificadas = entero(b.transferenciasVerificadas);
      const baseSiguiente = entero(b.baseSiguiente);

      const previo = await leerCierre(b.jornada);
      const cierre = {
        jornada: b.jornada,
        sistema: s,
        base, conteo, contadoBilletes, efectivoReal, contado, gastos, totalGastos,
        esperadoEfectivo, difEfectivo: contado - esperadoEfectivo,
        transferenciasVerificadas, esperadoTransferencia, difTransferencias: transferenciasVerificadas - esperadoTransferencia,
        baseSiguiente, retiro: contado - baseSiguiente,
        notas: txt(b.notas, 600),
        cerradoPor: usuario, cerradoEn: Date.now(),
        checklist: lista.map((i) => ({ texto: i.texto, por: marcas[i.id].por, en: marcas[i.id].en })),
        versiones: (previo?.versiones || 0) + 1,
        primerCierre: previo ? (previo.primerCierre || { por: previo.cerradoPor, en: previo.cerradoEn }) : null,
      };
      await guardarCierre(cierre);
      return res.status(200).json({ cierre });
    }

    res.setHeader('Allow', 'GET, PUT');
    return res.status(405).json({ error: 'Método no permitido' });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: 'Error del servidor' });
  }
}

export default conSede(handler);
