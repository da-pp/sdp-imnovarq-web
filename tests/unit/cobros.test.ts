// Spec 004 (T026–T028): reglas de pantalla de cobros, espejo de las del backend.
import { describe, expect, it } from "vitest";
import {
  admiteComprobante,
  agruparPorCuota,
  planConFijas,
  sumaDeMontos,
  admiteHitoCumplido,
  admitePagoManual,
  admiteRecordatorio,
  archivoDeComprobanteInvalido,
  diaParaMostrar,
  faltaDeclarar,
  NOMBRE_ESTADO_CUOTA,
  validarMontoPositivo,
} from "@/lib/cobros";

describe("estados de la cuota", () => {
  it("tiene nombre para cada estado", () => {
    expect(NOMBRE_ESTADO_CUOTA.EN_VALIDACION).toBe("En validación");
  });

  it("se sube comprobante habilitada, vencida o en validación (RF-1)", () => {
    expect(
      ["HABILITADA", "VENCIDA", "EN_VALIDACION"].every((e) =>
        admiteComprobante(e as never),
      ),
    ).toBe(true);
    expect(admiteComprobante("PROGRAMADA")).toBe(false);
    expect(admiteComprobante("PAGADA")).toBe(false);
  });

  it("el pago manual, desde habilitada, vencida o en validación (RF-4)", () => {
    expect(admitePagoManual("VENCIDA")).toBe(true);
    expect(admitePagoManual("PROGRAMADA")).toBe(false);
  });

  it("el hito de evento se marca solo programado (RF-6)", () => {
    expect(
      admiteHitoCumplido({
        estado: "PROGRAMADA",
        disparadorTipo: "HITO_EVENTO",
      } as never),
    ).toBe(true);
    expect(
      admiteHitoCumplido({
        estado: "PROGRAMADA",
        disparadorTipo: "FECHA",
      } as never),
    ).toBe(false);
    expect(
      admiteHitoCumplido({
        estado: "HABILITADA",
        disparadorTipo: "HITO_EVENTO",
      } as never),
    ).toBe(false);
  });
});

describe("faltaDeclarar", () => {
  it("resta lo ya subido y no validado; nunca da negativo (CA-1.2)", () => {
    const cuota = { monto: "1000.00" };
    expect(
      faltaDeclarar(cuota, [
        { estado: "SUBIDO", montoDeclarado: "600.00" },
        { estado: "RECHAZADO", montoDeclarado: "400.00" },
      ]),
    ).toBe("400.00");
    expect(
      faltaDeclarar(cuota, [{ estado: "SUBIDO", montoDeclarado: "1500.00" }]),
    ).toBe("0.00");
  });
});

describe("archivoDeComprobanteInvalido", () => {
  it("acepta imagen o PDF de hasta 10 MB", () => {
    expect(
      archivoDeComprobanteInvalido({ type: "image/jpeg", size: 1000 }),
    ).toBeNull();
    expect(
      archivoDeComprobanteInvalido({
        type: "application/pdf",
        size: 10 * 1024 * 1024,
      }),
    ).toBeNull();
    expect(
      archivoDeComprobanteInvalido({ type: "application/zip", size: 10 }),
    ).toMatch(/imagen o un PDF/);
    expect(
      archivoDeComprobanteInvalido({
        type: "image/png",
        size: 10 * 1024 * 1024 + 1,
      }),
    ).toMatch(/10 MB/);
  });
});

describe("validarMontoPositivo", () => {
  it("acepta el formato argentino y exige más de cero", () => {
    expect(validarMontoPositivo("1.250,50")).toEqual({ monto: "1250.50" });
    expect(validarMontoPositivo("0")).toEqual({
      error: "Tiene que ser mayor a cero.",
    });
    expect(validarMontoPositivo("abc")).toEqual({
      error: "Escribí un monto, por ejemplo 150.000,50.",
    });
  });
});

describe("diaParaMostrar", () => {
  it("una fecha sin hora no se corre de día por el huso", () => {
    expect(diaParaMostrar("2031-03-01")).toBe("01/03/2031");
    expect(diaParaMostrar(null)).toBe("—");
  });
});

describe("agruparPorCuota", () => {
  it("junta los comprobantes en revisión de cada cuota y propone lo declarado y la última fecha (CA-2.1)", () => {
    const cuota = { id: "c1" };
    const grupos = agruparPorCuota([
      { id: "a", cuota, montoDeclarado: "600.00", fecha: "2031-03-02" },
      { id: "b", cuota: { id: "c2" }, montoDeclarado: "10.00", fecha: "2031-03-01" },
      { id: "c", cuota, montoDeclarado: "400.50", fecha: "2031-03-05" },
    ]);
    expect(grupos.map((g) => [g.cuota.id, g.comprobantes.map((c) => c.id), g.declarado, g.ultimaFecha])).toEqual([
      ["c1", ["a", "c"], "1000.50", "2031-03-05"],
      ["c2", ["b"], "10.00", "2031-03-01"],
    ]);
  });
});

describe("planConFijas", () => {
  it("las cuotas fijas conservan su número y las editadas ocupan los huecos, en orden (RF-7)", () => {
    const fijas = [
      { numero: 1, monto: "100.00", disparadorTipo: "AL_ACEPTAR" as const, disparadorValor: null },
      { numero: 3, monto: "50.00", disparadorTipo: "HITO_EVENTO" as const, disparadorValor: { hito: "Obra gruesa" } },
    ];
    const editadas = [
      { numero: 99, monto: "20.00", disparadorTipo: "FECHA" as const, disparadorValor: { fecha: "2031-01-01" } },
      { numero: 99, monto: "30.00", disparadorTipo: "FECHA" as const, disparadorValor: { fecha: "2031-02-01" } },
    ];
    expect(planConFijas(fijas, editadas).map((c) => [c.numero, c.monto])).toEqual([
      [1, "100.00"],
      [2, "20.00"],
      [3, "50.00"],
      [4, "30.00"],
    ]);
    expect(planConFijas(fijas, editadas)[0]).not.toHaveProperty("disparadorValor");
  });
});

describe("sumaDeMontos", () => {
  it("suma exacta en centavos", () => {
    expect(sumaDeMontos(["0.10", "0.20", "1000.05"])).toBe("1000.35");
  });
});

describe("cuota anulada (N-017, 005 T035)", () => {
  it("se nombra y no admite comprobante, pago manual ni recordatorio", () => {
    expect(NOMBRE_ESTADO_CUOTA.ANULADA).toBe("Anulada");
    expect(admiteComprobante("ANULADA")).toBe(false);
    expect(admitePagoManual("ANULADA")).toBe(false);
    expect(admiteRecordatorio("ANULADA")).toBe(false);
  });
});
