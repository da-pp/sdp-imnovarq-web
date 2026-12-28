import type { Perfil, UsuarioDeSesion } from "./api/tipos";

/** Perfiles con 2FA obligatorio (CA-4.1). */
export const DOSFA_OBLIGATORIO: readonly Perfil[] = ["ARQUITECTA", "ADMINISTRACION", "SISTEMA"];
/** Perfiles que pueden vincular Google (CA-3.5). */
export const PERFILES_GOOGLE: readonly Perfil[] = ["CLIENTE", "CONTACTO"];
/** Perfiles con acceso a la administración del sistema (la Arquitecta, en lectura). */
export const PERFILES_SISTEMA: readonly Perfil[] = ["SISTEMA", "ARQUITECTA"];
/** Spec 002: la lista de clientes (Administración, solo la ficha) y la agenda con los relevamientos. */
export const PERFILES_CLIENTES: readonly Perfil[] = ["ARQUITECTA", "ADMINISTRACION"];
export const PERFILES_AGENDA: readonly Perfil[] = ["ARQUITECTA"];
/** Spec 003: catálogo, plantillas y armado de presupuestos, con costos y margen. */
export const PERFILES_PRESUPUESTOS: readonly Perfil[] = ["ARQUITECTA"];
/** Spec 004: el portal de pagos del cliente y sus contactos. */
export const PERFILES_PORTAL: readonly Perfil[] = ["CLIENTE", "CONTACTO"];
/** Spec 004: el panel de cobros; la Arquitecta lo ve en lectura (morosos y cuentas, spec §3). */
export const PERFILES_COBROS: readonly Perfil[] = ["ADMINISTRACION", "ARQUITECTA"];

/** Quién valida, registra pagos, recuerda, marca hitos y anula recibos (comprobantes-recibos APROBAR). */
export function gestionaCobros(perfil: Perfil): boolean {
  return perfil === "ADMINISTRACION";
}
/** Spec 005: las obras del estudio (cada perfil ve las suyas) y el tablero de la Arquitecta. */
export const PERFILES_OBRAS: readonly Perfil[] = ["ARQUITECTA", "ADMINISTRACION", "DISENADOR", "CONTRATISTA"];
export const PERFILES_DASHBOARD: readonly Perfil[] = ["ARQUITECTA"];
/** Spec 006: la semana de todas las obras y la agenda del contratista (CA-6.5, RF-10). */
export const PERFILES_SEMANA: readonly Perfil[] = ["ARQUITECTA"];
export const PERFILES_MI_AGENDA: readonly Perfil[] = ["CONTRATISTA"];
/** Spec 007: las tareas del contratista (RF-3 a RF-8). */
export const PERFILES_MIS_TAREAS: readonly Perfil[] = ["CONTRATISTA"];
/** Spec 007 (CA-6.2): tareas aprobadas a pagar (pagos-contratistas LEER). */
export const PERFILES_A_PAGAR: readonly Perfil[] = ["ADMINISTRACION", "ARQUITECTA"];
/** 009 CA-3.5: compras de materiales en lectura. */
export const PERFILES_COMPRAS: readonly Perfil[] = ["ADMINISTRACION", "ARQUITECTA"];
/** Spec 010: legajos (la Arquitecta en lectura, sin datos sensibles), mi legajo y mi credencial. */
export const PERFILES_LEGAJOS: readonly Perfil[] = ["ADMINISTRACION", "ARQUITECTA"];
export const PERFILES_MI_LEGAJO: readonly Perfil[] = ["CONTRATISTA", "DISENADOR"];
export const PERFILES_MI_CREDENCIAL: readonly Perfil[] = ["CONTRATISTA"];
/** Spec 010: historial de pagos y anticipos (la Arquitecta en lectura) y los cobros del contratista. */
export const PERFILES_PAGOS_CONTRATISTAS: readonly Perfil[] = ["ADMINISTRACION", "ARQUITECTA"];
export const PERFILES_MIS_COBROS: readonly Perfil[] = ["CONTRATISTA"];
/** Spec 011: caja chica. El Diseñador ve solo el fondo del que es responsable (lo decide la API). */
export const PERFILES_CAJA_CHICA: readonly Perfil[] = ["ARQUITECTA", "ADMINISTRACION", "DISENADOR"];
/** Quién asigna fondos y ve "Por reintegrar" en la lista (plan 011 §6.8); en la rendición manda `puedo`. */
export const gestionaCajaChica = (perfil: Perfil) => perfil === "ADMINISTRACION";

/** Spec 012: la cuenta del cliente de cada obra en el estudio (H6: carga la Arquitecta, valida Administración; manda `puedo`). */
export const PERFILES_GASTOS_CLIENTE: readonly Perfil[] = ["ARQUITECTA", "ADMINISTRACION"];

/** Spec 013: el catálogo del estudio (productos con costo y margen), distinto del catálogo de trabajos de la 003. */
export const PERFILES_CATALOGO_ESTUDIO: readonly Perfil[] = ["ARQUITECTA"];
/** Spec 013: terminaciones de la obra en el estudio; el Diseñador, en lectura y sin precios (CA-2.5; manda `puedo`). */
export const PERFILES_TERMINACIONES: readonly Perfil[] = ["ARQUITECTA", "DISENADOR"];

/** Spec 014: proveedores del estudio (CA-6.1) y encargos de la obra (el Diseñador, en lectura y sin montos; manda `puedo`). */
export const PERFILES_PROVEEDORES: readonly Perfil[] = ["ARQUITECTA", "ADMINISTRACION"];
export const PERFILES_ENCARGOS: readonly Perfil[] = ["ARQUITECTA", "ADMINISTRACION", "DISENADOR"];

/**
 * Spec 015: la bandeja /incidencias y las incidencias de la obra (la Arquitecta
 * todas; Administración y el contratista las suyas, lo filtra la API). El
 * cliente y sus contactos van por /mi-obra/reclamos (PERFILES_PORTAL, H1).
 */
export const PERFILES_INCIDENCIAS: readonly Perfil[] = ["ARQUITECTA", "ADMINISTRACION", "CONTRATISTA"];

/** Quién registra pagos y anticipos a contratistas (la Arquitecta solo lee, plan 010 §6.3). */
export const registraPagosContratistas = (perfil: Perfil) => perfil === "ADMINISTRACION";

export type CampoPerfil = "nombre" | "apellido" | "telefono" | "matricula";

/** Lo que cada perfil edita en Mi perfil (CA-7.1, CA-7.3); espejo de la regla del backend. */
export function camposEditables(perfil: Perfil): CampoPerfil[] {
  if (perfil === "CONTRATISTA") return ["telefono"];
  if (perfil === "ARQUITECTA") return ["nombre", "apellido", "telefono", "matricula"];
  return ["nombre", "apellido", "telefono"];
}

/** Pantalla de entrada según el perfil. Las demás specs agregan sus inicios. */
export function inicioPorPerfil(perfil: Perfil): string {
  if (perfil === "SISTEMA") return "/sistema/usuarios";
  if (perfil === "ARQUITECTA") return "/agenda";
  if (perfil === "ADMINISTRACION") return "/clientes";
  if (perfil === "CONTRATISTA") return "/mi-agenda";
  return "/perfil";
}

/** Solo rutas internas como destino después del login (evita redirecciones abiertas). */
export function destinoSeguro(siguiente: string | null | undefined, porDefecto: string): string {
  if (!siguiente || !siguiente.startsWith("/") || siguiente.startsWith("//") || siguiente.includes("\\")) {
    return porDefecto;
  }
  return siguiente;
}

export const RUTA_COMPLETAR_DATOS = "/completar-datos";

/**
 * A dónde ir después de iniciar sesión: si faltan datos obligatorios (CA-3.5),
 * primero "Completar datos" y después el destino pedido o el inicio del perfil.
 */
export function destinoTrasIngreso(
  usuario: Pick<UsuarioDeSesion, "perfil" | "datosPendientes">,
  siguiente?: string | null,
): string {
  const destino = destinoSeguro(siguiente, inicioPorPerfil(usuario.perfil));
  if (usuario.datosPendientes.length === 0) return destino;
  return `${RUTA_COMPLETAR_DATOS}?siguiente=${encodeURIComponent(destino)}`;
}

/** CA-6.5: quién puede recibir el rol de Arquitecta (espejo de la regla del backend). */
export function puedeRecibirRolArquitecta(u: { perfil: Perfil; estado: string }): boolean {
  return (u.perfil === "DISENADOR" || u.perfil === "ADMINISTRACION") && u.estado === "ACTIVA";
}
