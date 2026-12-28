/**
 * Subida de fotos y adjuntos del relevamiento (CA-5.3): se comprimen en el
 * celular y suben por tus, que retoma desde donde quedó si se corta la señal.
 */

const LADO_MAXIMO = 2048;
const CALIDAD_JPEG = 0.82;

export function dimensionesComprimidas(ancho: number, alto: number): { ancho: number; alto: number } {
  const escala = Math.min(1, LADO_MAXIMO / Math.max(ancho, alto));
  return { ancho: Math.round(ancho * escala), alto: Math.round(alto * escala) };
}

/** null: tipo no admitido por la API. HEIC no se puede redibujar en todos los navegadores. */
export function tipoParaSubir(tipo: string): { comprimir: boolean; tipo: string } | null {
  if (["image/jpeg", "image/png", "image/webp"].includes(tipo)) return { comprimir: true, tipo: "image/jpeg" };
  if (tipo === "image/heic" || tipo === "application/pdf") return { comprimir: false, tipo };
  return null;
}

export type Destino = { entidad: "ambiente" | "relevamiento"; entidadId: string };

export function metadatosTus(m: Destino & { nombre: string; tipo: string }): Record<string, string> {
  return { entidad: m.entidad, entidadId: m.entidadId, nombre: m.nombre, tipo: m.tipo, filetype: m.tipo };
}

/** Redibuja la foto en JPEG con el lado mayor acotado. Solo en el navegador. */
export async function comprimir(archivo: File): Promise<File> {
  const imagen = await createImageBitmap(archivo, { imageOrientation: "from-image" });
  const { ancho, alto } = dimensionesComprimidas(imagen.width, imagen.height);
  const lienzo = document.createElement("canvas");
  lienzo.width = ancho;
  lienzo.height = alto;
  lienzo.getContext("2d")!.drawImage(imagen, 0, 0, ancho, alto);
  imagen.close();
  const blob = await new Promise<Blob | null>((r) => lienzo.toBlob(r, "image/jpeg", CALIDAD_JPEG));
  if (!blob) return archivo;
  const nombre = archivo.name.replace(/\.[^.]+$/, "") + ".jpg";
  return new File([blob], nombre, { type: "image/jpeg" });
}

// ─── Cola visible ────────────────────────────────────────────────────────────

export type EstadoSubida = "esperando" | "subiendo" | "error" | "lista";
export type ItemSubida = {
  id: string;
  nombre: string;
  /** Dónde va, para mostrarlo: "Cocina", "Adjuntos". */
  destino: string;
  estado: EstadoSubida;
  progreso: number;
  error?: string;
};

export class ColaSubidas {
  items: ItemSubida[] = [];
  private oyentes = new Set<() => void>();
  private siguiente = 1;

  suscribir = (oyente: () => void) => {
    this.oyentes.add(oyente);
    return () => {
      this.oyentes.delete(oyente);
    };
  };

  obtener = () => this.items;

  private avisar() {
    this.items = [...this.items];
    for (const o of this.oyentes) o();
  }

  get pendientes(): number {
    return this.items.filter((i) => i.estado !== "lista").length;
  }

  agregar(datos: { nombre: string; destino: string }): string {
    const id = String(this.siguiente++);
    this.items.push({ id, ...datos, estado: "esperando", progreso: 0 });
    this.avisar();
    return id;
  }

  actualizar(id: string, cambios: Partial<Omit<ItemSubida, "id">>) {
    const i = this.items.findIndex((x) => x.id === id);
    if (i === -1) return;
    this.items[i] = { ...this.items[i], ...cambios };
    if (cambios.estado && cambios.estado !== "error") delete this.items[i].error;
    this.avisar();
  }

  limpiarListas() {
    this.items = this.items.filter((i) => i.estado !== "lista");
    this.avisar();
  }
}

// ─── Spec 009: archivos de materiales ────────────────────────────────────────

/** Destinos de la 009: fotos de recepción, comprobantes y facturas de compras directas. */
export type DestinoMateriales =
  | { entidad: "entrega-foto"; entidadId: string }
  | { entidad: "compra-comprobante"; entidadId: string }
  | { entidad: "compra-directa-factura"; entidadId: string };

/**
 * Destinos de la 010 (plan §6.1 y §6.3): foto del legajo o de un ayudante y
 * documentos (`entidadId` = legajo), y comprobantes de pagos y anticipos
 * (`entidadId` = contratista).
 */
export type DestinoLegajos =
  | { entidad: "legajo-foto"; entidadId: string }
  | { entidad: "legajo-documento"; entidadId: string }
  | { entidad: "pago-contratista-comprobante"; entidadId: string };

/**
 * Destinos de la 011 (plan §6.1 y §6.2), con `entidadId` = obra: recibo del
 * gasto (foto o PDF, H4) y comprobante de entrega, ampliación o reintegro.
 */
export type DestinoCajaChica = { entidad: "caja-chica-recibo" | "caja-chica-comprobante"; entidadId: string };

/**
 * Destinos de la 012 (plan §6.2), con `entidadId` = obra: ticket del gasto
 * (foto o PDF, H12) y comprobante del pago, depósito, pago manual o devolución.
 */
export type DestinoGastosCliente = { entidad: "gastos-cliente-ticket" | "gastos-cliente-comprobante"; entidadId: string };

/**
 * Destinos de la 013 (plan §6.2): foto de producto del catálogo (`entidadId` =
 * producto) y foto de una opción libre y comprobante de una venta (`entidadId` =
 * obra). Las dos fotos son solo imágenes.
 */
export type DestinoTerminaciones = {
  entidad: "catalogo-producto-foto" | "terminaciones-opcion-foto" | "catalogo-venta-comprobante";
  entidadId: string;
};

/**
 * Destinos de la 014 (plan §6.2): plano de referencia de una partida del
 * presupuesto ENCARGO (`entidadId` = partida) y documento y comprobante de pago
 * al proveedor del encargo (`entidadId` = encargo). Los tres admiten PDF.
 */
export type DestinoEncargos = {
  entidad: "partida-plano" | "encargo-documento" | "encargo-pago-proveedor";
  entidadId: string;
};

/**
 * Destinos de la 015 (plan §6.2, H3), con `entidadId` = obra: fotos de una
 * incidencia (estudio y contratista) y de un reclamo (cliente y contacto
 * Completo). Solo imágenes; se referencian después en el alta o la resolución.
 */
export type DestinoIncidencias = { entidad: "incidencia-foto" | "reclamo-foto"; entidadId: string };

/** Destinos con el id del archivo generado en el cliente (009 a 015). */
export type DestinoConId =
  | DestinoMateriales
  | DestinoLegajos
  | DestinoCajaChica
  | DestinoGastosCliente
  | DestinoTerminaciones
  | DestinoEncargos
  | DestinoIncidencias;

const SOLO_IMAGENES: readonly DestinoConId["entidad"][] = [
  "entrega-foto",
  "legajo-foto",
  "catalogo-producto-foto",
  "terminaciones-opcion-foto",
  "incidencia-foto",
  "reclamo-foto",
];

/** Entidades que solo admiten fotos (JPEG, PNG o WebP). */
export const soloImagenes = (entidad: DestinoConId["entidad"]) => SOLO_IMAGENES.includes(entidad);

/** Metadatos tus con el id generado en el cliente (idempotente). Sin ubicación. */
export function metadatosMateriales(
  m: DestinoConId & { archivoId: string; nombre: string; tipo: string },
): Record<string, string> {
  return {
    entidad: m.entidad,
    entidadId: m.entidadId,
    archivoId: m.archivoId,
    nombre: m.nombre,
    tipo: m.tipo,
    filetype: m.tipo,
  };
}

/** Las fotos (recepción, legajo) son solo imágenes; comprobantes, facturas y documentos admiten PDF. */
export function admitidoEn(entidad: DestinoConId["entidad"], tipo: string): boolean {
  const imagen = ["image/jpeg", "image/png", "image/webp"].includes(tipo);
  return soloImagenes(entidad) ? imagen : imagen || tipo === "application/pdf";
}
