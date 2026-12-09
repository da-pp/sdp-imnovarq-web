// Spec 005 (T021–T025): reglas de pantalla de obras, espejo de las del backend.
import { describe, expect, it } from "vitest";
import {
  accionesDisponibles,
  agruparPorAmbiente,
  avanceParaCliente,
  cambiosDeFicha,
  enlaceDeCondicion,
  estadoParaCliente,
  listaDeTexto,
  NOMBRE_ESTADO_OBRA,
  NOMBRE_PESTANA,
  progresoChecklist,
  pendienteDeLiquidacion,
  textoSaldo,
  validarCompletado,
  validarFranja,
} from "@/lib/obras";

describe("estados de la obra", () => {
  it("tiene nombre para cada estado", () => {
    expect(NOMBRE_ESTADO_OBRA.PENDIENTE_DE_INICIO).toBe("Pendiente de inicio");
    expect(NOMBRE_ESTADO_OBRA.EN_GARANTIA).toBe("En garantía");
    expect(NOMBRE_PESTANA.DISENO).toBe("Diseño");
  });

  it("ofrece solo las transiciones válidas (estados.md)", () => {
    expect(accionesDisponibles("PENDIENTE_DE_INICIO")).toEqual(["iniciar", "cancelar"]);
    expect(accionesDisponibles("EN_CURSO")).toEqual(["suspender", "cancelar"]);
    expect(accionesDisponibles("SUSPENDIDA")).toEqual(["reanudar", "cancelar"]);
    expect(accionesDisponibles("FINALIZADA")).toEqual([]);
    expect(accionesDisponibles("CANCELADA")).toEqual([]);
  });
});

describe("checklist", () => {
  const item = (ambiente: string, estado: "PENDIENTE" | "COMPLETO") => ({ ambiente, estado });

  it("agrupa por ambiente en el orden en que llegan", () => {
    const g = agruparPorAmbiente([item("Cocina", "PENDIENTE"), item("Baño", "COMPLETO"), item("Cocina", "COMPLETO")]);
    expect(g.map(([a, l]) => [a, l.length])).toEqual([
      ["Cocina", 2],
      ["Baño", 1],
    ]);
  });

  it("cuenta lo completo", () => {
    expect(progresoChecklist([item("A", "COMPLETO"), item("A", "PENDIENTE")])).toEqual({ completos: 1, total: 2 });
    expect(progresoChecklist([])).toEqual({ completos: 0, total: 0 });
  });

  it("exige medidas o modelo (CA-4.2)", () => {
    expect(validarCompletado({ medidas: " ", modelo: "" })).toBe("Indicá las medidas o el modelo.");
    expect(validarCompletado({ medidas: "70 cm", modelo: "" })).toBeNull();
  });
});

describe("ficha técnica", () => {
  it("una franja necesita días y termina después de empezar (CA-2.3)", () => {
    expect(validarFranja({ dias: [], desde: "08:00", hasta: "18:00" })).toBe("Elegí al menos un día.");
    expect(validarFranja({ dias: ["LUN"], desde: "18:00", hasta: "08:00" })).toBe("«Hasta» tiene que ser después de «desde».");
    expect(validarFranja({ dias: ["LUN"], desde: "08:00", hasta: "18:00" })).toBeNull();
  });
});

describe("liquidación y lenguaje del cliente", () => {
  it("dice quién le debe a quién", () => {
    expect(textoSaldo("DEVOLVER")).toBe("A devolver al cliente");
    expect(textoSaldo("COBRAR")).toBe("A cobrar al cliente");
    expect(textoSaldo("SALDADO")).toBe("Sin saldo");
  });

  it("dice qué falta para saldar (T036)", () => {
    expect(pendienteDeLiquidacion({ estado: "CONFIRMADA", sentido: "COBRAR" })).toContain("Saldo por cancelación");
    expect(pendienteDeLiquidacion({ estado: "CONFIRMADA", sentido: "DEVOLVER" })).toBe("Falta registrar la devolución al cliente.");
    expect(pendienteDeLiquidacion({ estado: "SALDADA", sentido: "DEVOLVER" })).toBeNull();
    expect(pendienteDeLiquidacion({ estado: "PROPUESTA", sentido: "COBRAR" })).toBeNull();
  });

  it("el avance sin jerga (T027)", () => {
    expect(avanceParaCliente("62.40")).toBe("Tu obra va al 62%");
    expect(avanceParaCliente(null)).toBe("Todavía no arrancó el avance de tu obra");
  });

  it("cada estado tiene su frase para el cliente", () => {
    for (const e of Object.keys(NOMBRE_ESTADO_OBRA)) expect(estadoParaCliente(e as never)).toMatch(/.$/);
    expect(estadoParaCliente("SUSPENDIDA")).toContain("pausa");
  });
});

describe("edición de la ficha", () => {
  it("manda solo lo que cambió (CA-2.4)", () => {
    const antes = { piso: "3", gremios: ["Plomería"], ascensor: null };
    expect(cambiosDeFicha(antes, { piso: "3", gremios: ["Plomería", "Gas"], ascensor: null })).toEqual({
      gremios: ["Plomería", "Gas"],
    });
    expect(cambiosDeFicha(antes, { piso: "3", gremios: ["Plomería"], ascensor: null })).toEqual({});
  });

  it("arma listas desde texto", () => {
    expect(listaDeTexto(" Plomería, electricidad,\nPlomería, ")).toEqual(["Plomería", "electricidad"]);
  });
});

describe("condiciones de inicio", () => {
  it("cada condición lleva a la pestaña donde se resuelve (CA-5.2)", () => {
    expect(enlaceDeCondicion("/obras/o1/cronograma")).toBe("/obras/o1?pestana=CRONOGRAMA");
    expect(enlaceDeCondicion("/obras/o1/diseno")).toBe("/obras/o1?pestana=DISENO");
    expect(enlaceDeCondicion("/obras/o1/pagos")).toBe("/obras/o1?pestana=PAGOS");
    expect(enlaceDeCondicion("/obras/o1/otra")).toBe("/obras/o1/otra");
  });
});
