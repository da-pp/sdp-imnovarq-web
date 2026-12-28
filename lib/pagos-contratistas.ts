// Spec 010 RF-8 y RF-9: cuentas del pago a un contratista en centavos exactos
// (Const.: montos exactos) y armado del pedido. Es una vista previa: la API
// vuelve a validar y calcula el monto que vale.
import type { AltaPagoContratista, MedioPagoContratista, PropuestaPagoContratista } from "@/lib/api/tipos";
import { montoEditable } from "@/lib/cobros";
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
