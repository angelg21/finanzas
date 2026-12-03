/**
 * Los criterios de la spec 017 (cambiar dólares a bolívares sin un gasto) contra la base:
 *   ★ 1 y 2 · Binance baja los dólares, Bolívares sube los Bs, ningún sobre cambia, se guarda la tasa y Cuadra;
 *   ★ 5 · un reintento no duplica y deshacer lo deja todo como estaba;
 *   ★ 8 · gastar después con "Bolívares del saldo" a esa tasa deja la cuenta como estaba, también en USD, y Cuadra.
 * Con --url, además, contra un servidor en marcha con esta misma base, como un navegador sin JavaScript: guardar, el
 * error sin los Bs, la fila en Mover con su tasa y la página para deshacerlo.
 *   pnpm exec tsx scripts/comprobar-017.ts [--url http://localhost:3000]
 * Lo suyo son capturas cuyo id empieza por 0c017017: se borran al terminar y, si una corrida se cortó, al empezar.
 */
import { config } from "dotenv";
import { randomUUID } from "node:crypto";
import { count, eq, like } from "drizzle-orm";
import { referenciaDeCaptura } from "../src/lib/captura";
import { exigirBaseLocal } from "../src/lib/destino-base";
import { hoyEnCaracas } from "../src/lib/fechas";
import { prepararGasto } from "../src/lib/gastos";
import { prepararTransferencia } from "../src/lib/transferencias";
import { abrirSesion, texto } from "./comprobar-003-paginas";

const MARCA = "0c017017";
let fallos = 0;

function comprobar(criterio: string, descripcion: string, ok: boolean, detalle = "") {
  if (!ok) fallos++;
  console.log(`${ok ? "✓" : "✗"} ${criterio} · ${descripcion}${detalle ? ` (${detalle})` : ""}`);
}

const idDePrueba = () => `${MARCA}${randomUUID().slice(8)}`;

async function main() {
  config({ path: ".env.local" });
  // Escribe filas: solo en la base local (spec 002, criterio 10).
  exigirBaseLocal(process.env.DATABASE_URL, "comprobar-017");
  const posicionUrl = process.argv.indexOf("--url");
  const origenUrl = posicionUrl >= 0 ? process.argv[posicionUrl + 1] : null;
  const { db, movimientos } = await import("../src/db/index");
  const { categoriasDeGastoPorUso, cuentasDelCuadre, saldosPorCuenta, saldosPorSobre, sobresParaGasto } =
    await import("../src/db/consultas");
  const { deshacerTransferencia, registrarTransferencia, transferenciaParaDeshacer } =
    await import("../src/db/transferencias");

  const nuestros = like(movimientos.referenciaExterna, `captura-${MARCA}-%`);
  await db.delete(movimientos).where(nuestros);

  async function estado() {
    const [c, s, cuadre, [{ filas }]] = await Promise.all([
      saldosPorCuenta(),
      saldosPorSobre(),
      cuentasDelCuadre(),
      db.select({ filas: count() }).from(movimientos),
    ]);
    const cuadra = cuadre.reduce((a, x) => a + x.saldoUsdCentavos, 0) === s.reduce((a, x) => a + x.saldoCentavos, 0);
    const deCuentas = JSON.stringify(c.map((x) => [x.id, x.saldoCentavos, x.saldoUsdCentavos]));
    const deSobres = JSON.stringify(s.map((x) => [x.id, x.saldoCentavos]));
    return { cuentas: c, sobres: s, filas, cuadra, deCuentas, deSobres };
  }
  type Estado = Awaited<ReturnType<typeof estado>>;
  const cuenta = (e: Estado, id: number) => e.cuentas.find((c) => c.id === id);
  const porReferencia = async (referencia: string) =>
    (await db.select().from(movimientos).where(eq(movimientos.referenciaExterna, referencia)))[0] ?? null;

  const inicial = await estado();
  const hoy = hoyEnCaracas(new Date());
  const binance = inicial.cuentas.find((c) => c.nombre === "Binance");
  const bolivares = inicial.cuentas.find((c) => c.moneda === "VES");
  const sobres = await sobresParaGasto();
  const gastosDelMes = sobres.find((s) => s.tipo === "gastos");
  const [categoria] = await categoriasDeGastoPorUso();
  if (!binance || !bolivares || !gastosDelMes || !categoria) throw new Error("Faltan datos base: corre pnpm db:seed");
  comprobar("1", "al empezar, Cuadra", inicial.cuadra);

  try {
    const captura = idDePrueba();
    const p = prepararTransferencia(
      {
        origenId: binance.id,
        destinoId: bolivares.id,
        salio: "100",
        llego: "36.543,21",
        sobreId: gastosDelMes.id,
        fecha: "hoy",
        nota: "comprobar-017",
      },
      inicial.cuentas,
      sobres,
      hoy,
    );
    if (!p.ok) throw new Error(`prepararTransferencia rechazó: ${JSON.stringify(p.errores)}`);
    await registrarTransferencia(captura, p.transferencia, p.comision);
    const tras = await estado();
    const fila = await porReferencia(referenciaDeCaptura(captura, "envio"));
    comprobar(
      "1",
      "Binance baja 100, Bolívares sube 36.543,21 Bs que valen 100 USD, y se guarda una sola fila",
      cuenta(tras, binance.id)?.saldoCentavos === binance.saldoCentavos - 10_000 &&
        cuenta(tras, bolivares.id)?.saldoCentavos === bolivares.saldoCentavos + 3_654_321 &&
        cuenta(tras, bolivares.id)?.saldoUsdCentavos === bolivares.saldoUsdCentavos + 10_000 &&
        tras.filas === inicial.filas + 1,
    );
    comprobar("1", "ningún sobre cambia y Cuadra", tras.deSobres === inicial.deSobres && tras.cuadra);
    comprobar("2", "la tasa guardada es 365,4321", fila?.tasa === "365.4321", String(fila?.tasa));

    const otra = await registrarTransferencia(captura, p.transferencia, p.comision);
    comprobar("5", "un reintento no duplica", !otra.nueva && (await estado()).filas === tras.filas);

    // ★ 8: gastar todo del saldo, a la misma tasa.
    const gasto = prepararGasto(
      {
        forma: "saldo",
        monto: "36.543,21",
        tasa: "365,4321",
        vendido: "",
        cuentaOrigen: binance,
        cuentaBolivares: bolivares,
        sobreId: gastosDelMes.id,
        categoriaId: categoria.id,
        fecha: hoy,
        nota: "comprobar-017",
      },
      hoy,
    );
    if (!gasto.ok) throw new Error(`prepararGasto rechazó: ${JSON.stringify(gasto.errores)}`);
    const refGasto = referenciaDeCaptura(idDePrueba(), "gasto");
    await db.insert(movimientos).values({ ...gasto.filas[0], referenciaExterna: refGasto });
    const gastado = await estado();
    comprobar(
      "8",
      "gastarlo del saldo deja Bolívares como estaba, en Bs y en USD; baja Gastos del mes 100 y Cuadra",
      cuenta(gastado, bolivares.id)?.saldoCentavos === bolivares.saldoCentavos &&
        cuenta(gastado, bolivares.id)?.saldoUsdCentavos === bolivares.saldoUsdCentavos &&
        gastado.sobres.find((s) => s.id === gastosDelMes.id)?.saldoCentavos === gastosDelMes.saldoCentavos - 10_000 &&
        gastado.cuadra,
    );
    await db.delete(movimientos).where(eq(movimientos.referenciaExterna, refGasto));

    const abierta = fila ? await transferenciaParaDeshacer(fila.id) : null;
    const deshecha = fila ? await deshacerTransferencia(fila.id) : { noExiste: true as const };
    const alFinal = await estado();
    comprobar(
      "5",
      "se abre para deshacerla y, deshecha, cuentas y sobres quedan como estaban",
      abierta?.destino === bolivares.nombre &&
        "ok" in deshecha &&
        alFinal.deCuentas === inicial.deCuentas &&
        alFinal.deSobres === inicial.deSobres,
    );

    if (origenUrl) {
      console.log(`— páginas, contra ${origenUrl}`);
      const sesion = await abrirSesion(origenUrl);
      try {
        const pagina = await sesion.pagina("/nuevo/transferir");
        const form =
          [...pagina.html.matchAll(/<form[\s\S]*?<\/form>/g)]
            .map((m) => m[0])
            .find((f) => f.includes('name="salio"')) ?? "";
        const ofrece = (nombre: string) =>
          [...form.matchAll(/<input[^>]*>/g)].some(
            ([i]) => i.includes(`name="${nombre}"`) && i.includes(`value="${bolivares.id}"`),
          );
        comprobar("4", "Bolívares se ofrece en «A» y no en «De»", ofrece("destinoId") && !ofrece("origenId"));

        const enviar = (idCaptura: string, llego: string) => {
          const datos = new FormData();
          for (const m of form.matchAll(/<input[^>]*type="hidden"[^>]*>/g)) {
            const nombre = /name="([^"]*)"/.exec(m[0])?.[1];
            if (nombre) datos.set(nombre, texto(/value="([^"]*)"/.exec(m[0])?.[1] ?? ""));
          }
          for (const [k, v] of Object.entries({
            idCaptura,
            origenId: String(binance.id),
            destinoId: String(bolivares.id),
            salio: "50",
            llego,
            sobreId: String(gastosDelMes.id),
            fecha: "hoy",
            nota: "comprobar-017 página",
          }))
            datos.set(k, v);
          return sesion.enviar("/nuevo/transferir", datos);
        };
        const sinBs = await enviar(idDePrueba(), "");
        comprobar(
          "3",
          "sin los Bs no se guarda y lo dice",
          texto(sinBs.html).includes("Escribe cuántos bolívares llegaron") && (await estado()).filas === inicial.filas,
        );
        const deLaPagina = idDePrueba();
        const r = await enviar(deLaPagina, "18250");
        const guardada = await porReferencia(referenciaDeCaptura(deLaPagina, "envio"));
        comprobar(
          "6",
          "sin JavaScript guarda y vuelve a Cuentas",
          r.estado === 303 && r.ubicacion === "/cuentas?transferido=1" && guardada?.tasa === "365.0000",
          `${r.estado} ${r.ubicacion}`,
        );
        const repetida = await enviar(deLaPagina, "18250");
        comprobar(
          "5",
          "reenviar el mismo formulario no duplica",
          repetida.estado === 303 && (await estado()).filas === inicial.filas + 1,
        );
        const mover = texto((await sesion.pagina("/movimientos?tipo=mover")).html);
        const detalle = texto((await sesion.pagina(`/movimientos/${guardada?.id}`)).html);
        comprobar(
          "7",
          "en Mover y al abrirla se ven los Bs y la tasa",
          [mover, detalle].every((t) => t.includes("18.250,00 Bs") && t.includes("365,00 Bs/USD")) &&
            mover.includes(`Binance → ${bolivares.nombre}`) &&
            detalle.includes("Deshacer transferencia"),
        );
        // Con los bolívares ya gastados, la confirmación de deshacer avisa antes (guardian-datos, 017).
        await db
          .insert(movimientos)
          .values({ ...gasto.filas[0], referenciaExterna: referenciaDeCaptura(idDePrueba(), "gasto") });
        const conGasto = texto((await sesion.pagina(`/movimientos/${guardada?.id}?borrar=1`)).html);
        comprobar(
          "5",
          "deshacer con los bolívares ya gastados avisa de que la cuenta quedará en negativo",
          conGasto.includes("Ya gastaste parte de esos bolívares") && !detalle.includes("Ya gastaste parte"),
        );
      } finally {
        await sesion.salir();
      }
    }
  } finally {
    await db.delete(movimientos).where(nuestros);
  }
  const final = await estado();
  comprobar(
    "—",
    "la base queda como estaba",
    final.filas === inicial.filas && final.deCuentas === inicial.deCuentas && final.deSobres === inicial.deSobres,
  );
  console.log(fallos === 0 ? "\n✓ comprobar-017: todo en verde" : `\n✗ comprobar-017: ${fallos} fallos`);
  process.exit(fallos === 0 ? 0 : 1);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
