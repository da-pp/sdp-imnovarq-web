// Spec 011: caja chica. Cuentas en centavos exactos (Const.: montos exactos),
// textos y armado de pedidos. Es una vista previa: la API vuelve a validar,
// calcula el saldo y decide los permisos (`puedo`).
import { ErrorApi } from "@/lib/api/errores";
import type {
  AltaAmpliacionCajaChica,
  AltaFondoCajaChica,
  AltaGastoCajaChica,
  AltaReintegroCajaChica,
  EstadoGastoCajaChica,
  EstadoObra,
  MedioReintegroCajaChica,
} from "@/lib/api/tipos";
import { validarMontoPositivo } from "@/lib/cobros";
import { aCentavos, deCentavos } from "@/lib/presupuestos";

export const NOMBRE_ESTADO_GASTO: Record<EstadoGastoCajaChica, string> = {
  CARGADO: "Cargado",
  APROBADO: "Aprobado",
  RECHAZADO: "Rechazado",
  REINTEGRADO: "Reintegrado",
};

export const NOMBRE_MEDIO_REINTEGRO: Record<MedioReintegroCajaChica, string> = {
  TRANSFERENCIA: "Transferencia",
  EFECTIVO: "Efectivo",
};

/** CA-1.4 y CA-2.4: estados de la obra que admiten asignar, ampliar y cargar. */
export const ESTADOS_CON_CARGA: readonly EstadoObra[] = ["PENDIENTE_DE_INICIO", "EN_CURSO", "SUSPENDIDA"];

/** Suma exacta de montos de la API ("1500.50"). */
export const sumarMontos = (montos: readonly string[]) => deCentavos(montos.reduce((s, m) => s + aCentavos(m), 0n));

/** Regla 4: un saldo negativo indica que el responsable puso plata propia. */
export const saldoNegativo = (saldo: string) => aCentavos(saldo) < 0n;

/** Saldo que quedaría después de cargar un gasto de `monto`. */
export const saldoTras = (saldo: string, monto: string) => deCentavos(aCentavos(saldo) - aCentavos(monto));

/** CA-2.3: el gasto deja el saldo negativo (la API guarda igual, con advertencia). */
export const superaSaldo = (saldo: string, monto: string) => saldoNegativo(saldoTras(saldo, monto));

/** H6: el reintegro devuelve exactamente la suma de los gastos elegidos. */
export function totalReintegro(gastos: readonly { id: string; monto: string }[], elegidos: readonly string[]): string {
  return sumarMontos(gastos.filter((g) => elegidos.includes(g.id)).map((g) => g.monto));
}

/** "Ana Gómez". */
export const nombrePersona = (p: { nombre: string; apellido: string }) => `${p.nombre} ${p.apellido}`.trim();

/** Obras a las que Administración puede asignar un fondo: estado con carga y sin fondo (CA-1.3, CA-1.4). */
export function obrasSinFondo<O extends { id: string; estado: EstadoObra }>(obras: readonly O[], conFondo: readonly string[]): O[] {
  return obras.filter((o) => ESTADOS_CON_CARGA.includes(o.estado) && !conFondo.includes(o.id));
}

/** CA-1.3: el 409 FONDO_EXISTENTE trae el fondo para ofrecer ampliarlo. */
export function fondoExistente(e: unknown): string | null {
  if (!(e instanceof ErrorApi) || e.codigo !== "FONDO_EXISTENTE") return null;
  const id = (e.problema.detalle as { fondoId?: unknown } | undefined)?.fondoId;
  return typeof id === "string" ? id : null;
}

const fechaInvalida = (fecha: string, hoy: string, falta: string) =>
  !/^\d{4}-\d{2}-\d{2}$/.test(fecha) ? falta : fecha > hoy ? "La fecha no puede ser futura." : undefined;

const sinErrores = (errores: Record<string, string | undefined>) => Object.values(errores).every((v) => !v);

const limpio = <E extends Record<string, string | undefined>>(e: E) =>
  Object.fromEntries(Object.entries(e).filter(([, v]) => v)) as E;

export type ErroresFondo = { obra?: string; responsable?: string; monto?: string; fecha?: string; comprobante?: string };

/** CA-1.1: `POST /caja-chica/fondos`. Comprobante obligatorio y fecha no futura (H7). */
export function armarFondo(o: {
  id: string;
  obraId: string;
  responsableId: string;
  monto: string;
  fecha: string;
  comprobanteId: string | null;
  hoy: string;
}): { cuerpo: AltaFondoCajaChica } | { errores: ErroresFondo } {
  const m = validarMontoPositivo(o.monto);
  const errores: ErroresFondo = {
    obra: o.obraId ? undefined : "Elegí la obra.",
    responsable: o.responsableId ? undefined : "Elegí el responsable.",
    monto: "error" in m ? m.error : undefined,
    fecha: fechaInvalida(o.fecha, o.hoy, "Elegí la fecha de entrega."),
    comprobante: o.comprobanteId ? undefined : "Subí el comprobante de la entrega.",
  };
  if (!sinErrores(errores) || "error" in m) return { errores: limpio(errores) };
  return {
    cuerpo: {
      id: o.id,
      obraId: o.obraId,
      responsableId: o.responsableId,
      monto: m.monto,
      fecha: o.fecha,
      comprobanteId: o.comprobanteId!,
    },
  };
}

export type ErroresAmpliacion = { monto?: string; fecha?: string; comprobante?: string; nota?: string };

/** CA-1.2: `POST /caja-chica/fondos/{id}/ampliaciones`. */
export function armarAmpliacion(o: {
  id: string;
  monto: string;
  fecha: string;
  comprobanteId: string | null;
  nota: string;
  hoy: string;
}): { cuerpo: AltaAmpliacionCajaChica } | { errores: ErroresAmpliacion } {
  const m = validarMontoPositivo(o.monto);
  const nota = o.nota.trim();
  const errores: ErroresAmpliacion = {
    monto: "error" in m ? m.error : undefined,
    fecha: fechaInvalida(o.fecha, o.hoy, "Elegí la fecha de entrega."),
    comprobante: o.comprobanteId ? undefined : "Subí el comprobante de la entrega.",
    nota: nota.length > 300 ? "Hasta 300 caracteres." : undefined,
  };
  if (!sinErrores(errores) || "error" in m) return { errores: limpio(errores) };
  return {
    cuerpo: { id: o.id, monto: m.monto, fecha: o.fecha, comprobanteId: o.comprobanteId!, ...(nota ? { nota } : {}) },
  };
}

export type ErroresGasto = { concepto?: string; monto?: string; fecha?: string; proveedor?: string; recibo?: string };

/** CA-2.1: `POST /caja-chica/fondos/{id}/gastos`. Sin recibo no hay gasto (regla 1). */
export function armarGasto(o: {
  id: string;
  concepto: string;
  monto: string;
  fecha: string;
  proveedor: string;
  reciboId: string | null;
  hoy: string;
}): { cuerpo: AltaGastoCajaChica } | { errores: ErroresGasto } {
  const m = validarMontoPositivo(o.monto);
  const concepto = o.concepto.trim();
  const proveedor = o.proveedor.trim();
  const errores: ErroresGasto = {
    concepto: !concepto ? "Contá en qué se gastó." : concepto.length > 200 ? "Hasta 200 caracteres." : undefined,
    monto: "error" in m ? m.error : undefined,
    fecha: fechaInvalida(o.fecha, o.hoy, "Elegí la fecha del gasto."),
    proveedor: !proveedor ? "Escribí dónde se compró." : proveedor.length > 200 ? "Hasta 200 caracteres." : undefined,
    recibo: o.reciboId ? undefined : "Sacale una foto al recibo o ticket.",
  };
  if (!sinErrores(errores) || "error" in m) return { errores: limpio(errores) };
  return { cuerpo: { id: o.id, concepto, monto: m.monto, fecha: o.fecha, proveedor, reciboId: o.reciboId! } };
}

export type ErroresReintegro = { gastos?: string; fecha?: string; comprobante?: string };

/** CA-4.1 y H6: `POST /caja-chica/fondos/{id}/reintegros`, por la suma exacta de los gastos elegidos. */
export function armarReintegro(o: {
  id: string;
  gastoIds: readonly string[];
  medio: MedioReintegroCajaChica;
  fecha: string;
  comprobanteId: string | null;
  hoy: string;
}): { cuerpo: AltaReintegroCajaChica } | { errores: ErroresReintegro } {
  const errores: ErroresReintegro = {
    gastos: !o.gastoIds.length ? "Elegí al menos un gasto aprobado." : o.gastoIds.length > 100 ? "Hasta 100 gastos por reintegro." : undefined,
    fecha: fechaInvalida(o.fecha, o.hoy, "Elegí la fecha del reintegro."),
    comprobante: o.comprobanteId ? undefined : "Subí el comprobante de la transferencia o el recibo firmado.",
  };
  if (!sinErrores(errores)) return { errores: limpio(errores) };
  return { cuerpo: { id: o.id, gastoIds: [...o.gastoIds], medio: o.medio, fecha: o.fecha, comprobanteId: o.comprobanteId! } };
}

/** H2: rechazar exige motivo; aprobar lo acepta opcional. */
export function armarRevision(
  accion: "aprobar" | "rechazar",
  version: number,
  motivo: string,
): { cuerpo: { version: number; motivo?: string } } | { error: string } {
  const m = motivo.trim();
  if (accion === "rechazar" && !m) return { error: "Contá por qué lo rechazás." };
  if (m.length > 2000) return { error: "Hasta 2000 caracteres." };
  return { cuerpo: { version, ...(m ? { motivo: m } : {}) } };
}

/** Nombre del CSV de la rendición: el de `Content-Disposition` o `caja-chica-<obraId>-<hoy>.csv`. */
export function nombreCsv(disposicion: string | null, obraId: string, hoy: string): string {
  const m = disposicion ? /filename="?([^";]+)"?/i.exec(disposicion) : null;
  return m?.[1] ?? `caja-chica-${obraId}-${hoy}.csv`;
}
