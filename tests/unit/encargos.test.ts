import { describe, expect, it } from "vitest";
import { ErrorApi, mensajeDeError } from "@/lib/api/errores";
import type { CuotaEncargo, DocumentoEncargo, EncargoSegunRol, EncargosDeObra, ProveedorEstudio } from "@/lib/api/tipos";
import {
  alternarTarea,
  armarAnulacionPago,
  armarDocumento,
  armarPagoProveedor,
  armarPlazo,
  armarRecepcion,
  armarReprogramacion,
  documentosConVersiones,
  encargosPorObra,
  esVistaCliente,
  esVistaDisenador,
  esVistaEstudio,
  hitosParaMarcar,
  margenNegativo,
  montoDe,
  montosPorMoneda,
  NOMBRE_ESTADO_ENCARGO,
  plazoDeVariables,
  saldoCubierto,
  tareasManuales,
  textoEntrega,
  textoPlazo,
} from "@/lib/encargos";
import { PERFILES_ENCARGOS, PERFILES_PROVEEDORES } from "@/lib/perfiles";
import {
  accionesProveedor,
  armarCambioEstado,
  armarEdicionProveedor,
  armarProveedor,
  cuitParaMostrar,
  cuitValido,
  errorCuit,
  filtrarProveedores,
  formularioDeProveedor,
  formularioVacio,
  normalizarCuit,
  proveedoresElegibles,
} from "@/lib/proveedores";
import { admitidoEn, metadatosMateriales, soloImagenes } from "@/lib/subidas";

const ID = "0190a0b0-0000-7000-8000-000000000001";
const ARCHIVO = "0190a0b0-0000-7000-8000-000000000002";
const HOY = "2026-12-28";

const proveedor = (cambios: Partial<ProveedorEstudio> = {}): ProveedorEstudio => ({
  id: ID,
  nombre: "Muebles Sur",
  cuit: "20123456786",
  telefono: null,
  email: "ventas@sur.com",
  contactoExterno: null,
  notas: null,
  estado: "ACTIVO",
  enUso: false,
  version: 3,
  ...cambios,
});

describe("CUIT (H14, Constitución VII)", () => {
  it("normaliza guiones, puntos y espacios a 11 dígitos", () => {
    expect(normalizarCuit("20-12345678-6")).toBe("20123456786");
    expect(normalizarCuit(" 20.12345678.6 ")).toBe("20123456786");
    expect(normalizarCuit("2012345678")).toBeNull();
    expect(normalizarCuit("20-1234567A-6")).toBeNull();
  });
  it("valida el dígito verificador módulo 11", () => {
    expect(cuitValido("20123456786")).toBe(true);
    expect(cuitValido("20123456787")).toBe(false);
    // Resto 10: ningún dígito verificador es válido.
    expect(cuitValido("20000000010")).toBe(false);
  });
  it("da el mensaje del campo y acepta vacío (es opcional)", () => {
    expect(errorCuit("")).toBeUndefined();
    expect(errorCuit("20-12345678-6")).toBeUndefined();
    expect(errorCuit("123")).toBe("El CUIT tiene 11 números, con o sin guiones.");
    expect(errorCuit("20-12345678-7")).toBe("Revisá el CUIT: el último número no coincide.");
  });
  it("lo muestra con guiones", () => {
    expect(cuitParaMostrar("20123456786")).toBe("20-12345678-6");
    expect(cuitParaMostrar(null)).toBe("—");
  });
});

describe("proveedores (RF-6)", () => {
  it("borra solo si nunca se usó; si no, inactiva (CA-6.2)", () => {
    expect(accionesProveedor({ estado: "ACTIVO", enUso: false })).toEqual({ borrar: true, inactivar: true, activar: false });
    expect(accionesProveedor({ estado: "INACTIVO", enUso: true })).toEqual({ borrar: false, inactivar: false, activar: true });
  });
  it("en el presupuesto se eligen solo los activos, por nombre", () => {
    const lista = [proveedor({ nombre: "Zeta" }), proveedor({ nombre: "Alfa" }), proveedor({ nombre: "Beta", estado: "INACTIVO" })];
    expect(proveedoresElegibles(lista).map((p) => p.nombre)).toEqual(["Alfa", "Zeta"]);
  });
  it("filtra por estado y por nombre, email o CUIT", () => {
    const lista = [proveedor(), proveedor({ nombre: "Vidrios Norte", cuit: null, email: null, estado: "INACTIVO" })];
    expect(filtrarProveedores(lista, "", "TODOS")).toHaveLength(2);
    expect(filtrarProveedores(lista, "", "INACTIVO").map((p) => p.nombre)).toEqual(["Vidrios Norte"]);
    expect(filtrarProveedores(lista, "vidr", "TODOS").map((p) => p.nombre)).toEqual(["Vidrios Norte"]);
    expect(filtrarProveedores(lista, "20-1234", "TODOS").map((p) => p.nombre)).toEqual(["Muebles Sur"]);
    expect(filtrarProveedores(lista, "sur.com", "TODOS").map((p) => p.nombre)).toEqual(["Muebles Sur"]);
  });
  it("arma el alta con el CUIT normalizado y los vacíos en null", () => {
    expect(armarProveedor(ID, { ...formularioVacio(), nombre: " Muebles Sur ", cuit: "20-12345678-6" })).toEqual({
      cuerpo: { id: ID, nombre: "Muebles Sur", cuit: "20123456786", telefono: null, email: null, notas: null },
    });
  });
  it("valida nombre, CUIT y email antes de mandar", () => {
    expect(armarProveedor(ID, { ...formularioVacio(), cuit: "20-12345678-7", email: "sin-arroba" })).toEqual({
      errores: {
        nombre: "Escribí el nombre del proveedor.",
        cuit: "Revisá el CUIT: el último número no coincide.",
        email: "Revisá el email.",
      },
    });
  });
  it("la edición manda solo lo que cambió, con versión", () => {
    const p = proveedor();
    expect(armarEdicionProveedor(p, formularioDeProveedor(p))).toEqual({ cuerpo: { version: 3 } });
    expect(armarEdicionProveedor(p, { ...formularioDeProveedor(p), cuit: "", telefono: "11 5555-0000" })).toEqual({
      cuerpo: { version: 3, cuit: null, telefono: "11 5555-0000" },
    });
  });
  it("inactiva o activa con versión", () => {
    expect(armarCambioEstado({ version: 3, estado: "ACTIVO" })).toEqual({ version: 3, estado: "INACTIVO" });
    expect(armarCambioEstado({ version: 4, estado: "INACTIVO" })).toEqual({ version: 4, estado: "ACTIVO" });
  });
});

describe("entrega en lenguaje llano (CA-2.2, CA-3.2, H3)", () => {
  it("cuenta cuándo llega, con la franja si hay", () => {
    expect(textoEntrega({ estado: "EN_FABRICACION", entrega: { fecha: "2027-03-15" } })).toBe("Llega el 15/3");
    expect(textoEntrega({ estado: "EN_FABRICACION", entrega: { fecha: "2027-03-15", desde: "09:00", hasta: "12:00" } })).toBe(
      "Llega el 15/3 (de 09:00 a 12:00)",
    );
  });
  it("sin plazo ni programación queda a confirmar", () => {
    expect(textoEntrega({ estado: "EN_FABRICACION", entrega: { fecha: null } })).toBe("Fecha de entrega a confirmar");
  });
  it("entregado usa el día de recepción", () => {
    expect(textoEntrega({ estado: "ENTREGADO", entrega: { fecha: "2027-03-15", entregadoDia: "2027-03-14" } })).toBe("Entregado el 14/3");
    expect(textoEntrega({ estado: "ENTREGADO", entrega: { fecha: "2027-03-15" } })).toBe("Entregado el 15/3");
  });
  it("nombra los estados", () => {
    expect(NOMBRE_ESTADO_ENCARGO.EN_FABRICACION).toBe("En fabricación");
  });
});

describe("plazo (regla 4, H3)", () => {
  it("lo cuenta en llano", () => {
    expect(textoPlazo({ dias: 45, fecha: null })).toBe("A 45 días corridos del anticipo");
    expect(textoPlazo({ dias: 1, fecha: null })).toBe("A 1 día corrido del anticipo");
    expect(textoPlazo({ dias: null, fecha: "2027-03-15" })).toBe("Fijo: 15/03/2027");
    expect(textoPlazo({ dias: null, fecha: null })).toBe("Sin plazo");
  });
  it("lee el plazo de las variables del presupuesto", () => {
    expect(plazoDeVariables({ dias_entrega: 45, meses_garantia: 12 })).toEqual({ tipo: "DIAS", fecha: "", dias: "45" });
    expect(plazoDeVariables({ fecha_entrega: "2027-03-15", dias_entrega: null })).toEqual({ tipo: "FIJO", fecha: "2027-03-15", dias: "" });
    expect(plazoDeVariables({})).toEqual({ tipo: "NINGUNO", fecha: "", dias: "" });
  });
  it("manda uno de los dos y el otro en null, nunca los dos", () => {
    expect(armarPlazo({ tipo: "DIAS", fecha: "2027-03-15", dias: "30" }, HOY)).toEqual({ variables: { dias_entrega: 30, fecha_entrega: null } });
    expect(armarPlazo({ tipo: "FIJO", fecha: "2027-03-15", dias: "30" }, HOY)).toEqual({ variables: { dias_entrega: null, fecha_entrega: "2027-03-15" } });
    expect(armarPlazo({ tipo: "NINGUNO", fecha: "", dias: "" }, HOY)).toEqual({ variables: { dias_entrega: null, fecha_entrega: null } });
  });
  it("rechaza una fecha fija pasada y días fuera de rango", () => {
    expect(armarPlazo({ tipo: "FIJO", fecha: "2026-12-27", dias: "" }, HOY)).toEqual({ error: "La fecha de entrega no puede ser pasada." });
    expect(armarPlazo({ tipo: "FIJO", fecha: HOY, dias: "" }, HOY)).toEqual({ variables: { dias_entrega: null, fecha_entrega: HOY } });
    expect(armarPlazo({ tipo: "DIAS", fecha: "", dias: "0" }, HOY)).toEqual({ error: "Escribí los días corridos, de 1 a 3650." });
    expect(armarPlazo({ tipo: "DIAS", fecha: "", dias: "3651" }, HOY)).toEqual({ error: "Escribí los días corridos, de 1 a 3650." });
    expect(armarPlazo({ tipo: "DIAS", fecha: "", dias: "1,5" }, HOY)).toEqual({ error: "Escribí los días corridos, de 1 a 3650." });
  });
});

describe("montos por moneda (regla 2, CA-2.3, CA-5.2)", () => {
  it("muestra cada moneda sin convertir, ordenadas", () => {
    expect(
      montosPorMoneda([
        { moneda: "USD", monto: "1000.00" },
        { moneda: "ARS", monto: "500.50" },
      ]),
    ).toBe("$ 500,50 · US$ 1.000,00");
    expect(montosPorMoneda([], "USD")).toBe("US$ 0,00");
  });
  it("toma el monto de una moneda o cero", () => {
    expect(montoDe([{ moneda: "USD", monto: "0.30" }], "USD")).toBe("0.30");
    expect(montoDe([{ moneda: "USD", monto: "0.30" }], "ARS")).toBe("0.00");
  });
  it("sabe si el saldo está cubierto y si el margen es negativo", () => {
    expect(saldoCubierto([{ moneda: "USD", monto: "0.00" }])).toBe(true);
    expect(saldoCubierto([{ moneda: "USD", monto: "0.01" }])).toBe(false);
    expect(margenNegativo("-10.00")).toBe(true);
    expect(margenNegativo("0.00")).toBe(false);
  });
});

describe("proyecciones por rol (plan §6.8)", () => {
  const base = { id: ID, titulo: "Cocina", estado: "EN_FABRICACION" as const, fechaEstimada: null, partidas: [], documentos: [] };
  const disenador = { ...base, entrega: { fecha: null } } as EncargoSegunRol;
  const cliente = { ...base, moneda: "USD", entrega: { fecha: null, entregado: false }, cuotas: [], pagado: [], saldo: [] } as unknown as EncargoSegunRol;
  const estudio = { ...cliente, puedo: {} } as unknown as EncargoSegunRol;
  it("distingue la vista del estudio, del cliente y del Diseñador", () => {
    expect([esVistaEstudio(estudio), esVistaCliente(estudio), esVistaDisenador(estudio)]).toEqual([true, false, false]);
    expect([esVistaEstudio(cliente), esVistaCliente(cliente), esVistaDisenador(cliente)]).toEqual([false, true, false]);
    expect([esVistaEstudio(disenador), esVistaCliente(disenador), esVistaDisenador(disenador)]).toEqual([false, false, true]);
  });

  describe("mis encargos por obra (T019, R8)", () => {
    const obra = (id: string, nombre: string) => ({ id, nombre, estado: "EN_CURSO" });
    const vista = (o: ReturnType<typeof obra>, encargos: EncargoSegunRol[]) =>
      ({ status: "fulfilled", value: { obra: o, encargos } }) as PromiseSettledResult<EncargosDeObra>;
    const casa = obra("o1", "Casa Pérez");
    const depto = obra("o2", "Depto Belgrano");
    const local = obra("o3", "Local Palermo");

    it("junta las obras con encargos del cliente y deja afuera las vacías", () => {
      const r = encargosPorObra([casa, depto], [vista(casa, [cliente, disenador]), vista(depto, [])]);
      expect(r.obras).toEqual([{ obra: casa, encargos: [cliente] }]);
      expect(r.error).toBeNull();
    });

    it("una obra que falla no se calla: el resto se muestra y el error nombra la obra", () => {
      const r = encargosPorObra(
        [casa, depto, local],
        [vista(casa, [cliente]), { status: "rejected", reason: new Error("red") }, { status: "rejected", reason: new Error("red") }],
      );
      expect(r.obras.map((x) => x.obra.id)).toEqual(["o1"]);
      expect(r.error).toContain("Depto Belgrano");
      expect(r.error).toContain("Local Palermo");
      expect(r.error).toContain(mensajeDeError(new Error("red")));
    });
  });
});

describe("hitos e instalación (CA-3.1, CA-3.2, H5)", () => {
  const cuota = (c: Partial<CuotaEncargo>): CuotaEncargo => ({
    id: ID,
    numero: 2,
    concepto: "Fin de fabricación",
    monto: "300.00",
    moneda: "USD",
    estado: "PROGRAMADA",
    disparadorTipo: "HITO_EVENTO",
    disparador: "Fin de fabricación",
    hito: "fin de fabricación",
    fechaPrevista: null,
    version: 0,
    puedoMarcarHito: true,
    ...c,
  });
  it("ofrece marcar solo los hitos de evento programados que `puedo` permite", () => {
    const lista = [cuota({}), cuota({ puedoMarcarHito: false }), cuota({ estado: "HABILITADA" }), cuota({ disparadorTipo: "AL_ACEPTAR" })];
    expect(hitosParaMarcar(lista)).toHaveLength(1);
  });
  it("edita solo las tareas vinculadas a mano", () => {
    const inst = [
      { tareaId: "a", titulo: "A", inicio: null, fin: null, origen: "PARTIDA" as const },
      { tareaId: "b", titulo: "B", inicio: null, fin: null, origen: "MANUAL" as const },
    ];
    expect(tareasManuales(inst)).toEqual(["b"]);
    expect(alternarTarea(["b"], "c")).toEqual(["b", "c"]);
    expect(alternarTarea(["b", "c"], "b")).toEqual(["c"]);
  });
});

describe("entrega, recepción y pagos al proveedor (CA-3.4, CA-5.1, H6, H9)", () => {
  it("reprograma con motivo y franja completa o vacía", () => {
    expect(armarReprogramacion(2, { fecha: "2027-03-20", desde: "", hasta: "", motivo: " Atraso del taller " })).toEqual({
      cuerpo: { version: 2, fecha: "2027-03-20", motivo: "Atraso del taller" },
    });
    expect(armarReprogramacion(2, { fecha: "2027-03-20", desde: "09:00", hasta: "12:00", motivo: "Llega a la mañana" })).toEqual({
      cuerpo: { version: 2, fecha: "2027-03-20", desde: "09:00", hasta: "12:00", motivo: "Llega a la mañana" },
    });
    expect(armarReprogramacion(2, { fecha: "", desde: "09:00", hasta: "", motivo: "" })).toEqual({
      errores: { fecha: "Elegí la fecha de entrega.", hasta: "Completá hasta qué hora.", motivo: "Contá por qué cambia la entrega." },
    });
    expect(armarReprogramacion(2, { fecha: "2027-03-20", desde: "12:00", hasta: "09:00", motivo: "x" })).toEqual({
      errores: { hasta: "Tiene que ser después de «desde»." },
    });
  });
  it("recibe hoy o antes", () => {
    expect(armarRecepcion(1, HOY, HOY)).toEqual({ cuerpo: { version: 1, fecha: HOY } });
    expect(armarRecepcion(1, "2026-12-29", HOY)).toEqual({ error: "La fecha no puede ser futura." });
  });
  it("arma el pago al proveedor con comprobante y moneda libre", () => {
    expect(
      armarPagoProveedor({ id: ID, monto: "1.500,5", moneda: "ARS", fecha: HOY, medio: "TRANSFERENCIA", comprobanteId: ARCHIVO, notas: "", hoy: HOY }),
    ).toEqual({ cuerpo: { id: ID, monto: "1500.50", moneda: "ARS", fecha: HOY, medio: "TRANSFERENCIA", comprobanteId: ARCHIVO } });
    expect(
      armarPagoProveedor({ id: ID, monto: "0", moneda: "USD", fecha: "2026-12-29", medio: "EFECTIVO", comprobanteId: null, notas: "", hoy: HOY }),
    ).toEqual({
      errores: { monto: "Tiene que ser mayor a cero.", fecha: "La fecha no puede ser futura.", comprobante: "Subí el comprobante del pago." },
    });
  });
  it("anula con motivo", () => {
    expect(armarAnulacionPago(0, " Duplicado ")).toEqual({ cuerpo: { version: 0, motivo: "Duplicado" } });
    expect(armarAnulacionPago(0, "  ")).toEqual({ error: "Contá por qué se anula el pago." });
  });
});

describe("documentos con versiones (CA-4.1, H11)", () => {
  const doc = (id: string, c: Partial<DocumentoEncargo> = {}): DocumentoEncargo => ({
    id,
    tipo: "PLANO",
    titulo: `Plano ${id}`,
    archivo: { id: `a-${id}`, nombre: `${id}.pdf`, mime: "application/pdf" },
    subidoEn: "2026-12-28T12:00:00Z",
    reemplazado: false,
    reemplazaId: null,
    ...c,
  });
  it("muestra los vigentes con sus versiones anteriores", () => {
    const lista = [doc("v1", { reemplazado: true }), doc("v2", { reemplazado: true, reemplazaId: "v1" }), doc("v3", { reemplazaId: "v2" }), doc("e1", { tipo: "ESPECIFICACION" })];
    const r = documentosConVersiones(lista);
    expect(r.map((d) => [d.id, d.anteriores.map((a) => a.id)])).toEqual([
      ["v3", ["v2", "v1"]],
      ["e1", []],
    ]);
  });
  it("arma el alta con título y archivo, y el reemplazo si hay", () => {
    expect(armarDocumento({ id: ID, tipo: "PLANO", titulo: " Planta ", archivoId: ARCHIVO, reemplazaId: "v1" })).toEqual({
      cuerpo: { id: ID, tipo: "PLANO", titulo: "Planta", archivoId: ARCHIVO, reemplazaId: "v1" },
    });
    expect(armarDocumento({ id: ID, tipo: "ESPECIFICACION", titulo: "", archivoId: null })).toEqual({
      errores: { titulo: 'Escribí un título, por ejemplo "Planta de la cocina".', archivo: "Subí el archivo (imagen o PDF)." },
    });
  });
});

describe("destinos tus, errores y perfiles de la 014", () => {
  it("los tres destinos admiten imagen o PDF", () => {
    for (const entidad of ["partida-plano", "encargo-documento", "encargo-pago-proveedor"] as const) {
      expect(soloImagenes(entidad)).toBe(false);
      expect(admitidoEn(entidad, "application/pdf")).toBe(true);
      expect(admitidoEn(entidad, "image/jpeg")).toBe(true);
      expect(admitidoEn(entidad, "text/plain")).toBe(false);
    }
    expect(metadatosMateriales({ entidad: "partida-plano", entidadId: ID, archivoId: ARCHIVO, nombre: "p.pdf", tipo: "application/pdf" })).toMatchObject({
      entidad: "partida-plano",
      entidadId: ID,
      archivoId: ARCHIVO,
    });
  });
  it("traduce los códigos de error nuevos", () => {
    const e = (codigo: string, status = 409) => new ErrorApi({ status, codigo, title: "x" } as never);
    expect(mensajeDeError(e("PROVEEDOR_EN_USO"))).toBe("Ya se usó en un encargo: inactivalo.");
    expect(mensajeDeError(e("PROVEEDOR_DUPLICADO"))).toBe("Ya hay un proveedor con ese CUIT.");
    expect(mensajeDeError(e("PROVEEDOR_INACTIVO", 422))).toMatch(/inactivo/);
    expect(mensajeDeError(e("ENCARGO_SIN_PROVEEDOR"))).toMatch(/proveedor/);
    expect(mensajeDeError(e("INSTALACION_EN_OTRO_ENCARGO"))).toMatch(/otro encargo/);
    expect(mensajeDeError(e("ENCARGO_MODIFICADO"))).toMatch(/Recargá/);
  });
  it("proveedores para la Arquitecta y Administración; encargos además para el Diseñador", () => {
    expect(PERFILES_PROVEEDORES).toEqual(["ARQUITECTA", "ADMINISTRACION"]);
    expect(PERFILES_ENCARGOS).toEqual(["ARQUITECTA", "ADMINISTRACION", "DISENADOR"]);
  });
});
