// Spec 006: reglas de pantalla del cronograma, espejo de las del backend.
import type { Modalidad, TareaGantt, Turno } from "@/lib/api/tipos";

export const NOMBRE_MODALIDAD: Record<Modalidad, string> = {
  DIA_COMPLETO: "Día completo",
  TURNO_MANANA: "Turno mañana",
  TURNO_TARDE: "Turno tarde",
};

export const NOMBRE_TURNO: Record<Turno, string> = { M: "Mañana", T: "Tarde", S: "Sábado" };

export const NOMBRE_DESPLAZAMIENTO = {
  DEPENDENCIA: "Espera a su predecesora",
  MATERIALES: "Espera la entrega de materiales",
  RESTRICCION: "Movida a mano",
} as const;

export const NOMBRE_LINEA_BASE = {
  INICIO: "Inicio de obra",
  SUSPENSION: "Reanudación tras suspensión",
  ADICIONAL: "Adicional",
} as const;

/** Día "AAAA-MM-DD" sin zona horaria. */
const fecha = (d: string) => new Date(`${d}T00:00:00Z`);
const texto = (d: Date) => d.toISOString().slice(0, 10);

export function sumarDias(d: string, n: number): string {
  const x = fecha(d);
  x.setUTCDate(x.getUTCDate() + n);
  return texto(x);
}

/** Días entre dos fechas (b − a). */
export const diasEntre = (a: string, b: string) => Math.round((fecha(b).getTime() - fecha(a).getTime()) / 86_400_000);

/** 0 = domingo … 6 = sábado. */
export const diaSemana = (d: string) => fecha(d).getUTCDay();

const CORTO = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
/** "Lun 01/03". */
export const diaCorto = (d: string) => `${CORTO[diaSemana(d)]} ${d.slice(8, 10)}/${d.slice(5, 7)}`;

/** Lunes de la semana del día. */
export function lunesDe(d: string): string {
  const s = diaSemana(d);
  return sumarDias(d, s === 0 ? -6 : 1 - s);
}

/** Días corridos del rango, ambos incluidos. */
export function diasDelRango(desde: string, hasta: string): string[] {
  const dias: string[] = [];
  for (let d = desde; d <= hasta; d = sumarDias(d, 1)) dias.push(d);
  return dias;
}

/**
 * Rango visible del Gantt: del primer inicio (o el inicio previsto) al
 * último fin, con un margen, empezando en lunes.
 */
export function rangoDelGantt(
  inicioPrevisto: string,
  tareas: Pick<TareaGantt, "inicio" | "fin">[],
  margen = 7,
): { desde: string; hasta: string } {
  const inicios = tareas.map((t) => t.inicio).filter((d): d is string => Boolean(d));
  const fines = tareas.map((t) => t.fin).filter((d): d is string => Boolean(d));
  const desde = lunesDe([inicioPrevisto, ...inicios].sort()[0]);
  const ultimo = [desde, ...fines].sort().at(-1) as string;
  return { desde, hasta: sumarDias(ultimo, margen) };
}

/** Horas con dos decimales a texto: "8 h", "2,5 h". */
export function horasTexto(horas: string | number | null): string {
  if (horas === null || horas === "") return "Sin duración";
  const n = Number(horas);
  return `${n.toLocaleString("es-AR", { maximumFractionDigits: 2 })} h`;
}

/** Jornadas de 8 h, como en el presupuesto: "2,5 jornadas". */
export function jornadasTexto(horas: string | null): string {
  if (!horas) return "Sin duración";
  const j = Number(horas) / 8;
  return `${j.toLocaleString("es-AR", { maximumFractionDigits: 2 })} ${j === 1 ? "jornada" : "jornadas"}`;
}

/** Desvío contra la línea base, en días de obra. */
export function desvioTexto(dias: number | null): string | null {
  if (dias === null || dias === 0) return dias === 0 ? "En fecha" : null;
  const n = Math.abs(dias);
  return `${n} ${n === 1 ? "día" : "días"} ${dias > 0 ? "de atraso" : "de adelanto"}`;
}

/** Validación del campo de duración (horas, hasta 2 decimales, > 0). */
export function validarHoras(valor: string): string | null {
  const v = valor.trim().replace(",", ".");
  if (!v) return null;
  if (!/^\d{1,4}(\.\d{1,2})?$/.test(v) || Number(v) <= 0) return "Horas mayores a cero, con hasta 2 decimales.";
  return null;
}

/** Normaliza "2,5" → "2.5" para la API. */
export const horasParaApi = (valor: string) => valor.trim().replace(",", ".");

/**
 * Al arrastrar una barra: el día bajo el puntero. `columna` es el índice de
 * día en la grilla; se acota al rango.
 */
export function diaEnColumna(desde: string, columna: number, totalDias: number): string {
  return sumarDias(desde, Math.max(0, Math.min(totalDias - 1, Math.round(columna))));
}

/**
 * Al estirar una barra: horas nuevas a partir de días de obra ganados o
 * perdidos (8 h por día de obra en día completo, 4 h en un turno).
 */
export function horasAlEstirar(horas: string | null, deltaDias: number, modalidad: Modalidad): string | null {
  const porDia = modalidad === "DIA_COMPLETO" ? 8 : 4;
  const actual = horas ? Number(horas) : 0;
  const nueva = Math.max(porDia, Math.round((actual + deltaDias * porDia) * 100) / 100);
  return nueva === actual ? null : nueva.toFixed(2);
}

/** Agrupa las tareas por etapa, en el orden de las etapas. */
export function porEtapa<E extends { id: string }, T extends { etapaId: string }>(
  etapas: E[],
  tareas: T[],
): { etapa: E; tareas: T[] }[] {
  return etapas.map((etapa) => ({ etapa, tareas: tareas.filter((t) => t.etapaId === etapa.id) }));
}

/** Texto de un conflicto de contratista (CA-5.3). */
export function textoConflicto(c: { fecha: string; turno: Turno; obra?: string; tarea?: string; tareaAjena?: string }) {
  const donde = c.obra ? `en la obra «${c.obra}»` : "en otra obra";
  return `${diaCorto(c.fecha)}, ${NOMBRE_TURNO[c.turno].toLowerCase()}: el contratista ya está ${donde}${
    c.tareaAjena ? ` («${c.tareaAjena}»)` : ""
  }.`;
}
