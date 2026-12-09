import type { CampoAumento, CuotaPlan, DisparadorTipo, EstadoPresupuesto, Moneda, TipoPresupuesto } from "./api/tipos";

// ─── Nombres para mostrar ───────────────────────────────────────────────────

export const NOMBRE_ESTADO_PRESUPUESTO: Record<EstadoPresupuesto, string> = {
  BORRADOR: "Borrador",
  ENVIADO: "Enviado",
  VISTO: "Visto",
  ACEPTADO: "Aceptado",
  CAMBIOS_SOLICITADOS: "Cambios solicitados",
  VENCIDO: "Vencido",
  ANULADO: "Anulado",
};

export const NOMBRE_TIPO_PRESUPUESTO: Record<TipoPresupuesto, string> = {
  OBRA: "Obra",
  ENCARGO: "Encargo",
};

export const NOMBRE_CAMPO_AUMENTO: Record<CampoAumento, string> = {
  costoMo: "Costo de mano de obra",
  precioMo: "Precio de mano de obra",
  costoMat: "Costo de materiales",
  precioMat: "Precio de materiales",
};

export const NOMBRE_DISPARADOR: Record<DisparadorTipo, string> = {
  AL_ACEPTAR: "Al aceptar (seña)",
  FECHA: "Fecha fija",
  HITO_CRONOGRAMA: "Hito del cronograma",
  HITO_EVENTO: "Hito de evento",
  RELATIVO: "Plazo relativo",
};

/** CA-1.1: unidades habituales; se puede escribir otra. */
export const UNIDADES = ["m²", "ml", "un", "h", "gl", "kg", "m³"];

/** Estados en los que la Arquitecta todavía edita el contenido (CA-12.3). */
export const esEditable = (estado: EstadoPresupuesto) => estado === "BORRADOR";
/** Estados desde los que se genera una versión nueva (CA-12.3, CA-16.3). */
export const admiteVersionNueva = (estado: EstadoPresupuesto) =>
  estado === "ENVIADO" || estado === "VISTO" || estado === "CAMBIOS_SOLICITADOS";
/** CA-18.1. */
export const esAnulable = (estado: EstadoPresupuesto) => estado === "BORRADOR" || estado === "ENVIADO" || estado === "VISTO";

/** Avisos del alta (ítems inactivos omitidos de una plantilla) que el editor muestra una vez. */
export const claveAvisos = (id: string) => `presupuesto-avisos-${id}`;

// ─── Montos: texto decimal exacto, como los manda la API ───────────────────

/** "1234567.5" → "$ 1.234.567,50" (o "US$ …"), sin pasar por float. */
export function montoParaMostrar(valor: string | null | undefined, moneda: Moneda = "ARS"): string {
  if (valor == null || valor === "") return "—";
  const c = aCentavos(valor);
  const negativo = c < 0n;
  const abs = negativo ? -c : c;
  const entero = (abs / 100n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  const dec = (abs % 100n).toString().padStart(2, "0");
  return `${negativo ? "−" : ""}${moneda === "USD" ? "US$" : "$"} ${entero},${dec}`;
}

/** "12.5" → "12,5 %" (sin ceros de más). */
export function porcentajeParaMostrar(valor: string | null | undefined): string {
  if (valor == null || valor === "") return "—";
  const limpio = valor.includes(".") ? valor.replace(/0+$/, "").replace(/\.$/, "") : valor;
  return `${limpio.replace(".", ",")} %`;
}

/** Cantidad "10.500" → "10,5". */
export function cantidadParaMostrar(valor: string): string {
  const limpio = valor.includes(".") ? valor.replace(/0+$/, "").replace(/\.$/, "") : valor;
  return limpio.replace(".", ",");
}

/**
 * Lo que escribe la persona ("1.234,50", "1234.5", "12,5") → texto decimal
 * para la API ("1234.50"). null si está vacío; undefined si no es válido.
 * `decimales` es el máximo permitido (2 para montos, 3 para cantidades).
 */
export function aDecimalApi(texto: string, decimales = 2): string | null | undefined {
  let t = texto.trim().replace(/\s|\$|US\$/g, "");
  if (!t) return null;
  // Con coma decimal, los puntos son de miles.
  if (t.includes(",")) t = t.replace(/\./g, "").replace(",", ".");
  if (!new RegExp(`^\\d+(\\.\\d{1,${decimales}})?$`).test(t)) return undefined;
  const [entero, fraccion = ""] = t.split(".");
  const e = entero.replace(/^0+(?=\d)/, "");
  return decimales === 2 ? `${e}.${fraccion.padEnd(2, "0")}` : fraccion ? `${e}.${fraccion}` : e;
}

/** Texto decimal → centavos exactos (redondeo a 2 decimales, mitad hacia arriba). */
export function aCentavos(valor: string): bigint {
  const negativo = valor.trim().startsWith("-");
  const [entero, fraccion = ""] = valor.trim().replace(/^-/, "").split(".");
  const tres = (fraccion + "000").slice(0, 3);
  let c = BigInt(entero || "0") * 100n + BigInt(tres.slice(0, 2));
  if (Number(tres[2]) >= 5) c += 1n;
  return negativo ? -c : c;
}

export function deCentavos(c: bigint): string {
  const negativo = c < 0n;
  const abs = negativo ? -c : c;
  return `${negativo ? "-" : ""}${abs / 100n}.${(abs % 100n).toString().padStart(2, "0")}`;
}

/** Porcentaje "21" o "5.5" → fracción exacta {num, den}. */
function fraccion(pct: string): { num: bigint; den: bigint } {
  const [e, f = ""] = pct.split(".");
  const den = 100n * 10n ** BigInt(f.length);
  return { num: BigInt(e + f), den };
}

/** a × num / den, redondeado a entero mitad hacia arriba (a ≥ 0). */
function proporcion(a: bigint, num: bigint, den: bigint): bigint {
  return (a * num * 2n + den) / (2n * den);
}

/**
 * CA-15.2: total de las partidas tildadas, con las mismas reglas de la API
 * (imprevistos sobre el precio y el IVA sobre precio + imprevistos, un solo
 * redondeo por renglón). Es una vista previa: el total que vale lo calcula
 * la API al aceptar.
 */
export function totalDeSeleccion(
  precios: string[],
  pctImprevistos: string,
  pctIva: string | null,
): { subtotal: string; imprevistos: string; iva: string | null; total: string } {
  const subtotal = precios.reduce((s, p) => s + aCentavos(p), 0n);
  const imp = fraccion(pctImprevistos);
  const imprevistos = proporcion(subtotal, imp.num, imp.den);
  const sinIva = subtotal + imprevistos;
  const iva = pctIva ? proporcion(sinIva, fraccion(pctIva).num, fraccion(pctIva).den) : null;
  return {
    subtotal: deCentavos(subtotal),
    imprevistos: deCentavos(imprevistos),
    iva: iva == null ? null : deCentavos(iva),
    total: deCentavos(sinIva + (iva ?? 0n)),
  };
}

/**
 * CA-10.4: el plan repartido en proporción al nuevo total; la última cuota
 * con monto absorbe el redondeo. Vista previa del planPropuesto de la API.
 */
export function repartirEnProporcion(montos: string[], nuevoTotal: string): string[] {
  const originales = montos.map(aCentavos);
  const original = originales.reduce((s, m) => s + m, 0n);
  if (original === 0n) return montos.map(() => "0.00");
  const total = aCentavos(nuevoTotal);
  const nuevos = originales.map((m) => proporcion(m, total, original));
  const ultima = originales.findLastIndex((m) => m !== 0n);
  nuevos[ultima] = total - nuevos.reduce((s, m, i) => (i === ultima ? s : s + m), 0n);
  return nuevos.map(deCentavos);
}

/** Texto de un disparador, como lo ve el cliente (mismo texto que la API). */
export function disparadorEnTexto(c: Pick<CuotaPlan, "disparadorTipo" | "disparadorValor">): string {
  const v = (c.disparadorValor ?? {}) as { fecha?: string; hito?: string; dias?: number; desde?: string };
  switch (c.disparadorTipo) {
    case "AL_ACEPTAR":
      return "Al aceptar (seña)";
    case "FECHA":
      return v.fecha ? `El ${v.fecha.split("-").reverse().join("/")}` : "Fecha a definir";
    case "HITO_CRONOGRAMA":
    case "HITO_EVENTO":
      return v.hito ?? "";
    case "RELATIVO":
      return `A los ${v.dias ?? 0} días${v.desde ? ` de ${v.desde.toLowerCase()}` : ""}`;
  }
}

/** Días de vigencia, en palabras. */
export function vigenciaEnTexto(dias: number | null | undefined): string {
  if (dias == null) return "";
  if (dias < 0) return "Vencido";
  if (dias === 0) return "Vence hoy";
  return dias === 1 ? "Queda 1 día" : `Quedan ${dias} días`;
}

/** Variables de cláusula que reconoce la API (CA-4.1). */
export const VARIABLES_CLAUSULA = ["N", "plan", "dias_entrega", "meses_garantia"] as const;

/** Las variables `{x}` de un texto que la API no reconoce. */
export function variablesDesconocidas(texto: string): string[] {
  const usadas = [...texto.matchAll(/\{(\w+)\}/g)].map((m) => m[1]);
  return [...new Set(usadas.filter((v) => !(VARIABLES_CLAUSULA as readonly string[]).includes(v)))];
}

/** Mueve un elemento de una lista (arrastrar y soltar o flechas). */
export function mover<T>(lista: T[], desde: number, hasta: number): T[] {
  if (desde === hasta || desde < 0 || hasta < 0 || desde >= lista.length || hasta >= lista.length) return lista;
  const copia = [...lista];
  const [x] = copia.splice(desde, 1);
  copia.splice(hasta, 0, x);
  return copia;
}

/**
 * CA-1.3: margen de un ítem mientras se edita (precio − costo, % sobre el
 * precio), con la misma regla que la API. null si algún valor no es válido.
 */
export function margenDeItem(v: { costoMo: string; precioMo: string; costoMat: string; precioMat: string }) {
  const montos = [v.costoMo, v.precioMo, v.costoMat, v.precioMat].map((x) => aDecimalApi(x || "0"));
  if (montos.some((m) => m == null)) return null;
  const [cMo, pMo, cMat, pMat] = (montos as string[]).map(aCentavos);
  const precio = pMo + pMat;
  const margen = precio - (cMo + cMat);
  // % con 2 decimales, redondeado mitad hacia arriba (lejos de cero).
  const pct =
    precio === 0n ? 0n : ((margen < 0n ? -1n : 1n) * ((margen < 0n ? -margen : margen) * 10000n * 2n + precio)) / (2n * precio);
  return { margen: deCentavos(margen), margenPct: deCentavos(pct) };
}

export type Orden = { id: string; items: string[] }[];

/**
 * CA-6.4: mueve un ítem a otro lugar, dentro del mismo ambiente o a otro.
 * `indice` es la posición final en el ambiente destino. Devuelve el orden
 * completo que espera PUT /presupuestos/{id}/orden; sin cambios, el mismo.
 */
export function moverItem(orden: Orden, itemId: string, destinoId: string, indice: number): Orden {
  const origen = orden.find((a) => a.items.includes(itemId));
  const destino = orden.find((a) => a.id === destinoId);
  if (!origen || !destino) return orden;
  const desde = origen.items.indexOf(itemId);
  if (origen === destino && indice === desde) return orden;
  const sinItem = orden.map((a) => (a === origen ? { ...a, items: a.items.filter((i) => i !== itemId) } : a));
  return sinItem.map((a) => {
    if (a.id !== destinoId) return a;
    const items = [...a.items];
    items.splice(Math.max(0, Math.min(indice, items.length)), 0, itemId);
    return { ...a, items };
  });
}

type DatosDeSeleccion = {
  tipo: TipoPresupuesto;
  partidas: { id: string; precio: string; estado: "PENDIENTE" | "ACEPTADA" }[];
  renglones: { imprevistos: { porcentaje: string } | null; iva: { porcentaje: string } | null };
  cuotas: { monto: string }[];
};

/**
 * CA-15.2: total y cuotas de un encargo con las partidas que el cliente
 * tildó. Es una vista previa: la API recalcula al aceptar. Devuelve null
 * cuando valen los números de la API (obra, o todas las partidas elegidas).
 */
export function previaDeAceptacion(p: DatosDeSeleccion, elegidas: string[]): { total: string; cuotas: string[] } | null {
  if (p.tipo !== "ENCARGO") return null;
  const pendientes = p.partidas.filter((x) => x.estado === "PENDIENTE");
  if (pendientes.every((x) => elegidas.includes(x.id))) return null;
  const precios = p.partidas.filter((x) => x.estado === "ACEPTADA" || elegidas.includes(x.id)).map((x) => x.precio);
  const { total } = totalDeSeleccion(precios, p.renglones.imprevistos?.porcentaje ?? "0", p.renglones.iva?.porcentaje ?? null);
  return { total, cuotas: repartirEnProporcion(p.cuotas.map((c) => c.monto), total) };
}

/**
 * H16: lo que «Guardar como plantilla» deja afuera, para avisarlo antes.
 * La plantilla lleva ambientes e ítems del catálogo; no ítems libres ni partidas.
 */
export function omitidoEnPlantilla(p: {
  tipo: TipoPresupuesto;
  ambientes: { items: { itemCatalogoId: string | null }[] }[];
  partidas: unknown[];
}): string | null {
  if (p.tipo === "ENCARGO" && p.partidas.length)
    return `No se guardan ${p.partidas.length === 1 ? "la partida" : `las ${p.partidas.length} partidas`} del encargo: la plantilla solo lleva ambientes e ítems del catálogo.`;
  const libres = p.ambientes.reduce((n, a) => n + a.items.filter((i) => i.itemCatalogoId == null).length, 0);
  if (!libres) return null;
  return libres === 1
    ? "No se guarda 1 ítem libre: la plantilla solo lleva ítems del catálogo."
    : `No se guardan ${libres} ítems libres: la plantilla solo lleva ítems del catálogo.`;
}
