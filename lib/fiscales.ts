export type TipoDocumento = "DNI" | "CUIT";

export type FormularioFiscal = {
  tipoDocumento: TipoDocumento;
  numero: string;
  condicionIva: string;
  razonSocial: string;
};

type CondicionIva = "CONSUMIDOR_FINAL" | "MONOTRIBUTO" | "RESPONSABLE_INSCRIPTO" | "EXENTO";

export type DatosFiscalesApi = {
  tipoDocumento?: TipoDocumento;
  numero?: string;
  condicionIva?: CondicionIva;
  razonSocial?: string;
};

/**
 * Arma `datosFiscales` del registro (CA-2.3, T046): el documento va si se cargó;
 * condición de IVA y razón social, solo si se eligió cargar los datos para facturar.
 * Sin nada cargado, no se envía el bloque.
 */
export function armarDatosFiscales(f: FormularioFiscal, conFacturacion: boolean): DatosFiscalesApi | undefined {
  const datos: DatosFiscalesApi = {};
  if (f.numero.trim()) {
    datos.tipoDocumento = f.tipoDocumento;
    datos.numero = f.numero.trim();
  }
  if (conFacturacion && f.condicionIva) datos.condicionIva = f.condicionIva as CondicionIva;
  if (conFacturacion && f.razonSocial.trim()) datos.razonSocial = f.razonSocial.trim();
  return Object.keys(datos).length > 0 ? datos : undefined;
}
