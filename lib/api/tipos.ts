// Contrato de la spec 001 (plan §6.1). Las respuestas todavía no están
// documentadas en openapi.json (T038), así que sus tipos viven acá.

export type Perfil =
  | "ARQUITECTA"
  | "DISENADOR"
  | "CLIENTE"
  | "CONTACTO"
  | "ADMINISTRACION"
  | "CONTRATISTA"
  | "SISTEMA";

export type EstadoUsuario = "INVITADA" | "ACTIVA" | "BLOQUEADA" | "BAJA";
export type MetodoDosFa = "TOTP" | "EMAIL";
export type Accion = "LEER" | "EDITAR" | "APROBAR";

export type UsuarioDeSesion = {
  id: string;
  nombre: string;
  apellido: string;
  perfil: Perfil;
  dosfaConfigurado: boolean;
};

export type SesionApi = {
  accessToken: string;
  /** Segundos de vida del access token. */
  expiraEn: number;
  usuario: UsuarioDeSesion;
};

export type Usuario = {
  id: string;
  email: string;
  nombre: string;
  apellido: string;
  telefono: string | null;
  perfil: Perfil;
  estado: EstadoUsuario;
  matricula: string | null;
  firmaCargada: boolean;
  dosfaConfigurado: boolean;
  dosfaMetodo: MetodoDosFa | null;
  googleVinculado: boolean;
  createdAt: string;
};

export type Pagina<T> = { items: T[]; siguienteCursor: string | null };

export type ConfiguracionTotp = { metodo: "TOTP"; secreto: string; otpauthUrl: string };
export type ConfiguracionEmail = { metodo: "EMAIL"; enviado: true };

export type PreferenciaNotificacion = {
  tipo: string;
  email: boolean;
  push: boolean;
  obligatoria: boolean;
};

export type FilaPermiso = {
  perfil: Perfil;
  recurso: string;
  accion: Accion;
  permitido: boolean;
  editable: boolean;
};

export type RegistroAuditoria = {
  id: string;
  fecha: string;
  usuarioId: string | null;
  ip: string | null;
  userAgent: string | null;
  accion: string;
  entidad: string | null;
  entidadId: string | null;
  obraId: string | null;
  detalle: unknown;
};

export type EstadoSolicitud = "PENDIENTE" | "ACEPTADA" | "RECHAZADA" | "EXPIRADA";

export type SolicitudSoporte = {
  id: string;
  usuarioId: string;
  solicitanteId: string;
  motivo: string;
  estado: EstadoSolicitud;
  inicio: string | null;
  fin: string | null;
  createdAt: string;
  usuario?: { id: string; nombre: string; apellido: string; email: string };
};

export type TareaAbierta = { id: string; titulo: string; estado: string };
