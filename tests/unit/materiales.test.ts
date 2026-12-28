import { describe, expect, it } from "vitest";
import {
  armarRecepcion,
  compraValida,
  dentroDelReglamento,
  faltaParaRecibir,
  franjasDelDia,
  puedeRecibir,
  textoFranja,
  totalesPorMoneda,
} from "@/lib/materiales";
import { admitidoEn, metadatosMateriales } from "@/lib/subidas";

const HORARIOS = [
  { dias: ["LUN", "MAR", "MIE", "JUE", "VIE"], desde: "08:00", hasta: "12:00" },
  { dias: ["LUN"], desde: "12:00", hasta: "17:00" },
];

describe("franjas contra la ficha (CA-6.3)", () => {
  it("une las ventanas contiguas del día", () => {
    expect(franjasDelDia("2027-01-04", HORARIOS)).toEqual([{ desde: "08:00", hasta: "17:00" }]);
    expect(franjasDelDia("2027-01-05", HORARIOS)).toEqual([{ desde: "08:00", hasta: "12:00" }]);
    expect(franjasDelDia("2027-01-09", HORARIOS)).toEqual([]);
  });

  it.each([
    ["2027-01-04", "09:00", "16:00", true],
    ["2027-01-05", "09:00", "13:00", false],
    ["2027-01-09", "09:00", "10:00", false],
  ])("%s de %s a %s → %s", (fecha, desde, hasta, ok) => {
    expect(dentroDelReglamento(fecha, desde, hasta, HORARIOS)).toBe(ok);
  });

  it("sin horarios cargados no restringe", () => {
    expect(dentroDelReglamento("2027-01-09", "22:00", "23:00", null)).toBe(true);
    expect(dentroDelReglamento("2027-01-09", "22:00", "23:00", [])).toBe(true);
  });

  it("muestra la franja corta", () => {
    expect(textoFranja("09:00", "12:00")).toBe("9 a 12 h");
    expect(textoFranja("09:30", "12:00")).toBe("9:30 a 12 h");
    expect(textoFranja(null, null)).toBe("");
  });
});

describe("recepción (CA-4.1 a 4.3)", () => {
  it("sin faltantes es Recibido y exige foto", () => {
    const r = armarRecepcion({ version: 1, fotoIds: [], faltantes: {} });
    expect(r).toEqual({ version: 1, resultado: "RECIBIDO", fotoIds: [] });
    expect(faltaParaRecibir(r)).toMatch(/foto/);
    expect(faltaParaRecibir(armarRecepcion({ version: 1, fotoIds: ["f"], faltantes: {} }))).toBeNull();
  });

  it("con faltantes por pedido, ignora los vacíos", () => {
    const r = armarRecepcion({
      version: 2,
      fotoIds: ["f"],
      faltantes: { a: { detalle: " Llegaron 2 " , devolver: true }, b: { detalle: "  " }, c: undefined },
    });
    expect(r).toEqual({
      version: 2,
      resultado: "CON_FALTANTES",
      fotoIds: ["f"],
      faltantes: [{ pedidoId: "a", detalle: "Llegaron 2", devolver: true }],
    });
  });

  it("en una compra directa el faltante es texto libre", () => {
    expect(armarRecepcion({ version: 3, fotoIds: ["f"], faltantes: {}, libre: " Llegó roto " })).toEqual({
      version: 3,
      resultado: "CON_FALTANTES",
      fotoIds: ["f"],
      faltantes: [{ detalle: "Llegó roto" }],
    });
  });

  it("quién puede recibir", () => {
    const e = { estado: "EN_TRANSITO" as const, recibe: "CONTRATISTA" as const, receptorUsuarioId: "c1", tipo: "COMPRA" as const };
    expect(puedeRecibir(e, { perfil: "ARQUITECTA", id: "a" })).toBe(true);
    expect(puedeRecibir(e, { perfil: "CONTRATISTA", id: "c1" })).toBe(true);
    // El contratista con tareas en la entrega también recibe (la API filtra cuáles ve).
    expect(puedeRecibir(e, { perfil: "CONTRATISTA", id: "c2" })).toBe(true);
    expect(puedeRecibir(e, { perfil: "CLIENTE", id: "x" })).toBe(false);
    expect(puedeRecibir({ ...e, recibe: "CLIENTE" }, { perfil: "CONTACTO", id: "x" })).toBe(true);
    expect(puedeRecibir({ ...e, recibe: "ENCARGADO", tipo: "DIRECTA" }, { perfil: "CLIENTE", id: "x" })).toBe(true);
    expect(puedeRecibir(e, { perfil: "ADMINISTRACION", id: "x" })).toBe(false);
    expect(puedeRecibir({ ...e, estado: "RECIBIDO" }, { perfil: "ARQUITECTA", id: "a" })).toBe(false);
  });
});

describe("compras (CA-3.3, CA-3.5)", () => {
  it("nunca suma ARS con USD", () => {
    expect(
      totalesPorMoneda([
        { monto: "100.10", moneda: "ARS" },
        { monto: "0.20", moneda: "ARS" },
        { monto: "5.00", moneda: "USD" },
      ]),
    ).toEqual([
      { moneda: "ARS", total: "100.30" },
      { moneda: "USD", total: "5.00" },
    ]);
  });

  it("solo pedidos aprobados de una obra", () => {
    expect(compraValida([])).toMatch(/al menos/);
    expect(compraValida([{ obraId: "o", estado: "PEDIDO" }])).toMatch(/aprobados/);
    expect(
      compraValida([
        { obraId: "o", estado: "APROBADO" },
        { obraId: "p", estado: "APROBADO" },
      ]),
    ).toMatch(/una sola obra/);
    expect(compraValida([{ obraId: "o", estado: "APROBADO" }])).toBeNull();
  });
});

describe("destinos de subida", () => {
  it("lleva el id del cliente y nunca ubicación", () => {
    const m = metadatosMateriales({
      entidad: "entrega-foto",
      entidadId: "e",
      archivoId: "id",
      nombre: "f.jpg",
      tipo: "image/jpeg",
    });
    expect(m).toEqual({ entidad: "entrega-foto", entidadId: "e", archivoId: "id", nombre: "f.jpg", tipo: "image/jpeg", filetype: "image/jpeg" });
    expect(Object.keys(m).join()).not.toMatch(/lat|lon|ubic/i);
  });

  it("la foto de recepción no admite PDF; el comprobante sí", () => {
    expect(admitidoEn("entrega-foto", "application/pdf")).toBe(false);
    expect(admitidoEn("compra-comprobante", "application/pdf")).toBe(true);
    expect(admitidoEn("compra-directa-factura", "image/png")).toBe(true);
  });
});
