import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  BanknoteArrowDown,
  BanknoteArrowUp,
  HandHelping,
  Shuffle,
} from "lucide-react";
import Link from "next/link";
import type { MovimientoReciente } from "@/db/consultas";
import { formatearCentavos, formatearTasaGuardada } from "@/lib/dinero";
import { signoDe } from "@/lib/saldos";
import { Cifra, CirculoCategoria } from "./ui";

const etiquetaTipo: Record<MovimientoReciente["tipo"], string> = {
  ingreso: "Ingreso",
  gasto: "Gasto",
  transferencia: "Transferencia",
  reasignacion: "Reasignación",
  pago_deuda: "Pago de deuda",
  prestamo: "Préstamo",
  cobro_prestamo: "Cobro de préstamo",
};

const iconoTipo = {
  ingreso: ArrowDownLeft,
  gasto: ArrowUpRight,
  transferencia: ArrowLeftRight,
  reasignacion: Shuffle,
  pago_deuda: BanknoteArrowUp,
  prestamo: HandHelping,
  cobro_prestamo: BanknoteArrowDown,
} as const;

/** "Pago a Papás", "Préstamo a Luis" o "Cobro de Luis" (spec 005, criterio 18); null si no es de deudas. */
export function tituloDeDeuda(tipo: MovimientoReciente["tipo"], persona: string | null): string | null {
  const quien = persona ?? "?";
  if (tipo === "pago_deuda") return `Pago a ${quien}`;
  if (tipo === "prestamo") return `Préstamo a ${quien}`;
  if (tipo === "cobro_prestamo") return `Cobro de ${quien}`;
  return null;
}

/**
 * Un movimiento como fila de lista (spec 003), en /movimientos y en los últimos movimientos del inicio: el círculo de
 * su categoría primero, la nota o la categoría, debajo el detalle, y el monto en USD a la derecha. Un gasto en
 * bolívares muestra también los Bs y la tasa. Las transferencias y reasignaciones llevan un círculo neutro y
 * "origen → destino". Pagos, préstamos y cobros de deudas, un círculo neutro con su icono y "Pago a Papás"; un pago
 * que también es gasto, el círculo de su categoría (spec 014). El signo sale de signoDe, como el de un gasto o un ingreso.
 * En el detalle de un sobre (spec 016), el monto es `efecto`, lo que le hizo a ese sobre: en verde con "+" si entró,
 * con "−" si salió, también en una reasignación.
 */
export function FilaMovimiento({ m, href, efecto }: { m: MovimientoReciente; href?: string; efecto?: number }) {
  const Icono = iconoTipo[m.tipo];
  const esMover = m.tipo === "transferencia" || m.tipo === "reasignacion";
  const deDeuda = tituloDeDeuda(m.tipo, m.persona);
  // Un pago que también es gasto (spec 014) lleva el círculo de su categoría, como un gasto.
  const neutro = esMover || (deDeuda !== null && !m.categoriaIcono);
  const signo = signoDe(m.tipo);
  const titulo =
    m.tipo === "transferencia"
      ? `${m.cuentaOrigen ?? "?"} → ${m.cuentaDestino ?? "?"}`
      : m.tipo === "reasignacion"
        ? `${m.sobreOrigen ?? "?"} → ${m.sobreDestino ?? "?"}`
        : (deDeuda ?? m.nota ?? m.categoria ?? etiquetaTipo[m.tipo]);
  const cuenta = signo < 0 ? m.cuentaOrigen : m.cuentaDestino;
  const detalle =
    deDeuda !== null
      ? [etiquetaTipo[m.tipo], m.categoria, cuenta, m.nota]
      : esMover
        ? // Con la tasa si fue a bolívares (spec 017).
          [etiquetaTipo[m.tipo], m.tasa ? formatearTasaGuardada(m.tasa) : null, m.nota]
        : // La etiqueta, si tiene (spec 008): "Sueldo remoto · Binance · SAX".
          [m.nota ? m.categoria : null, cuenta, m.etiqueta];

  const fila = (
    <div className="flex items-center gap-3 py-3">
      {neutro ? (
        <span
          aria-hidden
          className="grid size-10 shrink-0 place-items-center rounded-full bg-pildora-oscura text-pildora-oscura-texto"
        >
          <Icono size={19} strokeWidth={1.75} />
        </span>
      ) : (
        <CirculoCategoria icono={m.categoriaIcono ?? ""} color={m.categoriaColor ?? ""} />
      )}
      {/* La descripción se lee entera: baja de línea en vez de cortarse con "…" (pedido del desarrollador, 2026-11-09). */}
      <span className="min-w-0 flex-1">
        <span className="block break-words text-[15px] font-bold">{titulo}</span>
        <span className="mt-0.5 block break-words text-[13px] text-texto-3">{detalle.filter(Boolean).join(" · ")}</span>
      </span>
      <span className="flex shrink-0 flex-col items-end gap-0.5 text-right">
        {efecto !== undefined ? (
          <Cifra centavos={efecto} tono={efecto > 0 ? "positivo" : "texto"} signo />
        ) : signo < 0 ? (
          <Cifra centavos={-m.montoUsdCentavos} />
        ) : signo > 0 ? (
          <Cifra centavos={m.montoUsdCentavos} tono="positivo" signo />
        ) : (
          <Cifra centavos={m.montoCentavos} moneda={m.moneda} />
        )}
        {m.moneda === "VES" && !neutro ? (
          <span className="tabular text-[12px] text-texto-3">
            {formatearCentavos(m.montoCentavos, "VES")}
            {m.tasa ? ` · ${formatearTasaGuardada(m.tasa)}` : ""}
          </span>
        ) : null}
        {m.tipo === "transferencia" && m.montoDestinoCentavos !== null && m.monedaDestino ? (
          <span className="tabular text-[12px] text-texto-3">
            recibe {formatearCentavos(m.montoDestinoCentavos, m.monedaDestino)}
          </span>
        ) : null}
      </span>
    </div>
  );
  // Un gasto o un ingreso se edita tocando su fila (spec 006, criterio 11): la fila entera es el enlace. Un pago, un
  // cobro o una transferencia entre cuentas no se edita, se deshace (specs 007 y 011), y así lo oye el lector de pantalla.
  if (!href) return fila;
  const accion =
    m.tipo === "pago_deuda" || m.tipo === "cobro_prestamo" || m.tipo === "transferencia" ? "deshacer" : "editar";
  return (
    <Link
      href={href}
      className="-mx-2 block rounded-[14px] px-2 hover:bg-tarjeta-hover focus-visible:outline-2 focus-visible:outline-offset-2"
    >
      {fila}
      <span className="sr-only">, {accion}</span>
    </Link>
  );
}
