// API PÚBLICA para la hoja de domicilios (clientes, sin login).
// GET  /api/publico            → menú de granizados + si estamos abiertos + datos de pago
// GET  /api/publico?seguir=ID&t=TOKEN → estado de un pedido
// POST /api/publico            → crear pedido a domicilio
import { randomUUID, randomBytes } from 'node:crypto';
import { agruparCuentas, cuentaDe, vistaItem, armarItem, consumoDe, SECCIONES, faltantes, distanciaKm, tarifaPorKm, coordValida, itemBase, recetaDe, sinReutilizables, stockDisponible, prestamoDe } from '../catalog.js';
import { listar, configActual, siguienteNumero, guardar, obtener, leerAjustes, leerInventario, moverStock, limitar, leerStock, leerPrestados, moverPrestados, leerDiasAbiertos } from './_lib/store.js';
import { horarioDe, jornadaActual, horaJornada, textoHorario, hoy } from '../fechas.js';
import { DOM_DEFECTO } from './ajustes.js';
import { conSede, sedesCache } from './_lib/sede.js';
import { firmaCuenta } from './_lib/auth.js';
import { sedeActual } from './_lib/store.js';
const nombreSede = async () => { const s = (await sedesCache()).find((x) => x.id === sedeActual()); return s ? { id: s.id, nombre: s.nombre, direccion: s.direccion || '', principal: !!s.principal } : null; };

const txt = (s, n) => String(s ?? '').trim().slice(0, n);
const leer = (req) => (typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {});
const ip = (req) => String(req.headers?.['x-forwarded-for'] || req.socket?.remoteAddress || 'x').split(',')[0].trim();
const SECCIONES_DOMICILIO = SECCIONES.filter((s) => s !== 'Recargas'); // las recargas son para el vaso en el local

// Valor del domicilio según la ubicación del cliente (o su barrio). Devuelve { valor, km, zona } o { error }.
function cotizar(dom, { ubicacion, zona }) {
  if (coordValida(ubicacion) && dom.local && dom.tarifas?.length) {
    const km = Math.round(distanciaKm(dom.local, { lat: +ubicacion.lat, lng: +ubicacion.lng }) * 10) / 10;
    const valor = tarifaPorKm(km, dom.tarifas);
    if (valor === null) {
      const max = Math.max(...dom.tarifas.map((t) => t.hastaKm));
      return { error: `Estás a ${km.toLocaleString('es-CO')} km y solo llevamos hasta ${max.toLocaleString('es-CO')} km. 😔`, fuera: true, km };
    }
    return { valor, km };
  }
  if (zona) {
    const z = (dom.zonas || []).find((x) => x.nombre.toLowerCase() === String(zona).toLowerCase());
    if (z) return { valor: z.valor, zona: z.nombre };
    return { error: 'Escoge un barrio de la lista' };
  }
  return { error: 'Comparte tu ubicación para calcular el domicilio' };
}
const configurado = (dom) => (dom.local && dom.tarifas?.length) || dom.zonas?.length;

function estadoAbierto(dom, abiertos = []) {
  // sin activar la jornada ("Hoy se trabaja"), no se reciben domicilios
  if (dom.activo && !abiertos.includes(jornadaActual())) return { abierto: false, motivo: dom.mensajeCerrado || 'Hoy no estamos atendiendo. ¡Te esperamos en la próxima jornada!' };
  if (!dom.activo) return { abierto: false, motivo: dom.mensaje || 'Por ahora no estamos recibiendo domicilios.' };
  if (!configurado(dom)) return { abierto: false, motivo: 'Estamos configurando los domicilios. Vuelve pronto.' };
  if (!dom.soloEnHorario) return { abierto: true };
  const j = jornadaActual(), h = horarioDe(j), ahora = horaJornada(Date.now());
  if (!h) return { abierto: true }; // día sin horario programado pero activado a mano
  if (ahora >= h.abre && ahora < h.cierra) return { abierto: true, horario: textoHorario(j) };
  return { abierto: false, motivo: 'Estamos cerrados en este momento. Atendemos jueves a domingo y lunes festivos desde las 4:00 p. m.' };
}

async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const q = req.query || Object.fromEntries(new URL(req.url, 'http://x').searchParams);
    const ajustes = await leerAjustes();
    const dom = { ...DOM_DEFECTO, ...(ajustes.domicilio || {}) };

    // GET ?lat=..&lng=..  o  ?zona=..  → cuánto vale el domicilio
    if (req.method === 'GET' && (q.lat || q.zona)) {
      if (!(await limitar(`cot:${ip(req)}`, 60, 600))) return res.status(429).json({ error: 'Demasiadas consultas, espera un momento' });
      const c = cotizar(dom, { ubicacion: q.lat ? { lat: q.lat, lng: q.lng } : null, zona: q.zona });
      return res.status(c.error ? 400 : 200).json(c);
    }

    // GET ?cuenta=ID&t=CLAVE → lo que lleva pedido una persona (QR de su cuenta): rondas, total, pagado y lo que debe
    if (req.method === 'GET' && q.cuenta) {
      if (!(await limitar(`cta:${ip(req)}`, 240, 600))) return res.status(429).json({ error: 'Demasiadas consultas, espera un momento' });
      const id = String(q.cuenta).slice(0, 60);
      if (!q.t || String(q.t) !== firmaCuenta(id)) return res.status(404).json({ error: 'No encontramos esta cuenta' });
      const c = agruparCuentas((await listar(300)).filter((p) => cuentaDe(p) === id))[0];
      if (!c) return res.status(404).json({ error: 'Esta cuenta ya no está disponible' });
      const detalle = (i) => { const d = vistaItem(i); return d.esGranizado ? `${d.tam} · ${d.sabores.join(' + ')}${d.adicionales.length ? ' · ➕ ' + d.adicionales.join(', ') : ''}` : d.nombre; };
      return res.status(200).json({
        cliente: c.cliente, desde: c.desde, total: c.total, pagado: c.pagado, pendiente: c.pendiente,
        abonos: c.abonos.map((x) => ({ valor: x.valor, metodo: x.metodo, en: x.en })),
        rondas: c.rondas.map(({ n, pedido: p }) => ({
          n, numero: p.numero, hora: p.creado, total: p.total, pagado: !!p.pago?.pagado,
          metodo: p.pago?.pagado ? p.pago.metodo : null,
          items: [...p.items.map((i) => ({ icono: i.tipo === 'producto' ? i.icono || '🛒' : '🍧', cantidad: i.cantidad || 1, nombre: detalle(i), subtotal: i.subtotal || 0 })),
            ...(p.domicilio?.costo ? [{ icono: '🛵', cantidad: 1, nombre: 'Domicilio', subtotal: p.domicilio.costo }] : [])],
        })),
        qr: c.pendiente ? ajustes.qr || null : null, qrTexto: c.pendiente ? ajustes.qrTexto || '' : '',
        sede: await nombreSede(), ahora: Date.now(),
      });
    }

    if (req.method === 'GET' && q.seguir) {
      if (!(await limitar(`seg:${ip(req)}`, 120, 600))) return res.status(429).json({ error: 'Demasiadas consultas, espera un momento' });
      const p = await obtener(String(q.seguir));
      if (!p || p.tipo !== 'domicilio' || p.domicilio?.token !== q.t) return res.status(404).json({ error: 'Pedido no encontrado' });
      return res.status(200).json({ numero: p.numero, estado: p.estado, total: p.total, cliente: p.cliente, creado: p.creado, pagado: !!p.pago?.pagado, recoger: !!p.domicilio?.recoger });
    }

    if (req.method === 'GET') {
      const cfg = await configActual();
      const tamanos = cfg.tamanos.filter((t) => t.activo && t.precio && SECCIONES_DOMICILIO.includes(t.seccion || 'Tamaños'));
      // Lo que está agotado según el inventario (para mostrarlo bloqueado)
      const [inventario, stockBruto, prestados] = await Promise.all([leerInventario(), leerStock(), leerPrestados()]);
      const stock = stockDisponible(stockBruto, inventario, prestados);
      const agotado = (tipo, id) => inventario.some((it) => it.activo !== false && (it.reglas || []).some((r) => r.tipo === tipo && r.id === id && (stock[it.id] || 0) < (r.cantidad || 1)));
      const granizadoAgotado = inventario.some((it) => it.activo !== false && (it.reglas || []).some((r) => r.tipo === 'granizado' && (stock[it.id] || 0) < (r.cantidad || 1)));
      const sinStock = (t) => faltantes(consumoDe([itemBase(t, cfg)], inventario, { llevar: true }), stock, inventario).length > 0; // vasos, pitillos, cerveza incluida
      const agotados = {
        tamanos: granizadoAgotado ? tamanos.map((t) => t.id) : tamanos.filter((t) => agotado('tamano', t.id) || sinStock(t)).map((t) => t.id),
        toppings: cfg.toppings.filter((t) => t.activo && agotado('topping', t.id)).map((t) => t.id),
      };
      return res.status(200).json({
        ...estadoAbierto(dom, await leerDiasAbiertos()), diasAbiertos: (await leerDiasAbiertos()).filter((d) => d >= jornadaActual()),
        // las cervezas que van incluidas (Coronita de la pecera, Corona de la nevera)
        menu: { tamanos, sabores: cfg.sabores.filter((s) => s.activo), toppings: cfg.toppings.filter((t) => t.activo),
          productos: cfg.productos.filter((p) => tamanos.some((t) => recetaDe(t, cfg).producto === p.id)).map(({ id, nombre, categoria, usa, sinInventario }) => ({ id, nombre, categoria, activo: true, precio: 1, ...(usa ? { usa } : {}), ...(sinInventario ? { sinInventario } : {}) })) },
        agotados,
        domicilio: {
          minimo: dom.minimo, mensaje: dom.mensaje, whatsapp: dom.whatsapp,
          porUbicacion: !!(dom.local && dom.tarifas?.length),
          maxKm: dom.tarifas?.length ? Math.max(...dom.tarifas.map((t) => t.hastaKm)) : null,
          zonas: (dom.zonas || []).map((z) => ({ nombre: z.nombre, valor: z.valor })),
        },
        qr: ajustes.qr || null, qrTexto: ajustes.qrTexto || '',
        sede: await nombreSede(),
      });
    }

    if (req.method === 'POST') {
      const b = leer(req);
      if (b.web) return res.status(201).json({ ok: true }); // campo trampa para robots
      if (!(await limitar(`dom:${ip(req)}`, 5, 1800))) return res.status(429).json({ error: 'Ya enviaste varios pedidos. Si necesitas algo más, escríbenos.' });
      const est = estadoAbierto(dom, await leerDiasAbiertos());
      if (!est.abierto) return res.status(400).json({ error: est.motivo });

      // ¿A domicilio o lo recoge en el punto? (recoger: sin dirección, sin valor de domicilio, sin pedido mínimo)
      const recoger = b.entrega === 'recoger';
      const cliente = txt(b.cliente, 60);
      const telefono = String(b.telefono || '').replace(/[^0-9]/g, '');
      const direccion = recoger ? '' : txt(b.direccion, 120);
      if (!cliente) return res.status(400).json({ error: 'Escribe tu nombre' });
      if (telefono.length < 7 || telefono.length > 12) return res.status(400).json({ error: 'Escribe un número de celular válido' });
      if (!recoger && direccion.length < 5) return res.status(400).json({ error: 'Escribe tu dirección completa' });

      const cfg = await configActual();
      const raw = Array.isArray(b.items) ? b.items.slice(0, 20) : [];
      if (!raw.length) return res.status(400).json({ error: 'Tu pedido está vacío' });
      let items;
      try {
        items = raw.map((i) => {
          if (i.tipo !== 'granizado') throw new Error('Solo se pueden pedir granizados');
          const it = armarItem(i, cfg);
          const t = cfg.tamanos.find((x) => x.id === it.tamano);
          if (!SECCIONES_DOMICILIO.includes(t?.seccion || 'Tamaños')) throw new Error(`"${t?.nombre}" no está disponible a domicilio`);
          return it;
        });
      } catch (e) { return res.status(400).json({ error: e.message }); }

      const subtotal = items.reduce((s, i) => s + i.subtotal, 0);
      if (!recoger && dom.minimo && subtotal < dom.minimo) return res.status(400).json({ error: `El pedido mínimo a domicilio es de $${dom.minimo.toLocaleString('es-CO')}` });
      // El valor del domicilio lo calcula el servidor con la ubicación (o el barrio) del cliente
      const cot = recoger ? { valor: 0 } : cotizar(dom, { ubicacion: b.ubicacion, zona: b.zona });
      if (cot.error) return res.status(400).json({ error: cot.error });
      const metodo = b.pago?.metodo === 'transferencia' ? 'transferencia' : 'efectivo';
      const total = subtotal + cot.valor;
      const pagaCon = metodo === 'efectivo' ? Math.max(0, Math.round(Number(b.pago?.pagaCon) || 0)) : 0;
      if (pagaCon && pagaCon < total) return res.status(400).json({ error: 'El valor con el que pagas es menor que el total' });

      const inventario = await leerInventario();
      const consumo = consumoDe(items, inventario, { llevar: true }); // a domicilio: lleva tapas
      const [stockAct, prestados] = await Promise.all([leerStock(), leerPrestados()]);
      const falta = faltantes(consumo, stockDisponible(stockAct, inventario, prestados), inventario);
      if (falta.length) return res.status(400).json({ error: `Lo sentimos, se nos acabó: ${falta.map((x) => x.nombre).join(', ')}. Cambia tu pedido.` });

      const t = Date.now(), id = randomUUID();
      const pedido = {
        id, cuenta: id, tipo: 'domicilio',
        numero: await siguienteNumero(),
        cliente, items, total, estado: 'nuevo',
        pago: { ahora: false, metodo, pagado: false },
        domicilio: {
          ...(recoger ? { recoger: true } : {}),
          telefono, direccion, barrio: recoger ? '' : txt(b.barrio, 60), referencia: recoger ? '' : txt(b.referencia, 120),
          costo: cot.valor, km: cot.km ?? null, zona: cot.zona || null,
          ubicacion: !recoger && cot.km != null ? { lat: +b.ubicacion.lat, lng: +b.ubicacion.lng, precision: Math.round(Number(b.ubicacion.precision) || 0) || null } : null,
          pagaCon, nota: txt(b.nota, 200), token: randomBytes(12).toString('hex'),
        },
        tomadoPor: '🛵 Web', creado: t,
        historial: [{ accion: 'tomado', usuario: '🛵 Cliente (web)', en: t }],
      };
      pedido.inventario = sinReutilizables(consumo, inventario); // las peceras de vidrio no se descuentan…
      const prestamo = prestamoDe(consumo, inventario);           // …quedan prestadas hasta que vuelvan
      if (Object.keys(prestamo).length) { pedido.prestamo = prestamo; await moverPrestados(prestamo); }
      pedido.llevar = true;
      await guardar(pedido);
      await moverStock(pedido.inventario, { tipo: 'venta', pedido: pedido.numero, cliente, usuario: '🛵 Web' });
      return res.status(201).json({ id, token: pedido.domicilio.token, numero: pedido.numero, total });
    }

    res.setHeader('Allow', 'GET, POST');
    return res.status(405).json({ error: 'Método no permitido' });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: 'Error del servidor' });
  }
}

export default conSede(handler, true);
