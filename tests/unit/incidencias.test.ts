import { describe, expect, it } from "vitest";
import { ErrorApi, mensajeDeError } from "@/lib/api/errores";
import type { IncidenciaArquitecta, IncidenciaInterna, IncidenciaResumen, Perfil, ReclamosDeObra } from "@/lib/api/tipos";
import {
  abreIncidencias,
  abreSuspension,
  accionPrincipal,
  agruparPorObra,
  armarAsignacion,
  armarCierre,
  armarEdicion,
  armarIncidencia,
  armarReapertura,
  armarReclamo,
  armarResolucion,
  errorFotos,
  esVistaArquitecta,
  FOTOS_MAX,
  type FormularioIncidencia,
  fotosPorMomento,
  mensajeIncidencia,
  motivoSuspension,
  NOMBRE_ACCION_INCIDENCIA,
  NOMBRE_CRITICIDAD,
  NOMBRE_ESTADO_INCIDENCIA,
  NOMBRE_TIPO_INCIDENCIA,
  objetoAdicional,
  puedo,
  estadoParaCliente,
  reclamosPorObra,
  TEXTO_ACCION,
  tareaReportable,
  tareaVinculable,
  tiposParaPerfil,
  tiposParaTarea,
} from "@/lib/incidencias";
import { PERFILES_INCIDENCIAS, PERFILES_PORTAL } from "@/lib/perfiles";
import { admitidoEn, metadatosMateriales, soloImagenes } from "@/lib/subidas";
import { accionesContratista } from "@/lib/tareas";

const ID = "11111111-1111-4111-8111-111111111111";
const FOTO = "22222222-2222-4222-8222-222222222222";
const TAREA = "33333333-3333-4333-8333-333333333333";

const formulario = (c: Partial<FormularioIncidencia> = {}): FormularioIncidencia => ({
  id: ID,
  tipo: "PROBLEMA_TECNICO",
  criticidad: "MEDIA",
  descripcion: "  Se filtra agua por la losa  ",
  fotoIds: [FOTO],
  tareaId: "",
  contactoExternoIds: [],
  ...c,
});

const PUEDO_ARQ = { asignar: false, resolver: false, cerrar: false, reabrir: false, editar: true, generarAdicional: false, suspenderObra: false };

const arquitecta = (c: Partial<IncidenciaArquitecta> = {}): IncidenciaArquitecta =>
  ({
    id: ID,
    tipo: "PROBLEMA_TECNICO",
    criticidad: "MEDIA",
    descripcion: "Se filtra agua",
    estado: "ABIERTA",
    obra: { id: "o1", nombre: "Casa Pérez" },
    tarea: null,
    responsable: null,
    deCliente: false,
    abiertaPor: { id: "u1", nombre: "Ana", perfil: "ARQUITECTA" },
    contactosExternos: [],
    fotos: [],
    historial: [],
    migrada: false,
    version: 3,
    creadaEn: "2027-01-10T12:00:00.000Z",
    actualizadaEn: "2027-01-10T12:00:00.000Z",
    visibleCliente: false,
    presupuestoAdicional: null,
    puedo: PUEDO_ARQ,
    ...c,
  }) as IncidenciaArquitecta;

describe("textos (CA-1.2, plan §6.6)", () => {
  it("tipos, criticidades, estados e historial en llano", () => {
    expect(NOMBRE_TIPO_INCIDENCIA.BLOQUEO_TAREA).toBe("Bloqueo de tarea");
    expect(NOMBRE_TIPO_INCIDENCIA.SEGURIDAD_VECINOS).toBe("Seguridad / vecinos");
    expect(NOMBRE_CRITICIDAD.CRITICA).toBe("Crítica");
    expect(NOMBRE_ESTADO_INCIDENCIA.EN_GESTION).toBe("En gestión");
    expect(NOMBRE_ACCION_INCIDENCIA.MIGRAR).toMatch(/bloqueo manual/);
  });
});

describe("tipos por perfil (CA-1.1, CA-1.3, H1, H2)", () => {
  const casos: [Perfil, string[]][] = [
    ["ARQUITECTA", ["BLOQUEO_TAREA", "PROBLEMA_TECNICO", "RECLAMO_CLIENTE", "SEGURIDAD_VECINOS"]],
    ["CONTRATISTA", ["BLOQUEO_TAREA", "PROBLEMA_TECNICO", "SEGURIDAD_VECINOS"]],
    ["CLIENTE", ["RECLAMO_CLIENTE"]],
    ["CONTACTO", ["RECLAMO_CLIENTE"]],
    ["ADMINISTRACION", []],
    ["DISENADOR", []],
    ["SISTEMA", []],
  ];
  it.each(casos)("%s abre %j", (perfil, tipos) => {
    expect(tiposParaPerfil(perfil)).toEqual(tipos);
  });

  it("solo la Arquitecta y el contratista abren por incidencias; el cliente por reclamos", () => {
    expect(abreIncidencias("ARQUITECTA")).toBe(true);
    expect(abreIncidencias("CONTRATISTA")).toBe(true);
    expect(abreIncidencias("ADMINISTRACION")).toBe(false);
    expect(abreIncidencias("CLIENTE")).toBe(false);
    expect(PERFILES_INCIDENCIAS).toEqual(["ARQUITECTA", "ADMINISTRACION", "CONTRATISTA"]);
    expect(PERFILES_PORTAL).toEqual(["CLIENTE", "CONTACTO"]);
  });

  it("un bloqueo solo con la tarea En curso (CA-4.1, H5)", () => {
    expect(tiposParaTarea("CONTRATISTA", "EN_CURSO")).toEqual(["BLOQUEO_TAREA", "PROBLEMA_TECNICO", "SEGURIDAD_VECINOS"]);
    expect(tiposParaTarea("CONTRATISTA", "ACEPTADA")).toEqual(["PROBLEMA_TECNICO", "SEGURIDAD_VECINOS"]);
    expect(tiposParaTarea("ARQUITECTA", null)).not.toContain("BLOQUEO_TAREA");
  });

  it("tareas desde las que se reporta (H4) y que vincula la Arquitecta", () => {
    expect(tareaReportable("EN_CURSO")).toBe(true);
    expect(tareaReportable("BLOQUEADA")).toBe(true);
    expect(tareaReportable("ASIGNADA")).toBe(false);
    expect(tareaReportable("CANCELADA")).toBe(false);
    expect(tareaReportable("PAGADA")).toBe(false);
    expect(tareaVinculable("PLANIFICADA")).toBe(false);
    expect(tareaVinculable("CANCELADA")).toBe(false);
    expect(tareaVinculable("APROBADA")).toBe(true);
  });
});

describe("alta (CA-1.2 a CA-1.5, regla 1, H4)", () => {
  it("arma el cuerpo con la descripción recortada y sin tarea ni contactos vacíos", () => {
    expect(armarIncidencia("ARQUITECTA", formulario())).toEqual({
      cuerpo: { id: ID, tipo: "PROBLEMA_TECNICO", criticidad: "MEDIA", descripcion: "Se filtra agua por la losa", fotoIds: [FOTO] },
    });
  });

  it("fotos de 1 a 10, sin repetir", () => {
    expect(errorFotos([])).toMatch(/al menos una foto/);
    expect(errorFotos(Array.from({ length: FOTOS_MAX }, (_, i) => `f${i}`))).toBeUndefined();
    expect(errorFotos(Array.from({ length: FOTOS_MAX + 1 }, (_, i) => `f${i}`))).toMatch(/Hasta 10/);
    expect(errorFotos([FOTO, FOTO])).toMatch(/repetidas/);
    expect(armarIncidencia("ARQUITECTA", formulario({ fotoIds: [] }))).toEqual({ errores: { fotos: "Sacá al menos una foto." } });
  });

  it("tipo obligatorio y del perfil", () => {
    expect(armarIncidencia("ARQUITECTA", formulario({ tipo: "" }))).toEqual({ errores: { tipo: "Elegí el tipo de problema." } });
    expect(armarIncidencia("CONTRATISTA", formulario({ tipo: "RECLAMO_CLIENTE", tareaId: TAREA }))).toEqual({
      errores: { tipo: "No podés abrir una incidencia de ese tipo." },
    });
  });

  it("descripción obligatoria y hasta 2000", () => {
    expect(armarIncidencia("ARQUITECTA", formulario({ descripcion: "  " }))).toEqual({ errores: { descripcion: "Contá qué pasa." } });
    expect(armarIncidencia("ARQUITECTA", formulario({ descripcion: "x".repeat(2001) }))).toEqual({ errores: { descripcion: "Hasta 2000 caracteres." } });
  });

  it("la tarea: obligatoria en un bloqueo y siempre para el contratista", () => {
    expect(armarIncidencia("ARQUITECTA", formulario({ tipo: "BLOQUEO_TAREA" }))).toEqual({ errores: { tarea: "Elegí la tarea que quedó frenada." } });
    expect(armarIncidencia("CONTRATISTA", formulario())).toEqual({ errores: { tarea: "Elegí tu tarea." } });
    const r = armarIncidencia("CONTRATISTA", formulario({ tipo: "BLOQUEO_TAREA", tareaId: TAREA, criticidad: "ALTA" }));
    expect(r).toEqual({
      cuerpo: { id: ID, tipo: "BLOQUEO_TAREA", criticidad: "ALTA", descripcion: "Se filtra agua por la losa", fotoIds: [FOTO], tareaId: TAREA },
    });
  });

  it("los contactos externos solo los manda la Arquitecta (H16), sin repetir", () => {
    const conContactos = formulario({ contactoExternoIds: ["c1", "c1", "c2"], tareaId: TAREA });
    const arq = armarIncidencia("ARQUITECTA", conContactos);
    expect("cuerpo" in arq && arq.cuerpo.contactoExternoIds).toEqual(["c1", "c2"]);
    const cont = armarIncidencia("CONTRATISTA", conContactos);
    expect("cuerpo" in cont && cont.cuerpo.contactoExternoIds).toBeUndefined();
  });

  it("el reclamo del cliente no lleva tipo ni criticidad (CA-1.5)", () => {
    expect(armarReclamo({ id: ID, descripcion: " Mancha en el techo ", fotoIds: [FOTO] })).toEqual({
      cuerpo: { id: ID, descripcion: "Mancha en el techo", fotoIds: [FOTO] },
    });
    expect(armarReclamo({ id: ID, descripcion: "", fotoIds: [] })).toEqual({
      errores: { descripcion: "Contá qué pasa.", fotos: "Sacá al menos una foto." },
    });
  });
});

describe("gestión (CA-3.1 a CA-3.3, H11)", () => {
  it("asignar: responsable obligatorio, comentario opcional", () => {
    expect(armarAsignacion(2, "", "")).toEqual({ error: "Elegí quién se encarga." });
    expect(armarAsignacion(2, "r1", "  ")).toEqual({ cuerpo: { version: 2, responsableId: "r1" } });
    expect(armarAsignacion(2, "r1", " Mirá la losa ")).toEqual({ cuerpo: { version: 2, responsableId: "r1", comentario: "Mirá la losa" } });
  });

  it("resolver: comentario obligatorio y al menos una foto", () => {
    expect(armarResolucion(4, "", [])).toEqual({ errores: { comentario: "Contá cómo se resolvió.", fotos: "Sacá una foto de cómo quedó." } });
    expect(armarResolucion(4, " Sellado ", [FOTO])).toEqual({ cuerpo: { version: 4, comentario: "Sellado", fotoIds: [FOTO] } });
  });

  it("cerrar: el comentario visible necesita texto", () => {
    expect(armarCierre(5, "", true)).toEqual({ error: "Escribí el comentario que va a ver el cliente." });
    expect(armarCierre(5, "", false)).toEqual({ cuerpo: { version: 5 } });
    expect(armarCierre(5, " Listo ", true)).toEqual({ cuerpo: { version: 5, comentario: "Listo", comentarioVisible: true } });
  });

  it("reabrir: motivo obligatorio", () => {
    expect(armarReapertura(6, " ", false)).toEqual({ error: "Contá por qué se reabre." });
    expect(armarReapertura(6, " Volvió a filtrar ", true)).toEqual({ cuerpo: { version: 6, motivo: "Volvió a filtrar", comentarioVisible: true } });
  });

  it("editar: solo lo que cambió (CA-1.5, CA-6.2, H16)", () => {
    const i = arquitecta({ contactosExternos: [{ id: "c1", nombre: "Vecino", rol: null, telefono: null, email: null }] });
    expect(armarEdicion(i, { criticidad: "MEDIA", visibleCliente: false, contactoExternoIds: ["c1"] })).toBeNull();
    expect(armarEdicion(i, { criticidad: "CRITICA" })).toEqual({ cuerpo: { version: 3, criticidad: "CRITICA" } });
    expect(armarEdicion(i, { visibleCliente: true })).toEqual({ cuerpo: { version: 3, visibleCliente: true } });
    expect(armarEdicion(i, { contactoExternoIds: ["c2", "c1"] })).toEqual({ cuerpo: { version: 3, contactoExternoIds: ["c1", "c2"] } });
  });
});

describe("vistas y puedo (plan §6.6, Constitución X)", () => {
  const interna = { ...arquitecta(), puedo: { resolver: true } } as unknown as IncidenciaInterna;

  it("distingue la vista de la Arquitecta y completa el puedo del responsable", () => {
    expect(esVistaArquitecta(arquitecta())).toBe(true);
    expect(esVistaArquitecta(interna)).toBe(false);
    expect(puedo(interna)).toEqual({ ...PUEDO_ARQ, editar: false, resolver: true });
  });

  it("una acción principal según el estado", () => {
    expect(accionPrincipal({ estado: "EN_GESTION", puedo: { resolver: true } })).toBe("resolver");
    expect(accionPrincipal({ estado: "ABIERTA", puedo: { asignar: true } })).toBe("asignar");
    expect(accionPrincipal({ estado: "RESUELTA", puedo: { cerrar: true, reabrir: true } })).toBe("cerrar");
    expect(accionPrincipal({ estado: "CERRADA", puedo: { reabrir: true } })).toBe("reabrir");
    expect(accionPrincipal({ estado: "EN_GESTION", puedo: { asignar: true } })).toBe("asignar");
    expect(accionPrincipal({ estado: "EN_GESTION", puedo: {} })).toBeNull();
    expect(TEXTO_ACCION.resolver).toBe("Marcar resuelta");
  });

  it("suspender en un paso solo con ?suspender=1 y puedo.suspenderObra (H13)", () => {
    expect(abreSuspension("1", { suspenderObra: true })).toBe(true);
    expect(abreSuspension("1", { suspenderObra: false })).toBe(false);
    expect(abreSuspension(null, { suspenderObra: true })).toBe(false);
    expect(abreSuspension("1", {})).toBe(false);
  });

  it("motivo de la suspensión y objeto del adicional, recortados", () => {
    expect(motivoSuspension(" Se cae la medianera ")).toBe("Incidencia crítica: Se cae la medianera");
    expect(motivoSuspension("x".repeat(2000))).toHaveLength(1000);
    expect(objetoAdicional("Cambiar caño")).toBe("Adicional: Cambiar caño");
    const largo = objetoAdicional("y".repeat(400));
    expect(largo).toHaveLength(300);
    expect(largo.endsWith("…")).toBe(true);
  });

  it("separa las fotos de apertura y de resolución (CA-6.5)", () => {
    const r = fotosPorMomento([
      { id: "a", momento: "APERTURA" as const },
      { id: "b", momento: "RESOLUCION" as const },
      { id: "c", momento: "APERTURA" as const },
    ]);
    expect(r.apertura.map((f) => f.id)).toEqual(["a", "c"]);
    expect(r.resolucion.map((f) => f.id)).toEqual(["b"]);
  });

  it("agrupa la bandeja por obra conservando el orden", () => {
    const i = (id: string, obra: string) => ({ id, obra: { id: obra, nombre: obra } }) as IncidenciaResumen;
    const g = agruparPorObra([i("1", "A"), i("2", "B"), i("3", "A")]);
    expect(g.map((x) => [x.obra.id, x.incidencias.map((y) => y.id)])).toEqual([
      ["A", ["1", "3"]],
      ["B", ["2"]],
    ]);
  });
});

describe("errores (plan §6.7)", () => {
  const e = (codigo: string, status = 409, detail?: string) => new ErrorApi({ status, codigo, title: "x", detail } as never);

  it("los códigos nuevos tienen su mensaje global", () => {
    expect(mensajeDeError(e("INCIDENCIA_MODIFICADA"))).toMatch(/Recargá/);
    expect(mensajeDeError(e("TIPO_INCIDENCIA_NO_PERMITIDO", 422))).toBe("No podés abrir una incidencia de ese tipo.");
    expect(mensajeDeError(e("TAREA_INVALIDA", 422))).toMatch(/no es de esta obra/);
  });

  it("los reutilizados se dicen para una incidencia", () => {
    expect(mensajeIncidencia(e("FOTO_REQUERIDA", 422))).toBe("Sacá al menos una foto.");
    expect(mensajeIncidencia(e("RESPONSABLE_INVALIDO", 422))).toMatch(/contratista de la obra, Administración o la Arquitecta/);
    expect(mensajeIncidencia(e("ARCHIVO_INVALIDO", 422))).toMatch(/foto/);
    expect(mensajeIncidencia(e("INCIDENCIA_MODIFICADA"))).toMatch(/Recargá/);
  });

  it("en una transición inválida prefiere el detalle de la API", () => {
    expect(mensajeIncidencia(e("TRANSICION_INVALIDA", 409, "La tarea ya no está en curso: abrí una incidencia nueva"))).toMatch(/abrí una incidencia nueva/);
    expect(mensajeIncidencia(e("TRANSICION_INVALIDA"))).toBe(mensajeDeError(e("TRANSICION_INVALIDA")));
    expect(mensajeIncidencia(new Error("red"))).toBe(mensajeDeError(new Error("red")));
  });
});

describe("fotos por tus (plan §6.2, H3) y fin del bloqueo manual (regla 4)", () => {
  it("incidencia-foto y reclamo-foto: solo imágenes, con el id del cliente y la obra", () => {
    for (const entidad of ["incidencia-foto", "reclamo-foto"] as const) {
      expect(soloImagenes(entidad)).toBe(true);
      expect(admitidoEn(entidad, "image/jpeg")).toBe(true);
      expect(admitidoEn(entidad, "application/pdf")).toBe(false);
      expect(metadatosMateriales({ entidad, entidadId: "obra-1", archivoId: FOTO, nombre: "a.jpg", tipo: "image/jpeg" })).toEqual({
        entidad,
        entidadId: "obra-1",
        archivoId: FOTO,
        nombre: "a.jpg",
        tipo: "image/jpeg",
        filetype: "image/jpeg",
      });
    }
  });

  it("el contratista ya no bloquea a mano: reporta una incidencia", () => {
    expect(accionesContratista("EN_CURSO")).toEqual(["entregar"]);
  });
});

describe("portal del cliente (CA-6.1 a CA-6.5, H1)", () => {
  const vista = (id: string, abrir: boolean) => ({ obra: { id, nombre: id, estado: "EN_CURSO" }, puedo: { abrir }, reclamos: [] }) as ReclamosDeObra;

  it("junta los reclamos por obra y nombra la que no cargó", () => {
    const obras = [{ id: "a", nombre: "Casa A" }, { id: "b", nombre: "Casa B" }];
    const r = reclamosPorObra(obras, [
      { status: "fulfilled", value: vista("a", false) },
      { status: "rejected", reason: new ErrorApi({ status: 500 } as never) },
    ]);
    expect(r.obras.map((o) => [o.obra.id, o.puedo.abrir])).toEqual([["a", false]]);
    expect(r.error).toMatch(/Casa B/);
    expect(reclamosPorObra(obras.slice(0, 1), [{ status: "fulfilled", value: vista("a", true) }]).error).toBeNull();
  });

  it("el estado en llano con su fecha", () => {
    const f = (iso: string) => iso.slice(0, 10);
    expect(estadoParaCliente({ estado: "ABIERTA", resueltaEn: null, cerradaEn: null }, f)).toMatch(/Recibido/);
    expect(estadoParaCliente({ estado: "EN_GESTION", resueltaEn: null, cerradaEn: null }, f)).toMatch(/resolviendo/);
    expect(estadoParaCliente({ estado: "RESUELTA", resueltaEn: "2027-02-01T10:00:00Z", cerradaEn: null }, f)).toBe("Resuelto el 2027-02-01");
    expect(estadoParaCliente({ estado: "CERRADA", resueltaEn: null, cerradaEn: "2027-02-03T10:00:00Z" }, f)).toBe("Cerrado el 2027-02-03");
  });
});
