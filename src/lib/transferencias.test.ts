/**
 * Spec 011: transferir entre cuentas en dólares con lo que salió y lo que llegó; la diferencia es un gasto de comisión.
 * El cuadre se mide con saldosTras, la misma regla que los saldos de la base.
 */
import { describe, expect, it } from "vitest";
import { aTasa, usdDesdeBolivares } from "./dinero";
import { saldosTras } from "./saldos";
import {
  type EntradaTransferencia,
  avisoAlDeshacer,
  avisoDeMiles,
  cuentasDeDestino,
  prepararTransferencia,
} from "./transferencias";

const hoy = "2026-10-28";
const cuentas = [
  { id: 1, nombre: "Cuenta prima", moneda: "USD" as const },
  { id: 2, nombre: "Binance", moneda: "USDT" as const },
  { id: 3, nombre: "Zinli", moneda: "USD" as const },
  { id: 4, nombre: "Bolívares", moneda: "VES" as const },
];
const sobres = [
  { id: 10, nombre: "Por asignar", tipo: "por_asignar" },
  { id: 11, nombre: "Gastos del mes", tipo: "gastos" },
  { id: 12, nombre: "Deudas", tipo: "deudas" },
];
const entrada = (cambios: Partial<EntradaTransferencia> = {}): EntradaTransferencia => ({
  origenId: 1,
  destinoId: 2,
  salio: "100",
  llego: "99",
  sobreId: 11,
  fecha: "hoy",
  nota: "",
  ...cambios,
});

describe("prepararTransferencia", () => {
  it("★ salió 100 y llegó 99: la transferencia es de 99 y la comisión, un gasto de 1 desde la cuenta de origen", () => {
    const r = prepararTransferencia(entrada(), cuentas, sobres, hoy);
    if (!r.ok) throw new Error(JSON.stringify(r.errores));
    expect(r.transferencia).toMatchObject({
      tipo: "transferencia",
      fecha: hoy,
      montoCentavos: 9_900,
      moneda: "USD",
      montoUsdCentavos: 9_900,
      montoDestinoCentavos: 9_900,
      monedaDestino: "USDT",
      cuentaOrigenId: 1,
      cuentaDestinoId: 2,
      sobreOrigenId: null,
      sobreDestinoId: null,
    });
    expect(r.comision).toMatchObject({
      tipo: "gasto",
      montoCentavos: 100,
      moneda: "USD",
      montoUsdCentavos: 100,
      cuentaOrigenId: 1,
      sobreOrigenId: 11,
      cuentaDestinoId: null,
      nota: "Comisión de la transferencia a Binance",
    });
  });

  it("★ el origen baja lo que salió, el destino sube lo que llegó, y las cuentas y los sobres bajan lo mismo: la comisión", () => {
    const r = prepararTransferencia(entrada(), cuentas, sobres, hoy);
    if (!r.ok) throw new Error("debía preparar");
    const filas = r.comision ? [r.transferencia, r.comision] : [r.transferencia];
    const antes = { cuentas: { 1: 50_000, 2: 10_000 }, sobres: { 11: 60_000 } };
    const despues = saldosTras(filas, antes.cuentas, antes.sobres);
    expect(despues.cuentas).toEqual({ 1: 40_000, 2: 19_900 });
    expect(despues.sobres).toEqual({ 11: 59_900 });
    const suma = (x: Record<number, number>) => Object.values(x).reduce((a, b) => a + b, 0);
    expect(suma(despues.cuentas) - suma(antes.cuentas)).toBe(suma(despues.sobres) - suma(antes.sobres));
  });

  it("si llegó lo mismo que salió, o se deja vacío, no hay comisión ni hace falta sobre", () => {
    for (const llego of ["100", ""]) {
      const r = prepararTransferencia(entrada({ llego, sobreId: null }), cuentas, sobres, hoy);
      if (!r.ok) throw new Error(JSON.stringify(r.errores));
      expect(r.comision).toBeNull();
      expect(r.transferencia.montoCentavos).toBe(10_000);
    }
  });

  it("entre dos cuentas en la misma moneda, sin monto ni moneda de destino", () => {
    const r = prepararTransferencia(entrada({ destinoId: 3 }), cuentas, sobres, hoy);
    if (!r.ok) throw new Error("debía preparar");
    expect(r.transferencia).toMatchObject({ montoDestinoCentavos: null, monedaDestino: null, montoCentavos: 9_900 });
  });

  it("★ lo que llegó no pasa de lo que salió", () => {
    expect(prepararTransferencia(entrada({ llego: "100,01" }), cuentas, sobres, hoy)).toEqual({
      ok: false,
      errores: { llego: "No puede pasar de lo que salió" },
    });
  });

  it("★ cuentas distintas, y la de origen en dólares: los bolívares no salen por aquí", () => {
    expect(prepararTransferencia(entrada({ destinoId: 1 }), cuentas, sobres, hoy)).toEqual({
      ok: false,
      errores: { destino: "Elige otra cuenta" },
    });
    expect(prepararTransferencia(entrada({ destinoId: 99 }), cuentas, sobres, hoy)).toEqual({
      ok: false,
      errores: { destino: "Elige a qué cuenta llegó" },
    });
    expect(prepararTransferencia(entrada({ origenId: 4 }), cuentas, sobres, hoy)).toEqual({
      ok: false,
      errores: { origen: "Elige de qué cuenta salió" },
    });
  });

  it("★ con comisión, el sobre tiene que aceptar gastos: ni Por asignar ni Deudas", () => {
    for (const sobreId of [null, 10, 12, 99]) {
      expect(prepararTransferencia(entrada({ sobreId }), cuentas, sobres, hoy)).toEqual({
        ok: false,
        errores: { sobre: "Elige de qué sobre sale la comisión" },
      });
    }
  });

  it("montos y fecha como en la captura de gasto", () => {
    expect(prepararTransferencia(entrada({ salio: "", llego: "" }), cuentas, sobres, hoy)).toEqual({
      ok: false,
      errores: { salio: "Escribe el monto", llego: "Escribe el monto" },
    });
    expect(prepararTransferencia(entrada({ salio: "0", llego: "abc" }), cuentas, sobres, hoy)).toEqual({
      ok: false,
      errores: { salio: "Escribe un monto mayor que cero", llego: "Escribe un monto mayor que cero" },
    });
    expect(prepararTransferencia(entrada({ fecha: "2026-10-29" }), cuentas, sobres, hoy)).toEqual({
      ok: false,
      errores: { fecha: "Elige hoy o un día anterior" },
    });
    const ayer = prepararTransferencia(
      entrada({ fecha: "ayer", salio: "1.234,56", llego: "1230" }),
      cuentas,
      sobres,
      hoy,
    );
    if (!ayer.ok) throw new Error("debía preparar");
    expect(ayer.transferencia.fecha).toBe("2026-10-27");
    expect(ayer.comision?.montoCentavos).toBe(456);
  });
});

describe("de dólares a bolívares (spec 017)", () => {
  const cambio = (cambios: Partial<EntradaTransferencia> = {}) =>
    entrada({ origenId: 2, destinoId: 4, salio: "100", llego: "36.543,21", ...cambios });

  it("★ 1, 2 y 3 · una sola transferencia, con los Bs recibidos y la tasa, sin comisión ni sobre", () => {
    const r = prepararTransferencia(cambio(), cuentas, sobres, hoy);
    if (!r.ok) throw new Error(JSON.stringify(r.errores));
    expect(r.comision).toBeNull();
    expect(r.transferencia).toMatchObject({
      montoCentavos: 10_000,
      moneda: "USDT",
      montoUsdCentavos: 10_000,
      montoDestinoCentavos: 3_654_321,
      monedaDestino: "VES",
      tasa: "365.4321",
      cuentaOrigenId: 2,
      cuentaDestinoId: 4,
      sobreOrigenId: null,
      sobreDestinoId: null,
    });
  });

  it("★ 1 · Binance baja los dólares, Bolívares sube los Bs y ningún sobre cambia", () => {
    const r = prepararTransferencia(cambio(), cuentas, sobres, hoy);
    if (!r.ok) throw new Error("debía preparar");
    const despues = saldosTras([r.transferencia], { 2: 50_000, 4: 100 }, { 11: 60_000 });
    expect(despues).toEqual({ cuentas: { 2: 40_000, 4: 3_654_421 }, sobres: { 11: 60_000 } });
  });

  it("★ 3 · los Bs son obligatorios: vacío no es 'lo mismo que salió'", () => {
    expect(prepararTransferencia(cambio({ llego: "" }), cuentas, sobres, hoy)).toEqual({
      ok: false,
      errores: { llego: "Escribe cuántos bolívares llegaron" },
    });
  });

  it("★ 2 · los montos al revés, menos de 1 Bs por dólar, no se guardan", () => {
    expect(prepararTransferencia(cambio({ salio: "36500", llego: "100" }), cuentas, sobres, hoy)).toEqual({
      ok: false,
      errores: { llego: "Revisa los montos: da menos de 1 Bs por dólar" },
    });
  });

  it("★ 2 · '120.000' no se guarda como 120,00 Bs: un punto o una coma con tres cifras detrás se rechaza, en los dos montos", () => {
    // A más de 1.000 Bs/USD, 100 → 120,00 daría una tasa de 1,20 y pasaría la validación de la tasa.
    expect(prepararTransferencia(cambio({ llego: "120.000" }), cuentas, sobres, hoy)).toEqual({
      ok: false,
      errores: { llego: "No queda claro: escribe 120000 o 120,00" },
    });
    expect(prepararTransferencia(cambio({ salio: "1.000" }), cuentas, sobres, hoy)).toEqual({
      ok: false,
      errores: { salio: "No queda claro: escribe 1000 o 1,00" },
    });
    for (const llego of ["120000", "120.000,00", "120000.50", "1.200.000,5"]) {
      expect(prepararTransferencia(cambio({ llego }), cuentas, sobres, hoy).ok).toBe(true);
    }
    // La coma se lee igual de mal, y lo que se propone nunca es solo la cifra mil veces mayor (guardian-datos, 017).
    expect(avisoDeMiles("36,500")).toBe("No queda claro: escribe 36500 o 36,50");
    expect(avisoDeMiles("99.975")).toBe("No queda claro: escribe 99975 o 99,98");
    for (const claro of ["36500", "36,50", "36.500,00", "1.200.000", "", "abc"]) expect(avisoDeMiles(claro)).toBeNull();
    // Entre cuentas en dólares no cambia nada (criterio 4).
    expect(prepararTransferencia(entrada({ salio: "1.000", llego: "" }), cuentas, sobres, hoy).ok).toBe(true);
  });

  it("★ 4 · de bolívares a bolívares o a dólares, no", () => {
    for (const destinoId of [2, 4]) {
      const r = prepararTransferencia(cambio({ origenId: 4, destinoId }), cuentas, sobres, hoy);
      expect(r).toMatchObject({ ok: false, errores: { origen: "Elige de qué cuenta salió" } });
    }
  });

  it("★ 8 · gastar todos los Bs a esa tasa vale lo mismo en USD que lo que salió", () => {
    const r = prepararTransferencia(cambio(), cuentas, sobres, hoy);
    if (!r.ok || r.transferencia.tasa === null) throw new Error("debía preparar con tasa");
    expect(usdDesdeBolivares(3_654_321, aTasa(r.transferencia.tasa))).toBe(10_000);
  });

  it("★ 4 · con dos cuentas en bolívares, solo la primera: la que usan los gastos (guardian-datos, 017)", () => {
    const conDos = [...cuentas, { id: 5, nombre: "Banesco", moneda: "VES" as const }];
    expect(cuentasDeDestino(conDos).map((c) => c.id)).toEqual([1, 2, 3, 4]);
    expect(prepararTransferencia(cambio({ destinoId: 5 }), conDos, sobres, hoy)).toMatchObject({
      ok: false,
      errores: { destino: "Elige a qué cuenta llegó" },
    });
    expect(prepararTransferencia(cambio(), conDos, sobres, hoy).ok).toBe(true);
  });

  it("5 · al deshacer, avisa si los bolívares ya se gastaron o la cuenta está archivada", () => {
    const bolivares = { nombre: "Bolívares", saldoCentavos: 3_650_000, activa: true };
    expect(avisoAlDeshacer(bolivares, 3_650_000)).toEqual([]);
    expect(avisoAlDeshacer({ ...bolivares, saldoCentavos: 650_000 }, 3_650_000)).toEqual([
      "Ya gastaste parte de esos bolívares: Bolívares quedará en −30.000,00 Bs hasta que registres el cambio otra vez.",
    ]);
    expect(avisoAlDeshacer({ ...bolivares, activa: false }, 3_650_000)).toEqual([
      "Bolívares está archivada: para registrar el cambio otra vez, primero restáurala en Cuentas.",
    ]);
  });
});
