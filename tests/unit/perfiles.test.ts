import { describe, expect, it } from "vitest";
import {
  camposEditables,
  destinoSeguro,
  destinoTrasIngreso,
  gestionaCobros,
  PERFILES_CAJA_CHICA,
  PERFILES_COBROS,
  inicioPorPerfil,
  puedeRecibirRolArquitecta,
  PERFILES_LEGAJOS,
  PERFILES_MI_CREDENCIAL,
  PERFILES_MI_LEGAJO,
  PERFILES_MIS_COBROS,
  PERFILES_PAGOS_CONTRATISTAS,
  registraPagosContratistas,
} from "@/lib/perfiles";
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
    // Spec 002: la Arquitecta entra a su agenda y Administración a los clientes.
    expect(inicioPorPerfil("ARQUITECTA")).toBe("/agenda");
    expect(inicioPorPerfil("ADMINISTRACION")).toBe("/clientes");
    expect(inicioPorPerfil("CONTRATISTA")).toBe("/mi-agenda");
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

describe("destinoTrasIngreso (CA-3.5, T045)", () => {
  it("sin datos pendientes va al destino pedido o al inicio del perfil", () => {
    expect(destinoTrasIngreso({ perfil: "CLIENTE", datosPendientes: [] })).toBe("/perfil");
    expect(destinoTrasIngreso({ perfil: "CLIENTE", datosPendientes: [] }, "/soporte/1")).toBe("/soporte/1");
  });
  it("con datos pendientes pasa primero por Completar datos", () => {
    expect(destinoTrasIngreso({ perfil: "CLIENTE", datosPendientes: ["telefono"] }, "/soporte/1")).toBe(
      "/completar-datos?siguiente=%2Fsoporte%2F1",
    );
  });
  it("no deja colar un destino externo", () => {
    expect(destinoTrasIngreso({ perfil: "CLIENTE", datosPendientes: ["telefono"] }, "//malo.com")).toBe(
      "/completar-datos?siguiente=%2Fperfil",
    );
  });
});

describe("puedeRecibirRolArquitecta (CA-6.5, T047)", () => {
  it.each(["DISENADOR", "ADMINISTRACION"] as const)("%s activo sí", (perfil) => {
    expect(puedeRecibirRolArquitecta({ perfil, estado: "ACTIVA" })).toBe(true);
  });
  it.each([
    ["CLIENTE", "ACTIVA"],
    ["CONTRATISTA", "ACTIVA"],
    ["ARQUITECTA", "ACTIVA"],
    ["DISENADOR", "INVITADA"],
    ["ADMINISTRACION", "BLOQUEADA"],
  ] as const)("%s %s no", (perfil, estado) => {
    expect(puedeRecibirRolArquitecta({ perfil, estado })).toBe(false);
  });
});

describe("panel de cobros (spec 004 §3, T038)", () => {
  it("la Arquitecta lo ve; solo Administración actúa", () => {
    expect(PERFILES_COBROS).toEqual(expect.arrayContaining(["ADMINISTRACION", "ARQUITECTA"]));
    expect(gestionaCobros("ADMINISTRACION")).toBe(true);
    expect(gestionaCobros("ARQUITECTA")).toBe(false);
  });
});

describe("navegación de la 010", () => {
  it("legajos y pagos a contratistas para Administración y la Arquitecta; lo propio para contratista y diseñador", () => {
    expect(PERFILES_LEGAJOS).toEqual(["ADMINISTRACION", "ARQUITECTA"]);
    expect(PERFILES_PAGOS_CONTRATISTAS).toEqual(["ADMINISTRACION", "ARQUITECTA"]);
    expect(PERFILES_MI_CREDENCIAL).toEqual(["CONTRATISTA"]);
    expect(PERFILES_MIS_COBROS).toEqual(["CONTRATISTA"]);
    expect(PERFILES_MI_LEGAJO).toEqual(["CONTRATISTA", "DISENADOR"]);
  });
  it("solo Administración registra pagos y anticipos", () => {
    expect(registraPagosContratistas("ADMINISTRACION")).toBe(true);
    expect(registraPagosContratistas("ARQUITECTA")).toBe(false);
  });
});

describe("navegación de la 011", () => {
  it("caja chica para la Arquitecta, Administración y el Diseñador (solo su fondo, lo filtra la API)", () => {
    expect(PERFILES_CAJA_CHICA).toEqual(["ARQUITECTA", "ADMINISTRACION", "DISENADOR"]);
  });
});
