// T027 · RF-1, RF-2: reglas de la ficha que la web refleja.
import { describe, expect, it } from "vitest";
import { accionDuplicado, accionesDeEstado, avisoDuplicados, nombreCliente, telefonoParaMostrar } from "@/lib/clientes";

describe("nombreCliente", () => {
  it("persona: nombre y apellido; empresa: razón social", () => {
    expect(nombreCliente({ tipo: "PERSONA", nombre: "Ana", apellido: "Ruiz", razonSocial: null })).toBe("Ana Ruiz");
    expect(nombreCliente({ tipo: "EMPRESA", nombre: "Ana", apellido: "Ruiz", razonSocial: "Ruiz SRL" })).toBe("Ruiz SRL");
    expect(nombreCliente({ tipo: "EMPRESA", nombre: "Ana", apellido: "Ruiz", razonSocial: null })).toBe("Ana Ruiz");
  });
});

describe("accionesDeEstado (CA-1.5)", () => {
  it("Potencial y Activo se inactivan; Inactivo se reactiva", () => {
    expect(accionesDeEstado("POTENCIAL")).toEqual(["inactivar"]);
    expect(accionesDeEstado("ACTIVO")).toEqual(["inactivar"]);
    expect(accionesDeEstado("INACTIVO")).toEqual(["reactivar"]);
  });
});

describe("avisoDuplicados (CA-1.2)", () => {
  it("sin coincidencias no avisa", () => {
    expect(avisoDuplicados([])).toBeNull();
  });

  it("nombra las fichas que coinciden y marca las inactivas", () => {
    expect(
      avisoDuplicados([
        { id: "1", nombre: "Ana", apellido: "Ruiz", estado: "ACTIVO" },
        { id: "2", nombre: "Ana", apellido: "R.", estado: "INACTIVO" },
      ]),
    ).toBe("Ya hay fichas con ese email o teléfono: Ana Ruiz, Ana R. (inactiva).");
  });
});

describe("accionDuplicado (CA-1.2, H1)", () => {
  it("una ficha vigente se abre; una inactiva se reactiva en lugar de crear otra", () => {
    expect(accionDuplicado({ id: "1", nombre: "A", apellido: "B", estado: "POTENCIAL" })).toBe("abrir");
    expect(accionDuplicado({ id: "1", nombre: "A", apellido: "B", estado: "ACTIVO" })).toBe("abrir");
    expect(accionDuplicado({ id: "2", nombre: "A", apellido: "B", estado: "INACTIVO" })).toBe("reactivar");
  });
});

describe("telefonoParaMostrar", () => {
  it("muestra los números argentinos sin el +54 9", () => {
    expect(telefonoParaMostrar("+5491155554444")).toBe("11 5555-4444");
    expect(telefonoParaMostrar("+34600111222")).toBe("+34600111222");
    expect(telefonoParaMostrar(null)).toBe("—");
  });
});
