import type { TipoAmbiente, TipoInmueble } from "./api/tipos";

export const NOMBRE_INMUEBLE: Record<TipoInmueble, string> = {
  DEPARTAMENTO: "Departamento",
  CASA: "Casa",
  OFICINA: "Oficina",
  LOCAL: "Local",
};

export const NOMBRE_AMBIENTE: Record<TipoAmbiente, string> = {
  COCINA: "Cocina",
  BANO: "Baño",
  DORMITORIO: "Dormitorio",
  LIVING: "Living",
  OFICINA: "Oficina",
  OTRO: "Otro",
};

/**
 * Medida o superficie tal como la escribe la persona ("3,20", "3.2") al
 * formato de la API ("3.20"); vacío es null. null también si no es un número
 * válido, para marcar el campo.
 */
export function aDecimal(texto: string): string | null | undefined {
  const t = texto.trim().replace(",", ".");
  if (!t) return null;
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return undefined;
  return Number(t).toFixed(2);
}

/** "3.20" → "3,20" para mostrar. */
export const decimalParaMostrar = (d: string | null) => (d ? d.replace(".", ",") : "");

/** "3,20 × 2,50 × 2,60 m" con lo que haya. */
export function medidas(a: { largo: string | null; ancho: string | null; alto: string | null }): string {
  const partes = [a.largo, a.ancho, a.alto].filter(Boolean).map((d) => decimalParaMostrar(d));
  return partes.length ? `${partes.join(" × ")} m` : "Sin medidas";
}
