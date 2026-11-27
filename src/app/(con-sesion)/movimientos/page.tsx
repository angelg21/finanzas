import type { Metadata } from "next";
import { GraficaCategorias } from "@/components/grafica-categorias";
import { PildorasDeFiltro } from "@/components/pildoras-de-filtro";
import { FilaMovimiento } from "@/components/movimiento";
import { Pestanas } from "@/components/pestanas";
import { SelectorDePeriodo } from "@/components/selector-periodo";
import { CheckCircle2 } from "lucide-react";
import { Cifra, Pildora, Tarjeta, TituloPagina } from "@/components/ui";
import { AvisoPasajero } from "@/components/aviso-pasajero";
import {
  type MovimientoDelPeriodo,
  categoriaDeLaPestana,
  etiquetasDelPeriodo,
  movimientosDelPeriodo,
  resumenPorDia,
  totalesPorEtiqueta,
  totalesPorCategoria,
} from "@/db/movimientos-del-periodo";
import { etiquetaPorId } from "@/db/etiquetas";
import { exigirSesion } from "@/app/sesion";
import { avisoDeVuelta, enlaceDeEdicion } from "./[id]/valores";
import { distribuirPorCategoria } from "@/lib/distribucion";
import { colorDeEtiqueta, leerIdEtiqueta } from "@/lib/etiquetas";
import { hoyEnCaracas } from "@/lib/fechas";
import {
  type Filtros,
  consultaDeFiltros,
  cuandoPeriodo,
  etiquetaDia,
  etiquetaPeriodo,
  leerFiltros,
  pestanasMovimientos,
  rangoDePeriodo,
} from "@/lib/periodos";

export const metadata: Metadata = { title: "Movimientos" };
export const dynamic = "force-dynamic";

const LIMITE = 200;
/** Todo es para ver la lista entera, también el historial importado (spec 012): con el corte de los demás no se vería. */
const LIMITE_TODO = 1000;
const textoPestana = { gastos: "Gastos", ingresos: "Ingresos", mover: "Mover" } as const;
const nada = {
  gastos: "No hay gastos",
  ingresos: "No hay ingresos",
  mover: "No hay movimientos entre cuentas ni sobres",
} as const;

/**
 * Movimientos (spec 003): Gastos, Ingresos y Mover; el periodo con sus flechas; en Gastos e Ingresos, el anillo con su
 * leyenda que filtra y las píldoras (spec 008); y la lista por día. Todo son enlaces con parámetros que valida
 * `leerFiltros`: funciona sin JavaScript. Dos tandas en paralelo: los totales del anillo y, con filtros, la categoría
 * por su tipo y la etiqueta; después la lista, el resumen por día y los totales de las píldoras.
 */
export default async function Movimientos({ searchParams }: PageProps<"/movimientos">) {
  await exigirSesion();
  const hoy = hoyEnCaracas(new Date());
  const parametros = await searchParams;
  const pedidos = leerFiltros(parametros, hoy);
  const aviso = avisoDeVuelta(parametros);
  // Spec 008: la etiqueta se valida aparte, sin tocar los filtros de la 003, y viaja en los enlaces de la página. Una
  // que no existe no filtra, y en Mover no aplica: solo gastos e ingresos llevan etiqueta (revisión de la 008).
  const idEtiqueta = leerIdEtiqueta(parametros.etiqueta);
  const rango = rangoDePeriodo(pedidos.periodo, pedidos.fecha);
  const conAnillo = pedidos.pestana !== "mover";
  // En Ingresos, a pedido del desarrollador (2026-11-09), el anillo va por etiqueta (de qué cliente entró) y las
  // píldoras, por categoría. En Gastos, como en las specs 003 y 008: anillo por categoría y píldoras por etiqueta.
  const anilloPorEtiqueta = pedidos.pestana === "ingresos";

  const [porCategoria, porEtiqueta, categoria, etiqueta] =
    pedidos.pestana === "mover"
      ? [[], [], null, null]
      : await Promise.all([
          anilloPorEtiqueta ? [] : totalesPorCategoria(pedidos.pestana, rango),
          anilloPorEtiqueta ? totalesPorEtiqueta(pedidos.pestana, rango) : [],
          // Filtra cualquier categoría del tipo de la pestaña, aunque no tenga movimientos en el periodo: entonces lo
          // dice y el filtro sigue en las flechas y el calendario (criterio 6). Una de otro tipo, o que no existe, no.
          pedidos.categoria === null ? null : categoriaDeLaPestana(pedidos.pestana, pedidos.categoria),
          idEtiqueta === null ? null : etiquetaPorId(idEtiqueta),
        ]);
  const filtros: Filtros = { ...pedidos, categoria: categoria?.categoriaId ?? null };
  const [lista, dias, pildoras] = await Promise.all([
    movimientosDelPeriodo(
      filtros.pestana,
      rango,
      filtros.categoria,
      filtros.periodo === "todo" ? LIMITE_TODO : LIMITE,
      etiqueta?.id ?? null,
    ),
    resumenPorDia(filtros.pestana, rango, filtros.categoria, etiqueta?.id ?? null),
    filtros.pestana === "mover"
      ? []
      : anilloPorEtiqueta
        ? totalesPorCategoria(filtros.pestana, rango, etiqueta?.id ?? null).then((cs) =>
            cs.map((c) => ({ id: c.categoriaId, nombre: c.nombre, centavos: c.centavos })),
          )
        : etiquetasDelPeriodo(filtros.pestana, rango, filtros.categoria),
  ]);

  const enlace = (cambios: Partial<Filtros> & { etiqueta?: number | null }) => {
    const { etiqueta: conEtiqueta = etiqueta?.id ?? null, ...resto } = cambios;
    const base = `/movimientos${consultaDeFiltros({ ...filtros, ...resto }, hoy)}`;
    if (!conEtiqueta) return base;
    return `${base}${base.includes("?") ? "&" : "?"}etiqueta=${conEtiqueta}`;
  };
  // La activa siempre tiene su píldora, aunque no tenga movimientos en el periodo: tocarla otra vez la quita (revisión
  // de la 008, hallazgo 3). En Ingresos la píldora activa es la categoría.
  const activa = anilloPorEtiqueta ? categoria && { id: categoria.categoriaId, nombre: categoria.nombre } : etiqueta;
  const conActiva =
    activa && !pildoras.some((p) => p.id === activa.id) ? [...pildoras, { ...activa, centavos: 0 }] : pildoras;
  const opcionesPildoras = conActiva.map((p) => {
    const otra = p.id === activa?.id ? null : p.id;
    return {
      clave: String(p.id),
      nombre: p.nombre,
      centavos: p.centavos,
      activa: p.id === activa?.id,
      href: enlace(anilloPorEtiqueta ? { categoria: otra } : { etiqueta: otra }),
    };
  });
  const { total, porciones } = distribuirPorCategoria(
    anilloPorEtiqueta
      ? porEtiqueta.map((e) => ({
          clave: String(e.id ?? "sin-etiqueta"),
          nombre: e.nombre ?? "Sin etiqueta",
          color: colorDeEtiqueta(e.id),
          centavos: e.centavos,
          // "Sin etiqueta" no es un filtro: tocarla muestra todas.
          href: enlace({ etiqueta: e.id }),
        }))
      : porCategoria.map((c) => ({
          clave: String(c.categoriaId),
          nombre: c.nombre,
          color: c.color,
          centavos: c.centavos,
          href: enlace({ categoria: c.categoriaId }),
        })),
  );
  const cuantos = dias.reduce((a, d) => a + d.cantidad, 0);
  const porDia = new Map(dias.map((d) => [d.fecha, d.centavos]));

  const grupos = new Map<string, MovimientoDelPeriodo[]>();
  for (const m of lista) grupos.set(m.fecha, [...(grupos.get(m.fecha) ?? []), m]);

  const listaDelPeriodo = (
    <div className="flex flex-col gap-4">
      {conAnillo ? (
        <div className="flex items-baseline justify-between gap-3 px-1">
          <h2 className="flex items-baseline gap-1.5 text-[15px] font-bold">
            {[categoria?.nombre, etiqueta?.nombre].filter(Boolean).join(" · ") || "Todas"} ·{" "}
            <Cifra centavos={etiqueta || categoria ? dias.reduce((a, d) => a + d.centavos, 0) : total} tamano="md" />
          </h2>
          {cuantos > lista.length ? (
            <span className="text-[12px] text-texto-3">
              {lista.length} de {cuantos}
            </span>
          ) : null}
        </div>
      ) : cuantos > lista.length ? (
        <p className="px-1 text-[12px] text-texto-3">
          {lista.length} de {cuantos}
        </p>
      ) : null}

      {lista.length === 0 ? (
        <Tarjeta>
          <p className="text-texto-2">
            {nada[filtros.pestana]}
            {categoria ? ` de ${categoria.nombre}` : ""}
            {etiqueta ? ` con ${etiqueta.nombre}` : ""} {cuandoPeriodo(filtros, hoy)}.
          </p>
        </Tarjeta>
      ) : (
        [...grupos.entries()].map(([fecha, movimientos]) => (
          <section key={fecha} aria-label={etiquetaDia(fecha, hoy)}>
            <div className="mb-2 flex items-center justify-between gap-3 px-1">
              <h3 className="text-[13px] font-bold text-texto-3">{etiquetaDia(fecha, hoy)}</h3>
              {conAnillo ? (
                <Cifra
                  centavos={filtros.pestana === "gastos" ? -(porDia.get(fecha) ?? 0) : (porDia.get(fecha) ?? 0)}
                  signo={filtros.pestana === "ingresos"}
                  tamano="sm"
                  tono="texto-3"
                />
              ) : null}
            </div>
            <Tarjeta className="py-1 lg:py-1">
              <ul className="divide-y divide-tarjeta-borde">
                {movimientos.map((m) => (
                  <li key={m.id}>
                    <FilaMovimiento m={m} href={enlaceDeEdicion(m, enlace({}))} />
                  </li>
                ))}
              </ul>
            </Tarjeta>
          </section>
        ))
      )}
    </div>
  );

  return (
    <main className="flex flex-col gap-4 lg:gap-5">
      <TituloPagina titulo="Movimientos" />
      {aviso ? (
        <AvisoPasajero parametros={["editado", "borrado"]}>
          <Pildora tono="positiva">
            <CheckCircle2 size={13} aria-hidden />
            {aviso}
          </Pildora>
        </AvisoPasajero>
      ) : null}

      {/* En fila solo desde 1280 px: entre 1024 y 1279 los tres controles no caben junto a la barra lateral. */}
      <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
        <div className="xl:w-[360px]">
          <Pestanas
            etiqueta="Tipo de movimiento"
            llena
            activa={filtros.pestana}
            opciones={pestanasMovimientos.map((p) => ({
              clave: p,
              texto: textoPestana[p],
              // Mover no lleva etiquetas: ir ahí no se lleva el filtro (revisión de la 008, hallazgo 2).
              href: enlace({ pestana: p, categoria: null, ...(p === "mover" ? { etiqueta: null } : {}) }),
            }))}
          />
        </div>
        <SelectorDePeriodo
          elegido={filtros}
          hoy={hoy}
          enlace={enlace}
          accion="/movimientos"
          ocultos={{
            ...(filtros.pestana !== "gastos" ? { tipo: filtros.pestana } : {}),
            ...(filtros.categoria !== null ? { categoria: filtros.categoria } : {}),
            ...(etiqueta ? { etiqueta: etiqueta.id } : {}),
          }}
          enFila
        />
      </div>

      <PildorasDeFiltro etiqueta={anilloPorEtiqueta ? "Categorías" : "Etiquetas"} opciones={opcionesPildoras} />

      {conAnillo ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:gap-5">
          <div className="lg:sticky lg:top-6 lg:col-span-5 lg:self-start">
            <Tarjeta>
              <GraficaCategorias
                titulo={`${textoPestana[filtros.pestana]} por ${anilloPorEtiqueta ? "etiqueta" : "categoría"}, ${etiquetaPeriodo(filtros.periodo, filtros.fecha, hoy)}`}
                etiquetaCentro={filtros.pestana === "gastos" ? "USD EN GASTOS" : "USD EN INGRESOS"}
                total={total}
                elegida={
                  anilloPorEtiqueta ? etiqueta && String(etiqueta.id) : categoria && String(categoria.categoriaId)
                }
                hrefTodas={enlace(anilloPorEtiqueta ? { etiqueta: null } : { categoria: null })}
                porciones={porciones}
              />
            </Tarjeta>
          </div>
          <div className="lg:col-span-7">{listaDelPeriodo}</div>
        </div>
      ) : (
        <div className="w-full lg:mx-auto lg:max-w-[760px]">{listaDelPeriodo}</div>
      )}
    </main>
  );
}
