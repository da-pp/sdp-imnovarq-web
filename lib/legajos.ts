// Spec 010: reglas de pantalla de legajos y credenciales. La API decide qué
// campos manda a cada perfil y vuelve a validar todo; esto arma la pantalla y
// adelanta los errores (CA-1.1b) sin mostrar nunca el valor rechazado.
import type {
  CondicionIvaLegajo,
  EdicionLegajo,
  Legajo,
  LegajoCompleto,
  MotivoNoHabilitado,
  TipoDocumentoLegajo,
} from "@/lib/api/tipos";
import { diaParaMostrar } from "@/lib/cobros";

// ─── CBU y alias, espejo de backend src/common/validacion/cbu.ts ────────────

const PESOS_BLOQUE_1 = [7, 1, 3, 9, 7, 1, 3];
const PESOS_BLOQUE_2 = [3, 9, 7, 1, 3, 9, 7, 1, 3, 9, 7, 1, 3];

/** Como la API: se ignoran espacios, puntos y guiones. */
export const soloDigitos = (v: string) => v.replace(/[\s.-]/g, "");

function verificador(digitos: string, pesos: number[]): number {
  const suma = pesos.reduce((s, p, i) => s + p * Number(digitos[i]), 0);
  return (10 - (suma % 10)) % 10;
}

/** CA-1.1b: motivo del rechazo de un CBU (ya sin separadores), o null si es válido. */
export function motivoCbuInvalido(cbu: string): string | null {
  if (!/^\d{22}$/.test(cbu)) return "tiene que tener 22 dígitos";
  const bloque1 = cbu.slice(0, 8);
  const bloque2 = cbu.slice(8);
  if (verificador(bloque1, PESOS_BLOQUE_1) !== Number(bloque1[7]) || verificador(bloque2, PESOS_BLOQUE_2) !== Number(bloque2[13]))
    return "los dígitos verificadores no coinciden";
  return null;
}

export const cbuValido = (cbu: string) => motivoCbuInvalido(cbu) === null;

/** CA-1.1b: alias de 6 a 20 caracteres: letras, números, puntos y guiones. */
export function motivoAliasInvalido(alias: string): string | null {
  if (alias.length < 6 || alias.length > 20) return "tiene que tener de 6 a 20 caracteres";
  if (!/^[A-Za-z0-9.-]+$/.test(alias)) return "solo puede tener letras, números, puntos y guiones";
  return null;
}

export const aliasValido = (alias: string) => motivoAliasInvalido(alias) === null;

/** Error para mostrar junto al campo ("El CBU tiene que tener 22 dígitos"); null si está bien o vacío. */
export function errorCbu(texto: string): string | null {
  const limpio = soloDigitos(texto);
  if (!limpio) return null;
  const m = motivoCbuInvalido(limpio);
  return m ? `El CBU ${m}.` : null;
}

export function errorAlias(texto: string): string | null {
  const limpio = texto.trim();
  if (!limpio) return null;
  const m = motivoAliasInvalido(limpio);
  return m ? `El alias ${m}.` : null;
}

// ─── Textos en lenguaje llano ───────────────────────────────────────────────

/** Lo que devuelve la API en `faltantes[]` (backend dominio/completitud.ts). */
export const NOMBRE_FALTANTE: Record<string, string> = {
  dni: "DNI",
  fechaNacimiento: "fecha de nacimiento",
  foto: "foto de perfil",
  telefono: "teléfono",
  cuit: "CUIT",
  condicionIva: "condición frente al IVA",
  banco: "banco",
  cuentaBancaria: "CBU o alias",
  gremios: "gremios",
  zona: "zona de trabajo",
  cantidadAyudantes: "cantidad de ayudantes",
  ART: "ART o seguro de accidentes personales",
  SEGURO_RC: "seguro de responsabilidad civil",
  ANTECEDENTES: "certificado de antecedentes",
};

/** "DNI, foto de perfil y ART…": une la lista como se habla. */
export function enumerar(partes: string[]): string {
  if (partes.length <= 1) return partes.join("");
  return `${partes.slice(0, -1).join(", ")} y ${partes[partes.length - 1]}`;
}

/** "Falta: DNI y foto de perfil."; sin faltantes, cadena vacía. */
export function textoFaltantes(faltantes: readonly string[]): string {
  if (!faltantes.length) return "";
  return `Falta: ${enumerar(faltantes.map((f) => NOMBRE_FALTANTE[f] ?? f))}.`;
}

export const NOMBRE_MOTIVO: Record<MotivoNoHabilitado, string> = {
  LEGAJO_INCOMPLETO: "Legajo incompleto",
  ART_VENCIDA: "ART vencida",
  SEGURO_VENCIDO: "Seguro de responsabilidad civil vencido",
  ANTECEDENTES_VENCIDOS: "Certificado de antecedentes vencido",
};

/** "Legajo incompleto y ART vencida". */
export function textoMotivos(motivos: readonly MotivoNoHabilitado[]): string {
  const textos = motivos.map((m, i) => (i === 0 ? NOMBRE_MOTIVO[m] : NOMBRE_MOTIVO[m].toLowerCase().replace(/^art/, "ART")));
  return enumerar(textos);
}

/** Habilitación de hoy; null para diseñadores (no tienen habilitación, CA-1.4). */
export function textoHabilitacion(l: { habilitado: boolean | null; motivos: readonly MotivoNoHabilitado[] }): string | null {
  if (l.habilitado == null) return null;
  if (l.habilitado) return "Habilitado para recibir tareas";
  return l.motivos.length ? `No habilitado: ${textoMotivos(l.motivos)}` : "No habilitado";
}

export const NOMBRE_DOCUMENTO: Record<TipoDocumentoLegajo, string> = {
  ART: "ART o accidentes personales",
  SEGURO_RC: "Seguro de responsabilidad civil",
  ANTECEDENTES: "Certificado de antecedentes",
};

export const TIPOS_DOCUMENTO: readonly TipoDocumentoLegajo[] = ["ART", "SEGURO_RC", "ANTECEDENTES"];

export const NOMBRE_CONDICION_IVA: Record<CondicionIvaLegajo, string> = {
  MONOTRIBUTO: "Monotributo",
  RESPONSABLE_INSCRIPTO: "Responsable inscripto",
};

/** "ART de Juan Pérez: venció el 01/01/2027" (lista de pendientes, CA-1.6). */
export function textoDocumentoPendiente(d: {
  tipo: TipoDocumentoLegajo;
  vencimiento: string;
  vencido: boolean;
  ayudante: { nombre: string } | null;
}): string {
  const quien = d.ayudante ? ` de ${d.ayudante.nombre}` : "";
  return `${NOMBRE_DOCUMENTO[d.tipo]}${quien}: ${d.vencido ? "venció" : "vence"} el ${diaParaMostrar(d.vencimiento)}`;
}

/** "Vence el 10/02/2027" o "Venció el 10/02/2027" (vale hasta ese día inclusive, H6). */
export const textoVencimiento = (d: { vencimiento: string; vigente: boolean }) =>
  `${d.vigente ? "Vence" : "Venció"} el ${diaParaMostrar(d.vencimiento)}`;

// ─── Legajo según quién lo lee (plan §6.5) ──────────────────────────────────

/** Administración y el titular reciben los datos sensibles; la Arquitecta no (CA-1.7). */
export const esLegajoCompleto = (l: Legajo): l is LegajoCompleto => "dni" in l;

/** Solo Administración edita legajos (regla 4). */
export const editaLegajos = (perfil: string) => perfil === "ADMINISTRACION";

// ─── Edición por Administración ─────────────────────────────────────────────

/** Lo que se escribe en la ficha, todo como texto. */
export type FormLegajo = {
  dni: string;
  fechaNacimiento: string;
  nombreFantasia: string;
  telefono: string;
  cuit: string;
  condicionIva: "" | CondicionIvaLegajo;
  banco: string;
  cbu: string;
  alias: string;
  zona: string;
  cantidadAyudantes: string;
  gremioIds: string[];
};

export function formDeLegajo(l: LegajoCompleto): FormLegajo {
  return {
    dni: l.dni ?? "",
    fechaNacimiento: l.fechaNacimiento ?? "",
    nombreFantasia: l.nombreFantasia ?? "",
    telefono: l.usuario.telefono ?? "",
    cuit: l.cuit ?? "",
    condicionIva: l.condicionIva ?? "",
    banco: l.banco ?? "",
    cbu: l.cbu ?? "",
    alias: l.alias ?? "",
    zona: l.zona ?? "",
    cantidadAyudantes: l.cantidadAyudantes == null ? "" : String(l.cantidadAyudantes),
    gremioIds: l.gremios.map((g) => g.id),
  };
}

type Cambios = Omit<EdicionLegajo, "version">;

const nulo = (t: string) => (t.trim() === "" ? null : t.trim());

/**
 * PATCH /legajos/{id}: solo los campos que cambiaron, vacío = borrar (null).
 * Gremios, zona y ayudantes solo van para contratistas (CA-1.4). Devuelve los
 * errores por campo si algo no pasa la validación de la API.
 */
export function cambiosDeLegajo(
  l: LegajoCompleto,
  f: FormLegajo,
): { cuerpo: EdicionLegajo; cambiaAlgo: boolean } | { errores: Partial<Record<keyof FormLegajo, string>> } {
  const original = formDeLegajo(l);
  const errores: Partial<Record<keyof FormLegajo, string>> = {};
  const c: Cambios = {};
  const distinto = (k: keyof FormLegajo) => (original[k] as string).trim() !== (f[k] as string).trim();

  if (distinto("dni")) c.dni = nulo(f.dni) && soloDigitos(f.dni.trim());
  if (distinto("fechaNacimiento")) c.fechaNacimiento = nulo(f.fechaNacimiento);
  if (distinto("nombreFantasia")) c.nombreFantasia = nulo(f.nombreFantasia);
  if (distinto("telefono")) {
    c.telefono = nulo(f.telefono);
    if (c.telefono && c.telefono.length < 5) errores.telefono = "El teléfono es muy corto.";
  }
  if (distinto("cuit")) c.cuit = nulo(f.cuit) && soloDigitos(f.cuit.trim());
  if (f.condicionIva !== original.condicionIva) c.condicionIva = f.condicionIva || null;
  if (distinto("banco")) c.banco = nulo(f.banco);
  if (distinto("cbu")) {
    const limpio = soloDigitos(f.cbu.trim());
    c.cbu = limpio || null;
    const e = errorCbu(limpio);
    if (e) errores.cbu = e;
  }
  if (distinto("alias")) {
    c.alias = nulo(f.alias);
    const e = errorAlias(f.alias);
    if (e) errores.alias = e;
  }
  if (l.usuario.perfil === "CONTRATISTA") {
    if (distinto("zona")) c.zona = nulo(f.zona);
    if (distinto("cantidadAyudantes")) {
      const t = f.cantidadAyudantes.trim();
      if (t === "") c.cantidadAyudantes = null;
      else if (!/^\d+$/.test(t) || Number(t) > 100) errores.cantidadAyudantes = "Escribí un número de 0 a 100.";
      else c.cantidadAyudantes = Number(t);
    }
    const antes = [...original.gremioIds].sort().join();
    const ahora = [...new Set(f.gremioIds)].sort();
    if (antes !== ahora.join()) c.gremioIds = ahora;
  }
  if (Object.keys(errores).length) return { errores };
  return { cuerpo: { version: l.version, ...c }, cambiaAlgo: Object.keys(c).length > 0 };
}

/** POST /mi-legajo/cambios-cbu: CBU, alias o los dos (CA-4.2). */
export function armarCambioCbu(o: {
  id: string;
  cbu: string;
  alias: string;
}): { cuerpo: { id: string; cbu?: string; alias?: string } } | { errores: { cbu?: string; alias?: string; general?: string } } {
  const cbu = soloDigitos(o.cbu.trim());
  const alias = o.alias.trim();
  if (!cbu && !alias) return { errores: { general: "Escribí el CBU nuevo, el alias nuevo o los dos." } };
  const errores = { ...(errorCbu(cbu) ? { cbu: errorCbu(cbu)! } : {}), ...(errorAlias(alias) ? { alias: errorAlias(alias)! } : {}) };
  if (Object.keys(errores).length) return { errores };
  return { cuerpo: { id: o.id, ...(cbu ? { cbu } : {}), ...(alias ? { alias } : {}) } };
}

// ─── Credencial (RF-6, RF-7) ────────────────────────────────────────────────

/** El token de la URL del QR (`…/c/<token>`), para pedir la foto pública. */
export function tokenDeUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  const m = /\/c\/([^/?#]+)/.exec(url);
  return m ? decodeURIComponent(m[1]) : null;
}

/** Formato del token (16 bytes en base64url): uno con otra forma ni se consulta. */
export const tokenConFormato = (t: string) => /^[A-Za-z0-9_-]{22}$/.test(t);

/** "JP" para cuando no hay foto. */
export function iniciales(nombre: string): string {
  return nombre
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("");
}

// ─── Aviso de habilitación en el Gantt y en candidatos (CA-1.5) ─────────────

/** "Legajo incompleto", "ART vencida"…; null si está habilitado o no hay contratista. */
export function avisoHabilitacion(c: { habilitado: boolean; motivo?: MotivoNoHabilitado | null } | null | undefined): string | null {
  if (!c || c.habilitado) return null;
  return c.motivo ? NOMBRE_MOTIVO[c.motivo] : "No habilitado";
}

/** Contratistas del Gantt que hoy no están habilitados, una vez cada uno, con su aviso. */
export function contratistasNoHabilitados(
  tareas: readonly { contratista: { id: string; nombre: string; habilitado: boolean; motivo: MotivoNoHabilitado | null } | null }[],
): { id: string; nombre: string; aviso: string }[] {
  const vistos = new Map<string, { id: string; nombre: string; aviso: string }>();
  for (const { contratista: c } of tareas) {
    const aviso = avisoHabilitacion(c);
    if (c && aviso && !vistos.has(c.id)) vistos.set(c.id, { id: c.id, nombre: c.nombre, aviso });
  }
  return [...vistos.values()];
}
