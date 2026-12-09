// Spec 003 (T031–T035): formatos y vistas previas exactas que la web muestra.
import { describe, expect, it } from "vitest";
import {
  aCentavos,
  aDecimalApi,
  cantidadParaMostrar,
  disparadorEnTexto,
  montoParaMostrar,
  mover,
  porcentajeParaMostrar,
  repartirEnProporcion,
  totalDeSeleccion,
  variablesDesconocidas,
  vigenciaEnTexto,
} from "@/lib/presupuestos";
import { omitidoEnPlantilla, previaDeAceptacion } from "@/lib/presupuestos";

describe("montoParaMostrar", () => {
  it("pesos y dólares con miles y centavos, sin float", () => {
    expect(montoParaMostrar("1234567.5")).toBe("$ 1.234.567,50");
    expect(montoParaMostrar("2000", "USD")).toBe("US$ 2.000,00");
    expect(montoParaMostrar("0.1")).toBe("$ 0,10");
    expect(montoParaMostrar("-12.30")).toBe("−$ 12,30");
    expect(montoParaMostrar(null)).toBe("—");
  });
  it("no pierde precisión en montos grandes", () => {
    expect(montoParaMostrar("999999999999.99")).toBe("$ 999.999.999.999,99");
  });
});

describe("aDecimalApi", () => {
  it("acepta coma o punto decimal y puntos de miles", () => {
    expect(aDecimalApi("1.234,5")).toBe("1234.50");
    expect(aDecimalApi("1234.5")).toBe("1234.50");
    expect(aDecimalApi("$ 100")).toBe("100.00");
    expect(aDecimalApi("007")).toBe("7.00");
  });
  it("cantidades con hasta 3 decimales, sin completar ceros", () => {
    expect(aDecimalApi("2,125", 3)).toBe("2.125");
    expect(aDecimalApi("10", 3)).toBe("10");
  });
  it("vacío es null; inválido, undefined", () => {
    expect(aDecimalApi("  ")).toBeNull();
    expect(aDecimalApi("abc")).toBeUndefined();
    expect(aDecimalApi("1,234")).toBeUndefined();
    expect(aDecimalApi("-5")).toBeUndefined();
  });
});

describe("porcentajes y cantidades", () => {
  it("sin ceros de más", () => {
    expect(porcentajeParaMostrar("12.500")).toBe("12,5 %");
    expect(porcentajeParaMostrar("21")).toBe("21 %");
    expect(cantidadParaMostrar("10.000")).toBe("10");
    expect(cantidadParaMostrar("2.500")).toBe("2,5");
  });
});

describe("aCentavos", () => {
  it("redondea mitad hacia arriba al tercer decimal", () => {
    expect(aCentavos("1.005")).toBe(101n);
    expect(aCentavos("1.004")).toBe(100n);
    expect(aCentavos("12")).toBe(1200n);
  });
});

describe("totalDeSeleccion (CA-15.2)", () => {
  it("suma las partidas tildadas con imprevistos e IVA como la API", () => {
    expect(totalDeSeleccion(["1000.00", "3000.00"], "0", null)).toEqual({
      subtotal: "4000.00",
      imprevistos: "0.00",
      iva: null,
      total: "4000.00",
    });
    // 989,90 × 5 % = 49,495 → 49,50; IVA 21 % de 1.039,40 = 218,274 → 218,27.
    expect(totalDeSeleccion(["989.90"], "5", "21")).toEqual({
      subtotal: "989.90",
      imprevistos: "49.50",
      iva: "218.27",
      total: "1257.67",
    });
  });
  it("porcentajes con decimales", () => {
    expect(totalDeSeleccion(["100.00"], "2.5", null).imprevistos).toBe("2.50");
  });
});

describe("repartirEnProporcion (CA-10.4)", () => {
  it("70/30 de 6.000 pasa a 70/30 de 4.000", () => {
    expect(repartirEnProporcion(["4200.00", "1800.00"], "4000.00")).toEqual(["2800.00", "1200.00"]);
  });
  it("la última cuota absorbe el redondeo y la suma da el total", () => {
    const r = repartirEnProporcion(["100.00", "100.00", "100.00"], "100.00");
    expect(r).toEqual(["33.33", "33.33", "33.34"]);
  });
});

describe("disparadorEnTexto", () => {
  it("como lo muestra la API", () => {
    expect(disparadorEnTexto({ disparadorTipo: "AL_ACEPTAR", disparadorValor: null })).toBe("Al aceptar (seña)");
    expect(disparadorEnTexto({ disparadorTipo: "FECHA", disparadorValor: { fecha: "2027-01-15" } })).toBe("El 15/01/2027");
    expect(disparadorEnTexto({ disparadorTipo: "HITO_EVENTO", disparadorValor: { hito: "Contra entrega" } })).toBe("Contra entrega");
    expect(disparadorEnTexto({ disparadorTipo: "RELATIVO", disparadorValor: { dias: 25, desde: "El anticipo" } })).toBe(
      "A los 25 días de el anticipo",
    );
  });
});

describe("vigenciaEnTexto", () => {
  it("en palabras", () => {
    expect(vigenciaEnTexto(3)).toBe("Quedan 3 días");
    expect(vigenciaEnTexto(1)).toBe("Queda 1 día");
    expect(vigenciaEnTexto(0)).toBe("Vence hoy");
    expect(vigenciaEnTexto(-1)).toBe("Vencido");
  });
});

describe("variablesDesconocidas (CA-4.1)", () => {
  it("solo las que la API no reconoce", () => {
    expect(variablesDesconocidas("En {N} cuotas, {plan}. Garantía {meses}")).toEqual(["meses"]);
    expect(variablesDesconocidas("Sin variables")).toEqual([]);
  });
});

describe("mover", () => {
  it("reordena sin mutar; fuera de rango no cambia", () => {
    const l = ["a", "b", "c"];
    expect(mover(l, 0, 2)).toEqual(["b", "c", "a"]);
    expect(mover(l, 2, 0)).toEqual(["c", "a", "b"]);
    expect(mover(l, 0, 5)).toBe(l);
    expect(l).toEqual(["a", "b", "c"]);
  });
});

describe("margenDeItem (CA-1.3)", () => {
  it("precio − costo, % sobre el precio", async () => {
    const { margenDeItem } = await import("@/lib/presupuestos");
    expect(margenDeItem({ costoMo: "60", precioMo: "100", costoMat: "20", precioMat: "50" })).toEqual({
      margen: "70.00",
      margenPct: "46.67",
    });
    expect(margenDeItem({ costoMo: "120", precioMo: "100", costoMat: "", precioMat: "" })).toEqual({
      margen: "-20.00",
      margenPct: "-20.00",
    });
    expect(margenDeItem({ costoMo: "0", precioMo: "0", costoMat: "0", precioMat: "0" })?.margenPct).toBe("0.00");
    expect(margenDeItem({ costoMo: "x", precioMo: "1", costoMat: "0", precioMat: "0" })).toBeNull();
  });
});

describe("moverItem (CA-6.4)", () => {
  const orden = [
    { id: "baño", items: ["a", "b", "c"] },
    { id: "cocina", items: ["d"] },
  ];
  it("dentro del mismo ambiente", async () => {
    const { moverItem } = await import("@/lib/presupuestos");
    expect(moverItem(orden, "a", "baño", 2)).toEqual([
      { id: "baño", items: ["b", "c", "a"] },
      { id: "cocina", items: ["d"] },
    ]);
    expect(moverItem(orden, "c", "baño", 0)[0].items).toEqual(["c", "a", "b"]);
  });
  it("a otro ambiente, en la posición pedida", async () => {
    const { moverItem } = await import("@/lib/presupuestos");
    expect(moverItem(orden, "b", "cocina", 0)).toEqual([
      { id: "baño", items: ["a", "c"] },
      { id: "cocina", items: ["b", "d"] },
    ]);
    expect(moverItem(orden, "b", "cocina", 99)[1].items).toEqual(["d", "b"]);
  });
  it("sin cambios o con ids que no existen, el mismo orden", async () => {
    const { moverItem } = await import("@/lib/presupuestos");
    expect(moverItem(orden, "a", "baño", 0)).toBe(orden);
    expect(moverItem(orden, "x", "baño", 0)).toBe(orden);
  });
});

describe("previaDeAceptacion (CA-15.2)", () => {
  const base = {
    tipo: "ENCARGO" as const,
    partidas: [
      { id: "a", precio: "600.00", estado: "PENDIENTE" as const },
      { id: "b", precio: "400.00", estado: "PENDIENTE" as const },
    ],
    renglones: { imprevistos: { porcentaje: "10.00", monto: "100.00" }, iva: null, total: "1100.00" },
    cuotas: [{ monto: "330.00" }, { monto: "770.00" }],
  };

  it("con todo elegido usa los números de la API", () => {
    expect(previaDeAceptacion(base, ["a", "b"])).toBeNull();
  });

  it("recalcula total y cuotas con lo elegido", () => {
    expect(previaDeAceptacion(base, ["a"])).toEqual({ total: "660.00", cuotas: ["198.00", "462.00"] });
  });

  it("sin nada elegido, total cero", () => {
    expect(previaDeAceptacion(base, [])).toEqual({ total: "0.00", cuotas: ["0.00", "0.00"] });
  });

  it("una obra no tiene selección", () => {
    expect(previaDeAceptacion({ ...base, tipo: "OBRA", partidas: [] }, [])).toBeNull();
  });
});

// T048 (H16): guardar como plantilla deja afuera los ítems libres y las partidas.
describe("omitidoEnPlantilla", () => {
  const item = (itemCatalogoId: string | null) => ({ itemCatalogoId });
  it("cuenta los ítems libres de una obra", () => {
    expect(
      omitidoEnPlantilla({ tipo: "OBRA", ambientes: [{ items: [item("a"), item(null)] }, { items: [item(null)] }], partidas: [] }),
    ).toBe("No se guardan 2 ítems libres: la plantilla solo lleva ítems del catálogo.");
    expect(omitidoEnPlantilla({ tipo: "OBRA", ambientes: [{ items: [item(null)] }], partidas: [] })).toBe(
      "No se guarda 1 ítem libre: la plantilla solo lleva ítems del catálogo.",
    );
  });
  it("sin ítems libres no hay aviso", () => {
    expect(omitidoEnPlantilla({ tipo: "OBRA", ambientes: [{ items: [item("a")] }], partidas: [] })).toBeNull();
  });
  it("de un encargo avisa que las partidas no se guardan", () => {
    expect(omitidoEnPlantilla({ tipo: "ENCARGO", ambientes: [], partidas: [{}, {}, {}] })).toBe(
      "No se guardan las 3 partidas del encargo: la plantilla solo lleva ambientes e ítems del catálogo.",
    );
  });
});
