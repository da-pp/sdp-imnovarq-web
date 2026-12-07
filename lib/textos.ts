import type { EstadoSolicitud, EstadoUsuario, Perfil } from "./api/tipos";

export const NOMBRE_PERFIL: Record<Perfil, string> = {
  ARQUITECTA: "Arquitecta",
  DISENADOR: "Diseño",
  CLIENTE: "Cliente",
  CONTACTO: "Contacto del cliente",
  ADMINISTRACION: "Administración",
  CONTRATISTA: "Contratista",
  SISTEMA: "Administrador del sistema",
};

export const NOMBRE_ESTADO: Record<EstadoUsuario, string> = {
  INVITADA: "Invitada",
  ACTIVA: "Activa",
  BLOQUEADA: "Bloqueada",
  BAJA: "Baja",
};

export const NOMBRE_ESTADO_SOLICITUD: Record<EstadoSolicitud, string> = {
  PENDIENTE: "Pendiente",
  ACEPTADA: "Aceptada",
  RECHAZADA: "Rechazada",
  EXPIRADA: "Expirada",
};

export const NOMBRE_NOTIFICACION: Record<string, string> = {
  PAGOS: "Pagos",
  INCIDENCIAS_CRITICAS: "Incidencias críticas",
  TAREAS_ASIGNADAS: "Tareas asignadas",
  CAMBIOS_PERMISOS: "Cambios de permisos",
  MENSAJES: "Mensajes",
  AVANCES_OBRA: "Avances de obra",
  APROBACIONES: "Aprobaciones",
  RECORDATORIOS: "Recordatorios",
};

/** "presupuesto-costos" → "Presupuesto costos". */
export function nombreRecurso(slug: string): string {
  const texto = slug.replace(/-/g, " ");
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

export function fechaHora(iso: string | null | undefined): string {
  if (!iso) return "—";
  return new Intl.DateTimeFormat("es-AR", { dateStyle: "short", timeStyle: "short" }).format(new Date(iso));
}
