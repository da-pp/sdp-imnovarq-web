import { ErrorApi } from "./api/errores";
import type { MotivoCita, Superposicion } from "./api/tipos";

/** Vistas de la agenda (CA-4.5). La semana empieza el lunes. */
export type Vista = "dia" | "semana" | "mes";
export type Rango = { desde: Date; hasta: Date };

const inicioDelDia = (f: Date) => new Date(f.getFullYear(), f.getMonth(), f.getDate());
const sumarDias = (f: Date, n: number) => new Date(f.getFullYear(), f.getMonth(), f.getDate() + n);
/** Lunes de la semana de `f` (domingo pertenece a la semana anterior). */
const lunes = (f: Date) => sumarDias(inicioDelDia(f), -((f.getDay() + 6) % 7));

export function rangoDeVista(vista: Vista, fecha: Date): Rango {
  if (vista === "dia") {
    const desde = inicioDelDia(fecha);
    return { desde, hasta: sumarDias(desde, 1) };
  }
  if (vista === "semana") {
    const desde = lunes(fecha);
    return { desde, hasta: sumarDias(desde, 7) };
  }
  const primero = new Date(fecha.getFullYear(), fecha.getMonth(), 1);
  const ultimo = new Date(fecha.getFullYear(), fecha.getMonth() + 1, 0);
  const desde = lunes(primero);
  const hasta = sumarDias(lunes(ultimo), 7);
  // Siempre 6 semanas: la grilla del mes no cambia de alto.
  const dias = Math.round((hasta.getTime() - desde.getTime()) / 86_400_000);
  return { desde, hasta: dias < 42 ? sumarDias(hasta, 42 - dias) : hasta };
}

export function diasDe({ desde, hasta }: Rango): Date[] {
  const dias: Date[] = [];
  for (let d = desde; d < hasta; d = sumarDias(d, 1)) dias.push(d);
  return dias;
}

export function moverFecha(vista: Vista, fecha: Date, delta: number): Date {
  if (vista === "dia") return sumarDias(fecha, delta);
  if (vista === "semana") return sumarDias(fecha, 7 * delta);
  const destino = new Date(fecha.getFullYear(), fecha.getMonth() + delta, 1);
  const ultimo = new Date(destino.getFullYear(), destino.getMonth() + 1, 0).getDate();
  return new Date(destino.getFullYear(), destino.getMonth(), Math.min(fecha.getDate(), ultimo));
}

/** "2031-03-12" en hora local: la usa la URL (?fecha=) y los inputs de fecha. */
export function claveDia(f: Date): string {
  const dos = (n: number) => String(n).padStart(2, "0");
  return `${f.getFullYear()}-${dos(f.getMonth() + 1)}-${dos(f.getDate())}`;
}

export function deClaveDia(clave: string | null | undefined): Date | null {
  if (!clave || !/^\d{4}-\d{2}-\d{2}$/.test(clave)) return null;
  const [a, m, d] = clave.split("-").map(Number);
  const f = new Date(a, m - 1, d);
  return Number.isNaN(f.getTime()) ? null : f;
}

/** Elementos que tocan el día local, ordenados por inicio. */
export function deDia<T extends { inicio: string; fin: string }>(items: T[], dia: Date): T[] {
  const desde = inicioDelDia(dia).getTime();
  const hasta = sumarDias(inicioDelDia(dia), 1).getTime();
  return items
    .filter((x) => new Date(x.inicio).getTime() < hasta && new Date(x.fin).getTime() > desde)
    .sort((a, b) => a.inicio.localeCompare(b.inicio));
}

/** Fecha y hora del formulario (hora local) a ISO. */
export function aIso(fecha: string, hora: string): string {
  return new Date(`${fecha}T${hora}`).toISOString();
}

/** "10:30" en hora local, para el input de hora. */
export function horaLocal(iso: string): string {
  const f = new Date(iso);
  return `${String(f.getHours()).padStart(2, "0")}:${String(f.getMinutes()).padStart(2, "0")}`;
}

export function hora(iso: string): string {
  return new Intl.DateTimeFormat("es-AR", { hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(iso));
}

/** CA-4.2: aviso sin bloqueo. */
export function textoSuperposiciones(lista: Superposicion[]): string | null {
  if (lista.length === 0) return null;
  const citas = lista.filter((s) => s.tipo === "CITA").length;
  const ocupados = lista.length - citas;
  const partes = [
    citas ? `${citas} ${citas === 1 ? "cita agendada" : "citas agendadas"}` : null,
    ocupados ? `${ocupados} ${ocupados === 1 ? "horario ocupado" : "horarios ocupados"} en Google Calendar` : null,
  ].filter(Boolean);
  return `Se superpone con ${partes.join(" y ")}. La guardamos igual.`;
}

/**
 * CA-4.3: resultado de la confirmación pedida. Si no salió (el cliente no tiene
 * email o el envío falló después de guardar, H20) la cita quedó guardada igual.
 */
export function textoConfirmacion(enviada: boolean, pedida: boolean): string | null {
  if (enviada) return "Le enviamos la confirmación por email.";
  return pedida ? "No tiene email o el envío falló: la confirmación no salió, pero la cita quedó guardada." : null;
}

/**
 * H20: la cita ya no estaba agendada (otra persona o un reintento la
 * reprogramó, canceló o marcó como realizada). La agenda se recarga y se avisa.
 */
export const citaYaCambio = (e: unknown): boolean => e instanceof ErrorApi && e.status === 409 && e.codigo === "TRANSICION_INVALIDA";

export const AVISO_CITA_YA_CAMBIO =
  "La cita ya había cambiado antes de este pedido: puede que ya la hayan reprogramado, cancelado o marcado como realizada. Actualizamos la agenda para que veas cómo quedó.";

export const NOMBRE_MOTIVO: Record<MotivoCita, string> = {
  PRIMERA_REUNION: "Primera reunión",
  RELEVAMIENTO: "Relevamiento",
  PRESENTACION_PRESUPUESTO: "Presentación de presupuesto",
  OTRO: "Otro",
};
