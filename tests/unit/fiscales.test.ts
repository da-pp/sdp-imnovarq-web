import { describe, expect, it } from "vitest";
import { armarDatosFiscales, type FormularioFiscal } from "@/lib/fiscales";

const VACIO: FormularioFiscal = { tipoDocumento: "DNI", numero: "", condicionIva: "", razonSocial: "" };

describe("armarDatosFiscales (CA-2.3, T046)", () => {
  it("sin nada cargado no envía el bloque", () => {
    expect(armarDatosFiscales(VACIO, true)).toBeUndefined();
  });

  it("envía el DNI aunque no se carguen los datos para facturar", () => {
    expect(armarDatosFiscales({ ...VACIO, numero: " 12.345.678 ", condicionIva: "MONOTRIBUTO" }, false)).toEqual({
      tipoDocumento: "DNI",
      numero: "12.345.678",
    });
  });

  it("con facturación suma condición de IVA y razón social", () => {
    expect(
      armarDatosFiscales(
        { tipoDocumento: "CUIT", numero: "20-12345678-6", condicionIva: "RESPONSABLE_INSCRIPTO", razonSocial: "Ruiz SRL" },
        true,
      ),
    ).toEqual({ tipoDocumento: "CUIT", numero: "20-12345678-6", condicionIva: "RESPONSABLE_INSCRIPTO", razonSocial: "Ruiz SRL" });
  });
});
