import type { Metadata } from "next";
import { ArrowLeft, CalendarDays, CheckCircle2, Repeat } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AvisoPasajero } from "@/components/aviso-pasajero";
import { IconoSobre } from "@/components/icono-sobre";
import { FilaMovimiento } from "@/components/movimiento";
import { SelectorDePeriodo } from "@/components/selector-periodo";
import { Cifra, Dato, EncabezadoTarjeta, Pildora, Progreso, Tarjeta, TarjetaPalida } from "@/components/ui";
import { partidasDeSobre, reglaDeSobre, sobrePorId } from "@/db/consultas";
import { deudasConPendiente } from "@/db/deudas";
import { movimientosDeSobre, resumenDeSobre } from "@/db/movimientos-de-sobre";
import type { Sobre } from "@/db/schema";
import { aporteMensualCentavos, totalAnualCentavos } from "@/lib/fondos";
import { formatearCentavos } from "@/lib/dinero";
import { pendientePorSentido } from "@/lib/deudas";
import { hoyEnCaracas } from "@/lib/fechas";
import {
  type PeriodoElegido,
  type TipoPeriodo,
  consultaDePeriodo,
  cuandoPeriodo,
  etiquetaDia,
  leerPeriodo,
  rangoDePeriodo,
} from "@/lib/periodos";
import { cambioEnSobre } from "@/lib/saldos";
import { nivelParaIcono } from "@/lib/sobres";
import { avisoDeVuelta, enlaceDeEdicion } from "../../movimientos/[id]/valores";
import { BotonEliminarPartida, FormularioAporte, FormularioPartida, nombresMes } from "./formularios";
import { exigirSesion } from "@/app/sesion";

export const dynamic = "force-dynamic";

const nombreTipo: Record<Sobre["tipo"], string> = {
  por_asignar: "Por asignar",
  gastos: "Gastos del mes",
  familia: "Apoyo familiar",
  emergencia: "Fondo de emergencia",
  meta: "Meta",
  inversion: "Inversión a largo plazo",
  fondo: "Fondo de reserva",
  deudas: "Para pagar deudas",
  negocios: "Negocios",
};

export async function generateMetadata({ params }: PageProps<"/sobres/[id]">): Promise<Metadata> {
  await exigirSesion();
  const { id } = await params;
  const sobre = await sobrePorId(Number(id));
  return { title: sobre ? sobre.nombre : "Sobre" };
}

function fechaCorta(iso: string) {
  return iso.split("-").reverse().join("-");
}

/** El sobre se abre en Todo (spec 016, criterio 4): al entrar se ve lo mismo que antes del selector. */
const PERIODO_DEL_SOBRE: TipoPeriodo = "todo";
/** Como Movimientos: con más, "200 de N" (criterio 5). */
const LIMITE = 200;

export default async function DetalleSobre({ params, searchParams }: PageProps<"/sobres/[id]">) {
  await exigirSesion();
  const { id } = await params;
  const sobreId = Number(id);
  if (!Number.isInteger(sobreId)) notFound();
  const sobre = await sobrePorId(sobreId);
  if (!sobre) notFound();

  const hoy = hoyEnCaracas(new Date());
  const parametros = await searchParams;
  const elegido = leerPeriodo(parametros, hoy, PERIODO_DEL_SOBRE);
  const rango = rangoDePeriodo(elegido.periodo, elegido.fecha);
  const aviso = avisoDeVuelta(parametros);

  const [partidas, regla, movimientos, resumen, debidoCentavos] = await Promise.all([
    partidasDeSobre(sobreId),
    reglaDeSobre(sobreId),
    movimientosDeSobre(sobreId, rango, LIMITE),
    resumenDeSobre(sobreId, rango),
    // Deudas se mide contra lo que se debe, como en /sobres. Con datos rotos, sin medida (guardian-datos, T6).
    sobre.tipo === "deudas"
      ? deudasConPendiente().then(
          (deudas) => pendientePorSentido(deudas).deboCentavos,
          () => null,
        )
      : null,
  ]);

  const esFondo = sobre.tipo === "fondo";
  const totalAnual = totalAnualCentavos(partidas);
  const aporteCalculado = partidas.length > 0 ? aporteMensualCentavos(totalAnual) : null;
  const aporteManual = regla?.tipo === "fijo" ? regla.valor : null;
  const aporte = aporteCalculado ?? aporteManual ?? 0;
  const avance = sobre.topeCentavos ? sobre.saldoCentavos / sobre.topeCentavos : null;
  const nivel = nivelParaIcono({
    saldoCentavos: sobre.saldoCentavos,
    topeCentavos: sobre.topeCentavos,
    anualCentavos: partidas.length > 0 ? totalAnual : null,
    fijoMensualCentavos: regla?.activa && regla.tipo === "fijo" ? regla.valor : null,
    debidoCentavos,
  });

  const enlace = (cambios: Partial<PeriodoElegido>) =>
    `/sobres/${sobre.id}${consultaDePeriodo({ ...elegido, ...cambios }, hoy, PERIODO_DEL_SOBRE)}`;
  // Tocar un movimiento lo abre, y al guardar se vuelve aquí con el mismo periodo (criterio 6).
  const aqui = enlace({});
  const porDia = new Map<string, typeof movimientos>();
  for (const m of movimientos) porDia.set(m.fecha, [...(porDia.get(m.fecha) ?? []), m]);

  return (
    <main className="flex flex-col gap-4 lg:grid lg:grid-cols-12 lg:items-start lg:gap-5">
      <div className="flex items-center justify-between lg:col-span-12">
        <Link href="/sobres" className="flex items-center gap-1 text-[13px] font-semibold text-enlace hover:text-texto">
          <ArrowLeft size={16} aria-hidden />
          Sobres
        </Link>
        {aviso ? (
          <AvisoPasajero parametros={["editado", "borrado"]}>
            <Pildora tono="positiva">
              <CheckCircle2 size={13} aria-hidden />
              {aviso}
            </Pildora>
          </AvisoPasajero>
        ) : null}
      </div>

      <div className="flex flex-col gap-4 lg:col-span-7 lg:gap-5">
        <section className="hero rounded-tarjeta p-5 lg:p-6">
          <div className="flex items-center gap-3">
            <IconoSobre clave={sobre.id} tipo={sobre.tipo} nivel={nivel} tamano="lg" />
            <div className="min-w-0">
              <h1 className="break-words text-[20px] font-bold">{sobre.nombre}</h1>
              <p className="text-[13px] text-white/75">{nombreTipo[sobre.tipo] ?? sobre.tipo}</p>
            </div>
          </div>
          <div className="mt-4">
            <Cifra centavos={sobre.saldoCentavos} tamano="hero" />
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            {esFondo ? (
              <Pildora tono="hero">
                <Repeat size={13} aria-hidden />
                {formatearCentavos(aporte)} al mes
              </Pildora>
            ) : null}
            {regla && !esFondo ? (
              <Pildora tono="hero">
                <Repeat size={13} aria-hidden />
                {regla.tipo === "fijo"
                  ? `${formatearCentavos(regla.valor)} al mes`
                  : `${regla.valor / 100} % de lo que queda`}
              </Pildora>
            ) : null}
            {sobre.topeCentavos ? <Pildora tono="hero">Tope {formatearCentavos(sobre.topeCentavos)}</Pildora> : null}
          </div>
          {avance !== null ? (
            <div className="mt-4">
              <Progreso valor={avance} />
              <p className="mt-2 text-[12px] text-white/75">{Math.round(avance * 100)} % del tope</p>
            </div>
          ) : null}
        </section>

        <Tarjeta>
          <EncabezadoTarjeta titulo="Movimientos de este sobre" />
          <SelectorDePeriodo elegido={elegido} hoy={hoy} enlace={enlace} accion={`/sobres/${sobre.id}`} />

          {/* Cuánto entró y salió en el periodo, de todos sus movimientos aunque la lista se corte (criterio 2). */}
          {resumen.cantidad > 0 ? (
            <div className="mt-4 flex flex-wrap items-baseline gap-x-5 gap-y-1">
              <span className="flex items-baseline gap-1.5 text-[12px] font-semibold text-texto-3">
                Entró <Cifra centavos={resumen.entroCentavos} tono="positivo" signo tamano="sm" />
              </span>
              <span className="flex items-baseline gap-1.5 text-[12px] font-semibold text-texto-3">
                Salió <Cifra centavos={-resumen.salioCentavos} tamano="sm" />
              </span>
              {resumen.cantidad > movimientos.length ? (
                <span className="ml-auto text-[12px] text-texto-3">
                  {movimientos.length} de {resumen.cantidad}
                </span>
              ) : null}
            </div>
          ) : null}

          {movimientos.length === 0 ? (
            <p className="mt-4 text-[13px] text-texto-3">
              {elegido.periodo === "todo"
                ? "Todavía no hay movimientos en este sobre."
                : `No hay movimientos en este sobre ${cuandoPeriodo(elegido, hoy)}.`}
            </p>
          ) : (
            [...porDia.entries()].map(([fecha, delDia]) => (
              <section key={fecha} aria-label={etiquetaDia(fecha, hoy)} className="mt-4">
                <h3 className="px-1 text-[13px] font-bold text-texto-3">{etiquetaDia(fecha, hoy)}</h3>
                <ul className="divide-y divide-tarjeta-borde">
                  {delDia.map((m) => (
                    <li key={m.id}>
                      <FilaMovimiento m={m} efecto={cambioEnSobre(m, sobre.id)} href={enlaceDeEdicion(m, aqui)} />
                    </li>
                  ))}
                </ul>
              </section>
            ))
          )}
        </Tarjeta>
      </div>

      {esFondo ? (
        <div className="flex flex-col gap-4 lg:col-span-5 lg:gap-5">
          <TarjetaPalida>
            <EncabezadoTarjeta
              titulo="Desglose del año"
              palida
              derecha={<Pildora tono="navy">{formatearCentavos(aporte)} / mes</Pildora>}
            />
            <p className="text-[13px] text-palida-texto-2">
              Lo que esperas gastar en el año en estas ocasiones. El aporte mensual es el total entre doce, redondeado
              al dólar.
            </p>

            {partidas.length === 0 ? (
              <div className="mt-4 rounded-[16px] bg-pildora-blanca p-4">
                <p className="text-[13px] text-palida-texto-2">
                  Todavía no hay ocasiones. Mientras tanto vale el aporte fijo de abajo.
                </p>
                <div className="mt-3">
                  <FormularioAporte sobreId={sobreId} actualCentavos={aporte} />
                </div>
              </div>
            ) : (
              <ul className="mt-4 flex flex-col divide-y divide-palida-pista">
                {partidas.map((p) => (
                  <li key={p.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5">
                    <span className="min-w-0 flex-1">
                      <span className="block break-words text-[14px] font-semibold text-palida-texto">{p.nombre}</span>
                      <span className="flex flex-wrap items-center gap-x-2 text-[12px] text-palida-texto-2">
                        {p.mes ? (
                          <span className="inline-flex items-center gap-1">
                            <CalendarDays size={12} aria-hidden />
                            {nombresMes[p.mes - 1]}
                          </span>
                        ) : null}
                        <span>
                          {formatearCentavos(p.montoCentavos)}
                          {p.vecesPorAnio > 1 ? ` × ${p.vecesPorAnio}` : ""}
                        </span>
                      </span>
                    </span>
                    <span className="tabular text-[14px] font-bold text-palida-texto">
                      {formatearCentavos(p.montoCentavos * p.vecesPorAnio)}
                    </span>
                    <BotonEliminarPartida id={p.id} sobreId={sobreId} nombre={p.nombre} />
                  </li>
                ))}
              </ul>
            )}

            {partidas.length > 0 ? (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-palida-pista pt-3">
                <Dato etiqueta="Total anual">{formatearCentavos(totalAnual)}</Dato>
                <Dato etiqueta="Entre doce">{formatearCentavos(aporte)}</Dato>
              </div>
            ) : null}
          </TarjetaPalida>

          <Tarjeta>
            <EncabezadoTarjeta titulo="Agregar ocasión" />
            <FormularioPartida sobreId={sobreId} />
          </Tarjeta>
        </div>
      ) : (
        <div className="flex flex-col gap-4 lg:col-span-5 lg:gap-5">
          <TarjetaPalida>
            <EncabezadoTarjeta titulo="Cómo funciona" palida />
            <p className="text-[13px] text-palida-texto-2">{sobre.nota ?? "Sobre del presupuesto."}</p>
            {sobre.fechaObjetivo ? (
              <p className="mt-2 text-[13px] text-palida-texto-2">Fecha objetivo: {fechaCorta(sobre.fechaObjetivo)}.</p>
            ) : null}
          </TarjetaPalida>
        </div>
      )}
    </main>
  );
}
