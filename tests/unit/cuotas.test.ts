// Spec 003 (T032, T033): el plan de cuotas tal como se edita (CA-10.1, CA-10.2).
import { describe, expect, it } from "vitest";
import { cuotasDeFilas, filaDeCuota, filaNueva } from "@/lib/cuotas";

describe("filaNueva", () => {
  it("la primera es la seña, al aceptar", () => {
    expect(filaNueva(0).disparadorTipo).toBe("AL_ACEPTAR");
    expect(filaNueva(1).disparadorTipo).toBe("HITO_EVENTO");
  });
});

describe("cuotasDeFilas", () => {
  it("numera en orden y arma cada disparador", () => {
    const r = cuotasDeFilas([
      { ...filaNueva(0), valor: "50" },
      { ...filaNueva(1), modo: "monto", valor: "1.000,50", disparadorTipo: "FECHA", fecha: "2027-03-01" },
      { ...filaNueva(2), valor: "25,5", disparadorTipo: "RELATIVO", dias: "25", desde: "El anticipo" },
    ]);
    expect(r).toEqual({
      cuotas: [
        { numero: 1, porcentaje: "50", disparadorTipo: "AL_ACEPTAR" },
        { numero: 2, monto: "1000.50", disparadorTipo: "FECHA", disparadorValor: { fecha: "2027-03-01" } },
        { numero: 3, porcentaje: "25.5", disparadorTipo: "RELATIVO", disparadorValor: { dias: 25, desde: "El anticipo" } },
      ],
    });
  });
  it("marca la fila con el error", () => {
    expect(cuotasDeFilas([{ ...filaNueva(0), valor: "120" }, { ...filaNueva(1), valor: "10" }])).toEqual({
      errores: { 0: "Ingresá el porcentaje (hasta 100)", 1: "Escribí el hito, por ejemplo «Contra entrega»" },
    });
  });
});

describe("filaDeCuota", () => {
  it("de la API a la pantalla, con coma decimal", () => {
    expect(
      filaDeCuota({ monto: "1200.50", porcentaje: null, disparadorTipo: "HITO_EVENTO", disparadorValor: { hito: "Fin de obra" } }),
    ).toMatchObject({ modo: "monto", valor: "1200,50", hito: "Fin de obra" });
    expect(filaDeCuota({ monto: "1500.00", porcentaje: "12.5000", disparadorTipo: "AL_ACEPTAR", disparadorValor: null }).valor).toBe("12,5");
  });
});
