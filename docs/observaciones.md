# Observaciones de interfaz

Lista viva de las observaciones del usuario sobre la interfaz, lo que se cambió en pantalla y lo que queda pendiente en el modelo, los datos o el documento del plan. Lo pendiente se resuelve en bloque cuando terminen todas las observaciones.

## 1. La cuenta en dólares de la prima no es de tránsito

**Observación** (7 de octubre de 2026): la empresa de Chile paga en esa cuenta y el usuario no tiene cuenta propia fuera del país, así que el dinero vive ahí por un buen tiempo. No es una cuenta de paso.

**Cambio en la interfaz**: ya no aparece como "Tránsito" ni con la marca roja "No es mía". Se muestra como "USD en EE. UU." dentro de "Mis cuentas", con la nota discreta "a nombre de mi prima". La tarjeta separada "De tránsito" desapareció. El patrimonio dice "Patrimonio en cuentas".

**Pendiente para el final**:

- ~~El modelo marca esa cuenta con `es_propia = false`, lo que la excluye de la suma de cuentas y del invariante con los sobres.~~ Resuelto el 2026-10-11 con el ADR 0006 (spec 001, criterio 16). La cuenta sigue con `es_propia = false` como marca legal, pero entra al cuadre con los sobres y desde ella se puede gastar.
- ~~Ajustar las semillas (`src/db/seed.ts`): tipo, nota y `esPropia` de "Cuenta prima".~~ Resuelto el 2026-10-16: la nota ya decía que el dinero es suyo y entra al cuadre; `esPropia = false` se queda como marca legal (ADR 0006); el tipo interno `transito` se queda, porque solo decide el aspecto "en el exterior" y cambiarlo pide una migración sin cambiar nada visible.
- ~~Ajustar `docs/plan-financiero-y-app.md`, secciones 1, 2 y 4, donde dice que es de tránsito y que debe mantener saldo bajo.~~ Resuelto el 2026-10-16: el riesgo legal queda escrito como riesgo en la sección 1, sin la regla del saldo bajo, y la tabla dice "Banco en el exterior".
- Revisar el flujo de ingreso: el sueldo remoto entra en esa cuenta y de ahí se mueve a Binance. Desde la feature 004 (2026-10-14), el ingreso se registra en "Cuenta prima" como en cualquier otra cuenta en dólares, cae en "Por asignar" y cuadra con los sobres (ADR 0006). **Sigue pendiente**, para la feature de cuentas y transferencias: mover de la prima a Binance con "Mover", y que las semillas de demostración pongan el sueldo en la prima en vez de directo en Binance.

## 2. "Segunda billetera USDC" no existe

**Observación**: el usuario preguntó qué cuenta es. Es el marcador del segundo sitio para el fondo de emergencia (plan, sección 1, riesgo de concentración en Binance). Hoy es una cuenta vacía con nombre genérico.

**Hecho** el 16 de octubre de 2026: el usuario decidió quitarla hasta abrir una de verdad. La semilla y la demostración ya no la crean, la tabla de cuentas del plan no la lista y la sección 1 dice que el segundo sitio entra a la app el día que exista. En la base local se borró (no tenía movimientos). En producción se archiva desde la pantalla de cuentas cuando exista (observación 3), o antes, a mano, si no tiene movimientos.

## 3. Administrar cuentas desde la app

**Observación**: poder agregar, editar y eliminar cuentas con sus detalles y montos.

**Estado**: estaba contemplado en la fase 1 del plan ("cuentas, categorías, movimientos"), pero no estaba escrito con este detalle. Se construye junto con la captura rápida, cuando termine la revisión de interfaz.

**Cómo va a funcionar**:

- Pantalla Cuentas con botón "Nueva cuenta" y, en cada cuenta, editar y eliminar.
- Campos: nombre, moneda, tipo, nota, y si está a nombre de un tercero.
- El monto no se escribe en la cuenta: el saldo siempre sale de los movimientos. Al crear una cuenta con dinero ya adentro, la app registra un movimiento de "saldo inicial" que cae en "Por asignar", y de ahí se reparte a los sobres. Así el invariante nunca se rompe.
- Eliminar solo si la cuenta no tiene movimientos; si los tiene, se archiva (deja de verse pero conserva el historial).
- **Del guardián, en la feature 006 (2026-10-17):** archivar una cuenta o un sobre tiene que impedir editar o borrar los movimientos que los tocan, o no archivar con historial: editar el gasto de una cuenta archivada con saldo 0 descuadró en 500 en una copia de la base.

**Hecho** el 10 de noviembre de 2026, en la feature 013, con dos cambios: el saldo inicial queda fuera (una cuenta nueva empieza en 0 y el dinero llega con Transferir o un ingreso), y se puede elegir icono y color. Lo del guardián se resolvió por una tercera vía: solo se archiva con saldo 0, en su moneda y en USD, y una archivada cuyo saldo deja de ser 0 vuelve a salir en Cuentas, así que el cuadre nunca esconde dinero.

## 4. Nueva paleta de colores y fuente

**Observación** (7 de octubre de 2026): el usuario trajo una segunda referencia, `docs/referencias/ui-referencia-2-colores.webp`, cuyos colores le gustan mucho más, y pidió la fuente Roboto Flex.

**Cambio en la interfaz**: misma estructura, nueva paleta en claro y oscuro (verde pino, menta, salvia, blanco cálido, lienzo gris verdoso), Roboto Flex, textura de puntos en la tarjeta principal y barra inferior móvil como píldora flotante con botones redondos. Detalle en `docs/diseno.md`.

## 5. Colores del anillo de distribución

**Observación**: los cinco verdes del anillo eran casi iguales y la gráfica no se entendía.

**Cambio en la interfaz**: cinco tonos de la misma paleta que sí se distinguen: pino profundo (Emergencia), verde medio (Inversión), blanco (Metas), salvia gris (Gastos del mes) y rayado de pino sobre blanco (Familia). El color sigue al tipo de sobre.

## 6. Nombre del sobre "Metas grandes"

**Observación**: era una descripción del usuario, no un nombre. Pidió uno más estándar.

**Cambio**: el sobre se llama "Planes" (elegido entre diez opciones) en la base, en las semillas y en el plan. Agrupa viajes, teléfono, ropa y compras grandes. Cuando una meta tenga monto y fecha, se divide en un sobre por meta con su propio nombre (Laptop, Viaje, Celular).

## 7. Gastos irregulares que no son para uno: regalos, cumpleaños, aniversarios

**Pregunta del usuario**: dónde van según los sobres actuales y si hace falta otro sobre.

**Respuesta**: hace falta uno. Son gastos previsibles pero no mensuales, y no caben bien en ninguno: en "Gastos del mes" rompen el límite el mes que caen, en "Familia" no entran los regalos a amigos o pareja, en "Planes" no porque no son para uno. Propuesta: sobre **"Ocasiones"**, tipo fondo de reserva (se alimenta cada mes con un monto fijo pequeño y se gasta cuando llega la ocasión; lo que sobra se acumula). Monto inicial sugerido: 25 USD al mes, calculado a partir de las ocasiones del año.

**Hecho** (el usuario aceptó): tipo de sobre `fondo`, sobre "Ocasiones" con regla fija de 25 USD después de Familia (Planes baja a 175), tabla `partidas_sobre` para el desglose anual, y pantalla de detalle `/sobres/[id]` donde se agregan y quitan ocasiones (nombre, monto, veces al año, mes) y la app recalcula el aporte mensual como total anual entre doce. Mientras no haya desglose vale un aporte fijo editable. Plan actualizado.

## 8. Administrar categorías con icono y color

**Observación** (11 de octubre de 2026): de Gestor de Gastos le gustaba mucho poder agregar y eliminar categorías de gasto, y asociar a cada una un icono, elegido de una lista larga, y un color de una paleta. **Iconos, nunca emojis**: iconos de línea como los de la barra de navegación.

**Hecho** el 2026-10-11, como ampliación de la spec 001 (criterios 17 a 27), a pedido del desarrollador antes de verificar. Incluye la pantalla `/categorias` con pestañas Gastos e Ingresos; crear y editar con un buscador de 128 iconos de línea y doce colores; archivar en vez de borrar si hay movimientos; y los círculos en la captura de gasto con la píldora "Nueva". Lo guardado es el nombre del icono y del color (ADR 0008). Quedan fuera: el gasto programado (fase 2), un color libre fuera de la paleta, y los iconos en movimientos y gráficas. Estos últimos se hicieron el 2026-10-14 en la feature 003: `/movimientos` con el anillo por categoría en sus colores y cada movimiento con su círculo.

**Puntos de partida para la spec**:

- Iconos de `lucide-react`, el mismo juego que ya usa la app, con más de mil iconos. Se guarda el nombre del icono en la categoría; la lista para elegir es una selección curada y buscable.
- La paleta sale de tokens nuevos en `globals.css`, en claro y oscuro (regla dura: nada de colores sueltos). Hay que decidir cuántos colores y validarlos contra la referencia.
- Borrar: solo si la categoría no tiene movimientos; si los tiene, se archiva, igual que las cuentas (observación 3).
- Las categorías de las semillas reciben un icono y un color por defecto.
- Hace falta migración: dos columnas en `categorias`.

## 9. Crear una categoría sin perder lo escrito en la captura

**Observación** (12 de octubre de 2026, revisión de la spec 001): al tocar "Nueva" en la captura de gasto se sale a `/categorias/nueva`, y al volver se pierde lo escrito: monto, forma de pago, vendido y tasa. La forma vuelve a "Dólares". Si se reescribe "2100" sin mirar, se guardan 2.100 USDT en vez de 2.100 Bs.

**Estado**: limitación aceptada en la spec 001 (criterio 25). En la revisión se intentó conservar lo escrito, primero en la dirección y luego en `sessionStorage`. Cada intento trajo un defecto de datos: un gasto guardado quedaba a un toque de repetirse, un borrador abandonado reaparecía en otra captura, o la confirmación desaparecía tras guardar. El desarrollador decidió sacarlo a una feature aparte, con `/f-spec`.

**Puntos de partida para la spec**:

- Resolverlo de raíz sin salir de la captura: crear la categoría en una ventana modal dentro de `/nuevo/gasto` (el `<dialog>` que ya usa el calendario), con nombre, icono y color, y elegirla al guardar.
- Así no hace falta ningún borrador fuera de React: el estado de la captura no se desmonta.
- Reutilizar `validarCategoria` y las operaciones de `src/db/categorias.ts`; la pantalla `/categorias/nueva` sigue para crear desde la lista.
- Probar desde el principio, en Edge y con el teclado, los caminos que rompieron los intentos: guardar y "Registrar otro", recargar, atrás del sistema, abandonar y entrar por otro acceso.

## 10. Los sobres con letras se ven muertos

**Observación** (15 de octubre de 2026): el avatar de iniciales de los sobres no le gusta; pidió darles vida con algo distinto de los iconos de las categorías, porque los sobres son lo más importante de la app.

**Hecho** el mismo día, como corrección fuera del pipeline por decisión del desarrollador: `IconoSobre`, una funda con muesca del tono de su porción en el anillo, con un icono de línea por tipo, que se llena desde abajo según su saldo. Detalle en `docs/diseno.md`. Queda fuera por ahora: elegir el icono de cada sobre (útil cuando Planes se divida en metas) y llevarlo a las píldoras de sobre de la captura de gasto.

## 11. Deudas y préstamos

**Observación** (15 de octubre de 2026, chat de asesoría): el usuario tiene una deuda con sus padres que pagará en diciembre y otra con un amigo que paga esta semana, y quiere registrar también lo que le deben.

**Decisión de producto**: módulo "Deudas y préstamos", descrito en el plan, sección 6, "Deudas y préstamos". Entra como feature propia con `/f-spec deudas y préstamos` después de cerrar la 004. Puntos clave: sobre "Deudas" de tipo fondo con cuota por fecha; pagos y préstamos como movimientos propios que no cuentan como gasto; cobros a "Por asignar"; patrimonio neto en Cuentas. Caso real al 15 de octubre de 2026: debe 520 USD a sus padres para diciembre y 250 USD a un amigo que solo puede cobrar en USDT por Binance; el dinero existe pero está en la cuenta de EE. UU., así que el amigo se paga cuando llegue el pago del proyecto (atrasado una semana). Le deben 140 USD sin fecha. La lista "me deben" es solo préstamos a personas; el cobro al cliente no entra. Cada deuda guarda la forma de pago prevista y la app avisa cuando el dinero está en la cuenta equivocada.

**Hecho** el 16 de octubre de 2026, en la feature 005: `/deudas` con lo que debo y lo que me deben, el sobre Deudas con su cuota en el reparto, pagos, préstamos y cobros como movimientos propios, el aviso de liquidez y el patrimonio neto en Cuentas. Queda:

- Mover entre cuentas para resolver un aviso de liquidez (por ejemplo, de la prima a Binance): es de la observación 1, administrar cuentas y transferencias.
- ~~Por decidir: un préstamo desde un sobre que no sea "Por asignar" se guarda aunque lo deje en negativo, como un gasto. ¿Se avisa antes, como en el pago?~~ Decidido y hecho el 16 de octubre de 2026: se avisa antes ("Gastos del mes tiene 633,00; quedará en −367,00", en rojo) y se guarda igual. En `/deudas/apartar`, sin saldo en "Por asignar", ya no viene elegido ningún sobre.
- Decidido el 16 de octubre de 2026, al validar en el navegador: la captura de gasto ya no ofrece Deudas, y pagar o cobrar se registra también desde Registrar, en `/nuevo/deuda`, eligiendo la deuda (spec 005, criterio 23).
- Pedir prestado con dinero que entra, perdonar un préstamo, intereses y cuotas pactadas: fuera de la 005.

## 12. Filtrar por fecha los movimientos de un sobre y ver los textos completos

**Observación** (27 de noviembre de 2026, chat de asesoría): al entrar a un sobre se ven sus movimientos, pero no se pueden filtrar por día, mes o año. Además, a veces los textos salen cortados con puntos suspensivos y quiere leerlos completos.

**Estado hoy**: `/sobres/[id]` muestra los últimos 30 movimientos del sobre, sin filtro (`movimientosDeSobre(sobreId, 30)`). `/movimientos` ya tiene el selector de periodo (Día, Semana, Mes, Año y Todo, con flechas y calendario), hecho con enlaces que funcionan sin JavaScript. Los cortes vienen de `truncate`, sobre todo en `FilaLista` (`src/components/ui.tsx`), que usan todas las listas. El caso más común es el subtítulo de una reasignación ("fecha · Por asignar → Inversión a largo plazo") en el celular. También hay cortes en la leyenda del anillo, la lista de sobres, las categorías y el desglose de ocasiones.

**Puntos de partida para la spec**:

- Poner en el sobre el mismo selector de periodo de Movimientos, con el mismo aspecto, los mismos parámetros y el mismo límite de filas. Falta decidir en la spec si el sobre se abre en el mes en curso o en Todo.
- Con un periodo elegido, mostrar el total de ese periodo: cuánto entró al sobre y cuánto salió.
- Ningún texto que escribió el usuario (nota, nombre de sobre, categoría o persona) se corta con puntos suspensivos: el texto pasa a la línea siguiente. Revisarlo en el celular y en ambos temas con `pnpm capturas`.

**Hecho** el 27 de noviembre de 2026, en la feature 016: el detalle del sobre tiene el selector de periodo de Movimientos (la misma pieza, `SelectorDePeriodo`), abre en Todo, muestra cuánto entró y salió en el periodo y lista por día con las filas de Movimientos, que se abren y vuelven al sobre. Ningún texto del desarrollador se corta con "…" en ninguna pantalla. Queda fuera: filtrar el sobre por tipo, categoría o etiqueta, y buscar por texto.
