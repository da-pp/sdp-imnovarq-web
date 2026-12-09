import type { Cliente, Duplicado, EstadoCliente } from "./api/tipos";

export const NOMBRE_ESTADO_CLIENTE: Record<EstadoCliente, string> = {
  POTENCIAL: "Potencial",
  ACTIVO: "Activo",
  INACTIVO: "Inactivo",
};

export function nombreCliente(c: Pick<Cliente, "tipo" | "nombre" | "apellido" | "razonSocial">): string {
  if (c.tipo === "EMPRESA" && c.razonSocial) return c.razonSocial;
  return `${c.nombre} ${c.apellido}`;
}

/** CA-1.5, espejo de la máquina de estados del backend. */
export function accionesDeEstado(estado: EstadoCliente): ("inactivar" | "reactivar")[] {
  return estado === "INACTIVO" ? ["reactivar"] : ["inactivar"];
}

/** CA-1.2: aviso sin bloqueo. */
export function avisoDuplicados(lista: Duplicado[]): string | null {
  if (lista.length === 0) return null;
  const nombres = lista.map((d) => `${d.nombre} ${d.apellido}${d.estado === "INACTIVO" ? " (inactiva)" : ""}`);
  return `Ya hay fichas con ese email o teléfono: ${nombres.join(", ")}.`;
}

/** CA-1.2 (H1): una ficha inactiva se reactiva en lugar de crear otra. */
export function accionDuplicado(d: Duplicado): "abrir" | "reactivar" {
  return d.estado === "INACTIVO" ? "reactivar" : "abrir";
}

/** +5491155554444 → 11 5555-4444; otros países, como vienen. */
export function telefonoParaMostrar(e164: string | null | undefined): string {
  if (!e164) return "—";
  const ar = /^\+549?(\d{2})(\d{4})(\d{4})$/.exec(e164);
  return ar ? `${ar[1]} ${ar[2]}-${ar[3]}` : e164;
}

export const RELACIONES = [
  { valor: "PAREJA", texto: "Pareja" },
  { valor: "SOCIO", texto: "Socio o socia" },
  { valor: "ADMINISTRADOR_EDIFICIO", texto: "Administración del edificio" },
  { valor: "OTRO", texto: "Otra" },
] as const;

export const NOMBRE_RELACION: Record<string, string> = Object.fromEntries(RELACIONES.map((r) => [r.valor, r.texto]));
