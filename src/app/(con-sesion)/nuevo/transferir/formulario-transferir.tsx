"use client";

import { useActionState, useState } from "react";
import { SelectorFecha } from "@/components/calendario";
import { Boton, Campo, CampoMonto, Entrada, ErrorCampo, SelectorPildoras } from "@/components/formulario";
import { type Moneda, formatearCentavos, formatearTasa, montoPositivo, tasaDeCambio, unidadDe } from "@/lib/dinero";
import { avisoDeMiles, cuentasDeDestino } from "@/lib/transferencias";
import { transferirConFallas } from "./transferir-con-fallas";
import type { ErroresFormularioTransferir, EstadoTransferir, ValoresTransferir } from "./valores";

type Cuenta = { id: number; nombre: string; moneda: Moneda; saldoCentavos: number };
type Sobre = { id: number; nombre: string };

/**
 * Transferir entre cuentas (spec 011): de qué cuenta, a qué cuenta, cuánto salió y cuánto llegó. Si llegó menos, la
 * diferencia es la comisión, un gasto del sobre que se elija. A una cuenta en bolívares (spec 017), lo que llegó va en
 * Bs y en vez de la comisión se ve la tasa. Sin JavaScript, radios y campos; con él, la comisión o la tasa se ven
 * mientras se escribe.
 */
export function FormularioTransferir({
  inicial,
  cuentas,
  sobres,
  hoy,
}: {
  inicial: ValoresTransferir;
  cuentas: Cuenta[];
  sobres: Sobre[];
  hoy: string;
}) {
  const [estado, enviar, pendiente] = useActionState<EstadoTransferir, FormData>(transferirConFallas, {
    ronda: 0,
    estado: "inicial",
  });
  return (
    <Campos
      key={estado.ronda}
      cuentas={cuentas}
      sobres={sobres}
      hoy={hoy}
      valores={estado.estado === "inicial" ? inicial : estado.valores}
      errores={estado.estado === "error" ? estado.errores : {}}
      enviar={enviar}
      pendiente={pendiente}
    />
  );
}

function Campos({
  cuentas,
  sobres,
  hoy,
  valores,
  errores,
  enviar,
  pendiente,
}: {
  cuentas: Cuenta[];
  sobres: Sobre[];
  hoy: string;
  valores: ValoresTransferir;
  errores: ErroresFormularioTransferir;
  enviar: (datos: FormData) => void;
  pendiente: boolean;
}) {
  const [origenId, setOrigenId] = useState(valores.origenId);
  const [destinoId, setDestinoId] = useState(valores.destinoId);
  const [salio, setSalio] = useState(valores.salio);
  const [llego, setLlego] = useState(valores.llego);
  const [fecha, setFecha] = useState(valores.fecha);
  const opcion = (c: Cuenta) => ({
    valor: String(c.id),
    texto: c.nombre,
    detalle: formatearCentavos(c.saldoCentavos, c.moneda),
  });
  const moneda = cuentas.find((c) => String(c.id) === origenId)?.moneda ?? "USD";
  const monedaDestino = cuentas.find((c) => String(c.id) === destinoId)?.moneda ?? moneda;
  const deSalio = montoPositivo(salio);
  const deLlego = llego.trim() === "" ? deSalio : montoPositivo(llego);
  const aBolivares = monedaDestino === "VES";
  const comision = !aBolivares && deSalio !== null && deLlego !== null && deLlego < deSalio ? deSalio - deLlego : 0;
  const bsQueLlegaron = montoPositivo(llego);
  const montoDudoso = aBolivares ? (avisoDeMiles(salio) ?? avisoDeMiles(llego)) : null;
  const tasa =
    aBolivares && montoDudoso === null && deSalio !== null && bsQueLlegaron !== null
      ? tasaDeCambio(deSalio, bsQueLlegaron)
      : null;

  return (
    <form action={enviar} className="flex flex-col gap-5">
      <input type="hidden" name="idCaptura" value={valores.idCaptura} />
      <SelectorPildoras
        etiqueta="De"
        name="origenId"
        opciones={cuentas.filter((c) => c.moneda !== "VES").map(opcion)}
        valorInicial={valores.origenId}
        onCambio={setOrigenId}
        envolver
        error={errores.origen}
      />
      <SelectorPildoras
        etiqueta="A"
        name="destinoId"
        opciones={cuentasDeDestino(cuentas).map(opcion)}
        valorInicial={valores.destinoId}
        onCambio={setDestinoId}
        envolver
        error={errores.destino}
      />
      <Campo etiqueta="Cuánto salió" error={errores.salio}>
        <CampoMonto
          name="salio"
          defaultValue={valores.salio}
          unidad={moneda}
          onChange={(e) => setSalio(e.target.value)}
        />
      </Campo>
      <Campo
        etiqueta="Cuánto llegó"
        ayuda={aBolivares ? "Los bolívares que recibiste" : "Vacío si llegó lo mismo"}
        error={errores.llego}
      >
        <CampoMonto
          name="llego"
          defaultValue={valores.llego}
          unidad={unidadDe(monedaDestino)}
          onChange={(e) => setLlego(e.target.value)}
        />
      </Campo>
      {comision > 0 ? (
        <p aria-live="polite" className="text-[13px] font-semibold text-texto-2">
          Comisión: {formatearCentavos(comision, moneda)}. Se registra como un gasto, en Comisiones.
        </p>
      ) : null}
      {montoDudoso !== null ? (
        <p aria-live="polite" className="text-[13px] font-semibold text-negativo">
          {montoDudoso}.
        </p>
      ) : null}
      {tasa !== null ? (
        <p aria-live="polite" className="text-[13px] font-semibold text-texto-2">
          Tasa: {formatearTasa(tasa)}. Los sobres no cambian hasta que los gastes.
        </p>
      ) : null}
      {/* Escondido y no fuera: así el sobre elegido sigue ahí si se vuelve a una cuenta en dólares. */}
      <div className={aBolivares ? "hidden" : ""}>
        <SelectorPildoras
          etiqueta="La comisión sale de"
          name="sobreId"
          opciones={sobres.map((s) => ({ valor: String(s.id), texto: s.nombre }))}
          valorInicial={valores.sobreId}
          envolver
          error={errores.sobre}
        />
      </div>
      <SelectorFecha name="fecha" valor={fecha} hoy={hoy} onCambio={setFecha} error={errores.fecha} />
      <Campo etiqueta="Nota" ayuda="Opcional">
        <Entrada name="nota" defaultValue={valores.nota} maxLength={200} autoComplete="off" />
      </Campo>
      <ErrorCampo>{errores.general}</ErrorCampo>
      <Boton type="submit" disabled={pendiente} className="w-full">
        {pendiente ? "Transfiriendo…" : "Transferir"}
      </Boton>
    </form>
  );
}
