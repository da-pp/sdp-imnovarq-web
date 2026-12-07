import type { Perfil } from "./api/tipos";

/** Perfiles con 2FA obligatorio (CA-4.1). */
export const DOSFA_OBLIGATORIO: readonly Perfil[] = ["ARQUITECTA", "ADMINISTRACION", "SISTEMA"];
/** Perfiles que pueden vincular Google (CA-3.5). */
export const PERFILES_GOOGLE: readonly Perfil[] = ["CLIENTE", "CONTACTO"];
/** Perfiles con acceso a la administración del sistema (la Arquitecta, en lectura). */
export const PERFILES_SISTEMA: readonly Perfil[] = ["SISTEMA", "ARQUITECTA"];

export type CampoPerfil = "nombre" | "apellido" | "telefono" | "matricula";

/** Lo que cada perfil edita en Mi perfil (CA-7.1, CA-7.3); espejo de la regla del backend. */
export function camposEditables(perfil: Perfil): CampoPerfil[] {
  if (perfil === "CONTRATISTA") return ["telefono"];
  if (perfil === "ARQUITECTA") return ["nombre", "apellido", "telefono", "matricula"];
  return ["nombre", "apellido", "telefono"];
}

/** Pantalla de entrada según el perfil. Las demás specs agregan sus inicios. */
export function inicioPorPerfil(perfil: Perfil): string {
  return perfil === "SISTEMA" ? "/sistema/usuarios" : "/perfil";
}

/** Solo rutas internas como destino después del login (evita redirecciones abiertas). */
export function destinoSeguro(siguiente: string | null | undefined, porDefecto: string): string {
  if (!siguiente || !siguiente.startsWith("/") || siguiente.startsWith("//") || siguiente.includes("\\")) {
    return porDefecto;
  }
  return siguiente;
}
