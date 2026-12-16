import { describe, expect, it } from "vitest";
import {
  aEstilo,
  accionesObservacion,
  aRelativas,
  corteDeslizador,
  limiteDeTipo,
  rotuloMarcador,
  tamanoLegible,
  textoVersionParaCliente,
  tipoArchivoDiseno,
} from "@/lib/diseno";

const caja = { left: 100, top: 50, width: 400, height: 200 };

describe("coordenadas de los marcadores (CA-3.1)", () => {
  it("el clic se guarda relativo a la imagen, con origen arriba a la izquierda", () => {
    expect(aRelativas({ clientX: 100, clientY: 50 }, caja)).toEqual({ x: 0, y: 0 });
    expect(aRelativas({ clientX: 500, clientY: 250 }, caja)).toEqual({ x: 1, y: 1 });
    expect(aRelativas({ clientX: 200, clientY: 200 }, caja)).toEqual({ x: 0.25, y: 0.75 });
  });

  it("afuera de la imagen no marca", () => {
    expect(aRelativas({ clientX: 99, clientY: 100 }, caja)).toBeNull();
    expect(aRelativas({ clientX: 200, clientY: 251 }, caja)).toBeNull();
    expect(aRelativas({ clientX: 0, clientY: 0 }, { ...caja, width: 0 })).toBeNull();
  });

  it("redondea a 6 decimales, como la API", () => {
    expect(aRelativas({ clientX: 100 + 400 / 3, clientY: 50 }, caja)).toEqual({ x: 0.333333, y: 0 });
  });

  it("de vuelta a porcentajes para dibujarlo en cualquier tamaño", () => {
    expect(aEstilo({ x: 0.25, y: 0.75 })).toEqual({ left: "25%", top: "75%" });
  });
});

describe("rótulos y estados", () => {
  it("internos I-n, del cliente 1..n", () => {
    expect(rotuloMarcador({ interno: false, numero: 3 })).toBe("3");
    expect(rotuloMarcador({ interno: true, numero: 1 })).toBe("I-1");
  });

  it("el cliente lee la versión en sus palabras", () => {
    expect(textoVersionParaCliente({ estado: "PUBLICADA", listaParaAprobar: false })).toBe("Para revisar");
    expect(textoVersionParaCliente({ estado: "PUBLICADA", listaParaAprobar: true })).toBe("Lista para que la apruebes");
    expect(textoVersionParaCliente({ estado: "APROBADA", listaParaAprobar: true })).toBe("Aprobaste esta versión");
  });

  it("acciones de cada rol sobre una observación (CA-4.1, CA-4.3)", () => {
    expect(accionesObservacion({ estado: "PENDIENTE", interno: false }, "DIS")).toEqual(["REVISAR", "CORREGIR"]);
    expect(accionesObservacion({ estado: "EN_REVISION", interno: false }, "DIS")).toEqual(["CORREGIR"]);
    expect(accionesObservacion({ estado: "CORREGIDO", interno: false }, "CLI")).toEqual(["APROBAR", "DEVOLVER"]);
    expect(accionesObservacion({ estado: "CORREGIDO", interno: false }, "ARQ")).toEqual([]);
    expect(accionesObservacion({ estado: "CORREGIDO", interno: true }, "ARQ")).toEqual(["APROBAR", "DEVOLVER"]);
    expect(accionesObservacion({ estado: "APROBADO", interno: false }, "CLI")).toEqual([]);
  });
});

describe("archivos del diseño (CA-1.1b)", () => {
  it("los modelos se reconocen por la extensión", () => {
    expect(tipoArchivoDiseno({ name: "planta.DWG", type: "" })).toBe("image/vnd.dwg");
    expect(tipoArchivoDiseno({ name: "a.dxf", type: "application/octet-stream" })).toBe("image/vnd.dxf");
    expect(tipoArchivoDiseno({ name: "casa.skp", type: "" })).toBe("application/vnd.sketchup.skp");
    expect(tipoArchivoDiseno({ name: "render.png", type: "image/png" })).toBe("image/png");
    expect(tipoArchivoDiseno({ name: "a.gif", type: "image/gif" })).toBeNull();
  });

  it("límites: 25 MB imágenes y PDF, 200 MB modelos", () => {
    expect(limiteDeTipo("image/png")).toBe(25 * 1024 * 1024);
    expect(limiteDeTipo("application/pdf")).toBe(25 * 1024 * 1024);
    expect(limiteDeTipo("image/vnd.dwg")).toBe(200 * 1024 * 1024);
    expect(tamanoLegible(1536 * 1024)).toBe("1,5 MB");
  });

  it("el deslizador de comparar va de 0 a 100", () => {
    expect(corteDeslizador(300, caja)).toBe(50);
    expect(corteDeslizador(0, caja)).toBe(0);
    expect(corteDeslizador(900, caja)).toBe(100);
  });
});
