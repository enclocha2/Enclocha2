import { randomUUID } from 'node:crypto';
import { vendeSinStock, conPrecioManual, esStiv, vaParaLlevar, armarItem, ESTADOS, METODOS_PAGO, agruparCuentas, cuentaDe, consumoDe, faltantes, textoFaltantes, repartirPago, validarPartes, sinReutilizables, stockDisponible, prestamoDe } from '../catalog.js';
import { siguienteNumero, guardar, obtener, listar, borrar, usandoRedis, configActual, leerRev, registrarVenta, anularVenta, leerInventario, moverStock, invertir, leerStock, leerPrestados, moverPrestados, leerAjustes, moverVenta, guardarAdjunto, leerAdjunto, marcarComprobantes, comprobantesDe, borrarVentaRegistro, buscarVenta, reemplazarVenta, nombreItem, sedeActual, SEDE_PRINCIPAL, jornadaAbierta } from './_lib/store.js';
import { sesion, firmaCuenta } from './_lib/auth.js';
import { conSede } from './_lib/sede.js';
import { hoyCalendario, jornadaDe, jornadaActual } from '../fechas.js';

class ErrorUsuario extends Error {}
const leer = (req) => (typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {});
const metodoValido = (m) => METODOS_PAGO.some((x) => x.id === m);
const partesOk = (partes, total) => { try { return validarPartes(partes, total); } catch (e) { throw new ErrorUsuario(e.message); } };

// Cobra una lista de pedidos (una ronda, o todo lo pendiente de una cuenta) de una sola vez.
// pago = { metodo } o { partes } (pago dividido / mixto) y, si hay efectivo, pagaCon (con cuánto paga → vueltas).
async function cobrarLista(abiertos, { metodo, partes, pagaCon }, usuario) {
  const t = Date.now();
  const total = abiertos.reduce((s, p) => s + p.total, 0);
  const pts = partes ? partesOk(partes, total) : null;
  if (!pts && !metodoValido(metodo)) throw new ErrorUsuario('Escoge efectivo o transferencia');
  const reparto = pts ? repartirPago(pts, abiertos) : null;
  const efectivo = pts ? pts.filter((x) => x.metodo === 'efectivo').reduce((s, x) => s + x.valor, 0) : metodo === 'efectivo' ? total : 0;
  const pc = Math.round(Number(pagaCon) || 0);
  if (pc && efectivo && pc < efectivo) throw new ErrorUsuario(`Paga con ${pc.toLocaleString('es-CO')} y el efectivo a cobrar es ${efectivo.toLocaleString('es-CO')}`);
  const conVueltas = pc && efectivo ? pc : 0;
  for (const [i, p] of abiertos.entries()) {
    p.pago ||= { ahora: false, metodo: null, pagado: false };
    const m = reparto ? reparto[i].metodo : metodo;
    Object.assign(p.pago, { pagado: true, metodo: m, cobradoPor: usuario, pagadoEn: t });
    if (m === 'mixto') p.pago.efectivo = reparto[i].efectivo; else delete p.pago.efectivo;
    if (pts && i === 0) p.pago.partes = pts; else delete p.pago.partes; // el detalle de quién pagó qué queda en el primer pedido
    // con cuánto pagó y las vueltas: en el primer pedido del cobro (así no se repite)
    if (conVueltas && i === 0) Object.assign(p.pago, { pagaCon: conVueltas, vueltas: conVueltas - efectivo, cobroTotal: total });
    else { delete p.pago.pagaCon; delete p.pago.vueltas; delete p.pago.cobroTotal; }
    (p.historial ||= []).push({ accion: 'pagado', usuario, en: t, metodo: m, ...(pts && i === 0 ? { partes: pts } : {}), ...(conVueltas && i === 0 ? { pagaCon: conVueltas } : {}) });
    p.actualizado = t;
    await registrarVenta(p);
    await guardar(p);
  }
  return { pagados: abiertos.length, total, efectivo, vueltas: conVueltas ? conVueltas - efectivo : 0, ids: abiertos.map((p) => p.id) };
}
// Cada cuánto llega un pedido, en promedio (segundos entre un pedido y el siguiente, dentro de la misma jornada).
// Pedidos sabe así cada cuánto preguntar si hay algo nuevo. Se ignoran los huecos de más de 1 hora (cuando no hay nadie).
function ritmoDe(pedidos) {
  const ts = pedidos.filter((p) => p.estado !== 'cancelado' && !p.otroDia).map((p) => p.creado).sort((a, b) => a - b);
  const huecos = [];
  for (let i = 1; i < ts.length; i++) {
    const g = ts[i] - ts[i - 1];
    if (g > 0 && g < 3600000 && jornadaDe(ts[i]) === jornadaDe(ts[i - 1])) huecos.push(g);
  }
  if (huecos.length < 5) return null; // muy pocos pedidos todavía para sacar un promedio
  return { segundos: Math.round(huecos.reduce((a, b) => a + b, 0) / huecos.length / 1000), muestras: huecos.length };
}
// ¿Se le puede agregar otra ronda a esta cuenta? Si tiene algo sin pagar, o si es de la jornada de hoy (aunque ya haya pagado)
const cuentaViva = (c) => c && (c.abierta || jornadaDe(c.ultimo) === jornadaActual());

async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');

  const yo = await sesion(req);
  if (!yo) return res.status(401).json({ error: 'Inicia sesión' });
  const usuario = yo.usuario;
  const prohibido = (msg) => res.status(403).json({ error: msg });

  try {
    // ---------- Comprobantes de transferencia ----------
    const q = req.query || Object.fromEntries(new URL(req.url, 'http://x').searchParams);
    // Link del QR para que el cliente vea su cuenta (rondas, lo que lleva y lo que debe)
    if (q.r === 'qrcuenta' && req.method === 'GET') {
      const id = String(q.id || '').slice(0, 60);
      if (!id) throw new ErrorUsuario('Falta la cuenta');
      const sd = sedeActual();
      return res.status(200).json({ ruta: `/micuenta?c=${encodeURIComponent(id)}&t=${firmaCuenta(id)}${sd !== SEDE_PRINCIPAL ? `&sede=${encodeURIComponent(sd)}` : ''}` });
    }

    if (q.r === 'comprobante') {
      if (req.method === 'GET') {
        if (q.ids) return res.status(200).json({ comprobantes: await comprobantesDe(String(q.ids).split(',').slice(0, 500)) });
        const clave = String(q.clave || '').slice(0, 80) || (await comprobantesDe([String(q.id)]))[q.id];
        const a = clave && (await leerAdjunto(clave));
        return a ? res.status(200).json(a) : res.status(404).json({ error: 'No tiene comprobante' });
      }
      if (req.method === 'PUT') {
        if (!yo.puede('cobrar') && !yo.puede('tomar')) return prohibido('No tienes permiso');
        const b = leer(req);
        const ids = (Array.isArray(b.ids) ? b.ids : []).map(String).filter(Boolean).slice(0, 60);
        if (!ids.length) throw new ErrorUsuario('Falta el pedido');
        if (typeof b.data !== 'string' || !/^data:(image\/(jpeg|png|webp)|application\/pdf);base64,/.test(b.data)) throw new ErrorUsuario('Debe ser una foto o un PDF');
        if (b.data.length > 950 * 1024) throw new ErrorUsuario('El archivo es muy pesado');
        const clave = `pago-${ids[0]}-${Date.now().toString(36)}`;
        await guardarAdjunto(clave, { data: b.data, nombre: String(b.nombre || 'comprobante').slice(0, 80), tipo: b.data.slice(5, b.data.indexOf(';')), subidoPor: usuario });
        await marcarComprobantes(ids, clave);
        return res.status(200).json({ ok: true, clave });
      }
    }

    // Listar pedidos
    if (req.method === 'GET') {
      const rev = await leerRev();
      const revCliente = req.query?.rev ?? new URL(req.url, 'http://x').searchParams.get('rev');
      if (revCliente != null && String(rev) === String(revCliente)) {
        return res.status(200).json({ sinCambios: true, rev });
      }
      const pedidos = await listar(250); // una jornada completa (rondas de todas las cuentas)
      return res.status(200).json({ pedidos, rev, usuario, persistente: usandoRedis, ahora: Date.now(), ritmo: ritmoDe(pedidos) });
    }

    // Crear pedido
    if (req.method === 'POST') {
      if (!yo.puede('tomar')) return prohibido('No tienes permiso para tomar pedidos');
      const body = leer(req);
      // Fuera de servicio: sin activar la jornada ("✅ Hoy se trabaja") no se toman pedidos (sí se registran ventas de otro día)
      if (!body.fecha && !(await jornadaAbierta())) throw new ErrorUsuario('La plataforma está fuera de servicio. Actívala en Inicio → "✅ Hoy se trabaja".');

      // ¿Se agrega a una cuenta abierta?
      // Una "cuenta" es todo lo que pide una persona en la jornada; cada vez que vuelve es una RONDA nueva.
      // Se le puede agregar otra ronda aunque ya haya pagado las anteriores (si es de hoy).
      let cuenta = null, rondaN = 1, abiertosCuenta = [];
      let cliente = String(body.cliente || '').slice(0, 60).trim();
      if (body.cuenta) {
        const base = await obtener(String(body.cuenta));
        if (!base || base.estado === 'cancelado') throw new ErrorUsuario('Esa cuenta ya no existe');
        if (base.tipo === 'domicilio') throw new ErrorUsuario('A un domicilio no se le agregan rondas');
        const c = agruparCuentas(await listar(300)).find((x) => x.id === cuentaDe(base));
        if (!cuentaViva(c)) throw new ErrorUsuario('Esa cuenta es de otra jornada y ya está pagada: ábrele una nueva');
        cuenta = c.id;
        cliente = base.cliente;
        rondaN = c.rondas.length + 1;
        abiertosCuenta = c.abiertos;
      }
      if (!cliente) throw new ErrorUsuario('Escribe el nombre de la persona del pedido');

      const cfg = await configActual();
      let items;
      if ((body.items || []).some((i) => i?.totalManual != null && i.totalManual !== '') && !yo.puede('configuracion') && !esStiv(usuario)) return prohibido('No tienes permiso para poner descuentos');
      try { items = (body.items || []).map((i) => conPrecioManual(armarItem(i, cfg), i)); }
      catch (e) { throw new ErrorUsuario(e.message); }
      if (items.length === 0) throw new ErrorUsuario('El pedido está vacío');
      if (items.length > 60) throw new ErrorUsuario('Demasiados productos en un pedido');

      // ¿Se cobra ya mismo? (quien tiene permiso de cobrar): la ronda queda pagada al enviarla
      const cobrarYa = !!body.pago?.cobrar && !body.fecha;
      if (cobrarYa && !yo.puede('cobrar')) return prohibido('No tienes permiso para cobrar');
      const ahora = !!body.pago?.ahora || cobrarYa;
      const metodo = ahora && (metodoValido(body.pago?.metodo) || body.pago?.metodo === 'mixto') ? body.pago.metodo : null;
      if (ahora && !metodo && !body.fecha) throw new ErrorUsuario('Escoge efectivo o transferencia');
      const efectivoMixto = metodo === 'mixto' ? Math.round(Number(body.pago.efectivo) || 0) : null;

      // Inventario: si algo está agotado o no alcanza, no se deja tomar el pedido
      const inventario = await leerInventario();
      const llevar = !!body.llevar && items.some(vaParaLlevar); // solo granizados y neveras
      const consumo = consumoDe(items, inventario, { llevar });
      const [stockAct, prestados] = await Promise.all([leerStock(), leerPrestados()]);
      const falta = faltantes(consumo, stockDisponible(stockAct, inventario, prestados), inventario);
      // Vender aunque no haya inventario: Stiv (si la tiene prendida) o los usuarios a los que él se la activó
      const sinControl = vendeSinStock(await leerAjustes(), yo); // Stiv, o a quien él se lo activó
      if (falta.length && !sinControl) throw new ErrorUsuario(`No hay suficiente inventario: ${textoFaltantes(falta)}`);

      const t = Date.now();
      const id = randomUUID();
      const pedido = {
        id,
        cuenta: cuenta || id,
        agregadoACuenta: !!cuenta,
        numero: await siguienteNumero(),
        ronda: rondaN,
        cliente,
        items,
        total: items.reduce((s, i) => s + i.subtotal, 0),
        // en el local: queda "por entregar" hasta que se marque ✅ Entregado en Pedidos (sin "preparando")
        estado: 'nuevo',
        pago: { ahora, metodo, pagado: false, ...(metodo === 'mixto' ? { efectivo: efectivoMixto } : {}) },
        tomadoPor: usuario,
        creado: t,
        historial: [{ accion: 'tomado', usuario, en: t }],
      };
      // Inventario: descontar lo que consume este pedido
      pedido.inventario = sinReutilizables(consumo, inventario); // las peceras de vidrio no se descuentan…
      const prestamo = prestamoDe(consumo, inventario);           // …quedan prestadas hasta que vuelvan
      if (Object.keys(prestamo).length) { pedido.prestamo = prestamo; await moverPrestados(prestamo); }
      if (llevar) pedido.llevar = true;
      // Para llevar con domicilio: el valor del domicilio se suma al pedido (sale como "Domicilio" en ventas y comprobantes)
      const envio = body.llevar && body.envio ? Math.max(0, Math.round(Number(body.envio.costo) || 0)) : 0;
      if (envio) {
        if (envio > 200000) throw new ErrorUsuario('Ese valor de domicilio es muy alto, revísalo');
        const dir = String(body.envio.direccion || '').trim().slice(0, 120);
        pedido.domicilio = { costo: envio, local: true, ...(dir ? { direccion: dir } : {}) };
        pedido.total += envio;
      }
      // ---------- Venta de otro día (ya pagada y entregada) ----------
      if (body.fecha) {
        if (!yo.puede('configuracion') && !esStiv(usuario)) return prohibido('No tienes permiso para registrar ventas de otros días');
        if (cuenta) throw new ErrorUsuario('Una venta de otro día no se puede agregar a una cuenta abierta');
        if (!/^\d{4}-\d{2}-\d{2}$/.test(body.fecha) || body.fecha > hoyCalendario() || body.fecha < '2020-01-01') throw new ErrorUsuario('Escoge una fecha válida (hoy o antes)');
        const hora = /^\d{2}:\d{2}$/.test(body.hora || '') ? body.hora : '20:00';
        const tv = Date.parse(`${body.fecha}T${hora}:00-05:00`);
        if (!Number.isFinite(tv) || tv > Date.now()) throw new ErrorUsuario('Esa hora todavía no ha pasado');
        let partes = null, m = body.pago?.metodo;
        if (Array.isArray(body.pago?.partes)) partes = partesOk(body.pago.partes, pedido.total);
        else if (m === 'mixto') { const ef = Math.round(Number(body.pago.efectivo) || 0); if (!(ef > 0 && ef < pedido.total)) throw new ErrorUsuario('El efectivo debe ser menos que el total'); partes = [{ metodo: 'efectivo', valor: ef, quien: cliente }, { metodo: 'transferencia', valor: pedido.total - ef, quien: cliente }]; }
        else if (!metodoValido(m)) throw new ErrorUsuario('Escoge cómo pagó: efectivo, transferencia o las dos');
        const r = partes ? repartirPago(partes, [pedido])[0] : { metodo: m };
        pedido.creado = tv; pedido.estado = 'entregado'; pedido.otroDia = { registrada: t, por: usuario };
        pedido.pago = { ahora: true, metodo: r.metodo, pagado: true, cobradoPor: usuario, pagadoEn: tv, ...(r.metodo === 'mixto' ? { efectivo: r.efectivo } : {}), ...(partes ? { partes } : {}) };
        pedido.historial = [{ accion: 'tomado', usuario, en: tv }, { accion: 'pagado', usuario, en: tv, metodo: r.metodo }, { accion: 'entregado', usuario, en: tv }, { accion: 'registrada-otro-dia', usuario, en: t }];
        await registrarVenta(pedido);
      }
      await guardar(pedido);
      await moverStock(pedido.inventario, { tipo: 'venta', pedido: pedido.numero, cliente, usuario, ...(body.fecha ? { en: pedido.creado } : {}) });
      const resp = { pedido };
      // Cobro inmediato: esta ronda (o, si se pide, todo lo pendiente de la cuenta)
      if (cobrarYa) {
        const lista = body.pago.todaLaCuenta ? [...abiertosCuenta, pedido] : [pedido];
        const partes = metodo === 'mixto' ? (Array.isArray(body.pago.partes) ? body.pago.partes : [{ metodo: 'efectivo', valor: efectivoMixto, quien: cliente }, { metodo: 'transferencia', valor: lista.reduce((s, p) => s + p.total, 0) - efectivoMixto, quien: cliente }]) : null;
        try { resp.cobro = await cobrarLista(lista, { metodo, partes, pagaCon: body.pago.pagaCon }, usuario); }
        catch (e) { resp.errorCobro = e.message; } // el pedido sí quedó; el cobro se hace luego en Cuentas
      }
      if (cuenta || cobrarYa) {
        const c = agruparCuentas(await listar(300)).find((x) => x.id === pedido.cuenta);
        resp.cuentaPendiente = c?.pendiente ?? 0;
        resp.cuentaPedidos = c?.abiertos.length ?? 0;
        resp.rondas = c?.rondas.length ?? 1;
        resp.cuentaTotal = c?.total ?? pedido.total;
      }
      return res.status(201).json(resp);
    }

    // Cambiar estado y/o pago
    if (req.method === 'PATCH') {
      const body = leer(req);

      // Cambiar de día una venta ya pagada (solo Stiv)
      if (body.moverVenta) {
        if (!esStiv(usuario)) return prohibido('Solo Stiv puede cambiar las ventas de día');
        const { id, pa, fecha } = body.moverVenta;
        if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha || '') || fecha > hoyCalendario() || fecha < '2020-01-01') throw new ErrorUsuario('Escoge una fecha válida (hoy o antes)');
        const hora = /^\d{2}:\d{2}$/.test(body.moverVenta.hora || '') ? body.moverVenta.hora : '20:00';
        const tv = Date.parse(`${fecha}T${hora}:00-05:00`);
        if (!Number.isFinite(tv) || tv > Date.now()) throw new ErrorUsuario('Esa hora todavía no ha pasado');
        const nuevo = await moverVenta(Number(pa), String(id), tv);
        if (!nuevo) throw new ErrorUsuario('No se encontró esa venta (recarga la página)');
        const p = await obtener(String(id));
        if (p?.pago) {
          p.pago.pagadoEn = tv; p.pago.registro = nuevo;
          (p.historial ||= []).push({ accion: 'cambio-de-dia', usuario, en: Date.now(), de: Number(pa), a: tv });
          await guardar(p);
        }
        return res.status(200).json({ ok: true, pa: tv });
      }

      // Cobrar una cuenta completa (todos sus pedidos sin pagar)
      if (body.cobrarCuenta && !yo.puede('cobrar')) return prohibido('No tienes permiso para cobrar');
      if (body.cobrarCuenta) {
        if (!body.partes && !metodoValido(body.metodo)) throw new ErrorUsuario('Escoge efectivo o transferencia');
        const todos = await listar(300);
        // solo algunas rondas (ids) o todo lo pendiente de la cuenta
        const soloIds = Array.isArray(body.ids) && body.ids.length ? new Set(body.ids.map(String)) : null;
        const abiertos = todos.filter((p) => cuentaDe(p) === body.cobrarCuenta && p.estado !== 'cancelado' && !p.pago?.pagado && (!soloIds || soloIds.has(p.id)))
          .sort((a, b) => a.creado - b.creado);
        if (!abiertos.length) throw new ErrorUsuario('Esa cuenta ya está pagada');
        return res.status(200).json(await cobrarLista(abiertos, { metodo: body.metodo, partes: body.partes, pagaCon: body.pagaCon }, usuario));
      }

      // Quitar uno o varios de un producto de una venta ya cobrada (ej. 1 de las 3 Aguila).
      // { quitarItem: { id, pa, nombre, cantidad, devolver } }. Lo que se quita se descuenta del pago
      // (primero del efectivo, luego de la transferencia) y, si se pide, vuelve al inventario.
      if (body.quitarItem) {
        if (!yo.puede('cancelar') || !yo.puede('ventas')) return prohibido('No tienes permiso para borrar ventas');
        const { id, pa, nombre } = body.quitarItem;
        const quitar = Math.max(1, Math.floor(Number(body.quitarItem.cantidad) || 1));
        const member = await buscarVenta(Number(pa), String(id));
        if (!member) throw new ErrorUsuario('No se encontró esa venta (recarga la página)');
        const v = JSON.parse(member);
        if (nombre === 'Domicilio') throw new ErrorUsuario('El valor del domicilio no se quita por aquí');
        const t = Date.now();
        // nuevo pago: lo quitado sale primero del efectivo
        const repartir = (ef, total, quitado) => { const e = Math.max(0, ef - quitado); return { ef: Math.min(e, total), tr: total - Math.min(e, total) }; };
        const metodoDe = (ef, total) => (total === 0 || ef === total ? 'efectivo' : ef === 0 ? 'transferencia' : 'mixto');
        const p = await obtener(String(id));
        if (p) {
          const idx = p.items.findIndex((i) => nombreItem(i)[0] === nombre);
          if (idx < 0) throw new ErrorUsuario('Ese producto ya no está en la venta');
          const it = p.items[idx], q = it.cantidad || 1, n = Math.min(quitar, q);
          const unit = (it.subtotal || 0) / q, valor = Math.round(unit * n);
          // inventario de lo quitado
          const inventario = await leerInventario();
          const cons = sinReutilizables(consumoDe([{ ...it, cantidad: n }], inventario, { llevar: !!p.llevar }), inventario);
          if (body.quitarItem.devolver !== false && !p.inventarioDevuelto && Object.keys(cons).length) {
            await moverStock(invertir(cons), { tipo: 'cancelado', pedido: p.numero, cliente: p.cliente, usuario, nota: `Quitado de la venta: ${n}× ${nombre}` });
            if (p.inventario) for (const [k, d] of Object.entries(cons)) { p.inventario[k] = Math.round(((p.inventario[k] || 0) - d) * 1000) / 1000; if (!p.inventario[k]) delete p.inventario[k]; }
          }
          if (n >= q) p.items.splice(idx, 1);
          else p.items[idx] = { ...it, cantidad: q - n, subtotal: (it.subtotal || 0) - valor, ...(it.subtotalOriginal != null ? { subtotalOriginal: Math.round((it.subtotalOriginal / q) * (q - n)) } : {}) };
          if (!p.items.length) { // no quedó nada: se borra la venta completa
            await anularVenta({ pago: { registro: member } });
            if (p.pago) { delete p.pago.registro; p.pago.pagado = false; }
            p.estado = 'cancelado'; p.ventaBorrada = { por: usuario, en: t, valor: v.t };
          } else {
            const totalViejo = p.total;
            p.total = p.items.reduce((s, i) => s + (i.subtotal || 0), 0) + (p.domicilio?.costo || 0);
            const efViejo = p.pago.metodo === 'efectivo' ? totalViejo : p.pago.metodo === 'mixto' ? p.pago.efectivo || 0 : 0;
            const r = repartir(efViejo, p.total, totalViejo - p.total);
            p.pago.metodo = metodoDe(r.ef, p.total);
            if (p.pago.metodo === 'mixto') p.pago.efectivo = r.ef; else delete p.pago.efectivo;
            if (p.pago.partes) p.pago.partes = [{ metodo: 'efectivo', valor: r.ef, quien: p.cliente }, { metodo: 'transferencia', valor: r.tr, quien: p.cliente }].filter((x) => x.valor > 0);
            await anularVenta({ pago: { registro: member } });
            delete p.pago.registro;
            await registrarVenta(p);
          }
          (p.historial ||= []).push({ accion: 'producto-quitado', usuario, en: t, nombre, cantidad: n, valor });
          p.actualizado = t;
          await guardar(p);
          return res.status(200).json({ ok: true, quitado: n, valor, total: p.items.length ? p.total : 0 });
        }
        // El pedido ya no existe (más de 120 días): se corrige solo el registro de la venta
        const k = v.it.findIndex((x) => x[0] === nombre);
        if (k < 0) throw new ErrorUsuario('Ese producto ya no está en la venta');
        const [, q, sub] = v.it[k], n = Math.min(quitar, q), valor = Math.round((sub / q) * n);
        if (n >= q) v.it.splice(k, 1); else v.it[k] = [v.it[k][0], q - n, sub - valor, v.it[k][3]];
        if (!v.it.length) { await borrarVentaRegistro(Number(pa), String(id)); return res.status(200).json({ ok: true, quitado: n, valor, total: 0 }); }
        const efViejo = v.m === 'efectivo' ? v.t : v.m === 'mixto' ? v.ef || 0 : 0;
        v.t -= valor;
        const r = repartir(efViejo, v.t, valor);
        v.m = metodoDe(r.ef, v.t);
        if (v.m === 'mixto') v.ef = r.ef; else delete v.ef;
        if (v.pt) v.pt = [['e', r.ef, v.c], ['t', r.tr, v.c]].filter((x) => x[1] > 0);
        await reemplazarVenta(member, v);
        return res.status(200).json({ ok: true, quitado: n, valor, total: v.t });
      }

      // Borrar una venta (sale de ventas, reportes y cuadre). El pedido queda cancelado y, si se pide, lo que gastó vuelve al inventario.
      if (body.borrarVenta) {
        if (!yo.puede('cancelar') || !yo.puede('ventas')) return prohibido('No tienes permiso para borrar ventas');
        const { id, pa } = body.borrarVenta;
        const v = await borrarVentaRegistro(Number(pa), String(id));
        if (!v) throw new ErrorUsuario('No se encontró esa venta (recarga la página)');
        const p = await obtener(String(id));
        const t = Date.now();
        if (p) {
          if (p.pago) { delete p.pago.registro; p.pago.pagado = false; }
          p.estado = 'cancelado';
          p.ventaBorrada = { por: usuario, en: t, valor: v.t };
          (p.historial ||= []).push({ accion: 'venta-borrada', usuario, en: t });
          if (body.borrarVenta.devolver !== false) {
            if (p.prestamo && !p.devuelto) { await moverPrestados(invertir(p.prestamo)); p.devuelto = t; }
            if (p.inventario && !p.inventarioDevuelto) {
              await moverStock(invertir(p.inventario), { tipo: 'cancelado', pedido: p.numero, cliente: p.cliente, usuario, nota: 'Venta borrada' });
              p.inventarioDevuelto = true;
            }
          }
          p.actualizado = t;
          await guardar(p);
        }
        return res.status(200).json({ ok: true, venta: v, pedido: !!p });
      }

      const pedido = await obtener(body.id);
      if (!pedido) return res.status(404).json({ error: 'Pedido no encontrado' });
      const t = Date.now();
      pedido.historial ||= [];

      if (body.estado === 'cancelado' && !yo.puede('cancelar')) return prohibido('No tienes permiso para cancelar pedidos');
      if (body.estado !== undefined && body.estado !== 'cancelado' && !yo.puede('pedidos')) return prohibido('No tienes permiso para despachar pedidos');
      if (body.pago !== undefined && !yo.puede('cobrar')) return prohibido('No tienes permiso para cobrar');
      // Pecera devuelta (se lavó y queda disponible otra vez)
      if (body.devolver) {
        if (!yo.puede('pedidos', 'cobrar')) return prohibido('No tienes permiso');
        if (pedido.prestamo && !pedido.devuelto) {
          await moverPrestados(invertir(pedido.prestamo));
          pedido.devuelto = t; pedido.historial.push({ accion: 'devuelto', usuario, en: t });
          await guardar(pedido);
        }
        return res.status(200).json({ pedido });
      }
      if (body.estado !== undefined) {
        if (!ESTADOS.includes(body.estado)) throw new ErrorUsuario('Estado inválido');
        pedido.estado = body.estado;
        pedido.historial.push({ accion: body.estado, usuario, en: t });
        if (body.estado === 'cancelado') {
          await anularVenta(pedido); // un pedido cancelado no cuenta como venta
          if (pedido.prestamo && !pedido.devuelto) { await moverPrestados(invertir(pedido.prestamo)); pedido.devuelto = t; } // la pecera queda libre
          if (pedido.inventario && !pedido.inventarioDevuelto) { // y lo que consumió vuelve al inventario
            await moverStock(invertir(pedido.inventario), { tipo: 'cancelado', pedido: pedido.numero, cliente: pedido.cliente, usuario });
            pedido.inventarioDevuelto = true;
          }
        }
      }

      if (body.pago !== undefined) {
        pedido.pago ||= { ahora: false, metodo: null, pagado: false };
        if (body.pago.pagado) {
          if (pedido.pago.pagado) await anularVenta(pedido);
          const r = await cobrarLista([pedido], { metodo: body.pago.metodo, partes: body.pago.partes, pagaCon: body.pago.pagaCon }, usuario);
          return res.status(200).json({ pedido, cobro: r });
        } else {
          await anularVenta(pedido);
          Object.assign(pedido.pago, { pagado: false, cobradoPor: null, pagadoEn: null });
          delete pedido.pago.pagaCon; delete pedido.pago.vueltas; delete pedido.pago.cobroTotal;
          pedido.historial.push({ accion: 'pago-deshecho', usuario, en: t });
        }
      }

      pedido.actualizado = t;
      await guardar(pedido);
      return res.status(200).json({ pedido });
    }

    // Borrar pedido
    if (req.method === 'DELETE') {
      if (!yo.puede('cancelar')) return prohibido('No tienes permiso para borrar pedidos');
      const id = req.query?.id || new URL(req.url, 'http://x').searchParams.get('id');
      if (!id) throw new ErrorUsuario('Falta id');
      await borrar(id);
      return res.status(200).json({ ok: true });
    }

    res.setHeader('Allow', 'GET, POST, PATCH, DELETE');
    return res.status(405).json({ error: 'Método no permitido' });
  } catch (e) {
    if (e instanceof ErrorUsuario) return res.status(400).json({ error: e.message });
    console.error(e);
    return res.status(500).json({ error: 'Error del servidor' });
  }
}

export default conSede(handler);
