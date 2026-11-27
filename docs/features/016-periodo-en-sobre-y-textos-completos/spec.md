# 016 · Periodo en el sobre y textos completos

Fecha: 2026-11-27. Estado: construida (pedido del desarrollador en el chat, observación 12).

## Para qué

Al entrar a un sobre se ven sus últimos 30 movimientos, sin filtro: no hay forma de ver qué pasó en un mes, un año o un
día, ni cuánto entró y salió en ese tiempo. Además, muchas listas cortan con "…" textos que escribió el desarrollador
(notas, nombres de sobres, categorías, personas), y no hay manera de leerlos enteros.

## Trazabilidad al plan

`docs/observaciones.md`, punto 12 (27 de noviembre de 2026). Plan, sección 4 (pantallas: detalle del sobre con su
historial). No cambia el plan; amplía el detalle del sobre con el mismo selector de periodo de Movimientos (spec 003).

## Criterios de aceptación

1. ★ Dado un sobre y un periodo (Día, Semana, Mes, Año o Todo), entonces la lista muestra solo los movimientos de ese
   sobre (que entran o salen de él) con fecha dentro del periodo, del más reciente al más viejo, agrupados por día. El
   historial importado de la app vieja no aparece, como hoy.
2. ★ Dado un periodo, entonces arriba de la lista se ve cuánto entró al sobre y cuánto salió en él, sumando todos los
   movimientos del periodo aunque la lista esté cortada. En Todo, entró menos salió es el saldo del sobre.
3. ★ Dado cada movimiento de la lista, entonces su monto es lo que le hizo a este sobre: en verde y con "+" si entró,
   con "−" si salió. Una reasignación desde este sobre resta; hacia este sobre, suma.
4. Dado que se abre un sobre, entonces el periodo es Todo. Las flechas pasan al periodo anterior o siguiente sin
   pasar de hoy (en Todo, apagadas); el calendario lleva a un día; sin JavaScript, un campo de fecha hace lo mismo. Un
   parámetro inválido en la dirección cae en Todo de hoy sin romper la página.
5. Dados más de 200 movimientos en el periodo, entonces se ven los 200 más recientes y "200 de N".
6. Dado un gasto, un ingreso, un pago, un cobro o una transferencia entre cuentas de la lista, entonces se abre
   tocándolo, como en Movimientos, y al guardar, borrar o deshacer vuelve al mismo sobre con el mismo periodo. Una
   dirección de vuelta que no sea `/`, Movimientos, una deuda o un sobre cae en Movimientos.
7. Dado un periodo sin movimientos, entonces lo dice ("No hay movimientos en este sobre en noviembre de 2026").
8. Dado cualquier texto que escribió el desarrollador (nota, nombre de sobre, cuenta, categoría, etiqueta, persona,
   ocasión), en cualquier lista, leyenda o cabecera, entonces se lee entero: baja de línea en vez de cortarse con "…".
   Comprobado con capturas de celular y escritorio en ambos temas.
9. Dado `/movimientos`, entonces el selector de periodo se ve y funciona igual que antes: la pieza pasa a ser compartida.

## Pantallas

- **Detalle del sobre** (`/sobres/[id]`), tarjeta "Movimientos de este sobre":
  - Debajo del título, el selector de periodo: pestañas Día, Semana, Mes, Año y Todo (`Pestanas`, llena), y debajo las
    flechas con el botón del calendario en el centro, que muestra el periodo ("Noviembre de 2026", "Todo"). Siempre en
    columna: la tarjeta ocupa 7 de 12 columnas en escritorio y no cabe en fila.
  - El resumen del periodo, en una línea: "Entró" con su `Cifra` en verde y "+", y "Salió" con "−"; con más de 200,
    "200 de N" a la derecha. Sin movimientos en el periodo no se muestra: lo dice el texto.
  - La lista agrupada por día: un encabezado pequeño por día (`etiquetaDia`: "Hoy", "Ayer", "Lunes 24 de noviembre"),
    y debajo las filas de `FilaMovimiento`, las mismas de Movimientos (círculo de categoría, título, detalle), con el
    monto del efecto en el sobre.
- **Pieza compartida nueva**, `SelectorDePeriodo` (`src/components/selector-periodo.tsx`): las pestañas de periodo, las
  flechas, el calendario y el formulario `<noscript>`. Recibe el periodo, la fecha, hoy, una función que arma cada
  enlace, la ruta del formulario sin JavaScript y sus campos ocultos, y si va en fila (Movimientos en escritorio) o en
  columna (el sobre).
- **Textos completos**: `truncate` y `line-clamp` dejan de usarse sobre textos del desarrollador; se usa `break-words`.
  Lugares: `FilaLista` (título y subtítulo), la lista de `/sobres` (nombre y descripción), la cabecera del sobre y de
  la deuda, el desglose de ocasiones, la leyenda de los dos anillos, las categorías (rejilla y vista previa), las filas
  del reparto, Por completar y el formulario de varios.

## Datos

Sin cambios de esquema ni migración. Lecturas nuevas en `src/db/movimientos-de-sobre.ts`, que reemplaza a
`movimientosDeSobre` de `consultas.ts`:

- `movimientosDeSobre(sobreId, rango, limite)`: las filas de `baseMovimientos` del sobre en el rango, sin historial.
- `resumenDeSobre(sobreId, rango)`: cantidad, lo que entró y lo que salió, con `efectoEnSobre` (la misma suma que los
  saldos), sobre el mismo filtro que la lista.

## Fuera de alcance

- Filtrar el sobre por tipo, categoría o etiqueta; buscar por texto; gráficas del sobre.
- Cambiar la vista de `/movimientos` más allá de compartir el selector.
- Textos que no escribe el desarrollador y caben siempre (etiquetas fijas de la interfaz).

## Pruebas antes del código

- `src/lib/periodos.ts`: `leerPeriodo(parametros, hoy, porDefecto)` y `consultaDePeriodo({ periodo, fecha }, hoy,
porDefecto)`, con Todo y con Mes por defecto; `leerFiltros` y `consultaDeFiltros` siguen igual.
- `destinoDeVuelta` acepta `/sobres/N` con `periodo` y `fecha`, y nada más.
- El efecto de cada fila sale de `cambioEnSobre` (`src/lib/saldos.ts`), que ya tiene pruebas.

## Riesgos y decisiones

- **Se abre en Todo**, para que nada de lo que se ve hoy desaparezca al entrar. Si el desarrollador prefiere el mes en
  curso, se cambia el valor por defecto en una línea.
- **La vuelta tras editar** amplía una lista de direcciones permitidas. Como la de Movimientos, la ruta es fija
  (`/sobres/` y un id) y la consulta solo admite letras, números, `=`, `&`, `%`, `.` y `-`: no abre una redirección a
  otro sitio.
- **Textos largos** hacen filas más altas; en la captura rápida no cambia nada (sus píldoras no llevan `truncate`).
