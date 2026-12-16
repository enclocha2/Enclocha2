// CARTA PARA CLIENTES (página pública /carta, sin login)
// GET    /api/carta                 → todo lo que se vende, con precios, sabores y qué tiene foto
// GET    /api/carta?foto=CLAVE&v=N  → la foto (sin fondo) de una cosa de la carta
// PUT    /api/carta  { clave, foto } → subir/cambiar la foto        (Stiv o quien maneja Productos)
// DELETE /api/carta?clave=CLAVE      → quitar la foto (vuelve al dibujo)
// PATCH  /api/carta  { clave, oculto } → mostrar u ocultar algo de la carta
// PATCH  /api/carta  { activa }        → encender / apagar la carta para clientes (apagada por defecto)
// GET    /api/carta?ed=1 → versión para la app (Stiv), sin caché · GET /api/carta?estado=1 → { activa }
// CLAVE: t:<presentación> · s:<sabor> · x:<adicional> · p:<producto>
import { SECCIONES, esStiv } from '../catalog.js';
import { configActual, leerCarta, guardarCarta, leerFotoCarta, guardarFotoCarta, borrarFotoCarta, limitar, leerDiasAbiertos } from './_lib/store.js';
import { sesion } from './_lib/auth.js';
import { conSede, sedesCache } from './_lib/sede.js';
import { sedeActual } from './_lib/store.js';
import { jornadaActual } from '../fechas.js';

const CLAVE = /^[tsxp]:[a-z0-9-]{1,48}$/;
const FOTO = /^data:image\/(png|webp);base64,[A-Za-z0-9+/=]+$/;
const MAX_FOTO = 900_000; // ~650 KB de imagen
const leer = (req) => (typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {});
const ip = (req) => String(req.headers?.['x-forwarded-for'] || req.socket?.remoteAddress || 'x').split(',')[0].trim();

// Lo que sale en la carta (no sale: lo inactivo, lo que no tiene precio, ni "Otros" que se escribe a mano)
// Promociones (secciones "Promociones" y "Jueves", o nombre/categoría con "promo", "2x1" o "jueves"): NO salen hasta que Stiv las activa.
// Lo que nunca sale en la carta de clientes (se sigue vendiendo en Tomar pedido)
const NO_CARTA = /jeringa/i;
const ES_PROMO = /promo|2\s*x\s*1|jueves/i; // los jueves también se activan a mano
function armarCarta(cfg, carta, editor) {
  const oc = new Set(carta.ocultos), act = new Set(carta.activas);
  const promos = [];
  const marca = (clave, o, promo, donde) => {
    const it = { ...o, clave, foto: carta.fotos[clave] || 0, ...(oc.has(clave) ? { oculto: true } : {}) };
    if (promo) { const activa = act.has(clave) && !oc.has(clave); promos.push({ clave, nombre: o.nombre, precio: o.precio, donde, activa }); if (!activa) return null; delete it.oculto; it.promo = true; }
    return it;
  };
  const ver = (o) => o && (editor || !o.oculto);
  const secciones = SECCIONES.map((sec) => ({
    nombre: sec,
    items: cfg.tamanos.filter((t) => t.activo && t.precio > 0 && (t.seccion || 'Tamaños') === sec)
      .map((t) => marca('t:' + t.id, { id: t.id, nombre: t.nombre, precio: t.precio }, ES_PROMO.test(sec) || ES_PROMO.test(t.nombre), 'Granizados · ' + sec)).filter(ver),
  })).filter((s) => s.items.length);
  const usadas = new Set(cfg.productos.map((p) => p.categoria));
  const out = {
    granizados: secciones,
    sabores: cfg.sabores.filter((s) => s.activo).map((s) => marca('s:' + s.id, { id: s.id, nombre: s.nombre })).filter(ver),
    adicionales: cfg.toppings.filter((t) => t.activo && t.precio > 0 && !NO_CARTA.test(t.nombre)).map((t) => marca('x:' + t.id, { id: t.id, nombre: t.nombre, grupo: t.grupo, precio: t.precio })).filter(ver),
    categorias: cfg.categorias.filter((c) => usadas.has(c.id)).map((c) => ({
      id: c.id, nombre: c.nombre, icono: c.icono,
      items: cfg.productos.filter((p) => p.categoria === c.id && p.activo && p.precio > 0 && p.id !== 'otro' && !NO_CARTA.test(p.nombre))
        .map((p) => marca('p:' + p.id, { id: p.id, nombre: p.nombre, precio: p.precio }, ES_PROMO.test(c.nombre) || ES_PROMO.test(p.nombre), c.nombre)).filter(ver),
    })).filter((c) => c.items.length),
  };
  if (editor) out.promos = promos; // solo Stiv: la lista para prender o apagar cada promoción
  return out;
}

async function handler(req, res) {
  const q = req.query || Object.fromEntries(new URL(req.url, 'http://x').searchParams);
  try {
    if (req.method === 'GET' && q.foto) {
      if (!CLAVE.test(q.foto)) return res.status(404).json({ error: 'No hay foto' });
      const data = await leerFotoCarta(q.foto);
      if (!data) return res.status(404).json({ error: 'No hay foto' });
      const m = /^data:([^;]+);base64,(.*)$/.exec(data);
      res.setHeader('Content-Type', m[1]);
      res.setHeader('Cache-Control', q.v ? 'public, max-age=31536000, s-maxage=31536000, immutable' : 'no-cache'); // ?v cambia cuando se cambia la foto
      return res.status(200).send(Buffer.from(m[2], 'base64'));
    }

    // ---- Carta pública (clientes): sin sesión y guardada en la red de Vercel para gastar casi nada ----
    // Apagada: responde "cerrada" con 1 sola lectura, y Vercel guarda esa respuesta 1 minuto (no vuelve a llamar).
    // Encendida: Vercel la guarda 1 minuto (si 50 personas la abren a la vez, se calcula 1 vez).
    if (req.method === 'GET' && !('ed' in q) && !('estado' in q)) {
      const carta = await leerCarta();
      const cache = (seg) => { res.setHeader('Cache-Control', `public, max-age=20, s-maxage=${seg}, stale-while-revalidate=30`); res.setHeader('Vercel-CDN-Cache-Control', `max-age=${seg}`); };
      if (!carta.activa) { cache(60); return res.status(200).json({ cerrada: true }); }
      if (!(await limitar(`carta:${ip(req)}`, 300, 600))) { res.setHeader('Cache-Control', 'no-store'); return res.status(429).json({ error: 'Demasiadas consultas, espera un momento' }); }
      const [cfg, dias, sedes] = await Promise.all([configActual(), leerDiasAbiertos(), sedesCache()]);
      const s = sedes.find((x) => x.id === sedeActual());
      cache(60);
      return res.status(200).json({
        ...armarCarta(cfg, carta, false), editor: false,
        hoyAtendemos: dias.includes(jornadaActual()),
        sede: s ? { nombre: s.nombre, direccion: s.direccion || '', principal: !!s.principal } : null,
      });
    }

    // ---- Desde la app (Stiv / Productos): sin caché, con botones de edición ----
    res.setHeader('Cache-Control', 'no-store');
    const yo = await sesion(req).catch(() => null);
    const editor = !!yo && (esStiv(yo.usuario) || yo.puede('productos'));

    if (req.method === 'GET') {
      if ('estado' in q) { if (!editor) return res.status(yo ? 403 : 401).json({ error: 'Sin permiso' }); return res.status(200).json({ activa: !!(await leerCarta()).activa }); }
      if (!(await limitar(`carta:${ip(req)}`, 300, 600))) return res.status(429).json({ error: 'Demasiadas consultas, espera un momento' });
      const [cfg, carta, dias, sedes] = await Promise.all([configActual(), leerCarta(), leerDiasAbiertos(), sedesCache()]);
      const s = sedes.find((x) => x.id === sedeActual());
      return res.status(200).json({
        ...armarCarta(cfg, carta, editor), editor, activa: !!carta.activa,
        hoyAtendemos: dias.includes(jornadaActual()),
        sede: s ? { nombre: s.nombre, direccion: s.direccion || '', principal: !!s.principal } : null,
      });
    }

    if (!editor) return res.status(yo ? 403 : 401).json({ error: 'Solo Stiv o quien maneja Productos puede cambiar la carta' });
    if (req.method === 'PATCH' && typeof leer(req).activa === 'boolean') { // encender o apagar la carta para clientes
      const carta = await leerCarta(); carta.activa = leer(req).activa; await guardarCarta(carta);
      return res.status(200).json({ ok: true, activa: carta.activa });
    }
    const b = req.method === 'DELETE' ? q : leer(req);
    if (!CLAVE.test(b.clave || '')) return res.status(400).json({ error: 'No se sabe qué cosa de la carta es' });
    const carta = await leerCarta();

    if (req.method === 'PUT') {
      const foto = String(b.foto || '');
      if (!FOTO.test(foto)) return res.status(400).json({ error: 'La foto no es válida (PNG o WEBP)' });
      if (foto.length > MAX_FOTO) return res.status(400).json({ error: 'La foto es muy pesada, prueba con una más pequeña' });
      await guardarFotoCarta(b.clave, foto);
      carta.fotos[b.clave] = Date.now();
      await guardarCarta(carta);
      return res.status(200).json({ ok: true, foto: carta.fotos[b.clave] });
    }
    if (req.method === 'DELETE') {
      await borrarFotoCarta(b.clave);
      delete carta.fotos[b.clave];
      await guardarCarta(carta);
      return res.status(200).json({ ok: true });
    }
    if (req.method === 'PATCH') {
      carta.ocultos = carta.ocultos.filter((c) => c !== b.clave);
      carta.activas = carta.activas.filter((c) => c !== b.clave);
      if (b.oculto) carta.ocultos.push(b.clave); else carta.activas.push(b.clave); // "activas" = promociones encendidas
      await guardarCarta(carta);
      return res.status(200).json({ ok: true, oculto: !!b.oculto });
    }
    res.setHeader('Allow', 'GET, PUT, PATCH, DELETE');
    return res.status(405).json({ error: 'Método no permitido' });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: 'Error del servidor' });
  }
}

export default conSede(handler, true);
