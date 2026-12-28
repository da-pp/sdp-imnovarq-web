import { describe, expect, it } from "vitest";
import { ErrorApi } from "@/lib/api/errores";
import {
  armarAmpliacion,
  armarFondo,
  armarGasto,
  armarReintegro,
  armarRevision,
  fondoExistente,
  NOMBRE_ESTADO_GASTO,
  nombreCsv,
  obrasSinFondo,
  saldoNegativo,
  saldoTras,
  sumarMontos,
  superaSaldo,
  totalReintegro,
} from "@/lib/caja-chica";
import { admitidoEn, soloImagenes } from "@/lib/subidas";

const ID = "0190a0b0-0000-7000-8000-000000000001";
const OBRA = "0190a0b0-0000-7000-8000-000000000002";
const RESP = "0190a0b0-0000-7000-8000-000000000003";
const ARCH = "0190a0b0-0000-7000-8000-000000000004";
const HOY = "2026-12-28";

describe("saldo (regla 4, CA-2.3)", () => {
  it("suma en centavos exactos, sin float", () => {
    expect(sumarMontos(["0.10", "0.20"])).toBe("0.30");
    expect(sumarMontos([])).toBe("0.00");
  });
  it.each([
    ["1000.00", "999.99", false, "0.01"],
    ["1000.00", "1000.00", false, "0.00"],
    ["1000.00", "1000.01", true, "-0.01"],
    ["-50.00", "10.00", true, "-60.00"],
  ])("saldo %s y gasto %s: supera %s, queda %s", (saldo, monto, supera, queda) => {
    expect(superaSaldo(saldo, monto)).toBe(supera);
    expect(saldoTras(saldo, monto)).toBe(queda);
  });
  it("saldo negativo indica plata propia", () => {
    expect(saldoNegativo("-0.01")).toBe(true);
    expect(saldoNegativo("0.00")).toBe(false);
  });
});

describe("totalReintegro (H6)", () => {
  const gastos = [
    { id: "a", monto: "100.10" },
    { id: "b", monto: "200.20" },
    { id: "c", monto: "0.05" },
  ];
  it("suma exacta de los elegidos", () => {
    expect(totalReintegro(gastos, ["a", "c"])).toBe("100.15");
    expect(totalReintegro(gastos, [])).toBe("0.00");
  });
});

describe("textos", () => {
  it("estados del gasto en lenguaje llano", () => {
    expect(Object.values(NOMBRE_ESTADO_GASTO)).toEqual(["Cargado", "Aprobado", "Rechazado", "Reintegrado"]);
  });
});

describe("obrasSinFondo (CA-1.3, CA-1.4)", () => {
  it("solo Pendiente de inicio, En curso o Suspendida y sin fondo", () => {
    const obras = [
      { id: "1", estado: "EN_CURSO" as const },
      { id: "2", estado: "SUSPENDIDA" as const },
      { id: "3", estado: "FINALIZADA" as const },
      { id: "4", estado: "PENDIENTE_DE_INICIO" as const },
      { id: "5", estado: "CANCELADA" as const },
    ];
    expect(obrasSinFondo(obras, ["2"]).map((o) => o.id)).toEqual(["1", "4"]);
  });
});

describe("fondoExistente (CA-1.3)", () => {
  it("lee detalle.fondoId del 409", () => {
    const e = new ErrorApi({ status: 409, codigo: "FONDO_EXISTENTE", detalle: { fondoId: ID } });
    expect(fondoExistente(e)).toBe(ID);
  });
  it("otro error no ofrece ampliar", () => {
    expect(fondoExistente(new ErrorApi({ status: 409, codigo: "TRANSICION_INVALIDA" }))).toBeNull();
    expect(fondoExistente(new Error("x"))).toBeNull();
  });
});

describe("armarFondo (CA-1.1, H7)", () => {
  const base = { id: ID, obraId: OBRA, responsableId: RESP, monto: "150.000,50", fecha: HOY, comprobanteId: ARCH, hoy: HOY };
  it("arma el pedido con el monto para la API", () => {
    expect(armarFondo(base)).toEqual({
      cuerpo: { id: ID, obraId: OBRA, responsableId: RESP, monto: "150000.50", fecha: HOY, comprobanteId: ARCH },
    });
  });
  it("pide obra, responsable, monto, fecha no futura y comprobante", () => {
    const r = armarFondo({ ...base, obraId: "", responsableId: "", monto: "0", fecha: "2026-12-29", comprobanteId: null });
    expect(r).toEqual({
      errores: {
        obra: "Elegí la obra.",
        responsable: "Elegí el responsable.",
        monto: "Tiene que ser mayor a cero.",
        fecha: "La fecha no puede ser futura.",
        comprobante: "Subí el comprobante de la entrega.",
      },
    });
  });
});

describe("armarAmpliacion (CA-1.2)", () => {
  it("nota opcional recortada", () => {
    expect(armarAmpliacion({ id: ID, monto: "500", fecha: HOY, comprobanteId: ARCH, nota: "  ", hoy: HOY })).toEqual({
      cuerpo: { id: ID, monto: "500.00", fecha: HOY, comprobanteId: ARCH },
    });
    const r = armarAmpliacion({ id: ID, monto: "500", fecha: HOY, comprobanteId: ARCH, nota: " más pintura ", hoy: HOY });
    expect("cuerpo" in r && r.cuerpo.nota).toBe("más pintura");
  });
  it("sin comprobante no se amplía", () => {
    expect(armarAmpliacion({ id: ID, monto: "500", fecha: HOY, comprobanteId: null, nota: "", hoy: HOY })).toEqual({
      errores: { comprobante: "Subí el comprobante de la entrega." },
    });
  });
});

describe("armarGasto (CA-2.1, regla 1)", () => {
  const base = { id: ID, concepto: " Clavos ", monto: "1.234,5", fecha: HOY, proveedor: " Ferretería ", reciboId: ARCH, hoy: HOY };
  it("arma el pedido con los textos recortados", () => {
    expect(armarGasto(base)).toEqual({
      cuerpo: { id: ID, concepto: "Clavos", monto: "1234.50", fecha: HOY, proveedor: "Ferretería", reciboId: ARCH },
    });
  });
  it("sin recibo no hay gasto", () => {
    expect(armarGasto({ ...base, reciboId: null })).toEqual({ errores: { recibo: "Sacale una foto al recibo o ticket." } });
  });
  it("concepto y proveedor obligatorios", () => {
    const r = armarGasto({ ...base, concepto: "", proveedor: " " });
    expect("errores" in r && Object.keys(r.errores)).toEqual(["concepto", "proveedor"]);
  });
});

describe("armarReintegro (CA-4.1, H6)", () => {
  it("al menos un gasto y comprobante", () => {
    expect(armarReintegro({ id: ID, gastoIds: [], medio: "EFECTIVO", fecha: HOY, comprobanteId: null, hoy: HOY })).toEqual({
      errores: { gastos: "Elegí al menos un gasto aprobado.", comprobante: "Subí el comprobante de la transferencia o el recibo firmado." },
    });
  });
  it("arma el pedido sin monto: lo calcula la API", () => {
    expect(armarReintegro({ id: ID, gastoIds: ["a"], medio: "TRANSFERENCIA", fecha: HOY, comprobanteId: ARCH, hoy: HOY })).toEqual({
      cuerpo: { id: ID, gastoIds: ["a"], medio: "TRANSFERENCIA", fecha: HOY, comprobanteId: ARCH },
    });
  });
});

describe("armarRevision (H2)", () => {
  it("rechazar exige motivo", () => {
    expect(armarRevision("rechazar", 3, " ")).toEqual({ error: "Contá por qué lo rechazás." });
    expect(armarRevision("rechazar", 3, " sin ticket ")).toEqual({ cuerpo: { version: 3, motivo: "sin ticket" } });
  });
  it("aprobar acepta el motivo opcional", () => {
    expect(armarRevision("aprobar", 0, "")).toEqual({ cuerpo: { version: 0 } });
  });
});

describe("destinos tus de la 011 (H4)", () => {
  it.each(["caja-chica-recibo", "caja-chica-comprobante"] as const)("%s admite foto o PDF", (entidad) => {
    expect(soloImagenes(entidad)).toBe(false);
    expect(admitidoEn(entidad, "image/jpeg")).toBe(true);
    expect(admitidoEn(entidad, "application/pdf")).toBe(true);
    expect(admitidoEn(entidad, "text/plain")).toBe(false);
  });
});

describe("nombreCsv (CA-5.1)", () => {
  it("usa el nombre que manda la API o arma uno", () => {
    expect(nombreCsv('attachment; filename="caja-chica-x-2026-12-28.csv"', "x", HOY)).toBe("caja-chica-x-2026-12-28.csv");
    expect(nombreCsv(null, "x", HOY)).toBe("caja-chica-x-2026-12-28.csv");
  });
});
