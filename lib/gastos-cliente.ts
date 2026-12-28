// Spec 012: gastos del cliente. Textos, saldo con su sentido, acciones según
// estado y `puedo`, y armado de pedidos con montos en centavos exactos
// (Const.: montos exactos). Es una vista previa: la API vuelve a validar,
// calcula el saldo y decide los permisos.
import { ErrorApi } from "@/lib/api/errores";
import type {
  AltaDevolucionCuentaCliente,
  AltaGastoCliente,
  AltaPagoCuentaCliente,
  AltaPagoManualCuentaCliente,
  AltaSolicitudGastoCliente,
  ANombreDeGasto,
  ConfiguracionCuentaCliente,
  EstadoGastoCliente,
  EstadoMovimientoCuenta,
  EstadoSolicitudGastoCliente,
  MedioMovimientoCuenta,
  ModalidadCuentaCliente,
  Moneda,
  ResumenCuentaCliente,
  TipoMovimientoCuenta,
  ValidacionMovimientoCuenta,
} from "@/lib/api/tipos";
import { validarMontoPositivo } from "@/lib/cobros";
import { aCentavos, aDecimalApi, deCentavos, montoParaMostrar } from "@/lib/presupuestos";

// ─── Textos ──────────────────────────────────────────────────────────────────

export const NOMBRE_MODALIDAD: Record<ModalidadCuentaCliente, string> = {
  CUENTA_CORRIENTE: "Cuenta corriente",
  FONDO_ANTICIPADO: "Fondo anticipado",
};

export const NOMBRE_ESTADO_GASTO_CLIENTE: Record<EstadoGastoCliente, string> = {
  CARGADO: "Cargado",
  PENDIENTE_ACEPTACION: "Pendiente de aceptación",
  ACEPTADO: "Aceptado",
  RECHAZADO: "Rechazado",
  PAGADO: "Pagado",
};

export const NOMBRE_ESTADO_SOLICITUD_GASTO: Record<EstadoSolicitudGastoCliente, string> = {
  POR_APROBAR: "Por aprobar",
  APROBADA: "Aprobada",
  RECHAZADA: "Rechazada",
};

export const NOMBRE_TIPO_MOVIMIENTO: Record<TipoMovimientoCuenta, string> = {
  PAGO_SALDO: "Pago",
  DEPOSITO: "Depósito al fondo",
  DEVOLUCION: "Devolución del estudio",
};

export const NOMBRE_ESTADO_MOVIMIENTO: Record<EstadoMovimientoCuenta, string> = {
  SUBIDO: "En revisión",
  VALIDADO: "Validado",
  RECHAZADO: "Rechazado",
};

export const NOMBRE_MEDIO_CUENTA: Record<MedioMovimientoCuenta, string> = {
  TRANSFERENCIA: "Transferencia",
  EFECTIVO: "Efectivo",
};

export const NOMBRE_A_NOMBRE_DE: Record<ANombreDeGasto, string> = {
  CLIENTE: "A nombre del cliente",
  ESTUDIO: "A nombre del estudio",
};

export const NOMBRE_MONEDA: Record<Moneda, string> = { ARS: "Pesos", USD: "Dólares" };

// ─── Saldo (CA-4.1, H5) ──────────────────────────────────────────────────────

type ConSentido = Pick<ResumenCuentaCliente, "saldo" | "sentido">;

/** Valor absoluto exacto del saldo ("-1500.50" → "1500.50"). */
export function saldoAbsoluto(saldo: string): string {
  const c = aCentavos(saldo);
  return deCentavos(c < 0n ? -c : c);
}

/** H16 (T019): con la obra cancelada, el saldo ya se liquidó con la 005; no se muestra como deuda ni se paga. */
export const LIQUIDADO_EN_CANCELACION = "El saldo se liquidó en la cancelación de la obra.";

export const liquidadoEnCancelacion = (estadoObra: string) => estadoObra === "CANCELADA";

/** Para el estudio: "A favor del cliente" o "Debe el cliente" (con la obra cancelada, la leyenda). */
export function saldoParaEstudio(r: ConSentido, moneda: Moneda, estadoObra?: string): string {
  if (estadoObra && liquidadoEnCancelacion(estadoObra)) return LIQUIDADO_EN_CANCELACION;
  const monto = montoParaMostrar(saldoAbsoluto(r.saldo), moneda);
  if (r.sentido === "A_FAVOR") return `A favor del cliente: ${monto}`;
  if (r.sentido === "EN_CONTRA") return `Debe el cliente: ${monto}`;
  return "Saldo en cero";
}

/** Para el cliente, en lenguaje llano (con la obra cancelada, la leyenda). */
export function saldoParaCliente(r: ConSentido, moneda: Moneda, estadoObra?: string): string {
  if (estadoObra && liquidadoEnCancelacion(estadoObra)) return LIQUIDADO_EN_CANCELACION;
  const monto = montoParaMostrar(saldoAbsoluto(r.saldo), moneda);
  if (r.sentido === "A_FAVOR") return `Tenés ${monto} a tu favor`;
  if (r.sentido === "EN_CONTRA") return `Para pagar: ${monto}`;
  return "Estás al día";
}

/** Monto sugerido al pagar (cuenta corriente): la deuda, editable ("1500,50"). */
export function deudaSugerida(r: ConSentido): string {
  return r.sentido === "EN_CONTRA" ? saldoAbsoluto(r.saldo).replace(".", ",") : "";
}

/** CA-4.3 y CA-5.1: en cuenta corriente se paga; en fondo anticipado se deposita. */
export const textoPagar = (m: ModalidadCuentaCliente) => (m === "FONDO_ANTICIPADO" ? "Depositar" : "Pagar");

/** H3: supera el umbral solo si es estrictamente mayor. */
export const superaUmbral = (monto: string, umbral: string) => aCentavos(monto) > aCentavos(umbral);

// ─── Historial de la cuenta (CA-1.2) ─────────────────────────────────────────

type Cambio = { de?: unknown; a?: unknown };

/** "Modalidad: Cuenta corriente → Fondo anticipado · Umbral: por defecto → $ 5.000,00". */
export function textoCambio(detalle: Record<string, unknown>, moneda: Moneda): string {
  const valor = (campo: string, v: unknown) => {
    if (v == null) return campo === "modalidad" ? null : "por defecto";
    if (campo === "modalidad") return NOMBRE_MODALIDAD[v as ModalidadCuentaCliente] ?? String(v);
    return montoParaMostrar(String(v), moneda);
  };
  const nombres: Record<string, string> = { modalidad: "Modalidad", umbral: "Umbral", minimoReposicion: "Mínimo de reposición" };
  return Object.entries(nombres)
    .filter(([campo]) => detalle[campo] && typeof detalle[campo] === "object")
    .map(([campo, nombre]) => {
      const c = detalle[campo] as Cambio;
      const de = valor(campo, c.de);
      const a = valor(campo, c.a) ?? "—";
      return `${nombre}: ${de ? `${de} → ` : ""}${a}`;
    })
    .join(" · ");
}

// ─── Acciones según estado y `puedo` ─────────────────────────────────────────

/** CA-2.3, CA-2.5: el cliente acepta o rechaza solo un gasto sin ticket pendiente. */
export const accionesGasto = (g: { estado: EstadoGastoCliente }, puedo: { decidir: boolean }) => ({
  decidir: puedo.decidir && g.estado === "PENDIENTE_ACEPTACION",
});

/** CA-3.1: el cliente aprueba o rechaza solo una solicitud por aprobar. */
export const accionesSolicitud = (s: { estado: EstadoSolicitudGastoCliente }, puedo: { decidir: boolean }) => ({
  decidir: puedo.decidir && s.estado === "POR_APROBAR",
});

/** Cantidad de cosas que esperan al cliente: solicitudes por aprobar y gastos sin ticket. */
export function paraRevisar(v: { solicitudes: readonly { estado: EstadoSolicitudGastoCliente }[]; gastos: readonly { estado: EstadoGastoCliente }[] }) {
  return v.solicitudes.filter((s) => s.estado === "POR_APROBAR").length + v.gastos.filter((g) => g.estado === "PENDIENTE_ACEPTACION").length;
}

/** CA-3.1 y CA-2.4: solicitudes aprobadas y sin usar de una cuenta. */
export function solicitudesDisponibles<S extends { cuentaId: string; estado: EstadoSolicitudGastoCliente; gastoId: string | null }>(
  solicitudes: readonly S[],
  cuentaId: string,
): S[] {
  return solicitudes.filter((s) => s.cuentaId === cuentaId && s.estado === "APROBADA" && !s.gastoId);
}

// ─── Errores con detalle ─────────────────────────────────────────────────────

const detalle = (e: unknown, codigo: string) =>
  e instanceof ErrorApi && e.codigo === codigo ? ((e.problema.detalle ?? {}) as Record<string, unknown>) : null;

const monedaDe = (v: unknown): Moneda => (v === "USD" ? "USD" : "ARS");

/** CA-1.2: el 409 SALDO_NO_CERO indica el saldo y, con saldo cero, los comprobantes por validar (T019). */
export function saldoNoCero(e: unknown): string | null {
  const d = detalle(e, "SALDO_NO_CERO");
  if (!d) return null;
  const porValidar = typeof d.porValidar === "number" ? d.porValidar : 0;
  if (porValidar > 0 && (d.saldo === undefined || aCentavos(String(d.saldo)) === 0n))
    return `Para cambiar la modalidad, no tiene que haber comprobantes por validar. Hay ${porValidar} por validar: ${porValidar === 1 ? "validalo o rechazalo" : "validalos o rechazalos"} antes.`;
  const saldo = typeof d.saldo === "string" ? ` Hoy es de ${montoParaMostrar(d.saldo, monedaDe(d.moneda))}.` : "";
  return `Para cambiar la modalidad, el saldo tiene que estar en cero.${saldo}`;
}

/** CA-3.1 y CA-2.4: el 409 APROBACION_PREVIA_REQUERIDA indica el umbral. */
export function aprobacionPrevia(e: unknown): string | null {
  const d = detalle(e, "APROBACION_PREVIA_REQUERIDA");
  if (!d) return null;
  const umbral = typeof d.umbral === "string" ? ` de ${montoParaMostrar(d.umbral, monedaDe(d.moneda))}` : "";
  return `Supera el umbral${umbral}: hace falta la aprobación previa del cliente. Pedila y, cuando la apruebe, elegila acá.`;
}

/** H1: la cuenta de esa moneda no está configurada (422). */
export const cuentaSinConfigurar = (e: unknown) => e instanceof ErrorApi && e.codigo === "CUENTA_CLIENTE_SIN_CONFIGURAR";

// ─── Armado de pedidos ───────────────────────────────────────────────────────

const fechaInvalida = (fecha: string, hoy: string, falta: string) =>
  !/^\d{4}-\d{2}-\d{2}$/.test(fecha) ? falta : fecha > hoy ? "La fecha no puede ser futura." : undefined;

const sinErrores = (errores: Record<string, string | undefined>) => Object.values(errores).every((v) => !v);

const limpio = <E extends Record<string, string | undefined>>(e: E) =>
  Object.fromEntries(Object.entries(e).filter(([, v]) => v)) as E;

const texto = (v: string, falta: string, max = 200) => (!v ? falta : v.length > max ? `Hasta ${max} caracteres.` : undefined);

export type ErroresCuenta = { umbral?: string; minimo?: string };

/** CA-1.1 y H7: vacío usa el valor por defecto (null). */
export function armarCuenta(o: {
  modalidad: ModalidadCuentaCliente;
  umbral: string;
  minimo: string;
  version: number | undefined;
}): { cuerpo: ConfiguracionCuentaCliente } | { errores: ErroresCuenta } {
  const umbral = aDecimalApi(o.umbral);
  const minimo = aDecimalApi(o.minimo);
  const errores: ErroresCuenta = {
    umbral:
      umbral === undefined ? "Escribí un monto, por ejemplo 100.000." : umbral !== null && aCentavos(umbral) <= 0n ? "Tiene que ser mayor a cero." : undefined,
    minimo: minimo === undefined ? "Escribí un monto, por ejemplo 20.000." : undefined,
  };
  if (!sinErrores(errores)) return { errores: limpio(errores) };
  return {
    cuerpo: {
      modalidad: o.modalidad,
      umbral: umbral ?? null,
      minimoReposicion: minimo ?? null,
      ...(o.version !== undefined ? { version: o.version } : {}),
    },
  };
}

export type ErroresGastoCliente = { concepto?: string; proveedor?: string; monto?: string; fecha?: string };

/** CA-2.1 a CA-2.3: sin ticket queda Pendiente de aceptación (también con solicitud, H2). */
export function armarGastoCliente(o: {
  id: string;
  concepto: string;
  proveedor: string;
  monto: string;
  fecha: string;
  aNombreDe: ANombreDeGasto;
  ticketId: string | null;
  solicitudId: string;
  hoy: string;
}): { cuerpo: AltaGastoCliente } | { errores: ErroresGastoCliente } {
  const m = validarMontoPositivo(o.monto);
  const concepto = o.concepto.trim();
  const proveedor = o.proveedor.trim();
  const errores: ErroresGastoCliente = {
    concepto: texto(concepto, "Contá qué se compró."),
    proveedor: texto(proveedor, "Escribí dónde se compró."),
    monto: "error" in m ? m.error : undefined,
    fecha: fechaInvalida(o.fecha, o.hoy, "Elegí la fecha del gasto."),
  };
  if (!sinErrores(errores) || "error" in m) return { errores: limpio(errores) };
  return {
    cuerpo: {
      id: o.id,
      concepto,
      proveedor,
      monto: m.monto,
      fecha: o.fecha,
      aNombreDe: o.aNombreDe,
      ...(o.ticketId ? { ticketId: o.ticketId } : {}),
      ...(o.solicitudId ? { solicitudId: o.solicitudId } : {}),
    },
  };
}

export type ErroresSolicitud = { concepto?: string; monto?: string; proveedor?: string; nota?: string };

/** CA-3.1: `POST /cuentas-cliente/{id}/solicitudes`. */
export function armarSolicitud(o: {
  id: string;
  concepto: string;
  montoEstimado: string;
  proveedor: string;
  nota: string;
}): { cuerpo: AltaSolicitudGastoCliente } | { errores: ErroresSolicitud } {
  const m = validarMontoPositivo(o.montoEstimado);
  const concepto = o.concepto.trim();
  const proveedor = o.proveedor.trim();
  const nota = o.nota.trim();
  const errores: ErroresSolicitud = {
    concepto: texto(concepto, "Contá qué hay que comprar."),
    monto: "error" in m ? m.error : undefined,
    proveedor: proveedor.length > 200 ? "Hasta 200 caracteres." : undefined,
    nota: nota.length > 500 ? "Hasta 500 caracteres." : undefined,
  };
  if (!sinErrores(errores) || "error" in m) return { errores: limpio(errores) };
  return {
    cuerpo: { id: o.id, concepto, montoEstimado: m.monto, ...(proveedor ? { proveedor } : {}), ...(nota ? { nota } : {}) },
  };
}

export type ErroresPago = { monto?: string; fecha?: string; comprobante?: string };

/** CA-4.3 y CA-5.1: pago o depósito del cliente, de cualquier monto (H4), con comprobante. */
export function armarPagoCliente(o: {
  id: string;
  monto: string;
  fecha: string;
  comprobanteId: string | null;
  hoy: string;
}): { cuerpo: AltaPagoCuentaCliente } | { errores: ErroresPago } {
  const m = validarMontoPositivo(o.monto);
  const errores: ErroresPago = {
    monto: "error" in m ? m.error : undefined,
    fecha: fechaInvalida(o.fecha, o.hoy, "Elegí la fecha de la transferencia."),
    comprobante: o.comprobanteId ? undefined : "Subí el comprobante de la transferencia.",
  };
  if (!sinErrores(errores) || "error" in m) return { errores: limpio(errores) };
  return { cuerpo: { id: o.id, monto: m.monto, fecha: o.fecha, comprobanteId: o.comprobanteId! } };
}

/** Administración valida con el monto acreditado y la fecha de acreditación. */
export function armarValidacion(o: {
  version: number;
  monto: string;
  fecha: string;
  hoy: string;
}): { cuerpo: ValidacionMovimientoCuenta } | { errores: { monto?: string; fecha?: string } } {
  const m = validarMontoPositivo(o.monto);
  const errores = {
    monto: "error" in m ? m.error : undefined,
    fecha: fechaInvalida(o.fecha, o.hoy, "Elegí la fecha de acreditación."),
  };
  if (!sinErrores(errores) || "error" in m) return { errores: limpio(errores) };
  return { cuerpo: { version: o.version, montoAcreditado: m.monto, fechaAcreditacion: o.fecha } };
}

/** H3 y CA-2.5: rechazar (solicitud, gasto o comprobante) exige motivo. */
export function armarRechazo(version: number, motivo: string): { cuerpo: { version: number; motivo: string } } | { error: string } {
  const m = motivo.trim();
  if (!m) return { error: "Contá por qué lo rechazás." };
  if (m.length > 2000) return { error: "Hasta 2000 caracteres." };
  return { cuerpo: { version, motivo: m } };
}

/** H13: pago en efectivo con recibo firmado o transferencia sin comprobante del cliente. */
export function armarPagoManualCuenta(o: {
  id: string;
  monto: string;
  medio: MedioMovimientoCuenta;
  fecha: string;
  adjuntoId: string | null;
  hoy: string;
}): { cuerpo: AltaPagoManualCuentaCliente } | { errores: ErroresPago } {
  const m = validarMontoPositivo(o.monto);
  const errores: ErroresPago = {
    monto: "error" in m ? m.error : undefined,
    fecha: fechaInvalida(o.fecha, o.hoy, "Elegí la fecha de acreditación."),
    comprobante: o.adjuntoId ? undefined : "Subí el recibo firmado o el comprobante.",
  };
  if (!sinErrores(errores) || "error" in m) return { errores: limpio(errores) };
  return { cuerpo: { id: o.id, monto: m.monto, medio: o.medio, fechaAcreditacion: o.fecha, adjuntoId: o.adjuntoId! } };
}

/** H8: devolución de un saldo a favor, hasta ese saldo, con comprobante. */
export function armarDevolucion(o: {
  id: string;
  monto: string;
  medio: MedioMovimientoCuenta;
  fecha: string;
  comprobanteId: string | null;
  saldo: string;
  moneda?: Moneda;
  hoy: string;
}): { cuerpo: AltaDevolucionCuentaCliente } | { errores: ErroresPago } {
  const m = validarMontoPositivo(o.monto);
  const aFavor = aCentavos(o.saldo) > 0n ? o.saldo : "0.00";
  const errores: ErroresPago = {
    monto:
      "error" in m
        ? m.error
        : aCentavos(m.monto) > aCentavos(aFavor)
          ? `No puede superar el saldo a favor (${montoParaMostrar(aFavor, o.moneda)}).`
          : undefined,
    fecha: fechaInvalida(o.fecha, o.hoy, "Elegí la fecha de la devolución."),
    comprobante: o.comprobanteId ? undefined : "Subí el comprobante de la devolución.",
  };
  if (!sinErrores(errores) || "error" in m) return { errores: limpio(errores) };
  return { cuerpo: { id: o.id, monto: m.monto, medio: o.medio, fecha: o.fecha, comprobanteId: o.comprobanteId! } };
}
