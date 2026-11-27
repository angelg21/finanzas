import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { type PeriodoElegido, esPeriodoActual, etiquetaPeriodo, moverPeriodo, tiposPeriodo } from "@/lib/periodos";
import { BotonCalendario } from "./calendario";
import { Boton, Entrada } from "./formulario";
import { Pestanas } from "./pestanas";

const textoPeriodo = { dia: "Día", semana: "Semana", mes: "Mes", anio: "Año", todo: "Todo" } as const;
const flecha = "grid size-10 place-items-center rounded-full";

/**
 * El periodo de una lista (specs 003 y 016): las pestañas Día, Semana, Mes, Año y Todo; las flechas al periodo anterior
 * y siguiente, sin pasar de hoy (en Todo, apagadas); y en el centro el calendario, que lleva a un día. Todo son enlaces
 * que arma `enlace`, así que funciona sin JavaScript; el calendario no, y en su lugar va un campo de fecha en
 * <noscript> que envía a `accion` con los `ocultos` de la página. En fila desde 1024 px en Movimientos; en columna en
 * el sobre, donde no cabe.
 */
export function SelectorDePeriodo({
  elegido,
  hoy,
  enlace,
  accion,
  ocultos = {},
  enFila = false,
}: {
  elegido: PeriodoElegido;
  hoy: string;
  enlace: (cambios: Partial<PeriodoElegido>) => string;
  accion: string;
  ocultos?: Record<string, string | number>;
  enFila?: boolean;
}) {
  const { periodo, fecha } = elegido;
  const actual = esPeriodoActual(periodo, fecha, hoy);
  return (
    <div className={`flex flex-col gap-2 ${enFila ? "lg:flex-row lg:items-center lg:gap-4" : ""}`}>
      <div className={enFila ? "lg:w-[300px]" : ""}>
        <Pestanas
          etiqueta="Periodo"
          llena
          activa={periodo}
          opciones={tiposPeriodo.map((t) => ({ clave: t, texto: textoPeriodo[t], href: enlace({ periodo: t }) }))}
        />
      </div>
      <nav
        aria-label="Cambiar de periodo"
        className={`flex items-center justify-between gap-2 ${enFila ? "lg:min-w-[260px]" : ""}`}
      >
        {/* Todo no tiene periodo anterior ni siguiente: las dos flechas quedan apagadas. */}
        {periodo === "todo" ? (
          <span aria-hidden className={`${flecha} text-texto-3 opacity-40`}>
            <ChevronLeft size={22} />
          </span>
        ) : (
          <Link
            href={enlace({ fecha: moverPeriodo(periodo, fecha, -1, hoy) })}
            aria-label="Periodo anterior"
            className={`${flecha} text-texto hover:bg-tarjeta-hover`}
          >
            <ChevronLeft size={22} aria-hidden />
          </Link>
        )}
        {/* Elegir un día lleva a ese día; desde ahí, Semana, Mes o Año muestran el suyo (se conserva la fecha). */}
        <BotonCalendario
          destino={enlace({ periodo: "dia", fecha: hoy })}
          elegida={periodo === "dia" ? fecha : ""}
          inicio={fecha}
          hoy={hoy}
        >
          {etiquetaPeriodo(periodo, fecha, hoy)}
        </BotonCalendario>
        {actual ? (
          <span aria-hidden className={`${flecha} text-texto-3 opacity-40`}>
            <ChevronRight size={22} />
          </span>
        ) : (
          <Link
            href={enlace({ fecha: moverPeriodo(periodo, fecha, 1, hoy) })}
            aria-label="Periodo siguiente"
            className={`${flecha} text-texto hover:bg-tarjeta-hover`}
          >
            <ChevronRight size={22} aria-hidden />
          </Link>
        )}
      </nav>
      <noscript>
        {/* Sin JavaScript el calendario no abre: un campo de fecha nativo hace lo mismo. */}
        <form method="get" action={accion} className="flex items-center gap-2">
          {Object.entries(ocultos).map(([nombre, valor]) => (
            <input key={nombre} type="hidden" name={nombre} value={valor} />
          ))}
          <input type="hidden" name="periodo" value="dia" />
          <Entrada
            type="date"
            name="fecha"
            defaultValue={fecha}
            max={hoy}
            aria-label="Ir a un día"
            className="flex-1"
          />
          <Boton type="submit" variante="secundario">
            Ver
          </Boton>
        </form>
      </noscript>
    </div>
  );
}
