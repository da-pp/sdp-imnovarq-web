// Spec 009: reglas de pantalla de materiales y entregas, espejo de las del
// backend (estados.md, plan §6.4). El backend decide; esto solo arma la pantalla.
import type {
  CompraMaterial,
  EntregaMaterialApi,
  EstadoEntrega,
  EstadoPedidoMaterial,
  ReceptorEntrega,
} from "@/lib/api/tipos";

export const NOMBRE_ESTADO_PEDIDO: Record<EstadoPedidoMaterial, string> = {
  PEDIDO: "Pedido",
  APROBADO: "Aprobado",
  RECHAZADO: "Rechazado",
  COMPRADO: "Comprado",
  ENTREGADO: "Entregado",
};

export const NOMBRE_ESTADO_ENTREGA: Record<EstadoEntrega, string> = {
  EN_TRANSITO: "En camino",
  RECIBIDO: "Recibido",
  CON_FALTANTES: "Con faltantes",
  CANCELADA: "Cancelada",
};

export const NOMBRE_RECEPTOR: Record<ReceptorEntrega, string> = {
  CONTRATISTA: "Contratista",
  ENCARGADO: "Encargado",
  CLIENTE: "Cliente",
  ARQUITECTA: "Arquitecta",
};

/** Línea de una entrega (la ven Arquitecta, Administración y contratista). */
export type LineaEntrega = {
  pedidoId: string;
  tareaId: string;
  material: string;
  cantidad: string;
  unidad: string | null;
  faltante: string | null;
  devolver: boolean;
};

/** La entrega con los campos que dependen de quién mira (plan §6.4). */
export type Entrega = EntregaMaterialApi & {
  tipo: EntregaMaterialApi["tipo"];
  fotos?: string[];
  pedidos?: LineaEntrega[];
  proveedor?: string | null;
  compraId?: string | null;
  origenEntregaId?: string | null;
  fueraReglamento?: boolean;
  motivoFueraReglamento?: string | null;
  motivoCancelacion?: string | null;
  factura?: { archivoId: string; nombre: string; mime: string } | null;
};

/** "9 a 12 h", "9:30 a 12 h"; sin franja, cadena vacía. */
export function textoFranja(desde: string | null, hasta: string | null): string {
  if (!desde || !hasta) return "";
  const h = (x: string) => {
    const [hh, mm] = x.split(":");
    return mm === "00" ? String(Number(hh)) : `${Number(hh)}:${mm}`;
  };
  return `${h(desde)} a ${h(hasta)} h`;
}

const DIAS = ["DOM", "LUN", "MAR", "MIE", "JUE", "VIE", "SAB"] as const;
export type HorarioPermitido = { dias: readonly string[]; desde: string; hasta: string };
export type Ventana = { desde: string; hasta: string };

/** Ventanas permitidas del día de `fecha` ("AAAA-MM-DD"), unidas si se tocan. */
export function franjasDelDia(fecha: string, horarios: readonly HorarioPermitido[] | null): Ventana[] {
  const dia = DIAS[new Date(`${fecha}T00:00:00Z`).getUTCDay()];
  const del = (horarios ?? [])
    .filter((h) => h.dias.includes(dia))
    .map((h) => ({ desde: h.desde, hasta: h.hasta }))
    .sort((a, b) => a.desde.localeCompare(b.desde));
  const unidas: Ventana[] = [];
  for (const v of del) {
    const u = unidas.at(-1);
    if (u && v.desde <= u.hasta) {
      if (v.hasta > u.hasta) u.hasta = v.hasta;
    } else unidas.push({ ...v });
  }
  return unidas;
}

/** CA-6.3: sin horarios cargados no restringe. Sirve para advertir antes de enviar. */
export function dentroDelReglamento(
  fecha: string,
  desde: string,
  hasta: string,
  horarios: readonly HorarioPermitido[] | null,
): boolean {
  if (!horarios || horarios.length === 0) return true;
  return franjasDelDia(fecha, horarios).some((v) => v.desde <= desde && hasta <= v.hasta);
}

/**
 * Cuerpo de la recepción: Recibido si no hay faltantes; si hay, Con faltantes
 * (CA-4.2, 4.3). En una compra directa, que no tiene pedidos, el faltante es
 * texto libre (`libre`, CA-7.1).
 */
export function armarRecepcion(o: {
  version: number;
  fotoIds: string[];
  faltantes: Record<string, { detalle: string; devolver?: boolean } | undefined>;
  libre?: string;
}) {
  const faltantes: { pedidoId?: string; detalle: string; devolver?: boolean }[] = o.libre?.trim()
    ? [{ detalle: o.libre.trim() }]
    : Object.entries(o.faltantes)
        .filter(([, f]) => f && f.detalle.trim())
        .map(([pedidoId, f]) => ({ pedidoId, detalle: f!.detalle.trim(), devolver: f!.devolver ?? false }));
  return faltantes.length
    ? { version: o.version, resultado: "CON_FALTANTES" as const, fotoIds: o.fotoIds, faltantes }
    : { version: o.version, resultado: "RECIBIDO" as const, fotoIds: o.fotoIds };
}

/** Lo que falta para poder enviar la recepción; null si se puede. */
export function faltaParaRecibir(r: ReturnType<typeof armarRecepcion>): string | null {
  if (r.resultado === "RECIBIDO" && r.fotoIds.length === 0) return "Sacá al menos una foto de lo que llegó.";
  return null;
}

/**
 * Quién puede marcar la recepción (CA-4.1): la Arquitecta; el contratista
 * (la API solo le muestra las entregas de sus tareas o donde recibe); el
 * cliente o su contacto si recibe el cliente o es su compra directa.
 */
export function puedeRecibir(
  e: Pick<Entrega, "estado" | "recibe" | "receptorUsuarioId" | "tipo">,
  yo: { perfil: string; id: string },
): boolean {
  if (e.estado !== "EN_TRANSITO") return false;
  if (yo.perfil === "ARQUITECTA" || yo.perfil === "CONTRATISTA") return true;
  if (yo.perfil === "CLIENTE" || yo.perfil === "CONTACTO") return e.recibe === "CLIENTE" || e.tipo === "DIRECTA";
  return false;
}

/** Totales por moneda: nunca suma ARS con USD (CA-3.5). */
export function totalesPorMoneda(compras: readonly Pick<CompraMaterial, "monto" | "moneda">[]) {
  const t: Partial<Record<CompraMaterial["moneda"], number>> = {};
  for (const c of compras) t[c.moneda] = (t[c.moneda] ?? 0) + Math.round(Number(c.monto) * 100);
  return Object.entries(t).map(([moneda, centavos]) => ({
    moneda: moneda as CompraMaterial["moneda"],
    total: (centavos! / 100).toFixed(2),
  }));
}

/** "$ 125.000,50" o "US$ 300,00". */
export function textoMonto(monto: string, moneda: CompraMaterial["moneda"]): string {
  const n = Number(monto).toLocaleString("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `${moneda === "USD" ? "US$" : "$"} ${n}`;
}

/** Pedidos aprobados de una sola obra, para registrar la compra (CA-3.3). */
export function compraValida(seleccion: readonly { obraId: string; estado: EstadoPedidoMaterial }[]): string | null {
  if (seleccion.length === 0) return "Elegí al menos un pedido.";
  if (seleccion.some((p) => p.estado !== "APROBADO")) return "Solo se compran pedidos aprobados.";
  if (new Set(seleccion.map((p) => p.obraId)).size > 1) return "Una compra es de una sola obra.";
  return null;
}
