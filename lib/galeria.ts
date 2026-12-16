// Spec 007, RF-10 (CA-10.1): páginas de la galería, más recientes primero.

/** Fotos por página de la galería (plan §9: no cargar todo de una vez). */
export const POR_PAGINA = 60;

/** Junta la primera página con las siguientes, sin repetir fotos (una foto puede correrse de página). */
export function juntarPaginas<T extends { id: string }>(primera: readonly T[], siguientes: readonly T[]): T[] {
  const vistos = new Set<string>();
  const fotos: T[] = [];
  for (const f of [...primera, ...siguientes])
    if (!vistos.has(f.id)) {
      vistos.add(f.id);
      fotos.push(f);
    }
  return fotos;
}

/**
 * Hay más fotos mientras la última página pedida vino llena. `ultima` es el
 * largo de la última página que llegó (la primera, si no se pidió otra).
 */
export function hayMasFotos(ultima: number, fin: boolean, porPagina = POR_PAGINA): boolean {
  return !fin && ultima === porPagina;
}
