import { and, count, desc, eq, gte, lte, not, or, sql } from "drizzle-orm";
import type { Rango } from "@/lib/periodos";
import { baseMovimientos } from "./consultas";
import { db } from "./index";
import { movimientos } from "./schema";
import { efectoEnSobre, esHistorial } from "./sumas-de-saldo";

/*
  Lecturas del detalle de un sobre (spec 016): sus movimientos en un periodo y cuánto entró y salió en él. La lista y el
  resumen usan el mismo filtro, así el "200 de N" y los totales cuentan lo mismo aunque la lista se corte. El rango
  llega validado por `leerPeriodo`.
*/

/**
 * Lo que entra o sale del sobre, como origen o destino, con fecha en el rango. Sin el historial de la app vieja
 * (spec 012): no fue su dinero.
 */
function delSobre(sobreId: number, rango: Rango) {
  return and(
    or(eq(movimientos.sobreOrigenId, sobreId), eq(movimientos.sobreDestinoId, sobreId)),
    not(esHistorial),
    gte(movimientos.fecha, rango.desde),
    lte(movimientos.fecha, rango.hasta),
  );
}

/** Los movimientos del sobre en el periodo, del más reciente al más viejo, hasta `limite`. */
export async function movimientosDeSobre(sobreId: number, rango: Rango, limite = 200) {
  return baseMovimientos()
    .where(delSobre(sobreId, rango))
    .orderBy(desc(movimientos.fecha), desc(movimientos.id))
    .limit(limite);
}

/**
 * Cuántos movimientos tiene el sobre en el periodo y cuánto entró y salió, en USD, con `efectoEnSobre`: la misma suma
 * que su saldo. En Todo, entró menos salió es el saldo (criterio 2).
 */
export async function resumenDeSobre(sobreId: number, rango: Rango) {
  const efecto = efectoEnSobre(sobreId);
  const [fila] = await db
    .select({
      cantidad: count(),
      entroCentavos: sql<number>`coalesce(sum(greatest(${efecto}, 0)), 0)::bigint`.mapWith(Number),
      salioCentavos: sql<number>`coalesce(sum(greatest(-(${efecto}), 0)), 0)::bigint`.mapWith(Number),
    })
    .from(movimientos)
    .where(delSobre(sobreId, rango));
  return fila;
}
