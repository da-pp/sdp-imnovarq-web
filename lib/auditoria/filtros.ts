export type FiltrosAuditoria = { accion: string; usuarioId: string; obraId: string; desde: string; hasta: string };

export const FILTROS_VACIOS: FiltrosAuditoria = { accion: "", usuarioId: "", obraId: "", desde: "", hasta: "" };

const FECHA = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Filtros iniciales desde la URL, para los links de los emails
 * (por ejemplo `/sistema/auditoria?accion=PERMISO_CAMBIADO`, CA-9.3).
 * Ignora lo que no tiene formato válido.
 */
export function filtrosDeUrl(params: Pick<URLSearchParams, "get">): FiltrosAuditoria {
  const texto = (clave: string) => (params.get(clave) ?? "").trim().slice(0, 60);
  const fecha = (clave: string) => (FECHA.test(params.get(clave) ?? "") ? params.get(clave)! : "");
  return {
    accion: /^[A-Z_]*$/.test(texto("accion")) ? texto("accion") : "",
    usuarioId: texto("usuarioId"),
    obraId: texto("obraId"),
    desde: fecha("desde"),
    hasta: fecha("hasta"),
  };
}
