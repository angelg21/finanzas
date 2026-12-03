# 017 · Cambiar dólares a bolívares sin un gasto

Fecha: 2026-12-03. Estado: construida (por pedido del desarrollador, antes de que lea la spec).

## Para qué

El desarrollador cambia USDT de Binance a bolívares y los gasta después, en varias compras. Hoy la app solo registra ese cambio como parte de un gasto ("Bolívares vendiendo USDT"); Transferir no acepta bolívares. Falta registrar el cambio solo.

## Trazabilidad al plan

Sección 4, "Gasto en bolívares, el único caso especial": los bolívares entraban solo con un gasto. Cambio pedido por el desarrollador el 2026-12-03: también se pueden cambiar antes. Reemplaza el "los bolívares no entran" de la spec 011 (criterio 2) solo para la cuenta de destino. El plan se actualiza en esta feature.

## Criterios de aceptación

1. ★ Dado una cuenta en dólares de la que salió X y una en bolívares a la que llegaron Y Bs, cuando lo registro en Transferir, entonces la primera baja X, la de bolívares sube Y Bs, vale X en USD, ningún sobre cambia y el cuadre se mantiene. Se guarda una sola transferencia con lo recibido en VES y la tasa.
2. ★ La tasa no se escribe: es Y / X con cuatro decimales, sin coma flotante. Si da menos de 1 Bs por dólar (montos al revés), no se guarda y lo dice. Un monto con un solo punto o coma y tres cifras detrás ("36.500") tampoco: la app lo leería como 36,50, y se pide escribirlo de una de las dos formas.
3. ★ Con bolívares, "Cuánto llegó" es obligatorio y puede pasar de lo que salió. No hay comisión aparte: va dentro de la tasa, y se ignora el sobre de la comisión.
4. ★ Los bolívares solo pueden ser el destino, y solo la cuenta en bolívares que usan los gastos (la primera activa): en otra quedarían sin poder gastarse. Entre cuentas en dólares todo sigue como en la 011.
5. ★ Un reintento no duplica, y "Deshacer transferencia" devuelve las dos cuentas a como estaban. Si esos bolívares ya se gastaron o la cuenta está archivada, avisa antes y no lo impide.
6. Al elegir Bolívares en "A" se ve la tasa mientras se escribe y desaparece la comisión. Sin JavaScript también se guarda.
7. En Movimientos → Mover sale "Binance → Bolívares", con los Bs recibidos y la tasa; también al abrirla.
8. ★ Un gasto posterior con "Bolívares del saldo" a esa tasa baja la cuenta de bolívares y el sobre; gastado todo, la cuenta queda en 0 Bs y el cuadre se mantiene.

## Pantallas

- `/nuevo/transferir`: "A" incluye la cuenta en bolívares; "De", no. Con bolívares, la ayuda de "Cuánto llegó" cambia y debajo va la línea "Tasa: 365,00 Bs/USD", en el lugar de la comisión.
- `/nuevo`: el detalle de Transferir dice "Entre cuentas, o de dólares a bolívares."
- `FilaMovimiento`: en una transferencia con tasa, la tasa va en el detalle. `/movimientos/[id]`: los Bs recibidos y la tasa.

## Datos

Sin migración: la transferencia ya admite otra moneda de destino y tasa (la usa la venta de un gasto). Lleva la referencia `captura-<id>-envio` de la 011, así que se deshace igual y ningún gasto la toma por su venta.

## Fuera de alcance

De bolívares a dólares, escribir la tasa en vez de los Bs, proponer la última tasa al gastar del saldo, y editar el cambio (se deshace y se registra otra vez).

## Pruebas antes del código

`tasaDeCambio` en `dinero.test.ts`; los casos en bolívares de `prepararTransferencia` en `transferencias.test.ts`. La prueba de la 011 que rechazaba Bolívares como destino cambia porque cambia la regla; como origen sigue rechazado.

## Riesgos y decisiones

- **Contar dos veces el cambio**: tras registrarlo aquí, el gasto va con "Bolívares del saldo". Con "Bolívares vendiendo USDT" se vendería otra vez. Se avisa al desarrollador.
- Si se gasta del saldo a una tasa distinta de la del cambio, queda un resto en USD en la cuenta con 0 Bs. Ya pasaba con el vuelto de un gasto (spec 001); no se cambia.
