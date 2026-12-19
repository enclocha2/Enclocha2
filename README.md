# 🍧 Enclocha 2 Granizados – App de pedidos (v112)

| Ruta | Qué es |
|---|---|
| `/` | **Menú principal** (resumen del día) |
| `/tomar` | Tomar pedido: granizados (varios diferentes), cervezas, licor y demás categorías |
| `/cuentas` | Cuentas abiertas: pedidos sin pagar por persona, agregar algo más y cobrar todo junto |
| `/cierre` | Cierre de caja por jornada: conteo de billetes, gastos, transferencias, cuadre e historial |
| `/presupuesto` | Presupuesto del mes para compras y gastos: cuánto queda y desde cuándo se paga con las ventas |
| `/compras` | Compras de insumos (las pagadas con plata de la caja se descuentan solas en el cierre) |
| `/gastos` | Gastos fijos: arriendo, servicios, sueldos… y control de pagos por mes |
| `/inventario` | Inventario: stock, descuentos automáticos al vender, entradas por compras, conteo físico, daños |
| `/domicilio` | **Página pública para clientes** (sin login): pedir granizados a domicilio y seguir el pedido |
| `/ventas` | Historial de ventas (todo lo cobrado), filtros y descarga para Excel |
| `/reportes` | Ventas por día, semana, mes y año · efectivo vs transferencia · lo más vendido |
| `/pedidos` | Hoja de pedidos en tiempo real con sonido, cobros y resumen |
| `/productos` | Sabores disponibles, productos, precios, tamaños, toppings y categorías |
| `/login` | Ingreso |

## Usuarios, roles y permisos
**Roles editables (v20):** en Inicio → Roles puedes crear roles nuevos (nombre, ícono y permisos), cambiar los permisos de cualquier rol o borrarlo si nadie lo tiene. En la tabla "¿Qué puede hacer cada rol?" tocas una celda para dar o quitar un permiso al instante. Los cambios aplican de una a todos los usuarios de ese rol (menos a quien tenga permisos personalizados). El Administrador es fijo: siempre tiene todo y no se borra (solo se le cambia nombre o ícono). Los roles se guardan en la base de datos (clave `roles`) y se leen junto con los usuarios en una sola operación.
- Los usuarios están en la base de datos (contraseñas cifradas). La primera vez se crean solos con Stiv, Angel, John y Fofi
  (o lo que diga la variable `USUARIOS`); después **se administran en Inicio → 👥 Usuarios** y esa variable ya no se usa.
- Roles: 👑 Administrador (todo) · 💵 Cajero · 🧾 Vendedor · 🍧 Preparación. A cada persona se le pueden personalizar los permisos.
- La app respeta los permisos en el menú, los botones y el servidor (si no tiene permiso, el servidor lo rechaza).
- Desactivar a alguien o cambiarle la clave cierra sus sesiones abiertas. Siempre debe quedar al menos un usuario que administre usuarios.

## Productos
- Granizados: además de 8/12/16/20 oz hay Promociones, Recargas, Jueves, Pecera y Nevera
  (Productos → Presentaciones y toppings). Arrancan en $0: ponles precio.
- La primera vez carga los sabores, cervezas y licores de fábrica. **Cervezas y licor arrancan en $0**:
  ponles precio en Productos (salen en amarillo). Los que no tienen precio aparecen en gris y no se pueden vender.
- Todo cambio se guarda con el botón **💾 Guardar cambios**.
- Los pedidos guardan el precio del momento: si cambias un precio, los pedidos viejos no se alteran.

## Estructura
```
catalog.js          ← catálogo inicial y reglas de precio
index.html          ← menú
tomar.html          ← tomar pedido
pedidos.html        ← hoja de pedidos
productos.html      ← administración de productos
login.html, sesion.js, styles.css
api/pedidos.js      ← pedidos
api/catalogo.js     ← leer/guardar productos
api/login.js        ← sesión
api/_lib/auth.js    ← usuarios, admins
api/_lib/store.js   ← Upstash Redis
```

## Cuentas abiertas
- Si alguien no ha pagado y pide algo más: en **Tomar pedido** escribe su nombre → sale
  "💳 tiene cuenta abierta → Agregar a su cuenta". O desde **Cuentas abiertas → ➕ Agregar algo más**.
- Lo nuevo entra como pedido aparte (cocina lo ve y suena) pero ligado a la misma cuenta.
- Al cobrar (en Cuentas o en Pedidos) se cobran **todos** los pedidos pendientes de esa cuenta.

## Ventas y reportes
- Una **venta** es un pedido cobrado. Se registra al marcarlo pagado (y se quita si se deshace el cobro o se cancela).
- Las ventas se guardan para siempre; los pedidos completos, 120 días.
- Ventas y Reportes solo los ven los administradores (variable `ADMINS`; si no existe, todos).

### Reporte mensual: ventas vs gastos (v20)
En **Reportes → 📈 Mensual** (requiere permiso de reportes; datos de `/api/ventas?r=estadisticas&mes=AAAA-MM`):
- Ventas, gastos (compras + gastos fijos pagados + gastos del cierre), utilidad, margen, cantidad, ticket promedio, promedio por jornada y jornadas trabajadas.
- Cada número se compara con el mes anterior. Si es el mes en curso, se compara **hasta el mismo día** del mes anterior.
- Frases automáticas: comparación con el mes anterior y con el mismo mes del año pasado, proyección de cierre de mes, cuánto se llevan los gastos, mejor día de la semana, hora pico, producto estrella, mejor jornada, efectivo vs transferencia y domicilios.
- Tarjeta **🛒 Compras vs ventas**: % de las ventas que se va en compras, ventas − compras, promedio de 12 meses y tabla por mes con lo que más se compró.
- Gráfica de 12 meses de ventas vs gastos (toca un mes para verlo), tabla, promedio por día de la semana, en qué se fue la plata, lo más vendido y horas con más ventas.

## QR de transferencia
Menú → **QR de pago**: sube la imagen del QR y un texto opcional (ej. número de Nequi).
Aparece al escoger "Transferencia" al tomar el pedido, al cobrar en Cuentas, y con el botón **📲 QR**.

## Consumo de la base de datos (plan gratis Upstash: 500.000 operaciones/mes)
**Fuera de horario la app no consulta sola**: solo desde la hora de abrir (4:00 p. m.) hasta 2 h después de cerrar
(ej. sábado 4:00 p. m. – 4:00 a. m.; lunes a miércoles sin festivo, nada). Fuera de eso cada pantalla carga una vez
al abrirla y muestra "🌙 Fuera de horario · 🔄 Revisar ahora". Se reactiva sola a la hora (márgenes en `fechas.js`).

Las pantallas solo descargan pedidos cuando hay cambios. La hoja de Pedidos revisa cada 4 s
(≈ 260.000 operaciones/mes si está abierta 12 h diarias). Revisa el consumo en Upstash → Usage.

## Jornadas y horario
| Día | Horario |
|---|---|
| Jueves | 4 p. m. – 12 a. m. |
| Viernes | 4 p. m. – 1 a. m. |
| Sábado | 4 p. m. – 2 a. m. |
| Domingo | 4 p. m. – 12 a. m. (hasta 1 a. m. si el lunes es festivo) |
| Lunes festivo | 4 p. m. – 12 a. m. |

- Cada venta pertenece a la **jornada** en que se abrió: lo vendido entre 12:00 a. m. y 5:59 a. m. cuenta para el día anterior.
- Los festivos de Colombia se calculan solos (Ley Emiliani). El horario está en `fechas.js` → `horarioDe()`.

## Cierre de caja
1. Escoge la jornada (por defecto la actual; el menú avisa si falta cerrar la de ayer).
2. Base inicial (se sugiere la base que dejó el cierre anterior) + conteo de billetes y monedas.
3. Gastos pagados con plata de la caja.
4. Transferencias que realmente llegaron (Nequi / banco).
5. La app calcula: **Debería haber = base + ventas en efectivo − gastos** y muestra si cuadra, sobra o falta.
   También el efectivo para retirar = contado − base que se deja.
- Los pedidos sin cobrar no entran al cierre (se avisa). Si algo se cobra después de cerrar, avisa que hay que volver a guardar.
- Se puede imprimir / guardar en PDF. El conteo se guarda como borrador en el navegador mientras no se guarde el cierre.

## Compras y gastos fijos
- **Compras**: cualquier usuario registra; solo administradores editan/borran. "Plata de la caja" → se descuenta en el cierre de esa jornada.
- **Gastos fijos** (solo administradores): define cada gasto (valor por pago, periodicidad, día de pago) y registra los pagos de cada mes.
- **Reportes → Mes / Año** muestra el balance: ventas − compras − gastos fijos pagados = utilidad.

## Navegación
Barra fija en todas las pantallas: abajo en el celular (Inicio, Tomar, Pedidos, Cuentas, Más) y a la izquierda en el computador.
El inicio muestra las acciones principales, los números de la jornada y los **pendientes** (cuentas abiertas, inventario bajo, cierre sin hacer, gastos vencidos, productos sin precio).

## Inventario
- "✨ Crear inventario base" arma los ítems desde los productos (cervezas/licor, vasos por tamaño, toppings, pitillos, hielo). Luego haz un **📋 Conteo físico** para poner el stock real.
- **Reglas**: qué se descuenta solo al vender (producto, tamaño de granizado, topping o cualquier granizado) y cuánto.
- Al cancelar un pedido, lo descontado vuelve. Las compras pueden sumar al inventario (campo "¿Entra al inventario?").
- **Lo agotado no se puede vender**: Tomar pedido lo bloquea (contando lo que ya está en el carrito) y el servidor también lo rechaza. La página de domicilios lo oculta.
- **Empaques**: cada ítem puede tener empaques (bolsa x100, caja x30, media caja x15...). Al comprar, registrar entradas o hacer conteo físico se escoge el empaque y se convierte a unidades.
  Sugeridos: aros/gusanos bolsa 100 · paleta sandía 50 · paleta chamoy 40 · bandera 520 · pitillos 250 · cervezas caja 30 / media 15 · Corona y Coronita caja 24 · sodas paca 24 / 48.

## Domicilios (clientes)
- Actívalos en Productos → 🛵 Domicilios: ubicación del negocio, **valor por distancia** (ej. hasta 1 km $2.000, hasta 2 km $3.000…), barrios con precio fijo (opcional), pedido mínimo, solo en horario, WhatsApp y mensaje. Ahí está el link para compartir.
- El cliente **primero comparte su ubicación**: la app calcula la distancia (en línea recta) y el valor del domicilio. Si está más lejos del último rango, sale "fuera de cobertura". Si no quiere compartirla, escoge su barrio de la lista. Sin una de las dos no puede pedir (el servidor también lo valida).
- En Pedidos sale "🗺️ Cómo llegar" (Google Maps directo a la ubicación del cliente) y la distancia.
- Los clientes solo ven `/domicilio`: arman sus granizados, ponen dirección y pagan en efectivo (con cuánto pagan) o transferencia (ven el QR).
- El pedido llega a Pedidos con sonido y la etiqueta 🛵 DOMICILIO. Flujo: Preparar → 🛵 Salió → Entregado. El cliente ve el estado en su página.
- Límite de 5 pedidos cada 30 min por conexión para evitar abusos.

## Presupuesto del mes
- Cada mes arranca con un presupuesto (se puede dejar el mismo para todos los meses).
- Lo gastan, en orden de fecha: compras y gastos de caja anotados en el cierre.
- **Los gastos fijos NO usan el presupuesto**: siempre se pagan con las ventas del mes (aparecen en la lista, pero no descuentan el presupuesto).
- Cuando se agota, lo demás se marca como "pagado con las ventas del mes" y se muestra desde qué gasto/fecha pasó.
- Compras e Inicio muestran cuánto queda; al registrar una compra que no alcanza, avisa cuánto sale de las ventas.

## Sedes (v22)
- La sede principal es **Enclocha 2 San Pío** y conserva todo lo que ya existía (usa las mismas llaves de la base de datos).
- Se crean en **Usuarios → 🏢 Sedes** (permiso "Crear y editar sedes"). Una sede nueva arranca vacía.
- **Compartido** entre sedes: menú, precios, sabores, usuarios y roles.
- **Compartido** también (todo lo que se configura): la lista de ítems del inventario (nombres, unidades, empaques, reglas, tapas, peceras), el QR de pago y la configuración de domicilios (tarifas, barrios, mínimo, WhatsApp, modo). Solo la **ubicación del local** es de cada sede.
- **Separado** por sede: pedidos, ventas, cierre de caja, cantidades del inventario (stock, movimientos, peceras prestadas), compras, gastos fijos, presupuesto y domicilios (cada sede tiene su link `/domicilio?sede=<id>`; la principal es `/domicilio`). Si una sede no tiene QR propio usa el de San Pío.
- Usuario con sede asignada: solo trabaja en esa sede. Usuario en "Todas": escoge la sede en el menú (se guarda en la cookie `sede`).
- Reportes → Mensual muestra la comparación por sede (para quien no está fijo en una sede).
- En la base de datos, las sedes nuevas usan llaves con prefijo `s:<sede>:`.

## Límite de funciones de Vercel (plan Hobby: máximo 12)
Cada archivo dentro de `api/` (menos `api/_lib/`) cuenta como una función. La app usa **10**:
- `/api/compras?r=gastosfijos` y `/api/compras?r=presupuesto` (código en `api/_lib/gastosfijos.js` y `api/_lib/presupuesto.js`)
- `/api/ventas?r=estadisticas` (código en `api/_lib/estadisticas.js`)
- `/api/usuarios?r=roles` (roles)
Si agregas más endpoints, mételos así para no pasar de 12.

## v50 · Proveedores y facturas
- **Proveedores** (menú → Caja y dinero → 🚚 Proveedores): nombre/razón social, NIT, teléfono, contacto y nota. El NIT no se puede repetir. Son los mismos para todas las sedes.
- En **Compras**, "¿A quién se le compró?": por defecto *🏪 Tienda de barrio* (no hay que llenar nada); o se escoge un proveedor fijo (queda guardado nombre + NIT en la compra). Se puede registrar uno nuevo ahí mismo.
- **Foto o scan de la factura** (JPG/PNG/PDF): se adjunta al registrar o después con "📎 Adjuntar factura". Las fotos se achican en el celular (máx. 1600 px) antes de subir; PDF máx. 700 KB. Se guardan por sede en Redis (`factura:archivo:<id>`).
- La lista de compras sale **separada por compra/factura**: cada tarjeta con proveedor, NIT, fecha, pago, total y sus productos. Filtro por proveedor y el Excel trae # de compra, NIT y si tiene factura.

## v51 · Compras más cómoda y Costos
- Compras dividida en pestañas: **➕ Registrar**, **🧾 Compras** (por factura), **📊 Resumen** (por insumo, categoría, proveedor y homologar) y **💲 Costos**.
- Registrar: primero la categoría (o buscar), frecuentes solo 6, pago/proveedor/fecha en una fila, factura y nota como botones pequeños. Filtros extra escondidos tras "⚙️ Filtros".
- "Plata de la caja" ahora se llama **Efectivo** (sigue descontándose en el cierre).
- **Costos** (también en el menú): costo por unidad de cada insumo = última compra (6 meses) ÷ lo que entró al inventario, o un costo a mano (llave compartida `costos:manual`, el manual manda). Con las recetas (lo que descuenta del inventario) calcula el costo, la ganancia y el margen de cada presentación de granizado (promedio de sabores activos y dulces), cada producto y cada adición. Muestra el extra de tapas para llevar y avisa qué insumos no tienen costo.

## v52 · Caja y presupuesto nunca a la vez
- Cada compra sale de **un solo lado** (`saleDeCaja` en catalog.js): efectivo de la caja del día (se descuenta en el cierre y NO gasta presupuesto) o del presupuesto (efectivo aparte, transferencia u otro; NO se descuenta en el cierre).
- Al escoger Efectivo aparece "El efectivo sale de: 🔒 La caja del día / 💼 El presupuesto" (campo `origen`). Compras viejas en efectivo cuentan como caja.
- Los gastos anotados en el cierre de caja tampoco gastan presupuesto. En Presupuesto se ven aparte ("🔒 Pagado con la caja") y se restan de "Te quedan de las ventas".

## v53 · Para llevar solo granizados y neveras
- `vaParaLlevar` (catalog.js): solo granizados en vaso (gastan tapa) y neveras (traen su propia tapa, no gastan). Peceras, cervezas, licor, copas, sodas, etc. no.
- En Tomar pedido el selector "Para tomar aquí / Para llevar" solo aparece si se está armando un granizado o hay granizados/neveras en el pedido. El servidor ignora "llevar" si el pedido no tiene ninguno.

## v55 · Presupuesto con tope, pagos mixtos, comprobantes y más
- **¿De dónde sale la plata?** (`origen` en cada compra, `ORIGENES_COMPRA` en catalog.js):
  - 💼 Presupuesto: nunca se pasa del monto. `repartirPresupuesto` lo reparte en orden (fecha, registro, línea); si una factura no alcanza, una parte sale de presupuesto y el resto de ventas.
  - 💰 Plata de ventas: no toca presupuesto ni caja.
  - 🔒 Caja del día: solo cositas del diario (aviso desde $60.000, `TOPE_CAJA`), siempre en efectivo, se descuenta en el cierre.
  - Compras viejas: efectivo sin origen = caja; lo demás = presupuesto.
- Compras: filtro Todo / Presupuesto / Ventas / Caja; cada factura muestra cuánto salió de cada lado; KPIs con efectivo y transferencia.
- Presupuesto del mes: "Pagado con ventas" junta lo que no alcanzó, las compras con ventas y las cositas de la caja.
- **Pago mixto** (una persona, parte efectivo y parte transferencia): botón 💵+📲 en Tomar pedido, Pedidos y Cuentas (`pagoMixto` en sesion.js; se guarda como partes).
- **Comprobante de transferencia**: cada cobro con transferencia pide la foto (`pedirComprobante`). Se guarda en `/api/pedidos?r=comprobante` (hash `comprobantes` pedido→archivo). Se ve con 📎 en Pedidos y Ventas.
- **Vender sin inventario (solo Stiv)**: casilla en Tomar pedido; `ajustes.sinStock`, ruta `/api/ajustes?r=sinstock`. Solo le aplica a Stiv.
- **Mezclador bebidas plano**: regla nueva "🛒 Cada vez que se vende" (`vendido`). Se agrega sola para todo producto con "michelada" o "soda saborizada" en el nombre (`asegurarMezclador`).
- Reportes mensual: tabla 💵 vs 📲 mes a mes (ventas y compras) y **📥 Meses anteriores** para escribir totales viejos (`/api/ventas?r=historico`, por sede).
- Gastos fijos: foto o PDF de la factura de cada pago (al pagar o después).
- Los campos de valores aceptan cualquier número (antes pedían múltiplos de 100).

## v56 · Solo dos lados: Presupuesto o Ventas
- Se quitó "Caja del día" como opción aparte. Ahora cada compra sale de 💼 Presupuesto (con tope) o 💰 Ventas.
- Ventas + Efectivo = salió del cajón → se descuenta en el cierre de caja (`saleDeCaja`). Ventas + transferencia/otro no toca el cierre.
- Compras viejas marcadas "caja" quedan como Ventas en efectivo (se siguen descontando igual en su cierre).

## v57 · Facturas más limpias
- Lista de compras agrupada por día (Hoy, Ayer, fecha) con el total del día.
- Cada factura cerrada muestra proveedor (y NIT), el primer producto "y N más", etiquetas (pago, presupuesto/ventas, 📎) y el total; al tocarla se abren los productos con editar/borrar, la nota y el botón de la factura. Las abiertas se mantienen al refrescar.
- En celular los filtros quedan en una sola fila deslizable.

## v57 · Visor de facturas
- `verArchivo` (sesion.js) ahora es un visor grande: título con proveedor, fecha, NIT, total y # de productos; la foto cabe completa y al tocarla se acerca; ✕, Esc o tocar afuera cierra. En celular ocupa toda la pantalla.
- Acciones en el visor: 🔄 Cambiar, 🗑 Quitar (pide confirmar) y ⬇️ Descargar. Lo usan Compras, Gastos fijos, Pedidos y Ventas.
- Compras en celular: los filtros ya no se tapan con el botón ⚙️ Filtros y los cuadros de totales quedan ordenados.

## v58 · PDF en el visor
- Los PDF se muestran ajustados al ancho (enlace blob), sin desplazamiento de lado. Botón "↗️ Abrir aparte".
- En celular (que no muestra PDF dentro de páginas) sale un botón grande "📖 Abrir el PDF".
- Aviso: si el PDF pide contraseña, normalmente es el NIT (sin dígito de verificación) o la cédula.

## v59 · Papas con opciones
- Una sola vez, el producto "Papas" queda descontando de los ítems de inventario "Papas …" (limón, pimienta, naturales) y de "Platanos John" si no hay un producto de platanitos aparte. Al venderlo pregunta cuál. Se puede cambiar después en Productos → chip de inventario.

## v60 · Ahorro
- Página **🐷 Ahorro** (menú → Caja y dinero, permiso "presupuesto"): saldo, meta opcional con barra, guardado/gastado del mes y total, gráfica de 6 meses, en qué se ha gastado y movimientos (filtro entró/salió/compras).
- ➕ Guardar plata: desde el efectivo del cajón (se descuenta solo en el cierre de ese día), plata de ventas guardada, transferencia u otro. ➖ Sacar plata: con concepto; no deja sacar más de lo que hay.
- En Compras, tercera opción **🐷 Ahorro**: muestra cuánto hay, no deja comprar si no alcanza, y la compra se descuenta del ahorro (si se borra o se cambia, se devuelve). No toca presupuesto ni cierre.
- Rutas: `/api/compras?r=ahorro` (GET, POST, DELETE `?id=`, PUT `&meta=1`). Datos por sede: `ahorro:movs`, `ahorro:compras` (hash), `ahorro:meta`.

## v61 · Ventas de otro día
- En Tomar pedido (quien tiene permiso de configuración, o Stiv) hay "📅 Es una venta de otro día": fecha (hasta hoy) y hora (20:00 por defecto; antes de las 6 a. m. cuenta para la jornada anterior).
- Al enviar se escoge efectivo, transferencia o las dos, y el pedido queda pagado y entregado en esa fecha: cuenta en Ventas, Reportes y el cuadre de esa jornada. No deja fechas futuras ni agregarlo a una cuenta abierta. El pedido guarda `otroDia` (quién y cuándo lo registró).

## v62 · Cambiar de día una venta (solo Stiv)
- En Ventas, cada venta tiene "📅 Cambiar día" (solo lo ve Stiv). Se escoge fecha y hora; la venta se quita del día viejo y se suma en el nuevo (ventas, reportes y resumen). Si el pedido existe, también se actualiza y queda en su historial.
- Ruta: PATCH `/api/pedidos` `{ moverVenta: { id, pa, fecha, hora } }` (`moverVenta` en store.js).

## v63 · Descuento por producto
- En el carrito de Tomar pedido cada producto/granizado tiene "🏷️ Descuento" (Stiv o quien tenga permiso de configuración). Se escribe el precio a cobrar por unidad (o botones rápidos −10 %, −20 %, mitad, gratis); solo aplica en ese pedido.
- El servidor valida el permiso y guarda `precioOriginal` y `descuento` en el ítem; el total del pedido, la venta y los reportes usan el precio con descuento. En Pedidos sale la etiqueta 🏷️ con lo descontado.

## v64 · Descuento al total del producto
- El valor del descuento ahora es lo que se cobra en TOTAL por esa línea (todas sus unidades), no por unidad (`totalManual`). Si después se cambia la cantidad, el descuento se quita y hay que ponerlo de nuevo.

## v65 · Rondas, QR del cliente, vueltas, borrar ventas y qué comprar
- **Rondas**: todo lo que pide una persona en la jornada es su *cuenta*; cada vez que vuelve es una **ronda** (Ronda 1, 2, 3…). Se le puede agregar otra ronda aunque ya haya pagado las anteriores (si es de la jornada de hoy). En Tomar pedido salen las personas de hoy como botones ("👤 Juan R2 · debe $10.000") y al escribir el nombre sugiere "➕ Ronda N".
- **Cobro al enviar** (quien tiene permiso de cobrar): 💵 Efectivo (pregunta *con cuánto paga* y muestra *cuánto devolver*), 📲 Transferencia (QR → ya transfirió), 💵+📲, o ⏳ Después (queda pendiente en su cuenta). Si la persona debía rondas anteriores, se puede cobrar todo junto. Quien no cobra solo envía y se cobra luego en Cuentas.
- **Sin preparar/entregar en el local**: los pedidos del local quedan *entregados* al tomarlos. El flujo Preparar → Salió → Entregado es solo para domicilios. La pantalla **Pedidos ahora es 🛵 Domicilios** (solo salen los domicilios y solo ellos suenan). El rol "Preparación" ahora solo ve domicilios.
- **💳 Cuentas y rondas** (antes Cuentas abiertas): pestañas *Por cobrar / Pagadas hoy / Todas*, cada persona con sus rondas (hora, # pedido, quién tomó, estado de pago, con cuánto pagó y vueltas), cancelar ronda, deshacer cobro, ➕ otra ronda, 📱 QR del cliente, 🧾 comprobante y 📷 adjuntar comprobante de transferencia.
- **QR del cliente** (`/micuenta?c=…&t=…`): página pública que muestra sus rondas, cuánto lleva, cuánto pagó y cuánto debe (se actualiza sola cada 20 s; si debe, muestra el QR de pago). La clave `t` es una firma del servidor (`firmaCuenta` en auth.js), no se puede adivinar. El QR se dibuja sin internet con `qr.js`. Ruta: `GET /api/pedidos?r=qrcuenta&id=` y `GET /api/publico?cuenta=&t=`.
- **Comprobante por persona**: un solo comprobante con todas sus rondas, separando lo pagado en efectivo y por transferencia (sin repetir), las vueltas y lo que falta. Se imprime o guarda en PDF.
- **Ventas por persona**: la lista agrupa las rondas de cada persona en una fila (toca para ver el detalle). Los comprobantes de transferencia no se repiten; **📷 Adjuntar** sirve para subir la foto después de la venta.
- **Borrar ventas** (permiso *Cancelar* + *Ver ventas*): 🗑 en cada ronda o "Borrar todo". Sale de ventas, reportes y cuadre; el pedido queda cancelado y, si se marca, lo gastado vuelve al inventario. `PATCH /api/pedidos { borrarVenta: { id, pa, devolver } }`.
- **Bolsas ziploc**: se crea solo el ítem "Bolsas ziploc" (regla nueva *🛍️ Dulces aparte*). Al armar un granizado hay una casilla "🛍️ Dulces aparte": se descuenta una bolsa por granizado.
- **🔮 Qué comprar** (`/pronostico`): calcula el gasto **por jornada** de cada insumo (últimas 6 semanas, las recientes pesan más), lo multiplica por las jornadas de los próximos 7 o 14 días (festivos y días "no se trabaja" incluidos), suma un colchón (0–25 %) y resta lo que hay. Redondea al empaque de la última compra y estima el costo. También muestra lo que alcanza, insumos sin inventario que se compran siempre (hielo, gas…) y las ventas esperadas. Botón para copiar la lista a WhatsApp. Las semanas cerradas se guardan en `inv:semanas` para no perderlas cuando se llenan los movimientos.
- **Cierre de caja**: campo **"Efectivo que hay realmente en la caja"**. Se escribe directo o se cuentan billetes (opcional) y se llena solo. El cuadre usa ese valor (`efectivoReal`; si no se escribe, la suma del conteo).

## v66 · Siempre fuera de servicio hasta "✅ Hoy se trabaja"
- La plataforma arranca **siempre fuera de servicio**: no consulta nada sola, las pantallas no muestran pedidos, Tomar pedido sale bloqueado (el servidor también lo rechaza) y la página de domicilios dice cerrado.
- En **Inicio** está el botón **"✅ Hoy se trabaja"** (permiso de *configuración* o *cierre*; también sale en Tomar pedido). Activa la jornada de hoy para todas las sedes hasta las 6 a. m. del día siguiente, sin importar el horario. "🚫 Cerrar por hoy" la vuelve a apagar. En "Dejar activado otro día" se pueden activar días por adelantado.
- Fuera de servicio se puede seguir cobrando lo pendiente, hacer el cierre, ver ventas/reportes y registrar ventas de otro día.
- Se guarda en la llave compartida `dias:abiertos` (la lista vieja `dias:cerrados` ya no se usa). El pronóstico de compras cuenta las jornadas del horario más las activadas a mano.
- Domicilios: con la jornada activada y "solo en horario", atiende en el horario normal; si se activó un día sin horario (ej. martes), atiende todo el día.

## v67 · Ventas: productos juntos, quitar uno por uno y comparación
- Cada persona sale en una fila con **todos sus productos juntos** (sin importar la ronda). Al tocarla se ve la lista con el valor de cada producto; los cobros (#, hora, quién cobró) quedan en un desplegable.
- **🗑 en cada producto**: se escoge cuántos quitar (ej. 1 de las 3 Aguila). Se descuenta de la venta, reportes y cuadre (primero del efectivo, luego de la transferencia) y, si se marca, vuelve al inventario. Si una venta queda sin productos, se borra. `PATCH /api/pedidos { quitarItem: { id, pa, nombre, cantidad, devolver } }`.
- En lugar de "Promedio por persona" sale **📈 la comparación con los mismos días**: un día se compara con el mismo día de la semana anterior (sábado vs sábado) y el promedio de los 4 anteriores; un rango (semana, mes) con el mismo rango corrido semanas completas atrás, para que coincidan los días de la semana.

## v68 · Stiv le activa "vender sin inventario" a otros
- En Tomar pedido, junto a "📦 Vender aunque no haya inventario", Stiv tiene **👥 Activar a otros**: una lista de usuarios con casillas. A quien se le marque puede vender aunque el inventario diga que no hay (el servidor también lo respeta).
- Esos usuarios ven la opción marcada "(activado por Stiv)" pero no la pueden cambiar. Solo Stiv la prende o la quita, y su propia casilla sigue siendo solo para él.
- Se guarda en los ajustes compartidos: `sinStockPara` (ids de usuario). Ruta: `PUT /api/ajustes?r=sinstock { usuario, activo }`.

## v69 · Pedidos: vuelve la lista de lo que van pidiendo
- **📋 Pedidos** muestra otra vez **todo lo que se toma**: arriba los **pedidos del local** en tarjetas sencillas (lo más nuevo arriba) con #, hora, persona, ronda, qué pidió (sabores, toppings, dulces aparte, adicionales, notas), quién lo tomó, si ya pagó o debe y el total. Sin botones de preparar/entregar. "💳 Ver su cuenta" abre Cuentas filtrado por esa persona.
- Suena y titila con cada pedido nuevo (del local y domicilios).
- Abajo, los **🛵 domicilios** con su flujo Preparar → Salió → Entregado (solo salen si hay domicilios hoy). Filtro Todo / Local / Domicilios.

## v70 · Por entregar en el local y revisión según el ritmo de pedidos
- Los pedidos del local quedan **"por entregar"** (aunque ya estén pagados) y salen arriba en Pedidos, el más viejo primero, con un botón grande **✅ Entregado**. Al tocarlo se quita de la lista y pasa a "✅ Entregados hoy" (plegado), donde sigue diciendo si está pagado. "↩ No se ha entregado" lo devuelve. No hay "preparando": solo por entregar → entregado.
- **Cada cuánto revisa Pedidos**: el servidor calcula el tiempo promedio entre un pedido y el siguiente (con los últimos 250 pedidos, dentro de la misma jornada y sin contar huecos de más de 1 hora) y la pantalla pregunta con ese ritmo. Límites: mínimo 5 s, máximo 2 min; mientras haya menos de 5 pedidos para promediar, cada 10 s. El ritmo se ve en la línea "En línea · revisa cada X s".
- **🔄 Auto ON / ⏸️ Auto OFF** (arriba en Pedidos): apaga o prende la actualización automática (se recuerda en ese celular/computador). Siempre está el botón **"🔄 Actualizar ahora"** en la línea de estado.

## v71 · Histórico de meses y "vender sin inventario" también en Usuarios
- **📚 Histórico de meses** (menú → Caja y dinero, permiso reportes): escribir el **total de ventas y de compras** de meses anteriores (separar efectivo/transferencia es opcional). Tabla con todos los meses (📱 app / ✍️ a mano), ventas − compras y cuánto subió o bajó cada mes. Si un mes ya tiene datos en la app, se usan los de la app. Lo escrito sale también en Reportes. Antes estaba escondido al final de Reportes → Mensual.
- Nuevo en el API: `ventasTotal` / `comprasTotal` (lo no separado queda en `ventasSin` / `comprasSin`).
- Stiv puede activar "📦 vender aunque no haya inventario" a otros desde **Tomar pedido → 👥 Activar a otros** y ahora también desde **Usuarios → 📦 Vender sin inventario…**.

## v72 · Arreglo
- Tomar pedido no cargaba tamaños ni sabores con el usuario Stiv (error al conectar el botón "👥 Activar a otros"). Arreglado.

## v73 · Valor del domicilio en pedidos para llevar
- En Tomar pedido, si es **🥡 Para llevar**, en el pedido (a la derecha) sale **🛵 Valor del domicilio** con botones rápidos ($3.000 a $8.000) o el valor escrito, y una dirección opcional. Se suma al total y al cobro.
- Sale como "🛵 Domicilio" en Pedidos (con la dirección), Cuentas, Ventas, comprobantes y la cuenta del cliente (QR). Se guarda en `pedido.domicilio = { costo, direccion, local: true }`; sigue siendo un pedido del local (no pasa por Preparar/Salió).

## v74 · Nombre opcional, dulces simples, precios en rondas, abonos y "Sale de caja"
- **Nombre opcional** al tomar el pedido: si no se escribe, queda "Cliente #número".
- **Dulces**: el paso 3 ahora es solo **🍬 Con dulces / 🚫 Sin dulces / 🛍️ Dulces aparte**. "Con" y "Aparte" llenan solos un dulce de cada grupo (para el inventario); "✏️ Escoger cuáles dulces" abre el detalle si el cliente pide algo especial.
- **Cuentas y rondas**: los productos de cada ronda salen **en lista con su precio**. Con **✏️** se cambia el precio por unidad después de pedido (permiso *cancelar* o *configuración*, o Stiv); si la ronda ya estaba pagada se corrige la venta. Se puede volver al precio original. `PATCH /api/pedidos { precioItem: { id, idx, precio } }`.
- **💸 Abonos (deudas)**: en una cuenta con saldo, "Abonar" recibe una parte (efectivo con vueltas o transferencia) y la persona queda debiendo el resto. El abono cuenta como venta del día en que se recibe (cuadre de caja); al cobrar el resto se descuenta solo (la venta lleva la línea "Abonado antes"). Las cuentas sin pagar de días anteriores dicen "📌 Deuda desde…". Se puede quitar un abono mal anotado (si no se ha usado). Salen en el comprobante y en el QR del cliente. `PATCH /api/pedidos { abonar: { cuenta, valor, metodo, pagaCon } }` / `{ quitarAbono: { cuenta, id } }`.
- **Compras → "🏧 Sale de caja"**: nueva opción en "¿De dónde sale la plata?" para lo que se paga con el efectivo del cajón del día; se descuenta solo en el cierre de caja de esa jornada.

## v75 · Sabor opcional
- En Tomar pedido ya no es obligatorio escoger sabor: con solo el tamaño se puede agregar el granizado. Sale como "sin sabor escogido" en Pedidos, Cuentas y comprobantes. La página pública de domicilios sí sigue pidiendo el sabor (`armarItem(raw, cfg, { saborOpcional })`).

## v76 · Checklist "Antes de cerrar"
- Arriba en **Cierre de caja** sale la lista **✅ Antes de cerrar** con casillas. Cada punto marcado guarda quién y a qué hora, se guarda al instante y lo ven todos los celulares.
- **Es el único requisito para cerrar**: hasta que todo esté marcado, el botón dice "Completa el checklist (2/6)" y el servidor tampoco deja guardar (dice qué falta). Se quitó el aviso de "efectivo en $0".
- **✏️ Editar lista** (administradores y Stiv): agregar, quitar, cambiar el texto y el orden. Aplica desde ya. Es por sede. La primera vez trae una lista sugerida.
- El cierre guarda qué se marcó y quién. Rutas: `GET/PATCH/PUT /api/cierre?r=checklist`.

## v77 · Checklist primero, y sin zoom
- **El checklist va primero**: mientras no esté completo, todo lo demás del cierre (sistema, efectivo, gastos, cuadre, guardar) queda bloqueado y apagado, con el aviso "Primero completa el checklist". Al marcar el último punto se habilita.
- **Agregar y quitar puntos directo en la lista** (administradores y Stiv): campo "Agregar a la lista" + botón, y ✕ en cada punto (pide confirmar con un segundo toque). "✏️ Orden y textos" sigue sirviendo para reordenar o cambiar lo que dice.
- **Sin zoom**: la app ya no se amplía con varios toques ni al pellizcar (viewport `user-scalable=no`, `touch-action: manipulation` y `sinzoom.js` para iPhone). Los campos de texto usan letra de 16px para que el iPhone no haga zoom al escribir.

## v78 · Cervezas por color y "Otros"
- En Tomar pedido → Cervezas, **Costeñita sale en verde** y **Coronita en amarillo** para encontrarlas rápido (por el nombre; si se renombran, se pierde el color).
- Nueva pestaña **✏️ Otros**: se escribe qué se vendió, el valor (cada uno) y la cantidad, y se agrega al pedido. Sale con ese nombre en Pedidos, Cuentas, Ventas (categoría "Otros") y comprobantes; no descuenta inventario. Solo en el local (la página de domicilios no lo permite). Ítem `{ tipo: 'otro', nombre, precio, cantidad }` → `armarItem(raw, cfg, { libre: true })`.

## v79 · Precios grandes, eliminar comprobante y recoger en el punto
- Tomar pedido: el **precio** de cervezas y demás productos sale **más grande**.
- **Eliminar la foto de una transferencia** ya montada: al abrir el comprobante (Cuentas, Ventas o Pedidos) sale **🗑 Eliminar foto** (pide confirmar). Se quita de todas las rondas a las que estaba pegada y se puede montar otra. `DELETE /api/pedidos?r=comprobante&clave=…`.
- Página de **domicilios**: arriba se escoge **🛵 A domicilio** o **🛍️ Recoger en el punto** (muestra la dirección de la sede si está configurada). Al recoger: no pide ubicación ni dirección, no cobra domicilio y no aplica el pedido mínimo. En Pedidos sale "🛍️ RECOGE" y el botón "🛍️ Listo para recoger" en vez de "Salió"; el cliente ve "¡Tu pedido está listo! Ya puedes recogerlo". Se guarda `domicilio.recoger: true`.

## v80 · Compras pagadas en efectivo + transferencia
- En Compras → "¿Cómo se pagó?" hay **💵📲 Las dos**: se escribe cuánto fue en **efectivo** y cuánto por **transferencia** (al escribir uno, el otro se completa con el total de la factura). Sirve para una compra sola o una compra grande con varios productos (el efectivo se reparte entre los productos según su valor).
- Si la plata sale de **Ventas**, solo la parte en efectivo se descuenta del cajón en el cierre de caja. Los totales de efectivo/transferencia (Compras, Reportes, Excel) usan cada parte.
- Cada compra guarda `pago: 'mixto'` y `efectivo` (su parte en efectivo). Ayudas: `efectivoCompra(c)` / `transferCompra(c)` en catalog.js.

## v81 · Solo Stiv corrige compras · cambiar cómo se pagó
- En Compras, los botones ✏️ editar y 🗑 borrar solo le salen a **Stiv**, y la API también rechaza a los demás ("Solo Stiv puede corregir o borrar compras").
- En cada compra, Stiv tiene **💳 Cambiar pago**: cambia toda la factura a efectivo, transferencia, las dos (escribiendo cuánto de cada una) u otro. El cierre de caja se ajusta solo (únicamente descuenta lo que quede en efectivo si salió de Ventas).
- API: `PUT /api/compras?r=pago` `{ factura, fecha, pago, efectivo }` (solo Stiv). Al cambiar a un pago que no es "las dos", se borra el `efectivo` guardado.

## v82 · Carta para clientes (animada)
- Página pública **/carta** (sin iniciar sesión; para otra sede: `/carta?sede=<id>`): logo, "Hoy estamos atendiendo", botón para pedir a domicilio y una barra para saltar entre secciones.
- **🎨 Arma tu granizado**: el cliente escoge tamaño (el vaso crece) y hasta 3 sabores (el vaso se llena por capas con el color de cada sabor) y ve el precio.
- Secciones: Granizados (tamaños, promociones, jueves, recargas, especiales), **Sabores** (cada uno con su color), Adicionales, y cada categoría de Productos (cervezas, licor…). Solo sale lo activo y con precio.
- Dibujos sin fondo hechos en la app (`carta-dibujos.js`, genéricos, sin marcas). Todo con animaciones: entradas al bajar, vasos flotando, burbujas de colores, precios con brillo (se apagan si el celular pide "reducir movimiento").
- Stiv (o quien tenga permiso de Productos) ve la carta con botones: 📷 subir foto (se le **quita el fondo** automáticamente en el celular, con barra para ajustar), 🗑 volver al dibujo, 🙈/👁 ocultar o mostrar; además copiar link y QR para imprimir. Menú: "📖 Carta para clientes". Domicilios tiene "Ver la carta completa".
- API `api/carta.js`: GET carta · GET `?foto=CLAVE&v=N` · PUT `{clave, foto}` · DELETE `?clave=` · PATCH `{clave, oculto}`. Claves `t:` presentación, `s:` sabor, `x:` adicional, `p:` producto.

## v83 · E2 en la carta (menú interactivo)
- Se quitó "Arma tu granizado": la carta es un menú interactivo.
- **E2** (el personaje de la marca, 10 poses en `img/mascota/*.webp`, recortadas sin fondo de la hoja de personajes): saluda junto al logo cambiando de pose, y uno pequeño acompaña abajo a la derecha: corre al bajar, cambia de pose y habla en cada sección, y si lo tocan hace chistes.
- Al tocar cualquier producto o sabor, la tarjeta salta, queda marcada y E2 dice qué es y cuánto vale.
- Herramienta para volver a recortar poses: `python3 recortar_mascota.py hoja.jpg carpeta/` (fuera del proyecto).

## v84 · El personaje se llama E2
- En la carta, el personaje se presenta y se nombra **E2** en todos los mensajes.

## v85 · Sticker de la marca en los vasos de la carta
- Los vasos de granizado dibujados en la carta (tamaños, promociones, jueves, recargas y sabores) llevan pegado el sticker de Enclocha 2 sin fondo (`img/sticker-vaso.webp`). Para cambiarlo por otro (p. ej. después de Navidad), se reemplaza ese archivo con uno del mismo nombre.

## v86 · Carta en orden: sabores → tamaños animados
- Orden de la carta: **1. Escoge tu sabor** → **2. Escoge tu tamaño** → Más granizados (promociones, jueves, recargas, especiales) → Adicionales → bebidas.
- Tamaños en una **vitrina de vasos animados**: uno al lado del otro, más altos entre más onzas, con el sticker; se llenan (con olas y burbujas) cuando aparecen en pantalla.
- Al tocar un sabor, los vasos se vacían y se vuelven a llenar con el color de ese sabor; al tocar un vaso, brinca y E2 dice el tamaño, el sabor y el precio.

## v87 · Promociones solo si se activan · inicio como antes · gaseosas y energizantes
- Las **promociones** salen apagadas en la carta: Stiv las ve marcadas "Promo apagada" y con 👁 las activa (🙈 las vuelve a quitar). Se guarda en `carta.activas`.
- El inicio de la carta vuelve a ser el de la primera versión (logo flotando, "Nuestra carta", estado y botón de domicilio). E2 sigue abajo a la derecha.
- **Gaseosas** se dibujan como botella plástica y **energizantes** como lata alta con rayo (Vive 100 y Volt en botellita), con los colores según el nombre: Coca-Cola, Pepsi, Colombiana, Manzana, Uva, Naranja, Sprite/7up, Quatro, Ginger, Pony Malta, Soda, Agua, Hit/jugos, té, hidratantes, Red Bull, Monster, Vive 100, Speed, Volt, Predator, Burn, Amper. Sin logos.

## v88 · Carta como la v82 + promociones de verdad ocultas
- La carta vuelve a la interfaz de la **v82** (Granizados con "Arma tu granizado" → Sabores → Adicionales → bebidas), conservando: E2 abajo a la derecha, el sticker en los vasos (también en el de Arma tu granizado) y los dibujos de gaseosas y energizantes.
- **Promociones**: las apagadas ya no salen en la carta para nadie (tampoco para Stiv). Son promoción: la sección "Promociones" y cualquier tamaño, producto o categoría con "promo" o "2x1" en el nombre. Stiv las prende y apaga en el panel "🔥 Promociones" de la carta (✅ Activa / ⏸️ Apagada).

## v89 · Escoge tu granizado · sabores con ingredientes · E2 con vida
- "Arma tu granizado" ahora se llama **"Escoge tu granizado"**. Se quitó "Granizado por tamaño" (estaba repetido).
- Las promociones de los **jueves** también salen apagadas: se activan en el panel "🔥 Promociones" igual que las demás.
- **Sabores con sus ingredientes**: lo que va entre paréntesis en el nombre del sabor (ej. "Mango Loco (Monster mango, Tequila)") se dibuja al lado del vaso y se inclina como sirviéndose; en la tarjeta sale el nombre corto y "con Monster mango + Tequila". En Escoge tu granizado aparecen alrededor del vaso.
- **Productos animados** según lo que son: botellas se bambolean con burbujas, latas brincan (el rayo de los energizantes titila), gaseosas con burbujas. Nuevos dibujos: tequila, vodka, ginebra; FourLoko según su color.
- **E2 con vida**: entra caminando, pasea por la pantalla, corre al bajar, baila, salta, gira, da volteretas, se asoma por los bordes, escala la pantalla, patina sobre hielo, se derrite, vuela en globo (y se le revienta), hace nevar, y si nadie lo toca se duerme (Zzz). Se puede **arrastrar con el dedo** (al soltarlo se cae: "¡Ouch!") y **camina hasta el producto que toque el cliente**. Desde la consola: `E2.hacer("bailar")`.

## v90 · Gaseosas mejor dibujadas
- Botella plástica nueva (forma real, etiqueta dentro de la botella) con el **nombre de la gaseosa escrito en la etiqueta**, ajustado para que nunca se salga.
- Reconoce "Cuatro" (además de Quatro) y "Coca-Cola zero" (etiqueta negra). Lo que no reconoce (ej. "Premio") sale con un color propio y su nombre.
- Las botellas se mueven menos al bambolearse.

## v91 · E2 sin estorbar · latas, agua, soda y vapes
- **E2 más discreto**: más pequeño, vive en su rincón (abajo a la derecha) y vuelve ahí después de cada cosa; hace algo solo cada ~14 s y solo cosas cortas y abajo (escalar y el globo solo si lo tocan); al tocar un producto ya no cruza la pantalla; globos de texto más cortos. **Doble toque**: se esconde en el borde ("¡Me escondo!"); un toque lo trae de vuelta. La carta tiene espacio abajo para que no tape lo último.
- **Latas** con su nombre (gaseosas en lata, cervezas en lata con sus colores, FourLoko, energizantes). Gaseosas, soda y agua con el nombre en la etiqueta.
- **Vaporizadores** (categoría con "vape/vapo/vaporizador/pod" o nombres como Elf Bar, Ignite, Waka, Lost Mary…): dibujo de vape desechable del color de su sabor, con el nombre, luz que titila y vapor que sale.

## v92 · E2 juega con la carta
- **Clavado**: salta en arco y se mete en un vaso de granizado (un sabor o el de "Escoge tu granizado"); el vaso se sacude y salpica hielo, y sale diciendo qué tan rico está ese sabor. Si el cliente **toca un sabor**, E2 se tira de clavado a ese.
- **Escala una tarjeta** de la orilla por el borde, se sienta arriba y comenta el producto y su precio; luego se baja.
- **Se cuelga de un título** de sección por la orilla izquierda, se columpia y se resbala.
- **¡Sorpresa!**: sale de golpe por el borde derecho a la altura de una tarjeta y la sacude.
- **Baja del techo** con su cuerda por la orilla derecha.
- Nunca se queda parado en medio: todo pasa por las orillas o en el aire, y siempre vuelve a su rincón. Si el cliente mueve la carta en medio de una de estas, E2 vuelve de una a su rincón. Si lo sueltan en medio después de arrastrarlo, camina a la orilla más cercana.

## v93 · E2 camina con más vida
- **Caminar**: alterna dos poses (pasos), se aplasta al pisar y se estira al subir, va inclinado hacia adelante y levanta polvito hacia atrás; tiene **sombra** que se achica cuando está en el aire.
- **Correr**: pasos más largos y rápidos, más inclinado, **rayas de velocidad** y más polvo.
- **Arranca y frena**: toma impulso antes de salir y al parar se tambalea (y al aterrizar de un salto levanta polvo).
- **Trepar**: mano sobre mano. En reposo, de vez en cuando mira para los lados.

## v94 · E2 con piernas · colores de los granizados · frutas
- **E2 camina de verdad**: al caminar y correr se cambia por un muñeco de 3 capas (`img/mascota/rig/`: cuerpo, pierna izquierda y derecha) y las piernas se balancean desde la cadera; el cuerpo rebota. Correr: piernas más abiertas y más rápido.
- E2 ya **no reacciona al desplazar la página** ni **anuncia cada sección** (si estaba en una tarjeta, vuelve a su rincón).
- Pie de la carta: "Enclocha2 Granizados".
- **Colores de los granizados** según la carta de cócteles (The Miami Cocktails): por el nombre del sabor (Ojo del diablo, Kriptonita, Saturno, Beso negro, Passion purple, Mojito, Tequila sunrise, Bobbaloo, Nerds…), o si no por sus ingredientes entre paréntesis (sandía, maracuyá, fresa, mora azul, manzana verde, mango biche…). **Strawberry Passion = Smirnoff mora azul → azul** (y lleva moras azules).
- Los ingredientes que son **frutas** se dibujan como frutas (sandía, naranja, limón, maracuyá, fresa, frambuesa, cereza, kiwi, coco, mora azul, uva, hierbabuena, manzana, mango, mango biche, piña, lulo, tamarindo) y salen primero.

## v95 · Sin jeringas en la carta
- La "Adición jeringa" (y cualquier producto o adicional con "jeringa" en el nombre) ya no sale en la carta de clientes. Se sigue pudiendo vender desde Tomar pedido; para quitarla del todo, se desactiva en Productos.

## v96 · Vaso vacío al empezar · mezclar todos los sabores · Vive 100 verde
- "Escoge tu granizado" arranca con el **vaso vacío** ("Tu vaso está vacío: toca los sabores para llenarlo"); se llena por capas a medida que el cliente toca sabores.
- Se pueden **mezclar todos los sabores** (antes máximo 3): una capa de color por cada sabor.
- El **Vive 100** se dibuja verde.

## v97 · Los sabores van arriba
- En la carta, la sección **Sabores** va primero (antes de Granizados); la barra de arriba sigue el mismo orden.
- En "Escoge tu granizado": **1. Sabores** y luego **2. Tamaño**.

## v98 · Sabores solo arriba, con lo que trae cada uno
- Se quitó la sección "Sabores" de abajo: los sabores están arriba, en "Escoge tu granizado".
- Cada botón de sabor muestra su descripción (lo que va entre paréntesis en Productos), ej. "Mango Loco · Monster mango + Tequila".

## v99 · Tamaño arriba, sabores abajo
- En "Escoge tu granizado" vuelve el orden: **1. Tamaño** y **2. Sabores** (cada sabor con lo que trae).

## v100 · Encender / apagar la carta
- La carta para clientes arranca **apagada**: los clientes ven "La carta no está disponible en este momento". Se enciende y apaga desde **Inicio** ("📖 Carta para clientes") o desde la misma carta (abierta desde el menú, `/carta?editar=1`). Solo Stiv o quien maneja Productos.
- Para gastar casi nada: apagada, cada visita hace 1 sola lectura y Vercel guarda la respuesta 1 minuto; encendida, Vercel también la guarda 1 minuto (si muchos la abren a la vez, se calcula una vez). Las fotos se guardan en Vercel para siempre (cambian de dirección al cambiarlas). Al encender o apagar, los clientes lo ven en 1-2 minutos.
- `vercel.json` ya no le pone "no-cache" a `/api/carta` (ella maneja su propio caché). API: `PATCH /api/carta {activa}`, `GET /api/carta?estado=1`, `GET /api/carta?ed=1` (versión de la app, sin caché).

## v101 · Compras con factura del proveedor y comprobante de pago
- Al registrar una compra se pueden adjuntar **dos archivos** (foto o PDF): **🧾 Factura del proveedor** y **💸 Mi comprobante de pago**.
- En la lista, cada compra muestra "🧾 Factura" y/o "💸 Pago", con botones para verlos, cambiarlos, quitarlos o adjuntarlos después. El Excel tiene la columna "Comprobante de pago".
- Se guardan aparte: la factura con la clave de la compra y el comprobante con `<factura>:pago` (`/api/compras?r=adjunto&tipo=pago`). Al borrar la compra se borran los dos.

## v102 · Más rápida + 🩺 Diagnóstico de velocidad
- **Más rápida** (sobre todo si la base de datos está lejos del servidor): la configuración se lee una sola vez por consulta; las tareas "de una sola vez" (migraciones) ya no se vuelven a preguntar en cada consulta; el cierre de caja y las compras buscan sus datos al mismo tiempo. Medido con 120 ms por viaje a la base de datos: cierre 850→245 ms, inventario (Tomar pedido) 725→364 ms, compras del mes 605→364 ms, estadísticas 614→372 ms, ventas 364→123 ms.
- **🩺 Diagnóstico** (menú, solo Stiv): mide desde el equipo el internet, si el servidor estaba dormido (arranque en frío), cuánto tarda un viaje a la base de datos y la región del servidor, y cada parte de la app (total, base de datos, viajes, tamaño). Dice en palabras qué está fallando y qué hacer.
- Cada respuesta de la API trae la cabecera `Server-Timing` (`db` = tiempo en base de datos y viajes, `total` = tiempo del servidor) y `X-Region`. `GET /api/ajustes?r=diag` (Stiv): región y 6 mediciones de un viaje a Upstash.

## v103 · Descuento en compras (opcional)
- Al registrar una compra, cuando ya hay un valor aparece **🏷️ Descuento (solo si hubo)**. Muestra Subtotal, Descuento y **Total a pagar**; el botón guarda con el total ya descontado.
- En una compra de varios productos el descuento es de toda la factura y se reparte entre los productos según su valor.
- Trazabilidad: cada producto guarda `bruto` (valor antes del descuento), `descuento` (su parte) y `valor` (lo que se pagó). En la lista: precio tachado, pill "🏷️ Descuento" y la línea "Subtotal · Descuento · Total pagado". Excel: columnas "Valor antes de descuento" y "Descuento".
- Todo lo demás (cierre de caja, presupuesto, ahorro, costo por unidad, efectivo + transferencia) usa el total con descuento. Al editar se puede cambiar o quitar el descuento.

## v104 · Editar la compra completa
- En cada compra (solo Stiv) hay **✏️ Editar compra completa**: abre la compra en el formulario con todos sus productos, el descuento, el pago (también efectivo + transferencia), de dónde salió la plata, el proveedor, la fecha y la nota. Se pueden corregir productos (✏️), quitarlos (✕) o agregar otros, y se guarda todo de una vez.
- En la lista de productos de una compra (al registrar o al editar) cada producto tiene ✏️ para pasarlo de nuevo al formulario y corregirlo.
- El servidor valida todo antes de cambiar nada; luego reemplaza los productos (el inventario se ajusta: se devuelve lo de antes y entra lo nuevo) y la compra conserva su factura y comprobante adjuntos. `PUT /api/compras?r=factura { factura, fechaAntes, fecha, pago, pagoEfectivo, origen, proveedorId, nota, descuento, lineas }`.
- Sigue existiendo la edición producto por producto (✏️ en cada línea de la compra).

## v105 · Los campos de dinero aceptan cualquier valor
- Ningún campo de dinero tiene "pasos" (de 50, 100, 500…): ya no sale el aviso "Introduce un valor válido…". Aplica a descuento, efectivo/transferencia, cierre de caja (efectivo real), abonos, cambiar precio, "Otros", domicilio y "¿con cuánto paga?". Regla: los campos de dinero usan `step="any"`.

## v106 — Cambiar de dónde sale la plata de una compra
- **Arreglo:** al editar una compra pagada en efectivo, "💰 Ventas" se seguía viendo como "🏧 Sale de caja" (las dos guardaban lo mismo). Ahora cada compra guarda lo que se escogió (`origenElegido`) y se muestra tal cual. En el cierre de caja las dos descuentan igual el efectivo del cajón.
- **Nuevo botón (solo Stiv):** "🔀 Cambiar de dónde sale" en cada compra: Presupuesto / Sale de caja / Ventas / Ahorro, para toda la factura (`PUT /api/compras?r=origen`). Revisa el saldo del ahorro; "Sale de caja" deja el pago en efectivo.
- Si una compra "Sale de caja" se cambia a pago por transferencia, pasa a "Ventas".

## v107 — De dónde sale la plata manda, no cómo se pagó
- **Sale de caja:** se descuenta TODO el valor en el cierre de caja de esa jornada, se haya pagado en efectivo, transferencia o las dos. Ya no fuerza el pago a efectivo; "¿Cómo se pagó?" siempre se pregunta.
- **Ventas:** sale de la plata de ventas y nunca toca el cierre de caja, aunque se pague en efectivo.
- Cambiar el pago ya no cambia de dónde sale. Compras viejas (sin `origenElegido`) siguen como antes (ventas + efectivo = cajón).

## v108 — 💱 Efectivo ⇄ Transferencia (trazabilidad)
- Página nueva **/cambios** (menú → Caja y dinero, permiso `cierre`): registra cuando pasas plata de efectivo a una cuenta (💵→📲) o de una cuenta a efectivo (📲→💵): valor, motivo, cuenta (Nequi, Bancolombia…), jornada, nota, comprobante (foto/PDF), quién y a qué hora.
- Filtros por fecha y tipo, totales y neto, descarga CSV.
- **Nada se borra:** solo Stiv corrige (queda el historial antes → después, quién y cuándo) o anula con motivo (queda tachado; se puede reactivar). El comprobante lo puede subir quien lo registró o Stiv.
- **Cierre de caja:** sección "💱 Efectivo ⇄ Transferencia". Efectivo esperado = base + ventas efectivo − gastos − salidas del cajón − 💵→📲 + 📲→💵. Transferencias esperadas = ventas por transferencia + 💵→📲 − 📲→💵 (se guarda `esperadoTransferencia`). Si se registra un cambio después de cerrar, avisa.
- API: `/api/cierre?r=cambios` (GET/POST/PUT/PATCH, `&adj=1` comprobante). Datos en `cambios:plata` (por sede). Lógica en `api/_lib/cambios.js` (no se agregó función nueva de Vercel).

## v109 — Efectivo ⇄ Transferencia: ¿de qué plata es?
- Cada cambio dice de qué plata es: 💰 Ventas, 💼 Presupuesto, 🐷 Ahorro u 👛 Otra plata (campo `de`), más la casilla "Cuenta en el cierre de caja" (`enCierre`). Ventas viene marcada por defecto; las otras no, porque esa plata no está en el cajón. Se puede cambiar a mano.
- Solo los cambios con "Cuenta en el cierre" entran al cuadre. Los registros de v108 se toman como Ventas y cuentan en el cierre.
- Filtro "Toda la plata / Ventas / …", columnas nuevas en el CSV y en el historial de correcciones.

## v110 — Observaciones visibles en "Cierres anteriores"
- Si un cierre tiene observación, sale 📝 junto a la fecha y el texto completo justo debajo de la fila (en celular, dentro de la misma tarjeta). Tocándola se abre ese cierre.

## v111 — Observación como botoncito
- En "Cierres anteriores" la observación ya no sale debajo de la fila: si el cierre tiene una, aparece un botoncito 📝 junto a la fecha que la abre en una ventanita (fecha, quién cerró y el texto). Tocarlo no cambia de jornada.

## v112 — 📅 Cierre de mes y 💳 Deudas
- **/cierremes** (permiso `reportes`; cerrar/reabrir solo Stiv):
  - **¿Cuánto debe haber?** en 💵 efectivo y 📲 transferencia: con cuánto empezó el mes (sale solo de lo que quedó el mes anterior) + ventas − compras pagadas (mixtas repartidas; las del ahorro y "bolsillo" no) − gastos del cajón − gastos fijos pagados − abonos a deudas ± efectivo⇄transferencia (de ventas) − lo pasado al ahorro = **debe haber**. Se escribe "lo que hay de verdad" y sale la diferencia. Aviso de lo que falta por pagar.
  - **Resultado del mes**: ventas − compras − gastos del cajón − gastos fijos (completos, aunque falte pagarlos) − cuotas de deudas = ganancia/pérdida.
  - Cerrar guarda la foto de los números, inicial, real, diferencia, observación (botoncito 📝), quién y cuándo. Avisa si algo cambió después y los días sin cierre de caja. Historial de meses cerrados.
- **/deudas** (ver: `gastos`, `presupuesto` o `reportes`; abonar: `gastos`; crear/editar/borrar: solo Stiv): cada deuda con total, cuota, # cuotas, día de pago, lo pagado antes, barra de avance, cuotas que faltan, mes en que termina, cuota del mes (al día / falta / atrasada). Abonos con método, de qué plata, nota y comprobante.
- API: `/api/compras?r=cierremes` y `?r=deudas` (sin funciones nuevas de Vercel). Datos: `cierresmes`, `deudas`.
