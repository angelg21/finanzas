/**
 * Los criterios de la spec 016 (periodo en el detalle del sobre y textos completos) contra la base local, sin escribir:
 *   ★ 1 · en cada sobre y periodo, la lista trae solo lo suyo, en el rango, sin historial y del más reciente al más viejo;
 *   ★ 2 · lo que entró y salió cuenta todos los movimientos del periodo, y en Todo, entró menos salió es el saldo;
 *   ★ 3 · el monto de cada fila es lo que le hizo al sobre: una reasignación hacia él suma y desde él resta;
 *   5 · con un límite menor que lo que hay, la lista se corta y el resumen sigue contando todo;
 *   8 · ningún `truncate` ni `line-clamp` en src/.
 * Lo que se compara se calcula aparte, fila por fila con cambioEnSobre, no con las consultas que se comprueban.
 * Con --url, además, contra un servidor en marcha con esta misma base: el periodo, la vuelta y un parámetro malo.
 *   pnpm exec tsx scripts/comprobar-016.ts [--url http://localhost:3000]
 */
import { config } from "dotenv";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { exigirBaseLocal } from "../src/lib/destino-base";
import { prefijoDeHistorial } from "../src/lib/importacion";
import { hoyEnCaracas } from "../src/lib/fechas";
import { type TipoPeriodo, consultaDePeriodo, rangoDePeriodo } from "../src/lib/periodos";
import { cambioEnSobre } from "../src/lib/saldos";
import { abrirSesion, texto } from "./comprobar-003-paginas";

let fallos = 0;

function comprobar(criterio: string, descripcion: string, ok: boolean, detalle = "") {
  if (!ok) fallos++;
  console.log(`${ok ? "✓" : "✗"} ${criterio} · ${descripcion}${detalle ? ` (${detalle})` : ""}`);
}

/** Los archivos .ts y .tsx de una carpeta, con sus subcarpetas. */
function archivos(carpeta: string): string[] {
  return readdirSync(carpeta).flatMap((nombre) => {
    const ruta = join(carpeta, nombre);
    if (statSync(ruta).isDirectory()) return archivos(ruta);
    return /\.tsx?$/.test(nombre) ? [ruta] : [];
  });
}

async function main() {
  config({ path: ".env.local" });
  exigirBaseLocal(process.env.DATABASE_URL, "comprobar-016");
  const posicionUrl = process.argv.indexOf("--url");
  const origenUrl = posicionUrl >= 0 ? process.argv[posicionUrl + 1] : null;
  const { db, movimientos, sobres } = await import("../src/db/index");
  const { saldosPorSobre } = await import("../src/db/consultas");
  const { movimientosDeSobre, resumenDeSobre } = await import("../src/db/movimientos-de-sobre");

  // Todas las filas, tal cual: lo esperado se calcula aquí, sin las consultas que se comprueban.
  const todas = await db.select().from(movimientos);
  const esHistorial = (m: (typeof todas)[number]) =>
    m.origen === "importado" && (m.referenciaExterna ?? "").startsWith(prefijoDeHistorial);
  const lista = await db.select().from(sobres).orderBy(sobres.id);
  const saldos = new Map((await saldosPorSobre()).map((s) => [s.id, s.saldoCentavos]));
  const conMovimientos = todas.filter((m) => !esHistorial(m)).map((m) => m.fecha);
  const ultima = conMovimientos.sort().at(-1) ?? "2026-10-01";

  // Periodos que tienen movimientos: el día y el mes del último, su año y Todo; más un mes sin nada.
  const periodos: { periodo: TipoPeriodo; fecha: string }[] = [
    { periodo: "todo", fecha: ultima },
    { periodo: "anio", fecha: ultima },
    { periodo: "mes", fecha: ultima },
    { periodo: "semana", fecha: ultima },
    { periodo: "dia", fecha: ultima },
    { periodo: "mes", fecha: "2001-01-15" },
  ];

  let revisadas = 0;
  const filasMal: string[] = [];
  const resumenMal: string[] = [];
  const ordenMal: string[] = [];
  const sinEfecto: string[] = [];
  for (const sobre of lista) {
    for (const { periodo, fecha } of periodos) {
      const rango = rangoDePeriodo(periodo, fecha);
      const esperadas = todas
        .filter(
          (m) =>
            (m.sobreOrigenId === sobre.id || m.sobreDestinoId === sobre.id) &&
            !esHistorial(m) &&
            m.fecha >= rango.desde &&
            m.fecha <= rango.hasta,
        )
        .sort((a, b) => (a.fecha === b.fecha ? b.id - a.id : a.fecha < b.fecha ? 1 : -1));
      const [obtenidas, resumen] = await Promise.all([
        movimientosDeSobre(sobre.id, rango, 1000),
        resumenDeSobre(sobre.id, rango),
      ]);
      revisadas++;
      const clave = `${sobre.nombre}, ${periodo} ${fecha}`;
      if (obtenidas.map((m) => m.id).join() !== esperadas.map((m) => m.id).join()) filasMal.push(clave);
      for (let i = 1; i < obtenidas.length; i++) {
        const [a, b] = [obtenidas[i - 1], obtenidas[i]];
        if (a.fecha < b.fecha || (a.fecha === b.fecha && a.id < b.id)) ordenMal.push(clave);
      }
      const efectos = esperadas.map((m) => cambioEnSobre(m, sobre.id));
      const entro = efectos.filter((e) => e > 0).reduce((x, e) => x + e, 0);
      const salio = -efectos.filter((e) => e < 0).reduce((x, e) => x + e, 0);
      if (resumen.cantidad !== esperadas.length || resumen.entroCentavos !== entro || resumen.salioCentavos !== salio) {
        resumenMal.push(
          `${clave}: ${resumen.cantidad}/${resumen.entroCentavos}/${resumen.salioCentavos} ≠ ${esperadas.length}/${entro}/${salio}`,
        );
      }
      for (const m of esperadas) if (cambioEnSobre(m, sobre.id) === 0) sinEfecto.push(`#${m.id}`);
    }
  }
  comprobar(
    "1",
    `la lista de cada sobre en cada periodo trae solo lo suyo, en el rango y sin historial (${revisadas} casos)`,
    filasMal.length === 0,
    filasMal.slice(0, 3).join("; "),
  );
  comprobar(
    "1",
    "del más reciente al más viejo, y en el mismo día, el último registrado primero",
    ordenMal.length === 0,
  );
  comprobar(
    "2",
    "lo que entró y salió y cuántos son coinciden con la suma fila por fila",
    resumenMal.length === 0,
    resumenMal.slice(0, 3).join("; "),
  );

  // ★ 2: en Todo, entró menos salió es el saldo de cada sobre.
  const todo = rangoDePeriodo("todo", ultima);
  const descuadres: string[] = [];
  for (const sobre of lista) {
    const r = await resumenDeSobre(sobre.id, todo);
    const saldo = saldos.get(sobre.id);
    if (saldo !== undefined && r.entroCentavos - r.salioCentavos !== saldo) {
      descuadres.push(`${sobre.nombre}: ${r.entroCentavos} − ${r.salioCentavos} ≠ ${saldo}`);
    }
  }
  comprobar(
    "2",
    "en Todo, entró menos salió es el saldo de cada sobre activo",
    descuadres.length === 0,
    descuadres.join("; "),
  );

  // ★ 3: una reasignación suma al sobre al que va y resta al que deja, por el mismo monto.
  const reasignaciones = todas.filter((m) => m.tipo === "reasignacion" && !esHistorial(m));
  const reasignacionMal = reasignaciones.filter(
    (m) =>
      m.sobreDestinoId === null ||
      m.sobreOrigenId === null ||
      cambioEnSobre(m, m.sobreDestinoId) !== m.montoUsdCentavos ||
      cambioEnSobre(m, m.sobreOrigenId) !== -m.montoUsdCentavos,
  );
  comprobar(
    "3",
    `cada reasignación suma al sobre al que va y resta al que deja (${reasignaciones.length})`,
    reasignaciones.length > 0 && reasignacionMal.length === 0,
  );
  comprobar(
    "3",
    "ninguna fila de un sobre muestra 0: todas le hicieron algo",
    sinEfecto.length === 0,
    sinEfecto.slice(0, 5).join(", "),
  );

  // 5: con un límite menor, la lista se corta y el resumen no.
  const grande = lista
    .map((s) => ({
      s,
      n: todas.filter((m) => (m.sobreOrigenId === s.id || m.sobreDestinoId === s.id) && !esHistorial(m)).length,
    }))
    .sort((a, b) => b.n - a.n)[0];
  const [cortada, completo] = await Promise.all([
    movimientosDeSobre(grande.s.id, todo, 5),
    resumenDeSobre(grande.s.id, todo),
  ]);
  comprobar(
    "5",
    `con límite 5, ${grande.s.nombre} trae 5 y el resumen cuenta los ${grande.n}`,
    grande.n > 5 && cortada.length === 5 && completo.cantidad === grande.n,
  );

  // 8: ningún corte con "…" en el código.
  const conCorte = archivos("src").filter((ruta) =>
    /\b(truncate|line-clamp-\d|text-ellipsis)\b/.test(readFileSync(ruta, "utf8")),
  );
  comprobar("8", "ningún truncate, line-clamp ni text-ellipsis en src/", conCorte.length === 0, conCorte.join(", "));

  if (origenUrl) {
    console.log(`— páginas, contra ${origenUrl}`);
    const sesion = await abrirSesion(origenUrl);
    try {
      const id = grande.s.id;
      const abierto = await sesion.pagina(`/sobres/${id}`);
      const t = texto(abierto.html);
      comprobar(
        "4",
        "se abre en Todo, con el resumen y las fechas por día",
        abierto.estado === 200 && t.includes("Todo el historial") && t.includes("Entró") && t.includes("Salió"),
      );
      comprobar(
        "6",
        "cada fila que se abre vuelve a este sobre",
        abierto.html.includes(`volver=%2Fsobres%2F${id}"`) && !abierto.html.includes("volver=%2Fmovimientos"),
      );
      // La dirección del sobre en el mes del último movimiento, tal como la arma la página.
      const mes = `/sobres/${id}${consultaDePeriodo({ periodo: "mes", fecha: ultima }, hoyEnCaracas(new Date()), "todo")}`;
      const enMes = await sesion.pagina(mes);
      comprobar(
        "6",
        "en un mes, la vuelta lleva el periodo",
        enMes.estado === 200 && enMes.html.includes(`volver=${encodeURIComponent(mes)}"`),
      );
      const vacio = await sesion.pagina(`/sobres/${id}?periodo=mes&fecha=2001-01-15`);
      comprobar(
        "7",
        "un mes sin movimientos lo dice",
        vacio.estado === 200 && texto(vacio.html).includes("No hay movimientos en este sobre en enero de 2001"),
      );
      const malo = await sesion.pagina(`/sobres/${id}?periodo=trimestre&fecha=2026-02-30`);
      comprobar(
        "4",
        "un periodo y una fecha inválidos caen en Todo sin romper",
        malo.estado === 200 && texto(malo.html).includes("Todo el historial"),
      );
      const edicion = todas.find((m) => m.tipo === "gasto" && m.sobreOrigenId === id && !esHistorial(m));
      if (!edicion) comprobar("6", "hay un gasto en el sobre para abrir su edición", false);
      else {
        const destino = await sesion.pagina(`/movimientos/${edicion.id}?volver=${encodeURIComponent(mes)}`);
        comprobar(
          "6",
          "la edición de un gasto ofrece volver al sobre",
          destino.estado === 200 &&
            destino.html.includes(`href="${mes.replace(/&/g, "&amp;")}"`) &&
            texto(destino.html).includes("Sobre"),
        );
      }
    } finally {
      await sesion.salir();
    }
  }

  console.log(fallos === 0 ? "\nTodo en verde." : `\n${fallos} criterio(s) en rojo.`);
  process.exit(fallos === 0 ? 0 : 1);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
