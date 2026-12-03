# 017 · Progreso

## Etapas

- [x] Especificada (2026-12-03, pedido del desarrollador en el chat)
- [x] Construida y mirada (2026-12-03, falta que el desarrollador la valide en el teléfono)
- [ ] Verificada
- [ ] Revisada
- [ ] Fusionada

## Tareas

- [x] T1. `tasaDeCambio` y `prepararTransferencia` con bolívares, con sus pruebas vistas fallar.
- [x] T2. Formulario, página, detalle y fila de Movimientos.
- [x] T3. `scripts/comprobar-017.ts` en verde y capturas.
- [x] T4. Guardián de datos; plan y diseño al día.

## Notas

- 2026-12-03. T1: `tasaDeCambio` y los casos en bolívares de `prepararTransferencia`, 8 pruebas vistas fallar y luego en verde. La prueba de la 011 que rechazaba Bolívares como destino cambió con la regla (spec 017): ahora usa una cuenta que no existe; como origen sigue rechazado.
- 2026-12-03. T2 y T3: `comprobar-017 --url` y `comprobar-011 --url` en verde. Al mirar el formulario lleno con JavaScript apareció lo que el script no veía: "36.500" se leía como 36,50 y no salía la tasa. Se rechaza con un aviso, con su prueba vista fallar; y la unidad decía VES en vez de Bs.
- 2026-12-03. T4: guardián de datos, SEGURO DE APLICAR con una condición, ya cumplida: con dos cuentas en Bs, lo cambiado hacia la segunda no se podía gastar. Corregido (`cuentasDeDestino`), y también la coma dudosa (`avisoDeMiles`) y el aviso al deshacer (`avisoAlDeshacer`), con 3 pruebas vistas fallar.
- Abiertos del guardián, sin corregir: gastar a una tasa distinta de la del cambio deja un resto en USD con 0 Bs (100 USD a 365 gastados a 380: 3,95 USD; se arregla editando la tasa del gasto), y a la misma tasa en varias compras, hasta 3 centavos; con ese resto la cuenta no se archiva. Un pendiente en Bs se abre con "vendiendo" marcado, que contaría el cambio dos veces. La tasa no tiene techo útil. `movimientoParaEditar` tomaría un envío por venta si compartieran id de captura (solo fabricado; viene de la 011).
- La 016 pasó por el guardián el mismo día: SEGURO, solo informativos. Se había construido sin ese paso.
