import type { CuotaCobro, DisparadorTipo, EstadoComprobante, EstadoCuota } from "./api/tipos";
import { aCentavos, aDecimalApi, deCentavos } from "./presupuestos";

// Spec 004: reglas de pantalla de cobros. Espejo de la máquina de estados del
// backend (estados.ts); la API valida igual.

export const NOMBRE_ESTADO_CUOTA: Record<EstadoCuota, string> = {
  PROGRAMADA: "Programada",
  HABILITADA: "Para pagar",
  EN_VALIDACION: "En validación",
  PAGADA: "Pagada",
  VENCIDA: "Vencida",
  // La obra se canceló (N-017): no se paga.
  ANULADA: "Anulada",
};

export const NOMBRE_ESTADO_COMPROBANTE: Record<EstadoComprobante, string> = {
  SUBIDO: "En revisión",
  VALIDADO: "Validado",
  RECHAZADO: "Rechazado",
};

/** RF-1: el cliente sube comprobantes de una cuota habilitada, vencida o en validación. */
export const admiteComprobante = (e: EstadoCuota) =>
  e === "HABILITADA" || e === "VENCIDA" || e === "EN_VALIDACION";

/** RF-4: Administración registra un pago manual en los mismos estados. */
export const admitePagoManual = admiteComprobante;

/** RF-8: recordatorio manual de una cuota habilitada o vencida. */
export const admiteRecordatorio = (e: EstadoCuota) =>
  e === "HABILITADA" || e === "VENCIDA";

/** RF-6: Administración marca el hito de evento de una cuota todavía programada. */
export const admiteHitoCumplido = (
  c: Pick<CuotaCobro, "estado"> & { disparadorTipo?: string },
) => c.estado === "PROGRAMADA" && c.disparadorTipo === "HITO_EVENTO";

/** CA-1.2: lo que falta declarar en comprobantes para cubrir la cuota (los en revisión cuentan). */
export function faltaDeclarar(
  cuota: { monto: string },
  comprobantes: { estado: EstadoComprobante; montoDeclarado: string }[],
): string {
  const declarado = comprobantes
    .filter((c) => c.estado === "SUBIDO")
    .reduce((s, c) => s + aCentavos(c.montoDeclarado), 0n);
  const falta = aCentavos(cuota.monto) - declarado;
  return deCentavos(falta > 0n ? falta : 0n);
}

export const TAMANO_MAXIMO_COMPROBANTE = 10 * 1024 * 1024;
const TIPOS_COMPROBANTE = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/heic",
  "application/pdf",
];

/** Lo mismo que valida la API (que además mira los bytes reales). */
export function archivoDeComprobanteInvalido(a: {
  type: string;
  size: number;
}): string | null {
  if (!TIPOS_COMPROBANTE.includes(a.type))
    return "El comprobante tiene que ser una imagen o un PDF.";
  if (a.size > TAMANO_MAXIMO_COMPROBANTE) return "El archivo supera los 10 MB.";
  return null;
}

/** Monto escrito por la persona → texto exacto para la API, mayor a cero. */
export function validarMontoPositivo(
  texto: string,
): { monto: string } | { error: string } {
  const m = aDecimalApi(texto);
  if (!m) return { error: "Escribí un monto, por ejemplo 150.000,50." };
  if (aCentavos(m) <= 0n) return { error: "Tiene que ser mayor a cero." };
  return { monto: m };
}

/** "2031-03-01" → "01/03/2031", sin pasar por Date (no se corre de día). */
export function diaParaMostrar(dia: string | null | undefined): string {
  const m = dia ? /^(\d{4})-(\d{2})-(\d{2})/.exec(dia) : null;
  return m ? `${m[3]}/${m[2]}/${m[1]}` : "—";
}

/** Hoy en el navegador, como "AAAA-MM-DD" para un <input type="date">. */
export function hoyIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** CA-2.1: los comprobantes en revisión, por cuota, con lo declarado y la última fecha. */
export function agruparPorCuota<C extends { cuota: { id: string }; montoDeclarado: string; fecha: string }>(
  comprobantes: C[],
): { cuota: C["cuota"]; comprobantes: C[]; declarado: string; ultimaFecha: string }[] {
  const grupos = new Map<string, C[]>();
  for (const c of comprobantes) grupos.set(c.cuota.id, [...(grupos.get(c.cuota.id) ?? []), c]);
  return [...grupos.values()].map((lista) => ({
    cuota: lista[0].cuota,
    comprobantes: lista,
    declarado: deCentavos(lista.reduce((s, c) => s + aCentavos(c.montoDeclarado), 0n)),
    ultimaFecha: lista.reduce((m, c) => (c.fecha > m ? c.fecha : m), lista[0].fecha),
  }));
}

/** Monto de la API → texto editable con coma decimal ("1000.50" → "1000,50"). */
export const montoEditable = (m: string) => m.replace(".", ",");

type CuotaDelPlan = { numero: number; monto: string; disparadorTipo: DisparadorTipo | (string & {}); disparadorValor?: unknown };

/**
 * RF-7: el plan en curso completo para la API. Las cuotas que ya no se
 * editan (pagadas o en validación) conservan su número; las editadas ocupan
 * los números libres, en el orden en que están en pantalla.
 */
export function planConFijas(fijas: CuotaDelPlan[], editadas: CuotaDelPlan[]) {
  const total = fijas.length + editadas.length;
  const porNumero = new Map(fijas.map((c) => [c.numero, c]));
  const pendientes = [...editadas];
  const plan: { numero: number; monto: string; disparadorTipo: string; disparadorValor?: Record<string, unknown> }[] = [];
  for (let n = 1; plan.length < total; n++) {
    const c = porNumero.get(n) ?? pendientes.shift();
    if (!c) break;
    const valor = c.disparadorValor as Record<string, unknown> | null | undefined;
    plan.push({ numero: n, monto: c.monto, disparadorTipo: c.disparadorTipo, ...(valor ? { disparadorValor: valor } : {}) });
  }
  return plan;
}

export const sumaDeMontos = (montos: string[]) => deCentavos(montos.reduce((s, m) => s + aCentavos(m), 0n));
