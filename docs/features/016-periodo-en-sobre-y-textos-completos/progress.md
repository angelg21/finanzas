# 016 · Progreso

## Etapas

- [x] Especificada (2026-11-27, pedido del desarrollador en el chat; observación 12)
- [x] Construida y mirada (2026-11-27, falta que el desarrollador la valide en el teléfono)
- [ ] Verificada
- [ ] Revisada
- [ ] Fusionada

## Tareas

- [x] T1. `leerPeriodo` y `consultaDePeriodo` en `src/lib/periodos.ts`, con sus pruebas vistas fallar; `leerFiltros` las usa.
- [x] T2. `src/db/movimientos-de-sobre.ts` con la lista y el resumen por periodo; fuera el viejo `movimientosDeSobre`.
- [x] T3. `SelectorDePeriodo` compartido y `FilaMovimiento` con el efecto en un sobre; `/movimientos` igual que antes.
- [x] T4. El sobre con el selector, el resumen, la lista por día y los enlaces de edición; `destinoDeVuelta` con sobres.
- [x] T5. Textos completos en todas las listas, leyendas y cabeceras.
- [x] T6. `scripts/comprobar-016.ts` en verde y capturas de celular y escritorio en ambos temas.
- [x] T7. Plan, diseño y observaciones al día.

## Notas

- 2026-11-27. T1: `leerPeriodo`, `consultaDePeriodo` y `cuandoPeriodo` en `periodos.ts`; 6 pruebas nuevas vistas fallar y luego en verde. `leerFiltros` y `consultaDeFiltros` las usan, sus pruebas siguen en verde.
- 2026-11-27. T2: `src/db/movimientos-de-sobre.ts` con la lista y el resumen sobre el mismo filtro; el viejo `movimientosDeSobre(sobreId, 30)` de `consultas.ts`, fuera.
- 2026-11-27. T3: `SelectorDePeriodo` sale de `/movimientos`. Capturas de `/movimientos` antes y después: escritorio claro, escritorio oscuro y celular oscuro idénticos píxel a píxel; celular claro con una diferencia máxima de 5/255 en el 4 % de los píxeles, ruido del fondo (criterio 9). `FilaMovimiento` acepta `efecto`.
- 2026-11-27. T4: el sobre con el selector, el resumen y la lista por día; tocar una fila abre la edición y vuelve al sobre con su periodo (`destinoDeVuelta` acepta `/sobres/N`, 2 pruebas nuevas; la vuelta se llama "Sobre"). Capturas de Gastos del mes en Todo y en septiembre, e Inversión en noviembre (vacío): en Todo, entró 2.250 − salió 1.617 = 633, su saldo.
- 2026-11-27. T5: ningún `truncate` ni `line-clamp` en `src/` (16 lugares, `break-words`). Con un gasto temporal `demo-texto-016` de nota larga en Gastos del mes: la fila del sobre la muestra entera en el celular; borrado después. Capturas de `/sobres`, el inicio, `/cuentas` y `/categorias` en ambos temas sin cambios de forma con los nombres reales.
- 2026-11-27. T6: `pnpm exec tsx scripts/comprobar-016.ts --url http://localhost:3000` en verde: ★ 1 (54 casos, sobre por periodo), ★ 2 (resumen fila por fila y, en Todo, entró − salió = saldo de cada sobre), ★ 3 (37 reasignaciones), 5, 8 y, contra el servidor, 4, 6 y 7. Solo lee.
- 2026-11-27. T7: plan (Sobres y reparto), diseño (`SelectorDePeriodo`, `FilaMovimiento` con `efecto`, la regla de no cortar textos y el detalle del sobre) y observación 12 como hecha.
