import { describe, expect, it } from "vitest";
import { armarAnticipo, nombreContratista, resumenPago, totalesMisCobros } from "@/lib/pagos-contratistas";

const ID = "0190a0b0-0000-7000-8000-000000000001";
const CONT = "0190a0b0-0000-7000-8000-000000000002";
const OBRA = "0190a0b0-0000-7000-8000-000000000003";
const TAREA = "0190a0b0-0000-7000-8000-000000000004";
const COMP = "0190a0b0-0000-7000-8000-000000000005";

describe("resumenPago (CA-8.2, CA-9.2)", () => {
  it("total menos los descuentos legibles; ignora los vacíos y los mal escritos", () => {
    expect(resumenPago([{ monto: "1000.00" }, { monto: "500.50" }], { a: "200,25", b: "", c: "abc" })).toEqual({
      total: "1500.50",
      descontado: "200.25",
      monto: "1300.25",
    });
  });
  it("sin tareas da cero", () => {
    expect(resumenPago([], {})).toEqual({ total: "0.00", descontado: "0.00", monto: "0.00" });
  });
});

describe("armarAnticipo (CA-9.1)", () => {
  const base = {
    id: ID,
    contratistaId: CONT,
    obraId: OBRA,
    tareaId: "",
    monto: "15.000,50",
    medio: "TRANSFERENCIA" as const,
    fecha: "2026-12-01",
    comprobanteId: COMP,
    nota: "  ",
    hoy: "2026-12-28",
  };

  it("arma el pedido sin tarea ni nota", () => {
    expect(armarAnticipo(base)).toEqual({
      cuerpo: { id: ID, contratistaId: CONT, obraId: OBRA, monto: "15000.50", medio: "TRANSFERENCIA", fecha: "2026-12-01", comprobanteId: COMP },
    });
  });
  it("con tarea y nota", () => {
    const r = armarAnticipo({ ...base, tareaId: TAREA, nota: " Para materiales " });
    expect(r).toMatchObject({ cuerpo: { tareaId: TAREA, nota: "Para materiales" } });
  });
  it("exige contratista, obra, monto positivo, fecha no futura y comprobante", () => {
    const r = armarAnticipo({ ...base, contratistaId: "", obraId: "", monto: "0", fecha: "2026-12-29", comprobanteId: null });
    expect("errores" in r && Object.keys(r.errores).sort()).toEqual(["comprobante", "contratista", "fecha", "monto", "obra"]);
  });
  it("una nota de más de 300 caracteres no vale", () => {
    const r = armarAnticipo({ ...base, nota: "x".repeat(301) });
    expect(r).toEqual({ errores: { nota: "Hasta 300 caracteres." } });
  });
});

describe("totalesMisCobros (CA-10.1)", () => {
  it("suma exacta por columna", () => {
    expect(
      totalesMisCobros([
        { aprobado: "1000.10", anticipos: "100.00", pagado: "900.10", saldo: "0.00" },
        { aprobado: "500.00", anticipos: "50.05", pagado: "0.00", saldo: "449.95" },
      ]),
    ).toEqual({ aprobado: "1500.10", anticipos: "150.05", pagado: "900.10", saldo: "449.95" });
  });
});

describe("nombreContratista (CA-8.5)", () => {
  it("marca a los dados de baja", () => {
    expect(nombreContratista({ nombre: "Juan", apellido: "Pérez", estado: "BAJA" })).toBe("Juan Pérez (dado de baja)");
    expect(nombreContratista({ nombre: "Juan", apellido: "Pérez", estado: "ACTIVA" })).toBe("Juan Pérez");
    expect(nombreContratista({ nombre: "Juan", apellido: "Pérez" })).toBe("Juan Pérez");
  });
});
