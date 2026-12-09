// Spec 005: reglas de pantalla de obras, espejo de las del backend.
import type { EstadoObra } from "@/lib/api/tipos";

export const NOMBRE_ESTADO_OBRA: Record<EstadoObra, string> = {
  PENDIENTE_DE_INICIO: "Pendiente de inicio",
  EN_CURSO: "En curso",
  SUSPENDIDA: "Suspendida",
  FINALIZADA: "Finalizada",
  EN_GARANTIA: "En garantía",
  CERRADA: "Cerrada",
  CANCELADA: "Cancelada",
};

export const NOMBRE_PESTANA = {
  RESUMEN: "Resumen",
  PRESUPUESTO: "Presupuesto",
  DISENO: "Diseño",
  CRONOGRAMA: "Cronograma",
  TAREAS: "Tareas",
  FOTOS: "Fotos",
  PAGOS: "Pagos",
  MATERIALES: "Materiales",
  INCIDENCIAS: "Incidencias",
  DOCUMENTOS: "Documentos",
  CHAT: "Chat",
} as const;
export type Pestana = keyof typeof NOMBRE_PESTANA;

export type AccionObra = "iniciar" | "suspender" | "reanudar" | "cancelar";

/** Las transiciones de la Arquitecta en esta spec (estados.md; finalizar es de la 019). */
const ACCIONES: Partial<Record<EstadoObra, AccionObra[]>> = {
  PENDIENTE_DE_INICIO: ["iniciar", "cancelar"],
  EN_CURSO: ["suspender", "cancelar"],
  SUSPENDIDA: ["reanudar", "cancelar"],
};

export function accionesDisponibles(estado: EstadoObra): AccionObra[] {
  return ACCIONES[estado] ?? [];
}

/** El checklist de una obra cancelada o cerrada no cambia. */
export const checklistEditable = (estado: EstadoObra) => estado !== "CANCELADA" && estado !== "CERRADA";

export function agruparPorAmbiente<T extends { ambiente: string }>(items: T[]): [string, T[]][] {
  const grupos = new Map<string, T[]>();
  for (const i of items) grupos.set(i.ambiente, [...(grupos.get(i.ambiente) ?? []), i]);
  return [...grupos.entries()];
}

export function progresoChecklist(items: { estado: "PENDIENTE" | "COMPLETO" }[]) {
  return { completos: items.filter((i) => i.estado === "COMPLETO").length, total: items.length };
}

/** CA-4.2: al menos medidas o modelo. */
export function validarCompletado(c: { medidas: string; modelo: string }): string | null {
  return c.medidas.trim() || c.modelo.trim() ? null : "Indicá las medidas o el modelo.";
}

export const DIAS = ["LUN", "MAR", "MIE", "JUE", "VIE", "SAB", "DOM"] as const;
export type Dia = (typeof DIAS)[number];
export const NOMBRE_DIA: Record<Dia, string> = {
  LUN: "Lun",
  MAR: "Mar",
  MIE: "Mié",
  JUE: "Jue",
  VIE: "Vie",
  SAB: "Sáb",
  DOM: "Dom",
};

/** CA-2.3: una franja horaria permitida. */
export function validarFranja(f: { dias: Dia[]; desde: string; hasta: string }): string | null {
  if (!f.dias.length) return "Elegí al menos un día.";
  if (!(f.desde < f.hasta)) return "«Hasta» tiene que ser después de «desde».";
  return null;
}

export function textoSaldo(sentido: "DEVOLVER" | "COBRAR" | "SALDADO"): string {
  if (sentido === "DEVOLVER") return "A devolver al cliente";
  if (sentido === "COBRAR") return "A cobrar al cliente";
  return "Sin saldo";
}

/**
 * T036: qué falta para saldar una liquidación confirmada. Si el cliente
 * debe, paga la cuota «Saldo por cancelación»; si el estudio devuelve,
 * Administración registra la devolución.
 */
export function pendienteDeLiquidacion(l: {
  estado: "PROPUESTA" | "CONFIRMADA" | "SALDADA";
  sentido: "DEVOLVER" | "COBRAR" | "SALDADO";
}): string | null {
  if (l.estado !== "CONFIRMADA") return null;
  return l.sentido === "COBRAR"
    ? "Se generó la cuota «Saldo por cancelación»: el cliente la paga desde Mis pagos."
    : "Falta registrar la devolución al cliente.";
}

/** T027: el avance contado al cliente, sin jerga. */
export function avanceParaCliente(avancePct: string | null): string {
  if (avancePct === null) return "Todavía no arrancó el avance de tu obra";
  return `Tu obra va al ${Math.floor(Number(avancePct))}%`;
}

/** CA-2.4: solo los campos que cambiaron (el backend registra cada uno en el historial). */
export function cambiosDeFicha<T extends Record<string, unknown>>(antes: Partial<T>, despues: T): Partial<T> {
  const cambios: Partial<T> = {};
  for (const k of Object.keys(despues) as (keyof T)[])
    if (JSON.stringify(antes[k] ?? null) !== JSON.stringify(despues[k] ?? null)) cambios[k] = despues[k];
  return cambios;
}

/** «Plomería, electricidad» → ["Plomería", "electricidad"], sin vacíos ni repetidos. */
export function listaDeTexto(texto: string): string[] {
  return [...new Set(texto.split(/[,\n]/).map((t) => t.trim()).filter(Boolean))];
}

export const NOMBRE_CAMPO_FICHA: Record<string, string> = {
  direccion: "Dirección",
  superficieTotal: "Superficie total",
  superficieIntervenir: "Superficie a intervenir",
  tipoInmueble: "Tipo de inmueble",
  piso: "Piso",
  ascensor: "Ascensor",
  estructura: "Estructura",
  estadoPrevio: "Estado previo",
  servicios: "Servicios",
  acopio: "Acopio y descarga",
  horariosPermitidos: "Horarios permitidos",
  franjasRuido: "Horarios de ruido",
  reglamento: "Reglamento del edificio",
  gremios: "Gremios",
  permisos: "Permisos",
  mesesGarantia: "Meses de garantía",
  adjuntos: "Adjunto",
};

/**
 * CA-5.2: el backend indica dónde se resuelve cada condición
 * (`/obras/{id}/cronograma`); en la web eso es una pestaña de la carpeta.
 */
export function enlaceDeCondicion(enlace: string): string {
  const m = /^\/obras\/([^/]+)\/([a-z-]+)$/.exec(enlace);
  if (!m) return enlace;
  const pestana = m[2] === "diseno" ? "DISENO" : m[2].toUpperCase();
  return pestana in NOMBRE_PESTANA ? `/obras/${m[1]}?pestana=${pestana}` : enlace;
}

/** T027: el estado de la obra en palabras del cliente. */
export function estadoParaCliente(estado: EstadoObra): string {
  switch (estado) {
    case "PENDIENTE_DE_INICIO":
      return "Estamos preparando todo para empezar.";
    case "EN_CURSO":
      return "Tu obra está en marcha.";
    case "SUSPENDIDA":
      return "La obra está en pausa por ahora. Te avisamos cuando se retome.";
    case "FINALIZADA":
      return "¡Terminamos! Estamos cerrando los últimos detalles.";
    case "EN_GARANTIA":
      return "Tu obra está terminada y en garantía.";
    case "CERRADA":
      return "Tu obra está terminada.";
    case "CANCELADA":
      return "La obra se canceló.";
  }
}
