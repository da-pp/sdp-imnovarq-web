// Tipos del contrato de la API, generados desde openapi.json (schema.d.ts).
// Acá solo se les da un nombre corto; no se escriben a mano.
import type { components, paths } from "./schema";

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

// ─── Spec 002: clientes, agenda y relevamiento ──────────────────────────────
export type Cliente = Esquemas["Cliente"];
export type EstadoCliente = Esquemas["EstadoCliente"];
export type FichaCliente = Esquemas["FichaCliente"];
export type ContactoAdicional = Esquemas["ContactoAdicional"];
export type ContactoExterno = Esquemas["ContactoExterno"];
export type EventoLineaDeTiempo = Esquemas["LineaDeTiempoCliente"]["eventos"][number];
export type Duplicado = Esquemas["ClientesDuplicados"]["duplicados"][number];
export type Cita = Esquemas["Cita"];
export type CitaAgendada = Esquemas["CitaAgendada"];
export type Superposicion = CitaAgendada["superposiciones"][number];
export type MotivoCita = Cita["motivo"];
export type EstadoCita = Cita["estado"];
export type Agenda = Esquemas["Agenda"];
export type Bloque = Agenda["ocupados"][number];
export type ConexionGoogleCalendar = Esquemas["ConexionGoogleCalendar"];
export type Relevamiento = Esquemas["Relevamiento"];
export type AmbienteRelevado = Esquemas["AmbienteRelevado"];
export type TipoAmbiente = AmbienteRelevado["tipo"];
export type TipoInmueble = NonNullable<Relevamiento["tipoInmueble"]>;
export type Archivo = Esquemas["Archivo"];
export type Prellenado = Esquemas["PrellenadoRegistroCliente"];
export type CambiosRelevamiento = NonNullable<paths["/relevamientos/{id}"]["patch"]["requestBody"]>["content"]["application/json"];
