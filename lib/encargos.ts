// Spec 014: encargos a terceros (RF-1 a RF-5). Textos de estado, la entrega en
// lenguaje llano ("Llega el 15/3"), montos por moneda sin conversión (regla 2),
// plazo fijo o en días corridos del anticipo (regla 4, H3), versiones de los
// documentos (H11) y armado de pedidos. Es una vista previa: la API vuelve a
// validar, calcula saldos y márgenes y decide `puedo`.
import type {
  AltaDocumentoEncargo,
  AltaPagoProveedor,
  AnulacionPagoProveedor,
  CuotaEncargo,
  DocumentoEncargo,
  EncargoCliente,
  EncargoDisenador,
  EncargoEstudio,
  EncargoSegunRol,
  EncargosDeObra,
  EstadoEncargo,
  EstadoPagoProveedor,
  InstalacionEncargo,
  MedioPagoProveedor,
  Moneda,
  MontoPorMoneda,
  OrigenInstalacion,
  RecepcionEncargo,
  ReprogramacionEntrega,
  TipoDocumentoEncargo,
} from "@/lib/api/tipos";
import { mensajeDeError } from "@/lib/api/errores";
import { diaParaMostrar, validarMontoPositivo } from "@/lib/cobros";
import { aCentavos, montoParaMostrar } from "@/lib/presupuestos";

// ─── Textos ──────────────────────────────────────────────────────────────────

export const NOMBRE_ESTADO_ENCARGO: Record<EstadoEncargo, string> = {
  EN_FABRICACION: "En fabricación",
  ENTREGADO: "Entregado",
};

export const NOMBRE_TIPO_DOCUMENTO: Record<TipoDocumentoEncargo, string> = {
  PLANO: "Plano",
  ESPECIFICACION: "Especificación",
};

export const NOMBRE_ESTADO_PAGO_PROVEEDOR: Record<EstadoPagoProveedor, string> = {
  REGISTRADO: "Registrado",
  ANULADO: "Anulado",
};

export const NOMBRE_MEDIO_PAGO_PROVEEDOR: Record<MedioPagoProveedor, string> = {
  TRANSFERENCIA: "Transferencia",
  EFECTIVO: "Efectivo",
};

export const NOMBRE_ORIGEN_INSTALACION: Record<OrigenInstalacion, string> = {
  PARTIDA: "De una partida",
  MANUAL: "Vinculada a mano",
};

/** "2027-03-15" → "15/3". */
export function diaCorto(dia: string): string {
  const [, m, d] = dia.split("-").map(Number);
  return `${d}/${m}`;
}

type ConEntrega = {
  estado: EstadoEncargo;
  entrega: { fecha: string | null; desde?: string | null; hasta?: string | null; entregadoDia?: string | null };
};

/** "Llega el 15/3 (de 9:00 a 12:00)", "Entregado el 14/3" o "Fecha de entrega a confirmar" (H3). */
export function textoEntrega(e: ConEntrega): string {
  if (e.estado === "ENTREGADO") {
    const dia = e.entrega.entregadoDia ?? e.entrega.fecha;
    return dia ? `Entregado el ${diaCorto(dia)}` : "Entregado";
  }
  if (!e.entrega.fecha) return "Fecha de entrega a confirmar";
  const franja = e.entrega.desde && e.entrega.hasta ? ` (de ${e.entrega.desde} a ${e.entrega.hasta})` : "";
  return `Llega el ${diaCorto(e.entrega.fecha)}${franja}`;
}

/** El plazo del presupuesto contado en llano (regla 4, H3). */
export function textoPlazo(p: { dias: number | null; fecha: string | null }): string {
  if (p.fecha) return `Fijo: ${diaParaMostrar(p.fecha)}`;
  if (p.dias) return `A ${p.dias} ${p.dias === 1 ? "día corrido" : "días corridos"} del anticipo`;
  return "Sin plazo";
}

// ─── Montos por moneda (regla 2) ─────────────────────────────────────────────

/** El monto de una moneda en una lista por moneda; "0.00" si no aparece. */
export const montoDe = (lista: readonly MontoPorMoneda[], moneda: Moneda) => lista.find((m) => m.moneda === moneda)?.monto ?? "0.00";

/** "US$ 1.000,00 · $ 500,00", sin conversión; con la lista vacía, el cero de la moneda del encargo. */
export function montosPorMoneda(lista: readonly MontoPorMoneda[], monedaPorDefecto: Moneda = "ARS"): string {
  if (lista.length === 0) return montoParaMostrar("0.00", monedaPorDefecto);
  return [...lista]
    .sort((a, b) => a.moneda.localeCompare(b.moneda))
    .map((m) => montoParaMostrar(m.monto, m.moneda))
    .join(" · ");
}

/** El saldo queda en cero o a favor: no hay nada para pagar. */
export const saldoCubierto = (saldo: readonly MontoPorMoneda[]) => saldo.every((s) => aCentavos(s.monto) <= 0n);

/** El margen real de una moneda con su signo, para pintarlo (CA-5.2). */
export const margenNegativo = (monto: string) => aCentavos(monto) < 0n;

// ─── Proyecciones por rol (plan §6.8) ────────────────────────────────────────

/** Arquitecta o Administración: la vista trae `puedo` (y `margen` solo la Arquitecta). */
export const esVistaEstudio = (e: EncargoSegunRol): e is EncargoEstudio => "puedo" in e;
/** Cliente: trae lo pagado y el saldo, sin `puedo`. */
export const esVistaCliente = (e: EncargoSegunRol): e is EncargoCliente => !("puedo" in e) && "pagado" in e;
/** Diseñador: sin montos ni cuotas. */
export const esVistaDisenador = (e: EncargoSegunRol): e is EncargoDisenador => !("puedo" in e) && !("pagado" in e);

/**
 * T019 (R8): los encargos del cliente por obra (solo las obras con encargos) y,
 * si alguna obra no se pudo cargar, un error que la nombra; lo demás se muestra.
 */
export function encargosPorObra(
  obras: readonly { id: string; nombre: string }[],
  resultados: readonly PromiseSettledResult<EncargosDeObra>[],
): { obras: { obra: EncargosDeObra["obra"]; encargos: EncargoCliente[] }[]; error: string | null } {
  const fallidas = obras.flatMap((o, i) => (resultados[i]?.status === "rejected" ? [{ obra: o, motivo: (resultados[i] as PromiseRejectedResult).reason }] : []));
  const cargadas = resultados.flatMap((r) => (r.status === "fulfilled" ? [r.value] : []));
  return {
    obras: cargadas.map((v) => ({ obra: v.obra, encargos: v.encargos.filter(esVistaCliente) })).filter((v) => v.encargos.length > 0),
    error: fallidas.length
      ? `No pudimos cargar los encargos de ${fallidas.map((f) => f.obra.nombre).join(", ")}. ${mensajeDeError(fallidas[0].motivo)}`
      : null,
  };
}

/** CA-3.1: cuotas de hito de evento que se pueden marcar desde el encargo (004). */
export const hitosParaMarcar = (cuotas: readonly CuotaEncargo[]) =>
  cuotas.filter((c) => c.puedoMarcarHito && c.disparadorTipo === "HITO_EVENTO" && c.estado === "PROGRAMADA");

/** Las tareas vinculadas a mano (las de partida se calculan y no se editan, H5). */
export const tareasManuales = (instalaciones: readonly InstalacionEncargo[]) =>
  instalaciones.filter((i) => i.origen === "MANUAL").map((i) => i.tareaId);

/** Agrega o saca una tarea de la selección de instalación. */
export const alternarTarea = (ids: readonly string[], id: string) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]);

// ─── Documentos (H11) ────────────────────────────────────────────────────────

export type DocumentoConVersiones = DocumentoEncargo & { anteriores: DocumentoEncargo[] };

/**
 * Los documentos vigentes (sin sucesor), cada uno con sus versiones anteriores
 * de la más nueva a la más vieja, siguiendo `reemplazaId`.
 */
export function documentosConVersiones(documentos: readonly DocumentoEncargo[]): DocumentoConVersiones[] {
  const porId = new Map(documentos.map((d) => [d.id, d]));
  return documentos
    .filter((d) => !d.reemplazado)
    .map((d) => {
      const anteriores: DocumentoEncargo[] = [];
      let previo = d.reemplazaId ? porId.get(d.reemplazaId) : undefined;
      while (previo && !anteriores.includes(previo)) {
        anteriores.push(previo);
        previo = previo.reemplazaId ? porId.get(previo.reemplazaId) : undefined;
      }
      return { ...d, anteriores };
    });
}

export function armarDocumento(o: {
  id: string;
  tipo: TipoDocumentoEncargo;
  titulo: string;
  archivoId: string | null;
  reemplazaId?: string | null;
}): { cuerpo: AltaDocumentoEncargo } | { errores: { titulo?: string; archivo?: string } } {
  const titulo = o.titulo.trim();
  const errores = {
    titulo: !titulo ? "Escribí un título, por ejemplo \"Planta de la cocina\"." : titulo.length > 200 ? "Hasta 200 caracteres." : undefined,
    archivo: o.archivoId ? undefined : "Subí el archivo (imagen o PDF).",
  };
  if (errores.titulo || errores.archivo) return { errores: limpio(errores) };
  return { cuerpo: { id: o.id, tipo: o.tipo, titulo, archivoId: o.archivoId!, ...(o.reemplazaId ? { reemplazaId: o.reemplazaId } : {}) } };
}

// ─── Entrega (CA-3.2, CA-3.4, H6) ────────────────────────────────────────────

const limpio = <E extends Record<string, string | undefined>>(e: E) =>
  Object.fromEntries(Object.entries(e).filter(([, v]) => v)) as E;

const DIA = /^\d{4}-\d{2}-\d{2}$/;
const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;

const motivoInvalido = (motivo: string, falta: string) =>
  !motivo.trim() ? falta : motivo.trim().length > 500 ? "Hasta 500 caracteres." : undefined;

export type FormularioEntrega = { fecha: string; desde: string; hasta: string; motivo: string };
export type ErroresEntrega = Partial<Record<keyof FormularioEntrega, string>>;

/** Programar o reprogramar la entrega, siempre con motivo; la franja va completa o vacía. */
export function armarReprogramacion(version: number, f: FormularioEntrega): { cuerpo: ReprogramacionEntrega } | { errores: ErroresEntrega } {
  const desde = f.desde.trim();
  const hasta = f.hasta.trim();
  const errores: ErroresEntrega = {
    fecha: DIA.test(f.fecha) ? undefined : "Elegí la fecha de entrega.",
    desde: desde && !HORA.test(desde) ? "Hora como 09:00." : !desde && hasta ? "Completá desde qué hora." : undefined,
    hasta:
      hasta && !HORA.test(hasta)
        ? "Hora como 12:00."
        : desde && !hasta
          ? "Completá hasta qué hora."
          : desde && hasta && desde >= hasta
            ? "Tiene que ser después de «desde»."
            : undefined,
    motivo: motivoInvalido(f.motivo, "Contá por qué cambia la entrega."),
  };
  const e = limpio(errores);
  if (Object.keys(e).length) return { errores: e };
  return { cuerpo: { version, fecha: f.fecha, ...(desde ? { desde, hasta } : {}), motivo: f.motivo.trim() } };
}

/** Recibido: hoy o un día anterior (H6). */
export function armarRecepcion(version: number, fecha: string, hoy: string): { cuerpo: RecepcionEncargo } | { error: string } {
  if (!DIA.test(fecha)) return { error: "Elegí el día en que llegó." };
  if (fecha > hoy) return { error: "La fecha no puede ser futura." };
  return { cuerpo: { version, fecha } };
}

// ─── Pagos al proveedor (CA-5.1, H9) ─────────────────────────────────────────

export type ErroresPagoProveedor = { monto?: string; fecha?: string; comprobante?: string; notas?: string };

export function armarPagoProveedor(o: {
  id: string;
  monto: string;
  moneda: Moneda;
  fecha: string;
  medio: MedioPagoProveedor;
  comprobanteId: string | null;
  notas: string;
  hoy: string;
}): { cuerpo: AltaPagoProveedor } | { errores: ErroresPagoProveedor } {
  const m = validarMontoPositivo(o.monto);
  const notas = o.notas.trim();
  const errores = limpio({
    monto: "error" in m ? m.error : undefined,
    fecha: !DIA.test(o.fecha) ? "Elegí la fecha del pago." : o.fecha > o.hoy ? "La fecha no puede ser futura." : undefined,
    comprobante: o.comprobanteId ? undefined : "Subí el comprobante del pago.",
    notas: notas.length > 500 ? "Hasta 500 caracteres." : undefined,
  });
  if (Object.keys(errores).length || "error" in m) return { errores };
  return {
    cuerpo: {
      id: o.id,
      monto: m.monto,
      moneda: o.moneda,
      fecha: o.fecha,
      medio: o.medio,
      comprobanteId: o.comprobanteId!,
      ...(notas ? { notas } : {}),
    },
  };
}

export function armarAnulacionPago(version: number, motivo: string): { cuerpo: AnulacionPagoProveedor } | { error: string } {
  const e = motivoInvalido(motivo, "Contá por qué se anula el pago.");
  return e ? { error: e } : { cuerpo: { version, motivo: motivo.trim() } };
}

// ─── Plazo en el presupuesto (CA-1.1, H3) ────────────────────────────────────

export type TipoPlazo = "NINGUNO" | "FIJO" | "DIAS";
export type FormularioPlazo = { tipo: TipoPlazo; fecha: string; dias: string };

/** El plazo guardado en las variables del presupuesto (`fecha_entrega` o `dias_entrega`). */
export function plazoDeVariables(v: Record<string, number | string | null | undefined>): FormularioPlazo {
  const fecha = typeof v.fecha_entrega === "string" ? v.fecha_entrega : "";
  const dias = v.dias_entrega == null || v.dias_entrega === "" ? "" : String(v.dias_entrega);
  if (fecha) return { tipo: "FIJO", fecha, dias: "" };
  if (dias) return { tipo: "DIAS", fecha: "", dias };
  return { tipo: "NINGUNO", fecha: "", dias: "" };
}

/** Variables para el PATCH: uno de los dos plazos, el otro en null (nunca los dos). */
export function armarPlazo(
  f: FormularioPlazo,
  hoy: string,
): { variables: { dias_entrega: number | null; fecha_entrega: string | null } } | { error: string } {
  if (f.tipo === "NINGUNO") return { variables: { dias_entrega: null, fecha_entrega: null } };
  if (f.tipo === "FIJO") {
    if (!DIA.test(f.fecha)) return { error: "Elegí la fecha de entrega." };
    if (f.fecha < hoy) return { error: "La fecha de entrega no puede ser pasada." };
    return { variables: { dias_entrega: null, fecha_entrega: f.fecha } };
  }
  const dias = f.dias.trim();
  if (!/^\d+$/.test(dias) || Number(dias) < 1 || Number(dias) > 3650) return { error: "Escribí los días corridos, de 1 a 3650." };
  return { variables: { dias_entrega: Number(dias), fecha_entrega: null } };
}
