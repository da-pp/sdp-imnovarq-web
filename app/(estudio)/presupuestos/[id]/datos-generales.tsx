"use client";

import { type FormEvent, useState } from "react";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { Campo } from "@/components/ui/campo";
import { Seccion } from "@/components/ui/seccion";
import { pedir } from "@/lib/api/errores";
import type { CambiosPresupuesto } from "@/lib/api/tipos";
import { useSesion } from "@/lib/sesion/sesion";
import { useEditor } from "./contexto";

const entero = (t: string) => (/^\d+$/.test(t.trim()) ? Number(t.trim()) : undefined);

/** CA-5.1, CA-8.2, CA-8.3 y las variables de las cláusulas (plan §6.1). */
export function DatosGenerales() {
  const { api } = useSesion();
  const { p, editable, ejecutar } = useEditor();
  const variables = (p.variables ?? {}) as { dias_entrega?: number; meses_garantia?: number };
  const [d, setD] = useState({
    objeto: p.objeto,
    direccion: p.direccion,
    vigenciaDias: String(p.vigenciaDias),
    pctImprevistos: p.pctImprevistos.replace(".", ","),
    discriminaIva: p.discriminaIva,
    diasEntrega: variables.dias_entrega != null ? String(variables.dias_entrega) : "",
    mesesGarantia: variables.meses_garantia != null ? String(variables.meses_garantia) : "",
  });
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState(false);
  const [guardando, setGuardando] = useState(false);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    const pct = d.pctImprevistos.trim().replace(",", ".");
    const vigencia = entero(d.vigenciaDias);
    if (!/^\d{1,3}(\.\d{1,4})?$/.test(pct)) return setError("Revisá el porcentaje de imprevistos.");
    if (!vigencia) return setError("La vigencia es una cantidad de días.");
    const cambios: CambiosPresupuesto = {
      objeto: d.objeto.trim(),
      direccion: d.direccion.trim(),
      vigenciaDias: vigencia,
      pctImprevistos: pct,
      discriminaIva: d.discriminaIva,
      variables: {
        ...(d.diasEntrega.trim() ? { dias_entrega: entero(d.diasEntrega) } : {}),
        ...(d.mesesGarantia.trim() ? { meses_garantia: entero(d.mesesGarantia) } : {}),
      },
      actualizadoEn: p.actualizadoEn,
    };
    setGuardando(true);
    setOk(false);
    const r = await ejecutar(() => pedir(api.PATCH("/presupuestos/{id}", { params: { path: { id: p.id } }, body: cambios })));
    setGuardando(false);
    setError(r);
    setOk(!r);
  }

  return (
    <Seccion titulo="Datos generales">
      <form onSubmit={enviar} className="flex flex-col gap-4" aria-label="Datos generales">
        <fieldset disabled={!editable} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Campo etiqueta="Objeto" value={d.objeto} maxLength={300} required onChange={(e) => setD({ ...d, objeto: e.target.value })} />
          <Campo etiqueta="Dirección" value={d.direccion} maxLength={300} required onChange={(e) => setD({ ...d, direccion: e.target.value })} />
          <Campo
            etiqueta="Vigencia (días)"
            inputMode="numeric"
            value={d.vigenciaDias}
            onChange={(e) => setD({ ...d, vigenciaDias: e.target.value })}
          />
          <Campo
            etiqueta="Imprevistos (%)"
            inputMode="decimal"
            value={d.pctImprevistos}
            ayuda={p.tipo === "ENCARGO" ? "Opcional en encargos" : undefined}
            onChange={(e) => setD({ ...d, pctImprevistos: e.target.value })}
          />
          <Campo
            etiqueta="Días de entrega {dias_entrega}"
            inputMode="numeric"
            value={d.diasEntrega}
            onChange={(e) => setD({ ...d, diasEntrega: e.target.value })}
          />
          <Campo
            etiqueta="Meses de garantía {meses_garantia}"
            inputMode="numeric"
            value={d.mesesGarantia}
            onChange={(e) => setD({ ...d, mesesGarantia: e.target.value })}
          />
          <label className="flex min-h-11 items-center gap-3 sm:col-span-2">
            <input
              type="checkbox"
              className="size-5"
              checked={d.discriminaIva}
              onChange={(e) => setD({ ...d, discriminaIva: e.target.checked })}
            />
            Discriminar IVA (21 %)
          </label>
        </fieldset>
        <Aviso>{error}</Aviso>
        {ok ? <Aviso tipo="exito">Guardado.</Aviso> : null}
        {editable ? (
          <Boton type="submit" variante="secundario" className="self-start" cargando={guardando}>
            Guardar datos
          </Boton>
        ) : null}
      </form>
    </Seccion>
  );
}
