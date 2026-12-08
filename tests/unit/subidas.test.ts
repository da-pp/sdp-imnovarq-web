// T027 · RF-5: compresión de fotos y cola de subida visible (CA-5.3).
import { describe, expect, it } from "vitest";
import { ColaSubidas, dimensionesComprimidas, metadatosTus, tipoParaSubir } from "@/lib/subidas";

describe("dimensionesComprimidas", () => {
  it("reduce el lado mayor a 2048 px y conserva la proporción", () => {
    expect(dimensionesComprimidas(4032, 3024)).toEqual({ ancho: 2048, alto: 1536 });
    expect(dimensionesComprimidas(3024, 4032)).toEqual({ ancho: 1536, alto: 2048 });
  });

  it("no agranda fotos chicas", () => {
    expect(dimensionesComprimidas(800, 600)).toEqual({ ancho: 800, alto: 600 });
  });
});

describe("tipoParaSubir", () => {
  it("las fotos se comprimen a JPEG; PDF y HEIC van como están", () => {
    expect(tipoParaSubir("image/jpeg")).toEqual({ comprimir: true, tipo: "image/jpeg" });
    expect(tipoParaSubir("image/png")).toEqual({ comprimir: true, tipo: "image/jpeg" });
    expect(tipoParaSubir("image/heic")).toEqual({ comprimir: false, tipo: "image/heic" });
    expect(tipoParaSubir("application/pdf")).toEqual({ comprimir: false, tipo: "application/pdf" });
    expect(tipoParaSubir("application/zip")).toBeNull();
  });
});

describe("metadatosTus", () => {
  it("arma los metadatos que pide la API", () => {
    expect(metadatosTus({ entidad: "ambiente", entidadId: "a1", nombre: "cocina.jpg", tipo: "image/jpeg" })).toEqual({
      entidad: "ambiente",
      entidadId: "a1",
      nombre: "cocina.jpg",
      tipo: "image/jpeg",
      filetype: "image/jpeg",
    });
  });
});

describe("ColaSubidas", () => {
  it("sigue el estado de cada archivo y avisa a quien escucha", () => {
    const cola = new ColaSubidas();
    const vistas: number[] = [];
    cola.suscribir(() => vistas.push(cola.items.length));

    const id = cola.agregar({ nombre: "a.jpg", destino: "Cocina" });
    expect(cola.items[0]).toMatchObject({ id, estado: "esperando", progreso: 0 });

    cola.actualizar(id, { estado: "subiendo", progreso: 0.5 });
    expect(cola.items[0]).toMatchObject({ estado: "subiendo", progreso: 0.5 });
    expect(cola.pendientes).toBe(1);

    cola.actualizar(id, { estado: "error", error: "Sin señal" });
    expect(cola.pendientes).toBe(1);

    cola.actualizar(id, { estado: "lista", progreso: 1 });
    expect(cola.pendientes).toBe(0);
    cola.limpiarListas();
    expect(cola.items).toEqual([]);
    expect(vistas.length).toBeGreaterThanOrEqual(5);
  });
});

describe("decimales del relevamiento", async () => {
  const { aDecimal, medidas } = await import("@/lib/relevamientos");

  it("acepta coma o punto y normaliza a 2 decimales; vacío es null e inválido undefined", () => {
    expect(aDecimal("3,2")).toBe("3.20");
    expect(aDecimal(" 85.5 ")).toBe("85.50");
    expect(aDecimal("")).toBeNull();
    expect(aDecimal("-1")).toBeUndefined();
    expect(aDecimal("3,255")).toBeUndefined();
  });

  it("muestra las medidas que haya", () => {
    expect(medidas({ largo: "3.20", ancho: "2.50", alto: null })).toBe("3,20 × 2,50 m");
    expect(medidas({ largo: null, ancho: null, alto: null })).toBe("Sin medidas");
  });
});
