import { describe, expect, it } from "vitest";
import { FILTROS_VACIOS, filtrosDeUrl } from "@/lib/auditoria/filtros";

describe("filtrosDeUrl (link del email de permisos, CA-9.3)", () => {
  it("toma la acción de la URL", () => {
    expect(filtrosDeUrl(new URLSearchParams("accion=PERMISO_CAMBIADO"))).toEqual({
      ...FILTROS_VACIOS,
      accion: "PERMISO_CAMBIADO",
    });
  });

  it("sin parámetros quedan vacíos", () => {
    expect(filtrosDeUrl(new URLSearchParams())).toEqual(FILTROS_VACIOS);
  });

  it("descarta acciones y fechas con formato inválido", () => {
    const f = filtrosDeUrl(new URLSearchParams("accion=<script>&desde=ayer&hasta=2026-12-07"));
    expect(f.accion).toBe("");
    expect(f.desde).toBe("");
    expect(f.hasta).toBe("2026-12-07");
  });
});
