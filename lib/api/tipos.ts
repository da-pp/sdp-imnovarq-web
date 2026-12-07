// Tipos del contrato de la API, generados desde openapi.json (schema.d.ts).
// Acá solo se les da un nombre corto; no se escriben a mano.
import type { components } from "./schema";

type Esquemas = components["schemas"];

export type Perfil = Esquemas["Perfil"];
export type EstadoUsuario = Esquemas["EstadoUsuario"];
export type MetodoDosFa = Esquemas["MetodoDosFa"];
export type Accion = Esquemas["AccionPermiso"];
export type EstadoSolicitud = Esquemas["EstadoSolicitudSoporte"];

export type SesionApi = Esquemas["Sesion"];
export type UsuarioDeSesion = SesionApi["usuario"];
export type Usuario = Esquemas["Usuario"];

export type ConfiguracionTotp = Esquemas["ConfiguracionTotp"];
export type ConfiguracionEmail = Esquemas["CodigoEnviado"];

export type PreferenciaNotificacion =
  Esquemas["PreferenciasNotificacion"][number];
export type FilaPermiso = Esquemas["FilaPermiso"];
export type RegistroAuditoria = Esquemas["RegistroAuditoria"];
export type SolicitudSoporte = Esquemas["SolicitudSoporte"];

/** Página con cursor (PaginaUsuarios, PaginaAuditoria, PaginaSolicitudesSoporte). */
export type Pagina<T> = { items: T[]; siguienteCursor: string | null };

/** Extensión `tareas` del error CONTRATISTA_CON_TAREAS. */
export type TareaAbierta = { id: string; titulo: string; estado: string };
