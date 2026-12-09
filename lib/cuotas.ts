import type { CuotaEditable, CuotaPlan, DisparadorTipo } from "./api/tipos";
import { aDecimalApi } from "./presupuestos";

/** Una cuota tal como se edita en pantalla (CA-10.1). */
export type FilaCuota = {
  modo: "monto" | "porcentaje";
  valor: string;
  disparadorTipo: DisparadorTipo;
  fecha: string;
  hito: string;
  dias: string;
  desde: string;
};

/** CA-10.2: la cuota 1 es la seña, al aceptar. */
export const filaNueva = (indice: number): FilaCuota => ({
  modo: "porcentaje",
  valor: "",
  disparadorTipo: indice === 0 ? "AL_ACEPTAR" : "HITO_EVENTO",
  fecha: "",
  hito: "",
  dias: "",
  desde: "",
});

/** Una cuota del presupuesto o del plan tipo de una plantilla. */
type CuotaDeApi = {
  monto?: string | null;
  porcentaje?: string | null;
  disparadorTipo: CuotaPlan["disparadorTipo"];
  disparadorValor?: unknown;
};

export function filaDeCuota(c: CuotaDeApi): FilaCuota {
  const v = (c.disparadorValor ?? {}) as { fecha?: string; hito?: string; dias?: number; desde?: string };
  const porcentaje = c.porcentaje != null;
  return {
    modo: porcentaje ? "porcentaje" : "monto",
    valor: (porcentaje ? sinCerosDeMas(c.porcentaje ?? "") : (c.monto ?? "")).replace(".", ","),
    disparadorTipo: c.disparadorTipo,
    fecha: v.fecha ?? "",
    hito: v.hito ?? "",
    dias: v.dias != null ? String(v.dias) : "",
    desde: v.desde ?? "",
  };
}

/**
 * Filas → cuotas para la API, numeradas en orden. Devuelve el primer error
 * por fila para mostrarlo junto a ella; la API valida el resto (seña, suma).
 */
export function cuotasDeFilas(filas: FilaCuota[]): { cuotas: CuotaEditable[] } | { errores: Record<number, string> } {
  const errores: Record<number, string> = {};
  const cuotas = filas.map((f, i): CuotaEditable => {
    const valor = f.modo === "monto" ? aDecimalApi(f.valor) : aPorcentaje(f.valor);
    if (!valor) errores[i] = f.modo === "monto" ? "Ingresá el monto" : "Ingresá el porcentaje (hasta 100)";
    const base = { numero: i + 1, ...(f.modo === "monto" ? { monto: valor ?? "" } : { porcentaje: valor ?? "" }) };
    switch (f.disparadorTipo) {
      case "AL_ACEPTAR":
        return { ...base, disparadorTipo: "AL_ACEPTAR" };
      case "FECHA":
        if (!/^\d{4}-\d{2}-\d{2}$/.test(f.fecha)) errores[i] ??= "Elegí la fecha";
        return { ...base, disparadorTipo: "FECHA", disparadorValor: { fecha: f.fecha } };
      case "HITO_CRONOGRAMA":
      case "HITO_EVENTO":
        if (!f.hito.trim()) errores[i] ??= "Escribí el hito, por ejemplo «Contra entrega»";
        return { ...base, disparadorTipo: f.disparadorTipo, disparadorValor: { hito: f.hito.trim() } };
      case "RELATIVO": {
        const dias = Number(f.dias);
        if (!Number.isInteger(dias) || dias < 1) errores[i] ??= "Indicá los días";
        return {
          ...base,
          disparadorTipo: "RELATIVO",
          disparadorValor: { dias, ...(f.desde.trim() ? { desde: f.desde.trim() } : {}) },
        };
      }
    }
  });
  return Object.keys(errores).length ? { errores } : { cuotas };
}

/** "100.0000" → "100"; "12.5000" → "12.5". */
const sinCerosDeMas = (v: string) => (v.includes(".") ? v.replace(/0+$/, "").replace(/\.$/, "") : v);

function aPorcentaje(texto: string): string | null {
  const t = texto.trim().replace(",", ".").replace("%", "").trim();
  if (!/^\d{1,3}(\.\d{1,4})?$/.test(t) || Number(t) <= 0 || Number(t) > 100) return null;
  return t;
}
