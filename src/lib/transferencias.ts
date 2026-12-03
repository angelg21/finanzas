/**
 * Transferir entre cuentas (spec 011): pasar dinero de una cuenta en dólares a otra, con lo que salió y lo que llegó.
 * Lo que llegó es la transferencia: una cuenta baja y la otra sube, y los sobres no cambian (plan, sección 4). La
 * diferencia es la comisión: un gasto desde la cuenta de origen, del sobre que se elija, en "Comisiones". Así la
 * cuenta de origen baja todo lo que salió, la de destino sube lo que llegó, y el cuadre se mantiene: las cuentas y los
 * sobres bajan lo mismo, la comisión. USD, USDT y USDC valen 1 a 1. Es pura: la base busca o crea la categoría y
 * escribe las dos filas juntas.
 *
 * De dólares a bolívares (spec 017): lo que llegó va en Bs y la tasa sale de los dos montos. Ahí no hay comisión aparte,
 * va dentro de la tasa. Los bolívares solo son destino; gastarlos es un gasto con "Bolívares del saldo".
 */
import { type Moneda, aCentavos, formatearCentavos, formatearCifra, tasaDeCambio, tasaDecimal } from "./dinero";
import { fechaDesdeAtajo, fechaValida } from "./fechas";
import { sobreAceptaGasto } from "./gastos";

export type CuentaParaTransferir = { id: number; nombre: string; moneda: Moneda };
export type SobreParaComision = { id: number; nombre: string; tipo: string };

/** Lo que llega del formulario, con los montos como texto. */
export type EntradaTransferencia = {
  origenId: number | null;
  destinoId: number | null;
  salio: string;
  /** "" si llegó lo mismo que salió: sin comisión. A una cuenta en bolívares, los Bs que llegaron: obligatorio. */
  llego: string;
  /** El sobre que paga la comisión; solo hace falta si la hay. */
  sobreId: number | null;
  /** "hoy", "ayer" o el día, como en la captura de gasto. */
  fecha: string;
  nota: string;
};

export type ErroresTransferencia = Partial<
  Record<"origen" | "destino" | "salio" | "llego" | "sobre" | "fecha", string>
>;

/** La transferencia lista para insertar, con la forma que exige el check por tipo. */
export type FilaTransferencia = {
  fecha: string;
  tipo: "transferencia";
  montoCentavos: number;
  moneda: Moneda;
  montoUsdCentavos: number;
  /** Solo si cambia de moneda: lo que recibe la cuenta destino, 1 a 1 (USD a USDT) o en bolívares. */
  montoDestinoCentavos: number | null;
  monedaDestino: Moneda | null;
  /** Solo a bolívares: Bs por dólar, con cuatro decimales, como la columna numeric(14,4). */
  tasa: string | null;
  cuentaOrigenId: number;
  cuentaDestinoId: number;
  sobreOrigenId: null;
  sobreDestinoId: null;
  categoriaId: null;
  deudaId: null;
  nota: string | null;
  origen: "manual";
};

/** La comisión: un gasto desde la cuenta de origen. La categoría la pone la base ("Comisiones"). */
export type FilaComision = {
  fecha: string;
  tipo: "gasto";
  montoCentavos: number;
  moneda: Moneda;
  montoUsdCentavos: number;
  montoDestinoCentavos: null;
  monedaDestino: null;
  tasa: null;
  cuentaOrigenId: number;
  cuentaDestinoId: null;
  sobreOrigenId: number;
  sobreDestinoId: null;
  deudaId: null;
  nota: string | null;
  origen: "manual";
};

export type TransferenciaPreparada =
  | { ok: true; transferencia: FilaTransferencia; comision: FilaComision | null }
  | { ok: false; errores: ErroresTransferencia };

/** El nombre de la categoría de gasto de las comisiones: se crea la primera vez que hace falta. */
export const categoriaDeComisiones = "Comisiones";

function leerMonto(texto: string): number | string {
  if (texto.trim() === "") return "Escribe el monto";
  try {
    const centavos = aCentavos(texto);
    if (centavos >= 1) return centavos;
  } catch {
    // aCentavos lanza con un mensaje técnico; al usuario se le muestra el del campo.
  }
  return "Escribe un monto mayor que cero";
}

/**
 * "36.500" y "36,500" se leen como 36,50 en toda la app (dinero.ts). Al cambiar a bolívares eso guardaría mil veces
 * menos, y con una tasa de más de 1.000 Bs/USD ni la tasa lo delataría: un solo separador con tres cifras detrás no se
 * adivina, se pide escribirlo de una de las dos formas.
 */
export function avisoDeMiles(texto: string): string | null {
  const limpio = texto.replace(/\s/g, "");
  if (!/^\d+[.,]\d{3}$/.test(limpio)) return null;
  return `No queda claro: escribe ${limpio.replace(/[.,]/, "")} o ${formatearCifra(aCentavos(limpio))}`;
}

/**
 * Las cuentas a las que se puede transferir: las de dólares y la primera en bolívares, que es la que usan los gastos en
 * bolívares. A otra en bolívares el dinero entraría y no habría cómo gastarlo (guardian-datos, 017).
 */
export function cuentasDeDestino<C extends { id: number; moneda: Moneda }>(cuentas: C[]): C[] {
  const bolivares = cuentas.find((c) => c.moneda === "VES");
  return cuentas.filter((c) => c.moneda !== "VES" || c.id === bolivares?.id);
}

/** Lo que conviene saber antes de deshacer un cambio a bolívares (spec 017). No lo impide: es la forma de corregirlo. */
export function avisoAlDeshacer(
  destino: { nombre: string; saldoCentavos: number; activa: boolean },
  bsCentavos: number,
): string[] {
  const queda = destino.saldoCentavos - bsCentavos;
  const avisos: string[] = [];
  if (queda < 0) {
    avisos.push(
      `Ya gastaste parte de esos bolívares: ${destino.nombre} quedará en ${formatearCentavos(queda, "VES")} hasta que registres el cambio otra vez.`,
    );
  }
  if (!destino.activa) {
    avisos.push(`${destino.nombre} está archivada: para registrar el cambio otra vez, primero restáurala en Cuentas.`);
  }
  return avisos;
}

export function prepararTransferencia(
  e: EntradaTransferencia,
  cuentas: CuentaParaTransferir[],
  sobres: SobreParaComision[],
  hoy: string,
): TransferenciaPreparada {
  const origen = cuentas.find((c) => c.id === e.origenId && c.moneda !== "VES");
  const destino = cuentasDeDestino(cuentas).find((c) => c.id === e.destinoId);
  const aBolivares = destino?.moneda === "VES";
  const errores: ErroresTransferencia = {};
  if (!origen) errores.origen = "Elige de qué cuenta salió";
  if (!destino) errores.destino = "Elige a qué cuenta llegó";
  else if (origen && destino.id === origen.id) errores.destino = "Elige otra cuenta";

  const leer = (texto: string) => (aBolivares ? avisoDeMiles(texto) : null) ?? leerMonto(texto);
  const salio = leer(e.salio);
  if (typeof salio === "string") errores.salio = salio;
  const sinLlego = e.llego.trim() === "";
  const llego = !sinLlego ? leer(e.llego) : aBolivares ? "Escribe cuántos bolívares llegaron" : salio;
  const conMontos = typeof salio === "number" && typeof llego === "number";
  const tasa = aBolivares && conMontos ? tasaDeCambio(salio, llego) : null;
  if (typeof llego === "string") errores.llego = llego;
  else if (aBolivares && conMontos && tasa === null)
    errores.llego =
      llego < salio ? "Revisa los montos: da menos de 1 Bs por dólar" : "Revisa los montos: la tasa es demasiado alta";
  else if (!aBolivares && conMontos && llego > salio) errores.llego = "No puede pasar de lo que salió";

  const comision = !aBolivares && conMontos ? salio - llego : 0;
  const sobre = sobres.find((s) => s.id === e.sobreId && sobreAceptaGasto(s.tipo));
  if (comision > 0 && !sobre) errores.sobre = "Elige de qué sobre sale la comisión";

  const fecha = fechaDesdeAtajo(e.fecha, hoy);
  if (!fechaValida(fecha, hoy)) errores.fecha = "Elige hoy o un día anterior";

  if (
    !origen ||
    !destino ||
    typeof salio === "string" ||
    typeof llego === "string" ||
    Object.keys(errores).length > 0
  ) {
    return { ok: false, errores };
  }
  const nota = e.nota.trim() || null;
  const cambiaDeMoneda = origen.moneda !== destino.moneda;
  // A bolívares, sale todo en dólares y llega en Bs. Entre dólares, la transferencia es lo que llegó; el resto, comisión.
  const enviado = aBolivares ? salio : llego;
  return {
    ok: true,
    transferencia: {
      fecha,
      tipo: "transferencia",
      montoCentavos: enviado,
      moneda: origen.moneda,
      montoUsdCentavos: enviado,
      montoDestinoCentavos: cambiaDeMoneda ? llego : null,
      monedaDestino: cambiaDeMoneda ? destino.moneda : null,
      tasa: tasa === null ? null : tasaDecimal(tasa),
      cuentaOrigenId: origen.id,
      cuentaDestinoId: destino.id,
      sobreOrigenId: null,
      sobreDestinoId: null,
      categoriaId: null,
      deudaId: null,
      nota,
      origen: "manual",
    },
    comision:
      comision > 0 && sobre
        ? {
            fecha,
            tipo: "gasto",
            montoCentavos: comision,
            moneda: origen.moneda,
            montoUsdCentavos: comision,
            montoDestinoCentavos: null,
            monedaDestino: null,
            tasa: null,
            cuentaOrigenId: origen.id,
            cuentaDestinoId: null,
            sobreOrigenId: sobre.id,
            sobreDestinoId: null,
            deudaId: null,
            nota: `Comisión de la transferencia a ${destino.nombre}`,
            origen: "manual",
          }
        : null,
  };
}
