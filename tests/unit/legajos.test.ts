import { describe, expect, it } from "vitest";
import { mensajeDeError, ErrorApi } from "@/lib/api/errores";
import type { LegajoCompleto } from "@/lib/api/tipos";
import {
  aliasValido,
  armarCambioCbu,
  avisoHabilitacion,
  cambiosDeLegajo,
  cbuValido,
  contratistasNoHabilitados,
  errorCbu,
  esLegajoCompleto,
  formDeLegajo,
  iniciales,
  motivoAliasInvalido,
  motivoCbuInvalido,
  textoDocumentoPendiente,
  textoFaltantes,
  textoHabilitacion,
  tokenConFormato,
  tokenDeUrl,
} from "@/lib/legajos";
import { armarPago, descuentosEditables, montoDelPago, sumar } from "@/lib/pagos-contratistas";
import { admitidoEn, metadatosMateriales } from "@/lib/subidas";

// Mismos casos que backend src/common/validacion/cbu.spec.ts (espejo, CA-1.1b).
describe("cbuValido", () => {
  it.each(["0170099220000067797370", "2850590940090418135201", "0110599520000001235579", "0140999801200000123456"])("acepta %s", (c) => {
    expect(cbuValido(c)).toBe(true);
    expect(motivoCbuInvalido(c)).toBeNull();
  });

  it.each([
    ["2850590840090418135201", "los dígitos verificadores no coinciden"],
    ["2850590940090418135202", "los dígitos verificadores no coinciden"],
    ["285059094009041813520", "tiene que tener 22 dígitos"],
    ["28505909400904181352011", "tiene que tener 22 dígitos"],
    ["28505909400904181352a1", "tiene que tener 22 dígitos"],
    ["", "tiene que tener 22 dígitos"],
  ])("rechaza %s: %s", (c, motivo) => {
    expect(cbuValido(c)).toBe(false);
    expect(motivoCbuInvalido(c)).toBe(motivo);
  });

  it("el error no repite el valor e ignora espacios y guiones", () => {
    expect(errorCbu("2850590940-0904181352 01")).toBeNull();
    const e = errorCbu("2850590840090418135201");
    expect(e).toBe("El CBU los dígitos verificadores no coinciden.");
    expect(e).not.toContain("2850590840090418135201");
  });
});

describe("aliasValido", () => {
  it.each(["casa.pino", "MARTILLO-ROJO", "abc123", "a.b-c.d-e.f-g.h-i.j1"])("acepta %s", (a) => {
    expect(aliasValido(a)).toBe(true);
  });

  it.each([
    ["abcde", "tiene que tener de 6 a 20 caracteres"],
    ["a".repeat(21), "tiene que tener de 6 a 20 caracteres"],
    ["casa pino", "solo puede tener letras, números, puntos y guiones"],
    ["cañón.rojo", "solo puede tener letras, números, puntos y guiones"],
  ])("rechaza %s: %s", (a, motivo) => {
    expect(motivoAliasInvalido(a)).toBe(motivo);
  });
});

describe("textos en lenguaje llano", () => {
  it("lista lo que falta", () => {
    expect(textoFaltantes([])).toBe("");
    expect(textoFaltantes(["dni"])).toBe("Falta: DNI.");
    expect(textoFaltantes(["dni", "cuentaBancaria", "ART"])).toBe("Falta: DNI, CBU o alias y ART o seguro de accidentes personales.");
  });

  it("explica la habilitación de hoy", () => {
    expect(textoHabilitacion({ habilitado: null, motivos: [] })).toBeNull();
    expect(textoHabilitacion({ habilitado: true, motivos: [] })).toBe("Habilitado para recibir tareas");
    expect(textoHabilitacion({ habilitado: false, motivos: ["LEGAJO_INCOMPLETO", "ART_VENCIDA"] })).toBe(
      "No habilitado: Legajo incompleto y ART vencida",
    );
  });

  it("documento vencido o por vencer, también de un ayudante", () => {
    expect(textoDocumentoPendiente({ tipo: "ART", vencimiento: "2027-01-10", vencido: true, ayudante: { nombre: "Juan Gómez" } })).toBe(
      "ART o accidentes personales de Juan Gómez: venció el 10/01/2027",
    );
    expect(textoDocumentoPendiente({ tipo: "SEGURO_RC", vencimiento: "2027-02-01", vencido: false, ayudante: null })).toBe(
      "Seguro de responsabilidad civil: vence el 01/02/2027",
    );
  });

  it("mensajes de los códigos nuevos", () => {
    for (const codigo of [
      "LEGAJO_MODIFICADO",
      "AYUDANTE_MODIFICADO",
      "CAMBIO_CBU_PENDIENTE",
      "TAREAS_DE_OTRO_CONTRATISTA",
      "DESCUENTO_INVALIDO",
      "COMPROBANTE_REQUERIDO",
      "CONTRATISTA_NO_HABILITADO",
    ])
      expect(mensajeDeError(new ErrorApi({ status: 409, codigo, detail: "x" }))).not.toBe("x");
  });
});

const legajo = (cambios: Partial<LegajoCompleto> = {}): LegajoCompleto => ({
  id: "l1",
  version: 3,
  usuario: { id: "u1", nombre: "Ana", apellido: "Paz", email: "a@x", telefono: "1144445555", perfil: "CONTRATISTA", estado: "ACTIVA" },
  tieneFoto: true,
  nombreFantasia: null,
  condicionIva: "MONOTRIBUTO",
  banco: "Nación",
  gremios: [{ id: "g1", nombre: "Pintura" }],
  zona: "Norte",
  cantidadAyudantes: 1,
  faltantes: [],
  habilitado: true,
  motivos: [],
  historial: null,
  dni: "30111222",
  fechaNacimiento: "1990-05-01",
  cuit: "20301112223",
  cbu: "2850590940090418135201",
  alias: null,
  documentos: [],
  ayudantes: [],
  cambioCbuPendiente: null,
  ...cambios,
});

describe("edición del legajo (Administración)", () => {
  it("distingue el legajo completo del de la Arquitecta por las claves", () => {
    expect(esLegajoCompleto(legajo())).toBe(true);
    const sinSensibles: Record<string, unknown> = { ...legajo(), calificacion: null };
    for (const k of ["dni", "fechaNacimiento", "cuit", "cbu", "alias", "cambioCbuPendiente"]) delete sinSensibles[k];
    expect(esLegajoCompleto(sinSensibles as never)).toBe(false);
  });

  it("manda solo lo que cambió, con la versión; vacío borra", () => {
    const l = legajo();
    const f = { ...formDeLegajo(l), nombreFantasia: "Pinturas Ana", banco: "  ", gremioIds: ["g2", "g1"] };
    expect(cambiosDeLegajo(l, f)).toEqual({
      cuerpo: { version: 3, nombreFantasia: "Pinturas Ana", banco: null, gremioIds: ["g1", "g2"] },
      cambiaAlgo: true,
    });
    expect(cambiosDeLegajo(l, formDeLegajo(l))).toEqual({ cuerpo: { version: 3 }, cambiaAlgo: false });
  });

  it("limpia el CBU y lo valida sin repetirlo", () => {
    const l = legajo({ cbu: null });
    expect(cambiosDeLegajo(l, { ...formDeLegajo(l), cbu: "0170099-2200000677 97370" })).toMatchObject({
      cuerpo: { cbu: "0170099220000067797370" },
    });
    expect(cambiosDeLegajo(l, { ...formDeLegajo(l), cbu: "123" })).toEqual({ errores: { cbu: "El CBU tiene que tener 22 dígitos." } });
    expect(cambiosDeLegajo(l, { ...formDeLegajo(l), alias: "abc" })).toEqual({
      errores: { alias: "El alias tiene que tener de 6 a 20 caracteres." },
    });
  });

  it("a un diseñador no le manda gremios, zona ni ayudantes (CA-1.4)", () => {
    const l = legajo({ usuario: { ...legajo().usuario, perfil: "DISENADOR" }, gremios: [], zona: null, cantidadAyudantes: null });
    const r = cambiosDeLegajo(l, { ...formDeLegajo(l), zona: "Sur", cantidadAyudantes: "2", gremioIds: ["g1"] });
    expect(r).toEqual({ cuerpo: { version: 3 }, cambiaAlgo: false });
  });

  it("cantidad de ayudantes entera de 0 a 100", () => {
    const l = legajo();
    expect(cambiosDeLegajo(l, { ...formDeLegajo(l), cantidadAyudantes: "2,5" })).toHaveProperty("errores.cantidadAyudantes");
    expect(cambiosDeLegajo(l, { ...formDeLegajo(l), cantidadAyudantes: "0" })).toMatchObject({ cuerpo: { cantidadAyudantes: 0 } });
  });
});

describe("pedido de cambio de CBU (CA-4.2)", () => {
  it("exige CBU o alias y los valida", () => {
    expect(armarCambioCbu({ id: "c1", cbu: " ", alias: "" })).toHaveProperty("errores.general");
    expect(armarCambioCbu({ id: "c1", cbu: "2850590840090418135201", alias: "" })).toEqual({
      errores: { cbu: "El CBU los dígitos verificadores no coinciden." },
    });
    expect(armarCambioCbu({ id: "c1", cbu: "", alias: " casa.pino " })).toEqual({ cuerpo: { id: "c1", alias: "casa.pino" } });
  });
});

describe("credencial", () => {
  it("saca el token de la URL del QR", () => {
    expect(tokenDeUrl("https://app.innovarq.com/c/AbCdEfGhIjKlMnOpQrStUv")).toBe("AbCdEfGhIjKlMnOpQrStUv");
    expect(tokenDeUrl(undefined)).toBeNull();
    expect(tokenConFormato("AbCdEfGhIjKlMnOpQrSt_-")).toBe(true);
    expect(tokenConFormato("corto")).toBe(false);
    expect(iniciales("Ana María Paz")).toBe("AM");
  });
});

describe("subidas de la 010", () => {
  it("la foto es solo imagen; documentos y comprobantes admiten PDF", () => {
    expect(admitidoEn("legajo-foto", "application/pdf")).toBe(false);
    expect(admitidoEn("legajo-foto", "image/png")).toBe(true);
    expect(admitidoEn("legajo-documento", "application/pdf")).toBe(true);
    expect(admitidoEn("pago-contratista-comprobante", "application/pdf")).toBe(true);
    expect(metadatosMateriales({ entidad: "legajo-documento", entidadId: "l1", archivoId: "a1", nombre: "art.pdf", tipo: "application/pdf" })).toEqual({
      entidad: "legajo-documento",
      entidadId: "l1",
      archivoId: "a1",
      nombre: "art.pdf",
      tipo: "application/pdf",
      filetype: "application/pdf",
    });
  });
});

describe("pago a contratista (RF-8, RF-9)", () => {
  const base = {
    id: "p1",
    contratistaId: "c1",
    tareas: [
      { tareaId: "t1", monto: "100000.10" },
      { tareaId: "t2", monto: "50000.20" },
    ],
    anticipos: [{ id: "a1", saldo: "30000.00" }],
    medio: "TRANSFERENCIA" as const,
    fecha: "2027-01-10",
    hoy: "2027-01-10",
    comprobanteId: "f1",
  };

  it("suma en centavos y resta los descuentos", () => {
    expect(sumar(["0.10", "0.20"])).toBe("0.30");
    expect(montoDelPago("150000.30", ["30000.00"])).toBe("120000.30");
    expect(descuentosEditables({ descuentos: [{ anticipoId: "a1", monto: "30000.00", saldo: "30000.00" }] })).toEqual({ a1: "30000,00" });
  });

  it("arma el pedido con los descuentos que no son cero", () => {
    const r = armarPago({ ...base, descuentos: { a1: "20.000,50" } });
    expect(r).toEqual({
      cuerpo: {
        id: "p1",
        contratistaId: "c1",
        tareaIds: ["t1", "t2"],
        descuentos: [{ anticipoId: "a1", monto: "20000.50" }],
        medio: "TRANSFERENCIA",
        fecha: "2027-01-10",
        comprobanteId: "f1",
      },
      total: "150000.30",
      descontado: "20000.50",
      monto: "129999.80",
    });
    expect(armarPago({ ...base, descuentos: { a1: "0" } })).toMatchObject({ cuerpo: { descuentos: [] }, monto: "150000.30" });
  });

  it("no supera el saldo del anticipo ni el total", () => {
    expect(armarPago({ ...base, descuentos: { a1: "30000,01" } })).toEqual({
      errores: { porAnticipo: { a1: "Supera lo que queda del anticipo." } },
    });
    const chico = { ...base, tareas: [{ tareaId: "t1", monto: "100.00" }] };
    expect(armarPago({ ...chico, descuentos: { a1: "200" } })).toHaveProperty("errores.descuentos");
  });

  it("con monto 0 no exige comprobante (H21); con monto sí (CA-8.2)", () => {
    const cubierto = { ...base, tareas: [{ tareaId: "t1", monto: "30000.00" }], comprobanteId: null };
    expect(armarPago({ ...cubierto, descuentos: { a1: "30000" } })).toMatchObject({ monto: "0.00" });
    expect(armarPago({ ...cubierto, descuentos: {} })).toHaveProperty("errores.comprobante");
  });

  it("pide tareas y una fecha que no sea futura", () => {
    expect(armarPago({ ...base, tareas: [], descuentos: {} })).toHaveProperty("errores.tareas");
    expect(armarPago({ ...base, fecha: "2027-01-11", descuentos: {} })).toHaveProperty("errores.fecha");
  });
});

describe("aviso de habilitación (CA-1.5)", () => {
  it("el motivo en lenguaje llano; nada si está habilitado o no hay contratista", () => {
    expect(avisoHabilitacion({ habilitado: false, motivo: "LEGAJO_INCOMPLETO" })).toBe("Legajo incompleto");
    expect(avisoHabilitacion({ habilitado: false, motivo: "ART_VENCIDA" })).toBe("ART vencida");
    expect(avisoHabilitacion({ habilitado: false, motivo: null })).toBe("No habilitado");
    expect(avisoHabilitacion({ habilitado: true, motivo: null })).toBeNull();
    expect(avisoHabilitacion(null)).toBeNull();
  });
  it("los contratistas no habilitados del Gantt, una vez cada uno", () => {
    const juan = { id: "j", nombre: "Juan", habilitado: false, motivo: "SEGURO_VENCIDO" as const };
    const ana = { id: "a", nombre: "Ana", habilitado: true, motivo: null };
    expect(contratistasNoHabilitados([{ contratista: juan }, { contratista: ana }, { contratista: juan }, { contratista: null }])).toEqual([
      { id: "j", nombre: "Juan", aviso: "Seguro de responsabilidad civil vencido" },
    ]);
  });
});
