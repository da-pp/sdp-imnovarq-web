/**
 * T033 · Constitución VI: UUID v4 para el id que la web asigna a cada alta.
 * `crypto.randomUUID` solo existe en contextos seguros (HTTPS o localhost); por
 * HTTP con la IP de la red local, por ejemplo desde el celular, se arma con
 * `crypto.getRandomValues`, que está siempre disponible.
 */
export function nuevoId(): string {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40; // versión 4
  b[8] = (b[8] & 0x3f) | 0x80; // variante RFC 4122
  const h = Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}
