import { describe, expect, it } from "vitest";
import { camposEditables, destinoSeguro, inicioPorPerfil } from "@/lib/perfiles";
import { cambiosPendientes, clavePermiso } from "@/lib/permisos";
import type { FilaPermiso } from "@/lib/api/tipos";

describe("camposEditables (CA-7.1, CA-7.3)", () => {
  it("el contratista solo edita el teléfono", () => {
    expect(camposEditables("CONTRATISTA")).toEqual(["telefono"]);
  });
  it("la Arquitecta además carga la matrícula", () => {
    expect(camposEditables("ARQUITECTA")).toContain("matricula");
    expect(camposEditables("DISENADOR")).not.toContain("matricula");
  });
});

describe("destinos", () => {
  it("Sis entra a la administración y el resto a Mi perfil", () => {
    expect(inicioPorPerfil("SISTEMA")).toBe("/sistema/usuarios");
    expect(inicioPorPerfil("CLIENTE")).toBe("/perfil");
  });
  it.each(["https://malo.com", "//malo.com", "/\\malo.com", ""])("rechaza el destino %j", (d) => {
    expect(destinoSeguro(d, "/perfil")).toBe("/perfil");
  });
  it("acepta rutas internas", () => {
    expect(destinoSeguro("/sistema/permisos", "/perfil")).toBe("/sistema/permisos");
  });
});

describe("cambiosPendientes (CA-9.1, CA-9.2)", () => {
  const matriz: FilaPermiso[] = [
    { perfil: "ADMINISTRACION", recurso: "reportes", accion: "EDITAR", permitido: true, editable: true },
    { perfil: "CLIENTE", recurso: "presupuesto-costos", accion: "LEER", permitido: false, editable: false },
    { perfil: "DISENADOR", recurso: "reportes", accion: "LEER", permitido: false, editable: true },
  ];

  it("envía solo lo editable que cambió", () => {
    const pendientes = new Map([
      [clavePermiso(matriz[0]), false],
      [clavePermiso(matriz[1]), true],
      [clavePermiso(matriz[2]), false],
    ]);
    expect(cambiosPendientes(matriz, pendientes)).toEqual([
      { perfil: "ADMINISTRACION", recurso: "reportes", accion: "EDITAR", permitido: false },
    ]);
  });
});
