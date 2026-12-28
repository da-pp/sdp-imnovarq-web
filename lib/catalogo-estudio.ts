// Spec 013: catálogo del estudio y ventas (RF-3, RF-4). Textos, margen como
// pista (la API lo vuelve a calcular), estados de la venta y su pago, y armado
// de pedidos con montos en centavos exactos (Const.: montos exactos).
import type {
  AltaPagoManualVenta,
  AltaPagoVenta,
  AltaProductoCatalogo,
  CategoriaProducto,
  EdicionProductoCatalogo,
  EstadoPagoVenta,
  EstadoProducto,
  EstadoVenta,
  MargenProducto,
  MedioPagoVenta,
  ProductoCatalogoEstudio,
  ValidacionPagoVenta,
} from "@/lib/api/tipos";
import { validarMontoPositivo } from "@/lib/cobros";
import { aCentavos, aDecimalApi, deCentavos, montoParaMostrar, porcentajeParaMostrar } from "@/lib/presupuestos";

// ─── Textos ──────────────────────────────────────────────────────────────────

export const CATEGORIAS: readonly CategoriaProducto[] = ["BANO", "COCINA", "ILUMINACION", "ACCESORIOS", "REVESTIMIENTOS"];

export const NOMBRE_CATEGORIA: Record<CategoriaProducto, string> = {
  BANO: "Baño",
  COCINA: "Cocina",
  ILUMINACION: "Iluminación",
  ACCESORIOS: "Accesorios",
  REVESTIMIENTOS: "Revestimientos",
};

export const NOMBRE_ESTADO_PRODUCTO: Record<EstadoProducto, string> = { ACTIVO: "Activo", INACTIVO: "Inactivo" };

export const NOMBRE_ESTADO_VENTA: Record<EstadoVenta, string> = {
  POR_COBRAR: "Por cobrar",
  COBRADA: "Cobrada",
  ANULADA: "Anulada",
};

export const NOMBRE_ESTADO_PAGO_VENTA: Record<EstadoPagoVenta, string> = {
  SUBIDO: "En revisión",
  VALIDADO: "Validado",
  RECHAZADO: "Rechazado",
};

export const NOMBRE_MEDIO_PAGO_VENTA: Record<MedioPagoVenta, string> = { TRANSFERENCIA: "Transferencia", EFECTIVO: "Efectivo" };

/** Máximo de fotos por producto (H17). */
export const MAX_FOTOS_PRODUCTO = 8;

// ─── Margen (CA-3.2) ─────────────────────────────────────────────────────────

/** a / b redondeado a entero, mitad lejos del cero (como `dividirRedondeando` del backend). */
function dividirRedondeando(a: bigint, b: bigint): bigint {
  const negativo = a < 0n !== b < 0n;
  const x = a < 0n ? -a : a;
  const y = b < 0n ? -b : b;
  const q = (x * 2n + y) / (y * 2n);
  return negativo ? -q : q;
}

/**
 * Pista del margen mientras se edita: monto = precio − costo y porcentaje =
 * (precio − costo) / precio con 2 decimales (null con precio 0). El que vale lo
 * devuelve la API al guardar.
 */
export function margen(precio: string, costo: string): MargenProducto {
  const p = aCentavos(precio);
  const m = p - aCentavos(costo);
  return { monto: deCentavos(m), porcentaje: p === 0n ? null : deCentavos(dividirRedondeando(m * 10000n, p)) };
}

/** "$ 400,00 · 40 %" (o solo el monto si no hay porcentaje). */
export function margenParaMostrar(m: MargenProducto): string {
  const monto = montoParaMostrar(m.monto);
  return m.porcentaje === null ? monto : `${monto} · ${porcentajeParaMostrar(m.porcentaje)}`;
}

/** Pista del formulario: el margen con lo escrito, o null si falta un monto válido. */
export function margenDeFormulario(precioVenta: string, costo: string): MargenProducto | null {
  const p = aDecimalApi(precioVenta);
  const c = aDecimalApi(costo);
  return p && c ? margen(p, c) : null;
}

// ─── Producto (CA-3.1) ───────────────────────────────────────────────────────

export type FormularioProducto = {
  nombre: string;
  descripcion: string;
  categoria: CategoriaProducto;
  medidas: string;
  precioVenta: string;
  costo: string;
  proveedor: string;
};

export type ErroresProducto = Partial<Record<"nombre" | "descripcion" | "medidas" | "precioVenta" | "costo" | "proveedor", string>>;

const limpio = <E extends Record<string, string | undefined>>(e: E) =>
  Object.fromEntries(Object.entries(e).filter(([, v]) => v)) as E;

const largo = (v: string, max: number) => (v.length > max ? `Hasta ${max} caracteres.` : undefined);

/** Formulario vacío o con los datos de un producto para editarlo. */
export function formularioDe(p?: ProductoCatalogoEstudio): FormularioProducto {
  return {
    nombre: p?.nombre ?? "",
    descripcion: p?.descripcion ?? "",
    categoria: p?.categoria ?? "BANO",
    medidas: p?.medidas ?? "",
    precioVenta: p ? p.precioVenta.replace(".", ",") : "",
    costo: p ? p.costo.replace(".", ",") : "",
    proveedor: p?.proveedor ?? "",
  };
}

function validarProducto(f: FormularioProducto) {
  const nombre = f.nombre.trim();
  const descripcion = f.descripcion.trim();
  const medidas = f.medidas.trim();
  const proveedor = f.proveedor.trim();
  const precio = validarMontoPositivo(f.precioVenta);
  const costo = aDecimalApi(f.costo);
  const errores: ErroresProducto = {
    nombre: !nombre ? "Escribí el nombre del producto." : largo(nombre, 200),
    descripcion: largo(descripcion, 1000),
    medidas: largo(medidas, 200),
    precioVenta: "error" in precio ? precio.error : undefined,
    costo: !costo ? "Escribí el costo, por ejemplo 60.000,00 (0 si no tiene)." : undefined,
    proveedor: !proveedor ? "Escribí el proveedor." : largo(proveedor, 200),
  };
  if (Object.values(errores).some(Boolean) || "error" in precio || !costo) return { errores: limpio(errores) };
  return {
    datos: {
      nombre,
      descripcion: descripcion || null,
      categoria: f.categoria,
      medidas: medidas || null,
      precioVenta: precio.monto,
      costo,
      proveedor,
    },
  };
}

/** `POST /catalogo-estudio/productos`: alta ACTIVO, idempotente por id. */
export function armarProducto(id: string, f: FormularioProducto): { cuerpo: AltaProductoCatalogo } | { errores: ErroresProducto } {
  const r = validarProducto(f);
  if (!r.datos) return { errores: r.errores ?? {} };
  return { cuerpo: { id, ...r.datos } };
}

/** `PATCH /catalogo-estudio/productos/{id}` con todos los campos y la versión. */
export function armarEdicionProducto(
  version: number,
  f: FormularioProducto,
): { cuerpo: EdicionProductoCatalogo } | { errores: ErroresProducto } {
  const r = validarProducto(f);
  if (!r.datos) return { errores: r.errores ?? {} };
  return { cuerpo: { version, ...r.datos } };
}

/** Activar o inactivar (un producto inactivo ya ofrecido igual se puede elegir, H6). */
export const cambioDeEstado = (p: Pick<ProductoCatalogoEstudio, "estado" | "version">): EdicionProductoCatalogo => ({
  version: p.version,
  estado: p.estado === "ACTIVO" ? "INACTIVO" : "ACTIVO",
});

/** Filtro local de la lista: por nombre o proveedor, sin distinguir mayúsculas ni tildes. */
export function filtrarProductos<P extends Pick<ProductoCatalogoEstudio, "nombre" | "proveedor">>(productos: readonly P[], q: string): P[] {
  const norma = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
  const t = norma(q.trim());
  return t ? productos.filter((p) => norma(p.nombre).includes(t) || norma(p.proveedor).includes(t)) : [...productos];
}

// ─── Venta y su pago (CA-4.2, H7) ────────────────────────────────────────────

const fechaInvalida = (fecha: string, hoy: string, falta: string) =>
  !/^\d{4}-\d{2}-\d{2}$/.test(fecha) ? falta : fecha > hoy ? "La fecha no puede ser futura." : undefined;

export type ErroresPagoVenta = { fecha?: string; comprobante?: string };

/** El cliente paga el total con el comprobante de la transferencia. */
export function armarPagoVenta(o: {
  id: string;
  fecha: string;
  comprobanteId: string | null;
  hoy: string;
}): { cuerpo: AltaPagoVenta } | { errores: ErroresPagoVenta } {
  const errores: ErroresPagoVenta = {
    fecha: fechaInvalida(o.fecha, o.hoy, "Elegí la fecha de la transferencia."),
    comprobante: o.comprobanteId ? undefined : "Subí el comprobante de la transferencia.",
  };
  if (errores.fecha || errores.comprobante) return { errores: limpio(errores) };
  return { cuerpo: { id: o.id, fecha: o.fecha, comprobanteId: o.comprobanteId! } };
}

/** Administración valida con la fecha de acreditación (emite el recibo REC). */
export function armarValidacionVenta(o: { version: number; fecha: string; hoy: string }): { cuerpo: ValidacionPagoVenta } | { error: string } {
  const e = fechaInvalida(o.fecha, o.hoy, "Elegí la fecha de acreditación.");
  return e ? { error: e } : { cuerpo: { version: o.version, fechaAcreditacion: o.fecha } };
}

/** H7: pago en efectivo con recibo firmado o transferencia sin comprobante del cliente; nace validado. */
export function armarPagoManualVenta(o: {
  id: string;
  medio: MedioPagoVenta;
  fecha: string;
  adjuntoId: string | null;
  hoy: string;
}): { cuerpo: AltaPagoManualVenta } | { errores: ErroresPagoVenta } {
  const errores: ErroresPagoVenta = {
    fecha: fechaInvalida(o.fecha, o.hoy, "Elegí la fecha de acreditación."),
    comprobante: o.adjuntoId ? undefined : "Subí el recibo firmado o el comprobante.",
  };
  if (errores.fecha || errores.comprobante) return { errores: limpio(errores) };
  return { cuerpo: { id: o.id, medio: o.medio, fechaAcreditacion: o.fecha, adjuntoId: o.adjuntoId! } };
}

type PagoResumido = { estado: EstadoPagoVenta; motivo: string | null; recibo: { numero: string } | null } | null;

/**
 * Estado de la venta contado al cliente, en lenguaje llano: "Para pagar: $ X",
 * comprobante en revisión, rechazado con su motivo, pagado con su recibo.
 */
export function textoVentaParaCliente(v: { total: string; estado: EstadoVenta; pago: PagoResumido }): string {
  if (v.estado === "ANULADA") return "La compra se anuló.";
  if (v.estado === "COBRADA") return `Pagado: ${montoParaMostrar(v.total)}${v.pago?.recibo ? ` · Recibo ${v.pago.recibo.numero}` : ""}`;
  if (v.pago?.estado === "SUBIDO") return `Recibimos tu comprobante por ${montoParaMostrar(v.total)}: Administración lo está revisando.`;
  if (v.pago?.estado === "RECHAZADO")
    return `Para pagar: ${montoParaMostrar(v.total)}. Rechazamos el comprobante${v.pago.motivo ? `: ${v.pago.motivo}` : ""}. Subí otro.`;
  return `Para pagar: ${montoParaMostrar(v.total)}`;
}
