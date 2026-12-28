// Spec 014 (RF-6, H14): proveedores del estudio. CUIT con dígito verificador
// (espejo de `proveedores/dominio/cuit.ts` del backend), textos, acciones según
// estado y uso, y armado de pedidos. Es una vista previa: la API vuelve a validar.
import type { AltaProveedor, EdicionProveedor, EstadoProveedor, ProveedorEstudio } from "@/lib/api/tipos";

// ─── CUIT (Constitución VII) ─────────────────────────────────────────────────

/** Quita espacios, guiones y puntos; null si no quedan exactamente 11 dígitos. */
export function normalizarCuit(texto: string): string | null {
  const s = texto.replace(/[\s.-]/g, "");
  return /^\d{11}$/.test(s) ? s : null;
}

const PESOS = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2];

/** 11 dígitos con el verificador correcto (módulo 11); resto 10 no tiene dígito válido. */
export function cuitValido(cuit: string): boolean {
  if (!/^\d{11}$/.test(cuit)) return false;
  const suma = PESOS.reduce((s, p, i) => s + p * Number(cuit[i]), 0);
  const resto = 11 - (suma % 11);
  const verificador = resto === 11 ? 0 : resto;
  return verificador !== 10 && verificador === Number(cuit[10]);
}

/** Mensaje para el campo CUIT; vacío es válido (es opcional). */
export function errorCuit(texto: string): string | undefined {
  if (!texto.trim()) return undefined;
  const n = normalizarCuit(texto);
  if (!n) return "El CUIT tiene 11 números, con o sin guiones.";
  if (!cuitValido(n)) return "Revisá el CUIT: el último número no coincide.";
  return undefined;
}

/** "20123456786" → "20-12345678-6". */
export function cuitParaMostrar(cuit: string | null | undefined): string {
  if (!cuit) return "—";
  return /^\d{11}$/.test(cuit) ? `${cuit.slice(0, 2)}-${cuit.slice(2, 10)}-${cuit.slice(10)}` : cuit;
}

// ─── Textos y acciones ───────────────────────────────────────────────────────

export const NOMBRE_ESTADO_PROVEEDOR: Record<EstadoProveedor, string> = {
  ACTIVO: "Activo",
  INACTIVO: "Inactivo",
};

/** CA-6.2: se borra solo si nunca se usó; si no, se inactiva. */
export const accionesProveedor = (p: Pick<ProveedorEstudio, "estado" | "enUso">) => ({
  borrar: !p.enUso,
  inactivar: p.estado === "ACTIVO",
  activar: p.estado === "INACTIVO",
});

/** H14: en presupuestos y encargos solo se eligen proveedores activos, por nombre. */
export const proveedoresElegibles = <P extends Pick<ProveedorEstudio, "estado" | "nombre">>(lista: readonly P[]) =>
  lista.filter((p) => p.estado === "ACTIVO").sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));

export type FiltroEstadoProveedor = EstadoProveedor | "TODOS";

/** Filtro local de la lista: estado y nombre, CUIT o email. */
export function filtrarProveedores<P extends Pick<ProveedorEstudio, "estado" | "nombre" | "cuit" | "email">>(
  lista: readonly P[],
  q: string,
  estado: FiltroEstadoProveedor,
): P[] {
  const t = q.trim().toLowerCase();
  const digitos = t.replace(/[\s.-]/g, "");
  return lista.filter(
    (p) =>
      (estado === "TODOS" || p.estado === estado) &&
      (!t ||
        p.nombre.toLowerCase().includes(t) ||
        (p.email ?? "").toLowerCase().includes(t) ||
        (/^\d+$/.test(digitos) && (p.cuit ?? "").includes(digitos))),
  );
}

// ─── Formulario ──────────────────────────────────────────────────────────────

export type FormularioProveedor = { nombre: string; cuit: string; telefono: string; email: string; notas: string };
export type ErroresProveedor = Partial<Record<keyof FormularioProveedor, string>>;

export const formularioVacio = (): FormularioProveedor => ({ nombre: "", cuit: "", telefono: "", email: "", notas: "" });

export const formularioDeProveedor = (p: ProveedorEstudio): FormularioProveedor => ({
  nombre: p.nombre,
  cuit: p.cuit ?? "",
  telefono: p.telefono ?? "",
  email: p.email ?? "",
  notas: p.notas ?? "",
});

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function validar(f: FormularioProveedor): ErroresProveedor {
  const nombre = f.nombre.trim();
  const errores: ErroresProveedor = {
    nombre: !nombre ? "Escribí el nombre del proveedor." : nombre.length > 200 ? "Hasta 200 caracteres." : undefined,
    cuit: errorCuit(f.cuit),
    telefono: f.telefono.trim().length > 40 ? "Hasta 40 caracteres." : undefined,
    email: f.email.trim() && !EMAIL.test(f.email.trim()) ? "Revisá el email." : undefined,
    notas: f.notas.trim().length > 1000 ? "Hasta 1000 caracteres." : undefined,
  };
  return Object.fromEntries(Object.entries(errores).filter(([, v]) => v)) as ErroresProveedor;
}

const nulo = (v: string) => (v.trim() ? v.trim() : null);

/** Alta idempotente con el id del cliente; el CUIT va normalizado. */
export function armarProveedor(id: string, f: FormularioProveedor): { cuerpo: AltaProveedor } | { errores: ErroresProveedor } {
  const errores = validar(f);
  if (Object.keys(errores).length) return { errores };
  return {
    cuerpo: {
      id,
      nombre: f.nombre.trim(),
      cuit: f.cuit.trim() ? normalizarCuit(f.cuit) : null,
      telefono: nulo(f.telefono),
      email: nulo(f.email),
      notas: nulo(f.notas),
    },
  };
}

/** Edición con versión: solo los campos que cambiaron. */
export function armarEdicionProveedor(
  p: ProveedorEstudio,
  f: FormularioProveedor,
): { cuerpo: EdicionProveedor } | { errores: ErroresProveedor } {
  const errores = validar(f);
  if (Object.keys(errores).length) return { errores };
  const cuerpo: EdicionProveedor = { version: p.version };
  const nombre = f.nombre.trim();
  if (nombre !== p.nombre) cuerpo.nombre = nombre;
  const cuit = f.cuit.trim() ? normalizarCuit(f.cuit) : null;
  if (cuit !== p.cuit) cuerpo.cuit = cuit;
  if (nulo(f.telefono) !== p.telefono) cuerpo.telefono = nulo(f.telefono);
  if (nulo(f.email) !== p.email) cuerpo.email = nulo(f.email);
  if (nulo(f.notas) !== p.notas) cuerpo.notas = nulo(f.notas);
  return { cuerpo };
}

/** Inactivar o activar (CA-6.2). */
export const armarCambioEstado = (p: Pick<ProveedorEstudio, "version" | "estado">): EdicionProveedor => ({
  version: p.version,
  estado: p.estado === "ACTIVO" ? "INACTIVO" : "ACTIVO",
});
