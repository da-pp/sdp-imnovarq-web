// Spec 015: incidencias y reclamos (RF-1 a RF-6). Textos de tipo, criticidad,
// estado e historial; tipos que abre cada perfil (CA-1.3); armado y validación
// de los pedidos (fotos de 1 a 10, comentario al resolver, motivo al reabrir);
// la acción principal según `puedo` y los mensajes de error en el contexto de
// una incidencia. Es una vista previa: la API vuelve a validar y decide `puedo`.
import type {
  AccionIncidencia,
  AltaIncidencia,
  AltaReclamo,
  AsignacionIncidencia,
  CierreIncidencia,
  CriticidadIncidencia,
  EdicionIncidencia,
  EstadoIncidencia,
  EstadoTarea,
  FotoIncidencia,
  IncidenciaArquitecta,
  IncidenciaResumen,
  IncidenciaSegunRol,
  Perfil,
  PuedoIncidencia,
  ReaperturaIncidencia,
  ReclamoCliente,
  ReclamosDeObra,
  ResolucionIncidencia,
  TipoIncidencia,
} from "@/lib/api/tipos";
import { ErrorApi, mensajeDeError } from "@/lib/api/errores";

// ─── Textos ──────────────────────────────────────────────────────────────────

export const NOMBRE_TIPO_INCIDENCIA: Record<TipoIncidencia, string> = {
  BLOQUEO_TAREA: "Bloqueo de tarea",
  PROBLEMA_TECNICO: "Problema técnico",
  RECLAMO_CLIENTE: "Reclamo del cliente",
  SEGURIDAD_VECINOS: "Seguridad / vecinos",
};

export const NOMBRE_CRITICIDAD: Record<CriticidadIncidencia, string> = {
  BAJA: "Baja",
  MEDIA: "Media",
  ALTA: "Alta",
  CRITICA: "Crítica",
};

export const NOMBRE_ESTADO_INCIDENCIA: Record<EstadoIncidencia, string> = {
  ABIERTA: "Abierta",
  EN_GESTION: "En gestión",
  RESUELTA: "Resuelta",
  CERRADA: "Cerrada",
};

export const NOMBRE_ACCION_INCIDENCIA: Record<AccionIncidencia, string> = {
  ABRIR: "Abierta",
  ASIGNAR: "Asignada",
  RESOLVER: "Resuelta",
  CERRAR: "Cerrada",
  REABRIR: "Reabierta",
  EDITAR: "Editada",
  MIGRAR: "Convertida del bloqueo manual",
};

/** En el orden de los selectores (la criticidad, de menor a mayor). */
export const TIPOS_INCIDENCIA: readonly TipoIncidencia[] = ["BLOQUEO_TAREA", "PROBLEMA_TECNICO", "RECLAMO_CLIENTE", "SEGURIDAD_VECINOS"];
export const CRITICIDADES: readonly CriticidadIncidencia[] = ["BAJA", "MEDIA", "ALTA", "CRITICA"];
export const ESTADOS_INCIDENCIA: readonly EstadoIncidencia[] = ["ABIERTA", "EN_GESTION", "RESUELTA", "CERRADA"];

/** Clases de la etiqueta de criticidad: la Crítica y la Alta resaltan. */
export function claseCriticidad(c: CriticidadIncidencia): string {
  if (c === "CRITICA") return "bg-tinta text-marfil";
  if (c === "ALTA") return "border border-tinta text-tinta";
  return "border border-tinta/30 text-tinta/70";
}

export function claseEstadoIncidencia(e: EstadoIncidencia): string {
  if (e === "ABIERTA") return "bg-tinta/10 text-tinta";
  if (e === "EN_GESTION") return "bg-salvia/20 text-tinta";
  if (e === "RESUELTA") return "bg-salvia/40 text-tinta";
  return "border border-dashed border-tinta/40 text-tinta/60";
}

// ─── Quién abre qué (CA-1.1, CA-1.3, H1, H2) ─────────────────────────────────

const TIPOS_POR_PERFIL: Record<Perfil, readonly TipoIncidencia[]> = {
  ARQUITECTA: TIPOS_INCIDENCIA,
  CONTRATISTA: ["BLOQUEO_TAREA", "PROBLEMA_TECNICO", "SEGURIDAD_VECINOS"],
  CLIENTE: ["RECLAMO_CLIENTE"],
  CONTACTO: ["RECLAMO_CLIENTE"],
  // H2: Administración no abre; Diseñador y Sis no acceden.
  ADMINISTRACION: [],
  DISENADOR: [],
  SISTEMA: [],
};

/** CA-1.3: tipos que cada perfil puede abrir (espejo de la regla del backend). */
export const tiposParaPerfil = (perfil: Perfil): readonly TipoIncidencia[] => TIPOS_POR_PERFIL[perfil];

/** Abre por /obras/{id}/incidencias (la Arquitecta y el contratista); el cliente usa /reclamos (H1). */
export const abreIncidencias = (perfil: Perfil) => perfil === "ARQUITECTA" || perfil === "CONTRATISTA";

/**
 * Estados de la tarea del contratista desde los que reporta un problema (H4:
 * su asignación vigente, sin cancelar ni pagar). Un bloqueo, solo En curso (H5).
 */
const TAREA_REPORTABLE: readonly EstadoTarea[] = ["ACEPTADA", "EN_CURSO", "BLOQUEADA", "EN_REVISION", "CON_CORRECCIONES"];
export const tareaReportable = (e: EstadoTarea) => TAREA_REPORTABLE.includes(e);

/** H4: la Arquitecta vincula tareas de la obra que no estén Planificadas ni Canceladas. */
export const tareaVinculable = (e: EstadoTarea) => e !== "PLANIFICADA" && e !== "CANCELADA";

/** Los tipos del perfil que admite la tarea elegida: un bloqueo exige la tarea En curso (CA-4.1). */
export function tiposParaTarea(perfil: Perfil, estadoTarea: EstadoTarea | null): TipoIncidencia[] {
  return tiposParaPerfil(perfil).filter((t) => t !== "BLOQUEO_TAREA" || estadoTarea === "EN_CURSO");
}

// ─── Validaciones y armado (regla 1, H3, H11) ────────────────────────────────

export const FOTOS_MAX = 10;
const TEXTO_MAX = 2000;

const limpio = <E extends Record<string, string | undefined>>(e: E) =>
  Object.fromEntries(Object.entries(e).filter(([, v]) => v)) as E;

/** Regla 1: de 1 a 10 fotos, sin repetir. */
export function errorFotos(ids: readonly string[]): string | undefined {
  if (ids.length === 0) return "Sacá al menos una foto.";
  if (ids.length > FOTOS_MAX) return `Hasta ${FOTOS_MAX} fotos.`;
  if (new Set(ids).size !== ids.length) return "Hay fotos repetidas.";
  return undefined;
}

function errorTexto(texto: string, falta: string): string | undefined {
  const t = texto.trim();
  if (!t) return falta;
  if (t.length > TEXTO_MAX) return `Hasta ${TEXTO_MAX} caracteres.`;
  return undefined;
}

export type FormularioIncidencia = {
  id: string;
  tipo: TipoIncidencia | "";
  criticidad: CriticidadIncidencia;
  descripcion: string;
  fotoIds: string[];
  tareaId: string;
  contactoExternoIds: string[];
};
export type ErroresIncidencia = Partial<Record<"tipo" | "descripcion" | "fotos" | "tarea", string>>;

/**
 * POST /obras/{id}/incidencias (CA-1.2, CA-1.3, H4): tipo del perfil, la tarea
 * en un bloqueo y siempre para el contratista, y los contactos solo de la Arquitecta.
 */
export function armarIncidencia(perfil: Perfil, f: FormularioIncidencia): { cuerpo: AltaIncidencia } | { errores: ErroresIncidencia } {
  const tipos = tiposParaPerfil(perfil);
  const errores = limpio<ErroresIncidencia>({
    tipo: !f.tipo ? "Elegí el tipo de problema." : !tipos.includes(f.tipo) ? "No podés abrir una incidencia de ese tipo." : undefined,
    descripcion: errorTexto(f.descripcion, "Contá qué pasa."),
    fotos: errorFotos(f.fotoIds),
    tarea:
      !f.tareaId && (f.tipo === "BLOQUEO_TAREA" || perfil === "CONTRATISTA")
        ? f.tipo === "BLOQUEO_TAREA"
          ? "Elegí la tarea que quedó frenada."
          : "Elegí tu tarea."
        : undefined,
  });
  if (Object.keys(errores).length) return { errores };
  const contactos = perfil === "ARQUITECTA" ? [...new Set(f.contactoExternoIds)] : [];
  return {
    cuerpo: {
      id: f.id,
      tipo: f.tipo as TipoIncidencia,
      criticidad: f.criticidad,
      descripcion: f.descripcion.trim(),
      fotoIds: f.fotoIds,
      ...(f.tareaId ? { tareaId: f.tareaId } : {}),
      ...(contactos.length ? { contactoExternoIds: contactos } : {}),
    },
  };
}

/** POST /obras/{id}/reclamos (CA-1.5): sin tipo ni criticidad. */
export function armarReclamo(f: { id: string; descripcion: string; fotoIds: string[] }): { cuerpo: AltaReclamo } | { errores: Pick<ErroresIncidencia, "descripcion" | "fotos"> } {
  const errores = limpio({ descripcion: errorTexto(f.descripcion, "Contá qué pasa."), fotos: errorFotos(f.fotoIds) });
  if (Object.keys(errores).length) return { errores };
  return { cuerpo: { id: f.id, descripcion: f.descripcion.trim(), fotoIds: f.fotoIds } };
}

/** CA-3.1: asignar o reasignar, con comentario opcional. */
export function armarAsignacion(version: number, responsableId: string, comentario: string): { cuerpo: AsignacionIncidencia } | { error: string } {
  if (!responsableId) return { error: "Elegí quién se encarga." };
  const c = comentario.trim();
  if (c.length > TEXTO_MAX) return { error: `Hasta ${TEXTO_MAX} caracteres.` };
  return { cuerpo: { version, responsableId, ...(c ? { comentario: c } : {}) } };
}

/** CA-3.2: resolver con foto y comentario (obligatorio e interno). */
export function armarResolucion(
  version: number,
  comentario: string,
  fotoIds: string[],
): { cuerpo: ResolucionIncidencia } | { errores: Partial<Record<"comentario" | "fotos", string>> } {
  const errores = limpio({
    comentario: errorTexto(comentario, "Contá cómo se resolvió."),
    fotos: fotoIds.length === 0 ? "Sacá una foto de cómo quedó." : errorFotos(fotoIds),
  });
  if (Object.keys(errores).length) return { errores };
  return { cuerpo: { version, comentario: comentario.trim(), fotoIds } };
}

/** CA-3.3 y H11: cerrar con comentario opcional; si lo ve el cliente, tiene que haber comentario. */
export function armarCierre(version: number, comentario: string, visible: boolean): { cuerpo: CierreIncidencia } | { error: string } {
  const c = comentario.trim();
  if (visible && !c) return { error: "Escribí el comentario que va a ver el cliente." };
  if (c.length > TEXTO_MAX) return { error: `Hasta ${TEXTO_MAX} caracteres.` };
  return { cuerpo: { version, ...(c ? { comentario: c, comentarioVisible: visible } : {}) } };
}

/** CA-3.3 y CA-4.3: reabrir siempre con motivo. */
export function armarReapertura(version: number, motivo: string, visible: boolean): { cuerpo: ReaperturaIncidencia } | { error: string } {
  const e = errorTexto(motivo, "Contá por qué se reabre.");
  return e ? { error: e } : { cuerpo: { version, motivo: motivo.trim(), comentarioVisible: visible } };
}

/** CA-1.5, CA-6.2 y H16: solo lo que cambió; sin cambios, nada que mandar. */
export function armarEdicion(
  actual: Pick<IncidenciaArquitecta, "version" | "criticidad" | "visibleCliente" | "contactosExternos">,
  cambios: { criticidad?: CriticidadIncidencia; visibleCliente?: boolean; contactoExternoIds?: string[] },
): { cuerpo: EdicionIncidencia } | null {
  const cuerpo: EdicionIncidencia = { version: actual.version };
  if (cambios.criticidad && cambios.criticidad !== actual.criticidad) cuerpo.criticidad = cambios.criticidad;
  if (cambios.visibleCliente !== undefined && cambios.visibleCliente !== actual.visibleCliente) cuerpo.visibleCliente = cambios.visibleCliente;
  if (cambios.contactoExternoIds) {
    const antes = actual.contactosExternos.map((c) => c.id).sort();
    const despues = [...new Set(cambios.contactoExternoIds)].sort();
    if (antes.join() !== despues.join()) cuerpo.contactoExternoIds = despues;
  }
  return Object.keys(cuerpo).length > 1 ? { cuerpo } : null;
}

// ─── Vistas y `puedo` (plan §6.6) ────────────────────────────────────────────

/** Arquitecta: trae `visibleCliente`, `presupuestoAdicional` y el `puedo` completo. */
export const esVistaArquitecta = (i: IncidenciaSegunRol): i is IncidenciaArquitecta => "asignar" in i.puedo;

const NADA: PuedoIncidencia = { asignar: false, resolver: false, cerrar: false, reabrir: false, editar: false, generarAdicional: false, suspenderObra: false };

/** `puedo` con todas las claves: la vista del responsable o del autor solo trae `resolver`. */
export const puedo = (i: IncidenciaSegunRol): PuedoIncidencia => ({ ...NADA, ...i.puedo });

export type AccionPrincipal = "resolver" | "asignar" | "cerrar" | "reabrir";

export const TEXTO_ACCION: Record<AccionPrincipal, string> = {
  resolver: "Marcar resuelta",
  asignar: "Asignar",
  cerrar: "Cerrar",
  reabrir: "Reabrir",
};

/**
 * Constitución X: una acción principal por pantalla. El responsable resuelve;
 * la Arquitecta asigna (Abierta), cierra (Resuelta) o reabre (Cerrada). En
 * gestión, reasignar queda como acción secundaria.
 */
export function accionPrincipal(i: Pick<IncidenciaSegunRol, "estado"> & { puedo: Partial<PuedoIncidencia> }): AccionPrincipal | null {
  const p = { ...NADA, ...i.puedo };
  if (p.resolver) return "resolver";
  if (p.asignar && i.estado === "ABIERTA") return "asignar";
  if (p.cerrar) return "cerrar";
  if (p.reabrir) return "reabrir";
  if (p.asignar) return "asignar";
  return null;
}

/** H13: el enlace del email de la Crítica (`?suspender=1`) abre el diálogo solo si se puede suspender. */
export const abreSuspension = (parametro: string | null, p: Partial<PuedoIncidencia>) => parametro === "1" && p.suspenderObra === true;

const recortar = (texto: string, max: number) => (texto.length <= max ? texto : `${texto.slice(0, max - 1)}…`);

/** H13: motivo prellenado de la suspensión (la 005 admite hasta 1000). */
export const motivoSuspension = (descripcion: string) => recortar(`Incidencia crítica: ${descripcion.trim()}`, 1000);

/** H15: el objeto que va a tener el adicional (lo arma la API; acá, para avisarlo). */
export const objetoAdicional = (descripcion: string) => recortar(`Adicional: ${descripcion.trim()}`, 300);

/** Fotos de apertura y de resolución (CA-6.5). */
export function fotosPorMomento<F extends Pick<FotoIncidencia, "momento">>(fotos: readonly F[]): { apertura: F[]; resolucion: F[] } {
  return { apertura: fotos.filter((f) => f.momento === "APERTURA"), resolucion: fotos.filter((f) => f.momento === "RESOLUCION") };
}

/** La bandeja agrupada por obra, en el orden en que llegan (criticidad y fecha). */
export function agruparPorObra(lista: readonly IncidenciaResumen[]): { obra: IncidenciaResumen["obra"]; incidencias: IncidenciaResumen[] }[] {
  const grupos = new Map<string, { obra: IncidenciaResumen["obra"]; incidencias: IncidenciaResumen[] }>();
  for (const i of lista) {
    const g = grupos.get(i.obra.id) ?? { obra: i.obra, incidencias: [] };
    g.incidencias.push(i);
    grupos.set(i.obra.id, g);
  }
  return [...grupos.values()];
}

// ─── Errores en el contexto de una incidencia (plan §6.7) ────────────────────

/**
 * Los códigos reutilizados de otras specs dicen otra cosa en el mapa global
 * (FOTO_REQUERIDA es de la recepción de materiales, RESPONSABLE_INVALIDO de la
 * caja chica): acá se dicen para una incidencia. En TRANSICION_INVALIDA se
 * prefiere el detalle de la API ("La tarea ya no está en curso: abrí una
 * incidencia nueva").
 */
const MENSAJES_INCIDENCIA: Record<string, string> = {
  FOTO_REQUERIDA: "Sacá al menos una foto.",
  ARCHIVO_INVALIDO: "Alguna foto no se pudo usar: subila de nuevo.",
  RESPONSABLE_INVALIDO: "Solo puede ser responsable un contratista de la obra, Administración o la Arquitecta.",
};

export function mensajeIncidencia(e: unknown): string {
  if (e instanceof ErrorApi && e.codigo) {
    if (MENSAJES_INCIDENCIA[e.codigo]) return MENSAJES_INCIDENCIA[e.codigo];
    if (e.codigo === "TRANSICION_INVALIDA" && e.problema.detail) return e.problema.detail;
  }
  return mensajeDeError(e);
}

// ─── Portal del cliente (CA-6.1 a CA-6.5, H1, H10) ───────────────────────────

/**
 * Los reclamos de cada obra del cliente y si puede abrir (el contacto Solo
 * lectura no). Una obra que no cargó no se calla: se nombra en el error y se
 * muestra el resto (como los encargos de la 014, T019).
 */
export function reclamosPorObra(
  obras: readonly { id: string; nombre: string }[],
  resultados: readonly PromiseSettledResult<ReclamosDeObra>[],
): { obras: ReclamosDeObra[]; error: string | null } {
  const fallidas = obras.flatMap((o, i) => (resultados[i]?.status === "rejected" ? [{ obra: o, motivo: (resultados[i] as PromiseRejectedResult).reason }] : []));
  return {
    obras: resultados.flatMap((r) => (r.status === "fulfilled" ? [r.value] : [])),
    error: fallidas.length
      ? `No pudimos cargar los reclamos de ${fallidas.map((f) => f.obra.nombre).join(", ")}. ${mensajeDeError(fallidas[0].motivo)}`
      : null,
  };
}

/** CA-6.5: el estado contado al cliente, con la fecha que corresponde. */
export function estadoParaCliente(r: Pick<ReclamoCliente, "estado" | "resueltaEn" | "cerradaEn">, fecha: (iso: string) => string): string {
  if (r.estado === "CERRADA") return r.cerradaEn ? `Cerrado el ${fecha(r.cerradaEn)}` : "Cerrado";
  if (r.estado === "RESUELTA") return r.resueltaEn ? `Resuelto el ${fecha(r.resueltaEn)}` : "Resuelto";
  if (r.estado === "EN_GESTION") return "El estudio lo está resolviendo";
  return "Recibido: el estudio lo va a revisar";
}
