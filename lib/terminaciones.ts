// Spec 013: selecciones de terminaciones, visitas de compras y lista de
// compras (RF-1, RF-2, RF-5, RF-6). Textos, fecha límite en lenguaje llano,
// validación local de 2 a 4 opciones con a lo sumo una recomendada (espejo de
// `dominio/opciones.ts` del backend), totales en centavos exactos y armado de
// pedidos. Es una vista previa: la API vuelve a validar y decide `puedo`.
import { aIso } from "@/lib/agenda";
import type {
  AltaOpcionSeleccion,
  AltaSeleccion,
  AltaVisitaCompras,
  CompraEleccion,
  EdicionVisitaCompras,
  EstadoCompraEleccion,
  EstadoSeleccion,
  ItemListaCompras,
  OrigenListaCompras,
  ViaCompraEleccion,
} from "@/lib/api/tipos";
import { validarMontoPositivo } from "@/lib/cobros";
import { aCentavos, aDecimalApi, deCentavos } from "@/lib/presupuestos";

// ─── Textos ──────────────────────────────────────────────────────────────────

export const NOMBRE_ESTADO_SELECCION: Record<EstadoSeleccion, string> = {
  ABIERTA: "Abierta",
  ELEGIDA: "Elegida",
  CANCELADA: "Cancelada",
};

export const NOMBRE_ESTADO_COMPRA: Record<EstadoCompraEleccion, string> = {
  POR_COMPRAR: "Por comprar",
  COMPRADO: "Comprado",
  ENTREGADO: "Entregado",
};

export const NOMBRE_VIA: Record<ViaCompraEleccion, string> = {
  ESTUDIO: "Compra del estudio",
  CUENTA_CLIENTE: "Gasto del cliente",
  COMPRA_DIRECTA: "Compra directa del cliente",
  CATALOGO: "Catálogo del estudio",
};

/** Vías de una opción libre (CA-2.4); la del catálogo es siempre CATALOGO. */
export const VIAS_LIBRES: readonly ViaCompraEleccion[] = ["ESTUDIO", "CUENTA_CLIENTE", "COMPRA_DIRECTA"];

export const NOMBRE_ORIGEN_LISTA: Record<OrigenListaCompras, string> = {
  PEDIDO: "Pedido de materiales",
  ELECCION: "Elección del cliente",
  COMPRA_DIRECTA: "Compra directa",
};

export const NOMBRE_ESTADO_VISITA = { AGENDADA: "Agendada", CANCELADA: "Cancelada", REALIZADA: "Realizada" } as const;

/** H13: las visitas pasadas y no canceladas se muestran como realizadas. */
export const estadoVisita = (v: { estado: "AGENDADA" | "CANCELADA"; pasada: boolean }) =>
  v.estado === "CANCELADA" ? NOMBRE_ESTADO_VISITA.CANCELADA : v.pasada ? NOMBRE_ESTADO_VISITA.REALIZADA : NOMBRE_ESTADO_VISITA.AGENDADA;

// ─── Fecha límite (CA-2.2, H4) ───────────────────────────────────────────────

const aUtc = (dia: string) => {
  const [a, m, d] = dia.split("-").map(Number);
  return Date.UTC(a, m - 1, d);
};

/** Días de `desde` a `hasta` ("AAAA-MM-DD"); negativo si ya pasó. */
export const diasEntre = (desde: string, hasta: string) => Math.round((aUtc(hasta) - aUtc(desde)) / 86_400_000);

/** "2027-01-15" → "15/1". */
export function diaCorto(dia: string): string {
  const [, m, d] = dia.split("-").map(Number);
  return `${d}/${m}`;
}

type ConFecha = { estado: EstadoSeleccion; fechaLimite: string };

/** Para el cliente: "Elegí hasta el 15/1", "Elegí hoy", y vencida aún se puede elegir (H4). */
export function fechaLimiteParaCliente(s: ConFecha, hoy: string): string | null {
  if (s.estado !== "ABIERTA") return null;
  const d = diasEntre(hoy, s.fechaLimite);
  if (d < 0) return `La fecha para elegir era el ${diaCorto(s.fechaLimite)}: todavía podés elegir.`;
  if (d === 0) return "Elegí hoy: es el último día.";
  if (d === 1) return "Elegí hasta mañana.";
  return `Elegí hasta el ${diaCorto(s.fechaLimite)}.`;
}

/** Para el estudio: "Vence en 3 días (15/1)", "Vence hoy", "Vencida el 15/1". */
export function fechaLimiteParaEstudio(s: ConFecha, hoy: string): string | null {
  if (s.estado !== "ABIERTA") return null;
  const d = diasEntre(hoy, s.fechaLimite);
  if (d < 0) return `Vencida el ${diaCorto(s.fechaLimite)}`;
  if (d === 0) return "Vence hoy";
  if (d === 1) return "Vence mañana";
  return `Vence en ${d} días (${diaCorto(s.fechaLimite)})`;
}

/** Cantidad de selecciones que esperan la elección del cliente. */
export const paraElegir = (selecciones: readonly { estado: EstadoSeleccion }[]) => selecciones.filter((s) => s.estado === "ABIERTA").length;

/** La opción elegida de una selección, si hay. */
export function opcionElegida<O extends { id: string }>(s: { opcionElegidaId: string | null; opciones: readonly O[] }): O | null {
  return s.opcionElegidaId ? (s.opciones.find((o) => o.id === s.opcionElegidaId) ?? null) : null;
}

/** La acción principal del cliente en la ficha, según `puedo` (Const. X: una por pantalla). */
export function accionCliente(s: { puedo: { elegir: boolean; pagar: boolean } }): "ELEGIR" | "PAGAR" | null {
  if (s.puedo.elegir) return "ELEGIR";
  if (s.puedo.pagar) return "PAGAR";
  return null;
}

// ─── Montos ──────────────────────────────────────────────────────────────────

/** Cantidad × precio unitario al centavo, mitad hacia arriba (como `totalLinea` del backend). */
export function totalOpcion(cantidad: string, precioUnitario: string): string {
  const p = aCentavos(cantidad) * aCentavos(precioUnitario);
  return deCentavos((p + 50n) / 100n);
}

// ─── Nueva selección (CA-1.1, H2, H6) ────────────────────────────────────────

export type BorradorOpcion = {
  id: string;
  tipo: "LIBRE" | "CATALOGO";
  titulo: string;
  fotoId: string | null;
  link: string;
  precioOrientativo: string;
  medidas: string;
  notas: string;
  recomendada: boolean;
  productoId: string | null;
  cantidad: string;
};

export const opcionVacia = (id: string, tipo: BorradorOpcion["tipo"] = "LIBRE"): BorradorOpcion => ({
  id,
  tipo,
  titulo: "",
  fotoId: null,
  link: "",
  precioOrientativo: "",
  medidas: "",
  notas: "",
  recomendada: false,
  productoId: null,
  cantidad: tipo === "CATALOGO" ? "1" : "",
});

/** Marca una sola recomendada (o ninguna, si se toca la que ya estaba). */
export function marcarRecomendada(opciones: readonly BorradorOpcion[], id: string): BorradorOpcion[] {
  return opciones.map((o) => ({ ...o, recomendada: o.id === id ? !o.recomendada : false }));
}

const esLink = (v: string) => /^https?:\/\/\S+\.\S+/.test(v);

/** Problema de una opción, o undefined si está bien (espejo de la API). */
function problemaOpcion(o: BorradorOpcion): string | undefined {
  if (o.tipo === "CATALOGO") {
    if (!o.productoId) return "Elegí un producto del catálogo.";
    const c = aDecimalApi(o.cantidad);
    if (!c || aCentavos(c) <= 0n) return "La cantidad tiene que ser mayor que cero.";
    return undefined;
  }
  const titulo = o.titulo.trim();
  if (!titulo) return "Poné un título a la opción.";
  if (titulo.length > 200) return "El título va hasta 200 caracteres.";
  const link = o.link.trim();
  if (!o.fotoId && !link) return "Subí una foto o pegá un link.";
  if (link && (!esLink(link) || link.length > 500)) return "El link tiene que empezar con http:// o https://.";
  if (o.precioOrientativo.trim()) {
    const m = validarMontoPositivo(o.precioOrientativo);
    if ("error" in m) return `Precio de referencia: ${m.error}`;
  }
  if (o.medidas.trim().length > 200) return "Las medidas van hasta 200 caracteres.";
  if (o.notas.trim().length > 1000) return "Las notas van hasta 1000 caracteres.";
  return undefined;
}

/** De 2 a 4 opciones, a lo sumo una recomendada; cada una completa según su tipo. */
export function validarOpciones(opciones: readonly BorradorOpcion[]): { general?: string; porOpcion: Record<string, string> } {
  const porOpcion: Record<string, string> = {};
  for (const o of opciones) {
    const p = problemaOpcion(o);
    if (p) porOpcion[o.id] = p;
  }
  const general =
    opciones.length < 2 || opciones.length > 4
      ? "Una selección lleva de 2 a 4 opciones."
      : opciones.filter((o) => o.recomendada).length > 1
        ? "Solo una opción puede ser la recomendada."
        : undefined;
  return general ? { general, porOpcion } : { porOpcion };
}

function opcionParaApi(o: BorradorOpcion): AltaOpcionSeleccion {
  if (o.tipo === "CATALOGO") return { id: o.id, recomendada: o.recomendada, productoId: o.productoId!, cantidad: aDecimalApi(o.cantidad)! };
  const opt = (v: string) => v.trim() || undefined;
  const precio = o.precioOrientativo.trim() ? aDecimalApi(o.precioOrientativo)! : undefined;
  return Object.fromEntries(
    Object.entries({
      id: o.id,
      titulo: o.titulo.trim(),
      fotoId: o.fotoId ?? undefined,
      link: opt(o.link),
      precioOrientativo: precio,
      medidas: opt(o.medidas),
      notas: opt(o.notas),
      recomendada: o.recomendada,
    }).filter(([, v]) => v !== undefined),
  ) as AltaOpcionSeleccion;
}

export type ErroresSeleccion = {
  ubicacion?: string;
  titulo?: string;
  descripcion?: string;
  fechaLimite?: string;
  opciones?: string;
  porOpcion?: Record<string, string>;
};

/** `POST /obras/{obraId}/selecciones`: fecha límite desde hoy y opciones válidas. */
export function armarSeleccion(o: {
  id: string;
  ubicacion: string;
  titulo: string;
  descripcion: string;
  fechaLimite: string;
  opciones: readonly BorradorOpcion[];
  hoy: string;
}): { cuerpo: AltaSeleccion } | { errores: ErroresSeleccion } {
  const ubicacion = o.ubicacion.trim();
  const titulo = o.titulo.trim();
  const descripcion = o.descripcion.trim();
  const op = validarOpciones(o.opciones);
  const errores: ErroresSeleccion = {
    ubicacion: !ubicacion ? "Escribí el ítem o ambiente, por ejemplo Baño principal." : ubicacion.length > 120 ? "Hasta 120 caracteres." : undefined,
    titulo: !titulo ? "Escribí qué hay que elegir, por ejemplo Grifería." : titulo.length > 200 ? "Hasta 200 caracteres." : undefined,
    descripcion: descripcion.length > 1000 ? "Hasta 1000 caracteres." : undefined,
    fechaLimite: !/^\d{4}-\d{2}-\d{2}$/.test(o.fechaLimite)
      ? "Elegí la fecha límite."
      : o.fechaLimite < o.hoy
        ? "La fecha límite tiene que ser hoy o después."
        : undefined,
    opciones: op.general,
    porOpcion: Object.keys(op.porOpcion).length ? op.porOpcion : undefined,
  };
  if (Object.values(errores).some(Boolean))
    return { errores: Object.fromEntries(Object.entries(errores).filter(([, v]) => v)) as ErroresSeleccion };
  return {
    cuerpo: {
      id: o.id,
      ubicacion,
      titulo,
      ...(descripcion ? { descripcion } : {}),
      fechaLimite: o.fechaLimite,
      opciones: o.opciones.map(opcionParaApi),
    },
  };
}

// ─── Prórroga, motivos y comentarios ─────────────────────────────────────────

/** `PATCH /selecciones/{id}/fecha-limite`: solo hacia hoy o después. */
export function armarProrroga(version: number, fecha: string, hoy: string): { cuerpo: { version: number; fechaLimite: string } } | { error: string } {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return { error: "Elegí la nueva fecha límite." };
  if (fecha < hoy) return { error: "La fecha límite tiene que ser hoy o después." };
  return { cuerpo: { version, fechaLimite: fecha } };
}

/** Cancelar o reabrir (selección) y cancelar (visita) exigen motivo. */
export function armarMotivo(version: number, motivo: string, falta: string): { cuerpo: { version: number; motivo: string } } | { error: string } {
  const m = motivo.trim();
  if (!m) return { error: falta };
  if (m.length > 2000) return { error: "Hasta 2000 caracteres." };
  return { cuerpo: { version, motivo: m } };
}

/** `POST /selecciones/{id}/comentarios` (H16: inmutable, idempotente por id). */
export function armarComentario(id: string, texto: string): { cuerpo: { id: string; texto: string } } | { error: string } {
  const t = texto.trim();
  if (!t) return { error: "Escribí tu comentario." };
  if (t.length > 1000) return { error: "Hasta 1000 caracteres." };
  return { cuerpo: { id, texto: t } };
}

// ─── Compra de la elección (CA-2.3, CA-2.4, H9) ──────────────────────────────

/** Estados a los que puede avanzar la compra: solo hacia adelante, con salto permitido. */
export function comprasPosibles(estadoCompra: EstadoCompraEleccion | null): EstadoCompraEleccion[] {
  if (estadoCompra === "POR_COMPRAR") return ["COMPRADO", "ENTREGADO"];
  if (estadoCompra === "COMPRADO") return ["ENTREGADO"];
  return [];
}

/** La vía es obligatoria al salir de Por comprar en una opción libre. */
export const viaRequerida = (estadoCompra: EstadoCompraEleccion | null, delCatalogo: boolean) =>
  estadoCompra === "POR_COMPRAR" && !delCatalogo;

/** `POST /selecciones/{id}/compra`. */
export function armarCompra(o: {
  version: number;
  estado: EstadoCompraEleccion | "";
  via: ViaCompraEleccion | "";
  estadoActual: EstadoCompraEleccion | null;
  delCatalogo: boolean;
}): { cuerpo: CompraEleccion } | { error: string } {
  if (o.estado !== "COMPRADO" && o.estado !== "ENTREGADO") return { error: "Elegí si ya se compró o ya se entregó." };
  if (!comprasPosibles(o.estadoActual).includes(o.estado)) return { error: "La compra solo avanza: por comprar, comprado, entregado." };
  if (viaRequerida(o.estadoActual, o.delCatalogo)) {
    if (!o.via || !VIAS_LIBRES.includes(o.via)) return { error: "Elegí por qué vía se compró." };
    return { cuerpo: { version: o.version, estado: o.estado, via: o.via } };
  }
  return { cuerpo: { version: o.version, estado: o.estado } };
}

// ─── Visitas de compras (CA-5.1, H13) ────────────────────────────────────────

/** Líneas de la lista a comprar, una por renglón, sin vacías. */
export const listaDeTexto = (texto: string) =>
  texto
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

/** La web precarga la lista con las elecciones por comprar ("Baño principal: Grifería X"). */
export function listaPrecargada(
  selecciones: readonly { estado: EstadoSeleccion; ubicacion: string; titulo: string; estadoCompra: EstadoCompraEleccion | null; opcionElegidaId: string | null; opciones: readonly { id: string; titulo: string }[] }[],
): string[] {
  return selecciones
    .filter((s) => s.estado === "ELEGIDA" && s.estadoCompra === "POR_COMPRAR")
    .map((s) => `${s.ubicacion}: ${opcionElegida(s)?.titulo ?? s.titulo}`.slice(0, 200))
    .slice(0, 30);
}

export type FormularioVisita = { fecha: string; hora: string; duracionMin: string; lugar: string; lista: string };
export type ErroresVisita = Partial<Record<keyof FormularioVisita, string>>;

function validarVisita(f: FormularioVisita, ahora: Date) {
  const lugar = f.lugar.trim();
  const lista = listaDeTexto(f.lista);
  const duracion = Number(f.duracionMin);
  const conFecha = /^\d{4}-\d{2}-\d{2}$/.test(f.fecha) && /^\d{2}:\d{2}$/.test(f.hora);
  const inicio = conFecha ? aIso(f.fecha, f.hora) : null;
  const errores: ErroresVisita = {
    fecha: !conFecha ? "Elegí el día y la hora." : new Date(inicio!).getTime() <= ahora.getTime() ? "La visita tiene que ser en el futuro." : undefined,
    duracionMin:
      !Number.isInteger(duracion) || duracion < 15 || duracion > 480 ? "La duración va de 15 a 480 minutos." : undefined,
    lugar: !lugar ? "Escribí el lugar." : lugar.length > 300 ? "Hasta 300 caracteres." : undefined,
    lista: !lista.length
      ? "Escribí al menos una cosa para comprar."
      : lista.length > 30
        ? "Hasta 30 renglones."
        : lista.some((l) => l.length > 200)
          ? "Cada renglón va hasta 200 caracteres."
          : undefined,
  };
  if (Object.values(errores).some(Boolean))
    return { errores: Object.fromEntries(Object.entries(errores).filter(([, v]) => v)) as ErroresVisita };
  return { datos: { inicio: inicio!, duracionMin: duracion, lugar, lista } };
}

/** `POST /obras/{obraId}/visitas-compras`: inicio futuro, lugar y de 1 a 30 líneas. */
export function armarVisita(id: string, f: FormularioVisita, ahora: Date): { cuerpo: AltaVisitaCompras } | { errores: ErroresVisita } {
  const r = validarVisita(f, ahora);
  return r.datos ? { cuerpo: { id, ...r.datos } } : { errores: r.errores ?? {} };
}

/** `PATCH /visitas-compras/{id}` con todos los campos y la versión. */
export function armarEdicionVisita(version: number, f: FormularioVisita, ahora: Date): { cuerpo: EdicionVisitaCompras } | { errores: ErroresVisita } {
  const r = validarVisita(f, ahora);
  return r.datos ? { cuerpo: { version, ...r.datos } } : { errores: r.errores ?? {} };
}

// ─── Lista de compras (CA-6.1) ───────────────────────────────────────────────

export type FiltroLista = EstadoCompraEleccion | "TODOS";

export const filtrarLista = (items: readonly ItemListaCompras[], filtro: FiltroLista) =>
  filtro === "TODOS" ? [...items] : items.filter((i) => i.estado === filtro);

/** A dónde lleva cada ítem de la lista dentro de la obra. */
export function enlaceDeItem(obraId: string, i: Pick<ItemListaCompras, "enlace">): string {
  if ("seleccionId" in i.enlace) return `/obras/${obraId}/terminaciones#seleccion-${i.enlace.seleccionId}`;
  return `/obras/${obraId}?pestana=MATERIALES`;
}
