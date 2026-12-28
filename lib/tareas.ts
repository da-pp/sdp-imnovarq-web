// Spec 007: reglas de pantalla de las tareas, espejo de las del backend
// (estados.md). El backend decide; esto solo arma la pantalla.
import type { EstadoTarea } from "@/lib/api/tipos";
import type { Exif } from "@/lib/exif";

export const NOMBRE_ESTADO_TAREA: Record<EstadoTarea, string> = {
  PLANIFICADA: "Planificada",
  ASIGNADA: "Asignada",
  ACEPTADA: "Aceptada",
  RECHAZADA: "Rechazada",
  EN_CURSO: "En curso",
  BLOQUEADA: "Bloqueada",
  EN_REVISION: "En revisión",
  CON_CORRECCIONES: "Con correcciones",
  APROBADA: "Aprobada",
  PAGADA: "Pagada",
  CANCELADA: "Cancelada",
};

/**
 * Tono de cada estado, con la paleta de la marca: `pide` espera a alguien
 * (tinta llena), `marcha` está en obra (salvia), `hecha` terminó (salvia
 * suave) y `quieta` no avanza (apagada, con borde punteado).
 */
export type TonoTarea = "pide" | "marcha" | "hecha" | "quieta";

export const TONO_ESTADO_TAREA: Record<EstadoTarea, TonoTarea> = {
  PLANIFICADA: "quieta",
  ASIGNADA: "pide",
  ACEPTADA: "marcha",
  RECHAZADA: "pide",
  EN_CURSO: "marcha",
  BLOQUEADA: "pide",
  EN_REVISION: "pide",
  CON_CORRECCIONES: "marcha",
  APROBADA: "hecha",
  PAGADA: "hecha",
  CANCELADA: "quieta",
};

/** Clases de la barra del Gantt y de la etiqueta, por tono. */
export const CLASE_TONO: Record<TonoTarea, string> = {
  pide: "bg-tinta text-marfil",
  marcha: "bg-salvia text-blanco",
  hecha: "bg-salvia/40 text-tinta",
  quieta: "border border-dashed border-tinta/40 bg-transparent text-tinta/60",
};

export const claseEstado = (e: EstadoTarea) => CLASE_TONO[TONO_ESTADO_TAREA[e]];

export type AccionContratista = "aceptar" | "rechazar" | "iniciar" | "entregar";

/** Lo que el contratista puede hacer en cada estado (RF-3, RF-4, RF-5, RF-8). Sin bloqueo manual: se reporta una incidencia (015 regla 4). */
const DEL_CONTRATISTA: Partial<Record<EstadoTarea, AccionContratista[]>> = {
  ASIGNADA: ["aceptar", "rechazar"],
  ACEPTADA: ["iniciar"],
  EN_CURSO: ["entregar"],
  CON_CORRECCIONES: ["entregar"],
};

export const accionesContratista = (e: EstadoTarea): AccionContratista[] => DEL_CONTRATISTA[e] ?? [];

/** Se puede reasignar: enviada y sin aprobar (CA-9.1). */
export const reasignable = (e: EstadoTarea | string) =>
  ["ASIGNADA", "ACEPTADA", "RECHAZADA", "EN_CURSO", "BLOQUEADA", "EN_REVISION", "CON_CORRECCIONES"].includes(e);

/** Orden de "Mis tareas": arriba lo que espera su respuesta (RF-3). */
const PRIORIDAD: EstadoTarea[] = ["ASIGNADA", "CON_CORRECCIONES", "EN_CURSO", "BLOQUEADA", "ACEPTADA", "EN_REVISION"];
export const prioridad = (e: EstadoTarea) => {
  const i = PRIORIDAD.indexOf(e);
  return i === -1 ? PRIORIDAD.length : i;
};

/** Motivos por los que una tarea no se envió (CA-2.1). */
export const MOTIVO_NO_ENVIADA: Record<string, string> = {
  SIN_CONTRATISTA: "No tiene contratista previsto",
  YA_ENVIADA: "Ya estaba enviada",
  CONTRATISTA_INACTIVO: "El contratista no está activo",
  CONTRATISTA_NO_HABILITADO: "El contratista no está habilitado",
  CONFLICTO_CONTRATISTA: "El contratista tiene otra tarea en esos turnos",
};

export const motivoNoEnviada = (m: string) => MOTIVO_NO_ENVIADA[m] ?? "No se pudo enviar";

/** Ubicación del dispositivo, si el contratista la permitió. */
export type UbicacionDispositivo = {
  latitud: number;
  longitud: number;
  precisionM: number | null;
};

/**
 * Metadatos tus de una foto de evidencia (CA-5.3): el `fotoId` lo genera la
 * web; la fecha y la ubicación del EXIF ganan a las del dispositivo. La
 * ubicación es dato personal: viaja solo acá, nunca a logs.
 */
export function metadatosFoto(m: {
  tareaId: string;
  fotoId: string;
  nombre: string;
  tipo: string;
  exif: Exif | null;
  tomadaDispositivo: Date | null;
  ubicacion: UbicacionDispositivo | null;
}): Record<string, string> {
  const r: Record<string, string> = {
    entidad: "tarea",
    entidadId: m.tareaId,
    fotoId: m.fotoId,
    nombre: m.nombre,
    tipo: m.tipo,
    filetype: m.tipo,
  };
  if (m.exif?.tomadaEn) {
    r.tomadaEn = m.exif.tomadaEn;
    r.origenFecha = "EXIF";
  } else if (m.tomadaDispositivo) {
    r.tomadaEn = m.tomadaDispositivo.toISOString();
    r.origenFecha = "DISPOSITIVO";
  }
  if (m.exif?.latitud != null && m.exif.longitud != null) {
    r.latitud = String(m.exif.latitud);
    r.longitud = String(m.exif.longitud);
    r.origenUbicacion = "EXIF";
  } else if (m.ubicacion) {
    r.latitud = String(m.ubicacion.latitud);
    r.longitud = String(m.ubicacion.longitud);
    if (m.ubicacion.precisionM != null) r.precisionM = String(Math.round(m.ubicacion.precisionM));
    r.origenUbicacion = "DISPOSITIVO";
  }
  return r;
}

/** "4,5" estrellas, o "Sin calificaciones". */
export const promedioTexto = (v: string | null | undefined) =>
  v == null ? "Sin calificaciones" : Number(v).toLocaleString("es-AR", { maximumFractionDigits: 1 });
