// Spec 010 RF-8 y RF-9: cuentas del pago a un contratista en centavos exactos
// (Const.: montos exactos) y armado del pedido. Es una vista previa: la API
// vuelve a validar y calcula el monto que vale.
import type { AltaAnticipo, AltaPagoContratista, MedioPagoContratista, MisCobros, PropuestaPagoContratista } from "@/lib/api/tipos";
import { montoEditable, validarMontoPositivo } from "@/lib/cobros";
import { aCentavos, aDecimalApi, deCentavos } from "@/lib/presupuestos";

export const NOMBRE_MEDIO: Record<MedioPagoContratista, string> = {
  TRANSFERENCIA: "Transferencia",
  EFECTIVO: "Efectivo",
};

/** Motivos de DESCUENTO_INVALIDO (`detalle.motivo`) en lenguaje llano. */
export const TEXTO_MOTIVO_DESCUENTO: Record<string, string> = {
  EXCEDE_SALDO: "Supera lo que queda del anticipo.",
  EXCEDE_TOTAL: "Los descuentos superan el total de las tareas.",
  DE_OTRO_CONTRATISTA: "Ese anticipo es de otro contratista.",
  MONTO_INVALIDO: "Tiene que ser mayor a cero.",
};

/** Suma exacta de montos de la API ("1500.50"). */
export const sumar = (montos: readonly string[]) => deCentavos(montos.reduce((s, m) => s + aCentavos(m), 0n));

/** CA-8.2: total de las tareas elegidas menos lo descontado de anticipos. */
export function montoDelPago(totalTareas: string, descontado: readonly string[]): string {
  return deCentavos(aCentavos(totalTareas) - aCentavos(sumar(descontado)));
}

/** La propuesta de la API (CA-9.2) como textos editables, por anticipo. */
export function descuentosEditables(p: Pick<PropuestaPagoContratista, "descuentos">): Record<string, string> {
  return Object.fromEntries(p.descuentos.map((d) => [d.anticipoId, montoEditable(d.monto)]));
}

export type ErroresPago = { tareas?: string; fecha?: string; comprobante?: string; descuentos?: string } & {
  /** Por anticipo: `porAnticipo[anticipoId]`. */
  porAnticipo?: Record<string, string>;
};

/**
 * Arma `POST /pagos-contratistas` con lo que se ve en pantalla. Los descuentos
 * vacíos o en cero no se mandan; cada uno no supera el saldo de su anticipo
 * y la suma no supera el total (CA-9.2). Con monto mayor que 0 hace falta el
 * comprobante (CA-8.2, H21). La fecha no puede ser futura.
 */
export function armarPago(o: {
  id: string;
  contratistaId: string;
  tareas: readonly { tareaId: string; monto: string }[];
  anticipos: readonly { id: string; saldo: string }[];
  descuentos: Readonly<Record<string, string>>;
  medio: MedioPagoContratista;
  fecha: string;
  comprobanteId: string | null;
  hoy: string;
}): { cuerpo: AltaPagoContratista; total: string; descontado: string; monto: string } | { errores: ErroresPago } {
  const errores: ErroresPago = {};
  const porAnticipo: Record<string, string> = {};
  if (!o.tareas.length) errores.tareas = "Elegí al menos una tarea.";
  const total = sumar(o.tareas.map((t) => t.monto));
  const saldos = new Map(o.anticipos.map((a) => [a.id, a.saldo]));

  const descuentos: { anticipoId: string; monto: string }[] = [];
  for (const [anticipoId, texto] of Object.entries(o.descuentos)) {
    const m = aDecimalApi(texto);
    if (m === null) continue;
    if (m === undefined) {
      porAnticipo[anticipoId] = "Escribí un monto, por ejemplo 15.000,50.";
      continue;
    }
    if (aCentavos(m) === 0n) continue;
    const saldo = saldos.get(anticipoId);
    if (saldo === undefined) porAnticipo[anticipoId] = TEXTO_MOTIVO_DESCUENTO.DE_OTRO_CONTRATISTA;
    else if (aCentavos(m) > aCentavos(saldo)) porAnticipo[anticipoId] = TEXTO_MOTIVO_DESCUENTO.EXCEDE_SALDO;
    else descuentos.push({ anticipoId, monto: m });
  }
  const descontado = sumar(descuentos.map((d) => d.monto));
  if (aCentavos(descontado) > aCentavos(total)) errores.descuentos = TEXTO_MOTIVO_DESCUENTO.EXCEDE_TOTAL;
  const monto = montoDelPago(total, descuentos.map((d) => d.monto));

  if (!/^\d{4}-\d{2}-\d{2}$/.test(o.fecha)) errores.fecha = "Elegí la fecha del pago.";
  else if (o.fecha > o.hoy) errores.fecha = "La fecha no puede ser futura.";
  if (aCentavos(monto) > 0n && !o.comprobanteId) errores.comprobante = "Subí el comprobante de la transferencia o el recibo firmado.";

  if (Object.keys(porAnticipo).length) errores.porAnticipo = porAnticipo;
  if (Object.keys(errores).length) return { errores };
  return {
    cuerpo: {
      id: o.id,
      contratistaId: o.contratistaId,
      tareaIds: o.tareas.map((t) => t.tareaId),
      descuentos,
      medio: o.medio,
      fecha: o.fecha,
      ...(o.comprobanteId ? { comprobanteId: o.comprobanteId } : {}),
    },
    total,
    descontado,
    monto,
  };
}

/**
 * Lo que se ve mientras se arma el pago: total de las tareas elegidas, lo
 * descontado (solo los montos que se pueden leer) y el monto resultante.
 * Puede dar negativo si los descuentos superan el total: `armarPago` lo frena.
 */
export function resumenPago(tareas: readonly { monto: string }[], descuentos: Readonly<Record<string, string>>) {
  const total = sumar(tareas.map((t) => t.monto));
  const legibles = Object.values(descuentos)
    .map((t) => aDecimalApi(t))
    .filter((m): m is string => typeof m === "string");
  const descontado = sumar(legibles);
  return { total, descontado, monto: montoDelPago(total, legibles) };
}

export type ErroresAnticipo = { contratista?: string; obra?: string; monto?: string; fecha?: string; comprobante?: string; nota?: string };

/**
 * Arma `POST /anticipos` (CA-9.1): contratista, obra, tarea opcional, monto
 * mayor que cero, fecha no futura y comprobante obligatorio. La API valida
 * además que la obra y la tarea sean del contratista.
 */
export function armarAnticipo(o: {
  id: string;
  contratistaId: string;
  obraId: string;
  tareaId: string;
  monto: string;
  medio: MedioPagoContratista;
  fecha: string;
  comprobanteId: string | null;
  nota: string;
  hoy: string;
}): { cuerpo: AltaAnticipo } | { errores: ErroresAnticipo } {
  const errores: ErroresAnticipo = {};
  if (!o.contratistaId) errores.contratista = "Elegí el contratista.";
  if (!o.obraId) errores.obra = "Elegí la obra.";
  const m = validarMontoPositivo(o.monto);
  if ("error" in m) errores.monto = m.error;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(o.fecha)) errores.fecha = "Elegí la fecha del anticipo.";
  else if (o.fecha > o.hoy) errores.fecha = "La fecha no puede ser futura.";
  if (!o.comprobanteId) errores.comprobante = "Subí el comprobante de la transferencia o el recibo firmado.";
  const nota = o.nota.trim();
  if (nota.length > 300) errores.nota = "Hasta 300 caracteres.";
  if (Object.keys(errores).length || "error" in m) return { errores };
  return {
    cuerpo: {
      id: o.id,
      contratistaId: o.contratistaId,
      obraId: o.obraId,
      ...(o.tareaId ? { tareaId: o.tareaId } : {}),
      monto: m.monto,
      medio: o.medio,
      fecha: o.fecha,
      comprobanteId: o.comprobanteId!,
      ...(nota ? { nota } : {}),
    },
  };
}

/** CA-10.1: totales de la tabla de Mis cobros (aprobado, anticipos, pagado y saldo). */
export function totalesMisCobros(tareas: readonly Pick<MisCobros["tareas"][number], "aprobado" | "anticipos" | "pagado" | "saldo">[]) {
  return {
    aprobado: sumar(tareas.map((t) => t.aprobado)),
    anticipos: sumar(tareas.map((t) => t.anticipos)),
    pagado: sumar(tareas.map((t) => t.pagado)),
    saldo: sumar(tareas.map((t) => t.saldo)),
  };
}

/** "Juan Pérez"; los dados de baja llevan la marca (CA-8.5). */
export function nombreContratista(c: { nombre: string; apellido: string; estado?: string }): string {
  const n = `${c.nombre} ${c.apellido}`.trim();
  return c.estado === "BAJA" ? `${n} (dado de baja)` : n;
}
