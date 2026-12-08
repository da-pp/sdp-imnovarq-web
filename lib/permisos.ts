import type { Accion, FilaPermiso, Perfil } from "./api/tipos";

export type Cambio = { perfil: Perfil; recurso: string; accion: Accion; permitido: boolean };

export const clavePermiso = (p: { perfil: string; recurso: string; accion: string }) =>
  `${p.perfil}|${p.recurso}|${p.accion}`;

/**
 * Lote de cambios a enviar: solo las filas editables cuyo valor pendiente
 * difiere del vigente.
 */
export function cambiosPendientes(matriz: FilaPermiso[], pendientes: Map<string, boolean>): Cambio[] {
  return matriz
    .filter((f) => f.editable && pendientes.has(clavePermiso(f)) && pendientes.get(clavePermiso(f)) !== f.permitido)
    .map((f) => ({ perfil: f.perfil, recurso: f.recurso, accion: f.accion, permitido: pendientes.get(clavePermiso(f))! }));
}

/** Recursos en el orden de la matriz, sin repetir. */
export function recursosDe(matriz: FilaPermiso[]): string[] {
  return [...new Set(matriz.map((f) => f.recurso))];
}
