// Spec 008: lógica pura del diseño colaborativo (coordenadas de los
// marcadores, rótulos, textos de estados y tipos de archivo). Sin React.
import type { EstadoObservacion, EstadoVersionDiseno } from "@/lib/api/tipos";

export type Punto = { x: number; y: number };
export type Caja = { left: number; top: number; width: number; height: number };

const acotar = (v: number) => Math.min(1, Math.max(0, v));
const seis = (v: number) => Math.round(v * 1e6) / 1e6;

/**
 * Del clic en pantalla a coordenadas relativas (0 a 1, origen arriba a la
 * izquierda) de la imagen o de la página del PDF, como las guarda la API.
 */
export function aRelativas(clic: { clientX: number; clientY: number }, caja: Caja): Punto | null {
  if (caja.width <= 0 || caja.height <= 0) return null;
  const x = (clic.clientX - caja.left) / caja.width;
  const y = (clic.clientY - caja.top) / caja.height;
  if (x < 0 || x > 1 || y < 0 || y > 1) return null;
  return { x: seis(acotar(x)), y: seis(acotar(y)) };
}

/** De relativas a porcentajes CSS para ubicar el marcador sobre la imagen. */
export const aEstilo = (p: Punto) => ({ left: `${p.x * 100}%`, top: `${p.y * 100}%` });

export const rotuloMarcador = (m: { interno: boolean; numero: number }) =>
  m.interno ? `I-${m.numero}` : String(m.numero);

export const TEXTO_ESTADO_VERSION: Record<EstadoVersionDiseno, string> = {
  BORRADOR: "Borrador",
  POR_LIBERAR: "Esperando a la Arquitecta",
  PUBLICADA: "Publicada",
  APROBADA: "Aprobada",
  REEMPLAZADA: "Reemplazada",
};

/** Para el cliente, la versión nunca está "por liberar" ni en borrador: no la ve. */
export function textoVersionParaCliente(v: { estado: EstadoVersionDiseno; listaParaAprobar: boolean }): string {
  if (v.estado === "APROBADA") return "Aprobaste esta versión";
  if (v.estado === "REEMPLAZADA") return "Versión anterior";
  return v.listaParaAprobar ? "Lista para que la apruebes" : "Para revisar";
}

export const TEXTO_ESTADO_OBSERVACION: Record<EstadoObservacion, string> = {
  PENDIENTE: "Pendiente",
  EN_REVISION: "En revisión",
  CORREGIDO: "Corregido",
  APROBADO: "Aprobado",
};

export const TEXTO_ESTADO_AMBIENTE = {
  ABIERTO: "En diseño",
  APROBADO: "Aprobado",
  EXCLUIDO: "Sin diseño",
} as const;

export type AccionObservacion = "REVISAR" | "CORREGIR" | "APROBAR" | "DEVOLVER";
export type RolDiseno = "ARQ" | "DIS" | "CLI";

/** Lo que cada rol puede hacer con una observación en su estado (plan §6.1). */
export function accionesObservacion(
  m: { estado: EstadoObservacion; interno: boolean },
  rol: RolDiseno,
): AccionObservacion[] {
  const decide: RolDiseno = m.interno ? "ARQ" : "CLI";
  const a: AccionObservacion[] = [];
  if (rol === "DIS") {
    if (m.estado === "PENDIENTE") a.push("REVISAR");
    if (m.estado === "PENDIENTE" || m.estado === "EN_REVISION") a.push("CORREGIR");
  }
  if (rol === decide && m.estado === "CORREGIDO") a.push("APROBAR", "DEVOLVER");
  return a;
}

export const MIMES_IMAGEN = ["image/jpeg", "image/png", "image/webp"];
export const MIME_PDF = "application/pdf";

/**
 * Tipo para subir a una versión: el navegador no conoce los de AutoCAD y
 * SketchUp, así que se toman por la extensión. null si no se admite.
 */
export function tipoArchivoDiseno(f: { name: string; type: string }): string | null {
  if (MIMES_IMAGEN.includes(f.type) || f.type === MIME_PDF) return f.type;
  const ext = f.name.split(".").pop()?.toLowerCase();
  if (ext === "dwg") return "image/vnd.dwg";
  if (ext === "dxf") return "image/vnd.dxf";
  if (ext === "skp") return "application/vnd.sketchup.skp";
  if (ext === "pdf") return MIME_PDF;
  return null;
}

export const ACEPTA_DISENO = ".jpg,.jpeg,.png,.webp,.pdf,.dwg,.dxf,.skp";

const MB = 1024 * 1024;
/** Límites por defecto (CA-1.1b); la API valida igual. */
export function limiteDeTipo(tipo: string): number {
  return tipo.startsWith("image/vnd.") || tipo === "application/vnd.sketchup.skp" ? 200 * MB : 25 * MB;
}

export function tamanoLegible(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < MB) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / MB).toFixed(1).replace(".", ",")} MB`;
}

/** Comparar: dónde corta el deslizador (0 a 100) según el puntero sobre la caja. */
export function corteDeslizador(clientX: number, caja: Pick<Caja, "left" | "width">): number {
  if (caja.width <= 0) return 50;
  return Math.round(acotar((clientX - caja.left) / caja.width) * 1000) / 10;
}
